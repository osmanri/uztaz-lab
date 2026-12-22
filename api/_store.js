// Shared storage over a Redis REST API (Upstash / Vercel KV). Optional: without it everything falls back to memory.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

export const configured = () => Boolean(URL_ && TOKEN);

async function cmd(...args) {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error("store " + r.status);
  return (await r.json()).result;
}

// Counts a hit; returns whether the limit is exceeded and how many hits are left. Falls back to memory when storage is down.
const mem = new Map();
export async function hit(key, max, windowSec) {
  if (configured()) {
    try {
      const n = await cmd("INCR", "rl:" + key);
      if (n === 1) await cmd("EXPIRE", "rl:" + key, windowSec);
      return { over: n > max, left: Math.max(0, max - n) };
    } catch {
      /* fall through to memory */
    }
  }
  const now = Date.now();
  const arr = (mem.get(key) || []).filter((t) => now - t < windowSec * 1000);
  if (arr.length >= max) {
    mem.set(key, arr);
    return { over: true, left: 0 };
  }
  arr.push(now);
  mem.set(key, arr);
  if (mem.size > 5000) mem.clear();
  return { over: false, left: max - arr.length };
}
export async function limited(key, max, windowSec) {
  return (await hit(key, max, windowSec)).over;
}

const envCodes = () => (process.env.AI_PRO_CODES || "").split(",").map((s) => s.trim()).filter(Boolean);

// A code is valid if it is in the env list or was issued through the admin endpoint (and has not expired).
export async function codeValid(code) {
  if (!code) return false;
  if (envCodes().includes(code)) return true;
  if (!configured()) return false;
  try {
    return (await cmd("EXISTS", "code:" + code)) === 1;
  } catch {
    return false;
  }
}

export const hasCodes = () => envCodes().length > 0 || configured();

export async function issueCode(days, note) {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const code = "UL-" + [...bytes].map((b) => alphabet[b % alphabet.length]).join("").replace(/(.{5})(.{5})/, "$1-$2");
  await cmd("SET", "code:" + code, JSON.stringify({ note, created: Date.now() }), "EX", String(Math.round(days * 86400)));
  return code;
}

export async function revokeCode(code) {
  return (await cmd("DEL", "code:" + code)) === 1;
}

// ---- Mailboxes of the quick transfer. Redis when it is connected, otherwise the memory of this server process
// together with the memory common to all processes (below).
const boxes = new Map();
const LIFE = 120000;
const BOX_MAX = 6e6;
const ALL_MAX = 150e6;
const TAKE_MAX = 3e6; // a function may answer with at most 4.5 MB
let held = 0;
const TAKE = `local o=redis.call('GET',KEYS[1])
if o and o~=ARGV[1] then return false end
redis.call('SET',KEYS[1],ARGV[1],'EX',900)
local r=redis.call('LPOP',KEYS[2],3)
return r or {}`;

function drop(box) {
  held -= boxes.get(box)?.bytes || 0;
  boxes.delete(box);
}
function memoryPut(box, text) {
  const now = Date.now();
  for (const [name, b] of boxes) if (now - b.at > LIFE) drop(name);
  const b = boxes.get(box) || { items: [], bytes: 0, at: now, key: "" };
  if (b.bytes + text.length > BOX_MAX || held + text.length > ALL_MAX || boxes.size > 20000) return false;
  b.items.push(text);
  b.bytes += text.length;
  b.at = now;
  held += text.length;
  boxes.set(box, b);
  return true;
}
function memoryTake(box, key) {
  let b = boxes.get(box);
  if (b && Date.now() - b.at > LIFE) {
    drop(box);
    b = null;
  }
  if (!b) {
    if (boxes.size > 20000) return [];
    boxes.set(box, { items: [], bytes: 0, at: Date.now(), key });
    return [];
  }
  if (b.key && b.key !== key) return null;
  b.key = key;
  b.at = Date.now();
  const out = [];
  let size = 0;
  while (b.items.length && (!out.length || size + b.items[0].length < TAKE_MAX)) {
    size += b.items[0].length;
    out.push(b.items.shift());
  }
  b.bytes -= size;
  held -= size;
  return out;
}

// Vercel starts several copies of a function when a few people come at once, and their memory is not common: a phone
// and a computer in different copies never met. The Runtime Cache of the region is common to all copies and needs no setup.
// It cannot list entries, so every writer numbers its letters and the reader asks for the next few numbers.
const AHEAD = 4;
let cache;
async function common() {
  if (!process.env.VERCEL) return null;
  cache ??= import("@vercel/functions").then((m) => m.getCache({ namespace: "drop" }), () => null);
  return cache;
}
const owners = new Map();
// Pages saved on a device before letters were numbered still send and read bare letters. This copy numbers them itself,
// as one more writer, and the place of such a reader is kept in the common memory.
let self = crypto.randomUUID().slice(0, 8);
const last = new Map();
function numbered(box, letter) {
  if (letter.w) return letter;
  if (last.size > 5000) {
    last.clear();
    self = crypto.randomUUID().slice(0, 8);
  }
  const s = last.get(box) || 0;
  last.set(box, s + 1);
  return { w: self, s, m: letter.m };
}
async function mine(c, box, key) {
  const known = owners.get(box),
    now = Date.now();
  if (known?.key === key && now - known.at < 300000) return true;
  const o = await c.get(box + ":o");
  if (o && o !== key) return false;
  if (owners.size > 5000) owners.clear();
  owners.set(box, { key, at: now });
  await c.set(box + ":o", key, { ttl: 900 });
  return true;
}
async function commonPut(c, box, { w, s, m }) {
  const ttl = LIFE / 1000;
  const [heads] = await Promise.all([c.get(box + ":w"), c.set(`${box}:${w}:${s}`, m, { ttl })]);
  // The last number now and then lets a reader that slept too long catch up
  if (!heads || !(w in heads) || s % AHEAD === 0) {
    const all = Object.entries({ ...heads, [w]: Math.max(s, heads?.[w] || 0) }).slice(-24);
    await c.set(box + ":w", Object.fromEntries(all), { ttl: 900 });
  }
}
async function commonTake(c, box, at, have) {
  const heads = (await c.get(box + ":w")) || {},
    want = new Map(Object.keys(heads).map((w) => [w, 0]));
  for (const [w, s] of at) want.set(w, s);
  const found = await Promise.all(
    [...want].flatMap(([w, from]) =>
      Array.from({ length: AHEAD }, async (_, i) => {
        const s = from + i,
          k = `${box}:${w}:${s}`;
        if (have.has(w + s)) return null;
        const m = await c.get(k);
        return m ? { k, w, s, m } : null;
      })));
  // One answer has a size limit; the rest is collected by the next request
  let size = 0;
  const items = found.filter((x) => x && (size += x.m.d?.length || 500) < TAKE_MAX);
  await Promise.all(items.map((x) => c.delete(x.k)));
  return { heads, items: items.map(({ w, s, m }) => ({ w, s, m })) };
}
async function placeOf(c, box) {
  const [at, heads] = await Promise.all([c.get(box + ":r"), c.get(box + ":w")]);
  const place = { ...at };
  for (const [w, s] of Object.entries(heads || {})) place[w] = Math.max(place[w] || 0, s - AHEAD + 1);
  return place;
}
export const mailbox = {
  // `near`: the letter stays only in this copy of the server
  async put(box, letter, near) {
    let text = JSON.stringify(letter);
    if (configured()) {
      try {
        const n = await cmd("RPUSH", "drop:" + box, text);
        await cmd("EXPIRE", "drop:" + box, LIFE / 1000);
        return n < 200;
      } catch {
        /* fall through to memory */
      }
    }
    const c = near ? null : await common();
    if (c) {
      letter = numbered(box, letter);
      text = JSON.stringify(letter);
      await commonPut(c, box, letter);
    }
    return memoryPut(box, text) || Boolean(c);
  },
  async take(box, key, at) {
    const local = memoryTake(box, key),
      open = (list) => ({ items: list.map((t) => JSON.parse(t)), heads: {} });
    if (configured()) {
      try {
        const r = await cmd("EVAL", TAKE, 2, "dropkey:" + box, "drop:" + box, key);
        return r && open((local || []).concat(r));
      } catch {
        return local && open(local);
      }
    }
    if (!local) return null;
    const out = open(local),
      c = local.reduce((n, t) => n + t.length, 0) < 1e6 ? await common() : null;
    if (!c) return out;
    if (!(await mine(c, box, key))) return null;
    const place = at ? null : await placeOf(c, box);
    const more = await commonTake(c, box, at || Object.entries(place), new Set(out.items.map((x) => x.w + x.s)));
    const items = out.items.concat(more.items);
    if (place && items.some((x) => x.w)) {
      for (const x of items) if (x.w) place[x.w] = Math.max(place[x.w] || 0, x.s + 1);
      await c.set(box + ":r", place, { ttl: 900 });
    }
    return { items, heads: more.heads };
  },
};

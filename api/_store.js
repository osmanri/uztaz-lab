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

// ---- Mailboxes of the quick transfer. Redis when it is connected, otherwise the memory of this server process.
// With several processes a letter waits in one of them until a poll reaches it, so the memory mode is slower but still works.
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
export const mailbox = {
  async put(box, text) {
    if (configured()) {
      try {
        const n = await cmd("RPUSH", "drop:" + box, text);
        await cmd("EXPIRE", "drop:" + box, LIFE / 1000);
        return n < 200;
      } catch {
        /* fall through to memory */
      }
    }
    return memoryPut(box, text);
  },
  async take(box, key) {
    const local = memoryTake(box, key);
    if (!configured()) return local;
    try {
      const r = await cmd("EVAL", TAKE, 2, "dropkey:" + box, "drop:" + box, key);
      return r && (local || []).concat(r);
    } catch {
      return local;
    }
  },
};

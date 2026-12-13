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

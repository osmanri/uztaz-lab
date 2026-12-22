import { randomUUID } from "node:crypto";
import { mailbox } from "./_store.js";

// Introduces a phone to a computer for the quick transfer (/send) and, when a network blocks the direct
// connection, passes on parts of the package that the phone has already encrypted. A letter leaves the
// server the moment it is collected; an uncollected one is dropped after two minutes. Nothing is logged.
const BOX = /^(\d{8}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
const KEY = /^[\w-]{16,64}$/;
const LETTER = 1000000;
const seen = new Map();
export const instance = randomUUID().slice(0, 8);

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

// A whole school may share one address, so the limit only stops floods.
function flood(ip) {
  const minute = Math.floor(Date.now() / 60000);
  if (seen.size > 5000) seen.clear();
  const n = seen.get(ip)?.minute === minute ? seen.get(ip).n + 1 : 1;
  seen.set(ip, { minute, n });
  return n > 6000;
}

export async function POST(request) {
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  if (flood(ip)) return json({ error: "busy" }, 429);
  const text = await request.text();
  if (text.length > LETTER) return json({ error: "size" }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "format" }, 400);
  }
  if (!body || !BOX.test(body.box)) return json({ error: "format" }, 400);
  if (body.m !== undefined) {
    if (typeof body.m !== "object" || !body.m) return json({ error: "format" }, 400);
    return (await mailbox.put(body.box, JSON.stringify(body.m))) ? json({ ok: true }) : json({ error: "full" }, 429);
  }
  if (!KEY.test(body.key)) return json({ error: "format" }, 400);
  // Only the device that opened a box may read it
  const items = await mailbox.take(body.box, body.key);
  return items ? json({ items: items.map((t) => JSON.parse(t)) }) : json({ error: "taken" }, 409);
}

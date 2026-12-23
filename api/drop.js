import { randomUUID } from "node:crypto";
import { mailbox } from "./_store.js";

// Introduces a phone to a computer for the quick transfer (/send) and, when a network blocks the direct
// connection, passes on parts of the package that the phone has already encrypted. A letter leaves the
// server the moment it is collected; an uncollected one is dropped after two minutes. Nothing is logged.
const BOX = /^(\d{8}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
const KEY = /^[\w-]{16,64}$/;
const LETTER = 1000000; // of text; a part of a file is at most 480 KB
const WRITER = /^[\w-]{6,12}$/;
// A reader says which letter of each writer it expects next, so copies of the server need no common list
const places = (at) =>
  at && typeof at === "object" && !Array.isArray(at)
    ? Object.entries(at).filter(([w, s]) => WRITER.test(w) && Number.isSafeInteger(s) && s >= 0).slice(0, 24)
    : null;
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
  // A part of a file comes as bytes after one line with its letter: a third less for a phone on a slow network
  const bytes = /octet-stream/.test(request.headers.get("content-type") || "") ? Buffer.from(await request.arrayBuffer()) : null;
  const text = bytes ? bytes.subarray(0, Math.max(0, bytes.indexOf(10))).toString() : await request.text();
  if ((bytes?.length || text.length) > LETTER) return json({ error: "size" }, 413);
  let body;
  try {
    body = JSON.parse(text);
    if (bytes) body.m.d = bytes.subarray(bytes.indexOf(10) + 1).toString("base64");
  } catch {
    return json({ error: "format" }, 400);
  }
  if (!body || !BOX.test(body.box)) return json({ error: "format" }, 400);
  if (body.m !== undefined) {
    if (typeof body.m !== "object" || !body.m) return json({ error: "format" }, 400);
    const signed = WRITER.test(body.w) && Number.isSafeInteger(body.s) && body.s >= 0;
    const letter = signed ? { w: body.w, s: body.s, m: body.m } : { m: body.m };
    return (await mailbox.put(body.box, letter, body.near === 1)) ? json({ ok: true }) : json({ error: "full" }, 429);
  }
  if (!KEY.test(body.key)) return json({ error: "format" }, 400);
  // Only the device that opened a box may read it
  const at = places(body.at),
    got = await mailbox.take(body.box, body.key, at);
  if (!got) return json({ error: "taken" }, 409);
  // Pages opened before this version expect bare letters
  return json(at ? { mail: got.items, heads: got.heads } : { items: got.items.map((x) => x.m) });
}

import { codeValid, hasCodes } from "./_store.js";

// Checks an access code against the AI_PRO_CODES env list. Never reveals the list.
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ valid: false }, 400);
  }
  if (!hasCodes()) return json({ valid: false, configured: false });
  const code = String(body.code || "").trim().slice(0, 60);
  return json({ valid: await codeValid(code) });
}

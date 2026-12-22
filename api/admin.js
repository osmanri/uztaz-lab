import { configured, issueCode, limited, revokeCode } from "./_store.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

// Issues / revokes Pro codes. Protected by ADMIN_TOKEN (env).
export async function POST(request) {
  const admin = process.env.ADMIN_TOKEN;
  if (!admin) return json({ ok: false, message: "Не задан ADMIN_TOKEN в настройках Vercel." }, 503);
  let b = {};
  try {
    b = await request.json();
  } catch {
    return json({ ok: false, message: "Некорректный запрос." }, 400);
  }
  const ip = (request.headers.get("x-forwarded-for") || "anon").split(",")[0].trim();
  if (await limited("admin:" + ip, 20, 3600)) return json({ ok: false, message: "Слишком много попыток. Попробуйте через час." }, 429);
  if (String(b.token || "") !== admin) return json({ ok: false, message: "Неверный пароль администратора." }, 403);
  if (!configured()) return json({ ok: false, message: "Не подключено хранилище (Upstash Redis / Vercel KV): выдавать коды некуда." }, 503);
  try {
    if (b.action === "revoke") {
      const code = String(b.code || "").trim().slice(0, 60);
      return json({ ok: true, revoked: await revokeCode(code) });
    }
    const days = Math.min(Math.max(Number(b.days) || 30, 1), 400);
    const note = String(b.note || "").slice(0, 100);
    const code = await issueCode(days, note);
    return json({ ok: true, code, days });
  } catch {
    return json({ ok: false, message: "Хранилище не отвечает." }, 502);
  }
}

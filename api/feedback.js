import { limited } from "./_store.js";

// Teacher-pilot feedback asks for no names or phone numbers. Free text is not guaranteed anonymous.
// Forwarded to the same Telegram chat as lead forms: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
const clean = (v, max) => String(v ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ status: "error", message: "Некорректные данные." }, 400);
  }
  const ip = (request.headers.get("x-forwarded-for") || "anon").split(",")[0].trim();
  if (await limited("fb:" + ip, 30, 3600)) return json({ status: "error", message: "Слишком много отправок. Попробуйте через час." }, 429);

  // A field is a short scalar, never a nested record, list of names or document.
  const flat = row => row && typeof row === "object" && !Array.isArray(row)
    ? Object.fromEntries(Object.entries(row).filter(([,v]) => typeof v === "string" || Number.isFinite(v))) : {};
  const about = flat(body?.about);
  const tasks = Array.isArray(body?.tasks) ? body.tasks.slice(0, 12) : [];
  const lines = ["🧪 Отзыв с проверки — Ұстаз Лаб"];
  for (const [k, label] of [["device", "Устройство"], ["lang", "Язык"], ["subject", "Предмет"], ["level", "Опыт с цифровыми сервисами"], ["rating", "Оценка"]]) {
    if (about[k]) lines.push(`${label}: ${clean(about[k], 80)}`);
  }
  const first = Array.isArray(body?.first) ? body.first.slice(0, 10) : [];
  for (const raw of first) {
    const f = flat(raw);
    const parts = [f.click && `первый клик: ${clean(f.click, 120)}`, f.ok && `верно: ${clean(f.ok, 5)}`, f.sec && `${clean(f.sec, 5)} с`, f.back && `возвраты: ${clean(f.back, 12)}`, f.hint && `подсказка: ${clean(f.hint, 5)}`].filter(Boolean).join(" · ");
    if (parts) lines.push(`К${clean(f.n, 3)}. ${clean(f.title, 90)}: ${parts}`);
  }
  for (const raw of tasks) {
    const t = flat(raw);
    const parts = [clean(t.result, 40), clean(t.time, 30), clean(t.note, 400)].filter(Boolean).join(" · ");
    if (parts) lines.push(`${clean(t.n, 4)}. ${clean(t.title, 80)}: ${parts}`);
  }
  for (const [k, label] of [["hard", "Мешало"], ["good", "Понравилось"], ["wish", "Хочу добавить"], ["pay", "Готовность платить"]]) {
    if (about[k]) lines.push(`${label}: ${clean(about[k], 800)}`);
  }
  if (lines.length < 2) return json({ status: "error", message: "Ответьте хотя бы на один вопрос." }, 400);

  if(about.version)lines.splice(1,0,"Версия: "+clean(about.version,80));
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return json({ status: "error", configured: false, message: "Отправка ещё не настроена." }, 503);
  const tg = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: lines.join("\n").slice(0, 3900), disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  const accepted = tg?.ok && (await tg.json().catch(() => null))?.ok === true;
  if (!accepted) return json({ status: "error", message: "Не удалось отправить." }, 502);
  return json({ status: "success" });
}

export function GET() {
  return json({ status: "error", message: "Method not allowed" }, 405);
}

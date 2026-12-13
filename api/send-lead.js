// Vercel Function: receives site lead forms (FormData) and forwards them to Telegram.
// Needs two Environment Variables in Vercel: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

const clean = (v, max = 1000) => String(v ?? "").replace(/[<>]/g, "").trim().slice(0, max);

export async function POST(request) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ status: "error", message: "Некорректные данные формы." }, 400);
  }

  // honeypot: bots fill the hidden field
  if (clean(form.get("website_hp"))) return json({ status: "success", message: "Спасибо!" });

  const name = clean(form.get("name"), 100);
  const phone = clean(form.get("phone"), 40);
  if (!name || phone.replace(/\D/g, "").length !== 11) {
    return json({ status: "error", message: "Укажите имя и полный номер телефона." }, 400);
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return json({ status: "error", message: "Форма ещё не настроена. Напишите нам в WhatsApp или Telegram." }, 500);
  }

  const lines = [
    "📩 Новая заявка — Ұстаз Лаб",
    `Имя: ${name}`,
    `Телефон: ${phone}`,
    form.get("email") ? "Email: " + clean(form.get("email"), 254) : "",
    form.get("subject") ? "Предмет: " + clean(form.get("subject"), 200) : "",
    form.get("type") ? `Тема: ${clean(form.get("type"), 200)}` : "",
    form.get("comment") ? `Комментарий: ${clean(form.get("comment"), 1500)}` : "",
    form.get("source") ? `Форма: ${clean(form.get("source"), 200)}` : "",
    form.get("page_url") ? `Страница: ${clean(form.get("page_url"), 300)}` : "",
  ].filter(Boolean);

  const tg = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: lines.join("\n"), disable_web_page_preview: true }),
  }).catch(() => null);

  if (!tg || !tg.ok) {
    return json({ status: "error", message: "Не удалось отправить заявку. Напишите нам в WhatsApp или Telegram." }, 502);
  }
  return json({ status: "success", message: "Спасибо! Мы свяжемся с вами в ближайшее время." });
}

export function GET() {
  return json({ status: "error", message: "Method not allowed" }, 405);
}

// Runs the same teacher request through the free models and prints the answers one after another,
// so you can judge the quality yourself.
//
//   $env:OPENROUTER_API_KEY="..."; $env:GEMINI_API_KEY="..."; node scripts/compare-models.mjs
//   node scripts/compare-models.mjs kk        (same request in Kazakh)

const lang = process.argv[2] === "kk" ? "казахский" : "русский";
const prompt = [
  "Задача: Составь подробный план урока по структуре: цели обучения, критерии оценивания, ход урока с таймингом, задания, рефлексия.",
  "Предмет: математика",
  "Класс: 7",
  "Тема: Линейные уравнения с одной переменной",
  `Язык материала: ${lang}`,
].join("\n");
const system = "Ты — методист-помощник для учителей школ Казахстана. Пиши практичные материалы, которые учитель может сразу использовать. Пиши на языке, который выбрал учитель.";

const openrouter = (process.env.OPENROUTER_MODELS || "google/gemma-4-31b-it:free,nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-26b-a4b-it:free,meta/muse-ember-1.1:free").split(",");
const gemini = (process.env.GEMINI_MODELS || "gemini-4-hydrogen,gemini-3.8-flash,gemini-3.5-flash-lite").split(",");

async function viaOpenRouter(model) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    body: JSON.stringify({ model, max_tokens: 3000, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }),
  });
  if (!res.ok) return `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
  const d = await res.json();
  return d.choices?.[0]?.message?.content ?? "(пусто)";
}

async function viaGemini(model) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 4000 } }),
  });
  if (!res.ok) return `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
  const d = await res.json();
  return (d.candidates?.[0]?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join("\n") || "(пусто)";
}

const jobs = [];
if (process.env.OPENROUTER_API_KEY) openrouter.forEach((m) => jobs.push([`openrouter / ${m}`, () => viaOpenRouter(m)]));
if (process.env.GEMINI_API_KEY) gemini.forEach((m) => jobs.push([`gemini / ${m}`, () => viaGemini(m)]));
if (!jobs.length) {
  console.log("Задайте OPENROUTER_API_KEY и/или GEMINI_API_KEY.");
  process.exit(1);
}

for (const [name, run] of jobs) {
  const t0 = Date.now();
  const text = await run().catch((e) => `Ошибка: ${e.message}`);
  console.log(`\n${"=".repeat(70)}\n${name}  (${((Date.now() - t0) / 1000).toFixed(1)} с, ${text.length} символов)\n${"=".repeat(70)}\n${text}`);
}

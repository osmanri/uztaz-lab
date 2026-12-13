export const groups = {
  bundle: ['hook', 'goals', 'plan', 'slides', 'sheet', 'levels', 'quiz', 'tests', 'key'],
  bridge: ['resume', 'retry', 'before', 'explain', 'home', 'key'],
  week: ['day1', 'day2', 'day3', 'day4', 'day5'],
};

export function parseBlocks(task, text) {
  const keys = groups[task];
  const result = {};
  let field;
  for (let line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:#+\s*)?(?:\*\*)?@@(\w+)(?:\*\*)?[:\s]*(.*)$/);
    if (match) {
      field = match[1].toLowerCase();
      if (!keys.includes(field) || Object.hasOwn(result, field)) return null;
      result[field] = '';
      line = match[2];
    }
    if (field) result[field] += line + '\n';
  }
  for (const k of keys) {
    if (!result[k]?.trim()) return null;
    result[k] = result[k].trim();
  }
  return result;
}

export function questions(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length || lines.length > 30) return null;
  const list = [];
  for (const l of lines) {
    const [q, ...o] = l
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((x) => x.trim());
    if (
      !q ||
      o.length < 2 ||
      o.length > 4 ||
      o.some((x) => !x) ||
      new Set(o.map((x) => x.toLowerCase())).size !== o.length
    )
      return null;
    list.push({ q, o, c: 0 });
  }
  return list;
}

export function shuffle(array) {
  const copy = array.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function mix({ q, o, c }) {
  const options = shuffle(o);
  return { q, o: options, c: options.indexOf(o[c]) };
}
export function localDate(date = new Date(), add = 0) {
  const d = new Date(date);
  d.setDate(d.getDate() + add);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export const norm = (s) =>
  s
    .toLowerCase()
    .replace(/[\s«»"'-]/g, '')
    .replace(/[abce]/g, (c) => ({ a: 'а', b: 'б', c: 'с', e: 'е' })[c]);
export function matching(records, ctx) {
  const eq = (r, k) => norm(r[k]) === norm(ctx[k]);
  return records.filter(
    (r) =>
      eq(r, 'subject') &&
      (eq(r, 'grade') || (ctx.topic.trim() && eq(r, 'topic') && norm(r.parallel) === norm(ctx.grade))),
  );
}
// Below this share of points a task is worth revisiting. Anything above is only "the lowest result", not a weak topic.
export const REVIEW_BELOW = 70;
function numbered(tasks, goals) {
  return tasks.map((task, i) => ({ ...task, number: i + 1, goal: goals[i]?.trim() || '' }));
}
export function weakTopics(tasks, goals, below = REVIEW_BELOW) {
  return numbered(tasks, goals)
    .filter((t) => t.percent < below)
    .sort((a, b) => a.percent - b.percent);
}
export function lowestTask(tasks, goals) {
  return numbered(tasks, goals).sort((a, b) => a.percent - b.percent)[0] || null;
}

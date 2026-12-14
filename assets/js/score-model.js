// Each numeric cell produces at most one value. Never extract digits from free text.
export function score(raw, max, marks = false) {
  const text = raw.trim();
  if (!text) return { error: 'missing' };
  if (/^(н|нб|ж|жоқ|abs)$/i.test(text)) return { absent: true };
  if (marks) return /^[2-5]$/.test(text) ? { value: +text } : { error: 'mark' };
  const parts = /^(\d+(?:[.,]\d{1,2})?)(?:\s*\/\s*(\d+))?$/.exec(text);
  if (!parts) return { error: 'format' };
  if (parts[2] && +parts[2] !== max) return { error: 'denominator' };
  const value = Number(parts[1].replace(',', '.'));
  return value <= max ? { value } : { error: 'range' };
}

export function settingsError(maxima, scale) {
  if (maxima.some(m => !Number.isInteger(m) || m < 1) ||
      maxima.reduce((a, b) => a + b, 0) > 200) return 'maximum';
  if (!scale.every(Number.isInteger) || !(0 < scale[0] && scale[0] < scale[1] &&
      scale[1] < scale[2] && scale[2] <= 100)) return 'scale';
}

export function evaluate(cells, maxima, scale, marks) {
  const parts = cells.map((v, i) => score(v, maxima[i], marks));
  if (parts[0].absent && parts.slice(1).every((p, i) => p.absent || !cells[i + 1].trim())) {
    return { absent: true };
  }
  const bad = parts.findIndex(p => p.error || p.absent);
  if (bad >= 0) return { error: parts[bad].error || 'absence', index: bad };
  if (marks) return { mark: parts[0].value };
  const values = parts.map(p => p.value);
  const total = Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
  const max = maxima.reduce((a, b) => a + b, 0);
  const percent = Math.round(total * 100) / max;
  const mark = 2 + scale.filter(threshold => percent >= threshold).length;
  return { total, percent, mark, values };
}

export function gradeStats(g, n) {
  const pct = count => Math.round(count * 1000 / n) / 10;
  return {
    n, g, usp: pct(n - g[2]), kach: pct(g[4] + g[5]),
    sou: Math.round((100 * g[5] + 64 * g[4] + 36 * g[3] + 16 * g[2]) * 10 / n) / 10,
    avgMark: Math.round((2 * g[2] + 3 * g[3] + 4 * g[4] + 5 * g[5]) * 100 / n) / 100,
  };
}

export function summarize(rows, maxima, byTask = maxima.length > 1) {
  const present = rows.filter(r => !r.absent);
  const n = present.length;
  if (!n) return null;
  const g = { 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of present) g[row.mark]++;
  return {
    ...gradeStats(g, n), absent: rows.length - n,
    lv: { high: g[5], mid: g[3] + g[4], low: g[2] },
    avgP: maxima.length ? Math.round(present.reduce((sum, r) => sum + r.percent, 0) * 10 / n) / 10 : null,
    tasks: byTask ? maxima.map((max, i) => ({
      max, percent: Math.round(present.reduce((sum, r) => sum + r.values[i], 0) * 1000 / (n * max)) / 10,
      zero: present.filter(r => r.values[i] === 0).length
    })) : []
  };
}

// Keep empty spreadsheet cells, including a missing final score. Reject extra columns.
export function clipboard(text, school, tasks, column) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  const separator = text.includes('\t') ? '\t' : /[;|]/;
  let rows = lines.map(line => line.split(separator).map(v => v.trim()));
  const first = rows[0];
  const label = /^(балл[ы]?|оценка|бал[л]?|баға|score|points)$/i;
  if (rows.length > 1 && (school
    ? /^(класс|сынып|class)$/i.test(first[0]) && /^(предмет|пән|subject)$/i.test(first[1])
    : label.test(first.at(-1)) && (first.length === 1 || /^(фио|фамилия|ученик|аты-жөні|оқушы|name)$/i.test(first[0])))) rows.shift();
  if (!school && tasks === 1 && rows.every(r => r.length === 1)) {
    const words = rows[0][0].split(/\s+/);
    if (rows.length === 1 && words.length > 1 && words.every(w => /^\d+(?:[.,]\d+)?(?:\/\d+)?$/.test(w))) {
      rows = words.map(w => [w]);
    } else {
      rows = rows.map(([v]) => {
        const m = /^([\p{L}.’' -]+)\s+(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)$/u.exec(v);
        return m ? [m[1].trim(), m[2]] : [v];
      });
    }
  }
  const width = school ? 4 : tasks + 1;
  return rows.map(r => {
    // A blank cell in one Excel column must not erase the other tasks or the name.
    if (r.every(v => !v)) {
      const start = !school && column === 0 && (r.length === tasks || r.length === 1) ? 1 : column;
      if (r.length === width) return r;
      const offset = !school && r.length === tasks ? 1 : start;
      if (offset + r.length > width) throw new Error('columns');
      return Array(offset).concat(r);
    }
    if (school && r.length === 3) return [r[0], r[1], '', r[2]];
    if (school && r.length === 4) return r;
    if (!school && r.length === width) {
      // Two numerical columns are ambiguous. Do not discard the first as a name.
      if (/^[-+]?\d+(?:[.,/]\d+)?$/.test(r[0])) throw new Error('columns');
      return r;
    }
    if (!school && r.length === tasks) {
      // Score-only paste must not overwrite the names in the first column.
      if (tasks > 1 && /\p{L}/u.test(r[0]) && !score(r[0], 200).absent) throw new Error('columns');
      if (tasks > 1 || column || !/\p{L}/u.test(r[0]) || score(r[0], 200).absent) return [, ...r];
    }
    if (r.length === 1) {
      const pos = !school && column === 0 && (!/\p{L}/u.test(r[0]) || score(r[0], 200).absent) ? 1 : column;
      const arr = [];
      arr[pos] = r[0];
      return arr;
    }
    throw new Error('columns');
  });
}

await globalThis.window?.ULPrivate?.ready;
import { sorExportReady } from './sor-export-ready.js?v=1';
import { grid, tr } from './score-grid.js?v=12';
import {weakTopics, lowestTask, REVIEW_BELOW} from '/lesson/model.js?v=4';
/* SOR/SOCh results analysis: all numbers are computed here, the AI only writes the text around them. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('anGo')) return;
  try { $('anCode').value = window.ULPrivate.local.getItem('ai_code') || ''; } catch (e) {}

  var stats = null;
  const reportLang = (ru, kk) => $('anLang').value === 'kk' ? kk : ru;
  const kindLabel = () => $('anKind').value === 'СОР' ? reportLang('СОР','БЖБ') : reportLang('СОЧ','ТЖБ');
  const heading = () => [
    [reportLang('Анализ','Талдау'), kindLabel()].join(' '),
    ...['anPeriod','anSubj','anGrade'].map(id => $(id).value.trim())
  ].filter(Boolean).join(' · ');
  let texts = {};
  const readyCopy = {
    anCountLabel: tr('Проверено работ', 'Тексерілген жұмыс'),
    anSuccessLabel: tr('Успеваемость','Үлгерім'), anQualityLabel: tr('Качество знаний','Білім сапасы'),
    anWord: tr('Скачать в Word','Word жүктеу'), anBackToScores:tr('К таблице баллов','Балдар кестесіне'),
    anReportLangLabel: tr('Язык отчёта','Есеп тілі'), anLongSummary:tr('Текст анализа','Талдау мәтіні'),
    anChanged: tr('Данные изменились. Нажмите «Проверить работы», чтобы обновить отчёт.', 'Деректер өзгерді. Есепті жаңарту үшін «Жұмыстарды тексеру» батырмасын басыңыз.')
  };
  Object.entries(readyCopy).forEach(([id,txt])=>$(id).textContent=txt);
  $('anBackToScores').addEventListener('click',event=>{
    const first=$('anSheet').querySelector('.sg-score');if(!first)return;
    event.preventDefault();first.focus({preventScroll:true});first.scrollIntoView({block:'center',behavior:'instant'});
  });
  function revealReady(){
    $('anChanged').hidden=true;$('anReadyTitle').focus({preventScroll:true});
    $('anRes').scrollIntoView({block:'start',behavior:'instant'});
  }
  let pendingChart;
  function stopChart() { pendingChart?.(); pendingChart = null; }
  function renderReport(s) {
    stopChart();
    const grade=$('anGrade').value.trim();
    $('anPrintHeading').textContent=heading();
    $('anReadyTitle').textContent=tr('Готовый отчёт','Дайын есеп')+(grade?' · '+grade:'');
    $('anCountVal').textContent=s.n;$('anSuccessVal').textContent=dc(s.usp)+'%';$('anQualityVal').textContent=dc(s.kach)+'%';
    $('anNums').innerHTML = table(s) + bars(s);
    $('anText').innerHTML = texts[$('anLang').value] || md(localDraft(s));
    $('anFocus').textContent = focusText(s);
  }
  $('anLang').addEventListener('change', () => {
    if (stats) renderReport(stats);
  });

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function dc(v) { return String(v).replace('.', ','); }
  function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0; }


  const read = grid('an', function () {
    stopChart();
    if(stats){$('anChanged').hidden=false;$('anAnalysisDetails').open=false;}
    stats = null;
    texts = {};
    $('anRes').hidden = true;
    $('anText').replaceChildren();
    $('anNums').replaceChildren();
    err('');
  });
  function bars(s) {
    var rows = [['«5»', s.g[5], '#2e8b57'], ['«4»', s.g[4], '#4a7bd0'], ['«3»', s.g[3], '#e8b73c'], ['«2»', s.g[2], '#c0392b']];
    return '<div class="an-bars">' + rows.map(function (r) {
      var w = s.n ? r[1] / s.n * 100 : 0;
      return '<div class="an-bar"><span>' + r[0] + '</span><div><i style="width:' + w + '%;background:' + r[2] + '"></i></div><b>' + r[1] + ' (' + dc(pct(r[1], s.n)) + '%)</b></div>';
    }).join('') + '</div>';
  }

  function table(s) {
    var r = [[reportLang('Писали работу','Жұмысты жазғандар'), s.n], ['«5»', s.g[5]], ['«4»', s.g[4]], ['«3»', s.g[3]], ['«2»', s.g[2]],
      [reportLang('Успеваемость','Үлгерім'), dc(s.usp) + '%'], [reportLang('Качество знаний','Білім сапасы'), dc(s.kach) + '%'], [reportLang('СОУ','ОДД'), dc(s.sou) + '%'], [reportLang('Средняя оценка','Орташа баға'), dc(s.avgMark)]];
    r.push([reportLang('Отсутствовали', 'Келмеді'), s.absent]);
    if (s.mode === 'points') {
      r.push([reportLang('Средний процент выполнения','Орындаудың орташа пайызы'), dc(s.avgP) + '%'],
        [reportLang('Высокий уровень','Жоғары деңгей') + ' (≥ ' + s.t[2] + '%)', s.lv.high],
        [reportLang('Средний уровень','Орта деңгей') + ' (' + s.t[0] + '% ≤ x &lt; ' + s.t[2] + '%)', s.lv.mid],
        [reportLang('Низкий уровень','Төмен деңгей') + ' (&lt; ' + s.t[0] + '%)', s.lv.low]);
    }
    if (s.tasks.length) {
      s.tasks.forEach((task, i) => {
        r.push([reportLang('Задание №', 'Тапсырма №') + (i+1) + (s.goals[i] ? ' · '+esc(s.goals[i]) : '') + reportLang(' · средний результат', ' · орташа нәтиже'),
          dc(task.percent) + '% · ' + reportLang('нулевых работ — ', 'нөл бал алғандар — ') + task.zero]);
      });
      const review = weakTopics(s.tasks, s.goals);
      if (review.length) r.push([reportLang('Для повторения', 'Қайталауға') + ' (&lt; ' + REVIEW_BELOW + '%)', review.map(t => '№' + t.number).join(', ')]);
    }
    return '<table class="an-table"><tbody>' + r.map(function (x) { return '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>'; }).join('') + '</tbody></table>';
  }

  function summary(s) {
    var t = 'Писали: ' + s.n + '. «5» — ' + s.g[5] + ', «4» — ' + s.g[4] + ', «3» — ' + s.g[3] + ', «2» — ' + s.g[2] +
      '. Успеваемость ' + s.usp + '%, качество знаний ' + s.kach + '%, СОУ ' + s.sou + '%, средняя оценка ' + s.avgMark + '.';
    if (s.mode === 'points') t += ' Средний процент выполнения ' + s.avgP + '%. Уровни: высокий ' + s.lv.high + ', средний ' + s.lv.mid + ', низкий ' + s.lv.low + '.';
    if (s.tasks.length) t += ' Средний процент по заданиям: ' + s.tasks.map((task,i) => '№' + (i+1) + ' ' + (s.goals[i]||'') + ' — ' + task.percent + '%').join(', ') + '.';
    return t;
  }

  // Only tasks below the threshold are called weak; a strong class just gets its lowest result.
  function focusText(s) {
    if (!s.tasks?.length) return '';
    const targets=weakTopics(s.tasks,s.goals);
    if (targets.length) return reportLang('Нужно повторить (ниже '+REVIEW_BELOW+'% баллов): ', 'Қайталау керек ('+REVIEW_BELOW+'% ұпайдан төмен): ') + targets.slice(0,3).map(taskLine).join('; ') + reportLang('. Причину уточните по работам.', '. Себебін жұмыстардан нақтылаңыз.');
    const low=lowestTask(s.tasks,s.goals);
    return reportLang('Все задания выполнены не ниже '+REVIEW_BELOW+'%. Самый низкий результат: ', 'Барлық тапсырма '+REVIEW_BELOW+'% және одан жоғары орындалды. Ең төмен нәтиже: ') + taskLine(low) + '.';
  }
  // Draft written here from the numbers, without AI: the teacher gets a text even with no free AI requests left.
  function localDraft(s) {
    const who = [kindLabel(), ...['anPeriod','anSubj','anGrade'].map(id => $(id).value.trim())].filter(Boolean).join(', ');
    const lines = [reportLang('### Анализ результатов', '### Нәтижелерді талдау') + (who ? ': ' + who : ''),
      reportLang('Работу писали ', 'Жұмысты жазғандар: ') + s.n + reportLang(' учащихся', ' оқушы') + (s.absent ? reportLang(', отсутствовали ', ', келмегендер: ') + s.absent : '') + '.',
      '- ' + reportLang('Успеваемость ', 'Үлгерім ') + dc(s.usp) + '%, ' + reportLang('качество знаний ', 'білім сапасы ') + dc(s.kach) + '%, ' + reportLang('СОУ ', 'ОДД ') + dc(s.sou) + '%.',
      '- ' + reportLang('Оценки: «5» — ', 'Бағалар: «5» — ') + s.g[5] + ', «4» — ' + s.g[4] + ', «3» — ' + s.g[3] + ', «2» — ' + s.g[2] + '.'];
    if (s.mode === 'points') lines.push('- ' + reportLang('Уровни: высокий — ', 'Деңгейлер: жоғары — ') + s.lv.high + reportLang(', средний — ', ', орта — ') + s.lv.mid + reportLang(', низкий — ', ', төмен — ') + s.lv.low + '.');
    const f = focusText(s);
    if (f) lines.push('- ' + f);
    const hard = $('anHard').value.trim();
    if (hard) lines.push('- ' + reportLang('Затруднения по наблюдению учителя: ', 'Мұғалім байқаған қиындықтар: ') + hard);
    if (s.tasks.length && !weakTopics(s.tasks, s.goals).length) {
      lines.push(reportLang('### Что делать дальше', '### Әрі қарай не істеу керек'),
        '- ' + reportLang('Предложить классу применить изученное в новой задаче.', 'Сыныпқа үйренгенін жаңа тапсырмада қолдануды ұсыну.'));
      return lines.join('\n');
    }
    lines.push(reportLang('### Что делать дальше', '### Әрі қарай не істеу керек'),
      '- ' + (s.tasks.length ? reportLang('Провести работу над ошибками по заданиям из списка для повторения.', 'Қайталау тізіміндегі тапсырмалар бойынша қатемен жұмыс жүргізу.') : reportLang('Разобрать типичные ошибки по работам учащихся.', 'Оқушы жұмыстарындағы жиі қателерді талдау.')),
      '- ' + reportLang('Дать учащимся с низким уровнем задания базового уровня и проверить их через неделю.', 'Төмен деңгейдегі оқушыларға базалық тапсырма беріп, бір аптадан кейін тексеру.'),
      reportLang('_Черновик собран по цифрам без ИИ. Кнопка «Написать текст анализа» сделает развёрнутый текст._', '_Жоба ЖИ-сіз сандар бойынша құрылды. «Талдау мәтінін жазу» батырмасы толық мәтін жазады._'));
    return lines.join(String.fromCharCode(10));
  }
  function taskLine(item) { return '№' + item.number + (item.goal ? ' (' + item.goal + ')' : '') + ' — ' + dc(item.percent) + '%'; }
  function err(t) { $('anErr').textContent = t || ''; $('anErr').hidden = !t; }

  // Status Button: "Проверить работы" -> "Проверяем…" -> the real count, or the reason in #anErr
  $('anGo').addEventListener('click', function (event) {
    err('');
    var s;
    return ULStatus(this, {
      busy: tr('Проверяем…', 'Тексерілуде…'),
      get done() { var n = s ? s.rows.filter(function (r) { return !r.absent; }).length : 0; return tr('Проверено работ: ', 'Тексерілген жұмыс: ') + n; },
      fail: tr('Не удалось проверить. Повторить', 'Тексеру болмады. Қайталау')
    }, function () {
      s = read();
      if (!s) return false;
      if (stats && stats.rows === s.rows) { revealReady(); return true; }
      stats = { ...s };
      const choices = weakTopics(s.tasks, s.goals);
      $('anGoalPicker').hidden = choices.length < 2;
      $('anGoalLabel').textContent = tr('Что повторить за 5 минут?', '5 минутта нені қайталау керек?');
      $('anGoalChoice').replaceChildren(...choices.map(item => new Option(taskLine(item), String(item.number))));
      $('anRes').hidden = false;
      renderReport(s);
      // An actual check, not restoring a draft, auto-demo or changing the report language.
      revealReady();
      if (event.isTrusted) pendingChart = window.ULStudioMotion?.onceVisible($('anNums').querySelector('.an-bars'), 'studio-calculated');
      return true;
    });
  });

  $('anRemedy').addEventListener('click',()=>{
    if(!stats)return;
    const choices=weakTopics(stats.tasks,stats.goals);
    const selected=choices.find(item=>String(item.number)===$('anGoalChoice').value) || choices[0];
    const targets=selected?[selected]:[];
    const low=lowestTask(stats.tasks,stats.goals);
    const notes=targets.length
      ? targets.map(item=>tr('Нужно повторить: задание ','Қайталау керек: тапсырма ')+taskLine(item))
      : low ? [tr('Повторять обязательно нечего. Самый низкий результат: задание ','Міндетті қайталау жоқ. Ең төмен нәтиже: тапсырма ')+taskLine(low)] : [];
    const hard=$('anHard').value.trim();
    if(hard) notes.unshift(hard);
    const draft={
      subject:$('anSubj').value,grade:$('anGrade').value,
      topic:targets[0]?.goal||hard.slice(0,200)||$('anPeriod').value,
      note:[[kindLabel(), $('anPeriod').value].filter(Boolean).join(' '), ...notes, tr('Качество знаний ','Білім сапасы ')+dc(stats.kach)+'%'].join('\n')
    };
    try{
      window.ULPrivate.session.setItem('ul_remedy',JSON.stringify(draft));
      location.assign('/lesson#memory');
    }catch{err(tr('Разрешите хранение данных в браузере.','Браузерде дерек сақтауға рұқсат беріңіз.'))}
  });
  // shell.js is deferred and may load after this module.
  if (location.hash === '#scan' && document.querySelector('#anSheet .sg-score')?.value) {
    if (window.ULStatus) $('anGo').click();
    else document.addEventListener('DOMContentLoaded', () => $('anGo').click(), { once: true });
  }
  // /sor-analysis?demo=1: a filled example class, so a teacher can try the whole flow at once
  if (new URLSearchParams(location.search).get('demo') && !window.UL_I18N?.restoring && !document.querySelector('#anSheet .sg-score')?.value) {
    $('anMode').value = 'tasks';
    $('anMode').dispatchEvent(new Event('change', { bubbles: true }));
    const demo = document.querySelector('#anSheet [data-do=demo]');
    if (demo) {
      if (!$('anSubj').value) $('anSubj').value = tr('Математика', 'Математика');
      if (!$('anGrade').value) $('anGrade').value = '7 «А»';
      if (!$('anPeriod').value) $('anPeriod').value = tr('за 2 четверть', '2-тоқсан');
      demo.click();
      setTimeout(() => $('anGo').click(), 50);
    }
  }

  function md(text) {
    var html = '', list = false;
    text.split('\n').forEach(function (line) {
      var l = esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (/^\s*[-•*]\s+/.test(line)) { if (!list) { html += '<ul>'; list = true; } html += '<li>' + l.replace(/^\s*[-•*]\s+/, '') + '</li>'; return; }
      if (list) { html += '</ul>'; list = false; }
      if (/^#{1,4}\s/.test(line)) html += '<h4>' + l.replace(/^#{1,4}\s/, '') + '</h4>';
      else if (/^_.+_$/.test(line.trim())) html += '<p class="an-note"><i>' + l.trim().slice(1, -1) + '</i></p>';
      else if (line.trim()) html += '<p>' + l + '</p>';
    });
    return html + (list ? '</ul>' : '');
  }

  $('anAi').addEventListener('click', function () {
    if (!stats) return;
    var b = this, requested = stats;
    const lang = $('anLang').value;
    var subject = $('anSubj').value.trim();
    if (!subject) { err('Укажите предмет: он нужен для текста анализа.'); return; }
    err('');
    var job = ULAi.start(b, tr('Пишем анализ…', 'Талдау жазылуда…'));
    var code = $('anCode').value.trim();
    try { window.ULPrivate.local.setItem('ai_code', code); } catch (e) {}
    var notes = summary(stats) + ($('anHard').value.trim() ? ' Затруднения по данным учителя: ' + $('anHard').value.trim() : '');
    fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: job.signal,
      body: JSON.stringify({ task: 'soch', subject: subject, grade: $('anGrade').value, topic: kindLabel() + ' ' + $('anPeriod').value, notes: notes, lang: $('anLang').value, code: code })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (requested !== stats || lang !== $('anLang').value) return;
      if (res.status !== 'success') { err(res.message || 'Не удалось получить текст.'); return; }

      texts[lang] = md(res.text);
      $('anText').innerHTML = texts[lang];
    }).catch(function () { if (requested === stats && !job.cancelled) err('Нет связи с сервером.'); }).then(function () { job.stop(); });
  });

  const recentDownloads=new Map();
  $('anWord').addEventListener('click', function () {
    if (!stats) return;
    const lang=$('anLang').value,t=performance.now();
    const format=window.ULDocx?.toPdf?'pdf':'docx';
    if (!sorExportReady(format)) return;
    const last=recentDownloads.get(format);
    if(last?.stats===stats && last.lang===lang && t-last.time<1000)return;
    var title = heading();
    const report = $('anText').cloneNode(true);
    if (!texts[$('anLang').value]) report.querySelector('.an-note:last-child')?.remove();
    var file = window.ULDocx.download(title, $('anNums').querySelector('table').outerHTML + report.innerHTML, title);
    recentDownloads.set(format,{stats,lang,time:t});
    if (window.ULToast) window.ULToast(tr('Начато скачивание: ', 'Жүктеу басталды: ') + file);
  });


  let recloseAnalysis=false;
  window.addEventListener('beforeprint',()=>{if(stats&&!$('anAnalysisDetails').open){recloseAnalysis=true;$('anAnalysisDetails').open=true;}});
  window.addEventListener('afterprint',()=>{if(recloseAnalysis)$('anAnalysisDetails').open=false;recloseAnalysis=false;});
  $('anPrint').addEventListener('click', function () { if (stats) window.print(); });

  $('anCsv').addEventListener('click', function () {
    if (!stats) return;
    const header = ['№', ...stats.tasks.map((task, i) => '№' + (i+1) + ' / ' + task.max)];
    if (stats.maxima.length) header.push(tr('Балл','Бал'), '%');
    header.push(tr('Оценка','Баға'));
    const rows = stats.rows.map(row => {
      if (row.absent) return [row.number, ...Array(header.length-2).fill(''), tr('Н','Ж')];
      return [row.number, ...(stats.tasks.length ? row.values : []),
        ...(stats.maxima.length ? [row.total, Math.floor(row.percent * 100) / 100] : []), row.mark];
    });
    const csv = [header, ...rows].map(row => row.join(';').replace(/(\d)\.(\d)/g, '$1,$2')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff', csv], {type:'text/csv;charset=utf-8'}));
    a.download = 'ustaz-results.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();

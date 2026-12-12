/* Attestation checklist: progress is kept in localStorage, nothing is sent anywhere. */
(function () {
  var list = document.getElementById('attList');
  if (!list) return;
  var STEPS = [
    ['Документы', [
      'Проверить стаж и категорию, на которую подаётся заявление',
      'Собрать копии дипломов и документов о курсах повышения квалификации',
      'Подготовить заявление и согласие на обработку данных'
    ]],
    ['Портфолио', [
      'Описать педагогический опыт: проблема, методы, результат',
      'Подобрать доказательства: грамоты, отзывы, фото работ учеников',
      'Добавить результаты учеников по четвертям и итоговым работам',
      'Оформить участие в конкурсах, семинарах и методических объединениях'
    ]],
    ['Уроки', [
      'Выбрать уроки для показа и составить краткосрочные планы',
      'Подготовить критерии оценивания и дескрипторы к каждому',
      'Сделать презентации или цифровые материалы к урокам',
      'Провести пробный урок и получить обратную связь коллег'
    ]],
    ['Самоанализ', [
      'Написать самоанализ: цели, трудности, результат, выводы',
      'Подготовить ответы на вопросы о методах и результатах учеников'
    ]],
    ['Перед подачей', [
      'Проверить все сроки и формат подачи',
      'Распечатать и собрать материалы в одну папку'
    ]]
  ];
  var KEY = 'att_done_v1';
  var done = {};
  try { done = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}

  var total = 0;
  var html = '';
  STEPS.forEach(function (g, gi) {
    html += '<div class="att-group"><h3>' + g[0] + '</h3>';
    g[1].forEach(function (t, ti) {
      var id = gi + '-' + ti;
      total++;
      html += '<label class="att-item"><input type="checkbox" data-id="' + id + '"' + (done[id] ? ' checked' : '') + '><span>' + t + '</span></label>';
    });
    html += '</div>';
  });
  list.innerHTML = html;

  var fill = document.getElementById('attFill');
  var count = document.getElementById('attCount');
  function update() {
    var n = list.querySelectorAll('input:checked').length;
    fill.style.width = (n / total * 100) + '%';
    count.textContent = n === total
      ? 'Всё готово. Проверьте сроки подачи.'
      : 'Выполнено ' + n + ' из ' + total;
  }
  update();
  list.addEventListener('change', function (e) {
    var cb = e.target;
    if (!cb.dataset.id) return;
    if (cb.checked) done[cb.dataset.id] = 1; else delete done[cb.dataset.id];
    try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (err) {}
    update();
  });
  document.getElementById('attReset').addEventListener('click', function () {
    if (!confirm('Сбросить все отметки?')) return;
    done = {};
    try { localStorage.removeItem(KEY); } catch (e) {}
    list.querySelectorAll('input').forEach(function (i) { i.checked = false; });
    update();
  });
})();

# D01 · Инвентаризация компонентов

Срез 6f4a5b7, SW 6ad93d738599. Общая команда сравнения навигации —
«Все инструменты» (/for-teachers/app); запуск конкретного инструмента
и логотип → главная имеют другие назначения. Пара рабочего действия:
«запустить / отменить, сбросить или вернуться». Справка, печать и
вкладки не маскируются под запуск.

| Экран / имеющийся класс | Принятое назначение | Текущие различия и состояния | Ответственный слой |
|---|---|---|---|
| Шапка .site-header .nav-link, .hdr-icon | Переход в раздел; поиск, помощь, профиль отдельно | Активный светло-синий пункт, .hdr-icon ≥44px, контур фокуса; desktop menu скрывается ≤991px, shell скрыт в print | shell.css / shell.js (main.css базовый) |
| Нижнее меню .tabbar a | Те же разделы на мобильном, aria-current | Только ≤991px, 48px минимум, радиус 12px, 3px focus; фиксированная позиция намеренно, safe area, скрыто в print | shell.css / shell.js |
| Главная .td-act[data-an-glowing-card], .td-all a, #tdPinned .td-tool | Три первичных сценария, каталог и быстрые плитки вторичны | V4a/V5 градиенты/иллюстрации и свечение при неизменном hitbox, V6 оттенки плиток; hidden у истории меняет раскладку, фокус не зависит от движения, day-art не печатается | home.css / home.js |
| Каталог .catalog-card-actions > a.btn-primary, .btn-how-it-works, .fav-btn | Запуск, справка, избранное отдельно | V6 предметный тон запуска, белый контур справки, aria-pressed у звезды; скрытие карточек через hidden/is-hidden, focus; запуск и справка ≥44px, нет обещанного печатного листа каталога | catalog-find.css / catalog-search.js |
| Общие .an-blue/.an-duo/.an-status, .an-start/.an-slide/.an-white, .an-follow | Основное действие, следующий шаг, вторичная команда/навигация, переключатель | 44/48px, .an-sm 40/44 coarse, 12px угол. [hidden]/.d-none принудительно скрыты; disabled/aria-disabled приглушены, но блокировку активации обеспечивает логика. Контур 3px, busy/done/fail знак+цвет, reduced motion. Не полагаться на .an для исключения из print | an-buttons.css / an-buttons.js |
| Таймер #ulBrand, .ul-inline-action, #btnMainAction, #btnReset | Логотип/язык/офлайн отдельно от рабочего запуска/сброса | 48px wordmark, рабочие 44px+, общий focus, T01 native hidden для skip/add; print исключает wordmark и chrome, embed не добавляет wordmark; логика таймера локальна | brand.js / tool-brand.css / material-chrome.css, поведение в инструменте |
| СОР .sb-a, .sb-x, .sb-tabs, #sbPrint | Перестановка/копия/удаление, выбор варианта, печать | Локально .sb-a 36px, 44px coarse; mapper .an-white.an-sm влияет на computed, .sb-x 44×44 и красный; крайние стрелки disabled; focus 3px, скрытые bar acts; печатный iframe выводит выбранный документ, не равно Ctrl+P | sor-builder.css / sor-builder.js |
| Доска .lesson-tabs a, #timer, #reset, #expand, #print | Навигация, запуск/пауза, сброс и fullscreen; отдельный бумажный документ | Тёмная сцена, светлый контур, #timer an-duo, native hidden/disabled крайних стрелок, локальный focus; print показывает только #print | lesson/style.css / board.js / common.js |

Один ответственный слой определяет семантику/визуальное состояние, конкретный
инструмент сохраняет обработчики. Не применять глобальную замену автоматически.
Исторические V1–V4 меняли оболочку/кнопки, V5 вернул иллюстрации и движение
внутри карточек; V6 commit 0b1363f добавил предметные оттенки каталога.

## Текущие измерения Chromium при 390 RU / 1280 KK

- Навигация: desktop nav 0×0 на мобильном; tabbar 126×52, desktop nav
  74×37 и tabbar 0×0 на 1280. Основная карточка 342×129 (20px радиус)
  и 342×236 (25px); переход каталога 180×44/179×44, 12px.
- CTA каталога 292×44/326×44, белый текст поверх градиента; справка
  белая с тёмным текстом и та же высота. Избранное 150×44/168×44.
- Таймер #ulBrand 48px, #btnMainAction 48px, #btnAddMinute 44px;
  #btnSkipStage display:none, hidden=true 0×0 в обычном отсчёте.
- СОР #sbPrint 44px и #sbNew 56/44px; выбор вариантов имеет
  контейнер 64/52px. Доска timer 48px, reset и expand по 44px,
  навигационная ссылка 37/47px — не рабочие кнопки таймера.
- Измерены фактические DOM прямоугольники и стили с V6/актуальным
  T01. Градиент нельзя оценивать по transparent backgroundColor;
  предыдущие 24 Chromium V6 сценария и независимые point-sampled
  контрасты 5.78:1–7.26:1 относятся к своему точному срезу, не
  новой единой серии 200%. Исторические semantic-state 8/8 также
  отдельное доказательство.

Статические проверки общего href, разделения tool launch, hidden/disabled,
печатного iframe СОР, #print урока и явных mapper timer пройдены на 6f4a5b7.
Точный исходный локальный c9ca43f отсутствует; заметки origin/claude/ux-tools
353b8ca и ранний tool-ui — исторические сведения, не проверка этой сборки.
Физический проектор, Safari, диктор, новая 200% серия и бумажная печать
отдельно; фокус входа в справочный диалог — D08. Контраст и рабочие токены — D02.

Повтор: зафиксировать git rev-parse HEAD, SW VERSION и чистоту;
RU/KK 390/1280 на /, /for-teachers/app/, /app/countdown.html,
/sor-builder/, /lesson/#board; вычисленные color/backgroundImage,
borderRadius, outlineWidth, display, opacity и rect. Проверить обычное
и фокус/disabled/hidden/печатные состояния, ученический лист без ключа.
Сценарии tests/design-action-states.py, design-catalog-v6-browser.py,
countdown-visibility-browser.py, template-browser.py, lesson-tools-browser.py.

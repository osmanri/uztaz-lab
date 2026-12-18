# A11 · объединённая регрессия, 18 декабря 2026

## Первый полный прогон репрезентативной матрицы

Точный исходный коммит `e45d4b06764f5b7ead87d321f89fb32fd3abe6a1`, рабочий офлайн-кеш `179af43e06bf`, соответствующий GitHub-коммит `dfb777ec89af872c952575df1fe9eb46debbc2f0`. Тесты запущены на неизменяемом архиве этого коммита: перед и после проверены все Git blob и соответствие кеша. 39 отдельных существующих сценариев покрывают 47 инструментов. Запрошенные размеры 390 и 1280 px там, где скрипт поддерживает выбор ширины; остальные сохраняют собственные размеры. Локальный Chromium, синтетические данные, два параллельных исполнителя. Офлайн-эмуляция и остановленный origin — разные режимы, учитываются только там, где конкретный тест их проверял.

**Результат: 38/39 скриптов прошли, 46/47 инструментов без отказа всех назначенных им скриптов.** 420 строк PASS, включая вспомогательные проверки внутри некоторых тестов; это не 420 независимых комбинаций и не предметная экспертиза. Единственный сбой — `spinner-round-browser.py`, RU/1280, доступный локальный сервер: после закрытия окна результата флажок «Без повторов» остался unchecked, сначала был disabled, затем снова стал доступен. Остальные 7/8 проверок этого скрипта и отдельные физические действия **в эмулированном браузере** T03 прошли. Причина ещё не доказана независимо, нельзя списывать на нестабильность теста.

| Карточка | Скрипт | Результат | Строк PASS |
|:--|:--|:--|--:|
| T01 | `tests/countdown-visibility-browser.py` | прошёл | 8 |
| T02 | `tests/randomizer-narrow-browser.py` | прошёл | 8 |
| T03 | `tests/spinner-physical-browser.py` | прошёл | 24 |
| T03 | `tests/spinner-round-browser.py` | отказ | 7 |
| T04 | `tests/quiz-battle-browser.py` | прошёл | 8 |
| T05 | `tests/word-match-browser.py` | прошёл | 8 |
| T06 | `tests/sentence-builder-browser.py` | прошёл | 8 |
| T07 | `tests/escape-room-browser.py` | прошёл | 8 |
| T08 | `tests/crossword-print-browser.py` | прошёл | 8 |
| T09, T10 | `tests/board-and-cards-browser.py` | прошёл | 16 |
| T11, T12 | `tests/ideas-and-qr-browser.py` | прошёл | 32 |
| T13, T14 | `tests/cloud-and-detective-browser.py` | прошёл | 16 |
| T15, T16 | `tests/timeline-and-map-browser.py` | прошёл | 16 |
| T17, T18 | `tests/fractions-and-coordinates-browser.py` | прошёл | 16 |
| T19, T20 | `tests/equations-and-graphs-browser.py` | прошёл | 16 |
| T21, T22 | `tests/examples-and-loto-browser.py` | прошёл | 16 |
| T23, T24 | `tests/shop-and-tasks-browser.py` | прошёл | 16 |
| T25, T26 | `tests/mental-and-composition-browser.py` | прошёл | 16 |
| T27, T28 | `tests/probability-and-pythagoras-browser.py` | прошёл | 16 |
| T29 | `tests/time-browser.py` | прошёл | 8 |
| T30 | `tests/python-runtime-browser.py` | прошёл | 8 |
| T31 | `tests/code-debugger-browser.py` | прошёл | 4 |
| T31 | `tests/code-debugger-cold-browser.py` | прошёл | 8 |
| T32 | `tests/economic-model-browser.py` | прошёл | 8 |
| T33 | `tests/electric-circuits-browser.py` | прошёл | 8 |
| T34 | `tests/lens-simulator-browser.py` | прошёл | 8 |
| T35 | `tests/motion-simulator-browser.py` | прошёл | 8 |
| T36 | `tests/periodic-table-browser.py` | прошёл | 8 |
| T37 | `tests/molecule-constructor-browser.py` | прошёл | 8 |
| T38 | `tests/cell-structure-browser.py` | прошёл | 8 |
| T39 | `tests/photosynthesis-browser.py` | прошёл | 8 |
| T40 | `tests/aac-board-browser.py` | прошёл | 8 |
| T41 | `tests/adapted-task-builder-browser.py` | прошёл | 8 |
| T42 | `tests/adaptive-reader-browser.py` | прошёл | 8 |
| T43 | `tests/differentiated-tasks-browser.py` | прошёл | 8 |
| T44 | `tests/grammar-trainer-browser.py` | прошёл | 8 |
| T45 | `tests/reading-comprehension-browser.py` | прошёл | 9 |
| T46 | `tests/syllable-builder-browser.py` | прошёл | 8 |
| T47 | `tests/visual-schedule-browser.py` | прошёл | 8 |

Это снимок до исправления T03; его нельзя заменять результатом более узкой удачной выборки. Дальше: воспроизвести отказ, исправить без ослабления проверки, провести повторный прогон точной версии. Ни этот отчёт, ни последующие браузерные результаты не подтверждают реальный MS Office, физический диктор/устройства, P02–P06, пилот школы или разрешение A13.

## T03 · причина и исправление

В первоначальной версии нативный `close` происходит после скрытия диалога. Управляемая доставка только зарегистрированного приложением callback при реальном нативном событии доказала последовательность: Tab переводит фокус на `noRepeat`, старый callback перехватывает его на `spinBtnWrap`, доверенные Space down/up запускают незапланированное вращение (4/4 исходных комбинаций ожидаемо красные). У первого кандидата с условным фокусом появилась другая регрессия: если во время вращения выбрать доступное readonly поле имён, нативное закрытие возвращает старый фокус в поле даже в конце последнего круга (4/4 контрольных комбинаций). Первый кандидат отклонён.

В принятом кандидате перед `showModal` выбирается штатная цель нативного возврата (Spin или NewRound) с `preventScroll`, а поздний callback удалён. Новый тест `tests/spinner-close-focus-browser.py`: на точно этой версии 24/24 сценария (два пути × RU/KK × 320/390/1280 × online/подготовленный browser-offline). Независимо 16/16 сценариев направления фокуса, в том числе с физически остановленным локальным origin; обычный раунд 8/8 и отдельный rapid/cancel/normal/reduced 8/8. Трасса фиксирует действительные события клавиатуры и не допускает третьего непреднамеренного результата. До открытия окна прокрутка сохранена; после последнего результата фокус на «Новый круг». Это Chromium, не реальное устройство и не внешний диктор. Build manifest `80cafaa3715a`, 72/72 Node.

Следующая проверка: полный профиль A11 с 320/390/768/1280 там, где сценарий принимает размер, для точного коммита после исправления. Не выдавать за завершение остальных карточек Master.

## Расширенная матрица после T03

На точном коммите `2ab4f8eb51db6e80297e48a0f51a49d641fda9ab` (GitHub `defd0320677854c3b0eb9864f8183af163c4fe93`, SW `80cafaa3715a`) завершены все 40 скриптов, включая новый тест фокуса T03. Архив проверен перед/после, ширины 320/390/768/1280 там, где тест принимает параметр; остальные исходные размеры. Все три теста T03 прошли (48/16/32 строк PASS; первые 48 включают оба режима движения и общие строки, не 48 независимых профилей). [Подробности T03](a11-spinner-focus.md). **38/40 скриптов, 45/47 карточек без отказов, 800 строк PASS; два сценария требуют разбора.**

| Карта | Скрипт | Результат | Строк PASS |
|:--|:--|:--|--:|
| T01 | `tests/countdown-visibility-browser.py` | прошёл | 16 |
| T02 | `tests/randomizer-narrow-browser.py` | прошёл | 16 |
| T03 | `tests/spinner-physical-browser.py` | прошёл | 48 |
| T03 | `tests/spinner-round-browser.py` | прошёл | 16 |
| T03 | `tests/spinner-close-focus-browser.py` | прошёл | 32 |
| T04 | `tests/quiz-battle-browser.py` | прошёл | 16 |
| T05 | `tests/word-match-browser.py` | прошёл | 16 |
| T06 | `tests/sentence-builder-browser.py` | прошёл | 16 |
| T07 | `tests/escape-room-browser.py` | отказ | 12 |
| T08 | `tests/crossword-print-browser.py` | прошёл | 8 |
| T09, T10 | `tests/board-and-cards-browser.py` | прошёл | 16 |
| T11, T12 | `tests/ideas-and-qr-browser.py` | прошёл | 32 |
| T13, T14 | `tests/cloud-and-detective-browser.py` | прошёл | 32 |
| T15, T16 | `tests/timeline-and-map-browser.py` | прошёл | 32 |
| T17, T18 | `tests/fractions-and-coordinates-browser.py` | прошёл | 32 |
| T19, T20 | `tests/equations-and-graphs-browser.py` | прошёл | 32 |
| T21, T22 | `tests/examples-and-loto-browser.py` | прошёл | 32 |
| T23, T24 | `tests/shop-and-tasks-browser.py` | прошёл | 32 |
| T25, T26 | `tests/mental-and-composition-browser.py` | прошёл | 32 |
| T27, T28 | `tests/probability-and-pythagoras-browser.py` | прошёл | 32 |
| T29 | `tests/time-browser.py` | прошёл | 16 |
| T30 | `tests/python-runtime-browser.py` | прошёл | 16 |
| T31 | `tests/code-debugger-browser.py` | прошёл | 4 |
| T31 | `tests/code-debugger-cold-browser.py` | прошёл | 8 |
| T32 | `tests/economic-model-browser.py` | прошёл | 16 |
| T33 | `tests/electric-circuits-browser.py` | прошёл | 16 |
| T34 | `tests/lens-simulator-browser.py` | прошёл | 16 |
| T35 | `tests/motion-simulator-browser.py` | прошёл | 16 |
| T36 | `tests/periodic-table-browser.py` | прошёл | 16 |
| T37 | `tests/molecule-constructor-browser.py` | отказ | 15 |
| T38 | `tests/cell-structure-browser.py` | прошёл | 16 |
| T39 | `tests/photosynthesis-browser.py` | прошёл | 16 |
| T40 | `tests/aac-board-browser.py` | прошёл | 16 |
| T41 | `tests/adapted-task-builder-browser.py` | прошёл | 16 |
| T42 | `tests/adaptive-reader-browser.py` | прошёл | 16 |
| T43 | `tests/differentiated-tasks-browser.py` | прошёл | 16 |
| T44 | `tests/grammar-trainer-browser.py` | прошёл | 16 |
| T45 | `tests/reading-comprehension-browser.py` | прошёл | 17 |
| T46 | `tests/syllable-builder-browser.py` | прошёл | 16 |
| T47 | `tests/visual-schedule-browser.py` | прошёл | 16 |

* T07: RU/KK × 768 px × online/offline, 4/16 отказа. Центр двери попадал в перекрывающий предмет; воспроизводимая геометрическая проблема, не таймаут.
* T37: RU 320 px online, 1/16 отказ, исходный лог не сообщает подробность пустого AssertionError; нельзя установить причину или считать случай ложным без диагностики.

Не скрывать эти измерения последующей удачной выборкой. Повторить проблемные сценарии и финальную проверку принятой версии после подтверждённых исправлений.

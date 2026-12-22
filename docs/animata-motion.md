# Анимации для рабочих экранов

Эффекты адаптированы к существующему HTML и локальным CSS, без React,
сторонних запросов и новых зависимостей. Исходные идеи: [Animata Wave Reveal](https://animata.design/docs/text/wave-reveal),
[Reveal Images](https://animata.design/docs/list/reveal-image),
[Slide Arrow Button](https://animata.design/docs/button/slide-arrow-button),
[Ripple Button](https://animata.design/docs/button/ripple-button) и
[Work Button](https://animata.design/docs/button/work-button). Кредиты и
лицензия уже используемых элементов хранятся в исходниках проекта.

- Заголовок: одно короткое проявление из блюра, реальный текст, без
  разбиения на символы и без задержки перед чтением.
- Иллюстрации входят отдельно, три главные карточки появляются с небольшим
  интервалом, первые снимки в каталоге проявляются, раскрытая подсказка
  получает спокойное движение. Рабочая шапка всех 47 инструментов использует
  короткую версию проявления.
- Табуляция, клики, расчёты, таймеры и фокус не зависят от окончания эффектов.
  Настройка «Уменьшить движение» отключает новые эффекты. Печать, ученический
  экран, режим показа и полноэкранное чтение не получают анимации.

## Второй слой: animata-plus (22.12.2026)

`assets/css/animata-plus.css` и `assets/js/animata-plus.js` подключены последними на всех страницах, где есть движение,
а также на `/send` и `/play`. Адаптации компонентов Animata (MIT, © Animata) без React и внешних запросов.

- Фоны: Blurry Blob, Dot, Grid, Interactive Grid (свет за мышью), Diagonal Lines, Zigzag, Shooting Stars, Animated Beam, Moving Gradient.
- Кнопки: Shining, AI, Arrow, Ripple, Icon Ripple и движения значков (корзина дрожит, стрелка едет).
- Карточки и списки: Glowing, Github Shiny, Tilted Cover, Staggered, Border Trail, Scroll Reveal.
- Текст и меню: Animated Gradient Text, Typing Text, Double Underline, Sibling Focus Nav, Animated Dock, Nav Tabs, FAQ, Bar Chart, Confirmation Message.
- Постоянно движутся только слои на `transform`, их рисует видеокарта. Вне экрана они стоят. Заголовок и поиск анимируются один раз.
- Выключение: «Уменьшить движение» в системе или «Профиль → Вид». На компьютерах с 2 ядрами или 2 ГБ фон неподвижен.
- В 47 инструментах меняются только кнопки, чтобы не отвлекать от задания. Показ на доске, полный экран и печать без эффектов.

Проверка: `python tests/animata-plus-browser.py`.

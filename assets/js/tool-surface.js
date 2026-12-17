(/* no controls or user values are changed */ function () {
  const match = /^\/app\/([a-z0-9-]+)\.html$/.exec(location.pathname);
  if (!match || new URLSearchParams(location.search).get('embed') === '1') return;
  const family = {
  "card-constructor": "light-lab",
  "coordinate-trainer": "light-lab",
  "countdown": "light-lab",
  "crossword-generator": "light-lab",
  "electric-circuits": "light-lab",
  "idea-board": "light-lab",
  "lens-simulator": "light-lab",
  "math-examples": "light-lab",
  "motion-simulator": "light-lab",
  "probability-simulator": "light-lab",
  "pythagorean-theorem": "light-lab",
  "qr-generator": "light-lab",
  "randomizer": "light-lab",
  "word-cloud": "light-lab",
  "aac-board": "ink-workspace",
  "adapted-task-builder": "ink-workspace",
  "adaptive-reader": "ink-workspace",
  "differentiated-tasks": "ink-workspace",
  "equation-trainer": "ink-workspace",
  "math-shop": "ink-workspace",
  "math-task-generator": "ink-workspace",
  "mental-math": "ink-workspace",
  "number-composition": "ink-workspace",
  "reading-comprehension": "ink-workspace",
  "syllable-builder": "ink-workspace",
  "time-trainer": "ink-workspace",
  "visual-schedule": "ink-workspace",
  "cell-structure": "ink-classic",
  "molecule-constructor": "ink-classic",
  "periodic-table": "ink-classic",
  "photosynthesis-simulator": "ink-classic",
  "sentence-builder": "ink-classic",
  "word-match": "ink-classic",
  "code-debugger": "code-light",
  "python-trainer": "code-light",
  "board-game": "dark-stage",
  "detective-game": "dark-stage",
  "escape-room": "dark-stage",
  "grammar-trainer": "dark-stage",
  "history-timeline": "dark-stage",
  "kazakhstan-map": "dark-stage",
  "quiz-battle": "dark-stage",
  "fraction-simulator": "bare",
  "function-plotter": "bare",
  "math-loto": "bare",
  "spinner": "bare",
  "economic-simulator": "economy"
};
  if (!Object.hasOwn(family, match[1])) return;
  function install() {
    document.body.dataset.ulV3Tool = match[1];
    document.body.dataset.ulV3Family = family[match[1]];
  }
  if (document.body) install(); else document.addEventListener('DOMContentLoaded', install, {once:true});
})();

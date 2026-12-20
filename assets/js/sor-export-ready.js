// SOR's companion PDF button reuses the selected Word action; neither format may silently replace the other.
export function sorExportReady(format) {
  if (typeof window.ULDocx?.download === 'function' &&
      (format !== 'pdf' || typeof window.ULPdf?.download === 'function')) return true;
  const name = format === 'pdf' ? 'PDF' : 'Word';
  const msg = document.documentElement.lang === 'kk'
    ? name + ' файлы жасалмады. Деректер өзгерген жоқ. Браузерде басып шығаруды пайдаланыңыз.'
    : 'Файл ' + name + ' не создан. Данные не изменены. Используйте печать в браузере.';
  if (window.ULToast) window.ULToast(msg); else window.alert(msg);
  return false;
}
// shell's PDF proxy cannot dispatch to these reports if the underlying module is absent.
document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-ui="download-pdf"]');
  if (!button?.previousElementSibling?.matches('#anWord,#scWord,#sbWord') || sorExportReady('pdf')) return;
  event.preventDefault();
  event.stopPropagation();
}, true);

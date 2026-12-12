// Parse on the device. Only the reviewed plain text can go to /api/ai.
export async function extract(file) {
  if (file.size > 10 * 1024 * 1024) throw Error('size');
  if (/\.docx$/i.test(file.name)) {
    const { unzipSync } = await import('./vendor/fflate.mjs');
    const data = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => entry.name === 'word/document.xml' && entry.originalSize <= 8 * 1024 * 1024,
    });
    if (!data['word/document.xml']) throw Error('docx');
    const doc = new DOMParser().parseFromString(
      new TextDecoder().decode(data['word/document.xml']),
      'application/xml',
    );
    return [...doc.getElementsByTagNameNS('*', 'p')].map((p) => p.textContent).join('\n');
  }
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import('./vendor/pdf.min.mjs');
    pdf.GlobalWorkerOptions.workerSrc = '/lesson/vendor/pdf.worker.min.mjs';
    const task = pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
      useSystemFonts: true,
    });
    try {
      const doc = await task.promise;
      let text = '';
      for (let i = 1; i <= Math.min(30, doc.numPages) && text.length < 6000; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map((o) => o.str + (o.hasEOL ? '\n' : ' ')).join('') + '\n';
      }
      return text;
    } finally {
      await task.destroy();
    }
  }
  if (!/\.(txt|md|csv)$/i.test(file.name)) throw Error('type');
  return file.text();
}

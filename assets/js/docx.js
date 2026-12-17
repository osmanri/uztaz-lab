/* A real Word file (.docx) built in the browser from the material's HTML: headings, paragraphs, bold and italic,
   lists, tables and line breaks. No server, no library: WordprocessingML packed into a stored (uncompressed) ZIP. */
(function () {
  'use strict';
  var enc = new TextEncoder();

  // ---------- ZIP (method 0, store) ----------
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var parts = [], central = [], offset = 0;
    var d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var size = central.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  // ---------- HTML to WordprocessingML ----------
  function x(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  var SKIP = /^(SCRIPT|STYLE|BUTTON|INPUT|SELECT|TEXTAREA|SVG|NOSCRIPT|TEMPLATE|IMG|CANVAS)$/;
  function skip(el) { return SKIP.test(el.tagName) || el.hidden || (el.classList && (el.classList.contains('an-bars') || el.classList.contains('stale') || el.classList.contains('actions') || el.classList.contains('acts'))); }

  function runs(node, fmt) {
    var out = '';
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) {
        var t = n.nodeValue.replace(/\s+/g, ' ');
        if (t) {
          var props = (fmt.b ? '<w:b/>' : '') + (fmt.i ? '<w:i/>' : '') + (fmt.size ? '<w:sz w:val="' + fmt.size + '"/>' : '');
          out += '<w:r>' + (props ? '<w:rPr>' + props + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(t) + '</w:t></w:r>';
        }
      } else if (n.nodeType === 1 && !skip(n)) {
        if (n.tagName === 'BR') out += '<w:r><w:br/></w:r>';
        else out += runs(n, { b: fmt.b || /^(B|STRONG|TH)$/.test(n.tagName), i: fmt.i || /^(I|EM)$/.test(n.tagName), size: fmt.size });
      }
    });
    return out;
  }
  function para(r, style) { return r ? '<w:p>' + (style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : '') + r + '</w:p>' : ''; }
  var BLOCK = /^(P|DIV|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|H1|H2|H3|H4|H5|H6|UL|OL|LI|TABLE|BLOCKQUOTE|PRE|DETAILS|FIGURE)$/;
  function hasBlock(el) { for (var i = 0; i < el.children.length; i++) if (BLOCK.test(el.children[i].tagName)) return true; return false; }

  // Widths come from <col data-w="…"> when the page gives them (in any units, as shares), otherwise equal.
  // Header rows (thead, or leading rows of th) repeat on every page; a row is never split between pages;
  // colspan becomes a merged cell.
  function table(t) {
    var compact = t.hasAttribute('data-docx-compact');
    var margin = compact ? 35 : 80;
    var rows = Array.prototype.filter.call(t.querySelectorAll('tr'), function (r) { return r.closest('table') === t; });
    var span = function (c) { return Math.max(1, Math.min(20, +c.getAttribute('colspan') || 1)); };
    var cols = rows.reduce(function (m, r) { return Math.max(m, Array.prototype.reduce.call(r.cells, function (s, c) { return s + span(c); }, 0)); }, 1);
    var shares = Array.prototype.map.call(t.querySelectorAll('col'), function (c) { return +c.getAttribute('data-w') || 0; });
    if (shares.length !== cols || shares.some(function (v) { return !(v > 0); })) shares = new Array(cols + 1).join('1').split('').map(Number);
    var sum = shares.reduce(function (s, v) { return s + v; }, 0), TOTAL = 9600;
    var widths = shares.map(function (v) { return Math.round(TOTAL * v / sum); });
    var out = '<w:tbl><w:tblPr><w:tblW w:w="' + TOTAL + '" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (b) { return '<w:' + b + ' w:val="single" w:sz="4" w:color="666666"/>'; }).join('') +
      '</w:tblBorders><w:tblCellMar><w:left w:w="' + margin + '" w:type="dxa"/><w:right w:w="' + margin + '" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';
    var heading = true;
    rows.forEach(function (r) {
      var cells = Array.prototype.slice.call(r.cells);
      heading = heading && (r.parentNode.tagName === 'THEAD' || (cells.length > 0 && cells.every(function (c) { return c.tagName === 'TH'; })));
      out += '<w:tr><w:trPr><w:cantSplit/>' + (heading ? '<w:tblHeader/>' : '') + '</w:trPr>';
      var at = 0;
      cells.forEach(function (c) {
        if (at >= cols) return;
        var n = Math.min(span(c), cols - at), w = widths.slice(at, at + n).reduce(function (s, v) { return s + v; }, 0), head = c.tagName === 'TH';
        at += n;
        var nested = hasBlock(c);
        var body;
        if (compact && !nested) {
          body = '<w:p><w:pPr><w:spacing w:before="60" w:after="60" w:line="240" w:lineRule="auto"/></w:pPr>' +
            runs(c, { b: head, size: 21 }) + '</w:p>';
        } else {
          body = head && !nested ? '' : blocks(c);   // a plain header cell is one bold paragraph
          if (!/<w:p[ >]/.test(body)) body = '<w:p>' + runs(c, { b: head }) + '</w:p>';
        }
        out += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (n > 1 ? '<w:gridSpan w:val="' + n + '"/>' : '') + (head ? '<w:shd w:val="clear" w:color="auto" w:fill="E9EFE6"/>' : '') + '</w:tcPr>' + body + '</w:tc>';
      });
      for (; at < cols; at++) out += '<w:tc><w:tcPr><w:tcW w:w="' + widths[at] + '" w:type="dxa"/></w:tcPr><w:p/></w:tc>';
      out += '</w:tr>';
    });
    return out + '</w:tbl><w:p/>';
  }

  function blocks(root) {
    var out = '', inline = '';
    function flush() { if (inline.trim()) out += para(inline); inline = ''; }
    root.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { inline += runs({ childNodes: [n] }, {}); return; }
      if (n.nodeType !== 1 || skip(n)) return;
      var tag = n.tagName;
      if (/^H[1-6]$/.test(tag)) { flush(); out += para(runs(n, {}), 'Heading' + Math.min(3, Math.max(1, +tag[1] - 1 || 1))); }
      else if (tag === 'UL' || tag === 'OL') {
        flush();
        var k = 0;
        Array.prototype.forEach.call(n.children, function (li) {
          if (li.tagName !== 'LI') return;
          k++;
          out += '<w:p><w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr><w:r><w:t xml:space="preserve">' + (tag === 'OL' ? k + '. ' : '• ') + '</w:t></w:r>' + runs(li, {}) + '</w:p>';
        });
      }
      else if (tag === 'TABLE') { flush(); out += table(n); }
      else if (tag === 'BR') inline += '<w:r><w:br/></w:r>';
      else if (BLOCK.test(tag)) { flush(); out += hasBlock(n) ? blocks(n) : para(runs(n, {})); }
      else if (hasBlock(n)) { flush(); out += blocks(n); }
      else inline += runs(n, { b: /^(B|STRONG)$/.test(tag), i: /^(I|EM)$/.test(tag) });
    });
    flush();
    return out;
  }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="24"/><w:lang w:val="ru-RU"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    [['Title', 36], ['Heading1', 30], ['Heading2', 26], ['Heading3', 24]].map(function (s) {
      return '<w:style w:type="paragraph" w:styleId="' + s[0] + '"><w:name w:val="' + (s[0] === 'Title' ? 'Title' : 'heading ' + s[0].slice(-1)) + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
        '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="' + s[1] + '"/></w:rPr></w:style>';
    }).join('') + '</w:styles>';

  function build(title, html) {
    var dom = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html').body.firstChild;
    var body = (title ? para('<w:r><w:t xml:space="preserve">' + x(title) + '</w:t></w:r>', 'Title') : '') + blocks(dom);
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' +
      body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1418" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    return zip([
      { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
      { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/_rels/document.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'word/document.xml', text: doc },
      { name: 'word/styles.xml', text: STYLES }
    ]);
  }

  function fileName(name) {
    return (String(name || 'material').replace(/[^\wа-яёәіңғүұқөһ -]/gi, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'material') + '.docx';
  }
  // Starts the download. Returns the file name, so the page can say what was saved.
  function download(name, html, title) {
    // The "Скачать PDF" row asks the same button for its content: then the file is a PDF, not a Word file
    if (window.ULDocx.toPdf && window.ULPdf) { window.ULDocx.toPdf = false; return window.ULPdf.download(name, html, title); }
    var blob = build(title === undefined ? '' : title, html), a = document.createElement('a'), file = fileName(name);
    a.href = URL.createObjectURL(blob); a.download = file;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 30000);
    return file;
  }
  window.ULDocx = { build: build, download: download, fileName: fileName };
})();

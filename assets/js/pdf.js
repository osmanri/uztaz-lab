/* A PDF file built in the browser, without the print window: the material's HTML (headings, paragraphs, bold and
   italic, lists, tables) is laid out on A4 pages, drawn with the browser's own fonts (Cyrillic and Kazakh letters
   included) and packed as page images into a real PDF. Table header rows repeat on every page; rows are not split.
   Limitation, said openly: text in this PDF is a picture, so it cannot be selected or searched. For an editable
   copy there is Word. No server and no library. */
(function () {
  'use strict';
  var PT = 2.4;                       // pixels per PDF point: 595 pt -> 1428 px (about 173 dpi)
  var W = 595, H = 842;               // A4 portrait, points
  var FONT = 'Calibri, Carlito, "Segoe UI", Arial, "Helvetica Neue", sans-serif';
  var SKIP = /^(SCRIPT|STYLE|BUTTON|INPUT|SELECT|TEXTAREA|SVG|NOSCRIPT|TEMPLATE|IMG|CANVAS)$/;
  function skip(el) { return SKIP.test(el.tagName) || el.hidden || el.getAttribute('aria-hidden') === 'true' || (el.classList && (el.classList.contains('an-bars') || el.classList.contains('stale') || el.classList.contains('actions') || el.classList.contains('acts') || el.classList.contains('no-export'))); }
  var BLOCK = /^(P|DIV|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|H1|H2|H3|H4|H5|H6|UL|OL|LI|TABLE|BLOCKQUOTE|PRE|DETAILS|FIGURE)$/;
  function hasBlock(el) { for (var i = 0; i < el.children.length; i++) if (BLOCK.test(el.children[i].tagName)) return true; return false; }

  // ---------- HTML -> blocks ----------
  function runs(node, fmt, out) {
    out = out || [];
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { var t = n.nodeValue.replace(/\s+/g, ' '); if (t) out.push({ t: t, b: fmt.b, i: fmt.i }); }
      else if (n.nodeType === 1 && !skip(n)) {
        if (n.tagName === 'BR') out.push({ br: true });
        else runs(n, { b: fmt.b || /^(B|STRONG|TH)$/.test(n.tagName), i: fmt.i || /^(I|EM)$/.test(n.tagName) }, out);
      }
    });
    return out;
  }
  function trim(r) {
    while (r.length && !r[0].br && !r[0].t.trim()) r.shift();
    if (r.length && r[0].t) r[0] = { t: r[0].t.replace(/^\s+/, ''), b: r[0].b, i: r[0].i };
    while (r.length && !r[r.length - 1].br && !r[r.length - 1].t.trim()) r.pop();
    return r;
  }
  function blocks(root, out, fmt) {
    out = out || []; fmt = fmt || {};
    var inline = [];
    function flush() { trim(inline); if (inline.length) out.push({ k: 'p', r: inline }); inline = []; }
    root.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { runs({ childNodes: [n] }, fmt, inline); return; }
      if (n.nodeType !== 1 || skip(n)) return;
      var tag = n.tagName;
      if (/^H[1-6]$/.test(tag)) { flush(); out.push({ k: 'h', lv: Math.min(3, Math.max(1, +tag[1] - 1 || 1)), r: trim(runs(n, { b: true })) }); }
      else if (tag === 'UL' || tag === 'OL') {
        flush();
        var k = 0;
        Array.prototype.forEach.call(n.children, function (li) {
          if (li.tagName !== 'LI') return;
          k++;
          out.push({ k: 'p', bullet: tag === 'OL' ? k + '.' : '•', r: trim(runs(li, fmt)) });
        });
      }
      else if (tag === 'TABLE') { flush(); out.push(table(n)); }
      else if (tag === 'BR') inline.push({ br: true });
      else if (BLOCK.test(tag)) { flush(); if (hasBlock(n)) blocks(n, out, fmt); else { var r = trim(runs(n, fmt)); if (r.length) out.push({ k: 'p', r: r, note: n.classList && n.classList.contains('an-note') }); } }
      else if (hasBlock(n)) { flush(); blocks(n, out, fmt); }
      else runs(n, { b: fmt.b || /^(B|STRONG)$/.test(tag), i: fmt.i || /^(I|EM)$/.test(tag) }, inline);
    });
    flush();
    return out;
  }
  function table(t) {
    var rows = Array.prototype.filter.call(t.querySelectorAll('tr'), function (r) { return r.closest('table') === t; });
    var cols = rows.reduce(function (m, r) { return Math.max(m, Array.prototype.reduce.call(r.cells, function (s, c) { return s + (c.colSpan || 1); }, 0)); }, 1);
    var widths = Array.prototype.map.call(t.querySelectorAll('col'), function (c) { return +c.getAttribute('data-w') || 0; });
    var data = rows.map(function (r) {
      var cells = [];
      Array.prototype.forEach.call(r.cells, function (c) {
        cells.push({ head: c.tagName === 'TH', span: c.colSpan || 1, b: hasBlock(c) ? blocks(c, [], { b: c.tagName === 'TH' }) : [{ k: 'p', r: trim(runs(c, { b: c.tagName === 'TH' })) }] });
      });
      return { cells: cells, head: r.parentNode.tagName === 'THEAD' || (r.cells.length && Array.prototype.every.call(r.cells, function (c) { return c.tagName === 'TH'; })) };
    });
    return { k: 't', rows: data, cols: cols, widths: widths.length === cols ? widths : null };
  }

  // ---------- layout ----------
  var ctx = document.createElement('canvas').getContext('2d');
  function font(size, b, i) { return (i ? 'italic ' : '') + (b ? '700 ' : '400 ') + size * PT + 'px ' + FONT; }
  // words of all runs, measured, broken into lines of the given width (points)
  function lines(r, size, width) {
    var out = [], line = [], x = 0;
    function push() { out.push({ items: line, w: x }); line = []; x = 0; }
    r.forEach(function (run) {
      if (run.br) { push(); return; }
      ctx.font = font(size, run.b, run.i);
      run.t.split(/(\s+)/).forEach(function (word) {
        if (!word) return;
        var space = /^\s+$/.test(word);
        if (space) { if (!line.length) return; word = ' '; }
        var w = ctx.measureText(word).width / PT;
        if (!space && x + w > width && line.length) {
          while (line.length && line[line.length - 1].t === ' ') { x -= line[line.length - 1].w; line.pop(); }
          push();
        }
        // a single word longer than the line: cut it by letters
        while (!space && w > width) {
          var cut = word.length;
          while (cut > 1 && ctx.measureText(word.slice(0, cut)).width / PT > width - x) cut--;
          line.push({ t: word.slice(0, cut), w: ctx.measureText(word.slice(0, cut)).width / PT, b: run.b, i: run.i, size: size });
          push(); word = word.slice(cut); w = ctx.measureText(word).width / PT;
        }
        line.push({ t: word, w: w, b: run.b, i: run.i, size: size });
        x += w;
      });
    });
    if (line.length) push();
    return out;
  }
  var SIZE = { p: 11, h1: 16, h2: 13.5, h3: 12, title: 18, cell: 9.5 };
  function measureBlocks(bs, width, size) {
    return bs.map(function (b) {
      var s = b.k === 'h' ? SIZE['h' + b.lv] : (size || SIZE.p), indent = b.bullet ? 16 : 0;
      var ls = lines(b.r || [], s, width - indent);
      return { b: b, s: s, indent: indent, ls: ls, h: ls.length * s * 1.32 + (b.k === 'h' ? s * 0.6 : s * 0.35) };
    });
  }

  function Doc(title) {
    this.title = title || '';
    this.pages = [];
    this.M = { l: 48, r: 40, t: 46, b: 50 };
    this.newPage();
  }
  Doc.prototype.newPage = function () {
    var c = document.createElement('canvas');
    c.width = Math.round(W * PT); c.height = Math.round(H * PT);
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.textBaseline = 'alphabetic';
    this.pages.push(c); this.g = g; this.y = this.M.t;
  };
  Doc.prototype.room = function () { return H - this.M.b - this.y; };
  Doc.prototype.drawLines = function (ls, x, s, color) {
    var g = this.g, lh = s * 1.32;
    ls.forEach(function (ln) {
      this.y += lh;
      var cx = x;
      ln.items.forEach(function (it) {
        g.font = font(it.size, it.b, it.i); g.fillStyle = color || '#111';
        g.fillText(it.t, cx * PT, (this.y - lh * 0.26) * PT);
        cx += it.w;
      }, this);
    }, this);
  };
  Doc.prototype.para = function (m, x, width) {
    var lh = m.s * 1.32, ls = m.ls.slice();
    if (m.b.k === 'h' && this.room() < lh * 3) this.newPage();       // keep a heading with its next lines
    if (m.b.k === 'h') this.y += m.s * 0.45;
    while (ls.length) {
      var fit = Math.max(0, Math.floor(this.room() / lh));
      if (!fit) { this.newPage(); continue; }
      var part = ls.splice(0, fit);
      if (m.b.bullet && !m.drawn) { this.g.font = font(m.s); this.g.fillStyle = '#111'; this.g.fillText(m.b.bullet, x * PT, (this.y + lh - lh * 0.26) * PT); m.drawn = true; }
      this.drawLines(part, x + m.indent, m.s, m.b.k === 'h' ? '#1F5C4D' : m.b.note ? '#555' : '#111');
      if (ls.length) this.newPage();
    }
    this.y += m.b.k === 'h' ? m.s * 0.15 : m.s * 0.35;
  };
  Doc.prototype.table = function (t, x, width) {
    var cols = t.cols, pad = 4, s = SIZE.cell;
    // column widths: given in <col data-w>, otherwise by content length with a floor
    var want = t.widths || (function () {
      var len = new Array(cols).fill(4);
      t.rows.forEach(function (r) { var i = 0; r.cells.forEach(function (c) { if (c.span === 1) { var n = c.b.reduce(function (s2, b) { return s2 + (b.r || []).reduce(function (s3, ru) { return s3 + (ru.t || '').length; }, 0); }, 0); len[i] = Math.max(len[i], Math.min(60, Math.sqrt(n) * 4 + 6)); } i += c.span; }); });
      return len;
    })();
    var sum = want.reduce(function (a, b) { return a + b; }, 0), cw = want.map(function (v) { return width * v / sum; });
    var self = this;
    function measureRow(r) {
      var i = 0, h = 0;
      var cells = r.cells.map(function (c) {
        var w = 0; for (var k = 0; k < c.span; k++) w += cw[i + k] || 0;
        var ms = measureBlocks(c.b, w - pad * 2, s), ch = ms.reduce(function (a, m) { return a + m.h; }, 0) + pad * 2 - (ms.length ? s * 0.35 : 0);
        var cell = { x: i, w: w, ms: ms, head: c.head };
        i += c.span; h = Math.max(h, ch);
        return cell;
      });
      return { cells: cells, h: h, head: r.head };
    }
    var rows = t.rows.map(measureRow), heads = [];
    for (var j = 0; j < rows.length && rows[j].head; j++) heads.push(rows[j]);
    function drawRow(r) {
      var g = self.g, top = self.y, cx = x;
      r.cells.forEach(function (c) {
        var left = x + cw.slice(0, c.x).reduce(function (a, b) { return a + b; }, 0);
        if (c.head) { g.fillStyle = '#E9EFE6'; g.fillRect(left * PT, top * PT, c.w * PT, r.h * PT); }
        g.strokeStyle = '#666'; g.lineWidth = 0.6 * PT; g.strokeRect(left * PT, top * PT, c.w * PT, r.h * PT);
        self.y = top + pad - s * 0.1;
        c.ms.forEach(function (m) {
          if (m.b.bullet) { g.font = font(m.s); g.fillStyle = '#111'; g.fillText(m.b.bullet, (left + pad) * PT, (self.y + m.s * 1.32 * 0.74) * PT); }
          self.drawLines(m.ls, left + pad + m.indent, m.s);
          self.y += m.s * 0.35;
        });
        cx += c.w;
      });
      self.y = top + r.h;
    }
    rows.forEach(function (r, idx) {
      if (r.h > this.room()) {
        this.newPage();
        if (!r.head) heads.forEach(drawRow);          // repeat the header on the new page
      }
      drawRow(r);
    }, this);
    this.y += 8;
  };
  Doc.prototype.flow = function (bs, x, width) {
    bs.forEach(function (b) {
      if (b.k === 't') this.table(b, x, width);
      else this.para(measureBlocks([b], width)[0], x, width);
    }, this);
  };
  Doc.prototype.footer = function () {
    var n = this.pages.length, title = this.title;
    this.pages.forEach(function (c, i) {
      var g = c.getContext('2d');
      g.font = font(8); g.fillStyle = '#777';
      g.fillText(title.slice(0, 90), 48 * PT, (H - 24) * PT);
      var s = (i + 1) + ' / ' + n, w = g.measureText(s).width;
      g.fillText(s, (W - 40) * PT - w, (H - 24) * PT);
    });
  };

  // ---------- PDF writer: one JPEG image per page ----------
  function bytes(s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; }
  function utf16hex(s) { var h = 'FEFF'; for (var i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16)).slice(-4); return '<' + h.toUpperCase() + '>'; }
  function jpeg(canvas) {
    var d = canvas.toDataURL('image/jpeg', 0.9), b = atob(d.split(',')[1]);
    return bytes(b);
  }
  function pack(pages, title) {
    var parts = [], offs = [], len = 0, n = pages.length;
    function add(x) { var b = typeof x === 'string' ? bytes(x) : x; parts.push(b); len += b.length; }
    function obj(id, body, stream) {
      offs[id] = len;
      add(id + ' 0 obj\n' + body + '\n');
      if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); }
      add('endobj\n');
    }
    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    // 1 catalog, 2 pages, 3 info, then per page: page, content, image
    var kids = [];
    for (var i = 0; i < n; i++) kids.push((4 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
    obj(3, '<< /Title ' + utf16hex(title || '') + ' /Producer (Ustaz Lab) /CreationDate (D:' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + ') >>');
    pages.forEach(function (c, i) {
      var p = 4 + i * 3, img = jpeg(c), content = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>');
      obj(p + 1, '<< /Length ' + content.length + ' >>', bytes(content));
      obj(p + 2, '<< /Type /XObject /Subtype /Image /Width ' + c.width + ' /Height ' + c.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>', img);
    });
    var total = 4 + n * 3, xref = len;
    var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var k = 1; k < total; k++) x += ('000000000' + offs[k]).slice(-10) + ' 00000 n \n';
    add(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function build(title, html) {
    var dom = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html').body.firstChild;
    // without a separate title the first heading names the file in the footer and in the PDF properties
    var h = dom.querySelector('h1,h2'), name = title || (h ? h.textContent.replace(/\s+/g, ' ').trim() : '');
    var d = new Doc(name), width = W - d.M.l - d.M.r;
    if (title) { d.para(measureBlocks([{ k: 'h', lv: 1, r: [{ t: title, b: true }] }], width)[0], d.M.l, width); }
    d.flow(blocks(dom), d.M.l, width);
    d.footer();
    return pack(d.pages, name);
  }
  function fileName(name) {
    return (String(name || 'material').replace(/[^\wа-яёәіңғүұқөһ -]/gi, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'material') + '.pdf';
  }
  function download(name, html, title) {
    var blob = build(title === undefined ? '' : title, html), a = document.createElement('a'), file = fileName(name);
    a.href = URL.createObjectURL(blob); a.download = file;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 30000);
    return file;
  }
  window.ULPdf = { build: build, download: download, fileName: fileName };
})();

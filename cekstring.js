/* CekString • MIT. The same checker runs in the CLI and the offline HTML file. */
(function (create) {
  'use strict';
  if (typeof module !== 'undefined' && module.exports) module.exports = create(require('sax'));
  else window.CekString = create(window.sax);
})(function (sax) {
  'use strict';
  const LIMIT = 2 * 1024 * 1024;
  const QUANTITIES = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

  class InputError extends Error {
    constructor(side, line, message) {
      super(message);
      this.name = 'InputError';
      this.side = side;
      this.line = line;
    }
  }

  // Treat argument references as a multiset. Reordering explicit indices is OK.
  // Java Formatter counts ordinary references independently of explicit ones.
  function signature(text) {
    const fmt = /%(?:(\d+)\$)?([-#+0,(<]*)(?:\d+)?(?:\.\d+)?([tT][HIklMSLNpzZsQBbhAaCYyjmdeRTrDFc]|[bBhHsScCdoxXeEfgGaA%n])/g;
    let ordinary = 0, last = 0;
    const args = [];
    for (const [, index, flags, spec] of text.matchAll(fmt)) {
      if (spec === '%' || spec === 'n') continue;
      last = flags.includes('<') ? last : index ? Number(index) : ++ordinary;
      args.push('%' + last + '$' + spec[0].toLowerCase() + spec.slice(1));
    }
    return args.sort();
  }

  // sax reports a character offset for the opening "<". Preserve it across
  // multi-line attributes so a diagnostic points at the actual start of a tag.
  function parse(input, side, add) {
    const fail = (line, message) => { throw new InputError(side, line, message); };
    if (typeof input !== 'string' || new TextEncoder().encode(input).length > LIMIT)
      fail(1, 'Gunakan teks UTF-8 berukuran maksimal 2 MiB.');
    const xml = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (!xml.trim()) fail(1, 'Masukkan XML terlebih dahulu.');
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/u.test(xml))
      fail(1, 'XML memuat karakter kontrol yang tidak valid.');
    if (/^\s*<\?xml\s+[^?]*encoding\s*=\s*['"](?!utf-?8['"])/i.test(xml))
      fail(1, 'Simpan berkas sebagai UTF-8.');
    const parser = sax.parser(true, {strictEntities: true, xmlns: false});
    const entries = new Map();
    let depth = 0, rootSeen = false, current = null, value = null;
    let position = 0, line = 1, units = 0;
    function openingLine() {
      const end = parser.startTagPosition - 1;
      while (position < end) if (xml[position++] === '\n') line++;
      return line;
    }
    const warnAt = (code, item) => add(code, side, item.line, item.key);
    parser.onerror = () => fail(parser.line + 1, 'XML tidak valid. Periksa tag, tanda kutip, dan entitas.');
    parser.ondoctype = parser.onsgmldeclaration = () => fail(parser.line + 1, 'Deklarasi DTD tidak didukung.');
    parser.onopentag = tag => {
      const at = openingLine();
      const attr = tag.attributes;
      if (++depth > 64) fail(at, 'Susunan tag terlalu dalam.');
      if (depth === 1) {
        if (rootSeen || tag.name !== 'resources') fail(at, 'Gunakan satu elemen akar <resources>.');
        rootSeen = true;
        return;
      }
      if (depth === 2) {
        const type = tag.name === 'item' && attr.type === 'string' ? 'string' : tag.name;
        if (!['string', 'plurals', 'string-array'].includes(type)) return;
        if (!attr.name || !/^[A-Za-z0-9_.]+$/.test(attr.name)) fail(at, 'Atribut name kosong atau tidak didukung.');
        const key = type + '/' + attr.name;
        current = {type, key, line: at, skip: attr.translatable === 'false',
          formatted: attr.formatted !== 'false', values: new Map()};
        if (entries.has(key)) warnAt('duplicate', current);
        else entries.set(key, current);
        if (type === 'string') {
          value = {key, line: at, text: ''};
          current.values.set('', value);
        }
      } else if (depth === 3 && current && current.type !== 'string') {
        if (tag.name !== 'item') fail(at, 'Gunakan <item> di dalam array atau plurals.');
        const part = current.type === 'plurals' ? attr.quantity : String(current.values.size);
        if (current.type === 'plurals' && !QUANTITIES.has(part)) fail(at, 'Atribut quantity tidak valid.');
        value = {key: current.key + '[' + part + ']', line: at, text: ''};
        if (current.values.has(part)) warnAt('duplicate', value);
        else current.values.set(part, value);
      }
      if (++units > 50000) fail(at, 'Terlalu banyak elemen XML. Pisahkan berkas.');
    };
    parser.ontext = parser.oncdata = text => {
      if (value) value.text += text;
      else if (text.trim() && (depth <= 1 || current)) fail(parser.line + 1, 'Teks berada di luar elemen nilai.');
    };
    parser.onclosetag = () => {
      if (depth === 3 && current && current.type !== 'string') value = null;
      if (depth === 2 && current) {
        if (current.type === 'plurals' && !current.values.has('other')) warnAt('other', current);
        current = value = null;
      }
      depth--;
    };
    parser.write(xml).close();
    if (!rootSeen || depth !== 0) fail(1, 'Dokumen <resources> tidak lengkap.');
    if (side === 'source' && entries.size === 0) fail(1, 'Berkas sumber tidak berisi string, string-array, atau plurals.');
    return entries;
  }

  const warnings = new Set(['missing', 'extra', 'locked']);
  const titles = {
    duplicate: 'Kunci ganda', other: 'Bentuk other hilang', missing: 'Terjemahan belum ada',
    extra: 'Kunci tanpa sumber', locked: 'Tidak perlu diterjemahkan', count: 'Jumlah item berbeda',
    empty: 'Teks kosong', format: 'Placeholder berbeda'
  };
  function describe(issue) {
    const {code, expected, actual} = issue;
    switch (code) {
      case 'duplicate': return 'Gabungkan entri yang memakai nama atau quantity yang sama.';
      case 'other': return 'Tambahkan <item quantity="other"> sebagai bentuk cadangan.';
      case 'missing': return 'Tambahkan kunci ini jika bahasa tujuan memerlukan terjemahan.';
      case 'extra': return 'Cek apakah kunci ini sudah diganti, dihapus, atau berada di berkas lain.';
      case 'locked': return 'Sumber memakai translatable="false". Tinjau entri ini.';
      case 'count': return 'Sumber berisi ' + expected + ' item, terjemahan berisi ' + actual + '.';
      case 'empty': return 'Teks sumber terisi. Periksa apakah nilai kosong memang disengaja.';
      case 'format': return 'Sumber ' + (expected || 'tanpa placeholder') + ' → terjemahan ' + (actual || 'tanpa placeholder') + '.';
    }
  }

  function check(sourceText, targetText) {
    const issues = [];
    const add = (code, side, line, key, values = {}) => {
      issues.push({code, severity: warnings.has(code) ? 'warning' : 'error', side, line, key, ...values});
    };
    const source = parse(sourceText, 'source', add);
    const target = parse(targetText, 'target', add);
    let total = 0, present = 0;
    for (const [key, base] of source) {
      const translated = target.get(key);
      if (base.skip) {
        if (translated) add('locked', 'target', translated.line, key);
        continue;
      }
      total++;
      if (!translated) {
        add('missing', 'source', base.line, key);
        continue;
      }
      present++;
      if (base.type === 'string-array' && base.values.size !== translated.values.size) {
        add('count', 'target', translated.line, key, {expected: base.values.size, actual: translated.values.size});
      }
      for (const [part, item] of translated.values) {
        // Plural categories are locale-specific. Compare new ones with "other".
        const original = base.values.get(part) || base.values.get('other');
        if (!original) continue;
        if (original.text.trim() && !item.text.trim()) {
          add('empty', 'target', item.line, item.key);
          continue;
        }
        if (base.formatted) {
          const expected = signature(original.text).join(' ');
          const actual = signature(item.text).join(' ');
          if (expected !== actual) add('format', 'target', item.line, item.key, {expected, actual});
        }
      }
    }
    for (const [key, entry] of target) {
      if (!source.has(key)) add('extra', 'target', entry.line, key);
    }
    issues.sort((a,b) => (a.severity === 'warning') - (b.severity === 'warning') || a.line - b.line);
    const errors = issues.filter(i => i.severity === 'error').length;
    return {stats: {total, present, errors, warnings: issues.length - errors}, issues};
  }
  return {check, signature, titles, describe, InputError, LIMIT};
});

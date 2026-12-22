// 쓴 글을 서류 순서대로 모으고, 글 파일과 워드 파일(.docx)로 만드는 부분.
// 쓴 글은 한 글자도 바꾸지 않고 그대로 넣는다.

const EXPORT = (() => {
  const FIELDS = typeof SPEC_FIELDS !== 'undefined' ? SPEC_FIELDS : require('./spec-data.js').SPEC_FIELDS;
  const head = id => FIELDS.find(f => f.id === id).head;
  const val = (spec, id) => String(spec[id] || '').trim();

  // 서류 순서대로 [{head, body}] 를 만든다. body 가 null 이면 묶음 표제.
  function sections(spec) {
    const out = [];
    const group = h => out.push({ head: h, body: null });
    const put = (id, optional) => {
      const v = val(spec, id);
      if (optional && !v) return;
      out.push({ head: head(id), body: v });
    };
    group('발명의 설명');
    put('title'); put('field'); put('background');
    group('발명의 내용');
    put('problem'); put('solution'); put('effect');
    put('drawings', true);
    put('detail');
    put('signs', true);
    const claims = (spec.claims || []).filter(c => String(c.text || '').trim());
    if (claims.length) {
      group('청구범위');
      claims.forEach((c, i) => out.push({ head: '청구항 ' + (i + 1), body: String(c.text).trim() }));
    }
    group('요약서');
    put('abstract'); put('repFig', true);
    return out;
  }

  function toText(spec) {
    return sections(spec).map(s => `【${s.head}】` + (s.body == null ? '' : '\r\n' + s.body.replace(/\r?\n/g, '\r\n') + '\r\n')).join('\r\n') + '\r\n';
  }

  function notesText(notes, editLog) {
    const lines = ['발명 기록', '이 기록은 발명에 내가 어떻게 기여했는지 보여 주는 자료입니다.', ''];
    [...(notes || [])].sort((a, b) => (a.d < b.d ? -1 : 1)).forEach(n => {
      lines.push(`[${n.d}] ${n.kind}`, n.text, '');
    });
    if (editLog && editLog.length) {
      lines.push('── 고친 때 (자동 기록) ──');
      editLog.forEach(e => lines.push(`${e.t}  ${e.f}  ${e.n}자`));
    }
    return lines.join('\r\n') + '\r\n';
  }

  // ── 워드 파일 만들기 ────────────────────────────────

  const xmlEsc = s => String(s).replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const para = (t, bold) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r></w:p>`;

  function documentXml(spec) {
    let body = '';
    sections(spec).forEach(s => {
      body += para(`【${s.head}】`, true);
      if (s.body != null) {
        s.body.split(/\r?\n/).forEach(line => { body += para(line, false); });
        body += '<w:p/>';
      }
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr/></w:body></w:document>';
  }

  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // 압축하지 않고 묶기만 하는 묶음 파일(zip) 만들기.
  function zip(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    files.forEach(f => {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true); local.setUint16(10, 0, true); local.setUint16(12, 0x5B96, true);
      local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true); cen.setUint16(12, 0, true); cen.setUint16(14, 0x5B96, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
      parts.push(new Uint8Array(local.buffer), name, data);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const cenSize = central.reduce((a, p) => a + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
    const all = [...parts, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((a, p) => a + p.length, 0));
    let pos = 0;
    all.forEach(p => { out.set(p, pos); pos += p.length; });
    return out;
  }

  function toDocx(spec) {
    return zip([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/document.xml', data: documentXml(spec) },
    ]);
  }

  return { sections, toText, toDocx, notesText, documentXml };
})();

if (typeof module !== 'undefined') module.exports = EXPORT;

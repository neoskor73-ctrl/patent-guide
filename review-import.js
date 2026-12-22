// 로컬 파일 전용. ZIP에서 word/document.xml만 읽고 관계 파일과 외부 리소스는 따라가지 않는다.
const REVIEW_IMPORT = (() => {
  const MAX_FILE = 8 * 1024 * 1024, MAX_XML = 12 * 1024 * 1024, MAX_TEXT = 500000;
  const badFile = 'TXT, MD 또는 DOCX 파일을 선택하세요. PDF·HWP·DOC는 본문을 복사하거나 TXT 또는 DOCX로 저장해 주세요.';
  const badZip = 'Word 문서가 손상되었거나 일반 DOCX 형식이 아닙니다. Word에서 새 DOCX로 다시 저장해 주세요.';
  const badXml = 'Word 본문 XML을 읽지 못했습니다. 새 DOCX로 다시 저장하거나 본문을 복사해 주세요.';
  const tooMuch = '본문은 50만 자까지 읽을 수 있습니다. 문서를 나누어 주세요.';
  const tooLarge = '파일이 8MB를 넘습니다. 이미지나 첨부 자료를 빼고 다시 저장해 주세요.';
  const tooBigXml = 'Word 본문을 압축 해제하면 12MB를 넘습니다. 문서를 나누거나 TXT로 저장해 주세요.';
  const blocked = '암호로 보호된 문서는 읽을 수 없습니다. 암호를 해제한 DOCX 사본을 사용하세요.';
  const controls = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffe\uffff]/;
  function fail(message) { throw new Error(message); }
  const decoder = enc => new TextDecoder(enc, { fatal: true });

  // 브라우저의 euc-kr 디코더는 CP949를 포함한다. 일부 Node ICU 빌드는 확장 한글을 따로 처리해야 한다.
  function korean(bytes) {
    const kr = decoder('euc-kr');
    if (kr.decode(Uint8Array.of(0x81, 0x41)) === '\uac02') return kr.decode(bytes);
    const ks = new Uint8Array(25 * 94 * 2);
    for (let i = 0; i < ks.length; i += 2) {
      ks[i] = 0xb0 + Math.floor(i / 188);
      ks[i + 1] = 0xa1 + i / 2 % 94;
    }
    const normal = new Set(kr.decode(ks)), extra = [];
    for (let code = 0xac00; code <= 0xd7a3; code++) {
      const ch = String.fromCharCode(code);
      if (!normal.has(ch)) extra.push(ch);
    }
    let out = '', start = 0;
    for (let i = 0; i < bytes.length; i++) {
      const a = bytes[i], b = bytes[i + 1];
      if (a < 0x80) continue;
      if (a >= 0xa1 && b >= 0xa1) { i++; continue; }
      const col = b >= 65 && b <= 90 ? b - 65 : b >= 97 && b <= 122 ? b - 97 + 26 :
        b >= 0x81 && b <= 0xfe ? b - 0x81 + 52 : -1;
      const index = (a < 0xa1 ? (a - 0x81) * 178 : 32 * 178 + (a - 0xa1) * 84) + col;
      if (a < 0x81 || col < 0 || !extra[index]) fail(badFile);
      out += kr.decode(bytes.subarray(start, i)) + extra[index];
      if (out.length > MAX_TEXT) fail(tooMuch);
      start = i + 2;
      i++;
    }
    return out + kr.decode(bytes.subarray(start));
  }

  function textFile(bytes) {
    try { return decoder('utf-8').decode(bytes); }
    catch (error) {
      try { return korean(bytes); }
      catch (e) {
        if (e.message === tooMuch) throw e;
        fail('문자 인코딩을 읽지 못했습니다. UTF-8 또는 한글 Windows(CP949) 텍스트로 다시 저장해 주세요.');
      }
    }
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function inflate(source, size) {
    let stream;
    try { stream = new DecompressionStream('deflate-raw'); }
    catch (error) { fail('이 브라우저는 DOCX 압축 해제를 지원하지 않습니다. 최신 브라우저에서 열거나 TXT로 저장하세요.'); }
    const output = new Uint8Array(size);
    const reader = new Blob([source]).stream().pipeThrough(stream).getReader();
    let pos = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (pos + value.length > size || pos + value.length > MAX_XML) {
          await reader.cancel().catch(() => {});
          fail(badZip);
        }
        output.set(value, pos);
        pos += value.length;
      }
      if (pos !== size) fail(badZip);
      return output;
    } catch (e) { fail(badZip); }
    finally { reader.releaseLock(); }
  }

  async function documentBytes(bytes) {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) fail('암호가 설정된 문서나 구형 DOC 파일일 수 있습니다. 일반 DOCX로 다시 저장하세요.');
    if (bytes.length < 22) fail(badZip);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const u16 = at => view.getUint16(at, true), u32 = at => view.getUint32(at, true);
    // ZIP의 중앙 디렉터리를 기준으로 찾는다. 로컬 헤더에 크기가 없는 데이터 설명자 방식도 지원한다.
    let end = bytes.length - 22, floor = Math.max(0, end - 65535);
    while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
    if (end < floor) fail(badZip);
    const count = u16(end + 10), central = u32(end + 16);
    if (u16(end + 4) || u16(end + 6) || u16(end + 8) !== count || count > 4096 || central === 0xffffffff)
      fail('분할 ZIP, ZIP64 또는 내부 파일이 너무 많은 문서는 지원하지 않습니다. 일반 DOCX로 다시 저장하세요.');
    if (central + u32(end + 12) !== end) fail(badZip);
    const target = 'word/document.xml';
    const matches = (at, length) => length === target.length && Array.from(target).every((c, i) => bytes[at + i] === c.charCodeAt(0));
    let pos = central, found;
    for (let i = 0; i < count; i++) {
      if (pos + 46 > end || u32(pos) !== 0x02014b50) fail(badZip);
      const len = u16(pos + 28), next = pos + 46 + len + u16(pos + 30) + u16(pos + 32);
      if (next > end || u16(pos + 34)) fail(badZip);
      if (matches(pos + 46, len)) {
        if (found !== undefined) fail(badZip);
        found = pos;
      }
      pos = next;
    }
    if (pos !== end || found === undefined) fail(badZip);
    const flags = u16(found + 8), method = u16(found + 10), checksum = u32(found + 16);
    const packed = u32(found + 20), size = u32(found + 24), local = u32(found + 42);
    if (flags & 0x2041) fail(blocked);
    if (size > MAX_XML) fail(tooBigXml);
    if (method !== 0 && method !== 8) fail('이 DOCX의 압축 방식을 지원하지 않습니다. 일반 DOCX로 다시 저장해 주세요.');
    if (local + 30 > central || u32(local) !== 0x04034b50 || u16(local + 6) !== flags || u16(local + 8) !== method) fail(badZip);
    const nameLength = u16(local + 26), start = local + 30 + nameLength + u16(local + 28);
    if (!matches(local + 30, nameLength) || start + packed > central) fail(badZip);
    if (!(flags & 8) && (u32(local + 14) !== checksum || u32(local + 18) !== packed || u32(local + 22) !== size)) fail(badZip);
    const data = bytes.subarray(start, start + packed);
    const xml = method === 0 ? data : await inflate(data, size);
    if (xml.length !== size || crc32(xml) !== checksum) fail(badZip);
    return xml;
  }

  const entities = { amp: '&', lt: '<', gt: '>', apos: "'", quot: '"' };
  function unescapeXml(text) {
    return text.replace(/&(?:#x([\da-fA-F]{1,6});|#(\d{1,7});|(amp|lt|gt|apos|quot);)?/g, (s, hex, dec, name) => {
      if (name) return entities[name];
      if (!hex && !dec) fail(badXml);
      const n = Number.parseInt(hex || dec, hex ? 16 : 10);
      if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) || controls.test(String.fromCodePoint(n))) fail(badXml);
      return String.fromCodePoint(n);
    });
  }

  // XML을 HTML로 삽입하지 않는다. 단순한 WordprocessingML 요소 중 본문 텍스트와 줄바꿈만 읽는다.
  function wordText(xml) {
    if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(xml)) fail('외부 엔티티나 DTD가 포함된 문서는 안전을 위해 읽지 않습니다.');
    if (controls.test(xml)) fail(badXml);
    const word = new Set(['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main']);
    const stack = [], pieces = [];
    const tagName = /[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?/y;
    const attr = /\s+([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
    let i = 0, chars = 0, elements = 0, root = false, body = false, inBody = false, skip = 0, prefix;
    function append(text) {
      if (!inBody || skip) return;
      chars += text.length;
      if (chars > MAX_TEXT) fail(tooMuch);
      pieces.push(text);
    }
    function close(name) {
      if (!stack.length || stack.pop() !== name) fail(badXml);
      if (name === prefix + 'p') append('\n');
      if (name === prefix + 'body') inBody = false;
      if (name === prefix + 'del' || name === prefix + 'moveFrom') skip--;
    }
    while (i < xml.length) {
      if (xml[i] !== '<') {
        const at = xml.indexOf('<', i), end = at === -1 ? xml.length : at;
        const s = xml.slice(i, end);
        if ((!stack.length && s.trim()) || s.includes(']]>')) fail(badXml);
        const value = unescapeXml(s);
        if (stack[stack.length - 1] === prefix + 't') append(value);
        i = end;
        continue;
      }
      if (xml.startsWith('<!--', i) || xml.startsWith('<?', i) || xml.startsWith('<![CDATA[', i)) {
        const cdata = xml.startsWith('<![CDATA[', i), pi = xml[i + 1] === '?';
        const stop = cdata ? ']]>' : pi ? '?>' : '-->';
        const from = i + (cdata ? 9 : pi ? 2 : 4), end = xml.indexOf(stop, from);
        if (end < 0 || (cdata && !stack.length)) fail(badXml);
        if (cdata && stack[stack.length - 1] === prefix + 't') append(xml.slice(from, end));
        i = end + stop.length;
        continue;
      }
      const closing = xml[i + 1] === '/';
      tagName.lastIndex = i + (closing ? 2 : 1);
      const match = tagName.exec(xml);
      if (!match) fail(badXml);
      const name = match[0];
      i = tagName.lastIndex;
      const attrs = new Map();
      while (!closing) {
        attr.lastIndex = i;
        const a = attr.exec(xml);
        if (!a) break;
        if (attrs.has(a[1]) || attrs.size >= 512) fail(badXml);
        attrs.set(a[1], unescapeXml(a[2] ?? a[3]));
        i = attr.lastIndex;
      }
      while (i < xml.length && /\s/.test(xml[i])) i++;
      const empty = !closing && xml[i] === '/';
      if (empty) i++;
      if (xml[i++] !== '>') fail(badXml);
      if (closing) { close(name); continue; }
      if (!stack.length) {
        if (root || !/^(?:[\w.-]+:)?document$/.test(name)) fail(badXml);
        root = true;
        prefix = name.slice(0, -'document'.length);
        if (!word.has(attrs.get(prefix ? 'xmlns:' + prefix.slice(0, -1) : 'xmlns'))) fail(badXml);
      }
      if (++elements > 300000 || stack.length >= 128) fail('Word 본문 구조가 너무 복잡합니다. TXT 형식으로 저장해 주세요.');
      if (name === prefix + 'body') {
        if (body || stack.length !== 1) fail(badXml);
        inBody = body = true;
      }
      if (name === prefix + 'del' || name === prefix + 'moveFrom') skip++;
      if (name === prefix + 'tab') append('\t');
      if (name === prefix + 'br' || name === prefix + 'cr') append('\n');
      if (name === prefix + 'noBreakHyphen') append('\u2011');
      stack.push(name);
      if (empty) close(name);
    }
    if (stack.length || !root || !body) fail(badXml);
    return pieces.join('');
  }

  async function read(file) {
    if (!file || typeof file.name !== 'string' || typeof file.arrayBuffer !== 'function') fail(badFile);
    const name = file.name.split(/[\\/]/).pop(), format = /\.(txt|md|docx)$/i.exec(name);
    if (!format) fail(badFile);
    if (file.size > MAX_FILE) fail(tooLarge);
    let bytes;
    try { bytes = new Uint8Array(await file.arrayBuffer()); }
    catch (e) { fail('파일을 열지 못했습니다. 읽기 권한과 파일 위치를 확인하세요.'); }
    if (bytes.length > MAX_FILE) fail(tooLarge);
    if (!bytes.length) fail('파일이 비어 있습니다.');
    let text;
    if (format[1].toLowerCase() === 'docx') {
      const xml = await documentBytes(bytes);
      const encoding = xml[0] === 255 && xml[1] === 254 ? 'utf-16le' : xml[0] === 254 && xml[1] === 255 ? 'utf-16be' : 'utf-8';
      let decoded;
      try { decoded = decoder(encoding).decode(xml); } catch (e) { fail(badXml); }
      text = wordText(decoded);
    } else {
      if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) fail(badFile);
      text = textFile(bytes);
      if (controls.test(text)) fail(badFile);
    }
    text = text.replace(/\r\n?/g, '\n').trim();
    if (!text) fail('분석할 본문이 없습니다. 이미지 문서라면 문자 인식 후 텍스트로 저장하세요.');
    if (text.length > MAX_TEXT) fail(tooMuch);
    return { name, text };
  }
  return { read };
})();
if (typeof module !== 'undefined') module.exports = REVIEW_IMPORT;

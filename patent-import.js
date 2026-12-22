// Google Patents와 KIPRIS의 검색 결과를 브라우저 안에서만 읽는다.
// 파일의 링크는 사용하지 않는다. 문헌번호를 확정할 수 없는 행은 건너뛴다.
const PATENT_IMPORT = (() => {
  const MAX_BYTES = 8 * 1024 * 1024, MAX_ROWS = 5000, MAX_COLUMNS = 256;
  const tooLarge = '파일은 8MB 이하, 검색 결과는 5,000행 이하로 나누어 주세요.';
  const badFormat = 'CSV 또는 탭으로 구분한 텍스트 파일을 선택하세요. 엑셀 통합 문서는 CSV UTF-8로 저장해 주세요.';
  const clean = s => s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  const normalize = s => s.normalize('NFKC').toLowerCase().replace(/^\ufeff/, '').trim();
  const names = {
    id: ['id','publicationid','documentid','문헌번호','공보번호','공개공고번호','공개등록번호','등록공개번호'],
    publication: ['publicationnumber','publicationno','publishednumber','openpublicationnumber','opennumber','공개번호','공개특허번호','공개실용신안번호','공개공보번호'],
    registration: ['registrationnumber','registernumber','registrationno','patentnumber','patentno','grantnumber','등록번호','등록특허번호','특허등록번호','등록실용신안번호','실용신안등록번호','특허번호'],
    application: ['applicationnumber','applicationno','출원번호'],
    title: ['title','inventiontitle','titleofinvention','patenttitle','발명의명칭','발명명칭','발명의이름','발명고안의명칭','발명의명칭고안의명칭','고안의명칭','명칭','제목','문헌명'],
    assignee: ['assignee','assignees','applicant','applicants','applicantname','patentee','patentowner','출원인','출원인명','출원인권리자','출원인특허권자','출원인등록권리자','권리자','등록권리자','특허권자','최종권리자','양수인'],
    inventor: ['inventor','inventors','inventorauthor','inventorname','발명자','발명인','발명자저자','발명자명','발명자고안자','고안자'],
    country: ['country','countrycode','jurisdiction','authority','국가','국가명','국가코드','발행국','발행국가','공개국가','출원국','발행국코드'],
    published: ['publicationdate','publisheddate','opendate','dateofpublication','공개일','공개일자','공개연도','공개공고일자','공개공고일','발행일','게시일','게시날짜'],
    granted: ['grantdate','registrationdate','registerdate','등록일','등록일자','등록공고일자','공고일','공고일자'],
    filed: ['filingcreationdate','filingdate','applicationdate','출원일','출원일자','출원연도'],
    priority: ['prioritydate','우선일','우선일자','최우선일','우선권주장일자'],
    date: ['date','year','일자','연도','날짜'],
    kind: ['kind','kindcode','publicationkind','문헌종류코드','공보종류코드','문헌코드'],
  };
  const headers = new Map();
  Object.entries(names).forEach(([field, labels]) => labels.forEach(label => headers.set(label, field)));
  function header(s) {
    return headers.get(normalize(s)
      .replace(/\((?:opn|gn|an|gd|opd|ad|pn|in|ap|tl|영문|국문|한글|국문명|한글명|일자|날짜|kr|ko|en)\)/g, '')
      .replace(/[^a-z0-9가-힣]/g, ''));
  }
  function findHeader(text) {
    let applicationOnly = false, start = 0;
    // Google Patents 처음 줄에는 검색 URL이 있을 수 있다. 실제 열 이름을 찾은 뒤부터 읽는다.
    for (const line of text.slice(0, 65536).split(/(?<=\n)|(?<=\r)(?!\n)/, 32)) {
      for (const delimiter of [',', '\t', ';', '|']) {
        if (!line.includes(delimiter)) continue;
        const fields = line.split(delimiter, MAX_COLUMNS + 1).map(header);
        if (!fields.includes('title')) continue;
        if (fields.some(k => ['id', 'publication', 'registration'].includes(k))) {
          if (fields.length > MAX_COLUMNS) throw new Error('파일의 열이 너무 많습니다. 필요한 열만 선택해 다시 저장하세요.');
          return { fields, start: start + line.length, delimiter };
        }
        if (fields.includes('application')) applicationOnly = true;
      }
      start += line.length;
    }
    if (applicationOnly) throw new Error('출원번호만으로는 공개 문헌을 특정할 수 없습니다. 공개번호나 등록번호 열을 포함해 다시 내려받으세요.');
    throw new Error('제목과 문헌번호 열을 찾지 못했습니다. Google Patents의 id와 title 또는 KIPRIS의 공개번호·등록번호와 발명의 명칭을 포함하세요.');
  }

  // 필드 안의 줄바꿈, 구분 문자, 이스케이프한 큰따옴표("")를 보존한다.
  function readRows(text, { start, delimiter }, onRow) {
    let row = [], value = '', quoted = false, count = 0;
    for (let i = start; i <= text.length; i++) {
      const ch = i === text.length ? '\n' : text[i];
      if (quoted) {
        if (ch !== '"') value += ch;
        else if (text[i + 1] === '"') { value += '"'; i++; }
        else quoted = false;
      } else if (ch === '"' && !value.trim()) {
        value = ''; quoted = true;
      } else if (ch === delimiter || ch === '\n' || ch === '\r') {
        if (row.length >= MAX_COLUMNS) throw new Error('열이 너무 많습니다. 파일의 구분 문자와 따옴표를 확인하세요.');
        row.push(clean(value));
        value = '';
        if (ch !== delimiter) {
          if (row.some(Boolean)) {
            if (++count > MAX_ROWS) throw new Error(tooLarge);
            onRow(row);
          }
          row = [];
          if (ch === '\r' && text[i + 1] === '\n') i++;
        }
      } else value += ch;
      if (value.length > 262144) throw new Error('한 칸의 내용이 너무 깁니다. 명세서 본문 등 긴 열을 제외해 주세요.');
    }
    if (quoted) throw new Error('닫히지 않은 큰따옴표가 있습니다. 원본 CSV 파일을 다시 내려받으세요.');
  }

  const countries = new Set(('KR US WO EP JP CN TW DE FR GB CA AU IN ES IT RU CH NL AT BE BR MX DK FI NO SE PL PT NZ HK IL SG ZA MY TH ID PH VN AR CL CO CZ GR HU RO TR UA SU DD EA AP OA AT BG CS CY EE EG HR IE IS LT LU LV MC MD MT RS SI SK SM YU MA TN DZ GE KZ BY UY PE SA AE').split(' '));
  const labels = new Map(Object.entries({한국:'KR',대한민국:'KR',미국:'US',일본:'JP',중국:'CN',유럽:'EP',국제:'WO',PCT:'WO',WIPO:'WO',EPO:'EP',독일:'DE',대만:'TW',영국:'GB'}));
  function identify(raw, field, country, kind) {
    // 일부 KIPRIS 내보내기는 번호 뒤에 일자를 같이 표기한다.
    let id = raw.normalize('NFKC').toUpperCase().trim()
      .replace(/\s*\(\d{4}[-./]?\d{2}[-./]?\d{2}\)\s*$/, '')
      .replace(/[\s\u2010-\u2015/-]/g, '');
    if (!id || id.length > 32 || !/^[A-Z0-9]+$/.test(id)) return '';
    const code = id.slice(0, 2);
    const prefix = /^[A-Z]{2}$/.test(code);
    if (prefix) { country = code; id = id.slice(2); }
    else if (!country && (field === 'publication' || field === 'registration')) country = 'KR';
    if (!countries.has(country)) return '';
    if (/^\d+$/.test(id) && /^[A-Z]\d{0,2}$/.test(kind)) id += kind;
    if (country !== 'KR') {
      // 국가와 문헌 종류가 둘 다 있어야 한다. 출원 일련번호에 임의의 종류를 붙이지 않는다.
      return /^(?:D|RE|PP|H|S|T)?\d{4,15}[A-Z]\d{0,2}$/.test(id) ? country + id : '';
    }
    if (/^(?:10\d{7}B[12]|20\d{7}Y[12]|(?:19|20)\d{9}[AU]\d?)$/.test(id)) return 'KR' + id;
    // 국내 공개번호 10-YYYY-NNNNNNN 및 20-YYYY-NNNNNNN. 같은 형식의 출원번호는 받지 않는다.
    if (field === 'publication') {
      const p = /^(10|20)((?:19|20)\d{9})([AU]\d?)?$/.exec(id);
      if (p) {
        const suffix = p[1] === '10' ? 'A' : 'U';
        if (p[3] && !p[3].startsWith(suffix)) return '';
        return 'KR' + p[2] + (p[3] || suffix);
      }
    }
    // 등록번호의 부가번호 0000은 Google Patents 문헌번호에서 제외한다.
    if (field === 'registration') {
      const r = /^((?:10|20)\d{7})(?:0000)?$/.exec(id);
      if (r) return 'KR' + r[1] + (r[1].startsWith('10') ? 'B1' : 'Y1');
    }
    return '';
  }

  function dateValue(value) {
    const cleanDate = value.trim().replace(/\s*(?:년|월|[./-])\s*/g, '-').replace(/(?:일|-)$/, '');
    const full = /^((?:18|19|20)\d\d)-?(\d{1,2})-?(\d{1,2})(?:[T ]\d\d:\d\d.*)?$/.exec(cleanDate);
    if (full) {
      const date = full[1] + '-' + full[2].padStart(2, '0') + '-' + full[3].padStart(2, '0');
      const time = Date.parse(date + 'T00:00:00Z');
      return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? date : '';
    }
    const year = /^(?:18|19|20)\d{2}$/.exec(cleanDate);
    if (year) return year[0];
    // 일/월이 모호한 지역 형식은 연도만 사용한다.
    const local = /^\d{1,2}-\d{1,2}-((?:18|19|20)\d{2})$/.exec(cleanDate);
    return local ? local[1] : '';
  }

  function parse(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('검색 결과 파일이 비어 있습니다.');
    if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) throw new Error(tooLarge);
    if (/^PK\u0003\u0004|^\s*<(?:!doctype|html|table)|\u0000/i.test(text)) throw new Error(badFormat);
    const format = findHeader(text), results = [], seen = new Set();
    readRows(text, format, row => {
      function first(field) {
        const i = format.fields.findIndex((f, col) => f === field && row[col]);
        return i === -1 ? '' : row[i];
      }
      const title = first('title');
      if (!title) return;
      const raw = first('country').toUpperCase();
      const country = labels.get(raw) || raw;
      const kind = first('kind').toUpperCase();
      let id = '';
      for (const key of ['id', 'publication', 'registration']) {
        id = identify(first(key), key, country, kind);
        if (id) break;
      }
      if (!id || seen.has(id)) return;
      seen.add(id);
      const date = ['published', 'granted', 'filed', 'priority', 'date'].map(key => dateValue(first(key))).find(Boolean) || '';
      results.push({ id, title, assignee: first('assignee'), inventor: first('inventor'), date, country: id.slice(0, 2) });
    });
    if (!results.length) throw new Error('제목과 유효한 공개·등록 문헌번호가 함께 있는 결과가 없습니다. 출원번호나 링크만 있는 행은 불러올 수 없습니다.');
    return results;
  }

  async function read(file) {
    if (!file || typeof file.arrayBuffer !== 'function') throw new Error(badFormat);
    if (file.size > MAX_BYTES) throw new Error(tooLarge);
    let bytes;
    try { bytes = new Uint8Array(await file.arrayBuffer()); }
    catch (e) { throw new Error('파일을 읽지 못했습니다. 파일 위치와 읽기 권한을 확인하세요.'); }
    if (bytes.length > MAX_BYTES) throw new Error(tooLarge);
    if ((bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4)
        || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) throw new Error(badFormat);
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) {
      try { text = new TextDecoder('euc-kr', { fatal: true }).decode(bytes); }
      catch (error) { throw new Error('한글 인코딩을 읽을 수 없습니다. CSV UTF-8 형식으로 다시 저장하세요.'); }
    }
    return parse(text);
  }

  return { parse, read };
})();
if (typeof module !== 'undefined') module.exports = PATENT_IMPORT;

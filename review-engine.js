// 브라우저 내부에서만 실행하는 규칙 기반 명세서 검토. 외부 조회나 저장, 원본 수정은 하지 않는다.
const REVIEW_ENGINE = (function reviewEngine() {
  // 추출할 수 있는 문장과 실제 작성 항목만 사용한다. 문헌은 단어 대조에만 쓰인다.
  const labels = {
    title:'발명의 명칭', field:'기술분야', background:'배경기술', problem:'해결하려는 과제',
    solution:'해결 수단', effect:'발명의 효과', drawings:'도면 설명', detail:'구체적인 내용',
    signs:'부호의 설명', abstract:'요약', repFig:'대표도'
  };
  const str = x => typeof x === 'string' ? x : '';
  const oneLine = s => str(s).replace(/\s+/g, ' ').trim();
  const unique = values => [...new Set(values)];
  const short = (s, n = 60) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  const normalize = s => oneLine(s).normalize('NFKC').toLowerCase();
  const sentence = s => s && !/[.!?。]$/.test(s) ? s + '.' : s;
  const units = 'mm²|mm³|cm²|cm³|m²|m³|kHz|MHz|GHz|Hz|kPa|MPa|Pa|mm|cm|km|µm|μm|nm|㎜|㎝|㎛|mL|ml|㎖|kg|mg|μg|㎏|mA|mV|kW|mW|rpm|bar|ms|℃|°C|°F|%|m|g|L|A|V|W|s|초|분|시간|개|회|배';
  const numberPart = '[+−-]?\\d+(?:\\.\\d+)?';
  const unitEnd = '(?![A-Za-z0-9])';
  const range = new RegExp(`(${numberPart})\\s*(${units})?\\s*(?:~|∼|～|–|내지|에서|부터)\\s*(${numberPart})\\s*(${units})${unitEnd}`, 'g');
  const measurement = new RegExp(`(${numberPart})\\s*(${units})${unitEnd}`, 'g');
  const missingUnit = /(?:온도|습도|압력|길이|직경|지름|두께|높이|너비|무게|중량|용량|속도|농도|전압|전류)(?:값)?(?:은|는|이|가|을|를|:|：)?\s*[+−-]?\d+(?:\.\d+)?(?:\s*(?:~|∼|～|내지)\s*[+−-]?\d+(?:\.\d+)?)?(?=(?:이다|로\s*설정|으로\s*설정|이고|이며|이상|이하|미만|초과)|[,.!?](?!\d)|$)/g;
  const canonicalNumber = s => s.normalize('NFKC').replace(/\s/g, '').replace('−', '-');
  const placeholders = /\{\{[^{}]*\}\}|\[\s*(?:입력|작성|기입|미정|추가)[^\]]*\]|○{2,}|□{2,}|…{2,}|(?:TODO|TBD)(?![a-z])/i;

  function polish(raw) {
    const reasons = [];
    let after = raw;
    function change(next, reason) {
      if (next !== after) reasons.push(reason);
      after = next;
    }
    // 줄바꿈과 표의 들여쓰기를 보존하고, 수치나 단위의 종류를 바꾸지 않는다.
    change(after.replace(/([^\s]) {2,}(?=\S)/g, '$1 ').replace(/([가-힣]) +([,.!?])/g, '$1$2')
      .replace(/ +(?=\r?\n|$)/g, ''), '겹친 공백과 문장부호 앞 공백 정리');
    change(after.replace(/(^|[\s,;])([가-힣]{2,24})(?: +\2)+(?=[\s,.;!?]|$)/g, '$1$2'), '바로 이어진 같은 낱말 확인');
    change(after.replace(/됬/g, '됐').replace(/되여/g, '되어').replace(/되었슴니다/g, '되었습니다')
      .replace(/할수\s*(있|없)/g, '할 수 $1').replace(/([될갈볼쓸줄일낼])수(있|없)/g, '$1 수 $2')
      .replace(/([할될갈볼쓸줄일낼]) 수(있|없)/g, '$1 수 $2')
      .replace(/포함합니디/g, '포함합니다').replace(/포함한디(?=[.!?\s]|$)/g, '포함한다'), '맞춤법과 띄어쓰기 확인');
    change(after.replace(/(^|[^A-Za-z0-9_.])(\d+(?:\.\d+)?)(mm|cm|km|kg|mg|mL|ml|kHz|MHz|Hz|kPa|MPa|mV|mA|rpm|μm|µm|nm|ms|V|A|W)(?![a-zA-Z0-9])/g,
      '$1$2 $3'), '숫자와 단위 기호 사이 띄어쓰기');
    return { after, reasons };
  }

  const omit = new Set(('본 발명 발명의 본발명 기술 기술분야 관련 하나 각종 상기 해당 이상 이하 복수 적어도 이러한 위한 또는 특정 하는 하고 으로 이루어진 갖는 포함 구비 ' +
    '방법 장치 제공 통해 대해 따라 경우 같이 먼저 사용 이용 활용 이것 이를 통하여 하여 위한 위해 해결 가지는 과제 수단 문제 효과 발명자 명칭 이름 요약 배경 ' +
    '자동으로 자동 상술한 새로운 기존 종래 시키는 되는 위한 다음 같은 수가 있는 없는 항목 내용 된다 한다 있다 없다 것을 에서 있어서 관한 때문 그리고 각각 있도록 되도록 특허 ' +
    '것이 목적 답변 질문 익을 막혀 닫으면 열면 새는 줄이기 이다 이며 이고 항에 이런 그런 대해 다시 하고 아래 ' +
    'mm cm km kg mg ml khz mhz hz kpa mpa mv ma rpm nm ms ' +
    'the this that and using with method device for from having includes comprising into are an of or is to as at in on').split(/\s+/));
  const suffixes = ['으로부터','에서의','으로써','으로서','에서는','으로는','이라는','이라면','하려는','로부터','함으로써','하기','하면','하여','하는','되는','한다','된다','에만','에서','으로','이고','이며','에는','에서','하고','하며','이다','보다','까지','와','과','의','을','를','은','는','이','가','에','로'];
  function keywordsOf(text) {
    const words = str(text).normalize('NFKC').match(/[가-힣]{2,}|[A-Za-z][A-Za-z0-9_-]+/g) || [];
    const out = [];
    for (const word of words) {
      if (word.length > 36 || omit.has(word.toLowerCase())) continue;
      const suffix = suffixes.find(s => word.length - s.length >= 2 && word.endsWith(s));
      const token = suffix ? word.slice(0, -suffix.length) : word;
      if (omit.has(token.toLowerCase()) || /(?:입니다|습니다|싶다|으므로|한[다디]|는다|인다|기를|되어|지는|지면|열려|맺히|생기|부푸|줄이|시키|[은는]데)$/.test(token)) continue;
      out.push(token);
      if (out.length >= 100) break;
    }
    return out;
  }

  // 1행에 여러 표제를 붙인 경우도 내용만 추출한다. 임의의 속성명은 허용하지 않는다.
  function splitHeadings(source) {
    const named = {};
    const keys = {발명의명칭:'title', 명칭:'title', 이름:'title', 제목:'title', 해결하려는과제:'problem', 문제:'problem', 과제:'problem',
      해결:'solution', 해결수단:'solution', 해결방법:'solution', 구성:'solution', 발명의효과:'effect', 효과:'effect', 기대효과:'expected', 요약:'abstract'};
    const marks = [...source.matchAll(/(?:^|[\s|;,/·])(?:【\s*)?(발명의\s*명칭|명칭|이름|제목|해결하려는\s*과제|과제|문제|해결\s*수단|해결\s*방법|해결|구성|발명의\s*효과|기대\s*효과|효과|요약)\s*[:：】]\s*/g)];
    marks.forEach((m, i) => {
      const key = keys[m[1].replace(/\s/g,'')];
      const body = oneLine(source.slice(m.index + m[0].length, marks[i + 1]?.index)).replace(/[\s/|;,·]+$/, '');
      if (body && !named[key]) named[key] = body;
    });
    return named;
  }

  function titleOf(s) {
    const text = oneLine(s).replace(/^(?:본 발명은|이 발명은|발명은)\s*/, '').replace(/(?:에 관한 것이다|입니다|이다)?[.。]*$/, '');
    if (!text || text.length > 180 || /[?？!！]|싶다|하겠다|하고자|예정|필요하다|\d$/.test(text)) return '';
    const end = text.match(/(?:하는|되는|갖는|있는|하도록 한|막는|닫히는|줄이는|방지하는|가능한|구비한|장착한|갖춘|위한)\s+([^,;:.]{2,35})$/);
    if (end && !/(?:한다|된다|있다|없다|하고|이다|하다|이다|해요)$/.test(end[1])) {
      const noun = end[1].trim();
      if (/^(?:것|것으로|것이다|수 있다|수 있는)/.test(noun)) return '';
      if (/^(?:장치|구조|방법|제품|시스템|기구|용기|기술)$/.test(noun)) return text.length <= 65 ? text : '';
      return noun;
    }
    if (/^.{1,64}(?:장치|구조|모듈|기구|조성물|제조법|방법|시스템|센서|렌즈|뚜껑|용기|화분|필터|가방|의자|헬멧|밸브|시트|공정|소재|도구|키트|포장재|로봇|기계|회로|플랫폼)$/.test(text)) return text;
    if (text.length <= 38 && !/[.,;:→]/.test(text) && !/(?:다|해요|한다|되며|하고|때문|필요|무엇|문제|불편|하기|당김|발생)$/.test(text)) return text;
    return '';
  }

  function extract(idea, spec) {
    const source = str(idea).trim();
    const named = splitHeadings(source);
    const free = Object.keys(named).length ? '' : source;
    const parts = free.split(/(?<=[.!?。])\s+|[\n;；]+/).map(oneLine).filter(Boolean);
    const main = parts.find(s => /(?:기\s*위해|기\s*위하여|기\s*위한)/.test(s)) || parts[0] || '';
    const goal = /^(.{2,220}?(?:해결하|방지하|개선하|줄이|막|없애|낮추|높이|향상시키|절감하|제거하|완화하|피하|하))기\s*위(?:해|하여|한)\s*[,，]?\s*(.+)$/.exec(main);
    const problemLine = parts.find(s => /문제가\s*있|어려움|불편하|곤란하|단점이|하기\s*어렵/.test(s));
    const problem = named.problem || (goal ? goal[1] + '는 것이 목적이다.' : problemLine || '');
    const solutionPattern = /활용|이용|사용하|사용해|연결|설치|연동|고정|결합|배치|구비|포함|이루어|장착|갖는|가열|조절|감지|제어|측정|계산|기록|전달|공급|배출|회전|움직|누르면|닫으면|열면|열리|하는\s|되는\s|[가-힣]면\s/;
    const mechanism = goal?.[2] || parts.find(s => s !== problemLine && solutionPattern.test(s)) || '';
    const title = named.title || titleOf(mechanism || main);
    let solution = named.solution || mechanism;
    if (solution && !named.solution && /하는\s+[^,;.!?]{2,32}(?:입니다|이다)?[.。]?$/.test(solution) && title) {
      // ‘밸브가 열려 가스를 배출하는 보관 용기’에서 작동만 떼어 쓴다.
      const relative = solution.match(/^(.{2,220})([가-힣]{2})하는\s+([^,;.!?]{2,32})[.。]?$/);
      if (relative && !/(기대|예상|가정|희망|목적|계획|검토|예정)/.test(solution) && !/(?:한다|된다|이다|있다|없다|하며|됩니다|합니다)$/.test(relative[3])) {
        solution = relative[1] + relative[2] + '한다.';
      }
    }
    const stated = parts.find(s => /^(?:그 결과|이를 통해|이로써|이에 따라|따라서)|(?:줄어든다|개선된다|감소한다|절감된다|향상된다|방지된다|낮아진다|높아진다|줄일 수 있다)[.。]?$/.test(s));
    let effect = named.effect || (named.expected ? '기대 효과는 ' + named.expected : '') || stated || '';
    let expectation = !!named.expected;
    if (!effect && goal && !/(못하|않|없다고|아니|실패|불가능)/.test(main)) {
      const objective = goal[1];
      const verb = /(?:줄이|낮추|높이|없애|해결하|방지하|절감하|개선하|제거하|완화하|피하|향상시키)$/.test(objective);
      if (verb) {
        effect = objective + '는 효과를 기대한다.';
        expectation = true;
      }
    }
    let abstract = named.abstract || (free && (goal || mechanism || parts.length > 1) && free.length <= 400 ? oneLine(free) : '') ||
      unique([named.solution || str(spec.solution), named.effect || str(spec.effect)].map(oneLine).filter(Boolean)).map(sentence).join(' ');
    if (goal && parts.length === 1 && title && main.endsWith(title) && solution.endsWith('한다.')) {
      abstract = title === mechanism ? '본 발명은 ' + main + '이다.' :
        '본 발명은 ' + goal[1] + '기 위한 ' + title + '이다. ' + solution;
    }
    return { title, problem, solution, effect, abstract, expectation };
  }

  function analyze({ idea = '', spec = {}, references = [] } = {}) {
    spec = spec && typeof spec === 'object' ? spec : {};
    const claims = Array.isArray(spec.claims) ? spec.claims : [];
    const original = new Map(Object.keys(labels).map(k => [k, str(spec[k])]));
    claims.forEach((c, i) => original.set('claims.' + i, str(c?.text)));
    const fields = Object.fromEntries([...original].map(([field, value]) => [field, value.trim()]));
    const issues = [], edits = [], questions = [];
    const ask = text => { if (!questions.includes(text)) questions.push(text); };
    function flag(field, kind, detail, severity = 'warn') {
      const where = labels[field] || '청구항 ' + (Number(field.split('.')[1]) + 1);
      issues.push({ field, label: where + ' · ' + kind, detail, severity });
    }
    const rawIdea = str(idea);
    const cleanIdea = polish(rawIdea).after.trim();
    const candidates = extract(cleanIdea, fields);
    const context = [cleanIdea, fields.title, fields.solution, fields.problem, fields.detail, fields.abstract].filter(Boolean).join(' ');
    const hasDraft = Object.values(fields).some(Boolean);
    const hasIdea = !!cleanIdea;
    const sourceWords = [fields.title || candidates.title, cleanIdea, fields.solution, fields.problem, fields.detail, fields.abstract,
      ...claims.slice(0, 4).map(c => str(c?.text))].map(keywordsOf).flat();
    const seen = new Set();
    const keywords = sourceWords.filter(word => {
      const token = normalize(word);
      if (seen.has(token)) return false;
      seen.add(token);
      return true;
    }).slice(0, 10);
    const topic = short(fields.title || candidates.title || keywords.slice(0, 2).join(' '), 40);
    for (const [field, raw] of original) {
      const value = fields[field];
      if (!value) {
        const candidate = candidates[field];
        if (!candidate || typeof candidate !== 'string' || placeholders.test(candidate) || !['title','problem','solution','effect','abstract'].includes(field)) continue;
        // 빈 칸은 대신 채우지 않는다(명세서는 발명가가 직접 쓴다). 무엇을 쓰면 되는지만 짚어 준다.
        const hint = field === 'effect' && candidates.expectation ? ' 기대하는 효과와 실제로 확인한 결과는 나눠 쓰세요.' : '';
        flag(field, '비어 있음', '아직 비어 있습니다. 위에 적은 발명 설명 가운데 이 항목에 해당하는 내용을 내 말로 직접 써 넣으세요.' + hint, 'tip');
        continue;
      }
      const { after, reasons } = polish(raw);
      if (reasons.length) {
        // 청구항은 권리 범위라 고침안을 만들지 않고 짚어 주기만 한다. 발명가가 직접 고친다.
        if (!field.startsWith('claims.')) edits.push({ field, before: raw, after, reason: reasons.join(' · ') });
        flag(field, '표기 확인', reasons.join(' · ') + (field.startsWith('claims.') ? '. 청구항은 직접 고쳐 주세요.' : '. 원문과 수정안을 비교하세요.'), 'tip');
      }
      if (placeholders.test(value)) flag(field, '미완성 부분', '빈 표시나 작성 메모가 남아 있습니다. 실제로 확인한 내용으로 채우세요.', 'error');
      if ((value.match(/\(/g) || []).length !== (value.match(/\)/g) || []).length) flag(field, '괄호', '여는 괄호와 닫는 괄호의 수가 다릅니다.', 'error');
      if (/(?:무조건|세계 최초|유일무이|완벽하게|최고의|획기적인|절대적으로)/.test(value)) {
        flag(field, '근거 확인', '비교·강조 표현의 기준과 근거가 있나요? 확인한 구조와 관찰 결과를 중심으로 설명하세요.');
      }
      const missed = unique(value.match(missingUnit) || []);
      if (missed.length) flag(field, '단위 확인', '“' + missed.slice(0, 3).join('”, “') + '” 뒤에 측정 단위가 있는지 확인하세요. 숫자는 그대로 두었습니다.');
      for (const m of value.matchAll(range)) {
        const left = normalize(m[2] || m[4]), right = normalize(m[4]);
        if (left !== right) {
          flag(field, '범위 단위', `“${m[0]}”에서 양쪽 단위가 다릅니다. 단위를 맞춰 범위를 확인하세요.`);
          break;
        }
        if (Number(m[1].replace('−','-')) > Number(m[3].replace('−','-'))) {
          flag(field, '수치 범위', `“${m[0]}”의 앞 값이 뒤 값보다 큽니다. 범위인지 감소 순서인지 확인하세요.`);
          break;
        }
      }
    }

    const figures = s => unique([...s.matchAll(/(?:^|[^가-힣A-Za-z0-9])도(?:면)?\s*(\d+[A-Za-z]?)(?![A-Za-z0-9])/g)].map(m => m[1].toLowerCase()));
    const listed = figures(fields.drawings);
    const used = figures([fields.detail, fields.solution].join('\n'));
    const missing = used.filter(n => !listed.includes(n));
    if (missing.length) flag('drawings', '도면 설명 누락', `본문에서 인용한 ${missing.slice(0, 6).map(n => '도 ' + n).join(', ')} 설명을 찾지 못했습니다.`);
    if (fields.repFig) {
      const rep = figures(fields.repFig)[0] || (/^\d+[a-z]?$/i.test(fields.repFig) ? fields.repFig.toLowerCase() : '');
      if (!rep || !listed.includes(rep)) flag('repFig', '대표도 번호', '입력한 대표도와 일치하는 번호를 도면 설명에서 확인하세요.');
    }
    const symbols = new Map();
    function recordSymbol(name, code) {
      if (!name || /^(?:청구항|도면|그림|수학식|실시예|단계|항목|번호)$/.test(name)) return;
      if (!symbols.has(code)) symbols.set(code, new Set());
      symbols.get(code).add(name);
    }
    for (const m of [fields.solution, fields.detail, fields.drawings].join('\n').matchAll(/([가-힣A-Za-z]{2,30})\s*\(([A-Z]?\d+[a-z]?)\)/g)) recordSymbol(m[1], m[2]);
    for (const m of fields.signs.matchAll(/^\s*([A-Z]?\d+[a-z]?)\s*[:：-]\s*([^\r\n]+)/gm)) recordSymbol(m[2].trim().split(/\s+/).at(-1), m[1]);
    for (const [code, names] of symbols) if (names.size > 1) {
      flag(fields.signs ? 'signs' : 'detail', '부호 불일치', `부호 ${code}에 ${[...names].map(n => '“' + short(n, 24) + '”').join(', ')}가 함께 쓰였습니다. 같은 부품인지 확인하세요.`);
    }

    const body = [fields.detail, fields.solution].join(' ');
    const bodyNumbers = new Set((body.match(measurement) || []).map(canonicalNumber));
    const written = claims.some(c => str(c?.text).trim());
    if (hasDraft && !written) flag('claims.0', '내용 보완', spec.mode === 'prov' ? '정식 명세서로 보완할 때 청구할 구성을 정리해 두세요.' : '청구항 내용이 비어 있습니다. 보호하려는 구성을 직접 확인해 작성하세요.', spec.mode === 'prov' ? 'tip' : 'warn');
    claims.forEach((c, i) => {
      const field = 'claims.' + i, value = fields[field], ref = Number(c?.ref || 0);
      if (!value) {
        if (written) flag(field, '빈 항목', '내용이 없는 청구항입니다. 채우거나 불필요하면 삭제하세요.', 'error');
        return;
      }
      const mentions = unique([...value.matchAll(/(?:제\s*(\d+)\s*항|청구항\s*(\d+))/g)].map(m => Number(m[1] || m[2])));
      const valid = n => Number.isInteger(n) && n > 0 && n <= i && !!fields['claims.' + (n - 1)];
      if ((ref !== 0 && !valid(ref)) || mentions.some(n => !valid(n))) {
        flag(field, '인용 번호', '인용한 앞 청구항이 비어 있거나 자기 자신·뒤 항을 가리킵니다. 번호와 내용을 같이 확인하세요.', 'error');
      } else if ((ref > 0 && !mentions.includes(ref)) || (ref === 0 && mentions.length)) {
        flag(field, '인용 표시', '선택한 청구항 종류와 본문에 적은 인용 번호가 일치하지 않습니다.');
      }
      if (/적절히|적당한|최적의|충분히|대략|필요에 따라/.test(value)) flag(field, '모호한 표현', '조건이나 범위를 다른 사람이 같은 뜻으로 이해할 수 있는지 확인하세요.');
      if (body.trim()) {
        const absent = unique((value.match(measurement) || []).filter(m => !bodyNumbers.has(canonicalNumber(m))));
        if (absent.length) flag(field, '본문 수치 대조', '“' + absent.slice(0, 4).join('”, “') + '”와 같은 표기를 해결 수단·구체적인 내용에서 찾지 못했습니다. 단위 환산과 범위도 대조하세요.');
      }
    });

    if (!hasIdea && !hasDraft) {
      ask('무엇이 불편했고, 어떤 구성이나 순서로 해결하려고 하나요?');
    } else {
      if (!fields.problem && !candidates.problem) ask(`${topic ? '“' + topic + '”에서 ' : ''}기존 방식의 어떤 문제가 언제 발생하나요?`);
      const threshold = context.match(/(압력|온도|습도|수분|농도|속도|전압|흐름|하중|밝기)(?:이|가|은|는)?\s*(?:높아지면|낮아지면|올라가면|내려가면|변하면|상승하면|증가하면|감소하면)/);
      if (threshold) ask(`“${threshold[0]}”이라는 조건은 어떤 ${threshold[1]} 값과 단위로 확인하나요? 작동 전후의 상태도 적어 보세요.`);
      if (/밸브/.test(context)) ask('밸브는 어디에 연결되며 어떤 조건에서 열리고 다시 닫히나요?');
      if (/가열|냉각/.test(context)) ask('어느 부분의 온도를 어떤 방식으로 바꾸고, 작동을 멈출 기준은 무엇인가요?');
      const quantity = context.match(measurement)?.[0];
      if (quantity) ask(`“${quantity}”는 어떤 조건에서 정한 값인가요? 실제로 확인한 범위와 측정 방법은 무엇인가요?`);
      if (!fields.detail) ask(`${topic ? '“' + topic + '”의 ' : ''}핵심 구성은 무엇이며, 각 구성이 어떤 순서로 작동하나요?`);
      if (!fields.effect || !/실험|측정|관찰|비교/.test(fields.effect)) ask('예상한 효과와 직접 확인한 결과는 어떻게 다른가요? 비교 기준과 확인 조건이 있나요?');
    }

    // 실제 문헌의 제목과 초록에 있는 낱말만 사용한다. 검색 보조어·출원인·발명자는 제외한다.
    const matches = [];
    const docs = Array.isArray(references) ? references : [];
    let compared = 0;
    for (const [index, doc] of docs.entries()) {
      const source = typeof doc === 'string' ? doc : [str(doc?.title), str(doc?.abstract)].join(' ');
      if (!source.trim() || !keywords.length) continue;
      compared++;
      const plain = normalize(source);
      const english = new Set(plain.match(/[a-z][a-z0-9_-]+/g) || []);
      const common = keywords.filter(key => /[가-힣]/.test(key) ? plain.includes(normalize(key)) : english.has(normalize(key)));
      if (common.length) matches.push({ name: short(oneLine(doc?.id), 36) || '문헌 ' + (index + 1), common });
    }
    if (compared) {
      matches.sort((a,b) => b.common.length - a.common.length);
      const matching = matches.slice(0, 3).map(m => `${m.name}에 “${m.common.slice(0,4).join('”, “')}”`).join(' / ');
      flag('background', '문헌 단어 대조', matching ? `${compared}건 중 ${matches.length}건과 표현이 겹칩니다. ${matching}. 원문의 구성과 작동을 직접 비교하세요.` :
        `비교한 ${compared}건에서 같은 검색어를 찾지 못했습니다. 제목·초록의 언어와 동의어에 따라 결과가 달라집니다.`, 'tip');
      if (matches.length) questions.unshift(`${matches[0].name}의 “${matches[0].common[0]}”와 내 발명은 구체적으로 어떤 구성이나 작동 조건이 다른가요?`);
    }
    const summaryText = cleanIdea || fields.abstract || fields.solution || fields.detail || fields.title || Object.values(fields).find(Boolean) || '';
    const summary = summaryText ? short(oneLine(summaryText), 220) : '한 줄 설명이나 작성 중인 명세서를 입력하면 점검할 수 있습니다.';
    const priority = { error:0, warn:1, tip:2 };
    issues.sort((a,b) => priority[a.severity] - priority[b.severity]);
    return { summary, keywords, questions: questions.slice(0, 6), issues, edits };
  }
  return { analyze };
})();
if (typeof module !== 'undefined') module.exports = REVIEW_ENGINE;

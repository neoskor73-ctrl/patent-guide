// 제출 전 자동 점검. 정해진 규칙으로 글자를 견주어 보는 기계적인 점검이며,
// 등록 가능성을 판단하지 않는다.

const CHECKS = (() => {
  const FIELDS = typeof SPEC_FIELDS !== 'undefined' ? SPEC_FIELDS : require('./spec-data.js').SPEC_FIELDS;

  const PARTICLES = ['으로부터', '로부터', '으로써', '으로서', '에서의', '하도록', '되도록', '이루어진', '이루어지는', '시키는',
    '에서', '에게', '으로', '하는', '되는', '하고', '하며', '하여', '되어', '되며', '되고', '이며', '이고', '이다', '에는', '있는', '없는',
    '과', '와', '을', '를', '이', '가', '은', '는', '의', '에', '로', '도', '된', '한']
    .sort((a, b) => b.length - a.length);

  const STOP = new Set(['상기', '있어서', '포함', '특징', '것', '구비', '또는', '하나', '이상', '이하', '적어도', '복수', '각각', '따른', '따라',
    '의해', '위한', '통해', '대해', '갖는', '가지는', '어느', '한항', '내지', '그리고', '여기서', '더욱', '상태', '경우', '때',
    '것을', '것이', '것은', '것으로', '하는', '되는', '하여', '하고', '하며', '되어', '되며', '위해', '위하여', '의하여', '대하여', '관한',
    '있다', '한다', '된다', '있고', '있으며', '있도록', '하도록', '되도록', '로서', '로써', '이때', '또한', '각', '그', '이', '및']);

  const VAGUE = [
    [/약\s*\d/g, '약'], [/대략/g, '대략'], [/거의/g, '거의'], [/적절(한|히|하게)/g, '적절한'], [/적당(한|히|하게)/g, '적당한'],
    [/적합(한|하게)/g, '적합한'], [/필요에\s*따라/g, '필요에 따라'], [/원하는/g, '원하는'], [/최적/g, '최적'],
    [/바람직/g, '바람직하게'], [/예를\s*들(어|면)/g, '예를 들어'], [/충분(한|히)/g, '충분히'], [/[가-힣]\s등(의|을|이|과|으로|에)?(?=[\s,.]|$)/g, '등'],
  ];
  const UNIT = /\d+(\.\d+)?\s*(mm|cm|㎜|㎝|μm|nm|m|kg|g|㎏|%|℃|°C|°|도|초|분|시간|V|W|A|Hz|ml|㎖|L|개|배|bar|Pa|rpm)(?![A-Za-z])/;

  const squash = s => String(s || '').replace(/\s+/g, '');
  const text = (spec, id) => String(spec[id] || '').trim();

  function stem(w) {
    for (const p of PARTICLES) if (w.length - p.length >= 2 && w.endsWith(p)) return w.slice(0, -p.length);
    return w;
  }
  const found = (hay, st) => hay.includes(st) || (st.length >= 3 && hay.includes(st.slice(0, -1)));

  // i 번째 청구항이 끌어온 앞 청구항들의 글을 모은다.
  function ancestorText(claims, i) {
    let out = '', cur = claims[i], guard = 0;
    while (cur && cur.ref > 0 && guard++ < 50) {
      const parent = claims[cur.ref - 1];
      if (!parent || parent === cur) break;
      out = parent.text + ' ' + out;
      cur = parent;
    }
    return out;
  }

  function uniq(arr) { return [...new Set(arr)]; }

  function run(spec, opt = {}) {
    const items = [];
    const red = (where, msg, list) => items.push({ level: 'red', where, msg, list });
    const yellow = (where, msg, list, verify) => items.push({ level: 'yellow', where, msg, list, verify: !!verify });
    const prov = spec.mode === 'prov';
    const claims = (spec.claims || []).map(c => ({ text: String(c.text || '').trim(), ref: Number(c.ref) || 0 }));
    const written = claims.filter(c => c.text);

    // 1. 빈 항목
    const empty = FIELDS.filter(f => f.required && !text(spec, f.id)).map(f => f.label);
    if (empty.length) (prov ? yellow : red)('빈 항목', prov
      ? '임시명세서는 형식이 자유롭지만, 적힌 내용만 그 날짜로 보호받습니다. 비어 있는 항목이 있습니다.'
      : '꼭 써야 하는 항목이 비어 있습니다.', empty);

    // 2. 구체적인 내용
    const detail = text(spec, 'detail');
    if (detail) {
      if (detail.length < 500) yellow('구체적인 내용', `지금 ${detail.length}자입니다. 처음 낸 글에 없는 내용은 나중에 넣을 수 없습니다. 부품마다 모양·재료·이어지는 방식·작동 순서를 더 적을 것이 없는지 살펴보세요.`);
      if (!/(다른\s*실시예|변형|대신|수도\s*있|수\s*있다|또는|선택적)/.test(detail)) yellow('구체적인 내용', '바꿔도 되는 부분(변형 예)이 보이지 않습니다. 다른 재료·모양·순서로도 된다면 "다른 실시예에서는 …일 수도 있다"처럼 적어 두어야 나중에 물러설 자리가 생깁니다.');
      const hollow = uniq((detail.match(/최적의|효율적으로|적절히|적절하게|알아서|자동으로\s*판단/g) || []));
      if (hollow.length) yellow('구체적인 내용', '무엇을 한다고만 적고 어떻게 하는지가 빠진 문장이 아닌지 살펴보세요.', hollow);
    }

    // 3. 같은 번호에 다른 이름, 같은 이름에 다른 번호
    const body = ['solution', 'drawings', 'detail', 'signs'].map(id => text(spec, id)).join('\n');
    const byNum = {}, byName = {};
    const signRe = /((?:제\s*\d+\s*)?[가-힣A-Za-z]+)\s*\(([A-Z]?\d+[a-z]?)\)/g;
    let m;
    while ((m = signRe.exec(body))) {
      const name = squash(m[1]), num = m[2];
      if (name === '도' || name.length < 2) continue;
      (byNum[num] = byNum[num] || new Set()).add(name);
      (byName[name] = byName[name] || new Set()).add(num);
    }
    const numClash = Object.keys(byNum).filter(n => byNum[n].size > 1).map(n => `번호 ${n}: ${[...byNum[n]].join(', ')}`);
    if (numClash.length) yellow('이름 통일', '같은 번호가 여러 이름으로 쓰였습니다. 같은 부품은 끝까지 같은 이름으로 불러야 합니다.', numClash);
    const nameClash = Object.keys(byName).filter(n => byName[n].size > 1).map(n => `${n}: 번호 ${[...byName[n]].join(', ')}`);
    if (nameClash.length) yellow('이름 통일', '같은 이름에 여러 번호가 붙었습니다. 서로 다른 부품이라면 "제1", "제2"처럼 이름을 나누세요.', nameClash);

    // 4. 도면 번호
    const figs = s => uniq([...String(s).matchAll(/(?:^|[^가-힣])도\s*(\d+)/g)].map(x => Number(x[1])));
    const listed = figs(text(spec, 'drawings')), used = figs(detail);
    if (text(spec, 'drawings') || used.length) {
      const notListed = used.filter(n => !listed.includes(n)).map(n => '도 ' + n);
      if (notListed.length) yellow('도면', '본문에 나오는데 "그림마다 무엇을 그렸나"에 없는 그림이 있습니다.', notListed);
      const notUsed = listed.filter(n => !used.includes(n)).map(n => '도 ' + n);
      if (detail && notUsed.length) yellow('도면', '그림 설명에는 있는데 본문에서 한 번도 가리키지 않은 그림이 있습니다.', notUsed);
    }

    // 5. 청구항
    if (!written.length) {
      if (prov) yellow('청구항', '임시명세서는 청구항 없이 낼 수 있습니다. 다만 출원일부터 1년 2개월 안에 청구항을 적어 넣어야 합니다.');
      else red('청구항', '청구항이 없습니다. 권리는 청구항에 적힌 대로만 생깁니다.');
    } else {
      if (claims[0].ref !== 0) red('청구항 1', '첫 청구항은 다른 항을 끌어오지 않는 항(독립항)이어야 합니다.');
      const dep = claims.filter(c => c.text && c.ref > 0).length;
      if (!dep) yellow('청구항', '아래 청구항(종속항)이 하나도 없습니다. 가장 넓은 청구항이 거절되면 물러설 자리가 없습니다. 구체적인 구성을 아래 청구항으로 여러 겹 받쳐 두는 것이 일반적인 권고입니다.');
      const desc = squash(body);

      claims.forEach((c, i) => {
        const where = '청구항 ' + (i + 1);
        if (!c.text) { red(where, '내용이 비어 있습니다. 쓰지 않을 항은 지워 주세요.'); return; }
        if (c.ref > 0 && (c.ref > i || !claims[c.ref - 1] || !claims[c.ref - 1].text)) red(where, '끌어온 청구항이 없거나 자기보다 뒤에 있습니다. 앞에 있는 항만 끌어올 수 있습니다.');
        if (c.ref > 0 && !new RegExp('제\\s*' + c.ref + '\\s*항').test(c.text)) yellow(where, `청구항 ${c.ref}을 끌어온다고 골랐는데 글에 "제${c.ref}항"이 보이지 않습니다. 보통 "제${c.ref}항에 있어서, …"로 시작합니다.`);
        if (c.ref === 0 && /제\s*\d+\s*항/.test(c.text)) yellow(where, '글에 "제○항"이 있는데 독립항으로 골라져 있습니다. 끌어오는 항이 맞는지 확인하세요.');

        const vague = uniq(VAGUE.filter(([re]) => { re.lastIndex = 0; return re.test(c.text); }).map(v => v[1]));
        if (vague.length) yellow(where, '뜻이 흐릿한 말이 있습니다. 청구항에서는 범위가 불명확하다는 거절이유가 될 수 있습니다.', vague);

        if (c.ref === 0) {
          if (UNIT.test(c.text)) yellow(where, '가장 넓은 청구항에 수치가 들어 있습니다. 그 수치를 벗어나면 권리가 미치지 않습니다. 꼭 필요한 한정인지 살펴보고, 아니라면 아래 청구항으로 옮기는 것을 생각해 보세요.');
          if (c.text.length > 500) yellow(where, `${c.text.length}자입니다. 구성이 많을수록 권리 범위가 좁아집니다. 없어도 핵심 효과가 나는 구성이 섞여 있지 않은지 살펴보세요.`);
        }
        if ((c.text.match(/다\.(\s|$)/g) || []).length > 1) yellow(where, '문장이 여러 개로 보입니다. 청구항 하나는 한 문장으로 쓰는 것이 관례입니다.', null, true);

        // "상기 ○○"가 앞에 나온 적이 있는지
        const prior0 = squash(ancestorText(claims, i));
        const missing = [];
        const re = /상기\s*((?:제\s*\d+\s*)?[가-힣A-Za-z0-9]+)/g;
        let mm;
        while ((mm = re.exec(c.text))) {
          const st = stem(squash(mm[1]));
          if (st.length < 2) continue;
          if (!found(prior0 + squash(c.text.slice(0, mm.index)), st)) missing.push('상기 ' + mm[1]);
        }
        if (missing.length) yellow(where, '"상기"는 앞에서 이미 말한 것을 가리킵니다. 앞에 나온 적이 없어 보이는 것이 있습니다.', uniq(missing));

        // 청구항의 낱말이 본문에 있는지
        if (desc.length > 50) {
          const lost = [];
          c.text.split(/[\s,.;:()\[\]·'"“”‘’\/]+/).forEach(tok => {
            if (!tok || /\d/.test(tok)) return;
            const st = stem(tok);
            if (st.length < 2 || STOP.has(st) || STOP.has(tok)) return;
            if (!found(desc, st)) lost.push(st);
          });
          if (lost.length) yellow(where, '청구항에는 있는데 본문에서 찾지 못한 낱말입니다. 청구항의 구성은 본문에 설명되어 있어야 합니다. 낱말 끝이 달라 잘못 짚었을 수도 있으니 직접 견주어 보세요.', uniq(lost).slice(0, 12));
        }
      });
    }

    // 6. 이름, 요약
    if (/(최고|최신|새로운|개량된|획기적|혁신)/.test(text(spec, 'title'))) yellow('발명의 이름', '꾸미는 말이 들어 있습니다. 발명의 이름은 무엇에 관한 것인지만 짧게 적는 것이 관례입니다.', null, true);
    const ab = text(spec, 'abstract');
    if (ab.length > 400) yellow('요약', `${ab.length}자입니다. 요약은 짧게 쓰는 것이 원칙이며 분량 기준이 있습니다.`, null, true);

    // 7. 인공지능을 쓴 경우
    if (opt.ai && !spec.aiChecked) yellow('인공지능 사용', '자가 진단에서 인공지능의 도움을 받았다고 답했습니다. 본문의 수치와 실험 결과를 직접 확인했는지, 생각으로만 적은 예를 구분해 표시했는지 확인한 뒤 아래 칸에 표시하세요.');

    const order = { red: 0, yellow: 1 };
    items.sort((a, b) => order[a.level] - order[b.level]);
    return {
      items,
      red: items.filter(x => x.level === 'red').length,
      yellow: items.filter(x => x.level === 'yellow').length,
      stats: { claims: written.length, independent: written.filter(c => c.ref === 0).length, chars: detail.length },
    };
  }

  // 글 t 의 낱말 가운데 바탕 글 corpus 에 없는 것을 찾는다.
  function lostWords(t, corpus) {
    const desc = squash(corpus);
    const lost = [];
    String(t || '').split(/[\s,.;:()\[\]·'"“”‘’\/]+/).forEach(tok => {
      if (!tok || /\d/.test(tok)) return;
      const st = stem(tok);
      if (st.length < 2 || STOP.has(st) || STOP.has(tok)) return;
      if (!found(desc, st)) lost.push(st);
    });
    return uniq(lost);
  }

  // 명세서에 쓴 글 전부를 하나로 모은다(보정안에 새 내용이 섞였는지 견줄 때 쓴다).
  function corpusOf(spec) {
    return FIELDS.map(f => text(spec, f.id)).join('\n') + '\n' + (spec.claims || []).map(c => c.text || '').join('\n');
  }

  // 쓴 글을 바탕으로 "더 쓸 거리"를 묻는 질문을 만든다. 글을 대신 쓰지 않고 묻기만 한다.
  function questions(spec) {
    const out = [];
    const q = (key, about, ask) => out.push({ key, about, ask });
    const detail = text(spec, 'detail');
    const claims = (spec.claims || []).map(c => String(c.text || '').trim()).filter(Boolean);
    if (!detail) return out;
    const sents = detail.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
    const within = name => sents.filter(s => squash(s).includes(squash(name)));

    // 번호가 붙은 부품마다
    const parts = [];
    const re = /((?:제\s*\d+\s*)?[가-힣A-Za-z]+(?:\s[가-힣A-Za-z]+)?)\s*\(([A-Z]?\d+[a-z]?)\)/g;
    let m;
    while ((m = re.exec(detail))) {
      const name = m[1].trim(), num = m[2];
      if (squash(name) === '도' || name.length < 2 || parts.some(p => p.num === num)) continue;
      parts.push({ name, num });
    }
    parts.slice(0, 12).forEach(p => {
      const label = `${p.name}(${p.num})`;
      const s = within(p.name), joined = s.join(' ');
      if (s.length <= 1) q('more-' + p.num, label, '본문에 한 번만 나옵니다. 모양, 크기, 하는 일을 더 적을 것이 없나요?');
      if (!/(재질|재료|소재|로\s*이루어|로\s*만들|금속|플라스틱|실리콘|고무|수지|합금|나무|유리|섬유|종이)/.test(joined)) q('mat-' + p.num, label, '무엇으로 만드나요? 다른 재료로 바꿔도 된다면 그것도 적었나요?');
      if (!/(결합|연결|이어|고정|끼워|부착|장착|설치|체결|삽입|접착|힌지|나사|붙)/.test(joined)) q('join-' + p.num, label, '다른 부품과 어떻게 이어지나요? 다른 방식으로 이어도 되나요?');
      if (claims.length && !claims.some(c => squash(c).includes(squash(p.name)))) q('claim-' + p.num, label, '본문에는 있는데 어느 청구항에도 없습니다. 권리로 갖고 싶은 구성이라면 아래 청구항에 넣을지 생각해 보세요.');
    });

    // 한 값으로만 적힌 수치
    const seen = new Set();
    sents.forEach(s => {
      const g = new RegExp(UNIT.source, 'g');
      let n;
      while ((n = g.exec(s)) && seen.size < 8) {
        const v = n[0].replace(/\s+/g, '');
        if (seen.has(v)) continue;
        seen.add(v);
        if (!/(내지|~|∼|이상|이하|범위|사이|부터|까지|미만|초과)/.test(s)) q('num-' + v, '수치 ' + v, '한 값으로만 적혀 있습니다. 범위로 적을 수 있나요? 그 범위여야 하는 까닭도 적었나요?');
      }
    });

    // 가장 넓은 청구항의 구성마다
    if (claims[0]) {
      const segs = claims[0].split(';').map(s => s.replace(/^\s*및\s*/, '').trim()).filter(s => s.length > 5 && !/^를?\s*포함/.test(s));
      if (segs.length >= 2) segs.slice(0, 8).forEach((s, i) => q('seg-' + i + '-' + s.length, '청구항 1의 구성',
        `"${s.length > 45 ? s.slice(0, 45) + '…' : s}" 이것이 없어도 핵심 효과가 나나요? 그렇다면 아래 청구항으로 옮기는 것을 생각해 보세요.`));
    }

    if (!/(먼저|다음으로|이후|이어서|단계|순서|그런\s*다음)/.test(detail)) q('order', '작동 순서', '어떻게 쓰는지, 어떤 순서로 움직이는지 차례대로 적었나요?');
    if (!/(다른\s*실시예|변형|대신|수도\s*있)/.test(detail)) q('variant', '변형 예', '모양·재료·순서를 바꿔도 되는 부분이 있나요? 있다면 모두 적어 두세요.');
    return out;
  }

  return { run, lostWords, corpusOf, questions };
})();

if (typeof module !== 'undefined') module.exports = CHECKS;

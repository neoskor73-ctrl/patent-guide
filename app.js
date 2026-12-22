// 화면을 그리고, 입력한 값을 이 기기의 브라우저에 저장하는 파일.

(() => {
  // 여러 건을 따로 저장한다. 첫 건은 BASE 에, 나머지는 BASE:건번호 에 둔다.
  const BASE = 'patent-guide-v1', IDX = 'patent-guide-cases';
  let cases = { current: 'main', list: [{ id: 'main', name: '첫 번째 발명' }] };
  // 다른 탭이 건 목록을 바꿨는지 알아보려고 처음 읽은 값을 기억해 둔다.
  let idxBase = null;
  try { idxBase = localStorage.getItem(IDX); } catch (e) { /* 읽기 실패 */ }
  try {
    const c = JSON.parse(idxBase || 'null');
    if (c && Array.isArray(c.list) && c.list.length && c.list.every(x => x && typeof x.id === 'string')) {
      cases = { current: c.list.some(x => x.id === c.current) ? c.current : c.list[0].id, list: c.list };
    }
  } catch (e) { /* 목록이 깨졌으면 첫 건만 */ }
  const keyOf = id => (id === 'main' ? BASE : BASE + ':' + id);
  function persist(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { document.getElementById('saveProblem').hidden = false; return false; }
  }
  // 건 목록 저장. 다른 탭에서 목록이 바뀌었으면 덮어쓰지 않고 알린다.
  function saveCases(value = cases) {
    let now = null;
    try { now = localStorage.getItem(IDX); } catch (e) { /* 아래에서 실패 처리 */ }
    if (now !== idxBase) {
      const box = document.getElementById('saveProblem');
      box.hidden = false;
      box.firstChild.nodeValue = '다른 탭에서 건 목록이 바뀌었습니다. 이 탭을 새로고침한 뒤 다시 해 주세요.';
      return false;
    }
    if (!persist(IDX, value)) return false;
    idxBase = JSON.stringify(value);
    return true;
  }
  const KEY = keyOf(cases.current);
  const caseName = () => (cases.list.find(x => x.id === cases.current) || {}).name || '';
  // 내려받는 파일 이름에 건 이름을 넣을 때 파일 이름에 못 쓰는 글자는 뺀다.
  const fileSafe = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim().slice(0, 40) || '내건';
  const $ = id => document.getElementById(id);
  const won = n => n.toLocaleString('ko-KR') + '원';

  const fresh = () => ({
    disclosed: '', overseas: false, pubs: [],
    diag: {}, prep: {}, done: {},
    fee: { kind: 'patent', claims: 5, rate: '70', withExam: true, withReg: true, priority: false, electronicCert: false },
    cal: { filingDate: '', provisional: false, examRequested: false, noticeDue: '', rejectionDate: '', grantDate: '', regDate: '', kind: 'patent', appNo: '', regNo: '', claims: 1, indiv: true },
    pro: { quotes: [] },
    sup: { age: '', founder: false, vulnerable: false, smallBiz: false, gotNotice: false },
    spec: { mode: 'full', claims: [], aiChecked: false },
    review: REVIEW.fresh(),
    notes: [], editLog: [], asked: {}, pays: [],
    reply: { received: '', reasons: {}, refs: [], rows: [], amend: '', memo: '' },
  });

  // 저장된 값(또는 불러온 파일)을 기본 틀에 얹는다.
  const merge = saved => {
    const base = fresh();
    const out = { ...base, ...saved };
    ['fee', 'cal', 'sup', 'spec', 'reply', 'pro'].forEach(k => { out[k] = { ...base[k], ...(saved[k] || {}) }; });
    if (!Array.isArray(out.pro.quotes)) out.pro.quotes = [];
    ['refs', 'rows'].forEach(k => { if (!Array.isArray(out.reply[k])) out.reply[k] = []; });
    if (!out.reply.reasons || typeof out.reply.reasons !== 'object') out.reply.reasons = {};
    if (!out.asked || typeof out.asked !== 'object') out.asked = {};
    ['pubs', 'notes', 'editLog', 'pays'].forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
    out.pays = out.pays.filter(MONEY.validRow);
    if (!Array.isArray(out.spec.claims)) out.spec.claims = [];
    if (!REVIEW.valid(out.review)) out.review = REVIEW.fresh();
    ['diag', 'prep', 'done'].forEach(k => { if (!out[k] || typeof out[k] !== 'object') out[k] = {}; });
    return out;
  };

  let state = fresh();
  let baseline = null, retired = false;
  try {
    baseline = localStorage.getItem(KEY);
    const saved = JSON.parse(baseline || 'null');
    if (saved && typeof saved === 'object') state = merge(saved);
    // 처음 여는 건이면 내 정보(나이, 감면 자격)를 미리 넣어 둔다.
    else if (MEUI.hasInfo()) MEUI.applyTo(state, LOGIC.todayStr());
  } catch (e) { /* 저장된 값이 깨졌으면 새로 시작 */ }

  function save() {
    if (retired) return false;
    try {
      if (localStorage.getItem(KEY) !== baseline) {
        $('saveProblem').hidden = false;
        $('saveProblem').firstChild.nodeValue = '다른 탭에서 이 발명이 바뀌었습니다. 이 탭의 내용을 파일로 저장하고 새로고침하세요.';
        return false;
      }
      const data = JSON.stringify(state);
      localStorage.setItem(KEY,data);
      baseline = data;
      return true;
    } catch { $('saveProblem').hidden = false; return false; }
  }
  const get = path => path.split('.').reduce((o, k) => (o == null ? o : o[k]), state);
  const set = (path, v) => {
    const ks = path.split('.');
    let o = state;
    ks.slice(0, -1).forEach(k => { if (o[k] == null) o[k] = {}; o = o[k]; });
    o[ks[ks.length - 1]] = v;
  };
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // ── 처음 한 번만 만드는 부분 ──────────────────────────────

  DATA.reductions.forEach(r => {
    const o = el('option', '', r.label);
    o.value = r.value;
    $('feeRate').appendChild(o);
  });

  DATA.diagnosis.forEach(q => {
    const box = el('div', 'q');
    box.appendChild(el('p', '', q.q));
    const ch = el('div', 'choice');
    [['yes', '예'], ['no', '아니오']].forEach(([v, t]) => {
      const lab = el('label');
      const inp = el('input');
      inp.type = 'radio'; inp.name = 'diag-' + q.id; inp.value = v; inp.dataset.key = 'diag.' + q.id;
      lab.append(inp, ' ' + t);
      ch.appendChild(lab);
    });
    box.appendChild(ch);
    $('diagList').appendChild(box);
  });

  DATA.prep.forEach((s, i) => {
    const row = el('label', 'step');
    const inp = el('input');
    inp.type = 'checkbox'; inp.dataset.key = 'prep.' + s.id;
    const txt = el('div');
    txt.appendChild(el('b', '', `${i + 1}. ${s.t}`));
    txt.appendChild(el('span', '', s.d));
    if (s.link) {
      txt.append(' ');
      const a = el('a', '', '바로 가기');
      a.href = s.link; a.target = '_blank'; a.rel = 'noopener';
      txt.appendChild(a);
    }
    row.append(inp, txt);
    row.dataset.step = s.id;
    $('prepList').appendChild(row);
  });

  DATA.links.forEach(l => {
    const a = el('a', 'link');
    a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
    a.append(el('b', '', l.t), el('span', '', l.d));
    $('linkList').appendChild(a);
  });

  $('footNote').textContent = `금액·기한 자료를 마지막으로 확인한 날: ${DATA.checkedOn}. 제도는 바뀔 수 있으니 실제 출원 전에 공식 안내를 확인하세요. 이 앱은 법률 자문이 아닙니다.`;

  function download(name, content, type) {
    if (/KAKAOTALK/i.test(navigator.userAgent || '')) {
      alert('카카오톡 안에서는 파일이 저장되지 않을 수 있습니다. 화면 맨 위의 "다른 브라우저로 열기"를 눌러 크롬이나 사파리에서 다시 해 주세요.');
    }
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // 아이폰 등은 내려받기를 늦게 시작하므로 넉넉히 기다린 뒤 정리한다.
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // 명세서 쓰기·점검·내보내기·발명 기록 화면 만들기
  const ctx = { state, save, caseName, retire:()=>{retired=true;}, el, $, download, today: LOGIC.todayStr, render: () => render() };
  SPECUI.build(ctx);
  REPLYUI.build(ctx);
  MANAGEUI.build(ctx);
  AIUI.build(ctx);

  // ── 여러 건 관리 ──────────────────────────────────────
  const switchTo = id => {
    const previous = cases.current;
    if (save()) {
      cases.current = id;
      if (saveCases()) { ctx.retire(); location.hash = ''; location.reload(); return true; }
    }
    cases.current = previous;
    $('caseSel').value = previous;
    return false;
  };
  cases.list.forEach(c => {
    const o = el('option', '', c.name || '이름 없는 건');
    o.value = c.id;
    $('caseSel').appendChild(o);
  });
  $('caseSel').value = cases.current;
  $('caseSel').addEventListener('change', () => switchTo($('caseSel').value));
  $('caseAdd').addEventListener('click', () => {
    const name = (prompt('새 건의 이름을 적어 주세요. (예: 접이식 받침대)') || '').trim();
    if (!name) return;
    const id = 'c' + Date.now().toString(36);
    cases.list.push({ id, name });
    if (!switchTo(id)) cases.list.pop();
  });
  function renderCases() {
    const box = $('caseList');
    box.textContent = '';
    cases.list.forEach(c => {
      const row = el('div', 'ref-row');
      row.appendChild(el('b', '', c.id === cases.current ? '지금 연 건' : '다른 건'));
      const inp = el('input'); inp.type = 'text'; inp.value = c.name || ''; inp.setAttribute('aria-label', '건 이름');
      inp.addEventListener('change', () => {
        const before = c.name;
        c.name = inp.value.trim() || '이름 없는 건';
        // 저장하지 못했으면(다른 탭에서 목록이 바뀐 경우) 화면도 원래 이름으로 되돌린다.
        if (!saveCases()) { c.name = before; inp.value = before || ''; return; }
        [...$('caseSel').options].forEach(o => { if (o.value === c.id) o.textContent = c.name; });
        showCrumb();
        render();
      });
      const btn = el('button', 'ghost', c.id === cases.current ? '열려 있음' : '열기');
      btn.disabled = c.id === cases.current;
      btn.addEventListener('click', () => switchTo(c.id));
      row.append(inp, btn);
      box.appendChild(row);
    });
  }
  Object.assign(ctx, { BASE, IDX, cases, keyOf, merge, switchTo, deadlinesOf, ddayText, fileSafe });
  MEUI.build(ctx);
  NEWSUI.build(ctx);
  MONEYUI.build(ctx);

  $('caseDel').addEventListener('click', () => {
    if (cases.list.length < 2) { alert('건이 하나뿐일 때는 지울 수 없습니다. 내용만 비우려면 아래 "지금 연 건의 기록 모두 지우기"를 쓰세요.'); return; }
    if (!confirm(`"${caseName()}" 건을 지웁니다. 이 건의 명세서 글, 날짜, 기록이 모두 사라지고 되돌릴 수 없습니다. 지울까요?`)) return;
    const remaining = cases.list.filter(x => x.id !== cases.current);
    if (!saveCases({ list: remaining, current: remaining[0].id })) return;
    ctx.retire();
    try { localStorage.removeItem(KEY); } catch (e) { alert('목록에서 삭제했지만 브라우저에 건의 데이터가 남아 있을 수 있습니다.'); }
    location.hash = '';
    location.reload();
  });

  // 날짜 칸에 다섯 자리 연도처럼 앱이 읽지 못하는 값이 들어가지 않게 범위를 정해 둔다.
  document.querySelectorAll('input[type=date]').forEach(inp => {
    if (!inp.min) inp.min = '1900-01-01';
    if (!inp.max) inp.max = '9999-12-31';
  });

  // 입력 칸과 저장 값을 서로 잇기
  document.querySelectorAll('[data-key]').forEach(inp => {
    const k = inp.dataset.key;
    const v = get(k);
    if (inp.type === 'checkbox') inp.checked = !!v;
    else if (inp.type === 'radio') inp.checked = v === inp.value;
    else inp.value = v == null ? '' : v;
    inp.addEventListener(inp.type === 'number' ? 'input' : 'change', () => {
      if (inp.type === 'checkbox') set(k, inp.checked);
      else if (inp.type === 'radio') { if (inp.checked) set(k, inp.value); }
      else if (inp.type === 'date' && inp.value && !/^\d{4}-\d{2}-\d{2}$/.test(inp.value)) {
        alert('날짜를 다시 확인해 주세요. 연도는 네 자리로 적습니다. (예: 2026-03-05)');
        inp.value = '';
        set(k, '');
      }
      else set(k, inp.value);
      // 같은 값을 다른 화면에서도 넣을 수 있는 칸(예: 통지서 제출기한)은 함께 맞춘다.
      if (inp.type !== 'radio' && inp.type !== 'checkbox') {
        document.querySelectorAll('[data-key]').forEach(o => { if (o !== inp && o.dataset.key === k) o.value = inp.value; });
      }
      save(); render();
    });
  });

  // 탭
  const tabs = [...document.querySelectorAll('#tabs [data-tab]')];
  const groups = [...document.querySelectorAll('#tabs .grp')];
  const closeMenus = () => {
    groups.forEach(g => { g.classList.remove('open'); g.querySelector('.grp-btn').setAttribute('aria-expanded', 'false'); });
    $('tabs').classList.remove('open');
    $('menuBtn').setAttribute('aria-expanded', 'false');
  };
  // 메뉴를 고른 뒤에는 마우스가 그 자리에 있어도 펼침 목록이 화면을 가리지 않게 닫아 둔다.
  $('tabs').addEventListener('mouseleave', () => $('tabs').classList.remove('shut'));
  tabs.forEach(b => b.addEventListener('click', () => { $('tabs').classList.add('shut'); b.blur(); }));
  // 묶음 이름을 누르면 그 묶음만 펼친다(손가락으로 누르는 기기용. 마우스는 올리기만 해도 펼쳐진다).
  groups.forEach(g => g.querySelector('.grp-btn').addEventListener('click', e => {
    e.stopPropagation();
    $('tabs').classList.remove('shut');
    const open = !g.classList.contains('open');
    groups.forEach(o => { o.classList.remove('open'); o.querySelector('.grp-btn').setAttribute('aria-expanded', 'false'); });
    g.classList.toggle('open', open);
    g.querySelector('.grp-btn').setAttribute('aria-expanded', String(open));
  }));
  $('menuBtn').addEventListener('click', e => {
    e.stopPropagation();
    const open = !$('tabs').classList.contains('open');
    $('tabs').classList.toggle('open', open);
    $('menuBtn').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', e => { if (!e.target.closest('#tabs')) closeMenus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });

  function show(name, fromUrl = false) {
    if (!$(name)?.classList.contains('page')) name = 'home';
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === name));
    let trail = '';
    tabs.forEach(b => {
      const on = b.dataset.tab === name;
      b.classList.toggle('on', on);
      if (on && b.closest('.grp')) trail = b.closest('.grp').querySelector('.grp-btn').textContent + ' › ' + b.textContent;
    });
    groups.forEach(g => g.classList.toggle('on', !!g.querySelector('[data-tab].on')));
    // 좁은 화면에서는 맨 위 건 고르는 칸이 숨으므로, 경로 줄에 지금 보고 있는 건 이름을 함께 적는다.
    $('crumb').hidden = !trail;
    $('crumb').dataset.trail = trail;
    showCrumb();
    document.body.classList.toggle('at-home', name === 'home');
    closeMenus();
    if (location.hash.slice(1) !== name) {
      if (fromUrl) history.replaceState(null, '', '#' + name);
      else history.pushState(null, '', '#' + name);
    }
    if (name === 'simulate') PRACTICE.shown();
    if (name === 'review') REVIEW_UI.shown();
    window.scrollTo(0, 0);
    SPECUI.shown();
    REPLYUI.shown();
    MANAGEUI.shown();
  }
  function showCrumb() {
    const trail = $('crumb').dataset.trail || '';
    $('crumb').textContent = trail && cases.list.length > 1 ? `${trail}  ·  지금 연 건: ${caseName()}` : trail;
  }
  // 맨 위 "AI 분석"을 누르면 예전에 보던 자료함이 아니라 분석 화면부터 연다.
  tabs.forEach(b => b.addEventListener('click', () => {
    if (b.dataset.tab === 'review') REVIEW_UI.choose('analysis');
    show(b.dataset.tab);
  }));
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-goto]');
    if (t) {
      if (t.dataset.goto === 'review') REVIEW_UI.choose(t.dataset.reviewTab || 'analysis');
      show(t.dataset.goto);
    }
  });

  window.addEventListener('hashchange', () => show(location.hash.slice(1) || 'home', true));
  PRACTICE.build({ show, today: LOGIC.todayStr });
  GLOBAL_GUIDE.build();
  REVIEW_UI.build(ctx, show);
  PATENT_SEARCH.build({ show });
  $('saveRescue').addEventListener('click', () => $('backupBtn').click());

  // 공개 기록
  $('pubAdd').addEventListener('click', () => { state.pubs.push({ date: '', where: '' }); save(); renderPubs(); render(); });
  function renderPubs() {
    const box = $('pubList');
    box.textContent = '';
    if (!state.pubs.length) state.pubs.push({ date: '', where: '' });
    state.pubs.forEach((p, i) => {
      const row = el('div', 'pub');
      const d = el('input'); d.type = 'date'; d.value = p.date; d.setAttribute('aria-label', '알린 날');
      const w = el('input'); w.type = 'text'; w.value = p.where; w.placeholder = '어디에 (예: 블로그, 전시회)'; w.setAttribute('aria-label', '알린 곳');
      const x = el('button', 'ghost', '지우기');
      x.setAttribute('aria-label', `알린 기록 ${i + 1} 지우기`);
      d.addEventListener('change', () => { p.date = d.value; save(); render(); });
      w.addEventListener('change', () => { p.where = w.value; save(); });
      x.addEventListener('click', () => { state.pubs.splice(i, 1); save(); renderPubs(); render(); });
      row.append(d, w, x);
      box.appendChild(row);
    });
  }

  $('icsBtn').addEventListener('click', () => {
    // 이미 지난 날짜는 달력 알림으로 넣지 않는다.
    const list = deadlinesOf(state, true).filter(d => !state.done[d.id] && d.left >= 0);
    if (!list.length) { alert('달력에 넣을 앞으로의 기한이 없습니다. 날짜를 넣었는지 확인해 주세요.'); return; }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    download(`특허-기한-${fileSafe(caseName())}-${LOGIC.todayStr()}.ics`, LOGIC.buildIcs(list, stamp, cases.current), 'text/calendar;charset=utf-8');
  });

  $('backupBtn').addEventListener('click', () => {
    save();
    download(`특허-내기록-${fileSafe(caseName())}-${LOGIC.todayStr()}.json`, JSON.stringify({ app: BASE, name: caseName(), savedOn: LOGIC.todayStr(), data: state }, null, 1), 'application/json');
  });
  $('restoreBtn').addEventListener('click', () => $('restoreFile').click());
  $('restoreFile').addEventListener('change', () => {
    const file = $('restoreFile').files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        if (obj && obj.app === BASE && obj.kind === 'all') { MEUI.restoreAll(obj); return; }
        if (!obj || obj.app !== BASE || !MEUI.validCase(obj.data)) throw new Error('형식');
        if (!confirm(`${obj.savedOn || ''}에 저장한 기록${obj.name ? `("${obj.name}")` : ''}을 불러옵니다. 지금 연 건("${caseName()}")의 기록은 덮어씁니다. 다른 건으로 따로 두려면 먼저 새 건을 만든 뒤 불러오세요. 계속할까요?`)) return;
        try { localStorage.setItem(KEY, JSON.stringify(merge(obj.data))); }
        catch (e) { alert('브라우저 저장 공간이 부족해 불러오지 못했습니다. AI 분석의 자료함에서 큰 자료를 지우거나 다른 건을 정리한 뒤 다시 해 주세요.'); return; }
        ctx.retire();
        location.reload();
      } catch (e) {
        alert('이 앱에서 저장한 기록 파일이 아니거나 파일이 깨졌습니다.');
      }
    };
    reader.readAsText(file);
    $('restoreFile').value = '';
  });

  $('resetBtn').addEventListener('click', () => {
    if (!confirm(`지금 연 건("${caseName()}")의 명세서 글, 답, 날짜를 모두 지웁니다. 되돌릴 수 없습니다. 지울까요?`)) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
    ctx.retire();
    location.hash = '';
    location.reload();
  });

  // ── 값이 바뀔 때마다 다시 그리는 부분 ─────────────────────

  function firstDisclosure(st = state) {
    if (st.disclosed !== 'yes') return '';
    const ds = st.pubs.map(p => p.date).filter(Boolean).sort();
    return ds[0] || '';
  }

  // 한 건의 기한 목록. allAnnual 이면 앞으로 낼 연차료를 모두 넣는다.
  function deadlinesOf(st, allAnnual) {
    return LOGIC.buildDeadlines({ ...st.cal, discloseDate: firstDisclosure(st), overseas: st.overseas, done: st.done, allAnnual }, LOGIC.todayStr());
  }
  const deadlines = () => deadlinesOf(state);

  // 지금 연 건 말고 다른 건들의 가장 가까운 기한.
  function renderOthers() {
    const box = $('homeOthers');
    box.textContent = '';
    const others = cases.list.filter(c => c.id !== cases.current);
    box.hidden = !others.length;
    if (!others.length) return;
    box.appendChild(el('h2', '', '다른 건의 가까운 기한'));
    others.forEach(c => {
      // 깨진 건 하나 때문에 화면 전체가 멈추지 않도록 읽기와 기한 계산을 함께 감싼다.
      let st = null, open = [];
      try {
        const raw = JSON.parse(localStorage.getItem(keyOf(c.id)) || 'null');
        if (raw && typeof raw === 'object' && MEUI.validCase(raw)) st = merge(raw);
        if (st) open = deadlinesOf(st).filter(d => !d.info && !st.done[d.id]);
      } catch (e) { st = null; open = []; }
      const late = open.filter(d => d.left < 0).length;
      const next = open.find(d => d.left >= 0);
      const row = el('div', 'copy-row');
      const left = el('div');
      left.appendChild(el('b', '', c.name || '이름 없는 건'));
      const line = el('p', 'small', next ? `${next.title}: ${next.date} (${ddayText(next.left)})` : '넣은 날짜가 없거나 남은 기한이 없습니다.');
      left.appendChild(line);
      if (late) left.appendChild(el('p', 'miss small', `지난 기한 ${late}건`));
      const btn = el('button', 'ghost', '열기');
      btn.addEventListener('click', () => switchTo(c.id));
      row.append(left, btn);
      box.appendChild(row);
    });
  }

  function ddayText(left) {
    if (left === 0) return '오늘';
    return left > 0 ? `${left}일 남음` : `${-left}일 지남`;
  }

  function renderDisclose() {
    $('discloseNo').hidden = state.disclosed !== 'no';
    $('discloseYes').hidden = state.disclosed !== 'yes';
    $('overseasWarn').hidden = !state.overseas;
    const box = $('discloseResult');
    box.textContent = '';
    const first = firstDisclosure();
    if (state.disclosed !== 'yes' || !first) return;
    const today = LOGIC.todayStr();
    if (first > today) { box.appendChild(el('div', 'note warn', '알린 날이 오늘보다 뒤입니다. 날짜를 확인해 주세요.')); return; }
    const limit = LOGIC.periodEnd(first, 12);
    const left = LOGIC.daysBetween(today, limit);
    const filed = state.cal.filingDate;
    let n;
    if (filed && filed < first) {
      n = el('div', 'note ok', `출원일(${filed})이 공개한 날(${first})보다 앞섭니다. 출원한 뒤에 알린 것이라 공지예외를 주장할 필요가 없습니다. 날짜가 맞는지만 확인하세요.`);
    } else if (filed) {
      n = filed <= limit
        ? el('div', 'note ok', `출원일(${filed})이 마감(${limit}) 안에 있습니다. 출원서에 공지예외를 주장했는지, 증명 서류를 출원일부터 30일 안에 냈는지 확인하세요.`)
        : el('div', 'note danger', `출원일(${filed})이 마감(${limit})을 넘었습니다. 전문가와 바로 상담하세요.`);
    } else if (left < 0) {
      n = el('div', 'note danger', `가장 이른 공개(${first})부터 12개월이 지났습니다(마감 ${limit}). 공지예외로 구제받기 어려울 수 있으니 전문가와 상담하세요.`);
    } else {
      n = el('div', left <= 60 ? 'note danger' : 'note warn');
      n.append('가장 이른 공개: ' + first + '. ', el('b', '', `${limit}까지 출원해야 합니다 (${ddayText(left)}).`),
        ' 출원서에 "공지예외 주장"을 적고, 공개 사실을 증명하는 서류를 출원일부터 30일 안에 내야 합니다.');
    }
    box.appendChild(n);
  }

  function renderDiag() {
    const box = $('diagResult');
    box.textContent = '';
    const answered = DATA.diagnosis.filter(q => state.diag[q.id]);
    const flags = DATA.diagnosis.filter(q => state.diag[q.id] === q.flagOn);
    box.appendChild(el('h2', '', `살펴볼 점 ${flags.length}가지`));
    if (!answered.length) { box.appendChild(el('p', 'empty', '질문에 답하면 여기에 나타납니다.')); return; }
    if (!flags.length) box.appendChild(el('p', '', '지금까지의 답에서는 따로 챙길 점이 나오지 않았습니다. 등록 가능성을 뜻하는 것은 아닙니다.'));
    flags.forEach(q => {
      const f = el('div', 'flag');
      f.append(el('b', '', q.q), el('span', '', q.note));
      box.appendChild(f);
    });
    if (answered.length < DATA.diagnosis.length) box.appendChild(el('p', 'small', `아직 답하지 않은 질문이 ${DATA.diagnosis.length - answered.length}개 있습니다.`));
  }

  function renderFee() {
    // 내 정보로 받을 수 있는 감면율과 다르면 알려 준다.
    const hint = $('feeHint');
    hint.textContent = '';
    const sug = MEUI.hasInfo() ? LOGIC.suggestRate(MEUI.profile(), LOGIC.todayStr()) : null;
    if (sug != null && String(sug) !== String(state.fee.rate)) {
      const n = el('div', 'note warn');
      n.append(`내 정보로는 ${sug === 100 ? '면제' : sug === 0 ? '감면 없음' : sug + '% 감면'} 대상인데, 지금은 다른 감면율로 계산하고 있습니다. `);
      const b = el('button', 'ghost', '내 정보대로 맞추기');
      b.addEventListener('click', () => { state.fee.rate = String(sug); $('feeRate').value = String(sug); save(); render(); });
      n.appendChild(b);
      hint.appendChild(n);
    }
    // 청구항 수가 잘못돼 아래에서 일찍 끝나도 안내 문구는 보이도록 먼저 채운다.
    $('feeLimit').textContent = DATA.reductionLimit.find(x => LOGIC.todayStr() <= x.until).text;
    $('feeNote').textContent = `${DATA.fees.source} 기준. 적용 시작일 ${DATA.fees.appliesFrom}, 마지막 확인일 ${DATA.checkedOn}. 금액은 바뀔 수 있습니다.`;
    const canDiscount = state.fee.withReg && LOGIC.todayStr() <= DATA.fees.electronicCertUntil;
    $('feeCertOption').hidden = !canDiscount;
    if (!Number.isInteger(+state.fee.claims) || +state.fee.claims < 1 || +state.fee.claims > 100) {
      $('feeResult').textContent = '청구항은 1개부터 100개까지 정수로 입력하세요.';
      return;
    }
    const r = LOGIC.calcFee(DATA.fees, { ...state.fee, electronicCert: canDiscount && state.fee.electronicCert });
    const box = $('feeResult');
    box.textContent = '';
    const t = el('table', 'fee-table');
    const head = el('tr');
    head.append(el('th', '', '항목'), el('th', '', '감면 전'), el('th', '', '낼 돈'));
    t.appendChild(head);
    r.rows.forEach(row => {
      const tr = el('tr');
      tr.append(el('td', '', row.label), el('td', row.full !== row.pay ? 'strike' : '', won(row.full)), el('td', '', won(row.pay)));
      t.appendChild(tr);
    });
    const sum = el('tr', 'sum');
    sum.append(el('td', '', '합계'), el('td', r.full !== r.pay ? 'strike' : '', won(r.full)), el('td', '', won(r.pay)));
    t.appendChild(sum);
    box.appendChild(t);
    if (r.certDiscount) box.appendChild(el('p', 'small', `전자등록증 차감액 ${won(r.certDiscount)}을 등록료에 반영했습니다.`));
    if (r.perClaim > 0) box.appendChild(el('p', 'small', `청구항을 1개 추가하면 현재 합계에서 ${won(r.perClaim)}이 더 듭니다.`));
    if (String(state.fee.rate) === '100') box.appendChild(el('p', 'small', '면제는 심사청구 30항까지 적용합니다. 0원이어도 필요한 납부서를 제출하세요.'));
    if (!state.fee.withExam) box.appendChild(el('div', 'note warn', '심사청구를 함께 하지 않으면 출원일부터 3년 안에 따로 해야 하고, 그때 심사청구료를 냅니다.'));
  }

  function renderPrep() {
    const total = DATA.prep.length;
    const done = DATA.prep.filter(s => state.prep[s.id]).length;
    const box = $('prepProgress');
    box.textContent = '';
    const bar = el('div', 'bar');
    const fill = el('i');
    fill.style.width = (done / total * 100) + '%';
    bar.appendChild(fill);
    box.append(bar, el('p', 'small', `${total}개 가운데 ${done}개 끝냄`));
    document.querySelectorAll('#prepList .step').forEach(row => row.classList.toggle('done', !!state.prep[row.dataset.step]));
  }

  function deadlineRow(d) {
    const done = !!state.done[d.id];
    let cls = 'dl';
    if (done) cls += ' done';
    else if (d.info) cls += ' info';
    else if (d.left < 0) cls += ' past';
    else if (d.left <= 30) cls += ' soon';
    else if (d.left <= 90) cls += ' near';
    const row = el('div', cls);
    const when = el('div', 'when');
    when.append(el('span', 'dday', done ? '끝냄' : ddayText(d.left)), el('span', 'date', d.date));
    const body = el('div');
    const h = el('h3', '', d.title);
    if (d.verify) h.appendChild(el('span', 'chip', '직접 확인 필요'));
    body.append(h, el('p', '', d.what));
    if (d.miss) body.appendChild(el('p', 'miss', '놓치면: ' + d.miss));
    if (!d.info) {
      const lab = el('label', 'check');
      const cb = el('input');
      cb.type = 'checkbox'; cb.checked = done;
      cb.addEventListener('change', () => { state.done[d.id] = cb.checked; save(); render(); });
      lab.append(cb, '끝냈음');
      body.appendChild(lab);
    }
    row.append(when, body);
    return row;
  }

  function renderCal(list) {
    $('calDisclose').value = firstDisclosure();
    const box = $('calList');
    box.textContent = '';
    if (!list.length) { box.appendChild(el('p', 'empty', '날짜를 넣으면 기한이 여기에 나타납니다.')); return; }
    list.forEach(d => box.appendChild(deadlineRow(d)));
  }

  function renderHome(list) {
    const box = $('homeNext');
    box.textContent = '';
    box.appendChild(el('h2', '', '가장 가까운 기한'));
    const next = list.find(d => !d.info && !state.done[d.id] && d.left >= 0);
    const late = list.filter(d => !d.info && !state.done[d.id] && d.left < 0);
    if (late.length) box.appendChild(el('div', 'note danger', `지난 기한이 ${late.length}건 있습니다. 기한 달력에서 확인하고, 이미 했다면 "끝냈음"으로 표시하세요.`));
    late.slice(-2).forEach(d => box.appendChild(deadlineRow(d)));
    if (next) box.appendChild(deadlineRow(next));
    else if (!late.length) box.appendChild(el('p', 'empty', list.length ? '이 건에서 지금 챙길 기한은 없습니다.' : '아직 넣은 날짜가 없습니다. 공개 확인과 기한 달력에 날짜를 넣으면 여기에 나타납니다.'));
    const b = el('button', 'ghost', '기한 달력 열기');
    b.dataset.goto = 'cal';
    box.appendChild(b);
  }

  function renderSupport() {
    const box = $('supList');
    box.textContent = '';
    LOGIC.findSupport(state.sup).forEach(s => {
      const c = el('div', 'card sup');
      const h = el('h3', '', s.title);
      h.appendChild(el('span', s.level === 'match' ? 'chip ok' : 'chip', s.level === 'match' ? '해당' : '확인해 볼 만함'));
      if (s.verify) h.appendChild(el('span', 'chip', '직접 확인 필요'));
      c.append(h, el('p', '', s.body), el('p', 'contact', s.contact));
      box.appendChild(c);
    });
  }

  function render() {
    const list = deadlines();
    renderDisclose();
    renderDiag();
    renderFee();
    renderPrep();
    renderCal(list);
    renderHome(list);
    PROGRESS.render(ctx);
    MONEYUI.render();
    renderSupport();
    SPECUI.render();
    REPLYUI.render();
    MANAGEUI.render();
    AIUI.render();
    MEUI.render();
    NEWSUI.render();
    renderOthers();
    renderCases();
  }

  renderPubs();
  render();
  show(location.hash.slice(1) || 'home', true);
})();

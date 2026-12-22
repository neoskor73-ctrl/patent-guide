// 내 정보, 기록 목록(모든 건 한눈에 보기), 전체 저장·불러오기 화면.
// 내 정보는 건 기록과 따로 두고, 모든 건이 함께 쓴다.

const MEUI = (() => {
  const STORE = 'patent-guide-profile';
  let ctx;

  const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const validDate = value => value === undefined || value === '' || (typeof value === 'string' && LOGIC.addDays(value, 0) === value);
  const validProfile = p => record(p) && validDate(p.birth) && validDate(p.lastBackup)
    && ['name', 'custNo'].every(k => !(k in p) || typeof p[k] === 'string')
    && ['self', 'founder', 'smallBiz', 'vulnerable'].every(k => !(k in p) || typeof p[k] === 'boolean');
  let pendingProfile = null, profileProblem = '';
  function load() {
    if (pendingProfile) return pendingProfile;
    try {
      const p = JSON.parse(localStorage.getItem(STORE) || '{}');
      if (validProfile(p)) return p;
    } catch (e) { /* 아래에서 읽기 오류를 알린다. */ }
    profileProblem = '브라우저에서 내 정보를 읽지 못했습니다. 저장 설정과 백업 파일을 확인하세요.';
    return {};
  }
  function store(v) {
    try {
      localStorage.setItem(STORE, JSON.stringify(v));
      pendingProfile = null;
      profileProblem = '';
      return true;
    } catch (e) {
      pendingProfile = v;
      profileProblem = '내 정보를 저장하지 못했습니다. 창을 닫거나 다른 건으로 이동하기 전에 전체 저장으로 파일을 내려받으세요.';
      return false;
    }
  }
  const profile = () => ({ self: true, ...load() });

  // 내 정보를 한 건의 비용 계산과 지원 찾기에 옮겨 적는다.
  function applyTo(st, today) {
    const p = profile();
    const age = LOGIC.ageOn(p.birth, today);
    if (age != null) st.sup.age = String(age);
    st.sup.founder = !!p.founder; st.sup.vulnerable = !!p.vulnerable; st.sup.smallBiz = !!p.smallBiz;
    const r = LOGIC.suggestRate(p, today);
    if (r != null) st.fee.rate = String(r);
    st.cal.indiv = p.self !== false;
  }
  const hasInfo = () => { const p = load(); return !!(p.birth || p.vulnerable || p.self === false || p.founder || p.smallBiz); };

  // 예전 백업에는 일부 항목이 없을 수 있다. 있는 항목은 화면에서 안전하게 읽을 수 있어야 한다.
  function validCase(st) {
    if (!record(st) || !['fee', 'cal', 'spec', 'prep', 'diag'].some(k => record(st[k]))) return false;
    if ('review' in st && !REVIEW.valid(st.review)) return false;
    if (['fee', 'cal', 'sup', 'spec', 'pro', 'reply', 'done', 'diag', 'asked', 'prep'].some(k => k in st && !record(st[k]))) return false;
    const { fee = {}, cal = {}, spec = {}, pro = {}, reply = {}, aiQs } = st;
    const rows = a => Array.isArray(a) && a.every(record);
    for (const a of [st.pubs, st.notes, st.editLog, st.pays, spec.claims, pro.quotes, reply.refs, reply.rows]) {
      if (a !== undefined && !rows(a)) return false;
    }
    if (aiQs != null && (!record(aiQs) || !rows(aiQs.items) || (aiQs.usd != null && !Number.isFinite(aiQs.usd)))) return false;
    if ('reasons' in reply && !record(reply.reasons)) return false;
    if (['filingDate', 'noticeDue', 'rejectionDate', 'grantDate', 'regDate'].some(k => !validDate(cal[k]))) return false;
    if (!validDate(reply.received) || (st.pubs || []).some(p => !validDate(p.date))) return false;
    if ([fee, cal].some(o => 'kind' in o && !['patent', 'utility'].includes(o.kind))) return false;
    if ('rate' in fee && !['0', '70', '85', '100'].includes(String(fee.rate))) return false;
    if ((spec.claims || []).some(c => 'text' in c && typeof c.text !== 'string')) return false;
    // 화면에서 글자로 다루는 칸에 숫자 등이 들어 있으면 그리다가 멈추므로 받지 않는다.
    const textOk = (o, keys) => keys.every(k => !(k in o) || typeof o[k] === 'string');
    if (!textOk(reply, ['amend', 'memo', 'received']) || !textOk(cal, ['appNo', 'regNo', 'filingDate', 'noticeDue', 'rejectionDate', 'grantDate', 'regDate'])) return false;
    if ((reply.refs || []).some(r => 'name' in r && typeof r.name !== 'string')) return false;
    if (Object.entries(spec).some(([k, v]) => k !== 'claims' && k !== 'aiChecked' && typeof v !== 'string')) return false;
    return true;
  }

  function allCases() {
    const { cases, state, keyOf, merge } = ctx;
    return cases.list.map(c => {
      if (c.id === cases.current) return { ...c, st: state, current: true };
      let st = null;
      try {
        const text = localStorage.getItem(keyOf(c.id));
        const raw = text === null ? {} : JSON.parse(text);
        if (text === null || validCase(raw)) st = merge(raw);
      } catch (e) { /* 목록과 전체 저장에서 읽기 실패를 알린다. */ }
      return { ...c, st, current: false };
    });
  }

  function backupAll() {
    const { BASE, cases, save, download, today } = ctx;
    save();
    const p = load();
    const records = allCases();
    if (records.some(c => !c.st || !validCase(c.st))) {
      const bad = records.filter(c => !c.st || !validCase(c.st)).map(c => '"' + (c.name || '이름 없는 건') + '"').join(', ');
      alert(bad + ' 건에 읽을 수 없는 값(예: 다섯 자리 연도)이 있어 전체 저장을 멈췄습니다. 그 건을 열어 기한 달력과 공개 확인의 날짜를 다시 넣은 뒤 저장해 주세요. 지금 연 건만 저장하려면 이 화면 맨 아래의 "지금 연 건만 저장"을 쓰세요.');
      return;
    }
    const out = { app: BASE, kind: 'all', savedOn: today(), current: cases.current,
      profile: { ...p, lastBackup: undefined },
      cases: records.map(c => ({ id: c.id, name: c.name, data: c.st })) };
    download(`특허-전체기록-${today()}.json`, JSON.stringify(out, null, 1), 'application/json');
    if (!profileProblem || pendingProfile) store({ ...p, lastBackup: today() });
    render();
  }

  // 전체 저장 파일을 불러온다. 지금 있는 모든 건을 파일의 내용으로 바꾼다.
  function restoreAll(obj) {
    const { BASE, IDX, cases, keyOf, merge } = ctx;
    const list = obj && obj.cases;
    const ids = new Set();
    const valid = record(obj) && obj.app === BASE && obj.kind === 'all' && validProfile(obj.profile) && validDate(obj.savedOn)
      && Array.isArray(list) && list.length && list.every(c => {
        if (!record(c) || typeof c.id !== 'string' || !/^[a-z0-9]+$/i.test(c.id) || ids.has(c.id)
            || typeof c.name !== 'string' || !validCase(c.data)) return false;
        ids.add(c.id);
        return true;
      }) && ids.has(obj.current);
    if (!valid) { alert('전체 백업의 기록 형식이나 건 번호를 확인해 주세요. 기존 기록은 변경하지 않았습니다.'); return; }
    if (!confirm(`${obj.savedOn || ''}에 저장한 전체 기록(건 ${list.length}개)을 불러옵니다.\n\n지금 이 기기에 있는 모든 건과 내 정보를 파일의 내용으로 바꿉니다. 되돌릴 수 없습니다.\n\n계속할까요?`)) return;
    // 파일 전체를 먼저 변환한다. 목록 교체가 성공해야 이전 건을 지우며, 실패 시 쓰기를 역순으로 되돌린다.
    const undo = [];
    try {
      const writes = list.map(c => [keyOf(c.id), JSON.stringify(merge(c.data))]);
      writes.push([STORE, JSON.stringify({ ...obj.profile, lastBackup: obj.savedOn || '' })]);
      writes.push([IDX, JSON.stringify({ current: obj.current, list: list.map(c => ({ id: c.id, name: c.name || '이름 없는 건' })) })]);
      for (const c of cases.list) if (!ids.has(c.id)) writes.push([keyOf(c.id), null]);
      for (const [key, value] of writes) {
        const before = localStorage.getItem(key);
        if (value === before) continue;
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
        undo.push([key, before]);
      }
    } catch (e) {
      let restored = true;
      for (const [key, before] of undo.reverse()) {
        try {
          if (before === null) localStorage.removeItem(key);
          else localStorage.setItem(key, before);
        } catch (error) { restored = false; }
      }
      alert(restored
        ? '전체 기록을 불러오지 못했습니다. 기존 기록은 그대로입니다. 브라우저 저장 공간과 권한을 확인하세요.'
        : '브라우저의 저장 오류로 일부 기록을 원래대로 돌리지 못했습니다. 창을 닫지 말고 열려 있는 기록부터 파일로 저장하세요.');
      return;
    }
    ctx.retire();
    location.hash = '';
    location.reload();
  }

  function build(c) {
    ctx = c;
    const { $ } = ctx;
    const p = profile();
    $('meName').value = p.name || ''; $('meCust').value = p.custNo || ''; $('meBirth').value = p.birth || '';
    $('meSelf').checked = p.self !== false; $('meVul').checked = !!p.vulnerable; $('meFounder').checked = !!p.founder; $('meBiz').checked = !!p.smallBiz;
    const keep = () => {
      // 다섯 자리 연도처럼 읽을 수 없는 날짜는 저장하지 않는다(저장하면 내 정보 전체를 못 읽게 된다).
      if (!validDate($('meBirth').value)) { alert('태어난 날을 다시 확인해 주세요. 연도는 네 자리로 적습니다.'); $('meBirth').value = load().birth || ''; return; }
      store({ ...load(), name: $('meName').value.trim(), custNo: $('meCust').value.trim(), birth: $('meBirth').value,
        self: $('meSelf').checked, vulnerable: $('meVul').checked, founder: $('meFounder').checked, smallBiz: $('meBiz').checked });
      ctx.render();
    };
    ['meName', 'meCust', 'meBirth', 'meSelf', 'meVul', 'meFounder', 'meBiz'].forEach(id => $(id).addEventListener('change', keep));
    $('meApply').addEventListener('click', () => {
      if (!hasInfo()) { alert('먼저 태어난 날 등 내 정보를 적어 주세요.'); return; }
      if (pendingProfile && !store(pendingProfile)) { render(); return; }
      applyTo(ctx.state, ctx.today());
      if (ctx.save() !== false) location.reload();
    });
    $('allBackup').addEventListener('click', backupAll);
    $('allRestore').addEventListener('click', () => $('restoreFile').click());
  }

  function render() {
    const { el, $, today, ddayText, deadlinesOf, switchTo } = ctx;
    const p = profile(), now = today();

    // 내 정보 요약
    const sum = $('meSummary');
    sum.textContent = '';
    if (profileProblem) sum.appendChild(el('div', 'note danger', profileProblem));
    const age = LOGIC.ageOn(p.birth, now), rate = LOGIC.suggestRate(p, now);
    if (!hasInfo()) sum.appendChild(el('p', 'small', '태어난 날을 적으면 받을 수 있는 수수료 감면을 알려 드립니다.'));
    else {
      const what = rate == null ? '감면율을 확인하려면 태어난 날을 확인해 주세요' : rate === 100 ? '수수료 면제 대상 (한 해 5건)' : rate === 0 ? '개인 감면 대상이 아님 (발명한 사람 본인이 출원하는 경우가 아님)' : `개인 ${rate}% 감면 대상`;
      sum.appendChild(el('div', 'note ok', (age != null ? `만 ${age}세 · ` : '') + what + '. 4년 차부터의 등록료는 개인이면 50% 감면됩니다.'));
      if (rate != null && String(rate) !== String(ctx.state.fee.rate)) sum.appendChild(el('p', 'small', '지금 연 건의 비용 계산에는 다른 감면율이 들어 있습니다. 아래 단추로 맞출 수 있습니다.'));
    }

    // 기록 목록
    const box = $('meCases');
    box.textContent = '';
    allCases().forEach(c => {
      const row = el('div', 'case-row' + (c.current ? ' cur' : ''));
      const main = el('div');
      const h = el('b', '', c.name || '이름 없는 건');
      if (c.current) h.appendChild(el('span', 'tag', '지금 연 건'));
      main.appendChild(h);
      if (!c.st) main.appendChild(el('p', 'small', '기록에 읽을 수 없는 값(예: 다섯 자리 연도)이 있습니다. 열어서 날짜를 다시 넣어 주세요.'));
      else {
        const cal = c.st.cal;
        const bits = [LOGIC.stageOf(c.st), cal.kind === 'utility' ? '실용신안' : '특허'];
        if (cal.appNo) bits.push('출원번호 ' + cal.appNo);
        if (cal.filingDate) bits.push('출원일 ' + cal.filingDate);
        if (cal.regNo) bits.push('등록번호 ' + cal.regNo);
        main.appendChild(el('p', 'small', bits.join(' · ')));
        const open = deadlinesOf(c.st).filter(d => !d.info && !c.st.done[d.id]);
        const late = open.filter(d => d.left < 0).length, next = open.find(d => d.left >= 0);
        if (next) main.appendChild(el('p', next.left <= 30 ? 'small miss' : 'small', `다음 기한: ${next.title} ${next.date} (${ddayText(next.left)})`));
        if (late) main.appendChild(el('p', 'small miss', `지난 기한 ${late}건`));
      }
      const btn = el('button', 'ghost', c.current ? '열려 있음' : '열기');
      btn.disabled = c.current;
      btn.addEventListener('click', () => switchTo(c.id));
      row.append(main, btn);
      box.appendChild(row);
    });

    // 마지막 전체 저장
    const b = $('backupInfo');
    b.textContent = '';
    const last = load().lastBackup;
    const gap = last ? LOGIC.daysBetween(last, now) : null;
    if (!last) b.appendChild(el('div', 'note warn', '아직 전체 저장을 한 적이 없습니다. 브라우저 기록을 지우면 모든 건이 사라지니, 지금 한 번 저장해 두세요.'));
    else if (gap > 14) b.appendChild(el('div', 'note warn', `마지막 전체 저장: ${last} (${gap}일 전). 그 뒤에 고친 내용이 있다면 다시 저장하세요.`));
    else b.appendChild(el('p', 'small', `마지막 전체 저장: ${last}`));
  }

  return { build, render, profile, applyTo, hasInfo, validCase, restoreAll, allCases };
})();

// 명세서 쓰기, 점검, 내보내기, 발명 기록 화면.
// 쓴 글은 고치지 않고 그대로 저장한다.

const SPECUI = (() => {
  let ctx, timer;
  const areas = [];

  const grow = t => { if (t.scrollHeight > 0) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; } };
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(ctx.save, 500); };
  const stamp = () => {
    const t = new Date(), p = n => String(n).padStart(2, '0');
    return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`;
  };
  function logEdit(label, len) {
    const log = ctx.state.editLog;
    const last = log[log.length - 1];
    const now = stamp();
    if (last && last.f === label && last.t === now) last.n = len;
    else log.push({ t: now, f: label, n: len });
    if (log.length > 300) log.splice(0, log.length - 300);
  }

  // 글 칸 하나. onInput 은 값이 바뀔 때, onDone 은 칸을 벗어날 때.
  function wire(input, getV, setV, label) {
    input.value = getV() || '';
    let editing=false;
    input.addEventListener('blur',()=>{editing=false;});
    input.addEventListener('input', () => {
      if (!editing) { ctx.beforeSpecEdit?.(label+' 직접 수정 전'); editing=true; }
      setV(input.value);
      if (input.tagName === 'TEXTAREA') grow(input);
      saveSoon();
    });
    input.addEventListener('change', () => { setV(input.value); logEdit(label, input.value.length); ctx.save(); ctx.render(); });
    if (input.tagName === 'TEXTAREA') areas.push(input);
  }

  function fieldCard(f) {
    const { el, state } = ctx;
    const card = el('div', 'card field');
    const h = el('h3', '', f.label);
    h.appendChild(el('span', 'tag', `【${f.head}】`));
    if (!f.required) h.appendChild(el('span', 'tag soft', '없으면 비워 둠'));
    card.append(h, el('p', 'small', f.help));
    const input = el(f.single ? 'input' : 'textarea');
    if (f.single) input.type = 'text'; else input.rows = f.rows || 4;
    input.setAttribute('aria-label', f.label);
    const count = el('p', 'count');
    const showCount = () => { count.textContent = input.value.length ? input.value.length + '자' : ''; };
    wire(input, () => state.spec[f.id], v => { state.spec[f.id] = v; showCount(); }, f.label);
    showCount();
    card.append(input, count);
    const d = el('details');
    d.appendChild(el('summary', '', '예시와 더 쓸 거리'));
    d.appendChild(el('p', 'example', '예시: ' + f.example));
    if (f.asks.length) {
      const ul = el('ul');
      f.asks.forEach(a => ul.appendChild(el('li', '', a)));
      d.appendChild(ul);
    }
    card.appendChild(d);
    return card;
  }

  function renderClaims() {
    const { el, state, $ } = ctx;
    const box = $('claimList');
    box.textContent = '';
    const claims = state.spec.claims;
    claims.forEach((c, i) => {
      const row = el('div', 'claim');
      const top = el('div', 'claim-top');
      top.appendChild(el('b', '', '청구항 ' + (i + 1)));
      const sel = el('select');
      sel.setAttribute('aria-label', `청구항 ${i + 1}의 종류`);
      const o0 = el('option', '', '독립항 (다른 항을 끌어오지 않음)'); o0.value = '0'; sel.appendChild(o0);
      for (let j = 0; j < i; j++) { const o = el('option', '', `청구항 ${j + 1}을 끌어옴 (종속항)`); o.value = String(j + 1); sel.appendChild(o); }
      sel.value = String(c.ref > i ? 0 : c.ref || 0);
      sel.disabled = i === 0;
      sel.addEventListener('change', () => { ctx.beforeSpecEdit?.('청구항 인용 변경 전'); c.ref = Number(sel.value); ctx.save(); renderClaims(); ctx.render(); });
      const del = el('button', 'ghost', '지우기');
      del.setAttribute('aria-label', `청구항 ${i + 1} 지우기`);
      del.addEventListener('click', () => {
        if (c.text && !confirm(`청구항 ${i + 1}을 지울까요?`)) return;
        ctx.beforeSpecEdit?.('청구항 삭제 전');
        claims.splice(i, 1);
        claims.forEach(o => { if (o.ref === i + 1) o.ref = c.ref || 0; else if (o.ref > i + 1) o.ref -= 1; });
        if (claims[0]) claims[0].ref = 0;
        logEdit('청구항 지움', 0); ctx.save(); renderClaims(); ctx.render();
      });
      top.append(sel, del);
      const ta = el('textarea'); ta.rows = 4;
      ta.setAttribute('aria-label', `청구항 ${i + 1} 내용`);
      ta.placeholder = c.ref > 0 ? `제${c.ref}항에 있어서, …` : '…를 포함하는 것을 특징으로 하는 ○○.';
      wire(ta, () => c.text, v => { c.text = v; }, '청구항 ' + (i + 1));
      row.append(top, ta);
      if (c.ref === 0 && i >= 0) {
        row.appendChild(el('p', 'small', i === 0
          ? '가장 넓은 청구항입니다. 구성마다 "이것이 없어도 핵심 효과가 나는가?"를 물어보고, 없어도 되는 구성은 아래 청구항으로 옮기세요.'
          : '독립항입니다. 구성마다 "이것이 없어도 핵심 효과가 나는가?"를 물어보세요.'));
      }
      box.appendChild(row);
    });
    requestAnimationFrame(() => box.querySelectorAll('textarea').forEach(grow));
  }

  function copyText(t, btn) {
    const done = () => { const old = btn.textContent; btn.textContent = '복사됨'; setTimeout(() => { btn.textContent = old; }, 1200); };
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { alert('복사하지 못했습니다. 글을 직접 골라 복사해 주세요.'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback);
    else fallback();
  }

  function renderNotes() {
    const { el, state, $ } = ctx;
    const box = $('noteList');
    box.textContent = '';
    const notes = state.notes;
    if (!notes.length) box.appendChild(el('p', 'empty', '아직 기록이 없습니다.'));
    notes.map((n, i) => ({ n, i })).sort((a, b) => (a.n.d < b.n.d ? 1 : a.n.d > b.n.d ? -1 : b.i - a.i)).forEach(({ n, i }) => {
      const row = el('div', 'note-row');
      const hd = el('div', 'claim-top');
      hd.append(el('b', '', n.d), el('span', 'tag', n.kind));
      const del = el('button', 'ghost', '지우기');
      del.setAttribute('aria-label', `${n.d} ${n.kind} 기록 지우기`);
      del.addEventListener('click', () => { if (!confirm('이 기록을 지울까요?')) return; notes.splice(i, 1); ctx.save(); renderNotes(); });
      hd.appendChild(del);
      row.append(hd, el('p', 'pre', n.text));
      box.appendChild(row);
    });
    $('noteAuto').textContent = state.editLog.length ? `명세서를 고친 때가 자동으로 ${state.editLog.length}건 기록되어 있습니다. 내려받는 파일에 함께 들어갑니다.` : '';
  }

  function build(c) {
    ctx = c;
    const { el, state, $ } = ctx;
    if (!state.spec.claims.length) state.spec.claims.push({ text: '', ref: 0 });

    SPEC_FIELDS.forEach(f => $(f.part === 'before' ? 'specBefore' : 'specAfter').appendChild(fieldCard(f)));
    renderClaims();
    $('claimAdd').addEventListener('click', () => {
      ctx.beforeSpecEdit?.('청구항 추가 전');
      state.spec.claims.push({ text: '', ref: state.spec.claims.length ? 1 : 0 });
      ctx.save(); renderClaims(); ctx.render();
    });

    // 파일 이름에 건 이름과 날짜를 붙여 여러 건이어도 헷갈리지 않게 한다. '초안'은 AI 분석 자료함이 내 초안으로 알아보는 표시다.
    const fname = (what, ext) => `${what}-${ctx.fileSafe ? ctx.fileSafe(ctx.caseName()) : '내건'}-${ctx.today()}.${ext}`;
    $('dlDocx').addEventListener('click', () => ctx.download(fname('명세서초안', 'docx'), EXPORT.toDocx(state.spec), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
    $('dlTxt').addEventListener('click', () => ctx.download(fname('명세서초안', 'txt'), '﻿' + EXPORT.toText(state.spec), 'text/plain;charset=utf-8'));

    NOTE_KINDS.forEach(k => $('noteKind').appendChild(el('option', '', k)));
    $('noteDate').value = ctx.today();
    $('noteAdd').addEventListener('click', () => {
      const text = $('noteText').value.trim();
      if (!text) { alert('내용을 적어 주세요.'); return; }
      state.notes.push({ d: $('noteDate').value || ctx.today(), kind: $('noteKind').value, text });
      $('noteText').value = '';
      ctx.save(); renderNotes();
    });
    $('noteDl').addEventListener('click', () => ctx.download(fname('발명기록', 'txt'), '﻿' + EXPORT.notesText(state.notes, state.editLog), 'text/plain;charset=utf-8'));
    renderNotes();
  }

  function renderCheck() {
    const { el, state, $ } = ctx;
    const ai = state.diag['ai-made'] === 'yes';
    $('aiBox').hidden = !ai;
    const r = CHECKS.run(state.spec, { ai });
    const sum = $('checkSummary');
    sum.textContent = '';
    sum.appendChild(el('h2', '', '점검 결과'));
    const lights = el('div', 'lights');
    lights.append(el('span', 'light red', `고쳐야 할 것 ${r.red}`), el('span', 'light yellow', `살펴볼 것 ${r.yellow}`));
    sum.appendChild(lights);
    sum.appendChild(el('p', 'small', `청구항 ${r.stats.claims}개 (독립항 ${r.stats.independent}개) · 구체적인 내용 ${r.stats.chars}자`));
    if (!r.items.length) sum.appendChild(el('div', 'note ok', '이 규칙들에서는 걸린 것이 없습니다. 글자를 기계적으로 견주어 본 결과일 뿐, 등록된다는 뜻은 아닙니다.'));
    const box = $('checkList');
    box.textContent = '';
    r.items.forEach(it => {
      const row = el('div', 'chk ' + it.level);
      const h = el('b', '', it.where);
      if (it.verify) h.appendChild(el('span', 'chip', '직접 확인 필요'));
      row.append(h, el('p', '', it.msg));
      if (it.list && it.list.length) {
        const tags = el('p', 'tags');
        it.list.forEach(x => tags.appendChild(el('span', 'tag', x)));
        row.appendChild(tags);
      }
      box.appendChild(row);
    });
  }

  function renderExport() {
    const { el, state, $ } = ctx;
    const box = $('copyList');
    box.textContent = '';
    const secs = EXPORT.sections(state.spec);
    // 중간에 빈 청구항이 있으면 내보낼 때 뒤 번호가 당겨지므로 미리 알린다.
    const texts = state.spec.claims.map(c => String(c.text || '').trim());
    const gap = texts.findIndex((t, i) => !t && texts.slice(i + 1).some(Boolean));
    if (gap >= 0) box.appendChild(el('div', 'note warn', `청구항 ${gap + 1}이 비어 있어 내보낼 때 그 뒤 청구항 번호가 하나씩 당겨집니다. "제○항에 있어서"의 번호가 어긋나니, "명세서 쓰기"에서 빈 청구항을 채우거나 지운 뒤 내보내세요.`));
    // 청구항을 아직 안 썼으면 목록에서 조용히 빠지지 않도록 '비어 있음' 줄을 보여 준다(파일 내보내기는 그대로).
    if (!secs.some(s => s.head === '청구범위')) {
      const at = secs.findIndex(s => s.head === '요약서');
      secs.splice(at < 0 ? secs.length : at, 0, { head: '청구범위' }, { head: '청구항 1', body: '' });
    }
    secs.forEach(s => {
      if (s.body == null) { box.appendChild(el('p', 'group', `【${s.head}】`)); return; }
      const row = el('div', 'copy-row');
      const left = el('div');
      left.append(el('b', '', `【${s.head}】`), el('span', 'small', s.body ? ` ${s.body.length}자` : ' 비어 있음'));
      const btn = el('button', 'ghost', '복사');
      btn.setAttribute('aria-label', `【${s.head}】 복사`);
      btn.disabled = !s.body;
      btn.addEventListener('click', () => copyText(s.body, btn));
      row.append(left, btn);
      box.appendChild(row);
    });
  }

  // 쓴 글을 바탕으로 더 쓸 거리를 묻는다. 글을 대신 쓰지 않는다.
  function renderAsk() {
    const { el, state, $ } = ctx;
    const box = $('askList');
    box.textContent = '';
    const qs = CHECKS.questions(state.spec);
    const open = qs.filter(x => !state.asked[x.key]).length;
    $('askCount').textContent = qs.length ? `질문 ${qs.length}개 가운데 ${open}개 남음` : '';
    if (!qs.length) { box.appendChild(el('p', 'empty', '"구체적인 내용"을 쓰면, 쓴 글을 바탕으로 더 적을 것이 없는지 묻는 질문이 여기에 나타납니다.')); return; }
    qs.forEach(x => {
      const lab = el('label', 'ask' + (state.asked[x.key] ? ' done' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!state.asked[x.key];
      cb.addEventListener('change', () => { state.asked[x.key] = cb.checked; ctx.save(); renderAsk(); });
      const txt = el('div');
      txt.append(el('b', '', x.about), el('span', '', x.ask));
      lab.append(cb, txt);
      box.appendChild(lab);
    });
  }

  function render() {
    const { state, $ } = ctx;
    renderAsk();
    $('provNote').hidden = state.spec.mode !== 'prov';
    renderCheck();
    renderExport();
  }

  // 화면이 보일 때 글 칸 높이를 맞춘다(숨겨진 동안에는 높이를 잴 수 없다).
  function shown() { areas.forEach(grow); document.querySelectorAll('#claimList textarea').forEach(grow); }

  function refresh() {
    clearTimeout(timer);
    const {state,$}=ctx;
    areas.length=0;
    $('specBefore').replaceChildren();
    $('specAfter').replaceChildren();
    SPEC_FIELDS.forEach(f => $(f.part === 'before' ? 'specBefore' : 'specAfter').appendChild(fieldCard(f)));
    document.querySelectorAll('input[name=specMode]').forEach(o=>o.checked=state.spec.mode===o.value);
    document.querySelector('[data-key="spec.aiChecked"]').checked=!!state.spec.aiChecked;
    renderClaims();
    render();
  }
  return { build, render, shown, refresh };
})();

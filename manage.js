// 등록 뒤 관리(연차료 일정)와 전문가 찾기(견적 견줌표) 화면.
// 특정 전문가를 소개하거나 추천하지 않는다.

const MANAGEUI = (() => {
  let ctx, timer;
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(ctx.save, 500); };
  const grow = t => { if (t.scrollHeight > 0) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; } };
  const won = n => n.toLocaleString('ko-KR') + '원';

  const ASKS = [
    '나라에 내는 수수료(출원료·심사청구료)가 견적에 들어 있나요, 따로인가요?',
    '거절이유 통지에 답하는 비용이 들어 있나요? 따로라면 한 번에 얼마인가요?',
    '등록되면 내는 성공 보수가 있나요? 얼마인가요?',
    '도면을 그리는 비용이 들어 있나요?',
    '청구항 수나 쪽수가 늘면 더 내나요?',
    '부가가치세가 들어 있는 금액인가요?',
    '담당 전문가가 직접 쓰고, 내기 전에 초안을 보여 주나요? 고쳐 달라고 몇 번까지 할 수 있나요?',
    '내 분야의 출원을 해 본 적이 있나요?',
  ];

  const WHEN = [
    '여러 거절이유가 겹쳤을 때',
    '고치면 권리 범위가 크게 줄 것 같을 때',
    '거절결정을 받아 재심사·불복심판·분할출원 가운데 골라야 할 때',
    '기한이 2주 안으로 다가왔을 때',
    '해외에도 출원하려 할 때',
    '사업에서 꼭 지켜야 하는 핵심 기술일 때',
  ];

  function renderQuotes() {
    const { el, state, $ } = ctx;
    const box = $('quoteList');
    box.textContent = '';
    const qs = state.pro.quotes;
    if (!qs.length) box.appendChild(el('p', 'empty', '아직 적은 견적이 없습니다. 두세 곳에서 받아 견주어 보세요.'));
    qs.forEach((q, i) => {
      const card = el('div', 'cmp');
      const top = el('div', 'claim-top');
      const name = el('input'); name.type = 'text'; name.placeholder = '사무소 이름'; name.value = q.name || '';
      name.setAttribute('aria-label', `견적 ${i + 1} 사무소 이름`);
      name.addEventListener('change', () => { q.name = name.value; ctx.save(); renderSum(); });
      const del = el('button', 'ghost', '지우기');
      del.addEventListener('click', () => { if (!confirm('이 견적을 지울까요?')) return; qs.splice(i, 1); ctx.save(); renderQuotes(); renderSum(); });
      top.append(name, del);
      card.appendChild(top);
      const form = el('div', 'form');
      [['draft', '명세서 작성·출원 대행'], ['reply', '거절이유 대응 (한 번)'], ['success', '등록 성공 보수'], ['etc', '그 밖 (도면 등)']].forEach(([k, label]) => {
        const lab = el('label', '', label + ' (원)');
        const inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = '10000'; inp.value = q[k] || '';
        inp.addEventListener('input', () => { q[k] = inp.value; saveSoon(); renderSum(); });
        lab.appendChild(inp);
        form.appendChild(lab);
      });
      card.appendChild(form);
      const lab = el('label', 'cmp-l', '들어 있는 것, 따로 내는 것, 느낀 점');
      const ta = el('textarea'); ta.rows = 2; ta.value = q.memo || '';
      ta.addEventListener('input', () => { q.memo = ta.value; grow(ta); saveSoon(); });
      lab.appendChild(ta);
      card.appendChild(lab);
      box.appendChild(card);
    });
    requestAnimationFrame(() => box.querySelectorAll('textarea').forEach(grow));
  }

  function renderSum() {
    const { el, state, $ } = ctx;
    const box = $('quoteSum');
    box.textContent = '';
    const qs = state.pro.quotes.map((q, i) => ({ name: q.name || `견적 ${i + 1}`, total: LOGIC.quoteTotal(q) })).filter(q => q.total > 0);
    if (!qs.length) return;
    const low = Math.min(...qs.map(q => q.total));
    const t = el('table', 'fee-table');
    const head = el('tr');
    head.append(el('th', '', '사무소'), el('th', '', '예상 총액'));
    t.appendChild(head);
    qs.forEach(q => {
      const tr = el('tr');
      tr.append(el('td', '', q.name), el('td', '', won(q.total) + (qs.length > 1 && q.total === low ? ' (가장 낮음)' : '')));
      t.appendChild(tr);
    });
    box.append(t, el('p', 'small', '거절이유 대응이 한 번 있다고 보고 더한 금액입니다. 나라에 내는 수수료는 "비용 계산기" 화면에서 따로 계산하세요. 값이 싸다고 좋은 것은 아니니 들어 있는 일의 범위를 함께 보세요.'));
  }

  function build(c) {
    ctx = c;
    const { el, state, $ } = ctx;
    WHEN.forEach(x => $('proWhen').appendChild(el('li', '', x)));
    ASKS.forEach(x => $('proAsks').appendChild(el('li', '', x)));
    renderQuotes();
    $('quoteAdd').addEventListener('click', () => { state.pro.quotes.push({ name: '', draft: '', reply: '', success: '', etc: '', memo: '' }); ctx.save(); renderQuotes(); renderSum(); });

    $('kiprisBtn').addEventListener('click', () => {
      const no = (state.cal.appNo || '').trim();
      // 휴대전화는 누른 즉시 열지 않으면 새 창을 막으므로, 창을 먼저 열고 번호를 복사한다.
      window.open('https://www.kipris.or.kr', '_blank', 'noopener');
      if (!no) return;
      const later = '출원한 지 1년 6개월이 지나 공개된 뒤에야 찾을 수 있습니다.';
      const done = () => alert(`출원번호 ${no}를 복사했습니다. 키프리스 검색 칸에 붙여 넣으세요. ${later}`);
      const fail = () => alert(`키프리스 검색 칸에 출원번호 ${no}를 넣으세요. ${later}`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(no).then(done, fail); else fail();
    });
  }

  function renderKeep() {
    const { el, state, $ } = ctx;
    const box = $('keepList');
    box.textContent = '';
    const head = $('keepHead');
    head.textContent = '';
    // 기한 목록과 같은 기준으로 앞뒤가 맞지 않는 날짜는 쓰지 않는다.
    const c = LOGIC.validCalendar(state.cal), today = ctx.today();
    if (!c.regDate) {
      head.appendChild(el('div', 'note warn', '등록료를 내고 등록된 날(설정등록일)을 넣으면 해마다 낼 날짜가 나타납니다.'));
      box.appendChild(el('p', 'empty', '설정등록일을 넣으면 여기에 해마다 낼 날짜와 금액이 나옵니다.'));
      return;
    }
    const kindName = c.kind === 'utility' ? '실용신안권' : '특허권';
    if (c.filingDate) {
      const end = LOGIC.periodEnd(c.filingDate, c.kind === 'utility' ? 120 : 240);
      const left = LOGIC.daysBetween(today, end);
      head.appendChild(el('div', 'note ok', `${kindName}은 ${end}까지 유지할 수 있습니다(${left >= 0 ? Math.floor(left / 365) + '년쯤 남음' : '기간이 끝남'}). 해마다 등록료를 내야 유지됩니다.`));
    } else head.appendChild(el('div', 'note warn', '출원일을 넣어야 권리가 끝나는 날과 마지막 해를 알 수 있습니다.'));

    const sched = LOGIC.annualSchedule(c);
    if (!sched.length) return;
    sched.forEach(a => {
      const paid = !!state.done[a.id];
      const left = LOGIC.daysBetween(today, a.due), lateLeft = LOGIC.daysBetween(today, a.late);
      let cls = 'yr', status;
      if (paid) { cls += ' done'; status = '냈음'; }
      else if (lateLeft < 0) { cls += ' dead'; status = '추가 납부 기간도 지남'; }
      else if (left < 0) { cls += ' soon'; status = `마감 지남 · 추가 납부 ${lateLeft}일 남음`; }
      else if (left <= 90) { cls += ' near'; status = `${left}일 남음`; }
      else status = `${left}일 남음`;
      const row = el('label', cls);
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = paid;
      cb.addEventListener('change', () => { state.done[a.id] = cb.checked; ctx.save(); ctx.render(); });
      const txt = el('div');
      // 낼 돈: 금액표의 한 해 등록료에 개인 감면(4년 차부터 50%)과, 마감을 넘겼으면 웃돈을 반영한다.
      const full = LOGIC.yearlyFee(DATA.fees, c.kind === 'utility' ? 'utility' : 'patent', a.n, c.claims);
      const base = LOGIC.cut10(full * (c.indiv === false ? 1 : 1 - DATA.fees.laterRate / 100));
      const extra = paid ? 0 : LOGIC.lateRate(a.due, today);
      const money = extra ? `${won(LOGIC.cut10(base * (1 + extra / 100)))} (웃돈 ${extra}% 포함)` : won(base);
      txt.append(el('b', '', `${a.n}년 차 · ${money}`), el('span', '', `${a.due}까지 · 추가 납부 ${a.late}까지`));
      row.append(cb, txt, el('span', 'st', status));
      box.appendChild(row);
    });
    // 기한 달력과 같은 기준: 더 나중 해를 냈다고 표시했으면 앞 해는 낸 것으로 본다. 권리 기간이 끝났으면 알리지 않는다.
    const termOver = c.filingDate && today > LOGIC.periodEnd(c.filingDate, c.kind === 'utility' ? 120 : 240);
    const dead = termOver ? [] : sched.filter(a => !state.done[a.id] && a.late < today && !sched.some(b => b.n >= a.n && state.done[b.id]));
    if (dead.length) head.appendChild(el('div', 'note danger', '추가 납부 기간까지 지난 해가 있습니다. 실제로 냈다면 "냈음"으로 표시하세요. 내지 않았다면 권리가 이미 사라졌을 수 있으니 특허고객상담센터(1544-8080)에 바로 확인하세요.'));
  }

  function render() { renderKeep(); renderSum(); }
  function shown() { document.querySelectorAll('#pro textarea').forEach(grow); }

  return { build, render, shown };
})();

// 내 출원 건이 지금 어느 단계인지 한눈에 보여 준다.
// PROGRESS.steps 는 화면 없이 계산만 하므로 node 로 시험할 수 있다.
const PROGRESS = (() => {
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const dday = left => left === 0 ? '오늘' : left > 0 ? `${left}일 남음` : `${-left}일 지남`;

  // 앞뒤가 맞지 않는 날짜(출원일보다 이른 결정일 등)는 쓰지 않는다. logic.js 의 판단과 같게 맞춘다.
  function cleanCal(cal) {
    const c = { ...(cal || {}) };
    // 모양만 맞고 없는 날(2026-02-30 등)도 쓰지 않는다.
    const real = s => isDate(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
    for (const f of ['filingDate', 'noticeDue', 'rejectionDate', 'grantDate', 'regDate']) if (!real(c[f])) c[f] = '';
    for (const f of ['noticeDue', 'rejectionDate', 'grantDate', 'regDate']) if (c[f] && c[f] < c.filingDate) c[f] = '';
    if (c.regDate && c.regDate < c.grantDate) c.regDate = '';
    return c;
  }

  // st: 한 건의 기록, list: 그 건의 기한 목록(LOGIC.buildDeadlines 결과), counts: 문항 수
  // 돌려주는 값: [{ key, title, status: 'done'|'now'|'todo'|'stop'|'wait', text, date, goto, alert }]
  function steps(st, list, counts = {}) {
    st = st || {};
    const c = cleanCal(st.cal);
    const done = st.done || {};
    const dl = id => (list || []).find(d => d.id === id && !done[d.id]);
    const due = d => d ? `${d.date}까지 (${dday(d.left)})` : '';

    const diagAll = counts.diag || 0, prepAll = counts.prep || 0;
    const diagN = Object.values(st.diag || {}).filter(Boolean).length;
    const prepN = Object.values(st.prep || {}).filter(Boolean).length;
    const spec = st.spec || {};
    const claimN = (spec.claims || []).filter(x => String(x.text || '').trim()).length;
    const hasDetail = !!String(spec.detail || '').trim();

    const filed = !!c.filingDate;
    const decided = !!(c.grantDate || c.regDate);
    const paid = !!(c.regDate || (decided && (done.regfee || done['regfee-late'])));
    const out = [];

    // 1. 출원 준비
    {
      const answered = st.disclosed === 'no' || st.disclosed === 'yes';
      const ready = answered && (!diagAll || diagN >= diagAll) && (!prepAll || prepN >= prepAll);
      const bits = [answered ? '공개 확인 함' : '공개 확인 아직'];
      if (diagAll) bits.push(`자가 진단 ${Math.min(diagN, diagAll)}/${diagAll}`);
      if (prepAll) bits.push(`준비 점검표 ${Math.min(prepN, prepAll)}/${prepAll}`);
      const step = { key: 'prep', title: '출원 준비', status: filed || ready ? 'done' : 'todo', text: filed ? '출원 전에 마친 것으로 봅니다' : bits.join(' · '),
        goto: !answered ? 'disclose' : diagAll && diagN < diagAll ? 'diag' : 'prep' };
      const d12 = dl('disclose12');
      if (d12 && !filed) step.alert = `공개 후 12개월 출원 마감 ${due(d12)}`;
      out.push(step);
    }

    // 2. 명세서 쓰기
    {
      const written = hasDetail && claimN > 0;
      let text = '아직 쓴 글이 없습니다';
      if (hasDetail || claimN) text = `${hasDetail ? '발명 설명 있음' : '발명 설명 아직'} · 청구항 ${claimN}개`;
      if (filed && !written) text = '앱 밖에서 쓴 것으로 봅니다';
      out.push({ key: 'write', title: '명세서 쓰기', status: filed || written ? 'done' : 'todo', text, goto: written ? 'check' : 'write' });
    }

    // 3. 출원
    {
      const step = { key: 'file', title: '출원', status: filed ? 'done' : 'todo', goto: filed ? 'cal' : 'submit' };
      if (filed) {
        step.date = c.filingDate;
        step.text = c.provisional ? '임시명세서로 출원함' : '특허로에서 출원함';
        const pay = dl('pay');
        if (pay && pay.left >= 0) step.alert = `출원 수수료 납부 ${due(pay)}`;
        const cl = dl('claims14');
        if (cl) step.alert = `청구범위 적어 넣기 마감 ${due(cl)}`;
      } else step.text = '출원일을 기한 달력에 넣으면 다음 단계로 넘어갑니다';
      out.push(step);
    }

    // 4. 심사청구
    {
      const step = { key: 'exam', title: '심사청구', goto: 'cal' };
      const examined = !!(c.noticeDue || c.rejectionDate || decided);
      if (c.examRequested || examined) { step.status = 'done'; step.text = '심사청구 함'; }
      else if (filed) {
        step.status = 'todo';
        const e = dl('exam3y');
        step.text = e ? `출원일부터 3년 안에 신청 · ${due(e)}` : '출원일부터 3년 안에 따로 신청합니다';
        if (e && e.left <= 90) step.alert = `심사청구 마감 ${due(e)}`;
      } else { step.status = 'todo'; step.text = '출원과 함께 하거나 3년 안에 신청'; }
      out.push(step);
    }

    // 5. 심사 결과
    {
      const step = { key: 'result', title: '심사 결과', goto: 'reply' };
      if (decided) { step.status = 'done'; step.date = c.grantDate; step.text = '등록결정 받음'; step.goto = 'cal'; }
      // 거절결정 뒤 재심사 중 새 통지가 왔으면(통지 기한이 더 나중) 통지 대응 중으로 본다. logic.js 의 rejectedLater 와 같은 판단.
      else if (c.rejectionDate && (!c.noticeDue || c.rejectionDate >= c.noticeDue)) {
        step.status = 'stop'; step.date = c.rejectionDate; step.text = '거절결정 받음';
        const r = dl('reject3');
        step.alert = r ? `재심사 청구·불복심판 등 대응 마감 ${due(r)} · 전문가 상담을 권합니다` : '대응 기한을 바로 확인하고 전문가와 상담하세요';
      } else if (c.noticeDue) {
        step.status = 'todo'; step.text = '거절이유 통지 대응 중';
        const n = dl('notice');
        step.alert = n ? `의견서·보정서 제출 ${due(n)}` : '의견서를 냈다면 결과를 기다립니다';
      } else {
        step.status = 'todo';
        step.text = filed && c.examRequested ? '심사 결과를 기다리는 중 · 통지가 오면 날짜를 넣으세요' : '심사청구 뒤에 결과가 옵니다';
        step.goto = filed ? 'cal' : 'reply';
      }
      out.push(step);
    }

    // 6. 등록료 납부
    {
      const step = { key: 'regfee', title: '등록료 납부', goto: 'cal' };
      if (paid) { step.status = 'done'; step.text = '첫 3년분 냄'; }
      else if (decided) {
        step.status = 'todo';
        // 정상 기한이 지났으면 아직 낼 수 있는 추가 납부 마감을 먼저 보여 준다.
        const normal = dl('regfee'), late = dl('regfee-late');
        const r = normal && normal.left < 0 && late ? late : normal || late;
        step.text = '결정문을 받은 날부터 3개월 안에 첫 3년분';
        if (r) step.alert = `${r.id === 'regfee-late' ? '추가 납부(웃돈) 마감' : '등록료 납부 마감'} ${due(r)}`;
      } else { step.status = 'todo'; step.text = '등록결정을 받으면 3개월 안에 냅니다'; }
      out.push(step);
    }

    // 7. 등록
    {
      const step = { key: 'reg', title: '등록', goto: 'keep' };
      if (c.regDate) {
        step.status = 'done'; step.date = c.regDate; step.text = '설정등록됨 · 4년 차부터 해마다 연차료';
        const next = (list || []).find(d => /^annual-/.test(d.id) && !done[d.id]);
        if (next && next.left < 0 && next.title.includes('추가 납부 기간까지 지남')) {
          step.alert = `${next.title.split(':')[0]} 추가 납부 기간도 지남 · 권리 상태를 바로 확인하세요`;
        } else if (next) step.alert = `${next.title.replace(' 납부 마감', '')} ${due(next)}`;
      } else if (paid) { step.status = 'todo'; step.text = '등록료를 냈다면 등록일을 넣으세요'; }
      else { step.status = 'todo'; step.text = '등록료를 내면 등록원부에 올라갑니다'; }
      out.push(step);
    }

    // 거절결정 뒤 단계는 멈춘 것으로, 그 밖에는 처음 끝나지 않은 단계를 '지금'으로 표시한다.
    const stopAt = out.findIndex(s => s.status === 'stop');
    if (stopAt >= 0) out.slice(stopAt + 1).forEach(s => { s.status = 'wait'; });
    else {
      const now = out.find(s => s.status !== 'done');
      if (now) now.status = 'now';
    }
    return out;
  }

  // 몇 단계 가운데 몇 단계를 끝냈는지.
  function summary(list) {
    const n = list.filter(s => s.status === 'done').length;
    const now = list.find(s => s.status === 'now' || s.status === 'stop');
    return { done: n, total: list.length, now: now ? now.title : '', stopped: !!list.find(s => s.status === 'stop') };
  }

  // ── 화면 ─────────────────────────────────────
  function render(ctx, boxId = 'homeTrack') {
    const box = typeof document !== 'undefined' && document.getElementById(boxId);
    if (!box) return;
    const { el, state } = ctx;
    const list = steps(state, ctx.deadlinesOf(state), { diag: DATA.diagnosis.length, prep: DATA.prep.length });
    const sum = summary(list);
    box.textContent = '';

    const head = el('div', 'track-head');
    const h = el('h2', '', '내 출원 진행 상황');
    const name = ctx.caseName ? ctx.caseName() : '';
    if (name) h.appendChild(el('span', 'track-case', name));
    const sub = el('p', 'small', sum.done === sum.total ? '모든 단계를 마쳤습니다. 해마다 내는 등록료만 챙기세요.'
      : `${sum.total}단계 가운데 ${sum.done}단계 끝냄 · 지금: ${sum.now}`);
    head.append(h, sub);
    const bar = el('div', 'track-bar');
    const fill = el('i');
    fill.style.width = (sum.done / sum.total * 100) + '%';
    bar.appendChild(fill);
    box.append(head, bar);

    const ol = el('ol', 'track');
    list.forEach(s => {
      const li = el('li', 'st-' + s.status);
      const b = el('button');
      b.type = 'button';
      b.dataset.goto = s.goto;
      const mark = el('span', 'track-dot');
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = s.status === 'done' ? '✓' : s.status === 'stop' ? '!' : '';
      const tag = { done: '끝냄', now: '지금 할 일', todo: '앞으로', stop: '멈춤', wait: '대기' }[s.status];
      const top = el('b', '', s.title);
      top.appendChild(el('em', '', tag));
      b.append(mark, top);
      if (s.date) b.appendChild(el('span', 'track-date', s.date));
      b.appendChild(el('small', '', s.text));
      if (s.alert) b.appendChild(el('span', 'track-alert', s.alert));
      b.setAttribute('aria-label', `${s.title}, ${tag}. ${s.text}${s.alert ? '. ' + s.alert : ''}. 눌러서 열기`);
      li.appendChild(b);
      ol.appendChild(li);
    });
    box.appendChild(ol);
    box.appendChild(el('p', 'small track-note', '단계는 이 앱에 넣은 날짜와 표시로만 판단합니다. 실제 진행 상황은 특허로의 출원 진행 조회와 통지서로 확인하세요.'));
  }

  return { steps, summary, render, cleanCal };
})();

if (typeof module !== 'undefined') module.exports = PROGRESS;

// 거절이유 통지서 대응 도우미 화면.
// 대응 논리를 대신 써 주지 않는다. 기한을 알리고, 견줄 틀을 주고, 쓴 글을 기계적으로 견주어 본다.

const REPLYUI = (() => {
  let ctx, timer;
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(ctx.save, 500); };
  const grow = t => { if (t.scrollHeight > 0) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; } };

  function wire(input, getV, setV, rerender) {
    input.value = getV() || '';
    input.addEventListener('input', () => { setV(input.value); if (input.tagName === 'TEXTAREA') grow(input); saveSoon(); });
    input.addEventListener('change', () => { setV(input.value); ctx.save(); if (rerender) ctx.render(); });
  }

  function renderRefs() {
    const { el, state, $ } = ctx;
    const box = $('refList');
    box.textContent = '';
    const refs = state.reply.refs;
    if (!refs.length) refs.push({ name: '' });
    refs.forEach((r, i) => {
      const row = el('div', 'ref-row');
      row.appendChild(el('b', '', '문헌 ' + (i + 1)));
      const inp = el('input'); inp.type = 'text'; inp.placeholder = '통지서에 적힌 문헌 번호나 이름';
      inp.setAttribute('aria-label', `문헌 ${i + 1}`);
      wire(inp, () => r.name, v => { r.name = v; }, true);
      const del = el('button', 'ghost', '지우기');
      del.addEventListener('click', () => { refs.splice(i, 1); ctx.save(); renderRefs(); ctx.render(); });
      row.append(inp, del);
      box.appendChild(row);
    });
  }

  function renderRows() {
    const { el, state, $ } = ctx;
    const box = $('cmpList');
    box.textContent = '';
    const rows = state.reply.rows;
    if (!rows.length) box.appendChild(el('p', 'empty', '아직 견줄 구성이 없습니다. 아래 단추로 청구항 1의 구성을 불러오거나 직접 추가하세요.'));
    rows.forEach((r, i) => {
      const card = el('div', 'cmp');
      const top = el('div', 'claim-top');
      top.appendChild(el('b', '', '구성 ' + (i + 1)));
      const del = el('button', 'ghost', '지우기');
      del.addEventListener('click', () => {
        if ((r.cited || r.diff) && !confirm(`구성 ${i + 1}을 지울까요?`)) return;
        rows.splice(i, 1); ctx.save(); renderRows();
      });
      top.appendChild(del);
      card.appendChild(top);
      [['element', '내 청구항의 구성', 2], ['cited', '심사관이 문헌에 있다고 한 곳 (통지서에 적힌 대로)', 2], ['diff', '내가 보기에 다른 점', 3]].forEach(([k, label, n]) => {
        const lab = el('label', 'cmp-l', label);
        const ta = el('textarea'); ta.rows = n;
        wire(ta, () => r[k], v => { r[k] = v; });
        lab.appendChild(ta);
        card.appendChild(lab);
      });
      box.appendChild(card);
    });
    requestAnimationFrame(() => box.querySelectorAll('textarea').forEach(grow));
  }

  function build(c) {
    ctx = c;
    const { el, state, $ } = ctx;

    REASONS.forEach(r => {
      const lab = el('label', 'check');
      const cb = el('input'); cb.type = 'checkbox'; cb.dataset.key = 'reply.reasons.' + r.id;
      const txt = el('span');
      txt.append(r.name);
      if (r.law) txt.appendChild(el('span', 'hint', r.law));
      lab.append(cb, txt);
      $('reasonPick').appendChild(lab);
    });

    renderRefs();
    $('refAdd').addEventListener('click', () => { state.reply.refs.push({ name: '' }); ctx.save(); renderRefs(); });

    renderRows();
    $('cmpAdd').addEventListener('click', () => { state.reply.rows.push({ element: '', cited: '', diff: '' }); ctx.save(); renderRows(); });
    $('cmpLoad').addEventListener('click', () => {
      const first = (state.spec.claims[0] && state.spec.claims[0].text || '').trim();
      if (!first) { alert('"명세서 쓰기"에 청구항 1이 없습니다. 출원한 청구항 1을 먼저 적어 주세요.'); return; }
      const segs = first.split(';').map(s => s.replace(/^\s*및\s*/, '').trim()).filter(s => s.length > 1);
      if (state.reply.rows.length && !confirm('지금 있는 구성 뒤에 청구항 1의 구성을 덧붙입니다. 계속할까요?')) return;
      (segs.length ? segs : [first]).forEach(s => state.reply.rows.push({ element: s, cited: '', diff: '' }));
      ctx.save(); renderRows();
    });

    wire($('amendText'), () => state.reply.amend, v => { state.reply.amend = v; }, true);
    wire($('replyMemo'), () => state.reply.memo, v => { state.reply.memo = v; });

    $('replyDl').addEventListener('click', () => ctx.download('통지서-대응-정리.txt', '﻿' + toText(), 'text/plain;charset=utf-8'));
  }

  function picked() { return REASONS.filter(r => ctx.state.reply.reasons[r.id]); }

  // 전문가 상담을 권하는 경우를 기계적으로 고른다.
  function flags(left) {
    const st = ctx.state, out = [], p = picked();
    if (left != null && left >= 0 && left <= 14) out.push('제출기한이 2주 안으로 다가왔습니다.');
    if (p.length >= 3) out.push('거절이유가 세 가지 이상 겹쳤습니다.');
    p.filter(r => r.pro).forEach(r => out.push(`"${r.name}"는 혼자 풀기 어려운 거절이유입니다.`));
    if (st.reply.reasons.inventive && st.reply.refs.filter(r => (r.name || '').trim()).length >= 2) out.push('문헌 여러 개를 합친 진보성 거절이유입니다. 견주어 볼 것이 많습니다.');
    if (st.cal.rejectionDate) out.push('거절결정을 받았습니다. 재심사·불복심판·분할출원 가운데 무엇을 고를지는 전문가와 상의하는 것이 안전합니다.');
    return out;
  }

  function toText() {
    const st = ctx.state, r = st.reply, L = [];
    L.push('거절이유 통지서 대응 정리', '');
    L.push('통지서 받은 날: ' + (r.received || '-'), '제출기한(통지서에 적힌 날): ' + (st.cal.noticeDue || '-'), '');
    L.push('[거절이유]');
    picked().forEach(x => L.push('- ' + x.name + (x.law ? ' / ' + x.law : '')));
    L.push('', '[심사관이 든 문헌]');
    r.refs.filter(x => (x.name || '').trim()).forEach((x, i) => L.push(`문헌 ${i + 1}: ${x.name}`));
    L.push('', '[견줌표]');
    r.rows.forEach((x, i) => L.push(`구성 ${i + 1}: ${x.element || ''}`, `  심사관이 든 곳: ${x.cited || ''}`, `  다른 점: ${x.diff || ''}`, ''));
    L.push('[고친 청구항 초안]', r.amend || '', '', '[메모]', r.memo || '');
    return L.join('\r\n') + '\r\n';
  }

  function render() {
    const { el, state, $ } = ctx;
    const due = state.cal.noticeDue;
    const today = ctx.today();
    const left = due ? LOGIC.daysBetween(today, due) : null;

    const d = $('replyDue');
    d.textContent = '';
    if (!due) d.appendChild(el('div', 'note warn', '통지서에 적힌 제출기한을 먼저 넣어 주세요. 기한을 넘기면 거절결정을 받습니다.'));
    else {
      const txt = left === 0 ? '오늘이 마감입니다' : left > 0 ? `${left}일 남았습니다` : `${-left}일 지났습니다`;
      const n = el('div', left <= 14 ? 'note danger' : left <= 30 ? 'note warn' : 'note ok');
      n.append(el('b', '', `의견서·보정서 마감 ${due}: ${txt}.`));
      const rv = LOGIC.addMonths(due, -1), rl = LOGIC.daysBetween(today, rv);
      n.append(rl >= 0 ? ` 심사관 면담(보정안 리뷰)은 ${rv}까지 신청할 수 있습니다(${rl}일 남음).` : ` 심사관 면담(보정안 리뷰) 신청 마감(${rv})은 지났습니다.`);
      if (left < 0) n.append(' 기한이 지났다면 바로 특허고객상담센터(1544-8080)나 전문가에게 물어보세요.');
      d.appendChild(n);
    }

    const info = $('reasonInfo');
    info.textContent = '';
    picked().forEach(r => {
      const c = el('div', 'card');
      const h = el('h3', '', r.name);
      if (r.law) h.appendChild(el('span', 'tag', r.law));
      if (r.pro) h.appendChild(el('span', 'chip', '전문가 상담 권장'));
      c.append(h, el('p', '', r.easy));
      const ul = el('ul');
      r.look.forEach(x => ul.appendChild(el('li', '', x)));
      c.append(el('p', 'small', '보통 이렇게 살펴봅니다'), ul);
      info.appendChild(c);
    });

    const f = flags(left), fb = $('replyFlags');
    fb.textContent = '';
    fb.hidden = !f.length;
    if (f.length) {
      fb.appendChild(el('h3', '', '전문가 상담을 권하는 경우에 해당합니다'));
      const ul = el('ul');
      f.forEach(x => ul.appendChild(el('li', '', x)));
      fb.append(ul, el('p', 'small', '소기업·장애인·기초생활 수급자 등은 공익변리사 특허상담센터(02-6006-4300)의 무료 지원 대상일 수 있습니다. 상담할 때 아래 "정리 파일"을 가져가면 도움이 됩니다.'));
    }

    const ab = $('amendResult');
    ab.textContent = '';
    const amend = (state.reply.amend || '').trim();
    if (amend) {
      const lost = CHECKS.lostWords(amend, CHECKS.corpusOf(state.spec));
      if (CHECKS.corpusOf(state.spec).trim().length < 50) ab.appendChild(el('div', 'note warn', '"명세서 쓰기"에 출원한 명세서가 들어 있어야 견주어 볼 수 있습니다.'));
      else if (!lost.length) ab.appendChild(el('div', 'note ok', '고친 청구항의 낱말이 모두 처음 명세서에 있습니다. 글자를 견준 결과일 뿐이니, 뜻까지 같은지는 직접 확인하세요.'));
      else {
        const n = el('div', 'note danger');
        n.append(el('b', '', '처음 명세서에서 찾지 못한 낱말이 있습니다. '), '처음 명세서에 없는 내용을 넣으면 그것만으로 거절이유가 됩니다. 낱말 끝이 달라 잘못 짚었을 수도 있으니 직접 견주어 보세요.');
        const tags = el('p', 'tags');
        lost.slice(0, 20).forEach(x => tags.appendChild(el('span', 'tag', x)));
        n.appendChild(tags);
        ab.appendChild(n);
      }
    }
  }

  function shown() { document.querySelectorAll('#reply textarea').forEach(grow); }

  return { build, render, shown };
})();

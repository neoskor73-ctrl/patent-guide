// 낸 돈 기록: 출원 건마다 실제로 낸 수수료·비용을 적고 합계를 본다.
// MONEY 는 계산만 하므로 node 로 시험할 수 있고, MONEYUI 는 화면을 그린다.
const MONEY = (() => {
  const KINDS = [
    { id: 'filing', label: '출원료', fee: '전자 출원료' },
    { id: 'exam', label: '심사청구료', fee: '심사청구료' },
    { id: 'priority', label: '우선심사 신청료', fee: '우선심사' },
    { id: 'reg', label: '설정등록료 (첫 3년분)', fee: '설정등록료' },
    { id: 'annual', label: '연차료 (4년 차부터 해마다)' },
    { id: 'late', label: '가산료·추가 납부 웃돈' },
    { id: 'extend', label: '기간연장 신청료' },
    { id: 'amend', label: '보정료·기타 관납료' },
    { id: 'search', label: '선행기술 조사 비용' },
    { id: 'pro', label: '전문가(변리사) 비용' },
    { id: 'abroad', label: '해외 출원 비용' },
    { id: 'etc', label: '그 밖의 비용' },
  ];
  // 나라(지식재산처)에 내는 돈(관납료)인지. 나머지는 개인적으로 쓴 비용.
  const OFFICIAL = ['filing', 'exam', 'priority', 'reg', 'annual', 'late', 'extend', 'amend'];
  const kindOf = id => KINDS.find(k => k.id === id) || KINDS[KINDS.length - 1];
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

  // 금액 글자를 정수로. "46,000원" 도 받는다. 잘못된 값은 null.
  function parseAmount(v) {
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
    const s = String(v ?? '').replace(/[,\s원₩]/g, '');
    if (!/^\d{1,12}$/.test(s)) return null;
    return Number(s);
  }

  // 저장된 기록 한 줄이 쓸 만한지.
  function validRow(r) {
    return !!r && typeof r === 'object' && (r.date === '' || isDate(r.date)) && parseAmount(r.amount) != null;
  }

  // 날짜 순서(빈 날짜는 맨 뒤).
  function sorted(pays) {
    return [...(pays || [])].filter(validRow).sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0);
  }

  function totals(pays) {
    const rows = sorted(pays);
    const sum = rows.reduce((a, r) => a + parseAmount(r.amount), 0);
    const official = rows.filter(r => OFFICIAL.includes(r.kind)).reduce((a, r) => a + parseAmount(r.amount), 0);
    const byKind = KINDS.map(k => ({ id: k.id, label: k.label, sum: rows.filter(r => kindOf(r.kind).id === k.id).reduce((a, r) => a + parseAmount(r.amount), 0), n: rows.filter(r => kindOf(r.kind).id === k.id).length }))
      .filter(k => k.n);
    const years = {};
    rows.forEach(r => { const y = r.date ? r.date.slice(0, 4) : '날짜 없음'; years[y] = (years[y] || 0) + parseAmount(r.amount); });
    const byYear = Object.keys(years).sort().map(y => ({ year: y, sum: years[y] }));
    return { sum, official, other: sum - official, count: rows.length, byKind, byYear };
  }

  // 비용 계산기 결과(LOGIC.calcFee)에서 항목별 예상액을 찾는다. 없으면 null.
  function expected(feeResult, kind) {
    const k = kindOf(kind);
    if (!k.fee || !feeResult) return null;
    const row = feeResult.rows.find(r => r.label.startsWith(k.fee));
    return row ? row.pay : null;
  }

  // 계산기 예상과 실제 낸 돈 견주기(계산기에 들어 있는 항목만).
  function compare(pays, feeResult) {
    if (!feeResult) return [];
    const rows = sorted(pays);
    return KINDS.filter(k => k.fee).map(k => {
      const exp = expected(feeResult, k.id);
      if (exp == null) return null;
      const paidRows = rows.filter(r => r.kind === k.id);
      const paid = paidRows.reduce((a, r) => a + parseAmount(r.amount), 0);
      return { id: k.id, label: k.label, expected: exp, paid, logged: paidRows.length > 0 };
    }).filter(Boolean);
  }

  // 엑셀에서 한글이 깨지지 않도록 앞에 BOM 을 붙인 쉼표 구분 표.
  function toCsv(pays, caseName) {
    const q = v => {
      let s = String(v ?? '');
      if (/^[=+\-@]/.test(s)) s = "'" + s; // 표 프로그램이 수식으로 읽지 않게
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [['건', '날짜', '항목', '금액(원)', '메모'].join(',')];
    sorted(pays).forEach(r => lines.push([q(caseName), q(r.date), q(kindOf(r.kind).label), parseAmount(r.amount), q(r.memo)].join(',')));
    const t = totals(pays);
    lines.push([q(caseName), '', '합계', t.sum, ''].join(','));
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  return { KINDS, OFFICIAL, kindOf, parseAmount, validRow, sorted, totals, expected, compare, toCsv };
})();

const MONEYUI = (() => {
  let ctx;
  const won = n => n.toLocaleString('ko-KR') + '원';

  function feeResult() {
    const f = ctx.state.fee || {};
    if (!Number.isInteger(+f.claims) || +f.claims < 1 || +f.claims > 100) return null;
    // 비용 계산기 화면과 같은 조건으로 계산한다(전자등록증 차감은 기한 안일 때만).
    const cert = !!(f.withReg && f.electronicCert && DATA.fees.electronicCertUntil && ctx.today() <= DATA.fees.electronicCertUntil);
    try { return LOGIC.calcFee(DATA.fees, { ...f, electronicCert: cert }); } catch (e) { return null; }
  }

  // 고른 항목의 계산기 예상액 안내. 비용 계산기에서 값을 바꾸면 render 때마다 다시 맞춘다.
  function fill() {
    const { $ } = ctx;
    const exp = MONEY.expected(feeResult(), $('payKind').value);
    $('payHint').textContent = exp != null ? `비용 계산기 예상액: ${won(exp)} (지금 계산기에 넣은 감면율·청구항 수 기준)` : '';
    $('payFill').hidden = exp == null;
  }

  function build(c) {
    ctx = c;
    const { $, el, state } = ctx;
    if (!$('money')) return;
    if (!Array.isArray(state.pays)) state.pays = [];
    MONEY.KINDS.forEach(k => { const o = el('option', '', k.label); o.value = k.id; $('payKind').appendChild(o); });
    $('payDate').value = ctx.today();

    $('payKind').addEventListener('change', fill);
    $('payFill').addEventListener('click', () => {
      const exp = MONEY.expected(feeResult(), $('payKind').value);
      if (exp != null) $('payAmount').value = exp.toLocaleString('ko-KR');
    });
    fill();

    $('payAdd').addEventListener('click', () => {
      const amount = MONEY.parseAmount($('payAmount').value);
      const date = $('payDate').value;
      if (amount == null) { alert('금액을 숫자로 적어 주세요. (예: 46000 또는 46,000)'); $('payAmount').focus(); return; }
      if (date && date > ctx.today()) { if (!confirm('낸 날이 오늘보다 뒤입니다. 그래도 적을까요?')) return; }
      state.pays.push({ id: 'p' + Date.now().toString(36), date, kind: $('payKind').value, amount, memo: $('payMemo').value.trim() });
      $('payAmount').value = '';
      $('payMemo').value = '';
      ctx.save();
      ctx.render();
    });

    $('payCsv').addEventListener('click', () => {
      if (!state.pays.length) { alert('아직 적은 기록이 없습니다.'); return; }
      ctx.download(`특허-낸돈-${ctx.fileSafe ? ctx.fileSafe(ctx.caseName()) : '기록'}-${ctx.today()}.csv`, MONEY.toCsv(state.pays, ctx.caseName()), 'text/csv;charset=utf-8');
    });
  }

  function render() {
    if (!ctx || !ctx.$('money')) return;
    const { $, el, state } = ctx;
    if (!Array.isArray(state.pays)) state.pays = [];
    fill();
    const t = MONEY.totals(state.pays);

    // 합계 칸
    const sum = $('paySum');
    sum.textContent = '';
    [['지금까지 낸 돈', t.sum], ['나라(지식재산처)에 낸 돈', t.official], ['그 밖의 비용', t.other]].forEach(([label, v]) => {
      const box = el('div', 'pay-stat');
      box.append(el('span', '', label), el('b', '', won(v)));
      sum.appendChild(box);
    });

    // 목록
    const list = $('payList');
    list.textContent = '';
    if (!t.count) {
      list.appendChild(el('p', 'empty', '아직 적은 기록이 없습니다. 위에서 날짜·항목·금액을 넣고 "기록 추가"를 누르세요.'));
    } else {
      const table = el('table', 'fee-table pay-table');
      const head = el('tr');
      ['날짜', '항목', '금액', '메모', ''].forEach(h => head.appendChild(el('th', '', h)));
      table.appendChild(head);
      MONEY.sorted(state.pays).forEach(r => {
        const tr = el('tr');
        const del = el('button', 'ghost', '지우기');
        del.setAttribute('aria-label', `${r.date || '날짜 없음'} ${MONEY.kindOf(r.kind).label} 기록 지우기`);
        del.addEventListener('click', () => {
          if (!confirm('이 기록을 지울까요?')) return;
          const i = state.pays.indexOf(r);
          if (i >= 0) state.pays.splice(i, 1);
          ctx.save(); ctx.render();
        });
        const td = el('td');
        td.appendChild(del);
        tr.append(el('td', '', r.date || '-'), el('td', '', MONEY.kindOf(r.kind).label), el('td', 'num', won(MONEY.parseAmount(r.amount))), el('td', '', r.memo || ''), td);
        table.appendChild(tr);
      });
      const foot = el('tr', 'sum');
      foot.append(el('td', '', '합계'), el('td', '', `${t.count}건`), el('td', 'num', won(t.sum)), el('td'), el('td'));
      table.appendChild(foot);
      list.appendChild(table);
    }

    // 항목별·해별
    const by = $('payBy');
    by.textContent = '';
    if (t.count) {
      const k = el('div');
      k.appendChild(el('h3', '', '항목별'));
      t.byKind.forEach(x => k.appendChild(row(el, x.label, won(x.sum))));
      const y = el('div');
      y.appendChild(el('h3', '', '해마다'));
      t.byYear.forEach(x => y.appendChild(row(el, x.year === '날짜 없음' ? x.year : x.year + '년', won(x.sum))));
      by.append(k, y);
    }

    // 계산기 예상과 견주기
    const cmp = $('payCompare');
    cmp.textContent = '';
    const rows = MONEY.compare(state.pays, feeResult());
    if (rows.length) {
      const table = el('table', 'fee-table');
      const head = el('tr');
      ['항목', '계산기 예상', '실제로 낸 돈'].forEach(h => head.appendChild(el('th', '', h)));
      table.appendChild(head);
      rows.forEach(r => {
        const tr = el('tr');
        const diff = r.logged && r.paid !== r.expected;
        tr.append(el('td', '', r.label), el('td', 'num', won(r.expected)), el('td', 'num' + (diff ? ' pay-diff' : ''), r.logged ? won(r.paid) : '아직 안 적음'));
        table.appendChild(tr);
      });
      cmp.appendChild(table);
      if (rows.some(r => r.logged && r.paid !== r.expected)) {
        cmp.appendChild(el('p', 'small', '예상과 다른 항목이 있습니다. 감면율이나 청구항 수가 계산기와 달랐는지, 감면 신청을 빠뜨리지 않았는지 납부 영수증과 함께 확인해 보세요.'));
      }
    } else cmp.appendChild(el('p', 'empty', '비용 계산기에 청구항 수를 넣으면 예상액과 견줄 수 있습니다.'));

    // 모든 건 합계
    const all = $('payAll');
    all.textContent = '';
    const others = (ctx.cases?.list || []).filter(c => c.id !== ctx.cases.current);
    if (others.length) {
      let total = t.sum;
      const box = el('div');
      box.appendChild(row(el, (ctx.caseName() || '지금 연 건') + ' (지금 연 건)', won(t.sum)));
      others.forEach(c => {
        let pays = [];
        try { const raw = JSON.parse(localStorage.getItem(ctx.keyOf(c.id)) || 'null'); if (raw && Array.isArray(raw.pays)) pays = raw.pays; } catch (e) { /* 건너뜀 */ }
        const s = MONEY.totals(pays).sum;
        total += s;
        box.appendChild(row(el, c.name || '이름 없는 건', won(s)));
      });
      const r = row(el, '모든 건 합계', won(total));
      r.classList.add('pay-total');
      box.appendChild(r);
      all.append(el('h3', '', '모든 건 합계'), box);
    }
  }

  function row(el, a, b) {
    const r = el('div', 'pay-row');
    r.append(el('span', '', a), el('b', '', b));
    return r;
  }

  return { build, render };
})();

if (typeof module !== 'undefined') module.exports = MONEY;

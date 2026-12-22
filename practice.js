// 모의 사건은 메모리에만 둔다. 실제 사건의 자동 저장, 알림, AI 호출과 분리한다.
const PRACTICE = (function practiceModule() {
  const $ = id => document.getElementById(id);
  const money = amount => amount.toLocaleString('ko-KR') + '원';
  const shownDate = value => value.replaceAll('-', '. ');
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const ico = name => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const official = '<a href="https://www.patent.go.kr/smart/portal/Main.do" target="_blank" rel="noopener noreferrer">특허로 열기 ↗</a>';
  const sampleName = '교체형 조리개를 갖는 카메라 렌즈';
  const labels = ['기본 정보를 입력하세요', '출원 서류를 준비하세요', '전자출원과 수수료 납부', '심사 결과를 확인하세요', '최초 등록료 납부', '설정등록 확인'];
  const rates = {
    '0': '감면 없음',
    '70': '개인 발명자 본인 · 70% 감면',
    '85': '개인 본인 만 19~29세·65세 이상 · 85% 감면',
    '100': '면제 요건 충족 · 연 5건 이내'
  };
  const tasks = [
    ['공개 이력과 선행기술 확인', '공개한 날짜와 장소를 정리하고 키프리스에서 유사한 특허를 찾아보세요.', 'disclose', '공개 확인'],
    ['특허고객번호와 인증 수단 준비', '특허로에서 발급받은 고객번호와 본인 인증 수단을 준비하세요.', 'prep', '준비 점검표'],
    ['명세서·청구범위·요약서 준비', '발명이 해결하는 문제와 구현 방법을 적고, 필요한 도면과 감면 서류를 확인하세요.', 'write', '명세서 쓰기']
  ];
  let app, draft, step, example, filed, registered, reviewed, checked, outcome, notice;

  function start(isExample, entry = 0) {
    example = isExample;
    step = entry;
    draft = {
      name: example ? sampleName : '', kind: 'patent', filing: app.today(),
      claims: '5', rate: example ? '70' : '0', electronic: false, grant: ''
    };
    // 홈에서 후반 단계 예시를 열면 그 전 단계까지 진행한 가상 사례를 표시한다.
    filed = entry > 2;
    reviewed = entry > 3;
    registered = entry > 4;
    checked = tasks.map(() => entry > 1);
    outcome = 'grant';
    notice = '';
  }

  function termEnd() {
    return LOGIC.periodEnd(draft.filing, draft.kind === 'utility' ? 120 : 240);
  }

  function values() {
    const n = Number(draft.claims);
    const grant = draft.grant || LOGIC.addMonths(draft.filing, 18);
    const reg = LOGIC.addDays(grant, 7);
    if (!Number.isInteger(n) || n < 1 || n > 100 || !reg || !LOGIC.addMonths(reg, 36) ||
        draft.filing < DATA.fees.appliesFrom || draft.filing > '9970-12-31' || grant < draft.filing || reg > termEnd()) return null;
    const fees = LOGIC.calcFee(DATA.fees, {
      kind: draft.kind, claims: n, rate: draft.rate, withExam: true, withReg: true,
      electronicCert: draft.electronic && grant <= DATA.fees.electronicCertUntil
    });
    const [filing, exam, initial] = fees.rows.map(row => row.pay);
    const annual = LOGIC.yearlyFee(DATA.fees, draft.kind, 4, n);
    return {
      ...fees, filing, exam, initial, early: filing + exam, grant, reg,
      feeDue: LOGIC.addDays(draft.filing, 1), examDue: LOGIC.periodEnd(draft.filing, 36),
      regDue: LOGIC.periodEnd(grant, 3), renewal: LOGIC.periodEnd(reg, 36) < termEnd() ? LOGIC.periodEnd(reg, 36) : null, annual
    };
  }

  function select(name, choices) {
    return `<select name="${name}">${Object.entries(choices).map(([key, label]) =>
      `<option value="${key}"${draft[name] === key ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
  }
  function row(label, value) {
    return `<div class="bill-row"><span>${label}</span><strong>${value}</strong></div>`;
  }
  function bill(v) {
    const target = $('simBill');
    if (!v) {
      target.innerHTML = '<h2>나라에 낼 수수료 (예상)</h2><p role="status">청구항 수와 날짜를 확인하면 금액을 계산합니다.</p>';
      return;
    }
    if (step === 3 && outcome !== 'grant') {
      const title = outcome === 'notice' ? '심사 중인 사건' : '거절결정 예시';
      target.innerHTML = `<div class="bill-total" aria-live="polite"><small>지금까지 모의 납부한 수수료</small><strong>${money(v.early)}</strong></div>
        <p class="bill-caption">${title} · 청구항 ${+draft.claims}개</p>
        <div class="bill-rows">${row('출원료',money(v.filing))}${row('심사청구료',money(v.exam))}</div>
        <div class="bill-schedule"><h3>등록료 납부 전</h3>
        <p class="small">등록결정이 있어야 등록료와 납부 기한이 정해집니다. 대응 비용은 별도입니다.</p></div>
        <button class="text-btn" data-act="edit">기본 정보 수정</button>`;
      return;
    }
    const rate = +draft.rate;
    const cut = v.full - v.pay - v.certDiscount;
    const amounts = [v.filing, v.exam, v.initial];
    const total = `<div class="bill-total" aria-live="polite"><small>등록까지 나라에 낼 수수료 (예상)</small><strong>${money(v.pay)}</strong></div>`;
    const splits = v.pay ? `<div class="split-bar" aria-hidden="true">${amounts.map(x => `<i style="width:${100 * x / v.pay}%"></i>`).join('')}</div>` : '';
    target.innerHTML = `${total}
      <p class="bill-caption">${DATA.fees[draft.kind].name} · 청구항 ${+draft.claims}개 · ${rate === 100 ? '면제 신청' : rate ? rate + '% 감면' : '감면 없음'}</p>
      ${splits}
      <div class="bill-rows">
        ${row('출원료', money(v.filing))}${row('심사청구료', money(v.exam))}${row('등록료 1~3년분', money(v.initial))}
      </div>
      ${cut || v.certDiscount ? `<div class="savings">${row('감면 전 합계', money(v.full))}
        ${cut ? row('감면액', '−' + money(cut)) : ''}${v.certDiscount ? row('전자등록증', '−' + money(v.certDiscount)) : ''}</div>` : ''}
      <div class="bill-schedule">
        <h3>${ico('cal')} 납부 기한 예시</h3>
        ${row('출원·심사청구료', shownDate(v.feeDue))}
        ${row('등록료', shownDate(v.regDue))}
      </div>
      <p class="small">출원과 동시에 심사청구하는 예시입니다. 대리인 보수는 제외했습니다. 휴일에 따른 기한 조정은 반영하지 않았습니다.</p>
      ${rate === 100 ? '<p class="small">심사청구 30항 초과분은 감면 없이 계산합니다. 납부액이 0원이어도 필요한 납부서를 제출하세요.</p>' : ''}
      ${draft.electronic && v.grant > DATA.fees.electronicCertUntil ? '<p class="small">예시 납부일이 전자등록증 차감 적용 기간 이후여서 차감하지 않았습니다.</p>' : ''}
      ${step !== 0 ? '<button class="text-btn" data-act="edit">기본 정보 수정</button>' : ''}`;
  }

  function basic() {
    return `<div class="form sim-form">
      <label class="span-all">발명 이름<input id="practiceName" name="name" type="text" autocomplete="off" maxlength="120" placeholder="예) 교체형 조리개를 갖는 카메라 렌즈" required value="${escape(draft.name)}"></label>
      <label>출원 종류${select('kind', {patent:'특허',utility:'실용신안'})}</label>
      <label>출원 예정일<input name="filing" type="date" required min="${DATA.fees.appliesFrom}" max="9970-12-31" value="${draft.filing}"></label>
      <label>청구항 수<input name="claims" type="number" required inputmode="numeric" min="1" max="100" step="1" value="${escape(draft.claims)}"></label>
      <label>출원인 감면 조건${select('rate', rates)}</label>
    </div>
    <label class="check"><input type="checkbox" name="electronic" ${draft.electronic ? 'checked' : ''}>전자등록증으로 받기 (등록료 최대 1만 원 차감)</label>
    <p class="small">청구항은 권리로 보호받으려는 내용을 적은 항목입니다. 개수를 모르면 예시인 5개로 시작하세요. 감면은 자격과 증빙을 확인한 경우에만 선택하세요.</p>
    <p class="small">심사 기간은 설명을 위해 18개월로 가정했습니다. 심사·결정 단계에서 날짜를 바꿀 수 있습니다.</p>`;
  }

  function prepare() {
    return `<p>실제 제출 전에는 아래 항목을 모두 확인하세요. 연습에서는 체크하지 않아도 다음 단계로 이동할 수 있습니다.</p>
      <div class="practice-tasks">${tasks.map(([name, text, goto, action], i) =>
        `<div><label><input type="checkbox" data-task="${i}" ${checked[i] ? 'checked' : ''}><b>${name}</b></label>
        <p>${text}</p><button type="button" data-goto="${goto}">${action} ${ico('next')}</button></div>`).join('')}</div>
      <div class="finish-links"><button type="button" data-goto="search">국내외 특허 검색 ${ico('next')}</button><button type="button" data-goto="global">해외 출원 가이드 ${ico('next')}</button></div>
      <p class="small">명세서와 공개 이력은 실제 발명에 저장됩니다. 상단의 모의 출원 메뉴로 체험을 이어가세요.</p>`;
  }

  function filing(v) {
    return `<p>전자출원과 심사청구를 함께 접수한 상황입니다. 접수번호를 받은 날의 다음 날까지 수수료를 납부합니다.</p>
      <div class="receipt">${row('접수번호 부여일 예시', shownDate(draft.filing))}
        ${row('납부 기한 예시', shownDate(v.feeDue))}
        ${row('출원료', money(v.filing))}${row('심사청구료', money(v.exam))}${row('이번 납부액', money(v.early))}
      </div>
      <p class="small">심사청구를 나중에 하는 경우에는 원칙적으로 출원일부터 3년 이내인 ${shownDate(v.examDue)}까지 별도로 청구해야 합니다.</p>
      <p class="small">실제 제출 후에는 My특허로에서 제출 결과와 납부 내역을 각각 확인하세요. ${official}</p>`;
  }
  function review() {
    return `<p>심사관은 선행기술과의 차이, 명세서 기재요건 등을 검토합니다. 결과별로 다음 절차를 살펴보세요.</p>
      <div class="review-options">${[['grant','등록결정'],['notice','거절이유 통지'],['reject','거절결정']].map(([id,label]) =>
        `<button type="button" data-outcome="${id}" aria-pressed="${id === outcome}">${label}</button>`).join('')}</div>
      ${outcome === 'grant' ? `<div class="review-body">
        <strong>등록결정 등본을 받았다면</strong><p>이제 최초 3년분 등록료를 낼 차례입니다. 납부 후 설정등록이 되어야 권리가 발생합니다.</p>
        <label>등록결정 등본 수령일 예시<input name="grant" type="date" required min="${draft.filing}" max="${LOGIC.addDays(termEnd(), -7)}" value="${draft.grant || LOGIC.addMonths(draft.filing, 18)}"></label>
        <p class="small">기본값은 출원 18개월 뒤로 가정했습니다. 실제 심사 기간은 달라집니다.</p></div>` :
        outcome === 'notice' ? `<div class="review-body"><strong>아직 최종 거절이 아닙니다.</strong><p>통지서에 적힌 기한을 확인하고 인용문헌과 발명의 차이를 정리하세요. 필요한 의견서나 보정서를 제출하면 다시 심사가 이어집니다.</p>
        <button type="button" class="ghost" data-goto="reply">실제 기록에서 통지서 대응하기</button></div>` :
        `<div class="review-body"><strong>거절결정 뒤에는 등록료를 내지 않습니다.</strong><p>결정문과 불복 기간을 확인하세요. 재심사 청구나 거절결정불복심판 등의 선택지는 변리사와 검토하세요.</p>
        <button type="button" class="ghost" data-goto="pro">실제 기록에서 전문가 찾기</button></div>`}`;
  }
  function registration(v) {
    return `<p>등록결정 등본을 받은 날부터 3개월 이내에 최초 3년분을 한 번에 납부합니다. 이 예시에서는 등본을 받은 날 납부합니다.</p>
      <div class="receipt">${row('결정 등본 수령일', shownDate(v.grant))}${row('정상 납부 기한 예시', shownDate(v.regDue))}
        ${row('최초 3년분 감면 전', money(v.rows[2].full))}
        ${v.rows[2].full - v.initial - v.certDiscount ? row('감면액', '−' + money(v.rows[2].full - v.initial - v.certDiscount)) : ''}
        ${v.certDiscount ? row('전자등록증 차감', '−' + money(v.certDiscount)) : ''}${row('이번 납부액', money(v.initial))}
      </div>
      <p class="small">실제 납부는 특허로에서 등록 대상과 납부자번호, 금액을 확인한 후 진행하세요. 0원인 경우에도 필요한 납부서를 제출하세요. ${official}</p>`;
  }
  function finish(v) {
    return `<p>모의 납부 후 7일 뒤에 설정등록된 것으로 가정했습니다. 실제 권리는 설정등록으로 발생합니다. 등록원부에서 등록일과 권리자를 확인하세요.</p>
      <ol class="result-line">
        ${[[draft.filing,'전자출원과 심사청구',money(v.early)],[v.grant,'등록결정과 등록료 납부',money(v.initial)],[v.reg,'설정등록','등록일 예시'],...(v.renewal ? [[v.renewal,'4년 차 연차료 기한',money(v.annual) + ' · 감면 전']] : [])].map(([date, title, amount]) =>
        `<li><time>${shownDate(date)}</time><b>${title}</b><span>${amount}</span></li>`).join('')}
      </ol>
      <p class="small">${v.renewal ? '4년 차부터는 별도 연차료가 발생합니다. 실제 설정등록일을 확인한 뒤 "등록 뒤 관리" 화면에서 기한을 기록하세요.' : '예시에서 4년 차가 되기 전에 일반 존속기간이 끝나므로 연차료를 표시하지 않습니다.'}</p>
      <div class="finish-links"><button type="button" data-goto="keep">실제 등록 기록 관리 ${ico('next')}</button><button type="button" data-goto="disclose">실제 출원 준비 ${ico('next')}</button></div>`;
  }
  function paint() {
    const v = values();
    if (!v && step !== 0) { step = 0; notice = ''; draft.grant = ''; }
    $('practiceLabel').textContent = example ? '렌즈 발명 예시' : '연습용';
    document.querySelectorAll('#simulate [data-phase]').forEach((b, i) => {
      if (i === step) b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
      b.classList.toggle('passed', i < step);
    });
    const text = ['서류 준비 보기','전자출원 체험하기', filed ? '심사 결과 보기' : v?.early ? '출원 수수료 모의 납부' : '0원 납부서 제출 체험',
      outcome === 'grant' ? '등록료 확인하기' : '등록결정 예시로 전환',
      registered ? '설정등록 확인하기' : v?.initial ? '등록료 모의 납부' : '0원 등록 납부서 제출 체험', '결과 인쇄·PDF 저장'][step];
    const view = [basic,prepare,filing,review,registration,finish][step];
    const state = (step === 2 && filed) || (step === 4 && registered);
    $('simContent').innerHTML = `
      <form id="practiceForm" autocomplete="off">
        <div class="practice-title">
          <div><span class="phase-label">0${step+1} / 06</span><h2 tabindex="-1">${labels[step]}</h2></div>
          <span class="figure art-${step}" aria-hidden="true"></span>
        </div>
        ${step ? `<p class="case-title">${escape(draft.name)}</p>` : ''}
        ${notice ? `<div class="sim-message" role="status">${notice}</div>` : ''}
        ${state ? '<div class="sim-message">모의 납부를 완료했습니다. 실제 결제 내역은 없습니다.</div>' : ''}
        ${view(v)}
        <div class="sim-actions">
          ${step ? '<button type="button" class="ghost" data-act="back">이전</button>' : '<button type="button" class="ghost" data-act="sample">예시 채우기</button>'}
          <button type="submit" class="cta">${text} ${ico('arrow')}</button>
        </div>
      </form>`;
    bill(v);
  }
  function validate() {
    const form = $('practiceForm');
    if (!form) return true;
    const title = $('practiceName');
    if (title) title.setCustomValidity(title.value.trim() ? '' : '발명 이름을 입력하세요.');
    return form.reportValidity() && !!values();
  }
  function move(target, msg = '') {
    if (target > step && !validate()) return;
    // 단계 이동으로 납부를 우회해도 가상 완료를 자동 생성하지 않는다.
    if (target > 2 && !filed) { target = 2; msg = '심사를 보기 전에 출원 수수료 납부를 체험하세요.'; }
    if (target > 3 && !reviewed) { target = 3; msg = '등록결정 예시와 등본 수령일을 먼저 확인하세요.'; }
    if (target === 5 && !registered) { target = 4; msg = '설정등록 전에 최초 등록료 납부를 체험하세요.'; }
    if (step === 3 && target < 3 && !values()) draft.grant = '';
    if (target === 3 && !values()) draft.grant = '';
    step = target;
    notice = msg;
    paint();
    window.scrollTo(0,0);
    $('simContent').querySelector('h2').focus({preventScroll:true});
  }
  function build(ctx) {
    app = ctx;
    start(false);
    $('home').addEventListener('click', event => {
      const b = event.target.closest('[data-practice]');
      if (!b) return;
      const entry = b.dataset.practice;
      start(entry !== 'own', Number(entry) || 0);
      app.show('simulate');
    });
    $('practiceReset').addEventListener('click', () => { start(false); move(0); });
    $('simulate').addEventListener('click', event => {
      const b = event.target.closest('button');
      if (!b) return;
      if (b.dataset.phase != null) move(+b.dataset.phase);
      if (b.dataset.act === 'sample') { start(true); move(0); }
      if (b.dataset.act === 'edit') move(0);
      if (b.dataset.act === 'back') move(step - 1);
      if (b.dataset.outcome) {
        if (!values()) draft.grant = '';
        outcome = b.dataset.outcome;
        reviewed = registered = false;
        notice = '';
        paint();
      }
    });
    $('simContent').addEventListener('input', event => {
      const input = event.target;
      if (input.dataset.task != null) { checked[+input.dataset.task] = input.checked; return; }
      if (!Object.hasOwn(draft, input.name)) return;
      const value = input.type === 'checkbox' ? input.checked : input.value;
      if (input.name === 'name') input.setCustomValidity('');
      if ((input.name === 'filing' || input.name === 'kind') && draft[input.name] !== value) draft.grant = '';
      draft[input.name] = value;
      if (input.name !== 'grant') {
        filed = false;
        example = false;
        $('practiceLabel').textContent = '연습용';
      }
      reviewed = registered = false;
      bill(values());
    });
    $('simContent').addEventListener('submit', event => {
      event.preventDefault();
      if (!validate()) return;
      if (step === 5) { window.print(); return; }
      if (step === 2) { filed = true; move(3, '출원과 심사청구 수수료의 모의 납부를 마쳤습니다.'); return; }
      if (step === 3 && outcome !== 'grant') {
        outcome = 'grant'; notice = '등록결정을 받은 경우로 전환했습니다. 실제 심사 결과는 다를 수 있습니다.';
        paint(); return;
      }
      if (step === 3) reviewed = true;
      if (step === 4) { registered = true; move(5, '등록료 모의 납부를 마쳤습니다. 아래는 등록까지 진행한 가상 사례입니다.'); return; }
      move(step + 1);
    });
  }
  return {build, shown:paint};
})();

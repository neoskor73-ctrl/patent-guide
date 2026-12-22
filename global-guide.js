// 해외 출원 비교용 임시 계산기. 사용자의 실제 출원 내역이나 브라우저 저장소는 변경하지 않는다.
const GLOBAL_GUIDE = (() => {
  const dates = typeof module !== 'undefined' && module.exports ? require('./logic.js') : LOGIC;
  const offices = [
    { code: 'US', name: '미국', months: 30 },
    { code: 'JP', name: '일본', months: 30 },
    { code: 'CN', name: '중국', months: 30 },
    { code: 'EP', name: '유럽(EPO)', months: 31 },
    { code: 'KR', name: '한국', months: 31 },
  ];

  // 세 경로는 기산일이 다르다. 국내 우선권을 주장할 때에는 PCT 접수일로부터 다시 세지 않는다.
  function schedule({ route, base, pct = '', selected = [] }) {
    const direct = route === 'direct';
    const firstPCT = route === 'first-pct';
    const countries = offices.filter(o => selected.includes(o.code) && !(direct && o.code === 'KR'));
    if (!['direct', 'kr-pct', 'first-pct'].includes(route)) return { error: '출원 경로를 선택하세요.' };
    if (!dates.addMonths(base, 31)) return { error: '기준이 되는 출원일을 확인하세요.' };
    const priorityDue = firstPCT ? null : dates.addMonths(base, 12);
    const received = direct ? '' : firstPCT ? base : pct;
    if (received && (!dates.addMonths(received, 1) || received < base)) {
      return { error: 'PCT 접수일은 국내 최초 출원일과 같거나 이후여야 합니다.' };
    }
    const feeDue = received ? dates.addMonths(received, 1) : null;
    if (received && priorityDue && received > priorityDue) {
      return { feeDue, error: '일반적인 12개월 우선권 기간을 넘겼습니다. 우선권 인정 여부와 기산일을 확인한 뒤 국가별 기한을 계산하세요.' };
    }
    const result = { priorityDue, feeDue, countries, entries: [] };
    if (!direct) {
      result.publication = dates.addMonths(base, 18);
      for (const months of [30, 31]) {
        const group = countries.filter(o => o.months === months);
        if (group.length) result.entries.push({ months, date: dates.addMonths(base, months), countries: group });
      }
    }
    return result;
  }

  // 한국 수리관청·한국 국제조사기관·문자코드 전자출원 기준. 특허로 수수료표 2026-12-22 확인.
  const fees = { filingCHF:1330, reductionCHF:300, extraCHF:15, transmittalKRW:45000, searchKRW:{ ko:450000, en:1200000 } };
  function exampleCost(sheets = 30, lang = 'ko') {
    if (!Number.isSafeInteger(sheets) || sheets < 1 || !Object.hasOwn(fees.searchKRW, lang)) return null;
    const chf = fees.filingCHF - fees.reductionCHF + Math.max(0, sheets - 30) * fees.extraCHF;
    if (!Number.isSafeInteger(chf)) return null;
    return { chf, krw: fees.transmittalKRW + fees.searchKRW[lang] };
  }

  const dateText = date => date.split('-').join('. ');
  const time = date => `<time datetime="${date}">${dateText(date)}</time>`;
  const officeNames = list => list.map(o => o.name).join(' · ');
  const number = value => value.toLocaleString('ko-KR');
  const icon = name => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const link = (url, label) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label} ${icon('external')}</a>`;
  const sources = [
    ['https://www.wipo.int/en/web/pct-system/faqs/faqs', 'WIPO 출원 경로'],
    ['https://www.wipo.int/en/web/pct-system/texts/time_limits', '국가별 진입 기한'],
    ['https://www.epo.org/en/applying/international/entry-european-phase', '유럽 단계 안내'],
    ['https://pctlegal.wipo.int/eGuide/view-doc.xhtml?doc-code=KR', 'WIPO 한국 가이드'],
    ['https://www.patent.go.kr/smart/jsp/ka/menu/fee/main/FeeMain01.do', '특허로 수수료표'],
    ['https://www.moip.go.kr/ko/kpoContentView.do?menuCd=SCD0200136', '한국 지정 시 유의사항'],
  ];

  function build() {
    const root = document.getElementById('global');
    if (!root || root.querySelector('#ggRoute')) return;
    const $ = id => root.querySelector('#gg' + id);
    root.innerHTML = `
      <div class="gg-title">
        <h1>해외 특허 출원</h1>
        <button class="gg-search" type="button" data-goto="search">${icon('search')} 해외 선행기술 검색 ${icon('arrow')}</button>
      </div>
      <p class="gg-intro">처음 출원한 날짜와 보호받을 국가를 선택해 출원 기한을 비교하세요. 여기서 입력한 값은 저장하거나 제출하지 않습니다.</p>
      <div class="gg-grid">
        <div class="gg-pane gg-settings">
          <h2>출원 조건</h2>
          <label for="ggRoute">출원 경로</label>
          <select id="ggRoute">
            <option value="kr-pct">한국 출원 후 PCT 국제출원</option>
            <option value="direct">한국 출원 후 개별국 직접 출원</option>
            <option value="first-pct">PCT로 첫 출원 (우선권 주장 없음)</option>
          </select>
          <label id="ggBaseLabel" for="ggBase">국내 최초 출원일</label>
          <input id="ggBase" type="date" required min="1900-01-01" max="9997-05-31" aria-describedby="ggBaseHint">
          <p id="ggBaseHint" class="gg-hint"></p>
          <div id="ggReceived">
            <label for="ggPct">PCT 접수일 <span>선택</span></label>
            <input id="ggPct" type="date" max="9998-05-31" aria-describedby="ggFeeDate">
          </div>
          <p id="ggFeeDate" class="gg-hint" aria-live="polite"></p>
          <fieldset>
            <legend>보호받을 국가·지역</legend>
            <div class="gg-choices">
              ${offices.map(o => `<label><input type="checkbox" value="${o.code}" checked><span>${o.name}</span></label>`).join('')}
            </div>
          </fieldset>
        </div>
        <div class="gg-pane gg-results">
          <div class="gg-results-head"><h2>예상 일정</h2><span id="ggRouteName"></span></div>
          <div id="ggTimeline" aria-live="polite" aria-atomic="true"></div>
          <p class="gg-hint">휴일, 시차, 연장·회복 등 예외는 반영하지 않았습니다. 제출 전 해당 특허청에서 기한과 필요 서류를 확인하세요.</p>
        </div>
      </div>
      <aside id="ggCaution" class="gg-caution">
        ${icon('shield')}<div><strong>한국 선출원을 유지하려면 한국 지정 여부를 확인하세요.</strong>
        <p>한국 선출원의 우선권을 주장한 PCT 출원에서 한국 지정을 유지하면 원칙적으로 국내 선출원은 그 출원일부터 15개월 후 취하된 것으로 봅니다. 이 화면에서 국가를 선택해도 실제 지정은 바뀌지 않습니다.</p></div>
      </aside>
      <div class="gg-pane gg-cost">
        <div id="ggPCTCost">
          <div class="gg-results-head"><h2>PCT 국제단계 비용 예시</h2><span>한국 수리관청 기준</span></div>
          <p>한국을 국제조사기관으로 선택하고 출원서·발명의 설명·청구범위·요약서를 모두 문자코드 형식으로 전자제출하는 경우입니다.</p>
          <div class="gg-fee-inputs">
            <label>출원 언어<select id="ggLanguage"><option value="ko">한국어</option><option value="en">영어</option></select></label>
            <label>출원서류 매수<input type="number" id="ggSheets" inputmode="numeric" min="1" step="1" value="30" required></label>
          </div>
          <div id="ggAmounts" aria-live="polite"></div>
          <p>CHF는 스위스 프랑입니다. 환율과 제출 형식에 따라 납부액이 달라집니다. 30매를 넘으면 1매당 15 CHF가 추가됩니다. 각국 진입 시 관납료·번역료·현지 대리인 비용이 별도로 들며 등록·유지 비용도 국가마다 다릅니다.</p>
          <p class="gg-hint">한국 수리관청에서는 국제출원수수료납부서로 납부자번호를 받은 다음 날까지 납부합니다. 국제출원 접수번호와 구분하고, 접수일부터 1개월의 기한도 함께 확인하세요.</p>
        </div>
        <div id="ggDirectCost" hidden>
          <h2>개별국 직접 출원 비용</h2>
          <p>출원할 국가·지역마다 출원료와 심사료, 번역료, 현지 대리인 비용을 확인하세요. 등록이 결정되면 등록료와 이후 권리 유지 비용도 각국에 따로 냅니다.</p>
        </div>
      </div>
      <div class="gg-sources"><h2>공식 자료</h2><div>${sources.map(([url, label]) => link(url, label)).join('')}</div></div>`;

    const picks = [...root.querySelectorAll('.gg-choices input')];
    const today = dates.todayStr();
    $('Base').value = today;
    const milestone = (label, date, title, note) => `
      <li><span class="gg-offset">${label}</span><div><div class="gg-step"><strong>${title}</strong>${time(date)}</div>
      <p>${note}</p></div></li>`;

    function update() {
      const route = $('Route').value;
      const direct = route === 'direct', first = route === 'first-pct';
      const base = $('Base').value;
      $('BaseLabel').textContent = first ? 'PCT 국제출원일' : '국내 최초 출원일';
      $('BaseHint').textContent = first ? '국제출원일과 수리관청 접수일이 같다고 가정합니다.' : '같은 발명에 대해 가장 먼저 출원한 날짜를 입력하세요.';
      $('Received').hidden = first || direct;
      $('Pct').disabled = first || direct;
      $('Pct').min = base;
      $('FeeDate').hidden = direct;
      $('Caution').hidden = direct || first;
      $('PCTCost').hidden = direct;
      $('DirectCost').hidden = !direct;
      $('RouteName').textContent = direct ? '개별국 직접 출원' : first ? 'PCT 첫 출원' : '한국 선출원 · PCT';
      picks.forEach(input => {
        const excluded = direct && input.value === 'KR';
        input.disabled = excluded;
        input.parentElement.hidden = excluded;
      });
      const selected = picks.filter(i => i.checked && !i.disabled).map(i => i.value);
      const result = schedule({ route, base: $('Base').validity.valid ? base : '', pct: $('Pct').value, selected });
      const partialPct = !direct && !first && $('Pct').validity.badInput;
      $('FeeDate').textContent = result.feeDue
        ? `한국 수리관청 수수료는 ${dateText(result.feeDue)}까지 납부하는 예시입니다. 접수일부터 1개월 기준입니다.`
        : first ? '국제출원일과 접수일이 같은 경우를 가정합니다.' : '접수일을 입력하면 국제단계 수수료 납부 기한이 표시됩니다.';
      if (result.error || partialPct || !selected.length) {
        $('Timeline').innerHTML = `<p class="gg-error">${result.error || (partialPct ? 'PCT 접수일을 확인하세요.' : '국가·지역을 하나 이상 선택하세요.')}</p>`;
        return;
      }
      const stages = [];
      if (direct) {
        stages.push(milestone('기준일', base, '국내 최초 출원', '같은 발명에 대해 국내 출원일을 우선일로 주장하는 예시입니다.'));
        stages.push(milestone('12개월', result.priorityDue, '각국에 직접 출원', `${officeNames(result.countries)}에 우선권을 주장해 각각 출원합니다. 현지 서류·번역·수수료를 미리 준비하세요.`));
      } else {
        if (first) {
          stages.push(milestone('기준일', base, 'PCT 국제출원', '앞선 우선권 주장이 없어 국제출원일부터 계산합니다.'));
        } else {
          stages.push(milestone('12개월', result.priorityDue, '우선권 주장 PCT 출원 기한', '개별국 직접 출원에도 같은 12개월이 적용됩니다. 아래 18·30·31개월은 모두 한국의 최초 출원일부터 셉니다.'));
        }
        stages.push(milestone('18개월', result.publication, '국제공개 예정', '통상 이 시점이 지난 뒤 국제출원 내용이 공개됩니다.'));
        for (const entry of result.entries) {
          const china = entry.countries.some(o => o.code === 'CN');
          const europe = entry.countries.some(o => o.code === 'EP');
          const detail = china ? '중국은 추가 수수료를 내면 32개월까지 늦게 진입할 수 있습니다.'
            : europe ? '유럽은 유럽특허청의 지역단계 기준입니다.' : '해당 관청에 필요한 서류와 번역문을 내고 수수료를 납부합니다.';
          stages.push(milestone(`${entry.months}개월`, entry.date, officeNames(entry.countries) + ' 진입', detail));
        }
      }
      $('Timeline').innerHTML = `<ol class="gg-path">${stages.join('')}</ol>
        <p class="gg-explain">${direct ? '각국 특허청에서 별도로 심사한 뒤 등록 여부를 결정합니다.' : 'PCT는 여러 나라에 출원하는 절차입니다. 국가·지역별로 기한 안에 진입한 뒤 각 관청의 심사를 거쳐야 특허를 받을 수 있습니다.'}</p>`;
    }
    function renderFees() {
      const sheets = $('Sheets').valueAsNumber, lang = $('Language').value;
      const total = exampleCost(sheets, lang);
      if (!total) {
        $('Amounts').innerHTML = '<p class="gg-error">출원서류 매수를 1 이상의 정수로 입력하세요.</p>';
        return;
      }
      const extra = Math.max(0, sheets - 30);
      $('Amounts').innerHTML = `<dl class="gg-fees">
        <div><dt>국제출원료</dt><dd>${number(total.chf)} CHF</dd><small>기본 ${number(fees.filingCHF)} CHF · 전자출원 −${fees.reductionCHF} CHF${extra ? '<br>초과 '+number(extra)+'매 +'+number(extra * fees.extraCHF)+' CHF' : ''}</small></div>
        <div><dt>송달료</dt><dd>${number(fees.transmittalKRW)}원</dd></div>
        <div><dt>국제조사료</dt><dd>${number(fees.searchKRW[lang])}원</dd></div>
        <div><dt>통화별 합계</dt><dd>${number(total.chf)} CHF <span>+ ${number(total.krw)}원</span></dd></div>
      </dl>`;
    }
    $('Language').addEventListener('change', renderFees);
    $('Sheets').addEventListener('input', renderFees);
    renderFees();
    root.querySelector('.gg-settings').addEventListener('input', update);
    root.querySelector('.gg-settings').addEventListener('change', update);
    update();
  }

  return { build, schedule, exampleCost };
})();

if (typeof module !== 'undefined') module.exports = GLOBAL_GUIDE;

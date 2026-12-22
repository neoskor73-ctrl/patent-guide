// 인공지능 질문 기능 (선택). 꺼져 있는 것이 기본이다.
// 사용자가 직접 켜고, 자기 이용 열쇠를 넣고, 누를 때마다 확인한 뒤에만 쓴 글을 보낸다.
// 기존 질문 모드는 질문만 생성한다. 별도 분석 요청과 수정안은 review-ai.js에서 처리한다.
//
// 이 앱은 설치도 서버도 없이 파일로 여는 화면이라 공식 연결 도구(SDK)를 쓸 수 없어,
// 브라우저에서 Anthropic 주소로 직접 요청을 보낸다.

const AI = (() => {
  const URL_ = 'https://api.anthropic.com/v1/messages';
  const MODEL = 'claude-opus-5-5';
  const PRICE = { in: 4, out: 20 }; // 100만 토큰당 달러 (2026-11 기준, 바뀔 수 있음)

  const SYSTEM = [
    '당신은 처음으로 특허를 직접 출원하려는 한국의 개인 발명가를 돕습니다. 발명가는 특허와 법률 용어를 잘 모릅니다.',
    '발명가가 쓴 명세서 초안을 읽고, 출원 전에 더 적어 두어야 할 것이 없는지 묻는 질문을 만드는 것이 당신의 일입니다.',
    '',
    '왜 질문만 하는가: 한국에서는 변리사가 아닌 자가 명세서를 대신 써 주는 일이 금지되어 있고, 발명가가 직접 생각해서 써야 발명에 기여한 사람으로 인정받습니다. 또 처음 낸 명세서에 없는 내용은 나중에 넣을 수 없어서, 출원 전에 빠진 것을 발명가 스스로 떠올리게 하는 것이 가장 큰 도움이 됩니다.',
    '',
    '그래서 다음을 지켜 주세요.',
    '- 질문만 합니다. 명세서나 청구항에 넣을 문장, 고쳐 쓴 문장, 예시 문장을 써 주지 않습니다.',
    '- 초안에 없는 부품, 재료, 수치, 효과를 당신이 지어내어 제안하지 않습니다. "○○로 만들면 어떨까요?"가 아니라 "무엇으로 만드나요? 다른 재료로 바꿔도 되나요?"처럼 묻습니다.',
    '- 이 발명이 등록될지, 새로운지, 권리 범위가 어떤지 판단하지 않습니다.',
    '- 초안에 실제로 적힌 내용에 근거해서 묻습니다. 어느 부분을 보고 묻는지 about 에 적습니다.',
    '',
    '좋은 질문이 되는 지점: 부품의 모양·재료·이어지는 방식이 빠진 곳, 한 값으로만 적힌 수치, 바꿔도 되는 부분(변형 예)이 적히지 않은 곳, 작동 순서가 흐릿한 곳, 효과가 어느 구성에서 나오는지 이어지지 않는 곳, 본문과 청구항이 서로 어긋나 보이는 곳, 가장 넓은 청구항에 없어도 될 것 같은 구성이 들어 있는 곳, 같은 것을 다른 이름으로 부른 곳, 직접 확인한 실험인지 불분명한 수치.',
    '',
    '질문은 쉬운 한국어로, 한 번에 한 가지만 묻습니다. 중요한 것부터 많아야 12개입니다. 초안이 거의 비어 있으면 무엇부터 쓰면 좋을지 묻는 질문 몇 개만 냅니다.',
  ].join('\n');

  const SCHEMA = {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            about: { type: 'string', description: '초안의 어느 부분에 관한 질문인지 (예: "막음 돌기", "청구항 1", "발명의 효과")' },
            ask: { type: 'string', description: '발명가에게 묻는 질문 한 가지' },
          },
          required: ['about', 'ask'],
          additionalProperties: false,
        },
      },
    },
    required: ['questions'],
    additionalProperties: false,
  };

  // 보낼 요청을 만든다. key 는 사용자가 넣은 이용 열쇠, specText 는 쓴 글 전체.
  function buildRequest(key, specText) {
    return {
      url: URL_,
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
        // 요청이 거절될 때 다른 모델로 이어서 처리하는 기능(베타)
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        // 서버 없이 브라우저에서 직접 부를 때 필요한 표시
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: {
        model: MODEL,
        max_tokens: 16000,
        fallbacks: 'default',
        system: SYSTEM,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{
          role: 'user',
          content: '아래는 제가 쓴 명세서 초안입니다. 출원 전에 더 적어 두어야 할 것이 없는지 질문해 주세요.\n\n<초안>\n' + specText + '\n</초안>',
        }],
      },
    };
  }

  // 받은 답을 풀어 질문 목록으로 만든다. 문제가 있으면 { error } 를 돌려준다.
  function parseResponse(msg) {
    if (!msg || typeof msg !== 'object') return { error: '답을 읽지 못했습니다.' };
    if (msg.stop_reason === 'refusal') return { error: '인공지능이 이 요청에 답하지 않았습니다. 규칙으로 만든 위의 질문을 써 주세요.' };
    if (msg.stop_reason === 'max_tokens') return { error: '답이 너무 길어 중간에 끊겼습니다. 다시 눌러 보세요.' };
    const block = (Array.isArray(msg.content) ? msg.content : []).find(b => b && b.type === 'text');
    if (!block) return { error: '답에 내용이 없습니다. 다시 눌러 보세요.' };
    let data;
    try { data = JSON.parse(block.text); } catch (e) { return { error: '답의 형식이 맞지 않습니다. 다시 눌러 보세요.' }; }
    const items = (data && Array.isArray(data.questions) ? data.questions : [])
      .filter(q => q && typeof q.ask === 'string' && q.ask.trim())
      .slice(0, 12)
      .map(q => ({ about: String(q.about || '').trim(), ask: q.ask.trim(), done: false }));
    const u = msg.usage || {};
    const usd = ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out) / 1e6;
    return { items, model: msg.model || MODEL, usd };
  }

  // 오류 번호를 쉬운 말로 바꾼다.
  function explainError(status, serverMessage) {
    const tail = serverMessage ? ` (서버가 보낸 말: ${serverMessage})` : '';
    if (status === 401) return '이용 열쇠가 맞지 않습니다. 열쇠를 다시 확인해 주세요.';
    if (status === 403) return '이 열쇠로는 이 기능을 쓸 권한이 없습니다.' + tail;
    if (status === 402 || (status === 400 && /credit|billing/i.test(serverMessage || ''))) return '이용 요금 잔액이 모자랍니다. Anthropic 계정에서 요금을 충전해 주세요.';
    if (status === 413) return '쓴 글이 너무 길어 한 번에 보낼 수 없습니다.';
    if (status === 429) return '짧은 시간에 너무 많이 요청했거나 이용 한도에 닿았습니다. 조금 뒤에 다시 눌러 보세요.';
    if (status === 400 || status === 404 || status === 422) return '요청이 받아들여지지 않았습니다.' + tail;
    if (status >= 500) return '인공지능 서버가 지금 바쁘거나 문제가 있습니다. 조금 뒤에 다시 눌러 보세요.';
    return '요청에 실패했습니다.' + tail;
  }

  return { buildRequest, parseResponse, explainError, MODEL };
})();

const AIUI = (() => {
  const STORE = 'patent-guide-ai'; // 이 탭의 세션 전용. 건 기록과 백업 파일에는 포함하지 않는다.
  let ctx, busy = false, lastError = '';
  let settings = { on: false, key: '' }, sessionProblem = '', legacyNotice = '', keyNotice;
  function readSettings(storage) {
    const saved = JSON.parse(storage.getItem(STORE) || 'null');
    if (!saved) return null;
    return { on: saved.on === true, key: typeof saved.key === 'string' ? saved.key.trim() : '' };
  }
  function store(v) {
    settings = v;
    try {
      const data = JSON.stringify(v);
      sessionStorage.setItem(STORE, data);
      if (sessionStorage.getItem(STORE) !== data) throw new Error('session');
      sessionProblem = '';
      return true;
    } catch (e) {
      sessionProblem = '이 탭의 세션에 저장하지 못했습니다. 새로고침하면 방금 입력한 열쇠가 유지되지 않을 수 있습니다.';
      return false;
    }
  }
  function initSettings() {
    let session, legacy;
    try { session = readSettings(sessionStorage); } catch (e) { /* 메모리만 사용한다. */ }
    if (session) settings = session;
    try { legacy = readSettings(localStorage); } catch (e) {
      legacyNotice = '브라우저에 이전에 저장한 열쇠가 있는지 확인하지 못했습니다. 저장 권한을 확인하세요.';
      return;
    }
    if (!legacy) return;
    // 이전 열쇠를 세션에서 다시 읽을 수 있을 때만 장기 저장본을 제거한다.
    if (legacy.key && session && session.key && session.key !== legacy.key) {
      legacyNotice = '이전 열쇠가 이 탭의 열쇠와 달라 브라우저에 남아 있습니다. 둘 다 삭제하려면 열쇠 지우기를 누르세요.';
      return;
    }
    const next = session ? { ...session, key: session.key || legacy.key } : legacy;
    if (!store(next)) {
      if (legacy.key) legacyNotice = '이전 열쇠는 브라우저에 남아 있습니다. 없애려면 열쇠 지우기를 누르세요.';
      return;
    }
    try {
      localStorage.removeItem(STORE);
      if (legacy.key) legacyNotice = '이전에 저장한 열쇠를 이 탭의 세션으로 옮겼습니다. 새 탭에서는 다시 입력하세요.';
    } catch (e) {
      legacyNotice = '이전 열쇠를 브라우저에서 지우지 못했습니다. 저장 권한을 확인한 다음 열쇠 지우기를 누르세요.';
    }
  }
  function clearKey() {
    legacyNotice = '';
    settings = { ...settings, key: '' };
    try { localStorage.removeItem(STORE); } catch (e) {
      legacyNotice = '이전 열쇠를 브라우저에서 지우지 못했습니다. 브라우저의 사이트 데이터 설정을 확인하세요.';
    }
    if (!store(settings)) {
      try { sessionStorage.removeItem(STORE); sessionProblem = ''; }
      catch (e) { sessionProblem = '세션에서 열쇠를 지우지 못했습니다. 사용 후 이 탭을 닫으세요.'; }
    }
    ctx.$('aiKey').value = '';
    render();
  }

  async function ask() {
    const { state, $ } = ctx;
    if (busy || !settings.on) return;
    const key = settings.key;
    if (!key) { alert('먼저 이용 열쇠를 넣어 주세요.'); return; }
    const text = EXPORT.toText(state.spec);
    if (!(state.spec.detail || '').trim()) { alert('"구체적인 내용"을 먼저 써 주세요. 쓴 글이 있어야 물어볼 수 있습니다.'); return; }
    if (!confirm('명세서에 쓴 글 전체(청구항 포함)를 미국의 인공지능 회사 Anthropic으로 보냅니다.\n\n아직 출원하지 않은 발명 내용이 밖으로 나가는 것입니다. 요금도 나갑니다.\n\n보낼까요?')) return;
    busy = true; lastError = ''; render();
    try {
      const req = AI.buildRequest(key, text);
      const res = await fetch(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) });
      let body = null;
      try { body = await res.json(); } catch (e) { /* 내용 없는 답 */ }
      if (!res.ok) lastError = AI.explainError(res.status, body && body.error && body.error.message);
      else {
        const r = AI.parseResponse(body);
        if (r.error) lastError = r.error;
        else { state.aiQs = { at: new Date().toLocaleString('ko-KR'), model: r.model, usd: r.usd, items: r.items }; ctx.save(); }
      }
    } catch (e) {
      lastError = '인공지능 서버에 닿지 못했습니다. 인터넷 연결을 확인해 주세요. 연결이 정상인데도 계속 이러면, 브라우저가 파일로 연 화면에서 나가는 요청을 막고 있을 수 있습니다.';
    }
    busy = false; render();
    $('aiCard').scrollIntoView({ block: 'nearest' });
  }

  function build(c) {
    ctx = c;
    const { $ } = ctx;
    keyNotice = c.el('p', 'small');
    keyNotice.setAttribute('role', 'status');
    $('aiBody').before(keyNotice);
    initSettings();
    const s = settings;
    $('aiOn').checked = !!s.on;
    $('aiKey').value = s.key || '';
    $('aiOn').addEventListener('change', () => {
      if ($('aiOn').checked && !confirm('이 기능을 켜면, "질문 받기"를 누를 때마다 명세서에 쓴 글이 외부 인공지능 회사로 전송됩니다.\n\n지식재산처는 출원 전 핵심 기술을 외부 인공지능에 넣을 때 주의하라고 안내합니다. 꼭 필요할 때만 쓰세요.\n\n켤까요?')) { $('aiOn').checked = false; return; }
      store({ ...settings, on: $('aiOn').checked }); render();
    });
    $('aiKey').addEventListener('input', () => { store({ ...settings, key: $('aiKey').value.trim() }); render(); });
    $('aiKeyDel').addEventListener('click', clearKey);
    $('aiAsk').addEventListener('click', ask);
    $('aiClear').addEventListener('click', () => { if (!confirm('받은 질문을 지울까요?')) return; ctx.state.aiQs = null; ctx.save(); render(); });
  }

  function render() {
    const { el, state, $ } = ctx;
    const s = settings;
    keyNotice.textContent = [legacyNotice, sessionProblem].filter(Boolean).join(' ');
    keyNotice.hidden = !keyNotice.textContent;
    $('aiBody').hidden = !s.on;
    $('aiAsk').disabled = busy || !s.key;
    $('aiAsk').textContent = busy ? '질문을 만드는 중… (1분쯤 걸릴 수 있습니다)' : '인공지능에게 질문 받기';
    const st = $('aiStatus');
    st.textContent = '';
    if (lastError) st.appendChild(el('div', 'note danger', lastError));
    const box = $('aiList');
    box.textContent = '';
    const q = state.aiQs;
    $('aiClear').hidden = !q;
    if (!q) return;
    const usd = q.usd ? ` · 이번 요청 요금 약 ${q.usd < 0.01 ? '0.01달러 미만' : q.usd.toFixed(2) + '달러'}(어림값)` : '';
    st.appendChild(el('p', 'small', `${q.at}에 받음 · 질문 ${q.items.length}개${usd}. 글을 고친 뒤에는 다시 받아야 반영됩니다.`));
    if (!q.items.length) box.appendChild(el('p', 'empty', '인공지능이 물어볼 것을 찾지 못했습니다.'));
    q.items.forEach(x => {
      const lab = el('label', 'ask' + (x.done ? ' done' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!x.done;
      cb.addEventListener('change', () => { x.done = cb.checked; ctx.save(); render(); });
      const txt = el('div');
      txt.append(el('b', '', x.about), el('span', '', x.ask));
      lab.append(cb, txt);
      box.appendChild(lab);
    });
  }

  return { build, render, reviewKey: () => settings.on ? settings.key : '' };
})();

if (typeof module !== 'undefined') module.exports = AI;

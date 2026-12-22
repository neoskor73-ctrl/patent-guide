// 소식·알림 화면. 내 건에서 나오는 알림과, 앱에 넣어 둔 제도 소식을 보여 준다.

// 화면과 상관없는 부분: 알림 목록 만들기, 소식 정렬.
const NEWSCORE = (() => {
  // cases: [{ id, name, deadlines: [{id, date, title, left, info}], done: {} }]
  function buildAlerts({ cases, lastBackupGap, hasProfile, many }) {
    const out = [];
    (cases || []).forEach(c => {
      (c.deadlines || []).filter(d => !d.info && !(c.done || {})[d.id] && d.left <= 30).forEach(d => {
        const who = many ? `[${c.name || '이름 없는 건'}] ` : '';
        out.push({
          id: `dl:${c.id}:${d.id}:${d.date}`, level: d.left < 0 ? 'danger' : d.left <= 7 ? 'danger' : 'warn', sort: d.left, caseId: c.id, goto: 'cal',
          title: who + d.title,
          body: d.left < 0 ? `${d.date}이 마감이었습니다(${-d.left}일 지남). 이미 했다면 기한 달력에서 "끝냈음"으로 표시하세요.`
            : d.left === 0 ? '오늘이 마감입니다.' : `${d.date}까지입니다(${d.left}일 남음).`,
        });
      });
    });
    if (lastBackupGap == null) out.push({ id: 'backup', level: 'warn', sort: 1000, goto: 'me', title: '전체 저장을 한 적이 없습니다', body: '브라우저 기록을 지우면 모든 건이 사라집니다. "내 정보·목록"에서 한 번 저장해 두세요.' });
    else if (lastBackupGap > 14) out.push({ id: 'backup', level: 'warn', sort: 1000, goto: 'me', title: `전체 저장을 한 지 ${lastBackupGap}일이 지났습니다`, body: '그 뒤에 고친 내용이 있다면 다시 저장하세요.' });
    if (!hasProfile) out.push({ id: 'profile', level: 'info', sort: 2000, goto: 'me', title: '내 정보를 적어 두면 감면율을 자동으로 맞춰 줍니다', body: '"내 정보·목록"에서 태어난 날을 적어 보세요.' });
    return out.sort((a, b) => a.sort - b.sort);
  }

  // 소식은 최근 날짜가 위로. 아직 오지 않은 시행일(앞으로 바뀔 것)은 맨 위에 둔다.
  function sortNews(list, today) {
    const future = list.filter(n => n.date > today).sort((a, b) => (a.date < b.date ? -1 : 1));
    const past = list.filter(n => n.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1));
    return [...future, ...past];
  }

  return { buildAlerts, sortNews };
})();

const NEWSUI = (() => {
  const STORE = 'patent-guide-news';
  let ctx;
  const TRUST = { law: ['법령 원문으로 확인', 'chip ok'], press: ['보도로 확인', 'tag'], check: ['직접 확인 필요', 'chip'] };

  const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || 'null') || { read: {} }; } catch (e) { return { read: {} }; } };
  const store = v => { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* 무시 */ } };

  function alerts() {
    const { today, deadlinesOf } = ctx;
    const all = MEUI.allCases();
    const last = MEUI.profile().lastBackup;
    return NEWSCORE.buildAlerts({
      cases: all.filter(c => c.st).map(c => ({ id: c.id, name: c.name, deadlines: deadlinesOf(c.st), done: c.st.done })),
      lastBackupGap: last ? LOGIC.daysBetween(last, today()) : null,
      hasProfile: MEUI.hasInfo(), many: all.length > 1,
    });
  }

  function alertRow(a) {
    const { el, cases, switchTo } = ctx;
    const row = el('div', 'chk ' + (a.level === 'danger' ? 'red' : a.level === 'warn' ? 'yellow' : 'info'));
    row.append(el('b', '', a.title), el('p', '', a.body));
    const btn = el('button', 'ghost', a.caseId && a.caseId !== cases.current ? '그 건 열기' : '바로 가기');
    if (a.caseId && a.caseId !== cases.current) btn.addEventListener('click', () => switchTo(a.caseId));
    else btn.dataset.goto = a.goto;
    row.appendChild(btn);
    return row;
  }

  function newsRow(n, read, short) {
    const { el, today } = ctx;
    const row = el('div', 'news' + (read ? ' read' : ''));
    const h = el('b', '', n.title);
    if (n.date > today()) h.appendChild(el('span', 'chip', '앞으로 바뀜'));
    else if (!read) h.appendChild(el('span', 'tag', '읽지 않음'));
    row.append(el('span', 'date', n.date), h);
    if (short) return row;
    row.appendChild(el('p', '', n.body));
    const foot = el('p', 'small');
    const [label, cls] = TRUST[n.trust] || TRUST.check;
    foot.append(el('span', cls, label), ' ' + n.source);
    row.appendChild(foot);
    const btns = el('div', 'btns');
    if (n.goto) { const b = el('button', 'ghost', '관련 화면 열기'); b.dataset.goto = n.goto; btns.appendChild(b); }
    if (n.link) { const a = el('a', 'ghost', '누리집 열기'); a.href = n.link; a.target = '_blank'; a.rel = 'noopener'; btns.appendChild(a); }
    if (!read) {
      const b = el('button', 'ghost', '읽음으로 표시');
      b.addEventListener('click', () => { const s = load(); s.read[n.id] = true; store(s); ctx.render(); });
      btns.appendChild(b);
    }
    row.appendChild(btns);
    return row;
  }

  function build(c) {
    ctx = c;
    const { el, $ } = ctx;
    NEWS_LINKS.forEach(l => {
      const a = el('a', 'link');
      a.href = l.url; if (!l.url.startsWith('tel:')) { a.target = '_blank'; a.rel = 'noopener'; }
      a.append(el('b', '', l.t), el('span', '', l.d));
      $('newsLinks').appendChild(a);
    });
    $('newsReadAll').addEventListener('click', () => { const s = load(); NEWS.forEach(n => { s.read[n.id] = true; }); store(s); ctx.render(); });
    $('newsChecked').textContent = `제도 소식은 ${DATA.checkedOn}에 확인해 넣은 목록입니다. 자동으로 새로 받아 오지 않으니, 그 뒤의 변화는 아래 공식 누리집에서 확인하세요.`;
  }

  function render() {
    const { el, $, today } = ctx;
    const al = alerts();
    const read = load().read;
    const news = NEWSCORE.sortNews(NEWS, today());
    const unread = news.filter(n => !read[n.id]);
    const urgent = al.filter(a => a.level !== 'info');

    // 알림 단추에 개수
    const n = urgent.length + unread.length;
    $('bellN').hidden = !n;
    $('bellN').textContent = n > 99 ? '99+' : String(n);

    // 내 알림
    const ab = $('newsAlerts');
    ab.textContent = '';
    if (!al.length) ab.appendChild(el('p', 'empty', '지금 챙길 알림이 없습니다.'));
    al.forEach(a => ab.appendChild(alertRow(a)));

    // 제도 소식
    const nb = $('newsList');
    nb.textContent = '';
    news.forEach(x => nb.appendChild(newsRow(x, !!read[x.id])));
    $('newsReadAll').hidden = !unread.length;

    // 시작 화면
    const hb = $('homeNews');
    hb.textContent = '';
    const head = el('div', 'rowhead');
    head.appendChild(el('h2', '', '소식·알림'));
    const more = el('button', 'ghost', '모두 보기'); more.dataset.goto = 'news';
    head.appendChild(more);
    hb.appendChild(head);
    if (!urgent.length && !unread.length) { hb.appendChild(el('p', 'empty', '새 알림과 소식이 없습니다.')); return; }
    urgent.slice(0, 3).forEach(a => hb.appendChild(alertRow(a)));
    if (urgent.length > 3) hb.appendChild(el('p', 'small', `알림이 ${urgent.length - 3}건 더 있습니다.`));
    unread.slice(0, 3).forEach(x => hb.appendChild(newsRow(x, false, true)));
    if (unread.length > 3) hb.appendChild(el('p', 'small', `읽지 않은 소식이 ${unread.length - 3}건 더 있습니다.`));
  }

  return { build, render };
})();

if (typeof module !== 'undefined') module.exports = NEWSCORE;

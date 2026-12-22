// 화면과 상관없는 계산만 모아 둔 파일 (날짜 계산, 수수료 계산, 기한 목록, 지원 찾기).

const LOGIC = (() => {
  const DAY = 86400000;

  function parse(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s.startsWith('0000')) return null;
    // Date가 2월 30일 등을 다음 달로 자동 변환한 경우도 제외한다.
    const ms = Date.parse(s + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== s) return null;
    const [y, m, d] = s.split('-').map(Number);
    return { y, m, d, ms };
  }
  function toStr(y, m, d) {
    if (!Number.isInteger(y) || y < 1 || y > 9999) return null;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  function lastDay(y, m) {
    // Date.UTC는 0~99년을 1900년대로 해석하므로 같은 윤년 주기의 해를 사용한다.
    return new Date(Date.UTC(y < 100 ? y + 400 : y, m, 0)).getUTCDate();
  }
  // 달 더하기. 그 달에 같은 날이 없으면 그 달의 마지막 날로 맞춘다.
  function addMonths(s, n) {
    const p = parse(s);
    if (!p || !Number.isInteger(n)) return null;
    const total = p.y * 12 + (p.m - 1) + n;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    return toStr(y, m, Math.min(p.d, lastDay(y, m)));
  }
  function addDays(s, n) {
    const p = parse(s);
    if (!p || !Number.isInteger(n)) return null;
    const t = new Date(p.ms + n * DAY);
    return toStr(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  function daysBetween(from, to) {
    const a = parse(from), b = parse(to);
    if (!a || !b) return null;
    return Math.round((b.ms - a.ms) / DAY);
  }
  function todayStr() {
    const t = new Date();
    return toStr(t.getFullYear(), t.getMonth() + 1, t.getDate());
  }

  const cut10 = n => Math.floor(Math.round(n) / 10) * 10;

  function claimCount(value) {
    const count = Math.floor(Number(value));
    return Number.isSafeInteger(count) && count >= 1 ? count : 1;
  }

  // 국어 전자출원, 동일한 감면 자격과 청구항 수를 가정한다.
  // electronicCert는 호출자가 전자등록증 차감 적용 기한을 확인한 뒤에만 켠다.
  function calcFee(table, { kind, claims, rate, withExam, priority, withReg, electronicCert = false }) {
    const f = table[kind];
    const n = claimCount(claims);
    const discount = Number(rate) >= 0 && Number(rate) <= 100 ? Number(rate) : 0;
    // 나라에 내는 돈은 10원 아래 끝수를 버린다(국고금 관리법 제47조).
    const reduced = amount => cut10(amount * (100 - discount) / 100);
    const examFull = count => f.examBase + f.examPerClaim * count;
    const exemptLimit = table.exemptExamClaims ?? 30;
    const examPay = count => discount === 100
      ? Math.max(0, count - exemptLimit) * f.examPerClaim
      : reduced(examFull(count));
    const regFull = count => yearlyFee(table, kind, 1, count) * 3;
    const certLimit = electronicCert === true ? (table.electronicCertDiscount ?? 10000) : 0;
    const regPay = count => Math.max(0, reduced(regFull(count)) - certLimit);
    const rows = [];
    let perClaim = 0, certDiscount = 0;
    rows.push({ label: '전자 출원료', full: f.filing, pay: reduced(f.filing) });
    if (withExam) {
      const detail = discount === 100 && n > exemptLimit ? `, ${n - exemptLimit}개는 면제 한도 초과` : '';
      rows.push({ label: `심사청구료 (청구항 ${n}개${detail})`, full: examFull(n), pay: examPay(n) });
      perClaim += examPay(n + 1) - examPay(n);
    }
    if (priority) {
      // 창업 중소기업 등의 별도 우선심사 감면 요건은 이 계산에서 가정하지 않는다.
      rows.push({ label: '우선심사 신청료 (감면 없이 계산)', full: f.priority, pay: f.priority });
    }
    if (withReg) {
      certDiscount = reduced(regFull(n)) - regPay(n);
      const detail = certDiscount ? ', 전자등록증 차감 적용' : '';
      rows.push({ label: `설정등록료 첫 3년분 (청구항 ${n}개${detail})`, full: regFull(n), pay: regPay(n) });
      perClaim += regPay(n + 1) - regPay(n);
    }
    return {
      rows,
      full: rows.reduce((a, r) => a + r.full, 0),
      pay: rows.reduce((a, r) => a + r.pay, 0),
      perClaim, certDiscount,
    };
  }

  // 만 나이. 태어난 날이 없으면 null.
  function ageOn(birth, today) {
    const b = parse(birth), t = parse(today);
    if (!b || !t || birth > today) return null;
    return t.y - b.y - (t.m < b.m || (t.m === b.m && t.d < b.d) ? 1 : 0);
  }

  // 내 정보로 받을 수 있는 감면율(%). 징수규칙 별표 4·5 기준. 정보가 없으면 null.
  function suggestRate(p, today) {
    if (!p) return null;
    if (p.self === false) return 0;
    const age = ageOn(p.birth, today);
    if (p.vulnerable || (age != null && age >= 6 && age <= 18)) return 100;
    if (age == null) return null;
    if ((age >= 19 && age <= 29) || age >= 65) return 85;
    return 70;
  }

  function validCalendar(cal) {
    const c = { ...cal };
    for (const field of ['discloseDate', 'filingDate', 'noticeDue', 'rejectionDate', 'grantDate', 'regDate']) {
      if (!parse(c[field])) c[field] = '';
    }
    // 이전 입력이나 백업 파일에서 섞인 선후관계가 불가능한 날짜는 단계·알림에 쓰지 않는다.
    for (const field of ['noticeDue', 'rejectionDate', 'grantDate', 'regDate']) {
      if (c[field] && c[field] < c.filingDate) c[field] = '';
    }
    if (c.regDate && c.regDate < c.grantDate) c.regDate = '';
    return c;
  }

  // 통지서 제출기한과 거절결정 가운데 거절결정이 나중이면 true(재심사 중 새 통지가 오면 통지가 나중).
  function rejectedLater(cal) {
    return !!(cal && cal.rejectionDate && (!cal.noticeDue || cal.rejectionDate >= cal.noticeDue));
  }

  // 한 건이 지금 어느 단계인지.
  function stageOf(st) {
    const c = validCalendar(st && st.cal), s = (st && st.spec) || {};
    if (c.regDate) return '등록됨';
    if (c.grantDate && (st.done?.regfee || st.done?.['regfee-late'])) return '등록료 납부함 (설정등록 확인)';
    if (c.grantDate) return '등록결정 받음 (등록료 낼 차례)';
    if (rejectedLater(c)) return '거절결정 받음';
    if (c.noticeDue) return '거절이유 통지 대응 중';
    if (c.filingDate) return c.examRequested ? '출원함 (심사 기다리는 중)' : c.provisional ? '임시명세서로 출원함' : '출원함 (심사청구 전)';
    if (String(s.detail || '').trim() || (s.claims || []).some(x => String(x.text || '').trim())) return '명세서 쓰는 중';
    return '준비 중';
  }

  // 설정등록일부터 n년 차의 한 해 등록료(감면 전). 표에 없는 해는 0.
  function yearlyFee(table, kind, n, claims) {
    const tier = (table.yearly[kind] || []).find(t => n >= t.from && n <= t.to);
    if (!tier) return 0;
    return tier.base + tier.perClaim * claimCount(claims);
  }

  // 정상납부기간 다음 날부터 센다. 1일부터 시작하는 경우에는 온전한 역월을 센다.
  // 주말·공휴일·노동절 또는 별도 연장에 따른 변경은 실제 통지서로 확인한다.
  function lateDeadline(due, months) {
    const start = addDays(due, 1);
    if (!start) return null;
    return start.endsWith('-01') ? addDays(addMonths(start, months), -1) : addMonths(due, months);
  }
  // 어떤 날(받은 날·공개한 날·등록일 등)부터 몇 개월 뒤 마감. 첫날은 빼고 다음 날부터 센다(특허법 제14조).
  // 그날이 그달 말일이면 끝 달의 말일까지다. 예: 4월 30일 + 3개월 → 7월 31일.
  const periodEnd = (from, months) => lateDeadline(from, months);

  // 마감을 넘겨 추가 납부 기간에 낼 때 붙는 웃돈 비율(%). 지난 달수마다 3%씩, 많아야 18%.
  function lateRate(due, today) {
    if (!parse(due) || !parse(today)) return null;
    if (today <= due) return 0;
    for (let m = 1; m <= 6; m++) if (today <= lateDeadline(due, m)) return m * 3;
    return null; // 추가 납부 기간도 지남
  }

  // 기한 목록 만들기. 입력은 모두 'YYYY-MM-DD' 글자이거나 빈 값.
  function buildDeadlines(c, today) {
    c = validCalendar(c);
    const out = [];
    const add = (id, date, title, what, miss, opt = {}) => {
      if (date) out.push({ id, date, title, what, miss, info: !!opt.info, verify: !!opt.verify });
    };

    if (c.discloseDate && !c.regDate) {
      const limit = periodEnd(c.discloseDate, 12);
      if (!c.filingDate) {
        add('disclose12', limit, '공개 후 12개월: 출원 마감',
          '이날까지 출원하면서 공지예외를 주장해야 합니다.',
          '공개한 내용이 선행기술로 인정되어 거절될 수 있습니다. 적용 가능한 예외를 확인하세요.');
      } else if (c.discloseDate <= c.filingDate && c.filingDate <= limit) {
        // 공개한 뒤 12개월 안에 출원한 경우에만 공지예외 증명 서류가 필요하다.
        add('disclose30', addDays(c.filingDate, 30), '공지예외 증명 서류 제출',
          '출원서에 공지예외를 주장하고, 공개 사실을 증명하는 서류를 출원일부터 30일 안에 냅니다.',
          '공지예외를 인정받지 못할 수 있습니다. 다만 보완 수수료(전자 제출 1만 8천 원)를 내면 보정할 수 있는 기간이나 특허결정을 받은 날부터 3개월 안에 보완할 수 있습니다.');
      }
    }

    if (c.filingDate) {
      const examined = c.noticeDue || c.rejectionDate || c.grantDate || c.regDate;
      if (!examined) {
        add('pay', addDays(c.filingDate, 1), '출원 수수료 납부',
          '접수번호를 받은 다음 날까지 냅니다. 토요일·공휴일·노동절이면 다음 첫 근무일까지입니다.',
          '보정 요구를 받고, 끝내 내지 않으면 출원이 무효가 될 수 있습니다.');
      }
      if (c.provisional && !examined) {
        add('prio12', periodEnd(c.filingDate, 12), '임시명세서: 정식 출원(국내우선권 주장) 마감',
          '앞서 낸 날짜를 이어받아 정식 명세서로 새로 출원하는 길의 마감입니다.',
          '기존 출원의 청구범위 보정 등 가능한 절차와 기한을 확인하세요.');
        add('claims14', periodEnd(c.filingDate, 14), '임시명세서: 청구범위 적어 넣기 마감',
          '청구범위를 갖춘 명세서로 고쳐 냅니다. 선출원이나 제3자의 심사청구 통지가 있으면 더 빨라질 수 있습니다.',
          '기한을 넘기면 출원을 취하한 것으로 볼 수 있습니다.');
      }
      if (c.overseas) {
        add('abroad12', addMonths(c.filingDate, 12), '해외 우선권 주장 출원 기한 예시',
          '입력한 출원일이 최초 출원일이라면 통상 12개월 안에 개별국·지역 출원 또는 PCT 국제출원을 합니다. 실제 우선일을 확인하세요.',
          '날짜를 이어받지 못해 해외에서 권리를 받기 어려워집니다. 나라마다 세부 요건이 다르니 전문가와 상의하세요.');
      }
      if (!c.regDate) {
        add('publish18', periodEnd(c.filingDate, 18), '출원공개 예정',
          '우선권 주장이나 조기공개 등이 없는 경우의 예상 시점입니다. 이미 등록공고된 출원 등은 제외됩니다.', '', { info: true });
      }
      if (!c.examRequested && !examined) {
        add('exam3y', periodEnd(c.filingDate, 36), '심사청구 마감',
          '심사해 달라고 따로 신청합니다. 출원만으로는 심사가 시작되지 않습니다.',
          '출원을 취하한 것으로 봅니다. 기한을 지키지 못한 사유에 따라 회복 신청이 가능한지 바로 확인하세요.');
      }
      if (c.kind === 'utility') {
        add('term20', periodEnd(c.filingDate, 120), '실용신안권 존속기간 끝',
          '실용신안권은 출원일부터 10년이 되는 날까지 유지됩니다.', '', { info: true });
      } else {
        add('term20', periodEnd(c.filingDate, 240), '특허권 존속기간 끝',
          '특허권은 출원일부터 20년이 되는 날까지 유지됩니다.', '', { info: true });
      }
    }

    // 등록결정을 받은 뒤에는 앞 단계(통지서·거절결정) 기한을 더 챙기지 않는다.
    // 통지서 제출기한과 거절결정 가운데 나중 것만 챙긴다(거절결정 뒤 재심사 중 새 통지가 오면 통지가 나중).
    const rejected = rejectedLater(c);
    if (c.noticeDue && !c.regDate && !c.grantDate && !rejected) {
      add('review', addMonths(c.noticeDue, -1), '보정안 리뷰(심사관 면담) 신청 마감',
        '고친 안을 내기 전에 심사관과 면담하는 제도입니다. 특허로에서 신청합니다.',
        '면담 기회가 없어집니다.');
      add('notice', c.noticeDue, '의견서·보정서 제출 마감',
        '통지서에 적힌 날까지 의견서를 내고, 필요한 경우 보정서도 냅니다.',
        '거절결정을 받을 수 있습니다.');
    }

    if (rejected && !c.regDate && !c.grantDate) {
      add('reject3', periodEnd(c.rejectionDate, 3), '거절결정 뒤 대응 마감',
        '재심사 청구, 거절결정 불복심판, 분할출원 가운데 고릅니다. 전문가 상담을 권합니다.',
        '거절이 확정될 수 있습니다. 기간 연장이나 출원 회복 요건을 확인하세요.');
    }

    if (c.grantDate && !c.regDate) {
      const due = periodEnd(c.grantDate, 3);
      // 정상 납부와 추가 납부는 같은 등록료다. 한쪽을 완료하면 다른 쪽에서 재납부를 안내하지 않는다.
      if (c.done?.regfee || !c.done?.['regfee-late']) add('regfee', due, '등록료(첫 3년분) 납부 마감',
        '등록결정문(결정 등본)을 받은 날부터 3개월 안에 냅니다. 납부액이 0원이어도 납부서를 제출하세요.',
        '웃돈을 붙여 내는 추가 납부 기간(6개월)으로 넘어갑니다.');
      if (!c.done?.regfee) add('regfee-late', lateDeadline(due, 6), '등록료 추가 납부 마감',
        '정상 납부기한을 놓친 경우에만 해당합니다. 경과 기간에 따라 3~18%의 가산료가 붙습니다.',
        '출원을 포기한 것으로 볼 수 있습니다. 보전기간과 회복 절차를 바로 확인하세요.');
    }

    // 4년 차부터 해마다 내는 등록료. 냈다고 표시한 해와 추가 납부 기간까지 지난 해는 건너뛴다.
    // allAnnual 이면 앞으로 낼 해를 모두 넣는다(달력 파일용).
    const paid = c.done || {};
    const sched = annualSchedule(c);
    // 추가 납부 기간까지 지난 해 가운데 가장 최근 해를 냈다고 표시하지 않았으면 권리가 사라졌을 수 있다고 알린다.
    const gone = sched.filter(a => a.late < today);
    const lastGone = gone[gone.length - 1];
    // 권리 기간이 이미 끝났으면 더 알리지 않는다.
    const termOver = c.filingDate && today > periodEnd(c.filingDate, (c.kind === 'utility' ? 10 : 20) * 12);
    if (lastGone && !termOver && !sched.some(a => a.n >= lastGone.n && paid[a.id])) {
      add(lastGone.id, lastGone.late, `${lastGone.n}년 차 등록료: 추가 납부 기간까지 지남`,
        '이미 냈다면 "냈음"으로 표시하세요. 내지 않았다면 권리가 사라졌을 수 있습니다.',
        '특허로에서 권리 상태를 바로 확인하세요. 추가 납부 기간이 끝난 날부터 3개월 안이면 등록료의 2배를 내고 회복을 신청할 수 있습니다.');
    }
    for (const a of sched) {
      if (paid[a.id] || a.late < today) continue;
      add(a.id, a.due, `${a.n}년 차 등록료(연차료) 납부 마감`,
        '4년 차부터는 해마다 그 전해 안에 냅니다. 이후에도 해마다 같은 날 무렵 돌아옵니다.',
        '마감 후 6개월까지는 3~18%의 가산료를 더해 낼 수 있습니다. 이후에는 권리가 소멸될 수 있으니 회복 절차를 확인하세요.');
      if (!c.allAnnual) break;
    }

    out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return out.map(d => ({ ...d, left: daysBetween(today, d.date) }));
  }

  // 등록 뒤 해마다 내는 등록료(연차료) 일정. 4년 차부터 권리가 끝나는 해까지.
  // n년 차 분은 설정등록일부터 (n-1)년이 되는 날까지 낸다. 추가 납부 기간은 그 뒤 6개월.
  function annualSchedule(c) {
    if (!parse(c.regDate) || (c.filingDate && (!parse(c.filingDate) || c.regDate < c.filingDate))) return [];
    const years = c.kind === 'utility' ? 10 : 20;
    const end = c.filingDate ? periodEnd(c.filingDate, years * 12) : null;
    const out = [];
    for (let n = 4; n <= years; n++) {
      // 연차료는 '설정등록일에 해당하는 날'이 기준이라 같은 날짜로 센다(2월 28일 등록 → 윤년에도 2월 28일).
      const due = addMonths(c.regDate, (n - 1) * 12);
      if (!due || (end && due > end)) break;
      out.push({ n, id: 'annual-' + n, due, late: lateDeadline(due, 6) });
    }
    return out;
  }

  // 견적 하나의 예상 총액. 거절이유 대응은 한 번 있다고 보고 더한다.
  function quoteTotal(q) {
    const num = v => Math.max(0, Number(String(v == null ? '' : v).replace(/[^\d.]/g, '')) || 0);
    return num(q.draft) + num(q.reply) + num(q.success) + num(q.etc);
  }

  // 달력 파일(.ics) 만들기. 휴대전화·컴퓨터 달력에 넣으면 30일 전과 7일 전에 알려 준다.
  function buildIcs(deadlines, stamp, caseId = '') {
    const esc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const ymd = s => s.replace(/-/g, '');
    const prefix = caseId === '' || caseId == null ? '' : encodeURIComponent(String(caseId)) + '-';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//혼자 특허 길잡이//KO', 'CALSCALE:GREGORIAN'];
    deadlines.forEach(d => {
      const end = addDays(d.date, 1);
      if (!end) return;
      lines.push('BEGIN:VEVENT',
        `UID:${prefix}${encodeURIComponent(d.id)}-${ymd(d.date)}@patent-guide`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd(d.date)}`,
        `DTEND;VALUE=DATE:${ymd(end)}`,
        `SUMMARY:${esc('[특허] ' + d.title)}`,
        `DESCRIPTION:${esc(d.what + (d.miss ? '\n놓치면: ' + d.miss : ''))}`);
      if (!d.info) {
        [30, 7].forEach(n => lines.push('BEGIN:VALARM', 'ACTION:DISPLAY',
          `DESCRIPTION:${esc(d.title + ' ' + n + '일 전')}`, `TRIGGER:-P${n}D`, 'END:VALARM'));
      }
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  // 조건에 맞는 공공 지원 찾기.
  function findSupport(p) {
    const age = Number(p.age) || 0;
    const list = [];
    const push = (title, body, contact, level, verify) => list.push({ title, body, contact, level, verify: !!verify });

    if (p.vulnerable || (age >= 6 && age <= 18)) {
      push('수수료 면제', '등록 장애인, 의료급여 수급자, 국가유공자와 그 가족, 6~18세, 초·중·고 재학생, 복무 중인 사병 등은 출원료·심사청구료·첫 3년분 등록료가 권리별·절차별로 연 5건까지 면제됩니다. 심사청구료 면제는 한 출원당 30항까지입니다. 발명자와 출원인이 같은 경우에 해당하며 감면 사유와 필요한 증빙을 제출하세요.', '감면 문의 042-481-8756', 'match');
    } else if ((age >= 19 && age <= 29) || age >= 65) {
      push('수수료 85% 감면', '만 19세 이상 29세 이하, 만 65세 이상인 개인은 출원료·심사청구료·첫 3년분 등록료를 85% 감면받습니다. 발명자와 출원인이 같은 사람일 때만 해당하고, 출원서에 감면 사유를 적어야 합니다.', '감면 문의 042-481-8756', 'match');
    } else {
      push('수수료 70% 감면', '개인은 출원료·심사청구료·첫 3년분 등록료를 70% 감면받습니다. 발명자와 출원인이 같은 사람일 때만 해당하고, 출원서에 감면 사유를 적어야 합니다.', '감면 문의 042-481-8756', 'match');
    }

    push('특허고객상담센터', '절차와 전자출원을 물어볼 수 있고, 화면을 함께 보며 오류를 풀어 주는 원격 지원도 합니다.', '1544-8080 (평일 9~18시, 유료 통화)', 'match');

    if (p.vulnerable || p.smallBiz) {
      push('공익변리사 특허상담센터', '무료 상담과 명세서·도면·의견서·보정서 작성 지원을 받을 수 있는 대상일 가능성이 큽니다. 전화로 자격을 확인하세요.', '02-6006-4300 (서울 강남구 테헤란로 131 한국지식재산센터 6층)', 'match');
    } else {
      push('공익변리사 특허상담센터', '공식 안내의 대상은 소기업·장애인·기초생활 수급자 등입니다. 일반 개인이 상담을 받을 수 있는지는 전화로 확인이 필요합니다.', '02-6006-4300', 'maybe', true);
    }

    if (p.founder) {
      push('지역지식재산센터 "IP 디딤돌"', '예비창업자의 아이디어를 다듬고 출원 비용을 170만 원 이내에서 80%까지 지원합니다. 1~11월 선착순입니다.', '1661-1900', 'match');
      if (age > 0 && age <= 39) {
        push('초고속심사 (예비청년창업자)', '창업 지원 사업에 뽑혀 실제 지원을 받은 만 39세 이하 개인은 약 1개월 수준의 초고속심사를 신청할 수 있다고 알려져 있습니다.', '지식재산처 우선심사 안내에서 확인', 'maybe', true);
      }
    }

    if (p.gotNotice) {
      push('보정안 리뷰 (심사관 면담)', '거절이유 통지를 받았다면, 고친 안을 내기 전에 심사관과 면담할 수 있습니다. 제출기간이 끝나기 1개월 전까지 특허로에서 신청합니다.', '특허로에서 신청', 'match');
    }

    push('무료 교육', '국가지식재산교육포털에서 무료 온라인 강의를 들을 수 있습니다.', 'www.ipacademy.net', 'match');
    return list;
  }

  return { periodEnd, validCalendar, rejectedLater, cut10, addMonths, addDays, daysBetween, todayStr, calcFee, buildDeadlines, buildIcs, findSupport, annualSchedule, quoteTotal, yearlyFee, lateRate, ageOn, suggestRate, stageOf };
})();

if (typeof module !== 'undefined') module.exports = LOGIC;

// 검색 기능은 실제 발명 원고를 참조하지 않는다. 조회와 파일 처리는 사용자가 선택한 자료로 한정한다.
const PATENT_SEARCH = (function searchModule() {
  const offices = {world:'전 세계',KR:'한국', foreign:'해외 전체',US:'미국',EP:'유럽특허청',JP:'일본',CN:'중국',WO:'PCT 국제공개', DE:'독일',GB:'영국',CA:'캐나다',AU:'호주'};
  // 자동 번역기를 사용하지 않는다. 인식할 수 없는 검색어는 생략하지 않고 사용자에게 표시한다.
  const dictionary = {
    '카메라':'camera','카메라렌즈':'camera lens','렌즈':'lens','유리':'glass','광학':'optical','조리개':'aperture','장치':'device','필터':'filter',
    '김치':'kimchi|kimchee','냉장고':'refrigerator','김치냉장고':'kimchi refrigerator|kimchee refrigerator','식품':'food','식품포장':'food packaging',
    '발효':'fermentation|fermented','유산균':'lactic acid bacteria|lactobacillus','용기':'container','저장':'storage','제조':'production|manufacturing','방법':'method',
    '포장':'packaging|package','살균':'sterilization','건조':'drying','건조기':'dryer','음료':'beverage','커피':'coffee','단백질':'protein','온도':'temperature',
    '배터리':'battery','전지':'battery','이차전지':'secondary battery','리튬':'lithium','리튬이온':'lithium ion','충전':'charging','반도체':'semiconductor','디스플레이':'display',
    '이미지':'image','영상':'image|video','센서':'sensor','인공지능':'artificial intelligence','딥러닝':'deep learning','머신러닝':'machine learning','로봇':'robot','의료':'medical',
    '자동차':'vehicle','전기차':'electric vehicle','자율주행':'autonomous driving','태양광':'solar','재활용':'recycling','플라스틱':'plastic','통신':'communication','무선':'wireless',
    '삼성':'samsung','삼성전자':'samsung electronics','엘지':'LG','엘지전자':'LG electronics','현대':'hyundai','애플':'apple','구글':'google','소니':'sony'
  };
  const compact = s => String(s || '').toUpperCase().replace(/[\s./-]/g,'');
  const clean = s => String(s || '').normalize('NFKC').replace(/\s+/g,' ').trim();
  const isNumber = q => /^(?:[A-Z]{2})?(?:RE|D|PP)?\d{5,16}(?:[A-Z]\d{0,2})?$/.test(compact(q));
  const mode = ({q,field}) => field === 'all' && isNumber(q) ? 'number' : field;
  const officeOK = (code, office) => office === 'world' || (office === 'foreign' ? code !== 'KR' : code === office);
  const normalized = text => clean(text).toLowerCase().replace(/[\s.,;:/_()-]/g,'');
  function tokens(q) {
    return clean(q).toLowerCase().split(/\s+/).filter(Boolean).map(t => {
      const variants = Object.hasOwn(dictionary,t) ? dictionary[t].split('|') : [];
      return {raw:t, words:variants.length ? variants : [t]};
    });
  }
  function numbers(q) {
    const n = compact(q);
    const variants = [n];
    if (/^(10|20)(19|20)\d{9}$/.test(n)) variants.push('KR'+n.slice(2));
    if (/^(10|20)\d{7}$/.test(n)) variants.push('KR'+n);
    return variants;
  }
  function filter(rows, params) {
    const {office,q} = params;
    const field = mode(params);
    const groups = tokens(q);
    return rows.filter(row => {
      if (!officeOK(row.country, office)) return false;
      if (!q) return true;
      if (field === 'number') return numbers(q).some(id => id && compact(row.id).includes(id));
      const content = field === 'text' ? [row.title,row.tags] : field === 'all' ?
        [row.title,row.id,row.assignee,row.inventor,row.tags] : [row[field]];
      const value = normalized(content.join(' '));
      return groups.every(({raw,words}) => [raw,...words].some(term => normalized(term) && value.includes(normalized(term))));
    });
  }
  function archiveQuery(params) {
    const {office,q} = params, field = mode(params);
    const parts = ['SRC:PAT'];
    if (office === 'foreign') parts.push('NOT EXT_ID:KR*');
    else if (office !== 'world' && Object.hasOwn(offices,office)) parts.push('EXT_ID:'+office+'*');
    if (!q) return {error:'키워드, 출원인 또는 문헌번호를 입력하세요.'};
    if (field === 'number') {
      let n = compact(q);
      if (!isNumber(q)) return {error:'공개·등록 문헌번호를 확인하세요. 예) KR20070062844'};
      if (numbers(q).length > 1) n = numbers(q)[1];
      if (/^\d+$/.test(n) && office.length === 2) n = office+n;
      if (!/^[A-Z]{2}/.test(n)) return {error:'문헌번호 앞에 국가 코드를 붙이거나 발행국을 선택하세요.'};
      const base = n.replace(/(\d)[A-Z]\d{0,2}$/, '$1');
      const options = [...new Set([n,base,base+'B',base+'A'])];
      parts.push('('+options.map(x=>'EXT_ID:'+x).join(' OR ')+')');
      return {query:parts.join(' AND '),terms:n};
    }
    const fields = {all:['TITLE_ABS','AFF','AUTH'],text:['TITLE_ABS'],assignee:['AFF'],inventor:['AUTH']}[field];
    const groups = tokens(q);
    if (groups.length > 12 || !groups.length) return {error:'과거 공보 조회는 핵심 단어 1~12개로 검색하세요.'};
    for (const {words} of groups) {
      if (words.some(t=>!/[a-z0-9]/i.test(t) || /[^\x20-\x7E]/.test(t))) {
        return {error:'이 검색어의 영문 대응어가 없습니다. 과거 공보는 영문으로 바꿔 검색하거나 Google Patents에서 원래 검색어로 찾아보세요.'};
      }
      const quote = w => '"'+w.replace(/[^a-z0-9 ]/gi,' ').trim()+'"';
      parts.push('('+words.flatMap(w=>fields.map(f=>f+':'+quote(w))).join(' OR ')+')');
    }
    return {query:parts.join(' AND '),terms:groups.map(g=>g.words.join(' / ')).join(' · ')};
  }
  function google(params) {
    const {q,office} = params;
    const uri = new URL('https://patents.google.com/');
    if (!q) return uri.href;
    const field = mode(params);
    const key = {assignee:'assignee',inventor:'inventor'}[field] || 'q';
    uri.searchParams.set(key,field === 'number' && isNumber(q) ? numbers(q).at(-1) : q);
    if (office === 'foreign') uri.searchParams.set('q',((uri.searchParams.get('q') || '')+' -country:KR').trim());
    else if (office.length === 2) uri.searchParams.set('country',office);
    return uri.href;
  }
  function epo(params) {
    const {q,office} = params, field = mode(params);
    const uri = new URL('https://worldwide.espacenet.com/patent/search');
    if (!q) return uri.href;
    const eng = tokens(q).map(t=>t.words[0]).join(' ').replace(/["\\]/g,' ');
    const family = {assignee:'pa',inventor:'in',text:'ta',all:'nxt'}[field] || 'nxt';
    const query = field === 'number' && isNumber(q) ? 'pn='+numbers(q).at(-1) : `${family}="${eng}"`;
    const territory = office === 'foreign' ? ' NOT pn=KR' : office.length === 2 ? ' AND pn='+office : '';
    uri.searchParams.set('q',query+territory);
    return uri.href;
  }

  const $ = id => document.getElementById(id);
  const icon = key => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${key}"/></svg>`;
  const safe = value => String(value ?? '').replace(/[&<>"']/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
  const number = n => Number(n).toLocaleString('ko-KR');
  const external = (href,title) => `<a href="${safe(href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${safe(title)} ${icon('external')}</a>`;
  const saveKey = 'patent-guide-references-v1';
  const pageSize = 8;
  let library = [], imported = [], active = 'local', query = {office:'world',field:'all',q:''};
  let page = 0, current = [], remoteRows = [], cursor = '', controller, generation = 0, storageError = false;
  function formData() {
    return {q:clean($('findQuery').value),office:$('findOffice').value,field:$('findField').value};
  }
  function externalPane() {
    const data = formData();
    $('outsideLinks').innerHTML = external(google(data),'Google Patents') + external(epo(data),'Espacenet');
    $('quickExternal').innerHTML = '<b>최신 공보</b>' + external(google(data),'Google Patents') + external(epo(data),'Espacenet');
    $('copyPatentQuery').disabled = !data.q;
    $('copyFeedback').textContent = '';
  }
  function card(row,index) {
    const saved = library.some(v=>v.id === row.id);
    const origin = row.origin === 'archive' ? 'Europe PMC' : row.origin === 'csv' ? '불러온 파일' : '예시 문헌';
    const date = row.date ? String(row.date).replaceAll('-','. ') : '';
    const link = row.origin === 'archive' ? 'https://europepmc.org/article/PAT/'+encodeURIComponent(row.id) :
      'https://patents.google.com/patent/'+encodeURIComponent(row.id)+'/ko';
    const meta = [row.assignee, row.inventor && `발명자 ${row.inventor}`].filter(Boolean);
    return `<article class="doc-card">
      <div class="doc-top"><span class="office-code">${safe(row.country)}</span><b>${safe(row.id)}</b><span>${safe(date)}</span><span class="origin">${origin}</span>
      <button data-save="${index}" class="save-doc" aria-pressed="${saved}" aria-label="${safe(row.id)} ${saved ? '저장 취소' : '저장'}">${icon('bookmark')}<span>${saved ? '저장됨':'저장'}</span></button></div>
      <h3>${external(link,row.title || row.id)}</h3>
      ${meta.length ? `<p class="doc-meta">${safe(meta.join(' · '))}</p>`:''}
      ${row.abstract ? `<details><summary>영문 초록 보기</summary><p>${safe(row.abstract)}</p></details>`:''}
      <div class="doc-foot">${row.origin === 'archive' ? external(google({q:row.id,office:'world',field:'number'}),'Google에서 번호 확인') : external(epo({q:row.id,office:'world',field:'number'}),'Espacenet에서 확인')}
      <button data-review-doc="${index}">발명 자료에 추가</button><button data-copy="${index}">번호 복사</button><span role="status"></span></div></article>`;
  }
  const validDoc = r=>r && /^[A-Z]{2}[0-9A-Z]{3,26}$/.test(r.id) && typeof r.title === 'string' && typeof r.country === 'string';
  function counts() {
    $('savedCount').textContent = library.length;
    $('localCount').textContent = uniqueRows().length;
    $('clearImported').hidden = !imported.length;
    $('importFilter').hidden = !imported.length || active !== 'local';
  }
  function uniqueRows() {
    if (imported.length && $('onlyImported').checked) return imported;
    return [...new Map([...PATENT_SAMPLES,...imported].map(row=>[row.id,row])).values()];
  }
  function notifyStorage() {
    $('findStorageError').hidden = !storageError;
  }
  function resultList(rows,offset=0) {
    current = rows;
    $('findResults').innerHTML = rows.map((r,i)=>card(r,i+offset)).join('');
  }
  function empty(text) {
    $('findResults').innerHTML = `<div class="empty-find">${icon('search')}<b>${safe(text)}</b><p>자료마다 수록 범위가 다릅니다. 검색 결과가 없어도 발명의 신규성이 확인되지는 않습니다.</p>
      ${external(google(query),'Google Patents에서 더 찾기')}</div>`;
  }
  function localResults() {
    const saved = active === 'saved';
    const entries = saved ? library : uniqueRows();
    const matches = filter(entries,query);
    if (!saved) matches.sort((a,b)=>(b.origin === 'csv')-(a.origin === 'csv') || String(b.date).localeCompare(String(a.date)));
    const pages = Math.ceil(matches.length/pageSize);
    page = Math.min(page,Math.max(0,pages-1));
    const info = saved ? '이 브라우저에 저장된 관심 문헌입니다. "전체 저장" 파일에는 들어가지 않습니다.' :
      entries === imported ? `불러온 파일의 문헌 ${number(entries.length)}건에서 검색합니다.` :
      imported.length ? `예시와 파일에서 중복 번호를 제외한 문헌 ${number(entries.length)}건을 검색합니다.` :
      `앱에 담긴 예시 문헌 ${PATENT_SAMPLES.length}건에서 검색합니다. 더 많은 공보는 온라인으로 조회하세요.`;
    $('findInfo').innerHTML = `<div class="find-summary"><b>${saved ? '저장한 문헌' : '앱 검색 결과'} ${number(matches.length)}건</b>
      ${query.q ? `<span>“${safe(query.q)}”</span>`:''}</div><p>${info}</p>`+
      (saved ? '' : `<button data-archive="run" class="remote-call">${icon('search')}과거 공보 온라인 조회 <span>유럽 공개 자료 모음(Europe PMC) · 2012년까지 일부</span>${icon('next')}</button>`);
    resultList(matches.slice(page*pageSize,(page+1)*pageSize));
    if (!matches.length) empty(saved && !entries.length ? '아직 저장한 문헌이 없습니다.' : '이 목록에서 일치하는 문헌을 찾지 못했습니다.');
    $('findPaging').innerHTML = pages > 1 ? `<button data-page="-1" ${page ? '' : 'disabled'}>이전</button><span>${page+1} / ${pages}</span><button data-page="1" ${page+1<pages ? '' : 'disabled'}>다음</button>`:'';
  }
  function convertRemote(row) {
    const details = row.patentDetails || {};
    return {origin:'archive',id:row.id,title:clean(row.title || '') || '제목 미수록',date:row.pubYear || '',
      country:details.countryCode || String(row.id).slice(0,2),assignee:row.affiliation || '',inventor:row.authorString || '',
      abstract:String(row.abstractText || '').replace(/<[^>]*>/g,' ').slice(0,7000)};
  }
  async function remote(more=false) {
    const req = archiveQuery(query), token = ++generation;
    if (controller) controller.abort();
    const head = `<p class="archive-note">Europe PMC에 수록된 2012년까지의 일부 특허입니다. 영어 제목·초록과 서지 정보를 조회합니다. 최근 공보는 Google Patents 또는 공식 검색창에서 확인하세요.</p>`;
    const info = $('findInfo'), paging = $('findPaging');
    if (!more) { remoteRows = []; cursor = ''; resultList([]); }
    paging.innerHTML = '';
    if (req.error) {
      info.innerHTML = head + `<div class="find-hint">${safe(req.error)}</div>`;
      if (!query.q) $('findQuery').focus();
      return;
    }
    const source = `조회어 ${safe(req.terms)} · ${offices[query.office]}`;
    info.innerHTML = `<div class="find-summary"><b>공보 조회 중…</b></div>${head}<p>${source}</p>`;
    const request = new AbortController();
    controller = request;
    const timeout = setTimeout(()=>request.abort(),16000);
    try {
      const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
      url.search = new URLSearchParams({query:req.query,format:'json',resultType:'core',pageSize:String(pageSize),cursorMark:cursor || '*'});
      const response = await fetch(url,{signal:request.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if (!response.ok) throw new Error('API');
      const data = await response.json();
      if (generation !== token) return;
      if (!Array.isArray(data.resultList?.result) || !Number.isFinite(data.hitCount)) throw new Error('API');
      const next = data.resultList.result.filter(r=>r.source==='PAT').map(convertRemote).filter(validDoc);
      remoteRows = [...new Map([...remoteRows,...next].map(r=>[r.id,r])).values()];
      cursor = data.resultList.result.length && data.nextCursorMark !== cursor ? data.nextCursorMark : '';
      info.innerHTML = `<div class="find-summary"><b>과거 공보 ${number(data.hitCount)}건</b><span>${source}</span></div>${head}`;
      resultList(remoteRows);
      if (!remoteRows.length) empty('이 자료에서 일치하는 공보를 찾지 못했습니다.');
      if (cursor && remoteRows.length<data.hitCount) paging.innerHTML = '<button data-archive="more">공보 더 보기</button>';
    } catch (e) {
      if (generation !== token) return;
      info.innerHTML = head + '<div class="find-hint">과거 공보 서버에 연결하지 못했습니다. 인터넷 연결을 확인하거나 공식 검색창을 이용하세요.</div>';
      paging.innerHTML = `<button data-archive="${more ? 'more' : 'run'}">다시 조회</button>`;
    } finally {clearTimeout(timeout);}
  }
  function run(collection) {
    generation++;
    if (controller) controller.abort();
    active = collection;
    page = 0;
    query = formData();
    counts();
    externalPane();
    document.querySelectorAll('#search [data-collection]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.collection === active));
    $('findQuery').placeholder = active === 'archive' ? '영문 키워드, 출원인 또는 문헌번호' : '기술명, 출원인 또는 공개번호';
    $('patentSearch').querySelector('button').innerHTML = icon('search')+(active==='archive'?'온라인 조회':'검색');
    if (active === 'archive') remote();
    else localResults();
  }
  async function copy(text,output) {
    try {
      await navigator.clipboard.writeText(text);
      output.textContent = '복사했습니다.';
    } catch {
      const input = document.createElement('input');
      input.readOnly = true; input.value = text; input.setAttribute('aria-label','복사할 내용');
      output.replaceChildren('선택한 내용을 복사하세요.',input);
      input.select();
    }
  }
  function reset(q='',office='world') {
    $('findQuery').value = q;
    $('findOffice').value = office;
    $('findField').value = 'all';
    run('local');
  }
  function build({show}) {
    const options = Object.entries(offices).map(([k,name])=>`<option value="${k}">${name}</option>`).join('');
    $('homeOffice').innerHTML = $('findOffice').innerHTML = options;
    const status = document.createElement('p');
    status.id='findStorageError'; status.setAttribute('role','alert');
    status.textContent='브라우저 저장 공간에 접근할 수 없습니다. 변경 사항은 현재 화면에서만 유지됩니다.';
    $('findInfo').before(status);
    try {
      const records = JSON.parse(localStorage.getItem(saveKey)||'[]');
      if (Array.isArray(records)) library=records.filter(validDoc);
    } catch {storageError=true;}
    notifyStorage();
    $('officialOffices').innerHTML = [
      ['한국 · KIPRIS','https://www.kipris.or.kr/khome/search/searchResult.do?tab=patent'],
      ['국제 · PATENTSCOPE','https://patentscope.wipo.int/search/en/search.jsf'],
      ['미국 · USPTO','https://ppubs.uspto.gov/basic/'],
      ['일본 · J-PlatPat','https://www.j-platpat.inpit.go.jp/p0000']
    ].map(([name,url])=>external(url,name)).join('');
    $('homeFind').addEventListener('submit',e=>{
      e.preventDefault();
      reset($('homeQuery').value,$('homeOffice').value);
      show('search');
      if (!query.q) $('findQuery').focus({preventScroll:true});
    });
    $('patentSearch').addEventListener('submit',e=>{ e.preventDefault();run(active); });
    $('patentSearch').addEventListener('input',externalPane);
    $('patentSearch').addEventListener('change',e=>{
      if (e.target.tagName === 'SELECT' && active !== 'archive') run(active);
    });
    $('findReset').addEventListener('click',()=>reset());
    $('copyPatentQuery').addEventListener('click',()=>copy(formData().q,$('copyFeedback')));
    $('importDocs').addEventListener('click',()=>$('documentFile').click());
    $('documentFile').addEventListener('change',async e=>{
      const file=e.target.files[0];
      if(!file)return;
      e.target.value='';
      $('importState').textContent='파일을 읽고 있습니다.';
      try {
        const rows=await PATENT_IMPORT.read(file);
        imported=rows.map(row=>({...row,origin:'csv'}));
        $('onlyImported').checked = true;
        $('importState').textContent=number(imported.length)+'건을 불러왔습니다. 중복과 인식할 수 없는 행은 제외합니다.';
        reset();
        $('importFilter').scrollIntoView({block:'center'});
      } catch (err) { $('importState').textContent=err.message; }
    });
    $('onlyImported').addEventListener('change',()=>run('local'));
    $('clearImported').addEventListener('click',()=>{imported=[];$('onlyImported').checked=false;$('importState').textContent='불러온 목록을 비웠습니다.';run('local');});
    $('search').addEventListener('click',e=>{
      const button=e.target.closest('button');
      if (!button) return;
      const d=button.dataset;
      if (d.example) reset(d.example, $('findOffice').value);
      if (d.collection) run(d.collection);
      if (d.archive === 'run') run('archive');
      if (d.archive === 'more') remote(true);
      if (d.page) { page+=Number(d.page); localResults(); $('findInfo').scrollIntoView({block:'start'}); }
      if (d.copy!=null) copy(current[+d.copy].id,button.nextElementSibling);
      if(d.reviewDoc!=null) {
        const output=button.parentElement.querySelector('[role=status]');
        output.textContent=REVIEW_UI.addPatent(current[+d.reviewDoc]);
      }
      if (d.save!=null) {
        const row=current[+d.save], exists=library.some(v=>v.id===row.id);
        if (exists) library=library.filter(v=>v.id!==row.id);
        else library.unshift({...row,abstract:''});
        try {localStorage.setItem(saveKey,JSON.stringify(library));storageError=false;} catch {storageError=true;}
        notifyStorage();
        counts();
        if(active==='saved')localResults();
        else {
          button.setAttribute('aria-pressed',String(!exists));
          button.setAttribute('aria-label',row.id+(exists?' 저장':' 저장 취소'));
          button.querySelector('span').textContent=exists?'저장':'저장됨';
        }
      }
    });
    run('local');
  }
  return {build,filter,archiveQuery,google,epo,convertRemote,searchLocal:q=>reset(q)};
})();
if (typeof module !== 'undefined') module.exports = PATENT_SEARCH;

// 단일 발명 안의 자료, 검토 결과, 명세서의 이전 버전을 연결한다.
const REVIEW_UI=(()=>{
  const R=REVIEW, $=id=>document.getElementById('rv'+id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=k=>`<svg class="ui-icon" aria-hidden="true"><use href="#i-${k}"/></svg>`;
  const fmt=n=>Number(n).toLocaleString('ko-KR');
  const date=t=>new Date(t).toLocaleString('ko-KR',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  const opt=(v,k)=>`<option ${v===k?'selected':''}>${esc(v)}</option>`;
  const options=k=>R.kinds.map(v=>opt(v,k)).join('');
  const sample='김치가 익을 때 생기는 가스로 뚜껑이 부푸는 문제를 해결하기 위해, 압력이 높아지면 밸브가 열려 가스를 배출하는 김치 보관 용기';
  let ctx,show,root,tab='analysis',current='',timer,aborter,editingDoc,aiInput;
  const book=()=>ctx.state.review;
  const find=(type,id)=>book()[type].find(x=>x.id===id);
  function notice(msg,bad=false) {
    const box=$('Notice');
    box.hidden=!msg; box.classList.toggle('rv-bad',bad);
    box.textContent=msg;
  }
  function transaction(fn) {
    const b=book(), old={...b,docs:b.docs.slice(),runs:b.runs.slice(),versions:b.versions.slice()};
    const previous=ctx.state.spec,log=ctx.state.editLog.slice();
    try {
      fn(b);
      if(!R.valid(b))throw Error('자료 크기나 형식을 확인하세요. 자료는 발명당 80건까지 보관합니다.');
      if(!ctx.save())throw Error('변경 사항을 저장하지 못했습니다. 백업한 뒤 저장 공간과 다른 탭을 확인하세요.');
      return true;
    } catch(e) {
      Object.assign(b,old);ctx.state.spec=previous;ctx.state.editLog=log;
      notice(e.message,true);return false;
    }
  }
  function updateCounts() {
    $('CountD').textContent=book().docs.length;
    $('CountH').textContent=book().runs.length+book().versions.length;
    $('Case').textContent=ctx.caseName();
    $('Chars').textContent=fmt(book().idea.length)+' / 10,000';
  }
  function choose(name) {tab=['analysis','docs','history'].includes(name)?name:'analysis';}
  function navigate(name) {choose(name);notice('');shown();window.scrollTo(0,0);}
  function shown() {
    updateCounts();
    for(const t of ['analysis','docs','history']){
      $('_'+t).hidden=tab!==t;
      root.querySelector('[data-rv-tab="'+t+'"]').setAttribute('aria-pressed',tab===t);
    }
    if(tab==='analysis'){
      $('Idea').value=book().idea;
      sources();results();
    } else if(tab==='docs')documents();
    else historyList();
  }
  function sources() {
    const spec=ctx.state.spec, docs=book().docs;
    const total=SPEC_FIELDS.filter(f=>String(spec[f.id]||'').trim()).length;
    const count=spec.claims.filter(c=>c.text?.trim()).length;
    $('Spec').innerHTML=`<b>${esc(spec.title||'현재 명세서')}</b><span>${total||count?'작성 항목 '+total+'개 · 청구항 '+count+'개':'작성 전 · 설명 한 줄로 시작할 수 있어요'}</span>`;
    $('Picks').innerHTML=docs.map(d=>`<label><input data-pick="${d.id}" type="checkbox" ${d.selected?'checked':''}><span><b>${esc(d.name)}</b><small>${esc(d.kind)} · ${fmt(d.text.length)}자</small></span></label>`).join('');
    $('Selected').textContent=docs.filter(d=>d.selected).length+'건 선택';
  }
  function setIdea(value) {
    book().idea=value;
    updateCounts();
    clearTimeout(timer);timer=setTimeout(()=>ctx.save(),350);
  }
  function input() {
    const v={idea:book().idea.trim(),spec:R.snapshot(ctx.state.spec),documents:book().docs.filter(d=>d.selected).map(d=>({kind:d.kind,name:d.name,patent:d.patent||'',text:d.text}))};
    if(!v.idea&&!R.content(v.spec)&&!v.documents.length) {
      notice('발명 설명을 한 줄 적거나 분석할 자료를 추가하세요.',true);$('Idea').focus();return null;
    }
    return v;
  }
  function saveRun(v,report,method) {
    const row={...R.stamp(),idea:v.idea,documents:v.documents.map(d=>d.name),method,report};
    if(!transaction(b=>{b.runs.unshift(row);b.runs.length=Math.min(12,b.runs.length);}))return false;
    current=row.id;choose('analysis');shown();notice('');
    requestAnimationFrame(()=>$('Result').scrollIntoView({block:'start'}));
    return true;
  }
  function analyze() {
    const v=input(); if(!v)return;
    try {saveRun(v,R.local(v),'기기 내 점검');} catch(e){notice('분석하지 못했습니다. '+e.message,true);}
  }
  function selectedRun() {return find('runs',current)||book().runs[0];}
  function results() {
    const row=selectedRun();
    $('Guide').hidden=!!row;
    $('Result').hidden=!row;
    if(!row){$('Result').replaceChildren();return;}
    const r=row.report, orig=ctx.state.spec;
    $('Result').innerHTML=`
    <div class="rv-bar"><div><p class="rv-tag">${esc(row.method)} · ${date(row.at)}</p><h2>분석 결과</h2></div><button data-rv="download" class="rv-secondary">결과 저장 (.txt)</button></div>
    <p class="rv-summary">${esc(r.summary)}</p>
    <div class="rv-keywords">${r.keywords.map((k,i)=>`<button data-keyword="${i}" title="앱에서 특허 검색">${icon('search')}${esc(k)}</button>`).join('')}</div>
    <details class="rv-origin"><summary>분석한 설명과 자료 ${row.documents.length}건</summary><p>${esc(row.idea||'입력한 설명 없음')}</p>${row.documents.map(n=>`<div>${esc(n)}</div>`).join('')}${row.idea?'<button class="rv-link" data-rv="loadIdea">이 설명 다시 쓰기</button>':''}</details>
    <div class="rv-bar rv-line"><h3>명세서 수정안 <span>${r.edits.length}</span></h3><button class="rv-link" data-goto="write">명세서 보기 ${icon('next')}</button></div>
    ${r.edits.length?`<p class="rv-help">원문과 제안을 비교하고 반영할 항목만 선택하세요. 적용 전 버전은 자동으로 보관합니다.</p>
      <div class="rv-proposals">${r.edits.map((e,i)=>{
        const match=R.applicable(orig,e),done=R.read(orig,e.field)===e.after;
        return `<label class="rv-edit ${match?'':'rv-locked'}">
          <span class="rv-editname"><input type="checkbox" data-edit="${i}" ${match?'':'disabled'}><b>${esc(R.label(e.field))}</b>${match?'':`<small>${done?'반영됨':'원문이 바뀌어 재분석 필요'}</small>`}</span>
          <span class="rv-compare"><span><small>분석 당시 원문</small>${esc(e.before||'작성 전')}</span><span><small>수정 제안</small>${esc(e.after)}</span></span>
          <span class="rv-reason">${esc(e.reason)}</span></label>`;
      }).join('')}</div>
      <div class="rv-buttons rv-apply"><button class="rv-link" data-rv="selectAll">적용 가능한 항목 모두 선택</button><button class="rv-main" id="rvApply" data-rv="apply" disabled>선택한 수정안 적용</button></div>`:
      '<p class="rv-help">바로 반영할 수정안이 없습니다. 아래 질문에 답하거나 명세서 본문을 더 작성해 보세요.</p>'}
    <div class="rv-line"><h3>확인할 내용 <span>${r.issues.length}</span></h3>
    ${r.issues.map(q=>`<div class="rv-issue"><span class="rv-level rv-${q.severity}">${({error:'오류',warn:'확인',tip:'제안'})[q.severity]}</span><div><b>${esc(q.label)}</b><p>${esc(q.detail)}</p></div></div>`).join('')||'<p>이 자료에서 추가로 발견한 항목이 없습니다.</p>'}</div>
    ${r.questions.length?`<div class="rv-line"><h3>더 알려 주세요</h3><p class="rv-help">질문을 누르면 설명란에 추가됩니다. 답을 적고 다시 분석하세요.</p>
      ${r.questions.map((q,i)=>`<button class="rv-question" data-question="${i}"><span>${i+1}</span> ${esc(q)} ${icon('write')}</button>`).join('')}</div>`:''}
    <p class="rv-help rv-line">제안은 검토용입니다. 등록 가능성과 권리 범위는 판단하지 않습니다. 출원 후에는 원출원에 없던 내용을 추가하지 않도록 주의하세요.</p>`;
    updateSelection();
  }
  function checked(){return [...root.querySelectorAll('[data-edit]:checked:not(:disabled)')];}
  function updateSelection(){
    if(!$('Apply'))return;
    const n=checked().length;
    $('Apply').disabled=!n;
    $('Apply').textContent=n?n+'건 명세서에 적용':'선택한 수정안 적용';
    const toggle=root.querySelector('[data-rv=selectAll]');
    toggle.disabled=!root.querySelector('[data-edit]:not(:disabled)');
    toggle.textContent=n&&!root.querySelector('[data-edit]:not(:checked):not(:disabled)')?'선택 해제':'적용 가능한 항목 모두 선택';
  }
  function changeSpec(next,label) {
    if(!transaction(b=>{
      R.addVersion(b,ctx.state.spec,label,true);
      ctx.state.spec=R.snapshot(next);
      ctx.state.editLog.push({t:new Date().toLocaleString('ko-KR'),f:label.replace(/ 전$/,''),n:EXPORT.toText(next).length});
      ctx.state.editLog=ctx.state.editLog.slice(-300);
    }))return false;
    SPECUI.refresh();ctx.render();shown();
    return true;
  }
  function apply(){
    const row=selectedRun(),edits=checked().map(x=>row.report.edits[+x.dataset.edit]);
    if(!edits.length)return;
    try{
      const next=R.apply(ctx.state.spec,edits);
      if(!confirm(edits.map(e=>R.label(e.field)).join(', ')+' 항목을 수정할까요?\n현재 원고는 고친 기록에 남습니다. 수치·실험 확인 표시는 초기화됩니다.')) return;
      if(changeSpec(next,row.method+' 수정안 '+edits.length+'건 적용 전')){
        notice('명세서에 '+edits.length+'건을 반영했습니다. 고친 기록에서 적용 전 원고를 복원할 수 있습니다.');
        $('Notice').scrollIntoView({block:'center'});
      }
    }catch(e){notice(e.message,true);shown();}
  }
  function saveVersion() {
    const label=prompt('이 버전을 구분할 이름을 입력하세요.',ctx.state.spec.title||'명세서 초안');
    if(!label?.trim())return;
    if(transaction(b=>R.addVersion(b,ctx.state.spec,label.trim().slice(0,100),true))){
      if(root.classList.contains('on')){shown();notice('현재 명세서 버전을 저장했습니다.');}
      else alert('현재 명세서를 고친 기록에 저장했습니다.');
    }else if(!root.classList.contains('on'))alert('저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.');
  }
  function downloadRun(){
    const row=selectedRun(),r=row.report;
    const text=['특허 분석 기록 · '+ctx.caseName(),date(row.at)+' · '+row.method,row.idea,...row.documents,'',r.summary,r.keywords.join(' · '),'',
      ...r.edits.map(e=>'['+R.label(e.field)+']\n원문  '+(e.before||'작성 전')+'\n제안  '+e.after+'\n이유  '+e.reason+'\n'),
      ...r.issues.map(q=>q.label+' — '+q.detail),'',...r.questions.map(q=>'• '+q),'','검토용 제안입니다. 등록 가능성이나 권리 범위를 판단하지 않습니다.'].join('\r\n');
    saveText('특허-분석-'+row.at.slice(0,10),text);
  }
  function saveText(name,text) {ctx.download(name.replace(/[\\/:*?"<>|]/g,'-').slice(0,100)+'.txt','\ufeff'+text,'text/plain;charset=utf-8');}

  function documents(){
    const q=$('DocSearch').value.toLowerCase().trim(), category=$('Kind').value;
    const docs=book().docs.filter(d=>(!category||category===d.kind)&&(!q||(d.name+' '+d.text).toLowerCase().includes(q)));
    $('Docs').innerHTML=docs.map(d=>`<article class="rv-doc">
      <label class="rv-select"><input type="checkbox" aria-label="${esc(d.name)} 분석에 사용" data-pick="${d.id}" ${d.selected?'checked':''}><span>분석에 사용</span></label>
      <div><p class="rv-tag">${esc(d.kind)} · ${date(d.at)} · ${fmt(d.text.length)}자</p><h3>${esc(d.name)}</h3><p class="rv-preview">${esc(d.text.slice(0,220))}</p></div>
      <div class="rv-buttons"><button class="rv-link" data-view="${d.id}">열기·정리</button><button class="rv-link" data-text="${d.id}">TXT 저장</button><button class="rv-link rv-remove" data-remove="${d.id}">삭제</button></div>
      </article>`).join('')||`<p class="rv-empty">${book().docs.length?'검색 조건에 맞는 자료가 없습니다.':'발명 메모를 붙여 넣거나 문서를 불러오세요. 특허 검색 결과의 ‘발명 자료에 추가’도 사용할 수 있습니다.'}</p>`;
    $('UseDocs').textContent='선택 자료 '+book().docs.filter(d=>d.selected).length+'건으로 분석하기';
  }
  function addPatent(r) {
    const b=book();
    if(b.docs.some(d=>d.patent===r.id))return '이미 이 발명의 자료함에 있습니다.';
    const doc={...R.stamp(),kind:'선행문헌',name:(r.id+' · '+r.title).slice(0,180),patent:r.id,selected:true,
      text:[r.id,r.title,r.assignee,r.inventor,r.date,r.abstract].filter(Boolean).join('\n').slice(0,500000)};
    return transaction(b=>b.docs.unshift(doc))?'이 발명의 분석 자료에 추가했습니다.':'저장 실패 · 자료 수와 저장 공간을 확인하세요.';
  }
  function docEditor(doc) {
    editingDoc=doc?.id||'';
    $('DocTitle').textContent=editingDoc?'자료 열기·정리':'자료 추가';
    $('DocName').value=doc?.name||'';
    $('DocKind').innerHTML=options(doc?.kind||'참고 자료');
    if(!doc){
      const guess=()=>{$('DocKind').value=R.classify($('DocName').value,$('DocText').value);};
      $('DocName').oninput=$('DocText').oninput=guess;
      $('DocKind').onchange=()=>{$('DocName').oninput=$('DocText').oninput=null;};
    }else $('DocName').oninput=$('DocText').oninput=null;
    $('DocPick').checked=doc?.selected??true;
    $('DocText').value=doc?.text||'';
    $('DocText').readOnly=!!editingDoc;
    $('DocKind').disabled=!!doc?.patent;
    $('DocHint').textContent=editingDoc?'원문은 보존됩니다. 제목과 분류, 분석에 사용할지 여부를 정하세요.':'가져온 본문을 확인하세요. 타인의 문헌은 선행문헌으로 분류하세요.';
    $('Editor').showModal();
  }
  function storeDoc(){
    const text=$('DocText').value.trim(),name=($('DocName').value.trim()||text.split('\n')[0]).slice(0,180);
    if(!text||text.length>500000){$('DocHint').textContent='본문을 1~500,000자로 입력하세요.';return;}
    const old=find('docs',editingDoc);
    const doc={...(old||R.stamp()),name,kind:$('DocKind').value,selected:$('DocPick').checked,text:old?old.text:text};
    if(!transaction(b=>{if(old)b.docs[b.docs.indexOf(old)]=doc;else b.docs.unshift(doc);})){
      $('DocHint').textContent=$('Notice').textContent;return;
    }
    $('Editor').close();$('DocSearch').value='';$('Kind').value='';shown();
    notice('‘'+name+'’ 자료를 저장했습니다.');
  }
  async function importFile(file) {
    if(!file)return;
    notice('파일 본문을 읽는 중입니다.');
    try{
      const reader=/\.pdf$/i.test(file.name)?REVIEW_PDF:REVIEW_IMPORT;
      const {name,text}=await reader.read(file);
      if(!root.classList.contains('on')||root.querySelector('dialog[open]')){notice('파일을 읽었지만 그사이 화면이 바뀌어 열지 않았습니다. 다시 불러와 주세요.');return;}
      notice('');docEditor({name,text,kind:R.classify(name,text)});
    }catch(e){notice(e.message,true);$('Notice').scrollIntoView({block:'center'});}
  }
  function historyList(){
    const b=book(),f=$('HistoryFilter').value;
    const events=[...(f==='versions'?[]:b.runs),...(f==='runs'?[]:b.versions)].sort((a,c)=>c.at.localeCompare(a.at));
    $('Timeline').innerHTML=events.map(e=>`<article class="rv-event">
      <span class="rv-node">${icon(e.spec?'write':'star')}</span>
      <div><p class="rv-tag">${date(e.at)} · ${e.spec?'명세서 버전':esc(e.method)}</p>
      <h3>${esc(e.spec?e.label:e.report.summary.slice(0,110))}</h3>
      <p class="rv-help">${e.spec?esc(e.spec.title||'제목 없음')+' · 청구항 '+e.spec.claims.filter(c=>c.text.trim()).length+'개':
        '자료 '+e.documents.length+'건 · 수정 제안 '+e.report.edits.length+'건 · 확인 사항 '+e.report.issues.length+'건'}</p></div>
      <div class="rv-buttons"><button class="rv-secondary" ${e.spec?'data-version':'data-run'}="${e.id}">${e.spec?'비교·복원':'결과 열기'}</button>
      <button class="rv-link rv-remove" data-forget="${e.id}" data-list="${e.spec?'versions':'runs'}">삭제</button></div></article>`).join('')||
      '<p class="rv-empty">분석하거나 명세서를 수정하면 이곳에 기록이 남습니다.</p>';
  }
  function compare(id){
    const v=find('versions',id),spec=ctx.state.spec;
    const keys=SPEC_FIELDS.map(f=>f.id);
    for(let i=0;i<Math.max(v.spec.claims.length,spec.claims.length);i++)keys.push('claims.'+i);
    const val=(s,k)=>{
      const c=s.claims[R.claim(k)];
      return c?(c.ref?'제'+c.ref+'항 인용':'독립항')+'\n'+c.text:R.read(s,k);
    };
    const differences=keys.filter(k=>val(spec,k)!==val(v.spec,k));
    const pair=(k,a,b)=>`<div class="rv-diff"><b>${esc(k)}</b><div class="rv-compare"><span><small>현재</small>${esc(a||'비어 있음')}</span><span><small>저장한 버전</small>${esc(b||'비어 있음')}</span></div></div>`;
    let html=differences.map(k=>pair(R.label(k),val(spec,k),val(v.spec,k))).join('');
    if(spec.mode!==v.spec.mode)html+=pair('문서 형식',spec.mode==='prov'?'임시':'정식',v.spec.mode==='prov'?'임시':'정식');
    $('CompareTitle').textContent=v.label;
    $('Changes').innerHTML=html||'<p>현재 원고와 내용이 같습니다.</p>';
    $('Restore').disabled=!html;
    $('Restore').onclick=()=>{
      if(!confirm('현재 명세서를 이 버전으로 복원할까요? 복원 직전의 원고도 보관합니다.'))return;
      if(changeSpec({...v.spec,aiChecked:false},'이전 버전 복원 전'))notice('저장한 버전으로 복원했습니다. 수치와 실험 결과를 다시 확인하세요.');
      $('Compare').close();
    };
    $('VersionTxt').onclick=()=>saveText('명세서-'+v.label,EXPORT.toText(v.spec));
    $('Compare').showModal();
  }
  function openAI(){
    aiInput=input(); if(!aiInput)return;
    try{
      const req=REVIEW_AI.prepare(aiInput);
      $('Prompt').value=req.prompt;$('Answer').value='';$('Key').value='';
      $('Key').placeholder=AIUI.reviewKey()?'다른 화면에 넣은 이용 열쇠 사용 중':'Anthropic 이용 열쇠(API 키)';
      $('AiStatus').textContent='검토 자료 '+fmt(req.data.length)+'자 · 첨부 본문 '+aiInput.documents.length+'건';
      $('AiDialog').showModal();
    }catch(e){notice(e.message,true);}
  }
  async function askAI(paste) {
    if(aborter || !aiInput)return;
    const v=aiInput,key=$('Key').value.trim()||AIUI.reviewKey();
    if(!paste&&!key){$('AiStatus').textContent='이용 열쇠(API 키)를 넣거나 아래에서 요청문을 복사해 다른 AI에 사용할 수 있습니다.';$('Key').focus();return;}
    if(!paste&&!confirm('현재 발명 설명과 명세서, 선택 자료 '+v.documents.length+'건을 Anthropic에 보냅니다. 미공개 원고가 포함될 수 있으며 API 비용이 발생합니다. 전송할까요?'))return;
    const request=new AbortController();
    aborter=request;
    const timeout=setTimeout(()=>request.abort(),150000);
    $('Send').disabled=$('Paste').disabled=true;
    $('AiStatus').textContent='분석 중입니다. 창을 닫으면 요청이 중단됩니다.';
    try{
      const report=paste?REVIEW_AI.parse($('Answer').value,v.spec):await REVIEW_AI.run(key,v,request.signal);
      if(request.signal.aborted||!$('AiDialog').open)return;
      if(saveRun(v,report,paste?'가져온 AI 분석':'Claude 심층 분석'))$('AiDialog').close();
      else $('AiStatus').textContent=$('Notice').textContent;
    }catch(e){$('AiStatus').textContent=e.message;}
    finally{clearTimeout(timeout);aborter=null;$('Send').disabled=$('Paste').disabled=false;}
  }
  async function copyPrompt(){
    try {await navigator.clipboard.writeText($('Prompt').value);$('AiStatus').textContent='요청문을 복사했습니다. 외부 AI에 붙여 넣기 전 미공개 정보에 유의하세요.';}
    catch{$('Prompt').parentElement.open=true;$('Prompt').select();$('AiStatus').textContent='선택된 요청문을 Ctrl+C로 복사하세요.';}
  }

  function build(c,jump){
    ctx=c;show=jump;root=ctx.$('review');
    ctx.beforeSpecEdit=label=>R.addVersion(book(),ctx.state.spec,label);
    root.innerHTML=`
    <div class="rv-bar rv-title"><h1>특허 분석실</h1><span id="rvCase"></span></div>
    <div class="rv-nav">
      <button data-rv-tab="analysis">분석·수정</button>
      <button data-rv-tab="docs">자료함 <span id="rvCountD"></span></button>
      <button data-rv-tab="history">고친 기록 <span id="rvCountH"></span></button>
      <button class="rv-link" data-goto="write">명세서 열기 ${icon('next')}</button>
    </div>
    <p id="rvNotice" role="status" hidden></p>
    <div id="rv_analysis">
      <div class="rv-grid">
        <div class="rv-panel rv-compose">
          <div class="rv-bar"><h2><label for="rvIdea">어떤 발명인가요?</label></h2><button class="rv-link" data-rv="sample">예시 넣기</button></div>
          <p class="rv-help">불편했던 점과 해결 방법을 한 문장으로 적어 보세요.</p>
          <div class="rv-textbox"><textarea id="rvIdea" rows="4" maxlength="10000" spellcheck="false" placeholder="예) 김치가 익으면서 생긴 가스를 압력에 따라 자동으로 내보내는 보관 용기"></textarea>
          <div class="rv-bar"><span>이 발명에 자동 저장</span><span id="rvChars"></span></div></div>
          <div class="rv-buttons rv-actions">
            <button class="rv-main" data-rv="analyze">${icon('shield')}기기에서 분석</button>
            <button class="rv-secondary" data-rv="ai">${icon('star')}AI 심층 분석</button>
          </div>
          <p class="rv-help rv-privacy">기기 내 점검은 입력한 내용을 외부에 보내지 않습니다. 심층 분석은 Anthropic 이용 열쇠(API 키)를 넣거나, 다른 AI의 답을 붙여 넣어야 합니다.</p>
        </div>
        <aside class="rv-panel">
          <div class="rv-bar"><h2>분석 자료</h2><button class="rv-link" data-rv-tab="docs">정리하기 ${icon('next')}</button></div>
          <button class="rv-spec" data-goto="write">${icon('write')}<span id="rvSpec"></span>${icon('next')}</button>
          <div class="rv-bar rv-row"><b>추가 자료</b><span id="rvSelected"></span></div>
          <div id="rvPicks"></div>
          <button class="rv-upload" data-rv="import">${icon('folder')}문서 불러오기</button>
          <p class="rv-help rv-center">PDF · DOCX · TXT · MD</p>
          <div class="rv-buttons rv-center"><button class="rv-link" data-rv="newDoc">본문 붙여넣기</button><button class="rv-link" data-goto="search">선행특허 찾기 ${icon('next')}</button></div>
        </aside>
      </div>
      <div class="rv-panel" id="rvResult" hidden></div>
      <div class="rv-guide" id="rvGuide"><div>${icon('search')}<span><b>핵심 정리</b>검색어와 보완 질문을 뽑습니다.</span></div><div>${icon('write')}<span><b>수정안 비교</b>원문을 확인하고 골라 반영합니다.</span></div><div>${icon('folder')}<span><b>버전 보관</b>수정 전 원고를 다시 불러옵니다.</span></div></div>
    </div>
    <div id="rv_docs" hidden>
      <div class="rv-panel">
        <div class="rv-bar"><h2>발명 자료함</h2><div class="rv-buttons"><button class="rv-link" data-rv="newDoc">본문 붙여넣기</button><button data-rv="import" class="rv-main">${icon('folder')}문서 불러오기</button></div></div>
        <p class="rv-help">원본 파일에서 읽은 본문만 이 브라우저에 저장합니다. PDF는 20MB·200쪽, 나머지는 8MB까지, 본문은 각 50만 자까지 읽습니다. 스캔 이미지와 도면은 읽지 않습니다.</p>
        <div class="rv-search"><input id="rvDocSearch" type="search" placeholder="제목 또는 본문 검색" aria-label="자료 검색"><select id="rvKind" aria-label="자료 종류"><option value="">전체 분류</option>${options('')}</select></div>
        <div id="rvDocs"></div><div class="rv-bar rv-line"><button class="rv-link" data-goto="search">국내외 특허 검색 ${icon('next')}</button><button class="rv-secondary" data-rv-tab="analysis" id="rvUseDocs"></button></div>
      </div>
    </div>
    <div id="rv_history" hidden>
      <div class="rv-panel">
        <div class="rv-bar"><h2>분석·수정 고친 기록</h2><button class="rv-secondary" data-rv="version">현재 버전 저장</button></div>
        <p class="rv-help">발명별로 최근 분석 12건과 명세서 버전 20건을 보관합니다. 직접 편집하거나 수정안을 반영하기 직전의 원고도 남습니다.</p>
        <div class="rv-bar rv-row"><select id="rvHistoryFilter" aria-label="기록 종류"><option value="">모든 기록</option><option value="runs">분석 결과</option><option value="versions">명세서 버전</option></select><button class="rv-link" data-rv="backup">이 발명 백업</button></div>
        <div id="rvTimeline"></div>
      </div>
    </div>
    <input type="file" hidden accept=".txt,.md,.docx,.pdf" id="rvFile">
    <dialog id="rvEditor" aria-labelledby="rvDocTitle">
      <div class="rv-bar"><h2 id="rvDocTitle">자료 추가</h2><button class="rv-close" data-rv="close" aria-label="창 닫기">×</button></div>
      <p class="rv-help" id="rvDocHint" role="status"></p>
      <label class="rv-label">자료 이름<input id="rvDocName" type="text" maxlength="180" placeholder="비워 두면 첫 줄을 사용합니다"></label>
      <label class="rv-label">분류<select id="rvDocKind"></select></label>
      <label class="rv-label">본문<textarea rows="9" id="rvDocText" maxlength="500000" placeholder="분석할 내용을 붙여 넣으세요"></textarea></label>
      <div class="rv-bar"><label class="rv-select"><input id="rvDocPick" type="checkbox">분석에 사용</label><button class="rv-main" data-rv="saveDoc">자료 저장</button></div>
    </dialog>
    <dialog id="rvCompare" aria-labelledby="rvCompareTitle">
      <div class="rv-bar"><h2 id="rvCompareTitle"></h2><button class="rv-close" data-rv="close" aria-label="창 닫기">×</button></div>
      <div id="rvChanges"></div><div class="rv-bar rv-line"><button id="rvVersionTxt" class="rv-link">이 버전 TXT 저장</button><button id="rvRestore" class="rv-main">이 버전으로 복원</button></div>
    </dialog>
    <dialog id="rvAiDialog" aria-labelledby="rvAiHeading">
      <div class="rv-bar"><h2 id="rvAiHeading">AI 심층 분석</h2><button class="rv-close" data-rv="close" aria-label="창 닫기">×</button></div>
      <p class="rv-help">발명 설명과 현재 명세서, 선택한 자료 본문을 검토합니다. 미공개 내용과 개인정보를 확인하세요. 원문은 수정안을 직접 반영할 때까지 유지됩니다.</p>
      <details class="rv-origin"><summary>요청문과 전송할 자료 확인</summary><textarea rows="8" id="rvPrompt" aria-label="요청문과 자료" readonly></textarea></details>
      <p class="rv-status" id="rvAiStatus" role="status"></p>
      <h3>Claude에 직접 요청</h3>
      <p class="rv-help">Anthropic의 Claude Sonnet 5.5를 사용하며 API 사용료가 듭니다. 여기 넣는 키는 창을 닫으면 지워집니다.</p>
      <div class="rv-keybox"><input type="password" id="rvKey" autocomplete="off" aria-label="Anthropic 이용 열쇠(API 키)"><button id="rvSend" class="rv-main" data-rv="send">전송 확인</button></div>
      <div class="rv-line"><h3>다른 AI에서 답변 가져오기</h3>
      <p class="rv-help">요청문을 복사해 사용하는 AI에 붙여 넣은 뒤 JSON 답변 전체를 아래에 넣으세요. 복사만으로는 외부에 전송되지 않습니다.</p>
      <textarea rows="4" id="rvAnswer" placeholder="AI의 JSON 답변" aria-label="AI의 JSON 답변"></textarea>
      <div class="rv-bar"><button class="rv-link" data-rv="copy">요청문 복사</button><button class="rv-secondary" id="rvPaste" data-rv="paste">답변 불러오기</button></div></div>
    </dialog>`;
    $('Idea').oninput=()=>setIdea($('Idea').value);
    $('DocSearch').oninput=documents;$('Kind').onchange=documents;$('HistoryFilter').onchange=historyList;
    $('File').onchange=e=>{const file=e.target.files[0];e.target.value='';importFile(file);};
    $('Editor').onclose=()=>{$('DocText').value='';$('DocName').value='';};
    $('AiDialog').onclose=()=>{aborter?.abort();aiInput=null;$('Key').value=$('Prompt').value=$('Answer').value='';};
    ctx.$('rvSaveHere').onclick=saveVersion;
    window.addEventListener('pagehide',()=>{if(timer){clearTimeout(timer);ctx.save();}aborter?.abort();});
    root.addEventListener('change',e=>{
      const t=e.target;
      if(t.matches('[data-edit]'))updateSelection();
      if(t.dataset.pick){
        if(!transaction(b=>{b.docs=b.docs.map(d=>d.id===t.dataset.pick?{...d,selected:t.checked}:d);}))t.checked=!t.checked;
        if(tab==='analysis')sources();else documents();
      }
    });
    root.addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn)return;
      const d=btn.dataset;
      if(d.rvTab){navigate(d.rvTab);return;}
      if(d.rv==='loadIdea'){
        if(book().idea.trim() && !confirm('현재 설명을 분석 당시의 내용으로 바꿀까요? 명세서와 자료 선택은 그대로 유지됩니다.'))return;
        const idea=selectedRun().idea;
        setIdea(idea);$('Idea').value=idea;$('Idea').focus();$('Idea').scrollIntoView({block:'center'});
      }
      if(d.rv==='sample'){
        if(book().idea.trim()&&!confirm('현재 설명을 김치 보관 용기 예시로 바꿀까요? 명세서는 유지됩니다.'))return;
        $('Idea').value=sample;setIdea(sample);$('Idea').focus();
      }
      if(d.rv==='analyze')analyze();
      if(d.rv==='ai')openAI();
      if(d.rv==='send'||d.rv==='paste')askAI(d.rv==='paste');
      if(d.rv==='copy')copyPrompt();
      if(d.rv==='apply')apply();
      if(d.rv==='version')saveVersion();
      if(d.rv==='backup')ctx.$('backupBtn').click();
      if(d.rv==='download')downloadRun();
      if(d.rv==='selectAll'){
        const selected=!!root.querySelector('[data-edit]:not(:checked):not(:disabled)');
        for(const x of root.querySelectorAll('[data-edit]:not(:disabled)'))x.checked=selected;
        updateSelection();
      }
      if(d.rv==='import')$('File').click();
      if(d.rv==='newDoc')docEditor();
      if(d.rv==='close')btn.closest('dialog').close();
      if(d.rv==='saveDoc')storeDoc();
      if(d.view)docEditor(find('docs',d.view));
      if(d.text){const a=find('docs',d.text);saveText(a.name,a.text);}
      if(d.remove&&confirm('자료함에서 이 본문을 삭제할까요? 기존 분석 기록과 명세서에 반영한 내용은 유지됩니다.')){
        if(transaction(b=>{b.docs=b.docs.filter(x=>x.id!==d.remove);}))shown();
      }
      if(d.forget&&confirm('이 기록을 삭제할까요? 현재 명세서는 유지됩니다.')){
        if(transaction(b=>{b[d.list]=b[d.list].filter(x=>x.id!==d.forget);}))shown();
      }
      if(d.run){current=d.run;navigate('analysis');$('Result').scrollIntoView({block:'start'});}
      if(d.version)compare(d.version);
      if(d.keyword!=null){PATENT_SEARCH.searchLocal(selectedRun().report.keywords[+d.keyword]);show('search');}
      if(d.question!=null){
        const q=selectedRun().report.questions[+d.question];
        const value=book().idea.trimEnd()+'\n'+q+'\n답변  ';
        if(value.length>10000){notice('설명은 10,000자까지 입력할 수 있습니다.',true);return;}
        $('Idea').value=value;setIdea(value);$('Idea').focus();$('Idea').scrollIntoView({block:'center'});
      }
    });
  }
  return {build,shown,choose,addPatent};
})();

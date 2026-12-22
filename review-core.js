// 발명별 자료와 수정본. 외부 응답과 불러온 백업은 화면에 넣기 전에 검사한다.
const REVIEW = (() => {
  const fields = typeof SPEC_FIELDS !== 'undefined' ? SPEC_FIELDS : require('./spec-data.js').SPEC_FIELDS;
  const keys = new Set(fields.map(f=>f.id));
  const kinds = ['내 초안','선행문헌','실험 기록','통지서','참고 자료'];
  const fresh = () => ({idea:'', docs:[], runs:[], versions:[]});
  const str = v => typeof v === 'string';
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  const list = (v,fn) => Array.isArray(v) && v.every(fn);
  const id = () => Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
  const stamp = () => ({id:id(), at:new Date().toISOString()});
  const claim = k => /^claims\.(0|[1-9]\d{0,4})$/.test(k) ? +k.slice(7) : -1;
  const allowed = k => str(k) && (keys.has(k)||claim(k)>=0);
  const label = k => fields.find(f=>f.id===k)?.head || (claim(k)>=0 ? '청구항 '+(claim(k)+1) : '공통');
  const read = (spec,k) => keys.has(k) ? String(spec[k]||'') : String(spec.claims?.[claim(k)]?.text||'');
  function snapshot(spec) {
    const out = {mode:spec.mode==='prov'?'prov':'full',aiChecked:!!spec.aiChecked};
    for (const k of keys) if (spec[k]) out[k]=String(spec[k]);
    out.claims = (spec.claims||[]).map(c=>({text:String(c.text||''),ref:Number(c.ref)||0}));
    return out;
  }
  function addVersion(book,spec,label,force=false) {
    const copy = snapshot(spec);
    if (!force && JSON.stringify(book.versions[0]?.spec) === JSON.stringify(copy)) return;
    book.versions.unshift({...stamp(),label,spec:copy});
    book.versions.length=Math.min(20,book.versions.length);
  }
  // 발명가가 직접 써야 하는 부분: 청구항, 그리고 아직 비어 있는 칸.
  const ownPart = e => obj(e) && str(e.field) && (claim(e.field)>=0 || !str(e.before) || !e.before.trim());
  function makeEdit(spec,e) {
    if (!obj(e)||!allowed(e.field)||!str(e.before)||!str(e.after)||!str(e.reason)||!e.reason.trim()||
        !e.after.trim()||e.after===e.before||e.after.length>100000 || read(spec,e.field)!==e.before ||
        (['title','repFig'].includes(e.field) && /[\r\n]/.test(e.after))) return null;
    const i=claim(e.field);
    // 청구항과 빈 칸은 어떤 분석에서도 고침안을 받지 않는다(발명가가 직접 쓴다).
    if (i>=0 || ownPart(e)) return null;
    return {field:e.field,before:e.before,after:e.after,reason:e.reason.slice(0,1200),ref:i<0?0:spec.claims[i].ref||0};
  }
  function applicable(spec,e) {
    return allowed(e.field) && read(spec,e.field)===e.before &&
      (claim(e.field)<0 || spec.claims?.[claim(e.field)]?.ref===e.ref);
  }
  function apply(spec,edits) {
    if (!edits.length || edits.some(e=>!applicable(spec,e)||!makeEdit(spec,e)) ||
        new Set(edits.map(e=>e.field)).size!==edits.length) throw Error('분석한 원문과 현재 명세서가 다릅니다. 다시 분석해 주세요.');
    const out = snapshot(spec);
    for (const e of edits) {
      if (keys.has(e.field)) out[e.field]=e.after;
      else out.claims[claim(e.field)].text=e.after;
    }
    out.aiChecked=false;
    return out;
  }
  function cleanReport(raw,spec) {
    if (!obj(raw)||!str(raw.summary)||!raw.summary.trim()||
        !['keywords','questions','issues','edits'].every(k=>Array.isArray(raw[k]))) throw Error('분석 결과 형식이 다릅니다. 요청문에 맞춘 JSON 답변 전체를 확인하세요.');
    const strings = (v,max,len) => [...new Set(v.filter(x=>str(x)&&x.trim()).map(x=>x.trim().slice(0,len)))].slice(0,max);
    const issues=raw.issues.filter(x=>obj(x)&&str(x.label)&&str(x.detail)&&x.detail.trim()).slice(0,40)
      .map(x=>({field:allowed(x.field)?x.field:'',label:x.label.slice(0,150),detail:x.detail.slice(0,1800),severity:['error','warn','tip'].includes(x.severity)?x.severity:'tip'}));
    const edits=[], used=new Set();
    for (const e of raw.edits) {
      const checked=makeEdit(spec,e);
      if (!checked || used.has(e.field) || edits.length>=30) continue;
      used.add(e.field); edits.push(checked);
    }
    const own=raw.edits.filter(ownPart).length, other=raw.edits.length-edits.length-own;
    if (other>0) issues.unshift({field:'',label:'수정안 일부 제외',severity:'warn',detail:'원문이나 형식이 다르거나 같은 항목에 대한 제안이 중복되어 '+other+'건을 제외했습니다.'});
    if (own>0) issues.unshift({field:'',label:'직접 쓸 부분은 제외',severity:'tip',detail:'청구항과 빈 칸에 대한 제안 '+own+'건은 받지 않았습니다. 이 부분은 발명가가 직접 씁니다.'});
    return {summary:raw.summary.trim().slice(0,3000),keywords:strings(raw.keywords,14,65),questions:strings(raw.questions,14,700),issues:issues.slice(0,40),edits};
  }
  function valid(book) {
    const stamped = x => obj(x)&&str(x.id)&&/^[\w-]{1,80}$/.test(x.id)&&str(x.at)&&Number.isFinite(Date.parse(x.at));
    const rows = (items,max,ok) => list(items,x=>stamped(x)&&ok(x))&&items.length<=max&&new Set(items.map(x=>x.id)).size===items.length;
    const validSpec = s => obj(s)&&['full','prov'].includes(s.mode)&&typeof s.aiChecked==='boolean'&&
      list(s.claims,c=>obj(c)&&str(c.text)&&Number.isInteger(c.ref)&&c.ref>=0)&&s.claims.every((c,i)=>c.ref<=i)&&
      Object.entries(s).every(([k,v])=>['mode','claims','aiChecked'].includes(k)||(keys.has(k)&&str(v)));
    const report=r=>obj(r)&&str(r.summary)&&list(r.keywords,str)&&list(r.questions,str)&&
      list(r.issues,x=>obj(x)&&str(x.label)&&str(x.detail)&&str(x.field)&&['error','warn','tip'].includes(x.severity))&&
      list(r.edits,x=>obj(x)&&allowed(x.field)&&str(x.before)&&str(x.after)&&str(x.reason)&&Number.isInteger(x.ref));
    return obj(book)&&str(book.idea)&&book.idea.length<=10000&&
      rows(book.docs,80,d=>kinds.includes(d.kind)&&str(d.name)&&str(d.text)&&d.text.length<=500000&&typeof d.selected==='boolean'&&(!d.patent||str(d.patent)))&&
      rows(book.versions,20,v=>str(v.label)&&validSpec(v.spec))&&
      rows(book.runs,12,r=>str(r.method)&&str(r.idea)&&list(r.documents,str)&&report(r.report));
  }
  function classify(name,text) {
    const s=name+' '+text.slice(0,900);
    // 남의 공보·기사도 '명세서'·'초안' 같은 말을 쓰므로, 파일 이름에 '초안'이 있는 자료만 내 초안으로 본다
    // (이 앱이 내려주는 '명세서초안-…' 파일 포함). 다르면 화면에서 종류를 바꿀 수 있다.
    if (/초안/.test(name)) return '내 초안';
    if (/의견제출통지|거절결정|심사결과통지|통지서/.test(s)) return '통지서';
    if (/등록특허공보|공개특허공보|특허공개|선행문헌|선행기술조사|(?:KR|US|EP|WO|CN|JP)[- ]?\d{6,}/i.test(s)) return '선행문헌';
    if (/실험[ 일기록결과]|시험성적|측정기록/.test(s)) return '실험 기록';
    return '참고 자료';
  }
  function extract(text) {
    const sections={};
    const parts=text.split(/【\s*([^】\n]{1,60})\s*】/g);
    for(let i=1;i<parts.length;i+=2) {
      const head=parts[i].replace(/\s/g,''), value=parts[i+1].trim();
      const key=fields.find(f=>f.head.replace(/\s/g,'')===head)?.id;
      const m=/^청구항(\d+)$/.exec(head);
      const k=key||(m?'claims.'+(Number(m[1])-1):'');
      if(k && value && value.length<=100000 && !sections[k]) sections[k]=value;
    }
    return sections;
  }
  const content = spec => fields.some(f=>read(spec,f.id).trim()) || spec.claims?.some(c=>c.text?.trim());
  function local(input) {
    const {idea,spec,documents}=input;
    const drafts=documents.filter(d=>d.kind==='내 초안');
    const references=documents.filter(d=>d.kind==='선행문헌').map(d=>({id:d.patent||d.name,title:d.name,abstract:d.text.slice(0,24000)}));
    const engine = typeof REVIEW_ENGINE!=='undefined' ? REVIEW_ENGINE : require('./review-engine.js');
    const sections=drafts.map(d=>extract(d.text));
    const intro=sections.map(s=>[s.title,s.problem,s.solution,s.effect].filter(Boolean).join(' ')).find(Boolean);
    const seed=idea || intro || drafts[0]?.text.slice(0,1600) || '';
    const r=engine.analyze({idea:seed,spec,references});
    // 현재 명세서와 첨부한 초안을 분리해 점검한다. 첨부 원문은 수정하지 않는다.
    for(let i=0;i<sections.length;i++) {
      const doc=drafts[i], parts=sections[i], structured=!!Object.keys(parts).length;
      const draft={claims:[]};
      if (!structured) draft.detail=doc.text.slice(0,50000);
      for (const [field,body] of Object.entries(parts)) {
        const n=claim(field);
        if(n<0)draft[field]=body.slice(0,50000);
        else if(n<150){
          const m=body.match(/^(?:제\s*(\d+)\s*항|청구항\s*(\d+))/);
          draft.claims[n]={text:body.slice(0,20000),ref:m?Number(m[1]||m[2]):0};
        }
      }
      const extra=engine.analyze({idea:'',spec:draft});
      for(const issue of extra.issues.slice(0,12)){
        if(!structured&&issue.field==='claims.0')continue;
        r.issues.push({...issue,label:doc.name+' · '+issue.label});
      }
      if(!structured && doc.text.length>50000) r.issues.push({field:'',severity:'tip',label:doc.name,detail:'긴 자유 형식 원고는 처음 5만 자를 표기 점검에 사용했습니다.'});
      // 내 초안이 있어도 빈 칸에 대신 옮겨 넣지 않는다. 어느 칸을 직접 옮겨 적으면 되는지만 알려 준다.
      const empty=Object.keys(parts).filter(f=>claim(f)<0 && !read(spec,f).trim()).map(label);
      if(!structured && !read(spec,'detail').trim()) empty.push(label('detail'));
      if(empty.length) r.issues.push({field:'',severity:'tip',label:doc.name+' · 옮겨 적을 칸',detail:'내 명세서에서 '+[...new Set(empty)].join(', ')+' 칸이 비어 있습니다. 이 초안을 보며 직접 옮겨 적고 다듬으세요.'});
    }
    if (!idea && !content(spec) && !drafts.length) {
      r.summary='선택한 자료 '+documents.length+'건을 정리했습니다. 내 발명의 설명을 한 문장 더하면 차이점을 살펴볼 수 있습니다.';
      r.edits=[];
    }
    for(const d of documents) {
      const s=d.text;
      const clues=[...new Set(s.match(/(?:KR|US|EP|WO|JP|CN)[ -]?\d{6,}(?:[AB]\d?)?|\d+(?:\.\d+)?\s*(?:℃|°C|mm|kg|%|㎜|mL)|\d{4}[-./]\d{1,2}[-./]\d{1,2}/gi)||[])].slice(0,6);
      const common=r.keywords.filter(k=>s.toLowerCase().includes(k.toLowerCase())).slice(0,6);
      const guidance={'선행문헌':'청구항의 필수 구성과 내 발명의 차이를 확인하세요.','실험 기록':'측정 조건과 비교 대상, 반복 횟수를 확인하세요.','내 초안':'항목별 원문과 수정안을 대조하세요.','통지서':'통지서 원문의 제출 기한과 거절이유를 따로 확인하세요.','참고 자료':'내용의 출처와 근거를 확인하세요.'};
      r.issues.push({field:'',label:d.kind+' · '+d.name,severity:'tip',detail:[common.length?'함께 나온 표현은 '+common.join(', ')+'입니다.':'',clues.length?'원문에서 '+clues.join(', ')+' 등을 찾았습니다.':'',guidance[d.kind]].filter(Boolean).join(' ')});
    }
    const priority={error:0,warn:1,tip:2};
    r.issues.sort((a,b)=>priority[a.severity]-priority[b.severity]);
    return cleanReport(r,spec);
  }
  return {fresh,kinds,stamp,claim,label,read,snapshot,addVersion,applicable,apply,cleanReport,valid,classify,extract,content,local};
})();
if(typeof module!=='undefined')module.exports=REVIEW;

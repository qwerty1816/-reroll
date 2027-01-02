// ==UserScript==
// @name         Pocket Reroll 🐾 | 리롤중독 랙시 나야 나 🙋‍♀️
// @namespace    pocket-reroll-independent
// @version      1.0.2
// @description  리롤 답변 비교·선택 삭제·문단 편집·방별 보관·원본 복구
// @match        https://crack.wrtn.ai/*
// @match        https://crack.wrtn.com/*
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/qwerty1816/-reroll/main/pocket-reroll.meta.js
// @downloadURL  https://raw.githubusercontent.com/qwerty1816/-reroll/main/pocket-reroll.user.js
// @grant        none
// @noframes
// ==/UserScript==
(() => {
'use strict';
const ROOT='pocket-reroll-v01';
const VERSION='1.0.2';
const UPDATE_META='https://raw.githubusercontent.com/qwerty1816/-reroll/main/pocket-reroll.meta.js';
const UPDATE_INSTALL='https://raw.githubusercontent.com/qwerty1816/-reroll/main/pocket-reroll.user.js';
const RELEASE_NOTES=["업데이트 알림 확인을 더 빠르게 개선했어요!", "설정에서 업데이트를 직접 확인할 수 있어요.", "리롤 답변 선택 삭제 · 현재 답변 보호 · 삭제 전 보관"];
if(document.getElementById(ROOT)) return;
const API='https://crack-api.wrtn.ai/crack-gen/v3';
const GROUP='[data-message-group-id]';
const host=document.createElement('div');host.id=ROOT;document.body.append(host);
const root=host.attachShadow({mode:'open'});
const room=()=>location.pathname.match(/\/(?:episodes|chats|c)\/([a-f\d]{24})(?:\/|$)/i)?.[1]||'';
const validId=s=>typeof s==='string'&&/^[a-f\d]{24}$/i.test(s);
const id=m=>m?._id||m?.id||'';
const raw=m=>String(m?.content??m?.text??m?.message??m?.answer??'');
const assistant=m=>String(m?.role||'').toLowerCase()==='assistant';
const good=m=>assistant(m)&&validId(id(m))&&raw(m).trim()&&!/^(error|failed|pending|streaming|generating)$/i.test(String(m.status||''));
const normalize=s=>String(s).replace(/\r\n/g,'\n').trim();
const short=(s,n=92)=>String(s).replace(/\s+/g,' ').slice(0,n);
const cookie=name=>{try{return decodeURIComponent(document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'')}catch{return ''}};
function headers(){let h={accept:'application/json','platform':'web','wrtn-locale':'ko-KR'};const token=cookie('access_token');if(token)h.authorization='Bearer '+token;for(const [c,k] of [['__w_id','x-wrtn-id'],['Mixpanel-Distinct-Id','mixpanel-distinct-id']]){const v=cookie(c);if(v)h[k]=v}return h}
async function request(path,opts={}){
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),20000);
 try{const r=await fetch(API+path,{credentials:'include',cache:'no-store',...opts,headers:{...headers(),...opts.headers},signal:controller.signal});if(!r.ok)throw Error('크랙 요청 실패 ('+r.status+')'); const data=await r.json().catch(()=>null);if(data?.result&&data.result!=='SUCCESS')throw Error('크랙 응답이 성공으로 확인되지 않았어요.');return data}
 finally{clearTimeout(timer)}
}
async function readMessages(r){if(!validId(r))throw Error('채팅방을 확인할 수 없어요.');const j=await request('/chats/'+r+'/messages?limit=200');const a=j?.data?.messages??j?.messages;if(!Array.isArray(a))throw Error('답변 목록 형식을 확인할 수 없어요.');return a}
async function patch(r,m,text){if(!validId(r)||!validId(m))throw Error('수정 대상을 확인할 수 없어요.');return request('/chats/'+r+'/messages/'+m,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({message:text})})}
function splitContext(s){
 const markers=[['<!--RP_CONTEXT_MANAGER_START','RP_CONTEXT_MANAGER_END-->'],['<rp_context_manager','</rp_context_manager>']];
 let blocks=[];let body=s;
 // Preserve trailing context verbatim, including intervening whitespace.
 while(true){let found=null;for(const [a,b] of markers){const start=body.lastIndexOf(a);if(start<0)continue;const end=body.indexOf(b,start+a.length);if(end>=0&&!body.slice(end+b.length).trim()&&(!found||start>found.start))found={start}}
 if(!found)break;
 let start=found.start;while(start>0&&/\s/.test(body[start-1]))start--;
 blocks.unshift(body.slice(start));body=body.slice(0,start);}
 return {body,suffix:blocks.join('')};
}
function body(m){return splitContext(raw(m)).body}
function blocks(s){
 // Blank-line segments; fenced code/HUD remains intact, including internal blank lines.
 let out=[],buf=[],fence=null;const flush=()=>{const v=buf.join('\n').trim();if(v)out.push(v);buf=[]};
 for(const line of String(s).replace(/\r\n/g,'\n').split('\n')){
  const mark=line.match(/^\s{0,3}(`{3,}|~{3,})/);
  if(mark){const k=mark[1];if(!fence)fence=k;else if(k[0]===fence[0]&&k.length>=fence.length)fence=null;buf.push(line);continue}
  if(!fence&&!line.trim()){flush();continue}buf.push(line)
 }flush();return out
}
function compare(g){for(const b of g.querySelectorAll('button')){if(b.closest(GROUP)!==g)continue;const m=b.textContent.match(/답변\s*비교\s*(\d+)\s*\/\s*(\d+)/);if(m)return {index:+m[1]-1,total:+m[2],button:b}}return null}
const gid=g=>g?.getAttribute('data-message-group-id')||'';
function visible(g){return !!(g?.isConnected&&g.getClientRects().length&&!g.closest('[hidden],[inert],[aria-hidden="true"]'))}
function groups(){return [...document.querySelectorAll(GROUP)].filter(g=>visible(g)&&validId(gid(g))&&compare(g)?.total>1)}
function bundleFor(g,list){
 const target=list.find(m=>id(m)===gid(g));if(!good(target)||!target.parentTurnId)throw Error('이 답변을 최근 200개 메시지에서 찾지 못했어요. 최근 리롤 답변에서 다시 시도해 주세요.');
 const siblings=list.filter(m=>assistant(m)&&m.parentTurnId===target.parentTurnId);
 const forward=[...new Map(siblings.filter(good).map(m=>[id(m),m])).values()];
 const reverse=forward.slice().reverse(),c=compare(g);
 const fi=forward.findIndex(m=>id(m)===id(target)),ri=reverse.findIndex(m=>id(m)===id(target));
 // Preserve the existing reverse order whenever consistent. Only accept direct order
 // if all variants are present and the native current index independently agrees.
 const useForward=!!c&&c.total===forward.length&&c.index!==ri&&c.index===fi;
 const unique=useForward?forward:reverse,index=useForward?fi:ri;
 const safe=!!c&&c.total===unique.length&&c.index===index;
 if(unique.length<2)throw Error('비교할 리롤 답변을 두 개 이상 찾지 못했어요.');
 return {room:room(),group:g,target,variants:unique,index,safe,count:c?.total,order:useForward?'forward':'reverse',
  diagnostic:{screenIndex:(c?.index??-1)+1,screenTotal:c?.total??0,forwardIndex:fi+1,reverseIndex:ri+1,usable:unique.length,allSiblings:siblings.length,excluded:siblings.filter(m=>!good(m)).length,duplicate:siblings.filter(good).length-unique.length}};
}
// All local records are isolated in IndexedDB; no shared localStorage writes.
let dbPromise;
function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{if(!window.indexedDB)return reject(Error('이 브라우저에서 보관함을 사용할 수 없어요.'));const q=indexedDB.open('pocket-reroll-private-v1',1);q.onupgradeneeded=()=>{const store=q.result.createObjectStore('entries',{keyPath:'key'});store.createIndex('room','room')};q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();dbPromise=null};resolve(q.result)};q.onerror=()=>reject(Error('보관함을 열지 못했어요.'));q.onblocked=()=>reject(Error('보관함이 다른 탭에서 사용 중이에요.'))}).catch(e=>{dbPromise=null;throw e});return dbPromise}
async function storage(mode,operation){const d=await db();return new Promise((resolve,reject)=>{let value;const tx=d.transaction('entries',mode),s=tx.objectStore('entries');try{const q=operation(s);q.onsuccess=()=>{value=q.result};q.onerror=()=>reject(Error('보관함 저장 또는 읽기 실패'))}catch(e){tx.abort();reject(e)}tx.oncomplete=()=>resolve(value);tx.onabort=tx.onerror=()=>reject(Error('보관함 처리가 완료되지 않았어요.'))})}
const put=e=>storage('readwrite',s=>s.put(e));
const get=k=>storage('readonly',s=>s.get(k));
const remove=k=>storage('readwrite',s=>s.delete(k));
const saved=r=>storage('readonly',s=>s.index('room').getAll(r));
const uuid=()=>crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const maxBytes=1_500_000;
async function saveEntry(entry){if(new Blob([JSON.stringify(entry)]).size>maxBytes)throw Error('이 답변은 보관 한도를 초과했어요. 서버 변경은 하지 않았어요.');await put(entry);const check=await get(entry.key);if(!check||JSON.stringify(check)!==JSON.stringify(entry))throw Error('백업을 확인하지 못했어요. 서버 변경을 중단합니다.')}
function el(tag,cls,text){let n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function button(text,fn,cls=''){let b=el('button','btn '+cls,text);b.type='button';b.addEventListener('click',fn);return b}
const S={open:false,r:'',bundle:null,tab:'answers',left:0,right:1,side:false,draft:[],dirty:false,busy:false,epoch:0,notice:'',archives:[],list:[],confirm:null,archiveDetail:null,cleanupIds:new Set(),reloadReason:''};
const style=el('style');style.textContent=`
:host{all:initial;--bg:#fdfbf7;--surface:#ffffff;--ink:#594478;--muted:#9385a8;--line:#ded6e9;--accent:#8874b8;--soft:#eee9f4;--danger:#a44361;color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:15px;line-height:1.55}
*,*::before,*::after{box-sizing:border-box}button,textarea,select{font:inherit;color:inherit}button{cursor:pointer;touch-action:manipulation}button:disabled{opacity:.45;cursor:default}.launcher{position:fixed;right:10px;top:47%;width:30px;height:30px;padding:0;border:0;border-radius:8px;background:transparent;color:#8874b8;box-shadow:none;z-index:2147483000;font-size:22px;touch-action:none;display:grid;place-items:center}.launcher[hidden],.overlay[hidden]{display:none}
.overlay{position:fixed;inset:0;z-index:2147483001;background:#352b4774;display:flex;align-items:center;justify-content:center;padding:14px;overscroll-behavior:contain}
.panel{width:min(1060px,100%);height:min(900px,100%);height:min(900px,calc(100dvh - 28px));background:var(--bg);border:1px solid var(--line);border-radius:24px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 14px 70px #30254435}
.header{display:flex;align-items:center;gap:11px;padding:16px 20px 10px;flex-shrink:0}.brand{width:44px;height:44px;display:grid;place-items:center;background:var(--soft);color:var(--accent);border-radius:14px;font-size:24px}.title{font-size:20px;font-weight:800;line-height:1.2}.sub{color:var(--muted);font-size:12px;margin-top:4px}.spacer{flex:1}.btn{border:1px solid var(--line);background:var(--surface);border-radius:11px;padding:9px 12px;font-size:13px;font-weight:650;min-height:38px;white-space:normal}.btn.primary{background:var(--accent);border-color:var(--accent);color:white}.btn.danger{color:var(--danger)}.btn.ghost{background:transparent;border-color:transparent}.btn.active{background:var(--soft);border-color:#b6a7d0}.btn.icon{padding:6px 11px;font-size:19px}
.nav{display:flex;gap:5px;padding:5px;background:#eee9f4;border-radius:13px;margin:5px 20px 10px;flex-shrink:0}.nav .btn{flex:1;border:none;background:transparent}.nav .btn.active{background:var(--accent);color:white}.notice{margin:0 20px 10px;padding:8px 12px;font-size:12px;border-radius:11px;background:#eee9f4;color:var(--muted);white-space:pre-wrap}.notice:empty{display:none}
.main{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:6px 20px 20px;-webkit-overflow-scrolling:touch}.bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 12px}.muted{font-size:12px;color:var(--muted)}.heading{font-weight:800;font-size:16px}.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.card{padding:14px;border-radius:15px;border:1px solid var(--line);background:var(--surface);margin-bottom:10px}.pick{width:100%;text-align:left;display:block;margin-bottom:9px;padding:13px}.pick .muted{display:block;margin-top:3px}.chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.chip{min-width:46px}.panes{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.panes.double{grid-template-columns:repeat(2,minmax(0,1fr))}.pane{min-width:0}.paragraph{display:flex;gap:10px;align-items:flex-start;border-bottom:1px solid var(--line);padding:14px 0}.paragraph:last-child{border:0}.paragraph .copy{flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.75;color:#554c61}.add{width:36px;min-width:36px;padding:5px;font-size:20px}.badge{color:var(--accent);font-size:12px;font-weight:600;background:var(--soft);border-radius:8px;padding:4px 7px}.editor{width:100%;resize:vertical;min-height:180px;background:var(--surface);border:1px solid var(--line);border-radius:13px;padding:13px;line-height:1.7;font-size:16px}.block{white-space:pre-wrap;overflow-wrap:anywhere;max-height:250px;overflow:auto;margin-top:8px}.empty{padding:35px 15px;text-align:center;color:var(--muted)}.footer{padding:12px 20px;display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid var(--line);background:var(--bg);flex-shrink:0;flex-wrap:wrap}.footer .btn{flex-grow:1}.confirm{position:absolute;inset:0;background:#3b314a80;display:grid;place-items:center;padding:16px}.confirmBox{width:min(580px,100%);max-height:85%;overflow:auto;border-radius:18px;background:var(--surface);padding:18px;border:1px solid var(--line)}.preview{max-height:32vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;background:var(--bg);border-radius:10px;border:1px solid var(--line);font-size:13px}.field{width:100%;padding:8px;border-radius:9px;border:1px solid var(--line);background:var(--surface)}.dangerText{color:var(--danger)}
.cleanupRow{display:flex;align-items:flex-start;gap:10px}.cleanupRow input,.cleanupAck input{accent-color:var(--accent);width:18px;height:18px;flex:none;margin:3px 0}.cleanupText{flex:1;min-width:0}.cleanupSnippet{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5;font-size:14px;margin-top:4px;color:#554c61}.cleanupAck{display:flex;align-items:flex-start;gap:8px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--soft);margin-bottom:12px;font-size:13px}.btn.deleteSubmit{background:var(--danger);border-color:var(--danger);color:white}.deleteConfirm{width:min(310px,100%);text-align:center;padding:18px}.deleteConfirm .heading{font-size:17px}.deleteConfirm p{margin:8px 0 16px}.deleteActions{flex-wrap:nowrap}.deleteActions .btn{flex:1;min-width:0}.cleanupRow.protected{background:var(--soft)}
.reroll-glyph{width:25px;height:25px;display:block;flex-shrink:0;pointer-events:none}.launcher .reroll-glyph{width:20px;height:20px}
.scrollFrame{position:relative;min-width:0;padding-right:8px}.scrollFrame.mainFrame{display:flex;flex-direction:column;flex:1;min-height:0}.scrollFrame .editor{display:block}.scrollFrame .main,.scrollFrame .editor{scrollbar-width:none}.scrollFrame .main::-webkit-scrollbar,.scrollFrame .editor::-webkit-scrollbar{width:0;height:0;display:none}.scrollTrack{position:absolute;right:3px;top:5px;bottom:5px;width:4px;background:#e5dced;border-radius:6px;pointer-events:none}.mainFrame>.scrollTrack{right:6px;width:5px}.scrollTrack[hidden]{display:none}.scrollThumb{position:absolute;left:0;right:0;top:0;border-radius:6px;background:#9e85bd;pointer-events:none}
.updateCover{position:fixed;inset:0;z-index:2147483002;background:#352b474a;display:grid;place-items:center;padding:12px;overscroll-behavior:contain}.updateBox{width:min(270px,100%);max-height:80dvh;overflow:auto;background:#f7f3fa;border:1px solid #ded4e7;border-radius:16px;padding:13px 14px;box-shadow:0 10px 35px #30254433;color:#674d82}.updateTitle{font-size:15px;font-weight:800;line-height:1.3}.updateHead{display:flex;align-items:center;gap:7px}.updateHead .reroll-glyph{width:23px;height:23px}.updateClose{width:30px;height:30px;flex:none;border:0;background:none;color:#93809f;font-size:22px;padding:0}.updateVersion{font-size:12px;color:#8b779f;margin:4px 0 9px}.updateNotes{border-top:1px solid #ded4e7;padding-top:8px;font-size:13px;line-height:1.6;color:#746184;overflow-wrap:anywhere}.updateActions{display:flex;gap:7px;margin-top:12px}.updateActions>*{flex:1;border:0;border-radius:9px;min-height:36px;padding:7px;text-align:center;font-size:13px;font-weight:650;line-height:22px;text-decoration:none;box-sizing:border-box;cursor:pointer}.updateDismiss{background:#eae3f1;color:#816c97}.updateInstall{background:#8966ad;color:white}
@media(max-width:650px){.overlay{padding:0}.panel{border:0;border-radius:0;width:100%;height:100%;height:100dvh;max-height:100%;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}.header{padding:14px 14px 8px}.nav{margin:4px 12px 8px}.notice{margin:0 12px 8px}.main{padding:5px 14px 18px}.footer{padding:10px 12px}.panes.double{grid-template-columns:1fr}.paragraph .copy{font-size:14px}.btn{min-height:40px}.desktop{display:none}.brand{width:40px;height:40px}}
`;root.append(style);
function pawGlyph(){
 const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg'),color='#8966ad';
 icon.classList.add('reroll-glyph');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('aria-hidden','true');
 function shape(tag,attrs){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
 for(const [k,v] of Object.entries({stroke:color,fill:'none','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'})){n.setAttribute(k,v);n.style.setProperty(k,v,'important')}icon.append(n);}
 for(const [cx,cy,rx,ry,angle] of [[4.7,9.6,2,2.7,-24],[9.2,5.8,2,2.7,-10],[14.8,5.8,2,2.7,10],[19.3,9.6,2,2.7,24]])shape('ellipse',{cx,cy,rx,ry,transform:'rotate('+angle+' '+cx+' '+cy+')'});
 shape('path',{d:'M12 12.5 C9 12.5 8 15.8 5.8 17.5 C3.5 20.2 6.7 22.3 10 21.2 Q12 20.2 14 21.2 C17.3 22.3 20.5 20.2 18.2 17.5 C16 15.8 15 12.5 12 12.5Z'});
 return icon;
}
let scrollMeters=[],meterObserver=null,meterFrame=0;
function queueMeters(){
 if(meterFrame)return;
 meterFrame=requestAnimationFrame(()=>{meterFrame=0;for(const {node,track,thumb} of scrollMeters){
  const h=node.clientHeight,full=node.scrollHeight,range=full-h;
  track.hidden=h<1||range<=1;if(track.hidden)continue;
  const size=track.clientHeight;if(size<1)continue;
  const len=Math.min(size,Math.max(14,size*h/full));const y=(size-len)*Math.max(0,Math.min(1,node.scrollTop/range));
  thumb.style.height=len+'px';thumb.style.transform='translateY('+y+'px)';
 }});
}
function clearMeters(){if(meterFrame)cancelAnimationFrame(meterFrame);meterFrame=0;meterObserver?.disconnect();meterObserver=null;scrollMeters=[]}
function scrollFrame(node,isMain=false){
 const frame=el('div','scrollFrame'+(isMain?' mainFrame':'')),track=el('div','scrollTrack'),thumb=el('div','scrollThumb');track.hidden=true;track.setAttribute('aria-hidden','true');track.append(thumb);frame.append(node,track);
 scrollMeters.push({node,track,thumb});node.addEventListener('scroll',queueMeters,{passive:true});if(!isMain)node.addEventListener('input',queueMeters);
 if(typeof ResizeObserver==='function'){if(!meterObserver)meterObserver=new ResizeObserver(queueMeters);meterObserver.observe(node);meterObserver.observe(frame)}
 queueMeters();return frame;
}
const launch=button('',()=>openPanel(),'launcher');launch.append(pawGlyph());launch.className='launcher';launch.setAttribute('aria-label','포켓 리롤 열기');launch.title='포켓 리롤';launch.hidden=true;root.append(launch);
const overlay=el('div','overlay');overlay.hidden=true;root.append(overlay);
let drag=null,suppress=false;
launch.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,top:launch.getBoundingClientRect().top,left:launch.getBoundingClientRect().left,moved:false};launch.setPointerCapture(e.pointerId)});
launch.addEventListener('pointermove',e=>{if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>8)drag.moved=true;if(drag.moved){launch.style.left=Math.max(2,Math.min(innerWidth-32,drag.left+dx))+'px';launch.style.right='auto';launch.style.top=Math.max(5,Math.min(innerHeight-32,drag.top+dy))+'px'}});
launch.addEventListener('pointerup',()=>{suppress=!!drag?.moved;if(suppress){const r=launch.getBoundingClientRect();prefs.x=r.left/Math.max(1,innerWidth-30);prefs.y=r.top/Math.max(1,innerHeight-30);savePrefs()}drag=null;setTimeout(()=>suppress=false,200)});
launch.addEventListener('pointercancel',()=>drag=null);
const prefs={key:'ui-preferences',room:'',kind:'settings',mode:'inline',x:null,y:null};
function placeFloat(){if(Number.isFinite(prefs.x)&&Number.isFinite(prefs.y)){launch.style.left=Math.max(0,Math.min(innerWidth-30,prefs.x*Math.max(0,innerWidth-30)))+'px';launch.style.right='auto';launch.style.top=Math.max(0,Math.min(innerHeight-30,prefs.y*Math.max(0,innerHeight-30)))+'px'}}
function savePrefs(){return put({...prefs}).catch(()=>false)}
let preferencesReady=false;
const inlineButtons=new Map();
const INLINE='data-pocket-reroll-inline';
const closeEnough=g=>{const r=g.getBoundingClientRect();return r.bottom>=-160&&r.top<=innerHeight+160&&r.width>0};
function anchorFor(native,g){
 // Ascend single-button wrappers until a sibling control row, never inside interactive elements.
 let anchor=native;
 for(let i=0;i<4;i++){const p=anchor.parentElement;if(!p||p===g||p.matches('button,a,[role="button"]')||p.children.length!==1)break;anchor=p}
 return anchor;
}
function nearSameRow(a,b){return Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<=Math.max(5,(a.height+b.height)/4)}
function showInline(g,c){
 const native=c.button,anchor=anchorFor(native,g),parent=anchor.parentElement;if(!parent||parent.closest('button,a,[role="button"]'))return false;
 const existing=inlineButtons.get(g);
 if(existing?.button.isConnected&&existing.native===native&&existing.anchor===anchor){
  const a=existing.button.getBoundingClientRect(),b=native.getBoundingClientRect(),row=parent.getBoundingClientRect();
  if(nearSameRow(a,b)&&a.right<=b.left+2&&a.left>=Math.max(0,row.left)-1&&b.right<=Math.min(innerWidth,row.right)+1&&parent.scrollWidth<=parent.clientWidth+2)return true;
 }
 if(existing){existing.button.remove();inlineButtons.delete(g)}
 const before=native.getBoundingClientRect(),rowBefore=parent.getBoundingClientRect();if(!before.width||before.left<Math.max(0,rowBefore.left)-1||before.right>Math.min(innerWidth,rowBefore.right)+1||parent.scrollWidth>parent.clientWidth+2)return false;
 const b=button('',e=>{e.preventDefault();e.stopPropagation();if(room()&&g.isConnected&&compare(g)?.total>1)openPanel(g)});
 b.removeAttribute('class');b.setAttribute(INLINE,'');b.setAttribute('aria-label','포켓 리롤 열기');b.title='포켓 리롤';
 b.style.cssText='all:unset!important;box-sizing:border-box!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 28px!important;width:28px!important;min-width:28px!important;height:28px!important;vertical-align:middle!important;padding:0!important;margin:0!important;color:#8874b8!important;background:transparent!important;border:0!important;box-shadow:none!important;cursor:pointer!important;touch-action:manipulation!important;-webkit-tap-highlight-color:transparent!important';
 const glyph=pawGlyph();glyph.style.cssText='width:20px!important;height:20px!important;display:block!important;pointer-events:none!important';b.append(glyph);
 // Do not trigger site's pointer/click handlers on the extension control.
 b.addEventListener('pointerdown',e=>e.stopPropagation());b.addEventListener('pointerup',e=>e.stopPropagation());
 const overflowBefore=parent.scrollWidth-parent.clientWidth;
 try{parent.insertBefore(b,anchor)}catch{return false}
 const a=b.getBoundingClientRect(),after=native.getBoundingClientRect(),rowAfter=parent.getBoundingClientRect();
 const fits=nearSameRow(a,after)&&a.right<=after.left+2&&a.left>=Math.max(0,rowAfter.left)-1&&after.right<=Math.min(innerWidth,rowAfter.right)+1&&(parent.scrollWidth-parent.clientWidth)<=Math.max(overflowBefore,0)+2;
 if(!fits){b.remove();return false}
 inlineButtons.set(g,{button:b,native,anchor});return true;
}
function refreshLaunchers(){
 const r=room();if(!preferencesReady||!r||S.open||prefs.mode==='floating'){for(const v of inlineButtons.values())v.button.remove();inlineButtons.clear();launch.hidden=!preferencesReady||!r||S.open||prefs.mode!=='floating';return}
 // Limit layout checks to rendered groups near the viewport; no network or DOM-wide observer.
 const nearby=[];for(const g of document.querySelectorAll(GROUP)){if(!validId(gid(g))||!closeEnough(g)||!visible(g))continue;const c=compare(g);if(c?.total>1)nearby.push([g,c])}
 const keep=new Set(nearby.map(([g])=>g));for(const [g,v] of inlineButtons){if(!keep.has(g)){v.button.remove();inlineButtons.delete(g)}}
 let fallback=false;for(const [g,c] of nearby){if(!showInline(g,c))fallback=true}
 // If a narrow native toolbar cannot fit a new control, use the small movable launcher.
 launch.hidden=!fallback;
}
function setMode(mode){prefs.mode=mode;savePrefs().then(v=>{if(v===false&&S.open)note('표시 방식은 이번 페이지에만 적용돼요. 저장소를 확인해 주세요.')});render()}
window.addEventListener('resize',()=>{placeFloat();refreshLaunchers();queueMeters()},{passive:true});
get(prefs.key).then(v=>{if(v?.kind==='settings'){prefs.mode=v.mode==='floating'?'floating':'inline';prefs.x=Number.isFinite(v.x)?v.x:null;prefs.y=Number.isFinite(v.y)?v.y:null;placeFloat()}}).catch(()=>{}).finally(()=>{preferencesReady=true;refreshLaunchers()});
function note(t){S.notice=t;const n=root.querySelector('.notice');if(n)n.textContent=t}
function busy(v){S.busy=v;render()}
function joined(){return S.draft.join('\n\n')}
function isCurrent(){return S.open&&S.r===room()}
function currentTarget(b=S.bundle){return b&&room()===b.room&&visible(b.group)&&gid(b.group)===id(b.target)&&compare(b.group)?.index===b.index&&compare(b.group)?.total===b.variants.length}
function guardRoom(){if(!room()||room()!==S.r)throw Error('채팅방이 바뀌었어요. 다시 열어 주세요.')}
async function openPanel(group=null){if(suppress||!room()||S.open)return;if(S.r!==room())S.reload=false;S.open=true;S.r=room();S.epoch++;S.tab='answers';S.notice=S.reload?'서버 변경이 확인됐어요. 화면 새로고침 후 다시 이용해 주세요.':'';S.bundle=null;S.draft=[];S.dirty=false;S.confirm=null;S.archiveDetail=null;S.list=groups();overlay.hidden=false;refreshLaunchers();render();if(!S.reload){if(group&&S.list.includes(group))await selectGroup(group);else if(S.list.length===1)await selectGroup(S.list[0]);}}
function close(){if(S.busy)return;if(S.dirty&&!window.confirm('보관하지 않은 편집본을 닫을까요?'))return;S.open=false;S.epoch++;S.confirm=null;overlay.hidden=true;clearMeters();overlay.replaceChildren();refreshLaunchers()}
async function selectGroup(g){if(S.busy)return;if(S.dirty&&!window.confirm('현재 편집본을 버리고 다른 리롤 묶음을 열까요?'))return;const epoch=++S.epoch;S.bundle=null;S.draft=[];S.dirty=false;S.tab='answers';S.notice='답변 불러오는 중…';busy(true);try{guardRoom();const a=await readMessages(S.r);if(epoch!==S.epoch||!isCurrent())return;const b=bundleFor(g,a);S.bundle=b;b.cleanupSnapshot=deleteSnapshot(a);S.left=b.index;S.right=b.index===0?1:0;S.notice=b.safe?'':'화면과 서버의 답변 번호가 일치하지 않아 읽기·편집만 가능해요. 서버 적용은 잠겼어요.'}catch(e){S.notice=e.message}finally{if(epoch===S.epoch)busy(false)}}
function addText(s){S.draft.push(s);S.dirty=true;note('편집본에 담았어요. '+S.draft.length+'개 문단');const c=root.querySelector('.draftCount');if(c)c.textContent='편집 '+S.draft.length;const f=root.querySelector('.draftFooter');if(f)f.textContent='편집본 보기 ('+S.draft.length+')'}
async function copyText(t){try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(t)}else{const a=el('textarea');a.value=t;root.append(a);a.select();const ok=document.execCommand('copy');a.remove();if(!ok)throw Error()}note('복사했어요.')}catch{note('복사할 수 없어요. 편집 탭에서 직접 복사해 주세요.')}}
async function archiveText(text,label){if(!text.trim()){note('보관할 내용이 없어요.');return}if(S.busy)return;busy(true);try{guardRoom();const list=await saved(S.r);if(list.filter(x=>x.kind==='favorite').length>=60)throw Error('이 방의 보관함이 가득 찼어요(60개). 기존 항목을 정리해 주세요.');await saveEntry({key:uuid(),room:S.r,kind:'favorite',label,text,date:Date.now()});note('이 채팅방 보관함에 저장했어요.')}catch(e){note(e.message)}finally{busy(false)}}
async function openArchive(){if(S.busy)return;S.tab='archive';S.archiveDetail=null;busy(true);try{guardRoom();S.archives=(await saved(S.r)).sort((a,b)=>b.date-a.date);S.notice='이 브라우저에만 보관돼요. 다른 기기와 자동 동기화되지 않아요.'}catch(e){S.notice=e.message}finally{busy(false)}}
function askApply(replacement){const b=S.bundle;if(!b?.safe||!currentTarget(b)){note('현재 화면의 답변이 바뀌었거나 확인되지 않아요. 다시 불러와 주세요.');return}const text=typeof replacement==='string'?replacement:joined();if(!text.trim()){note('편집할 내용을 먼저 담아 주세요.');return}if(text.includes('<!--RP_CONTEXT_MANAGER_START')||text.includes('<rp_context_manager')){note('편집본에 관리용 데이터가 포함되어 있어요. 제거한 뒤 적용해 주세요.');return}if(normalize(text)===normalize(body(b.target))){note('현재 답변과 내용이 같아요.');return}S.confirm={kind:'apply',before:raw(b.target),after:text,room:S.r,message:id(b.target),target:b};render()}
function askRestore(e){if(e.kind!=='backup'||e.room!==S.r||!e.before||!e.after)return;S.confirm={kind:'restore',before:e.after,after:e.before,entry:e,room:e.room,message:e.message};render()}
async function commit(){
 const c=S.confirm;if(!c||S.busy)return;S.confirm=null;busy(true);let attempted=false,backup=null;
 try{guardRoom();if(c.room!==S.r)throw Error('방이 바뀌었어요.');if(c.kind==='apply'&&!currentTarget(c.target))throw Error('화면 답변이 바뀌었어요. 다시 열어 주세요.');
 const freshList=await readMessages(c.room);const fresh=freshList.find(m=>id(m)===c.message);guardRoom();if(!good(fresh)||raw(fresh)!==c.before)throw Error('서버 답변이 변경되어 있어요. 안전을 위해 적용하지 않았어요.');
 if(c.kind==='apply'&&(!currentTarget(c.target)||fresh.parentTurnId!==c.target.target.parentTurnId||!bundleFor(c.target.group,freshList).safe||bundleFor(c.target.group,freshList).variants.map(id).join(',')!==c.target.variants.map(id).join(',')))throw Error('리롤 묶음이 달라졌어요.');
 if(c.kind==='restore'){const shown=groups().find(g=>gid(g)===c.message);if(!shown)throw Error('복구할 원본 답변을 크랙 화면에서 먼저 선택해 주세요.');}
 const after=c.kind==='apply'?c.after+splitContext(c.before).suffix:c.after;
 const finalBefore=c.before;
 const records=await saved(c.room);if(records.filter(x=>x.kind==='backup').length>=100)throw Error('원본 백업이 100개예요. 보관함을 정리하기 전에는 변경하지 않아요.');
 backup={key:uuid(),room:c.room,kind:'backup',message:c.message,label:c.kind==='restore'?'복구 전 답변':'수정 전 원본',before:finalBefore,after,date:Date.now(),state:'대기'};
 await saveEntry(backup);
 guardRoom();const latestList=await readMessages(c.room);const latest=latestList.find(m=>id(m)===c.message);guardRoom();
 if(!good(latest)||raw(latest)!==finalBefore||c.kind==='apply'&&(!currentTarget(c.target)||!bundleFor(c.target.group,latestList).safe||bundleFor(c.target.group,latestList).variants.map(id).join(',')!==c.target.variants.map(id).join(','))||c.kind==='restore'&&!groups().some(g=>gid(g)===c.message))throw Error('백업 후 답변이 바뀌었어요. 서버 변경을 중단했습니다.');
 attempted=true;await patch(c.room,c.message,after);
 const verify=(await readMessages(c.room)).find(m=>id(m)===c.message);
 if(!verify||normalize(raw(verify))!==normalize(after))throw Error('서버에서 변경 내용을 확인하지 못했어요. 새로고침 후 보관함과 실제 답변을 확인해 주세요.');
 try{await put({...backup,state:'확인 완료'})}catch{}
 S.dirty=false;S.draft=[];S.bundle=null;S.list=groups();S.tab='answers';
 S.notice=c.kind==='restore'?'원본 복구를 서버에서 확인했어요. 화면을 새로고침해 주세요.':'수정한 답변을 서버에서 확인했어요. 화면을 새로고침해 주세요.';
 S.reload=true;S.reloadReason='edit';
 }catch(e){if(backup&&!attempted){try{await put({...backup,state:'변경 중단'})}catch{}}if(backup&&attempted){try{await put({...backup,state:'저장 결과 확인 필요'})}catch{}}S.notice=e.message+(attempted?' (원본은 백업되어 있어요. 다시 적용하지 말고 먼저 확인해 주세요.)':'');}
 finally{busy(false)}
}
function render(){
 if(!S.open)return;
 const previous=root.querySelector('.main'),scroll=previous?.scrollTop||0,oldTab=previous?.dataset.tab;
 clearMeters();overlay.replaceChildren();const panel=el('section','panel');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','포켓 리롤');overlay.append(panel);
 const header=el('header','header'),brand=el('div','brand'),titles=el('div');brand.append(pawGlyph());titles.append(el('div','title','포켓 리롤'),el('div','sub','POCKET REROLL · v'+VERSION));const options=button('⚙',()=>{if(S.busy)return;S.tab=S.tab==='settings'?'answers':'settings';render()},'icon ghost');options.setAttribute('aria-label','표시 설정');header.append(brand,titles,el('div','spacer'),options,button('×',close,'icon ghost'));panel.append(header);
 const nav=el('nav','nav');for(const [k,t] of [['answers','답변'],['edit','편집 '+S.draft.length],['archive','보관함']]){const b=button(t,()=>{if(S.busy)return;if(k==='archive')openArchive();else{S.tab=k;S.archiveDetail=null;render()}},S.tab===k?'active':'');if(k==='edit')b.classList.add('draftCount');nav.append(b)}panel.append(nav,el('div','notice',S.notice));
 const main=el('main','main');main.dataset.tab=S.tab;panel.append(scrollFrame(main,true));
 if(S.tab==='answers')renderAnswers(main);
 if(S.tab==='cleanup')renderCleanup(main);
 if(S.tab==='edit')renderEdit(main);
 if(S.tab==='archive')renderArchive(main);
 if(S.tab==='settings')renderSettings(main);
 const footer=el('footer','footer');if(S.reload){footer.append(button('화면 새로고침',()=>{if(S.reloadReason==='cleanup'&&!cleanupReloadSafe(S.r)&&!window.confirm('작성 중인 내용이 남아 있을 수 있어요. 저장하거나 복사했나요? 새로고침할까요?'))return;location.reload()},'primary'))}else if(S.tab==='answers'&&S.bundle){footer.append(button('다른 묶음',()=>{if(S.dirty&&!confirm('현재 편집본을 지울까요?'))return;S.bundle=null;S.draft=[];S.dirty=false;S.list=groups();S.notice='';render()}),button('편집본 보기 ('+S.draft.length+')',()=>{S.tab='edit';render()},'primary draftFooter'))}
 else if(S.tab==='cleanup'){const selected=S.cleanupIds.size;const run=button(selected+'개 삭제',askDelete,'danger deleteSubmit');run.disabled=!selected||!deleteEligible(S.bundle);footer.append(button('답변으로 돌아가기',()=>{S.tab='answers';S.cleanupIds.clear();render()}),run)}
 else if(S.tab==='edit'){footer.append(button('복사',()=>copyText(joined())),button('보관',()=>archiveText(joined(),'편집본')),button('현재 답변에 적용',askApply,'primary'))}
 else footer.append(el('div','muted','자동 생성·자동 전송·자동 삭제 없음'));
 panel.append(footer);
 if(S.busy){for(const b of panel.querySelectorAll('button,textarea,select,input'))b.disabled=true}
 if(S.reload){for(const b of panel.querySelectorAll('button'))if(b.textContent!=='화면 새로고침'&&b.textContent!=='×')b.disabled=true}
 if(S.tab===oldTab)main.scrollTop=scroll;
 if(S.confirm){if(S.confirm.kind==='delete')renderDeleteConfirm();else renderConfirm()}queueMeters();
}
function renderSettings(main){
 const c=el('div','card');c.append(el('div','heading','아이콘 표시 방식'),el('p','muted','원하는 위치에서 포켓 리롤을 열어 주세요.'));
 for(const [mode,label,desc] of [['inline','답변 옆','리롤 답변이 있는 곳에만 발바닥 아이콘을 표시해요. 공간이 부족하면 이동식 버튼이 나타나요.'],['floating','항상 표시','채팅 화면에 작은 발바닥 아이콘을 띄워요. 드래그해서 원하는 위치에 놓을 수 있어요.']]){
 const b=button('',()=>setMode(mode),'pick '+(prefs.mode===mode?'active':''));b.setAttribute('aria-pressed',String(prefs.mode===mode));b.append(el('div','heading',(prefs.mode===mode?'✓ ':'')+label),el('span','muted',desc));c.append(b)
 }main.append(c);
 const u=el('div','card'),actions=el('div','row');
 u.append(el('div','heading','업데이트'),el('p','muted','설치된 버전 v'+VERSION));
 const check=button(manualChecking?'확인 중…':'업데이트 확인',manualCheckUpdates,'primary');check.disabled=manualChecking;
 actions.append(check);
 if(manualUpdate&&versionCmp(manualUpdate.version,VERSION)>0){
  const install=el('a','btn','업데이트');install.href=UPDATE_INSTALL;install.target='_blank';install.rel='noopener noreferrer';actions.append(install);
 }
 u.append(actions);
 if(manualMessage){const msg=el('p','muted',manualMessage);msg.setAttribute('role','status');u.append(msg)}
 main.append(u);
}
function renderAnswers(main){
 const b=S.bundle;
 if(!b){const bar=el('div','bar');bar.append(el('span','heading','리롤한 답변 선택'),el('div','spacer'),button('목록 새로 읽기',()=>{S.list=groups();render()}));main.append(bar);if(!S.list.length){main.append(el('div','empty','리롤한 답변이 화면에 없어요.\n크랙에서 답변을 리롤하거나 답변 비교 버튼이 있는 턴을 먼저 열어 주세요.'));return}
 S.list.slice().reverse().forEach(g=>{const c=compare(g);const p=button('',()=>selectGroup(g),'pick');p.append(el('div','heading','답변 '+(c.index+1)+' / '+c.total),el('span','muted',short(g.innerText||'리롤 답변',115)));main.append(p)});return}
 const bar=el('div','bar');bar.append(el('span','badge','현재 적용 대상 '+(b.index+1)+'번'),el('span','muted',b.variants.length+'개 답변'),el('div','spacer'));const side=button(S.side?'한 답변씩 보기':'나란히 비교',()=>{S.side=!S.side;render()},'desktop');bar.append(button('답변 정리',()=>{S.tab='cleanup';S.cleanupIds.clear();render()},'danger'),side);main.append(bar);
 const panes=el('div','panes'+(S.side&&innerWidth>650?' double':''));main.append(panes);
 renderSource(panes,'left');if(S.side&&innerWidth>650)renderSource(panes,'right');
}
// User-confirmed deletion only, newest verified reply group. Save and verify
// text copies before mutation; confirm the exact surviving rows after each request.
function deleteSnapshot(list){
 if(!Array.isArray(list))throw Error('메시지 목록을 확인할 수 없어요.');
 return list.map(m=>({id:id(m),role:String(m?.role||''),parent:String(m?.parentTurnId||''),owner:String(m?.chatId||''),raw:raw(m)}));
}
function sameRows(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function deleteEligible(b,rows=b?.cleanupSnapshot){
 if(!b?.safe||!currentTarget(b)||!Array.isArray(rows)||!rows.length||!b.target.parentTurnId)return false;
 const seen=new Set();
 if(rows.some(m=>!validId(m.id)||seen.has(m.id)||(seen.add(m.id),false)))return false;
 const chatRows=rows.filter(m=>/^(assistant|user)$/i.test(m.role));
 const parent=String(b.target.parentTurnId);
 // Never touch old turns, user messages, shared branch ancestors, or ambiguous groups.
 if(!chatRows.length||chatRows[0].role.toLowerCase()!=='assistant'||chatRows[0].parent!==parent)return false;
 const variants=chatRows.filter(m=>m.role.toLowerCase()==='assistant'&&m.parent===parent);
 if(variants.length!==b.variants.length||!sameRows(variants.map(m=>m.id).slice().sort(),b.variants.map(id).slice().sort()))return false;
 if(chatRows.slice(0,variants.length).some(m=>m.role.toLowerCase()!=='assistant'||m.parent!==parent))return false;
 if(variants.some(m=>m.owner&&m.owner!==b.room))return false;
 return b.variants.every(m=>{const row=variants.find(v=>v.id===id(m));return !!row&&row.raw===raw(m)&&good(m)});
}
function cleanupCandidates(b){return b.variants.filter(m=>id(m)!==id(b.target))}
function renderCleanup(main){
 const b=S.bundle;if(!b){main.append(el('div','empty','답변을 먼저 불러와 주세요.'));return}
 const eligible=deleteEligible(b);
 main.append(el('div','heading','리롤 답변 정리'),el('p','muted','현재 채택한 답변은 보호해요. 가장 최근 턴에서만 정리할 수 있어요.'));
 if(!eligible){
  main.append(el('div','card dangerText','삭제 대상이 명확하지 않거나 가장 최근 답변이 아니에요. 서버 삭제는 잠겨 있어요.'));
  const d=b.diagnostic||{},rows=b.cleanupSnapshot||[],chats=rows.filter(m=>/^(assistant|user)$/i.test(m.role)),parent=String(b.target.parentTurnId);
  const info=el('div','card');info.append(el('div','heading','답변 목록 확인 정보'),el('p','muted','본문·계정정보·채팅방 ID는 표시하지 않아요. 이 부분을 캡처해 보내 주세요.'));
  const checks=[
   '크랙 화면: '+d.screenIndex+' / '+d.screenTotal,
   '서버에서 읽은 답변: '+d.usable+'개 (같은 턴 전체 '+d.allSiblings+'개)',
   '서버 선택 위치: 정방향 '+d.forwardIndex+'번 · 역방향 '+d.reverseIndex+'번',
   '제외된 답변: '+d.excluded+'개 · 중복 '+d.duplicate+'개',
   '현재 화면 일치: '+(currentTarget(b)?'예':'아니요'),
   '가장 최근 턴: '+(chats[0]?.role.toLowerCase()==='assistant'&&chats[0]?.parent===parent?'예':'아니요'),
   '다른 방에서 가져온 답변: '+(chats.some(m=>m.parent===parent&&m.owner&&m.owner!==b.room)?'있음':'없음'),
   '메시지 ID 누락·중복: '+(rows.some(m=>!validId(m.id))||new Set(rows.map(m=>m.id)).size!==rows.length?'있음':'없음')
  ];for(const t of checks)info.append(el('div','block',t));main.append(info);return}
 const bar=el('div','bar');bar.append(el('span','heading',b.variants.length+'개 답변 · '+S.cleanupIds.size+'개 선택'),el('div','spacer'),button('현재 답변만 남기기',()=>{S.cleanupIds=new Set(cleanupCandidates(b).map(id));render()}),button('선택 해제',()=>{S.cleanupIds.clear();render()}));main.append(bar);
 b.variants.forEach((m,i)=>{
  const protectedRow=id(m)===id(b.target),row=el('div','card cleanupRow'+(protectedRow?' protected':'')),tick=el('input');tick.type='checkbox';tick.checked=S.cleanupIds.has(id(m));tick.disabled=protectedRow;tick.setAttribute('aria-label','답변 '+(i+1)+' 삭제 선택');
  tick.addEventListener('change',()=>{if(protectedRow||S.busy)return;if(tick.checked)S.cleanupIds.add(id(m));else S.cleanupIds.delete(id(m));render()});
  const inner=el('div','cleanupText'),title=el('div','row');title.append(el('div','heading','답변 '+(i+1)));if(protectedRow)title.append(el('span','badge','현재 · 보호'));
  const p=el('div','cleanupSnippet',short(body(m),160));inner.append(title,p);
  const detail=button('전문 보기',()=>{const open=p.dataset.full==='1';p.dataset.full=open?'0':'1';p.textContent=open?short(body(m),160):body(m);detail.textContent=open?'전문 보기':'접기';queueMeters()},'ghost');inner.append(detail);row.append(tick,inner);main.append(row);
 });
 main.append(el('p','muted','삭제할 답변은 텍스트 사본으로 먼저 보관해요. 사본으로 서버 리롤 답변을 되살릴 수는 없어요.'));
}
function askDelete(){
 const b=S.bundle;if(S.busy||!deleteEligible(b))return;
 if(S.dirty){note('작성 중인 편집본을 먼저 보관하거나 비워 주세요.');return}
 const selected=cleanupCandidates(b).filter(m=>S.cleanupIds.has(id(m)));
 if(!selected.length||selected.length!==S.cleanupIds.size)return;
 S.confirm={kind:'delete',room:S.r,target:b,ids:selected.map(id)};render();
}
function renderDeleteConfirm(){
 const c=S.confirm,cover=el('div','confirm'),box=el('div','confirmBox deleteConfirm');cover.append(box);overlay.append(cover);
 box.setAttribute('role','alertdialog');box.setAttribute('aria-label','리롤 답변 삭제 확인');box.setAttribute('aria-modal','true');
 box.append(el('div','heading','답변 '+c.ids.length+'개를 삭제할까요?'),el('p','muted','삭제하면 되돌릴 수 없어요. 텍스트 사본은 보관함에 남아요.'));
 const row=el('div','row deleteActions');row.append(button('취소',()=>{S.confirm=null;render()}),button('삭제',commitDelete,'deleteSubmit'));box.append(row);
}
// Reload only after all deletions are verified, and only if a known native
// composer is present and empty. Unknown input state always falls back to manual.
function cleanupReloadSafe(r){
 try{
  if(!r||room()!==r||document.hidden||!S.open||S.busy||S.dirty||S.draft.length)return false;
  const shown=e=>!!e?.getClientRects().length&&!e.closest('[hidden],[inert],[aria-hidden="true"]');
  const known='.__chat_input_textarea[contenteditable="true"],[contenteditable="true"][data-placeholder*="메시지"],textarea[placeholder*="메시지"],textarea[aria-label*="메시지"]';
  const editors=[...document.querySelectorAll(known)].filter(e=>shown(e)&&!e.closest(GROUP+', [role="dialog"],.wrtn-markdown'));
  const candidates=editors.filter(e=>!editors.some(p=>p!==e&&p.contains(e)));
  if(candidates.length!==1)return false;
  const composer=candidates[0];
  if(composer.disabled||composer.readOnly||composer.getAttribute('aria-disabled')==='true')return false;
  const hasText=e=>{
   if(typeof e.value==='string'&&e.value.length)return true;
   if((e.textContent||'').replace(/[\u200b\ufeff]/g,'').length)return true;
   if(e.editor?.getText?.().replace(/[\u200b\ufeff]/g,'').length)return true;
   return !!e.querySelector?.('img,video,audio,svg,[data-type],[data-mention],[data-node-view-wrapper],[contenteditable="false"],[data-attachment]');
  };
  if(hasText(composer))return false;
  // A visible editor anywhere else may contain unsaved edits; never reload it.
  const forms=[...document.querySelectorAll('textarea,[contenteditable="true"],input:not([type]),input[type="text"],input[type="search"]')];
  if(forms.some(e=>shown(e)&&e!==composer&&!composer.contains(e)&&(e.closest(GROUP)||hasText(e))))return false;
  if([...document.querySelectorAll('input[type="file"]')].some(e=>e.files?.length))return false;
  const active=document.activeElement;
  if(active&&active!==host&&active.matches('input,textarea,[contenteditable="true"]'))return false;
  if([...document.querySelectorAll('dialog[open],[aria-modal="true"],[aria-busy="true"]')].some(shown))return false;
  if([...document.querySelectorAll('button,[role="button"]')].some(b=>shown(b)&&!b.disabled&&/^(?:생성\s*(?:중단|취소)|답변\s*(?:중단|취소)|응답\s*(?:중단|취소)|전송\s*중단|중단|stop generating|stop generation)$/i.test((b.getAttribute('aria-label')||b.title||b.textContent||'').trim())))return false;
  // Attachments and composer chips are often siblings, not children of its editor.
  let shell=composer;
  for(let i=0;i<5&&shell.parentElement;i++){shell=shell.parentElement;if(shell.querySelector('button[aria-label="메시지 보내기"]'))break}
  if(shell.querySelector('[data-attachment],[data-mention],[data-file-id],button[aria-label*="첨부 삭제"],button[aria-label*="첨부 제거"]'))return false;
  // Avoid losing another extension's open editor/dialog; only inspect top-level shadow hosts.
  for(const h of document.body.children){
   if(h===host||!h.shadowRoot)continue;
   if([...h.shadowRoot.querySelectorAll('dialog[open],[aria-modal="true"],textarea,[contenteditable="true"]')].some(e=>shown(e)&&(e.matches('dialog,[aria-modal="true"]')||hasText(e))))return false;
  }
  return true;
 }catch{return false}
}
function requestCleanupRefresh(r){
 if(!cleanupReloadSafe(r)){note(S.notice+' 작성 중인 내용이나 화면 상태를 확인한 뒤 새로고침해 주세요.');return}
 const epoch=S.epoch;
 note(S.notice+' 자동 새로고침 중…');
 setTimeout(()=>{
  if(S.epoch!==epoch||!S.reload||S.reloadReason!=='cleanup'||!cleanupReloadSafe(r)){
   if(S.open&&S.epoch===epoch&&S.reload)note('삭제는 확인됐어요. 먼저 작성 중인 내용을 확인한 뒤 새로고침해 주세요.');
   return;
  }
  location.reload();
 },450);
}

function validateAfterDelete(before,after,mid){
 const expected=before.filter(m=>m.id!==mid);
 // A full 200-message page may reveal at most one older row at its tail.
 if(before.length!==expected.length+1||after.some(m=>m.id===mid)||after.length<expected.length||after.length>expected.length+(before.length===200?1:0))return false;
 if(!sameRows(expected,after.slice(0,expected.length)))return false;
 const ids=new Set();return after.every(m=>validId(m.id)&&!ids.has(m.id)&&(ids.add(m.id),true));
}
async function commitDelete(){
 const c=S.confirm;if(!c||c.kind!=='delete'||S.busy)return;
 S.confirm=null;busy(true);let attempted=0,verified=0,backups=[],complete=false;
 try{
  guardRoom();const b=c.target;if(c.room!==S.r||!deleteEligible(b)||S.dirty||!c.ids.length||new Set(c.ids).size!==c.ids.length||c.ids.some(mid=>!cleanupCandidates(b).some(m=>id(m)===mid)))throw Error('삭제 대상이 달라졌어요.');
  let before=deleteSnapshot(await readMessages(c.room));guardRoom();
  if(!sameRows(before,b.cleanupSnapshot)||!deleteEligible(b,before))throw Error('서버 답변이 바뀌었어요. 다시 열어 주세요.');
  const records=await saved(c.room);
  if(records.filter(e=>e.kind==='deleted').length+c.ids.length>60)throw Error('삭제 전 사본 보관함이 가득 찼어요. 기존 사본을 정리해 주세요.');
  // All selected text must be durably copied before the first server mutation.
  for(const mid of c.ids){
   const i=b.variants.findIndex(m=>id(m)===mid),m=b.variants[i],entry={key:uuid(),room:c.room,kind:'deleted',message:mid,label:'삭제 전 답변 '+(i+1),text:raw(m),date:Date.now(),state:'삭제 대기'};
   await saveEntry(entry);backups.push(entry);
  }
  for(const mid of c.ids){
   guardRoom();if(!currentTarget(b))throw Error('크랙 화면의 답변이 바뀌었어요. 남은 삭제를 중단했어요.');
   const fresh=deleteSnapshot(await readMessages(c.room));guardRoom();
   if(!currentTarget(b)||!sameRows(fresh,before)||!fresh.some(m=>m.id===id(b.target))||!fresh.some(m=>m.id===mid&&m.parent===String(b.target.parentTurnId)&&m.role.toLowerCase()==='assistant'))throw Error('답변 목록이 바뀌었어요. 남은 삭제를 중단했어요.');
   attempted++;
   // No retry on uncertain outcome; verify the exact surviving rows.
   await request('/chats/'+c.room+'/messages/'+mid,{method:'DELETE'});
   const after=deleteSnapshot(await readMessages(c.room));
   if(!validateAfterDelete(before,after,mid))throw Error('선택한 답변만 삭제됐는지 확인하지 못했어요. 추가 삭제를 중단했어요.');
   verified++;try{await put({...backups[verified-1],state:'삭제 확인 완료'})}catch{}
   before=after;guardRoom();
  }
  complete=true;S.notice=verified+'개 답변 삭제를 서버에서 확인했어요. 새로고침 후 크랙에서 리롤할 수 있어요.';
 }catch(e){
  S.notice=(verified?verified+'개 삭제 확인 · ':'')+e.message+(attempted?' 새로고침 후 실제 답변을 확인해 주세요. 자동 재시도하지 않아요.':' 서버 삭제 요청은 보내지 않았어요.');
 }finally{
  for(let i=verified;i<backups.length;i++)try{await put({...backups[i],state:i<attempted?'결과 확인 필요':'삭제 요청 안 함'})}catch{}
  S.cleanupIds.clear();
  if(attempted){S.reload=true;S.reloadReason='cleanup';S.bundle=null;S.tab='answers';}
  busy(false);
  if(complete&&verified===c.ids.length&&verified>0)requestCleanupRefresh(c.room);
 }
}

function renderSource(panes,slot){
 const bundle=S.bundle,idx=S[slot],m=bundle.variants[idx],pane=el('div','pane'),chips=el('div','chips');
 bundle.variants.forEach((v,i)=>{const b=button(String(i+1)+(i===bundle.index?' · 현재':''),()=>{S[slot]=i;render();const main=root.querySelector('.main');if(main)main.scrollTop=0},'chip '+(idx===i?'active':''));chips.append(b)});pane.append(chips);
 const card=el('div','card'),bar=el('div','bar');bar.append(el('span','heading','답변 '+(idx+1)),el('div','spacer'),button('전체 담기',()=>addText(body(m))),button('보관',()=>archiveText(body(m),'답변 '+(idx+1))));if(idx!==bundle.index)bar.append(button('이 답변으로 교체',()=>{if(S.dirty&&!confirm('현재 편집본 대신 이 답변으로 교체할까요? 적용에 성공하면 편집본은 비워져요.'))return;askApply(body(m))},'primary'));card.append(bar);
 for(const p of blocks(body(m))){const row=el('div','paragraph');row.append(el('div','copy',p),button('+',()=>addText(p),'add'));card.append(row)}pane.append(card);panes.append(pane)
}
function renderEdit(main){
 if(!S.draft.length){main.append(el('div','empty','답변에서 원하는 문단 옆 + 버튼을 눌러 담아 주세요.'));return}
 const bar=el('div','bar');bar.append(el('span','heading',S.draft.length+'개 항목 · '+joined().length+'자'),el('div','spacer'),button('비우기',()=>{if(confirm('편집본을 비울까요?')){S.draft=[];S.dirty=false;render()}},'danger'));main.append(bar);
 S.draft.forEach((t,i)=>{const c=el('div','card'),r=el('div','row');r.append(el('span','badge','문단 '+(i+1)),el('div','spacer'),button('↑',()=>move(i,-1)),button('↓',()=>move(i,1)),button('삭제',()=>{S.draft.splice(i,1);S.dirty=true;render()},'danger'));const a=el('textarea','editor');a.value=t;a.rows=Math.min(7,Math.max(3,t.split('\n').length));a.addEventListener('input',()=>{S.draft[i]=a.value;S.dirty=true;bar.firstChild.textContent=S.draft.length+'개 항목 · '+joined().length+'자'});c.append(r,scrollFrame(a));main.append(c)});
 main.append(button('빈 문단 추가',()=>{S.draft.push('');S.dirty=true;render()}));
}
function move(i,d){let j=i+d;if(j<0||j>=S.draft.length)return;[S.draft[i],S.draft[j]]=[S.draft[j],S.draft[i]];S.dirty=true;render()}
function renderArchive(main){
 if(S.archiveDetail){const e=S.archiveDetail;main.append(button('‹ 보관함',()=>{S.archiveDetail=null;render()}),el('div','heading',e.label),el('div','preview',e.kind==='favorite'?e.text:e.kind==='deleted'?splitContext(e.text).body:splitContext(e.before).body));const r=el('div','bar');r.append(button('복사',()=>copyText(e.kind==='favorite'?e.text:e.kind==='deleted'?splitContext(e.text).body:splitContext(e.before).body)));if(e.kind==='favorite'||e.kind==='deleted')r.append(button('편집본에 담기',()=>{addText(e.kind==='deleted'?splitContext(e.text).body:e.text);S.tab='edit';render()},'primary'));else r.append(button('원본 복구',()=>askRestore(e),'primary'));if(e.kind==='deleted')main.append(el('p','muted','삭제 전 텍스트 사본이에요. 크랙의 리롤 답변 자체를 복원할 수는 없어요.'));main.append(r);return}
 if(!S.archives.length){main.append(el('div','empty','아직 보관한 답변이 없어요.'));return}
 for(const e of S.archives){const c=el('div','card'),r=el('div','row');r.append(el('span','badge',e.kind==='favorite'?'보관':e.kind==='deleted'?'삭제 전 사본':'원본 백업'),el('span','heading',e.label),el('div','spacer'),button('열기',()=>{S.archiveDetail=e;render()}),button('삭제',async()=>{if(S.busy||!confirm(e.kind==='backup'?'원본 백업을 삭제할까요? 이후 이 백업으로 복구할 수 없어요.':e.kind==='deleted'?'삭제 전 텍스트 사본을 지울까요?':'보관한 답변을 삭제할까요?'))return;busy(true);try{guardRoom();await remove(e.key);S.archives=await saved(S.r);S.archives.sort((a,b)=>b.date-a.date)}catch(err){note(err.message)}finally{busy(false)}},'danger'));c.append(r,el('div','muted',new Date(e.date).toLocaleString('ko-KR')+(e.state?' · '+e.state:'')),el('div','block',short(e.kind==='favorite'?e.text:e.kind==='deleted'?splitContext(e.text).body:splitContext(e.before).body,160)));main.append(c)}
}
function renderConfirm(){const c=S.confirm,cover=el('div','confirm'),box=el('div','confirmBox');cover.append(box);overlay.append(cover);box.append(el('div','heading',c.kind==='restore'?'원본 답변을 복구할까요?':'편집본을 현재 답변에 적용할까요?'),el('p','muted','크랙 서버에 저장된 답변이 수정돼요. 원본을 먼저 백업하며 다른 답변은 삭제하지 않아요.'),el('div','muted','기존 답변'),el('div','preview',splitContext(c.before).body),el('div','muted','변경할 답변'),el('div','preview',splitContext(c.after).body));let r=el('div','bar');r.append(button('취소',()=>{S.confirm=null;render()}),button('백업 후 '+(c.kind==='restore'?'복구':'적용'),commit,'primary'));box.append(r)}
document.addEventListener('keydown',e=>{if(S.open&&e.key==='Escape'&&!S.busy){if(S.confirm){S.confirm=null;render()}else close()}});
function tick(){const r=room();if(r!==S.r&&!S.open)S.reload=false;if(S.open&&r!==S.r&&!S.busy){S.open=false;S.epoch++;S.draft=[];S.bundle=null;S.dirty=false;S.reload=false;overlay.hidden=true;clearMeters();overlay.replaceChildren()}refreshLaunchers()}
// Independent version notices: never modify chat, page storage outside our DB, or update automatically in page.
const VERSION_KEY='release-notice-v1';
const versionNumber=v=>typeof v==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v)?v.split('.').map(Number):null;
function versionCmp(a,b){const x=versionNumber(a),y=versionNumber(b);if(!x||!y)return x?1:y?-1:0;for(let i=0;i<3;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);return 0}
const UPDATE_INTERVAL=60000,UPDATE_ENTRY_COOLDOWN=10000;
let pendingUpdate=null,updateCover=null,checkingUpdate=false,nextCheck=0;
let urgentUpdate=true,lastUpdateRoom='',manualChecking=false,manualMessage='',manualUpdate=null,metaProbe=null;
let volatileVersionState={key:VERSION_KEY,room:'',kind:'update-status',installed:VERSION,seen:'',checkedAt:0};
let versionStorageFailed=false;
async function persistVersionState(change){
 const d=await db();return new Promise((resolve,reject)=>{
  const tx=d.transaction('entries','readwrite'),store=tx.objectStore('entries'),q=store.get(VERSION_KEY);let result;
  q.onsuccess=()=>{try{const state=q.result?.kind==='update-status'?q.result:{key:VERSION_KEY,room:'',kind:'update-status',installed:VERSION,seen:'',checkedAt:0};result=change(state);store.put(state)}catch(e){tx.abort()}};
  tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(Error('업데이트 확인 저장소를 사용할 수 없어요.'));
 });
}
// Update notifications must not stop when the optional archive storage fails.
async function changeVersionState(change){
 if(!versionStorageFailed){
  let snapshot;
  try{
   const result=await persistVersionState(state=>{const result=change(state);snapshot=JSON.parse(JSON.stringify(state));return result});
   if(snapshot)volatileVersionState=snapshot;
   return result;
  }catch{versionStorageFailed=true}
 }
 return change(volatileVersionState);
}
function parseUpdateMeta(source){
 if(typeof source!=='string'||source.length>32768||!source.startsWith('// ==UserScript=='))return null;
 const v=source.match(/^\s*\/\/\s*@version\s+(\S+)\s*$/m)?.[1];if(!versionNumber(v))return null;
 let notes=[];try{const x=JSON.parse(source.match(/^\/\/ release-notes: (.+)$/m)?.[1]||'[]');if(Array.isArray(x))notes=x.filter(t=>typeof t==='string'&&t.trim()).slice(0,3).map(t=>t.trim().slice(0,100))}catch{}
 return {version:v,notes:notes.length?notes:['새 버전이 공개됐어요.']};
}
function readUpdateMeta(){
 // Parallel callers share a single small, public metadata request.
 if(metaProbe)return metaProbe;
 metaProbe=(async()=>{
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
  try{
   const response=await fetch(UPDATE_META+'?check='+Date.now(),{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
   if(!response.ok)return null;
   return parseUpdateMeta(await response.text());
  }catch{return null}finally{clearTimeout(timeout)}
 })().finally(()=>{metaProbe=null});
 return metaProbe;
}
function refreshUpdateSettings(){if(S.open&&S.tab==='settings'&&!S.busy)render()}
async function manualCheckUpdates(){
 if(manualChecking||S.busy)return;
 manualChecking=true;manualMessage='최신 버전을 확인하고 있어요.';manualUpdate=null;refreshUpdateSettings();
 try{
  const remote=await readUpdateMeta();
  if(!remote){manualMessage='업데이트를 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.';return}
  manualUpdate=remote;
  manualMessage=versionCmp(remote.version,VERSION)>0?'새 버전 v'+remote.version+'이 있어요!':'현재 최신 버전이에요.';
  await changeVersionState(state=>{
   state.checkedAt=Date.now();
   if(versionCmp(remote.version,VERSION)>0){state.available=remote;if(versionCmp(remote.version,state.seen)>0)pendingUpdate=remote}
   else state.available=null;
  });
  nextCheck=Date.now()+UPDATE_INTERVAL;
 }catch{manualMessage='업데이트를 확인하지 못했어요. 다시 시도해 주세요.'}
 finally{manualChecking=false;refreshUpdateSettings()}
}
function dismissUpdate(){updateCover?.remove();updateCover=null}
function showUpdate(info){
 const cover=el('div','updateCover'),box=el('section','updateBox'),head=el('div','updateHead');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','포켓 리롤 업데이트');cover.append(box);
 const x=button('×',dismissUpdate);x.className='updateClose';x.setAttribute('aria-label','업데이트 알림 닫기');
 head.append(pawGlyph(),el('div','updateTitle','포켓 리롤 업데이트'),el('span','spacer'),x);
 box.append(head,el('div','updateVersion',info.installed?'v'+VERSION+' 업데이트 완료':'v'+VERSION+' → v'+info.version));
 const notes=el('div','updateNotes');for(const t of info.notes)notes.append(el('div',null,'• '+t));box.append(notes);
 const actions=el('div','updateActions'),dismiss=button(info.installed?'확인':'닫기',dismissUpdate);dismiss.className='updateDismiss';actions.append(dismiss);
 if(!info.installed){const install=el('a','updateInstall','업데이트');install.href=UPDATE_INSTALL;install.target='_blank';install.rel='noopener noreferrer';install.addEventListener('click',dismissUpdate);actions.append(install)}
 box.append(actions);updateCover=cover;root.append(cover);
}
let claimingUpdate=false;
async function maybeShowUpdate(){
 if(!pendingUpdate||claimingUpdate||updateCover||S.open||S.busy||!room()||document.hidden)return;
 const info=pendingUpdate;claimingUpdate=true;
 try{
  // Claim across tabs. Keep unshown alerts pending if the panel opens while the DB request runs.
  const claimed=await changeVersionState(state=>{
   if(S.open||S.busy||!room()||document.hidden)return false;
   if(versionCmp(info.version,state.seen)<=0){if(info.installed&&versionCmp(VERSION,state.installed)>0)state.installed=VERSION;return 'seen'}
   const oldSeen=state.seen,oldInstalled=state.installed;state.seen=info.version;if(info.installed&&versionCmp(VERSION,state.installed)>0)state.installed=VERSION;return {oldSeen,oldInstalled}
  });
  if(claimed==='seen'){pendingUpdate=null;return}
  if(claimed&&typeof claimed==='object'){if(!S.open&&!S.busy&&room()&&!document.hidden){pendingUpdate=null;showUpdate(info)}else await changeVersionState(state=>{if(state.seen===info.version){state.seen=claimed.oldSeen;state.installed=claimed.oldInstalled}});}
 }catch{}finally{claimingUpdate=false}
}
async function checkUpdates(){
 if(checkingUpdate||manualChecking||pendingUpdate||updateCover||S.busy||!room()||document.hidden||Date.now()<nextCheck)return;
 checkingUpdate=true;
 const interval=urgentUpdate?UPDATE_ENTRY_COOLDOWN:UPDATE_INTERVAL;
 urgentUpdate=false;nextCheck=Date.now()+UPDATE_INTERVAL;
 try{
  const status=await changeVersionState(state=>{
   if(versionCmp(VERSION,state.installed)>0&&versionCmp(VERSION,state.seen)<=0)state.installed=VERSION;
   if(versionCmp(VERSION,state.installed)>0)return {installed:true};
   const now=Date.now(),age=now-Number(state.checkedAt||0);
   if(versionCmp(state.available?.version,VERSION)>0&&versionCmp(state.available.version,state.seen)>0&&age>=0&&age<UPDATE_INTERVAL)return {cached:state.available};
   if(!state.checkedAt||!Number.isFinite(age)||age>=interval||age<0){state.checkedAt=now;return {fetchNow:true}}
   return {wait:interval-age};
  });
  if(status?.installed)pendingUpdate={version:VERSION,notes:RELEASE_NOTES,installed:true};
  else if(status?.cached)pendingUpdate=status.cached;
  else if(status?.wait>0){nextCheck=Date.now()+status.wait;if(interval===UPDATE_ENTRY_COOLDOWN)urgentUpdate=true;}
  else if(status?.fetchNow){
   const remote=await readUpdateMeta();
   if(remote){
    const eligible=await changeVersionState(state=>{
     state.available=versionCmp(remote.version,VERSION)>0?remote:null;
     return state.available&&versionCmp(remote.version,state.seen)>0;
    });
    if(eligible)pendingUpdate=remote;
   }
  }
  await maybeShowUpdate();
 }catch{}finally{checkingUpdate=false}
}
document.addEventListener('keydown',e=>{if(updateCover&&e.key==='Escape')dismissUpdate()});
function wakeUpdate(){urgentUpdate=true;nextCheck=0}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){wakeUpdate();periodic()}});
window.addEventListener('pageshow',()=>{wakeUpdate();periodic()});
function periodic(){
 tick();
 const r=room();if(r!==lastUpdateRoom){lastUpdateRoom=r;wakeUpdate()}
 if(pendingUpdate)void maybeShowUpdate();else void checkUpdates();
}
setInterval(periodic,1200);periodic();
})();

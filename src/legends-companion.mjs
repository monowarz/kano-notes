// Independent, opt-in screen-space widget. No Kano records or Firebase secrets.
const KEY='kano:legends-companion:v1';
const CUSTOM=typeof __KANO_LEGENDS_ORIGIN__==='string'?__KANO_LEGENDS_ORIGIN__:'';
export function legendsOrigin(value,custom=CUSTOM){
 try{
  const u=new URL(String(value).trim());
  if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.port)return '';
  if(/^([a-z0-9-]+)\.(web\.app|firebaseapp\.com)$/.test(u.hostname)||u.origin===custom)return u.origin;
 }catch{}
 return '';
}
const create=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const clamp=(n,a,b)=>Math.min(Math.max(n,a),Math.max(a,b));
export function createLegendsCompanion(viewport){
 let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
 let state={origin:legendsOrigin(saved.origin),hidden:saved.hidden===true,x:Number.isFinite(saved.x)?clamp(saved.x,0,1):1,y:Number.isFinite(saved.y)?clamp(saved.y,0,1):1};
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
 const shell=create('div','kv-legends'),orb=create('button','kv-legends-orb'),hide=create('button','kv-legends-hide','×'),panel=create('section','kv-legends-panel'),bar=create('header','kv-legends-header'),heading=create('strong','','Legends'),settings=create('button','kv-legends-control','Connect'),close=create('button','kv-legends-control','×'),body=create('div','kv-legends-body');
 orb.type=hide.type=settings.type=close.type='button';orb.title='Open Legends · drag to move';orb.setAttribute('aria-label','Open Legends tasks');orb.setAttribute('aria-expanded','false');hide.title='Hide Legends from Kanvas';hide.setAttribute('aria-label','Hide Legends');close.title='Collapse Legends';close.setAttribute('aria-label','Close Legends panel');
 orb.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 57 19v29L32 60 7 48V19Z" fill="none" stroke="#d4b275" stroke-width="2"/><path d="M15 20 28 28v18l-6-6V31l-7-4zm34 0-13 8v18l6-6V31l7-4zM32 13l4 8-4 5-4-5zm0 20 3 11-3 9-3-9z" fill="#e6c27c"/></svg>';
 bar.append(heading,settings,close);panel.append(bar,body);panel.setAttribute('aria-label','Legends companion');panel.inert=true;panel.hidden=true;shell.append(orb,hide);viewport.append(shell,panel);
 let opened=false,drag=null,suppress=false,timer=0;
 const position=()=>{const w=viewport.clientWidth,h=viewport.clientHeight;if(w<1||h<1)return;const x=12+state.x*Math.max(0,w-80),y=12+state.y*Math.max(0,h-80);shell.style.left=x+'px';shell.style.top=y+'px';};
 const stop=e=>e.stopPropagation();for(const el of [shell,panel])for(const event of ['pointerdown','pointerup','pointermove','wheel','contextmenu','dblclick','keydown'])el.addEventListener(event,stop);
 function renderConnect(){
  body.replaceChildren();const form=create('form','kv-legends-connect'),p=create('p','','Connect your own Legends web app. Sign in inside the panel; your Kanvas data stays separate.'),label=create('label','','Legends HTTPS address'),input=create('input'),go=create('button','kv-legends-connect-go','Connect'),feedback=create('p','kv-legends-feedback');
  input.type='url';input.placeholder='https://your-project.web.app';input.value=state.origin;input.required=true;input.autocomplete='off';label.append(input);go.type='submit';feedback.setAttribute('role','status');form.append(p,label,go,feedback);form.onsubmit=e=>{e.preventDefault();const origin=legendsOrigin(input.value);if(!origin||origin===location.origin){feedback.textContent='Enter a Firebase Hosting address or the exact custom origin allowed in your Kano build.';return}state.origin=origin;save();renderFrame()};body.append(form);
  if(state.origin){const disconnect=create('button','kv-legends-control','Disconnect');disconnect.type='button';disconnect.onclick=()=>{state.origin='';save();renderConnect()};body.append(disconnect)}
  settings.hidden=true;
 }
 function renderFrame(){
  body.replaceChildren();if(!state.origin)return renderConnect();
  const frame=create('iframe','kv-legends-frame');frame.title='Legends — your quests and weekly oaths';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');frame.referrerPolicy='no-referrer';frame.src=state.origin+'/?surface=kano';frame.loading='lazy';
  const link=create('a','kv-legends-open','Open Legends in its own tab');link.href=state.origin;link.target='_blank';link.rel='noopener noreferrer';body.append(frame,link);settings.hidden=false;settings.textContent='Settings';
 }
 function showPanel(){
  if(opened||state.hidden)return;clearTimeout(timer);opened=true;panel.hidden=false;panel.inert=false;orb.setAttribute('aria-expanded','true');renderFrame();requestAnimationFrame(()=>{if(opened)panel.classList.add('open')});
 }
 function collapse(){
  if(!opened)return;opened=false;panel.classList.remove('open');panel.inert=true;orb.setAttribute('aria-expanded','false');
  clearTimeout(timer);timer=setTimeout(()=>{if(!opened){panel.hidden=true;body.replaceChildren()}},180);
 }
 function setHidden(value){state.hidden=!!value;shell.hidden=state.hidden;if(state.hidden)collapse();else position();save()}
 orb.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:shell.offsetLeft,oy:shell.offsetTop,moved:false};orb.setPointerCapture(e.pointerId)});
 orb.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;const w=Math.max(0,viewport.clientWidth-80),h=Math.max(0,viewport.clientHeight-80);state.x=w?clamp((drag.ox+dx-12)/w,0,1):0;state.y=h?clamp((drag.oy+dy-12)/h,0,1):0;position()});
 const finish=e=>{if(drag?.id!==e.pointerId)return;const moved=drag.moved;drag=null;if(moved){suppress=true;save();setTimeout(()=>{suppress=false},0)}};
 orb.addEventListener('pointerup',finish);orb.addEventListener('pointercancel',finish);
 orb.onclick=()=>{if(!suppress)(opened?collapse():showPanel())};hide.onclick=()=>setHidden(true);close.onclick=()=>{collapse();orb.focus()};settings.onclick=renderConnect;
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){collapse();orb.focus()}});
 new ResizeObserver(position).observe(viewport);shell.hidden=state.hidden;position();
 return {visible:()=>!state.hidden,toggle:()=>setHidden(!state.hidden),restore:()=>setHidden(false),collapse,reset:()=>{state.x=1;state.y=1;position();save()}};
}

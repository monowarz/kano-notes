// Native Kanvas object + independent camera locator. Connection URL remains device-local.
const KEY='kano:legends-companion:v1';
const CUSTOM=typeof __KANO_LEGENDS_ORIGIN__==='string'?__KANO_LEGENDS_ORIGIN__:'';
export function legendsOrigin(value,custom=CUSTOM){
 try{const u=new URL(String(value).trim());if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.port)return '';if(/^([a-z0-9-]+)\.(web\.app|firebaseapp\.com)$/.test(u.hostname)||u.origin===custom)return u.origin}catch{}return '';
}
export function createLegendsCompanion(viewport,{icon,hydrate,ensure,focus,repaint}){
 let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
 const state={origin:legendsOrigin(saved.origin),hidden:saved.hidden===true},nodes=new Map();let opened=null;
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
 const locator=document.createElement('button');locator.className='kv-legends-locator';locator.type='button';locator.title='Find Legends on Kanvas';locator.setAttribute('aria-label',locator.title);locator.innerHTML=icon('Legends');viewport.append(locator);hydrate(locator);
 const theme=()=>document.documentElement.dataset.theme==='dark'?'dark':'light';
 function slot(id){return nodes.get(id)?.querySelector('.kv-legends-slot')}
 function render(id){
  const box=slot(id);if(!box)return;const article=nodes.get(id),isOpen=opened===id;
  article.classList.toggle('expanded',isOpen);article.setAttribute('aria-expanded',String(isOpen));
  box.innerHTML='<div class="kv-legends-native-header"><span class="kv-legends-glyph" title="Drag to move · click to open">'+icon('Legends')+'</span>'+(isOpen?'<strong>Legends</strong><button type="button" class="kv-legends-interactive" data-l-control="settings" title="Connection settings" aria-label="Connection settings">'+icon('Settings')+'</button><button type="button" class="kv-legends-interactive" data-l-control="close" aria-label="Collapse Legends">'+icon('X')+'</button>':'<button type="button" class="kv-legends-native-hide kv-legends-interactive" aria-label="Hide Legends" title="Hide Legends">'+icon('X')+'</button>')+'</div>'+(isOpen?'<div class="kv-legends-body kv-legends-interactive"></div>':'');hydrate(box);
  box.querySelector('.kv-legends-native-hide')?.addEventListener('click',()=>setHidden(true));
  if(!isOpen)return;
  box.querySelector('[data-l-control=close]').onclick=()=>collapse();
  box.querySelector('[data-l-control=settings]').onclick=()=>connectForm(id);
  frame(id);
 }
 function connectForm(id){
  const body=slot(id)?.querySelector('.kv-legends-body');if(!body)return;
  body.innerHTML='<form class="kv-legends-connect"><label>Legends web app address<input type="url" required placeholder="https://your-project.web.app"></label><button class="primary" type="submit">Connect</button><p role="status"></p></form>';
  const form=body.querySelector('form');form.querySelector('input').value=state.origin;form.onsubmit=e=>{e.preventDefault();const origin=legendsOrigin(form.querySelector('input').value);if(!origin||origin===location.origin){form.querySelector('p').textContent='Use your Firebase Hosting address or an allowed custom origin.';return}state.origin=origin;save();frame(id)};
  if(state.origin){const b=document.createElement('button');b.className='secondary';b.textContent='Disconnect';b.onclick=()=>{state.origin='';save();connectForm(id)};body.append(b)}
 }
 function frame(id){
  const body=slot(id)?.querySelector('.kv-legends-body');if(!body)return;if(!state.origin)return connectForm(id);body.replaceChildren();
  const f=document.createElement('iframe');f.className='kv-legends-frame';f.title='Legends quests and oaths';f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');f.referrerPolicy='no-referrer';f.src=state.origin+'/?surface=kano&theme='+theme();
  body.append(f);
 }
 function collapse(){if(!opened)return;const id=opened;opened=null;render(id);repaint()}
 function togglePanel(id){if(opened===id){collapse();return}collapse();opened=id;render(id);repaint()}
 function setHidden(v){state.hidden=v;locator.hidden=v;if(v)collapse();for(const node of nodes.values())node.hidden=v;save();repaint()}
 function find(){if(state.hidden)setHidden(false);const id=ensure();if(id)focus(id)}
 locator.onclick=find;locator.hidden=state.hidden;
 new MutationObserver(()=>{for(const node of nodes.values())node.querySelector('iframe')?.contentWindow?.postMessage({type:'kano-theme',theme:theme()},state.origin||location.origin)}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 return {attach(node,id){if(nodes.get(id)===node)return;nodes.set(id,node);render(id)},prune(ids){for(const [id] of nodes)if(!ids.has(id)){nodes.delete(id);if(opened===id)opened=null}},expanded:id=>opened===id,togglePanel,collapse,visible:()=>!state.hidden,toggle:()=>{setHidden(!state.hidden);if(!state.hidden)find()},restore:()=>setHidden(false),reset:find};
}

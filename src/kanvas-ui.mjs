import {decorMarkup,decorIcon,decorDefaults,textStyle,updateLine} from './canvas-decor.mjs';
import {drawingGeometry,linePoints,resizeCorner,oppositeArrow,isDrawingTool} from './canvas-drawing.mjs';
import {formatMarkup} from './canvas-format.mjs';
import {createLegendsCompanion} from './legends-companion.mjs';
// Kanvas uses CSS transforms for the world and screen-space SVG connectors.
// Pointer movement is transient; only completed mutations enter the durable queue.
export function createKanvasUI({C,page,notes,active,title,type,preview,escape,icon,hydrate,thumbnails,patch,open,pick,create,reset,focus,blocked,companion,leave,notify,menu,disconnect,remove,saveSession,blank,theme,original,createDecor,createNativeDecor,ensureLegends,recentSessions,restoreSession}){
 let camera={x:0,y:0,z:1},paintedCamera={...camera},started=false,selected=null,connecting=null,drag=null,pointers=new Map(),pinch=null,hand=false,rendered='',visible=false,raf=0,history=[],future=[],tool=null,editing=null,spacePan=false,formatKey='',lastClick=null;
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), placements=()=>notes().filter(n=>active(n)&&n.museumCanvas&&C.validCanvas(n.museumCanvas,n.id)), button=(name,label,act,extra='')=>'<button type="button" class="kv-tool" data-kv="'+act+'" title="'+escape(label)+'" aria-label="'+escape(label)+'" '+extra+'>'+icon(name)+'</button>';
 page.innerHTML='<header class="kv-header"><div class="kv-heading">'+button('Menu','Open menu','menu')+'<div><h1><button class="kv-heading-trigger" data-kv="recent" aria-expanded="false">Kanvas '+icon('ChevronDown')+'</button></h1><div class="kv-recent-sessions" hidden></div><span id="kv-count"></span></div></div><div class="kv-header-actions"><button class="secondary kv-open-app" data-kv="leave" aria-label="Open Kano" title="Open Kano">'+icon('ArrowUpRight')+'<span>Open Kano</span></button>'+button('Ellipsis','Selected item actions','options','hidden')+button('Maximize2','Focus mode','focus')+button('Save','Save session','save-session')+button('Sun','Toggle light or dark mode','theme','hidden')+'<button class="secondary kv-add" data-kv="pick" aria-label="Add items" title="Add items">'+icon('LibraryBig')+'<span>Add items</span></button><button class="primary kv-create" data-kv="create" aria-label="Create" title="Create">'+icon('Plus')+'<span>Create</span></button></div><form class="kv-google" hidden><span class="google-g" aria-hidden="true">G</span><input type="search" aria-label="Search Google" placeholder="Search Google" autocomplete="off" spellcheck="false"><button type="submit" aria-label="Search Google">'+icon('Search')+'</button></form></header><div class="kv-viewport" tabindex="0" aria-label="Kanvas. Drag blank space to pan. Use arrow keys to move a selected card."><div class="kv-dots"></div><svg class="kv-edges" xmlns="http://www.w3.org/2000/svg" aria-label="Visual connections"></svg><div class="kv-world"></div><div class="kv-drawing-dock" role="toolbar" aria-label="Drawing tools">'+button('Type','Add text (T)','decor-text')+button('Line','Add line (L)','decor-line')+button('ArrowDraw','Draw arrow (A)','decor-arrow')+'<span class="kv-draw-sep"></span>'+button('Square','Add rectangle (R)','decor-rect')+button('Circle','Add ellipse (O)','decor-ellipse')+'</div><div class="kv-format-bar" role="toolbar" aria-label="Element formatting" hidden></div><div class="kv-drawing-hint" role="status" hidden></div><div class="kv-draw-preview" hidden></div><div class="kv-empty"><div class="kv-empty-mark"><span></span><span></span><span></span><i></i><b></b></div><h2>Make space for your ideas.</h2><p>Arrange your notes, references and thoughts. Connect what belongs together.</p><div><button class="primary" data-kv="pick">'+icon('LibraryBig')+' Add existing items</button><button class="secondary" data-kv="create">'+icon('Plus')+' Create something</button></div></div><div class="kv-suggestions" hidden></div><div class="kv-connect-hint" hidden>Select another item to connect. <button data-kv="cancel-link">Cancel</button></div></div><footer class="kv-footer"><div id="kv-save"></div><div class="kv-dock" role="toolbar" aria-label="Canvas tools">'+button('MousePointer2','Select and move cards','select')+button('Hand','Grab canvas','hand')+button('Link2','Connect selected item','link')+'<span class="kv-sep"></span>'+button('Undo2','Undo canvas change','undo')+button('Redo2','Redo canvas change','redo')+'<span class="kv-sep"></span>'+button('Minus','Zoom out','out')+'<button class="kv-tool kv-percent" data-kv="fit" title="Fit all items" aria-label="Fit all items">100%</button>'+button('Plus','Zoom in','in')+button('ScanLine','Fit all items','fit')+'<span class="kv-sep"></span>'+button('Trash2','Reset Kanvas','reset')+'</div><div class="kv-key-hint">Drag to pan · Scroll to zoom</div></footer>';
 hydrate(page);const google=page.querySelector('.kv-google');const searchInput=google.querySelector('input'),searchMenu=document.createElement('div');searchMenu.className='kv-search-options';searchMenu.hidden=true;searchMenu.id='kv-google-options';searchInput.setAttribute('role','combobox');searchInput.setAttribute('aria-autocomplete','list');searchInput.setAttribute('aria-controls',searchMenu.id);searchInput.setAttribute('aria-expanded','false');searchMenu.setAttribute('role','listbox');google.append(searchMenu);let queries=[];try{queries=JSON.parse(localStorage.getItem('kano:recent-searches')||'[]').filter(q=>typeof q==='string').slice(0,20)}catch{}let searchIndex=-1;
 function runSearch(q){q=q.trim();if(!q)return;queries=[q,...queries.filter(x=>x!==q)].slice(0,20);try{localStorage.setItem('kano:recent-searches',JSON.stringify(queries))}catch{}location.assign('https://www.google.com/search?q='+encodeURIComponent(q))}
 function suggest(){const q=searchInput.value.trim(),matches=queries.filter(x=>x.toLowerCase().includes(q.toLowerCase())&&x!==q).slice(0,5);searchMenu.replaceChildren();searchIndex=-1;for(const value of [...(q?[q]:[]),...matches]){const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.id='kv-google-option-'+searchMenu.children.length;b.textContent=value===q?'Search Google for “'+value+'”':value;b.onclick=()=>runSearch(value);searchMenu.append(b)}searchMenu.hidden=!searchMenu.children.length;searchInput.setAttribute('aria-expanded',String(!searchMenu.hidden));searchInput.removeAttribute('aria-activedescendant')}
 searchInput.addEventListener('input',suggest);searchInput.addEventListener('focus',suggest);google.addEventListener('focusout',()=>setTimeout(()=>{if(!google.contains(document.activeElement))hideSearch()},100));searchInput.addEventListener('keydown',e=>{const bs=[...searchMenu.children];if(e.key==='Escape'){hideSearch();return}if(bs.length&&!searchMenu.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();searchIndex=(searchIndex+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length;bs.forEach((b,i)=>{b.classList.toggle('active',i===searchIndex);b.setAttribute('aria-selected',String(i===searchIndex))});searchInput.setAttribute('aria-activedescendant',bs[searchIndex].id)}else if(e.key==='Enter'&&searchIndex>=0&&!searchMenu.hidden){e.preventDefault();bs[searchIndex]?.click()}});function hideSearch(){searchMenu.hidden=true;searchInput.setAttribute('aria-expanded','false');searchInput.removeAttribute('aria-activedescendant');searchIndex=-1}
 document.addEventListener('pointerdown',e=>{if(!google.contains(e.target))hideSearch()});google.onsubmit=e=>{e.preventDefault();runSearch(searchInput.value)};
 const viewport=page.querySelector('.kv-viewport'),world=page.querySelector('.kv-world'),edges=page.querySelector('.kv-edges'),dots=page.querySelector('.kv-dots'),empty=page.querySelector('.kv-empty');
 const formatBar=page.querySelector('.kv-format-bar'),drawingHint=page.querySelector('.kv-drawing-hint'),drawPreview=page.querySelector('.kv-draw-preview');
 const legends=createLegendsCompanion(viewport,{icon,hydrate,ensure:()=>ensureLegends?.(),focus:focusItem,repaint:frame});
 const nodeEls=new Map(),nodeRecords=new Map();
 const viewPt=(x,y)=>{const r=viewport.getBoundingClientRect();return {x:x-r.left,y:y-r.top}};
 const worldPt=(x,y)=>({x:(x-camera.x)/camera.z,y:(y-camera.y)/camera.z});
 const locate=(i)=>notes().find(n=>n.id===i);
 const geom=i=>drag?.id===i&&drag.next?drag.next:nodeRecords.get(i)?.museumCanvas;
 const isLegend=id=>nodeRecords.get(id)?.museumCanvasDecor?.kind==='legends';
 const visualGeom=id=>{const p=geom(id);return p&&isLegend(id)&&!legends.expanded(id)?{...p,w:56,h:56}:p};
 const toScreen=p=>({x:p.x*camera.z+camera.x,y:p.y*camera.z+camera.y});
 function path(a,b){
  const ac={x:a.x+a.w/2,y:a.y+a.h/2},bc={x:b.x+b.w/2,y:b.y+b.h/2},dx=bc.x-ac.x,dy=bc.y-ac.y;
  const horizontal=Math.abs(dx)/(a.w+b.w)>=Math.abs(dy)/(a.h+b.h);
  const sign=horizontal?(dx>=0?1:-1):(dy>=0?1:-1);
  const s=toScreen(horizontal?{x:ac.x+sign*a.w/2,y:ac.y}:{x:ac.x,y:ac.y+sign*a.h/2});
  const t=toScreen(horizontal?{x:bc.x-sign*b.w/2,y:bc.y}:{x:bc.x,y:bc.y-sign*b.h/2});
  const d=clamp(Math.hypot(t.x-s.x,t.y-s.y)*.42,30,220);
  return horizontal?'M '+s.x+' '+s.y+' C '+(s.x+sign*d)+' '+s.y+' '+(t.x-sign*d)+' '+t.y+' '+t.x+' '+t.y:'M '+s.x+' '+s.y+' C '+s.x+' '+(s.y+sign*d)+' '+t.x+' '+(t.y-sign*d)+' '+t.x+' '+t.y;
 }
 function paint(){
  raf=0;paintedCamera={...camera};world.style.transform='translate('+camera.x+'px,'+camera.y+'px) scale('+camera.z+')';
  const step=Math.max(15,24*camera.z);dots.style.backgroundSize=step+'px '+step+'px';dots.style.backgroundPosition=(camera.x%step)+'px '+(camera.y%step)+'px';
  const paths=[],vw=viewport.clientWidth,vh=viewport.clientHeight;for(const [id,el] of nodeEls){const p=visualGeom(id);if(!p)continue;el.hidden=isLegend(id)&&!legends.visible();if(el.hidden)continue;const decor=drag?.id===id&&drag.nextDecor?drag.nextDecor:nodeRecords.get(id)?.museumCanvasDecor;const key=[p.x,p.y,p.w,p.h,decor?.direction,decor?.arrow].join('|');if(el.dataset.geometry!==key){el.dataset.geometry=key;el.style.left=p.x+'px';el.style.top=p.y+'px';el.style.width=p.w+'px';el.style.height=p.h+'px';if(decor?.kind==='line'){updateLine(el,p,decor);const line=el.querySelector('.kv-line-visible'),marker='url(#kvarrow-'+id+')';if(line){if(['start','both'].includes(decor.arrow))line.setAttribute('marker-start',marker);else line.removeAttribute('marker-start');if(['end','both'].includes(decor.arrow))line.setAttribute('marker-end',marker);else line.removeAttribute('marker-end')}}}el.style.setProperty('--kv-inv-zoom',String(Math.min(8,1/camera.z)));const screen=toScreen(p);el.style.visibility=screen.x+p.w*camera.z<-220||screen.x>vw+220||screen.y+p.h*camera.z<-220||screen.y>vh+220?'hidden':'visible';el.classList.toggle('selected',id===selected);el.classList.toggle('link-source',id===connecting);el.setAttribute('aria-selected',String(id===selected));for(const target of p.links){if(!nodeEls.has(target)||isLegend(target)&&!legends.visible())continue;const t=visualGeom(target);if(!t)continue;const targetScreen=toScreen(t);if(Math.max(screen.x+p.w*camera.z,targetScreen.x+t.w*camera.z)<-240||Math.min(screen.x,targetScreen.x)>vw+240||Math.max(screen.y+p.h*camera.z,targetScreen.y+t.h*camera.z)<-240||Math.min(screen.y,targetScreen.y)>vh+240)continue;const d=path(p,t);paths.push('<path class="kv-edge" d="'+d+'"/><path class="kv-edge-hit" data-edge-from="'+escape(id)+'" data-edge-to="'+escape(target)+'" d="'+d+'"/>')}}
  if(drag?.kind==='link'&&drag.point){const p=visualGeom(drag.id);if(p){const s=toScreen({x:p.x+p.w,y:p.y+p.h/2});paths.push('<path class="kv-edge draft" d="M '+s.x+' '+s.y+' L '+drag.point.x+' '+drag.point.y+'"/>')}}
  const edgeMarkup=paths.join('');if(edges.dataset.markup!==edgeMarkup){edges.innerHTML=edgeMarkup;edges.dataset.markup=edgeMarkup}
  page.querySelector('.kv-percent').textContent=(camera.z<.1?(camera.z*100).toFixed(camera.z<.01?2:1):Math.round(camera.z*100))+'%';
  page.querySelector('[data-kv=hand]').setAttribute('aria-pressed',String(hand));page.querySelector('[data-kv=select]').setAttribute('aria-pressed',String(!hand&&!tool));
  page.querySelector('[data-kv=link]').setAttribute('aria-pressed',String(!!connecting));page.querySelector('[data-kv=link]').disabled=!selected;page.querySelector('[data-kv=options]').hidden=!selected;
  page.querySelector('[data-kv=undo]').disabled=!history.length;page.querySelector('[data-kv=redo]').disabled=!future.length;
  page.querySelector('.kv-connect-hint').hidden=!connecting;viewport.classList.toggle('grab-mode',hand||spacePan);viewport.classList.toggle('dragging',!!drag);
  viewport.classList.toggle('drawing',!!tool&&!spacePan);viewport.classList.toggle('drawing-text',tool==='text'&&!spacePan);
  for(const b of page.querySelectorAll('.kv-drawing-dock [data-kv]'))b.setAttribute('aria-pressed',String(b.dataset.kv==='decor-'+tool));
  empty.hidden=!!tool||nodeEls.size>0;
  drawingHint.hidden=!tool||!!drag;drawingHint.textContent=tool?(tool==='text'?'Click or drag to place text':tool==='line'||tool==='arrow'?'Drag to draw · Shift to snap':'Drag to draw · Shift for equal sides')+' · Esc to cancel':'';
  paintDraft();paintFormat();
 }
 function frame(){if(!raf)raf=requestAnimationFrame(paint)}
 // Discrete camera actions must update the rendered hit targets in the same task.
 // Drag/pinch/continuous wheel movement still uses batched animation frames.
 function paintNow(){if(raf)cancelAnimationFrame(raf);paint()}
 function show(isVisible){
  if(!isVisible)finishText(true);visible=isVisible;page.hidden=!visible;if(!visible){legends.collapse();cancel();rendered='';return}
  page.querySelector('.kv-open-app').hidden=!companion();page.querySelector('[data-kv=focus]').hidden=companion();page.querySelector('[data-kv=theme]').hidden=!companion();google.hidden=!companion();page.classList.toggle('kv-companion',companion());
  page.querySelector('[data-kv=menu]').hidden=companion();
  const first=!started;if(first){camera={x:viewport.clientWidth/2,y:viewport.clientHeight/2,z:1};started=true;}
  render();if(first&&placements().length)fit();if(first&&companion()&&innerWidth>850)requestAnimationFrame(()=>{if(visible&&!document.querySelector('dialog[open]'))google.querySelector('input').focus({preventScroll:true})});
 }
 function render(){
  if(!visible||drag||pinch)return;
  const items=placements(),ids=new Set(items.map(n=>n.id));nodeRecords.clear();for(const n of items)nodeRecords.set(n.id,n);
  if(!ids.has(selected))selected=null;if(!ids.has(connecting))connecting=null;
  page.querySelector('#kv-count').textContent=items.length?items.length+' item'+(items.length===1?'':'s'):'';
  empty.hidden=items.length>0;
  const key=JSON.stringify(items.map(n=>[n.id,n.title,n.updated,n.museumCanvas,n.museumColor,n.museumCanvasText,n.museumCanvasDecor,n.plain]));
  if(key!==rendered){
   rendered=key;const oldNodes=new Map(nodeEls);nodeEls.clear();
   const nextMarkup=items.map(n=>{const d=n.museumCanvasDecor;if(d&&C.validCanvasDecor(d)){const base='<article class="kv-node kv-decor-node '+(d.kind==='legends'?'kv-legends-node':'kv-decor-'+d.kind+(d.kind==='text'?' kv-text':''))+'" data-kv-id="'+escape(n.id)+'" tabindex="0" role="group" aria-label="'+escape(title(n))+'">';return base+(d.kind==='legends'?'<div class="kv-legends-slot"></div>':decorMarkup(d,n,escape)+decorHandles(d))+'<button type="button" class="kv-port" data-kv="port" aria-label="Connect '+escape(title(n))+'">'+icon('Link2')+'</button><button type="button" class="kv-resize" data-kv="resize" aria-label="Resize '+escape(title(n))+'"></button></article>'}const t=type(n),p=preview(n),excerpt=String(n.plain||n.body||'').slice(0,400),link=original(n),media=t.key==='image',text=n.museumCanvasText,custom=n.museumColor||(t.key==='card'?'#f4dfa1':'');const openButton='<button type="button" class="kv-node-button" data-kv="open" aria-label="Open '+escape(title(n))+'" title="Open item">'+icon('BookOpen')+'</button>';
    const marks=text?new Set(n.document?.content?.flatMap(b=>b.content||[]).flatMap(t=>(t.marks||[]).map(m=>m.type))||[]):new Set();const classes='kv-node kv-type-'+t.key+(text?' kv-text'+(marks.has('bold')?' kv-text-bold':'')+(marks.has('italic')?' kv-text-italic':''):'')+(custom?' kv-colored':'');const contents=media?'<div class="kv-node-body">'+p+'</div>'+openButton:link?'<div class="kv-link-content">'+icon('Link2')+'<strong>'+escape(title(n))+'</strong>'+openButton+'<button type="button" class="kv-node-button" data-kv="original" title="Open original link" aria-label="Open original link">'+icon('ArrowUpRight')+'</button></div>':text?'<div class="kv-node-body"><p>'+escape(n.plain||n.body||'')+'</p></div>'+openButton:'<header class="kv-node-top"><span class="kv-kind kv-kind-'+t.key+'">'+icon(t.icon)+' '+escape(t.label)+'</span>'+openButton+'</header><div class="kv-node-body">'+p+(n.title?'<h3>'+escape(title(n))+'</h3>':'')+(excerpt?'<p>'+escape(excerpt)+'</p>':'')+'</div>';
    return '<article class="'+classes+'"'+(custom?' style="--kv-item-color:'+escape(custom)+';--kv-item-ink:'+ (parseInt(custom.slice(1,3),16)+parseInt(custom.slice(3,5),16)+parseInt(custom.slice(5,7),16)>390?'#262520':'#fff')+'"':'')+' data-kv-id="'+escape(n.id)+'" tabindex="0" role="group" aria-label="'+escape(title(n))+'">'+contents+'<button type="button" class="kv-port" data-kv="port" title="Drag or tap to connect" aria-label="Connect '+escape(title(n))+'">'+icon('Link2')+'</button><button type="button" class="kv-resize" data-kv="resize" aria-label="Resize '+escape(title(n))+'" title="Drag to resize"></button></article>'}).join('');
   const tpl=document.createElement('template');tpl.innerHTML=nextMarkup;
   for(const el of [...tpl.content.children]){const id=el.dataset.kvId,old=oldNodes.get(id),n=nodeRecords.get(id),contentKey=JSON.stringify([n.title,n.updated,n.museumColor,n.museumCanvasText,n.museumCanvasDecor,n.plain]);el.dataset.contentKey=contentKey;if(old&&(isLegend(id)&&old.classList.contains('kv-legends-node')||editing?.id===id||old.dataset.contentKey===contentKey)){nodeEls.set(id,old);oldNodes.delete(id);if(isLegend(id))legends.attach(old,id);continue}if(old){old.replaceWith(el);oldNodes.delete(id)}else world.append(el);nodeEls.set(id,el);if(isLegend(id))legends.attach(el,id)}
   for(const el of oldNodes.values())el.remove();legends.prune(ids);
   hydrate(world);thumbnails(viewport);
  }
  const suggestionBox=page.querySelector('.kv-suggestions'),suggested=new Map();for(const n of notes()){if(!active(n)||ids.has(n.id)||n.museumSession)continue;if(items.some(x=>(x.museumConnections||[]).some(c=>c.targetId===n.id))||(n.museumConnections||[]).some(c=>ids.has(c.targetId)))suggested.set(n.id,n)}
  suggestionBox.hidden=!suggested.size;suggestionBox.innerHTML=suggested.size?'<span>Connected ideas</span>'+[...suggested.values()].slice(0,4).map(n=>'<button type="button" data-kv="suggest" data-suggest-id="'+escape(n.id)+'">'+icon('Plus')+' '+escape(title(n))+'</button>').join(''):'';hydrate(suggestionBox);
  paintNow();
 }
 function equal(a,b){return JSON.stringify(a)===JSON.stringify(b)}
 function snapshot(id,p,d,value){const n=locate(id);if(!n)return null;const out=[id,structuredClone(n.museumCanvas??null)];if(d!==undefined||value!==undefined)out.push(structuredClone(n.museumCanvasDecor));if(value!==undefined)out.push(n.plain||'');return out}
 function pushHistory(before,after){history.push({before,after});if(history.length>60)history.shift();future=[]}
 function change(changes,record=true){
  if(blocked())return false;
  const before=[],after=[];
  for(const [id,p,d,value] of changes){const n=locate(id);if(!n||!C.validCanvas(p,id)||d!==undefined&&!C.validCanvasDecor(d))continue;const old=snapshot(id,p,d,value),next=[id,structuredClone(p)];if(d!==undefined||value!==undefined)next.push(structuredClone(d||n.museumCanvasDecor));if(value!==undefined)next.push(value);if(equal(old,next))continue;before.push(old);after.push(next)}
  if(!after.length||!patch(after))return false;
  if(record)pushHistory(before,after);
  rendered='';render();return true
 }
 function traverse(undo){
  finishText(true);const from=undo?history:future,to=undo?future:history,entry=from.at(-1);if(!entry)return;
  const expect=undo?entry.after:entry.before;if(expect.some(([id,p,d,val])=>!equal(snapshot(id,p,d,val),[id,p,...(d!==undefined||val!==undefined?[d]:[]),...(val!==undefined?[val]:[])]))){from.pop();notify('Canvas changed elsewhere. This undo step is no longer available.');frame();return}
  if(change(undo?entry.before:entry.after,false)){from.pop();to.push(entry);frame()}
 }
 function imageRatio(n){if(!n||type(n).key!=='image')return null;const a=n.document?.content?.find(x=>x.type==='kanoImage')?.attrs;return a?.width>0&&a?.height>0?a.width/a.height:null}
 function resizePlacement(n,p,w,h){const kind=n?.museumCanvasDecor?.kind;const minimum=kind&&kind!=='legends'?(kind==='text'?[64,44]:[16,16]):[180,120];w=Math.max(minimum[0],w);h=Math.max(minimum[1],h);const a=imageRatio(n);if(a){const low=Math.max(180,120*a),high=Math.min(1600,1400*a);if(low<=high){w=clamp(w,low,high);h=w/a}}return C.canvasPlacement(p.x,p.y,w,h,p.links)}
 function placement(n,index=0,extra=[]){
  const middle=worldPt(viewport.clientWidth/2,viewport.clientHeight/2);let w=300,h=type(n).key==='link'?120:220;const d=n.museumCanvasDecor;if(d){[w,h]=({text:[300,180],line:[280,120],rect:[240,180],ellipse:[240,180],legends:[380,520]})[d.kind]||[300,220]}const a=imageRatio(n);if(a){w=Math.min(420,Math.max(180,260*a));h=Math.max(120,Math.min(1400,w/a));w=Math.max(180,Math.min(1600,h*a));}
  let x=middle.x-w/2,y=middle.y-h/2;
  const all=[...placements(),...extra.map(museumCanvas=>({museumCanvas}))];const free=(a,b)=>all.every(k=>{const p=k.museumCanvas;return a+w+55<=p.x||a>=p.x+p.w+55||b+h+55<=p.y||b>=p.y+p.h+55});
  if(!free(x,y)){const baseX=x,baseY=y;outer:for(let ring=1;ring<=45;ring++){for(const [dx,dy] of [[ring,0],[0,ring],[-ring,0],[0,-ring],...Array.from({length:2*ring+1},(_,i)=>[ring,i-ring]),...Array.from({length:2*ring+1},(_,i)=>[i-ring,ring])]){const nx=baseX+dx*(w+70),ny=baseY+dy*(h+70);if(free(nx,ny)){x=nx;y=ny;break outer}}}}
  return C.canvasPlacement(x,y,w,h,[])
 }
 function add(ids){const newItems=ids.map(locate).filter(n=>n&&active(n)&&!n.museumCanvas);const batch=[];for(const n of newItems)batch.push([n.id,placement(n,0,batch.map(x=>x[1]))]);if(change(batch)){selected=newItems[0]?.id||selected;frame();notify(newItems.length+' added to Kanvas')}}
 function usableRect(){
  const w=viewport.clientWidth,h=viewport.clientHeight,head=page.querySelector('.kv-header').getBoundingClientRect(),vr=viewport.getBoundingClientRect();
  const top=Math.min(Math.max(72,head.bottom-vr.top+18),Math.max(72,h*.32)),bottom=Math.max(top+48,h-(w<800?100:84)),left=24,right=Math.max(left+48,w-88);
  return {left,right,top,bottom,w:right-left,h:bottom-top,cx:(left+right)/2,cy:(top+bottom)/2}
 }
 function fit(){
  const box=usableRect(),ps=placements().filter(n=>!isLegend(n.id)||legends.visible()).map(n=>visualGeom(n.id)||n.museumCanvas);if(!ps.length){camera={x:box.cx,y:box.cy,z:1};paintNow();return}
  const x=Math.min(...ps.map(p=>p.x)),y=Math.min(...ps.map(p=>p.y)),r=Math.max(...ps.map(p=>p.x+p.w)),b=Math.max(...ps.map(p=>p.y+p.h));
  const z=clamp(Math.min(box.w/(r-x),box.h/(b-y)),.0001,1.5);
  camera={x:box.cx-(r+x)/2*z,y:box.cy-(b+y)/2*z,z};paintNow()
 }
 function zoom(f,at={x:viewport.clientWidth/2,y:viewport.clientHeight/2}){const w=worldPt(at.x,at.y),z=clamp(camera.z*f,Math.min(.005,camera.z),3);camera={x:at.x-w.x*z,y:at.y-w.y*z,z};frame()}
 function connect(a,b){if(!a||!b||a===b||!nodeEls.has(a)||!nodeEls.has(b))return false;const p=geom(a);if(p.links.includes(b)){notify('Already connected');return true}if(p.links.length>=C.CANVAS_LINK_LIMIT){notify('Connection limit reached');return false}return change([[a,{...p,links:[...p.links,b]}]])}
 function removeItem(id){const p=geom(id);if(!p)return;const changes=[[id,null]];for(const n of notes().filter(n=>!n.deleted&&n.museumCanvas))if(n.id!==id&&n.museumCanvas.links.includes(id))changes.push([n.id,{...n.museumCanvas,links:n.museumCanvas.links.filter(k=>k!==id)}]);change(changes);selected=null;connecting=null;frame()}
 function resetAll(){const affected=notes().filter(n=>!n.deleted&&n.museumCanvas);if(affected.length&&change(affected.map(n=>[n.id,null]))){selected=connecting=null;fit();notify('Kanvas cleared. Original items are safe.')} }
 function cancel(){drag=null;pinch=null;pointers.clear();connecting=null;tool=null;spacePan=false;frame()}
 function itemMenu(id){
  if(!id||!geom(id))return;
  const p=geom(id),links=[];
  for(const target of p.links)if(locate(target)&&!locate(target).deleted)links.push({from:id,to:target,label:title(locate(target))});
  for(const n of placements())if(n.museumCanvas.links.includes(id))links.push({from:n.id,to:id,label:title(n)});
  remove(id,()=>removeItem(id),()=>openSelected(id),{placement:p,links,resize:(w,h)=>change([[id,resizePlacement(locate(id),p,w,h)]]),unlink:(a,b)=>{const x=geom(a);if(x)change([[a,{...x,links:x.links.filter(k=>k!==b)}]])}})
 }
 function focusItem(id){render();const p=visualGeom(id);if(!p)return;selected=id;const box=usableRect(),z=clamp(Math.min(1,box.w/p.w,box.h/p.h),.08,1.3);camera={z,x:box.cx-(p.x+p.w/2)*z,y:box.cy-(p.y+p.h/2)*z};paintNow()}
 function openSelected(id){if(id&&locate(id)){connecting=null;if(isLegend(id)){legends.togglePanel(id);if(legends.expanded(id))focusItem(id)}else if(locate(id)?.museumCanvasDecor?.kind==='text')beginText(id);else if(locate(id)?.museumCanvasDecor){selected=id;frame()}else open(id)}}

 function decorHandles(d){
  if(d.kind==='line')return [0,1].map(i=>'<button type="button" class="kv-line-point" data-kv="endpoint" data-kv-point="'+i+'" aria-label="Move line '+(i?'end':'start')+'"></button>').join('');
  return ['nw','ne','sw','se'].map(c=>'<button type="button" class="kv-corner kv-corner-'+c+'" data-kv="corner" data-kv-corner="'+c+'" aria-label="Resize '+c+'"></button>').join('')
 }
 function selectTool(kind){
  if(!isDrawingTool(kind))return;
  finishText(true);if(editing)return;tool=tool===kind?null:kind;hand=false;connecting=null;selected=null;
  viewport.focus({preventScroll:true});paintNow()
 }
 function makeDecor(kind,g,style=null,text=''){
  const d=style||{...decorDefaults(kind==='arrow'?'line':kind),...(g.direction?{direction:g.direction,arrow:g.arrow||'none'}:{})};
  const id=createNativeDecor?.(d,text);if(!id){notify('Kanvas is busy. Try again in a moment.');return null}
  const p=C.canvasPlacement(g.x,g.y,g.w,g.h,[]);if(!change([[id,p]]))return null;
  selected=id;paintNow();return id
 }
 function paintDraft(){
  if(drag?.kind!=='draw'||!drag.g){drawPreview.hidden=true;return}
  const g=drag.g,pos=toScreen(g),w=g.w*camera.z,h=g.h*camera.z;
  drawPreview.hidden=false;drawPreview.style.cssText='left:'+pos.x+'px;top:'+pos.y+'px;width:'+w+'px;height:'+h+'px;';drawPreview.dataset.kind=drag.tool;
  if(g.direction){const [x1,y1,x2,y2]=linePoints({w:g.w,h:g.h},g);drawPreview.innerHTML='<svg viewBox="0 0 '+g.w+' '+g.h+'"><line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>'}
  else drawPreview.innerHTML='<span></span>'
 }
 function paintFormat(){
  const n=selected&&locate(selected),d=n?.museumCanvasDecor,p=selected&&visualGeom(selected);
  if(!d||d.kind==='legends'||!p||tool||drag||pinch||editing){formatBar.hidden=true;return}
  const pos=toScreen(p),right=pos.x+p.w*camera.z,bottom=pos.y+p.h*camera.z,w=viewport.clientWidth,h=viewport.clientHeight;
  if(right<8||pos.x>w-8||bottom<8||pos.y>h-8){formatBar.hidden=true;return}
  const theme=document.documentElement.dataset.theme,key=selected+JSON.stringify(d)+theme;
  if(key!==formatKey){formatKey=key;const focus=document.activeElement,action=focus?.dataset?.fmt,field=focus?.dataset?.fmtField,restore=formatBar.contains(focus);formatBar.innerHTML=formatMarkup(d,icon,theme);hydrate(formatBar);if(restore)[...formatBar.querySelectorAll('button,input,select')].find(el=>action?el.dataset.fmt===action:field&&el.dataset.fmtField===field)?.focus({preventScroll:true})}
  formatBar.hidden=false;
  const maxW=Math.min(700,w-(w>=640?100:24)),box=usableRect();
  formatBar.style.maxWidth=maxW+'px';
  const fw=formatBar.offsetWidth,fh=formatBar.offsetHeight,mid=(pos.x+right)/2;
  let top=pos.y-fh-14;if(top<box.top)top=bottom+14;
  if(top+fh>box.bottom)top=box.bottom-fh;
  if(w<640)top=Math.max(box.top,box.bottom-fh);
  formatBar.style.left=clamp(mid-fw/2,12,Math.max(12,w-fw-(w>=640?76:12)))+'px';formatBar.style.top=clamp(top,box.top,Math.max(box.top,box.bottom-fh))+'px'
 }
 function formatChange(field,value){
  const n=selected&&locate(selected);if(!n?.museumCanvasDecor||blocked())return;
  const d={...n.museumCanvasDecor,[field]:value};
  if(C.validCanvasDecor(d))change([[n.id,n.museumCanvas,d]])
 }
 function duplicateDecor(){
  const n=selected&&locate(selected),p=n?.museumCanvas,d=n?.museumCanvasDecor;if(!p||!d||d.kind==='legends')return;
  makeDecor(d.kind,{...p,x:p.x+p.w+24/camera.z,y:p.y},structuredClone(d),d.kind==='text'?(n.plain||''):'')
 }
 formatBar.addEventListener('click',e=>{
  const a=e.target.closest('[data-fmt]')?.dataset.fmt;if(!a)return;
  const d=selected&&locate(selected)?.museumCanvasDecor;if(!d)return;
  if(a==='duplicate')duplicateDecor();else if(a==='remove')removeItem(selected);else if(a.startsWith('reset-'))formatChange(a.slice(6),null);else if(a.startsWith('align-'))formatChange('align',a.slice(6));else if(['bold','italic','dash'].includes(a))formatChange(a,!d[a]);
 });
 formatBar.addEventListener('change',e=>{
  const field=e.target.dataset.fmtField;if(!field)return;
  let value=e.target.value;if(['fontSize','stroke'].includes(field)){value=clamp(Math.round(Number(value)||Number(e.target.min)),Number(e.target.min),Number(e.target.max))}
  formatChange(field,value)
 });
 function beginText(id){
  if(blocked())return;finishText(true);if(editing)return;const n=locate(id),node=nodeEls.get(id),d=n?.museumCanvasDecor;if(!node||d?.kind!=='text')return;
  selected=id;const body=node.querySelector('.kv-decor-text-content'),input=document.createElement('textarea');
  input.className='kv-inline-text';input.setAttribute('aria-label','Edit canvas text');input.maxLength=12000;input.placeholder='Type here';input.value=n.plain||'';input.style.cssText=textStyle(d);
  editing={id,input,initial:n.plain||'',body};body.hidden=true;node.append(input);node.classList.add('editing-text');
  input.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();finishText(false);viewport.focus({preventScroll:true})}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();finishText(true);if(!editing)viewport.focus({preventScroll:true})}});
  input.addEventListener('blur',()=>{if(editing?.input===input)finishText(true)});
  input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length);frame()
 }
 function finishText(commit){
  if(!editing)return;
  const {id,input,initial,body}=editing;editing=null;
  const n=locate(id),val=input.value;
  if(commit&&n&&val!==initial){
   if(n.plain!==initial&&n.plain!==val){notify('This text changed elsewhere. Your draft was not saved. Reopen the text to edit the latest version.');}
   else if(!change([[id,n.museumCanvas,n.museumCanvasDecor,val]])){editing={id,input,initial,body};if(visible)input.focus({preventScroll:true});notify('Text could not be saved yet. Try again.');return}
  }
  input.remove();body.hidden=false;nodeEls.get(id)?.classList.remove('editing-text');rendered='';render();frame()
 }
 function showRecent(next){const box=page.querySelector('.kv-recent-sessions'),b=page.querySelector('[data-kv=recent]');box.hidden=!next;b.setAttribute('aria-expanded',String(next));if(!next)return;const recent=recentSessions?.()||[];box.innerHTML=recent.length?recent.map(n=>'<button type="button" data-kv="restore-session" data-session-id="'+escape(n.id)+'">'+icon('LibraryBig')+'<span><strong>'+escape(title(n))+'</strong><small>'+n.museumSession.items.length+' items</small></span>'+icon('ChevronRight')+'</button>').join(''):'<p>No saved sessions yet.</p>';hydrate(box)}
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.kv-heading'))showRecent(false)});
 page.addEventListener('click',e=>{
  const b=e.target.closest('[data-kv]');if(!b)return;const act=b.dataset.kv,id=b.closest('[data-kv-id]')?.dataset.kvId;
  if(['resize','port','endpoint','corner'].includes(act))return;
  if(act.startsWith('decor-')){selectTool(act.slice(6));return}
  switch(act){case'recent':showRecent(b.getAttribute('aria-expanded')!=='true');break;case'restore-session':showRecent(false);restoreSession?.(b.dataset.sessionId);break;case'menu':menu();break;case'leave':leave();break;case'pick':pick();break;case'create':create();break;case'focus':focus();break;case'open':openSelected(id);break;case'save-session':saveSession();break;case'theme':theme();break;case'suggest':add([b.dataset.suggestId]);break;case'original':{const u=original(locate(id));if(u)window.open(u,'_blank','noopener,noreferrer');break}case'options':itemMenu(selected);break;case'hand':tool=null;hand=!hand;viewport.focus({preventScroll:true});frame();break;case'select':tool=null;hand=false;viewport.focus({preventScroll:true});frame();break;case'link':connecting=connecting?null:selected;frame();break;case'cancel-link':connecting=null;frame();break;case'undo':traverse(true);break;case'redo':traverse(false);break;case'out':zoom(1/1.25);paintNow();break;case'in':zoom(1.25);paintNow();break;case'fit':fit();break;case'reset':reset(resetAll);break}
 });
 viewport.addEventListener('wheel',e=>{if(e.target.closest('.kv-empty,.kv-legends-interactive,.kv-drawing-dock,.kv-format-bar,.kv-inline-text'))return;e.preventDefault();if(drag||pinch)return;if(e.shiftKey&&!e.ctrlKey){camera.x-=e.deltaY;frame()}else if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&!e.ctrlKey){camera.x-=e.deltaX;camera.y-=e.deltaY;frame()}else zoom(Math.exp(-clamp(e.deltaY,-100,100)*.003),viewPt(e.clientX,e.clientY))},{passive:false});
 viewport.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.button!==1||e.target.closest('.kv-empty,.kv-connect-hint,[data-kv=open],[data-kv=original],.kv-suggestions,.kv-drawing-dock,.kv-legends-locator,.kv-legends-interactive,.kv-format-bar,.kv-inline-text'))return;
  const edge=e.target.closest('[data-edge-from]');
  // A pointer targets the last painted frame, not a queued wheel/resize camera.
  if(!pointers.size&&raf){camera={...paintedCamera};paintNow()}
  finishText(true);if(editing)return;viewport.focus({preventScroll:true});const pos=viewPt(e.clientX,e.clientY);pointers.set(e.pointerId,pos);viewport.setPointerCapture(e.pointerId);
  if(pointers.size===2){const [a,b]=[...pointers.values()];drag=null;const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};pinch={distance:Math.hypot(a.x-b.x,a.y-b.y)||1,z:camera.z,world:worldPt(mid.x,mid.y)};frame();return}
  if(pointers.size>2)return;
  if(tool&&!hand&&!spacePan&&e.button===0&&!blocked()){const a=worldPt(pos.x,pos.y);selected=null;drag={kind:'draw',tool,start:pos,a,g:null};frame();e.preventDefault();return}
  if(edge&&!hand&&!spacePan){drag={kind:'edge',a:edge.dataset.edgeFrom,b:edge.dataset.edgeTo,start:pos,origin:{...camera},moved:false};e.preventDefault();return}
  const id=e.target.closest('[data-kv-id]')?.dataset.kvId;
  const kind=e.target.closest('[data-kv]')?.dataset.kv;
  if(id&&connecting&&id!==connecting&&kind!=='port'){connect(connecting,id);connecting=null;selected=id;frame();return}
  if(hand||spacePan||!id||e.button===1){selected=null;drag={kind:'pan',start:pos,origin:{...camera}}}
  else if(!blocked()){
   selected=id;
   if(kind==='port'){connecting=id;drag={kind:'link',id,start:pos,point:pos}}
   else if(kind==='corner')drag={kind:'corner',id,start:pos,origin:{...geom(id)},corner:e.target.closest('[data-kv-corner]').dataset.kvCorner};
   else if(kind==='endpoint'){const p=geom(id),d=locate(id).museumCanvasDecor,pts=linePoints(p,d),i=Number(e.target.closest('[data-kv-point]').dataset.kvPoint),j=1-i;drag={kind:'endpoint',id,start:pos,origin:{...p},decor:{...d},moving:i,fixed:{x:p.x+pts[j*2],y:p.y+pts[j*2+1]}}}
   else drag={kind:kind==='resize'?'resize':'move',id,start:pos,origin:{...geom(id)}}
  }
  frame();e.preventDefault()
 });
 viewport.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;const p=viewPt(e.clientX,e.clientY);pointers.set(e.pointerId,p);
  if(pinch&&pointers.size>=2){const [a,b]=[...pointers.values()],z=clamp(pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/pinch.distance,Math.min(.005,pinch.z),3);camera={z,x:(a.x+b.x)/2-pinch.world.x*z,y:(a.y+b.y)/2-pinch.world.y*z};frame();return}
  if(!drag||pinch)return;updateDrag(p,e.shiftKey);frame()
 });
 function updateDrag(p,shift=false){
  if(!drag)return;const dx=p.x-drag.start.x,dy=p.y-drag.start.y;
  if(drag.kind==='draw'){drag.moved=Math.hypot(dx,dy)>4||drag.moved;drag.g=drawingGeometry(drag.tool,drag.a,worldPt(p.x,p.y),{shift,click:!drag.moved});return}
  if(drag.kind==='endpoint'){drag.moved=Math.hypot(dx,dy)>3||drag.moved;if(!drag.moved)return;const g=drawingGeometry('line',drag.fixed,worldPt(p.x,p.y),{shift});let arrow=drag.decor.arrow;const reversed=g.reversed,oldWasFixedStart=drag.moving===1;if(oldWasFixedStart===reversed)arrow=oppositeArrow(arrow);drag.next=C.canvasPlacement(g.x,g.y,g.w,g.h,drag.origin.links);drag.nextDecor={...drag.decor,direction:g.direction,arrow};return}
  if(drag.kind==='corner'){const kind=locate(drag.id)?.museumCanvasDecor?.kind;const g=resizeCorner(drag.origin,drag.corner,dx/camera.z,dy/camera.z,kind==='text'?64:16,kind==='text'?44:16,shift);drag.moved=Math.hypot(dx,dy)>3||drag.moved;if(drag.moved)drag.next=C.canvasPlacement(g.x,g.y,g.w,g.h,drag.origin.links);return}
  if(drag.kind==='pan'||drag.kind==='edge'){if(drag.kind==='pan'||Math.hypot(dx,dy)>7||drag.moved){drag.moved=true;camera.x=drag.origin.x+dx;camera.y=drag.origin.y+dy}}
  else if(drag.kind==='link')drag.point=p;
  else{const o=drag.origin;drag.moved=Math.hypot(dx,dy)>5||drag.moved;if(drag.kind==='resize')drag.next=resizePlacement(locate(drag.id),o,o.w+dx/camera.z,o.h+dy/camera.z);else if(drag.moved)drag.next=C.canvasPlacement(o.x+dx/camera.z,o.y+dy/camera.z,o.w,o.h,o.links)}
 }
 function end(e,aborted=false){
  if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);
  if(pinch){if(!pointers.size)pinch=null;frame();return}
  if(drag&&!aborted)updateDrag(viewPt(e.clientX,e.clientY),e.shiftKey);
  const d=drag;drag=null;if(d&&!aborted){
   if(d.kind==='draw'){const g=d.g||drawingGeometry(d.tool,d.a,d.a,{click:true});tool=null;const id=makeDecor(d.tool,g);if(id&&d.tool==='text')beginText(id);frame();return}
   if(d.next)change([[d.id,d.next,d.nextDecor]]);if(d.kind==='move'&&!d.moved){if(isLegend(d.id)){const wasOpen=legends.expanded(d.id);legends.togglePanel(d.id);if(!wasOpen)focusItem(d.id)}else if(locate(d.id)?.museumCanvasDecor?.kind==='text'){const now=performance.now();if(lastClick?.id===d.id&&now-lastClick.time<400){lastClick=null;beginText(d.id)}else lastClick={id:d.id,time:now}}else{const u=original(locate(d.id));if(u)window.open(u,'_blank','noopener,noreferrer')}}
   if(d.kind==='edge'&&!d.moved)disconnect(d.a,d.b,()=>{const p=geom(d.a);if(p)change([[d.a,{...p,links:p.links.filter(k=>k!==d.b)}]])});
   if(d.kind==='link'){const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-kv-id]')?.dataset.kvId;if(target&&target!==d.id){connect(d.id,target);connecting=null}}
  }else if(aborted)connecting=null;
  frame()
 }
 viewport.addEventListener('pointerup',e=>end(e));viewport.addEventListener('pointercancel',e=>end(e,true));viewport.addEventListener('lostpointercapture',e=>end(e,true));
 viewport.addEventListener('dblclick',e=>{const id=e.target.closest('[data-kv-id]')?.dataset.kvId;if(id&&!e.target.closest('button,textarea')&&!editing)openSelected(id)});
 viewport.addEventListener('contextmenu',e=>{e.preventDefault();const id=e.target.closest('[data-kv-id]')?.dataset.kvId;if(id){selected=id;frame();itemMenu(id)}else blank(e)});
 viewport.addEventListener('keydown',e=>{
  if(e.target.closest('button,input,textarea,select,.kv-legends-interactive,.kv-format-bar,[contenteditable]'))return;
  const id=e.target.closest('[data-kv-id]')?.dataset.kvId;if(id)selected=id;
  if(e.key==='Escape'){cancel();selected=null;frame();return}
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey){const k=e.key.toLowerCase(),shortcuts={t:'text',l:'line',a:'arrow',r:'rect',o:'ellipse'};if(shortcuts[k]){e.preventDefault();selectTool(shortcuts[k]);return}if(k==='v'||k==='h'){e.preventDefault();tool=null;hand=k==='h';frame();return}if(e.code==='Space'){e.preventDefault();spacePan=true;frame();return}}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'&&selected&&locate(selected)?.museumCanvasDecor?.kind!=='legends'&&locate(selected)?.museumCanvasDecor){e.preventDefault();duplicateDecor();return}if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){e.preventDefault();itemMenu(selected);return}
  if(e.key==='Enter'&&selected){e.preventDefault();if(connecting&&selected!==connecting){connect(connecting,selected);connecting=null;frame()}else openSelected(selected);return}
  if((e.key==='Delete'||e.key==='Backspace')&&selected){e.preventDefault();removeItem(selected);return}
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();traverse(e.key.toLowerCase()==='z'&&!e.shiftKey);return}
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(delta){e.preventDefault();const p=selected&&geom(selected);if(p)change([[selected,C.canvasPlacement(p.x+delta[0]*(e.shiftKey?40:10),p.y+delta[1]*(e.shiftKey?40:10),p.w,p.h,p.links)]]);else{camera.x-=delta[0]*50;camera.y-=delta[1]*50;frame()}}
 });
 document.addEventListener('keyup',e=>{if(e.code==='Space'&&spacePan){spacePan=false;frame()}});window.addEventListener('blur',()=>{spacePan=false;frame()});
 let size=null;new ResizeObserver(()=>{if(!visible)return;const next={w:viewport.clientWidth,h:viewport.clientHeight};if(size?.w&&next.w&&Math.abs(next.w-size.w)>80&&!drag&&!pinch)fit();else frame();size=next}).observe(viewport);
 return {show,render,add,placement,fit,focusItem,selectTool,legends,interacting:()=>!!drag||!!pinch,clearHistory:()=>{history=[];future=[];selected=connecting=null;rendered='';started=false;cancel()}}
}

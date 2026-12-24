import {decorDefaults,decorIcon,decorTitle} from './canvas-decor.mjs';
import {createKanvasUI} from './kanvas-ui.mjs';
import {createGalleryLayout} from './gallery-layout.mjs';
import {createThumbnailCache} from './thumbnail-cache.mjs';
import {createStudioUI} from './studio-ui.mjs';
import { createTableUI } from './table-ui.mjs';
import Model from './model.js';
import Editor from './editor.js';
import * as KanoCore from './core/index.ts';
import { ICONS } from './icons.mjs';
import { KanoPWA } from './pwa.mjs';
import { PUBLIC_CONFIG } from './public-config.ts';
export function mountWorkspace(managed=null) {
 if(window.KanoGuestView)return;
 const M=Model,E=Editor,C=KanoCore, $=id=>document.getElementById(id), app=$('app'), doc=$('document'), modal=$('modal'), pop=$('popover'), toast=$('toast');
 let splitPreference=false;try{splitPreference=sessionStorage.getItem('kano-legacy-regression')==='1'&&sessionStorage.getItem('kano-layout')==='split'}catch{} let libraryExpanded=!splitPreference, fullReader=false,scopeSearch='',restoringRoute=false;
 const browseState=new Map();const writingView=v=>['knotes','knotes-favorites','today'].includes(v);let panelOpen=false,panelWidth=360;try{panelWidth=Math.max(260,Math.min(720,Number(localStorage.getItem('kano-panel-width'))||360))}catch{};const collectionView=v=>splitPreference&&v==='all'?'classic-all':v;const homeView=n=>M.collection(n)==='kanvas'?'klibrary':M.collection(n)==='knotes'?'knotes':'all';const itemPath=n=>(M.collection(n)==='kanvas'?'K-Library':M.collection(n)==='knotes'?'K-notes':'Library')+(M.memberships(store,n).length?' / '+M.memberships(store,n).map(id=>M.spaceLabel(store,id)).join(' · '):'');
 // Gallery history belongs to Kano, not the browser's native scroll restoration.
 try{if(!splitPreference)history.scrollRestoration='manual'}catch{}
 let browseRestoreFrame=0,browseRestoring=false,priorScroll=0;
 const listScroller=$('note-list');
 function setFacetsTucked(tucked){app.classList.toggle('facets-tucked',tucked);$('library-facets').inert=tucked}
 function stopBrowseRestore(){
  if(browseRestoreFrame)cancelAnimationFrame(browseRestoreFrame);
  browseRestoreFrame=0;browseRestoring=false;priorScroll=listScroller.scrollTop;app.classList.remove('gallery-restoring');
 }
 function keepBrowse(){
  if(!booted||fullReader||!listScroller.clientHeight||app.classList.contains('studio-page-open')||canvasVisible())return;
  browseState.set(view,{type:typeFilter,tags:[...tagFilters],provider:providerFilter,date:dateFilter,query:scopeSearch,scroll:listScroller.scrollTop,tucked:app.classList.contains('facets-tucked'),limit:listLimit,layout:store.settings.layout,sort:store.settings.sort})
 }
 function loadBrowse(v){
  stopBrowseRestore();
  const b=browseState.get(v);typeFilter=b?.type||'all';tagFilters.clear();for(const t of b?.tags||[])tagFilters.add(t);providerFilter=b?.provider||'all';dateFilter=b?.date||'all';scopeSearch=b?.query||'';listLimit=b?.limit||LIST_BATCH;listView=v;if(b){store.settings.layout=b.layout;store.settings.sort=b.sort}if($('library-search'))$('library-search').value=scopeSearch;
  // Apply the saved header posture before rebuilding or measuring the gallery.
  browseRestoring=true;app.classList.add('gallery-restoring');
  setFacetsTucked(!!b?.tucked&&innerWidth<=760&&!splitPreference&&!writingView(v));
 }
 function restoreBrowseScroll(){
  if(browseRestoreFrame)cancelAnimationFrame(browseRestoreFrame);
  const targetView=view,y=browseState.get(view)?.scroll||0;
  if(fullReader||!listScroller.clientHeight||canvasVisible()){stopBrowseRestore();return}
  browseRestoring=true;app.classList.add('gallery-restoring');
  const apply=()=>{if(view!==targetView||fullReader||!listScroller.clientHeight){stopBrowseRestore();return false}listScroller.scrollTop=y;priorScroll=listScroller.scrollTop;return true};
  // Restore immediately, then once the masonry measurements have been painted.
  // Ignore the resulting scroll events so they cannot start a facet transition.
  if(!apply())return;
  browseRestoreFrame=requestAnimationFrame(()=>{if(!apply())return;browseRestoreFrame=requestAnimationFrame(()=>{if(!apply())return;browseRestoreFrame=requestAnimationFrame(stopBrowseRestore)})});
 }
 function syncRoute(replace=false){if(restoringRoute)return;const entry={kanoMuseum:true,view,id:selected,reader:fullReader||mobileEditor,panel:panelOpen,split:splitPreference};const prev=history.state;if(prev?.kanoMuseum&&prev.view===entry.view&&prev.id===entry.id&&prev.reader===entry.reader&&prev.panel===entry.panel&&prev.split===entry.split)return;if(entry.reader&&prev?.kanoMuseum&&prev.view===view&&!prev.reader)entry.fromGallery=view;try{history[replace?'replaceState':'pushState'](entry,'')}catch{}}
 function browseBack(){panelOpen=false;if(!splitPreference&&history.state?.reader&&history.state?.fromGallery===view){history.back();return}linkTrail=[];fullReader=false;mobileEditor=false;libraryExpanded=!splitPreference;focusMode=false;inspectorOpen=false;mode='read';void flushSave();if(!splitPreference)loadBrowse(view);renderAll();restoreBrowseScroll();syncRoute(true)}
 let store, storageError=false, view='all', selected=null, mode='read', sidebarCollapsed=false, focusMode=false, inspectorOpen=false, mobileEditor=false, drawer=false, undo=null, toastTimer=0, searchCursor=0, popAnchor=null,tagDraft=null,tourStep=0,tourFormat=false,tourChecked=false,tourMoved=false;
 const histories=new Map(),sessions=new Map(),editTargets=new Map();
 let repo=managed?.repo||new C.Repository(),saveQueue=null,saveState='pending',saveFailure=null,storageBlocked=false,assetBusy=false,versionsFor=null;
 let canvasChannel=null;try{canvasChannel=new BroadcastChannel('kano-kanvas:'+repo.db.name)}catch{}
 const thumbnailCache=createThumbnailCache(()=>repo),galleryLayout=createGalleryLayout($('note-list'));
 const currentSession=()=>sessions.get(selected);
 const flushSave=()=>saveQueue?saveQueue.flush().catch(()=>{}):Promise.resolve();
 const migrate=n=>{if(!n.document||n.document.type!=='doc'){n.document=C.migrateHTML(E.sanitize(typeof n.rich==='string'?n.rich:E.fromMarkdown(n.body)));n.body=C.markdown(n.document);n.plain=C.plainText(n.document);delete n.rich}return n};

 const brandSVG=document.querySelector(".brandmark").innerHTML;
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icon=name=>'<i data-icon="'+name+'" aria-hidden="true"></i>';
 function hydrate(root=document){root.querySelectorAll('i[data-icon]:not([data-ready])').forEach(el=>{const shapes=ICONS[el.dataset.icon]||[];el.innerHTML='<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">'+shapes.map(([name,attributes])=>'<'+name+' '+Object.entries(attributes).map(([k,v])=>k+'="'+escape(v)+'"').join(' ')+'></'+name+'>').join('')+'</svg>';el.dataset.ready='true'})}
 const iconButton=(name,label,action,extra='')=>'<button type="button" class="icon-btn" data-action="'+action+'" aria-label="'+escape(label)+'" title="'+escape(label)+'" '+extra+'>'+icon(name)+'</button>';
 const navItem=(item,count)=>'<button class="nav-item '+(view===item.value||view==='knotes-favorites'&&item.value==='knotes'?'active':'')+'" data-action="view" data-value="'+escape(item.value)+'" title="'+escape(item.name)+'" aria-label="'+escape(item.name)+'" '+(view===item.value||view==='knotes-favorites'&&item.value==='knotes'?'aria-current="page"':'')+'>'+ (item.emoji?'<span class="space-emoji">'+escape(item.emoji)+'</span>':item.color?'<span class="space-dot" style="color:'+escape(item.color)+'"></span>':icon(item.icon))+'<span class="nav-name">'+escape(item.name)+'</span>'+(count?'<span class="nav-num">'+count+'</span>':'')+'</button>';
 const nav=[{value:'all',name:'Library',icon:'Museum'},{value:'knotes',name:'K-notes',icon:'PencilLine'},{value:'kanvas',name:'Kanvas',icon:'GridNine'},{value:'klibrary',name:'K-Library',icon:'Folder'},{value:'inbox',name:'Inbox',icon:'Inbox'},{value:'today',name:'Today',icon:'CalendarDays'},{value:'favorites',name:'Favorites',icon:'Star'}], additional=[{value:'archive',name:'Archive',icon:'Archive'},{value:'trash',name:'Trash',icon:'Trash2'}];
 let booted=false,companion=new URLSearchParams(location.search).get('surface')==='kanvas',canvasFocus=false,canvasRefreshing=false,canvasChecking=false;
 const canvasVisible=()=>view==='kanvas'&&!fullReader&&!panelOpen&&!mobileEditor&&!app.classList.contains('studio-page-open');
 const canvasType=n=>{const key=M.itemType(n);return {key,icon:typeIcon(n),label:M.collection(n)==='knotes'?'K-note':({document:'Document',card:'Card',link:'Link',image:'Image',pdf:'PDF',table:'Table'}[key]||'Item')}};
 function placeCreated(n){if(view==='kanvas'||view==='klibrary'){n.museumCollection='kanvas';n.space='inbox';n.museumSpaceIds=[];if(view==='kanvas')n.museumCanvas=kanvasUI.placement(n);return true}return false}
 let klibraryExpanded=false;
 const canvasColors=['#f4dfa1','#f8c4b5','#e1c9f0','#c1ddf5','#bbdfc8','#f4e7cb','#d7d8dc','#374a45','#443752','#30435b','#5a3934','#282828'];
 function palette(value,field='item-color'){return '<div class="color-picker-grid" role="group" aria-label="Background color"><input type="hidden" id="'+field+'" value="'+escape(value||'')+'">'+['',...canvasColors].map(c=>'<button type="button" class="palette-swatch" data-color-value="'+c+'" data-color-field="'+field+'" style="--swatch:'+(c||'var(--paper)')+'" aria-label="'+(c||'Default color')+'" aria-pressed="'+(c===(value||''))+'">'+(!c?'⊘':'')+'</button>').join('')+'</div>'}
 function emojiGrid(value,field){return '<div class="emoji-picker"><input type="hidden" id="'+field+'" value="'+escape(value)+'">'+C.SPACE_EMOJIS.map(e=>'<button type="button" data-emoji-field="'+field+'" data-emoji-value="'+e+'" aria-label="'+e+'" aria-pressed="'+(e===value)+'">'+e+'</button>').join('')+'</div>'}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-color-field],[data-emoji-field]');if(!b)return;const field=b.dataset.colorField||b.dataset.emojiField,input=$(field);if(!input)return;input.value=b.dataset.colorValue??b.dataset.emojiValue;b.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
 function copyToLibrary(n){const data=structuredClone(n);for(const k of ['id','created','updated','museumCanvas','museumCanvasText','museumCanvasDecor','museumSession','deleted','daily','favorite','archived','trashed','museumSpaceIds'])delete data[k];return M.create(store,'inbox',{...data,space:'inbox',museumCollection:'library',daily:null})}

 function legacyWorkspace(){
   try{const raw=localStorage.getItem(M.STORAGE_KEY)||localStorage.getItem(M.LEGACY_STORAGE_KEY);if(raw){const old=JSON.parse(raw);if(M.validate(old))return M.normalize(old)}}catch{}
   return M.defaults()
 }
 const media=matchMedia('(prefers-color-scheme: dark)');
 function applySettings(){
 const s=store.settings,root=document.documentElement,dark=s.appearance==='system'?media.matches:s.appearance==='dark';root.dataset.theme=dark?'dark':'light';root.style.colorScheme=root.dataset.theme;root.style.backgroundColor=dark?'#141414':'#f5f0e7';try{localStorage.setItem('kano-last-theme',root.dataset.theme)}catch{};root.dataset.font=s.font;root.style.setProperty('--editor-size',Math.min(21,Math.max(14,Number(s.size)||16))+'px');
 const c=M.deriveAccent(s.accent,dark);for(const [key,value] of Object.entries({'--primary':c.primary,'--on-primary':c.on,'--accent':c.accent,'--accent-strong':c.strong}))root.style.setProperty(key,value);
 document.querySelector('meta[name=theme-color]').content=dark?'#141414':'#F5F0E7';
 }

 media.addEventListener?.('change',applySettings);
 function save(forceRevision=false){
   if(!saveQueue){saveState='error';storageError=true;renderSave();return}
   cloudGeneration++;if(cloudActive()&&cloudPhase!=='auth')cloudStatus(navigator.onLine?'pending':'offline');saveQueue.scheduleLatest(store,forceRevision)
 }
 function renderSave(){
   const p=$('save-status');p.dataset.error=String(saveState==='error'||saveState==='conflict');
   const stateText={pending:'Saving locally…',saved:'Saved locally',error:'Not saved locally',conflict:'Newer copy in another tab'};
   const status=saveState==='saved'&&cloudAttached()?(cloudNames[cloudPhase]||stateText.saved):(stateText[saveState]||stateText.error);
   const token=saveState+'|'+status;if(p.dataset.rendered===token)return;p.dataset.rendered=token;p.dataset.state=saveState;
   p.innerHTML=icon(saveState==='saved'?(cloudPhase==='synced'?'CheckCheck':cloudAttached()&&cloudPhase!=='local'?'CloudOff':'CheckCircle2'):saveState==='pending'?'Clock':'Info')+'<span>'+escape(status)+'</span>'+
    (saveState==='error'&&saveQueue?'<button type="button" class="save-retry" data-action="retry-save">Retry</button>':'')+
    (saveState==='conflict'?'<button type="button" class="save-retry" data-action="save-help">Details</button>':'');
   hydrate(p)
 }
 function saveStatus(status,error){
   saveState=status;saveFailure=error??null;storageError=status==='error'||status==='conflict';
   if(status==='conflict')storageBlocked=true;if(status==='saved'&&booted)canvasChannel?.postMessage('saved');renderSave();if(status==='saved'&&cloudActive()&&cloudPhase!=='auth'&&!cloudRun)cloudSchedule()
 }
 async function boot(){
   app.hidden=true;
   try{
     const existing=await repo.load();
     if(existing&&!M.validate(existing))throw Error('Stored workspace is invalid; existing data was left untouched');
     const original=existing?JSON.stringify(existing):null;store=existing?M.normalize(existing):managed?(()=>{const w=M.defaults();w.notes=[];w.spaces=[];w.tagLibrary=[];w.lastId=undefined;return w})():legacyWorkspace();C.repairCuration(store.spaces,store.notes);C.repairCanvas(store.notes);store.notes.forEach(migrate);for(const n of store.notes)C.validateDocument(n.document);
     saveQueue=new C.SaveQueue(repo,saveStatus,300);
     if(!existing||JSON.stringify(store)!==original){saveQueue.schedule(store);await saveQueue.flush()}else saveStatus('saved')
   }catch(error){if(managed)throw error;saveFailure=error;storageError=true;saveState=error?.name==='WorkspaceConflict'?'conflict':'error';if(!store){if(managed)throw error;store=legacyWorkspace();store.notes.forEach(migrate)}if(!saveQueue){storageBlocked=true;for(const n of store.notes){try{C.validateDocument(n.document)}catch{n.document=C.migrateHTML(E.sanitize(E.fromMarkdown(n.body)))}}}}
   selected=store.lastId&&M.byId(store,store.lastId)&&M.active(M.byId(store,store.lastId))?store.lastId:M.filtered(store,'all')[0]?.id||null;
   sidebarCollapsed=!!store.settings.sidebar;if(companion){view='kanvas';selected=null;libraryExpanded=false;}applySettings();hydrate();app.hidden=false;$('boot-screen')?.remove();booted=true;renderAll();syncRoute(true);managed?.renderIdentity();if(!store.settings.onboarding&&!companion)tourModal(0);else retryPendingSources();
   if(storageError)notify('Local storage unavailable. Export important notes.',null,'error');else void initCloud();
 }
 function activeNote(){return M.byId(store,selected)}
 function viewName(){if(view==='knotes-favorites')return 'K-notes';return view.startsWith('space:')?M.spaceById(store,view.slice(6)).name:[...nav,...additional].find(x=>x.value===view)?.name||'Library'}
 function refreshShell(){queueGuide();const mobileWriting=document.querySelector('.mobile-nav [data-value=knotes],.mobile-nav [data-value=today]');if(mobileWriting){mobileWriting.dataset.value=splitPreference?'today':'knotes';mobileWriting.querySelector('span').textContent=splitPreference?'Today':'K-notes';}const phone=innerWidth<=760,studioPage=app.classList.contains('studio-page-open'),kanvas=canvasVisible(),expanded=innerWidth>760&&libraryExpanded&&!focusMode&&!kanvas;app.classList.toggle('kanvas-open',kanvas);app.classList.toggle('kanvas-focus',kanvas&&canvasFocus);if(kanvas){const b=$('kanvas-page').querySelector('[data-kv=focus]');if(b&&b.getAttribute('aria-pressed')!==String(canvasFocus)){b.setAttribute('aria-pressed',String(canvasFocus));b.setAttribute('aria-label',canvasFocus?'Exit focus mode':'Focus mode');b.title=canvasFocus?'Exit focus mode':'Focus mode';b.innerHTML=icon(canvasFocus?'Minimize2':'Maximize2');hydrate(b)}}app.classList.toggle('kanvas-companion',companion);$('kanvas-page').inert=!kanvas||drawer;app.classList.toggle('library-expanded',expanded);app.classList.toggle('museum-reader',fullReader&&!focusMode);app.classList.toggle('classic-layout',splitPreference);app.classList.toggle('writing-view',writingView(view));app.classList.toggle('reader-panel',panelOpen&&!phone&&!focusMode);app.style.setProperty('--reader-list-width',panelWidth+'px');const divider=$('reader-divider');divider.hidden=!panelOpen||phone||focusMode;divider.setAttribute('aria-valuenow',String(panelWidth));const saveEl=$('save-status'),slot=$('gallery-save-slot'),footer=document.querySelector('.workspace-footer');if(kanvas){if(saveEl.parentNode!==$('kv-save'))$('kv-save').append(saveEl)}else if(expanded&&saveEl.parentNode!==slot)slot.append(saveEl);else if(!expanded&&saveEl.parentNode!==footer)footer.prepend(saveEl);const expand=document.querySelector('.gallery-toggle');expand.setAttribute('aria-pressed',String(expanded));expand.setAttribute('aria-label',expanded?'Return to split view':'Expand library');expand.title=expanded?'Return to split view':'Expand library';expand.innerHTML=icon(expanded?'Minimize2':'Maximize2');hydrate(expand);$('sidebar').inert=companion||kanvas&&canvasFocus||(phone?!drawer:sidebarCollapsed); $('collection').inert=kanvas||studioPage||fullReader&&!focusMode||phone&&(mobileEditor||drawer);$('main-content').inert=kanvas||studioPage||expanded||phone&&(!mobileEditor||drawer);app.classList.toggle('sidebar-collapsed',sidebarCollapsed);app.classList.toggle('focus-mode',focusMode);app.classList.toggle('mobile-editor',mobileEditor);app.classList.toggle('drawer-open',drawer);$('inspector').hidden=!inspectorOpen||focusMode;document.querySelector('.collapse-btn').setAttribute('aria-label',drawer?'Close menu':'Collapse sidebar');document.querySelectorAll('.mobile-nav [data-action=view]').forEach(b=>{b.classList.toggle('active',!studioPage&&b.dataset.value===view);if(!studioPage&&b.dataset.value===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}
 function focusVisibleWorkspace(){
  const target=canvasVisible()?$('kanvas-page'):app.classList.contains('studio-page-open')?$('studio-page'):!$('collection').inert?$('collection'):$('main-content');
  target?.focus({preventScroll:true})
 }
 document.querySelector('.skip-link')?.addEventListener('click',e=>{if(!app.hidden){e.preventDefault();focusVisibleWorkspace()}});
 function syncSourceDisclosure(){const d=doc.querySelector('.source-more');if(d){const wide=innerWidth>760;if(d.dataset.wide!==String(wide)){if(splitPreference)d.open=wide;d.dataset.wide=String(wide)}}}
 function renderNav(){
  const counts={all:0,inbox:0,favorites:0,archive:0,trash:0,knotes:0};for(const n of store.notes){if(n.deleted)continue;if(n.trashed)counts.trash++;else if(n.archived)counts.archive++;else{if(M.collection(n)==='knotes')counts.knotes++;else if(M.collection(n)==='library')counts.all++;if(n.space==='inbox')counts.inbox++;if(n.favorite)counts.favorites++}}
  $('primary-nav').innerHTML=nav.filter(x=>splitPreference?!['kanvas','klibrary'].includes(x.value):['all','knotes','kanvas'].includes(x.value)).map(x=>x.value==='kanvas'?'<div class="kanvas-nav-row">'+navItem(x,null)+iconButton(klibraryExpanded||view==='klibrary'?'ChevronDown':'ChevronRight','Toggle K-Library','klibrary-toggle','aria-expanded="'+(klibraryExpanded||view==='klibrary')+'"')+'</div>'+((klibraryExpanded||view==='klibrary')?'<div class="klibrary-nav">'+navItem(nav.find(x=>x.value==='klibrary'),null)+'</div>':''):navItem(x,counts[x.value]??null)).join('')+(splitPreference?'<button class="nav-item studio-nav" data-action="idea-studio" title="Idea studio" aria-label="Idea studio">'+icon('Network')+'<span class="nav-name">Idea studio</span></button>':'');
  const byParent=new Map();for(const space of M.liveSpaces(store)){const parent=space.museumParent||null;if(!byParent.has(parent))byParent.set(parent,[]);byParent.get(parent).push(space)}
  const stack=(byParent.get(null)||[]).map(s=>[s,0]).reverse(),treeRows=[],seen=new Set();
  while(stack.length){const [s,depth]=stack.pop();if(seen.has(s.id))continue;seen.add(s.id);const kids=byParent.get(s.id)||[],open=!collapsedSpaces.has(s.id);treeRows.push('<div class="space-tree-row" style="--indent:'+Math.min(depth,6)+'">'+(kids.length?iconButton(open?'ChevronDown':'ChevronRight',open?'Collapse '+s.name:'Expand '+s.name,'space-tree-toggle','data-id="'+escape(s.id)+'" aria-expanded="'+open+'"'):'<span class="tree-indent"></span>')+navItem({value:'space:'+s.id,name:s.name,color:s.color,emoji:s.museumEmoji||'📁'},null)+(!splitPreference?iconButton('Plus','Create subspace in '+s.name,'space-child-direct','data-id="'+escape(s.id)+'"'):'')+'</div>');if(open)for(let i=kids.length-1;i>=0;i--)stack.push([kids[i],depth+1])}
  $('space-nav').innerHTML=treeRows.join('');
  $('secondary-nav').innerHTML=additional.map(x=>navItem(x,counts[x.value])).join('')+(!splitPreference?iconButton('FileUp','Import notes','import'):'');
  if(app.classList.contains('studio-page-open')){$('sidebar').querySelectorAll('[aria-current=page]').forEach(b=>{b.removeAttribute('aria-current');b.classList.remove('active')});const b=$('sidebar').querySelector('.studio-nav');b?.setAttribute('aria-current','page');b?.classList.add('active')}hydrate($('sidebar'));refreshShell();
 }
 const collapsedSpaces=new Set();
 const LIST_BATCH=80;let listLimit=LIST_BATCH,listView=null;
 let typeFilter='all';const tagFilters=new Set(),multiIds=new Set();let selecting=false,press=null,ignoreCardClickUntil=0,ignoreCardId=null,pendingDelete=[],pendingSpace=null;
 const typeNotes=()=>M.filtered(store,collectionView(view),scopeSearch).filter(n=>(typeFilter==='all'||M.itemType(n)===typeFilter)&&sourceMatches(n));
 const visibleNotes=()=>typeNotes().filter(n=>[...tagFilters].every(k=>n.tags.some(t=>M.tagKey(t)===k)));
 const clearSelection=()=>{selecting=false;multiIds.clear()};
 const emptyDrawing='<svg class="empty-doodle" aria-hidden="true" width="186" height="106" viewBox="0 0 186 106" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="137" cy="27" r="13"/><path d="M89 25q7-5 14 0m-38 9q6-4 12 0M9 82q28-28 59-16 21 9 44 13 25 4 65-16M9 89q37-12 76 0t91-3M37 72V43q0-5 4-5t4 5v10h5q5 0 5-6v-4m-10 22h-9m92 24 9-4m-95 12 13-2"/></svg>';
 const spaceEmptyGuide=()=>'<div class="space-empty-guide"><h2>Make this space yours</h2><p>Collect references, develop an idea, or bring in something you already saved.</p><div class="space-guide-actions"><button class="secondary" data-action="space-library">'+icon('LibraryBig')+' Add from Library</button><button class="secondary" data-action="space-knotes">'+icon('FileText')+' Add from K-notes</button><button class="secondary" data-action="space-child">'+icon('Folder')+' Create subspace</button></div></div>';
 const emptyState=()=>'<div class="empty-state">'+emptyDrawing+'<h2>It\'s empty here...</h2><button class="primary empty-cta" data-action="create-menu">What\'s on your mind?</button></div>';
 const quoteState='<div class="empty-quotes">'+[
 ["Don’t bury your thoughts, put your vision to reality.","Bob Marley"],
 ["Keep your face always toward the sunshine · and shadows will fall behind you.","Walt Whitman"],
 ["To find yourself, think for yourself.","Socrates"]
 ].map(([q,a])=>'<blockquote>“'+escape(q)+'”<cite> ·  '+escape(a)+'</cite></blockquote>').join('')+'</div>';
 function updateFilter(){clearSelection();listLimit=LIST_BATCH;if(!visibleNotes().some(n=>n.id===selected)){selected=visibleNotes()[0]?.id||null;mobileEditor=false;mode='read'}renderAll()}
 function filterModal(){
  const tags=[...new Map(typeNotes().flatMap(n=>n.tags.map(t=>[M.tagKey(t),M.tagInfo(store,t)]))).values()];
  openModal(modalHead('Filter by tags')+'<div class="modal-body"><div class="source-filter-grid"><div class="field"><label for="source-provider-filter">Link source</label><select id="source-provider-filter">'+[['all','Any source'],['youtube','YouTube'],['instagram','Instagram'],['tiktok','TikTok'],['x','X'],['vimeo','Vimeo'],['reddit','Reddit'],['linkedin','LinkedIn'],['threads','Threads'],['facebook','Facebook'],['github','GitHub'],['medium','Medium'],['web','Website']].map(([v,label])=>'<option value="'+v+'" '+(providerFilter===v?'selected':'')+'>'+label+'</option>').join('')+'</select></div><div class="field"><label for="source-date-filter">Date</label><select id="source-date-filter">'+[['all','Any time'],['1','Captured in last 24 hours'],['7','Captured in last 7 days'],['30','Captured in last 30 days'],['revisit','Revisit: last edited 14+ days ago']].map(([v,label])=>'<option value="'+v+'" '+(dateFilter===v?'selected':'')+'>'+label+'</option>').join('')+'</select></div></div><h3 class="source-filter-title">Tags</h3><div class="tag-options filter-options">'+(tags.length?tags.map(t=>'<button class="chip color-chip" style="--tag-color:'+escape(t.color)+'" aria-pressed="'+tagFilters.has(t.key)+'" data-action="filter-toggle" data-value="'+escape(t.key)+'"><span class="tag-mark"></span>'+escape(t.name)+(tagFilters.has(t.key)?' '+icon('Check'):'')+'</button>').join(''):'<p class="modal-copy">No tags in this collection yet.</p>')+'</div><div class="modal-actions"><button class="secondary" data-action="filter-clear">Clear filters</button><button class="primary" data-action="close-modal">Done</button></div></div>','Filter by tags')
 }
 function toggleCard(id){if(!visibleNotes().some(n=>n.id===id))return;selecting=true;if(multiIds.has(id))multiIds.delete(id);else multiIds.add(id);renderList()}
 function bulkBar(all=visibleNotes()){
  const allowed=new Set(all.map(n=>n.id));for(const id of multiIds)if(!allowed.has(id))multiIds.delete(id);
  const bar=$('bulk-bar');bar.hidden=!selecting;
  if(!selecting)return;
  bar.innerHTML='<div class="bulk-heading"><strong>'+multiIds.size+' selected</strong><button class="secondary bulk-all" data-action="select-all">'+(all.length&&multiIds.size===all.length?'Deselect all':'Select all')+'</button>'+iconButton('X','Cancel selection','selection-cancel')+'</div><div class="bulk-actions">'+(view==='trash'?'<button class="secondary" data-action="bulk-restore">'+icon('RotateCcw')+' Restore</button><button class="secondary danger-text" data-action="bulk-delete">'+icon('Trash2')+' Delete permanently</button>':view==='archive'?'<button class="secondary" data-action="bulk-restore">'+icon('RotateCcw')+' Restore</button><button class="secondary danger-text" data-action="bulk-trash">'+icon('Trash2')+' Trash</button>':'<button class="secondary" data-action="bulk-move">'+icon('Folder')+' Move</button><button class="secondary" data-action="bulk-memberships">'+icon('Plus')+' Add to spaces</button><button class="secondary" data-action="bulk-favorite">'+icon('Star')+' Favorite</button><button class="secondary" data-action="bulk-archive">'+icon('Archive')+' Archive</button><button class="secondary danger-text" data-action="bulk-trash">'+icon('Trash2')+' Trash</button>')+'</div>';
  if(!splitPreference&&!['archive','trash'].includes(view)){const chosen=[...multiIds].map(id=>M.byId(store,id));const dest=writingView(view)||view==='klibrary'?'library':'knotes';const actions=bar.querySelector('.bulk-actions');if(!writingView(view))actions.querySelector('[data-action=bulk-favorite]')?.remove();if(chosen.length&&chosen.every(n=>n&&!n.museumSession&&(dest==='library'||M.itemType(n)==='document'&&!n.daily)&&M.collection(n)!==dest))actions.insertAdjacentHTML('afterbegin','<button class="secondary" data-action="bulk-home" data-value="'+dest+'">'+icon('FileText')+(dest==='knotes'?' Move to K-notes':' Copy to Library')+'</button>')}
  bar.querySelectorAll('.bulk-actions button').forEach(b=>b.disabled=!multiIds.size);hydrate(bar)
 }
 function bulkUpdate(patch,label){
  const notes=[...multiIds].map(id=>M.byId(store,id)).filter(Boolean);if(!notes.length)return;
  const prior=notes.map(n=>[n,{...n}]);notes.forEach(n=>M.update(n,typeof patch==='function'?patch(n):patch));clearSelection();
  if(!visibleNotes().some(n=>n.id===selected)){selected=visibleNotes()[0]?.id||null;mobileEditor=false;mode='read'}
  save();renderAll();notify(notes.length+' '+(notes.length===1?'note':'notes')+' '+label,()=>{for(const [n,old] of prior)if(!n.deleted&&M.byId(store,n.id)===n)Object.assign(n,old);save();renderAll()})
 }
 function askDelete(ids){pendingDelete=ids.filter(id=>M.byId(store,id)?.trashed);if(!pendingDelete.length)return;const count=pendingDelete.length;confirmAction('Delete permanently','<p class="modal-copy">Permanently delete '+count+' '+(count===1?'note':'notes')+' from your library and synced devices? This cannot be undone in Trash. Existing exported backups and stored media may still exist.</p>','delete-confirm','Delete permanently','close-modal')}
 function deleteNotes(){
  const ids=pendingDelete;pendingDelete=[];let count=0;
  for(const id of ids){const n=M.byId(store,id);if(!n?.trashed)continue;const {created}=n;for(const k of Object.keys(n))delete n[k];Object.assign(n,{id,created,updated:new Date().toISOString(),title:'',body:'',plain:'',document:C.emptyDocument(),space:'inbox',tags:[],favorite:false,archived:false,trashed:true,daily:null,deleted:true});sessions.get(id)?.destroy();sessions.delete(id);histories.delete(id);editTargets.delete(id);count++}
  C.repairCanvas(store.notes);clearSelection();closeModal();if(!M.byId(store,selected)){selected=visibleNotes()[0]?.id||null;mobileEditor=false;mode='read'}save();renderAll();notify(count+' '+(count===1?'note':'notes')+' permanently deleted')
 }
 function askSpaceDelete(){const space=M.liveSpaces(store).find(s=>'space:'+s.id===view);if(!space)return;pendingSpace=space.id;const count=store.notes.filter(n=>!n.deleted&&M.inSpace(store,n,space.id)&&!n.trashed&&M.memberships(store,n).length===1&&n.space===space.id).length;
  openModal(modalHead('Delete '+space.name+'?')+'<div class="modal-body"><p class="modal-copy">Also move the '+count+' '+(count===1?'note':'notes')+' exclusive to this space to Trash?</p><p class="modal-copy">Shared items stay in their other spaces. Subspaces move up one level. Choose No to keep every item in its original collection.</p><div class="space-delete-options"><button class="primary" data-action="space-delete-keep">No, keep my notes</button><button class="secondary danger-text" data-action="space-delete-trash">Yes, move notes to Trash</button><button class="secondary" data-action="close-modal">Cancel</button></div></div>','Delete space');modal.querySelector('[data-action=space-delete-keep]')?.focus()
 }
 function deleteSpace(trash){const space=M.liveSpaces(store).find(s=>s.id===pendingSpace);pendingSpace=null;if(!space)return;
  for(const n of store.notes)if(!n.deleted&&M.inSpace(store,n,space.id)){const exclusive=M.memberships(store,n).length===1&&n.space===space.id;M.update(n,{...M.removeSpace(store,n,space.id),...(trash&&exclusive&&!n.trashed?{trashed:true}:{})})}for(const child of M.children(store,space.id))child.museumParent=space.museumParent||null;Object.assign(space,{name:'Deleted space',color:'#808080',museumParent:null,deleted:true});closeModal();switchView('all');save();notify(trash?'Space deleted. Notes moved to Trash.':'Space deleted. Items kept in your library.')
 }

 // Source capture uses the same private document, tags, trash, backup and sync lifecycle.
 const ITEM_TYPES=[['all','All',null],['document','Documents','FileText'],['card','Cards','StickyNote'],['link','Links','Link2'],['image','Images','ImagePlus'],['pdf','PDFs','FileText'],['table','Tables','Table']];
 const typeLabel=n=>({document:'Document',card:'Card',link:'Link',image:'Image',pdf:'PDF',table:'Table'})[M.itemType(n)]||'Document';
 const typeIcon=n=>ITEM_TYPES.find(t=>t[0]===M.itemType(n))?.[2]||'FileText';
 const checkedSources=new WeakMap();
 const safeSource=n=>{const s=n?.museumSource;if(!s||typeof s!=='object')return null;if(!checkedSources.has(s))checkedSources.set(s,C.validateMuseumSource(s));return checkedSources.get(s)?s:null};
 const sourceProvider=n=>{const s=safeSource(n);return s?.type==='link'?C.parseSourceURL(s.url).provider:null};
 const sourceLabel=n=>sourceProvider(n)?C.providerLabel(sourceProvider(n)):typeLabel(n);
 let sourceCaptureKind=null,providerFilter='all',dateFilter='all',sourceFetches=new Set(),sourceRetryTimer=0;
 const sourceMatches=n=>(providerFilter==='all'||sourceProvider(n)===providerFilter)&&(dateFilter==='all'||(dateFilter==='revisit'?Date.parse(n.updated)<=Date.now()-14*86400000:Date.parse(n.created)>=Date.now()-Number(dateFilter)*86400000));
 const resetSourceFilters=()=>{providerFilter='all';dateFilter='all'};
 const plainDoc=value=>({type:'doc',content:String(value).replace(/\r\n?/g,'\n').split('\n').map(text=>({type:'paragraph',...(text?{content:[{type:'text',text}]}:{})}))});
 function sourceCapture(kind,initial=null){
  sourceCaptureKind=kind;drawer=false;refreshShell();const link=kind==='link',pdf=kind==='pdf';
  openModal(modalHead(link?'Save a link':pdf?'Save a PDF':'Save an image')+'<form id="source-form" class="modal-body quick-card-form"><div class="field">'+(link?'<label for="source-url">Link</label><input id="source-url" type="url" placeholder="https://…" maxlength="2048" autocapitalize="none" required>':'<label for="source-file">Choose a file</label><input id="source-file" type="file" accept="'+(pdf?'application/pdf,.pdf':'image/jpeg,image/png,image/webp,image/gif')+'" required><small class="modal-copy">'+(pdf?'PDFs up to 1 MiB; included in your private backup.':'JPEG, PNG, WebP or GIF; Kano optimizes still images.')+'</small>')+'</div><div class="field"><label for="source-title">Title (optional)</label><input id="source-title" maxlength="200" placeholder="'+(link?'Use the source title':'Use the file name')+'"></div><div class="field"><label for="source-reflection">Your reflection (optional)</label><textarea id="source-reflection" rows="4" maxlength="12000" placeholder="What made this worth keeping?"></textarea></div>'+(link?'<label class="confirm-check"><input type="checkbox" id="source-preview-opt" checked> Fetch public title and preview when online</label><p class="modal-copy" id="source-provider-hint">Only the supported public source address is shared with the provider, not your reflection. Other links save with an editable title.</p>':'')+'<details class="capture-organization"><summary>'+icon('Folder')+' '+escape(M.spaceById(store,view.startsWith('space:')?view.slice(6):'inbox').name)+' · Organize</summary><div class="field"><label for="source-space">Save in</label><select id="source-space">'+destinationOptions(view.startsWith('space:')?view.slice(6):'inbox')+'</select></div>'+ (M.usedTags(store).length?'<div class="field"><label>Existing tags</label><div class="source-tag-picker">'+M.usedTags(store).map(t=>'<label class="source-tag-choice" style="--tag-color:'+escape(t.color)+'"><input type="checkbox" name="source-tag" value="'+escape(t.name)+'"><span>'+escape(t.name)+'</span></label>').join('')+'</div></div>':'')+'</details><p id="source-error" role="alert" class="danger-text" hidden></p><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary" type="submit">Save source</button></div></form>','Save source');
  if(link&&typeof initial==='string')$('source-url').value=initial;
  if(!link&&initial instanceof File){const dt=new DataTransfer();dt.items.add(initial);$('source-file').files=dt.files}
  const input=$('source-url');const hint=()=>{try{const url=C.parseSourceURL(input.value),plan=C.previewPlan(url.url);$('source-provider-hint').textContent=C.providerLabel(url.provider)+(plan?' · Public preview attempted after saving. Your reflection stays private.':' · Original link saved; automatic metadata is not supported for this address. You can enter a title.')}catch{$('source-provider-hint').textContent='Paste a public link. Your reflection stays private.'}};input?.addEventListener('input',hint);if(initial&&link)hint();
  input?.focus({preventScroll:true})
 }
 async function commitSource(){
  const form=$('source-form'),kind=sourceCaptureKind,workspace=store,space=$('source-space')?.value||(view.startsWith('space:')?view.slice(6):'inbox');
  if(!form||assetBusy||!saveQueue||storageBlocked)return;
  const button=form.querySelector('[type=submit]'),error=$('source-error');button.disabled=true;assetBusy=true;error.hidden=true;
  try{
   let title=$('source-title').value.trim(),document=plainDoc($('source-reflection').value),museumSource,museumPreview;
   if(kind==='link'){
    const parsed=C.parseSourceURL($('source-url').value);
    museumSource={version:1,type:'link',url:parsed.url,preview:$('source-preview-opt').checked&&parsed.videoId?'pending':'manual',moments:[]};
    const enabled=$('source-preview-opt').checked,plan=C.previewPlan(parsed.url);
    museumPreview={version:1,url:parsed.url,status:!enabled?'disabled':plan?'pending':'unavailable',titlePolicy:title?'manual':'auto'};
    title=title||C.suggestedSourceTitle(parsed.url);
   }else{
    const file=$('source-file').files?.[0];if(!file)throw Error('Choose a file first.');
    const filename=C.safeFilename(file.name);
    title=title||filename.replace(/\.[a-zA-Z0-9]{1,6}$/,'')||filename;
    if(kind==='pdf')museumSource={version:1,type:'pdf',filename,data:await C.preparePDF(file)};
    else{
     const prepared=await C.prepareMedia(file);if(store!==workspace||!form.isConnected||!modal.open)throw Error('Capture canceled.');
     const asset=await repo.putAsset(prepared);
     document.content.unshift({type:'kanoImage',attrs:{assetId:asset.id,name:asset.name,mime:asset.mime,width:asset.width,height:asset.height}});
     museumSource={version:1,type:'image',filename};
    }
   }
   if(store!==workspace||!form.isConnected||!modal.open||!C.validateMuseumSource(museumSource))throw Error('Source could not be saved.');
   C.validateDocument(document);
   const tags=[...form.querySelectorAll('[name=source-tag]:checked')].map(x=>x.value);const n=M.create(workspace,space,{title,tags,document,body:C.markdown(document),plain:C.plainText(document),museumSource,...(museumPreview?{museumPreview}:{}),itemType:'document'});
   if(placeCreated(n)){}else if(space!=='inbox'&&M.liveSpaces(store).some(s=>s.id===space))view='space:'+space;else if(view.startsWith('space:'))view=splitPreference?'inbox':'all';else if(view!=='inbox'&&view!=='klibrary')view='all';if(splitPreference){tagFilters.clear();resetSourceFilters();typeFilter='all';}
   closeModal();save();if(view==='kanvas'||view==='klibrary')renderAll();else selectNote(n.id);await saveQueue.flush();notify('Source saved locally');
   if(museumPreview?.status==='pending')void enrichSource(n);
  }catch(e){if(form.isConnected&&modal.open){error.textContent=e.message||'Could not save source.';error.hidden=false}else notify(e.message||'Could not save source.',null,'error')}
  finally{assetBusy=false;if(button.isConnected)button.disabled=false}
 }
 const previewFor=n=>{const source=safeSource(n);if(source?.type!=='link')return null;if(C.validateMuseumPreview(n.museumPreview,source))return n.museumPreview;return {version:1,url:source.url,status:source.preview==='pending'?'pending':source.preview==='ready'?'ready':'disabled',titlePolicy:n.title===C.defaultSourceTitle(source.url)?'auto':'manual',...(source.preview==='ready'?{title:n.title.slice(0,200),...(source.author?{author:source.author}:{})}:{})}};
 function scheduleSourceRetry(){
  clearTimeout(sourceRetryTimer);if(!navigator.onLine||!document.querySelector('meta[name=kano-pwa]'))return;
  const due=store.notes.filter(n=>M.active(n)&&previewFor(n)?.status==='pending'&&C.previewPlan(n.museumSource?.url||'')&&!sourceFetches.has(n.id)).map(n=>previewFor(n).retryAt||0);
  if(due.length)sourceRetryTimer=setTimeout(retryPendingSources,Math.max(500,Math.min(300000,Math.min(...due)-Date.now())))
 }
 function previewChanged(n,patch){M.update(n,patch);save();if(canvasVisible())kanvasUI.render();else renderList();if(selected===n.id&&mode==='read'&&!$('source-player')?.querySelector('iframe')){const disclosure=doc.querySelector('.source-more')?.open;renderDocument(true);const current=doc.querySelector('.source-more');if(current&&disclosure!==undefined)current.open=disclosure}}
 async function enrichSource(n,explicit=false){
  const source=safeSource(n),plan=source?.type==='link'?C.previewPlan(source.url):null;
  if(!plan||!M.active(n)||sourceFetches.has(n.id))return;
  if(!document.querySelector('meta[name=kano-pwa]')){if(explicit)notify('Automatic previews are available on hosted Kano.');return}
  let meta=previewFor(n);if(!meta)return;
  if(explicit){meta={...meta,status:'pending',attempts:0,retryAt:0};previewChanged(n,{museumPreview:meta,...(C.parseSourceURL(source.url).videoId?{museumSource:{...source,preview:'pending'}}:{})})}
  if(!explicit&&meta.status==='unavailable'&&(!meta.checkedAt||Date.now()-meta.checkedAt>7*86400000)){meta={...meta,status:'pending',attempts:0,retryAt:0};previewChanged(n,{museumPreview:meta})}
  if(meta.status!=='pending'||!navigator.onLine||(!explicit&&(meta.retryAt||0)>Date.now())){if(explicit&&!navigator.onLine)notify('Preview queued until you reconnect');return}
  sourceFetches.add(n.id);const workspace=store,oldTitle=n.title,abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000),epoch=meta;
  const valid=()=>store===workspace&&M.byId(store,n.id)===n&&M.active(n)&&n.museumSource?.url===source.url&&previewFor(n)?.status==='pending';
  let permanent=false;
  try{
   const endpoint=new URL('./api/source-preview',location.href);endpoint.searchParams.set('source',plan.canonical);
   const res=await fetch(endpoint,{credentials:'omit',signal:abort.signal,headers:{Accept:'application/json'}});
   if(!res.ok){permanent=[400,403,404].includes(res.status);throw Error('Preview unavailable')}
   const data=await res.json(),clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
   const title=clean(data.title,200),author=clean(data.author,200),description=clean(data.description,1000),thumbnail=C.safePreviewImage(data.thumbnail);
   if(!title&&!author&&!description&&!thumbnail){permanent=true;throw Error('Preview unavailable')}
   if(!valid())return;
   const current=previewFor(n),next={...current,status:'ready',title:title||current.title||n.title.slice(0,200)||C.suggestedSourceTitle(source.url),...(author?{author}:{}),...(description?{description}:{}),...(thumbnail?{thumbnail}:{}),checkedAt:Date.now(),attempts:0,retryAt:0};
   const patch={museumPreview:next};
   if(C.parseSourceURL(source.url).videoId)patch.museumSource={...n.museumSource,preview:'ready',...(author?{author}:{})};
   if(title&&current.titlePolicy==='auto'&&n.title===oldTitle&&!(selected===n.id&&mode==='edit'))patch.title=title;
   if(!C.validateMuseumPreview(next,n.museumSource))throw Error('Invalid metadata');
   previewChanged(n,patch);if(explicit)notify('Preview updated');
  }catch{
   if(!valid())return;
   const current=previewFor(n),attempts=Math.min(3,(current.attempts||0)+1),status=permanent||attempts===3?'unavailable':'pending';
   previewChanged(n,{museumPreview:{...current,status,attempts,checkedAt:Date.now(),retryAt:status==='pending'?Date.now()+60000*attempts:0}});
   if(explicit)notify(status==='pending'?'Preview delayed; Kano will retry':'Preview unavailable. Your source is saved.',null,status==='pending'?undefined:'error');
  }finally{clearTimeout(timer);sourceFetches.delete(n.id);if(store===workspace)scheduleSourceRetry()}
 }
 async function retryPendingSources(){if(!navigator.onLine)return;const workspace=store,queued=[],seen=new Set();for(const n of [activeNote(),...store.notes]){if(!M.active(n)||seen.has(n.id))continue;seen.add(n.id);const p=previewFor(n);if((p?.status==='pending'&&(p.retryAt||0)<=Date.now()||p?.status==='unavailable'&&(!p.checkedAt||Date.now()-p.checkedAt>7*86400000))&&!sourceFetches.has(n.id)&&C.previewPlan(n.museumSource?.url||'')){queued.push(n);if(queued.length===4)break}}for(const n of queued){if(workspace!==store||!navigator.onLine)return;await enrichSource(n)}if(workspace===store)scheduleSourceRetry()}
 // Capture a pasted URL only on a library surface, never in a writing field.
 document.addEventListener('paste',e=>{if(!booted||modal.open||mode==='edit'||fullReader||e.target.closest('input,textarea,[contenteditable=true]')||operationBusy||cloudApplying||storageBlocked||app.classList.contains('studio-page-open'))return;const value=e.clipboardData?.getData('text/plain')?.trim();if(!value||!/^https?:\/\/\S+$/i.test(value))return;try{C.parseSourceURL(value);e.preventDefault();sourceCapture('link',value)}catch{}});
 $('collection').addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')&&!modal.open){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
 $('collection').addEventListener('drop',e=>{if(!e.dataTransfer?.files.length||modal.open||operationBusy||cloudApplying||storageBlocked)return;e.preventDefault();const file=e.dataTransfer.files[0];if(e.dataTransfer.files.length!==1){notify('Drop one source at a time.');return}if(file.type==='application/pdf'||/\.pdf$/i.test(file.name))sourceCapture('pdf',file);else if(['image/png','image/jpeg','image/webp','image/gif'].includes(file.type))sourceCapture('image',file);else notify('Use Import for documents, or drop an image or PDF.',null,'error')});
 document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.closest('.source-thumbnail,.source-player,.source-cover')){const parent=e.target.parentElement;if(parent?.dataset.fallbackUrl&&e.target.src!==parent.dataset.fallbackUrl){e.target.src=parent.dataset.fallbackUrl;delete parent.dataset.fallbackUrl;return}e.target.remove();if(parent?.classList.contains('source-thumbnail')){parent.classList.add('preview-missing');parent.innerHTML=icon('Link2');hydrate(parent)}}},true);
 function sourceCardPreview(n){
  if(C.validateMuseumTable(n.museumTable)){const t=n.museumTable;return '<span class="table-card-preview"><span class="table-card-columns"><span>Name</span>'+t.fields.slice(0,2).map(f=>'<span>'+escape(f.label)+'</span>').join('')+'</span>'+t.rows.slice(0,3).map(r=>'<span class="table-card-row"><span>'+escape(r.title||'Untitled')+'</span>'+t.fields.slice(0,2).map(f=>'<span>'+escape(C.tableValueText(f,r.values[f.id],id=>M.title(M.byId(store,id)||{title:'Unavailable'})))+'</span>').join('')+'</span>').join('')+'</span>'}
  const s=safeSource(n);if(!s)return '';
  const thumb=s.type==='link'?C.sourcePreviewThumbnail(s,n.museumPreview):null,cover=s.type==='link'?C.images(n.document)[0]:null;
  if(cover)return '<span class="source-thumbnail user-cover" data-source-asset="'+escape(cover)+'">'+icon('ImagePlus')+'</span>';
  if(thumb){const fallback=C.sourceThumbnail({...s,preview:'ready'});return '<span class="source-thumbnail '+(s.url.includes('/shorts/')||s.url.includes('/reel/')||sourceProvider(n)==='tiktok'?'portrait':'')+'" data-source-preview-url="'+escape(thumb)+'"'+(fallback&&fallback!==thumb?' data-fallback-url="'+escape(fallback)+'"':'')+'>'+icon('Link2')+'</span>'}
  if(s.type==='image'){const assetId=C.images(n.document)[0];if(assetId){const a=n.document?.content?.find(x=>x.type==='kanoImage')?.attrs;return '<span class="source-thumbnail" data-source-asset="'+escape(assetId)+'"'+(a?.width&&a?.height?' style="--media-ratio:'+Number(a.width)+' / '+Number(a.height)+'"':'')+'>'+icon('ImagePlus')+'</span>'}}
  if(s.type==='pdf')return '<span class="source-file-card">'+icon('FileText')+'<span>PDF · '+Math.ceil(s.data.length*.75/1024)+' KiB</span></span>';
  if(s.type==='link')return '<span class="source-file-card">'+icon('Link2')+'<span>'+escape(C.parseSourceURL(s.url).host)+'</span></span>';
  return '';
 }
 function loadSourceThumbnails(list){thumbnailCache.observe(list)}
 function sourceDetail(n){
  const s=safeSource(n);if(!s)return '';
  if(s.type==='image')return '<div class="source-reflection-label">'+icon('ImagePlus')+' Image & reflection <span>'+escape(s.filename)+'</span></div>';
  if(s.type==='pdf')return '<section class="source-detail"><div class="source-file-info">'+icon('FileText')+'<div><strong>'+escape(s.filename)+'</strong><small>PDF · '+Math.ceil((s.data.length*3/4-(s.data.endsWith('==')?2:s.data.endsWith('=')?1:0))/1024)+' KiB · Available offline</small></div></div><button type="button" class="secondary" data-action="source-pdf">'+icon('Download')+' Download PDF</button><p class="modal-copy">Open the downloaded file using your device’s PDF viewer. Only open files you trust.</p></section><div class="source-reflection-label">'+icon('PencilLine')+' Reflection</div>';
  const p=C.parseSourceURL(s.url),meta=previewFor(n),thumb=C.sourcePreviewThumbnail(s,n.museumPreview),editable=M.active(n),moments=(s.moments||[]).slice().sort((a,b)=>a.seconds-b.seconds),player=C.embedSource(s.url),timestamps=!!p.videoId||p.provider==='vimeo'&&!!player,plan=C.previewPlan(s.url);
  const author=meta?.author||s.author||'',status=meta?.status==='ready'?'Preview ready':meta?.status==='pending'?'Preview queued':meta?.status==='unavailable'?'Preview unavailable':'Preview off';
  const related=splitPreference?store.notes.filter(x=>M.active(x)&&x.id!==n.id&&!n.museumConnections?.some(c=>c.targetId===x.id)&&x.tags.some(t=>n.tags.some(v=>M.tagKey(v)===M.tagKey(t)))).slice(0,3):[];
  return '<section class="source-detail"><div class="source-file-info">'+icon('Link2')+'<div><strong>'+escape(C.providerLabel(p.provider))+(author?' · '+escape(author):'')+'</strong><small>'+escape(p.host)+'</small></div><span class="source-status status-'+escape(meta?.status||'disabled')+'">'+escape(status)+'</span></div>'+
   (player?'<div id="source-player" class="source-player">'+(thumb?'<img src="'+escape(thumb)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">':'')+'<button type="button" class="primary source-play" data-action="source-play" data-value="0">'+icon('Play')+' Watch video</button><span>Loads '+escape(C.providerLabel(p.provider))+' when you choose to watch</span></div>':thumb?'<div class="source-cover"><img src="'+escape(thumb)+'" alt="" referrerpolicy="no-referrer" loading="lazy"></div>':'')+
   (meta?.description?'<details class="source-description"><summary>About this source</summary><p>'+escape(meta.description)+'</p></details>':'')+
   '<div class="source-action-row"><a class="secondary source-external" href="'+escape(p.url)+'" target="_blank" rel="noopener noreferrer">'+icon('ArrowUpRight')+' Open original</a>'+(splitPreference?'<button type="button" class="secondary" data-action="connections" aria-label="Explore item connections">'+icon('Link2')+' Connections</button>':'')+(editable&&!splitPreference?'<button type="button" class="secondary" data-action="source-settings">'+icon('Settings2')+' Edit preview</button>':'')+(plan&&editable?'<button class="secondary" type="button" data-action="source-enrich">'+icon('RefreshCw')+' '+(meta?.status==='ready'?'Refresh preview':'Fetch preview')+'</button>':'')+(plan&&editable&&meta?.status!=='disabled'?'<button type="button" class="secondary" data-action="source-hide-preview">Hide preview</button>':'')+'</div><p class="source-url">'+escape(p.url)+'</p>'+
   (timestamps?'<div class="source-moments"><div class="source-moments-heading"><strong>Moments</strong>'+(editable?'<button type="button" class="secondary" data-action="moment-add">'+icon('Plus')+' Add timestamp</button>':'')+'</div>'+(!moments.length?'<p class="modal-copy">Save a thought at a specific time in the video.</p>':moments.map(m=>'<div class="source-moment"><button class="moment-time" type="button" data-action="source-play" data-value="'+m.seconds+'">'+escape(C.timestampLabel(m.seconds))+'</button><span>'+escape(m.text)+'</span>'+(editable?iconButton('X','Remove timestamp','moment-remove','data-id="'+escape(m.id)+'"'):'')+'</div>').join(''))+'</div>':'')+
   (splitPreference?'<div class="source-context"><div class="source-moments-heading"><strong>Explore this idea</strong><button class="secondary" data-action="studio-item">'+icon('Network')+' Idea studio</button></div>'+related.map(x=>'<button class="source-related" data-action="connection-open" data-id="'+escape(x.id)+'">'+icon(typeIcon(x))+'<span>'+escape(M.title(x))+'<small>Shared tag</small></span>'+icon('ChevronRight')+'</button>').join('')+'</div>':'')+'</section><div class="source-reflection-label">'+icon('PencilLine')+' Reflection '+(!splitPreference&&editable?'<button class="reflection-prompts" data-action="reflection-prompts">Ideas to explore</button>':'')+'</div>';
 }

 function sourceSettings(){
  const n=activeNote(),s=safeSource(n),meta=previewFor(n);if(s?.type!=='link'||!M.active(n))return;
  const plan=C.previewPlan(s.url);
  openModal(modalHead('Edit link preview')+'<div class="modal-body"><div class="field"><label for="source-custom-title">Display title</label><input id="source-custom-title" maxlength="200" value="'+escape(n.title)+'"></div><label class="confirm-check"><input id="source-use-auto" type="checkbox" '+(meta?.titlePolicy==='auto'&&plan?'checked':'')+(!plan?' disabled':'')+'> Use the public source title when available</label><label class="confirm-check"><input id="source-show-preview" type="checkbox" '+(meta?.status!=='disabled'?'checked':'')+'> Show public preview when available</label><p class="modal-copy">'+(plan?'Kano keeps the last usable preview if a refresh fails.':'This website has no supported automatic preview. Set a title yourself.')+' For a custom cover, insert an image into the reflection. Its first image becomes the Library cover.</p><div class="modal-actions"><button class="secondary" data-action="close-modal">Cancel</button><button class="primary" data-action="source-settings-save">Save changes</button></div></div>','Edit link preview')
 }
 function saveSourceSettings(){
  const n=activeNote(),s=safeSource(n),prior=previewFor(n);if(s?.type!=='link'||!M.active(n)||!prior)return;
  const automatic=$('source-use-auto').checked,enabled=$('source-show-preview').checked,title=$('source-custom-title').value.trim()||C.suggestedSourceTitle(s.url),plan=C.previewPlan(s.url);
  const next=enabled?{...(prior.status==='disabled'?{version:1,url:s.url}:prior),status:plan?'pending':'unavailable',titlePolicy:automatic?'auto':'manual',attempts:0,retryAt:0}:{version:1,url:s.url,status:'disabled',titlePolicy:automatic?'auto':'manual'};
  const {author,...rest}=s;closeModal();previewChanged(n,{title:automatic&&prior.title?prior.title:title,museumPreview:next,museumSource:{...rest,preview:enabled&&C.parseSourceURL(s.url).videoId?'pending':'manual'}});notify('Preview settings saved');if(enabled&&plan)void enrichSource(n)
 }
 function reflectionPrompts(){
  const n=activeNote();if(!n)return;const k=safeSource(n)?.type||M.itemType(n);
  openModal(modalHead('Ideas to explore')+'<div class="modal-body"><p class="modal-copy">Use these questions to develop your own reflection. They are not AI-generated.</p><div class="reflection-questions">'+C.studioPrompts(k).map(q=>'<p>'+escape(q)+'</p>').join('')+'</div><div class="modal-actions"><button class="secondary" data-action="close-modal">Close</button><button class="primary" data-action="reflection-write">Write reflection</button></div></div>','Ideas to explore')
 }
 function playSource(n,seconds){
  const s=safeSource(n),player=$('source-player'),url=s?.type==='link'?C.embedSource(s.url,Number(seconds)||0):null;if(!player||!url)return;
  if(!navigator.onLine){notify('Video playback needs an internet connection.',null,'error');return}
  const iframe=document.createElement('iframe');iframe.src=url;iframe.title=C.providerLabel(C.parseSourceURL(s.url).provider)+' video player';iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allow='accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen';iframe.allowFullscreen=true;player.replaceChildren(iframe);
 }
 function momentModal(){
  const n=activeNote(),s=safeSource(n);if(s?.type!=='link'||!M.active(n)||s.moments.length>=C.MAX_MOMENTS){notify('Timestamp limit reached.',null,'error');return}
  openModal(modalHead('Save a moment')+'<form id="moment-form" class="modal-body quick-card-form"><div class="field"><label for="moment-time">Video time</label><input id="moment-time" inputmode="text" maxlength="12" placeholder="2:35" required></div><div class="field"><label for="moment-text">What stood out?</label><textarea id="moment-text" maxlength="1000" rows="3" required></textarea></div><p class="danger-text" id="moment-error" role="alert" hidden></p><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button type="submit" class="primary">Save moment</button></div></form>','Save a moment')
 }
 function refreshSourceMoments(n){
  const section=$('source-player')?.closest('.source-detail'),old=section?.querySelector('.source-moments');
  if(old){const temp=document.createElement('div');temp.innerHTML=sourceDetail(n);const next=temp.querySelector('.source-moments');if(next){old.replaceWith(next);hydrate(next);return}}
  renderDocument(true);
 }
 function commitMoment(){
  const n=activeNote(),s=safeSource(n);if(s?.type!=='link'||!M.active(n)||s.moments.length>=C.MAX_MOMENTS)return;
  try{const seconds=C.parseTimestamp($('moment-time').value),text=$('moment-text').value.trim();if(!text)throw Error('Write a reflection first.');const museumSource={...s,moments:[...s.moments,{id:M.uid(),seconds,text}]};M.update(n,{museumSource});closeModal();save();renderList();refreshSourceMoments(n);notify('Moment saved')}
  catch(e){$('moment-error').textContent=e.message;$('moment-error').hidden=false}
 }
 function downloadSourcePDF(n){const s=safeSource(n);if(s?.type==='pdf')downloadTransfer(C.pdfBlob(s.data),s.filename.toLowerCase().endsWith('.pdf')?s.filename:s.filename+'.pdf')}

 function renderList(){
  if(listView!==view){listView=view;listLimit=LIST_BATCH}
  const oldFocus=document.activeElement,focusKey=oldFocus?.closest('#collection [data-action]')?.dataset;
  const all=visibleNotes(),grouped=splitPreference&&(view.startsWith('space:')||view==='all'),ordered=grouped?[...all.filter(n=>n.favorite),...all.filter(n=>!n.favorite)]:all;
  const notes=ordered.slice(0,listLimit),current=all.find(n=>n.id===selected);if(splitPreference&&current&&!notes.some(n=>n.id===selected))notes.push(current);
  const list=$('note-list'), cards=store.settings.layout==='grid';list.classList.toggle('grid-mode',cards);list.classList.toggle('compact',!cards&&innerWidth<950&&innerWidth>760);
  $('collection-title').textContent=viewName();$('collection').setAttribute('aria-label',viewName()+' collection');$('collection-kicker').textContent=view.startsWith('space:')?'Space':view==='today'?'One note for each day':writingView(view)?'Your writing':'Idea museum';const classic=splitPreference||writingView(view),createAction=classic?'new':'create-menu';for(const btn of document.querySelectorAll('.capture,.collection-add,.mobile-capture')){btn.dataset.action=createAction;btn.setAttribute('aria-label',classic?'New note':'Create item');}document.querySelector('.capture span').textContent=classic?'New note':'Create';const shortcuts=$('writing-shortcuts');shortcuts.hidden=true;shortcuts.innerHTML='<button class="secondary" data-action="view" data-value="'+(view==='today'?'knotes':'today')+'">'+icon(view==='today'?'FileText':'CalendarDays')+(view==='today'?'All documents':'Today’s note')+'</button>';
  renderSpaceCuration();
  const facets=$('library-facets');facets.hidden=false;if(writingView(view))typeFilter='all';facets.innerHTML=writingView(view)?[...new Map(M.filtered(store,collectionView(view)).flatMap(n=>n.tags.map(t=>[M.tagKey(t),M.tagInfo(store,t)]))).values()].map(t=>'<button class="type-facet color-chip" style="--tag-color:'+escape(t.color)+'" data-action="tag-facet" data-value="'+escape(t.key)+'" aria-pressed="'+tagFilters.has(t.key)+'"><span class="tag-mark"></span>'+escape(t.name)+'</button>').join(''):ITEM_TYPES.map(([key,label,ico])=>'<button class="type-facet" data-action="type-filter" data-value="'+key+'" aria-pressed="'+(typeFilter===key)+'">'+(ico?icon(ico):'')+label+'</button>').join('');facets.hidden=!facets.innerHTML;hydrate(facets);document.querySelector('.quick-capture').hidden=!splitPreference||writingView(view)||['trash','archive'].includes(view);document.querySelector('.source-capture').hidden=!splitPreference||writingView(view)||['trash','archive'].includes(view);document.querySelector('.table-capture').hidden=!splitPreference||writingView(view)||['trash','archive'].includes(view);document.querySelector('.gallery-toggle').hidden=!splitPreference||writingView(view);document.querySelector('.museum-search').hidden=splitPreference||writingView(view);$('local-search-btn').hidden=splitPreference||!writingView(view);$('knote-favorites').hidden=splitPreference||!writingView(view);$('knote-favorites').setAttribute('aria-pressed',String(view==='knotes-favorites'));$('collection').classList.toggle('knotes-collection',writingView(view));
  $('note-count').textContent=all.length+(all.length===1?' item':' items');$('space-options').hidden=!view.startsWith('space:');$('filter-btn').setAttribute('aria-pressed',String(tagFilters.size>0||providerFilter!=='all'||dateFilter!=='all'));$('select-btn').setAttribute('aria-pressed',String(selecting));$('select-btn').disabled=!all.length&&!selecting;const chips=$('filter-chips');chips.hidden=!tagFilters.size&&providerFilter==='all'&&dateFilter==='all';chips.innerHTML=(providerFilter!=='all'?'<button class="chip" data-action="source-filter-reset" data-value="provider">'+escape(C.providerLabel(providerFilter))+' '+icon('X')+'</button>':'')+(dateFilter!=='all'?'<button class="chip" data-action="source-filter-reset" data-value="date">Last '+escape(dateFilter==='revisit'?'edited 14+ days ago':dateFilter+' day'+(dateFilter==='1'?'':'s'))+' '+icon('X')+'</button>':'')+[...tagFilters].map(k=>{const t=store.tagLibrary.find(t=>t.key===k);return '<button class="chip color-chip" style="--tag-color:'+escape(t?.color||'#808080')+'" data-action="filter-remove" data-value="'+escape(k)+'">'+escape(t?.name||k)+' '+icon('X')+'</button>'}).join('');hydrate(chips);bulkBar(all);list.classList.toggle('selecting',selecting);$('layout-btn').setAttribute('aria-label',cards?'Switch to list view':'Switch to grid view');$('layout-btn').innerHTML=icon(cards?'LayoutList':'LayoutGrid');
  const classicCard=n=>{const s=M.spaceById(store,view.startsWith('space:')?view.slice(6):n.space),pressed=selecting?multiIds.has(n.id):(!libraryExpanded&&!fullReader&&n.id===selected);return '<article class="museum-item kind-'+M.itemType(n)+'"><button class="note-card '+(M.itemType(n)==='card'?'quick-note ':safeSource(n)?'source-card ':'')+(pressed?'selected':'')+'" data-action="open" data-id="'+escape(n.id)+'" aria-label="'+escape(M.title(n))+'" aria-pressed="'+pressed+'">'+(selecting?'<span class="selection-check">'+icon(pressed?'CheckCircle2':'Square')+'</span>':'')+(!writingView(view)&&(!splitPreference||M.itemType(n)!=='document')?'<span class="item-kind">'+icon(typeIcon(n))+' '+escape(sourceLabel(n))+'</span>':'')+sourceCardPreview(n)+(M.itemType(n)==='card'&&!n.title.trim()?'':'<strong class="note-title">'+escape(M.title(n))+'</strong>')+'<span class="preview">'+escape(M.itemType(n)==='card'?(simpleCard(n)?cardText(n):n.plain??n.body).slice(0,480)||'Start writing…':M.excerpt(n))+'</span>'+(!splitPreference&&n.tags.length?'<span class="card-tags">'+n.tags.slice(0,2).map(t=>'<span class="card-tag" style="--tag-color:'+escape(M.tagInfo(store,t).color)+'">'+escape(t)+'</span>').join('')+(n.tags.length>2?'<span class="card-tag-more">+'+(n.tags.length-2)+'</span>':'')+'</span>':'')+'<span class="note-meta"><span class="space-dot" style="color:'+escape(s.color)+'"></span><span class="meta-space">'+escape(M.memberships(store,n).length?s.name:(M.collection(n)==='knotes'?'K-notes':'Library'))+'</span>'+(M.memberships(store,n).length>1?'<span class="membership-count">+'+(M.memberships(store,n).length-1)+'</span>':'')+(n.favorite&&(writingView(view)||splitPreference)?icon('Star'):'')+'<span class="note-date">'+escape(M.formatDate(n.updated))+'</span></span></button>'+(!selecting&&splitPreference&&false?'<button class="icon-btn card-menu" data-action="item-menu" data-id="'+escape(n.id)+'" aria-label="'+escape('Actions for '+M.title(n))+'" aria-controls="popover">'+icon('Ellipsis')+'</button>':'')+'</article>'};
  const card=n=>{if(splitPreference)return classicCard(n);if(n.museumCanvasDecor)return '<article class="museum-item kind-session kind-canvas-decor"><button class="note-card session-card" data-action="open" data-id="'+escape(n.id)+'"><span class="session-emoji">'+icon(decorIcon[n.museumCanvasDecor.kind])+'</span><strong>'+escape(M.title(n))+'</strong><small>'+decorTitle[n.museumCanvasDecor.kind]+' · Kanvas</small></button><button class="card-menu icon-btn" data-action="item-menu" data-id="'+escape(n.id)+'" aria-label="Item actions">'+icon('Ellipsis')+'</button></article>';if(n.museumSession)return '<article class="museum-item kind-session"><button class="note-card session-card" data-action="open" data-id="'+escape(n.id)+'"><span class="session-emoji">'+escape(n.museumSession.emoji)+'</span><strong>'+escape(M.title(n))+'</strong><small>'+n.museumSession.items.length+' placements · Saved session</small></button></article>';const kind=M.itemType(n),source=safeSource(n),provider=sourceProvider(n),pressed=selecting?multiIds.has(n.id):(!libraryExpanded&&!fullReader&&n.id===selected),memberships=M.memberships(store,n),space=M.spaceById(store,view.startsWith('space:')?view.slice(6):n.space),writing=M.collection(n)==='knotes',meta=source?.type==='link'?previewFor(n):null;
   if(kind==='image')return '<article class="museum-item kind-image media-only"><button class="note-card media-preview" data-action="open" data-id="'+escape(n.id)+'" aria-label="'+escape(M.title(n))+'" aria-pressed="'+pressed+'">'+sourceCardPreview(n)+(selecting?'<span class="selection-check">'+icon(pressed?'CheckCircle2':'Square')+'</span>':'<span class="media-open">'+icon('BookOpen')+'</span>')+'</button></article>';
   const title=M.title(n),raw=String(n.plain??n.body??'').trim(),snippet=kind==='card'?(simpleCard(n)?cardText(n):raw).slice(0,440):source?.type==='link'?(raw||meta?.description||'').slice(0,230):kind==='table'?'':raw.slice(0,320);
   const showType=!writingView(view)||!writing,heading=kind==='card'&&!n.title.trim()?'':'<strong class="note-title">'+escape(title)+'</strong>',thumb=sourceCardPreview(n);
   const label=writing?'K-note':sourceLabel(n),className='kind-'+kind+(writing?' kind-knote':'')+(provider?' provider-'+provider:'');
   const footer='<span class="note-meta">'+(memberships.length&&view==='all'?'<span class="space-dot" style="color:'+escape(space.color)+'"></span><span class="meta-space">'+escape(space.name)+'</span>':'')+(memberships.length>1&&view==='all'?'<span class="membership-count">+'+(memberships.length-1)+'</span>':'')+(n.favorite&&writing?icon('Star'):'')+(provider?'<span class="source-domain">'+escape(C.parseSourceURL(source.url).host.replace(/^www\./,''))+'</span>':'')+'<span class="note-date">'+escape(M.formatDate(n.updated))+'</span></span>';
   return '<article class="museum-item '+className+'"'+(n.museumColor?' style="--item-color:'+escape(n.museumColor)+';--item-ink:'+(parseInt(n.museumColor.slice(1,3),16)+parseInt(n.museumColor.slice(3,5),16)+parseInt(n.museumColor.slice(5,7),16)>390?'#29251b':'#fff')+'"':'')+'><button class="note-card '+(kind==='card'?'quick-note ':source?'source-card ':'')+(pressed?'selected':'')+'" data-action="open" data-id="'+escape(n.id)+'" aria-label="'+escape(title)+'" aria-pressed="'+pressed+'">'+(selecting?'<span class="selection-check">'+icon(pressed?'CheckCircle2':'Square')+'</span>':'')+(showType?'<span class="item-kind">'+icon(typeIcon(n))+' '+escape(label)+'</span>':'')+thumb+heading+(snippet?'<span class="preview">'+escape(snippet)+'</span>':'')+(n.tags.length?'<span class="card-tags">'+n.tags.slice(0,3).map(t=>'<span class="card-tag" style="--tag-color:'+escape(M.tagInfo(store,t).color)+'">'+escape(t)+'</span>').join('')+(n.tags.length>3?'<span class="card-tag-more">+'+(n.tags.length-3)+'</span>':'')+'</span>':'')+footer+'</button>'+(source?.type==='link'&&!selecting?'<button class="direct-link" data-action="direct-link" data-id="'+escape(n.id)+'" title="Open original link" aria-label="Open original link">'+icon('ArrowUpRight')+'</button>':'')+'</article>'
  };
  if(!notes.length){list.innerHTML=(scopeSearch||tagFilters.size||typeFilter!=='all'||providerFilter!=='all'||dateFilter!=='all')?'<div class="empty-list filtered-empty"><strong>No matching items</strong><button class="secondary" data-action="filter-clear">Clear filters</button></div>':'<div class="collection-empty">'+(splitPreference?quoteState:currentSpace()?spaceEmptyGuide():view==='all'?'<div class="space-empty-guide"><h2>Collect what inspires you</h2><p>Keep references, thoughts and plans in one place.</p><div class="space-guide-actions"><button class="secondary" data-action="source-new" data-value="link">'+icon('Link2')+' Keep a link</button><button class="secondary" data-action="new-card">'+icon('StickyNote')+' Jot a thought</button><button class="secondary" data-action="create-menu">'+icon('Plus')+' More ways to create</button></div></div>':view==='klibrary'?'<div class="space-empty-guide"><h2>Your Kanvas collection</h2><p>Items and saved sessions created on Kanvas live here. Copy anything worth keeping to your Library.</p><button class="secondary" data-action="view" data-value="kanvas">Open Kanvas</button></div>':'')+emptyState()+'</div>'}

  else if(grouped){const pinned=notes.filter(n=>n.favorite),rest=notes.filter(n=>!n.favorite);list.innerHTML=(pinned.length?'<div class="list-label">'+icon('Star')+' Favorites</div>'+pinned.map(card).join(''):'')+(rest.length?'<div class="list-label">'+(pinned.length?'Recent':'Items')+'</div>'+rest.map(card).join(''):'')}
  else list.innerHTML=notes.map(card).join('');
  if(!splitPreference&&currentSpace()&&!scopeSearch&&!tagFilters.size&&typeFilter==='all'){const folders=[...$('space-curation').querySelectorAll('.space-child')];if(folders.length){if(!notes.length)list.innerHTML='';$('space-curation').querySelector('.space-children')?.remove();for(const folder of folders.reverse()){const article=document.createElement('article');article.className='museum-item kind-folder';article.append(folder);list.prepend(article)}if(!$('space-curation').textContent.trim())$('space-curation').hidden=true;}}
  if(ordered.length>listLimit)list.insertAdjacentHTML('beforeend','<button class="secondary show-more-notes" data-action="show-more-notes">Show more notes <span>('+Math.min(listLimit,ordered.length)+' of '+ordered.length+')</span></button>');
  loadSourceThumbnails(list);hydrate(list);galleryLayout.observe(cards&&!splitPreference);hydrate($('collection-header')||$('collection'));
  if(focusKey&&!oldFocus.isConnected){const replacement=[...$('collection').querySelectorAll('[data-action]')].find(b=>b.dataset.action===focusKey.action&&b.dataset.id===focusKey.id&&b.dataset.value===focusKey.value);if(replacement&&!replacement.disabled)replacement.focus({preventScroll:true})}
 }
 function tagChip(t){const info=M.tagInfo(store,t);return '<button class="chip color-chip" style="--tag-color:'+escape(info.color)+'" data-action="tag-search" data-value="'+escape(t)+'"><span class="tag-mark"></span>'+escape(t)+'</button>'}
 function renderToolbar(n){
  $('breadcrumb').innerHTML=n?'<button data-action="jump-space" data-id="'+escape(n.space)+'" title="Open item location" aria-label="Open item location">'+escape(n.space==='inbox'?(M.collection(n)==='kanvas'?'K-Library':M.collection(n)==='knotes'?'K-notes':'Library'):M.spaceLabel(store,n.space))+'</button>'+icon('ChevronRight')+'<strong>'+ escape(M.collection(n)==='knotes'?'Note':typeLabel(n))+'</strong>':'<span>'+escape(viewName())+'</span>';
  const fab=$('mode-fab'),dock=$('format-dock'),connectionDock=$('connection-dock');connectionDock.hidden=splitPreference||!n||mode==='edit'||focusMode;if(n&&!connectionDock.hidden){const d=C.noteDirectory(store.notes,n.id),c=curatedRelations(n),ids=new Set([...d.incoming.map(x=>x.id),...d.outgoing.map(x=>x.id||x.note?.id).filter(Boolean),...c.incoming.map(x=>x.note?.id).filter(Boolean),...c.outgoing.map(x=>x.targetId)]);connectionDock.innerHTML=icon('Link2')+'<span>'+ids.size+'</span>';connectionDock.setAttribute('aria-label','Explore item connections');connectionDock.title=ids.size+' connected items';hydrate(connectionDock)};fab.hidden=!n||n.archived||n.trashed||!!n.museumTable;dock.hidden=!n||!!n.museumTable||mode!=='edit'||n.archived||n.trashed;
  app.classList.toggle('is-editing',!!n&&mode==='edit'&&!n.archived&&!n.trashed);
  if(!fab.hidden){const edit=mode==='edit';fab.innerHTML=icon(edit?'BookOpen':'PencilLine');fab.setAttribute('aria-label',edit?'Return to reading':'Edit note');fab.setAttribute('title',edit?'Return to reading':'Edit note');fab.setAttribute('aria-pressed',String(edit));hydrate(fab)}
  if(!dock.hidden){dock.innerHTML='<div class="editor-bar" role="toolbar" aria-label="Text formatting">'+iconButton('Undo2','Undo edit (Ctrl or ⌘ Z)','edit-undo')+iconButton('Redo2','Redo edit (Ctrl or ⌘ Shift Z)','edit-redo')+'<span class="sep" aria-hidden="true"></span>'+iconButton('ImagePlus','Insert image or GIF','attachment')+iconButton('Link2','Link a note','note-link')+'<span class="sep" aria-hidden="true"></span>'+formats.map(([ico,label,action])=>iconButton(ico,label,'format','data-value="'+action+'" aria-pressed="false"')).join('')+'</div>';hydrate(dock);refreshHistoryControls()}
  if(!n){$('toolbar-actions').innerHTML=iconButton('Settings2','Appearance and settings','settings');hydrate($('toolbar-actions'));hydrate($('breadcrumb'));return}
  const readOnly=n.archived||n.trashed;
  $('toolbar-actions').innerHTML=(readOnly?'<button class="secondary" data-action="restore">Restore</button>'+(n.trashed?iconButton('Trash2','Delete permanently','delete-one'):''):(M.collection(n)==='knotes'||splitPreference?iconButton('Star',n.favorite?'Remove from favorites':'Add to favorites','favorite','aria-pressed="'+n.favorite+'"'):''))+(!n.museumTable?iconButton('Share2','Share note','share'):'')+iconButton('Info',inspectorOpen?'Close note details':'Open note details','inspector','aria-pressed="'+inspectorOpen+'"')+iconButton('ScanLine',focusMode?'Exit focus mode':'Focus mode','focus','aria-pressed="'+focusMode+'"')+iconButton('Ellipsis','Note actions','more','aria-expanded="false"');
  hydrate($('toolbar-actions'));hydrate($('breadcrumb'));
 }
 const formats=[['Pilcrow','Normal paragraph','paragraph'],['Heading2','Heading','heading'],['Bold','Bold','bold'],['Italic','Italic','italic'],['Underline','Underline','underline'],['Strikethrough','Strikethrough','strike'],['Quote','Quote','quote'],['List','Bulleted list','list'],['ListOrdered','Numbered list','ordered'],['ListChecks','Checklist','check'],['Code2','Code block','code']];
 function sessionFor(n){
   let session=sessions.get(n.id);
   if(session){sessions.delete(n.id);sessions.set(n.id,session);return session}
   migrate(n)
   session=new C.EditorSession(n.document,{
     onChange:data=>{if(selected!==n.id)return;editTargets.set(n.id,'body');updateActive(data);updateFormatState()},
     onState:()=>{if(selected===n.id){updateFormatState();refreshHistoryControls()}},
     onFocus:()=>{editTargets.set(n.id,'body');refreshHistoryControls()},
     getAsset:id=>repo.getAsset(id),onFiles:files=>insertFiles(files,n.id),
     canCheck:()=>!n.archived&&!n.trashed,
     onMessage:notify,resolveNote:resolvePrivateNote
   });
   sessions.set(n.id,session);
   while(sessions.size>8){const key=sessions.keys().next().value;if(key===n.id)break;sessions.get(key)?.destroy();sessions.delete(key)}
   return session
 }
 function renderDocument(preserve=false){
  const n=activeNote();if(n&&(n.archived||n.trashed))mode='read';
  if(!n){renderToolbar(null);doc.className='empty-document';doc.innerHTML=(tagFilters.size||typeFilter!=='all'||providerFilter!=='all'||dateFilter!=='all')?'<div class="empty-state"><h2>No matching items</h2><button class="secondary" data-action="filter-clear">Clear filters</button></div>':emptyState();$('reading-stats').textContent='';hydrate(doc);renderInspector();return}

  if(n.museumTable){mode='read';const space=M.spaceById(store,n.space);doc.className='document table-document';doc.innerHTML='<div class="document-heading">'+(linkTrail.length?'<button class="link-return" data-action="connection-back">'+icon('ChevronLeft')+' Back to previous item</button>':'')+'<div class="doc-kicker"><span class="space-dot"></span>Table · '+escape(space.name)+'</div><div class="table-title-line"><h1 class="doc-title">'+escape(M.title(n))+'</h1>'+(!n.archived&&!n.trashed?'<button class="icon-btn" data-t-action="rename" aria-label="Rename table" title="Rename table">'+icon('PencilLine')+'</button>':'')+'</div><div class="doc-meta">'+(splitPreference?'<button class="doc-connect" data-action="connections">'+icon('Network')+' Connections</button>':'')+n.tags.map(tagChip).join('')+(!n.archived&&!n.trashed?'<button class="icon-btn sm" data-action="tags" aria-label="Edit tags">'+icon('Plus')+'</button>':'')+'</div></div><div class="doc-divider"></div><section id="table-surface" aria-label="Planning table"></section>';tableUI.mount($('table-surface'),n);renderToolbar(n);renderStats();renderInspector();renderSave();hydrate(doc);return}
  const s=M.spaceById(store,n.space),editing=mode==='edit';
  const session=sessionFor(n);
  doc.className='document'+(M.itemType(n)==='card'?' quick-document':'');doc.innerHTML='<div class="document-heading">'+(linkTrail.length?'<button class="link-return" data-action="connection-back">'+icon('ChevronLeft')+'<span>Back to '+escape(M.title(M.byId(store,linkTrail.at(-1).id)||{title:'previous note'}))+'</span></button>':'')+'<div class="doc-kicker"><span class="space-dot"></span>'+escape(n.daily?'Daily note':M.collection(n)==='knotes'?'K-notes'+(n.space!=='inbox'?' · '+s.name:''):typeLabel(n)+(n.space!=='inbox'?' · '+s.name:''))+'</div>'+
    '<h1 id="note-title" class="doc-title'+(editing?' editable-title':'')+'" contenteditable="'+(editing?'true':'false')+'" role="'+(editing?'textbox':'heading')+'" aria-label="'+(editing?'Note title':escape(M.title(n)))+'" data-placeholder="Untitled note">'+escape(editing?n.title:M.itemType(n)==='card'&&!n.title.trim()?'Quick card':M.title(n))+'</h1>'+
   '<div class="doc-meta"><span id="updated-date">Edited '+escape(M.formatDate(n.updated,'full'))+'</span><span class="meta-sep"></span>'+n.tags.map(tagChip).join('')+(splitPreference&&!editing&&n.museumSource?.type!=='link'?'<button class="doc-connect" data-action="connections" aria-label="Explore item connections">'+icon('Network')+'<span>Connections</span>'+(n.museumConnections?.length?' <span>'+n.museumConnections.length+'</span>':'')+'</button>':'')+(!n.trashed&&!n.archived?'<button class="icon-btn sm" data-action="tags" aria-label="Edit tags" title="Edit tags">'+icon('Plus')+'</button>':'')+'</div></div><div class="doc-divider"></div>';
  if(safeSource(n)?.type==='link'&&!splitPreference){doc.classList.add('source-workbench-document');const workbench=document.createElement('div');workbench.className='source-workbench';workbench.innerHTML=sourceDetail(n);const panel=workbench.querySelector('.source-detail'),compact=document.createElement('div');compact.className='source-compact-actions';compact.innerHTML='<button type="button" class="secondary" data-action="reflection-jump">'+icon('PencilLine')+' Reflection</button><a class="secondary" href="'+escape(safeSource(n).url)+'" target="_blank" rel="noopener noreferrer">'+icon('ArrowUpRight')+' Original</a>';const more=document.createElement('details');more.className='source-more';more.open=splitPreference&&innerWidth>760;more.dataset.wide=String(innerWidth>760);more.innerHTML='<summary>About the source</summary>';const actions=panel.querySelector('.source-action-row');panel.insertBefore(compact,actions);panel.insertBefore(more,actions);for(const el of [...panel.children])if(el===actions||el.matches('.source-url,.source-moments,.source-context,.source-description'))more.append(el);const reflection=document.createElement('section');reflection.className='reflection-pane';reflection.setAttribute('aria-label','Source reflection');reflection.append(workbench.querySelector('.source-reflection-label'),session.host);workbench.append(reflection);doc.append(workbench)}else{if(safeSource(n)){doc.insertAdjacentHTML('beforeend',sourceDetail(n))}doc.append(session.host)};if(M.itemType(n)==='card'&&!editing&&!n.trashed&&!n.archived){const tools=document.createElement('div');tools.className='quick-document-actions';tools.innerHTML='<button class="secondary" data-action="edit-card">'+icon('PencilLine')+' Quick edit</button><button class="secondary" data-action="convert-card">'+icon('FileText')+' Convert to document</button>';doc.append(tools)}session.setEditable(editing);renderToolbar(n);
  hydrate(doc);if(!preserve)$('document-scroll').scrollTop=0;renderStats();renderInspector();renderSave();updateFormatState();
 }
 function resizeFields(){}
 function updateFormatState(){
  const session=currentSession();if(mode!=='edit'||!session)return;
  const state=session.state();
  $('format-dock').querySelectorAll('[data-action=format]').forEach(btn=>btn.setAttribute('aria-pressed',String(!!state[btn.dataset.value])));
 }
 document.addEventListener('mousedown',e=>{if(e.target.closest('#format-dock button,#collab-format button'))e.preventDefault()});
 document.addEventListener('focusin',e=>{if(e.target.id==='quick-card-title'||e.target.id==='quick-card-body'){$('quick-card-body')?.setCustomValidity('')}else if(e.target.id==='note-title'&&mode==='edit'){editTargets.set(selected,'title');refreshHistoryControls()}});
 function renderStats(){const item=activeNote();if(item?.museumTable){const rows=item.museumTable.rows||[];$('reading-stats').innerHTML='<span>'+rows.length+' items</span><span>'+rows.filter(r=>r.done).length+' complete</span>';return}const n=activeNote(),words=n?M.words(n):0;$('reading-stats').innerHTML=n?'<span>'+words+' words</span><span title="Estimated reading time">'+Math.max(1,Math.ceil(words/220))+' min read</span>':''}
 function renderInspector(){const p=$('inspector'),n=activeNote();p.hidden=!inspectorOpen||focusMode;if(p.hidden)return;
   const headings=n?M.headingIds(n.body):[];
   p.innerHTML='<div class="inspector-title">Note details'+iconButton('ChevronRight','Close note details','inspector')+'</div>'+(!n?'<p>No note selected.</p>':'<div class="inspect-group"><h3>Information</h3><div class="inspect-row"><span>Created</span><span>'+escape(M.formatDate(n.created,'full'))+'</span></div><div class="inspect-row"><span>Space</span><span>'+escape(M.spaceLabel(store,n.space))+'</span></div><div class="inspect-row"><span>Words</span><span>'+M.words(n)+'</span></div></div><div class="inspect-group"><h3>Outline</h3>'+(headings.length?headings.map((h,i)=>'<button data-action="heading" data-id="'+'kano-heading-'+i+'">'+icon('AlignLeft')+escape(h.text)+'</button>').join(''):'<p>Headings will appear here.</p>')+'</div><div class="inspect-group"><h3>Tags</h3>'+(n.tags.length?n.tags.map(t=>'<button data-action="tag-search" data-value="'+escape(t)+'">'+icon('Hash')+escape(t)+'</button>').join(''):'<p>No tags added.</p>')+'</div>'+spaceDetails(n)+inspectorConnections(n));
   hydrate(p)
 }
 function renderAll(){renderNav();if(!canvasVisible()){kanvasUI.show(false);renderList();renderDocument()}refreshShell();if(canvasVisible())kanvasUI.show(true);syncSourceDisclosure();updateViewport();queueGuide()}
 function selectNote(id,edit=false,keepTrail=false,inPanel=false){studioUI.close();const n=M.byId(store,id);if(!n)return;keepBrowse();stopBrowseRestore();panelOpen=!!inPanel&&!splitPreference&&innerWidth>760;fullReader=!splitPreference&&!panelOpen;libraryExpanded=false;clearSelection();if(!keepTrail)linkTrail=[];if(!fullReader&&typeFilter!=='all'&&M.itemType(n)!==typeFilter)typeFilter='all';void flushSave();const h=histories.get(selected);if(h)h.kind=null;selected=id;store.lastId=id;mode=edit?'edit':'read';mobileEditor=true;drawer=false;save();renderAll();syncRoute();
  if(!edit&&!assetBusy&&M.active(n))void enrichSource(n);if(edit){if(n.title)currentSession()?.focus('end');else{const t=$('note-title');t?.focus({preventScroll:true});if(t)E.caret(t,true)}}}
 function switchView(v){if(!splitPreference){if(v==='inbox')v='all';if(v==='today')v='knotes';if(v==='favorites')v='knotes-favorites'}keepBrowse();panelOpen=false;studioUI.close();clearSelection();loadBrowse(v);linkTrail=[];void flushSave();view=v;canvasFocus=false;fullReader=false;libraryExpanded=v!=='kanvas'&&!splitPreference;if(v.startsWith('space:'))for(const ancestor of M.spacePath(store,v.slice(6)))collapsedSpaces.delete(ancestor.id);drawer=false;mobileEditor=v==='today';focusMode=false;inspectorOpen=false;mode='read';if(v==='today'){const n=M.daily(store);migrate(n);selected=n.id;store.lastId=n.id;save()}else if(!M.filtered(store,collectionView(v)).some(n=>n.id===selected)){selected=M.filtered(store,collectionView(v))[0]?.id||null}renderAll();restoreBrowseScroll();syncRoute()}
 function newNote(collectionOverride=null){const fromCanvas=view==='kanvas'||view==='klibrary';keepBrowse();clearSelection();if(splitPreference||writingView(view)){scopeSearch='';typeFilter='all';tagFilters.clear();resetSourceFilters();}if(view==='today'){const n=M.daily(store);migrate(n);save();selectNote(n.id,true);return}const space=view.startsWith('space:')?view.slice(6):'inbox';if(!fromCanvas&&!view.startsWith('space:')&&view!=='inbox'&&!writingView(view))view='all';if(view==='knotes-favorites')view='knotes';const n=M.create(store,space,{museumCollection:collectionOverride||(writingView(view)?'knotes':'library'),document:C.emptyDocument(),plain:''});placeCreated(n);focusMode=false;save();selectNote(n.id,true)}
 // A quick capture is the same canonical structured note, never a separate shared copy.
 const quickLimit=12000;let quickCardId=null;
 const simpleCard=n=>n.title.length<=200&&n.document?.content?.every(p=>p.type==='paragraph'&&!p.attrs&&!p.marks&&(p.content||[]).every(t=>t.type==='text'&&!t.attrs&&!t.marks))&&cardText(n).length<=quickLimit;
 const cardText=n=>(n.document?.content||[]).map(p=>(p.content||[]).map(t=>t.text||'').join('')).join('\n');
 function quickCardModal(n=null){
  if(n&&(!M.active(n)||M.itemType(n)!=='card'))return;
  if(n&&!simpleCard(n)){setMode('edit');notify('Full editor opened to preserve your formatting');return}
  quickCardId=n?.id??null;drawer=false;refreshShell();
  openModal(modalHead(n?'Edit card':'Quick card')+'<form id="quick-card-form" class="modal-body quick-card-form"><div class="field"><label for="quick-card-title">Title (optional)</label><input id="quick-card-title" maxlength="200" placeholder="A name for this thought" value="'+escape(n?.title||'')+'"></div><div class="field"><label for="quick-card-body">Your thought</label><textarea id="quick-card-body" maxlength="'+quickLimit+'" rows="6" placeholder="Capture it before it disappears…">'+escape(n?cardText(n):'')+'</textarea></div><div class="field"><label>Paper color</label>'+palette(n?.museumColor||'#f4dfa1','card-color')+'</div><div class="quick-card-location">'+icon('Folder')+' '+escape(M.spaceById(store,n?.space||(view.startsWith('space:')?view.slice(6):'inbox')).name)+'</div><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button type="submit" class="primary">'+(n?'Save changes':'Save card')+'</button></div></form>',n?'Edit card':'Quick card');
  if(n)$('quick-card-body').value=cardText(n);$('quick-card-body')?.focus({preventScroll:true})
 }
 async function commitQuickCard(){
  const title=$('quick-card-title').value.trim(),field=$('quick-card-body'),text=field.value.replace(/\r\n?/g,'\n');
  if(!title&&!text.trim()){field.setCustomValidity('Write a thought or title first.');field.reportValidity();return}
  if(title.length>200||text.length>quickLimit)return;
  const existing=quickCardId?M.byId(store,quickCardId):null;if(quickCardId&&(!existing||!M.active(existing)||!simpleCard(existing))){notify('This card changed. Reopen it before editing.',null,'error');return}
  const document={type:'doc',content:text.split('\n').map(line=>({type:'paragraph',...(line?{content:[{type:'text',text:line}]}:{})}))};
  C.validateDocument(document);const patch={title,document,body:C.markdown(document),plain:C.plainText(document),itemType:'card',museumColor:$('card-color').value||'#f4dfa1'};
  const space=view.startsWith('space:')?view.slice(6):'inbox';
  if(existing){M.update(existing,patch);sessions.get(existing.id)?.destroy();sessions.delete(existing.id);histories.delete(existing.id);editTargets.delete(existing.id)}
  const note=existing||M.create(store,space,patch);quickCardId=null;
  if(!existing){if(!placeCreated(note)&&!view.startsWith('space:')&&view!=='inbox')view='all';if(splitPreference){tagFilters.clear();resetSourceFilters();if(typeFilter!=='card')typeFilter='all'}}
  closeModal();save();if(splitPreference)selectNote(note.id);else renderAll();try{await saveQueue.flush();notify(existing?'Card updated':'Card saved locally')}catch{notify('Card not saved locally. Retry saving.',null,'error')}
 }
 function setMode(m){const n=activeNote();if(!n||n.trashed||n.archived||n.museumTable)return;const h=histories.get(n.id);if(h)h.kind=null;mode=m;if($('source-player')?.querySelector('iframe')&&safeSource(n)?.type==='link'){
   const edit=m==='edit',title=$('note-title');title.contentEditable=String(edit);title.classList.toggle('editable-title',edit);title.setAttribute('role',edit?'textbox':'heading');title.setAttribute('aria-label',edit?'Note title':M.title(n));title.textContent=edit?n.title:M.title(n);
   currentSession()?.setEditable(edit);renderToolbar(n);renderStats();renderInspector();renderSave();updateFormatState();updateViewport()
  }else renderDocument(true);if(m==='edit'){if(!n.title){const target=$('note-title');target?.focus({preventScroll:true});if(target)E.caret(target,true)}else currentSession()?.focus()}else{void flushSave();if(cloudPhase==='waiting')cloudSchedule(10)}}
 function refreshHistoryControls(){
  const session=currentSession(),h=histories.get(selected),title=editTargets.get(selected)==='title';
  const undoBtn=$('format-dock').querySelector('[data-action=edit-undo]'),redoBtn=$('format-dock').querySelector('[data-action=edit-redo]');
  if(undoBtn)undoBtn.disabled=title?!h?.past.length:!session?.canUndo();
  if(redoBtn)redoBtn.disabled=title?!h?.future.length:!session?.canRedo();
 }
 let listTimer=0;
 function updateActive(patch,historyKind=null){const n=activeNote();if(!n)return;if(typeof patch.title==='string'&&safeSource(n)?.type==='link'&&previewFor(n))patch.museumPreview={...previewFor(n),titlePolicy:'manual'};
  const before=n.title;M.update(n,patch);
  if(historyKind==='title-input'&&before!==n.title){const h=M.historyRecord(histories.get(n.id),before,n.title,'title-input');if(h)histories.set(n.id,h)}
  refreshHistoryControls();save();clearTimeout(listTimer);listTimer=setTimeout(()=>{renderList();renderStats();if(inspectorOpen)renderInspector()},180);const date=$('updated-date');if(date)date.textContent='Edited '+M.formatDate(n.updated,'full')
 }
 function stepHistory(direction){
  const n=activeNote();if(mode!=='edit'||!n)return;
  if(editTargets.get(selected)==='title'){
   const h=histories.get(n.id),next=M.historyStep(h,n.title,direction);if(next===null)return;
   M.update(n,{title:next});const t=$('note-title');if(t){t.textContent=next;t.focus();E.caret(t,true)}save();renderList();refreshHistoryControls()
  }else currentSession()?.[direction]();
 }
 function notify(message,recover=null,kind='success'){clearTimeout(toastTimer);undo=recover;toast.hidden=false;toast.innerHTML=icon(kind==='error'?'Info':kind==='pending'?'Clock':'Check')+'<span>'+escape(message)+'</span>'+(recover?'<button data-action="undo">Undo</button>':'')+'<button data-action="dismiss" aria-label="Dismiss message">'+icon('X')+'</button>';hydrate(toast);toastTimer=setTimeout(()=>{toast.hidden=true;undo=null},recover?10000:3500)}
 function itemActions(n){return [...(n.trashed||n.archived?[{icon:'RotateCcw',label:'Restore item',action:'restore'}]:[...(M.itemType(n)==='card'?[{icon:'FileText',label:'Convert to document',action:'convert-card'}]:[]),{icon:'Folder',label:'Move to space',action:'move'},{icon:'Plus',label:'Manage spaces',action:'memberships'},...(currentSpace()?[{icon:'X',label:'Remove from this space',action:'space-remove-item'}]:[]),{icon:'Tag',label:'Edit tags',action:'tags'},...(!n.museumTable?[{icon:'Share2',label:'Share item',action:'share'},{icon:'Clock',label:'Local versions',action:'versions'}]:[]),{icon:'Archive',label:'Archive note',action:'archive'}]),{icon:'Link2',label:'Connections',action:'connections'},...(splitPreference&&M.active(n)?[{icon:'Sparkle',label:'Explore in Idea studio',action:'studio-item'}]:[]),...(n.museumTable?[{icon:'ArrowDownToLine',label:'Export CSV',action:'table-csv'}]:[{icon:'ShieldCheck',label:'Collaborate',action:'collab-owner'}]),{icon:'ArrowDownToLine',label:'Export Markdown',action:'export'},{icon:'FileText',label:'Export Word (.docx)',action:'export-word'},{icon:'FileUp',label:'Export note + images (.zip)',action:'export-package'},...(n.trashed?['divider',{icon:'Trash2',label:'Delete permanently',action:'delete-one',danger:true}]:['divider',{icon:'Trash2',label:'Move to trash',action:'trash',danger:true}])]}
 function showItemMenu(button,id,point=null,secondary=false){const n=M.byId(store,id);if(!n)return;if(n.museumCanvasDecor){const items=n.trashed?[{icon:'ArchiveRestore',label:'Restore element',action:'restore'},{icon:'Trash2',label:'Delete permanently',action:'delete-one',danger:true}]:n.archived?[{icon:'ArchiveRestore',label:'Restore element',action:'restore'},{icon:'Trash2',label:'Move to trash',action:'trash',danger:true}]:[{icon:'GridNine',label:'Find on Kanvas',action:'open'},...(n.museumCanvasDecor.kind!=='legends'?[{icon:'PencilLine',label:'Format element',action:'item-edit'}]:[]),{icon:'Archive',label:'Archive element',action:'archive'},{icon:'Trash2',label:'Move to trash',action:'trash',danger:true}];menu(button,items.map(x=>({...x,action:'item-command',value:x.action,id})),point);return}if(n.museumSession){const items=n.trashed?[{icon:'ArchiveRestore',label:'Restore session',action:'restore'},{icon:'Trash2',label:'Delete permanently',action:'delete-one',danger:true}]:n.archived?[{icon:'ArchiveRestore',label:'Restore session',action:'restore'},{icon:'Trash2',label:'Move to trash',action:'trash',danger:true}]:[{icon:'GridNine',label:'Open session',action:'open'},{icon:'PencilLine',label:'Edit session',action:'item-edit'},{icon:'Archive',label:'Archive session',action:'archive'},{icon:'Trash2',label:'Move to trash',action:'trash',danger:true}];menu(button,items.map(x=>({...x,action:'item-command',value:x.action,id})),point);return}const actions=itemActions(n),primaryActions=actions.filter(it=>it!=='divider'&&['tags','memberships','space-remove-item','connections','archive','restore','trash','delete-one','convert-card'].includes(it.action));const quick=secondary?[{icon:'ChevronLeft',label:'Back to item actions',action:'item-menu-back'},...actions.filter(it=>it!=='divider'&&!primaryActions.includes(it))]:[{icon:'BookOpen',label:'Open '+(M.collection(n)==='knotes'?'note':typeLabel(n).toLowerCase()),action:'open'},...(innerWidth>760&&!splitPreference?[{icon:'PanelRightOpen',label:'Open in panel',action:'item-panel'}]:[]),...(M.active(n)&&!n.museumSession&&(M.collection(n)!=='library'||M.itemType(n)==='document'&&!n.daily)?[{icon:'FileText',label:M.collection(n)!=='library'?'Copy to Library':'Move to K-notes',action:'item-home'}]:[]),...(safeSource(n)?.type==='link'?[{icon:'ArrowUpRight',label:'Open original website',action:'item-original'}]:[]),...(M.active(n)&&!n.museumTable?[{icon:'PencilLine',label:n.museumSession?'Edit session':'Edit '+typeLabel(n).toLowerCase(),action:'item-edit'}]:[]),...(M.active(n)&&(M.collection(n)==='knotes'||splitPreference)?[{icon:'Star',label:n.favorite?'Remove from favorites':'Add to favorites',action:'favorite'}]:[]),{icon:'CheckSquare',label:'Select item',action:'item-select'},'divider',...primaryActions.filter(it=>!it.danger),{icon:'Ellipsis',label:'More actions',action:'item-menu-more'},...primaryActions.filter(it=>it.danger)];menu(button,quick.map(it=>it==='divider'?it:{...it,action:'item-command',value:it.action,id}),point)}
 function creationActions(){if(writingView(view))return [{icon:'FileText',label:'New note',action:'new'},{icon:'FileUp',label:'Import note',action:'import'}];return [{icon:'FileText',label:'New document',action:'new'},{icon:'StickyNote',label:'Quick card',action:'new-card'},'divider',{icon:'Link2',label:'Save a link',action:'source-new',value:'link'},{icon:'ImagePlus',label:'Upload image or GIF',action:'source-new',value:'image'},{icon:'FileText',label:'Upload PDF',action:'source-new',value:'pdf'},'divider',{icon:'Table',label:'New table',action:'table-create'},...(currentSpace()?[{icon:'LibraryBig',label:'Add from Library',action:'space-library'},{icon:'FileText',label:'Add from K-notes',action:'space-knotes'}]:[]),{icon:'FileUp',label:'Import document',action:'import'}]}
 function createMenu(b){if(canvasVisible()){canvasCreate();return}if(writingView(view)){newNote();return}menu(b,creationActions())}
 function blankMenu(point){const items=['trash','archive'].includes(view)?[{icon:'CheckSquare',label:'Select items',action:'select-mode'}]:[...creationActions(),...(currentSpace()?[{icon:'Folder',label:'Create subspace',action:'space-child'}]:!writingView(view)?[{icon:'Folder',label:'New space',action:'space'}]:[])];menu($('collection'),items,point)}
  function closePopover(){const anchor=popAnchor,focused=pop.contains(document.activeElement);pop.hidden=true;pop.classList.remove('menu-sheet');popAnchor?.setAttribute('aria-expanded','false');popAnchor=null;if(focused&&anchor?.isConnected&&!anchor.closest('[inert],[hidden]'))anchor.focus({preventScroll:true})}
 const menu=(button,items,point=null)=>{if(!point&&popAnchor===button&&!pop.hidden){closePopover();return}closePopover();popAnchor=button;button.setAttribute('aria-expanded','true');pop.setAttribute('role','group');pop.setAttribute('aria-label','Available actions');pop.innerHTML=items.map(it=>it==='divider'?'<div class="divider" role="separator"></div>':'<button data-action="'+it.action+'" '+(it.id?'data-id="'+escape(it.id)+'" ':'')+(it.value?'data-value="'+escape(it.value)+'"':'')+(it.danger?' data-danger="true"':'')+'>'+icon(it.icon)+escape(it.label)+(it.active?'<span class="menu-mark">'+icon('Check')+'</span>':'')+'</button>').join('');hydrate(pop);pop.hidden=false;pop.classList.toggle('menu-sheet',innerWidth<=760&&!splitPreference);const r=button.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight,vv=window.visualViewport,vw=vv?.width||innerWidth,vh=vv?.height||innerHeight,top=vv?.offsetTop||0,left=vv?.offsetLeft||0;pop.style.left=Math.max(left+8,Math.min(left+vw-w-8,(point?point.x:r.right-w)))+'px';pop.style.top=Math.max(top+8,Math.min(top+vh-h-8,(point?point.y:r.bottom+7)))+'px';pop.querySelector('button')?.focus()};
 let previousFocus=null;
 function openModal(html,label){
  const menuOpener=pop.hidden?null:popAnchor;closePopover();const existing=modal.open,same=existing&&modal.getAttribute('aria-label')===label,focused=document.activeElement,scroll=same?modal.scrollTop:0;
  const action=same&&focused?.closest('[data-action]')?.dataset.action,value=same&&focused?.closest('[data-action]')?.dataset.value,id=same&&focused?.id;
  if(!existing)previousFocus=menuOpener||focused;
  $('modal-content').innerHTML=html;modal.setAttribute('aria-label',label);hydrate(modal);if(!existing)modal.showModal();
  modal.scrollTop=scroll;
  const restore=same&&(id?document.getElementById(id):action?[...modal.querySelectorAll('[data-action]')].find(b=>b.dataset.action===action&&b.dataset.value===value):null);
  const target=restore&&!restore.disabled?restore:modal.querySelector('input,select,button:not(:disabled)');
  if(target){target.focus({preventScroll:true});modal.scrollTop=scroll}
 }
 function closeModal(){if(operationBusy||!mayCloseLive())return;if(modal.open){finishLive();modal.close()}}
 modal.addEventListener('cancel',e=>{if(operationBusy||!mayCloseLive())e.preventDefault();else finishLive()});
 modal.addEventListener('close',()=>{finishLive();if(modal.getAttribute('aria-label')==='Welcome to Kano'&&!store.settings.onboarding){store.settings.onboarding=true;save()}if(modal.getAttribute('aria-label')==='Edit tags')tagDraft=null;if(modal.getAttribute('aria-label')==='Link a note')linkDraft=null;if(modal.getAttribute('aria-label')==='Review import')importCandidate=null;if(previousFocus?.isConnected&&!previousFocus.closest('[inert],[hidden]'))previousFocus.focus({preventScroll:true});else if(!app.hidden)focusVisibleWorkspace();previousFocus=null;if(cloudPhase==='waiting')cloudSchedule(10)});
 modal.addEventListener('click',e=>{if(e.target===modal)closeModal()});
 function modalHead(title){return '<div class="modal-head"><h2>'+escape(title)+'</h2>'+iconButton('X','Close dialog','close-modal')+'</div>'}
 let searchLimit=60,searchMatches=[];
 let searchScope='global';function searchModal(initial='',scope='global'){searchScope=scope;searchCursor=0;searchLimit=60;openModal('<div class="search-modal-input">'+icon('Search')+'<input id="search-input" aria-label="'+(searchScope==='knotes'?'Search K-notes':'Search everywhere')+'" placeholder="'+(searchScope==='knotes'?'Search K-notes…':'Find a thought…')+'" value="'+escape(initial)+'" autocomplete="off">'+iconButton('X','Close search','close-modal')+'</div><div class="search-results" id="search-results"></div><div class="search-footer"><kbd>↑ ↓</kbd> Navigate <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close</div>','Search notes');renderSearch();setTimeout(()=>$('search-input')?.focus(),0)}
 function renderSearch(){const q=$('search-input')?.value||'',r=$('search-results');if(!r)return;const notes=searchScope==='knotes'?M.filtered(store,'knotes',q):M.search(store,q);searchMatches=notes;searchCursor=Math.max(0,Math.min(searchCursor,notes.length-1));searchLimit=Math.max(searchLimit,Math.ceil((searchCursor+1)/60)*60);r.innerHTML='<div class="result-head">'+(q.trim()?notes.length+' matches':'Recent items')+'</div>'+(!notes.length?'<div class="empty-list">'+icon('Search')+'<strong>No matches</strong><p>Try a different word or tag.</p></div>':notes.slice(0,searchLimit).map((n,i)=>'<button class="search-result '+(i===searchCursor?'keyboard-active':'')+'" data-action="search-open" data-id="'+escape(n.id)+'">'+icon(typeIcon(n))+'<span><strong>'+escape(M.title(n))+'</strong><small>'+escape(itemPath(n))+' · '+escape(M.excerpt(n))+'</small></span>'+icon('ArrowUpRight')+'</button>').join(''));if(notes.length>searchLimit)r.insertAdjacentHTML('beforeend','<button class="secondary show-more-notes" data-action="search-more">Show more results ('+searchLimit+' of '+notes.length+')</button>');hydrate(r)}
 // Connected knowledge is an opt-in layer: nothing new in ordinary reading unless a link is followed.
 let linkDraft=null,linkTrail=[],linkCursor=0,connectionView='list',tourConnected=false
 const noteStatus=n=>n?.trashed?'trashed':n?.archived?'archived':n?'active':'missing'
 const noteLocation=n=>n?.archived?'Archive':n?.trashed?'Trash':M.spaceLabel(store,n?.space)
 function resolvePrivateNote(id){const n=M.byId(store,id);return n?{title:M.title(n),status:noteStatus(n)}:undefined}
 function routeView(n){return n.trashed?'trash':n.archived?'archive':homeView(n)}
 function openConnected(id,inPanel=false){
  if(operationBusy||cloudApplying)return
  const target=M.byId(store,id),source=activeNote()
  if(!target||target.trashed){notify(target?'This linked note is in Trash. Restore it to open the link.':'This linked note isn’t in this workspace.',null,'error');return}
  if(id===selected){notify('You’re already in this note');return}
  if(source){linkTrail.push({id:source.id,view,scroll:$('document-scroll').scrollTop,focus:focusMode,inspector:inspectorOpen,panel:panelOpen});if(linkTrail.length>40)linkTrail.shift()}
  closeModal();closePopover();typeFilter='all';tagFilters.clear();resetSourceFilters();view=routeView(target);selectNote(id,false,true,inPanel)
 }
 function returnConnected(){
  let entry;while(linkTrail.length){const item=linkTrail.pop();if(M.byId(store,item.id)){entry=item;break}}
  if(!entry){renderDocument(true);return}
  const source=M.byId(store,entry.id);view=M.filtered(store,entry.view).some(n=>n.id===source.id)?entry.view:routeView(source)
  focusMode=entry.focus;inspectorOpen=entry.inspector;selectNote(source.id,false,true,entry.panel);$('document-scroll').scrollTop=entry.scroll
 }
 function linkPicker(){
  const n=activeNote(),session=currentSession()
  if(mode!=='edit'||!session||!n||n.archived||n.trashed)return
  if(editTargets.get(n.id)==='title'){notify('Select text or place the cursor in the note body first.');return}
  const range=session.linkSelection()
  if(!range){notify('Select text within one paragraph, outside of code.');return}
  linkDraft={noteId:n.id,range,session};linkCursor=0
  const existing=range.target&&M.byId(store,range.target)
  openModal(modalHead(range.target?'Edit note link':'Link a note')+'<div class="modal-body link-picker-body">'+
   (range.label?'<div class="link-selection"><span>Selected text</span><strong>'+escape(range.label.slice(0,200))+'</strong></div>':'<p class="modal-copy">Choose a note to insert its title as a link.</p>')+
   (range.target?'<div class="link-current">'+icon('Link2')+'<span>Linked to <strong>'+escape(existing?M.title(existing):'an unavailable note')+'</strong></span><button class="secondary" data-action="link-remove">Remove link</button></div>':'')+
   '<div class="link-search">'+icon('Search')+'<input id="link-search" aria-label="Find a note to link" placeholder="Search note titles, tags, spaces…" autocomplete="off"></div><div id="link-results" class="link-results"></div><p class="link-help">Only your workspace can open these links. They are not public share links.</p></div>','Link a note')
  renderLinkPicker();setTimeout(()=>$('link-search')?.focus(),0)
 }
 function linkCandidates(){
  const q=($('link-search')?.value||'').trim().toLocaleLowerCase()
  return store.notes.filter(n=>n.id!==selected&&!n.trashed&&!n.archived&&(!q||[M.title(n),n.tags.join(' '),noteLocation(n)].join(' ').toLocaleLowerCase().includes(q))).sort((a,b)=>{
   const rank=n=>q?(M.title(n).toLocaleLowerCase()===q?0:M.title(n).toLocaleLowerCase().startsWith(q)?1:2):0
   return rank(a)-rank(b)||b.updated.localeCompare(a.updated)||M.title(a).localeCompare(M.title(b))
  }).slice(0,60)
 }
 function renderLinkPicker(){
  const box=$('link-results');if(!box)return
  const choices=linkCandidates();linkCursor=Math.max(0,Math.min(linkCursor,choices.length-1))
  box.innerHTML=(choices.length?choices.map((n,i)=>'<button class="search-result '+(i===linkCursor?'keyboard-active':'')+'" data-action="link-insert" data-id="'+escape(n.id)+'">'+icon(typeIcon(n))+'<span><strong>'+escape(M.title(n))+'</strong><small>'+escape(noteLocation(n))+'</small></span>'+icon('Link2')+'</button>').join(''):'<div class="empty-list"><strong>No matching notes</strong><p>Try a different title, tag, or space.</p></div>')
  hydrate(box)
 }
 function commitNoteLink(id){
  const draft=linkDraft,n=activeNote(),target=id&&M.byId(store,id)
  if(!draft||n?.id!==draft.noteId||mode!=='edit'||draft.session!==currentSession()||id&&(!target||!M.active(target)||target.id===n.id)){notify('That link is no longer available.',null,'error');return}
  if(!draft.session.applyNoteLink(draft.range,id||null,target?M.title(target):'')){notify('The writing changed. Select the text again.',null,'error');closeModal();return}
  linkDraft=null;closeModal();currentSession()?.focus();notify(id?'Note linked':'Link removed')
 }
 function connectedCard(n,label,kind=''){
  const status=noteStatus(n),title=n?M.title(n):label||'Unavailable note',open=n&&status!=='trashed'
  return '<button class="connection-card" '+(open?'data-action="connection-open" data-id="'+escape(n.id)+'"':'disabled')+'>'+icon(kind==='related'?'Sparkle':status==='missing'||status==='trashed'?'Info':'FileText')+'<span><strong>'+escape(title)+'</strong><small>'+escape(kind==='related'?label:status==='missing'?'Missing note · edit the link to change it':status==='trashed'?'In Trash · restore to open':noteLocation(n))+'</small></span>'+(open?icon('ChevronRight'):'')+'</button>'
 }
 function connectionGroups(n){
  const data=C.noteDirectory(store.notes,n.id),related=C.relatedNotes(store.notes,n.id,5)
  return {...data,related}
 }
 function connectionSection(title,rows,empty){
  return '<div class="connection-section"><h3>'+escape(title)+'</h3>'+(rows.length?rows.join(''):'<p>'+escape(empty)+'</p>')+'</div>'
 }
 function connectionMap(n,data){
  const incoming=data.incoming.slice(0,8),outgoing=data.outgoing.slice(0,8),curated=curatedRelations(n),explicitIn=curated.incoming.slice(0,8),explicitOut=curated.outgoing.slice(0,8)
  const column=(title,cards,total)=>'<div class="connection-map-column"><h3>'+title+'</h3>'+(cards.length?cards.join(''):'<div class="connection-map-empty">None yet</div>')+(total>cards.length?'<div class="connection-map-more">+'+(total-cards.length)+' more in list</div>':'')+'</div>'
  return '<div class="connection-map">'+column('Connections to this item',[...incoming.map(x=>connectedCard(x)),...explicitIn.map(x=>relationRow(x,false,n))],data.incoming.length+curated.incoming.length)+'<div class="connection-map-arrow">'+(incoming.length||explicitIn.length?icon('ArrowRight'):'')+'</div><div class="connection-map-center"><span>'+icon('NotebookPen')+'</span><strong>'+escape(M.title(n))+'</strong><small>Current note</small></div><div class="connection-map-arrow">'+(outgoing.length||explicitOut.length?icon('ArrowRight'):'')+'</div>'+column('Connections from this item',[...outgoing.map(x=>connectedCard(x.note,x.label)),...explicitOut.map(x=>relationRow(x,true,n))],data.outgoing.length+curated.outgoing.length)+'</div><p class="modal-copy">Arrows follow actual note links and curated connections. Related suggestions are not part of this map.</p>'
 }
 function curatedRelations(n){return {outgoing:(n.museumConnections||[]).map(c=>({...c,note:M.byId(store,c.targetId)})),incoming:store.notes.filter(x=>!x.deleted&&!x.trashed&&x.id!==n.id).flatMap(x=>(x.museumConnections||[]).filter(c=>c.targetId===n.id).map(c=>({...c,note:x})))}}
 function relationRow(c,outgoing,n){const target=c.note,available=target&&!target.trashed;return '<div class="relation-row"><button class="connection-card" '+(available?'data-action="connection-open" data-id="'+escape(target.id)+'"':'disabled')+'>'+icon(target?typeIcon(target):'Info')+'<span><strong>'+escape(target?M.title(target):'Unavailable item')+'</strong><small>'+escape((outgoing?'':'From · ')+relationLabels[c.kind]+(c.context?' · '+c.context:'')+(target?.trashed?' · In Trash':''))+'</small></span>'+(available?icon('ChevronRight'):'')+'</button>'+(outgoing&&M.active(n)?iconButton('X','Remove connection','connection-remove','data-id="'+escape(c.targetId)+'"'):'')+'</div>'}

 let connectionUndo=null;
 function compactConnections(n){
  const data=connectionGroups(n),curated=curatedRelations(n),rows=new Map();
  const add=(id,note,reason,outgoing=false)=>{if(!id)return;const row=rows.get(id)||{id,note,reasons:[],removable:false};if(!row.reasons.includes(reason))row.reasons.push(reason);row.removable ||= outgoing;rows.set(id,row)};
  for(const c of curated.outgoing)add(c.targetId,c.note,relationLabels[c.kind]+(c.context?' · '+c.context:''),true);
  for(const c of curated.incoming)add(c.note?.id,c.note,'Connected from · '+relationLabels[c.kind]+(c.context?' · '+c.context:''));
  for(const c of data.outgoing)add(c.id||c.note?.id,c.note,'Linked in text');
  for(const note of data.incoming)add(note.id,note,'Links here');
  const row=(r)=>'<div class="connection-thread-row"><button class="connection-card" '+(r.note&&!r.note.trashed?'data-action="connection-open" data-id="'+escape(r.id)+'"':'disabled')+'>'+icon(r.note?typeIcon(r.note):'Info')+'<span><strong>'+escape(r.note?M.title(r.note):'Unavailable item')+'</strong><small>'+escape(r.note?itemPath(r.note):'Missing item')+'</small><small>'+escape(r.reasons.join(' · '))+'</small></span>'+icon('ChevronRight')+'</button>'+(r.note&&!r.note.trashed&&innerWidth>760?iconButton('PanelRight','Open in panel','connection-panel','data-id="'+escape(r.id)+'"'):'')+(r.removable&&M.active(n)?iconButton('X','Remove connection','connection-remove','data-id="'+escape(r.id)+'"'):'')+'</div>';
  const suggested=data.related.filter(x=>!rows.has(x.note?.id));
  const markup='<div class="modal-body connected-thread"><div class="connection-origin"><span class="connection-origin-icon">'+icon(typeIcon(n))+'</span><div><strong>'+escape(M.title(n))+'</strong><small>'+escape(itemPath(n))+'</small></div></div>'+(M.active(n)?'<button class="primary connect-items-button" data-action="connect-items">'+icon('Plus')+' Connect items</button>':'')+
   (connectionUndo?.id===n.id?'<button class="secondary connection-undo" data-action="connection-undo">'+icon('Undo2')+' Undo last connection change</button>':'')+
   '<h3>Connected items <span>'+rows.size+'</span></h3>'+(rows.size?[...rows.values()].map(row).join(''):'<div class="connection-empty">'+icon('Link2')+'<strong>No connections yet</strong><p>Connect an idea, note or source to follow it later.</p></div>')+
   '<details class="thread-suggestions"><summary>Suggested connections'+(suggested.length?' ('+suggested.length+')':'')+'</summary><p class="modal-copy">Based on shared words and tags, not AI.</p>'+(suggested.length?suggested.map(x=>connectedCard(x.note,x.reason,'related')).join(''):'<p class="modal-copy">No strong matches yet.</p>')+'</details><details class="thread-suggestions"><summary>Advanced: relationship map</summary>'+connectionMap(n,data)+'</details></div>';
  openModal(modalHead('Connections')+markup,'Connections');
 }
 function connectionsModal(tab='list'){
  const n=activeNote();if(!n)return
  if(!splitPreference){connectionView='list';compactConnections(n);return}
  connectionView=tab==='map'?'map':'list'
  const data=connectionGroups(n),curated=curatedRelations(n)
  openModal(modalHead('Connections')+'<div class="modal-body connections-body"><div class="connection-title"><strong>'+escape(M.title(n))+'</strong><span>'+escape(noteLocation(n))+'</span></div><div class="connection-tabs" role="group" aria-label="Connection view"><button data-action="connections-list" aria-pressed="'+(connectionView==='list')+'">'+icon('List')+' List</button><button data-action="connections-map" aria-pressed="'+(connectionView==='map')+'">'+icon('Network')+' Map</button></div>'+
   (M.active(n)?'<button class="primary connect-items-button" data-action="connect-items">'+icon('Plus')+' Connect items</button>':'')+(connectionView==='list'?connectionSection('Curated connections',curated.outgoing.map(c=>relationRow(c,true,n)),'Connect sources, thoughts, and documents without editing their text.'):'')+(connectionView==='list'&&curated.incoming.length?connectionSection('Connected from',curated.incoming.map(c=>relationRow(c,false,n)),''):'')+(connectionView==='map'?connectionMap(n,data):connectionSection('Links from this note',data.outgoing.map(x=>connectedCard(x.note,x.label)),'Use Link a note while writing to connect another note.')+connectionSection('Linked from (backlinks)',data.incoming.map(x=>connectedCard(x)),'No other notes link here yet.')+connectionSection('Related notes',data.related.map(x=>connectedCard(x.note,x.reason,'related')),'No strong matches yet. Suggestions use shared words and tags.'))+
   (M.active(n)?'<button class="secondary" data-action="studio-item">'+icon('Sparkle')+' Explore in Idea studio</button>':'')+'<p class="link-help">Private to your workspace. Suggestions are matched on this device, not sent to an AI service.</p></div>','Connections')
 }
 function inspectorConnections(n){
  if(!n)return ''
  const d=C.noteDirectory(store.notes,n.id)
  return '<div class="inspect-group"><h3>Connections</h3><div class="inspect-row"><span>Links from this note</span><span>'+d.outgoing.length+'</span></div><div class="inspect-row"><span>Linked from</span><span>'+d.incoming.length+'</span></div>'+
   d.incoming.slice(0,3).map(x=>'<button data-action="connection-open" data-id="'+escape(x.id)+'">'+icon('ArrowUpRight')+escape(M.title(x))+'</button>').join('')+
   '<div class="inspect-row"><span>Curated</span><span>'+((n.museumConnections||[]).length+curatedRelations(n).incoming.length)+'</span></div><button class="connections-launch" data-action="connections">'+icon('Network')+' Explore connections '+icon('ChevronRight')+'</button></div>'
 }
 function appearanceModal(){const s=store.settings;
 const swatches=M.accentOptions.map(([name,color])=>'<button class="accent-choice '+(s.accent.toLowerCase()===color?'active':'')+'" data-action="accent" data-value="'+color+'" title="'+escape(name)+'" aria-label="'+escape(name)+' accent" aria-pressed="'+(s.accent.toLowerCase()===color)+'"><span style="background:'+color+'"></span></button>').join('');
 const tool=(ico,label,action)=>'<button class="settings-tool" data-action="'+action+'">'+icon(ico)+'<span>'+escape(label)+'</span>'+icon('ChevronRight')+'</button>';
 openModal(modalHead('Appearance')+'<div class="modal-body appearance-body"><section class="appearance-section" aria-label="Theme"><h3>Theme</h3><div class="theme-options">'+[['light','Sun','Light'],['dark','Moon','Dark'],['system','Monitor','System']].map(([key,ico,label])=>'<button class="theme-option '+(s.appearance===key?'active':'')+'" data-action="theme" data-value="'+key+'" aria-pressed="'+(s.appearance===key)+'">'+icon(ico)+'<span>'+label+'</span></button>').join('')+'</div></section><section class="appearance-section" aria-label="Accent color"><h3>Accent color</h3><div class="accent-palette">'+swatches+'<label class="custom-accent" title="Choose any accent color">'+icon('Palette')+'<input id="accent-color" aria-label="Custom accent color" type="color" value="'+escape(s.accent)+'"></label></div><p class="modal-copy">Your accent adapts to light and dark themes.</p></section><section class="appearance-section" aria-label="Typography"><h3>Writing style</h3><div class="appearance-type"><div class="font-options" role="group" aria-label="Writing typeface"><button class="'+(s.font==='sans'?'active':'')+'" data-action="font" data-value="sans" aria-pressed="'+(s.font==='sans')+'"><span class="type-example sans">Aa</span><span>Sans</span></button><button class="'+(s.font==='serif'?'active':'')+'" data-action="font" data-value="serif" aria-pressed="'+(s.font==='serif')+'"><span class="type-example serif">Aa</span><span>Serif</span></button></div><div class="setting-row appearance-size"><div><strong>Text size</strong><p>Note body</p></div><div class="font-options"><button data-action="size" data-value="-1" aria-label="Decrease text size" '+(s.size<=14?'disabled':'')+'>−</button><span aria-live="polite">'+s.size+' px</span><button data-action="size" data-value="1" aria-label="Increase text size" '+(s.size>=21?'disabled':'')+'>+</button></div></div></div></section><section class="appearance-section appearance-workspace" aria-label="Workspace settings"><h3>Workspace</h3><div class="settings-links">'+tool('CloudOff','Account & sync','cloud')+tool('Laptop','Install & offline','offline')+tool('ShieldCheck','Backup & recovery','backup')+tool('HardDrive','Local storage','storage')+tool('FileUp','Import notes','import')+tool('ArrowDownToLine','Export notes','export-library')+tool('CircleHelp',!splitPreference&&readGuide()!==null?'Resume tour':'Take the tour','tour')+(!splitPreference?tool('Sparkle','Advanced idea tools (optional)','studio-advanced'):'')+'</div></section><p class="appearance-version">Kano 2.4.0 · Changes save locally first.</p></div>','Appearance settings')
 }
 const tagColorOptions=(current)=>M.tagPalette.map(([name,color])=>'<option value="'+color+'" '+(color===current?'selected':'')+'>'+name+'</option>').join('');
 function tagsModal(){const n=activeNote();if(!n||n.archived||n.trashed)return;
  tagDraft={noteId:n.id,selected:new Set(n.tags.map(M.tagKey)),library:M.usedTags(store).map(t=>({...t})),paletteKey:null};
  const defaultColor=M.tagPalette[tagDraft.library.length%M.tagPalette.length][1];
  openModal(modalHead('Tags')+'<form class="modal-body" id="tag-form" novalidate><div class="field"><label for="new-tag">Create a new tag</label><div class="tag-create"><input id="new-tag" placeholder="e.g. Film research" maxlength="40" autocomplete="off"><select class="tag-preset-select" id="new-tag-color" aria-label="New tag color">'+tagColorOptions(defaultColor)+'</select><button class="secondary" type="button" data-action="tag-add">Add</button></div></div><div class="tag-picker-header"><strong>Saved tags</strong><span id="tag-selected-count"></span></div><div id="tag-options" class="tag-options"></div><div id="tag-palette-panel" hidden></div><p class="modal-copy">Tap a tag to select it. Tap its color dot to choose a preset color for all notes.</p><div class="modal-actions"><button class="secondary" type="button" data-action="close-modal">Cancel</button><button class="primary" type="button" data-action="tag-save">Save tags</button></div></form>','Edit tags');renderTagPicker();if(innerWidth>760)setTimeout(()=>$('new-tag')?.focus(),0)
 }
 function renderTagPicker(){const el=$('tag-options'),panel=$('tag-palette-panel');if(!el||!panel||!tagDraft)return;$('tag-selected-count').textContent=tagDraft.selected.size+' selected';
  el.innerHTML=tagDraft.library.length?tagDraft.library.map(t=>{
   const selected=tagDraft.selected.has(t.key);
   return '<div class="tag-choice '+(selected?'selected':'')+'" style="--tag-color:'+escape(t.color)+'"><button type="button" class="tag-color" data-action="tag-palette" data-value="'+escape(t.key)+'" aria-label="Change color for '+escape(t.name)+'" aria-expanded="'+(tagDraft.paletteKey===t.key)+'" title="Change color for '+escape(t.name)+'"></button><button type="button" class="tag-toggle" data-action="tag-toggle" data-value="'+escape(t.key)+'" aria-pressed="'+selected+'"><span>'+escape(t.name)+'</span>'+(selected?icon('Check'):'')+'</button></div>'
  }).join(''):'<p class="modal-copy">No saved tags yet.</p>';hydrate(el)
  const t=tagDraft.library.find(t=>t.key===tagDraft.paletteKey);panel.hidden=!t;
  panel.innerHTML=t?'<div class="tag-palette-box"><strong>Color for '+escape(t.name)+'</strong><div class="tag-palette-swatches" role="group" aria-label="Preset tag colors">'+M.tagPalette.map(([name,color])=>'<button type="button" class="tag-swatch" style="--swatch:'+color+'" data-action="tag-preset" data-value="'+color+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+(color===t.color)+'"><span></span>'+(color===t.color?icon('Check'):'')+'</button>').join('')+'</div></div>':'';hydrate(panel)
 }
 function addTag(focus=true){if(!tagDraft)return false;const input=$('new-tag'),name=input?.value.trim().replace(/^#+/,'').trim().slice(0,40);if(!name){if(focus)input?.focus();return false}
  const key=M.tagKey(name),color=$('new-tag-color')?.value;let t=tagDraft.library.find(t=>t.key===key);
  if(!t){const prior=store.tagLibrary.find(t=>t.key===key);t={key,name:prior?.name||name,color:M.presetTagColor(color)?color:M.tagPalette[0][1]};tagDraft.library.push(t)}
  tagDraft.selected.add(key);input.value='';tagDraft.paletteKey=null;renderTagPicker();if(focus)input.focus();return true
 }
 async function saveTags(){
  if(!tagDraft)return;const n=M.byId(store,tagDraft.noteId);if(!n)return;
  if($('new-tag')?.value.trim())addTag(false);
  M.commitTags(store,n,tagDraft.library,tagDraft.selected);save();tagDraft=null;
  closeModal();renderDocument(true);renderList();try{if(!saveQueue)throw Error();await saveQueue.flush();notify('Tags saved')}catch{notify('Tags changed but not saved locally',null,'error')}
 }

 // Interactive walkthrough: never creates sample data, never traps the workspace.
 // A paused step is stored locally per repository, not synced as note content.
 let guideStep=null,guideFrame=0;
 const guideKey=()=> 'kano-guide-v22:'+repo.db.name;
 function readGuide(){try{const raw=localStorage.getItem(guideKey());if(raw===null)return null;const v=Number(raw);return Number.isInteger(v)&&v>=0&&v<GUIDE.length?v:null}catch{return null}}
 const GUIDE=[
  {title:'Make room for your thoughts',body:'K-notes is for your personal writing. Open it and try creating a note, or just explore.',action:'Open K-notes',target:()=>view==='knotes'&&!fullReader?'.collection-add, .mobile-capture':'[data-action=view][data-value=knotes]'},
  {title:'Collect something inspiring',body:'Library holds documents, cards, images, tables and links. Save a link with an optional reflection.',action:'Try saving a link',target:()=>'.collection-add, .mobile-capture'},
  {title:'Curate a space',body:'Bring existing Library items and K-notes together in a Space without duplicating them.',action:'Explore spaces',target:()=>'.nav-heading [data-action=space]'},
  {title:'Follow a connection',body:'Open any item and tap the chain icon. Choose another saved idea to create a private connection.',action:'Show connections',target:()=>'#connection-dock'},
  {title:'Actions are close at hand',body:'Right-click an item on a computer or long-press on a phone. You can also select several items at once.',action:'Try the item menu',target:()=>'.note-card'},
  {title:'See your ideas together',body:'Kanvas lets you arrange Library items and K-notes, connect them visually, and move freely around the board. Your originals stay where they belong.',action:'Open Kanvas',target:()=>view==='kanvas'?'[data-kv=pick]':'[data-action=view][data-value=kanvas]'},
  {title:'Keep your ideas yours',body:'The save status tells you if your data is saved locally or synced. Settings contains backup, Markdown and Word export, and installation.',action:'Open settings',target:()=>'#save-status, .account [data-action=settings]'}
 ];
 function queueGuide(){if(guideStep===null)return;cancelAnimationFrame(guideFrame);guideFrame=requestAnimationFrame(renderGuide)}
 function clearGuideHighlight(){document.querySelectorAll('.guide-highlight').forEach(el=>el.classList.remove('guide-highlight'))}
 function renderGuide(){
  guideFrame=0;const el=$('guided-tour');clearGuideHighlight();if(guideStep===null){el.hidden=true;return}const g=GUIDE[guideStep];if(!g){finishGuide();return}
  el.hidden=false;el.innerHTML='<div class="guide-top"><span class="guide-step">'+(guideStep+1)+' / '+GUIDE.length+'</span><div class="guide-progress" aria-hidden="true">'+GUIDE.map((_,i)=>'<span class="'+(i<=guideStep?'done':'')+'"></span>').join('')+'</div>'+iconButton('X','Pause tour','guide-pause')+'</div><h2>'+escape(g.title)+'</h2><p>'+escape(g.body)+'</p><button class="guide-show" data-action="guide-show">'+icon('ArrowRight')+' '+escape(g.action)+'</button><div class="guide-footer"><button class="secondary" data-action="guide-skip">End tour</button><div>'+ (guideStep?'<button class="secondary" data-action="guide-prev">Back</button>':'')+'<button class="primary" data-action="guide-next">'+(guideStep===GUIDE.length-1?'Finish':'Next')+'</button></div></div>';hydrate(el)
  if(!modal.open){const target=[...document.querySelectorAll(g.target())].find(x=>x.getClientRects().length&&x.getBoundingClientRect().width>0&&!x.closest('[hidden],[inert]'));if(target){target.classList.add('guide-highlight');const b=target.getBoundingClientRect();el.classList.toggle('guide-top-position',innerWidth<=760&&b.bottom>innerHeight*.60)}else el.classList.remove('guide-top-position')}
 }
 function startGuide(step=0){if(splitPreference)return;store.settings.onboarding=true;save();closeModal();guideStep=Math.max(0,Math.min(GUIDE.length-1,step));try{localStorage.setItem(guideKey(),String(guideStep))}catch{}queueGuide()}
 function advanceGuide(delta){if(guideStep===null)return;const next=guideStep+delta;if(next>=GUIDE.length){finishGuide();return}guideStep=Math.max(0,next);try{localStorage.setItem(guideKey(),String(guideStep))}catch{}renderGuide()}
 function pauseGuide(){if(guideStep===null)return;try{localStorage.setItem(guideKey(),String(guideStep))}catch{}guideStep=null;clearGuideHighlight();$('guided-tour').hidden=true;notify('Tour paused. Resume it in Settings.')}
 function finishGuide(){guideStep=null;try{localStorage.removeItem(guideKey())}catch{}clearGuideHighlight();$('guided-tour').hidden=true;store.settings.onboarding=true;save();retryPendingSources()}
 function guideShow(){
  if(guideStep===null||operationBusy||cloudApplying)return;
  if(guideStep===0){switchView('knotes')}
  else if(guideStep===1){switchView('all');sourceCapture('link')}
  else if(guideStep===2){if(innerWidth<=760){drawer=true;refreshShell()}spaceModal()}
  else if(guideStep===3){let n=activeNote();if(!M.active(n))n=store.notes.find(M.active);if(!n){notify('Save an item first. You can return to this step later.');return}if(!fullReader||selected!==n.id){switchView(homeView(n));selectNote(n.id)}connectionsModal()}
  else if(guideStep===4){switchView('all');const btn=$('note-list').querySelector('.note-card');if(btn){showItemMenu(btn,btn.dataset.id)}else notify('Save a Library item, then try its menu.')}
  else if(guideStep===5){switchView('kanvas')}
  else appearanceModal();
  queueGuide()
 }
 modal.addEventListener('close',queueGuide);window.addEventListener('resize',queueGuide);
 const TOUR_LENGTH=8;
 function tourModal(step=0){tourStep=step;
 if(!splitPreference&&step>0){startGuide(step-1);return}
 const steps=[
  {title:'Meet Kano.',label:'Welcome',body:'<div class="tour-welcome-mark"><div class="brandmark">'+brandSVG+'</div><div><strong>可能</strong><small>Kanō · kah-NOH</small></div></div><div class="tour-philosophy"><p lang="ja">アイデアを形にする。はい、可能です。</p><p class="tour-romaji">Aidea o katachi ni suru. Hai, kanō desu.</p><p class="tour-translation">Turn ideas into reality. Yes, it is possible.</p></div><p>Write personal notes in K-notes. Collect sources, cards, documents and plans in your Library. Bring either into a Space when you want to work on an idea.</p>'},
  {title:'Just write.',label:'Writing',body:'<p>Open a note to read. Tap the pencil when you want to change it. Make a heading, add a checklist or bold a thought without learning special formatting syntax.</p><div class="tour-example"><button type="button" class="secondary" data-action="tour-format" aria-pressed="'+tourFormat+'">'+icon('Heading2')+' '+(tourFormat?'Try paragraph':'Try heading')+'</button><div class="tour-sample '+(tourFormat?'as-heading':'')+'">An idea worth exploring</div><span class="tour-next-line">Press Enter to start a normal paragraph. Lists keep going until you leave an item empty.</span></div>'},
  {title:'A place for every thought.',label:'Library & spaces',body:'<p>Save inspiration in your <strong>Library</strong>. Bring items together in a <strong>Space</strong> like University, Personal or Film, without creating copies.</p><div class="tour-example tour-move-demo"><div class="tour-locations"><span class="'+(!tourMoved?'current':'')+'">'+icon('LibraryBig')+' Library</span>'+icon('ArrowRight')+'<span class="'+(tourMoved?'current':'')+'">'+icon('Folder')+' Creative</span></div><div class="tour-demo-note">'+icon('FileText')+'<span><strong>Short film idea</strong><small>'+ (tourMoved?'In Creative':'Saved in Library')+'</small></span></div><button class="secondary" data-action="tour-move">'+icon(tourMoved?'Undo2':'ArrowRight')+' '+(tourMoved?'Remove from Creative':'Try moving to Creative')+'</button></div><p>One item, many spaces. Use Add from Library or Add from K-notes to curate without making copies, and create subspaces for focused collections. Use tags to connect it with other things.</p>'},
  {title:'Your own writing space.',label:'K-notes',body:'<p>K-notes is your dedicated writing collection. Create, search and favorite your personal notes here. They stay separate from your Library, even when you include them in a Space. Right-click a document to move it between collections.</p><div class="tour-example"><strong>A personal note</strong><button class="tour-task" data-action="tour-check" aria-pressed="'+tourChecked+'">'+icon(tourChecked?'CheckSquare':'Square')+' <span '+(tourChecked?'style="text-decoration:line-through"':'')+'>Write down one good idea</span></button><p class="modal-copy">Try checking it off. This example won’t add a task to your notes.</p></div>'},
  {title:'Connect ideas, not folders.',label:'Note connections',body:'<p>While writing, select words or place the cursor in your note, then tap the link icon. Choose another note. Kano will remember the connection even if you rename either note.</p><div class="tour-example connection-tour"><div class="connection-tour-notes"><span>'+icon('FileText')+' Film ideas</span>'+icon(tourConnected?'ArrowRight':'Link2')+'<span class="'+(tourConnected?'connected':'')+'">'+icon('NotebookPen')+' Visual research</span></div><button class="secondary" data-action="tour-link">'+icon(tourConnected?'Undo2':'Link2')+' '+(tourConnected?'Remove example link':'Try connecting notes')+'</button>'+(tourConnected?'<p class="tour-linked">'+icon('CheckCircle2')+' Visual research now has a backlink to Film ideas.</p>':'')+'</div><p>Open Explore connections to see links, backlinks, and local suggestions. Choose Connect items to add a relationship between any saved source, card, or document. Your connections stay private.</p>'},
  {title:'Your ideas can travel.',label:'Import & export',body:'<p>Bring Markdown, plain text or Word (.docx) files into Kano from Import notes. Choose more than one file to import a batch. Export Markdown, Word or an image-inclusive ZIP from a note’s More menu.</p><div class="tour-transfer"><div>'+icon('FileUp')+'<span>Import file</span></div>'+icon('ArrowRight')+'<div class="transfer-kano"><span class="brandmark">'+brandSVG+'</span><span>Kano</span></div>'+icon('ArrowRight')+'<div>'+icon('ArrowDownToLine')+'<span>Export files</span></div></div><p>AI-generated Markdown works here, too: save the text as a .md file and import it. Open formats leave room for future AI workflows without locking your notes to one tool.</p><p class="modal-copy">Use a portable Markdown ZIP to include images, or a Word file for sharing outside Kano. Direct AI integration is not required.</p>'},
  {title:'Make yourself at home.',label:'Your workspace',body:'<p>Choose your accent, reading typeface and light or dark theme in Settings. Reuse your tags, give them meaningful colors, and let your workspace feel like yours.</p><div class="tour-example tour-palette">'+M.accentOptions.map(([name,color])=>'<span title="'+name+'" style="--sample-color:'+color+'"></span>').join('')+'</div><div class="tour-hint">'+icon('CheckCircle2')+'<span><strong>Saved locally</strong><br>Your changes stay on this device automatically. '+(managed?'Your signed-in account also syncs them across devices.':'Connect an account in Settings to sync across devices.')+'</span></div>'},
  {title:'Take Kano with you.',label:'Offline & backup',body:'<p>Once you open the installed web app online and its offline files are ready, you can keep writing even when the connection disappears.</p><div class="tour-example"><div class="tour-hint">'+icon('CheckCircle2')+'<span><strong>Ready offline</strong><br>The app and your local notes are available on this device.</span></div><div class="tour-hint">'+icon('ShieldCheck')+'<span><strong>Your whole workspace, one file.</strong><br>Settings → Backup & recovery lets you keep a private .kano copy with notes, images and settings.</span></div></div><p>Move a backup to another device and restore it there. That is a manual transfer. '+(managed?'Your account syncs your saved notes automatically when connected.':'Connect an account for automatic sync.')+'</p>'}
 ];const x=steps[step];
 openModal('<div class="tour-top"><div class="tour-step" aria-label="Step '+(step+1)+' of '+steps.length+'">'+steps.map((_,i)=>'<span class="'+(i<=step?'done':'')+'"></span>').join('')+'</div><button class="icon-btn" data-action="tour-skip" aria-label="Skip tour">'+icon('X')+'</button></div><div class="tour-body"><span class="tour-label">'+escape(x.label)+'</span><h2>'+escape(x.title)+'</h2>'+x.body+'</div><div class="tour-footer"><button class="secondary" data-action="'+(step?'tour-prev':'tour-skip')+'">'+(step?'Back':'Skip')+'</button><button class="primary" data-action="'+(step===steps.length-1?'tour-finish':'tour-next')+'">'+(step===steps.length-1?'Open Kano':'Continue')+icon('ChevronRight')+'</button></div>','Welcome to Kano');
 }
 function finishTour(){store.settings.onboarding=true;save();closeModal();retryPendingSources()}
 let importCandidate=null,importDestination='inbox',importHome='library'
 const destinationOptions=(target)=>[{id:'inbox',name:'Inbox'},...M.liveSpaces(store)].map(s=>'<option value="'+escape(s.id)+'" '+(s.id===target?'selected':'')+'>'+escape(M.spaceLabel(store,s.id))+'</option>').join('')
 function chooseImport(){
  if(operationBusy)return
  closeModal();const input=document.createElement('input');input.type='file';input.multiple=true
  input.accept='.md,.markdown,.txt,.docx,.zip,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip'
  input.onchange=()=>{if(input.files?.length)void inspectImport(Array.from(input.files))};input.click()
 }
 function warningList(items){return items.length?'<div class="transfer-warning"><strong>'+icon('Info')+' Formatting notes</strong><ul>'+items.map(w=>'<li>'+escape(w)+'</li>').join('')+'</ul></div>':''}
 async function inspectImport(files){
  importCandidate=null;importHome=writingView(view)?'knotes':'library';importDestination=view.startsWith('space:')?view.slice(6):'inbox'
  busyModal('Import notes','Reading selected files…')
  try{
   const result=await C.importNoteFiles(files,progressMessage);importCandidate=result;endBusy()
   if(files.length===1&&!/\.zip$/i.test(files[0].name)&&result.notes.length===1&&!result.warnings.length){await commitImport();return}
   openModal(modalHead('Review import')+'<div class="modal-body">'+statusCard('FileUp',result.notes.length+' note'+(result.notes.length===1?'':'s')+' ready',result.assets.length+' image'+(result.assets.length===1?'':'s')+' · New copies only')+
    '<div class="transfer-preview">'+result.notes.slice(0,6).map(n=>'<div>'+icon('FileText')+'<span>'+escape(n.title||'Untitled note')+'</span></div>').join('')+(result.notes.length>6?'<small>And '+(result.notes.length-6)+' more</small>':'')+'</div>'+warningList(result.warnings)+
    '<div class="field"><label for="import-destination">Import into</label><select id="import-destination">'+destinationOptions(importDestination)+'</select></div><p class="modal-copy">Original files and existing notes stay untouched. Existing tag colors take priority. Imported notes save locally, then sync if your account is connected.</p><div class="modal-actions"><button class="secondary" data-action="close-modal">Cancel</button><button class="primary" data-action="import-commit">Import '+result.notes.length+' note'+(result.notes.length===1?'':'s')+'</button></div></div>','Review import')
  }catch(error){importCandidate=null;errorModal('Import notes',error,'import')}
 }
 async function commitImport(){
  const result=importCandidate;if(!result||operationBusy)return
  const destination=$('import-destination')?.value||importDestination
  busyModal('Import notes','Saving imported notes locally…')
  try{
   await stopCloud();await ensureDurable()
   const workspace=structuredClone(store),ids=[]
   if(destination!=='inbox'&&!workspace.spaces.some(s=>s.id===destination))throw Error('The destination space changed. Choose it again.')
   for(const n of result.notes){
    C.validateDocument(n.document)
    const tags=(n.tags||[]).map(t=>{const existing=workspace.tagLibrary.find(x=>x.key===M.tagKey(t.name));return existing||M.ensureTag(workspace,t.name,t.color)}).filter(Boolean).map(t=>t.name)
    const note=M.create(workspace,destination,{museumCollection:n.museumCollection==='kanvas'?'kanvas':n.itemType==='card'||n.museumSource||n.museumTable?'library':n.museumCollection||importHome,...(n.importId?{id:n.importId}:{}),...(n.museumConnections?{museumConnections:n.museumConnections}:{}),...(n.itemType==='card'?{itemType:'card'}:{}),...(C.validateMuseumTable(n.museumTable)?{museumTable:n.museumTable,itemType:'document'}:{}),...(C.validateMuseumSource(n.museumSource)?{museumSource:n.museumSource,itemType:'document'}:{}),...(C.validateMuseumPreview(n.museumPreview,n.museumSource)?{museumPreview:n.museumPreview}:{}),title:n.title,document:n.document,body:C.markdown(n.document),plain:C.plainText(n.document),tags});ids.push(note.id)
   }
   workspace.lastId=ids[0]
   const next=await cloudLock(()=>repo.appendImported(workspace,ids,result.assets))
   importCandidate=null;resetSessions();typeFilter='all';tagFilters.clear();resetSourceFilters();store=next;selected=ids[0];view=destination==='inbox'?homeView(M.byId(store,ids[0])):'space:'+destination;panelOpen=false;fullReader=!splitPreference;libraryExpanded=false;mode='read';mobileEditor=true;drawer=false;focusMode=false;inspectorOpen=false
   cloudGeneration++;if(cloudActive()&&cloudPhase!=='auth')cloudStatus(navigator.onLine?'pending':'offline');saveStatus('saved');renderAll();endBusy();closeModal();resumeCloudScheduling()
   const filename=result.notes[0]?.source||''
   notify(result.notes.length!==1?result.notes.length+' notes imported':/\.docx$/i.test(filename)?'Word document imported':/\.txt$/i.test(filename)?'Text imported':'Markdown imported')
  }catch(error){importCandidate=null;if(error?.name==='WorkspaceConflict')saveStatus('conflict',error);resumeCloudScheduling();errorModal('Import notes',error,'import')}
 }
 function downloadTransfer(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 function exportNote(){const n=activeNote();if(!n)return;try{downloadTransfer(C.exportNoteMarkdown(n),C.portableStem(M.title(n))+'.md');notify(C.noteConnections(n.document).length?'Markdown exported · links and images kept as text':C.images(n.document).length?'Markdown exported · use ZIP to include images':'Markdown export started')}catch(error){notify(error.message,null,'error')}}
 async function assetsForNotes(notes){const ids=new Set(notes.flatMap(n=>C.images(n.document))),items=[];for(const id of ids){const a=await repo.getAsset(id);if(!a)throw Error('A referenced image is missing. Export canceled.');items.push(a)}return items}
 function finishTransfer(result,filename,title){
  downloadTransfer(result.blob,filename);endBusy();closeModal();notify(title+' download started')
  if(result.warnings?.length)openModal(modalHead('Export details')+'<div class="modal-body">'+statusCard('CheckCircle2','Download started','Your original note is unchanged.')+warningList(result.warnings)+'<button class="primary" data-action="close-modal">Done</button></div>','Export details')
 }
 async function exportOne(kind){
  const n=activeNote();if(!n||operationBusy)return
  const note=structuredClone(n),name=C.portableStem(M.title(note))
  busyModal('Export note',kind==='word'?'Preparing Word document…':'Collecting note and images…')
  try{
   const assets=await assetsForNotes([note])
   const result=kind==='word'?await C.exportNoteWord(note,assets):await C.exportNotePackage([note],assets,store,'markdown',progressMessage)
   finishTransfer(result,name+(kind==='word'?'.docx':'.zip'),kind==='word'?'Word document':'Portable note')
  }catch(error){errorModal('Export note',error,'close-modal')}
 }
 function exportLibrary(){
  if(operationBusy)return
  const active=store.notes.filter(M.active).length,total=store.notes.filter(n=>!n.deleted).length
  openModal(modalHead('Export notes')+'<div class="modal-body"><div class="field"><label for="export-scope">Notes to include</label><select id="export-scope"><option value="active">Active notes ('+active+')</option><option value="all">All notes, including archive and trash ('+total+')</option>'+(view.startsWith('space:')?'<option value="space">Current space ('+M.filtered(store,view).length+')</option>':'')+'</select></div>'+
   '<div class="share-options"><label class="share-choice"><input type="radio" name="export-format" value="markdown" checked><span><strong>Markdown + images (.zip)</strong><small>Open notes in other Markdown apps. Original stored media and tag metadata included.</small></span></label><label class="share-choice"><input type="radio" name="export-format" value="word"><span><strong>Word documents (.zip)</strong><small>One .docx file per note, with supported images embedded.</small></span></label></div><p class="modal-copy">Exports contain selected note content, not account data, shared links or version history. Use Backup & recovery for a full workspace backup. Up to 200 notes per export.</p><button class="primary" data-action="export-library-commit">'+icon('ArrowDownToLine')+' Export notes</button></div>','Export notes')
 }
 async function exportLibraryCommit(){
  const scope=$('export-scope')?.value,format=document.querySelector('input[name=export-format]:checked')?.value
  if(!scope||!format||operationBusy)return
  const notes=structuredClone(scope==='all'?store.notes.filter(n=>!n.deleted):scope==='space'?M.filtered(store,view):store.notes.filter(M.active)),workspace=structuredClone(store)
  busyModal('Export notes','Preparing '+notes.length+' notes…')
  try{const assets=await assetsForNotes(notes),result=await C.exportNotePackage(notes,assets,workspace,format,progressMessage);finishTransfer(result,'Kano-'+format+'-notes-'+M.localDate()+'.zip','Notes export')}
  catch(error){errorModal('Export notes',error,'export-library')}
 }
 // Curated spaces reference canonical items; no extra copies are created.
 function currentSpace(){return view.startsWith('space:')?M.liveSpaces(store).find(s=>s.id===view.slice(6)):null}
 function renderSpaceCuration(){
  const slot=$('space-curation'),space=currentSpace();slot.hidden=!space;if(!space){slot.innerHTML='';return}
  const path=M.spacePath(store,space.id),kids=M.children(store,space.id);
  slot.innerHTML=(path.length>1?'<div class="space-path" aria-label="Space path">'+path.slice(0,-1).map(x=>'<button data-action="view" data-value="space:'+escape(x.id)+'">'+escape(x.name)+'</button>'+icon('ChevronRight')).join('')+'<span>'+escape(space.name)+'</span></div>':'')+(splitPreference?'<div class="space-quick-actions"><button class="secondary" data-action="space-library">'+icon('LibraryBig')+' Add from Library</button><button class="secondary" data-action="space-child">'+icon('Plus')+' Subspace</button></div>':'')+(kids.length?'<div class="space-children" aria-label="Subspaces">'+kids.map(x=>'<button class="space-child" data-action="view" data-value="space:'+escape(x.id)+'"><span style="color:'+escape(x.color)+'">'+icon('Folder')+'<span class="folder-emoji">'+escape(x.museumEmoji||'📁')+'</span></span><strong>'+escape(x.name)+'</strong><small>'+M.filtered(store,'space:'+x.id).length+' items</small>'+icon('ChevronRight')+'</button>').join('')+'</div>':'');hydrate(slot)
 }
 function spaceDetails(n){const ids=M.memberships(store,n);return '<div class="inspect-group"><h3>Spaces</h3>'+(!ids.length?'<p>Not assigned to a space</p>':ids.map(id=>'<button data-action="jump-space" data-id="'+escape(id)+'">'+icon('Folder')+'<span>'+escape(M.spaceLabel(store,id))+'</span></button>').join(''))+(!n.trashed&&!n.archived?'<button data-action="memberships">'+icon('Plus')+' Manage spaces</button>':'')+'</div>'}
 let spaceDraft=null,curationDraft=null;
 function spaceModal(parent=null,existing=null){
  spaceDraft={parent,existing};const name=existing?.name||'',current=existing?existing.museumParent||null:parent;
  const options='<option value="">Top level</option>'+M.liveSpaces(store).filter(x=>!existing||M.canParent(store,existing.id,x.id)).map(x=>'<option value="'+escape(x.id)+'" '+(current===x.id?'selected':'')+'>'+escape(M.spaceLabel(store,x.id))+'</option>').join('');
  openModal(modalHead(existing?'Edit space':parent?'Create a subspace':'Create a space')+'<form class="modal-body" id="space-form"><div class="field"><label for="space-name">Name</label><input id="space-name" placeholder="e.g. Research" maxlength="40" required value="'+escape(name)+'"></div><div class="field"><label for="space-parent">Inside</label><select id="space-parent">'+options+'</select></div><div class="field"><label for="space-emoji">Space icon</label>'+emojiGrid(existing?.museumEmoji||'📁','space-emoji')+'</div><div class="modal-actions"><button class="secondary" type="button" data-action="close-modal">Cancel</button><button class="primary" type="submit">'+(existing?'Save space':parent?'Create subspace':'Create space')+'</button></div></form>',existing?'Edit space':'Create new space')
 }
 function commitSpace(){
  const name=$('space-name').value.trim(),parent=$('space-parent').value||null,existing=spaceDraft?.existing;
  if(!name||existing&&!M.liveSpaces(store).includes(existing)||!M.canParent(store,existing?.id,parent)){notify('Choose a valid space',null,'error');return}
  if(M.liveSpaces(store).some(x=>x.id!==existing?.id&&(x.museumParent||null)===parent&&x.name.toLowerCase()===name.toLowerCase())){$('space-name').setCustomValidity('A space with that name already exists here');$('space-name').reportValidity();return}
  const space=existing||{id:M.uid(),color:M.colors[M.liveSpaces(store).length%M.colors.length]};Object.assign(space,{name,museumParent:parent,museumEmoji:$('space-emoji')?.value||'📁'});if(!existing)store.spaces.push(space);if(parent)collapsedSpaces.delete(parent);save();closeModal();switchView('space:'+space.id);notify(existing?'Space updated':'Space created')
 }
 function moveModal(){const n=activeNote();if(!n)return;openModal(modalHead('Move note')+'<form class="modal-body" id="move-form"><div class="field"><label for="move-select">Primary space</label><select id="move-select">'+destinationOptions(n.space)+'</select></div><p class="modal-copy">Other space memberships stay intact.</p><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary" type="submit">Move note</button></div></form>','Move note')}
 function curationModal(kind,ids=[]){
  const n=activeNote(),space=currentSpace();if(['library','knotes'].includes(kind)&&!space||!['library','knotes'].includes(kind)&&!n&&kind!=='bulk'||kind==='connection'&&!M.active(n))return;
  const targets=kind==='bulk'?ids:kind==='memberships'?[n.id]:[];
  curationDraft={kind,spaceId:space?.id,noteId:n?.id,targets,chosen:new Set(kind==='memberships'?n.museumSpaceIds||[]:[])};
  const title=kind==='knotes'?'Add from K-notes':kind==='library'?'Add from Library':kind==='connection'?'Connect items':kind==='bulk'?'Add selected items to spaces':'Manage spaces';
  openModal(modalHead(title)+'<form id="curation-form" class="modal-body curation-form">'+
   '<p class="modal-copy">'+(['library','knotes'].includes(kind)?'Add existing items here without moving or copying them.':kind==='connection'?'Connect this item to other saved material.':kind==='bulk'?'Add these items to more spaces without creating copies.':'Keep the primary location and choose any additional spaces.')+'</p>'+
   (kind==='connection'?'<div class="curation-fields"><details '+(splitPreference?'open':'')+'><summary>Relationship and reason (optional)</summary><div class="field"><label for="relation-kind">Relationship</label><select id="relation-kind">'+Object.entries(relationLabels).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')+'</select></div><div class="field"><label for="relation-context">Why they connect (optional)</label><input id="relation-context" maxlength="300" placeholder="A thought, lead, or shared theme"></div></details></div>':'')+
   '<div class="link-search">'+icon('Search')+'<input id="curation-search" aria-label="Search '+(kind==='memberships'||kind==='bulk'?'spaces':kind==='connection'?'Library and K-notes':'library')+'" placeholder="Search…"></div><div class="curation-results" id="curation-results"></div><div class="modal-actions"><span id="curation-count" class="modal-copy"></span><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary" type="submit">'+(kind==='connection'?'Connect':kind==='memberships'?'Save spaces':'Add')+'</button></div></form>',title);renderCurationPicker()
 }
 function renderCurationPicker(){
  const d=curationDraft,box=$('curation-results');if(!d||!box)return;const q=$('curation-search').value.toLowerCase().trim(),n=M.byId(store,d.noteId),isSpace=['memberships','bulk'].includes(d.kind);
  const all=isSpace?M.liveSpaces(store).map(x=>({id:x.id,title:M.spaceLabel(store,x.id),sub:'Space',ico:'Folder',locked:d.kind==='memberships'&&x.id===n?.space})):M.search(store,q).filter(x=>(d.kind==='library'?M.collection(x)==='library':d.kind==='knotes'?M.collection(x)==='knotes':true)).filter(x=>x.id!== (d.kind==='connection'?d.noteId:null)).map(x=>({id:x.id,title:M.title(x),sub:itemPath(x),ico:typeIcon(x),locked:['library','knotes'].includes(d.kind)?M.inSpace(store,x,d.spaceId):(n?.museumConnections||[]).some(c=>c.targetId===x.id)}));
  const rows=all.filter(x=>!isSpace||x.title.toLowerCase().includes(q)).sort((a,b)=>Number(a.locked)-Number(b.locked)).slice(0,150);
  box.innerHTML=rows.length?rows.map(x=>'<label class="curation-choice"><input type="checkbox" data-curation-id="'+escape(x.id)+'" '+(x.locked||d.chosen.has(x.id)?'checked':'')+' '+(x.locked?'disabled':'')+'>'+icon(x.ico)+'<span><strong>'+escape(x.title)+'</strong><small>'+escape(x.locked?(isSpace?'Primary space':'Already added'):x.sub)+'</small></span></label>').join(''):'<p class="modal-copy">Nothing matches your search.</p>';hydrate(box);$('curation-count').textContent=d.chosen.size+' selected'
 }
 const relationLabels={related:'Related to',inspired:'Inspired by',expands:'Builds on',contrasts:'In contrast to',reference:'References'};
 function commitCuration(){
  const d=curationDraft;if(!d)return;const n=M.byId(store,d.noteId),chosen=[...d.chosen],space=M.liveSpaces(store).find(x=>x.id===d.spaceId);
  if(['library','knotes'].includes(d.kind)&&space){const notes=chosen.map(id=>M.byId(store,id)).filter(n=>M.active(n)&&M.collection(n)===d.kind);if(notes.some(n=>!M.inSpace(store,n,space.id)&&(n.museumSpaceIds||[]).length>=32)){notify('An item has reached the 32 additional space limit',null,'error');return}notes.forEach(n=>M.addSpace(store,n,space.id))}
  else if(d.kind==='memberships'&&M.active(n)){const extra=chosen.filter(id=>id!==n.space&&M.liveSpaces(store).some(x=>x.id===id));if(extra.length>32){notify('Choose up to 32 additional spaces',null,'error');return}M.update(n,{museumSpaceIds:extra})}
  else if(d.kind==='bulk'){const notes=d.targets.map(id=>M.byId(store,id)).filter(M.active),valid=chosen.filter(id=>M.liveSpaces(store).some(x=>x.id===id));if(notes.some(n=>new Set([...(n.museumSpaceIds||[]),...valid.filter(id=>id!==n.space)]).size>32)){notify('An item has reached the 32 additional space limit',null,'error');return}notes.forEach(n=>valid.forEach(id=>M.addSpace(store,n,id)));clearSelection()}
  else if(d.kind==='connection'&&M.active(n)){const kind=$('relation-kind').value,context=$('relation-context').value.trim(),next=[...(n.museumConnections||[]),...chosen.filter(id=>id!==n.id&&M.active(M.byId(store,id))&&!(n.museumConnections||[]).some(c=>c.targetId===id)).map(targetId=>({targetId,kind,...(context?{context}:{})}))];if(!C.validConnections(next,n.id)){notify('Choose up to 100 connections per item',null,'error');return}const prior=n.museumConnections||[],added=next.filter(c=>!prior.some(p=>p.targetId===c.targetId));if(!added.length){connectionsModal();return}connectionUndo={id:n.id,apply:()=>{if(M.active(n)&&M.byId(store,n.id)===n){M.update(n,{museumConnections:(n.museumConnections||[]).filter(c=>!added.some(a=>a.targetId===c.targetId&&JSON.stringify(a)===JSON.stringify(c)))});save()}}};M.update(n,{museumConnections:next});save();closeModal();renderAll();connectionsModal();notify('Connections saved');return}
  else {notify('The item or space is no longer available',null,'error');return}
  save();closeModal();renderAll();notify(d.kind==='memberships'?'Spaces updated':'Items added')
 }
 function removeConnection(id){const n=activeNote();if(!M.active(n))return;const old=n.museumConnections||[];const removedRow=old.find(c=>c.targetId===id);if(!removedRow)return;connectionUndo={id:n.id,apply:()=>{if(M.active(n)&&M.byId(store,n.id)===n&&!(n.museumConnections||[]).some(c=>c.targetId===id)&&(n.museumConnections||[]).length<100){M.update(n,{museumConnections:[...(n.museumConnections||[]),removedRow]});save()}}};M.update(n,{museumConnections:old.filter(c=>c.targetId!==id)});save();renderAll();connectionsModal();notify('Connection removed',()=>{if(M.byId(store,n.id)!==n)return;const removed=old.find(c=>c.targetId===id);if(removed&&!(n.museumConnections||[]).some(c=>c.targetId===id)&&(n.museumConnections||[]).length<100){M.update(n,{museumConnections:[...(n.museumConnections||[]),removed]});save();renderAll();if(modal.open&&connectionView)connectionsModal()}})}
 function stateChange(patch,message){const n=activeNote();if(!n)return;const previous={...n},oldView=view;M.update(n,patch);save();if(!visibleNotes().some(x=>x.id===n.id)){fullReader=false;libraryExpanded=!splitPreference;linkTrail=[];selected=visibleNotes()[0]?.id||null;mobileEditor=false}mode='read';renderAll();notify(message,()=>{if(n.deleted||M.byId(store,n.id)!==n)return;Object.assign(n,previous);view=oldView;selected=n.id;mobileEditor=true;save();renderAll()})}
 function format(kind){if(mode!=='edit')return;editTargets.set(selected,'body');currentSession()?.format(kind)}
 async function insertFiles(files,noteId=selected){
   if(assetBusy){notify('Wait for the current image to finish');return}
   const session=currentSession();if(mode!=='edit'||noteId!==selected||!session)return;
   if(!saveQueue||storageBlocked){notify('Image storage is unavailable. Save or reload first.');return}
   assetBusy=true;const trigger=$('format-dock').querySelector('[data-action=attachment]');if(trigger)trigger.disabled=true;
   try{
    for(const file of files){
     notify('Preparing '+file.name+'…',null,'pending')
     const data=await C.prepareMedia(file);
     if(selected!==noteId||mode!=='edit')throw Error('Image insertion canceled because you changed notes')
     const asset=await repo.putAsset(data);
     if(selected!==noteId||mode!=='edit')throw Error('Image saved locally but not inserted; note changed')
     if(!session.insertAsset({...asset,name:data.name}))throw Error('Could not insert image at this position')
     await saveQueue.flush();
     notify(asset.mime==='image/gif'?'GIF added':'Image added · '+Math.max(1,Math.round(asset.size/1024))+' KiB');
    }
   }catch(error){notify(error?.message||'Could not add image',null,'error')}
   finally{assetBusy=false;const button=$('format-dock').querySelector('[data-action=attachment]');if(button)button.disabled=false}
 }
 function chooseAttachment(){
  if(mode!=='edit')return;
  const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif';input.multiple=true;
  const id=selected;input.onchange=()=>{if(input.files?.length)void insertFiles(Array.from(input.files),id)};input.click()
 }
 function saveHelp(){openModal(modalHead('Local save status')+'<div class="modal-body"><p class="modal-copy">'+escape(saveFailure?.message||'Local storage is not available.')+'</p><p>Export important changes as Markdown before closing or reloading. Kano never overwrites a newer saved workspace from another tab.</p></div>','Local save status')}
 async function versionsModal(){
  const n=activeNote();if(!n)return
  const id=n.id;await flushSave();if(selected!==id)return;
  try{const versions=await repo.listRevisions(id);versionsFor={noteId:id,versions};
   openModal(modalHead('Local versions')+'<div class="modal-body"><p class="modal-copy">Kano keeps up to 12 recent local content checkpoints. The title and writing can be restored without changing tags or space.</p><div class="version-list">'+(versions.length?versions.map(v=>'<div class="version-row"><div><strong>'+escape(v.title||'Untitled note')+'</strong><small>'+escape(new Date(v.createdAt).toLocaleString())+'</small><p>'+escape(v.body.slice(0,120)||'Empty note')+'</p></div><button class="secondary" data-action="version-restore" data-id="'+escape(v.id)+'">Restore</button></div>').join(''):'<p class="modal-copy">No earlier checkpoints yet. Kano saves one as your note changes.</p>')+'</div></div>','Local versions');
  }catch(error){notify('Local versions unavailable')}
 }
 async function restoreVersion(id){
  const n=activeNote(),v=versionsFor?.versions.find(x=>x.id===id);if(!n||!v||versionsFor.noteId!==n.id||n.archived||n.trashed||!saveQueue)return;
  try{
   await saveQueue.flush();if(selected!==n.id)return;
   const document=v.document??C.migrateHTML(E.fromMarkdown(v.body));
   M.update(n,{title:v.title,document,body:C.markdown(document),plain:C.plainText(document)});
   const session=sessions.get(n.id);if(session){session.destroy();sessions.delete(n.id)}
   histories.delete(n.id);closeModal();renderDocument(true);renderList();save(true);await saveQueue.flush();notify('Local version restored')
  }catch(error){notify('Could not save restored version; check local storage')}
 }
 function settingsBack(){return '<button class="sub-back" data-action="settings">'+icon('ChevronLeft')+' Settings</button>'}
 function statusCard(ico,title,description){return '<div class="phase-status"><span class="status-symbol">'+icon(ico)+'</span><div><strong>'+escape(title)+'</strong><p>'+escape(description)+'</p></div></div>'}
 function actionRow(ico,title,description,action,disabled=false){return '<button class="settings-action" data-action="'+action+'" '+(disabled?'disabled':'')+'><span class="settings-symbol">'+icon(ico)+'</span><span><strong>'+escape(title)+'</strong><small>'+escape(description)+'</small></span>'+icon('ChevronRight')+'</button>'}
 function offlineModal(){
  const p=KanoPWA.getState()
  let title=p.ready?'Ready offline':!p.hosted?'Preview mode':!p.allowed?'Secure connection required':p.error?'Offline setup needs attention':p.phase==='missing'?'Offline files need repair':'Preparing offline access'
  let desc=p.ready?'Kano’s app files are stored on this device. Your notes are saved separately.':!p.hosted?'Open the hosted or local-server version to install Kano and use offline startup.':!p.allowed?'Open Kano over HTTPS or localhost in a supported browser.':p.error||p.phase==='missing'?'Reconnect and check offline files again.':'Keep Kano open until the offline files are ready.'
  openModal(modalHead('Install & offline')+'<div class="modal-body">'+settingsBack()+statusCard(p.ready?'CheckCircle2':'CloudOff',title,desc)+(p.hosted?'<div class="connection-line"><span class="connection-dot '+(p.online?'connected':'')+'"></span>'+ (p.online?'Device reports a connection':'Device reports offline')+'</div>':'')+'<div class="settings-stack">'+(p.installed?statusCard('Laptop','Opened as an app','Kano is running in an app window.'):(p.available?actionRow('ArrowDownToLine','Install Kano','Open directly from your home screen or desktop.','pwa-install'):''))+(p.waiting?actionRow('RefreshCw','Apply ready update','Save local changes and reopen Kano.','pwa-apply'):p.allowed?actionRow('RefreshCw','Check for updates','Keep the current release until a new one is ready.','pwa-check',!p.online):'')+(p.allowed&&!p.ready?actionRow('HardDrive','Repair offline files','Re-download app files without clearing notes.','pwa-repair',!p.online):'')+'</div>'+(!p.installed&&!p.available?'<div class="install-guide"><h3>Put Kano on your home screen</h3><div><strong>iPhone & iPad</strong><p>Open in Safari, tap Share, then Add to Home Screen and Open as Web App if shown.</p></div><div><strong>Android</strong><p>In Chrome, open the menu and choose Install app or Add to Home screen.</p></div><div><strong>Windows & desktop</strong><p>In Chrome or Edge, look for the install icon in the address bar or the install option in the browser menu.</p></div></div>':'')+'<p class="modal-copy">Offline access begins after the first successful load. A different browser or device has its own local cache. '+(managed?'Sign in with the same email and password to sync your workspace.':'Connect an account in Settings to sync them.')+'</p><p class="appearance-version">Kano 2.4.0'+(p.version?' · build '+escape(p.version.slice(0,8)):'')+'</p></div>','Install & offline')
 }
 document.addEventListener('kano:pwa-state',()=>{if(!operationBusy&&modal.open&&modal.getAttribute('aria-label')==='Install & offline')offlineModal()})
 let operationBusy=false,restoreCandidate=null,cleanupCandidate=null
 function busyModal(title,message){operationBusy=true;openModal(modalHead(title)+'<div class="modal-body"><div class="phase-status" role="status"><span class="status-symbol busy-symbol">'+icon('RefreshCw')+'</span><div><strong id="operation-progress">'+escape(message)+'</strong><p>Keep this window open.</p></div></div></div>',title);modal.querySelector('[data-action=close-modal]').disabled=true}
 const progressMessage=message=>{const p=$('operation-progress');if(p)p.textContent=message}
 function endBusy(){operationBusy=false}
 function errorModal(title,error,back){endBusy();openModal(modalHead(title)+'<div class="modal-body">'+statusCard('Info','Could not complete this action',error?.message||String(error))+'<button class="secondary" data-action="'+back+'">Back</button></div>',title)}
 async function ensureDurable(){if(assetBusy)throw Error('Wait for the image to finish saving.');if(!saveQueue||storageBlocked)throw Error('Local saving is unavailable. Export important notes and resolve the save issue first.');await saveQueue.flush()}
 async function pwaAction(action){
  try{
   if(action==='install'){const accepted=await KanoPWA.install();if(accepted)notify('Kano installation accepted');offlineModal();return}
   busyModal('Install & offline',action==='apply'?'Saving your workspace…':'Checking offline files…')
   if(action==='apply'){await ensureDurable();if(!await KanoPWA.applyUpdate())throw Error('No update is ready yet.');location.reload();return}
   if(action==='repair'){const ready=await KanoPWA.repair();notify(ready?'Offline files ready':'Repair not ready yet. Try checking for updates.',null,ready?'success':'pending')}
   else{const found=await KanoPWA.checkUpdates();notify(found?'Checking new release…':'Update check complete')}
   endBusy();offlineModal()
  }catch(error){errorModal('Install & offline',error,'offline')}
 }
 async function backupModal(){
  if(operationBusy)return
  try{
   const recovery=await repo.recoveryInfo()
   openModal(modalHead('Backup & recovery')+'<div class="modal-body">'+settingsBack()+statusCard('ShieldCheck','Keep a copy of your ideas','One .kano file includes this workspace, images, tag colors, preferences, archived and trashed notes, and local versions.')+'<div class="settings-stack">'+actionRow('ArrowDownToLine','Create a backup','Download a portable copy of your workspace.','backup-create')+actionRow('FileUp','Restore from backup','Review a .kano file before replacing local notes.','backup-choose')+(recovery?actionRow('RotateCcw','Undo last restore',recovery.notes+' notes · '+new Date(recovery.createdAt).toLocaleString(),'backup-undo')+actionRow('Trash2','Discard recovery point','Free the space used by the previous workspace.','backup-discard'):'')+'</div><p class="modal-copy">Backups are not encrypted. Keep them somewhere private. A restore replaces this device’s workspace and keeps one automatic local recovery point. Recovery points themselves are not included in backups.</p></div>','Backup & recovery')
  }catch(error){errorModal('Backup & recovery',error,'settings')}
 }
 async function createBackup(){
  busyModal('Backup & recovery','Saving your workspace…')
  try{
   await ensureDurable();const snapshot=await repo.readSnapshot()
   progressMessage('Preparing your backup…')
   const blob=await C.encodeBackup(snapshot,progressMessage)
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Kano-backup-'+M.localDate()+'.kano';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
   endBusy();await backupModal();notify('Backup download started')
  }catch(error){errorModal('Backup & recovery',error,'backup')}
 }
 function chooseBackup(){
  const input=document.createElement('input');input.type='file';input.accept='.kano,application/vnd.kano.backup';input.onchange=()=>{if(input.files?.[0])void inspectBackup(input.files[0])};input.click()
 }
 const summaryHTML=s=>'<div class="backup-summary">'+[['Notes',s.notes],['Spaces',s.spaces],['Images',s.images],['Local versions',s.revisions]].map(([name,num])=>'<div><strong>'+num+'</strong><span>'+name+'</span></div>').join('')+'</div>'
 function confirmAction(title,body,action,label,back){
  openModal(modalHead(title)+'<div class="modal-body">'+body+'<label class="confirm-check"><input type="checkbox" id="operation-confirm"> I understand and want to continue.</label><div class="modal-actions"><button class="secondary" data-action="'+back+'">Cancel</button><button class="primary" id="operation-submit" data-action="'+action+'" disabled>'+escape(label)+'</button></div></div>',title)
 }
 async function inspectBackup(file){
  busyModal('Review backup','Verifying backup…');restoreCandidate=null
  try{
   const result=await C.decodeBackup(file,progressMessage);restoreCandidate=result.snapshot;const s=C.backupSummary(result.snapshot);endBusy()
   confirmAction('Review backup',statusCard('CheckCircle2','Backup verified',file.name+' · '+new Date(result.createdAt).toLocaleString())+summaryHTML(s)+'<p class="modal-copy">This replaces the current workspace, including notes, spaces and preferences. Kano keeps the previous workspace in a local recovery point, but download a backup first if it contains important data.</p>','backup-restore','Restore workspace','backup')
  }catch(error){restoreCandidate=null;errorModal('Review backup',error,'backup')}
 }
 function resetSessions(keepTrail=false){linkDraft=null;if(!keepTrail)linkTrail=[];for(const session of sessions.values())session.destroy();sessions.clear();histories.clear();editTargets.clear();undo=null;toast.hidden=true}
 function replaceView(workspace){
  thumbnailCache.clear();descriptors.clear();resetSessions();clearSelection();typeFilter='all';tagFilters.clear();resetSourceFilters();panelOpen=false;store=M.normalize(workspace);C.repairCuration(store.spaces,store.notes);C.repairCanvas(store.notes);store.notes.forEach(migrate);view=companion||view==='kanvas'?'kanvas':'all';kanvasUI.clearHistory();fullReader=false;libraryExpanded=view!=='kanvas'&&!splitPreference;scopeSearch='';browseState.clear();$('library-search').value='';mode='read';mobileEditor=false;focusMode=false;inspectorOpen=false;drawer=false;sidebarCollapsed=!!store.settings.sidebar;
  selected=store.lastId&&M.byId(store,store.lastId)&&M.active(M.byId(store,store.lastId))?store.lastId:M.filtered(store,'all')[0]?.id||null
  applySettings();saveStatus('saved');renderAll()
 }
 async function restoreBackup(recovery=false){
  if(!$('operation-confirm')?.checked||(!recovery&&!restoreCandidate))return
  const state=await repo.syncState(),auth=await repo.authRecord();if(auth&&state?.attached&&!state.paused&&state.binding===C.bindingOf(auth.config,auth.session.user.id)){errorModal('Backup & recovery',Error('Pause account sync in Settings before restoring a workspace. Your notes have not changed.'),'backup');return}
  const snapshot=restoreCandidate
  busyModal('Backup & recovery','Saving your current workspace…')
  try{
   await stopCloud();await ensureDurable();progressMessage('Restoring workspace…')
   let workspace
   if(recovery)workspace=await repo.restoreRecovery()
   else{await repo.replaceSnapshot(snapshot);workspace=snapshot.workspace}
   restoreCandidate=null;replaceView(workspace);await readCloud();announceAccount();resumeCloudScheduling();endBusy();closeModal();notify(recovery?'Previous workspace restored':'Workspace restored')
  }catch(error){resumeCloudScheduling();errorModal('Backup & recovery',error,'backup')}
 }
 async function discardRecovery(){
  if(!$('operation-confirm')?.checked)return
  busyModal('Backup & recovery','Removing recovery point…')
  try{await ensureDurable();await repo.discardRecovery();endBusy();await backupModal();notify('Recovery point discarded')}
  catch(error){errorModal('Backup & recovery',error,'backup')}
 }
 async function storageModal(){
  try{
   const u=await repo.usage(),persistent=await navigator.storage?.persisted?.().catch(()=>false),estimate=await navigator.storage?.estimate?.().catch(()=>null)
   openModal(modalHead('Local storage')+'<div class="modal-body">'+settingsBack()+'<div class="storage-usage"><strong>'+((u.bytes/1048576).toFixed(1))+' MiB</strong><span>of '+(u.limit/1048576)+' MiB active image storage</span><progress value="'+u.bytes+'" max="'+u.limit+'"></progress><small>'+u.count+' stored image'+(u.count===1?'':'s')+'</small></div>'+statusCard('ShieldCheck',persistent?'Storage protection granted':'Standard browser storage',persistent?'The browser has granted persistent storage. Manual deletion is still possible.':'The browser may clear local data under storage pressure. You can request persistent storage.')+(estimate?.usage!==undefined?'<p class="modal-copy">Estimated storage for this website origin: '+(estimate.usage/1048576).toFixed(1)+' MiB (includes app files and recovery data).</p>':'')+'<div class="settings-stack">'+(!persistent&&navigator.storage?.persist?actionRow('ShieldCheck','Request storage protection','The browser decides whether to grant it.','persist'):'')+actionRow('Trash2','Review unused images','Only images outside notes and local versions, at least one hour old.','cleanup-review')+actionRow('ArrowDownToLine','Backup & recovery','Make a portable copy of your whole workspace.','backup')+'</div><p class="modal-copy">JPG, PNG and WebP: up to 8 MiB before optimization, 2 MiB stored; GIF: up to 5 MiB. Removed images are retained for undo and recovery. The browser can still lose data; keep an independent backup.</p></div>','Local storage')
  }catch(error){errorModal('Local storage',error,'settings')}
 }
 async function requestPersistence(){
  try{const granted=await navigator.storage.persist();await storageModal();notify(granted?'Storage protection granted':'Browser did not grant storage protection',null,granted?'success':'pending')}catch(error){errorModal('Local storage',error,'storage')}
 }
 async function cleanupReview(){
  busyModal('Unused images','Checking notes and versions…')
  try{
   await ensureDurable();cleanupCandidate=await repo.unusedMedia();endBusy()
   if(!cleanupCandidate.ids.length){openModal(modalHead('Unused images')+'<div class="modal-body">'+statusCard('CheckCircle2','Nothing to remove','No unreferenced images older than one hour were found.')+'<button class="secondary" data-action="storage">Back to storage</button></div>','Unused images');return}
   confirmAction('Unused images',statusCard('HardDrive',cleanupCandidate.ids.length+' unused image'+(cleanupCandidate.ids.length===1?'':'s'),(cleanupCandidate.bytes/1048576).toFixed(2)+' MiB can be removed.')+'<p class="modal-copy">Images in active, archived or trashed notes, saved local versions and the separate recovery point are protected. Close other Kano tabs before continuing. This clears in-session undo history.</p>','cleanup-apply','Remove unused images','storage')
  }catch(error){errorModal('Unused images',error,'storage')}
 }
 async function cleanupApply(){
  if(!$('operation-confirm')?.checked||!cleanupCandidate)return
  busyModal('Unused images','Removing unreferenced images…')
  try{await ensureDurable();const count=await repo.cleanupUnused(cleanupCandidate.ids);cleanupCandidate=null;resetSessions();mode='read';renderAll();endBusy();await storageModal();notify(count+' unused image'+(count===1?'':'s')+' removed')}
  catch(error){errorModal('Unused images',error,'storage')}
 }
 // Cloud sync lives outside the editor and never gates local writing.
 let cloudAuth=null,cloudState=null,cloudPhase='local',cloudMessage='',cloudTimer=0,cloudRun=null,cloudStopping=false,cloudApplying=false,cloudGeneration=0,cloudRetry=0,cloudDraft=null,cloudReview=null,cloudStrategy=null
 const descriptors=new C.DescriptorCache()
 const cloudChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('kano-account-state-v4'):null
 const announceAccount=()=>cloudChannel?.postMessage('changed')
 const cloudAllowed=()=>KanoPWA.getState().hosted&&window.top===window&&window.isSecureContext
 const demoAllowed=()=>cloudAllowed()&&['localhost','127.0.0.1'].includes(location.hostname)&&location.protocol==='http:'
 const cloudBinding=()=>cloudAuth?C.bindingOf(cloudAuth.config,cloudAuth.session.user.id):null
 const cloudAttached=()=>!!cloudAuth&&!!cloudState?.attached&&cloudState.binding===cloudBinding()
 const cloudActive=()=>cloudAttached()&&!cloudState.paused
 const cloudNames={local:'Local workspace',unattached:'Ready to connect',pending:'Saved locally · sync pending',syncing:'Saved locally · syncing',synced:'Synced & saved',offline:'Saved locally · offline',paused:'Saved locally · sync paused',waiting:'Saved locally · updates waiting',error:'Saved locally · sync needs attention',auth:'Saved locally · sign in again'}
 function cloudStatus(phase,message=''){
  cloudPhase=phase;cloudMessage=message;renderSave()
  const foot=$('collection-workspace-label');if(foot)foot.textContent=cloudAttached()?(cloudAuth.config.demo?'Demo sync workspace':'Cloud workspace'):'Local workspace'
  const status=$('cloud-status-title'),detail=$('cloud-status-detail');if(status)status.textContent=cloudNames[phase]||phase;if(detail)detail.textContent=message||cloudDefaultDescription(phase)
  const last=$('cloud-last-sync');if(last)last.textContent=cloudState?.lastSyncedAt?'Last confirmed: '+new Date(cloudState.lastSyncedAt).toLocaleString():'Not yet acknowledged by the cloud'
 }
 function cloudDefaultDescription(phase){
  return ({local:'Your notes remain on this device. Sign in only if you want cloud sync.',unattached:'Signed in. Choose how to connect this device before any notes are uploaded.',pending:'Local changes are durable and waiting for acknowledgment.',syncing:'Exchanging saved changes with your account.',synced:'All saved changes have been acknowledged by the account.',offline:'Keep writing. Kano will retry after reconnecting.',paused:'Cloud sync is paused. Local saving continues.',waiting:'Return to reading to receive changes from another device.',error:'Local notes are safe. Check the connection or account setup.',auth:'Sign in again to resume syncing. Your local notes are still here.'})[phase]||''
 }
 async function readCloud(){
  cloudAuth=await repo.authRecord();cloudState=await repo.syncState()
  if(!cloudAuth)cloudStatus('local')
  else if(!cloudAttached())cloudStatus('unattached')
  else if(cloudState.paused)cloudStatus('paused')
  else if(!navigator.onLine)cloudStatus('offline')
  else cloudStatus('pending')
 }
 const cloudLock=fn=>navigator.locks?.request?navigator.locks.request('kano-cloud-sync-v4',fn):fn()
 const cloudClient=record=>new C.CloudClient(record.config,record.session,async next=>{
   const latest=await repo.authRecord();if(!latest||C.bindingOf(latest.config,latest.session.user.id)!==C.bindingOf(record.config,record.session.user.id))throw Error('Account changed. Sync stopped.')
   await repo.setAuth(next);cloudAuth=next
 })
 const canCloudApply=explicit=>!kanvasUI.interacting()&&!canvasRefreshing&&!cloudStopping&&!cloudApplying&&!assetBusy&&!storageBlocked&&(explicit||(!operationBusy&&mode==='read'&&(!modal.open||modal.getAttribute('aria-label')==='Account & sync')))
 function cloudHooks(){
  return {
   prepare:async()=>{if(cloudStopping)throw new C.SyncDeferred();await ensureDurable()},
   canApply:canCloudApply,
   apply:async(workspace,assets,state,revision,expected,replace,explicit)=>{
    if(!canCloudApply(explicit))throw new C.SyncDeferred()
    await ensureDurable();if(!canCloudApply(explicit))throw new C.SyncDeferred()
    cloudApplying=true;app.inert=true
    try{
     const result=await repo.applySync(workspace,assets,state,revision,expected,replace)
     cloudState=result
     if(replace||explicit)replaceView(workspace)
     else{
      resetSessions(true);clearSelection();panelOpen=false;store=M.normalize(workspace);C.repairCuration(store.spaces,store.notes);C.repairCanvas(store.notes);store.notes.forEach(migrate);mode='read'
      if(view.startsWith('space:')&&!M.liveSpaces(store).some(s=>s.id===view.slice(6))){view='all';typeFilter='all';tagFilters.clear()}
      if(view==='kanvas'){if(selected&&!M.active(M.byId(store,selected))){selected=null;fullReader=false;mobileEditor=false}}else if(!M.byId(store,selected)||!visibleNotes().some(n=>n.id===selected))selected=visibleNotes()[0]?.id||null
      renderAll()
     }
     return result
    }finally{cloudApplying=false;app.inert=false}
   },
   progress:message=>cloudStatus('syncing',message),
   conflicts:(count,metadataCount)=>{if(count)notify(count+' conflict cop'+(count===1?'y':'ies')+' saved. Both versions are in your library.');else if(metadataCount)notify('Concurrent tag or space settings kept the cloud value',null,'pending')}
  }
 }
 function cloudSchedule(delay=1100){
  if(!cloudActive()||cloudStopping||!cloudAllowed()||storageBlocked)return
  clearTimeout(cloudTimer)
  if(!navigator.onLine){cloudStatus('offline');return}
  cloudTimer=setTimeout(()=>{void runCloud()},delay)
 }
 async function runCloud(){
  if(cloudRun||cloudStopping||!cloudAllowed()||storageBlocked)return cloudRun
  if(!navigator.onLine){if(cloudActive())cloudStatus('offline');return}
  const generation=cloudGeneration
  cloudRun=cloudLock(async()=>{
   if(cloudStopping)return
   let auth,state
   try{
    auth=await repo.authRecord();state=await repo.syncState();cloudAuth=auth;cloudState=state
    if(!cloudActive()){await readCloud();return}
    if(cloudPhase==='auth')return
    const engine=new C.SyncEngine(repo,cloudClient(auth),cloudBinding(),cloudHooks(),descriptors)
    const result=await engine.cycle()
    cloudState=await repo.syncState();cloudRetry=0
    if(!navigator.onLine)cloudStatus('offline')
    else if(result==='synced'&&generation===cloudGeneration&&saveState==='saved')cloudStatus('synced')
    else if(result==='paused')cloudStatus('paused')
    else if(result==='unattached')cloudStatus('unattached')
    else{cloudStatus('pending');cloudSchedule(150)}
   }catch(error){
    if(cloudStopping)return
    if(error?.name==='SyncDeferred'){cloudStatus('waiting');return}
    if(error?.name==='WorkspaceConflict'){
     cloudStatus('error','Local workspace changed during sync. Close other Kano tabs or return to reading; retrying safely.')
     cloudSchedule(3000);return
    }
    const code=error?.code
    if(code==='auth'||code==='confirmation'){cloudStatus('auth',error.message);return}
    cloudStatus(!navigator.onLine||code==='network'?'offline':'error',error?.message||'Sync unavailable')
    if(!['setup','permission','limit','protocol','config'].includes(code)){cloudRetry=Math.min(cloudRetry+1,5);cloudSchedule(Math.min(60000,2500*2**cloudRetry))}
   }
  })
  try{await cloudRun}finally{cloudRun=null}
 }
 async function stopCloud(){cloudStopping=true;clearTimeout(cloudTimer);if(cloudRun)await cloudRun.catch(()=>{});clearTimeout(cloudTimer)}
 function resumeCloudScheduling(){cloudStopping=false;if(cloudActive())cloudSchedule(100)}
 async function initCloud(){
  // Confirmation links may return tokens in the fragment; Kano signs in manually.
  if(/(?:access_token|refresh_token|error_description)=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)
  if(!cloudAllowed())return
  try{await readCloud();if(cloudActive())cloudSchedule(150)}catch{cloudStatus('error','Cloud account storage is unavailable. Local writing still works.')}
 }
 function cloudCard(){
  return '<div class="phase-status"><span class="status-symbol">'+icon(cloudPhase==='synced'?'CheckCheck':cloudPhase==='offline'||cloudPhase==='local'?'CloudOff':'RefreshCw')+'</span><div><strong id="cloud-status-title">'+escape(cloudNames[cloudPhase]||cloudPhase)+'</strong><p id="cloud-status-detail">'+escape(cloudMessage||cloudDefaultDescription(cloudPhase))+'</p></div></div>'
 }
 // Sharing is a separate, scoped cloud operation. Raw link capability is shown only once.
 let shareReview=null,shareManager=false
 async function shareOwnerRequest(method,data){
  if(!cloudAllowed()||!navigator.onLine)throw Error('Sharing requires an online hosted Kano or the local demo.')
  return cloudLock(async()=>{
   const auth=await repo.authRecord();if(!auth)throw Error('Sign in to manage shared links.')
   if(shareReview?.binding&&shareReview.binding!==C.bindingOf(auth.config,auth.session.user.id))throw Error('Account changed. Reopen sharing.')
   return cloudClient(auth).shareOwner(method,data)
  })
 }
 function showShareStatus(n,status){
  let eligible=false
  try{C.checkShareDocument(n.title,n.document);eligible=!n.archived&&!n.trashed}catch{}
  const same=status.exists&&C.equal(status.title,n.title)&&C.equal(status.document,n.document)
  const ready=eligible&&status.eligible&&same&&cloudActive()&&cloudPhase!=='auth'
  const link=status.link
  const reason=!eligible?'Sharing currently supports text-only active notes, including rich formatting. Images, GIFs and private note links remain private.':!cloudActive()?'Connect and resume your workspace before creating a link.':!status.exists||!same?'This note has not reached the cloud in its current form. Close this dialog and let Kano finish syncing, then try again.':!status.eligible?'This note exceeds the shared document limits or is archived.':''
  openModal(modalHead('Share note')+'<div class="modal-body">'+statusCard(link?'Link2':'ShieldCheck',link?'Link is active':'No public link',link?(link.permission==='edit'?'Anyone with the link can edit the writing.':'Anyone with the link can read the writing.')+' Expires '+new Date(link.expiresAt).toLocaleDateString()+'.':'No public link is active. Account invitations are managed separately.')+
   '<button class="secondary" data-action="collab-owner">'+icon('ShieldCheck')+' Invite people to collaborate</button><p class="modal-copy">'+escape(M.title(n))+' · Only the title and formatted writing are shared. Tags, spaces, original source links, timestamps, PDFs, images and the rest of your library stay private.</p>'+
   (ready?'<div class="share-options"><label class="share-choice"><input type="radio" name="share-permission" value="read" checked><span><strong>Can read</strong><small>View the note without changing it.</small></span></label><label class="share-choice"><input type="radio" name="share-permission" value="edit"><span><strong>Can edit</strong><small>Anyone with this link can save changes to the original note.</small></span></label></div><div class="field"><label for="share-days">Link expires after</label><select id="share-days"><option value="1">1 day</option><option value="7" selected>7 days</option><option value="30">30 days</option></select></div><p class="modal-copy">'+(link?'Generating a new link immediately replaces the current link. ':'')+'Anyone with the URL has its selected permission until expiry or revocation. Only send it to people you trust.</p><label class="confirm-check"><input type="checkbox" id="operation-confirm"> I understand that anyone with the link can access this note.</label><button class="primary" id="operation-submit" data-action="share-create" disabled>'+ (link?'Replace link':'Create link')+'</button>':'<p class="modal-copy">'+escape(reason||'Sharing is unavailable for this note.')+'</p>')+
   (link?'<button class="secondary" data-action="share-revoke" data-id="'+escape(n.id)+'">'+icon('X')+' Revoke link</button>':'')+
   '<p class="modal-copy">Links remain accessible even when you pause sync or sign out. Revoke explicitly to stop access; expiry and revocation cannot remove copies recipients already made.</p></div>','Share note')
 }
 async function shareModal(){
  const n=activeNote();if(!n||operationBusy)return;if(n.museumTable){notify('Tables are private in this version. Export CSV or a Kano ZIP to share.');return}
  shareManager=false;shareReview=null
  if(!cloudAllowed()||!cloudAuth){
   openModal(modalHead('Share note')+'<div class="modal-body">'+statusCard('ShieldCheck','Private on this device','Link sharing requires an online connected account. The standalone preview can show this flow, but cannot create a live link.')+'<button class="secondary" data-action="collab-owner">Invite people to collaborate</button><button class="primary" data-action="cloud">Account & sync</button></div>','Share note');return
  }
  if(mode==='edit')setMode('read')
  const id=n.id
  busyModal('Share note','Checking note access…')
  try{
   await ensureDurable()
   const status=await shareOwnerRequest('kano_share_status',{p_note_id:id})
   const current=activeNote();if(!current||current.id!==id)throw Error('The selected note changed. Reopen sharing.')
   shareReview={id,binding:cloudBinding(),version:status.version,document:status.document,title:status.title}
   endBusy();showShareStatus(current,status)
  }catch(error){errorModal('Share note',error,'share')}
 }
 async function createShare(){
  const n=activeNote(),review=shareReview
  if(!$('operation-confirm')?.checked||!n||!review||review.id!==n.id||!cloudActive()||!C.equal(n.title,review.title)||!C.equal(n.document,review.document))return
  const permission=document.querySelector('input[name=share-permission]:checked')?.value,days=Number($('share-days')?.value)
  if(!['read','edit'].includes(permission)||![1,7,30].includes(days))return
  // Generate 256 random bits; only the hash is stored remotely.
  const token=C.newShareToken(),config=cloudAuth.config
  busyModal('Share note','Creating secure link…')
  try{
   C.checkShareDocument(n.title,n.document)
   const hash=await C.shareTokenHash(token),url=C.makeShareUrl(location.href,config,token)
   const result=await shareOwnerRequest('kano_share_create',{p_note_id:n.id,p_expected:review.version,p_hash:hash,p_permission:permission,p_days:days})
   if(!result?.ok)throw Error('This note changed before the link was created. Return to reading, let sync finish, then reopen sharing.')
   endBusy();openModal(modalHead('Link ready')+'<div class="modal-body">'+statusCard('CheckCircle2',permission==='edit'?'Edit link created':'Read link created','Expires '+new Date(result.expiresAt).toLocaleDateString())+
    '<div class="field"><label for="share-url">Note link</label><div class="share-link-box"><input id="share-url" readonly value="'+escape(url)+'" aria-label="Note link"><button class="primary" data-action="share-copy">Copy link</button></div></div><p class="modal-copy">Copy this link now. Kano does not store its secret; reopening sharing lets you revoke it or generate a replacement, not recover this URL.</p><p class="modal-copy">'+(config.demo?'Demo only: the link works on this running loopback server, not over the internet.':'Send this privately. Anyone with the link gets the selected permission.')+'</p><div class="modal-actions"><button class="secondary" data-action="share-revoke" data-id="'+escape(n.id)+'">Revoke link</button><button class="primary" data-action="close-modal">Done</button></div></div>','Link ready')
  }catch(error){errorModal('Share note',error,'share')}
 }
 async function copyShare(){
  const field=$('share-url');if(!field)return
  try{await navigator.clipboard.writeText(field.value);notify('Link copied')}catch{field.focus();field.select();notify('Link selected. Copy it using your keyboard.',null,'pending')}
 }
 async function showSharedLinks(){
  shareReview=null;shareManager=true;busyModal('Shared links','Checking active links…')
  try{
   const links=await shareOwnerRequest('kano_share_list',{})
   if(!Array.isArray(links))throw Error('Unexpected sharing response.')
   endBusy();openModal(modalHead('Shared links')+'<div class="modal-body"><p class="modal-copy">Manage all active links for this account. Revoking a link prevents future access, even from another device.</p><div class="share-list">'+(links.length?links.map(l=>'<div class="share-row"><div><strong>'+escape(l.title||'Untitled note')+'</strong><small>'+escape(l.permission==='edit'?'Can edit':'Can read')+' · Expires '+escape(new Date(l.expiresAt).toLocaleDateString())+'</small></div><button class="secondary" data-action="share-revoke" data-id="'+escape(l.noteId)+'">Revoke</button></div>').join(''):'<p class="modal-copy">No active sharing links.</p>')+'</div><button class="secondary" data-action="cloud">Back to account</button></div>','Shared links')
  }catch(error){errorModal('Shared links',error,'cloud')}
 }
 async function revokeShare(id){
  if(!id||!confirm('Revoke this link? Anyone using it will lose future access.'))return
  busyModal('Share note','Revoking access…')
  try{const result=await shareOwnerRequest('kano_share_revoke',{p_note_id:id});if(!result?.ok)throw Error('Revocation was not confirmed. Please retry.');endBusy();notify('Link revoked');if(shareManager)await showSharedLinks();else await shareModal()}
  catch(error){errorModal('Share note',error,shareManager?'share-list':'share')}
 }
 // Authenticated collaboration is deliberately separate from capability links and private sync.
 let collabReview=null,live=null,collabRows=[],collabDrafts=[]
 const roleLabel=p=>p==='owner'?'Owner':p==='edit'?'Can edit':'Can read'
 const draftPrefix=b=>'kano-collab-draft-v1:'+encodeURIComponent(b)+':'
 const safeDrafts=b=>{
  const out=[]
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(draftPrefix(b)))continue;try{const v=JSON.parse(localStorage.getItem(key));if(!v.target||typeof v.target.ownerId!=='string'||typeof v.target.noteId!=='string')continue;out.push({key,target:v.target,...C.validateDraft(v),saved:v.saved})}catch{}}}catch{}
  return out.sort((a,b)=>String(b.saved).localeCompare(String(a.saved)))
 }
 async function collabRequest(method,args,binding=null){
  if(!cloudAllowed()||!navigator.onLine)throw Error('Connect to the internet to manage invitations.')
  return cloudLock(async()=>{const auth=await repo.authRecord();if(!auth)throw Error('Sign in first.');if(binding&&binding!==C.bindingOf(auth.config,auth.session.user.id))throw Error('Account changed. Reopen collaborations.');return cloudClient(auth).collaboration(method,args)})
 }
 async function collabOwner(){
  const n=activeNote();if(!n||operationBusy)return;if(n.museumTable){notify('Tables are private in this version. Export CSV or a Kano ZIP to share.');return}
  if(!cloudAllowed()||!cloudAuth){openModal(modalHead('Collaborate')+'<div class="modal-body">'+statusCard('ShieldCheck','Invite people you trust','Connect a Kano account to invite specific email addresses to read or edit one note. Your other notes stay private.')+'<button class="primary" data-action="cloud">Account & sync</button></div>','Collaborate');return}
  if(mode==='edit')setMode('read')
  const id=n.id,binding=C.bindingOf(cloudAuth.config,cloudAuth.session.user.id)
  busyModal('Collaborate','Checking note permissions…')
  try{
   await ensureDurable()
   const result=await collabRequest('kano_collab_members',{p_note_id:id},binding)
   const current=activeNote();if(!current||current.id!==id)throw Error('The selected note changed.')
   let eligible=false;try{C.checkShareDocument(current.title,current.document);eligible=!current.archived&&!current.trashed}catch{}
   const ready=eligible&&result.available&&cloudActive()&&C.equal(result.title,current.title)&&C.equal(result.document,current.document)&&cloudPhase!=='auth'
   const rows=Array.isArray(result.members)?result.members:[]
   collabReview={id,binding,version:result.version,ownerId:cloudAuth.session.user.id,ready}
   endBusy()
   openModal(modalHead('Collaborate')+'<div class="modal-body"><div class="collab-heading"><span class="status-symbol">'+icon('ShieldCheck')+'</span><div><strong>'+escape(M.title(current))+'</strong><p class="modal-copy">Account access is limited to invited people.</p></div></div>'+
    (ready?'<button class="primary" data-action="collab-owner-open">'+icon('PencilLine')+' Open shared writing</button><div class="collab-invite"><div class="field"><label for="collab-email">Invite by email</label><input id="collab-email" type="email" placeholder="name@example.com" autocomplete="off" maxlength="254"></div><div class="collab-invite-row"><select id="collab-permission" aria-label="Invitation permission"><option value="read">Can read</option><option value="edit">Can edit</option></select><button class="primary" data-action="collab-invite">Invite</button></div><p class="modal-copy">They can accept in Settings → Account & sync → Collaborations using the same verified email and project. They will see your account email and the note title. Kano does not send invitation emails.</p></div>':'<p class="modal-copy">'+(!eligible?'Only active, text-only notes without images or private links can be collaborated on.':!cloudActive()?'Connect and resume personal sync first.':'Return to your note, let sync finish, then reopen this panel.')+'</p>')+
    '<h3 class="collab-section-title">People with access</h3><div class="share-list">'+(rows.length?rows.map(m=>'<div class="collab-member"><div><strong>'+escape(m.email)+'</strong><small>'+ (m.accepted?'Joined':'Invitation pending')+'</small></div><div class="collab-invite-row"><select aria-label="Permission for '+escape(m.email)+'" data-collab-role="'+escape(m.id)+'"><option value="read" '+(m.permission==='read'?'selected':'')+'>Can read</option><option value="edit" '+(m.permission==='edit'?'selected':'')+'>Can edit</option></select><button class="secondary" data-action="collab-remove-owner" data-id="'+escape(m.id)+'">Remove</button></div></div>').join(''):'<p class="modal-copy">No invites yet.</p>')+'</div><p class="modal-copy">Public share links are managed separately. Removing someone stops future cloud access, not copies they already saved.</p><button class="secondary" data-action="share">Back to sharing</button></div>','Collaborate')
  }catch(e){errorModal('Collaborate',e,'share')}
 }
 async function collabInvite(){
  const r=collabReview,field=$('collab-email'),permission=$('collab-permission')?.value,email=field?.value.trim()
  if(!r?.ready||!field?.checkValidity()||!email){notify('Enter a valid email address',null,'error');return}
  busyModal('Collaborate','Creating invitation…')
  try{const result=await collabRequest('kano_collab_invite',{p_note_id:r.id,p_expected:r.version,p_email:email,p_permission:permission},r.binding);if(!result?.ok)throw Error('The note changed. Sync and reopen collaboration.');endBusy();notify('Invitation available in Kano');await collabOwner()}catch(e){errorModal('Collaborate',e,'collab-owner')}
 }
 async function collabManage(method,id,owner,permission){
  const r=collabReview,binding=owner?r?.binding:cloudAuth&&C.bindingOf(cloudAuth.config,cloudAuth.session.user.id)
  if(method==='remove'&&!confirm(owner?'Remove this person’s access?':'Leave or decline this collaboration?'))return
  if(method==='role'&&!confirm('Change this person’s permission?')){await collabOwner();return}
  busyModal('Collaborations','Updating access…')
  try{const result=await collabRequest('kano_collab_'+method,{p_id:id,...(method==='role'?{p_permission:permission}:{})},binding);if(!result?.ok)throw Error('This invitation or membership is no longer available.');endBusy();notify(method==='accept'?'Invitation accepted':method==='remove'?'Access removed':'Permission updated');if(owner)await collabOwner();else await collabInbox()}catch(e){errorModal('Collaborations',e,owner?'collab-owner':'collab-inbox')}
 }
 async function collabInbox(){
  if(operationBusy)return
  if(!cloudAllowed()||!cloudAuth){openModal(modalHead('Collaborations')+'<div class="modal-body"><p class="modal-copy">Sign in to see notes other people have invited you to read or edit. Your private library does not need to be uploaded.</p><button class="primary" data-action="cloud">Account & sync</button></div>','Collaborations');return}
  const binding=C.bindingOf(cloudAuth.config,cloudAuth.session.user.id)
  busyModal('Collaborations','Checking invitations…')
  collabDrafts=safeDrafts(binding);collabRows=[];let issue=''
  try{const rows=await collabRequest('kano_collab_inbox',{},binding);if(!Array.isArray(rows))throw Error('Unexpected collaboration response.');collabRows=rows}catch(e){issue=e.message}
  endBusy()
  openModal(modalHead('Collaborations')+'<div class="modal-body"><p class="modal-copy">Notes shared specifically with '+escape(cloudAuth.session.user.email)+'. They remain in the owner’s workspace, separate from your private notes.</p>'+
   (issue?'<p class="collab-alert">'+escape(issue)+'</p>':'')+
   '<h3 class="collab-section-title">Invitations & shared notes</h3><div class="share-list">'+(collabRows.length?collabRows.map((r,i)=>'<div class="collab-member"><div><strong>'+escape(r.title||'Untitled note')+'</strong><small>'+roleLabel(r.permission)+' · '+(r.accepted?'Shared with you':'Invitation')+'</small><small>From '+escape(r.ownerEmail||'Kano account')+'</small></div><div class="collab-invite-row"><button class="primary" data-action="'+(r.accepted?'collab-open':'collab-accept')+'" data-value="'+i+'" data-id="'+escape(r.id)+'">'+(r.accepted?'Open':'Accept')+'</button><button class="secondary" data-action="collab-leave" data-id="'+escape(r.id)+'">'+(r.accepted?'Leave':'Decline')+'</button></div></div>').join(''):'<p class="modal-copy">'+(issue?'Connect to check invitations.':'No invitations yet.')+'</p>')+'</div>'+
   (collabDrafts.length?'<h3 class="collab-section-title">Local recovery drafts</h3><p class="modal-copy">Unpublished writing from this account, including notes you may no longer have permission to edit. Export important drafts separately; they are not included in workspace backups.</p>'+collabDrafts.map((d,i)=>'<div class="collab-member"><div><strong>'+escape(d.local.title||'Untitled note')+'</strong><small>'+escape(new Date(d.saved).toLocaleString())+'</small></div><div class="collab-invite-row"><button class="secondary" data-action="collab-recover" data-value="'+i+'">Recover</button><button class="secondary" data-action="collab-draft-export" data-value="'+i+'">Export</button><button class="secondary" data-action="collab-draft-delete" data-value="'+i+'">Delete</button></div></div>').join(''):'')+
   '<button class="secondary" data-action="collab-inbox">'+icon('RefreshCw')+' Refresh</button><button class="secondary" data-action="cloud">Back to account</button></div>','Collaborations')
 }
 function exportLive(w){downloadTransfer(new Blob(['# '+(w.title||'Untitled note')+'\n\n'+C.markdown(w.document)],{type:'text/markdown;charset=utf-8'}),'Kano-collaboration-draft.md');notify('Draft exported')}
 const dirty=l=>!C.sameWriting(l.base,l.local)
 function liveDraft(l){
  try{
   if(dirty(l)){localStorage.setItem(l.key,JSON.stringify({target:l.target,base:l.base,local:l.local,saved:new Date().toISOString()}))}
   else localStorage.removeItem(l.key)
   l.durable=true
  }catch{l.durable=false}
  return l.durable
 }
 function liveStatus(l,message){if(l!==live)return;const el=$('collab-live-status');if(el){el.textContent=message;el.dataset.error=String(!l.durable||l.blocked||!!l.conflict)}}
 function liveEditable(l,editing=l.edit){
  l.edit=!!editing&&!l.blocked&&!l.conflict&&l.base.permission!=='read'
  const role=$('collab-live-role');if(role){role.textContent=l.blocked?'Access unavailable':roleLabel(l.conflict?.permission||l.base.permission);}
  $('collab-title').readOnly=!l.edit;l.editor.setEditable(l.edit);$('collab-format').hidden=!l.edit
  const b=$('collab-toggle');b.hidden=l.blocked||!!l.conflict||l.base.permission==='read';b.innerHTML=icon(l.edit?'BookOpen':'PencilLine');b.setAttribute('aria-label',l.edit?'Return to shared reading':'Edit shared note');b.title=b.getAttribute('aria-label');hydrate(b)
 }
 function resizeLiveTitle(){const field=$('collab-title');if(field){field.style.height='auto';field.style.height=Math.max(40,Math.min(220,field.scrollHeight))+'px'}}
 function liveApply(l,w){
  if(C.sameWriting(l.local,w))return
  l.applying=true;l.local=w
  if($('collab-title').value!==w.title){$('collab-title').value=w.title;resizeLiveTitle()}
  if(!C.equal(l.editor.editor.getJSON(),w.document)){
   // Remote changes must not enter local undo history.
   l.editor.editor.commands.command(({tr,dispatch})=>{const node=l.editor.editor.schema.nodeFromJSON(w.document);if(dispatch)tr.replaceWith(0,tr.doc.content.size,node.content).setMeta('addToHistory',false);return true})
  }
  l.applying=false
 }
 function liveChange(l){
  if(l!==live||l.applying||!l.edit)return
  l.local={title:$('collab-title').value,document:l.editor.editor.getJSON()};resizeLiveTitle();l.lastEdit=Date.now()
  liveDraft(l);liveStatus(l,!l.durable?'Draft NOT saved locally · export before leaving':navigator.onLine?'Draft saved locally · sending soon':'Draft saved locally · offline');liveSchedule(l,700)
 }
 function liveSchedule(l,delay=2200){clearTimeout(l.timer);if(l!==live||l.blocked||document.hidden)return;l.timer=setTimeout(()=>void liveStep(l),delay)}
 function showLiveConflict(l,remote){
  l.conflict=remote;liveEditable(l,false);liveDraft(l)
  $('collab-conflict').hidden=false;$('collab-conflict').innerHTML='<strong>Two edits need your attention.</strong><p>Both versions are preserved. Review them before choosing what to publish.</p><div class="collab-compare"><div><label>Your local draft</label><pre>'+escape(l.local.title+'\n\n'+C.markdown(l.local.document))+'</pre></div><div><label>Latest shared version</label><pre>'+escape(remote.title+'\n\n'+C.markdown(remote.document))+'</pre></div></div><div class="collab-invite-row"><button class="secondary" data-action="collab-use-latest">Use latest</button>'+(remote.permission==='read'?'':'<button class="primary" data-action="collab-keep-draft">Publish my draft</button>')+'<button class="secondary" data-action="collab-export-live">Export my draft</button></div>'
  liveStatus(l,l.durable?'Conflict · draft saved locally':'Conflict · draft NOT saved locally')
 }
 function liveBlock(l,message){
  l.blocked=true;l.conflict=null;liveEditable(l,false);liveDraft(l)
  const hasDraft=dirty(l)
  if(!hasDraft){l.applying=true;$('collab-title').value='';l.editor.replace(C.emptyDocument());l.applying=false}
  $('collab-conflict').hidden=false;$('collab-conflict').innerHTML='<strong>'+escape(message)+'</strong><p>'+ (hasDraft?'Your unpublished draft is still on this device. Export it to keep a separate copy.':'This note cannot be opened with your current access.')+'</p>'+(hasDraft?'<button class="secondary" data-action="collab-export-live">Export my draft</button>':'')+'<button class="secondary" data-action="close-modal">Close</button>'
  liveStatus(l,hasDraft?'Local draft only · access unavailable':'Access unavailable')
 }
 async function liveStep(l){
  if(l!==live||l.running||l.blocked||document.hidden)return
  if(!navigator.onLine){liveStatus(l,dirty(l)?(l.durable?'Draft saved locally · offline':'Draft NOT saved locally'):'Offline · last received version');liveSchedule(l,4000);return}
  if(l.editor.editor.view.composing||l.composing){liveSchedule(l,700);return}
  l.running=true;let delay=2200
  try{
   await cloudLock(async()=>{
    const auth=await repo.authRecord();if(!auth||C.bindingOf(auth.config,auth.session.user.id)!==l.binding)throw Object.assign(Error('Account changed.'),{code:'auth'})
    const client=new C.CollaborationClient(cloudClient(auth),l.target),remote=await client.read(l.conflict||l.base)
    if(l!==live)return
    if(!remote){liveBlock(l,'Access was removed or this note is unavailable.');return}
    if(l.editor.editor.view.composing||l.composing){delay=700;return}
    if(l.conflict){if(remote.version!==l.conflict.version||remote.permission!==l.conflict.permission)showLiveConflict(l,remote);return}
    if(remote.permission==='read'&&dirty(l)){showLiveConflict(l,remote);return}
    const previous=l.base
    if(l.edit&&remote.permission===previous.permission&&remote.version!==previous.version&&Date.now()-l.lastEdit<600){delay=700;return}
    const merged=C.mergeWriting(previous,l.local,remote)
    if(!merged){showLiveConflict(l,remote);return}
    if(remote.version!==previous.version||remote.permission!==previous.permission){l.base=remote;liveApply(l,merged);liveEditable(l,l.edit);liveDraft(l)}
    if(!dirty(l)){liveStatus(l,(remote.permission==='read'?'Read only · up to date':'Synced & saved'));return}
    if(Date.now()-l.lastEdit<600){delay=700;return}
    if(!liveDraft(l)){liveStatus(l,'Draft NOT saved locally · export before leaving');delay=4000;return}
    const sent=l.local
    C.checkShareDocument(sent.title,sent.document)
    const result=await client.write(l.base.version,sent)
    if(l!==live)return
    if(!result.ok){if(result.reason==='unavailable'){liveBlock(l,'Access was removed.');return}delay=100;return}
    l.base=result.note;liveDraft(l);liveStatus(l,dirty(l)?'Draft saved locally · changes pending':'Synced & saved')
   })
  }catch(e){if(l===live){if(e.code==='auth'||e.code==='permission'){liveBlock(l,'Sign in again to verify access.');return}liveStatus(l,(!l.durable?'Draft NOT saved locally':dirty(l)?'Draft saved locally':'Last received version')+' · '+(e.code==='network'?'connection interrupted':e.message));delay=5000}}
  finally{l.running=false;liveSchedule(l,delay)}
 }
 async function openLive(target,recovery=null){
  if(operationBusy||live||!cloudAuth)return
  const binding=C.bindingOf(cloudAuth.config,cloudAuth.session.user.id),isOwner=target.ownerId===cloudAuth.session.user.id
  if(isOwner&&!recovery&&!collabReview?.ready)return
  busyModal('Shared writing','Opening note…')
  try{
   await ensureDurable();await stopCloud()
   let remote=null
   if(navigator.onLine){try{remote=await cloudLock(async()=>{const auth=await repo.authRecord();if(!auth||C.bindingOf(auth.config,auth.session.user.id)!==binding)throw Error('Account changed.');return new C.CollaborationClient(cloudClient(auth),target).read()})}catch(e){if(!recovery)throw e}}
   if(!remote&&!recovery)throw Error('The note is not available. Check your connection and permissions.')
   const base=recovery?.base||remote,local=recovery?.local||{title:base.title,document:base.document}
   const l={target,binding,base,local,key:draftPrefix(binding)+crypto.randomUUID(),edit:false,applying:false,running:false,blocked:false,conflict:null,durable:true,timer:0,lastEdit:0,composing:false}
   endBusy();openModal(modalHead('Shared writing')+'<div class="collab-live"><div class="collab-live-head"><span class="collab-role">'+icon('ShieldCheck')+' <span id="collab-live-role">'+escape(roleLabel(base.permission))+'</span></span><span id="collab-live-status" role="status">Opening shared note…</span><button class="icon-btn" data-action="collab-export-live" title="Export writing" aria-label="Export writing">'+icon('ArrowDownToLine')+'</button></div><div class="collab-conflict" id="collab-conflict" hidden></div><div class="collab-paper"><textarea id="collab-title" rows="2" maxlength="4096" aria-label="Shared note title" readonly></textarea><div id="collab-editor"></div></div><div class="collab-bottom"><div id="collab-format" role="toolbar" aria-label="Shared text formatting" hidden>'+iconButton('Undo2','Undo shared edit','collab-undo')+iconButton('Redo2','Redo shared edit','collab-redo')+formats.map(([ico,label,action])=>iconButton(ico,label,'collab-format','data-value="'+action+'" aria-pressed="false"')).join('')+'</div><button id="collab-toggle" class="collab-fab" data-action="collab-toggle" aria-label="Edit shared note">'+icon('PencilLine')+'</button></div></div>','Shared writing')
   live=l;$('collab-title').value=local.title;resizeLiveTitle()
   l.editor=new C.EditorSession(local.document,{onChange:()=>liveChange(l),onState:()=>{if(l.editor&&live===l){const state=l.editor.state();$('collab-format').querySelectorAll('[data-action=collab-format]').forEach(b=>b.setAttribute('aria-pressed',String(!!state[b.dataset.value]))) }},onFocus:()=>{},getAsset:async()=>undefined,onFiles:()=>notify('Shared writing supports text only.',null,'error'),canCheck:()=>l.edit,onMessage:m=>notify(m)})
   l.editor.host.id='collab-note-body';$('collab-editor').append(l.editor.host)
   $('collab-title').addEventListener('input',()=>liveChange(l))
   $('collab-title').addEventListener('compositionstart',()=>l.composing=true);$('collab-title').addEventListener('compositionend',()=>{l.composing=false;liveChange(l)})
   liveEditable(l,false)
   if(recovery&&liveDraft(l)){try{localStorage.removeItem(recovery.key)}catch{}}
   if(recovery&&!remote&&navigator.onLine){liveBlock(l,'Current access could not be verified.');return}
   liveStatus(l,recovery?'Recovered local draft · verifying access':base.permission==='read'?'Read only · up to date':'Synced & saved');liveSchedule(l,20)
  }catch(e){endBusy();resumeCloudScheduling();errorModal('Shared writing',e,'collab-inbox')}
 }
 function finishLive(){
  const l=live;if(!l)return;clearTimeout(l.timer);liveDraft(l);live=null;l.editor.destroy();resumeCloudScheduling()
  if(dirty(l))notify(l.durable?'Draft saved locally · recover in Collaborations':'Draft could not be saved locally',null,l.durable?'pending':'error')
 }
 function mayCloseLive(){if(!live)return true;if(liveDraft(live))return true;return confirm('This draft could not be saved locally. Close and risk losing your writing? Export it first if needed.')}
 function resolveLive(useLatest){
  const l=live;if(!l?.conflict)return;const r=l.conflict
  if(!confirm(useLatest?'Discard your local draft and use the latest shared version?':'Replace the latest shared writing with your draft? This will overwrite its conflicting changes if it has not changed again.'))return
  l.conflict=null;l.base=r;if(useLatest)liveApply(l,{title:r.title,document:r.document});$('collab-conflict').hidden=true;liveDraft(l);liveEditable(l,false);liveSchedule(l,0)
 }
 async function cloudModal(){
  if(operationBusy)return
  if(cloudAllowed()){try{cloudAuth=await repo.authRecord();cloudState=await repo.syncState()}catch{}}
  const attached=cloudAttached()
  let content=settingsBack()+cloudCard()
  if(!cloudAllowed()){
   content+='<p class="modal-copy">This standalone preview does not connect to accounts. Open the hosted HTTPS web build or run the local launcher to use sync. Your preview notes still save locally.</p><div class="settings-stack">'+actionRow('Laptop','Install & offline','See how to run the hosted app.','offline')+'</div>'
  }else if(!cloudAuth){
   content+='<div class="settings-stack">'+actionRow('CloudOff','Connect Supabase account','Use a free project you control.','cloud-connect')+(demoAllowed()?actionRow('Laptop','Try local sync demo','Two browser profiles, no cloud account. Requires the demo launcher.','cloud-demo'):'')+'</div><p class="modal-copy">Account setup is optional. Kano never sends your notes until you choose how to connect your workspace. You can use Kano offline without an account.</p>'
  }else{
   const person=managed?.profileSummary()
   content+='<div class="account-card">'+(person?person.avatarHTML:'<span class="account-avatar">'+escape(cloudAuth.session.user.email.charAt(0).toUpperCase())+'</span>')+'<div><strong>'+escape(person?.name||cloudAuth.session.user.email)+'</strong><small>'+escape(person?person.email:cloudAuth.config.demo?'Local demo · test notes only':new URL(cloudAuth.config.url).hostname)+'</small></div></div>'
   if(managed)content+='<button class="secondary" data-action="profile">Edit your profile</button>'
   content+='<div class="settings-stack">'+(!attached?actionRow('CloudOff','Review cloud workspace','Choose whether to use or merge with this device.','cloud-review'):cloudPhase==='auth'?actionRow('RefreshCw','Sign in again','Reconnect your account without deleting local notes.','cloud-reauth'):(cloudState.paused?actionRow('RefreshCw','Resume sync','Reconnect and send saved local changes.','cloud-resume'):actionRow('RefreshCw','Sync now','Check for changes and send saved edits.','cloud-now')+actionRow('CloudOff','Pause sync','Continue writing locally without cloud requests.','cloud-pause')))+actionRow('HardDrive','Cloud storage','See your account’s stored media and beta capacity.','cloud-usage')+actionRow('ShieldCheck','Collaborations','Accept invitations and recover unpublished drafts.','collab-inbox')+actionRow('Link2','Shared links','Review and revoke active note links.','share-list')+actionRow('ArrowDownToLine','Backup & recovery','Keep your own portable workspace copy.','backup')+actionRow('ExternalLink','Sign out',managed?'Lock this account on this device.':'This leaves your local notes on this device.','cloud-signout')+'</div>'
   if(attached)content+='<p class="modal-copy" id="cloud-last-sync">'+escape(cloudState.lastSyncedAt?'Last confirmed: '+new Date(cloudState.lastSyncedAt).toLocaleString():'Not yet acknowledged by the cloud')+'</p>'
   content+='<p class="modal-copy">Notes, spaces, tag colors and referenced images sync. Appearance, local version history and undo are device-specific. Concurrent edits to the same content produce a conflict copy. Cloud data is private by account policy, but not end-to-end encrypted.</p>'
  }
  openModal(modalHead('Account & sync')+'<div class="modal-body">'+content+'</div>','Account & sync')
 }
 async function cloudUsage(){
  if(operationBusy)return
  const title='Cloud storage',back='<button class="sub-back" data-action="cloud">'+icon('ChevronLeft')+' Account & sync</button>',explain='<p class="modal-copy">Cloud media includes stored images, GIFs, their previews and profile photos, including files no longer attached to a note. PDFs and text count toward the separate note-data quota. Removing a note does not automatically remove immutable cloud files.</p>'
  if(!navigator.onLine){openModal(modalHead(title)+'<div class="modal-body">'+back+statusCard('CloudOff','Connect to check your storage','Your local notes and files are still available.')+explain+'</div>',title);return}
  busyModal(title,'Checking your account storage…')
  try{
   const usage=await cloudLock(async()=>{const auth=await repo.authRecord();if(!auth)throw Error('Sign in to check your cloud storage.');return cloudClient(auth).storageUsage()})
   const percent=Math.min(100,Math.round(100*usage.usedBytes/usage.maxBytes)),fmt=bytes=>(bytes/1048576).toFixed(1)+' MiB'
   endBusy();openModal(modalHead(title)+'<div class="modal-body">'+back+'<section class="beta-usage"><h3>Stored cloud media</h3><div class="usage-row"><strong>'+fmt(usage.usedBytes)+' used</strong><span>'+fmt(usage.maxBytes)+' beta budget</span></div><div class="usage-bar" role="progressbar" aria-label="Cloud media used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'"><span style="width:'+percent+'%"></span></div><div class="usage-row"><span>'+usage.objects+' / '+usage.maxObjects+' stored objects</span><span>'+percent+'%</span></div></section>'+statusCard(usage.available?'CheckCircle2':'Info',usage.available?'New uploads can be attempted':'New cloud media uploads are paused',usage.available?'Admission depends on the size of the file and shared service capacity.':'Keep capturing locally. Existing synced content stays available; export a backup and contact the service operator.')+explain+actionRow('ArrowDownToLine','Backup & recovery','Keep a portable copy of your workspace.','backup')+'<button class="secondary" data-action="cloud-usage">Refresh usage</button></div>',title)
  }catch(error){endBusy();openModal(modalHead(title)+'<div class="modal-body">'+back+statusCard('Info','Cloud storage status unavailable','Your content is unchanged. The service may be offline or beta storage guards may not yet be installed.')+explain+'<button class="secondary" data-action="cloud-usage">Try again</button></div>',title)}
 }
 function authModal(demo=false,reauth=false){
  if(managed){confirmAction('Sign in again','<p class="modal-copy">Return to the sign-in screen. Your saved local notes stay in this account and will be available when you sign in again.</p>','cloud-signout-confirm','Continue','cloud');return}
  const saved=reauth?cloudAuth:null
  const draft=saved?{...saved.config,email:saved.session.user.email}:cloudDraft||PUBLIC_CONFIG||{}
  const fixed=demo||saved?.config.demo
  const config=fixed?{url:location.origin+'/__kano_demo',key:'kano-local-demo',demo:true}:draft
  cloudDraft={...config,email:draft.email||''}
  openModal(modalHead(fixed?'Local sync demo':'Connect account')+'<form class="modal-body" id="cloud-auth-form">'+
   '<p class="modal-copy">'+(fixed?'Local demo server only. Use a made-up test email and password; demo data is temporary and is not your cloud account.':'Connect to a Supabase project with the Kano SQL setup installed. Only a public publishable or legacy anon key belongs here.')+'</p>'+
   (!fixed?'<div class="field"><label for="cloud-url">Project URL</label><input id="cloud-url" type="url" placeholder="https://your-project.supabase.co" value="'+escape(config.url||'')+'" required autocapitalize="none" spellcheck="false"></div><div class="field"><label for="cloud-key">Publishable / anon key</label><input id="cloud-key" type="password" placeholder="sb_publishable_…" value="'+escape(config.key||'')+'" required autocomplete="off" spellcheck="false"></div>':'')+
   '<div class="field"><label for="cloud-email">Email</label><input id="cloud-email" type="email" autocomplete="username" value="'+escape(draft.email||'')+'" required autocapitalize="none"></div><div class="field"><label for="cloud-password">Password</label><input id="cloud-password" type="password" autocomplete="current-password" required></div><div class="cloud-auth-actions"><button type="submit" class="primary" data-auth-mode="signin">Sign in</button><button type="submit" class="secondary" data-auth-mode="signup">Create account</button></div><button type="button" class="secondary" data-action="cloud">Back</button><p class="modal-copy">Your password is sent only to the selected authentication service. No password is stored by Kano. Email confirmation may be required.</p></form>',fixed?'Local sync demo':'Connect account')
 }
 async function authSubmit(event){
  event.preventDefault();if(operationBusy||!cloudAllowed())return
  const email=$('cloud-email').value.trim(),password=$('cloud-password').value,signup=event.submitter?.dataset.authMode==='signup'
  let config
  try{
   if(signup&&password.length<8)throw Error('Choose a password with at least eight characters.')
   config=C.validateCloudConfig(cloudDraft?.demo?{url:location.origin+'/__kano_demo',key:'kano-local-demo',demo:true}:{url:$('cloud-url').value,key:$('cloud-key').value})
  }catch(error){notify(error.message,null,'error');return}
  cloudDraft={...config,email};busyModal('Account & sync',signup?'Creating account…':'Signing in…')
  try{
   await stopCloud()
   const session=await cloudLock(async()=>{
    const client=new C.CloudClient(config,null,record=>repo.setAuth(record))
    return signup?client.signUp(email,password):client.signIn(email,password)
   })
   endBusy();await readCloud();announceAccount();resumeCloudScheduling()
   if(!session){openModal(modalHead('Check your email')+'<div class="modal-body">'+statusCard('CheckCircle2','Confirm your email','If registration is available, check your inbox for the confirmation link. Then return to Kano and sign in.')+'<button class="primary" data-action="cloud-connect-again">Sign in after confirmation</button><button class="secondary" data-action="cloud">Back</button></div>','Check your email');return}
   if(cloudAttached()){await cloudModal();notify('Signed in')}
   else await reviewCloud()
  }catch(error){endBusy();resumeCloudScheduling();errorModal('Account & sync',error,'cloud-connect-again')}
 }
 async function reviewCloud(){
  if(!cloudAuth)return
  busyModal('Account & sync','Reviewing the cloud workspace…')
  try{
   const info=await cloudLock(async()=>{cloudAuth=await repo.authRecord();if(!cloudAuth)throw Error('Sign in first.');return new C.SyncEngine(repo,cloudClient(cloudAuth),cloudBinding()).inspect()})
   cloudReview={...info,binding:cloudBinding()};endBusy()
   const n=store.notes.filter(n=>!n.deleted).length
   openModal(modalHead('Connect this workspace')+'<div class="modal-body">'+statusCard('ShieldCheck','Choose how to connect',cloudAuth.session.user.email)+'<div class="backup-summary"><div><strong>'+n+'</strong><span>Notes on this device</span></div><div><strong>'+info.notes+'</strong><span>Notes in cloud</span></div></div><div class="settings-stack">'+(info.stats.count?actionRow('ArrowDownToLine','Use cloud workspace','Replace these local notes; preserve them in one local recovery point.','cloud-choose-cloud')+actionRow('RefreshCw','Merge both workspaces','Keep notes on both sides. Overlapping notes may create conflict copies.','cloud-choose-merge'):actionRow('ArrowUp','Upload this workspace','Send this device’s notes and referenced images to your account.','cloud-choose-merge'))+'</div><p class="modal-copy">No notes have been uploaded yet. '+(cloudAuth.config.demo?'This is a temporary loopback demo. Use test notes only.':'Cloud notes are private to your account, but are not end-to-end encrypted. Make a backup first if these local notes are important.')+'</p><button class="secondary" data-action="cloud">Not now</button></div>','Connect this workspace')
  }catch(error){errorModal('Account & sync',error,'cloud')}
 }
 function chooseCloud(strategy){
  if(!cloudReview)return;cloudStrategy=strategy
  const desc=strategy==='cloud'?'This replaces your local workspace with the cloud notes and keeps the previous local workspace in a recovery point. Local preferences stay on this device.':'This sends local notes, spaces, tag colors and referenced images to the selected account. Existing cloud notes are kept; conflicting versions are preserved as separate notes.'
  confirmAction('Confirm connection',statusCard('ShieldCheck',strategy==='cloud'?'Use cloud workspace':'Connect and sync',desc),'cloud-attach',strategy==='cloud'?'Use cloud workspace':'Connect & sync','cloud-review')
 }
 async function attachCloud(){
  if(!$('operation-confirm')?.checked||!cloudReview||!cloudStrategy)return
  const review=cloudReview,strategy=cloudStrategy
  busyModal('Account & sync','Saving this device before connecting…')
  try{
   await stopCloud();cloudStopping=false
   if(mode==='edit'){mode='read';renderDocument(true)}
   await cloudLock(async()=>{
    cloudAuth=await repo.authRecord()
    if(!cloudAuth||cloudBinding()!==review.binding)throw Error('Account changed. Review the workspace again.')
    const engine=new C.SyncEngine(repo,cloudClient(cloudAuth),cloudBinding(),cloudHooks(),descriptors)
    await engine.attach(strategy,review.head)
   })
   await readCloud();announceAccount();endBusy();await cloudModal();cloudSchedule(10);notify('Workspace connected. Sync is starting.')
  }catch(error){endBusy();await readCloud().catch(()=>{});resumeCloudScheduling();errorModal('Account & sync',error,'cloud-review')}
 }
 async function pauseCloud(paused){
  busyModal('Account & sync',paused?'Pausing cloud sync…':'Resuming cloud sync…')
  try{
   await stopCloud()
   await cloudLock(async()=>{const state=await repo.syncState();if(!state||!cloudAttached()||state.binding!==cloudBinding())throw Error('Account is not connected.');cloudState=await repo.writeSyncState({...state,paused},state.rev)})
   await readCloud();announceAccount();endBusy();resumeCloudScheduling();await cloudModal()
  }catch(error){endBusy();resumeCloudScheduling();errorModal('Account & sync',error,'cloud')}
 }
 async function signOutCloud(){
  if(!$('operation-confirm')?.checked)return
  studioUI.close();clearTimeout(sourceRetryTimer);thumbnailCache.clear()
  busyModal('Account & sync','Signing out…')
  try{
   if(managed)await ensureDurable()
   await stopCloud()
   let revoked=false
   await cloudLock(async()=>{const record=await repo.authRecord();if(record)revoked=await cloudClient(record).signOut();await repo.setAuth(null)})
   cloudAuth=null;cloudDraft=null;cloudReview=null;await readCloud();announceAccount();endBusy();if(managed){app.hidden=true;await managed.signOut();return}resumeCloudScheduling();await cloudModal();notify(revoked?'Signed out. Local notes remain.':'Signed out locally. Server session revocation could not be confirmed.',null,revoked?'success':'pending')
  }catch(error){endBusy();resumeCloudScheduling();errorModal('Account & sync',error,'cloud')}
 }
 window.addEventListener('online',()=>{retryPendingSources();if(cloudActive()&&cloudPhase!=='auth'){cloudStatus('pending');cloudSchedule(80)}})
 window.addEventListener('offline',()=>{if(cloudActive())cloudStatus('offline')})
 window.addEventListener('focus',()=>{if(cloudActive()&&cloudPhase!=='auth')cloudSchedule(150)})
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&cloudActive()&&cloudPhase!=='auth')cloudSchedule(150)})
 cloudChannel?.addEventListener('message',()=>{if(!cloudAllowed()||!booted||operationBusy)return;void readCloud().then(()=>{if(cloudActive())cloudSchedule(120)}).catch(()=>{})})
 setInterval(()=>{if(document.visibilityState==='visible'&&cloudActive()&&cloudPhase!=='auth')cloudSchedule(0)},45000)
 document.addEventListener('submit',e=>{if(e.target.id==='source-form'||e.target.id==='moment-form'){e.preventDefault();if(!cloudApplying&&!operationBusy){if(e.target.id==='source-form')void commitSource();else commitMoment()}return}if(e.target.id==='quick-card-form'){e.preventDefault();if(!cloudApplying&&!operationBusy)void commitQuickCard();return}if(e.target.id==='cloud-auth-form'){void authSubmit(e);return}if(cloudApplying){e.preventDefault();return}if(e.target.id==='curation-form'){e.preventDefault();if(!operationBusy)commitCuration();return}if(!['tag-form','space-form','move-form'].includes(e.target.id))return;e.preventDefault();const n=activeNote();if(e.target.id==='tag-form')saveTags()
 else if(e.target.id==='space-form')commitSpace()
 else if(e.target.id==='move-form'&&n){const dest=$('move-select').value;closeModal();stateChange(M.moveSpace(store,n,dest),'Note moved to '+M.spaceById(store,dest).name)}});
 document.addEventListener('change',e=>{if(e.target.matches('[data-curation-id]')&&curationDraft){const id=e.target.dataset.curationId;if(e.target.checked)curationDraft.chosen.add(id);else curationDraft.chosen.delete(id);$('curation-count').textContent=curationDraft.chosen.size+' selected'}});
 document.addEventListener('input',e=>{
  if(e.target.id==='curation-search')renderCurationPicker();
  if(e.target.id==='space-name')e.target.setCustomValidity('');

  if(e.target.id==='quick-card-title'||e.target.id==='quick-card-body'){$('quick-card-body')?.setCustomValidity('')}else if(e.target.id==='note-title'&&mode==='edit'){updateActive({title:e.target.textContent.replace(/[\r\n]+/g,' ')},'title-input')}
  else if(e.target.id==='link-search'){linkCursor=0;renderLinkPicker()}
  else if(e.target.id==='search-input'){searchCursor=0;searchLimit=60;renderSearch()}
  else if(e.target.id==='space-name')e.target.setCustomValidity('');
  else if(e.target.id==='operation-confirm'){const b=$('operation-submit');if(b)b.disabled=!e.target.checked}
  else if(e.target.id==='accent-color'&&M.validHex(e.target.value)){store.settings.accent=e.target.value;applySettings();save()}
 });
 document.addEventListener('change',e=>{
  if(e.target.id==='accent-color')appearanceModal();else if(e.target.id==='source-provider-filter'){providerFilter=e.target.value;if(providerFilter!=='all')typeFilter='link';updateFilter();filterModal()}else if(e.target.id==='source-date-filter'){dateFilter=e.target.value;updateFilter();filterModal()}
 });
 document.addEventListener('paste',e=>{if(mode!=='edit'||!e.target.closest('#note-title'))return;e.preventDefault();const value=e.clipboardData?.getData('text/plain')||'';document.execCommand('insertText',false,value.replace(/\s+/g,' '))});
 document.addEventListener('drop',e=>{if(mode==='edit'&&e.target.closest('#note-title'))e.preventDefault()});
 document.addEventListener('click',e=>{
  const inlineLink=e.target.closest('#note-body [data-kano-note-link]');if(inlineLink&&mode==='read'&&!modal.open){e.preventDefault();openConnected(inlineLink.dataset.kanoNoteLink);return}
  const b=e.target.closest('[data-action]');if(!b){if(!pop.hidden&&!pop.contains(e.target))closePopover();return}
  if(!pop.hidden&&!pop.contains(b)&&b!==popAnchor)closePopover();const a=b.dataset.action,v=b.dataset.value,n=activeNote();
  if(operationBusy||cloudApplying)return;
  switch(a){
   case 'studio-advanced':closeModal();drawer=false;refreshShell();studioUI.open(false);break;
   case 'idea-studio':drawer=false;refreshShell();studioUI.open(false);break;
   case 'studio-item':closePopover();studioUI.open(true);break;
   case 'create-menu':createMenu(b);break;
   case 'item-menu':showItemMenu(b,b.dataset.id);break;
   case 'item-command':{const target=M.byId(store,b.dataset.id);if(!target)return;const anchor=popAnchor;closePopover();if(v==='item-menu-more'||v==='item-menu-back'){if(anchor?.isConnected)showItemMenu(anchor,target.id,null,v==='item-menu-more');break}if(target.museumCanvasDecor&&v==='open'){switchView('kanvas');if(!target.museumCanvas)kanvasUI.add([target.id]);if(target.museumCanvasDecor.kind==='legends')kanvasUI.legends.restore();kanvasUI.focusItem(target.id);break}if(target.museumCanvasDecor&&v==='item-edit'){const kind=target.museumCanvasDecor.kind;if(kind==='text')canvasText(target);else canvasDecor(kind,target);break}if(target.museumCanvasDecor&&v==='item-home')break;if(target.museumSession&&v==='open'){restoreCanvasSession(target);break}if(target.museumSession&&v==='item-edit'){editCanvasSession(target);break}if(v==='item-panel'){selectNote(target.id,false,false,true);break}if(v==='item-home'){const old=M.collection(target);if(old!=='library'){copyToLibrary(target);save();renderAll();notify('Copied to Library. Original stays here.');break}const next='knotes';M.update(target,{museumCollection:next});save();clearSelection();if(fullReader||panelOpen){panelOpen=false;fullReader=false;libraryExpanded=!splitPreference;mobileEditor=false;mode='read'}renderAll();notify(next==='knotes'?'Moved to K-notes':'Moved to Library',()=>{M.update(target,{museumCollection:old});save();renderAll()});break}if(v==='item-select'){toggleCard(target.id);break}if(v==='item-original'){const original=safeSource(target);if(original?.type==='link')window.open(original.url,'_blank','noopener,noreferrer');break}if(v==='favorite'){M.update(target,{favorite:!target.favorite});save();renderNav();renderList();notify(target.favorite?'Added to favorites':'Removed from favorites');break}if(v==='delete-one'){askDelete([target.id]);break}if(['archive','trash','restore'].includes(v)){const before={archived:target.archived,trashed:target.trashed};M.update(target,v==='restore'?{archived:false,trashed:false}:v==='archive'?{archived:true}:{trashed:true});save();renderAll();notify(v==='restore'?'Item restored':v==='archive'?'Item archived':'Item moved to Trash',()=>{M.update(target,before);save();renderAll()});break}selectNote(target.id,v==='item-edit');if(v==='item-edit'||v==='open')break;const command=document.createElement('button');command.dataset.action=v;command.hidden=true;app.append(command);command.click();command.remove();break}
   case 'new':closePopover();newNote();break;
   case 'new-card':quickCardModal();break;
   case 'source-menu':menu(b,[{icon:'Link2',label:'Save a link',action:'source-new',value:'link'},{icon:'ImagePlus',label:'Upload image or GIF',action:'source-new',value:'image'},{icon:'FileText',label:'Upload PDF',action:'source-new',value:'pdf'}]);break;
   case 'source-new':sourceCapture(v);break;
   case 'source-play':if(n)playSource(n,v);break;
   case 'reflection-jump':if(n&&M.active(n)){if(mode==='read')setMode('edit');doc.querySelector('.reflection-pane')?.scrollIntoView({block:'start',behavior:'instant'});currentSession()?.focus('end')}break;
   case 'source-pdf':if(n)downloadSourcePDF(n);break;
   case 'source-settings':sourceSettings();break;
   case 'source-settings-save':saveSourceSettings();break;
   case 'reflection-prompts':reflectionPrompts();break;
   case 'reflection-write':closeModal();if(n&&M.active(n)){setMode('edit');currentSession()?.focus('end')}break;
   case 'source-enrich':if(n&&M.active(n))void enrichSource(n,true);break;
   case 'source-hide-preview':if(n&&M.active(n)){const s=safeSource(n);if(s?.type==='link'){const {author,...rest}=s;previewChanged(n,{museumSource:{...rest,preview:'manual'},museumPreview:{version:1,url:s.url,status:'disabled',titlePolicy:previewFor(n)?.titlePolicy||'manual'}})}}break;
   case 'moment-add':momentModal();break;
   case 'moment-remove':if(n&&M.active(n)){const s=safeSource(n);if(s?.type==='link'){M.update(n,{museumSource:{...s,moments:s.moments.filter(m=>m.id!==b.dataset.id)}});save();refreshSourceMoments(n);renderList();notify('Moment removed')}}break;
   case 'library-expand':splitPreference=libraryExpanded;try{sessionStorage.setItem('kano-layout',splitPreference?'split':'museum')}catch{}fullReader=false;libraryExpanded=!libraryExpanded;inspectorOpen=false;focusMode=false;if(libraryExpanded){mode='read';void flushSave()}renderAll();document.querySelector('.gallery-toggle')?.focus({preventScroll:true});break;
   case 'edit-card':if(n&&M.itemType(n)==='card')quickCardModal(n);break;
   case 'convert-card':if(n&&M.itemType(n)==='card'&&M.active(n)){closePopover();typeFilter='all';M.update(n,{itemType:'document'});save();renderAll();notify('Converted to document. Content and connections kept.')}break;
   case 'type-filter':if(ITEM_TYPES.some(t=>t[0]===v)){typeFilter=v;if(v!=='all'&&v!=='link')providerFilter='all';updateFilter();$('library-facets').querySelector('[data-value="'+v+'"]')?.focus({preventScroll:true})}break;
   case 'view':switchView(v);break;
   case 'canvas-pick':closePopover();canvasPicker();break;
   case 'canvas-create':closePopover();canvasCreate();break;
   case 'canvas-session':closePopover();saveCanvasSession();break;
   case 'canvas-legends':closePopover();kanvasUI.legends.toggle();break;
   case 'canvas-legends-reset':closePopover();kanvasUI.legends.reset();break;
   case 'klibrary-toggle':klibraryExpanded=!klibraryExpanded;if(view==='klibrary'&&!klibraryExpanded)switchView('kanvas');else renderNav();break;
   case 'direct-link':{const n=M.byId(store,b.dataset.id),src=n&&safeSource(n);if(src?.type==='link')window.open(src.url,'_blank','noopener,noreferrer');break}
   case 'open-session':restoreCanvasSession(M.byId(store,b.dataset.id));break;
   case 'tag-facet':if(tagFilters.has(v))tagFilters.delete(v);else tagFilters.add(v);updateFilter();break;
   case 'open':if(b.dataset.id===ignoreCardId&&performance.now()<ignoreCardClickUntil){ignoreCardClickUntil=0;ignoreCardId=null;break}if(selecting||e.ctrlKey||e.metaKey||e.shiftKey)toggleCard(b.dataset.id);else {const n=M.byId(store,b.dataset.id);if(n?.museumSession)restoreCanvasSession(n);else if(n?.museumCanvasDecor){switchView('kanvas');if(!n.museumCanvas)kanvasUI.add([n.id]);if(n.museumCanvasDecor.kind==='legends')kanvasUI.legends.restore();kanvasUI.focusItem(n.id)}else selectNote(b.dataset.id)}break;
   case 'search':searchModal();break;
   case 'search-knotes':searchModal('','knotes');break;
   case 'knote-favorites':switchView(view==='knotes-favorites'?'knotes':'knotes-favorites');break;
   case 'search-more':{searchLimit+=60;renderSearch();$('search-input')?.focus({preventScroll:true});break}
   case 'search-open':{const target=M.byId(store,b.dataset.id);if(target){closeModal();switchView(homeView(target));selectNote(target.id)}break}
   case 'tag-search':searchModal(v||'');break;
   case 'toggle-mode':setMode(mode==='edit'?'read':'edit');break;
   case 'favorite':if(n){const value=!n.favorite;M.update(n,{favorite:value});save();renderNav();renderList();renderToolbar(n);notify(value?'Added to favorites':'Removed from favorites')}break;
   case 'sidebar':if(innerWidth<=760)drawer=!drawer;else{sidebarCollapsed=!sidebarCollapsed;store.settings.sidebar=sidebarCollapsed;save()}refreshShell();break;
   case 'close-drawer':drawer=false;refreshShell();break;
   case 'back':browseBack();break;
   case 'focus':focusMode=!focusMode;if(focusMode){mobileEditor=true;inspectorOpen=false}refreshShell();renderToolbar(n);break;
   case 'inspector':inspectorOpen=!inspectorOpen;refreshShell();renderInspector();renderToolbar(n);break;
   case 'heading':$(b.dataset.id)?.scrollIntoView({behavior:'auto',block:'start'});break;
   case 'jump-space':switchView(b.dataset.id==='inbox'?(splitPreference?'inbox':n?homeView(n):'all'):'space:'+b.dataset.id);break;
   case 'show-more-notes':{const scroll=$('note-list').scrollTop;listLimit+=LIST_BATCH;renderList();$('note-list').scrollTop=scroll;$('note-list').querySelector('[data-action=show-more-notes]')?.focus({preventScroll:true});break}
   case 'layout':store.settings.layout=store.settings.layout==='grid'?'list':'grid';save();renderList();break;
   case 'select-mode':if(selecting)clearSelection();else selecting=true;renderList();break;
   case 'selection-cancel':clearSelection();renderList();break;
   case 'select-all':{const all=visibleNotes();if(multiIds.size===all.length)multiIds.clear();else all.forEach(n=>multiIds.add(n.id));renderList();break}
   case 'tag-filter':filterModal();break;
   case 'filter-toggle':if(tagFilters.has(v))tagFilters.delete(v);else tagFilters.add(v);updateFilter();filterModal();break;
   case 'filter-remove':tagFilters.delete(v);updateFilter();break;
   case 'source-filter-reset':if(v==='provider')providerFilter='all';else dateFilter='all';updateFilter();break;
   case 'filter-clear':scopeSearch='';$('library-search').value='';typeFilter='all';tagFilters.clear();resetSourceFilters();updateFilter();if(modal.open)closeModal();break;
   case 'bulk-restore':bulkUpdate({archived:false,trashed:false},'restored');break;
   case 'bulk-trash':bulkUpdate({trashed:true},'moved to Trash');break;
   case 'bulk-archive':bulkUpdate({archived:true},'archived');break;
   case 'bulk-home':{const targets=[...multiIds].map(id=>M.byId(store,id));if(!['knotes','library'].includes(v)||!targets.length||targets.some(n=>!n||n.museumSession||n.museumCanvasDecor||v==='knotes'&&(n.daily||M.itemType(n)!=='document')))break;const prev=targets.map(n=>[n,M.collection(n)]);if(v==='library'){targets.forEach(copyToLibrary);clearSelection();save();renderAll();notify('Copied to Library');break}targets.forEach(n=>M.update(n,{museumCollection:v}));clearSelection();save();renderAll();notify(targets.length+' items moved to '+(v==='knotes'?'K-notes':'Library'),()=>{for(const [n,old] of prev)if(M.byId(store,n.id)===n)M.update(n,{museumCollection:old});save();renderAll()});break}
   case 'bulk-favorite':bulkUpdate({favorite:true},'added to Favorites');break;
   case 'bulk-move':openModal(modalHead('Move selected notes')+'<div class="modal-body"><div class="field"><label for="bulk-destination">Destination</label><select id="bulk-destination">'+destinationOptions('inbox')+'</select></div><div class="modal-actions"><button class="secondary" data-action="close-modal">Cancel</button><button class="primary" data-action="bulk-move-confirm">Move notes</button></div></div>','Move selected notes');break;
   case 'bulk-move-confirm':{const dest=$('bulk-destination').value;closeModal();bulkUpdate(n=>M.moveSpace(store,n,dest),'moved');break}
   case 'bulk-delete':askDelete([...multiIds]);break;
   case 'delete-one':closePopover();if(n)askDelete([n.id]);break;
   case 'delete-confirm':if($('operation-confirm')?.checked)deleteNotes();break;
   case 'space-command':closePopover();switchView(b.dataset.id);if(v==='space-library')curationModal('library');else if(v==='space-knotes')curationModal('knotes');else if(v==='space-child')spaceModal(currentSpace().id);else if(v==='space-edit')spaceModal(null,currentSpace());else if(v==='space-delete')askSpaceDelete();break;
   case 'space-options':menu(b,[{icon:'LibraryBig',label:'Add from Library',action:'space-library'},{icon:'FileText',label:'Add from K-notes',action:'space-knotes'},{icon:'Plus',label:'Create subspace',action:'space-child'},{icon:'PencilLine',label:'Rename or move space',action:'space-edit'},'divider',{icon:'Trash2',label:'Delete space',action:'space-delete',danger:true}]);break;
   case 'space-tree-toggle':if(collapsedSpaces.has(b.dataset.id))collapsedSpaces.delete(b.dataset.id);else collapsedSpaces.add(b.dataset.id);renderNav();break;
   case 'space-child-direct':closePopover();spaceModal(b.dataset.id);break;
   case 'space-knotes':closePopover();curationModal('knotes');break;
   case 'space-child':closePopover();if(currentSpace())spaceModal(currentSpace().id);break;
   case 'space-edit':closePopover();if(currentSpace())spaceModal(null,currentSpace());break;
   case 'space-library':closePopover();curationModal('library');break;
   case 'memberships':closePopover();curationModal('memberships');break;
   case 'bulk-memberships':curationModal('bulk',[...multiIds]);break;
   case 'space-remove-item':closePopover();if(currentSpace()&&n)stateChange(M.removeSpace(store,n,currentSpace().id),'Item removed from space');break;
   case 'connect-items':closePopover();curationModal('connection');break;
   case 'connection-remove':removeConnection(b.dataset.id);break;
   case 'space-delete':closePopover();askSpaceDelete();break;
   case 'space-delete-keep':deleteSpace(false);break;
   case 'space-delete-trash':deleteSpace(true);break;
   case 'sort':menu(b,[{icon:'Clock',label:'Last edited',action:'sort-value',value:'updated',active:store.settings.sort==='updated'},{icon:'Calendar',label:'Date created',action:'sort-value',value:'created',active:store.settings.sort==='created'},{icon:'AlignLeft',label:'Title A–Z',action:'sort-value',value:'title',active:store.settings.sort==='title'}]);break;
   case 'sort-value':store.settings.sort=v;save();closePopover();renderList();break;
   case 'more':if(n){if(splitPreference)menu(b,itemActions(n));else showItemMenu(b,n.id);}break;
   case 'table-csv':closePopover();tableUI.exportCSV();break;
   case 'table-create':closePopover();tableUI.createPicker();break;
   case 'note-link':linkPicker();break;
   case 'link-insert':commitNoteLink(b.dataset.id);break;
   case 'link-remove':commitNoteLink(null);break;
   case 'connections':closePopover();connectionsModal();break;
   case 'connections-list':connectionsModal('list');break;
   case 'connections-map':connectionsModal('map');break;
   case 'connection-open':openConnected(b.dataset.id);break;
   case 'connection-panel':openConnected(b.dataset.id,true);break;
   case 'connection-undo':if(connectionUndo?.id===selected){const change=connectionUndo;connectionUndo=null;change.apply();renderAll();connectionsModal();notify('Connection change undone')}break;
   case 'connection-back':returnConnected();break;
   case 'collab-owner':void collabOwner();break;
   case 'collab-inbox':void collabInbox();break;
   case 'collab-invite':void collabInvite();break;
   case 'collab-owner-open':if(collabReview?.ready)void openLive({ownerId:collabReview.ownerId,noteId:collabReview.id});break;
   case 'collab-open':if(collabRows[Number(v)]?.accepted)void openLive(collabRows[Number(v)]);break;
   case 'collab-accept':void collabManage('accept',b.dataset.id,false);break;
   case 'collab-leave':void collabManage('remove',b.dataset.id,false);break;
   case 'collab-remove-owner':void collabManage('remove',b.dataset.id,true);break;
   case 'collab-recover':{const d=collabDrafts[Number(v)];if(d)void openLive(d.target,d);break}
   case 'collab-draft-export':{const d=collabDrafts[Number(v)];if(d)exportLive(d.local);break}
   case 'collab-draft-delete':{const d=collabDrafts[Number(v)];if(d&&confirm('Permanently delete this local recovery draft?')){try{localStorage.removeItem(d.key);void collabInbox()}catch{notify('Could not delete draft',null,'error')}}break}
   case 'collab-toggle':if(live){liveEditable(live,!live.edit);if(live.edit)live.editor.focus('end')}break;
   case 'collab-format':if(live?.edit)live.editor.format(v);break;
   case 'collab-undo':if(live?.edit)live.editor.undo();break;
   case 'collab-redo':if(live?.edit)live.editor.redo();break;
   case 'collab-export-live':if(live&&(!live.blocked||dirty(live)))exportLive(live.local);break;
   case 'collab-use-latest':resolveLive(true);break;
   case 'collab-keep-draft':resolveLive(false);break;
   case 'share':void shareModal();break;
   case 'share-create':void createShare();break;
   case 'share-copy':void copyShare();break;
   case 'share-revoke':void revokeShare(b.dataset.id);break;
   case 'share-list':void showSharedLinks();break;
   case 'move':moveModal();break;
   case 'tags':tagsModal();break;
   case 'archive':closePopover();stateChange({archived:true},'Note archived');break;
   case 'trash':closePopover();stateChange({trashed:true},'Note moved to trash');break;
   case 'restore':closePopover();stateChange({archived:false,trashed:false},'Note restored');break;
   case 'export':closePopover();exportNote();break;
   case 'settings':drawer=false;refreshShell();appearanceModal();break;
   case 'accent':if(M.validHex(v)){store.settings.accent=v;applySettings();save();appearanceModal()}break;
   case 'theme':store.settings.appearance=v;applySettings();save();appearanceModal();break;
   case 'font':store.settings.font=v;applySettings();save();appearanceModal();resizeFields();break;
   case 'size':store.settings.size=Math.min(21,Math.max(14,store.settings.size+Number(v)));applySettings();save();appearanceModal();resizeFields();break;
   case 'space':spaceModal();break;
   case 'tag-add':addTag();break;
   case 'tag-save':saveTags();break;
   case 'tag-toggle':if(tagDraft){if(tagDraft.selected.has(v))tagDraft.selected.delete(v);else tagDraft.selected.add(v);renderTagPicker()}break;
   case 'tag-palette':if(tagDraft){tagDraft.paletteKey=tagDraft.paletteKey===v?null:v;renderTagPicker();const target=[...$('tag-options').querySelectorAll('[data-action=tag-palette]')].find(x=>x.dataset.value===v);target?.focus({preventScroll:true})}break;
   case 'tag-preset':if(tagDraft&&M.presetTagColor(v)){const key=tagDraft.paletteKey,t=tagDraft.library.find(t=>t.key===key);if(t){t.color=v;tagDraft.paletteKey=null;renderTagPicker();[...$('tag-options').querySelectorAll('[data-action=tag-palette]')].find(x=>x.dataset.value===key)?.focus({preventScroll:true})}}break;
   case 'tour':{tourFormat=false;tourChecked=false;tourMoved=false;tourConnected=false;const prior=!splitPreference?readGuide():null;if(prior!==null)startGuide(prior);else tourModal(0);break}
   case 'guide-show':guideShow();break;
   case 'guide-next':advanceGuide(1);break;
   case 'guide-prev':advanceGuide(-1);break;
   case 'guide-pause':pauseGuide();break;
   case 'guide-skip':finishGuide();break;
   case 'tour-next':tourModal(Math.min(TOUR_LENGTH-1,tourStep+1));break;
   case 'tour-prev':tourModal(Math.max(0,tourStep-1));break;
   case 'tour-format':tourFormat=!tourFormat;tourModal(tourStep);break;
   case 'tour-move':tourMoved=!tourMoved;tourModal(tourStep);break;
   case 'tour-link':tourConnected=!tourConnected;tourModal(tourStep);break;
   case 'tour-check':tourChecked=!tourChecked;tourModal(tourStep);break;
   case 'tour-skip':case 'tour-finish':finishTour();break;
   case 'import':chooseImport();break;
   case 'import-commit':void commitImport();break;
   case 'export-word':closePopover();void exportOne('word');break;
   case 'export-package':closePopover();void exportOne('markdown');break;
   case 'export-library':closePopover();exportLibrary();break;
   case 'export-library-commit':void exportLibraryCommit();break;
   case 'close-modal':closeModal();break;
   case 'format':format(v);break;
   case 'attachment':chooseAttachment();break;
   case 'versions':closePopover();void versionsModal();break;
   case 'version-restore':void restoreVersion(b.dataset.id);break;
   case 'storage':void storageModal();break;
   case 'cloud':void cloudModal();break;
   case 'cloud-connect':cloudDraft=null;authModal(false);break;
   case 'cloud-connect-again':authModal(!!cloudDraft?.demo);break;
   case 'cloud-demo':cloudDraft=null;authModal(true);break;
   case 'cloud-reauth':authModal(!!cloudAuth?.config.demo,true);break;
   case 'cloud-review':void reviewCloud();break;
   case 'cloud-choose-cloud':chooseCloud('cloud');break;
   case 'cloud-choose-merge':chooseCloud('merge');break;
   case 'cloud-attach':void attachCloud();break;
   case 'cloud-usage':void cloudUsage();break;
   case 'cloud-now':cloudStatus('pending');cloudSchedule(1);break;
   case 'cloud-pause':void pauseCloud(true);break;
   case 'cloud-resume':void pauseCloud(false);break;
   case 'profile':if(managed){closeModal();void managed.openProfile()}break;
   case 'cloud-signout':confirmAction('Sign out',managed?'<p class="modal-copy">Your notes are saved in this account’s local workspace, but hidden until you sign in again. Unsynced notes remain on this device. An internet connection is needed to sign in again. Shared links remain active.</p>':'<p class="modal-copy">Your local notes remain available on this device after sign-out. Use a separate browser profile on shared devices. Your cloud copy, invitations, accepted collaborations and active share links remain in your account. Revoke links first if you want to stop access.</p>','cloud-signout-confirm','Sign out','cloud');break;
   case 'cloud-signout-confirm':void signOutCloud();break;
   case 'offline':offlineModal();break;
   case 'pwa-install':void pwaAction('install');break;
   case 'pwa-check':void pwaAction('check');break;
   case 'pwa-repair':void pwaAction('repair');break;
   case 'pwa-apply':void pwaAction('apply');break;
   case 'backup':restoreCandidate=null;void backupModal();break;
   case 'backup-create':void createBackup();break;
   case 'backup-choose':chooseBackup();break;
   case 'backup-restore':void restoreBackup();break;
   case 'backup-undo':confirmAction('Undo last restore','<p class="modal-copy">Swap this workspace with the previous recovery point. Your current saved workspace becomes the new recovery point.</p>','backup-undo-apply','Restore previous workspace','backup');break;
   case 'backup-undo-apply':void restoreBackup(true);break;
   case 'backup-discard':confirmAction('Discard recovery point','<p class="modal-copy">This removes the previous recovery point, not your current notes. This action is permanent.</p>','backup-discard-apply','Discard recovery point','backup');break;
   case 'backup-discard-apply':void discardRecovery();break;
   case 'persist':void requestPersistence();break;
   case 'cleanup-review':void cleanupReview();break;
   case 'cleanup-apply':void cleanupApply();break;
   case 'retry-save':void flushSave();break;
   case 'save-help':saveHelp();break;
   case 'edit-undo':stepHistory('undo');break;
   case 'edit-redo':stepHistory('redo');break;
   case 'dismiss':toast.hidden=true;undo=null;break;
   case 'undo':if(undo){const fn=undo;undo=null;toast.hidden=true;fn();notify('Action undone')}break;
  }
 });
 document.addEventListener('beforeinput',e=>{
  if(mode!=='edit'||e.isComposing||e.target.id!=='note-title')return;
  if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){if(e.cancelable){e.preventDefault();stepHistory(e.inputType==='historyUndo'?'undo':'redo')}return}
  if(e.inputType==='insertParagraph'&&e.cancelable){e.preventDefault();currentSession()?.focus('start')}
 });
 document.addEventListener('keydown',e=>{if(e.defaultPrevented)return;
  if(live){if(e.target.id==='collab-title'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();live.editor.focus('start')}return}
  if(operationBusy||cloudApplying){if(e.key==='Escape'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'))e.preventDefault();return}
  if(mode==='read'&&e.key==='Enter'&&e.target.closest('#note-body [data-kano-note-link]')&&!modal.open){e.preventDefault();openConnected(e.target.closest('[data-kano-note-link]').dataset.kanoNoteLink);return}
  if(modal.open&&e.target.id==='link-search'&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){e.preventDefault();const r=linkCandidates();if(!r.length)return;if(e.key==='Enter')commitNoteLink(r[linkCursor]?.id||r[0].id);else{linkCursor=(linkCursor+(e.key==='ArrowDown'?1:-1)+r.length)%r.length;renderLinkPicker();$('link-results')?.querySelector('.keyboard-active')?.scrollIntoView({block:'nearest'})}return}
  if(!modal.open&&mode==='edit'&&(e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();linkPicker();return}
  if(e.key==='Enter'&&e.target.id==='new-tag'){e.preventDefault();addTag();return}
  if(mode==='edit'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target.id==='note-title'){e.preventDefault();currentSession()?.focus('start');return}
  if(mode==='edit'&&!modal.open&&(e.ctrlKey||e.metaKey)&&!e.altKey&&e.target.id==='note-title'&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();stepHistory(e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo');return}
  if(!pop.hidden&&pop.contains(document.activeElement)&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();const buttons=[...pop.querySelectorAll('button')];const i=buttons.indexOf(document.activeElement);buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();return}if(!modal.open&&!splitPreference&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')&&(e.target=== $('collection')||e.target.closest('.space-tree-row .nav-item'))){e.preventDefault();const target=e.target,r=target.getBoundingClientRect();target.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+18,clientY:r.top+18}));return}if(!modal.open&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')&&e.target.closest('.note-card')){e.preventDefault();const card=e.target.closest('.note-card');showItemMenu(card,card.dataset.id);return}if(e.key==='Escape'){if(selecting&&!modal.open&&pop.hidden){clearSelection();renderList();return}if(!pop.hidden){e.preventDefault();const anchor=popAnchor;closePopover();anchor?.focus({preventScroll:true});return}if(!modal.open){if(drawer){drawer=false;refreshShell();document.querySelector('.mobile-nav [data-action=sidebar]')?.focus({preventScroll:true})}else if(focusMode){focusMode=false;refreshShell();renderToolbar(activeNote())}}}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchModal()}
  if(e.altKey&&e.key.toLowerCase()==='n'&&!modal.open){e.preventDefault();if(e.shiftKey&&view!=='today')quickCardModal();else newNote()}
  if(modal.open&&$('search-input')&&['ArrowDown','ArrowUp','Enter'].includes(e.key)&&document.activeElement===$('search-input')){e.preventDefault();const r=searchMatches;if(!r.length)return;if(e.key==='Enter'){const target=r[searchCursor]||r[0];closeModal();switchView(homeView(target));selectNote(target.id)}else{searchCursor=(searchCursor+(e.key==='ArrowDown'?1:-1)+r.length)%r.length;renderSearch();$('search-results')?.querySelector('.keyboard-active')?.scrollIntoView({block:'nearest'})}}
 });
 window.addEventListener('resize',()=>{closePopover();if(innerWidth>760)drawer=false;refreshShell();syncSourceDisclosure();resizeFields()});
 window.addEventListener('hashchange',()=>{if(new URLSearchParams(location.hash.slice(1)).has('kano_share'))void flushSave().then(()=>location.reload())});
 document.addEventListener('change',e=>{if(e.target.matches('[data-collab-role]'))void collabManage('role',e.target.dataset.collabRole,true,e.target.value)});
 window.addEventListener('online',()=>{if(live)liveSchedule(live,0)});
 document.addEventListener('visibilitychange',()=>{if(live&&!document.hidden)liveSchedule(live,0)});
 window.addEventListener('beforeunload',e=>{if(live&&!liveDraft(live)||booted&&['pending','error','conflict'].includes(saveState)){e.preventDefault();e.returnValue=''}});
 managed?.registerGuard(async()=>{await stopCloud();await flushSave()});
 // Hold-to-select without suppressing native gestures inside the writing surface.
 let suppressHoldClick=false;document.addEventListener('click',e=>{if(suppressHoldClick){suppressHoldClick=false;e.preventDefault();e.stopImmediatePropagation()}},{capture:true});
 function cancelPress(){if(press){clearTimeout(press.timer);press=null}}
 document.addEventListener('pointerdown',e=>{suppressHoldClick=false;const card=e.target.closest('.note-card');if(e.button!==0||operationBusy||cloudApplying)return;if(!card){const zone=!splitPreference&&e.pointerType==='touch'&&(e.target.closest('.space-tree-row .nav-item')||e.target.closest('#collection')&&!e.target.closest('button,input,select')&&$('collection'));if(zone){cancelPress();press={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{press=null;suppressHoldClick=true;zone.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:e.clientX,clientY:e.clientY}))},520)}}return}cancelPress();ignoreCardClickUntil=0;ignoreCardId=null;const id=card.dataset.id;press={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{press=null;ignoreCardId=id;ignoreCardClickUntil=performance.now()+750;window.getSelection()?.removeAllRanges();if(splitPreference)toggleCard(id);else if(card.isConnected){suppressHoldClick=true;showItemMenu(card,id,{x:e.clientX,y:e.clientY})}},480)}});
 document.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)cancelPress()},{passive:true});
 for(const type of ['pointerup','pointercancel','scroll'])document.addEventListener(type,cancelPress,{capture:true,passive:true});
 document.addEventListener('contextmenu',e=>{if(e.target.closest('[contenteditable=true],input,textarea,.tiptap'))return;const card=e.target.closest('.museum-item')?.querySelector('.note-card');if(card){e.preventDefault();cancelPress();if(suppressHoldClick&&!pop.hidden)return;showItemMenu(card,card.dataset.id,{x:e.clientX,y:e.clientY});return}const space=e.target.closest('.space-tree-row .nav-item');if(space){e.preventDefault();menu(space,[{icon:'Folder',label:'Open space',action:'view',value:space.dataset.value},...['space-library','space-knotes','space-child','space-edit','space-delete'].map((a,i)=>({icon:['LibraryBig','FileText','Plus','PencilLine','Trash2'][i],label:['Add from Library','Add from K-notes','Create subspace','Rename or move space','Delete space'][i],action:'space-command',id:space.dataset.value,value:a,danger:i===4}))],{x:e.clientX,y:e.clientY});return}if(!splitPreference&&e.target.closest('#collection')&&!e.target.closest('button,input,select,.popover')){e.preventDefault();blankMenu({x:e.clientX,y:e.clientY});return}if(e.target.closest('button,.popover'))e.preventDefault()});
 const readerDivider=$('reader-divider');
 function resizeReader(width){panelWidth=Math.round(Math.max(260,Math.min(Math.min(720,innerWidth-390),width)));app.style.setProperty('--reader-list-width',panelWidth+'px');readerDivider.setAttribute('aria-valuenow',String(panelWidth));try{localStorage.setItem('kano-panel-width',String(panelWidth))}catch{}}
 readerDivider.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();readerDivider.setPointerCapture(e.pointerId);readerDivider.classList.add('dragging');const start=e.clientX,width=panelWidth;const move=ev=>resizeReader(width+ev.clientX-start);const end=()=>{readerDivider.classList.remove('dragging');readerDivider.removeEventListener('pointermove',move);readerDivider.removeEventListener('lostpointercapture',end)};readerDivider.addEventListener('pointermove',move);readerDivider.addEventListener('lostpointercapture',end)})
 readerDivider.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();resizeReader(e.key==='Home'?260:e.key==='End'?720:panelWidth+(e.key==='ArrowRight'?24:-24))}})
 window.addEventListener('popstate',e=>{if(!booted||!e.state?.kanoMuseum||operationBusy||cloudApplying)return;restoringRoute=true;try{closePopover();if(modal.open)closeModal();const state=e.state,v=state.view;switchView(v.startsWith('space:')&&!M.liveSpaces(store).some(s=>s.id===v.slice(6))?'all':v);if(state.reader&&M.byId(store,state.id)&&!M.byId(store,state.id).deleted)selectNote(state.id,false,false,!!state.panel)}finally{restoringRoute=false}});
 listScroller.addEventListener('scroll',()=>{
  const y=listScroller.scrollTop;
  if(browseRestoring||fullReader||!listScroller.clientHeight){priorScroll=y;return}
  if(innerWidth<=760&&!splitPreference&&!writingView(view)){
   if(y<24||y<priorScroll-12)setFacetsTucked(false);
   else if(y>80&&y>priorScroll+12)setFacetsTucked(true);
  }else setFacetsTucked(false);
  priorScroll=y;
 },{passive:true});
 // User interaction always has priority over a pending programmatic restoration.
 for(const event of ['wheel','touchstart','pointerdown','keydown'])listScroller.addEventListener(event,()=>{if(browseRestoring)stopBrowseRestore()},{passive:true});
 $('library-search').addEventListener('input',e=>{stopBrowseRestore();scopeSearch=e.target.value;listLimit=LIST_BATCH;clearSelection();renderList();$('note-list').scrollTop=0});
 
 // A short, deliberate swipe beginning just inside the left edge of the library opens navigation.
 let edge=null;
 app.addEventListener('touchstart',e=>{const t=e.touches[0];edge=innerWidth<=760&&!mobileEditor&&!drawer&&!selecting&&t&&t.clientX>=8&&t.clientX<=30&&e.touches.length===1&&!modal.open?{x:t.clientX,y:t.clientY}:null},{passive:true});
 app.addEventListener('touchend',e=>{if(!edge)return;const t=e.changedTouches[0];if(t&&t.clientX-edge.x>75&&Math.abs(t.clientY-edge.y)<42){drawer=true;refreshShell()}edge=null},{passive:true});
 app.addEventListener('touchcancel',()=>{edge=null},{passive:true});
 const root=document.documentElement;let viewportFrame=0,viewportMax=0,viewportWidth=0;
 function keepCaretVisible(){
  if(!app.classList.contains('keyboard-open')||mode!=='edit')return;
  const scroll=$('document-scroll'),sel=window.getSelection(),active=document.activeElement;
  if(!scroll||!active?.closest('#document')||!active.isContentEditable)return;
  const range=sel?.rangeCount&&sel.getRangeAt(0);let rect=range&&range.getBoundingClientRect();
  if(!rect||(!rect.height&&!rect.width)){const node=range?.startContainer;const block=node?.nodeType===1?node:node?.parentElement;rect=(block?.closest('p,li,h1,h2,h3,blockquote,pre')|| (active.id==='note-title'?active:null))?.getBoundingClientRect()}
  if(!rect)return;const bounds=scroll.getBoundingClientRect(),margin=18;
  if(rect.bottom>bounds.bottom-margin)scroll.scrollTop+=rect.bottom-bounds.bottom+margin;
  else if(rect.top<bounds.top+margin)scroll.scrollTop-=bounds.top+margin-rect.top;
 }
 function updateViewport(){
  cancelAnimationFrame(viewportFrame);viewportFrame=requestAnimationFrame(()=>{
   const vv=window.visualViewport,phone=innerWidth<=760;
   if(!phone||!vv||Math.abs(vv.scale-1)>.02){root.style.removeProperty('--kano-vh');root.style.removeProperty('--kano-vtop');app.classList.remove('keyboard-open');return}
   if(viewportWidth!==innerWidth){viewportWidth=innerWidth;viewportMax=0}
   viewportMax=Math.max(viewportMax,vv.height,innerHeight);
   root.style.setProperty('--kano-vh',vv.height+'px');root.style.setProperty('--kano-vtop',vv.offsetTop+'px');
   const writing=mobileEditor&&mode==='edit'&&document.activeElement?.isContentEditable&&document.activeElement.closest('#document');
   const open=mobileEditor&&mode==='edit'&&viewportMax-vv.height>100&&(!!writing||app.classList.contains('keyboard-open'));app.classList.toggle('keyboard-open',open);
   if(open)keepCaretVisible();
  })
 }
 window.visualViewport?.addEventListener('resize',updateViewport);window.visualViewport?.addEventListener('scroll',updateViewport);window.addEventListener('resize',updateViewport);
 document.addEventListener('focusin',updateViewport);document.addEventListener('focusout',()=>setTimeout(updateViewport,90));
 document.addEventListener('input',e=>{if(e.target.closest('#document'))requestAnimationFrame(keepCaretVisible)});
 const tableUI=createTableUI({C,escape,icon,hydrate,openModal,modalHead,closeModal,notify,note:activeNote,notes:()=>store?.notes||[],title:M.title,blocked:()=>operationBusy||cloudApplying||storageBlocked,open:openConnected,download:downloadTransfer,create:(title,museumTable)=>{clearSelection();typeFilter='all';tagFilters.clear();resetSourceFilters();const space=view.startsWith('space:')?view.slice(6):'inbox';if(!['kanvas','klibrary'].includes(view)&&!view.startsWith('space:')&&view!=='inbox')view='all';const n=M.create(store,space,{itemType:'document',museumTable,title,document:C.emptyDocument(),plain:''});placeCreated(n);focusMode=false;save();selectNote(n.id,false);notify('Table created')},rename:title=>{const n=activeNote();if(n&&title){M.update(n,{title});save();renderAll()}},commit:next=>{const n=activeNote();if(!n?.museumTable)return;const scrolls=[...doc.querySelectorAll('.table-scroll,.planner-board,.calendar-scroll')].map(el=>el.scrollLeft);M.update(n,{museumTable:next});save();renderNav();renderList();renderDocument(true);refreshShell();updateViewport();doc.querySelectorAll('.table-scroll,.planner-board,.calendar-scroll').forEach((el,i)=>el.scrollLeft=scrolls[i]||0)}})
 const studioUI=createStudioUI({C,escape,icon,hydrate,openModal,modalHead,closeModal,notify,notes:()=>store?.notes||[],spaces:()=>M.liveSpaces(store),day:()=>M.localDate(),current:activeNote,surface:()=>null,onPage:open=>{app.classList.toggle('studio-page-open',open);drawer=false;renderNav();refreshShell();if(open)void flushSave()},blocked:()=>operationBusy||cloudApplying||storageBlocked,open:openConnected,
  connect:(a,b)=>{const n=M.byId(store,a),other=M.byId(store,b);if(!M.active(n)||!M.active(other)||a===b)return false;const old=n.museumConnections||[];if(old.some(c=>c.targetId===b))return false;const next=[...old,{targetId:b,kind:'related'}];if(!C.validConnections(next,a)){notify('This item has reached the connection limit',null,'error');return false}M.update(n,{museumConnections:next});save();renderAll();notify('Connection saved',()=>{const current=M.byId(store,a);if(!M.active(current))return;const relation=current.museumConnections?.find(c=>c.targetId===b);if(relation?.kind==='related'&&!relation.context){M.update(current,{museumConnections:current.museumConnections.filter(c=>c.targetId!==b)});save();renderAll()}});return true},
  create:(title,document)=>{try{C.validateDocument(document);clearSelection();typeFilter='all';tagFilters.clear();resetSourceFilters();view='all';focusMode=false;inspectorOpen=false;const n=M.create(store,'inbox',{itemType:'document',title,document,plain:C.plainText(document),body:C.markdown(document)});save();closeModal();selectNote(n.id,true);notify('Reflection created')}catch(error){notify(error.message||'Could not create reflection',null,'error')}}})
 const kanvasUI=createKanvasUI({C,page:$('kanvas-page'),notes:()=>store?.notes||[],active:M.active,title:M.title,type:canvasType,preview:sourceCardPreview,escape,icon,hydrate,thumbnails:loadSourceThumbnails,
  blocked:()=>operationBusy||cloudApplying||storageBlocked||canvasRefreshing||assetBusy,
  patch:changes=>{
   if(operationBusy||cloudApplying||storageBlocked||canvasRefreshing||assetBusy)return false;
   for(const [id,p,d,value] of changes){const n=M.byId(store,id);if(!n||n.deleted||!C.validCanvas(p,id)||d!==undefined&&(!C.validCanvasDecor(d)||M.collection(n)!=='kanvas')||value!==undefined&&(typeof value!=='string'||value.length>12000||(d||n.museumCanvasDecor)?.kind!=='text'))return false}
   for(const [id,p,d,value] of changes){
    const n=M.byId(store,id);n.museumCanvas=p;
    if(d!==undefined||value!==undefined){
     const next=d||n.museumCanvasDecor,fields={museumCanvasDecor:next};
     if(next?.kind==='text'){
      const val=value===undefined?(n.plain||''):value,doc=plainDoc(val);
      for(const block of doc.content)for(const t of block.content||[])if(t.type==='text'){const marks=[...(next.bold?[{type:'bold'}]:[]),...(next.italic?[{type:'italic'}]:[])];if(marks.length)t.marks=marks}
      Object.assign(fields,{title:val.trim().split('\n')[0].slice(0,200)||'Text',document:doc,body:C.markdown(doc),plain:C.plainText(doc),museumCanvasText:true,museumColor:next.fill});
     }
     M.update(n,fields)
    }
   }
   save();return true
  },
  createNativeDecor:(d,text='')=>{
   if(operationBusy||cloudApplying||storageBlocked||canvasRefreshing||assetBusy||!C.validCanvasDecor(d)||d.kind==='legends')return null;
   const doc=d.kind==='text'?plainDoc(text):C.emptyDocument();
   const item=M.create(store,'inbox',{museumCollection:'kanvas',title:d.kind==='text'?(text.trim().split('\n')[0].slice(0,200)||'Text'):decorTitle[d.kind],document:doc,plain:C.plainText(doc),body:C.markdown(doc),museumCanvas:null,museumCanvasDecor:d,...(d.kind==='text'?{museumCanvasText:true,museumColor:d.fill}:{})});
   return item.id
  },
  open:id=>{const n=M.byId(store,id);if(n?.museumCanvasText||n?.museumCanvasDecor?.kind==='text'){canvasText(n);return}if(n?.museumCanvasDecor){if(n.museumCanvasDecor.kind!=='legends')canvasDecor(n.museumCanvasDecor.kind,n);return}if(n&&M.itemType(n)==='card'&&simpleCard(n)){quickCardModal(n);return}canvasFocus=false;selectNote(id)},pick:canvasPicker,create:canvasCreate,notify,saveSession:saveCanvasSession,createDecor:kind=>kind==='text'?canvasText():canvasDecor(kind),ensureLegends:ensureLegendsNode,recentSessions:()=>store.notes.filter(n=>M.active(n)&&n.museumSession).sort((a,b)=>String(b.updated).localeCompare(String(a.updated))).slice(0,6),restoreSession:id=>restoreCanvasSession(M.byId(store,id)),blank:(event)=>{menu($('kanvas-page'),[{icon:'LibraryBig',label:'Add items',action:'canvas-pick'},{icon:'Plus',label:'Create',action:'canvas-create'},{icon:'Save',label:'Save session',action:'canvas-session'},{icon:kanvasUI.legends.visible()?'EyeOff':'Eye',label:kanvasUI.legends.visible()?'Hide Legends':'Show Legends',action:'canvas-legends'},...(kanvasUI.legends.visible()?[{icon:'RefreshCw',label:'Find Legends',action:'canvas-legends-reset'}]:[])],{x:event.clientX,y:event.clientY})},theme:()=>{store.settings.appearance=document.documentElement.dataset.theme==='dark'?'light':'dark';applySettings();save()},original:n=>safeSource(n)?.type==='link'?safeSource(n).url:null,
  reset:fn=>canvasConfirm('Reset Kanvas','Every placement and visual connection will be removed. All original items in Library, K-notes and K-Library stay intact.','Reset Kanvas',fn),
  disconnect:(a,b,fn)=>canvasConfirm('Remove connection','Remove this visual connection from Kanvas?','Remove connection',fn),
  remove:(id,fn,open,options)=>{openModal(modalHead(M.title(M.byId(store,id)))+'<div class="modal-body"><div class="kv-item-actions"><button class="secondary" id="kv-open-item">'+icon('ArrowUpRight')+' Open item</button><button class="secondary" id="kv-remove-item">'+icon('X')+' Remove from Kanvas</button></div><p class="modal-copy">The original item stays in its collection.</p><div class="field"><label>Background color</label>'+palette(M.byId(store,id)?.museumColor,'kv-color')+'<button class="secondary" id="kv-color-save">Apply color</button></div><div class="kv-size-fields"><div class="field"><label for="kv-width">Width</label><input id="kv-width" type="number" min="'+(M.byId(store,id)?.museumCanvasDecor&&M.byId(store,id).museumCanvasDecor.kind!=='legends'?16:180)+'" max="1600" value="'+options.placement.w+'"></div><div class="field"><label for="kv-height">Height</label><input id="kv-height" type="number" min="'+(M.byId(store,id)?.museumCanvasDecor&&M.byId(store,id).museumCanvasDecor.kind!=='legends'?16:120)+'" max="1400" value="'+options.placement.h+'"></div><button class="secondary" id="kv-size-save">Resize</button></div>'+(options.links.length?'<h3>Visual connections</h3><div class="kv-picker-results">'+options.links.map((l,i)=>'<div class="kv-pick-row"><span><strong>'+escape(l.label)+'</strong></span><button class="icon-btn" data-kv-unlink="'+i+'" aria-label="Remove connection to '+escape(l.label)+'">'+icon('X')+'</button></div>').join('')+'</div>':'')+'</div>','Kanvas item');$('kv-color-save').onclick=()=>{const n=M.byId(store,id);M.update(n,{museumColor:$('kv-color').value||null});save();closeModal();renderAll()};$('kv-open-item').onclick=()=>{closeModal();open()};$('kv-remove-item').onclick=()=>{closeModal();fn()};$('kv-size-save').onclick=()=>{const w=Number($('kv-width').value),h=Number($('kv-height').value);if(!$('kv-width').reportValidity()||!$('kv-height').reportValidity())return;closeModal();options.resize(w,h)};modal.querySelectorAll('[data-kv-unlink]').forEach(b=>b.onclick=()=>{const l=options.links[Number(b.dataset.kvUnlink)];options.unlink(l.from,l.to);b.closest('.kv-pick-row').remove()})},
  focus:()=>{canvasFocus=!canvasFocus;drawer=false;refreshShell();const b=$('kanvas-page').querySelector('[data-kv=focus]');b.setAttribute('aria-pressed',String(canvasFocus));b.setAttribute('aria-label',canvasFocus?'Exit focus mode':'Focus mode');b.innerHTML=icon(canvasFocus?'Minimize2':'Maximize2');hydrate(b)},
  companion:()=>companion,leave:()=>{companion=false;const u=new URL(location.href);u.searchParams.delete('surface');history.replaceState(history.state,'',u);switchView('all')},
  menu:()=>{if(canvasFocus)canvasFocus=false;else if(innerWidth<=760)drawer=!drawer;else{sidebarCollapsed=!sidebarCollapsed;store.settings.sidebar=sidebarCollapsed;save()}refreshShell()}
 });
 function canvasConfirm(title,text,label,fn){openModal(modalHead(title)+'<div class="modal-body"><p class="modal-copy">'+escape(text)+'</p><div class="modal-actions"><button class="secondary" data-action="close-modal">Cancel</button><button class="primary" id="kv-confirm">'+escape(label)+'</button></div></div>',title);$('kv-confirm').onclick=()=>{closeModal();fn()}}
 function saveCanvasSession(){
  const items=store.notes.filter(n=>M.active(n)&&n.museumCanvas&&!n.museumSession).map(n=>({id:n.id,placement:structuredClone(n.museumCanvas)}));if(!items.length){notify('Add something to Kanvas first');return}
  openModal(modalHead('Save Kanvas session')+'<div class="modal-body"><div class="field"><label for="session-title">Session name</label><input id="session-title" maxlength="200" value="Kanvas '+escape(M.localDate())+'"></div><div class="field"><label>Session icon</label>'+emojiGrid('🧩','session-emoji')+'</div><p class="modal-copy">Save this arrangement and its visual connections. Your original items stay linked.</p><button class="primary" id="session-save">Save session</button></div>','Save session');
  $('session-save').onclick=()=>{const museumSession={version:1,emoji:$('session-emoji').value,items};if(!C.validCollection({museumCollection:'kanvas',museumSession})){notify('This session is too large',null,'error');return}M.create(store,'inbox',{museumCollection:'kanvas',museumSession,title:$('session-title').value.trim()||'Kanvas session',document:C.emptyDocument(),plain:''});closeModal();klibraryExpanded=true;save();renderAll();notify('Session saved in K-Library')};
 }
 function editCanvasSession(n){openModal(modalHead('Edit session')+'<div class="modal-body"><div class="field"><label for="session-title">Session name</label><input id="session-title" maxlength="200" value="'+escape(n.title)+'"></div><div class="field"><label>Session icon</label>'+emojiGrid(n.museumSession.emoji,'session-emoji')+'</div><button class="primary" id="session-edit-save">Save changes</button></div>','Edit session');$('session-edit-save').onclick=()=>{M.update(n,{title:$('session-title').value.trim()||'Kanvas session',museumSession:{...n.museumSession,emoji:$('session-emoji').value}});closeModal();save();renderAll()}}
 function restoreCanvasSession(n){if(!n?.museumSession||!M.active(n))return;canvasConfirm('Open saved session','Replace the current canvas arrangement? Original items remain safe. Any deleted or archived items will be skipped.','Open session',()=>{const map=new Map(n.museumSession.items.filter(x=>M.active(M.byId(store,x.id))).map(x=>[x.id,x.placement]));for(const item of store.notes){if(item.deleted)continue;if(item.museumCanvas||map.has(item.id)){const p=map.get(item.id);item.museumCanvas=p?{...structuredClone(p),links:p.links.filter(id=>map.has(id))}:null}}save();kanvasUI.clearHistory();switchView('kanvas');kanvasUI.fit();notify('Session opened')})}
 function ensureLegendsNode(){
  if(operationBusy||cloudApplying||storageBlocked||canvasRefreshing||assetBusy)return null;
  let item=store.notes.find(n=>M.active(n)&&n.museumCanvasDecor?.kind==='legends');
  if(item){if(!item.museumCanvas)kanvasUI.add([item.id]);return item.id}
  item=M.create(store,'inbox',{museumCollection:'kanvas',title:'Legends',document:C.emptyDocument(),plain:'',museumCanvasDecor:decorDefaults('legends')});placeCreated(item);save();renderAll();return item.id
 }
 function decorSelect(id,values,current){return '<select id="'+id+'">'+values.map(v=>'<option value="'+v+'" '+(v===current?'selected':'')+'>'+v[0].toUpperCase()+v.slice(1)+'</option>').join('')+'</select>'}
 function canvasText(n=null){
  const marks=new Set(n?.document?.content?.flatMap(b=>b.content||[]).flatMap(t=>(t.marks||[]).map(m=>m.type))||[]),d=n?.museumCanvasDecor||{...decorDefaults('text'),bold:marks.has('bold'),italic:marks.has('italic'),fill:n?.museumColor||null};
  openModal(modalHead(n?'Edit text':'Add text')+'<div class="modal-body"><div class="field"><label for="canvas-text">Text</label><textarea id="canvas-text" maxlength="12000" rows="5">'+escape(n?.plain||'')+'</textarea></div><div class="kv-format-grid"><div class="field"><label for="text-size">Size (px)</label><input id="text-size" type="number" min="12" max="96" value="'+d.fontSize+'"></div><div class="field"><label for="text-align">Alignment</label>'+decorSelect('text-align',['left','center','right'],d.align)+'</div><label class="kv-format-check"><input id="text-bold" type="checkbox" '+(d.bold?'checked':'')+'> Bold</label><label class="kv-format-check"><input id="text-italic" type="checkbox" '+(d.italic?'checked':'')+'> Italic</label><div class="field"><label>Text color</label>'+palette(d.color,'text-ink')+'</div><div class="field"><label>Background</label>'+palette(d.fill,'text-color')+'</div></div><button class="primary" id="canvas-text-save">Save text</button></div>','Canvas text');
  $('canvas-text-save').onclick=()=>{const val=$('canvas-text').value.trim();if(!val||!$('text-size').reportValidity())return;const document=plainDoc(val),decor={...d,fontSize:Number($('text-size').value),align:$('text-align').value,bold:$('text-bold').checked,italic:$('text-italic').checked,color:$('text-ink').value||null,fill:$('text-color').value||null};if(!C.validCanvasDecor(decor))return;for(const block of document.content)for(const t of block.content||[])if(t.type==='text'){t.marks=[...(decor.bold?[{type:'bold'}]:[]),...(decor.italic?[{type:'italic'}]:[])]}const patch={title:val.split('\n')[0].slice(0,200),document,body:C.markdown(document),plain:C.plainText(document),museumCanvasText:true,museumColor:decor.fill};if(!n||M.collection(n)==='kanvas')patch.museumCanvasDecor=decor;if(n)M.update(n,patch);else{const item=M.create(store,'inbox',{...patch,museumCollection:'kanvas'});placeCreated(item)}closeModal();save();renderAll();notify('Text saved')};
 }
 function canvasDecor(kind,n=null){
  if(!['line','rect','ellipse'].includes(kind))return;
  const d=n?.museumCanvasDecor||decorDefaults(kind);
  openModal(modalHead((n?'Edit ':'Add ')+decorTitle[kind].toLowerCase())+'<div class="modal-body"><div class="kv-format-grid"><div class="field"><label>Outline color</label>'+palette(d.color,'decor-ink')+'</div>'+(kind==='line'?'<div class="field"><label>Direction</label>'+decorSelect('decor-direction',['horizontal','vertical','diagonal','ascending'],d.direction)+'</div><div class="field"><label>Arrowheads</label>'+decorSelect('decor-arrow',['none','start','end','both'],d.arrow)+'</div>':'<div class="field"><label>Fill</label>'+palette(d.fill,'decor-fill')+'</div>')+'<div class="field"><label>Stroke (px)</label><input id="decor-stroke" type="number" min="1" max="12" value="'+d.stroke+'"></div><label class="kv-format-check"><input type="checkbox" id="decor-dash" '+(d.dash?'checked':'')+'> Dashed</label></div><button class="primary" id="decor-save">'+(n?'Save':'Add to Kanvas')+'</button></div>','Format element');
  $('decor-save').onclick=()=>{if(!$('decor-stroke').reportValidity())return;const decor={...d,color:$('decor-ink').value||null,fill:$('decor-fill')?.value||null,stroke:Number($('decor-stroke').value),dash:$('decor-dash').checked,arrow:$('decor-arrow')?.value||'none',direction:$('decor-direction')?.value||'horizontal'};if(!C.validCanvasDecor(decor))return;if(n)M.update(n,{museumCanvasDecor:decor});else{const item=M.create(store,'inbox',{museumCollection:'kanvas',title:decorTitle[kind],document:C.emptyDocument(),plain:'',museumCanvasDecor:decor});placeCreated(item)}closeModal();save();renderAll();notify(n?'Element updated':'Added to Kanvas')};
 }
 document.addEventListener('paste',async e=>{if(!booted||!canvasVisible()||modal.open||assetBusy||storageBlocked||operationBusy||cloudApplying)return;const file=[...(e.clipboardData?.files||[])].find(f=>/^image\/(png|jpeg|webp|gif)$/.test(f.type));if(!file)return;e.preventDefault();e.stopImmediatePropagation();const workspace=store;assetBusy=true;try{const prepared=await C.prepareMedia(file);if(workspace!==store)throw Error('Workspace changed');const asset=await repo.putAsset(prepared);if(workspace!==store)throw Error('Workspace changed');const document=C.emptyDocument();document.content.unshift({type:'kanoImage',attrs:{assetId:asset.id,name:asset.name,mime:asset.mime,width:asset.width,height:asset.height}});const item=M.create(store,'inbox',{title:'Pasted image',museumCollection:'kanvas',museumSource:{version:1,type:'image',filename:C.safeFilename(file.name||'image.png')},document,plain:'',body:C.markdown(document)});item.museumCanvas=kanvasUI.placement(item);save();renderAll();notify('Image added to Kanvas')}catch(err){notify(err.message||'Could not paste image',null,'error')}finally{assetBusy=false}},true);
 function canvasPicker(){
  const selectedIds=new Set();openModal(modalHead('Add to Kanvas')+'<div class="modal-body"><div class="field"><label for="kv-search">Find Library, K-notes or K-Library items</label><input id="kv-search" type="search" placeholder="Search by title, text or tag"></div><div id="kv-picker-results" class="kv-picker-results"></div><div class="modal-actions"><button class="secondary" data-action="close-modal">Cancel</button><button class="primary" id="kv-add-selected" disabled>Add items</button></div></div>','Add to Kanvas');
  const results=$('kv-picker-results'),submit=$('kv-add-selected'),search=$('kv-search');
  const sync=()=>{submit.disabled=!selectedIds.size;submit.textContent=selectedIds.size?'Add '+selectedIds.size+' item'+(selectedIds.size===1?'':'s'):'Add items'};
  const draw=()=>{const q=search.value.trim(),all=M.search(store,q).filter(n=>M.active(n)&&!n.museumCanvas&&!n.museumSession);results.innerHTML=all.slice(0,120).map(n=>'<label class="kv-pick-row"><input type="checkbox" value="'+escape(n.id)+'" '+(selectedIds.has(n.id)?'checked':'')+'>'+icon(canvasType(n).icon)+'<span><strong>'+escape(M.title(n))+'</strong><small>'+escape(itemPath(n))+'</small></span></label>').join('')+(all.length>120?'<p class="modal-copy">Search to find more items.</p>':'')+(!all.length?'<p class="modal-copy">No available items. Create an item or change your search.</p>':'');hydrate(results)};
  search.oninput=draw;results.onchange=e=>{if(e.target.matches('input[type=checkbox]')){if(e.target.checked)selectedIds.add(e.target.value);else selectedIds.delete(e.target.value);sync()}};
  submit.onclick=()=>{const ids=[...selectedIds];closeModal();kanvasUI.add(ids)};draw();search.focus()
 }
 function canvasCreate(){
  const choices=[['FileText','Document','Long-form writing','document'],['StickyNote','Quick card','Capture a thought','card'],['Link2','Link','Save a reference','link'],['ImagePlus','Image or GIF','Collect a visual','image'],['FileText','PDF','Keep a reading source','pdf'],['Table','Table','Organize a plan','table'],['Type','Text','Freeform text on the canvas','text']];
  openModal(modalHead('Create on Kanvas')+'<div class="modal-body kv-create-list">'+choices.map(([i,t,d,k])=>'<button class="kv-pick-row" type="button" data-kv-create="'+k+'">'+icon(i)+'<span><strong>'+t+'</strong><small>'+d+'</small></span>'+icon('ChevronRight')+'</button>').join('')+'</div>','Create on Kanvas');
  modal.querySelectorAll('[data-kv-create]').forEach(b=>b.onclick=()=>{const k=b.dataset.kvCreate;closeModal();if(k==='document'||k==='knotes')newNote(k==='knotes'?'knotes':'library');else if(k==='text')canvasText();else if(k==='card')quickCardModal();else if(k==='table')tableUI.createPicker();else sourceCapture(k)})
 }
 function canRefreshCanvasTab(){return booted&&canvasVisible()&&!document.hidden&&!modal.open&&mode==='read'&&saveState==='saved'&&!cloudRun&&!cloudApplying&&!operationBusy&&!assetBusy&&!storageBlocked&&!canvasRefreshing&&!kanvasUI.interacting()}
 async function refreshCanvasTab(){
  if(canvasChecking||!canRefreshCanvasTab())return;
  canvasChecking=true;
  try{
   // A harmless revision probe must not swallow a pointer-down via app.inert.
   if(!await repo.hasNewerRevision()||!canRefreshCanvasTab())return;
   canvasRefreshing=true;app.inert=true;
   try{const next=await repo.load();if(next&&M.validate(next)){store=M.normalize(next);C.repairCuration(store.spaces,store.notes);C.repairCanvas(store.notes);store.notes.forEach(migrate);kanvasUI.clearHistory();renderAll();notify('Kanvas updated from another tab')}}finally{canvasRefreshing=false;app.inert=false}
  }catch{}finally{canvasChecking=false}
 }
 if(canvasChannel)canvasChannel.onmessage=()=>void refreshCanvasTab();
 window.addEventListener('focus',()=>void refreshCanvasTab());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshCanvasTab()});
 const bootPromise=boot();updateViewport();
 window.addEventListener('pagehide',()=>{if(booted)void flushSave()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&booted)void flushSave()});
 window.addEventListener('blur',()=>{if(booted)void flushSave()});
  return bootPromise;
}

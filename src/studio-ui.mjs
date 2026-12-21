// The studio is ephemeral: index, selection, search and optional model output live only
// in this mounted account's memory. Durable changes use the existing workspace transaction.
export function createStudioUI(ctx){
 const {C,escape:esc,icon,hydrate,openModal,modalHead,closeModal,notify}=ctx,modal=document.getElementById('modal'),$=id=>document.getElementById(id)
 const title='Idea studio',tabs=[['revisit','Revisit','Clock'],['related','Connections','Network'],['find','Find ideas','Search'],['reflect','Reflect','NotebookPen']]
 const label=x=>C.studioKindLabel(x),button=(text,a,extra='',klass='secondary',ico='')=>'<button type="button" class="'+klass+'" data-studio="'+a+'" '+extra+'>'+(ico?icon(ico):'')+esc(text)+'</button>'
 const options=(xs,v)=>xs.map(([id,name])=>'<option value="'+esc(id)+'" '+(id===v?'selected':'')+'>'+esc(name)+'</option>').join('')
 const active=()=>ctx.notes().filter(n=>!n.deleted&&!n.archived&&!n.trashed),get=id=>active().find(n=>n.id===id),opened=()=>!!page||modal.open&&modal.getAttribute('aria-label')===title
 let page=null;function close(){if(page){page.hidden=true;page.replaceChildren();page=null;ctx.onPage?.(false);reset()}else if(opened())closeModal()}
 let index=null,tab='revisit',scope='',kind='all',anchor='',age='14',query='',searched=false,picked=[],skipped=new Set(),question='',reflectionTitle=null,draft='',includeDraft=false,availability='',modelStatus='',modelBusy=false,controller=null,epoch=0,loading=false
 const localModel=()=>globalThis.LanguageModel
 const modelCapable=()=>typeof localModel()?.availability==='function'&&typeof localModel()?.create==='function'
 function cancelModel(clear=true){epoch++;controller?.abort();controller=null;modelBusy=false;if(clear){draft='';includeDraft=false;modelStatus=''}else modelStatus='Draft canceled'}
 function reset(){cancelModel();index=null;loading=false;query='';searched=false;picked=[];skipped=new Set();question='';reflectionTitle=null;availability='';anchor='';scope='';kind='all'}
 modal.addEventListener('close',()=>{if(!opened())reset()})
 new MutationObserver(()=>{if(!opened()&&index)reset()}).observe(modal,{attributes:true,attributeFilter:['aria-label','open']})
 window.addEventListener('pagehide',()=>reset())
 function sourceData(){return C.studioSources(ctx.notes(),picked)}
 function open(fromItem=false){
  if(ctx.blocked())return
  close();reset();page=ctx.surface?.()||null;if(page){page.hidden=false;ctx.onPage?.(true)}tab=fromItem?'related':'revisit';age='14';anchor=fromItem&&ctx.current()&&get(ctx.current().id)?ctx.current().id:'';if(anchor)picked=[anchor]
  loading=true;const token=epoch;render();setTimeout(()=>{if(!opened()||token!==epoch)return;try{index=C.buildStudioIndex(ctx.notes());if(!index.byId.has(anchor))anchor=index.entries[0]?.id||'';loading=false;render()}catch{loading=false;notify('Could not build the local idea index',null,'error');render()}},30)
 }
 function refresh(){if(!opened())return;cancelModel();loading=true;const token=epoch;render();setTimeout(()=>{if(!opened()||token!==epoch)return;try{index=C.buildStudioIndex(ctx.notes());if(!index.byId.has(anchor))anchor=index.entries[0]?.id||'';picked=picked.filter(id=>get(id));loading=false;render()}catch{loading=false;notify('Could not refresh the local idea index',null,'error');render()}},30)}
 function empty(head,copy,action=''){return '<div class="studio-empty"><span>'+icon('Sparkle')+'</span><strong>'+esc(head)+'</strong><p>'+esc(copy)+'</p>'+action+'</div>'}
 function filters(){return '<div class="studio-filters"><label><span>Space</span><select id="studio-scope">'+options([['','All spaces'],['inbox','Inbox'],...ctx.spaces().map(s=>[s.id,s.name])],scope)+'</select></label><label><span>Item type</span><select id="studio-kind">'+options([['all','All types'],...['document','card','link','image','pdf','table'].map(k=>[k,label(k)])],kind)+'</select></label></div>'}
 function toggle(id){if(!get(id))return;if(picked.includes(id))picked=picked.filter(x=>x!==id);else if(picked.length<C.STUDIO_LIMITS.sources)picked.push(id);else{notify('Choose up to four starting points',null,'error');return}cancelModel();render()}
 const card=r=>'<article class="studio-card"><div class="studio-card-meta"><span>'+icon(({document:'FileText',card:'StickyNote',link:'Link2',image:'ImagePlus',pdf:'FileText',table:'Table'})[r.kind]||'FileText')+' '+esc(label(r.kind))+'</span><button class="studio-icon" data-studio="open" data-id="'+esc(r.id)+'" aria-label="Open '+esc(r.title)+'" title="Open item">'+icon('ArrowUpRight')+'</button></div><strong class="studio-card-title">'+esc(r.title)+'</strong><span class="studio-reason">'+esc(r.reason)+'</span>'+(r.excerpt?'<p class="studio-snippet">'+esc(r.excerpt)+'</p>':'<p class="studio-snippet">No written excerpt yet.</p>')+'<div class="studio-card-tags">'+r.tags.slice(0,3).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div><div class="studio-card-actions">'+button(picked.includes(r.id)?'Selected':'Use in reflection','pick','data-id="'+esc(r.id)+'" aria-pressed="'+picked.includes(r.id)+'"','studio-use',picked.includes(r.id)?'Check':'Plus')+(tab==='related'?button('Connect','connect','data-id="'+esc(r.id)+'"','studio-secondary','Link2'):button(tab==='revisit'?'Skip for now':'Explore',''+(tab==='revisit'?'skip':'focus'),'data-id="'+esc(r.id)+'"','studio-secondary',tab==='revisit'?'X':'Network'))+'</div></article>'
 function cards(results){return '<div class="studio-grid">'+results.map(card).join('')+'</div>'}
 function revisit(){
  const r=C.studioRevisit(ctx.notes(),Date.now(),ctx.day(),Number(age),scope,kind,skipped)
  return '<div class="studio-section-head"><div><h3>A little distance changes perspective.</h3><p>Rediscover things you haven’t edited recently.</p></div><label class="studio-age"><span>Last edited</span><select id="studio-age">'+options([['7','7+ days ago'],['14','14+ days ago'],['30','30+ days ago'],['90','90+ days ago']],age)+'</select></label></div>'+filters()+(r.items.length?'<div class="studio-count">'+r.total+' eligible '+(r.total===1?'item':'items')+' · refreshed daily</div>'+cards(r.items):empty('Nothing to revisit yet','Try a shorter interval or a different space. Kano uses edit dates, not reading history.'))+(skipped.size?button('Reset skipped items','reset-skips','','secondary','RotateCcw'):'')
 }
 function related(){
  const e=index?.byId.get(anchor)
  const results=e?C.studioRelated(index,anchor,scope,kind):[]
  return '<div class="studio-section-head"><div><h3>Follow a thread.</h3><p>Find previously unconnected items with shared tags and meaningful words.</p></div></div><label class="studio-anchor"><span>Start from</span><select id="studio-anchor">'+options([['','Choose an item'],...(index?.entries||[]).map(x=>[x.id,x.title])],anchor)+'</select></label>'+(e?button(picked.includes(anchor)?'Starting item selected':'Use starting item','pick','data-id="'+esc(anchor)+'" aria-pressed="'+picked.includes(anchor)+'"','studio-use',picked.includes(anchor)?'Check':'Plus'):'')+filters()+(e?results.length?'<div class="studio-count">'+results.length+' suggested '+(results.length===1?'connection':'connections')+'</div>'+cards(results):empty('No strong matches yet','Add more thoughts or tags, or select another starting point. Already linked items are excluded.'):empty('Choose a starting point','Save a card, a note, a table or a source in Library to begin.'))
 }
 function find(){
  const results=searched&&index?C.studioSearch(index,query,scope,kind):[]
  return '<div class="studio-section-head"><div><h3>Find a thought by a few words.</h3><p>Search saved words, tags, source reflections and table text. Results include the actual matching evidence.</p></div></div><form id="studio-search-form" class="studio-search"><label for="studio-query" class="sr-only">Search your ideas</label><input id="studio-query" placeholder="e.g. documentary interviews" maxlength="200" value="'+esc(query)+'" autocomplete="off"><button class="primary" type="submit">'+icon('Search')+' Find</button></form>'+filters()+(searched?(results.length?'<div class="studio-count">'+results.length+' ranked '+(results.length===1?'match':'matches')+'</div>'+cards(results):empty('No matching evidence','Try a more specific saved word or tag. Kano won’t invent an answer.')):empty('Search across your museum','Start with a topic, a few words, or a question. Matching is lexical, not a generated answer.'))
 }
 function modelPanel(sources){
  const capable=modelCapable(),can=capable&&sources.length&&['available','downloadable','downloading'].includes(availability)
  return '<section class="studio-model"><div class="studio-model-head"><span class="studio-model-icon">'+icon('Sparkle')+'</span><div><strong>Local AI drafting <span class="studio-experimental">Optional</span></strong><p>Generate ideas from only your selected excerpts. Review before saving.</p></div></div>'+
   (!capable?'<p class="studio-status">This browser does not expose a local language model. Reflection prompts still work offline.</p>':!sources.length?'<p class="studio-status">Choose at least one Library item to draft from it.</p>':'<details class="studio-source-preview"><summary>Review excerpts sent to the on-device model</summary>'+sources.map(s=>'<div><strong>'+esc(s.title)+'</strong><p>'+esc(s.excerpt||'No saved text')+'</p></div>').join('')+'</details><label class="studio-question"><span>Focus (optional)</span><input id="studio-model-question" maxlength="200" placeholder="What connects these ideas?" value="'+esc(question)+'" '+(modelBusy?'disabled':'')+'></label><div class="studio-model-actions">'+(!modelBusy?button('Check availability','check-model','','secondary','Info'):'')+(can&&!modelBusy?button(availability==='available'?'Generate local draft':'Download model & draft','generate','','primary','Sparkle'):'')+(modelBusy?button('Cancel','cancel-model','','secondary','X'):'')+'</div>'+
   (availability==='downloadable'||availability==='downloading'?'<p class="studio-status">Chrome manages a separate model download. It can require significant storage and an unmetered connection. Nothing downloads until you choose Download model & draft.</p>':'')+(modelStatus?'<p class="studio-status" id="studio-model-status" role="status">'+esc(modelStatus)+'</p>':'')+
   (draft?'<div class="studio-draft"><strong>Unverified model output</strong><textarea id="studio-model-draft" maxlength="4000" rows="7" aria-label="Review AI draft">'+esc(draft)+'</textarea><label class="studio-check"><input id="studio-include-draft" type="checkbox" '+(includeDraft?'checked':'')+'> Include this reviewed draft in the document</label></div>':'') )+'</section>'
 }
 function reflect(){
  const sources=sourceData(),k=sources.length>1?'mixed':sources[0]?.kind||'none',prompts=C.studioPrompts(k)
  return '<div class="studio-section-head"><div><h3>From collecting to creating.</h3><p>Make a new document with starting points and questions. Your original items stay untouched.</p></div></div><div class="studio-reflect"><div><strong class="studio-subtitle">Reflection prompts</strong><div class="studio-prompts">'+prompts.map(p=>'<div>'+icon('NotebookPen')+'<span>'+esc(p)+'</span></div>').join('')+'</div>'+modelPanel(sources)+'</div><div class="studio-create-card"><span class="studio-create-icon">'+icon('NotebookPen')+'</span><h4>Your reflection</h4><p>'+sources.length+' linked '+(sources.length===1?'starting point':'starting points')+' · Three prompts · A next step</p><label><span>Document title</span><input id="studio-reflection-title" maxlength="180" placeholder="Reflection" value="'+esc(reflectionTitle??(sources.length===1?'Reflection  ·  '+sources[0].title.slice(0,155):sources.length>1?'Connecting ideas':'New reflection'))+'"></label>'+button('Create reflection','create','','primary','Plus')+'<small>Saved as a normal editable document in Inbox. You decide what to write.</small></div></div>'
 }
 function render(){
  const sources=sourceData()
  const markup='<div class="studio-shell"><div class="studio-intro"><span class="studio-emblem">'+icon('Network')+'</span><div><h2>Make something of what you know.</h2><p>Revisit, connect and reflect on your private Library.</p></div><span class="studio-local">'+icon('ShieldCheck')+' On-device</span></div><div class="studio-tabs" role="group" aria-label="Idea studio views">'+tabs.map(([id,name,ico])=>'<button data-studio="tab" data-value="'+id+'" aria-pressed="'+(tab===id)+'">'+icon(ico)+'<span>'+name+'</span></button>').join('')+'</div><div class="studio-body">'+(loading?'<div class="studio-loading" role="status">'+icon('RefreshCw')+' Building your local index…</div>':!index?empty('Index unavailable','Try refreshing your Library index.',button('Refresh','refresh','','secondary','RefreshCw')):tab==='revisit'?revisit():tab==='related'?related():tab==='find'?find():reflect())+'</div><div class="studio-shelf"><div class="studio-shelf-top"><div><strong>Starting points</strong><span>'+sources.length+' / 4</span></div>'+(tab!=='reflect'?button('Reflect','tab','data-value="reflect"','primary','NotebookPen'):'')+'</div><div class="studio-chips">'+(sources.length?sources.map(s=>'<button class="studio-selected" data-studio="pick" data-id="'+esc(s.id)+'" title="Remove '+esc(s.title)+'"><span>'+esc(s.title)+'</span>'+icon('X')+'</button>').join(''):'<span class="studio-muted">Select items to bring them together.</span>')+'</div></div><div class="studio-footer"><span>'+icon('ShieldCheck')+' '+(index?index.indexed+' of '+index.total+' active items indexed locally':'No text sent to a server')+'</span>'+button('Refresh index','refresh','','studio-secondary','RefreshCw')+'</div></div>';if(page){page.innerHTML='<div class="studio-page-header"><button class="icon-btn" data-action="sidebar" aria-label="Open navigation">'+icon('Menu')+'</button><h1>Idea studio</h1><button class="secondary" data-studio="close">'+icon('ChevronLeft')+' Back</button></div>'+markup;hydrate(page)}else openModal(modalHead(title)+markup,title)
 }
 function setStatus(message){modelStatus=message;const p=$('studio-model-status');if(p)p.textContent=message}
 async function checkModel(){
  if(!modelCapable()||modelBusy)return
  const token=epoch
  try{const state=await localModel().availability();if(!opened()||token!==epoch)return;availability=['available','downloadable','downloading','unavailable'].includes(state)?state:'unavailable';modelStatus=availability==='available'?'The local model is ready.':availability==='downloadable'?'A browser model download is available.':availability==='downloading'?'Chrome is preparing the model.': 'The browser model is unavailable on this device.'}
  catch{if(!opened()||token!==epoch)return;availability='unavailable';modelStatus='The browser model could not be checked.'}
  if(opened())render()
 }
 async function generate(){
  if(!modelCapable()||modelBusy||!['available','downloadable','downloading'].includes(availability))return
  const sources=sourceData();if(!sources.length)return
  const token=++epoch,abort=new AbortController();controller=abort;modelBusy=true;draft='';includeDraft=false;modelStatus='Preparing local model…';let session
  // Call create synchronously from this button click, before any await, preserving activation.
  try{
   const pending=localModel().create({signal:abort.signal,monitor(m){m.addEventListener('downloadprogress',e=>{if(token===epoch&&opened()){const pct=Math.round(Math.max(0,Math.min(1,Number(e.loaded)||0))*100);setStatus('Downloading browser model… '+pct+'%')}})}})
   render();session=await pending
   if(abort.signal.aborted||token!==epoch||!opened())return
   setStatus('Drafting on this device…')
   const response=await session.prompt(C.studioModelPrompt(sources,question),{signal:abort.signal})
   if(abort.signal.aborted||!opened()||token!==epoch)return
   draft=String(response||'').slice(0,C.STUDIO_LIMITS.modelDraft);modelStatus=draft?'Draft ready. Review for errors before including it.':'The model returned no text. Try again or use prompts.';availability='available'
  }catch(e){if(token===epoch&&opened()){modelStatus=abort.signal.aborted?'Draft canceled':'Local drafting failed. Reflection prompts still work.';if(!abort.signal.aborted)availability=''}}
  finally{try{session?.destroy()}catch{}if(token===epoch){modelBusy=false;controller=null;if(opened())render()}}
 }
 function readFields(){const q=$('studio-model-question'),d=$('studio-model-draft'),ch=$('studio-include-draft');if(q)question=q.value.slice(0,200);if(d)draft=d.value.slice(0,C.STUDIO_LIMITS.modelDraft);if(ch)includeDraft=ch.checked}
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-studio]');if(!b||!opened()||ctx.blocked())return
  const a=b.dataset.studio,id=b.dataset.id
  if(a==='close'){close()}
  else if(a==='tab'){readFields();if(modelBusy)cancelModel();tab=b.dataset.value;render()}
  else if(a==='refresh'){refresh()}
  else if(a==='pick'){toggle(id)}
  else if(a==='skip'){skipped.add(id);render()}
  else if(a==='reset-skips'){skipped.clear();render()}
  else if(a==='focus'){if(index?.byId.has(id)){anchor=id;tab='related';render()}else notify('Item not in the bounded index',null,'error')}
  else if(a==='open'){if(get(id)){close();ctx.open(id)}else notify('Item no longer available',null,'error')}
  else if(a==='connect'){if(get(anchor)&&get(id)&&index&&!index.links.get(anchor)?.has(id)&&ctx.connect(anchor,id)){index=C.buildStudioIndex(ctx.notes());render()}}
  else if(a==='check-model'){readFields();void checkModel()}
  else if(a==='generate'){readFields();void generate()}
  else if(a==='cancel-model'){cancelModel(false);render()}
  else if(a==='create'){
   readFields();const sources=sourceData(),k=sources.length>1?'mixed':sources[0]?.kind||'none',name=$('studio-reflection-title')?.value.trim().slice(0,180)||'Reflection'
   const document=C.studioReflection(sources,C.studioPrompts(k),includeDraft?draft:'')
   close();ctx.create(name,document)
  }
 })
 document.addEventListener('change',e=>{if(!opened()||ctx.blocked())return;const el=e.target
  if(el.id==='studio-anchor'){anchor=el.value;render()}
  else if(el.id==='studio-scope'){scope=el.value;render()}
  else if(el.id==='studio-kind'){kind=el.value;render()}
  else if(el.id==='studio-age'){age=el.value;render()}
  else if(el.id==='studio-include-draft')includeDraft=el.checked
 })
 document.addEventListener('input',e=>{if(!opened())return;if(e.target.id==='studio-query')query=e.target.value.slice(0,200);else if(e.target.id==='studio-reflection-title')reflectionTitle=e.target.value.slice(0,180);else if(e.target.id==='studio-model-question')question=e.target.value.slice(0,200);else if(e.target.id==='studio-model-draft')draft=e.target.value.slice(0,C.STUDIO_LIMITS.modelDraft)})
 document.addEventListener('submit',e=>{if(e.target.id!=='studio-search-form'||!opened())return;e.preventDefault();if(ctx.blocked())return;query=$('studio-query').value.trim();searched=!!query;render()})
 return {open,close}
}

import * as KanoCore from './core/index.ts';
import { ICONS } from './icons.mjs';
/* Guest capability view: no personal workspace boot, IndexedDB, session, or draft persistence. */
export function mountGuest() {
 'use strict';
 if(!new URLSearchParams(location.hash.slice(1)).has('kano_share'))return;
 window.KanoGuestView=true;
 const initialUrl=location.href;
 const C=KanoCore,brand=document.querySelector('.brandmark').innerHTML,root=document.createElement('main'),home=location.origin+location.pathname;
 root.className='guest-shell workspace';root.id='guest-shell';root.setAttribute('aria-label','Shared Kano note');
 document.getElementById('app').remove();document.getElementById('boot-screen')?.remove();document.querySelector('.skip-link')?.remove();document.body.append(root);
 document.title='Shared note · Kano';document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[name]||[]).map(([tag,a])=>'<'+tag+' '+Object.entries(a).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'></'+tag+'>').join('')+'</svg>';
 const button=(name,label,action)=>'<button class="icon-btn" type="button" aria-label="'+esc(label)+'" title="'+esc(label)+'" data-guest="'+action+'">'+icon(name)+'</button>';
 const formats=[['Undo2','Undo','undo'],['Redo2','Redo','redo'],['Pilcrow','Normal paragraph','paragraph'],['Heading2','Heading','heading'],['Bold','Bold','bold'],['Italic','Italic','italic'],['Underline','Underline','underline'],['Strikethrough','Strikethrough','strike'],['Quote','Quote','quote'],['List','Bulleted list','list'],['ListOrdered','Numbered list','ordered'],['ListChecks','Checklist','check'],['Code2','Code block','code']];
 let client,note=null,session=null,editing=false,dirty=false,busy=false,blocked=false,status='',conflict=false,parsed;
 const $=id=>document.getElementById(id);
 function shell(){root.innerHTML='<header class="guest-header"><div class="brand"><span class="brandmark">'+brand+'</span><span class="wordmark">Kano</span></div><span class="guest-permission" id="guest-permission">Shared note</span><div class="guest-tools">'+button('RefreshCw','Refresh shared note','refresh')+button('Moon','Toggle dark mode','theme')+'<a class="secondary guest-home" href="'+esc(home)+'">My workspace</a></div></header><div id="guest-message" class="guest-message" role="status" hidden></div><div id="guest-format" class="format-dock" hidden><div class="editor-bar" role="toolbar" aria-label="Text formatting">'+formats.map(([i,l,a])=>button(i,l,a)).join('')+'</div></div><div class="document-scroll" id="guest-scroll"><div class="document guest-document" id="guest-document"></div></div><footer class="workspace-footer guest-footer"><span id="guest-status" role="status"></span><div id="guest-actions"></div></footer>'}
 function setStatus(message){status=message;$('guest-status').textContent=message}
 function message(text){const node=$('guest-message');node.textContent=text;node.hidden=!text}
 function updateButtons(){
  if(!session||!note)return;
  $('guest-permission').innerHTML=icon(note.permission==='edit'?'PencilLine':'Eye')+'<span>'+(note.permission==='edit'?'Can edit':'Read only')+'</span>';
  $('guest-format').hidden=!editing;
  $('guest-actions').innerHTML=(dirty?'<button class="secondary" data-guest="download">Download draft</button>':'')+(editing?(conflict?'<button class="secondary" data-guest="discard">Load latest</button>':'<button class="secondary" data-guest="cancel">Cancel</button>')+'<button class="primary" data-guest="save" '+(busy||blocked||conflict||!dirty?'disabled':'')+'>Save changes</button>':(!blocked&&note.permission==='edit'?'<button class="primary" data-guest="edit">'+icon('PencilLine')+'Edit note</button>':''));
  const state=session.state();for(const b of $('guest-format').querySelectorAll('button')){const a=b.dataset.guest;b.disabled=busy||blocked||a==='undo'&&!session.canUndo()||a==='redo'&&!session.canRedo();b.setAttribute('aria-pressed',String(!!state[a]))}
  $('guest-title').readOnly=!editing||busy||blocked;
  session.setEditable(editing&&!busy&&!blocked);
 }
 function resizeTitle(){const field=$('guest-title');if(field&&!field.hidden){field.style.height='auto';field.style.height=Math.max(field.scrollHeight,44)+'px'}}
 function change(){resizeTitle();if(!editing||busy||blocked)return;dirty=($('guest-title').value!==note.title||!C.equal(session.editor.getJSON(),note.document));setStatus(dirty?'Unsaved draft · stays in this tab':'No unsaved changes');updateButtons()}
 function showNote(next){
  session?.destroy();session=null;note=next;editing=false;dirty=false;conflict=false;blocked=false;
  $('guest-document').innerHTML='<div class="document-heading"><div class="doc-kicker">Shared note</div><h1 class="doc-title guest-title-read"></h1><textarea id="guest-title" class="guest-title-edit" rows="1" maxlength="4096" aria-label="Shared note title" hidden></textarea></div><div class="doc-divider"></div>';
  $('guest-document').querySelector('h1').textContent=next.title||'Untitled note';$('guest-title').value=next.title;
  $('guest-title').addEventListener('input',change);
  session=new C.EditorSession(next.document,{onChange:change,onState:()=>{if(session&&editing&&!busy){const state=session.state();for(const b of $('guest-format').querySelectorAll('button')){const a=b.dataset.guest;b.setAttribute('aria-pressed',String(!!state[a]));if(a==='undo')b.disabled=!session.canUndo();if(a==='redo')b.disabled=!session.canRedo()}}},onFocus:()=>{},getAsset:async()=>undefined,onFiles:()=>message('Image and GIF attachments are not available in shared notes yet.'),canCheck:()=>false,onMessage:message});
  $('guest-document').append(session.host);updateButtons();setStatus('Available online · '+new Date(next.expiresAt).toLocaleDateString()+' expiry');message('');
 }
 function unavailable(text){
  blocked=true;
  if(editing&&dirty){message(text+' Download your unsaved draft before leaving.');setStatus('Not saved · access unavailable');updateButtons();return}
  session?.destroy();session=null;note=null;editing=false;dirty=false;conflict=false;
  $('guest-format').hidden=true;$('guest-actions').innerHTML='';$('guest-permission').textContent='Shared note';
  $('guest-document').innerHTML='<div class="guest-empty">'+icon('ShieldCheck')+'<h1>Note unavailable</h1><p></p><button class="secondary" data-guest="refresh">Try again</button></div>';
  $('guest-document').querySelector('p').textContent=text;setStatus('No active access');message('');
 }
 async function refresh(force=false){
  if(!client||busy||editing&&!force)return;
  busy=true;
  try{const next=await client.read();if(!next){unavailable('This link is expired, revoked, invalid, or the note is no longer shareable.');return}if(note&&!editing&&note.version===next.version&&note.permission===next.permission&&note.expiresAt===next.expiresAt){blocked=false;message('');setStatus('Available online · '+new Date(next.expiresAt).toLocaleDateString()+' expiry')}else showNote(next)}
  catch(error){
   if(!note)unavailable('Could not open this note. Check your connection and the sharing link.');
   else{message('Could not check the latest version. This copy may be out of date.');setStatus('Connection interrupted')}
  }finally{busy=false;if(note)updateButtons()}
 }
 function beginEdit(){
  if(!note||note.permission!=='edit'||blocked||busy)return;
  editing=true;message('Changes are sent only when you select Save changes.');$('guest-title').hidden=false;$('guest-document').querySelector('h1').hidden=true;setStatus('No unsaved changes');updateButtons();resizeTitle();session.focus('end')
 }
 async function save(){
  if(!editing||!dirty||busy||blocked||conflict)return;
  const title=$('guest-title').value,document=session.editor.getJSON();busy=true;updateButtons();setStatus('Saving to shared note…');
  try{
   const result=await client.write(note.version,title,document);
   if(result.ok){showNote(result.note);setStatus('Saved to shared note');return}
   if(result.reason==='conflict'){conflict=true;message('Someone saved a newer version. Your draft is still here. Download it, then load the latest version and merge manually.');setStatus('Not saved · newer version exists')}
   else unavailable('This link no longer allows editing.')
  }catch(error){message(error.message+' Your draft is still here. Retry or download it.');setStatus('Not confirmed · draft remains')}
  finally{busy=false;if(note)updateButtons()}
 }
 function discard(){
  if(dirty&&!confirm('Discard this unsaved draft? Download it first if you want to keep it.'))return;
  if(conflict||blocked){dirty=false;editing=false;void refresh(true)}
  else if(note)showNote(note)
 }
 function download(){if(!session)return;const title=$('guest-title').value;const url=URL.createObjectURL(new Blob(['# '+(title||'Untitled note')+'\n\n'+C.markdown(session.editor.getJSON())],{type:'text/markdown'}));const a=document.createElement('a');a.href=url;a.download='Kano-shared-draft.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 root.addEventListener('mousedown',e=>{if(e.target.closest('#guest-format button'))e.preventDefault()});
 root.addEventListener('click',e=>{const b=e.target.closest('[data-guest]');if(!b||b.disabled)return;const action=b.dataset.guest;
  if(action==='theme'){document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';return}
  if(action==='refresh'){if(editing){if(dirty){message('Save or download your draft before loading the latest version.');return}editing=false}void refresh(true);return}
  if(action==='edit'){beginEdit();return}if(action==='save'){void save();return}
  if(action==='cancel'||action==='discard'){discard();return}if(action==='download'){download();return}
  if(!session||!editing||blocked||busy)return;if(action==='undo')session.undo();else if(action==='redo')session.redo();else session.format(action)
 });
 window.addEventListener('hashchange',()=>{if(dirty&&!confirm('Leave this unsaved shared draft?')){history.replaceState(null,'',initialUrl);return}dirty=false;location.reload()});
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 window.addEventListener('focus',()=>{void refresh()});window.addEventListener('online',()=>{if(!editing)void refresh();else message('Connection restored. Select Save changes to retry.')});
 window.addEventListener('offline',()=>{if(note){message('Offline. Shared notes need a connection to save. Keep this tab open or download your draft.');setStatus(dirty?'Not saved · offline':'Connection interrupted')}});
 setInterval(()=>{if(document.visibilityState==='visible')void refresh()},30000);
 shell();
 try{if(window.top!==window||!isSecureContext)throw Error('Open the shared link in a full HTTPS browser tab.');parsed=C.parseShareUrl(location.href);client=new C.GuestShare(parsed.config,parsed.token);setStatus('Opening shared note…');void refresh()}
 catch(error){unavailable(error.message)}
}

import * as C from './core/index.ts'
import {AccountDirectory} from './account-store.ts'
import Model from './model.js'
import {KanoPWA} from './pwa.mjs'
const $=id=>document.getElementById(id), escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const art={initials:['Initials','#dcebe0',''],leaf:['Leaf','#d7ead8','<path d="M7 18C3 8 12 5 21 4c0 9-5 15-12 13m-3 4 9-10"/>'],sun:['Sun','#f2e3bc','<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>'],moon:['Moon','#e3dcf0','<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>'],mountain:['Mountain','#dce6eb','<path d="m2 19 7-12 4 7 3-5 6 10H2Z"/>'],wave:['Wave','#d3e7ec','<path d="M2 8c4-5 6 5 10 0s6-5 10 0M2 15c4-5 6 5 10 0s6-5 10 0"/>'],spark:['Spark','#f4dcd1','<path d="m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z"/>'],flower:['Flower','#ebdce5','<path d="M12 7c-6-9-12 2-5 5-7 3-1 14 5 5 6 9 12-2 5-5 7-3 1-14-5-5Z"/><circle cx="12" cy="12" r="2"/>']}
const blank=()=>C.normalizeProfile(null),initials=n=>(n.trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]||'').join('').toUpperCase()||'K')
const lock=fn=>navigator.locks?.request?navigator.locks.request('kano-cloud-sync-v4',fn):fn()
const contextKey='kano-active-account-changed'
async function stablePhoto(blob){if(!blob)return '';try{const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(typeof r.result==='string'?r.result:'');r.onerror=reject;r.readAsDataURL(blob)});const image=new Image();image.src=url;await image.decode();return url}catch{return ''}}
function avatarMarkup(p,photoURL='',fallback='K'){
 const a=art[p.avatar]||art.initials,initial=initials(p.name||fallback)
 return photoURL?'<span class="profile-face"><img alt="" src="'+escape(photoURL)+'"></span>':'<span class="profile-face" style="--profile-bg:'+a[1]+'">'+(a[2]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+a[2]+'</svg>':escape(initial))+'</span>'
}
function avatarPicker(p){
 return '<fieldset class="avatar-picker"><legend>Choose an avatar</legend><div class="avatar-grid">'+Object.entries(art).map(([id,a])=>'<label class="avatar-choice"><input type="radio" name="account-avatar" value="'+id+'" '+(p.avatar===id?'checked':'')+'><span>'+avatarMarkup({...p,avatar:id})+'<small>'+a[0]+'</small></span></label>').join('')+'</div></fieldset>'
}
const maxDate=()=>Model.localDate()
function profileFields(p){
 return '<div class="field"><label for="profile-name">Full name</label><input id="profile-name" autocomplete="name" maxlength="80" required value="'+escape(p.name)+'"></div>'+
 '<div class="field"><label for="profile-birth">Birth date</label><input id="profile-birth" type="date" autocomplete="bday" min="1900-01-01" max="'+maxDate()+'" required value="'+escape(p.birthDate)+'"><small>Private to your account.</small></div>'+avatarPicker(p)
}
function formProfile(prev=blank()){return C.validateProfile({name:$('profile-name').value,birthDate:$('profile-birth').value,avatar:document.querySelector('input[name="account-avatar"]:checked')?.value,photo:prev.photo})}
async function compressPhoto(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1048576)throw Error('Choose a JPEG, PNG or WebP photo under 8 MB.')
 const url=URL.createObjectURL(file)
 try{
  const image=new Image();image.src=url;await image.decode()
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>40_000_000)throw Error('Choose a smaller photo.')
  const side=Math.min(image.naturalWidth,image.naturalHeight),canvas=document.createElement('canvas');canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,256);ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,256,256)
  const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.86))
  if(!blob||blob.size>131072)throw Error('Could not prepare that photo. Try a different image.')
  return blob
 }finally{URL.revokeObjectURL(url)}
}
function theme(){let t;try{t=localStorage.getItem('kano-last-theme')}catch{};document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}
export async function mountAccountGateway(config,mount){
 theme()
 const directory=new AccountDirectory(),root=document.createElement('main')
 root.id='account-gate';root.className='account-gate';document.body.append(root)
 const mark=document.querySelector('.brandmark').innerHTML
 let profileLoading=null,busy=false,active=null,repo=null,profile=blank(),photoURL='',mode='signin',legacyAvailable=false,workspaceMounted=false,guard=null,authEmail='',profileDialog=null,switching=false
 const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('kano-account-gateway-v1'):null
 function broadcast(){channel?.postMessage('changed');try{localStorage.setItem(contextKey,crypto.randomUUID())}catch{}}
 async function onContextChanged(){
  if(!workspaceMounted||!active||switching)return
  const current=await directory.active()
  if(current?.binding===active.binding&&current?.dbName===active.dbName&&await repo.authRecord())return
  switching=true;document.getElementById('app').hidden=true;document.getElementById('app').inert=true
  for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close()
  document.getElementById('popover').hidden=true;document.getElementById('toast').hidden=true
  // The previous account may still have an editor transaction queued.
  await guard?.();location.reload()
 }
 channel?.addEventListener('message',()=>void onContextChanged())
 window.addEventListener('storage',e=>{if(e.key===contextKey)void onContextChanged()})
 window.addEventListener('focus',()=>void onContextChanged())
 const currentClient=async()=>{
  const r=await repo.authRecord()
  if(!r||!active||C.bindingOf(r.config,r.session.user.id)!==active.binding)throw Error('Sign in to your account again.')
  return new C.CloudClient(r.config,r.session,async updated=>{
   const old=await repo.authRecord();if(!old||C.bindingOf(old.config,old.session.user.id)!==active.binding)throw Error('Account changed.')
   await repo.setAuth(updated)
  })
 }
 function status(text,error=false){
  const el=$('account-message');if(el){el.textContent=text;el.dataset.error=String(error)}
 }
 const cooldowns=new Map()
 function retryAllowed(kind){const until=cooldowns.get(kind+'|'+authEmail.toLowerCase())||0;return Date.now()>=until}
 function markSent(kind){cooldowns.set(kind+'|'+authEmail.toLowerCase(),Date.now()+60000)}
 const emailField=()=>'<div class="field"><label for="account-email">Email</label><input id="account-email" type="email" required autocomplete="username" autocapitalize="none" value="'+escape(authEmail)+'"></div>'
 const codeField=()=>'<div class="field"><label for="account-code">Email code</label><input id="account-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="Enter your code"><small>Use the latest code from your email.</small></div>'
 const newPasswordFields=()=>'<div class="field"><label for="account-password">New password</label><input id="account-password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required><small>At least 8 characters. Use a unique password.</small></div><div class="field"><label for="account-password-confirm">Confirm new password</label><input id="account-password-confirm" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></div>'
 function gateScreen(kind='signin',message=''){
  mode=kind;root.hidden=false;document.getElementById('app').hidden=true;$('boot-screen')?.remove()
  const signup=kind==='signup',regular=kind==='signin'||signup,confirming=kind==='confirm',requesting=kind==='recover',resetting=kind==='reset'
  const headings={signup:'Make room for your ideas.',signin:'Welcome back.',confirm:'Verify your email.',recover:'Reset your password.',reset:'Choose a new password.',privacy:'Your data, your choice.'}
  const descriptions={signup:'Create your Kano account.',signin:'Sign in to your personal workspace.',confirm:'Enter the code from your registration email, or confirm using the email link and sign in.',recover:'We’ll send a one-time recovery code if the address is eligible.',reset:'Enter the recovery code and choose a new password.',privacy:'A plain-language overview of Kano’s data handling.'}
  let body=''
  if(regular){
   body='<div class="auth-switch" role="group" aria-label="Account access"><button type="button" data-gate="signin" aria-pressed="'+!signup+'">Sign in</button><button type="button" data-gate="signup" aria-pressed="'+signup+'">Create account</button></div>'+
   '<form id="account-form" class="auth-form">'+(signup?profileFields(blank()):'')+emailField()+'<div class="field"><label for="account-password">Password</label><input id="account-password" type="password" autocomplete="'+(signup?'new-password':'current-password')+'" '+(signup?'minlength="8" ':'')+'required maxlength="1024">'+(signup?'<small>At least 8 characters.</small>':'')+'</div>'+
   (signup?'<p class="auth-explain">Choose an illustrated avatar now or upload your own photo after sign-in. Your account is stored privately by the configured account service.</p>':'')+'<button class="primary auth-submit" type="submit">'+(signup?'Create account':'Sign in')+'</button></form>'+
   (!signup?'<div class="auth-help"><button type="button" class="auth-link" data-gate="recover">Forgot password?</button><button type="button" class="auth-link" data-gate="confirm">Verify email</button></div>':'')
  }else if(kind==='privacy'){
   body='<div class="auth-privacy"><p><strong>Private by account.</strong> Your email and profile are stored in the account service. Notes, media, tags and spaces you sync are stored in the cloud and on your signed-in devices. Data is not end-to-end encrypted.</p><p><strong>You choose what to share.</strong> Sharing links and invited collaborators grant access to selected documents. You may revoke access. YouTube thumbnails and playback contact the provider; private notes are not sent to the local AI model unless you select excerpts.</p><p><strong>Your copies.</strong> Export backups from Settings. Signing out locks this app account but does not erase local browser storage or cloud data. Request account deletion from the Kano service operator; do not share your password or codes.</p><p>Cloud access depends on available service capacity. Save a backup before removing data from a device.</p></div><button type="button" class="secondary" data-gate="signin">Back to sign in</button>'
  }else{
   body='<form id="account-form" class="auth-form">'+emailField()+(confirming||resetting?codeField():'')+(resetting?newPasswordFields():'')+'<button class="primary auth-submit" type="submit">'+(confirming?'Verify email':requesting?'Send recovery code':'Reset password')+'</button></form><div class="auth-help"><button type="button" class="auth-link" data-gate="signin">Back to sign in</button>'+(confirming?'<button type="button" class="auth-link" data-gate="resend">Resend verification code</button>':resetting?'<button type="button" class="auth-link" data-gate="recover">Request another code</button>':'<button type="button" class="auth-link" data-gate="reset">I already have a code</button>')+'</div>'
  }
  root.innerHTML='<section class="auth-panel"><div class="auth-brand"><span class="brandmark">'+mark+'</span><span>Kano</span></div><div class="auth-intro"><h1>'+headings[kind]+'</h1><p>'+descriptions[kind]+'</p></div>'+body+
  '<p id="account-message" role="status" aria-live="polite">'+escape(message||(!navigator.onLine?'You’re offline. Connect to manage your account.':''))+'</p><div class="auth-bottom"><span id="auth-offline-state"></span>'+(legacyAvailable?'<button type="button" class="auth-link" data-gate="legacy">Export previous local workspace</button>':'')+'<button type="button" class="auth-link" id="auth-update" data-gate="update">Check for updates</button></div>'+(kind!=='privacy'?'<button class="auth-link auth-privacy-link" type="button" data-gate="privacy">Privacy & your data</button>':'')+'<p class="auth-explain">Your ideas, made possible. <span lang="ja">可能</span></p></section>'
  updateStatus()
  if($('account-form'))$('account-form').onsubmit=regular?signIn:manageEmail
  root.querySelectorAll('[data-gate]').forEach(b=>b.onclick=async()=>{
   if(busy)return
   authEmail=$('account-email')?.value.trim()||authEmail
   if(b.dataset.gate==='legacy'){await legacyExport();return}
   if(b.dataset.gate==='update'){await updateApp();return}
   if(b.dataset.gate==='resend'){await resendCode(b);return}
   gateScreen(b.dataset.gate)
  })
 }
 async function resendCode(btn){
  if(busy||!$('account-email')?.reportValidity())return
  if(!retryAllowed('confirm')){status('Wait at least 60 seconds before requesting another code.',true);return}
  busy=true;btn.disabled=true
  try{
   if(!navigator.onLine)throw Error('Connect to the internet to request a code.')
   await new C.CloudClient(config).resendSignupCode(authEmail);markSent('confirm')
   status('If this address is eligible, another verification email has been requested.')
  }catch(e){status(e.message,true)}finally{busy=false;btn.disabled=false}
 }
 async function manageEmail(e){
  e.preventDefault();if(busy)return;busy=true
  const btn=e.target.querySelector('[type=submit]');btn.disabled=true;authEmail=$('account-email').value.trim()
  const client=new C.CloudClient(config)
  let verified=false
  try{
   if(!navigator.onLine)throw Error('Connect to the internet to manage your account.')
   if(mode==='recover'){
    if(!retryAllowed('recover'))throw Error('Wait at least 60 seconds before requesting another code.')
    await client.requestPasswordReset(authEmail);markSent('recover')
    gateScreen('reset','If this address is eligible, check your email for a recovery code.');return
   }
   const token=$('account-code').value.trim()
   if(mode==='confirm'){
    await client.verifyEmailCode(authEmail,token,'email');verified=true
    await client.signOut()
    gateScreen('signin','Email verified. Sign in with your password.');return
   }
   const password=$('account-password').value
   if(password!==$('account-password-confirm').value)throw Error('Your passwords do not match.')
   if(password.length<8||new TextEncoder().encode(password).length>72)throw Error('Use at least 8 characters and no more than 72 UTF-8 bytes.')
   await client.verifyEmailCode(authEmail,token,'recovery');verified=true
   await client.resetPassword(password);await client.signOut()
   gateScreen('signin','Password updated. Sign in with your new password.')
  }catch(error){
   if(verified){await client.signOut();gateScreen('recover','The password was not confirmed as updated. Try signing in or request a new recovery code.')}
   else status(error.message,true)
  }finally{busy=false;if(btn.isConnected)btn.disabled=false}
 }
 function updateStatus(){const s=KanoPWA.getState(),el=$('auth-offline-state');if(el)el.textContent=s.ready?'Ready offline':navigator.onLine?'Preparing offline files…':'Offline';const b=$('auth-update');if(b)b.textContent=s.waiting?'Apply ready update':'Check for updates'}
 document.addEventListener('kano:pwa-state',updateStatus)
 async function updateApp(){try{if(KanoPWA.getState().waiting){await KanoPWA.applyUpdate();location.reload()}else{await KanoPWA.checkUpdates();updateStatus();status(KanoPWA.getState().waiting?'An update is ready.':'Kano is up to date.')}}catch(e){status(e.message,true)}}
 async function legacyExport(){
  if(!await directory.legacyBackupAllowed(active?.binding)){status('Previous local workspace is not available for this account.',true);return}
  const old=new C.Repository()
  try{await old.load();const file=await C.encodeBackup(await old.readSnapshot()),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='Kano-previous-local-workspace.kano';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}finally{old.close()}
 }
 function loading(text){
  root.hidden=false;$('boot-screen')?.remove()
  root.innerHTML='<section class="auth-panel auth-loading"><div class="auth-brand"><span class="brandmark">'+mark+'</span><span>Kano</span></div><h1>Opening your workspace…</h1><p role="status">'+escape(text)+'</p></section>'
 }
 async function loadProfile(refresh=true){
  if(!active)return
  if(profileLoading)return profileLoading
  profileLoading=(async()=>{
   const binding=active.binding,cached=await directory.profiles.get(binding)
   if(cached){profile=cached.profile;photoURL=profile.photo?await stablePhoto(cached.photo):'';renderIdentity()}
   if(refresh&&navigator.onLine){
    try{await lock(async()=>{
     const client=await currentClient(),next=await client.getProfile()
     // Re-read inside the lock: a profile save may have completed while this refresh waited.
     const latest=await directory.profiles.get(binding)
     let photo=next.photo&&latest?.profile.photo?.hash===next.photo.hash?latest.photo:undefined
     if(next.photo&&(!photo||!await stablePhoto(photo))){try{photo=await client.download(next.photo.hash,next.photo.mime,next.photo.size)}catch(e){console.warn('Profile photo unavailable:',e.message)}}
     await directory.profiles.put({binding,profile:next,photo})
     profile=next;photoURL=await stablePhoto(photo)
    })}catch(e){console.warn('Profile refresh unavailable:',e.message)}
   }
   renderIdentity()
  })().finally(()=>{profileLoading=null})
  return profileLoading
 }
 function renderIdentity(){
  let el=document.querySelector('#sidebar .account-avatar');const name=document.querySelector('#sidebar .account-text strong'),sub=document.querySelector('#sidebar .account-text span')
  if(el){if(el.tagName!=='BUTTON'){const button=document.createElement('button');button.className='account-avatar';button.type='button';button.dataset.action='profile';button.setAttribute('aria-label','Your profile');el.replaceWith(button);el=button}el.innerHTML=avatarMarkup(profile,photoURL,active?.email);el.classList.add('managed-avatar')}
  if(name)name.textContent=profile.name||active?.email?.split('@')[0]||'Your account'
  if(sub)sub.textContent='Your account'
 }
 function profileSummary(){return {name:profile.name||active?.email?.split('@')[0]||'Your account',avatarHTML:avatarMarkup(profile,photoURL,active?.email),email:active?.email||''}}
 async function openProfile(){
  if(profileDialog||busy)return
  busy=true;try{if(navigator.onLine)await loadProfile()}finally{busy=false}
  const dlg=document.createElement('dialog');profileDialog=dlg;dlg.id='kano-profile';dlg.className='profile-dialog';dlg.setAttribute('aria-label','Your profile');document.body.append(dlg)
  dlg.innerHTML='<div class="modal-head"><h2>Your profile</h2><button type="button" id="profile-close" class="icon-btn" aria-label="Close profile">×</button></div><form id="profile-form" class="modal-body"><div class="profile-preview">'+avatarMarkup(profile,photoURL,active.email)+'<div><strong>'+escape(profile.name||'Your account')+'</strong><small>'+escape(active.email)+'</small></div></div>'+profileFields(profile)+'<div class="field"><label for="profile-photo">Upload your own photo</label><input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp"><small>Optional. Cropped to a square and compressed for sync.</small></div>'+(profile.photo?'<label class="profile-remove"><input id="profile-remove" type="checkbox">Use selected illustrated avatar instead of my photo</label>':'')+'<p class="auth-explain">Your profile syncs to your other devices. Only your account can download your picture.</p><button type="submit" class="primary">Save profile</button><p id="profile-message" role="status"></p>'+(await directory.legacyBackupAllowed(active.binding)?'<button class="secondary" type="button" id="profile-legacy">Export previous local workspace</button>':'')+'</form>'
  dlg.showModal();$('profile-close').onclick=()=>{if(!busy)dlg.close()}
  dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
  dlg.addEventListener('close',()=>{dlg.remove();profileDialog=null},{once:true})
  $('profile-legacy')?.addEventListener('click',()=>void legacyExport())
  $('profile-form').onsubmit=async e=>{
   e.preventDefault();if(busy)return;const out=$('profile-message'),btn=e.target.querySelector('[type=submit]');busy=true;btn.disabled=true
   try{
    if(!navigator.onLine)throw Error('Connect to the internet to save profile changes.')
    const next=formProfile(profile),file=$('profile-photo').files[0],remove=$('profile-remove')?.checked
    let pending=file?await compressPhoto(file):null
    if(remove)next.photo=null
    if(pending)next.photo={hash:await C.digest(pending),size:pending.size,mime:'image/jpeg'}
    await lock(async()=>{
     const client=await currentClient();if(pending)await client.upload(next.photo.hash,pending)
     const saved=await client.updateProfile(next),old=await directory.profiles.get(active.binding)
     const photo=saved.photo?(pending|| (old?.profile.photo?.hash===saved.photo.hash?old.photo:await client.download(saved.photo.hash,saved.photo.mime,saved.photo.size))):undefined
     await directory.profiles.put({binding:active.binding,profile:saved,photo});profile=saved
     photoURL=await stablePhoto(photo)
    })
    renderIdentity();dlg.querySelector('.profile-preview').innerHTML=avatarMarkup(profile,photoURL,active.email)+'<div><strong>'+escape(profile.name)+'</strong><small>'+escape(active.email)+'</small></div>';out.textContent='Profile saved.';out.dataset.error='false'
   }catch(error){out.textContent=error.message;out.dataset.error='true'}finally{busy=false;btn.disabled=false}
  }
 }
 async function enter(record,pointer){
  active=pointer;repo=new C.Repository(pointer.dbName)
  loading('Getting your notes ready.')
  const existing=await repo.load(),state=await repo.syncState()
  if(state?.binding&&state.binding!==pointer.binding)throw Error('Workspace belongs to another account. Data was left untouched.')
  if(!existing){
   const empty=Model.defaults();empty.notes=[];empty.spaces=[];empty.tagLibrary=[];empty.lastId=undefined
   await repo.commit(empty)
  }
  // New account/device: first pull is completed before the editor becomes visible.
  // No demo notes, legacy notes or previous account data are uploaded.
  if(!state){
   if(existing?.notes?.length)throw Error('Unbound notes found. Export them before connecting this account.')
   if(!navigator.onLine)throw Error('Connect to the internet to open this account for the first time.')
   await lock(async()=>{
    const client=await currentClient(),engine=new C.SyncEngine(repo,client,pointer.binding),info=await engine.inspect()
    await engine.attach(info.stats.count?'cloud':'merge',info.head)
   })
  }
  await directory.setActive(pointer);broadcast()
  const cached=await directory.profiles.get(pointer.binding)
  await loadProfile(!cached)
  root.hidden=true
  const managed={repo,profileSummary,openProfile,renderIdentity,registerGuard:fn=>{guard=fn},refreshProfile:loadProfile,signOut:async()=>{const current=await directory.active();if(current?.binding===active.binding)await directory.setActive(null);broadcast();location.reload()}}
  workspaceMounted=true
  await mount(managed)
  if(cached&&navigator.onLine)void loadProfile()
  window.addEventListener('focus',()=>{if(navigator.onLine)void loadProfile()})
  window.addEventListener('online',()=>void loadProfile())
 }
 async function signIn(e){
  e.preventDefault();if(busy)return;busy=true
  const signup=mode==='signup',btn=e.target.querySelector('[type=submit]');btn.disabled=true
  authEmail=$('account-email').value.trim()
  let nextRepo=null,record=null
  try{
   if(!navigator.onLine)throw Error('Connect to the internet to sign in.')
   const initial=signup?formProfile():undefined
   const password=$('account-password').value
   const client=new C.CloudClient(config,null,async r=>{record=r})
   const session=signup?await client.signUp(authEmail,password,initial):await client.signIn(authEmail,password)
   if(!session){markSent('confirm');gateScreen('confirm','Check your email for the verification code or confirmation link.');return}
   const pointer=await directory.route(record);nextRepo=new C.Repository(pointer.dbName)
   await lock(()=>nextRepo.setAuth(record));nextRepo.close();nextRepo=null
   await directory.setActive(pointer)
   await enter(record,pointer)
  }catch(error){if(!$('account-form'))gateScreen('signin',error.message);status(error.message,true)}
  finally{nextRepo?.close();busy=false;if(btn.isConnected)btn.disabled=false}
 }
 // Validate and route a persisted account without re-authenticating offline.
 try{
  if(/(?:access_token|refresh_token|error_description)=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)
  await directory.bootstrap(config);legacyAvailable=await directory.legacyBackupAllowed()
  const pointer=await directory.active()
  if(pointer){
   const candidate=new C.Repository(pointer.dbName)
   const record=await candidate.authRecord();candidate.close()
   if(record&&record.config.url===config.url&&C.bindingOf(record.config,record.session.user.id)===pointer.binding){
    await enter(record,pointer);return
   }
   await directory.setActive(null)
  }
  gateScreen()
 }catch(error){gateScreen('signin',error.message);status(error.message,true)}
}

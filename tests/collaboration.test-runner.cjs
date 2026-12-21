const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path')
const {createDemoServer}=require('../start-sync-demo.cjs')
const {CloudClient}=require('./generated/cloud.js'),{CollaborationClient}=require('./generated/collaboration.js')
const checks=[];function check(name,ok){assert(ok,name);checks.push(name);console.log('PASS',name)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const w=(title,...paragraphs)=>({title,document:{type:'doc',content:paragraphs.map(text=>({type:'paragraph',content:[{type:'text',text}]}))}})
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start(),config={url:origin+'/__kano_demo',key:'kano-local-demo',demo:true}
 const binary=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errs=[];let owner,member
 try{
  const desktop=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true})
  owner=await desktop.newPage();member=await phone.newPage()
  for(const p of [owner,member])p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',e.message)})
  const b=(p,name,exact=true)=>p.getByRole('button',{name,exact})
  const saved=p=>p.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:12000,state:'attached'})
  const synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({timeout:25000,state:'attached'})
  const close=p=>p.getByRole('dialog').getByRole('button',{name:'Close dialog',exact:true}).click()
  async function account(p,mobile=false){if(mobile){const menu=b(p,'Menu');if(!await menu.isVisible()){const back=b(p,'Back to notes',false);if(await back.isVisible())await back.click()}await menu.click()}await b(p,'Settings').click();await b(p,'Account & sync').click()}
  async function signup(p,email,mobile=false,attach=false){await p.goto(origin);await b(p,'Skip tour').click();await saved(p);if(attach){await p.locator('.capture').click();await p.locator('#note-title').fill('Film brainstorm');await p.locator('#note-body .tiptap').click();await p.keyboard.insertText('First paragraph');await p.keyboard.press('Enter');await p.keyboard.insertText('Second paragraph');await b(p,'Return to reading').click();await saved(p)}await account(p,mobile);await b(p,'Try local sync demo',false).click();await p.getByLabel('Email',{exact:true}).fill(email);await p.getByLabel('Password',{exact:true}).fill('test-password-123');await b(p,'Create account').click();await p.getByRole('dialog',{name:'Connect this workspace'}).waitFor({timeout:20000});if(attach){await b(p,'Upload this workspace',false).click();await p.locator('#operation-confirm').check();await b(p,'Connect & sync').click();await synced(p)}await close(p)}
  async function ownerPanel(){await b(owner,'Share note').click();await b(owner,'Invite people to collaborate').click();await owner.getByRole('dialog',{name:'Collaborate'}).waitFor()}
  async function inbox(){await account(member,true);await b(member,'Collaborations',false).click();await member.getByRole('dialog',{name:'Collaborations'}).waitFor();await b(member,'Refresh').waitFor()}
  async function waitStatus(p,pattern){await p.locator('#collab-live-status').getByText(pattern).waitFor({timeout:16000})}
  async function body(p,old,text){const el=p.locator('#collab-note-body .tiptap p').filter({hasText:old}).first();await el.click();await el.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r)});await p.keyboard.insertText(text);await p.locator('#collab-live-status').getByText(/Draft saved locally/).waitFor({timeout:3000})}
  async function waitBody(p,text){await p.locator('#collab-note-body .tiptap').getByText(text,{exact:true}).waitFor({timeout:16000})}
  await signup(owner,'owner@example.test',false,true);await signup(member,'member@example.test',true,false)
  const ownerId=demo.accounts.get('owner@example.test').id,memberId=demo.accounts.get('member@example.test').id
  const record=[...demo.workspaces.get(ownerId).records.values()].find(x=>x.entry.kind==='note'&&x.entry.payload.title==='Film brainstorm')
  const target={ownerId,noteId:record.entry.payload.id}
  const outsider=new CloudClient(config);await outsider.signUp('outsider@example.test','test-password-123')
  const memberApi=new CloudClient(config);await memberApi.signIn('member@example.test','test-password-123')
  const ownerApi=new CloudClient(config);await ownerApi.signIn('owner@example.test','test-password-123')
  const ownLive=new CollaborationClient(ownerApi,target),remoteLive=new CollaborationClient(memberApi,target),rogueLive=new CollaborationClient(outsider,target)
  check('account can join collaborations without uploading private workspace',!demo.workspaces.get(memberId)?.records.size)
  check('uninvited authenticated account cannot read or write note',await rogueLive.read()===null&&(await rogueLive.write(record.version,w('Attack','Attempt'))).reason==='unavailable')
  check('anonymous caller cannot invoke collaboration RPC',(await fetch(config.url+'/rest/v1/rpc/kano_collab_read',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({p_owner:ownerId,p_note_id:target.noteId})})).status===401)
  await ownerPanel();await owner.locator('#collab-email').fill(' MEMBER@example.test ');await b(owner,'Invite').click();await owner.getByText('Invitation pending',{exact:true}).waitFor()
  check('invitation uses normalized email and read-only default',demo.memberships.size===1&&[...demo.memberships.values()][0].email==='member@example.test'&&[...demo.memberships.values()][0].permission==='read')
  await owner.screenshot({path:path.join(__dirname,'../docs/collaboration-invite.png')})
  const id=[...demo.memberships.keys()][0]
  check('pending invite does not grant note content',await remoteLive.read()===null)
  check('outsider cannot see invitations or accept guessed membership ID',(await outsider.collaboration('kano_collab_inbox',{})).length===0&&!(await outsider.collaboration('kano_collab_accept',{p_id:id})).ok)
  check('outsider cannot change or delete membership',!(await outsider.collaboration('kano_collab_role',{p_id:id,p_permission:'edit'})).ok&&!(await outsider.collaboration('kano_collab_remove',{p_id:id})).ok)
  await inbox();check('invite displays sender identity before acceptance',await member.getByText('From owner@example.test',{exact:true}).isVisible());await b(member,'Accept').click();await b(member,'Open').waitFor();await b(member,'Open').click();await member.getByRole('dialog',{name:'Shared writing'}).waitFor()
  await waitBody(member,'First paragraph');check('accepted reader sees only formatted note; no edit button',!(await b(member,'Edit shared note').isVisible())&&(await remoteLive.read()).permission==='read')
  const rr=await remoteLive.read();check('reader cannot write via direct RPC',(await remoteLive.write(rr.version,w('Attack','No'))).reason==='readonly')
  check('unchanged revision returns tiny permission-checked response', (await memberApi.collaboration('kano_collab_read',{p_owner:ownerId,p_note_id:target.noteId,p_known:rr.version})).unchanged===true && (await remoteLive.read(rr)).title===rr.title)
  check('collaboration exposes title/document/version/role only',Object.keys(rr).sort().join(',')==='document,permission,title,version')
  check('private account pull is still isolated',(await memberApi.pull(0)).changes.length===0)
  owner.on('dialog',d=>d.accept());await owner.locator('[data-collab-role]').selectOption('edit');await owner.getByText('Joined',{exact:true}).waitFor()
  await b(member,'Edit shared note').waitFor({timeout:16000});check('owner role change takes effect in foreground session',await b(member,'Edit shared note').isVisible()&&await member.locator('#collab-live-role').innerText()==='Can edit')
  await b(owner,'Open shared writing').click();await owner.getByRole('dialog',{name:'Shared writing'}).waitFor();await b(owner,'Edit shared note').click();await b(member,'Edit shared note').click()
  check('shared mobile editor fits phone width',await member.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#modal').scrollWidth<=innerWidth+1))
  await member.screenshot({path:path.join(__dirname,'../docs/collaboration-mobile-edit.png')})
  // Disconnect recipient so independent paragraph edits share a common base.
  await phone.setOffline(true);await body(member,'Second paragraph','Member paragraph');await body(owner,'First paragraph','Owner paragraph');await waitStatus(owner,'Synced & saved')
  check('offline draft is retained on device',await member.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('kano-collab-draft-v1:'))))
  await phone.setOffline(false);await waitBody(member,'Owner paragraph');await waitStatus(member,'Synced & saved');await waitBody(owner,'Member paragraph')
  check('independent paragraphs converge on both authenticated sessions',(await ownLive.read()).document.content.flatMap(x=>(x.content??[]).map(t=>t.text)).filter(Boolean).join('|')==='Owner paragraph|Member paragraph')
  // Same block conflict, including close/reopen durable recovery.
  await phone.setOffline(true);await body(member,'Owner paragraph','My offline revision');await body(owner,'Owner paragraph','Other live revision');await waitStatus(owner,'Synced & saved')
  await close(member);await member.reload();await member.getByRole('button',{name:'Menu',exact:true}).waitFor();await phone.setOffline(false);await inbox();await b(member,'Recover').click()
  await member.getByText('Two edits need your attention.').waitFor({timeout:16000})
  check('overlap opens review with both drafts after reload',(await member.locator('#collab-conflict').innerText()).includes('My offline revision')&&(await member.locator('#collab-conflict').innerText()).includes('Other live revision'))
  await member.screenshot({path:path.join(__dirname,'../docs/collaboration-mobile-conflict.png')})
  member.on('dialog',d=>d.accept());await b(member,'Use latest').click();await waitBody(member,'Other live revision');await waitStatus(member,'Synced & saved')
  check('explicit use-latest resolves conflict, clears recovery draft',!(await member.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('kano-collab-draft-v1:')))))
  // Deliberate conflict replacement is a separate explicit decision, still version-checked.
  await b(member,'Edit shared note').click();await phone.setOffline(true);await body(member,'Other live revision','My chosen revision')
  await body(owner,'Other live revision','Other competing revision');await waitStatus(owner,'Synced & saved');await phone.setOffline(false)
  await member.getByText('Two edits need your attention.').waitFor({timeout:16000})
  await b(member,'Publish my draft').click();await waitStatus(member,'Synced & saved');await waitBody(owner,'My chosen revision')
  check('explicit publish-draft decision converges through CAS',(await ownLive.read()).document.content.some(x=>x.content?.some(t=>t.text==='My chosen revision')))
  // Direct stale version and illegal node must be rejected, even by an editor.
  const prior=rr.version;check('stale collaborator update cannot overwrite latest version',(await remoteLive.write(prior,w('Stale writer','Stale'))).reason==='conflict')
  const invalid=await fetch(config.url+'/rest/v1/rpc/kano_collab_write',{method:'POST',headers:{apikey:config.key,Authorization:'Bearer '+memberApi.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({p_owner:ownerId,p_note_id:target.noteId,p_expected:(await ownLive.read()).version,p_title:'Private link',p_document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:'secret'}}]},p_body:'',p_plain:''})})
  check('direct editor RPC rejects media-bearing payload',!invalid.ok)

  // Lost ack is idempotent.
  await b(member,'Edit shared note').click();demo.faults.loseCollabAck=true;const writes=demo.metrics.collabWrites
  await member.locator('#collab-title').fill('Renamed by member');await waitStatus(member,'Synced & saved');await owner.locator('#collab-title').evaluate(el=>el.value);await owner.waitForFunction(()=>document.querySelector('#collab-title')?.value==='Renamed by member')
  check('lost collaborative acknowledgment does not duplicate writes',demo.metrics.collabWrites===writes+1)
  // Downgrade during an offline edit keeps draft exportable but prevents publishing.
  await phone.setOffline(true);await body(member,'Member paragraph','Draft during downgrade');await ownerApi.collaboration('kano_collab_role',{p_id:id,p_permission:'read'});await phone.setOffline(false)
  await member.getByText('Two edits need your attention.').waitFor({timeout:16000})
  check('role downgrade preserves draft and disables publishing',!(await b(member,'Publish my draft').count())&&await b(member,'Export my draft').isVisible()&&(await remoteLive.read()).permission==='read')
  await b(member,'Use latest').click();await waitStatus(member,'Read only · up to date')
  await ownerApi.collaboration('kano_collab_role',{p_id:id,p_permission:'edit'});await b(member,'Edit shared note').waitFor({timeout:16000});await b(member,'Edit shared note').click()

  // Revocation while unpublished: server refuses, client retains a recovery copy.
  await phone.setOffline(true);await body(member,'Member paragraph','Unpublished after revoke');await ownerApi.collaboration('kano_collab_remove',{p_id:id});await phone.setOffline(false)
  await member.getByText('Access was removed or this note is unavailable.').waitFor({timeout:16000})
  check('revoked user cannot read and retains only their durable unpublished draft',await remoteLive.read()===null&&await b(member,'Export my draft').isVisible()&&!(await b(member,'Edit shared note').isVisible()))
  const download=member.waitForEvent('download');await b(member,'Export my draft').click();check('revoked user can export own local draft',(await download).suggestedFilename()==='Kano-collaboration-draft.md')
  await close(member);await close(owner);await synced(owner);await owner.waitForFunction(()=>document.querySelector('#note-title')?.innerText==='Renamed by member')
  check('owner personal workspace receives collaborative edits on return to reading',(await owner.locator('#note-body').innerText()).includes('My chosen revision'))
  // Reinvite, accept, archive via owner personal sync; restoration must not revive membership.
  const latest=await ownLive.read();await ownerApi.collaboration('kano_collab_invite',{p_note_id:target.noteId,p_expected:latest.version,p_email:'member@example.test',p_permission:'edit'})
  const next=[...demo.memberships.keys()][0];await memberApi.collaboration('kano_collab_accept',{p_id:next})
  check('reinvitation establishes a fresh membership',!!await remoteLive.read())
  const state=demo.workspaces.get(ownerId),row=state.records.get('note:'+target.noteId)
  const archive={...row.entry,payload:{...row.entry.payload,archived:true}}
  await ownerApi.push({head:state.head,opId:crypto.randomUUID(),changes:[archive]})
  check('archive invalidates all memberships',demo.memberships.size===0&&await remoteLive.read()===null)
  await ownerApi.push({head:state.head,opId:crypto.randomUUID(),changes:[{...archive,payload:{...archive.payload,archived:false}}]})
  check('restoring note does not silently restore collaboration',await remoteLive.read()===null)
  check('no browser runtime errors across both profiles',errs.length===0)
  console.log('COLLABORATION CHECKS PASSED:',checks.length)
 }catch(e){for(const [p,name] of [[owner,'owner'],[member,'member']])if(p){console.log(name, (await p.locator('body').innerText().catch(()=>'' )).slice(-2000));await p.screenshot({path:path.join(__dirname,'../docs/collaboration-failure-'+name+'.png')}).catch(()=>{})}throw e}
 finally{await browser.close();await new Promise(r=>demo.server.close(r))}
}
run().catch(e=>{console.error(e);process.exit(1)})

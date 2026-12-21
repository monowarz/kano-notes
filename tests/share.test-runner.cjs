const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path')
const {createDemoServer}=require('../start-sync-demo.cjs')
const {CloudClient}=require('./generated/cloud.js'),{GuestShare,parseShareUrl,makeShareUrl,newShareToken,shareTokenHash}=require('./generated/share.js')
const checks=[];function check(name,ok){assert(ok,name);checks.push(name);console.log('PASS',name)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start(),config={url:origin+'/__kano_demo',key:'kano-local-demo',demo:true}
 const binary=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errs=[]
 try{
  const ownerCtx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),guestCtx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true}),guest2Ctx=await browser.newContext({viewport:{width:1100,height:800},acceptDownloads:true})
  const owner=await ownerCtx.newPage(),guest=await guestCtx.newPage(),guest2=await guest2Ctx.newPage()
  for(const p of [owner,guest,guest2])p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERROR',e.message)})
  const button=(p,name,exact=true)=>p.getByRole('button',{name,exact})
  const saved=()=>owner.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:12000})
  const synced=()=>owner.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({timeout:25000})
  const close=()=>owner.getByRole('dialog').getByRole('button',{name:'Close dialog'}).click()
  const account=async()=>{await button(owner,'Settings').click();await button(owner,'Account & sync').click()}
  const syncNow=async()=>{await account();await button(owner,'Sync now',false).click();await synced();await close()}
  async function createLink(permission){
   await button(owner,'Share note').click();await owner.getByRole('dialog',{name:'Share note'}).waitFor()
   await owner.locator('input[name=share-permission][value='+permission+']').check({timeout:18000})
   await owner.locator('#operation-confirm').check();await owner.locator('#operation-submit').click()
   await owner.getByRole('dialog',{name:'Link ready'}).waitFor({timeout:15000})
   const url=await owner.locator('#share-url').inputValue();await button(owner,'Done').click();return url
  }
  async function bodyEdit(p,txt){await p.locator('#note-body .tiptap p').first().click();await p.keyboard.press('Control+a');await p.keyboard.insertText(txt)}
  await owner.goto(origin);await button(owner,'Skip tour').click();await saved()
  await owner.locator('.capture').click();await owner.locator('#note-title').fill('Shareable note');await bodyEdit(owner,'A shared idea');await button(owner,'Return to reading').click();await saved()
  await button(owner,'Share note').click();check('local-only note has no create-link action',await button(owner,'Account & sync').isVisible());await close()
  await account();await button(owner,'Try local sync demo',false).click();await owner.getByLabel('Email',{exact:true}).fill('share-owner@example.test');await owner.getByLabel('Password',{exact:true}).fill('test-password-123');await button(owner,'Create account').click()
  await button(owner,'Upload this workspace',false).click();await owner.locator('#operation-confirm').check();await button(owner,'Connect & sync').click();await owner.getByRole('dialog',{name:'Account & sync'}).waitFor({timeout:25000});await synced();await close()
  const readUrl=await createLink('read'),readData=parseShareUrl(readUrl)
  check('link has a 256-bit capability in fragment only',readData.token.length===64&&new URL(readUrl).search===''&&![...demo.shares.values()].some(l=>JSON.stringify(l).includes(readData.token)))
  await guest.goto(readUrl);await guest.getByRole('heading',{name:'Shareable note'}).waitFor()
  check('anonymous mobile guest sees only shared writing',await guest.locator('#guest-permission').innerText()==='Read only'&&await guest.locator('#note-body').innerText()==='A shared idea'&&await guest.locator('#app').count()===0)
  check('guest starts without opening personal IndexedDB',await guest.evaluate(async()=> (await indexedDB.databases()).length===0))
  check('mobile guest layout has no horizontal overflow',await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  check('read-only link has no editing control',await button(guest,'Edit note').count()===0)
  await guest.screenshot({path:path.join(__dirname,'../docs/share-mobile-read.png')})
  await button(guest,'Toggle dark mode').click();check('guest dark mode works',await guest.evaluate(()=>document.documentElement.dataset.theme==='dark'));await button(guest,'Toggle dark mode').click()
  await guest.locator('#note-body .tiptap').click();await guest.keyboard.insertText('attempted typing');check('read mode ignores typing',await guest.locator('#note-body').innerText()==='A shared idea')
  const anonRead=new GuestShare(config,readData.token),note=await anonRead.read()
  check('read RPC returns only content, version, permission, expiry',Object.keys(note).sort().join(',')==='document,expiresAt,permission,title,version')
  check('read capability cannot write via direct RPC',(await anonRead.write(note.version,'Pwned',note.document)).reason==='readonly')
  const outsider=new CloudClient(config);await outsider.signUp('outsider@example.test','test-password-123')
  check('other account cannot inspect owner share status',(await outsider.shareOwner('kano_share_status',{p_note_id:[...demo.shares.values()][0].key.slice(5)})).exists===false)
  check('other account list excludes owner links',(await outsider.shareOwner('kano_share_list',{})).length===0)
  await outsider.shareOwner('kano_share_revoke',{p_note_id:[...demo.shares.values()][0].key.slice(5)})
  check('other account cannot revoke owner link',!!await anonRead.read())
  const rogue=new GuestShare(config,'1'.repeat(64));check('incorrect random token reveals nothing',await rogue.read()===null)
  const editUrl=await createLink('edit'),editData=parseShareUrl(editUrl),editApi=new GuestShare(config,editData.token)
  check('rotation revokes preceding read link',await anonRead.read()===null)
  await button(guest,'Refresh shared note').click();await guest.getByRole('heading',{name:'Note unavailable'}).waitFor();check('revoked guest page clears displayed content',await guest.locator('#note-body').count()===0)
  await guest.goto(editUrl);await button(guest,'Edit note').waitFor();await guest2.goto(editUrl);await button(guest2,'Edit note').waitFor()
  await button(guest,'Edit note').click();await button(guest2,'Edit note').click()
  await guest.locator('#guest-title').fill('Guest updated title');await bodyEdit(guest,'A new shared idea')
  await guest2.locator('#guest-title').fill('Competing draft');await bodyEdit(guest2,'Keep my different draft')
  await guest.screenshot({path:path.join(__dirname,'../docs/share-mobile-edit.png')})
  check('guest editing shows explicit save and draft status',await button(guest,'Save changes').isEnabled()&&(await guest.locator('#guest-status').innerText()).includes('Unsaved draft'))
  await guestCtx.setOffline(true);await button(guest,'Save changes').click();await guest.getByText('Not confirmed · draft remains',{exact:true}).waitFor();
  check('disconnected guest save preserves draft and never claims success',await guest.locator('#guest-title').inputValue()==='Guest updated title'&&(await editApi.read()).title==='Shareable note')
  await guestCtx.setOffline(false)
  await guest.locator('#note-body .tiptap').click();await guest.keyboard.press('Control+a');await button(guest,'Bold').click()
  await button(guest,'Save changes').click();try{await guest.getByText('Saved to shared note',{exact:true}).waitFor({timeout:10000})}catch(e){console.log('SAVE DIAGNOSTIC',await guest.locator('#guest-status').innerText(),await guest.locator('#guest-message').innerText(),demo.metrics);await guest.screenshot({path:path.join(__dirname,'../docs/share-failure.png')});throw e}
  check('edit link updates original note', (await editApi.read()).title==='Guest updated title')
  check('shared rich-text formatting survives save',JSON.stringify((await editApi.read()).document).includes('bold'))
  await button(guest2,'Save changes').click();await guest2.getByText('Not saved · newer version exists',{exact:true}).waitFor()
  check('concurrent draft remains and no overwrite',await guest2.locator('#guest-title').inputValue()==='Competing draft'&&(await editApi.read()).title==='Guest updated title')
  const [download]=await Promise.all([guest2.waitForEvent('download'),button(guest2,'Download draft').click()]);check('conflicting draft can export Markdown',download.suggestedFilename()==='Kano-shared-draft.md')
  guest2.on('dialog',d=>d.accept());await button(guest2,'Load latest').click();await guest2.getByRole('heading',{name:'Guest updated title'}).waitFor()
  await syncNow();check('owner receives guest title and body via existing sync',await owner.locator('#note-title').innerText()==='Guest updated title'&&(await owner.locator('#note-body').innerText()).includes('A new shared idea'))
  const first=await editApi.read()
  const raw=async(payload)=>fetch(config.url+'/rest/v1/rpc/kano_share_write',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify(payload)})
  const base={p_token:editData.token,p_expected:first.version,p_title:'Bad doc',p_document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:'private12345'}}]},p_body:'',p_plain:''}
  check('direct guest image insertion rejected',(await raw(base)).status===400)
  check('direct guest unknown node rejected',(await raw({...base,p_document:{type:'doc',content:[{type:'script',text:'bad'}]}})).status===400)
  check('direct guest malformed nesting rejected',(await raw({...base,p_document:{type:'doc',content:[{type:'text',text:'invalid'}]}})).status===400)
  const beforeMeta=[...demo.workspaces.values()].find(s=>s.records.has([...demo.shares.values()][0].key)),noteKey=[...demo.shares.values()][0].key
  const originalMeta=beforeMeta.records.get(noteKey).entry.payload
  const validDoc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Server confirmed'}]}]}
  demo.faults.loseShareAck=true;try{await editApi.write(first.version,'Retry safe',validDoc)}catch{}
  const writes=demo.metrics.sharedWrites,ack=await editApi.write(first.version,'Retry safe',validDoc)
  check('lost guest save acknowledgment is idempotent',ack.ok&&demo.metrics.sharedWrites===writes)
  const meta=beforeMeta.records.get(noteKey).entry.payload
  check('guest edit preserves private note metadata',meta.space===originalMeta.space&&JSON.stringify(meta.tags)===JSON.stringify(originalMeta.tags)&&meta.id===originalMeta.id&&meta.favorite===originalMeta.favorite)
  check('guest capability cannot call private workspace pull',(await fetch(config.url+'/rest/v1/rpc/kano_sync_pull',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:'{"p_since":0}'})).status===401)
  await syncNow();await account();await button(owner,'Shared links',false).click();await owner.getByRole('dialog',{name:'Shared links'}).waitFor();check('owner can manage active share from account settings',await owner.getByRole('dialog',{name:'Shared links'}).getByText('Retry safe',{exact:true}).waitFor().then(()=>true))
  await owner.screenshot({path:path.join(__dirname,'../docs/share-owner-list.png')})
  owner.on('dialog',d=>d.accept());await button(owner,'Revoke',{exact:true}).click();await owner.getByText('No active sharing links.').waitFor();check('owner revocation stops reads and writes',await editApi.read()===null&&(await editApi.write(ack.note.version,'No',validDoc)).reason==='unavailable');await close()
  const expireUrl=await createLink('read'),expire=new GuestShare(config,parseShareUrl(expireUrl).token);[...demo.shares.values()][0].expires=Date.now()-1
  check('expired capability is rejected',await expire.read()===null)
  const archiveUrl=await createLink('read'),archiveApi=new GuestShare(config,parseShareUrl(archiveUrl).token)
  await button(owner,'Note actions').click();await button(owner,'Archive note').click();await synced()
  check('synced archive permanently revokes capability',await archiveApi.read()===null&&demo.shares.size===0)
  await owner.locator('.capture').click();await owner.locator('#note-title').fill('Private connection note');await bodyEdit(owner,'Standalone before link');await button(owner,'Return to reading').click();await synced()
  const privateUrl=await createLink('read'),privateApi=new GuestShare(config,parseShareUrl(privateUrl).token)
  check('text note shares before a private link is added',!!await privateApi.read())
  await button(owner,'Edit note').click();await owner.locator('#note-body .tiptap').click();await owner.keyboard.press('Control+End');await owner.keyboard.press('Enter');await button(owner,'Link a note').click()
  await owner.locator('#link-search').fill('Reading list');await owner.locator('#link-search').press('Enter');await owner.locator('#note-body [data-kano-note-link]').waitFor()
  await button(owner,'Return to reading').click();await synced()
  check('synced private link revokes previously public capability',await privateApi.read()===null&&demo.shares.size===0)
  await button(owner,'Share note').click();await owner.getByText('Sharing currently supports text-only active notes, including rich formatting. Images, GIFs and private note links remain private.',{exact:true}).waitFor();check('private linked note cannot create public share',await owner.locator('#operation-submit').count()===0);await close()
  await owner.locator('.capture').click();await owner.locator('#note-title').fill('Private image note');await bodyEdit(owner,'Private image');const [file]=await Promise.all([owner.waitForEvent('filechooser'),button(owner,'Insert image or GIF').click()]);await file.setFiles(path.join(__dirname,'fixtures','animated.gif'));await owner.locator('.kano-media img').waitFor();await button(owner,'Return to reading').click();await synced()
  await button(owner,'Share note').click();await owner.getByText('Sharing currently supports text-only active notes, including rich formatting. Images, GIFs and private note links remain private.',{exact:true}).waitFor()
  check('image note cannot create a share capability',await owner.locator('#operation-submit').count()===0);await close()
  await guest.goto(origin);await guest.getByRole('button',{name:'Skip tour'}).waitFor({timeout:15000});check('leaving guest view restores separate personal workspace',await guest.locator('#app').count()===1)
  check('guest requests and navigation cause no uncaught errors',errs.length===0)
  console.log('SHARE CHECKS PASSED:',checks.length)
 }finally{await browser.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

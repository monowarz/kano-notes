const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {createDemoServer}=require('../start-sync-demo.cjs')
const {CloudClient}=require('./generated/cloud.js')
const passed=[]
function check(label,ok){assert(ok,label);passed.push(label);console.log('PASS',label)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start()
 const binary=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[]
 try{
  const desktop=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true})
  const a=await desktop.newPage(),b=await phone.newPage()
  for(const p of [a,b])p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)})
  const button=(p,name,exact=true)=>p.getByRole('button',{name,exact}),body=p=>p.locator('#note-body .tiptap')
  const saved=p=>p.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:12000,state:'attached'})
  const synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({timeout:25000,state:'attached'})
  const modeRead=async p=>{const btn=button(p,'Return to reading');if(await btn.isVisible())await btn.click()}
  const openSettings=async(p,mobile=false)=>{
   if(mobile){const menu=p.getByRole('button',{name:'Menu',exact:true});if(await menu.isVisible())await menu.click();else{const back=p.getByRole('button',{name:'Back to notes',exact:false});if(await back.isVisible())await back.click();await p.getByRole('button',{name:'Menu',exact:true}).click()}}
   await button(p,'Settings').click();await button(p,'Account & sync').click();await p.getByRole('dialog',{name:'Account & sync'}).waitFor()
  }
  const close=async p=>{const btn=p.getByRole('dialog').getByRole('button',{name:'Close dialog',exact:true});if(await btn.isVisible())await btn.click()}
  const syncNow=async(p,mobile=false)=>{await openSettings(p,mobile);const btn=button(p,'Sync now',false);await btn.click();await synced(p);await close(p)}
  const title=async(p,text)=>{await p.locator('#note-title').fill(text)}
  const editBody=async(p,text)=>{await body(p).locator('p').first().click();await p.keyboard.press('Control+a');await p.keyboard.insertText(text)}
  const auth=async(p,signup,email='kano-test@example.test')=>{
   await button(p,'Try local sync demo',false).click();await p.getByLabel('Email',{exact:true}).fill(email);await p.getByLabel('Password',{exact:true}).fill('test-only-password');await button(p,signup?'Create account':'Sign in').click();await p.getByRole('dialog',{name:'Connect this workspace'}).waitFor({timeout:20000})
  }
  const attach=async(p,choice)=>{await button(p,choice,false).click();await p.locator('#operation-confirm').check();await p.getByRole('dialog',{name:'Confirm connection'}).getByRole('button',{name:choice==='Use cloud workspace'?'Use cloud workspace':'Connect & sync',exact:true}).click();await p.getByRole('dialog',{name:'Account & sync'}).waitFor({timeout:25000});await synced(p);await close(p)}
  // Desktop first device. No remote calls or uploads before explicit consent.
  await a.goto(origin);await button(a,'Skip tour').click();await saved(a)
  await a.locator('.capture').click();await title(a,'Sync QA note');await body(a).locator('p').first().click();await a.keyboard.insertText('Original shared thought');await saved(a)
  const [chooser]=await Promise.all([a.waitForEvent('filechooser'),button(a,'Insert image or GIF').click()]);await chooser.setFiles(path.join(__dirname,'fixtures','animated.gif'));await a.locator('.kano-media img').waitFor();await saved(a)
  await button(a,'Edit tags').click();await a.getByLabel('Create a new tag').fill('Sync Test');await a.getByLabel('New tag color',{exact:true}).selectOption('#926796');await button(a,'Add').click();await button(a,'Save tags').click();await saved(a)
  await modeRead(a);await openSettings(a);check('account UI optional; no remote activity without consent',demo.metrics.pushes===0)
  await auth(a,true);check('authenticated review does not upload notes or assets',demo.metrics.pushes===0&&demo.metrics.uploads===0)
  await a.screenshot({path:path.join(__dirname,'../docs/sync-review.png')})
  await attach(a,'Upload this workspace')
  check('first account acknowledges workspace and media',demo.metrics.applied>0&&demo.metrics.uploads===2);await a.screenshot({path:path.join(__dirname,'../docs/sync-desktop.png')})
  // Independent mobile profile retrieves actual records and media over HTTP.
  await b.goto(origin);await button(b,'Skip tour').click();await saved(b)
  await openSettings(b,true);await auth(b,false);await b.screenshot({path:path.join(__dirname,'../docs/sync-mobile-review.png')})
  await attach(b,'Use cloud workspace')
  await button(b,'Sync QA note').click();await b.locator('.kano-media img').waitFor()
  check('separate mobile workspace downloads note, color tag and GIF poster', (await body(b).innerText()).includes('Original shared thought')&&await b.locator('.doc-meta [data-value="Sync Test"]').getAttribute('style')==='--tag-color:#926796'&&await button(b,'Play GIF').isVisible())
  check('mobile workspace width fits viewport',await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  // Offline write on device A. Device B can independently change metadata.
  await desktop.setOffline(true);await button(a,'Edit note').click();await title(a,'Edited offline on desktop');await modeRead(a);await a.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor()
  check('offline editing is durable and never claims synced',await a.locator('#note-title').innerText()==='Edited offline on desktop')
  await a.reload();await a.locator('#note-title').waitFor();try{await a.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor({timeout:8500})}catch(e){console.log('offline reload diagnostic',await a.locator('#save-status').innerText(),await a.evaluate(()=>({online:navigator.onLine,hosted:KanoPWA.getState().hosted,secure:isSecureContext,controller:!!navigator.serviceWorker.controller})));throw e}check('cold offline reload keeps account and local edit',await a.locator('#note-title').innerText()==='Edited offline on desktop')
  // Favorite remote metadata change while desktop is offline.
  await button(b,'Add to favorites').click();await synced(b)
  await desktop.setOffline(false);await synced(a);check('reconnect merges independent favorite and title',await a.locator('#note-title').innerText()==='Edited offline on desktop'&&await button(a,'Remove from favorites').isVisible())
  // Pull latest desktop title on phone, through mobile Settings.
  await b.reload();await b.locator('#note-title').waitFor({state:'attached'});await synced(b)
  await button(b,'Edited offline on desktop').click();check('mobile receives offline title',await b.locator('#note-title').innerText()==='Edited offline on desktop')
  // Both edit same title offline. A uploads first, B reconnects and creates a conflict copy.
  await desktop.setOffline(true);await phone.setOffline(true)
  await button(a,'Edit note').click();await title(a,'Desktop concurrent version');await modeRead(a);await a.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor()
  await button(b,'Edit note').click();await title(b,'Phone concurrent version');await modeRead(b);await b.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor()
  await desktop.setOffline(false);await synced(a)
  await phone.setOffline(false);await synced(b)
  // The note list on the phone may be hidden while reading; reload opens the library.
  await b.reload();await synced(b)
  check('concurrent edit generates one visible conflict copy',await button(b,'Phone concurrent version (conflict copy)').count()===1&&await button(b,'Desktop concurrent version').count()===1)
  await a.reload();await synced(a);check('both devices receive conflict copy',await button(a,'Phone concurrent version (conflict copy)').count()===1)
  // Simulate an accepted push with missing HTTP acknowledgment.
  const replayBaseline=demo.metrics.replayed,appliedBaseline=demo.metrics.applied
  demo.faults.loseNextAck=true
  await button(a,'Desktop concurrent version').click();await button(a,'Edit note').click();await title(a,'Acknowledgment recovery');await modeRead(a)
  // Wait for the server's actual receipt replay, not a potentially stale DOM save label.
  const deadline=Date.now()+28000;while((demo.faults.loseNextAck||demo.metrics.replayed===replayBaseline)&&Date.now()<deadline)await wait(100)
  await synced(a)
  console.log('ack diagnostic',JSON.stringify({fault:demo.faults.loseNextAck,replayed:demo.metrics.replayed-replayBaseline,applied:demo.metrics.applied-appliedBaseline,visible:await button(a,'Acknowledgment recovery').count()}))
  check('lost HTTP acknowledgment retried without duplicate records',!demo.faults.loseNextAck&&demo.metrics.replayed>replayBaseline&&demo.metrics.applied===appliedBaseline+1&&await button(a,'Acknowledgment recovery').count()===1)
  // Pause, edit, verify no pushes, reload and resume.
  await openSettings(a);await button(a,'Pause sync',false).click();await a.getByText('Saved locally · sync paused',{exact:true}).first().waitFor();await close(a)
  const before=demo.metrics.pushes;await button(a,'Edit note').click();await title(a,'Paused edit');await modeRead(a);await a.locator('#save-status').getByText('Saved locally · sync paused',{exact:true}).waitFor();await wait(1700)
  check('paused workspace makes no outgoing changes',demo.metrics.pushes===before)
  await a.reload();await a.locator('#save-status').getByText('Saved locally · sync paused',{exact:true}).waitFor();await openSettings(a);await button(a,'Resume sync',false).click();await synced(a);await close(a);check('resume acknowledges saved paused edits',await a.locator('#note-title').innerText()==='Paused edit')
  // A batch imported while connected enters the same durable sync pipeline as written notes.
  const [importPicker]=await Promise.all([a.waitForEvent('filechooser'),a.locator('[data-action=import]').first().click()])
  await importPicker.setFiles(path.join(__dirname,'fixtures','linked-import.zip'));await a.getByRole('dialog',{name:'Review import'}).waitFor()
  await button(a,'Import 2 notes').click();await a.locator('#note-title').filter({hasText:'Portable one'}).waitFor();await synced(a)
  await b.reload();await synced(b);await button(b,'Portable one').click();await b.locator('.kano-media img').waitFor()
  check('imported batch and embedded image sync to a second device', (await body(b).innerText()).includes('From ZIP')&&await b.locator('li[data-type=taskItem] input').isChecked())
  const sourceLink=b.locator('#note-body [data-kano-note-link]');await sourceLink.waitFor();await sourceLink.click();await b.locator('#note-title').filter({hasText:'two'}).waitFor()
  check('private link navigates between imported copies on second device', (await body(b).innerText()).includes('Plain # literal **text**'))
  await button(a,'Paused edit').click();await synced(a)
  // Sign out retains local note and prevents another account's accidental upload.
  await openSettings(a);await button(a,'Sign out',false).click();await a.locator('#operation-confirm').check();await a.getByRole('dialog',{name:'Sign out'}).getByRole('button',{name:'Sign out',exact:true}).click();await a.getByRole('dialog',{name:'Account & sync'}).waitFor();await close(a);await saved(a);check('sign-out retains local workspace and clears authenticated status',await a.locator('#note-title').innerText()==='Paused edit')
  await openSettings(a);await auth(a,true,'other-test@example.test');check('new account has empty cloud and waits for user consent',await a.getByText('0',{exact:true}).count()>=1&&await button(a,'Upload this workspace',false).isVisible());await close(a)
  // Direct API contract: unauthenticated and cross-account media deny access.
  const config={url:origin+'/__kano_demo',key:'kano-local-demo',demo:true};const other=new CloudClient(config);await other.signIn('other-test@example.test','test-only-password')
  check('different authenticated account cannot see prior account notes',(await other.pull(0)).changes.length===0)
  const mediaKey=[...demo.media.keys()][0];let denied=await fetch(config.url+'/storage/v1/object/authenticated/kano-media/'+mediaKey,{headers:{apikey:config.key,Authorization:'Bearer '+other.session.access_token}})
  check('different account cannot download another account media',denied.status===403)
  const anon=await fetch(config.url+'/rest/v1/rpc/kano_sync_pull',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:'{"p_since":0}'})
  check('anonymous requests cannot pull private workspace',anon.status===401)
  // Force expiry: the actual client refresh endpoint rotates token then authenticated pull succeeds.
  other.session.expires_at=0;const oldToken=other.session.refresh_token;await other.pull(0);check('session refresh rotates persisted token and keeps identity',oldToken!==other.session.refresh_token)
  // Actual Phase 3 schema-v2 upgrade at the same origin, including stored media.
  const legacyContext=await browser.newContext({viewport:{width:1280,height:800}})
  const legacy=await legacyContext.newPage()
  await legacy.route(origin+'/phase3-fixture',r=>r.fulfill({status:200,contentType:'text/html',path:path.join(__dirname,'fixtures','phase3-preview.html')}))
  await legacy.goto(origin+'/phase3-fixture');await legacy.getByRole('button',{name:'Skip tour'}).click();await saved(legacy)
  await legacy.locator('.capture').click();await title(legacy,'Phase 3 upgrade note');await body(legacy).locator('p').first().click();await legacy.keyboard.insertText('Prior version content');await saved(legacy)
  const [legacyFile]=await Promise.all([legacy.waitForEvent('filechooser'),button(legacy,'Insert image or GIF').click()]);await legacyFile.setFiles(path.join(__dirname,'fixtures','animated.gif'));await legacy.locator('.kano-media img').waitFor();await saved(legacy)
  await modeRead(legacy);await legacy.goto(origin);await saved(legacy);await legacy.locator('.kano-media img').waitFor()
  check('actual Phase 3 database upgrades in place with note and GIF intact',await legacy.locator('#note-title').innerText()==='Phase 3 upgrade note'&&(await body(legacy).innerText()).includes('Prior version content'))
  await legacyContext.close()
  check('no uncaught page errors',errors.length===0)
  await desktop.close();await phone.close()
  console.log('SYNC CHECKS PASSED:',passed.length)
 }finally{await browser.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

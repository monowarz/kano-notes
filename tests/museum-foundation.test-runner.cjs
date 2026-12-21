const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {createDemoServer}=require('../start-sync-demo.cjs')
const check=(label,ok)=>{assert(ok,label);console.log('PASS',label)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.resolve(__dirname,'../previews/Kano-Preview.html')))})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port
 const demo=createDemoServer({port:0}),origin=await demo.start(),accountURL=origin+'/?account-demo=1'
 const exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[]
 const context=await browser.newContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']})
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message))
 const btn=(name)=>p.getByRole('button',{name,exact:true}),ed=p.locator('#note-body .tiptap')
 const handle=p.locator('#note-body .kano-block-handle')
 const texts=()=>ed.locator(':scope > *').evaluateAll(els=>els.map(e=>e.textContent))
 const save=()=>p.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({state:'attached',timeout:15000})
 const menu=async(label,action)=>{await ed.getByText(label,{exact:true}).hover();await handle.click();await btn(action).click()}
 try{
 await p.goto(url);await btn('Skip tour').click();await save()
 check('read-only note does not expose block handle',!await handle.isVisible())
 await p.locator('.capture').click();await p.locator('#note-title').fill('Museum foundation QA')
 await ed.locator('p').click();await p.keyboard.insertText('Alpha');await p.keyboard.press('Enter');await btn('Bold').click();await p.keyboard.insertText('Beta');await p.keyboard.press('Enter');await p.keyboard.insertText('Gamma')
 check('three top-level blocks and visible handle',await handle.isVisible()&&JSON.stringify(await texts())==='["Alpha","Beta","Gamma"]')
 await menu('Beta','Move up');check('move preserves bold mark',JSON.stringify(await texts())==='["Beta","Alpha","Gamma"]'&&await ed.locator('p').first().locator('strong').innerText()==='Beta')
 await btn('Undo edit (Ctrl or ⌘ Z)').click();check('move undo restores block order',JSON.stringify(await texts())==='["Alpha","Beta","Gamma"]')
 await btn('Redo edit (Ctrl or ⌘ Shift Z)').click();check('move redo restores block order',JSON.stringify(await texts())==='["Beta","Alpha","Gamma"]')
 await menu('Gamma','Duplicate block');check('duplicate creates independent block',JSON.stringify(await texts())==='["Beta","Alpha","Gamma","Gamma"]')
 await ed.locator('p').last().hover();await handle.click();await btn('Delete block').click();check('delete acts on exactly one repeated paragraph',JSON.stringify(await texts())==='["Beta","Alpha","Gamma"]')
 // A real mouse drag from the last paragraph to above the first.
 await ed.getByText('Gamma',{exact:true}).hover();await wait(80);const h=await handle.boundingBox(),first=await ed.locator('p').first().boundingBox()
 await p.mouse.move(h.x+h.width/2,h.y+h.height/2);await p.mouse.down();await p.mouse.move(h.x+h.width/2,first.y+1,{steps:12});await p.mouse.up()
 check('desktop drag moves whole block without selecting text',JSON.stringify(await texts())==='["Gamma","Beta","Alpha"]')
 await ed.getByText('Beta',{exact:true}).hover();await handle.click();await btn('Copy block').click();check('copy includes Markdown formatting', (await p.evaluate(()=>navigator.clipboard.readText())).includes('**Beta**'))
 await btn('Return to reading').click();await save()
 check('read mode hides editing controls',!await handle.isVisible())
 await p.reload();await save();check('read reload keeps reordered structured content',JSON.stringify(await texts())==='["Gamma","Beta","Alpha"]'&&await ed.locator('strong').innerText()==='Beta')
 await btn('Edit tags').click();await p.locator('#new-tag').fill('Museum unique');await p.locator('#new-tag-color').selectOption('#b87587');await btn('Add').click();await btn('Save tags').click();await save()
 check('new tag uses chosen fixed palette',await p.locator('.doc-meta [data-value="Museum unique"]').getAttribute('style')==='--tag-color:#b87587')
 await btn('Edit tags').click();check('no free-form color input in tags dialog',await p.locator('#tag-form input[type=color]').count()===0)
 await btn('Change color for Museum unique').click();await btn('Blue').click();await btn('Save tags').click();await save();check('existing tag can be recolored with a preset',await p.locator('.doc-meta [data-value="Museum unique"]').getAttribute('style')==='--tag-color:#527a9b')
 await btn('Edit tags').click();await p.getByRole('dialog',{name:'Edit tags'}).getByRole('button',{name:'Museum unique',exact:true}).click();await btn('Save tags').click();await save();await btn('Edit tags').click();check('unused tag disappears immediately without sync deletion',await btn('Museum unique').count()===0)
 await p.locator('#new-tag').fill('Draft unused');await btn('Add').click();await btn('Draft unused').click();await btn('Save tags').click();await save();await btn('Edit tags').click();check('unselected draft never persists',await btn('Draft unused').count()===0);await btn('Cancel').click()
 await p.setViewportSize({width:390,height:844});await p.reload();await save();await p.getByRole('button',{name:'Museum foundation QA',exact:true}).click();await btn('Edit note').click()
 await ed.getByText('Alpha',{exact:true}).click();await handle.click();check('mobile-sized menu fits screen',await p.locator('.kano-block-menu').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}));await btn('Move up').click();check('mobile-sized move up works',JSON.stringify(await texts())==='["Gamma","Alpha","Beta"]')
 await p.screenshot({path:'/tmp/kano-museum-phase0-mobile.png'})
 await context.close()
 // Chromium's actual emulated touch pointer input, separate from width tests.
 const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const phone=await touch.newPage();phone.on('pageerror',e=>errors.push(e.message))
 await phone.goto(url);await phone.getByRole('button',{name:'Skip tour'}).tap()
 await phone.locator('.mobile-capture').tap();await phone.locator('#note-title').fill('Touch block QA')
 const touchEd=phone.locator('#note-body .tiptap'),touchHandle=phone.locator('#note-body .kano-block-handle')
 await touchEd.locator('p').tap();await phone.keyboard.insertText('Touch one');await phone.keyboard.press('Enter');await phone.keyboard.insertText('Touch two')
 await touchEd.getByText('Touch one',{exact:true}).tap();await touchHandle.waitFor();await wait(100)
 const hb=await touchHandle.boundingBox(),cdp=await touch.newCDPSession(phone)
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:hb.x+hb.width/2,y:hb.y+hb.height/2}]})
 await wait(550);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 check('emulated touch long-hold opens the block menu',await phone.locator('.kano-block-menu').isVisible())
 await phone.getByRole('button',{name:'Move down',exact:true}).tap()
 check('touch move preserves two paragraphs',JSON.stringify(await touchEd.locator(':scope > p').allTextContents())==='["Touch two","Touch one"]')
 await touch.close()
 // Five separate account registrations and isolated second-device sign-ins
 const synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 const login=async(p,i,signup)=>{
  const button=name=>p.getByRole('button',{name,exact:true})
  await p.goto(accountURL);await p.getByRole('heading',{name:'Welcome back.'}).waitFor()
  if(signup){await button('Create account').click();await p.getByLabel('Full name').fill('Museum User '+i);await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check()}
  await p.getByLabel('Email',{exact:true}).fill('museum'+i+'@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click()
  await p.locator('#app').waitFor({state:'visible',timeout:30000});if(await button('Skip tour').isVisible())await button('Skip tour').click();await synced(p)
 }
 for(let i=1;i<=5;i++){
  const c=await browser.newContext({viewport:{width:1280,height:900}}),q=await c.newPage();q.on('pageerror',e=>errors.push(e.message))
  await login(q,i,true);check('account '+i+' starts with an empty isolated library',await q.locator('.note-card').count()===0)
  await q.locator('.capture').click();await q.locator('#note-title').fill('Private museum '+i);await q.locator('#note-body .tiptap').click();await q.keyboard.insertText('Only this account: '+i);await q.getByRole('button',{name:'Return to reading',exact:true}).click();await synced(q);await c.close()
 }
 for(let i=1;i<=5;i++){
  const c=await browser.newContext({viewport:{width:1280,height:900}}),q=await c.newPage();q.on('pageerror',e=>errors.push(e.message))
  await login(q,i,false);check('account '+i+' logs in on fresh device with only its own note',await q.locator('.note-card').count()===1&&await q.getByRole('button',{name:'Private museum '+i,exact:true}).isVisible()&&(await q.locator('#note-body .tiptap').innerText()).includes('Only this account: '+i));await c.close()
 }
 check('no browser page errors',errors.length===0)
 }finally{await browser.close();server.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

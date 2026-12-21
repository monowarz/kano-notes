const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {createDemoServer}=require('../start-sync-demo.cjs')
const check=(label,ok)=>{assert(ok,label);console.log('PASS',label)}
async function run(){
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.resolve(__dirname,'../previews/Kano-Preview.html')))})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port
 const demo=createDemoServer({port:0}),origin=await demo.start(),accountURL=origin+'/?account-demo=1'
 const exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[],button=(p,name)=>p.getByRole('button',{name,exact:true}),card=(p,name)=>p.locator('.note-card').filter({has:p.locator('.note-title',{hasText:name})}),saved=p=>p.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({state:'attached',timeout:15000}),synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 const capture=async(p,title,body)=>{await p.locator('.quick-capture').click();if(title)await p.locator('#quick-card-title').fill(title);await p.locator('#quick-card-body').fill(body);await button(p,'Save card').click();await p.locator('#quick-card-form').waitFor({state:'hidden'})}
 try{
 const c=await browser.newContext({viewport:{width:1440,height:900}}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message))
 await p.goto(url);await button(p,'Skip tour').click();await saved(p)
 check('all existing notes appear as documents',await p.locator('.note-card').count()===7&&await p.locator('.quick-note').count()===0)
 await capture(p,'','**Literal** text\nSecond thought');await saved(p)
 const note=p.locator('.quick-note');await note.waitFor();const id=await note.getAttribute('data-id')
 check('quick capture creates a title-optional card',await note.getAttribute('aria-label')==='**Literal** text')
 check('quick capture does not interpret Markdown syntax',JSON.stringify(await p.locator('#note-body .tiptap > p').allTextContents())===JSON.stringify(['**Literal** text','Second thought'])&&await p.locator('#note-body strong').count()===0)
 await button(p,'Quick edit').click();await p.locator('#quick-card-title').fill('A later thought');await p.locator('#quick-card-body').fill('A later revision\nSecond thought');await button(p,'Save changes').click();await saved(p)
 check('quick edit preserves identity',await note.getAttribute('data-id')===id)
 await button(p,'Cards').click();check('Cards facet isolates card',await p.locator('.note-card').count()===1)
 await button(p,'Documents').click();check('Documents facet isolates existing notes',await p.locator('.note-card').count()===7)
 await button(p,'Cards').click();await button(p,'Edit tags').click();await p.locator('#new-tag').fill('Reflection');await button(p,'Add').click();await button(p,'Save tags').click();await saved(p)
 await button(p,'Filter by tags').click();await p.getByRole('dialog').getByRole('button',{name:'Reflection',exact:true}).click();await button(p,'Done').click();check('tag filter combines with item type',await p.locator('.quick-note').count()===1)
 await p.locator('.search-launch').click();await p.locator('#search-input').fill('A later revision');await p.locator('.search-result').first().click();check('global search finds card by its body',await p.locator('#note-title').innerText()==='A later thought')
 await p.reload();await saved(p);check('reload persists card type and body',await p.locator('.quick-note').getAttribute('data-id')===id)
 await button(p,'Edit note').click();await p.locator('#note-body .tiptap').click();await p.keyboard.press('End');await button(p,'Bold').click();await p.keyboard.insertText(' Bold');await button(p,'Return to reading').click();await saved(p)
 await button(p,'Quick edit').click();check('rich card quick edit safely opens full editor',await p.locator('#note-body .tiptap').getAttribute('contenteditable')==='true'&&await p.locator('#note-body strong').count()===1)
 await button(p,'Return to reading').click();await saved(p);await button(p,'Cards').click();await p.screenshot({path:'/tmp/kano-phase1-desktop.png'})
 await button(p,'All').click();await button(p,'Expand library').click();check('expanded gallery keeps all item types and hides the reader',await p.locator('.app.library-expanded').count()===1&&await p.locator('.note-card').count()===8&&!await p.locator('#main-content').isVisible());await p.screenshot({path:'/tmp/kano-phase1-gallery.png'});await p.locator('.quick-note').click();check('opening gallery item returns to reading layout',await p.locator('.app.library-expanded').count()===0&&await p.locator('#main-content').isVisible())
 await p.locator('.quick-document-actions [data-action=convert-card]').click();await saved(p)
 check('convert preserves identity, formatting and tags',await p.locator('.note-card[data-id="'+id+'"]').count()===1&&await p.locator('.quick-note').count()===0&&(await p.locator('#note-body strong').innerText()).trim()==='Bold'&&await p.locator('.doc-meta [data-value=Reflection]').count()===1)
 await button(p,'Back to notes').click();await p.evaluate(()=>sessionStorage.setItem('kano-layout','split'));await p.setViewportSize({width:390,height:844});await p.reload();await saved(p);await capture(p,'Mobile card','A tiny screen thought');await saved(p);await p.locator('[data-action=back]').click();await button(p,'Cards').click()
 check('mobile cards accessible with no document overflow',await p.locator('.quick-note').count()===1&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.screenshot({path:'/tmp/kano-phase1-mobile.png'});await c.close()
 const login=async(p,i,signup)=>{
  await p.goto(accountURL);await p.getByRole('heading',{name:'Welcome back.'}).waitFor()
  if(signup){await button(p,'Create account').click();await p.getByLabel('Full name').fill('Museum User '+i);await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check()}
  await p.getByLabel('Email',{exact:true}).fill('library'+i+'@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click()
  await p.locator('#app').waitFor({state:'visible',timeout:30000});if(await button(p,'Skip tour').isVisible())await button(p,'Skip tour').click();await synced(p)
 }
 for(let i=1;i<=5;i++){
  const ctx=await browser.newContext({viewport:{width:1280,height:900}}),q=await ctx.newPage();q.on('pageerror',e=>errors.push(e.message))
  await login(q,i,true);check('account '+i+' starts empty',await q.locator('.note-card').count()===0)
  if(i===1)await ctx.setOffline(true)
  await capture(q,'Private card '+i,'Secret card content '+i)
  if(i===1){await q.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor({state:'attached',timeout:15000});check('account can create a card offline and save it locally',await q.locator('.quick-note').count()===1);await ctx.setOffline(false)}
  await synced(q)
  await q.locator('.capture').click();await q.locator('#note-title').fill('Private document '+i);await q.locator('#note-body .tiptap').click();await q.keyboard.insertText('Secret doc content '+i);await button(q,'Return to reading').click();await synced(q);await ctx.close()
 }
 for(let i=1;i<=5;i++){
  const ctx=await browser.newContext({viewport:{width:1280,height:900}}),q=await ctx.newPage();q.on('pageerror',e=>errors.push(e.message))
  await login(q,i,false)
  check('account '+i+' sees only its own card and document on another device',await q.locator('.note-card').count()===2&&await button(q,'Private card '+i).isVisible()&&await button(q,'Private document '+i).isVisible())
  await button(q,'Cards').click();check('account '+i+' sync preserves card classification',await q.locator('.quick-note').count()===1)
  await ctx.close()
 }
 const post=async(route,body,token)=>{const res=await fetch(origin+'/__kano_demo/'+route,{method:'POST',headers:{apikey:'kano-local-demo','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:res.status,data:await res.json()}}
 const auth=await post('auth/v1/token?grant_type=password',{email:'library1@example.test',password:'test-only-password'}),token=auth.data.access_token
 const pull=()=>post('rest/v1/rpc/kano_sync_pull',{p_since:0},token)
 const initial=(await pull()).data,record=initial.changes.find(e=>e.kind==='note'&&e.payload.itemType==='card')
 const legacy=structuredClone(record);delete legacy.payload.itemType;legacy.payload.title='Edited by old version'
 const push=await post('rest/v1/rpc/kano_sync_push',{p_expected:initial.head,p_op_id:crypto.randomUUID(),p_changes:[legacy]},token)
 const updated=(await pull()).data.changes.find(e=>e.key===record.key)
 check('older client payload omitting type keeps card marker on sync server',push.data.ok&&updated.payload.itemType==='card'&&updated.payload.title==='Edited by old version')
 check('no browser runtime errors',errors.length===0)
 }finally{await browser.close();server.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

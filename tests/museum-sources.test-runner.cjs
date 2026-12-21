const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {createDemoServer}=require('../start-sync-demo.cjs')
const check=(label,ok)=>{assert(ok,label);console.log('PASS',label)}
const bytes=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n')
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start(),url=origin+'/?account-demo=1'
 const exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[],btn=(p,label)=>p.getByRole('button',{name:label,exact:true}),synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 const create=async(i,signup,viewport={width:1440,height:900})=>{
  const context=await browser.newContext({viewport,serviceWorkers:'block',acceptDownloads:true})
  await context.route('https://i.ytimg.com/**',r=>r.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(path.join(__dirname,'fixtures','word-test.png'))}))
  await context.route('https://www.youtube-nocookie.com/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<p>Mock provider player</p>'}))
  await context.route('**/api/source-preview?**',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({title:'Automatic source title',author:'Example creator'})}))
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url);await p.getByRole('heading',{name:'Welcome back.'}).waitFor()
  if(signup){await btn(p,'Create account').click();await p.getByLabel('Full name').fill('Source User '+i);await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check()}
  await p.getByLabel('Email',{exact:true}).fill('source'+i+'@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click()
  await p.locator('#app').waitFor({state:'visible',timeout:30000});if(await btn(p,'Skip tour').isVisible())await btn(p,'Skip tour').click();await synced(p)
  return {context,p}
 }
 const capture=async(p,kind,{url,title,reflection,file,preview=true})=>{
  await btn(p,'Add source').click();await btn(p,kind).click()
  if(url)await p.locator('#source-url').fill(url);if(title)await p.locator('#source-title').fill(title)
  if(reflection)await p.locator('#source-reflection').fill(reflection);if(file)await p.locator('#source-file').setInputFiles(file)
  if(url&&!preview)await p.locator('#source-preview-opt').uncheck()
  await btn(p,'Save source').click();await p.locator('#source-form').waitFor({state:'hidden',timeout:15000})
 }
 try{
  for(let i=1;i<=5;i++){
   const {context,p}=await create(i,true)
   check('account '+i+' starts with an empty private library',await p.locator('.note-card').count()===0)
   if(i===1){
    await context.setOffline(true)
    await capture(p,'Save a link',{url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',reflection:'Private reflection 1'})
    await p.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor({state:'attached',timeout:15000})
    check('offline link captured with editable reflection',await p.locator('#note-body .tiptap').innerText()==='Private reflection 1')
    check('no embedded player created without user action',await p.locator('#source-player iframe').count()===0)
    await context.setOffline(false);await synced(p)
    await p.locator('#note-title').getByText('Automatic source title',{exact:true}).waitFor({timeout:15000})
    check('online enrichment applies public title and author',await p.locator('.source-file-info').innerText().then(s=>s.includes('Example creator')))
    await btn(p,'Add timestamp').click();await p.locator('#moment-time').fill('1:23');await p.locator('#moment-text').fill('Important moment');await btn(p,'Save moment').click()
    await btn(p,'1:23').click();await p.locator('#source-player iframe').waitFor()
    check('timestamp opens official player with start seconds and intentional referrer',await p.locator('#source-player iframe').getAttribute('src')==='https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=83'&&await p.locator('#source-player iframe').getAttribute('referrerpolicy')==='strict-origin-when-cross-origin')
    const iframe=p.locator('#source-player iframe');await iframe.evaluate(el=>el.dataset.qa='untouched');await btn(p,'Edit note').click();check('switching to writing preserves the running player',await iframe.getAttribute('data-qa')==='untouched');await btn(p,'Return to reading').click();
    await synced(p);await p.screenshot({path:'/tmp/kano-phase2-source-desktop.png'})
    await capture(p,'Upload image or GIF',{title:'Private GIF',reflection:'Visual inspiration',file:path.join(__dirname,'fixtures','animated.gif')});await synced(p)
    check('standalone GIF has an image asset in the document',await p.locator('#note-body [data-kano-image]').count()>0||await p.locator('#note-body img').count()>0)
    await capture(p,'Upload PDF',{title:'Private PDF',reflection:'PDF insight',file:{name:'test.pdf',mimeType:'application/pdf',buffer:bytes}});await synced(p)
    const downloadPromise=p.waitForEvent('download');await btn(p,'Download PDF').click();const download=await downloadPromise
    check('PDF download keeps the original bytes',fs.readFileSync(await download.path()).equals(bytes))
    await btn(p,'PDFs').click();check('PDF type filter isolates PDF',await p.locator('.note-card').count()===1)
    await btn(p,'Images').click();check('image type filter isolates GIF',await p.locator('.note-card').count()===1)
    await btn(p,'Links').click();check('link type filter isolates source',await p.locator('.note-card').count()===1)
    await btn(p,'Filter by tags').click();await p.locator('#source-provider-filter').selectOption('instagram');check('provider filter excludes unrelated YouTube source',await p.locator('.note-card').count()===0);await p.locator('#modal [data-action=filter-clear]').click()
    await btn(p,'Expand library').click();await p.locator('[data-source-asset] img').waitFor({timeout:10000});check('gallery renders local image thumbnail',await p.locator('[data-source-asset] img').evaluate(img=>img.src.startsWith('blob:')));await p.screenshot({path:'/tmp/kano-phase2-gallery.png'})
   }else{
    await capture(p,'Save a link',{url:'https://example.com/inspiration-'+i,title:'Private source '+i,reflection:'Private reflection '+i,preview:false});await synced(p)
   }
   await context.close()
  }
  for(let i=1;i<=5;i++){
   const {context,p}=await create(i,false,i===1?{width:390,height:844}:undefined)
   check('account '+i+' sees only its own sources on a second device',await p.locator('.note-card').count()===(i===1?3:1))
   if(i===1){
    await btn(p,'Links').click();await btn(p,'Automatic source title').click();check('private reflection and timestamp synced to another device',await p.locator('#note-body .tiptap').innerText()==='Private reflection 1'&&await btn(p,'1:23').count()===1)
    await p.screenshot({path:'/tmp/kano-phase2-source-mobile.png'});check('mobile reader fits viewport',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await p.locator('[data-action=back]').click();await btn(p,'All').click();check('mobile gallery fits viewport',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:'/tmp/kano-phase2-gallery-mobile.png'})
    await btn(p,'Private PDF').click();const downloadPromise=p.waitForEvent('download');await btn(p,'Download PDF').click();check('PDF bytes synced unchanged to another device',fs.readFileSync(await (await downloadPromise).path()).equals(bytes))
   }else{await btn(p,'Private source '+i).click();check('account '+i+' reflection private and synced',await p.locator('#note-body .tiptap').innerText()==='Private reflection '+i)}
   await context.close()
  }
  const post=async(route,body,token)=>{const res=await fetch(origin+'/__kano_demo/'+route,{method:'POST',headers:{apikey:'kano-local-demo','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:res.status,data:await res.json()}}
  const auth=await post('auth/v1/token?grant_type=password',{email:'source1@example.test',password:'test-only-password'}),token=auth.data.access_token
  const pull=()=>post('rest/v1/rpc/kano_sync_pull',{p_since:0},token)
  const before=(await pull()).data,record=before.changes.find(e=>e.kind==='note'&&e.payload.museumSource?.type==='pdf')
  const legacy=structuredClone(record);delete legacy.payload.museumSource;legacy.payload.title='Older client edit'
  const push=await post('rest/v1/rpc/kano_sync_push',{p_expected:before.head,p_op_id:crypto.randomUUID(),p_changes:[legacy]},token)
  const after=(await pull()).data.changes.find(e=>e.key===record.key)
  check('old client editing reflection does not erase private original PDF',push.data.ok&&after.payload.museumSource.data===record.payload.museumSource.data&&after.payload.title==='Older client edit')
  check('no browser runtime errors',errors.length===0)
 }finally{await browser.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

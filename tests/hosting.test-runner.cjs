const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {staticHandler}=require('../tools/static-server.cjs'),http=require('node:http')
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),release=require('../dist/release.json')
let old=false,requests=[],serverOffline=false,blockedRequests=[]
const handler=staticHandler({dir:dist,canonical:true,onRequest:p=>requests.push(p),override:rel=>old&&['index.html','sw.js','manifest.webmanifest'].includes(rel)?fs.readFileSync(path.join(__dirname,'fixtures','legacy-v1',rel)):null})
const server=http.createServer((req,res)=>{if(serverOffline){blockedRequests.push(new URL(req.url,'http://localhost').pathname);res.writeHead(503);return res.end('Offline test: origin unavailable')}handler(req,res)})
const verify=(label,test)=>{assert(test,label);console.log('PASS',label)}
;(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/'
 const executablePath=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const active=page=>page.waitForFunction(id=>globalThis.KanoPWA?.getState().ready&&globalThis.KanoPWA.getState().version===id,release.build,{timeout:30000})
 const save=page=>page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({state:'attached'})
 try{
  // 1. Recreate EXACT former redirect crash, then recover without clearing data.
  old=true
  const ctx=await browser.newContext()
  let page=await ctx.newPage();await page.goto(url);await page.getByRole('button',{name:'Skip tour'}).click();await page.waitForFunction(()=>KanoPWA.getState().ready)
  await page.getByRole('button',{name:'New note',exact:false}).first().click();await page.locator('#note-title').fill('Migration note');await page.getByRole('button',{name:'Return to reading'}).click();await save(page)
  let failed=false;const broken=await ctx.newPage()
  try{await broken.goto(url,{timeout:10000})}catch(e){failed=/ERR_FAILED/i.test(e.message)}
  verify('legacy Cloudflare-style redirect reproduces ERR_FAILED',failed)
  await page.close();await broken.close();old=false
  page=await ctx.newPage();await page.goto(url+'recovery.html')
  await page.getByRole('button',{name:'Repair application files'}).click()
  await page.getByText(/workspace data was left untouched/).waitFor()
  verify('independent recovery page unregisters only Kano shell',await page.locator('#status').innerText().then(t=>t.includes('left untouched')))
  await page.close();page=await ctx.newPage();await page.goto(url);await active(page);await save(page)
  verify('legacy workspace retained after modular architecture upgrade',await page.locator('#note-title').innerText()==='Migration note')
  verify('all expected external app assets cached',await page.evaluate(async files=>{
   const key=(await caches.keys()).find(k=>k.startsWith('kano-shell:/:'))
   const cache=await caches.open(key)
   return (await Promise.all(files.map(x=>cache.match(new URL(x.path,location.href))))).every(x=>x&&!x.redirected)
  },release.files))
  await page.reload();await active(page)
  verify('normal root navigation succeeds after worker activation',await page.locator('#note-title').innerText()==='Migration note')
  // Browser service-worker update checks can bypass page network emulation.
  // Refuse all origin responses too; no shell asset can be served from the network.
  const before=requests.length;serverOffline=true;blockedRequests=[]
  await ctx.setOffline(true);await page.close();page=await ctx.newPage();await page.goto(url);await active(page)
  await page.waitForFunction(()=>document.querySelector('#note-title')?.innerText==='Migration note')
  verify('cold offline startup loads external JavaScript, CSS and data',await page.locator('#note-title').innerText()==='Migration note'&&requests.length===before&&blockedRequests.every(p=>p==='/sw.js'))
  await page.goto(url+'index.html');await active(page)
  verify('explicit index.html offline navigation succeeds',await page.locator('#note-title').innerText()==='Migration note')
  verify('offline origin never served an app asset',requests.length===before&&blockedRequests.every(p=>p==='/sw.js'))
  await ctx.close();serverOffline=false
  // 2. Clean mobile and desktop profiles under canonical routing.
  for(const [width,mobile] of [[390,true],[1440,false]]){
   const profile=await browser.newContext({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile})
   const p=await profile.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message))
   await p.goto(url);await p.getByRole('button',{name:'Skip tour'}).click();await save(p);await active(p)
   await p.reload();await active(p);await save(p)
   await profile.setOffline(true);await p.reload();await active(p);await save(p)
   verify(width+'px fresh install, online reload and cold offline reload',errors.length===0&&await p.locator('#app').isVisible())
   if(width===1440&&process.env.KANO_SUPABASE_URL&&process.env.KANO_SUPABASE_PUBLIC_KEY){
    await profile.setOffline(false)
    await p.getByRole('button',{name:'Settings',exact:true}).click();await p.getByRole('button',{name:'Account & sync',exact:false}).click()
    await p.getByRole('button',{name:'Connect Supabase account',exact:false}).click()
    verify('production public cloud config is prefilled without manual credentials',await p.locator('#cloud-url').inputValue()===new URL(process.env.KANO_SUPABASE_URL).origin&&await p.locator('#cloud-key').inputValue()===process.env.KANO_SUPABASE_PUBLIC_KEY.trim()&&await p.locator('#cloud-password').inputValue()==='')
   }
   await profile.close()
  }
  console.log('HOSTING CHECKS PASSED:',process.env.KANO_SUPABASE_URL&&process.env.KANO_SUPABASE_PUBLIC_KEY?11:10)
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1})

// Actual deployed static asset verification. No Supabase login, no remote note writes.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path')
const release=require('../dist/release.json'),url=new URL(process.env.KANO_LIVE_URL||'https://kano.monowarz137.workers.dev/')
assert.equal(url.protocol,'https:')
assert.equal(url.hostname,'kano.monowarz137.workers.dev','Do not accidentally test or disclose data to another deployment')
const wait=ms=>new Promise(r=>setTimeout(r,ms)),sha=bytes=>'sha256-'+crypto.createHash('sha256').update(bytes).digest('base64')
;(async()=>{
 let remote
 for(let i=0;i<15;i++){
  try{const r=await fetch(new URL('release.json',url),{cache:'no-store',signal:AbortSignal.timeout(10000)});if(r.ok){remote=await r.json();if(remote.build===release.build)break}}catch{}
  await wait(4000)
 }
 assert.equal(remote?.build,release.build,'Wrong production build (or propagation delay)')
 for(const file of release.files){
  const r=await fetch(new URL(file.path,url),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
  assert(r.ok,'Missing live asset: '+file.path);assert.equal(sha(Buffer.from(await r.arrayBuffer())),file.integrity,'Hosted asset changed: '+file.path)
 }
 const worker=await fetch(new URL('sw.js',url),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
 assert(worker.ok&&sha(Buffer.from(await worker.arrayBuffer()))===sha(fs.readFileSync(path.join(__dirname,'../dist/sw.js'))),'Wrong deployed service worker')
 const shell=await fetch(url,{cache:'no-store'})
 assert(shell.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"),'Missing production CSP header')
 console.log('PASS actual hosted release bytes, canonical paths and security header')
 const invalidPreview=await fetch(new URL('api/source-preview?id=invalid',url),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
 assert.equal(invalidPreview.status,400,'The narrowly scoped source-preview Worker route was not deployed or is not validating IDs')
 assert(invalidPreview.headers.get('content-type')?.includes('application/json'),'Source API must return JSON, not the app shell')
 console.log('PASS hosted source-preview validation route (no external provider call)')
 const exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath(),browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  let page=await context.newPage();await page.goto(url.href)
  await page.getByRole('heading',{name:'Welcome back.'}).waitFor({timeout:30000})
  await page.getByText('Ready offline',{exact:true}).waitFor({timeout:30000})
  assert.equal(await page.locator('#app').isVisible(),false,'Private workspace is visible without sign-in')
  await page.close();await context.setOffline(true);page=await context.newPage();await page.goto(url.href)
  await page.getByRole('heading',{name:'Welcome back.'}).waitFor({timeout:30000})
  assert.equal(await page.locator('#app').isVisible(),false,'Offline sign-in gate exposed private workspace')
  console.log('PASS actual production login gate loads, installs offline and cold-boots without exposing a workspace (no account credentials used)')
  await context.close()
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})

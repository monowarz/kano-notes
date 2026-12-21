const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),passed=[]
const check=(name,ok)=>{assert(ok,name);passed.push(name);console.log('PASS',name)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const original=fs.readFileSync(path.join(dist,'index.html')),worker=fs.readFileSync(path.join(dist,'sw.js'),'utf8')
let release=0,requests=0
const makeVersion=(id,html)=>{
 const oldHash=crypto.createHash('sha256').update(original).digest('base64'),newHash=crypto.createHash('sha256').update(html).digest('base64')
 return worker.replace(/const BUILD='[^']+'/,"const BUILD='"+id+"'").replace(oldHash,newHash)
}
const updated=Buffer.from(original.toString().replace('<title>Kano — Your notes</title>','<title>Kano — Your notes (update test)</title>'))
const updatedWorker=makeVersion('test-update-2',updated)
const brokenWorker=updatedWorker.replace('test-update-2','test-broken-3')
const server=http.createServer((req,res)=>{
 requests++;const pathname=new URL(req.url,'http://localhost').pathname
 if(pathname==='/legacy'){res.setHeader('Content-Type','text/html');return res.end(fs.readFileSync(path.join(__dirname,'fixtures/phase2-preview.html')))}
 if(!pathname.startsWith('/kano/')){res.writeHead(404);return res.end()}
 const relative=pathname.slice(6)||'index.html';if(relative.includes('..')){res.writeHead(404);return res.end()}
 const file=path.join(dist,relative);if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',relative.endsWith('.css')?'text/css':relative.endsWith('.woff')?'font/woff':relative.endsWith('.svg')?'image/svg+xml':relative.endsWith('.js')?'text/javascript':relative.endsWith('.json')||relative.endsWith('.webmanifest')?'application/manifest+json':relative.endsWith('.png')?'image/png':'text/html; charset=utf-8')
 res.setHeader('Cache-Control','no-cache')
 if(relative==='sw.js'&&release)return res.end(release===1?updatedWorker:brokenWorker)
 if(relative==='index.html'&&release)return res.end(release===1?updated:original)
 res.end(fs.readFileSync(file))
})
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,url=origin+'/kano/'
 const binary=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),errors=[]
  let page=await context.newPage();page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)})
  const button=(name,exact=true)=>page.getByRole('button',{name,exact}), body=()=>page.locator('#note-body .tiptap')
  const saved=()=>page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:15000})
  const setTitle=async title=>{await page.locator('#note-title').fill(title);await saved()}
  const close=()=>button('Close dialog').click()
  const settings=async(label)=>{await button('Settings').click();await button(label,false).click()}
  const ready=()=>page.waitForFunction(()=>globalThis.KanoPWA?.getState().ready===true,undefined,{timeout:25000})
  const openNote=async title=>{await button(title).click();await page.locator('#note-title').filter({hasText:title}).waitFor()}
  const upload=async(file)=>{const [chooser]=await Promise.all([page.waitForEvent('filechooser'),button('Insert image or GIF').click()]);await chooser.setFiles(file)}
  const backupDownload=async()=>{await settings('Backup & recovery');const [d]=await Promise.all([page.waitForEvent('download'),button('Create a backup',false).click()]);const p=await d.path();const bytes=fs.readFileSync(p);await page.getByRole('dialog',{name:'Backup & recovery'}).getByText('Create a backup',{exact:true}).waitFor();return {bytes,name:d.suggestedFilename()}}
  const choose=async(bytes)=>{const [chooser]=await Promise.all([page.waitForEvent('filechooser'),button('Restore from backup',false).click()]);await chooser.setFiles({name:'test.kano',mimeType:'application/vnd.kano.backup',buffer:bytes})}
  // Create an actual version-1 IndexedDB workspace at the same origin.
  await page.goto(origin+'/legacy');await button('Skip tour').click();await saved()
  await page.locator('.capture').click();await setTitle('Phase 2 preserved note');await body().locator('p').first().click();await page.keyboard.insertText('Migrates across schema upgrade');await saved()
  await page.goto(url);await ready();await saved()
  check('existing Phase 2 note migrated at the same origin',await page.locator('#note-title').innerText()==='Phase 2 preserved note'&&(await body().innerText()).includes('Migrates'))
  const manifest=JSON.parse(fs.readFileSync(path.join(dist,'manifest.webmanifest')))
  check('manifest has relative scope and standalone icons',manifest.scope==='./'&&manifest.start_url==='./'&&manifest.display==='standalone'&&manifest.icons.some(i=>i.purpose==='maskable'))
  check('service worker controls nested hosted path',await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/kano/sw.js')))
  await settings('Install & offline');await page.getByText('Ready offline',{exact:true}).waitFor();check('install settings reflect verified offline cache',true);await page.screenshot({path:path.join(root,'docs/pwa-install.png')});await close()
  await page.evaluate(async()=>{const keys=await caches.keys(),name=keys.find(k=>k.startsWith('kano-shell:/kano/:'));await (await caches.open(name)).delete(new URL('./icons/kano-192.png',location.href).href);await KanoPWA.refresh()})
  await settings('Install & offline');await page.getByText('Offline files need repair',{exact:true}).waitFor()
  await button('Repair offline files',false).click();await page.getByText('Ready offline',{exact:true}).waitFor()
  check('explicit cache repair restores missing offline asset',true);await close()
  await button('Edit note').click();await body().locator('p').first().click();await page.keyboard.press('End');await page.keyboard.insertText(' and restored');await saved()
  await upload(path.join(__dirname,'fixtures','transparent-large.png'));await page.locator('.kano-media img').first().waitFor();await saved()
  await upload(path.join(__dirname,'fixtures','animated.gif'));await page.locator('.kano-media img').nth(1).waitFor();await saved()
  await button('Edit tags').click();await page.getByLabel('Create a new tag').fill('Offline');await page.getByLabel('New tag color',{exact:true}).selectOption('#b87587');await button('Add').click();await button('Save tags').click();await saved()
  await button('Return to reading').click();await saved()
  const before=requests
  await page.close();await context.setOffline(true);page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url);await ready();await saved()
  check('cold offline navigation loads real note and both media assets',await page.locator('#note-title').innerText()==='Phase 2 preserved note'&&await page.locator('.kano-media img').count()===2)
  check('offline tag color persists',await page.locator('.doc-meta [data-value=Offline]').getAttribute('style')==='--tag-color:#b87587')
  check('cold offline startup makes no requests to server',requests===before)
  await button('Edit note').click();await setTitle('Offline edit');await button('Return to reading').click();await saved();await page.reload();await ready();await saved()
  check('offline edit durable after reload',await page.locator('#note-title').innerText()==='Offline edit')
  const backup=await backupDownload();check('complete backup downloads while offline',backup.name.endsWith('.kano')&&backup.bytes.subarray(0,8).toString()==='KANO3B01'&&backup.bytes.length>1000)
  await page.screenshot({path:path.join(root,'docs/pwa-backup.png')});await close()
  await button('Edit note').click();await setTitle('Changed since backup');await button('Return to reading').click();await saved()
  await settings('Backup & recovery');const corrupt=Buffer.from(backup.bytes);corrupt[corrupt.length-1]^=1;await choose(corrupt);await page.getByText('Could not complete this action',{exact:true}).waitFor();check('corrupt backup rejected before replacement',await page.locator('#note-title').innerText()==='Changed since backup');await button('Back').click()
  await choose(backup.bytes);await page.getByText('Backup verified',{exact:true}).waitFor();check('restore requires explicit confirmation',await button('Restore workspace').isDisabled());await page.screenshot({path:path.join(root,'docs/pwa-restore.png')});await page.locator('#operation-confirm').check();await button('Restore workspace').click();await page.getByText('Workspace restored',{exact:true}).waitFor()
  check('restored workspace includes note, original media and tag',await page.locator('#note-title').innerText()==='Offline edit'&&await page.locator('.doc-meta [data-value=Offline]').count()===1&&await page.locator('.kano-media img').count()===2)
  await settings('Backup & recovery');await button('Undo last restore',false).click();await page.locator('#operation-confirm').check();await button('Restore previous workspace').click();await page.getByText('Previous workspace restored',{exact:true}).waitFor()
  check('undo last restore returns replaced state',await page.locator('#note-title').innerText()==='Changed since backup')
  await context.setOffline(false);await page.evaluate(()=>KanoPWA.refresh())
  await settings('Local storage');await button('Review unused images',false).click();await page.getByText('Nothing to remove',{exact:true}).waitFor();check('cleanup does not remove referenced images',true);await close()
  // Simulate a fingerprinted module from the previous coherent release.
 await page.evaluate(async()=>{const name=(await caches.keys()).find(k=>k.startsWith('kano-shell:/kano/:'));const cache=await caches.open(name);await cache.put(new URL('./assets/chunk-OLDTEST1.js',location.href),new Response('/* previous release chunk */',{headers:{'Content-Type':'text/javascript'}}));});
 // Explicit update: stage a fully verified release, retain old title until apply.
  release=1;await settings('Install & offline');await button('Check for updates',false).click()
  await page.waitForFunction(()=>KanoPWA.getState().waiting===true,{},{timeout:25000})
  check('new release waits without replacing active app',!(await page.title()).includes('update test'))
  await button('Apply ready update',false).click();await page.waitForFunction(()=>document.title.includes('update test'),{},{timeout:25000});await ready();await saved()
  check('explicit update preserves notes and media',await page.locator('#note-title').innerText()==='Changed since backup'&&await page.locator('.kano-media img').count()===2)
  await context.setOffline(true);
  check('previous fingerprinted chunk remains available to an older tab',await page.evaluate(async()=>{const r=await fetch('./assets/chunk-OLDTEST1.js');return r.ok&&(await r.text()).includes('previous release chunk')}));
  await context.setOffline(false);
  // Broken deployment hash: reject install; current version still cold-boots.
  release=2;await page.evaluate(async()=>{try{await KanoPWA.checkUpdates()}catch{}})
  await wait(1400)
  check('integrity-mismatched deployment never becomes ready to apply',await page.evaluate(()=>!KanoPWA.getState().waiting))
  await context.setOffline(true);await page.reload();await ready();await saved()
  check('old active release remains available after failed update', (await page.title()).includes('update test')&&await page.locator('#note-title').innerText()==='Changed since backup')
  check('no uncaught page errors',errors.length===0)
  // A separate context proves portable restore, not merely data retained in one database.
  release=1
  const fresh=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,isMobile:true,hasTouch:true});const mobile=await fresh.newPage()
  await mobile.goto(url);await mobile.getByRole('button',{name:'Skip tour'}).click()
  await mobile.waitForFunction(()=>globalThis.KanoPWA?.getState().ready===true)
  await mobile.getByRole('button',{name:'Menu',exact:true}).click();await mobile.getByRole('button',{name:'Settings',exact:true}).click();await mobile.getByRole('button',{name:'Backup & recovery',exact:false}).click()
  const [chooser]=await Promise.all([mobile.waitForEvent('filechooser'),mobile.getByRole('button',{name:'Restore from backup',exact:false}).click()]);await chooser.setFiles({name:'transfer.kano',mimeType:'application/vnd.kano.backup',buffer:backup.bytes})
  await mobile.getByText('Backup verified',{exact:true}).waitFor();await mobile.screenshot({path:path.join(root,'docs/pwa-mobile-restore.png')});await mobile.locator('#operation-confirm').check();await mobile.getByRole('button',{name:'Restore workspace',exact:true}).click();await mobile.getByText('Workspace restored',{exact:true}).waitFor()
  await mobile.getByRole('button',{name:'Offline edit',exact:true}).click();await mobile.locator('.kano-media img').nth(1).waitFor()
  check('mobile-width separate context restores portable backup and both images',await mobile.locator('#note-title').innerText()==='Offline edit')
  check('mobile restore layout fits viewport',await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await fresh.close();await context.close()
  console.log('PWA CHECKS PASSED:',passed.length)
 }finally{await browser.close();server.close()}
}
run().catch(e=>{console.error(e);server.close();process.exitCode=1})

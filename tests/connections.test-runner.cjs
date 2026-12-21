const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {ZipReader}=require('./generated/zip.js')
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),passed=[]
const check=(name,ok)=>{assert(ok,name);passed.push(name);console.log('PASS',name)}
const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(n.includes('..')||!fs.existsSync(path.join(dist,n))){res.writeHead(404);return res.end()}res.setHeader('Content-Type',n.endsWith('.css')?'text/css':n.endsWith('.woff')?'font/woff':n.endsWith('.svg')?'image/svg+xml':n.endsWith('.js')?'text/javascript':n.endsWith('.webmanifest')?'application/manifest+json':n.endsWith('.png')?'image/png':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(dist,n)))})
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/'
 const binary=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 let page,context,errors=[]
 try{
  context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});page=await context.newPage();page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)})
  const b=(name,exact=true)=>page.getByRole('button',{name,exact}),body=()=>page.locator('#note-body .tiptap'),link=()=>body().locator('[data-kano-note-link]'),saved=()=>page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:15000})
  const waitTitle=async t=>{await page.locator('#note-title').filter({hasText:t}).waitFor();await saved()}
  const open=async t=>{await b(t).click();await waitTitle(t)}
  const more=async name=>{await b('Note actions').click();await b(name).click()}
  const close=()=>b('Close dialog').click()
  const picker=()=>page.getByRole('dialog',{name:'Link a note'})
  const chooseLink=async query=>{await picker().waitFor();await page.locator('#link-search').fill(query);await page.locator('#link-search').press('Enter');await saved()}
  const chooseImport=async files=>{const [f]=await Promise.all([page.waitForEvent('filechooser'),page.locator('[data-action=import]').first().click()]);await f.setFiles(files)}
  await page.goto(url);await b('Skip tour').click();await saved();await page.waitForFunction(()=>KanoPWA.getState().ready===true,{},{timeout:25000})
  await context.setOffline(true)
  await page.locator('.capture').click();await page.locator('#note-title').fill('A connected thought');await body().locator('p').first().click();await page.keyboard.insertText('Research this angle');await page.keyboard.press('Shift+Home')
  await b('Link a note').click();await picker().waitFor()
  check('link picker preserves selected words',await picker().getByText('Research this angle',{exact:true}).isVisible());await page.locator('#link-search').fill('visual storytelling')
  await page.screenshot({path:path.join(root,'docs/connections-picker.png'),animations:'disabled'})
  await page.locator('#link-search').press('Enter');await saved()
  check('selected words become a rich inline link, no markup syntax',await link().innerText()==='Research this angle'&&await link().getAttribute('data-kano-note-link')==='visual-story'&&!(await body().innerText()).includes('['))
  await b('Undo edit (Ctrl or ⌘ Z)').click();await saved();check('link insertion is a single undo step',await link().count()===0&&await body().innerText()==='Research this angle')
  await b('Redo edit (Ctrl or ⌘ Shift Z)').click();await saved();check('redo restores stable link',await link().count()===1)
  await b('Return to reading').click();check('reader has accessible inline link',await link().getAttribute('role')==='link'&&await link().getAttribute('tabindex')==='0')
  await link().click();await waitTitle('The art of visual storytelling');check('reader opens the linked note while offline',await page.locator('.link-return').isVisible())
  await b('Open note details').click();check('backlink appears in details automatically',await page.locator('#inspector').getByRole('button',{name:'A connected thought',exact:true}).isVisible())
  await b('Explore connections').click();const con=page.getByRole('dialog',{name:'Connections'});await con.waitFor();check('backlink and explainable related suggestion are shown separately',(await con.innerText()).includes('A connected thought')&&(await con.innerText()).includes('Opening sequence research')&&(await con.innerText()).includes('Shared tag: Film'))
  await page.screenshot({path:path.join(root,'docs/connections-desktop-list.png'),animations:'disabled'})
  await con.getByRole('button',{name:'Map',exact:true}).click();check('connection map shows actual incoming edge and current note',await con.locator('.connection-map-column').first().getByText('A connected thought',{exact:true}).isVisible()&&await con.locator('.connection-map-center').getByText('The art of visual storytelling',{exact:true}).isVisible())
  await page.screenshot({path:path.join(root,'docs/connections-desktop-map.png'),animations:'disabled'});await close()
  if(await b('Close note details').first().isVisible())await b('Close note details').first().click()
  await b('Edit note').click();await page.locator('#note-title').fill('Visual stories renamed');await saved();await b('Return to reading').click()
  await more('Move to space');await page.locator('#move-select').selectOption('university');await page.getByRole('dialog',{name:'Move note'}).getByRole('button',{name:'Move note',exact:true}).click();await saved()
  await b('Back to A connected thought').click();await waitTitle('A connected thought')
  check('renaming and moving target retains link and custom text',await link().getAttribute('data-kano-note-link')==='visual-story'&&await link().innerText()==='Research this angle'&&(await link().getAttribute('title')).includes('Visual stories renamed'))
  await link().focus();await link().press('Enter');await waitTitle('Visual stories renamed');check('keyboard Enter navigates link',true)
  await b('Back to A connected thought').click();await waitTitle('A connected thought')
  await b('Edit note').click();await link().click();await b('Link a note').click();await picker().waitFor()
  check('existing link opens edit/remove controls',await picker().getByRole('button',{name:'Remove link'}).isVisible())
  await picker().getByRole('button',{name:'Remove link'}).click();await saved();check('removing a link preserves text',await link().count()===0&&await body().innerText()==='Research this angle')
  await b('Undo edit (Ctrl or ⌘ Z)').click();await saved();check('unlink undo restores connection',await link().count()===1)
  await body().click();await page.keyboard.press('Control+End');await page.keyboard.press('Enter');await page.keyboard.insertText('Second link: ');await page.keyboard.press('Control+Shift+k');await chooseLink('Reading list')
  check('caret link inserts target title; non-linked text remains normal',await link().count()===2&&(await body().locator('p').last().innerText()).includes('Second link: Reading list'))
  await page.keyboard.insertText(' after');await saved();check('typing after link does not extend link mark',await link().last().innerText()==='Reading list')
  await b('Return to reading').click();await page.reload();await saved();await waitTitle('A connected thought');check('cold offline reload preserves both link marks',await link().count()===2)
  // Target in archive is still navigable; Trash is not.
  await link().first().click();await waitTitle('Visual stories renamed');await more('Archive note');await saved()
  await b('Library').click();await open('A connected thought');check('archived link status is explicit',await link().first().getAttribute('data-link-status')==='archived')
  await link().first().click();await waitTitle('Visual stories renamed');check('archived note opens read-only',!(await b('Edit note').isVisible()))
  await b('Restore',true).click();await saved();await b('Library').click();await open('Visual stories renamed');await more('Move to trash');await saved();await b('Library').click();await open('A connected thought')
  check('trashed target is visually unavailable but link remains',await link().first().getAttribute('data-link-status')==='trashed'&&await link().first().getAttribute('aria-disabled')==='true')
  await link().first().click({force:true});check('trashed link never navigates to another note',await page.locator('#note-title').innerText()==='A connected thought')
  await b('Trash').click();await open('Visual stories renamed');await b('Restore',true).click();await saved();await b('Library').click();await open('A connected thought');check('restoring target revives existing link',await link().first().getAttribute('data-link-status')==='active')
  // Package the library and import copies. Verify link targets resolve to the new copies.
  await b('Settings').click();await page.locator('[data-action=export-library]').click();await page.locator('#export-scope').selectOption('all')
  const promise=page.waitForEvent('download');await page.locator('[data-action=export-library-commit]').click();const d=await promise,bytes=fs.readFileSync(await d.path())
  const z=await ZipReader.open(new Blob([bytes])),name=z.names().find(n=>n.endsWith('-A connected thought.md'));const md=await z.text(name)
  check('bulk export writes portable relative note links',md.includes('Visual%20stories%20renamed.md')&&md.includes('Reading%20list.md')&&!md.includes('visual-story'))
  if(await page.getByRole('dialog',{name:'Export details'}).isVisible())await b('Done').click()
  await chooseImport([{name:'portable.zip',mimeType:'application/zip',buffer:bytes}]);await page.getByRole('dialog',{name:'Review import'}).waitFor();check('link-containing ZIP review is present before import',true)
  await page.locator('[data-action=import-commit]').click();await saved()
  await page.waitForFunction(async()=>{const r=new KanoCore.Repository();await r.load();const notes=await r.db.notes.toArray();r.db.close();return notes.filter(n=>n.title==='A connected thought').length===2})
  const graph=await page.evaluate(async()=>{const r=new KanoCore.Repository();await r.load();const notes=await r.db.notes.toArray();r.db.close();return notes.filter(n=>n.title==='A connected thought').map(n=>({id:n.id,links:KanoCore.noteConnections(n.document).map(x=>({id:x.id,title:notes.find(v=>v.id===x.id)?.title}))}))})
  check('bulk import makes new IDs and preserves both isolated connection sets',graph.length===2&&graph.every(n=>n.links.length===2&&n.links[0].title==='Visual stories renamed')&&graph[0].links[0].id!==graph[1].links[0].id)
  check('no uncaught desktop errors',errors.length===0);await context.close()
  // Responsive flow in a completely independent narrow browser.
  context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});page=await context.newPage();await page.goto(url);await b('Skip tour').click()
  await open('The art of visual storytelling');await b('Edit note').click();await body().locator('p').first().click();await page.keyboard.press('End');await page.keyboard.press('Enter');await b('Link a note').click();await picker().waitFor()
  let box=await picker().boundingBox();check('mobile link picker fits width and height',box.x>=0&&box.width<=390&&box.y>=0&&box.y+box.height<=845)
  await page.screenshot({path:path.join(root,'docs/connections-mobile-picker.png'),animations:'disabled'})
  await page.locator('#link-search').fill('Reading list');await picker().locator('[data-action=link-insert]').first().click();await saved();await b('Return to reading').click();await link().click();await waitTitle('Reading list')
  check('mobile link opens target with return affordance',await b('Back to The art of visual storytelling').isVisible())
  await more('Connections');const mobileCon=page.getByRole('dialog',{name:'Connections'});await mobileCon.waitFor();await mobileCon.getByRole('button',{name:'Map',exact:true}).click();box=await mobileCon.boundingBox()
  check('mobile map fits viewport and shows backlink',box.x>=0&&box.width<=390&&box.y>=0&&box.y+box.height<=845&&await mobileCon.locator('.connection-map-column').first().getByText('The art of visual storytelling',{exact:true}).isVisible())
  await page.screenshot({path:path.join(root,'docs/connections-mobile-map.png'),animations:'disabled'})
  await context.close();console.log('CONNECTION CHECKS PASSED:',passed.length)
 }catch(e){if(page){await page.screenshot({path:path.join(root,'docs/connections-failure.png'),animations:'disabled'}).catch(()=>{});console.log('BODY:',(await page.locator('body').innerText().catch(()=>'' )).slice(-2500))}throw e}
 finally{await browser.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

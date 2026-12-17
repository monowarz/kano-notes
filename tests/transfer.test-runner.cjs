const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os')
const {ZipReader}=require('./generated/zip.js')
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),fixtures=path.join(__dirname,'fixtures'),passed=[]
const check=(name,ok)=>{assert(ok,name);passed.push(name);console.log('PASS',name)}
const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(n.includes('..')||!fs.existsSync(path.join(dist,n))){res.writeHead(404);return res.end()}res.setHeader('Content-Type',n.endsWith('.css')?'text/css':n.endsWith('.woff')?'font/woff':n.endsWith('.svg')?'image/svg+xml':n.endsWith('.js')?'text/javascript':n.endsWith('.webmanifest')?'application/manifest+json':n.endsWith('.png')?'image/png':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(dist,n)))})
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/'
 const binary=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true})
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)})
 const button=(name,exact=true)=>page.getByRole('button',{name,exact}),body=()=>page.locator('#note-body .tiptap')
 const saved=()=>page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:15000})
 const title=async t=>{await page.locator('#note-title').filter({hasText:t}).waitFor({timeout:15000});await saved()}
 const choose=async files=>{const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.locator('[data-action=import]').first().click()]);await picker.setFiles(files)}
 const more=async(label)=>{await button('Note actions').click();await button(label).click()}
 const download=async(action)=>{const d=page.waitForEvent('download',{timeout:15000});await action();const result=await d;return {name:result.suggestedFilename(),bytes:fs.readFileSync(await result.path())}}
 const review=()=>page.getByRole('dialog',{name:'Review import'})
 const notesCount=()=>page.evaluate(async()=>{const r=new KanoCore.Repository();await r.load();const count=await r.db.notes.count();r.db.close();return count})
 const media=()=>page.evaluate(async()=>{const r=new KanoCore.Repository();await r.load();const a=await r.db.assets.toArray();r.db.close();return a.map(x=>({hash:x.hash,mime:x.mime,size:x.size}))})
 try{
  await page.goto(url);await button('Skip tour').click();await saved();await page.waitForFunction(()=>KanoPWA.getState().ready===true,{},{timeout:25000})
  const initial=await notesCount();await context.setOffline(true)
  await choose([path.join(fixtures,'word-import.docx')]);await review().waitFor()
  check('real compressed Word file produces review with title and table warning',await review().getByText('Independent Word specimen',{exact:true}).isVisible()&&(await review().innerText()).includes('Word tables'))
  check('review has not mutated notes before confirmation',await notesCount()===initial)
  await page.screenshot({path:path.join(root,'docs/transfer-desktop-review.png')})
  await button('Import 1 note').click();await title('Independent Word specimen')
  check('Word headings and styled text imported offline',await body().locator('h2').innerText()==='Ideas in motion'&&await body().locator('h3').innerText()==='A smaller heading'&&(await body().locator('strong').allTextContents()).includes('Bold sample')&&(await body().locator('em').allTextContents()).includes(' italic sample')&&(await body().locator('u').allTextContents()).includes(' underline sample')&&(await body().locator('s').allTextContents()).includes(' strike sample'))
  check('Word list styles and table text imported',await body().locator('ul:not([data-type]) li').count()===2&&await body().locator('ol li').count()===2&&(await body().innerText()).includes('Column A · Column B'))
  await body().locator('.kano-media img').waitFor();check('embedded Word image is a local asset', (await media()).some(a=>a.mime==='image/png'))
  const docx=await download(()=>more('Export Word (.docx)'));check('Word export downloads offline',docx.name.endsWith('.docx'))
  const out=path.join(os.tmpdir(),'kano-phase5-exported-qa.docx');fs.writeFileSync(out,docx.bytes)
  const z=await ZipReader.open(new Blob([docx.bytes]));check('export includes media and numbering XML',z.names().some(n=>n.startsWith('word/media/'))&&(await z.text('word/numbering.xml')).includes('decimal'))
  await choose([{name:'roundtrip.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docx.bytes}]);await page.waitForFunction(async initial=>{const r=new KanoCore.Repository();await r.load();const n=await r.db.notes.count();r.db.close();return n===initial+2},initial);await saved()
  check('exported Word document reimports as new copy',await notesCount()===initial+2)
  check('identical Word media deduplicates', (await media()).length===1)
  const portable=await download(()=>more('Export note + images (.zip)'));const pz=await ZipReader.open(new Blob([portable.bytes]));const original=fs.readFileSync(path.join(fixtures,'word-test.png'));const m=pz.names().find(n=>n.startsWith('media/'))
  check('Markdown ZIP retains original stored PNG bytes',m&&Buffer.from(await pz.get(m)).equals(original))
  const mdName=pz.names().find(n=>n.endsWith('.md'));check('Markdown ZIP uses relative local image reference',(await pz.text(mdName)).includes('../media/'))
  await choose([{name:'roundtrip.zip',mimeType:'application/zip',buffer:portable.bytes}]);await review().waitFor();await button('Cancel').click();check('cancel package review leaves library unchanged',await notesCount()===initial+2)
  await choose(path.join(fixtures,'portable-import.zip'));await review().waitFor();await button('Import 2 notes').click();await title('Portable one')
  check('independent ZIP imports both notes in one operation',await notesCount()===initial+4)
  await body().locator('.kano-media img').waitFor();check('relative ZIP image and checked task render',await body().locator('li[data-type=taskItem] input').isChecked())
  const before=await notesCount();await choose([{name:'fine.md',mimeType:'text/markdown',buffer:Buffer.from('# Fine')},{name:'broken.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from('not a Word document')}]);await page.getByText('Could not complete this action',{exact:true}).waitFor();check('corrupt file in batch rejects entire batch',await notesCount()===before);await button('Close dialog').click()
  await choose(path.join(fixtures,'unsafe-import.zip'));await page.getByText('Could not complete this action',{exact:true}).waitFor();check('unsafe ZIP pathname rejected without creating notes',await notesCount()===before);await button('Close dialog').click()
  await choose([{name:'tags.md',mimeType:'text/markdown',buffer:Buffer.from('---\ntags: [Phase Five]\n---\n# Tagged note\n\nText')}]);await title('Tagged note');check('simple Markdown creates its tag',await page.locator('.doc-meta [data-value="Phase Five"]').count()===1)
  const bulk=async kind=>{await button('Settings').click();await page.locator('[data-action=export-library]').click();await page.getByRole('dialog',{name:'Export notes'}).waitFor();await page.locator('#export-scope').selectOption('all');await page.locator('input[name=export-format][value='+kind+']').check();return download(()=>page.locator('[data-action=export-library-commit]').click())}
  const pkg=await bulk('markdown');const allzip=await ZipReader.open(new Blob([pkg.bytes]));const manifest=JSON.parse(await allzip.text('kano-manifest.json'))
  check('bulk Markdown export includes all notes in selected scope and tag metadata',manifest.notes.some(n=>n.tags.some(t=>t.name==='Phase Five'))&&manifest.notes.length>=initial+5)
  const bulkWord=await bulk('word');const wz=await ZipReader.open(new Blob([bulkWord.bytes]));check('bulk Word export generates one Word file per selected note',wz.names().filter(n=>n.endsWith('.docx')).length===manifest.notes.length)
  if(await page.getByRole('dialog',{name:'Export details'}).isVisible())await button('Done').click()
  await page.reload();await saved();check('offline reload retains imported notes',await notesCount()===before+1)
  check('no uncaught transfer runtime errors',errors.length===0)
  await context.close()
  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true}),mPage=await mobile.newPage()
  await mPage.goto(url);await mPage.getByRole('button',{name:'Skip tour'}).click();await mPage.getByRole('button',{name:'Menu',exact:true}).click()
  const [picker]=await Promise.all([mPage.waitForEvent('filechooser'),mPage.locator('[data-action=import]').first().click()]);await picker.setFiles(path.join(fixtures,'word-import.docx'))
  const dialog=mPage.getByRole('dialog',{name:'Review import'});await dialog.waitFor();const box=await dialog.boundingBox()
  check('mobile import review is inside viewport',box.x>=0&&box.width<=390&&box.y>=0&&box.y+box.height<=845)
  await mPage.screenshot({path:path.join(root,'docs/transfer-mobile-review.png')})
  await mPage.getByRole('button',{name:'Import 1 note',exact:true}).click();await mPage.locator('#note-title').filter({hasText:'Independent Word specimen'}).waitFor();await mPage.getByRole('button',{name:'Note actions',exact:true}).click()
  check('mobile Word and ZIP actions accessible',await mPage.getByRole('button',{name:'Export Word (.docx)',exact:true}).isVisible()&&await mPage.getByRole('button',{name:'Export note + images (.zip)',exact:true}).isVisible())
  await mPage.waitForTimeout(350);await mPage.screenshot({path:path.join(root,'docs/transfer-mobile-menu.png')});await mobile.close()
  console.log('TRANSFER CHECKS PASSED:',passed.length)
 }catch(e){await page.screenshot({path:path.join(root,'docs/transfer-failure.png')}).catch(()=>{});console.log('BODY', (await page.locator('body').innerText().catch(()=>'' )).slice(-2000));throw e}
 finally{await browser.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

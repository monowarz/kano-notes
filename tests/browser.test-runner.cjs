const {chromium}=require('playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const root=path.resolve(__dirname,'../previews'),preview=path.join(root,'Kano-Preview.html')
const {defaults,STORAGE_KEY}=require('../src/model.js')
const passed=[]
const check=(label,condition)=>{assert(condition,label);passed.push(label);console.log('PASS',label)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const binary=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const server=http.createServer((req,res)=>{if(req.url==='/mobile'){res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.join(root,'Kano-Mobile-Preview.html')))}else{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(preview))}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/preview'
 const browser=await chromium.launch({executablePath:binary,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 let page
 try{
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),errors=[]
 page=await context.newPage();page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)})
 const button=(name,exact=true)=>page.getByRole('button',{name,exact})
 const body=()=>page.locator('#note-body .tiptap')
 const save=()=>page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({timeout:10000})
 const type=async(text)=>{await page.keyboard.insertText(text)}
 const press=async(key)=>{await page.keyboard.press(key)}
 await page.goto(url);await page.getByRole('dialog',{name:'Welcome to Kano'}).waitFor();check('welcome philosophy present',(await page.locator('.tour-philosophy').innerText()).includes('アイデアを形にする。はい、可能です。'))
 await button('Continue').click();await button('Try heading').click();check('tour formatting interactive',await page.locator('.tour-sample.as-heading').count()===1)
 await button('Continue').click();await button('Try moving to Creative').click();check('tour Inbox-to-Space interactive',await page.getByText('In Creative',{exact:true}).isVisible())
 await button('Skip tour').click();await save()
 check('existing notes open read-only',await body().getAttribute('contenteditable')==='false')
 check('legacy task lists migrate to structured task items',await body().locator('li[data-type=taskItem]').count()===3)
 const task=body().locator('li[data-type=taskItem] input').first();await task.check();await save();check('read-mode checklist can be checked',await task.isChecked());await task.uncheck();await save();check('read-mode checklist can be unchecked repeatedly',!await task.isChecked())
 await page.screenshot({path:path.join(root,'kano-1.0/docs/desktop-light.png')})
 await page.locator('.capture').click();await page.locator('#note-title').fill('Phase 2 QA note')
 await body().locator('p').first().click();await button('Heading').click();await type('A real heading');await press('Enter');await type('Plain follows');
 check('heading Enter returns to paragraph',await body().locator('h2').innerText()==='A real heading'&&await body().locator('p').last().innerText()==='Plain follows')
 await press('Enter');await button('Bold').click();await type('Bold thought');await press('Enter');await type('Normal text')
 check('inline mark reset after Enter',await body().locator('strong').innerText()==='Bold thought'&&await body().locator('p').last().innerText()==='Normal text'&&await body().locator('p').last().locator('strong').count()===0)
 await press('Enter');await button('Bulleted list').click();await type('One');await press('Enter');await type('Two');check('bullet item continues',await body().locator('ul:not([data-type=taskList]) li').count()===2)
 await press('Enter');await press('Enter');await type('Exit bullet');check('empty bullet exits list',await body().locator('ul:not([data-type=taskList]) li').count()===2&&await body().locator('p').last().innerText()==='Exit bullet')
 await press('Enter');await button('Numbered list').click();await type('First');await press('Enter');await type('Second');check('numbered list continues',await body().locator('ol li').count()===2)
 await press('Enter');await press('Enter');await type('Exit numbered');check('empty number exits list',await body().locator('ol li').count()===2&&await body().locator('p').last().innerText()==='Exit numbered')
 await press('Enter');await button('Checklist').click();await type('Check one');await press('Enter');await type('Check two');check('checklist continues',await body().locator('li[data-type=taskItem]').count()===2)
 await press('Enter');await press('Enter');await type('Exit checklist');check('empty checklist exits',await body().locator('li[data-type=taskItem]').count()===2&&await body().locator('p').last().innerText()==='Exit checklist')
 await press('Enter');await button('Quote').click();await type('Quote line');await press('Enter');await type('Outside quote');check('quote Enter exits quote',await body().locator('blockquote').innerText()==='Quote line'&&await body().locator('p').last().innerText()==='Outside quote')
 await press('Enter');await button('Code block').click();await type('const a=1;');await press('Enter');await type('Outside code');check('code Enter exits code',await body().locator('pre').innerText()==='const a=1;'&&await body().locator('p').last().innerText()==='Outside code')
 await wait(600);await type(' undo-test');await button('Undo edit (Ctrl or ⌘ Z)').click();check('editor undo preserves previous paragraph',!(await body().innerText()).includes('undo-test'))
 await button('Redo edit (Ctrl or ⌘ Shift Z)').click();check('editor redo restores text',(await body().innerText()).includes('undo-test'))
 await press('Control+z');check('keyboard undo',!(await body().innerText()).includes('undo-test'));await press('Control+Shift+z');check('keyboard redo',(await body().innerText()).includes('undo-test'))
 await button('Return to reading').click();await button('Edit note').click();await button('Undo edit (Ctrl or ⌘ Z)').click();check('undo history survives read/edit toggle',!(await body().innerText()).includes('undo-test'));await button('Redo edit (Ctrl or ⌘ Shift Z)').click()
 await button('Edit tags').click();await button('Film').click();await page.getByLabel('Create a new tag').fill('Phase 2 QA');await page.getByLabel('New tag color',{exact:true}).selectOption('#b36f59');await button('Add').click();await button('Save tags').click();await page.getByText('Tags saved',{exact:true}).waitFor();await save();check('tags commit and colors',await page.locator('.doc-meta [data-value="Phase 2 QA"]').getAttribute('style')==='--tag-color:#b36f59')
 async function upload(file){const [chooser]=await Promise.all([page.waitForEvent('filechooser'),button('Insert image or GIF').click()]);await chooser.setFiles(file)}
 await upload(path.join(__dirname,'fixtures','transparent-large.png'))
 await page.locator('.kano-media img').first().waitFor();await save();check('PNG inserted as local structured media',await page.locator('.kano-media').count()===1)
 const png=await page.locator('.kano-media img').first().evaluate(async img=>{await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return {width:img.naturalWidth,alpha:ctx.getImageData(0,0,1,1).data[3],src:img.src}})
 check('image resize preserves transparency and blob URL',png.width===2560&&png.alpha===0&&png.src.startsWith('blob:'))
 await upload(path.join(__dirname,'fixtures','animated.gif'));await page.locator('.kano-media img').nth(1).waitFor();await save();check('GIF attachment available',await page.locator('.kano-media').count()===2)
 await button('Play GIF').click();check('GIF play control',await button('Pause GIF').isVisible());await button('Pause GIF').click();check('GIF pause control',await button('Play GIF').isVisible())
 const [dl]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download image',exact:true}).first().click()]);check('stored image download real file',dl.suggestedFilename().endsWith('.webp')||dl.suggestedFilename().endsWith('.png'))
 await page.getByRole('button',{name:'Remove image',exact:true}).last().click();check('remove image',await page.locator('.kano-media').count()===1);await button('Undo edit (Ctrl or ⌘ Z)').click();check('undo restores removed GIF',await page.locator('.kano-media').count()===2);await save()
 await upload({name:'fake.png',mimeType:'image/png',buffer:Buffer.from('<svg onload="alert(1)">')});await page.getByText('Choose JPG, PNG, WebP or GIF (SVG is not supported)',{exact:true}).waitFor();check('spoofed media rejected',await page.locator('.kano-media').count()===2)
 await button('Return to reading').click();await save();await page.reload();await page.locator('#note-title').waitFor();await body().waitFor();await save()
 check('reload preserves document, tags and assets',await page.locator('#note-title').innerText()==='Phase 2 QA note'&&await page.locator('.doc-meta [data-value="Phase 2 QA"]').count()===1&&await page.locator('.kano-media img').count()===2&&await body().getAttribute('contenteditable')==='false')
 const dbResult=await page.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kano-workspace-v2');r.onsuccess=()=>resolve(r.result);r.onerror=reject});const tx=db.transaction('assets');const a=await new Promise(resolve=>{const r=tx.objectStore('assets').getAll();r.onsuccess=()=>resolve(r.result)});db.close();return {count:a.length,blobs:a.every(x=>x.blob instanceof Blob),legacy:localStorage.getItem('kano.phase1.workspace.v1_1')}})
 check('media stored separately as IndexedDB blobs',dbResult.count===2&&dbResult.blobs&&dbResult.legacy===null)
 await button('Note actions').click();const [md]=await Promise.all([page.waitForEvent('download'),button('Export Markdown').click()]);const text=fs.readFileSync(await md.path(),'utf8');check('Markdown export includes visible formatting and explicit media placeholders',text.includes('## A real heading')&&text.includes('[Image:'))
 await button('Note actions').click();await button('Local versions').click();await page.getByRole('dialog',{name:'Local versions'}).waitFor();check('local checkpoint recovery visible',await page.locator('.version-row').count()>0);await button('Close dialog').click()
 await button('Open note details').click();check('Info opens structured heading outline',await page.locator('#inspector').getByRole('button',{name:'A real heading'}).isVisible());await page.locator('#inspector').getByRole('button',{name:'Close note details'}).click()
 await button('Collapse sidebar').click();check('collapsed brand remains',await page.locator('.collection-brand').isVisible());await button('Open sidebar').click()
 await button('Settings').click();await button('Dark').click();check('dark theme retained',await page.locator('html').getAttribute('data-theme')==='dark');await button('Close dialog').click();await page.screenshot({path:path.join(root,'kano-1.0/docs/desktop-dark.png')})
 await button('Settings').click();await button('Local storage').click();await page.getByRole('dialog',{name:'Local storage'}).waitFor();check('local storage shows actual image count',await page.getByText('2 stored images',{exact:true}).isVisible());await button('Close dialog').click()
 // Import plain text and Markdown, including a checkpoint restore on an expendable note.
 const importFile=async(name,mimeType,text)=>{const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('[data-action=import]').first().click()]);await chooser.setFiles({name,mimeType,buffer:Buffer.from(text)});await page.locator('#note-title').getByText(name.replace(/\.(md|txt)$/,'')).waitFor({timeout:1000}).catch(()=>{});await save()}
 await importFile('Imported.txt','text/plain','A text file imported into Kano.');check('plain text import works',(await body().innerText()).includes('A text file imported into Kano.'))
 await importFile('Imported Markdown.md','text/markdown','# Imported Markdown\n\n## Portable heading\n\n- [x] Task');check('Markdown import retains structured heading and task',await body().locator('h2').innerText()==='Portable heading'&&await body().locator('li[data-type=taskItem] input').isChecked())
 await button('Edit note').click();await body().locator('h2').click();await body().locator('h2').press('End');await type(' changed');await save();await button('Return to reading').click()
 await button('Note actions').click();await button('Local versions').click();await page.getByRole('dialog',{name:'Local versions'}).waitFor();await page.locator('.version-row').first().getByRole('button',{name:'Restore'}).click();await page.getByText('Local version restored',{exact:true}).waitFor();check('restore local checkpoint actually restores previous document',await body().locator('h2').innerText()==='Portable heading')
 await button('Note actions').click();await button('Archive note').click();await button('Undo').click();await save();check('archive undo restores selected note',await page.locator('#note-title').innerText()==='Imported Markdown')
 await save();check('no uncaught desktop errors',errors.length===0)
 // Read and edit across two tabs: a stale tab cannot overwrite a successful save.
 const second=await context.newPage();await second.goto(url);await second.locator('#note-body .tiptap').waitFor();await second.getByRole('button',{name:'Edit note',exact:true}).click();await second.locator('#note-title').fill('Saved in second tab');await second.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor()
 await button('Edit note').click();await page.locator('#note-title').fill('Stale first tab');await page.getByText('Newer copy in another tab',{exact:true}).waitFor();check('multi-tab conflict never reports saved',await page.locator('#save-status').getAttribute('data-state')==='conflict');await second.close()
 await context.close()
 // Legacy migration on a fresh browser origin.
 const legacy=await browser.newContext();const l=await legacy.newPage();const original=defaults();original.settings.onboarding=true;original.notes[0].title='Migrated legacy note';original.notes[0].rich='<p>Hello <strong>legacy</strong></p><ul data-task="true"><li data-checked="true">Done</li></ul>'
 await l.addInitScript(({key,value})=>{if(!localStorage.getItem(key))localStorage.setItem(key,value)},{key:STORAGE_KEY,value:JSON.stringify(original)})
 await l.goto(url);await l.locator('#note-body .tiptap').waitFor();check('Phase 1 workspace migration preserves formatted title and tasks',await l.locator('#note-title').innerText()==='Migrated legacy note'&&await l.locator('#note-body strong').innerText()==='legacy'&&await l.locator('#note-body li[data-type=taskItem] input').isChecked())
 await legacy.close()
 // Responsive mobile browser viewport.
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const m=await mobile.newPage();await m.goto(url);await m.getByRole('button',{name:'Skip tour'}).click();check('mobile library branding',await m.locator('.collection-brand').isVisible())
 await m.getByRole('button',{name:'The art of visual storytelling',exact:true}).click();check('mobile reader without branding',await m.locator('.workspace').isVisible()&&!await m.locator('.collection-brand').isVisible())
 await m.getByRole('button',{name:'Edit note',exact:true}).click();const dock=await m.locator('#format-dock').boundingBox(),scroll=await m.locator('#document-scroll').boundingBox();check('mobile bottom formatting dock',dock.y>scroll.y&&dock.y+ dock.height<=844)
 check('mobile viewport no horizontal page overflow',await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await m.screenshot({path:path.join(root,'kano-1.0/docs/mobile-editor.png')})
 await m.locator('#note-title').fill('Mobile edited title');await m.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor();check('mobile title accepts durable edits',await m.locator('#note-title').innerText()==='Mobile edited title')
 await m.getByRole('button',{name:'Return to reading'}).click();await m.getByRole('button',{name:'Open note details'}).click();check('mobile Info control works',await m.locator('#inspector').isVisible());await mobile.close()
 // Self-contained review wrapper loads in a real narrow viewport.
 const harness=await browser.newContext({viewport:{width:1200,height:900}});const h=await harness.newPage();await h.goto('http://127.0.0.1:'+server.address().port+'/mobile');const frame=h.frameLocator('iframe');await frame.getByRole('button',{name:'Skip tour'}).click();await h.getByRole('button',{name:'360',exact:true}).click();await wait(400);check('mobile preview width buttons resize actual app',await frame.locator('html').evaluate(()=>innerWidth)===360);await harness.close()
 console.log('BROWSER CHECKS PASSED:',passed.length)
 }catch(error){if(page){await page.screenshot({path:path.join(root,'kano-1.0/docs/browser-failure.png')}).catch(()=>{});console.log('BODY:',(await page.locator('body').innerText().catch(()=>'' )).slice(-2500))}throw error}
 finally{await browser.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

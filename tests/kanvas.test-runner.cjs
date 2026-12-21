const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {createDemoServer}=require('../start-sync-demo.cjs')
const pass=(label,ok=true)=>{assert(ok,label);console.log('PASS',label)}
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start(),browser=await chromium.launch({executablePath:process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'allow'}),p=await context.newPage(),errors=[]
 if(process.env.KANO_CPU_THROTTLE){const session=await context.newCDPSession(p);await session.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.KANO_CPU_THROTTLE)})}
 p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)})
 const b=name=>p.getByRole('button',{name,exact:true}),canvas=()=>p.locator('#kanvas-page'),nodes=()=>p.locator('.kv-node')
 const sync=()=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 await p.goto(origin+'/?account-demo=1')
 await b('Create account').click();await p.getByLabel('Full name').fill('Kanvas QA');await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check();await p.getByLabel('Email',{exact:true}).fill('kanvas@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click();await p.locator('#app').waitFor({state:'visible',timeout:30000})
 await b('Continue').click();await b('End tour').click();await sync()
 let nav=await p.locator('#primary-nav .nav-name').allTextContents();pass('Kanvas directly below K-notes',nav.join('|')==='Library|K-notes|Kanvas')
 await b('Kanvas').click();await canvas().waitFor({state:'visible'});pass('empty state is explicit',await p.locator('.kv-empty').isVisible())
 async function createCard(text){await canvas().getByRole('button',{name:'Create',exact:true}).click();await p.locator('[data-kv-create=card]').click();await p.locator('#quick-card-title').fill(text);await p.locator('#quick-card-body').fill('A thought to revisit.');await b('Save card').click();await p.locator('#quick-card-form').waitFor({state:'hidden'});await canvas().waitFor({state:'visible'});await sync()}
 await createCard('First thought');await createCard('Second thought');await createCard('Third thought')
 pass('three new cards placed',await nodes().count()===3);
 // Fit must update the DOM in the very same event turn, not a later RAF.
 // The forced zoom change makes this fail deterministically on the old implementation.
 const initialZoom=await p.locator('.kv-percent').innerText();await b('Zoom out').click();
 await p.waitForFunction(z=>document.querySelector('.kv-percent').textContent!==z,initialZoom);
 const fitResult=await p.evaluate(()=>{
  const world=document.querySelector('.kv-world'),viewport=document.querySelector('.kv-viewport'),before=world.style.transform;
  [...document.querySelectorAll('.kv-dock [data-kv=fit]')].at(-1).click();
  const v=viewport.getBoundingClientRect(),rects=[...world.querySelectorAll('.kv-node')].map(n=>n.getBoundingClientRect());
  return {before,after:world.style.transform,inside:rects.every(r=>r.left>=v.left-2&&r.right<=v.right+2&&r.top>=v.top-2&&r.bottom<=v.bottom+2)};
 });
 pass('fit publishes camera and hit targets atomically',fitResult.before!==fitResult.after&&fitResult.inside);
 const first=nodes().filter({hasText:'First thought'}),second=nodes().filter({hasText:'Second thought'}),third=nodes().filter({hasText:'Third thought'});
 const xy=async n=>n.evaluate(el=>({x:parseInt(el.style.left),y:parseInt(el.style.top),w:parseInt(el.style.width),h:parseInt(el.style.height)}));
 const ready=()=>p.waitForFunction(()=>!document.querySelector('#app').inert&&!document.querySelector('.kv-viewport').classList.contains('dragging'));
 const scale=()=>p.locator('.kv-world').evaluate(el=>new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
 // Hover through Playwright so the pointer lands on the measured, visible card.
 // Verify the actual hit and compare the committed world-space delta to the real zoom.
 await ready();await first.hover({position:{x:120,y:50}});
 const old=await xy(first),z=await scale(),r=await first.boundingBox(),id=await first.getAttribute('data-kv-id');
 const point={x:r.x+r.width/2,y:r.y+45};
 const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-kv-id]')?.dataset.kvId,point);
 assert.equal(hit,id,'drag starts on the intended card');
 await p.mouse.move(point.x,point.y);await p.mouse.down();await p.mouse.move(point.x-95,point.y-90,{steps:8});await p.mouse.up();
 await p.waitForFunction(({id,x,y})=>{const el=[...document.querySelectorAll('.kv-node')].find(n=>n.dataset.kvId===id);return el&&Math.abs(parseInt(el.style.left)-x)<=2&&Math.abs(parseInt(el.style.top)-y)<=2&&!document.querySelector('.kv-viewport').classList.contains('dragging')},{id,x:old.x-95/z,y:old.y-90/z},{timeout:5000});
 let moved=await xy(first);pass('pointer move updates geometry',moved.x!==old.x&&moved.y!==old.y);pass('pointer move uses the correct zoom-adjusted delta',Math.abs(moved.x-(old.x-95/z))<=2&&Math.abs(moved.y-(old.y-90/z))<=2);
 await sync();await ready();await first.hover();const handle=await first.locator('.kv-resize').boundingBox(),rz=await scale();
 await p.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await p.mouse.down();await p.mouse.move(handle.x+handle.width/2+70,handle.y+handle.height/2+50,{steps:7});await p.mouse.up();
 const resized=await xy(first);pass('resize changes width and height',resized.w>moved.w&&resized.h>moved.h);pass('resize uses the correct zoom-adjusted delta',Math.abs(resized.w-(moved.w+70/rz))<=2&&Math.abs(resized.h-(moved.h+50/rz))<=2);
 await sync();await ready();
 await first.hover();await first.locator('.kv-port').click();await second.click({position:{x:40,y:45}});await first.hover();await first.locator('.kv-port').click();await third.click({position:{x:40,y:45}});await p.waitForTimeout(300);pass('multiple visual links',await p.locator('.kv-edge:not(.draft)').count()===2)
 await b('Undo canvas change').click();pass('undo edge',await p.locator('.kv-edge:not(.draft)').count()===1);await b('Redo canvas change').click();pass('redo edge',await p.locator('.kv-edge:not(.draft)').count()===2)
 await sync();await b('Save session').click();await p.locator('#session-title').fill('My saved arrangement');await p.locator('[data-emoji-value="🧩"]').click();await b('Save session').last().click();await p.locator('#session-save').waitFor({state:'hidden'});await b('K-Library').click();pass('session visible in K-Library',await p.locator('.session-card').count()===1);await p.locator('.session-card').click();await p.locator('#kv-confirm').click();pass('saved session restores three items and two connections',await nodes().count()===3&&await p.locator('.kv-edge:not(.draft)').count()===2);await sync();await b('Fit all items').last().click();await p.waitForTimeout(100);await p.screenshot({path:'/tmp/kano23-desktop.png'})
 await b('Focus mode').click();pass('focus hides sidebar',!await p.locator('#sidebar').isVisible());await b('Exit focus mode').click()
 await p.reload();await b('Kanvas').click();await nodes().first().waitFor();pass('reload restores placements and edges',await nodes().count()===3&&await p.locator('.kv-edge:not(.draft)').count()===2)
 await b('K-notes').click();await p.locator('.collection-add').click();await p.locator('#note-title').fill('Private K-note');await b('Back to notes').click();await sync()
 await b('Kanvas').click();await b('Add items').click();await p.locator('#kv-search').fill('Private K-note');await p.locator('.kv-pick-row input').check();await b('Add 1 item').click();pass('K-note can be referenced',await nodes().filter({hasText:'Private K-note'}).count()===1);await sync()
 await b('Library').click();pass('K-note not in Library',await p.locator('.note-card').filter({hasText:'Private K-note'}).count()===0)
 await p.goto(origin+'/?account-demo=1&surface=kanvas');await canvas().waitFor({state:'visible'});pass('companion opens live Kanvas without sidebar',!await p.locator('#sidebar').isVisible()&&await nodes().count()===4);pass('new-tab Google search is present and focus mode hidden',await p.locator('.kv-google').isVisible()&&!await b('Focus mode').isVisible())
 const otherTab=await context.newPage();await otherTab.goto(origin+'/?account-demo=1&surface=kanvas');await otherTab.locator('.kv-node').first().waitFor();pass('same-account new tab uses the existing local board',await otherTab.locator('.kv-node').count()===4);await otherTab.close();await p.bringToFront();
 await b('Fit all items').last().click();await p.setViewportSize({width:390,height:844});await p.waitForTimeout(250);pass('mobile no document overflow',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));pass('mobile heading and controls do not collide',await p.locator('.kv-header').evaluate(el=>{const a=el.querySelector('.kv-heading').getBoundingClientRect(),b=el.querySelector('.kv-header-actions').getBoundingClientRect();return a.right<=b.left+1&&b.right<=innerWidth}));await p.screenshot({path:'/tmp/kano23-mobile.png'})
 await p.setViewportSize({width:1440,height:900});await b('Reset Kanvas').click();await p.locator('#kv-confirm').click();pass('reset removes only placements',await nodes().count()===0);await b('Undo canvas change').click();pass('undo reset restores canvas',await nodes().count()===4);await sync()
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});await context.setOffline(true);await p.reload();await canvas().waitFor({state:'visible'});pass('offline companion reload restores all placements',await nodes().count()===4);await b('Reset Kanvas').click();await p.locator('#kv-confirm').click();await p.locator('#save-status').getByText('Saved locally · offline',{exact:false}).waitFor({timeout:5000}).catch(()=>{});pass('canvas changes apply offline',await nodes().count()===0);await context.setOffline(false);await sync();await b('Open Kano').click();pass('Kanvas cards do not crowd Library',await p.locator('.note-card').count()===0);if(!await b('K-Library').isVisible())await b('Toggle K-Library').click();await b('K-Library').click();pass('all three original canvas cards remain in K-Library',await p.locator('.note-card:not(.session-card)').count()===3);await p.locator('.note-card').filter({hasText:'First thought'}).click({button:'right'});await b('Copy to Library').click();pass('copy retains K-Library original',await p.locator('.note-card:not(.session-card)').count()===3);await b('Library').click();pass('copy creates one global Library card',await p.locator('.note-card').count()===1)
 await b('K-notes').click();pass('original K-note remains',await p.locator('.note-card').filter({hasText:'Private K-note'}).count()===1)
 await b('Kanvas').click();await p.locator('.kv-viewport').click({button:'right',position:{x:400,y:300}});pass('blank canvas menu offers adding existing items',await b('Add items').last().isVisible());await p.keyboard.press('Escape');
 await canvas().getByRole('button',{name:'Create',exact:true}).click();await p.locator('[data-kv-create=text]').click();await p.locator('#canvas-text').fill('Freeform test text');await b('Save text').click();await p.locator('.kv-text').waitFor();pass('freeform text is placed directly',await p.locator('.kv-text').count()===1);
 await canvas().getByRole('button',{name:'Create',exact:true}).click();await p.locator('[data-kv-create=link]').click();await p.locator('#source-url').fill('https://example.com/reference');await p.locator('#source-title').fill('Reference capsule');await p.locator('#source-preview-opt').uncheck();await b('Save source').click();await p.locator('.kv-type-link').waitFor();await b('Fit all items').last().click();await p.evaluate(()=>{window.open=url=>{window.__redirected=url}});await p.locator('.kv-type-link').click({position:{x:40,y:60}});pass('link capsule redirects without reader',await p.evaluate(()=>window.__redirected==='https://example.com/reference'));
 const bytes=require('node:fs').readFileSync(require.resolve('./fixtures/word-test.png'));await p.evaluate(bytes=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(bytes)],'pasted.png',{type:'image/png'}));document.querySelector('.kv-viewport').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))},Array.from(bytes));await p.locator('.kv-type-image').waitFor({timeout:15000});pass('image clipboard paste creates canvas-only media',await p.locator('.kv-type-image').count()===1);await sync();
 pass('no uncaught errors',!errors.length)
 }finally{await browser.close();await new Promise(r=>demo.server.close(r))}
}
run().catch(e=>{console.error(e);process.exitCode=1})

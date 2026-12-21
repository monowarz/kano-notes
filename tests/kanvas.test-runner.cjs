const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {createDemoServer}=require('../start-sync-demo.cjs')
const pass=(label,ok=true)=>{assert(ok,label);console.log('PASS',label)}
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start(),browser=await chromium.launch({executablePath:process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'allow'}),p=await context.newPage(),errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)})
 const b=name=>p.getByRole('button',{name,exact:true}),canvas=()=>p.locator('#kanvas-page'),nodes=()=>p.locator('.kv-node')
 const sync=()=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 await p.goto(origin+'/?account-demo=1')
 await b('Create account').click();await p.getByLabel('Full name').fill('Kanvas QA');await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check();await p.getByLabel('Email',{exact:true}).fill('kanvas@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click();await p.locator('#app').waitFor({state:'visible',timeout:30000})
 await b('Continue').click();await b('End tour').click();await sync()
 let nav=await p.locator('#primary-nav .nav-name').allTextContents();pass('Kanvas directly below K-notes',nav.join('|')==='Library|K-notes|Kanvas')
 await b('Kanvas').click();await canvas().waitFor({state:'visible'});pass('empty state is explicit',await p.locator('.kv-empty').isVisible())
 async function createCard(text){await canvas().getByRole('button',{name:'Create',exact:true}).click();await p.locator('[data-kv-create=card]').click();await p.locator('#quick-card-title').fill(text);await p.locator('#quick-card-body').fill('A thought to revisit.');await b('Save card').click();await b('Back to notes').click();await canvas().waitFor({state:'visible'});await sync()}
 await createCard('First thought');await createCard('Second thought');await createCard('Third thought')
 pass('three new cards placed',await nodes().count()===3);await b('Fit all items').last().click()
 const first=nodes().filter({hasText:'First thought'}),second=nodes().filter({hasText:'Second thought'}),third=nodes().filter({hasText:'Third thought'})
 const xy=async n=>n.evaluate(el=>({x:parseInt(el.style.left),y:parseInt(el.style.top),w:parseInt(el.style.width),h:parseInt(el.style.height)}))
 let old=await xy(first),r=await first.boundingBox()
 await p.mouse.move(r.x+r.width/2,r.y+45);await p.mouse.down();await p.mouse.move(r.x+r.width/2-95,r.y+45-90,{steps:8});await p.mouse.up();await p.waitForTimeout(300)
 let moved=await xy(first);pass('pointer move updates geometry',moved.x!==old.x&&moved.y!==old.y)
 await first.hover();const handle=await first.locator('.kv-resize').boundingBox();await p.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await p.mouse.down();await p.mouse.move(handle.x+handle.width/2+70,handle.y+handle.height/2+50,{steps:7});await p.mouse.up();pass('resize changes width and height',(await xy(first)).w>moved.w)
 await first.hover();await first.locator('.kv-port').click();await second.click({position:{x:40,y:45}});await first.hover();await first.locator('.kv-port').click();await third.click({position:{x:40,y:45}});await p.waitForTimeout(300);pass('multiple visual links',await p.locator('.kv-edge:not(.draft)').count()===2)
 await b('Undo canvas change').click();pass('undo edge',await p.locator('.kv-edge:not(.draft)').count()===1);await b('Redo canvas change').click();pass('redo edge',await p.locator('.kv-edge:not(.draft)').count()===2)
 await sync();await b('Fit all items').last().click();await p.waitForTimeout(100);await p.screenshot({path:'/tmp/kano23-desktop.png'})
 await b('Focus mode').click();pass('focus hides sidebar',!await p.locator('#sidebar').isVisible());await b('Exit focus mode').click()
 await p.reload();await b('Kanvas').click();await nodes().first().waitFor();pass('reload restores placements and edges',await nodes().count()===3&&await p.locator('.kv-edge:not(.draft)').count()===2)
 await b('K-notes').click();await p.locator('.collection-add').click();await p.locator('#note-title').fill('Private K-note');await b('Back to notes').click();await sync()
 await b('Kanvas').click();await b('Add items').click();await p.locator('#kv-search').fill('Private K-note');await p.locator('.kv-pick-row input').check();await b('Add 1 item').click();pass('K-note can be referenced',await nodes().filter({hasText:'Private K-note'}).count()===1);await sync()
 await b('Library').click();pass('K-note not in Library',await p.locator('.note-card').filter({hasText:'Private K-note'}).count()===0)
 await p.goto(origin+'/?account-demo=1&surface=kanvas');await canvas().waitFor({state:'visible'});pass('companion opens live Kanvas without sidebar',!await p.locator('#sidebar').isVisible()&&await nodes().count()===4)
 const otherTab=await context.newPage();await otherTab.goto(origin+'/?account-demo=1&surface=kanvas');await otherTab.locator('.kv-node').first().waitFor();pass('same-account new tab uses the existing local board',await otherTab.locator('.kv-node').count()===4);await otherTab.close();await p.bringToFront();
 await b('Fit all items').last().click();await p.setViewportSize({width:390,height:844});await p.waitForTimeout(250);pass('mobile no document overflow',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));pass('mobile heading and controls do not collide',await p.locator('.kv-header').evaluate(el=>{const a=el.querySelector('.kv-heading').getBoundingClientRect(),b=el.querySelector('.kv-header-actions').getBoundingClientRect();return a.right<=b.left+1&&b.right<=innerWidth}));await p.screenshot({path:'/tmp/kano23-mobile.png'})
 await p.setViewportSize({width:1440,height:900});await b('Reset Kanvas').click();await p.locator('#kv-confirm').click();pass('reset removes only placements',await nodes().count()===0);await b('Undo canvas change').click();pass('undo reset restores canvas',await nodes().count()===4);await sync()
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});await context.setOffline(true);await p.reload();await canvas().waitFor({state:'visible'});pass('offline companion reload restores all placements',await nodes().count()===4);await b('Reset Kanvas').click();await p.locator('#kv-confirm').click();await p.locator('#save-status').getByText('Saved locally · offline',{exact:false}).waitFor({timeout:5000}).catch(()=>{});pass('canvas changes apply offline',await nodes().count()===0);await context.setOffline(false);await sync();await b('Open Kano').click();pass('all original Library cards remain',await p.locator('.note-card').count()===3)
 await b('K-notes').click();pass('original K-note remains',await p.locator('.note-card').filter({hasText:'Private K-note'}).count()===1)
 pass('no uncaught errors',!errors.length)
 }finally{await browser.close();await new Promise(r=>demo.server.close(r))}
}
run().catch(e=>{console.error(e);process.exitCode=1})

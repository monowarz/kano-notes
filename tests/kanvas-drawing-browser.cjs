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

 await b('Kanvas').click();await canvas().waitFor({state:'visible'});
 const ready=()=>p.waitForFunction(()=>!document.querySelector('#app').inert&&!document.querySelector('.kv-viewport').classList.contains('dragging'));
 const draw=async (tool,a,z,shift=false)=>{
  await ready();await p.locator('[data-kv=decor-'+tool+']').click();await p.waitForFunction(t=>document.querySelector('[data-kv=decor-'+t+']').getAttribute('aria-pressed')==='true',tool);
  if(shift)await p.keyboard.down('Shift');await p.mouse.move(a[0],a[1]);await p.mouse.down();await p.mouse.move(z[0],z[1],{steps:7});await p.waitForTimeout(40);await p.mouse.up();if(shift)await p.keyboard.up('Shift');await p.waitForTimeout(80)
 };
 const rect=p.locator('.kv-decor-rect'),line=p.locator('.kv-decor-line'),ellipse=p.locator('.kv-decor-ellipse'),text=p.locator('.kv-decor-text');
 const g=async el=>el.evaluate(e=>({x:parseFloat(e.style.left),y:parseFloat(e.style.top),w:parseFloat(e.style.width),h:parseFloat(e.style.height)}));
 await draw('rect',[300,220],[430,295]);await rect.waitFor();let p0=await g(rect);pass('draw rectangle directly at pointer, smaller than a note',p0.w===130&&p0.h===75);
 pass('no modal for drawing',await p.locator('dialog[open]').count()===0);await p.locator('[data-fmt-field=stroke]').fill('5');await p.locator('[data-fmt-field=stroke]').press('Enter');await p.locator('[data-fmt-field=stroke]').blur();await p.waitForTimeout(100);pass('direct formatting changes border width',await rect.locator('.kv-decor-shape').evaluate(e=>e.style.borderWidth==='5px'));
 await b('Undo canvas change').click();pass('undo formatting restores border',await rect.locator('.kv-decor-shape').evaluate(e=>e.style.borderWidth==='2px'));await b('Redo canvas change').click();pass('redo formatting',await rect.locator('.kv-decor-shape').evaluate(e=>e.style.borderWidth==='5px'));
 await draw('ellipse',[515,215],[610,265],true);await ellipse.waitFor();let e0=await g(ellipse);pass('Shift drag creates circle',e0.w===e0.h&&e0.w===95);
 await draw('arrow',[812,401],[618,341]);await line.waitFor();pass('backward arrow preserves drag direction',await line.locator('.kv-line-visible').getAttribute('marker-start')!==null);
 const h=await line.locator('[data-kv-point="1"]').boundingBox(),p1=await g(line);await p.mouse.move(h.x+h.width/2,h.y+h.height/2);await p.mouse.down();await p.mouse.move(h.x+h.width/2+65,h.y+h.height/2-40,{steps:7});await p.mouse.up();await p.waitForTimeout(100);let p2=await g(line);pass('line endpoints can be repositioned',p2.w!==p1.w||p2.h!==p1.h);
 await draw('text',[340,485],[625,570]);await text.waitFor();const editor=p.locator('.kv-inline-text');await editor.waitFor();await editor.fill('A quieter creative workspace');await editor.press('Control+Enter');await editor.waitFor({state:'hidden'});pass('text saved in place',await text.locator('.kv-decor-text-content').textContent()==='A quieter creative workspace');
 await p.locator('[data-fmt-field=fontSize]').fill('32');await p.locator('[data-fmt-field=fontSize]').blur();await p.locator('[data-fmt=bold]').click();await p.locator('[data-fmt=align-center]').click();pass('inline typography controls persist',await text.locator('.kv-decor-text-content').evaluate(e=>e.style.fontSize==='32px'&&e.style.fontWeight==='700'&&e.style.textAlign==='center'));
 const t0=await g(text),corner=await text.locator('[data-kv-corner=se]').boundingBox();await p.mouse.move(corner.x+corner.width/2,corner.y+corner.height/2);await p.mouse.down();await p.mouse.move(corner.x+corner.width/2+100,corner.y+corner.height/2+50,{steps:7});await p.mouse.up();await p.waitForTimeout(100);const t1=await g(text);pass('text resizes from actual corner',t1.w>t0.w&&t1.h>t0.h);
 await p.locator('[data-fmt=duplicate]').click();pass('duplicate creates independent native item',await p.locator('.kv-decor-text').count()===2);
 await b('Undo canvas change').click();pass('undo creation removes placement',await p.locator('.kv-decor-text').count()===1);
 await b('Redo canvas change').click();pass('redo returns placement',await p.locator('.kv-decor-text').count()===2);
 await sync();await b('Fit all items').last().click();await p.screenshot({path:'/tmp/kano-xiii-app.png'});
 await b('Save session').click();await p.locator('#session-title').fill('Direct drawing');await b('Save session').last().click();await p.locator('#session-save').waitFor({state:'hidden'});await sync();
 await p.goto(origin+'/?account-demo=1&surface=kanvas');await canvas().waitFor({state:'visible'});await p.locator('.kv-decor-rect').waitFor();pass('small drawing and text persisted after reload',await nodes().count()===5);
 const search=p.locator('.kv-google input');await search.fill('a very long search phrase that should never change the grid bounds '.repeat(6));await p.locator('.kv-search-options').waitFor({state:'visible'});
 for(const [w,h] of [[2048,985],[1920,1080],[1440,900],[1024,768],[768,850],[390,844],[320,650]]){
  await p.setViewportSize({width:w,height:h});await p.waitForTimeout(120);
  const q=await p.evaluate(()=>{const r=s=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return {l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}};return{w:innerWidth,scroll:document.documentElement.scrollWidth,header:r('.kv-header'),search:r('.kv-google'),actions:r('.kv-header-actions'),heading:r('.kv-heading'),dock:r('.kv-drawing-dock'),foot:r('.kv-dock'),viewport:r('.kv-viewport'),suggest:r('.kv-search-options'),locator:r('.kv-legends-locator')}});
  const inside=r=>r.l>=-1&&r.r<=w+1&&r.w>0;
  pass('chrome bounded at '+w,q.scroll<=w&&inside(q.search)&&inside(q.actions)&&inside(q.heading)&&inside(q.dock)&&inside(q.foot)&&inside(q.suggest)&&Math.abs(q.viewport.w-w)<2);
  pass('Legends finder does not overlap bottom tools at '+w,q.locator.w===0||q.locator.l>=q.foot.r||q.locator.b<=q.foot.t);
  pass('search does not collide with actions at '+w,q.search.b<=q.heading.t||q.search.t>=q.actions.b-1||q.search.r<=q.actions.l+1);
  if(w===2048||w===390)await p.screenshot({path:'/tmp/kano-xiii-extension-'+w+'.png'});
 }
 await p.setViewportSize({width:1440,height:900});await search.press('Escape');await p.locator('.kv-search-options').waitFor({state:'hidden'});await b('Find Legends on Kanvas').click();await p.locator('.kv-legends-node').waitFor();pass('native Legends retained',await p.locator('.kv-legends-node').count()===1);
 await p.locator('.kv-legends-glyph').click();await p.locator('.kv-legends-connect').waitFor();pass('native Legends opens without changing workspace bounds',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 pass('no uncaught errors',!errors.length);
 }finally{await browser.close();await new Promise(r=>demo.server.close(r))}
}
run().catch(e=>{console.error(e);process.exitCode=1})

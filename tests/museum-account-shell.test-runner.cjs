// Exercises the default museum shell through the same isolated-account demo
// transport as the existing five-account regression suites; not live Supabase.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),{createDemoServer}=require('../start-sync-demo.cjs');
(async()=>{
 const demo=createDemoServer({port:0}),origin=await demo.start(),url=origin+'/?account-demo=1',exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath();
 const browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const errors=[];
 const button=(p,n)=>p.getByRole('button',{name:n,exact:true});
 const synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000});
 async function login(i,signup,mobile=false){
  const c=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.getByRole('heading',{name:'Welcome back.'}).waitFor();
  if(signup){await button(p,'Create account').click();await p.getByLabel('Full name').fill('Museum Shell '+i);await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check()}
  await p.getByLabel('Email',{exact:true}).fill('museum-shell-'+i+'@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click();await p.locator('#app').waitFor({state:'visible',timeout:30000});if(await button(p,'Skip tour').isVisible())await button(p,'Skip tour').click();await synced(p);return {c,p}
 }
 try{
  for(let i=1;i<=5;i++){
   const {c,p}=await login(i,true);
   assert.equal(await p.locator('.app.library-expanded').count(),1);assert.equal(await p.locator('.note-card').count(),0);
   await p.locator('.capture').click();await button(p,'New document').click();await p.locator('#note-title').fill('Private museum doc '+i);await p.locator('#note-body .tiptap').click();await p.keyboard.insertText('Owner-only content '+i);await button(p,'Return to reading').click();await synced(p);
   await button(p,'Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});await p.locator('.capture').click();await button(p,'Quick card').click();await p.locator('#quick-card-title').fill('Private museum card '+i);await p.locator('#quick-card-body').fill('Another owner-only thought '+i);await button(p,'Save card').click();await synced(p);await p.locator('#primary-nav [data-value=knotes]').click();await p.locator('.capture').click();await p.locator('#note-title').fill('Private K-note '+i);await button(p,'Return to reading').click();await synced(p);await p.locator('#primary-nav [data-value=kanvas]').click();await button(p,'Add items').click();await p.locator('.kv-pick-row').filter({hasText:'Private museum card '+i}).locator('input').check();await p.locator('.kv-pick-row').filter({hasText:'Private K-note '+i}).locator('input').check();await button(p,'Add 2 items').click();await synced(p);await c.close();
   const second=await login(i,false,i===1);const q=second.p;assert.equal(await q.locator('.note-card').count(),2);assert.equal(await q.locator('.kind-document').count(),1);assert.equal(await q.locator('.kind-card').count(),1);
   const titles=await q.locator('.note-card').evaluateAll(a=>a.map(x=>x.getAttribute('aria-label')).sort());assert.deepEqual(titles,['Private museum card '+i,'Private museum doc '+i]);
   if(i===1)await q.locator('.mobile-nav [data-value=knotes]').tap();else await q.locator('#primary-nav [data-value=knotes]').click();
   assert.equal(await q.locator('.note-card').count(),1);assert.equal(await q.locator('.note-card').first().getAttribute('aria-label'),'Private K-note '+i);if(i===1)await q.locator('.mobile-nav [data-action=sidebar]').tap();await q.locator('#primary-nav [data-value=kanvas]').click();await q.locator('.kv-node').first().waitFor();assert.equal(await q.locator('.kv-node').count(),2);assert.equal(await q.locator('.kv-node').filter({hasText:'Private K-note '+i}).count(),1);assert.equal(await q.locator('.kv-node').filter({hasText:'Private museum card '+i}).count(),1);await second.c.close();console.log('PASS default museum/account isolation and cross-device Kanvas '+i)
  }
  assert.deepEqual(errors,[]);console.log('PASS five simulated accounts, no runtime exceptions');
 }finally{await browser.close();demo.server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

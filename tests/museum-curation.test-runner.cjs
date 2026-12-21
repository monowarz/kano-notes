const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),{createDemoServer}=require('../start-sync-demo.cjs')
const check=(label,ok)=>{assert(ok,label);console.log('PASS',label)}
async function run(){
 const demo=createDemoServer({port:0}),origin=await demo.start(),url=origin+'/?account-demo=1'
 const exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[],btn=(p,label)=>p.getByRole('button',{name:label,exact:true}),synced=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 async function user(i,signup,mobile=false){const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},serviceWorkers:'block'}),p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.getByRole('heading',{name:'Welcome back.'}).waitFor();if(signup){await btn(p,'Create account').click();await p.getByLabel('Full name').fill('Curator '+i);await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check()}await p.getByLabel('Email',{exact:true}).fill('curator'+i+'@example.test');await p.getByLabel('Password',{exact:true}).fill('test-only-password');await p.locator('#account-form button[type=submit]').click();await p.locator('#app').waitFor({state:'visible',timeout:30000});if(await btn(p,'Skip tour').isVisible())await btn(p,'Skip tour').click();await synced(p);return {context,p}}
 async function space(p,name,parent=false){await (parent?btn(p,'Subspace'):p.locator('[data-action="space"]').first()).click();await p.locator('#space-name').fill(name);await p.locator('#space-form button[type=submit]').click();await p.locator('#space-form').waitFor({state:'hidden'})}
 async function card(p,title){await btn(p,'Quick card').click();await p.locator('#quick-card-title').fill(title);await p.locator('#quick-card-body').fill('A private thought '+title);await btn(p,'Save card').click();await p.locator('#quick-card-form').waitFor({state:'hidden'})}
 const nav=(p,name)=>p.locator('#sidebar').getByRole('button',{name,exact:true})
 const pick=(p,label)=>p.locator('.curation-choice').filter({hasText:label}).locator('input').check()
 const list=(p,title)=>p.locator('#note-list').getByRole('button',{name:title,exact:true})
 try{
  for(let i=1;i<=5;i++){
   const {context,p}=await user(i,true);check('private empty library '+i,await p.locator('.note-card').count()===0)
   await space(p,'Shelf '+i);await space(p,'Collection '+i,true);await card(p,'Thought '+i);await synced(p)
   await nav(p,'Library').click();await card(p,'Reference '+i);await synced(p)
   await nav(p,'Collection '+i).click();await btn(p,'Add from Library').click();await pick(p,'Reference '+i);await p.locator('#curation-form button[type=submit]').click()
   check('add existing item without moving '+i,await list(p,'Reference '+i).count()===1&&await p.locator('.note-card').count()===2)
   await list(p,'Thought '+i).click();await btn(p,'Note actions').click();await btn(p,'Connections').click();await btn(p,'Connect items').click();await pick(p,'Reference '+i);await p.locator('#relation-kind').selectOption('inspired');await p.locator('#relation-context').fill('Shared topic '+i);await p.locator('#curation-form button[type=submit]').click()
   check('explicit contextual connection '+i,await p.locator('.relation-row').innerText().then(s=>s.includes('Shared topic '+i)))
   if(i===1){await btn(p,'Map').click();check('curated edge rendered in the map',await p.locator('.connection-map .relation-row').innerText().then(t=>t.includes('Shared topic 1')));await btn(p,'List').click();await p.screenshot({path:'/tmp/kano-p3-connections.png'})}
   await p.locator('.modal-head button').click();await synced(p);
   if(i===1){await p.screenshot({path:'/tmp/kano-p3-desktop.png'});await context.setOffline(true);await nav(p,'Collection 1').click();await space(p,'Offline shelf',true);await card(p,'Offline thought');await p.locator('#save-status').getByText('Saved locally · offline',{exact:true}).waitFor({state:'attached',timeout:15000});await context.setOffline(false);await synced(p)}
   await context.close()
  }
  for(let i=1;i<=5;i++){
   const {context,p}=await user(i,false,i===1);check('account '+i+' second device has only its items',await p.locator('.note-card').count()===(i===1?3:2));
   if(i===1){await btn(p,'Open navigation').click()}
   await nav(p,'Collection '+i).click();check('nested collection syncs '+i,await p.locator('.note-card').count()===2);
   await list(p,'Reference '+i).click();await btn(p,'Note actions').click();await btn(p,'Connections').click();check('incoming connection visible '+i,await p.locator('.relation-row').innerText().then(s=>s.includes('Shared topic '+i)))
   await p.locator('.modal-head button').click()
   if(i===1){await p.screenshot({path:'/tmp/kano-p3-mobile.png'});await btn(p,'Back to notes').click();await btn(p,'Space actions').click();await btn(p,'Delete space').click();await btn(p,'No, keep my notes').click();await synced(p);check('deleting collection keeps all items',await p.locator('.note-card').count()===3);await btn(p,'Open navigation').click();check('nested child reparented not deleted',await nav(p,'Offline shelf').count()===1)}
   await context.close()
  }
  const post=async(route,body,token)=>{const res=await fetch(origin+'/__kano_demo/'+route,{method:'POST',headers:{apikey:'kano-local-demo','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:res.status,data:await res.json()}}
  const auth=await post('auth/v1/token?grant_type=password',{email:'curator2@example.test',password:'test-only-password'}),token=auth.data.access_token
  const pull=()=>post('rest/v1/rpc/kano_sync_pull',{p_since:0},token)
  const before=(await pull()).data,n=before.changes.find(e=>e.kind==='note'&&e.payload.museumConnections?.length),member=before.changes.find(e=>e.kind==='note'&&e.payload.museumSpaceIds?.length),parentRecord=before.changes.find(e=>e.kind==='space'&&e.payload.museumParent)
  const legacy=[n,member,parentRecord].map(e=>{const copy=structuredClone(e);delete copy.payload.museumConnections;delete copy.payload.museumSpaceIds;delete copy.payload.museumParent;return copy})
  const push=await post('rest/v1/rpc/kano_sync_push',{p_expected:before.head,p_op_id:crypto.randomUUID(),p_changes:legacy},token)
  const after=(await pull()).data.changes
  check('legacy omission retains all three metadata fields',push.data.ok&&JSON.stringify(after.find(e=>e.key===n.key).payload.museumConnections)===JSON.stringify(n.payload.museumConnections)&&JSON.stringify(after.find(e=>e.key===member.key).payload.museumSpaceIds)===JSON.stringify(member.payload.museumSpaceIds)&&after.find(e=>e.key===parentRecord.key).payload.museumParent===parentRecord.payload.museumParent)
  check('no browser runtime errors',errors.length===0)
 }finally{await browser.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

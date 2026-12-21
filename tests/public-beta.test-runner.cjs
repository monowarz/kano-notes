const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {createDemoServer}=require('../start-sync-demo.cjs')
const {CloudClient}=require('./generated/cloud.js'),{digest}=require('./generated/sync-records.js')
const check=(label,ok=true)=>{assert(ok,label);console.log('PASS',label)}
async function run(){
 const demo=createDemoServer({port:0,confirmEmail:true,betaLimits:{objects:1}}),origin=await demo.start(),url=origin+'/?account-demo=1'
 const config={url:origin+'/__kano_demo',key:'kano-local-demo',demo:true}
 const exe=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath:exe,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[],password='beta-test-password',nextPassword='new-beta-test-password',email=i=>'beta'+i+'@example.test'
 const btn=(p,n)=>p.getByRole('button',{name:n,exact:true}),heading=(p,n)=>p.getByRole('heading',{name:n,exact:true}).waitFor(),submit=p=>p.locator('#account-form button[type=submit]').click(),message=(p,s)=>p.locator('#account-message').getByText(s,{exact:false}).waitFor(),sync=p=>p.locator('#save-status').getByText('Synced & saved',{exact:true}).waitFor({state:'attached',timeout:30000})
 async function page(mobile=false){const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await heading(p,'Welcome back.');return {ctx,p}}
 async function login(p,i,pass=password){await p.getByLabel('Email',{exact:true}).fill(email(i));await p.getByLabel('Password',{exact:true}).fill(pass);await submit(p);await p.locator('#app').waitFor({state:'visible',timeout:30000});if(await btn(p,'Skip tour').isVisible())await btn(p,'Skip tour').click();await sync(p)}
 try{
  for(let i=1;i<=5;i++){
   const {ctx,p}=await page(i===1)
   await btn(p,'Create account').click();await p.getByLabel('Full name').fill('Beta user '+i);await p.getByLabel('Birth date').fill('2000-01-01');await p.getByLabel('Leaf',{exact:true}).check();await p.getByLabel('Email',{exact:true}).fill(email(i));await p.getByLabel('Password',{exact:true}).fill(password);await submit(p);await heading(p,'Verify your email.')
   check('signup '+i+' requires email verification',!await p.locator('#app').isVisible()&&!demo.accounts.get(email(i)).confirmed)
   if(i===1){
    await p.screenshot({path:'/tmp/kano-p6-confirm-mobile.png'})
    await btn(p,'Resend verification code').click();await message(p,'Wait at least 60 seconds')
    const good=demo.mail.get(email(i)+'|email');await p.getByLabel('Email code').fill(good==='000000'?'111111':'000000');await submit(p);await message(p,'invalid or expired')
    check('invalid confirmation cannot open workspace',!demo.accounts.get(email(i)).confirmed&&!await p.locator('#app').isVisible())
   }
   await p.getByLabel('Email code').fill(demo.mail.get(email(i)+'|email'));await submit(p);await heading(p,'Welcome back.');await message(p,'Email verified')
   check('verification '+i+' uses temporary session and returns to password login',demo.accounts.get(email(i)).confirmed&&!await p.locator('#app').isVisible())
   await login(p,i);await btn(p,'Quick card').click();await p.locator('#quick-card-title').fill('Private beta card '+i);await p.locator('#quick-card-body').fill('Beta private test');await btn(p,'Save card').click();await p.locator('#quick-card-form').waitFor({state:'hidden'});await sync(p);if(i===1)await p.locator('[data-action=back]').click();await btn(p,'Private beta card '+i).waitFor()
   check('new verified account '+i+' can create and sync',await btn(p,'Private beta card '+i).count()===1&&await btn(p,'Private beta card '+(i%5+1)).count()===0)
   await ctx.close()
  }
  const {ctx,p}=await page(true)
  await btn(p,'Privacy & your data').click();await heading(p,'Your data, your choice.');check('privacy notice visible before registration',await p.getByText('Private by account.',{exact:true}).isVisible())
  await btn(p,'Back to sign in').click()
  await btn(p,'Forgot password?').click();await heading(p,'Reset your password.');await p.getByLabel('Email',{exact:true}).fill(email(1))
  await ctx.setOffline(true);await submit(p);await message(p,'Connect to the internet');check('offline recovery does not request or expose credentials',!demo.mail.has(email(1)+'|recovery'))
  await ctx.setOffline(false);await submit(p);await heading(p,'Choose a new password.')
  await p.screenshot({path:'/tmp/kano-p6-reset-mobile.png'})
  check('mobile recovery fits viewport',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const code=demo.mail.get(email(1)+'|recovery')
  await p.getByLabel('Email code').fill(code);await p.getByLabel('New password',{exact:true}).fill(nextPassword);await p.getByLabel('Confirm new password',{exact:true}).fill('mismatch-123');await submit(p);await message(p,'passwords do not match')
  check('mismatch does not consume code',demo.codes.has(email(1)+'|recovery'))
  await p.getByLabel('Confirm new password',{exact:true}).fill(nextPassword);await p.getByLabel('Email code').fill(code==='000000'?'111111':'000000');await submit(p);await message(p,'invalid or expired');check('wrong recovery code cannot enter workspace',!await p.locator('#app').isVisible())
  await p.getByLabel('Email code').fill(code);await submit(p);await heading(p,'Welcome back.');await message(p,'Password updated')
  check('reset signs out temporary session without exposing private notes',!await p.locator('#app').isVisible()&&!demo.codes.has(email(1)+'|recovery')&&!p.url().includes(code))
  await p.getByLabel('Email',{exact:true}).fill(email(1));await p.getByLabel('Password',{exact:true}).fill(password);await submit(p);await message(p,'rejected')
  check('old password rejected',!await p.locator('#app').isVisible())
  await login(p,1,nextPassword);check('new password opens same account and previous card',await btn(p,'Private beta card 1').count()===1)
  await btn(p,'Menu').click();await btn(p,'Settings').click();await btn(p,'Account & sync').click();await p.getByRole('button',{name:/^Cloud storage/}).click();await p.getByText('Stored cloud media',{exact:true}).waitFor();check('storage usage shows only caller account',await p.getByText('0.0 MiB used',{exact:true}).isVisible())
  await p.screenshot({path:'/tmp/kano-p6-storage-mobile.png'})
  await ctx.close()
  // Recovery verification uses no persisted session and consumed codes cannot be replayed.
  let persisted=0;const temporary=new CloudClient(config,null,async()=>persisted++)
  await assert.rejects(temporary.verifyEmailCode(email(1),code,'recovery'));check('consumed recovery code cannot be replayed',persisted===0)
  const peer=new CloudClient(config);await peer.signIn(email(2),password);await assert.rejects(peer.resetPassword('unauthorized-direct-reset'))
  check('ordinary signed-in client cannot use recovery-only method')
  // Real image bytes; quota includes unreferenced objects, independent of sync records.
  const a=new CloudClient(config);await a.signIn(email(1),nextPassword)
  const tiny=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/h2wAAAAASUVORK5CYII=','base64')],{type:'image/png'}),other=new Blob([fs.readFileSync(path.join(__dirname,'fixtures','word-test.png'))],{type:'image/png'})
  const hash=await digest(tiny);await a.upload(hash,tiny)
  let u=await a.storageUsage();check('unreferenced media counts toward capacity',u.usedBytes===tiny.size&&u.objects===1&&!u.available)
  await assert.rejects(a.upload(await digest(other),other),/Cloud upload refused/);check('at capacity new image refused without changing account data',(await a.storageUsage()).objects===1&&(await a.pull(0)).changes.some(x=>x.payload.title==='Private beta card 1'))
  await a.upload(hash,tiny);check('existing content-addressed blob remains reusable',(await a.storageUsage()).objects===1)
  const pu=await peer.storageUsage();check('second account sees its own usage only',pu.usedBytes===0&&pu.available)
  const malformed=new Blob(['not an image'],{type:'image/png'});await assert.rejects(peer.upload(await digest(malformed),malformed),/signature/);check('bad image signature rejected before upload')
  await peer.upload(await digest(other),other);check('another account can still upload', (await peer.storageUsage()).objects===1)
  await a.signOut();await peer.signOut()
  check('no browser page errors',errors.length===0)
 }finally{await browser.close();demo.server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path')
const {createDemoServer}=require('../start-sync-demo.cjs')
const checks=[];function check(label,ok){assert(ok,label);checks.push(label);console.log('PASS',label)}
;(async()=>{
 const demo=createDemoServer({port:0}),origin=await demo.start()
 const executablePath=process.env.KANO_CHROMIUM||await (await import('@sparticuz/chromium')).default.executablePath()
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 require("./classic-layout.cjs")(browser)
 const errors=[]
 try{
  for(const width of [320,360,390,430,768,1024,1440]){
   const context=await browser.newContext({viewport:{width,height:width<=430?600:900},isMobile:width<=430,hasTouch:width<=430,deviceScaleFactor:1,reducedMotion:width===320?'reduce':'no-preference'})
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
   const b=(name,exact=true)=>page.getByRole('button',{name,exact})
   await page.goto(origin);await b('Skip tour').click();await page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({state:'attached'})
   if(width<=760)await b('Menu').click()
   await b('Settings').click();await page.getByRole('dialog',{name:'Appearance settings'}).waitFor()
   const bounds=()=>page.evaluate(()=>{
    const modal=document.querySelector('#modal'),all=[...modal.querySelectorAll('.theme-option,.accent-choice,.custom-accent,.font-options button,.settings-tool')],rect=modal.getBoundingClientRect(),bad=[]
    for(const el of all){const r=el.getBoundingClientRect(),left=r.left,right=r.right;if(!r.width||left<rect.left-1||right>rect.right+1||el.scrollWidth>el.clientWidth+2||r.height<42)bad.push(el.textContent.trim()||el.getAttribute('aria-label')||'control');}
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i].getBoundingClientRect(),b=all[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)bad.push('overlap '+i+' '+j)}
    return {bad,overflow:modal.scrollWidth>modal.clientWidth+1,pageOverflow:document.documentElement.scrollWidth>innerWidth+1}
   })
   await page.waitForTimeout(300)
   let result=await bounds();check('Appearance at '+width+'px: all controls fit, no overlapping bounds',!result.bad.length&&!result.overflow&&!result.pageOverflow)
   await b('Dark').click();await page.waitForTimeout(150);result=await bounds();check('Dark appearance at '+width+'px: controls fit',!result.bad.length&&!result.overflow)
   if(width===390){
    await page.screenshot({path:path.join(__dirname,'../docs/release-appearance-mobile-dark.png')})
    await b('Light').click();await b('Backup & recovery').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(__dirname,'../docs/release-appearance-mobile-workspace.png')})
    await b('Backup & recovery').click();await page.getByRole('dialog',{name:'Backup & recovery'}).waitFor();check('backup row accessible on short mobile viewport',await b('Create a backup',false).isVisible())
    await b('Close dialog').click();await b('Menu').click();await b('Settings').click()
    await b('Install & offline').click();await page.getByRole('dialog',{name:'Install & offline'}).waitFor();await page.getByRole('dialog',{name:'Install & offline'}).getByText('Kano '+require('../package.json').version,{exact:false}).waitFor()
    check('install experience identifies current release and offline state',await page.getByRole('dialog',{name:'Install & offline'}).getByText('Kano '+require('../package.json').version,{exact:false}).isVisible())
   }
   if(width===1440){await b('Light').click();await page.screenshot({path:path.join(__dirname,'../docs/release-appearance-desktop.png')});await b('Serif',false).click();check('appearance rerender preserves selected control focus',await page.evaluate(()=>document.activeElement?.dataset.value)==='serif')}
   if(width===320){check('reduced motion disables modal motion',await page.locator('#modal').evaluate(el=>parseFloat(getComputedStyle(el).animationDuration)<.01));await b('Close dialog').click();check('closed phone drawer is excluded from keyboard navigation',await page.locator('#sidebar').evaluate(el=>el.inert))}
   await context.close()
  }
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true})
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin);await page.getByRole('button',{name:'Skip tour'}).click();await page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor()
  const b=(name,exact=true)=>page.getByRole('button',{name,exact})
  // Real hosted profile: hashed scripts execute; unknown injected script does not.
  const blocked=await page.evaluate(async()=>{
   const verdict=new Promise(resolve=>{const timer=setTimeout(()=>resolve(false),2000);document.addEventListener('securitypolicyviolation',e=>{if(e.violatedDirective.startsWith('script-src')){clearTimeout(timer);resolve(true)}},{once:true})})
   const script=document.createElement('script');script.textContent='window.__kanoUnexpectedScriptExecuted=true';document.head.append(script);return (await verdict)&&window.__kanoUnexpectedScriptExecuted!==true
  })
  check('CSP blocks unapproved executable script while Kano still runs',blocked)
  await page.evaluate(async()=>{
   const repo=new KanoCore.Repository(),s=await repo.load();const template=s.notes[0];const now=new Date().toISOString()
   for(let i=0;i<1500;i++){const title='Scale fixture '+String(i).padStart(4,'0'),text='Large library performance '+String(i).padStart(4,'0');s.notes.push({...template,id:'scale-'+i,title,body:text,plain:text,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]},created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null})}
   s.settings.sort='title';await repo.commit(s);repo.close()
  })
  await page.reload();await page.locator('#note-count').getByText(/150[0-9] items/).waitFor()
  check('1,500+ note collection initially renders at most 81 cards',await page.locator('.note-card').count()<=81)
  await b('Show more notes',false).click();check('explicit pagination reaches next batch',await page.locator('.note-card').count()>=160&&await page.locator('.note-card').count()<=161)
  await b('Search anything',false).click();await page.locator('#search-input').fill('Scale fixture');await page.getByText('1500 matches',{exact:true}).waitFor()
  check('large search shows true count, caps initial rendered results at 60',await page.locator('.search-result').count()===60)
  await b('Show more results',false).click();check('search pagination reaches next batch',await page.locator('.search-result').count()===120)
  await page.locator('#search-input').fill('Scale fixture 1499');await page.locator('.search-result').filter({hasText:'Scale fixture 1499'}).click()
  check('search finds a note outside loaded initial batches',await page.locator('#note-title').innerText()==='Scale fixture 1499')
  await b('Edit note').click();await page.locator('#note-title').fill('Literal <img src=x onerror=alert(1)> title')
  await b('Return to reading').click();await page.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor()
  check('untrusted title is rendered as literal text',await page.locator('#note-title img').count()===0&&(await page.locator('#note-title').innerText()).includes('<img'))
  await page.reload();await page.locator('#note-title').waitFor();check('large library edit survives reload',(await page.locator('#note-title').innerText()).includes('Literal <img'))
  await context.close()
  check('all release profiles ran without uncaught runtime errors',errors.length===0)
  console.log('RELEASE CHECKS PASSED:',checks.length)
 }finally{await browser.close();await new Promise(r=>demo.server.close(r))}
})().catch(e=>{console.error(e);process.exit(1)})

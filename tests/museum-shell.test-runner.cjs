const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const check=(label,value)=>{assert(value,label);console.log('PASS',label)};
(async()=>{
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.resolve(__dirname,'../previews/Kano-Preview.html')))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath();
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});let errors=[];
 try{
 const c=await browser.newContext({viewport:{width:1440,height:900}}),p=await c.newPage();
 p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)});
 const b=(name)=>p.getByRole('button',{name,exact:true}),card=(name)=>p.locator('.note-card').filter({hasText:name});
 await p.goto(url);await b('Skip tour').click();await p.locator('.note-card').first().waitFor();
 check('museum first on fresh desktop',await p.locator('.app.library-expanded').count()===1&&!await p.locator('#main-content').isVisible());
 const originalIds=await p.locator('.note-card').evaluateAll(a=>a.map(x=>x.dataset.id).sort());
 await p.locator('.capture').click();await b('Quick card').click();await p.locator('#quick-card-title').fill('Museum shell card');await p.locator('#quick-card-body').fill('A thought to connect');await b('Save card').click();
 await p.locator('#note-title').waitFor({state:'visible'});check('card opens an independent reader',await p.locator('.app.museum-reader').count()===1&&!await p.locator('#collection').isVisible());
 await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 const id=await card('Museum shell card').getAttribute('data-id');check('original item identities preserved',originalIds.every(x=>x&&x!==id)&&(await p.locator('.note-card').evaluateAll(a=>a.map(x=>x.dataset.id))).filter(x=>originalIds.includes(x)).length===originalIds.length);
 await p.locator('#library-search').fill('Museum shell card');check('scoped search finds only matching card',await p.locator('.note-card').count()===1);
 await card('Museum shell card').click({button:'right'});check('right click opens item menu without opening reader',await p.locator('#popover').isVisible()&&await p.locator('#collection').isVisible());
 await p.keyboard.press('ArrowDown');check('keyboard moves focus in context menu',await p.evaluate(()=>document.activeElement?.closest('#popover')!==null));
 await p.keyboard.press('Escape');await card('Museum shell card').click();await p.locator('.app.museum-reader').waitFor();await p.goBack();await p.locator('#collection').waitFor({state:'visible'});
 check('browser back preserves query and item identity',await p.locator('#library-search').inputValue()==='Museum shell card'&&await p.locator('.note-card').count()===1&&await card('Museum shell card').getAttribute('data-id')===id);
 await p.goForward();await p.locator('.app.museum-reader').waitFor();await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 await p.locator('#library-search').fill('');await p.locator('#primary-nav [data-value=knotes]').click();check('K-notes is documents only',await p.locator('.note-card').count()===originalIds.length&&await card('Museum shell card').count()===0);
 await p.locator('.capture').click();await p.locator('#note-title').fill('Museum shell document');await b('Return to reading').click();await p.locator('#primary-nav [data-value=all]').click();check('new K-notes document is also in Library',await card('Museum shell document').count()===1&&await card('Museum shell card').count()===1);
 await card('Museum shell card').locator('..').getByRole('button',{name:'Actions for Museum shell card'}).click();await b('Move to trash').click();check('targeted context action affects only selected card',await card('Museum shell card').count()===0&&await card('Museum shell document').count()===1);
 await p.locator('[data-action=view][data-value=trash]').click();await card('Museum shell card').click({button:'right'});await b('Restore to library').click();await p.locator('#primary-nav [data-value=all]').click();check('restore keeps canonical item ID',await card('Museum shell card').getAttribute('data-id')===id);
 await p.locator('.capture').click();await b('Save a link').click();await p.locator('#source-url').fill('https://example.com/research');await p.locator('#source-title').fill('Museum source');await p.locator('#source-reflection').fill('My reference');await p.locator('#source-preview-opt').uncheck();await b('Save source').click();await p.locator('#note-title').waitFor({state:'visible'});await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 await p.locator('.capture').click();await b('New table').click();await p.locator('[data-template="content"]').click();await p.locator('#table-title-new').fill('Museum planner');await b('Create table').click();await p.locator('#table-surface').waitFor();await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 check('unified creation supports documents, cards, links and tables',await p.locator('.kind-document').count()===originalIds.length+1&&await p.locator('.kind-card').count()===1&&await p.locator('.kind-link').count()===1&&await p.locator('.kind-table').count()===1);
 await b('Links').click();check('link facet isolates sources',await p.locator('.note-card').count()===1);await b('All').click();
 await p.locator('.capture').click();await b('New space').click();await p.locator('#space-name').fill('Creative museum');await p.locator('#space-form button[type=submit]').click();await p.locator('#space-form').waitFor({state:'hidden'});
 await p.locator('.capture').click();await b('Create subspace').click();await p.locator('#space-name').fill('References');await p.locator('#space-form button[type=submit]').click();await p.locator('#space-form').waitFor({state:'hidden'});
 await p.locator('#space-curation [data-action=space-library]').click();await p.locator('.curation-choice').filter({hasText:'Museum source'}).locator('input').check();await p.locator('#curation-form button[type=submit]').click();
 check('nested Space uses canonical item instead of a duplicate',await card('Museum source').count()===1);const sourceId=await card('Museum source').getAttribute('data-id');await p.locator('#primary-nav [data-value=all]').click();check('same source ID in Library',await card('Museum source').count()===1&&await card('Museum source').getAttribute('data-id')===sourceId);
 await p.screenshot({path:'/tmp/kano19-desktop.png'});
 for(const width of [360,390,430,768,1024,1440,1920]){
 await p.setViewportSize({width,height:width<500?844:900});await p.waitForTimeout(100);check('no horizontal overflow '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#collection').scrollWidth<=document.querySelector('#collection').clientWidth+1));if(width===390)await p.screenshot({path:'/tmp/kano19-mobile.png'});
 }
 await p.setViewportSize({width:390,height:844});await p.locator('#note-list').evaluate(el=>el.scrollTop=el.scrollHeight);await p.waitForTimeout(100);const last=p.locator('.note-card').last();await last.scrollIntoViewIfNeeded();const offset=await p.locator('#note-list').evaluate(el=>el.scrollTop);await last.click();await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});await p.waitForTimeout(120);check('mobile gallery return restores scroll position',offset>0&&Math.abs(await p.locator('#note-list').evaluate(el=>el.scrollTop)-offset)<8);
 await c.close();
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const m=await mobile.newPage();m.on('pageerror',e=>errors.push(e.message));
 await m.goto(url);await m.getByRole('button',{name:'Skip tour'}).click();await m.locator('.mobile-capture').tap();check('mobile FAB offers unified creation',await m.getByRole('button',{name:'Save a link',exact:true}).isVisible());
 await m.getByRole('button',{name:'Quick card',exact:true}).tap();await m.locator('#quick-card-body').fill('Touch card');await m.getByRole('button',{name:'Save card',exact:true}).tap();await m.getByRole('button',{name:'Back to notes',exact:true}).tap();
 const mc=m.locator('.note-card').filter({hasText:'Touch card'});await mc.waitFor();await mc.scrollIntoViewIfNeeded();const r=await mc.boundingBox(),client=await mobile.newCDPSession(m);const point={x:Math.round(r.x+r.width/2),y:Math.round(r.y+35)};await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await m.waitForTimeout(650);await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});check('mobile hold opens app actions',await m.locator('#popover').isVisible());await m.getByRole('button',{name:'Select item',exact:true}).click();check('selection remains available as explicit action',await m.locator('#bulk-bar').isVisible());
 check('no JS exceptions',!errors.length);await mobile.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

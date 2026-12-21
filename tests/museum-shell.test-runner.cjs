const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const check=(label,value)=>{assert(value,label);console.log('PASS',label)};
(async()=>{
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.resolve(__dirname,'../previews/Kano-Preview.html')))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath();
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});let errors=[];
 try{
 const c=await browser.newContext({viewport:{width:1440,height:900}}),p=await c.newPage();
 if(process.env.KANO_CPU_THROTTLE){const session=await c.newCDPSession(p);await session.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.KANO_CPU_THROTTLE)})}
 p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)});
 const b=(name)=>p.getByRole('button',{name,exact:true}),card=(name)=>p.locator('.note-card').filter({hasText:name});
 await p.goto(url);await b('Skip tour').click();await p.locator('.note-card').first().waitFor();
 check('museum first on fresh desktop',await p.locator('.app.library-expanded').count()===1&&!await p.locator('#main-content').isVisible());
 const originalIds=await p.locator('.note-card').evaluateAll(a=>a.map(x=>x.dataset.id).sort());
 await p.locator('.capture').click();await b('Quick card').click();await p.locator('#quick-card-title').fill('Museum shell card');await p.locator('#quick-card-body').fill('A thought to connect');await b('Save card').click();
 await p.locator('#quick-card-form').waitFor({state:'hidden'});check('quick creation stays in gallery',await p.locator('#collection').isVisible());await card('Museum shell card').click();await p.locator('#note-title').waitFor({state:'visible'});check('card opens an independent reader',await p.locator('.app.museum-reader').count()===1&&!await p.locator('#collection').isVisible());
 await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 const id=await card('Museum shell card').getAttribute('data-id');check('original item identities preserved',originalIds.every(x=>x&&x!==id)&&(await p.locator('.note-card').evaluateAll(a=>a.map(x=>x.dataset.id))).filter(x=>originalIds.includes(x)).length===originalIds.length);
 await p.locator('#library-search').fill('Museum shell card');check('scoped search finds only matching card',await p.locator('.note-card').count()===1);
 await card('Museum shell card').click({button:'right'});check('right click opens item menu without opening reader',await p.locator('#popover').isVisible()&&await p.locator('#collection').isVisible());
 await p.keyboard.press('ArrowDown');check('keyboard moves focus in context menu',await p.evaluate(()=>document.activeElement?.closest('#popover')!==null));
 await p.keyboard.press('Escape');await card('Museum shell card').click();await p.locator('.app.museum-reader').waitFor();await p.goBack();await p.locator('#collection').waitFor({state:'visible'});
 check('browser back preserves query and item identity',await p.locator('#library-search').inputValue()==='Museum shell card'&&await p.locator('.note-card').count()===1&&await card('Museum shell card').getAttribute('data-id')===id);
 await p.goForward();await p.locator('.app.museum-reader').waitFor();await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 await p.locator('#library-search').fill('');await p.locator('#primary-nav [data-value=knotes]').click();check('legacy items remain in Library until classified',await p.locator('.note-card').count()===0&&await card('Museum shell card').count()===0);
 await p.locator('.capture').click();await p.locator('#note-title').fill('Museum shell document');await b('Return to reading').click();await p.locator('#primary-nav [data-value=all]').click();check('new K-note stays out of Library',await card('Museum shell document').count()===0&&await card('Museum shell card').count()===1);
 await card('Museum shell card').click({button:'right'});await b('Move to trash').click();check('targeted context action affects only selected card',await card('Museum shell card').count()===0&&await card('Museum shell document').count()===0);
 await p.locator('[data-action=view][data-value=trash]').click();await card('Museum shell card').click({button:'right'});await b('Restore item').click();await p.locator('#primary-nav [data-value=all]').click();check('restore keeps canonical item ID',await card('Museum shell card').getAttribute('data-id')===id);
 await p.locator('.capture').click();await b('Save a link').click();await p.locator('#source-url').fill('https://example.com/research');await p.locator('#source-title').fill('Museum source');await p.locator('#source-reflection').fill('My reference');await p.locator('#source-preview-opt').uncheck();await b('Save source').click();await p.locator('#note-title').waitFor({state:'visible'});await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 await p.locator('.capture').click();await b('New table').click();await p.locator('[data-template="content"]').click();await p.locator('#table-title-new').fill('Museum planner');await b('Create table').click();await p.locator('#table-surface').waitFor();await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});
 check('unified creation supports documents, cards, links and tables',await p.locator('.kind-document').count()===originalIds.length&&await p.locator('.kind-card').count()===1&&await p.locator('.kind-link').count()===1&&await p.locator('.kind-table').count()===1);
 await b('Links').click();check('link facet isolates sources',await p.locator('.note-card').count()===1);await b('All').click();
 await p.locator('.nav-heading [data-action=space]').click();await p.locator('#space-name').fill('Creative museum');await p.locator('[data-emoji-value="🎬"]').click();await p.locator('#space-form button[type=submit]').click();await p.locator('#space-form').waitFor({state:'hidden'});
 await p.locator('.space-tree-row').filter({hasText:'Creative museum'}).hover();await p.getByRole('button',{name:'Create subspace in Creative museum',exact:true}).click();await p.locator('#space-name').fill('References');await p.locator('[data-emoji-value="📚"]').click();await p.locator('#space-form button[type=submit]').click();await p.locator('#space-form').waitFor({state:'hidden'});
 await p.locator('.capture').click();await p.locator('#popover').getByRole('button',{name:'Add from Library',exact:true}).click();await p.locator('.curation-choice').filter({hasText:'Museum source'}).locator('input').check();await p.locator('#curation-form button[type=submit]').click();
 check('nested Space uses canonical item instead of a duplicate',await card('Museum source').count()===1);const sourceId=await card('Museum source').getAttribute('data-id');await p.locator('#primary-nav [data-value=all]').click();check('same source ID in Library',await card('Museum source').count()===1&&await card('Museum source').getAttribute('data-id')===sourceId);
 await p.locator('.search-launch').click();await p.locator('#search-input').fill('Museum shell document');check('global search labels K-notes origin',await p.locator('.search-result').first().innerText().then(t=>t.includes('K-notes')));await p.locator('.search-result').first().click();await p.locator('#note-title').waitFor({state:'visible'});await b('Back to notes').click();await card('Museum shell document').waitFor();
 check('K-note has no type badge or persistent action menu',await card('Museum shell document').locator('.item-kind').count()===0&&await p.locator('.card-menu').count()===0);
 await p.locator('#local-search-btn').click();await p.locator('#search-input').fill('Museum source');check('local search excludes library',await p.locator('.search-result').count()===0);await b('Close search').click();
 await card('Museum shell document').click({button:'right'});await b('Open in panel').click();await p.locator('.app.reader-panel').waitFor();const separator=p.locator('#reader-divider');await separator.focus();const width=Number(await separator.getAttribute('aria-valuenow'));await p.keyboard.press('ArrowRight');check('panel resize keyboard control',Number(await separator.getAttribute('aria-valuenow'))>width);await b('Back to notes').click();
 await p.locator('.nav-item[data-value^="space:"]').filter({hasText:'References'}).click();await p.locator('.capture').click();await p.locator('#popover').getByRole('button',{name:'Add from K-notes',exact:true}).click();await p.locator('.curation-choice').filter({hasText:'Museum shell document'}).locator('input').check();await p.locator('#curation-form button[type=submit]').click();check('K-note can appear in space without changing home',await card('Museum shell document').count()===1);await p.locator('#primary-nav [data-value=all]').click();check('K-note still excluded from Library',await card('Museum shell document').count()===0);
 await p.locator('#primary-nav [data-value=knotes]').click();await card('Museum shell document').click({button:'right'});await b('Copy to Library').click();check('copy preserves K-note',await card('Museum shell document').count()===1);await p.locator('#primary-nav [data-value=all]').click();await card('Museum shell document').click({button:'right'});await b('Move to trash').click();check('removing Library copy leaves original independent',await card('Museum shell document').count()===0);
 await p.locator('.nav-item[data-value^="space:"]').filter({hasText:'Creative museum'}).click();check('folder and emoji shown for nested space',await p.locator('.space-child').filter({hasText:'References'}).innerText().then(t=>t.includes('📚')));await p.locator('#collection').dispatchEvent('contextmenu',{clientX:600,clientY:450,bubbles:true});check('blank collection context menu offers both homes and subspace',await p.locator('#popover').getByRole('button',{name:'Create subspace',exact:true}).isVisible()&&await p.locator('#popover').getByRole('button',{name:'Add from K-notes',exact:true}).isVisible());await p.keyboard.press('Escape');await p.locator('#primary-nav [data-value=all]').click();
 await p.screenshot({path:'/tmp/kano21-desktop.png'});
 for(const width of [360,390,430,768,1024,1440,1920]){
 await p.setViewportSize({width,height:width<500?844:900});await p.waitForTimeout(100);check('no horizontal overflow '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#collection').scrollWidth<=document.querySelector('#collection').clientWidth+1));if(width===390)await p.screenshot({path:'/tmp/kano19-mobile.png'});
 }
 await p.setViewportSize({width:390,height:844});
 // Resize must settle masonry before measuring the initial scroll position.
 const scrollMetrics=()=>p.locator('#note-list').evaluate(el=>({y:el.scrollTop,max:el.scrollHeight-el.clientHeight,tucked:document.querySelector('#app').classList.contains('facets-tucked')}));
 const settled=()=>p.evaluate(async()=>{let prev='',stable=0;for(let i=0;i<120;i++){await new Promise(requestAnimationFrame);const l=document.querySelector('#note-list'),f=document.querySelector('#library-facets'),a=document.querySelector('#app');const sig=[l.clientWidth,l.clientHeight,l.scrollHeight,l.scrollTop,f.getBoundingClientRect().height].join(',');stable=sig===prev&&!a.classList.contains('gallery-restoring')?stable+1:0;if(stable>=4)return;prev=sig}throw Error('Gallery layout did not settle')});
 await settled();await p.locator('#note-list').evaluate(el=>el.scrollTop=el.scrollHeight);await settled();
 const last=p.locator('.note-card').last();await last.scrollIntoViewIfNeeded();await settled();const before=await scrollMetrics(),offset=before.y;
 check('mobile fixture has a real scrolled gallery',offset>0);
 await last.click();await b('Back to notes').click();await p.locator('#collection').waitFor({state:'visible'});await p.waitForTimeout(120);
 const restored=await scrollMetrics();
 check('mobile gallery return restores scroll position',offset>0&&Math.abs(restored.y-offset)<8);
 check('mobile gallery return preserves filter bar posture',restored.tucked===before.tucked);
 await settled();check('mobile gallery offset survives delayed layout',Math.abs((await scrollMetrics()).y-offset)<8);
 // The same offset and facet posture must survive browser history as well.
 await p.goForward();await p.locator('.app.museum-reader').waitFor();await p.goBack();await p.locator('#collection').waitFor({state:'visible'});await settled();
 const historyRestored=await scrollMetrics();check('mobile browser history restores gallery scroll and facets',Math.abs(historyRestored.y-offset)<8&&historyRestored.tucked===before.tucked);
 // A real user scroll following restoration must still reveal the filters.
 await p.locator('#note-list').evaluate(el=>el.scrollTop=0);await settled();check('mobile scroll up restores visible filters',(await scrollMetrics()).y===0&&!(await scrollMetrics()).tucked);
 
 await c.close();
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const m=await mobile.newPage();m.on('pageerror',e=>errors.push(e.message));
 await m.goto(url);await m.getByRole('button',{name:'Skip tour'}).click();await m.locator('.mobile-capture').tap();check('mobile FAB offers unified creation',await m.getByRole('button',{name:'Save a link',exact:true}).isVisible());
 await m.getByRole('button',{name:'Quick card',exact:true}).tap();await m.locator('#quick-card-body').fill('Touch card');await m.getByRole('button',{name:'Save card',exact:true}).tap();await m.locator('#quick-card-form').waitFor({state:'hidden'});
 const mc=m.locator('.note-card').filter({hasText:'Touch card'});await mc.waitFor();await mc.scrollIntoViewIfNeeded();const r=await mc.boundingBox(),client=await mobile.newCDPSession(m);const point={x:Math.round(r.x+r.width/2),y:Math.round(r.y+35)};await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await m.waitForTimeout(650);await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});check('mobile hold opens app actions',await m.locator('#popover').isVisible());await m.getByRole('button',{name:'Select item',exact:true}).click();check('selection remains available as explicit action',await m.locator('#bulk-bar').isVisible());
 check('no JS exceptions',!errors.length);await mobile.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

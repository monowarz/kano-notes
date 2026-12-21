const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const check=(label,value)=>{assert(value,label);console.log('PASS',label)};
(async()=>{
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.resolve(__dirname,'../previews/Kano-Preview.html')))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath();
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const c=await browser.newContext({viewport:{width:1440,height:900}}),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const requests=new Set();await c.route('https://i.ytimg.com/**',r=>{requests.add(r.request().url());return r.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(path.join(__dirname,'fixtures','word-test.png'))})});
 await p.goto(url);await p.getByRole('button',{name:'Skip tour'}).click();
 await p.evaluate(async()=>{
  const repo=new KanoCore.Repository(),s=await repo.load(),template=s.notes[0],now=new Date().toISOString();
  const initial=s.notes.map(n=>({...n,archived:true}));s.notes=Array.from({length:1000},(_,i)=>{const key=String(i).padStart(4,'0'),text='A reusable idea '+key+' '+('Creative direction and film notes. '.repeat(30))+'unique-end-'+key;return {...template,id:'final-'+key,title:'Exhibit '+key,body:text,plain:text,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]},created:now,updated:now,space:'inbox',tags:[],itemType:i>=80&&i%4===0?'card':'document',...(i<80?{museumSource:{version:1,type:'link',url:'https://www.youtube.com/watch?v=KanoQA_'+key,preview:'ready',moments:[]}}:{}),favorite:false,archived:false,trashed:false,daily:null}});
  s.lastId=s.notes[0].id;s.notes.push(...initial);s.settings.sort='title';s.settings.onboarding=true;await repo.commit(s);repo.close()
 });
 const t=Date.now();await p.reload();await p.locator('#note-count').getByText('1000 items',{exact:true}).waitFor();
 const elapsed=Date.now()-t;console.log('MEASURE warm reload to 1000-item count (ms)',elapsed);check('initial card batch bounded at 80',await p.locator('.note-card').count()===80);
 await p.waitForFunction(()=>document.querySelectorAll('#note-list .source-thumbnail img').length>0);
 const before=requests.size;check('offscreen remote previews are not requested eagerly',before>0&&before<80);
 await p.locator('.note-card').last().scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>{const img=document.querySelector('.museum-item:last-child .source-thumbnail img')||document.querySelectorAll('#note-list .source-thumbnail img')[document.querySelectorAll('#note-list .source-thumbnail img').length-1];return img?.complete&&img.naturalWidth>0&&img.src.includes('0079')});
 check('scroll loads further thumbnails',requests.size>before);await p.locator('#note-list').evaluate(el=>el.scrollTop=0);
 const result=await p.evaluate(()=>{
  const input=document.getElementById('library-search'),ms=[];
  for(const q of ['unique-end-0999','Exhibit 07','Exhibit 01','unique-end-0500','Creative direction','Exhibit 09','unique-end-0000','Exhibit 03','Exhibit 05','Exhibit 08']){
   const t=performance.now();input.value=q;input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#note-list').getBoundingClientRect();ms.push(performance.now()-t)
  }
  input.value='unique-end-0999';input.dispatchEvent(new Event('input',{bubbles:true}));
  return {ms,found:document.querySelector('.note-card')?.dataset.id,count:document.querySelectorAll('.note-card').length}
 });
 console.log('MEASURE filter/render samples (ms)',JSON.stringify(result.ms.map(x=>Math.round(x))));
 check('full content searchable beyond bounded excerpt',result.found==='final-0999'&&result.count===1);
 check('each card preview stays within 480 characters',await p.locator('.note-card .preview').evaluateAll(a=>a.every(x=>x.textContent.length<=480)));
 await p.locator('.note-card').focus();await p.keyboard.press('Shift+F10');check('keyboard context menu opens',await p.locator('#popover').isVisible());await p.keyboard.press('Escape');check('Escape restores card focus',await p.locator('.note-card').evaluate(e=>e===document.activeElement));
 await p.locator('.skip-link').focus();await p.keyboard.press('Enter');check('skip link targets visible gallery',await p.evaluate(()=>document.activeElement.id==='collection'));
 await p.locator('#library-search').fill('');
 for(const width of [320,360,390,430,768,1024,1440,1920]){
  await p.setViewportSize({width,height:width<500?844:900});await p.waitForTimeout(60);
  check('gallery stays in viewport at '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#collection').scrollWidth<=document.querySelector('#collection').clientWidth+1));
 }
 await p.setViewportSize({width:390,height:844});await p.locator('#library-search').fill('Exhibit 08');
 check('mobile card menu does not overlap the title',await p.locator('.museum-item').first().evaluate(el=>el.querySelector('.card-menu').getBoundingClientRect().bottom<=el.querySelector('.note-title').getBoundingClientRect().top+1));
 await p.waitForTimeout(350);await p.screenshot({path:path.join(__dirname,'../docs/kano-2-mobile-library.png')});
 await p.locator('#library-search').fill('unique-end-0999');await p.locator('.note-card').click();await p.locator('#note-title').waitFor({state:'visible'});
 await p.locator('.skip-link').focus();await p.keyboard.press('Enter');check('skip link targets visible reader',await p.evaluate(()=>document.activeElement.id==='main-content'));
 await p.getByRole('button',{name:'Edit note',exact:true}).click();await p.locator('#note-body .tiptap').press('End');await p.keyboard.type(' saved-final');
 await p.getByRole('button',{name:'Return to reading',exact:true}).click();await p.locator('#save-status').getByText('Saved locally',{exact:true}).waitFor({state:'attached'});
 await p.reload();await p.locator('#note-count').waitFor();await p.locator('#library-search').fill('saved-final');check('edited content survives refresh and is indexed',await p.locator('.note-card').count()===1);
 check('no uncaught browser exceptions',errors.length===0);
 await c.close()
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

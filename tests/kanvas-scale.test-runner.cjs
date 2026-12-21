const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http')
;(async()=>{
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.resolve(__dirname,'../previews/Kano-Preview.html')))})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch({executablePath:process.env.KANO_CHROMIUM||await(await import('@sparticuz/chromium')).default.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 const context=await browser.newContext({viewport:{width:1440,height:900},hasTouch:true}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.getByRole('button',{name:'Skip tour'}).click();await p.waitForTimeout(700)
 await p.evaluate(async()=>{
  const repo=new KanoCore.Repository(),s=await repo.load(),sample=s.notes[0],now=new Date().toISOString()
  for(let i=0;i<1000;i++){const id='canvas-scale-'+i;s.notes.push({...sample,id,title:'Idea '+i,body:'One idea',plain:'One idea',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'One idea'}]}]},created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null,museumCanvas:KanoCore.canvasPlacement((i%25)*345,Math.floor(i/25)*255,300,220,i<999?['canvas-scale-'+(i+1)]:[])})}
  await repo.commit(s);repo.close()
 })
 await p.reload();await p.locator('#primary-nav [data-value=kanvas]').click();await p.locator('.kv-node').first().waitFor();assert.equal(await p.locator('.kv-node').count(),1000)
 const fit=await p.locator('.kv-viewport').evaluate(el=>{const v=el.getBoundingClientRect(),nodes=[...el.querySelectorAll('.kv-node')].map(n=>n.getBoundingClientRect());return nodes.every(r=>r.left>=v.left-2&&r.right<=v.right+2&&r.top>=v.top-2&&r.bottom<=v.bottom+2)})
 assert(fit,'fit contains all thousand nodes');console.log('PASS 1,000 placements and 999 edges fit inside board')
 // Actual Chromium emulated touch pinch, rather than synthesized JS pointer events.
 const session=await context.newCDPSession(p);await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
 const rect=await p.locator('.kv-viewport').boundingBox(),x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+20)
 const zoomBefore=parseFloat(await p.locator('.kv-percent').innerText())
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-40,y,id:1},{x:x+40,y,id:2}]})
 await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-100,y,id:1},{x:x+100,y,id:2}]})
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await p.waitForTimeout(200);assert(parseFloat(await p.locator('.kv-percent').innerText())>zoomBefore,'touch pinch increases zoom');console.log('PASS two-finger touch pinch zoom')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);console.log('PASS bounded browser layout and no runtime errors')
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

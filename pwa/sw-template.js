/* Kano shell cache. An immutable build manifest ties each asset to its exact bytes. */
'use strict';
const BUILD='__BUILD__',SCOPE=new URL(self.registration.scope),PREFIX='kano-shell:'+SCOPE.pathname+':',CACHE=PREFIX+BUILD
const FILES=__FILES__
const URLS=FILES.map(file=>new URL(file.path,SCOPE).href),SHELL=SCOPE.href,INDEX=new URL('index.html',SCOPE).href
// Never fetch index.html: hosts may redirect it. Never store redirected responses.
async function precache(){
 const cache=await caches.open(CACHE)
 await cache.addAll(FILES.map((file,i)=>new Request(URLS[i],{cache:'reload',credentials:'same-origin',integrity:file.integrity,redirect:'error'})))
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 try{await precache()}catch(error){await caches.delete(CACHE);throw error}
 // Old clients may have unsaved edits. Do not skip waiting on routine updates.
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Keep one previous coherent shell for tabs still running its fingerprinted chunks.
 // Never reuse that shell for navigation or unversioned resources.
 const old=(await caches.keys()).filter(name=>name.startsWith(PREFIX)&&name!==CACHE)
 for(const name of old.slice(0,-1))await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==SCOPE.origin)return
 const shell=req.mode==='navigate'&&(url.pathname===SCOPE.pathname||url.pathname===new URL(INDEX).pathname)
 const asset=URLS.includes(url.href)
 const oldChunk=!asset&&!url.search&&url.pathname.startsWith(SCOPE.pathname+'assets/')&&/^(?:main|chunk|styles|font)-[A-Z0-9]+\.(?:js|css|woff2?)$/.test(url.pathname.slice((SCOPE.pathname+'assets/').length))
 if(!shell&&!asset&&!oldChunk)return // authentication, recovery and external network remain outside shell cache
 event.respondWith((async()=>{
  if(oldChunk){
   for(const name of (await caches.keys()).filter(name=>name.startsWith(PREFIX)&&name!==CACHE).reverse()){
    const previous=await (await caches.open(name)).match(req);if(previous&&!previous.redirected)return previous
   }
   return fetch(req)
  }
  const cache=await caches.open(CACHE),hit=await cache.match(shell?SHELL:req)
  if(hit){
   if(!hit.redirected)return hit
   if(shell&&new URL(hit.url).origin===SCOPE.origin)return new Response(hit.body,{status:hit.status,statusText:hit.statusText,headers:hit.headers})
  }
  // On an evicted asset, only serve the exact expected bytes. Never fill
  // this version with a different deployment's chunk or unverified shell.
  try{
   if(shell){
    // An HTTP error/redirect from the network is passed to the browser.
    // It can bootstrap the new release when the old shell was evicted.
    return await fetch(req)
   }
   const i=URLS.indexOf(url.href)
   return await fetch(new Request(req,{integrity:FILES[i].integrity,redirect:'error',cache:'reload'}))
  }catch{
   return new Response('Kano’s offline app files are unavailable. Reconnect and open '+new URL('recovery.html',SCOPE).href+' to repair application files without deleting your notes.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})
  }
 })())
})
self.addEventListener('message',event=>{
 const port=event.ports[0]
 if(event.data?.type==='KANO_STATUS'){
  event.waitUntil((async()=>{try{
   const cache=await caches.open(CACHE),ready=(await Promise.all(URLS.map(url=>cache.match(url)))).every(hit=>hit&&!hit.redirected)
   port?.postMessage({type:'KANO_STATUS',version:BUILD,ready})
  }catch{port?.postMessage({type:'KANO_STATUS',version:BUILD,ready:false})}})())
 }else if(event.data?.type==='KANO_REPAIR_CACHE'){
  event.waitUntil(precache().then(()=>port?.postMessage({ready:true})).catch(()=>port?.postMessage({ready:false})))
 }else if(event.data?.type==='KANO_ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting())
})

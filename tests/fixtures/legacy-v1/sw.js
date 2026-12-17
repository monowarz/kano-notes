/* Kano shell cache. Build identifier is computed from the published assets. */
'use strict';
const BUILD='3d1097e72d9f1706'
const SCOPE=new URL(self.registration.scope)
const PREFIX='kano-shell:'+SCOPE.pathname+':'
const CACHE=PREFIX+BUILD
const FILES=[{"path":"./icons/kano-192.png","integrity":"sha256-qjMzmqiGby666E+X22NTgRMwINSgFssuKM/pI3ZTnXE="},{"path":"./icons/kano-512.png","integrity":"sha256-dJr5wYyYSknil8MjVBy6M20sKkPOPtkO2SnV9D7+Dcg="},{"path":"./icons/kano-apple-180.png","integrity":"sha256-ND82ExKNwVltzBMzzm5gg5GN+FFIMEI4GJ53KVfCQxI="},{"path":"./icons/kano-maskable-512.png","integrity":"sha256-1qPWFoUR1tSsyccwxZLCCBHiTAs0cSYh+h5wgtogwHQ="},{"path":"./index.html","integrity":"sha256-YT795U//3Sv/foVOYEWUUrZtHUzuRlSrxpuuv5vWzW4="},{"path":"./manifest.webmanifest","integrity":"sha256-3gs5bgDaVoSFnfgIV/r6LcW5UeOMromDntXHvXK14KY="}]
const URLS=FILES.map(file=>new URL(file.path,SCOPE).href)
const SHELL=new URL('./index.html',SCOPE).href
async function precache(){
 const cache=await caches.open(CACHE)
 await cache.addAll(FILES.map((file,i)=>new Request(URLS[i],{cache:'reload',credentials:'same-origin',integrity:file.integrity})))
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   // Verify a whole release atomically before it can activate.
   await precache()
 })())
 // Do not call skipWaiting here: the existing app may have unsaved edits.
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name)
  await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==SCOPE.origin)return
 const shellNavigation=req.mode==='navigate'&&(url.pathname===SCOPE.pathname||url.pathname===new URL(SHELL).pathname)
 const exactAsset=URLS.includes(url.href)
 if(!shellNavigation&&!exactAsset)return
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE)
  const key=shellNavigation?SHELL:req
  const hit=await cache.match(key)
  // Serve one consistent release; a new service worker prepares the next release.
  if(hit)return hit
  try {
    const response=await fetch(req)
    // Do not mix newer assets into this versioned cache if a browser evicted it.
    return response
  }catch{
    return new Response('Kano’s offline files are missing. Reconnect to open Kano; your local database has not been intentionally changed.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})
  }
 })())
})
self.addEventListener('message',event=>{
 const port=event.ports[0]
 if(event.data?.type==='KANO_STATUS'){
  event.waitUntil((async()=>{
   try{const cache=await caches.open(CACHE);const ready=(await Promise.all(URLS.map(url=>cache.match(url)))).every(Boolean);port?.postMessage({type:'KANO_STATUS',version:BUILD,ready})}
   catch{port?.postMessage({type:'KANO_STATUS',version:BUILD,ready:false})}
  })())
 }else if(event.data?.type==='KANO_REPAIR_CACHE'){
  event.waitUntil(precache().then(()=>port?.postMessage({ready:true})).catch(()=>port?.postMessage({ready:false})))
 }else if(event.data?.type==='KANO_ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting())
})

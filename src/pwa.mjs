/* Progressive enhancement; previews intentionally do not register a service worker. */
export const KanoPWA=(()=>{
 'use strict'
 const hosted=!!document.querySelector('meta[name="kano-pwa"][content="enabled"]')
 const allowed=hosted&&window.top===window&&window.isSecureContext&&'serviceWorker' in navigator
 const display=matchMedia('(display-mode: standalone)')
 let registration=null,installEvent=null,checking=false,applying=false,activeBuild=null
 const state={hosted,allowed,ready:false,waiting:false,installed:display.matches||navigator.standalone===true,available:false,online:navigator.onLine,error:null,phase:allowed?'preparing':'unavailable',version:null}
 function emit(){document.dispatchEvent(new CustomEvent('kano:pwa-state',{detail:{...state}}))}
 function patch(data){Object.assign(state,data);emit()}
 function ask(worker,type='KANO_STATUS',timeout=3000){
  return new Promise((resolve,reject)=>{
   if(!worker)return resolve(null)
   const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error('Offline status check timed out'))},timeout)
   channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve(event.data)}
   try{worker.postMessage({type},[channel.port2])}catch(error){clearTimeout(timer);channel.port1.close();reject(error)}
  })
 }
 async function refresh(){
  if(!allowed)return
  const worker=navigator.serviceWorker.controller
  try{
   const info=await ask(worker)
   const ready=info?.type==='KANO_STATUS'&&info.ready===true
   if(info?.version)activeBuild=info.version
   patch({ready,version:activeBuild,waiting:!!registration?.waiting,phase:ready?'ready':worker?'missing':'preparing',error:null})
  }catch(error){patch({ready:false,phase:'error',error:error.message,waiting:!!registration?.waiting})}
 }
 function watch(worker){
  if(!worker)return
  worker.addEventListener('statechange',()=>{
   if(worker.state==='installed'&&navigator.serviceWorker.controller)patch({waiting:!!registration?.waiting})
   if(worker.state==='redundant'&&!registration?.active)patch({phase:'error',error:'Offline installation failed. Reconnect and check again.'})
   if(worker.state==='activated')void refresh()
  })
 }
 async function register(){
  if(!allowed)return
  try{
   registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
   watch(registration.installing);watch(registration.waiting)
   registration.addEventListener('updatefound',()=>watch(registration.installing))
   await refresh()
   navigator.serviceWorker.ready.then(()=>refresh()).catch(()=>{})
  }catch(error){patch({phase:'error',error:error.message,ready:false})}
 }
 window.addEventListener('beforeinstallprompt',event=>{
  if(!allowed)return;event.preventDefault();installEvent=event;patch({available:true})
 })
 window.addEventListener('appinstalled',()=>{installEvent=null;patch({installed:true,available:false})})
 display.addEventListener?.('change',()=>patch({installed:display.matches||navigator.standalone===true}))
 window.addEventListener('online',()=>{patch({online:true});void refresh()})
 window.addEventListener('offline',()=>patch({online:false}))
 if(allowed)navigator.serviceWorker.addEventListener('controllerchange',()=>{void refresh()})
 window.addEventListener('focus',()=>{if(allowed)void refresh()})
 async function checkUpdates(){
  if(!allowed||checking)return false
  checking=true
  try{
   if(!registration)await register()
   if(!registration)throw Error('Kano could not register offline files.')
   await registration.update()
   await refresh()
   return !!registration.waiting||!!registration.installing
  }finally{checking=false}
 }
 async function repair(){
  if(!allowed)throw Error('Open the hosted version over HTTPS or localhost.')
  // An explicit repair replaces only the app shell cache, not IndexedDB. The
  // active worker repairs its own release files if a browser evicted them.
  if(!registration)await register()
  const worker=navigator.serviceWorker.controller
  if(!worker){await refresh();return state.ready}
  const result=await ask(worker,'KANO_REPAIR_CACHE',20000)
  await refresh()
  if(!result?.ready)await checkUpdates()
  return state.ready
 }
 async function install(){
  if(!installEvent)return false
  const prompt=installEvent;installEvent=null;patch({available:false})
  await prompt.prompt();const result=await prompt.userChoice
  return result?.outcome==='accepted'
 }
 async function applyUpdate(){
  if(applying||!registration?.waiting)return false
  applying=true
  try{
   const worker=registration.waiting
   return await new Promise((resolve,reject)=>{
    let timer
    const change=()=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',change);resolve(true)}
    navigator.serviceWorker.addEventListener('controllerchange',change)
    timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',change);reject(Error('Update activation is taking longer than expected. Your data is still stored locally.'))},12000)
    worker.postMessage({type:'KANO_ACTIVATE_UPDATE'})
   })
  }finally{applying=false}
 }
 void register()
 return {getState:()=>({...state}),refresh,checkUpdates,repair,install,applyUpdate}
})();

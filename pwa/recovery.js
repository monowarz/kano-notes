'use strict';
const scope=new URL('./',location.href),button=document.querySelector('#repair'),status=document.querySelector('#status');
button.addEventListener('click',async()=>{
 button.disabled=true;status.textContent='Checking connection…';
 try{
  if(!navigator.onLine)throw Error('Connect to the internet first.')
  const fresh=await fetch(new URL('sw.js',scope),{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if(!fresh.ok||!(await fresh.text()).includes('Kano shell cache'))throw Error('The hosted app is unavailable. Please try again later.')
  const registrations=await navigator.serviceWorker.getRegistrations()
  for(const r of registrations)if(r.scope===scope.href&&new URL(r.active?.scriptURL||r.waiting?.scriptURL||r.installing?.scriptURL||scope.href).pathname===new URL('sw.js',scope).pathname)await r.unregister()
  const prefix='kano-shell:'+scope.pathname+':'
  for(const key of await caches.keys())if(key.startsWith(prefix))await caches.delete(key)
  status.textContent='Application files repaired. Your workspace data was left untouched. Close other Kano windows, then return to Kano.'
 }catch(e){status.textContent=e.message||'Repair could not complete. Please try again online.'}
 finally{button.disabled=false}
})

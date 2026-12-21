// Per-workspace, viewport-driven thumbnails. Never cache remote responses in the SW.
export function createThumbnailCache(getRepository){
 let observer=null,epoch=0,pending=[],running=0;
 const cache=new Map(),urls=new Set();
 let bytes=0,repository=null;
 function dispose(){epoch++;observer?.disconnect();observer=null;pending=[];for(const url of urls)URL.revokeObjectURL(url);urls.clear()}
 function clear(){dispose();cache.clear();bytes=0;repository=null}
 function remember(id,blob){
  if(blob.size>20*1024*1024)return;
  if(cache.has(id))bytes-=cache.get(id).size;
  cache.delete(id);cache.set(id,blob);bytes+=blob.size;
  while(cache.size>32||bytes>20*1024*1024){const key=cache.keys().next().value;bytes-=cache.get(key).size;cache.delete(key)}
 }
 function pump(){
  while(running<3&&pending.length){const {slot,token,repo}=pending.shift();if(token!==epoch||!slot.isConnected)continue;
   running++;
   void (async()=>{
    try{
     let src=slot.dataset.sourcePreviewUrl;
     if(!src){const id=slot.dataset.sourceAsset;let blob=cache.get(id);
      if(blob){cache.delete(id);cache.set(id,blob)}
      else{const a=await repo.getAsset(id);blob=a?.poster||a?.blob;if(!blob||repo!==getRepository()||token!==epoch)return;remember(id,blob)}
      if(token!==epoch||!slot.isConnected)return;
      src=URL.createObjectURL(blob);urls.add(src);
     }
     if(token!==epoch||!slot.isConnected)return;
     const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=src;
     slot.replaceChildren(img);
    }catch{/* The existing meaningful source icon remains. */}
    finally{running--;pump()}
   })()
  }
 }
 function observe(list){
  dispose();const repo=getRepository();if(repository!==repo){cache.clear();bytes=0;repository=repo}
  const token=epoch,slots=list.querySelectorAll('[data-source-asset],[data-source-preview-url]');
  const enqueue=slot=>{pending.push({slot,token,repo});pump()};
  if(typeof IntersectionObserver==='function'){
   observer=new IntersectionObserver(entries=>{if(token!==epoch)return;for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);enqueue(entry.target)}},{root:list,rootMargin:'160px 0px'});
   slots.forEach(slot=>observer.observe(slot))
  }else slots.forEach(enqueue)
 }
 return {observe,clear}
}

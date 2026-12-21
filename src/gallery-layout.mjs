// Ordered shortest-column packing. DOM/tab order remains the sorted item order.
// Single scroll container, bounded by the gallery's existing 80-item batches.
export function createGalleryLayout(list) {
 let frame=0, observer=null, cards=[], active=false, last='';
 const reset=()=>{if(frame)cancelAnimationFrame(frame);frame=0;observer?.disconnect();observer=null;cards=[];last='';list.style.removeProperty('--masonry-cols');list.classList.remove('gallery-masonry')};
 function layout(){
  frame=0;if(!active||!list.isConnected||!list.clientWidth)return;
  const css=getComputedStyle(list),w=list.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),gap=innerWidth<=760?10:15;
  // Desktop widths adapt to the resizable panel. Phones use readable columns.
  const min=innerWidth<=760?168:232,cols=Math.max(1,Math.min(6,Math.floor((w+gap)/(min+gap))));
  if(list.style.getPropertyValue('--masonry-cols')!==String(cols)){list.style.setProperty('--masonry-cols',String(cols));last=''}
  const heights=cards.map(c=>Math.ceil(c.getBoundingClientRect().height));
  const signature=[Math.round(w),cols,...heights].join(',');
  if(signature===last||heights.some(h=>!h))return;
  last=signature;const ends=Array(cols).fill(1);
  cards.forEach((card,i)=>{
   let col=0;for(let j=1;j<cols;j++)if(ends[j]<ends[col])col=j;
   const h=heights[i];card.style.gridColumn=String(col+1);card.style.gridRow=ends[col]+' / span '+h;ends[col]+=h+gap
  });
  const more=list.querySelector('.show-more-notes');if(more){more.style.gridColumn='1 / -1';more.style.gridRow=Math.max(...ends)+' / span '+Math.max(48,Math.ceil(more.getBoundingClientRect().height))}
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(layout)}
 function observe(enabled){
  reset();active=enabled;cards=[...list.querySelectorAll(':scope > .museum-item')];
  if(!enabled||!cards.length){cards.forEach(c=>{c.style.gridColumn='';c.style.gridRow=''});return}
  list.classList.add('gallery-masonry');list.style.setProperty('--masonry-cols','1');
  // Width of cards must be computed at their final width before measuring height.
  if(typeof ResizeObserver==='function'){observer=new ResizeObserver(schedule);observer.observe(list);cards.forEach(c=>observer.observe(c))}
  layout();schedule()
 }
 window.addEventListener('resize',schedule,{passive:true});
 return {observe,clear:()=>{active=false;reset()}}
}

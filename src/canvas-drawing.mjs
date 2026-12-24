// Pure world-space drawing geometry. Persist the existing placement + decor schema.
export const MIN_DRAW=16;
const sign=n=>n<0?-1:1;
export const isDrawingTool=k=>['text','line','arrow','rect','ellipse'].includes(k);
export function drawingGeometry(tool,a,b,{shift=false,click=false}={}){
 let dx=b.x-a.x,dy=b.y-a.y;
 if(click){[dx,dy]=({text:[260,80],line:[180,0],arrow:[180,0],rect:[180,120],ellipse:[140,100]})[tool]||[180,120]}
 if(tool==='line'||tool==='arrow'){
  if(shift){const length=Math.hypot(dx,dy),angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4;dx=length*Math.cos(angle);dy=length*Math.sin(angle)}
  if(Math.abs(dx)<8)dx=0;if(Math.abs(dy)<8)dy=0;
  if(Math.abs(dx)+Math.abs(dy)<MIN_DRAW){if(Math.abs(dy)>Math.abs(dx)){dy=sign(dy)*MIN_DRAW;dx=0}else{dx=sign(dx)*MIN_DRAW;dy=0}}
  dx=sign(dx)*Math.min(Math.abs(dx),1592);dy=sign(dy)*Math.min(Math.abs(dy),1392);
  const end={x:a.x+dx,y:a.y+dy},vertical=dx===0,horizontal=dy===0;
  const direction=vertical?'vertical':horizontal?'horizontal':dx*dy>0?'diagonal':'ascending';
  const reversed=vertical?dy<0:dx<0;
  // Thin axes get a minimum hit area, centered on the actual stroke.
  const w=Math.max(MIN_DRAW,Math.abs(dx)+8),h=Math.max(MIN_DRAW,Math.abs(dy)+8);
  return {x:(a.x+end.x-w)/2,y:(a.y+end.y-h)/2,w,h,direction,reversed,arrow:tool==='arrow'?(reversed?'start':'end'):'none'};
 }
 if(shift&&tool!=='text'){const size=Math.max(Math.abs(dx),Math.abs(dy));dx=sign(dx)*size;dy=sign(dy)*size}
 dx=sign(dx)*Math.max(MIN_DRAW,Math.min(Math.abs(dx),1600));dy=sign(dy)*Math.max(MIN_DRAW,Math.min(Math.abs(dy),1400));
 const w=tool==='text'?Math.max(64,Math.abs(dx)):Math.abs(dx),h=tool==='text'?Math.max(44,Math.abs(dy)):Math.abs(dy);
 return {x:dx<0?a.x-w:a.x,y:dy<0?a.y-h:a.y,w,h};
}
export function linePoints(p,d){
 const pad=4,x0=pad,y0=pad,x1=Math.max(pad,p.w-pad),y1=Math.max(pad,p.h-pad),cx=p.w/2,cy=p.h/2;
 switch(d.direction){case'vertical':return [cx,y0,cx,y1];case'diagonal':return [x0,y0,x1,y1];case'ascending':return [x0,y1,x1,y0];default:return [x0,cy,x1,cy]}
}
export function oppositeArrow(arrow){return arrow==='start'?'end':arrow==='end'?'start':arrow}
export function resizeCorner(p,corner,dx,dy,minW=16,minH=16,shift=false){
 const left=corner.includes('w'),top=corner.includes('n'),sx=left?-1:1,sy=top?-1:1;
 let w=Math.max(minW,Math.min(1600,p.w+sx*dx)),h=Math.max(minH,Math.min(1400,p.h+sy*dy));
 if(shift){const scale=Math.max(Math.max(minW/p.w,minH/p.h),Math.min(Math.min(1600/p.w,1400/p.h),Math.max(w/p.w,h/p.h)));w=p.w*scale;h=p.h*scale}
 return {x:left?p.x+p.w-w:p.x,y:top?p.y+p.h-h:p.y,w,h}
}

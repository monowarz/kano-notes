const {test}=require('node:test'),assert=require('node:assert/strict');
const {canvasPlacement,validCanvas}=require('./generated/kanvas.js');
const {validCanvasDecor,validCollection}=require('./generated/collections.js');
const drawing=()=>import('../src/canvas-drawing.mjs');
test('small native placements and arrowheads survive validation and saved sessions',()=>{
 const p=canvasPlacement(-5,4,42,16,['b']);assert.equal(p.w,42);assert.equal(p.h,16);assert(validCanvas(p,'a'));assert(!validCanvas({...p,h:15},'a'));
 const decor={version:1,kind:'line',fontSize:24,align:'left',bold:false,italic:false,color:null,fill:null,stroke:2,dash:false,arrow:'start',direction:'horizontal'};
 assert(validCanvasDecor(decor));assert(validCollection({museumCollection:'kanvas',museumSession:{version:1,emoji:'🧩',items:[{id:'a',placement:p}]}}));
})
test('drag from any corner preserves actual bounds; Shift constrains shapes',async()=>{
 const {drawingGeometry}=await drawing();
 assert.deepEqual(drawingGeometry('rect',{x:100,y:100},{x:40,y:60}),{x:40,y:60,w:60,h:40});
 assert.deepEqual(drawingGeometry('ellipse',{x:100,y:100},{x:160,y:120},{shift:true}),{x:100,y:100,w:60,h:60});
 const text=drawingGeometry('text',{x:0,y:0},{x:0,y:0},{click:true});assert.equal(text.w,260);assert.equal(text.h,80);
});
test('line endpoints and arrow direction map to real world geometry in all directions',async()=>{
 const {drawingGeometry,linePoints,oppositeArrow}=await drawing();
 for(const [b,dir,arrow] of [[{x:80,y:0},'horizontal','end'],[{x:-80,y:0},'horizontal','start'],[{x:0,y:-80},'vertical','start'],[{x:80,y:-40},'ascending','end'],[{x:-80,y:-40},'diagonal','start']]){
  const g=drawingGeometry('arrow',{x:0,y:0},b);assert.equal(g.direction,dir);assert.equal(g.arrow,arrow);
  const [x1,y1,x2,y2]=linePoints(g,g),q=[{x:g.x+x1,y:g.y+y1},{x:g.x+x2,y:g.y+y2}];
  const end=q[arrow==='start'?0:1];assert(Math.hypot(end.x-b.x,end.y-b.y)<1e-6,JSON.stringify({b,g,end}));
 }
 assert.equal(oppositeArrow('start'),'end');assert.equal(oppositeArrow('both'),'both');
})
test('corner resize anchors the opposite corner and respects all bounds',async()=>{
 const {resizeCorner}=await drawing(),p={x:100,y:120,w:100,h:80};
 assert.deepEqual(resizeCorner(p,'nw',40,30),{x:140,y:150,w:60,h:50});
 const g=resizeCorner(p,'se',100,80,16,16,true);assert.equal(g.w/g.h,p.w/p.h);assert.equal(resizeCorner(p,'nw',999,999).w,16);
})

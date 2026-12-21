// A Kanvas placement is a reference to its owning item, not a duplicate note.
export type CanvasPlacement={version:1;x:number;y:number;w:number;h:number;links:string[]}
export const CANVAS_LIMIT=1_000_000, CANVAS_LINK_LIMIT=1000
const bounded=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max
export function validCanvas(v:unknown,id:unknown):v is CanvasPlacement|null|undefined{
 if(v===undefined||v===null)return true
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const p=v as CanvasPlacement
 return Object.keys(p).length===6&&p.version===1&&bounded(p.x,-CANVAS_LIMIT,CANVAS_LIMIT)&&bounded(p.y,-CANVAS_LIMIT,CANVAS_LIMIT)&&bounded(p.w,180,1600)&&bounded(p.h,120,1400)&&Array.isArray(p.links)&&p.links.length<=CANVAS_LINK_LIMIT&&new Set(p.links).size===p.links.length&&p.links.every(k=>typeof k==='string'&&k!==id&&/^[a-zA-Z0-9_-]{1,128}$/.test(k))
}
export function canvasPlacement(x:number,y:number,w=300,h=220,links:string[]=[]):CanvasPlacement{
 const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(Number.isFinite(v)?v:0)))
 return {version:1,x:clamp(x,-CANVAS_LIMIT,CANVAS_LIMIT),y:clamp(y,-CANVAS_LIMIT,CANVAS_LIMIT),w:clamp(w,180,1600),h:clamp(h,120,1400),links:[...links]}
}
// Unmodified or older clients retain unknown metadata; explicit null removes it.
// Independently changed geometry and edges merge. Concurrent geometry uses server order.
export function mergeCanvas(base:CanvasPlacement|null|undefined,left:CanvasPlacement|null|undefined,right:CanvasPlacement|null|undefined):CanvasPlacement|null|undefined{
 const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
 if(left===undefined)return right
 if(right===undefined)return left
 if(eq(left,base)||eq(left,right))return right
 if(eq(right,base))return left
 if(left===null||right===null)return null
 const g=(p:CanvasPlacement)=>[p.x,p.y,p.w,p.h]
 const geometry=base&&eq(g(right),g(base))?left:right
 const old=new Set(base?.links??[]),l=new Set(left.links),r=new Set(right.links)
 const links=[...new Set([...right.links,...left.links])].filter(id=>!old.has(id)||l.has(id)&&r.has(id)).slice(0,CANVAS_LINK_LIMIT)
 return {...geometry,links}
}

// Do not destroy archived placements. Remove only connections to explicit tombstones.
export function repairCanvas(notes:{id:string;deleted?:unknown;museumCanvas?:CanvasPlacement|null}[]){
 const dead=new Set(notes.filter(n=>n.deleted===true).map(n=>n.id))
 for(const n of notes){if(n.deleted){delete n.museumCanvas;continue}if(n.museumCanvas&&validCanvas(n.museumCanvas,n.id)){const links=n.museumCanvas.links.filter(id=>!dead.has(id));if(links.length!==n.museumCanvas.links.length)n.museumCanvas={...n.museumCanvas,links}}}
}

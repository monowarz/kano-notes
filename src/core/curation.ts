// Optional, additive museum metadata. Omitted fields remain compatible with older clients.
export const RELATION_KINDS=['related','inspired','expands','contrasts','reference'] as const
export type RelationKind=typeof RELATION_KINDS[number]
export type MuseumConnection={targetId:string;kind:RelationKind;context?:string}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)
export function validMemberships(value:unknown){
 return value===undefined||Array.isArray(value)&&value.length<=32&&value.every(x=>id(x)&&x!=='inbox')&&new Set(value).size===value.length
}
export function validParent(value:unknown,self:unknown){
 return value===undefined||value===null||id(value)&&value!=='inbox'&&value!==self
}
export function validConnections(value:unknown,self:unknown):value is MuseumConnection[]|undefined{
 return value===undefined||Array.isArray(value)&&value.length<=100&&value.every(c=>c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).every(k=>['targetId','kind','context'].includes(k))&&id(c.targetId)&&c.targetId!==self&&RELATION_KINDS.includes(c.kind)&&(c.context===undefined||typeof c.context==='string'&&c.context.length<=300))&&new Set(value.map(c=>c.targetId)).size===value.length
}
// Three-way set merge: preserve unrelated independent additions/removals.
export function mergeMemberships(base:string[],left:string[],right:string[]){
 const b=new Set(base),l=new Set(left),r=new Set(right)
 return [...new Set([...right,...left])].filter(x=>!b.has(x)||l.has(x)&&r.has(x))
}
export function mergeConnections(base:MuseumConnection[],left:MuseumConnection[],right:MuseumConnection[]){
 const b=new Map(base.map(c=>[c.targetId,c])),l=new Map(left.map(c=>[c.targetId,c])),r=new Map(right.map(c=>[c.targetId,c]))
 const equals=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
 const result:MuseumConnection[]=[]
 for(const key of new Set([...r.keys(),...l.keys()])){
  const old=b.get(key),a=l.get(key),z=r.get(key)
  // An observed removal wins over an edit; remote wins simultaneous edits of same relationship.
  const chosen=old&&(!a||!z)?undefined:equals(a,old)?z:equals(z,old)?a:z||a
  if(chosen)result.push(chosen)
 }
 return result
}
type Space={id:string;deleted?:boolean;museumParent?:string|null}
type Member={space?:unknown;deleted?:unknown;museumSpaceIds?:string[]}
// Repair missing parents and deterministic cycle cuts after concurrent moves.
// Do not delete actual notes, or collapse references to unavailable connected items.
export function repairCuration(spaces:Space[],notes:Member[]){
 const alive=new Map(spaces.filter(x=>!x.deleted).map(x=>[x.id,x]))
 for(const s of alive.values())if(s.museumParent&&!alive.has(s.museumParent))s.museumParent=null
 const done=new Set<string>()
 for(const s of alive.values()){
  const seen=new Map<string,number>(),path:string[]=[];let cur:Space|undefined=s
  while(cur&&!done.has(cur.id)){
   if(seen.has(cur.id)){const cut=path.slice(seen.get(cur.id)).sort().at(-1)!;alive.get(cut)!.museumParent=null;break}
   seen.set(cur.id,path.length);path.push(cur.id);cur=cur.museumParent?alive.get(cur.museumParent):undefined
  }
  for(const key of path)done.add(key)
 }
 for(const n of notes)if(!n.deleted){
  if(n.museumSpaceIds!==undefined)n.museumSpaceIds=n.museumSpaceIds.filter(x=>alive.has(x)&&x!==n.space)
  if(n.space!=='inbox'&&!alive.has(String(n.space))){n.space=n.museumSpaceIds?.[0]||'inbox';if(n.museumSpaceIds)n.museumSpaceIds=n.museumSpaceIds.filter(x=>x!==n.space)}
 }
}

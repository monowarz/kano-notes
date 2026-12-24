import {validCanvas,mergeCanvas,repairCanvas} from "./kanvas"
import {validCollection,validSpaceEmoji} from './collections'
import type {Asset,NoteRecord,Snapshot,Workspace} from './repository'
import type {CloudAsset,SpaceRecord,TagRecord,SyncEntry,SyncTransport} from './sync-types'
import {MAX_MEDIA_BYTES} from './repository'
import {validateDocument,emptyDocument} from './editor'
import {images,markdown,plainText} from './projection'
import {mediaCheck} from './backup'
import {MEDIA_LIMITS} from './media'
import {validateMuseumSource,validateMuseumPreview} from './museum-source'
import {validMemberships,validParent,validConnections,mergeMemberships,mergeConnections,repairCuration} from './curation'
import {validateMuseumTable,mergeMuseumTables} from './museum-table'
const enc=new TextEncoder(),MIB=1048576
export const MAX_CLOUD_TEXT=16*MIB,MAX_RECORD_BYTES=4*MIB,MAX_BATCH_BYTES=8*MIB
const need=(ok:unknown,message:string)=>{if(!ok)throw Error(message)}
const isObj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const str=(x:unknown,max=1024):x is string=>typeof x==='string'&&x.length<=max
const id=(x:unknown)=>str(x,128)&&/^[a-zA-Z0-9_-]+$/.test(x)
const hex=(x:unknown)=>str(x,7)&&/^#[a-f0-9]{6}$/i.test(x)
const sha=(x:unknown)=>str(x,64)&&/^[a-f0-9]{64}$/.test(x)
const integer=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max
const date=(x:unknown)=>str(x,60)&&Number.isFinite(Date.parse(x))
const tagKey=(x:string)=>x.trim().replace(/^#+/,'').trim().toLocaleLowerCase('en')
export function canonical(value:unknown):string{
 const visit=(v:unknown,depth=0):unknown=>{
  if(depth>90)throw Error('Cloud record nesting is too deep')
  if(Array.isArray(v))return v.map(x=>visit(x,depth+1))
  if(isObj(v)){const out:Record<string,unknown>=Object.create(null);for(const key of Object.keys(v).sort()){if(['__proto__','constructor','prototype'].includes(key))throw Error('Unsafe cloud record');if(v[key]!==undefined)out[key]=visit(v[key],depth+1)}return out}
  return v
 };return JSON.stringify(visit(value))
}
export const equal=(a:unknown,b:unknown)=>canonical(a)===canonical(b)
export const digest=async(blob:Blob|Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',blob instanceof Blob?await blob.arrayBuffer():blob)),x=>x.toString(16).padStart(2,'0')).join('')
const keyOf=(kind:SyncEntry['kind'],key:string)=>kind+':'+key
const noteFields=['id','title','body','document','plain','created','updated','space','tags','favorite','archived','trashed','daily','deleted','itemType','museumSource','museumPreview','museumSpaceIds','museumConnections','museumTable','museumCollection','museumCanvas','museumColor','museumCanvasText','museumCanvasDecor','museumSession'] as const
function cleanNote(raw:NoteRecord):NoteRecord{
 const n={} as NoteRecord;for(const field of noteFields)if(raw[field]!==undefined)(n as Record<string,unknown>)[field]=raw[field]
 if(n.deleted===true)return {id:n.id,created:n.created,updated:n.updated,title:"",body:"",plain:"",document:emptyDocument(),space:"inbox",tags:[],favorite:false,archived:false,trashed:true,daily:null,deleted:true}
 if(n.museumPreview&&!validateMuseumPreview(n.museumPreview,n.museumSource))delete n.museumPreview
 if(n.document){n.body=markdown(n.document);n.plain=plainText(n.document)}
 return n
}
export function validateEntry(entry:SyncEntry):SyncEntry{
 need(isObj(entry)&&str(entry.key,200)&&isObj(entry.payload),'Invalid cloud record')
 const p=entry.payload as Record<string,unknown>
 need(enc.encode(canonical(entry)).length<=MAX_RECORD_BYTES,'A cloud record exceeds 4 MiB')
 if(entry.kind==='note'){
  need(id(p.id)&&entry.key===keyOf('note',String(p.id))&&str(p.title,1_000_000)&&str(p.body,MAX_RECORD_BYTES)&&date(p.created)&&date(p.updated)&&id(p.space)&&Array.isArray(p.tags)&&p.tags.length<=10000&&p.tags.every(t=>str(t,40)&&tagKey(t).length>0)&&['favorite','archived','trashed'].every(k=>typeof p[k]==='boolean')&&(p.daily===null||str(p.daily,10)&&/^\d{4}-\d{2}-\d{2}$/.test(p.daily))&&isObj(p.document),'Invalid cloud note')
  need(p.itemType===undefined||p.itemType==='document'||p.itemType==='card'&&p.daily===null,'Invalid library item type')
  need(p.museumSource===undefined||p.deleted===true||p.daily===null&&p.itemType!=='card'&&validateMuseumSource(p.museumSource),'Invalid museum source')
  need(p.museumPreview===undefined||p.deleted===true||validateMuseumPreview(p.museumPreview,p.museumSource),'Invalid source preview')
  need(p.deleted===true||validMemberships(p.museumSpaceIds)&&validConnections(p.museumConnections,p.id),'Invalid museum curation')
  need(p.museumTable===undefined||p.deleted===true||p.daily===null&&p.itemType!=='card'&&p.museumSource===undefined&&validateMuseumTable(p.museumTable),'Invalid museum table')
  need(p.deleted===true||validCanvas(p.museumCanvas,p.id),'Invalid Kanvas placement')
  need(p.deleted===true||validCollection(p),'Invalid canonical collection')
  validateDocument((entry.payload as NoteRecord).document!)
  const cleaned=cleanNote(entry.payload as NoteRecord)
  return {kind:'note',key:entry.key,payload:cleaned}
 }
 if(entry.kind==='space'){
  need(id(p.id)&&p.id!=='inbox'&&entry.key===keyOf('space',String(p.id))&&str(p.name,100)&&hex(p.color)&&validParent(p.museumParent,p.id)&&validSpaceEmoji(p.museumEmoji),'Invalid cloud space')
  return {kind:'space',key:entry.key,payload:{id:p.id as string,name:p.deleted===true?"Deleted space":p.name as string,color:p.deleted===true?"#808080":p.color as string,...(p.deleted===true?{deleted:true as const}:{...(p.museumParent!==undefined?{museumParent:p.museumParent as string|null}:{}),...(p.museumEmoji!==undefined?{museumEmoji:p.museumEmoji as string}:{})})}}
 }
 if(entry.kind==='tag'){
  need(str(p.key,100)&&str(p.name,40)&&tagKey(p.name)===p.key&&p.key.length>0&&entry.key===keyOf('tag',p.key)&&hex(p.color),'Invalid cloud tag')
  return {kind:'tag',key:entry.key,payload:{key:p.key as string,name:p.name as string,color:p.color as string}}
 }
 if(entry.kind==='asset'){
  need(id(p.id)&&entry.key===keyOf('asset',String(p.id))&&sha(p.hash)&&str(p.name,150)&&['image/png','image/jpeg','image/webp','image/gif'].includes(String(p.mime))&&integer(p.width,1,p.mime==='image/gif'?4096:10000)&&integer(p.height,1,p.mime==='image/gif'?4096:10000)&&Number(p.width)*Number(p.height)<=MEDIA_LIMITS.maxPixels&&integer(p.size,1,p.mime==='image/gif'?MEDIA_LIMITS.gif:MEDIA_LIMITS.imageStored)&&integer(p.createdAt,0,8640000000000000),'Invalid cloud image metadata')
  need(p.mime==='image/gif'?sha(p.posterHash)&&integer(p.posterSize,1,MEDIA_LIMITS.imageStored)&&['image/png','image/jpeg','image/webp'].includes(String(p.posterMime)):p.posterHash===undefined&&p.posterSize===undefined&&p.posterMime===undefined,'Invalid cloud image poster')
  const {id:assetId,hash,name,mime,width,height,size,createdAt,posterHash,posterSize,posterMime}=entry.payload as CloudAsset
  return {kind:'asset',key:entry.key,payload:{id:assetId,hash,name,mime,width,height,size,createdAt,...(posterHash?{posterHash,posterSize,posterMime}:{})}}
 }
 throw Error('Unknown cloud record kind')
}
export function mapEntries(entries:SyncEntry[]){need(Array.isArray(entries)&&entries.length<=30000,'Cloud record limit reached');const map=new Map<string,SyncEntry>();for(const raw of entries){const e=validateEntry(raw);need(!map.has(e.key),'Duplicate cloud record');map.set(e.key,e)}return map}
export function combine(base:SyncEntry[],changes:SyncEntry[]){const map=mapEntries(base);for(const [k,e] of mapEntries(changes))map.set(k,e);const result=[...map.values()];validateLibrary(result);return result}
export function validateLibrary(entries:SyncEntry[]){
 const map=mapEntries(entries);let size=0,media=0;const hashes=new Map<string,number>()
 for(const entry of map.values()){
  size+=enc.encode(canonical(entry)).length
  if(entry.kind==='asset'){const a=entry.payload;hashes.set(a.hash,Math.max(hashes.get(a.hash)??0,a.size));if(a.posterHash)hashes.set(a.posterHash,Math.max(hashes.get(a.posterHash)??0,a.posterSize??0))}
  if(entry.kind==='note'){
   const n=entry.payload
   const walk=(node:NonNullable<NoteRecord['document']>)=>{if(node.type==='kanoImage'){const a=map.get(keyOf('asset',String(node.attrs?.assetId)));need(a?.kind==='asset'&&a.payload.mime===node.attrs?.mime&&a.payload.width===node.attrs?.width&&a.payload.height===node.attrs?.height,'Cloud note has a missing or invalid image reference')}node.content?.forEach(walk)}
   walk(n.document!)
   need(n.space==='inbox'||map.get(keyOf('space',String(n.space)))?.kind==='space','Cloud note has a missing space')
   for(const t of n.tags)need(map.get(keyOf('tag',tagKey(t)))?.kind==='tag','Cloud note has a missing tag')
  }
 }
 for(const bytes of hashes.values())media+=bytes
 need(size<=MAX_CLOUD_TEXT,'Cloud text limit reached (16 MiB per account)')
 need(media<=MAX_MEDIA_BYTES,'Cloud image limit reached (100 MiB per account)')
 return {media,size,count:map.size}
}
export class DescriptorCache{
 private map=new Map<string,CloudAsset>()
 clear(){this.map.clear()}
 async get(a:Asset):Promise<CloudAsset>{
  const identity=[a.id,a.hash,a.size,a.poster?.size,a.createdAt].join(':')
  const found=this.map.get(identity);if(found)return found
  const {id, name,mime,width,height,size,createdAt,blob,poster}=a
  const hash=await digest(blob)
  const desc:CloudAsset={id,hash,name,mime,width,height,size,createdAt,...(poster?{posterHash:await digest(poster),posterSize:poster.size,posterMime:poster.type}:{})}
  validateEntry({kind:'asset',key:keyOf('asset',id),payload:desc})
  this.map.set(identity,desc);return desc
 }
}
export async function localEntries(snapshot:Snapshot,cache=new DescriptorCache()):Promise<SyncEntry[]>{
 const records:SyncEntry[]=[],assetMap=new Map(snapshot.assets.map(a=>[a.id,a])),needed=new Set<string>()
 for(const s of snapshot.workspace.spaces as SpaceRecord[])records.push({kind:'space',key:keyOf('space',s.id),payload:s})
 for(const t of snapshot.workspace.tagLibrary as TagRecord[])records.push({kind:'tag',key:keyOf('tag',t.key),payload:t})
 for(const n of snapshot.workspace.notes){const note=cleanNote(n);records.push({kind:'note',key:keyOf('note',note.id),payload:note});for(const id of images(note.document!))needed.add(id)}
 for(const id of needed){const a=assetMap.get(id);if(!a)throw Error('A local note references a missing image. Export a backup or repair the note before syncing.');records.push({kind:'asset',key:keyOf('asset',id),payload:await cache.get(a)})}
 const result=[...mapEntries(records).values()];validateLibrary(result);return result
}
type MergeResult={entries:SyncEntry[];conflicts:number;metadataConflicts:number}
const groups=[['title','body','document','plain'],['space'],['tags'],['favorite'],['archived','trashed'],['daily'],['itemType'],['museumSource'],['museumPreview'],['museumSpaceIds'],['museumConnections'],['museumTable'],['museumCollection'],['museumColor'],['museumCanvasText'],['museumCanvasDecor'],['museumSession']] as const
const groupValue=(n:NoteRecord|undefined,group:readonly string[])=>n?group.map(k=>n[k]):undefined
function mergeTags(b:string[],l:string[],r:string[]){
 const old=new Set(b.map(tagKey)),left=new Map(l.map(x=>[tagKey(x),x])),right=new Map(r.map(x=>[tagKey(x),x]))
 const result=new Map<string,string>()
 for(const [key,name] of [...right,...left])if(!old.has(key)||left.has(key)&&right.has(key))result.set(key,name)
 return [...result.values()]
}
export async function mergeEntries(base:SyncEntry[],local:SyncEntry[],remote:SyncEntry[]):Promise<MergeResult>{
 const b=mapEntries(base),l=mapEntries(local),r=mapEntries(remote),out=new Map(r),conflictCopies:SyncEntry[]=[]
 let conflicts=0,metadataConflicts=0
 for(const [key,left] of l){
  const before=b.get(key),right=r.get(key)
  if(left.kind==="note"&&!left.payload.deleted&&left.payload.museumCanvas===undefined&&right?.kind==="note"&&right.payload.museumCanvas!==undefined)left.payload.museumCanvas=right.payload.museumCanvas
  if(left.kind==='note'&&!left.payload.deleted&&right?.kind==='note')for(const field of ['museumColor','museumCanvasText','museumCanvasDecor','museumSession'] as const)if(left.payload[field]===undefined&&right.payload[field]!==undefined)Object.assign(left.payload,{[field]:right.payload[field]})
  // A permanent deletion dominates stale or concurrent edits on all devices.
  if(right&&(right.kind==="note"||right.kind==="space")&&right.payload.deleted===true)continue
  if((left.kind==="note"||left.kind==="space")&&left.payload.deleted===true){out.set(key,left);continue}
  if(!right||equal(right,before)){out.set(key,left);continue}
  if(equal(left,before)||equal(left,right))continue
  if(left.kind==='asset'&&right.kind==='asset'){if(left.payload.hash===right.payload.hash&&left.payload.posterHash===right.payload.posterHash&&left.payload.mime===right.payload.mime&&left.payload.width===right.payload.width&&left.payload.height===right.payload.height)continue;throw Error('An image ID has different bytes on two devices. No changes were overwritten.')}
  if(left.kind==='space'&&right.kind==='space'&&before?.kind==='space'){const p={...right.payload};for(const field of ['name','color','museumParent','museumEmoji'] as const)if(equal(right.payload[field],before.payload[field])&&!equal(left.payload[field],before.payload[field]))Object.assign(p,{[field]:left.payload[field]});else if(!equal(left.payload[field],before.payload[field])&&!equal(left.payload[field],right.payload[field]))metadataConflicts++;out.set(key,{kind:'space',key,payload:p});continue}
  if(left.kind!=='note'||right.kind!=='note'){metadataConflicts++;continue}
  const previous=before?.kind==='note'?before.payload:undefined
  // For new note ID collisions preserve both. For existing notes, combine distinct fields.
  const merged={...right.payload};merged.museumCanvas=mergeCanvas(previous?.museumCanvas,left.payload.museumCanvas,right.payload.museumCanvas);let overlap=!previous
  if(previous){
   for(const group of groups){
    const old=groupValue(previous,group),lv=groupValue(left.payload,group),rv=groupValue(right.payload,group)
    if(group[0]==='museumPreview'){
     const a=left.payload.museumPreview,b=right.payload.museumPreview;
     if(!a)continue;if(!b){merged.museumPreview=a;continue}
     if(equal(lv,old)||equal(lv,rv))continue
     if(equal(rv,old)){merged.museumPreview=a;continue}
     const chosen=a.status==='disabled'?a:b.status==='disabled'?b:(a.checkedAt??0)>=(b.checkedAt??0)?a:b
     merged.museumPreview={...chosen,titlePolicy:a.titlePolicy==='manual'||b.titlePolicy==='manual'?'manual':chosen.titlePolicy};continue
    }
    if(equal(lv,old)||equal(lv,rv))continue
    if(equal(rv,old)){for(const k of group)(merged as Record<string,unknown>)[k]=left.payload[k];continue}
    if(group[0]==='tags'){merged.tags=mergeTags(previous.tags,left.payload.tags,right.payload.tags);continue}
    if(group[0]==='museumSpaceIds'){const ids=mergeMemberships(previous.museumSpaceIds??[],left.payload.museumSpaceIds??[],right.payload.museumSpaceIds??[]);if(ids.length>32)overlap=true;else merged.museumSpaceIds=ids;continue}
    if(group[0]==='museumConnections'){const links=mergeConnections(previous.museumConnections??[],left.payload.museumConnections??[],right.payload.museumConnections??[]);if(links.length>100)overlap=true;else merged.museumConnections=links;continue}
    if(group[0]==='museumTable'){const next=mergeMuseumTables(previous.museumTable,left.payload.museumTable,right.payload.museumTable);if(next)merged.museumTable=next;else overlap=true;continue}
    overlap=true
   }
  }
  if(overlap){
   // Deterministic copy avoids duplicate conflicts if a push acknowledgment is lost or a cycle retries.
   const hash=await digest(enc.encode(canonical([key,before??null,left])))
   const copyId='conflict-'+hash.slice(0,32),copyKey=keyOf('note',copyId)
   const copy={...left.payload,id:copyId,title:(left.payload.title||'Untitled note').slice(0,999970)+' (conflict copy)',daily:null,archived:false,trashed:false}
   delete copy.museumCanvas
   if(!r.has(copyKey)&&!l.has(copyKey)&&!conflictCopies.some(x=>x.key===copyKey)){conflictCopies.push({kind:'note',key:copyKey,payload:copy});conflicts++}
   // Remote content remains canonical; independent Kanvas metadata still merges.
   if(previous&&!equal(merged.museumCanvas,right.payload.museumCanvas))out.set(key,{kind:'note',key,payload:cleanNote({...right.payload,museumCanvas:merged.museumCanvas})})
   continue
  }
  merged.updated=left.payload.updated>right.payload.updated?left.payload.updated:right.payload.updated
  out.set(key,{kind:'note',key,payload:cleanNote(merged)})
 }
 for(const e of conflictCopies)out.set(e.key,e)
 // Same tag name may be capitalized differently; use the shared registry's name.
 const tags=new Map([...out.values()].filter((e):e is Extract<SyncEntry,{kind:'tag'}>=>e.kind==='tag').map(e=>[e.payload.key,e.payload.name]))
 for(const [k,e] of out)if(e.kind==='note'){const names=[...new Set(e.payload.tags.map(t=>tags.get(tagKey(t))??t))];out.set(k,{...e,payload:{...e.payload,tags:names}})}
 const entries=[...out.values()].map(e=>({...e,payload:{...e.payload}})) as SyncEntry[];repairCuration(entries.flatMap(e=>e.kind==='space'?[e.payload]:[]),entries.flatMap(e=>e.kind==='note'?[e.payload]:[]));repairCanvas(entries.flatMap(e=>e.kind==='note'?[e.payload]:[]));validateLibrary(entries);return {entries,conflicts,metadataConflicts}
}
export function changesFrom(base:SyncEntry[],desired:SyncEntry[]){const old=mapEntries(base);return desired.filter(x=>!equal(x,old.get(x.key)))}
export function workspaceFrom(entries:SyncEntry[],previous:Workspace):Workspace{
 const map=mapEntries(entries),values=[...map.values()]
 const notes=values.filter((x):x is Extract<SyncEntry,{kind:'note'}>=>x.kind==='note').map(x=>x.payload)
 const spaces=values.filter((x):x is Extract<SyncEntry,{kind:'space'}>=>x.kind==='space').map(x=>x.payload)
 repairCuration(spaces,notes);repairCanvas(notes)
 const tagLibrary=values.filter((x):x is Extract<SyncEntry,{kind:'tag'}>=>x.kind==='tag').map(x=>x.payload)
 return {...previous,notes,spaces,tagLibrary,lastId:notes.some(n=>n.id===previous.lastId&&!n.deleted)?previous.lastId:undefined}
}
export async function obtainAssets(entries:SyncEntry[],snapshot:Snapshot,transport:SyncTransport,cache:DescriptorCache,replace=false){
 const map=mapEntries(entries),used=new Set<string>()
 for(const e of entries)if(e.kind==='note')for(const id of images(e.payload.document!))used.add(id)
 const local=new Map(snapshot.assets.map(a=>[a.id,a])),additions:Asset[]=[],all:Asset[]=[]
 for(const id of used){
  const entry=map.get(keyOf('asset',id));if(entry?.kind!=='asset')throw Error('Missing cloud image metadata')
  const d=entry.payload,a=local.get(id)
  if(a){
   const existing=await cache.get(a)
   if(existing.hash!==d.hash||existing.posterHash!==d.posterHash||existing.mime!==d.mime||existing.width!==d.width||existing.height!==d.height){if(!replace)throw Error('A cloud image conflicts with a local image ID. No images were overwritten.')}
   else{all.push(a);continue}
  }
  const {posterHash,posterSize,posterMime,...meta}=d
  const blob=await transport.download(d.hash,d.mime,d.size);await mediaCheck(blob,d.mime,d.hash,d.width,d.height)
  let poster:Blob|undefined
  if(posterHash){poster=await transport.download(posterHash,posterMime!,posterSize!);await mediaCheck(poster,posterMime!,posterHash)}
  const asset={...meta,blob,poster};additions.push(asset);all.push(asset)
 }
 const total=(replace?all:[...snapshot.assets,...additions]).reduce((n,a)=>n+a.blob.size+(a.poster?.size??0),0)
 need(total<=MAX_MEDIA_BYTES,'Local image storage limit reached. Make space before downloading changes.')
 return replace?all:additions
}
export async function uploadAssets(changes:SyncEntry[],snapshot:Snapshot,transport:SyncTransport,cache:DescriptorCache){
 const local=new Map(snapshot.assets.map(a=>[a.id,a])),sent=new Set<string>()
 for(const e of changes)if(e.kind==='asset'){
  const d=e.payload,a=local.get(d.id);if(!a)throw Error('An image needed for sync is missing')
  const found=await cache.get(a);need(found.hash===d.hash&&found.posterHash===d.posterHash,'Local image changed before sync')
  if(!sent.has(d.hash)){await transport.upload(d.hash,a.blob);sent.add(d.hash)}
  if(d.posterHash&&!sent.has(d.posterHash)){await transport.upload(d.posterHash,a.poster!);sent.add(d.posterHash)}
 }
}
export function batchChanges(changes:SyncEntry[]){
 // Dependencies first; a partial acknowledged batch remains a valid cloud library.
 const ordered=[...changes].sort((a,b)=>Number(a.kind==='note')-Number(b.kind==='note'))
 const batch:SyncEntry[]=[];let bytes=0
 for(const e of ordered){const length=enc.encode(canonical(e)).length;if(batch.length>=200||bytes+length>MAX_BATCH_BYTES-65536)break;batch.push(e);bytes+=length}
 if(ordered.length&&!batch.length)throw Error('Cloud change is too large')
 return batch
}

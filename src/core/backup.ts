import {validCanvas} from "./kanvas"
import {validCollection,validSpaceEmoji} from './collections'
import {validMemberships,validParent,validConnections} from './curation'
import {type Snapshot,type Asset,MAX_MEDIA_BYTES} from './repository'
import {identify,isAnimatedOther,MEDIA_LIMITS} from './media'
import {validateDocument} from './editor'
import {validateMuseumTable} from './museum-table'
import {validateMuseumSource,validateMuseumPreview} from './museum-source'
import {type JSONContent} from '@tiptap/core'
const MAGIC='KANO3B01', HEADER=44, MANIFEST_LIMIT=32*1024*1024
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
type Descriptor=Omit<Asset,'blob'|'poster'> & {bytes:number;posterBytes:number;checksum:string;posterChecksum?:string;posterMime?:string}
type Manifest={format:'kano-backup';version:1;createdAt:number;workspace:Snapshot['workspace'];revisions:Snapshot['revisions'];assets:Descriptor[]}
const fail=(msg:string):never=>{throw Error(msg)}
const need=(ok:unknown,msg:string)=>{if(!ok)fail(msg)}
const integer=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max
const str=(n:unknown,max=1_000_000)=>typeof n==='string'&&n.length<=max
const id=(n:unknown)=>typeof n==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(n)
const hex=(n:unknown)=>typeof n==='string'&&/^#[a-f0-9]{6}$/i.test(n)
const obj=(n:unknown)=>!!n&&typeof n==='object'&&!Array.isArray(n)
const arr=(n:unknown,max:number)=>Array.isArray(n)&&n.length<=max
const digest=async(data:Blob|Uint8Array<ArrayBuffer>)=>{if(!globalThis.crypto?.subtle)fail('Backup checksums require HTTPS or localhost');return new Uint8Array(await crypto.subtle.digest('SHA-256',data instanceof Blob?await data.arrayBuffer():data))}
const digestHex=async(data:Blob)=>Array.from(await digest(data),b=>b.toString(16).padStart(2,'0')).join('')
const safeTree=(value:unknown,depth=0)=>{need(depth<=90,'Backup nesting is too deep');if(value&&typeof value==='object'){for(const k of Object.keys(value)){need(!['__proto__','constructor','prototype'].includes(k),'Unsafe backup key');safeTree((value as Record<string,unknown>)[k],depth+1)}}}
const unique=(items:{id:unknown}[])=>new Set(items.map(x=>x.id)).size===items.length
function validate(m:Manifest){
 safeTree(m)
 need(m.format==='kano-backup'&&m.version===1&&integer(m.createdAt,0,8640000000000000),'Unsupported Kano backup')
 const w=m.workspace
 need(obj(w)&&w.version===1&&arr(w.notes,50000)&&arr(w.spaces,10000)&&arr(w.tagLibrary,10000)&&obj(w.settings),'Invalid workspace')
 need(arr(m.assets,50000)&&arr(m.revisions,600000),'Invalid backup records')
 const assetMap=new Map<string,Descriptor>()
 for(const a of m.assets){
  need(obj(a)&&id(a.id)&&str(a.name,150)&&str(a.hash,128)&&integer(a.createdAt,0,8640000000000000)&&(!a.lastUsedAt||integer(a.lastUsedAt,0,8640000000000000)),'Invalid media metadata')
  need(['image/png','image/jpeg','image/webp','image/gif'].includes(a.mime)&&integer(a.width,1,a.mime==='image/gif'?4096:10000)&&integer(a.height,1,a.mime==='image/gif'?4096:10000)&&a.width*a.height<=MEDIA_LIMITS.maxPixels,'Invalid media dimensions')
  need(integer(a.bytes,1,a.mime==='image/gif'?MEDIA_LIMITS.gif:MEDIA_LIMITS.imageStored)&&a.size===a.bytes&&integer(a.posterBytes,0,MEDIA_LIMITS.imageStored),'Invalid media size')
  need(/^[a-f0-9]{64}$/.test(a.checksum)&&(!a.posterBytes||(/^[a-f0-9]{64}$/.test(a.posterChecksum??'')&&['image/png','image/jpeg','image/webp'].includes(a.posterMime??''))),'Invalid media checksum')
  need(a.mime!=='image/gif'||a.posterBytes>0,'GIF preview missing')
  need(!assetMap.has(a.id),'Duplicate media ID');assetMap.set(a.id,a)
 }
 need(m.assets.reduce((n,a)=>n+a.bytes+a.posterBytes,0)<=MAX_MEDIA_BYTES,'Backup exceeds the 100 MiB media limit')
 const spaces=w.spaces as {id:string;name:string;color:string;museumParent?:string|null;museumEmoji?:string}[]
 need(spaces.every(s=>obj(s)&&id(s.id)&&s.id!=='inbox'&&str(s.name,100)&&hex(s.color)&&validParent(s.museumParent,s.id)&&validSpaceEmoji(s.museumEmoji))&&unique(spaces),'Invalid spaces')
 const tags=w.tagLibrary as {key:string;name:string;color:string}[]
 need(tags.every(t=>obj(t)&&str(t.key,100)&&str(t.name,40)&&hex(t.color))&&new Set(tags.map(t=>t.key)).size===tags.length,'Invalid tag colors')
 const settings=w.settings
 need(['light','dark','system'].includes(String(settings.appearance))&&['sans','serif'].includes(String(settings.font))&&integer(settings.size,14,21)&&['list','grid'].includes(String(settings.layout))&&['updated','created','title'].includes(String(settings.sort))&&hex(settings.accent)&&typeof settings.sidebar==='boolean'&&typeof settings.onboarding==='boolean','Invalid appearance settings')
 const doc=(d:JSONContent|undefined)=>{
  if(!d)return
  validateDocument(d)
  const walk=(n:JSONContent)=>{if(n.type==='kanoImage'){
   const a=assetMap.get(n.attrs?.assetId);need(a&&n.attrs?.mime===a.mime&&n.attrs?.width===a.width&&n.attrs?.height===a.height&&str(n.attrs?.name,150),'Missing or invalid image reference')
  }n.content?.forEach(walk)};walk(d)
 }
 for(const n of w.notes){
  need(obj(n)&&id(n.id)&&str(n.title)&&str(n.body,MANIFEST_LIMIT)&&str(n.created,60)&&Number.isFinite(Date.parse(n.created))&&str(n.updated,60)&&Number.isFinite(Date.parse(n.updated))&&arr(n.tags,10000)&&n.tags.every(t=>str(t,40)),'Invalid note')
  need(n.space==='inbox'||spaces.some(s=>s.id===n.space),'Unknown note space')
  need(typeof n.favorite==='boolean'&&typeof n.archived==='boolean'&&typeof n.trashed==='boolean'&&(n.daily===null||typeof n.daily==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(n.daily)),'Invalid note metadata')
  need(n.itemType===undefined||n.itemType==='document'||n.itemType==='card'&&n.daily===null,'Invalid library item type')
  need(n.museumSource===undefined||!n.deleted&&n.daily===null&&n.itemType!=='card'&&validateMuseumSource(n.museumSource),'Invalid museum source')
  need(n.museumPreview===undefined||n.deleted===true||validateMuseumPreview(n.museumPreview,n.museumSource),'Invalid source preview')
  need(n.museumTable===undefined||!n.deleted&&n.daily===null&&n.itemType!=='card'&&n.museumSource===undefined&&validateMuseumTable(n.museumTable),'Invalid museum table')
  need(validMemberships(n.museumSpaceIds)&&validConnections(n.museumConnections,n.id),'Invalid museum curation')
  need(validCanvas(n.museumCanvas,n.id),'Invalid Kanvas placement')
  need(validCollection(n),'Invalid canonical collection')
  doc(n.document)
 }
 need(unique(w.notes),'Duplicate notes')
 need(w.lastId===undefined||w.lastId===null||id(w.lastId),'Invalid selected note')
 const notes=new Set(w.notes.map(n=>n.id))
 for(const r of m.revisions){need(obj(r)&&id(r.id)&&notes.has(r.noteId)&&integer(r.createdAt,0,8640000000000000)&&str(r.title)&&str(r.body,MANIFEST_LIMIT),'Invalid local revision');doc(r.document)}
 need(unique(m.revisions),'Duplicate local revision')
}
export function backupSummary(s:Snapshot){return {notes:s.workspace.notes.filter(n=>!n.deleted).length,images:s.assets.length,revisions:s.revisions.length,spaces:s.workspace.spaces.filter(s=>!(s as {deleted?:boolean}).deleted).length,bytes:s.assets.reduce((n,a)=>n+a.blob.size+(a.poster?.size??0),0)}}
export async function encodeBackup(snapshot:Snapshot,progress:(message:string)=>void=()=>{}):Promise<Blob>{
 const assets:Descriptor[]=[],parts:Blob[]=[]
 for(const a of snapshot.assets){
  const {blob,poster,...meta}=a
  progress('Checking image '+(assets.length+1)+' of '+snapshot.assets.length+'…')
  assets.push({...meta,bytes:blob.size,posterBytes:poster?.size??0,checksum:await digestHex(blob),posterChecksum:poster?await digestHex(poster):undefined,posterMime:poster?.type})
  parts.push(blob);if(poster)parts.push(poster)
 }
 const manifest:Manifest={format:'kano-backup',version:1,createdAt:Date.now(),workspace:snapshot.workspace,revisions:snapshot.revisions,assets}
 validate(manifest)
 const json=enc.encode(JSON.stringify(manifest));need(json.length<=MANIFEST_LIMIT,'Backup note data exceeds 32 MiB')
 const header=new Uint8Array(HEADER);header.set(enc.encode(MAGIC));new DataView(header.buffer).setUint32(8,json.length,true);header.set(await digest(json),12)
 return new Blob([header,json,...parts],{type:'application/vnd.kano.backup'})
}
export async function mediaCheck(blob:Blob,expected:string,checksum:string,width?:number,height?:number){
 const bytes=new Uint8Array(await blob.arrayBuffer()),kind=identify(bytes)
 need(kind===expected&&!!kind&&!isAnimatedOther(bytes,kind),'Unsupported or damaged backup image')
 need(await digestHex(blob)===checksum,'Backup image checksum does not match')
 if(typeof Image!=='undefined'){
  const url=URL.createObjectURL(blob)
  try{const image=new Image();await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('Backup image cannot be decoded'));image.src=url});need(image.naturalWidth>0&&image.naturalHeight>0&&image.naturalWidth*image.naturalHeight<=MEDIA_LIMITS.maxPixels,'Backup image dimensions unsafe');if(width!==undefined)need(image.naturalWidth===width&&image.naturalHeight===height,'Backup image dimensions do not match')}
  finally{URL.revokeObjectURL(url)}
 }
}
export async function decodeBackup(file:Blob,progress:(message:string)=>void=()=>{}):Promise<{snapshot:Snapshot;createdAt:number}>{
 need(file.size>=HEADER&&file.size<=HEADER+MANIFEST_LIMIT+MAX_MEDIA_BYTES,'Invalid backup size')
 const head=new Uint8Array(await file.slice(0,HEADER).arrayBuffer());need(dec.decode(head.slice(0,8))===MAGIC,'This is not a Kano backup')
 const size=new DataView(head.buffer).getUint32(8,true);need(size>0&&size<=MANIFEST_LIMIT&&HEADER+size<=file.size,'Invalid backup manifest size')
 const bytes=new Uint8Array(await file.slice(HEADER,HEADER+size).arrayBuffer()),check=await digest(bytes)
 need(check.every((x,i)=>x===head[12+i]),'Backup manifest checksum does not match')
 const m=JSON.parse(dec.decode(bytes)) as Manifest;validate(m)
 need(HEADER+size+m.assets.reduce((n,a)=>n+a.bytes+a.posterBytes,0)===file.size,'Backup is truncated or contains extra data')
 let offset=HEADER+size;const assets:Asset[]=[]
 for(const a of m.assets){
  progress('Verifying image '+(assets.length+1)+' of '+m.assets.length+'…')
  const {bytes,posterBytes,checksum,posterChecksum,posterMime,...meta}=a
  const blob=file.slice(offset,offset+bytes,a.mime);offset+=bytes
  await mediaCheck(blob,a.mime,checksum,a.width,a.height)
  let poster:Blob|undefined
  if(posterBytes){poster=file.slice(offset,offset+posterBytes,posterMime);offset+=posterBytes;await mediaCheck(poster,posterMime!,posterChecksum!)}
  assets.push({...meta,hash:checksum,blob,poster})
 }
 return {snapshot:{workspace:m.workspace,assets,revisions:m.revisions},createdAt:m.createdAt}
}

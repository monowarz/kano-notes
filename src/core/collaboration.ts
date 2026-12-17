import type {JSONContent} from '@tiptap/core'
import {checkShareDocument} from './share'
import {validateDocument} from './editor'
import {equal} from './sync-records'
import type {CloudClient} from './cloud'
export type Writing={title:string,document:JSONContent}
export type Role='owner'|'read'|'edit'
export type LiveNote=Writing&{version:number,permission:Role}
export type Target={ownerId:string,noteId:string}
export type Draft={base:LiveNote,local:Writing}
export const sameWriting=(a:Writing,b:Writing)=>a.title===b.title&&equal(a.document,b.document)
export function decodeLive(v:any):LiveNote|null{
 if(v?.available===false)return null
 if(v?.available!==true||!Number.isSafeInteger(v.version)||v.version<1||!['owner','read','edit'].includes(v.permission))throw Error('Invalid collaboration response.')
 checkShareDocument(v.title,v.document)
 return {title:v.title,document:v.document,version:v.version,permission:v.permission}
}
export function mergeWriting(base:Writing,local:Writing,remote:Writing):Writing|null{
 const merge=<T>(a:T,b:T,c:T):T|undefined=>equal(b,c)?b:equal(a,b)?c:equal(a,c)?b:undefined
 const title=merge(base.title,local.title,remote.title)
 if(title===undefined)return null
 let document=merge(base.document,local.document,remote.document)
 if(document===undefined){
  // Deliberately conservative: only disjoint top-level replacements at unchanged positions.
  // Insertions, removals and competing edits to the same block require explicit review.
  const a=base.document.content??[],b=local.document.content??[],c=remote.document.content??[]
  if(a.length!==b.length||a.length!==c.length)return null
  // A moved/reordered block or ambiguous repeated block is not a safe positional edit.
  const moved=(x:JSONContent[])=>x.some((v,i)=>!equal(v,a[i])&&a.some((w,j)=>j!==i&&equal(w,v)))
  if(moved(b)||moved(c))return null
  const content:JSONContent[]=[]
  for(let i=0;i<a.length;i++){const block=merge(a[i],b[i],c[i]);if(block===undefined)return null;content.push(block)}
  document={type:'doc',content}
 }
 return {title,document}
}
export class CollaborationClient{
 constructor(private client:CloudClient,private target:Target){}
 private args(){return {p_owner:this.target.ownerId,p_note_id:this.target.noteId}}
 async read(known?:LiveNote){
  const v=await this.client.collaboration('kano_collab_read',{...this.args(),p_known:known?.version??null})
  if(v?.unchanged===true){
   if(!known||v.available!==true||v.version!==known.version||!['owner','read','edit'].includes(v.permission))throw Error('Invalid collaboration revision.')
   return {...known,permission:v.permission as Role}
  }
  return decodeLive(v)
 }
 async write(version:number,w:Writing){
  const p=checkShareDocument(w.title,w.document)
  const r=await this.client.collaboration('kano_collab_write',{...this.args(),p_expected:version,p_title:p.title,p_document:p.document,p_body:p.body,p_plain:p.plain})
  if(r?.ok===true){const note=decodeLive(r.note);if(!note||note.permission==='read'||!sameWriting(note,w))throw Error('Collaboration save was not acknowledged.');return {ok:true as const,note}}
  if(r?.ok===false&&['conflict','unavailable','readonly'].includes(r.reason))return {ok:false as const,reason:r.reason as string}
  throw Error('Invalid collaboration save response.')
 }
}
// Drafts are scoped outside the owner's private workspace. No access token is stored here.
export function validateDraft(value:any):Draft{
 const base=decodeLive({...value?.base,available:true})
 if(!base||!value.local)throw Error('Invalid local draft.')
 if(typeof value.local.title!=='string'||value.local.title.length>4096)throw Error('Invalid draft title.')
 validateDocument(value.local.document)
 return {base,local:{title:value.local.title,document:value.local.document}}
}

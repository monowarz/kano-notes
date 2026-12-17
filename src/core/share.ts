import type {JSONContent} from '@tiptap/core'
import type {CloudConfig} from './sync-types'
import {CloudClient,validateCloudConfig} from './cloud'
import {validateDocument} from './editor'
import {markdown,plainText} from './projection'
import {digest} from './sync-records'
export type SharePermission='read'|'edit'
export type SharedContent={title:string,document:JSONContent,version:number,permission:SharePermission,expiresAt:string}
export const MAX_SHARE_DOC=524288
const keyPattern=/^[a-f0-9]{64}$/
const encoder=new TextEncoder()
export function checkShareDocument(title:string,doc:JSONContent){
 if(typeof title!=='string'||title.length>4096||/[\u0000]/.test(title))throw Error('Shared titles must be at most 4,096 characters.')
 if(!doc||encoder.encode(JSON.stringify(doc)).length>MAX_SHARE_DOC)throw Error('Shared text must be under 512 KiB.')
 validateDocument(doc)
 const walk=(node:JSONContent,depth:number)=>{
  if(depth>32)throw Error('Shared notes cannot exceed 32 levels of nesting.')
  if(node.type==='kanoImage')throw Error('Image and GIF notes cannot be shared yet.')
  const attrs:Record<string,string[]>={heading:['level'],orderedList:['start','type'],codeBlock:['language'],taskItem:['checked']}
  if(Object.keys(node).some(k=>!['type','content','text','attrs','marks'].includes(k))||Object.keys(node.attrs??{}).some(k=>!(attrs[node.type??'']??[]).includes(k)))throw Error('Unsupported shared document attributes.')
  if(node.marks?.some(mark=>mark.type==='noteLink'))throw Error('Notes with private note links cannot be shared yet. Export a copy without private links.')
  if(node.marks?.some(mark=>Object.keys(mark).some(k=>k!=='type')||!['bold','italic','strike','underline','code'].includes(mark.type)))throw Error('Unsupported shared formatting.')
  for(const child of node.content??[])walk(child,depth+1)
 }
 walk(doc,0)
 return {title,document:doc,body:markdown(doc),plain:plainText(doc)}
}
export function newShareToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')}
export async function shareTokenHash(token:string){if(!keyPattern.test(token))throw Error('Invalid sharing link.');return digest(encoder.encode(token))}
export function makeShareUrl(page:string,config:CloudConfig,token:string){
 const url=new URL(page),c=validateCloudConfig(config)
 if(!keyPattern.test(token)||url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))||c.demo&&new URL(c.url).origin!==url.origin)throw Error('Open Kano on HTTPS or the local demo to create a link.')
 url.search='';url.hash=new URLSearchParams({kano_share:'1',project:c.url,key:c.key,token,...(c.demo?{demo:'1'}:{})}).toString()
 return url.href
}
export function parseShareUrl(page:string){
 const url=new URL(page),params=new URLSearchParams(url.hash.slice(1))
 if(!params.has('kano_share'))return null
 if(params.get('kano_share')!=='1'||url.hash.length>8192||!keyPattern.test(params.get('token')??'')||url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('This sharing link is invalid.')
 const config=validateCloudConfig({url:params.get('project')??'',key:params.get('key')??'',demo:params.get('demo')==='1'})
 if(config.demo&&new URL(config.url).origin!==url.origin)throw Error('Demo links only work on the same local server.')
 return {config,token:params.get('token')!}
}
export function decodeShared(value:unknown):SharedContent|null{
 const v=value as Record<string,unknown>
 if(v?.available===false)return null
 if(v?.available!==true||typeof v.title!=='string'||!Number.isSafeInteger(v.version)||Number(v.version)<1||!['read','edit'].includes(String(v.permission))||typeof v.expiresAt!=='string'||!Number.isFinite(Date.parse(v.expiresAt)))throw Error('Kano received an invalid shared note.')
 checkShareDocument(v.title,v.document as JSONContent)
 return {title:v.title,document:v.document as JSONContent,version:Number(v.version),permission:v.permission as SharePermission,expiresAt:v.expiresAt}
}
export class GuestShare{
 private client:CloudClient
 constructor(config:CloudConfig,private token:string){if(!keyPattern.test(token))throw Error('Invalid sharing link.');this.client=new CloudClient(config)}
 async read(){return decodeShared(await this.client.shareGuest('kano_share_read',{p_token:this.token}))}
 async write(version:number,title:string,document:JSONContent){
  if(!Number.isSafeInteger(version)||version<1)throw Error('Invalid revision.')
  const content=checkShareDocument(title,document)
  const result=await this.client.shareGuest('kano_share_write',{p_token:this.token,p_expected:version,p_title:content.title,p_document:content.document,p_body:content.body,p_plain:content.plain})
  if(result?.ok===true){const note=decodeShared(result.note);if(!note||note.permission!=='edit')throw Error('Share acknowledgment was invalid.');return {ok:true as const,note}}
  if(result?.ok===false&&['conflict','unavailable','readonly'].includes(result.reason))return {ok:false as const,reason:result.reason as string}
  throw Error('Shared save was not acknowledged.')
 }
}

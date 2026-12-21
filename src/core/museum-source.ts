import {classifyPublicSource,safePreviewImage,previewPlan,embedSource,suggestedSourceTitle} from '../source-providers.mjs'
export {safePreviewImage,previewPlan,embedSource,suggestedSourceTitle}
// Versioned metadata is deliberately additive: older clients still see the reflection as a document.
export const MAX_PDF_BYTES=1024*1024
export const MAX_MOMENTS=100
export type Provider='youtube'|'instagram'|'tiktok'|'x'|'vimeo'|'reddit'|'linkedin'|'threads'|'facebook'|'github'|'medium'|'web'
export type Moment={id:string;seconds:number;text:string}
export type MuseumSource=
 | {version:1;type:'link';url:string;preview:'pending'|'ready'|'manual';author?:string;moments:Moment[]}
 | {version:1;type:'image';filename:string}
 | {version:1;type:'pdf';filename:string;data:string}
const youtubeHosts=new Set(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'])
export function parseSourceURL(value:string){
 if(typeof value!=='string'||value.length>2048||/[\u0000-\u0020\u007f]/.test(value.trim()))throw Error('Enter a valid website URL.')
 let u:URL
 try{u=new URL(value.trim())}catch{throw Error('Enter a complete https:// or http:// link.')}
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||!u.hostname||u.href.length>2048)throw Error('Only ordinary HTTP or HTTPS links are supported.')
 const host=u.hostname.toLowerCase(),path=u.pathname.split('/').filter(Boolean)
 let provider=classifyPublicSource(u) as Provider,videoId:string|undefined
 if(youtubeHosts.has(host)&&!u.port){provider='youtube';const id=host==='youtu.be'?path[0]:u.pathname==='/watch'?u.searchParams.get('v'):['shorts','embed','live'].includes(path[0])?path[1]:null;if(id&&/^[A-Za-z0-9_-]{11}$/.test(id))videoId=id}
 else if(['instagram.com','www.instagram.com'].includes(host))provider='instagram'
 else if(['tiktok.com','www.tiktok.com','vm.tiktok.com','vt.tiktok.com'].includes(host))provider='tiktok'
 else if(['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(host))provider='x'
 return {url:u.href,host,provider,videoId}
}
export const providerLabel=(p:Provider)=>({youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',x:'X',vimeo:'Vimeo',reddit:'Reddit',linkedin:'LinkedIn',threads:'Threads',facebook:'Facebook',github:'GitHub',medium:'Medium',web:'Website'})[p]
export const defaultSourceTitle=(url:string)=>{const p=parseSourceURL(url);return p.provider==='web'?p.host:providerLabel(p.provider)+(p.videoId?' video':' link')}
export const sourceThumbnail=(s:Extract<MuseumSource,{type:'link'}>)=>{const p=parseSourceURL(s.url);return p.videoId&&s.preview!=='manual'?'https://i.ytimg.com/vi/'+p.videoId+'/hqdefault.jpg':null}
export const youtubeEmbed=(url:string,seconds=0)=>{const p=parseSourceURL(url);if(!p.videoId)throw Error('This link is not an embeddable YouTube video.');return 'https://www.youtube-nocookie.com/embed/'+p.videoId+(seconds?'?start='+Math.min(359999,Math.max(0,Math.floor(seconds))):'')}
export function parseTimestamp(s:string){const parts=s.trim().split(':');if(parts.length<1||parts.length>3||parts.some(x=>!/^\d{1,6}$/.test(x))||parts.slice(1).some(x=>Number(x)>59))throw Error('Use seconds, mm:ss or hh:mm:ss.');const n=parts.reduce((a,b)=>a*60+Number(b),0);if(n>359999)throw Error('Timestamp is too long.');return n}
export const timestampLabel=(n:number)=>{const h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(s).padStart(2,'0')}
const isObj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const string=(x:unknown,max:number)=>typeof x==='string'&&x.length>0&&x.length<=max
const only=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).every(k=>keys.includes(k))
const filename=(x:unknown)=>string(x,150)&&!/[\\/\u0000-\u001f\u007f]/.test(x as string)
export function safeFilename(s:string){return s.replace(/[\\/\u0000-\u001f\u007f]/g,'_').slice(0,150)||'Untitled'}
function pdfBytes(data:string){
 if(data.length>Math.ceil(MAX_PDF_BYTES/3)*4||data.length%4!==0||!/^JVBERi0[A-Za-z0-9+/]*(?:={1,2})?$/.test(data))throw Error('Invalid or oversized PDF data.')
 const bytes=atob(data)
 if(bytes.length>MAX_PDF_BYTES||!/^%PDF-[12]\.\d/.test(bytes)||!bytes.slice(-2048).includes('%%EOF'))throw Error('Invalid or oversized PDF data.')
 return bytes
}
export async function preparePDF(file:Blob):Promise<string>{
 if(file.size<10||file.size>MAX_PDF_BYTES)throw Error('PDFs must be valid files no larger than 1 MiB.')
 const bytes=new Uint8Array(await file.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
 const data=btoa(s);pdfBytes(data);return data
}
export function pdfBlob(data:string){return new Blob([Uint8Array.from(pdfBytes(data),c=>c.charCodeAt(0))],{type:'application/pdf'})}
export function validateMuseumSource(value:unknown):value is MuseumSource{
 if(!isObj(value)||value.version!==1)return false
 try{
  if(value.type==='link'){
   if(!only(value,['version','type','url','preview','author','moments'])||!string(value.url,2048)||!['pending','ready','manual'].includes(String(value.preview))||value.author!==undefined&&!string(value.author,200)||!Array.isArray(value.moments)||value.moments.length>MAX_MOMENTS)return false
   const parsed=parseSourceURL(value.url as string);if(parsed.url!==value.url||value.preview!=='manual'&&!parsed.videoId)return false
   const ids=new Set();return value.moments.every(m=>{if(!isObj(m)||!only(m,['id','seconds','text'])||!string(m.id,128)||!(/^[A-Za-z0-9_-]+$/).test(m.id as string)||ids.has(m.id)||!Number.isSafeInteger(m.seconds)||Number(m.seconds)<0||Number(m.seconds)>359999||!string(m.text,1000))return false;ids.add(m.id);return true})
  }
  if(value.type==='image')return only(value,['version','type','filename'])&&filename(value.filename)
  if(value.type==='pdf'){if(!only(value,['version','type','filename','data'])||!filename(value.filename)||typeof value.data!=='string')return false;pdfBytes(value.data);return true}
 }catch{return false}
 return false
}


// Kept separate from the original v1 source envelope so old releases can still read it.
export type MuseumPreview={version:1;url:string;status:'pending'|'ready'|'unavailable'|'disabled';titlePolicy:'auto'|'manual';title?:string;author?:string;description?:string;thumbnail?:string;attempts?:number;retryAt?:number;checkedAt?:number}
export function validateMuseumPreview(value:unknown,source:unknown):value is MuseumPreview{
 if(!isObj(value)||!validateMuseumSource(source)||source.type!=='link'||value.version!==1||value.url!==source.url||!only(value,['version','url','status','titlePolicy','title','author','description','thumbnail','attempts','retryAt','checkedAt']))return false
 if(!['pending','ready','unavailable','disabled'].includes(String(value.status))||!['auto','manual'].includes(String(value.titlePolicy)))return false
 if(value.status==='ready'&&!string(value.title,200))return false
 if(value.status==='disabled'&&['title','author','description','thumbnail'].some(k=>value[k]!==undefined))return false
 if((value.title!==undefined&&!string(value.title,200))||(value.author!==undefined&&!string(value.author,200))||(value.description!==undefined&&!string(value.description,1000))||(value.thumbnail!==undefined&&(typeof value.thumbnail!=='string'||safePreviewImage(value.thumbnail)!==value.thumbnail)))return false
 return ['attempts','retryAt','checkedAt'].every(k=>value[k]===undefined||Number.isSafeInteger(value[k])&&Number(value[k])>=0&&Number(value[k])<=(k==='attempts'?3:8640000000000000))
}
export function sourcePreviewThumbnail(source:Extract<MuseumSource,{type:'link'}>,meta?:MuseumPreview){
 if(validateMuseumPreview(meta,source)){if(meta.status==='disabled')return null;return meta.thumbnail||((meta.status==='pending'||meta.status==='ready')?sourceThumbnail(source):null)}
 return sourceThumbnail(source)
}

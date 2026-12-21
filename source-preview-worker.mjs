// Narrow public metadata endpoint. No user-origin proxy, cookies, arbitrary
// redirects, embed HTML, credentials, private-network fetch, or remote script.
import {previewPlan,safePreviewImage} from './src/source-providers.mjs'
const headers={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
const json=(value,status=200,age=0)=>new Response(JSON.stringify(value),{status,headers:{...headers,'Cache-Control':age?'public, max-age='+age:'no-store'}})
const clean=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):''
const entity=s=>String(s??'').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,(all,k)=>{if(k[0]==='#'){const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):''}return {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}[k.toLowerCase()]??all})
const textOnly=(v,max)=>clean(entity(String(v??'').replace(/<[^>]{0,1024}>/g,' ')),max)
export function htmlMetadata(html){
 // Only metadata in a bounded head, never execute or return markup. Scrub comments,
 // scripts and styles before tokenizing meta attributes with quoted values.
 let head=html.split(/<\/head\s*>|<body(?:\s|>)/i,1)[0].replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'');
 const meta={};
 for(const match of head.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){
  const a={};for(const x of match[0].matchAll(/([a-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=`<>]+))/gi))a[x[1].toLowerCase()]=entity(x[2]??x[3]??x[4])
  const key=(a.property||a.name||'').toLowerCase();if(key&&a.content&&!meta[key])meta[key]=a.content
 }
 const title=clean(meta['og:title']||meta['twitter:title']||textOnly(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1],200),200)
 return {title,description:clean(meta['og:description']||meta['twitter:description']||meta.description,600),author:clean(meta.author||meta['article:author'],200),thumbnail:meta['og:image:secure_url']||meta['og:image']||meta['twitter:image']||''}
}
function metadata(data,p){
 let desc=clean(data.description,600),title=clean(data.title,200),author=clean(data.author_name||data.author,200)
 if(p.provider==='x'&&typeof data.html==='string'){const post=data.html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1];if(post)desc=textOnly(post,600);if(!title&&desc)title=desc.slice(0,200)}
 if(!title&&p.provider==='tiktok'&&desc)title=desc.slice(0,200)
 let thumbnail=null;try{const raw=data.thumbnail_url||data.thumbnail;if(typeof raw==='string'&&raw)thumbnail=safePreviewImage(new URL(raw,p.canonical).href)}catch{}
 // A sign-in or challenge response is not the post, even with generic OG fields.
 if(/^(?:log ?in|sign ?in|login|just a moment|access denied|attention required|page not found|security check|challenge required)(?:\s*[-|·:].*)?$/i.test(title)
   || /^(?:log in|sign up|sign in) (?:to|for|or) (?:instagram|facebook|reddit|linkedin|tiktok|see|view|continue)/i.test(title))return {title:'',author:'',description:'',provider:p.provider};
 const generic=/^(?:instagram|facebook|reddit|linkedin|tiktok|threads|x|twitter)(?:\s*[-|·].*)?$/i.test(title);
 if(generic)title='';
 // Real captions can appear in the public Open Graph description, rather than title.
 if(!title&&p.provider==='instagram'&&/\b(?:likes?|comments?)\b[\s\S]{0,200}\bon Instagram\b/i.test(desc)){
  const caption=desc.match(/\bon Instagram\b[^:]{0,120}:\s*(.+)/i)?.[1]?.trim().replace(/^[“"']|[”"']$/g,'');
  if(caption)title=clean(caption,200)
 }
 if(generic&&!title&&/^(?:create an account|log in|sign up|sign in|welcome to|join|connect with|see instagram)/i.test(desc))return {title:'',author:'',description:'',provider:p.provider};
 return {title,author,description:desc,...(thumbnail?{thumbnail}:{}),provider:p.provider}
}
const bucket=new Map();function rateAllowed(ip,now=Date.now()){
 // Best effort per isolate; not a global quota. Bound memory and avoid storing IPs durably.
 if(!ip)return true;const minute=Math.floor(now/60000),current=bucket.get(ip);if(current?.minute===minute){if(current.count>=24)return false;current.count++;return true}if(bucket.size>=1024){for(const [key,v] of bucket)if(v.minute!==minute)bucket.delete(key);if(bucket.size>=1024)return false}bucket.set(ip,{minute,count:1});return true
}
async function boundedBody(res,limit){
 const reader=res.body?.getReader();if(!reader)throw Error('Empty response');const decoder=new TextDecoder();let size=0,body='';
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Preview too large')}body+=decoder.decode(value,{stream:true});if(res.headers.get('content-type')?.includes('text/html')&&/<\/head\s*>|<body(?:\s|>)/i.test(body)){await reader.cancel();break}}return body+decoder.decode()}finally{reader.releaseLock()}
}
export async function sourcePreview(request,{fetcher=fetch,cache}={}){
 const u=new URL(request.url),legacy=u.searchParams.has('id');
 if(request.method!=='GET'||u.pathname!=='/api/source-preview'||u.searchParams.size!==1)return json({error:'Invalid source request'},400)
 if(request.headers.get('Sec-Fetch-Site')==='cross-site'||request.headers.get('Origin')&&request.headers.get('Origin')!==u.origin)return json({error:'Cross-origin request'},403)
 const id=u.searchParams.get('id'),source=u.searchParams.get('source');
 const p=legacy&&/^[A-Za-z0-9_-]{11}$/.test(id||'')?previewPlan('https://www.youtube.com/watch?v='+id):!legacy&&source?previewPlan(source):null;
 if(!p||!legacy&&source!==p.canonical)return json({error:'Unsupported public source'},400)
 const key=new Request(u.origin+'/api/source-preview-cache-v2?'+(legacy?'id='+id:'source='+encodeURIComponent(p.canonical)))
 try{const hit=await cache?.match(key);if(hit)return hit}catch{}
 if(!rateAllowed(request.headers.get('CF-Connecting-IP')))return json({error:'Preview limit reached; retry later'},429)
 try{
  const remote=new URL(p.target),res=await fetcher(remote,{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Accept:p.format==='html'?'text/html':'application/json'}})
  if(!res.ok){if([429,500,502,503,504].includes(res.status))return json({error:'Preview temporarily unavailable'},503);return json({error:'Public preview unavailable'},404,300)}
  const type=res.headers.get('content-type')||'';if(!type.includes(p.format==='html'?'text/html':'application/json'))return json({error:'Preview unavailable'},404);
  const body=await boundedBody(res,p.format==='html'?196608:legacy?32768:65536);const info=metadata(p.format==='html'?htmlMetadata(body):JSON.parse(body),p)
  if(!info.title&&!info.author&&!info.description&&!info.thumbnail)return json({error:'No usable public metadata'},404,300);
  // Keep old API shape for older installed clients (and existing deployment check).
  if(legacy&&!info.title)return json({error:'Preview unavailable'},404);
  const response=json(legacy?{title:info.title,author:info.author}:info,200,86400);try{await cache?.put(key,response.clone())}catch{}return response
 }catch{return json({error:'Preview unavailable'},502)}
}
export default {async fetch(request,env){const u=new URL(request.url);if(u.pathname==='/api/source-preview')return sourcePreview(request,{cache:globalThis.caches?.default});return env.ASSETS.fetch(request)}}

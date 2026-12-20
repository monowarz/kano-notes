// Only this fixed public provider endpoint invokes a Worker. Other URLs are static assets.
// Never fetch a user-supplied origin, credentials, arbitrary paths or redirect targets.
const headers={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
const json=(value,status=200,cache=false)=>new Response(JSON.stringify(value),{status,headers:{...headers,'Cache-Control':cache?'public, max-age=86400':'no-store'}})
export async function sourcePreview(request,{fetcher=fetch,cache}={}){
 const u=new URL(request.url)
 if(request.method!=='GET'||u.pathname!=='/api/source-preview'||u.searchParams.size!==1||!/^([A-Za-z0-9_-]{11})$/.test(u.searchParams.get('id')||''))return json({error:'Invalid source request'},400)
 // Don't provide a cross-origin metadata proxy. No cookies or credentials forwarded.
 if(request.headers.get('Sec-Fetch-Site')==='cross-site'||request.headers.get('Origin')&&request.headers.get('Origin')!==u.origin)return json({error:'Cross-origin request'},403)
 const id=u.searchParams.get('id'),key=new Request(u.origin+'/api/source-preview?id='+id)
 try{const hit=await cache?.match(key);if(hit)return hit}catch{}
 try{
  const remote=new URL('https://www.youtube.com/oembed');remote.searchParams.set('url','https://www.youtube.com/watch?v='+id);remote.searchParams.set('format','json')
  const res=await fetcher(remote,{redirect:'error',signal:AbortSignal.timeout(5000),headers:{Accept:'application/json'}})
  if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))return json({error:'Preview unavailable'},404)
  const reader=res.body?.getReader();if(!reader)return json({error:'Preview unavailable'},502)
  const decoder=new TextDecoder();let size=0,body=''
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();return json({error:'Preview too large'},502)}body+=decoder.decode(value,{stream:true})}
  body+=decoder.decode();const data=JSON.parse(body)
  const title=typeof data.title==='string'?data.title.trim().slice(0,200):'',author=typeof data.author_name==='string'?data.author_name.trim().slice(0,200):''
  if(!title)return json({error:'Preview unavailable'},404)
  const response=json({title,author},200,true);try{await cache?.put(key,response.clone())}catch{}return response
 }catch{return json({error:'Preview unavailable'},502)}
}
export default {async fetch(request,env){const u=new URL(request.url);if(u.pathname==='/api/source-preview')return sourcePreview(request,{cache:globalThis.caches?.default});return env.ASSETS.fetch(request)}}

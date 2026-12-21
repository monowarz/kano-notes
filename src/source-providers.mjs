// Shared, deliberately narrow public preview policy. User URLs are never fetched
// directly by the Worker. Every outbound target is reconstructed from known hosts
// and validated public paths. Query strings, credentials and fragments are omitted.
const YT=new Set(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'])
const hosts={
 instagram:['instagram.com','www.instagram.com'],
 tiktok:['tiktok.com','www.tiktok.com','vm.tiktok.com','vt.tiktok.com'],
 x:['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'],
 vimeo:['vimeo.com','www.vimeo.com','player.vimeo.com'],
 reddit:['reddit.com','www.reddit.com','old.reddit.com','redd.it'],
 linkedin:['linkedin.com','www.linkedin.com'],
 threads:['threads.net','www.threads.net','threads.com','www.threads.com'],
 facebook:['facebook.com','www.facebook.com','m.facebook.com','fb.watch'],
 github:['github.com','www.github.com'],
 medium:['medium.com','www.medium.com']
}
export const classifyPublicSource=u=>{
 const host=u.hostname.toLowerCase(),path=u.pathname.split('/').filter(Boolean);
 if(YT.has(host))return 'youtube'
 for(const [k,h] of Object.entries(hosts))if(h.includes(host))return k
 return 'web'
}
export const previewImageHosts=['monowar.eu.org','i.ytimg.com','i.vimeocdn.com','pbs.twimg.com','media.licdn.com','upload.wikimedia.org','opengraph.githubassets.com','avatars.githubusercontent.com','images.unsplash.com','miro.medium.com','i.redd.it','preview.redd.it','static01.nyt.com','ichef.bbci.co.uk','cdn.bsky.app','p16-sign.tiktokcdn-us.com','p16-sign-va.tiktokcdn.com','p16-sign-sg.tiktokcdn.com','p16-sign.tiktokcdn.com']
export const safePreviewImage=value=>{
 try{if(typeof value!=='string'||value.length>2048||/[\u0000-\u0020\u007f]/.test(value))return null;const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!previewImageHosts.includes(u.hostname)||/\.(svg|svgz)(?:$|\/)/i.test(u.pathname))return null;u.hash='';return u.href}catch{return null}
}
function publicURL(value){
 try{if(typeof value!=='string'||value.length>2048||/[\u0000-\u0020\u007f]/.test(value))return null;const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||u.pathname.includes('%')&&/%(?:2f|5c|00|0a|0d)/i.test(u.pathname))return null;return u}catch{return null}
}
const plan=(provider,canonical,target,format='json',embed=null)=>({provider,canonical,target,format,embed})
const oembed=(endpoint,canonical,extra={})=>{const u=new URL(endpoint);u.searchParams.set('url',canonical);for(const [k,v] of Object.entries(extra))u.searchParams.set(k,v);return u.href}
export function previewPlan(value){
 const u=publicURL(value);if(!u)return null;
 const p=classifyPublicSource(u),path=u.pathname,host=u.hostname;
 let id,m,canonical;
 if(p==='youtube'){
  m=path.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})\/?$/);id=host==='youtu.be'?path.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1]:path==='/watch'?u.searchParams.get('v'):m?.[1];
  if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return null;
  canonical='https://www.youtube.com/watch?v='+id;
  return plan(p,canonical,oembed('https://www.youtube.com/oembed',canonical,{format:'json'}),'json',{provider:p,id})
 }
 if(p==='vimeo'&&(m=path.match(/^\/(?:video\/)?(\d{1,12})\/?$/))){id=m[1];canonical='https://vimeo.com/'+id;return plan(p,canonical,oembed('https://vimeo.com/api/oembed.json',canonical),'json',{provider:p,id})}
 if(p==='tiktok'&&(m=path.match(/^\/@([A-Za-z0-9_.]{1,32})\/video\/(\d{8,25})\/?$/))){canonical='https://www.tiktok.com/@'+m[1]+'/video/'+m[2];return plan(p,canonical,oembed('https://www.tiktok.com/oembed',canonical),'json',{provider:p,id:m[2]})}
 if(p==='x'&&(m=path.match(/^\/([A-Za-z0-9_]{1,20})\/status\/(\d{1,25})\/?$/))){canonical='https://x.com/'+m[1]+'/status/'+m[2];return plan(p,canonical,oembed('https://publish.x.com/oembed',canonical,{omit_script:'true',dnt:'true'}))}
 if(p==='instagram'&&(m=path.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]{3,30})\/?$/))){canonical='https://www.instagram.com/'+m[1]+'/'+m[2]+'/';return plan(p,canonical,canonical,'html')}
 if(p==='threads'&&(m=path.match(/^\/@([A-Za-z0-9_.]{1,32})\/post\/([A-Za-z0-9_-]{3,32})\/?$/))){canonical='https://www.threads.com/@'+m[1]+'/post/'+m[2];return plan(p,canonical,canonical,'html')}
 if(p==='reddit'&&(m=path.match(/^\/r\/([A-Za-z0-9_]{1,32})\/comments\/([a-z0-9]{3,16})(?:\/[A-Za-z0-9_-]{1,180})?\/?$/i))){canonical='https://www.reddit.com/r/'+m[1]+'/comments/'+m[2]+'/';return plan(p,canonical,canonical,'html')}
 if(p==='linkedin'&&(m=path.match(/^\/posts\/([A-Za-z0-9_-]{5,250})\/?$/))){canonical='https://www.linkedin.com/posts/'+m[1];return plan(p,canonical,canonical,'html')}
 if(p==='github'&&(m=path.match(/^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9_.-]{1,100})\/?$/))&&!['.','..'].includes(m[2])){canonical='https://github.com/'+m[1]+'/'+m[2];return plan(p,canonical,canonical,'html')}
 if(p==='medium'&&(m=path.match(/^\/@([A-Za-z0-9_.-]{1,80})\/([A-Za-z0-9_-]{4,230})\/?$/))){canonical='https://medium.com/@'+m[1]+'/'+m[2];return plan(p,canonical,canonical,'html')}
 // Exact, well-known public publishers. Not an arbitrary HTML forwarding service.
 const publicDocs={
  'monowar.eu.org':/^\/(?:[a-z0-9-]+\/?|index\.html)?$/i,
  'arxiv.org':/^\/abs\/(?:[a-z.-]+\/)?[0-9.]{4,20}(?:v[0-9]+)?$/,
  'www.npr.org':/^\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9_-]{1,80}(?:\/[a-z0-9-]{1,160})?\/?$/i,
  'en.wikipedia.org':/^\/wiki\/[A-Za-z0-9_%().,-]{1,480}$/,
  'developer.mozilla.org':/^\/en-US\/docs\/[A-Za-z0-9_/%.-]{1,480}$/,
  'www.bbc.com':/^\/news\/articles\/[a-z0-9]{5,30}\/?$/,
  'www.bbc.co.uk':/^\/news\/articles\/[a-z0-9]{5,30}\/?$/,
  'www.nasa.gov':/^\/(?:science|missions|technology|news-release)\/[a-z0-9/-]{3,250}\/?$/,
  'www.theguardian.com':/^\/[a-z-]+\/\d{4}\/[a-z]{3}\/\d{2}\/[a-z0-9-]{3,240}\/?$/,
  'www.apple.com':/^\/newsroom\/\d{4}\/\d{2}\/[a-z0-9-]{4,200}\/?$/
 };
 if(Object.hasOwn(publicDocs,host)&&publicDocs[host].test(path)&&!path.includes('..')&&!path.includes('//')){canonical='https://'+host+path;return plan('web',canonical,canonical,'html')}
 return null
}
export function embedSource(value,seconds=0){
 const e=previewPlan(value)?.embed;if(!e)return null;const t=Math.max(0,Math.min(359999,Math.floor(Number(seconds)||0)))
 if(e.provider==='youtube')return 'https://www.youtube-nocookie.com/embed/'+e.id+(t?'?start='+t:'')
 if(e.provider==='vimeo')return 'https://player.vimeo.com/video/'+e.id+(t?'#t='+t+'s':'')
 if(e.provider==='tiktok')return 'https://www.tiktok.com/player/v1/'+e.id+'?autoplay=0'
 return null
}
export function suggestedSourceTitle(value){
 const u=publicURL(value);if(!u)return 'Saved link';const p=classifyPublicSource(u)
 const titleHost=u.hostname.replace(/^www\./,'')
 if(p==='youtube')return 'YouTube video'
 if(p==='vimeo')return 'Vimeo video'
 if(p==='tiktok')return 'TikTok video'
 if(p==='instagram')return 'Instagram post'
 if(p==='x')return 'X post'
 if(p==='reddit')return 'Reddit post'
 if(p==='threads')return 'Threads post'
 if(p==='facebook')return 'Facebook link'
 try{const seg=decodeURIComponent(u.pathname.split('/').filter(Boolean).at(-1)||'').replace(/\.(html?|php|aspx)$/i,'').replace(/[-_]+/g,' ').replace(/[^\p{L}\p{N}\s.,()&'!]/gu,' ').replace(/\s+/g,' ').trim();if(seg.length>=5&&/[\p{L}]{3}/u.test(seg)&&seg.length<=150)return seg[0].toUpperCase()+seg.slice(1)}catch{}
 return titleHost
}

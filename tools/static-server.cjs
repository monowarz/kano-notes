const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff':'font/woff','.svg':'image/svg+xml','.png':'image/png','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'}
function staticHandler({dir,canonical=false,scope='/',onRequest=()=>{},override=()=>null}){
 const root=path.resolve(dir)
 return (req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
   const u=new URL(req.url,'http://localhost')
   onRequest(u.pathname)
   if(!u.pathname.startsWith(scope)){res.writeHead(404);return res.end()}
   let rel=decodeURIComponent(u.pathname.slice(scope.length))||'index.html'
   if(rel.includes('\\')||rel.split('/').includes('..')||rel.split('/').includes('.')||rel.startsWith('/')||rel.startsWith('_')||rel.startsWith('.')){res.writeHead(404);return res.end()}
   if(canonical&&rel==='index.html'&&u.pathname!==scope){res.writeHead(307,{location:scope});return res.end()}
   // Simulate Cloudflare static canonical extensionless recovery page.
   if(rel==='recovery')rel='recovery.html'
   if(canonical&&rel==='recovery.html'&&u.pathname.endsWith('.html')){res.writeHead(307,{location:scope+'recovery'});return res.end()}
   const file=path.resolve(root,rel)
   if(!file.startsWith(root+path.sep)){res.writeHead(404);return res.end()}
   const special=override(rel)
   if(!special&&(!fs.existsSync(file)||!fs.statSync(file).isFile())){res.writeHead(404);return res.end()}
   res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'})
   if(req.method==='HEAD')return res.end()
   if(special)return res.end(special)
   fs.createReadStream(file).pipe(res)
  }catch{if(!res.headersSent)res.writeHead(400);res.end()}
 }
}
const createStaticServer=options=>http.createServer(staticHandler(options))
module.exports={createStaticServer,staticHandler,MIME}

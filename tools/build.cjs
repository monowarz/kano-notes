/** Standard static production build: bundled ES modules, content-addressed chunks,
    external CSS and fonts, SRI and a verified offline release manifest. Node only. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),esbuild=require('esbuild')
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),tmp=path.join(root,'.dist-building')
const read=name=>fs.readFileSync(path.join(root,name),'utf8')
const write=(name,data)=>{const p=path.join(tmp,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data)}
const sha=bytes=>'sha256-'+crypto.createHash('sha256').update(bytes).digest('base64')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const rawLegendsOrigin=String(process.env.KANO_LEGENDS_ORIGIN||'').trim();
const customLegendsOrigin=rawLegendsOrigin?new URL(rawLegendsOrigin):null;
if(customLegendsOrigin&&(customLegendsOrigin.protocol!=='https:'||customLegendsOrigin.username||customLegendsOrigin.password||customLegendsOrigin.pathname!=='/'||customLegendsOrigin.search||customLegendsOrigin.hash||customLegendsOrigin.port))throw Error('KANO_LEGENDS_ORIGIN must be an HTTPS origin');
const legendsFrameOrigins=' https://*.web.app https://*.firebaseapp.com'+(customLegendsOrigin?' '+customLegendsOrigin.origin:'');
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://monowar.eu.org https://i.ytimg.com https://i.vimeocdn.com https://pbs.twimg.com https://media.licdn.com https://upload.wikimedia.org https://opengraph.githubassets.com https://avatars.githubusercontent.com https://images.unsplash.com https://miro.medium.com https://i.redd.it https://preview.redd.it https://static01.nyt.com https://ichef.bbci.co.uk https://cdn.bsky.app https://p16-sign.tiktokcdn-us.com https://p16-sign-va.tiktokcdn.com https://p16-sign-sg.tiktokcdn.com https://p16-sign.tiktokcdn.com; font-src 'self' data:; connect-src 'self' https://*.supabase.co; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.tiktok.com"+legendsFrameOrigins
const {publicConfig}=require('./public-config.cjs')
const manifest={id:"./",name:"Kano",short_name:"Kano",description:"Your ideas, made possible.",start_url:"./",scope:"./",display:"standalone",background_color:"#F5F0E7",theme_color:"#F5F0E7",lang:"en",icons:[{src:"icons/kano-192.png",sizes:"192x192",type:"image/png",purpose:"any"},{src:"icons/kano-512.png",sizes:"512x512",type:"image/png",purpose:"any"},{src:"icons/kano-maskable-512.png",sizes:"512x512",type:"image/png",purpose:"maskable"}]}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(path.join(dir,x.name)):[path.join(dir,x.name)]).sort()}
;(async()=>{
 const config=publicConfig()
 fs.rmSync(tmp,{recursive:true,force:true});fs.mkdirSync(tmp,{recursive:true})
 const opts={absWorkingDir:root,bundle:true,platform:'browser',target:['es2022','safari16.4'],minify:true,legalComments:'inline',define:{__KANO_PUBLIC_CONFIG__:JSON.stringify(config),__KANO_LEGENDS_ORIGIN__:JSON.stringify(customLegendsOrigin?.origin||'')}}
 const js=await esbuild.build({...opts,entryPoints:{main:'src/main.ts'},format:'esm',splitting:true,outdir:path.join(tmp,'assets'),entryNames:'[name]-[hash]',chunkNames:'chunk-[hash]',metafile:true})
 const css=await esbuild.build({...opts,entryPoints:{styles:'src/styles.css'},outdir:path.join(tmp,'assets'),entryNames:'[name]-[hash]',assetNames:'font-[hash]',loader:{'.woff':'file'},metafile:true})
 const asset=(result,entry)=>{
   const file=Object.entries(result.metafile.outputs).find(([_,v])=>v.entryPoint===entry)?.[0]
   if(!file)throw Error('Missing entry '+entry)
   return './'+path.relative(tmp,path.resolve(root,file)).split(path.sep).join('/')
 }
 const main=asset(js,'src/main.ts'),style=asset(css,'src/styles.css')
 const integrity=p=>sha(fs.readFileSync(path.join(tmp,p)))
 fs.cpSync(path.join(root,'pwa/icons'),path.join(tmp,'icons'),{recursive:true})
 fs.copyFileSync(path.join(root,'assets/kano-mark.svg'),path.join(tmp,'assets/kano-mark.svg'))
 const license=['inter-OFL.txt','lora-OFL.txt','caveat-OFL.txt','lucide-LICENSE.txt','third-party-notices.txt'].map(n=>read('assets/'+n)).join('\n\n')
 write('licenses.txt',license)
 write('manifest.webmanifest',JSON.stringify(manifest,null,2)+'\n')
 write('boot-theme.js',read('pwa/boot-theme.js'))
 let html=read('index.html').replace('href="assets/kano-mark.svg"','href="./assets/kano-mark.svg"')
   .replace('<script src="pwa/boot-theme.js"></script>','<script src="./boot-theme.js" integrity="'+integrity('./boot-theme.js')+'"></script>')
   .replace('<link rel="stylesheet" href="src/styles.css">','<link rel="stylesheet" href="'+style+'" integrity="'+integrity(style)+'">')
   .replace('<!-- KANO_ENTRY -->','<script type="module" src="'+main+'" integrity="'+integrity(main)+'"></script>')
   .replace('id="boot-recovery-link" hidden','id="boot-recovery-link"')
   .replace('</head>','<meta name="kano-pwa" content="enabled"><link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./icons/kano-apple-180.png"></head>')
   .replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+esc(csp)+'">')
 write('index.html',html)
 for(const n of ['recovery.html','recovery.js','recovery.css'])write(n,read('pwa/'+n))
 write('.nojekyll','')
 // Cloudflare parses _headers separately; never cache it as an app asset.
 write('_headers','/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: '+csp+'; frame-ancestors \'none\'\n/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n/manifest.webmanifest\n  Cache-Control: no-cache\n/recovery*\n  Cache-Control: no-store\n')
 const files=walk(tmp).filter(p=>!['.nojekyll','_headers','licenses.txt','recovery.html','recovery.js','recovery.css'].includes(path.basename(p))).map(p=>({path:path.basename(p)==='index.html'?'./':'./'+path.relative(tmp,p).split(path.sep).join('/'),integrity:sha(fs.readFileSync(p))}))
 const template=read('pwa/sw-template.js')
 const version=crypto.createHash('sha256').update(JSON.stringify(files)+template).digest('hex').slice(0,16)
 write('sw.js',template.replace('__BUILD__',version).replace('__FILES__',JSON.stringify(files)))
 write('release.json',JSON.stringify({version:'2.4.0',build:version,files,entry:main,style},null,2)+'\n')
 // Standalone review only: not the production build, no cloud or PWA.
 const pv=await esbuild.build({...opts,define:{__KANO_PUBLIC_CONFIG__:'null'},entryPoints:['src/main.ts'],format:'iife',write:false})
 let inlineCSS=read('src/styles.css').replace(/url\(\.\.\/assets\/([^)]*\.woff)\)/g,(_,name)=>'url(data:font/woff;base64,'+fs.readFileSync(path.join(root,'assets',name)).toString('base64')+')')
 const standalone=read('index.html').replace('<script src="pwa/boot-theme.js"></script>',()=>'<script>'+read('pwa/boot-theme.js')+'</script>').replace('<link rel="stylesheet" href="src/styles.css">',()=>'<style>'+inlineCSS+'</style>')
 .replace('href="assets/kano-mark.svg"','href="data:image/svg+xml;base64,'+fs.readFileSync(path.join(root,'assets/kano-mark.svg')).toString('base64')+'"')
 .replace('<!-- KANO_ENTRY -->',()=>'<script>\n'+pv.outputFiles[0].text.replaceAll('</script','<\\/script')+'\n</script>')
 .replace('</body>','<!--\n'+license.replaceAll('--','—')+'\n-->\n</body>')
 fs.mkdirSync(path.join(root,'previews'),{recursive:true})
 fs.writeFileSync(path.join(root,'previews/Kano-Preview.html'),standalone)
 fs.writeFileSync(path.join(root,'previews/Kano-Mobile-Preview.html'),read('tools/mobile-preview-template.html').replace('APP_SOURCE',()=>esc(standalone)))
 // Do not destroy a good dist until all output is ready.
 fs.rmSync(dist,{recursive:true,force:true});fs.renameSync(tmp,dist)
 console.log('Kano 2.4.0 production build',version,files.length,'verified assets; public project',config?'configured':'not configured')
})().catch(e=>{fs.rmSync(tmp,{recursive:true,force:true});console.error(e.message);process.exitCode=1})

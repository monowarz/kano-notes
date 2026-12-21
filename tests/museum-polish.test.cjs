const {test}=require('node:test'),a=require('node:assert/strict')
const C=require('./generated/museum-source.js')
test('YouTube thumbnails survive unavailable and partial metadata, explicit opt-out still hides them',()=>{
 const source={version:1,type:'link',url:'https://www.youtube.com/watch?v=jNQXAC9IVRw',preview:'manual',moments:[]},base={version:1,url:source.url,titlePolicy:'auto'}
 const expected='https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg'
 for(const status of ['pending','unavailable'])a.equal(C.sourcePreviewThumbnail(source,{...base,status}),expected)
 a.equal(C.sourcePreviewThumbnail(source,{...base,status:'ready',title:'Me at the zoo'}),expected)
 a.equal(C.sourcePreviewThumbnail(source,{...base,status:'disabled'}),null)
})
test('portfolio adapter normalizes public link, rejects fabricated host and private network',()=>{
 const v=C.previewPlan('https://monowar.eu.org/?utm_source=foo');a.equal(v.canonical,'https://monowar.eu.org/');a.equal(v.target,v.canonical)
 for(const v of ['https://monowar.eu.org.evil.test/','https://monowar.eu.org:444/','https://monowar.eu.org@127.0.0.1/','https://monowar.eu.org/a/b','https://169.254.169.254/'])a.equal(C.previewPlan(v),null)
 a.equal(C.safePreviewImage('https://monowar.eu.org/images/social-card.jpg'),'https://monowar.eu.org/images/social-card.jpg')
})
test('worker resolves approved relative covers, strips dangerous remote images and login pages',async()=>{
 const {sourcePreview}=await import('../source-preview-worker.mjs')
 const url='https://monowar.eu.org/',req=new Request('https://kano.test/api/source-preview?source='+encodeURIComponent(url))
 const response=await sourcePreview(req,{fetcher:async(target,opts)=>{a.equal(target.href,url);a.equal(opts.redirect,'error');return new Response('<head><meta property="og:title" content="Portfolio"><meta property="og:image" content="/images/social-card.jpg"></head>',{headers:{'content-type':'text/html'}})}})
 const body=await response.json();a.equal(body.thumbnail,'https://monowar.eu.org/images/social-card.jpg');a.equal(body.title,'Portfolio')
 const unsafe=await sourcePreview(req,{fetcher:async()=>new Response('<head><title>Portfolio</title><meta property="og:image" content="//127.0.0.1/secret"></head>',{headers:{'content-type':'text/html'}})});a(!('thumbnail'in await unsafe.json()))
})
test('public Instagram captions can serve as real titles; login metadata is not mistaken for a post',async()=>{
 const {sourcePreview}=await import('../source-preview-worker.mjs')
 const req=new Request('https://kano.test/api/source-preview?source='+encodeURIComponent('https://www.instagram.com/reel/ABC123/'))
 const html=body=>new Response('<head>'+body+'</head>',{headers:{'content-type':'text/html'}})
 const caption=await sourcePreview(req,{fetcher:async()=>html('<title>Instagram</title><meta property="og:description" content="14 likes, 2 comments - filmstudio on Instagram: Light as a storytelling tool.">')})
 a.equal(caption.status,200);a.equal((await caption.json()).title,'Light as a storytelling tool.')
 const login=await sourcePreview(req,{fetcher:async()=>html('<title>Log in - Instagram</title><meta property="og:description" content="Sign up to see photos"><meta property="og:image" content="https://i.ytimg.com/logo.jpg">')})
 a.equal(login.status,404)
})

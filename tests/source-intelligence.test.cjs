const {test}=require('node:test'),a=require('node:assert/strict')
const C=require('./generated/museum-source.js'),M=require('../src/model.js'),{localEntries,mergeEntries,validateEntry}=require('./generated/sync-records.js')
const {exportNotePackage,importNoteFiles}=require('./generated/transfer.js')
const {encodeBackup,decodeBackup}=require('./generated/backup.js')
const source={version:1,type:'link',url:'https://vimeo.com/123456',preview:'manual',moments:[]}
const preview={version:1,url:source.url,status:'ready',titlePolicy:'auto',title:'A thoughtful film',author:'Independent filmmaker',description:'Experiments with light',thumbnail:'https://i.vimeocdn.com/video/123.jpg',checkedAt:100}
test('canonical public targets, credentials, ports and private hosts',()=>{
 const cases=[['https://youtu.be/dQw4w9WgXcQ?t=60','youtube'],['https://vimeo.com/123456','vimeo'],['https://www.tiktok.com/@creator/video/1234567890123','tiktok'],['https://twitter.com/creator/status/123456789','x'],['https://www.instagram.com/reel/ABC123/','instagram'],['https://www.threads.net/@maker/post/abc123','threads'],['https://www.reddit.com/r/film/comments/abc123/a_title/','reddit'],['https://www.linkedin.com/posts/person_abc123','linkedin'],['https://github.com/example/repo','github'],['https://medium.com/@creator/a-story-abc123','medium'],['https://en.wikipedia.org/wiki/Film','web']]
 for(const [url,provider] of cases){const p=C.previewPlan(url);a.equal(p.provider,provider);a(p.target.startsWith('https://'));a.equal(C.previewPlan(p.canonical).canonical,p.canonical)}
 for(const url of ['https://example.com/a','http://127.0.0.1','https://169.254.169.254','https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ','https://user@vimeo.com/123456','https://vimeo.com:81/123456','https://constructor/foo','https://github.com/user/a%2fb','https://www.youtube.com/redirect?q=https://private.test','https://www.facebook.com/post/123','https://vm.tiktok.com/short'])a.equal(C.previewPlan(url),null,url)
 a.equal(C.embedSource(source.url,65),'https://player.vimeo.com/video/123456#t=65s');a.equal(C.embedSource('https://evil.test'),null)
 for(const url of ['https://i.vimeocdn.com.evil.test/a','https://evil.test/a','https://user@i.vimeocdn.com/a','https://i.ytimg.com/a.svg','http://i.ytimg.com/a.jpg'])a.equal(C.safePreviewImage(url),null)
})
test('worker parses public HTML and JSON without returning executable embed code',async()=>{
 const {sourcePreview}=await import('../source-preview-worker.mjs'),base='https://kano.test/api/source-preview?source=';let calls=0
 const req=url=>new Request(base+encodeURIComponent(url))
 const article='https://en.wikipedia.org/wiki/Film'
 const response=await sourcePreview(req(article),{fetcher:async(url,opts)=>{calls++;a.equal(url.href,article);a.equal(opts.redirect,'error');return new Response('<head><script><meta property="og:title" content="fake"></script><meta property="og:title" content="Film &amp; memory"><meta property="og:description" content="A careful study"><meta property="og:image" content="https://upload.wikimedia.org/example.jpg"></head><body>ignore</body>',{headers:{'Content-Type':'text/html'}})}})
 a.equal(response.status,200);const result=await response.json();a.equal(result.title,'Film & memory');a.equal(result.thumbnail,'https://upload.wikimedia.org/example.jpg')
 const v=await sourcePreview(req(source.url),{fetcher:async()=>new Response(JSON.stringify({title:'A film',author_name:'Maker',thumbnail_url:'https://evil.test/tracker',html:'<script>bad</script>'}),{headers:{'content-type':'application/json'}})})
 const data=await v.json();a.equal(data.title,'A film');a(!('html' in data));a(!('thumbnail'in data))
 const invalid=await sourcePreview(req('https://vimeo.com/123456?private=1'),{fetcher:async()=>{calls++;throw Error('unexpected')}});a.equal(invalid.status,400);a.equal(calls,1)
 const login=await sourcePreview(req('https://www.instagram.com/reel/ABC123/'),{fetcher:async()=>new Response('<head><title>Log in</title></head>',{headers:{'content-type':'text/html'}})});a.equal(login.status,404)
})
test('preview schema preserves legacy v1 and rejects malformed preview metadata',()=>{
 a(C.validateMuseumPreview(preview,source));a(C.validateMuseumSource(source))
 for(const bad of [{...preview,url:'https://vimeo.com/other'},{...preview,thumbnail:'https://127.0.0.1/a'},{...preview,attempts:4},{...preview,status:'disabled'},{...preview,extra:1},{...preview,title:''}])a.equal(C.validateMuseumPreview(bad,source),false)
 a.equal(C.sourcePreviewThumbnail(source,preview),preview.thumbnail)
 a.equal(C.sourcePreviewThumbnail(source,{version:1,url:source.url,status:'disabled',titlePolicy:'manual'}),null)
})
test('preview survives sync projection, backup and portable note export',async()=>{
 const workspace=M.defaults();workspace.notes=[];workspace.spaces=[];workspace.tagLibrary=[]
 const n=M.create(workspace,'inbox',{title:'Film',document:{type:'doc',content:[{type:'paragraph'}]},museumSource:source,museumPreview:preview,itemType:'document'})
 const entries=await localEntries({workspace,assets:[],revisions:[]});const row=entries.find(x=>x.kind==='note');a.deepEqual(validateEntry(row).payload.museumPreview,preview)
 const backup=await encodeBackup({workspace,assets:[],revisions:[]});const recovered=await decodeBackup(backup);a.deepEqual(recovered.snapshot.workspace.notes[0].museumPreview,preview)
 const packed=await exportNotePackage([n],[],workspace,'markdown');const imported=await importNoteFiles([new File([packed.blob],'notes.zip')]);a.deepEqual(imported.notes[0].museumPreview,preview)
 const a1=structuredClone(row),b1=structuredClone(row);a1.payload.museumPreview={...preview,checkedAt:200,title:'Updated'};b1.payload.museumPreview={version:1,url:source.url,status:'disabled',titlePolicy:'manual',checkedAt:200};const merged=await mergeEntries([row],[a1],[b1]);a.equal(merged.conflicts,0);a.equal(merged.entries[0].payload.museumPreview.status,'disabled')
})

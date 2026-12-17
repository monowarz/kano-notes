require('fake-indexeddb/auto')
const {test}=require('node:test'),assert=require('node:assert/strict')
const {Repository,SaveQueue,WorkspaceConflict,REVISION_LIMIT,MAX_MEDIA_BYTES}=require('./generated/repository.js')
const {identify,isAnimatedOther,safeName}=require('./generated/media.js')
const {markdown,plainText,images}=require('./generated/projection.js')
const base=()=>({version:1,settings:{},spaces:[],tagLibrary:[],lastId:'n',notes:[{id:'n',title:'Test',body:'First',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'First'}]}]},updated:'2026-12-17',created:'2026-12-17',tags:[]}]})
const create=()=>new Repository('test-'+crypto.randomUUID())
const withRepo=async(fn)=>{const repo=create();try{assert.equal(await repo.load(),null);await fn(repo)}finally{repo.close();await repo.db.delete()}}
test('IndexedDB stores workspace metadata and structured note in separate tables',()=>withRepo(async r=>{
 const s=base();await r.commit(s);assert.equal(await r.db.notes.count(),1);assert.equal(await r.db.metadata.count(),1);assert.deepEqual(await r.load(),s)
}))
test('database load preserves tag and appearance metadata',()=>withRepo(async r=>{
 const s=base();s.settings={accent:'#0088aa',appearance:'dark'};s.tagLibrary=[{name:'University',color:'#ffaa00'}];s.notes[0].tags=['University'];await r.commit(s);assert.deepEqual(await r.load(),s)
}))
test('concurrent repository commit detects stale workspace and preserves newer data',()=>withRepo(async r=>{
 const s=base();await r.commit(s);const r2=new Repository(r.db.name);try{const old=await r2.load();s.notes[0].title='Newer';await r.commit(s);old.notes[0].title='Stale';await assert.rejects(r2.commit(old),WorkspaceConflict);assert.equal((await r.load()).notes[0].title,'Newer')}finally{r2.close()}
}))
test('partial snapshot cannot delete existing records',()=>withRepo(async r=>{
 const s=base();await r.commit(s);await assert.rejects(r.commit({...s,notes:[]}),/missing existing/);assert.equal(await r.db.notes.count(),1)
}))
test('revision checkpoints are bounded and preserve previous document',()=>withRepo(async r=>{
 const s=base();await r.commit(s,{now:0});for(let i=0;i<20;i++){s.notes[0].title='Version '+i;await r.commit(s,{now:60000*(i+1)})}const v=await r.listRevisions('n');assert.equal(v.length,REVISION_LIMIT);assert.equal(v[0].title,'Version 18');assert.equal(v[0].document.type,'doc')
}))
test('rapid edits coalesce checkpoints; forced restore saves previous state',()=>withRepo(async r=>{
 const s=base();await r.commit(s,{now:0});s.notes[0].title='One';await r.commit(s,{now:1000});s.notes[0].title='Two';await r.commit(s,{now:2000});assert.equal((await r.listRevisions('n')).length,1);s.notes[0].title='Three';await r.commit(s,{now:3000,forceRevision:true});assert.equal((await r.listRevisions('n')).length,2)
}))
test('save queue advertises pending then saved after durable commit and keeps latest snapshot',()=>withRepo(async r=>{
 const s=base(),states=[],q=new SaveQueue(r,x=>states.push(x),500);q.schedule(s);s.notes[0].title='Latest';q.schedule(s);assert.equal(states.at(-1),'pending');await q.flush();assert.equal(states.at(-1),'saved');assert.equal((await r.load()).notes[0].title,'Latest')
}))
test('failed save preserves pending snapshot for retry',()=>withRepo(async r=>{
 const s=base(),states=[],q=new SaveQueue(r,x=>states.push(x),10000),actual=r.commit.bind(r);r.commit=async()=>{throw Error('full')};q.schedule(s);await assert.rejects(q.flush(),/full/);assert.equal(states.at(-1),'error');r.commit=actual;await q.flush();assert.equal(states.at(-1),'saved');assert.equal((await r.load()).notes[0].title,'Test')
}))
test('asset blobs are separate, deduplicated, and accounted for',()=>withRepo(async r=>{
 const a={id:'asset-1',hash:'hash',name:'a.png',mime:'image/png',size:3,width:10,height:10,blob:new Blob(['abc'],{type:'image/png'}),createdAt:1};await r.putAsset(a);let b=await r.putAsset({...a,id:'asset-2'});assert.equal(b.id,'asset-1');assert.equal(await r.db.assets.count(),1);assert.equal((await r.usage()).bytes,3);assert.equal((await r.usage()).limit,MAX_MEDIA_BYTES);assert.equal(await (await r.getAsset('asset-1')).blob.text(),'abc')
}))
test('signature detection rejects SVG and spoofed extensions',()=>{
 assert.equal(identify(new Uint8Array([137,80,78,71,13,10,26,10])),'image/png');assert.equal(identify(new TextEncoder().encode('GIF89a')),'image/gif');assert.equal(identify(new TextEncoder().encode('<svg>')) ,null);assert.equal(identify(new Uint8Array([255,216,255])),'image/jpeg');assert.equal(safeName('bad:name.png','image/webp'),'badname.webp')
})
test('PNG animation detected by chunk header not text',()=>{const b=new Uint8Array(20);b.set(new TextEncoder().encode('acTL'),12);assert.equal(isAnimatedOther(b,'image/png'),true)})
test('structured projection retains headings, lists, checklist state and media placeholder',()=>{
 const doc={type:'doc',content:[{type:'heading',attrs:{level:2},content:[{type:'text',text:'A'}]},{type:'orderedList',attrs:{start:4},content:[{type:'listItem',content:[{type:'paragraph',content:[{type:'text',text:'Item'}]}]}]},{type:'taskList',content:[{type:'taskItem',attrs:{checked:true},content:[{type:'paragraph',content:[{type:'text',text:'Done'}]}]}]},{type:'kanoImage',attrs:{assetId:'asset-1',name:'Ref.png'}}]};
 assert.equal(markdown(doc),'## A\n\n4. Item\n\n- [x] Done\n\n[Image: Ref.png]');assert.equal(plainText(doc),'A Item Done Ref.png');assert.deepEqual(images(doc),['asset-1'])
})
test('atomic import appends notes and deduplicates matching assets without touching old notes',()=>withRepo(async r=>{
 const s=base();await r.commit(s)
 const asset={id:'old-image',hash:'hash',name:'a.png',mime:'image/png',size:3,width:10,height:10,blob:new Blob(['abc'],{type:'image/png'}),createdAt:1}
 await r.putAsset(asset)
 const imported={...s.notes[0],id:'new-note',title:'Imported',document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:'new-image',name:'a.png',mime:'image/png',width:10,height:10}}]}}
 const next=await r.appendImported({...s,notes:[...s.notes,imported]},['new-note'],[{...asset,id:'new-image'}])
 assert.equal(next.notes[1].document.content[0].attrs.assetId,'old-image')
 assert.equal(await r.db.assets.count(),1);assert.deepEqual((await r.db.notes.get('n')),s.notes[0])
}))
test('atomic import aborts unreferenced asset failure and leaves both tables unchanged',()=>withRepo(async r=>{
 const s=base();await r.commit(s)
 const imported={...s.notes[0],id:'bad',document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:'missing'}}]}}
 const asset={id:'unused',hash:'new',name:'a.png',mime:'image/png',size:3,width:10,height:10,blob:new Blob(['abc']),createdAt:1}
 await assert.rejects(r.appendImported({...s,notes:[...s.notes,imported]},['bad'],[asset]),/reference is missing/)
 assert.equal(await r.db.notes.count(),1);assert.equal(await r.db.assets.count(),0);assert.deepEqual(await r.load(),s)
}))
test('atomic import rejects stale workspace revisions',()=>withRepo(async r=>{
 const s=base();await r.commit(s);const stale=new Repository(r.db.name)
 try{const snapshot=await stale.load();s.notes[0].title='Newer';await r.commit(s)
 const imported={...snapshot.notes[0],id:'new-note',title:'Imported'}
 await assert.rejects(stale.appendImported({...snapshot,notes:[...snapshot.notes,imported]},['new-note'],[]),WorkspaceConflict)
 assert.equal(await r.db.notes.count(),1);assert.equal((await r.load()).notes[0].title,'Newer')
 }finally{stale.close()}
}))
test('live workspace save queue snapshots latest value at flush, without mutating committed state',()=>withRepo(async r=>{
 const s=base(),q=new SaveQueue(r,()=>{},10000);q.scheduleLatest(s);s.notes[0].title='Latest live edit';await q.flush();s.notes[0].title='Later unscheduled';assert.equal((await r.load()).notes[0].title,'Latest live edit')
}))
test('continuous input does not starve local persistence beyond maximum wait',async()=>{
 let saves=0;const repo={commit:async()=>{saves++}},s=base(),q=new SaveQueue(repo,()=>{},300)
 const begin=Date.now(),timer=setInterval(()=>{s.notes[0].title=String(Date.now());q.scheduleLatest(s)},50)
 try{await new Promise(r=>setTimeout(r,1450));assert(saves>0,'bounded autosave should commit during continuous input');assert(Date.now()-begin>=1200)}finally{clearInterval(timer);await q.flush()}
})

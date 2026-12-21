require('fake-indexeddb/auto')
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {Repository,WorkspaceConflict}=require('./generated/repository.js')
const {encodeBackup,decodeBackup,backupSummary}=require('./generated/backup.js')
const {defaults}=require('../src/model.js')
const make=()=>{const workspace=defaults();workspace.settings.onboarding=true;workspace.notes.forEach(n=>n.document={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:n.title}]}]});return {workspace,assets:[],revisions:[]}}
const image=()=>{const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/h2wAAAAASUVORK5CYII=','base64');return {id:'asset-123',hash:'testhash',name:'pixel.png',mime:'image/png',width:1,height:1,size:bytes.length,blob:new Blob([bytes],{type:'image/png'}),createdAt:1}}
const addImage=(s,a=image())=>{s.assets.push(a);s.workspace.notes[0].document.content.push({type:'kanoImage',attrs:{assetId:a.id,name:a.name,mime:a.mime,width:a.width,height:a.height}});return a}
const withRepo=async fn=>{const r=new Repository('backup-test-'+crypto.randomUUID());try{await r.load();await fn(r)}finally{r.close();await r.db.delete()}}
test('backup round trip includes metadata, images, trash, revision records',async()=>{
 const s=make(),a=addImage(s);s.workspace.notes[2].trashed=true;s.workspace.settings.accent='#f08080'
 s.revisions.push({id:'rev-1',noteId:s.workspace.notes[0].id,title:'Earlier',body:'Earlier',createdAt:1,document:s.workspace.notes[0].document})
 const file=await encodeBackup(s),out=(await decodeBackup(file)).snapshot
 assert.deepEqual(out.workspace,s.workspace);assert.deepEqual(out.revisions,s.revisions);assert.deepEqual(await out.assets[0].blob.arrayBuffer(),await a.blob.arrayBuffer());assert.equal(backupSummary(out).images,1)
})
test('manifest checksum rejects altered bytes before any restore',async()=>{const b=new Uint8Array(await (await encodeBackup(make())).arrayBuffer());b[60]^=1;await assert.rejects(decodeBackup(new Blob([b])),/manifest checksum/)})
test('corrupted asset checksum rejects backup',async()=>{const s=make();addImage(s);const b=new Uint8Array(await (await encodeBackup(s)).arrayBuffer());b[b.length-2]^=1;await assert.rejects(decodeBackup(new Blob([b])),/checksum/)})
test('truncated backup rejected',async()=>{const b=await encodeBackup(make());await assert.rejects(decodeBackup(b.slice(0,-1)),/manifest size|truncated/)})
test('wrong file rejected',async()=>{await assert.rejects(decodeBackup(new Blob(['not a Kano backup'.repeat(20)])),/not a Kano backup/)})
test('missing asset reference fails before exporting',async()=>{const s=make();addImage(s);s.assets=[];await assert.rejects(encodeBackup(s),/image reference/)})
test('duplicate note ids rejected',async()=>{const s=make();s.workspace.notes.push(s.workspace.notes[0]);await assert.rejects(encodeBackup(s),/Duplicate notes/)})
test('invalid document structure rejected',async()=>{const s=make();s.workspace.notes[0].document={type:'doc',content:[{type:'invented'}]};await assert.rejects(encodeBackup(s))})
test('unsafe keys in backup rejected',async()=>{const s=make();Object.defineProperty(s.workspace.settings,'__proto__',{value:{polluted:true},enumerable:true});await assert.rejects(encodeBackup(s),/Unsafe backup key/)})
test('workspace swap saves old snapshot and swaps back on undo',()=>withRepo(async r=>{
 const s=make();await r.commit(s.workspace);const a=addImage(s);await r.putAsset(a);await r.commit(s.workspace)
 const next=make();next.workspace.notes[0].title='Imported';await r.replaceSnapshot(next)
 assert.equal((await r.readSnapshot()).workspace.notes.find(n=>n.id===s.workspace.notes[0].id).title,'Imported');assert.equal(await r.db.assets.count(),0);assert.equal((await r.recoveryInfo()).notes,s.workspace.notes.length)
 await r.restoreRecovery();assert.equal((await r.readSnapshot()).workspace.notes.find(n=>n.id===s.workspace.notes[0].id).title,s.workspace.notes[0].title);assert.equal(await r.db.assets.count(),1)
 await r.restoreRecovery();assert.equal((await r.db.notes.get(s.workspace.notes[0].id)).title,'Imported');await r.discardRecovery();assert.equal(await r.recoveryInfo(),null)
}))
test('replace fails atomically when recovery cannot be stored',()=>withRepo(async r=>{
 const s=make();await r.commit(s.workspace);const next=make();next.workspace.notes[0].title='Imported'
 const put=r.db.recovery.put.bind(r.db.recovery);r.db.recovery.put=async()=>{throw Error('Quota exceeded')}
 await assert.rejects(r.replaceSnapshot(next),/Quota exceeded/);r.db.recovery.put=put;assert.equal((await r.db.notes.get(s.workspace.notes[0].id)).title,s.workspace.notes[0].title);assert.equal(await r.recoveryInfo(),null)
}))
test('stale tab cannot restore or clean newer workspace',()=>withRepo(async r=>{
 const s=make();await r.commit(s.workspace);const other=new Repository(r.db.name);try{await other.load();s.workspace.notes[0].title='Newer';await r.commit(s.workspace);await assert.rejects(other.replaceSnapshot(make()),WorkspaceConflict);await assert.rejects(other.cleanupUnused([]),WorkspaceConflict)}finally{other.close()}
}))
test('unused media cleanup protects archived, trashed, revision and recently inserted images',()=>withRepo(async r=>{
 const s=make(),now=Date.now();const a=addImage(s,{...image(),id:'archive-1',hash:'a'});s.workspace.notes[0].archived=true
 const other={...image(),id:'trash-123',hash:'b'},historic={...image(),id:'history-1',hash:'c'},recent={...image(),id:'recent-1',hash:'d',createdAt:now},orphan={...image(),id:'orphan-1',hash:'e'}
 s.workspace.notes[1].trashed=true;s.workspace.notes[1].document.content.push({type:'kanoImage',attrs:{assetId:other.id}})
 await r.commit(s.workspace)
 for(const asset of [a,other,historic,recent,orphan])await r.putAsset(asset)
 await r.db.revisions.put({id:'rev-2',noteId:s.workspace.notes[0].id,title:'old',body:'old',createdAt:1,document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:historic.id}}]}})
 assert.deepEqual((await r.unusedMedia(now)).ids,['orphan-1']);assert.equal(await r.cleanupUnused(['orphan-1','archive-1','trash-123','history-1','recent-1'],now),1);assert.equal(await r.db.assets.count(),4)
}))
test('deduplicated asset is protected by recent-use grace period',()=>withRepo(async r=>{await r.commit(make().workspace);const a=image();await r.putAsset(a);await r.putAsset({...a,id:'other-id'});assert.deepEqual((await r.unusedMedia()).ids,[])}))
test('backup restores exact private note IDs and link marks including historical versions',async()=>{
 const source=make(),[a,b]=source.workspace.notes
 a.document.content[0].content[0].marks=[{type:'noteLink',attrs:{noteId:b.id}}]
 source.revisions.push({id:'private-rev',noteId:a.id,title:a.title,body:a.body,createdAt:1,document:structuredClone(a.document)})
 const out=(await decodeBackup(await encodeBackup(source))).snapshot
 assert.deepEqual(out.workspace.notes[0].document,a.document);assert.deepEqual(out.revisions,source.revisions)
 assert.equal(out.workspace.notes[0].document.content[0].content[0].marks[0].attrs.noteId,out.workspace.notes[1].id)
})

test('museum backup keeps card type and rejects unknown types',async()=>{
 const s=make();s.workspace.notes[0].itemType='card'
 assert.equal((await decodeBackup(await encodeBackup(s))).snapshot.workspace.notes[0].itemType,'card')
 s.workspace.notes[0].itemType='arbitrary';await assert.rejects(encodeBackup(s),/Invalid library item type/)
})
test('Kanvas geometry, outgoing edges and explicit removal round-trip in a full backup',async()=>{
 const {canvasPlacement}=require('./generated/kanvas.js'),s=make(),[a,b,c]=s.workspace.notes
 a.museumCanvas=canvasPlacement(140,-45,450,300,[b.id]);b.museumCanvas=canvasPlacement(-200,170);c.museumCanvas=null
 const decoded=await decodeBackup(await encodeBackup(s)),notes=decoded.snapshot.workspace.notes
 assert.deepEqual(notes[0].museumCanvas,a.museumCanvas);assert.deepEqual(notes[1].museumCanvas,b.museumCanvas);assert.equal(notes[2].museumCanvas,null)
 a.museumCanvas.links=[a.id];await assert.rejects(encodeBackup(s),/Invalid Kanvas/)
})

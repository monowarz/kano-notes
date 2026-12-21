require('fake-indexeddb/auto')
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {Repository}=require('./generated/repository.js')
const {SyncEngine}=require('./generated/sync-engine.js')
const {localEntries,mergeEntries,combine,validateLibrary,DescriptorCache,canonical}=require('./generated/sync-records.js')
const {CloudClient,validateCloudConfig}=require('./generated/cloud.js')
const {defaults}=require('../src/model.js')
const clone=x=>structuredClone(x),id=()=>crypto.randomUUID()
const paragraph=t=>({type:'doc',content:[{type:'paragraph',content:t?[{type:'text',text:t}]:[]}]})
const workspace=()=>{const w=defaults();w.settings.onboarding=true;w.notes=w.notes.slice(0,1);w.notes[0].title='Original';w.notes[0].document=paragraph('Base');w.notes[0].body='Base';w.notes[0].plain='Base';return w}
const snap=w=>({workspace:w,assets:[],revisions:[]})
const note=e=>e.find(x=>x.kind==='note')
const edit=(w,text)=>{w.notes[0].document=paragraph(text);w.notes[0].body=text;w.notes[0].plain=text;w.notes[0].updated=new Date().toISOString()}
const withRepos=async(fn)=>{const a=new Repository('sync-test-'+id()),b=new Repository('sync-test-'+id());try{await a.load();await b.load();await a.commit(workspace());await b.commit(workspace());await fn(a,b)}finally{a.close();b.close();await a.db.delete();await b.db.delete()}}
class MemoryTransport{
 constructor(){this.head=0;this.records=new Map();this.ops=new Map();this.media=new Map();this.loseAck=false;this.fail=false;this.applied=0;this.pushes=0}
 async pull(since){if(this.fail)throw Error('offline');return {head:this.head,changes:[...this.records.values()].filter(e=>e.v>since).map(e=>clone(e.entry))}}
 async push(p){this.pushes++;if(this.fail)throw Error('offline');if(this.ops.has(p.opId))return {ok:true,head:this.ops.get(p.opId)};if(p.head!==this.head)return {ok:false,head:this.head};this.head++;for(const entry of p.changes)this.records.set(entry.key,{v:this.head,entry:clone(entry)});this.ops.set(p.opId,this.head);this.applied++;if(this.loseAck){this.loseAck=false;throw Error('ack lost')}return {ok:true,head:this.head}}
 async upload(hash,blob){this.media.set(hash,blob)}
 async download(hash){if(!this.media.has(hash))throw Error('missing');return this.media.get(hash)}
}
const connect=async(a,b,t)=>{const e=new SyncEngine(a,t,'account');await e.attach('merge',0);assert.equal(await e.cycle(),'synced');const f=new SyncEngine(b,t,'account');await f.attach('cloud',t.head);return [e,f]}
test('new records, independent fields and deterministic conflict copies merge without dropping content',async()=>{
 const w=workspace(),base=await localEntries(snap(w))
 const l=clone(w),r=clone(w);edit(l,'Local');r.notes[0].favorite=false
 const result=await mergeEntries(base,await localEntries(snap(l)),await localEntries(snap(r)));assert.equal(result.conflicts,0);assert.equal(note(result.entries).payload.body,'Local');assert.equal(note(result.entries).payload.favorite,false)
 edit(r,'Remote');const remote=await localEntries(snap(r)),local=await localEntries(snap(l));const c=await mergeEntries(base,local,remote),d=await mergeEntries(base,local,remote);assert.equal(c.conflicts,1);assert.deepEqual(c.entries,d.entries);assert.equal(c.entries.filter(x=>x.kind==='note').length,2);assert(c.entries.some(e=>e.kind==='note'&&e.payload.body==='Local'&&e.payload.title.includes('conflict copy')))
})
test('disjoint notes and archive/trash changes survive three-way merge',async()=>{
 const w=workspace(),base=await localEntries(snap(w));const l=clone(w),r=clone(w)
 l.notes.push({...clone(w.notes[0]),id:'local-note',title:'Local new'})
 r.notes.push({...clone(w.notes[0]),id:'remote-note',title:'Remote new',trashed:true})
 const result=await mergeEntries(base,await localEntries(snap(l)),await localEntries(snap(r)));assert.equal(result.entries.filter(x=>x.kind==='note').length,3);assert(result.entries.some(x=>x.kind==='note'&&x.payload.id==='remote-note'&&x.payload.trashed))
})
test('cloud rejects invalid note references and unsafe keys',async()=>{
 const w=workspace(),records=await localEntries(snap(w));const bad=clone(records);note(bad).payload.space='missing-space';assert.throws(()=>validateLibrary(bad),/missing space/)
 assert.throws(()=>canonical(JSON.parse('{"__proto__":{"bad":true}}')),/Unsafe/)
})
test('cloud config only permits publishable/anon keys and exact secure host',()=>{
 const key='sb_publishable_'+'a'.repeat(30);assert.equal(validateCloudConfig({url:'https://abc.supabase.co/',key}).url,'https://abc.supabase.co')
 for(const url of ['https://abc.supabase.co.evil.com','http://abc.supabase.co','https://abc.supabase.co/path','https://a@abc.supabase.co'])assert.throws(()=>validateCloudConfig({url,key}))
 assert.throws(()=>validateCloudConfig({url:'https://abc.supabase.co',key:'sb_secret_abcdef'}))
 const jwt=role=>'a.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.sig'
 assert.equal(validateCloudConfig({url:'https://abc.supabase.co',key:jwt('anon')}).key,jwt('anon'))
 assert.throws(()=>validateCloudConfig({url:'https://abc.supabase.co',key:jwt('service_role')}))
 assert.throws(()=>validateCloudConfig({url:'http://example.com/__kano_demo',key:'kano-local-demo',demo:true}))
})
test('durable outbox and operation receipt handle lost acknowledgment without duplicate upload',()=>withRepos(async(a)=>{
 const t=new MemoryTransport(),e=new SyncEngine(a,t,'account');await e.attach('merge',0);t.loseAck=true
 await assert.rejects(e.cycle(),/ack lost/);const state=await a.syncState();assert(state.pending);assert.equal(t.applied,1)
 const second=new SyncEngine(a,t,'account');assert.equal(await second.cycle(),'synced');assert.equal(t.applied,1);assert.equal(t.pushes,2);assert.equal((await a.syncState()).pending,null)
}))
test('offline edit and reconnection sync, independent changes and conflict copies persist on both devices',()=>withRepos(async(a,b)=>{
 const t=new MemoryTransport(),[e,f]=await connect(a,b,t)
 const wa=await a.load(),wb=await b.load();edit(wa,'Offline local');wb.notes[0].favorite=false
 t.fail=true;await a.commit(wa);await assert.rejects(e.cycle(),/offline/);assert.equal((await a.readSnapshot()).workspace.notes[0].body,'Offline local')
 t.fail=false;await b.commit(wb);await f.cycle();await e.cycle();await f.cycle()
 assert.equal((await b.readSnapshot()).workspace.notes[0].body,'Offline local');assert.equal((await a.readSnapshot()).workspace.notes[0].favorite,false)
 const one=await a.load(),two=await b.load();edit(one,'Alpha');edit(two,'Beta');await a.commit(one);await b.commit(two);await e.cycle();await f.cycle();await e.cycle()
 const notes=(await a.readSnapshot()).workspace.notes;assert.equal(notes.length,2);assert(notes.some(n=>n.body==='Alpha'));assert(notes.some(n=>n.body==='Beta'));assert(notes.some(n=>n.title.includes('conflict copy')));assert.equal((await b.readSnapshot()).workspace.notes.length,2)
}))
test('cloud replacement preserves prior local workspace recovery point and device settings',()=>withRepos(async(a,b)=>{
 const t=new MemoryTransport(),e=new SyncEngine(a,t,'account');await e.attach('merge',0);await e.cycle()
 const w=await b.load();w.notes[0].title='Only local';w.settings.accent='#de3377';await b.commit(w)
 const f=new SyncEngine(b,t,'account');await f.attach('cloud',t.head)
 assert.equal((await b.readSnapshot()).workspace.notes[0].title,'Original');assert.equal((await b.readSnapshot()).workspace.settings.accent,'#de3377')
 await b.restoreRecovery();assert.equal((await b.readSnapshot()).workspace.notes[0].title,'Only local');assert.equal((await b.syncState()).attached,false)
}))
test('attach refuses cloud head changed after review',()=>withRepos(async(a,b)=>{const t=new MemoryTransport(),e=new SyncEngine(a,t,'account');await e.attach('merge',0);await e.cycle();const f=new SyncEngine(b,t,'account');await assert.rejects(f.attach('cloud',0),/changed since review/);assert.equal(await b.recoveryInfo(),null)}))
test('sync pause is durable and different account cannot use old baseline',()=>withRepos(async(a)=>{const t=new MemoryTransport(),e=new SyncEngine(a,t,'account');await e.attach('merge',0);const state=await a.syncState();await a.writeSyncState({...state,paused:true},state.rev);assert.equal(await e.cycle(),'paused');assert.equal(t.head,0);assert.equal(await new SyncEngine(a,t,'other').cycle(),'unattached')}))
test('media sync transfers blob bytes with verified digest and rejects corrupt remote blob',()=>withRepos(async(a,b)=>{
 const w=await a.load(),bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/h2wAAAAASUVORK5CYII=','base64'),blob=new Blob([bytes],{type:'image/png'})
 const asset={id:'asset-test-abc',hash:'legacy',name:'pixel.png',mime:'image/png',width:1,height:1,size:blob.size,blob,createdAt:1}
 w.notes[0].document.content.push({type:'kanoImage',attrs:{assetId:asset.id,name:asset.name,mime:asset.mime,width:1,height:1}});await a.putAsset(asset);await a.commit(w)
 const t=new MemoryTransport(),e=new SyncEngine(a,t,'account');await e.attach('merge',0);await e.cycle()
 const [key,orig]=[...t.media.entries()][0];t.media.set(key,new Blob([Buffer.alloc(bytes.length)],{type:'image/png'}))
 const f=new SyncEngine(b,t,'account');await assert.rejects(f.attach('cloud',t.head),/damaged backup image|checksum/);assert.equal(await b.db.assets.count(),0);assert.equal(await b.recoveryInfo(),null)
 t.media.set(key,orig);await f.attach('cloud',t.head);assert.deepEqual(await (await b.getAsset(asset.id)).blob.arrayBuffer(),await blob.arrayBuffer())
}))
test('permanent deletion wins against concurrent offline edits, clears history, and does not resurrect on sync',()=>withRepos(async(a,b)=>{
 const t=new MemoryTransport(),[e,f]=await connect(a,b,t)
 const one=await a.load(),two=await b.load(),id=one.notes[0].id
 edit(one,'Checkpoint before deleting');await a.commit(one)
 const n=one.notes[0];Object.assign(n,{deleted:true,trashed:true,archived:false,title:'',body:'',plain:'',document:{type:'doc',content:[{type:'paragraph'}]},space:'inbox',favorite:false,daily:null,tags:[]})
 await a.commit(one);assert.equal((await a.listRevisions(id)).length,0)
 edit(two,'Stale offline writing');await b.commit(two);await e.cycle();await f.cycle();await e.cycle()
 for(const repo of [a,b]){const w=await repo.load();assert.equal(w.notes.length,1);assert.equal(w.notes[0].deleted,true);assert.equal(w.notes[0].body,'');assert.equal((await repo.listRevisions(id)).length,0)}
 assert.equal(note([...t.records.values()].map(x=>x.entry)).payload.deleted,true)
}))
test('space deletion is irreversible and concurrent moves into deleted space resolve to Inbox',async()=>{
 const w=workspace(),base=await localEntries(snap(w)),l=clone(w),r=clone(w),id=w.spaces[0].id
 Object.assign(l.spaces.find(x=>x.id===id),{deleted:true,name:'Deleted space',color:'#808080'})
 l.notes[0].space='inbox';r.notes[0].space=id;edit(r,'Another device edit')
 const result=await mergeEntries(base,await localEntries(snap(l)),await localEntries(snap(r)))
 assert.equal(result.entries.find(e=>e.key==='space:'+id).payload.deleted,true)
 assert.equal(note(result.entries).payload.space,'inbox');assert.equal(note(result.entries).payload.body,'Another device edit')
})
test('two devices independently deleting the same note converge to the cloud marker',async()=>{
 const w=workspace(),base=await localEntries(snap(w)),l=clone(w),r=clone(w)
 l.notes[0].deleted=true;r.notes[0].deleted=true;l.notes[0].updated='2026-12-17T11:00:00Z';r.notes[0].updated='2026-12-17T10:00:00Z'
 const result=await mergeEntries(base,await localEntries(snap(l)),await localEntries(snap(r)))
 assert.equal(note(result.entries).payload.updated,r.notes[0].updated)
})
test('stale pending write from older client is rejected then recovered using cloud tombstones',()=>withRepos(async(a,b)=>{
 const t=new MemoryTransport(),[e,f]=await connect(a,b,t)
 const one=await a.load(),two=await b.load(),id=one.notes[0].id
 Object.assign(one.notes[0],{deleted:true,trashed:true,title:'',body:'',plain:'',document:{type:'doc',content:[{type:'paragraph'}]},space:'inbox',tags:[],favorite:false,archived:false,daily:null})
 await a.commit(one);await e.cycle()
 // Simulate old-client sync state that had stripped deletion marker and queued a stale write.
 const state=await b.syncState();const remote=await t.pull(0);const stripped=remote.changes.map(x=>x.kind==='note'?{...x,payload:{...x.payload,deleted:undefined}}:x)
 edit(two,'Stale old client');await b.commit(two);const oldChanges=await localEntries(snap(two)),stale=note(oldChanges)
 await b.writeSyncState({...state,head:remote.head,base:stripped,pending:{head:remote.head,opId:crypto.randomUUID(),changes:[stale]}},state.rev)
 const push=t.push.bind(t);t.push=async p=>{if(p.changes.some(e=>e.kind==='note'&&e.payload.deleted!==true&&t.records.get(e.key)?.entry.payload.deleted===true))throw Object.assign(Error('Deleted record cannot be restored'),{code:'deleted-record'});return push(p)}
 assert.equal(await f.cycle(),'synced');assert.equal((await b.load()).notes.find(n=>n.id===id).deleted,true)
}))

test('museum cards have stable identity, validate type, and merge conversion independently of content',async()=>{
 const w=workspace();w.notes[0].itemType='card';const base=await localEntries(snap(w))
 assert.equal(note(base).payload.itemType,'card')
 const invalid=clone(base);note(invalid).payload.itemType='unknown';assert.throws(()=>validateLibrary(invalid),/Invalid library item type/)
 const daily=clone(base);note(daily).payload.daily='2026-12-20';assert.throws(()=>validateLibrary(daily),/Invalid library item type/)
 const l=clone(w),r=clone(w);l.notes[0].itemType='document';edit(r,'Concurrent reflection')
 const merged=await mergeEntries(base,await localEntries(snap(l)),await localEntries(snap(r)))
 assert.equal(merged.conflicts,0);assert.equal(note(merged.entries).payload.id,w.notes[0].id)
 assert.equal(note(merged.entries).payload.itemType,'document');assert.equal(note(merged.entries).payload.body,'Concurrent reflection')
 const dead=clone(w);dead.notes[0].deleted=true;const tomb=await localEntries(snap(dead));assert.equal(note(tomb).payload.itemType,undefined)
 const deleted=await mergeEntries(base,await localEntries(snap(r)),tomb);assert.equal(note(deleted.entries).payload.deleted,true)
})

test('upgrading old baseline fetches existing card types without losing offline edits',()=>withRepos(async(a)=>{
 const t=new MemoryTransport(),w=workspace();w.notes[0].itemType='card';const full=await localEntries(snap(w));await t.push({head:0,opId:'seed',changes:full})
 // An old reader knows the document, but dropped the unknown card marker.
 const old=workspace(),oldBase=await localEntries(snap(old));await a.commit(old)
 const revision=(await a.readSyncSnapshot()).revision
 await a.writeSyncState({id:'sync',rev:0,binding:'account',head:1,base:oldBase,pending:null,attached:true,paused:false,confirmedLocalRevision:revision},0,revision)
 const local=await a.load();edit(local,'Offline thought from old app');await a.commit(local)
 const e=new SyncEngine(a,t,'account');assert.equal(await e.cycle(),'synced')
 assert.equal((await a.load()).notes[0].itemType,'card');assert.equal((await a.load()).notes[0].body,'Offline thought from old app')
 assert.equal((await a.syncState()).museumTypesVersion,1)
 assert.equal(t.records.get('note:'+w.notes[0].id).entry.payload.itemType,'card')
}))

test('2.1 upgrade pulls full collection/emoji metadata without losing older offline edits',()=>withRepos(async(a)=>{
 const t=new MemoryTransport(),w=workspace();w.notes[0].museumCollection='knotes';w.spaces[0].museumEmoji='🌱';const full=await localEntries(snap(w));await t.push({head:0,opId:'seed',changes:full})
 const old=workspace(),oldBase=await localEntries(snap(old));await a.commit(old);const revision=(await a.readSyncSnapshot()).revision
 await a.writeSyncState({id:'sync',rev:0,binding:'account',head:1,base:oldBase,pending:null,attached:true,paused:false,confirmedLocalRevision:revision,museumTypesVersion:1,museumSourcesVersion:1,museumCurationVersion:1,museumTablesVersion:1},0,revision)
 const local=await a.load();edit(local,'Retained offline writing');await a.commit(local)
 const e=new SyncEngine(a,t,'account');assert.equal(await e.cycle(),'synced')
 const upgraded=await a.load();assert.equal(upgraded.notes[0].museumCollection,'knotes');assert.equal(upgraded.notes[0].body,'Retained offline writing');assert.equal(upgraded.spaces[0].museumEmoji,'🌱')
 assert.equal((await a.syncState()).museumCollectionsVersion,1);assert.equal(t.records.get('note:'+w.notes[0].id).entry.payload.museumCollection,'knotes')
}))

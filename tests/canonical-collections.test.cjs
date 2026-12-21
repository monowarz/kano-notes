const {test}=require('node:test'),a=require('node:assert/strict'),M=require('../src/model.js')
const {localEntries,mergeEntries,validateEntry}=require('./generated/sync-records.js')
const {encodeBackup,decodeBackup}=require('./generated/backup.js'),{exportNotePackage,importNoteFiles}=require('./generated/transfer.js')
const w=()=>{const x=M.defaults();for(const n of x.notes){n.document={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:n.title}]}]};n.plain=n.body=n.title}return x}
const snap=workspace=>({workspace,assets:[],revisions:[]})
test('canonical K-notes, Library, global search and Space membership are distinct',()=>{
 const x=w(),legacy=x.notes[0],n=M.create(x,'inbox',{title:'Separate private note',museumCollection:'knotes'}),doc=M.create(x,'inbox',{title:'Separate doc',museumCollection:'library'}),daily=M.daily(x);
 a(M.filtered(x,'all').includes(legacy));a(M.filtered(x,'all').includes(doc));a(!M.filtered(x,'all').includes(n));a(!M.filtered(x,'all').includes(daily))
 a(M.filtered(x,'knotes').includes(n));a(M.filtered(x,'knotes').includes(daily));a(!M.filtered(x,'knotes').includes(doc));a(M.search(x,'Separate').includes(n))
 M.addSpace(x,n,'creative');a(M.filtered(x,'space:creative').includes(n));a(!M.filtered(x,'all').includes(n));a.equal(M.collection(n),'knotes')
 M.update(n,{favorite:true});a(M.filtered(x,'knotes-favorites').includes(n));M.update(n,{museumCollection:'library'});a(M.filtered(x,'all').includes(n));a(!M.filtered(x,'knotes').includes(n));a(M.inSpace(x,n,'creative'))
})
test('backup, portable archive and sync preserve ownership and emoji; invalid fields rejected',async()=>{
 const x=w(),n=x.notes[0];n.museumCollection='knotes';x.spaces[0].museumEmoji='🎬'
 const backup=(await decodeBackup(await encodeBackup(snap(x)))).snapshot.workspace;a.equal(backup.notes[0].museumCollection,'knotes');a.equal(backup.spaces[0].museumEmoji,'🎬')
 const out=await exportNotePackage([n],[],x,'markdown'),inbound=await importNoteFiles([new File([out.blob],'items.zip')]);a.equal(inbound.notes[0].museumCollection,'knotes')
 const entries=await localEntries(snap(x)),note=entries.find(e=>e.key==='note:'+n.id),space=entries.find(e=>e.key==='space:'+x.spaces[0].id)
 a.equal(note.payload.museumCollection,'knotes');a.equal(space.payload.museumEmoji,'🎬')
 a.throws(()=>validateEntry({...note,payload:{...note.payload,museumCollection:'bad'}}));a.throws(()=>validateEntry({...note,payload:{...note.payload,itemType:'card'}}));a.throws(()=>validateEntry({...space,payload:{...space.payload,museumEmoji:'<script>'}}))
 const tomb=validateEntry({...note,payload:{...note.payload,deleted:true}});a.equal(tomb.payload.museumCollection,undefined)
 const l=structuredClone(x),r=structuredClone(x);l.notes[0].museumCollection='library';r.notes[0].title='Concurrent edit';l.spaces[0].museumEmoji='🌱';r.spaces[0].name='Renamed'
 const merged=await mergeEntries(entries,await localEntries(snap(l)),await localEntries(snap(r)));const nn=merged.entries.find(e=>e.key===note.key).payload,ss=merged.entries.find(e=>e.key===space.key).payload
 a.equal(nn.museumCollection,'library');a.equal(nn.title,'Concurrent edit');a.equal(ss.museumEmoji,'🌱');a.equal(ss.name,'Renamed')
})
test('Kanvas collection sessions and colors are separate, backed up and synced',async()=>{
 const x=w(),n=x.notes[0];n.museumCollection='kanvas';n.museumColor='#f4dfa1';n.museumCanvas={version:1,x:0,y:0,w:300,h:220,links:[]};
 const session=M.create(x,'inbox',{title:'Saved arrangement',museumCollection:'kanvas',museumSession:{version:1,emoji:'🧩',items:[{id:n.id,placement:n.museumCanvas}]},document:{type:'doc',content:[{type:'paragraph'}]},plain:''})
 a(M.filtered(x,'klibrary').includes(n));a(M.filtered(x,'klibrary').includes(session));a(!M.filtered(x,'all').includes(n));a(M.search(x,n.title).includes(n))
 const backup=(await decodeBackup(await encodeBackup(snap(x)))).snapshot.workspace;a.deepEqual(backup.notes.find(z=>z.id===session.id).museumSession,session.museumSession)
 const entries=await localEntries(snap(x)),entry=entries.find(e=>e.key==='note:'+session.id);a.deepEqual(entry.payload.museumSession,session.museumSession);a.throws(()=>validateEntry({...entry,payload:{...entry.payload,museumCollection:'library'}}));a.throws(()=>validateEntry({...entry,payload:{...entry.payload,museumColor:'url(evil)'}}));
})

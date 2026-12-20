const {test}=require('node:test'),a=require('node:assert/strict'),M=require('../src/model.js')
const C=require('./generated/curation.js'),{localEntries,mergeEntries,validateEntry}=require('./generated/sync-records.js')
const {encodeBackup,decodeBackup}=require('./generated/backup.js'),{exportNotePackage,importNoteFiles}=require('./generated/transfer.js')
const workspace=()=>{const w=M.defaults();w.notes=w.notes.slice(0,2);for(const n of w.notes){n.document={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:n.title}]}]};n.body=n.plain=n.title}return w}
const snap=w=>({workspace:w,assets:[],revisions:[]})
const related=(targetId,context='One thought')=>({targetId,kind:'related',context})
test('single item in multiple spaces, search, removal, and primary movement',()=>{
 const w=workspace(),n=w.notes[0];w.spaces.push({id:'child',name:'Subspace',color:'#123456',museumParent:'personal'})
 a(M.addSpace(w,n,'child'));a(M.addSpace(w,n,'personal'));a(!M.addSpace(w,n,'child'))
 a.equal(M.filtered(w,'all').filter(x=>x.id===n.id).length,1);a(M.filtered(w,'space:child').includes(n));a(M.search(w,'Subspace').includes(n))
 a.equal(M.spaceLabel(w,'child'),'Personal / Subspace');a(!M.canParent(w,'personal','child'))
 Object.assign(n,M.removeSpace(w,n,'creative'));a.equal(n.space,'child');a.deepEqual(n.museumSpaceIds,['personal'])
 Object.assign(n,M.moveSpace(w,n,'inbox'));a.equal(n.space,'inbox');a(M.inSpace(w,n,'personal'))
})
test('validation rejects malformed, oversized, duplicate and self references',()=>{
 a(C.validMemberships(['personal']));a(!C.validMemberships(['inbox']));a(!C.validMemberships(['a','a']));a(!C.validMemberships(Array.from({length:33},(_,i)=>'s'+i)))
 a(C.validConnections([related('b')],'a'));a(!C.validConnections([related('a')],'a'));a(!C.validConnections([related('b'),related('b')],'a'));a(!C.validConnections([{targetId:'b',kind:'arbitrary'}],'a'))
 a(!C.validParent('a','a'));a(C.validParent(null,'a'))
})
test('curation merges disjoint changes and deterministically cuts parent cycles',async()=>{
 const w=workspace(),n=w.notes[0];n.museumSpaceIds=[];n.museumConnections=[];const l=structuredClone(w),r=structuredClone(w)
 l.notes[0].museumSpaceIds=['personal'];r.notes[0].museumSpaceIds=['university'];l.notes[0].museumConnections=[related('weekly-list')];r.notes[0].museumConnections=[related('other')]
 l.spaces[0].museumParent='university';r.spaces[1].museumParent='personal'
 const res=await mergeEntries(...await Promise.all([w,l,r].map(x=>localEntries(snap(x)))))
 const merged=res.entries.find(x=>x.key==='note:'+n.id).payload
 a.equal(res.conflicts,0);a.deepEqual(new Set(merged.museumSpaceIds),new Set(['personal','university']));a.equal(merged.museumConnections.length,2)
 a.equal(res.entries.find(x=>x.key==='space:university').payload.museumParent,null)
})
test('deleting primary promotes available membership; deleted metadata scrubbed',async()=>{
 const w=workspace();w.notes[0].museumSpaceIds=['personal'];w.notes[0].museumConnections=[related('weekly-list')]
 const l=structuredClone(w);l.spaces.find(x=>x.id==='creative').deleted=true
 const merged=await mergeEntries(...await Promise.all([w,l,w].map(x=>localEntries(snap(x)))))
 const n=merged.entries.find(x=>x.key==='note:'+w.notes[0].id).payload
 a.equal(n.space,'personal');a.deepEqual(n.museumSpaceIds,[])
 const tomb=validateEntry({kind:'note',key:'note:'+n.id,payload:{...n,deleted:true}})
 a.equal(tomb.payload.museumConnections,undefined);a.equal(tomb.payload.museumSpaceIds,undefined)
})
test('observed membership and relationship removal wins over stale edits',()=>{
 a.deepEqual(C.mergeMemberships(['a','b'],['b','c'],['a','b','d']),['b','d','c'])
 a.deepEqual(C.mergeConnections([related('b')],[],[related('b','changed'),related('c')]),[related('c')])
})
test('backup keeps hierarchy and relationships, portable ZIP remaps target IDs',async()=>{
 const w=workspace();w.spaces[0].museumParent='creative';w.notes[0].museumSpaceIds=['personal'];w.notes[0].museumConnections=[related(w.notes[1].id)]
 const {snapshot:b}=await decodeBackup(await encodeBackup(snap(w)));a.deepEqual(b.workspace.notes[0].museumConnections,w.notes[0].museumConnections);a.deepEqual(b.workspace.spaces,w.spaces)
 for(const format of ['markdown']){const z=await exportNotePackage(w.notes,[],w,format);const r=await importNoteFiles([new File([z.blob],'notes.zip')]);a.equal(r.notes[0].museumConnections[0].targetId,r.notes[1].importId);a.notEqual(r.notes[1].importId,w.notes[1].id)}
})

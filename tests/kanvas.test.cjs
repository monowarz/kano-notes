const {test}=require('node:test'),assert=require('node:assert/strict')
const {canvasPlacement,validCanvas,mergeCanvas}=require('./generated/kanvas.js')
const {mergeEntries,validateEntry}=require('./generated/sync-records.js')
const p=(x=0,y=0,links=[])=>canvasPlacement(x,y,300,220,links)
test('Kanvas accepts exact bounded placements and explicit removal',()=>{
 assert(validCanvas(p(),'a'));assert(validCanvas(null,'a'));assert(validCanvas(undefined,'a'))
 for(const bad of [{...p(),x:Infinity},{...p(),w:20},{...p(),x:1.3},{...p(),links:['a']},{...p(),links:['b','b']},{...p(),links:['https://bad']},{...p(),extra:true}])assert(!validCanvas(bad,'a'))
 assert.equal(canvasPlacement(2e9,0).x,1000000)
})
test('Kanvas merge combines independent moves and links and preserves older-client placements',()=>{
 const base=p(0,0,['b']),left=p(50,30,['b']),right=p(0,0,['b','c'])
 assert.deepEqual(mergeCanvas(base,left,right),p(50,30,['b','c']))
 assert.deepEqual(mergeCanvas(base,undefined,right),right)
 assert.equal(mergeCanvas(base,null,right),null)
 assert.deepEqual(mergeCanvas(base,p(0,0,[]),right),p(0,0,['c']))
})
const note=(placement,title='A')=>({kind:'note',key:'note:a',payload:{id:'a',title,body:'',plain:'',document:{type:'doc',content:[{type:'paragraph'}]},created:'2026-01-01T00:00:00Z',updated:'2026-01-01T00:00:00Z',space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null,...(placement===undefined?{}:{museumCanvas:placement})}})
test('sync whitelist persists geometry; no duplicate note when movement and content are concurrent',async()=>{
 const base=note(p()),left=note(p(200,100)),right=note(p(),'Edited')
 assert.deepEqual(validateEntry(left).payload.museumCanvas,p(200,100))
 const merged=await mergeEntries([base],[left],[right])
 assert.equal(merged.conflicts,0);assert.equal(merged.entries.length,1);assert.equal(merged.entries[0].payload.title,'Edited');assert.deepEqual(merged.entries[0].payload.museumCanvas,p(200,100))
 const older=await mergeEntries([base],[note(undefined,'Changed')],[base]);assert.deepEqual(older.entries[0].payload.museumCanvas,p())
})
test('deletion removes placement, malformed metadata rejected, explicit null syncs',async()=>{
 assert.throws(()=>validateEntry(note({...p(),links:['a']})),/Kanvas/)
 assert.equal(validateEntry({...note(p()),payload:{...note(p()).payload,deleted:true}}).payload.museumCanvas,undefined)
 const merged=await mergeEntries([note(p())],[note(null)],[note(p(80,0))]);assert.equal(merged.entries[0].payload.museumCanvas,null)
})

test('native Kanvas decor is validated, survives older-client writes and is removed from tombstones',async()=>{
 const decor={version:1,kind:'line',fontSize:24,align:'left',bold:false,italic:false,color:null,fill:null,stroke:2,dash:false,arrow:'end',direction:'diagonal'}
 const base=note(p());base.payload.museumCollection='kanvas';base.payload.museumCanvasDecor=decor
 assert.deepEqual(validateEntry(base).payload.museumCanvasDecor,decor)
 for(const bad of [{...decor,stroke:50},{...decor,color:'url(malicious)'},{...decor,kind:'script'},{...decor,fontSize:100},{...decor,other:true}]){
  assert.throws(()=>validateEntry({...base,payload:{...base.payload,museumCanvasDecor:bad}}),/canonical collection/)
 }
 assert.throws(()=>validateEntry({...base,payload:{...base.payload,museumCollection:'library'}}),/canonical collection/)
 const old=note(p(50,0),'Older client');old.payload.museumCollection='kanvas'
 const merged=await mergeEntries([base],[old],[base]);assert.deepEqual(merged.entries[0].payload.museumCanvasDecor,decor)
 assert.equal(validateEntry({...base,payload:{...base.payload,deleted:true}}).payload.museumCanvasDecor,undefined)
})

// Opt-in production SQL/policy test. Dedicated project + TWO EMPTY disposable accounts only.
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const {CloudClient}=require('./generated/cloud.js'),{GuestShare,newShareToken,shareTokenHash}=require('./generated/share.js')
;(async()=>{
 const env=process.env
 if(env.KANO_ALLOW_LIVE_TEST!=='YES')throw Error('Set KANO_ALLOW_LIVE_TEST=YES only for TWO EMPTY disposable test accounts.')
 for(const key of ['KANO_PROJECT_URL','KANO_PUBLIC_KEY','KANO_TEST_EMAIL_A','KANO_TEST_PASSWORD_A','KANO_TEST_EMAIL_B','KANO_TEST_PASSWORD_B'])if(!env[key])throw Error('Missing '+key)
 const config={url:env.KANO_PROJECT_URL,key:env.KANO_PUBLIC_KEY},a=new CloudClient(config),b=new CloudClient(config)
 await a.signIn(env.KANO_TEST_EMAIL_A,env.KANO_TEST_PASSWORD_A);await b.signIn(env.KANO_TEST_EMAIL_B,env.KANO_TEST_PASSWORD_B)
 assert.notEqual(a.session.user.id,b.session.user.id)
 assert.deepEqual(await a.pull(0),{head:0,changes:[]});assert.deepEqual(await b.pull(0),{head:0,changes:[]})
 const id=crypto.randomUUID(),hiddenId=crypto.randomUUID(),now=new Date().toISOString(),doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Harmless test note'}]}]}
 const mk=(id,title)=>({kind:'note',key:'note:'+id,payload:{id,title,document:doc,body:'Harmless test note',plain:'Harmless test note',created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null}})
 const target=mk(id,'Shared test'),hidden=mk(hiddenId,'Private test')
 assert.deepEqual(await a.push({opId:crypto.randomUUID(),head:0,changes:[target,hidden]}),{ok:true,head:1})
 const ownerStatus=()=>a.shareOwner('kano_share_status',{p_note_id:id})
 const link=async(permission)=>{const status=await ownerStatus(),token=newShareToken(),result=await a.shareOwner('kano_share_create',{p_note_id:id,p_expected:status.version,p_hash:await shareTokenHash(token),p_permission:permission,p_days:1});assert(result.ok);return {token,guest:new GuestShare(config,token)}}
 const read=await link('read'),n=await read.guest.read();assert.equal(n?.title,'Shared test');assert.deepEqual(Object.keys(n).sort(),['document','expiresAt','permission','title','version'])
 assert.equal((await read.guest.write(n.version,'Denied',doc)).reason,'readonly')
 assert.equal((await b.shareOwner('kano_share_status',{p_note_id:id})).exists,false)
 assert.deepEqual(await b.shareOwner('kano_share_list',{}),[]);await b.shareOwner('kano_share_revoke',{p_note_id:id});assert(await read.guest.read())
 assert.deepEqual(await b.pull(0),{head:0,changes:[]})
 for(const table of ['kano_share_links','kano_sync_records']){
  const denied=await fetch(config.url+'/rest/v1/'+table+'?select=*',{headers:{apikey:config.key,Authorization:'Bearer '+b.session.access_token}})
  assert(!denied.ok,'Direct table access must be denied: '+table)
 }
 const anon=await fetch(config.url+'/rest/v1/rpc/kano_share_list',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:'{}'});assert(!anon.ok)
 const edit=await link('edit');assert.equal(await read.guest.read(),null)
 const original=await edit.guest.read(),next={type:'doc',content:[{type:'heading',attrs:{level:2},content:[{type:'text',text:'Heading'}]},{type:'paragraph',content:[{type:'text',text:'Bold',marks:[{type:'bold'}]}]},{type:'orderedList',attrs:{start:1,type:null},content:[{type:'listItem',content:[{type:'paragraph',content:[{type:'text',text:'Item'}]}]}]},{type:'taskList',content:[{type:'taskItem',attrs:{checked:true},content:[{type:'paragraph',content:[{type:'text',text:'Task'}]}]}]}]}
 const written=await edit.guest.write(original.version,'Guest edited',next);assert(written.ok);assert.equal((await edit.guest.write(original.version,'Stale edit',doc)).reason,'conflict')
 assert.equal((await edit.guest.write(original.version,'Guest edited',next)).note.version,written.note.version)
 const changes=(await a.pull(1)).changes;assert.equal(changes.length,1);assert.equal(changes[0].key,target.key);assert.equal(changes[0].payload.title,'Guest edited');assert.deepEqual(changes[0].payload.tags,[])
 const illegal=await fetch(config.url+'/rest/v1/rpc/kano_share_write',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({p_token:edit.token,p_expected:written.note.version,p_title:'Invalid',p_document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:'private-test'}}]},p_body:'',p_plain:''})})
 assert(!illegal.ok,'Server rejects malformed image-bearing guest document')
 await a.shareOwner('kano_share_revoke',{p_note_id:id});assert.equal(await edit.guest.read(),null)
 assert.equal((await edit.guest.write(written.note.version,'No access',next)).reason,'unavailable')
 const archivedLink=await link('read'),remote=await a.pull(0),current=remote.changes.find(x=>x.key===target.key)
 current.payload.archived=true;assert((await a.push({opId:crypto.randomUUID(),head:remote.head,changes:[current]})).ok);assert.equal(await archivedLink.guest.read(),null)
 const again=await a.pull(0),restore=again.changes.find(x=>x.key===target.key);restore.payload.archived=false;assert((await a.push({opId:crypto.randomUUID(),head:again.head,changes:[restore]})).ok);assert.equal(await archivedLink.guest.read(),null)
 assert.deepEqual(await a.shareOwner('kano_share_list',{}),[])
 await a.signOut();await b.signOut()
 console.log('PASS live SQL: scoped read/edit, direct table denial, cross-account isolation, format acceptance, CAS conflict, idempotence, read-only denial, rotation, revocation, archive/restore denial; disposable notes remain.')
})().catch(e=>{console.error('Live share check failed:',e.message);process.exitCode=1})

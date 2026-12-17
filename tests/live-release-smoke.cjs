// Opt-in full cloud integration test. THREE EMPTY disposable accounts only; leaves harmless test notes.
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const {CloudClient,validateCloudConfig}=require('./generated/cloud.js'),{CollaborationClient}=require('./generated/collaboration.js')
const {GuestShare,newShareToken,shareTokenHash}=require('./generated/share.js'),{digest}=require('./generated/sync-records.js')
;(async()=>{
 const env=process.env
 if(env.KANO_ALLOW_LIVE_TEST!=='YES')throw Error('Set KANO_ALLOW_LIVE_TEST=YES only for THREE EMPTY disposable accounts.')
 for(const k of ['KANO_PROJECT_URL','KANO_PUBLIC_KEY',...['A','B','C'].flatMap(s=>['KANO_TEST_EMAIL_'+s,'KANO_TEST_PASSWORD_'+s])])if(!env[k])throw Error('Missing '+k)
 const config=validateCloudConfig({url:env.KANO_PROJECT_URL,key:env.KANO_PUBLIC_KEY})
 const clients=[]
 for(const s of ['A','B','C']){const c=new CloudClient(config);await c.signIn(env['KANO_TEST_EMAIL_'+s],env['KANO_TEST_PASSWORD_'+s]);assert.deepEqual(await c.pull(0),{head:0,changes:[]});clients.push(c)}
 const [a,b,c]=clients;assert.equal(new Set(clients.map(x=>x.session.user.id)).size,3)
 const doc=t=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:t}]}]})
 const now=new Date().toISOString(),id=crypto.randomUUID(),hidden=crypto.randomUUID()
 const mk=(id,title)=>({kind:'note',key:'note:'+id,payload:{id,title,document:doc('Test'),body:'Test',plain:'Test',created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null}})
 const png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/h2wAAAAASUVORK5CYII=','base64')],{type:'image/png'})
 const hash=await digest(png),assetId=crypto.randomUUID(),noteId=crypto.randomUUID()
 await a.upload(hash,png)
 const asset={kind:'asset',key:'asset:'+assetId,payload:{id:assetId,hash,name:'verification.png',mime:'image/png',width:1,height:1,size:png.size,createdAt:Date.now()}}
 const note={kind:'note',key:'note:'+noteId,payload:{id:noteId,title:'Kano isolated integration test',body:'Test',plain:'Test',created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test'}]},{type:'kanoImage',attrs:{assetId,name:'verification.png',mime:'image/png',width:1,height:1}}]}}}

 const guestId=crypto.randomUUID(),guestHiddenId=crypto.randomUUID()
 const push={opId:crypto.randomUUID(),head:0,changes:[asset,note,mk(id,'Shared test'),mk(hidden,'Private test'),mk(guestId,'Shared test'),mk(guestHiddenId,'Private test')]}
 assert.deepEqual(await a.push(push),{ok:true,head:1});assert.deepEqual(await a.push(push),{ok:true,head:1})
 assert.equal((await a.pull(0)).changes.length,6);assert.equal((await a.pull(1)).changes.length,0)
 assert.equal(await digest(await a.download(hash,'image/png',png.size)),hash)
 assert.deepEqual(await b.pull(0),{head:0,changes:[]})
 const cross=await fetch(config.url+'/storage/v1/object/authenticated/kano-media/'+a.session.user.id+'/'+hash,{headers:{apikey:config.key,Authorization:'Bearer '+b.session.access_token}})
 assert(!cross.ok,'Cross-account media access must be denied')
 const direct=await fetch(config.url+'/rest/v1/kano_sync_records?select=*',{headers:{apikey:config.key,Authorization:'Bearer '+b.session.access_token}})
 assert(!direct.ok,'Direct record access must be denied')
 const anon=await fetch(config.url+'/rest/v1/rpc/kano_sync_pull',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:'{"p_since":0}'})
 assert(!anon.ok,'Anonymous pull must be denied')

 const crossWrite=await fetch(config.url+'/storage/v1/object/kano-media/'+a.session.user.id+'/'+crypto.randomBytes(32).toString('hex'),{method:'POST',headers:{apikey:config.key,Authorization:'Bearer '+b.session.access_token,'Content-Type':'image/png','x-upsert':'false'},body:png})
 assert(!crossWrite.ok,'Cross-account media insert must be denied')
 const publicMedia=await fetch(config.url+'/storage/v1/object/public/kano-media/'+a.session.user.id+'/'+hash,{headers:{apikey:config.key}})
 assert(!publicMedia.ok,'Public media read must be denied')
 console.log('PASS live account sync, media integrity, private storage, idempotence, isolation')
 {
 const id=guestId,target=mk(id,'Shared test'),doc=target.payload.document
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
 console.log('PASS live guest links and share authorization')
 }
 const collabBaseline=(await a.pull(0)).head
 const target={ownerId:a.session.user.id,noteId:id},owner=new CollaborationClient(a,target),reader=new CollaborationClient(b,target),outsider=new CollaborationClient(c,target)
 const req=(client,method,body)=>client.collaboration('kano_collab_'+method,body)
 const invite=async permission=>{const note=await owner.read();assert((await req(a,'invite',{p_note_id:id,p_expected:note.version,p_email:b.session.user.email,p_permission:permission})).ok);const [m]=await req(b,'inbox',{});assert(m&&!m.accepted);return m.id}
 const raw=(client,path,body)=>fetch(config.url+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers:{apikey:config.key,...(client?{Authorization:'Bearer '+client.session.access_token}:{}),'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})})
 assert.equal(await outsider.read(),null)
 let membership=await invite('read');assert.equal(await reader.read(),null);assert.deepEqual(await req(c,'inbox',{}),[])
 assert.equal((await req(c,'accept',{p_id:membership})).ok,false)
 assert.equal((await req(c,'role',{p_id:membership,p_permission:'edit'})).ok,false)
 assert.equal((await req(c,'remove',{p_id:membership})).ok,false)
 assert((await req(b,'accept',{p_id:membership})).ok)
 const read=await reader.read();assert.equal(read.permission,'read');assert.deepEqual(Object.keys(read).sort(),['document','permission','title','version'])
 assert.equal((await reader.write(read.version,{title:'Denied',document:doc('Denied')})).reason,'readonly')
 assert.equal(await new CollaborationClient(b,{...target,noteId:hidden}).read(),null)
 assert.deepEqual(await b.pull(0),{head:0,changes:[]});assert.deepEqual(await c.pull(0),{head:0,changes:[]})
 for(const client of [null,b,c]){assert(!(await raw(client,'kano_collab_memberships?select=*')).ok);assert(!(await raw(client,'rpc/kano_collab_permission',{p_owner:target.ownerId,p_key:'note:'+id})).ok)}
 assert(!(await raw(null,'rpc/kano_collab_read',{p_owner:target.ownerId,p_note_id:id,p_known:null})).ok)
 assert((await req(a,'role',{p_id:membership,p_permission:'edit'})).ok);assert.equal((await reader.read(read)).permission,'edit')
 const content={title:'Updated by member',document:doc('Edited')}
 const written=await reader.write(read.version,content);assert(written.ok)
 assert.equal((await owner.write(read.version,{title:'Stale',document:doc('Stale')})).reason,'conflict')
 const retry=await reader.write(read.version,content);assert(retry.ok&&retry.note.version===written.note.version)
 const illegal=await raw(b,'rpc/kano_collab_write',{p_owner:target.ownerId,p_note_id:id,p_expected:written.note.version,p_title:'Invalid',p_document:{type:'doc',content:[{type:'kanoImage',attrs:{assetId:'secret'}}]},p_body:'',p_plain:''})
 assert(!illegal.ok)
 const changes=(await a.pull(collabBaseline)).changes;assert.equal(changes.length,1);assert.equal(changes[0].payload.title,'Updated by member');assert.equal(changes[0].payload.space,'inbox');assert.deepEqual(changes[0].payload.tags,[])
 assert((await req(a,'role',{p_id:membership,p_permission:'read'})).ok);assert.equal((await reader.write(written.note.version,{title:'Denied',document:doc('Denied')})).reason,'readonly')
 assert((await req(a,'remove',{p_id:membership})).ok);assert.equal(await reader.read(written.note),null)
 membership=await invite('edit');assert((await req(b,'accept',{p_id:membership})).ok)
 const state=await a.pull(0),row=state.changes.find(x=>x.key==='note:'+id);row.payload.archived=true
 assert((await a.push({head:state.head,opId:crypto.randomUUID(),changes:[row]})).ok);assert.equal(await reader.read(),null)
 const next=await a.pull(0);row.payload.archived=false;assert((await a.push({head:next.head,opId:crypto.randomUUID(),changes:[row]})).ok);assert.equal(await reader.read(),null)
 assert.deepEqual(await req(b,'inbox',{}),[])
 for(const client of clients)await client.signOut()
 console.log('PASS complete live release — collaboration SQL: invitation binding, direct-grant denial, private note isolation, role enforcement, CAS conflict and retry, forbidden document, owner sync, revocation and restore denial. Test notes remain in disposable account A.')
})().catch(e=>{console.error('Live release check failed:',e.message);process.exitCode=1})

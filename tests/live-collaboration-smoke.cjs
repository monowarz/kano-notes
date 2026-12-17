// Opt-in real SQL test. THREE EMPTY disposable, verified accounts; leaves test notes.
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const {CloudClient}=require('./generated/cloud.js'),{CollaborationClient}=require('./generated/collaboration.js')
;(async()=>{
 const env=process.env
 if(env.KANO_ALLOW_LIVE_TEST!=='YES')throw Error('Set KANO_ALLOW_LIVE_TEST=YES only for THREE EMPTY disposable accounts.')
 for(const k of ['KANO_PROJECT_URL','KANO_PUBLIC_KEY',...['A','B','C'].flatMap(s=>['KANO_TEST_EMAIL_'+s,'KANO_TEST_PASSWORD_'+s])])if(!env[k])throw Error('Missing '+k)
 const config={url:env.KANO_PROJECT_URL,key:env.KANO_PUBLIC_KEY}
 const clients=[]
 for(const s of ['A','B','C']){const c=new CloudClient(config);await c.signIn(env['KANO_TEST_EMAIL_'+s],env['KANO_TEST_PASSWORD_'+s]);assert.deepEqual(await c.pull(0),{head:0,changes:[]});clients.push(c)}
 const [a,b,c]=clients;assert.equal(new Set(clients.map(x=>x.session.user.id)).size,3)
 const doc=t=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:t}]}]})
 const now=new Date().toISOString(),id=crypto.randomUUID(),hidden=crypto.randomUUID()
 const mk=(id,title)=>({kind:'note',key:'note:'+id,payload:{id,title,document:doc('Test'),body:'Test',plain:'Test',created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null}})
 assert((await a.push({head:0,opId:crypto.randomUUID(),changes:[mk(id,'Shared test'),mk(hidden,'Private test')]})).ok)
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
 const changes=(await a.pull(1)).changes;assert.equal(changes.length,1);assert.equal(changes[0].payload.title,'Updated by member');assert.equal(changes[0].payload.space,'inbox');assert.deepEqual(changes[0].payload.tags,[])
 assert((await req(a,'role',{p_id:membership,p_permission:'read'})).ok);assert.equal((await reader.write(written.note.version,{title:'Denied',document:doc('Denied')})).reason,'readonly')
 assert((await req(a,'remove',{p_id:membership})).ok);assert.equal(await reader.read(written.note),null)
 membership=await invite('edit');assert((await req(b,'accept',{p_id:membership})).ok)
 const state=await a.pull(0),row=state.changes.find(x=>x.key==='note:'+id);row.payload.archived=true
 assert((await a.push({head:state.head,opId:crypto.randomUUID(),changes:[row]})).ok);assert.equal(await reader.read(),null)
 const next=await a.pull(0);row.payload.archived=false;assert((await a.push({head:next.head,opId:crypto.randomUUID(),changes:[row]})).ok);assert.equal(await reader.read(),null)
 assert.deepEqual(await req(b,'inbox',{}),[])
 for(const client of clients)await client.signOut()
 console.log('PASS live collaboration SQL: invitation binding, direct-grant denial, private note isolation, role enforcement, CAS conflict and retry, forbidden document, owner sync, revocation and restore denial. Test notes remain in disposable account A.')
})().catch(e=>{console.error('Live collaboration check failed:',e.message);process.exitCode=1})

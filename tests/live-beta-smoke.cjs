// Explicit opt-in on five NEW, EMPTY, disposable accounts. Leaves test records.
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const {CloudClient,validateCloudConfig}=require('./generated/cloud.js'),{digest}=require('./generated/sync-records.js')
const env=process.env,letters=['A','B','C','D','E'],clients=[]
;(async()=>{
 if(env.KANO_ALLOW_LIVE_TEST!=='YES')throw Error('Set KANO_ALLOW_LIVE_TEST=YES only for FIVE EMPTY disposable accounts.')
 for(const key of ['KANO_PROJECT_URL','KANO_PUBLIC_KEY',...letters.flatMap(s=>['KANO_TEST_EMAIL_'+s,'KANO_TEST_PASSWORD_'+s])])if(!env[key])throw Error('Missing '+key)
 assert.equal(new Set(letters.map(s=>env['KANO_TEST_EMAIL_'+s].trim().toLowerCase())).size,5,'Five distinct disposable email accounts required')
 const config=validateCloudConfig({url:env.KANO_PROJECT_URL,key:env.KANO_PUBLIC_KEY})
 const raw=(client,path,method='GET',body,extra={})=>fetch(config.url+path,{method,headers:{apikey:config.key,...(client?{Authorization:'Bearer '+client.session.access_token}:{}),...extra},...(body===undefined?{}:{body}),redirect:'error',signal:AbortSignal.timeout(20000)})
 for(const s of letters){
  const c=new CloudClient(config);await c.signIn(env['KANO_TEST_EMAIL_'+s],env['KANO_TEST_PASSWORD_'+s]);clients.push(c)
  assert.deepEqual(await c.pull(0),{head:0,changes:[]},'Account '+s+' is not empty; no writes made')
  const usage=await c.storageUsage();assert(usage.usedBytes===0&&usage.objects===0&&usage.available,'Account '+s+' must have empty storage and available capacity')
 }
 assert.equal(new Set(clients.map(c=>c.session.user.id)).size,5)
 for(let i=0;i<clients.length;i++){
  const c=clients[i],id=crypto.randomUUID(),title='Kano disposable beta test '+letters[i],now=new Date().toISOString()
  const note={kind:'note',key:'note:'+id,payload:{id,title,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:title}]}]},body:title,plain:title,created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null}}
  assert.deepEqual(await c.push({opId:crypto.randomUUID(),head:0,changes:[note]}),{ok:true,head:1})
 }
 for(let i=0;i<clients.length;i++){const state=await clients[i].pull(0);assert.equal(state.changes.length,1);assert.equal(state.changes[0].payload.title,'Kano disposable beta test '+letters[i]);console.log('PASS distinct account '+letters[i]+' create/pull isolation')}
 const [a,b]=clients,base='/storage/v1/object/',png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/h2wAAAAASUVORK5CYII=','base64')],{type:'image/png'}),hash=await digest(png),owner=a.session.user.id,object='kano-media/'+owner+'/'+hash
 // No malicious file contents or quota-filling tests against a real project.
 const fakeHash=crypto.createHash('sha256').update('kano disposable access probe '+crypto.randomUUID()).digest('hex')
 await a.upload(hash,png)
 assert.equal(await digest(await a.download(hash,'image/png',png.size)),hash)
 const usage=await a.storageUsage(),other=await b.storageUsage()
 assert.equal(usage.usedBytes,png.size);assert.equal(usage.objects,1);assert.equal(other.objects,0);assert.equal(other.usedBytes,0)
 const denied=async(label,res)=>{assert(!res.ok,label+' unexpectedly allowed');console.log('PASS '+label)}
 await denied('anonymous private media',await raw(null,base+'public/'+object))
 await denied('foreign media read',await raw(b,base+'authenticated/'+object))
 await denied('foreign media insert',await raw(b,base+'kano-media/'+owner+'/'+fakeHash,'POST',png,{'Content-Type':png.type,'x-upsert':'false'}))
 await denied('signed upload admission',await raw(a,base+'upload/sign/kano-media/'+owner+'/'+fakeHash,'POST','{}',{'Content-Type':'application/json'}))
 await denied('anonymous storage usage',await raw(null,'/rest/v1/rpc/kano_beta_storage_usage','POST','{}',{'Content-Type':'application/json'}))
 await denied('anonymous sync pull',await raw(null,'/rest/v1/rpc/kano_sync_pull','POST','{"p_since":0}',{'Content-Type':'application/json'}))
 await denied('direct sync table access',await raw(b,'/rest/v1/kano_sync_records?select=*'))
 console.log('PASS five-account live beta isolation and private media admission; disposable test records remain.')
})().catch(e=>{console.error('Live beta check failed:',e.message);process.exitCode=1}).finally(async()=>{for(const c of clients)try{await c.signOut()}catch{}})

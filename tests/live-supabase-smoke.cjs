// Optional real cloud integration test. Requires two EMPTY throwaway test accounts.
// Do NOT run against your main account. This inserts a harmless note and image;
// it does not remove them. Delete test accounts/media through the Dashboard after review.
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const {CloudClient}=require('./generated/cloud.js')
const {digest}=require('./generated/sync-records.js')
;(async()=>{
 if(process.env.KANO_ALLOW_LIVE_TEST!=='YES')throw Error('Set KANO_ALLOW_LIVE_TEST=YES only for two empty throwaway test accounts.')
 const config={url:process.env.KANO_PROJECT_URL??'',key:process.env.KANO_PUBLIC_KEY??''}
 const env=process.env
 if(!env.KANO_TEST_EMAIL_A||!env.KANO_TEST_PASSWORD_A||!env.KANO_TEST_EMAIL_B||!env.KANO_TEST_PASSWORD_B)throw Error('Provide two disposable accounts using environment variables.')
 const a=new CloudClient(config),b=new CloudClient(config)
 await a.signIn(env.KANO_TEST_EMAIL_A,env.KANO_TEST_PASSWORD_A);await b.signIn(env.KANO_TEST_EMAIL_B,env.KANO_TEST_PASSWORD_B)
 assert.notEqual(a.session.user.id,b.session.user.id,'Use different accounts')
 assert.deepEqual(await a.pull(0),{head:0,changes:[]},'Account A must be empty')
 assert.deepEqual(await b.pull(0),{head:0,changes:[]},'Account B must be empty')
 const png=new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/h2wAAAAASUVORK5CYII=','base64')],{type:'image/png'})
 const hash=await digest(png),assetId=crypto.randomUUID(),noteId=crypto.randomUUID(),now=new Date().toISOString()
 await a.upload(hash,png)
 const asset={kind:'asset',key:'asset:'+assetId,payload:{id:assetId,hash,name:'verification.png',mime:'image/png',width:1,height:1,size:png.size,createdAt:Date.now()}}
 const note={kind:'note',key:'note:'+noteId,payload:{id:noteId,title:'Kano isolated integration test',body:'Test',plain:'Test',created:now,updated:now,space:'inbox',tags:[],favorite:false,archived:false,trashed:false,daily:null,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Test'}]},{type:'kanoImage',attrs:{assetId,name:'verification.png',mime:'image/png',width:1,height:1}}]}}}
 const push={opId:crypto.randomUUID(),head:0,changes:[asset,note]}
 assert.deepEqual(await a.push(push),{ok:true,head:1});assert.deepEqual(await a.push(push),{ok:true,head:1})
 assert.equal((await a.pull(0)).changes.length,2);assert.equal((await a.pull(1)).changes.length,0)
 assert.equal(await digest(await a.download(hash,'image/png',png.size)),hash)
 assert.deepEqual(await b.pull(0),{head:0,changes:[]},'Cross-account pull must be empty')
 const cross=await fetch(config.url+'/storage/v1/object/authenticated/kano-media/'+a.session.user.id+'/'+hash,{headers:{apikey:config.key,Authorization:'Bearer '+b.session.access_token}})
 assert(!cross.ok,'Cross-account media access must be denied')
 const direct=await fetch(config.url+'/rest/v1/kano_sync_records?select=*',{headers:{apikey:config.key,Authorization:'Bearer '+b.session.access_token}})
 assert(!direct.ok,'Direct record access must be denied')
 const anon=await fetch(config.url+'/rest/v1/rpc/kano_sync_pull',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:'{"p_since":0}'})
 assert(!anon.ok,'Anonymous pull must be denied')
 console.log('PASS live Supabase sign-in, private upload, push, idempotence, delta pull, image digest, cross-account isolation, direct table and anonymous denial. Test data remains in disposable account A.')
 await a.signOut();await b.signOut()
})().catch(e=>{console.error('Live check failed:',e.message);process.exitCode=1})

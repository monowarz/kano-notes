/* Optional actual PostgreSQL syntax/RLS fixture using an existing PGlite installation.
   No production credentials, no real Storage service. Set KANO_PGLITE_MODULE
   to an installed @electric-sql/pglite module; no new runtime dependency. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {PGlite}=require(process.env.KANO_PGLITE_MODULE||'@electric-sql/pglite')
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222'
const file=(uid,n)=>uid+'/'+n.toString(16).padStart(64,'0')
;(async()=>{
 const db=new PGlite()
 try{
  await db.exec(`
 create role anon; create role authenticated; create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function storage.allow_only_operation(op text) returns boolean language sql stable as $$select coalesce(current_setting('storage.operation',true)=op,false)$$;
 create table storage.buckets(id text primary key,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 insert into storage.buckets values('kano-media',false,5242880,array['image/png','image/jpeg','image/webp','image/gif']);
 create table storage.objects(bucket_id text,name text,metadata jsonb,primary key(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema storage,auth to authenticated,anon;
 grant select,insert on storage.objects to authenticated;
 create policy owner_insert on storage.objects for insert to authenticated with check(bucket_id<>'kano-media' or split_part(name,'/',1)=auth.uid()::text);
 create policy kano_release_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'kano-media' or auth.uid() is not null);
 create policy owner_read on storage.objects for select to authenticated using(split_part(name,'/',1)=auth.uid()::text);
 `)
  const sql=fs.readFileSync(path.join(__dirname,'../supabase/08-PUBLIC-BETA-GUARDS.sql'),'utf8');await db.exec(sql);await db.exec(sql)
  console.log('PASS migration installs and reruns against PostgreSQL fixture')
  const role=async(uid,op='storage.object.upload')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('storage.operation',$2,false)",[uid,op]);await db.exec('set role authenticated')}
  const insert=(uid,n,metadata,bucket='kano-media')=>db.query('insert into storage.objects values ($1,$2,$3::jsonb)',[bucket,file(uid,n),JSON.stringify(metadata)])
  const usage=async()=> (await db.query('select public.kano_beta_storage_usage() as u')).rows[0].u
  await role(A);await insert(A,1,{size:30,mimetype:'image/png'});assert.equal((await usage()).usedBytes,30);assert.equal((await usage()).objects,1)
  await assert.rejects(insert(B,2,{size:30,mimetype:'image/png'}))
  await assert.rejects(insert(A,3,{size:5242881,mimetype:'image/png'}))
  await assert.rejects(insert(A,4,{size:30,mimetype:'text/html'}))
  await role(A,'storage.object.upload.sign');await assert.rejects(insert(A,5,{size:30,mimetype:'image/png'}))
  await role(A);await insert(A,6,{contentLength:100,mimetype:'image/png'});assert.equal((await usage()).usedBytes,130)
  await insert(A,7,{size:5242880},'another-bucket');assert.equal((await usage()).usedBytes,130)
  console.log('PASS owner-only, standard upload only, size/type and unrelated bucket behavior')
  await role(B);assert.equal((await usage()).usedBytes,0);assert.equal((await usage()).objects,0)
  await db.exec('reset role');await db.exec('set role anon');await assert.rejects(db.query('select public.kano_beta_storage_usage()'))
  await assert.rejects(db.query('select public.kano_beta_media_can_insert($1,$2::jsonb)',[file(A,10),'{"size":1}']))
  await db.exec('reset role')
  // Seed an existing heavy user as administrator. Reads and old rows stay intact.
  for(let i=10;i<15;i++)await insert(A,i,{size:5242880})
  await role(A);assert.equal((await usage()).available,false);await assert.rejects(insert(A,16,{size:1}))
  assert.equal((await db.query('select count(*)::int as n from storage.objects where bucket_id=\'kano-media\'')).rows[0].n,7)
  await role(B);assert.equal((await usage()).available,true);await insert(B,17,{size:10})
  console.log('PASS above-cap data retained, new upload refused, separate account still allowed')
  await db.exec('reset role')
  // Representative old rows; provider totals are intentionally not exposed per other account.
  for(let i=0;i<140;i++)await insert('33333333-3333-4333-8333-333333333333',i,{size:5242880})
  await role(B);const b=await usage();assert.equal(b.usedBytes,10);assert.equal(b.available,false);await assert.rejects(insert(B,18,{size:10}))
  console.log('PASS aggregate admission limit and caller-only usage')
 }finally{await db.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})

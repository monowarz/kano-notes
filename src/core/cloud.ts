import {normalizeProfile,validateProfile,type KanoProfile} from './profile'
import type {AuthRecord,CloudConfig,CloudSession,PendingPush,PullResult,PushResult,SyncTransport} from './sync-types'
import {digest} from './sync-records'
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export class CloudError extends Error{constructor(message:string,public code:string='cloud',public status=0){super(message);this.name='CloudError'}}
export function validateCloudConfig(config:CloudConfig):CloudConfig{
 let url:URL
 try{url=new URL(config.url.trim())}catch{throw new CloudError('Enter your Supabase project URL.','config')}
 if(config.demo===true){
  if(url.protocol!=='http:'||!['localhost','127.0.0.1'].includes(url.hostname)||url.pathname!=='/__kano_demo'||url.search||url.hash||url.username||url.password||config.key!=='kano-local-demo')throw new CloudError('Local demo is restricted to the loopback demo server.','config')
  return {url:url.origin+url.pathname,key:config.key,demo:true}
 }
 if(url.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(url.hostname)||url.port||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new CloudError('Use the HTTPS project URL ending in .supabase.co.','config')
 const key=config.key.trim()
 let valid=/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)
 if(!valid&&key.split('.').length===3){
  try{const body=key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');const decoded=JSON.parse(atob(body));valid=decoded.role==='anon'}catch{}
 }
 if(!valid)throw new CloudError('Use a publishable or legacy anon key. Never enter a secret or service_role key.','config')
 return {url:url.origin,key}
}
export const bindingOf=(config:CloudConfig,userId:string)=>config.url+'|'+userId
function sessionFrom(value:unknown):CloudSession{
 const v=value as Record<string,unknown>,user=v?.user as Record<string,unknown>
 if(!v||typeof v.access_token!=='string'||typeof v.refresh_token!=='string'||!user||typeof user.id!=='string'||!UUID.test(user.id)||typeof user.email!=='string')throw new CloudError('The sign-in response did not contain a usable session.','auth')
 const now=Math.floor(Date.now()/1000),expires=Number(v.expires_at??(now+Number(v.expires_in??3600)))
 if(!Number.isFinite(expires)||expires<now-60)throw new CloudError('The account session has expired.','auth')
 return {access_token:v.access_token,refresh_token:v.refresh_token,expires_at:expires,user:{id:user.id,email:user.email}}
}
async function limitedBytes(response:Response,max:number){
 const declared=Number(response.headers.get('content-length')??0)
 if(declared>max)throw new CloudError('Cloud response exceeds its expected size.','limit')
 if(!response.body){const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>max)throw new CloudError('Cloud response exceeds its expected size.','limit');return bytes}
 const reader=response.body.getReader(),parts:Uint8Array[]=[];let count=0
 try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>max){await reader.cancel();throw new CloudError('Cloud response exceeds its expected size.','limit')}parts.push(value)}}finally{reader.releaseLock()}
 const output=new Uint8Array(count);let off=0;for(const part of parts){output.set(part,off);off+=part.length}return output
}
const jsonBody=async(r:Response,max=20*1048576)=>{const b=await limitedBytes(r,max);try{return JSON.parse(new TextDecoder().decode(b))}catch{throw new CloudError('Cloud returned an unexpected response. Check the project setup.','protocol')}}
function errorFrom(status:number,data:unknown,auth=false){
 const d=data as Record<string,unknown>|null,code=String(d?.code??d?.error_code??d?.error??''),message=String(d?.message??d?.msg??d?.error_description??'')
 if(status===401||code==='PGRST301'||code==='invalid_grant')return new CloudError(auth?'Sign-in expired or was rejected. Check credentials and sign in again.':'Your session expired. Sign in again; local notes are safe.','auth',status)
 if(status===402||status===413||/quota|limit reached|exceeds.*limit|cloud.*limit/i.test(message))return new CloudError('Cloud storage or service quota reached. Local notes are still saved.','limit',status)
 if(status===400&&/Deleted record cannot be restored|Deleted records cannot be restored/i.test(message))return new CloudError('A deleted note or space cannot be restored by a stale device.','deleted-record',status)
 if(status===429)return new CloudError('Too many requests. Wait and try again.','rate',status)
 if(status===403)return new CloudError('Cloud access denied. Check authentication and project policies.','permission',status)
 if(status===404||code==='PGRST202'||code==='42883')return new CloudError('Kano sync endpoints are missing. Run the supplied SQL setup in your Supabase project.','setup',status)
 if(auth&&/confirm/i.test(message))return new CloudError('Confirm your email, then sign in.','confirmation',status)
 if(auth&&/already/i.test(message))return new CloudError('Unable to create this account. Try signing in instead.','auth',status)
 if(auth&&status>=400&&status<500)return new CloudError('Sign-in or registration was rejected. Check your email, password and project Auth settings.','auth',status)
 if(status>=500)return new CloudError('Cloud service is temporarily unavailable. Local changes will remain on this device.','network',status)
 return new CloudError('Cloud request was rejected. Check the project setup or reconnect.','cloud',status)
}
export class CloudClient implements SyncTransport{
 config:CloudConfig
 session:CloudSession|null
 private refreshRunning:Promise<CloudSession>|null=null
 constructor(config:CloudConfig,session:CloudSession|null=null,private persist:(record:AuthRecord)=>Promise<void>=async()=>{}){this.config=validateCloudConfig(config);this.session=session}
 private async request(path:string,init:RequestInit={},access?:string,auth=false,allowDuplicate=false,max=20*1048576):Promise<Response>{
  const headers=new Headers(init.headers);headers.set('apikey',this.config.key);if(access)headers.set('Authorization','Bearer '+access)
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000)
  let response:Response
  try{
   response=await fetch(this.config.url+path,{...init,headers,signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'})
   // Consume the body inside the same deadline and preserve the bounded response.
   const bytes=await limitedBytes(response,max)
   const result=new Response([204,205,304].includes(response.status)?null:bytes,{status:response.status,headers:response.headers})
   if(!result.ok){
    let detail:Record<string,unknown>|null=null;try{detail=await result.clone().json()}catch{}
    if(allowDuplicate&&(result.status===409||Number(detail?.statusCode)===409||/duplicate|already exists/i.test(String(detail?.error??'')+' '+String(detail?.message??''))))return result
    throw errorFrom(result.status,detail,auth)
   }
   return result
  }catch(error){if(error instanceof CloudError)throw error;throw new CloudError('Could not reach the cloud. Local notes are safe.','network')}
  finally{clearTimeout(timer)}
 }
 private async authenticate(path:string,body:unknown,access?:string){
  return jsonBody(await this.request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},access,true,false,1024*1024),1024*1024)
 }
 async signIn(email:string,password:string){const data=await this.authenticate('/auth/v1/token?grant_type=password',{email,password});this.session=sessionFrom(data);await this.persist({id:'auth',config:this.config,session:this.session});return this.session}
 async signUp(email:string,password:string,profile?:KanoProfile){
  const data=await this.authenticate('/auth/v1/signup',{email,password,...(profile?{data:{kano_profile:validateProfile(profile)}}:{})})
  if(!data?.access_token)return null
  this.session=sessionFrom(data);await this.persist({id:'auth',config:this.config,session:this.session});return this.session
 }
 private async refresh(){
  if(!this.session)throw new CloudError('Sign in to connect your workspace.','auth')
  if(this.refreshRunning)return this.refreshRunning
  const old=this.session
  this.refreshRunning=(async()=>{
   const data=await this.authenticate('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token})
   const renewed=sessionFrom(data)
   if(renewed.user.id!==old.user.id)throw new CloudError('The account changed unexpectedly. Sync stopped.','auth')
   await this.persist({id:'auth',config:this.config,session:renewed});this.session=renewed;return renewed
  })()
  try{return await this.refreshRunning}finally{this.refreshRunning=null}
 }
 private async authorized(path:string,init:RequestInit={},allowDuplicate=false,max=20*1048576){
  if(!this.session)throw new CloudError('Sign in to connect your workspace.','auth')
  if(this.session.expires_at*1000<Date.now()+60_000)await this.refresh()
  try{return await this.request(path,init,this.session!.access_token,false,allowDuplicate,max)}catch(error){
   if(error instanceof CloudError&&error.status===401){await this.refresh();return this.request(path,init,this.session!.access_token,false,allowDuplicate,max)}
   throw error
  }
 }
 async getProfile():Promise<KanoProfile>{
  const user=await jsonBody(await this.authorized('/auth/v1/user',{},false,1024*1024),1024*1024)
  if(user?.id!==this.session?.user.id)throw new CloudError('Account changed unexpectedly.','auth')
  return normalizeProfile(user.user_metadata?.kano_profile)
 }
 async updateProfile(profile:KanoProfile):Promise<KanoProfile>{
  const validated=validateProfile(profile)
  const user=await jsonBody(await this.authorized('/auth/v1/user',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{kano_profile:validated}})},false,1024*1024),1024*1024)
  if(user?.id!==this.session?.user.id)throw new CloudError('Account changed unexpectedly.','auth')
  return normalizeProfile(user.user_metadata?.kano_profile)
 }
 async signOut(){
  if(!this.session)return true
  try{await this.request('/auth/v1/logout?scope=local',{method:'POST'},this.session.access_token,true,false,1024*1024);this.session=null;return true}catch{this.session=null;return false}
 }
 async pull(since:number):Promise<PullResult>{
  const data=await jsonBody(await this.authorized('/rest/v1/rpc/kano_sync_pull',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_since:since})}))
  if(!data||!Number.isSafeInteger(data.head)||data.head<since||!Array.isArray(data.changes))throw new CloudError('Cloud history changed or response is invalid. Reconnect explicitly before merging.','protocol')
  return data
 }
 async push(pending:PendingPush):Promise<PushResult>{
  const data=await jsonBody(await this.authorized('/rest/v1/rpc/kano_sync_push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_expected:pending.head,p_op_id:pending.opId,p_changes:pending.changes})},false,1024*1024),1024*1024)
  if(!data||typeof data.ok!=='boolean'||!Number.isSafeInteger(data.head)||data.head<0||data.ok&&data.head!==pending.head+1)throw new CloudError('Cloud did not acknowledge this change correctly.','protocol')
  return data
 }
 // Owner RPCs are authenticated. Guest RPCs intentionally never use account tokens.
 async shareOwner(method:'kano_share_status'|'kano_share_create'|'kano_share_revoke'|'kano_share_list',body:unknown){
  return jsonBody(await this.authorized('/rest/v1/rpc/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},false,4*1048576),4*1048576)
 }
 async collaboration(method:'kano_collab_inbox'|'kano_collab_members'|'kano_collab_invite'|'kano_collab_accept'|'kano_collab_role'|'kano_collab_remove'|'kano_collab_read'|'kano_collab_write',body:unknown){
  return jsonBody(await this.authorized('/rest/v1/rpc/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},false,4*1048576),4*1048576)
 }
 async shareGuest(method:'kano_share_read'|'kano_share_write',body:unknown){
  const legacy=this.config.key.split('.').length===3?this.config.key:undefined
  return jsonBody(await this.request('/rest/v1/rpc/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},legacy,false,false,4*1048576),4*1048576)
 }
 private assetPath(hash:string){if(!this.session||!UUID.test(this.session.user.id)||!/^[a-f0-9]{64}$/.test(hash))throw new CloudError('Invalid media identity.','protocol');return 'kano-media/'+this.session.user.id+'/'+hash}
 async upload(hash:string,blob:Blob){
  if(await digest(blob)!==hash)throw new CloudError('Local image checksum does not match.','protocol')
  const response=await this.authorized('/storage/v1/object/'+this.assetPath(hash),{method:'POST',headers:{'Content-Type':blob.type,'x-upsert':'false','cache-control':'max-age=0'},body:blob},true,1024*1024)
  if(!response.ok){const existing=await this.download(hash,blob.type,blob.size);if(await digest(existing)!==hash)throw new CloudError('Cloud image already exists with different bytes.','protocol')}
 }
 async download(hash:string,mime:string,size:number){
  if(!Number.isSafeInteger(size)||size<1||size>5*1048576)throw new CloudError('Invalid image size.','limit')
  const response=await this.authorized('/storage/v1/object/authenticated/'+this.assetPath(hash),{method:'GET'},false,Math.max(size,65536))
  const bytes=await response.arrayBuffer();if(bytes.byteLength!==size)throw new CloudError('Cloud image length does not match.','protocol')
  const blob=new Blob([bytes],{type:mime});if(await digest(blob)!==hash)throw new CloudError('Cloud image checksum does not match.','protocol');return blob
 }
}

/* Loopback-only, temporary contract emulator. Not a production backend.
   Use invented test credentials. All cloud demo data disappears on process exit. */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {checkShareDocument:shareCheck,canonical,validateMuseumSource,validateMuseumPreview,validMemberships,validParent,validConnections,validateMuseumTable,validCollection,validSpaceEmoji,validCanvas}=require('./demo-validation.cjs')
const MIB=1048576,root=path.join(__dirname,'dist')
function createDemoServer({port=8001,confirmEmail=false,betaLimits={}}={}){
 const accounts=new Map(),tokens=new Map(),refresh=new Map(),workspaces=new Map(),media=new Map(),shares=new Map(),memberships=new Map()
 const mail=new Map(),codes=new Map(),limits={bytes:25*MIB,objects:500,totalBytes:700*MIB,totalObjects:10000,...betaLimits}
 const issueCode=(user,type)=>{const code=crypto.randomInt(0,1000000).toString().padStart(6,"0");codes.set(user.email+"|"+type,{code,expires:Date.now()+600000,tries:0});mail.set(user.email+"|"+type,code)}
 const usage=uid=>{const all=[...media],own=all.filter(([k])=>k.startsWith(uid+"/")),bytes=own.reduce((n,[,v])=>n+v.length,0),total=all.reduce((n,[,v])=>n+v.length,0);return {usedBytes:bytes,maxBytes:limits.bytes,objects:own.length,maxObjects:limits.objects,available:bytes<limits.bytes&&own.length<limits.objects&&total<limits.totalBytes&&all.length<limits.totalObjects}}
 const faults={loseNextAck:false,failNextPush:false,loseShareAck:false,loseCollabAck:false}
 const metrics={pulls:0,pushes:0,uploads:0,applied:0,sharedWrites:0,collabWrites:0,replayed:0}
 const createToken=()=>crypto.randomBytes(32).toString('hex')
 const response=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))}
 const body=async(req,max=8*MIB)=>{const parts=[];let bytes=0;for await(const b of req){bytes+=b.length;if(bytes>max)throw Error('Body too large');parts.push(b)}return Buffer.concat(parts)}
 const json=async(req,max=8*MIB)=>JSON.parse((await body(req,max)).toString())
 const bearer=req=>String(req.headers.authorization??'').replace(/^Bearer /,'')
 const getUser=req=>{const token=tokens.get(bearer(req));return token&&token.expires>Date.now()?token.user:null}
 const session=(user,purpose="normal")=>{const access_token=createToken(),refresh_token=createToken(),expires=Date.now()+3600000;tokens.set(access_token,{user,expires,refresh:refresh_token,purpose});refresh.set(refresh_token,user);return {access_token,refresh_token,expires_in:3600,expires_at:Math.floor(expires/1000),user:{id:user.id,email:user.email}}}
 const state=user=>{if(!workspaces.has(user.id))workspaces.set(user.id,{head:0,records:new Map(),ops:new Map()});return workspaces.get(user.id)}
 const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
 const eligible=r=>{if(!r||r.entry.kind!=='note'||r.entry.payload.archived!==false||r.entry.payload.trashed!==false)return false;try{shareCheck(r.entry.payload.title,r.entry.payload.document);return true}catch{return false}}
 const projection=(r,l)=>({available:true,title:r.entry.payload.title,document:r.entry.payload.document,version:r.version,permission:l.permission,expiresAt:new Date(l.expires).toISOString()})
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost'),route=u.pathname
   if(route.startsWith('/__kano_demo/')){
    if(req.headers.apikey!=='kano-local-demo')return response(res,401,{message:'Demo key required'})
    const target=route.slice('/__kano_demo'.length)
    // No CORS or remote binding. Demo credentials are not accepted by Supabase.
    if(target==='/auth/v1/signup'||target==='/auth/v1/token'&&u.searchParams.get('grant_type')==='password'){
     const {email,password,data}=await json(req,65536),address=String(email??'').trim().toLowerCase()
     if(!address.includes('@')||typeof password!=='string'||password.length<1||password.length>1024)return response(res,400,{message:'Invalid test credentials'})
     let user=accounts.get(address)
     if(target.endsWith('signup')){
      if(user||password.length<8)return response(res,400,{message:'Already registered or invalid password'})
      const salt=crypto.randomBytes(16);user={id:crypto.randomUUID(),email:address,salt,hash:crypto.scryptSync(password,salt,32),metadata:data||{},confirmed:!confirmEmail};accounts.set(address,user);if(confirmEmail){issueCode(user,"email");return response(res,200,{user:{id:user.id,email:user.email},session:null})}
     }else if(!user||!crypto.timingSafeEqual(crypto.scryptSync(password,user.salt,32),user.hash))return response(res,400,{message:'Invalid credentials'})
     if(!user.confirmed)return response(res,400,{code:'email_not_confirmed',message:'Email not confirmed'})
     return response(res,200,session(user))
    }
    if(target==='/auth/v1/recover'||target==='/auth/v1/resend'){
     const {email,type}=await json(req,65536),user=accounts.get(String(email||'').trim().toLowerCase())
     if(target.endsWith('recover')&&user?.confirmed)issueCode(user,'recovery')
     if(target.endsWith('resend')&&type==='signup'&&user&&!user.confirmed)issueCode(user,'email')
     return response(res,200,{})
    }
    if(target==='/auth/v1/verify'){
     const {email,token,type}=await json(req,65536),address=String(email||'').trim().toLowerCase(),user=accounts.get(address),key=address+'|'+type,code=codes.get(key)
     if(!user||!['email','recovery'].includes(type)||!code||code.expires<Date.now()||code.tries>=5)return response(res,400,{code:'otp_expired',message:'Token expired or invalid'})
     code.tries++;if(code.code!==token)return response(res,400,{code:'otp_expired',message:'Token expired or invalid'})
     codes.delete(key);if(type==='email')user.confirmed=true
     return response(res,200,session(user,type==='recovery'?'recovery':'normal'))
    }
    if(target==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token'){
     const {refresh_token}=await json(req,65536),user=refresh.get(refresh_token)
     if(!user)return response(res,401,{code:'invalid_grant',message:'Invalid refresh token'})
     refresh.delete(refresh_token);return response(res,200,session(user))
    }
    // Public, capability-scoped guest routes. No authenticated account context is used.
    if(target==='/rest/v1/rpc/kano_share_read'||target==='/rest/v1/rpc/kano_share_write'){
     const p=await json(req,4*MIB),unavailable=()=>response(res,200,target.endsWith('_read')?{available:false}:{ok:false,reason:'unavailable'})
     if(!/^[a-f0-9]{64}$/.test(p.p_token??''))return unavailable()
     const hash=digest(p.p_token),link=[...shares.values()].find(x=>x.hash===hash&&x.expires>Date.now())
     if(!link)return unavailable()
     const s=workspaces.get(link.uid),r=s?.records.get(link.key)
     if(!eligible(r))return unavailable()
     const note=()=>projection(r,link)
     if(target.endsWith('_read'))return response(res,200,note())
     if(link.permission!=='edit')return response(res,200,{ok:false,reason:'readonly'})
     if(!Number.isSafeInteger(p.p_expected)||p.p_expected<1||typeof p.p_body!=='string'||typeof p.p_plain!=='string'||Buffer.byteLength(p.p_body)>2*MIB||Buffer.byteLength(p.p_plain)>2*MIB)return response(res,400,{message:'Invalid shared write'})
     let content;try{content=shareCheck(p.p_title,p.p_document)}catch{return response(res,400,{message:'Invalid shared document or limit reached'})}
     if(canonical(r.entry.payload.title)===canonical(p.p_title)&&canonical(r.entry.payload.document)===canonical(p.p_document))return response(res,200,{ok:true,note:note()})
     if(r.version!==p.p_expected)return response(res,200,{ok:false,reason:'conflict'})
     const payload={...r.entry.payload,...content,updated:new Date().toISOString()}
     const entry={...r.entry,payload},bytes=[...s.records.values()].reduce((n,x)=>n+Buffer.byteLength(JSON.stringify(x.entry)),0)-Buffer.byteLength(JSON.stringify(r.entry))+Buffer.byteLength(JSON.stringify(entry))
     if(bytes>16*MIB||Buffer.byteLength(JSON.stringify(entry))>4*MIB)return response(res,400,{message:'Cloud text limit reached'})
     s.head++;r.entry=entry;r.version=s.head;metrics.sharedWrites++
     if(faults.loseShareAck){faults.loseShareAck=false;return req.socket.destroy()}
     return response(res,200,{ok:true,note:note()})
    }
    const user=getUser(req);if(!user)return response(res,401,{message:'Authentication required'})
    if(target==='/auth/v1/user'){
     const user=getUser(req);if(!user)return response(res,401,{message:'Not authenticated'})
     if(req.method==='PUT'){const {data,password}=await json(req,65536);if(password!==undefined){
      if(tokens.get(bearer(req))?.purpose!=='recovery'||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)return response(res,400,{code:'weak_password',message:'Invalid recovery password'})
      user.salt=crypto.randomBytes(16);user.hash=crypto.scryptSync(password,user.salt,32)
     }else user.metadata={...user.metadata,...data}}
     if(!['GET','PUT'].includes(req.method))return response(res,405,{message:'Method not allowed'})
     return response(res,200,{id:user.id,email:user.email,user_metadata:user.metadata||{}})
    }
    if(target==='/auth/v1/logout'){const old=tokens.get(bearer(req));tokens.delete(bearer(req));if(old)refresh.delete(old.refresh);res.writeHead(204);return res.end()}
    if(target.startsWith('/rest/v1/rpc/kano_collab_')){
     const p=await json(req,4*MIB),method=target.split('/').pop().slice('kano_collab_'.length),all=[...memberships.values()],key='note:'+p.p_note_id,own=state(user),r=own.records.get(key),m=memberships.get(p.p_id)
     const match=x=>x.member===user.id||!x.member&&x.email===user.email
     const shared=x=>workspaces.get(x.owner)?.records.get(x.key)
     const ok=(value=true)=>response(res,200,{ok:value})
     if(method==='inbox')return response(res,200,all.filter(x=>match(x)&&eligible(shared(x))).map(x=>({id:x.id,ownerId:x.owner,ownerEmail:[...accounts.values()].find(a=>a.id===x.owner)?.email,noteId:x.key.slice(5),title:shared(x).entry.payload.title,permission:x.permission,accepted:!!x.member})))
     if(method==='members')return response(res,200,{available:eligible(r),...(r?{version:r.version,title:r.entry.payload.title,document:r.entry.payload.document}:{}),members:all.filter(x=>x.owner===user.id&&x.key===key).map(x=>({id:x.id,email:x.email,permission:x.permission,accepted:!!x.member}))})
     if(method==='invite'){
      const email=String(p.p_email??'').trim().toLowerCase()
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>254||email===user.email||!['read','edit'].includes(p.p_permission))return response(res,400,{message:'Invalid invitation'})
      if(!eligible(r)||r.version!==p.p_expected)return response(res,200,{ok:false,reason:'changed'})
      if(all.filter(x=>x.owner===user.id&&x.key===key).length>=20||all.filter(x=>x.owner===user.id).length>=200)return response(res,400,{message:'Collaboration limit reached'})
      if(!all.some(x=>x.owner===user.id&&x.key===key&&x.email===email)){const id=crypto.randomUUID();memberships.set(id,{id,owner:user.id,key,email,member:null,permission:p.p_permission})}
      return ok()
     }
     if(method==='accept'){if(!m||m.member||!match(m)||m.owner===user.id||!eligible(shared(m)))return ok(false);if(all.some(x=>x.owner===m.owner&&x.key===m.key&&x.member===user.id))memberships.delete(m.id);else m.member=user.id;return ok()}
     if(method==='role'){if(!m||m.owner!==user.id||!['read','edit'].includes(p.p_permission))return ok(false);m.permission=p.p_permission;return ok()}
     if(method==='remove'){if(!m||m.owner!==user.id&&!match(m))return ok(false);memberships.delete(m.id);return ok()}
     if(method==='read'||method==='write'){
      const remote=workspaces.get(p.p_owner),record=remote?.records.get(key),role=p.p_owner===user.id?'owner':all.find(x=>x.owner===p.p_owner&&x.key===key&&x.member===user.id)?.permission
      const note=()=>({available:true,title:record.entry.payload.title,document:record.entry.payload.document,version:record.version,permission:role})
      if(!role||!eligible(record))return response(res,200,method==='read'?{available:false}:{ok:false,reason:'unavailable'})
      if(method==='read')return response(res,200,p.p_known===record.version?{available:true,unchanged:true,version:record.version,permission:role}:note())
      if(role==='read')return response(res,200,{ok:false,reason:'readonly'})
      if(!Number.isSafeInteger(p.p_expected)||p.p_expected<1||typeof p.p_body!=='string'||typeof p.p_plain!=='string'||Buffer.byteLength(p.p_body)>2*MIB||Buffer.byteLength(p.p_plain)>2*MIB)return response(res,400,{message:'Invalid collaborative write'})
      let content;try{content=shareCheck(p.p_title,p.p_document)}catch{return response(res,400,{message:'Invalid shared document or limit reached'})}
      if(canonical(record.entry.payload.title)===canonical(p.p_title)&&canonical(record.entry.payload.document)===canonical(p.p_document))return response(res,200,{ok:true,note:note()})
      if(record.version!==p.p_expected)return response(res,200,{ok:false,reason:'conflict'})
      const entry={...record.entry,payload:{...record.entry.payload,...content,updated:new Date().toISOString()}}
      const bytes=[...remote.records.values()].reduce((n,x)=>n+Buffer.byteLength(JSON.stringify(x.entry)),0)-Buffer.byteLength(JSON.stringify(record.entry))+Buffer.byteLength(JSON.stringify(entry))
      if(bytes>16*MIB||Buffer.byteLength(JSON.stringify(entry))>4*MIB)return response(res,400,{message:'Cloud text limit reached'})
      remote.head++;record.entry=entry;record.version=remote.head;metrics.collabWrites++
      if(faults.loseCollabAck){faults.loseCollabAck=false;return req.socket.destroy()}
      return response(res,200,{ok:true,note:note()})
     }
     return response(res,404,{message:'Demo endpoint missing'})
    }
    if(target.startsWith('/rest/v1/rpc/kano_share_')){
     const method=target.split('/').pop(),p=await json(req,65536),s=state(user)
     if(method==='kano_share_list')return response(res,200,[...shares.values()].filter(l=>l.uid===user.id&&l.expires>Date.now()).map(l=>({noteId:l.key.slice(5),title:s.records.get(l.key)?.entry.payload.title??'',permission:l.permission,expiresAt:new Date(l.expires).toISOString()})))
     if(!/^[a-zA-Z0-9_-]{1,128}$/.test(p.p_note_id??''))return response(res,400,{message:'Invalid note ID'})
     const key='note:'+p.p_note_id,slot=user.id+'/'+key,r=s.records.get(key),l=shares.get(slot)
     if(method==='kano_share_status')return response(res,200,{exists:!!r,eligible:eligible(r),...(r?{title:r.entry.payload.title,document:r.entry.payload.document,version:r.version}:{}),link:l&&l.expires>Date.now()?{permission:l.permission,expiresAt:new Date(l.expires).toISOString()}:null})
     if(method==='kano_share_revoke'){shares.delete(slot);return response(res,200,{ok:true})}
     if(method==='kano_share_create'){
      if(!/^[a-f0-9]{64}$/.test(p.p_hash??'')||!['read','edit'].includes(p.p_permission)||![1,7,30].includes(p.p_days)||!Number.isSafeInteger(p.p_expected))return response(res,400,{message:'Invalid link request'})
      if(!eligible(r)||r.version!==p.p_expected)return response(res,200,{ok:false,reason:'changed'})
      if([...shares.values()].some(x=>x.hash===p.p_hash&&x!==l))return response(res,400,{message:'Duplicate hash'})
      if(!l&&[...shares.values()].filter(x=>x.uid===user.id&&x.expires>Date.now()).length>=100)return response(res,400,{message:'Share limit reached'})
      const expires=Date.now()+p.p_days*86400000;shares.set(slot,{uid:user.id,key,hash:p.p_hash,permission:p.p_permission,expires})
      return response(res,200,{ok:true,permission:p.p_permission,expiresAt:new Date(expires).toISOString()})
     }
     return response(res,404,{message:'Demo endpoint missing'})
    }
    if(target==='/rest/v1/rpc/kano_beta_storage_usage')return response(res,200,usage(user.id))
    if(target==='/rest/v1/rpc/kano_sync_pull'){
     const {p_since}=await json(req,65536),s=state(user);metrics.pulls++
     if(!Number.isSafeInteger(p_since)||p_since<0||p_since>s.head)return response(res,400,{message:'Invalid cursor'})
     return response(res,200,{head:s.head,changes:[...s.records.values()].filter(x=>x.version>p_since).map(x=>x.entry)})
    }
    if(target==='/rest/v1/rpc/kano_sync_push'){
     const p=await json(req),s=state(user);metrics.pushes++
     if(faults.failNextPush){faults.failNextPush=false;return response(res,503,{message:'Demo outage'})}
     if(!Number.isSafeInteger(p.p_expected)||!p.p_op_id||!Array.isArray(p.p_changes)||p.p_changes.length<1||p.p_changes.length>200)return response(res,400,{message:'Invalid batch'})
     const hash=digest(Buffer.from(JSON.stringify(p.p_changes))),receipt=s.ops.get(p.p_op_id)
     if(receipt){if(receipt.expected!==p.p_expected||receipt.hash!==hash)return response(res,400,{message:'Reused op ID'});metrics.replayed++;return response(res,200,{ok:true,head:receipt.head})}
     if(p.p_expected!==s.head)return response(res,200,{ok:false,head:s.head})
     const staged=new Map(s.records),seen=new Set()
     for(const e of p.p_changes){
      if(!e||typeof e.key!=='string'||seen.has(e.key)||!['note','space','tag','asset'].includes(e.kind)||!e.payload||!e.key.startsWith(e.kind+':')||Buffer.byteLength(JSON.stringify(e))>4*MIB)return response(res,400,{message:'Invalid record'})
      seen.add(e.key)
      if(e.kind==='asset'){
       const a=e.payload,b=media.get(user.id+'/'+a.hash),poster=a.posterHash&&media.get(user.id+'/'+a.posterHash)
       if(!b||b.length!==a.size||a.posterHash&&(!poster||poster.length!==a.posterSize))return response(res,400,{message:'Referenced image is missing'})
       const previous=staged.get(e.key);if(previous&&JSON.stringify(previous.entry.payload)!==JSON.stringify(a))return response(res,400,{message:'Asset identity immutable'})
      }
      if(staged.get(e.key)?.entry.payload.deleted===true&&e.payload.deleted!==true)return response(res,400,{message:"Deleted records cannot be restored. Update Kano."})
      if(e.kind==='note'){
       const previous=staged.get(e.key)?.entry.payload
       if(e.payload.deleted===true){delete e.payload.itemType;delete e.payload.museumSource;delete e.payload.museumPreview}
       else{
        if(!Object.hasOwn(e.payload,'itemType')&&previous&&Object.hasOwn(previous,'itemType'))e.payload.itemType=previous.itemType
        if(!Object.hasOwn(e.payload,'museumSource')&&previous&&Object.hasOwn(previous,'museumSource'))e.payload.museumSource=previous.museumSource
        if(Object.hasOwn(e.payload,'museumSource')&&(e.payload.daily!==null||e.payload.itemType==='card'||!validateMuseumSource(e.payload.museumSource)))return response(res,400,{message:'Invalid museum source'})
        if(!Object.hasOwn(e.payload,'museumPreview')&&previous?.museumPreview?.url===e.payload.museumSource?.url&&previous?.museumPreview)e.payload.museumPreview=previous.museumPreview
        if(Object.hasOwn(e.payload,'museumPreview')&&!validateMuseumPreview(e.payload.museumPreview,e.payload.museumSource))return response(res,400,{message:'Invalid source preview'})
        if(Object.hasOwn(e.payload,'itemType')&&!(e.payload.itemType==='document'||e.payload.itemType==='card'&&e.payload.daily===null))return response(res,400,{message:'Invalid library item type'})
       }
      }
      const oldCuration=staged.get(e.key)?.entry.payload
      const fields=e.kind==='note'?['museumSpaceIds','museumConnections','museumTable','museumCollection','museumCanvas','museumColor','museumCanvasText','museumCanvasDecor','museumSession']:e.kind==='space'?['museumParent','museumEmoji']:[]
      for(const f of fields){if(e.payload.deleted===true)delete e.payload[f];else if(!Object.hasOwn(e.payload,f)&&oldCuration&&Object.hasOwn(oldCuration,f))e.payload[f]=oldCuration[f]}
      if(e.kind==='note'&&(!validMemberships(e.payload.museumSpaceIds)||!validConnections(e.payload.museumConnections,e.payload.id))||e.kind==='space'&&!validParent(e.payload.museumParent,e.payload.id))return response(res,400,{message:'Invalid museum curation'})
      if(e.kind==='note'&&Object.hasOwn(e.payload,'museumTable')&&(e.payload.daily!==null||e.payload.itemType==='card'||e.payload.museumSource!==undefined||!validateMuseumTable(e.payload.museumTable)))return response(res,400,{message:'Invalid museum table'})
      if(e.kind==='note'&&!validCollection(e.payload)||e.kind==='space'&&!validSpaceEmoji(e.payload.museumEmoji))return response(res,400,{message:'Invalid canonical metadata'})
      if(e.kind==='note'&&!validCanvas(e.payload.museumCanvas,e.payload.id))return response(res,400,{message:'Invalid Kanvas placement'})
      staged.set(e.key,{entry:e,version:s.head+1})
     }
     const total=[...staged.values()].reduce((n,e)=>n+Buffer.byteLength(JSON.stringify(e.entry)),0);if(total>16*MIB)return response(res,400,{message:'Cloud text limit reached'})
     s.head++;s.records=staged;for(const [slot,l] of shares)if(l.uid===user.id&&!eligible(staged.get(l.key)))shares.delete(slot);for(const [id,m] of memberships)if(m.owner===user.id&&!eligible(staged.get(m.key)))memberships.delete(id);s.ops.set(p.p_op_id,{head:s.head,hash,expected:p.p_expected});metrics.applied++
     if(faults.loseNextAck){faults.loseNextAck=false;return req.socket.destroy()}
     return response(res,200,{ok:true,head:s.head})
    }
    const match=target.match(/^\/storage\/v1\/object\/(authenticated\/)?kano-media\/([0-9a-f-]{36})\/([0-9a-f]{64})$/)
    if(match){
     const [,authenticated,uid,hash]=match;if(uid!==user.id)return response(res,403,{message:'Account access denied'})
     const key=uid+'/'+hash
     if(req.method==='GET'&&authenticated){const b=media.get(key);if(!b)return response(res,404,{message:'Image missing'});res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':b.length,'Cache-Control':'no-store'});return res.end(b)}
     if(req.method==='POST'&&!authenticated){const b=await body(req,5*MIB);if(digest(b)!==hash)return response(res,400,{message:'Image checksum does not match'});if(media.has(key))return response(res,409,{error:'Duplicate'});const u=usage(uid);if(!['image/png','image/jpeg','image/webp','image/gif'].includes(req.headers['content-type'])||!u.available||u.usedBytes+b.length>limits.bytes||[...media.values()].reduce((n,v)=>n+v.length,0)+b.length>limits.totalBytes)return response(res,400,{message:'Cloud image limit reached'});media.set(key,b);metrics.uploads++;return response(res,200,{Key:'kano-media/'+key})}
    }
    return response(res,404,{message:'Demo endpoint missing'})
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return response(res,405,{message:'Method not allowed'})
   const rel=route.slice(1)||'index.html',file=path.resolve(root,rel)
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return response(res,404,{message:'Not found'})
   const type=file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':file.endsWith('.woff')?'font/woff':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.js')?'text/javascript':file.endsWith('.webmanifest')?'application/manifest+json':file.endsWith('.png')?'image/png':'application/octet-stream'
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res)
  }catch(error){if(!res.headersSent)response(res,400,{message:'Invalid demo request'});else res.end()}
 })
 return {server,metrics,faults,accounts,workspaces,media,shares,memberships,mail,codes,start:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port))})}
}
module.exports={createDemoServer}
if(require.main===module){
 const demo=createDemoServer()
 demo.start().then(url=>console.log('Kano local sync DEMO: '+url+'\nOpen in two separate browser profiles. Use invented test credentials.\nTemporary demo data disappears when this process stops. Ctrl+C to exit.')).catch(e=>{console.error('Could not start demo:',e.message);process.exitCode=1})
}

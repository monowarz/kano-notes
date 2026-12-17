/** Validate only publicly distributable connection data before bundling. */
function publicConfig(env=process.env){
 const url=(env.KANO_SUPABASE_URL||'').trim(),key=(env.KANO_SUPABASE_PUBLIC_KEY||'').trim()
 if(!url&&!key)return null
 if(!url||!key)throw Error('Set both KANO_SUPABASE_URL and KANO_SUPABASE_PUBLIC_KEY or neither')
 let u;try{u=new URL(url)}catch{throw Error('Invalid Supabase project HTTPS URL')}
 if(u.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(u.hostname)||u.port||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Invalid Supabase project HTTPS URL')
 let approved=/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)
 if(!approved&&key.split('.').length===3){try{approved=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon'}catch{}}
 if(!approved)throw Error('Only a publishable or legacy anon key may be embedded; no secrets')
 return {url:u.origin,key}
}
module.exports={publicConfig}

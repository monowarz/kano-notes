// Publicly selectable artwork IDs; no user text can become markup or a URL.
export const AVATARS=['initials','leaf','sun','moon','mountain','wave','spark','flower'] as const
export type Avatar=typeof AVATARS[number]
export type Photo={hash:string;size:number;mime:'image/jpeg'}
export type KanoProfile={name:string;birthDate:string;avatar:Avatar;photo:Photo|null}
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function validBirthDate(s:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'1900-01-01'||s>today())return false
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s
}
export function normalizeProfile(raw:unknown):KanoProfile{
 const r=(raw&&typeof raw==='object'?raw:{}) as Partial<KanoProfile>
 const p=r.photo
 const photo=p&&p.mime==='image/jpeg'&&/^[0-9a-f]{64}$/.test(p.hash)&&Number.isSafeInteger(p.size)&&p.size>0&&p.size<=131072?{hash:p.hash,size:p.size,mime:'image/jpeg' as const}:null
 return {name:typeof r.name==='string'?r.name.trim().slice(0,80):'',birthDate:typeof r.birthDate==='string'&&validBirthDate(r.birthDate)?r.birthDate:'',avatar:AVATARS.includes(r.avatar as Avatar)?r.avatar as Avatar:'initials',photo}
}
export function validateProfile(raw:unknown):KanoProfile{
 const p=normalizeProfile(raw)
 if(!p.name)throw Error('Please enter your name.')
 if(!p.birthDate)throw Error('Please enter a valid birth date.')
 return p
}

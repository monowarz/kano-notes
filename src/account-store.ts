import Dexie,{type Table} from 'dexie'
import {Repository} from './core/repository'
import {bindingOf} from './core/cloud'
import type {AuthRecord,CloudConfig} from './core/sync-types'
import type {KanoProfile} from './core/profile'
export type AccountPointer={binding:string;dbName:string;email:string}
type Active={id:'active';account:AccountPointer|null}
type ProfileCache={binding:string;profile:KanoProfile;photo?:Blob}
const LEGACY='kano-workspace-v2'
export class AccountDirectory extends Dexie{
 contexts!:Table<Active,string>
 profiles!:Table<ProfileCache,string>
 constructor(){super('kano-account-directory-v1');this.version(1).stores({contexts:'&id',profiles:'&binding'})}
 async active(){return (await this.contexts.get('active'))?.account??null}
 async setActive(account:AccountPointer|null){await this.contexts.put({id:'active',account})}
 async route(record:AuthRecord):Promise<AccountPointer>{
  const binding=bindingOf(record.config,record.session.user.id),legacy=new Repository()
  try{
   const state=await legacy.syncState()
   // Only a persisted matching cloud binding can claim the old workspace.
   return {binding,email:record.session.user.email,dbName:state?.binding===binding?LEGACY:'kano-owned-v1:'+binding}
  }finally{legacy.close()}
 }
 async bootstrap(config:CloudConfig){
  if(await this.contexts.get('active'))return
  const legacy=new Repository()
  try{
   const record=await legacy.authRecord()
   if(record&&record.config.url===config.url){
    const account=await this.route(record),repo=new Repository(account.dbName)
    try{await repo.setAuth({...record,config});await this.setActive(account)}finally{repo.close()}
   }else await this.setActive(null)
  }finally{legacy.close()}
 }
 async legacyBackupAllowed(binding?:string){
  const legacy=new Repository()
  try{
   const state=await legacy.syncState(),auth=await legacy.authRecord()
   if(state?.binding)return false
   if(auth&&bindingOf(auth.config,auth.session.user.id)!==binding)return false
   return !!(await legacy.load())
  }finally{legacy.close()}
 }
}

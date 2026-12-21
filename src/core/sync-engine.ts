import {uuid} from './identity'
import type {Repository,Workspace,Asset} from './repository'
import type {SyncState,SyncTransport,SyncEntry} from './sync-types'
import {DescriptorCache,localEntries,combine,mergeEntries,changesFrom,workspaceFrom,obtainAssets,uploadAssets,batchChanges,validateLibrary,canonical,equal} from './sync-records'
export class SyncDeferred extends Error{constructor(){super('Changes from another device are waiting. Finish editing to receive them.');this.name='SyncDeferred'}}
export type SyncHooks={
 prepare:()=>Promise<void>
 canApply:(explicit:boolean)=>boolean
 apply:(workspace:Workspace,assets:Asset[],state:SyncState,revision:number,expectedState:number,replace:boolean,explicit:boolean)=>Promise<SyncState>
 progress?:(message:string)=>void
 conflicts?:(count:number,metadataCount:number)=>void
}
const defaultHooks=(repo:Repository):SyncHooks=>({prepare:async()=>{},canApply:()=>true,apply:(w,a,s,r,e,replace)=>repo.applySync(w,a,s,r,e,replace)})
const stateWith=(binding:string,rev:number):SyncState=>({id:'sync',binding,rev,head:0,base:[],pending:null,attached:true,paused:false,museumTypesVersion:1,museumSourcesVersion:1,museumCurationVersion:1,museumTablesVersion:1,museumCollectionsVersion:1})
const contentOnly=(entries:SyncEntry[])=>entries.filter(e=>e.kind!=='asset').sort((a,b)=>a.key.localeCompare(b.key))
const changedContent=(local:SyncEntry[],desired:SyncEntry[])=>!equal(contentOnly(local),contentOnly(desired))
export class SyncEngine{
 constructor(private repo:Repository,private transport:SyncTransport,private binding:string,private hooks:SyncHooks=defaultHooks(repo),public cache=new DescriptorCache()){}
 private async pulled(base:SyncEntry[],head:number){
  const response=await this.transport.pull(head)
  if(!Number.isSafeInteger(response.head)||response.head<head||!Array.isArray(response.changes)||response.head===head&&response.changes.length)throw Error('Cloud history is invalid. Sync stopped to protect your notes.')
  return {head:response.head,entries:response.head===head&&!response.changes.length?base:combine(base,response.changes)}
 }
 async inspect(){const info=await this.pulled([],0);return {head:info.head,notes:info.entries.filter(e=>e.kind==='note'&&!e.payload.deleted).length,spaces:info.entries.filter(e=>e.kind==='space'&&!e.payload.deleted).length,stats:validateLibrary(info.entries)}}
 async attach(strategy:'merge'|'cloud',expectedHead:number){
  await this.hooks.prepare()
  const current=await this.repo.readSyncSnapshot(),remote=await this.pulled([],0)
  if(remote.head!==expectedHead)throw Error('Cloud workspace changed since review. Review it again before connecting.')
  if(strategy==='cloud'&&!remote.entries.length)throw Error('There is no cloud workspace to restore.')
  const local=strategy==='cloud'?[]:await localEntries(current.snapshot,this.cache)
  const merged=strategy==='cloud'?{entries:remote.entries,conflicts:0,metadataConflicts:0}:await mergeEntries([],local,remote.entries)
  const state:SyncState={...stateWith(this.binding,current.state?.rev??0),head:remote.head,base:remote.entries}
  if(strategy==='cloud'||changedContent(local,merged.entries)){
   if(!this.hooks.canApply(true))throw new SyncDeferred()
   const additions=await obtainAssets(merged.entries,current.snapshot,this.transport,this.cache,strategy==='cloud')
   const workspace=workspaceFrom(merged.entries,current.snapshot.workspace)
   await this.hooks.apply(workspace,additions,state,current.revision,current.state?.rev??0,strategy==='cloud',true)
   this.hooks.conflicts?.(merged.conflicts,merged.metadataConflicts)
  }else{
   await this.hooks.prepare();await this.repo.writeSyncState(state,current.state?.rev??0,current.revision)
  }
 }
 private async finishPending(state:SyncState){
  const pending=state.pending;if(!pending)return state
  this.hooks.progress?.('Sending saved changes…')
  let result:Awaited<ReturnType<SyncTransport['push']>>
  try{result=await this.transport.push(pending)}catch(error){
   if((error as {code?:string})?.code!=='deleted-record')throw error
   // An earlier client may have stripped the marker from the saved baseline.
   // Re-read only tombstones from the complete cloud history without changing
   // the baseline for unaffected records or clearing durable local edits.
   const full=await this.pulled([],0),markers=full.entries.filter(e=>(e.kind==='note'||e.kind==='space')&&e.payload.deleted===true)
   if(!markers.length)throw error
   return this.repo.writeSyncState({...state,base:combine(state.base,markers),pending:null,confirmedLocalRevision:undefined},state.rev)
  }
  if(result.ok){
   if(result.head!==pending.head+1)throw Error('Invalid sync acknowledgment')
   const base=combine(state.base,pending.changes)
   return this.repo.writeSyncState({...state,head:result.head,base,pending:null},state.rev)
  }
  return this.repo.writeSyncState({...state,pending:null},state.rev)
 }
 async cycle(maxRounds=5):Promise<'synced'|'pending'|'paused'|'unattached'>{
  for(let round=0;round<maxRounds;round++){
   await this.hooks.prepare()
   let current=await this.repo.readSyncSnapshot()
   const state=current.state
   if(!state?.attached||state.binding!==this.binding)return 'unattached'
   if(state.paused)return 'paused'
   if(state.pending){await this.finishPending(state);continue}
   this.hooks.progress?.('Checking for changes…')
   // Older versions may have stripped newer canonical metadata from their baseline.
   // Read complete remote history once, retaining the old baseline for a three-way merge.
   const upgrade=state.museumTypesVersion!==1||state.museumSourcesVersion!==1||state.museumCurationVersion!==1||state.museumTablesVersion!==1||state.museumCollectionsVersion!==1
   const remote=upgrade?await this.pulled([],0):await this.pulled(state.base,state.head)
   if(remote.head<state.head)throw Error('Cloud history moved backwards. Sync stopped to protect your notes.')
   if(!upgrade&&remote.head===state.head&&state.confirmedLocalRevision===current.revision){
    await this.hooks.prepare();const latest=await this.repo.readSyncSnapshot()
    if(latest.revision!==current.revision||latest.state?.rev!==state.rev)continue
    if(!state.lastSyncedAt||Date.now()-state.lastSyncedAt>60_000)await this.repo.writeSyncState({...state,lastSyncedAt:Date.now()},state.rev,current.revision)
    return 'synced'
   }
   const local=await localEntries(current.snapshot,this.cache)
   const merged=await mergeEntries(state.base,local,remote.entries)
   let next:SyncState={...state,head:remote.head,base:remote.entries,pending:null,museumTypesVersion:1,museumSourcesVersion:1,museumCurationVersion:1,museumTablesVersion:1,museumCollectionsVersion:1}
   if(changedContent(local,merged.entries)){
    if(!this.hooks.canApply(false))throw new SyncDeferred()
    this.hooks.progress?.('Receiving changes…')
    const additions=await obtainAssets(merged.entries,current.snapshot,this.transport,this.cache)
    if(!this.hooks.canApply(false))throw new SyncDeferred()
    next=await this.hooks.apply(workspaceFrom(merged.entries,current.snapshot.workspace),additions,next,current.revision,state.rev,false,false)
    this.hooks.conflicts?.(merged.conflicts,merged.metadataConflicts)
    current=await this.repo.readSyncSnapshot()
   }else if(upgrade||remote.head!==state.head){
    await this.hooks.prepare()
    next=await this.repo.writeSyncState(next,state.rev,current.revision)
   }
   const changes=changesFrom(remote.entries,merged.entries)
   if(!changes.length){
    await this.hooks.prepare()
    const latest=await this.repo.readSyncSnapshot()
    if(latest.revision!==current.revision||latest.state?.rev!==next.rev)continue
    // Avoid rewriting the baseline on every idle poll; save last-success timestamp once per successful exchange.
    if(next.confirmedLocalRevision!==current.revision||!next.lastSyncedAt||remote.head!==state.head||Date.now()-next.lastSyncedAt>60_000)await this.repo.writeSyncState({...next,lastSyncedAt:Date.now(),confirmedLocalRevision:current.revision},next.rev,current.revision)
    return 'synced'
   }
   const batch=batchChanges(changes)
   this.hooks.progress?.(batch.some(e=>e.kind==='asset')?'Sending images and changes…':'Sending saved changes…')
   await uploadAssets(batch,current.snapshot,this.transport,this.cache)
   // Persist the exact batch and operation ID before transmission. If the response
   // disappears, retry this same batch; server receipts make acknowledgment idempotent.
   const pending={opId:uuid(),head:next.head,changes:batch}
   const staged=await this.repo.writeSyncState({...next,pending},next.rev)
   await this.finishPending(staged)
  }
  return 'pending'
 }
}

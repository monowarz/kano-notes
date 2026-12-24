import {uuid} from './identity'
import Dexie, { type Table } from 'dexie'
import type {SyncState,AuthRecord} from './sync-types'
import type { JSONContent } from '@tiptap/core'

export type ItemType = 'document'|'card'
import type {MuseumSource,MuseumPreview} from './museum-source'
import type {MuseumConnection} from './curation'
import type {MuseumTable} from './museum-table'
import type {CanvasPlacement} from "./kanvas"
export type NoteRecord = { museumCanvas?:CanvasPlacement|null; museumCollection?:'library'|'knotes'|'kanvas'; museumColor?:string|null; museumCanvasText?:true; museumCanvasDecor?:import('./collections').CanvasDecor; museumSession?:import('./collections').MuseumSession; museumTable?:MuseumTable; museumSpaceIds?:string[]; museumConnections?:MuseumConnection[]; museumSource?:MuseumSource;museumPreview?:MuseumPreview; itemType?:ItemType; id:string; title:string; body:string; document?:JSONContent; updated:string; created:string; tags:string[]; [key:string]:unknown }
export type Workspace = {version:number; notes:NoteRecord[]; settings:Record<string,unknown>; spaces:unknown[]; tagLibrary:unknown[]; lastId?:string; [key:string]:unknown}
type Metadata = Omit<Workspace,'notes'> & {id:'workspace'; revision:number}
export type Asset = {id:string; hash:string; name:string; mime:string; width:number;height:number; size:number; blob:Blob; poster?:Blob; createdAt:number;lastUsedAt?:number}
export type Revision = {id:string; noteId:string; createdAt:number; title:string; body:string; document?:JSONContent}
export type Snapshot={workspace:Workspace;assets:Asset[];revisions:Revision[]}
export type RecoveryPoint={id:"before-restore";createdAt:number;snapshot:Snapshot}
export const MAX_MEDIA_BYTES=100*1024*1024
export const REVISION_LIMIT=12
const clone=<T>(x:T):T=>structuredClone(x)
const contentChanged=(a:NoteRecord,b:NoteRecord)=>a.title!==b.title||JSON.stringify(a.document??a.body)!==JSON.stringify(b.document??b.body)
const sameNote=(a:NoteRecord,b:NoteRecord)=>JSON.stringify(a)===JSON.stringify(b)
export class WorkspaceConflict extends Error{constructor(){super('Another open Kano window saved a newer workspace. Export unsaved notes before reloading.');this.name='WorkspaceConflict'}}
export class KanoDB extends Dexie{
  metadata!:Table<Metadata,string>
  notes!:Table<NoteRecord,string>
  assets!:Table<Asset,string>
  revisions!:Table<Revision,string>
  recovery!:Table<RecoveryPoint,string>
  sync!:Table<SyncState,string>
  auth!:Table<AuthRecord,string>
  constructor(name='kano-workspace-v2'){
    super(name);this.version(1).stores({metadata:'&id',notes:'&id,updated,space',assets:'&id,hash,createdAt',revisions:'&id,[noteId+createdAt],noteId,createdAt'})
    this.version(2).stores({recovery:'&id'})
    this.version(3).stores({sync:'&id',auth:'&id'})
  }
}
export class Repository{
  db:KanoDB
  private revision=0
  private loaded=false
  constructor(name?:string){this.db=new KanoDB(name)}
  async hasNewerRevision(){return this.loaded&&(await this.db.metadata.get("workspace"))?.revision!==this.revision}
  async load():Promise<Workspace|null>{
    await this.db.open()
    return this.db.transaction('r',this.db.metadata,this.db.notes,async()=>{
      const meta=await this.db.metadata.get('workspace')
      if(!meta){if(await this.db.notes.count())throw Error('Workspace metadata missing; data left untouched');this.revision=0;this.loaded=true;return null}
      const {id,revision,...workspace}=meta
      const notes=await this.db.notes.toArray()
      this.revision=revision;this.loaded=true
      return {...workspace,notes} as Workspace
    })
  }
  async commit(workspace:Workspace,opts:{forceRevision?:boolean,now?:number}={}):Promise<number>{
    if(!this.loaded)throw Error('Workspace not loaded')
    const snapshot=clone(workspace),nextRevision=this.revision+1,now=opts.now??Date.now()
    await this.db.transaction('rw',this.db.metadata,this.db.notes,this.db.revisions,async()=>{
      const meta=await this.db.metadata.get('workspace')
      if((meta?.revision??0)!==this.revision)throw new WorkspaceConflict()
      const oldNotes=await this.db.notes.toArray()
      const oldMap=new Map(oldNotes.map(n=>[n.id,n]))
      // Never silently delete note records from an older or partial snapshot.
      const snapshotIds=new Set(snapshot.notes.map(n=>n.id));
      if(oldNotes.some(n=>!snapshotIds.has(n.id)))throw Error('Workspace snapshot is missing existing records')
      const dirty=snapshot.notes.filter(n=>!oldMap.has(n.id)||!sameNote(oldMap.get(n.id)!,n))
      for(const note of dirty){
        const previous=oldMap.get(note.id)
        if(previous?.deleted===true&&note.deleted!==true)throw Error("A permanently deleted note cannot be restored")
        if(note.deleted===true){await this.db.revisions.where("noteId").equals(note.id).delete();continue}
        if(!previous||!contentChanged(previous,note))continue
        const list=await this.db.revisions.where('noteId').equals(note.id).sortBy('createdAt')
        const newest=list.at(-1)
        // First previous content, then bounded checkpoints; explicitly force a pre-restore checkpoint.
        if(opts.forceRevision||!newest||now-newest.createdAt>=30_000){
          const rec:Revision={id:uuid(),noteId:note.id,createdAt:now,title:previous.title,body:previous.body,document:previous.document}
          await this.db.revisions.put(rec)
          if(list.length>=REVISION_LIMIT)await this.db.revisions.bulkDelete(list.slice(0,list.length-REVISION_LIMIT+1).map(r=>r.id))
        }
      }
      if(dirty.length)await this.db.notes.bulkPut(dirty)
      const {notes,...rest}=snapshot
      await this.db.metadata.put({...rest,id:'workspace',revision:nextRevision} as Metadata)
    })
    this.revision=nextRevision
    return nextRevision
  }
  // Atomic append: notes, tag metadata and all prepared assets are committed together.
  // No existing note is replaced; a stale tab fails without partially importing.
  async appendImported(workspace:Workspace,ids:string[],assets:Asset[]):Promise<Workspace>{
    const copy=clone(workspace),newIds=new Set(ids)
    if(!ids.length||newIds.size!==ids.length||ids.length>200)throw Error('Invalid imported note batch')
    const result=await this.db.transaction('rw',[this.db.metadata,this.db.notes,this.db.assets],async()=>{
      await this.checkRevision()
      const old=await this.db.notes.toArray(),oldMap=new Map(old.map(n=>[n.id,n]))
      if(copy.notes.length!==old.length+ids.length||old.some(n=>!copy.notes.some(x=>x.id===n.id&&sameNote(x,n)))||ids.some(id=>oldMap.has(id)))throw Error('Workspace changed before importing. No notes were imported.')
      const added=copy.notes.filter(n=>newIds.has(n.id))
      if(added.length!==ids.length)throw Error('Imported records are incomplete')
      const saved=await this.db.assets.toArray(),byHash=new Map(saved.map(a=>[a.hash,a])),byId=new Map(saved.map(a=>[a.id,a])),remap=new Map<string,Asset>()
      let bytes=saved.reduce((sum,a)=>sum+a.blob.size+(a.poster?.size??0),0)
      const pending:Asset[]=[]
      for(const a of assets){
        if(remap.has(a.id)||byId.has(a.id))throw Error('Imported image identifier collision')
        const match=byHash.get(a.hash)
        if(match){if(match.mime!==a.mime||match.width!==a.width||match.height!==a.height)throw Error('Image checksum metadata conflict');remap.set(a.id,match);continue}
        bytes+=a.blob.size+(a.poster?.size??0);if(bytes>MAX_MEDIA_BYTES)throw Error('Local image storage limit reached (100 MiB). No notes were imported.')
        pending.push(a);byHash.set(a.hash,a);byId.set(a.id,a);remap.set(a.id,a)
      }
      const walk=(n:JSONContent)=>{if(n.type==='kanoImage'){const id=String(n.attrs?.assetId),a=remap.get(id);if(!a)throw Error('Imported image reference is missing');n.attrs={...n.attrs,assetId:a.id,mime:a.mime,width:a.width,height:a.height}}n.content?.forEach(walk)}
      for(const n of added){if(!n.document)throw Error('Imported note has no structured writing');walk(n.document)}
      if(pending.length)await this.db.assets.bulkAdd(pending)
      await this.db.notes.bulkAdd(added)
      const {notes,...rest}=copy;await this.db.metadata.put({...rest,id:'workspace',revision:this.revision+1} as Metadata)
      return copy
    })
    this.revision++;return result
  }
  async listRevisions(noteId:string):Promise<Revision[]>{return (await this.db.revisions.where('noteId').equals(noteId).sortBy('createdAt')).reverse()}
  async getAsset(id:string){return this.db.assets.get(id)}
  async usage(){const assets=await this.db.assets.toArray();return {count:assets.length,bytes:assets.reduce((n,a)=>n+a.blob.size+(a.poster?.size??0),0),limit:MAX_MEDIA_BYTES}}
  async putAsset(asset:Asset):Promise<Asset>{
    if(!this.loaded)throw Error('Workspace not initialized')
    return this.db.transaction('rw',this.db.assets,async()=>{
      const found=await this.db.assets.where('hash').equals(asset.hash).first()
      if(found){await this.db.assets.update(found.id,{lastUsedAt:Date.now()});return found}
      const usage=await this.usage()
      if(usage.bytes+asset.blob.size+(asset.poster?.size??0)>MAX_MEDIA_BYTES)throw Error('Local image storage limit reached (100 MiB)')
      await this.db.assets.put(asset);return asset
    })
  }
  private async readSnapshotInTransaction():Promise<Snapshot>{
    const meta=await this.db.metadata.get('workspace')
    if(!meta)throw Error('No saved workspace available')
    const {id,revision,...rest}=meta
    return {workspace:{...rest,notes:await this.db.notes.toArray()} as Workspace,assets:await this.db.assets.toArray(),revisions:await this.db.revisions.toArray()}
  }
  async readSnapshot():Promise<Snapshot>{
    return this.db.transaction('r',this.db.metadata,this.db.notes,this.db.assets,this.db.revisions,()=>this.readSnapshotInTransaction())
  }
  private async checkRevision(){
    if(!this.loaded)throw Error('Workspace not loaded')
    if((await this.db.metadata.get('workspace'))?.revision!==this.revision)throw new WorkspaceConflict()
  }
  private async swapSnapshot(next:Snapshot){
    const old=await this.readSnapshotInTransaction()
    const {notes,...rest}=next.workspace
    await this.db.recovery.put({id:'before-restore',createdAt:Date.now(),snapshot:old})
    await this.db.notes.clear();await this.db.assets.clear();await this.db.revisions.clear()
    await this.db.notes.bulkPut(notes);await this.db.assets.bulkPut(next.assets);await this.db.revisions.bulkPut(next.revisions)
    await this.db.metadata.put({...rest,id:'workspace',revision:this.revision+1} as Metadata)
  }
  private async invalidateSync(){const state=await this.db.sync.get('sync');if(state)await this.db.sync.put({...state,rev:state.rev+1,attached:false,paused:true,head:0,base:[],pending:null,lastSyncedAt:undefined,confirmedLocalRevision:undefined})}
  async replaceSnapshot(next:Snapshot){
    await this.db.transaction('rw',[this.db.metadata,this.db.notes,this.db.assets,this.db.revisions,this.db.recovery,this.db.sync],async()=>{await this.checkRevision();await this.swapSnapshot(next);await this.invalidateSync()})
    this.revision++
  }
  async restoreRecovery():Promise<Workspace>{
    const result=await this.db.transaction('rw',[this.db.metadata,this.db.notes,this.db.assets,this.db.revisions,this.db.recovery,this.db.sync],async()=>{
      await this.checkRevision();const point=await this.db.recovery.get('before-restore');if(!point)throw Error('No recovery point exists')
      await this.swapSnapshot(point.snapshot);await this.invalidateSync();return point.snapshot.workspace
    });this.revision++;return result
  }
  async recoveryInfo(){const point=await this.db.recovery.get('before-restore');return point?{createdAt:point.createdAt,notes:point.snapshot.workspace.notes.length}:null}
  async discardRecovery(){
    await this.db.transaction('rw',this.db.metadata,this.db.recovery,async()=>{await this.checkRevision();await this.db.recovery.delete('before-restore')})
  }
  private async unusedInTransaction(now:number){
    const used=new Set<string>()
    const walk=(n:JSONContent|undefined)=>{if(!n)return;if(n.type==='kanoImage'&&typeof n.attrs?.assetId==='string')used.add(n.attrs.assetId);n.content?.forEach(walk)}
    for(const note of await this.db.notes.toArray())walk(note.document)
    for(const revision of await this.db.revisions.toArray())walk(revision.document)
    return (await this.db.assets.toArray()).filter(a=>!used.has(a.id)&&now-Math.max(a.createdAt,a.lastUsedAt??0)>=3600000)
  }
  async unusedMedia(now=Date.now()){
    return this.db.transaction('r',this.db.notes,this.db.assets,this.db.revisions,async()=>{const list=await this.unusedInTransaction(now);return {ids:list.map(a=>a.id),bytes:list.reduce((n,a)=>n+a.blob.size+(a.poster?.size??0),0)}})
  }
  async cleanupUnused(ids:string[],now=Date.now()){
    const allowed=new Set(ids)
    const count=await this.db.transaction('rw',[this.db.metadata,this.db.notes,this.db.assets,this.db.revisions],async()=>{
      await this.checkRevision();const list=(await this.unusedInTransaction(now)).filter(a=>allowed.has(a.id))
      if(list.length){await this.db.assets.bulkDelete(list.map(a=>a.id));await this.db.metadata.update('workspace',{revision:this.revision+1})}
      return list.length
    });if(count)this.revision++;return count
  }
  async syncState(){return (await this.db.sync.get('sync'))??null}
  async authRecord(){return (await this.db.auth.get('auth'))??null}
  async setAuth(record:AuthRecord|null){if(record)await this.db.auth.put(record);else await this.db.auth.delete('auth')}
  async readSyncSnapshot(){
    return this.db.transaction('r',[this.db.metadata,this.db.notes,this.db.assets,this.db.revisions,this.db.sync],async()=>{
      const meta=await this.db.metadata.get('workspace');if(!meta)throw Error('No saved workspace')
      if(meta.revision!==this.revision)throw new WorkspaceConflict()
      return {snapshot:await this.readSnapshotInTransaction(),revision:meta.revision,state:await this.syncState()}
    })
  }
  private async checkSyncVersion(expected:number){if(((await this.db.sync.get('sync'))?.rev??0)!==expected)throw Error('Sync changed in another window. Reload Kano.')}
  async writeSyncState(state:SyncState,expected:number,expectedRevision?:number){
    return this.db.transaction('rw',this.db.metadata,this.db.sync,async()=>{
      await this.checkRevision();await this.checkSyncVersion(expected)
      if(expectedRevision!==undefined&&expectedRevision!==this.revision)throw new WorkspaceConflict()
      const next={...state,rev:expected+1};await this.db.sync.put(next);return next
    })
  }
  async applySync(workspace:Workspace,additions:Asset[],state:SyncState,expectedRevision:number,expectedState:number,replace=false){
    const next=await this.db.transaction('rw',[this.db.metadata,this.db.notes,this.db.assets,this.db.revisions,this.db.recovery,this.db.sync],async()=>{
      await this.checkRevision();await this.checkSyncVersion(expectedState)
      if(expectedRevision!==this.revision)throw new WorkspaceConflict()
      if(replace){
        await this.swapSnapshot({workspace,assets:additions,revisions:[]})
      }else{
        const old=await this.db.notes.toArray(),oldMap=new Map(old.map(n=>[n.id,n]))
        if(old.some(n=>!workspace.notes.some(m=>m.id===n.id)))throw Error('Sync would remove local notes')
        const assets=await this.db.assets.toArray(),assetMap=new Map(assets.map(a=>[a.id,a]))
        for(const a of additions){if(assetMap.has(a.id))throw Error('Sync asset ID collision');assetMap.set(a.id,a)}
        if([...assetMap.values()].reduce((n,a)=>n+a.blob.size+(a.poster?.size??0),0)>MAX_MEDIA_BYTES)throw Error('Local image storage limit reached. Review unused images or use a backup.')
        for(const note of workspace.notes){
          const previous=oldMap.get(note.id)
          if(previous?.deleted===true&&note.deleted!==true)throw Error("A permanently deleted note cannot be restored")
          if(note.deleted===true){await this.db.revisions.where("noteId").equals(note.id).delete();continue}
          if(previous&&contentChanged(previous,note)){
            const list=await this.db.revisions.where('noteId').equals(note.id).sortBy('createdAt')
            await this.db.revisions.put({id:uuid(),noteId:note.id,createdAt:Date.now(),title:previous.title,body:previous.body,document:previous.document})
            if(list.length>=REVISION_LIMIT)await this.db.revisions.bulkDelete(list.slice(0,list.length-REVISION_LIMIT+1).map(r=>r.id))
          }
        }
        await this.db.notes.bulkPut(workspace.notes);if(additions.length)await this.db.assets.bulkPut(additions)
        const {notes,...rest}=workspace;await this.db.metadata.put({...rest,id:'workspace',revision:this.revision+1} as Metadata)
      }
      const value={...state,rev:expectedState+1};await this.db.sync.put(value);return value
    });this.revision++;return next
  }
  close(){this.db.close()}
}
export type SaveStatus='pending'|'saved'|'error'|'conflict'
export class SaveQueue{
  private timer:ReturnType<typeof setTimeout>|undefined
  private firstPendingAt=0
  private pending:{snapshot:Workspace; forceRevision:boolean}|null=null
  private running:Promise<void>|null=null
  private blocked=false
  private failure:unknown=null
  constructor(private repo:Repository,private onStatus:(status:SaveStatus,error?:unknown)=>void,private delay=300){}
  schedule(snapshot:Workspace,forceRevision=false){
    this.enqueue(clone(snapshot),forceRevision)
  }
  // The editor owns a live mutable workspace. Snapshot only when the durable transaction starts.
  scheduleLatest(snapshot:Workspace,forceRevision=false){this.enqueue(snapshot,forceRevision)}
  private enqueue(snapshot:Workspace,forceRevision:boolean){
    if(!this.pending)this.firstPendingAt=Date.now()
    this.pending={snapshot,forceRevision:forceRevision||!!this.pending?.forceRevision}
    if(this.blocked){this.onStatus('conflict',this.failure);return}
    this.onStatus('pending')
    clearTimeout(this.timer);this.timer=setTimeout(()=>void this.flush().catch(()=>{}),Math.max(0,Math.min(this.delay,1200-(Date.now()-this.firstPendingAt))))
  }
  async flush():Promise<void>{
    clearTimeout(this.timer);this.timer=undefined
    if(this.blocked)throw this.failure
    if(this.running){await this.running;if(this.pending)return this.flush();return}
    if(!this.pending)return
    const work=async()=>{
      while(this.pending&&!this.blocked){
        const current={snapshot:clone(this.pending.snapshot),forceRevision:this.pending.forceRevision};this.pending=null;this.firstPendingAt=0
        try{await this.repo.commit(current.snapshot,{forceRevision:current.forceRevision});this.failure=null}
        catch(error){
          this.failure=error
          const newer=this.pending as {snapshot:Workspace;forceRevision:boolean}|null
          this.pending=newer?{snapshot:newer.snapshot,forceRevision:current.forceRevision||newer.forceRevision}:current
          if(error instanceof WorkspaceConflict)this.blocked=true
          this.onStatus(this.blocked?'conflict':'error',error);throw error
        }
      }
      this.onStatus('saved')
    }
    this.running=work()
    try{await this.running}finally{this.running=null}
  }
}

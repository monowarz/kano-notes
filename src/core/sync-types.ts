import type {NoteRecord,Asset} from './repository'
export type SpaceRecord={id:string;name:string;color:string;museumParent?:string|null;museumEmoji?:string;deleted?:true}
export type TagRecord={key:string;name:string;color:string}
export type CloudAsset=Omit<Asset,'blob'|'poster'|'lastUsedAt'> & {posterHash?:string;posterSize?:number;posterMime?:string}
export type SyncEntry={kind:'note';key:string;payload:NoteRecord}|{kind:'space';key:string;payload:SpaceRecord}|{kind:'tag';key:string;payload:TagRecord}|{kind:'asset';key:string;payload:CloudAsset}
export type PendingPush={opId:string;head:number;changes:SyncEntry[]}
export type SyncState={id:'sync';rev:number;binding:string;head:number;base:SyncEntry[];pending:PendingPush|null;paused:boolean;attached:boolean;lastSyncedAt?:number;confirmedLocalRevision?:number;museumTypesVersion?:1;museumSourcesVersion?:1;museumCurationVersion?:1;museumTablesVersion?:1;museumCollectionsVersion?:1}
export type CloudConfig={url:string;key:string;demo?:boolean}
export type CloudSession={access_token:string;refresh_token:string;expires_at:number;user:{id:string;email:string}}
export type AuthRecord={id:'auth';config:CloudConfig;session:CloudSession}
export type PullResult={head:number;changes:SyncEntry[]}
export type PushResult={ok:boolean;head:number}
export interface SyncTransport{
 pull(since:number):Promise<PullResult>
 push(pending:PendingPush):Promise<PushResult>
 upload(hash:string,blob:Blob):Promise<void>
 download(hash:string,mime:string,size:number):Promise<Blob>
}

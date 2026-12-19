import type {JSONContent} from '@tiptap/core'
import type {NoteRecord} from './repository'
import {plainText} from './projection'

export const validNoteTarget=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value)
export type NoteConnection={id:string;label:string;count:number}
const cache=new WeakMap<JSONContent,NoteConnection[]>()
// Derived from durable document marks, never a second mutable backlink database.
export function noteConnections(document:JSONContent|undefined):NoteConnection[]{
 if(!document)return []
 const existing=cache.get(document);if(existing)return existing
 const links=new Map<string,NoteConnection>()
 const walk=(node:JSONContent)=>{
  const mark=node.marks?.find(m=>m.type==='noteLink'),id=mark?.attrs?.noteId
  if(node.type==='text'&&validNoteTarget(id)){
   const old=links.get(id)
   if(old)old.count++
   else links.set(id,{id,label:(node.text??'Linked note').slice(0,200),count:1})
  }
  node.content?.forEach(walk)
 }
 walk(document)
 const data=[...links.values()];cache.set(document,data);return data
}
export function noteDirectory(notes:NoteRecord[],id:string){
 const byId=new Map(notes.filter(n=>!n.deleted).map(n=>[n.id,n])),selected=byId.get(id)
 const outgoing=noteConnections(selected?.document).map(link=>({...link,note:byId.get(link.id)}))
 const incoming=notes.filter(n=>n.id!==id&&!n.trashed&&noteConnections(n.document).some(link=>link.id===id))
  .sort((a,b)=>b.updated.localeCompare(a.updated)||a.id.localeCompare(b.id))
 return {outgoing,incoming}
}
const stop=new Set('about after again also among another before being between both could does doing down each every first from further have here into just like make more most much must next only other over same should some such than that their them then there these they this those through under until very want well were what when where which while will with would your yours note notes writing today ideas things time'.split(' '))
function terms(s:string){const words=s.toLocaleLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{3,40}/gu)??[];return new Set(words.slice(0,4000).filter(w=>!stop.has(w)))}
function tags(n:NoteRecord){return new Map(n.tags.map(t=>[t.trim().toLocaleLowerCase(),t]))}
type Vocabulary={title:string;plain:string;heading:Set<string>;body:Set<string>}
const vocabularyCache=new WeakMap<NoteRecord,Vocabulary>()
function vocabulary(n:NoteRecord){
 const title=n.title.slice(0,400),plain=(typeof n.plain==='string'?n.plain:n.document?plainText(n.document):n.body).slice(0,16000)
 const old=vocabularyCache.get(n);if(old?.title===title&&old.plain===plain)return old
 const v={title,plain,heading:terms(title),body:terms(plain)};vocabularyCache.set(n,v);return v
}
// Explicit common tags first; otherwise require a meaningful word match.
// Never sends text anywhere and never presents inferred topics as explicit links.
export function relatedNotes(notes:NoteRecord[],id:string,limit=5){
 const current=notes.find(n=>n.id===id);if(!current)return []
 const {incoming,outgoing}=noteDirectory(notes,id)
 const excluded=new Set([id,...incoming.map(n=>n.id),...outgoing.map(n=>n.id)])
 const source=vocabulary(current),tagMap=tags(current)
 const scored:Array<{note:NoteRecord;score:number;reason:string}>=[]
 for(const candidate of notes){
  if(candidate.archived||candidate.trashed||excluded.has(candidate.id))continue
  const commonTags=[...tags(candidate).keys()].filter(t=>tagMap.has(t))
  const target=vocabulary(candidate),titleHits=[...source.heading].filter(t=>target.heading.has(t))
  const crossHits=[...new Set([...source.heading].filter(t=>target.body.has(t)).concat([...target.heading].filter(t=>source.body.has(t))))].slice(0,8)
  const sharedBody=[...source.body].filter(t=>target.body.has(t)).slice(0,8)
  if(!commonTags.length&&!titleHits.length&&crossHits.length<2&&sharedBody.length<3)continue
  const score=commonTags.length*20+titleHits.length*8+crossHits.length*3+sharedBody.length
  const words=[...new Set([...titleHits,...crossHits,...sharedBody])].slice(0,3)
  const reason=commonTags.length?'Shared '+(commonTags.length===1?'tag: ':'tags: ')+commonTags.slice(0,2).map(t=>tagMap.get(t)).join(', '):'Common words: '+words.join(', ')
  scored.push({note:candidate,score,reason})
 }
 return scored.sort((a,b)=>b.score-a.score||b.note.updated.localeCompare(a.note.updated)||a.note.id.localeCompare(b.note.id)).slice(0,Math.max(0,Math.min(20,limit)))
}

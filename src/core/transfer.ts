import type {Asset,NoteRecord,Workspace} from './repository'
import {prepareMedia} from './media'
import {images} from './projection'
import {ZipReader,createZip,resolvePackagePath,ZIP_LIMITS,type ZipFile} from './zip'
import {importMarkdownText,markdownFile,type ImportResult,type ImportedNote} from './markdown-transfer'
import {importDocx,exportDocx} from './docx-transfer'
import {uuid} from './identity'
import {noteConnections} from './connections'
export const TRANSFER_LIMITS={notes:200,input:128*1048576,media:100*1048576}
const utf8=new TextDecoder('utf-8',{fatal:true})
export function portableStem(title:string){
 let name=title.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,' ').trim().replace(/[. ]+$/,'').slice(0,100).trim()
 if(!name||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))name='Note '+name
 return name||'Note'
}
function combine(results:ImportResult[]):ImportResult{
 const notes=results.flatMap(r=>r.notes),assets=results.flatMap(r=>r.assets),warnings=[...new Set(results.flatMap(r=>r.warnings))]
 if(!notes.length||notes.length>TRANSFER_LIMITS.notes)throw Error('Choose between 1 and 200 notes per import.')
 if(assets.reduce((n,a)=>n+a.blob.size+(a.poster?.size??0),0)>TRANSFER_LIMITS.media)throw Error('Imported media exceeds the 100 MiB local limit.')
 return {notes,assets,warnings}
}
async function fileText(file:Blob,name:string):Promise<ImportResult>{
 if(file.size>1048576)throw Error('Markdown and text files must be 1 MiB or less')
 const r=await importMarkdownText(utf8.decode(await file.arrayBuffer()),name)
 return {notes:[r.note],assets:[],warnings:r.warnings}
}
export async function importNoteZip(file:Blob,progress:(status:string)=>void=()=>{}):Promise<ImportResult>{
 const zip=await ZipReader.open(file),names=zip.names(),paths=names.filter(n=>!(zip.has('kano-manifest.json')&&n==='README.txt')&&/\.(md|markdown|txt|docx)$/i.test(n)&&!n.split('/').some(s=>s.startsWith('.')||s==='__MACOSX'))
 if(!paths.length||paths.length>TRANSFER_LIMITS.notes)throw Error('ZIP must contain between 1 and 200 Markdown, text or Word files.')
 const result:ImportResult={notes:[],assets:[],warnings:[]},assets=new Map<string,Asset>(),metadata=new Map<string,{tags?:ImportedNote['tags'];itemType?:ImportedNote['itemType'];untitled?:boolean}>()
 if(zip.has('kano-manifest.json'))try{
  const m=JSON.parse(await zip.text('kano-manifest.json',1048576))
  if(m?.format!=='kano-notes'||m.version!==1||!Array.isArray(m.notes)||m.notes.length>TRANSFER_LIMITS.notes)throw Error('Invalid manifest')
  for(const n of m.notes){
   if(typeof n.path!=='string'||!paths.includes(n.path)||metadata.has(n.path))throw Error('Invalid manifest note')
   const tags=Array.isArray(n.tags)?n.tags.slice(0,100).flatMap((t:unknown)=>{const tag=t as {name?:unknown;color?:unknown};return typeof tag?.name==='string'&&tag.name.trim()&&tag.name.length<=40?[{name:tag.name,...(typeof tag.color==='string'&&/^#[a-f\d]{6}$/i.test(tag.color)?{color:tag.color}:{})}]:[]}):undefined
   metadata.set(n.path,{tags,...(n.itemType==='card'?{itemType:'card' as const,untitled:n.untitled===true}:{})})
  }
 }catch{metadata.clear();result.warnings.push('Package metadata could not be read. Document text and supported images can still be imported.')}
 const foundMedia=new Set<string>(),noteIds=new Map(paths.map(path=>[path,uuid()]))
 for(let i=0;i<paths.length;i++){
  const path=paths[i];progress('Reading document '+(i+1)+' of '+paths.length+'…')
  if(/\.docx$/i.test(path)){
   const nested=await importDocx(new Blob([await zip.get(path,32*1048576)]),path)
   for(const note of nested.notes){const meta=metadata.get(path);if(meta?.tags)note.tags=meta.tags;if(meta?.itemType)note.itemType=meta.itemType;if(meta?.untitled)note.title='';note.importId=noteIds.get(path);result.notes.push(note)}result.assets.push(...nested.assets);result.warnings.push(...nested.warnings)
  }else{
   const text=await zip.text(path,1048576)
   const parsed=await importMarkdownText(text,path,async(target,alt)=>{
    const resolved=resolvePackagePath(path,target);if(!resolved||!zip.has(resolved)||![/\.jpe?g$/i,/\.png$/i,/\.webp$/i,/\.gif$/i].some(re=>re.test(resolved)))return null
    if(assets.has(resolved))return assets.get(resolved)!
    try{const bytes=await zip.get(resolved,8*1048576),asset=await prepareMedia(new File([bytes],resolved.split('/').pop()||alt||'Image'));assets.set(resolved,asset);foundMedia.add(resolved);return asset}
    catch{return null}
   },target=>{const resolved=resolvePackagePath(path,target);return resolved&&resolved!==path?noteIds.get(resolved)??null:null})
   parsed.note.importId=noteIds.get(path)
   if(metadata.get(path)?.itemType)parsed.note.itemType=metadata.get(path)!.itemType
   if(metadata.get(path)?.untitled)parsed.note.title=''
   if(metadata.get(path)?.tags)parsed.note.tags=metadata.get(path)!.tags
   result.notes.push(parsed.note);result.warnings.push(...parsed.warnings)
  }
 }
 result.assets.push(...assets.values())
 if(names.some(n=>/\.(png|jpe?g|gif|webp)$/i.test(n)&&!foundMedia.has(n)))result.warnings.push('Unreferenced images in the archive were not imported.')
 return combine([result])
}
export async function importNoteFiles(files:File[],progress:(status:string)=>void=()=>{}):Promise<ImportResult>{
 if(!files.length||files.length>TRANSFER_LIMITS.notes||files.reduce((n,f)=>n+f.size,0)>TRANSFER_LIMITS.input)throw Error('Choose up to 200 files and 128 MiB per import.')
 const results:ImportResult[]=[]
 for(let i=0;i<files.length;i++){
  const f=files[i];progress('Reading '+f.name+' ('+(i+1)+'/'+files.length+')…')
  try{if(/\.docx$/i.test(f.name))results.push(await importDocx(f,f.name))
   else if(/\.(md|markdown|txt)$/i.test(f.name))results.push(await fileText(f,f.name))
   else if(/\.zip$/i.test(f.name))results.push(await importNoteZip(f,progress))
   else throw Error('Choose .md, .markdown, .txt, .docx, or .zip files.')}
  catch(e){throw Error(f.name+': '+(e instanceof Error?e.message:String(e)))}
 }
 return combine(results)
}
export const exportNoteMarkdown=(note:NoteRecord)=>{if(!note.document)throw Error('Missing note document');return new Blob([markdownFile(note.title,note.document)],{type:'text/markdown;charset=utf-8'})}
export const exportNoteWord=exportDocx
export async function exportNotePackage(notes:NoteRecord[],assets:Asset[],workspace:Workspace,format:'markdown'|'word'='markdown',progress:(message:string)=>void=()=>{}):Promise<{blob:Blob;warnings:string[]}>{
 if(!notes.length||notes.length>TRANSFER_LIMITS.notes)throw Error('Choose 1–200 notes for an export. Use a backup for larger libraries.')
 const fileList:ZipFile[]=[],assetMap=new Map(assets.map(a=>[a.id,a])),used=new Map<string,string>(),warnings=new Set<string>()
 const manifest:{format:string;version:number;notes:{path:string;tags:{name:string;color?:string}[];sourceSpace?:string;itemType?:ImportedNote['itemType'];untitled?:boolean}[]}={format:'kano-notes',version:1,notes:[]}
 const tagLib=workspace.tagLibrary as {name:string;color:string;key:string}[],spaces=workspace.spaces as {id:string;name:string}[]
 const imgPath=(id:string)=>{let path=used.get(id);if(path)return '../'+path.split('/').map(encodeURIComponent).join('/')
  const a=assetMap.get(id);if(!a)throw Error('A note references a missing image. Export canceled to avoid silent data loss.')
  const ext=a.mime==='image/jpeg'?'jpg':a.mime.split('/')[1];if(!['png','jpg','webp','gif'].includes(ext))throw Error('Unsupported attachment')
  path='media/'+String(used.size+1).padStart(4,'0')+'-'+portableStem(a.name.replace(/\.[^.]+$/,''))+'.'+ext
  used.set(id,path);fileList.push({name:path,data:a.blob});return '../'+path.split('/').map(encodeURIComponent).join('/')
 }
 const notePaths=new Map(notes.map((n,i)=>[n.id,'notes/'+String(i+1).padStart(4,'0')+'-'+portableStem(n.title)+(format==='word'?'.docx':'.md')]))
 if(notePaths.size!==notes.length)throw Error('Duplicate note IDs in export')
 for(let i=0;i<notes.length;i++){
  const n=notes[i];if(!n.document)throw Error('Note document missing')
  progress('Preparing note '+(i+1)+' of '+notes.length+'…')
  const path=notePaths.get(n.id)!
  if(format==='word'){const result=await exportDocx(n,assets);fileList.push({name:path,data:result.blob});result.warnings.forEach(w=>warnings.add(w))}
  else{for(const id of images(n.document))imgPath(id);for(const link of noteConnections(n.document))if(!notePaths.has(link.id)||link.id===n.id)warnings.add('Links to notes outside this export were kept as readable text.')
   const md=markdownFile(n.title,n.document,imgPath,id=>id!==n.id&&notePaths.has(id)?'./'+encodeURIComponent(notePaths.get(id)!.split('/').pop()!):undefined);if(new TextEncoder().encode(md).length>1048576)throw Error('A Markdown note exceeds the 1 MiB package import limit. Split the note or use a full backup.');fileList.push({name:path,data:md})}
  const tags=n.tags.map(name=>{const t=tagLib.find(t=>t.name.toLowerCase()===name.toLowerCase());return {name,...(t?{color:t.color}:{})}})
  manifest.notes.push({path,tags,...(n.itemType==='card'?{itemType:'card' as const,...(!n.title.trim()?{untitled:true}:{})}:{}),sourceSpace:spaces.find(s=>s.id===n.space)?.name??'Inbox'})
 }
 fileList.push({name:'kano-manifest.json',data:JSON.stringify(manifest,null,2)},{name:'README.txt',data:'Kano portable notes\n\nOpen individual notes in a Markdown editor or Microsoft Word. Keep the media folder alongside notes for Markdown image links. Import the ZIP into Kano to create new copies. Relative note links between packaged Markdown documents are restored as connections between the new copies. The manifest preserves tag names/colors where possible; the destination space is chosen on import. This is not a full workspace backup. No account credentials, link secrets, or version history are included.\n'})
 // Do not exceed stored ZIP thresholds; all output is uncompressed for portable browser support.
 if(fileList.length>ZIP_LIMITS.entries)throw Error('Too many attachments in one package; export fewer notes.')
 // README is intentionally not a note; importer recognizes the Kano manifest and skips it below.
 return {blob:await createZip(fileList),warnings:[...warnings]}
}

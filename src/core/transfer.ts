import {validateMuseumTable,tableCSV,tableValueText,type MuseumTable} from './museum-table'
import {validConnections,type MuseumConnection,type RelationKind} from './curation'
import type {Asset,NoteRecord,Workspace} from './repository'
import {prepareMedia} from './media'
import {images} from './projection'
import {ZipReader,createZip,resolvePackagePath,ZIP_LIMITS,type ZipFile} from './zip'
import {importMarkdownText,markdownFile,type ImportResult,type ImportedNote} from './markdown-transfer'
import {importDocx,exportDocx} from './docx-transfer'
import {uuid} from './identity'
import {noteConnections} from './connections'
import {validateMuseumSource,validateMuseumPreview,preparePDF,pdfBlob,MAX_PDF_BYTES,timestampLabel,type MuseumSource,type MuseumPreview} from './museum-source'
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
 const result:ImportResult={notes:[],assets:[],warnings:[]},assets=new Map<string,Asset>(),metadata=new Map<string,{tags?:ImportedNote['tags'];itemType?:ImportedNote['itemType'];museumCollection?:ImportedNote['museumCollection'];untitled?:boolean;museumSource?:MuseumSource;museumPreview?:MuseumPreview;museumTable?:MuseumTable;ref?:string;relations?:unknown}>()
 if(zip.has('kano-manifest.json'))try{
  const m=JSON.parse(await zip.text('kano-manifest.json',1048576))
  if(m?.format!=='kano-notes'||m.version!==1||!Array.isArray(m.notes)||m.notes.length>TRANSFER_LIMITS.notes)throw Error('Invalid manifest')
  for(const n of m.notes){
   if(typeof n.path!=='string'||!paths.includes(n.path)||metadata.has(n.path))throw Error('Invalid manifest note')
   const tags=Array.isArray(n.tags)?n.tags.slice(0,100).flatMap((t:unknown)=>{const tag=t as {name?:unknown;color?:unknown};return typeof tag?.name==='string'&&tag.name.trim()&&tag.name.length<=40?[{name:tag.name,...(typeof tag.color==='string'&&/^#[a-f\d]{6}$/i.test(tag.color)?{color:tag.color}:{})}]:[]}):undefined
   let museumSource:MuseumSource|undefined
   if(n.museumSourcePath!==undefined){
    try{
     if(typeof n.museumSourcePath!=='string'||!/^sources\/[0-9]{4}\.json$/.test(n.museumSourcePath)||!zip.has(n.museumSourcePath))throw Error('Invalid source metadata path')
     const source=JSON.parse(await zip.text(n.museumSourcePath,256*1024))
     if(source?.type==='pdf'){
      const pdfPath=n.museumSourcePath.replace(/\.json$/,'.pdf')
      if(!zip.has(pdfPath))throw Error('PDF missing')
      source.data=await preparePDF(new Blob([await zip.get(pdfPath,MAX_PDF_BYTES)]))
     }
     if(!validateMuseumSource(source)||n.itemType==='card')throw Error('Invalid source metadata')
     museumSource=source
    }catch{result.warnings.push('A source attachment or metadata could not be imported. Its reflection was kept as a document.')}
   }
   let museumTable:MuseumTable|undefined
   if(n.museumTablePath!==undefined){try{
    if(n.itemType==='card'||museumSource||typeof n.museumTablePath!=='string'||!/^tables\/[0-9]{4}\.json$/.test(n.museumTablePath))throw Error('Invalid table metadata')
    const candidate=JSON.parse(await zip.text(n.museumTablePath,512*1024))
    if(!validateMuseumTable(candidate))throw Error('Invalid table data')
    museumTable=candidate
   }catch{result.warnings.push('A table could not be restored. Its document was imported; retain the original ZIP.')}}
   metadata.set(n.path,{tags,museumCollection:n.museumCollection==='knotes'&&!museumSource&&!museumTable&&n.itemType!=='card'?'knotes':n.museumCollection==='library'?'library':n.museumCollection==='kanvas'?'kanvas':undefined,museumSource,museumPreview:validateMuseumPreview(n.museumPreview,museumSource)?n.museumPreview:undefined,museumTable,ref:typeof n.ref==='string'&&/^item-[0-9]+$/.test(n.ref)?n.ref:undefined,relations:n.relations,...(n.itemType==='card'?{itemType:'card' as const,untitled:n.untitled===true}:{})})
  }
 }catch{metadata.clear();result.warnings.push('Package metadata could not be read. Document text and supported images can still be imported.')}
 const foundMedia=new Set<string>(),noteIds=new Map(paths.map(path=>[path,uuid()]))
 for(let i=0;i<paths.length;i++){
  const path=paths[i];progress('Reading document '+(i+1)+' of '+paths.length+'…')
  if(/\.docx$/i.test(path)){
   const nested=await importDocx(new Blob([await zip.get(path,32*1048576)]),path)
   for(const note of nested.notes){const meta=metadata.get(path);if(meta?.tags)note.tags=meta.tags;if(meta?.itemType)note.itemType=meta.itemType;if(meta?.museumCollection)note.museumCollection=meta.museumCollection;if(meta?.museumSource)note.museumSource=meta.museumSource;if(meta?.museumPreview)note.museumPreview=meta.museumPreview;if(meta?.untitled)note.title='';note.importId=noteIds.get(path);result.notes.push(note)}result.assets.push(...nested.assets);result.warnings.push(...nested.warnings)
  }else{
   const text=await zip.text(path,1048576)
   const parsed=await importMarkdownText(text,path,async(target,alt)=>{
    const resolved=resolvePackagePath(path,target);if(!resolved||!zip.has(resolved)||![/\.jpe?g$/i,/\.png$/i,/\.webp$/i,/\.gif$/i].some(re=>re.test(resolved)))return null
    if(assets.has(resolved))return assets.get(resolved)!
    try{const bytes=await zip.get(resolved,8*1048576),asset=await prepareMedia(new File([bytes],resolved.split('/').pop()||alt||'Image'));assets.set(resolved,asset);foundMedia.add(resolved);return asset}
    catch{return null}
   },target=>{const resolved=resolvePackagePath(path,target);return resolved&&resolved!==path?noteIds.get(resolved)??null:null})
   parsed.note.importId=noteIds.get(path)
   if(metadata.get(path)?.museumCollection)parsed.note.museumCollection=metadata.get(path)!.museumCollection
   if(metadata.get(path)?.itemType)parsed.note.itemType=metadata.get(path)!.itemType
   if(metadata.get(path)?.museumSource)parsed.note.museumSource=metadata.get(path)!.museumSource
   if(metadata.get(path)?.museumPreview)parsed.note.museumPreview=metadata.get(path)!.museumPreview
   if(metadata.get(path)?.untitled)parsed.note.title=''
   if(metadata.get(path)?.tags)parsed.note.tags=metadata.get(path)!.tags
   result.notes.push(parsed.note);result.warnings.push(...parsed.warnings)
  }
 }
 const tableRefs=new Map([...metadata].flatMap(([path,m])=>m.ref?[[m.ref,noteIds.get(path)!] as const]:[]))
 for(const note of result.notes){
  const tablePath=[...noteIds].find(([,id])=>id===note.importId)?.[0],tableMeta=tablePath?metadata.get(tablePath)?.museumTable:undefined
  if(tableMeta){const t=structuredClone(tableMeta);for(const f of t.fields.filter(f=>f.type==='relation'))for(const r of t.rows){const v=r.values[f.id];if(Array.isArray(v)){const next=[...new Set((v as string[]).flatMap(id=>tableRefs.has(id)?[tableRefs.get(id)!]:[]))];if(next.length!==v.length)result.warnings.push('Some table links were not included in the package.');r.values[f.id]=next}}if(validateMuseumTable(t))note.museumTable=t}
  const path=[...noteIds].find(([,id])=>id===note.importId)?.[0],raw=path?metadata.get(path)?.relations:undefined
  if(raw===undefined)continue
  if(!Array.isArray(raw)||raw.length>100){result.warnings.push('Some curated connections could not be imported.');continue}
  const mapped=raw.flatMap((r:unknown)=>{if(!r||typeof r!=='object')return [];const x=r as {path?:string;kind:RelationKind;context?:string},target=typeof x.path==='string'?noteIds.get(x.path):undefined;return target?[{targetId:target,kind:x.kind,...(x.context!==undefined?{context:x.context}:{})}]:[]})
  if(mapped.length!==raw.length||!validConnections(mapped,note.importId)){result.warnings.push('Some curated connections could not be imported.');continue}
  note.museumConnections=mapped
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
// Single documents retain a readable source reference. Full packages preserve the exact reflection
// and put canonical metadata and binary PDF files beside it for lossless Kano re-import.
function withSourceReference(note:NoteRecord):NoteRecord{
 if(note.document&&validateMuseumTable(note.museumTable)){
  const t=note.museumTable
  const lines=[t.fields.map(f=>f.label).join(' · '),...t.rows.map(r=>[r.done?'[Done]':'[Open]',r.title,...t.fields.map(f=>f.label+': '+tableValueText(f,r.values[f.id]))].join(' | '))].filter(Boolean)
  return {...note,document:{type:'doc',content:lines.length?lines.map(text=>({type:'paragraph',content:[{type:'text',text}]})):[{type:'paragraph'}]}}
 }
 if(!note.document||!validateMuseumSource(note.museumSource))return note
 const s=note.museumSource
 const lines=s.type==='link'?[s.url,...(s.author?[s.author]:[]),...s.moments.map(m=>timestampLabel(m.seconds)+'  ·  '+m.text)]:[s.filename,...(s.type==='pdf'?['PDF stored separately; export a Kano ZIP or full backup to retain the original file.']:[])]
 return {...note,document:{...note.document,content:[...(note.document.content||[]),{type:'heading',attrs:{level:2},content:[{type:'text',text:'Source'}]},...lines.map(text=>({type:'paragraph',content:[{type:'text',text}]}))]}}
}
export const exportNoteMarkdown=(note:NoteRecord)=>{if(!note.document)throw Error('Missing note document');const n=withSourceReference(note);return new Blob([markdownFile(n.title,n.document!)],{type:'text/markdown;charset=utf-8'})}
export async function exportNoteWord(note:NoteRecord,assets:Asset[]){const result=await exportDocx(withSourceReference(note),assets);if(note.museumSource?.type==='pdf')result.warnings.push('The original PDF is not embedded in Word; export a ZIP or full backup to retain it.');return result}
export async function exportNotePackage(notes:NoteRecord[],assets:Asset[],workspace:Workspace,format:'markdown'|'word'='markdown',progress:(message:string)=>void=()=>{}):Promise<{blob:Blob;warnings:string[]}>{
 if(!notes.length||notes.length>TRANSFER_LIMITS.notes)throw Error('Choose 1–200 notes for an export. Use a backup for larger libraries.')
 const fileList:ZipFile[]=[],assetMap=new Map(assets.map(a=>[a.id,a])),used=new Map<string,string>(),warnings=new Set<string>()
 const manifest:{format:string;version:number;notes:{path:string;tags:{name:string;color?:string}[];sourceSpace?:string;itemType?:ImportedNote['itemType'];museumCollection?:ImportedNote['museumCollection'];untitled?:boolean;museumSourcePath?:string;museumPreview?:MuseumPreview;museumTablePath?:string;ref?:string;relations?:{path:string;kind:RelationKind;context?:string}[]}[]}={format:'kano-notes',version:1,notes:[]}
 const tagLib=workspace.tagLibrary as {name:string;color:string;key:string}[],spaces=workspace.spaces as {id:string;name:string}[]
 const imgPath=(id:string)=>{let path=used.get(id);if(path)return '../'+path.split('/').map(encodeURIComponent).join('/')
  const a=assetMap.get(id);if(!a)throw Error('A note references a missing image. Export canceled to avoid silent data loss.')
  const ext=a.mime==='image/jpeg'?'jpg':a.mime.split('/')[1];if(!['png','jpg','webp','gif'].includes(ext))throw Error('Unsupported attachment')
  path='media/'+String(used.size+1).padStart(4,'0')+'-'+portableStem(a.name.replace(/\.[^.]+$/,''))+'.'+ext
  used.set(id,path);fileList.push({name:path,data:a.blob});return '../'+path.split('/').map(encodeURIComponent).join('/')
 }
 const tableRefs=new Map(notes.map((n,i)=>[n.id,'item-'+(i+1)]))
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
  let museumSourcePath:string|undefined
  if(validateMuseumSource(n.museumSource)){
   const src=n.museumSource;museumSourcePath='sources/'+String(i+1).padStart(4,'0')+'.json'
   if(src.type==='pdf'){const {data,...meta}=src;fileList.push({name:museumSourcePath,data:JSON.stringify(meta)},{name:museumSourcePath.replace(/\.json$/,'.pdf'),data:pdfBlob(data)})}
   else fileList.push({name:museumSourcePath,data:JSON.stringify(src)})
  }
  let museumTablePath:string|undefined
  if(validateMuseumTable(n.museumTable)){
   const t=structuredClone(n.museumTable);museumTablePath='tables/'+String(i+1).padStart(4,'0')+'.json'
   for(const f of t.fields.filter(f=>f.type==='relation'))for(const r of t.rows){const v=r.values[f.id];if(Array.isArray(v)){const next=(v as string[]).flatMap(id=>tableRefs.has(id)?[tableRefs.get(id)!]:[]);if(next.length!==v.length)warnings.add('Table links outside the export were omitted. Use a full backup to retain them.');r.values[f.id]=next}}
   fileList.push({name:museumTablePath,data:JSON.stringify(t)},{name:museumTablePath.replace(/\.json$/,'.csv'),data:tableCSV(n.museumTable,id=>notes.find(n=>n.id===id)?.title||'Linked library item')})
  }
  const relations=(n.museumConnections||[]).flatMap(c=>{const target=notePaths.get(c.targetId);if(!target){warnings.add('Connections to items outside this export are not included; use a full workspace backup to retain them.');return []}return [{path:target,kind:c.kind,...(c.context!==undefined?{context:c.context}:{})}]})
  manifest.notes.push({path,tags,museumCollection:n.museumCollection??(n.daily?'knotes':'library'),ref:tableRefs.get(n.id),...(museumTablePath?{museumTablePath}:{}),...(relations.length?{relations}:{}),...(museumSourcePath?{museumSourcePath}:{}),...(validateMuseumPreview(n.museumPreview,n.museumSource)?{museumPreview:n.museumPreview}:{}),...(n.itemType==='card'?{itemType:'card' as const,...(!n.title.trim()?{untitled:true}:{})}:{}),sourceSpace:spaces.find(s=>s.id===n.space)?.name??'Inbox'})
 }
 fileList.push({name:'kano-manifest.json',data:JSON.stringify(manifest,null,2)},{name:'README.txt',data:'Kano portable notes\n\nOpen individual notes in a Markdown editor or Microsoft Word. Keep the media folder alongside notes for Markdown image links. Import the ZIP into Kano to create new copies. Relative note links between packaged Markdown documents are restored as connections between the new copies. The manifest preserves tag names/colors and curated connections between included items. The destination space is chosen on import; use a full backup for space trees and memberships. Source metadata and original PDFs are in the sources folder. Tables include their structured JSON and CSV in the tables folder. Re-import the ZIP into Kano to retain planning views and properties. This is not a full workspace backup. No account credentials, link secrets, or version history are included.\n'})
 // Do not exceed stored ZIP thresholds; all output is uncompressed for portable browser support.
 if(fileList.length>ZIP_LIMITS.entries)throw Error('Too many attachments in one package; export fewer notes.')
 // README is intentionally not a note; importer recognizes the Kano manifest and skips it below.
 return {blob:await createZip(fileList),warnings:[...warnings]}
}

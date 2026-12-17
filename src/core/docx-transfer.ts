import type {JSONContent} from '@tiptap/core'
import type {Asset,NoteRecord} from './repository'
import {ZipReader,createZip,resolvePackagePath,type ZipFile} from './zip'
import {prepareMedia} from './media'
import {validateDocument} from './editor'
import {noteConnections} from './connections'
import type {ImportResult} from './markdown-transfer'
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships'
const DOCX='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const esc=(value:unknown)=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!))
const wrap=(name:string,content:string,attrs='')=>'<'+name+attrs+'>'+content+'</'+name+'>'
const val=(name:string,value:unknown)=>'<w:'+name+' w:val="'+esc(value)+'"/>'
const node=(type:string,content:JSONContent[]=[],attrs?:Record<string,unknown>):JSONContent=>({type,...(attrs?{attrs}:{}),...(content.length?{content}:{})})
const para=(content:JSONContent[]=[])=>node('paragraph',content)
const txt=(text:string,marks:{type:string}[]=[]):JSONContent[]=>text?[{type:'text',text,...(marks.length?{marks}:{})}]:[]
function run(n:JSONContent):string{
 if(n.type==='hardBreak')return '<w:r><w:br/></w:r>'
 if(n.type!=='text')return (n.content??[]).map(run).join('')
 const marks=new Set((n.marks??[]).map(m=>m.type))
 const props=(marks.has('code')?'<w:rStyle w:val="KanoInlineCode"/><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>':'')+(marks.has('bold')?'<w:b/>':'')+(marks.has('italic')?'<w:i/>':'')+(marks.has('strike')?'<w:strike/>':'')+(marks.has('underline')?'<w:u w:val="single"/>':'')+(marks.has('code')?'<w:shd w:fill="F0F0F0"/>':'')
 const content=(n.text??'').split(/(\n|\t)/).map(t=>t==='\n'?'<w:br/>':t==='\t'?'<w:tab/>':wrap('w:t',esc(t),' xml:space="preserve"')).join('')
 return wrap('w:r',(props?wrap('w:rPr',props):'')+content)
}
async function webpAsPng(asset:Asset):Promise<Blob>{
 const url=URL.createObjectURL(asset.blob),img=new Image()
 try{await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error('Could not convert WebP for Word'));img.src=url});const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image conversion unavailable');ctx.drawImage(img,0,0);return await new Promise<Blob>((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('Could not encode PNG')),'image/png'))}finally{URL.revokeObjectURL(url)}
}
const style=(id:string,name:string,ppr:string,rpr:string,kind='paragraph')=>'<w:style w:type="'+kind+'" w:styleId="'+id+'"'+(id==='Normal'?' w:default="1"':'')+'><w:name w:val="'+name+'"/>'+ (ppr?wrap('w:pPr',ppr):'')+(rpr?wrap('w:rPr',rpr):'')+'</w:style>'
const stylesXML=XML+'<w:styles xmlns:w="'+W+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'+
 style('Normal','Normal','','')+style('Title','Title',val('keepNext','1')+'<w:spacing w:after="240"/>','<w:b/><w:sz w:val="44"/>')+
 style('Heading1','heading 1','<w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="0"/>','<w:b/><w:sz w:val="32"/>')+style('Heading2','heading 2','<w:keepNext/><w:spacing w:before="180" w:after="80"/><w:outlineLvl w:val="1"/>','<w:b/><w:sz w:val="26"/>')+
 style('KanoQuote','Kano Quote','<w:pBdr><w:left w:val="single" w:sz="12" w:color="8BA99A" w:space="8"/></w:pBdr><w:ind w:left="480"/>','')+
 style('KanoCode','Kano Code','<w:shd w:fill="F3F4F2"/><w:spacing w:after="100"/>','<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/>')+
 style('KanoInlineCode','Kano Inline Code','','<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>','character')+
 style('KanoTask','Kano Task','<w:spacing w:after="80"/>','')+style('KanoRule','Kano Rule','<w:pBdr><w:bottom w:val="single" w:sz="6" w:color="B0B7B2"/></w:pBdr>','')+'</w:styles>'
const numLevel=(level:number,ordered:boolean,start=1)=>'<w:lvl w:ilvl="'+level+'">'+val('start',start)+val('numFmt',ordered?'decimal':'bullet')+val('lvlText',ordered?'%'+(level+1)+'.':'•')+val('lvlJc','left')+'<w:pPr><w:tabs><w:tab w:val="num" w:pos="'+(360+level*360)+'"/></w:tabs><w:ind w:left="'+(360+level*360)+'" w:hanging="280"/></w:pPr></w:lvl>'
export async function exportDocx(note:NoteRecord,assets:Asset[]):Promise<{blob:Blob;warnings:string[]}>{
 const doc=note.document;if(!doc)throw Error('Note has no structured document');validateDocument(doc)
 const warning=new Set<string>(),files:ZipFile[]=[],relations:string[]=['<Relationship Id="rIdStyles" Type="'+R+'/styles" Target="styles.xml"/>','<Relationship Id="rIdNumbering" Type="'+R+'/numbering" Target="numbering.xml"/>'],mimeMap=new Map<string,string>(),nums:string[]=[],assetMap=new Map(assets.map(a=>[a.id,a])),media=new Map<string,{id:string;asset:Asset}>()
 if(noteConnections(doc).length)warning.add('Private note links were exported as readable text. Use a Markdown ZIP containing the linked notes to preserve connections.')
 let drawing=0,numCount=0
 const p=(body:string,styleId='',props='')=>wrap('w:p',(styleId||props?wrap('w:pPr',(styleId?val('pStyle',styleId):'')+props):'')+body)
 async function image(n:JSONContent){
  const id=String(n.attrs?.assetId),a=assetMap.get(id);if(!a)throw Error('A note image is missing; export canceled to avoid data loss.')
  let item=media.get(id)
  if(!item){
   let blob=a.blob,mime=a.mime;if(mime==='image/webp'){blob=await webpAsPng(a);mime='image/png';warning.add('WebP images were converted to PNG for Word compatibility.')}
   if(mime==='image/gif')warning.add('GIF bytes are embedded; Word may display a still frame. Use a Markdown ZIP for original file portability.')
   const ext=mime==='image/jpeg'?'jpg':mime.split('/')[1];if(!['jpg','png','gif'].includes(ext))throw Error('Unsupported Word image format')
   const name='image'+(media.size+1)+'.'+ext,rel='rIdImage'+(media.size+1)
   files.push({name:'word/media/'+name,data:blob});mimeMap.set(ext,mime);relations.push('<Relationship Id="'+rel+'" Type="'+R+'/image" Target="media/'+name+'"/>');item={id:rel,asset:a};media.set(id,item)
  }
  const count=++drawing,scale=Math.min(1,600/a.width,750/a.height),cx=Math.max(1,Math.round(a.width*scale*9525)),cy=Math.max(1,Math.round(a.height*scale*9525)),name=esc(n.attrs?.name||a.name)
  return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+count+'" name="'+name+'" descr="'+name+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+count+'" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+item.id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
 }
 function createNum(ordered:boolean,start:number,level:number){
  const id=++numCount,abstractId=id;nums.push('<w:abstractNum w:abstractNumId="'+abstractId+'">'+val('multiLevelType','multilevel')+Array.from({length:9},(_,i)=>numLevel(i,ordered,i===level?start:1)).join('')+'</w:abstractNum>');return id
 }
 async function block(n:JSONContent,depth=0,quote=false):Promise<string>{
  const kids=n.content??[]
  if(n.type==='doc'){let text='';for(const x of kids)text+=await block(x,depth,quote);return text}
  if(n.type==='heading')return p(kids.map(run).join(''),Number(n.attrs?.level)===3?'Heading2':'Heading1')
  if(n.type==='paragraph')return p(kids.map(run).join(''),quote?'KanoQuote':'')
  if(n.type==='blockquote'){let text='';for(const x of kids)text+=await block(x,depth,true);return text}
  if(n.type==='codeBlock')return p(kids.map(run).join(''),'KanoCode')
  if(n.type==='horizontalRule')return p('','KanoRule')
  if(n.type==='kanoImage')return p(await image(n))
  if(['bulletList','orderedList','taskList'].includes(n.type??'')){
   const level=Math.min(depth,8),isTask=n.type==='taskList',id=isTask?0:createNum(n.type==='orderedList',Number(n.attrs?.start)||1,level),rows:string[]=[]
   for(const item of kids){
    const content=item.content??[],first=content[0]?.type==='paragraph'?content[0].content??[]:[]
    const indent='<w:ind w:left="'+(360+level*360)+'"/>'
    const props=isTask?indent:'<w:numPr>'+val('ilvl',level)+val('numId',id)+'</w:numPr>'
    rows.push(p((isTask?run({type:'text',text:item.attrs?.checked?'☑ ':'☐ '}):'')+first.map(run).join(''),isTask?'KanoTask':'',props))
    for(const child of content.slice(1)){if(!['bulletList','orderedList','taskList'].includes(child.type??''))warning.add('Additional paragraphs or media inside list items may be separated when imported into another editor.');rows.push(await block(child,depth+1,quote))}
   }
   return rows.join('')
  }
  let text='';for(const x of kids)text+=await block(x,depth,quote);return text
 }
 // Sequential blocks keep numbering and image IDs deterministic.
 let body=p(run({type:'text',text:note.title||'Untitled note'}),'Title')
 for(const n of doc.content??[])body+=await block(n)
 const document=XML+'<w:document xmlns:w="'+W+'" xmlns:r="'+R+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>'
 const numbering=XML+'<w:numbering xmlns:w="'+W+'">'+nums.join('')+Array.from({length:numCount},(_,i)=>'<w:num w:numId="'+(i+1)+'"><w:abstractNumId w:val="'+(i+1)+'"/></w:num>').join('')+'</w:numbering>'
 files.unshift({name:'[Content_Types].xml',data:XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+[...mimeMap].map(([ext,mime])=>'<Default Extension="'+ext+'" ContentType="'+mime+'"/>').join('')+'<Override PartName="/word/document.xml" ContentType="'+DOCX.replace('.document','.document.main+xml')+'"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>'},
 {name:'_rels/.rels',data:XML+'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="word/document.xml"/></Relationships>'},
 {name:'word/document.xml',data:document},{name:'word/styles.xml',data:stylesXML},{name:'word/numbering.xml',data:numbering},{name:'word/_rels/document.xml.rels',data:XML+'<Relationships xmlns="'+P+'">'+relations.join('')+'</Relationships>'})
 const blob=await createZip(files,DOCX);if(blob.size>32*1048576)throw Error('Word export exceeds 32 MiB. Export a Markdown ZIP or split this note.');return {blob,warnings:[...warning]}
}
function xml(source:string){
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Unsafe XML declaration in Word file')
 const d=new DOMParser().parseFromString(source,'application/xml');if(d.querySelector('parsererror')||!d.documentElement)throw Error('Invalid Word XML')
 // Avoid pathological XML tree depth and expensive recursion.
 const stack:[Element,number][]=[[d.documentElement,0]];let nodes=0
 while(stack.length){const [el,depth]=stack.pop()!;if(depth>65||++nodes>150000)throw Error('Word document structure exceeds import limits');for(const ch of el.children)stack.push([ch,depth+1])}
 return d
}
const direct=(el:Element|null|undefined,name:string)=>Array.from(el?.children??[]).find(c=>c.localName===name)
const children=(el:Element|null|undefined,name:string)=>Array.from(el?.children??[]).filter(c=>c.localName===name)
const all=(el:Document|Element,name:string)=>Array.from(el.getElementsByTagNameNS('*',name))
const attr=(el:Element|undefined|null,name:string)=>el?Array.from(el.attributes).find(a=>a.localName===name)?.value:undefined
const v=(el:Element|undefined|null)=>attr(el,'val')
const on=(el:Element|undefined)=>!!el&&!['0','false','off','none'].includes(v(el)??'1')
type Num={ordered:boolean;start:number}
type ListRow={type:'row';content:JSONContent[];kind:'bulletList'|'orderedList'|'taskList';level:number;start:number;checked?:boolean;group:string}
type BlockRow=ListRow|{type:'block';content:JSONContent}
function combineRows(rows:BlockRow[]):JSONContent[]{
 const out:JSONContent[]=[];let stack:{level:number;group:string;kind:string;list:JSONContent;item:JSONContent}[]=[]
 for(const row of rows){
  if(row.type==='block'){out.push(row.content);stack=[];continue}
  const level=Math.min(row.level,8)
  while(stack.length&&stack[stack.length-1].level>level)stack.pop()
  let top=stack.at(-1)
  if(!top||top.level!==level||top.kind!==row.kind||top.group!==row.group){
   if(top&&top.level===level){stack.pop();top=stack.at(-1)}
   const list=node(row.kind,[],row.kind==='orderedList'?{start:row.start}:undefined);list.content=[]
   if(top&&top.level<level){top.item.content??=[];top.item.content.push(list)}else out.push(list)
   const item=node(row.kind==='taskList'?'taskItem':'listItem',[para(row.content)],row.kind==='taskList'?{checked:!!row.checked}:undefined);list.content.push(item)
   stack.push({level,group:row.group,kind:row.kind,list,item})
  }else{const item=node(row.kind==='taskList'?'taskItem':'listItem',[para(row.content)],row.kind==='taskList'?{checked:!!row.checked}:undefined);top.list.content!.push(item);top.item=item}
 }
 return out
}
export async function importDocx(file:Blob,filename:string):Promise<ImportResult>{
 if(file.size>32*1048576)throw Error('Word files must be 32 MiB or less')
 const zip=await ZipReader.open(file),warnings=new Set<string>(),assets:Asset[]=[]
 if(!zip.has('word/document.xml')||!zip.has('[Content_Types].xml'))throw Error('Not a supported .docx document')
 if(zip.names().some(n=>/vbaProject|\.bin$|embeddings\//i.test(n)))warnings.add('Macros and embedded objects are not imported or executed.')
 const d=xml(await zip.text('word/document.xml')),body=direct(d.documentElement,'body')
 if(!body||d.documentElement.localName!=='document'||![W,'http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(d.documentElement.namespaceURI??''))throw Error('Invalid Word document body')
 const styleMap=new Map<string,{name:string;parent?:string;ppr?:Element;rpr?:Element}>()
 if(zip.has('word/styles.xml'))for(const s of all(xml(await zip.text('word/styles.xml')),'style')){const id=attr(s,'styleId');if(id)styleMap.set(id,{name:v(direct(s,'name'))??id,parent:v(direct(s,'basedOn')),ppr:direct(s,'pPr'),rpr:direct(s,'rPr')})}
 const chain=(id:string|undefined)=>{const result:NonNullable<ReturnType<typeof styleMap.get>>[]=[];const seen=new Set<string>();while(id&&!seen.has(id)&&result.length<24){seen.add(id);const s=styleMap.get(id);if(!s)break;result.unshift(s);id=s.parent}return result}
 const numbers=new Map<string,Map<number,Num>>(),abstracts=new Map<string,Map<number,Num>>()
 if(zip.has('word/numbering.xml')){
  const nx=xml(await zip.text('word/numbering.xml'))
  for(const n of all(nx,'abstractNum')){const aid=attr(n,'abstractNumId');if(!aid)continue;const levels=new Map<number,Num>();for(const l of children(n,'lvl')){const level=Number(attr(l,'ilvl')),fmt=v(direct(l,'numFmt'));levels.set(level,{ordered:fmt!=='bullet'&&fmt!=='none',start:Math.max(1,Number(v(direct(l,'start')))||1)});if(fmt&&!['bullet','decimal','none'].includes(fmt))warnings.add('Special numbering styles were converted to standard numbered lists.')}abstracts.set(aid,levels)}
  for(const n of all(nx,'num')){const id=attr(n,'numId'),aid=v(direct(n,'abstractNumId'));if(!id||!aid)continue;const levels=new Map(abstracts.get(aid)??[]);for(const o of children(n,'lvlOverride')){const level=Number(attr(o,'ilvl')),start=Number(v(direct(o,'startOverride'))),l=direct(o,'lvl'),existing=levels.get(level);if(l)levels.set(level,{ordered:v(direct(l,'numFmt'))!=='bullet',start:Math.max(1,start||Number(v(direct(l,'start')))||1)});else if(existing&&start)levels.set(level,{...existing,start})}numbers.set(id,levels)}
 }
 const rels=new Map<string,string>()
 if(zip.has('word/_rels/document.xml.rels'))for(const e of all(xml(await zip.text('word/_rels/document.xml.rels')),'Relationship')){
  const id=attr(e,'Id'),target=attr(e,'Target'),type=attr(e,'Type');if(id&&target&&type?.endsWith('/image')&&attr(e,'TargetMode')!=='External'){const path=resolvePackagePath('word/document.xml',target);if(path)rels.set(id,path)}
 }
 const cached=new Map<string,Asset>()
 async function importedImage(el:Element):Promise<JSONContent|null>{
  const blip=all(el,'blip')[0],legacy=all(el,'imagedata')[0],id=attr(blip,'embed')??attr(legacy,'id')
  const path=id?rels.get(id):undefined;if(!path||!zip.has(path)){warnings.add('An external, linked or unsupported image was not loaded.');return null}
  let a=cached.get(path)
  if(!a){
   try{const bytes=await zip.get(path,8*1048576);a=await prepareMedia(new File([bytes],path.split('/').pop()||'image'));cached.set(path,a);assets.push(a)}
   catch{warnings.add('Some Word images were omitted because of unsupported format, corruption or size limits.');return null}
  }
  const name=(attr(all(el,'docPr')[0],'descr')||a.name).slice(0,150)
  return node('kanoImage',[],{assetId:a.id,name,mime:a.mime,width:a.width,height:a.height})
 }
 const rows:BlockRow[]=[];let title=filename.split('/').pop()!.replace(/\.docx$/i,'')||'Imported Word note',firstParagraph=true
 async function paragraph(p:Element){
  const ppr=direct(p,'pPr'),sid=v(direct(ppr,'pStyle')),styles=chain(sid),styleName=(styles.at(-1)?.name||sid||'').toLowerCase().replace(/[\s_-]/g,''),propChain=styles.map(s=>s.ppr).filter(Boolean)
  const paragraphs:JSONContent[][]=[[]],media:JSONContent[]=[]
  const marksOf=(r:Element)=>{
   const own=direct(r,'rPr'),rstyle=v(direct(own,'rStyle')),props=[...styles.map(s=>s.rpr),...chain(rstyle).map(s=>s.rpr),own].filter(Boolean)
   const get=(key:string)=>{let e:Element|undefined;for(const pr of props){const k=direct(pr,key);if(k)e=k}return e}
   if(rstyle==='KanoInlineCode'||chain(rstyle).some(s=>s.name==='Kano Inline Code'))return [{type:'code'}]
   return [['b','bold'],['i','italic'],['u','underline'],['strike','strike']].filter(([k])=>on(get(k))).map(([,type])=>({type}))
  }
  async function walk(el:Element){
   if(['del','moveFrom','instrText','fldChar','object','altChunk','ruby','footnoteReference','endnoteReference','commentReference'].includes(el.localName)){warnings.add('Tracked changes, fields, comments, footnotes or embedded objects may be simplified or omitted.');return}
   if(el.localName==='r'){const marks=marksOf(el);for(const k of el.children){
    const target=paragraphs[paragraphs.length-1]
    if(k.localName==='t')target.push(...txt(k.textContent??'',marks))
    else if(k.localName==='tab')target.push(...txt('\t',marks))
    else if(k.localName==='br'||k.localName==='cr')target.push({type:'hardBreak'})
    else if(['drawing','pict'].includes(k.localName)){const image=await importedImage(k);if(image){media.push(image);paragraphs.push([])}else target.push(...txt('[Image omitted]'))}
   }return}
   if(el.localName==='hyperlink')warnings.add('Word hyperlinks are retained as readable link labels, not clickable links.')
   for(const c of el.children)if(c.localName!=='pPr')await walk(c)
  }
  for(const c of p.children)if(c.localName!=='pPr')await walk(c)
  const content=paragraphs[0],text=content.map(n=>n.text??(n.type==='hardBreak'?'\n':'')).join('')
  const outline=v(direct(ppr,'outlineLvl'))??propChain.map(x=>v(direct(x,'outlineLvl'))).filter(Boolean).at(-1)
  const head=styleName.match(/^heading([1-9])$/),headingLevel=head?Number(head[1]):outline!==undefined?Number(outline)+1:0
  if(firstParagraph&&text.trim()&&!media.length&&(styleName==='title'||headingLevel===1)){if(text.trim().length>4096)warnings.add('The Word title was shortened to 4,096 characters.');title=text.trim().slice(0,4096);firstParagraph=false;return}
  if(text.trim()||media.length)firstParagraph=false
  const npr=direct(ppr,'numPr')??propChain.map(x=>direct(x,'numPr')).filter(Boolean).at(-1)
  const numId=v(direct(npr,'numId')),level=Math.max(0,Number(v(direct(npr,'ilvl')))||0)
  const task=/^[☐☑☒]\s*/.exec(text)
  if(task&&styleName==='kanotask'&&!media.length){
   const strip=task[0].length;let left=strip;const rest=content.flatMap(n=>{if(n.type!=='text'||left<=0)return[n];const text=n.text??'',take=Math.min(left,text.length);left-=take;return text.slice(take)?[{...n,text:text.slice(take)}]:[]})
   const indent=Math.max(0,Math.round((Number(attr(direct(ppr,'ind'),'left'))||360)/360)-1)
   rows.push({type:'row',kind:'taskList',content:rest,checked:task[0][0]!=='☐',level:indent,start:1,group:'kano-task'});return
  }
  if(numId&&numId!=='0'&&!media.length){const n=numbers.get(numId)?.get(level)??{ordered:false,start:1};rows.push({type:'row',kind:n.ordered?'orderedList':'bulletList',content,level,start:n.start,group:numId});return}
  if(numId&&media.length)warnings.add('Inline media in Word lists was moved into separate note blocks.')
  const make=(c:JSONContent[])=>headingLevel?node('heading',c,{level:headingLevel===1?2:3}):styleName==='kanoquote'||styleName==='quote'?node('blockquote',[para(c)]):styleName==='kanocode'?node('codeBlock',txt(c.map(n=>n.type==='hardBreak'?'\n':n.text??'').join('')),{language:null}):styleName==='kanorule'?node('horizontalRule'):para(c)
  if(headingLevel>2)warnings.add('Word heading levels 3–9 were mapped to Kano subheadings.')
  for(let i=0;i<paragraphs.length;i++){if(paragraphs[i].length||!media.length)rows.push({type:'block',content:make(paragraphs[i])});if(media[i])rows.push({type:'block',content:media[i]})}
 }
 for(const el of body.children){
  if(el.localName==='p')await paragraph(el)
  else if(el.localName==='tbl'){warnings.add('Word tables are imported as readable rows because Kano does not yet have table editing.');for(const tr of children(el,'tr')){const cells=children(tr,'tc').map(tc=>all(tc,'t').map(n=>n.textContent??'').join(' '));rows.push({type:'block',content:para(txt(cells.join(' · ')))})}}
  else if(el.localName!=='sectPr'){warnings.add('Some advanced Word layout elements were simplified.');for(const p of all(el,'p'))await paragraph(p)}
 }
 if(zip.names().some(n=>/word\/(header|footer|footnotes|endnotes|comments)/i.test(n)))warnings.add('Headers, footers, footnotes and comments are not imported.')
 const content=combineRows(rows),document=node('doc',content.length?content:[para()]);validateDocument(document)
 return {notes:[{title,document,source:filename}],assets,warnings:[...warnings]}
}

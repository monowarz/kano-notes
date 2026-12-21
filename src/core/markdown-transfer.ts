import type {MuseumTable} from './museum-table'
import type {MuseumConnection} from './curation'
import type {MuseumSource,MuseumPreview} from './museum-source'
import type {JSONContent} from '@tiptap/core'
import type {Asset} from './repository'
import {validateDocument} from './editor'
export type ImportedNote={museumCollection?:'library'|'knotes'|'kanvas';museumTable?:MuseumTable;museumConnections?:MuseumConnection[];museumSource?:MuseumSource;museumPreview?:MuseumPreview;itemType?:'document'|'card';title:string;document:JSONContent;tags?:{name:string;color?:string}[];source:string;importId?:string}
export type ImportResult={notes:ImportedNote[];assets:Asset[];warnings:string[]}
export type NoteLinkResolver=(path:string)=>string|null
export type ImageResolver=(path:string,alt:string)=>Promise<Asset|null>
const MIB=1048576
const node=(type:string,content:JSONContent[]=[],attrs?:Record<string,unknown>):JSONContent=>({type,...(attrs?{attrs}:{}),...(content.length?{content}:{})})
const mark=(type:string)=>({type})
const paragraph=(content:JSONContent[]=[])=>node('paragraph',content)
const escaped=(s:string,i:number)=>{let count=0;while(i>0&&s[--i]==='\\')count++;return count%2===1}
const closeAt=(s:string,token:string,start:number)=>{for(let at=s.indexOf(token,start);at>=0;at=s.indexOf(token,at+token.length))if(!escaped(s,at))return at;return -1}
const unescape=(s:string)=>s.replace(/\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/g,'$1')
export function markdownInline(source:string,marks:NonNullable<JSONContent['marks']>=[],depth=0,resolveLink?:NoteLinkResolver,warn?:Set<string>):JSONContent[]{
 if(depth>16)return source?[{type:'text',text:source,...(marks.length?{marks}:{})}]:[]
 const out:JSONContent[]=[];let text=''
 const flush=()=>{if(text){out.push({type:'text',text,...(marks.length?{marks}:{})});text=''}}
 for(let i=0;i<source.length;){
  if(source[i]==='\\'&&i+1<source.length&&/[!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~]/.test(source[i+1])){text+=source[i+1];i+=2;continue}
  if(source[i]==='\n'){flush();out.push({type:'hardBreak'});i++;continue}
  if(source[i]==='`'){
   const fence=source.slice(i).match(/^`+/)![0],end=closeAt(source,fence,i+fence.length)
   if(end>=0){let value=source.slice(i+fence.length,end);if(value.startsWith(' ')&&value.endsWith(' ')&&value.trim())value=value.slice(1,-1);flush();if(value)out.push({type:'text',text:value,marks:[mark('code')]});i=end+fence.length;continue}
  }
  const link=source.slice(i).match(/^(!?)\[((?:\\.|[^\]\n])*)\]\(([^)\n]*)\)/)
  if(link){
   flush();const label=link[2]||link[3],target=!link[1]?resolveLink?.(unescape(link[3])):null
   if(target&&!marks.some(m=>m.type==='noteLink')){
    out.push(...markdownInline(label,[...marks,{type:'noteLink',attrs:{noteId:target}}],depth+1,undefined,warn))
   }else{
    out.push(...markdownInline(label,marks,depth+1,undefined,warn));text+=(link[1]?' [Image: ':' (')+unescape(link[3])+(link[1]?']':')')
    if(!link[1])warn?.add('Links outside this package are imported as readable labels and URLs.')
   }
   i+=link[0].length;continue
  }
  const rules:[string,string,string[]][]=[['***','***',['bold','italic']],['___','___',['bold','italic']],['**','**',['bold']],['__','__',['bold']],['~~','~~',['strike']],['<u>','</u>',['underline']],['*','*',['italic']],['_','_',['italic']]]
  let found=false
  for(const [open,close,types] of rules){
   if(!source.startsWith(open,i)||open==='_'&&i>0&&/\w/.test(source[i-1]))continue
   const at=closeAt(source,close,i+open.length)
   if(at<=i+open.length)continue
   flush();const next=[...marks];for(const type of types)if(!next.some(m=>m.type===type))next.push(mark(type))
   out.push(...markdownInline(source.slice(i+open.length,at),next,depth+1,resolveLink,warn));i=at+close.length;found=true;break
  }
  if(found)continue;text+=source[i++]
 }
 flush();return out
}
const listMatch=(line:string)=>line.match(/^( {0,})(?:([-+*])\s+(?:\[([ xX])\]\s+)?|(\d{1,7})[.)]\s+)(.*)$/)
const listType=(m:RegExpMatchArray)=>m[3]!==undefined?'taskList':m[4]!==undefined?'orderedList':'bulletList'
const heading=(s:string)=>s.match(/^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/)
const fence=(s:string)=>s.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
const hr=(s:string)=>/^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(s)
const tableSep=(s:string)=>/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(s)
const imageLine=(s:string)=>s.match(/^\s*!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["'][^"']*["'])?\s*\)\s*$/)
const hasImage=(s:string)=>/!\[[^\]]*\]\(/.test(s)
async function blocks(lines:string[],warn:Set<string>,resolve?:ImageResolver,depth=0,resolveLink?:NoteLinkResolver):Promise<JSONContent[]>{
 if(depth>24)throw Error('Markdown nesting exceeds 24 levels')
 const out:JSONContent[]=[]
 const inline=(text:string)=>markdownInline(text,[],0,resolveLink,warn)
 const boundary=(i:number)=>!lines[i]?.trim()||!!heading(lines[i])||!!fence(lines[i])||hr(lines[i])||/^\s*>/.test(lines[i])||!!listMatch(lines[i])||!!imageLine(lines[i])||(lines[i].includes('|')&&tableSep(lines[i+1]??''))
 let i=0
 while(i<lines.length){
  const s=lines[i];if(!s.trim()){i++;continue}
  const f=fence(s);if(f){const content:string[]=[];i++;const end=new RegExp('^ {0,3}'+f[1][0]+'{'+f[1].length+',}\\s*$');while(i<lines.length&&!end.test(lines[i]))content.push(lines[i++]);if(i<lines.length)i++;else warn.add('An unclosed code fence was imported as code.');out.push(node('codeBlock',content.length&&content.join('\n')?[{type:'text',text:content.join('\n')}]:[],{language:f[2].trim().split(/\s+/)[0].slice(0,80)||null}));continue}
  const h=heading(s);if(h){if(h[1].length>3)warn.add('Heading levels 4–6 are mapped to Kano subheadings.');out.push(node('heading',inline(h[2]),{level:h[1].length>=3?3:2}));i++;continue}
  if(i+1<lines.length&&/^\s*(={3,}|-{3,})\s*$/.test(lines[i+1])&&!hr(s)&&!listMatch(s)){out.push(node('heading',inline(s.trim()),{level:lines[i+1].includes('=')?2:3}));i+=2;continue}
  if(hr(s)){out.push(node('horizontalRule'));i++;continue}
  if(/^\s*>/.test(s)){const quoted:string[]=[];while(i<lines.length&&/^\s*>/.test(lines[i]))quoted.push(lines[i++].replace(/^\s*> ?/,''));const content=await blocks(quoted,warn,resolve,depth+1,resolveLink);out.push(node('blockquote',content.length?content:[paragraph()]));continue}
  const lm=listMatch(s)
  if(lm){const indent=lm[1].length,type=listType(lm),items:JSONContent[]=[];const start=Number(lm[4]||1)
   while(i<lines.length){const m=listMatch(lines[i]);if(!m||m[1].length!==indent||listType(m)!==type)break
    const prefix=lines[i].length-m[5].length,inner=[m[5]];i++
    while(i<lines.length){
     const next=listMatch(lines[i]);if(next&&next[1].length<=indent)break
     if(!lines[i].trim()){const nextNonblank=lines.slice(i+1).findIndex(l=>l.trim());if(nextNonblank<0){i=lines.length;break}const nextLine=lines[i+1+nextNonblank];if((nextLine.match(/^ */)?.[0].length??0)<=indent){i+=nextNonblank+1;break}inner.push('');i++;continue}
     const spaces=lines[i].match(/^ */)?.[0].length??0;if(spaces<=indent)break
     inner.push(lines[i].slice(Math.min(spaces,prefix)));i++
    }
    const content=await blocks(inner,warn,resolve,depth+1,resolveLink);if(!content.length||content[0].type!=='paragraph')content.unshift(paragraph())
    items.push(node(type==='taskList'?'taskItem':'listItem',content,type==='taskList'?{checked:m[3].toLowerCase()==='x'}:undefined))
   }
   out.push(node(type,items,type==='orderedList'?{start}:undefined));continue
  }
  const im=imageLine(s);if(im){let asset:Asset|null=null;const url=im[2]||im[3]
   if(resolve)asset=await resolve(url,unescape(im[1]))
   if(asset)out.push(node('kanoImage',[],{assetId:asset.id,name:unescape(im[1])||asset.name,mime:asset.mime,width:asset.width,height:asset.height}))
   else{warn.add('Images without a supported local attachment are retained as text; external URLs are never downloaded.');out.push(paragraph([{type:'text',text:'[Image: '+(unescape(im[1])||url)+'] ('+url+')'}]))}
   i++;continue
  }
  if(s.includes('|')&&tableSep(lines[i+1]??'')){warn.add('Tables are imported as readable rows because Kano does not yet have table editing.');const rows=[s];i+=2;while(i<lines.length&&lines[i].includes('|')&&lines[i].trim())rows.push(lines[i++]);for(const row of rows)out.push(paragraph(inline(row.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim()).join(' · '))));continue}
  const p=[s];i++;while(i<lines.length&&!boundary(i)){p.push(lines[i]);i++}
  if(p.some(hasImage))warn.add('Inline images are retained as text; put a Markdown image on its own line to attach a local file.')
  out.push(paragraph(inline(p.map(l=>l.replace(/ {2,}$/,'')).join('\n'))))
 }
 return out
}
export async function importMarkdownText(source:string,filename:string,resolve?:ImageResolver,resolveLink?:NoteLinkResolver):Promise<{note:ImportedNote;warnings:string[]}>{
 if(new TextEncoder().encode(source).length>MIB)throw Error('Markdown or text files must be 1 MiB or less')
 const warn=new Set<string>(),fallback=filename.split('/').pop()!.replace(/\.(md|markdown|txt)$/i,'')||'Imported note'
 source=source.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')
 let title=fallback,tags:ImportedNote['tags'],content:JSONContent[]
 if(/\.txt$/i.test(filename)){content=source.split(/\n{2,}/).map(p=>paragraph(p.split('\n').flatMap((t,i)=>[...(i?[{type:'hardBreak'}]:[]),...(t?[{type:'text',text:t}]:[])])));if(!content.length)content=[paragraph()]}
 else{
  const lines=source.replace(/\t/g,'    ').split('\n')
  const front=lines[0]==='---'?lines.slice(1).findIndex(l=>l==='---'):-1
  if(front>=0&&front<100){
   const meta=lines.slice(1,front+1),recognized=meta.every(l=>!l.trim()||/^(title|tags):\s*/i.test(l))
   if(recognized){for(const l of meta){const t=l.match(/^title:\s*(.*)$/i);if(t)title=t[1].replace(/^["']|["']$/g,'').trim()||title;const k=l.match(/^tags:\s*\[(.*)\]$/i);if(k)tags=k[1].split(',').map(name=>({name:name.trim().replace(/^["']|["']$/g,'')})).filter(t=>t.name)}lines.splice(0,front+2)}
   else warn.add('Unrecognized front matter was kept as note text.')
  }
  while(lines.length&&!lines[0].trim())lines.shift()
  const first=lines[0]?.match(/^#\s+(.+)$/);if(first){title=unescape(first[1]);lines.shift()}
  content=await blocks(lines,warn,resolve,0,resolveLink)
 }
 const document=node('doc',content.length?content:[paragraph()]);validateDocument(document)
 if(title.length>4096)warn.add('The imported title was shortened to 4,096 characters.');return {note:{title:title.slice(0,4096),document,source:filename,...(tags?{tags}: {})},warnings:[...warn]}
}
const escapeText=(s:string)=>s.replace(/[\\`*_~\[\]<>#]/g,'\\$&').replace(/(^|\n)(\s*)([-+]|\d+[.)])(?=\s)/g,'$1$2\\$3')
const escapeAlt=(s:string)=>s.replace(/[\[\]\\\n\r]/g,' ')
function exportInline(n:JSONContent,linkPath?:(id:string)=>string|undefined):string{
 if(n.type==='hardBreak')return '  \n'
 if(n.type!=='text')return (n.content??[]).map(x=>exportInline(x,linkPath)).join('')
 let text=n.text??'',marks=n.marks??[]
 if(marks.some(m=>m.type==='code')){const size=Math.max(1,...Array.from(text.matchAll(/`+/g),m=>m[0].length))+1,token='`'.repeat(size);return token+' '+text+' '+token}
 text=escapeText(text)
 for(const m of marks){const pair:Record<string,[string,string]>={bold:['**','**'],italic:['*','*'],strike:['~~','~~'],underline:['<u>','</u>']};if(pair[m.type])text=pair[m.type][0]+text+pair[m.type][1]}
 const noteLink=marks.find(m=>m.type==='noteLink'),path=noteLink&&linkPath?.(String(noteLink.attrs?.noteId));return path?'['+text+']('+path+')':text
}
export function exportMarkdownDocument(doc:JSONContent,imagePath?:(id:string)=>string|undefined,linkPath?:(id:string)=>string|undefined):string{
 function render(n:JSONContent):string{
  const kids=n.content??[]
  switch(n.type){
  case 'doc':return kids.map(render).join('\n\n')
  case 'paragraph':return kids.map(x=>exportInline(x,linkPath)).join('')
  case 'heading':return '#'.repeat(Number(n.attrs?.level)||2)+' '+kids.map(x=>exportInline(x,linkPath)).join('')
  case 'blockquote':return kids.map(render).join('\n\n').split('\n').map(x=>'> '+x).join('\n')
  case 'codeBlock':{const body=kids.map(x=>x.text??'').join(''),len=Math.max(2,...Array.from(body.matchAll(/`+/g),m=>m[0].length))+1,token='`'.repeat(len);return token+(n.attrs?.language||'')+'\n'+body+'\n'+token}
  case 'bulletList':case 'orderedList':case 'taskList':return kids.map((item,i)=>{const marker=n.type==='orderedList'?String((Number(n.attrs?.start)||1)+i)+'. ':n.type==='taskList'?'- ['+(item.attrs?.checked?'x':' ')+'] ':'- ';const parts=(item.content??[]).map(render);return marker+parts.join('\n').split('\n').map((line,j)=>j?' '.repeat(marker.length)+line:line).join('\n')}).join('\n')
  case 'horizontalRule':return '---'
  case 'kanoImage':{const id=String(n.attrs?.assetId),name=escapeAlt(String(n.attrs?.name??'Image')),path=imagePath?.(id);return path?'!['+name+']('+path+')':'[Image: '+name+']'}
  default:return kids.map(render).join('\n\n')
  }
 }
 return render(doc).trim()
}
export const markdownFile=(title:string,doc:JSONContent,path?:(id:string)=>string|undefined,linkPath?:(id:string)=>string|undefined)=>'# '+escapeText((title||'Untitled note').replace(/[\r\n]+/g,' '))+'\n\n'+exportMarkdownDocument(doc,path,linkPath)+'\n'

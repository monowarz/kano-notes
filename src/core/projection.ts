import type {JSONContent} from '@tiptap/core'
const children=(n:JSONContent)=>(n.content??[])
const inline=(n:JSONContent):string=>{
 if(n.type==='hardBreak')return '  \n'
 if(n.type!=='text')return children(n).map(inline).join('')
 let text=n.text??''
 for(const m of n.marks??[]){if(m.type==='bold')text='**'+text+'**';else if(m.type==='italic')text='*'+text+'*';else if(m.type==='strike')text='~~'+text+'~~';else if(m.type==='underline')text='<u>'+text+'</u>';else if(m.type==='code')text='`'+text+'`'}
 return text
}
function block(n:JSONContent):string{
 switch(n.type){
 case 'doc':return children(n).map(block).join('\n\n')
 case 'heading':return '#'.repeat(Number(n.attrs?.level)||2)+' '+children(n).map(inline).join('')
 case 'paragraph':return children(n).map(inline).join('')
 case 'blockquote':return children(n).map(block).join('\n\n').split('\n').map(x=>'> '+x).join('\n')
 case 'codeBlock':return '```\n'+children(n).map(x=>x.text??'').join('')+'\n```'
 case 'bulletList':case 'orderedList':case 'taskList':return children(n).map((item,i)=>{
  const marker=n.type==='orderedList'?String((Number(n.attrs?.start)||1)+i)+'. ':n.type==='taskList'?'- ['+(item.attrs?.checked?'x':' ')+'] ':'- '
  const content=children(item).map(block).join('\n')
  return marker+content.split('\n').map((s,j)=>j?' '.repeat(marker.length)+s:s).join('\n')
 }).join('\n')
 case 'horizontalRule':return '---'
 case 'kanoImage':return '[Image: '+String(n.attrs?.name??'Image').replace(/[\[\]\r\n]/g,' ')+']'
 default:return children(n).map(block).join('\n')
 }
}
export function markdown(doc:JSONContent){return block(doc).trim()}
export function plainText(n:JSONContent):string{if(n.type==='text')return n.text??'';if(n.type==='kanoImage')return String(n.attrs?.name??'Image');if(n.type==='hardBreak')return '\n';return children(n).map(plainText).join(['paragraph','heading'].includes(n.type??'')?'':' ').trim()}
export function images(n:JSONContent):string[]{return [...(n.type==='kanoImage'?[String(n.attrs?.assetId)]:[]),...children(n).flatMap(images)]}

import type {Editor} from '@tiptap/core'
import type {Node as PMNode} from '@tiptap/pm/model'
import {Selection} from '@tiptap/pm/state'
import {closeHistory} from '@tiptap/pm/history'
import {markdown} from './projection'

type Action='up'|'down'|'duplicate'|'copy'|'delete'
type Block={node:PMNode;pos:number;index:number}
const blocks=(doc:PMNode):Block[]=>{const result:Block[]=[];doc.forEach((node,pos,index)=>result.push({node,pos,index}));return result}
const paths:Record<Action,string>={
 up:'M12 19V5 M5 12l7-7 7 7',down:'M12 5v14 M5 12l7 7 7-7',
 duplicate:'M8 8h12v12H8z M16 8V4H4v12h4',copy:'M9 9h11v11H9z M15 9V4H4v11h5',
 delete:'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5'
}
const svg=(d:string)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',d);s.append(p);return s}
const description=(n:PMNode)=>({paragraph:'paragraph',heading:'heading',bulletList:'bulleted list',orderedList:'numbered list',taskList:'checklist',blockquote:'quote',codeBlock:'code block',kanoImage:'image',horizontalRule:'divider'}[n.type.name]||'block')

// Operations are ordinary ProseMirror transactions. No handles, positions or
// editor-only state are persisted in the document or included in exports.
export function editBlock(editor:Editor,source:number,action:Exclude<Action,'copy'>,target?:number){
 if(!editor.isEditable||editor.view.composing)return false
 const list=blocks(editor.state.doc),b=list[source];if(!b)return false
 let destination=target??(action==='up'?source-1:source+1)
 if((action==='up'||action==='down')&&(destination<0||destination>=list.length||destination===source))return false
 const tr=closeHistory(editor.state.tr)
 let pos=b.pos
 if(action==='delete'){
  if(list.length===1)tr.replaceWith(b.pos,b.pos+b.node.nodeSize,editor.schema.nodes.paragraph.create())
  else tr.delete(b.pos,b.pos+b.node.nodeSize)
  pos=Math.min(b.pos,tr.doc.content.size)
 }else if(action==='duplicate'){
  pos=b.pos+b.node.nodeSize;tr.insert(pos,b.node)
 }else{
  tr.delete(b.pos,b.pos+b.node.nodeSize)
  // Inserting before the destination block in the shortened list locates
  // the final index regardless of travel direction.
  const remaining=blocks(tr.doc);pos=remaining[destination]?.pos??tr.doc.content.size
  tr.insert(pos,b.node)
 }
 if(!tr.docChanged||tr.doc.eq(editor.state.doc))return false
 tr.setSelection(Selection.near(tr.doc.resolve(Math.min(pos+1,tr.doc.content.size)),1))
 editor.view.dispatch(tr.scrollIntoView())
 editor.view.dispatch(closeHistory(editor.state.tr).setMeta('addToHistory',false))
 return true
}

export class BlockControls{
 private handle=document.createElement('button')
 private menu=document.createElement('div')
 private marker=document.createElement('div')
 private index=0
 private lastSelection:Selection|null=null
 private lastDoc:PMNode|null=null
 private menuDoc:PMNode|null=null
 private drag:{id:number;startX:number;startY:number;source:number;doc:PMNode;target:number;moving:boolean;timer:number}|null=null
 private suppressClick=0
 private frame=0
 private observer:ResizeObserver
 private dead=false
 constructor(private editor:Editor,private host:HTMLElement,private message:(s:string)=>void){
  this.handle.type='button';this.handle.className='kano-block-handle';this.handle.hidden=true
  this.handle.setAttribute('aria-haspopup','true');this.handle.setAttribute('aria-expanded','false');this.handle.title='Block actions · drag to move'
  this.handle.append(svg('M9 5h.01 M15 5h.01 M9 12h.01 M15 12h.01 M9 19h.01 M15 19h.01'))
  this.menu.className='kano-block-menu';this.menu.hidden=true;this.menu.setAttribute('role','group');this.menu.setAttribute('aria-label','Block actions')
  this.marker.className='kano-block-marker';this.marker.hidden=true
  this.host.append(this.handle,this.menu,this.marker)
  this.observer=new ResizeObserver(()=>this.schedule());this.observer.observe(host)
  this.editor.view.dom.addEventListener('pointermove',this.hover)
  this.editor.view.dom.addEventListener('pointerdown',this.selectTouch)
  this.handle.addEventListener('click',this.click)
  this.handle.addEventListener('contextmenu',this.context)
  this.handle.addEventListener('pointerdown',this.start)
  this.handle.addEventListener('pointermove',this.move)
  this.handle.addEventListener('pointerup',this.end)
  this.handle.addEventListener('pointercancel',this.cancel)
  this.handle.addEventListener('lostpointercapture',this.cancel)
  this.host.addEventListener('keydown',this.key)
  document.addEventListener('pointerdown',this.outside,true)
  this.schedule()
 }
 private elements(){return Array.from(this.editor.view.dom.children).filter((x):x is HTMLElement=>x instanceof HTMLElement&&!x.classList.contains('ProseMirror-gapcursor'))}
 private selectionIndex(){const {selection,doc}=this.editor.state;const pos=selection.$from.depth?selection.$from.before(1):selection.from;const list=blocks(doc);return Math.max(0,list.findIndex(b=>b.pos===pos||pos>=b.pos&&pos<b.pos+b.node.nodeSize))}
 private hover=(e:PointerEvent)=>{
  if(e.pointerType!=='mouse'||!this.editor.isEditable||this.drag||!this.menu.hidden||e.buttons)return
  const el=this.elements().findIndex(x=>x.contains(e.target as globalThis.Node))
  if(el>=0){this.index=el;this.schedule()}
 }
 // Touch can choose a block even when the browser delays or retains its
 // native caret. Do not cancel native selection or ordinary scrolling.
 private selectTouch=(e:PointerEvent)=>{
  if(e.pointerType==='mouse'||!this.editor.isEditable||this.drag)return
  const index=this.elements().findIndex(x=>x.contains(e.target as globalThis.Node))
  if(index>=0){this.index=index;this.schedule()}
 }
 update(){
  if(this.dead)return
  if(!this.editor.isEditable){this.cancel();this.close(false);this.handle.hidden=true;this.lastSelection=null;this.lastDoc=null;return}
  const {doc,selection}=this.editor.state
  const changed=doc!==this.lastDoc||!this.lastSelection?.eq(selection)
  this.lastDoc=doc;this.lastSelection=selection
  if(this.menuDoc&&this.menuDoc!==doc)this.close(false)
  if(this.drag&&this.drag.doc!==doc)this.cancel()
  if(changed&&this.menu.hidden&&!this.drag)this.index=this.selectionIndex()
  this.schedule()
 }
 private schedule(){if(this.dead||this.frame)return;this.frame=requestAnimationFrame(()=>{this.frame=0;this.position()})}
 private position(){
  const list=blocks(this.editor.state.doc),els=this.elements()
  if(!this.editor.isEditable||!list.length||!this.host.isConnected){this.handle.hidden=true;return}
  this.index=Math.min(this.index,list.length-1)
  const el=els[this.index];if(!el){this.handle.hidden=true;return}
  this.handle.hidden=false;const host=this.host.getBoundingClientRect(),r=el.getBoundingClientRect()
  this.handle.style.top=Math.max(0,r.top-host.top+(Math.min(r.height,26)-26)/2)+'px'
  this.handle.setAttribute('aria-label','Block actions: '+description(list[this.index].node)+' '+(this.index+1)+' of '+list.length)
  if(!this.menu.hidden)this.placeMenu(el)
 }
 private placeMenu(el:HTMLElement){
  const r=el.getBoundingClientRect(),host=this.host.getBoundingClientRect(),scroll=this.host.closest('.document-scroll')?.getBoundingClientRect()
  const top=Math.max(scroll?.top??0,window.visualViewport?.offsetTop??0),bottom=Math.min(scroll?.bottom??innerHeight,(window.visualViewport?.offsetTop??0)+(window.visualViewport?.height??innerHeight))
  const height=this.menu.offsetHeight||210
  const below=r.top+32,above=r.top-height-4
  const y=below+height<=bottom?below:above>=top?above:Math.max(top+4,bottom-height-5)
  this.menu.style.top=(y-host.top)+'px'
 }
 private open(){
  if(!this.editor.isEditable||this.editor.view.composing)return
  if(!this.menu.hidden){this.close(true);return}
  const list=blocks(this.editor.state.doc),block=list[this.index];if(!block)return
  this.menuDoc=this.editor.state.doc;this.menu.replaceChildren()
  const title=document.createElement('div');title.className='kano-block-menu-heading';title.textContent=description(block.node);this.menu.append(title)
  const items:Array<[Action,string,boolean]>=[['up','Move up',this.index===0],['down','Move down',this.index===list.length-1],['duplicate','Duplicate block',false],['copy','Copy block',false],['delete','Delete block',false]]
  for(const [action,label,disabled] of items){
   const b=document.createElement('button');b.type='button';b.disabled=disabled;b.className='kano-block-action'+(action==='delete'?' danger':'');b.append(svg(paths[action]),document.createTextNode(label));b.addEventListener('click',()=>void this.perform(action));this.menu.append(b)
  }
  this.menu.hidden=false;this.handle.setAttribute('aria-expanded','true');this.position();this.menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true})
 }
 private close(focus=false){if(this.menu.hidden)return;this.menu.hidden=true;this.menuDoc=null;this.handle.setAttribute('aria-expanded','false');if(focus&&!this.handle.hidden)this.handle.focus({preventScroll:true})}
 private async perform(action:Action){
  const b=blocks(this.editor.state.doc)[this.index]
  if(!b||!this.editor.isEditable||this.menuDoc!==this.editor.state.doc){this.close(false);return}
  const index=this.index
  this.close(false)
  if(action==='copy'){
   try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(markdown({type:'doc',content:[b.node.toJSON()]}));this.message('Block copied as Markdown')}
   catch{this.message('Clipboard unavailable. Select the block text to copy.')}
   if(this.editor.isEditable)this.handle.focus({preventScroll:true})
  }else if(editBlock(this.editor,index,action)){
   this.editor.view.focus();if(action==='delete')this.message('Block deleted · Undo to restore')
  }
 }
 private click=(e:MouseEvent)=>{e.stopPropagation();if(e.detail&&performance.now()<this.suppressClick)return;this.open()}
 private context=(e:MouseEvent)=>{e.preventDefault();e.stopPropagation();if(this.menu.hidden)this.open()}
 private start=(e:PointerEvent)=>{
  if(e.button!==0||!this.editor.isEditable||this.editor.view.composing)return
  e.preventDefault()
  if(!this.menu.hidden){this.close(false);this.suppressClick=performance.now()+350;return}
  const d={id:e.pointerId,startX:e.clientX,startY:e.clientY,source:this.index,doc:this.editor.state.doc,target:this.index,moving:false,timer:0}
  this.drag=d;this.handle.setPointerCapture(e.pointerId)
  if(e.pointerType==='touch')d.timer=window.setTimeout(()=>{if(this.drag===d&&!d.moving){this.cancel();this.suppressClick=performance.now()+700;this.open()}},450)
 }
 private move=(e:PointerEvent)=>{
  const d=this.drag;if(!d||e.pointerId!==d.id)return
  if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<7&&!d.moving)return
  e.preventDefault();clearTimeout(d.timer);d.moving=true;this.handle.classList.add('is-dragging')
  const els=this.elements();let slot=els.findIndex(el=>e.clientY<el.getBoundingClientRect().top+el.getBoundingClientRect().height/2)
  if(slot<0)slot=els.length
  d.target=Math.max(0,Math.min(els.length-1,slot-(slot>d.source?1:0)))
  const rect=(els[slot]??els.at(-1))?.getBoundingClientRect();if(!rect)return
  this.marker.hidden=d.target===d.source
  this.marker.style.top=((slot===els.length?rect.bottom:rect.top)-this.host.getBoundingClientRect().top)+'px'
 }
 private end=(e:PointerEvent)=>{
  const d=this.drag;if(!d||d.id!==e.pointerId)return
  this.cancel()
  this.suppressClick=performance.now()+500
  if(d.moving){if(d.doc===this.editor.state.doc&&d.source!==d.target&&editBlock(this.editor,d.source,'down',d.target))this.editor.view.focus()}
  else this.open()
 }
 private cancel=()=>{
  const d=this.drag;this.drag=null
  if(d){clearTimeout(d.timer);if(this.handle.hasPointerCapture(d.id))this.handle.releasePointerCapture(d.id)}
  this.marker.hidden=true;this.handle.classList.remove('is-dragging')
 }
 private key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!this.menu.hidden){e.preventDefault();e.stopPropagation();this.close(true)}}
 private outside=(e:PointerEvent)=>{if(!this.menu.hidden&&!this.menu.contains(e.target as globalThis.Node)&&!this.handle.contains(e.target as globalThis.Node))this.close(false)}
 destroy(){
  this.dead=true;cancelAnimationFrame(this.frame);this.cancel();this.observer.disconnect()
  document.removeEventListener('pointerdown',this.outside,true)
  this.editor.view.dom.removeEventListener('pointermove',this.hover)
  this.editor.view.dom.removeEventListener('pointerdown',this.selectTouch)
  this.host.removeEventListener('keydown',this.key);this.handle.remove();this.menu.remove();this.marker.remove()
 }
}

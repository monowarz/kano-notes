import {Editor,Extension,Mark,Node,generateJSON,getSchema,getMarkRange,type JSONContent,type Extensions} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import type {Node as PMNode} from '@tiptap/pm/model'
import {Selection,TextSelection} from '@tiptap/pm/state'
import {closeHistory} from '@tiptap/pm/history'
import type {Asset} from './repository'
import {markdown,plainText} from './projection'
import {validNoteTarget} from './connections'
import {BlockControls} from './block-controls'

type Options={
  onChange:(data:{document:JSONContent;body:string;plain:string})=>void
  onState:()=>void
  onFocus:()=>void
  getAsset:(id:string)=>Promise<Asset|undefined>
  onFiles:(files:File[])=>void
  canCheck:()=>boolean
  onMessage:(message:string)=>void
  resolveNote?:(id:string)=>{title:string;status:'active'|'archived'|'trashed'}|undefined
}
const noop=()=>{}
const idSafe=(value:unknown)=>typeof value==='string'&&/^[a-zA-Z0-9-]{8,100}$/.test(value)
const fmtSize=(size:number)=>size>=1024*1024?(size/1024/1024).toFixed(1)+' MiB':Math.max(1,Math.round(size/1024))+' KiB'
export function downloadAsset(asset:Asset){
 const url=URL.createObjectURL(asset.blob),a=document.createElement('a');a.href=url;a.download=asset.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)
}
// Store only a durable asset ID, not an external URL or base64 image, in the document.
function imageExtension(options?:Options){
 return Node.create({
  name:'kanoImage',group:'block',atom:true,selectable:true,draggable:false,
  addAttributes(){return {assetId:{default:''},name:{default:'Image'},mime:{default:''},width:{default:0},height:{default:0}}},
  parseHTML(){return [{tag:'figure[data-kano-asset]',getAttrs:element=>{if(!(element instanceof HTMLElement)||!idSafe(element.dataset.kanoAsset))return false;return {assetId:element.dataset.kanoAsset,name:(element.dataset.name||'Image').slice(0,120),mime:element.dataset.mime||'',width:Number(element.dataset.width)||0,height:Number(element.dataset.height)||0}}}]},
  renderHTML({node}){return ['figure',{'data-kano-asset':node.attrs.assetId,'data-name':node.attrs.name,'data-mime':node.attrs.mime,'data-width':node.attrs.width,'data-height':node.attrs.height},['figcaption',String(node.attrs.name)]]},
  addNodeView(){
   return ({node,editor,getPos})=>{
    const figure=document.createElement('figure');figure.className='kano-media';figure.contentEditable='false'
    const visual=document.createElement('div');visual.className='media-visual'
    if(node.attrs.width&&node.attrs.height)visual.style.aspectRatio=String(node.attrs.width)+' / '+String(node.attrs.height)
    const placeholder=document.createElement('div');placeholder.className='media-placeholder';placeholder.textContent='Loading image…';visual.append(placeholder)
    const caption=document.createElement('figcaption');caption.className='media-caption'
    const name=document.createElement('span');name.className='media-name';name.textContent=node.attrs.name
    const controls=document.createElement('div');controls.className='media-controls'
    const button=(text:string,label:string,fn:()=>void)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',e=>{e.stopPropagation();fn()});return b}
    let asset:Asset|undefined,dead=false,urls:string[]=[]
    const url=(blob:Blob)=>{const u=URL.createObjectURL(blob);urls.push(u);return u}
    const download=button('Download','Download image',()=>{if(asset){downloadAsset({...asset,name:String(node.attrs.name||asset.name)});options?.onMessage('Image download started')}});download.disabled=true
    const remove=button('Remove','Remove image',()=>{if(!editor.isEditable)return;const pos=getPos();if(typeof pos==='number')editor.chain().focus().command(({tr})=>{closeHistory(tr);return true}).deleteRange({from:pos,to:pos+node.nodeSize}).run()});remove.className='media-remove'
    controls.append(download,remove);caption.append(name,controls);figure.append(visual,caption)
    if(options&&idSafe(node.attrs.assetId))options.getAsset(node.attrs.assetId).then(found=>{
      if(dead)return
      if(!found){placeholder.textContent='Image not available on this device';return}
      asset=found;name.textContent=String(node.attrs.name||found.name)+' · '+fmtSize(found.blob.size);download.disabled=false
      const img=document.createElement('img');img.alt=found.name;img.decoding='async';img.draggable=false;img.width=found.width;img.height=found.height
      img.addEventListener('error',()=>{if(!dead)placeholder.textContent='Unable to display stored image'})
      const original=url(found.blob),poster=found.poster?url(found.poster):original
      let playing=found.mime!=='image/gif'
      img.src=playing?original:poster;visual.replaceChildren(img)
      if(found.mime==='image/gif'){
       let toggle:HTMLButtonElement
       const sync=()=>{toggle.textContent=playing?'Pause GIF':'Play GIF';toggle.setAttribute('aria-label',toggle.textContent);toggle.setAttribute('aria-pressed',String(playing))}
       toggle=button('Play GIF','Play GIF',()=>{playing=!playing;img.src=playing?original:poster;sync()});toggle.className='gif-toggle';sync();visual.append(toggle)
      }
    }).catch(()=>{if(!dead)placeholder.textContent='Could not load local image'})
    else placeholder.textContent='Image not available'
    return {dom:figure,stopEvent:event=>!!(event.target as HTMLElement)?.closest('button'),ignoreMutation:()=>true,destroy(){dead=true;for(const u of urls)URL.revokeObjectURL(u)}}
   }
  }
 })
}
const NaturalEnter=Extension.create({
 name:'kanoNaturalEnter',priority:10000,
 addKeyboardShortcuts(){
  return {Enter:()=>{
   const editor=this.editor
   if(editor.view.composing)return false
   const {selection}=editor.state
   if(!(selection instanceof TextSelection))return false
   const listType=editor.isActive('taskItem')?'taskItem':editor.isActive('listItem')?'listItem':null
   const reset=(chain:ReturnType<Editor['chain']>)=>chain.command(({tr})=>{tr.setStoredMarks([]);return true}).run()
   if(listType){
    if(selection.$from.parent.type.name==='paragraph'&&selection.$from.parent.textContent.trim()===''&&selection.empty){
      return reset(editor.chain().liftListItem(listType))
    }
    return reset(editor.chain().splitListItem(listType))
   }
   // Split the textblock (keeping right-hand text), then make the new block a paragraph.
   // Only the new block leaves a quote, never earlier quote paragraphs.
   const quote=editor.isActive('blockquote')
   // setParagraph can report false if the split already produced a paragraph.
   // The split was still applied; returning false would run the default Enter
   // handler too, inserting an unwanted blank line.
   const chain=editor.chain().splitBlock({keepMarks:false}).command(({commands})=>{commands.setParagraph();return true})
   if(quote)chain.lift('blockquote')
   return reset(chain)
  }}
 }
})
function taskExtension(options?:Options){
 // The read-only checkbox handler receives a live node position, so repeated
 // toggles and duplicate task labels never depend on matching stale nodes.
 return TaskItem.extend({
  addNodeView(){
   return ({node,editor,getPos})=>{
    const li=document.createElement('li');li.dataset.type='taskItem'
    const label=document.createElement('label');label.contentEditable='false'
    const checkbox=document.createElement('input');checkbox.type='checkbox'
    const content=document.createElement('div')
    const sync=(item:PMNode)=>{li.dataset.checked=String(!!item.attrs.checked);checkbox.checked=!!item.attrs.checked;checkbox.disabled=!(editor.isEditable||options?.canCheck());checkbox.setAttribute('aria-label','Task: '+(item.textContent.trim()||'Empty task'))}
    label.append(checkbox);li.append(label,content);sync(node)
    checkbox.addEventListener('mousedown',e=>e.preventDefault())
    checkbox.addEventListener('change',()=>{
      const pos=getPos();if(typeof pos!=='number')return
      const item=editor.state.doc.nodeAt(pos);if(!item||item.type.name!=='taskItem')return
      if(!editor.isEditable&&!options?.canCheck()){sync(item);return}
      const tr=editor.state.tr.setNodeMarkup(pos,undefined,{...item.attrs,checked:checkbox.checked})
      editor.view.dispatch(closeHistory(tr))
    })
    return {dom:li,contentDOM:content,update:next=>{if(next.type.name!=='taskItem')return false;sync(next);return true},stopEvent:event=>label.contains(event.target as globalThis.Node),ignoreMutation:mutation=>mutation.type!=='selection'&&!content.contains(mutation.target)}
   }
  }
 }).configure({nested:true,HTMLAttributes:{'data-type':'taskItem'}})
}
// An inert span rather than an href; it can only navigate inside the personal editor.
const NoteLink=Mark.create({
 name:'noteLink',inclusive:false,excludes:'noteLink',
 addAttributes(){return {noteId:{default:null,parseHTML:el=>el.getAttribute('data-kano-note-link'),renderHTML:attrs=>({'data-kano-note-link':attrs.noteId})}}},
 parseHTML(){return [{tag:'span[data-kano-note-link]',getAttrs:el=>validNoteTarget(el.getAttribute('data-kano-note-link'))?null:false}]},
 renderHTML({HTMLAttributes}){return ['span',{...HTMLAttributes,class:'kano-note-link'},0]}
})
export type LinkSelection={from:number;to:number;label:string;target?:string;doc:PMNode}
function extensions(options?:Options):Extensions{
 return [
  StarterKit.configure({heading:{levels:[2,3]},link:false,undoRedo:{depth:100,newGroupDelay:500},trailingNode:{notAfter:['paragraph','heading','blockquote','bulletList','orderedList','taskList','codeBlock','horizontalRule']}}),
  TaskList,taskExtension(options),NaturalEnter,imageExtension(options),NoteLink
 ]
}
let validationSchema:ReturnType<typeof getSchema>|undefined
export function validateDocument(doc:JSONContent){
 if(doc?.type!=='doc')throw Error('Invalid note document')
 const stack:JSONContent[]=[doc]
 while(stack.length){const n=stack.pop()!;for(const mark of n.marks??[])if(mark.type==='noteLink'&&(n.type!=='text'||!validNoteTarget(mark.attrs?.noteId)||Object.keys(mark.attrs??{}).some(k=>k!=='noteId')||Object.keys(mark).some(k=>!['type','attrs'].includes(k))))throw Error('Invalid internal note link');for(const child of n.content??[])stack.push(child)}
 ;(validationSchema??=getSchema(extensions())).nodeFromJSON(doc).check()
}
export function migrateHTML(html:string){
 const template=document.createElement('template');template.innerHTML=html
 template.content.querySelectorAll('ul[data-task="true"]').forEach(list=>{list.setAttribute('data-type','taskList');list.querySelectorAll(':scope > li').forEach(li=>{li.setAttribute('data-type','taskItem');li.querySelectorAll('input').forEach(input=>input.remove())})})
 return generateJSON(template.innerHTML,extensions())
}
export function emptyDocument():JSONContent{return {type:'doc',content:[{type:'paragraph'}]}}
const activeNames:Record<string,string>={paragraph:'paragraph',heading:'heading',quote:'blockquote',code:'codeBlock',list:'bulletList',ordered:'orderedList',check:'taskList',bold:'bold',italic:'italic',underline:'underline',strike:'strike'}
export class EditorSession{
  host:HTMLElement
  editor:Editor
  private options:Options
  private blockControls?:BlockControls
  constructor(initial:JSONContent,options:Options){
    this.options=options
    this.host=document.createElement('article');this.host.id='note-body';this.host.className='reading-content editor-host'
    let editor:Editor
    const stateUpdate=()=>{if(!editor)return;this.decorate();options.onState()}
    editor=new Editor({
      element:this.host,extensions:extensions(options),
      content:initial,editable:false,injectCSS:true,enableInputRules:false,enablePasteRules:false,
      editorProps:{
       attributes:{class:'kano-prosemirror','aria-label':'Note content','aria-multiline':'true',spellcheck:'true'},
       // Never load pasted external media or executable markup; the schema accepts only safe text structure.
       transformPastedHTML:html=>{
        const t=document.createElement('template');t.innerHTML=html
        t.content.querySelectorAll('script,style,iframe,object,embed,svg,math,img,video,audio,figure,form,input,button').forEach(x=>x.remove())
        t.content.querySelectorAll('*').forEach(x=>{for(const a of Array.from(x.attributes))if(a.name.startsWith('on')||['src','srcset','href','style'].includes(a.name))x.removeAttribute(a.name)})
        return t.innerHTML
       },
       handlePaste:(_view,event)=>{const files=Array.from(event.clipboardData?.files??[]);if(!files.length)return false;event.preventDefault();options.onFiles(files);return true},
       handleDrop:(_view,event)=>{const files=Array.from(event.dataTransfer?.files??[]);if(!files.length)return false;event.preventDefault();options.onFiles(files);return true}
      },
      onUpdate:({editor:e})=>{const document=e.getJSON();this.decorate();options.onChange({document,body:markdown(document),plain:plainText(document)});options.onState()},
      onTransaction:stateUpdate,onSelectionUpdate:stateUpdate,onFocus:()=>options.onFocus()
    })
    this.editor=editor;this.blockControls=new BlockControls(editor,this.host,options.onMessage);this.decorate()
  }
  decorate(){
    if(!this.editor)return
    this.blockControls?.update();this.host.dataset.empty=String(this.editor.isEmpty)
    this.host.querySelectorAll('h2,h3').forEach((h,i)=>h.id='kano-heading-'+i)
    if(!this.editor.isEditable&&!this.options.canCheck())this.host.querySelectorAll<HTMLInputElement>('li[data-type=taskItem] input').forEach(i=>i.disabled=true)
    for(const link of this.host.querySelectorAll<HTMLElement>('[data-kano-note-link]')){
      const id=link.dataset.kanoNoteLink??'',target=this.options.resolveNote?.(id),editing=this.editor.isEditable
      const status=target?.status??'missing',title=target?.title??'Note unavailable'
      link.dataset.linkStatus=status;link.title=title+(status==='archived'?' (archived)':status==='trashed'?' (in Trash)':status==='missing'?' (missing)':'')+(editing?' · Select text to edit link':'')
      if(!editing){link.setAttribute('role','link');link.tabIndex=0;link.setAttribute('aria-label',(link.textContent||'Linked note')+' · '+title+(status==='active'?'':' · '+status));link.setAttribute('aria-disabled',String(status==='missing'||status==='trashed'))}else{link.removeAttribute('role');link.removeAttribute('tabindex');link.removeAttribute('aria-label');link.removeAttribute('aria-disabled')}
    }

  }
  setEditable(editable:boolean){
    this.editor.setEditable(editable,false)
    this.host.classList.toggle('rich-editor',editable)
    this.host.dataset.editing=String(editable)
    this.editor.view.dom.setAttribute('role',editable?'textbox':'article')
    this.host.querySelectorAll<HTMLInputElement>('li[data-type=taskItem] input').forEach(i=>i.disabled=!editable&&!this.options.canCheck())
    this.decorate()
  }
  focus(position:'start'|'end'|undefined=undefined){
    const {state,view}=this.editor
    if(position){const selection=position==='start'?Selection.atStart(state.doc):Selection.atEnd(state.doc);view.dispatch(state.tr.setSelection(selection))}
    // Do not queue a delayed editor focus that can steal focus from the title after a click.
    view.focus()
  }
  state(){return Object.fromEntries(Object.entries(activeNames).map(([k,v])=>[k,this.editor.isActive(v)]))}
  canUndo(){return this.editor.can().undo()}
  canRedo(){return this.editor.can().redo()}
  undo(){this.editor.chain().focus().undo().run()}
  redo(){this.editor.chain().focus().redo().run()}
  format(kind:string){
    if(!this.editor.isEditable)return
    const e=this.editor.chain().focus(undefined,{scrollIntoView:false}).command(({tr})=>{closeHistory(tr);return true})
    switch(kind){case 'paragraph':e.clearNodes().setParagraph().run();break;case 'heading':e.toggleHeading({level:2}).run();break;case 'bold':e.toggleBold().run();break;case 'italic':e.toggleItalic().run();break;case 'underline':e.toggleUnderline().run();break;case 'strike':e.toggleStrike().run();break;case 'quote':e.toggleBlockquote().run();break;case 'code':e.toggleCodeBlock().run();break;case 'list':e.toggleBulletList().run();break;case 'ordered':e.toggleOrderedList().run();break;case 'check':e.toggleTaskList().run();break}
    this.options.onState()
  }
  linkSelection():LinkSelection|null{
    if(!this.editor.isEditable)return null
    const {selection,doc,schema}=this.editor.state
    if(!(selection instanceof TextSelection)||!selection.$from.sameParent(selection.$to)||selection.$from.parent.type.name==='codeBlock')return null
    let {from,to}=selection
    const type=schema.marks.noteLink
    if(selection.empty){const range=getMarkRange(selection.$from,type);if(range){from=range.from;to=range.to}}
    let target:string|undefined,hasCode=false
    doc.nodesBetween(from,to,(node)=>{if(node.isText){if(node.marks.some(m=>m.type.name==='code'))hasCode=true;const found=node.marks.find(m=>m.type===type);if(found&&validNoteTarget(found.attrs.noteId))target=found.attrs.noteId}})
    if(hasCode||selection.empty&&this.editor.isActive('code'))return null
    return {from,to,label:doc.textBetween(from,to,' '),target,doc}
  }
  applyNoteLink(range:LinkSelection,target:string|null,label=''){
    const {doc,schema,tr}=this.editor.state
    if(!this.editor.isEditable||range.doc!==doc||target!==null&&!validNoteTarget(target))return false
    const type=schema.marks.noteLink
    let {from,to}=range
    if(target===null){if(from===to)return false;tr.removeMark(from,to,type)}
    else{
      if(from===to){const text=label.trim().replace(/[\r\n]+/g,' ').slice(0,4096);if(!text)return false;tr.insertText(text,from,to);to=from+text.length}
      tr.removeMark(from,to,type).addMark(from,to,type.create({noteId:target}))
    }
    tr.setSelection(TextSelection.create(tr.doc,to));tr.removeStoredMark(type);this.editor.view.dispatch(closeHistory(tr));this.editor.view.focus()
    return true
  }
  insertAsset(asset:Asset){
    if(!this.editor.isEditable)return false
    return this.editor.chain().focus(undefined,{scrollIntoView:false}).command(({tr})=>{closeHistory(tr);return true}).insertContent([{type:'kanoImage',attrs:{assetId:asset.id,name:asset.name,mime:asset.mime,width:asset.width,height:asset.height}},{type:'paragraph'}]).run()
  }
  replace(document:JSONContent){this.editor.commands.setContent(document);this.decorate()}
  destroy(){this.blockControls?.destroy();this.editor.destroy();this.host.remove()}
}

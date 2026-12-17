/* Kano Phase 1.2: semantic rich-text preview. Browser contenteditable is the
   interaction demonstrator, not the production ProseMirror schema. No remote dependencies. */
const KanoEditor = (() => {
  const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const inline = value => escape(value).replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/~~([^~]+)~~/g,'<s>$1</s>');
  function fromMarkdown(body=''){
    const lines=String(body).split('\n');let html='',p=[],list='',code=false,codeLines=[];
    const flush=()=>{if(p.length){html+='<p>'+p.join('<br>')+'</p>';p=[]}};
    const close=()=>{if(list){html+='</'+(list==='ol'?'ol':'ul')+'>';list=''}};
    const open=(type,start=1)=>{flush();if(list!==type){close();html+='<'+(type==='ol'?'ol':'ul')+(type==='task'?' data-task="true"':type==='ol'&&start>1?' start="'+start+'"':'')+'>';list=type}};
    lines.forEach(line=>{
      if(/^\x60\x60\x60/.test(line)){flush();close();if(code){html+='<pre><code>'+escape(codeLines.join('\n'))+'</code></pre>';codeLines=[]}code=!code;return}
      if(code){codeLines.push(line);return}
      let m;if(!line.trim()){flush();close();return}
      if((m=line.match(/^(#{1,3})\s+(.+)$/))){flush();close();let tag=m[1].length===3?'h3':'h2';html+='<'+tag+'>'+inline(m[2])+'</'+tag+'>';return}
      if((m=line.match(/^>\s?(.*)$/))){flush();close();html+='<blockquote>'+inline(m[1])+'</blockquote>';return}
      if((m=line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/))){open('task');html+='<li data-checked="'+(m[1].toLowerCase()==='x')+'">'+inline(m[2])+'</li>';return}
      if((m=line.match(/^\s*[-*]\s+(.*)$/))){open('ul');html+='<li>'+inline(m[1])+'</li>';return}
      if((m=line.match(/^\s*(\d+)\.\s+(.*)$/))){open('ol',Number(m[1]));html+='<li>'+inline(m[2])+'</li>';return}
      close();p.push(inline(line));
    });flush();close();if(code)html+='<pre><code>'+escape(codeLines.join('\n'))+'</code></pre>';
    return html||'<p><br></p>';
  }
  const BLOCKS=new Set(['P','H2','H3','BLOCKQUOTE','UL','OL','PRE']);
  const INLINE=new Set(['STRONG','EM','U','S','CODE','BR']);
  function sanitize(html){
    const source=document.createElement('template');source.innerHTML=String(html??'');
    const out=document.createElement('div');
    function walk(node){
      if(node.nodeType===3)return escape(node.nodeValue);
      if(node.nodeType!==1)return '';
      const name=node.tagName.toUpperCase();
      if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','IMG','VIDEO','AUDIO','LINK','META','INPUT','BUTTON','FORM','TEXTAREA','SELECT'].includes(name))return '';
      let content=Array.from(node.childNodes).map(walk).join('');
      let tag={B:'STRONG',I:'EM',STRIKE:'S',DEL:'S',H1:'H2',DIV:'P'}[name]||name;
      if(name==='DIV'&&Array.from(node.children).some(ch=>BLOCKS.has(ch.tagName)||ch.tagName==='DIV'))return content;
      if(name==='SPAN'){
        const style=node.style;
        if(style.fontWeight==='bold'||Number(style.fontWeight)>=600)content='<strong>'+content+'</strong>';
        if(style.fontStyle==='italic')content='<em>'+content+'</em>';
        if((style.textDecoration||style.textDecorationLine).includes('underline'))content='<u>'+content+'</u>';
        if((style.textDecoration||style.textDecorationLine).includes('line-through'))content='<s>'+content+'</s>';
        return content;
      }
      if(tag==='BR')return '<br>';
      if(!BLOCKS.has(tag)&&!INLINE.has(tag)&&tag!=='LI')return content;
      const t=tag.toLowerCase();
      const attrs=tag==='UL'&&node.dataset.task==='true'?' data-task="true"':tag==='OL'&&node.hasAttribute('start')&&Number.isSafeInteger(node.start)&&node.start>0?' start="'+node.start+'"':tag==='LI'&&node.hasAttribute('data-checked')?' data-checked="'+(node.dataset.checked==='true')+'"':'';
      return '<'+t+attrs+'>'+content+'</'+t+'>';
    }
    out.innerHTML=Array.from(source.content.childNodes).map(walk).join('');
    // Top-level text and inline formatting become paragraphs. Preserve semantic blocks.
    let result='', pending='';
    const flush=()=>{if(pending.trim()){result+='<p>'+pending+'</p>'}pending=''};
    Array.from(out.childNodes).forEach(node=>{
      if(node.nodeType===1&&BLOCKS.has(node.tagName)){flush();result+=node.outerHTML}
      else if(node.nodeType===3)pending+=escape(node.nodeValue);
      else if(node.nodeType===1)pending+=node.outerHTML;
    });flush();
    return result||'<p><br></p>';
  }
  function toMarkdown(html){
    const t=document.createElement('template');t.innerHTML=sanitize(html);
    function text(node){
      if(node.nodeType===3)return node.nodeValue;
      if(node.nodeType!==1)return '';
      const body=Array.from(node.childNodes).map(text).join('');
      switch(node.tagName){case 'STRONG':return '**'+body+'**';case 'EM':return '*'+body+'*';case 'U':return '<u>'+body+'</u>';case 'S':return '~~'+body+'~~';case 'CODE':return '\x60'+body+'\x60';case 'BR':return '\n';default:return body}
    }
    const result=Array.from(t.content.children).map(node=>{
      let body=Array.from(node.childNodes).map(text).join('').trimEnd();
      switch(node.tagName){
        case 'P':return body;
        case 'H2':return '## '+body;
        case 'H3':return '### '+body;
        case 'BLOCKQUOTE':return body.split('\n').map(s=>'> '+s).join('\n');
        case 'PRE':return '\x60\x60\x60\n'+node.textContent+'\n\x60\x60\x60';
        case 'UL':case 'OL':return Array.from(node.children).filter(li=>li.tagName==='LI').map((li,i)=>(node.tagName==='OL'?(i+(node.start||1))+'. ':node.dataset.task==='true'?'- ['+(li.dataset.checked==='true'?'x':' ')+'] ':'- ')+Array.from(li.childNodes).map(text).join('').trim()).join('\n');
        default:return body;
      }
    });
    return result.join('\n\n').trim();
  }
  function decorate(root){
    root.querySelectorAll('h2,h3').forEach((h,i)=>h.id='kano-heading-'+i);
    root.querySelectorAll('ul[data-task=true]>li').forEach(li=>{
      if(!li.hasAttribute('data-checked'))li.dataset.checked='false';
      let input=li.querySelector(':scope > input[data-kano-check]');
      if(!input){input=document.createElement('input');input.type='checkbox';input.dataset.kanoCheck='true';input.contentEditable='false';li.prepend(input)}
      input.checked=li.dataset.checked==='true';input.setAttribute('aria-label',li.textContent.trim()||'Checklist item');
    });
  }
  function listEnterAction(text){return String(text??'').replace(/[\u200b\ufeff]/g,'').trim()?'continue':'exit'}
  function resetParagraph(root){
    const sel=window.getSelection();if(!sel||!sel.rangeCount||!root.contains(sel.anchorNode))return false;
    const r=sel.getRangeAt(0);if(!r.collapsed)r.deleteContents();
    const node=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement;
    let li=node?.closest('li');if(li&&!root.contains(li))li=null;
    let block=li||node;while(block&&block.parentElement!==root&&block!==li)block=block.parentElement;
    if(!block||block===root){const p=document.createElement('p');p.append(document.createElement('br'));root.append(p);caret(p);return true}
    if(li&&listEnterAction(li.textContent)==='exit'){
      const list=li.parentElement,after=list.cloneNode(false),p=document.createElement('p');p.append(document.createElement('br'));
      const position=Array.from(list.children).indexOf(li);
      if(list.tagName==='OL')after.start=(list.start||1)+position;
      while(li.nextElementSibling)after.append(li.nextElementSibling);
      list.after(p);li.remove();if(!list.childElementCount)list.remove();
      if(after.childElementCount)p.after(after);caret(p);return true;
    }
    const tail=document.createRange();tail.setStart(r.startContainer,r.startOffset);tail.setEnd(block,block.childNodes.length);
    const fragment=tail.extractContents();fragment.querySelectorAll?.('input').forEach(x=>x.remove());
    const next=document.createElement(li?'li':'p');
    if(fragment.textContent.trim())next.append(fragment);else next.append(document.createElement('br'));
    if(!block.textContent.trim()&&!block.querySelector('br'))block.append(document.createElement('br'));
    if(li&&li.parentElement.dataset.task==='true')next.dataset.checked='false';
    block.after(next);
    decorate(root);
    // The caret sits after a non-editable task checkbox, not inside it.
    const cr=document.createRange();const check=next.querySelector(':scope > input[data-kano-check]');if(check)cr.setStartAfter(check);else cr.setStart(next,0);cr.collapse(true);sel.removeAllRanges();sel.addRange(cr);
    return true;
  }
  function caret(node,end=false){const sel=window.getSelection();const r=document.createRange();r.selectNodeContents(node);r.collapse(!end);sel.removeAllRanges();sel.addRange(r)}
  function setSelection(range,root){if(range&&root.contains(range.startContainer)&&root.contains(range.endContainer)){const s=window.getSelection();s.removeAllRanges();s.addRange(range);return true}return false}
  function taskFormat(root){
    const s=window.getSelection();let node=s?.anchorNode;if(node?.nodeType===3)node=node.parentElement;
    let ul=node?.closest?.('ul');
    if(ul&&root.contains(ul)&&ul.dataset.task==='true'){
      ul.removeAttribute('data-task');ul.querySelectorAll('li').forEach(li=>{li.removeAttribute('data-checked');li.querySelector(':scope > input[data-kano-check]')?.remove()});return;
    }
    if(!ul||!root.contains(ul)){document.execCommand('insertUnorderedList',false);node=window.getSelection()?.anchorNode;if(node?.nodeType===3)node=node.parentElement;ul=node?.closest?.('ul')}
    if(ul&&root.contains(ul)){ul.dataset.task='true';ul.querySelectorAll(':scope > li').forEach(li=>{if(!li.hasAttribute('data-checked'))li.dataset.checked='false'});decorate(root)}
  }
  return {escape,fromMarkdown,sanitize,toMarkdown,decorate,listEnterAction,resetParagraph,caret,setSelection,taskFormat};
})();
if(typeof module!=='undefined')module.exports=KanoEditor;

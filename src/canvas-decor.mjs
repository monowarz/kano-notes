import {linePoints} from './canvas-drawing.mjs';
export const decorDefaults=kind=>({version:1,kind,fontSize:24,align:'left',bold:false,italic:false,color:null,fill:null,stroke:2,dash:false,arrow:'none',direction:'horizontal'});
export const decorIcon={text:'Type',line:'Line',rect:'Square',ellipse:'Circle',legends:'Legends'};
export const decorTitle={text:'Text',line:'Line',rect:'Rectangle',ellipse:'Ellipse',legends:'Legends'};
export function textStyle(d){return 'font-size:'+d.fontSize+'px;text-align:'+d.align+';font-weight:'+(d.bold?700:400)+';font-style:'+(d.italic?'italic':'normal')+';color:'+(d.color||'currentColor')+';background:'+(d.fill||'transparent')}
export function decorMarkup(d,n,escape){
 const color=d.color||'currentColor',fill=d.fill||'transparent';
 if(d.kind==='text')return '<div class="kv-decor-text-content" style="'+textStyle(d)+'">'+(n.plain||n.body?escape(n.plain||n.body):'<span class="kv-text-placeholder">Type here</span>')+'</div>';
 if(d.kind==='line'){
 const p=n.museumCanvas||{w:180,h:16},id='kvarrow-'+escape(n.id),[x1,y1,x2,y2]=linePoints(p,d),coords=' x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"';
 return '<svg class="kv-decor-line-art" viewBox="0 0 '+p.w+' '+p.h+'" aria-hidden="true" overflow="visible"><defs><marker id="'+id+'" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="'+color+'"/></marker></defs><line class="kv-line-hit"'+coords+' stroke="transparent" stroke-width="'+Math.max(16,d.stroke+10)+'" vector-effect="non-scaling-stroke"/><line class="kv-line-visible"'+coords+' stroke="'+color+'" stroke-width="'+d.stroke+'" stroke-linecap="round" '+(d.dash?'stroke-dasharray="'+(d.stroke*3)+' '+(d.stroke*2.4)+'" ':'')+(['end','both'].includes(d.arrow)?'marker-end="url(#'+id+')" ':'')+(['start','both'].includes(d.arrow)?'marker-start="url(#'+id+')"':'')+'/></svg>';
 }
 return '<div class="kv-decor-shape '+(d.kind==='ellipse'?'ellipse':'')+'" style="border:'+d.stroke+'px '+(d.dash?'dashed':'solid')+' '+color+';background:'+fill+'"></div>';
}
export function updateLine(el,p,d){
 const svg=el.querySelector('.kv-decor-line-art');if(!svg)return;
 const pts=linePoints(p,d);svg.setAttribute('viewBox','0 0 '+p.w+' '+p.h);
 for(const line of svg.querySelectorAll('line'))for(const [i,k] of ['x1','y1','x2','y2'].entries())line.setAttribute(k,String(pts[i]));
 for(let i=0;i<2;i++){const h=el.querySelector('[data-kv-point="'+i+'"]');if(h){h.style.left=pts[i*2]+'px';h.style.top=pts[i*2+1]+'px'}}
}

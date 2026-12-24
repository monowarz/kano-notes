export const decorDefaults=kind=>({version:1,kind,fontSize:24,align:'left',bold:false,italic:false,color:null,fill:null,stroke:2,dash:false,arrow:'none',direction:'horizontal'});
export const decorIcon={text:'Type',line:'Line',rect:'Square',ellipse:'Circle',legends:'Legends'};
export const decorTitle={text:'Text',line:'Line',rect:'Rectangle',ellipse:'Ellipse',legends:'Legends'};
export function decorMarkup(d,n,escape){
 const color=d.color||'currentColor',fill=d.fill||'transparent';
 if(d.kind==='text')return '<div class="kv-decor-text-content" style="font-size:'+d.fontSize+'px;text-align:'+d.align+';font-weight:'+(d.bold?700:400)+';font-style:'+(d.italic?'italic':'normal')+';color:'+color+';background:'+fill+'">'+escape(n.plain||n.body||'')+'</div>';
 if(d.kind==='line'){
 const points={horizontal:[4,50,96,50],vertical:[50,4,50,96],diagonal:[4,4,96,96],ascending:[4,96,96,4]}[d.direction],id='kvarrow-'+escape(n.id);
 return '<svg class="kv-decor-line-art" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="'+id+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="'+color+'"/></marker></defs><line x1="'+points[0]+'" y1="'+points[1]+'" x2="'+points[2]+'" y2="'+points[3]+'" stroke="'+color+'" stroke-width="'+d.stroke+'" vector-effect="non-scaling-stroke" '+(d.dash?'stroke-dasharray="6 5" ':'')+(d.arrow!=='none'?'marker-end="url(#'+id+')" ':'')+(d.arrow==='both'?'marker-start="url(#'+id+')"':'')+'/></svg>';
 }
 return '<div class="kv-decor-shape '+(d.kind==='ellipse'?'ellipse':'')+'" style="border:'+d.stroke+'px '+(d.dash?'dashed':'solid')+' '+color+';background:'+fill+'"></div>';
}

// Screen-space contextual inspector. No blocking modal for everyday formatting.
export function formatMarkup(d,icon,theme){
 const btn=(action,label,glyph,pressed)=>'<button type="button" class="kv-format-btn" data-fmt="'+action+'" aria-label="'+label+'" title="'+label+'"'+(pressed===undefined?'':' aria-pressed="'+pressed+'"')+'>'+icon(glyph)+'</button>';
 const color=(field,label,val,def)=>'<label class="kv-fmt-color" title="'+label+'"><span>'+label+'</span><input type="color" data-fmt-field="'+field+'" aria-label="'+label+'" value="'+(val||def)+'"></label>'+btn('reset-'+field,'Reset '+label.toLowerCase(),'RotateCcw');
 const select=(field,label,values)=>'<label class="kv-fmt-field"><span>'+label+'</span><select data-fmt-field="'+field+'" aria-label="'+label+'">'+values.map(([v,l])=>'<option value="'+v+'" '+(d[field]===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>';
 const num=(field,label,min,max)=>'<label class="kv-fmt-field kv-fmt-number"><span>'+label+'</span><input type="number" data-fmt-field="'+field+'" aria-label="'+label+'" min="'+min+'" max="'+max+'" value="'+d[field]+'"></label>';
 const divider='<span class="kv-fmt-divider" aria-hidden="true"></span>';
 const defaults=theme==='dark'?['#e9ede9','#191f1b']:['#222824','#ffffff'];
 const actions=divider+btn('duplicate','Duplicate element','Copy')+btn('remove','Remove from Kanvas','Trash2');
 if(d.kind==='text')return num('fontSize','Size',12,96)+btn('bold','Bold','Bold',d.bold)+btn('italic','Italic','Italic',d.italic)+divider+btn('align-left','Align left','AlignLeft',d.align==='left')+btn('align-center','Align center','AlignCenter',d.align==='center')+btn('align-right','Align right','AlignRight',d.align==='right')+divider+color('color','Text color',d.color,defaults[0])+color('fill','Fill',d.fill,defaults[1])+actions;
 return color('color','Stroke color',d.color,defaults[0])+num('stroke','Width',1,12)+btn('dash','Dashed stroke','Line',d.dash)+divider+(d.kind==='line'?select('arrow','Arrowheads',[['none','None'],['start','Start'],['end','End'],['both','Both']]):color('fill','Fill',d.fill,defaults[1]))+actions;
}

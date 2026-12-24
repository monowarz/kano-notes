/** Optional additive metadata. Missing fields are legacy records, not lost notes. */
import {validCanvas, type CanvasPlacement} from './kanvas'
export type MuseumCollection='library'|'knotes'|'kanvas'
export type MuseumSession={version:1;emoji:string;items:{id:string;placement:CanvasPlacement}[]}
export type CanvasDecor={version:1;kind:'text'|'line'|'rect'|'ellipse'|'legends';fontSize:number;align:'left'|'center'|'right';bold:boolean;italic:boolean;color:string|null;fill:string|null;stroke:number;dash:boolean;arrow:'none'|'start'|'end'|'both';direction:'horizontal'|'vertical'|'diagonal'|'ascending'}
export function validCanvasDecor(value:unknown):value is CanvasDecor{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as CanvasDecor,hex=(c:unknown)=>c===null||typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
 return v.version===1&&['text','line','rect','ellipse','legends'].includes(v.kind)&&Number.isInteger(v.fontSize)&&v.fontSize>=12&&v.fontSize<=96&&['left','center','right'].includes(v.align)&&typeof v.bold==='boolean'&&typeof v.italic==='boolean'&&hex(v.color)&&hex(v.fill)&&Number.isInteger(v.stroke)&&v.stroke>=1&&v.stroke<=12&&typeof v.dash==='boolean'&&['none','start','end','both'].includes(v.arrow)&&['horizontal','vertical','diagonal','ascending'].includes(v.direction)&&Object.keys(v).length===12;
}
export function validCanvasExtras(n:Record<string,unknown>){
 if(n.museumCanvasDecor!==undefined&&(n.museumCollection!=='kanvas'||!validCanvasDecor(n.museumCanvasDecor)))return false;
 if(n.museumColor!==undefined&&n.museumColor!==null&&(typeof n.museumColor!=='string'||!/^#[0-9a-f]{6}$/i.test(n.museumColor)))return false;
 if(n.museumCanvasText!==undefined&&n.museumCanvasText!==true)return false;
 if(n.museumSession===undefined)return true;
 const v=n.museumSession as MuseumSession;return n.museumCollection==='kanvas'&&!!v&&v.version===1&&validSpaceEmoji(v.emoji)&&typeof v.emoji==='string'&&Array.isArray(v.items)&&v.items.length<=1000&&new Set(v.items.map(x=>x?.id)).size===v.items.length&&v.items.every(x=>x&&typeof x.id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x.id)&&!!x.placement&&validCanvas(x.placement,x.id))&&JSON.stringify(v).length<=250000;
}
export const SPACE_EMOJIS=['📁','🌱','💡','📚','🎬','🎨','💻','🎓','🏠','❤️','🌍','✈️','🎵','🧠','💼','📷','✨','🪴','🧩','🏆','🌙','☕','🎯','🗂️','🌻','🦋','🌊','🌿','🔥','⚡','🪐','⭐','🎮','🧘','🏋️','🍜','📝','🎭','🎧','🎸','🧪','🔬','🗺️','💰','🛠️','🚀','🏡','🧳','🎁','🖼️','📌','🧶','🧭','🔖','📐','🍃'] as const
export function validCollection(n:Record<string,unknown>){return validCanvasExtras(n)&&(n.museumCollection===undefined||n.museumCollection==='library'||n.museumCollection==='kanvas'||n.museumCollection==='knotes'&&n.itemType!=='card'&&n.museumSource===undefined&&n.museumTable===undefined)}
export function validSpaceEmoji(v:unknown){return v===undefined||typeof v==='string'&&(SPACE_EMOJIS as readonly string[]).includes(v)}

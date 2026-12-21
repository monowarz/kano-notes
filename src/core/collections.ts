/** Optional additive metadata. Missing fields are legacy records, not lost notes. */
import {validCanvas, type CanvasPlacement} from './kanvas'
export type MuseumCollection='library'|'knotes'|'kanvas'
export type MuseumSession={version:1;emoji:string;items:{id:string;placement:CanvasPlacement}[]}
export function validCanvasExtras(n:Record<string,unknown>){
 if(n.museumColor!==undefined&&n.museumColor!==null&&(typeof n.museumColor!=='string'||!/^#[0-9a-f]{6}$/i.test(n.museumColor)))return false;
 if(n.museumCanvasText!==undefined&&n.museumCanvasText!==true)return false;
 if(n.museumSession===undefined)return true;
 const v=n.museumSession as MuseumSession;return n.museumCollection==='kanvas'&&!!v&&v.version===1&&validSpaceEmoji(v.emoji)&&typeof v.emoji==='string'&&Array.isArray(v.items)&&v.items.length<=1000&&new Set(v.items.map(x=>x?.id)).size===v.items.length&&v.items.every(x=>x&&typeof x.id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x.id)&&!!x.placement&&validCanvas(x.placement,x.id))&&JSON.stringify(v).length<=250000;
}
export const SPACE_EMOJIS=['📁','🌱','💡','📚','🎬','🎨','💻','🎓','🏠','❤️','🌍','✈️','🎵','🧠','💼','📷','✨','🪴','🧩','🏆','🌙','☕','🎯','🗂️','🌻','🦋','🌊','🌿','🔥','⚡','🪐','⭐','🎮','🧘','🏋️','🍜','📝','🎭','🎧','🎸','🧪','🔬','🗺️','💰','🛠️','🚀','🏡','🧳','🎁','🖼️','📌','🧶','🧭','🔖','📐','🍃'] as const
export function validCollection(n:Record<string,unknown>){return validCanvasExtras(n)&&(n.museumCollection===undefined||n.museumCollection==='library'||n.museumCollection==='kanvas'||n.museumCollection==='knotes'&&n.itemType!=='card'&&n.museumSource===undefined&&n.museumTable===undefined)}
export function validSpaceEmoji(v:unknown){return v===undefined||typeof v==='string'&&(SPACE_EMOJIS as readonly string[]).includes(v)}

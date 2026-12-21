/** Optional additive metadata. Missing fields are legacy records, not lost notes. */
export type MuseumCollection='library'|'knotes'
export const SPACE_EMOJIS=['📁','🌱','💡','📚','🎬','🎨','💻','🎓','🏠','❤️','🌍','✈️','🎵','🧠','💼','📷','✨','🪴','🧩','🏆','🌙','☕','🎯','🗂️'] as const
export function validCollection(n:Record<string,unknown>){return n.museumCollection===undefined||n.museumCollection==='library'||n.museumCollection==='knotes'&&n.itemType!=='card'&&n.museumSource===undefined&&n.museumTable===undefined}
export function validSpaceEmoji(v:unknown){return v===undefined||typeof v==='string'&&(SPACE_EMOJIS as readonly string[]).includes(v)}

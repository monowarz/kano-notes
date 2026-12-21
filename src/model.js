/* Kano Phase 2 workspace navigation, metadata and compatibility helpers. */
const KanoModel = (() => {
 const STORAGE_KEY='kano.phase1.workspace.v1_1';
 const LEGACY_STORAGE_KEY='folio.phase1.workspace.v1';
 const DEFAULT_ACCENT='#276749';
 const accentOptions=[['Forest','#276749'],['Ocean','#3268a4'],['Lavender','#7855a6'],['Coral','#b95348'],['Amber','#9a681b'],['Slate','#536675']];
 const colors=['#58856b','#527a9b','#a17a42','#926796','#b36f59','#79948b'];
 const tagPalette=[['Forest','#58856b'],['Teal','#558c8d'],['Blue','#527a9b'],['Lavender','#926796'],['Rose','#b87587'],['Terracotta','#b36f59'],['Amber','#a17a42'],['Slate','#718392'],['Neutral','#93938b']];
 const presetTagColor=c=>tagPalette.some(([,v])=>v===c);
 const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const before=(days,hour=14)=>{const d=new Date();d.setDate(d.getDate()-days);d.setHours(hour,15,0,0);return d.toISOString()};
 const uid=()=>globalThis.crypto?.randomUUID?.()||'note-'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
 const note=(id,title,body,space,tags,days=0,options={})=>({id,title,body,space,tags,created:before(days),updated:before(days),favorite:false,archived:false,trashed:false,daily:null,...options});
 const defaults=()=>normalize({version:1,settings:{appearance:'system',font:'sans',size:16,layout:'grid',sort:'updated',sidebar:false,accent:DEFAULT_ACCENT,onboarding:false},tagLibrary:[],spaces:[
  {id:'personal',name:'Personal',color:colors[0]},{id:'university',name:'University',color:colors[1]},{id:'creative',name:'Creative',color:colors[2]}
 ],notes:[
  note('visual-story','The art of visual storytelling','A frame is never just a frame.\n\nLight, movement, color, and composition all shape how an audience feels before a single word is spoken.\n\n> Every image should ask a question, reveal something, or change the way we see a story.\n\n## Ideas to explore\n- The tension between stillness and movement\n- Using silence as a storytelling device\n- Making a character’s choices visible through space\n\n## Next steps\n- [ ] Watch three opening sequences with the sound off\n- [ ] Collect a small reference board of strong compositions\n- [x] Write down what makes a frame feel intentional','creative',['Film','Research'],0,{favorite:true}),
  note('weekly-list','Things to do this week','- [ ] Review class notes\n- [ ] Organize project footage\n- [x] Send a draft to a friend\n- [ ] Make time for a walk','personal',['Checklist'],0,{favorite:true}),
  note('small-ideas','Small ideas, big possibilities','Collect one interesting observation every day. Don’t worry whether it becomes anything.\n\nMaybe an idea for a creative project, a good line of dialogue, or just an interesting detail.','inbox',['Ideas'],0),
  note('lecture','Entrepreneurship lecture','## Value creation\nStart with a problem worth solving.\n\n- Who experiences the problem?\n- What alternatives do they have?\n- What is the smallest experiment we could run?\n\n## Questions\nWhat is the difference between an idea and a validated opportunity?','university',['Class'],1),
  note('reading','Reading list','Books and essays I want to return to.\n\n- [ ] Read an essay on visual grammar\n- [ ] Find a book on documentary practice\n- [ ] Return to notes on creative habits','personal',['Reading'],2),
  note('editing','Opening sequence research','Look at how an opening sequence establishes the tone before we understand the plot.\n\n## References\nPay attention to framing, pace, sound, and the first significant cut.','creative',['Film'],3),
  note('journal','A few things worth remembering','Make things. Stay curious.\n\nDo more of the work that feels meaningful, even when nobody is looking.','personal',['Journal'],4),
  note('old-notes','Fall semester ideas','A collection of early semester ideas to revisit after finals.','university',['Ideas'],12,{archived:true})
 ],lastId:'visual-story'});
 function validHex(x){return typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x)}
 function tagKey(x){return String(x??'').trim().replace(/^#+/,'').trim().toLocaleLowerCase('en')}
 function normalize(s){
  const set=s.settings||{};s.settings={appearance:'system',font:'sans',size:16,layout:'grid',sort:'updated',sidebar:false,accent:DEFAULT_ACCENT,onboarding:false,...set};
  if(!s.settings.gridDefaultApplied){s.settings.layout='grid';s.settings.gridDefaultApplied=true}
  if(!validHex(s.settings.accent))s.settings.accent=DEFAULT_ACCENT;
  const libs=new Map();
  for(const t of Array.isArray(s.tagLibrary)?s.tagLibrary:[]){const name=String(t.name??'').trim().slice(0,40),key=tagKey(name);if(key&&!libs.has(key))libs.set(key,{key,name,color:validHex(t.color)?t.color:colors[libs.size%colors.length]})}
  for(const n of s.notes||[]){const tags=[];for(const raw of n.tags||[]){const name=String(raw).trim().replace(/^#+/,'').slice(0,40),key=tagKey(name);if(!key)continue;if(!libs.has(key))libs.set(key,{key,name,color:colors[libs.size%colors.length]});const tag=libs.get(key);if(!tags.includes(tag.name))tags.push(tag.name)}n.tags=tags}
  s.tagLibrary=[...libs.values()];return s;
 }
 function ensureTag(s,name,color){const clean=String(name??'').trim().replace(/^#+/,'').trim().slice(0,40),key=tagKey(clean);if(!key)return null;let t=s.tagLibrary.find(t=>t.key===key);if(!t){t={key,name:clean,color:validHex(color)?color:colors[s.tagLibrary.length%colors.length]};s.tagLibrary.push(t)}else if(validHex(color))t.color=color;return t}
 // A draft is committed in one operation; canceling a draft cannot change the workspace.
 // Keep legacy registry records for sync/restore, but expose only actual references.
 function usedTags(s,{includeTrash=false}={}){
  const keys=new Set((s.notes||[]).filter(n=>!n.deleted&&(includeTrash||!n.trashed)).flatMap(n=>(n.tags||[]).map(tagKey)));
  return (s.tagLibrary||[]).filter(t=>keys.has(t.key));
 }
 function commitTags(s,n,library,selected){
  const keys=new Set(Array.from(selected,tagKey));
  const existingUsed=new Set(usedTags(s,{includeTrash:true}).map(t=>t.key));
  const tags=[];
  for(const entry of library){
   const key=tagKey(entry.name);if(!key||(!keys.has(key)&&!existingUsed.has(key)))continue;
   const old=s.tagLibrary.find(t=>t.key===key);
   // Legacy colors survive unchanged; newly chosen colors must be in the palette.
   const color=old?.color===entry.color||presetTagColor(entry.color)?entry.color:old?.color||tagPalette[0][1];
   const t=ensureTag(s,entry.name,color);
   if(t&&keys.has(t.key)&&!tags.includes(t.name))tags.push(t.name);
  }
  update(n,{tags});return tags;
 }
 function snapshot(n){return {title:n.title,body:n.body,rich:typeof n.rich==='string'?n.rich:null}}
 function historyRecord(h,before,after,kind,now=Date.now()){
  if(JSON.stringify(before)===JSON.stringify(after))return h;
  h=h||{past:[],future:[],kind:null,time:0};
  const group=(kind==='body-input'||kind==='title-input')&&h.kind===kind&&now-h.time<550&&h.past.length&&!h.future.length;
  if(!group){h.past.push(before);if(h.past.length>80)h.past.shift()}
  h.future=[];h.kind=kind;h.time=now;return h;
 }
 function historyStep(h,current,direction){
  if(!h)return null;
  const undo=direction==='undo',from=undo?h.past:h.future,to=undo?h.future:h.past;
  if(!from.length)return null;
  const next=from.pop();to.push(current);h.kind=null;h.time=0;return next;
 }
 function tagInfo(s,name){return s.tagLibrary.find(t=>t.key===tagKey(name))||{name,color:colors[0],key:tagKey(name)}}
 function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
 function hex(channels){return '#'+channels.map(x=>Math.round(Math.max(0,Math.min(255,x))).toString(16).padStart(2,'0')).join('')}
 function mix(a,b,t){const x=rgb(a),y=rgb(b);return hex(x.map((v,i)=>v*(1-t)+y[i]*t))}
 function luminance(c){const x=rgb(c).map(v=>{const a=v/255;return a<=.04045?a/12.92:Math.pow((a+.055)/1.055,2.4)});return .2126*x[0]+.7152*x[1]+.0722*x[2]}
 function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
 function deriveAccent(raw,dark=false){
  raw=validHex(raw)?raw.toLowerCase():DEFAULT_ACCENT;
  if(raw===DEFAULT_ACCENT)return dark?{primary:'#8dd7aa',on:'#11251a',accent:'#2a4032',strong:'#36553f'}:{primary:DEFAULT_ACCENT,on:'#ffffff',accent:'#e0ecdf',strong:'#cfe3d0'};
  const base=dark?'#202020':'#fbf8f2',sidebar=dark?'#181818':'#efebe3', target=dark?'#ffffff':'#000000';
  const accent=mix(base,raw,dark?.24:.13),strong=mix(base,raw,dark?.36:.23);
  let primary=raw;for(let i=0;i<=100;i++){primary=mix(raw,target,i/100);if(Math.min(contrast(primary,base),contrast(primary,sidebar),contrast(primary,accent),contrast(primary,strong))>=4.5)break}
  const on=contrast(primary,'#ffffff')>=contrast(primary,'#141414')?'#ffffff':'#141414';return {primary,on,accent,strong};
 }
 const active=n=>!!n&&!n.deleted&&!n.trashed&&!n.archived;
 const liveSpaces=s=>s.spaces.filter(x=>!x.deleted);
 const byId=(s,id)=>s.notes.find(n=>n.id===id&&!n.deleted);
 const spaceById=(s,id)=>liveSpaces(s).find(x=>x.id===id)||{id:'inbox',name:'Unfiled',color:'#79948b'};
 const memberships=(s,n)=>[...new Set([n.space,...(Array.isArray(n.museumSpaceIds)?n.museumSpaceIds:[])])].filter(id=>id!=='inbox'&&liveSpaces(s).some(x=>x.id===id));
 const inSpace=(s,n,id)=>memberships(s,n).includes(id);
 function spacePath(s,id){const path=[],seen=new Set();let current=liveSpaces(s).find(x=>x.id===id);while(current&&!seen.has(current.id)){seen.add(current.id);path.unshift(current);current=liveSpaces(s).find(x=>x.id===current.museumParent)}return path}
 const spaceLabel=(s,id)=>spacePath(s,id).map(x=>x.name).join(' / ')||'Unfiled';
 const children=(s,id)=>liveSpaces(s).filter(x=>(x.museumParent||null)===(id||null));
 const canParent=(s,id,parent)=>!parent||parent!==id&&liveSpaces(s).some(x=>x.id===parent)&&!spacePath(s,parent).some(x=>x.id===id);
 const addSpace=(s,n,id)=>{if(id==='inbox'||!liveSpaces(s).some(x=>x.id===id)||inSpace(s,n,id))return false;if((n.museumSpaceIds||[]).length>=32)return false;update(n,{museumSpaceIds:[...(n.museumSpaceIds||[]),id]});return true};
 const moveSpace=(s,n,id)=>{if(id!=='inbox'&&!liveSpaces(s).some(x=>x.id===id))return {};return {space:id,museumSpaceIds:(n.museumSpaceIds||[]).filter(x=>x!==id)}};
 const removeSpace=(s,n,id)=>{const remaining=memberships(s,n).filter(x=>x!==id),primary=n.space===id?remaining[0]||'inbox':n.space;return {space:primary,museumSpaceIds:remaining.filter(x=>x!==primary)}};
 const itemType=n=>!n?.daily&&n?.museumTable?.version===1&&Array.isArray(n.museumTable.rows)&&Array.isArray(n.museumTable.fields)?'table':!n?.daily&&['link','image','pdf'].includes(n?.museumSource?.type)?n.museumSource.type:n?.itemType==='card'&&!n.daily?'card':'document';
 const collection=n=>n.museumCollection==='kanvas'?'kanvas':itemType(n)==='document'&&(n.museumCollection==='knotes'||n.museumCollection===undefined&&!!n.daily)?'knotes':'library';
 const title=n=>n.title.trim()||(itemType(n)==='card'?(String(n.document?.content?.[0]?.content?.map(t=>t.text||'').join('')||n.plain||n.body||'').trim().split(/\n/)[0].slice(0,72)||'Untitled card'):'Untitled note');
 const excerpt=n=>itemType(n)==='table'?n.museumTable.rows.length+' '+(n.museumTable.rows.length===1?'item':'items')+' · '+n.museumTable.fields.length+' properties':(typeof n.plain==='string'?n.plain:n.body).slice(0,6000).replace(/^#{1,6}\s+/gm,'').replace(/^\s*[-*>]\s*(\[[ xX]\]\s*)?/gm,'').replace(/[*_\x60#]/g,'').trim().replace(/\s+/g,' ').slice(0,480)||(itemType(n)==='link'?(n.museumPreview?.description||n.museumPreview?.author||n.museumSource?.author||'Saved link'):itemType(n)==='pdf'?'PDF saved':itemType(n)==='image'?'Saved image':'Start writing…');
 const words=n=>(typeof n.plain==='string'?n.plain:n.body).trim()?(typeof n.plain==='string'?n.plain:n.body).trim().split(/\s+/).filter(x=>!/^[-#>*]+$/.test(x)).length:0;
 // Cache only immutable string values: in-place edits, restored snapshots and same-tick
 // writes still invalidate correctly. Large table JSON is evaluated only on a search.
 const searchTextCache=new WeakMap(),collator=new Intl.Collator();
 function searchText(n){
  const source=n.museumSource,preview=n.museumPreview;
  const parts=[title(n),n.plain??n.body,n.body,n.tags.join(' '),source?.url,source?.filename,source?.author,preview?.title,preview?.author,preview?.description,source?.moments?.map(m=>m.text).join(' ')];
  const prior=searchTextCache.get(n);
  if(prior&&parts.every((v,i)=>v===prior.parts[i]))return prior.text;
  const text=parts.join(' ').toLowerCase();searchTextCache.set(n,{parts,text});return text;
 }
 function filtered(s,view,q=''){
  const day=view==='today'?localDate():null,spaceId=view.startsWith('space:')?view.slice(6):null;
  const spaces=new Map(liveSpaces(s).map(x=>[x.id,x])),paths=new Map();
  const belongs=(n,id)=>id!=='inbox'&&spaces.has(id)&&(n.space===id||(n.museumSpaceIds||[]).includes(id));
  const path=id=>{if(!paths.has(id)){const names=[],seen=new Set();let x=spaces.get(id);while(x&&!seen.has(x.id)){seen.add(x.id);names.unshift(x.name);x=spaces.get(x.museumParent)}paths.set(id,names.join(' / ')||'Inbox')}return paths.get(id)};
  const search=q.trim().toLowerCase();
  let notes=s.notes.filter(n=>!n.deleted&&(view==='trash'?n.trashed:view==='archive'?n.archived&&!n.trashed:active(n)&&(view==='global'||view==='classic-all'||(view==='all'&&collection(n)==='library')||(view==='klibrary'&&collection(n)==='kanvas')||(view==='knotes'&&collection(n)==='knotes')||(view==='knotes-favorites'&&collection(n)==='knotes'&&n.favorite)||(view==='inbox'&&n.space==='inbox')||(view==='favorites'&&n.favorite)||(view==='today'&&n.daily===day)||spaceId&&belongs(n,spaceId))));
  if(search)notes=notes.filter(n=>{
   const localSpaces=[...new Set([n.space,...(n.museumSpaceIds||[])])].filter(id=>id!=='inbox'&&spaces.has(id));
   const extra=[n.museumTable?JSON.stringify(n.museumTable):'',spaces.get(n.space)?.name||'Inbox',localSpaces.map(path).join(' ')].join(' ').toLowerCase();
   return (searchText(n)+' '+extra).includes(search)
  });
  const sort=s.settings.sort;
  return notes.map(n=>({n,key:sort==='title'?title(n):Date.parse(sort==='created'?n.created:n.updated)})).sort((a,b)=>sort==='title'?collator.compare(a.key,b.key):b.key-a.key).map(x=>x.n);
 }
 const search=(s,q)=>filtered(s,'global',q);
 const create=(s,space='inbox',initial={})=>{const now=new Date().toISOString(),n={id:uid(),title:'',body:'',space,tags:[],created:now,updated:now,favorite:false,archived:false,trashed:false,daily:null,...initial};s.notes.unshift(n);n.tags=n.tags.map(t=>ensureTag(s,t)?.name).filter(Boolean);s.lastId=n.id;return n};
 function daily(s){const day=localDate(),existing=s.notes.find(n=>n.daily===day&&!n.trashed&&!n.deleted);if(existing){existing.archived=false;return existing}return create(s,liveSpaces(s).some(x=>x.id==='personal')?'personal':'inbox',{title:new Intl.DateTimeFormat('en',{weekday:'long',month:'long',day:'numeric'}).format(new Date()),body:'',daily:day,tags:['Daily']})}
 function update(n,patch){Object.assign(n,patch,{updated:new Date().toISOString()});return n}
 function headingIds(body){return body.split('\n').flatMap((line,i)=>{const h=line.match(/^(#{1,3})\s+(.+)$/);return h?[{id:'heading-'+i,text:h[2],level:h[1].length}]:[]})}
 const dateFormats={full:new Intl.DateTimeFormat('en',{month:'long',day:'numeric',year:'numeric'}),short:new Intl.DateTimeFormat('en',{month:'short',day:'numeric'})};
 const formatDate=(value,style='short')=>{const d=new Date(value);if(Number.isNaN(d.getTime()))return 'Unknown date';if(style==='short'&&localDate(d)===localDate())return 'Today';return dateFormats[style==='full'?'full':'short'].format(d)};
 function validate(data){return data&&data.version===1&&Array.isArray(data.notes)&&Array.isArray(data.spaces)&&data.settings&&data.notes.every(n=>typeof n.id==='string'&&typeof n.title==='string'&&typeof n.body==='string'&&Array.isArray(n.tags)&&(n.itemType===undefined||n.itemType==='document'||n.itemType==='card'&&!n.daily))&&data.spaces.every(s=>typeof s.id==='string'&&typeof s.name==='string'&&/^#[0-9a-f]{6}$/i.test(s.color))}
 return {STORAGE_KEY,LEGACY_STORAGE_KEY,DEFAULT_ACCENT,accentOptions,validHex,tagKey,normalize,ensureTag,commitTags,usedTags,tagPalette,presetTagColor,tagInfo,snapshot,historyRecord,historyStep,deriveAccent,contrast,colors,localDate,uid,defaults,active,liveSpaces,byId,spaceById,memberships,inSpace,spacePath,spaceLabel,children,canParent,addSpace,moveSpace,removeSpace,itemType,collection,title,excerpt,words,filtered,search,create,daily,update,headingIds,formatDate,validate};
})();
if(typeof module!=='undefined')module.exports=KanoModel;

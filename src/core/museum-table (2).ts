import {uuid} from './identity'
export const TABLE_TYPES=['text','number','date','select','multi','checkbox','rating','url','relation','checklist'] as const
export type TableFieldType=typeof TABLE_TYPES[number]
export const TABLE_COLORS=['#58856b','#527a9b','#926796','#a17a42','#b36f59','#718392','#558c8d','#b87587','#93938b'] as const
export type TableOption={id:string;label:string;color:string}
export type TableField={id:string;label:string;type:TableFieldType;options?:TableOption[]}
export type ChecklistTask={id:string;text:string;done:boolean}
export type TableValue=string|number|boolean|string[]|ChecklistTask[]|null
export type TableRow={id:string;title:string;done:boolean;values:Record<string,TableValue>}
export type TableLayout='table'|'board'|'calendar'
export type TableView={layout:TableLayout;groupId:string|null;dateId:string|null;sortBy:string|null;sortDir:'asc'|'desc';groupRows:boolean}
export type MuseumTable={version:1;fields:TableField[];rows:TableRow[];view:TableView}
export const TABLE_LIMITS={rows:300,fields:20,options:32,bytes:512*1024,text:4000,title:300}
const isObj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const keys=(x:unknown,allowed:string[])=>isObj(x)&&Object.keys(x).every(k=>allowed.includes(k))
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x)
const text=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length<=max
const named=(x:unknown,max:number)=>text(x,max)&&x.trim().length>0
const uniq=(xs:{id:string}[])=>new Set(xs.map(x=>x.id)).size===xs.length
export function validTableDate(value:unknown):value is string{
 if(typeof value!=='string'||!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value))return false
 const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value
}
export function validTableURL(value:unknown):value is string{
 if(!text(value,2048))return false
 try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password}catch{return false}
}
export const fieldTypeLabel=(t:TableFieldType)=>({text:'Text',number:'Number',date:'Date',select:'Select',multi:'Multi-select',checkbox:'Checkbox',rating:'Rating',url:'URL',relation:'Library item',checklist:'Checklist'})[t]
export function validTableValue(field:TableField,v:unknown):v is TableValue{
 if(v===null)return true
 switch(field.type){
  case 'text':return text(v,TABLE_LIMITS.text)
  case 'number':return typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12
  case 'rating':return typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=5
  case 'date':return validTableDate(v)
  case 'checkbox':return typeof v==='boolean'
  case 'url':return validTableURL(v)
  case 'select':return typeof v==='string'&&!!field.options?.some(o=>o.id===v)
  case 'multi':case 'relation':return Array.isArray(v)&&v.length<=(field.type==='relation'?12:32)&&new Set(v).size===v.length&&v.every(x=>id(x)&&(field.type==='relation'||field.options?.some(o=>o.id===x)))
  case 'checklist':return Array.isArray(v)&&v.length<=30&&v.every(x=>keys(x,['id','text','done'])&&id(x.id)&&named(x.text,300)&&typeof x.done==='boolean')&&uniq(v)
 }
}
export function validateMuseumTable(raw:unknown):raw is MuseumTable{
 if(!isObj(raw)||!keys(raw,['version','fields','rows','view'])||raw.version!==1||!Array.isArray(raw.fields)||raw.fields.length>TABLE_LIMITS.fields||!Array.isArray(raw.rows)||raw.rows.length>TABLE_LIMITS.rows)return false
 const t=raw as unknown as MuseumTable
 if(!t.fields.every(f=>keys(f,['id','label','type','options'])&&id(f.id)&&named(f.label,80)&&TABLE_TYPES.includes(f.type)&&(['select','multi'].includes(f.type)?Array.isArray(f.options)&&f.options.length<=TABLE_LIMITS.options&&f.options.every(o=>keys(o,['id','label','color'])&&id(o.id)&&named(o.label,80)&&TABLE_COLORS.includes(o.color as typeof TABLE_COLORS[number]))&&uniq(f.options):f.options===undefined))||!uniq(t.fields))return false
 const byId=new Map(t.fields.map(f=>[f.id,f]))
 if(!t.rows.every(r=>keys(r,['id','title','done','values'])&&id(r.id)&&text(r.title,TABLE_LIMITS.title)&&typeof r.done==='boolean'&&isObj(r.values)&&Object.entries(r.values).every(([k,v])=>byId.has(k)&&validTableValue(byId.get(k)!,v)))||!uniq(t.rows))return false
 const v=t.view
 if(!keys(v,['layout','groupId','dateId','sortBy','sortDir','groupRows'])||!['table','board','calendar'].includes(v.layout)||!(v.groupId===null||byId.get(v.groupId)?.type==='select')||!(v.dateId===null||byId.get(v.dateId)?.type==='date')||!(v.sortBy===null||v.sortBy==='title'||byId.has(v.sortBy))||!['asc','desc'].includes(v.sortDir)||typeof v.groupRows!=='boolean')return false
 try{return new TextEncoder().encode(JSON.stringify(raw)).length<=TABLE_LIMITS.bytes}catch{return false}
}
export const tableOption=(label:string,color:string=TABLE_COLORS[0]):TableOption=>({id:uuid(),label:label.trim().slice(0,80),color})
export const tableField=(label:string,type:TableFieldType,labels:string[]=[]):TableField=>({id:uuid(),label:label.trim().slice(0,80),type,...(['select','multi'].includes(type)?{options:labels.map((l,i)=>tableOption(l,TABLE_COLORS[i%TABLE_COLORS.length]))}:{})})
type FieldSpec=[string,TableFieldType,string[]?]
const status=['Idea','Next up','In progress','Done'],platforms=['YouTube','Instagram','TikTok','X','LinkedIn','Newsletter','Other'],stages=['Idea','Research','Draft','Review','Ready','Published'],priority=['Low','Medium','High']
const planner=(stage:string[]=stages):FieldSpec[]=>[['Stage','select',stage],['Notes','text'],['Assigned to','text'],['Date','date'],['Tasks','checklist'],['Source','relation']]
export const TABLE_TEMPLATES:{id:string;name:string;description:string;icon:string;layout:TableLayout;fields:FieldSpec[];group?:string;date?:string;groupRows?:boolean}[]=[
 {id:'blank',name:'Blank table',description:'Start with an empty table and add the properties you need.',icon:'Table',layout:'table',fields:[]},
 {id:'todos',name:'To-dos',description:'Keep track of tasks, priorities, and due dates.',icon:'ListChecks',layout:'table',fields:[['Due date','date'],['Priority','select',priority],['Notes','text']]},
 {id:'content',name:'Content planner',description:'Take an idea from first thought to finished content.',icon:'Columns3',layout:'board',fields:[['Status','select',status],['Notes','text'],['Platform','multi',platforms],['Date','date'],['Assigned to','text'],['Source','relation']],group:'Status',date:'Date'},
 {id:'youtube',name:'YouTube planner',description:'Research, script, film, edit, and publish long-form videos.',icon:'Play',layout:'board',fields:planner(['Idea','Research','Script','Film','Edit','Thumbnail','Published']),group:'Stage',date:'Date'},
 {id:'project',name:'Project tracker',description:'Organize tasks, dependencies, and what is blocked.',icon:'ListChecks',layout:'table',fields:[['Status','select',['Not started','In progress','Blocked','Done']],['Due date','date'],['Priority','rating'],['Description','text'],['Source','relation']],group:'Status',date:'Due date',groupRows:true},
 {id:'hooks',name:'Hook bank',description:'Collect, categorize, and rate compelling opening lines.',icon:'Zap',layout:'table',fields:[['Type','select',['Question','Contrarian','Story','Statistic','Other']],['Status','select',['Untested','Testing','Proven']],['Score','rating'],['Notes','text'],['Source','relation']],group:'Type',groupRows:true},
 {id:'written',name:'Written posts',description:'Draft thoughtful posts, threads, and articles.',icon:'FileText',layout:'board',fields:planner(),group:'Stage',date:'Date'},
 {id:'newsletter',name:'Newsletter planner',description:'Plan issues, drafts, review, and send dates.',icon:'Mail',layout:'board',fields:planner(['Idea','Outline','Draft','Review','Scheduled','Sent']),group:'Stage',date:'Date'},
 {id:'short',name:'Short-form planner',description:'Shape hooks, scripts, filming, and editing for short videos.',icon:'Play',layout:'board',fields:planner(['Idea','Hook','Script','Film','Edit','Published']),group:'Stage',date:'Date'},
 {id:'calendar',name:'Content calendar',description:'See your publishing schedule by date, platform, and format.',icon:'CalendarDays',layout:'calendar',fields:[['Status','select',['Idea','Drafting','Scheduled','Published']],['Publish date','date'],['Platform','multi',platforms],['Format','select',['Post','Thread','Carousel','Video','Newsletter']],['Draft or source','relation'],['Link','url']],group:'Status',date:'Publish date'}
]
export function createMuseumTable(templateId='blank',from?:MuseumTable):MuseumTable{
 if(from){const copy=structuredClone(from);copy.rows=[];return copy}
 const spec=TABLE_TEMPLATES.find(x=>x.id===templateId)||TABLE_TEMPLATES[0],fields=spec.fields.map(([label,type,opts])=>tableField(label,type,opts))
 return {version:1,fields,rows:[],view:{layout:spec.layout,groupId:fields.find(x=>x.label===spec.group)?.id??fields.find(x=>x.type==='select')?.id??null,dateId:fields.find(x=>x.label===spec.date)?.id??fields.find(x=>x.type==='date')?.id??null,sortBy:null,sortDir:'asc',groupRows:!!spec.groupRows}}
}
export function newTableRow(title='',values:TableRow['values']={}):TableRow{return {id:uuid(),title:title.slice(0,TABLE_LIMITS.title),done:false,values}}
export function repairTableView(t:MuseumTable){
 if(t.view.groupId!==null&&!t.fields.some(f=>f.id===t.view.groupId&&f.type==='select'))t.view.groupId=t.fields.find(f=>f.type==='select')?.id??null
 if(t.view.dateId!==null&&!t.fields.some(f=>f.id===t.view.dateId&&f.type==='date'))t.view.dateId=t.fields.find(f=>f.type==='date')?.id??null
 if(t.view.sortBy!=='title'&&!t.fields.some(f=>f.id===t.view.sortBy))t.view.sortBy=null
 return t
}
export function tableValueText(f:TableField,v:TableValue|undefined,resolve?:(id:string)=>string):string{
 if(v===null||v===undefined)return ''
 if(f.type==='select')return f.options?.find(x=>x.id===v)?.label||''
 if(f.type==='multi')return (v as string[]).map(id=>f.options?.find(x=>x.id===id)?.label||'').filter(Boolean).join(', ')
 if(f.type==='relation')return (v as string[]).map(x=>resolve?.(x)||'Linked library item').join(', ')
 if(f.type==='checklist')return (v as ChecklistTask[]).map(x=>(x.done?'[x] ':'[ ] ')+x.text).join('; ')
 if(f.type==='checkbox')return v?'Yes':'No'
 if(f.type==='rating')return String(v)+'/5'
 return String(v)
}
export function sortedTableRows(t:MuseumTable,query='',hideDone=false,resolve?:(id:string)=>string,filter?:{field:string;value:string}):TableRow[]{
 const q=query.trim().toLocaleLowerCase()
 const rows=t.rows.filter(r=>(!hideDone||!r.done)&&(!filter||filter.field===''||r.values[filter.field]===filter.value||(Array.isArray(r.values[filter.field])&&(r.values[filter.field] as string[]).includes(filter.value)))&&(!q||[r.title,...t.fields.map(f=>tableValueText(f,r.values[f.id],resolve))].join(' ').toLowerCase().includes(q)))
 const field=t.fields.find(f=>f.id===t.view.sortBy),dir=t.view.sortDir==='asc'?1:-1
 if(field||t.view.sortBy==='title')rows.sort((a,b)=>{const x=field?a.values[field.id]:a.title,y=field?b.values[field.id]:b.title;if(x==null&&y!=null)return 1;if(y==null&&x!=null)return -1;return dir*(typeof x==='number'&&typeof y==='number'?x-y:(field?tableValueText(field,x,resolve):String(x??'')).localeCompare(field?tableValueText(field,y,resolve):String(y??''),undefined,{numeric:true}))})
 return rows
}
export function tableCSV(t:MuseumTable,resolve?:(id:string)=>string){
 const cell=(x:string)=>'"'+(/^[\s]*[=+\-@\t\r\n]/.test(x)?"'"+x:x).replaceAll('"','""')+'"'
 return '\ufeff'+[['Name','Completed',...t.fields.map(f=>f.label)],...t.rows.map(r=>[r.title,r.done?'Yes':'No',...t.fields.map(f=>tableValueText(f,r.values[f.id],resolve))])].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}
// Merge independent row and cell edits. Structural conflicts deliberately remain conflict copies.
// A row removed concurrently with an edit must not silently lose the edited row.
export function mergeMuseumTables(base:MuseumTable|undefined,left:MuseumTable|undefined,right:MuseumTable|undefined):MuseumTable|null{
 if(!base||!left||!right)return null
 const stable=(x:unknown):string=>JSON.stringify(x,(_k,v)=>isObj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
 const eq=(a:unknown,b:unknown)=>stable(a)===stable(b)
 if(!eq(base.fields,left.fields)||!eq(base.fields,right.fields))return null
 const out=structuredClone(right),old=new Map(base.rows.map(r=>[r.id,r])),l=new Map(left.rows.map(r=>[r.id,r])),r=new Map(right.rows.map(r=>[r.id,r]));out.rows=[]
 const pick=(b:unknown,a:unknown,z:unknown)=>eq(a,z)||eq(a,b)?{ok:true,value:z}:eq(z,b)?{ok:true,value:a}:{ok:false,value:z}
 for(const rid of new Set([...r.keys(),...l.keys(),...old.keys()])){
  const b=old.get(rid),a=l.get(rid),z=r.get(rid),p=pick(b,a,z)
  if(p.ok){if(p.value)out.rows.push(structuredClone(p.value as TableRow));continue}
  if(!b||!a||!z)return null
  const merged=structuredClone(z)
  for(const k of ['title','done'] as const){const x=pick(b[k],a[k],z[k]);if(!x.ok)return null;Object.assign(merged,{[k]:x.value})}
  for(const f of base.fields){const x=pick(b.values[f.id],a.values[f.id],z.values[f.id]);if(!x.ok)return null;if(x.value===undefined)delete merged.values[f.id];else merged.values[f.id]=x.value as TableValue}
  out.rows.push(merged)
 }
 // View choices are presentation-only; remote takes precedence on same-field conflicts.
 for(const k of Object.keys(out.view) as (keyof TableView)[]){const x=pick(base.view[k],left.view[k],right.view[k]);Object.assign(out.view,{[k]:x.value})}
 return validateMuseumTable(out)?out:null
}

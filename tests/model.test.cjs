const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../src/model.js');
test('seed data valid and no mutable state shared',()=>{const s=M.defaults(),t=M.defaults();assert(M.validate(s));s.notes[0].title='Changed';assert.notEqual(t.notes[0].title,'Changed')});
test('only live notes appear in All notes',()=>{const s=M.defaults();assert.equal(M.filtered(s,'all').length,7);assert(M.filtered(s,'all').every(M.active))});
test('inbox, creative and favorite filters',()=>{const s=M.defaults();assert.equal(M.filtered(s,'inbox').length,1);assert.equal(M.filtered(s,'space:creative').length,2);assert.equal(M.filtered(s,'favorites').length,2)});
test('search covers content, tags, titles and spaces',()=>{const s=M.defaults();assert(M.search(s,'silence').some(n=>n.id==='visual-story'));assert(M.search(s,'research').some(n=>n.id==='visual-story'));assert(M.search(s,'creative').some(n=>n.id==='editing'))});
test('capture creates in selected space and unique ID',()=>{const s=M.defaults();const a=M.create(s,'creative'),b=M.create(s);assert.notEqual(a.id,b.id);assert.equal(a.space,'creative');assert.equal(b.space,'inbox');assert.equal(s.lastId,b.id);assert.equal(M.title(b),'Untitled note')});
test('daily note creation is idempotent within date',()=>{const s=M.defaults(),a=M.daily(s),b=M.daily(s);assert.equal(a.id,b.id);assert.equal(M.filtered(s,'today').length,1);assert.equal(a.daily,M.localDate())});
test('update retains identity and updates content',()=>{const s=M.defaults(),n=s.notes[0],id=n.id;M.update(n,{title:'Edited',body:'New note body'});assert.equal(n.id,id);assert.equal(n.title,'Edited');assert.equal(n.body,'New note body')});
test('archive hides note without deleting it',()=>{const s=M.defaults(),n=s.notes[0];M.update(n,{archived:true});assert(M.byId(s,n.id));assert(!M.filtered(s,'all').includes(n));assert(M.filtered(s,'archive').includes(n))});
test('trash hides archived note and restores it',()=>{const s=M.defaults(),n=s.notes[0];M.update(n,{archived:true,trashed:true});assert(M.filtered(s,'trash').includes(n));assert(!M.filtered(s,'archive').includes(n));M.update(n,{archived:false,trashed:false});assert(M.filtered(s,'all').includes(n))});
test('sorting by title',()=>{const s=M.defaults();s.settings.sort='title';const names=M.filtered(s,'all').map(M.title);assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b)))});
test('headings map to source line IDs and excerpts are clean',()=>{const body='Intro\n\n## Heading\n- [ ] Item\n### Detail';assert.deepEqual(M.headingIds(body).map(x=>x.id),['heading-2','heading-4']);assert(!M.excerpt({body}).includes('[ ]'))});
test('draft and word count',()=>{assert.equal(M.words({body:''}),0);assert.equal(M.words({body:'hello world'}),2);assert.equal(M.title({title:'  '}),'Untitled note')});
test('JSON storage round trip and validation',()=>{const s=M.defaults();M.create(s,'inbox',{title:'Stored',body:'Text'});const t=JSON.parse(JSON.stringify(s));assert(M.validate(t));assert.equal(M.byId(t,s.lastId).body,'Text');assert(!M.validate({version:1,notes:[],spaces:[{id:'x',name:'x',color:'bad'}],settings:{}}))});
test('saved tag names are unique case-insensitively and color follows tag',()=>{const s=M.defaults();const first=M.ensureTag(s,'Film','#ff00ff'),same=M.ensureTag(s,'film');assert.equal(first,same);assert.equal(M.tagInfo(s,'FILM').color,'#ff00ff');assert.equal(s.tagLibrary.filter(t=>t.key==='film').length,1)});
test('legacy workspace retains notes and gains tag library and preference defaults',()=>{const s=M.defaults();delete s.tagLibrary;delete s.settings.accent;delete s.settings.onboarding;const ids=s.notes.map(n=>n.id);M.normalize(s);assert.deepEqual(s.notes.map(n=>n.id),ids);assert.equal(s.settings.accent,M.DEFAULT_ACCENT);assert(s.tagLibrary.some(t=>t.name==='Film'))});
test('tag names are safe keys and no duplicate case variants',()=>{const s=M.defaults();const t=M.ensureTag(s,'__proto__','#aa4488');assert.equal(t.key,'__proto__');assert.equal(M.tagInfo(s,'__proto__').color,'#aa4488');assert.equal(M.tagLibrary,undefined)});
test('new daily page registers reusable Daily tag',()=>{const s=M.defaults();M.daily(s);assert(s.tagLibrary.some(t=>t.key==='daily'))});
test('accent palette remains legal, contrast-aware in both modes',()=>{for(const c of [...M.accentOptions.map(x=>x[1]),'#ffffff','#000000','#ffff00','#ff0000','#ff00ff','#777777','#00ff00'])for(const dark of [false,true]){const v=M.deriveAccent(c,dark);assert(Object.values(v).every(M.validHex));assert(M.contrast(v.primary,v.on)>=4.5,JSON.stringify({c,dark,v}));assert(M.contrast(v.primary,v.accent)>=4.5,JSON.stringify({c,dark,v}))}});
test('invalid custom accent falls back to default',()=>{assert.deepEqual(M.deriveAccent('url(javascript:1)',true),M.deriveAccent(M.DEFAULT_ACCENT,true))});
test('tag commit creates preset colored tags, selects existing tags, and survives serialization',()=>{
 const s=M.defaults(),n=s.notes[0],draft=s.tagLibrary.map(t=>({...t}));
 draft.push({name:'Film festival',key:'film festival',color:'#b36f59'});
 M.commitTags(s,n,draft,new Set(['film','film festival']));
 assert.deepEqual(n.tags,['Film','Film festival']);
 const reload=M.normalize(JSON.parse(JSON.stringify(s)));
 assert.equal(M.tagInfo(reload,'Film festival').color,'#b36f59');
 assert.equal(M.byId(reload,n.id).tags[1],'Film festival');
});
test('tag draft cancel has no side effect; commit color follows existing tag across notes',()=>{
 const s=M.defaults(),n=s.notes[0],draft=s.tagLibrary.map(t=>({...t}));
 draft.find(t=>t.key==='film').color='#926796';
 assert.notEqual(M.tagInfo(s,'Film').color,'#926796');
 M.commitTags(s,n,draft,new Set(['Research']));
 assert.deepEqual(n.tags,['Research']);
 assert.equal(M.tagInfo(s,'Film').color,'#926796');
 assert(M.byId(s,'editing').tags.includes('Film'));
});
test('tag commit can clear all tags without losing library',()=>{
 const s=M.defaults(),n=s.notes[0];const library=s.tagLibrary.map(t=>({...t}));
 M.commitTags(s,n,library,new Set());assert.equal(n.tags.length,0);assert.equal(s.tagLibrary.length,library.length);
});
test('content history groups a burst, undoes and redoes',()=>{
 const a={title:'A',body:'',rich:null},b={...a,body:'H',rich:'<p>H</p>'},c={...a,body:'Hi',rich:'<p>Hi</p>'};
 let h=M.historyRecord(null,a,b,'body-input',1000);h=M.historyRecord(h,b,c,'body-input',1100);
 assert.equal(h.past.length,1);assert.deepEqual(M.historyStep(h,c,'undo'),a);assert.deepEqual(M.historyStep(h,a,'redo'),c);
});
test('content history separates commands and new typing after pause',()=>{
 const a={title:'A',body:'',rich:null},b={...a,body:'B'},c={...a,body:'BC'},d={...a,body:'BC',rich:'<strong>BC</strong>'};
 let h=M.historyRecord(null,a,b,'body-input',1000);h=M.historyRecord(h,b,c,'body-input',1800);h=M.historyRecord(h,c,d,'command',1900);
 assert.equal(h.past.length,3);assert.deepEqual(M.historyStep(h,d,'undo'),c);assert.deepEqual(M.historyStep(h,c,'undo'),b);
});
test('new edit after undo invalidates redo; no-op and unrelated tags not in snapshot',()=>{
 const a={title:'A',body:'',rich:null},b={...a,body:'B'},c={...a,body:'C'};
 let h=M.historyRecord(null,a,b,'body-input',1000);assert.equal(M.historyRecord(h,b,b,'command'),h);
 M.historyStep(h,b,'undo');h=M.historyRecord(h,a,c,'body-input',1200);assert.equal(h.future.length,0);
 assert.deepEqual(M.snapshot({...a,tags:['X'],space:'inbox'}),a);
});
test('history is capped to 80 undo entries',()=>{
 let h=null,prev={title:'',body:'',rich:null};
 for(let i=0;i<100;i++){const next={...prev,body:String(i)};h=M.historyRecord(h,prev,next,'command',i);prev=next}
 assert.equal(h.past.length,80);
});
test('visible tag choices derive from live references and retain archive/trash metadata safely',()=>{
 const s=M.defaults(),n=M.create(s);const orphan=M.ensureTag(s,'Unused','#58856b');const archive=M.byId(s,'old-notes');archive.tags=['ArchiveOnly'];M.normalize(s)
 assert(!M.usedTags(s).some(t=>t.key===orphan.key));assert(M.usedTags(s).some(t=>t.key==='archiveonly'))
 M.commitTags(s,n,[{key:'temporary',name:'Temporary',color:'#b87587'},{key:'never used',name:'Never used',color:'#58856b'}],new Set(['temporary']))
 assert(!s.tagLibrary.some(t=>t.key==='never used'));assert(M.usedTags(s).some(t=>t.key==='temporary'))
 n.trashed=true;assert(!M.usedTags(s).some(t=>t.key==='temporary'));assert(M.usedTags(s,{includeTrash:true}).some(t=>t.key==='temporary'))
 n.trashed=false;assert(M.usedTags(s).some(t=>t.key==='temporary'))
 M.commitTags(s,n,M.usedTags(s),new Set());assert(!M.usedTags(s).some(t=>t.key==='temporary'));assert(s.tagLibrary.some(t=>t.key==='temporary'))
})
test('new tag drafts reject custom colors but preserve existing historical ones',()=>{
 const s=M.defaults(),n=M.create(s);M.ensureTag(s,'Legacy','#abcdef');n.tags=['Legacy']
 M.commitTags(s,n,[{name:'Legacy',color:'#abcdef'},{name:'New',color:'#ffffff'}],new Set(['legacy','new']))
 assert.equal(M.tagInfo(s,'Legacy').color,'#abcdef');assert(M.presetTagColor(M.tagInfo(s,'New').color))
 M.commitTags(s,n,[{name:'Legacy',color:'#b87587'},{name:'New',color:'#ffffff'}],new Set(['legacy','new']))
 assert.equal(M.tagInfo(s,'Legacy').color,'#b87587')
})

test('legacy documents, explicit cards and daily notes classify without changing identity',()=>{
 const w=M.defaults();assert(w.notes.every(n=>M.itemType(n)==='document'))
 const n=M.create(w,'inbox',{itemType:'card',title:'',body:'A short thought\nSecond line'});const id=n.id
 assert.equal(M.itemType(n),'card');assert.equal(M.title(n),'A short thought')
 assert.equal(M.search(w,'short thought')[0].id,id)
 M.update(n,{itemType:'document'});assert.equal(M.itemType(n),'document');assert.equal(n.id,id)
 assert.equal(M.itemType(M.daily(w)),'document')
})
test('cached search remains complete after same-tick and in-place changes',()=>{
 const s=M.defaults();s.notes=[];const n=M.create(s,'inbox',{title:'Original',body:'a'.repeat(20000)+' rare-tail',tags:['First']});
 assert(M.search(s,'rare-tail').includes(n));assert(M.excerpt(n).length<=480);
 n.body='Replacement';n.tags.push('Second');n.title='New title';
 assert(!M.search(s,'rare-tail').includes(n));assert(M.search(s,'replacement').includes(n));assert(M.search(s,'second').includes(n));assert(M.search(s,'new title').includes(n));
 n.museumTable={version:1,rows:[{name:'row original'}],fields:[]};assert(M.search(s,'row original').includes(n));
 n.museumTable.rows[0].name='Edited row';assert(M.search(s,'edited row').includes(n));assert(!M.search(s,'row original').includes(n));
 n.deleted=true;assert.equal(M.search(s,'edited row').length,0)
});
test('nested membership search reflects space renames and deletions',()=>{
 const s=M.defaults();s.notes=[];s.spaces=[{id:'a',name:'Parent',color:'#abc123'},{id:'b',name:'Child',museumParent:'a',color:'#abc123'}];
 const n=M.create(s,'inbox',{title:'Member',museumSpaceIds:['b']});
 assert(M.filtered(s,'space:b').includes(n));assert(M.search(s,'parent / child').includes(n));
 s.spaces[0].name='Renamed';assert(M.search(s,'renamed / child').includes(n));assert(!M.search(s,'parent / child').includes(n));
 s.spaces[1].deleted=true;assert(!M.filtered(s,'space:b').includes(n));assert(!M.search(s,'renamed / child').includes(n));
});

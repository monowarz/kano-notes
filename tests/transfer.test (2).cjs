const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {ZipReader,createZip,resolvePackagePath,crc32}=require('./generated/zip.js')
const {importMarkdownText,markdownFile}=require('./generated/markdown-transfer.js')
const {exportDocx}=require('./generated/docx-transfer.js')
const {exportNotePackage,importNoteFiles,portableStem}=require('./generated/transfer.js')
const fixture=name=>new Blob([fs.readFileSync(path.join(__dirname,'fixtures',name))])
const walk=(n,type)=>[...(n.type===type?[n]:[]),...(n.content??[]).flatMap(c=>walk(c,type))]
test('ZIP is round-trip checked, detects corruption and rejects traversal or duplicate paths',async()=>{
 const b=await createZip([{name:'notes/a.md',data:'hello'},{name:'unicode/日本語.txt',data:'world'}])
 const zip=await ZipReader.open(b);assert.equal(await zip.text('notes/a.md'),'hello');assert.equal(await zip.text('unicode/日本語.txt'),'world')
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926)
 const bytes=new Uint8Array(await b.arrayBuffer());bytes[30+'notes/a.md'.length]^=1
 const damaged=await ZipReader.open(new Blob([bytes]));await assert.rejects(damaged.get('notes/a.md'),/checksum/)
 await assert.rejects(createZip([{name:'../outside',data:'x'}]),/Unsafe/)
 await assert.rejects(createZip([{name:'a',data:'x'},{name:'a',data:'y'}]),/Duplicate/)
 await assert.rejects(ZipReader.open(fixture('unsafe-import.zip')),/Unsafe/)
})
test('independent DEFLATE archive and safe relative media resolution',async()=>{
 const zip=await ZipReader.open(fixture('portable-import.zip'));assert.match(await zip.text('notes/one.md'),/Portable one/)
 assert.equal(resolvePackagePath('notes/a.md','../media/a%20b.png'),'media/a b.png')
 for(const name of ['../../secret','https://example.com/a.png','//example.com/a','..%2F..%2Fsecret','x\\y'])assert.equal(resolvePackagePath('notes/a.md',name),null)
 assert.equal(portableStem('CON'),'Note CON');assert.equal(portableStem('a/b:c'),'a b c')
})
test('Markdown keeps structured marks, headings, task status, nested list and code',async()=>{
 const input='---\ntags: [Work, "Read Later"]\n---\n# Ideas\n\n## A real heading\n\n**bold** *italic* ~~strike~~ <u>underline</u> `inline`\n\n3. First\n   - Nested\n4. Second\n\n- [x] completed\n- [ ] open\n\n> A quote\n\n```js\nlet x = 1;\n```\n\n---'
 const {note,warnings}=await importMarkdownText(input,'test.md');assert.deepEqual(warnings,[]);assert.equal(note.title,'Ideas');assert.equal(note.tags[1].name,'Read Later')
 assert.equal(walk(note.document,'orderedList')[0].attrs.start,3);assert.equal(walk(note.document,'bulletList').length,1)
 assert.deepEqual(walk(note.document,'taskItem').map(n=>n.attrs.checked),[true,false])
 const types=walk(note.document,'text').flatMap(n=>(n.marks??[]).map(m=>m.type));for(const mark of ['bold','italic','strike','underline','code'])assert(types.includes(mark))
 const again=(await importMarkdownText(markdownFile(note.title,note.document),'round.md')).note
 assert.equal(walk(again.document,'codeBlock')[0].content[0].text,'let x = 1;');assert.equal(walk(again.document,'orderedList')[0].attrs.start,3);assert.equal(walk(again.document,'bulletList').length,1)
 assert.equal(walk(again.document,'heading')[0].content[0].text,'A real heading')
})
test('plain text stays literal; remote media and tables produce explicit warnings',async()=>{
 const text=await importMarkdownText('# A\n**not bold**','a.txt');assert.equal(walk(text.note.document,'heading').length,0);assert.equal(walk(text.note.document,'text')[1].text,'**not bold**')
 const r=await importMarkdownText('# A\n\n![image](https://example.test/a.png)\n\n| X | Y |\n| --- | --- |\n| 1 | 2 |','a.md')
 assert(r.warnings.some(w=>w.includes('external')));assert(r.warnings.some(w=>w.includes('Tables')));assert.equal(walk(r.note.document,'kanoImage').length,0)
})
test('portable package contains document text and tag metadata, not credentials',async()=>{
 const {note}=await importMarkdownText('# Note #1\n\n**Important**','a.md')
 const record={...note,id:'a',space:'inbox',tags:['Work']}
 const r=await exportNotePackage([record],[],{tagLibrary:[{name:'Work',color:'#abcdef',key:'work'}],spaces:[],credentials:'secret'})
 const z=await ZipReader.open(r.blob),m=JSON.parse(await z.text('kano-manifest.json'));assert.equal(m.notes[0].tags[0].color,'#abcdef');assert(!JSON.stringify(m).includes('secret'))
 const imported=await importNoteFiles([new File([r.blob],'notes.zip')]);assert.equal(imported.notes[0].title,'Note #1');assert.deepEqual(imported.notes[0].tags,[{name:'Work',color:'#abcdef'}])
})
test('Word exporter writes real OOXML main part, style and numbered list definitions',async()=>{
 const {note}=await importMarkdownText('# Word\n\n## Heading\n\n**Bold**\n\n2. First\n3. Second','a.md')
 const w=await exportDocx(note,[]);assert.equal(w.blob.type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
 const z=await ZipReader.open(w.blob);assert.match(await z.text('[Content_Types].xml'),/wordprocessingml.document.main\+xml/)
 assert.match(await z.text('word/document.xml'),/<w:b\/>/);assert.match(await z.text('word/numbering.xml'),/w:start w:val="2"/)
})

test('portable museum cards round-trip in Markdown and retain type manifest in Word packages',async()=>{
 const n={id:'card-one',itemType:'card',title:'A thought',body:'Literal **words**',tags:[],space:'inbox',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Literal **words**'}]}]}}
 const workspace={notes:[n],spaces:[],tagLibrary:[]}
 for(const format of ['markdown','word']){
  const {blob}=await exportNotePackage([n],[],workspace,format)
  const zip=await ZipReader.open(blob);assert.equal(JSON.parse(await zip.text('kano-manifest.json')).notes[0].itemType,'card')
  if(format==='markdown'){const imported=await importNoteFiles([new File([blob],'museum.zip')]);assert.equal(imported.notes[0].itemType,'card');assert.equal(imported.notes[0].title,n.title)}
 }
})

test('titleless card portable package preserves missing title',async()=>{
 const n={id:'titleless',itemType:'card',title:'',tags:[],space:'inbox',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Just a thought'}]}]}}
 const {blob}=await exportNotePackage([n],[],{notes:[n],spaces:[],tagLibrary:[]},'markdown')
 const out=await importNoteFiles([new File([blob],'untitled.zip')]);assert.equal(out.notes[0].title,'');assert.equal(out.notes[0].itemType,'card')
})

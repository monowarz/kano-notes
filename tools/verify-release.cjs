const {spawnSync}=require('node:child_process'),path=require('node:path')
const cwd=path.resolve(__dirname,'..'),npm=process.platform==='win32'?'npm.cmd':'npm'
function run(cmd,args){
 console.log('\n=== '+cmd+' '+args.join(' ')+' ===')
 const result=spawnSync(cmd,args,{cwd,stdio:'inherit',shell:process.platform==='win32'&&cmd===npm})
 if(result.error)throw result.error
 if(result.status!==0)process.exit(result.status||1)
}
run(process.execPath,['tools/check-lock.cjs','--installed-only'])
for(const script of ['check','build'])run(npm,['run',script])
run(process.execPath,['tools/check-artifact.cjs'])
run(npm,['test'])
for(const suite of ['standalone','browser','pwa','hosting','account','refinement','museum-foundation','museum-shell','museum-account-shell','museum-library','museum-sources','source-intelligence','museum-polish','kanvas','kanvas-scale','museum-curation','museum-tables','idea-studio','public-beta','transfer','connections','sync','share','collaboration','release','finalization'])run(npm,['run','test:'+suite])
console.log('\nAll release gates passed. No deploy was performed by this command.')

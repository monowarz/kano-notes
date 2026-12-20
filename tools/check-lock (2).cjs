const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..'),lock=require('../package-lock.json'),manifest=require('../package.json')
const fail=msg=>{throw Error(msg)}
for(const key of ['name','version'])if(lock[key]!==manifest[key]||lock.packages[''][key]!==manifest[key])fail('Lock root '+key+' differs from package.json')
for(const field of ['dependencies','devDependencies'])for(const [key,value] of Object.entries(manifest[field]||{}))if(lock.packages[''][field]?.[key]!==value)fail('Lock root dependency mismatch: '+key)
let checked=0
for(const [location,data] of Object.entries(lock.packages)){
 if(!location)continue
 const filename=path.join(root,location,'package.json')
 if(!fs.existsSync(filename))continue // platform-specific optional packages may be absent
 const actual=JSON.parse(fs.readFileSync(filename,'utf8'));checked++
 if(actual.version!==data.version)fail(location+' locked '+data.version+' but installed '+actual.version)
 for(const field of ['dependencies','optionalDependencies','peerDependencies']){
  const l=data[field]||{},a=actual[field]||{}
  for(const key of new Set([...Object.keys(l),...Object.keys(a)]))if(l[key]!==a[key])fail(location+' '+field+' '+key+' differs from installed manifest')
 }
}
for(const dep of Object.keys({...manifest.dependencies,...manifest.devDependencies}))if(!fs.existsSync(path.join(root,'node_modules',dep,'package.json')))fail('Missing installed direct dependency: '+dep)
console.log('PASS '+checked+' installed package manifests match the lockfile')
if(!process.argv.includes('--installed-only')){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kano-lock-')),npm=process.platform==='win32'?'npm.cmd':'npm'
 try{
  for(const file of ['package.json','package-lock.json'])fs.copyFileSync(path.join(root,file),path.join(tmp,file))
  const r=spawnSync(npm,['ci','--dry-run','--offline','--ignore-scripts','--no-audit','--no-fund'],{cwd:tmp,stdio:'inherit',shell:process.platform==='win32'})
  if(r.error)throw r.error
  if(r.status!==0)process.exitCode=r.status||1
  else console.log('PASS clean lockfile dependency resolution')
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}

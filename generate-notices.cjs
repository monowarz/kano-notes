const fs=require('node:fs'),path=require('node:path')
const lock=require('./package-lock.json'),lines=['Kano Phase 2: third-party runtime notices','Bundled runtime dependencies are open-source. This list excludes dev-only tools.','']
for(const [dir,meta] of Object.entries(lock.packages)){
 if(!dir||meta.dev||!dir.startsWith('node_modules/'))continue
 const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'))
 lines.push('================================================================',pkg.name+' '+pkg.version+' — '+(pkg.license??'See package license'),'================================================================')
 const names=fs.readdirSync(dir).filter(n=>/^(licen[cs]e|copying|notice)(\.|$)/i.test(n)&&fs.statSync(path.join(dir,n)).isFile())
 if(names.length)for(const filename of names)lines.push(fs.readFileSync(path.join(dir,filename),'utf8'))
 else lines.push('License identifier: '+(pkg.license??'unknown')+'; see package distribution.')
}
fs.writeFileSync('assets/third-party-notices.txt',lines.join('\n'))
console.log('Generated runtime notices')

const esbuild=require('esbuild')
;(async()=>{
 await esbuild.build({entryPoints:['src/core/kanvas.ts','src/core/collections.ts','src/core/idea-studio.ts','src/core/museum-table.ts','src/core/curation.ts','src/core/museum-source.ts','src/core/repository.ts','src/core/media.ts','src/core/projection.ts','src/core/backup.ts','src/core/sync-records.ts','src/core/sync-engine.ts','src/core/cloud.ts','src/core/profile.ts','src/core/share.ts','src/core/zip.ts','src/core/markdown-transfer.ts','src/core/docx-transfer.ts','src/core/transfer.ts','src/core/connections.ts','src/core/collaboration.ts'],bundle:true,platform:'node',format:'cjs',target:'node22',outdir:'tests/generated',legalComments:'inline',external:['dexie']})
 await esbuild.build({entryPoints:['src/core/demo-validation.ts'],bundle:true,format:'cjs',platform:'node',target:'node22',minify:true,legalComments:'inline',outfile:'demo-validation.cjs'})
 console.log('Built Kano test and demo modules')
})().catch(error=>{console.error(error);process.exit(1)})

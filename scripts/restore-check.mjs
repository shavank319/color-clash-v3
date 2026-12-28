import {existsSync,mkdirSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {validateBackup,privateFile,allowedFiles} from './backup-integrity.mjs'
const args=process.argv.slice(2),[source,destination]=args.filter(a=>a!=='--legacy')
if(!source||!destination||existsSync(destination))throw Error('Usage: node scripts/restore-check.mjs BACKUP_DIRECTORY NEW_TEST_DIRECTORY [--legacy]')
const count=await validateBackup(source,{legacy:args.includes('--legacy')})
mkdirSync(destination,{mode:0o700})
for(const name of [...allowedFiles,'manifest.json'])if(existsSync(join(source,name))){
 copyFileSync(join(source,name),join(destination,name));privateFile(join(destination,name))
}
const restored=await validateBackup(destination,{legacy:args.includes('--legacy')})
if(restored!==count)throw Error('Restored account count differs')
console.log('Restore verified: SQLite integrity OK; accounts:',restored)

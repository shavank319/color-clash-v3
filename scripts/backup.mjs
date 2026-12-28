import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,copyFileSync,existsSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {checksum,privateFile,verifyDb,verifyScore,validateBackup,allowedFiles} from './backup-integrity.mjs'
const dbFile=process.env.ACCOUNT_DB||'clash.sqlite'
const dest=process.argv[2]
if(!dest||dbFile===':memory:'||!existsSync(dbFile)||existsSync(dest))throw Error('Usage: set ACCOUNT_DB to an existing database, then node scripts/backup.mjs NEW_DIRECTORY')
mkdirSync(dest,{mode:0o700})
// A failed job leaves no final manifest, and therefore cannot be treated as complete.
const db=new DatabaseSync(dbFile,{readOnly:true})
try{await backup(db,join(dest,'clash.sqlite'))}finally{db.close()}
privateFile(join(dest,'clash.sqlite'));verifyDb(join(dest,'clash.sqlite'))
for(const [src,name] of [[process.env.SCORE_FILE,'scores.json'],[process.env.SCORE_FILE&&process.env.SCORE_FILE+'.ranked','scores.json.ranked']])if(src&&existsSync(src)){
 copyFileSync(src,join(dest,name));privateFile(join(dest,name));verifyScore(join(dest,name))
}
const files=[]
for(const name of allowedFiles)if(existsSync(join(dest,name)))files.push({name,...await checksum(join(dest,name))})
writeFileSync(join(dest,'manifest.tmp'),JSON.stringify({format:1,createdAt:new Date().toISOString(),files},null,2),{mode:0o600})
renameSync(join(dest,'manifest.tmp'),join(dest,'manifest.json'))
await validateBackup(dest)
console.log('Verified backup created:',dest)

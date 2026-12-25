import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,copyFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
const dbFile=process.env.ACCOUNT_DB||'clash.sqlite'
const dest=process.argv[2]
if(!dest||dbFile===':memory:'||!existsSync(dbFile))throw Error('Usage: set ACCOUNT_DB to an existing database, then node scripts/backup.mjs NEW_DIRECTORY')
mkdirSync(dest,{mode:0o700})
const db=new DatabaseSync(dbFile,{readOnly:true})
try{await backup(db,join(dest,'clash.sqlite'))}finally{db.close()}
for(const [src,name] of [[process.env.SCORE_FILE,'scores.json'],[process.env.SCORE_FILE&&process.env.SCORE_FILE+'.ranked','scores.json.ranked']])if(src&&existsSync(src))copyFileSync(src,join(dest,name))
console.log('Backup created:',dest)

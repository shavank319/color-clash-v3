import {DatabaseSync,backup} from 'node:sqlite'
import {existsSync,mkdirSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
const [source,destination]=process.argv.slice(2)
if(!source||!destination||!existsSync(join(source,'clash.sqlite'))||existsSync(destination))throw Error('Usage: node scripts/restore-check.mjs BACKUP_DIRECTORY NEW_TEST_DIRECTORY')
const db=new DatabaseSync(join(source,'clash.sqlite'),{readOnly:true})
try{
 const result=db.prepare('PRAGMA integrity_check').get()
 if(Object.values(result)[0]!=='ok')throw Error('Backup integrity check failed')
 mkdirSync(destination,{mode:0o700})
 await backup(db,join(destination,'clash.sqlite'))
 for(const name of ['scores.json','scores.json.ranked'])if(existsSync(join(source,name)))copyFileSync(join(source,name),join(destination,name))
 const restored=new DatabaseSync(join(destination,'clash.sqlite'),{readOnly:true})
 try{console.log('Restore verified:',restored.prepare('PRAGMA integrity_check').get(), 'accounts:',restored.prepare('SELECT COUNT(*) n FROM users').get().n)}finally{restored.close()}
}finally{db.close()}

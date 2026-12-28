// Optional operator-run periodic backup; only configured directory, no production action by default.
import {spawn} from 'node:child_process'
import {mkdirSync,readdirSync,statSync,rmSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
const root=process.env.BACKUP_DIRECTORY
if(!root)throw Error('Set BACKUP_DIRECTORY and ACCOUNT_DB before running.')
const interval=Math.max(1,Number(process.env.BACKUP_INTERVAL_HOURS)||24)*3600000
const keep=Math.max(2,Math.min(30,Number(process.env.BACKUP_KEEP)||7))
const dir=resolve(root);mkdirSync(dir,{recursive:true,mode:0o700})
let busy=false
async function cycle(){
 if(busy)return;busy=true
 const name='cc-backup-'+new Date().toISOString().replaceAll(':','-')
 try{
  await new Promise((ok,fail)=>{const child=spawn(process.execPath,['scripts/backup.mjs',join(dir,name)],{stdio:'inherit'});child.on('error',fail);child.on('exit',code=>code===0?ok():fail(Error('Backup failed')) )})
  const copies=readdirSync(dir).filter(n=>/^cc-backup-\d{4}-\d{2}-\d{2}T[\d.-]+Z$/.test(n)&&statSync(join(dir,n)).isDirectory()&&existsSync(join(dir,n,'manifest.json'))).sort().reverse()
  for(const n of copies.slice(keep))rmSync(join(dir,n),{recursive:true})
 }catch(e){console.error(e.message);process.exitCode=1}finally{busy=false}
}
await cycle()
if(!process.argv.includes('--once'))setInterval(cycle,interval)

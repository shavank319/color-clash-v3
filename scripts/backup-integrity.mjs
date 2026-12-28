import {createHash} from 'node:crypto'
import {createReadStream,existsSync,readFileSync,statSync,chmodSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
export const allowedFiles=['clash.sqlite','scores.json','scores.json.ranked']
export async function checksum(path){
 const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk)
 return {bytes:statSync(path).size,sha256:hash.digest('hex')}
}
export function privateFile(path){if(process.platform!=='win32')chmodSync(path,0o600)}
export function verifyDb(path){
 const db=new DatabaseSync(path,{readOnly:true})
 try{
  const rows=db.prepare('PRAGMA integrity_check').all()
  if(rows.length!==1||Object.values(rows[0])[0]!=='ok')throw Error('SQLite integrity check failed')
  return db.prepare('SELECT COUNT(*) n FROM users').get().n
 }finally{db.close()}
}
export function verifyScore(path){
 if(!Array.isArray(JSON.parse(readFileSync(path,'utf8'))))throw Error('Score file is not a JSON array')
}
export async function validateBackup(dir,{legacy=false}={}){
 const path=join(dir,'manifest.json')
 if(!existsSync(path)){
  if(!legacy)throw Error('Backup is incomplete: manifest missing')
  console.warn('Legacy backup: no checksums; only structural integrity can be verified.')
 }else{
  const manifest=JSON.parse(readFileSync(path,'utf8'))
  if(manifest.format!==1||!Array.isArray(manifest.files)||!manifest.files.some(x=>x.name==='clash.sqlite'))throw Error('Invalid backup manifest')
  const seen=new Set()
  for(const f of manifest.files){
   if(!allowedFiles.includes(f.name)||seen.has(f.name))throw Error('Invalid manifest file')
   seen.add(f.name)
   const actual=await checksum(join(dir,f.name))
   if(actual.bytes!==f.bytes||actual.sha256!==f.sha256)throw Error('Backup checksum mismatch: '+f.name)
  }
  for(const name of allowedFiles)if(existsSync(join(dir,name))!==seen.has(name))throw Error('Backup manifest/file mismatch: '+name)
 }
 const count=verifyDb(join(dir,'clash.sqlite'))
 for(const name of allowedFiles.slice(1))if(existsSync(join(dir,name)))verifyScore(join(dir,name))
 return count
}

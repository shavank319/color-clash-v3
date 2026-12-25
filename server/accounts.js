import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash} from 'node:crypto'
const db=new DatabaseSync(process.env.ACCOUNT_DB||'clash.sqlite')
db.exec(`CREATE TABLE IF NOT EXISTS users (
 handle TEXT PRIMARY KEY, digest TEXT UNIQUE, games INTEGER DEFAULT 0,
 wins INTEGER DEFAULT 0, xp INTEGER DEFAULT 0, claimed TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS links (sender TEXT, recipient TEXT, PRIMARY KEY(sender,recipient));`)
const hash=k=>createHash('sha256').update(k).digest('hex')
export function identify(key){
 if(typeof key!=="string"||!/^[a-f0-9]{48}$/.test(key))return null
 return db.prepare('SELECT handle FROM users WHERE digest=?').get(hash(key))?.handle
}
export function award(room){
 room.players.forEach((p,i)=>{
  if(p.handle){
    const win=Number(i===room.game.winner)
    db.prepare("UPDATE users SET games=games+1,wins=wins+?,xp=xp+? WHERE handle=?").run(win,win?60:15,p.handle)
  }
 })
}
function details(h){
 const user=db.prepare('SELECT handle,games,wins,xp,claimed FROM users WHERE handle=?').get(h)
 const incoming=db.prepare('SELECT sender FROM links WHERE recipient=?').all(h).map(x=>x.sender)
 const outgoing=db.prepare('SELECT recipient FROM links WHERE sender=?').all(h).map(x=>x.recipient)
 return {...user,friends:incoming.filter(x=>outgoing.includes(x)),requests:incoming.filter(x=>!outgoing.includes(x)),pending:outgoing.filter(x=>!incoming.includes(x))}
}
export function install(socket){
 socket.data.handle=identify(socket.handshake.auth.key)
 socket.on('account',(req,ack)=>{
  if(typeof ack!=="function")return
  const fail=error=>ack({ok:false,error})
  const h=socket.data.handle
  const target=typeof req?.handle==="string"?req.handle.trim().toLowerCase():""
  try{
   if(req?.action==="register"){
    if(h||socket.data.registered||!/^\w{3,12}$/.test(target))return fail("Use 3–12 letters, digits or underscores.")
    const key=randomBytes(24).toString('hex')
    if(!db.prepare('INSERT OR IGNORE INTO users(handle,digest) VALUES(?,?)').run(target,hash(key)).changes)return fail("Handle taken.")
    socket.data.registered=true
    return ack({ok:true,key})
   }
   if(!h)return fail("Enter a valid private access key.")
   if(req?.action==="add"||req?.action==="remove"){
    if(h===target||!db.prepare("SELECT 1 FROM users WHERE handle=?").get(target))return fail("Choose another registered player.")
    if(req.action==="add")db.prepare("INSERT OR IGNORE INTO links VALUES(?,?)").run(h,target)
    else db.prepare("DELETE FROM links WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)").run(h,target,target,h)
   }
   if(req?.action==="claim"){
    const day=new Date().toISOString().slice(0,10)
    db.prepare("UPDATE users SET claimed=?,xp=xp+20 WHERE handle=? AND claimed<>?").run(day,h,day)
   }
   ack({ok:true,user:details(h)})
  }catch{fail("Account storage unavailable.")}
 })
}

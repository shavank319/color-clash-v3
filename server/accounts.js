import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash} from 'node:crypto'
export const db=new DatabaseSync(process.env.ACCOUNT_DB||'clash.sqlite')
db.exec('PRAGMA busy_timeout=5000');
db.exec(`CREATE TABLE IF NOT EXISTS users (
 handle TEXT PRIMARY KEY, digest TEXT UNIQUE, games INTEGER DEFAULT 0,
 wins INTEGER DEFAULT 0, xp INTEGER DEFAULT 0, claimed TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS links (sender TEXT, recipient TEXT, PRIMARY KEY(sender,recipient));`)
if(!db.prepare("PRAGMA table_info(users)").all().some(c=>c.name==="streak"))db.exec("ALTER TABLE users ADD COLUMN streak INTEGER DEFAULT 0")
db.exec("CREATE INDEX IF NOT EXISTS recipient_index ON links(recipient)")
if(!db.prepare("PRAGMA table_info(users)").all().some(c=>c.name==="coins"))db.exec("ALTER TABLE users ADD COLUMN coins INTEGER DEFAULT 0")
const hash=k=>createHash('sha256').update(k).digest('hex')
export function identify(key){
 if(typeof key!=="string"||!/^[a-f0-9]{48}$/.test(key))return null
 return db.prepare('SELECT handle FROM users WHERE digest=?').get(hash(key))?.handle||db.prepare('SELECT handle FROM login_keys WHERE digest=?').get(hash(key))?.handle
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
 const user=db.prepare('SELECT handle,games,wins,xp,claimed,streak FROM users WHERE handle=?').get(h)
 const incoming=db.prepare('SELECT sender FROM links WHERE recipient=?').all(h).map(x=>x.sender)
 const outgoing=db.prepare('SELECT recipient FROM links WHERE sender=?').all(h).map(x=>x.recipient)
 const requests=new Set(incoming),sent=new Set(outgoing)
 return {...user,day:new Date().toISOString().slice(0,10),online:incoming.filter(x=>sent.has(x)&&online.has(x)),friends:incoming.filter(x=>sent.has(x)),requests:incoming.filter(x=>!sent.has(x)),pending:outgoing.filter(x=>!requests.has(x))}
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
   if(req?.action==="recover"){
    if(h||typeof req.code!=="string"||!/^([a-f0-9]{64})$/.test(req.code))return fail("Enter your recovery code.")
    if(!db.prepare("SELECT 1 FROM recovery WHERE handle=? AND digest=?").get(target,hash(req.code)))return fail("Recovery failed.")
    const key=randomBytes(24).toString("hex")
    db.exec("BEGIN IMMEDIATE")
    try{db.prepare("UPDATE users SET digest=? WHERE handle=?").run(hash(key),target);db.prepare("DELETE FROM recovery WHERE handle=?").run(target);db.prepare("DELETE FROM login_keys WHERE handle=?").run(target);db.exec("COMMIT");for(const peer of online.get(target)||[])peer.disconnect(true)}catch(e){db.exec("ROLLBACK");throw e}
    return ack({ok:true,key})
   }
   if(!h)return fail("Enter a valid private access key.")
   if(req?.action==="backup"){
    const code=randomBytes(32).toString("hex")
    db.prepare("INSERT OR REPLACE INTO recovery VALUES(?,?)").run(h,hash(code))
    return ack({ok:true,code})
   }
   if(req?.action==="add"||req?.action==="remove"){
    if(db.prepare("SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)").get(h,target,target,h)||h===target||!db.prepare("SELECT 1 FROM users WHERE handle=?").get(target))return fail("Choose another registered player.")
    if(req.action==="add")db.prepare("INSERT OR IGNORE INTO links VALUES(?,?)").run(h,target)
    else db.prepare("DELETE FROM links WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)").run(h,target,target,h)
   }
   if(["add","remove"].includes(req?.action))for(const client of online.get(target)||[])client.emit("friendChange")
   if(req?.action==="claim"){
    const now=Date.now(),day=new Date(now).toISOString().slice(0,10)
    const yesterday=new Date(now-86400000).toISOString().slice(0,10)
    const previous=db.prepare("SELECT claimed,streak FROM users WHERE handle=?").get(h)
    const streak=previous.claimed===yesterday?previous.streak+1:1
    db.prepare("UPDATE users SET claimed=?,streak=?,xp=xp+? WHERE handle=? AND claimed<>?").run(day,streak,streak%7===0?100:20,h,day)
   }
   ack({ok:true,user:details(h)})
  }catch{fail("Account storage unavailable.")}
 })
}

const online=new Map()
function mutual(a,b){
 return !!db.prepare("SELECT 1 FROM links l JOIN links r ON r.sender=l.recipient AND r.recipient=l.sender WHERE l.sender=? AND l.recipient=?").get(a,b)
}
export function social(socket,currentRoom){
 const h=socket.data.handle
 if(!h)return
 if(!online.has(h))online.set(h,new Set())
 const devices=online.get(h)
 devices.add(socket)
 function notify(){
  for(const friend of details(h).friends)
    for(const client of online.get(friend)||[])client.emit("friendChange")
 }
 notify()
 socket.on("disconnect",()=>{
  devices.delete(socket)
  if(!devices.size){online.delete(h);notify()}
 })
 socket.on("inviteFriend",(target,ack)=>{
  if(typeof ack!=="function")return
  const room=currentRoom(socket)
  if(typeof target!=="string"||db.prepare("SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)").get(h,target,target,h)||!room||room.quick||room.game||!room.players.some(p=>p.id===socket.id)||!mutual(h,target))
    return ack({ok:false,error:"Invite a mutual friend from a waiting room."})
  if(Date.now()-(socket.data.invitedAt||0)<3000)return ack({ok:false,error:"Wait a moment before inviting again."})
  const guests=[...(online.get(target)||[])].filter(s=>!currentRoom(s))
  if(!guests.length)return ack({ok:false,error:"Friend is offline or already playing."})
  socket.data.invitedAt=Date.now()
  for(const guest of guests)guest.emit("friendInvite",{from:h,code:room.code,mode:room.mode})
  ack({ok:true})
 })
}

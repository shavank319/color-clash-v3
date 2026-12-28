import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
// Optional encrypted, single-instance casual room checkpoint. Never expose private
// game state or reconnect tickets through public endpoints.
export function roomRecovery(db,keyHex,clock=Date.now){
 if(!keyHex)return {enabled:false,save(){},remove(){},load(){return []}}
 if(!/^[a-f0-9]{64}$/i.test(keyHex))throw Error("ROOM_RECOVERY_KEY must be 64 hex characters.")
 const key=Buffer.from(keyHex,"hex")
 db.exec("CREATE TABLE IF NOT EXISTS room_checkpoints(code TEXT PRIMARY KEY,body TEXT NOT NULL,updated INTEGER NOT NULL)")
 const upsert=db.prepare("INSERT OR REPLACE INTO room_checkpoints VALUES(?,?,?)")
 const del=db.prepare("DELETE FROM room_checkpoints WHERE code=?")
 function save(room){
  if(room.quick||room.ranked||room.cup||room.bracket||room.botAssisted||room.recover===false||room.game?.winner!=null||room.players.some(p=>p.bot)){remove(room.code);return}
  const raw=JSON.stringify({code:room.code,mode:room.mode,rules:room.rules,size:room.size,seconds:room.seconds,hostId:room.hostId,listed:room.listed,game:room.game,matchId:room.matchId,lock:room.lock,players:room.players.map(({id,commsId,name,avatar,handle,token,identity,ready})=>({id,commsId,name,avatar,handle,token,identity,ready})),replay:room.replay||[]})
  if(raw.length>3_000_000)return
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(Buffer.from(room.code))
  const data=Buffer.concat([cipher.update(raw,"utf8"),cipher.final()])
  upsert.run(room.code,Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64"),clock())
 }
 function remove(code){del.run(code)}
 function load(){
  db.prepare("DELETE FROM room_checkpoints WHERE updated<?").run(clock()-86400000)
  const rows=db.prepare("SELECT * FROM room_checkpoints ORDER BY updated DESC LIMIT 500").all(),out=[]
  for(const row of rows)try{
   const bytes=Buffer.from(row.body,"base64"),dec=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));dec.setAAD(Buffer.from(row.code));dec.setAuthTag(bytes.subarray(12,28))
   const r=JSON.parse(Buffer.concat([dec.update(bytes.subarray(28)),dec.final()]).toString())
   if(r.code!==row.code||!Array.isArray(r.players)||!r.players.length||r.players.length>10)throw Error()
   r.players.forEach(p=>p.away=true);r.recovering=true;r.votes=new Set();r.turnDeadline=null;r.recover=true
   out.push(r)
  }catch{remove(row.code)}
  return out
 }
 return {enabled:true,save,remove,load}
}

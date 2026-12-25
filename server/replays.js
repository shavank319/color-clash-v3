// Public snapshots only. Never store the draw pile, private hands, tokens, or chat.
export function capture(room){
 const g=room.game
 if(!g)return
 const snapshot={turn:g.turnNumber,current:g.currentPlayer,top:{color:g.discardPile.at(-1).color,value:g.discardPile.at(-1).value},counts:g.hands.map(h=>h.length),action:g.lastAction,winner:g.winner}
 const frames=room.replay??=[]
 if(frames.at(-1)?.turn===snapshot.turn&&frames.at(-1)?.action===snapshot.action)return
 frames.push(snapshot)
 if(frames.length>300)frames.shift()
}
export function replayStore(db){
 db.exec("CREATE TABLE IF NOT EXISTS replays(id TEXT PRIMARY KEY,body TEXT,created INTEGER); CREATE INDEX IF NOT EXISTS replay_age ON replays(created)")
 return {
  record(room){
   if(!room.players.some(p=>p.handle))return
   db.prepare("INSERT OR IGNORE INTO replays VALUES(?,?,?)").run(room.matchId,JSON.stringify({mode:room.mode,names:room.players.map(p=>p.name),frames:room.replay||[]}),Date.now())
   db.prepare("DELETE FROM replays WHERE created<?").run(Date.now()-30*86400000)
   db.prepare("DELETE FROM replays WHERE id IN (SELECT id FROM replays ORDER BY created DESC LIMIT -1 OFFSET 2000)").run()
  },
  read(handle,id){
   if(typeof id!=="string"||id.length>64)return null
   const row=db.prepare("SELECT r.body FROM replays r JOIN match_log m ON m.id=r.id WHERE m.handle=? AND r.id=? AND r.created>=?").get(handle,id,Date.now()-30*86400000)
   return row?JSON.parse(row.body):null
  }
 }
}

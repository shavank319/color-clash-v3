import {eventStore} from "./events.js"
import {itemById,collectionPrice} from "../src/game/collection.js"
import {teamMode} from "../src/game/modes.js"
import {replayStore} from "./replays.js"
import {syncStore} from "./sync.js"
import {randomUUID} from "node:crypto"
export function communityStore(db){
 const replay=replayStore(db),sync=syncStore(db)
 db.exec(`
 CREATE TABLE IF NOT EXISTS direct_messages(id TEXT PRIMARY KEY,sender TEXT,recipient TEXT,body TEXT,created INTEGER);
 CREATE INDEX IF NOT EXISTS direct_sender ON direct_messages(sender,created);
 CREATE INDEX IF NOT EXISTS direct_recipient ON direct_messages(recipient,created);
 CREATE TABLE IF NOT EXISTS blocks(owner TEXT,target TEXT,PRIMARY KEY(owner,target));
 CREATE TABLE IF NOT EXISTS club_roles(handle TEXT PRIMARY KEY,role TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS clubs(name TEXT PRIMARY KEY,owner TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS members(handle TEXT PRIMARY KEY,club TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,reporter TEXT,target TEXT,reason TEXT,created INTEGER,status TEXT DEFAULT 'open');
 CREATE TABLE IF NOT EXISTS bans(handle TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS match_log(id TEXT,handle TEXT,mode TEXT,won INTEGER,created INTEGER,PRIMARY KEY(id,handle));
 CREATE INDEX IF NOT EXISTS match_handle_time ON match_log(handle,created);
 CREATE TABLE IF NOT EXISTS rewards(handle TEXT,period TEXT,PRIMARY KEY(handle,period));
 CREATE TABLE IF NOT EXISTS equipped(handle TEXT PRIMARY KEY,item TEXT);
 CREATE TABLE IF NOT EXISTS collection_equipped(handle TEXT,kind TEXT,item TEXT,PRIMARY KEY(handle,kind));
 CREATE TABLE IF NOT EXISTS inventory(handle TEXT,item TEXT,PRIMARY KEY(handle,item));
 CREATE TABLE IF NOT EXISTS recovery(handle TEXT PRIMARY KEY,digest TEXT);
 CREATE TABLE IF NOT EXISTS bug_reports(id TEXT PRIMARY KEY,handle TEXT,body TEXT,created INTEGER);
 `)
 const events=eventStore(db)
 // Cache prepared statements, not results: permissions and rewards always read
 // current database state. Bound the cache to avoid unbounded memory.
 const statements=new Map()
 const prepare=q=>{
  if(statements.has(q))return statements.get(q)
  const stmt=db.prepare(q)
  if(statements.size<128)statements.set(q,stmt)
  return stmt
 }
 const get=(q,...args)=>prepare(q).get(...args)
 const all=(q,...args)=>prepare(q).all(...args)
 const run=(q,...args)=>prepare(q).run(...args)
 const exists=h=>!!get("SELECT 1 FROM users WHERE handle=?",h)
 const mutual=(a,b)=>!!get("SELECT 1 FROM links l JOIN links r ON r.sender=l.recipient AND r.recipient=l.sender WHERE l.sender=? AND l.recipient=?",a,b)
 const blocked=(a,b)=>!!get("SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)",a,b,b,a)
 const banLookup=db.prepare("SELECT 1 FROM bans WHERE handle=?")
 const banned=h=>!!banLookup.get(h)
 const members=h=>get("SELECT club FROM members WHERE handle=?",h)?.club||null
 const recent=new Map(),messages=[],catalog={"Aurora":100,"Carbon":200,"Solar":300,"Nebula":400,"Glacier":500,"Emberwave":600}
 const clean=s=>typeof s==="string"?s.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu," ").trim():""
 const view=h=>{
  const user=get("SELECT coins,xp FROM users WHERE handle=?",h)
  const day=Date.now()-Date.now()%86400000
  const week=day-((new Date(day).getUTCDay()+6)%7)*86400000
  const missions={daily:get("SELECT COUNT(*) n FROM match_log WHERE handle=? AND created>=?",h,day).n,weekly:get("SELECT COUNT(*) n FROM match_log WHERE handle=? AND won=1 AND created>=?",h,week).n}
  const month=Date.UTC(new Date(day).getUTCFullYear(),new Date(day).getUTCMonth(),1)
  const season={wins:get("SELECT COUNT(*) n FROM match_log WHERE handle=? AND won=1 AND created>=?",h,month).n,games:get("SELECT COUNT(*) n FROM match_log WHERE handle=? AND created>=?",h,month).n,tiers:[{wins:15,coins:200},{wins:30,coins:300},{wins:50,coins:500}]}
  const club=members(h),clubOwner=club?get("SELECT owner FROM clubs WHERE name=?",club)?.owner:null
  return {...user,isAdmin:!!process.env.ADMIN_HANDLES?.split(",").includes(h),event:events.view(h),clubOwner,clubRoster:club?all("SELECT m.handle,COALESCE(r.role,'member') role FROM members m LEFT JOIN club_roles r ON r.handle=m.handle WHERE m.club=? ORDER BY m.handle",club).map(m=>({...m,role:m.handle===clubOwner?"leader":m.role})):[],friendsRanking:all("SELECT u.handle,u.wins,u.xp FROM users u JOIN links l ON l.recipient=u.handle JOIN links r ON r.sender=u.handle AND r.recipient=l.sender WHERE l.sender=? ORDER BY u.wins DESC,u.xp DESC LIMIT 30",h).filter(u=>!blocked(h,u.handle)),collection:Object.fromEntries(all("SELECT kind,item FROM collection_equipped WHERE handle=?",h).map(r=>[r.kind,r.item])),missions,season,club,blocked:all("SELECT target FROM blocks WHERE owner=?",h).map(x=>x.target),equipped:get("SELECT item FROM equipped WHERE handle=?",h)?.item||null,owned:all("SELECT item FROM inventory WHERE handle=?",h).map(x=>x.item),catalog,
   badges:all("SELECT period FROM rewards WHERE handle=? ORDER BY period",h).map(r=>r.period.split(":")[0]).filter((v,i,a)=>a.indexOf(v)===i),
   history:all("SELECT id,mode,won,created FROM match_log WHERE handle=? ORDER BY created DESC LIMIT 30",h),
   clubs:all("SELECT c.name,COUNT(m.handle) members,COALESCE(SUM((SELECT COUNT(*) FROM match_log l WHERE l.handle=m.handle AND l.won=1 AND l.created>=?)),0) wins FROM clubs c LEFT JOIN members m ON m.club=c.name GROUP BY c.name ORDER BY wins DESC,c.name LIMIT 30",week),
   direct:all("SELECT id,sender,recipient,body,created FROM direct_messages WHERE (sender=? OR recipient=?) AND created>=? ORDER BY created DESC LIMIT 40",h,h,Date.now()-30*86400000).filter(m=>!blocked(h,m.sender===h?m.recipient:m.sender)).reverse(),
   stats:all("SELECT mode,COUNT(*) games,SUM(won) wins FROM match_log WHERE handle=? GROUP BY mode",h),
   messages:messages.filter(m=>!blocked(h,m.from)&&(m.channel==="global"||m.channel==="club:"+club)).slice(-40)}
 }
 function record(room){
  const now=Date.now()
  const day=now-now%86400000,week=day-((new Date(day).getUTCDay()+6)%7)*86400000
  const month=Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),1)
  db.exec("BEGIN IMMEDIATE")
  try{
  for(const [i,p] of room.players.entries())if(p.handle){
   const won=Number(teamMode(room.mode)?i%2===room.game.winner%2:i===room.game.winner)
   const inserted=run("INSERT OR IGNORE INTO match_log VALUES(?,?,?,?,?)",room.matchId,p.handle,room.mode,won,now).changes
   if(inserted)run("UPDATE users SET games=games+1,wins=wins+?,xp=xp+?,coins=coins+? WHERE handle=?",won,won?60:15,won?30:10,p.handle)
   if(inserted){
    for(const [period,start,threshold,coins,filter] of [["day",day,3,25,""],["week",week,5,100," AND won=1"],["season",month,15,200," AND won=1"],["season30",month,30,300," AND won=1"],["season50",month,50,500," AND won=1"]]){
     const count=get("SELECT COUNT(*) n FROM match_log WHERE handle=? AND created>=?"+filter,p.handle,start).n
     if(count>=threshold&&run("INSERT OR IGNORE INTO rewards VALUES(?,?)",p.handle,period+":"+start).changes)run("UPDATE users SET coins=coins+? WHERE handle=?",coins,p.handle)
    }
   }
  }
  db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}
  replay.record(room)
 }
 function install(io,socket,{onBlockChange=()=>{}}={}){
  const h=socket.data.handle
  socket.on("community",(req,ack)=>{
   if(typeof ack!=="function")return
   const fail=error=>ack({ok:false,error})
   if(!h||banned(h))return fail("Sign in with an active account.")
   const target=clean(req?.target).toLowerCase(),action=req?.action
   try{
    if(action==="eventSchedule"){
     if(!process.env.ADMIN_HANDLES?.split(",").includes(h))return fail("Administrator access required.")
     const result=events.schedule(req);if(!result.ok)return fail(result.error)
    }
    if(action==="eventClaim"||action==="clubClaim"){const result=events.claim(h,action==="clubClaim"?"club":"event");if(!result.ok)return fail(result.error)}
    if(action==="clubRole"){const club=members(h);if(!club||get("SELECT owner FROM clubs WHERE name=?",club)?.owner!==h||target===h||members(target)!==club||!["officer","member"].includes(req.role))return fail("Only a club leader can change roles.");run("INSERT OR REPLACE INTO club_roles VALUES(?,?)",target,req.role)}
    if(action==="clubKick"){const club=members(h),owner=club&&get("SELECT owner FROM clubs WHERE name=?",club)?.owner;if(!club||members(target)!==club||target===owner||target===h||!(owner===h||(get("SELECT role FROM club_roles WHERE handle=?",h)?.role==="officer"&&get("SELECT role FROM club_roles WHERE handle=?",target)?.role!=="officer")))return fail("Insufficient role.");run("DELETE FROM club_roles WHERE handle=?",target);run("DELETE FROM members WHERE handle=?",target)}
    if(action==="replay"){const result=replay.read(h,req.id);return result?ack({ok:true,replay:result}):fail("Replay expired or unavailable.")}
    if(action==="syncSave"){sync.save(h,req.prefs);return ack({ok:true})}
    if(action==="syncLoad")return ack({ok:true,data:sync.load(h)})
    if(action==="dm"){
     const body=clean(req.text)
     if(!exists(target)||!mutual(h,target)||blocked(h,target)||!body||body.length>200)return fail("Only mutual, unblocked friends can receive private messages of 1–200 characters.")
     if(Date.now()-(recent.get(h)||0)<2500)return fail("Please wait before messaging again.")
     recent.set(h,Date.now());run("INSERT INTO direct_messages VALUES(?,?,?,?,?)",randomUUID(),h,target,body,Date.now());run("DELETE FROM direct_messages WHERE created<?",Date.now()-30*86400000)
     run("DELETE FROM direct_messages WHERE sender=? AND id IN (SELECT id FROM direct_messages WHERE sender=? ORDER BY created DESC LIMIT -1 OFFSET 100)",h,h)
     for(const peer of io.sockets.sockets.values())if([h,target].includes(peer.data.handle))peer.emit("communityMessage",{private:true})
    }
    if(action==="search")return ack({ok:true,players:all("SELECT handle,wins,xp FROM users WHERE handle LIKE ? ORDER BY handle LIMIT 20",target.replace(/[%_]/g,"")+"%").filter(x=>!blocked(h,x.handle))})
    if(action==="block"||action==="unblock"){
     if(!exists(target)||target===h)return fail("Choose another player.")
     if(action==="block"){run("INSERT OR IGNORE INTO blocks VALUES(?,?)",h,target);run("DELETE FROM links WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)",h,target,target,h)}
     else run("DELETE FROM blocks WHERE owner=? AND target=?",h,target)
     onBlockChange(h,target,action)
     for(const peer of io.sockets.sockets.values())if([h,target].includes(peer.data.handle)){peer.emit("friendChange");peer.emit("communityMessage",{private:true})}
    }
    if(action==="bug"){
     const body=clean(req.reason)
     if(body.length<8||body.length>600)return fail("Describe the issue in 8–600 characters.")
     if(get("SELECT id FROM bug_reports WHERE handle=? AND created>?",h,Date.now()-300000))return fail("Wait five minutes between bug reports.")
     run("INSERT INTO bug_reports VALUES(?,?,?,?)",randomUUID(),h,body,Date.now())
     run("DELETE FROM bug_reports WHERE created<?",Date.now()-90*86400000)
    }
    if(action==="report"){
     const reason=clean(req.reason)
     if(!exists(target)||target===h||reason.length<4||reason.length>300)return fail("Enter a player and a 4–300 character reason.")
     if(get("SELECT id FROM reports WHERE reporter=? AND target=? AND created>?",h,target,Date.now()-86400000))return fail("You already reported this player today.")
     run("INSERT INTO reports(id,reporter,target,reason,created) VALUES(?,?,?,?,?)",randomUUID(),h,target,reason,Date.now())
    }
    if(action==="createClub"||action==="joinClub"){
     if(!/^[a-z0-9_-]{3,18}$/.test(target)||members(h))return fail("Use a 3–18 character club name and leave your current club first.")
     if(action==="createClub"&&!run("INSERT OR IGNORE INTO clubs VALUES(?,?)",target,h).changes)return fail("Club exists.")
     if(!get("SELECT name FROM clubs WHERE name=?",target))return fail("Club not found.")
     if(get("SELECT COUNT(*) n FROM members WHERE club=?",target).n>=50)return fail("Club is full.")
     run("INSERT INTO members VALUES(?,?)",h,target)
    }
    if(action==="leaveClub"){
     const club=members(h)
     run("DELETE FROM members WHERE handle=?",h);run("DELETE FROM club_roles WHERE handle=?",h)
     if(club)run("UPDATE clubs SET owner=(SELECT MIN(handle) FROM members WHERE club=?) WHERE name=? AND owner=? AND EXISTS(SELECT 1 FROM members WHERE club=?)",club,club,h,club)
     if(club&&!get("SELECT handle FROM members WHERE club=?",club))run("DELETE FROM clubs WHERE name=?",club)
    }
    if(action==="collectionBuy"||action==="collectionEquip"){
     const item=itemById(req.item);if(!item)return fail("Unknown collection item.")
     const owned=()=>get("SELECT 1 FROM inventory WHERE handle=? AND item=?",h,item.id)
     if(action==="collectionBuy"){
      db.exec("BEGIN IMMEDIATE");try{
       if(owned())throw Error("Already owned.");
       const price=collectionPrice(item);
       if(get("SELECT xp FROM users WHERE handle=?",h).xp<200*(item.level-1))throw Error("Level too low.");
       if(!run("UPDATE users SET coins=coins-? WHERE handle=? AND coins>=?",price,h,price).changes)throw Error("Insufficient coins.");
       run("INSERT INTO inventory VALUES(?,?)",h,item.id);db.exec("COMMIT")
      }catch(e){db.exec("ROLLBACK");return fail(e.message)}
     }else{if(!owned())return fail("Own the cosmetic first.");run("INSERT OR REPLACE INTO collection_equipped VALUES(?,?,?)",h,item.kind,item.id)}
    }
    if(action==="equip"){const item=clean(req.item);if(!get("SELECT 1 FROM inventory WHERE handle=? AND item=?",h,item))return fail("Own the cosmetic first.");run("INSERT OR REPLACE INTO equipped VALUES(?,?)",h,item)}
    if(action==="buy"){
     const item=clean(req.item),price=catalog[item]
     if(typeof price!=="number")return fail("Unknown cosmetic.")
     db.exec("BEGIN IMMEDIATE")
     try{
      if(get("SELECT 1 FROM inventory WHERE handle=? AND item=?",h,item))throw Error("Already owned.")
      if(!run("UPDATE users SET coins=coins-? WHERE handle=? AND coins>=?",price,h,price).changes)throw Error("Insufficient coins.")
      run("INSERT INTO inventory VALUES(?,?)",h,item);db.exec("COMMIT")
     }catch(e){db.exec("ROLLBACK");return fail(e.message)}
    }
    if(action==="chat"){
     const text=clean(req.text),channel=req.channel==="club"?(members(h)?"club:"+members(h):null):"global"
     if(!channel||!text||text.length>200)return fail("Enter a message of 1–200 characters.")
     if(Date.now()-(recent.get(h)||0)<2500)return fail("Please wait before chatting again.")
     recent.set(h,Date.now())
     const msg={id:randomUUID(),from:h,channel,text}
     messages.push(msg);if(messages.length>100)messages.shift()
     for(const peer of io.sockets.sockets.values()){
      const other=peer.data.handle
      if(other&&!banned(other)&&!blocked(h,other)&&(channel==="global"||"club:"+members(other)===channel))peer.emit("communityMessage",msg)
     }
    }
    if(action==="admin"){
     if(!process.env.ADMIN_HANDLES?.split(",").includes(h))return fail("Administrator access required.")
     return ack({ok:true,reports:all("SELECT * FROM reports WHERE status='open' ORDER BY created DESC LIMIT 100"),bans:all("SELECT handle FROM bans"),bugs:all("SELECT * FROM bug_reports ORDER BY created DESC LIMIT 100"),online:io.engine.clientsCount,uptime:Math.round(process.uptime()),memoryMB:Math.round(process.memoryUsage().rss/(1024*1024))})
    }
    if(action==="resolve"||action==="ban"||action==="unban"){
     if(!process.env.ADMIN_HANDLES?.split(",").includes(h))return fail("Administrator access required.")
     if(action==="resolve")run("UPDATE reports SET status='closed' WHERE id=?",clean(req.id))
     if(action==="ban"&&exists(target)&&target!==h){run("INSERT OR IGNORE INTO bans VALUES(?)",target);for(const peer of io.sockets.sockets.values())if(peer.data.handle===target)peer.disconnect(true)}
     if(action==="unban")run("DELETE FROM bans WHERE handle=?",target)
    }
    return ack({ok:true,...view(h)})
   }catch{fail("Community request failed. Try again.")}
  })
 }
 function cleanup(now=Date.now()){run("DELETE FROM direct_messages WHERE created<?",now-30*86400000);for(const [h,t] of recent)if(now-t>86400000)recent.delete(h)}
 cleanup()
 return {install,record,blocked,banned,cleanup}
}

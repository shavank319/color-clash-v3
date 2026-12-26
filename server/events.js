// UTC windows are deterministic across restarts. Only server-recorded matches count.
const day=86400000
export function eventWindow(now=Date.now()){
 const start=Math.floor(now/day)*day,weekday=new Date(start).getUTCDay()
 const weekend=weekday===0||weekday===6
 const from=weekend?start-(weekday===0?day:0):start
 return {id:(weekend?'weekend':'daily')+':'+from,title:weekend?'Weekend arena':'Daily color rally',start:from,end:from+(weekend?2:1)*day,own:weekend?3:2,community:weekend?40:15,coins:weekend?80:35}
}
export function eventStore(db){
 db.exec("CREATE TABLE IF NOT EXISTS scheduled_events(id TEXT PRIMARY KEY,title TEXT,start INTEGER,end INTEGER,own INTEGER,community INTEGER,coins INTEGER)")
 const get=(sql,...args)=>db.prepare(sql).get(...args)
 const all=(sql,...args)=>db.prepare(sql).all(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 function view(h,now=Date.now()){
  const e=get('SELECT * FROM scheduled_events WHERE start<=? AND end>? ORDER BY start DESC LIMIT 1',now,now)||eventWindow(now), own=get('SELECT COUNT(*) n FROM match_log WHERE handle=? AND created>=? AND created<?',h,e.start,e.end).n
  const total=get('SELECT COUNT(DISTINCT id) n FROM match_log WHERE created>=? AND created<?',e.start,e.end).n
  const club=get('SELECT club FROM members WHERE handle=?',h)?.club
  const clubWins=club?get('SELECT COUNT(*) n FROM match_log l JOIN members m ON m.handle=l.handle WHERE m.club=? AND l.won=1 AND l.created>=? AND l.created<?',club,e.start,e.end).n:0
  const claimed=!!get('SELECT 1 FROM rewards WHERE handle=? AND period=?',h,'event:'+e.id)
  const clubClaimed=!!get('SELECT 1 FROM rewards WHERE handle=? AND period=?',h,'club-event:'+e.id)
  const leaderboard=all('SELECT handle,COUNT(*) games,SUM(won) wins FROM match_log WHERE created>=? AND created<? GROUP BY handle ORDER BY wins DESC,games DESC,handle LIMIT 20',e.start,e.end)
  return {...e,progress:own,total,claimed,club,clubWins,clubClaimed,leaderboard,scheduled:all('SELECT * FROM scheduled_events WHERE end>? ORDER BY start LIMIT 10',now),history:all('SELECT id,title,start,end FROM scheduled_events WHERE end<=? ORDER BY end DESC LIMIT 10',now)}
 }
 function claim(h,kind,now=Date.now()){
  db.exec('BEGIN IMMEDIATE')
  try{
   const e=view(h,now),club=kind==='club'
   if(club?(!e.club||e.progress<1||e.clubWins<5):e.progress<e.own||e.total<e.community)throw Error('Mission requirements not met.')
   const key=(club?'club-event:':'event:')+e.id
   if(!run('INSERT OR IGNORE INTO rewards VALUES(?,?)',h,key).changes)throw Error('Already claimed.')
   run('UPDATE users SET coins=coins+? WHERE handle=?',club?25:e.coins,h)
   db.exec('COMMIT');return {ok:true}
  }catch(e){db.exec('ROLLBACK');return {ok:false,error:e.message}}
 }
 function schedule(req,now=Date.now()){
  const title=typeof req.title==='string'?req.title.trim():'',start=Number(req.start),end=Number(req.end),own=Number(req.own),community=Number(req.community),coins=Number(req.coins)
  if(!title||title.length>60||![start,end,own,community,coins].every(Number.isSafeInteger)||start<now||start>now+90*day||end<=start||end-start>7*day||own<1||own>100||community<1||community>100000||coins<1||coins>1000)return {ok:false,error:'Invalid event schedule or reward.'}
  if(get('SELECT 1 FROM scheduled_events WHERE start<? AND end>?',end,start))return {ok:false,error:'Event overlaps an existing schedule.'}
  run('INSERT INTO scheduled_events VALUES(?,?,?,?,?,?,?)','scheduled:'+start,title,start,end,own,community,coins)
  return {ok:true}
 }
 return {view,claim,schedule}
}

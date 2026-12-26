// UTC windows are deterministic across restarts. Only server-recorded matches count.
const day=86400000
export function eventWindow(now=Date.now()){
 const start=Math.floor(now/day)*day,weekday=new Date(start).getUTCDay()
 const weekend=weekday===0||weekday===6
 const from=weekend?start-(weekday===0?day:0):start
 return {id:(weekend?'weekend':'daily')+':'+from,title:weekend?'Weekend arena':'Daily color rally',start:from,end:from+(weekend?2:1)*day,own:weekend?3:2,community:weekend?40:15,coins:weekend?80:35}
}
export function eventStore(db){
 const get=(sql,...args)=>db.prepare(sql).get(...args)
 const all=(sql,...args)=>db.prepare(sql).all(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 function view(h,now=Date.now()){
  const e=eventWindow(now), own=get('SELECT COUNT(*) n FROM match_log WHERE handle=? AND created>=? AND created<?',h,e.start,e.end).n
  const total=get('SELECT COUNT(DISTINCT id) n FROM match_log WHERE created>=? AND created<?',e.start,e.end).n
  const club=get('SELECT club FROM members WHERE handle=?',h)?.club
  const clubWins=club?get('SELECT COUNT(*) n FROM match_log l JOIN members m ON m.handle=l.handle WHERE m.club=? AND l.won=1 AND l.created>=? AND l.created<?',club,e.start,e.end).n:0
  const claimed=!!get('SELECT 1 FROM rewards WHERE handle=? AND period=?',h,'event:'+e.id)
  const clubClaimed=!!get('SELECT 1 FROM rewards WHERE handle=? AND period=?',h,'club-event:'+e.id)
  const leaderboard=all('SELECT handle,COUNT(*) games,SUM(won) wins FROM match_log WHERE created>=? AND created<? GROUP BY handle ORDER BY wins DESC,games DESC,handle LIMIT 20',e.start,e.end)
  return {...e,progress:own,total,claimed,club,clubWins,clubClaimed,leaderboard}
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
 return {view,claim}
}

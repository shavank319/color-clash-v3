import {randomBytes} from 'node:crypto'
// Four registered players, single elimination. No prizes with monetary value.
// Brackets expire in memory; matches remain authoritative on the game server.
export function bracketManager(io,{available,launch,now=Date.now}){
 const events=new Map()
 const prune=()=>{for(const [code,b] of events)if(now()>b.expires)events.delete(code)}
 const view=b=>({code:b.code,owner:b.owner,mode:b.mode,starts:b.starts,entrants:b.entrants.slice(),matches:b.matches.map(({players,winner,started})=>({players,winner,started})),champion:b.champion})
 const notify=b=>{for(const s of io.sockets.sockets.values())if(b.entrants.includes(s.data.handle))s.emit('bracketUpdate',view(b))}
 function finish(info,winner){
  const b=events.get(info?.code),m=b?.matches[info?.index]
  if(!m||m.winner||!m.started||!m.players.includes(winner))return
  m.winner=winner
  if(info.index===2)b.champion=winner
  else if(b.matches[0].winner&&b.matches[1].winner)b.matches[2].players=[b.matches[0].winner,b.matches[1].winner]
  notify(b)
 }
 function install(socket){
  socket.on('bracket',(data,ack)=>{
   if(typeof ack!=='function')return
   prune()
   const h=socket.data.handle,fail=error=>ack({ok:false,error})
   if(!h)return fail('Sign in to enter competitions.')
   const action=data?.action
   if(action==='list')return ack({ok:true,events:[...events.values()].filter(b=>!b.champion).slice(0,30).map(view)})
   if(action==='create'){
    if(events.size>=50||[...events.values()].some(b=>b.owner===h&&!b.champion))return fail('Finish your existing competition first.')
    const raw=Number(data.starts),starts=Number.isFinite(raw)?Math.max(now(),raw):now()
    if(starts>now()+7*86400000)return fail('Choose a time in the next seven days.')
    let code;do{code=randomBytes(3).toString('hex').toUpperCase()}while(events.has(code))
    const b={code,owner:h,mode:['Classic','Dimension Flip','Chaos','Survival','Pulse Arena','Mystery Cards','Speed Clash','Hardcore','Battle Royale'].includes(data.mode)?data.mode:'Classic',starts,expires:starts+86400000,entrants:[h],matches:[],champion:null}
    events.set(code,b);return ack({ok:true,event:view(b)})
   }
   const b=events.get(typeof data?.code==='string'?data.code.toUpperCase():'')
   if(!b)return fail('Competition not found or expired.')
   if(action==='join'){
    if(b.matches.length||b.entrants.length>=4&&!b.entrants.includes(h))return fail('Competition full or started.')
    if(!b.entrants.includes(h))b.entrants.push(h)
    notify(b);return ack({ok:true,event:view(b)})
   }
   if(!b.entrants.includes(h))return fail('Join the competition first.')
   if(action==='start'){
    if(h!==b.owner||b.entrants.length!==4||b.matches.length||now()<b.starts)return fail('Host can start with four registered entrants at the scheduled time.')
    b.matches=[{players:b.entrants.slice(0,2),winner:null,started:false},{players:b.entrants.slice(2,4),winner:null,started:false},{players:[],winner:null,started:false}]
   }
   if(action==='play'){
    const idx=b.matches.findIndex(m=>m.players.includes(h)&&!m.winner&&!m.started)
    if(idx<0)return fail('No pending match for you.')
    const m=b.matches[idx]
    const players=m.players.map(name=>[...io.sockets.sockets.values()].find(s=>s.data.handle===name&&available(s)))
    if(players.length!==2||players.some(p=>!p))return fail('Both competitors must be connected and outside all rooms/queues.')
    m.started=true
    try{launch(players,b.mode,{code:b.code,index:idx})}catch{m.started=false;return fail('Unable to start. Try again.')}
   }
   if(action==='cancel'){
    if(h!==b.owner||b.matches.some(m=>m.started&&!m.winner))return fail('Only host can cancel while no match is ongoing.')
    events.delete(b.code);return ack({ok:true,event:null})
   }
   notify(b);ack({ok:true,event:view(b)})
  })
 }
 return {install,finish}
}

import {durableState} from "./durable-state.js"
import {modes,teamMode} from "../src/game/modes.js"
import {randomBytes} from 'node:crypto'
// 4–32 registered players, single elimination. No prizes with monetary value.
// Persist bracket metadata; unfinished matches are replayed after a restart.
export function bracketManager(io,{available,launch,db,now=Date.now}){
 const store=durableState(db,"brackets"),events=new Map(store.load()||[])
 for(const b of events.values())for(const m of b.matches)if(!m.winner)m.started=false
 const persist=()=>store.save([...events])
 const prune=()=>{let changed=false;for(const [code,b] of events)if(now()>b.expires){events.delete(code);changed=true}if(changed)persist()}
 const view=b=>({code:b.code,owner:b.owner,mode:b.mode,starts:b.starts,capacity:b.capacity,entrants:b.entrants.slice(),matches:b.matches.map(({players,winner,started,round})=>({players,winner,started,round})),champion:b.champion})
 const notify=b=>{persist();for(const s of io.sockets.sockets.values())if(b.entrants.includes(s.data.handle))s.emit('bracketUpdate',view(b))}
 function finish(info,winner){
  const b=events.get(info?.code),m=b?.matches[info?.index]
  if(!m||m.winner||!m.started||!m.players.includes(winner))return
  m.winner=winner
  if(m.next==null)b.champion=winner
  else {const parent=b.matches[m.next];parent.slots[m.slot]=winner;if(parent.slots.every(Boolean))parent.players=parent.slots.slice()}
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
    const asNumber=v=>typeof v==="number"||typeof v==="string"&&v.trim()?Number(v):NaN
    const raw=asNumber(data.starts),starts=Number.isFinite(raw)?Math.max(now(),raw):now()
    const capacity=asNumber(data.capacity)
    if(starts>now()+7*86400000)return fail('Choose a time in the next seven days.')
    let code;do{code=randomBytes(3).toString('hex').toUpperCase()}while(events.has(code))
    const b={code,owner:h,mode:modes.includes(data.mode)&&!teamMode(data.mode)?data.mode:'Classic',starts,capacity:[4,8,16,32].includes(capacity)?capacity:4,expires:starts+86400000,entrants:[h],matches:[],champion:null}
    events.set(code,b);persist();return ack({ok:true,event:view(b)})
   }
   const b=events.get(typeof data?.code==='string'?data.code.toUpperCase():'')
   if(!b)return fail('Competition not found or expired.')
   if(action==='join'){
    if(b.matches.length||b.entrants.length>=b.capacity&&!b.entrants.includes(h))return fail('Competition full or started.')
    if(!b.entrants.includes(h))b.entrants.push(h)
    notify(b);return ack({ok:true,event:view(b)})
   }
   if(!b.entrants.includes(h))return fail('Join the competition first.')
   if(action==='start'){
    if(h!==b.owner||b.entrants.length!==b.capacity||b.matches.length||now()<b.starts)return fail('Host can start when all registered slots are filled and the scheduled time has arrived.')
    let offset=0
    for(let count=b.capacity/2,round=1;count>=1;count/=2,round++){
     for(let i=0;i<count;i++)b.matches.push({players:round===1?b.entrants.slice(i*2,i*2+2):[],slots:[null,null],winner:null,started:false,round,next:count>1?offset+count+Math.floor(i/2):null,slot:i%2})
     offset+=count
    }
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
    events.delete(b.code);persist();return ack({ok:true,event:null})
   }
   if(!["start","play","status"].includes(action))return fail("Unknown tournament action.")
   notify(b);ack({ok:true,event:view(b)})
  })
 }
 function remove(h){for(const [code,b] of events)if(b.entrants.includes(h))events.delete(code);persist()}
 return {install,finish,remove}
}

import {createHmac,randomUUID} from "node:crypto"

// Generate short-lived TURN logins on the server. Never ship the shared secret.
function iceServers(id){
  const urls=(process.env.TURN_URLS||"").split(",").map(x=>x.trim()).filter(x=>/^turns?:/.test(x))
  const secret=process.env.TURN_SECRET
  const servers=[{urls:process.env.STUN_URL||"stun:stun.l.google.com:19302"}]
  if(urls.length&&secret){
    const username=Math.floor(Date.now()/1000+7200)+":"+id
    servers.push({urls,username,credential:createHmac("sha1",secret).update(username).digest("base64")})
  }
  return servers
}

const seated=(room,id)=>room?.players.find(p=>p.id===id&&!p.away)
function callers(room){
  return room.players.filter(p=>p.voice&&!p.away).map(p=>({id:p.id,session:p.voice,muted:!!p.muted}))
}
function broadcast(io,room,event,payload){
  for(const p of room.players)if(!p.away)io.to(p.id).emit(event,payload)
}
function roster(io,room){
  broadcast(io,room,"voiceRoster",{code:room.code,people:callers(room)})
}
export function exitVoice(io,room,id){
  const p=room?.players.find(p=>p.id===id)
  if(!p?.voice)return
  delete p.voice
  delete p.muted
  roster(io,room)
}

export function installComms(io,socket,currentRoom){
  function listen(event,fn){
    socket.on(event,(data,ack)=>{
      const reply=value=>{if(typeof ack==="function")ack(value)}
      const room=currentRoom(socket),p=seated(room,socket.id)
      if(!p||data?.code!==room.code)return reply({ok:false,error:"Join this room as a player first."})
      fn(room,p,data,reply)
    })
  }
  listen("roomChat",(room,p,data,reply)=>{
    if(p.chatMuted)return reply({ok:false,error:"Room host paused your chat."});
    const text=typeof data.text==="string"?data.text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu," ").trim():""
    if(!text||text.length>300)return reply({ok:false,error:"Enter 1–300 characters."})
    if(Date.now()-(p.lastChat||0)<750)return reply({ok:false,error:"Wait a moment before sending again."})
    p.lastChat=Date.now()
    broadcast(io,room,"roomChat",{id:randomUUID(),from:p.id,name:p.name,code:room.code,text})
    reply({ok:true})
  })
  listen("voiceList",(room,p,data,reply)=>reply({ok:true,people:callers(room)}))
  listen("voiceJoin",(room,p,data,reply)=>{
    if(p.voice)return reply({ok:false,error:"Already joined."})
    const others=callers(room)
    p.voice=randomUUID()
    p.muted=false
    roster(io,room)
    reply({ok:true,session:p.voice,others,iceServers:iceServers(p.voice)})
  })
  listen("voiceLeave",(room,p,data,reply)=>{
    exitVoice(io,room,socket.id)
    reply({ok:true})
  })
  listen("voiceMute",(room,p,data,reply)=>{
    if(!p.voice||typeof data.muted!=="boolean")return reply({ok:false})
    p.muted=data.muted
    roster(io,room)
    reply({ok:true})
  })
  listen("voiceSignal",(room,p,data,reply)=>{
    const target=seated(room,data.to)
    if(!p.voice||!target?.voice||target===p||p.voice!==data.session||target.voice!==data.targetSession)return reply({ok:false})
    const {type,sdp,candidate}=data
    let signal
    if((type==="offer"||type==="answer")&&typeof sdp==="string"&&sdp.length<=8000&&/^m=audio /m.test(sdp)&&!/^m=(?!audio )/m.test(sdp)){
      signal={type,sdp}
    }else if(type==="ice"&&typeof candidate?.candidate==="string"&&candidate.candidate.length<=1200){
      signal={type,candidate:{candidate:candidate.candidate,sdpMid:typeof candidate.sdpMid==="string"?candidate.sdpMid.slice(0,32):null,sdpMLineIndex:Number.isInteger(candidate.sdpMLineIndex)?candidate.sdpMLineIndex:0}}
    }else return reply({ok:false})
    io.to(target.id).emit("voiceSignal",{...signal,from:p.id,session:p.voice,targetSession:target.voice,code:room.code})
    reply({ok:true})
  })
}

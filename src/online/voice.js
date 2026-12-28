// One audio connection per consenting peer. The newest joiner creates each offer.
export function createCall(socket,code,update){
  const peers=new Map(),ignored=new Set()
  let volume=1
  const levels=new Map()
  let stream,session,servers,request=0,pending=false,people=[],warning=""
  function report(){
    update({people,joined:!!session,pending,warning,muted:!!stream&&!stream.getAudioTracks()[0]?.enabled,
      states:Object.fromEntries([...peers].map(([id,p])=>[id,p.pc.connectionState]))})
  }
  function send(event,data={}){
    if(socket.connected)socket.emit(event,{...data,code})
  }
  function drop(id){
    const p=peers.get(id)
    if(!p)return
    clearTimeout(p.check)
    peers.delete(id)
    p.pc.ontrack=p.pc.onicecandidate=p.pc.onconnectionstatechange=null
    p.pc.close()
    p.audio.pause()
    p.audio.srcObject=null
  }
  function leave(notify=true){
    ++request
    if(notify&&(pending||session))send("voiceLeave")
    session=null;pending=false;warning=""
    for(const track of stream?.getTracks()||[]){track.onended=null;track.stop()}
    stream=null
    for(const id of peers.keys())drop(id)
    report()
  }
  function roster(data){
    if(data.code!==code)return
    people=data.people
    for(const [id,p] of peers)if(!people.some(x=>x.id===id&&x.session===p.token))drop(id)
    if(session&&!people.some(x=>x.id===socket.id&&x.session===session))leave(false)
    else report()
  }
  function listen(audio){
    Promise.resolve(audio.play()).catch(()=>{
      if(audio.srcObject&&session){warning="Tap Enable audio to hear the call.";report()}
    })
  }
  function peer(id,token){
    if(peers.get(id)?.token===token)return peers.get(id)
    if(peers.has(id))drop(id)
    const pc=new RTCPeerConnection({iceServers:servers})
    const audio=new Audio()
    audio.volume=volume*(levels.get(id)??1);audio.autoplay=true;audio.muted=ignored.has(id)
    const p={pc,audio,token,queue:[],chain:Promise.resolve()}
    peers.set(id,p)
    p.check=setTimeout(()=>{
      if(session&&peers.get(id)===p&&pc.connectionState!=="connected"){
        warning="Voice is still connecting. Try another network or rejoin. Some networks require a TURN relay."
        report()
      }
    },15000)
    const signal=data=>{
      if(session&&peers.get(id)===p)send("voiceSignal",{...data,session,to:id,targetSession:token})
    }
    pc.onicecandidate=e=>{if(e.candidate)signal({type:"ice",candidate:e.candidate.toJSON()})}
    pc.ontrack=event=>{
      if(event.track.kind!=="audio")return
      audio.srcObject=event.streams[0]||new MediaStream([event.track])
      listen(audio)
    }
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==="connected"){
        clearTimeout(p.check)
        if(warning.startsWith("Voice is still")&&[...peers.values()].every(x=>x.pc.connectionState==="connected"))warning=""
      }
      if(pc.connectionState==="failed")warning="Voice connection failed. Rejoin or check the relay settings."
      report()
    }
    for(const track of stream.getAudioTracks())pc.addTrack(track,stream)
    p.describe=async description=>{
      if(peers.get(id)!==p||!session)return
      await pc.setLocalDescription(description)
      signal({type:description.type,sdp:description.sdp})
    }
    report()
    return p
  }
  function failed(){
    if(session){warning="A voice connection failed. Leave voice and rejoin to retry.";report()}
  }
  function receive(msg){
    if(!session||msg.code!==code||msg.targetSession!==session||!people.some(x=>x.id===msg.from&&x.session===msg.session))return
    try{
      const p=peer(msg.from,msg.session)
      if(p.token!==msg.session)return
      p.chain=p.chain.then(async()=>{
        if(peers.get(msg.from)!==p)return
        if(msg.type==="ice"){
          if(p.pc.remoteDescription)await p.pc.addIceCandidate(msg.candidate)
          else if(p.queue.length<64)p.queue.push(msg.candidate)
          return
        }
        await p.pc.setRemoteDescription({type:msg.type,sdp:msg.sdp})
        if(peers.get(msg.from)!==p||!session)return
        for(const candidate of p.queue.splice(0))await p.pc.addIceCandidate(candidate)
        if(msg.type==="offer")await p.describe(await p.pc.createAnswer())
      }).catch(()=>{if(peers.get(msg.from)===p)failed()})
    }catch{failed()}
  }
  async function join({muted=false}={}){
    if(pending||session)return
    const attempt=++request
    pending=true;warning="";report()
    try{
      if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)
        throw Error("Voice requires a supported browser on HTTPS or localhost.")
      const media=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:{ideal:1},sampleRate:{ideal:48000},latency:{ideal:0.03}}})
      if(attempt!==request){media.getTracks().forEach(t=>t.stop());return}
      stream=media
      const mic=stream.getAudioTracks()[0]
      if(!mic)throw Error("No microphone track available.")
      if("contentHint" in mic)mic.contentHint="speech"
      mic.enabled=!muted
      mic.onended=()=>leave()
      if(!socket.connected)throw Error("Reconnect before joining voice.")
      const response=await socket.timeout(8000).emitWithAck("voiceJoin",{code,muted})
      if(attempt!==request)return
      if(!response?.ok)throw Error(response.error||"Unable to join voice.")
      session=response.session;servers=response.iceServers;pending=false
      report()
      for(const x of response.others){
        if(!people.some(y=>y.id===x.id&&y.session===x.session))continue
        const p=peer(x.id,x.session)
        p.chain=p.pc.createOffer().then(p.describe).catch(()=>{if(peers.get(x.id)===p)failed()})
      }
    }catch(e){
      if(attempt!==request)return
      leave()
      warning=e.name==="NotAllowedError"?"Microphone permission denied. Allow it in browser settings and retry.":e.name==="NotFoundError"?"No microphone found.":e.message
      report()
    }
  }
  const disconnect=()=>leave(false)
  const hide=()=>leave()
  socket.on("voiceRoster",roster)
  socket.on("voiceSignal",receive)
  socket.on("disconnect",disconnect)
  window.addEventListener("pagehide",hide)
  let active=true
  socket.timeout(5000).emit("voiceList",{code},(err,r)=>{if(active&&!err&&r?.ok&&!session)roster({code,people:r.people})})
  return {
    join,leave,
    volume(value){
      volume=Number.isFinite(value)?Math.max(0,Math.min(1,value)):1
      for(const [id,p] of peers)p.audio.volume=volume*(levels.get(id)??1)
    },
    peerVolume(id,value){levels.set(id,Number.isFinite(value)?Math.max(0,Math.min(1,value)):1);if(peers.has(id))peers.get(id).audio.volume=volume*levels.get(id)},
    setMuted(value){
      const track=stream?.getAudioTracks()[0]
      if(!track||track.enabled===!value)return
      track.enabled=!value;send("voiceMute",{muted:value});report()
    },
    mute(){
      const track=stream?.getAudioTracks()[0]
      if(!track)return
      track.enabled=!track.enabled
      send("voiceMute",{muted:!track.enabled});report()
    },
    ignore(id,value){
      if(value)ignored.add(id);else ignored.delete(id)
      if(peers.has(id))peers.get(id).audio.muted=value
    },
    resume(){warning="";report();for(const p of peers.values())listen(p.audio)},
    dispose(){
      active=false
      socket.off("voiceRoster",roster);socket.off("voiceSignal",receive);socket.off("disconnect",disconnect)
      window.removeEventListener("pagehide",hide)
      leave()
    }
  }
}

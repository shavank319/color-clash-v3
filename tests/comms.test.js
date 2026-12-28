import test from "node:test"
import assert from "node:assert/strict"
import {once} from "node:events"
import {spawn} from "node:child_process"
import {io} from "socket.io-client"
import {createCall} from "../src/online/voice.js"

async function setup(t){
  const proc=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:"0",ACCOUNT_DB:":memory:",TURN_SECRET:"for-test-only",TURN_URLS:"turn:relay.example:3478"}})
  const clients=[]
  t.after(()=>{clients.forEach(c=>c.close());proc.kill()})
  const port=(await once(proc.stdout,"data"))[0].toString().match(/port (\d+)/)[1]
  for(let i=0;i<4;i++){
    const c=io("http://127.0.0.1:"+port,{forceNew:true,reconnection:false})
    clients.push(c);await once(c,"connect")
  }
  const [a,b,watch,other]=clients
  const ask=(c,event,data={})=>c.timeout(2500).emitWithAck(event,data)
  const {code}=await ask(a,"createRoom",{name:"Red",mode:"Chaos"})
  await ask(b,"joinRoom",{code,name:"Blue"})
  await ask(watch,"watch",{code})
  const outside=await ask(other,"createRoom",{name:"Outside"})
  return {a,b,watch,other,code,ask,outside:outside.code}
}

test("Text chat is player-only, rate limited, bounded and uses the actual sender",{timeout:10000},async t=>{
  const {a,b,watch,other,code,ask}=await setup(t)
  const leaks=[]
  for(const c of [watch,other])c.on("roomChat",m=>leaks.push(m))
  for(const c of [watch,other])assert.equal((await ask(c,"roomChat",{code,text:"outside"})).ok,false)
  for(const text of ["  ","x".repeat(301),{bad:true}])assert.equal((await ask(a,"roomChat",{code,text})).ok,false)
  const delivered=once(b,"roomChat")
  assert.equal((await ask(a,"roomChat",{code,name:"Fake",text:" Hi\nthere! "})).ok,true)
  const [msg]=await delivered
  assert.equal(msg.name,"Red");assert.equal(msg.from,a.id);assert.equal(msg.text,"Hi there!")
  assert.equal((await ask(a,"roomChat",{code,text:"flood"})).ok,false)
  await ask(a,"startGame")
  const again=once(a,"roomChat")
  await ask(b,"roomChat",{code,text:"Good luck"})
  assert.equal((await again)[0].text,"Good luck")
  assert.deepEqual(leaks,[])
})
test("Voice requires opt-in from both seats, rejects video, outsiders, stale sessions and spectators",{timeout:10000},async t=>{
  const {a,b,watch,other,code,ask,outside}=await setup(t)
  assert.equal((await ask(watch,"voiceJoin",{code})).ok,false)
  const x=await ask(a,"voiceJoin",{code})
  assert.ok(x.ok&&x.iceServers.length===2)
  assert.ok(!JSON.stringify(x).includes("for-test-only"))
  const offer={code,to:b.id,type:"offer",session:x.session,sdp:"v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"}
  assert.equal((await ask(a,"voiceSignal",offer)).ok,false)
  const y=await ask(b,"voiceJoin",{code})
  const z=await ask(other,"voiceJoin",{code:outside})
  assert.equal((await ask(a,"voiceSignal",{...offer,to:other.id,targetSession:z.session})).ok,false)
  offer.targetSession=y.session
  assert.equal((await ask(a,"voiceSignal",{...offer,sdp:offer.sdp+"m=video 9\r\n"})).ok,false)
  const seen=once(b,"voiceSignal")
  assert.ok((await ask(a,"voiceSignal",offer)).ok)
  assert.equal((await seen)[0].from,a.id)
  await ask(a,"voiceMute",{code,muted:true})
  assert.equal((await ask(b,"voiceList",{code})).people.find(p=>p.id===a.id).muted,true)
  await ask(b,"voiceLeave",{code})
  assert.ok((await ask(b,"voiceJoin",{code})).ok)
  assert.equal((await ask(a,"voiceSignal",offer)).ok,false)
  const roster=once(b,"voiceRoster")
  a.disconnect()
  assert.equal((await roster)[0].people.length,1)
})

test("Simulated browser microphone, peer handshake, ICE, mute, leave and permission cancellation over live sockets",{timeout:12000},async t=>{
  const {a,b,code}=await setup(t)
  const tracks=[],connections=[]
  const media=()=>{
    const track={enabled:true,stop(){this.stopped=true}}
    tracks.push(track)
    return {getTracks:()=>[track],getAudioTracks:()=>[track]}
  }
  globalThis.window={isSecureContext:true,addEventListener(){},removeEventListener(){}}
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:async opts=>{assert.equal(opts.video,false);return media()}}}})
  globalThis.Audio=class {pause(){} play(){return Promise.resolve()}}
  const sdp="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"
  globalThis.RTCPeerConnection=class{
    constructor(){connections.push(this)}
    addTrack(){}
    async createOffer(){return {type:"offer",sdp}}
    async createAnswer(){return {type:"answer",sdp}}
    async setLocalDescription(){this.onicecandidate({candidate:{toJSON:()=>({candidate:"candidate:mock",sdpMid:"0",sdpMLineIndex:0})}})}
    async setRemoteDescription(d){this.remoteDescription=d}
    async addIceCandidate(c){this.ice=c}
    close(){this.closed=true}
  }
  window.RTCPeerConnection=globalThis.RTCPeerConnection
  let state={}
  const left=createCall(a,code,s=>state=s),right=createCall(b,code,()=>{})
  assert.equal(tracks.length,0)
  await left.join();await right.join()
  for(let i=0;i<80&&(connections.length<2||connections.some(c=>!c.ice));i++)await new Promise(r=>setTimeout(r,20))
  assert.equal(connections.length,2)
  assert.ok(connections.every(c=>c.ice&&c.remoteDescription))
  left.mute();assert.equal(tracks[0].enabled,false);assert.ok(state.muted)
  left.mute();assert.ok(tracks[0].enabled)
  left.leave();assert.ok(tracks[0].stopped)
  let resolve
  navigator.mediaDevices.getUserMedia=()=>new Promise(r=>resolve=r)
  const waiting=left.join();left.leave();resolve(media());await waiting
  assert.ok(tracks[2].stopped)
  navigator.mediaDevices.getUserMedia=async()=>{throw Object.assign(Error(),{name:"NotAllowedError"})}
  await left.join();assert.match(state.warning,/denied/)
  b.disconnect();assert.ok(tracks[1].stopped)
  left.dispose();right.dispose()
  assert.ok(connections.every(c=>c.closed))
})

test("Compressed static files match plain responses and retain cache policy",async t=>{
  const {serve}=await import("../server/serve.js")
  const {createServer,get}=await import("node:http")
  const {gunzipSync,brotliDecompressSync}=await import("node:zlib")
  const {existsSync}=await import("node:fs")
  if(!existsSync("dist/index.html.gz"))return t.skip("Run npm run build first")
  const server=createServer(serve)
  server.listen(0,"127.0.0.1")
  await once(server,"listening");t.after(()=>server.close())
  function load(url,encoding){
    return new Promise((resolve,reject)=>{
      get("http://127.0.0.1:"+server.address().port+url,{headers:{"Accept-Encoding":encoding}},res=>{
        const chunks=[]
        res.on("data",b=>chunks.push(b))
        res.on("end",()=>resolve({headers:res.headers,data:Buffer.concat(chunks)}))
      }).on("error",reject)
    })
  }
  const html=await load("/online","gzip;q=0")
  assert.ok(!html.headers["content-encoding"])
  const path=html.data.toString().match(/src="(\/assets\/[^"]+\.js)"/)[1]
  const zipped=await load(path,"gzip"),plain=await load(path,"identity")
  assert.deepEqual(gunzipSync(zipped.data),plain.data)
  assert.ok(zipped.data.length<plain.data.length)
  assert.match(zipped.headers["cache-control"],/immutable/)
  const preferred=await load(path,"gzip, br")
  assert.equal(preferred.headers["content-encoding"],"br")
  assert.deepEqual(brotliDecompressSync(preferred.data),plain.data)
})

test("Players can join voice, chat and hang up during an active turn",{timeout:10000},async t=>{
  const {a,b,code,ask}=await setup(t)
  const state=once(a,"gameState")
  assert.ok((await ask(a,"startGame")).ok)
  const [game]=await state
  assert.equal(game.winner,null)
  for(const player of [a,b])assert.ok((await ask(player,"voiceJoin",{code})).ok)
  assert.equal((await ask(a,"voiceList",{code})).people.length,2)
  const reply=once(b,"roomChat")
  assert.ok((await ask(a,"roomChat",{code,text:"Your turn!"})).ok)
  assert.equal((await reply)[0].text,"Your turn!")
  await ask(b,"voiceLeave",{code})
  assert.equal((await ask(a,"voiceList",{code})).people.length,1)
  const received=once(a,"roomChat")
  assert.ok((await ask(b,"roomChat",{code,text:"Still here"})).ok)
  assert.equal((await received)[0].text,"Still here")
})

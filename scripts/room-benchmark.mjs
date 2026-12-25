// Local-only controlled benchmark, never sends requests to the public service.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0'},stdio:['ignore','pipe','inherit']})
const sockets=[],samples=[],setup=[],transport=process.env.BENCH_TRANSPORT||'websocket'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const ask=async(s,e,payload={})=>{const start=performance.now();const r=await s.timeout(10000).emitWithAck(e,payload);assert.ok(r?.ok,r?.error);return {r,ms:performance.now()-start}}
const summary=x=>{const a=x.slice().sort((a,b)=>a-b);return {n:a.length,median:+a[Math.floor(a.length*.5)].toFixed(1),p95:+a[Math.floor(a.length*.95)].toFixed(1)}}
try{
 const port=(await once(server.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 const base='http://127.0.0.1:'+port
 async function connect(){const begin=performance.now(),s=io(base,{forceNew:true,reconnection:false,transports:transport==='default'?['polling','websocket']:['websocket']});sockets.push(s);await once(s,'connect');setup.push(performance.now()-begin);return s}
 const rooms=await Promise.all(Array.from({length:12},async(_,i)=>{
  const [a,b]=await Promise.all([connect(),connect()])
  const views=new Map();for(const c of [a,b])c.on('gameState',v=>views.set(c,v))
  const {r:{code}}=await ask(a,'createRoom',{name:'Host'+i,seconds:0})
  await ask(b,'joinRoom',{code,name:'Guest'+i})
  const state=once(a,'gameState');await ask(a,'startGame');await state
  return {a,b,views}
 }))
 const pairs=await Promise.all(Array.from({length:4},async()=>Promise.all([connect(),connect()])))
 for(let round=0;round<6;round++){
  const locked=pairs.map(async([a,b],i)=>{const {r:{code}}=await ask(a,'createRoom',{name:'Locked'+i,password:'Bench-only-pass'});await ask(b,'joinRoom',{name:'Guest'+i,code,password:'Bench-only-pass'});await ask(b,'leaveRoom');await ask(a,'leaveRoom')})
  await wait(3)
  await Promise.all(rooms.map(async ({a,b,views})=>{
   const v=views.get(a),active=v.currentPlayer===0?a:b,st=views.get(active)
   const start=performance.now(),received=once(active,'gameState')
   await ask(active,'drawCard',{matchId:st.matchId,turnNumber:st.turnNumber})
   await received;samples.push(performance.now()-start)
  }))
  await Promise.all(locked)
  await wait(1050) // preserve password attempt rate limit
 }
 console.log(JSON.stringify({transport,connected:summary(setup),matchState:summary(samples),rooms:12,passwordRooms:4},null,2))
}finally{sockets.forEach(s=>s.close());if(server.exitCode===null){const done=once(server,'exit');server.kill();await done}}

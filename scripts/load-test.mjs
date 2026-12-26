import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
const server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',OPEN_GAME:'0'}})
const clients=[]
const count=Math.min(80,Math.max(1,Number(process.env.LOAD_ROOMS)||20))
try{
 const port=(await once(server.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 const base='http://127.0.0.1:'+port
 const samples=[]
 const ask=async(s,e,data={})=>{const start=performance.now();const r=await s.timeout(10000).emitWithAck(e,data);samples.push(performance.now()-start);assert.ok(r.ok,r.error);return r}
 async function connect(){const s=io(base,{forceNew:true,reconnection:false});clients.push(s);await once(s,'connect');return s}
 await Promise.all(Array.from({length:count},async(_,i)=>{
  const [a,b]=await Promise.all([connect(),connect()])
  const {code}=await ask(a,'createRoom',{name:'Host '+i})
  await ask(b,'joinRoom',{name:'Guest '+i,code})
  await ask(a,'startGame')
  await ask(b,'pingGame')
 }))
 samples.sort((a,b)=>a-b)
 console.log('PASS local load: '+count*2+' clients, '+count+' rooms, '+samples.length+' acknowledgements; median '+samples[Math.floor(samples.length/2)].toFixed(1)+' ms; p95 '+samples[Math.floor(samples.length*.95)].toFixed(1)+' ms')
}finally{clients.forEach(s=>s.close());if(server.exitCode===null){const done=once(server,'exit');server.kill();await done}}

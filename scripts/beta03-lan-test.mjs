import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import assert from 'node:assert/strict'
const child=spawn(process.execPath,['scripts/start-local.mjs','--lan','--ip=192.168.1.12'],{env:{...process.env,ACCOUNT_DB:':memory:',SCORE_FILE:'',OPEN_GAME:'0'},detached:true})
const clients=[]
try{
 const port=await new Promise((resolve,reject)=>{
  let text='';child.stdout.on('data',d=>{text+=d;const m=text.match(/Server listening on port (\d+)/);if(m)resolve(m[1])})
  child.once('exit',c=>reject(Error('LAN launcher exited '+c)))
  const timer=setTimeout(()=>reject(Error('LAN launcher did not start')),5000);timer.unref()
 })
 const base='http://127.0.0.1:'+port
 const local=io(base,{forceNew:true,reconnection:false,transports:['websocket'],extraHeaders:{Origin:'http://192.168.1.12:'+port}})
 clients.push(local);await once(local,'connect');assert.ok((await local.timeout(3000).emitWithAck('createRoom',{name:'LAN host'})).ok)
 const bad=io(base,{forceNew:true,reconnection:false,transports:['websocket'],extraHeaders:{Origin:'https://untrusted.example'}})
 clients.push(bad);await once(bad,'connect_error');assert.equal(bad.connected,false)
 console.log('PASS LAN launcher manual IPv4 allowlist, room creation and rejection of untrusted cross-origin WebSocket. No physical LAN device used.')
}finally{
 clients.forEach(c=>c.disconnect())
 if(child.exitCode===null){try{process.kill(-child.pid,'SIGTERM')}catch{};await once(child,'exit')}
}

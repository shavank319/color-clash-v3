import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {io} from 'socket.io-client'
import {roomRecovery} from '../server/room-recovery.js'
import {passwordRecord,checkPassword} from '../server/room-security.js'
import {bracketManager} from '../server/brackets.js'
import {createGame} from '../src/game/engine.js'
import {validateSave,writeSave,readSave,clearSave} from '../src/game/save.js'
const ask=(s,event,data={})=>new Promise((res,rej)=>s.timeout(5000).emit(event,data,(e,r)=>e?rej(e):res(r)))
const event=(s,name)=>once(s,name).then(([x])=>x)
const key='1'.repeat(64)
async function launch(env={}){
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',...env},stdio:['ignore','pipe','pipe']})
 let output=''
 const port=await new Promise((res,rej)=>{const timer=setTimeout(()=>rej(Error(output)),5000);child.stdout.on('data',d=>{output+=d;const m=output.match(/Server listening on port (\d+)/);if(m){clearTimeout(timer);res(Number(m[1]))}});child.stderr.on('data',d=>output+=d);child.once('exit',c=>{clearTimeout(timer);rej(Error('exit '+c+' '+output))})})
 return {child,port,async stop(){if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await once(child,'exit')}}}
}
async function connect(port,auth={},options={}){
 const s=io('http://127.0.0.1:'+port,{forceNew:true,reconnection:false,autoConnect:false,auth,...options})
 const ready=event(s,'connect');s.connect();await ready;return s
}
test('V200 save validates game and rejects duplicate card IDs',()=>{
 const game=createGame(2,7,'Classic'),data={name:'QA',schema:1,seats:['human','easy'],mode:'Classic',game}
 assert.ok(validateSave(data))
 const m=new Map(),store={setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)}
 assert.ok(writeSave('QA',data,store));assert.deepEqual(readSave('QA',store).game,game)
 const bad=structuredClone(data);bad.game.hands[1].push(bad.game.hands[0][0]);assert.equal(validateSave(bad),null)
 clearSave('QA',store);assert.equal(readSave('QA',store),null)
})
test('Encrypted recovery protects secrets and rejects wrong key',()=>{
 const db=new DatabaseSync(':memory:'),store=roomRecovery(db,key)
 const room={code:'ABCD',players:[{id:'a',name:'Secret name',token:'secret-ticket'}],game:createGame(2,7,'Classic')}
 store.save(room);const row=db.prepare('SELECT body FROM room_checkpoints').get()
 assert.ok(!row.body.includes('secret-ticket'));assert.equal(store.load()[0].players[0].token,'secret-ticket')
 assert.deepEqual(roomRecovery(db,'2'.repeat(64)).load(),[]);db.close()
 const pass=passwordRecord('secret123');assert.ok(checkPassword(pass,'secret123'));assert.ok(!checkPassword(pass,'wrong'))
})
test('32-player single-elimination advances through all five rounds',()=>{
 const sessions=new Map(),handlers=new Map(),launches=[]
 const manager=bracketManager({sockets:{sockets:sessions}},{available:()=>true,launch:(players,mode,info)=>launches.push({players,info})})
 for(let i=0;i<32;i++){const h='p'+i,s={data:{handle:h},emit(){},on:(n,fn)=>handlers.set(h,fn)};sessions.set(h,s);manager.install(s)}
 const call=(h,action,extra={})=>{let result;handlers.get(h)({action,...extra},r=>result=r);return result}
 const {code}=call('p0','create',{capacity:32}).event
 for(let i=1;i<32;i++)assert.ok(call('p'+i,'join',{code}).ok)
 assert.ok(call('p0','start',{code}).ok)
 for(let i=0;i<31;i++){
  const m=call('p0','status',{code}).event.matches[i];assert.equal(m.players.length,2)
  assert.ok(call(m.players[0],'play',{code}).ok);manager.finish(launches.at(-1).info,m.players[0])
 }
 assert.equal(call('p0','status',{code}).event.champion,'p0')
})
test('Password rooms, host authorization, restart recovery, private account export and deletion',{timeout:30000},async t=>{
 const folder=mkdtempSync(join(tmpdir(),'cc200-')),env={ACCOUNT_DB:join(folder,'db.sqlite'),ROOM_RECOVERY_KEY:key}
 let srv=await launch(env);const clients=[]
 t.after(async()=>{for(const s of clients)s.disconnect();await srv.stop();rmSync(folder,{recursive:true,force:true})})
 const client=async auth=>{const s=await connect(srv.port,auth);clients.push(s);return s}
 let a=await client({recover:true}),b=await client({recover:true}),outsider=await client()
 let ticketA=event(a,'ticket')
 const room=await ask(a,'createRoom',{name:'QAHost',password:'private123',listed:true})
 const tokA=await ticketA;assert.equal(room.ok,true)
 assert.ok(!(await ask(outsider,'publicRooms')).open.some(x=>x.code===room.code))
 assert.equal((await ask(outsider,'joinRoom',{code:room.code,name:'X',password:'wrong'})).ok,false)
 const ticketB=event(b,'ticket')
 assert.ok((await ask(b,'joinRoom',{code:room.code,name:'QAGuest',password:'private123'})).ok)
 const tokB=await ticketB
 assert.equal((await ask(b,'hostControl',{id:a.id,action:'kick'})).ok,false)
 assert.ok((await ask(a,'hostControl',{id:b.id,action:'mute'})).ok)
 assert.equal((await ask(b,'roomChat',{code:room.code,text:'blocked'})).ok,false)
 const ga=event(a,'gameState'),gb=event(b,'gameState')
 assert.ok((await ask(a,'startGame')).ok)
 const [va,vb]=await Promise.all([ga,gb]);assert.equal(va.myHand.length,va.handCounts[va.seat]);assert.equal(vb.myHand.length,vb.handCounts[vb.seat]);assert.deepEqual(va.handCounts,vb.handCounts)
 assert.equal((await ask(outsider,'watch',{code:room.code,password:'wrong'})).ok,false)
 await srv.stop();srv=await launch(env)
 a=await client({recover:true});b=await client({recover:true})
 const first=event(a,'gameState');assert.ok((await ask(a,'resumeSeat',tokA)).ok);const paused=await first
 assert.equal(paused.recovering,true);assert.equal(paused.turnDeadline,null)
 assert.equal((await ask(a,'drawCard')).ok,false)
 const restoredA=event(a,'gameState'),restoredB=event(b,'gameState')
 assert.ok((await ask(b,'resumeSeat',tokB)).ok)
 const [ra,rb]=await Promise.all([restoredA,restoredB]);assert.equal(ra.recovering,false);assert.deepEqual(ra.myHand,va.myHand);assert.deepEqual(rb.myHand,vb.myHand)
 assert.ok(ra.turnDeadline>Date.now())
 const registrant=await client(),reg=await ask(registrant,'account',{action:'register',handle:'privacyqa'})
 assert.ok(reg.key)
 const account=await client({key:reg.key})
 const exported=await ask(account,'account',{action:'export'})
 assert.equal(exported.data.profile[0].handle,'privacyqa');assert.ok(!JSON.stringify(exported.data).includes(reg.key));assert.ok(!('digest' in exported.data.profile[0]))
 assert.equal((await ask(account,'account',{action:'delete',key:'wrong',confirm:'privacyqa'})).ok,false)
 assert.ok((await ask(account,'account',{action:'delete',key:reg.key,confirm:'privacyqa'})).deleted)
 const stale=await client({key:reg.key});assert.equal((await ask(stale,'account',{action:'me'})).ok,false)
})

test('Password verification is nonblocking and room membership is revalidated after hashing',{timeout:15000},async t=>{
 const srv=await launch(),clients=[]
 t.after(async()=>{clients.forEach(c=>c.disconnect());await srv.stop()})
 const client=async()=>{const s=await connect(srv.port,{}, {transports:["websocket"]});clients.push(s);return s}
 const [host,guest,other]=await Promise.all([client(),client(),client()])
 const {code}=await ask(host,'createRoom',{name:'Locked',password:'bench-secret',listed:true})
 // Pending verification must not be able to create another room for the same socket.
 const attempt=ask(guest,'joinRoom',{code,name:'Joiner',password:'bench-secret'})
 const second=await ask(guest,'createRoom',{name:'Another'})
 assert.equal(second.ok,false)
 assert.ok((await attempt).ok)
 await ask(guest,'leaveRoom')
 await new Promise(r=>setTimeout(r,1050))
 const pending=ask(guest,'joinRoom',{code,name:'Joiner',password:'bench-secret'})
 // Socket order ensures verification has been dispatched before the ping.
 await ask(guest,"pingGame");
 await ask(host,'leaveRoom')
 assert.equal((await pending).ok,false)
 assert.ok((await ask(other,'pingGame')).ok)
 // Existing sync records and async hashes are interoperable (salt, KDF and digest unchanged).
 const {passwordRecordAsync,checkPasswordAsync}=await import('../server/room-security.js')
 const legacy=passwordRecord('old-pass')
 assert.ok(await checkPasswordAsync(legacy,'old-pass'))
 const modern=await passwordRecordAsync('new-pass')
 assert.ok(checkPassword(modern,'new-pass'))
})

test('WebSocket-first client can fall back to a polling-only server',{timeout:10000},async t=>{
 const {createServer}=await import('node:http')
 const {Server}=await import('socket.io')
 const http=createServer(),server=new Server(http,{transports:['polling']})
 server.on('connection',s=>s.on('pingGame',(_,ack)=>ack({ok:true})))
 http.listen(0,'127.0.0.1');await once(http,'listening')
 const s=io('http://127.0.0.1:'+http.address().port,{transports:['websocket','polling'],tryAllTransports:true,rememberUpgrade:true,forceNew:true,reconnection:false,autoConnect:false})
 t.after(async()=>{s.close();await server.close()})
 const ready=event(s,'connect');s.connect();await ready
 assert.equal(s.io.engine.transport.name,'polling')
 assert.ok((await ask(s,'pingGame')).ok)
})

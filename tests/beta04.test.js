import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function setup(t){
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0',TURN_URLS:'turn:relay.example:3478',TURN_SECRET:'test-only-secret'}})
 const clients=[];t.after(()=>{clients.forEach(s=>s.disconnect());child.kill()})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 async function connect(key,identity){
  const s=io('http://127.0.0.1:'+port,{forceNew:true,reconnection:false,autoConnect:false,auth:{key,identity,recover:true},transports:['websocket']})
  s.on('ticket',token=>s.ticket=token);s.on('roomUpdate',r=>s.room=r)
  clients.push(s);const ready=once(s,'connect');s.connect();await ready;return s
 }
 const ask=(s,event,d={})=>s.timeout(5000).emitWithAck(event,d)
 async function register(handle){const anonymous=await connect();const r=await ask(anonymous,'account',{action:'register',handle});assert.ok(r.key);anonymous.disconnect();return {key:r.key,s:await connect(r.key)}}
 return {connect,ask,register}
}
test('Beta 04: persistent account privacy immediately filters room chat, voice roster/signals, reactions, and friend/DM access without stopping the match',{timeout:18000},async t=>{
 const {connect,ask,register}=await setup(t)
 const {key:ak,s:a}=await register('alphaqa'),{s:b}=await register('bravoqa')
 const g=await connect(undefined,'a'.repeat(32)),w=await connect(),otherDevice=await connect(ak)
 await ask(a,'account',{action:'add',handle:'bravoqa'});await ask(b,'account',{action:'add',handle:'alphaqa'})
 const {code}=await ask(a,'createRoom',{name:'host'})
 await ask(b,'joinRoom',{code,name:'friend'});await ask(g,'joinRoom',{code,name:'Guest'})
 assert.ok((await ask(w,'watch',{code})).ok)
 const state=once(a,'gameState');assert.ok((await ask(a,'startGame')).ok);await state
 const va=await ask(a,'voiceJoin',{code,muted:true}),vb=await ask(b,'voiceJoin',{code})
 assert.ok(va.ok&&vb.ok);assert.equal((await ask(b,'voiceList',{code})).people.find(p=>p.id===a.id).muted,true)
 assert.ok(!JSON.stringify(va).includes('test-only-secret'))
 const signal={code,to:b.id,session:va.session,targetSession:vb.session,type:'offer',sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'}
 let seen=once(b,'voiceSignal');assert.ok((await ask(a,'voiceSignal',signal)).ok);await seen
 const rosterA=once(a,'voiceRoster'),rosterB=once(b,'voiceRoster')
 assert.ok((await ask(otherDevice,'community',{action:'block',target:'bravoqa'})).ok)
 const [[ra],[rb]]=await Promise.all([rosterA,rosterB])
 assert.deepEqual(ra.people.map(p=>p.id),[a.id]);assert.deepEqual(rb.people.map(p=>p.id),[b.id])
 assert.equal((await ask(a,'voiceSignal',signal)).ok,false)
 assert.equal((await ask(b,'voiceSignal',{...signal,to:a.id,session:vb.session,targetSession:va.session})).ok,false)
 assert.equal((await ask(b,'community',{action:'dm',target:'alphaqa',text:'Blocked'})).ok,false)
 assert.equal((await ask(b,'account',{action:'add',handle:'alphaqa'})).ok,false)
 const leaks=[];b.on('roomChat',m=>leaks.push(m));w.on('roomChat',m=>leaks.push(m))
 seen=once(g,'roomChat');assert.ok((await ask(a,'roomChat',{code,text:'Hello guest'})).ok);const [msg]=await seen
 assert.equal(msg.name,'alphaqa');assert.equal(msg.senderKey,a.room.players[0].commsId)
 await sleep(50);assert.deepEqual(leaks,[])
 const blockedReaction=[];b.on('reaction',r=>blockedReaction.push(r));seen=once(g,'reaction')
 assert.ok((await ask(a,'react','👏')).ok);await seen;await sleep(30);assert.deepEqual(blockedReaction,[])
 // Host pause applies while the match runs; voice remains separately opt-in.
 assert.ok((await ask(a,'hostControl',{id:g.id,action:'mute'})).ok)
 assert.equal((await ask(g,'roomChat',{code,text:'paused'})).ok,false)
 assert.ok((await ask(a,'hostControl',{id:g.id,action:'mute'})).ok)
 assert.ok((await ask(g,'roomChat',{code,text:'resumed'})).ok)
 assert.ok((await ask(a,'community',{action:'report',target:'bravoqa',reason:'Test report for moderator'})).ok)
 assert.equal((await ask(a,'community',{action:'report',target:'bravoqa',reason:'Duplicate report'})).ok,false)
 assert.ok((await ask(otherDevice,'community',{action:'unblock',target:'bravoqa'})).ok)
 assert.equal((await ask(a,'voiceList',{code})).people.length,2)
 // Stable public communication ID through a guest reconnect.
 const oldId=g.room.players.find(p=>p.id===g.id).commsId,token=g.ticket
 const resumed=await connect(undefined,'a'.repeat(32))
 assert.ok((await ask(resumed,'resumeSeat',token)).ok)
 assert.equal(resumed.room.players.find(p=>p.id===resumed.id).commsId,oldId)
 assert.equal((await ask(resumed,'syncRoom')).ok,true)
})
test('Beta 04: one-time recovery preserves account progress, invalidates all old access sessions, and rejects reuse',{timeout:12000},async t=>{
 const {connect,ask,register}=await setup(t)
 const {key,s}=await register('recoverqa')
 const device=await connect(key)
 const first=await ask(s,'account',{action:'claim'}),second=await ask(device,'account',{action:'claim'})
 assert.equal(first.user.xp,second.user.xp);assert.ok(first.user.xp>0)
 const {code}=await ask(s,'account',{action:'backup'});assert.match(code,/^[a-f0-9]{64}$/)
 const guest=await connect()
 assert.equal((await ask(guest,'account',{action:'recover',handle:'recoverqa',code:'0'.repeat(64)})).ok,false)
 const disconnected=Promise.all([once(s,'disconnect'),once(device,'disconnect')])
 const recovered=await ask(guest,'account',{action:'recover',handle:'recoverqa',code});assert.ok(recovered.key);assert.notEqual(recovered.key,key)
 await disconnected
 assert.equal((await ask(guest,'account',{action:'recover',handle:'recoverqa',code})).ok,false)
 assert.equal((await ask(await connect(key),'account',{action:'me'})).ok,false)
 const restored=await ask(await connect(recovered.key),'account',{action:'me'})
 assert.equal(restored.user.xp,first.user.xp);assert.equal(restored.user.streak,first.user.streak);assert.equal(restored.user.handle,'recoverqa')
})

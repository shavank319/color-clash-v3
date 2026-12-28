import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { io } from 'socket.io-client'
const delay=ms=>new Promise(r=>setTimeout(r,ms))
test('Beta 03: independent transports, idempotent joining, private targeted sync, active-seat resume, spectator and host migration',{timeout:20000},async t=>{
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0'}})
 const peers=[];t.after(()=>{peers.forEach(p=>p.disconnect());child.kill()})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 const base='http://127.0.0.1:'+port
 async function connect(identity,transport='websocket'){
  const p=io(base,{forceNew:true,reconnection:false,transports:[transport],autoConnect:false,auth:{recover:true,identity}})
  peers.push(p);p.room=null;p.view=null;p.ticket=null;p.frames=0
  p.on('roomUpdate',r=>p.room=r);p.on('gameState',v=>{p.view=v;p.frames++});p.on('ticket',ticket=>p.ticket=ticket)
  const ready=once(p,'connect');p.connect();await ready;return p
 }
 const ask=(p,e,d={})=>p.timeout(4000).emitWithAck(e,d)
 const event=async(p,e)=>{const [x]=await once(p,e);return x}
 const a=await connect('a'.repeat(32)),b=await connect('b'.repeat(32),'polling'),w=await connect('c'.repeat(32))
 const {code}=await ask(a,'createRoom',{name:'Host',mode:'Dimension Flip',seconds:15})
 assert.ok((await ask(b,'joinRoom',{code:code.toLowerCase(),name:'Phone'})).ok)
 let snapshot=event(b,'roomUpdate');assert.ok((await ask(b,'joinRoom',{code,name:'Phone'})).ok);assert.equal((await snapshot).players.length,2)
 assert.ok((await ask(w,'watch',{code})).ok)
 let views=Promise.all([event(a,'gameState'),event(b,'gameState'),event(w,'gameState')])
 assert.ok((await ask(a,'startGame')).ok)
 let [av,bv,wv]=await views
 assert.equal(av.turnDeadline,bv.turnDeadline);assert.equal(av.duration,15000);assert.equal(wv.seat,-1);assert.deepEqual(wv.myHand,[]);assert.equal(wv.opponentBacks,undefined)
 assert.equal(av.myHand.length,7);assert.ok(av.opponentBacks[1].every(c=>!('id' in c)&&!('back' in c)))
 const frames=a.frames,watchFrames=w.frames;const refresh=event(b,'gameState')
 assert.ok((await ask(b,'syncRoom')).ok);assert.deepEqual((await refresh).myHand,bv.myHand)
 await delay(40);assert.equal(a.frames,frames);assert.equal(w.frames,watchFrames)
 const token=b.ticket,imposter=await connect('d'.repeat(32));assert.equal((await ask(imposter,'resumeSeat',token)).ok,false)
 const replacement=await connect('b'.repeat(32)),oldDisconnected=once(b,'disconnect')
 let restore=event(replacement,'gameState')
 assert.ok((await ask(replacement,'resumeSeat',token)).ok);await oldDisconnected
 const restored=await restore;assert.deepEqual(restored.myHand,bv.myHand);assert.equal(restored.turnDeadline,bv.turnDeadline)
 assert.equal(replacement.room.players.length,2);assert.notEqual(replacement.ticket,token)
 assert.equal((await ask(imposter,'resumeSeat',token)).ok,false)
 restore=event(replacement,'gameState');assert.ok((await ask(replacement,'resumeSeat',token)).ok);await restore
 const active=restored.currentPlayer===0?a:replacement
 const current=active.view;views=Promise.all([event(a,'gameState'),event(replacement,'gameState'),event(w,'gameState')])
 assert.ok((await ask(active,'drawCard',{matchId:current.matchId,turnNumber:current.turnNumber})).ok)
 const next=await views;assert.ok(next.every(v=>v.turnNumber===current.turnNumber+1&&v.turnDeadline===next[0].turnDeadline))
 assert.equal((await ask(active,'drawCard',{matchId:current.matchId,turnNumber:current.turnNumber})).ok,false)
 assert.equal((await ask(w,'callUno',{matchId:current.matchId})).ok,false)
 const hostUpdate=event(replacement,'roomUpdate');assert.ok((await ask(a,'leaveRoom')).ok);assert.equal((await hostUpdate).players[0].isHost,true)
 assert.equal((await ask(imposter,'syncRoom')).ok,false)
})

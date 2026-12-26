import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,playCard,canPlay} from '../src/game/engine.js'
import {modes,modeClock,variantDeck} from '../src/game/modes.js'
import {DIFFICULTIES,PERSONALITIES,takeAiTurn} from '../src/game/ai.js'
import {items,collections,localUnlocked} from '../src/game/collection.js'
const card=(id,color,value)=>({id,color,value:String(value),type:'number'})
function scenario(mode,value=2,topValue=2,topColor='red',color='red'){
 return {...createGame(4,7,mode),currentPlayer:0,currentColor:topColor,direction:1,winner:null,turnNumber:0,debt:0,out:[],usedCounter:[],hands:[[card(1000,color,value),card(1001,'blue',9)],[card(1002,'green',1)],[card(1003,'blue',5)],[card(1004,'yellow',6)]],discardPile:[card(1005,topColor,topValue)]}
}
test('V300 has 19 distinct modes, 15 second default, one Battle Royale',()=>{
 assert.equal(modes.length,19);assert.equal(new Set(modes).size,19);assert.equal(modeClock('Classic'),15);assert.equal(modeClock('Blitz Rush'),8)
})
test('V300 rules change actual validated turns',()=>{
 let s=scenario('Blitz Rush');s.plays=2;assert.equal(playCard(s,1000).currentPlayer,0)
 s=scenario('Color Lock',2,2,'red','green');assert.equal(playCard(s,1000),s)
 s=scenario('Twin Trouble');assert.equal(playCard(s,1000).currentPlayer,0)
 s=scenario('Mystery Storm',7,7);assert.equal(playCard(s,1000).direction,-1)
 s=scenario('Team Clash');assert.equal(playCard(s,1000).currentPlayer,2)
 s=scenario('Energy Battle',9,9);s.energy[0]=6;const e=playCard(s,1000);assert.equal(e.energy[0],0);assert.equal(e.currentPlayer,0)
 s=scenario('King of Colors');s.crowns[0]=4;assert.equal(playCard(s,1000).winner,0)
 s=scenario('Reverse Reality');assert.equal(playCard(s,1000).direction,-1)
 s=scenario('Card Fusion',2,2,'red','green');assert.equal(playCard(s,1000).hands[1].length,2)
 s=scenario('Battle Royale');s.hands[0]=[s.hands[0][0]];s.waves=3;const wave=playCard(s,1000);assert.equal(wave.waves,4);assert.equal(wave.hands[1].length,8)
})
test('all modes and 5 AI levels simulate legal turns with unique card IDs',()=>{
 assert.equal(DIFFICULTIES.length,5);assert.equal(PERSONALITIES.length,8)
 for(const mode of modes)for(const difficulty of DIFFICULTIES){
  let s=createGame(mode==='Team Clash'||mode==='Team Battle'?4:2,7,mode)
  const n=variantDeck(mode).length
  for(let i=0;i<180&&s.winner===null;i++){
   const next=takeAiTurn(s,difficulty);assert.notEqual(next,s,mode);s=next
   const ids=[...s.hands.flat(),...s.drawPile,...s.discardPile].map(c=>c.id)
   assert.equal(new Set(ids).size,ids.length,mode)
   assert.ok(ids.length>=n,mode)
  }
 }
})
test('240 items, exact category counts, unlock limits',()=>{
 assert.equal(items.length,240);assert.equal(new Set(items.map(i=>i.id)).size,240)
 for(const [kind,n] of Object.entries(collections))assert.equal(items.filter(x=>x.kind===kind).length,n)
 assert.equal(localUnlocked(items[0],0),true);assert.equal(localUnlocked(items[49],0),false)
})

import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
test('all new variants start and synchronize private hands on independent sockets',{timeout:25000},async t=>{
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0'}})
 const clients=[];t.after(()=>{clients.forEach(c=>c.disconnect());child.kill()})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 async function connect(){const s=io('http://127.0.0.1:'+port,{forceNew:true,reconnection:false,transports:['websocket']});clients.push(s);await once(s,'connect');return s}
 const ask=(s,e,d={})=>s.timeout(5000).emitWithAck(e,d)
 for(const mode of [...modes.slice(10),'Battle Royale']){
  const seats=await Promise.all(Array.from({length:mode==='Team Clash'?4:2},connect))
  const {code}=await ask(seats[0],'createRoom',{mode,name:'Host'})
  assert.ok(code,mode)
  for(const [i,s] of seats.slice(1).entries())assert.equal((await ask(s,'joinRoom',{code,name:'Guest'+i})).ok,true,mode)
  const events=seats.map(s=>once(s,'gameState'))
  assert.equal((await ask(seats[0],'startGame')).ok,true,mode)
  const views=(await Promise.all(events)).map(v=>v[0])
  assert.equal(views[0].mode,mode);assert.equal(views[0].duration,mode==='Blitz Rush'?8000:15000)
  assert.equal(views[0].hands,undefined);assert.equal(views[0].drawPile,undefined)
  const ids=views.flatMap(v=>v.myHand.map(c=>c.id));assert.equal(new Set(ids).size,ids.length)
  const v=views[0],active=seats[v.currentPlayer],updates=seats.map(s=>once(s,'gameState'))
  assert.equal((await ask(active,'drawCard',{matchId:v.matchId,turnNumber:v.turnNumber})).ok,true)
  const next=(await Promise.all(updates)).map(x=>x[0]);assert.equal(next[0].turnNumber,v.turnNumber+1)
  assert.ok(next.every(x=>x.turnNumber===next[0].turnNumber))
  assert.equal((await ask(active,'drawCard',{matchId:v.matchId,turnNumber:v.turnNumber})).ok,false)
  seats.forEach(s=>s.disconnect())
 }
})
test('account collection is server-validated, persists across sockets and exports',{timeout:10000},async t=>{
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0'}})
 const clients=[];t.after(()=>{clients.forEach(c=>c.disconnect());child.kill()})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 async function connect(auth={}){const s=io('http://127.0.0.1:'+port,{auth,forceNew:true,reconnection:false});clients.push(s);await once(s,'connect');return s}
 const ask=(s,e,d={})=>s.timeout(5000).emitWithAck(e,d)
 const guest=await connect()
 assert.equal((await ask(guest,'community',{action:'collectionBuy',item:'back-0'})).ok,false)
 const register=await ask(guest,'account',{action:'register',handle:'v300qa'})
 assert.ok(register.key)
 const user=await connect({key:register.key})
 assert.equal((await ask(user,'community',{action:'collectionEquip',item:'back-0'})).ok,false)
 assert.equal((await ask(user,'community',{action:'collectionBuy',item:'back-29'})).ok,false)
 assert.equal((await ask(user,'community',{action:'collectionBuy',item:'back-0'})).ok,true)
 assert.equal((await ask(user,'community',{action:'collectionBuy',item:'back-0'})).ok,false)
 assert.equal((await ask(user,'community',{action:'collectionEquip',item:'back-0'})).collection.back,'back-0')
 user.disconnect()
 const again=await connect({key:register.key})
 assert.equal((await ask(again,'community',{action:'me'})).collection.back,'back-0')
 assert.deepEqual((await ask(again,'account',{action:'export'})).data.collection,[{kind:'back',item:'back-0'}])
})

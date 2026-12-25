import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,playCard,expireTurn,canPlay} from '../src/game/engine.js'
import {takeAiTurn} from '../src/game/ai.js'
import {modes,turnOver} from '../src/game/modes.js'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
const cards=g=>[...g.hands.flat(),...g.drawPile,...g.discardPile]
test('Dimension Flip turns every pile over, preserving identifiers and both faces',()=>{
 const g=createGame(3,7,'Dimension Flip')
 assert.deepEqual(turnOver(turnOver(g)).hands,g.hands)
 const flip=cards(g).find(c=>c.type==='flip')
 const a=playCard({...g,currentPlayer:0,hands:[[flip,{id:500,back:{color:'red'}}],...g.hands.slice(1)],currentColor:flip.color},flip.id)
 assert.equal(a.dark,true)
 assert.deepEqual(a.hands[1],turnOver(g).hands[1])
 assert.equal(a.discardPile.at(-1).value,flip.back.value)
})
test('Chaos attacks stack, reject numbers and collect on timeout, eliminating the victim',()=>{
 const g=createGame(3,7,'Chaos')
 const a={id:200,color:'blue',type:'blast',value:'+5'},b={id:201,color:'red',type:'nova',value:'+8'}
 let state={...g,currentPlayer:0,currentColor:'blue',debt:0,hands:[[a,...g.hands[0]],[b,...g.hands[1]],g.hands[2]]}
 state=playCard(state,200)
 assert.equal(state.debt,5)
 assert.equal(canPlay({type:'number',color:'blue'},[],a,'blue',state),false)
 state=playCard(state,201)
 assert.equal(state.debt,13)
 state=expireTurn(state)
 assert.deepEqual(state.out,[2]);assert.equal(state.currentPlayer,0);assert.equal(state.debt,0)
})
test('AI matches finish without lost cards or eliminated turns across 2, 4, 8 and 10 seats',()=>{
 for(const mode of modes)for(const n of [2,4,8,10])for(let trial=0;trial<5;trial++){
  let g=createGame(n,7,mode)
  const total=cards(g).length
  for(let j=0;j<2000&&g.winner===null;j++){
   assert.ok(!g.out.includes(g.currentPlayer))
   g=takeAiTurn(g,['medium','hard','expert','aggressive','strategic','defensive','random','easy'][j%8])
   const all=cards(g)
   assert.equal(all.length,total)
   assert.equal(new Set(all.map(c=>c.id)).size,total)
  }
  assert.notEqual(g.winner,null,mode+' '+n)
 }
})
test('Private keys, mutual friends, daily rewards, ready checks, QR and bot substitution',{timeout:16000},async t=>{
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',CLIENT_ORIGIN:'http://localhost:5173'}})
 const clients=[]
 t.after(()=>{clients.forEach(c=>c.close());child.kill()})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 async function client(key){
   const s=io('http://localhost:'+port,{auth:{key,recover:true},forceNew:true,extraHeaders:{Origin:'http://localhost:5173'}})
   clients.push(s);await once(s,'connect');return s
 }
 const ask=(s,event,data={})=>s.timeout(4000).emitWithAck(event,data)
 const guest=await client()
 const reg=await ask(guest,'account',{action:'register',handle:'alpha'})
 assert.ok(reg.key)
 const a=await client(reg.key)
 const b=await client((await ask(await client(),'account',{action:'register',handle:'beta'})).key)
 const account=(s,action,handle)=>ask(s,'account',{action,handle})
 assert.equal((await account(a,'claim')).user.xp,20)
 assert.equal((await account(a,'claim')).user.xp,20)
 assert.deepEqual((await account(a,'add','beta')).user.pending,['beta'])
 assert.deepEqual((await account(b,'add','alpha')).user.friends,['alpha'])
 assert.equal((await account(guest,'me')).ok,false)
 const {code}=await ask(a,'createRoom',{mode:'Dimension Flip',listed:true,size:5,seconds:20})
 assert.equal((await ask(b,'publicRooms')).open[0].code,code)
 assert.ok((await ask(a,'inviteQR')).grid.length>10)
 await ask(b,'joinRoom',{code,name:'B'})
 await ask(b,'ready')
 assert.equal((await ask(a,'startGame')).ok,false)
 await ask(b,'ready')
 const started=once(a,'gameState')
 assert.equal((await ask(a,'startGame')).ok,true)
 const [g]=await started
 assert.equal(g.mode,'Dimension Flip');assert.equal(g.duration,20000);assert.equal((await ask(guest,'publicRooms')).open.length,0)
 assert.ok(g.myHand.every(c=>c.back));assert.ok(!JSON.stringify(g).includes(reg.key))
 const next=once([b,a][g.currentPlayer],'gameState')
 ;[a,b][g.currentPlayer].disconnect()
 assert.equal((await next)[0].turnNumber,1)
})
test('Chaos counter reverses a stack once per player',()=>{
 const g=createGame(3,7,'Chaos')
 const c={id:400,color:'blue',value:'Rev',type:'reverse'}
 const next=playCard({...g,direction:1,currentPlayer:0,debt:8,hands:[[c,...g.hands[0]],...g.hands.slice(1)]},400)
 assert.equal(next.currentPlayer,2)
 assert.equal(next.debt,8)
 assert.equal(canPlay(c,[],c,'blue',{...next,currentPlayer:0}),false)
})
test('All special openings give the first seat a legal, mode-specific move',()=>{
 for(const [mode,type] of [['Chaos','blast'],['Survival','draw2'],['Dimension Flip','flip']]){
  for(let n=2;n<=10;n++)for(const size of [5,7,9]){
   const g=createGame(n,size,mode)
   assert.equal(g.currentPlayer,0)
   assert.ok(g.hands.every(h=>h[0].type===type&&h.length===size))
   const next=playCard(g,g.hands[0][0].id)
   if(mode==='Dimension Flip')assert.equal(next.dark,true)
   else{
    assert.equal(next.debt,mode==='Chaos'?5:2)
    assert.equal(playCard(next,next.hands[1][0].id).debt,2*next.debt)
   }
  }
 }
})
test('An empty Survival hand triggers a wave, only the last player wins',()=>{
 const g=createGame(3,7,'Survival')
 const card={type:'number',color:g.currentColor,id:999,value:'2'}
 const s=playCard({...g,hands:[[card],g.hands[1],g.hands[2]]},999)
 assert.equal(s.winner,null);assert.deepEqual(s.hands.map(h=>h.length),[3,11,11])
 const last=playCard({...s,currentPlayer:0,hands:[[card],s.hands[1],s.hands[2]]},999)
 assert.equal(last.winner,0);assert.deepEqual(last.out,[1,2])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import {newCup,finishRound} from '../server/cup.js'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('Cup awards one point per completed match and freezes at the target',()=>{
 assert.equal(newCup(9),null)
 for(const target of [2,3]){
  const r={players:[{}, {}, {}],cup:newCup(target),game:{winner:0},matchId:'start'}
  finishRound(r);finishRound(r)
  assert.deepEqual(r.cup.wins,[1,0,0])
  for(let i=1;i<target;i++){r.matchId=i;finishRound(r)}
  assert.equal(r.cup.champion,0)
  r.matchId=7;r.game.winner=1;finishRound(r)
  assert.equal(r.cup.round,target)
 }
})

test('App shortcuts stay in scope and offline entry is present',()=>{
 const m=JSON.parse(readFileSync('public/manifest.webmanifest'))
 assert.equal(m.display,'standalone')
 assert.deepEqual(m.shortcuts.map(s=>s.url),['/online','/online#join-friend'])
 for(const icon of m.icons)assert.ok(readFileSync('public'+icon.src).length>500)
})

test('Presence, mutual invites, daily streak, cup roster and protected headers',{timeout:30000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'cc20-'))
 const file=join(dir,'accounts.db')
 const db=new DatabaseSync(file)
 db.exec("CREATE TABLE users(handle TEXT PRIMARY KEY,digest TEXT UNIQUE,games INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,xp INTEGER DEFAULT 0,claimed TEXT DEFAULT '')")
 const proc=spawn(process.execPath,['server/index.js'],{env:{...process.env,ACCOUNT_DB:file,PORT:'0',OPEN_GAME:'0',SCORE_FILE:''}})
 const clients=[]
 t.after(async()=>{clients.forEach(c=>c.close());db.close();if(proc.exitCode===null){const ended=once(proc,'exit');proc.kill();await ended}rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+(await once(proc.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 const health=await fetch(base+'/health')
 assert.match(health.headers.get('content-security-policy'),/frame-ancestors 'none'/)
 assert.equal(health.headers.get('x-frame-options'),'DENY')
 const ask=(s,e,p={})=>s.timeout(5000).emitWithAck(e,p)
 async function connect(key,avatar){
   const s=io(base,{auth:{key,avatar},forceNew:true,reconnection:false})
   clients.push(s);await once(s,'connect');return s
 }
 async function register(handle,avatar){
   const s=await connect()
   const {key}=await ask(s,'account',{action:'register',handle});s.close()
   return connect(key,avatar)
 }
 const a=await register('falcon','🐳'),b=await register('sparrow','not-avatar'),c=await connect()
 db.prepare("UPDATE users SET streak=6,claimed=? WHERE handle='falcon'").run(new Date(Date.now()-86400000).toISOString().slice(0,10))
 for(let i=0;i<2;i++){
  const r=await ask(a,'account',{action:'claim'})
  assert.equal(r.user.streak,7);assert.equal(r.user.xp,100)
 }
 const {code}=await ask(a,'createRoom',{cup:2,listed:true})
 assert.equal((await ask(b,'publicRooms')).open.length,0)
 assert.equal((await ask(c,'watch',{code})).ok,false)
 await ask(a,'account',{action:'add',handle:'sparrow'})
 assert.equal((await ask(a,'inviteFriend','sparrow')).ok,false)
 const friendship=await ask(b,'account',{action:'add',handle:'falcon'})
 assert.deepEqual(friendship.user.online,['falcon'])
 const delivered=once(b,'friendInvite')
 assert.ok((await ask(a,'inviteFriend','sparrow')).ok)
 assert.equal((await delivered)[0].code,code)
 assert.equal((await ask(a,'inviteFriend','sparrow')).ok,false)
 const update=once(b,'roomUpdate')
 assert.ok((await ask(b,'joinRoom',{code})).ok)
 const [room]=await update
 assert.equal(room.cup.target,2)
 assert.deepEqual(room.players.map(p=>p.avatar),['🐳',null])
 assert.ok((await ask(a,'startGame')).ok)
 assert.equal((await ask(c,'joinRoom',{code})).ok,false)
 assert.ok((await ask(a,'react','🎯')).ok)
 const offline=once(a,'friendChange')
 b.close();await offline
 assert.deepEqual((await ask(a,'account',{action:'me'})).user.online,[])
})

test('Two players complete a private cup, vote and start a fresh series',{timeout:45000},async t=>{
 const {canPlay}=await import('../src/game/engine.js')
 const proc=spawn(process.execPath,['server/index.js'],{env:{...process.env,ACCOUNT_DB:':memory:',PORT:'0',OPEN_GAME:'0',SCORE_FILE:''}})
 const clients=[]
 t.after(()=>{clients.forEach(c=>c.close());proc.kill()})
 const base='http://127.0.0.1:'+(await once(proc.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 for(let i=0;i<2;i++){
   const s=io(base,{forceNew:true,reconnection:false})
   clients.push(s);await once(s,'connect')
 }
 const [a,b]=clients
 const ask=async(s,e,p={})=>{
   const r=await s.timeout(5000).emitWithAck(e,p)
   assert.ok(r.ok,r.error);return r
 }
 const {code}=await ask(a,'createRoom',{name:'Ada',cup:2,size:5,seconds:0})
 await ask(b,'joinRoom',{name:'Bo',code})
 let lobby
 a.on('roomUpdate',r=>{lobby=r})
 async function frames(action){
   const state=clients.map(s=>once(s,'gameState'))
   await action()
   return (await Promise.all(state)).map(([v])=>v)
 }
 let views=await frames(()=>ask(a,'startGame'))
 for(let round=1;round<=3;round++){
   let turns=0
   while(views[0].winner==null&&turns++<300){
     const v=views[views[0].currentPlayer]
     const card=v.myHand.find(c=>canPlay(c,v.myHand,v.top,v.currentColor,v))
     if(turns%25===0)await new Promise(r=>setTimeout(r,1050))
     views=await frames(()=>card?ask(clients[v.seat],'playCard',{cardId:card.id,color:'red',matchId:v.matchId,turnNumber:v.turnNumber}):ask(clients[v.seat],'drawCard',{matchId:v.matchId,turnNumber:v.turnNumber}))
   }
   assert.equal(lobby.cup.round,round)
   assert.equal(lobby.cup.wins.reduce((x,y)=>x+y,0),round)
   const won=lobby.cup.champion!=null
   await new Promise(r=>setTimeout(r,1050))
   await ask(a,'vote',{matchId:views[0].matchId})
   views=await frames(()=>ask(b,'vote',{matchId:views[0].matchId}))
   if(won){
    assert.equal(lobby.cup.round,0)
    assert.equal(lobby.cup.champion,null)
    assert.equal(views[0].winner,null)
    return
   }
 }
 assert.fail('Missing champion')
})

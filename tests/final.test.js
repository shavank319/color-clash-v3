import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createParties} from '../server/parties.js'
import {eventStore} from '../server/events.js'
import {bracketManager} from '../server/brackets.js'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
test('persistent parties, chat, clan queue, expiration and privacy',()=>{
 const db=new DatabaseSync(':memory:');let now=1000,matched
 const options={db,mutual:()=>true,online:()=>true,blocked:()=>false,clubOf:h=>h[0],now:()=>now,match:(a,b,mode)=>{matched={a,b,mode};return {ok:true,code:'MATCH'}}}
 let p=createParties(options)
 for(const lead of ['a1','b1']){const other=lead[0]+'2';p.action(lead,{action:'create'});p.action(lead,{action:'invite',target:other});assert.equal(p.action(other,{action:'accept',target:lead}).ok,true)}
 assert.equal(p.action('a2',{action:'chat',text:'hello'}).ok,true)
 p=createParties(options)
 assert.equal(p.action('a1',{action:'view'}).party.messages[0].text,'hello')
 assert.equal(p.action('a1',{action:'search',clan:true}).party.searching,true)
 assert.equal(p.action('b1',{action:'search',clan:true}).code,'MATCH')
 assert.deepEqual(matched.a,['a1','a2'])
 p.action('a1',{action:'search'});now+=120001
 assert.equal(p.action('a1',{action:'view'}).party.searching,false)
 p.remove('a2');assert.equal(p.action('a1',{action:'view'}).party.messages.length,0);db.close()
})
test('event schedule validation, restart persistence and atomic claims',()=>{
 const db=new DatabaseSync(':memory:');db.exec("CREATE TABLE users(handle TEXT PRIMARY KEY,coins INTEGER);CREATE TABLE members(handle TEXT,club TEXT);CREATE TABLE rewards(handle TEXT,period TEXT,PRIMARY KEY(handle,period));CREATE TABLE match_log(id TEXT,handle TEXT,mode TEXT,won INT,created INT);INSERT INTO users VALUES('a',0)")
 const now=1e12,req={title:'Final festival',start:now+100,end:now+10000,own:1,community:1,coins:70}
 let e=eventStore(db);assert.equal(e.schedule(req,now).ok,true);assert.equal(e.schedule(req,now).ok,false);assert.equal(e.schedule({...req,coins:1001},now).ok,false)
 e=eventStore(db);const at=now+200
 assert.equal(e.view('a',at).title,req.title);assert.equal(e.claim('a','event',at).ok,false)
 db.prepare('INSERT INTO match_log VALUES(?,?,?,?,?)').run('m','a','Classic',1,at)
 assert.equal(e.claim('a','event',at).ok,true);assert.equal(e.claim('a','event',at).ok,false);assert.equal(db.prepare('SELECT coins FROM users').get().coins,70)
 assert.equal(e.view('a',req.end+1).history[0].title,req.title);db.close()
})
test('persistent tournament bracket status and entrants',()=>{
 const db=new DatabaseSync(':memory:'),sockets=new Map(),env={sockets:{sockets}}
 let m=bracketManager(env,{db,available:()=>true,launch:()=>{}})
 function client(h){let handler;const s={data:{handle:h},on:(e,fn)=>handler=fn,emit:()=>{}};sockets.set(h,s);m.install(s);return data=>{let res;handler(data,r=>res=r);return res}}
 let a=client('a');const code=a({action:'create'}).event.code
 client('b')({action:'join',code});client('c')({action:'join',code});client('d')({action:'join',code});assert.equal(a({action:'start',code}).event.matches.length,3)
 m=bracketManager(env,{db,available:()=>true,launch:()=>{}});a=client('a')
 assert.equal(a({action:'status',code}).event.entrants.length,4);assert.equal(a({action:'status',code}).event.matches.length,3);db.close()
})
test('four sockets form two parties and begin an authoritative team game',{timeout:20000},async t=>{
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ADMIN_HANDLES:'alpha1',OPEN_GAME:'0'}}),clients=[]
 t.after(()=>{clients.forEach(s=>s.disconnect());child.kill()})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 const connect=async auth=>{const s=io('http://127.0.0.1:'+port,{forceNew:true,reconnection:false,auth});clients.push(s);await once(s,'connect');return s}
 const ask=(s,e,d)=>s.timeout(5000).emitWithAck(e,d)
 const players=[]
 for(const handle of ['alpha1','alpha2','bravo1','bravo2']){const guest=await connect({}),r=await ask(guest,'account',{action:'register',handle});players.push(await connect({key:r.key}));guest.disconnect()}
 for(let i=0;i<4;i+=2){const [a,b]=players.slice(i,i+2),prefix=i===0?'alpha':'bravo';await ask(a,'account',{action:'add',handle:prefix+'2'});await ask(b,'account',{action:'add',handle:prefix+'1'});await ask(a,'party',{action:'create'});await ask(a,'party',{action:'invite',target:prefix+'2'});assert.equal((await ask(b,'party',{action:'accept',target:prefix+'1'})).ok,true)}
 const schedule={action:'eventSchedule',title:'Test',start:Date.now()+60000,end:Date.now()+120000,own:1,community:1,coins:10}
 assert.equal((await ask(players[1],'community',schedule)).ok,false);assert.equal((await ask(players[0],'community',schedule)).ok,true)
 assert.equal((await ask(players[0],'party',{action:'search',mode:'Team Clash'})).party.searching,true)
 const views=players.map(s=>once(s,'gameState'))
 assert.equal((await ask(players[2],'party',{action:'search',mode:'Team Clash'})).ok,true)
 const data=await Promise.all(views);assert.equal(new Set(data.map(([v])=>v.seat)).size,4)
})
import {modes} from '../src/game/modes.js'
import {practiceScenario,practiceMove} from '../src/game/practice.js'
test('all nineteen guided exercises make a real legal engine move',()=>{
 for(const mode of modes){
  const lesson=practiceScenario(mode),result=practiceMove(lesson,lesson.target)
  assert.equal(result.ok,true,mode);assert.notEqual(result.state,lesson.state,mode)
  const s=result.state
  if(mode==='Dimension Flip')assert.equal(s.dark,true)
  if(mode==='Chaos')assert.equal(s.debt,7)
  if(['Blitz Rush','Twin Trouble','Energy Battle','Pulse Arena'].includes(mode))assert.equal(s.currentPlayer,0,mode)
  if(['Team Battle','King of Colors'].includes(mode))assert.equal(s.winner,0,mode)
  if(mode==='Team Clash')assert.equal(s.currentPlayer,2)
  if(mode==='Reverse Reality')assert.equal(s.direction,-1)
  if(mode==='Card Fusion')assert.equal(s.hands[1].length,8)
  if(['Survival','Battle Royale'].includes(mode))assert.equal(s.waves,1,mode)
  const cards=[...lesson.state.hands.flat(),...lesson.state.drawPile,...lesson.state.discardPile]
  assert.equal(new Set(cards.map(c=>c.id)).size,cards.length,mode)
 }
})
import {modeMusicWave} from '../src/game/modeMusic.js'
import {createHash} from 'node:crypto'
test('original mode-specific music creates 19 distinct valid nonempty WAV loops',()=>{
 const hashes=new Set()
 for(const mode of modes){const data=Buffer.from(modeMusicWave(mode));assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.readUInt32LE(40),data.length-44);assert.ok(data.subarray(44).some(x=>x!==0));hashes.add(createHash('sha256').update(data).digest('hex'))}
 assert.equal(hashes.size,19);assert.equal(modeMusicWave('Menu'),null)
})

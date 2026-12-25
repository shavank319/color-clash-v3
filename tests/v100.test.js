import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,playCard,drawForCurrentPlayer,canPlay,expireTurn} from '../src/game/engine.js'
import {normalizeRules} from '../src/game/rules.js'
import {takeAiTurn} from '../src/game/ai.js'
import {capture,replayStore} from '../server/replays.js'
import {syncStore,sanitizePreferences} from '../server/sync.js'
import {bracketManager} from '../server/brackets.js'
import {googleAuth} from '../server/google.js'
import {DatabaseSync} from 'node:sqlite'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
test('Custom stacking, draw rules, and new Pulse/Shield mode',()=>{
 // Test the ordinary draw rule, not a random opening Draw Two's pending debt.
 const g={...createGame(2,7,'Classic',{stack:true,drawCount:3}),debt:0}
 assert.equal(g.rules.stack,true)
 const d=drawForCurrentPlayer(g);assert.equal(d.hands[g.currentPlayer].length-g.hands[g.currentPlayer].length,3)
 assert.equal(normalizeRules({stack:true},'Dimension Flip').stack,false)
 let p=createGame(2,7,'Pulse Arena')
 assert.ok(p.rules.stack)
 const shield={color:'red',value:'◇',type:'shield',id:101}
 p={...p,debt:4,hands:[[shield,{color:'red',value:'1',type:'number',id:102}],p.hands[1]],currentPlayer:0}
 assert.ok(canPlay(shield,p.hands[0],p.discardPile.at(-1),p.currentColor,p))
 const next=playCard(p,101);assert.equal(next.debt,0);assert.equal(next.currentPlayer,1)
 assert.equal(expireTurn(p).debt,0)
})
test('Adaptive AI makes legal turns across new mode',()=>{
 let g=createGame(4,7,'Pulse Arena')
 for(let i=0;i<100&&g.winner===null;i++){const next=takeAiTurn(g,'adaptive');assert.notEqual(next,g);g=next}
})
test('Replay snapshots omit private state, authorization and retention',()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE match_log(id TEXT,handle TEXT); INSERT INTO match_log VALUES(\'m1\',\'alice\')')
 const store=replayStore(db),room={game:createGame(2,7,'Dimension Flip'),players:[{handle:'alice',name:'Alice'},{name:'Bob'}],matchId:'m1',mode:'Dimension Flip'}
 capture(room);store.record(room)
 assert.equal(store.read('bob','m1'),null)
 const replay=store.read('alice','m1');assert.equal(replay.frames[0].counts.length,2)
 assert.equal(replay.frames[0].hands,undefined);assert.equal(replay.frames[0].top.back,undefined)
 db.prepare('UPDATE replays SET created=0').run();assert.equal(store.read('alice','m1'),null);db.close()
})
test('Preference whitelist clamps ranges and isolates identities',()=>{
 const db=new DatabaseSync(':memory:'),store=syncStore(db)
 store.save('a',{quality:'low',language:'hi',sfxVolume:10,key:'secret',theme:'<script>'})
 assert.deepEqual(store.load('a').prefs,{quality:'low',language:'hi',sfxVolume:1})
 assert.equal(store.load('b'),null);assert.deepEqual(sanitizePreferences(null),{});db.close()
})
test('Scheduled single-elimination bracket progresses only from valid result',()=>{
 const players=Array.from({length:4},(_,i)=>({data:{handle:'p'+i},on(e,fn){this.ask=fn},emit(){}}))
 const sessions=new Map(players.map((p,i)=>[i,p])),launched=[]
 const manager=bracketManager({sockets:{sockets:sessions}},{available:()=>true,launch:(players,mode,meta)=>launched.push({players,meta})})
 players.forEach(p=>manager.install(p))
 const ask=(i,action,extra={})=>{let out;players[i].ask({action,...extra},r=>out=r);return out}
 const code=ask(0,'create').event.code
 for(let i=1;i<4;i++)assert.ok(ask(i,'join',{code}).ok)
 assert.equal(ask(1,'start',{code}).ok,false)
 assert.ok(ask(0,'start',{code}).ok);assert.ok(ask(0,'play',{code}).ok)
 manager.finish(launched[0].meta,'p3');assert.equal(ask(0,'status',{code}).event.matches[0].winner,null)
 manager.finish(launched[0].meta,'p0')
 assert.ok(ask(2,'play',{code}).ok);manager.finish(launched[1].meta,'p3')
 assert.deepEqual(ask(3,'status',{code}).event.matches[2].players,['p0','p3'])
 assert.ok(ask(3,'play',{code}).ok);manager.finish(launched[2].meta,'p3')
 assert.equal(ask(0,'status',{code}).event.champion,'p3')
})
test('Mock Google account linking preserves an existing handle and checks origin',async()=>{
 const db=new DatabaseSync(':memory:');db.exec("CREATE TABLE users(handle TEXT PRIMARY KEY,digest TEXT); INSERT INTO users VALUES('alice','old')")
 const env={GOOGLE_CLIENT_ID:'client',GOOGLE_CLIENT_SECRET:'secret',PUBLIC_ORIGIN:'https://example.com'}
 const auth=googleAuth(db,env,async url=>({ok:true,json:async()=>url.includes('token')?{access_token:'test'}:{sub:'google-alice'}}),key=>key==='valid'?'alice':null)
 const res={writeHead(code,headers){this.code=code;this.headers=headers},setHeader(k,v){this.cookie=v},end(body){this.body=body}}
 const req={url:'/auth/google/link',method:'POST',headers:{origin:'https://example.com'},async *[Symbol.asyncIterator](){yield '{"key":"valid"}'}}
 await auth({...req,headers:{origin:'https://evil.test'}},res);assert.equal(res.code,403)
 await auth(req,res);assert.equal(res.code,200)
 const state=new URL(JSON.parse(res.body).url).searchParams.get('state'),cookie=res.cookie.split(';')[0]
 await auth({url:'/auth/google/callback?state='+state+'&code=example',method:'GET',headers:{cookie}},res)
 assert.equal(res.code,303);assert.equal(db.prepare('SELECT handle FROM google_accounts').get().handle,'alice');db.close()
})
test('Four authenticated clients can queue ranked teams, use private friend messages, sync and opt-in bot continuation',{timeout:20000},async t=>{
 const proc=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',OPEN_GAME:'0'}})
 const clients=[];t.after(async()=>{clients.forEach(c=>c.close());if(proc.exitCode===null){const end=once(proc,'exit');proc.kill();await end}})
 const base='http://127.0.0.1:'+(await once(proc.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 const ask=(s,e,p={})=>s.timeout(5000).emitWithAck(e,p)
 async function connect(key){const s=io(base,{auth:{key},forceNew:true,reconnection:false});clients.push(s);await once(s,'connect');return s}
 async function register(handle){const a=await connect();const {key}=await ask(a,'account',{action:'register',handle});a.close();return connect(key)}
 const [a,b,c,d]=await Promise.all(['alice','bobby','carol','david'].map(register))
 const community=(s,action,extra={})=>ask(s,'community',{action,...extra})
 assert.equal((await community(a,'dm',{target:'bobby',text:'hi'})).ok,false)
 await ask(a,'account',{action:'add',handle:'bobby'});await ask(b,'account',{action:'add',handle:'alice'})
 assert.ok((await community(a,'dm',{target:'bobby',text:'hi privately'})).ok)
 assert.equal((await community(b,'me')).direct[0].body,'hi privately')
 assert.equal((await community(c,'me')).direct.length,0)
 await community(a,'syncSave',{prefs:{quality:'low',secret:'wrong'}})
 assert.deepEqual((await community(a,'syncLoad')).data.prefs,{quality:'low'})
 assert.equal((await community(b,'syncLoad')).data,null)
 const states=[a,b,c,d].map(s=>once(s,'gameState'))
 for(const s of [a,b,c,d])assert.ok((await ask(s,'findMatch',{ranked:true,mode:'Team Battle'})).ok)
 for(const [state] of await Promise.all(states)){assert.equal(state.mode,'Team Battle');assert.equal(state.handCounts.length,4);assert.equal(state.myHand.length,state.handCounts[state.seat]);assert.equal(state.handCounts.reduce((a,b)=>a+b,0),28+(state.top.type==='draw2'?2:state.top.type==='wild4'?4:0))}
 for(const s of [a,b,c,d])await ask(s,'leaveRoom')
 const {code}=await ask(a,'createRoom',{rules:{continueWithBots:true}});await ask(b,'joinRoom',{code});await ask(a,'startGame')
 const state=new Promise(resolve=>a.on('roomUpdate',v=>{if(v.players.some(p=>p.bot))resolve(v)}))
 await ask(b,'leaveRoom')
 const result=await state
 // Verify the original game remains active, by rejecting a host's attempt to start again.
 assert.equal((await ask(a,'startGame')).ok,false)
 assert.equal(result.players.length,2)
})

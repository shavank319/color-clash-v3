import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import {DatabaseSync} from 'node:sqlite'
import {googleAuth} from '../server/google.js'
import {validatePacket,normalizeAuth,windowLimiter,turnMatches,eventMatches} from '../server/request-security.js'
const delay=ms=>new Promise(r=>setTimeout(r,ms))
test('Request envelope, identity and bounded limit are strict and recover after expiry',()=>{
 const ack=()=>{}
 assert.equal(validatePacket('drawCard',[{},ack]).ok,true)
 for(const args of [[ack],[[],ack],[null,ack],[{}, {},ack],[{}]])assert.equal(validatePacket('drawCard',args).ok,false)
 assert.equal(validatePacket('voiceSignal',[{}]).ok,true)
 assert.equal(validatePacket('unknown',[{},ack]).ok,false)
 assert.equal(validatePacket('resumeSeat',[{},ack]).ok,false)
 assert.deepEqual(normalizeAuth({identity:{fake:1},key:123,recover:1}),{identity:null,key:null,avatar:null,recover:false})
 assert.equal(normalizeAuth({identity:'a'.repeat(32),key:'b'.repeat(48),recover:true}).recover,true)
 assert.equal(turnMatches({turnNumber:2},'match',{matchId:'match',turnNumber:2}),true)
 assert.equal(turnMatches({turnNumber:2},'match',{matchId:'match',turnNumber:'2'}),false)
 assert.equal(eventMatches({lastEvent:{id:1}},'match',{matchId:'match'}),false)
 let now=0;const allow=windowLimiter({maxKeys:2,now:()=>now})
 assert.equal(allow('a',2,100),true);assert.equal(allow('a',2,100),true);assert.equal(allow('a',2,100),false)
 assert.equal(allow('b',2,100),true);assert.equal(allow('c',2,100),false)
 now=101;assert.equal(allow('c',2,100),true);assert.equal(allow('a',2,100),true)
})
async function setup(t){
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0'},stdio:['ignore','pipe','pipe']})
 const clients=[]
 t.after(async()=>{clients.forEach(s=>s.close());if(child.exitCode===null){const closed=once(child,'exit');child.kill();await closed}})
 const port=(await once(child.stdout,'data'))[0].toString().match(/port (\d+)/)[1];child.stdout.resume();child.stderr.resume()
 const base='http://127.0.0.1:'+port
 async function connect(auth={}){const s=io(base,{auth,forceNew:true,reconnection:false,transports:['websocket']});clients.push(s);await once(s,'connect');return s}
 const ask=(s,e,p={})=>s.timeout(5000).emitWithAck(e,p)
 return {base,connect,ask}
}
test('Server rejects malformed, unauthorized, stale and unacknowledged actions without modifying a match',{timeout:12000},async t=>{
 const {base,connect,ask}=await setup(t)
 const [a,b,w]=await Promise.all([connect({identity:'a'.repeat(32)}),connect({identity:'b'.repeat(32)}),connect({identity:{not:'valid'}})])
 assert.equal((await ask(w,'findMatch',{ranked:true})).ok,false)
 assert.equal((await ask(w,'createRoom',null)).ok,false)
 assert.equal((await ask(w,'noSuchEvent',{})).ok,false)
 const extra=await w.timeout(5000).emitWithAck('createRoom',{},{});assert.equal(extra.ok,false)
 assert.equal((await fetch(base+'/health',{method:'POST'})).status,405)
 const {code}=await ask(a,'createRoom',{name:'A\u202e'});assert.ok(code)
 assert.ok((await ask(b,'joinRoom',{code,name:'B'})).ok)
 assert.ok((await ask(w,'watch',{code})).ok)
 assert.equal((await ask(b,'startGame')).ok,false)
 const starts=[a,b,w].map(s=>once(s,'gameState'));assert.ok((await ask(a,'startGame')).ok)
 const [[va],[vb],[vw]]=await Promise.all(starts)
 assert.equal(va.names[0],'A');assert.equal(vw.seat,-1);assert.deepEqual(vw.myHand,[])
 assert.ok(!('hands' in va)&&!('drawPile' in va))
 const actor=va.currentPlayer===va.seat?a:b,other=actor===a?b:a,v=actor===a?va:vb,peer=actor===a?vb:va
 const valid={matchId:v.matchId,turnNumber:v.turnNumber}
 let stateCount=0;a.on('gameState',()=>stateCount++)
 assert.equal((await ask(actor,'drawCard',{})).ok,false)
 assert.equal((await ask(actor,'drawCard',{...valid,turnNumber:String(v.turnNumber)})).ok,false)
 assert.equal((await ask(actor,'drawCard',{...valid,matchId:'stale'})).ok,false)
 assert.equal((await ask(other,'drawCard',valid)).ok,false)
 assert.equal((await ask(w,'drawCard',valid)).ok,false)
 assert.equal((await ask(actor,'playCard',{...valid,cardId:peer.myHand[0].id,color:'red'})).ok,false)
 assert.equal((await ask(actor,'callUno',{matchId:v.matchId})).ok,false)
 actor.emit('drawCard',valid) // no required acknowledgment: no mutating handler executed
 await delay(40);assert.equal(stateCount,0)
 const next=once(a,'gameState');assert.ok((await ask(actor,'drawCard',{...valid,winner:v.seat,handCounts:[0,0]})).ok)
 const [fresh]=await next;assert.equal(fresh.turnNumber,v.turnNumber+1);assert.equal(fresh.winner,null)
 assert.equal((await ask(actor,'drawCard',valid)).ok,false)
 const nextActor=fresh.currentPlayer===va.seat?a:b
 assert.equal((await ask(nextActor,'drawCard',valid)).ok,false)
 assert.equal((await ask(w,'hostControl',{id:b.id,action:'kick'})).ok,false)
 assert.ok((await ask(w,'pingGame')).ok)
})
test('Recovery and room probing limits survive malformed attempts without blocking another normal client',{timeout:12000},async t=>{
 const {connect,ask}=await setup(t)
 const g=await connect(),other=await connect()
 for(let i=0;i<5;i++)assert.equal((await ask(g,'account',{action:'recover',handle:'nobody',code:'0'.repeat(64)})).ok,false)
 const blocked=await ask(g,'account',{action:'recover',handle:'nobody',code:'0'.repeat(64)})
 assert.match(blocked.error,/Too many attempts/)
 for(let i=0;i<15;i++)assert.equal((await ask(g,'joinRoom',{code:'????'})).ok,false)
 assert.match((await ask(g,'joinRoom',{code:'????'})).error,/Too many attempts/)
 const {code}=await ask(other,'createRoom',{name:'Host'})
 const friend=await connect();assert.ok((await ask(friend,'joinRoom',{code,name:'Friend'})).ok)
 assert.ok((await ask(g,'pingGame')).ok)
})
test('Mock OAuth: rotating credentials invalidates in-flight account linking and unredeemed session tickets',{timeout:8000},async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close())
 db.exec("CREATE TABLE users(handle TEXT PRIMARY KEY,digest TEXT); INSERT INTO users VALUES('alice','old')")
 const env={GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',PUBLIC_ORIGIN:'https://example.com'}
 const fake=async url=>({ok:true,json:async()=>url.includes('token')?{access_token:'mock'}:{sub:'mock-alice'}})
 const auth=googleAuth(db,env,fake,key=>key==='valid'?'alice':null)
 const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},writeHead(code,h){this.code=code;Object.assign(this.headers,h)},end(body){this.body=body}})
 async function link(){const res=response();await auth({url:'/auth/google/link',method:'POST',headers:{origin:env.PUBLIC_ORIGIN},async *[Symbol.asyncIterator](){yield '{"key":"valid"}'}},res);assert.equal(res.code,200);return {state:new URL(JSON.parse(res.body).url).searchParams.get('state'),cookie:res.headers['Set-Cookie'].split(';')[0]}}
 async function callback({state,cookie}){const res=response();await auth({url:'/auth/google/callback?code=mock&state='+state,method:'GET',headers:{cookie}},res);return res}
 const stale=await link()
 db.prepare("UPDATE users SET digest='new' WHERE handle='alice'").run()
 assert.equal((await callback(stale)).code,502)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM google_accounts').get().n,0)
 const fresh=await callback(await link());assert.equal(fresh.code,303)
 const session=fresh.headers['Set-Cookie'].find(x=>x.startsWith('cc_session=')).split(';')[0]
 db.prepare("UPDATE users SET digest='newer' WHERE handle='alice'").run()
 const redeem=response()
 await auth({url:'/auth/session',method:'POST',headers:{origin:env.PUBLIC_ORIGIN,cookie:session}},redeem)
 assert.equal(redeem.code,403);assert.equal(db.prepare('SELECT COUNT(*) n FROM login_keys').get().n,0)
 const good=await callback(await link());const cookie=good.headers['Set-Cookie'].find(x=>x.startsWith('cc_session=')).split(';')[0]
 const result=response();await auth({url:'/auth/session',method:'POST',headers:{origin:env.PUBLIC_ORIGIN,cookie}},result)
 assert.equal(result.code,200);assert.match(JSON.parse(result.body).key,/^[a-f0-9]{48}$/)
 const repeat=response();await auth({url:'/auth/session',method:'POST',headers:{origin:env.PUBLIC_ORIGIN,cookie}},repeat);assert.equal(repeat.code,403)
})

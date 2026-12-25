import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import {DatabaseSync} from 'node:sqlite'
import {communityStore} from '../server/community.js'
import {googleAuth} from '../server/google.js'
test('Reward accounting is idempotent and weekly rewards are atomic',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec("CREATE TABLE users(handle TEXT PRIMARY KEY,coins INTEGER DEFAULT 0,games INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,xp INTEGER DEFAULT 0); INSERT INTO users(handle) VALUES('alice')")
 const c=communityStore(db)
 for(let i=0;i<5;i++){const r={players:[{handle:'alice'},{}],game:{winner:0},mode:'Classic',matchId:String(i)};c.record(r);c.record(r)}
 assert.equal(db.prepare('SELECT coins FROM users').get().coins,275)
 assert.equal(db.prepare('SELECT games FROM users').get().games,5)
 db.close()
})
test('OAuth defaults off, and configured endpoint rejects invalid state',async()=>{
 const db=new DatabaseSync(':memory:')
 const res={writeHead(code,headers){this.code=code;this.headers=headers},end(body){this.body=body}}
 await googleAuth(db,{})({url:'/auth/config',headers:{}},res)
 assert.deepEqual(JSON.parse(res.body),{google:false})
 const auth=googleAuth(db,{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',PUBLIC_ORIGIN:'https://example.com'})
 await auth({url:'/auth/google/start',method:'GET',headers:{}},res)
 assert.equal(res.code,303);assert.equal(new URL(res.headers.Location).searchParams.get('code_challenge_method'),'S256')
 await auth({url:'/auth/google/callback?state=wrong&code=bad',method:'GET',headers:{}},res)
 assert.equal(res.code,400)
 db.close()
})
test('Community, recovery, room discovery and join across isolated connections',{timeout:25000},async t=>{
 const proc=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',ACCOUNT_DB:':memory:',SCORE_FILE:'',OPEN_GAME:'0',ADMIN_HANDLES:'alice'}})
 const clients=[]
 t.after(async()=>{clients.forEach(c=>c.close());if(proc.exitCode===null){const end=once(proc,'exit');proc.kill();await end}})
 const url='http://127.0.0.1:'+(await once(proc.stdout,'data'))[0].toString().match(/port (\d+)/)[1]
 async function connect(key){const s=io(url,{auth:{key},forceNew:true,reconnection:false});clients.push(s);await once(s,'connect');return s}
 const ask=(s,e,p={})=>s.timeout(5000).emitWithAck(e,p)
 async function register(handle){const anon=await connect();const {key}=await ask(anon,'account',{action:'register',handle});anon.close();return {s:await connect(key),key}}
 const {s:a,key}=await register('alice'),{s:b}=await register('bobby')
 const c=(s,action,p={})=>ask(s,'community',{action,...p})
 assert.ok((await c(a,'createClub',{target:'nova'})).ok)
 assert.ok((await c(b,'joinClub',{target:'nova'})).ok)
 const msg=once(b,'communityMessage');assert.ok((await c(a,'chat',{text:'hello',channel:'club'})).ok);assert.equal((await msg)[0].text,'hello')
 assert.equal((await c(b,'admin')).ok,false)
 assert.ok((await c(b,'report',{target:'alice',reason:'test report'})).ok)
 assert.equal((await c(a,'admin')).reports.length,1)
 assert.ok((await c(b,'block',{target:'alice'})).ok)
 assert.equal((await c(b,'me')).messages.length,0)
 assert.ok((await c(b,'unblock',{target:'alice'})).ok)
 assert.equal((await c(a,'buy',{item:'Aurora'})).ok,false)
 const {code}=await ask(a,'createRoom',{listed:true,mode:'Classic'})
 assert.equal((await ask(b,'publicRooms')).open[0].code,code)
 assert.ok((await ask(b,'joinRoom',{code})).ok)
 assert.ok((await ask(a,'startGame')).ok)
 const viewer=await connect(),state=once(viewer,'gameState')
 assert.equal((await ask(viewer,'publicRooms')).watching[0].code,code)
 assert.ok((await ask(viewer,'watch',{code})).ok)
 assert.equal((await state)[0].myHand.length,0)
 const {code:recovery}=await ask(a,'account',{action:'backup'})
 const anon=await connect();const rotated=await ask(anon,'account',{action:'recover',handle:'alice',code:recovery})
 assert.ok(rotated.ok)
 assert.equal((await ask(await connect(key),'account',{action:'me'})).ok,false)
 assert.equal((await ask(await connect(rotated.key),'account',{action:'me'})).user.handle,'alice')
})

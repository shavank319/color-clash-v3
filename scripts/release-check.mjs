// Local production rehearsal. Never accepts a remote URL or touches existing player data.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
import {io} from 'socket.io-client'
import {VERSION} from '../server/version.js'
const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'0',LOCAL_ONLY:'1',ACCOUNT_DB:':memory:',SCORE_FILE:'',ROOM_RECOVERY_KEY:'',OPEN_GAME:'0',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''}})
const sockets=[],timing=performance.now()
try{
 const port=await new Promise((ok,fail)=>{
  let stdout='',stderr='';const limit=setTimeout(()=>fail(Error('Server did not start: '+stderr)),10000)
  child.stdout.on('data',d=>{stdout+=d;const m=stdout.match(/Server listening on port (\d+)/);if(m){clearTimeout(limit);ok(m[1])}})
  child.stderr.on('data',d=>stderr+=d);child.once('error',fail);child.once('exit',c=>{clearTimeout(limit);fail(Error('Server exited '+c))})
 })
 const startup=Math.round(performance.now()-timing),base='http://127.0.0.1:'+port
 const ready=await fetch(base+'/ready');assert.equal(ready.status,200);assert.deepEqual(await ready.json(),{status:'ready',version:VERSION})
 assert.equal(await (await fetch(base+'/health')).text(),'OK')
 const response=await fetch(base+'/online?code=TEST');assert.equal(response.status,200);assert.equal(response.headers.get('x-color-clash-version'),VERSION)
 assert.match(await response.text(),/Color Clash/i)
 for(const route of ['/manifest.webmanifest','/sw.js','/clash-192.png','/clash-512.png','/help.html','/privacy.html']){
  const r=await fetch(base+route);assert.equal(r.status,200,route);assert.ok((await r.arrayBuffer()).byteLength>0)
 }
 for(const route of ['/package.json','/.env','/clash.sqlite','/server/index.js','/scripts/backup.mjs']){
  const r=await fetch(base+route);assert.equal(r.status,404,route)
 }
 const files=readdirSync('dist/assets').filter(f=>/\.(js|css)$/.test(f));let assetBytes=0,compressedBytes=0
 for(const file of files){
  const r=await fetch(base+'/assets/'+file,{headers:{'accept-encoding':'br'}})
  assert.equal(r.status,200,file);assert.equal(r.headers.get('content-encoding'),'br')
  const bytes=Buffer.from(await r.arrayBuffer());assert.deepEqual(bytes,readFileSync('dist/assets/'+file))
  assert.match(r.headers.get('cache-control'),/immutable/);const tag=r.headers.get('etag')
  assert.equal((await fetch(base+'/assets/'+file,{headers:{'accept-encoding':'br','if-none-match':tag}})).status,304)
  assetBytes+=bytes.length;compressedBytes+=statSync('dist/assets/'+file+'.br').size
 }
 async function connect(){const s=io(base,{forceNew:true,reconnection:false,transports:['websocket']});sockets.push(s);await once(s,'connect');return s}
 const [a,b]=await Promise.all([connect(),connect()])
 const ask=(s,e,d={})=>s.timeout(5000).emitWithAck(e,d)
 const {ok,code}=await ask(a,'createRoom',{name:'ReleaseHost',mode:'Dimension Flip'});assert.ok(ok)
 assert.ok((await ask(b,'joinRoom',{name:'ReleaseGuest',code})).ok)
 const va=once(a,'gameState'),vb=once(b,'gameState');assert.ok((await ask(a,'startGame')).ok)
 const [[x],[y]]=await Promise.all([va,vb]);assert.equal(x.matchId,y.matchId);assert.equal(x.duration,15000);assert.equal(y.duration,15000)
 const active=x.currentPlayer===0?a:b,v=x.currentPlayer===0?x:y
 const move=once(active,'gameState');assert.ok((await ask(active,'drawCard',{matchId:v.matchId,turnNumber:v.turnNumber})).ok)
 assert.equal((await move)[0].turnNumber,v.turnNumber+1)
 console.log(JSON.stringify({version:VERSION,serverStartupMs:startup,assets:files.length,uncompressedAssetBytes:assetBytes,brotliAssetBytes:compressedBytes,ready:true,health:true,staticRoutes:true,privateFilesDenied:true,compressedAssetsAndEtags:true,independentClients:2,roomJoinAndDraw:true,timerMs:15000},null,2))
}finally{sockets.forEach(s=>s.close());if(child.exitCode===null){const done=once(child,'exit');child.kill();await done}}

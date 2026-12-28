import test from "node:test"
import assert from "node:assert/strict"
import {spawn} from "node:child_process"
import {once} from "node:events"
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join,resolve} from "node:path"
import {request} from "node:http"
import {brotliCompressSync,gzipSync,brotliDecompressSync,gunzipSync} from "node:zlib"
import {io} from "socket.io-client"
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function start(t,cwd=process.cwd()){
 const proc=spawn(process.execPath,[resolve("server/index.js")],{cwd,env:{...process.env,PORT:"0",ACCOUNT_DB:":memory:",SCORE_FILE:"",ROOM_RECOVERY_KEY:"",OPEN_GAME:"0"},stdio:["ignore","pipe","pipe"]})
 t.after(async()=>{if(proc.exitCode===null){const done=once(proc,"exit");proc.kill();await done}})
 const [data]=await once(proc.stdout,"data")
 proc.stdout.resume();proc.stderr.resume()
 const port=data.toString().match(/port (\d+)/)[1]
 return "http://127.0.0.1:"+port
}
function get(base,path,headers={},method="GET"){
 return new Promise((resolve,reject)=>{
  const req=request(base+path,{headers,method},res=>{
   const parts=[];res.on("data",p=>parts.push(p));res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(parts)}))
  });req.on("error",reject);req.end()
 })
}
test("Brotli, gzip, identity, ETags, HEAD and release-safe mutable HTML", {timeout:15000}, async t=>{
 const cwd=mkdtempSync(join(tmpdir(),"cc-http-"))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 mkdirSync(join(cwd,"dist","assets"),{recursive:true})
 const path="/assets/test-ABCDEFGH.js",raw=Buffer.from("export const hello = 'Color Clash';\n".repeat(100))
 const file=join(cwd,"dist",path)
 writeFileSync(file,raw);writeFileSync(file+".gz",gzipSync(raw));writeFileSync(file+".br",brotliCompressSync(raw))
 writeFileSync(join(cwd,"dist/index.html"),"first release")
 const base=await start(t,cwd)
 const first=await get(base,path,{"accept-encoding":"gzip, br"})
 assert.equal(first.status,200);assert.equal(first.headers["content-encoding"],"br")
 assert.deepEqual(brotliDecompressSync(first.body),raw);assert.match(first.headers["cache-control"],/immutable/)
 assert.equal(first.headers.vary,"Accept-Encoding");assert.ok(first.headers.etag)
 const gzip=await get(base,path,{"accept-encoding":"br;q=0,gzip;q=1"})
 assert.equal(gzip.headers["content-encoding"],"gzip");assert.deepEqual(gunzipSync(gzip.body),raw)
 assert.notEqual(gzip.headers.etag,first.headers.etag)
 const plain=await get(base,path,{"accept-encoding":"br;q=0, gzip;q=0"})
 assert.equal(plain.headers["content-encoding"],undefined);assert.deepEqual(plain.body,raw)
 const same=await get(base,path,{"accept-encoding":"br","if-none-match":'W/'+first.headers.etag})
 assert.equal(same.status,304);assert.equal(same.body.length,0)
 const head=await get(base,path,{"accept-encoding":"br"},"HEAD")
 assert.equal(head.status,200);assert.equal(Number(head.headers["content-length"]),first.body.length);assert.equal(head.body.length,0)
 const html=await get(base,"/online");assert.equal(html.body.toString(),"first release")
 writeFileSync(join(cwd,"dist/index.html"),"second release")
 const newer=await get(base,"/online",{"if-none-match":html.headers.etag})
 assert.equal(newer.status,200);assert.equal(newer.body.toString(),"second release")
 assert.notEqual(newer.headers.etag,html.headers.etag)
 const notFound=await get(base,"/missing.js",{"accept-encoding":"br,gzip"});assert.equal(notFound.status,404)
})
test("conditional room sync suppresses redundant private snapshot, stale/legacy requests receive complete state", {timeout:15000},async t=>{
 const base=await start(t)
 const clients=[]
 t.after(()=>clients.forEach(c=>c.close()))
 async function connect(){const s=io(base,{forceNew:true,reconnection:false,transports:["websocket"]});clients.push(s);await once(s,"connect");return s}
 const [a,b,w]=await Promise.all([connect(),connect(),connect()])
 const ask=(s,e,p={})=>s.timeout(4000).emitWithAck(e,p)
 const {code}=await ask(a,"createRoom",{name:"Host",seconds:0,mode:"Dimension Flip"})
 assert.ok((await ask(b,"joinRoom",{name:"Guest",code})).ok)
 assert.ok((await ask(w,"watch",{code})).ok)
 const first=once(a,"gameState"),other=once(b,"gameState"),spect=once(w,"gameState")
 assert.ok((await ask(a,"startGame")).ok)
 const [v]=await first,[vb]=await other,[vw]=await spect
 assert.equal(v.myHand.length,7);assert.equal(vw.myHand.length,0);assert.equal(vw.seat,-1)
 function hint(v){return {matchId:v.matchId,stateVersion:v.stateVersion,seat:v.seat,turnDeadline:v.turnDeadline,recovering:v.recovering}}
 let count=0;a.on("gameState",()=>count++)
 const r=await ask(a,"syncRoom",hint(v));assert.equal(r.unchanged,true);await wait(30);assert.equal(count,0)
 const player=v.currentPlayer===v.seat?a:b, active=player===a?v:vb
 const next=once(a,"gameState")
 assert.ok((await ask(player,"drawCard",{matchId:active.matchId,turnNumber:active.turnNumber})).ok)
 const [newer]=await next;assert.ok(newer.stateVersion>v.stateVersion)
 const stale=once(a,"gameState");assert.equal((await ask(a,"syncRoom",hint(v))).unchanged,false)
 assert.equal((await stale)[0].stateVersion,newer.stateVersion)
 const legacy=once(b,"gameState");assert.equal((await ask(b,"syncRoom",{})).unchanged,false)
 const [fresh]=await legacy;assert.equal(fresh.seat,vb.seat);assert.ok(fresh.myHand.length)
 const watcher=once(w,"gameState");await ask(w,"syncRoom",hint(newer));assert.equal((await watcher)[0].myHand.length,0)
})

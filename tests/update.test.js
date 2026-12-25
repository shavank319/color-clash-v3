import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import {createServer} from "node:http"
import {serve} from "../server/serve.js"
test("Online invites preserve query parameters and health identifies the build",async t=>{
  const server=createServer(serve)
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve))
  t.after(()=>server.close())
  const base="http://127.0.0.1:"+server.address().port
  const health=await fetch(base+"/health")
  assert.equal(health.headers.get("x-color-clash-version"),JSON.parse(readFileSync("package.json")).version)
  assert.equal(await health.text(),"OK")
  const invite=await fetch(base+"/online/?mode=join&code=ABCD",{redirect:"manual"})
  assert.equal(invite.headers.get("location"),"/online?mode=join&code=ABCD")
})
test("Navigation prefers current release, falls back offline, leaves sockets alone",async()=>{
  const listeners={}
  let offline=false
  vm.runInNewContext(readFileSync("offline-worker.js","utf8"),{URL,__CACHE_NAME__:"demo",__PRECACHE__:[],self:{location:{origin:"https://game.example"},addEventListener:(k,f)=>listeners[k]=f},fetch:async()=>{if(offline)throw Error();return {ok:true,text:"fresh"}},caches:{open:async()=>({match:async()=>({text:"cached"})})}})
  function request(path){
    let result
    listeners.fetch({request:{url:"https://game.example"+path,method:"GET",mode:"navigate"},respondWith:r=>result=r})
    return result
  }
  assert.equal((await request("/online?code=ABCD")).text,"fresh")
  offline=true
  assert.equal((await request("/")).text,"cached")
  assert.equal(request("/socket.io/"),undefined)
})

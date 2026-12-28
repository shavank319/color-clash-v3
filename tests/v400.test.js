import test from "node:test"
import {VERSION} from "../server/version.js"
import assert from "node:assert/strict"
import {DatabaseSync} from "node:sqlite"
import {eventWindow,eventStore} from "../server/events.js"
import {createParties} from "../server/parties.js"
import {spawn} from "node:child_process"
import {once} from "node:events"
import {io} from "socket.io-client"
test("daily and weekend event windows, persistent authoritative claims and duplicate protection",()=>{
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE users(handle TEXT PRIMARY KEY,coins INTEGER); CREATE TABLE members(handle TEXT,club TEXT); CREATE TABLE rewards(handle TEXT,period TEXT,PRIMARY KEY(handle,period));CREATE TABLE match_log(id TEXT,handle TEXT,mode TEXT,won INT,created INT);INSERT INTO users VALUES('a',0);INSERT INTO members VALUES('a','x')")
 const fri=Date.parse("2026-12-25T12:00:00Z"),sat=fri+86400000,sun=sat+86400000
 assert.equal(eventWindow(sat).id,eventWindow(sun).id);assert.notEqual(eventWindow(fri).id,eventWindow(sat).id)
 const e=eventStore(db);assert.equal(e.claim("a","event",fri).ok,false)
 const ins=db.prepare("INSERT INTO match_log VALUES(?,?,?,?,?)");for(let i=0;i<15;i++)ins.run("match"+i,"a","Classic",1,fri)
 assert.equal(e.view("a",fri).progress,15);assert.equal(e.claim("a","event",fri).ok,true);assert.equal(e.claim("a","event",fri).ok,false)
 assert.equal(e.claim("a","club",fri).ok,true);assert.equal(db.prepare("SELECT coins FROM users WHERE handle='a'").get().coins,60);db.close()
})
test("party caps, explicit invites, expiry, leader authorization and block enforcement",()=>{
 let now=1,blocked=false
 const p=createParties({mutual:()=>true,blocked:()=>blocked,online:()=>true,now:()=>now,launch:(m)=>({ok:true,code:m.join("-")})})
 assert.equal(p.action("a",{action:"create"}).ok,true)
 assert.equal(p.action("b",{action:"accept",target:"a"}).ok,false)
 p.action("a",{action:"invite",target:"b"});now+=120001
 assert.equal(p.action("b",{action:"accept",target:"a"}).ok,false)
 p.action("a",{action:"invite",target:"b"});assert.equal(p.action("b",{action:"accept",target:"a"}).party.members.length,2)
 assert.equal(p.action("b",{action:"launch"}).ok,false);blocked=true
 assert.equal(p.action("a",{action:"launch"}).ok,false);blocked=false
 assert.equal(p.action("a",{action:"launch"}).code,"a-b");assert.equal(p.action("b",{action:"view"}).party,null)
})
test("two independent signed-in friends form party, open room, start match; club roles enforced",{timeout:20000},async t=>{
 const child=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:"0",ACCOUNT_DB:":memory:",SCORE_FILE:"",ROOM_RECOVERY_KEY:"",OPEN_GAME:"0"}})
 const clients=[];t.after(()=>{clients.forEach(s=>s.disconnect());child.kill()})
 const port=(await once(child.stdout,"data"))[0].toString().match(/port (\d+)/)[1]
 const connect=async auth=>{const s=io("http://127.0.0.1:"+port,{forceNew:true,reconnection:false,auth});clients.push(s);await once(s,"connect");return s}
 const ask=(s,e,d={})=>s.timeout(5000).emitWithAck(e,d)
 const a0=await connect({}),b0=await connect({})
 const ra=await ask(a0,"account",{action:"register",handle:"partyalpha"}),rb=await ask(b0,"account",{action:"register",handle:"partybravo"})
 const a=await connect({key:ra.key}),b=await connect({key:rb.key})
 assert.equal((await ask(a,"party",{action:"create"})).ok,true)
 assert.equal((await ask(a,"party",{action:"invite",target:"partybravo"})).ok,false)
 // Existing friend action uses account socket.
 assert.equal((await ask(a,"account",{action:"add",handle:"partybravo"})).ok,true)
 assert.equal((await ask(b,"account",{action:"add",handle:"partyalpha"})).ok,true)
 assert.equal((await ask(a,"party",{action:"invite",target:"partybravo"})).ok,true)
 assert.equal((await ask(b,"party",{action:"accept",target:"partyalpha"})).ok,true)
 assert.equal((await ask(b,"party",{action:"launch",mode:"Classic"})).ok,false)
 assert.equal((await ask(a,"community",{action:"createClub",target:"v400club"})).ok,true)
 assert.equal((await ask(b,"community",{action:"joinClub",target:"v400club"})).ok,true)
 assert.equal((await ask(b,"community",{action:"clubRole",target:"partyalpha",role:"officer"})).ok,false)
 assert.equal((await ask(a,"community",{action:"clubRole",target:"partybravo",role:"officer"})).clubRoster.find(x=>x.handle==="partybravo").role,"officer")
 const room=once(b,"roomUpdate")
 assert.equal((await ask(a,"party",{action:"launch",mode:"Classic"})).ok,true)
 assert.equal((await room)[0].players.length,2)
 const view=once(b,"gameState");assert.equal((await ask(a,"startGame")).ok,true);assert.equal((await view)[0].duration,15000)
 const health=await fetch("http://127.0.0.1:"+port+"/health/details");assert.equal((await health.json()).version,VERSION)
})

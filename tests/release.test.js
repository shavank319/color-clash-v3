import test from "node:test";
import assert from "node:assert/strict";
import {createGame} from "../src/game/engine.js";
import {profile,finish} from "../src/game/profile.js";
import {io} from "socket.io-client";
import {spawn} from "node:child_process";
import {once} from "node:events";
test("custom deal sizes and limits",()=>{
 for(const size of [5,7,9]){
  const g=createGame(10,size);
  assert.ok(g.hands.every(h=>h.length>=size));
  assert.equal(g.hands.flat().length+g.drawPile.length+g.discardPile.length,108);
 }
 assert.throws(()=>createGame(10,12));
});
test("XP, streaks and duplicate score prevention",()=>{
 const store=new Map();
 globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 for(const id of [1,1,2,3])finish("Ana",id,"Classic",true);
 finish("Ana",4,"Classic",false);
 const p=profile("ana");assert.equal(p.games,4);assert.equal(p.best,3);assert.equal(p.xp,265);
});
test("ranked queue, reaction limits, seat recovery, forfeit and spectator privacy",{timeout:25000},async t=>{
 const proc=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:"0",SCORE_FILE:""}});
 const clients=[];
 t.after(()=>{clients.forEach(c=>c.disconnect());proc.kill()});
 const port=(await once(proc.stdout,"data"))[0].toString().match(/port (\d+)/)[1];
 async function join(i){
  const s=io("http://127.0.0.1:"+port,{auth:{identity:String(i).repeat(32),recover:true},forceNew:true,reconnection:false});
  clients.push(s);await once(s,"connect");return s;
 }
 const ask=(s,event,data={})=>s.timeout(3500).emitWithAck(event,data);
 const a=await join(1),b=await join(2),c=await join(3);
 const ticket=once(a,"ticket"),game=once(a,"gameState");
 assert.ok((await ask(a,"findMatch",{name:"A",ranked:true})).waiting);
 await ask(b,"findMatch",{name:"B",ranked:true});
 const [state]=await game,[secret]=await ticket;
 const away=once(b,"roomUpdate");a.disconnect();await away;
 const d=await join(1),resume=once(d,"gameState");
 assert.ok((await ask(d,"resumeSeat",secret)).ok);
 assert.deepEqual((await resume)[0].myHand,state.myHand);
 assert.equal((await ask(c,"resumeSeat",secret)).ok,false);
 assert.ok((await ask(d,"react","🔥")).ok);
 assert.equal((await ask(d,"react","🔥")).ok,false);
 await ask(d,"leaveRoom");assert.equal((await ask(b,"ladder")).mine,1020);
 await ask(b,"leaveRoom");
 const {code}=await ask(b,"createRoom",{name:"B"});
 await ask(d,"joinRoom",{name:"D",code});
 await ask(b,"startGame");const watch=once(c,"gameState");
 await ask(c,"watch",{code});const [v]=await watch;
 assert.deepEqual(v.myHand,[]);assert.equal(v.seat,-1);
 for(const event of ["drawCard","playCard","catchUno","callUno","startGame"])assert.equal((await ask(c,event)).ok,false);
});

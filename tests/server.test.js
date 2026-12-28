import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { io } from "socket.io-client";
import { canPlay } from "../src/game/engine.js";

function nextEvent(client,event,timeoutMs=5000) {
  return new Promise((resolve,reject) => {
    const timer = setTimeout(() => { client.off(event, handler); reject(new Error("Timed out: " + event)); }, timeoutMs);
    const handler = (data) => { clearTimeout(timer); resolve(data); };
    client.once(event,handler);
  });
}
function ask(client,event,data={}) {
  return new Promise((resolve,reject) => client.timeout(5000).emit(event,data,(err,reply) => err ? reject(err) : resolve(reply)));
}

test("two-client online match: create, join, host-only start, private hands, valid turns, disconnect", {timeout:190000}, async (t) => {
  const child = spawn(process.execPath,["server/index.js"], { env: {...process.env, PORT:"0",ACCOUNT_DB:":memory:",SCORE_FILE:"",ROOM_RECOVERY_KEY:"",OPEN_GAME:"0"}, stdio:["ignore","pipe","pipe"] });
  const clients=[];
  t.after(() => { for(const c of clients) c.disconnect(); child.kill(); });
  const port = await new Promise((resolve,reject) => {
    let output="";
    const timeout=setTimeout(()=>reject(new Error("Server did not start: "+output)),5000);
    child.stdout.on("data", (data) => {output+=data;const match=output.match(/Server listening on port (\d+)/);if(match){clearTimeout(timeout);resolve(Number(match[1]));}});
    child.once("error",reject);
    child.once("exit",code=>{clearTimeout(timeout);reject(new Error("Server exited: "+code));});
  });
  async function connect() {
    const c = io(`http://127.0.0.1:${port}`,{autoConnect:false,forceNew:true,reconnection:false});
    clients.push(c);
    const ready=nextEvent(c,"connect");
    c.connect();
    await ready;
    return c;
  }
  const a=await connect(), b=await connect();
  assert.equal((await ask(b,"joinRoom",{code:"????", name:"B"})).ok,false);
  const hostUpdate=nextEvent(a,"roomUpdate");
  const result=await ask(a,"createRoom",{name:"QA Host"});
  assert.equal(result.ok,true);
  assert.match(result.code,/^[A-Z2-9]{4}$/);
  assert.equal((await hostUpdate).players.length,1);
  const roomA=nextEvent(a,"roomUpdate"), roomB=nextEvent(b,"roomUpdate");
  assert.equal((await ask(b,"joinRoom",{code:result.code,name:"QA Guest"})).ok,true);
  const [ra,rb]=await Promise.all([roomA,roomB]);
  assert.equal(ra.players.length,2);
  assert.deepEqual(ra,rb);
  assert.equal((await ask(b,"startGame")).ok,false);
  let pendingA=nextEvent(a,"gameState"),pendingB=nextEvent(b,"gameState");
  assert.equal((await ask(a,"startGame")).ok,true);
  let [va,vb]=await Promise.all([pendingA,pendingB]);
  assert.notEqual(va.seat,vb.seat);
  assert.equal(va.turnDeadline,vb.turnDeadline);
  assert.equal(va.turnNumber,0);
  assert.deepEqual(va.lastEvent,{id:0,kind:"start"});
  assert.ok(va.turnDeadline-va.serverNow<=15000 && va.turnDeadline-va.serverNow>14500);
  // Let the first turn actually expire on the server with neither client acting.
  const expiredSeat=va.currentPlayer;
  const beforeCounts=va.handCounts;
  const firstDeadline=va.turnDeadline;
  [va,vb]=await Promise.all([nextEvent(a,"gameState",18000),nextEvent(b,"gameState",18000)]);
  assert.match(va.lastAction,/ran out of time/);
  assert.deepEqual(va.lastEvent,vb.lastEvent);
  assert.deepEqual(va.lastEvent,{id:1,kind:"timeout",actor:expiredSeat,target:expiredSeat,amount:1});
  assert.equal(va.handCounts[expiredSeat],beforeCounts[expiredSeat]+1);
  assert.notEqual(va.currentPlayer,expiredSeat);
  assert.equal(va.turnNumber,1);
  assert.equal(va.turnDeadline,vb.turnDeadline);
  assert.ok(va.turnDeadline>=firstDeadline+15000);
  assert.equal((await ask(va.currentPlayer===va.seat?a:b,"drawCard",{turnNumber:0})).ok,false);

  assert.deepEqual(va.handCounts,vb.handCounts);
  for (const key of ["hands","drawPile","discardPile"]) assert.ok(!(key in va));
  assert.ok(va.myHand.every(c=>!vb.myHand.some(d=>d.id===c.id)));
  const active=va.currentPlayer===va.seat?a:b;
  const inactive=active===a?b:a;
  const activeView=active===a?va:vb;
  assert.equal((await ask(inactive,"drawCard",{matchId:va.matchId,turnNumber:va.turnNumber})).ok,false);
  assert.equal((await ask(active,"playCard",{cardId:-1,matchId:va.matchId,turnNumber:va.turnNumber})).ok,false);
  const previousTurn=va.turnNumber;
  // Play a legal move if available, otherwise draw.
  const playable=activeView.myHand.find(c=>canPlay(c,activeView.myHand,activeView.top,activeView.currentColor));
  pendingA=nextEvent(a,"gameState"); pendingB=nextEvent(b,"gameState");
  const move=playable ? await ask(active,"playCard",{cardId:playable.id,color:"red",matchId:va.matchId,turnNumber:va.turnNumber}) : await ask(active,"drawCard",{matchId:va.matchId,turnNumber:va.turnNumber});
  assert.equal(move.ok,true);
  [va,vb]=await Promise.all([pendingA,pendingB]);
  assert.deepEqual(va.handCounts,vb.handCounts);
  assert.equal(va.currentPlayer,vb.currentPlayer);
  assert.equal(va.top.id,vb.top.id);
  assert.deepEqual(va.lastEvent,vb.lastEvent);
  if(va.lastEvent.card)assert.equal(va.lastEvent.card.id,va.top.id);
  assert.equal(va.turnNumber,previousTurn+1);
  assert.equal(va.turnDeadline,vb.turnDeadline);
  assert.equal((await ask(active,"catchUno",{matchId:va.matchId,eventId:va.lastEvent.id})).ok,false);
  for (let i = 0; i < 2000 && va.winner === null; i++) {
    // Pace simulated turns to stay within the same request budget as human players.
    await new Promise(resolve=>setTimeout(resolve,75));
    const actor = va.currentPlayer === va.seat ? a : b;
    const view = actor === a ? va : vb;
    const available = view.myHand.find(c => canPlay(c, view.myHand, view.top, view.currentColor));
    if (available && view.myHand.length === 2) {
      pendingA=nextEvent(a,"gameState"); pendingB=nextEvent(b,"gameState");
      const unchangedDeadline=va.turnDeadline;
      assert.equal((await ask(actor,"callUno",{matchId:va.matchId,eventId:va.lastEvent.id})).ok,true);
      [va,vb]=await Promise.all([pendingA,pendingB]);
      assert.equal(va.turnDeadline,unchangedDeadline);
    }
    pendingA=nextEvent(a,"gameState"); pendingB=nextEvent(b,"gameState");
    const result = available ? await ask(actor,"playCard",{cardId:available.id,color:"red",matchId:va.matchId,turnNumber:va.turnNumber}) : await ask(actor,"drawCard",{matchId:va.matchId,turnNumber:va.turnNumber});
    assert.equal(result.ok,true);
    [va,vb]=await Promise.all([pendingA,pendingB]);
    assert.deepEqual(va.handCounts,vb.handCounts);
    assert.equal(va.winner,vb.winner);
  }
  assert.notEqual(va.winner,null);
  assert.equal(va.turnDeadline,null);
  assert.equal(vb.turnDeadline,null);
  assert.equal(va.handCounts[va.winner],0);
  const ranking=await ask(a,"getLeaderboard");
  assert.deepEqual(ranking.scores,[{name:va.names[va.winner],wins:1}]);
  assert.equal((await ask(a,"drawCard",{matchId:va.matchId,turnNumber:va.turnNumber})).ok,false);
  assert.equal((await ask(a,"vote",{})).ok,false);
  assert.equal((await ask(a,"vote",{matchId:"ended-match"})).ok,false);
  pendingA=nextEvent(a,"gameState"); pendingB=nextEvent(b,"gameState");
  assert.equal((await ask(a,"vote",{matchId:va.matchId})).ok,true);
  assert.equal((await ask(b,"vote",{matchId:va.matchId})).ok,true);
  [va,vb]=await Promise.all([pendingA,pendingB]);
  assert.equal(va.winner,null);
  assert.equal(va.starter,1);assert.equal(vb.starter,1);
  const stopped=nextEvent(a,"gameStopped");
  b.disconnect();
  assert.match((await stopped).reason,/left/);
});

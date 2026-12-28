import test from "node:test"
import assert from "node:assert/strict"
import {once} from "node:events"
import {spawn} from "node:child_process"
import {io} from "socket.io-client"
import {createGame,playCard,drawForCurrentPlayer,canPlay} from "../src/game/engine.js"
import {visibleBacks,turnOver} from "../src/game/modes.js"

const face=({color,type,value})=>({color,type,value})
test("The Flip forecast matches the next hand, including a wild on the reverse",()=>{
  for(let n=2;n<=10;n++){
    const g=createGame(n,7,"Dimension Flip")
    const card=g.hands[0][0]
    if(n%2===0)card.back={color:"black",value:"W",type:"wild"}
    const projected=visibleBacks(g,0)
    const after=playCard(g,card.id)
    assert.equal(projected[0],null)
    for(let i=1;i<n;i++){
      const backs=projected[i]
      assert.deepEqual(backs,after.hands[i].map(face))
      assert.deepEqual(visibleBacks(after,0)[i],g.hands[i].map(face))
      const preview=backs.map(c=>canPlay(c,backs,card.back,card.back.color==="black"?card.color:card.back.color,g))
      assert.deepEqual(preview,after.hands[i].map(c=>canPlay(c,after.hands[i],after.discardPile.at(-1),after.currentColor,after)))
    }
  }
  for(const mode of ["Classic","Chaos","Survival"])assert.equal(visibleBacks(createGame(2,7,mode),0),undefined)
})
test("Large hands can draw past multiple full decks on both sides without elimination",()=>{
  let g=createGame(2,7,"Dimension Flip")
  for(let i=0;i<500;i++){
    if(i===150)g=turnOver(g)
    const old=g.hands[g.currentPlayer].length
    const next=drawForCurrentPlayer(g)
    assert.equal(next.hands[g.currentPlayer].length,old+1)
    assert.equal(next.winner,null);assert.deepEqual(next.out,[])
    g=next
  }
  const all=[...g.drawPile,...g.discardPile,...g.hands.flat()]
  assert.equal(new Set(all.map(c=>c.id)).size,all.length)
  assert.ok(g.hands.every(h=>h.length===257&&h.every(c=>c.back&&!c.back.back)))
  assert.equal(visibleBacks(g,0)[1].length,257)
  assert.ok(g.hands.flat().every(c=>!["skip","draw2"].includes(c.type)))
})
test("Two online seats see only reverse faces, updated through flip and draw. Spectators see neither hand.",{timeout:12000},async t=>{
  const proc=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:"0",ACCOUNT_DB:":memory:"}})
  const clients=[]
  t.after(()=>{clients.forEach(c=>c.close());proc.kill()})
  const port=(await once(proc.stdout,"data"))[0].toString().match(/port (\d+)/)[1]
  for(let i=0;i<3;i++){
    const c=io("http://127.0.0.1:"+port,{forceNew:true})
    clients.push(c);await once(c,"connect")
  }
  const [a,b,s]=clients
  const ask=(c,event,data={})=>c.timeout(3500).emitWithAck(event,data)
  const {code}=await ask(a,"createRoom",{name:"Ana",mode:"Dimension Flip"})
  await ask(b,"joinRoom",{name:"Bea",code})
  assert.ok((await ask(s,"watch",{code})).ok)
  async function move(actor,event,data){
    const wait=clients.map(c=>once(c,"gameState"))
    assert.ok((await ask(actor,event,data)).ok)
    const [[one],[two],[watch]]=await Promise.all(wait)
    assert.deepEqual(watch.myHand,[]);assert.ok(!("opponentBacks" in watch))
    for(const [v,peer] of [[one,two],[two,one]]){
      assert.equal(v.opponentBacks[v.seat],null)
      assert.deepEqual(v.opponentBacks[peer.seat],peer.myHand.map(c=>face(c.back)))
      assert.ok(!("hands" in v))
    }
    return [one,two]
  }
  const [start,other]=await move(a,"startGame")
  const [flipped,second]=await move(a,"playCard",{cardId:start.myHand[0].id,matchId:start.matchId,turnNumber:start.turnNumber})
  assert.equal(flipped.dark,true)
  assert.deepEqual(flipped.opponentBacks[1],other.myHand.map(face))
  assert.deepEqual(second.myHand.map(face),start.opponentBacks[1])
  const [drawn]=await move(b,"drawCard",{matchId:second.matchId,turnNumber:second.turnNumber})
  assert.equal(drawn.opponentBacks[1].length,8)
})

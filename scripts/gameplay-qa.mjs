// Deterministic local simulation; never touches live servers or production data.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {modes,teamMode,variantDeck} from '../src/game/modes.js'
import {createGame} from '../src/game/engine.js'
import {takeAiTurn,DIFFICULTIES,PERSONALITIES} from '../src/game/ai.js'
const saved=Object.getOwnPropertyDescriptor(globalThis,'crypto'),oldRandom=Math.random
let seed=0x7bad42fb
function step(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0}
function validate(g,mode,deckSize){
 const ids=[...g.hands.flat(),...g.drawPile,...g.discardPile].map(c=>c.id)
 assert.equal(new Set(ids).size,ids.length,mode+' duplicate card')
 assert.ok(mode==='Dimension Flip'?ids.length>=deckSize:ids.length===deckSize,mode+' lost cards')
 assert.ok(g.discardPile.length>0,mode+' empty discard')
 assert.ok(g.out.every(i=>g.hands[i].length===0),mode+' eliminated seat has cards')
 assert.ok(!g.out.includes(g.currentPlayer),mode+' eliminated current player')
 if(g.winner!==null){
  assert.ok(!g.out.includes(g.winner))
  if(['Survival','Battle Royale'].includes(mode))assert.equal(g.out.length,g.numPlayers-1)
  else if(mode==='King of Colors')assert.ok(g.hands[g.winner].length===0||g.crowns[g.winner]>=5)
  else if(mode==='Chaos')assert.ok(g.hands[g.winner].length===0||g.out.length===g.numPlayers-1)
  else assert.equal(g.hands[g.winner].length,0)
 }
}
try{
 Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues(a){for(let i=0;i<a.length;i++)a[i]=step();return a}}})
 Math.random=()=>step()/4294967296
 let total=0,turns=0,longest=0;const start=performance.now()
 for(const mode of modes){
  let max=0,count=0,sum=0
  for(const n of teamMode(mode)?[4,6,8]:[2,4,10])for(const level of (process.env.QA_PERSONALITIES==="1"?PERSONALITIES:DIFFICULTIES)){
   let g=createGame(n,mode==='Hardcore'?9:7,mode),deckSize=variantDeck(mode).length
   validate(g,mode,deckSize)
   for(let i=0;g.winner===null&&i<12000;i++){
    const before=g.turnNumber,next=takeAiTurn(g,level)
    assert.notEqual(next,g,mode+' stalled')
    assert.equal(next.turnNumber,before+1,mode+' incorrect turn count')
    g=next;validate(g,mode,deckSize)
   }
   assert.notEqual(g.winner,null,mode+' no winner within 12000 turns')
   count++;sum+=g.turnNumber;max=Math.max(max,g.turnNumber)
  }
  total+=count;turns+=sum;longest=Math.max(longest,max)
  console.log(mode.padEnd(17),count+' completed; '+sum+' turns; longest '+max)
 }
 console.log(JSON.stringify({matches:total,turns,longest,elapsedMs:Math.round(performance.now()-start),seed:'0x7bad42fb'}))
}finally{Object.defineProperty(globalThis,'crypto',saved);Math.random=oldRandom}

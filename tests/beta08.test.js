import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,canPlay,playCard} from '../src/game/engine.js'
import {chooseAiMove,DIFFICULTIES,PERSONALITIES} from '../src/game/ai.js'
import {handPage,orderHand,pageForCard,HAND_PAGE_SIZE} from '../src/game/handView.js'
test('Starter rotates without changing reserved opener or card inventory',()=>{
 for(const mode of ['Dimension Flip','Chaos','Survival']){
  const game=createGame(4,7,mode,{},2)
  assert.equal(game.starter,2);assert.equal(game.currentPlayer,2)
  assert.ok(canPlay(game.hands[2][0],game.hands[2],game.discardPile.at(-1),game.currentColor,game))
  const cards=[...game.hands.flat(),...game.drawPile,...game.discardPile]
  assert.equal(new Set(cards.map(c=>c.id)).size,cards.length)
 }
 assert.throws(()=>createGame(2,7,'Classic',{},2),RangeError)
})
test('All 13 AI settings choose legal moves; strategic bot cannot see hidden opponent faces or draw order',()=>{
 const g=createGame(4,7,'Dimension Flip')
 for(const level of [...DIFFICULTIES,...PERSONALITIES]){
  const move=chooseAiMove(g,level)
  if(move)assert.notEqual(playCard(g,move.cardId,move.colour),g,level)
 }
 const hidden={...g,hands:g.hands.map((h,i)=>i===g.currentPlayer?h:h.map(x=>({...x,color:'green',value:'9',type:'number'}))),drawPile:[...g.drawPile].reverse()}
 for(const level of ['hard','expert','master'])assert.deepEqual(chooseAiMove(g,level),chooseAiMove(hidden,level),level)
})
test('Large hands are fully reachable, page bounds clamp, and sorting never mutates the engine',()=>{
 const hand=Array.from({length:107},(_,id)=>({id,color:['red','blue','green'][id%3],value:String(id%10)}))
 const before=structuredClone(hand),legal=new Set([50,106])
 const sorted=orderHand(hand,'playable',legal)
 assert.deepEqual(sorted.slice(0,2).map(x=>x.id),[50,106])
 const pages=handPage(hand,0).pages
 assert.equal(pages,Math.ceil(107/HAND_PAGE_SIZE))
 assert.deepEqual(Array.from({length:pages},(_,i)=>handPage(hand,i).cards).flat(),hand)
 assert.equal(pageForCard(hand,106),pages-1)
 assert.equal(handPage(hand,99).index,pages-1)
 assert.equal(handPage([],10).index,0)
 assert.equal(orderHand(hand,'color',legal).length,107)
 assert.deepEqual(hand,before)
})

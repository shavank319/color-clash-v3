import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,playCard,drawForCurrentPlayer,expireTurn,canPlay} from '../src/game/engine.js'
import {chooseAiMove,takeAiTurn} from '../src/game/ai.js'
import {powerText} from '../src/game/powers.js'
import {spawnSync} from 'node:child_process'
const c=(id,type,value,color='red')=>({id,type,value,color})
const n=(id,value,color='red')=>c(id,'number',String(value),color)
function scenario(mode,hands,extra={}){
 return {...createGame(hands.length,7,mode),hands,drawPile:Array.from({length:24},(_,i)=>n(1000+i,i%10)),discardPile:[n(999,5)],currentPlayer:0,currentColor:'red',direction:1,debt:0,usedCounter:[],out:[],winner:null,turnNumber:0,unoPending:null,unoCalledBy:null,...extra}
}
test('Chaos may reverse only once per player per pending attack, then resets after collection',()=>{
 const r=c(200,'reverse','Rev'),s=scenario('Chaos',[[r,n(201,2)],[n(202,3)],[n(203,4)]],{debt:5})
 const counter=playCard(s,r.id)
 assert.equal(counter.debt,5);assert.deepEqual(counter.usedCounter,[0])
 assert.equal(canPlay(r,[r],r,'red',{...counter,currentPlayer:0}),false)
 const collect=drawForCurrentPlayer(counter);assert.equal(collect.debt,0);assert.deepEqual(collect.usedCounter,[])
 assert.equal(canPlay(r,[r],r,'red',{...collect,debt:5,currentPlayer:0}),true)
})
test('Hardcore timeout reports full actual penalty and moves one turn',()=>{
 const g=scenario('Hardcore',[[n(1,2)],[n(2,3)]]),next=expireTurn(g)
 assert.equal(next.hands[0].length-g.hands[0].length,2)
 assert.equal(next.lastEvent.amount,2)
 assert.match(next.lastAction,/drew 2/)
 assert.equal(next.turnNumber,1);assert.equal(next.currentPlayer,1)
})
test('Pulse guide describes stacking, Shield clears debt, and Pulse grants extra turn',()=>{
 const shield=c(1,'shield','◇'),pulse=c(2,'pulse','◈')
 const g=scenario('Pulse Arena',[[shield,pulse,n(3,2)],[n(4,3)]],{debt:8})
 const next=playCard(g,1)
 assert.equal(next.debt,0);assert.equal(next.currentPlayer,1)
 assert.match(powerText({type:'draw2'},'Pulse Arena'),/pending/)
 const again=playCard({...next,currentPlayer:0,currentColor:'red'},2)
 assert.equal(again.currentPlayer,0)
})
test('strong bots do not catch teammates and choose a legal relay when it helps a teammate',()=>{
 const g=scenario('Team Clash',[[n(1,2),n(2,3),n(3,8)],[n(4,1)],[n(5,5)],[n(6,6),n(7,5)]],{unoPending:2})
 assert.equal(chooseAiMove(g,'master').cardId,1)
 const next=takeAiTurn(g,'master');assert.equal(next.currentPlayer,2);assert.equal(next.hands[2].length,1)
})
test('master decision does not change if hidden opponent faces or future draws change',()=>{
 const g=scenario('Classic',[[n(1,2),n(2,3),c(3,'skip','Skip')],[n(4,1),n(5,3)],[n(6,6)]])
 const replaced={...g,hands:[g.hands[0],[n(4,9,'blue'),n(5,8,'green')],[n(6,0,'yellow')]],drawPile:g.drawPile.slice().reverse()}
 assert.deepEqual(chooseAiMove(g,'master'),chooseAiMove(replaced,'master'))
})
test('Card Fusion reports the actual extra card publicly without exposing its face',()=>{
 const g=scenario('Card Fusion',[[n(1,5,'blue'),n(2,3)],[n(3,2)],[n(4,6)]])
 const next=playCard(g,1)
 assert.equal(next.hands[1].length,2);assert.equal(next.lastEvent.target,1);assert.equal(next.lastEvent.amount,1);assert.equal(next.lastEvent.drawn,undefined)
})
test('all 19 modes complete across five bot levels and three player counts, with valid winners and card ownership',{timeout:30000},()=>{
 const r=spawnSync(process.execPath,['scripts/gameplay-qa.mjs'],{encoding:'utf8',timeout:25000})
 assert.equal(r.status,0,r.stderr||r.stdout);assert.match(r.stdout,/"matches":285/)
})

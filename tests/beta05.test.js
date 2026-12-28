import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,playCard,drawForCurrentPlayer,expireTurn} from '../src/game/engine.js'
import {eventPresentation,effectBudget,motionEventKey} from '../src/game/presentation.js'
import {SOUND_KINDS} from '../src/game/audio.js'
import {modeMusicWave,modeMusicWaveAsync} from '../src/game/modeMusic.js'
const card=(id,color,value)=>({id,color,value:String(value),type:'number'})
function scenario(mode,value=2,topValue=2,topColor='red',color='red'){
 return {...createGame(4,7,mode),currentPlayer:0,currentColor:topColor,direction:1,winner:null,turnNumber:0,debt:0,out:[],usedCounter:[],hands:[[card(1000,color,value),card(1001,'blue',9)],[card(1002,'green',1)],[card(1003,'blue',5)],[card(1004,'yellow',6)]],discardPile:[card(1005,topColor,topValue)]}
}
test('Real mode powers attach public presentation metadata without changing actual gameplay',()=>{
 const examples=[
  ['Blitz Rush','rush',s=>{s.plays=2},0],
  ['Twin Trouble','twin',()=>{},0],
  ['Team Clash','relay',()=>{},2],
  ['Energy Battle','energy',s=>{s.energy[0]=13},0],
  ['King of Colors','crown',s=>{s.crowns[0]=4},0],
  ['Reverse Reality','reality',()=>{},3]
 ]
 for(const [mode,power,setup,expected] of examples){
  const s=scenario(mode);setup(s);const next=playCard(s,1000)
  assert.equal(next.lastEvent.power,power,mode)
  assert.equal(eventPresentation(next.lastEvent).key,power)
  assert.ok(SOUND_KINDS.includes(power))
  if(mode==='King of Colors')assert.equal(next.winner,0)
  else assert.equal(next.currentPlayer,expected,mode)
 }
 const fusion=playCard(scenario('Card Fusion',2,2,'red','green'),1000)
 assert.equal(fusion.lastEvent.power,'fusion');assert.equal(fusion.lastEvent.amount,1)
 const storm=playCard(scenario('Mystery Storm',7,7),1000)
 assert.equal(storm.lastEvent.power,'storm');assert.equal(storm.direction,-1)
 const lock=scenario('Color Lock')
 assert.equal(drawForCurrentPlayer(lock).lastEvent.power,'lock')
 assert.equal(eventPresentation(expireTurn(lock).lastEvent).key,'timeout')
 const ordinary=playCard(scenario('Classic'),1000)
 assert.equal(ordinary.lastEvent.power,undefined);assert.equal(eventPresentation(ordinary.lastEvent),null)
})
test('Animation budgets strictly limit resources and reduced-motion turns them off',()=>{
 const low=effectBudget('low'),medium=effectBudget('medium'),high=effectBudget('high'),ultra=effectBudget('ultra')
 assert.deepEqual(low,{motion:false,rays:0,flights:0,confetti:0})
 assert.deepEqual(effectBudget('ultra',false),low)
 for(const k of ['rays','flights','confetti'])assert.ok(medium[k]<high[k]&&high[k]<ultra[k])
 assert.equal(motionEventKey('a',{id:4}),motionEventKey('a',{id:4,kind:'draw'}))
 assert.notEqual(motionEventKey('a',{id:0}),motionEventKey('b',{id:0}))
})
test('Procedural music remains deterministic, cached, and has a distinct shadow arrangement',()=>{
 const light=modeMusicWave('Dimension Flip'),dark=modeMusicWave('Dimension Flip',true)
 assert.equal(modeMusicWave('Dimension Flip'),light)
 assert.notDeepEqual(Buffer.from(light),Buffer.from(dark))
 const b=Buffer.from(light)
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(40),b.length-44)
 // Confirm reasonable headroom in generated PCM, not just nonempty file.
 let peak=0;for(let i=44;i<b.length;i+=2)peak=Math.max(peak,Math.abs(b.readInt16LE(i)))
 assert.ok(peak>1000&&peak<32767)
})

test('Cooperative music renderer matches synchronous output and cancels stale work',async()=>{
 const controller=new AbortController()
 const task=modeMusicWaveAsync("Chaos",true,{signal:controller.signal})
 controller.abort();assert.equal(await task,null)
 const rendered=await modeMusicWaveAsync("Chaos",true)
 assert.ok(rendered instanceof ArrayBuffer)
 assert.deepEqual(Buffer.from(rendered),Buffer.from(modeMusicWave("Chaos",true)))
})

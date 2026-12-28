import test from 'node:test'
import assert from 'node:assert/strict'
import {modes,variantDeck} from '../src/game/modes.js'
import {powerList,powerText} from '../src/game/powers.js'
test('each mode has accurate nonempty card power coverage, including outward flip faces',()=>{
 for(const mode of modes){
  for(const c of variantDeck(mode)){
   assert.ok(powerText(c,mode).length>8,mode)
   if(c.type!=='number')assert.ok(powerList(mode).some(p=>p[0]===c.type),mode+' '+c.type)
   if(c.back&&c.back.type!=='number')assert.ok(powerList(mode).some(p=>p[0]===c.back.type),mode+' back '+c.back.type)
  }
 }
 assert.match(powerText({type:'blast'},'Chaos'),/five/)
 assert.match(powerText({type:'number',value:'7'},'Mystery Storm'),/storm/)
 assert.match(powerText({type:'draw2'},'Classic'),/misses/)
 assert.match(powerText({type:'draw2'},'Chaos'),/pending/)
})

// Repeatable local bot-vs-bot evaluation. No network, no production user data.
import {performance} from 'node:perf_hooks'
import {modes,teamMode} from '../src/game/modes.js'
import {createGame} from '../src/game/engine.js'
import {takeAiTurn} from '../src/game/ai.js'
const saved=Object.getOwnPropertyDescriptor(globalThis,'crypto'),oldRandom=Math.random
let seed=1
function step(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0}
const rounds=40,start=performance.now(),results=[]
try{
 Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues(a){for(let i=0;i<a.length;i++)a[i]=step();return a}}})
 Math.random=()=>step()/4294967296
 for(const [index,mode] of modes.entries()){
  let wins=0,complete=0,turns=0,longest=0
  for(let r=0;r<rounds;r++){
   seed=(0x31415926+(index+1)*65537+(r+1)*9973)>>>0
   const master=r%2,players=teamMode(mode)?4:2
   let g=createGame(players,mode==='Hardcore'?9:7,mode)
   for(let i=0;g.winner===null&&i<12000;i++)g=takeAiTurn(g,g.currentPlayer%2===master?'master':'medium')
   if(g.winner!==null){complete++;if(g.winner%2===master)wins++}
   turns+=g.turnNumber;longest=Math.max(longest,g.turnNumber)
  }
  results.push({mode,matches:rounds,complete,masterWins:wins,turns,longest})
 }
 console.log(JSON.stringify({rounds,results,totalMatches:results.reduce((n,r)=>n+r.matches,0),complete:results.reduce((n,r)=>n+r.complete,0),masterWins:results.reduce((n,r)=>n+r.masterWins,0),elapsedMs:Math.round(performance.now()-start)},null,2))
}finally{Object.defineProperty(globalThis,'crypto',saved);Math.random=oldRandom}

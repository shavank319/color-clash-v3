import {createGame,canPlay,playCard} from './engine.js'
import {modes,teamMode} from './modes.js'
// An authored, reproducible rule exercise uses real deck cards and the real engine.
const lessons={
 Classic:['Match the active color with a red number.','number','red','2'],
 'Dimension Flip':['Play the red Flip to change every face.','flip','red'],
 Chaos:['Stack a red draw-five against the pending attack.','blast','red'],
 Survival:['Empty your last card to trigger a wave, rather than an instant win.','number','red','2'],
 'Speed Clash':['Make a legal move before a normal five-second turn expires. Practice is untimed.','number','red','2'],
 'Team Battle':['Play your last card: your alternating-seat teammate also wins.','number','red','2'],
 'Mystery Cards':['Play the red Mystery card to trigger its rotating effect.','mystery','red'],
 Hardcore:['Match a red number while learning the nine-card opening hand.','number','red','2'],
 'Battle Royale':['Empty your hand to trigger an escalating wave.','number','red','2'],
 'Pulse Arena':['Use a red Pulse to earn another turn.','pulse','red'],
 'Blitz Rush':['Make the third successful play to earn a bonus turn.','number','red','2'],
 'Color Lock':['Use a red number, not a different-color five.','number','red','2'],
 'Twin Trouble':['Match the number five in blue to gain a bonus turn.','number','blue','5'],
 'Mystery Storm':['Play a red seven to trigger a storm.','number','red','7'],
 'Team Clash':['Play a red two to pass to your teammate.','number','red','2'],
 'Energy Battle':['Add two energy to your current 13 to trigger a bonus turn.','number','red','2'],
 'King of Colors':['Play a red card to claim the fifth crown and win.','number','red','2'],
 'Reverse Reality':['Play an even red number to reverse direction.','number','red','2'],
 'Card Fusion':['Fuse a blue five with the red five to penalize the next rival.','number','blue','5']
}
export function practiceScenario(mode){
 if(!modes.includes(mode))throw Error('Unknown mode')
 const [prompt,type,color,value]=lessons[mode],n=teamMode(mode)?4:3
 const g=createGame(n,mode==='Hardcore'?9:7,mode)
 const pool=[...g.drawPile,...g.discardPile,...g.hands.flat()]
 const take=fn=>{const i=pool.findIndex(fn);if(i<0)throw Error('Practice card missing');return pool.splice(i,1)[0]}
 const top=take(c=>c.color==='red'&&c.type==='number'&&c.value==='5')
 const card=take(c=>c.type===type&&c.color===color&&(!value||c.value===value))
 const last=['Survival','Battle Royale','Team Battle'].includes(mode)
 g.hands=[last?[card]:[card,...pool.splice(0,mode==='Hardcore'?8:6)],...Array.from({length:n-1},()=>pool.splice(0,7))]
 g.drawPile=pool;g.discardPile=[top];g.currentPlayer=0;g.currentColor='red';g.direction=1;g.turnNumber=0;g.debt=mode==='Chaos'?2:0;g.plays=mode==='Blitz Rush'?2:0
 g.energy=Array(n).fill(0);g.crowns=Array(n).fill(0);if(mode==='Energy Battle')g.energy[0]=13;if(mode==='King of Colors')g.crowns[0]=4
 return {state:g,prompt,target:card.id}
}
export function practiceMove(lesson,id){
 const s=lesson.state,card=s.hands[0].find(c=>c.id===id)
 if(!card||!canPlay(card,s.hands[0],s.discardPile.at(-1),s.currentColor,s))return {ok:false,message:'This move is not legal.'}
 if(id!==lesson.target)return {ok:false,message:'Legal move, but try the card described in the exercise.'}
 const next=playCard(s,id,card.color==='black'?'red':null)
 return {ok:next!==s,state:next,message:next.lastAction}
}

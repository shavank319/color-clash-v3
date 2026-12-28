import {info} from './modes.js'
const base=[
 ['skip','Skip','Skip','The next player misses their turn.'],
 ['reverse','Rev','Reverse','Reverse the direction of play. With two remaining players, it acts like Skip.'],
 ['draw2','+2','Draw Two','The next player draws two cards and misses their turn.'],
 ['wild','W','Wild','Choose the active color for the next turn.'],
 ['wild4','+4','Wild Draw Four','Choose the next color; the next player draws four and misses their turn. Only legal when you have no card of the active color.']
]
const special={
 'Dimension Flip':[['flip','↻','Dimension Flip','Turn over every hand and both piles. Opponents’ outward faces become their active cards.'],['shadow','+3','Shadow Draw Three','On the shadow side, the next player draws three cards and is skipped.'],['eclipse','☾','Eclipse','Take another turn.']],
 Chaos:[['blast','+5','Blast','Add five cards to the pending attack.'],['nova','+8','Nova','Add eight cards to the pending attack.'],['swap','⇆','Swap','Exchange your remaining hand with the next player. A final card resolves before swapping.']],
 Survival:[['surge','+3','Surge','Add three cards to the pending attack.']],
 'Battle Royale':[['surge','+3','Surge','Add three cards to the pending attack.']],
 'Pulse Arena':[['pulse','◈','Pulse','Play one more turn.'],['shield','◇','Shield','Clear the pending attack and pass.']],
 'Mystery Cards':[['mystery','✧','Mystery','Triggers one of three effects: skip, reverse, or draw two and skip.']]
}
export function powerList(mode='Classic',rules={}){
 const stacked=['Chaos','Survival','Battle Royale','Pulse Arena'].includes(mode)||rules.stack||rules.rules?.stack||rules.customRules?.stack
 return [...base.map(([type,value,name,text])=>[type,value,name,stacked&&['draw2','wild4'].includes(type)?(type==='draw2'?'Add two cards to the pending attack. The next player must respond to the attack or draw the total.':'Choose a new color and add four cards to the attack. During a stack, draw cards can be played regardless of color.'+(!['Chaos','Survival','Battle Royale'].includes(mode)?' Without a stack, +4 requires no card of the active color.':'')):type==='reverse'&&mode==='Chaos'?text+' While attacked, reverse the stack once per player per attack.':text]),...(special[mode]||[])]
}
export function powerText(card,mode,rules={}){
 if(!card)return ''
 if(card.type==='number'){
  const n=Number(card.value)
  const hint=mode==='Mystery Storm'&&n===7?'Seven triggers a storm: skip, reverse, or draw two.':mode==='Team Clash'&&n===2?'Two passes the turn to your teammate.':mode==='Reverse Reality'&&n%2===0?'Even number reverses direction.':mode==='Energy Battle'?'Charges '+n+' energy; at 15, take an extra turn.':mode==='Twin Trouble'?'Match the previous number to take another turn.':mode==='Card Fusion'?'Match the previous number in another color to give the next rival one card.':mode==='King of Colors'?'Play a card printed with the crowned color to earn a crown. Choosing that color with a wild does not count.':mode==='Blitz Rush'?'Every third successful play gives an extra turn.':mode==='Color Lock'?'Match the active color only.':'Match the active color or number.'
  return hint
 }
 return powerList(mode,rules).find(p=>p[0]===card.type)?.[3]||'Match the active color or symbol.'
}

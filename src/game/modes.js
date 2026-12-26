import {buildDeck,shuffle} from "./deck.js"
export const modes=["Classic","Dimension Flip","Chaos","Survival","Speed Clash","Team Battle","Mystery Cards","Hardcore","Battle Royale","Pulse Arena","Blitz Rush","Color Lock","Twin Trouble","Mystery Storm","Team Clash","Energy Battle","King of Colors","Reverse Reality","Card Fusion"]
export const modeClock=mode=>mode==="Speed Clash"?5:mode==="Blitz Rush"?8:15
export const teamMode=mode=>mode==="Team Battle"||mode==="Team Clash"||mode==="Teams"
export const info={
 "Blitz Rush":"Eight-second turns. Every third successful play grants an extra turn.",
 "Color Lock":"Match the active color only, or use a wild. Drawing rotates the active color, preventing stalemates.",
 "Twin Trouble":"Matching the previous number grants one extra turn.",
 "Mystery Storm":"A seven triggers a rotating skip, reversal or draw-two storm.",
 "Team Clash":"Alternate seats form two teams. A teammate going out wins; twos grant your next teammate a turn.",
 "Energy Battle":"Number cards charge energy by their value. At 15 energy, spend it for an extra turn.",
 "King of Colors":"A crowned color changes every three turns. Matching it scores a crown; five crowns or empty hand wins.",
 "Reverse Reality":"Even numbered cards reverse direction; regular action cards retain their effects.",
 "Card Fusion":"Match the previous number in a different color to draw one card onto the next rival.",

 Classic:"Match a color or symbol. Empty your hand first.",
 "Dimension Flip":"Study opponents’ outward faces. A ↻ turns all hands and piles over. Highlighted backs match the previewed Flip. Shadow has +3 and Eclipse. No hand limit.",
 Chaos:"Stack any draw attack or take the total. Reverse a stack once per player. ⇆ swaps hands with the next seat. At 18 cards you're out.",
 "Speed Clash":"Classic rules with five seconds per turn.",
 "Team Battle":"Alternate seats form teams. A teammate emptying their hand wins for the whole team.",
 "Mystery Cards":"Mystery ✧ resolves one of three effects: skip, reverse, or draw two.",
 Hardcore:"Classic with nine-card hands and two-card timeout penalties.",
 "Battle Royale":"Last standing. At 15 cards you are eliminated. Empty a hand to attack everyone; each wave grows up to +8.",
 "Pulse Arena":"Play Pulse to take another turn or Shield to clear an attack. Empty your hand to win.",
 Survival:"Last player standing wins. At 12 cards you are out. Empty your hand to hit every rival with +4 and refill to 3."
}
export function variantDeck(mode){
 const deck=buildDeck()
 const add=(color,value,type)=>deck.push({color,value,type,id:deck.length})
 for(const color of ["red","green","yellow","blue"]){
   if(mode==="Dimension Flip")for(let i=0;i<3;i++)add(color,"↻","flip")
   if(mode==="Pulse Arena"){for(let i=0;i<2;i++){add(color,"◈","pulse");add(color,"◇","shield")}}
   if(mode==="Mystery Cards")for(let i=0;i<2;i++)add(color,"✧","mystery")
   if(mode==="Battle Royale"||mode==="Survival"){add(color,"+2","draw2");add(color,"+3","surge")}
   if(mode==="Chaos"){
     for(let i=0;i<3;i++){add(color,"+5","blast");add(color,"⇆","swap")}
     add(color,"+8","nova")
   }
 }
 if(mode==="Chaos")for(const color of ["red","green","yellow","blue"])for(let i=0;i<12;i++)add(color,String(i%10),"number")
 if(mode!=="Dimension Flip")return deck
 const backs=shuffle(deck.map(({color,type,value})=>{
   if(type==="draw2")return {color,type:"shadow",value:"+3"}
   if(type==="skip")return {color,type:"eclipse",value:"☾"}
   return {color,type,value}
 }))
 return deck.map((c,i)=>({...c,back:backs[i]}))
}
export function turnOver(state){
 const flip=({id,back,...face})=>({id,...back,back:face})
 const discardPile=state.discardPile.map(flip)
 const color=discardPile.at(-1).color
 return {...state,discardPile,drawPile:state.drawPile.map(flip),hands:state.hands.map(h=>h.map(flip)),dark:!state.dark,currentColor:color==="black"?state.currentColor:color}
}
export const attacks={draw2:2,surge:3,wild4:4,blast:5,nova:8}

// Reserve one signature card per seat, then choose a matching numbered opener.
// The remaining cards are still dealt randomly, without creating duplicates.
export function openingDeck(mode){
 const pool=shuffle(variantDeck(mode))
 const type={"Dimension Flip":"flip",Chaos:"blast",Survival:"draw2"}[mode]
 if(!type)return {pool}
 const take=predicate=>pool.splice(pool.findIndex(predicate),1)[0]
 const first=take(c=>c.type===type)
 const top=take(c=>c.type==="number"&&c.color===first.color)
 return {pool,first,top,type}
}

// An outward face is public to opponents, never the associated ID or inner face.
export function visibleBacks(game, viewer){
  if(game.mode!=="Dimension Flip"||!Number.isInteger(viewer)||viewer<0||viewer>=game.numPlayers)return undefined
  return game.hands.map((hand,i)=>i===viewer?null:hand.map(({back})=>{
    const {color,type,value}=back
    return {color,type,value}
  }))
}

// Only add cards when every recyclable card is already in a hand.
export function extraFlipDeck(state, drawn, top){
  let id=0
  for(const pile of [...state.hands,drawn,top])for(const c of pile)id=Math.max(id,c.id+1)
  return shuffle(variantDeck("Dimension Flip")).map(({back,...c})=>{
    const face={color:c.color,value:c.value,type:c.type}
    return state.dark?{id:id++,...back,back:face}:{id:id++,...face,back}
  })
}

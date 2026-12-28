import {teamMode,attacks} from "./modes.js";
import { canPlay, playCard, drawForCurrentPlayer, callUno, catchUno } from "./engine.js";

const COLORS = ["red", "yellow", "green", "blue"];

// The five difficulty levels. Pass one of these to takeAiTurn.
export const DIFFICULTIES = ["easy", "medium", "hard","expert","master"];

function isWild(card) {
  return card.type === "wild" || card.type === "wild4";
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Counts the coloured cards in a hand. Wilds are not counted.
function colourCounts(hand) {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of hand) {
    if (counts[card.color] !== undefined) counts[card.color]++;
  }
  return counts;
}

// The colour the hand holds most of. Used when the AI plays a wild.
function bestColour(hand) {
  const counts = colourCounts(hand);
  return COLORS.reduce(
    (best, c) => (counts[c] > counts[best] ? c : best),
    COLORS[0],
  );
}

// Cards in the current player's hand that can be played right now.
function playableCards(state) {
  const hand = state.hands[state.currentPlayer];
  const top = state.discardPile[state.discardPile.length - 1];
  return hand.filter((card) => canPlay(card, hand, top, state.currentColor,state));
}

// EASY: plays a random legal card. Wilds get a random colour.
function chooseEasy(state, options) {
  const card = pickRandom(options);
  return { cardId: card.id, colour: isWild(card) ? pickRandom(COLORS) : null };
}

// MEDIUM: how much the AI wants to play each card. Higher is played first.
function mediumPriority(card) {
  switch (card.type) {
    case "skip":
    case "reverse":
    case "draw2":
      return 20; // action cards first, since they slow opponents down
    case "wild4":
      return -1; // only when nothing else is legal
    case "wild":
      return -2; // a last resort
    default:
      return card.type==="number"?Number(card.value):card.type==="swap"?5:22; // number cards: highest first
  }
}

function chooseMedium(state, options) {
  const hand = state.hands[state.currentPlayer];
  const card = [...options].sort(
    (a, b) => mediumPriority(b) - mediumPriority(a),
  )[0];
  return { cardId: card.id, colour: isWild(card) ? bestColour(hand) : null };
}

// Public turn order, ignoring eliminated seats. Never inspect rival face-down cards.
function nextSeat(state,steps=1,direction=state.direction){
 const n=state.numPlayers;let i=state.currentPlayer
 const bound=n*steps;for(let k=0;k<bound;k++){i=(i+direction+n)%n;if(!state.out?.includes(i)&&--steps===0)return i}
 return state.currentPlayer
}
function ally(state,seat){return teamMode(state.mode)&&seat%2===state.currentPlayer%2}
function chooseStrategic(state, options, level=1){
 const me=state.currentPlayer,hand=state.hands[me],top=state.discardPile.at(-1),rival=nextSeat(state)
 const amount=state.hands[rival].length, threatened=amount<=2&&!ally(state,rival),recent=state.discardPile.slice(-20)
 const active=state.numPlayers-(state.out?.length||0)
 let best;
 for(const card of options)for(const color of isWild(card)?COLORS:[card.color]){
  const rest=hand.filter(x=>x.id!==card.id)
  const number=card.type==="number"?Number(card.value):null
  const mystery=card.type==="mystery"?(card.id+(state.turnNumber||0)+1)%3:-1
  const storm=state.mode==="Mystery Storm"&&number===7?(state.turnNumber+1)%3:-1
  const hit=attacks[card.type]|| (card.type==="shadow"?3:mystery===2||storm===2?2:0)
  const extra=card.type==="pulse"||card.type==="eclipse"||
   state.mode==="Twin Trouble"&&number!==null&&top.type==="number"&&top.value===card.value||
   state.mode==="Energy Battle"&&number!==null&&(state.energy?.[me]||0)+number>=15||
   state.mode==="Blitz Rush"&&((state.plays||0)+1)%3===0
  const skip=card.type==="skip"||mystery===0||storm===0||hit>0&&!state.limit&&!state.rules?.stack
  const reverse=card.type==="reverse"||mystery===1||storm===1||state.mode==="Reverse Reality"&&number!==null&&number%2===0
  const again=extra||active===2&&(skip||card.type==="reverse"&&!state.debt||mystery===1||storm===1)
  const flip=card.type==="flip"&&card.back,face=flip?card.back:card,afterHand=flip?rest.map(x=>x.back).filter(Boolean):rest
  const activeColor=flip&&face.color!=="black"?face.color:color==="black"?state.currentColor:color
  const follow=afterHand.filter(x=>canPlay(x,afterHand,face,activeColor,{...state,debt:0})).length
  let score=mediumPriority(card)*1.1+follow*(1+level*.45)-recent.filter(c=>c.color===color).length*.16
  if(isWild(card)&&rest.length>2&&!threatened)score-=15
  if(!rest.length)score+=10000
  if(hit)score+=ally(state,rival)?-hit*8:hit*(threatened?7:3)
  if(skip)score+=ally(state,rival)?-13:threatened?18:4
  if(again)score+=follow?35+level*4:2
  if(reverse&&teamMode(state.mode))score+=(state.hands[nextSeat(state,1,-state.direction)].length-amount)*-.8
  if(card.type==="shield"&&state.debt)score+=Math.min(30,state.debt*3)
  if(card.type==="swap"&&rest.length)score+=(rest.length-amount)*9-(ally(state,rival)?12:0)
  if(state.mode==="Team Clash"&&number===2)score+=state.hands[nextSeat(state,2)].length<=2?28:8
  if(state.mode==="King of Colors"&&card.color===COLORS[Math.floor((state.turnNumber||0)/3)%4])score+=(state.crowns?.[me]===4?10000:16)
  if(state.mode==="Energy Battle"&&number!==null)score+=number*.7
  if(state.mode==="Card Fusion"&&number!==null&&top.type==="number"&&top.value===card.value&&top.color!==card.color)score+=threatened?12:5
  // On a flip, only outward faces are public; score the new own hand and public rival faces.
  if(card.type==="flip"&&state.mode==="Dimension Flip"&&card.back){
   const backs=state.hands[rival].map(x=>x.back).filter(Boolean)
   const flipped=rest.map(x=>x.back).filter(Boolean),active=card.back.color==="black"?color:card.back.color
   score+=flipped.filter(x=>canPlay(x,flipped,card.back,active)).length*3
   score-=backs.filter(x=>canPlay(x,backs,card.back,active)).length*(threatened?5:2)
  }
  // A playable card that leaves one easy follow-up is valuable in the endgame.
  if(rest.length===1&&follow)score+=level*(again?22:5)
  if(!best||score>best.score)best={cardId:card.id,colour:isWild(card)?color:null,score}
 }
 return best
}
function chooseHard(state,options){return chooseStrategic(state,options,1)}

function personality(type){
 return (state,options)=>{
  const hand=state.hands[state.currentPlayer]
  const best=bestColour(hand)
  const score=c=>{
    const attack=({blast:5,nova:8,draw2:2,wild4:4,shadow:3,skip:1})[c.type]||0
    if(type==="aggressive")return attack*10+mediumPriority(c)
    if(type==="collector")return (c.color===best?15:0)+mediumPriority(c);
    if(type==="sprinter")return c.type==="pulse"?70:c.type==="number"?25:mediumPriority(c);
    if(type==="trickster")return ["flip","swap","mystery","reverse"].includes(c.type)?65:mediumPriority(c);
    if(type==="patient")return isWild(c)?-30:c.type==="number"?20:mediumPriority(c);
    if(type==="defensive")return c.type==="number"?30+Number(c.value):-attack
    return (c.color===best?10:0)+mediumPriority(c)-state.discardPile.filter(x=>x.color===c.color).length*.3
  }
  const card=options.slice().sort((a,b)=>score(b)-score(a))[0]
  return {cardId:card.id,colour:isWild(card)?best:null}
 }
}
function chooseMaster(state,options){return chooseStrategic(state,options,3)}
function adaptive(state,options){
 const me=state.currentPlayer,hand=state.hands[me],danger=Math.min(...state.hands.filter((_,i)=>i!==me&&!state.out?.includes(i)&&!ally(state,i)).map(x=>x.length));
 if(danger<=2)return chooseMaster(state,options);
 const colors=colourCounts(hand),recent=state.discardPile.slice(-8);
 const score=c=>mediumPriority(c)+3*(colors[c.color]||0)-recent.filter(x=>x.color===c.color).length*2+(c.type==="pulse"?18:0);
 const card=options.slice().sort((a,b)=>score(b)-score(a))[0];
 return {cardId:card.id,colour:isWild(card)?bestColour(hand):null};
}
export const PERSONALITIES=["aggressive","defensive","strategic","random","collector","sprinter","trickster","patient"];
const CHOOSERS = {collector:personality("collector"),sprinter:personality("sprinter"),trickster:personality("trickster"),patient:personality("patient"),adaptive,master:chooseMaster,aggressive:personality("aggressive"),defensive:personality("defensive"),strategic:personality("strategic"),random:(s,o)=>pickRandom([chooseEasy,chooseHard,chooseMedium])(s,o),expert:(s,o)=>chooseStrategic(s,o,2), easy: chooseEasy, medium: chooseMedium, hard: chooseHard };

// Pure decision helper for fairness and strategy tests; does not draw or mutate state.
export function chooseAiMove(state,difficulty="master"){
 if(state.winner!==null)return null
 const options=playableCards(state)
 return options.length?(CHOOSERS[difficulty]??chooseEasy)(state,options):null
}
// Makes one move for the current player (an AI seat). Returns the updated game state.
// If the AI has no legal card, it draws instead.
export function takeAiTurn(state, difficulty = "easy") {
  if (state.winner !== null) return state;

  if (state.unoPending != null && state.unoPending !== state.currentPlayer && !ally(state,state.unoPending)) {
    state = catchUno(state, state.currentPlayer);
  }
  if(state.winner!==null)return state;
  const move=chooseAiMove(state,difficulty);
  if(!move)return drawForCurrentPlayer(state);
  if (state.hands[state.currentPlayer].length === 2) state = callUno(state, state.currentPlayer);
  return playCard(state, move.cardId, move.colour);
}

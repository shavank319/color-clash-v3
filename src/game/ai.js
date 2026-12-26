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

// HARD: rank legal moves from information visible to the AI.
function chooseHard(state, options) {
  // Only the bot's hand, visible discard history and rival hand counts.
  const hand=state.hands[state.currentPlayer],n=state.numPlayers;
  const rival=state.hands[(state.currentPlayer+state.direction+n)%n].length;
  let best;
  for(const card of options){
    for(const colour of isWild(card)?COLORS:[card.color]){
      const rest=hand.filter(x=>x.id!==card.id);
      const follow=rest.filter(x=>x.color===colour||x.value===card.value||isWild(x)).length;
      const team=["Team Battle","Team Clash","Teams"].includes(state.mode)
      const recent=state.discardPile.slice(-20).filter(c=>c.color===colour).length
      let score=mediumPriority(card)+follow*4-recent*.15+(team&&rival<=2&&card.type==="skip"?9:0)+(rival<=2&&["skip","draw2","wild4","blast","nova"].includes(card.type)?30:0);
      if(card.type==="swap"&&rival>rest.length)score-=40;
      if(card.type==="flip"&&state.mode==="Dimension Flip"){
        const backs=state.hands[(state.currentPlayer+state.direction+n)%n].map(x=>x.back);
        score-=backs.filter(x=>x&&canPlay(x,backs,card.back,card.back.color)).length*3;
      }
      if(!rest.length)score+=1000;
      if(!best||score>best.score)best={cardId:card.id,colour:isWild(card)?colour:null,score};
    }
  }
  return best;
}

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
function chooseMaster(state,options){
 // Score legal cards using visible counts and the AI's own hand only.
 const me=state.currentPlayer,n=state.numPlayers
 const rival=state.hands[(me+state.direction+n)%n].length
 const hand=state.hands[me],counts=colourCounts(hand)
 let best
 for(const card of options){
  const action=({skip:4,reverse:3,draw2:6,wild4:8,shadow:6,blast:9,nova:12,mystery:4})[card.type]||0
  const color=isWild(card)?bestColour(hand.filter(x=>x.id!==card.id)):card.color
  const score=(hand.length===1?1000:0)+counts[color]*3+action*(rival<=2?5:1)-(isWild(card)&&hand.length>3?8:0)-(card.type==="swap"&&hand.length<rival?30:0)
  if(!best||score>best.score)best={cardId:card.id,colour:isWild(card)?color:null,score}
 }
 return best
}
function adaptive(state,options){
 const me=state.currentPlayer,hand=state.hands[me],danger=Math.min(...state.hands.filter((_,i)=>i!==me&&!state.out?.includes(i)).map(x=>x.length));
 if(danger<=2)return chooseMaster(state,options);
 const colors=colourCounts(hand),recent=state.discardPile.slice(-8);
 const score=c=>mediumPriority(c)+3*(colors[c.color]||0)-recent.filter(x=>x.color===c.color).length*2+(c.type==="pulse"?18:0);
 const card=options.slice().sort((a,b)=>score(b)-score(a))[0];
 return {cardId:card.id,colour:isWild(card)?bestColour(hand):null};
}
export const PERSONALITIES=["aggressive","defensive","strategic","random","collector","sprinter","trickster","patient"];
const CHOOSERS = {collector:personality("collector"),sprinter:personality("sprinter"),trickster:personality("trickster"),patient:personality("patient"),adaptive,master:chooseMaster,aggressive:personality("aggressive"),defensive:personality("defensive"),strategic:personality("strategic"),random:(s,o)=>pickRandom([chooseEasy,chooseHard,chooseMedium])(s,o),expert:(s,o)=>o.some(c=>c.type==="swap")&&s.hands[s.currentPlayer].length<4&&o.some(c=>c.type!=="swap")?chooseHard(s,o.filter(c=>c.type!=="swap")):chooseHard(s,o), easy: chooseEasy, medium: chooseMedium, hard: chooseHard };

// Makes one move for the current player (an AI seat). Returns the updated game state.
// If the AI has no legal card, it draws instead.
export function takeAiTurn(state, difficulty = "easy") {
  if (state.winner !== null) return state;

  if (state.unoPending != null && state.unoPending !== state.currentPlayer) {
    state = catchUno(state, state.currentPlayer);
  }
  if(state.winner!==null)return state;
  const options = playableCards(state);
  if (options.length === 0) return drawForCurrentPlayer(state);

  const choose = CHOOSERS[difficulty] ?? chooseEasy;
  const move = choose(state, options);
  if (state.hands[state.currentPlayer].length === 2) state = callUno(state, state.currentPlayer);
  return playCard(state, move.cardId, move.colour);
}

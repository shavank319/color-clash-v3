import { canPlay, playCard, drawForCurrentPlayer, callUno, catchUno } from "./engine.js";

const COLORS = ["red", "yellow", "green", "blue"];

// The three difficulty levels. Pass one of these to takeAiTurn.
export const DIFFICULTIES = ["easy", "medium", "hard"];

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

// Total cards held by every player except seat `me`.
function opponentCardTotal(hands, me) {
  return hands.reduce(
    (sum, hand, i) => (i === me ? sum : sum + hand.length),
    0,
  );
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

// HARD: scores the result of a move for the AI at seat `me`. Higher is better.
// It starts from the Medium ranking, then adds a lookahead for opponents and the next turn.
function scoreHard(before, after, me, card) {
  if (after.winner === me) return 1000;

  // Start from the Medium ranking, so action cards and high numbers come first.
  let score = mediumPriority(card);

  // Making opponents draw cards is good for us.
  score +=
    2 *
    (opponentCardTotal(after.hands, me) - opponentCardTotal(before.hands, me));

  // Count the cards we could play on our next turn. The small weight means it only breaks close calls.
  const hand = after.hands[me];
  const playableNext = hand.filter((c) =>
    canPlay(c, hand, after.discardPile.at(-1), after.currentColor,after),
  ).length;
  score += playableNext;
  if(card.type==="flip"){
    // Evaluate only the next seat's already visible reverse faces.
    const rival=before.hands[after.currentPlayer].map(c=>c.back)
    const replies=rival.filter(c=>canPlay(c,rival,card.back,after.currentColor)).length
    if(!replies)score+=10
    else if(rival.length===1)score-=80
    else score-=replies*2
  }

  return score;
}

// HARD: tries every legal move (and every colour for wilds) through the real
// game engine, then keeps the move with the best score.
function chooseHard(state, options) {
  const me = state.currentPlayer;
  let best = null;

  for (const card of options) {
    const colours = isWild(card) ? COLORS : [null];
    for (const colour of colours) {
      const after = playCard(state, card.id, colour);
      const score = scoreHard(state, after, me, card);
      if (best === null || score > best.score) {
        best = { cardId: card.id, colour, score };
      }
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
const CHOOSERS = {adaptive,master:chooseMaster,aggressive:personality("aggressive"),defensive:personality("defensive"),strategic:personality("strategic"),random:(s,o)=>pickRandom([chooseEasy,chooseHard,chooseMedium])(s,o),expert:(s,o)=>o.some(c=>c.type==="swap")&&s.hands[s.currentPlayer].length<4&&o.some(c=>c.type!=="swap")?chooseHard(s,o.filter(c=>c.type!=="swap")):chooseHard(s,o), easy: chooseEasy, medium: chooseMedium, hard: chooseHard };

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

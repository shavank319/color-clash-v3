import {normalizeRules} from "./rules.js";
import {extraFlipDeck,openingDeck,turnOver,attacks} from "./modes.js";
import { shuffle } from "./deck.js";
import { dealGame } from "./deal.js";
import { drawCards } from "./draw.js";

export const TURN_DURATION_MS = 15_000;

// Only public action metadata: never include drawn cards or hidden hands.
function event(state, kind, details = {}) {
  return { id: (state.lastEvent?.id ?? -1) + 1, kind, ...details };
}

const COLORS = ["red", "yellow", "green", "blue"];

// "Player 1", "Player 2", and so on. Index 0 is the first player.
export function playerName(index) {
  return `Player ${index + 1}`;
}

// A short description for messages, such as "Red 7" or "Wild Draw Four".
export function describeCard(card) {
  const labelFor={flip:"Flip",swap:"Swap",eclipse:"Eclipse"}
  if (card.type === "wild") return "Wild";
  if (card.type === "wild4") return "Wild Draw Four";
  const name = card.color.charAt(0).toUpperCase() + card.color.slice(1);
  const label = card.type === "reverse" ? "Reverse" : labelFor[card.type]||card.value;
  return `${name} ${label}`;
}

// Checks whether a card can be played. It matches if it has the current colour
// or the same number or symbol as the top card. Wilds are always allowed,
// except Wild Draw Four when the hand has a card of the current colour.
export function canPlay(card, hand, topCard, currentColor, state={}) {
  if(state.debt)return card.type==="shield" || !!attacks[card.type] || (state.mode==="Chaos" && card.type==="reverse" && !state.usedCounter?.includes(state.currentPlayer));
  if(state.limit && card.type==="wild4")return true;
  if (card.type === "wild") return true;
  if (card.type === "wild4") return !hand.some((c) => c.color === currentColor);
  if(state.mode==="Color Lock")return card.color===currentColor;
  return card.color === currentColor || card.value === topCard.value;
}

// The seat that is `steps` places away from the current player, in the current direction.
function seatAfter(state, steps = 1) {
  const n = state.numPlayers;
  let i=state.currentPlayer;
  while(steps>0){
    i=(i+state.direction+n)%n;
    if(!state.out?.includes(i))steps--;
  }
  return i;
}

// Moves play on by `steps` seats.
function endTurn(state, steps = 1) {
  return { ...state, currentPlayer: seatAfter(state, steps) };
}

// Gives `count` cards from the draw pile to one player.
function giveCards(state, playerIndex, count) {
  const result = drawCards(state.drawPile, state.discardPile, count);
  if(state.mode==="Dimension Flip" && result.drawn.length<count){
    const more=drawCards(extraFlipDeck(state,result.drawn,result.discardPile),result.discardPile,count-result.drawn.length)
    result.drawn.push(...more.drawn)
    result.drawPile=more.drawPile
  }
  const hands = state.hands.map((hand, i) =>
    i === playerIndex ? [...hand, ...result.drawn] : hand,
  );
  return {
    ...state,
    hands,
    drawPile: result.drawPile,
    discardPile: result.discardPile,
  };
}

// Declare UNO in advance with two cards, or while an unchallenged one-card
// warning is active. Any other player may catch the omission until the next move.
export function callUno(state, player) {
  if (state.winner !== null || !state.hands[player] || state.out?.includes(player)) return state;
  if (state.unoPending === player && state.hands[player].length === 1) {
    return { ...state, unoPending: null, lastEvent: event(state, "uno", {actor:player}), lastAction: `${playerName(player)} called UNO!` };
  }
  if (state.currentPlayer === player && state.hands[player].length === 2 && state.unoCalledBy !== player) {
    return { ...state, unoCalledBy: player, lastEvent: event(state, "uno", {actor:player}), lastAction: `${playerName(player)} called UNO!` };
  }
  return state;
}

export function catchUno(state, player) {
  const offender = state.unoPending;
  if (state.winner !== null || offender == null || offender === player || !state.hands[player] || state.out?.includes(player)) return state;
  if(state.rules?.unoPenalty===false)return {...state,unoPending:null,lastEvent:event(state,"catch",{actor:player,target:offender,amount:0}),lastAction:"One-card reminder."};
  const before = state.hands[offender].length;
  const next = giveCards(state, offender, 2);
  const drawn = next.hands[offender].length - before;
  return {
    ...next, unoPending: null,
    lastEvent: event(state, "catch", {actor:player,target:offender,amount:drawn}),
    lastAction: `${playerName(player)} caught ${playerName(offender)} without calling UNO. ${playerName(offender)} draws ${drawn}.`,
  };
}

// Applies what a played card does, then moves the turn on.
// Returns the new state and a note for the status message.
function applyEffect(state, card) {
  if(state.mode==="Chaos" && state.debt && card.type==="reverse"){
    const counter={...state,direction:-state.direction,usedCounter:[...(state.usedCounter||[]),state.currentPlayer]}
    return {state:endTurn(counter),note:"Counter! The stack reverses."}
  }
  if((state.limit||state.rules?.stack) && attacks[card.type]){
    const debt=state.debt+attacks[card.type];
    return {state:endTurn({...state,debt,usedCounter:state.debt?state.usedCounter||[]:[]}),note:"Stack an attack or draw "+debt+"."};
  }
  if(card.type==="shield")return {state:endTurn({...state,debt:0,usedCounter:[]}),note:"Shield clears the pending attack."};
  if(card.type==="pulse")return {state:endTurn(state,state.numPlayers),note:"Pulse grants a second turn."};
  if(card.type==="mystery"){
    const effect=(card.id+state.turnNumber)%3
    if(effect===0)return {state:endTurn(state,2),note:"Mystery skips the next player."}
    if(effect===1)return {state:endTurn({...state,direction:-state.direction},state.numPlayers===2?2:1),note:"Mystery reverses the table."}
    return {state:endTurn(giveCards(state,seatAfter(state),2),2),note:"Mystery draws two and skips."}
  }
  if(card.type==="flip")return {state:endTurn(turnOver(state)),note:state.dark?"Light restored.":"Shadow activated."};
  if(card.type==="eclipse")return {state:endTurn(state,state.numPlayers),note:"Eclipse! Play again."};
  if(card.type==="shadow")return {state:endTurn(giveCards(state,seatAfter(state),3),2),note:"Draw three and skip."};
  if(card.type==="swap"){
    const a=state.currentPlayer,b=seatAfter(state),hands=state.hands.slice();
    [hands[a],hands[b]]=[hands[b],hands[a]];
    return {state:endTurn({...state,hands,unoPending:state.unoPending===a?b:null}),note:"Hands exchanged with "+playerName(b)+"."};
  }
  switch (card.type) {
    case "skip": {
      const skipped = seatAfter(state, 1);
      return {
        state: endTurn(state, 2),
        note: `${playerName(skipped)} is skipped.`,
      };
    }
    case "reverse": {
      const flipped = { ...state, direction: -state.direction };
      if (state.numPlayers - (state.out?.length||0) === 2) {
        return {
          state: endTurn(flipped, 2),
          note: "Reverse acts as Skip with two players.",
        };
      }
      return { state: endTurn(flipped, 1), note: "Play direction reversed." };
    }
    case "draw2": {
      const victim = seatAfter(state, 1);
      const drawn = giveCards(state, victim, 2);
      return {
        state: endTurn(drawn, 2),
        note: `${playerName(victim)} draws ${drawn.hands[victim].length - state.hands[victim].length} and is skipped.`,
      };
    }
    case "wild4": {
      const victim = seatAfter(state, 1);
      const drawn = giveCards(state, victim, 4);
      return {
        state: endTurn(drawn, 2),
        note: `${playerName(victim)} draws ${drawn.hands[victim].length - state.hands[victim].length} and is skipped.`,
      };
    }
    default:
      return { state: endTurn(state, 1), note: "" };
  }
}

// Plays a card from the current player's hand. Wilds need a chosen colour.
// Returns the same state if the move isn't allowed.
export function playCard(state, cardId, chosenColor = null) {
  if (state.winner !== null) return state;

  const player = state.currentPlayer;
  const hand = state.hands[player];
  const card = hand.find((c) => c.id === cardId);
  const top = state.discardPile[state.discardPile.length - 1];

  if (!card || !canPlay(card, hand, top, state.currentColor,state)) return state;

  const isWild = card.type === "wild" || card.type === "wild4";
  if (isWild && !COLORS.includes(chosenColor)) return state;

  const newHand = hand.filter((c) => c.id !== cardId);
  const hands = state.hands.map((h, i) => (i === player ? newHand : h));
  let played = {
    ...state,
    hands,
    turnNumber: (state.turnNumber ?? 0) + 1,
    discardPile: [...state.discardPile, card],
    currentColor: isWild ? chosenColor : card.color,
    unoPending: newHand.length === 1 && state.unoCalledBy !== player ? player : null,
    unoCalledBy: null,
  };

  // Variant-specific public state derives only from validated moves.
  const turn=played.turnNumber, number=card.type==="number"?Number(card.value):null;
  let extra=false, variantNote="", power=null;
  if(state.mode==="Blitz Rush"){
    played.plays=(state.plays||0)+1;extra=played.plays%3===0;variantNote=extra?"Rush bonus turn!":"";if(extra)power="rush";
  }
  if(state.mode==="Twin Trouble"&&number!==null&&top.type==="number"&&top.value===card.value){extra=true;variantNote="Twin bonus turn!";power="twin"}
  if(state.mode==="Energy Battle"&&number!==null){
    played.energy=[...(state.energy||Array(state.numPlayers).fill(0))];played.energy[player]+=number;
    if(played.energy[player]>=15){played.energy[player]-=15;extra=true;variantNote="Energy bonus turn!";power="energy"}
  }
  if(state.mode==="King of Colors"){
    played.crowns=[...(state.crowns||Array(state.numPlayers).fill(0))];
    const king=COLORS[Math.floor((state.turnNumber||0)/3)%4];
    if(card.color===king){played.crowns[player]++;power="crown";}
    if(played.crowns[player]>=5)return {...played,winner:player,lastEvent:event(state,"play",{actor:player,card,power:"crown"}),lastAction:playerName(player)+" earned five crowns and wins!"};
  }
  if(state.mode==="Reverse Reality"&&number!==null&&number%2===0){played.direction=-played.direction;variantNote="Reality reverses!";power="reality"}
  if(state.mode==="Card Fusion"&&number!==null&&top.type==="number"&&top.value===card.value&&top.color!==card.color){played=giveCards(played,seatAfter(played),1);variantNote="Fusion draws one onto the next player.";power="fusion"}
  if(state.mode==="Team Clash"&&number===2){variantNote="Team relay!";power="relay"}
  const affectsNext=["skip","draw2","wild4","shadow","surge","blast","nova","mystery"].includes(card.type)
    || (card.type==="reverse" && state.numPlayers-(state.out?.length||0)===2&&!state.debt)
    || (state.mode==="Mystery Storm"&&number===7)
    || (state.mode==="Card Fusion"&&number!==null&&top.type==="number"&&top.value===card.value&&top.color!==card.color);
  const target=affectsNext?seatAfter(state,1):null;
  const publicPlay = (result,includePower=true) => event(state, card.type === "number" ? "play" : card.type, {
    actor: player, card, target, color: played.currentColor,
    ...(power&&includePower?{power}:{}),
    amount: target !== null ? Math.max(0,result.hands[target].length - state.hands[target].length) : 0,
    uno: newHand.length === 1 && state.unoCalledBy === player,
  });
  if(newHand.length===0 && ["Survival","Battle Royale"].includes(state.mode)){
    // No instant wins. Resolve a finishing attack first, then hit all rivals.
    let wave=giveCards({...played,debt:0,usedCounter:[],unoPending:null,out:[...state.out]},player,3)
    const targetSeat=seatAfter(played)
    const bonus=(state.debt||0)+(attacks[card.type]||0)
    const knocked=[]
    for(let i=0;i<state.numPlayers;i++){
      if(i===player||wave.out.includes(i))continue
      const hit=(state.mode==="Battle Royale"?Math.min(8,4+(state.waves||0)):4)+(i===targetSeat?bonus:0)
      wave=giveCards(wave,i,Math.min(hit,wave.limit-wave.hands[i].length))
      if(wave.hands[i].length>=wave.limit){
        wave.drawPile=shuffle([...wave.drawPile,...wave.hands[i]])
        wave.hands[i]=[]
        wave.out.push(i)
        knocked.push(playerName(i))
      }
    }
    const result=endTurn({...wave,waves:(state.waves||0)+1})
    if(wave.out.length===state.numPlayers-1)result.winner=player
    return {...result,lastEvent:{...publicPlay(result),kind:"wave",target:null,amount:0},
      lastAction:playerName(player)+" launches a wave and refills to 3."+(knocked.length?" Out: "+knocked.join(", ")+".":"")}
  }
  if (newHand.length === 0) {
    const amount=attacks[card.type] || (card.type==="shadow"?3:0);
    const result=amount?giveCards({...played,debt:0,usedCounter:[]},seatAfter(played),amount+(state.debt||0)):played;
    return {
      ...result,
      lastEvent: publicPlay(result,false),
      winner: player,
      lastAction: `${playerName(player)} played ${describeCard(card)} and wins!`,
    };
  }

  let {state:next,note}=applyEffect(played,card);
  if(state.mode==="Mystery Storm"&&number===7){
    power="storm";const effect=turn%3;
    if(effect===0){next=endTurn(played,2);note="Storm skips!"}
    if(effect===1){next=endTurn({...played,direction:-played.direction},state.numPlayers===2?2:1);note="Storm reverses!"}
    if(effect===2){next=endTurn(giveCards(played,seatAfter(played),2),2);note="Storm draws two!"}
  }
  if(state.mode==="Team Clash"&&number===2)next=endTurn(played,2);
  if(extra)next={...next,currentPlayer:player};
  note=[note,variantNote].filter(Boolean).join(" ");
  return {
    ...next,
    lastEvent: publicPlay(next),
    lastAction: [`${playerName(player)} played ${describeCard(card)}.`, note]
      .filter(Boolean)
      .join(" "),
  };
}

// The current player draws one card. Drawing ends their turn.
export function drawForCurrentPlayer(state) {
  if (state.winner !== null) return state;

  const player = state.currentPlayer;
  const drawn = giveCards(state, player, state.limit?Math.min(state.debt||1,state.limit-state.hands[player].length):state.debt||state.rules?.drawCount||1);
  if(state.limit){
    const count=drawn.hands[player].length;
    const lost=count>=state.limit;
    const out=lost?[...state.out,player]:state.out;
    const next=endTurn({...drawn,out,debt:0,usedCounter:[],unoPending:null,unoCalledBy:null});
    if(lost){
      next.drawPile=shuffle([...next.drawPile,...next.hands[player]]);
      next.hands[player]=[];
      if(out.length===state.numPlayers-1)next.winner=next.currentPlayer;
    }
    const amount=count-state.hands[player].length;
    return {...next,turnNumber:state.turnNumber+1,lastEvent:event(state,"draw",{actor:player,target:player,amount}),
      lastAction:playerName(player)+" drew "+amount+(lost?" and was knocked out!":".")};
  }
  return {
    ...endTurn(drawn, 1),debt:0,usedCounter:[],
    ...(state.mode==="Color Lock"?{currentColor:COLORS[(COLORS.indexOf(state.currentColor)+1)%COLORS.length]}:{}),
    lastEvent: event(state, "draw", {actor:player,target:player,amount:drawn.hands[player].length-state.hands[player].length,...(state.mode==="Color Lock"?{power:"lock"}:{})}),
    turnNumber: (state.turnNumber ?? 0) + 1,
    unoPending: null,
    unoCalledBy: null,
    lastAction: drawn.hands[player].length === state.hands[player].length
      ? `${playerName(player)} cannot draw; the pile is empty. Turn passed.`
      : `${playerName(player)} drew ${drawn.hands[player].length-state.hands[player].length} card(s).`,
  };
}

// Expiration follows the ordinary draw-and-pass rule, even if the pile is empty.
export function expireTurn(state) {
  const next = drawForCurrentPlayer(state.mode==="Hardcore"&&state.winner===null?giveCards(state,state.currentPlayer,1):state);
  if (next === state) return state;
  return { ...next, lastEvent: {...next.lastEvent,...(next.lastEvent.power?{power:null}:{}),kind:"timeout",amount:state.mode==="Hardcore"?next.hands[state.currentPlayer].length-state.hands[state.currentPlayer].length:next.lastEvent.amount}, lastAction: state.mode==="Hardcore"?`${playerName(state.currentPlayer)} ran out of time and drew ${next.hands[state.currentPlayer].length-state.hands[state.currentPlayer].length} card(s).`:`${playerName(state.currentPlayer)} ran out of time! ${next.lastAction}` };
}

// Starts a new game: deals the hands, then applies the first card's effect.
export function createGame(numPlayers, size=7, mode="Classic",custom={},starter=0) {
  if(![5,7,9].includes(size))throw new RangeError("Choose 5, 7 or 9 cards");
  if (!Number.isInteger(numPlayers) || numPlayers < 2 || numPlayers > 10) {
    throw new RangeError("Color Clash supports 2–10 players.");
  }
  if(!Number.isInteger(starter)||starter<0||starter>=numPlayers)throw new RangeError("Invalid starting seat");
  const {pool,first,top,type}=openingDeck(mode)
  let deal
  if(first){
    const hands=Array.from({length:numPlayers},(_,i)=>[i===starter?first:pool.splice(pool.findIndex(c=>c.type===type),1)[0]])
    for(let j=1;j<size;j++)for(const hand of hands)hand.push(pool.pop())
    deal={hands,drawPile:pool,discardPile:[top]}
  }else deal=dealGame(pool,numPlayers,size)
  const {hands,drawPile,discardPile}=deal
  const start = discardPile[discardPile.length - 1];

  const base = {
    mode,energy:Array(numPlayers).fill(0),crowns:Array(numPlayers).fill(0),plays:0,waves:0,rules:normalizeRules(custom,mode),dark:false,out:[],debt:0,usedCounter:[],limit:mode==="Survival"?12:mode==="Battle Royale"?15:mode==="Chaos"?18:0,
    numPlayers,
    hands,
    drawPile,
    discardPile,
    starter,
    currentPlayer: (starter + numPlayers - 1)%numPlayers,
    turnNumber: 0,
    lastEvent: {id:0,kind:"start"},
    direction: 1,
    currentColor: start.color,
    winner: null,
    lastAction: "",
    unoPending: null,
    unoCalledBy: null,
  };

  const { state, note } = ["flip","swap","blast","nova"].includes(start.type)?{state:endTurn(base),note:""}:applyEffect(base, start);
  return {
    ...state,
    lastAction: ({"Dimension Flip":"Play the first ↻ card to switch to Shadow.",Chaos:"Play +5 to start a stack. Counter or collect it.",Survival:"Play +2 to attack. Last player standing wins."})[mode]||["Game started.", note].filter(Boolean).join(" "),
  };
}

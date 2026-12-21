import test from "node:test";
import assert from "node:assert/strict";
import { buildDeck } from "../src/game/deck.js";
import { createGame, canPlay, playCard, drawForCurrentPlayer, callUno, catchUno, expireTurn, TURN_DURATION_MS } from "../src/game/engine.js";
import { drawCards } from "../src/game/draw.js";
import { takeAiTurn } from "../src/game/ai.js";

let id = 1000;
const card = (color, value, type = "number") => ({ id: id++, color, value, type });
const num = (color, value) => card(color, String(value));
const makeState = (hands, top = num("red", 7), drawPile = Array.from({length: 12}, (_, n) => num("green", n % 10))) => ({
  numPlayers: hands.length, hands, discardPile: [top], drawPile,
  currentPlayer: 0, direction: 1, currentColor: top.color, winner: null,
  unoCalledBy: null, unoPending: null, lastAction: "",
});

test("108 unique cards; games support 2–10 seats; conserve deck", () => {
  const deck = buildDeck();
  assert.equal(deck.length, 108);
  assert.equal(new Set(deck.map(c => c.id)).size, 108);
  for (let n = 2; n <= 10; n++) {
    const g = createGame(n);
    const all = [...g.hands.flat(), ...g.drawPile, ...g.discardPile];
    assert.equal(g.hands.length, n);
    assert.ok(g.hands.every(h => h.length >= 7));
    assert.equal(all.length, 108);
    assert.equal(new Set(all.map(c => c.id)).size, 108);
    assert.notEqual(g.discardPile.at(-1).color, "black");
  }
  assert.throws(() => createGame(1), RangeError);
  assert.throws(() => createGame(11), RangeError);
});

test("match color/number; reject invalid or unowned card", () => {
  const red = num("red", 3), blue = num("blue", 7), green = num("green", 2);
  const g = makeState([[red, blue, green], [num("yellow", 2)]]);
  assert.equal(canPlay(red, g.hands[0], g.discardPile[0], "red"), true);
  assert.equal(canPlay(blue, g.hands[0], g.discardPile[0], "red"), true);
  assert.equal(playCard(g, green.id), g);
  assert.equal(playCard(g, -1), g);
  const next = playCard(g, blue.id);
  assert.equal(next.currentColor, "blue");
  assert.equal(next.currentPlayer, 1);
  assert.equal(next.hands[0].length, 2);
});

test("Skip and Reverse retain the turn in a two-player match", () => {
  for (const [value, type] of [["Skip","skip"],["Rev","reverse"]]) {
    const special = card("red", value, type);
    const state = makeState([[special, num("red", 4)], [num("blue", 4)]]);
    const next = playCard(state, special.id);
    assert.equal(next.currentPlayer, 0);
  }
});

test("Reverse changes direction in a three-player game", () => {
  const c = card("red", "Rev", "reverse");
  const g = makeState([[c, num("blue", 1)], [num("green", 3)], [num("yellow", 2)]]);
  const n = playCard(g,c.id);
  assert.equal(n.direction, -1);
  assert.equal(n.currentPlayer, 2);
});

test("Draw Two adds two cards and skips target", () => {
  const c = card("red","+2","draw2");
  const g = makeState([[c, num("blue", 4)], [num("blue", 3)], [num("green", 2)]]);
  const n = playCard(g,c.id);
  assert.equal(n.hands[1].length, 3);
  assert.equal(n.currentPlayer, 2);
});

test("Wild requires valid chosen color", () => {
  const c = card("black","W","wild");
  const g = makeState([[c,num("red",1)],[num("blue",1)]]);
  assert.equal(playCard(g,c.id,"purple"),g);
  assert.equal(playCard(g,c.id),g);
  const n = playCard(g,c.id,"green");
  assert.equal(n.currentColor,"green");
  assert.equal(n.currentPlayer,1);
});

test("Draw Four forbidden with matching color and otherwise draws four", () => {
  const c = card("black","+4","wild4");
  const g = makeState([[c,num("red",2)],[num("green",2)]]);
  assert.equal(playCard(g,c.id,"green"),g);
  const g2 = makeState([[c,num("blue",2)],[num("green",2)]]);
  const n = playCard(g2,c.id,"blue");
  assert.equal(n.hands[1].length,5);
  assert.equal(n.currentPlayer,0);
});

test("Draw adds one and advances turn", () => {
  const g = makeState([[num("blue",4)],[num("green",4)]]);
  const n = drawForCurrentPlayer(g);
  assert.equal(n.hands[0].length,2);
  assert.equal(n.currentPlayer,1);
});

test("Draw pile recycling preserves the discard top", () => {
  const a = num("blue", 2), b = num("red", 4);
  const out = drawCards([], [a,b], 1);
  assert.deepEqual(out.drawn, [a]);
  assert.deepEqual(out.discardPile, [b]);
});

test("Empty draw pile and no recyclable cards passes turn truthfully", () => {
  const g = makeState([[num("blue",4)],[num("green",4)]], num("red",3), []);
  const n = drawForCurrentPlayer(g);
  assert.equal(n.hands[0].length,1);
  assert.equal(n.currentPlayer,1);
  assert.match(n.lastAction, /pile is empty/);
});

test("UNO declaration prevents catch penalty after penultimate card", () => {
  const c = num("red",2);
  const g = makeState([[c,num("green",3)],[num("red",4)]]);
  const n = playCard(callUno(g,0), c.id);
  assert.equal(n.unoPending,null);
  assert.equal(catchUno(n,1), n);
});

test("Missed UNO declaration can be caught by opponent; two-card penalty", () => {
  const c = num("red",2);
  const g = makeState([[c,num("green",3)],[num("red",4)]]);
  const n = playCard(g,c.id);
  assert.equal(n.unoPending,0);
  assert.equal(catchUno(n,0),n);
  const after = catchUno(n,1);
  assert.equal(after.unoPending,null);
  assert.equal(after.hands[0].length,3);
  assert.equal(after.currentPlayer,1);
  assert.equal(catchUno(after,1),after);
});

test("UNO declaration after the play is allowed before a catch or next move", () => {
  const c = num("red",2);
  const g = makeState([[c,num("green",3)],[num("red",4)]]);
  const n = playCard(g,c.id);
  assert.equal(callUno(n,0).unoPending,null);
  assert.equal(drawForCurrentPlayer(n).unoPending,null);
});

test("Winner has zero cards; draw and card moves cannot continue", () => {
  const c = num("red",2);
  const g = makeState([[c],[num("red",4)]]);
  const n = playCard(g,c.id);
  assert.equal(n.winner,0);
  assert.equal(n.hands[0].length,0);
  assert.equal(drawForCurrentPlayer(n),n);
  assert.equal(playCard(n,g.hands[1][0].id),n);
});

test("Final Draw Two still gives the penalty", () => {
  const c = card("red","+2","draw2");
  const g = makeState([[c],[num("red",4)]]);
  const n = playCard(g,c.id);
  assert.equal(n.winner,0);
  assert.equal(n.hands[1].length,3);
});

test("Each AI difficulty completes test games with card conservation", () => {
  for (const level of ["easy","medium","hard"]) {
    for (const count of [2, 5, 10]) {
      let g = createGame(count);
      for (let turn=0; turn<4000 && g.winner === null; turn++) {
        const n = takeAiTurn(g,level);
        const all = [...n.hands.flat(),...n.drawPile,...n.discardPile];
        assert.equal(all.length,108);
        assert.equal(new Set(all.map(c => c.id)).size,108);
        assert.notEqual(n,g);
        g = n;
      }
      assert.notEqual(g.winner,null,`${level} / ${count} did not finish`);
    }
  }
});

test("turn expiration draws exactly one card and advances the turn", () => {
  assert.equal(TURN_DURATION_MS, 15000);
  const state = makeState([[num("red",2)], [num("green",3)]]);
  const next = expireTurn(state);
  assert.equal(next.hands[0].length, state.hands[0].length + 1);
  assert.equal(next.currentPlayer, 1);
  assert.equal(next.turnNumber, 1);
  assert.match(next.lastAction, /ran out of time/);
  assert.equal(expireTurn({...state, winner: 0}).winner, 0);
  const empty = expireTurn({...state, drawPile: []});
  assert.equal(empty.hands[0].length, 1);
  assert.equal(empty.currentPlayer, 1);
  assert.match(empty.lastAction, /pile is empty/);
});

test("new turns are uniquely numbered even after Skip; UNO does not start a new turn", () => {
  const skip = card("red", "Skip", "skip");
  const state = {...makeState([[skip, num("red",9)], [num("green",2)]]), turnNumber: 7};
  const called = callUno(state, 0);
  assert.equal(called.turnNumber, 7);
  const next = playCard(called, skip.id);
  assert.equal(next.currentPlayer, 0);
  assert.equal(next.turnNumber, 8);
  assert.equal(drawForCurrentPlayer(next).turnNumber, 9);
  assert.equal(createGame(2).turnNumber, 0);
});

test("public feedback events identify actual played card and penalty without leaking hidden cards",()=>{
  const c=card("black","+4","wild4");
  const state=makeState([[c,num("blue",4)],[num("green",3)],[num("yellow",9)]]);
  const next=playCard(state,c.id,"red");
  assert.deepEqual(next.lastEvent,{id:0,kind:"wild4",actor:0,card:c,target:1,color:"red",amount:4,uno:false});
  const drawn=drawForCurrentPlayer(next);
  assert.deepEqual(drawn.lastEvent,{id:1,kind:"draw",actor:2,target:2,amount:1});
  const timeout=expireTurn(drawn);
  assert.equal(timeout.lastEvent.kind,"timeout");
  assert.equal(timeout.lastEvent.id,2);
  assert.ok(!("card" in timeout.lastEvent));
});
test("UNO events are unique, do not advance turn, and final-card feedback is preserved",()=>{
  const c=num("red",2), d=num("red",9);
  const state={...makeState([[c,d],[num("red",1)]]),turnNumber:4};
  const called=callUno(state,0);
  assert.equal(called.lastEvent.kind,"uno");
  assert.equal(called.turnNumber,4);
  const next=playCard(called,c.id);
  assert.equal(next.lastEvent.uno,true);
  assert.equal(next.lastEvent.id,called.lastEvent.id+1);
  const final=playCard({...next,currentPlayer:0},d.id);
  assert.equal(final.winner,0);assert.equal(final.lastEvent.card.id,d.id);
});

import {createServer} from "vite";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import assert from "node:assert/strict";
const storage=new Map();
globalThis.localStorage={getItem:key=>storage.get(key)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
globalThis.Audio=class { play(){return Promise.resolve()} };
globalThis.location={search:""};
const vite=await createServer({server:{middlewareMode:true},appType:"custom"});
try{
 const App=(await vite.ssrLoadModule("/src/App.jsx")).default;
 const {GameBoard,TurnClock,Settings}=await vite.ssrLoadModule("/src/components/Arcade.jsx");
 const {createGame}=await vite.ssrLoadModule("/src/game/engine.js");
 const guest=renderToStaticMarkup(React.createElement(App));
 assert.match(guest,/Start a Chat &amp; Voice room/);assert.match(guest,/Enter Color Clash/);assert.doesNotMatch(guest,/Choose your mode|Choose rules/);
 location.protocol="file:"
 for(const initialMode of ["Dimension Flip","Chaos","Survival"]){
  const direct=renderToStaticMarkup(React.createElement(App,{initialMode,initialCount:3}))
  assert.ok(direct.includes("Play "+initialMode+" →"))
  assert.ok(!direct.includes("Create online room"));assert.match(direct,/Open multiplayer/);assert.match(direct,/Start-Color-Clash.cmd/)
 }
 location.protocol="http:"
 storage.set("guestName","Test");
 const setup=renderToStaticMarkup(React.createElement(App));
 assert.match(setup,/Start chat room/);assert.match(setup,/Number of players/);assert.doesNotMatch(setup,/Choose your mode|Start solo match/);
 for(let initialCount=2;initialCount<=10;initialCount++){
   const html=renderToStaticMarkup(React.createElement(App,{initialCount}));
   assert.ok(html.indexOf("Choose your mode")>html.indexOf("Number of players"))
   assert.equal((html.match(/Choose your mode/g)||[]).length,1)
   assert.equal((html.match(/aria-label="Player [0-9]+ type"/g)||[]).length,initialCount)
   for(const m of ["Classic","Dimension Flip","Chaos","Survival"])assert.ok(html.includes("value=\""+m+"\""))
 }
 const menu=renderToStaticMarkup(React.createElement(App,{initialCount:3}));
 assert.match(menu,/aria-label="Game mode"/);
 assert.doesNotMatch(menu,/class="variants"/);
 const modeSelect=(await vite.ssrLoadModule("/src/components/Modes.jsx")).default;
 const modeMarkup=renderToStaticMarkup(React.createElement(modeSelect,{mode:"Chaos",change:()=>{}}));
 assert.match(modeMarkup,/Card powers/);assert.match(modeMarkup,/Nova/);assert.match(modeMarkup,/value="Card Fusion"/);
 assert.match(menu,/Start solo match/);assert.match(menu,/Create online room/);assert.match(menu,/Player 1 type/);
 const game=createGame(10);
 const noop=()=>{};
 const props={deadline:Date.now()+15000,names:game.hands.map((_,i)=>`Player ${i+1}`),counts:game.hands.map(h=>h.length),bots:[],current:game.currentPlayer,seat:game.currentPlayer,winner:null,top:game.discardPile.at(-1),currentColor:game.currentColor,drawCount:game.drawPile.length,direction:game.direction,status:"Your turn",lastAction:game.lastAction,history:[game.lastAction],hand:game.hands[game.currentPlayer],canInteract:true,onCard:noop,onDraw:noop,canCall:false,onCall:noop,canCatch:false,onCatch:noop,selected:null,onChoose:noop,onCancel:noop,onReplay:noop,onExit:noop,heading:"Your hand"};
 const board=renderToStaticMarkup(React.createElement(GameBoard,props));
 assert.equal((board.match(/class="seat /g)||[]).length,10);assert.match(board,/Draw a card/);assert.match(board,/Match activity/);assert.match(board,/15 seconds left this turn/);
 for(const mode of ["Classic","Dimension Flip","Chaos","Survival"]){
   assert.ok(menu.includes(mode))
   const g=createGame(3,7,mode)
   const html=renderToStaticMarkup(React.createElement(GameBoard,{...props,rules:g,names:props.names.slice(0,3),counts:g.hands.map(h=>h.length),seat:g.currentPlayer,current:g.currentPlayer,canInteract:true,hand:g.hands[g.currentPlayer],top:g.discardPile.at(-1),currentColor:g.currentColor}))
   assert.ok(html.includes(mode))
   if(mode==="Dimension Flip"){
     assert.equal((html.match(/class="reverse-face /g)||[]).length,14)
     assert.equal((html.match(/class="inner-back /g)||[]).length,7)
     assert.ok(html.includes("Outlined cards match"))
     assert.ok(html.includes("Shadow · Opponents"))
   }else assert.ok(!html.includes("reverse-player"))
 }
 const big=createGame(10,9,"Dimension Flip")
 const large=renderToStaticMarkup(React.createElement(GameBoard,{...props,rules:big,seat:0,current:0,canInteract:true,hand:big.hands[0],top:big.discardPile.at(-1),currentColor:big.currentColor}))
 assert.equal((large.match(/class="reverse-face /g)||[]).length,81)
 const giant=renderToStaticMarkup(React.createElement(GameBoard,{...props,hand:Array.from({length:107},(_,id)=>({id,type:"number",color:props.currentColor,value:"2"}))}));
 assert.match(giant,/107 cards/);assert.match(giant,/Page 1 of 9/);assert.match(giant,/Find playable/);assert.equal((giant.match(/data-card-id=/g)||[]).length,12);
 const warning=renderToStaticMarkup(React.createElement(TurnClock,{deadline:Date.now()+4500}));
 assert.match(warning,/clock-danger/);assert.match(warning,/5 seconds left this turn/);
 const settings=renderToStaticMarkup(React.createElement(Settings,{prefs:{sound:true,sfxVolume:.65,music:false,musicVolume:.24,motion:true,theme:"midnight"},setPrefs:noop,onClose:noop,sound:noop}));
 assert.match(settings,/Effects volume/);assert.match(settings,/Music volume/);assert.match(settings,/Preview sound/);
 const event={id:1,kind:"wild4",actor:0,target:1,amount:4,card:{id:99,color:"black",value:"+4",type:"wild4"}};
 const special=renderToStaticMarkup(React.createElement(GameBoard,{...props,event}));
 assert.match(special,/burst-wild4/);assert.match(special,/seat-callout effect-wild4/);
 const reduced=renderToStaticMarkup(React.createElement(GameBoard,{...props,event,motion:false}));
 assert.doesNotMatch(reduced,/action-burst/);assert.doesNotMatch(reduced,/seat-callout/);
 const win=renderToStaticMarkup(React.createElement(GameBoard,{...props,winner:0,hand:[],counts:[0,...props.counts.slice(1)],isYouWinner:true}));
 assert.match(win,/You win!/);assert.match(win,/Play again/);assert.doesNotMatch(win,/role="timer"/);
 const lowFX=renderToStaticMarkup(React.createElement(GameBoard,{...props,event,quality:"low"}));
 assert.doesNotMatch(lowFX,/action-burst|seat-callout/);assert.match(lowFX,/data-fx="off"/);
 const defeat=renderToStaticMarkup(React.createElement(GameBoard,{...props,winner:1,resultPerspective:"player",isYouWinner:false}));
 assert.match(defeat,/result-loss/);assert.match(defeat,/Better luck next time/);assert.doesNotMatch(defeat,/class="confetti"/);
 const bonus=renderToStaticMarkup(React.createElement(GameBoard,{...props,event:{id:2,kind:"play",power:"fusion"},quality:"medium"}));
 assert.match(bonus,/burst-fusion/);assert.match(bonus,/CARD FUSION/);
 const online=(await vite.ssrLoadModule("/src/online/OnlineLobby.jsx")).default;
 const {onlineDestination}=await vite.ssrLoadModule("/src/online/OnlineLobby.jsx")
 const legacy="https://color-clash-v3-online-uapq.onrender.com/online"
 const current="https://color-clash-v3-online.onrender.com/online"
 const invite="?mode=join&code=ABCD"
 assert.equal(onlineDestination(new URL(legacy+invite+"&key=private")),current+invite)
 assert.equal(onlineDestination(new URL(legacy+"#join-friend")),current+"#join-friend")
 assert.equal(onlineDestination(new URL(legacy+"?mode=create&deck=Dimension+Flip")),current+"?mode=create&deck=Dimension+Flip")
 assert.equal(onlineDestination(new URL(current+invite)),null)
 assert.equal(onlineDestination(new URL("http://localhost:3012/online")),null)
 const Comms=(await vite.ssrLoadModule("/src/online/RoomComms.jsx")).default;
 const room={code:"TEST",players:[]}
 const panel=renderToStaticMarkup(React.createElement(Comms,{room}))
 assert.match(panel,/Message players/);assert.match(panel,/Join voice call/);assert.match(panel,/Room chat/)
 const bar=renderToStaticMarkup(React.createElement(Comms,{room,inMatch:true}))
 assert.match(bar,/Chat/);assert.match(bar,/Voice call/);assert.doesNotMatch(bar,/Message players/)
 const table=renderToStaticMarkup(React.createElement(GameBoard,{...props,commsRef:()=>{}}))
 assert.match(table,/hand-panel"><div class="match-talk".*Cards in hand/s)
 assert.doesNotMatch(board,/match-talk/)
 const lobby=renderToStaticMarkup(React.createElement(online));
 assert.match(lobby,/Create room/);assert.match(lobby,/Join room/);
 location.search=invite
 const invitation=renderToStaticMarkup(React.createElement(online))
 assert.match(invitation,/Join a friend[\s\S]*Player name[\s\S]*value="ABCD"/)
 console.log("PASS: multiplayer alias, guest invite, guest entry, menu, ten-seat board, hand actions, turn clock, warning color, audio settings, action burst, reduced-motion, victory panel, online lobby render.");
}finally{await vite.close()}

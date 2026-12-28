import {VERSION} from "./version.js"
import {validatePacket,normalizeAuth,windowLimiter,turnMatches,eventMatches} from "./request-security.js"
import {createParties} from "./parties.js"
import {passwordRecordAsync,checkPasswordAsync} from "./room-security.js"
import {roomRecovery} from "./room-recovery.js"
import {bracketManager} from "./brackets.js"
import {capture} from "./replays.js"
import {normalizeRules} from "../src/game/rules.js"
import {installComms,exitVoice,refreshVoiceRoster,mayCommunicate} from "./comms.js"
import {newCup,finishRound} from "./cup.js"
import {googleAuth} from "./google.js"
import {communityStore} from "./community.js"
import {install,db,social,identify} from "./accounts.js"
import {emotes} from "../src/game/collection.js"
import {modes,visibleBacks,modeClock,teamMode} from "../src/game/modes.js"
import {takeAiTurn} from "../src/game/ai.js"
import QRCode from "./qr/index.js"
const community=communityStore(db)
setInterval(()=>{try{community.cleanup()}catch{console.error("Message retention cleanup failed")}},3600000).unref()
const deckOf=d=>modes.includes(d?.mode)?d.mode:"Classic"
const identityOf=s=>s.data.handle?"account:"+s.data.handle:s.handshake.auth.identity
import {spawn} from "node:child_process";
import {randomUUID,randomInt} from "node:crypto";
import {serve} from "./serve.js";
import { createServer } from "http";
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { Server } from "socket.io";
import {
  createGame,
  playCard,
  drawForCurrentPlayer,
  callUno,
  catchUno,
  expireTurn,
  TURN_DURATION_MS,
} from "../src/game/engine.js";

const PORT = Number(process.env.PORT || 3012);
const HOST = process.env.LOCAL_ONLY==="1"?"127.0.0.1":"0.0.0.0";
const allowedOrigins = ([process.env.RENDER_EXTERNAL_URL,process.env.CLIENT_ORIGIN].filter(Boolean).join(",") || "http://localhost:3012,http://127.0.0.1:3012,http://localhost:5173,http://127.0.0.1:5173,http://localhost:3001,http://127.0.0.1:3001").split(",").map((s) => s.trim().replace(/\/$/,"")).filter(Boolean);
function allowedOrigin(origin) {
  return !origin || allowedOrigins.includes(origin);
}
const MAX_PLAYERS = 10;
const MAX_NAME_LENGTH = 12;
// Letters and digits without look-alikes (no O, 0, I or 1), so codes are easy to read aloud.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Every open room, keyed by its code.
const rooms = new Map();
const passwordAttempts=new Map(),passwordCreates=new Map();
const sensitiveNetwork=windowLimiter({maxKeys:4096});
const checkpoints=roomRecovery(db,process.env.ROOM_RECOVERY_KEY);
function checkpoint(room){try{checkpoints.save(room)}catch{console.error("Room checkpoint failed")}}
function forget(code){try{checkpoints.remove(code)}catch{console.error("Checkpoint removal failed")}}
const queue=new Map();
const ladder=new Map();
const ladderPath=process.env.SCORE_FILE && process.env.SCORE_FILE+".ranked";
if(ladderPath)try{for(const [id,row] of JSON.parse(readFileSync(ladderPath,"utf8")))ladder.set(id,row)}catch(e){if(e.code!=="ENOENT")throw e}
function rate(room,winner){
  if(!room.ranked||room.rated)return;
  room.rated=true;
  const ratings=room.players.map(p=>ladder.get((teamMode(room.mode)?"team:":"")+p.identity)?.rating??1000);
  room.players.forEach((p,i)=>{
    const key=teamMode(room.mode)?"team:"+p.identity:p.identity;
    const won=teamMode(room.mode)?winner%2===i%2:winner===i;
    const old=ladder.get(key)||{rating:1000,wins:0};
    const season=new Date().toISOString().slice(0,7)
    const seasonRating=old.season===season?old.seasonRating:1000
    const opponents=ratings.filter((_,j)=>j!==i&&(!teamMode(room.mode)||i%2!==j%2))
    const avg=opponents.reduce((sum,n)=>sum+n,0)/Math.max(1,opponents.length)
    const expected=1/(1+10**((avg-old.rating)/400)),games=(old.games||0)+1
    const delta=Math.round((games<=5?40:32)*(Number(won)-expected))
    ladder.set(key,{name:p.name,rating:Math.max(0,old.rating+delta),wins:old.wins+Number(won),games,season,seasonRating:Math.max(0,seasonRating+delta)});
  });
  if(ladderPath)try{writeFileSync(ladderPath+".tmp",JSON.stringify([...ladder]),{mode:0o600});renameSync(ladderPath+".tmp",ladderPath)}catch{console.error("Rank storage unavailable")}
}
function begin(room){
  room.scoreRecorded=false;room.rated=false;room.matchId=randomUUID();room.votes=new Set();
  const starter=room.game?((room.game.starter??0)+1)%room.players.length:0;
  room.replay=[];room.game=createGame(room.players.length,room.size||7,room.mode,room.rules,starter);
  sendRoomUpdate(io,room,false);afterMove(io,room,true);
}
function seatPlayer(socket,name){
  const token=randomUUID();
  socket.emit("ticket",token);
  const choice=socket.handshake.auth.avatar
  const avatar=["🐯","🦊","🐼","👾","🦉","🦁","🐳","🐸","🦄","🐙","🦋","🦖"].includes(choice)?choice:null
  const cosmetics=socket.data.handle?Object.fromEntries(db.prepare("SELECT kind,item FROM collection_equipped WHERE handle=? AND kind IN ('avatar','frame','title','badge')").all(socket.data.handle).map(r=>[r.kind,r.item])):{};
  return {id:socket.id,commsId:randomUUID(),avatar,cosmetics,name:socket.data.handle||cleanName(name),handle:socket.data.handle,token,identity:identityOf(socket)};
}
const partyManager=createParties({
 db,clubOf:h=>db.prepare("SELECT club FROM members WHERE handle=?").get(h)?.club,
 match:(a,b,mode)=>{
  if(rooms.size>=500)return {ok:false,error:"Room capacity reached."};
  const clients=[a[0],b[0],a[1],b[1]].map(h=>[...io.sockets.sockets.values()].find(s=>s.data.handle===h&&!s.data.deleted&&!community.banned(h)&&!currentRoom(s)&&!queue.has(s.id)&&!s.data.passwordBusy));
  if(clients.some(s=>!s))return {ok:false,error:"All members must be available."};
  const code=makeRoomCode(),room={code,mode,seconds:modeClock(mode),size:7,hostId:clients[0].id,players:clients.map(s=>seatPlayer(s,s.data.handle)),rules:normalizeRules({},mode),quick:true,ranked:false};
  rooms.set(code,room);for(const s of clients){s.join(code);s.data.roomCode=code}begin(room);return {ok:true,code};
 },
 mutual:(a,b)=>!!db.prepare("SELECT 1 FROM links l JOIN links r ON r.sender=l.recipient AND r.recipient=l.sender WHERE l.sender=? AND l.recipient=?").get(a,b),
 blocked:(a,b)=>!!db.prepare("SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)").get(a,b,b,a),
 online:h=>[...io.sockets.sockets.values()].some(s=>s.data.handle===h&&!s.data.deleted&&!community.banned(h)),
 launch:(handles,mode,leader)=>{
  mode=deckOf({mode});if(rooms.size>=500||handles.length<2||(teamMode(mode)&&![4,6].includes(handles.length)))return {ok:false,error:"Need 2–6 party members (4 or 6 for teams)."}
  const clients=handles.map(h=>[...io.sockets.sockets.values()].find(s=>s.data.handle===h&&!s.data.deleted&&!community.banned(h)&&!currentRoom(s)&&!queue.has(s.id)&&!s.data.passwordBusy))
  if(clients.some(s=>!s))return {ok:false,error:"All members must be online and outside rooms or queues."}
  const code=makeRoomCode(),room={code,mode,seconds:modeClock(mode),size:mode==="Hardcore"?9:7,hostId:clients[0].id,players:clients.map(s=>seatPlayer(s,s.data.handle)),rules:normalizeRules({},mode),recover:true};
  rooms.set(code,room);for(const s of clients){s.join(code);s.data.roomCode=code}sendRoomUpdate(io,room);return {ok:true,code}
 }
});
function queueFor(socket,data,ack){
  if(queue.size>=500)return reply(ack,{ok:false,error:"Queue is busy. Try again shortly."});
  if(currentRoom(socket)||queue.has(socket.id))return reply(ack,{ok:false,error:"Already in a room or queue."});
  const mode=deckOf(data),team=teamMode(mode),ranked=data?.ranked===true,identity=identityOf(socket);
  if(ranked&&!socket.data.handle&&(typeof identity!=="string"||!/^[a-f0-9]{32}$/.test(identity)))return reply(ack,{ok:false,error:"Ranked requires a browser profile."});
  const rating=id=>ladder.get(team?"team:"+id:id)?.rating??1000;
  const peers=[],seen=new Set([identity])
  for(const q of queue.values()){
    const id=identityOf(q.socket)
    if(!q.socket.connected||q.mode!==mode||q.ranked!==ranked||ranked&&(seen.has(id)||Math.abs(rating(identity)-rating(id))>100+100*Math.floor((Date.now()-q.since)/15000)))continue
    peers.push(q);seen.add(id)
    if(peers.length===(team?3:1))break
  }
  if(peers.length!==(team?3:1)){queue.set(socket.id,{mode,ranked,socket,since:Date.now(),name:cleanName(data?.name)});return reply(ack,{ok:true,waiting:true})}
  if(rooms.size>=500)return reply(ack,{ok:false,error:"Room capacity reached."})
  peers.forEach(q=>queue.delete(q.socket.id))
  const roster=[...peers,{socket,name:data?.name}],code=makeRoomCode();
  const room={code,mode,seconds:modeClock(mode),size:mode==="Hardcore"?9:7,ranked,quick:true,hostId:roster[0].socket.id,players:roster.map(q=>seatPlayer(q.socket,q.name))};
  rooms.set(code,room);
  for(const {socket:client} of roster){client.join(code);client.data.roomCode=code}
  reply(ack,{ok:true});begin(room);
}


// Optional durable leaderboard file; use a persistent disk for this path.
const scoreFile = process.env.SCORE_FILE;
const scores = new Map();
if (scoreFile) {
  try {
    const saved = JSON.parse(readFileSync(scoreFile, "utf8"));
    for (const item of saved) {
      if (typeof item.name === "string" && Number.isSafeInteger(item.wins) && item.wins > 0) {
        scores.set(item.name.toLowerCase(), item);
      }
    }
  } catch (err) {
    if (err.code !== "ENOENT") console.error("Could not read leaderboard", err.message);
  }
}

function recordResult(room) {
  if (room.game.winner === null || room.scoreRecorded) return;
  room.scoreRecorded = true;
  if(room.cup){finishRound(room);sendRoomUpdate(io,room)}
  if(room.bracket)brackets.finish(room.bracket,room.players[room.game.winner]?.handle)
  try{if(!room.botAssisted)community.record(room)}catch{console.error("Could not store account result")}
  rate(room,room.game.winner);
  if(room.botAssisted)return;
  const name = room.players[room.game.winner].name;
  const key = name.toLowerCase();
  scores.set(key, { name, wins: (scores.get(key)?.wins || 0) + 1 });
  if (scoreFile) {
    try {
      writeFileSync(scoreFile + ".tmp", JSON.stringify([...scores.values()]), { mode: 0o600 });
      renameSync(scoreFile + ".tmp", scoreFile);
    } catch (err) {
      console.error("Could not save leaderboard", err.message);
    }
  }
}


function makeRoomCode() {
  let code;
  do {
    code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    }
  } while (rooms.has(code));
  return code;
}

function cleanName(name) {
  return (
    String(typeof name==="string"?name:"")
      .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu," ")
      .trim()
      .slice(0, MAX_NAME_LENGTH) || "Player"
  );
}

function reply(ack, data) {
  if (typeof ack === "function") ack(data);
}

function permitPassword(socket,creating=false){
 const field=creating?"passwordCreateAt":"passwordAt",attempts=creating?passwordCreates:passwordAttempts;
 const now=Date.now();if(now-(socket.data[field]||0)<1000)return false;socket.data[field]=now;
 const ip=socket.handshake.address,old=attempts.get(ip);
 if(old&&now-old.start<60000&&old.count>=30)return false;
 if(!old||now-old.start>=60000){if(attempts.size>=2000)attempts.delete(attempts.keys().next().value);attempts.set(ip,{start:now,count:1})}else old.count++;
 return true
}
async function roomPassword(socket,room,value){
 if(!permitPassword(socket))return false
 socket.data.passwordBusy=true
 try{return await checkPasswordAsync(room.lock,value)}
 finally{socket.data.passwordBusy=false}
}
function passwordPending(socket,ack){if(!socket.data.passwordBusy)return false;reply(ack,{ok:false,error:"Please wait for room password verification."});return true}
function currentRoom(socket) {
  return rooms.get(socket.data.roomCode) ?? null;
}

function seatOf(room, socketId) {
  return room.players.findIndex((p) => p.id === socketId);
}

// The room information that every player in the room receives.
function roomView(room) {
  return {
    playing:!!room.game,locked:!!room.lock,recovering:!!room.recovering,rules:room.rules||{},bracket:!!room.bracket,cup:room.cup||null,mode:room.mode,seconds:room.seconds??15,size:room.size||7,listed:!!room.listed,code: room.code,ranked:!!room.ranked,quick:!!room.quick,votes:[...(room.votes||[])],
    players: room.players.map((p, seat) => ({
      id: p.id,commsId:p.commsId||p.id,registered:!!p.handle,
      seat,ready:p.ready!==false,offline:!!p.away,bot:!!p.bot,chatMuted:!!p.chatMuted,
      avatar:p.avatar,cosmetics:p.cosmetics,name: p.name,
      isHost: p.id === room.hostId,
    })),
  };
}

function sendRoomUpdate(io, room, persist=true) {
  if(persist)checkpoint(room);io.to(room.code).emit("roomUpdate", roomView(room));
}

// Replaces "Player 2" in engine messages with that seat's name.
function withNames(text, room) {
  return text.replace(/Player (\d+)/g, (match, n) => {
    const player = room.players[Number(n) - 1];
    return player ? player.name : match;
  });
}

// Dimension Flip adds outward faces for seated players. Active faces stay private,
// and the draw pile is sent only as a size, so nobody can see the cards to come.
function sharedGameView(room) {
  const game = room.game;
  return {
    recovering:!!room.recovering,customRules:game.rules,usedCounter:game.usedCounter,mode:game.mode,energy:game.energy,crowns:game.crowns,plays:game.plays,waves:game.waves,dark:game.dark,debt:game.debt,limit:game.limit,out:game.out,
    avatars:room.players.map(p=>p.avatar),names: room.players.map((p,i) => teamMode(room.mode)?(i%2?"B · ":"A · ")+p.name:p.name),
    matchId:room.matchId,stateVersion:room.stateVersion??0, ranked:!!room.ranked,
    starter:game.starter??0,
    handCounts: game.hands.map((h) => h.length),
    top: game.discardPile[game.discardPile.length - 1],
    drawCount: game.drawPile.length,
    currentPlayer: game.currentPlayer,
    turnNumber: game.turnNumber,
    lastEvent: game.lastEvent,
    duration:(room.seconds??15)*1000,turnDeadline: room.turnDeadline,
    serverNow: Date.now(),
    currentColor: game.currentColor,
    winner: game.winner,
    direction: game.direction,
    unoPending: game.unoPending,
    unoCalledBy: game.unoCalledBy,
    lastAction: withNames(game.lastAction, room),
  };
}
function gameViewFor(room,seat,shared=sharedGameView(room),backs=null){
 const game=room.game;
 return {...shared,seat,myHand:game.hands[seat]??[],opponentBacks:backs?backs.map((row,i)=>i===seat?null:row):visibleBacks(game,seat)}
}

// Build public fields and outward faces once; send only to connected seats.
function sendGameState(io,room){
 room.stateVersion=(room.stateVersion??0)+1
 const shared=sharedGameView(room),watchers=io.sockets.adapter.rooms.get("watch-"+room.code);
 if(watchers?.size)io.to("watch-"+room.code).emit("gameState",gameViewFor(room,-1,shared))
 const backs=room.game.mode==="Dimension Flip"?room.game.hands.map(hand=>hand.map(({back:{color,type,value}})=>({color,type,value}))):null
 room.players.forEach((p,seat)=>{
   const peer=io.sockets.sockets.get(p.id)
   if(peer?.connected&&!p.away)peer.emit("gameState",gameViewFor(room,seat,shared,backs))
 })
}

function cover(room){
  clearTimeout(room.botClock)
  const g=room.game
  if(!g||room.recovering||g.winner!==null||room.ranked||!room.players[g.currentPlayer]?.away)return
  const turn=g.turnNumber
  room.botClock=setTimeout(()=>{
    if(rooms.get(room.code)!==room||!room.game||room.game.turnNumber!==turn||room.game.winner!==null||!room.players[g.currentPlayer]?.away)return
    room.game=takeAiTurn(room.game,"adaptive")
    afterMove(io,room,true)
  },3500)
}
function stopTurnClock(room) {
  clearTimeout(room.botClock);
  clearTimeout(room.turnTimer);
  room.turnTimer = null;
  room.turnDeadline = null;
}

function expireIfDue(io, room) {
  if (!room?.game || room.game.winner !== null || room.turnDeadline == null || Date.now() < room.turnDeadline) return false;
  room.game = expireTurn(room.game);
  afterMove(io, room, true);
  return true;
}

function startTurnClock(io, room) {
  stopTurnClock(room);
  if (room.recovering || !room.game || room.game.winner !== null) return;
  const duration=room.seconds==null?TURN_DURATION_MS:room.seconds*1000
  if(!duration){cover(room);return}
  const deadline = Date.now() + duration;
  room.turnDeadline = deadline;
  const check = () => {
    if (rooms.get(room.code) !== room || room.turnDeadline !== deadline) return;
    if (!expireIfDue(io, room)) room.turnTimer = setTimeout(check, Math.max(1, deadline - Date.now()));
  };
  room.turnTimer = setTimeout(check, duration);cover(room);
}

function afterMove(io, room, newTurn = false) {
  capture(room);
  if (newTurn) startTurnClock(io, room);
  recordResult(room);checkpoint(room);
  if(process.env.DEBUG_GAME==="1")console.log(`Room ${room.code}: ${withNames(room.game.lastAction, room)}`);
  sendGameState(io, room);
}

// Ends the running game, if there is one, and tells everyone still in the room.
function clearGame(io, room, reason) {
  if (!room.game) return;
  stopTurnClock(room);
  const inProgress = room.game.winner === null;
  room.game = null;
  io.to(room.code).emit("gameStopped", { reason: inProgress ? reason : "" });
}

// Removes a player from their current room. Deletes the room when it becomes empty.
function leaveCurrentRoom(io, socket) {
  queue.delete(socket.id);
  const code = socket.data.roomCode;
  if(socket.data.watching){
    socket.leave("watch-"+code);socket.leave(code);socket.data.watching=false;socket.data.roomCode=null;return;
  }
  if (!code) return;

  socket.leave(code);
  socket.data.roomCode = null;

  const room = rooms.get(code);
  if (!room) return;

  const leaver = room.players.find((p) => p.id === socket.id);
  if(!leaver)return;
  exitVoice(io,room,socket.id,community.blocked);
  clearTimeout(leaver.timer);
  if(room.rules?.continueWithBots&&!room.ranked&&!room.cup&&room.game?.winner===null&&room.players.some(p=>p!==leaver&&!p.away)){
    leaver.id="bot-"+randomUUID();leaver.bot=true;leaver.away=true;leaver.handle=null;leaver.token=null;room.botAssisted=true;
    if(room.hostId===socket.id)room.hostId=room.players.find(p=>!p.away).id;
    cover(room);sendRoomUpdate(io,room);return;
  }
  if(room.bracket&&room.game?.winner===null)brackets.finish(room.bracket,room.players.find(p=>p.id!==socket.id)?.handle);
  if(room.ranked&&room.game?.winner===null)rate(room,teamMode(room.mode)?1-(seatOf(room,socket.id)%2):1-seatOf(room,socket.id));
  room.votes=new Set();
  if(room.cup)room.cup=newCup(room.cup.target);
  room.players = room.players.filter((p) => p.id !== socket.id);

  if (room.players.length === 0||room.players.every(p=>p.bot)) {
    stopTurnClock(room);
    rooms.delete(code);forget(code);
    io.to("watch-"+code).emit("closed");
    for(const id of io.sockets.adapter.rooms.get("watch-"+code)||[]){
      const watcher=io.sockets.sockets.get(id);if(watcher)leaveCurrentRoom(io,watcher);
    }
    if(process.env.DEBUG_GAME==="1")console.log(`Room ${code} closed`);
    return;
  }

  // If the host left, the next player in the list becomes host.
  if (room.hostId === socket.id) {
    room.hostId = (room.players.find(p=>!p.away&&!p.bot)||room.players[0]).id;
  }

  clearGame(
    io,
    room,
    `${leaver?.name ?? "A player"} left, so the game was stopped.`,
  );
  sendRoomUpdate(io, room);
}

// Returns an error message if this socket can't act right now, or null if it can.
function checkTurn(room, socket) {
  if (!room || !room.game) return "No game is in progress.";
  if(room.recovering)return "Waiting for all seats to restore.";
  if (room.game.winner !== null) return "The game is over.";
  if (seatOf(room, socket.id) !== room.game.currentPlayer)
    return "It is not your turn.";
  return null;
}

const auth=googleAuth(db,process.env,fetch,identify)
const httpServer = createServer(async(req,res)=>{
 res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("X-Frame-Options","DENY");res.setHeader("Referrer-Policy","same-origin");
 if(req.url==="/ready"&&req.method==="GET"){
  let ready=false;try{ready=existsSync("dist/index.html")&&existsSync("dist/sw.js")&&db.prepare("SELECT 1 AS ok").get().ok===1}catch{/* not ready */}
  res.writeHead(ready?200:503,{"Content-Type":"application/json","Cache-Control":"no-store","X-Color-Clash-Version":VERSION});res.end(JSON.stringify({status:ready?"ready":"not-ready",version:VERSION}));return
 }
 if(req.url==="/health/details"&&req.method==="GET"){res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify({status:"ok",version:VERSION,uptimeSeconds:Math.floor(process.uptime()),region:process.env.SERVER_REGION||"local"}));return}
 if(req.url.length>4096){res.writeHead(414);res.end();return}
 try{if(!await auth(req,res))await serve(req,res)}catch{if(!res.headersSent)res.writeHead(500);res.end("Request failed")}
});

const io = new Server(httpServer, {
  cors: { origin: (origin, done) => done(null, allowedOrigin(origin)) },
  allowRequest: (req, done) => done(null, allowedOrigin(req.headers.origin)),
  maxHttpBufferSize: 10000,
});

const brackets=bracketManager(io,{db,available:s=>!s.data.passwordBusy&&!currentRoom(s)&&!queue.has(s.id),launch:(players,mode,bracket)=>{
 if(rooms.size>=500)throw Error("Capacity")
 const code=makeRoomCode(),room={code,mode,bracket,quick:true,seconds:modeClock(mode),size:mode==="Hardcore"?9:7,hostId:players[0].id,players:players.map(s=>seatPlayer(s,s.data.handle))}
 rooms.set(code,room);for(const s of players){s.join(code);s.data.roomCode=code}begin(room)
}});

for(const room of checkpoints.load()){
 room.players.forEach(p=>{p.commsId??=randomUUID()});
 rooms.set(room.code,room)
 room.recoveryTimer=setTimeout(()=>{
  if(!room.recovering||rooms.get(room.code)!==room)return;
  stopTurnClock(room);rooms.delete(room.code);forget(room.code)
  for(const peer of io.sockets.sockets.values())if(peer.data.roomCode===room.code){peer.leave(room.code);peer.data.roomCode=null;peer.emit("closed")}
 },120000)
}
io.use((socket,next)=>{socket.handshake.auth=normalizeAuth(socket.handshake.auth);next()});
io.on("connection", (socket) => {
  if(process.env.DEBUG_GAME==="1")console.log(`Connected: ${socket.id}`);

  let packets=0,signals=0,windowStart=Date.now();
  const sensitiveSocket=windowLimiter({maxKeys:8});
  socket.use(([_event,...args],next)=>{
    if(typeof _event!=="string"||socket.data.deleted)return;
    if(socket.data.passwordBusy&&["createRoom","joinRoom","watch","leaveRoom","resumeSeat","findMatch"].includes(_event))return reply(args.at(-1),{ok:false,error:"Please wait for room password verification."});
    if(socket.data.handle&&community.banned(socket.data.handle)){socket.disconnect(true);return}
    if(Date.now()-windowStart>1000){signals=packets=0;windowStart=Date.now()}
    if(_event==="voiceSignal"?++signals>120:++packets>35)return reply(args.at(-1),{ok:false,error:"Slow down."});
    const packet=validatePacket(_event,args);
    if(!packet.ok)return reply(packet.ack,{ok:false,error:"Invalid request."});
    const sensitive=_event==="account"&&["register","recover"].includes(packet.payload.action)?packet.payload.action:["joinRoom","watch"].includes(_event)?"roomLookup":null;
    if(sensitive){
      const [local,network]=sensitive==="roomLookup"?[15,120]:sensitive==="recover"?[5,30]:[5,60];
      if(!sensitiveSocket(sensitive,local,60000)||!sensitiveNetwork(sensitive+":"+socket.handshake.address,network,60000))return reply(packet.ack,{ok:false,error:"Too many attempts. Please wait a minute."});
    }
    next();
  });
  install(socket,{canDelete:h=>![...io.sockets.sockets.values()].some(s=>s.data.handle===h&&(currentRoom(s)||queue.has(s.id))) && ![...rooms.values()].some(r=>r.players.some(p=>p.handle===h)),onDeleted:h=>{
    for(const peer of io.sockets.sockets.values())if(peer.data.handle===h)peer.data.deleted=true;
    partyManager.remove(h);brackets.remove(h);scores.delete(h);ladder.delete("account:"+h);ladder.delete("team:account:"+h);
    try{if(scoreFile){writeFileSync(scoreFile+".tmp",JSON.stringify([...scores.values()]),{mode:0o600});renameSync(scoreFile+".tmp",scoreFile)}if(ladderPath){writeFileSync(ladderPath+".tmp",JSON.stringify([...ladder]),{mode:0o600});renameSync(ladderPath+".tmp",ladderPath)}}catch{console.error("Privacy leaderboard update failed")}
  }});
  if(socket.data.handle&&community.banned(socket.data.handle)){socket.disconnect(true);return}
  social(socket,currentRoom);community.install(io,socket,{onBlockChange:(a,b,action)=>{
    for(const r of rooms.values()){
      if(!r.players.some(p=>p.handle===a)||!r.players.some(p=>p.handle===b))continue;
      refreshVoiceRoster(io,r,community.blocked);
    }
  }});brackets.install(socket);
  installComms(io,socket,currentRoom,{blocked:community.blocked});
  socket.on("party",(req,ack)=>{if(typeof ack!=="function")return;if(!socket.data.handle)return reply(ack,{ok:false,error:"Sign in first."});reply(ack,partyManager.action(socket.data.handle,req||{}))});
  socket.on("publicRooms",(_,ack)=>{
    const open=[],watching=[]
    for(const r of rooms.values()){
      if(r.listed&&!r.lock&&!r.recovering&&!r.game&&r.players.length<(teamMode(r.mode)?6:MAX_PLAYERS)&&open.length<20)open.push({code:r.code,mode:r.mode,count:r.players.length,capacity:teamMode(r.mode)?6:MAX_PLAYERS,cup:r.cup?.target||0})
      if(r.listed&&!r.lock&&!r.recovering&&r.game&&!r.cup&&watching.length<20)watching.push({code:r.code,mode:r.mode,count:r.players.length})
      if(open.length>=20&&watching.length>=20)break
    }
    reply(ack,{ok:true,open,watching})
  })
  socket.on("hostControl",(data,ack)=>{
    const room=currentRoom(socket),target=room?.players.find(p=>p.id===data?.id)
    if(!room||room.quick||room.recovering||room.hostId!==socket.id||!target||target.id===socket.id||target.away)return reply(ack,{ok:false,error:"Only the casual room host may manage another connected seat."})
    if(data.action==="transfer"){if(room.game)return reply(ack,{ok:false,error:"Transfer is available in the waiting room."});room.hostId=target.id}
    else if(data.action==="mute"){target.chatMuted=!target.chatMuted}
    else if(data.action==="kick"){
     if(room.game)return reply(ack,{ok:false,error:"Players cannot be kicked during or after a match."})
     const peer=io.sockets.sockets.get(target.id);if(!peer)return reply(ack,{ok:false,error:"Seat offline."})
     leaveCurrentRoom(io,peer);peer.emit("closed");peer.emit("roomNotice","Host removed your seat.")
    }else return reply(ack,{ok:false,error:"Unknown host control."})
    sendRoomUpdate(io,room);reply(ack,{ok:true})
  });
  socket.on("ready",(_,ack)=>{
    const room=currentRoom(socket),p=room?.players.find(x=>x.id===socket.id);
    if(!p||room.game)return reply(ack,{ok:false,error:"Lobby only."});
    p.ready=p.ready===false;sendRoomUpdate(io,room);reply(ack,{ok:true})
  })
  socket.on("inviteQR",(_,ack)=>{
    const room=currentRoom(socket);
    const origin=socket.handshake.headers.origin||process.env.RENDER_EXTERNAL_URL
    if(!origin||!allowedOrigins.includes(origin)||!room)return reply(ack,{ok:false,error:"Use the invite link."})
    const qr=new QRCode(-1,0);qr.addData(origin+"/online?mode=join&code="+room.code);qr.make();
    reply(ack,{ok:true,grid:qr.modules})
  })
  socket.on("pingGame",(_,ack)=>reply(ack,{ok:true,serverTime:Date.now(),region:process.env.SERVER_REGION||"local",rooms:rooms.size}));
  socket.on("findMatch",(data,ack)=>{if(!passwordPending(socket,ack))queueFor(socket,data,ack)});
  socket.on("cancelSearch",(_,ack)=>{queue.delete(socket.id);reply(ack,{ok:true})});
  function syncSeat(room,known=null){
    socket.emit("roomUpdate",roomView(room));
    if(!room.game)return false;
    const seat=socket.data.watching?-1:seatOf(room,socket.id);
    // Optional hint: omit the full private snapshot only if the client already
    // holds this exact match, seat, broadcast revision and clock state.
    if(known&&known.matchId===room.matchId&&known.seat===seat&&known.stateVersion===(room.stateVersion??0)&&known.turnDeadline===room.turnDeadline&&known.recovering===!!room.recovering)return true;
    socket.emit("gameState",gameViewFor(room,seat));return false;
  }
  socket.on("syncRoom",(known,ack)=>{
    const room=currentRoom(socket);
    if(!room||(!socket.data.watching&&seatOf(room,socket.id)<0))return reply(ack,{ok:false,error:"No room to synchronize."});
    expireIfDue(io,room);
    const unchanged=syncSeat(room,known);reply(ack,{ok:true,unchanged});
  });
  socket.on("resumeSeat",(token,ack)=>{
    if(passwordPending(socket,ack))return;
    const existing=currentRoom(socket);
    // Retry after a lost ACK: never create a second seat.
    if(existing&&!socket.data.watching){
      const p=existing.players.find(x=>x.id===socket.id);
      if(typeof token==="string"&&p&&(p.token===token||p.resumeFrom===token)){
        socket.emit("ticket",p.token);syncSeat(existing);return reply(ack,{ok:true});
      }
    }
    if(!queue.has(socket.id)&&!existing&&typeof token==="string"&&token.length===36)for(const room of rooms.values()){
      const p=room.players.find(x=>x.token===token);
      if(!p||p.handle!==socket.data.handle)continue;
      // A live-looking socket may actually be a stalled mobile connection.
      // Only a matching authenticated account/browser identity with the private
      // ticket can replace it. Legacy away-seat recovery still uses the ticket.
      if(!p.away){
        const identity=identityOf(socket);
        if(!identity||p.identity!==identity||socket.handshake.auth.recover!==true)continue;
        const old=io.sockets.sockets.get(p.id);
        if(old){
          if(old.handshake.auth.recover!==true)continue;
          exitVoice(io,room,old.id,community.blocked);
          old.data.roomCode=null;old.leave(room.code);old.emit("seatReplaced");old.disconnect(true);
        }
      }
      clearTimeout(p.timer);p.away=false;
      if(room.hostId===p.id)room.hostId=socket.id;
      p.id=socket.id;socket.data.roomCode=room.code;socket.join(room.code);
      p.resumeFrom=token;p.token=randomUUID();socket.emit("ticket",p.token);
      const restored=room.recovering&&room.players.every(p=>!p.away);
      if(restored){clearTimeout(room.recoveryTimer);room.recovering=false;if(room.game)startTurnClock(io,room)}
      else cover(room);
      reply(ack,{ok:true});sendRoomUpdate(io,room);
      if(room.game){
        if(restored)sendGameState(io,room);
        else socket.emit("gameState",gameViewFor(room,seatOf(room,socket.id)));
      }
      return;
    }
    reply(ack,{ok:false,error:"Seat expired.",code:"SEAT_EXPIRED"});
  });
  socket.on("watch",async(data,ack)=>{
    if(passwordPending(socket,ack))return;
    const room=rooms.get(String(typeof data?.code==="string"?data.code:"").toUpperCase());
    if(!room||room.quick||room.cup||room.recovering||currentRoom(socket)||(io.sockets.adapter.rooms.get("watch-"+room.code)?.size||0)>=30)return reply(ack,{ok:false,error:"Room unavailable."});
    if(room.lock&&!await roomPassword(socket,room,data?.password))return reply(ack,{ok:false,error:"Incorrect room password or retry too quickly."});
    if(!socket.connected||socket.data.deleted||socket.data.handle&&community.banned(socket.data.handle))return;
    if(rooms.get(room.code)!==room||room.recovering||currentRoom(socket)||(io.sockets.adapter.rooms.get("watch-"+room.code)?.size||0)>=30)return reply(ack,{ok:false,error:"Room unavailable."});
    queue.delete(socket.id);socket.join(room.code);socket.join("watch-"+room.code);
    socket.data.roomCode=room.code;socket.data.watching=true;
    reply(ack,{ok:true});socket.emit("roomUpdate",roomView(room));
    if(room.game)socket.emit("gameState",gameViewFor(room,-1));
  });
  socket.on("react",(emoji,ack)=>{
    const room=currentRoom(socket),p=room?.players.find(x=>x.id===socket.id);
    if(!p||!["👏","🔥","😂","😮","💚","Good game!","Nice move!","One more?","⚡","🤝","🎯","Well played!",...emotes].includes(emoji)||Date.now()-(p.lastReaction||0)<1200)return reply(ack,{ok:false,error:"Please wait before reacting."});
    p.lastReaction=Date.now();
    for(const id of io.sockets.adapter.rooms.get(room.code)||[]){
      const peer=io.sockets.sockets.get(id);
      if(peer&&mayCommunicate(p,peer.data,community.blocked))peer.emit("reaction",{name:p.name,emoji,from:p.commsId||p.id,code:room.code});
    }
    reply(ack,{ok:true});
  });
  socket.on("vote",(data,ack)=>{
    const room=currentRoom(socket),seat=room?seatOf(room,socket.id):-1;
    if(room?.recovering)return reply(ack,{ok:false,error:"Room is restoring."});
    if(room?.bracket)return reply(ack,{ok:false,error:"Return to the competition for the next round."});
    if(seat<0||room.game?.winner==null||room.players.some(p=>p.away&&!p.bot))return reply(ack,{ok:false,error:"Wait for the other players."});
    if(data.matchId!==room.matchId)return reply(ack,{ok:false,error:"Match ended. Refresh the game."});
    room.votes.add(seat);room.players.forEach((p,i)=>{if(p.bot)room.votes.add(i)});reply(ack,{ok:true});
    if(room.votes.size===room.players.length){if(room.cup?.champion!=null)room.cup=newCup(room.cup.target);begin(room)}else sendRoomUpdate(io,room);
  });
  socket.on("ladder",(data,ack)=>{
    const team=data?.team===true,id=team?"team:"+identityOf(socket):identityOf(socket),mine=ladder.get(id)
    const ranking=[...ladder].filter(([k])=>String(k).startsWith("team:")===team).map(([,v])=>v).sort((a,b)=>b.rating-a.rating||b.wins-a.wins)
    reply(ack,{ok:true,scores:ranking.slice(0,20),mine:mine?.rating??1000,position:mine?ranking.indexOf(mine)+1:null,total:ranking.length,region:process.env.SERVER_REGION||"Single server",placements:Math.min(5,mine?.games||0),season:new Date().toISOString().slice(0,7),seasonScores:ranking.filter(x=>x.season===new Date().toISOString().slice(0,7)).map(x=>({name:x.name,rating:x.seasonRating})).sort((a,b)=>b.rating-a.rating).slice(0,20)})
  });
  socket.on("getLeaderboard", (_data, ack) => {
    const top = [...scores.values()].sort((a,b) => b.wins - a.wins || a.name.localeCompare(b.name)).slice(0,10);
    reply(ack, { ok: true, scores: top });
  });

  socket.on("createRoom", async(data, ack) => {
    if(passwordPending(socket,ack))return;
    if(rooms.size>=500)return reply(ack,{ok:false,error:"Room capacity reached. Try again shortly."});
    let lock=null;
    if(data?.password!=null&&data.password!==""){
      if(!permitPassword(socket,true))return reply(ack,{ok:false,error:"Please wait before creating another password room."})
      socket.data.passwordBusy=true
      try{lock=await passwordRecordAsync(data.password)}catch(e){return reply(ack,{ok:false,error:e.message})}
      finally{socket.data.passwordBusy=false}
      if(!socket.connected||socket.data.deleted)return
      if(rooms.size>=500)return reply(ack,{ok:false,error:"Room capacity reached. Try again shortly."})
    }
    leaveCurrentRoom(io, socket);

    const code = makeRoomCode();
    const cup=teamMode(deckOf(data))?null:newCup(data?.cup)
    const room = {
      code,lock,recover:data?.recover!==false,mode:deckOf(data),rules:normalizeRules(data?.rules,deckOf(data)),cup,listed:!lock&&data?.listed===true&&(!cup||data?.publicCup===true),
      size:deckOf(data)==="Hardcore"?9:[5,7,9].includes(data?.size)?data.size:7,
      seconds:modeClock(deckOf(data))!==15?modeClock(deckOf(data)):[0,5,10,15,20,30,60].includes(data?.seconds)?data.seconds:15,
      hostId: socket.id,
      players: [seatPlayer(socket,data?.name)],
      game: null,
      turnDeadline: null,
      turnTimer: null,
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;

    if(process.env.DEBUG_GAME==="1")console.log(`Room ${code} created`);
    reply(ack, { ok: true, code });
    sendRoomUpdate(io, room);
  });

  socket.on("joinRoom", async(data, ack) => {
    if(passwordPending(socket,ack))return;
    const code = String(typeof data?.code==="string"?data.code:"")
      .trim()
      .toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      return reply(ack, { ok: false, error: "No room has that code." });
    }
    if(room.quick||room.recovering)return reply(ack,{ok:false,error:"Room currently unavailable."});
    if (socket.data.roomCode === code&&!socket.data.watching) {
      socket.emit("roomUpdate",roomView(room));
      if(room.game)socket.emit("gameState",gameViewFor(room,seatOf(room,socket.id)));
      return reply(ack, { ok: true, code }); // idempotent membership refresh
    }
    if(room.lock&&!await roomPassword(socket,room,data?.password))return reply(ack,{ok:false,error:"Incorrect room password or retry too quickly."});
    if(!socket.connected||socket.data.deleted||socket.data.handle&&community.banned(socket.data.handle))return;
    if(rooms.get(code)!==room||room.quick||room.recovering)return reply(ack,{ok:false,error:"Room currently unavailable."});
    if (room.game && room.game.winner === null) {
      return reply(ack, {
        ok: false,
        error: "A game is in progress. Wait for it to finish.",
      });
    }
    if(room.cup&&room.game)return reply(ack,{ok:false,error:"This cup has started."});
    if(socket.data.handle&&room.players.some(p=>p.handle===socket.data.handle))return reply(ack,{ok:false,error:"This account already has a seat."});
    if (room.players.length >= (teamMode(room.mode)?6:MAX_PLAYERS)) {
      return reply(ack, { ok: false, error: "That room is full." });
    }

    leaveCurrentRoom(io, socket);
    clearGame(io, room, ""); // a finished game ends when someone new joins

    room.players.push(seatPlayer(socket,data?.name));
    socket.join(code);
    socket.data.roomCode = code;

    if(process.env.DEBUG_GAME==="1")console.log(`${socket.id} joined room ${code}`);
    reply(ack, { ok: true, code });
    sendRoomUpdate(io, room);
  });

  socket.on("leaveRoom", (_data, ack) => {
    if(passwordPending(socket,ack))return;
    leaveCurrentRoom(io, socket);
    reply(ack, { ok: true });
  });

  socket.on("startGame", (_data, ack) => {
    const room = currentRoom(socket);
    if (!room)
      return reply(ack, { ok: false, error: "You are not in a room." });
    if (room.hostId !== socket.id) {
      return reply(ack, {
        ok: false,
        error: "Only the host can start the game.",
      });
    }
    if (room.players.length < 2) {
      return reply(ack, {
        ok: false,
        error: "You need at least 2 players to start.",
      });
    }
    if (room.game && room.game.winner === null) {
      return reply(ack, { ok: false, error: "A game is already in progress." });
    }

    if(teamMode(room.mode)&&![4,6].includes(room.players.length))return reply(ack,{ok:false,error:"Team modes need 4 or 6 players."});
    if(room.recovering||room.quick||room.players.some(p=>p.away||p.ready===false)||room.game)return reply(ack,{ok:false,error:"Wait for all players or vote for a rematch."});
    reply(ack,{ok:true});begin(room);
  });

  socket.on("playCard", (data, ack) => {
    const room = currentRoom(socket);
    if (expireIfDue(io, room)) return reply(ack, { ok: false, error: "Time is up. Your turn has passed." });
    const problem = checkTurn(room, socket);
    if (problem) return reply(ack, { ok: false, error: problem });

    if(!turnMatches(room.game,room.matchId,data))return reply(ack,{ok:false,error:"That turn has already ended. Refresh the game."});
    const before = room.game;
    const after = playCard(before, data?.cardId, data?.color ?? null);
    if (after === before) {
      return reply(ack, { ok: false, error: "That card can't be played." });
    }

    room.game = after;
    reply(ack, { ok: true });
    afterMove(io, room, true);
  });

  socket.on("drawCard", (data, ack) => {
    const room = currentRoom(socket);
    if (expireIfDue(io, room)) return reply(ack, { ok: false, error: "Time is up. Your turn has passed." });
    const problem = checkTurn(room, socket);
    if (problem) return reply(ack, { ok: false, error: problem });

    if(!turnMatches(room.game,room.matchId,data))return reply(ack,{ok:false,error:"That turn has already ended. Refresh the game."});
    room.game = drawForCurrentPlayer(room.game);
    reply(ack, { ok: true });
    afterMove(io, room, true);
  });

  for (const [event, action] of [["callUno", callUno], ["catchUno", catchUno]]) {
    socket.on(event, (_data, ack) => {
      const room = currentRoom(socket);
      if (!room?.game||room.recovering) return reply(ack, { ok: false, error: "No game is in progress or restoring." });
      if (expireIfDue(io, room)) return reply(ack, { ok: false, error: "That turn has ended." });
      if(!eventMatches(room.game,room.matchId,_data))return reply(ack,{ok:false,error:"That action is no longer current. Refresh the game."});
      const seat = seatOf(room, socket.id);
      if(seat<0)return reply(ack,{ok:false,error:"Spectators cannot play."});
      const next = action(room.game, seat);
      if (next === room.game) return reply(ack, { ok: false, error: "UNO action is no longer available." });
      room.game = next;
      reply(ack, { ok: true });
      afterMove(io, room);
    });
  }

  socket.on("disconnect", () => {
    exitVoice(io,currentRoom(socket),socket.id,community.blocked);
    queue.delete(socket.id);
    const room=currentRoom(socket),p=room?.players.find(x=>x.id===socket.id);
    if(p&&room.recovering){p.away=true;sendRoomUpdate(io,room)}else if(p&&socket.handshake.auth.recover===true){
      p.away=true;cover(room);sendRoomUpdate(io,room);
      p.timer=setTimeout(()=>{if(p.away&&p.id===socket.id)leaveCurrentRoom(io,socket)},room.game?30000:120000);
    }else leaveCurrentRoom(io, socket);
    if(process.env.DEBUG_GAME==="1")console.log(`Disconnected: ${socket.id}`);
  });
});

httpServer.on("error",err=>{console.error(err.code==="EADDRINUSE"?"Port "+PORT+" is busy. Use npm run local or stop the previous server.":err.message);process.exitCode=1});
httpServer.listen(PORT, HOST, () => {
  const port=httpServer.address().port;
  console.log(`Server listening on port ${port}`);
  console.log(`Open http://localhost:${port} in a browser`);
  if(process.platform==="win32"&&process.env.OPEN_GAME==="1"){
    const child=spawn("explorer.exe",["http://localhost:"+port+"/"],{stdio:"ignore",detached:true});
    child.on("error",()=>console.log("Open the URL above manually."));child.unref();
  }
});

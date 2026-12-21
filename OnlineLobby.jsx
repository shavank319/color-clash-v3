import {finish} from "../game/profile";
import { useCallback, useEffect, useRef, useState } from "react";
import Button from "../components/Button";
import { canPlay, describeCard } from "../game/engine";
import { socket, serverUrl } from "./socket";

import { Header, Modal, OverlayDialogs, HeroCards, ScoreList, GameBoard } from "../components/Arcade";
import { usePreferences, useGameAudio, useMatchFeedback } from "../game/preferences";

const MAX_NAME_LENGTH = 12;

function isWild(card) {
  return card.type === "wild" || card.type === "wild4";
}

function OnlineLobby() {
  const [connected, setConnected] = useState(() => socket.connected);
  const [name, setName] = useState(() => (localStorage.getItem("guestName") || "").slice(0, MAX_NAME_LENGTH));
  const [joinCode, setJoinCode] = useState(() => (new URLSearchParams(location.search).get("code") || "").toUpperCase().slice(0, 4));
  const [busy, setBusy] = useState(false);
  const [scores, setScores] = useState(null);
  const [history, setHistory] = useState([]);
  const [modal, setModal] = useState(null);
  const [prefs, setPrefs] = usePreferences();
  const sound = useGameAudio(prefs);
  const [queue,setQueue]=useState("");
  const [ping,setPing]=useState(null);
  const [reaction,setReaction]=useState("");
  const [rating,setRating]=useState(1000);
  const [copied, setCopied] = useState(false);
  const lastGameView = useRef(null);
  const lastRoomPlayers=useRef([]);
  const inFlight = useRef(false);
  const autoLaunched = useRef(false);
  const [room, setRoom] = useState(null); // The room you're in: { code, players }, or null
  const [view, setView] = useState(null); // Your view of the running game, or null
  const [pendingWildId, setPendingWildId] = useState(null);
  const [message, setMessage] = useState(() => serverUrl ? "" : "Online server URL is missing. Set VITE_SOCKET_URL in the frontend deployment.");

  useEffect(() => {
    let hide;
    function react({name,emoji}){
      setReaction(name+" "+emoji);clearTimeout(hide);hide=setTimeout(()=>setReaction(""),2100);
    }
    function closed(){setRoom(null);setView(null);setMessage("The room closed.")}
    function ticket(token){sessionStorage.setItem("ccTicket",token);window.history.replaceState(null,"","/online")}
    function checkPing(){
      if(!socket.connected)return;
      const start=Date.now();socket.timeout(4000).emit("pingGame",{},err=>setPing(err?null:Date.now()-start));
    }
    const interval=setInterval(checkPing,8000);
    socket.on("reaction",react);socket.on("closed",closed);socket.on("ticket",ticket);
    function onConnect() {
      checkPing();
      const token=sessionStorage.getItem("ccTicket");
      if(token&&!location.search){
        autoLaunched.current=true;
        socket.timeout(5000).emit("resumeSeat",token,(err,res)=>{
          if(err||!res?.ok){sessionStorage.removeItem("ccTicket");setMessage("The saved seat is no longer available.")}
        });
      }
      setConnected(true);
      setMessage("");
    }
    function onConnectError(err) {
      setConnected(false);
      setMessage("Online server unavailable. Confirm it is running and the backend URL is configured.");
      console.error("Socket connection failed:", err.message);
    }
    function onDisconnect() {
      setConnected(false);setQueue("");setPing(null);
      setRoom(null);
      setView(null);
      lastGameView.current = null;
      lastRoomPlayers.current=[];
      setHistory([]);
      setPendingWildId(null);
      setBusy(false);
      inFlight.current = false;
      setMessage("Connection lost. Trying to restore your seat for 30 seconds. The clock continues.");
    }
    function onRoomUpdate(data) {
      const prior=lastRoomPlayers.current;
      if(prior.length && data.players.some(p=>!prior.includes(p.id)))sound("join");
      lastRoomPlayers.current=data.players.map(p=>p.id);
      setQueue("");setRoom(data);
    }
    function onGameState(data) {
      const previous=lastGameView.current;
      const isNew=!previous || (previous.winner!==null && data.winner===null);
      const clockOffset=previous && previous.turnDeadline===data.turnDeadline ? previous.clockOffset : typeof data.serverNow==="number"?data.serverNow-Date.now():0;
      const nextView={...data,clockOffset};
      lastGameView.current=nextView;
      setHistory(old=>isNew?[data.lastAction]:[data.lastAction,...old].slice(0,12));
      if(data.winner!=null&&data.seat>=0)finish(data.names[data.seat],data.matchId,data.ranked?"Ranked":"Online",data.winner===data.seat);
      setView(nextView);
      setPendingWildId(null);
      setMessage("");
    }
    function onGameStopped({ reason }) {
      setView(null);
      lastGameView.current=null;
      setHistory([]);
      setPendingWildId(null);
      setMessage(reason);
    }

    socket.on("connect", onConnect);
    socket.on("connect_error", onConnectError);
    socket.on("disconnect", onDisconnect);
    socket.on("roomUpdate", onRoomUpdate);
    socket.on("gameState", onGameState);
    socket.on("gameStopped", onGameStopped);

    if (serverUrl) socket.connect();

    return () => {
      clearInterval(interval);clearTimeout(hide);
      socket.off("ticket",ticket);socket.off("closed",closed);socket.off("reaction",react);
      socket.off("connect", onConnect);
      socket.off("connect_error", onConnectError);
      socket.off("disconnect", onDisconnect);
      socket.off("roomUpdate", onRoomUpdate);
      socket.off("gameState", onGameState);
      socket.off("gameStopped", onGameStopped);
      socket.disconnect();
    };
  }, [sound]);

  const me = room?.players.find((p) => p.id === socket.id);
  const isHost = Boolean(me?.isHost);
  const gameOver = view !== null && view.winner !== null;
  const myTurn = view !== null && !gameOver && view.currentPlayer === view.seat;

  useMatchFeedback({haptics:prefs.haptics,seat:view?.seat,event:view?.lastEvent,winner:view?.winner,won:gameOver&&view.winner===view.seat,deadline:view?.turnDeadline,clockOffset:view?.clockOffset,yourTurn:myTurn,sound});

  const send = useCallback((event, payload = {}, onSuccess = () => {}) => {
    if (!socket.connected) return setMessage("Not connected to the game server.");
    if (inFlight.current) return;
    if(["createRoom","joinRoom","findMatch"].includes(event)&&payload.name)localStorage.setItem("guestName",payload.name.trim());
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    socket.timeout(8000).emit(event, payload, (err, res) => {
      inFlight.current = false;
      setBusy(false);
      if (err) return setMessage("Server did not respond. Please try again.");
      if (!res?.ok) return setMessage(res?.error || "The action failed.");
      onSuccess(res);
    });
  }, []);

  const createRoom = useCallback(() => {
    if (!name.trim()) return setMessage("Please enter your name.");
    send("createRoom", { name });
  }, [send, name]);

  const joinRoom = useCallback(() => {
    if (!name.trim()) return setMessage("Please enter your name.");
    if (!/^[A-Z0-9]{4}$/.test(joinCode)) return setMessage("Enter a four-character room code.");
    send("joinRoom", { code: joinCode, name });
  }, [send, joinCode, name]);

  // The main-menu actions open this route and automatically perform the
  // requested action after the connection is established.
  useEffect(() => {
    if (!connected || autoLaunched.current) return;
    const mode = new URLSearchParams(location.search).get("mode");
    // Let React commit the connection status before sending this initial request.
    const timer = setTimeout(() => {
      if (!socket.connected || autoLaunched.current) return;
      autoLaunched.current = true;
      if(!name.trim())return;
      if (mode === "create") createRoom();
      else if (mode === "join" && joinCode.length === 4) joinRoom();
    }, 0);
    return () => clearTimeout(timer);
  }, [connected, name, joinCode, createRoom, joinRoom]);

  function leaveRoom() {
    if (view && view.seat>=0 && !gameOver && !window.confirm("Leave and end this match for everyone?")) return;
    send("leaveRoom", {}, () => {
      sessionStorage.removeItem("ccTicket");
      setRoom(null);
      setView(null);
      lastGameView.current=null;
      lastRoomPlayers.current=[];
      setHistory([]);
      setPendingWildId(null);
    });
  }

  function startGame() {
    send("startGame");
  }

  function sendPlay(cardId, color) {
    if (!myTurn || busy) return;
    setPendingWildId(null);
    send("playCard", { cardId, color, matchId:view.matchId,turnNumber:view.turnNumber });
  }

  function drawCard() {
    if (!myTurn || busy) return;
    setPendingWildId(null);
    send("drawCard", {matchId:view.matchId,turnNumber:view.turnNumber});
  }

  function handleCardClick(card) {
    if (!myTurn || busy) {
      setMessage("Wait for your turn.");
      return;
    }
    if (!canPlay(card, view.myHand, view.top, view.currentColor)) {
      sound("invalid");
      setMessage(`${describeCard(card)} can't be played.`);
      return;
    }
    if (isWild(card)) {
      setPendingWildId(card.id);
      setMessage("");
      return;
    }
    sendPlay(card.id, null);
  }

  let status = "";
  if (view) {
    if (gameOver) {
      status =
        view.winner === view.seat
          ? "You win!"
          : `${view.names[view.winner]} wins!`;
    } else if (myTurn) {
      status = "Your turn";
    } else {
      status = `Waiting for ${view.names[view.currentPlayer]}`;
    }
  }

  function openScores(){
    setModal("scores");setScores(null);
    send("getLeaderboard",{},res=>setScores(res.scores));
  }
  async function copyCode(){
    if(!room)return;
    try{await navigator.clipboard.writeText(room.code);setCopied(true);setTimeout(()=>setCopied(false),1500);}
    catch{setMessage("Copy the room code manually: "+room.code);}
  }
  function backToMenu(){
    if(view&&view.seat>=0&&!gameOver&&!window.confirm("Leave and end this online match?"))return;
    sessionStorage.removeItem("ccTicket");
    if(socket.connected&&room)socket.timeout(1500).emit("leaveRoom",{},()=>window.location.assign("/"));
    else window.location.assign("/");
  }
  const spectator=room&&!me;
  const away=room?.players.filter(p=>p.offline).map(p=>p.name).join(", ");
  function find(ranked){
    send("findMatch",{name,ranked},res=>{if(res.waiting)setQueue(ranked?"Ranked":"Casual")});
  }
  const dialogs=<>
    {modal==="ladder"&&<Modal title={"Ranked · "+rating+" points"} onClose={()=>setModal(null)}><p>Start at 1,000. Win or lose 16 points per duel. Leaving counts as a loss. Rankings are tied to this browser.</p><ScoreList scores={scores} loading={busy} error={message}/></Modal>}<OverlayDialogs modal={modal} close={()=>setModal(null)} prefs={prefs} setPrefs={setPrefs} sound={sound}/>
    {modal==="scores"&&<Modal title="Online leaderboard" onClose={()=>setModal(null)}><ScoreList scores={scores} loading={busy&&scores===null} error={scores===null&&!busy?message:null}/></Modal>}</>;
  return <div className={`app-shell ${view?"game-shell":""}`}>
    <Header audioEnabled={prefs.sound} onAudioToggle={()=>setPrefs(p=>({...p,sound:!p.sound}))} player={name} connection={connected?"Connected":serverUrl?"Connecting":"Not configured"} onSettings={()=>setModal("settings")} onRules={()=>setModal("rules")} right={<><Button variant="ghost" onClick={backToMenu}>← Menu</Button>{room&&<span className="room-tag">{room.code}</span>}{room&&<Button variant="ghost" onClick={leaveRoom}>Leave</Button>}</>}/>
    {!view&&message&&<div className="notice online-message" role="status">{message}</div>}
    {queue&&!room&&<section className="panel stack"><h2>Searching · {queue}</h2><p>Waiting for another player in this queue.</p><Button onClick={()=>send("cancelSearch",{},()=>setQueue(""))}>Cancel search</Button></section>}
    {!queue&&!room&&!view&&<main className="online-main">
      <section className="hero"><div className="hero-copy"><p className="eyebrow">LIVE MULTIPLAYER</p><h1>Bring your <span>friends.</span></h1><p>Create a room or join with a code. Up to 10 human players.</p></div><HeroCards/></section>
      <div className="online-grid">
        <section className="panel stack"><h2>Play online</h2><label className="field"><span>Your name</span><input maxLength={MAX_NAME_LENGTH} value={name} onChange={e=>setName(e.target.value)} placeholder="Player"/></label><div className="two-buttons"><Button disabled={!connected||busy||!name.trim()} onClick={()=>find(false)}>Quick match</Button><Button disabled={!connected||busy||!name.trim()} variant="secondary" onClick={()=>find(true)}>Ranked duel</Button></div><Button disabled={!connected||busy} variant="success" onClick={createRoom}>＋ Create room</Button></section>
        <section className="panel stack"><h2>Join a friend</h2><label className="field"><span>Room code</span><input className="room-code-input" maxLength={4} value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))} placeholder="ABCD"/></label><Button disabled={!connected||busy||joinCode.length!==4} onClick={joinRoom}>Join room →</Button><Button variant="secondary" disabled={!connected||busy||joinCode.length!==4} onClick={()=>send("watch",{code:joinCode})}>Watch room</Button></section>
      </div>
    </main>}
    {room&&<div className="mode-line">{spectator?"Spectating":room.ranked?"Ranked duel":room.quick?"Quick match":"Room "+room.code} · {ping==null?"Checking connection":ping+" ms"}{away&&" · Reconnecting "+away}{gameOver&&" · Rematch votes "+room.votes.length+"/"+room.players.length}</div>}
    {room&&view&&!spectator&&<div className="reactions">{["👏","🔥","😂","😮","💚"].map(e=><button key={e} onClick={()=>socket.emit("react",e)}>{e}</button>)}</div>}
    {room&&reaction&&<div className="reaction" role="status">{reaction}</div>}
    {room&&!view&&room.quick&&<div className="notice">Opponent left. Leave to start another search.</div>}
    {room&&!view&&!room.quick&&<main className="online-main">
      <div className="online-grid">
        <section className="panel stack"><p className="eyebrow">INVITE YOUR FRIENDS</p><h2>Room ready</h2><div className="room-code">{room.code}</div><Button variant="secondary" onClick={copyCode}>{copied?"Copied!":"Copy room code"}</Button><Button variant="secondary" onClick={async()=>{const url=location.origin+"/online?mode=join&code="+room.code;try{await navigator.clipboard.writeText(url);setMessage("Invite link copied.")}catch{setMessage(url)}}}>Copy invite link</Button><p>{room.players.length<2?"Waiting for at least one more player.":isHost?"Start whenever everyone is ready.":"Waiting for the host to start."}</p>
          {isHost&&<Button disabled={busy||room.players.length<2} onClick={startGame}>Start match →</Button>}
        </section>
        <section className="panel stack"><div className="section-head"><h2>Players</h2><span className="room-tag">{room.players.length}/10</span></div>
          {room.players.map(p=><div className="room-player" key={p.id}><span className="profile-avatar">{p.name.slice(0,1).toUpperCase()}</span><b>{p.name}{p.id===socket.id?" (you)":""}</b><small>{p.isHost?"HOST":"READY"}</small></div>)}
        </section>
      </div>
    </main>}
    {room&&view&&<GameBoard event={view.lastEvent} motion={prefs.motion} deadline={view.turnDeadline} clockOffset={view.clockOffset} names={view.names} counts={view.handCounts} current={view.currentPlayer} seat={view.seat} winner={view.winner} top={view.top} currentColor={view.currentColor} drawCount={view.drawCount} direction={view.direction} status={status} notice={message||(busy?"Waiting for server…":"")} lastAction={view.lastAction} history={history} hand={view.myHand} canInteract={myTurn&&!busy} onCard={handleCardClick} onDraw={drawCard} selected={pendingWildId} onChoose={color=>sendPlay(pendingWildId,color)} onCancel={()=>setPendingWildId(null)} canCall={!gameOver&&!busy&&((myTurn&&view.myHand.length===2&&view.unoCalledBy!==view.seat)||view.unoPending===view.seat)} onCall={()=>send("callUno")} canCatch={!spectator&&!gameOver&&!busy&&view.unoPending!=null&&view.unoPending!==view.seat} onCatch={()=>send("catchUno")} onReplay={!spectator&&!room.votes.includes(view.seat)?()=>send("vote"):null} replayLabel="Vote for rematch" onExit={leaveRoom} heading={spectator?"Spectating":"Your hand"} waiting={spectator?"Hands are private":null} waitingReplay="Waiting for rematch votes." isYouWinner={gameOver&&view.winner===view.seat}/>}
    {(!view||gameOver)&&<section className="online-score-panel panel stack"><div className="section-head"><h2>Online leaderboard</h2><span className="preset-symbol">♛</span></div><Button variant="secondary" onClick={openScores} disabled={!connected||busy}>View rankings</Button><Button variant="secondary" disabled={!connected||busy} onClick={()=>{setModal("ladder");setScores(null);send("ladder",{},r=>{setScores(r.scores);setRating(r.mine)})}}>Ranked leaderboard</Button></section>}
    {dialogs}
  </div>;
}
export default OnlineLobby;

import Party from "./Party"
import {itemById} from "../game/collection"
import Brackets from "./Brackets"
import Community from "./Community"
import RoomComms from "./RoomComms"
import Account,{Invite,tier} from "./Account"
import Modes from "../components/Modes"
import {emotes} from "../game/collection"
import {modes,teamMode} from "../game/modes"
import {finish,frame} from "../game/profile";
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

// Rooms live in one server process. Route the previous Render alias before
// connecting, keeping account keys and seat tokens on their original origin.
export function onlineDestination(page) {
  if(page.hostname!=="color-clash-v3-online-uapq.onrender.com")return null
  const target=new URL("https://color-clash-v3-online.onrender.com/online")
  const params=new URLSearchParams(page.search)
  for(const key of ["mode","deck","code"])if(params.has(key))target.searchParams.set(key,params.get(key))
  if(page.hash==="#join-friend")target.hash=page.hash
  return target.href
}

function OnlineLobby(){
  const destination=onlineDestination(location)
  useEffect(()=>{if(destination)location.replace(destination)},[destination])
  if(destination)return <p>Opening multiplayer… <a href={destination}>Continue to the lobby</a></p>
  return <ConnectedLobby/>
}

function ConnectedLobby() {
  const [talkTarget,setTalkTarget]=useState(null)
  useEffect(()=>{
    if(location.hash==="#join-friend"||new URLSearchParams(location.search).get("mode")==="join")document.getElementById("join-friend")?.scrollIntoView({block:"center"})
  },[])
  const [connected, setConnected] = useState(() => socket.connected);
  const [name, setName] = useState(() => (localStorage.getItem("guestName") || "").slice(0, MAX_NAME_LENGTH));
  const [roomPassword,setRoomPassword]=useState(""),[joinPassword,setJoinPassword]=useState("");
  const [joinCode, setJoinCode] = useState(() => (new URLSearchParams(location.search).get("code") || "").toUpperCase().slice(0, 4));
  const [busy, setBusy] = useState(false);
  const [scores, setScores] = useState(null);
  const [history, setHistory] = useState([]);
  const [modal, setModal] = useState(null);
  const [prefs, setPrefs] = usePreferences();
  const [deck,setDeck]=useState(()=>{const d=new URLSearchParams(location.search).get("deck");return modes.includes(d)?d:"Classic"});
  const [seconds,setSeconds]=useState(15)
  const [size,setSize]=useState(7)
  const [rules,setRules]=useState({stack:false,drawCount:1,unoPenalty:true,continueWithBots:false})
  const [cup,setCup]=useState(0)
  const [publicCup,setPublicCup]=useState(false)
  const [season,setSeason]=useState(null)
  const [standing,setStanding]=useState("")
  const [invite,setInvite]=useState(null)
  useEffect(()=>{
    socket.on("friendInvite",setInvite)
    return ()=>socket.off("friendInvite",setInvite)
  },[])
  useEffect(()=>{
    if(!invite)return
    const timer=setTimeout(()=>setInvite(null),60000)
    return ()=>clearTimeout(timer)
  },[invite])
  const [listed,setListed]=useState(false)
  const [open,setOpen]=useState(null),[watching,setWatching]=useState([])
  const [queue,setQueue]=useState("");
  const [ping,setPing]=useState(null),[transport,setTransport]=useState("");
  const [reaction,setReaction]=useState("");
  const hiddenComms=useRef([]);
  const setHiddenComms=useCallback(values=>{hiddenComms.current=values},[]);
  const [rating,setRating]=useState(1000);
  const [copied, setCopied] = useState(false);
  const replay=useRef([]);
  const lastGameView = useRef(null);
  const lastRoomPlayers=useRef([]);
  const inFlight = useRef(false);
  const requestEpoch=useRef(0);
  const timeSample=useRef(null);
  const spectatorRoom=useRef(null);
  const autoLaunched = useRef(false);
  const savedNameOnArrival = useRef(name.trim());
  const [room, setRoom] = useState(null); // The room you're in: { code, players }, or null
  const [view, setView] = useState(null); // Your view of the running game, or null
  const sound=useGameAudio(prefs,view?.mode,view?.dark);
  const [pendingWildId, setPendingWildId] = useState(null);
  const [message, setMessage] = useState(() => serverUrl ? "" : "Online server URL is missing. Set VITE_SOCKET_URL in the frontend deployment.");

  useEffect(() => {
    let hide,resumeTimer,disposed=false,pingPending=false,pingEpoch=0;
    function react({name,emoji,from}){
      if(hiddenComms.current.includes(from))return;
      setReaction(name+" "+emoji);clearTimeout(hide);hide=setTimeout(()=>setReaction(""),2100);
    }
    function closed(){sessionStorage.removeItem("ccTicket");spectatorRoom.current=null;lastGameView.current=null;setRoom(null);setView(null);setHistory([]);setMessage("The room closed.")}
    function seatReplaced(){closed();setMessage("This seat was resumed in another connection.");}
    function ticket(token){sessionStorage.setItem("ccTicket",token);window.history.replaceState(null,"","/online")}
    function checkPing(){
      if(!socket.connected||document.hidden||pingPending)return;
      pingPending=true;const epoch=++pingEpoch;
      const start=performance.now(),wall=Date.now();
      socket.timeout(4000).emit("pingGame",{},(err,r)=>{
        if(disposed||epoch!==pingEpoch)return;
        pingPending=false;if(!socket.connected)return;
        const elapsed=performance.now()-start;
        if(!err&&r?.ok&&typeof r.serverTime==="number")timeSample.current={offset:r.serverTime-(wall+elapsed/2),at:performance.now()};
        setPing(err||!r?.ok?null:Math.round(elapsed));setTransport(socket.io.engine?.transport?.name||"");
      });
    }
    const interval=setInterval(checkPing,8000);
    const roomNotice=m=>setMessage(m);socket.on("roomNotice",roomNotice);socket.on("reaction",react);socket.on("closed",closed);socket.on("ticket",ticket);socket.on("seatReplaced",seatReplaced);
    function refresh(){
      if(!socket.connected||!lastRoomPlayers.current.length)return;
      const v=lastGameView.current;
      const hint=v?{matchId:v.matchId,seat:v.seat,stateVersion:v.stateVersion,turnDeadline:v.turnDeadline,recovering:!!v.recovering}:{};
      socket.timeout(4000).emit("syncRoom",hint,()=>{});
    }
    function foreground(){if(!document.hidden){checkPing();refresh()}}
    document.addEventListener("visibilitychange",foreground);
    function onConnect() {
      clearTimeout(resumeTimer);checkPing();
      const token=sessionStorage.getItem("ccTicket");
      setMessage("");
      if(token&&!location.search){
        autoLaunched.current=true;setConnected(false);setMessage("Restoring your seat…");
        const restore=(attempt=0)=>{
          if(disposed||!socket.connected)return;
          socket.timeout(5000).emit("resumeSeat",sessionStorage.getItem("ccTicket")||token,(err,res)=>{
            if(disposed||!socket.connected)return;
            if(err){
              setMessage("Still restoring your seat…");
              resumeTimer=setTimeout(()=>restore(attempt+1),Math.min(3000,500*(attempt+1)));
              return;
            }
            setConnected(true);
            if(!res?.ok){
              if(res?.code==="SEAT_EXPIRED"||res?.error==="Seat expired."){
                sessionStorage.removeItem("ccTicket");setMessage("The saved seat is no longer available.");
              }else{
                setMessage(res?.error||"Could not restore the seat. Retrying…");
                resumeTimer=setTimeout(()=>restore(attempt+1),1500);
              }
            }else setMessage("");
          });
        };
        restore();
      }else{
        setConnected(true);
        if(spectatorRoom.current){
          const payload=spectatorRoom.current;
          socket.timeout(5000).emit("watch",payload,(err,r)=>{
            if(disposed||!socket.connected)return;
            if(err||!r?.ok){spectatorRoom.current=null;setMessage("Could not restore spectator view. Join again.")}
          });
        }
      }
    }
    function onConnectError(err) {
      setConnected(false);
      setMessage(socket.active?"Connecting to the server… If hosting has been idle, waking it can take about a minute. Retrying automatically.":"Online server unavailable. Reopen the lobby or check its configuration.");
      console.error("Socket connection failed:", err.message);
    }
    function onDisconnect() {
      clearTimeout(resumeTimer);requestEpoch.current++;timeSample.current=null;pingEpoch++;pingPending=false;
      setConnected(false);setQueue("");setPing(null);setTransport("");
      setRoom(null);
      setView(null);
      lastRoomPlayers.current=[];
      setPendingWildId(null);
      setBusy(false);
      inFlight.current = false;
      setMessage("Connection lost. Reconnecting for up to 2 minutes in the lobby or 30 seconds in a match. The clock continues.");
    }
    function onRoomUpdate(data) {
      const prior=lastRoomPlayers.current;
      if(prior.length && data.players.some(p=>!prior.includes(p.id)))sound("join");
      lastRoomPlayers.current=data.players.map(p=>p.id);
      if(data.playing===false){lastGameView.current=null;setView(null);setHistory([]);setPendingWildId(null);}
      setInvite(null);setQueue("");setRoom(data);
    }
    function onGameState(data) {
      const previous=lastGameView.current;
      const isNew=!previous||previous.matchId!==data.matchId;
      if(!isNew&&(data.turnNumber<previous.turnNumber||(data.lastEvent?.id??0)<(previous.lastEvent?.id??0)))return;
      const duplicate=!isNew&&previous.lastEvent?.id===data.lastEvent?.id&&previous.turnNumber===data.turnNumber;
      const sample=timeSample.current;
      const clockOffset=sample&&performance.now()-sample.at<25000?sample.offset:previous&&previous.turnDeadline===data.turnDeadline?previous.clockOffset:typeof data.serverNow==="number"?data.serverNow-Date.now():0;
      const nextView={...data,clockOffset};
      lastGameView.current=nextView;
      if(!duplicate){
        replay.current=[...(isNew?[]:replay.current.slice(-99)),frame(data)];
        setHistory(old=>isNew?[data.lastAction]:[data.lastAction,...old].slice(0,12));
        if(data.winner!=null&&data.seat>=0)finish(data.names[data.seat],data.matchId,(data.ranked?"Ranked · ":"Online · ")+data.mode,(teamMode(data.mode)?data.winner%2===data.seat%2:data.winner===data.seat),replay.current);
        setPendingWildId(null);
      }
      setView(nextView);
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
      disposed=true;requestEpoch.current++;clearInterval(interval);clearTimeout(hide);clearTimeout(resumeTimer);document.removeEventListener("visibilitychange",foreground);socket.off("seatReplaced",seatReplaced);
      socket.off("ticket",ticket);socket.off("closed",closed);socket.off("roomNotice",roomNotice);socket.off("reaction",react);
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
  const myTurn = connected && view !== null && !view.recovering && !gameOver && view.currentPlayer === view.seat;

  useMatchFeedback({matchId:view?.matchId,haptics:prefs.haptics,seat:view?.seat,event:view?.lastEvent,winner:view?.winner,won:gameOver&&(teamMode(view.mode)?view.winner%2===view.seat%2:view.winner===view.seat),deadline:view?.turnDeadline,clockOffset:view?.clockOffset,yourTurn:myTurn,sound});

  const send = useCallback((event, payload = {}, onSuccess = () => {}) => {
    if (!socket.connected) return setMessage("Not connected to the game server.");
    if (inFlight.current) return;
    if(["createRoom","joinRoom","findMatch"].includes(event)&&payload.name)localStorage.setItem("guestName",payload.name.trim());
    inFlight.current = true;
    const epoch=++requestEpoch.current;
    setBusy(true);
    setMessage("");
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if(epoch!==requestEpoch.current)return;
      inFlight.current = false;
      setBusy(false);
      if (err){
        if(socket.connected)socket.timeout(4000).emit("syncRoom",{},()=>{});
        return setMessage("Server did not respond. Checking the latest room state.");
      }
      if (!res?.ok) {
        if(event==="joinRoom"){
          setMessage(res?.error==="No room has that code." ? "Room not found. Ask the host to keep the room open and send a fresh invite link." : res?.error || "Unable to join.")
          document.getElementById("join-friend")?.scrollIntoView({block:"center"})
          return
        }
        return setMessage(res?.error || "The action failed.")
      }
      if(event==="watch")spectatorRoom.current=payload;
      if(["joinRoom","createRoom","findMatch","leaveRoom"].includes(event))spectatorRoom.current=null;
      onSuccess(res);
    });
  }, []);

  const createRoom = useCallback(() => {
    if (!name.trim()) return setMessage("Please enter your name.");
    send("createRoom", { name,mode:deck,seconds,size,cup,publicCup,listed,rules,password:roomPassword });
  }, [send, name,deck,seconds,size,cup,publicCup,listed,rules,roomPassword]);

  const joinRoom = useCallback(() => {
    if (!name.trim()) return setMessage("Please enter your name.");
    if (!/^[A-Z0-9]{4}$/.test(joinCode)) return setMessage("Enter a four-character room code.");
    send("joinRoom", { code: joinCode, name,password:joinPassword });
  }, [send, joinCode, name,joinPassword]);

  // The main-menu actions open this route and automatically perform the
  // requested action after the connection is established.
  useEffect(() => {
    if (!connected || autoLaunched.current) return;
    const mode = new URLSearchParams(location.search).get("mode");
    // Let React commit the connection status before sending this initial request.
    const timer = setTimeout(() => {
      if (!socket.connected || autoLaunched.current) return;
      autoLaunched.current = true;
      if(!savedNameOnArrival.current||!name.trim()){if(mode==="create")setMessage("Enter a name and choose Create room.");return;}
      if (mode === "create") document.getElementById("create-room")?.scrollIntoView({block:"start"});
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
    if (!canPlay(card, view.myHand, view.top, view.currentColor,view)) {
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
        !spectator&&(teamMode(view.mode)?view.winner%2===view.seat%2:view.winner===view.seat)
          ? "You win!"
          : teamMode(view.mode)?`Team ${view.winner%2?"B":"A"} wins!`:`${view.names[view.winner]} wins!`;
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
    send("findMatch",{name,ranked,mode:deck},res=>{if(res.waiting)setQueue(ranked?"Ranked":"Casual")});
  }
  const dialogs=<>
    {modal==="ladder"&&<Modal title={tier(rating)+" · "+rating+" points"} onClose={()=>setModal(null)}><strong>{standing}</strong>{season&&<><h3>Season {season.name}</h3><ScoreList scores={season.scores}/><h3>All-time ranking</h3></>}<p>Start at 1,000. Rating changes depend on opponents’ ratings; the first five placement matches have larger adjustments. Team rankings are separate. Leaving counts as a loss. Signed-in players keep their rank across devices. Guests use a browser rank.</p><ScoreList scores={scores} loading={busy} error={message}/></Modal>}<OverlayDialogs modal={modal} close={()=>setModal(null)} prefs={prefs} setPrefs={setPrefs} sound={sound}/>
    {modal==="scores"&&<Modal title="Online leaderboard" onClose={()=>setModal(null)}><ScoreList scores={scores} loading={busy&&scores===null} error={scores===null&&!busy?message:null}/></Modal>}</>;
  return <div className={`app-shell ${view?"game-shell":""}`}>
    <Header audioEnabled={prefs.sound} onAudioToggle={()=>setPrefs(p=>({...p,sound:!p.sound}))} player={name} connection={connected?"Connected":serverUrl?"Connecting":"Not configured"} onSettings={()=>setModal("settings")} onRules={()=>setModal("rules")} right={<><Button variant="ghost" onClick={backToMenu}>← Menu</Button>{room&&<span className="room-tag">{room.code}</span>}{room&&<Button variant="ghost" onClick={leaveRoom}>Leave</Button>}</>}/>
    {!view&&message&&<div className="notice online-message" role="status">{message}</div>}
    {queue&&!room&&<section className="panel stack"><h2>Searching · {queue}</h2><p>Waiting for another player in this queue.</p><Button onClick={()=>send("cancelSearch",{},()=>setQueue(""))}>Cancel search</Button></section>}
    {!queue&&!room&&!view&&<main className="online-main">
      {invite&&<section className="cup-strip" role="status"><strong>@{invite.from} invited you to {invite.mode}</strong><Button onClick={()=>{if(!name.trim()){setJoinCode(invite.code);document.getElementById("join-friend")?.scrollIntoView();setInvite(null)}else {setJoinCode(invite.code);send("joinRoom",{name,code:invite.code,password:joinPassword})}}}>Accept invitation</Button><Button variant="ghost" onClick={()=>setInvite(null)}>Dismiss</Button></section>}
      <section className="hero"><div className="hero-copy"><p className="eyebrow">ONLINE ARENA</p><h1>Bring your <span>friends.</span></h1><p>Create a room or join with a code. The chat panel opens when you take a seat. Join voice whenever you’re ready.</p></div><HeroCards/></section>
      <div className="online-grid">
        <section className="panel stack" id="create-room"><h2>Play online</h2><label className="field"><span>Your name</span><input maxLength={MAX_NAME_LENGTH} value={name} onChange={e=>setName(e.target.value)} placeholder="Player"/></label><Modes mode={deck} change={setDeck}/><div className="two-buttons"><Button disabled={!connected||busy||!name.trim()} onClick={()=>find(false)}>{teamMode(deck)?"Quick 2v2":"Quick match"}</Button><Button disabled={!connected||busy||!name.trim()} variant="secondary" onClick={()=>find(true)}>{teamMode(deck)?"Ranked 2v2":"Ranked duel"}</Button></div>
        <label className="field">Room password (optional)<input type="password" autoComplete="new-password" minLength={4} maxLength={64} value={roomPassword} onChange={e=>setRoomPassword(e.target.value)}/></label><label className="field"><span>Room format</span><select value={cup} onChange={e=>{setCup(Number(e.target.value));setListed(false);setPublicCup(false)}}><option value="0">Single match</option><option value="2">Private cup · First to 2 wins</option><option value="3">Private cup · First to 3 wins</option></select></label>
        {cup>0&&<label className="field-row"><input type="checkbox" checked={publicCup} onChange={e=>{setPublicCup(e.target.checked);setListed(e.target.checked)}}/> List as a public cup</label>}{cup>0&&<small>2–10 players · All players vote between rounds. Leaving the cup resets the standings.</small>}
        <details><summary>Room settings</summary><div className="stack">
        <label className="field">Time per turn<select value={seconds} onChange={e=>setSeconds(+e.target.value)}>{[0,5,10,15,20,30,60].map(v=><option key={v} value={v}>{v?v+" seconds":"Unlimited"}</option>)}</select></label>
        <label className="field">Starting cards<select value={size} onChange={e=>setSize(+e.target.value)}>{[5,7,9].map(v=><option key={v}>{v}</option>)}</select></label>
        <label><input type="checkbox" checked={rules.stack} disabled={deck!=="Classic"} onChange={e=>setRules(r=>({...r,stack:e.target.checked}))}/> Stack attacks (Classic)</label><label className="field">Cards drawn on pass<select value={rules.drawCount} onChange={e=>setRules(r=>({...r,drawCount:+e.target.value}))}>{[1,2,3].map(v=><option key={v}>{v}</option>)}</select></label><label><input type="checkbox" checked={rules.unoPenalty} onChange={e=>setRules(r=>({...r,unoPenalty:e.target.checked}))}/> One-card catch penalty</label><label><input type="checkbox" checked={rules.continueWithBots} disabled={!!cup} onChange={e=>setRules(r=>({...r,continueWithBots:e.target.checked}))}/> Continue casual match with bots if someone leaves (no rewards)</label><label><input type="checkbox" disabled={!!cup} checked={listed} onChange={e=>setListed(e.target.checked)}/> List publicly until the game starts</label></div></details><Button disabled={!connected||busy} variant="success" onClick={createRoom}>{cup?"Create private cup":"＋ Create room"}</Button></section>
        <section className="panel stack" id="join-friend"><h2>Join a friend</h2>
        <label className="field"><span>Player name</span><input maxLength={MAX_NAME_LENGTH} value={name} onChange={e=>setName(e.target.value)} placeholder="Enter your name"/></label>
        {message&&<p role="status">{message}</p>}
        <label className="field"><span>Room code</span><input className="room-code-input" maxLength={4} value={joinCode} onChange={e=>{setMessage("");setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))}} placeholder="ABCD"/></label><Button disabled={!connected||busy||!name.trim()||joinCode.length!==4} onClick={joinRoom}>Join room →</Button><label className="field">Room password (if required)<input type="password" autoComplete="off" maxLength={64} value={joinPassword} onChange={e=>setJoinPassword(e.target.value)}/></label><Button variant="secondary" disabled={!connected||busy||joinCode.length!==4} onClick={()=>send("watch",{code:joinCode,password:joinPassword})}>Watch room</Button><Button variant="ghost" onClick={()=>send("publicRooms",{},r=>{setOpen(r.open);setWatching(r.watching||[])})}>Browse public rooms</Button>{open?.length===0&&<p>No open rooms yet.</p>}{open?.map(r=><Button key={r.code} disabled={!name.trim()} variant="secondary" onClick={()=>send("joinRoom",{name,code:r.code})}>{r.mode}{r.cup?" · Cup to "+r.cup:""} · {r.count}/{r.capacity||10} · Join {r.code}</Button>)}{watching.map(r=><Button key={r.code} variant="ghost" onClick={()=>send("watch",{code:r.code})}>Watch {r.mode} · {r.count} players · {r.code}</Button>)}</section>
      </div><div className="social-stack stack"><Account connected={connected} setName={setName} prefs={prefs} setPrefs={setPrefs}/><Party connected={connected} mode={deck}/><Community connected={connected} setPrefs={setPrefs}/><Brackets mode={deck} connected={connected}/></div>
    </main>}
    {room?.recovering&&<div className="notice" role="status">Restoring saved room · all players must reconnect within two minutes. Timer paused.</div>}{room&&<div className="mode-line">{spectator?"Spectating":room.ranked?(teamMode(room.mode)?"Ranked 2v2":"Ranked duel"):room.quick?"Quick match":"Room "+room.code} · {room.mode} · {room.seconds?room.seconds+"s":"Untimed"} · {room.size} cards · {ping==null?"Checking connection":ping+" ms"+(transport?" · "+(transport==="websocket"?"WebSocket":"Polling fallback"):"")}{away&&" · Reconnecting "+away}{gameOver&&" · Rematch votes "+room.votes.length+"/"+room.players.length}</div>}
    {spectator&&<div className="notice">Spectator view · Take a player seat to use chat and voice.</div>}
    {room?.bracket&&<div className="notice">Competition match · after finishing, leave the room and refresh your bracket.</div>}{room?.cup&&<section className="cup-strip" aria-label="Cup standings"><strong>🏆 {room.cup.champion!=null?room.players[room.cup.champion]?.name+" wins the cup":"Private cup · First to "+room.cup.target}</strong>{room.players.map((p,i)=><span key={p.id}>{p.name} <b>{room.cup.wins[i]||0}</b></span>)}{gameOver&&<small>{room.votes.length}/{room.players.length} ready</small>}</section>}
    {room&&me&&<RoomComms key={room.code} room={room} onHidden={setHiddenComms} target={view&&!gameOver?talkTarget:null} inMatch={!!view&&!gameOver}/>}
    {room&&view&&!spectator&&<div className="reactions">{["👏","🔥","😂","😮","💚","Good game!","Nice move!","One more?",...emotes.filter((_,i)=>prefs.collection?.emote==="emote-"+i)].map(e=><button key={e} onClick={()=>socket.emit("react",e)}>{e}</button>)}</div>}
    {room&&reaction&&<div className="reaction" role="status">{reaction}</div>}
    {room&&!view&&room.quick&&<div className="notice">Opponent left. Leave to start another search.</div>}
    {room&&!view&&!room.quick&&<main className="online-main">
      <div className="online-grid">
        <section className="panel stack"><p className="eyebrow">INVITE YOUR FRIENDS</p><h2>Room ready</h2><div className="room-code">{room.code}</div><Button variant="secondary" onClick={copyCode}>{copied?"Copied!":"Copy room code"}</Button><Button variant="secondary" onClick={async()=>{const url=location.origin+"/online?mode=join&code="+room.code;try{await navigator.clipboard.writeText(url);setMessage("Invite link copied.")}catch{setMessage(url)}}}>Copy invite link</Button><Invite code={room.code} send={send}/><FriendInvites/>{!spectator&&!isHost&&<Button onClick={()=>send("ready")}>{room.players.find(p=>p.id===socket.id)?.ready?"Mark not ready":"Ready up"}</Button>}<p>{room.players.length<2?"Waiting for at least one more player.":isHost?"Start whenever everyone is ready.":"Waiting for the host to start."}</p>
          {isHost&&<Button disabled={busy||room.players.length<2||room.players.some(p=>!p.ready||p.offline)} onClick={startGame}>Start match →</Button>}
        </section>
        <section className="panel stack"><div className="section-head"><h2>Players</h2><span className="room-tag">{room.players.length}/10</span></div>
          {room.players.map(p=><div className="room-player" key={p.id}><span className="profile-avatar" style={itemById(p.cosmetics?.avatar)?{background:"hsl("+itemById(p.cosmetics.avatar).hue+" 70% 45%)"}:undefined}>{p.avatar||p.name.slice(0,1).toUpperCase()}</span><b>{p.cosmetics?.title&&<small>{itemById(p.cosmetics.title)?.name} · </small>}{p.name}{p.id===socket.id?" (you)":""}</b><small>{p.bot?"BOT":p.offline?"AWAY":p.isHost?"HOST":p.ready?"READY":"WAITING"}</small>{isHost&&!p.isHost&&!p.offline&&!room.quick&&!room.recovering&&<div className="host-actions"><button onClick={()=>send("hostControl",{id:p.id,action:"mute"})}>{p.chatMuted?"Allow chat":"Mute chat"}</button><button onClick={()=>send("hostControl",{id:p.id,action:"transfer"})}>Make host</button><button onClick={()=>{if(window.confirm("Remove this player?"))send("hostControl",{id:p.id,action:"kick"})}}>Kick</button></div>}</div>)}
        </section>
      </div>
    </main>}
    {room&&view&&<GameBoard matchId={view.matchId} quality={prefs.dataSaver?"low":prefs.quality} commsRef={me&&!spectator?setTalkTarget:null} duration={view.duration} rules={view} event={view.lastEvent} motion={prefs.motion} deadline={view.turnDeadline} clockOffset={view.clockOffset} names={view.names} counts={view.handCounts} current={view.currentPlayer} seat={view.seat} winner={view.winner} top={view.top} currentColor={view.currentColor} drawCount={view.drawCount} direction={view.direction} status={status} notice={message||(busy?"Waiting for server…":"")} lastAction={view.lastAction} history={history} hand={view.myHand} canInteract={myTurn&&!busy&&!view.recovering} onCard={handleCardClick} onDraw={drawCard} selected={pendingWildId} onChoose={color=>sendPlay(pendingWildId,color)} onCancel={()=>setPendingWildId(null)} canCall={!spectator&&!view.out?.includes(view.seat)&&!view.recovering&&!gameOver&&!busy&&((myTurn&&view.myHand.length===2&&view.unoCalledBy!==view.seat)||view.unoPending===view.seat)} onCall={()=>send("callUno",{matchId:view.matchId,eventId:view.lastEvent?.id})} canCatch={!view.out?.includes(view.seat)&&!view.recovering&&!spectator&&!gameOver&&!busy&&view.unoPending!=null&&view.unoPending!==view.seat} onCatch={()=>send("catchUno",{matchId:view.matchId,eventId:view.lastEvent?.id})} onReplay={!room.bracket&&!spectator&&!room.votes.includes(view.seat)?()=>send("vote",{matchId:view.matchId}):null} replayLabel={room.cup?(room.cup.champion!=null?"Vote for new cup":"Vote for next round"):"Vote for rematch"} onExit={leaveRoom} heading={spectator?"Spectating":"Your hand"} waiting={spectator?"Hands are private":null} waitingReplay="Waiting for rematch votes." isYouWinner={!spectator&&gameOver&&(teamMode(view.mode)?view.winner%2===view.seat%2:view.winner===view.seat)}/>}
    {(!view||gameOver)&&<section className="online-score-panel panel stack"><div className="section-head"><h2>Online leaderboard</h2><span className="preset-symbol">♛</span></div><Button variant="secondary" onClick={openScores} disabled={!connected||busy}>View rankings</Button><small><a href="/help.html">Help &amp; support</a> · <a href="/privacy.html">Privacy</a></small><Button variant="secondary" disabled={!connected||busy} onClick={()=>{setModal("ladder");setScores(null);send("ladder",{team:teamMode(deck)},r=>{setScores(r.scores);setRating(r.mine);setSeason({name:r.season+" · "+r.region+" · Placement "+r.placements+"/5",scores:r.seasonScores});setStanding(r.position?"Your rank · #"+r.position+" of "+r.total:"Complete a ranked duel to place")})}}>Ranked leaderboard</Button></section>}
    {dialogs}
  </div>;
}
function FriendInvites(){
  const [friends,setFriends]=useState([])
  const [note,setNote]=useState("")
  useEffect(()=>{
    if(!localStorage.getItem("ccAccess"))return
    const refresh=()=>socket.timeout(5000).emit("account",{action:"me"},(err,r)=>{if(!err&&r?.user)setFriends(r.user.online)})
    refresh()
    socket.on("friendChange",refresh)
    return ()=>socket.off("friendChange",refresh)
  },[])
  if(!friends.length)return null
  return <div className="stack"><strong>Online friends</strong>{friends.map(n=><Button key={n} variant="secondary" onClick={()=>socket.timeout(5000).emit("inviteFriend",n,(err,r)=>setNote(err?"Try again":r.ok?"Invited @"+n:r.error))}>Invite @{n}</Button>)}<small role="status">{note}</small></div>
}
export default OnlineLobby;

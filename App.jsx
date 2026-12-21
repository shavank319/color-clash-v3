import Profile from "./components/Profile";
import {finish,profile} from "./game/profile";
import { useEffect, useState, useRef, useCallback } from "react";
import { createGame, playCard, drawForCurrentPlayer, canPlay, describeCard, playerName, callUno, catchUno, expireTurn, TURN_DURATION_MS } from "./game/engine";
import { takeAiTurn } from "./game/ai";
import { usePreferences, useGameAudio, useMatchFeedback } from "./game/preferences";
import { db } from "./firebase";
import { doc, setDoc, collection, query, orderBy, limit, getDocs, increment } from "firebase/firestore";
import Button from "./components/Button";
import Card from "./components/Card";
import { Brand, Header, Modal, OverlayDialogs, HeroCards, ScoreList, GameBoard } from "./components/Arcade";

const SEAT_LABELS={human:"Human",easy:"Easy AI",medium:"Medium AI",hard:"Hard AI"};
const counts=Array.from({length:9},(_,i)=>i+2);
function isWild(card){return card.type==="wild"||card.type==="wild4"}

function App(){
  const [guestName,setGuestName]=useState(()=>localStorage.getItem("guestName") || "");
  const [nameInput,setNameInput]=useState("");
  const [seats,setSeats]=useState(["human","medium","medium"]);
  const [game,setGame]=useState(null);
  const [history,setHistory]=useState([]);
  const [pendingWildId,setPendingWildId]=useState(null);
  const [notice,setNotice]=useState("");
  const [revealedSeat,setRevealedSeat]=useState(null);
  const [joinCodeInput,setJoinCodeInput]=useState("");
  const [modal,setModal]=useState(null);
  const [prefs,setPrefs]=usePreferences();
  const sound=useGameAudio(prefs);
  const [leaderboard,setLeaderboard]=useState([]);
  const [scoreError,setScoreError]=useState("");
  const [scoresLoading,setScoresLoading]=useState(false);
  const [mode,setMode]=useState("Classic");
  const [seconds,setSeconds]=useState(15);
  const [size,setSize]=useState(7);
  const [rounds,setRounds]=useState([]);
  const duration=mode==="Blitz"?10000:mode==="Custom"?seconds*1000:mode==="Practice"?0:TURN_DURATION_MS;
  const team=mode==="Teams";
  const series=mode==="Tournament";
  const mine=seats.indexOf("human");
  const won=game?.winner!=null&&mine>=0&&(team?mine%2===game.winner%2:mine===game.winner);
  const matchId=useRef("");
  const savedResult=useRef(false);
  const gameRef=useRef(null);
  const deadlineRef=useRef(null);
  const [turnClock,setTurnClock]=useState(null);
  const humanSeatCount=seats.filter(s=>s==="human").length;
  const getPlayerName=index=>index===0 && seats[index]==="human"?guestName:seats[index]==="human"?playerName(index):`Bot ${index+1} · ${SEAT_LABELS[seats[index]].replace(" AI","")}`;

  const updateGame=useCallback((next)=>{
    if(next===gameRef.current)return;
    gameRef.current=next;
    setGame(next);
    setHistory(prev=>[next.lastAction,...prev].filter(Boolean).slice(0,12));
  },[]);
  // Reset only when a new turn begins; UNO actions and settings never grant extra time.
  const turnReady=!!game && game.winner===null && (seats[game.currentPlayer]!=="human" || humanSeatCount===1 || revealedSeat===game.currentPlayer);
  const turnNumber=game?.turnNumber;
  const turnPlayer=game?.currentPlayer;
  const turnDeadline=turnReady&&turnClock?.turnNumber===turnNumber&&turnClock?.turnPlayer===turnPlayer?turnClock.deadline:null;
  useEffect(()=>{
    if(!turnReady){deadlineRef.current=null;setTurnClock(null);return;}
    if(!duration){deadlineRef.current=Infinity;setTurnClock(null);return;}
    const deadline=Date.now()+duration;
    deadlineRef.current=deadline;
    setTurnClock({deadline,turnNumber,turnPlayer});
    const timer=setTimeout(()=>{
      const latest=gameRef.current;
      if(!latest || latest.winner!==null || latest.turnNumber!==turnNumber || latest.currentPlayer!==turnPlayer || deadlineRef.current!==deadline)return;
      deadlineRef.current=null;
      setPendingWildId(null);setNotice("");
      updateGame(expireTurn(latest));
    },duration);
    return ()=>{clearTimeout(timer);if(deadlineRef.current===deadline)deadlineRef.current=null;};
  },[turnReady,turnNumber,turnPlayer,updateGame,duration]);

  // Prevent clicks queued after the deadline from playing in an expired turn.
  function beforeTurnDeadline(){
    if(gameRef.current!==game || deadlineRef.current===null)return false;
    if(Date.now()<deadlineRef.current)return true;
    deadlineRef.current=null;
    setPendingWildId(null);setNotice("");
    updateGame(expireTurn(game));
    return false;
  }

  useMatchFeedback({haptics:prefs.haptics,seat:humanSeatCount===1?seats.indexOf("human"):game?.lastEvent?.actor,event:game?.lastEvent,winner:game?.winner,won:humanSeatCount!==1||won,deadline:turnDeadline,yourTurn:turnReady&&seats[turnPlayer]==="human",sound});

  useEffect(()=>{
    if(!game||game.winner!==null||seats[game.currentPlayer]==="human")return;
    const timer=setTimeout(()=>{
      if(gameRef.current!==game || deadlineRef.current===null || Date.now()>=deadlineRef.current)return;
      const next=takeAiTurn(game,seats[game.currentPlayer]);
      updateGame(next);
    },prefs.motion?820:330);
    return ()=>clearTimeout(timer);
  },[game,seats,prefs.motion,updateGame]);

  useEffect(()=>{
    if(modal!=="scores")return;
    let active=true;
    async function fetchScores(){
      setScoresLoading(true);setScoreError("");
      try{
        const snap=await getDocs(query(collection(db,"scores"),orderBy("wins","desc"),limit(10)));
        if(active)setLeaderboard(snap.docs.map(d=>d.data()));
      }catch(err){console.error(err);if(active)setScoreError("Leaderboard unavailable. Please try again.");}
      finally{if(active)setScoresLoading(false);}
    }
    fetchScores();
    return ()=>{active=false};
  },[modal]);
  useEffect(()=>{
    if(!game||game.winner===null||savedResult.current)return;
    savedResult.current=true;
    if(humanSeatCount===1)finish(guestName,matchId.current,mode,won);
    if(seats[game.winner]!=="human")return;
    const name=game.winner===0?guestName:playerName(game.winner);
    setDoc(doc(db,"scores",name.toLowerCase().replaceAll("/","%2F")),{name,wins:increment(1)},{merge:true}).catch(err=>{
      console.error(err);setNotice("Match complete, but your leaderboard score could not be saved.");
    });
  },[game,seats,guestName,humanSeatCount,mode,won]);

  function startGame(){
    savedResult.current=false;
    matchId.current=String(Date.now());
    setRounds(series&&game&&rounds.filter(i=>i===game.winner).length<1?[...rounds,game.winner]:[]);
    const next=createGame(seats.length,mode==="Custom"?size:7);gameRef.current=next;setGame(next);setHistory([next.lastAction]);setPendingWildId(null);setNotice("");setRevealedSeat(null);
  }
  function backToSetup(){
    if(game&&game.winner===null&&!window.confirm("Leave this match? Your progress will be lost."))return;
    gameRef.current=null;setGame(null);setHistory([]);setPendingWildId(null);setNotice("");setRevealedSeat(null);
  }
  function joinRoom(e){
    e.preventDefault();
    const code=joinCodeInput.trim().toUpperCase();
    if(!/^[A-Z0-9]{4}$/.test(code))return setNotice("Enter a valid four-character room code.");
    window.location.assign("/online?mode=join&code="+encodeURIComponent(code));
  }
  const dialogs=<OverlayDialogs modal={modal} close={()=>setModal(null)} prefs={prefs} setPrefs={setPrefs} sound={sound}/>;

  if(!guestName)return <main className="login-shell">
    <div className="login-card">
      <div className="login-art"><Brand/><HeroCards/></div>
      <div className="login-text"><div><p className="eyebrow">ENTER THE ARENA</p><h1>Make your move.</h1><p>Play with friends, take on AI, or start an online room.</p></div>
        <form onSubmit={e=>{e.preventDefault();const name=nameInput.trim();if(!name)return setNotice("Please enter your name.");localStorage.setItem("guestName",name);setGuestName(name);setNotice("");}}>
          <label className="field"><span>Player name</span><input required maxLength={12} value={nameInput} onChange={e=>setNameInput(e.target.value)} placeholder="Enter your name" autoComplete="nickname"/></label>
          {notice&&<div className="notice" role="alert">{notice}</div>}<Button type="submit" className="btn-wide">Enter Color Clash →</Button>
        </form>
        <Button variant="ghost" onClick={()=>setModal("rules")}>How to play</Button>
      </div>
    </div>{dialogs}
  </main>;

  const header=(right)=> <Header audioEnabled={prefs.sound} onAudioToggle={()=>setPrefs(p=>({...p,sound:!p.sound}))} player={guestName} right={right} onRules={()=>setModal("rules")} onSettings={()=>setModal("settings")}/>;
  if(!game)return <div className="app-shell">
    {header(<Button variant="ghost" onClick={()=>{localStorage.removeItem("guestName");setGuestName("");setNameInput("");}}>Change name</Button>)}
    <section className="hero"><div className="hero-copy"><p className="eyebrow">PLAY YOUR NEXT MATCH</p><h1>Ready to <span>clash?</span></h1><p>Match colors, play your action cards and empty your hand first.</p></div><HeroCards/></section>
    <div className="menu-grid">
      <section className="panel stack"><div className="section-head"><h2>Local match</h2><span className="room-tag">{seats.length} players</span></div>
        <label className="field"><span>Game mode</span><select value={mode} onChange={e=>{setMode(e.target.value);if(e.target.value==="Teams")setSeats(["human","medium","medium","medium"]);if(e.target.value==="Practice")setSeats(["human","easy"])}}>{["Classic","Blitz","Custom","Practice","Teams","Tournament"].map(m=><option key={m}>{m}</option>)}</select></label>
        <p>{{Classic:"15 seconds per turn.",Blitz:"10 seconds per turn.",Practice:"No timer. Try a move at your own pace.",Teams:"2 vs 2. Seats 1 and 3 play against 2 and 4. Either teammate can win.",Tournament:"First player to win two rounds wins the series.",Custom:"Choose your time limit and starting hand."}[mode]}</p>
        {mode==="Custom"&&<div className="two-buttons"><label className="field">Seconds<select value={seconds} onChange={e=>setSeconds(+e.target.value)}>{[10,15,30,60].map(v=><option key={v}>{v}</option>)}</select></label><label className="field">Cards<select value={size} onChange={e=>setSize(+e.target.value)}>{[5,7,9].map(v=><option key={v}>{v}</option>)}</select></label></div>}
        {!team&&<><div className="preset-grid">
          <button className={`preset-button ${humanSeatCount===1?"active":""}`} onClick={()=>setSeats(["human","medium","medium"])}><span className="preset-symbol">◈</span><strong>Solo vs AI</strong><small>Practice your game</small></button>
          <button className={`preset-button ${humanSeatCount>1?"active":""}`} onClick={()=>setSeats(["human","human","human"])}><span className="preset-symbol">◉◉</span><strong>Pass & play</strong><small>On one device</small></button>
          <button className={`preset-button ${humanSeatCount===0?"active":""}`} onClick={()=>setSeats(["easy","medium","hard"])}><span className="preset-symbol">✦</span><strong>AI showdown</strong><small>Watch the bots</small></button>
        </div>
        <div className="field"><span>Number of players</span><div className="count-grid">{counts.map(n=><button key={n} className="count-btn" aria-pressed={seats.length===n} onClick={()=>setSeats(old=>Array.from({length:n},(_,i)=>old[i]??(humanSeatCount<=1?"medium":"human")))}>{n}</button>)}</div></div>
        </>}<div className="field"><span>Choose player types</span><div className="seat-config">{seats.map((s,i)=><label className="seat-setting" key={i}><span className="seat-name">Player {i+1}</span><select aria-label={`Player ${i+1} type`} value={s} onChange={e=>setSeats(old=>old.map((v,j)=>j===i?e.target.value:v))}>{Object.entries(SEAT_LABELS).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>)}</div></div>
        <Button className="btn-wide" onClick={startGame}>{humanSeatCount===1?"Start solo match":humanSeatCount===0?"Start AI showdown":"Start local match"} →</Button>
      </section>
      <div className="stack">
        <section className="panel stack"><div className="field-row"><b>{guestName} · Level {1+Math.floor(profile(guestName).xp/200)}</b><Button variant="secondary" onClick={()=>setModal("profile")}>My profile</Button></div></section>
        <section className="panel stack"><div className="section-head"><h2>Online multiplayer</h2><span className="connection-chip online"><i/>2–10 players</span></div><Button onClick={()=>window.location.assign("/online")}>Quick match & ranked</Button><Button variant="success" className="btn-wide" onClick={()=>window.location.assign("/online?mode=create")}>＋ Create online room</Button><div className="split-line"/><form className="stack" onSubmit={joinRoom}><label className="field"><span>Room code</span><input className="room-code-input" required maxLength={4} value={joinCodeInput} onChange={e=>setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))} placeholder="ABCD"/></label><Button variant="secondary" type="submit" className="btn-wide">Join room →</Button></form>{notice&&<div className="notice" role="status">{notice}</div>}</section>
        <section className="panel stack"><div className="section-head"><h2>Leaderboard</h2><span className="preset-symbol">♛</span></div><p>See the top winners in local matches.</p><Button variant="secondary" onClick={()=>setModal("scores")}>View rankings</Button></section>
      </div>
    </div>
    {modal==="profile"&&<Modal title={guestName} onClose={()=>setModal(null)}><Profile name={guestName}/></Modal>}
    {modal==="scores"&&<Modal title="Local-match leaderboard" onClose={()=>setModal(null)}><ScoreList scores={leaderboard} loading={scoresLoading} error={scoreError}/></Modal>}
    {dialogs}
  </div>;

  const over=game.winner!==null,current=game.currentPlayer;
  const currentIsHuman=!over&&seats[current]==="human";
  const humanTurn=currentIsHuman&&(humanSeatCount===1||revealedSeat===current);
  const handOwner=humanSeatCount===1?seats.indexOf("human"):currentIsHuman?current:null;
  const hand=!over&&handOwner!==null?game.hands[handOwner]:[];
  const top=game.discardPile.at(-1);
  function onCard(card){
    if(over||!humanTurn||!beforeTurnDeadline())return;
    if(!canPlay(card,hand,top,game.currentColor)){sound("invalid");return setNotice(`${describeCard(card)} cannot be played on this color or number.`);}
    if(isWild(card)){setPendingWildId(card.id);setNotice("");return;}
    setPendingWildId(null);setNotice("");updateGame(playCard(game,card.id));
  }
  function onChoose(color){
    if(!humanTurn||pendingWildId===null||!beforeTurnDeadline())return;
    const next=playCard(game,pendingWildId,color);if(next===game)return setNotice("That card cannot be played.");
    setPendingWildId(null);setNotice("");updateGame(next);
  }
  function onDraw(){
    if(!humanTurn||!beforeTurnDeadline())return;
    setNotice("");setPendingWildId(null);updateGame(drawForCurrentPlayer(game));
  }
  if(currentIsHuman&&!humanTurn)return <div className="app-shell">{header(<Button variant="ghost" onClick={backToSetup}>Exit</Button>)}<section className="panel pass-panel"><div className="lock-card"><Card faceDown/></div><p className="eyebrow">PRIVATE HAND</p><h1>{getPlayerName(current)}'s turn</h1><p>Pass the device to {getPlayerName(current)}. Their hand is hidden until they're ready. The 15-second timer starts when they tap Ready.</p><Button className="btn-wide" onClick={()=>setRevealedSeat(current)}>I'm ready →</Button></section>{dialogs}</div>;
  const names=seats.map((_,i)=>(team?(i%2?"B · ":"A · "):"")+getPlayerName(i));
  const results=over?[...rounds,game.winner]:rounds;
  const champion=over&&series&&results.filter(i=>i===game.winner).length>=2;
  const labelAction=(action)=>action?.replace(/Player (\d+)/g,(match,n)=>names[Number(n)-1]||match);
  const status=over?`${names[game.winner]} wins!`:humanTurn?`${names[current]}'s turn`:`${names[current]} is thinking`;
  return <div className="app-shell game-shell">
    {header(<Button variant="ghost" onClick={backToSetup}>Exit match</Button>)}
    {series&&<div className="mode-line">{champion?names[game.winner]+" wins the tournament!":"Round "+(rounds.length+1)} · {names.map((n,i)=>n+" "+results.filter(x=>x===i).length).join(" / ")}</div>}
    {team&&<div className="mode-line">{over?"Team "+(game.winner%2?"B":"A")+" wins!":"Team A vs Team B"}</div>}
    <GameBoard duration={duration} replayLabel={series?(champion?"New tournament":"Next round"):undefined} event={game.lastEvent} motion={prefs.motion} deadline={turnDeadline} names={names} counts={game.hands.map(h=>h.length)} bots={seats.map(s=>s!=="human")} current={current} seat={handOwner} winner={game.winner} top={top} currentColor={game.currentColor} drawCount={game.drawPile.length} direction={game.direction} status={status} notice={notice} lastAction={labelAction(game.lastAction)} history={history.map(labelAction)} hand={hand} canInteract={humanTurn} onCard={onCard} onDraw={onDraw} selected={pendingWildId} onChoose={onChoose} onCancel={()=>setPendingWildId(null)} canCall={!over&&handOwner!==null&&((humanTurn&&hand.length===2&&game.unoCalledBy!==handOwner)||game.unoPending===handOwner)} onCall={()=>{if(beforeTurnDeadline())updateGame(callUno(game,handOwner));}} canCatch={!over&&handOwner!==null&&game.unoPending!=null&&game.unoPending!==handOwner} onCatch={()=>{if(beforeTurnDeadline())updateGame(catchUno(game,handOwner));}} onReplay={startGame} onExit={backToSetup} heading={handOwner!==null?`${names[handOwner]}'s hand`:"Opponent's turn"} waiting={!currentIsHuman&&!over?"AI is choosing a card…":null} isYouWinner={humanSeatCount===1 && won}/>
    {dialogs}
  </div>;
}
export default App;

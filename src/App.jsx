import ModePractice from "./components/ModePractice"
import {readSave,writeSave,clearSave} from "./game/save";
import Tutorial from "./components/Tutorial";
import Modes from "./components/Modes";
import {modes,teamMode,modeClock} from "./game/modes";
import Profile from "./components/Profile";
import {finish,profile,frame} from "./game/profile";
import { useEffect, useState, useRef, useCallback } from "react";
import { createGame, playCard, drawForCurrentPlayer, canPlay, describeCard, playerName, callUno, catchUno, expireTurn, TURN_DURATION_MS } from "./game/engine";
import { takeAiTurn } from "./game/ai";
import { usePreferences, useGameAudio, useMatchFeedback } from "./game/preferences";
import Button from "./components/Button";
import Card from "./components/Card";
import { Brand, Header, Modal, OverlayDialogs, HeroCards, ScoreList, GameBoard } from "./components/Arcade";

const SEAT_LABELS={collector:"Collector AI",sprinter:"Sprinter AI",trickster:"Trickster AI",patient:"Patient AI",master:"Master AI",adaptive:"Adaptive AI",human:"Human",easy:"Easy AI",medium:"Medium AI",hard:"Hard AI",aggressive:"Aggressive AI",defensive:"Defensive AI",random:"Unpredictable AI",expert:"Expert AI",strategic:"Strategic AI"};
const counts=Array.from({length:9},(_,i)=>i+2);
function isWild(card){return card.type==="wild"||card.type==="wild4"}

function App({initialCount=null,initialMode=""}={}){
  const [picked,setPicked]=useState(counts.includes(initialCount));
  const [guestName,setGuestName]=useState(()=>localStorage.getItem("guestName") || (location.protocol==="file:"?"Player":""));
  const [nameInput,setNameInput]=useState("");
  const [seats,setSeats]=useState(()=>Array.from({length:counts.includes(initialCount)?initialCount:3},(_,i)=>i?"medium":"human"));
  const [game,setGame]=useState(null);
  const [saved,setSaved]=useState(()=>readSave(localStorage.getItem("guestName")||"Player"));
  const [history,setHistory]=useState([]);
  const [pendingWildId,setPendingWildId]=useState(null);
  const [notice,setNotice]=useState("");
  const [revealedSeat,setRevealedSeat]=useState(null);
  const [joinCodeInput,setJoinCodeInput]=useState("");
  const [modal,setModal]=useState(null);
  const [prefs,setPrefs]=usePreferences();
  const sound=useGameAudio(prefs,game?.mode,game?.dark);
  const [leaderboard,setLeaderboard]=useState([]);
  const [scoreError,setScoreError]=useState("");
  const [scoresLoading,setScoresLoading]=useState(false);
  const [mode,setMode]=useState(initialMode);
  const [seconds,setSeconds]=useState(15);
  const [size,setSize]=useState(7);
  const [custom,setCustom]=useState({stack:false,drawCount:1,unoPenalty:true});
  const [rounds,setRounds]=useState([]);
  const [campaign,setCampaign]=useState(-1);
  const challenges=[["Classic",2,"medium"],["Speed Clash",3,"hard"],["Dimension Flip",3,"master"],["Mystery Cards",4,"master"],["Chaos",4,"master"],["Survival",4,"master"],["Pulse Arena",4,"adaptive"],["Hardcore",4,"adaptive"],["Battle Royale",6,"adaptive"]];
  const duration=["Blitz","Speed Clash"].includes(mode)?5000:mode==="Custom"?seconds*1000:mode==="Practice"?0:modeClock(mode)*1000;
  const team=teamMode(mode);
  const series=mode==="Tournament";
  const mine=seats.indexOf("human");
  const won=game?.winner!=null&&mine>=0&&(team?mine%2===game.winner%2:mine===game.winner);
  const matchId=useRef("");
  const savedResult=useRef(false);
  const replay=useRef([]);
  const gameRef=useRef(null);
  const deadlineRef=useRef(null);
  const [turnClock,setTurnClock]=useState(null);
  const humanSeatCount=seats.filter(s=>s==="human").length;
  const getPlayerName=index=>index===0 && seats[index]==="human"?guestName:seats[index]==="human"?playerName(index):`Bot ${index+1} · ${SEAT_LABELS[seats[index]].replace(" AI","")}`;

  const updateGame=useCallback((next)=>{
    if(next===gameRef.current)return;
    replay.current=[...replay.current.slice(-99),frame(next)];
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

  useMatchFeedback({matchId:matchId.current,haptics:prefs.haptics,seat:humanSeatCount===1?seats.indexOf("human"):game?.lastEvent?.actor,event:game?.lastEvent,winner:game?.winner,won:humanSeatCount!==1||won,deadline:turnDeadline,yourTurn:turnReady&&seats[turnPlayer]==="human",sound});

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
        const rows=JSON.parse(localStorage.getItem("ccLocalWins")||"[]");
        if(active)setLeaderboard(rows.sort((a,b)=>b.wins-a.wins).slice(0,10));
      }catch(err){console.error(err);if(active)setScoreError("Leaderboard unavailable. Please try again.");}
      finally{if(active)setScoresLoading(false);}
    }
    fetchScores();
    return ()=>{active=false};
  },[modal]);
  useEffect(()=>{
    if(!game||game.winner===null||savedResult.current)return;
    savedResult.current=true;
    if(campaign>=0&&won)localStorage.setItem("ccCampaign:"+guestName,String(Math.max(campaign+1,Number(localStorage.getItem("ccCampaign:"+guestName)||0))));
    if(humanSeatCount===1)finish(guestName,matchId.current,mode,won,replay.current);
    const winningHumans=seats.flatMap((kind,i)=>kind==="human"&&(team?i%2===game.winner%2:i===game.winner)?[i]:[]);
    if(!winningHumans.length)return;
    try{
      const rows=JSON.parse(localStorage.getItem("ccLocalWins")||"[]")
      for(const i of winningHumans){
        const name=i===0?guestName:playerName(i);
        const row=rows.find(x=>x.name===name)
        if(row)row.wins++;else rows.push({name,wins:1})
      }
      localStorage.setItem("ccLocalWins",JSON.stringify(rows))
    }catch{setNotice("Local score storage unavailable.")}
  },[game,seats,guestName,humanSeatCount,mode,won]);

  useEffect(()=>{
    if(!game)return
    if(game.winner!==null){clearSave(guestName);setSaved(null);return}
    const payload={game,seats,mode,seconds,size,custom,rounds,campaign,matchId:matchId.current,history,replay:replay.current}
    if(writeSave(guestName,payload))setSaved(payload)
  },[game,guestName,seats,mode,seconds,size,custom,rounds,campaign,history]);
  useEffect(()=>{if(!game)setSaved(readSave(guestName))},[guestName,game]);
  function resumeGame(){
    const v=readSave(guestName)
    if(!v)return setNotice("Saved game is unavailable.")
    savedResult.current=false;matchId.current=v.matchId||String(Date.now());replay.current=v.replay||[];gameRef.current=v.game
    setSeats(v.seats);setMode(v.mode);setSeconds(v.seconds??15);setSize(v.size||7);setCustom(v.custom||{});setRounds(v.rounds||[]);setCampaign(v.campaign??-1);setPicked(true);setGame(v.game);setHistory(v.history||[]);setPendingWildId(null);setRevealedSeat(null);setNotice("Saved match restored. Turn timer restarted.")
  }
  function startGame(){
    savedResult.current=false;
    matchId.current=String(Date.now());
    setRounds(series&&game&&rounds.filter(i=>i===game.winner).length<1?[...rounds,game.winner]:[]);
    const next=createGame(seats.length,mode==="Custom"?size:mode==="Hardcore"?9:7,mode,mode==="Custom"?custom:{},game?.winner!=null&&game.mode===mode&&game.numPlayers===seats.length?((game.starter??0)+1)%seats.length:0);replay.current=[frame(next)];gameRef.current=next;setGame(next);setHistory([next.lastAction]);setPendingWildId(null);setNotice("");setRevealedSeat(null);
  }
  function startChallenge(i){
    const [m,n,ai]=challenges[i]
    setCampaign(i);setMode(m);setSeats(Array.from({length:n},(_,j)=>j?ai:"human"));setPicked(true);setModal(null)
    savedResult.current=false;matchId.current=crypto.randomUUID?.()||String(Date.now())
    const next=createGame(n,m==="Hardcore"?9:7,m);gameRef.current=next;replay.current=[frame(next)];setGame(next);setHistory([next.lastAction]);setPendingWildId(null);setNotice("");setRevealedSeat(null)
  }
  function backToSetup(){
    if(game&&game.winner===null&&!window.confirm("Return to menu? This unfinished local match will be saved on this device."))return;
    setCampaign(-1);gameRef.current=null;setGame(null);setHistory([]);setPendingWildId(null);setNotice("");setRevealedSeat(null);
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
      <div className="login-text"><div><p className="eyebrow">COLOR CLASH · Final</p><h1>Enter the arena</h1><p>Enter a name to play or start a room with chat and voice.</p></div>
        <form onSubmit={e=>{e.preventDefault();const name=nameInput.trim();if(!name)return setNotice("Please enter your name.");localStorage.setItem("guestName",name);setGuestName(name);setNotice("");if(e.nativeEvent.submitter?.name==="talk")window.location.assign("/online?mode=create");}}>
          <label className="field"><span>Player name</span><input required maxLength={12} value={nameInput} onChange={e=>setNameInput(e.target.value)} placeholder="Enter your name" autoComplete="nickname"/></label>
          {notice&&<div className="notice" role="alert">{notice}</div>}<Button type="submit" className="btn-wide">Enter Color Clash →</Button>
          {location.protocol!=="file:"&&<Button name="talk" type="submit" variant="success">Start a Chat &amp; Voice room</Button>}
        </form>
        <Button variant="ghost" onClick={()=>setModal("rules")}>How to play</Button>
      </div>
    </div>{dialogs}
  </main>;

  const header=(right)=> <Header audioEnabled={prefs.sound} onAudioToggle={()=>setPrefs(p=>({...p,sound:!p.sound}))} player={guestName} right={right} onRules={()=>setModal("rules")} onSettings={()=>setModal("settings")}/>;
  if(!game)return <div className="app-shell">
    {header(<Button variant="ghost" onClick={()=>{setPicked(false);setMode("");localStorage.removeItem("guestName");setGuestName("");setNameInput("");}}>Change name</Button>)}
    {modal==="deck"&&<Modal title="Choose your mode" onClose={()=>setModal(null)}>
      <div className="deck-step pick-dialog">
        <p className="eyebrow">{seats.length} PLAYERS · Final</p>
        <Modes local mode={mode} change={m=>{setMode(m);if(teamMode(m)&&![4,6,8].includes(seats.length))setSeats(["human","medium","medium","medium"])}}/>
        <Button disabled={!mode} onClick={()=>{if(team&&![4,6,8].includes(seats.length)){setSeats(["human","master","master","master"]);setModal(null);return}setModal(null);if(mode!=="Custom")startGame()}}>{mode==="Custom"?"Configure custom match":mode?"Start "+mode:"Select a mode"}</Button>
        <Button variant="ghost" onClick={()=>setModal(null)}>Back to player settings</Button>
      </div>
    </Modal>}
    {initialMode&&mode&&picked?<section className="launch-now"><p className="eyebrow">COLOR CLASH · Final · {seats.length} PLAYERS</p><h1>{mode}</h1><Button onClick={startGame}>Play {mode} →</Button></section>:<section className="hero"><div className="hero-copy"><p className="eyebrow">COLOR CLASH · Final</p><h1>Ready to <span>clash?</span></h1><p>Pick the number of players, then choose your mode.</p></div><HeroCards/></section>}
    <div className="menu-grid">
      <section className="panel stack"><div className="section-head"><h2>Local match</h2>{picked&&<span className="room-tag">{seats.length} players</span>}</div>
        {saved&&<div className="notice stack"><b>Saved {saved.mode} match</b><Button onClick={resumeGame}>Resume saved match</Button><Button variant="ghost" onClick={()=>{clearSave(guestName);setSaved(null)}}>Discard save</Button></div>}{team&&<div className="two-buttons">{[4,6,8].map(n=><Button key={n} variant={seats.length===n?"success":"secondary"} onClick={()=>setSeats(Array.from({length:n},(_,i)=>i?"medium":"human"))}>{n/2} v {n/2}</Button>)}</div>}
        {!team&&<><div className="preset-grid">
          <button className={`preset-button ${humanSeatCount===1?"active":""}`} onClick={()=>setSeats(old=>old.map((_,i)=>i?"medium":"human"))}><span className="preset-symbol">◈</span><strong>Solo vs AI</strong><small>Practice your game</small></button>
          <button className={`preset-button ${humanSeatCount>1?"active":""}`} onClick={()=>setSeats(old=>old.map(()=>"human"))}><span className="preset-symbol">◉◉</span><strong>Pass & play</strong><small>On one device</small></button>
          <button className={`preset-button ${humanSeatCount===0?"active":""}`} onClick={()=>setSeats(old=>old.map((_,i)=>["easy","medium","hard"][i%3]))}><span className="preset-symbol">✦</span><strong>AI showdown</strong><small>Watch the bots</small></button>
        </div>
        <div className="field"><span>Number of players</span><div className="count-grid">{counts.map(n=><button key={n} className="count-btn" aria-pressed={picked&&seats.length===n} onClick={()=>{setPicked(true);setModal("deck");setSeats(old=>Array.from({length:n},(_,i)=>old[i]??(humanSeatCount<=1?"medium":"human")))}}>{n}</button>)}</div></div>
        </>}
        {picked ? <>
          <section className="deck-step" hidden={modal==="deck"}>
            <h2>Choose your mode</h2>
            <Modes local mode={mode} change={m=>{setMode(m);if(teamMode(m)&&![4,6,8].includes(seats.length))setSeats(["human","medium","medium","medium"])}}/>
          </section>
        {mode==="Custom"&&<div className="stack"><label><input type="checkbox" checked={custom.stack} onChange={e=>setCustom(c=>({...c,stack:e.target.checked}))}/> Stack draw attacks</label><label className="field">Draw penalty<select value={custom.drawCount} onChange={e=>setCustom(c=>({...c,drawCount:+e.target.value}))}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label><label><input type="checkbox" checked={custom.unoPenalty} onChange={e=>setCustom(c=>({...c,unoPenalty:e.target.checked}))}/> One-card catch penalty</label><div className="two-buttons"><label className="field">Seconds<select value={seconds} onChange={e=>setSeconds(+e.target.value)}>{[0,5,10,15,20,30,60].map(v=><option key={v} value={v}>{v||"Unlimited"}</option>)}</select></label><label className="field">Cards<select value={size} onChange={e=>setSize(+e.target.value)}>{[5,7,9].map(v=><option key={v}>{v}</option>)}</select></label></div></div>}
        <details><summary>Players & AI settings</summary><div className="field"><div className="seat-config">{seats.map((s,i)=><label className="seat-setting" key={i}><span className="seat-name">Player {i+1} {team&&(i%2?"B":"A")}</span><select aria-label={`Player ${i+1} type`} value={s} onChange={e=>setSeats(old=>old.map((v,j)=>j===i?e.target.value:v))}>{Object.entries(SEAT_LABELS).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>)}</div></div></details>
        <Button className="btn-wide" onClick={()=>mode?startGame():setModal("deck")}>{humanSeatCount===1?"Start solo match":humanSeatCount===0?"Start AI showdown":"Start local match"} · {mode||"Choose a mode"} →</Button>
        </> : <p role="status">Select 2–10 players to see the game modes.</p>}
      </section>
      <div className="stack">
        {location.protocol!=="file:"&&<section className="panel stack"><div className="section-head"><h2>Online multiplayer</h2><span className="connection-chip online"><i/>2–10 players</span></div><Button onClick={()=>window.location.assign("/online?deck="+encodeURIComponent(mode))}>Quick match & ranked</Button><small>Room chat and optional voice calls included. <a href="/help.html">Help</a> · <a href="/privacy.html">Privacy</a></small><Button variant="success" className="btn-wide" onClick={()=>window.location.assign("/online?mode=create&deck="+encodeURIComponent(mode))}>＋ Create online room · {modes.includes(mode)?mode:"Classic"}</Button><div className="split-line"/><form className="stack" onSubmit={joinRoom}><label className="field"><span>Room code</span><input className="room-code-input" required maxLength={4} value={joinCodeInput} onChange={e=>setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))} placeholder="ABCD"/></label><Button variant="secondary" type="submit" className="btn-wide">Join room →</Button></form>{notice&&<div className="notice" role="status">{notice}</div>}</section>}
        <details className="panel stack campaign-panel"><summary>Campaign &amp; challenges</summary><Button variant="secondary" onClick={()=>setModal("tutorial")}>Interactive tutorial</Button><p>Win each challenge to unlock the next arena.</p>{challenges.map(([m,n,ai],i)=><Button key={m} disabled={i>Number(localStorage.getItem("ccCampaign:"+guestName)||0)} variant="secondary" onClick={()=>startChallenge(i)}>{i+1}. {m} · {n-1} {ai} AI{i===challenges.length-1?" · Final boss":""}</Button>)}</details>
        <section className="panel stack"><div className="field-row"><b>{guestName} · Level {1+Math.floor(profile(guestName).xp/200)}</b><Button variant="secondary" onClick={()=>setModal("profile")}>My profile</Button></div></section>
        <section className="stack"><Button variant="secondary" onClick={()=>setModal("scores")}>View rankings</Button></section>
      </div>
    </div>
    <section className="talk-entry" aria-label="Chat and voice">
      <div><h2>Chat &amp; Voice</h2>
      {location.protocol==="file:"?<p>Offline play · Run <b>Start-Color-Clash.cmd</b> from the extracted ZIP, then open multiplayer.</p>:<p>Start a room to talk before and during the match. Your microphone starts off.</p>}</div>
      {location.protocol==="file:"?<a href="http://localhost:3012/" target="_blank" rel="noreferrer">Open multiplayer ↗</a>:<>
      <Button variant="success" onClick={()=>window.location.assign("/online?mode=create&deck="+encodeURIComponent(mode))}>Start chat room</Button>
      <Button variant="secondary" onClick={()=>window.location.assign("/online#join-friend")}>Join with code</Button></>}
    </section>
    {modal==="tutorial"&&<Modal title={prefs.language==="hi"?"खेल सीखें":"Interactive tutorial"} onClose={()=>setModal(null)}><Tutorial language={prefs.language} onClose={()=>setModal(null)}/><ModePractice/></Modal>}{modal==="profile"&&<Modal title={guestName} onClose={()=>setModal(null)}><Profile name={guestName}/></Modal>}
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
    if(!canPlay(card,hand,top,game.currentColor,game)){sound("invalid");return setNotice(`${describeCard(card)} cannot be played on this color or number.`);}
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
  if(currentIsHuman&&!humanTurn)return <div className="app-shell">{header(<Button variant="ghost" onClick={backToSetup}>Exit</Button>)}<section className="panel pass-panel"><div className="lock-card"><Card faceDown/></div><p className="eyebrow">PRIVATE HAND</p><h1>{getPlayerName(current)}'s turn</h1><p>Pass the device to {getPlayerName(current)}. Their hand is hidden until they're ready. {duration?"The "+duration/1000+"-second timer starts when they tap Ready.":"No turn timer."}</p><Button className="btn-wide" onClick={()=>setRevealedSeat(current)}>I'm ready →</Button></section>{dialogs}</div>;
  const names=seats.map((_,i)=>(team?(i%2?"B · ":"A · "):"")+getPlayerName(i));
  const results=over?[...rounds,game.winner]:rounds;
  const champion=over&&series&&results.filter(i=>i===game.winner).length>=2;
  const labelAction=(action)=>action?.replace(/Player (\d+)/g,(match,n)=>names[Number(n)-1]||match);
  const status=over?team?`Team ${game.winner%2?"B":"A"} wins!`:`${names[game.winner]} wins!`:humanTurn?`${names[current]}'s turn`:`${names[current]} is thinking`;
  return <div className="app-shell game-shell">
    {header(<Button variant="ghost" onClick={backToSetup}>Exit match</Button>)}
    {series&&<div className="mode-line">{champion?names[game.winner]+" wins the tournament!":"Round "+(rounds.length+1)} · {names.map((n,i)=>n+" "+results.filter(x=>x===i).length).join(" / ")}</div>}
    {team&&<div className="mode-line">{over?"Team "+(game.winner%2?"B":"A")+" wins!":"Team A vs Team B"}</div>}
    <GameBoard matchId={matchId.current} resultPerspective={humanSeatCount===1?"player":"shared"} quality={prefs.dataSaver?"low":prefs.quality} rules={game} duration={duration} replayLabel={series?(champion?"New tournament":"Next round"):undefined} event={game.lastEvent} motion={prefs.motion} deadline={turnDeadline} names={names} counts={game.hands.map(h=>h.length)} bots={seats.map(s=>s!=="human")} current={current} seat={handOwner} winner={game.winner} top={top} currentColor={game.currentColor} drawCount={game.drawPile.length} direction={game.direction} status={status} notice={notice} lastAction={labelAction(game.lastAction)} history={history.map(labelAction)} hand={hand} canInteract={humanTurn} onCard={onCard} onDraw={onDraw} selected={pendingWildId} onChoose={onChoose} onCancel={()=>setPendingWildId(null)} canCall={!over&&handOwner!==null&&!game.out?.includes(handOwner)&&((humanTurn&&hand.length===2&&game.unoCalledBy!==handOwner)||game.unoPending===handOwner)} onCall={()=>{if(beforeTurnDeadline())updateGame(callUno(game,handOwner));}} canCatch={!over&&handOwner!==null&&!game.out?.includes(handOwner)&&game.unoPending!=null&&game.unoPending!==handOwner} onCatch={()=>{if(beforeTurnDeadline())updateGame(catchUno(game,handOwner));}} onReplay={startGame} onExit={backToSetup} heading={handOwner!==null?`${names[handOwner]}'s hand`:"Opponent's turn"} waiting={!currentIsHuman&&!over?"AI is choosing a card…":null} isYouWinner={humanSeatCount===1 && won}/>
    {dialogs}
  </div>;
}
export default App;

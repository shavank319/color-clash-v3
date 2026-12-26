import Collection from "./Collection";
import {labels} from "../game/locale";
import FlipTable from "./FlipTable";
import {info} from "../game/modes";
import {readProfile as profile} from "../game/profile";
import {DeviceSettings,useCardDrag} from "./Mobile";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Button from "./Button";
import Card from "./Card";
import Table from "./Table";
import { canPlay, describeCard, TURN_DURATION_MS } from "../game/engine";

export function Brand({ compact = false }) {
  return <div className={`brand ${compact ? "brand-compact" : ""}`}><span aria-hidden="true" className="brand-mark"><i/><i/><i/><i/></span><span>COLOR<span>CLASH</span></span></div>;
}

export function Header({ right, onSettings, onRules, player, connection, audioEnabled, onAudioToggle }) {
  return <header className="app-header"><Brand compact/><div className="header-right">
    {connection && <span className={`connection-chip ${connection === "Connected" ? "online" : ""}`}><i/>{connection}</span>}
    {player && <span className="profile-chip"><span className={profile(player).frame?"profile-avatar champion":"profile-avatar"}>{localStorage.getItem("ccAvatar")||player.slice(0,1).toUpperCase()}</span><span>{player}</span></span>}
    {right}
    {onAudioToggle && <button className={`icon-button audio-toggle ${audioEnabled?"":"muted"}`} onClick={onAudioToggle} aria-pressed={!audioEnabled} aria-label={audioEnabled?"Mute sound effects":"Unmute sound effects"} title={audioEnabled?"Mute effects":"Unmute effects"}><span aria-hidden="true">{audioEnabled?"♫":"♪"}</span></button>}
    <button className="icon-button" onClick={onRules} title="How to play" aria-label="How to play">?</button>
    <button className="icon-button" onClick={onSettings} title="Settings" aria-label="Settings">⚙</button>
  </div></header>;
}

export function Modal({ title, children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dlg = ref.current;
    if (dlg && !dlg.open) dlg.showModal();
    return () => { if (dlg?.open) dlg.close(); };
  }, []);
  return <dialog className="cc-dialog" ref={ref} onCancel={(e)=>{e.preventDefault();onClose();}} aria-label={title}>
    <div className="dialog-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}>×</button></div>{children}
  </dialog>;
}

export function Rules({ onClose }) {
  return <Modal title="How to play" onClose={onClose}>
    <div className="rules-list">{Object.entries(info).map(([k,v])=><div key={k}><b>{k}</b><span>{v}</span></div>)}<div><b>Attack rules</b><span>In Chaos and Survival, +4 can be played freely. Counter an attack with any draw card, regardless of color. Timeouts collect the entire stack. A final card wins before a swap.</span></div>
      <p>Empty your hand to win, except in Survival where only the last remaining player wins. Play a card that matches the current color, number or action.</p>
      <div><b>Touch controls</b><span>Tap a glowing card or drag it onto the center of the table. Swipe sideways to browse your hand. In landscape, swipe along the bottom of the hand to scroll.</span></div>
      <div><b>15 seconds</b><span>Classic uses 15 seconds. Blitz uses 5. If time runs out, you automatically draw a card and pass. In pass-and-play, the countdown starts when you reveal your hand.</span></div>
      <div><b>Draw</b><span>Take one card if you need to. Drawing ends your turn.</span></div>
      <div><b>Skip / Reverse</b><span>Skip the next player or switch direction. Reverse acts like Skip with two players.</span></div>
      <div><b>Classic +2 / +4</b><span>The next player draws cards and is skipped. Draw Four requires no card of the active color in your hand.</span></div>
      <div><b>Wild</b><span>Choose any color for the next turn.</span></div>
      <div><b>UNO!</b><span>Call when you have two cards before playing one, or while the missed-UNO window is active. Opponents can catch you for two cards before the next move.</span></div>
    </div>
    <Button className="btn-wide" onClick={onClose}>Got it</Button>
  </Modal>;
}
export function Settings({ prefs, setPrefs, onClose, sound }) {
  const xp=profile(localStorage.getItem("guestName")||"").xp;
  const l=labels[prefs.language]||labels.en;
  return <Modal title="Game settings" onClose={onClose}>
    <label className="setting-row"><span><b>Sound effects</b><small>Original card, timer and match sounds</small></span><input type="checkbox" checked={prefs.sound} onChange={e=>setPrefs(p=>({...p,sound:e.target.checked}))}/></label>
    <label className="setting-row volume-row"><span><b>Effects volume</b><small>{Math.round(prefs.sfxVolume*100)}%</small></span><input type="range" min="0" max="1" step=".05" value={prefs.sfxVolume} onChange={e=>setPrefs(p=>({...p,sfxVolume:Number(e.target.value)}))} disabled={!prefs.sound}/></label>
    <Button variant="secondary" className="btn-wide sound-preview" onClick={()=>sound?.("wild")} disabled={!prefs.sound||prefs.sfxVolume===0}>Preview sound</Button>
    <label className="setting-row"><span><b>Background music</b><small>Changes with the selected deck</small></span><input type="checkbox" checked={prefs.music} onChange={e=>setPrefs(p=>({...p,music:e.target.checked}))}/></label>
    <label className="setting-row volume-row"><span><b>Music volume</b><small>{Math.round(prefs.musicVolume*100)}%</small></span><input type="range" min="0" max="1" step=".05" value={prefs.musicVolume} onChange={e=>setPrefs(p=>({...p,musicVolume:Number(e.target.value)}))} disabled={!prefs.music}/></label>
    <label className="setting-row"><span><b>Animations</b><small>Card effects and victory celebration</small></span><input type="checkbox" checked={prefs.motion} onChange={e=>setPrefs(p=>({...p,motion:e.target.checked}))}/></label>
    <label className="setting-row"><span><b>Table theme</b><small>Choose your arena</small></span><select value={prefs.theme} onChange={e=>setPrefs(p=>({...p,theme:e.target.value}))}><option value="lagoon">Lagoon</option><option value="ember">Ember</option><option value="orchid">Orchid</option><option value="midnight">Midnight</option><option value="emerald">Emerald</option><option value="violet">Violet</option>{["Neon","Galaxy","Lava","Frost","Royal","Cyber","Ocean"].map(x=><option key={x}>{x}</option>)}{xp>=200&&<option value="sunset">Sunset</option>}</select></label>
    {xp>=400&&<label className="setting-row">Gold card backs<input type="checkbox" checked={!!prefs.gold} onChange={e=>setPrefs(p=>({...p,gold:e.target.checked}))}/></label>}
    <label className="setting-row"><span><b>Graphics quality</b><small>Low reduces effects for slower devices</small></span><select value={prefs.quality||"high"} onChange={e=>setPrefs(p=>({...p,quality:e.target.value}))}>{["low","medium","high","ultra"].map(q=><option key={q} value={q}>{q}</option>)}</select></label>
    <label className="setting-row"><span><b>Voice announcements</b><small>Speak key match events using device speech</small></span><input type="checkbox" checked={!!prefs.announcements} onChange={e=>setPrefs(p=>({...p,announcements:e.target.checked}))}/></label>
    <label className="setting-row"><span><b>Card skin</b><small>Preview changes at the table</small></span><select value={prefs.skin||"classic"} onChange={e=>setPrefs(p=>({...p,skin:e.target.value}))}><option value="classic">Classic</option><option value="prism">Prism</option><option value="ink">Ink</option><option value="foil">Copper foil</option><option value="holo">Holographic</option></select></label>
    <label className="setting-row"><span><b>Avatar</b><small>Shared when joining a room</small></span><select value={localStorage.getItem("ccAvatar")||""} onChange={e=>{localStorage.setItem("ccAvatar",e.target.value);setPrefs(p=>({...p,avatar:e.target.value}))}}><option value="">Initial</option>{Array.from("🐯🦊🐼👾🦉🦁🐳🐸🦄🐙🦋🦖").map(a=><option key={a}>{a}</option>)}</select></label>
    <label className="setting-row"><span><b>Color symbols</b><small>Distinguish card colors by shape</small></span><input type="checkbox" checked={!!prefs.colorblind} onChange={e=>setPrefs(p=>({...p,colorblind:e.target.checked}))}/></label><label className="setting-row"><span><b>Data saver</b><small>Low graphics, no streamed music or sound clips</small></span><input type="checkbox" checked={!!prefs.dataSaver} onChange={e=>setPrefs(p=>({...p,dataSaver:e.target.checked}))}/></label><label className="setting-row">{l.language}<select value={prefs.language||"en"} onChange={e=>setPrefs(p=>({...p,language:e.target.value}))}><option value="en">English</option><option value="hi">हिन्दी</option></select></label><details><summary>{l.tutorial}</summary><ol><li>{l.intro}</li><li>{l.flip}</li><li>{l.timer}</li></ol></details><DeviceSettings prefs={prefs} setPrefs={setPrefs}/><Collection prefs={prefs} setPrefs={setPrefs} xp={xp}/>
    <Button className="btn-wide" onClick={onClose}>{l.done}</Button>
  </Modal>;
}
export function OverlayDialogs({ modal, close, prefs, setPrefs, sound }) {
  return <>
    {modal === "rules" && <Rules onClose={close}/>}
    {modal === "settings" && <Settings prefs={prefs} setPrefs={setPrefs} onClose={close} sound={sound}/>}
  </>;
}
export function HeroCards() {
  return <div className="hero-cards" aria-hidden="true">
    <div className="hero-card hero-card-a"><Card color="yellow" value="7"/></div>
    <div className="hero-card hero-card-b"><Card color="blue" value="Rev"/></div>
    <div className="hero-card hero-card-c"><Card color="red" value="4"/></div>
    <div className="hero-card hero-card-d"><Card color="green" value="9"/></div>
  </div>;
}
export function ScoreList({ scores, loading, error }) {
  return <div className="score-list">{loading ? <p role="status">Loading scores…</p> : error ? <p role="alert">{error}</p> : scores?.length ? scores.map((entry,i)=><div className="score-row" key={i+entry.name}><span className="score-rank">{i+1}</span><b>{entry.name}</b><span>{entry.rating!=null?entry.rating+" pts":entry.wins+(entry.wins===1?" win":" wins")}</span></div>) : <p>No completed matches yet.</p>}</div>;
}
export function PlayerSeat({ avatar, limit, name, count, active, bot, you, index, effect }) {
  return <div data-seat={index} className={`seat ${active ? "active" : ""} ${effect?"seat-effect":""}`} aria-label={`${name}, ${count} cards${active?", current turn":""}`}>
    <div className="seat-avatar">{bot ? "AI" : avatar || name?.slice(0,1).toUpperCase() || "?"}</div>
    <div className="seat-info"><span className="seat-name">{name}{you ? " (you)" : ""}</span><span className="seat-count"><b>{count}</b> {count===1?"card":"cards"}{count===1 && <span className="uno-label"> · UNO!</span>}</span>{limit>0&&count>0&&<meter className="danger-meter" min={0} max={limit} value={count} low={limit*.5} high={limit*.8} optimum={1} aria-label={"Knockout at "+limit}/>}</div>
    {effect && <span key={effect.id} className={`seat-callout effect-${effect.kind}`} aria-hidden="true">{effect.label}</span>}
  </div>;
}
const colors = ["red", "yellow", "green", "blue"];
function WildPicker({ onChoose, onCancel }) {
  return <Modal title="Choose the next color" onClose={onCancel}>
    <div className="wild-colors">{colors.map(c=><button key={c} type="button" className={`wild-color wild-${c}`} onClick={()=>onChoose(c)}><span/>{c}</button>)}</div>
    <Button variant="ghost" className="btn-wide" onClick={onCancel}>Cancel</Button>
  </Modal>;
}

function Hand({ commsRef, rules, hand, top, currentColor, canInteract, onCard, selected, onChoose, onCancel, onDraw, canCall, canCatch, onCall, onCatch, heading, waiting }) {
  const dragHandlers=useCardDrag(onCard,canInteract,top,hand);
  const [sort, setSort] = useState("dealt");
  const sorted = useMemo(()=>{
    if(sort!=="color")return hand;
    const palette=[...colors,"black"],compare=new Intl.Collator(undefined,{numeric:true});
    return [...hand].sort((a,b)=>palette.indexOf(a.color)-palette.indexOf(b.color)||compare.compare(String(a.value),String(b.value)));
  },[hand,sort]);
  const playable=useMemo(()=>new Set(canInteract?hand.filter(c=>canPlay(c,hand,top,currentColor,rules)).map(c=>c.id):[]),[canInteract,hand,top,currentColor,rules]);
  const legalCount = playable.size;
  return <section className="hand-panel">
    {commsRef && <div className="match-talk" ref={commsRef} role="group" aria-label="In-game communication"/>}
    <div className="hand-heading"><div><h3>{heading}</h3><p>{waiting ? waiting : canInteract ? `${hand.length} cards · ${legalCount} playable` : `${hand.length} cards · Waiting`}</p></div>
      {hand.length > 1 && <label className="sort-control">Sort <select aria-label="Sort cards" value={sort} onChange={e=>setSort(e.target.value)}><option value="dealt">Dealt order</option><option value="color">Color</option></select></label>}
    </div>

    {hand.length > 0 ? <div className="hand-cards" aria-label="Cards in hand">{sorted.map((card,index)=>{
      const legal=playable.has(card.id);
      return <button type="button" className={`card-control ${legal?"playable":"unplayable"} ${selected===card.id?"selected":""}`} key={card.id} style={{"--deal-delay":`${Math.min(index,8)*20}ms`}} {...dragHandlers(card,legal)} aria-label={describeCard(card)+(card.back?", reverse face "+describeCard(card.back):"")} aria-disabled={!legal}><Card color={card.color} value={card.value}/>{card.back&&<span className={"inner-back mini-"+card.back.color} title={describeCard(card.back)}>{rules.dark?"☀":"☾"} {card.back.value}</span>}{legal && <span className="legal-glow"/>}</button>;
    })}</div> : <div className="waiting-panel"><span className="thinking-dots"><i/><i/><i/></span>{waiting || "Waiting for next turn"}</div>}
    <div className="game-actions"><Button onClick={onDraw} disabled={!canInteract}>{rules.debt?"Take "+rules.debt+" cards":(rules.customRules||rules.rules)?.drawCount>1?"＋ Draw "+(rules.customRules||rules.rules).drawCount+" cards":"＋ Draw a card"}</Button>
      <Button variant="danger" onClick={onCall} disabled={!canCall}>UNO!</Button>
      {canCatch && <Button variant="secondary" onClick={onCatch}>Catch UNO</Button>}
    </div>
    {selected !== null && selected !== undefined && <WildPicker onChoose={onChoose} onCancel={onCancel}/>}
  </section>;
}

function Victory({ replayLabel,winner, names, counts, isYou, onReplay, onExit, waitingReplay }) {
  return <section className="victory-panel" role="status">
    <div className="confetti" aria-hidden="true">{Array.from({length:24},(_,i)=><i key={i} style={{"--i":i,"--x":`${(i*37)%100}%`,"--confetti-color": ["#ff695e","#f8d552","#73e8b0","#7bafff"][i%4]}}/>)}</div>
    <div className="winner-icon">♛</div>
    <p className="eyebrow">MATCH COMPLETE</p><h2>{isYou ? "You win!" : `${winner} wins!`}</h2><p>{winner} won the match.</p>
    <div className="result-counts">{names.map((n,i)=><div key={i}><span>{n}</span><strong>{counts[i]}</strong><small>left</small></div>)}</div>
    <div className="game-actions">{onReplay ? <Button onClick={onReplay}>{replayLabel||"Play again"}</Button> : <p>{waitingReplay}</p>}<Button variant="secondary" onClick={onExit}>Exit match</Button></div>
  </section>;
}

export function TurnClock({ duration=TURN_DURATION_MS, deadline, clockOffset = 0 }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline == null) return;
    let timer
    function sync(){
      clearInterval(timer)
      if(document.hidden)return
      setNow(Date.now())
      timer=setInterval(()=>setNow(Date.now()),200)
    }
    sync()
    document.addEventListener("visibilitychange",sync)
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",sync)}
  }, [deadline]);
  if (deadline == null) return null;
  const remaining = Math.min(duration, Math.max(0, deadline - now - clockOffset));
  const seconds = Math.ceil(remaining / 1000);
  return <div className={`turn-clock ${seconds <= 5 ? "clock-danger" : seconds <= 10 ? "clock-warning" : ""}`} role="timer" aria-label={`${seconds} seconds left this turn`}>
    <span className="clock-ring" style={{"--clock-progress":`${remaining / duration * 100}%`}}><strong>{seconds}<small>s</small></strong></span>
    <span className="clock-label">TIME LEFT</span>
  </div>;
}

const actionLabels={wave:"ALL RIVALS WAVE",surge:"SURGE",flip:"FLIP",eclipse:"PLAY AGAIN",shadow:"SHADOW",swap:"SWAP",blast:"BLAST",nova:"NOVA",skip:"SKIP",reverse:"REVERSE",draw2:"+2",wild4:"+4",wild:"WILD COLOR",uno:"UNO!",catch:"UNO CAUGHT",timeout:"TIME UP",start:"GAME ON"};
const actionIcons={wave:"⚡",surge:"+3",flip:"↻",eclipse:"☾",shadow:"+3",swap:"⇆",blast:"+5",nova:"+8",skip:"⊘",reverse:"⇄",draw2:"+2",wild4:"+4",wild:"✦",uno:"!",catch:"!",timeout:"⌛",start:"✦"};
function actionEffect(event,index) {
  if(!event)return null;
  if(event.target===index&&event.amount>0)return {...event,label:`+${event.amount}`};
  if(event.target===index&&event.kind==="skip")return {...event,label:"SKIPPED"};
  if(event.actor===index&&event.kind==="uno")return {...event,label:"UNO!"};
  if(event.actor===index&&event.kind==="timeout")return {...event,label:"TIME UP"};
  return null;
}
function ActionBurst({event}) {
  if(!event||!actionLabels[event.kind])return null;
  return <div className={`action-burst burst-${event.kind}`} aria-hidden="true">
    <div className="burst-rays">{Array.from({length:12},(_,i)=><i key={i} style={{"--angle":`${i*30}deg`,"--delay":`${i%3*25}ms`}}/>)}</div>
    <div className="burst-medallion"><span>{actionIcons[event.kind]}</span></div>
    <span className="burst-label">{actionLabels[event.kind]}</span>
  </div>;
}
function center(rect){return {x:rect.left+rect.width/2,y:rect.top+rect.height/2,width:rect.width}}
function flightStyle(from,to,width,index=0,delay=0) {
  return {"--from-x":`${from.x}px`,"--from-y":`${from.y}px`,"--to-x":`${to.x}px`,"--to-y":`${to.y}px`,"--card-width":`${width}px`,"--from-scale":from.width/width,"--to-scale":to.width/width,"--flight-delay":`${delay+index*65}ms`};
}
function useCardFlights(root, event, seat, motion) {
  const source=useRef(null), previous=useRef(null);
  const [bundle,setBundle]=useState(null);
  const flights=motion&&bundle&&event?.id===bundle.id?bundle.items:[];
  const remember=(card,element)=>{if(element)source.current={id:card.id,rect:element.getBoundingClientRect(),at:Date.now()}};
  useLayoutEffect(()=>{
    if(!event||previous.current===event.id)return;
    const prior=previous.current;previous.current=event.id;
    // First paint or rematch: deal animations handle initial cards.
    if(prior===null||event.kind==="start"||!motion||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const board=root.current;if(!board)return;
    const pile=board.querySelector(".deck-stack")?.getBoundingClientRect();
    const discard=board.querySelector(".discard-stack")?.getBoundingClientRect();
    const hand=board.querySelector(".hand-panel")?.getBoundingClientRect();
    const seatRect=index=>{
      const el=board.querySelector(`[data-seat="${index}"]`);
      const rect=el?.getBoundingClientRect();
      const row=board.querySelector(".table-seats")?.getBoundingClientRect();
      if(!rect||!row||rect.right<row.left||rect.left>row.right)return null;
      return center(rect);
    };
    const next=[];
    if(event.card&&discard){
      const cached=source.current;
      const tap=cached?.id===event.card.id&&Date.now()-cached.at<16000?center(cached.rect):null;
      const end=center(discard);
      const start=tap||seatRect(event.actor)||{...end,y:end.y-90,width:discard.width*.55};
      next.push({card:event.card,style:flightStyle({...start,width:Math.min(start.width,discard.width)},end,discard.width)});
      source.current=null;
    }
    if(event.amount>0&&pile&&event.target!=null){
      const start=center(pile);
      const end=event.target===seat&&hand?{x:hand.left+Math.min(hand.width*.65,170),y:hand.top+Math.min(hand.height*.45,85),width:pile.width*.72}:seatRect(event.target)||{...start,y:start.y-90,width:pile.width*.45};
      for(let i=0;i<Math.min(event.amount,4);i++)next.push({card:null,style:flightStyle(start,{...end,width:Math.min(end.width,pile.width*.78)},pile.width*.73,i,event.card?180:0)});
    }
    setBundle({id:event.id,items:next});
    const timer=setTimeout(()=>setBundle(null),1000);
    return ()=>clearTimeout(timer);
  },[root,event,seat,motion]);
  return {remember,flights};
}
export function GameBoard({ commsRef, rules={}, duration, replayLabel, event, motion=true, deadline, clockOffset, names, counts, bots, current, seat, winner, top, currentColor, drawCount, direction, status, notice, lastAction, history, hand, canInteract, onCard, onDraw, canCall, onCall, canCatch, onCatch, selected, onChoose, onCancel, onReplay, onExit, heading, waiting, waitingReplay, isYouWinner=false }) {
  const over = winner !== null;
  const root=useRef(null);
  useEffect(()=>{
    const active=root.current?.querySelector(".seat.active");
    if(!active)return;
    const row=active.parentElement;
    if(row.scrollWidth<=row.clientWidth)return;
    const target=active.getBoundingClientRect(),bounds=row.getBoundingClientRect();
    row.scrollBy({left:target.left-bounds.left+(target.width-bounds.width)/2,behavior:motion&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});
  },[current,motion,over]);
  const {remember,flights}=useCardFlights(root,event,seat,motion);
  return <div className="game-grid" data-dark={!!rules.dark} data-mode={rules.mode} ref={root}>
    <main className="board-main">
      {rules.limit>0&&<div className="battle-line">
        <b>{rules.mode==="Chaos"?"⚡ Stack "+(rules.debt||0):"♜ "+(counts.length-rules.out.length)+" / "+counts.length+" alive"}</b>
        <span>{rules.mode==="Chaos"?"Chain attacks or take the stack":"Empty hand → wave to rivals"}</span>
      </div>}
      <div className="rulebar" role="status">{rules.mode||"Classic"} {rules.mode==="Dimension Flip"&&(rules.dark?" · ☾ Shadow":" · ☀ Light")} {rules.limit>0&&" · Out at "+rules.limit}
      {rules.mode==="Energy Battle"&&<strong> · Energy {(rules.energy||[]).map((n,i)=>names[i]+": "+n).join(" · ")}</strong>}{rules.mode==="King of Colors"&&<strong> · Crown {["red","yellow","green","blue"][Math.floor((rules.turnNumber||0)/3)%4]} · {(rules.crowns||[]).join(" / ")}</strong>}{rules.mode==="Blitz Rush"&&<strong> · Rush {(rules.plays||0)%3}/3</strong>}{rules.debt>0&&<strong>{rules.mode==="Chaos"&&!rules.usedCounter?.includes(current)?"Reverse, stack or draw ":"Stack or draw "}{rules.debt}</strong>}{rules.out?.includes(seat)&&" · Eliminated · Watching"}</div>
      <div className={`turn-banner ${canInteract && !over ? "your-turn" : ""}`}>
        <div><span className="turn-indicator"/><h2>{status}</h2></div>
        {!over && <TurnClock duration={duration} deadline={deadline} clockOffset={clockOffset}/>}
        <p>{lastAction}</p>
      </div>
      {notice && <div className="notice" role="status">{notice}</div>}
      {rules.mode==="Dimension Flip"&&!over&&seat>=0&&seat!=null&&<FlipTable rules={rules} names={names} seat={seat} hand={hand} top={top} currentColor={currentColor} current={current} direction={direction} canInteract={canInteract}/>}
      <Table key={String(rules.dark)} landing={flights.some(f=>!!f.card)} effect={motion&&event? <ActionBurst key={event.id} event={event}/>:null} discard={top} currentColor={currentColor} drawCount={drawCount} direction={direction} onDraw={onDraw} canDraw={canInteract && !over}>
        {names.map((n,i)=><PlayerSeat avatar={rules.avatars?.[i]||(i===seat?localStorage.getItem("ccAvatar"):null)} limit={rules.limit} key={i} index={i} effect={motion?actionEffect(event,i):null} name={rules.out?.includes(i)?"OUT · "+n:n} count={counts[i]} active={!over && i===current} bot={bots?.[i]} you={seat===i}/>)}
      </Table>
      {over ? <Victory replayLabel={replayLabel} winner={names[winner]} names={names} counts={counts} isYou={isYouWinner} onReplay={onReplay} onExit={onExit} waitingReplay={waitingReplay}/> : <Hand commsRef={commsRef} rules={rules} hand={hand} top={top} currentColor={currentColor} canInteract={canInteract} onCard={(card,element)=>{if(canInteract&&canPlay(card,hand,top,currentColor,rules))remember(card,element);onCard(card)}} selected={selected} onChoose={onChoose} onCancel={onCancel} onDraw={onDraw} canCall={canCall} onCall={onCall} canCatch={canCatch} onCatch={onCatch} heading={heading} waiting={waiting}/>}
    </main>
    <aside className="activity-panel"><div className="section-head"><h3>Match activity</h3><span className="live-dot">LIVE</span></div>
      <ul className="activity-list">{(history?.length ? history : [lastAction]).filter(Boolean).map((line,i)=><li key={i} className={i===0?"latest":""}><span className="activity-dot"/><span>{line}</span></li>)}</ul>
      <div className="match-tip"><strong>Quick tip</strong><p>Glowing cards can be played. Click the draw pile or use the draw button.</p></div>
    </aside>
    {motion&&flights.length>0&&createPortal(<div className="flight-layer" aria-hidden="true">{flights.map((f,i)=><div key={`${event?.id}-${i}`} className="flying-card" style={f.style}><Card faceDown={!f.card} color={f.card?.color} value={f.card?.value}/></div>)}</div>,document.body)}
  </div>;
}

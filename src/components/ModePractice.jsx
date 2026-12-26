import {useState} from "react"
import {modes,info,teamMode} from "../game/modes"
import {createGame,playCard,drawForCurrentPlayer} from "../game/engine"
import {practiceScenario,practiceMove} from "../game/practice"
import Card from "./Card"
import Button from "./Button"
export default function ModePractice(){
 const [mode,setMode]=useState("Classic"),[state,setState]=useState(null),[note,setNote]=useState(""),[lesson,setLesson]=useState(null),[done,setDone]=useState(false)
 const select=m=>{setMode(m);setState(null);setLesson(null);setDone(false);setNote("")}
 const top=state?.discardPile.at(-1)
 const hand=state?.hands[state.currentPlayer]||[]
 const play=card=>{if(lesson){const r=practiceMove(lesson,card.id);setNote(r.message);if(r.ok){setState(r.state);setDone(true)}return}const next=playCard(state,card.id,card.color==="black"?"red":undefined);if(next===state){setNote("This card is not legal. Match the mode's rule or draw.");return}setState(next);setNote(next.lastAction||"Move accepted.")}
 return <details className="mode-practice"><summary>Practice any mode</summary><label className="field">Mode<select value={mode} onChange={e=>select(e.target.value)}>{modes.map(m=><option key={m}>{m}</option>)}</select></label><p>{info[mode]}</p><Button onClick={()=>{const l=practiceScenario(mode);setLesson(l);setDone(false);setState(l.state);setNote(l.prompt)}}>Guided exercise</Button><Button onClick={()=>{setLesson(null);setDone(false);setState(createGame(teamMode(mode)?4:2,7,mode));setNote("Choose a legal card. This is unranked practice.")}}>Start practice</Button>{state&&<><p>Seat {state.currentPlayer+1} · {state.winner==null?"Practice turn":"Match finished"}</p><div className="practice-metrics"><span>Active: {state.currentColor}</span><span>Direction: {state.direction===1?"clockwise":"counterclockwise"}</span>{state.debt>0&&<span>Draw debt: {state.debt}</span>}{mode==="Energy Battle"&&<span>Energy: {state.energy.join(" / ")}</span>}{mode==="King of Colors"&&<span>Crowns: {state.crowns.join(" / ")}</span>}{mode==="Dimension Flip"&&<span>{state.dark?"Shadow":"Light"} side</span>}</div><div className="tutorial-top"><Card color={top.color} value={top.value}/></div><div className="tutorial-cards">{hand.map(c=><button key={c.id} disabled={state.winner!=null||done} onClick={()=>play(c)} aria-label={c.color+" "+c.value}><Card color={c.color} value={c.value}/></button>)}</div><Button disabled={state.winner!=null||done||!!lesson} onClick={()=>{const n=drawForCurrentPlayer(state);setState(n);setNote(n.lastAction||"Card drawn.")}}>Draw / pass</Button><p role="status">{done?"Exercise complete! ":""}{note}</p></>}</details>
}

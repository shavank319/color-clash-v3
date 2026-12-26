import {useState} from "react"
import {modes,info,teamMode} from "../game/modes"
import {createGame,playCard,drawForCurrentPlayer} from "../game/engine"
import Card from "./Card"
import Button from "./Button"
export default function ModePractice(){
 const [mode,setMode]=useState("Classic"),[state,setState]=useState(null),[note,setNote]=useState("")
 const select=m=>{setMode(m);setState(null);setNote("")}
 const top=state?.discardPile.at(-1)
 const hand=state?.hands[state.currentPlayer]||[]
 const play=card=>{const next=playCard(state,card.id,card.color==="black"?"red":undefined);if(next===state){setNote("This card is not legal. Match the mode's rule or draw.");return}setState(next);setNote(next.lastAction||"Move accepted.")}
 return <details className="mode-practice"><summary>Practice any mode</summary><label className="field">Mode<select value={mode} onChange={e=>select(e.target.value)}>{modes.map(m=><option key={m}>{m}</option>)}</select></label><p>{info[mode]}</p><Button onClick={()=>{setState(createGame(teamMode(mode)?4:2,7,mode));setNote("Choose a legal card. This is unranked practice.")}}>Start practice</Button>{state&&<><p>Seat {state.currentPlayer+1} · {state.winner==null?"Practice turn":"Match finished"}</p><div className="tutorial-top"><Card color={top.color} value={top.value}/></div><div className="tutorial-cards">{hand.map(c=><button key={c.id} disabled={state.winner!=null} onClick={()=>play(c)} aria-label={c.color+" "+c.value}><Card color={c.color} value={c.value}/></button>)}</div><Button disabled={state.winner!=null} onClick={()=>{const n=drawForCurrentPlayer(state);setState(n);setNote(n.lastAction||"Card drawn.")}}>Draw / pass</Button><p role="status">{note}</p></>}</details>
}

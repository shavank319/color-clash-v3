import {useEffect,useState} from "react"
import {socket} from "./socket"
import Button from "../components/Button"
export default function Brackets({mode,connected}){
 const [event,setEvent]=useState(null),[list,setList]=useState([]),[code,setCode]=useState(()=>globalThis.sessionStorage?.getItem("ccBracket")||""),[time,setTime]=useState(""),[note,setNote]=useState("")
 function ask(action,extra={}){
  socket.timeout(5000).emit("bracket",{action,code,mode,...extra},(err,r)=>{
   if(err||!r?.ok)return setNote(r?.error||"Try again.")
   setNote("")
   if(action==="list")return setList(r.events)
   setEvent(r.event);if(r.event){setCode(r.event.code);sessionStorage.setItem("ccBracket",r.event.code)}else sessionStorage.removeItem("ccBracket")
  })
 }
 useEffect(()=>{const change=b=>{if(b.code===sessionStorage.getItem("ccBracket"))setEvent(b)};socket.on("bracketUpdate",change);if(connected&&code)ask("status");return()=>socket.off("bracketUpdate",change)},[connected])
 return <details className="panel stack"><summary>Scheduled 4-player competition</summary><p>Register four signed-in players. Two semifinals feed the final. Matches start when both opponents are online and free. No cash prizes.</p>
 <label className="field">Start time (optional, local time)<input type="datetime-local" value={time} onChange={e=>setTime(e.target.value)}/></label><div className="two-buttons"><Button onClick={()=>ask("create",{starts:time?new Date(time).getTime():Date.now()})}>Create bracket</Button><Button variant="secondary" onClick={()=>ask("list")}>Browse competitions</Button></div>
 {list.map(b=><Button key={b.code} variant="ghost" onClick={()=>{setCode(b.code);ask("join",{code:b.code})}}>{b.mode} · {b.entrants.length}/4 · {new Date(b.starts).toLocaleString()}</Button>)}
 <label className="field">Competition code<input maxLength={6} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></label><div className="two-buttons"><Button onClick={()=>ask("join")}>Join bracket</Button><Button variant="secondary" onClick={()=>ask("status")}>Refresh bracket</Button></div>
 {event&&<section className="hub-panel"><h3>{event.mode} · {event.code}</h3><p>{new Date(event.starts).toLocaleString()} · {event.entrants.join(", ")}</p>{event.matches.map((m,i)=><div className="score-row" key={i}><b>{i===2?"Final":"Semifinal "+(i+1)}</b><span>{m.players.join(" vs ")||"Awaiting winners"}</span><small>{m.winner?"Winner: "+m.winner:m.started?"In progress":"Pending"}</small></div>)}{event.champion?<h3>🏆 {event.champion} wins</h3>:<div className="hub-actions"><Button onClick={()=>ask("start")}>Host start</Button><Button onClick={()=>ask("play")}>Play my match</Button><Button variant="ghost" onClick={()=>ask("cancel")}>Host cancel</Button></div>}</section>}
 <small role="status">{note}</small></details>
}

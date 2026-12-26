import {useEffect,useState} from "react"
import {socket} from "./socket"
import Button from "../components/Button"
export default function Party({connected,mode}){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[target,setTarget]=useState(""),[note,setNote]=useState(""),[draft,setDraft]=useState("")
 const send=(action,extra={})=>socket.timeout(5000).emit("party",{action,target,mode,...extra},(err,res)=>{
  if(err||!res?.ok){if(action!=="view")setNote(res?.error||"Connection timed out");return}
  if("party" in res)setData(res);if(action!=="view")setNote(action==="invite"?"Invitation sent (expires in two minutes).":"Party updated.")
 })
 useEffect(()=>{if(!open||!connected)return;send("view");const t=setInterval(()=>send("view"),3500);return ()=>clearInterval(t)},[open,connected,mode])
 return <details className="panel party-panel" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Play together · Party</summary>
 <p>Sign in, invite mutual friends, then create a shared private room. The leader can open a room or queue two teammates for a team match.</p>
 <div className="stack">{!data?.party?<Button disabled={!connected} onClick={()=>send("create")}>Create party</Button>:<>
 <b>Leader: @{data.party.leader}</b>
 {data.party.members.map(m=><div key={m.handle} className="party-person"><span>@{m.handle}</span><small>{m.online?"Online":"Offline"}</small>{data.self===data.party.leader&&m.handle!==data.party.leader&&<button onClick={()=>send("kick",{target:m.handle})}>Remove</button>}</div>)}
 {data.self===data.party.leader&&<><label className="field">Friend handle<input maxLength={12} value={target} onChange={e=>setTarget(e.target.value)} /></label>
 <div className="two-buttons"><Button onClick={()=>send("invite")} disabled={!target.trim()}>Invite friend</Button><Button onClick={()=>send("launch")} disabled={data.party.members.length<2}>Open {mode} room</Button></div>{data.party.members.length===2&&(data.party.searching?<Button onClick={()=>send("cancelSearch")}>Cancel search</Button>:<div className="two-buttons"><Button onClick={()=>send("search",{mode:"Team Clash"})}>Find rival party</Button><Button onClick={()=>send("search",{mode:"Team Clash",clan:true})}>Find rival clan</Button></div>)}</>}
 {data.party.searching&&<p role="status">Searching for opponents…</p>}
 <div className="chat-log" aria-label="Party chat">{data.party.messages?.map((m,i)=><p key={m.at+":"+i}><b>@{m.from}</b> {m.text}</p>)}</div>
 <form className="field-row" onSubmit={e=>{e.preventDefault();send("chat",{text:draft});setDraft("")}}><input aria-label="Party message" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)}/><Button disabled={!draft.trim()} type="submit">Send</Button></form>
 <Button variant="secondary" onClick={()=>send("leave")}>Leave party</Button>
 </>}{data?.invites?.map(i=><Button key={i} onClick={()=>send("accept",{target:i})}>Join @{i}'s party</Button>)}<small role="status">{note}</small></div>
 </details>
}

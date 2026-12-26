import {useEffect,useState} from "react"
import {socket} from "./socket"
import Button from "../components/Button"
export default function Party({connected,mode}){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[target,setTarget]=useState(""),[note,setNote]=useState("")
 const send=(action,extra={})=>socket.timeout(5000).emit("party",{action,target,mode,...extra},(err,res)=>{
  if(err||!res?.ok){if(action!=="view")setNote(res?.error||"Connection timed out");return}
  setData(res);if(action!=="view")setNote(action==="invite"?"Invitation sent (expires in two minutes).":"Party updated.")
 })
 useEffect(()=>{if(!open||!connected)return;send("view");const t=setInterval(()=>send("view"),3500);return ()=>clearInterval(t)},[open,connected,mode])
 return <details className="panel party-panel" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Play together · Party</summary>
 <p>Sign in, invite mutual friends, then create a shared private room. The leader starts the match in the room.</p>
 <div className="stack">{!data?.party?<Button disabled={!connected} onClick={()=>send("create")}>Create party</Button>:<>
 <b>Leader: @{data.party.leader}</b>
 {data.party.members.map(m=><div key={m.handle} className="party-person"><span>@{m.handle}</span><small>{m.online?"Online":"Offline"}</small>{data.self===data.party.leader&&m.handle!==data.party.leader&&<button onClick={()=>send("kick",{target:m.handle})}>Remove</button>}</div>)}
 {data.self===data.party.leader&&<><label className="field">Friend handle<input maxLength={12} value={target} onChange={e=>setTarget(e.target.value)} /></label>
 <div className="two-buttons"><Button onClick={()=>send("invite")} disabled={!target.trim()}>Invite friend</Button><Button onClick={()=>send("launch")} disabled={data.party.members.length<2}>Open {mode} room</Button></div></>}<Button variant="secondary" onClick={()=>send("leave")}>Leave party</Button>
 </>}{data?.invites?.map(i=><Button key={i} onClick={()=>send("accept",{target:i})}>Join @{i}'s party</Button>)}<small role="status">{note}</small></div>
 </details>
}

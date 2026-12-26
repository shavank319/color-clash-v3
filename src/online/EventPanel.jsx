import {useEffect,useState} from "react"
import Button from "../components/Button"
export default function EventPanel({data,request}){
 const [now,setNow]=useState(Date.now())
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[])
 const e=data.event
 if(!e)return null
 const seconds=Math.max(0,Math.floor((e.end-now)/1000)),clock=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,"0")).join(":")
 return <section className="hub-panel event-panel"><div className="field-row"><h3>{e.title}</h3><strong>{clock}</strong></div>
 <label className="field">Your matches · {e.progress}/{e.own}<progress max={e.own} value={Math.min(e.own,e.progress)}/></label>
 <label className="field">Community matches · {e.total}/{e.community}<progress max={e.community} value={Math.min(e.community,e.total)}/></label>
 <Button disabled={e.claimed||e.progress<e.own||e.total<e.community||seconds===0} onClick={()=>request("eventClaim")}>{e.claimed?"Reward claimed":"Claim "+e.coins+" coins"}</Button>
 {e.club&&<><label className="field">Club wins · {e.clubWins}/5<progress max={5} value={Math.min(e.clubWins,5)}/></label><Button disabled={e.clubClaimed||e.clubWins<5||e.progress<1||seconds===0} onClick={()=>request("clubClaim")}>{e.clubClaimed?"Club reward claimed":"Claim 25 club coins"}</Button></>}
 <Button variant="secondary" onClick={()=>request("me")}>Refresh event</Button>
 <details><summary>Scheduled events and history</summary>{e.scheduled?.map(x=><p key={x.id}>{x.title} · {new Date(x.start).toLocaleString()} – {new Date(x.end).toLocaleString()}</p>)}{e.history?.map(x=><p key={x.id}>{x.title} · ended {new Date(x.end).toLocaleString()}</p>)}</details>
 {data.isAdmin&&<details><summary>Schedule an event</summary><form className="stack" onSubmit={ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);request("eventSchedule",{title:f.get("title"),start:new Date(f.get("start")).getTime(),end:new Date(f.get("end")).getTime(),own:Number(f.get("own")),community:Number(f.get("community")),coins:Number(f.get("coins"))})}}>
 <label className="field">Title<input name="title" maxLength={60} required/></label><label className="field">Start (local time)<input type="datetime-local" name="start" required/></label><label className="field">End (local time)<input type="datetime-local" name="end" required/></label><label className="field">Player matches<input type="number" name="own" min={1} max={100} defaultValue={3} required/></label><label className="field">Community matches<input type="number" name="community" min={1} max={100000} defaultValue={30} required/></label><label className="field">Coin reward<input type="number" name="coins" min={1} max={1000} defaultValue={50} required/></label><Button type="submit">Schedule event</Button></form></details>}
 <details><summary>Event leaderboard</summary>{e.leaderboard.map((x,i)=><div className="score-row" key={x.handle}><span>{i+1}. @{x.handle}</span><b>{x.wins} wins · {x.games} matches</b></div>)}</details>
 </section>
}

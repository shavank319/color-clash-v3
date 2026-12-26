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
 <details><summary>Event leaderboard</summary>{e.leaderboard.map((x,i)=><div className="score-row" key={x.handle}><span>{i+1}. @{x.handle}</span><b>{x.wins} wins · {x.games} matches</b></div>)}</details>
 </section>
}

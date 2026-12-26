import EventPanel from "./EventPanel"
import {useEffect,useState} from "react"
import {socket} from "./socket"
import Button from "../components/Button"
import {items,collections,itemStyle,collectionPrice} from "../game/collection"
import Card from "../components/Card"

export default function Community({connected,setPrefs}){
 const [kind,setKind]=useState("back")
 const [data,setData]=useState(null),[message,note]=useState(""),[target,setTarget]=useState(""),[draft,setDraft]=useState(""),[channel,setChannel]=useState("global"),[players,setPlayers]=useState([]),[admin,setAdmin]=useState(null),[open,setOpen]=useState(false),[replay,setReplay]=useState(null),[step,setStep]=useState(0)
 function request(action,extra={}){
  socket.timeout(5000).emit("community",{action,target,...extra},(err,r)=>{
   if(err||!r?.ok)return note(r?.error||"Request timed out.")
   note(["report","bug"].includes(action)?"Report saved for administrator review.":"")
   if(action==="replay"){setReplay(r.replay);setStep(0);return}
   if(action==="search"){setPlayers(r.players);return}
   if(action==="admin"){setAdmin(r);return}
   setData(r)
   if((action==="collectionEquip"||action==="me")&&r.collection&&setPrefs)setPrefs(p=>({...p,collection:{...p.collection,...r.collection}}))
   if(r.equipped){localStorage.setItem("ccClubSkin",r.equipped);document.documentElement.dataset.clubskin=r.equipped}
   if(["resolve","ban","unban"].includes(action))request("admin")
  })
 }
 useEffect(()=>{
  if(!open||!connected)return
  request("me")
  const refresh=()=>request("me")
  socket.on("communityMessage",refresh)
  return ()=>socket.off("communityMessage",refresh)
 },[open,connected])
 return <details className="panel stack community" onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary>Community hub · Clubs, shop &amp; missions</summary>
 {!data?<p>Sign in with an account to access the community. <button onClick={()=>request("me")}>Refresh</button></p>:<>
 <div className="hub-stats"><div><strong>{data.coins}</strong><small>Coins</small></div><div><strong>{data.missions.daily}/3</strong><small>Daily matches</small></div><div><strong>{data.missions.weekly}/5</strong><small>Weekly wins</small></div></div>
 <p>Earn 25 bonus coins for 3 daily matches, 100 for 5 weekly wins and 200 for 15 monthly wins. No money or paid random rewards.</p>
 <EventPanel data={data} request={request}/><details className="hub-panel"><summary>Friends ranking</summary>{data.friendsRanking?.map((x,i)=><div className="score-row" key={x.handle}><span>{i+1}. @{x.handle}</span><b>{x.wins} wins · {x.xp} XP</b></div>)}</details>
 <div className="hub-grid">
 {data.season&&<section className="hub-panel"><h3>Free season rewards</h3><p>{data.season.wins} wins · {data.season.games} matches this UTC month</p>{data.season.tiers.map(t=><label key={t.wins} className="field">{t.wins} wins · {t.coins} coins {data.season.wins>=t.wins?"· Earned":""}<progress max={t.wins} value={Math.min(t.wins,data.season.wins)}/></label>)}</section>}<section className="hub-panel"><h3>Cosmetic shop</h3>{Object.entries(data.catalog).map(([item,cost])=><div key={item} className="field-row"><span className={"shop-swatch "+item.toLowerCase()}>{item}</span><Button variant="secondary" disabled={data.owned.includes(item)||data.coins<cost} onClick={()=>request("buy",{item})}>{data.owned.includes(item)?"Owned":cost+" coins"}</Button>{data.owned.includes(item)&&<Button variant="ghost" disabled={data.equipped===item} onClick={()=>request("equip",{item})}>{data.equipped===item?"Equipped":"Equip"}</Button>}</div>)}</section>
 <section className="hub-panel"><h3>Account collection</h3><label className="field">Category<select value={kind} onChange={e=>setKind(e.target.value)}>{Object.keys(collections).map(k=><option key={k}>{k}</option>)}</select></label><div className="collect-grid">{items.filter(i=>i.kind===kind).map(i=><div className="collect-item" key={i.id} style={itemStyle(i)}><span className="collect-swatch"/><b>{i.name}</b>{data.owned.includes(i.id)?<Button disabled={data.collection?.[kind]===i.id} onClick={()=>request("collectionEquip",{item:i.id})}>{data.collection?.[kind]===i.id?"Equipped":"Equip"}</Button>:<Button disabled={data.xp<200*(i.level-1)||data.coins<collectionPrice(i)} onClick={()=>request("collectionBuy",{item:i.id})}>{collectionPrice(i)} coins · L{i.level}</Button>}</div>)}</div></section>
 <section className="hub-panel"><h3>Club roster</h3>{data.clubRoster?.map(m=><div className="field-row" key={m.handle}><span>@{m.handle} · {m.role}</span>{m.role!=="leader"&&<div className="hub-actions"><Button variant="ghost" onClick={()=>request("clubRole",{target:m.handle,role:m.role==="officer"?"member":"officer"})}>{m.role==="officer"?"Member":"Officer"}</Button><Button variant="danger" onClick={()=>request("clubKick",{target:m.handle})}>Remove</Button></div>}</div>)}</section>
<section className="hub-panel"><h3>Find players &amp; clubs</h3><label className="field">Player handle or club name<input maxLength={18} value={target} onChange={e=>setTarget(e.target.value)}/></label>
 <div className="hub-actions"><Button variant="secondary" onClick={()=>request("search")}>Find players</Button><Button variant="secondary" onClick={()=>request("block")}>Block</Button><Button variant="secondary" onClick={()=>request("unblock")}>Unblock</Button><Button variant="danger" onClick={()=>{const reason=window.prompt("Reason for reporting this player (4–300 characters)");if(reason)request("report",{reason})}}>Report</Button></div>
 {players.map(p=><div className="field-row" key={p.handle}><button onClick={()=>setTarget(p.handle)}>@{p.handle}</button><small>{p.wins} wins</small></div>)}
 <small>Badges: {data.badges?.join(", ")||"None yet"}</small><small>Blocked: {data.blocked.join(", ")||"None"}</small>
 <div className="hub-actions">{data.club?<><strong>{data.club}</strong><Button onClick={()=>request("leaveClub")}>Leave club</Button></>:<><Button onClick={()=>request("createClub")}>Create club</Button><Button variant="secondary" onClick={()=>request("joinClub")}>Join club</Button></>}</div>
 {data.clubs.map(c=><div key={c.name} className="score-row"><b>{c.name}</b><span>{c.members} members</span><span>{c.wins} weekly wins</span></div>)}</section>
 </div>
 <section className="hub-panel"><h3>Community chat</h3><label className="field">Channel<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="global">Global</option>{data.club&&<option value="club">Club · {data.club}</option>}</select></label>
 <div className="hub-chat" role="log">{data.messages.filter(m=>m.channel===(channel==="global"?"global":"club:"+data.club)).map(m=><p key={m.id}><b>@{m.from}</b> {m.text}</p>)}</div>
 <form className="field-row" onSubmit={e=>{e.preventDefault();request("chat",{channel,text:draft});setDraft("")}}><input maxLength={200} aria-label="Community message" value={draft} onChange={e=>setDraft(e.target.value)}/><Button type="submit" disabled={!draft.trim()}>Send</Button></form><small>Public messages are temporary. Do not share private information.</small></section>
 <section className="hub-panel"><h3>Private friend messages</h3><p>Enter a mutual friend’s handle above. Only the two accounts can view these messages. Retained up to 30 days (up to 100 sent per sender).</p><div className="hub-chat" role="log">{data.direct?.map(m=><p key={m.id}><b>@{m.sender} → @{m.recipient}</b> {m.body}</p>)}</div><form className="field-row" onSubmit={e=>{e.preventDefault();request("dm",{text:draft});setDraft("")}}><input aria-label="Private message" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)}/><Button type="submit" disabled={!draft.trim()||!target.trim()}>Send privately</Button></form></section><details><summary>Mode statistics</summary>{data.stats?.map(s=><div key={s.mode} className="score-row"><b>{s.mode}</b><small>{s.games} matches · {s.wins} wins</small><span>{Math.round(100*s.wins/s.games)}%</span></div>)}</details><details><summary>Account match history</summary>{data.history.map((h,i)=><div key={i} className="score-row"><b>{h.mode}</b><span>{h.won?"Win":"Loss"}</span><small>{new Date(h.created).toLocaleDateString()}</small><Button variant="ghost" onClick={()=>request("replay",{id:h.id})}>Replay</Button></div>)}</details>{replay&&replay.frames?.length>0&&<section className="hub-panel"><h3>{replay.mode} replay</h3><div className="replay"><Card color={replay.frames[step].top.color} value={replay.frames[step].top.value}/><div><p>{replay.frames[step].action}</p><small>{replay.names.map((n,i)=>n+": "+replay.frames[step].counts[i]).join(" · ")}</small><input type="range" aria-label="Replay move" min={0} max={replay.frames.length-1} value={step} onChange={e=>setStep(+e.target.value)}/><p>{step+1} / {replay.frames.length}</p></div></div><Button onClick={()=>setReplay(null)}>Close replay</Button></section>}
 <Button variant="secondary" onClick={()=>{const reason=window.prompt("Describe the bug (8–600 characters). Do not include keys or personal information.");if(reason)request("bug",{reason})}}>Report a game bug</Button><details><summary>Moderation console</summary><Button variant="secondary" onClick={()=>request("admin")}>Load reports</Button>{admin&&<><p>{admin.online} connections · {admin.reports.length} open reports · {admin.memoryMB} MB process memory · {admin.uptime}s uptime</p>{admin.bugs?.map(r=><div className="hub-panel" key={r.id}><b>Bug report · @{r.handle}</b><p>{r.body}</p></div>)}{admin.reports.map(r=><div key={r.id} className="hub-panel"><b>@{r.target}</b><p>{r.reason}</p><Button onClick={()=>request("resolve",{id:r.id})}>Resolve</Button><Button variant="danger" onClick={()=>{if(window.confirm("Ban @"+r.target+"?"))request("ban",{target:r.target})}}>Ban</Button></div>)}{admin.bans.map(x=><Button key={x.handle} onClick={()=>request("unban",{target:x.handle})}>Unban @{x.handle}</Button>)}</>}</details>
 </>}
 <small role="status">{message}</small>
 </details>
}

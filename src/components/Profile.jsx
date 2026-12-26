import {itemById} from "../game/collection"
import {profile} from "../game/profile";
import {useState,useEffect} from "react";
import Button from "./Button";
import Card from "./Card";
function Replay({moves}){
 const [i,jump]=useState(0)
 const [playing,play]=useState(false)
 useEffect(()=>{
  if(!playing)return
  const timer=setTimeout(()=>i<moves.length-1?jump(i+1):play(false),1200)
  return ()=>clearTimeout(timer)
 },[i,moves,playing])
 const move=moves[i]
 return <div className="replay"><Card color={move.color} value={move.value}/><div className="stack">
 <p>{move.action}</p><small>{i+1} / {moves.length} · Hands {move.counts.join(" · ")}</small>
 <input type="range" aria-label="Replay move" min="0" max={moves.length-1} value={i} onChange={e=>jump(+e.target.value)}/>
 <Button onClick={()=>{if(i===moves.length-1)jump(0);play(!playing)}}>{playing?"Pause":"Play highlights"}</Button></div></div>
}
export default function Profile({name}){
 const p=profile(name)
 let equipped={}
 try{equipped=JSON.parse(localStorage.getItem("ccPreferences")||"{}").collection||{}}catch{}
 const [avatar,pick]=useState(()=>localStorage.getItem("ccAvatar"))
 const [replay,show]=useState(null)
 const [today]=useState(()=>new Date().toISOString().slice(0,10))
 const wins=p.day===today?p.daily:0
 return <section className="stack profile-detail">
 <div className="field-row"><h3>Level {1+Math.floor(p.xp/200)}</h3><b>{p.xp} XP</b></div>
 <progress max="200" value={p.xp%200}/>
 <div className="numbers">{[[p.games,"Played"],[p.wins,"Wins"],[p.games?Math.round(100*p.wins/p.games)+"%":"—","Win rate"],[p.best,"Best streak"]].map(([v,l])=><div key={l}><strong>{v}</strong><small>{l}</small></div>)}</div>
 <h3>Choose your avatar</h3><div className="reactions">{Array.from("🐯🦊🐼👾🦉🦁🐳🐸🦄🐙🦋🦖").map(a=><button aria-pressed={avatar===a} key={a} onClick={()=>{localStorage.setItem("ccAvatar",a);pick(a)}}>{a}</button>)}</div>
 <h3>Achievements</h3><div className="two-buttons">{[[p.wins>0,"First win"],[p.best>=3,"3 straight wins"],[p.games>=10,"10 games"],[p.modes?.length>=3,"Win 3 modes"]].map(([on,l])=><span className={on?"earned":""} key={l}>{on?"✓":"○"} {l}</span>)}</div>
 <strong>Daily · {Math.min(wins,3)} / 3 wins · +40 XP</strong>
 <small>Monthly season · {p.month===today.slice(0,7)?p.monthWins:0} / 10 wins for a champion frame and 100 XP. Resets in UTC.</small>
 <strong>Daily matches · {p.day===today?Math.min(p.dailyGames||0,3):0} / 3 · +30 XP</strong>
 <strong>Weekly wins · {Math.min(p.weekWins||0,5)} / 5 · +100 XP</strong>
 <h3>Titles</h3>{itemById(equipped.badge)&&<span className="earned">✦ {itemById(equipped.badge).name}</span>}<p>{itemById(equipped.title)?.name&&<strong>{itemById(equipped.title).name} · </strong>}{p.wins>=25?"Arena Champion":p.best>=3?"Rising Star":p.games>=10?"Veteran":"Challenger"}</p>
 <h3>Recent games</h3>
 {p.history.map(h=><div key={h.id}><div className="score-row"><b>{h.mode}</b>{h.win?"Win":"Loss"}<span>+{h.gain} XP</span></div>
 {h.moves?.length>0&&<><Button variant="ghost" onClick={()=>show(replay===h.id?null:h.id)}>{replay===h.id?"Close":"Replay"}</Button>{replay===h.id&&<Replay moves={h.moves}/>}</>}</div>)}
 <small>Browser progress covers solo and online matches. Level 2 unlocks Sunset and level 3 unlocks gold card backs. Account XP counts online play and sign-in rewards separately.</small>
 </section>
}

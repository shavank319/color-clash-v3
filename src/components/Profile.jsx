import {profile} from "../game/profile";
export default function Profile({name}){
 const p=profile(name);
 return <section className="stack profile-detail">
 <div className="field-row"><h3>Level {1+Math.floor(p.xp/200)}</h3><b>{p.xp} XP</b></div>
 <progress max="200" value={p.xp%200}/>
 <div className="numbers">{[[p.games,"Played"],[p.wins,"Wins"],[p.games?Math.round(100*p.wins/p.games)+"%":"—","Win rate"],[p.best,"Best streak"]].map(([v,l])=><div key={l}><strong>{v}</strong><small>{l}</small></div>)}</div>
 <h3>Achievements</h3><div className="two-buttons">{[[p.wins>0,"First win"],[p.best>=3,"3 straight wins"],[p.games>=10,"10 games"]].map(([on,l])=><span className={on?"earned":""} key={l}>{on?"✓":"○"} {l}</span>)}</div>
 <h3>Recent games</h3>
 {p.history.map(h=><div className="score-row" key={h.id}><b>{h.mode}</b>{h.win?"Win":"Loss"}<span>+{h.gain} XP</span></div>)}
 <small>Saved in this browser. Solo and online games earn XP. Level 2 unlocks the sunset table and level 3 unlocks gold card backs.</small>
 </section>
}

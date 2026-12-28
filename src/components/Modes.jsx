import {modes,info,modeClock,teamMode} from "../game/modes"
import PowerGuide from "./PowerGuide"
const icons=["✦","◑","ϟ","♜","⏱","♟","✧","⬢","♛","◈","⚡","◆","Ⅱ","✧","♟","✦","♛","↺","⊕"]
const accents=["#a8ef75","#bba2ff","#ff806e","#6edfff","#ffd36d","#82c6ff","#e8a7ff","#e2b39f","#ffbd67","#71efc1"]
const localInfo={Blitz:"Classic rules with five-second turns.",Custom:"Choose your time limit, starting hand and optional rules.",Practice:"No turn timer; practice at your own pace.",Teams:"Alternate seats form teams A and B.",Tournament:"Win two rounds to win the series."}
export default function Modes({mode,change,local=false}){
 const i=modes.indexOf(mode)
 return <section className="mode-picker" aria-label="Choose rules">
 <label className="field mode-field"><span>Game mode</span><select aria-label="Game mode" value={i<0&&!(local&&localInfo[mode])?"":mode} onChange={e=>change(e.target.value)}>
 <option value="" disabled>Select game mode…</option><optgroup label="Game modes">{modes.map(m=><option key={m} value={m}>{m}</option>)}</optgroup>{local&&<optgroup label="Local formats">{Object.keys(localInfo).map(m=><option key={m} value={m}>{m}</option>)}</optgroup>}</select></label>
 {i>=0?<div className="mode-preview" style={{"--mode-accent":accents[i%accents.length]}}><span className="mode-emblem" aria-hidden="true">{icons[i]}</span><div><strong>{mode}</strong><span>{modeClock(mode)} sec default · {teamMode(mode)?"Team play":"Free for all"}</span><p aria-live="polite">{info[mode]}</p></div></div>:local&&localInfo[mode]?<div className="mode-preview" style={{"--mode-accent":"#a8ef75"}}><span className="mode-emblem" aria-hidden="true">✦</span><div><strong>{mode}</strong><p>{localInfo[mode]}</p></div></div>:<p>Choose a mode to see its rules.</p>}
 {i>=0&&<PowerGuide mode={mode} compact/>}
 </section>
}

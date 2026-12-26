import {modes,info} from "../game/modes"
export default function Modes({mode,change}){
 return <section className="variants" aria-label="Choose rules">
 {modes.map((m,i)=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>change(m)}>
 <span aria-hidden="true">{["✦","◑","ϟ","♜","⏱","♟","✧","⬢","♛","◈","⚡","◆","Ⅱ","✧","♟","✦","♛","↺","⊕"][i]}</span><strong>{m}</strong><small>{["Match colors","Flip every card","Stack +5 and +8","Last one standing","5-second turns","Two teams","Surprise effects","Tougher penalties","Elimination arena","Pulse and shield","8-second rush","Color only","Twin turns","Storm sevens","Team relay","Charge energy","Earn crowns","Even reverses","Number fusion"][i]}</small></button>)}
 <p aria-live="polite">{info[mode]||(!mode?"Select a card to choose the rules.":"")}</p>
 </section>
}

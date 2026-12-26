import {useState} from "react";
import {collections,items,itemStyle,localUnlocked,emotes,itemMotif} from "../game/collection";
export default function Collection({prefs,setPrefs,xp=0}){
 const [kind,setKind]=useState("back");
 const selection=prefs.collection||{};
 return <details className="collection"><summary>Cosmetic collection</summary>
 <label className="field">Collection<select value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(collections).map(([k,n])=><option key={k} value={k}>{k} ({n})</option>)}</select></label>
 <p>Earn local XP to unlock cosmetics. Select an unlocked design to equip it.</p>
 <div className="collect-grid">{items.filter(x=>x.kind===kind).map(item=>{
 const open=localUnlocked(item,xp),active=selection[kind]===item.id;
 return <button key={item.id} className="collect-item" style={itemStyle(item)} disabled={!open} aria-pressed={active} onClick={()=>setPrefs(p=>({...p,collection:{...p.collection,[kind]:item.id}}))}><span className="collect-swatch" data-art-kind={kind} aria-hidden="true"><span className="art-shape">{kind==="title"?item.name:kind==="emote"?emotes[Number(item.id.split("-")[1])]:itemMotif(item)}</span></span><b>{item.name}</b><small>{active?"Equipped":open?"Equip":"Level "+item.level}</small></button>
 })}</div><button className="btn btn-secondary" onClick={()=>setPrefs(p=>({...p,collection:{}}))}>Reset collection</button></details>
}

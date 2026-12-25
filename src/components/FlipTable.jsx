import {useState} from "react"
import {visibleBacks} from "../game/modes.js"
import {canPlay,describeCard} from "../game/engine.js"
import "./FlipTable.css"

const symbols={Skip:"⊘",Rev:"⇄",W:"✦"}
export default function FlipTable({rules,names,seat,hand,top,currentColor,current,direction,canInteract}){
  const [choice,choose]=useState(null)
  const [expanded,expand]=useState(false)
  const rows=rules.opponentBacks??visibleBacks(rules,seat)
  if(!rows)return null
  const flips=canInteract?hand.filter(c=>c.type==="flip"&&c.back&&canPlay(c,hand,top,currentColor,rules)):[]
  const flip=flips.find(c=>choice===c.id)??flips[0]
  const color=flip?.back.color==="black"?flip.color:flip?.back.color
  const order=Array.from({length:names.length-1},(_,i)=>(seat+(i+1)*direction+names.length)%names.length)
  const side=rules.dark?"Light":"Shadow"
  return <section className={"flip-view"+(expanded?" expanded":"")} aria-label="Opponents’ reverse faces">
    <header><h3>{rules.dark?"☀":"☾"} {side} · Opponents’ backs</h3>
      <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"Compact":"Expand all"}</button>
    </header>
    {flip&&<div className="flip-forecast">
      <b>Preview</b>
      {flips.map(c=><button type="button" key={c.id} aria-pressed={c.id===flip.id} onClick={()=>choose(c.id)}>
        {c.color} ↻ → {describeCard(c.back)}{c.back.color==="black"?" ("+c.color+")":""}
      </button>)}
      <span>Outlined cards match after this Flip.</span>
    </div>}
    <div className="reverse-rows" key={side}>
    {order.map((i,index)=>{
      const backs=rows[i]||[]
      const playable=backs.map(c=>!!flip&&canPlay(c,backs,flip.back,color,rules))
      const matches=playable.filter(Boolean).length
      return <div className="reverse-player" key={i}>
        <div className="reverse-name"><strong title={names[i]}>{names[i]}</strong>
          <small>{current===i?"Playing":index===0&&current===seat?"Next":backs.length+" cards"}</small>
        </div>
        <div className="reverse-cards" tabIndex={0} role="group" aria-label={names[i]+" · "+side+" faces"}>
          {backs.map((face,j)=>{
            const label=describeCard(face)+(playable[j]?" · matches":"")
            return <span key={j} role="img" aria-label={label} title={label}
              className={"reverse-face mini-"+face.color+(playable[j]?" match":"")}>
              <b>{symbols[face.value]??face.value}</b>
            </span>
          })}
        </div>
        <small className="reply-count">{flip?matches+" / "+backs.length:backs.length+" cards"}</small>
      </div>
    })}
    </div>
  </section>
}

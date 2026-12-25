import {useState} from "react"
import Card from "./Card"
import Button from "./Button"
import {canPlay} from "../game/engine"
const c=(color,value,id,type="number")=>({color,value,id,type})
const lessons=[
 {top:c("red","5",0),cards:[c("red","2",1),c("blue","7",2),c("green","3",3)],tip:["Match the color of the top card.","ऊपर के कार्ड का रंग मिलाएँ।"]},
 {top:c("green","7",0),cards:[c("red","1",1),c("blue","7",2),c("yellow","3",3)],tip:["Match its number even if the color changes.","रंग अलग होने पर भी संख्या मिलाएँ।"]},
 {top:c("blue","4",0),cards:[c("red","2",1),c("blue","◈",2,"pulse"),c("green","9",3)],tip:["Play a matching Pulse card to earn another turn.","दूसरी चाल पाने के लिए मिलते रंग का पल्स कार्ड खेलें।"]},
 {top:c("yellow","+2",0,"draw2"),cards:[c("red","◇",1,"shield"),c("green","9",2),c("blue","6",3)],debt:2,tip:["In Pulse Arena, Shield cancels the attack.","पल्स एरीना में शील्ड हमले को रद्द करती है।"]}
]
export default function Tutorial({language,onClose}){
 const hi=language==="hi",[step,setStep]=useState(0),[note,setNote]=useState(""),[done,setDone]=useState(false)
 const l=lessons[step]
 return <div className="stack"><h3>{hi?"अभ्यास":"Practice the rules"} · {step+1}/{lessons.length}</h3><p>{l.tip[hi?1:0]}</p><div className="tutorial-top"><Card color={l.top.color} value={l.top.value}/></div><div className="tutorial-cards">{l.cards.map(card=><button type="button" key={card.id} aria-label={card.color+" "+card.value} disabled={done} onClick={()=>{if(canPlay(card,l.cards,l.top,l.top.color,{debt:l.debt||0,mode:"Pulse Arena"})){setDone(true);setNote(hi?"सही!":"Correct!") }else setNote(hi?"फिर कोशिश करें।":"Try a different card.")}}><Card color={card.color} value={card.value}/></button>)}</div><p role="status">{note}</p><Button disabled={!done} onClick={()=>{if(step===lessons.length-1)onClose();else{setStep(step+1);setDone(false);setNote("")}}}>{step===lessons.length-1?(hi?"हो गया":"Finish"):(hi?"आगे":"Next")}</Button></div>
}

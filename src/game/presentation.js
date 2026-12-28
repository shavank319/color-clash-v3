// Presentation only: public committed game events; no game-rule side effects.
const entries={
 pulse:["EXTRA TURN","◈","#8afaaf"],shield:["SHIELD","◇","#62e2e5"],mystery:["MYSTERY","✧","#caabff"],
 wave:["RIVAL WAVE","⚡","#ff9862"],surge:["SURGE","+3","#ff9862"],flip:["FLIP","↻","#c0a4ff"],eclipse:["PLAY AGAIN","☾","#8c9dff"],
 shadow:["SHADOW","+3","#a396ff"],swap:["SWAP","⇆","#63dee6"],blast:["BLAST","+5","#ff926d"],nova:["NOVA","+8","#ff79b3"],
 skip:["SKIP","⊘","#ffd16a"],reverse:["REVERSE","⇄","#7bafff"],draw2:["+2","+2","#ff695e"],wild4:["+4","+4","#ff8ac7"],wild:["WILD COLOR","✦","#e5b1ff"],
 uno:["UNO!","!","#c7f878"],catch:["UNO CAUGHT","!","#ff6b73"],timeout:["TIME UP","⌛","#ff6b73"],start:["GAME ON","✦","#c7f878"],
 rush:["RUSH BONUS","⚡","#ffd16a"],twin:["TWIN BONUS","Ⅱ","#75c9ff"],energy:["ENERGY BOOST","ϟ","#8afaaf"],
 crown:["CROWN EARNED","♛","#f8d552"],reality:["REALITY REVERSED","⇄","#9da1ff"],fusion:["CARD FUSION","◆","#ff9cca"],
 relay:["TEAM RELAY","⇆","#62e2e5"],lock:["COLOR SHIFT","✦","#f8d552"],storm:["MYSTERY STORM","✧","#cf9aff"]
}
export function eventPresentation(event){
 if(!event)return null
 const key=entries[event.power]?event.power:event.kind
 const entry=entries[key]
 return entry?{key,label:entry[0],icon:entry[1],color:entry[2]}:null
}
export function effectBudget(quality='high',motion=true){
 if(!motion||quality==='low')return {motion:false,rays:0,flights:0,confetti:0}
 if(quality==='medium')return {motion:true,rays:6,flights:2,confetti:10}
 if(quality==='ultra')return {motion:true,rays:16,flights:6,confetti:32}
 return {motion:true,rays:10,flights:4,confetti:20}
}
export const motionEventKey=(match,event)=>event?String(match??'match')+':'+event.id:null

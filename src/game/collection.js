// Original procedural palette and geometric designs. No external art assets.
export const collections={avatar:50,back:30,table:20,frame:20,emote:30,victory:15,effect:15,title:20,badge:30,background:10}
const names={avatar:"Avatar",back:"Card back",table:"Table",frame:"Profile frame",emote:"Emote",victory:"Victory",effect:"Card effect",title:"Title",badge:"Badge",background:"Background"}
const titles=["First Spark","Color Scout","Deck Pilot","Prism Runner","Table Tactician","Shadow Guide","Quick Thinker","Card Weaver","Storm Rider","Crown Keeper","Pulse Knight","Fusion Artist","Wild Whisperer","Locksmith","Arena Scout","Night Ace","Royal Guard","Master of Hue","Clash Champion","Spectrum Legend"]
export const items=Object.entries(collections).flatMap(([kind,count])=>Array.from({length:count},(_,i)=>({id:kind+"-"+i,kind,name:kind==="title"?titles[i]:names[kind]+" "+String(i+1).padStart(2,"0"),hue:(i*137.508+kind.length*19)%360,level:1+Math.floor(i/3),pattern:i%5})))
export function itemById(id){return items.find(x=>x.id===id)}
export function itemStyle(item){return {"--collect-hue":item.hue,"--collect-angle":(item.pattern*36+25)+"deg","--collect-pattern":item.pattern}}
export function localUnlocked(item,xp){return Math.max(0,Number(xp)||0)>=200*(item.level-1)}
export const emotes=["✦","♥","☀","⚡","◆","☾","✿","★","☄","☁","♟","♫","✧","❄","☘","♜","☕","✌","🌈","🎉","🌀","🎈","💎","🌟","🎩","🚀","🍀","🔮","🎊","🏆"]
export function collectionPrice(item){return item.level===1?0:25*item.level}

// A unique pair of original geometric motifs for each numbered variant.
const motifs=["✦","◆","●","▲","▰","⬡","✺","✧","◈","◉"];
export function itemMotif(item){const i=Number(item.id.split("-")[1]);return motifs[i%10]+motifs[Math.floor(i/10)%10]}

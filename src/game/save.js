// Local-only resume, schema checked to avoid crashing on stale/corrupt browser data.
export function validateSave(v){
 const g=v?.game
 if(v?.schema!==1||typeof v.name!=="string"||!g||!Array.isArray(v.seats)||v.seats.length<2||v.seats.length>10||g.numPlayers!==v.seats.length||g.winner!==null||!Number.isInteger(g.currentPlayer)||g.currentPlayer<0||g.currentPlayer>=g.numPlayers||!Array.isArray(g.hands)||g.hands.length!==g.numPlayers||!g.hands.every(Array.isArray)||!Array.isArray(g.drawPile)||!Array.isArray(g.discardPile)||!g.discardPile.length||!Array.isArray(g.out)||typeof v.mode!=="string"||g.mode!==v.mode)return null
 const cards=[...g.hands.flat(),...g.drawPile,...g.discardPile],ids=new Set()
 for(const c of cards){if(!Number.isSafeInteger(c?.id)||ids.has(c.id)||typeof c.color!=="string"||typeof c.type!=="string"||typeof c.value!=="string")return null;ids.add(c.id)}
 if(g.out.includes(g.currentPlayer)||cards.length>100000)return null
 return v
}
export function readSave(name,storage=globalThis.localStorage){
 try{const v=validateSave(JSON.parse(storage.getItem("ccSave:"+name.toLowerCase())||"null"));return v?.name===name?v:null}catch{return null}
}
export function writeSave(name,value,storage=globalThis.localStorage){
 try{const v={...value,name,schema:1,updated:Date.now()};if(!validateSave(v))return false;storage.setItem("ccSave:"+name.toLowerCase(),JSON.stringify(v));return true}catch{return false}
}
export function clearSave(name,storage=globalThis.localStorage){try{storage.removeItem("ccSave:"+name.toLowerCase())}catch{}}

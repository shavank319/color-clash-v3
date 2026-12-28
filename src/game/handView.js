// Presentation only: every card remains in the actual game hand.
export const HAND_PAGE_SIZE=12;
const palette=["red","yellow","green","blue","black"];
const compare=new Intl.Collator(undefined,{numeric:true});
export function orderHand(hand,sort,playable){
 if(sort==="playable")return [...hand].sort((a,b)=>Number(playable.has(b.id))-Number(playable.has(a.id)));
 if(sort==="color")return [...hand].sort((a,b)=>palette.indexOf(a.color)-palette.indexOf(b.color)||compare.compare(String(a.value),String(b.value)));
 return hand;
}
export function handPage(hand,page){
 const pages=Math.max(1,Math.ceil(hand.length/HAND_PAGE_SIZE));
 const index=Math.min(pages-1,Math.max(0,page));
 return {pages,index,cards:hand.slice(index*HAND_PAGE_SIZE,(index+1)*HAND_PAGE_SIZE)};
}
export function pageForCard(hand,id){return Math.max(0,Math.floor(hand.findIndex(c=>c.id===id)/HAND_PAGE_SIZE))}

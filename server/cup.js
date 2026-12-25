// Only server-confirmed round wins count. Each match ID scores once.
export function newCup(target){
 return [2,3].includes(target)?{target,wins:[],champion:null,round:0}:null
}
export function finishRound(room){
 const c=room.cup, winner=room.game?.winner
 if(!c||winner==null||c.champion!=null||c.last===room.matchId)return
 c.last=room.matchId
 c.round++
 c.wins=room.players.map((_,i)=>(c.wins[i]||0)+Number(i===winner))
 if(c.wins[winner]>=c.target)c.champion=winner
}

// Shared whitelist — server never trusts arbitrary rule objects.
export function normalizeRules(input,mode){
 return {stack:mode==="Pulse Arena"||((mode==="Classic"||mode==="Custom")&&input?.stack===true),drawCount:[1,2,3].includes(input?.drawCount)?input.drawCount:1,unoPenalty:input?.unoPenalty!==false,continueWithBots:input?.continueWithBots===true}
}

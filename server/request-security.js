// Strict request envelope and bounded fixed-window limits. Never trust a
// client-supplied forwarding header as a network identity.
const stringEvents=new Set(["resumeSeat","inviteFriend","react"])
const fireAndForget=new Set(["react","voiceSignal","voiceMute","voiceLeave"])
const events=new Set(["account","community","party","bracket","inviteFriend","publicRooms","hostControl","ready","inviteQR","pingGame","findMatch","cancelSearch","syncRoom","resumeSeat","watch","react","vote","ladder","getLeaderboard","createRoom","joinRoom","leaveRoom","startGame","playCard","drawCard","callUno","catchUno","roomChat","voiceList","voiceJoin","voiceLeave","voiceMute","voiceSignal"])
export function record(value){return value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype}
export function validatePacket(event,args){
 const ack=typeof args.at(-1)==="function"?args.at(-1):null
 const payload=args[0],n=args.length-(ack?1:0)
 if(!events.has(event)||n!==1||(!ack&&!fireAndForget.has(event)))return {ok:false,ack}
 if(stringEvents.has(event)?typeof payload!=="string":!record(payload))return {ok:false,ack}
 return {ok:true,ack,payload}
}
export function normalizeAuth(value){
 const a=record(value)?value:{}
 return {identity:typeof a.identity==="string"&&/^[a-f0-9]{32}$/.test(a.identity)?a.identity:null,
  key:typeof a.key==="string"&&/^[a-f0-9]{48}$/.test(a.key)?a.key:null,
  avatar:typeof a.avatar==="string"?a.avatar:null,recover:a.recover===true}
}
// Max independent keys; expired records are reclaimed. If saturated, reject
// new buckets rather than allowing churn to bypass the limit.
export function windowLimiter({maxKeys=2048,now=Date.now}={}){
 const buckets=new Map()
 return (key,limit,windowMs)=>{
  const time=now()
  let entry=buckets.get(key)
  if(entry&&entry.until<=time){buckets.delete(key);entry=null}
  if(!entry){
   if(buckets.size>=maxKeys){for(const [k,v] of buckets)if(v.until<=time)buckets.delete(k)}
   if(buckets.size>=maxKeys)return false
   entry={count:0,until:time+windowMs};buckets.set(key,entry)
  }
  if(entry.count>=limit)return false
  entry.count++;return true
 }
}
export const turnMatches=(game,matchId,data)=>data?.matchId===matchId&&Number.isSafeInteger(data?.turnNumber)&&data.turnNumber===game.turnNumber
export const eventMatches=(game,matchId,data)=>data?.matchId===matchId&&Number.isSafeInteger(data?.eventId)&&data.eventId===game.lastEvent?.id

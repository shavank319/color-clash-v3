// Durable single-instance parties; explicit invitation acceptance and leader-only launch.
import {durableState} from "./durable-state.js"
export function createParties({mutual,blocked,launch,online,db,match,clubOf=()=>null,now=Date.now}){
 const store=durableState(db,"parties"),saved=store.load()||{}
 const parties=new Map(saved.parties||[]), membership=new Map(), invites=new Map(saved.invites||[]),queue=new Map()
 for(const [leader,p] of parties)for(const h of p.members)membership.set(h,leader)
 const persist=()=>store.save({parties:[...parties],invites:[...invites]})
 const fail=error=>({ok:false,error})
 const view=h=>{const p=parties.get(membership.get(h));return {ok:true,self:h,party:p?{leader:p.leader,members:p.members.map(handle=>({handle,online:online(handle)})),searching:queue.has(p.leader),messages:(p.messages||[]).filter(m=>!blocked(h,m.from))}:null,invites:[...invites.values()].filter(i=>i.to===h&&i.expires>now()&&parties.has(i.leader)).map(({leader})=>leader)}}
 function leave(h){
  const p=parties.get(membership.get(h));membership.delete(h)
  if(!p)return
  queue.delete(p.leader);p.members=p.members.filter(m=>m!==h);if(p.leader===h){parties.delete(p.leader);for(const m of p.members)membership.delete(m);for(const [k,i] of invites)if(i.leader===p.leader)invites.delete(k)}
 }
 function action(h,req={}){
  for(const [k,i] of invites)if(i.expires<=now()||!parties.has(i.leader))invites.delete(k)
  for(const [leader,q] of queue)if(now()-q.at>120000||!parties.get(leader)?.members.every(online))queue.delete(leader)
  const target=typeof req.target==='string'?req.target.toLowerCase():'',p=parties.get(membership.get(h))
  if(req.action==='create'){if(parties.size>=500)return fail('Party capacity reached.');if(p)return fail('Already in a party.');parties.set(h,{leader:h,members:[h],messages:[]});membership.set(h,h)}
  else if(req.action==='invite'){
   if(!p||p.leader!==h||p.members.length>=6||!online(target)||!mutual(h,target)||blocked(h,target)||membership.has(target)||target===h)return fail('Invite an available mutual friend.')
   if(invites.size>=2000)return fail('Invite queue busy.')
   invites.set(h+':'+target,{leader:h,to:target,expires:now()+120000})
  }else if(req.action==='accept'){
   const i=invites.get(target+':'+h),q=parties.get(target)
   if(p||!i||!q||q.members.length>=6||!mutual(h,target)||blocked(h,target))return fail('Invite expired or unavailable.')
   if(q.members.some(m=>blocked(m,h)))return fail('Party unavailable.')
   queue.delete(q.leader);q.members.push(h);membership.set(h,target);invites.delete(target+':'+h)
  }else if(req.action==='leave')leave(h)
  else if(req.action==='kick'){if(!p||p.leader!==h||!p.members.includes(target)||target===h)return fail('Leader only.');leave(target)}
  else if(req.action==='chat'){
   const text=typeof req.text==='string'?req.text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu," ").trim().slice(0,200):''
   if(!p||!text)return fail('Join a party and enter a message.')
   p.messages??=[];const latest=p.messages.findLast(m=>m.from===h)
   if(latest&&now()-latest.at<1000)return fail('Slow down.')
   p.messages.push({from:h,text,at:now()});p.messages=p.messages.slice(-50)
  }else if(req.action==='cancelSearch'){if(!p||p.leader!==h)return fail('Leader only.');queue.delete(h)}
  else if(req.action==='search'){
   if(!p||p.leader!==h||p.members.length!==2||!match||!p.members.every(online))return fail('Two online party members required.')
   if(p.members.some((m,i)=>p.members.slice(i+1).some(n=>blocked(m,n))))return fail('Party member unavailable.')
   const mode=req.mode==='Team Clash'?'Team Clash':'Team Battle',clan=!!req.clan
   const club=clan?clubOf(h):null
   if(clan&&(!club||p.members.some(m=>clubOf(m)!==club)))return fail('Both members must belong to the same club.')
   for(const [leader,q] of queue){
    const other=parties.get(leader)
    if(!other||now()-q.at>120000||!other.members.every(online)){queue.delete(leader);continue}
    if(leader===h||q.mode!==mode||q.clan!==clan||clan&&(q.club===club||other.members.some(m=>clubOf(m)!==q.club))||other.members.some(m=>p.members.some(n=>blocked(m,n))))continue
    const result=match([...other.members],[...p.members],mode)
    if(!result.ok)continue
    queue.delete(leader);queue.delete(h);persist();return result
   }
   queue.set(h,{mode,clan,club,at:now()})
  }
  else if(req.action==='launch'){
   if(!p||p.leader!==h)return fail('Party leader only.')
   if(p.members.some((m,i)=>p.members.slice(i+1).some(n=>blocked(m,n))))return fail('Party member unavailable.')
   const result=launch([...p.members],req.mode,h);if(!result.ok)return result
   leave(h);persist();return result
  }else if(req.action!=='view')return fail('Unknown party action.')
  if(req.action!=='view')persist();return view(h)
 }
 function remove(h){leave(h);for(const p of parties.values())p.messages=(p.messages||[]).filter(m=>m.from!==h);for(const [k,i] of invites)if(i.leader===h||i.to===h)invites.delete(k);persist()}
 return {action,remove}
}

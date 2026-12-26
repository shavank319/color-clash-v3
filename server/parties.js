// Ephemeral single-instance parties; explicit invitation acceptance and leader-only launch.
export function createParties({mutual,blocked,launch,online,now=Date.now}){
 const parties=new Map(), membership=new Map(), invites=new Map()
 const fail=error=>({ok:false,error})
 const view=h=>{const p=parties.get(membership.get(h));return {ok:true,self:h,party:p?{leader:p.leader,members:p.members.map(handle=>({handle,online:online(handle)}))}:null,invites:[...invites.values()].filter(i=>i.to===h&&i.expires>now()&&parties.has(i.leader)).map(({leader})=>leader)}}
 function leave(h){
  const p=parties.get(membership.get(h));membership.delete(h)
  if(!p)return
  p.members=p.members.filter(m=>m!==h);if(p.leader===h){parties.delete(p.leader);for(const m of p.members)membership.delete(m);for(const [k,i] of invites)if(i.leader===p.leader)invites.delete(k)}
 }
 function action(h,req={}){
  for(const [k,i] of invites)if(i.expires<=now()||!parties.has(i.leader))invites.delete(k)
  const target=typeof req.target==='string'?req.target.toLowerCase():'',p=parties.get(membership.get(h))
  if(req.action==='create'){if(parties.size>=500)return fail('Party capacity reached.');if(p)return fail('Already in a party.');parties.set(h,{leader:h,members:[h]});membership.set(h,h)}
  else if(req.action==='invite'){
   if(!p||p.leader!==h||p.members.length>=6||!online(target)||!mutual(h,target)||blocked(h,target)||membership.has(target)||target===h)return fail('Invite an available mutual friend.')
   if(invites.size>=2000)return fail('Invite queue busy.')
   invites.set(h+':'+target,{leader:h,to:target,expires:now()+120000})
  }else if(req.action==='accept'){
   const i=invites.get(target+':'+h),q=parties.get(target)
   if(p||!i||!q||q.members.length>=6||!mutual(h,target)||blocked(h,target))return fail('Invite expired or unavailable.')
   if(q.members.some(m=>blocked(m,h)))return fail('Party unavailable.')
   q.members.push(h);membership.set(h,target);invites.delete(target+':'+h)
  }else if(req.action==='leave')leave(h)
  else if(req.action==='kick'){if(!p||p.leader!==h||!p.members.includes(target)||target===h)return fail('Leader only.');leave(target)}
  else if(req.action==='launch'){
   if(!p||p.leader!==h)return fail('Party leader only.')
   if(p.members.some((m,i)=>p.members.slice(i+1).some(n=>blocked(m,n))))return fail('Party member unavailable.')
   const result=launch([...p.members],req.mode,h);if(!result.ok)return result
   leave(h);return result
  }else if(req.action!=='view')return fail('Unknown party action.')
  return view(h)
 }
 function remove(h){leave(h);for(const [k,i] of invites)if(i.leader===h||i.to===h)invites.delete(k)}
 return {action,remove}
}

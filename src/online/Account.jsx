import {useState,useEffect,useRef} from "react"
import {socket} from "./socket"
import Button from "../components/Button"
export function tier(r){return ["Bronze","Silver","Gold","Platinum","Diamond","Master","Grandmaster","Champion","Legend"][Math.max(0,Math.min(8,Math.floor(r/500)))]}
export default function Account({connected,setName,prefs,setPrefs}){

 const [google,setGoogle]=useState(false)
 useEffect(()=>{fetch("/auth/config").then(r=>r.json()).then(r=>setGoogle(r.google)).catch(()=>{})},[])
 const [recovery,setRecovery]=useState("")
 const [key,setKey]=useState(()=>localStorage.getItem("ccAccess")||"")
 const [handle,setHandle]=useState("")
 const [user,setUser]=useState()
 const [message,note]=useState("")
 const [authBusy,setAuthBusy]=useState(false)
 const authAttempt=useRef(0)
 function activateKey(k){
   if(!/^[a-f0-9]{48}$/.test(k))return note("Check your access key.")
   authAttempt.current++;setUser(null);setAuthBusy(true);note("Verifying access key…");localStorage.setItem("ccAccess",k);setKey(k);socket.disconnect().connect()
 }
 function sync(action){
  socket.timeout(5000).emit("community",{action,prefs},(err,r)=>{if(err||!r?.ok)return note(r?.error||"Sync failed.");if(action==="syncLoad"){if(!r.data)return note("No saved preferences.");setPrefs(p=>({...p,...r.data.prefs}));note("Saved settings restored.")}else note("Settings saved to account.")})
 }
 async function linkGoogle(){
  if(!window.confirm("Link your Google identity to this existing Color Clash account?"))return
  try{const r=await fetch("/auth/google/link",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key})}),data=await r.json();if(!r.ok||!data.url)throw Error(data.error||"Link failed");location.assign(data.url)}catch(e){note(e.message)}
 }
 function privacy(action){
  const confirmation=action==="delete"?window.prompt("This permanently deletes your account and online progress. Type your handle to confirm."):null
  if(action==="delete"&&confirmation!==user?.handle)return
  socket.timeout(5000).emit("account",{action,confirm:confirmation,key},(err,r)=>{
   if(err||!r?.ok)return note(r?.error||"Privacy request failed.")
   if(r.deleted){localStorage.removeItem("ccAccess");localStorage.removeItem("guestName");location.reload();return}
   const url=URL.createObjectURL(new Blob([JSON.stringify(r.data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="color-clash-account.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);note("Account export downloaded.")
  })
 }
 function request(action,target=handle){
   if(!socket.connected)return note("Reconnect and try again.")
   const id=socket.id,epoch=authAttempt.current,stored=localStorage.getItem("ccAccess")
   if(action==="register")setAuthBusy(true)
   socket.timeout(5000).emit("account",{action,handle:target},(err,r)=>{
    if(id!==socket.id||epoch!==authAttempt.current)return
    if(action==="register"||action==="me")setAuthBusy(false)
    if(err||!r?.ok){
      if(action==="me"&&!err&&r?.error==="Enter a valid private access key."){
        setUser(null)
        if(localStorage.getItem("ccAccess")===stored)localStorage.removeItem("ccAccess")
      }
      return note(r?.error||"Reconnect and try again.")
    }
    note("")
    if(r.code){setRecovery(r.code);return}
    if(r.key){setHandle("");activateKey(r.key);return}
    if(r.user){setUser(r.user);setName(r.user.handle);localStorage.setItem("guestName",r.user.handle)}
   })
 }
 useEffect(()=>{
   function refresh(){if(socket.connected&&localStorage.getItem("ccAccess"))request("me")}
   if(connected)refresh();else{setUser(null);setAuthBusy(false)}
   socket.on("friendChange",refresh)
   const midnight=setInterval(()=>{if(user&&user.day!==new Date().toISOString().slice(0,10))refresh()},60000)
   return ()=>{socket.off("friendChange",refresh);clearInterval(midnight)}
 },[connected,user?.day])
 return <details className="panel account"><summary>{user?"@"+user.handle+" · "+user.xp+" XP · Friends":"Account & friends · Optional"}</summary>
 <div className="stack">
 <p>Keep your private key safe. Anyone with it can use your account. Save a copy before signing out.</p>
 {!user&&<>{google&&<a className="btn btn-secondary" href="/auth/google/start">Sign in with Google</a>}<label className="field">New handle<input maxLength={12} value={handle} onChange={e=>setHandle(e.target.value)}/></label>
 <Button disabled={!connected||authBusy} onClick={()=>request("register")}>Create account</Button></>}
 <label className="field">Private access key<input type="password" autoComplete="off" readOnly={!!user} value={key} onChange={e=>setKey(e.target.value.trim())}/></label>
 {!user?<><Button disabled={!connected||authBusy} onClick={()=>activateKey(key)}>Sign in with key</Button><label className="field">Recovery code<input type="password" value={recovery} onChange={e=>setRecovery(e.target.value.trim())}/></label><Button variant="secondary" disabled={!connected||authBusy} onClick={()=>{const id=socket.id;setAuthBusy(true);socket.timeout(5000).emit("account",{action:"recover",handle,code:recovery},(err,r)=>{if(id!==socket.id)return;setAuthBusy(false);if(err||!r?.key)note(r?.error||"Recovery failed.");else{setRecovery("");activateKey(r.key)}})}}>Recover account using handle</Button></>:<>
 <Button variant="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(key);note("Private key copied. Store it securely.")}catch{note("Select the key field and copy manually.")}}}>Copy my private key</Button>
 {google&&<Button variant="secondary" onClick={linkGoogle}>Link Google to this account</Button>}<div className="two-buttons"><Button variant="secondary" onClick={()=>sync("syncSave")}>Save device settings to account</Button><Button variant="secondary" onClick={()=>sync("syncLoad")}>Restore account settings</Button></div><Button variant="secondary" onClick={()=>request("backup")}>Generate one-time recovery code</Button>{recovery&&<label className="field">Save this recovery code privately<input readOnly value={recovery}/></label>}
 <div className="two-buttons"><Button variant="secondary" onClick={()=>privacy("export")}>Export account data</Button><Button variant="ghost" onClick={()=>privacy("delete")}>Delete account</Button></div><strong>{user.games} online games · {user.wins} wins · Level {1+Math.floor(user.xp/200)}</strong>
 <progress style={{width:"100%",accentColor:"var(--accent)"}} max={7} value={user.claimed===user.day&&user.streak%7===0?7:user.streak%7} aria-label="Progress toward seventh-day reward"/>
 <small>{user.streak} consecutive days · 100 XP every seventh day · Resets at midnight UTC</small>
 <Button disabled={user.claimed===user.day} onClick={()=>request("claim")}>{user.claimed===user.day?"Daily reward claimed":"Claim daily reward"}</Button>
 <label className="field">Friend handle<input maxLength={12} value={handle} onChange={e=>setHandle(e.target.value)}/></label>
 <div className="two-buttons"><Button onClick={()=>request("add")}>Add friend</Button><Button variant="secondary" onClick={()=>request("me")}>Refresh</Button></div>
 {["requests","pending","friends"].map(k=><div key={k}><strong>{k.toUpperCase()} · {user[k].length}</strong>
 {user[k].map(n=><div key={n} className="field-row">@{n}{k==="friends"&&<small>{user.online.includes(n)?"● Online":"Offline"}</small>}{k==="requests"&&<Button onClick={()=>request("add",n)}>Accept</Button>}<Button variant="ghost" onClick={()=>request("remove",n)}>Remove</Button></div>)}</div>)}
 </>}
 {localStorage.getItem("ccAccess")&&<Button variant="ghost" onClick={()=>{localStorage.removeItem("ccAccess");location.reload()}}>Sign out</Button>}
 <small role="status">{message}</small></div></details>
}
export function Invite({code,send}){
 const [grid,setGrid]=useState()
 const link=location.origin+"/online?mode=join&code="+code
 return <><div className="two-buttons"><Button variant="secondary" onClick={()=>grid?setGrid(null):send("inviteQR",{},r=>setGrid(r.grid))}>{grid?"Hide":"Show"} QR</Button>
 <a className="share" href={"https://wa.me/?text="+encodeURIComponent("Join my Color Clash room "+link)} target="_blank" rel="noreferrer">WhatsApp ↗</a></div>
 {grid&&<svg width="200" style={{margin:"auto"}} role="img" aria-label="Scan to join" shapeRendering="crispEdges" viewBox={[-4,-4,grid.length+8,grid.length+8].join(" ")}><rect x="-4" y="-4" width="100%" height="100%" fill="white"/>{grid.map((row,y)=>row.map((on,x)=>on&&<rect key={x} x={x} y={y} width="1" height="1"/>))}</svg>}</>
}

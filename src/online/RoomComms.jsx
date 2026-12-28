import {createPortal} from "react-dom"
import {useState,useRef,useEffect} from "react"
import {createCall} from "./voice"
import {socket} from "./socket"
import "./RoomComms.css"

export default function RoomComms({room,inMatch=false,target=null,onHidden=()=>{}}){
  const code=room.code
  const [volume,setVolume]=useState(1),[ptt,setPtt]=useState(false),[levels,setLevels]=useState({})
  const [cool,lock]=useState(false)
  useEffect(()=>{if(cool){const t=setTimeout(()=>lock(false),1250);return ()=>clearTimeout(t)}},[cool])
  const [panel,setPanel]=useState(null)
  const open=panel?.inMatch===inMatch?panel.visible:!inMatch
  const show=visible=>setPanel({inMatch,visible})
  const [messages,setMessages]=useState([])
  const [draft,edit]=useState("")
  const [error,note]=useState("")
  const [unread,count]=useState(0)
  const [hidden,hide]=useState([])
  const [sending,setSending]=useState(false)
  const [moderation,setModeration]=useState("")
  const own=room.players.find(p=>p.id===socket.id)
  const keyOf=p=>p.commsId||p.id
  const secure=typeof window!=="undefined"&&window.isSecureContext
  const [voice,setVoice]=useState({people:[],states:{}})
  const [voiceTab,selectVoice]=useState(false)
  const voiceOnly=inMatch&&voiceTab
  useEffect(()=>{
    window.dispatchEvent(new CustomEvent("cc-voice-active",{detail:!!voice.joined}))
    return ()=>window.dispatchEvent(new CustomEvent("cc-voice-active",{detail:false}))
  },[voice.joined])
  const call=useRef(null),log=useRef(null)
  useEffect(()=>{
    const controller=createCall(socket,code,setVoice)
    call.current=controller
    return ()=>{controller.dispose();call.current=null}
  },[code])
  useEffect(()=>{
    if(!ptt||!voice.joined)return
    const stop=()=>call.current?.setMuted(true)
    stop();window.addEventListener("blur",stop);document.addEventListener("visibilitychange",stop)
    return ()=>{window.removeEventListener("blur",stop);document.removeEventListener("visibilitychange",stop)}
  },[ptt,voice.joined])
  useEffect(()=>{
    function message(m){
      if(m.code!==code||hidden.includes(m.senderKey||m.from))return
      setMessages(old=>old.some(x=>x.id===m.id)?old:[...old.slice(-79),m])
      if((!open||voiceOnly)&&m.from!==socket.id)count(n=>n+1)
    }
    socket.on("roomChat",message)
    return ()=>socket.off("roomChat",message)
  },[code,hidden,open,voiceOnly])
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[messages,open,voiceOnly])
  function toggle(){
    if(inMatch){
      const next=!open||voiceTab
      selectVoice(false)
      show(next)
      count(0)
      if(next)requestAnimationFrame(()=>log.current?.parentElement.querySelector("input")?.focus({preventScroll:true}))
      return
    }
    show(!open);count(0)
  }
  useEffect(()=>{if(inMatch&&voice.joined){show(false);selectVoice(false)}},[voice.joined,inMatch])
  function submit(e){
    e.preventDefault()
    const text=draft.trim()
    if(!text||!socket.connected||sending||own?.chatMuted)return
    setSending(true);note("");edit("")
    socket.timeout(5000).emit("roomChat",{code,text},(err,r)=>{
      setSending(false);
      if(err||!r?.ok){
        note(err?"Delivery unconfirmed.":r?.error||"Unable to send.")
        edit(old=>old||text)
      }
    })
  }
  useEffect(()=>{
    for(const p of room.players){
      call.current?.ignore(p.id,hidden.includes(keyOf(p)))
      if(levels[keyOf(p)]!=null)call.current?.peerVolume(p.id,levels[keyOf(p)])
    }
  },[room.players,hidden,levels])
  useEffect(()=>{onHidden(hidden);return ()=>onHidden([])},[hidden,onHidden])
  function ignore(p){
    const id=keyOf(p),muted=!hidden.includes(id)
    call.current?.ignore(p.id,muted)
    hide(old=>muted?[...old,id]:old.filter(x=>x!==id))
  }
  function moderate(p,action){
    if(!own?.registered||!p.registered)return
    const reason=action==="report"?window.prompt("Reason for reporting this player (4–300 characters). Do not include personal information."):null
    if(action==="report"&&(!reason||reason.trim().length<4||reason.length>300))return
    if(action==="block"&&!window.confirm("Block @"+p.name+" across Color Clash accounts? You can unblock from Community."))return
    socket.timeout(5000).emit("community",{action,target:p.name,reason},(err,r)=>{
      if(err||!r?.ok){setModeration(r?.error||"Request could not be confirmed.");return}
      if(action==="block"){const id=keyOf(p);hide(old=>old.includes(id)?old:[...old,id]);call.current?.ignore(p.id,true)}
      setModeration(action==="block"?"Player blocked. You can unblock from Community.":"Report saved for moderator review.")
    })
  }
  const controls=<div className={inMatch?"comms playing":"comms waiting-room"} onKeyDown={e=>{if(e.key==="Escape")show(false)}}>
    <div className="comms-bar">
      <button type="button" aria-expanded={open&&!voiceOnly} onClick={toggle}>💬 {inMatch?"Chat":"Room chat"} {unread>0&&<b>{unread}</b>} {open&&!voiceOnly?"▴":"▾"}</button>
      {voice.joined?<>{ptt?<button className={voice.muted?"":"mic-on"} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);call.current.setMuted(false)}} onPointerUp={()=>call.current.setMuted(true)} onPointerCancel={()=>call.current.setMuted(true)} onLostPointerCapture={()=>call.current?.setMuted(true)} onBlur={()=>call.current?.setMuted(true)} onKeyDown={e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();call.current.setMuted(false)}}} onKeyUp={e=>{if(e.key===" "||e.key==="Enter")call.current.setMuted(true)}}>{voice.muted?"Hold to talk":"Talking…"}</button>:<button className={voice.muted?"":"mic-on"} onClick={()=>call.current.mute()}>{voice.muted?"Unmute":"Mic on · Mute"}</button>}<button onClick={()=>{setPtt(!ptt);call.current.setMuted(true)}}>{ptt?"PTT on":"Push to talk"}</button>
        <button type="button" aria-expanded={open&&voiceOnly} onClick={()=>{selectVoice(true);show(!open||!voiceTab)}}>Voice settings</button><button className="hangup" onClick={()=>call.current.leave()}>Leave voice</button></>:<button onClick={()=>{if(voice.pending)call.current.leave();else if(inMatch){selectVoice(true);show(!open||!voiceTab)}else{show(true);count(0);if(open)document.getElementById("voice-join")?.focus()}}}>{voice.pending?"Cancel mic request":"🎙 Voice call ("+voice.people.length+")"}</button>}
    </div>
    {!open&&voice.warning&&<p role="alert">{voice.warning}</p>}
    {open&&<section className="comms-box" aria-label="Player chat and voice">
      <div className="comms-head"><strong>Chat &amp; Voice · {code}</strong><button onClick={()=>show(false)}>Close</button></div>
      {(!inMatch||voiceOnly)&&!voice.joined&&!voice.pending&&<><p>Join with your microphone. Other players who join can hear you and may see your network address. Headphones recommended.</p>
      <button id="voice-join" className="join-call" disabled={!secure} onClick={()=>call.current.join({muted:ptt})}>Join voice call</button>{!secure&&<p role="status">Voice needs HTTPS or localhost; text chat works here.</p>}</>}
      {voice.joined&&<label className="setting-row">Call volume · {Math.round(volume*100)}%<input type="range" min="0" max="1" step=".05" value={volume} onChange={e=>{const value=Number(e.target.value);setVolume(value);call.current.volume(value)}}/></label>}
      {inMatch&&!voiceOnly&&<div className="fast-react">{["👏","⚡","🤝","🎯","Well played!"].map(e=><button type="button" key={e} disabled={cool} onClick={()=>{lock(true);socket.emit("react",e)}}>{e}</button>)}</div>}
      {voice.joined&&voice.people.length<2&&<p>Waiting for another player to join voice.</p>}
      {voice.warning&&<div role="alert">{voice.warning} {voice.joined&&<button onClick={()=>call.current.resume()}>Enable audio</button>}</div>}
      {<div className="comms-members">{room.players.filter(p=>p.id!==socket.id).map(p=>{
        const member=voice.people.find(x=>x.id===p.id)
        return <div key={p.id}><span>{p.name} <small>{p.offline?"away":member?(member.muted?"muted":(voice.states[p.id]==="new"?"connecting":voice.states[p.id]||"in voice")):""}</small></span>
        {member&&voice.joined&&<label>Player volume<input aria-label={"Volume for "+p.name} type="range" min="0" max="1" step=".05" value={levels[keyOf(p)]??1} onChange={e=>{const n=Number(e.target.value);setLevels(x=>({...x,[keyOf(p)]:n}));call.current.peerVolume(p.id,n)}}/></label>}<div className="comms-player-actions"><button onClick={()=>ignore(p)} aria-pressed={hidden.includes(keyOf(p))}>{hidden.includes(keyOf(p))?"Unhide":"Hide chat & mute"}</button>{own?.isHost&&!room.quick&&!room.recovering&&!p.offline&&<button onClick={()=>socket.timeout(5000).emit("hostControl",{action:"mute",id:p.id},(err,r)=>setModeration(err||!r?.ok?r?.error||"Request timed out.":"Chat permission updated."))}>{p.chatMuted?"Allow room chat":"Pause room chat"}</button>}{own?.registered&&p.registered&&<><button onClick={()=>moderate(p,"block")}>Block account</button><button onClick={()=>moderate(p,"report")}>Report</button></>}</div></div>
      })}</div>}
      {moderation&&<small role="status">{moderation}</small>}
      {!voiceOnly&&<>
      <div className="comms-log" role="log" ref={log}>
        {!messages.length&&<p>Players only. Messages disappear when you leave or disconnect.</p>}
        {messages.filter(m=>!hidden.includes(m.senderKey||m.from)).map(m=><div key={m.id} className={m.from===socket.id?"mine":""}><strong>{m.from===socket.id?"You":m.name}</strong> {m.text}</div>)}
      </div>
      <form onSubmit={submit}><input maxLength={300} aria-label="Message players" placeholder={own?.chatMuted?"Host paused your chat":"Message players…"} disabled={!!own?.chatMuted} value={draft} onChange={e=>edit(e.target.value)}/><button disabled={!draft.trim()||sending||!!own?.chatMuted}>{sending?"Sending…":"Send"}</button></form>
      {error&&<small role="status">{error}</small>}
      </>}
    </section>}
  </div>
  return inMatch&&target?createPortal(controls,target):controls
}

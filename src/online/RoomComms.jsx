import {createPortal} from "react-dom"
import {useState,useRef,useEffect} from "react"
import {createCall} from "./voice"
import {socket} from "./socket"
import "./RoomComms.css"

export default function RoomComms({room,inMatch=false,target=null}){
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
      if(m.code!==code||hidden.includes(m.from))return
      setMessages(old=>[...old.slice(-79),m])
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
    if(!text||!socket.connected)return
    note("");edit("")
    socket.timeout(5000).emit("roomChat",{code,text},(err,r)=>{
      if(err||!r?.ok){
        note(err?"Delivery unconfirmed.":r?.error||"Unable to send.")
        edit(old=>old||text)
      }
    })
  }
  function ignore(id){
    const muted=!hidden.includes(id)
    call.current.ignore(id,muted)
    hide(old=>muted?[...old,id]:old.filter(x=>x!==id))
  }
  const controls=<div className={inMatch?"comms playing":"comms waiting-room"} onKeyDown={e=>{if(e.key==="Escape")show(false)}}>
    <div className="comms-bar">
      <button type="button" aria-expanded={open&&!voiceOnly} onClick={toggle}>💬 {inMatch?"Chat":"Room chat"} {unread>0&&<b>{unread}</b>} {open&&!voiceOnly?"▴":"▾"}</button>
      {voice.joined?<>{ptt?<button className={voice.muted?"":"mic-on"} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);call.current.setMuted(false)}} onPointerUp={()=>call.current.setMuted(true)} onPointerCancel={()=>call.current.setMuted(true)} onLostPointerCapture={()=>call.current?.setMuted(true)} onBlur={()=>call.current?.setMuted(true)} onKeyDown={e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();call.current.setMuted(false)}}} onKeyUp={e=>{if(e.key===" "||e.key==="Enter")call.current.setMuted(true)}}>{voice.muted?"Hold to talk":"Talking…"}</button>:<button className={voice.muted?"":"mic-on"} onClick={()=>call.current.mute()}>{voice.muted?"Unmute":"Mic on · Mute"}</button>}<button onClick={()=>{setPtt(!ptt);call.current.setMuted(true)}}>{ptt?"PTT on":"Push to talk"}</button>
        <button className="hangup" onClick={()=>call.current.leave()}>Leave voice</button></>:<button onClick={()=>{if(voice.pending)call.current.leave();else if(inMatch){selectVoice(true);show(!open||!voiceTab)}else{show(true);count(0);if(open)document.getElementById("voice-join")?.focus()}}}>{voice.pending?"Cancel mic request":"🎙 Voice call ("+voice.people.length+")"}</button>}
    </div>
    {!open&&voice.warning&&<p role="alert">{voice.warning}</p>}
    {open&&<section className="comms-box" aria-label="Player chat and voice">
      <div className="comms-head"><strong>Chat &amp; Voice · {code}</strong><button onClick={()=>show(false)}>Close</button></div>
      {(!inMatch||voiceOnly)&&!voice.joined&&!voice.pending&&<><p>Join with your microphone. Other players who join can hear you and may see your network address. Headphones recommended.</p>
      <button id="voice-join" className="join-call" onClick={()=>call.current.join()}>Join voice call</button></>}
      {voice.joined&&<label className="setting-row">Call volume · {Math.round(volume*100)}%<input type="range" min="0" max="1" step=".05" value={volume} onChange={e=>{const value=Number(e.target.value);setVolume(value);call.current.volume(value)}}/></label>}
      {inMatch&&!voiceOnly&&<div className="fast-react">{["👏","⚡","🤝","🎯","Well played!"].map(e=><button type="button" key={e} disabled={cool} onClick={()=>{lock(true);socket.emit("react",e)}}>{e}</button>)}</div>}
      {voice.joined&&voice.people.length<2&&<p>Waiting for another player to join voice.</p>}
      {voice.warning&&<div role="alert">{voice.warning} {voice.joined&&<button onClick={()=>call.current.resume()}>Enable audio</button>}</div>}
      {(!inMatch||voiceOnly||voice.joined)&&<div className="comms-members">{room.players.filter(p=>p.id!==socket.id).map(p=>{
        const member=voice.people.find(x=>x.id===p.id)
        return <div key={p.id}><span>{p.name} <small>{p.offline?"away":member?(member.muted?"muted":(voice.states[p.id]==="new"?"connecting":voice.states[p.id]||"in voice")):""}</small></span>
        {member&&voice.joined&&<label>Player volume<input aria-label={"Volume for "+p.name} type="range" min="0" max="1" step=".05" value={levels[p.id]??1} onChange={e=>{const n=Number(e.target.value);setLevels(x=>({...x,[p.id]:n}));call.current.peerVolume(p.id,n)}}/></label>}<button onClick={()=>ignore(p.id)}>{hidden.includes(p.id)?"Unhide":"Hide chat & mute"}</button></div>
      })}</div>}
      {(!voiceOnly||voice.joined)&&<>
      <div className="comms-log" role="log" ref={log}>
        {!messages.length&&<p>Players only. Messages disappear when you leave or disconnect.</p>}
        {messages.filter(m=>!hidden.includes(m.from)).map(m=><div key={m.id} className={m.from===socket.id?"mine":""}><strong>{m.from===socket.id?"You":m.name}</strong> {m.text}</div>)}
      </div>
      <form onSubmit={submit}><input maxLength={300} aria-label="Message players" placeholder="Message players…" value={draft} onChange={e=>edit(e.target.value)}/><button disabled={!draft.trim()}>Send</button></form>
      {error&&<small role="status">{error}</small>}
      </>}
    </section>}
  </div>
  return inMatch&&target?createPortal(controls,target):controls
}

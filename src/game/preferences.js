import {itemById} from "./collection";
import { useCallback, useEffect, useRef, useState } from "react";
import {eventPresentation,motionEventKey} from "./presentation.js";
import {modeMusicWaveAsync} from "./modeMusic.js";
import { createSoundEngine } from "./audio.js";

function playClip(pool,clip,volume){
  if(!pool[clip])pool[clip]=new Audio("/fx"+clip+".mp3")
  const a=pool[clip]
  a.currentTime=0
  a.volume=volume
  a.play().catch(()=>{})
}

const defaults={colorblind:false,dataSaver:false,language:"en",haptics:false,sound:true,sfxVolume:.65,music:false,musicVolume:.24,motion:true,quality:"high",announcements:false,theme:"midnight"};
export function usePreferences() {
  const [prefs, setPrefs] = useState(() => {
    try { return {...defaults,...JSON.parse(localStorage.getItem("ccPreferences") || "{}")}; }
    catch { return {...defaults}; }
  });
  useEffect(() => {
    document.documentElement.dataset.quality=prefs.dataSaver?"low":prefs.quality||"high";
    document.documentElement.dataset.colorblind=prefs.colorblind?"on":"off";
    document.documentElement.lang=prefs.language||"en";
    if(prefs.avatar!==undefined)localStorage.setItem("ccAvatar",prefs.avatar);
    document.documentElement.dataset.clubskin=localStorage.getItem("ccClubSkin")||"";
    document.documentElement.dataset.gold=prefs.gold?"on":"off";
    document.documentElement.dataset.skin=prefs.skin||"classic";
    document.documentElement.dataset.theme = prefs.theme;
    for(const kind of ["back","table","frame","avatar","background","effect","victory","badge","emote","title"]){
      const item=itemById(prefs.collection?.[kind]);const root=document.documentElement;
      if(item?.kind===kind){root.dataset["collect"+kind[0].toUpperCase()+kind.slice(1)]=item.id;root.style.setProperty("--"+kind+"-hue",item.hue);root.style.setProperty("--"+kind+"-angle",(25+36*item.pattern)+"deg")}
      else {delete root.dataset["collect"+kind[0].toUpperCase()+kind.slice(1)];root.style.removeProperty("--"+kind+"-hue");root.style.removeProperty("--"+kind+"-angle")}
    }
    document.documentElement.dataset.motion = prefs.motion&&!prefs.dataSaver ? "on" : "off";
    try { localStorage.setItem("ccPreferences", JSON.stringify(prefs)); } catch { /* storage disabled */ }
  }, [prefs]);
  return [prefs, setPrefs];
}

export function useGameAudio(prefs,mode,dark) {
  const live=useRef(prefs);
  useEffect(()=>{live.current=prefs},[prefs]);
  const track=mode==="Dimension Flip"?(dark?2:1):["Chaos","Survival","Battle Royale","Hardcore","Speed Clash"].includes(mode)?2:["Blitz Rush","Energy Battle","Reverse Reality"].includes(mode)?4:["Color Lock","Twin Trouble","Card Fusion","Team Clash"].includes(mode)?3:["Mystery Storm","King of Colors"].includes(mode)?5:0;
  const player=useRef(null);
  const [talking,setTalking]=useState(false)
  useEffect(()=>{
    const change=e=>setTalking(e.detail)
    window.addEventListener("cc-voice-active",change)
    return ()=>window.removeEventListener("cc-voice-active",change)
  },[])
  const voiceRef=useRef(talking);voiceRef.current=talking;
  useEffect(()=>{
    if(!prefs.music||prefs.dataSaver)return;
    let a,generated,disposed=false;const controller=new AbortController();
    const resume=()=>{if(!a)return;if(document.hidden)a.pause();else if(a.paused)a.play().catch(()=>{})};
    // Defer synthesis until after the current UI update; cached loops reuse bytes.
    const load=async()=>{
      if(disposed)return;
      let wave;try{wave=await modeMusicWaveAsync(mode,dark,{signal:controller.signal})}catch{}
      if(disposed)return;
      generated=wave?URL.createObjectURL(new Blob([wave],{type:"audio/wav"})):null;
      a=new Audio(generated||"/mix"+track+".mp3");
      player.current=a;a.loop=true;a.volume=live.current.musicVolume*(voiceRef.current?.22:1);resume()
    };
    const timer=setTimeout(load,0);
    document.addEventListener("visibilitychange",resume);window.addEventListener("pointerdown",resume);
    return ()=>{disposed=true;controller.abort();clearTimeout(timer);if(a){a.pause();if(generated){a.removeAttribute("src");URL.revokeObjectURL(generated)}if(player.current===a)player.current=null}document.removeEventListener("visibilitychange",resume);window.removeEventListener("pointerdown",resume)};
  },[track,mode,dark,prefs.music,prefs.dataSaver]);
  useEffect(()=>{if(player.current)player.current.volume=prefs.musicVolume*(talking?.22:1)},[prefs.musicVolume,talking,track,mode,dark,prefs.music]);
  const clips=useRef([]);
  const engine = useRef(null);
  useEffect(() => {
    const Context=window.AudioContext||window.webkitAudioContext;
    const audio=createSoundEngine(Context);
    engine.current=audio;
    const unlock=()=>{audio.unlock()};
    const click=e=>{if(e.target instanceof Element && e.target.closest("button:not(:disabled),a[href],select,input[type=checkbox]"))audio.play("click")};
    const visibility=()=>{audio.configure({},!document.hidden);if(document.hidden){clips.current.forEach(a=>a?.pause());if(window.speechSynthesis)window.speechSynthesis.cancel()}};
    window.addEventListener("pointerdown",unlock,true);
    window.addEventListener("keydown",unlock,true);
    document.addEventListener("click",click,true);
    document.addEventListener("visibilitychange",visibility);
    visibility();
    return ()=>{window.removeEventListener("pointerdown",unlock,true);window.removeEventListener("keydown",unlock,true);document.removeEventListener("click",click,true);document.removeEventListener("visibilitychange",visibility);audio.dispose();engine.current=null;clips.current.forEach(a=>a.pause());clips.current=[]};
  },[]);
  useEffect(()=>{
    engine.current?.configure({...prefs,music:false,voiceActive:talking});
    const volume=prefs.sfxVolume*(talking?.42:1);
    clips.current.forEach(a=>{if(!a)return;if(!prefs.sound||prefs.dataSaver||volume<=0)a.pause();else a.volume=volume});
    if(!prefs.announcements&&typeof window!=="undefined")window.speechSynthesis?.cancel();
  },[prefs,talking]);
  return useCallback(kind=>{
    const clip=({flip:0,eclipse:0,swap:0,shadow:1,blast:1,nova:1,tick:2})[kind];
    if(engine.current?.play(kind)||clip===undefined||live.current.dataSaver)return;
    if(live.current.sound&&!document.hidden&&live.current.sfxVolume>0)playClip(clips.current,clip,live.current.sfxVolume*(voiceRef.current?.42:1))
  },[]);
}

// Use committed game events, not click guesses. UNO and server re-renders cannot
// replay the previous sound. Countdown warnings only play for the human acting.
export function useMatchFeedback({matchId,event, winner, won, deadline, clockOffset=0, yourTurn, sound, haptics=false, seat}) {
  const previous=useRef(null);
  useEffect(()=>{
    if(!event)return;
    const key=motionEventKey(matchId,event);
    if(previous.current===key)return;
    previous.current=key;
    sound(eventPresentation(event)?.key||event.kind);
    if(haptics&&!document.hidden&&navigator.vibrate){
      if(event.target===seat&&event.amount>0)navigator.vibrate([25,40,25]);
      else if(event.actor===seat&&event.card)navigator.vibrate(12);
    }
    if(winner!=null) sound(won?"win":"lose");
    else if(event.uno && event.kind!=="uno")sound("uno");
    try{
      const prefs=JSON.parse(localStorage.getItem("ccPreferences")||"{}")
      if(prefs.announcements&&!document.hidden&&window.speechSynthesis){
        const phrase=prefs.language==="hi"?(winner!=null?(won?"जीत":"खेल समाप्त"):event.kind==="flip"?"कार्ड पलट गए":event.kind==="uno"?"एक कार्ड बाकी":event.kind==="timeout"?"समय समाप्त":null):winner!=null?(won?"Victory":"Match complete"):event.kind==="flip"?"Table flipped":event.kind==="uno"?"One card remaining":event.kind==="timeout"?"Time expired":null
        if(phrase){window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(phrase);utterance.volume=.6;utterance.lang=prefs.language==="hi"?"hi-IN":"en-US";window.speechSynthesis.speak(utterance)}
      }
    }catch{}
  },[matchId,event,winner,won,sound,haptics,seat]);
  const warning=useRef({key:null,last:null});
  useEffect(()=>{
    if(!yourTurn||deadline==null||winner!=null)return;
    const key=String(matchId??"match")+":"+deadline;
    if(warning.current.key!==key){
      warning.current={key,last:null};
      if(!document.hidden)sound("turn");
    }
    const tick=()=>{
      if(document.hidden)return;
      const remaining=Math.ceil((deadline-Date.now()-clockOffset)/1000);
      if(remaining>=1&&remaining<=5&&(warning.current.last==null||remaining<warning.current.last)){
        warning.current.last=remaining;sound("tick")
      }
    };
    tick();const timer=setInterval(tick,150);
    return ()=>clearInterval(timer);
  },[matchId,deadline,yourTurn,winner,sound,clockOffset]);
}

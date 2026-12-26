import {itemById} from "./collection";
import { useCallback, useEffect, useRef, useState } from "react";
import {modeMusicWave} from "./modeMusic.js";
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
  useEffect(()=>{
    if(!prefs.music||prefs.dataSaver)return;
    const wave=modeMusicWave(mode,dark);
    const generated=wave?URL.createObjectURL(new Blob([wave],{type:"audio/wav"})):null;
    const a=new Audio(generated||"/mix"+track+".mp3");
    player.current=a;a.loop=true;a.volume=live.current.musicVolume;
    const resume=()=>{if(document.hidden)a.pause();else if(a.paused)a.play().catch(()=>{})};
    resume();document.addEventListener("visibilitychange",resume);window.addEventListener("pointerdown",resume);
    return ()=>{a.pause();if(generated){a.removeAttribute("src");URL.revokeObjectURL(generated)}player.current=null;document.removeEventListener("visibilitychange",resume);window.removeEventListener("pointerdown",resume)};
  },[track,mode,dark,prefs.music,prefs.dataSaver]);
  useEffect(()=>{if(player.current)player.current.volume=prefs.musicVolume*(talking?.22:1)},[prefs.musicVolume,talking,track,prefs.music]);
  const clips=useRef([]);
  const engine = useRef(null);
  useEffect(() => {
    const Context=window.AudioContext||window.webkitAudioContext;
    const audio=createSoundEngine(Context);
    engine.current=audio;
    const unlock=()=>{audio.unlock()};
    const click=e=>{if(e.target instanceof Element && e.target.closest("button:not(:disabled),a[href],select,input[type=checkbox]"))audio.play("click")};
    const visibility=()=>{audio.configure({},!document.hidden)};
    window.addEventListener("pointerdown",unlock,true);
    window.addEventListener("keydown",unlock,true);
    document.addEventListener("click",click,true);
    document.addEventListener("visibilitychange",visibility);
    visibility();
    return ()=>{window.removeEventListener("pointerdown",unlock,true);window.removeEventListener("keydown",unlock,true);document.removeEventListener("click",click,true);document.removeEventListener("visibilitychange",visibility);audio.dispose();engine.current=null;clips.current.forEach(a=>a.pause());clips.current=[]};
  },[]);
  useEffect(()=>{engine.current?.configure({...prefs,music:false})},[prefs]);
  return useCallback(kind=>{
    const clip=({flip:0,eclipse:0,swap:0,shadow:1,blast:1,nova:1,tick:2})[kind];
    if(clip===undefined||live.current.dataSaver)return engine.current?.play(kind);
    if(live.current.sound&&!document.hidden)playClip(clips.current,clip,live.current.sfxVolume)
  },[]);
}

// Use committed game events, not click guesses. UNO and server re-renders cannot
// replay the previous sound. Countdown warnings only play for the human acting.
export function useMatchFeedback({event, winner, won, deadline, clockOffset=0, yourTurn, sound, haptics=false, seat}) {
  const previous=useRef(null);
  useEffect(()=>{
    if(!event){previous.current=null;return}
    if(previous.current===event.id)return;
    previous.current=event.id;
    sound(event.kind);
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
  },[event,winner,won,sound,haptics,seat]);
  useEffect(()=>{
    if(!yourTurn||deadline==null||winner!=null)return;
    sound("turn");
    let last=-1;
    const tick=()=>{
      const remaining=Math.ceil((deadline-Date.now()-clockOffset)/1000);
      if(remaining>=1&&remaining<=5&&remaining!==last){last=remaining;sound("tick")}
    };
    tick();const timer=setInterval(tick,100);
    return ()=>clearInterval(timer);
  },[deadline,yourTurn,winner,sound,clockOffset]);
}

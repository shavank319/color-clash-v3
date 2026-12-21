import { useCallback, useEffect, useRef, useState } from "react";
import { createSoundEngine } from "./audio.js";

const defaults={haptics:false,sound:true,sfxVolume:.65,music:false,musicVolume:.24,motion:true,theme:"midnight"};
export function usePreferences() {
  const [prefs, setPrefs] = useState(() => {
    try { return {...defaults,...JSON.parse(localStorage.getItem("ccPreferences") || "{}")}; }
    catch { return {...defaults}; }
  });
  useEffect(() => {
    document.documentElement.dataset.gold=prefs.gold?"on":"off";
    document.documentElement.dataset.theme = prefs.theme;
    document.documentElement.dataset.motion = prefs.motion ? "on" : "off";
    try { localStorage.setItem("ccPreferences", JSON.stringify(prefs)); } catch { /* storage disabled */ }
  }, [prefs]);
  return [prefs, setPrefs];
}

export function useGameAudio(prefs) {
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
    return ()=>{window.removeEventListener("pointerdown",unlock,true);window.removeEventListener("keydown",unlock,true);document.removeEventListener("click",click,true);document.removeEventListener("visibilitychange",visibility);audio.dispose();engine.current=null};
  },[]);
  useEffect(()=>{engine.current?.configure(prefs)},[prefs]);
  return useCallback(kind=>engine.current?.play(kind),[]);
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

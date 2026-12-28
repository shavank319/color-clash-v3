import {useEffect,useRef,useState} from "react";

let promptEvent=typeof window==="undefined"?null:window.ccInstallPrompt;
if(typeof window!=="undefined"){
  window.addEventListener("beforeinstallprompt",e=>{
    e.preventDefault();promptEvent=e;window.dispatchEvent(new Event("cc-install"));
  });
  window.addEventListener("appinstalled",()=>{window.ccInstallPrompt=null;promptEvent=null;window.dispatchEvent(new Event("cc-install"))});
}

export function DeviceSettings({prefs,setPrefs}){
  const [device,setDevice]=useState({});
  const [message,setMessage]=useState("");
  useEffect(()=>{
    function sync(){
      setDevice({fullscreen:document.fullscreenEnabled,active:!!document.fullscreenElement,
        haptics:typeof navigator.vibrate==="function",install:!!promptEvent,
        standalone:window.matchMedia("(display-mode: standalone)").matches||navigator.standalone});
    }
    sync();document.addEventListener("fullscreenchange",sync);window.addEventListener("cc-install",sync);
    return ()=>{document.removeEventListener("fullscreenchange",sync);window.removeEventListener("cc-install",sync)};
  },[]);
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setMessage("");
    }catch{setMessage("Fullscreen is unavailable in this window.")}
  }
  async function install(){
    const event=promptEvent;if(!event)return;
    window.ccInstallPrompt=null;promptEvent=null;window.dispatchEvent(new Event("cc-install"));
    try{
      await event.prompt()
      const result=await event.userChoice
      setMessage(result.outcome==="accepted"?"Installation accepted. Look for Color Clash in your apps.":"Installation cancelled. You can install later from the browser menu.")
    }catch{setMessage("Use your browser menu to install Color Clash.")}
  }
  return <>
    {device.haptics&&<label className="setting-row"><span><b>Vibration</b><small>Card plays and draws</small></span><input type="checkbox" checked={!!prefs.haptics} onChange={e=>{const haptics=e.target.checked;setPrefs(p=>({...p,haptics}));navigator.vibrate(haptics?18:0)}}/></label>}
    <div className="device-controls">
      {device.fullscreen&&<button type="button" onClick={fullscreen}>{device.active?"Exit fullscreen":"Enter fullscreen"}</button>}
      {device.install&&!device.standalone&&<button type="button" onClick={install}>Install Color Clash</button>}
    </div>
    {device.standalone?<p className="install-help">Running as an app · Online rooms require a connection.</p>:!device.install&&<details className="install-help"><summary>Install on this device</summary><p>Open the HTTPS game link. In Safari on iPhone or iPad, choose Share → Add to Home Screen. In Chrome or Edge, use Install app in the browser menu when available.</p><p>After the first full load you can play locally offline. Launch Online rooms or Join a friend from supported app shortcuts.</p></details>}
    {message&&<p role="status">{message}</p>}
  </>;
}

export function useCardDrag(onCard,canInteract,top,hand){
  const drag=useRef(null),block=useRef(null);
  function clear(){
    const d=drag.current;
    d?.ghost?.remove();d?.area?.classList.remove("drop-active");
    drag.current=null;
  }
  useEffect(()=>clear,[canInteract,top,hand]);
  return (card,legal)=>({
    onPointerDown(e){
      if(!e.isPrimary||e.button!==0)return;
      clear();block.current=null;
      if(!legal)return;
      if(e.pointerType==="touch"&&window.matchMedia("(orientation:landscape) and (max-height:530px)").matches)return;
      const el=e.currentTarget;
      const area=el.closest(".board-main")?.querySelector(".table-center");
      if(!area)return;
      try{el.setPointerCapture(e.pointerId)}catch{return}
      drag.current={el,area,id:e.pointerId,x:e.clientX,y:e.clientY};
    },
    onPointerMove(e){
      const d=drag.current;if(!d||d.id!==e.pointerId)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.ghost){
        if(Math.hypot(dx,dy)<10)return;
        block.current=d.el;
        const side=d.area.getBoundingClientRect().right<d.el.getBoundingClientRect().left;
        if(side ? dx>=0||Math.abs(dx)<Math.abs(dy) : dy>=0||Math.abs(dx)>Math.abs(dy)){clear();return}
        const ghost=d.el.querySelector(".cc-card").cloneNode(true);
        ghost.classList.add("drag-copy");ghost.style.setProperty("--card-width",d.el.offsetWidth+"px");
        document.body.appendChild(ghost);d.ghost=ghost;
      }
      d.ghost.style.left=e.clientX+"px";d.ghost.style.top=e.clientY+"px";
      const r=d.area.getBoundingClientRect();
      d.area.classList.toggle("drop-active",e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom);
    },
    onPointerUp(e){
      const d=drag.current;if(!d||d.id!==e.pointerId)return;
      const r=d.area.getBoundingClientRect();
      const valid=d.ghost&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
      clear();if(valid&&legal)onCard(card,d.el);
    },
    onPointerCancel:clear,onLostPointerCapture:clear,
    onClick(e){
      if(e.detail!==0&&block.current===e.currentTarget){e.preventDefault();block.current=null;return}
      onCard(card,e.currentTarget);
    }
  });
}

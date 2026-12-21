import {useEffect,useRef,useState} from "react";

let promptEvent;
if(typeof window!=="undefined"){
  window.addEventListener("beforeinstallprompt",e=>{
    e.preventDefault();promptEvent=e;window.dispatchEvent(new Event("cc-install"));
  });
  window.addEventListener("appinstalled",()=>{promptEvent=null;window.dispatchEvent(new Event("cc-install"))});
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
    promptEvent=null;window.dispatchEvent(new Event("cc-install"));
    try{await event.prompt();await event.userChoice}catch{setMessage("Use your browser menu to install Color Clash.")}
  }
  return <>
    {device.haptics&&<label className="setting-row"><span><b>Vibration</b><small>Card plays and draws</small></span><input type="checkbox" checked={!!prefs.haptics} onChange={e=>{const haptics=e.target.checked;setPrefs(p=>({...p,haptics}));navigator.vibrate(haptics?18:0)}}/></label>}
    <div className="device-controls">
      {device.fullscreen&&<button type="button" onClick={fullscreen}>{device.active?"Exit fullscreen":"Enter fullscreen"}</button>}
      {device.install&&!device.standalone&&<button type="button" onClick={install}>Install Color Clash</button>}
    </div>
    {!device.standalone&&!device.install&&<p className="install-help">To install, look for Install app in your browser menu or Share → Add to Home Screen on iPhone.</p>}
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
      const el=e.currentTarget;
      const area=el.closest(".board-main")?.querySelector(".table-center");
      if(!area)return;
      el.setPointerCapture(e.pointerId);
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

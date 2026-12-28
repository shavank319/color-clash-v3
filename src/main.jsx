import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./arena.css";
import "./v300.css";
import "./v400.css";
import "./beta05.css";
import "./beta08.css";

// Keep the browser install event even on slow connections before the UI loads.
window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault()
  window.ccInstallPrompt=event
})
window.addEventListener("appinstalled",()=>{window.ccInstallPrompt=null})

const App = lazy(() => import("./App.jsx"));
const OnlineLobby = lazy(() => import("./online/OnlineLobby.jsx"));
const requestedOnline = window.location.pathname === "/online";
const showOnline = requestedOnline && navigator.onLine!==false;

async function boot(){
 if(new URLSearchParams(location.search).get("google")==="1"){
  try{const r=await fetch("/auth/session",{method:"POST",credentials:"same-origin"});const body=await r.json();if(r.ok&&/^[a-f0-9]{48}$/.test(body.key))localStorage.setItem("ccAccess",body.key)}catch{}
  history.replaceState(null,"","/online")
 }
 createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Suspense fallback={<p style={{ textAlign: "center", padding: 24 }}>Loading Color Clash…</p>}>
      {requestedOnline&&!showOnline&&<div className="notice" role="status">Offline · Local play is available. <button onClick={()=>location.reload()}>Retry online</button></div>}
      {showOnline ? <OnlineLobby /> : <App />}
    </Suspense>
  </StrictMode>,
);

}
boot();

if(import.meta.env.PROD && "serviceWorker" in navigator){
  navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).catch(err=>console.warn("Offline mode unavailable",err));
}

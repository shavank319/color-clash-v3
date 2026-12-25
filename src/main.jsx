import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./arena.css";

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

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Suspense fallback={<p style={{ textAlign: "center", padding: 24 }}>Loading Color Clash…</p>}>
      {requestedOnline&&!showOnline&&<div className="notice" role="status">Offline · Local play is available. <button onClick={()=>location.reload()}>Retry online</button></div>}
      {showOnline ? <OnlineLobby /> : <App />}
    </Suspense>
  </StrictMode>,
);

if(import.meta.env.PROD && "serviceWorker" in navigator){
  navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).catch(err=>console.warn("Offline mode unavailable",err));
}

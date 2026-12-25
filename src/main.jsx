import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./arena.css";

const App = lazy(() => import("./App.jsx"));
const OnlineLobby = lazy(() => import("./online/OnlineLobby.jsx"));
const showOnline = window.location.pathname === "/online";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Suspense fallback={<p style={{ textAlign: "center", padding: 24 }}>Loading Color Clash…</p>}>
      {showOnline ? <OnlineLobby /> : <App />}
    </Suspense>
  </StrictMode>,
);

if(import.meta.env.PROD && "serviceWorker" in navigator){
  navigator.serviceWorker.register("/sw.js").catch(err=>console.warn("Offline mode unavailable",err));
}

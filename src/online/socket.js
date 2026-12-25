import { io } from "socket.io-client";

// Vercel serves the SPA; deploy the persistent Socket.IO process separately.
export const serverUrl = import.meta.env.VITE_SOCKET_URL?.trim()
  || (import.meta.env.DEV ? "http://localhost:3012" : (typeof window!=="undefined"?window.location.origin:""));
export const socket = io(serverUrl || undefined, {
  auth: cb=>{
    let identity=localStorage.getItem("ccDevice");
    if(!identity){
      identity=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
      localStorage.setItem("ccDevice",identity);
    }
    cb({identity,avatar:localStorage.getItem("ccAvatar"),recover:true,key:localStorage.getItem("ccAccess")});
  },
  // Avoid the HTTP polling handshake on WebSocket-capable networks.
  // Socket.IO 4.8 tries the fallback if WebSocket cannot connect.
  transports:["websocket","polling"],
  tryAllTransports:true,
  rememberUpgrade:true,
  autoConnect: false,
  timeout: 8000,
});

import {createRoot} from "react-dom/client"
import "./src/index.css"
import "./src/arena.css"
import "./src/v300.css"
import "./src/v400.css"
import "./src/beta05.css"
import "./src/beta08.css"
import App from "./src/App.jsx"
createRoot(document.getElementById("root")).render(<App initialCount={document.body.dataset.deck?3:null} initialMode={document.body.dataset.deck||""}/>)

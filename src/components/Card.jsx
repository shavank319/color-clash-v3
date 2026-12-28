import {memo} from "react";
import "./Card.css";

const marks = { Skip: "⊘", Rev: "⇄", W: "✦" };
const names = { "◈":"Pulse","◇":"Shield", "✧":"Mystery", "↻":"Flip","⇆":"Swap","☾":"Eclipse","+3":"Draw Three","+5":"Blast","+8":"Nova", Skip: "Skip", Rev: "Reverse", W: "Wild", "+2": "Draw Two", "+4": "Wild Four" };

function Card({ color, value, faceDown = false, animate = false }) {
  const label = marks[value] || value;
  return (
    <div className={`cc-card ${faceDown ? "cc-back" : `cc-${color}`} ${animate ? "cc-card-enter" : ""}`} aria-hidden="true">
      {faceDown ? (
        <>
          <span className="card-back-corner">CC</span>
          <div className="card-back-emblem"><i/><i/><i/><i/></div>
          <strong className="card-back-brand">COLOR<br/>CLASH</strong>
          <span className="card-back-corner bottom">CC</span>
        </>
      ) : (
        <>
          <span className="cc-corner">{label}</span><span className="cc-color-symbol">{{red:"▲",yellow:"◆",green:"●",blue:"■",black:"✦",orange:"⬟",pink:"♥",purple:"✚",teal:"◒"}[color]||color?.slice(0,1).toUpperCase()}</span>
          <div className="cc-card-shape"><span className={`cc-mark ${String(label).length > 1 ? "cc-mark-wide" : ""}`}>{label}</span></div>
          {names[value] && <span className="cc-action-name">{names[value]}</span>}
          <span className="cc-corner cc-corner-bottom">{label}</span>
        </>
      )}
    </div>
  );
}
export default memo(Card);

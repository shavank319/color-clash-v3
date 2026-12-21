import "./Table.css";
import Card from "./Card";

const colorLabel = (c) => c ? c[0].toUpperCase()+c.slice(1) : "Any";

function Table({ discard, currentColor, children, drawCount, direction = 1, effect, landing, onDraw, canDraw = false }) {
  return (
    <div className="table">
      <div className="table-seats">{children}</div>
      <div className="table-center">
        <div className="pile">
          <button type="button" className="deck-stack" onClick={onDraw} disabled={!canDraw} aria-label={`Draw a card (${drawCount} remaining)`}>
            <Card faceDown/>
          </button>
          <span className="pile-label">Draw pile <b>{drawCount ?? "–"}</b></span>
        </div>
        <div className="table-orbit" aria-label={direction === 1 ? "Clockwise" : "Counterclockwise"}>
          <div className="direction-icon">{direction === 1 ? "↻" : "↺"}</div>
          <span>{direction === 1 ? "Clockwise" : "Counterclockwise"}</span>
          <div className="active-color"><i className={`colour-dot ${currentColor}`}/>{colorLabel(currentColor)}</div>
        </div>
        <div className="pile">
          {discard ? <div className={`discard-stack ${landing?"landing":""}`} key={discard.id}><Card color={discard.color} value={discard.value} animate/></div> : <div className="empty-slot"/>}
          <span className="pile-label">Discard pile</span>
        </div>
      </div>
      {effect}
      <div className="table-foot"><span className="tiny-logo"><i/><i/><i/><i/></span> COLOR CLASH</div>
    </div>
  );
}
export default Table;

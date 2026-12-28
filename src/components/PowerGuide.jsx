import Card from './Card'
import {powerList} from '../game/powers'
import {info} from '../game/modes'
export default function PowerGuide({mode='Classic',rules={},compact=false}){
 return <details className="power-guide"><summary><span className="power-icon">✦</span><span>Card powers &amp; rules</span><small>{mode}</small></summary>
 <p>{info[mode]||'Match the active color or number.'}</p>
 <div className="power-list">{powerList(mode,rules).map(([type,value,name,description])=><div className="power-entry" key={type}><div className="power-card"><Card color={type.startsWith('wild')?'black':type==='flip'?'blue':type==='blast'||type==='nova'?'red':'green'} value={value}/></div><div><strong>{name}</strong><p>{description}</p></div></div>)}</div>
 {!compact&&<p>Tap or drag highlighted playable cards. Draw to end your turn. Call UNO when you are down to one card.</p>}</details>
}

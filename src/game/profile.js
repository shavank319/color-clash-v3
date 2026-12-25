let rememberedKey,rememberedValue,rememberedProfile
export function readProfile(name){
  const k="clash:"+name.toLowerCase()
  try{
    const raw=localStorage.getItem(k)
    if(rememberedKey!==k||rememberedValue!==raw){
      rememberedProfile=JSON.parse(raw)||empty()
      rememberedValue=raw
      rememberedKey=k
    }
    return rememberedProfile
  }catch{return empty()}
}
export function profile(name){
  try{return JSON.parse(localStorage.getItem("clash:"+name.toLowerCase()))||empty()}catch{return empty()}
}
function empty(){return {games:0,wins:0,streak:0,best:0,xp:0,history:[]}}
export function finish(name,id,mode,win,moves=[]){
  const p=profile(name);
  if(p.history.some(h=>h.id===id))return;
  let gain=win?60:15;
  const day=new Date().toISOString().slice(0,10),month=day.slice(0,7)
  if(day!==p.day){p.day=day;p.daily=0;p.dailyGames=0}
  if(month!==p.month){p.month=month;p.monthWins=0}
  if(win){
    p.modes=[...new Set([...(p.modes||[]),mode])]
    if(++p.daily===3)gain+=40
    if(++p.monthWins===10){gain+=100;p.frame=true}
  }
  const week=new Date(Date.now()-((new Date().getUTCDay()+6)%7)*86400000).toISOString().slice(0,10)
  if(p.week!==week){p.week=week;p.weekWins=0}
  p.dailyGames=(p.dailyGames||0)+1
  if(p.dailyGames===3)gain+=30
  if(win){p.weekWins=(p.weekWins||0)+1;if(p.weekWins===5)gain+=100}
  p.games++;p.wins+=Number(win);p.streak=win?p.streak+1:0;
  p.best=Math.max(p.best,p.streak);p.xp+=gain;
  p.history=[{id,mode,win,gain,moves:moves.slice(-100)},...p.history].slice(0,12);
  try{localStorage.setItem("clash:"+name.toLowerCase(),JSON.stringify(p))}catch{/* private browsing */}
}

export function frame(g){
 const {color,value}=g.top||g.discardPile.at(-1)
 return {color,value,counts:g.handCounts||g.hands.map(h=>h.length),action:g.lastAction}
}

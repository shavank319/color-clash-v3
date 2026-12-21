export function profile(name){
  try{return JSON.parse(localStorage.getItem("clash:"+name.toLowerCase()))||empty()}catch{return empty()}
}
function empty(){return {games:0,wins:0,streak:0,best:0,xp:0,history:[]}}
export function finish(name,id,mode,win){
  const p=profile(name);
  if(p.history.some(h=>h.id===id))return;
  const gain=win?60:15;
  p.games++;p.wins+=Number(win);p.streak=win?p.streak+1:0;
  p.best=Math.max(p.best,p.streak);p.xp+=gain;
  p.history=[{id,mode,win,gain},...p.history].slice(0,12);
  try{localStorage.setItem("clash:"+name.toLowerCase(),JSON.stringify(p))}catch{/* private browsing */}
}

// Original procedural audio. No samples, external URLs, or copyrighted melodies.
// Frequencies, envelopes and timings are deliberately short and gentle.
export const SOUND_KINDS = ["click","play","draw","turn","tick","timeout","skip","reverse","draw2","wild4","wild","uno","catch","start","win","lose","join","invalid","pulse","shield","mystery","wave","flip","eclipse","swap","shadow","surge","blast","nova","rush","twin","energy","crown","reality","fusion","relay","lock","storm"];
const clamp = n => Math.max(0,Math.min(1,Number.isFinite(n)?n:0));
export function createSoundEngine(Context) {
  let ctx, effects, noise, disposed = false;
  let prefs = {sound:true,sfxVolume:.65,music:false,musicVolume:.24,voiceActive:false};
  let visible = true;
  const voices = new Set();
  function hold(node) {
    // Bound simultaneous oscillators/noise bursts when fast moves overlap.
    while(voices.size>=48){
      const oldest=voices.values().next().value;voices.delete(oldest);
      try{oldest.stop()}catch{}
    }
    voices.add(node);
    node.onended=()=>{voices.delete(node);try{node.disconnect()}catch{/* already disconnected */}};
  }
  function volume(node,v) {
    if(!node||!ctx)return;
    node.gain.setTargetAtTime(clamp(v),ctx.currentTime,.035);
  }
  function tone(bus, time, f, end, length, level=.1, type="sine") {
    if(!ctx||!bus)return;
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type=type;
    o.frequency.setValueAtTime(Math.max(30,f),time);
    o.frequency.exponentialRampToValueAtTime(Math.max(30,end),time+length);
    g.gain.setValueAtTime(.0001,time);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002,level),time+Math.min(.018,length/3));
    g.gain.exponentialRampToValueAtTime(.0001,time+length);
    o.connect(g);g.connect(bus);hold(o);
    o.onended=()=>{voices.delete(o);o.disconnect();g.disconnect()};
    o.start(time);o.stop(time+length+.02);
  }
  function swish(time,length=.12,freq=1800,level=.12,highPass=true) {
    if(!ctx||!noise)return;
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), g=ctx.createGain();
    src.buffer=noise;filter.type=highPass?"highpass":"lowpass";
    filter.frequency.setValueAtTime(freq,time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60,freq/2.2),time+length);
    g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(level,time+.012);
    g.gain.exponentialRampToValueAtTime(.0001,time+length);
    src.connect(filter);filter.connect(g);g.connect(effects);hold(src);
    src.onended=()=>{voices.delete(src);src.disconnect();filter.disconnect();g.disconnect()};
    src.start(time);src.stop(time+length);
  }
  function configure(next, isVisible=visible) {
    prefs={...prefs,...next};visible=isVisible;
    volume(effects,prefs.sound&&visible?prefs.sfxVolume*(prefs.voiceActive?.42:1):0);
  }
  async function unlock() {
    if(disposed||!Context)return false;
    try{
      if(!ctx){
        ctx=new Context();
        effects=ctx.createGain();
        effects.gain.value=0;
        effects.connect(ctx.destination);
        noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.55),ctx.sampleRate);
        const samples=noise.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      }
      if(ctx.state==="suspended")await ctx.resume();
      if(disposed)return false;
      configure(prefs);
      return ctx.state==="running";
    }catch{return false;}
  }
  function play(kind) {
    if(!ctx||ctx.state!=="running"||disposed||!prefs.sound||!visible||prefs.sfxVolume<=0||!SOUND_KINDS.includes(kind))return false;
    const t=ctx.currentTime+.008;
    const n=(f,end,len,level=.11,offset=0,type="triangle")=>tone(effects,t+offset,f,end,len,level,type);
    switch(kind){
      case "click": n(880,560,.045,.05);break;
      case "play": swish(t,.12,2100,.10);n(220,115,.09,.10,.065);break;
      case "draw": swish(t,.15,3500,.075);n(330,490,.075,.07,.06);break;
      case "turn": n(660,660,.10,.10);n(990,990,.15,.075,.09);break;
      case "tick": n(1050,720,.055,.075);break;
      case "timeout": n(180,85,.24,.16,0,"sawtooth");n(130,85,.21,.10,.19);break;
      case "skip": n(570,140,.19,.13);swish(t,.08,1500,.06);break;
      case "reverse": n(220,880,.23,.13);n(880,220,.23,.095,.12);break;
      case "draw2": [0,.13].forEach(d=>{n(180,68,.14,.15,d);swish(t+d,.09,2000,.07)});break;
      case "wild4": [0,.075,.15,.225].forEach((d,i)=>{n(270-i*35,70,.15,.14,d);swish(t+d,.09,2500,.055)});n(95,53,.35,.14,.29);break;
      case "wild": [440,659,880,1175].forEach((f,i)=>n(f,f*1.1,.25,.075,i*.055,"sine"));break;
      case "uno": [587,784,1047].forEach((f,i)=>n(f,f,.17,.11,i*.085));break;
      case "catch": n(420,160,.18,.12);n(220,110,.22,.10,.15);break;
      case "start": [330,440,660].forEach((f,i)=>n(f,f,.22,.08,i*.10));break;
      case "win": [523,659,784,880,1047].forEach((f,i)=>n(f,f,.39,.085,i*.14));n(262,262,.85,.08,.42,"sine");break;
      case "lose": [440,349,294].forEach((f,i)=>n(f,f*.97,.35,.075,i*.18,"sine"));break;
      case "join": n(520,680,.12,.075);n(830,960,.16,.08,.1);break;
      case "pulse": n(350,950,.18,.09);n(700,1200,.16,.07,.1);break;
      case "shield": swish(t,.2,1000,.08);n(290,175,.24,.12,0,"sine");break;
      case "mystery": n(444,780,.12,.08);n(690,400,.15,.07,.12);break;
      case "wave": swish(t,.3,1100,.11);n(180,55,.28,.13,0,"sawtooth");break;
      case "flip": swish(t,.26,4200,.12);n(520,170,.24,.07);n(170,780,.22,.08,.12);break;
      case "eclipse": n(330,660,.23,.085,0,"sine");n(495,990,.26,.07,.10,"sine");break;
      case "swap": swish(t,.12,2500,.09);n(350,700,.18,.08);n(700,350,.18,.08,.11);break;
      case "shadow": [0,.10,.20].forEach((d,i)=>n(230-i*30,72,.16,.10,d));break;
      case "surge": [0,.09,.18].forEach((d,i)=>n(360+i*90,120,.13,.095,d));break;
      case "blast": swish(t,.23,3200,.12);[0,.08,.16,.24,.32].forEach((d,i)=>n(220-i*20,62,.14,.08,d));break;
      case "nova": swish(t,.35,4800,.11);n(180,48,.34,.12);[0,.08,.16,.24,.32,.40,.48,.56].forEach((d,i)=>n(350-i*25,70,.10,.065,d));break;
      case "rush": swish(t,.14,2800,.08);[440,660,900].forEach((f,i)=>n(f,f*1.06,.11,.075,i*.05));break;
      case "twin": n(520,520,.12,.08);n(520,780,.17,.075,.13);break;
      case "energy": n(130,480,.24,.1,0,"sine");n(480,980,.18,.075,.17);break;
      case "crown": [392,523,659,784].forEach((f,i)=>n(f,f,.25,.065,i*.075,"sine"));break;
      case "reality": n(420,185,.18,.08);n(185,620,.24,.08,.14);swish(t,.16,1700,.065);break;
      case "fusion": n(294,440,.17,.075);n(370,440,.17,.075);n(659,780,.21,.08,.13);break;
      case "relay": n(280,520,.12,.075);n(520,280,.15,.075,.11);break;
      case "lock": n(490,620,.11,.07);n(620,740,.12,.07,.08);break;
      case "storm": swish(t,.25,1300,.10,false);n(160,58,.28,.09,0,"sine");n(360,900,.18,.07,.13);break;
      case "invalid": n(240,180,.09,.07,0,"sine");break;
    }
    return true;
  }
  function dispose(){
    disposed=true;
    for(const v of voices){try{v.stop()}catch{/* finished */}}
    voices.clear();
    if(ctx){try{Promise.resolve(ctx.close()).catch(()=>{})}catch{/* closed */}}
    ctx=null;
  }
  return {unlock, configure, play, dispose};
}

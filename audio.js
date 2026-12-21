// Original procedural audio. No samples, external URLs, or copyrighted melodies.
// Frequencies, envelopes and timings are deliberately short and gentle.
export const SOUND_KINDS = ["click","play","draw","turn","tick","timeout","skip","reverse","draw2","wild4","wild","uno","catch","start","win","lose","join","invalid"];
const clamp = n => Math.max(0,Math.min(1,Number.isFinite(n)?n:0));
const midi = n => 440*2**((n-69)/12);
export function createSoundEngine(Context, timers = globalThis) {
  let ctx, effects, music, noise, musicTimer, musicCursor = 0, nextBar = 0, disposed = false;
  let prefs = {sound:true,sfxVolume:.65,music:false,musicVolume:.24};
  let visible = true;
  const voices = new Set();
  function hold(node) {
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
  function startMusic() {
    if(!ctx||disposed||!prefs.music||!visible||musicTimer!=null||ctx.state!=="running")return;
    // An original low-volume ambient pattern; no samples or borrowed tunes.
    const progression=[[45,52,57,60],[43,50,55,59],[41,48,53,57],[48,55,60,64]];
    nextBar=ctx.currentTime+.08;
    const schedule=()=>{
      if(!ctx||ctx.state!=="running")return;
      if(nextBar<ctx.currentTime)nextBar=ctx.currentTime+.05;
      while(nextBar<ctx.currentTime+.24){
        const chord=progression[musicCursor++%progression.length];
        tone(music,nextBar,midi(chord[0]),midi(chord[0]),1.9,.12,"sine");
        [1,2,3,2].forEach((note,i)=>tone(music,nextBar+i*.5,midi(chord[note]+12),midi(chord[note]+12),.43,.055,"triangle"));
        nextBar+=2;
      }
    };
    schedule();musicTimer=timers.setInterval(schedule,100);
  }
  function stopMusic(){
    if(musicTimer!=null)timers.clearInterval(musicTimer);
    musicTimer=null;
  }
  function configure(next, isVisible=visible) {
    prefs={...prefs,...next};visible=isVisible;
    volume(effects,prefs.sound&&visible?prefs.sfxVolume:0);
    volume(music,prefs.music&&visible?prefs.musicVolume:0);
    if(prefs.music&&visible)startMusic();else stopMusic();
  }
  async function unlock() {
    if(disposed||!Context)return false;
    try{
      if(!ctx){
        ctx=new Context();
        effects=ctx.createGain();music=ctx.createGain();
        effects.gain.value=0;music.gain.value=0;
        effects.connect(ctx.destination);music.connect(ctx.destination);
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
      case "invalid": n(240,180,.09,.07,0,"sine");break;
    }
    return true;
  }
  function dispose(){
    disposed=true;stopMusic();
    for(const v of voices){try{v.stop()}catch{/* finished */}}
    voices.clear();
    if(ctx){try{Promise.resolve(ctx.close()).catch(()=>{})}catch{/* closed */}}
    ctx=null;
  }
  return {unlock, configure, play, dispose};
}

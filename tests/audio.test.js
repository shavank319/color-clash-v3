import test from "node:test";
import assert from "node:assert/strict";
import {createSoundEngine,SOUND_KINDS} from "../src/game/audio.js";
class Param {
  value=0;
  setValueAtTime(v,t){assert.ok(Number.isFinite(v)&&Number.isFinite(t));this.value=v}
  exponentialRampToValueAtTime(v,t){assert.ok(v>0&&Number.isFinite(v)&&Number.isFinite(t));this.value=v}
  setTargetAtTime(v,t,c){assert.ok(Number.isFinite(v)&&Number.isFinite(t)&&c>0);this.value=v}
}
class Node {
  gain=new Param();frequency=new Param();
  connect(){} disconnect(){}
  start(t){assert.ok(t>=0);FakeContext.starts++}
  stop(t=0){assert.ok(t>=0);FakeContext.stops++}
}
class FakeContext {
  static starts=0;static stops=0;static closed=0;
  currentTime=1;sampleRate=8000;state="suspended";destination={};
  createGain(){return new Node()}
  createOscillator(){return new Node()}
  createBufferSource(){return new Node()}
  createBiquadFilter(){return new Node()}
  createBuffer(_,size){const samples=new Float32Array(size);return {getChannelData:()=>samples}}
  async resume(){this.state="running"}
  async close(){this.state="closed";FakeContext.closed++}
}
test("original synthesizer schedules all 18 effects only after user audio unlock",async()=>{
  const audio=createSoundEngine(FakeContext);
  assert.equal(audio.play("play"),false);
  assert.equal(await audio.unlock(),true);
  for(const kind of SOUND_KINDS){
    const starts=FakeContext.starts;
    assert.equal(audio.play(kind),true,kind);
    assert.ok(FakeContext.starts>starts,kind);
  }
  assert.equal(audio.play("unknown"),false);
  audio.configure({sound:false});assert.equal(audio.play("wild"),false);
  audio.configure({sound:true,sfxVolume:0});assert.equal(audio.play("wild"),false);
  audio.configure({sfxVolume:.5},false);assert.equal(audio.play("wild"),false);
  audio.configure({},true);assert.equal(audio.play("wild"),true);
  audio.dispose();assert.equal(audio.play("draw"),false);assert.equal(await audio.unlock(),false);
});
test("music is opt-in, stops scheduling when disabled or hidden, and is cleaned up",async()=>{
  const intervals=new Set();
  const timers={setInterval(fn){intervals.add(fn);return fn},clearInterval(fn){intervals.delete(fn)}};
  const audio=createSoundEngine(FakeContext,timers);
  await audio.unlock();assert.equal(intervals.size,0);
  audio.configure({music:true});assert.equal(intervals.size,1);
  audio.configure({},false);assert.equal(intervals.size,0);
  audio.configure({},true);assert.equal(intervals.size,1);
  audio.configure({music:false});assert.equal(intervals.size,0);
  audio.configure({music:true});assert.equal(intervals.size,1);
  audio.dispose();assert.equal(intervals.size,0);
});
test("browsers without Web Audio fail silently and preserve gameplay",async()=>{
  const audio=createSoundEngine(undefined);
  assert.equal(await audio.unlock(),false);
  assert.equal(audio.play("play"),false);
  audio.dispose();
});

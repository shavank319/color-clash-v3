// Original procedural loops, using the project's existing code-synthesis workflow.
// No third-party recordings. Generate only when music is enabled.
import {modes} from './modes.js'
const tempos=[94,86,124,108,144,101,88,117,132,112,140,96,110,105,118,120,90,114,122]
const cache=new Map()
const scales=[[0,2,4,7,9],[0,3,5,7,10],[0,2,5,7,10],[0,3,7,9,10]]
function* renderWave(mode,dark=false,rate=16000){
 const i=modes.indexOf(mode)
 if(i<0)return null
 const key=mode+":"+Boolean(dark)+":"+rate
 if(cache.has(key)){const v=cache.get(key);cache.delete(key);cache.set(key,v);return v}
 const bpm=tempos[i],beat=60/bpm,n=Math.floor(rate*16*beat),samples=new Float32Array(n)
 const root=45+(i*5)%12+(dark?-5:0),scale=scales[i%scales.length],voice=.09+i%5*.022
 function note(start,duration,pitch,gain,harmonic=0){
  const begin=Math.floor(start*beat*rate),len=Math.floor(duration*beat*rate),f=440*2**((pitch-69)/12)
  for(let j=0;j<len;j++){const t=j/rate,phase=2*Math.PI*f*t,e=Math.min(1,j/(rate*.018),(len-j)/(rate*.05));samples[(begin+j)%n]+=gain*e*(Math.sin(phase)+harmonic*Math.sin(2*phase))}
 }
 // deterministic percussion: short filtered noise taps plus rounded bass pulses
 let seed=(i+1)*7919+(dark?19:0)
 function tap(start,duration,gain){
  const begin=Math.floor(start*beat*rate),len=Math.floor(duration*rate)
  let smooth=0
  for(let j=0;j<len;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/2147483648-1;smooth=.75*smooth+.25*white;samples[(begin+j)%n]+=gain*(white-smooth)*Math.exp(-5*j/len)}
 }
 for(let bar=0;bar<4;bar++){
  const base=root+[0,5,3,7][(bar+i)%4],offset=bar*4
  for(const interval of [0,7,12])note(offset,3.85,base+interval,.038,.1)
  for(let j=0;j<8;j++)if((j+i+bar)%5!==4)note(offset+j*.5,.35,base+12+scale[(j*(1+i%3)+bar+i)%5],voice,.12+(i%3)*.09)
  for(const step of [0,2+(i%2)*.5])note(offset+step,.72,base-12,.075,.05)
  for(let j=0;j<8;j++)if(j%2||i%3===0)tap(offset+j*.5,.045,.012+i%3*.004)
  if(i%2===0)note(offset+2.5,.42,base+7,.023,.18)
  if(dark)note(offset+1.5,1.1,base-5,.022,.04)
  yield;
 }
 const a=new ArrayBuffer(44+n*2),v=new DataView(a)
 const label=(at,str)=>{for(let j=0;j<str.length;j++)v.setUint8(at+j,str.charCodeAt(j))}
 label(0,'RIFF');v.setUint32(4,36+n*2,true);label(8,'WAVE');label(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);label(36,'data');v.setUint32(40,n*2,true)
 for(let j=0;j<n;j++){const edge=Math.min(1,j/128,(n-1-j)/128);v.setInt16(44+j*2,Math.round(Math.max(-1,Math.min(1,samples[j]*edge))*32767),true);if(j>0&&j%16384===0)yield}
 cache.set(key,a);if(cache.size>4)cache.delete(cache.keys().next().value)
 return a
}
// Preserve the synchronous renderer for deterministic tests/export, and give
// the browser a cooperative renderer to avoid a single long synthesis task.
export function modeMusicWave(mode,dark=false,rate=16000){
 const job=renderWave(mode,dark,rate);let step=job.next()
 while(!step.done)step=job.next()
 return step.value
}
export async function modeMusicWaveAsync(mode,dark=false,{signal,rate=16000}={}){
 const job=renderWave(mode,dark,rate)
 while(!signal?.aborted){
  const step=job.next()
  if(step.done)return step.value
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 job.return();return null
}

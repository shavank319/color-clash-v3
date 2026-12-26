"""Original procedural ambient tracks, no samples or recognizable songs.
Run with Python 3, NumPy and ffmpeg. Existing tracks 0-2 are untouched.
"""
import numpy as np
import subprocess, wave, tempfile
from pathlib import Path
rate=22050
root=Path(__file__).resolve().parents[1]/"public"
# Original interval sequences, different pace and timbre.
for index,(bpm,roots,pattern) in enumerate([
 (96,[45,48,43,50],[0,7,14,10,3,12,19,7]),
 (112,[48,46,43,45],[0,3,7,15,12,7,5,2]),
 (78,[43,50,48,46],[0,12,5,9,7,14,2,7])
],3):
 beat=60/bpm
 n=round(rate*beat*16); mix=np.zeros(n)
 def add(start,length,midi,gain,bright):
  t=np.arange(round(rate*length))/rate
  f=440*2**((midi-69)/12)
  env=np.minimum(t/.025,1)*np.sin(np.pi*np.minimum(t/length,1))**1.2
  a=(np.sin(2*np.pi*f*t)+bright*.28*np.sin(4*np.pi*f*t))*env*gain
  np.add.at(mix,(round(start*rate)+np.arange(len(a)))%n,a)
 for i,r in enumerate(roots):
  for j,off in enumerate([0,7,12]):add(i*beat*4,beat*3.8,r+off,.044,.5)
  for j in range(8):add((i*4+j*.5)*beat,beat*.48,r+12+pattern[(j+i)%8],.045,.9)
  for j in [0,2]:add((i*4+j)*beat,beat*.85,r-12,.07,.2)
 fade=round(rate*.02);mix[:fade]*=np.linspace(0,1,fade);mix[-fade:]*=np.linspace(1,0,fade)
 with tempfile.TemporaryDirectory() as d:
  name=Path(d)/"track.wav"
  with wave.open(str(name),"wb") as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes((np.clip(mix,-1,1)*32767).astype("<i2").tobytes())
  subprocess.run(["ffmpeg","-v","error","-y","-i",str(name),"-codec:a","libmp3lame","-b:a","64k",str(root/f"mix{index}.mp3")],check=True)

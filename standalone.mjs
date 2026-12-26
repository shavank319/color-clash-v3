import {build} from 'vite'
import react from '@vitejs/plugin-react'
import {readFileSync,writeFileSync} from 'node:fs'
const result=await build({configFile:false,plugins:[react()],publicDir:false,build:{write:false,cssCodeSplit:false,rolldownOptions:{input:'offline.jsx'}}})
const items=[result].flat().flatMap(x=>x.output)
const scripts=items.filter(x=>x.type==="chunk")
if(scripts.length!==1)throw Error('Multiple chunks')
let js=scripts[0].code
for(const name of ["mix","fx"]){
 const clips=(name==="mix"?[0,1,2,3,4,5]:[0,1,2]).map(i=>"data:audio/mpeg;base64,"+readFileSync("public/"+name+i+".mp3").toString("base64"))
 const old=js.length
 js=js.replace(new RegExp('`/'+name+'`\\+([a-zA-Z_$0-9]+)\\+`\\.mp3`','g'),(_,idx)=>JSON.stringify(clips)+'['+idx+']')
 if(old===js.length)throw Error('Audio path not found '+name)
}
const css=items.filter(x=>x.fileName.endsWith(".css")).map(x=>x.source).join("\n")
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Color Clash Final Offline</title><style>${css}</style><body><div id="root"></div><script type="module">${js.replaceAll('</script','<\\/script')}</script></body></html>`

writeFileSync("Color-Clash-Final-Offline.html",html)
for(const deck of ["Dimension Flip","Chaos","Survival"]){
  writeFileSync(deck.replace(" ","-")+"-Final.html",html.replace("<body>",'<body data-deck="'+deck+'">'))
}

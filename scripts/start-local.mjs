import net from 'node:net'
import {networkInterfaces} from 'node:os'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
// Probe a port without terminating other applications. LAN access is explicit.
const lan=process.argv.includes('--lan')
const host=lan?'0.0.0.0':'127.0.0.1'
const addresses=[]
if(lan){
 try{addresses.push(...new Set(Object.values(networkInterfaces()).flat().filter(a=>a&&!a.internal&&a.family==='IPv4').map(a=>a.address)))}catch{console.warn('Could not list network interfaces. Use ipconfig and pass --ip=YOUR_IPV4_ADDRESS.')}
 const manual=process.argv.find(a=>a.startsWith('--ip='))?.slice(5)
 if(manual){if(!net.isIPv4(manual))throw Error('Use a valid IPv4 address with --ip=...');if(!addresses.includes(manual))addresses.push(manual)}
 if(!addresses.length)throw Error('No LAN IPv4 detected. Run ipconfig, then npm run local:lan -- --ip=YOUR_IPV4_ADDRESS')
}
async function available(port){
 return new Promise(resolve=>{
  const probe=net.createServer()
  probe.once('error',()=>resolve(false))
  probe.listen(port,host,()=>probe.close(()=>resolve(true)))
 })
}
let port=3012
while(port<3032&&!await available(port))port++
if(port===3032)throw Error('Local ports 3012–3031 are busy.')
console.log('Color Clash Final — http://localhost:'+port)
if(lan){
 console.log('LAN testing only: use a trusted private Wi-Fi network. Do not forward this port.')
 for(const address of addresses)console.log('Phone / second PC: http://'+address+':'+port+'/online')
}
const origins=['localhost','127.0.0.1',...addresses].map(h=>'http://'+h+':'+port).join(',')
const child=spawn(process.execPath,['server/index.js'],{stdio:'inherit',env:{...process.env,PORT:String(port),LOCAL_ONLY:lan?'0':'1',CLIENT_ORIGIN:origins,SCORE_FILE:process.env.SCORE_FILE||'scores.json',OPEN_GAME:'1'}})
process.once('SIGINT',()=>child.kill())
const [code]=await once(child,'exit')
process.exitCode=code||0

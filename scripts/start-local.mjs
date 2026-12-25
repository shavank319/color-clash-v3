import net from 'node:net'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
// Probe a port without terminating other applications. Server binds loopback for local launch.
async function available(port){
 return new Promise(resolve=>{
  const probe=net.createServer()
  probe.once('error',()=>resolve(false))
  probe.listen(port,'127.0.0.1',()=>probe.close(()=>resolve(true)))
 })
}
let port=3012
while(port<3032&&!await available(port))port++
if(port===3032)throw Error('Local ports 3012–3031 are busy.')
console.log('Color Clash V200.1 — http://localhost:'+port)
const child=spawn(process.execPath,['server/index.js'],{stdio:'inherit',env:{...process.env,PORT:String(port),LOCAL_ONLY:'1',CLIENT_ORIGIN:'http://localhost:'+port+',http://127.0.0.1:'+port,SCORE_FILE:process.env.SCORE_FILE||'scores.json',OPEN_GAME:'1'}})
process.once('SIGINT',()=>child.kill())
const [code]=await once(child,'exit')
process.exitCode=code||0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync,existsSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {io} from 'socket.io-client'
import {VERSION} from '../server/version.js'
const baseEnv={...process.env,PORT:'0',LOCAL_ONLY:'1',OPEN_GAME:'0',ROOM_RECOVERY_KEY:'',SCORE_FILE:'',ACCOUNT_DB:':memory:',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''}
const ask=(s,e,data)=>s.timeout(5000).emitWithAck(e,data)
async function start(env={},cwd=process.cwd()){
 const child=spawn(process.execPath,[resolve('server/index.js')],{cwd,env:{...baseEnv,...env}})
 const port=await new Promise((yes,no)=>{
  let out='',err='';const timeout=setTimeout(()=>{child.kill();no(Error('Server startup timeout: '+err))},10000)
  child.stdout.on('data',d=>{out+=d;const m=out.match(/Server listening on port (\d+)/);if(m){clearTimeout(timeout);yes(m[1])}})
  child.stderr.on('data',d=>{err+=d})
  child.on('error',e=>{clearTimeout(timeout);no(e)})
  child.on('exit',c=>{clearTimeout(timeout);no(Error('Server exited '+c+': '+err))})
 })
 return {child,base:'http://127.0.0.1:'+port}
}
async function stop(child){if(child&&child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done}}
test('Readiness rejects missing build; legacy health remains accessible',async t=>{
 const root=mkdtempSync(join(tmpdir(),'cc-ready-'));let child
 t.after(async()=>{await stop(child);rmSync(root,{recursive:true,force:true})})
 const s=await start({},root);child=s.child
 assert.equal((await fetch(s.base+'/health')).status,200)
 const missing=await fetch(s.base+'/ready');assert.equal(missing.status,503);assert.equal((await missing.json()).version,VERSION)
 mkdirSync(join(root,'dist'));writeFileSync(join(root,'dist/index.html'),'fixture');writeFileSync(join(root,'dist/sw.js'),'fixture')
 const ready=await fetch(s.base+'/ready');assert.equal(ready.status,200);assert.equal((await ready.json()).status,'ready')
})
test('Disposable account and scores survive verified backup/restore; corrupt backup rejected', {timeout:30000},async t=>{
 const root=mkdtempSync(join(tmpdir(),'cc-release-')),db=join(root,'live.sqlite'),scores=join(root,'scores.json'),dest=join(root,'backup'),restored=join(root,'restored')
 let child;const sockets=[]
 t.after(async()=>{sockets.forEach(s=>s.close());await stop(child);rmSync(root,{recursive:true,force:true})})
 const boot=await start({ACCOUNT_DB:db,SCORE_FILE:scores});child=boot.child
 async function connect(base,key){const s=io(base,{forceNew:true,reconnection:false,auth:{key}});sockets.push(s);await once(s,'connect');return s}
 const guest=await connect(boot.base)
 const {key}=await ask(guest,'account',{action:'register',handle:'releaseqa'})
 assert.match(key,/^[a-f0-9]{48}$/)
 const account=await connect(boot.base,key)
 assert.equal((await ask(account,'account',{action:'claim'})).ok,true)
 const profile=(await ask(account,'account',{action:'me'})).user
 guest.close();account.close();await stop(child);child=null
 writeFileSync(scores,JSON.stringify([{name:'ReleaseQA',wins:1}]))
 writeFileSync(scores+'.ranked',JSON.stringify([['fixture',{name:'ReleaseQA',rating:1010,wins:1}]]))
 function run(script,args,env={}){return spawnSync(process.execPath,[script,...args],{env:{...baseEnv,...env},encoding:'utf8',timeout:10000})}
 const b=run('scripts/backup.mjs',[dest],{ACCOUNT_DB:db,SCORE_FILE:scores})
 assert.equal(b.status,0,b.stderr);assert.ok(existsSync(join(dest,'manifest.json')))
 assert.notEqual(run('scripts/backup.mjs',[dest],{ACCOUNT_DB:db,SCORE_FILE:scores}).status,0)
 const r=run('scripts/restore-check.mjs',[dest,restored]);assert.equal(r.status,0,r.stderr)
 assert.deepEqual(readFileSync(join(restored,'scores.json')),readFileSync(scores))
 assert.deepEqual(readFileSync(join(restored,'scores.json.ranked')),readFileSync(scores+'.ranked'))
 const again=await start({ACCOUNT_DB:join(restored,'clash.sqlite'),SCORE_FILE:join(restored,'scores.json')});child=again.child
 const logged=await connect(again.base,key),current=(await ask(logged,'account',{action:'me'})).user
 assert.equal(current.handle,profile.handle);assert.equal(current.xp,profile.xp);assert.equal(current.streak,profile.streak)
 logged.close();await stop(child);child=null
 writeFileSync(join(dest,'scores.json'),'[]')
 const bad=run('scripts/restore-check.mjs',[dest,join(root,'corrupt-restore')])
 assert.notEqual(bad.status,0);assert.match(bad.stderr,/checksum mismatch/);assert.ok(!existsSync(join(root,'corrupt-restore')))
 // Migration compatibility: the restored database still has the original account.
 const check=new DatabaseSync(join(restored,'clash.sqlite'),{readOnly:true})
 try{assert.equal(check.prepare('SELECT COUNT(*) n FROM users').get().n,1)}finally{check.close()}
})

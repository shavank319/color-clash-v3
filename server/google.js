import {randomBytes,createHash} from "node:crypto"
const random=n=>randomBytes(n).toString("hex")
const digest=x=>createHash("sha256").update(x).digest("hex")
export function googleAuth(db,env=process.env,request=fetch,identifyKey=()=>null){
 db.exec("CREATE TABLE IF NOT EXISTS google_accounts(subject TEXT PRIMARY KEY,handle TEXT UNIQUE); CREATE TABLE IF NOT EXISTS login_keys(digest TEXT PRIMARY KEY,handle TEXT NOT NULL)")
 const enabled=!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&env.PUBLIC_ORIGIN?.startsWith("https://"))
 const origin=enabled?new URL(env.PUBLIC_ORIGIN).origin:""
 const redirect=origin+"/auth/google/callback"
 const pending=new Map(),sessions=new Map()
 const accountDigest=handle=>db.prepare("SELECT digest FROM users WHERE handle=?").get(handle)?.digest
 const cookie=(key,val,age)=>key+"="+val+"; Path=/; Max-Age="+age+"; HttpOnly; Secure; SameSite=Lax"
 const readCookie=(req,key)=>req.headers.cookie?.split(";").map(x=>x.trim()).find(x=>x.startsWith(key+"="))?.slice(key.length+1)
 function prune(map){for(const [k,v] of map)if(v.expires<Date.now())map.delete(k)}
 function json(res,status,body){res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer"});res.end(JSON.stringify(body))}
 function go(res,path,cookies=[]){res.writeHead(303,{"Location":path,"Cache-Control":"no-store","Referrer-Policy":"no-referrer","Set-Cookie":cookies});res.end()}
 return async function auth(req,res){
  const u=new URL(req.url,"http://localhost")
  if(u.pathname==="/auth/config"){json(res,200,{google:enabled});return true}
  if(!u.pathname.startsWith("/auth/google/")&&u.pathname!=="/auth/session")return false
  if(!enabled){json(res,503,{error:"Google sign-in is not configured."});return true}
  prune(pending);prune(sessions)
  if((u.pathname==="/auth/google/start"&&req.method==="GET")||(u.pathname==="/auth/google/link"&&req.method==="POST")){
   let linkHandle=null,linkDigest=null
   if(u.pathname==="/auth/google/link"){
    if(req.headers.origin!==origin){json(res,403,{error:"Origin mismatch."});return true}
    try{let raw="";for await(const part of req){raw+=part;if(raw.length>2048)throw Error("Too large")}linkHandle=identifyKey(JSON.parse(raw).key)}catch{}
    linkDigest=linkHandle&&accountDigest(linkHandle)
    if(!linkHandle||!linkDigest){json(res,403,{error:"Valid existing account required."});return true}
   }
   if(pending.size>=500){json(res,429,{error:"Try again later."});return true}
   const state=random(32),verifier=random(32),challenge=createHash("sha256").update(verifier).digest("base64url")
   pending.set(state,{verifier,linkHandle,linkDigest,expires:Date.now()+600000})
   const url=new URL("https://accounts.google.com/o/oauth2/v2/auth")
   for(const [k,v] of Object.entries({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:redirect,response_type:"code",scope:"openid",state,code_challenge:challenge,code_challenge_method:"S256"}))url.searchParams.set(k,v)
   if(linkHandle){res.setHeader("Set-Cookie",cookie("cc_oauth",state,600));json(res,200,{url:url.href})}else go(res,url.href,[cookie("cc_oauth",state,600)]);return true
  }
  if(u.pathname==="/auth/google/callback"&&req.method==="GET"){
   const state=u.searchParams.get("state"),record=pending.get(state)
   if(!record||state!==readCookie(req,"cc_oauth")||!u.searchParams.get("code")){json(res,400,{error:"Sign-in expired or cancelled. Return to the game."});return true}
   pending.delete(state)
   try{
    const token=await request("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({code:u.searchParams.get("code"),client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirect,grant_type:"authorization_code",code_verifier:record.verifier}),signal:AbortSignal.timeout(10000)})
    if(!token.ok)throw Error()
    const {access_token}=await token.json()
    if(typeof access_token!=="string")throw Error()
    const who=await request("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:"Bearer "+access_token},signal:AbortSignal.timeout(10000)})
    if(!who.ok)throw Error()
    const {sub}=await who.json()
    if(typeof sub!=="string"||!sub||sub.length>255)throw Error()
    let handle=db.prepare("SELECT handle FROM google_accounts WHERE subject=?").get(sub)?.handle
    if(record.linkHandle){
     if(accountDigest(record.linkHandle)!==record.linkDigest)throw Error("Account credentials changed")
     if(handle&&handle!==record.linkHandle)throw Error("Google identity already belongs to another account")
     const existing=db.prepare("SELECT subject FROM google_accounts WHERE handle=?").get(record.linkHandle)
     if(existing&&existing.subject!==sub)throw Error("Existing Google identity already linked")
     if(!handle)db.prepare("INSERT INTO google_accounts VALUES(?,?)").run(sub,record.linkHandle)
     handle=record.linkHandle
    }
    if(!handle){
     db.exec("BEGIN IMMEDIATE")
     try{
      do{handle="g_"+random(5)}while(db.prepare("SELECT 1 FROM users WHERE handle=?").get(handle))
      db.prepare("INSERT INTO users(handle,digest) VALUES(?,?)").run(handle,digest(random(32)))
      db.prepare("INSERT INTO google_accounts VALUES(?,?)").run(sub,handle);db.exec("COMMIT")
     }catch(e){db.exec("ROLLBACK");throw e}
    }
    const userDigest=accountDigest(handle)
    if(!userDigest||sessions.size>=500)throw Error()
    const ticket=random(32);sessions.set(ticket,{handle,userDigest,expires:Date.now()+60000})
    go(res,origin+"/online?google=1",[cookie("cc_oauth","",0),cookie("cc_session",ticket,60)])
   }catch{json(res,502,{error:"Google sign-in could not finish. Return to the game and retry."})}
   return true
  }
  if(u.pathname==="/auth/session"&&req.method==="POST"){
   const ticket=readCookie(req,"cc_session"),s=sessions.get(ticket)
   if(req.headers.origin!==origin||!s){json(res,403,{error:"Session expired."});return true}
   sessions.delete(ticket)
   if(accountDigest(s.handle)!==s.userDigest){json(res,403,{error:"Session expired."});return true}
   const key=random(24)
   db.prepare("INSERT INTO login_keys VALUES(?,?)").run(digest(key),s.handle)
   res.setHeader("Set-Cookie",cookie("cc_session","",0));json(res,200,{key});return true
  }
  json(res,404,{error:"Not found"});return true
 }
}

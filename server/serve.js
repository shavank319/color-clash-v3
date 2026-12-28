import {VERSION} from "./version.js"
import {readFile} from "node:fs/promises"
import {extname} from "node:path"
import {createHash} from "node:crypto"
const mime={".mp3":"audio/mpeg",".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json",".svg":"image/svg+xml"}
const cache=new Map(),pending=new Map()
let cacheBytes=0
const CACHE_LIMIT=4*1024*1024,ENTRY_LIMIT=64
// Only content-hashed Vite assets are memory-cached. Mutable HTML, service
// workers and public files are read anew so new releases are never masked.
function immutable(file){return /^\/assets\/[\w.-]+-[\w-]{8,}\.(js|css|png|svg)$/.test(file)}
function quality(header,name){
 const entries=String(header||"").split(",").map(s=>s.trim().toLowerCase().split(";"))
 const row=entries.find(p=>p[0].trim()===name)||entries.find(p=>p[0].trim()==="*")
 if(!row)return 0
 const q=row.slice(1).find(p=>/^\s*q\s*=/.test(p))
 if(!q)return 1
 const n=Number(q.split("=")[1]);return Number.isFinite(n)&&n>=0&&n<=1?n:0
}
async function representation(file,encoding){
 const key=file+(encoding==="br"?".br":encoding==="gzip"?".gz":"")
 const keep=immutable(file)
 if(keep&&cache.has(key)){
  const entry=cache.get(key);cache.delete(key);cache.set(key,entry);return entry
 }
 if(keep&&pending.has(key))return pending.get(key)
 const task=readFile("dist"+key).then(data=>{
  const entry={data,etag:'"'+createHash("sha256").update(data).digest("base64url")+'"'}
  if(keep&&data.length<=CACHE_LIMIT){
   while(cache.size&&(cache.size>=ENTRY_LIMIT||cacheBytes+data.length>CACHE_LIMIT)){
    const oldest=cache.keys().next().value;cacheBytes-=cache.get(oldest).data.length;cache.delete(oldest)
   }
   cache.set(key,entry);cacheBytes+=data.length
  }
  return entry
 }).finally(()=>{if(keep)pending.delete(key)})
 if(keep)pending.set(key,task)
 return task
}
export async function serve(req,res){
  res.setHeader("X-Frame-Options","DENY")
  res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self' https: wss:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'")
  const path=req.url.split("?")[0]
  if(!["GET","HEAD"].includes(req.method)){res.writeHead(405,{Allow:"GET, HEAD","Cache-Control":"no-store"});res.end();return}
  res.setHeader("X-Color-Clash-Version",VERSION)
  if(path==="/online/"){res.writeHead(308,{Location:req.url.replace("/online/","/online")});res.end();return}
  if(path==="/health"){res.setHeader("Cache-Control","no-store");res.end("OK");return}
  const file=["/","/online"].includes(path)?"/index.html":path
  const type=extname(file)
  if(!/^\/(assets\/)?[a-zA-Z0-9_.-]+$/.test(file)||!mime[type]){res.writeHead(404);res.end();return}
  const compressible=[".html",".js",".css",".svg",".webmanifest"].includes(type)
  const encodings=compressible?["br","gzip"].map(e=>[e,quality(req.headers["accept-encoding"],e)]).filter(([,q])=>q>0).sort((a,b)=>b[1]-a[1]).map(([e])=>e):[]
  let entry,encoding
  for(const e of [...encodings,"identity"]){
    try{entry=await representation(file,e);encoding=e;break}catch{/* Fall back to an available representation. */}
  }
  if(!entry){res.writeHead(404);res.end("Run npm run build first");return}
  if(compressible)res.setHeader("Vary","Accept-Encoding")
  if(encoding!=="identity")res.setHeader("Content-Encoding",encoding)
  const headers={"Content-Type":mime[type],"ETag":entry.etag,
    "X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin",
    "Permissions-Policy":"camera=(), microphone=(self)",
    "Cache-Control":immutable(file)?"public,max-age=31536000,immutable":"no-cache"}
  const matches=String(req.headers["if-none-match"]||"").split(",").some(t=>t.trim()==="*"||t.trim().replace(/^W\//,"")===entry.etag)
  if(matches&&["GET","HEAD"].includes(req.method)){res.writeHead(304,headers);res.end();return}
  res.writeHead(200,{...headers,"Content-Length":entry.data.length})
  res.end(req.method==="HEAD"?undefined:entry.data)
}

import {readFile} from "node:fs"
import {extname} from "node:path"
const mime={".mp3":"audio/mpeg",".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json",".svg":"image/svg+xml"}
export function serve(req,res){
  res.setHeader("X-Frame-Options","DENY")
  res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self' https: wss:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'")
  const path=req.url.split("?")[0]
  res.setHeader("X-Color-Clash-Version","200.0.0")
  if(path==="/online/"){res.writeHead(308,{Location:req.url.replace("/online/","/online")});res.end();return}
  if(path==="/health"){res.end("OK");return}
  const file=["/","/online"].includes(path)?"/index.html":path
  const type=extname(file)
  if(!/^\/(assets\/)?[a-zA-Z0-9_.-]+$/.test(file)||!mime[type]){res.writeHead(404);res.end();return}
  const compressible=[".html",".js",".css",".svg",".webmanifest"].includes(type)
  const useGzip=compressible&&(req.headers["accept-encoding"]||"").split(",").some(t=>/^gzip(?:\s*;\s*q=(?!0(?:\.0+)?$)[.\d]+)?$/i.test(t.trim()))
  function send(gzip){
    readFile("dist"+file+(gzip?".gz":""),(err,data)=>{
      if(err&&gzip)return send(false)
      if(err){res.writeHead(404);res.end("Run npm run build first");return}
      if(compressible)res.setHeader("Vary","Accept-Encoding")
      if(gzip)res.setHeader("Content-Encoding","gzip")
      res.writeHead(200,{"Content-Type":mime[type],"Content-Length":data.length,
        "X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin",
        "Permissions-Policy":"camera=(), microphone=(self)",
        "Cache-Control":file.startsWith("/assets/")?"public,max-age=31536000,immutable":"no-cache"})
      res.end(req.method==="HEAD"?undefined:data)
    })
  }
  send(useGzip)
}

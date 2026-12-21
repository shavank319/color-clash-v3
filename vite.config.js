import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync,writeFileSync,readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

export default defineConfig({
  plugins: [react(),{
    name:"color-clash-offline",apply:"build",
    writeBundle(options){
      const dir=options.dir;
      const files=["index.html","manifest.webmanifest","clash-192.png","clash-512.png","clash-mask.png","apple-touch-icon.png",
        ...readdirSync(join(dir,"assets")).map(f=>"assets/"+f)].sort();
      const worker=readFileSync("offline-worker.js","utf8");
      const hash=createHash("sha256").update(worker);
      for(const file of files)hash.update(file).update(readFileSync(join(dir,file)));
      writeFileSync(join(dir,"sw.js"),worker.replace("__CACHE_NAME__",JSON.stringify("color-clash-shell-"+hash.digest("hex").slice(0,16)))
        .replace("__PRECACHE__",JSON.stringify(files.map(f=>"/"+f))));
    }
  }],
})

// Build inserts a unique cache name and all local production assets.
const CACHE=__CACHE_NAME__;
const FILES=__PRECACHE__;
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.filter(file=>!file.endsWith(".mp3")).map(file=>new Request(file,{cache:"reload"})))));
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name.startsWith("color-clash-shell-")&&name!==CACHE)await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",event=>{
  const r=event.request,url=new URL(r.url);
  if(r.method!=="GET"||url.origin!==self.location.origin)return;
  const page=r.mode==="navigate"&&["/","/online","/index.html"].includes(url.pathname);
  if(!page&&!FILES.includes(url.pathname))return;
  event.respondWith((async()=>{
    // Check for a release on navigation, retaining the last installed offline shell.
    if(page){
      try{
        const live=await fetch(r,{cache:"no-store"});
        if(live.ok)return live;
      }catch{ /* Offline */ }
    }
    const cache=await caches.open(CACHE);
    const cached=await cache.match(page?"/index.html":url.pathname);
    if(cached)return cached;
    const live=await fetch(r);
    if(live.ok&&url.pathname.endsWith(".mp3"))await cache.put(url.pathname,live.clone());
    return live;
  })());
});

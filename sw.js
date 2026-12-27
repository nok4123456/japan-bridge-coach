// GitHub Pages may serve other apps on the same origin. Keep only our own scope and cache prefix.
const root = new URL(self.registration.scope)
const prefix = 'bridge-coach:' + root.pathname + ':'
const build = 'bcfc39201dd8d207'
const cacheName = prefix + build
const files = ['index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-180.png']
const local = name => new URL(name,root).href
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  const results=await Promise.allSettled(files.map(async name=>{
   const response=await fetch(local(name)+'?app='+build,{cache:'reload'})
   if(!response.ok)throw Error('App asset unavailable')
   if(name==='index.html'&&!(await response.clone().text()).includes('content="'+build+'"'))throw Error('Version not ready')
   await cache.put(local(name),response)
  }))
  if(results.some(r=>r.status==='rejected')){
   await caches.delete(cacheName)
   throw Error('Incomplete app cache')
  }
  await self.skipWaiting()
 })())
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k)
  await self.clients.claim()
 })())
})
self.addEventListener('message',event=>{
 if(event.data?.type!=='check-offline'||event.data.version!==build)return
 event.waitUntil((async()=>{
  let ok=false
  try{
   const matches=await Promise.all(files.map(name=>caches.match(local(name),{cacheName})))
   ok=matches.every(res=>res?.ok)
  }catch{}
  event.source?.postMessage({type:'offline-status',version:build,ok})
 })())
})
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 if(request.method!=='GET'||url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return
 const name=url.pathname.slice(root.pathname.length)||'index.html'
 if(!files.includes(name))return
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName)
  const cached=await cache.match(local(name))
  if(name==='index.html'){
   // Online visits see a newer release without interrupting an active game.
   try{
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),4500)
    try{
     const response=await fetch(request,{signal:controller.signal})
     if(response.ok)return response
    }finally{clearTimeout(timer)}
   }catch{}
  }
  return cached||fetch(request)
 })())
})

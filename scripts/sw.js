const files = __PRECACHE__
const base = self.registration.scope
const family = 'caligura-' + base + '-'
const version = family + '__REVISION__'
const urls = new Map(files.map(file=>[new URL(file,base).href,file]))
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await cache.addAll(files.map(file=>new Request(new URL(file,base),{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(family)&&key!==version)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const {request}=event
  if(request.method!=='GET')return
  const url=request.url===base?base+'index.html':request.url
  if(!urls.has(url))return
  event.respondWith((async()=>{
    const cached=await (await caches.open(version)).match(url)
    return cached||fetch(request)
  })())
})

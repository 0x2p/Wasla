// Shared files stay in the service worker until claimed by the receiving tab.
const inbox=new Map()
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url)
  if(url.origin!==self.location.origin||url.pathname!=='/share-in'||e.request.method!=='POST')return
  e.respondWith((async()=>{
    const id=crypto.randomUUID()
    try{
      const files=(await e.request.formData()).getAll('files').filter(f=>f instanceof File)
      inbox.set(id,files)
      setTimeout(()=>inbox.delete(id),60000)
    }catch{}
    return Response.redirect(self.location.origin+'/?shared='+id,303)
  })())
})
self.addEventListener('message',e=>{
  const id=e.data?.id
  if(e.ports[0]&&id){
    e.ports[0].postMessage(inbox.get(id)||[])
    inbox.delete(id)
  }
})
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.openWindow('/'))})

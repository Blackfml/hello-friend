const CACHE="logi-barcode-shell-v3";
const SHELL=["/","/manifest.webmanifest","/icons/logi-barcode.svg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 // Nunca armazenar respostas de login, banco, API ou outros domínios no cache compartilhado do navegador.
 if(url.origin!==self.location.origin||url.pathname.startsWith("/auth/")||url.pathname.startsWith("/rest/")||url.pathname.startsWith("/storage/")||url.pathname.startsWith("/functions/")||url.pathname.includes("supabase"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put("/",copy));}return response;}).catch(async()=>await caches.match("/")||new Response("O LOGI BARCODE está offline. Abra o aplicativo instalado após a primeira conexão.",{status:503,headers:{"Content-Type":"text/plain;charset=utf-8"}})));
  return;
 }
 if(url.pathname.startsWith("/assets/")||url.pathname.endsWith(".svg")||url.pathname.endsWith(".webmanifest")){
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;})));
 }
});

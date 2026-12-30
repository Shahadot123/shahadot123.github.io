// Keeps the diary page and its libraries on the phone for offline opening.
const CACHE='diary-v1',LIBS=["https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js", "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js", "https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,600&family=Caveat:wght@400;600&family=Dancing+Script:wght@400;600&family=Patrick+Hand&family=Special+Elite&family=Sacramento&family=Allura&family=Parisienne&family=Caveat+Brush&family=Architects+Daughter&family=Permanent+Marker&family=Rock+Salt&family=Reenie+Beanie&family=Quicksand&family=Comfortaa&family=Fredoka&family=Merriweather&family=Cormorant+Garamond&family=Nothing+You+Could+Do&family=Indie+Flower&family=Shadows+Into+Light&family=Kalam&family=Gochi+Hand&family=Satisfy&family=Pacifico&family=Great+Vibes&family=Homemade+Apple&family=Amatic+SC&family=Comic+Neue&family=Nunito&family=Lora&family=Playfair+Display&family=Courier+Prime&display=swap"];
const HOSTS=['www.gstatic.com','fonts.gstatic.com','fonts.googleapis.com','cdn.jsdelivr.net'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await c.add(new Request('./',{cache:'reload'}));
 await Promise.all(['manifest.json','icon-192.png','icon-512.png'].map(u=>c.add(u).catch(()=>{})));
 await Promise.all(LIBS.map(u=>fetch(u,{mode:'no-cors'}).then(r=>c.put(u,r)).catch(()=>{})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('diary-')&&k!==CACHE)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const q=e.request,u=new URL(q.url);if(q.method!=='GET')return;
 const own=u.origin===location.origin,lib=HOSTS.includes(u.hostname);
 if(!own&&!lib||own&&u.pathname.startsWith('/__/'))return;
 const save=r=>{if(r.ok||r.type==='opaque'){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(q.mode==='navigate'?'./':q,copy)))}return r};
 if(lib){e.respondWith(caches.match(q).then(hit=>hit||fetch(q).then(save)));return}
 // own files: newest from the internet, saved copy when offline or very slow
 const saved=()=>caches.match(q.mode==='navigate'?'./':q);
 e.respondWith((async()=>{
  const net=fetch(q).then(save);net.catch(()=>{});
  const first=await Promise.race([net.catch(()=>null),new Promise(ok=>setTimeout(ok,4000,null))]);
  return first||await saved()||net;
 })());
});

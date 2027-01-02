/* Descifra la web en el dispositivo (idea y método de la Academia RRP, simplificados).
   Todo lo que se pide bajo <base>s/… se busca en el manifiesto cifrado: ruta → objeto. El nombre del objeto sale de su contenido, así que
   nunca cambia y la caché va primero; solo el manifiesto se pide siempre a la red. m.u es la dirección de los medios: vacía, en este mismo sitio. */
"use strict";
const BASE=new URL("./",self.location).pathname,CACHE="compendio-v1",MANIF="__m__.json";
const TIPOS={html:"text/html; charset=utf-8",css:"text/css; charset=utf-8",js:"text/javascript; charset=utf-8",webp:"image/webp",jpg:"image/jpeg",png:"image/png",mp4:"video/mp4",mp3:"audio/mpeg",m4a:"audio/mp4",woff2:"font/woff2"};
const tx=new TextEncoder();let k=null,man=null,pide=null,hora=0;
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",ev=>ev.waitUntil(self.clients.claim()));
self.addEventListener("message",ev=>{const t=ev.data?.tipo;if(t=="clave"||t=="salir"){k=man=null;hora=0;hechos.clear()}if(t=="salir")ev.waitUntil(Promise.all([bd("delete"),caches.delete(CACHE)]).then(()=>ev.ports[0]?.postMessage(1)))});
const bd=op=>new Promise((ok,no)=>{const r=indexedDB.open("compendio",1);r.onupgradeneeded=()=>r.result.createObjectStore("claves");r.onerror=()=>no(r.error);
  r.onsuccess=()=>{const t=r.result.transaction("claves",op=="get"?"readonly":"readwrite"),q=t.objectStore("claves")[op]("k");t.oncomplete=()=>{r.result.close();ok(q.result||null)};t.onerror=()=>no(t.error)}});
const llave=async()=>{if(k)return k;const b=await bd("get");return b?k=await crypto.subtle.importKey("raw",new Uint8Array(b).slice(0,32),"AES-GCM",false,["decrypt"]):null};
const abre=async(c,ruta,r)=>{const b=new Uint8Array(await r.arrayBuffer());return crypto.subtle.decrypt({name:"AES-GCM",iv:b.slice(0,12),additionalData:tx.encode(ruta)},c,b.slice(12))};
const infla=b=>new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
// Safari pide cada vídeo y canción en muchos trozos: los últimos ya descifrados se guardan en memoria para que saltar de segundo sea inmediato
const hechos=new Map();
async function abierto(c,ruta,id,r){if(!/\.(mp3|m4a|mp4)$/.test(ruta))return abre(c,ruta,r);const q=ruta+id,b=await(hechos.get(q)||abre(c,ruta,r));hechos.delete(q);hechos.set(q,b);
  let n=0;for(const[k,x]of[...hechos].reverse()){n+=x.byteLength;if(n>3e7&&k!=q)hechos.delete(k)}return b}
class SinClave extends Error{}
function manifiesto(c,ya){
  if(man&&!ya&&Date.now()-hora<60000)return Promise.resolve(man);
  return pide??=(async()=>{const u=BASE+"d/m",q=await caches.open(CACHE);let r=null;
    const red=fetch(u,{cache:"no-cache"}).catch(()=>null),vieja=await q.match(u);
    r=await(vieja?Promise.race([red,new Promise(ok=>setTimeout(ok,4000))]):red);
    if(r?.ok)q.put(u,r.clone()).catch(()=>{});else r=vieja;
    if(!r)throw Error("sin conexión");
    let b;try{b=await abre(c,MANIF,r)}catch{throw new SinClave}
    man=JSON.parse(new TextDecoder().decode(await infla(b)));hora=Date.now();return man})().finally(()=>pide=null)}
async function objeto(m,id,medio){const u=(medio&&m.u?m.u+"/":BASE+"d/")+id,q=await caches.open(CACHE),g=await q.match(u)||medio&&m.u&&await q.match(BASE+"d/"+id);if(g)return g;      // lo bajado cuando estaba en GitHub sigue valiendo
  for(let i=0;i<3;i++){try{if(i)await new Promise(ok=>setTimeout(ok,500*i));const r=await fetch(u,{credentials:"omit"});if(r.ok){q.put(u,r.clone()).catch(()=>{});return r}if(r.status==404)return null}catch(e){if(!navigator.onLine)break}}
  throw Error("sin conexión")}
const nota=(t,p,s)=>new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title><body style="background:#0f0f11;color:#efece6;font:1rem/1.5 system-ui;padding:40px 20px;max-width:480px;margin:auto"><h1>${t}</h1><p>${p}</p><p><a style="color:#e8703a" href="${BASE}s/index.html">Reintentar</a></p>`,{status:s,headers:{"Content-Type":TIPOS.html}});
self.addEventListener("fetch",ev=>{const u=new URL(ev.request.url);if(u.origin==self.location.origin&&u.pathname.startsWith(BASE+"s/")&&ev.request.method=="GET")ev.respondWith(sirve(ev.request,u))});
async function sirve(req,u){
  const nav=req.mode=="navigate",ruta=decodeURIComponent(u.pathname.slice((BASE+"s/").length))||"index.html",ext=ruta.split(".").pop().toLowerCase(),medio=/^[mt]\//.test(ruta);
  const fuera=()=>nav?Response.redirect(BASE,302):new Response("",{status:401});
  try{
    const c=await llave();if(!c)return fuera();
    let m=await manifiesto(c,nav),id=m.o[ruta],r=id&&await objeto(m,id,medio);
    if(!r){m=await manifiesto(c,true);id=m.o[ruta];r=id&&await objeto(m,id,medio)}          // publicado de nuevo con la página abierta
    if(!r)return nav?nota("No encontrada","Esta página no existe.",404):new Response("",{status:404});
    let b=await abierto(c,ruta,id,r);if(!medio)b=await infla(b);
    const h={"Content-Type":TIPOS[ext]||"application/octet-stream","Cache-Control":"no-store","Accept-Ranges":"bytes"},g=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range")||"");
    if(g&&(g[1]||g[2])){const n=b.byteLength,a=g[1]?+g[1]:Math.max(0,n-g[2]),z=g[1]&&g[2]?Math.min(+g[2],n-1):n-1;            // Safari solo reproduce audio y vídeo por partes
      if(a>z)return new Response("",{status:416,headers:{"Content-Range":`bytes */${n}`}});
      return new Response(b.slice(a,z+1),{status:206,headers:{...h,"Content-Range":`bytes ${a}-${z}/${n}`,"Content-Length":String(z-a+1)}})}
    return new Response(b,{headers:h});
  }catch(e){
    if(e instanceof SinClave){k=man=null;await bd("delete");return fuera()}
    return nav?nota("Sin conexión","No se ha podido cargar. Prueba otra vez cuando vuelva la conexión.",503):new Response("",{status:503})}}

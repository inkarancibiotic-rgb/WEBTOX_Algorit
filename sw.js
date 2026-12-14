// Service worker de ToxSIT: guarda la web para usarla sin conexión.
// Al cambiar index.html, terminos_extra.js o la calculadora, sube VERSION para que los usuarios reciban la nueva.
// Los PDF y fichas se guardan en una caché aparte (DOCS) que NO se borra al subir VERSION.
// Si sustituyes un PDF por otro con el mismo nombre, cambia también DOCS (p. ej. 'toxsit-docs-2').
// v2: las fichas 01_PROD_LIMP se han rehecho con el mismo nombre; al activarse esta versión se borran solo esas copias antiguas de DOCS (el manual guardado no se toca).
const VERSION = 'toxsit-v2';
const DOCS = 'toxsit-docs-1';
const BASICOS = ['./index.html', './terminos_extra.js', './fichas_prod_limp.js', './manifest.json',
  './04_ARCHIVOSWEB/V08_01_Web_Cal_Pediatria.html',
  './iconos/icon-192.png', './iconos/icon-512.png', './iconos/icon-maskable-512.png', './iconos/apple-touch-icon.png'];
const INICIO = new URL('./index.html', self.registration.scope).href;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASICOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('toxsit-') && k !== VERSION && k !== DOCS).map(k => caches.delete(k))))
    .then(() => caches.open(DOCS)).then(c => c.keys().then(rs => Promise.all(rs.filter(r => r.url.includes('/01_PROD_LIMP/')).map(r => c.delete(r)))))
    .then(() => self.clients.claim()));
});
const guarda = (cache, req, res) => { if (res.status === 200) cache.put(req, res.clone()).catch(() => {}); };
const conLimite = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;   // externos y parciales: sin tocar
  const esDoc = /\.(pdf|html?)$/i.test(url.pathname) && !/(index\.html|Cal_Pediatria\.html)$/i.test(url.pathname);
  if (esDoc) {
    // PDF y fichas: primero la copia guardada; si no hay, se descarga y se guarda
    e.respondWith(caches.open(DOCS).then(c => c.match(req).then(r => r || fetch(req).then(async res => { if (res.status === 200) { try { await c.put(req, res.clone()); } catch (_) {} } return res; })
      .catch(() => new Response(
        '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;padding:24px"><h2>Sin conexión</h2><p>Este documento no está guardado en el dispositivo. Ábrelo una vez con conexión, o usa «Guardar el manual sin conexión» en el menú. Si con conexión tampoco se abre, el archivo no está publicado.</p><p><a href="' + INICIO + '">← Volver al buscador</a></p>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })))));
  } else {
    // Web: primero la red (máx. 4 s) para recibir cambios; si falla, la copia guardada
    const RAIZ = new URL('./', self.registration.scope).pathname;
    const clave = req.mode === 'navigate' && (url.pathname === RAIZ || url.href.split('?')[0] === INICIO) ? INICIO : req;   // ?q=… se guarda como index.html
    const red = fetch(req, { cache: 'no-cache' });
    e.waitUntil(caches.open(VERSION).then(c => red.then(res => guarda(c, clave, res))).catch(() => {}));   // se guarda aunque llegue tarde
    e.respondWith(conLimite(red.then(res => res.clone()), 4000)
      .catch(() => caches.open(VERSION).then(c => c.match(clave, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? c.match(INICIO) : Response.error())))));
  }
});

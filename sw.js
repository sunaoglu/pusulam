/* Pusulam · arka plan yardımcısı (service worker)
   - Sayfa (index.html): önce internetten taze sürüm denenir; 3,5 sn içinde gelmezse ya da internet yoksa
     telefondaki kopya açılır. Böylece yeni sürüm hemen gelir, çevrimdışıyken de uygulama açılır.
   - Simgeler ve tanım dosyası: telefondaki kopyadan verilir.
   - Firebase, döviz kaynakları gibi başka sitelere giden isteklere hiç dokunulmaz. */
const CACHE = 'pusulam-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './logo-cam-180.png', './logo-cam-192.png', './logo-cam-512.png', './logo-origami-180.png', './logo-ag-180.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function pageNetworkFirst(req) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (res) => { if (!done && res) { done = true; resolve(res); } };
    const timer = setTimeout(() => { caches.match('./index.html').then(finish); }, 3500);
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        clearTimeout(timer);
        if (res && res.ok && /^text\/html/.test(res.headers.get('content-type') || '')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
        }
        finish(res);
      })
      .catch(() => {
        clearTimeout(timer);
        caches.match('./index.html').then((m) => { if (!done) { done = true; resolve(m || Response.error()); } });
      });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // yalnızca uygulamanın kendi sayfası: aynı klasördeki başka bir dosya açılırsa çevrimdışı kopyanın yerine geçmez
    const kok = new URL('./', self.location.href).pathname;
    if (url.pathname === kok || url.pathname === kok + 'index.html') e.respondWith(pageNetworkFirst(req));
    return;
  }
  e.respondWith(
    caches.match(req).then((m) => m || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

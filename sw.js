/* KDF LVT Inspection — 서비스 워커
   화면 파일은 '네트워크 우선' (업데이트 즉시 반영), 인터넷이 끊기면 저장해 둔 사본으로 실행 */
const CACHE = 'kdf-lvt-v20261223q';
const CORE = ['./', './index.html', './css/app.css', './js/core.js', './js/keynav.js', './js/spc.js', './js/charts.js', './js/inspection.js', './js/analysis.js', './js/master.js', './js/proc.js', './js/formula.js', './js/history.js', './js/cloud-config.js', './js/cloud.js', './js/main.js', './vendor/supabase.js', './vendor/qrcode.js', './assets/kdf-mark.svg', './assets/icons/icon-192.png', './manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok && !url.pathname.endsWith('.enc.json')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});

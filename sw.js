/* 포장이사 견적서 — 인터넷 없이 쓰기 위한 서비스 워커
   - 앱 파일(화면, 아이콘, 이미지 변환 프로그램)을 아이패드에 저장해 둡니다.
   - 인터넷이 되면 앱 화면은 항상 최신 버전을 받아 저장하고, 안 되면 저장된 것을 씁니다.
   - 주소 검색·거리 계산(카카오, OpenStreetMap 등)은 저장하지 않습니다. */
const VERSION = 'mv-2026-11-29-2';
const APP = 'app-' + VERSION;
const FONTS = 'fonts-v1';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './vendor/html2canvas.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('app-') && k !== APP).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 응답이 늦으면 저장본을 먼저 보여주기 위한 시간 제한 */
function timeout(ms, promise) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* 앱 화면: 인터넷 우선(최신 버전), 안 되거나 4초 넘게 걸리면 저장본 */
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(APP);
      try {
        const res = await timeout(4000, fetch(req));
        if (res && res.ok) cache.put('./index.html', res.clone());
        return res;
      } catch (e) {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  /* 같은 사이트의 파일(아이콘, 이미지 변환 프로그램 등): 저장본을 바로 쓰고 뒤에서 새로 받아 둠 */
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(APP);
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req).then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
    return;
  }

  /* 구글 글꼴: 한 번 받으면 저장해 두고 계속 사용 */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(FONTS);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      } catch (e) {
        return Response.error();
      }
    })());
  }
  /* 그 외(카카오 주소 검색·지도, 거리 계산)는 저장하지 않고 그대로 인터넷으로 */
});

// DoriTop service worker: sahifa fayllarini saqlab qo'yadi, internet yo'q bo'lsa ham sayt ochiladi.
// Avval tarmoqdan olinadi (har doim yangi versiya), faqat tarmoq bo'lmasa saqlangan nusxa beriladi.
const CACHE = 'doritop-v13';
const SHELL = ['/', '/css/style.css', '/js/icons.js', '/js/common.js', '/js/i18n.js', '/js/vision.js', '/js/shop.js', '/js/app.js', '/js/i18n-dict.js', '/js/i18n-meds.js?v=2', '/icons/favicon.svg', '/icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return;
  e.respondWith(
    fetch(e.request)
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('/')))
  );
});

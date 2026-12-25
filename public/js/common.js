// Umumiy funksiyalar: API, xabarlar, modal oyna, xarita
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n == null ? '—' : Number(n).toLocaleString('ru-RU').replace(/,/g, ' ') + " so'm";

const Auth = {
  get token() { return localStorage.getItem('token'); },
  get user() { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } },
  set(token, user) { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)); },
  clear() { localStorage.removeItem('token'); localStorage.removeItem('user'); },
};

async function api(url, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (Auth.token) headers.Authorization = 'Bearer ' + Auth.token;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && Auth.token && !url.includes('/auth/login')) Auth.clear();
  if (!res.ok) throw new Error(data.error || 'Xatolik yuz berdi');
  return data;
}

function toast(msg, type = '') {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.append(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg; box.append(t);
  setTimeout(() => t.remove(), 3800);
}

function modal(title, html, { wide = false } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><div class="modal-head"><h2>${title}</h2><button class="icon-btn" data-close><i data-i=x></i></button></div><div class="modal-body">${html}</div></div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => e.key === 'Escape' && close();
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(bg);
  return { el: bg, body: $('.modal-body', bg), close };
}
function confirmBox(text) {
  return new Promise(resolve => {
    const m = modal('Tasdiqlang', `<p>${esc(text)}</p><div class="row" style="margin-top:16px"><button class="btn ghost" data-no>Yo'q</button><button class="btn danger" data-yes>Ha</button></div>`);
    $('[data-no]', m.el).onclick = () => { m.close(); resolve(false); };
    $('[data-yes]', m.el).onclick = () => { m.close(); resolve(true); };
  });
}
const plain = html => String(html).replace(/<[^>]*>/g, '').trim(); // matnli joylar uchun (option, title)
const formData = form => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

function fileToDataUrl(file, maxSize = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSize / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- xarita (Leaflet + OpenStreetMap, kalit shart emas) ----------
const TASHKENT = [41.3111, 69.2797];
function makeMap(el, center = TASHKENT, zoom = 12, opts = {}) {
  const map = L.map(el, { scrollWheelZoom: true, ...opts }).setView(center, zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  return map;
}
function pinIcon(kind = '', emoji = '<i data-i=pill></i>') {
  return L.divIcon({ className: '', html: `<div class="pin ${kind}"><span>${emoji}</span></div>`, iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });
}
const routeLinks = (lat, lng) => ({
  google: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
  yandex: `https://yandex.uz/maps/?rtext=~${lat},${lng}&rtt=auto`,
});
const hours = p => p.is24 ? '24/7' : p.open_time ? `${p.open_time}–${p.close_time}` : "ish vaqti noma'lum";
const openBadge = p => p.open_now == null ? '' : p.open_now ? '<span class="badge"><i data-i=circle-dot></i> Ochiq</span>' : '<span class="badge gray"><i data-i=circle-dot></i> Yopiq</span>';
const kmText = d => d == null ? '' : d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`;

// ---------- joylashuv ----------
const Geo = {
  get() { try { return JSON.parse(sessionStorage.getItem('geo')); } catch { return null; } },
  qs() { const g = this.get(); return g ? `lat=${g.lat}&lng=${g.lng}` : ''; },
  request() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('Brauzer joylashuvni qo\'llab-quvvatlamaydi'));
      navigator.geolocation.getCurrentPosition(
        p => { const g = { lat: p.coords.latitude, lng: p.coords.longitude }; sessionStorage.setItem('geo', JSON.stringify(g)); resolve(g); },
        () => reject(new Error('Joylashuvga ruxsat berilmadi')),
        { enableHighAccuracy: true, timeout: 10000 });
    });
  },
};

// ---------- reyting yulduzlari ----------
const stars = (r, n) => r ? `<span class="rating" title="${n} ta baho"><i data-i=star></i> ${r}${n != null ? ` <small>(${n})</small>` : ''}</span>` : '';

// ---------- brauzerda saqlanadigan ro'yxatlar ----------
function storedList(key, max) {
  const get = () => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
  const set = list => localStorage.setItem(key, JSON.stringify(list.slice(0, max).map(m => ({ id: m.id, name: m.name, category: m.category }))));
  return {
    get, set,
    add(m) { set([m, ...get().filter(x => x.id !== m.id)]); },
    remove(id) { set(get().filter(x => x.id !== id)); },
  };
}
const Recent = storedList('recent', 8);  // yaqinda ko'rilgan dorilar
const Mix = storedList('mix', 10);       // moslik tekshiruvi uchun tanlanganlar

// ---------- tun/kun rejimi ----------
function applyTheme() { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light'; }
function toggleTheme() { localStorage.setItem('theme', (localStorage.getItem('theme') || 'light') === 'light' ? 'dark' : 'light'); applyTheme(); }
applyTheme();

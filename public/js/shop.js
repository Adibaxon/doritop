// DoriTop — savat va buyurtma, rasm ustidagi yurakcha (sevimli), dorilar uchun chizilgan qadoq rasmlari,
// hamkor bo'lmagan dorixonalar uchun taxminiy narx va telefonni xaritadan topish havolalari.

// ---------- dori qadog'i rasmi (SVG, har bir dori uchun avtomatik) ----------
let artSeq = 0;
function medKind(m) {
  const f = `${m.form || ''} ${m.category || ''}`.toLowerCase();
  if (/tibbiy buyum|tibbiy asbob/.test(f)) return /termometr|tonometr|glyukometr|test/.test((m.name || '').toLowerCase()) ? 'device' : 'pack';
  if (/ko'z tomchi|quloq tomchi/.test(f)) return 'drop';
  if (/sprey|ingalyator/.test(f)) return 'spray';
  if (/krem|gel|malham|pasta/.test(f) && !/tabletka|kapsula/.test(f)) return 'tube';
  if (/sirop|suspenz|eritma|emulsiya|tomchi|nebulayzer/.test(f)) return 'bottle';
  if (/kukun|paket/.test(f) && !/tabletka/.test(f)) return 'sachet';
  if (/ukol|shprits/.test(f) && !/tabletka|kapsula/.test(f)) return 'amp';
  return 'box';
}
function hueOf(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
function medArt(m) {
  const id = 'ma' + (++artSeq), kind = medKind(m);
  const h = hueOf(m.category || m.name), h2 = (h + 40) % 360;
  const c1 = `hsl(${h} 62% 52%)`, c2 = `hsl(${h2} 60% 42%)`, soft = `hsl(${h} 70% 95%)`;
  const name = esc(String(m.name || '').replace(/\s*\(.*?\)/, '').slice(0, 16));
  const len = Math.max(4, String(m.name || '').replace(/\s*\(.*?\)/, '').slice(0, 16).length);
  const fit = (w, max) => Math.min(max, +(w / (len * 0.72)).toFixed(1)); // w — yorliq kengligi
  const fs = fit(108, 16);
  const defs = `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e9eef2"/></linearGradient>
    <filter id="${id}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#0b3b2e" flood-opacity=".22"/></filter></defs>`;
  const label = (x, y) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${fs}" fill="#fff">${name}</text>`;
  let body;
  if (kind === 'box') body = `<g filter="url(#${id}s)"><path d="M48 46 L62 34 L166 34 L152 46 Z" fill="${c2}" opacity=".85"/><path d="M152 46 L166 34 L166 118 L152 130 Z" fill="${c2}"/>
      <rect x="34" y="46" width="118" height="84" rx="6" fill="url(#${id}w)"/><rect x="34" y="72" width="118" height="34" fill="url(#${id}g)"/>
      <circle cx="52" cy="58" r="6" fill="${c1}"/><rect x="62" y="55" width="54" height="6" rx="3" fill="#cfd8dc"/>
      ${label(93, 95)}<rect x="44" y="114" width="40" height="5" rx="2.5" fill="#cfd8dc"/><rect x="126" y="112" width="18" height="9" rx="2" fill="${c1}" opacity=".7"/></g>`;
  else if (kind === 'bottle') body = `<g filter="url(#${id}s)"><rect x="84" y="20" width="32" height="20" rx="4" fill="${c2}"/><rect x="80" y="36" width="40" height="10" rx="3" fill="#dfe6ea"/>
      <path d="M72 50 Q72 44 80 44 L120 44 Q128 44 128 50 L134 70 L134 136 Q134 144 126 144 L74 144 Q66 144 66 136 L66 70 Z" fill="url(#${id}g)"/>
      <rect x="70" y="78" width="60" height="44" rx="4" fill="url(#${id}w)"/><text x="100" y="105" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${fit(54, 12)}" fill="${c2}">${name}</text>
      <path d="M74 60 L78 132" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/></g>`;
  else if (kind === 'drop') body = `<g filter="url(#${id}s)"><path d="M96 16 L104 16 L108 44 L92 44 Z" fill="${c2}"/><rect x="86" y="42" width="28" height="14" rx="3" fill="${c1}"/>
      <rect x="76" y="54" width="48" height="90" rx="12" fill="url(#${id}w)" stroke="${c1}" stroke-width="2"/><rect x="76" y="84" width="48" height="34" fill="url(#${id}g)"/>
      <text x="100" y="106" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${fit(44, 10)}" fill="#fff">${name}</text></g>
      <path d="M150 60 q8 12 0 18 q-8 -6 0 -18z" fill="${c1}" opacity=".6"/>`;
  else if (kind === 'tube') body = `<g filter="url(#${id}s)" transform="rotate(-18 100 80)"><rect x="40" y="62" width="104" height="38" rx="8" fill="url(#${id}g)"/>
      <path d="M40 62 L30 66 L30 96 L40 100 Z" fill="${c2}"/><rect x="144" y="70" width="12" height="22" rx="2" fill="#dfe6ea"/><rect x="156" y="66" width="18" height="30" rx="4" fill="${c2}"/>
      <rect x="52" y="70" width="80" height="22" rx="4" fill="url(#${id}w)"/><text x="92" y="86" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${fit(74, 12)}" fill="${c2}">${name}</text></g>`;
  else if (kind === 'spray') body = `<g filter="url(#${id}s)"><rect x="88" y="18" width="24" height="18" rx="4" fill="${c2}"/><path d="M112 24 L132 20 L132 30 L112 30 Z" fill="${c2}"/>
      <rect x="84" y="34" width="32" height="12" rx="3" fill="#dfe6ea"/><rect x="72" y="46" width="56" height="98" rx="14" fill="url(#${id}g)"/>
      <rect x="76" y="80" width="48" height="36" rx="4" fill="url(#${id}w)"/><text x="100" y="102" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${fit(44, 10)}" fill="${c2}">${name}</text></g>
      <g fill="${c1}" opacity=".5"><circle cx="146" cy="20" r="3"/><circle cx="156" cy="26" r="2.5"/><circle cx="152" cy="14" r="2"/></g>`;
  else if (kind === 'sachet') body = `<g filter="url(#${id}s)"><path d="M50 30 L150 30 L150 134 L50 134 Z" fill="url(#${id}g)"/>
      <path d="M50 30 L150 30 L150 40 L50 40 Z" fill="#fff" opacity=".35"/><path d="M50 124 L150 124 L150 134 L50 134 Z" fill="#fff" opacity=".35"/>
      <circle cx="100" cy="68" r="16" fill="#fff" opacity=".9"/><path d="M92 68 h16 M100 60 v16" stroke="${c1}" stroke-width="4" stroke-linecap="round"/>${label(100, 108)}</g>`;
  else if (kind === 'amp') body = `<g filter="url(#${id}s)">${[0, 1, 2].map(i => `<g transform="translate(${62 + i * 26} ${i % 2 ? 8 : 0})"><path d="M8 20 L16 20 L16 34 Q24 40 24 52 L24 116 Q24 124 12 124 Q0 124 0 116 L0 52 Q0 40 8 34 Z" fill="url(#${id}w)" stroke="${c1}" stroke-width="2"/><rect x="0" y="70" width="24" height="26" fill="url(#${id}g)"/></g>`).join('')}</g>
      <text x="100" y="148" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="12" fill="${c2}">${name}</text>`;
  else if (kind === 'device') body = `<g filter="url(#${id}s)"><rect x="56" y="24" width="88" height="116" rx="18" fill="url(#${id}w)" stroke="${c1}" stroke-width="3"/>
      <rect x="68" y="40" width="64" height="40" rx="6" fill="#1f2d33"/><text x="100" y="68" text-anchor="middle" font-family="monospace" font-weight="700" font-size="20" fill="#5ff0c4">36.6</text>
      <circle cx="84" cy="104" r="9" fill="${c1}"/><circle cx="116" cy="104" r="9" fill="${c2}"/><text x="100" y="132" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="700" font-size="9" fill="${c2}">${name}</text></g>`;
  else body = `<g filter="url(#${id}s)"><rect x="40" y="36" width="120" height="96" rx="10" fill="url(#${id}g)"/><rect x="40" y="36" width="120" height="22" rx="10" fill="#fff" opacity=".3"/>
      <path d="M92 74 h16 M100 66 v16" stroke="#fff" stroke-width="5" stroke-linecap="round"/>${label(100, 116)}</g>`;
  return `<svg class="med-art" viewBox="0 0 200 160" role="img" aria-label="${name}" style="background:${soft}"><rect width="200" height="160" fill="${soft}"/>${defs}${body}</svg>`;
}
const medPic = m => m.image ? `<img src="${esc(m.image)}" alt="${esc(m.name)}" loading="lazy">` : medArt(m);

// ---------- sevimlilar: rasm ustidagi kichik yurakcha ----------
const Favs = {
  ids: new Set(), loaded: false,
  async load(force) {
    if (!Auth.user) { this.ids.clear(); this.loaded = false; return; }
    if (this.loaded && !force) return;
    try { this.ids = new Set((await api('/api/me/favorites')).map(m => m.id)); this.loaded = true; this.paint(); } catch { /* tarmoq xatosi */ }
  },
  has(id) { return this.ids.has(+id); },
  paint() { $$('[data-fav]').forEach(b => { const on = this.has(b.dataset.fav); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); },
  async toggle(id) {
    if (!Auth.user) return goLogin();
    const on = this.has(id);
    try {
      await api(`/api/me/favorites/${id}`, { method: on ? 'DELETE' : 'POST' });
      on ? this.ids.delete(+id) : this.ids.add(+id);
      this.paint();
    } catch (e) { toast(e.message, 'err'); }
  },
};
const heartBtn = id => `<button type="button" class="fav-heart ${Favs.has(id) ? 'on' : ''}" data-fav="${id}" aria-label="♥" aria-pressed="${Favs.has(id)}"><i data-i=heart></i></button>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fav]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation(); // kartochka havolasiga o'tib ketmasin
  b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 300);
  Favs.toggle(b.dataset.fav);
}, true);

// ---------- savat ----------
const Cart = {
  get() { try { return JSON.parse(localStorage.getItem('cart')) || []; } catch { return []; } },
  save(list) { localStorage.setItem('cart', JSON.stringify(list)); this.badge(); },
  count() { return this.get().reduce((a, i) => a + i.qty, 0); },
  add(m, o, qty = 1) {
    const list = this.get();
    const it = list.find(i => i.pid === o.id && i.mid === m.id);
    if (it) it.qty = Math.min(it.qty + qty, Math.min(10, o.quantity));
    else list.push({ pid: o.id, pharmacy: o.name, address: o.address, delivery: !!o.delivery, mid: m.id, name: m.name, form: m.form, category: m.category, price: o.price, qty: Math.min(qty, o.quantity), max: Math.min(10, o.quantity) });
    this.save(list);
  },
  setQty(pid, mid, qty) {
    const list = this.get(), it = list.find(i => i.pid === pid && i.mid === mid);
    if (!it) return;
    if (qty <= 0) list.splice(list.indexOf(it), 1); else it.qty = Math.min(qty, it.max);
    this.save(list);
  },
  removePharmacy(pid) { this.save(this.get().filter(i => i.pid !== pid)); },
  badge() { const n = this.count(), el = $('#cartCount'); if (el) { el.textContent = n || ''; el.hidden = !n; } },
};

async function cartPage() {
  const list = Cart.get();
  if (!list.length) {
    app.innerHTML = `<div class="container"><div class="card empty" style="margin-top:24px"><div class="big"><i data-i=shopping-bag></i></div>
      <h2>Savat bo'sh</h2><p>Dori sahifasida dorixonani tanlab «Savatga» tugmasini bosing.</p><a class="btn" href="#/katalog">Katalogga o'tish</a></div></div>`;
    return;
  }
  const groups = [...new Set(list.map(i => i.pid))].map(pid => ({ pid, items: list.filter(i => i.pid === pid) }));
  const me = Auth.user;
  app.innerHTML = `<div class="container">
    <div class="page-title"><h1><i data-i=shopping-bag></i> Savat</h1><span class="muted">Har bir dorixona uchun alohida buyurtma beriladi</span></div>
    ${groups.map(g => {
      const f = g.items[0], total = g.items.reduce((a, i) => a + i.price * i.qty, 0);
      return `<div class="card cart-group" data-pid="${g.pid}">
        <div class="cart-head"><h3 style="margin:0"><i data-i=hospital></i> ${esc(f.pharmacy)}</h3><span class="small muted"><i data-i=map-pin></i> ${esc(f.address || '')}</span></div>
        ${g.items.map(i => `<div class="cart-item">
          <div class="cart-pic">${medArt({ name: i.name, form: i.form, category: i.category })}</div>
          <div class="cart-name"><a href="#/dori/${i.mid}"><b>${esc(i.name)}</b></a><div class="small muted">${money(i.price)}</div></div>
          <div class="qty"><button data-q="-1" data-mid="${i.mid}" aria-label="-">−</button><b>${i.qty}</b><button data-q="1" data-mid="${i.mid}" aria-label="+">+</button></div>
          <div class="price">${money(i.price * i.qty)}</div>
          <button class="btn sm ghost" data-rm="${i.mid}" aria-label="x"><i data-i=trash-2></i></button></div>`).join('')}
        <div class="cart-total"><span>Jami:</span> <b class="price">${money(total)}</b></div>
        <form class="cart-form" data-order="${g.pid}">
          <div class="v-choices" style="margin:0 0 12px">
            <label class="check"><input type="radio" name="how" value="0" checked> <i data-i=footprints></i> Dorixonadan olib ketaman</label>
            ${f.delivery ? `<label class="check"><input type="radio" name="how" value="1"> <i data-i=truck></i> Yetkazib berish</label>` : `<span class="small muted">Bu dorixona yetkazib bermaydi</span>`}
          </div>
          <div class="row">
            <div class="field addr" hidden><label>Yetkazish manzili</label><input name="address" placeholder="Ko'cha, uy, xonadon, mo'ljal"></div>
            <div class="field"><label>Telefon</label><input name="phone" value="${esc(me?.phone || '')}" placeholder="+998 90 123 45 67" required></div>
          </div>
          <div class="field"><label>Izoh (ixtiyoriy)</label><input name="comment" placeholder="Masalan: soat 18:00 dan keyin olib ketaman"></div>
          <button class="btn"><i data-i=circle-check></i> Buyurtma berish · ${money(total)}</button>
          <span class="small muted" style="margin-left:8px">To'lov dorixonada yoki kuryerga, naqd yoki karta orqali</span>
        </form></div>`;
    }).join('')}</div>`;
  $$('.cart-group').forEach(card => {
    const pid = +card.dataset.pid;
    $$('[data-q]', card).forEach(b => b.onclick = () => { const it = Cart.get().find(i => i.pid === pid && i.mid == b.dataset.mid); Cart.setQty(pid, +b.dataset.mid, it.qty + +b.dataset.q); cartPage(); });
    $$('[data-rm]', card).forEach(b => b.onclick = () => { Cart.setQty(pid, +b.dataset.rm, 0); cartPage(); });
    const form = $('form', card);
    $$('[name=how]', form).forEach(r => r.onchange = () => { $('.addr', form).hidden = form.how.value !== '1'; });
    form.onsubmit = async e => {
      e.preventDefault();
      if (!Auth.user) return goLogin();
      const items = Cart.get().filter(i => i.pid === pid);
      const btn = $('button.btn', form); btn.disabled = true;
      try {
        const o = await api('/api/me/orders', { method: 'POST', body: {
          pharmacy_id: pid, items: items.map(i => ({ medicine_id: i.mid, quantity: i.qty })),
          delivery: form.how.value === '1', address: form.address.value, phone: form.phone.value, comment: form.comment.value } });
        Cart.removePharmacy(pid);
        toast(`Buyurtma #${o.id} qabul qilindi! Holatini kabinetda kuzating`, 'ok');
        location.hash = '#/kabinet?tab=buyurtmalar';
      } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
    };
  });
}

const ORDER_STATUS = { yangi: ['Yangi', 'orange'], tasdiqlandi: ['Tasdiqlandi', 'blue'], tayyor: ['Tayyor', ''], "yo'lda": ["Yo'lda", 'blue'], yetkazildi: ['Yetkazildi', ''], 'olib ketildi': ['Olib ketildi', ''], bekor: ['Bekor qilindi', 'gray'] };
async function ordersTab(body) {
  const list = await api('/api/me/orders');
  body.innerHTML = list.length ? list.map(o => `<div class="card order-card">
      <div class="cart-head"><h3 style="margin:0">#${o.id} · ${esc(o.pharmacy)}</h3>
        <span class="badge ${ORDER_STATUS[o.status]?.[1] || ''}">${ORDER_STATUS[o.status]?.[0] || esc(o.status)}</span></div>
      <div class="small muted">${esc(o.created_at)} · ${o.delivery ? `<i data-i=truck></i> Yetkazish: ${esc(o.address)}` : `<i data-i=footprints></i> Olib ketish: ${esc(o.pharmacy_address)}`}</div>
      <ul class="order-items">${o.items.map(i => `<li><a href="#/dori/${i.medicine_id}">${esc(i.name)}</a> × ${i.quantity} <span class="muted">${money(i.price * i.quantity)}</span></li>`).join('')}</ul>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b class="price">${money(o.total)}</b>
        <a class="btn sm light" href="${routeLinks(o.lat, o.lng).google}" target="_blank"><i data-i=navigation></i> Dorixonaga yo'nalish</a>
        ${o.pharmacy_phone ? `<a class="btn sm ghost" href="tel:${esc(o.pharmacy_phone.replace(/\s/g, ''))}"><i data-i=phone></i> ${esc(o.pharmacy_phone)}</a>` : ''}
        ${['yangi', 'tasdiqlandi'].includes(o.status) ? `<button class="btn sm ghost" data-ocancel="${o.id}">Bekor qilish</button>` : ''}</div></div>`).join('')
    : `<div class="card empty"><div class="big"><i data-i=shopping-bag></i></div><p>Hali buyurtmalar yo'q. Dori sahifasida «Savatga» tugmasini bosing.</p><a class="btn" href="#/katalog">Katalog</a></div>`;
  $$('[data-ocancel]', body).forEach(b => b.onclick = async () => {
    if (!await confirmBox('Buyurtmani bekor qilasizmi?')) return;
    try { await api(`/api/me/orders/${b.dataset.ocancel}/cancel`, { method: 'POST' }); toast('Buyurtma bekor qilindi'); router(); } catch (e) { toast(e.message, 'err'); }
  });
}

// ---------- hamkor bo'lmagan dorixonalar: telefonni xaritadan topish ----------
const findLinks = p => ({
  yandex: `https://yandex.uz/maps/?text=${encodeURIComponent(p.name + ' dorixona')}&ll=${p.lng},${p.lat}&z=17`,
  google: `https://www.google.com/maps/search/${encodeURIComponent(p.name + ' dorixona')}/@${p.lat},${p.lng},18z`,
});
const phoneHtml = (p, cls = 'btn sm ghost') => p.phone
  ? `<a class="${cls}" href="tel:${esc(p.phone.replace(/\s/g, ''))}"><i data-i=phone></i> ${esc(p.phone)}</a>`
  : `<a class="${cls}" href="${findLinks(p).yandex}" target="_blank" rel="noopener"><i data-i=phone></i> Telefonini topish</a>`;

// dori sahifasi: yaqin atrofdagi boshqa dorixonalar (taxminiy narx bilan)
function othersSection(m) {
  if (!m.others || !m.others.length) {
    return Geo.get() ? '' : `<div class="card" style="margin-top:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <span><i data-i=map-pin></i> Yaqin atrofdagi <b>boshqa dorixonalarni</b> ham ko'rish uchun joylashuvingizni aniqlang.</span>
      <button class="btn sm" id="othersGeo"><i data-i=target></i> Joylashuvni aniqlash</button></div>`;
  }
  return `<div class="section"><h2><i data-i=map-pinned></i> Yaqin atrofdagi boshqa dorixonalar</h2>
    <p class="muted" style="margin-top:-6px">Bu dorixonalar hali DoriTop hamkori emas. Narx — <b>taxminiy</b> o'rtacha narx; dori borligini telefon orqali so'rang.</p>
    <div class="card list-card">${m.others.map(p => `<div class="offer">
      <div><h4><i data-i=hospital></i> <span translate="no">${esc(p.name)}</span></h4>
        <div class="small muted"><i data-i=map-pin></i> ${esc(p.address)} · <b>${kmText(p.distance)}</b></div>
        <div class="small muted"><i data-i=clock></i> ${hours(p)} ${openBadge(p)}</div></div>
      <div class="price est">${m.avg_price ? '~' + money(m.avg_price) : '—'}<div class="small muted" style="font-weight:500">taxminiy</div></div>
      <div class="actions">${phoneHtml(p, 'btn sm')}
        <a class="btn sm light" href="${routeLinks(p.lat, p.lng).google}" target="_blank"><i data-i=navigation></i> Yo'nalish</a></div></div>`).join('')}</div></div>`;
}

// DoriTop — admin paneli
const root = $('#root');
let adminMap = null;
const SECTIONS = [
  ['stats', '<i data-i=chart-column></i>', 'Statistika'], ['orders', '<i data-i=shopping-bag></i>', 'Buyurtmalar'], ['reservations', '<i data-i=shopping-cart></i>', 'Bronlar'], ['medicines', '<i data-i=pill></i>', 'Dorilar'],
  ['pharmacies', '<i data-i=hospital></i>', 'Dorixonalar'], ['stock', '<i data-i=package></i>', 'Narx va qoldiq'], ['users', '<i data-i=users></i>', 'Foydalanuvchilar'],
  ['reviews', '<i data-i=star></i>', 'Sharhlar'], ['searches', '<i data-i=search></i>', 'Qidiruvlar'], ['broadcast', '<i data-i=megaphone></i>', 'Xabar yuborish'],
];
const STATUS = { yangi: ['<i data-i=clock></i> Yangi', 'yellow'], tayyor: ['<i data-i=circle-check></i> Tayyor', ''], 'olib ketildi': ['<i data-i=package></i> Olib ketildi', 'blue'], bekor: ['<i data-i=circle-x></i> Bekor', 'gray'] };

async function start() {
  if (Auth.user?.role === 'admin') {
    try { const me = await api('/api/auth/me'); if (me.role === 'admin') return layout(); } catch {}
  }
  loginView();
}

function loginView() {
  root.innerHTML = `<div class="container"><div class="card auth-box" style="margin-top:80px">
    <div class="logo" translate="no" style="justify-content:center;margin-bottom:16px"><span class="logo-icon"><i data-i=pill></i></span>Dori<b>Top</b>&nbsp;Admin</div>
    <form id="f"><div class="field"><label>Telefon</label><input name="phone" required placeholder="+998 90 000 00 00"></div>
    <div class="field"><label>Parol</label><input name="password" type="password" required></div>
    <button class="btn block">Kirish</button></form>
    <p style="text-align:center"><a href="/">← Saytga qaytish</a> · <a href="#" id="langBtn" translate="no"><span id="langCur">${(localStorage.getItem('lang') || 'uz').toUpperCase()}</span></a></p></div></div>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/api/auth/login', { method: 'POST', body: formData(e.target) });
      if (r.user.role !== 'admin') return toast("Bu hisobda admin huquqi yo'q", 'err');
      Auth.set(r.token, r.user); layout();
    } catch (err) { toast(err.message, 'err'); }
  };
}

function layout() {
  root.innerHTML = `<div class="admin-layout">
    <aside class="sidebar">
      <a href="/" class="logo" translate="no"><span class="logo-icon"><i data-i=pill></i></span>DoriTop</a>
      <div class="side-tools"><button class="icon-btn lang-switch" id="langBtn" title="Til / Язык / Language" translate="no"><i data-i=languages></i><span id="langCur">${(localStorage.getItem('lang') || 'uz').toUpperCase()}</span></button>
        <button class="icon-btn" id="themeBtn" title="Tungi rejim"><i data-i=${document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'}></i></button></div>
      ${SECTIONS.map(([k, i, t]) => `<a href="#${k}" data-s="${k}">${i} ${t}${k === 'reservations' ? '<span class="count" id="newCount" hidden></span>' : ''}${k === 'orders' ? '<span class="count" id="newOrders" hidden></span>' : ''}</a>`).join('')}
      <a href="#" id="logout" style="margin-top:20px"><i data-i=log-out></i> Chiqish</a>
    </aside>
    <main class="admin-main" id="main"></main></div>`;
  $('#themeBtn').onclick = () => { toggleTheme(); $('#themeBtn').innerHTML = `<i data-i=${document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'}></i>`; };
  $('#logout').onclick = async e => { e.preventDefault(); await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); Auth.clear(); loginView(); };
  window.onhashchange = route;
  route();
  refreshCount();
  setInterval(refreshCount, 30000);
}
async function refreshCount() {
  const s = await api('/api/admin/stats').catch(() => null);
  const el = $('#newCount'); if (!s || !el) return;
  el.textContent = s.new_reservations; el.hidden = !s.new_reservations;
  const eo = $('#newOrders'); if (eo) { eo.textContent = s.orders_new; eo.hidden = !s.orders_new; }
}

async function route() {
  if (adminMap) { adminMap.remove(); adminMap = null; }
  const s = location.hash.slice(1) || 'stats';
  $$('[data-s]').forEach(a => a.classList.toggle('active', a.dataset.s === s));
  const main = $('#main');
  main.onclick = null;
  main.innerHTML = '<div class="spinner"></div>';
  try { await ({ stats, orders, reservations, medicines, pharmacies, stock, users, reviews, searches, broadcast }[s] || stats)(main); }
  catch (e) { main.innerHTML = `<div class="notice">${esc(e.message)}</div>`; }
}
const head = (title, extra = '') => `<div class="page-title" style="margin-top:0"><h1>${title}</h1><div style="display:flex;gap:8px;flex-wrap:wrap">${extra}</div></div>`;

// ---------- statistika ----------
async function stats(main) {
  const s = await api('/api/admin/stats');
  const max = Math.max(1, ...s.searches_by_day.map(d => d.count));
  main.innerHTML = head('<i data-i=chart-column></i> Statistika') + `
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
      ${[['<i data-i=pill></i>', s.medicines, 'Dorilar'], ['<i data-i=hospital></i>', s.pharmacies, 'Dorixonalar'], ['<i data-i=users></i>', s.users, 'Foydalanuvchilar'], ['<i data-i=bot></i>', s.telegram_users, 'Telegram ulangan'],
         ['<i data-i=shopping-bag></i>', s.orders_new, 'Yangi buyurtmalar'], ['<i data-i=receipt></i>', s.orders, 'Jami buyurtmalar'], ['<i data-i=hospital></i>', s.partner_pharmacies, 'Hamkor dorixonalar'], ['<i data-i=shopping-cart></i>', s.new_reservations, 'Yangi bronlar'], ['<i data-i=clipboard-list></i>', s.reservations, 'Jami bronlar'], ['<i data-i=search></i>', s.searches_today, 'Bugungi qidiruvlar'], ['<i data-i=star></i>', s.reviews, 'Sharhlar']]
        .map(([i, v, t]) => `<div class="card stat"><span>${i} ${t}</span><b>${v}</b></div>`).join('')}
    </div>
    <div class="split" style="margin-top:18px">
      <div class="card"><h3 style="margin-top:0"><i data-i=search></i> So'nggi 7 kun qidiruvlari</h3>
        ${s.searches_by_day.length ? `<div class="bars">${s.searches_by_day.map(d => `<div class="bar"><b>${d.count}</b><div style="height:${d.count / max * 100}%"></div>${d.day.slice(5)}</div>`).join('')}</div>` : '<p class="muted">Hali qidiruv yo\'q</p>'}
      </div>
      <div class="card"><h3 style="margin-top:0"><i data-i=flame></i> Ko'p ko'rilgan dorilar</h3>
        <table><tbody>${s.top_medicines.map(m => `<tr><td>${esc(m.name)}</td><td style="text-align:right"><b>${m.views}</b> marta</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="split" style="margin-top:18px">
      <div class="card"><h3 style="margin-top:0"><i data-i=circle-question-mark></i> Topilmagan qidiruvlar</h3><p class="small muted" style="margin-top:-6px">Odamlar qidirgan, lekin bazada yo'q dorilar — qo'shishni o'ylab ko'ring</p>
        ${s.not_found.length ? `<table><tbody>${s.not_found.map(q => `<tr><td translate="no">${esc(q.query)}</td><td style="text-align:right">${q.count} marta</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Yo\'q <i data-i=thumbs-up></i></p>'}</div>
      <div class="card"><h3 style="margin-top:0"><i data-i=triangle-alert></i> Tugayotgan dorilar (5 tadan kam)</h3>
        ${s.low_stock.length ? `<table><tbody>${s.low_stock.map(l => `<tr><td>${esc(l.medicine)}</td><td class="small muted" translate="no">${esc(l.pharmacy)}</td><td><span class="badge ${l.quantity ? 'yellow' : 'red'}">${l.quantity} dona</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Hammasi yetarli</p>'}</div>
    </div>
    <div class="card" style="margin-top:18px"><h3 style="margin-top:0"><i data-i=bell></i> Mijozlar kutayotgan dorilar</h3>
      <p class="small muted" style="margin-top:-6px">Bu dorilar hozir hech qayerda yo'q, lekin odamlar «kelganda xabar bering» deb obuna bo'lgan. «Narx va qoldiq» bo'limida qo'shsangiz, ularga Telegram orqali avtomatik xabar boradi.</p>
      ${s.awaited.length ? `<table><tbody>${s.awaited.map(a => `<tr><td>${esc(a.name)}</td><td style="text-align:right"><b>${a.count}</b> kishi kutmoqda</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Hozircha yo\'q</p>'}</div>`;
}

// ---------- bronlar ----------
const ORDER_ST = { yangi: 'Yangi', tasdiqlandi: 'Tasdiqlandi', tayyor: 'Tayyor', "yo'lda": "Yo'lda", yetkazildi: 'Yetkazildi', 'olib ketildi': 'Olib ketildi', bekor: 'Bekor' };
async function orders(main, filter = '') {
  const list = await api('/api/admin/orders' + (filter ? '?status=' + encodeURIComponent(filter) : ''));
  main.innerHTML = head('<i data-i=shopping-bag></i> Buyurtmalar', `<select id="oflt" style="width:auto"><option value="">Barchasi</option>${Object.keys(ORDER_ST).map(k => `<option ${k === filter ? 'selected' : ''} value="${k}">${ORDER_ST[k]}</option>`).join('')}</select>`) +
    `<div class="card list-card table-wrap"><table><thead><tr><th>#</th><th>Mijoz</th><th>Dorilar</th><th>Dorixona</th><th>Olish usuli</th><th>Summa</th><th>Sana</th><th>Holat</th></tr></thead><tbody>
    ${list.map(o => `<tr><td>${o.id}</td><td><b translate="no">${esc(o.user_name)}</b><div class="small"><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></div></td>
      <td class="small">${o.items.map(i => `${esc(i.name)} × ${i.quantity}`).join('<br>')}${o.comment ? `<div class="muted" translate="no">«${esc(o.comment)}»</div>` : ''}</td>
      <td class="small" translate="no">${esc(o.pharmacy)}</td>
      <td class="small">${o.delivery ? `<i data-i=truck></i> Yetkazish<div class="muted">${esc(o.address)}</div>` : '<i data-i=footprints></i> Olib ketish'}</td>
      <td class="price">${money(o.total)}</td><td class="small">${esc(o.created_at)}</td>
      <td><select data-ost="${o.id}" style="padding:6px 8px;width:auto">${Object.keys(ORDER_ST).map(k => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${ORDER_ST[k]}</option>`).join('')}</select></td></tr>`).join('')
      || '<tr><td colspan="8" class="empty">Buyurtmalar yo\'q</td></tr>'}</tbody></table></div>
    <p class="small muted">Holat o'zgarganda mijozga Telegram orqali xabar boradi. «Bekor» qilinsa dorilar qoldiqqa qaytadi.</p>`;
  $('#oflt').onchange = e => orders(main, e.target.value);
  $$('[data-ost]').forEach(sel => sel.onchange = async () => {
    try { await api(`/api/admin/orders/${sel.dataset.ost}`, { method: 'PATCH', body: { status: sel.value } }); toast('Holat yangilandi', 'ok'); refreshCount(); }
    catch (e) { toast(e.message, 'err'); }
  });
}

async function reservations(main, filter = '') {
  const list = await api('/api/admin/reservations' + (filter ? '?status=' + encodeURIComponent(filter) : ''));
  main.innerHTML = head('<i data-i=shopping-cart></i> Bronlar', `<select id="flt" style="width:auto"><option value="">Barchasi</option>${Object.keys(STATUS).map(k => `<option ${k === filter ? 'selected' : ''} value="${k}">${plain(STATUS[k][0])}</option>`).join('')}</select>`) +
    `<div class="card list-card table-wrap"><table><thead><tr><th>#</th><th>Mijoz</th><th>Dori</th><th>Dorixona</th><th>Soni</th><th>Summa</th><th>Izoh</th><th>Sana</th><th>Holat</th></tr></thead><tbody>
    ${list.map(r => `<tr><td>${r.id}</td><td><b translate="no">${esc(r.user_name)}</b><div class="small"><a href="tel:${esc(r.user_phone)}">${esc(r.user_phone)}</a></div></td>
      <td>${esc(r.medicine)}</td><td class="small" translate="no">${esc(r.pharmacy)}</td><td>${r.quantity}</td><td class="price">${money(r.price)}</td>
      <td class="small muted" translate="no">${esc(r.note)}</td><td class="small">${esc(r.created_at)}</td>
      <td><select data-st="${r.id}" style="padding:6px 8px;width:auto">${Object.keys(STATUS).map(k => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${plain(STATUS[k][0])}</option>`).join('')}</select></td></tr>`).join('')
      || '<tr><td colspan="9" class="empty">Bronlar yo\'q</td></tr>'}</tbody></table></div>
    <p class="small muted">Holat o'zgarganda mijozga Telegram orqali avtomatik xabar boradi (agar bot ulangan bo'lsa).</p>`;
  $('#flt').onchange = e => reservations(main, e.target.value);
  $$('[data-st]').forEach(s => s.onchange = async () => {
    try { await api(`/api/admin/reservations/${s.dataset.st}`, { method: 'PATCH', body: { status: s.value } }); toast('Holat yangilandi', 'ok'); refreshCount(); }
    catch (e) { toast(e.message, 'err'); }
  });
}

// ---------- dorilar ----------
async function medicines(main) {
  const list = await api('/api/admin/medicines');
  main.innerHTML = head('<i data-i=pill></i> Dorilar', `<input id="q" placeholder="Qidirish..." style="width:220px"><button class="btn" id="add">+ Yangi dori</button>`) +
    `<div class="card list-card table-wrap"><table><thead><tr><th></th><th>Nomi</th><th>Kategoriya</th><th>Shakli</th><th>Retsept</th><th>Ko'rishlar</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
  const draw = q => $('#tb').innerHTML = list.filter(m => !q || (m.name + m.aliases + m.category).toLowerCase().includes(q.toLowerCase())).map(m => `
    <tr><td style="width:50px"><div class="adm-thumb">${medPic(m)}</div></td>
    <td><b>${esc(m.name)}</b><div class="small muted">${esc(m.active_ingredient)}</div></td><td>${esc(m.category)}</td><td class="small">${esc(m.form)}</td>
    <td>${m.prescription ? '<span class="badge red">Ha</span>' : '<span class="badge gray">Yo\'q</span>'}</td><td>${m.views}</td>
    <td style="white-space:nowrap"><button class="btn sm light" data-edit="${m.id}"><i data-i=pencil></i></button> <button class="btn sm ghost" data-del="${m.id}"><i data-i=trash-2></i></button></td></tr>`).join('');
  draw('');
  $('#q').oninput = e => draw(e.target.value);
  $('#add').onclick = () => medForm(main);
  $('#tb').onclick = async e => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) medForm(main, list.find(m => m.id == ed.dataset.edit));
    if (del && await confirmBox("Dorini o'chirasizmi? U barcha dorixonalardan ham o'chadi.")) {
      await api(`/api/admin/medicines/${del.dataset.del}`, { method: 'DELETE' }); toast("O'chirildi"); medicines(main);
    }
  };
}
function medForm(main, m = {}) {
  const f = (name, label, type = 'input', ph = '') => `<div class="field"><label>${label}</label>${type === 'textarea'
    ? `<textarea name="${name}" placeholder="${ph}">${esc(m[name])}</textarea>` : `<input name="${name}" value="${esc(m[name])}" placeholder="${ph}">`}</div>`;
  const md = modal(m.id ? '<i data-i=pencil></i> Dorini tahrirlash' : "<i data-i=plus></i> Yangi dori qo'shish", `<form id="mf">
    <div class="row">${f('name', 'Nomi *')}${f('category', 'Kategoriya', 'input', "Og'riq qoldiruvchi")}</div>
    ${f('aliases', 'Boshqa nomlari (vergul bilan; kirillcha ham)', 'input', 'парацетамол, panadol')}
    <div class="row">${f('active_ingredient', "Ta'sir qiluvchi modda")}${f('form', 'Shakli', 'input', 'Tabletka 500 mg')}</div>
    ${f('manufacturer', 'Ishlab chiqaruvchi')}
    ${f('purpose', '<i data-i=target></i> Nima uchun ichiladi *', 'textarea')}
    ${f('usage', '<i data-i=lightbulb></i> Qanday qabul qilinadi', 'textarea')}
    <div class="row">${f('side_effects', "Nojo'ya ta'sirlari", 'textarea')}${f('contraindications', 'Mumkin emas', 'textarea')}</div>
    <div class="field"><label>Rasm</label><input type="file" accept="image/*" id="img">${m.image ? `<img src="${esc(m.image)}" style="height:70px;margin-top:8px;border-radius:8px">` : ''}</div>
    <label class="check" style="margin-bottom:16px"><input type="checkbox" name="prescription" ${m.prescription ? 'checked' : ''}> <i data-i=file-text></i> Retsept bilan beriladi</label>
    <button class="btn block">Saqlash</button></form>`, { wide: true });
  $('#mf', md.el).onsubmit = async e => {
    e.preventDefault();
    const body = formData(e.target);
    body.prescription = e.target.prescription.checked;
    const file = $('#img', md.el).files[0];
    if (file) body.image_data = await fileToDataUrl(file);
    try {
      await api('/api/admin/medicines' + (m.id ? '/' + m.id : ''), { method: m.id ? 'PUT' : 'POST', body });
      md.close(); toast('Saqlandi', 'ok'); medicines(main);
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- dorixonalar ----------
async function pharmacies(main, type = '', q = '') {
  const [list, cnt] = await Promise.all([api(`/api/admin/pharmacies?type=${type}&q=${encodeURIComponent(q)}`), api('/api/admin/pharmacies/counts')]);
  const osm = type === 'osm';
  const SHOW = 300; let shown = SHOW;
  main.innerHTML = head('<i data-i=hospital></i> Dorixonalar', `<button class="btn" id="add">+ Yangi dorixona</button>`) +
    `<div class="toolbar" style="margin-bottom:12px"><button class="chip ${type === '' ? 'active' : ''}" data-type="">Hammasi <b>${cnt.all_}</b></button>
      <button class="chip ${type === 'partner' ? 'active' : ''}" data-type="partner">Hamkorlar <b>${cnt.partner}</b></button>
      <button class="chip ${osm ? 'active' : ''}" data-type="osm">Boshqa dorixonalar (OpenStreetMap) <b>${cnt.osm}</b></button>
      <input id="phSearch" placeholder="Nomi yoki shahar..." value="${esc(q)}" style="max-width:260px;padding:8px 12px">
      <span class="small muted">${type !== 'partner' ? "Hamkor qilsangiz, unga narx va qoldiq kiritish mumkin bo'ladi." : ''}</span></div>` +
    `<div class="split"><div class="card list-card table-wrap"><div class="small muted" style="padding:10px 14px">Topildi: <b>${list.length}</b></div><table><thead><tr><th>Nomi</th><th>Manzil</th><th>Ish vaqti</th><th>Dorilar</th><th></th></tr></thead><tbody id="phRows"></tbody></table>
      <div id="phMore" style="padding:12px;text-align:center"></div></div><div class="map tall" id="map"></div></div>`;
  const row = p => `<tr><td><b translate="no">${esc(p.name)}</b><div class="small muted">${esc(p.phone)}</div></td><td class="small">${esc(p.address)}<br>${esc(p.district)}</td>
      <td class="small">${p.is24 ? '24/7' : p.open_time ? p.open_time + '–' + p.close_time : "noma'lum"}${p.delivery ? ' <i data-i=truck></i>' : ''}</td><td>${p.medicines}</td>
      <td style="white-space:nowrap">${p.source === 'osm' ? `<button class="btn sm" data-partner="${p.id}">Hamkor qilish</button> ` : '<span class="badge">Hamkor</span> '}<button class="btn sm light" data-edit="${p.id}"><i data-i=pencil></i></button> <button class="btn sm ghost" data-del="${p.id}"><i data-i=trash-2></i></button></td></tr>`;
  const drawRows = () => {
    $('#phRows').innerHTML = list.slice(0, shown).map(row).join('') || '<tr><td colspan="5" class="empty">Topilmadi</td></tr>';
    $('#phMore').innerHTML = list.length > shown ? `<button class="btn light sm" id="phMoreBtn">Yana ko'rsatish (${list.length - shown})</button>` : '';
  };
  drawRows();
  adminMap = makeMap($('#map'), undefined, undefined, { preferCanvas: true });
  list.forEach(p => L.circleMarker([p.lat, p.lng], { radius: p.source === 'partner' ? 8 : 5, color: '#fff', weight: 1.5, fillColor: p.source === 'partner' ? '#0f9d78' : '#3b82f6', fillOpacity: 1 })
    .addTo(adminMap).bindPopup(`<b translate="no">${esc(p.name)}</b><br>${esc(p.address)}`));
  if (list.length) adminMap.fitBounds(list.map(p => [p.lat, p.lng]), { padding: [30, 30] });
  $('#add').onclick = () => phForm(main);
  let st; $('#phSearch').oninput = e => { clearTimeout(st); st = setTimeout(() => pharmacies(main, type, e.target.value).then(() => { const i = $('#phSearch'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 400); };
  main.onclick = async e => {
    const tp = e.target.closest('[data-type]'), pr = e.target.closest('[data-partner]');
    if (e.target.closest('#phMoreBtn')) { shown += SHOW; return drawRows(); }
    if (tp) return pharmacies(main, tp.dataset.type, q);
    if (pr) { await api(`/api/admin/pharmacies/${pr.dataset.partner}/partner`, { method: 'POST' }); toast("Hamkorlarga qo'shildi — endi narx kiritishingiz mumkin", 'ok'); return pharmacies(main, type, q); }
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) phForm(main, list.find(p => p.id == ed.dataset.edit));
    if (del && await confirmBox("Dorixonani o'chirasizmi?")) { await api(`/api/admin/pharmacies/${del.dataset.del}`, { method: 'DELETE' }); toast("O'chirildi"); pharmacies(main); }
  };
}
function phForm(main, p = {}) {
  const md = modal(p.id ? '<i data-i=pencil></i> Dorixonani tahrirlash' : "<i data-i=plus></i> Yangi dorixona", `<form id="pf">
    <div class="row"><div class="field"><label>Nomi *</label><input name="name" value="${esc(p.name)}" required></div>
      <div class="field"><label>Telefon</label><input name="phone" value="${esc(p.phone)}" placeholder="+998 71 ..."></div></div>
    <div class="row"><div class="field"><label>Manzil *</label><input name="address" value="${esc(p.address)}" required></div>
      <div class="field"><label>Tuman</label><input name="district" value="${esc(p.district)}"></div></div>
    <div class="row"><div class="field"><label>Ochilish</label><input type="time" name="open_time" value="${p.open_time || '08:00'}"></div>
      <div class="field"><label>Yopilish</label><input type="time" name="close_time" value="${p.close_time || '22:00'}"></div></div>
    <div class="row" style="margin-bottom:12px"><label class="check"><input type="checkbox" name="is24" ${p.is24 ? 'checked' : ''}> <i data-i=moon></i> 24 soat ishlaydi</label>
      <label class="check"><input type="checkbox" name="delivery" ${p.delivery ? 'checked' : ''}> <i data-i=truck></i> Yetkazib berish bor</label></div>
    <label><i data-i=map-pin></i> Joylashuv — xaritada bosing (yoki markerni suring)</label>
    <div class="map" id="pmap" style="height:280px;margin-bottom:8px"></div>
    <div class="row"><input name="lat" value="${p.lat ?? ''}" placeholder="Kenglik (lat)" readonly><input name="lng" value="${p.lng ?? ''}" placeholder="Uzunlik (lng)" readonly></div>
    <button class="btn block" style="margin-top:14px">Saqlash</button></form>`, { wide: true });
  const form = $('#pf', md.el);
  const map = makeMap($('#pmap', md.el), p.lat ? [p.lat, p.lng] : TASHKENT, p.lat ? 15 : 12);
  let mk = p.lat ? L.marker([p.lat, p.lng], { draggable: true }).addTo(map) : null;
  const set = ll => { form.lat.value = ll.lat.toFixed(6); form.lng.value = ll.lng.toFixed(6); };
  map.on('click', e => { if (mk) mk.setLatLng(e.latlng); else { mk = L.marker(e.latlng, { draggable: true }).addTo(map); mk.on('dragend', () => set(mk.getLatLng())); } set(e.latlng); });
  if (mk) mk.on('dragend', () => set(mk.getLatLng()));
  setTimeout(() => map.invalidateSize(), 200);
  form.onsubmit = async e => {
    e.preventDefault();
    const body = { ...formData(form), is24: form.is24.checked, delivery: form.delivery.checked };
    try {
      await api('/api/admin/pharmacies' + (p.id ? '/' + p.id : ''), { method: p.id ? 'PUT' : 'POST', body });
      md.close(); toast('Saqlandi', 'ok'); pharmacies(main);
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- narx va qoldiq ----------
async function stock(main, pid = 0) {
  const [phs, meds] = await Promise.all([api('/api/admin/pharmacies?type=partner'), api('/api/admin/medicines')]);
  pid = pid || phs[0]?.id || 0;
  const list = await api('/api/admin/stock?pharmacy_id=' + pid);
  main.innerHTML = head('<i data-i=package></i> Narx va qoldiq', `<select id="ph" style="width:auto" translate="no">${phs.map(p => `<option value="${p.id}" ${p.id == pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`) + `
    <div class="card" style="margin-bottom:16px"><form id="sf" class="row" style="align-items:flex-end">
      <div><label>Dori</label><select name="medicine_id">${meds.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></div>
      <div><label>Narxi (so'm)</label><input type="number" name="price" min="1" required></div>
      <div><label>Soni</label><input type="number" name="quantity" min="0" value="10" required></div>
      <div style="flex:0"><button class="btn">Qo'shish / yangilash</button></div></form>
      <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:600"><i data-i=file-text></i> Narx ro'yxatini birdaniga yuklash (Excel / 1C dan nusxa)</summary>
        <p class="small muted">Har qatorda: <b>dori nomi; narx; soni</b> — Excel ustunlaridan nusxa olsangiz ham bo'ladi. Nom lotin, kirill yoki ruscha bo'lishi mumkin. Soni yozilmasa 10 deb olinadi.</p>
        <textarea id="impText" rows="7" placeholder="Paratsetamol; 4500; 20&#10;Нурофен 200мг; 12000; 5&#10;Vizin	19000	8"></textarea>
        <button class="btn" id="impBtn" style="margin-top:8px"><i data-i=download></i> Yuklash</button>
        <div id="impRes" class="small" style="margin-top:8px"></div></details></div>
    <div class="card list-card table-wrap"><table><thead><tr><th>Dori</th><th>Narxi</th><th>Soni</th><th>Yangilangan</th><th></th></tr></thead><tbody>
    ${list.map(s => `<tr data-mid="${s.medicine_id}"><td><b>${esc(s.medicine)}</b></td>
      <td><input type="number" class="pr" value="${s.price}" style="width:120px;padding:6px 8px"></td>
      <td><input type="number" class="qt" value="${s.quantity}" style="width:90px;padding:6px 8px"> ${s.quantity < 5 ? '<span class="badge red">kam</span>' : ''}</td>
      <td class="small muted">${esc(s.updated_at)}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-save><i data-i=save></i></button> <button class="btn sm ghost" data-del><i data-i=trash-2></i></button></td></tr>`).join('')
      || '<tr><td colspan="5" class="empty">Bu dorixonada hali dori yo\'q</td></tr>'}</tbody></table></div>`;
  $('#ph').onchange = e => stock(main, e.target.value);
  const put = body => api('/api/admin/stock', { method: 'PUT', body: { pharmacy_id: pid, ...body } });
  $('#impBtn').onclick = async () => {
    const text = $('#impText').value.trim();
    if (!text) return toast("Ro'yxatni kiriting", 'err');
    try {
      const r = await api('/api/admin/stock/import', { method: 'POST', body: { pharmacy_id: pid, text } });
      toast(`${r.saved.length} ta dori saqlandi`, 'ok');
      await stock(main, pid);
      $('#impRes').innerHTML = `<b style="color:var(--brand)">Saqlandi (${r.saved.length}):</b> ${r.saved.map(esc).join(', ')}${r.unknown.length ? `<br><b style="color:#dc2626">Topilmadi (${r.unknown.length}):</b> ${r.unknown.map(esc).join(' · ')} — avval «Dorilar» bo'limida qo'shing` : ''}`;
      $('details', main).open = true;
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    try { await put(formData(e.target)); toast('Saqlandi', 'ok'); stock(main, pid); } catch (err) { toast(err.message, 'err'); }
  };
  $$('[data-save]').forEach(b => b.onclick = async () => {
    const tr = b.closest('tr');
    try { await put({ medicine_id: tr.dataset.mid, price: $('.pr', tr).value, quantity: $('.qt', tr).value }); toast('Saqlandi', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  });
  $$('[data-del]').forEach(b => b.onclick = async () => {
    if (!await confirmBox("Bu dorini dorixonadan olib tashlaysizmi?")) return;
    await api(`/api/admin/stock?pharmacy_id=${pid}&medicine_id=${b.closest('tr').dataset.mid}`, { method: 'DELETE' }); stock(main, pid);
  });
}

// ---------- foydalanuvchilar ----------
async function users(main) {
  const list = await api('/api/admin/users');
  main.innerHTML = head('<i data-i=users></i> Foydalanuvchilar', `<span class="muted">${list.length} ta</span>`) +
    `<div class="card list-card table-wrap"><table><thead><tr><th>#</th><th>Ism</th><th>Telefon</th><th>Rol</th><th>Telegram</th><th>Bronlar</th><th>Ro'yxatdan o'tgan</th><th></th></tr></thead><tbody>
    ${list.map(u => `<tr><td>${u.id}</td><td><b translate="no">${esc(u.name)}</b></td><td>${esc(u.phone)}</td>
      <td><select data-role="${u.id}" style="width:auto;padding:5px 8px" ${u.id === Auth.user.id ? 'disabled' : ''}><option value="user">Foydalanuvchi</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option></select></td>
      <td>${u.telegram ? '<i data-i=circle-check></i>' : '—'}</td><td>${u.reservations}</td><td class="small">${esc(u.created_at)}</td>
      <td style="white-space:nowrap"><button class="btn sm ghost" data-pw="${u.id}" title="Yangi parol qo'yish"><i data-i=key-round></i></button> ${u.id === Auth.user.id ? '' : `<button class="btn sm ghost" data-del="${u.id}"><i data-i=trash-2></i></button>`}</td></tr>`).join('')}</tbody></table></div>`;
  $$('[data-role]').forEach(s => s.onchange = async () => {
    try { await api(`/api/admin/users/${s.dataset.role}`, { method: 'PATCH', body: { role: s.value } }); toast('Rol o\'zgartirildi', 'ok'); } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-pw]').forEach(b => b.onclick = async () => {
    const pw = prompt("Yangi parol (kamida 6 belgi):");
    if (pw === null) return;
    try { await api(`/api/admin/users/${b.dataset.pw}`, { method: 'PATCH', body: { password: pw } }); toast('Parol yangilandi', 'ok'); } catch (e) { toast(e.message, 'err'); }
  });
  $$('[data-del]').forEach(b => b.onclick = async () => {
    if (!await confirmBox("Foydalanuvchini o'chirasizmi?")) return;
    await api(`/api/admin/users/${b.dataset.del}`, { method: 'DELETE' }); users(main);
  });
}

// ---------- sharhlar ----------
async function reviews(main) {
  const list = await api('/api/admin/reviews');
  main.innerHTML = head('<i data-i=star></i> Dorixona sharhlari', `<span class="muted">${list.length} ta</span>`) +
    `<div class="card list-card table-wrap"><table><thead><tr><th>Sana</th><th>Dorixona</th><th>Mijoz</th><th>Baho</th><th>Sharh</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr><td class="small">${esc(r.created_at)}</td><td><b translate="no">${esc(r.pharmacy)}</b></td>
      <td><span translate="no">${esc(r.user_name)}</span><div class="small muted">${esc(r.user_phone)}</div></td>
      <td><span class="stars">${'★'.repeat(r.rating)}<span class="off">${'★'.repeat(5 - r.rating)}</span></span></td>
      <td class="small" translate="no">${esc(r.text) || '<span class="muted">—</span>'}</td>
      <td><button class="btn sm ghost" data-del="${r.id}" title="Nomaqbul sharhni o'chirish"><i data-i=trash-2></i></button></td></tr>`).join('')
      || '<tr><td colspan="6" class="empty">Hali sharh yo\'q</td></tr>'}</tbody></table></div>`;
  $$('[data-del]').forEach(b => b.onclick = async () => {
    if (!await confirmBox("Sharhni o'chirasizmi?")) return;
    await api(`/api/admin/reviews/${b.dataset.del}`, { method: 'DELETE' }); toast("O'chirildi"); reviews(main);
  });
}

// ---------- qidiruvlar tarixi ----------
async function searches(main) {
  const list = await api('/api/admin/searches');
  const src = { sayt: '<i data-i=globe></i> Sayt', rasm: '<i data-i=camera></i> Rasm (sayt)', bot: '<i data-i=bot></i> Bot', 'bot-rasm': '<i data-i=camera></i> Rasm (bot)' };
  main.innerHTML = head('<i data-i=search></i> Oxirgi qidiruvlar') + `<div class="card list-card table-wrap"><table><thead><tr><th>Vaqt</th><th>So'rov</th><th>Manba</th><th>Natija</th></tr></thead><tbody>
    ${list.map(s => `<tr><td class="small">${esc(s.created_at)}</td><td translate="no">${esc(s.query)}</td><td class="small">${src[s.source] || esc(s.source)}</td>
      <td>${s.found ? `<span class="badge">${s.found} ta</span>` : '<span class="badge red">topilmadi</span>'}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Hali qidiruv yo\'q</td></tr>'}</tbody></table></div>`;
}

// ---------- ommaviy xabar ----------
async function broadcast(main) {
  main.innerHTML = head('<i data-i=megaphone></i> Telegram orqali xabar yuborish') + `<div class="card" style="max-width:640px">
    <p class="muted" style="margin-top:0">Xabar botni ulagan barcha foydalanuvchilarga yuboriladi. Masalan: yangi dorixona ochilgani, chegirmalar, mavsumiy maslahatlar.</p>
    <form id="bf"><div class="field"><textarea name="text" required placeholder="Xabar matni..." style="min-height:140px"></textarea></div>
    <button class="btn"><i data-i=send></i> Yuborish</button></form></div>`;
  $('#bf').onsubmit = async e => {
    e.preventDefault();
    if (!await confirmBox('Xabarni barcha foydalanuvchilarga yuborasizmi?')) return;
    try { const r = await api('/api/admin/broadcast', { method: 'POST', body: formData(e.target) }); toast(`${r.sent} ta foydalanuvchiga yuborildi`, 'ok'); e.target.reset(); }
    catch (err) { toast(err.message, 'err'); }
  };
}

start();

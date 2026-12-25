// DoriTop — dorixona qidiruv sayti serveri
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
if (fs.existsSync(path.join(__dirname, '.env'))) process.loadEnvFile(path.join(__dirname, '.env'));

const express = require('express');
const { db, hashPassword, verifyPassword, DATA_DIR } = require('./db');
const { searchMedicines, didYouMean } = require('./search');
const { checkInteractions } = require('./interactions');
const { isOpenNow, distanceKm } = require('./utils');
const bot = require('./bot');

const app = express();
const PORT = process.env.PORT || 3000;
const UPLOADS = process.env.DATA_DIR ? path.join(DATA_DIR, 'uploads') : path.join(__dirname, 'public', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => { // oddiy xavfsizlik sarlavhalari
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});
app.use(express.json({ limit: '6mb' }));
app.use('/uploads', express.static(UPLOADS));
app.use((req, _res, next) => { req.body ??= {}; next(); });
app.use(express.static(path.join(__dirname, 'public')));

// ---------- yordamchilar ----------
const wrap = fn => (req, res) => {
  try { const r = fn(req, res); if (!res.headersSent) res.json(r ?? null); } // javobsiz qolib ketmasin
  catch (e) { console.error(e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Server xatosi' }); }
};
const fail = (status, message) => { const e = new Error(message); e.status = status; throw e; };
const str = (v, max = 2000) => String(v ?? '').trim().slice(0, max);
const int = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };
const coords = req => {
  const lat = parseFloat(req.query.lat), lng = parseFloat(req.query.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};
function normPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 9) return '+998' + d;
  if (d.length === 12 && d.startsWith('998')) return '+' + d;
  return null;
}
function saveImage(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;
  const name = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(UPLOADS, name), Buffer.from(m[2], 'base64'));
  return '/uploads/' + name;
}
const ratingStmt = db.prepare('SELECT ROUND(AVG(rating), 1) AS rating, COUNT(*) AS reviews FROM reviews WHERE pharmacy_id = ?');
function decoratePharmacy(p, c) {
  return { ...p, ...ratingStmt.get(p.id), open_now: isOpenNow(p), distance: c ? +distanceKm(c.lat, c.lng, p.lat, p.lng).toFixed(2) : null };
}

// ---------- autentifikatsiya ----------
function auth(req, _res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (token) {
    req.user = db.prepare(`SELECT u.id, u.name, u.phone, u.role, u.telegram_chat_id FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.created_at > datetime('now','localtime','-60 days')`).get(token); // sessiya 60 kun amal qiladi
    req.token = token;
  }
  next();
}
app.use(auth);
const needUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Avval tizimga kiring' });
const needAdmin = (req, res, next) => req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Faqat admin uchun' });

const attempts = new Map(); // oddiy himoya: parolni ko'p marta noto'g'ri terish
function tooMany(key) {
  const now = Date.now(), a = (attempts.get(key) || []).filter(t => now - t < 10 * 60e3);
  attempts.set(key, a);
  return a.length >= 8;
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?,?)').run(token, userId);
  return token;
}
const publicUser = u => ({ id: u.id, name: u.name, phone: u.phone, role: u.role, telegram: !!u.telegram_chat_id });

app.post('/api/auth/register', wrap(req => {
  const name = str(req.body.name, 80), phone = normPhone(req.body.phone), password = String(req.body.password || '');
  if (name.length < 2) fail(400, 'Ismingizni kiriting');
  if (!phone) fail(400, "Telefon raqam noto'g'ri (masalan: 90 123 45 67)");
  if (password.length < 6) fail(400, "Parol kamida 6 ta belgidan iborat bo'lsin");
  if (db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) fail(409, "Bu raqam allaqachon ro'yxatdan o'tgan");
  const r = db.prepare('INSERT INTO users (name, phone, password_hash) VALUES (?,?,?)').run(name, phone, hashPassword(password));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
  return { token: createSession(user.id), user: publicUser(user) };
}));

app.post('/api/auth/login', wrap(req => {
  const phone = normPhone(req.body.phone);
  const key = (phone || '') + req.ip;
  if (tooMany(key)) fail(429, "Juda ko'p urinish. 10 daqiqadan keyin qayta urinib ko'ring");
  const user = phone && db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user || !verifyPassword(String(req.body.password || ''), user.password_hash)) {
    attempts.get(key).push(Date.now());
    fail(401, "Telefon yoki parol noto'g'ri");
  }
  return { token: createSession(user.id), user: publicUser(user) };
}));

app.get('/api/auth/me', needUser, wrap(req => publicUser(req.user)));
app.post('/api/auth/logout', needUser, wrap(req => { db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token); return { ok: true }; }));

// ---------- ommaviy API ----------
function offersSummary(medId) {
  return db.prepare(`SELECT MIN(price) AS min_price, MAX(price) AS max_price, COUNT(*) AS pharmacies,
    (SELECT CAST(ROUND(AVG(price) / 500.0) * 500 AS INTEGER) FROM stock WHERE medicine_id = ?) AS avg_price
    FROM stock WHERE medicine_id = ? AND quantity > 0`).get(medId, medId);
}
const listCard = m => ({
  id: m.id, name: m.name, category: m.category, form: m.form, image: m.image,
  purpose: m.purpose, prescription: !!m.prescription, score: m.score, ...offersSummary(m.id),
});

app.get('/api/search', wrap(req => {
  const q = str(req.query.q, 200);
  const source = req.query.source === 'rasm' ? 'rasm' : 'sayt';
  const results = searchMedicines(q, { ocr: source === 'rasm' }).map(listCard);
  if (q) db.prepare('INSERT INTO searches (query, source, found) VALUES (?,?,?)').run(q.slice(0, 120), source, results.length);
  return { query: q, results, suggestions: results.length ? [] : didYouMean(q) };
}));

app.get('/api/suggest', wrap(req => {
  const q = str(req.query.q, 60);
  if (q.length < 2) return [];
  return searchMedicines(q, { limit: 6 }).map(m => ({ id: m.id, name: m.name, category: m.category }));
}));

app.get('/api/medicines/popular', wrap(() =>
  db.prepare('SELECT * FROM medicines ORDER BY views DESC, id LIMIT 8').all().map(listCard)));

app.get('/api/categories', wrap(() =>
  db.prepare("SELECT category, COUNT(*) AS count FROM medicines WHERE category != '' GROUP BY category ORDER BY count DESC").all()));

app.get('/api/medicines', wrap(req => {
  const cat = str(req.query.category, 100);
  const rows = cat ? db.prepare('SELECT * FROM medicines WHERE category = ? ORDER BY name').all(cat)
                   : db.prepare('SELECT * FROM medicines ORDER BY name').all();
  return rows.map(listCard);
}));

app.get('/api/medicines/:id', wrap(req => {
  const m = db.prepare('SELECT * FROM medicines WHERE id = ?').get(int(req.params.id));
  if (!m) fail(404, 'Dori topilmadi');
  db.prepare('UPDATE medicines SET views = views + 1 WHERE id = ?').run(m.id);
  const c = coords(req);
  const offers = db.prepare(`SELECT p.*, s.price, s.quantity, s.updated_at FROM stock s JOIN pharmacies p ON p.id = s.pharmacy_id
    WHERE s.medicine_id = ? AND s.quantity > 0`).all(m.id).map(p => decoratePharmacy(p, c));
  offers.sort(c ? (a, b) => a.distance - b.distance : (a, b) => a.price - b.price);
  // o'xshash dorilar: bir xil ta'sir qiluvchi modda yoki bir guruh (kategoriyaning birinchi so'zi)
  const group = s => String(s || '').toLowerCase().split(/[\s(/]+/)[0];
  const ingr = String(m.active_ingredient || '').toLowerCase();
  const analogs = db.prepare('SELECT * FROM medicines WHERE id != ?').all(m.id)
    .map(o => {
      const oi = String(o.active_ingredient || '').toLowerCase();
      const same = ingr && oi && (oi.includes(ingr) || ingr.includes(oi));
      return { o, rank: same ? 2 : group(o.category) === group(m.category) ? 1 : 0 };
    })
    .filter(x => x.rank).sort((a, b) => b.rank - a.rank).slice(0, 6).map(x => listCard(x.o));
  const fav = req.user ? !!db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND medicine_id = ?').get(req.user.id, m.id) : false;
  const alert = req.user ? !!db.prepare('SELECT 1 FROM stock_alerts WHERE user_id = ? AND medicine_id = ?').get(req.user.id, m.id) : false;
  const others = c ? db.prepare("SELECT * FROM pharmacies WHERE source = 'osm' AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?")
      .all(c.lat - 0.15, c.lat + 0.15, c.lng - 0.2, c.lng + 0.2).map(p => decoratePharmacy(p, c)).sort((a, b) => a.distance - b.distance).slice(0, 6) : [];
  return { ...m, prescription: !!m.prescription, offers, analogs, favorite: fav, alert, others, avg_price: offersSummary(m.id).avg_price };
}));

// Dorixonalar: xaritaning ko'rinib turgan qismi (bbox) yoki foydalanuvchiga eng yaqinlari. Bazada ~2400 ta bo'lgani uchun cheklanadi.
app.get('/api/pharmacies', wrap(req => {
  const c = coords(req);
  const q = str(req.query.q, 60).toLowerCase();
  const bb = String(req.query.bbox || '').split(',').map(Number);
  const hasBox = bb.length === 4 && bb.every(Number.isFinite);
  const limit = Math.min(int(req.query.limit) || 300, 3000);
  let rows = db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM stock s WHERE s.pharmacy_id = p.id AND s.quantity > 0) AS medicines
    FROM pharmacies p ${hasBox ? 'WHERE p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?' : ''}`).all(...(hasBox ? [bb[0], bb[2], bb[1], bb[3]] : []));
  if (q) rows = rows.filter(p => (p.name + ' ' + p.district + ' ' + p.address).toLowerCase().includes(q));
  const center = c || (hasBox ? { lat: (bb[0] + bb[2]) / 2, lng: (bb[1] + bb[3]) / 2 } : { lat: 41.3111, lng: 69.2797 });
  rows.forEach(p => { p._d = distanceKm(center.lat, center.lng, p.lat, p.lng); });
  rows.sort((a, b) => a._d - b._d);
  return rows.slice(0, limit).map(({ _d, ...p }) => decoratePharmacy(p, c));
}));

app.get('/api/pharmacies/:id', wrap(req => {
  const p = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(int(req.params.id));
  if (!p) fail(404, 'Dorixona topilmadi');
  const stock = db.prepare(`SELECT m.id, m.name, m.category, m.form, s.price, s.quantity FROM stock s JOIN medicines m ON m.id = s.medicine_id
    WHERE s.pharmacy_id = ? ORDER BY m.name`).all(p.id);
  const estimates = p.source === 'osm' ? db.prepare(`SELECT m.id, m.name, m.category, m.form,
      CAST(ROUND(AVG(s.price) / 500.0) * 500 AS INTEGER) AS avg_price FROM medicines m LEFT JOIN stock s ON s.medicine_id = m.id
      GROUP BY m.id ORDER BY m.name`).all() : [];
  const reviews = db.prepare(`SELECT r.id, r.user_id, r.rating, r.text, r.created_at, u.name AS user_name FROM reviews r
    JOIN users u ON u.id = r.user_id WHERE r.pharmacy_id = ? ORDER BY r.id DESC LIMIT 50`).all(p.id)
    .map(r => ({ ...r, user_name: r.user_name.split(' ')[0], mine: r.user_id === req.user?.id, user_id: undefined }));
  return { ...decoratePharmacy(p, coords(req)), stock, estimates, review_list: reviews };
}));

app.get('/api/config', wrap(() => ({ bot_username: bot.username() })));

// dorilar mosligini tekshirish
app.post('/api/interactions', wrap(req => {
  const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(int).filter(Boolean))].slice(0, 10);
  const meds = ids.map(id => db.prepare('SELECT * FROM medicines WHERE id = ?').get(id)).filter(Boolean);
  return { medicines: meds.map(m => ({ id: m.id, name: m.name, category: m.category })), ...checkInteractions(meds) };
}));

// ---------- foydalanuvchi paneli ----------
app.get('/api/me/favorites', needUser, wrap(req =>
  db.prepare('SELECT m.* FROM favorites f JOIN medicines m ON m.id = f.medicine_id WHERE f.user_id = ?').all(req.user.id).map(listCard)));
app.post('/api/me/favorites/:id', needUser, wrap(req => {
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, medicine_id) VALUES (?,?)').run(req.user.id, int(req.params.id));
  return { ok: true };
}));
app.delete('/api/me/favorites/:id', needUser, wrap(req => {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND medicine_id = ?').run(req.user.id, int(req.params.id));
  return { ok: true };
}));

// "kelganda xabar bering" obunalari
app.get('/api/me/alerts', needUser, wrap(req =>
  db.prepare('SELECT m.* FROM stock_alerts a JOIN medicines m ON m.id = a.medicine_id WHERE a.user_id = ? ORDER BY a.created_at DESC').all(req.user.id).map(listCard)));
app.post('/api/me/alerts/:id', needUser, wrap(req => {
  if (!db.prepare('SELECT 1 FROM medicines WHERE id = ?').get(int(req.params.id))) fail(404, 'Dori topilmadi');
  db.prepare('INSERT OR IGNORE INTO stock_alerts (user_id, medicine_id) VALUES (?,?)').run(req.user.id, int(req.params.id));
  return { ok: true, telegram: !!req.user.telegram_chat_id };
}));
app.delete('/api/me/alerts/:id', needUser, wrap(req => {
  db.prepare('DELETE FROM stock_alerts WHERE user_id = ? AND medicine_id = ?').run(req.user.id, int(req.params.id));
  return { ok: true };
}));

// dorixonaga baho va sharh
app.post('/api/me/reviews', needUser, wrap(req => {
  const pid = int(req.body.pharmacy_id), rating = int(req.body.rating);
  if (!db.prepare('SELECT 1 FROM pharmacies WHERE id = ?').get(pid)) fail(404, 'Dorixona topilmadi');
  if (rating < 1 || rating > 5) fail(400, 'Bahoni tanlang (1–5 yulduz)');
  db.prepare(`INSERT INTO reviews (user_id, pharmacy_id, rating, text) VALUES (?,?,?,?)
    ON CONFLICT(user_id, pharmacy_id) DO UPDATE SET rating = excluded.rating, text = excluded.text, created_at = datetime('now','localtime')`)
    .run(req.user.id, pid, rating, str(req.body.text, 600));
  return { ok: true };
}));
app.delete('/api/me/reviews/:pharmacyId', needUser, wrap(req => {
  db.prepare('DELETE FROM reviews WHERE user_id = ? AND pharmacy_id = ?').run(req.user.id, int(req.params.pharmacyId));
  return { ok: true };
}));

const reservationsSql = `SELECT r.*, m.name AS medicine, p.name AS pharmacy, p.address, p.phone AS pharmacy_phone, p.lat, p.lng, u.name AS user_name, u.phone AS user_phone
  FROM reservations r JOIN medicines m ON m.id = r.medicine_id JOIN pharmacies p ON p.id = r.pharmacy_id JOIN users u ON u.id = r.user_id`;

app.get('/api/me/reservations', needUser, wrap(req =>
  db.prepare(reservationsSql + ' WHERE r.user_id = ? ORDER BY r.id DESC').all(req.user.id)));

app.post('/api/me/reservations', needUser, wrap(req => {
  const pid = int(req.body.pharmacy_id), mid = int(req.body.medicine_id), qty = Math.max(1, int(req.body.quantity) || 1);
  if (qty > 10) fail(400, "Bir martada ko'pi bilan 10 dona bron qilish mumkin");
  const s = db.prepare('SELECT * FROM stock WHERE pharmacy_id = ? AND medicine_id = ?').get(pid, mid);
  if (!s || s.quantity < qty) fail(400, 'Bu dorixonada yetarli miqdorda dori yo\'q');
  const active = db.prepare("SELECT COUNT(*) AS c FROM reservations WHERE user_id = ? AND status IN ('yangi','tayyor')").get(req.user.id).c;
  if (active >= 10) fail(400, "Faol bronlar soni 10 tadan oshmasligi kerak");
  db.prepare('UPDATE stock SET quantity = quantity - ? WHERE pharmacy_id = ? AND medicine_id = ?').run(qty, pid, mid);
  const r = db.prepare('INSERT INTO reservations (user_id, pharmacy_id, medicine_id, quantity, price, note) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, pid, mid, qty, s.price * qty, str(req.body.note, 300));
  const full = db.prepare(reservationsSql + ' WHERE r.id = ?').get(r.lastInsertRowid);
  bot.notifyAdmins(`🆕 Yangi bron #${full.id}\n💊 ${full.medicine} × ${qty}\n🏥 ${full.pharmacy}\n👤 ${full.user_name} (${full.user_phone})\n💰 ${full.price.toLocaleString('ru')} so'm`);
  bot.notifyUser(req.user.id, `✅ Bron qabul qilindi (#${full.id})\n💊 ${full.medicine} × ${qty}\n🏥 ${full.pharmacy}, ${full.address}\nDorixona tayyorlagach sizga xabar beramiz.`);
  return full;
}));

app.post('/api/me/reservations/:id/cancel', needUser, wrap(req => {
  const r = db.prepare('SELECT * FROM reservations WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
  if (!r) fail(404, 'Bron topilmadi');
  if (!['yangi', 'tayyor'].includes(r.status)) fail(400, 'Bu bronni bekor qilib bo\'lmaydi');
  cancelReservation(r);
  return { ok: true };
}));
function cancelReservation(r) {
  db.prepare("UPDATE reservations SET status = 'bekor' WHERE id = ?").run(r.id);
  db.prepare('UPDATE stock SET quantity = quantity + ? WHERE pharmacy_id = ? AND medicine_id = ?').run(r.quantity, r.pharmacy_id, r.medicine_id);
}

// ---------- buyurtmalar ----------
const ORDER_STATUSES = ['yangi', 'tasdiqlandi', 'tayyor', "yo'lda", 'yetkazildi', 'olib ketildi', 'bekor'];
const ordersSql = `SELECT o.*, p.name AS pharmacy, p.address AS pharmacy_address, p.phone AS pharmacy_phone, p.lat, p.lng,
  u.name AS user_name, u.phone AS user_phone FROM orders o JOIN pharmacies p ON p.id = o.pharmacy_id JOIN users u ON u.id = o.user_id`;
const orderOut = o => o && { ...o, items: JSON.parse(o.items), delivery: !!o.delivery };
const orderText = o => o.items.map(i => `💊 ${i.name} × ${i.quantity}`).join('\n');

app.get('/api/me/orders', needUser, wrap(req =>
  db.prepare(ordersSql + ' WHERE o.user_id = ? ORDER BY o.id DESC').all(req.user.id).map(orderOut)));

app.post('/api/me/orders', needUser, wrap(req => {
  const p = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(int(req.body.pharmacy_id));
  if (!p) fail(404, 'Dorixona topilmadi');
  const raw = Array.isArray(req.body.items) ? req.body.items : [];
  if (!raw.length) fail(400, "Savat bo'sh");
  if (raw.length > 20) fail(400, "Bir buyurtmada ko'pi bilan 20 xil dori bo'lishi mumkin");
  const delivery = !!req.body.delivery;
  if (delivery && !p.delivery) fail(400, "Bu dorixona yetkazib bermaydi — olib ketishni tanlang");
  const address = str(req.body.address, 300), phone = str(req.body.phone, 30) || req.user.phone;
  if (delivery && address.length < 5) fail(400, 'Yetkazish manzilini yozing');
  if (!/^\+?[0-9 ()-]{7,20}$/.test(phone)) fail(400, "Telefon raqam noto'g'ri");
  const active = db.prepare("SELECT COUNT(*) c FROM orders WHERE user_id = ? AND status IN ('yangi','tasdiqlandi','tayyor','yo''lda')").get(req.user.id).c;
  if (active >= 5) fail(400, "Faol buyurtmalar 5 tadan oshmasligi kerak");
  const items = [];
  const seen = new Set();
  for (const it of raw) {
    const mid = int(it.medicine_id), qty = int(it.quantity);
    if (seen.has(mid)) continue; seen.add(mid);
    if (qty < 1 || qty > 10) fail(400, "Har bir doridan 1 tadan 10 tagacha buyurtma qilish mumkin");
    const s = db.prepare('SELECT s.*, m.name, m.prescription FROM stock s JOIN medicines m ON m.id = s.medicine_id WHERE s.pharmacy_id = ? AND s.medicine_id = ?').get(p.id, mid);
    if (!s) fail(400, 'Bu dorixonada tanlangan dorilardan biri yo\'q');
    if (s.quantity < qty) fail(400, `${s.name}: dorixonada faqat ${s.quantity} dona bor`);
    items.push({ medicine_id: mid, name: s.name, quantity: qty, price: s.price, prescription: !!s.prescription });
  }
  const total = items.reduce((a, i) => a + i.price * i.quantity, 0);
  db.exec('BEGIN');
  try {
    for (const i of items) db.prepare('UPDATE stock SET quantity = quantity - ? WHERE pharmacy_id = ? AND medicine_id = ?').run(i.quantity, p.id, i.medicine_id);
    var id = db.prepare('INSERT INTO orders (user_id, pharmacy_id, items, total, delivery, address, phone, comment) VALUES (?,?,?,?,?,?,?,?)')
      .run(req.user.id, p.id, JSON.stringify(items), total, delivery ? 1 : 0, address, phone, str(req.body.comment, 300)).lastInsertRowid;
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  const o = orderOut(db.prepare(ordersSql + ' WHERE o.id = ?').get(id));
  bot.notifyAdmins(`🛒 Yangi buyurtma #${o.id}\n${orderText(o)}\n🏥 ${o.pharmacy}\n${o.delivery ? '🚚 Yetkazish: ' + o.address : '🏃 Olib ketadi'}\n👤 ${o.user_name} (${o.phone})\n💰 ${o.total.toLocaleString('ru')} so'm`);
  bot.notifyUser(req.user.id, `🛒 Buyurtma qabul qilindi (#${o.id})\n${orderText(o)}\n🏥 ${o.pharmacy}\n💰 ${o.total.toLocaleString('ru')} so'm\nDorixona tasdiqlagach xabar beramiz.`);
  return o;
}));

function cancelOrder(o) {
  db.prepare("UPDATE orders SET status = 'bekor' WHERE id = ?").run(o.id);
  for (const i of JSON.parse(o.items)) db.prepare('UPDATE stock SET quantity = quantity + ? WHERE pharmacy_id = ? AND medicine_id = ?').run(i.quantity, o.pharmacy_id, i.medicine_id);
}
app.post('/api/me/orders/:id/cancel', needUser, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
  if (!o) fail(404, 'Buyurtma topilmadi');
  if (!['yangi', 'tasdiqlandi'].includes(o.status)) fail(400, "Bu buyurtmani endi bekor qilib bo'lmaydi");
  cancelOrder(o);
  return { ok: true };
}));

app.get('/api/me/reminders', needUser, wrap(req =>
  db.prepare('SELECT * FROM reminders WHERE user_id = ? ORDER BY time').all(req.user.id)));
app.post('/api/me/reminders', needUser, wrap(req => {
  const name = str(req.body.medicine_name, 100), time = str(req.body.time, 5);
  if (!name) fail(400, 'Dori nomini kiriting');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail(400, "Vaqt noto'g'ri");
  const r = db.prepare('INSERT INTO reminders (user_id, medicine_name, time, note) VALUES (?,?,?,?)').run(req.user.id, name, time, str(req.body.note, 200));
  return db.prepare('SELECT * FROM reminders WHERE id = ?').get(r.lastInsertRowid);
}));
app.patch('/api/me/reminders/:id', needUser, wrap(req => {
  db.prepare('UPDATE reminders SET active = ? WHERE id = ? AND user_id = ?').run(req.body.active ? 1 : 0, int(req.params.id), req.user.id);
  return { ok: true };
}));
app.delete('/api/me/reminders/:id', needUser, wrap(req => {
  db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(int(req.params.id), req.user.id);
  return { ok: true };
}));

app.post('/api/me/telegram-code', needUser, wrap(req => {
  const code = String(crypto.randomInt(100000, 999999));
  db.prepare('UPDATE users SET link_code = ? WHERE id = ?').run(code, req.user.id);
  return { code, bot_username: bot.username() };
}));
app.post('/api/me/telegram-unlink', needUser, wrap(req => {
  db.prepare('UPDATE users SET telegram_chat_id = NULL WHERE id = ?').run(req.user.id);
  return { ok: true };
}));

app.patch('/api/me', needUser, wrap(req => {
  const name = str(req.body.name, 80);
  if (name.length >= 2) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);
  if (req.body.new_password) {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!verifyPassword(String(req.body.old_password || ''), u.password_hash)) fail(400, "Eski parol noto'g'ri");
    if (String(req.body.new_password).length < 6) fail(400, 'Yangi parol kamida 6 belgi');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(req.body.new_password)), req.user.id);
  }
  return publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
}));

// Hisobni butunlay o'chirish (Google Play talabi). Faol bron/buyurtmalar bekor qilinib, dorilar qoldiqqa qaytadi.
app.delete('/api/me', needUser, wrap(req => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(String(req.body.password || ''), u.password_hash)) fail(400, "Parol noto'g'ri");
  if (u.role === 'admin' && db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'admin'").get().c <= 1) fail(400, "Yagona adminni o'chirib bo'lmaydi");
  db.exec('BEGIN');
  try {
    for (const r of db.prepare("SELECT * FROM reservations WHERE user_id = ? AND status IN ('yangi','tayyor')").all(u.id)) cancelReservation(r);
    for (const o of db.prepare("SELECT * FROM orders WHERE user_id = ? AND status IN ('yangi','tasdiqlandi','tayyor','yo''lda')").all(u.id)) cancelOrder(o);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id); // qolgan hamma ma'lumot ON DELETE CASCADE bilan o'chadi
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { ok: true };
}));

// Android ilova (Play Market, TWA) sayt bilan bog'lanishi uchun. Barmoq izi Railway'da ANDROID_SHA256 sifatida beriladi.
app.get('/.well-known/assetlinks.json', (req, res) => {
  const prints = String(process.env.ANDROID_SHA256 || '').split(',').map(s => s.trim()).filter(Boolean);
  res.json(prints.length ? [{ relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: process.env.ANDROID_PACKAGE || 'uz.doritop.app', sha256_cert_fingerprints: prints } }] : []);
});
app.get(['/maxfiylik', '/privacy'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'privacy.html')));

// ---------- admin paneli ----------
const admin = express.Router();
admin.use(needUser, needAdmin);

admin.get('/stats', wrap(() => {
  const one = sql => db.prepare(sql).get().c;
  return {
    medicines: one('SELECT COUNT(*) c FROM medicines'),
    pharmacies: one('SELECT COUNT(*) c FROM pharmacies'),
    partner_pharmacies: one("SELECT COUNT(*) c FROM pharmacies WHERE source = 'partner'"),
    orders_new: one("SELECT COUNT(*) c FROM orders WHERE status = 'yangi'"),
    orders: one('SELECT COUNT(*) c FROM orders'),
    users: one("SELECT COUNT(*) c FROM users WHERE role = 'user'"),
    telegram_users: one('SELECT COUNT(*) c FROM users WHERE telegram_chat_id IS NOT NULL'),
    new_reservations: one("SELECT COUNT(*) c FROM reservations WHERE status = 'yangi'"),
    reservations: one('SELECT COUNT(*) c FROM reservations'),
    searches_today: one("SELECT COUNT(*) c FROM searches WHERE date(created_at) = date('now','localtime')"),
    low_stock: db.prepare(`SELECT m.name AS medicine, p.name AS pharmacy, s.quantity FROM stock s JOIN medicines m ON m.id = s.medicine_id
      JOIN pharmacies p ON p.id = s.pharmacy_id WHERE s.quantity < 5 ORDER BY s.quantity LIMIT 10`).all(),
    top_medicines: db.prepare('SELECT name, views FROM medicines ORDER BY views DESC LIMIT 5').all(),
    not_found: db.prepare(`SELECT query, COUNT(*) AS count FROM searches WHERE found = 0 GROUP BY lower(query) ORDER BY count DESC LIMIT 10`).all(),
    searches_by_day: db.prepare(`SELECT date(created_at) AS day, COUNT(*) AS count FROM searches
      WHERE created_at >= date('now','localtime','-6 days') GROUP BY day ORDER BY day`).all(),
    awaited: db.prepare(`SELECT m.name, COUNT(*) AS count FROM stock_alerts a JOIN medicines m ON m.id = a.medicine_id
      GROUP BY a.medicine_id ORDER BY count DESC LIMIT 10`).all(),
    reviews: one('SELECT COUNT(*) c FROM reviews'),
  };
}));

const MED_FIELDS = ['name', 'aliases', 'active_ingredient', 'category', 'form', 'manufacturer', 'purpose', 'usage', 'side_effects', 'contraindications'];
function medFromBody(body, old = {}) {
  const m = {};
  for (const f of MED_FIELDS) m[f] = str(body[f] ?? old[f]);
  m.prescription = body.prescription ? 1 : 0;
  m.image = body.image_data ? saveImage(body.image_data) || old.image || '' : (body.remove_image ? '' : old.image || '');
  if (m.name.length < 2) fail(400, 'Dori nomini kiriting');
  return m;
}
admin.get('/medicines', wrap(() => db.prepare('SELECT * FROM medicines ORDER BY name').all()));
admin.post('/medicines', wrap(req => {
  const m = medFromBody(req.body);
  const cols = Object.keys(m);
  const r = db.prepare(`INSERT INTO medicines (${cols}) VALUES (${cols.map(() => '?')})`).run(...Object.values(m));
  return db.prepare('SELECT * FROM medicines WHERE id = ?').get(r.lastInsertRowid);
}));
admin.put('/medicines/:id', wrap(req => {
  const old = db.prepare('SELECT * FROM medicines WHERE id = ?').get(int(req.params.id));
  if (!old) fail(404, 'Topilmadi');
  const m = medFromBody(req.body, old);
  db.prepare(`UPDATE medicines SET ${Object.keys(m).map(k => k + ' = ?')} WHERE id = ?`).run(...Object.values(m), old.id);
  return db.prepare('SELECT * FROM medicines WHERE id = ?').get(old.id);
}));
admin.delete('/medicines/:id', wrap(req => { db.prepare('DELETE FROM medicines WHERE id = ?').run(int(req.params.id)); return { ok: true }; }));

function phFromBody(b) {
  const p = {
    name: str(b.name, 100), address: str(b.address, 200), district: str(b.district, 60), phone: str(b.phone, 30),
    lat: parseFloat(b.lat), lng: parseFloat(b.lng), open_time: str(b.open_time, 5) || '08:00', close_time: str(b.close_time, 5) || '22:00',
    is24: b.is24 ? 1 : 0, delivery: b.delivery ? 1 : 0,
  };
  if (!p.name || !p.address) fail(400, 'Nomi va manzilini kiriting');
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) fail(400, 'Xaritadan joylashuvni belgilang');
  return p;
}
// Admin: ?type=osm — OpenStreetMap dorixonalari (qidiruv bilan, 300 tagacha), aks holda hamkorlar
// type: '' — hammasi, 'partner' — hamkorlar, 'osm' — boshqalar (OpenStreetMap)
admin.get('/pharmacies', wrap(req => {
  const type = ['partner', 'osm'].includes(req.query.type) ? req.query.type : '';
  const q = '%' + str(req.query.q, 60) + '%';
  return db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM stock s WHERE s.pharmacy_id = p.id) AS medicines FROM pharmacies p
    WHERE (? = '' OR p.source = ?) AND (p.name LIKE ? OR p.address LIKE ? OR p.district LIKE ?)
    ORDER BY (p.source = 'partner') DESC, name LIMIT 5000`).all(type, type, q, q, q);
}));
admin.get('/pharmacies/counts', wrap(() => db.prepare("SELECT COUNT(*) AS all_, SUM(source = 'partner') AS partner, SUM(source = 'osm') AS osm FROM pharmacies").get()));
admin.post('/pharmacies/:id/partner', wrap(req => {
  const r = db.prepare("UPDATE pharmacies SET source = 'partner' WHERE id = ?").run(int(req.params.id));
  if (!r.changes) fail(404, 'Dorixona topilmadi');
  return { ok: true };
}));
admin.post('/pharmacies', wrap(req => {
  const p = phFromBody(req.body), cols = Object.keys(p);
  const r = db.prepare(`INSERT INTO pharmacies (${cols}) VALUES (${cols.map(() => '?')})`).run(...Object.values(p));
  return db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(r.lastInsertRowid);
}));
admin.put('/pharmacies/:id', wrap(req => {
  if (!db.prepare('SELECT 1 FROM pharmacies WHERE id = ?').get(int(req.params.id))) fail(404, 'Dorixona topilmadi');
  const p = phFromBody(req.body);
  db.prepare(`UPDATE pharmacies SET ${Object.keys(p).map(k => k + ' = ?')} WHERE id = ?`).run(...Object.values(p), int(req.params.id));
  return db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(int(req.params.id));
}));
admin.delete('/pharmacies/:id', wrap(req => { db.prepare('DELETE FROM pharmacies WHERE id = ?').run(int(req.params.id)); return { ok: true }; }));

admin.get('/stock', wrap(req => db.prepare(`SELECT s.*, m.name AS medicine, p.name AS pharmacy FROM stock s
  JOIN medicines m ON m.id = s.medicine_id JOIN pharmacies p ON p.id = s.pharmacy_id
  WHERE (? = 0 OR s.pharmacy_id = ?) ORDER BY m.name`).all(int(req.query.pharmacy_id), int(req.query.pharmacy_id))));
admin.put('/stock', wrap(req => {
  const pid = int(req.body.pharmacy_id), mid = int(req.body.medicine_id), price = int(req.body.price), qty = Math.max(0, int(req.body.quantity));
  if (!pid || !mid) fail(400, 'Dorixona va dorini tanlang');
  if (!db.prepare('SELECT 1 FROM pharmacies WHERE id = ?').get(pid) || !db.prepare('SELECT 1 FROM medicines WHERE id = ?').get(mid)) fail(404, 'Dorixona yoki dori topilmadi');
  if (price <= 0) fail(400, 'Narxni kiriting');
  const before = db.prepare('SELECT quantity FROM stock WHERE pharmacy_id = ? AND medicine_id = ?').get(pid, mid);
  if (qty > 0 && !(before?.quantity > 0)) notifyArrival(pid, mid, price);
  db.prepare(`INSERT INTO stock (pharmacy_id, medicine_id, price, quantity, updated_at) VALUES (?,?,?,?, datetime('now','localtime'))
    ON CONFLICT(pharmacy_id, medicine_id) DO UPDATE SET price = excluded.price, quantity = excluded.quantity, updated_at = excluded.updated_at`)
    .run(pid, mid, price, qty);
  db.prepare("UPDATE pharmacies SET source = 'partner' WHERE id = ?").run(pid); // narx kiritilgan dorixona — hamkor
  return { ok: true };
}));
// Narxlar ro'yxatini bir yo'la yuklash: har qatorda "Dori nomi; narx; soni" (Excel'dan nusxa olsa ham bo'ladi — Tab ham ajratuvchi)
admin.post('/stock/import', wrap(req => {
  const pid = int(req.body.pharmacy_id);
  if (!db.prepare('SELECT 1 FROM pharmacies WHERE id = ?').get(pid)) fail(404, 'Dorixona topilmadi');
  const lines = String(req.body.text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 2000);
  if (!lines.length) fail(400, "Ro'yxat bo'sh");
  const up = db.prepare(`INSERT INTO stock (pharmacy_id, medicine_id, price, quantity, updated_at) VALUES (?,?,?,?, datetime('now','localtime'))
    ON CONFLICT(pharmacy_id, medicine_id) DO UPDATE SET price = excluded.price, quantity = excluded.quantity, updated_at = excluded.updated_at`);
  const before = db.prepare('SELECT quantity FROM stock WHERE pharmacy_id = ? AND medicine_id = ?');
  const saved = [], unknown = [];
  for (const line of lines) {
    const parts = line.split(/[;\t]|,(?=\s*\d)/).map(x => x.trim());
    const name = parts[0], price = parseInt(String(parts[1] || '').replace(/[^0-9]/g, ''), 10), qty = parts[2] != null && parts[2] !== '' ? parseInt(parts[2].replace(/[^0-9]/g, ''), 10) || 0 : 10;
    if (!name || !(price > 0)) { unknown.push(line); continue; }
    const m = searchMedicines(name, { limit: 1 })[0];
    if (!m || m.score < 0.8) { unknown.push(line); continue; }
    if (qty > 0 && !(before.get(pid, m.id)?.quantity > 0)) notifyArrival(pid, m.id, price);
    up.run(pid, m.id, price, qty);
    saved.push(`${name} → ${m.name}`);
  }
  if (saved.length) db.prepare("UPDATE pharmacies SET source = 'partner' WHERE id = ?").run(pid);
  return { saved, unknown };
}));
// dori dorixonaga kelganda — kutayotganlarga Telegram orqali xabar
function notifyArrival(pid, mid, price) {
  const subs = db.prepare('SELECT user_id FROM stock_alerts WHERE medicine_id = ?').all(mid);
  if (!subs.length) return;
  const m = db.prepare('SELECT name FROM medicines WHERE id = ?').get(mid);
  const p = db.prepare('SELECT name, address FROM pharmacies WHERE id = ?').get(pid);
  for (const s of subs) bot.notifyUser(s.user_id, `🔔 Siz kutgan dori keldi!\n💊 ${m.name} — ${price.toLocaleString('ru')} so'm\n🏥 ${p.name}, ${p.address}`);
  db.prepare('DELETE FROM stock_alerts WHERE medicine_id = ?').run(mid);
}

admin.delete('/stock', wrap(req => {
  db.prepare('DELETE FROM stock WHERE pharmacy_id = ? AND medicine_id = ?').run(int(req.query.pharmacy_id), int(req.query.medicine_id));
  return { ok: true };
}));

admin.get('/reservations', wrap(req => {
  const st = str(req.query.status, 20);
  return st ? db.prepare(reservationsSql + ' WHERE r.status = ? ORDER BY r.id DESC').all(st)
            : db.prepare(reservationsSql + ' ORDER BY r.id DESC LIMIT 200').all();
}));
const STATUS_TEXT = { tayyor: '✅ tayyor! Dorixonaga borib olishingiz mumkin.', 'olib ketildi': '📦 olib ketildi. Sog\'ayib keting!', bekor: '❌ dorixona tomonidan bekor qilindi.' };
admin.patch('/reservations/:id', wrap(req => {
  const r = db.prepare('SELECT * FROM reservations WHERE id = ?').get(int(req.params.id));
  if (!r) fail(404, 'Topilmadi');
  const status = str(req.body.status, 20);
  if (!['yangi', 'tayyor', 'olib ketildi', 'bekor'].includes(status)) fail(400, "Noto'g'ri holat");
  if (status === 'bekor' && r.status !== 'bekor') cancelReservation(r);
  else db.prepare('UPDATE reservations SET status = ? WHERE id = ?').run(status, r.id);
  const full = db.prepare(reservationsSql + ' WHERE r.id = ?').get(r.id);
  if (STATUS_TEXT[status]) bot.notifyUser(r.user_id, `Bron #${r.id} (${full.medicine}, ${full.pharmacy}) ${STATUS_TEXT[status]}`);
  return full;
}));

admin.get('/orders', wrap(req => {
  const st = str(req.query.status, 20);
  return (st ? db.prepare(ordersSql + ' WHERE o.status = ? ORDER BY o.id DESC').all(st) : db.prepare(ordersSql + ' ORDER BY o.id DESC LIMIT 200').all()).map(orderOut);
}));
const ORDER_TEXT = { tasdiqlandi: '✅ tasdiqlandi.', tayyor: '📦 tayyor — dorixonadan olib ketishingiz mumkin.', "yo'lda": '🚚 yo\'lda — kuryer tez orada yetkazadi.',
  yetkazildi: '🏠 yetkazildi. Sog\'ayib keting!', 'olib ketildi': '✔️ olib ketildi. Sog\'ayib keting!', bekor: '❌ bekor qilindi.' };
admin.patch('/orders/:id', wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(int(req.params.id));
  if (!o) fail(404, 'Topilmadi');
  const status = str(req.body.status, 20);
  if (!ORDER_STATUSES.includes(status)) fail(400, "Noto'g'ri holat");
  if (o.status === 'bekor') fail(400, 'Bekor qilingan buyurtmani o\'zgartirib bo\'lmaydi');
  if (status === 'bekor') cancelOrder(o); else db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, o.id);
  if (ORDER_TEXT[status]) bot.notifyUser(o.user_id, `Buyurtma #${o.id} ${ORDER_TEXT[status]}`);
  return orderOut(db.prepare(ordersSql + ' WHERE o.id = ?').get(o.id));
}));

admin.get('/users', wrap(() => db.prepare(`SELECT u.id, u.name, u.phone, u.role, u.created_at, u.telegram_chat_id IS NOT NULL AS telegram,
  (SELECT COUNT(*) FROM reservations r WHERE r.user_id = u.id) AS reservations FROM users u ORDER BY u.id DESC`).all()));
admin.patch('/users/:id', wrap(req => {
  const id = int(req.params.id);
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(id)) fail(404, 'Topilmadi');
  if (req.body.password !== undefined) {
    const pw = String(req.body.password);
    if (pw.length < 6) fail(400, "Parol kamida 6 ta belgidan iborat bo'lsin");
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(pw), id);
    if (id !== req.user.id) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  if (req.body.role !== undefined) {
    if (id === req.user.id) fail(400, "O'zingizning rolingizni o'zgartira olmaysiz");
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role === 'admin' ? 'admin' : 'user', id);
  }
  return { ok: true };
}));
admin.delete('/users/:id', wrap(req => {
  if (int(req.params.id) === req.user.id) fail(400, "O'zingizni o'chira olmaysiz");
  db.prepare('DELETE FROM users WHERE id = ?').run(int(req.params.id));
  return { ok: true };
}));
admin.get('/reviews', wrap(() => db.prepare(`SELECT r.*, u.name AS user_name, u.phone AS user_phone, p.name AS pharmacy FROM reviews r
  JOIN users u ON u.id = r.user_id JOIN pharmacies p ON p.id = r.pharmacy_id ORDER BY r.id DESC LIMIT 300`).all()));
admin.delete('/reviews/:id', wrap(req => { db.prepare('DELETE FROM reviews WHERE id = ?').run(int(req.params.id)); return { ok: true }; }));
admin.get('/searches', wrap(() => db.prepare('SELECT * FROM searches ORDER BY id DESC LIMIT 100').all()));
admin.post('/broadcast', wrap(req => {
  const text = str(req.body.text, 3500);
  if (!text) fail(400, 'Xabar matnini kiriting');
  if (!bot.enabled()) fail(400, 'Telegram bot ulanmagan (.env faylida BOT_TOKEN yo\'q)');
  const n = bot.broadcast(text);
  return { ok: true, sent: n };
}));
app.use('/api/admin', admin);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Topilmadi' }));

app.listen(PORT, () => {
  console.log(`\n💊 DoriTop ishga tushdi: http://localhost:${PORT}`);
  console.log(`🔐 Admin panel:        http://localhost:${PORT}/admin.html`);
  bot.start();
});

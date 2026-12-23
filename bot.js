// Telegram bot (kutubxonasiz, Telegram Bot API + long polling)
const { db } = require('./db');
const { searchMedicines, didYouMean } = require('./search');
const { nowHM, todayStr, isOpenNow, distanceKm } = require('./utils');
const openIcon = p => { const o = isOpenNow(p); return o == null ? '⚪' : o ? '🟢' : '🔴'; };
const hoursText = p => p.is24 ? '24/7' : p.open_time ? `${p.open_time}–${p.close_time}` : "ish vaqti noma'lum";

let TOKEN = '', API = '', botName = '', running = false, offset = 0;
const lastLocation = new Map(); // chatId -> {lat,lng}
const SITE = () => process.env.SITE_URL || `http://localhost:${process.env.PORT || 3000}`;

async function call(method, params = {}) {
  if (!TOKEN) return null;
  try {
    const res = await fetch(`${API}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!data.ok) console.error(`Telegram ${method}:`, data.description);
    return data.result;
  } catch (e) { console.error(`Telegram ${method} xato:`, e.message); return null; }
}
const send = (chat_id, text, extra = {}) => call('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const money = n => Number(n).toLocaleString('ru-RU').replace(/,/g, ' ') + " so'm";

const MAIN_KB = {
  keyboard: [
    [{ text: '🔍 Dori qidirish' }, { text: '📍 Yaqin dorixonalar', request_location: true }],
    [{ text: '📋 Bronlarim' }, { text: '⏰ Eslatmalar' }],
    [{ text: 'ℹ️ Yordam' }],
  ],
  resize_keyboard: true,
};

const userByChat = chatId => db.prepare('SELECT * FROM users WHERE telegram_chat_id = ?').get(String(chatId));

// ---------- javoblar ----------
function helpText() {
  return `💊 <b>DoriTop bot</b> — dorini tez topish yordamchisi\n\n` +
    `• Dori <b>nomini yozing</b> (lotin yoki kirill): <i>paratsetamol</i>, <i>нурофен</i>\n` +
    `• Yoki dori qutisining <b>rasmini yuboring</b> 📷\n` +
    `• Simptom yozsangiz ham bo'ladi: <i>bosh og'rig'i</i>, <i>allergiya</i>\n` +
    `• 📍 tugmasi — sizga eng yaqin dorixonalar\n\n` +
    `<b>Hisobni ulash:</b> saytda Kabinet → Telegram bo'limidan kodni oling va shu yerga yuboring.\n` +
    `<b>Eslatma qo'shish:</b> <code>/eslatma 08:30 Paratsetamol</code>\n\n` +
    `⚠️ Ma'lumotlar tanishish uchun. Dori ichishdan oldin shifokor bilan maslahatlashing.`;
}

async function sendSearch(chatId, text, source = 'bot') {
  const res = searchMedicines(text, { limit: 8, ocr: source === 'rasm' });
  db.prepare('INSERT INTO searches (query, source, found) VALUES (?,?,?)').run(String(text).slice(0, 120), source === 'rasm' ? 'bot-rasm' : 'bot', res.length);
  if (!res.length) {
    const dym = didYouMean(text);
    const kb = dym.length ? { reply_markup: { inline_keyboard: dym.map(m => [{ text: `💊 ${m.name}`, callback_data: `m:${m.id}` }]) } } : {};
    return send(chatId, `😔 "<b>${esc(String(text).slice(0, 60))}</b>" bo'yicha dori topilmadi.\n${dym.length ? 'Balki siz shulardan birini qidirgandirsiz:' : "Nomini boshqacha yozib ko'ring yoki qutining nomi aniq ko'ringan rasmini yuboring."}`, kb);
  }
  const rows = res.map(m => {
    const s = db.prepare('SELECT MIN(price) p FROM stock WHERE medicine_id = ? AND quantity > 0').get(m.id).p;
    return [{ text: `💊 ${m.name}${s ? ' — ' + money(s) + 'dan' : ' — mavjud emas'}`, callback_data: `m:${m.id}` }];
  });
  return send(chatId, `🔎 Topildi: <b>${res.length}</b> ta. Birini tanlang:`, { reply_markup: { inline_keyboard: rows } });
}

async function sendMedicine(chatId, id) {
  const m = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
  if (!m) return send(chatId, 'Dori topilmadi');
  db.prepare('UPDATE medicines SET views = views + 1 WHERE id = ?').run(id);
  const loc = lastLocation.get(chatId);
  let offers = db.prepare(`SELECT p.*, s.price, s.quantity FROM stock s JOIN pharmacies p ON p.id = s.pharmacy_id
    WHERE s.medicine_id = ? AND s.quantity > 0`).all(id);
  offers.forEach(o => { o.dist = loc ? distanceKm(loc.lat, loc.lng, o.lat, o.lng) : null; });
  offers.sort(loc ? (a, b) => a.dist - b.dist : (a, b) => a.price - b.price);
  offers = offers.slice(0, 5);

  let t = `💊 <b>${esc(m.name)}</b>\n<i>${esc(m.category)} · ${esc(m.form)}</i>\n`;
  if (m.prescription) t += `📄 <b>Retsept bilan beriladi</b>\n`;
  t += `\n🎯 <b>Nima uchun ichiladi:</b>\n${esc(m.purpose)}\n\n💡 <b>Qanday qabul qilinadi:</b>\n${esc(m.usage)}\n`;
  if (m.contraindications) t += `\n⛔️ <b>Mumkin emas:</b> ${esc(m.contraindications)}\n`;
  t += `\n🏥 <b>${loc ? 'Sizga eng yaqin' : 'Eng arzon'} dorixonalar:</b>\n`;
  if (!offers.length) t += `Hozircha hech bir dorixonada mavjud emas.\n`;
  offers.forEach((o, i) => {
    t += `${i + 1}. <b>${esc(o.name)}</b> — ${money(o.price)}\n    📍 ${esc(o.address)}${o.dist != null ? ` · ${o.dist.toFixed(1)} km` : ''} · ${isOpenNow(o) ? '🟢 ochiq' : '🔴 yopiq'}\n`;
  });
  if (!loc) t += `\n<i>📍 Joylashuvingizni yuborsangiz, eng yaqinlarini ko'rsataman.</i>`;
  t += `\n\n⚠️ <i>Shifokor bilan maslahatlashing.</i>`;
  const kb = offers.map(o => [{ text: `🗺 ${o.name} — xaritada`, callback_data: `p:${o.id}` }]);
  if (!offers.length) kb.push([{ text: '🔔 Kelganda xabar bering', callback_data: `al:${m.id}` }]);
  if (/^https:\/\//.test(SITE())) kb.push([{ text: '🌐 Saytda ochish / bron qilish', url: `${SITE()}/#/dori/${m.id}` }]);
  return send(chatId, t, { reply_markup: { inline_keyboard: kb } });
}

async function sendPharmacy(chatId, id) {
  const p = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(id);
  if (!p) return;
  await call('sendVenue', { chat_id: chatId, latitude: p.lat, longitude: p.lng, title: p.name, address: p.address });
  return send(chatId, `🏥 <b>${esc(p.name)}</b>\n📍 ${esc(p.address)}\n${p.phone ? `📞 ${esc(p.phone)}\n` : ''}🕒 ${hoursText(p)}${isOpenNow(p) == null ? '' : isOpenNow(p) ? ' · 🟢 hozir ochiq' : ' · 🔴 hozir yopiq'}${p.delivery ? '\n🚚 Yetkazib berish bor' : ''}`);
}

async function sendNearby(chatId, lat, lng) {
  lastLocation.set(chatId, { lat, lng });
  const list = db.prepare('SELECT * FROM pharmacies').all()
    .map(p => ({ ...p, dist: distanceKm(lat, lng, p.lat, p.lng) })).sort((a, b) => a.dist - b.dist).slice(0, 5);
  let t = `📍 <b>Sizga eng yaqin dorixonalar:</b>\n\n`;
  list.forEach((p, i) => { t += `${i + 1}. <b>${esc(p.name)}</b> — ${p.dist.toFixed(1)} km ${openIcon(p)}\n    ${esc(p.address)}\n`; });
  t += `\n🟢 ochiq · 🔴 yopiq · ⚪ ish vaqti noma'lum\nEndi dori nomini yozsangiz, narxlarni masofa bo'yicha saralab ko'rsataman.`;
  return send(chatId, t, { reply_markup: { inline_keyboard: list.map(p => [{ text: `🗺 ${p.name}`, callback_data: `p:${p.id}` }]) } });
}

async function sendReservations(chatId) {
  const u = userByChat(chatId);
  if (!u) return send(chatId, "🔗 Avval saytdagi hisobingizni ulang: Kabinet → Telegram → kodni shu yerga yuboring.");
  const rows = db.prepare(`SELECT r.*, m.name AS medicine, p.name AS pharmacy FROM reservations r JOIN medicines m ON m.id = r.medicine_id
    JOIN pharmacies p ON p.id = r.pharmacy_id WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 10`).all(u.id);
  if (!rows.length) return send(chatId, "Sizda hali bronlar yo'q. Saytda dorini topib, «Bron qilish» tugmasini bosing.");
  const icon = { yangi: '🕐', tayyor: '✅', 'olib ketildi': '📦', bekor: '❌' };
  return send(chatId, '📋 <b>Bronlaringiz:</b>\n\n' + rows.map(r =>
    `${icon[r.status] || ''} #${r.id} <b>${esc(r.medicine)}</b> × ${r.quantity}\n    ${esc(r.pharmacy)} · ${money(r.price)} · <i>${r.status}</i>`).join('\n'));
}

async function sendReminders(chatId) {
  const u = userByChat(chatId);
  if (!u) return send(chatId, "🔗 Eslatmalar uchun avval hisobingizni ulang (saytda Kabinet → Telegram).");
  const rows = db.prepare('SELECT * FROM reminders WHERE user_id = ? ORDER BY time').all(u.id);
  let t = '⏰ <b>Dori ichish eslatmalari:</b>\n\n';
  t += rows.length ? rows.map(r => `${r.active ? '🔔' : '🔕'} ${r.time} — ${esc(r.medicine_name)}${r.note ? ` (${esc(r.note)})` : ''}`).join('\n') : "Hali eslatma yo'q.";
  t += `\n\nQo'shish: <code>/eslatma 08:30 Paratsetamol</code>`;
  const kb = rows.map(r => [{ text: `🗑 ${r.time} ${r.medicine_name}`, callback_data: `rd:${r.id}` }]);
  return send(chatId, t, { reply_markup: { inline_keyboard: kb } });
}

// ---------- rasm orqali qidiruv (OCR) ----------
let worker = null;
async function ocr(buffer) {
  if (!worker) {
    const { createWorker } = require('tesseract.js');
    worker = await createWorker(['eng', 'rus']);
  }
  const { data } = await worker.recognize(buffer, { rotateAuto: true });
  return data.text || '';
}
async function handlePhoto(chatId, photos) {
  const ph = photos[photos.length - 1];
  await send(chatId, '📷 Rasm qabul qilindi, nomini o\'qiyapman...');
  call('sendChatAction', { chat_id: chatId, action: 'typing' });
  try {
    const file = await call('getFile', { file_id: ph.file_id });
    const res = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`);
    const text = await ocr(Buffer.from(await res.arrayBuffer()));
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return send(chatId, "😔 Rasmda yozuv topilmadi. Dori nomi aniq ko'ringan, yorug' rasm yuboring yoki nomini yozing.");
    return sendSearch(chatId, clean, 'rasm');
  } catch (e) {
    console.error('OCR xato:', e.message);
    return send(chatId, "Rasmni o'qishda xatolik. Iltimos, dori nomini yozib yuboring.");
  }
}

// ---------- xabarlarni qayta ishlash ----------
async function onMessage(msg) {
  const chatId = msg.chat.id;
  const text = (msg.text || '').trim();

  if (msg.location) return sendNearby(chatId, msg.location.latitude, msg.location.longitude);
  if (msg.photo) return handlePhoto(chatId, msg.photo);

  if (text === '/start' || text.startsWith('/start ')) {
    const code = text.split(' ')[1];
    if (code && /^\d{6}$/.test(code)) return linkAccount(chatId, code, msg.from);
    return send(chatId, `Assalomu alaykum, ${esc(msg.from.first_name || '')}! 👋\n\n` + helpText(), { reply_markup: MAIN_KB });
  }
  if (text === '/help' || text === 'ℹ️ Yordam') return send(chatId, helpText(), { reply_markup: MAIN_KB });
  if (text === '🔍 Dori qidirish') return send(chatId, '✍️ Dori nomini yozing yoki qutisining rasmini yuboring:');
  if (text === '📋 Bronlarim' || text === '/bronlar') return sendReservations(chatId);
  if (text === '⏰ Eslatmalar' || text === '/eslatmalar') return sendReminders(chatId);
  if (/^\d{6}$/.test(text)) return linkAccount(chatId, text, msg.from);

  const rem = /^\/eslatma\s+([01]?\d|2[0-3])[:.]([0-5]\d)\s+(.+)$/i.exec(text);
  if (rem) {
    const u = userByChat(chatId);
    if (!u) return send(chatId, '🔗 Avval hisobingizni ulang (saytda Kabinet → Telegram).');
    const time = `${rem[1].padStart(2, '0')}:${rem[2]}`;
    db.prepare('INSERT INTO reminders (user_id, medicine_name, time) VALUES (?,?,?)').run(u.id, rem[3].slice(0, 100), time);
    return send(chatId, `✅ Har kuni soat <b>${time}</b> da "<b>${esc(rem[3])}</b>" ichishni eslataman.`);
  }
  if (text.startsWith('/eslatma')) return send(chatId, 'Format: <code>/eslatma 08:30 Paratsetamol</code>');
  if (text.startsWith('/')) return send(chatId, helpText());
  if (text.length >= 2) return sendSearch(chatId, text);
}

function linkAccount(chatId, code, from) {
  const u = db.prepare('SELECT * FROM users WHERE link_code = ?').get(code);
  if (!u) return send(chatId, "❌ Kod noto'g'ri yoki eskirgan. Saytdan yangi kod oling.");
  db.prepare('UPDATE users SET telegram_chat_id = NULL WHERE telegram_chat_id = ?').run(String(chatId));
  db.prepare('UPDATE users SET telegram_chat_id = ?, link_code = NULL WHERE id = ?').run(String(chatId), u.id);
  return send(chatId, `✅ Hisob ulandi: <b>${esc(u.name)}</b>${u.role === 'admin' ? ' (admin)' : ''}\nEndi bronlar holati va eslatmalar shu yerga keladi.`, { reply_markup: MAIN_KB });
}

async function onCallback(q) {
  const chatId = q.message.chat.id, [type, id] = String(q.data).split(':');
  call('answerCallbackQuery', { callback_query_id: q.id });
  if (type === 'm') return sendMedicine(chatId, +id);
  if (type === 'p') return sendPharmacy(chatId, +id);
  if (type === 'al') {
    const u = userByChat(chatId);
    if (!u) return send(chatId, '🔗 Buning uchun avval hisobingizni ulang (saytda Kabinet → Telegram).');
    db.prepare('INSERT OR IGNORE INTO stock_alerts (user_id, medicine_id) VALUES (?,?)').run(u.id, +id);
    return send(chatId, '🔔 Yaxshi! Dori biror dorixonaga kelishi bilan shu yerga xabar yuboraman.');
  }
  if (type === 'rd') {
    const u = userByChat(chatId);
    if (u) db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(+id, u.id);
    return sendReminders(chatId);
  }
}

async function poll() {
  while (running) {
    const updates = await call('getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'callback_query'] });
    if (!updates) { await new Promise(r => setTimeout(r, 3000)); continue; }
    for (const u of updates) {
      offset = u.update_id + 1;
      try {
        if (u.message) await onMessage(u.message);
        else if (u.callback_query) await onCallback(u.callback_query);
      } catch (e) { console.error('Bot xato:', e); }
    }
  }
}

// ---------- dori ichish eslatmalari (har 20 soniyada tekshiradi) ----------
function reminderLoop() {
  setInterval(() => {
    const t = nowHM(), today = todayStr();
    const due = db.prepare(`SELECT r.*, u.telegram_chat_id FROM reminders r JOIN users u ON u.id = r.user_id
      WHERE r.active = 1 AND r.time = ? AND r.last_sent != ? AND u.telegram_chat_id IS NOT NULL`).all(t, today);
    for (const r of due) {
      db.prepare('UPDATE reminders SET last_sent = ? WHERE id = ?').run(today, r.id);
      send(r.telegram_chat_id, `⏰ <b>Dori ichish vaqti!</b>\n💊 ${esc(r.medicine_name)}${r.note ? `\n📝 ${esc(r.note)}` : ''}\n\nSog'ligingiz yaxshi bo'lsin! 🌿`);
    }
  }, 20000);
}

// ---------- tashqi funksiyalar ----------
async function start() {
  TOKEN = process.env.BOT_TOKEN || '';
  if (!TOKEN) { console.log("🤖 Telegram bot o'chiq (.env faylida BOT_TOKEN yo'q)"); return; }
  API = `https://api.telegram.org/bot${TOKEN}`;
  const me = await call('getMe');
  if (!me) { console.log("🤖 Telegram bot ulanmadi: tokenni tekshiring"); TOKEN = ''; return; }
  botName = me.username;
  await call('setMyCommands', { commands: [
    { command: 'start', description: 'Boshlash' }, { command: 'bronlar', description: 'Bronlarim' },
    { command: 'eslatmalar', description: 'Dori eslatmalari' }, { command: 'help', description: 'Yordam' },
  ] });
  running = true;
  console.log(`🤖 Telegram bot ishlayapti: https://t.me/${botName}`);
  poll();
  reminderLoop();
}
function notifyUser(userId, text) {
  const u = db.prepare('SELECT telegram_chat_id FROM users WHERE id = ?').get(userId);
  if (u?.telegram_chat_id) send(u.telegram_chat_id, esc(text));
}
function notifyAdmins(text) {
  const chats = db.prepare("SELECT telegram_chat_id FROM users WHERE role = 'admin' AND telegram_chat_id IS NOT NULL").all().map(r => r.telegram_chat_id);
  if (process.env.ADMIN_CHAT_ID) chats.push(process.env.ADMIN_CHAT_ID);
  [...new Set(chats)].forEach(c => send(c, esc(text)));
}
function broadcast(text) {
  const chats = db.prepare('SELECT telegram_chat_id FROM users WHERE telegram_chat_id IS NOT NULL').all();
  chats.forEach((r, i) => setTimeout(() => send(r.telegram_chat_id, `📢 ${esc(text)}`), i * 50));
  return chats.length;
}

module.exports = { start, notifyUser, notifyAdmins, broadcast, enabled: () => !!TOKEN, username: () => botName };

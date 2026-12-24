// Ma'lumotlar bazasi: Node.js ichidagi SQLite (qo'shimcha o'rnatish shart emas)
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const crypto = require('crypto');

// DATA_DIR — serverda doimiy saqlanadigan papka (masalan Railway/Render disk). Bo'lmasa loyiha papkasi
const fs = require('fs');
const DATA_DIR = process.env.DATA_DIR || __dirname;
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'dorixona.db'));
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  telegram_chat_id TEXT,
  link_code TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS medicines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  aliases TEXT DEFAULT '',
  active_ingredient TEXT DEFAULT '',
  category TEXT DEFAULT '',
  form TEXT DEFAULT '',
  manufacturer TEXT DEFAULT '',
  purpose TEXT DEFAULT '',
  usage TEXT DEFAULT '',
  side_effects TEXT DEFAULT '',
  contraindications TEXT DEFAULT '',
  prescription INTEGER DEFAULT 0,
  image TEXT DEFAULT '',
  views INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pharmacies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  district TEXT DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  phone TEXT DEFAULT '',
  open_time TEXT DEFAULT '08:00',
  close_time TEXT DEFAULT '22:00',
  is24 INTEGER DEFAULT 0,
  delivery INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS stock (
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  price INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (pharmacy_id, medicine_id)
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  price INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'yangi',
  note TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, medicine_id)
);
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  time TEXT NOT NULL,
  note TEXT DEFAULT '',
  active INTEGER DEFAULT 1,
  last_sent TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  query TEXT NOT NULL,
  source TEXT DEFAULT 'sayt',
  found INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  text TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE (user_id, pharmacy_id)
);
CREATE TABLE IF NOT EXISTS stock_alerts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, medicine_id)
);
`);

// ---------- Parol ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

// ---------- Boshlang'ich (demo) ma'lumotlar ----------
function seed() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM medicines').get().c;
  if (count > 0) return;

  const meds = [
    ['Paratsetamol', 'paracetamol, парацетамол, panadol, efferalgan', 'Paratsetamol', "Og'riq qoldiruvchi va isitma tushiruvchi", 'Tabletka 500 mg', 'Turli ishlab chiqaruvchilar',
      "Isitmani tushirish, bosh og'rig'i, tish og'rig'i, mushak og'rig'i va shamollashdagi yengil-o'rta og'riqlarda qo'llaniladi.",
      "Kattalar: 1 tabletkadan kuniga 3–4 marta, dozalar orasida kamida 4 soat. Sutkasiga 4 g (8 tabletka) dan oshirmang.",
      "Kam hollarda allergik toshma, ko'ngil aynishi. Ortiqcha dozada jigarga zarar.",
      "Og'ir jigar va buyrak kasalliklari, alkogolizm, preparatga allergiya.", 0],
    ['Ibuprofen', 'нурофен, ибупрофен, nurofen, ibuprofen', 'Ibuprofen', "Yallig'lanishga qarshi (NYaQV)", 'Tabletka 200/400 mg', 'Turli ishlab chiqaruvchilar',
      "Og'riq, isitma va yallig'lanishni kamaytiradi: bosh, tish, bo'g'im, mushak og'rig'i, hayz og'rig'i.",
      "Kattalar: 200–400 mg dan kuniga 3–4 marta, ovqatdan keyin. Sutkasiga 1200 mg dan oshirmang (shifokorsiz).",
      "Oshqozon og'rig'i, ko'ngil aynishi, bosh aylanishi.",
      "Oshqozon yarasi, qon ketishi, homiladorlikning 3-trimestri, og'ir yurak yetishmovchiligi.", 0],
    ['Sitramon', 'цитрамон, citramon, sitramon p', 'Atsetilsalitsil kislota + paratsetamol + kofein', "Og'riq qoldiruvchi", 'Tabletka', 'Turli ishlab chiqaruvchilar',
      "Bosh og'rig'i, migren, tish og'rig'i va yengil isitmada qo'llaniladi.",
      "1 tabletkadan kuniga 2–3 marta, ovqatdan keyin. Ketma-ket 5 kundan ortiq ichmang.",
      "Oshqozon bezovtaligi, yurak urishining tezlashishi, uyqusizlik.",
      "Oshqozon yarasi, 15 yoshgacha bolalar, homiladorlik, yuqori qon bosimi.", 0],
    ['No-shpa', 'но-шпа, ношпа, drotaverin, дротаверин, no-spa', 'Drotaverin', 'Spazmolitik', 'Tabletka 40 mg', 'Turli ishlab chiqaruvchilar',
      "Silliq mushaklar spazmini bo'shatadi: oshqozon-ichak, siydik yo'llari spazmlari, hayz og'rig'i.",
      "Kattalar: 1–2 tabletkadan kuniga 2–3 marta. Sutkasiga 240 mg dan oshirmang.",
      "Bosh aylanishi, yurak urishi, qon bosimining pasayishi.",
      "Og'ir jigar, buyrak, yurak yetishmovchiligi; 6 yoshgacha bolalar.", 0],
    ['Analgin', 'анальгин, metamizol, метамизол', 'Metamizol natriy', "Og'riq qoldiruvchi", 'Tabletka 500 mg', 'Turli ishlab chiqaruvchilar',
      "Kuchli og'riq va yuqori isitmada qisqa muddat qo'llaniladi.",
      "1 tabletkadan kuniga 2–3 marta. Uzoq muddat ichish tavsiya etilmaydi.",
      "Qondagi oq tanachalarning kamayishi (xavfli), allergiya.",
      "Qon kasalliklari, buyrak/jigar yetishmovchiligi, homiladorlik.", 0],
    ['Aspirin', 'аспирин, ацетилсалициловая кислота, aspirin cardio', 'Atsetilsalitsil kislota', "Og'riq qoldiruvchi / qon suyultiruvchi", 'Tabletka 100/500 mg', 'Turli ishlab chiqaruvchilar',
      "500 mg — og'riq va isitmada; 100 mg (Kardio) — shifokor tavsiyasi bilan infarkt va insultning oldini olishda.",
      "Og'riqda: 500 mg kuniga 3 martagacha ovqatdan keyin. Kardio dozani faqat shifokor belgilaydi.",
      "Oshqozon bezovtaligi, qon ketish xavfi.",
      "Oshqozon yarasi, qon ivishi buzilishi, 15 yoshgacha bolalar, astma.", 0],
    ['Amoksitsillin', 'амоксициллин, amoxicillin, flemoxin, флемоксин', 'Amoksitsillin', 'Antibiotik (penitsillinlar)', 'Kapsula 500 mg', 'Turli ishlab chiqaruvchilar',
      "Bakterial infeksiyalar: angina, otit, sinusit, bronxit, siydik yo'llari infeksiyasi. Virusga (gripp, ORVI) TA'SIR QILMAYDI.",
      "Faqat shifokor buyurgan doza va muddatda. Odatda 500 mg dan kuniga 3 marta. Kursni oxirigacha tugating.",
      "Diareya, toshma, ko'ngil aynishi.",
      "Penitsillinga allergiya, infeksion mononukleoz.", 1],
    ['Azitromitsin', 'азитромицин, azithromycin, sumamed, сумамед', 'Azitromitsin', 'Antibiotik (makrolidlar)', 'Kapsula/tabletka 500 mg', 'Turli ishlab chiqaruvchilar',
      "Nafas yo'llari, LOR a'zolari, teri va siydik yo'llarining bakterial infeksiyalari.",
      "Odatda 500 mg kuniga 1 marta, 3 kun. Faqat shifokor buyurishi bilan.",
      "Diareya, qorin og'rig'i, ko'ngil aynishi.",
      "Makrolidlarga allergiya, og'ir jigar kasalligi.", 1],
    ['Loratadin', 'лоратадин, loratadine, klaritin, кларитин', 'Loratadin', 'Allergiyaga qarshi', 'Tabletka 10 mg', 'Turli ishlab chiqaruvchilar',
      "Allergik rinit (burun oqishi, aksirish), ko'z qichishi, eshakemi va teri qichishida.",
      "Kattalar va 12 yoshdan katta bolalar: 1 tabletka kuniga 1 marta.",
      "Kam hollarda bosh og'rig'i, og'iz qurishi, holsizlik.",
      "2 yoshgacha bolalar, emizish davri, preparatga allergiya.", 0],
    ['Suprastin', 'супрастин, xloropiramin, хлоропирамин', 'Xloropiramin', 'Allergiyaga qarshi', 'Tabletka 25 mg', 'Turli ishlab chiqaruvchilar',
      "Eshakemi, allergik rinit, hasharot chaqishi, qichishish va boshqa allergik reaksiyalarda.",
      "Kattalar: 1 tabletkadan kuniga 3–4 marta ovqat paytida.",
      "Uyquchanlik, holsizlik (transport boshqarmang), og'iz qurishi.",
      "Glaukoma, prostata adenomasi, homiladorlik, emizish.", 0],
    ['Omeprazol', 'омепразол, omeprazole, omez, омез', 'Omeprazol', 'Oshqozon kislotaligini kamaytiruvchi', 'Kapsula 20 mg', 'Turli ishlab chiqaruvchilar',
      "Jig'ildon qaynashi, gastrit, oshqozon va 12 barmoqli ichak yarasi, reflyuksda.",
      "20 mg kuniga 1 marta ertalab ovqatdan oldin. Muddatini shifokor belgilaydi.",
      "Bosh og'rig'i, qorin dam bo'lishi, ich qotishi yoki diareya.",
      "Preparatga allergiya, bolalar (shifokorsiz).", 0],
    ['Mezim forte', 'мезим, mezim, pankreatin, панкреатин, kreon, креон', 'Pankreatin', 'Hazm qilishni yaxshilovchi ferment', 'Tabletka', 'Turli ishlab chiqaruvchilar',
      "Ovqat hazm qilish buzilishi, og'ir ovqatdan keyin og'irlik, me'da osti bezi fermentlari yetishmovchiligida.",
      "1–2 tabletka ovqat paytida, chaynamasdan suv bilan.",
      "Kam hollarda ko'ngil aynishi, qorin noqulayligi.",
      "O'tkir pankreatit, preparatga allergiya.", 0],
    ['Smekta', 'смекта, smecta, diosmektit, диосмектит', 'Diosmektit', 'Diareyaga qarshi (sorbent)', 'Kukun, paket', 'Turli ishlab chiqaruvchilar',
      "O'tkir va surunkali diareya, ich ketishi, zaharlanish, qorin dam bo'lishida.",
      "Kattalar: 1 paketdan kuniga 3 marta, yarim stakan suvda eritib. Boshqa dorilardan 1–2 soat farq bilan.",
      "Ich qotishi.",
      "Ichak tutilishi, preparatga allergiya.", 0],
    ["Faollashtirilgan ko'mir", 'активированный уголь, aktivlangan komir, ugol, уголь', "Faollashtirilgan ko'mir", 'Sorbent', 'Tabletka 250 mg', 'Turli ishlab chiqaruvchilar',
      "Ovqatdan zaharlanish, qorin dam bo'lishi, diareya; zaharli moddalarni bog'lab chiqaradi.",
      "Har 10 kg vaznga 1 tabletka hisobida (masalan 70 kg — 7 tabletka) kuniga 3–4 marta.",
      "Ich qotishi, najas qora rangga kirishi (zararsiz).",
      "Oshqozon-ichakdan qon ketishi, oshqozon yarasi.", 0],
    ['Ambroksol', 'амброксол, ambroxol, lazolvan, лазолван, ambrobene', 'Ambroksol', "Balg'am ko'chiruvchi", 'Tabletka 30 mg / sirop', 'Turli ishlab chiqaruvchilar',
      "Quyuq balg'amli yo'tal, bronxit, pnevmoniyada balg'amni suyultirib, chiqarishni osonlashtiradi.",
      "Kattalar: 30 mg dan kuniga 3 marta, ovqatdan keyin, ko'p suyuqlik bilan.",
      "Ko'ngil aynishi, oshqozon noqulayligi.",
      "Homiladorlikning 1-trimestri, oshqozon yarasi.", 0],
    ['Askorbin kislota (Vitamin C)', 'витамин с, аскорбиновая кислота, vitamin c, askorbinka', 'Askorbin kislota', 'Vitamin', 'Draje / tabletka', 'Turli ishlab chiqaruvchilar',
      "C vitamini yetishmovchiligi, immunitetni qo'llab-quvvatlash, shamollash davrida.",
      "Kattalar: 50–100 mg kuniga (profilaktika). Ko'p dozani shifokor bilan kelishing.",
      "Ko'p dozada oshqozon bezovtaligi, buyrak toshi xavfi.",
      "Buyrak toshi, preparatga allergiya.", 0],
    ['Validol', 'валидол, validol', 'Mentol (izovalerian kislota mentil efiri)', 'Tinchlantiruvchi, tomir kengaytiruvchi', 'Tabletka 60 mg', 'Turli ishlab chiqaruvchilar',
      "Yengil yurak sanchig'i (stenokardiya emas!), asabiylashish, dengiz kasalligida.",
      "1 tabletkani til ostiga qo'yib, to'liq erib ketguncha ushlang. Kuniga 2–3 marta.",
      "Ko'ngil aynishi, ko'z yoshlanishi, bosh aylanishi.",
      "Qon bosimi juda past bo'lsa. Kuchli yurak og'rig'ida darhol 103 ga qo'ng'iroq qiling!", 0],
    ['Korvalol', 'корвалол, corvalol, valokordin, валокордин', 'Fenobarbital + valeriana efiri + yalpiz moyi', 'Tinchlantiruvchi', 'Tomchi', 'Turli ishlab chiqaruvchilar',
      "Asabiylashish, uyqu buzilishi, yurak urishining tezlashishi (asabiy sabab bilan).",
      "15–30 tomchi oz miqdor suvda, kuniga 2–3 marta.",
      "Uyquchanlik, bosh aylanishi; uzoq ichilsa o'rganib qolish.",
      "Homiladorlik, emizish, og'ir jigar/buyrak kasalligi. Transport boshqarmang.", 0],
    ['Enalapril', 'эналаприл, enalapril, enap, энап, renitek', 'Enalapril', 'Qon bosimini tushiruvchi', 'Tabletka 5/10/20 mg', 'Turli ishlab chiqaruvchilar',
      "Arterial gipertenziya (yuqori qon bosimi) va yurak yetishmovchiligida.",
      "Dozani faqat shifokor belgilaydi; odatda kuniga 1–2 marta, har kuni bir vaqtda.",
      "Quruq yo'tal, bosh aylanishi, holsizlik.",
      "Homiladorlik, angionevrotik shish tarixi.", 1],
    ['Metformin', 'метформин, metformin, glyukofaj, глюкофаж, siofor, сиофор', 'Metformin', 'Qand miqdorini tushiruvchi', 'Tabletka 500/850/1000 mg', 'Turli ishlab chiqaruvchilar',
      "2-tip qandli diabetda qondagi qand miqdorini nazorat qilish uchun.",
      "Shifokor belgilaydi; odatda 500 mg dan kuniga 1–2 marta ovqat paytida.",
      "Ko'ngil aynishi, diareya, og'izda metall ta'mi.",
      "Buyrak yetishmovchiligi, ketoatsidoz, alkogolizm.", 1],
    ['Linex', 'линекс, linex, probiotik, пробиотик', 'Laktobakteriyalar va bifidobakteriyalar', 'Probiotik', 'Kapsula', 'Turli ishlab chiqaruvchilar',
      "Antibiotikdan keyingi ichak mikroflorasi buzilishi, diareya, qorin dam bo'lishida.",
      "Kattalar: 2 kapsuladan kuniga 3 marta ovqatdan keyin.",
      "Juda kam hollarda allergiya.",
      "Sut mahsulotlariga allergiya.", 0],
    ['Seftriakson', 'цефтриаксон, ceftriaxone, ceftriakson', 'Seftriakson', 'Antibiotik (sefalosporinlar)', "Ukol uchun kukun 1 g", 'Turli ishlab chiqaruvchilar',
      "Og'ir bakterial infeksiyalar: pnevmoniya, meningit, siydik yo'llari infeksiyasi.",
      "Faqat shifokor buyurishi va nazorati ostida, ukol shaklida.",
      "Ukol joyida og'riq, diareya, allergiya.",
      "Sefalosporin va penitsillinga allergiya.", 1],
    ['Ketonal', 'кетонал, ketonal, ketoprofen, кетопрофен', 'Ketoprofen', "Yallig'lanishga qarshi (NYaQV)", 'Kapsula 50 mg / gel', 'Turli ishlab chiqaruvchilar',
      "Bo'g'im, mushak, bel og'rig'i, shikastlanishlar, tish og'rig'ida.",
      "1 kapsuladan kuniga 2–3 marta ovqatdan keyin; gel — og'riq joyiga kuniga 2 marta.",
      "Oshqozon og'rig'i, ko'ngil aynishi.",
      "Oshqozon yarasi, homiladorlik, 15 yoshgacha bolalar.", 0],
    ['Aqua Maris', 'аква марис, aqua maris, akvamaris, dengiz suvi', "Dengiz suvi", 'Burun uchun vosita', 'Burun spreyi', 'Turli ishlab chiqaruvchilar',
      "Burunni tozalash va namlash: tumov, sinusit, allergik rinit, quruq havo.",
      "Har bir burun teshigiga 2 marta purkash, kuniga 4–6 marta.",
      "Deyarli kuzatilmaydi.",
      "Preparatga allergiya.", 0],
    ['Ksilometazolin', 'ксилометазолин, xylometazoline, galazolin, галазолин, otrivin, отривин', 'Ksilometazolin', 'Burun tomirlarini toraytiruvchi', 'Burun tomchisi 0.1%', 'Turli ishlab chiqaruvchilar',
      "Tumovda burun bitishini tez yo'qotadi (rinit, sinusit).",
      "Har bir burun teshigiga 1 purkash kuniga 2–3 marta. 5–7 kundan ortiq ishlatmang!",
      "Burun qurishi, uzoq ishlatilsa o'rganib qolish.",
      "Atrofik rinit, glaukoma, 2 yoshgacha bolalar (0.1%).", 0],
  ];

  const insM = db.prepare(`INSERT INTO medicines (name, aliases, active_ingredient, category, form, manufacturer, purpose, usage, side_effects, contraindications, prescription)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  for (const m of meds) insM.run(...m);

  // DEMO dorixonalar (Toshkent bo'ylab, nomlar o'ylab topilgan)
  const pharms = [
    ['Shifo Dorixona', "Amir Temur ko'chasi, 15", 'Yunusobod', 41.3412, 69.2845, '+998 71 200 11 01', '00:00', '23:59', 1, 1],
    ['Salomatlik Plus', 'Chilonzor 9-kvartal, 21', 'Chilonzor', 41.2856, 69.2034, '+998 71 200 11 02', '08:00', '22:00', 0, 1],
    ['Malham Dorixonasi', "Bobur ko'chasi, 4", 'Yakkasaroy', 41.2914, 69.2611, '+998 71 200 11 03', '08:00', '21:00', 0, 0],
    ['Darmon Farm', "Mustaqillik shoh ko'chasi, 59", "Mirzo Ulug'bek", 41.3246, 69.3297, '+998 71 200 11 04', '00:00', '23:59', 1, 1],
    ['Hayot Dorixona', "Farg'ona yo'li, 32", 'Yashnobod', 41.2910, 69.3376, '+998 71 200 11 05', '09:00', '20:00', 0, 0],
    ["Sog'lom Oila", "Qatortol ko'chasi, 12", 'Chilonzor', 41.2742, 69.2212, '+998 71 200 11 06', '08:00', '23:00', 0, 1],
    ['Navbahor Farm', "Beruniy ko'chasi, 41", 'Olmazor', 41.3445, 69.2128, '+998 71 200 11 07', '08:00', '22:00', 0, 0],
    ['Doka Dorixona', 'Sergeli 6-mavze, 8', 'Sergeli', 41.2268, 69.2195, '+998 71 200 11 08', '00:00', '23:59', 1, 0],
  ];
  const insP = db.prepare(`INSERT INTO pharmacies (name, address, district, lat, lng, phone, open_time, close_time, is24, delivery) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  for (const p of pharms) insP.run(...p);

  // Narxlar: har dorining asosiy narxi + dorixonaga qarab farq
  const basePrice = [4500, 9000, 6000, 28000, 5000, 12000, 18000, 35000, 8000, 32000, 15000, 42000, 38000, 3500, 16000, 7000, 4000, 14000, 11000, 22000, 65000, 9500, 48000, 52000, 19000];
  const insS = db.prepare('INSERT INTO stock (pharmacy_id, medicine_id, price, quantity) VALUES (?,?,?,?)');
  const medIds = db.prepare('SELECT id FROM medicines ORDER BY id').all().map(r => r.id);
  const phIds = db.prepare("SELECT id FROM pharmacies WHERE source = 'partner' ORDER BY id").all().map(r => r.id);
  let seedN = 7;
  const rnd = () => { seedN = (seedN * 9301 + 49297) % 233280; return seedN / 233280; };
  medIds.forEach((mid, i) => {
    phIds.forEach(pid => {
      if (rnd() < 0.72) {
        const price = Math.round((basePrice[i] || 10000) * (0.88 + rnd() * 0.3) / 500) * 500;
        insS.run(pid, mid, price, Math.floor(rnd() * 60));
      }
    });
  });

  // Admin hisob
  const adminPhone = process.env.ADMIN_PHONE || '+998900000000';
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  db.prepare("INSERT INTO users (name, phone, password_hash, role) VALUES (?,?,?, 'admin')")
    .run('Administrator', adminPhone, hashPassword(adminPass));
  console.log(`✅ Demo ma'lumotlar qo'shildi. Admin: ${adminPhone}${process.env.ADMIN_PASSWORD ? '' : ' / admin123'}`);
}
// Migratsiya: dorixona manbai (hamkor yoki OpenStreetMap)
for (const sql of ["ALTER TABLE pharmacies ADD COLUMN source TEXT DEFAULT 'partner'", 'ALTER TABLE pharmacies ADD COLUMN osm_id TEXT']) {
  try { db.exec(sql); } catch { /* ustun allaqachon bor */ }
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_pharm_osm ON pharmacies(osm_id) WHERE osm_id IS NOT NULL');
// Buyurtmalar: bitta dorixonadan bir nechta dori, olib ketish yoki yetkazib berish
db.exec(`CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  items TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  delivery INTEGER NOT NULL DEFAULT 0,
  address TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  comment TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'yangi',
  created_at TEXT DEFAULT (datetime('now','localtime'))
)`);
seed();

// Keyinroq qo'shilgan dorilar: bazada nomi bo'lmasa qo'shiladi (eski bazalar ham yangilanadi)
function addMissingMedicines() {
  const extra = [
    ['Vizin', 'визин, visine, tetrizolin, тетризолин', 'Tetrizolin', "Ko'z tomchisi", "Ko'z tomchisi 0.05%",
      "Ko'z qizarishi va shishini tez kamaytiradi: allergiya, charchoq, chang, tutun yoki kompyuterdan keyin.",
      "Har bir ko'zga 1–2 tomchidan kuniga 2–3 marta. 4 kundan ortiq ishlatmang.",
      "Ko'zda achishish, qorachiq kengayishi; uzoq ishlatilsa qizarish qaytadi.",
      "Yopiq burchakli glaukoma, 2 yoshgacha bolalar, preparatga allergiya.", 0, 18000],
    ["Sun'iy ko'z yoshi (gialuronat)", "хилокомод, hilo-komod, искусственная слеза, artelak, артелак, gialuron, oftagel, ko'z namlovchi", 'Natriy gialuronat', "Ko'z tomchisi", "Ko'z tomchisi 0.1%",
      "Ko'z qurishi, kompyuterda uzoq ishlash, kontakt linza taqish va quruq havoda ko'zni namlaydi, achishish va qumdek his qilishni kamaytiradi.",
      "Har bir ko'zga 1 tomchidan kuniga 3–5 marta yoki kerak bo'lganda.",
      "Kam hollarda vaqtincha ko'rish xiralashuvi.",
      'Preparatga allergiya.', 0, 45000],
    ['Taufon', 'тауфон, taufon, taurin, таурин', 'Taurin', "Ko'z tomchisi", "Ko'z tomchisi 4%",
      "Ko'z to'qimalarida modda almashinuvini yaxshilaydi: ko'z charchashi, katarakta va shox parda shikastlarida yordamchi vosita.",
      "1–2 tomchidan kuniga 2–4 marta, kurs muddatini shifokor belgilaydi.",
      'Allergik reaksiya.',
      '18 yoshgacha tavsiya etilmaydi, preparatga allergiya.', 0, 25000],
    ["Levomitsetin (ko'z tomchisi)", 'левомицетин, levomycetin, xloramfenikol, хлорамфеникол', 'Xloramfenikol', "Ko'z tomchisi", "Ko'z tomchisi 0.25%",
      "Bakterial ko'z yallig'lanishi (kon'yunktivit, blefarit): ko'z yiringlashi va qizarishida.",
      "Faqat shifokor tavsiyasi bilan: odatda 1 tomchidan kuniga 3 marta.",
      'Achishish, allergiya.',
      "Qon kasalliklari, 4 haftagacha chaqaloqlar, homiladorlik.", 1, 6000],
  ];
  const { ALIASES, MEDS } = require('./meds_extra');
  extra.push(...MEDS);
  // mavjud dorilarga yangi brend nomlarini qo'shish (takrorlanmasdan)
  const getA = db.prepare('SELECT aliases FROM medicines WHERE name = ?');
  const setA = db.prepare('UPDATE medicines SET aliases = ? WHERE name = ?');
  for (const [name, more] of Object.entries(ALIASES)) {
    const row = getA.get(name); if (!row) continue;
    const list = String(row.aliases || '').split(',').map(x => x.trim()).filter(Boolean);
    const have = new Set(list.map(x => x.toLowerCase()));
    const add = more.split(',').map(x => x.trim()).filter(x => x && !have.has(x.toLowerCase()));
    if (add.length) setA.run([...list, ...add].join(', '), name);
  }
  const exists = db.prepare('SELECT 1 FROM medicines WHERE name = ?');
  const insM = db.prepare(`INSERT INTO medicines (name, aliases, active_ingredient, category, form, manufacturer, purpose, usage, side_effects, contraindications, prescription)
    VALUES (?,?,?,?,?,'Turli ishlab chiqaruvchilar',?,?,?,?,?)`);
  const insS = db.prepare('INSERT OR IGNORE INTO stock (pharmacy_id, medicine_id, price, quantity) VALUES (?,?,?,?)');
  const phIds = db.prepare("SELECT id FROM pharmacies WHERE source = 'partner' ORDER BY id").all().map(r => r.id);
  extra.forEach(([name, ...rest], n) => {
    if (exists.get(name)) return;
    const base = rest.pop();
    const id = insM.run(name, ...rest).lastInsertRowid;
    phIds.forEach((pid, i) => { // har dorixonada emas: taxminan uchdan ikkisida
      if ((i + n) % 3 !== 2) insS.run(pid, id, Math.round(base * (0.9 + ((i * 7 + n * 3) % 5) * 0.06) / 500) * 500, 5 + ((i * 11 + n * 5) % 30));
    });
  });
}
addMissingMedicines();

// O'zbekistondagi barcha dorixonalar (OpenStreetMap, data/osm_pharmacies.json). Yangilari qo'shiladi, eskilari yangilanadi.
function importOsmPharmacies() {
  const file = path.join(__dirname, 'data', 'osm_pharmacies.json');
  if (!fs.existsSync(file)) return;
  const { rows } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ins = db.prepare(`INSERT INTO pharmacies (name, address, district, lat, lng, phone, open_time, close_time, is24, delivery, source, osm_id)
    VALUES (?,?,?,?,?,?,?,?,?,0,'osm',?)
    ON CONFLICT(osm_id) WHERE osm_id IS NOT NULL DO UPDATE SET name=excluded.name, address=excluded.address, district=excluded.district,
      lat=excluded.lat, lng=excluded.lng, phone=excluded.phone, open_time=excluded.open_time, close_time=excluded.close_time, is24=excluded.is24`);
  db.exec('BEGIN');
  try {
    for (const [osmId, name, lat, lng, address, city, phone, open, close, is24] of rows) {
      ins.run(name, address || city + " (aniq manzil xaritada)", city, lat, lng, phone, open, close, is24, osmId);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); console.error('OSM dorixonalar import xatosi:', e.message); }
}
importOsmPharmacies();

// Dori suratlari (Wikimedia Commons, erkin litsenziya). Admin o'zi yuklagan rasm bo'lsa — tegmaymiz.
const MED_IMAGES = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'med_images.json'), 'utf8')); } catch { return {}; } })();
{
  const upd = db.prepare("UPDATE medicines SET image = ? WHERE name = ? AND (image IS NULL OR image = '' OR image LIKE '/img/meds/%')");
  for (const [name, v] of Object.entries(MED_IMAGES)) upd.run(v.image, name);
}

module.exports = { db, hashPassword, verifyPassword, DATA_DIR, MED_IMAGES };

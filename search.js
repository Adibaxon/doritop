// Aqlli qidiruv: kirill -> lotin, xato yozilgan nomlar (Levenshtein), simptom bo'yicha
const { db } = require('./db');

const CYR = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'j',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'x',ц:'ts',ч:'ch',ш:'sh',щ:'sh',ъ:'',ы:'i',ь:'',э:'e',ю:'yu',я:'ya',ў:'o',қ:'q',ғ:'g',ҳ:'h' };

function normalize(s) {
  // rus / ingliz / o'zbek (lotin va kirill) yozuvlarini bitta fonetik ko'rinishga keltiradi:
  // цитрамон = sitramon, paracetamol = paratsetamol, amoxicillin = amoksitsillin, xylometazoline = ksilometazolin
  return String(s || '')
    .toLowerCase()
    .split('').map(ch => CYR[ch] ?? ch).join('')
    .replace(/[ʻʼ'`‘’]/g, '')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/q/g, 'k')
    .replace(/kh/g, 'x').replace(/(^|[^sk])h/g, '$1x')
    .replace(/y(?![aeiou])/g, 'i')
    .replace(/x(?=[aeiou])/g, 'ks').replace(/ts/g, 's')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/\s+/g, ' ').trim();
}

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

// Bitta so'zning nomga o'xshashligi (0..1)
function wordScore(q, target) {
  if (!q || !target) return 0;
  if (target === q) return 1;
  if (target.startsWith(q) && q.length >= 3) return 0.92;
  if (target.includes(q) && q.length >= 4) return 0.85;
  if (q.length < 4) return 0;
  const d = lev(q, target.slice(0, Math.max(q.length, target.length)));
  const sim = 1 - d / Math.max(q.length, target.length);
  return sim >= 0.7 ? sim * 0.9 : 0;
}

function medTokens(m) {
  // [so'z, og'irlik]: nom/sinonim = 1, ta'sir qiluvchi modda = 0.95 (kombinatsiyalar pastroq)
  const out = new Map();
  const add = (str, w) => {
    const n = normalize(str); if (!n) return;
    [n.replace(/ /g, ''), ...n.split(' ').filter(x => x.length >= 3)].forEach(t => out.set(t, Math.max(out.get(t) || 0, w)));
  };
  add(m.name, 1); String(m.aliases || '').split(',').forEach(a => add(a, 1));
  add(m.active_ingredient, m.active_ingredient.includes('+') ? 0.8 : 0.95);
  return [...out];
}

// Asosiy qidiruv. text — foydalanuvchi yozgan yoki rasmdan o'qilgan matn
function searchMedicines(text, { limit = 20, ocr = false } = {}) {
  const q = normalize(text);
  if (!q) return [];
  const qWords = q.split(' ').filter(w => w.length >= (ocr ? 4 : 2));
  const all = db.prepare('SELECT * FROM medicines').all();
  const results = [];
  for (const m of all) {
    const tokens = medTokens(m);
    let best = 0;
    const joined = q.replace(/ /g, '');
    for (const [t, w] of tokens) best = Math.max(best, wordScore(joined, t) * w);
    let hitWords = 0; // nechta so'z mos keldi — ko'p so'z mos kelgan dori yuqoriroq
    for (const qw of qWords) {
      let wb = 0;
      for (const [t, w] of tokens) wb = Math.max(wb, wordScore(qw, t) * w);
      if (wb >= 0.8) hitWords++;
      best = Math.max(best, wb);
    }
    if (hitWords > 1) best += 0.05 * (hitWords - 1);
    // simptom / kategoriya bo'yicha (masalan "bosh ogrigi", "allergiya")
    if (!ocr && best < 0.5 && q.length >= 4) {
      const hayWords = normalize(`${m.category} ${m.purpose}`).split(' ');
      const long = qWords.filter(w => w.length >= 4);
      const hits = long.filter(w => { const stem = w.slice(0, Math.max(4, w.length - 2)); return hayWords.some(h => h.startsWith(stem)); }).length;
      const needed = long.length <= 2 ? long.length : Math.ceil(long.length / 2);
      if (hits && hits >= needed) best = Math.max(best, 0.4 + 0.1 * Math.min(hits, 3));
    }
    if (best > 0) results.push({ ...m, score: +best.toFixed(3) });
  }
  results.sort((a, b) => b.score - a.score || b.views - a.views);
  return results.slice(0, limit);
}

// Hech narsa topilmasa: yozilishi eng yaqin nomlar ("Balki siz ... ni qidirgandirsiz?")
function didYouMean(text, limit = 4) {
  const words = normalize(text).split(' ').filter(w => w.length >= 3);
  if (!words.length) return [];
  const out = [];
  for (const m of db.prepare('SELECT id, name, aliases, category FROM medicines').all()) {
    let best = 0;
    for (const [t] of medTokens({ ...m, active_ingredient: '' })) {
      for (const w of words) {
        const a = w, b = t.slice(0, Math.max(w.length + 2, 4));
        const sim = 1 - lev(a, b) / Math.max(a.length, b.length);
        if (sim > best) best = sim;
      }
    }
    if (best >= 0.5) out.push({ id: m.id, name: m.name, category: m.category, s: best });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, limit).map(({ s, ...m }) => m);
}

module.exports = { searchMedicines, normalize, didYouMean };

// Dorilarning o'zaro ta'sirini oddiy qoidalar asosida tekshirish (tanishish uchun, shifokor maslahatini almashtirmaydi)
const low = s => String(s || '').toLowerCase().replace(/[ʻʼ'`‘’]/g, '');

// Dori qaysi guruhlarga kirishi: nomi, ta'sir qiluvchi moddasi va kategoriyasiga qarab
const GROUPS = {
  nsaid: /ibuprofen|ketoprofen|atsetilsalitsil|aspirin|diklofenak|nimesulid|meloksikam|naproksen/,
  metamizol: /metamizol|analgin/,
  sorbent: /diosmektit|smekta|komir|sorbent|enterosgel/,
  antibiotic: /antibiotik|amoksitsillin|azitromitsin|seftriakson|sipro/,
  probiotic: /probiotik|laktobakter|bifido|linex/,
  sedative: /fenobarbital|korvalol|xloropiramin|suprastin|difengidramin|valeriana/,
  ace: /enalapril|lizinopril|kaptopril|qon bosimini tushiruvchi/,
  decongestant: /ksilometazolin|nafazolin|oksimetazolin|tomirlarini toraytiruvchi/,
  metformin: /metformin/,
};

const RULES = [
  { a: 'nsaid', b: 'nsaid', level: 'xavfli',
    text: "Ikki xil yallig'lanishga qarshi og'riq qoldiruvchini birga ichish oshqozon yarasi va qon ketish xavfini oshiradi. Bittasini tanlang." },
  { a: 'nsaid', b: 'metamizol', level: 'ehtiyot',
    text: "Ikkalasi ham kuchli og'riq qoldiruvchi: oshqozon va qonga nojo'ya ta'siri kuchayishi mumkin. Birga ichishdan oldin shifokor bilan maslahatlashing." },
  { a: 'nsaid', b: 'ace', level: 'ehtiyot',
    text: "Og'riq qoldiruvchi bosim tushiruvchi dorining ta'sirini kamaytiradi va buyrakka yukni oshiradi. Uzoq muddat birga ichmang." },
  { a: 'sedative', b: 'sedative', level: 'ehtiyot',
    text: "Ikkalasi ham uyquchanlik va sustlik chaqiradi, birga ichilganda bu kuchayadi. Transport boshqarmang, spirtli ichimlik ichmang." },
  { a: 'antibiotic', b: 'probiotic', level: 'maslahat',
    text: "Probiotikni antibiotikdan kamida 2–3 soat keyin iching, aks holda foydali bakteriyalar nobud bo'ladi." },
  { a: 'decongestant', b: 'ace', level: 'maslahat',
    text: "Burun tomirlarini toraytiruvchi tomchi qon bosimini biroz oshirishi mumkin. 5 kundan ortiq ishlatmang, bosimni kuzatib boring." },
  { a: 'sorbent', b: '*', level: 'maslahat',
    text: "Sorbent boshqa dorilarni o'ziga bog'lab, ta'sirini kamaytiradi. Ular orasida kamida 1–2 soat farq qiling." },
];

const LEVEL_ORDER = { xavfli: 3, ehtiyot: 2, maslahat: 1 };

function groupsOf(m) {
  const text = low(`${m.name} ${m.active_ingredient} ${m.category} ${m.aliases}`);
  return new Set(Object.entries(GROUPS).filter(([, re]) => re.test(text)).map(([g]) => g));
}
const ingredients = m => low(m.active_ingredient).split('+').map(s => s.trim()).filter(s => s.length > 3);

function checkInteractions(meds) {
  const items = meds.map(m => ({ m, groups: groupsOf(m), ingr: ingredients(m) }));
  const warnings = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const x = items[i], y = items[j];
      const pair = [x.m.name, y.m.name];
      const same = x.ingr.filter(a => y.ingr.some(b => a.includes(b) || b.includes(a)));
      if (same.length) {
        warnings.push({ level: 'xavfli', medicines: pair,
          text: `Ikkala dorida ham bir xil modda bor (${same.join(', ')}). Birga ichilsa doza oshib ketadi — bu jigar, oshqozon yoki yurakka zarar qilishi mumkin.` });
        continue; // bir xil modda eng muhim ogohlantirish, qolganlari takror bo'ladi
      }
      for (const r of RULES.filter(r => r.b !== '*')) {
        const hit = (p, q) => p.groups.has(r.a) && q.groups.has(r.b);
        if (hit(x, y) || hit(y, x)) { warnings.push({ level: r.level, medicines: pair, text: r.text }); break; }
      }
    }
  }
  // "har qanday dori bilan" qoidalari (masalan sorbent) — har bir dori uchun bitta umumiy ogohlantirish
  for (const r of RULES.filter(r => r.b === '*')) {
    for (const x of items.filter(i => i.groups.has(r.a))) {
      const others = items.filter(i => i !== x).map(i => i.m.name);
      if (others.length) warnings.push({ level: r.level, medicines: [x.m.name, ...others], text: r.text });
    }
  }
  warnings.sort((a, b) => LEVEL_ORDER[b.level] - LEVEL_ORDER[a.level]);
  const notes = meds.filter(m => m.prescription).map(m => `${m.name} — retsept bilan beriladi, faqat shifokor buyurgan dozada iching.`);
  return { warnings, notes };
}

module.exports = { checkInteractions };

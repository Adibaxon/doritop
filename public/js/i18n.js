// DoriTop — 3 tilli interfeys (o'zbek / русский / English).
// Sahifa o'zbekcha chiziladi, bu fayl esa DOM dagi matnlarni tanlangan tilga almashtiradi (MutationObserver).
// Lug'at kaliti — o'zbekcha matn; raqamlar {n} bilan almashtirilib qidiriladi ("5 ta dorixonada bor" → "{n} ta dorixonada bor").
const I18N = (() => {
  const LANGS = { uz: "O'zbekcha", ru: 'Русский', en: 'English' };
  let lang = localStorage.getItem('lang') || '';
  let dict = {}; // { uzMatn: [ru, en] }
  const exact = {}; // dori matnlari: raqamlari bilan aynan mos kelishi kerak (i18n-meds.js)
  const orig = new WeakMap(); // matn tuguni → asl o'zbekcha matni
  const origAttr = new WeakMap(); // element → { placeholder: asl }
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const missing = new Set();
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);

  const norm = s => s.replace(/\s+/g, ' ').trim();
  const NUM = /\d+(?:[.,\u00a0 ]\d+)*/g;
  function tr(text) {
    if (lang === 'uz' || !lang) return text;
    const t = norm(text);
    if (!t || !/[A-Za-zА-Яа-я]/.test(t)) return text;
    const i = lang === 'ru' ? 0 : 1;
    let hit = exact[t] || dict[t];
    let out;
    if (hit) out = hit[i];
    else {
      const nums = t.match(NUM);
      if (nums) {
        const key = t.replace(NUM, '{n}');
        hit = dict[key];
        if (hit) { let k = 0; out = hit[i].replace(/\{n\}/g, () => nums[k++] ?? ''); }
      }
    }
    if (out == null) {
      for (const r of rules) { const m = t.match(r[0]); if (m) { out = typeof r[1] === 'function' ? r[1](m, i) : r[1 + i].replace(/\$(\d)/g, (_, k) => m[k] ?? ''); if (out != null) break; } }
    }
    if (out == null) { missing.add(t); return text; }
    // bosh va oxiridagi bo'sh joylarni saqlaymiz
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
    return lead + out + tail;
  }

  function textNode(n) {
    const p = n.parentNode;
    if (!p || SKIP.has(p.nodeName) || p.closest?.('[translate=no],.notranslate')) return;
    let src = orig.get(n);
    if (src === undefined || (n.data !== src && n.data !== n.__tr)) { src = n.data; orig.set(n, src); }
    const out = tr(src);
    n.__tr = out;
    if (n.data !== out) n.data = out;
  }
  function element(el) {
    if (el.nodeType !== 1 || SKIP.has(el.nodeName) && el.nodeName !== 'TEXTAREA') return;
    let o = origAttr.get(el);
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const v = el.getAttribute(a);
      if (!o) { o = {}; origAttr.set(el, o); }
      if (o[a] === undefined || (v !== o[a] && v !== o['_' + a])) o[a] = v;
      const out = tr(o[a]);
      o['_' + a] = out;
      if (v !== out) el.setAttribute(a, out);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 || SKIP.has(root.nodeName) && root.nodeName !== 'TEXTAREA') return;
    element(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) n.nodeType === 3 ? textNode(n) : element(n);
  }

  let busy = false;
  const obs = new MutationObserver(muts => {
    if (busy) return;
    busy = true;
    for (const m of muts) {
      if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') element(m.target);
      else m.addedNodes.forEach(walk);
    }
    obs.takeRecords();
    busy = false;
  });

  function apply() {
    document.documentElement.lang = lang || 'uz';
    busy = true; walk(document.body); document.title = tr(orig.get(document) || (orig.set(document, document.title), document.title)); busy = false;
    $$('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
    const cur = document.getElementById('langCur'); if (cur) cur.textContent = (lang || 'uz').toUpperCase();
  }
  // Dori tarjimalari katta (~120 KB) — faqat ru/en tanlanganda bir marta yuklanadi
  let medsLoading = null;
  function loadMeds() {
    if (lang === 'uz' || medsLoading) return;
    medsLoading = new Promise(res => { const s = document.createElement('script'); s.src = '/js/i18n-meds.js?v=1'; s.onload = s.onerror = res; document.head.appendChild(s); });
  }
  function extend(data) {
    for (const [k, v] of Object.entries(data)) exact[norm(k)] = v;
    if (lang && lang !== 'uz') apply();
  }
  function set(l) {
    if (!LANGS[l]) return;
    lang = l; localStorage.setItem('lang', l);
    loadMeds();
    apply();
  }

  function picker(first) {
    const box = document.createElement('div');
    box.className = 'modal-bg lang-modal';
    box.setAttribute('translate', 'no');
    box.innerHTML = `<div class="modal" style="max-width:420px;text-align:center">
      <div class="logo" translate="no" style="justify-content:center;margin-bottom:6px"><span class="logo-icon"><i data-i=pill></i></span>Dori<b>Top</b></div>
      <h2 style="margin:6px 0 4px">Tilni tanlang · Выберите язык · Choose language</h2>
      <div class="lang-list">${Object.entries(LANGS).map(([k, v]) => `<button class="lang-btn ${!first && k === lang ? 'on' : ''}" data-pick="${k}"><span class="lang-code">${k.toUpperCase()}</span>${v}</button>`).join('')}</div>
      ${first ? '' : '<button class="btn ghost sm" data-close style="margin-top:6px">×</button>'}</div>`;
    document.body.appendChild(box);
    box.onclick = e => {
      const b = e.target.closest('[data-pick]');
      if (b) { set(b.dataset.pick); box.remove(); }
      else if (!first && (e.target === box || e.target.closest('[data-close]'))) box.remove();
    };
  }

  let rules = []; // [RegExp, ru, en] — o'zgaruvchan matnlar uchun ($1, $2 ...)
  function init(data, rx = []) {
    dict = {};
    for (const [k, v] of Object.entries(data)) dict[norm(k).replace(NUM, '{n}')] = v;
    rules = rx;
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    if (!lang) { lang = 'uz'; picker(true); } else { loadMeds(); apply(); }
    document.addEventListener('click', e => { if (e.target.closest('#langBtn')) picker(false); });
    apply();
  }
  return { init, extend, set, tr, picker, get lang() { return lang || 'uz'; }, missing, LANGS };
})();

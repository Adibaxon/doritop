// DoriTop — foydalanuvchi qismi (bir sahifali ilova, hash-routing)
const app = $('#app');
let currentMap = null;
const MED_EMOJI = { 'Antibiotik': '<i data-i=shield-plus></i>', 'Allergiya': '<i data-i=flower-2></i>', 'Vitamin': '<i data-i=citrus></i>', 'Burun': '<i data-i=spray-can></i>', 'Sorbent': '<i data-i=circle-dot></i>', "Og'riq": '<i data-i=pill></i>', 'Qon bosimi': '<i data-i=heart></i>', 'Qand': '<i data-i=droplet></i>', 'Probiotik': '<i data-i=microscope></i>', 'Tinchlantiruvchi': '<i data-i=leaf></i>', "Ko'z": '<i data-i=eye></i>' };
const medEmoji = cat => Object.entries(MED_EMOJI).find(([k]) => (cat || '').includes(k))?.[1] || '<i data-i=pill></i>';

// ---------- marshrutlash ----------
function parseHash() {
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(qs || '') };
}
async function router() {
  if (currentMap) { currentMap.remove(); currentMap = null; }
  if (window.pageCleanup) { window.pageCleanup(); window.pageCleanup = null; } // masalan 3D sahnani to'xtatish
  $('#nav').classList.remove('open');
  const { parts, params } = parseHash();
  const page = parts[0] || 'home';
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === page));
  renderNavUser();
  Cart.badge(); Favs.load();
  window.scrollTo(0, 0);
  app.innerHTML = '<div class="spinner"></div>';
  try {
    if (page === 'home') await homePage();
    else if (page === 'qidiruv') await searchPage(params.get('q') || '', params.get('source'));
    else if (page === 'katalog') await catalogPage(params.get('cat') || '');
    else if (page === 'dori') await medicinePage(parts[1]);
    else if (page === 'dorixonalar') await pharmaciesPage();
    else if (page === 'dorixona') await pharmacyPage(parts[1]);
    else if (page === 'kirish') authPage(params.get('next'));
    else if (page === 'kabinet') await cabinetPage(params.get('tab') || 'buyurtmalar');
    else if (page === 'moslik') await interactionsPage();
    else if (page === 'korish') await visionPage();
    else if (page === 'savat') await cartPage();
    else app.innerHTML = `<div class="container empty"><div class="big"><i data-i=circle-question-mark></i></div><h2>Sahifa topilmadi</h2><a class="btn" href="#/">Bosh sahifaga</a></div>`;
  } catch (e) {
    app.innerHTML = `<div class="container empty"><div class="big"><i data-i=triangle-alert></i></div><h2>${esc(e.message)}</h2><a class="btn" href="#/">Bosh sahifaga</a></div>`;
  }
}
window.addEventListener('hashchange', router);

function renderNavUser() {
  const u = Auth.user;
  $('#navUser').innerHTML = u
    ? `${u.role === 'admin' ? '<a href="/admin.html" title="Admin panel"><i data-i=settings></i><span class="uname"> Admin</span></a>' : ''}<a href="#/kabinet" data-nav="kabinet"><i data-i=user></i><span class="uname" translate="no"> ${esc(u.name.split(' ')[0])}</span></a>`
    : `<a href="#/kirish" class="btn sm" style="color:#fff">Kirish</a>`;
}
$('#menuToggle').onclick = () => $('#nav').classList.toggle('open');
const paintThemeBtn = () => { $('#themeBtn').innerHTML = `<i data-i=${document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'}></i>`; };
$('#themeBtn').onclick = () => { toggleTheme(); paintThemeBtn(); };
paintThemeBtn();
// takliflar ro'yxati: tashqariga bosilsa yopiladi (bitta umumiy tinglovchi — har sahifada qayta qo'shilmaydi)
document.addEventListener('click', e => $$('.suggest').forEach(box => { if (!box.parentElement.contains(e.target)) box.hidden = true; }));

// ---------- qidiruv paneli (bosh sahifa va qidiruv sahifasida) ----------
function searchBoxHtml(value = '') {
  return `<form class="search-box" id="searchForm" autocomplete="off">
    <input id="searchInput" name="q" placeholder="Dori nomi yoki simptom: paratsetamol, нурофен, bosh og'rig'i..." value="${esc(value)}">
    <button type="button" class="icon-btn" id="voiceBtn" title="Ovoz bilan qidirish"><i data-i=mic></i></button>
    <button type="button" class="icon-btn" id="photoBtn" title="Rasm orqali qidirish"><i data-i=camera></i></button>
    <button class="btn"><i data-i=search></i> Qidirish</button>
    <div class="suggest" id="suggest" hidden></div>
  </form>`;
}
function bindSearchBox() {
  const form = $('#searchForm'), input = $('#searchInput'), box = $('#suggest');
  let timer, sel = -1;
  form.onsubmit = e => { e.preventDefault(); const q = input.value.trim(); if (q) location.hash = '#/qidiruv?q=' + encodeURIComponent(q); };
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) { box.hidden = true; return; }
      const list = await api('/api/suggest?q=' + encodeURIComponent(q)).catch(() => []);
      sel = -1;
      box.innerHTML = list.map(m => `<a href="#/dori/${m.id}"><span><i data-i=pill></i> ${esc(m.name)}</span><small>${esc(m.category)}</small></a>`).join('');
      box.hidden = !list.length;
    }, 180);
  };
  input.onkeydown = e => {
    const items = $$('a', box);
    if (box.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((a, i) => a.classList.toggle('sel', i === sel));
    } else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); location.hash = items[sel].getAttribute('href'); }
  };
  $('#photoBtn').onclick = openPhotoSearch;
  $('#voiceBtn').onclick = () => voiceSearch(input, form);
}

function voiceSearch(input, form) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast("Brauzeringiz ovozli qidiruvni qo'llab-quvvatlamaydi (Chrome'da ishlaydi)", 'err');
  const rec = new SR();
  rec.lang = 'uz-UZ'; rec.interimResults = false;
  toast('Gapiring... (dori nomini ayting)');
  rec.onresult = e => { input.value = e.results[0][0].transcript; form.requestSubmit(); };
  rec.onerror = () => toast('Ovoz tanilmadi, qayta urinib ko\'ring', 'err');
  rec.start();
}

// ---------- rasm orqali qidiruv (OCR — brauzerning o'zida) ----------
function openPhotoSearch() {
  const m = modal('<i data-i=camera></i> Rasm orqali dori qidirish', `
    <p class="muted" style="margin-top:0">Dori qutisi yoki blisterini nomi aniq ko'rinadigan qilib suratga oling. Yozuv avtomatik o'qiladi.</p>
    <label class="photo-drop" id="drop">
      <input type="file" accept="image/*" capture="environment" id="photoInput" hidden>
      <div style="font-size:42px"><i data-i=camera></i></div><b>Rasmni tanlang yoki suratga oling</b><div class="small">yoki shu yerga tashlang</div>
    </label>
    <div id="ocrArea"></div>`);
  const input = $('#photoInput', m.el), drop = $('#drop', m.el);
  input.onchange = () => input.files[0] && runOcr(input.files[0], m);
  drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = 'var(--brand)'; };
  drop.ondrop = e => { e.preventDefault(); e.dataTransfer.files[0] && runOcr(e.dataTransfer.files[0], m); };
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Rasmni ochib bo'lmadi. JPG yoki PNG rasm tanlang."));
    img.src = URL.createObjectURL(file);
  });
}

// Rasmning bir nechta varianti: oddiy, kontrastli, teskari rang (oq yozuv qora fonda), 90° burilgan.
// OCR har biridan o'qib ko'radi — birinchi dori topilgan variantda to'xtaydi.
function imageVariant(img, kind) {
  const k = Math.min(2.5, 1800 / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const rot = kind === 'rot90' || kind === 'rot270';
  const c = document.createElement('canvas');
  c.width = rot ? h : w; c.height = rot ? w : h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.filter = kind === 'plain' ? 'grayscale(1)' : kind === 'invert' ? 'grayscale(1) invert(1) contrast(1.6)' : 'grayscale(1) contrast(1.8)';
  if (rot) { ctx.translate(c.width / 2, c.height / 2); ctx.rotate((kind === 'rot90' ? 1 : -1) * Math.PI / 2); ctx.drawImage(img, -w / 2, -h / 2, w, h); }
  else ctx.drawImage(img, 0, 0, w, h);
  return c;
}

let ocrWorker = null;
async function getOcrWorker(onProgress) {
  if (!window.Tesseract) throw new Error("Rasm o'qish kutubxonasi yuklanmadi — internetni tekshirib, sahifani yangilang.");
  if (!ocrWorker) {
    ocrWorker = Tesseract.createWorker('eng+rus', 1, { logger: l => window.__ocrProgress && window.__ocrProgress(l) });
    ocrWorker = await ocrWorker;
  }
  window.__ocrProgress = onProgress;
  return ocrWorker;
}

const searchApi = (q, source) => api(`/api/search?q=${encodeURIComponent(q)}${source ? '&source=' + source : ''}`);

function didYouMeanHtml(list) {
  return list && list.length ? `<div class="dym">Balki siz shuni qidirgandirsiz: ${list.map(m => `<a href="#/dori/${m.id}" data-close>${esc(m.name)}</a>`).join('')}</div>` : '';
}

async function runOcr(file, m) {
  const area = $('#ocrArea', m.el);
  $('#drop', m.el).hidden = true;
  try {
    const img = await loadImage(file);
    const url = img.src;
    area.innerHTML = `<img src="${url}" class="photo-preview"><div class="muted" id="ocrStatus">Rasm o'qish dasturi yuklanmoqda (birinchi marta ~10 soniya)...</div><div class="progress"><div id="ocrBar"></div></div>`;
    const status = t => { const el = $('#ocrStatus', m.el); if (el) el.textContent = t; };
    const bar = p => { const el = $('#ocrBar', m.el); if (el) el.style.width = Math.round(p * 100) + '%'; };
    const kinds = ['contrast', 'plain', 'invert', 'rot90', 'rot270'];
    let step = 0;
    const worker = await getOcrWorker(l => { if (l.status === 'recognizing text') bar((step + l.progress) / kinds.length); });
    let found = null, bestText = '';
    for (; step < kinds.length; step++) {
      status(`Yozuv o'qilmoqda... (${step + 1}/${kinds.length} urinish)`);
      const { data } = await worker.recognize(imageVariant(img, kinds[step]));
      // ishonchsiz (shovqin) so'zlarni tashlab yuboramiz
      const words = (data.words || []).filter(w => w.confidence >= 45 && /[A-Za-zА-Яа-яЁё]{3,}/.test(w.text)).map(w => w.text);
      const text = (words.length ? words.join(' ') : data.text).replace(/\s+/g, ' ').trim().slice(0, 200);
      if (text.length > bestText.length) bestText = text;
      if (!text) continue;
      const res = await searchApi(text, 'rasm');
      if (res.results.length) { found = { text, res }; break; }
    }
    bar(1);
    const text = found ? found.text : bestText;
    area.innerHTML = `<img src="${url}" class="photo-preview">
      <label>Rasmdan o'qilgan matn (kerak bo'lsa tuzating):</label>
      <div class="row" style="margin-bottom:12px"><input id="ocrText" value="${esc(text)}" placeholder="Dori nomini yozing"><button class="btn" id="ocrSearch" style="flex:0">Qidirish</button></div>
      <div id="ocrResults"></div>`;
    const show = res => {
      $('#ocrResults', m.el).innerHTML = res.results.length
        ? `<b>Topilgan dorilar:</b>` + res.results.slice(0, 6).map(r => `
            <a class="offer" href="#/dori/${r.id}" data-close style="color:inherit">
              <div><h4><i data-i=pill></i> ${esc(r.name)}</h4><div class="small muted">${esc(r.category)}</div></div>
              <div class="price">${r.min_price ? money(r.min_price) + 'dan' : '<span class="badge gray">mavjud emas</span>'}</div></a>`).join('')
        : `<div class="notice">Rasmdan dori nomi aniqlanmadi. Yuqoridagi maydonga nomini qo'lda yozing yoki dori <b>nomi yozilgan tomonini</b> yaqindan, yorug' joyda suratga oling.</div>${didYouMeanHtml(res.suggestions)}`;
    };
    const search = async () => {
      const q = $('#ocrText', m.el).value.trim();
      if (q) show(await searchApi(q, 'rasm'));
    };
    $('#ocrSearch', m.el).onclick = search;
    $('#ocrText', m.el).onkeydown = e => e.key === 'Enter' && search();
    if (found) show(found.res);
    else if (text) search();
    else $('#ocrResults', m.el).innerHTML = `<div class="notice">Rasmda yozuv topilmadi. Dori qutisining nomi yozilgan tomonini yaqindan suratga oling yoki nomini yozing.</div>`;
  } catch (e) {
    console.error(e);
    area.innerHTML = `<div class="notice">${esc(e.message || 'Rasmni o\'qishda xatolik')}. Dori nomini qidiruv maydoniga yozib ko'ring.</div>`;
    $('#drop', m.el).hidden = false;
  }
}

// ---------- kartochkalar ----------
function medCard(m) {
  return `<a class="card med-card" href="#/dori/${m.id}">
    <div class="thumb">${medPic(m)}${heartBtn(m.id)}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge">${esc(m.category)}</span>${m.prescription ? '<span class="badge red"><i data-i=file-text></i> Retsept</span>' : ''}</div>
    <h3>${esc(m.name)}</h3>
    <p>${esc(m.purpose)}</p>
    <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center">
      ${m.min_price ? `<span class="price">${money(m.min_price)}<small class="muted" style="font-weight:500">dan</small></span><span class="small muted">${m.pharmacies} dorixonada</span>`
                    : `<span class="badge gray">Hozir mavjud emas</span>`}
    </div></a>`;
}

// ---------- bosh sahifa ----------
async function homePage() {
  const [popular, cats] = await Promise.all([api('/api/medicines/popular'), api('/api/categories')]);
  app.innerHTML = `
  <section class="hero"><div class="container">
    <h1>Kerakli dorini tez toping —<br>eng yaqin va arzon dorixonada</h1>
    <p>Dori nomini yozing, ovoz bilan ayting yoki qutisini suratga oling. Qaysi dorixonada bor, narxi qancha va qanday borish — hammasi bir joyda.</p>
    ${searchBoxHtml()}
    <div class="hero-actions">
      <button class="btn" id="heroPhoto"><i data-i=camera></i> Rasm orqali topish</button>
      <a class="btn" href="#/dorixonalar"><i data-i=map-pin></i> Yaqin dorixonalar</a>
      <a class="btn" href="#/katalog"><i data-i=library></i> Dorilar katalogi</a>
      <a class="btn" href="#/moslik"><i data-i=scale></i> Dorilar mosligi</a>
      <a class="btn" href="#/korish"><i data-i=eye></i> Ko'zni tekshirish</a>
    </div>
  </div></section>

  ${Recent.get().length ? `<section class="section" style="padding-bottom:0"><div class="container">
    <h2><i data-i=eye></i> Yaqinda ko'rganlaringiz</h2>
    <div class="chips">${Recent.get().map(r => `<a class="chip" href="#/dori/${r.id}">${medEmoji(r.category)} <span>${esc(r.name)}</span></a>`).join('')}</div>
  </div></section>` : ''}

  <section class="section"><div class="container">
    <h2>Kategoriyalar</h2>
    <div class="chips">${cats.map(c => `<a class="chip" href="#/katalog?cat=${encodeURIComponent(c.category)}">${medEmoji(c.category)} ${esc(c.category)} <span class="muted">${c.count}</span></a>`).join('')}</div>
  </div></section>

  <section class="section" style="padding-top:0"><div class="container">
    <h2><i data-i=flame></i> Ko'p qidirilgan dorilar</h2>
    <div class="grid">${popular.map(medCard).join('')}</div>
  </div></section>

  <section class="section"><div class="container">
    <h2>Qanday ishlaydi?</h2>
    <div class="steps">
      <div class="card step"><div class="num"><i data-i=search></i></div><h3>1. Qidiring</h3><p>Nomini yozing (lotin/kirill, xato bo'lsa ham), ovoz bilan ayting yoki rasmini yuklang.</p></div>
      <div class="card step"><div class="num"><i data-i=book-open></i></div><h3>2. Tushuning</h3><p>Dori nima uchun ichilishi, qanday qabul qilinishi va kimlarga mumkin emasligini o'qing.</p></div>
      <div class="card step"><div class="num"><i data-i=map-pin></i></div><h3>3. Dorixonani tanlang</h3><p>Narxlarni solishtiring, eng yaqin ochiq dorixonani xaritada ko'ring va yo'nalish oling.</p></div>
      <div class="card step"><div class="num"><i data-i=shopping-cart></i></div><h3>4. Bron qiling</h3><p>Dorini oldindan bron qiling — tayyor bo'lganda Telegram orqali xabar olasiz.</p></div>
    </div>
    <div class="steps" style="margin-top:16px">
      <a class="card step" href="#/moslik" style="color:inherit"><div class="num"><i data-i=scale></i></div><h3>Dorilar mosligi</h3><p>Bir nechta dorini birga ichish xavfsizmi? Tanlang — ogohlantirishlarni ko'rsatamiz.</p></a>
      <div class="card step"><div class="num"><i data-i=bell></i></div><h3>Kelganda xabar</h3><p>Dori hech qayerda yo'qmi? Obuna bo'ling — dorixonaga kelishi bilan Telegramga xabar boradi.</p></div>
      <div class="card step"><div class="num"><i data-i=star></i></div><h3>Dorixona reytingi</h3><p>Boshqalar baholagan dorixonani tanlang va o'zingiz ham sharh qoldiring.</p></div>
      <div class="card step"><div class="num"><i data-i=download></i></div><h3>Ilova kabi</h3><p>Saytni telefoningizga o'rnating — bosh ekrandan bir bosishda oching.</p></div>
    </div>
  </div></section>

  <section class="section" style="padding-top:0"><div class="container">
    <a class="card v-promo" href="#/korish">
      <div class="v-promo-ic"><i data-i=eye></i></div>
      <div style="flex:1;min-width:240px"><h2 style="margin:0 0 4px">Ko'rishingizni 5 daqiqada tekshiring</h2>
        <p style="margin:0;opacity:.92">3D ko'z testi: ko'rish o'tkirligi (0.1–1.0), astigmatizm, to'r parda va rang ajratish. Natija va tavsiyalar darhol.</p></div>
      <span class="btn" style="background:#fff;color:#0a7a5d">Ko'rishni o'lchash</span>
    </a>
    <div class="card" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;background:linear-gradient(120deg,#229ed9,#1c7fb4);color:#fff;border:0">
      <div style="font-size:54px"><i data-i=bot></i></div>
      <div style="flex:1;min-width:240px"><h2 style="margin:0 0 4px">Telegram botimiz ham bor!</h2>
        <p style="margin:0;opacity:.92">Botga dori nomini yoki rasmini yuboring, joylashuvingizni ulashing — eng yaqin dorixonani ko'rsatadi. Dori ichish vaqtini ham eslatib turadi.</p></div>
      <a class="btn" style="background:#fff;color:#1c7fb4" id="botLink" href="#/kabinet?tab=telegram">Botni ochish</a>
    </div>
  </div></section>`;
  bindSearchBox();
  $('#heroPhoto').onclick = openPhotoSearch;
  api('/api/config').then(c => { if (c.bot_username) $('#botLink').href = 'https://t.me/' + c.bot_username; }).catch(() => {});
}

// ---------- qidiruv natijalari ----------
async function searchPage(q, source) {
  const res = await searchApi(q, source);
  app.innerHTML = `<div class="container">
    <div style="margin:24px 0">${searchBoxHtml(q)}</div>
    <div class="page-title"><h1>"${esc(q)}" bo'yicha: ${res.results.length} ta natija</h1></div>
    ${res.results.length ? `<div class="grid">${res.results.map(medCard).join('')}</div>`
      : `<div class="card empty"><div class="big"><i data-i=search></i></div><h2>Hech narsa topilmadi</h2>
          ${didYouMeanHtml(res.suggestions)}
          <p>Nomini boshqacha yozib ko'ring (masalan, "paratsetamol" yoki "парацетамол"), yoki rasm orqali qidiring.</p>
          <a class="btn" href="#/katalog">Katalogni ko'rish</a></div>`}
  </div>`;
  bindSearchBox();
}

// ---------- katalog ----------
async function catalogPage(cat) {
  const [cats, meds] = await Promise.all([api('/api/categories'), api('/api/medicines' + (cat ? '?category=' + encodeURIComponent(cat) : ''))]);
  app.innerHTML = `<div class="container">
    <div class="page-title"><h1><i data-i=library></i> Dorilar katalogi</h1><span class="muted">${meds.length} ta dori</span></div>
    <div class="chips" style="margin-bottom:18px">
      <a class="chip ${!cat ? 'active' : ''}" href="#/katalog">Barchasi</a>
      ${cats.map(c => `<a class="chip ${c.category === cat ? 'active' : ''}" href="#/katalog?cat=${encodeURIComponent(c.category)}">${esc(c.category)}</a>`).join('')}
    </div>
    <div class="grid">${meds.map(medCard).join('')}</div></div>`;
}

// ---------- dori sahifasi ----------
async function medicinePage(id) {
  const m = await api(`/api/medicines/${id}?${Geo.qs()}`);
  Recent.add(m);
  const geo = Geo.get();
  const minPrice = Math.min(...m.offers.map(o => o.price));
  let sortBy = geo ? 'distance' : 'price', onlyOpen = false;

  app.innerHTML = `<div class="container">
    <div class="card" style="margin-top:24px">
      <div class="med-head">
        <div class="med-img-wrap"><div class="med-img">${medPic(m)}${heartBtn(m.id)}</div>${m.image_credit ? `<a class="img-credit" href="${esc(m.image_credit.source)}" target="_blank" rel="noopener" translate="no">© ${esc(m.image_credit.author.slice(0, 40))} · ${esc(m.image_credit.license)} · Wikimedia</a>` : ''}</div>
        <div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
            <span class="badge">${esc(m.category)}</span>
            ${m.prescription ? '<span class="badge red"><i data-i=file-text></i> Retsept bilan beriladi</span>' : '<span class="badge blue">Retseptsiz</span>'}
          </div>
          <h1>${esc(m.name)}</h1>
          <div class="muted"><span>${esc(m.form)}</span>${m.manufacturer ? ' · <span>' + esc(m.manufacturer) + '</span>' : ''}</div>
          <div class="muted small" style="margin-top:4px">Ta'sir qiluvchi modda: <b>${esc(m.active_ingredient)}</b></div>
          <div style="margin:16px 0;display:flex;gap:14px;align-items:baseline;flex-wrap:wrap">
            ${m.offers.length ? `<span class="price" style="font-size:26px">${money(minPrice)}<small class="muted" style="font-size:15px;font-weight:500">dan</small></span>
              <span class="muted">${m.offers.length} ta dorixonada mavjud</span>` : (m.avg_price ? `<span class="price est" style="font-size:22px">~${money(m.avg_price)}</span><span class="muted">taxminiy narx · hamkor dorixonalarda hozir yo'q</span>` : '<span class="badge gray">Hozir hech bir dorixonada yo\'q</span>')}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn ghost" id="shareBtn"><i data-i=share-2></i> Ulashish</button>
            <button class="btn ghost" id="remindBtn"><i data-i=alarm-clock></i> Eslatma qo'yish</button>
            <button class="btn ghost" id="mixBtn"><i data-i=scale></i> Moslikni tekshirish</button>
            ${m.offers.length ? '' : `<button class="btn orange" id="alertBtn">${m.alert ? '<i data-i=bell-off></i> Obunani bekor qilish' : '<i data-i=bell></i> Kelganda xabar bering'}</button>`}
          </div>
        </div>
      </div>
    </div>

    <div class="info-grid">
      <div class="card main"><h3><i data-i=target></i> Nima uchun ichiladi?</h3><p>${esc(m.purpose)}</p></div>
      <div class="card"><h3><i data-i=lightbulb></i> Qanday qabul qilinadi</h3><p>${esc(m.usage)}</p></div>
      <div class="card"><h3><i data-i=triangle-alert></i> Nojo'ya ta'sirlari</h3><p>${esc(m.side_effects || "Ma'lumot yo'q")}</p></div>
      <div class="card"><h3><i data-i=octagon-x></i> Kimlarga mumkin emas</h3><p>${esc(m.contraindications || "Ma'lumot yo'q")}</p></div>
    </div>
    <div class="notice" style="margin-top:14px"><i data-i=stethoscope></i> Bu ma'lumot qisqacha tushuncha uchun. Dorini ichishdan oldin yo'riqnomani o'qing va shifokor yoki farmatsevt bilan maslahatlashing.</div>

    <div class="page-title"><h2 style="margin:0"><i data-i=hospital></i> Qaysi dorixonalarda bor?</h2></div>
    ${m.offers.length ? `<div class="split">
      <div class="card list-card">
        <div class="toolbar">
          <button class="chip" data-sort="price"><i data-i=wallet></i> Arzonroq</button>
          <button class="chip" data-sort="distance"><i data-i=map-pin></i> Yaqinroq</button>
          <label class="check small"><input type="checkbox" id="onlyOpen"> Faqat hozir ochiq</label>
        </div>
        <div id="offers" class="scroll-list"></div>
      </div>
      <div class="map tall" id="map"></div>
    </div>` : `<div class="card empty"><div class="big"><i data-i=frown></i></div><p>Bu dori hozircha hech bir dorixonada mavjud emas. Quyidagi o'xshash dorilarni ko'ring yoki shifokordan muqobilini so'rang.</p></div>`}

    ${othersSection(m)}
    ${m.analogs.length ? `<div class="section"><h2><i data-i=repeat></i> O'xshash va muqobil dorilar</h2><div class="grid">${m.analogs.map(medCard).join('')}</div></div>` : ''}
  </div>`;

  $('#shareBtn').onclick = async () => {
    const data = { title: m.name, text: `${m.name} — ${m.purpose}`, url: location.href };
    if (navigator.share) navigator.share(data).catch(() => {});
    else { await navigator.clipboard.writeText(location.href); toast('Havola nusxalandi', 'ok'); }
  };
  $('#remindBtn').onclick = () => reminderModal(m.name);
  if ($('#othersGeo')) $('#othersGeo').onclick = async () => { try { await Geo.request(); medicinePage(id); } catch (e) { toast(e.message, 'err'); } };
  $('#mixBtn').onclick = () => { Mix.add(m); location.hash = '#/moslik'; };
  if ($('#alertBtn')) $('#alertBtn').onclick = async () => {
    if (!Auth.user) return goLogin();
    try {
      const r = await api(`/api/me/alerts/${m.id}`, { method: m.alert ? 'DELETE' : 'POST' });
      m.alert = !m.alert;
      $('#alertBtn').innerHTML = m.alert ? '<i data-i=bell-off></i> Obunani bekor qilish' : '<i data-i=bell></i> Kelganda xabar bering';
      if (!m.alert) toast('Obuna bekor qilindi');
      else if (r.telegram) toast('Dori kelishi bilan Telegramga xabar yuboramiz', 'ok');
      else { toast('Obuna bo\'ldingiz. Xabar olish uchun Telegram botni ulang', 'ok'); }
    } catch (e) { toast(e.message, 'err'); }
  };
  if (!m.offers.length) return;

  currentMap = makeMap($('#map'));
  const markers = {};
  const bounds = [];
  m.offers.forEach(o => {
    const kind = o.price === minPrice ? 'best' : o.open_now ? '' : 'closed';
    markers[o.id] = L.marker([o.lat, o.lng], { icon: pinIcon(kind) }).addTo(currentMap)
      .bindPopup(`<b>${esc(o.name)}</b><br>${money(o.price)} · ${hours(o)}<br>${esc(o.address)}<br><a href="${routeLinks(o.lat, o.lng).google}" target="_blank"><i data-i=navigation></i> Yo'nalish</a>`);
    bounds.push([o.lat, o.lng]);
  });
  if (geo) { L.marker([geo.lat, geo.lng], { icon: pinIcon('me', '<i data-i=locate-fixed></i>') }).addTo(currentMap).bindPopup('Siz shu yerdasiz'); bounds.push([geo.lat, geo.lng]); }
  currentMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });

  const renderOffers = () => {
    let list = m.offers.filter(o => !onlyOpen || o.open_now);
    list.sort(sortBy === 'distance' && geo ? (a, b) => a.distance - b.distance : (a, b) => a.price - b.price);
    $$('[data-sort]').forEach(b => b.classList.toggle('active', b.dataset.sort === sortBy));
    $('#offers').innerHTML = list.length ? list.map(o => `
      <div class="offer" data-id="${o.id}">
        <div>
          <h4><span translate="no">${esc(o.name)}</span> ${stars(o.rating, o.reviews)} ${o.price === minPrice ? '<span class="best">★ ENG ARZON</span>' : ''}</h4>
          <div class="small muted"><i data-i=map-pin></i> ${esc(o.address)}${o.distance != null ? ` · <b>${kmText(o.distance)}</b>` : ''}</div>
          <div class="small muted"><i data-i=clock></i> ${hours(o)} ${openBadge(o)} ${o.delivery ? '<span class="badge blue"><i data-i=truck></i> Yetkazish</span>' : ''} · ${o.quantity} dona</div>
        </div>
        <div class="price">${money(o.price)}</div>
        <div class="actions">
          <button class="btn sm" data-cart="${o.id}"><i data-i=shopping-bag></i> Savatga</button>
          <button class="btn sm orange" data-reserve="${o.id}"><i data-i=clipboard-list></i> Bron</button>
          <a class="btn sm light" href="${routeLinks(o.lat, o.lng).google}" target="_blank"><i data-i=navigation></i> Google</a>
          <a class="btn sm light" href="${routeLinks(o.lat, o.lng).yandex}" target="_blank"><i data-i=navigation></i> Yandex</a>
          <a class="btn sm ghost" href="tel:${esc(o.phone.replace(/\s/g, ''))}"><i data-i=phone></i></a>
          <a class="btn sm ghost" href="#/dorixona/${o.id}"><i data-i=info></i></a>
        </div>
      </div>`).join('') : '<div class="empty">Hozir ochiq dorixona yo\'q</div>';
    $$('.offer').forEach(el => el.onclick = e => {
      if (e.target.closest('a,button')) return;
      const mk = markers[el.dataset.id];
      currentMap.setView(mk.getLatLng(), 15); mk.openPopup();
      $$('.offer').forEach(x => x.classList.toggle('hl', x === el));
    });
    $$('[data-reserve]').forEach(b => b.onclick = () => reserveModal(m, m.offers.find(o => o.id == b.dataset.reserve)));
    $$('[data-cart]').forEach(b => b.onclick = () => {
      Cart.add(m, m.offers.find(o => o.id == b.dataset.cart));
      b.innerHTML = '<i data-i=check></i> Savatda'; b.classList.add('light');
      toast(`${m.name} savatga qo'shildi`, 'ok');
    });
  };
  $$('[data-sort]').forEach(b => b.onclick = async () => {
    if (b.dataset.sort === 'distance' && !Geo.get()) {
      try { await Geo.request(); toast('Joylashuv aniqlandi', 'ok'); return medicinePage(id); }
      catch (e) { return toast(e.message, 'err'); }
    }
    sortBy = b.dataset.sort; renderOffers();
  });
  $('#onlyOpen').onchange = e => { onlyOpen = e.target.checked; renderOffers(); };
  renderOffers();
}

function goLogin() {
  toast('Avval tizimga kiring', 'err');
  location.hash = '#/kirish?next=' + encodeURIComponent(location.hash);
}

function reserveModal(m, o) {
  if (!Auth.user) return goLogin();
  const md = modal('<i data-i=shopping-cart></i> Dorini bron qilish', `
    <div class="card" style="margin-bottom:14px;box-shadow:none"><b>${esc(m.name)}</b><div class="muted small">${esc(o.name)} · ${esc(o.address)}</div>
      <div class="small muted"><i data-i=clock></i> ${hours(o)} · Mavjud: ${o.quantity} dona</div></div>
    ${m.prescription ? '<div class="notice" style="margin-bottom:12px"><i data-i=file-text></i> Bu dori retsept bilan beriladi — olishga borganda retseptni olib boring.</div>' : ''}
    <form id="resForm">
      <div class="field"><label>Soni</label><input type="number" name="quantity" min="1" max="${Math.min(10, o.quantity)}" value="1"></div>
      <div class="field"><label>Izoh (ixtiyoriy)</label><input name="note" placeholder="Masalan: soat 18:00 da boraman"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><span>Jami:</span><span class="price" id="total">${money(o.price)}</span></div>
      <button class="btn block">Bronni tasdiqlash</button>
    </form>`);
  const f = $('#resForm', md.el);
  f.quantity.oninput = () => $('#total', md.el).textContent = money(o.price * (parseInt(f.quantity.value) || 1));
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/api/me/reservations', { method: 'POST', body: { ...formData(f), pharmacy_id: o.id, medicine_id: m.id } });
      md.close();
      toast(`Bron #${r.id} qabul qilindi!`, 'ok');
      location.hash = '#/kabinet?tab=bronlar';
    } catch (err) { toast(err.message, 'err'); }
  };
}

function reminderModal(name = '') {
  if (!Auth.user) return goLogin();
  const md = modal("<i data-i=alarm-clock></i> Dori ichish eslatmasi", `
    <p class="muted" style="margin-top:0">Har kuni belgilangan vaqtda Telegram orqali eslatma keladi (Kabinet → Telegram bo'limida botni ulang).</p>
    <form id="remForm">
      <div class="field"><label>Dori nomi</label><input name="medicine_name" value="${esc(name)}" required></div>
      <div class="row"><div class="field"><label>Vaqt</label><input type="time" name="time" value="08:00" required></div>
      <div class="field"><label>Izoh</label><input name="note" placeholder="Ovqatdan keyin, 1 tabletka"></div></div>
      <button class="btn block">Saqlash</button>
    </form>`);
  $('#remForm', md.el).onsubmit = async e => {
    e.preventDefault();
    try { await api('/api/me/reminders', { method: 'POST', body: formData(e.target) }); md.close(); toast("Eslatma qo'shildi", 'ok'); if (parseHash().parts[0] === 'kabinet') router(); }
    catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- dorixonalar xaritasi ----------
// Bazada butun O'zbekiston bo'yicha ~2400 dorixona bor: xaritaning ko'rinib turgan qismidagilari yuklanadi.
const isPartner = p => p.source !== 'osm';
async function pharmaciesPage() {
  const f = { open: false, is24: false, delivery: false, partner: false, q: '' };
  let list = [];
  app.innerHTML = `<div class="container">
    <div class="page-title"><h1><i data-i=map-pin></i> Dorixonalar xaritasi</h1>
      <button class="btn" id="locBtn"><i data-i=target></i> Eng yaqin dorixonalar</button></div>
    <p class="muted" style="margin-top:-6px">Butun O'zbekiston bo'yicha <b>2 400 dan ortiq</b> dorixona. <span class="legend"><span class="dot g"></span> DoriTop hamkori — dori narxlari va bron bor</span> <span class="legend"><span class="dot s"></span> boshqa dorixonalar — manzil va yo'nalish</span></p>
    <div class="split">
      <div class="card list-card">
        <div class="toolbar">
          <input id="phQ" placeholder="Nomi, shahar yoki ko'cha..." style="flex:1;min-width:150px;padding:8px 12px">
          <button class="chip" data-f="open"><i data-i=circle-dot></i> Hozir ochiq</button>
          <button class="chip" data-f="is24"><i data-i=moon></i> 24/7</button>
          <button class="chip" data-f="partner"><i data-i=pill></i> Narxlari bor</button>
          <button class="chip" data-f="delivery"><i data-i=truck></i> Yetkazish</button>
        </div>
        <div class="small muted" id="phCount" style="padding:0 14px 8px"></div>
        <div id="phList" class="scroll-list"></div>
      </div>
      <div class="map tall" id="map"></div>
    </div></div>`;
  const g0 = Geo.get();
  currentMap = makeMap($('#map'), g0 ? [g0.lat, g0.lng] : [41.3111, 69.2797], g0 ? 14 : 12, { preferCanvas: true });
  const layer = L.layerGroup().addTo(currentMap);
  let meMarker = null, markers = {}, loadSeq = 0, shownN = 100;
  const near = () => { const g = Geo.get(); return g ? `&lat=${g.lat}&lng=${g.lng}` : ''; };
  const load = async () => {
    const seq = ++loadSeq;
    const b = currentMap.getBounds();
    const qs = f.q.trim().length >= 2 ? `q=${encodeURIComponent(f.q.trim())}&limit=1500` : `bbox=${[b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(x => x.toFixed(4))}&limit=3000`;
    const res = await api('/api/pharmacies?' + qs + near());
    if (seq !== loadSeq) return; // eskiroq so'rov — tashlab yuboramiz
    list = res; shownN = 100; draw();
  };
  const popup = p => `<b translate="no">${esc(p.name)}</b><br>${esc(p.address)}<br><i data-i=clock></i> ${hours(p)}${isPartner(p) ? ` · ${p.medicines} xil dori` : ''}<br>
    <a href="#/dorixona/${p.id}">Batafsil</a> · <a href="${routeLinks(p.lat, p.lng).google}" target="_blank"><i data-i=navigation></i> Yo'nalish</a>`;
  const draw = () => {
    const shown = list.filter(p => (!f.open || p.open_now) && (!f.is24 || p.is24) && (!f.delivery || p.delivery) && (!f.partner || isPartner(p)));
    layer.clearLayers(); markers = {};
    shown.forEach(p => {
      markers[p.id] = (isPartner(p)
        ? L.marker([p.lat, p.lng], { icon: pinIcon(p.open_now === false ? 'closed' : '', '<i data-i=hospital></i>'), zIndexOffset: 1000 })
        : L.circleMarker([p.lat, p.lng], { radius: 7, color: '#fff', weight: 2, fillColor: p.open_now === false ? '#94a3b8' : '#3b82f6', fillOpacity: .95 })
      ).addTo(layer).bindPopup(popup(p));
    });
    $$('[data-f]').forEach(b => b.classList.toggle('active', f[b.dataset.f]));
    $('#phCount').textContent = shown.length ? `Xaritadagi hududda: ${shown.length} ta dorixona${list.length >= 3000 ? ' (eng yaqin 3000 tasi — kattalashtiring)' : ''}` : '';
    $('#phList').innerHTML = shown.length ? shown.slice(0, shownN).map(p => `
      <div class="offer" data-id="${p.id}">
        <div><h4><i data-i=hospital></i> <span translate="no">${esc(p.name)}</span> ${isPartner(p) ? stars(p.rating, p.reviews) : ''}</h4>
          <div class="small muted"><i data-i=map-pin></i> ${esc(p.address)}${p.district && !p.address.includes(p.district) ? ', ' + esc(p.district) : ''}${p.distance != null ? ` · <b>${kmText(p.distance)}</b>` : ''}</div>
          <div class="small muted"><i data-i=clock></i> ${hours(p)} ${openBadge(p)} ${p.delivery ? '<span class="badge blue"><i data-i=truck></i></span>' : ''}
            ${isPartner(p) ? ` · <span class="badge">${p.medicines} xil dori narxi bilan</span>` : ''}</div></div>
        <div></div>
        <div class="actions">
          ${isPartner(p) ? `<a class="btn sm" href="#/dorixona/${p.id}">Dorilari</a>` : ''}
          <a class="btn sm light" href="${routeLinks(p.lat, p.lng).google}" target="_blank"><i data-i=navigation></i> Yo'nalish</a>
          ${phoneHtml(p)}
        </div></div>`).join('') + (shown.length > shownN ? `<div style="padding:12px;text-align:center"><button class="btn light sm" id="phMore">Yana ko'rsatish (${shown.length - shownN})</button></div>` : '') : `<div class="empty">Bu hududda dorixona topilmadi. Xaritani suring yoki kichiklashtiring.</div>`;
    $('#phMore') && ($('#phMore').onclick = () => { shownN += 100; draw(); });
    $$('#phList .offer').forEach(el => el.onclick = e => {
      if (e.target.closest('a,button')) return;
      const mk = markers[el.dataset.id]; if (!mk) return;
      currentMap.setView(mk.getLatLng(), Math.max(currentMap.getZoom(), 16)); mk.openPopup();
    });
  };
  const showMe = g => {
    if (meMarker) meMarker.remove();
    meMarker = L.marker([g.lat, g.lng], { icon: pinIcon('me', '<i data-i=locate-fixed></i>'), zIndexOffset: 2000 }).addTo(currentMap).bindPopup('Siz shu yerdasiz');
  };
  let tm;
  currentMap.on('moveend', () => { if (f.q.trim().length < 2) { clearTimeout(tm); tm = setTimeout(load, 250); } });
  $$('[data-f]').forEach(b => b.onclick = () => { f[b.dataset.f] = !f[b.dataset.f]; draw(); });
  $('#phQ').oninput = e => {
    f.q = e.target.value; clearTimeout(tm);
    tm = setTimeout(async () => {
      await load();
      if (f.q.trim().length >= 2 && list.length) currentMap.fitBounds(list.slice(0, 30).map(p => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 15 });
    }, 350);
  };
  $('#locBtn').onclick = async () => {
    try {
      const g = await Geo.request();
      showMe(g);
      const top = await api(`/api/pharmacies?lat=${g.lat}&lng=${g.lng}&limit=5`);
      if (top.length) currentMap.fitBounds([[g.lat, g.lng], ...top.map(p => [p.lat, p.lng])], { padding: [50, 50], maxZoom: 16 });
      else currentMap.setView([g.lat, g.lng], 14);
      if (top[0]) toast(`Eng yaqin: ${top[0].name} (${kmText(top[0].distance)})`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
  };
  if (g0) showMe(g0);
  await load();
}

// ---------- bitta dorixona ----------
async function pharmacyPage(id) {
  const p = await api(`/api/pharmacies/${id}?${Geo.qs()}`);
  app.innerHTML = `<div class="container">
    <div class="page-title"><h1><i data-i=hospital></i> <span translate="no">${esc(p.name)}</span></h1><div style="display:flex;gap:8px;align-items:center">${stars(p.rating, p.reviews)}${openBadge(p)}</div></div>
    <div class="split">
      <div class="card">
        <p><i data-i=map-pin></i> <b>Manzil:</b> ${esc(p.address)}${p.district && !p.address.includes(p.district) ? ', ' + esc(p.district) : ''}${p.distance != null ? ` <span class="badge">${kmText(p.distance)}</span>` : ''}</p>
        <p><i data-i=phone></i> <b>Telefon:</b> ${p.phone ? `<a href="tel:${esc(p.phone.replace(/\s/g, ''))}">${esc(p.phone)}</a>` : `<span class="muted">ko'rsatilmagan</span> · <a href="${findLinks(p).yandex}" target="_blank" rel="noopener">Yandex xaritada topish</a> · <a href="${findLinks(p).google}" target="_blank" rel="noopener">Google</a>`}</p>
        <p><i data-i=clock></i> <b>Ish vaqti:</b> ${hours(p)}</p>
        ${p.source === 'osm' ? `<div class="notice" style="margin-bottom:12px"><i data-i=info></i> Bu dorixona hali DoriTop hamkori emas. Quyida <b>taxminiy</b> narxlar (hamkor dorixonalardagi o'rtacha narx) ko'rsatilgan — aniq narx va borligini telefon orqali so'rang. <span class="small muted">Manba: © OpenStreetMap</span></div>` : `<p><i data-i=truck></i> <b>Yetkazib berish:</b> ${p.delivery ? 'Bor' : "Yo'q"}</p>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn" href="${routeLinks(p.lat, p.lng).google}" target="_blank"><i data-i=navigation></i> Google Maps</a>
          <a class="btn light" href="${routeLinks(p.lat, p.lng).yandex}" target="_blank"><i data-i=navigation></i> Yandex Maps</a>
        </div>
      </div>
      <div class="map" id="map" style="height:300px"></div>
    </div>
    ${p.stock.length ? `<div class="page-title"><h2 style="margin:0"><i data-i=pill></i> Mavjud dorilar (${p.stock.length})</h2>
      <input id="stQ" placeholder="Dori qidirish..." style="max-width:260px"></div>
    <div class="card list-card table-wrap"><table><thead><tr><th>Dori</th><th>Kategoriya</th><th>Narx</th><th>Holat</th></tr></thead>
      <tbody id="stBody"></tbody></table></div>` : ''}
    ${p.estimates && p.estimates.length ? `<div class="page-title"><h2 style="margin:0"><i data-i=receipt></i> Taxminiy narxlar (${p.estimates.length})</h2>
      <input id="esQ" placeholder="Dori qidirish..." style="max-width:260px"></div>
    <div class="card list-card table-wrap" style="max-height:480px;overflow:auto"><table><thead><tr><th>Dori</th><th>Kategoriya</th><th>Taxminiy narx</th></tr></thead>
      <tbody id="esBody"></tbody></table></div>` : ''}
    <div class="page-title"><h2 style="margin:0"><i data-i=star></i> Baholar va sharhlar ${p.reviews ? `<span class="muted" style="font-size:16px">${p.rating} / 5 · ${p.reviews} ta</span>` : ''}</h2></div>
    <div class="split">
      <div class="card" id="revForm"></div>
      <div class="card list-card scroll-list" style="max-height:420px">${p.review_list.length ? p.review_list.map(r => `
        <div class="review"><div><b>${esc(r.user_name)}</b> <span class="stars">${'★'.repeat(r.rating)}<span class="off">${'★'.repeat(5 - r.rating)}</span></span>
          <span class="small muted">${esc(r.created_at.slice(0, 10))}</span></div>${r.text ? `<p>${esc(r.text)}</p>` : ''}</div>`).join('')
        : '<div class="empty">Hali sharh yo\'q. Birinchi bo\'lib baho bering!</div>'}</div>
    </div></div>`;
  const mine = p.review_list.find(r => r.mine);
  const rf = $('#revForm');
  if (!Auth.user) rf.innerHTML = `<h3 style="margin-top:0">Dorixonaga baho bering</h3><p class="muted">Baho qoldirish uchun tizimga kiring.</p><button class="btn" id="revLogin">Kirish</button>`;
  else {
    let rating = mine?.rating || 0;
    rf.innerHTML = `<h3 style="margin-top:0">${mine ? 'Sizning bahoyingiz' : 'Dorixonaga baho bering'}</h3>
      <div class="star-pick" id="starPick">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-star="${i}">★</button>`).join('')}</div>
      <div class="field"><textarea id="revText" placeholder="Xizmat, narxlar, navbat haqida fikringiz (ixtiyoriy)">${esc(mine?.text || '')}</textarea></div>
      <div class="row"><button class="btn" id="revSave">Saqlash</button>${mine ? '<button class="btn ghost" id="revDel">O\'chirish</button>' : ''}</div>`;
    const paint = () => $$('[data-star]', rf).forEach(b => b.classList.toggle('on', +b.dataset.star <= rating));
    $$('[data-star]', rf).forEach(b => b.onclick = () => { rating = +b.dataset.star; paint(); });
    paint();
    $('#revSave').onclick = async () => {
      try { await api('/api/me/reviews', { method: 'POST', body: { pharmacy_id: p.id, rating, text: $('#revText').value } }); toast('Rahmat! Bahoyingiz saqlandi', 'ok'); router(); }
      catch (e) { toast(e.message, 'err'); }
    };
    if ($('#revDel')) $('#revDel').onclick = async () => { await api(`/api/me/reviews/${p.id}`, { method: 'DELETE' }); toast("O'chirildi"); router(); };
  }
  if ($('#revLogin')) $('#revLogin').onclick = goLogin;
  currentMap = makeMap($('#map'), [p.lat, p.lng], 15);
  L.marker([p.lat, p.lng], { icon: pinIcon('', '<i data-i=hospital></i>') }).addTo(currentMap).bindPopup(`<span translate="no">${esc(p.name)}</span>`).openPopup();
  const draw = q => $('#stBody').innerHTML = p.stock.filter(s => !q || s.name.toLowerCase().includes(q.toLowerCase())).map(s => `
    <tr><td><a href="#/dori/${s.id}"><b>${esc(s.name)}</b></a><div class="small muted">${esc(s.form)}</div></td><td>${esc(s.category)}</td>
    <td class="price">${money(s.price)}</td><td>${s.quantity > 0 ? `<span class="badge">Bor (${s.quantity})</span>` : '<span class="badge gray">Tugagan</span>'}</td></tr>`).join('');
  if ($('#stQ')) { $('#stQ').oninput = e => draw(e.target.value); draw(''); }
  if ($('#esQ')) {
    const es = q => $('#esBody').innerHTML = p.estimates.filter(s => !q || s.name.toLowerCase().includes(q.toLowerCase())).map(s => `
      <tr><td><a href="#/dori/${s.id}"><b>${esc(s.name)}</b></a><div class="small muted">${esc(s.form)}</div></td><td>${esc(s.category)}</td>
      <td class="price est">${s.avg_price ? '~' + money(s.avg_price) : '—'}</td></tr>`).join('');
    $('#esQ').oninput = e => es(e.target.value); es('');
  }
}

// ---------- dorilar mosligi ----------
const LEVELS = { xavfli: ['<i data-i=octagon-x></i> Xavfli', 'danger'], ehtiyot: ['<i data-i=triangle-alert></i> Ehtiyot bo\'ling', 'warn'], maslahat: ['<i data-i=lightbulb></i> Maslahat', 'tip'] };
async function interactionsPage() {
  app.innerHTML = `<div class="container">
    <div class="page-title"><h1><i data-i=scale></i> Dorilar mosligini tekshirish</h1></div>
    <p class="muted" style="margin-top:-8px">Birga ichmoqchi bo'lgan dorilaringizni qo'shing — bir xil modda takrorlanishi va xavfli birikmalar haqida ogohlantiramiz.</p>
    <div class="card" style="margin-bottom:16px">
      <form class="search-box" id="mixForm" autocomplete="off" style="box-shadow:none;margin:0">
        <input id="mixInput" placeholder="Dori nomini yozing va ro'yxatdan tanlang...">
        <div class="suggest" id="mixSuggest" hidden></div>
      </form>
      <div class="chips" id="mixChips" style="margin-top:12px"></div>
      ${Auth.user ? '<button class="btn sm ghost" id="mixFav" style="margin-top:8px"><i data-i=heart></i> Belgilaganlarimni qo\'shish</button>' : ''}
    </div>
    <div id="mixResult"></div>
    <div class="notice" style="margin-top:14px"><i data-i=stethoscope></i> Bu tekshiruv faqat asosiy, ko'p uchraydigan holatlarni qamraydi. "Xavf topilmadi" degani 100% xavfsiz degani emas — doimo shifokor yoki farmatsevtdan so'rang.</div>
  </div>`;
  const input = $('#mixInput'), box = $('#mixSuggest');
  let timer;
  const draw = async () => {
    const list = Mix.get();
    $('#mixChips').innerHTML = list.length ? list.map(m => `<span class="chip active"><i data-i=pill></i> ${esc(m.name)} <button class="chip-x" data-rm="${m.id}" title="Olib tashlash"><i data-i=x></i></button></span>`).join('')
      + (list.length > 1 ? '<button class="chip" id="mixClear">Hammasini tozalash</button>' : '') : '<span class="muted">Hali dori tanlanmadi</span>';
    $$('[data-rm]').forEach(b => b.onclick = () => { Mix.remove(+b.dataset.rm); draw(); });
    if ($('#mixClear')) $('#mixClear').onclick = () => { Mix.set([]); draw(); };
    const out = $('#mixResult');
    if (list.length < 2) { out.innerHTML = `<div class="card empty"><div class="big"><i data-i=pill></i><i data-i=plus></i><i data-i=pill></i></div><p>Tekshirish uchun kamida 2 ta dori qo'shing.</p></div>`; return; }
    const r = await api('/api/interactions', { method: 'POST', body: { ids: list.map(m => m.id) } });
    out.innerHTML = (r.warnings.length ? r.warnings.map(w => `<div class="card mix ${LEVELS[w.level][1]}">
        <div class="mix-head"><b>${LEVELS[w.level][0]}</b><span>${w.medicines.map(esc).join(' + ')}</span></div><p>${esc(w.text)}</p></div>`).join('')
      : `<div class="card mix ok"><div class="mix-head"><b><i data-i=circle-check></i> Ma'lum xavfli birikma topilmadi</b></div><p>Tanlangan dorilar orasida bizning bazamizdagi ogohlantirishlar yo'q. Baribir har bir dorining yo'riqnomasini o'qing.</p></div>`)
      + r.notes.map(n => `<div class="card mix tip"><p><i data-i=file-text></i> ${esc(n)}</p></div>`).join('');
  };
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) { box.hidden = true; return; }
      const list = await api('/api/suggest?q=' + encodeURIComponent(q)).catch(() => []);
      box.innerHTML = list.map(m => `<a href="#" data-add='${esc(JSON.stringify(m))}'><span><i data-i=pill></i> ${esc(m.name)}</span><small>${esc(m.category)}</small></a>`).join('');
      box.hidden = !list.length;
    }, 180);
  };
  box.onclick = e => {
    const a = e.target.closest('[data-add]'); if (!a) return;
    e.preventDefault();
    Mix.add(JSON.parse(a.dataset.add)); input.value = ''; box.hidden = true; draw();
  };
  $('#mixForm').onsubmit = e => { e.preventDefault(); const first = $('[data-add]', box); if (first) first.click(); };
  if ($('#mixFav')) $('#mixFav').onclick = async () => { (await api('/api/me/favorites')).forEach(m => Mix.add(m)); draw(); };
  draw();
}

// ---------- kirish / ro'yxatdan o'tish ----------
function authPage(next) {
  if (Auth.user) { location.hash = next || '#/kabinet'; return; }
  let mode = 'login';
  const render = () => {
    app.innerHTML = `<div class="container"><div class="card auth-box">
      <div class="tabs"><button data-m="login" class="${mode === 'login' ? 'active' : ''}">Kirish</button><button data-m="register" class="${mode === 'register' ? 'active' : ''}">Ro'yxatdan o'tish</button></div>
      <form id="authForm">
        ${mode === 'register' ? '<div class="field"><label>Ismingiz</label><input name="name" required placeholder="Ism Familiya"></div>' : ''}
        <div class="field"><label>Telefon raqam</label><input name="phone" required placeholder="+998 90 123 45 67" inputmode="tel"></div>
        <div class="field"><label>Parol</label><input name="password" type="password" required minlength="6" placeholder="Kamida 6 belgi"></div>
        <button class="btn block">${mode === 'login' ? 'Kirish' : "Ro'yxatdan o'tish"}</button>
      </form>
      <p class="small muted" style="text-align:center;margin-bottom:0">Hisob orqali buyurtma berish, bron qilish va eslatmalardan foydalanasiz.</p>
    </div></div>`;
    $$('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
    $('#authForm').onsubmit = async e => {
      e.preventDefault();
      try {
        const r = await api('/api/auth/' + mode, { method: 'POST', body: formData(e.target) });
        Auth.set(r.token, r.user);
        toast(`Xush kelibsiz, ${r.user.name}!`, 'ok');
        location.hash = next || '#/kabinet';
      } catch (err) { toast(err.message, 'err'); }
    };
  };
  render();
}

// ---------- shaxsiy kabinet ----------
const STATUS = { yangi: ['<i data-i=clock></i> Yangi', 'yellow'], tayyor: ['<i data-i=circle-check></i> Tayyor', ''], 'olib ketildi': ['<i data-i=package></i> Olib ketildi', 'blue'], bekor: ['<i data-i=circle-x></i> Bekor', 'gray'] };
async function cabinetPage(tab) {
  if (!Auth.user) { location.hash = '#/kirish?next=' + encodeURIComponent('#/kabinet'); return; }
  const me = await api('/api/auth/me');
  Auth.set(Auth.token, me);
  const tabs = [['buyurtmalar', '<i data-i=shopping-bag></i> Buyurtmalarim'], ['bronlar', '<i data-i=clipboard-list></i> Bronlarim'], ['sevimlilar', '<i data-i=heart></i> <i data-i=bell></i>'], ['eslatmalar', '<i data-i=alarm-clock></i> Eslatmalar'], ['telegram', '<i data-i=bot></i> Telegram'], ['profil', '<i data-i=user></i> Profil']];
  app.innerHTML = `<div class="container">
    <div class="page-title"><h1>Salom, ${esc(me.name)}!</h1>${me.role === 'admin' ? '<a class="btn" href="/admin.html"><i data-i=settings></i> Admin panel</a>' : ''}</div>
    <div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'active' : ''}">${t}</button>`).join('')}</div>
    <div id="tabBody"><div class="spinner"></div></div></div>`;
  $$('[data-tab]').forEach(b => b.onclick = () => location.hash = '#/kabinet?tab=' + b.dataset.tab);
  const body = $('#tabBody');

  if (tab === 'buyurtmalar') await ordersTab(body);

  if (tab === 'bronlar') {
    const list = await api('/api/me/reservations');
    body.innerHTML = list.length ? `<div class="card list-card table-wrap"><table>
      <thead><tr><th>#</th><th>Dori</th><th>Dorixona</th><th>Soni</th><th>Summa</th><th>Holat</th><th>Sana</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr><td>${r.id}</td><td><a href="#/dori/${r.medicine_id}"><b>${esc(r.medicine)}</b></a></td>
        <td>${esc(r.pharmacy)}<div class="small muted">${esc(r.address)}</div></td><td>${r.quantity}</td><td class="price">${money(r.price)}</td>
        <td><span class="badge ${STATUS[r.status]?.[1]}">${STATUS[r.status]?.[0] || r.status}</span></td><td class="small">${esc(r.created_at)}</td>
        <td style="white-space:nowrap"><a class="btn sm light" href="${routeLinks(r.lat, r.lng).google}" target="_blank"><i data-i=navigation></i></a>
          ${['yangi', 'tayyor'].includes(r.status) ? `<button class="btn sm ghost" data-cancel="${r.id}">Bekor qilish</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="card empty"><div class="big"><i data-i=clipboard-list></i></div><p>Hali bronlar yo'q. Dorini toping va «Bron qilish» tugmasini bosing.</p><a class="btn" href="#/">Dori qidirish</a></div>`;
    $$('[data-cancel]').forEach(b => b.onclick = async () => {
      if (!await confirmBox('Bronni bekor qilasizmi?')) return;
      try { await api(`/api/me/reservations/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Bron bekor qilindi'); router(); } catch (e) { toast(e.message, 'err'); }
    });
  }

  if (tab === 'sevimlilar') {
    const [list, alerts] = await Promise.all([api('/api/me/favorites'), api('/api/me/alerts')]);
    body.innerHTML = (list.length ? `<div class="grid">${list.map(medCard).join('')}</div>
        ${list.length > 1 ? '<button class="btn ghost" id="favMix" style="margin-top:14px"><i data-i=scale></i> Bularni birga ichish mumkinmi? Tekshirish</button>' : ''}`
      : `<div class="card empty"><div class="big"><i data-i=heart></i></div><p>Dori rasmidagi <i data-i=heart></i> yurakchani bosing — o'sha dorilar shu yerda saqlanadi.</p></div>`) +
      `<h3 style="margin-top:28px"><i data-i=bell></i> Kutayotgan dorilarim</h3>` +
      (alerts.length ? `<div class="card list-card">${alerts.map(a => `<div class="offer"><div><h4><a href="#/dori/${a.id}">${esc(a.name)}</a></h4>
          <div class="small muted">${a.pharmacies ? `<i data-i=circle-check></i> Hozir ${a.pharmacies} ta dorixonada bor` : 'Hali hech qayerda yo\'q — kelishi bilan xabar beramiz'}</div></div><div></div>
          <div class="actions"><button class="btn sm ghost" data-unalert="${a.id}">Bekor qilish</button></div></div>`).join('')}</div>`
        : '<p class="muted">Yo\'q. Mavjud bo\'lmagan dori sahifasida «<i data-i=bell></i> Kelganda xabar bering» tugmasini bosing.</p>');
    if ($('#favMix')) $('#favMix').onclick = () => { Mix.set(list.slice(0, 10)); location.hash = '#/moslik'; };
    $$('[data-unalert]').forEach(b => b.onclick = async () => { await api(`/api/me/alerts/${b.dataset.unalert}`, { method: 'DELETE' }); router(); });
  }

  if (tab === 'eslatmalar') {
    const list = await api('/api/me/reminders');
    body.innerHTML = `<div class="card">
      ${!me.telegram ? `<div class="notice" style="margin-bottom:14px">Eslatmalar Telegram orqali keladi. <a href="#/kabinet?tab=telegram"><b>Botni ulang →</b></a></div>` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0">Dori ichish jadvali</h3><button class="btn sm" id="addRem">+ Eslatma</button></div>
      ${list.length ? `<table><tbody>${list.map(r => `<tr><td style="font-size:20px;width:80px"><b>${r.time}</b></td>
        <td><b>${esc(r.medicine_name)}</b><div class="small muted">${esc(r.note)}</div></td>
        <td style="width:120px"><label class="check"><input type="checkbox" data-toggle="${r.id}" ${r.active ? 'checked' : ''}> Faol</label></td>
        <td style="width:60px"><button class="btn sm ghost" data-del="${r.id}"><i data-i=trash-2></i></button></td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">Hali eslatma yo\'q.</p>'}</div>`;
    $('#addRem').onclick = () => reminderModal();
    $$('[data-toggle]').forEach(c => c.onchange = () => api(`/api/me/reminders/${c.dataset.toggle}`, { method: 'PATCH', body: { active: c.checked } }).then(() => toast('Saqlandi', 'ok')));
    $$('[data-del]').forEach(b => b.onclick = async () => { await api(`/api/me/reminders/${b.dataset.del}`, { method: 'DELETE' }); router(); });
  }

  if (tab === 'telegram') {
    const cfg = await api('/api/config');
    body.innerHTML = `<div class="card" style="max-width:640px">
      <h3 style="margin-top:0"><i data-i=bot></i> Telegram bot</h3>
      ${me.telegram ? `<p><span class="badge"><i data-i=circle-check></i> Ulangan</span> Bronlar holati va dori eslatmalari Telegramga keladi.</p>
          <button class="btn ghost" id="unlink">Uzib qo'yish</button>`
        : `<p class="muted">Botni ulasangiz: bron tayyor bo'lganda xabar olasiz, dori ichish vaqtini eslatib turadi, botda ham dori qidira olasiz.</p>
          ${cfg.bot_username ? '' : '<div class="notice" style="margin-bottom:12px">Bot hozircha sozlanmagan (administrator .env faylida BOT_TOKEN ni kiritishi kerak).</div>'}
          <button class="btn" id="getCode"><i data-i=key-round></i> Ulash kodini olish</button><div id="codeBox" style="margin-top:14px"></div>`}
    </div>`;
    if ($('#unlink')) $('#unlink').onclick = async () => { await api('/api/me/telegram-unlink', { method: 'POST' }); toast('Uzildi'); router(); };
    if ($('#getCode')) $('#getCode').onclick = async () => {
      const r = await api('/api/me/telegram-code', { method: 'POST' });
      $('#codeBox').innerHTML = `<div class="card" style="box-shadow:none;text-align:center">
        <div class="muted">Sizning kodingiz:</div><div style="font-size:38px;font-weight:800;letter-spacing:6px">${r.code}</div>
        ${r.bot_username ? `<a class="btn" href="https://t.me/${r.bot_username}?start=${r.code}" target="_blank">Telegramda ochish va ulash</a>
          <p class="small muted">Yoki @${r.bot_username} botiga shu kodni yuboring. Keyin sahifani yangilang.</p>` : ''}</div>`;
    };
  }

  if (tab === 'profil') {
    body.innerHTML = `<div class="card" style="max-width:520px"><form id="profForm">
      <div class="field"><label>Ism</label><input name="name" value="${esc(me.name)}"></div>
      <div class="field"><label>Telefon</label><input value="${esc(me.phone)}" disabled></div>
      <h4>Parolni o'zgartirish</h4>
      <div class="row"><div class="field"><label>Eski parol</label><input type="password" name="old_password"></div>
      <div class="field"><label>Yangi parol</label><input type="password" name="new_password" minlength="6"></div></div>
      <div class="row"><button class="btn">Saqlash</button><button type="button" class="btn danger" id="logout">Chiqish</button></div>
    </form></div>
    <div class="card danger-zone" style="max-width:520px;margin-top:16px">
      <h4 style="margin-top:0"><i data-i=trash-2></i> Hisobni o'chirish</h4>
      <p class="small muted">Hisobingiz va unga bog'liq hamma ma'lumot (buyurtmalar, bronlar, eslatmalar, belgilangan dorilar, sharhlar) butunlay o'chiriladi. Buni qaytarib bo'lmaydi.</p>
      <form id="delForm" class="row" style="align-items:flex-end"><div class="field" style="margin:0"><label>Parolingiz</label><input type="password" name="password" required></div>
        <button class="btn danger">Hisobni o'chirish</button></form>
      <p class="small muted" style="margin-bottom:0"><a href="/maxfiylik" target="_blank">Maxfiylik siyosati</a></p>
    </div>`;
    $('#delForm').onsubmit = async e => {
      e.preventDefault();
      if (!await confirmBox("Hisobingiz butunlay o'chirilsinmi? Buni qaytarib bo'lmaydi.")) return;
      try { await api('/api/me', { method: 'DELETE', body: formData(e.target) }); Auth.clear(); localStorage.removeItem('cart'); toast("Hisobingiz o'chirildi", 'ok'); location.hash = '#/'; }
      catch (err) { toast(err.message, 'err'); }
    };
    $('#profForm').onsubmit = async e => {
      e.preventDefault();
      try { const u = await api('/api/me', { method: 'PATCH', body: formData(e.target) }); Auth.set(Auth.token, u); toast('Saqlandi', 'ok'); router(); }
      catch (err) { toast(err.message, 'err'); }
    };
    $('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); Auth.clear(); location.hash = '#/'; };
  }
}

// ---------- ilova sifatida o'rnatish (PWA) ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('#installBtn').hidden = false; });
$('#installBtn').onclick = async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null; $('#installBtn').hidden = true;
};

router();

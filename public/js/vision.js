// DoriTop — ko'rishni tekshirish (uyda taxminiy tekshiruv; ko'z shifokori ko'rigini almashtirmaydi)
// Testlar: ko'rish o'tkirligi (E-test), astigmatizm, Amsler to'ri, rang ajratish. Bosh qismida 3D ko'z modeli (Three.js).

const Vision = {
  get pxmm() { return parseFloat(localStorage.getItem('pxmm')) || 0; },   // ekranning 1 mm dagi CSS pikseli
  set pxmm(v) { localStorage.setItem('pxmm', String(v)); },
  get all() { try { return JSON.parse(localStorage.getItem('vision')) || {}; } catch { return {}; } },
  save(key, val) { const a = this.all; a[key] = { ...val, date: new Date().toLocaleDateString('ru-RU') }; localStorage.setItem('vision', JSON.stringify(a)); },
  clear() { localStorage.removeItem('vision'); },
};
const EYES = { r: "O'ng ko'z", l: "Chap ko'z" };
const OTHER = { r: 'Chap', l: "O'ng" };
const ACUITY = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
const ARCMIN5 = Math.tan(5 / 60 * Math.PI / 180); // 1.0 ko'rishda harf balandligi 5 burchak daqiqasiga teng
const TESTS = [
  { key: 'acuity', icon: 'eye', title: "Ko'rish o'tkirligi", desc: "«E» harfi qaysi tomonga qaraganini toping. Natija shifokordagi kabi 0.1–1.0 shkalada.", time: '3–4 daqiqa' },
  { key: 'astig', icon: 'crosshair', title: 'Astigmatizm', desc: "Nur chiziqlari bir xil ko'rinadimi — ko'z gavhari va shox parda notekisligi.", time: '1 daqiqa' },
  { key: 'amsler', icon: 'grid-3x3', title: "Amsler to'ri", desc: "To'r chiziqlari qiyshaymaganmi — ko'zning to'r pardasi (makula) holati.", time: '1 daqiqa' },
  { key: 'color', icon: 'palette', title: 'Rang ajratish', desc: "Rangli nuqtalar ichidagi raqamni toping — daltonizm belgilari.", time: '1 daqiqa' },
];
let eye3d = null;     // 3D ko'z (faqat bosh qismida)
let queue = [];       // "Ko'rishni o'lchash" bosilganda ketma-ket o'tadigan testlar
const runTest = key => ({ acuity: acuityTest, astig: astigTest, amsler: amslerTest, color: colorTest })[key]();

// ---------- umumiy ----------
async function visionPage() {
  app.innerHTML = `<div class="container"><div id="vRoot"></div></div>`;
  window.pageCleanup = stop3d;
  queue = [];
  showVisionHome();
}
function stop3d() { if (eye3d) { eye3d.dispose(); eye3d = null; } }
function stepView(html) {
  stop3d();
  $('#vRoot').innerHTML = `<div class="v-step">${html}</div>`;
  window.scrollTo(0, 0);
}
const stepHead = (title, sub = '') => `<div class="v-head">
  <button class="btn sm ghost" data-exit><i data-i=chevron-left></i> Testlar</button>
  <div><h2>${title}</h2>${sub ? `<div class="small muted">${sub}</div>` : ''}</div></div>`;
function bindExit() { $$('[data-exit]').forEach(b => b.onclick = () => { queue = []; showVisionHome(); }); }
const fmtV = v => v ? v.toFixed(1) : '—';
function nextTest() {
  const key = queue.shift();
  if (key) runTest(key); else showVisionHome(true);
}
function finishTest(msg) {
  if (queue.length) { toast(msg + " Keyingi testga o'tamiz", 'ok'); nextTest(); }
  else { toast(msg, 'ok'); showVisionHome(true); }
}

// ---------- natijalarni baholash ----------
function acuityInfo(v) {
  if (v >= 0.9) return ['ok', "Me'yorida"];
  if (v >= 0.5) return ['warn', 'Biroz pasaygan'];
  return ['danger', 'Sezilarli pasaygan'];
}
function assess(all) {
  const out = [];
  const a = all.acuity;
  if (a) {
    const worst = Math.min(a.r || 0, a.l || 0);
    if (worst < 0.5) out.push(['danger', "Ko'rish o'tkirligi sezilarli past. Ko'z shifokoriga (oftalmolog) albatta ko'rining — ko'zoynak yoki davolash kerak bo'lishi mumkin."]);
    else if (worst < 0.9) out.push(['warn', "Ko'rish biroz pasaygan. Yaqin vaqtda oftalmologda ko'rikdan o'ting."]);
    if (a.r && a.l && Math.abs(a.r - a.l) >= 0.3) out.push(['warn', "Ikki ko'z orasida farq katta — bu shifokorga ko'rinish uchun muhim belgi."]);
  }
  const am = all.amsler;
  if (am && (!am.r || !am.l)) out.push(['danger', "Amsler to'rida qiyshiq yoki yo'qolgan joy ko'rindi — bu to'r parda (makula) muammosi belgisi bo'lishi mumkin. Tez orada oftalmologga murojaat qiling!"]);
  const as = all.astig;
  if (as && (!as.r || !as.l)) out.push(['warn', "Astigmatizm belgilari bor. Oftalmolog maxsus ko'zoynak yoki linza tavsiya qilishi mumkin."]);
  const c = all.color;
  if (c && c.score < c.total - 1) out.push(['warn', "Ba'zi ranglarni ajratishda qiyinchilik bor (daltonizm belgisi). Aniq tashxis uchun shifokorda Ishihara jadvali bilan tekshiring."]);
  if (!out.length && Object.keys(all).length) out.push(['ok', "Muammo belgilari topilmadi. Baribir yiliga bir marta ko'z shifokorida tekshirilib turing."]);
  return out;
}
function resultLine(key, all) {
  const r = all[key];
  if (!r) return `<span class="badge gray">Hali o'tilmagan</span>`;
  if (key === 'acuity') return `<span class="badge ${Math.min(r.r, r.l) >= 0.9 ? '' : 'yellow'}">O'ng ${fmtV(r.r)} · Chap ${fmtV(r.l)}</span>`;
  if (key === 'color') return `<span class="badge ${r.score >= r.total - 1 ? '' : 'yellow'}">${r.score} / ${r.total} to'g'ri</span>`;
  return (r.r && r.l) ? `<span class="badge">Me'yorida</span>` : `<span class="badge red">Belgi bor: ${[!r.r && "o'ng", !r.l && 'chap'].filter(Boolean).join(', ')}</span>`;
}

// ---------- bosh qism ----------
function showVisionHome(scrollToResult = false) {
  const all = Vision.all;
  const notes = assess(all);
  const ac = all.acuity;
  stepView(`
  <section class="card v-hero">
    <div class="v-hero-text">
      <span class="badge"><i data-i=eye></i> Uyda ko'z tekshiruvi</span>
      <h1>Ko'rishingizni 5 daqiqada o'lchang</h1>
      <p class="muted">4 ta test: o'tkirlik, astigmatizm, to'r parda va rang ajratish. Ko'zoynak yoki linza taqsangiz — taqib turib tekshiring. Xona yorug' bo'lsin, ekran yorqinligini oshiring.</p>
      <button class="btn v-start" id="vStartAll"><i data-i=eye></i> Ko'rishni o'lchash</button>
      <div class="small muted" style="margin-top:10px">Bosing — testlar ketma-ket boshlanadi</div>
    </div>
    <div class="v-eye3d" id="eye3d"><div class="v-eye-hint small">Sichqoncha yoki barmoq bilan ko'zni boshqaring</div></div>
  </section>

  <h2 style="margin-top:28px">Testlar</h2>
  <div class="v-tests">${TESTS.map(t => `
    <button class="card v-test tilt" data-test="${t.key}">
      <div class="v-test-ic"><i data-i=${t.icon}></i></div>
      <h3>${t.title}</h3><p>${t.desc}</p>
      <div class="v-test-foot"><span class="small muted"><i data-i=clock></i> ${t.time}</span>${resultLine(t.key, all)}</div>
    </button>`).join('')}</div>

  ${Object.keys(all).length ? `<div class="card v-summary" id="vSummary">
    <div class="v-summary-head"><h2 style="margin:0"><i data-i=clipboard-list></i> Natijalaringiz</h2>
      <div class="row no-print" style="flex:0"><button class="btn sm light" id="vPrint"><i data-i=printer></i> Chop etish</button><button class="btn sm ghost" id="vClear"><i data-i=rotate-ccw></i> Tozalash</button></div></div>
    <table><tbody>
      ${ac ? `<tr><td><b>Ko'rish o'tkirligi</b><div class="small muted">${ac.date} · ${ac.dist / 10} sm masofadan</div></td>
        <td>O'ng: <b>${fmtV(ac.r)}</b> <span class="small muted">${ac.r ? acuityInfo(ac.r)[1] : ac.rMin + ' dan past'}</span><br>
            Chap: <b>${fmtV(ac.l)}</b> <span class="small muted">${ac.l ? acuityInfo(ac.l)[1] : ac.lMin + ' dan past'}</span>
            ${ac.limited ? `<div class="small muted">Ekran shu darajagacha ko'rsata oldi — aniqroq natija uchun uzoqroq masofadan tekshiring.</div>` : ''}</td></tr>` : ''}
      ${['astig', 'amsler'].filter(k => all[k]).map(k => `<tr><td><b>${TESTS.find(t => t.key === k).title}</b><div class="small muted">${all[k].date}</div></td>
        <td>O'ng: <b>${all[k].r ? "me'yorida" : 'belgi bor'}</b><br>Chap: <b>${all[k].l ? "me'yorida" : 'belgi bor'}</b></td></tr>`).join('')}
      ${all.color ? `<tr><td><b>Rang ajratish</b><div class="small muted">${all.color.date}</div></td><td><b>${all.color.score} / ${all.color.total}</b> to'g'ri${all.color.control ? '' : `<div class="small muted">Nazorat jadvali ham topilmadi — ekran yoki yoritish yomon bo'lishi mumkin.</div>`}</td></tr>` : ''}
    </tbody></table>
    ${notes.map(([lv, t]) => `<div class="card mix ${lv === 'ok' ? 'ok' : lv === 'danger' ? 'danger' : 'warn'}"><p>${esc(t)}</p></div>`).join('')}
  </div>` : ''}

  <div id="eyeMeds"></div>

  <div class="card v-tips">
    <h3 style="margin-top:0"><i data-i=lightbulb></i> Ko'zni asrash bo'yicha maslahatlar</h3>
    <ul>
      <li><b>20-20-20 qoidasi:</b> har 20 daqiqada 20 soniya davomida 6 metr uzoqqa qarang.</li>
      <li>Ekran ko'zdan 50–70 sm uzoqlikda va ko'z sathidan biroz pastda bo'lsin.</li>
      <li>Ekranga qaraganda ko'p pirpirating — ko'z qurishining oldi olinadi.</li>
      <li>Qorong'ida telefonga uzoq qaramang, xona yoritilgan bo'lsin.</li>
      <li>Quyoshli kunda UV himoyali ko'zoynak taqing.</li>
      <li>40 yoshdan keyin ko'z ichki bosimini (glaukoma) yiliga bir marta tekshirtiring.</li>
    </ul>
    <button class="btn sm light" id="vRemind"><i data-i=alarm-clock></i> Ko'zga dam berish eslatmasini qo'yish</button>
  </div>
  <div class="notice" style="margin-top:14px"><i data-i=stethoscope></i> Bu uyda o'tkaziladigan taxminiy tekshiruv. U ko'z shifokori ko'rigini almashtirmaydi. Ko'z birdan xiralashsa, og'risa yoki qizarsa — darhol shifokorga murojaat qiling.</div>`);

  $('#vStartAll').onclick = async () => {
    $('#vStartAll').disabled = true;
    if (eye3d) await eye3d.zoomIn();
    queue = TESTS.map(t => t.key);
    nextTest();
  };
  $$('[data-test]').forEach(b => b.onclick = () => { queue = []; runTest(b.dataset.test); });
  bindTilt();
  if ($('#vPrint')) $('#vPrint').onclick = () => window.print();
  if ($('#vClear')) $('#vClear').onclick = async () => { if (await confirmBox("Natijalarni o'chirasizmi?")) { Vision.clear(); showVisionHome(); } };
  $('#vRemind').onclick = () => reminderModal("Ko'zga dam: 20 soniya uzoqqa qarang");
  api('/api/medicines?category=' + encodeURIComponent("Ko'z tomchisi")).then(list => {
    if (list.length && $('#eyeMeds')) $('#eyeMeds').innerHTML = `<h2 style="margin-top:28px"><i data-i=pill></i> Ko'z uchun dorilar</h2>
      <div class="grid">${list.map(medCard).join('')}</div>
      <p class="small muted">Ko'z tomchilarini shifokor maslahatisiz uzoq muddat ishlatmang.</p>`;
  }).catch(() => {});
  const holder = $('#eye3d');
  mountEye3d(holder).then(e => { if (e && holder.isConnected) eye3d = e; else e?.dispose(); });
  if (scrollToResult && $('#vSummary')) setTimeout(() => $('#vSummary')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
}

// kartochkalarni sichqoncha tomon 3D egish
function bindTilt() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $$('.tilt').forEach(el => {
    el.onpointermove = e => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(700px) rotateX(${-y * 10}deg) rotateY(${x * 12}deg) translateZ(6px)`;
    };
    el.onpointerleave = () => { el.style.transform = ''; };
  });
}

// ---------- 3D ko'z (Three.js) ----------
function eyeTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const sg = g.createLinearGradient(0, 0, 0, 512);
  sg.addColorStop(0, '#e7e1dc'); sg.addColorStop(0.5, '#fbf9f6'); sg.addColorStop(1, '#e4ded8');
  g.fillStyle = sg; g.fillRect(0, 0, 1024, 512);
  // qon tomirchalari (orqadan qorachiq tomon)
  for (let i = 0; i < 34; i++) {
    let x = 512 + (Math.random() - 0.5) * 900, y = 256 + (Math.random() - 0.5) * 420;
    if (Math.abs(x - 256) < 170) x += 340;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 14; k++) {
      x += (256 - x) * 0.07 + (Math.random() - 0.5) * 22; y += (256 - y) * 0.06 + (Math.random() - 0.5) * 22;
      g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(185, 55, 55, ${0.12 + Math.random() * 0.2})`; g.lineWidth = 2.2 * Math.random() + 0.6; g.stroke();
  }
  // kamalak parda (iris): sharning old tomoni teksturada u=0.25 ga to'g'ri keladi
  const cx = 256, cy = 256, R = 80;
  const ig = g.createRadialGradient(cx, cy, 18, cx, cy, R);
  ig.addColorStop(0, '#0a3a31'); ig.addColorStop(0.3, '#0f7a5f'); ig.addColorStop(0.62, '#1db089'); ig.addColorStop(0.86, '#0d6b55'); ig.addColorStop(1, '#052a24');
  g.fillStyle = ig; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 260; i++) { // iris tolalari
    const a = Math.random() * Math.PI * 2, r1 = 30 + Math.random() * 10, r2 = 55 + Math.random() * 24, a2 = a + (Math.random() - 0.5) * 0.15;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2);
    g.strokeStyle = Math.random() < 0.5 ? `rgba(200,255,230,${0.08 + Math.random() * 0.14})` : `rgba(0,30,25,${0.1 + Math.random() * 0.2})`;
    g.lineWidth = 1 + Math.random(); g.stroke();
  }
  g.lineWidth = 7; g.strokeStyle = 'rgba(0,20,18,.6)'; g.beginPath(); g.arc(cx, cy, R - 2, 0, Math.PI * 2); g.stroke();
  const pg = g.createRadialGradient(cx, cy, 0, cx, cy, 33);
  pg.addColorStop(0, '#000'); pg.addColorStop(0.85, '#020605'); pg.addColorStop(1, 'rgba(2,6,5,0)');
  g.fillStyle = pg; g.beginPath(); g.arc(cx, cy, 33, 0, Math.PI * 2); g.fill();
  return c;
}

async function mountEye3d(el) {
  if (!el) return null;
  const fallback = () => { el.classList.add('no3d'); el.insertAdjacentHTML('afterbegin', iconSvg('eye')); return null; };
  let THREE;
  try { THREE = await import('https://unpkg.com/three@0.170.0/build/three.module.min.js'); } catch { return fallback(); }
  if (!el.isConnected) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return fallback(); } // WebGL yo'q
  const w = el.clientWidth || 320, h = el.clientHeight || 320;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h);
  el.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 100); camera.position.set(0, 0, 5.4);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(-2, 3, 4); scene.add(key);
  const rim = new THREE.PointLight(0x14b88d, 20, 20); rim.position.set(3, -2, 2); scene.add(rim);

  const tex = new THREE.CanvasTexture(eyeTexture()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const eye = new THREE.Group();
  eye.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 })));
  eye.add(new THREE.Mesh(new THREE.SphereGeometry(1.03, 64, 48),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03 })));
  scene.add(eye);
  const ringMat = o => new THREE.MeshBasicMaterial({ color: 0x14b88d, transparent: true, opacity: o });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.014, 8, 160), ringMat(0.6));
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.008, 8, 160), ringMat(0.32));
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.005, 8, 160), ringMat(0.18));
  scene.add(ring1, ring2, ring3);
  // halqalar bo'ylab yuguradigan yorug' nuqtalar (skaner effekti)
  const glow = new THREE.MeshBasicMaterial({ color: 0x5ff0c4 });
  const sat1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), glow); sat1.position.x = 1.42; ring1.add(sat1);
  const sat2 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), glow); sat2.position.x = -1.68; ring2.add(sat2);
  const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 140 }, () => {
    const a = Math.random() * Math.PI * 2, r = 1.55 + Math.random() * 0.6;
    return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 0.6);
  })), new THREE.PointsMaterial({ color: 0x14b88d, size: 0.035, transparent: true, opacity: 0.7 }));
  scene.add(dots);

  let tx = 0, ty = 0, alive = true, raf, zoom = 0, spin = 1;
  const onMove = e => {
    const r = el.getBoundingClientRect(), p = e.touches?.[0] || e;
    tx = Math.max(-0.7, Math.min(0.7, ((p.clientX - r.left) / r.width - 0.5) * 1.3));
    ty = Math.max(-0.5, Math.min(0.5, ((p.clientY - r.top) / r.height - 0.5) * 1.0));
  };
  window.addEventListener('pointermove', onMove);
  el.addEventListener('touchmove', onMove, { passive: true });
  const t0 = performance.now();
  const loop = now => {
    if (!alive) return;
    const t = (now - t0) / 1000;
    eye.rotation.y += (tx + Math.sin(t * 0.5) * 0.12 - eye.rotation.y) * 0.08;
    eye.rotation.x += (ty + Math.sin(t * 0.7) * 0.06 - eye.rotation.x) * 0.08;
    ring1.rotation.set(1.2 + Math.sin(t * 0.8) * 0.15, Math.sin(t * 0.5) * 0.2, t * 0.6 * spin); // doim qiya — chetidan chiziq bo'lib ko'rinmaydi
    ring2.rotation.set(1.3, -0.25, -t * 0.4 * spin);
    ring3.rotation.set(1.15, 0.35, t * 0.25 * spin); // qiya holatda aylanadi — ko'z ustida chiziq bo'lib ko'rinmaydi
    dots.rotation.z = t * 0.15 * spin;
    camera.position.z = 5.4 - zoom * 3.1;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const ro = new ResizeObserver(() => {
    const w2 = el.clientWidth, h2 = el.clientHeight; if (!w2 || !h2) return;
    renderer.setSize(w2, h2); camera.aspect = w2 / h2; camera.updateProjectionMatrix();
  });
  ro.observe(el);
  return {
    zoomIn: () => new Promise(res => { // "skanerlash": halqalar tezlashadi, kamera ko'zga yaqinlashadi
      const s = performance.now();
      const step = n => {
        const k = Math.min(1, (n - s) / 900);
        zoom = k * k * (3 - 2 * k); spin = 1 + k * 6;
        if (k < 1 && alive) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    }),
    dispose() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
      tex.dispose(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}

// ---------- ekranni sozlash (bank kartasi bo'yicha) ----------
function calibrate(next) {
  let v = Vision.pxmm || (matchMedia('(pointer: coarse)').matches ? 6.3 : 3.78);
  stepView(`<div class="card v-panel">
    ${stepHead('Ekranni sozlash', "Harf o'lchami aniq bo'lishi uchun bir marta qilinadi")}
    <p>Istalgan bank kartasi (Uzcard, Humo, Visa) yoki ID-kartani <b>tik holda</b> ekrandagi kartaga qo'ying va slayderni surib o'lchamini <b>aynan</b> moslang.</p>
    <div class="cal-wrap"><div class="cal-card" id="calCard"><i data-i=credit-card></i><span>Kartani shu yerga qo'ying</span></div></div>
    <div class="cal-ctrl"><button class="icon-btn" id="calM">−</button><input type="range" id="calR" min="2" max="14" step="0.01" value="${v}"><button class="icon-btn" id="calP">+</button></div>
    <div class="row" style="margin-top:16px"><button class="btn" id="calOk"><i data-i=circle-check></i> Mos keldi</button></div>
  </div>`);
  bindExit();
  const draw = () => {
    const c = $('#calCard');
    c.style.width = 53.98 * v + 'px'; c.style.height = 85.6 * v + 'px'; c.style.borderRadius = 3.2 * v + 'px';
    $('#calR').value = v;
  };
  $('#calR').oninput = e => { v = +e.target.value; draw(); };
  $('#calM').onclick = () => { v = Math.max(2, v - 0.03); draw(); };
  $('#calP').onclick = () => { v = Math.min(14, v + 0.03); draw(); };
  $('#calOk').onclick = () => { Vision.pxmm = v; next(); };
  draw();
}

function chooseDistance(next) {
  const rec = matchMedia('(pointer: coarse)').matches ? 400 : 2000;
  const opts = [[400, 'smartphone', '40 sm', "Telefonni qo'lda ushlab"], [1000, 'monitor', '1 metr', 'Kompyuterdan bir qadam orqada'], [2000, 'monitor', '2 metr', 'Eng aniq natija (kompyuter)']];
  stepView(`<div class="card v-panel">
    ${stepHead('Masofani tanlang', "Ekrandan ko'zingizgacha bo'lgan masofa")}
    <div class="v-choices">${opts.map(([mm, ic, t, d]) => `<button class="card v-choice tilt ${rec === mm ? 'rec' : ''}" data-mm="${mm}">
      <i data-i=${ic}></i><b>${t}</b><span class="small muted">${d}</span>${rec === mm ? '<span class="badge">Tavsiya</span>' : ''}</button>`).join('')}</div>
    <p class="small muted"><i data-i=ruler></i> Masofani taxminan o'lchang: 40 sm ≈ tirsakdan barmoq uchigacha, 1 metr ≈ bir katta qadam.</p>
    <button class="btn sm ghost" id="reCal"><i data-i=credit-card></i> Ekranni qayta sozlash</button>
  </div>`);
  bindExit(); bindTilt();
  $$('[data-mm]').forEach(b => b.onclick = () => { localStorage.setItem('vdist', b.dataset.mm); next(+b.dataset.mm); });
  $('#reCal').onclick = () => calibrate(() => chooseDistance(next));
}

function eyeIntro(eye, title, extra, next) {
  stepView(`<div class="card v-panel v-intro">
    ${stepHead(title, EYES[eye])}
    <div class="v-cover">
      <div class="v-eyes"><span class="${eye === 'r' ? 'open' : 'shut'}"><i data-i=${eye === 'r' ? 'eye' : 'eye-off'}></i><small>O'ng</small></span><span class="${eye === 'l' ? 'open' : 'shut'}"><i data-i=${eye === 'l' ? 'eye' : 'eye-off'}></i><small>Chap</small></span></div>
      <h3>${OTHER[eye]} ko'zingizni kaft bilan yoping</h3>
      <p class="muted">Ko'zni bosmang, faqat yopib turing. ${EYES[eye]} bilan qarang.${extra ? ' ' + extra : ''}</p>
      <button class="btn v-start" id="goEye">Tayyorman</button></div>
  </div>`);
  bindExit();
  $('#goEye').onclick = next;
}

// ---------- 1. ko'rish o'tkirligi (E-test) ----------
const eSvg = (px, deg) => `<svg width="${px}" height="${px}" viewBox="0 0 5 5" shape-rendering="crispEdges" style="transform:rotate(${deg}deg)" aria-label="E harfi"><path d="M0 0h5v1H1v1h4v1H1v1h4v1H0z" fill="#000"/></svg>`;
let eAnswer = null; // klaviatura strelkalari uchun
document.addEventListener('keydown', e => {
  const d = { ArrowRight: 0, ArrowDown: 90, ArrowLeft: 180, ArrowUp: 270 }[e.key];
  if (d != null && eAnswer && $('#eBox')) { e.preventDefault(); eAnswer(d); }
});

function acuityTest() {
  const go = () => chooseDistance(dist => acuityEye('r', dist, {}));
  if (Vision.pxmm) go(); else calibrate(go);
}
function acuityEye(eye, dist, res) {
  eyeIntro(eye, "Ko'rish o'tkirligi", `Ekrandan ${dist / 10} sm uzoqlikda turing.`, () => {
    const size = lv => ARCMIN5 * dist / lv * Vision.pxmm;
    const maxPx = Math.min(innerWidth - 90, 300);
    let li = ACUITY.findIndex(lv => size(lv) <= maxPx);
    if (li < 0) li = ACUITY.length - 1;
    const startLv = ACUITY[li];
    let best = 0, c = 0, w = 0, dir = -1, limited = false, busy = false;
    stepView(`<div class="card v-panel v-run">
      ${stepHead("Ko'rish o'tkirligi", `${EYES[eye]} · ${dist / 10} sm`)}
      <div class="v-level"><span>Daraja: <b id="eLv"></b></span><div class="progress"><div id="eBar"></div></div></div>
      <div class="e-box" id="eBox"></div>
      <p class="center muted" style="margin:10px 0">«E» harfining ochiq tomoni (oyoqlari) qaysi tomonga qaragan?</p>
      <div class="e-pad">
        <span></span><button class="btn light" data-d="270" aria-label="Tepaga"><i data-i=arrow-up></i></button><span></span>
        <button class="btn light" data-d="180" aria-label="Chapga"><i data-i=arrow-left></i></button>
        <button class="btn ghost sm" data-d="-1">Ko'rmayapman</button>
        <button class="btn light" data-d="0" aria-label="O'ngga"><i data-i=arrow-right></i></button>
        <span></span><button class="btn light" data-d="90" aria-label="Pastga"><i data-i=arrow-down></i></button><span></span>
      </div>
      <p class="small muted center">Kompyuterda klaviatura strelkalaridan ham foydalanishingiz mumkin.</p>
    </div>`);
    bindExit();
    const finish = () => {
      eAnswer = null;
      res[eye] = best; res[eye + 'Min'] = startLv; res.limited = res.limited || limited;
      if (eye === 'r') acuityEye('l', dist, res);
      else { Vision.save('acuity', { ...res, dist }); finishTest("Ko'rish o'tkirligi o'lchandi."); }
    };
    const show = () => {
      const px = size(ACUITY[li]);
      if (px * (devicePixelRatio || 1) < 5) { limited = true; return finish(); } // ekran bundan kichik harfni aniq chiza olmaydi
      let d; do { d = [0, 90, 180, 270][Math.floor(Math.random() * 4)]; } while (d === dir);
      dir = d;
      $('#eBox').innerHTML = eSvg(px, dir);
      $('#eLv').textContent = fmtV(ACUITY[li]);
      $('#eBar').style.width = ((li + 1) / ACUITY.length * 100) + '%';
    };
    eAnswer = d => {
      if (busy) return;
      busy = true;
      d === dir ? c++ : w++;
      const box = $('#eBox'); box.classList.add('blink');
      setTimeout(() => {
        busy = false;
        if (!$('#eBox')) return;
        box.classList.remove('blink');
        if (c >= 3 || (c === 2 && w === 0)) { // daraja o'tildi (2 dan 2 yoki 4 dan 3)
          best = ACUITY[li]; li++; c = 0; w = 0;
          if (li >= ACUITY.length) return finish();
        } else if (w >= 2) return finish(); // 2 ta xato — shu daraja o'tilmadi
        show();
      }, 220);
    };
    $$('.e-pad [data-d]').forEach(b => b.onclick = () => eAnswer(+b.dataset.d));
    show();
  });
}

// ---------- 2. astigmatizm ----------
function dialSvg() {
  let s = '';
  for (let k = 0; k < 12; k++) {
    const a = k * 15 * Math.PI / 180, x = Math.cos(a), y = Math.sin(a);
    for (const off of [-4, 0, 4]) { // har yo'nalishda 3 ta parallel chiziq
      const ox = -y * off, oy = x * off;
      s += `<line x1="${(x * -140 + ox).toFixed(1)}" y1="${(y * -140 + oy).toFixed(1)}" x2="${(x * 140 + ox).toFixed(1)}" y2="${(y * 140 + oy).toFixed(1)}" stroke="#000" stroke-width="1.6"/>`;
    }
  }
  for (let hr = 1; hr <= 12; hr++) {
    const a = (hr * 30 - 90) * Math.PI / 180;
    s += `<text x="${(Math.cos(a) * 155).toFixed(1)}" y="${(Math.sin(a) * 155 + 5).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="700" fill="#333">${hr}</text>`;
  }
  return `<svg viewBox="-172 -172 344 344" class="v-figure">${s}<circle r="20" fill="#fff"/><circle r="4" fill="#e5484d"/></svg>`;
}
function yesNoTest({ key, title, figure, question, yes, no, extra, done }) {
  const res = {};
  const ask = eye => eyeIntro(eye, title, extra, () => {
    stepView(`<div class="card v-panel">
      ${stepHead(title, EYES[eye])}
      <div class="v-figure-box">${figure()}</div>
      <p class="center" style="font-weight:600;margin:14px 0">${question}</p>
      <div class="row v-answers"><button class="btn" data-a="1"><i data-i=circle-check></i> ${yes}</button><button class="btn orange" data-a="0"><i data-i=triangle-alert></i> ${no}</button></div>
    </div>`);
    bindExit();
    $$('[data-a]').forEach(b => b.onclick = () => {
      res[eye] = b.dataset.a === '1';
      if (eye === 'r') ask('l'); else { Vision.save(key, res); done(); }
    });
  });
  ask('r');
}
function astigTest() {
  yesNoTest({
    key: 'astig', title: 'Astigmatizm', figure: dialSvg, extra: 'Ekrandan 40–50 sm uzoqlikda turing.',
    question: "Markazdagi qizil nuqtaga qarang. Barcha chiziqlar bir xil qoralikda va aniqlikda ko'rinadimi?",
    yes: 'Ha, hammasi bir xil', no: "Yo'q, ba'zilari qoraroq yoki xira",
    done: () => finishTest('Astigmatizm testi tugadi.'),
  });
}

// ---------- 3. Amsler to'ri ----------
function amslerSvg() {
  let s = '';
  for (let i = 0; i <= 20; i++) s += `<line x1="${i * 10}" y1="0" x2="${i * 10}" y2="200" stroke="#000" stroke-width="0.7"/><line x1="0" y1="${i * 10}" x2="200" y2="${i * 10}" stroke="#000" stroke-width="0.7"/>`;
  const px = Math.round(Math.min(innerWidth - 80, 360, Vision.pxmm ? 100 * Vision.pxmm : 360)); // haqiqiy o'lchami ~10x10 sm
  return `<svg viewBox="-2 -2 204 204" width="${px}" height="${px}" class="v-figure" style="width:${px}px">${s}<circle cx="100" cy="100" r="2.6" fill="#000"/></svg>`;
}
function amslerTest() {
  yesNoTest({
    key: 'amsler', title: "Amsler to'ri", figure: amslerSvg, extra: "Ekrandan 30 sm uzoqlikda turing (o'qish ko'zoynagi bo'lsa — taqing).",
    question: "Faqat markazdagi nuqtaga tikilib qarang. Barcha chiziqlar to'g'ri, kataklar bir xil va hech qayeri xira yoki yo'qolmaganmi?",
    yes: "Ha, hammasi to'g'ri", no: "Yo'q, qiyshiq yoki dog' bor",
    done: () => finishTest('Amsler testi tugadi.'),
  });
}

// ---------- 4. rang ajratish (psevdoizoxromatik jadvallar, har safar yangidan chiziladi) ----------
function drawPlate(canvas, number, control) {
  const S = 300, dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = canvas.height = S * dpr; canvas.style.width = canvas.style.height = S + 'px';
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const m = document.createElement('canvas'); m.width = m.height = S;
  const mc = m.getContext('2d', { willReadFrequently: true });
  const two = String(number).length > 1;
  mc.font = `bold ${two ? 128 : 180}px Arial, sans-serif`; mc.textAlign = 'center'; mc.textBaseline = 'middle';
  if (two) mc.letterSpacing = '14px';
  mc.lineWidth = 7; mc.lineJoin = 'round'; // raqam chiziqlari qalinroq — nuqtalar bilan aniqroq chiqadi
  mc.fillText(String(number), S / 2, S / 2 + 10); mc.strokeText(String(number), S / 2, S / 2 + 10);
  const mask = mc.getImageData(0, 0, S, S).data;
  const inside = (x, y) => mask[(Math.round(y) * S + Math.round(x)) * 4 + 3] > 100;
  const fig = control ? ['#2f3d7a', '#3b4a8f', '#46559c'] : ['#e07b39', '#d8692f', '#e8955a', '#cf7a3f', '#e38a4c', '#d9853f'];
  const bg = control ? ['#cfcfcf', '#d9d9d9', '#c4c4c4'] : ['#8fae5b', '#9cb866', '#a9b45f', '#86a356', '#b2b56d', '#98a95a'];
  const R = 146, cell = 20, grid = new Map(), placed = [];
  for (let t = 0; t < 15000; t++) {
    const r = 5.8 - 3.8 * (t / 15000) + Math.random() * 0.8;
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (R - r);
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const gx0 = Math.floor(x / cell), gy0 = Math.floor(y / cell);
    let ok = true;
    for (let gx = -1; gx <= 1 && ok; gx++) for (let gy = -1; gy <= 1 && ok; gy++) {
      for (const p of grid.get(`${gx0 + gx},${gy0 + gy}`) || []) {
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < (p.r + r + 1) ** 2) { ok = false; break; }
      }
    }
    if (!ok) continue;
    const p = { x, y, r }; placed.push(p);
    const k = `${gx0},${gy0}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p);
  }
  ctx.clearRect(0, 0, S, S);
  for (const p of placed) {
    const pal = inside(p.x, p.y) ? fig : bg;
    ctx.fillStyle = pal[Math.floor(Math.random() * pal.length)];
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}
function colorTest() {
  const pool = [3, 5, 6, 7, 8, 9, 15, 16, 26, 29, 42, 45, 57, 73, 74, 96, 97];
  const nums = pool.sort(() => Math.random() - 0.5).slice(0, 6);
  const plates = [{ n: 12, control: true }, ...nums.map(n => ({ n }))];
  let i = 0, score = 0, control = false;
  stepView(`<div class="card v-panel">
    ${stepHead('Rang ajratish', "Ikkala ko'z bilan, 50–70 sm masofadan")}
    <div class="v-level"><span>Jadval <b id="pNo"></b> / ${plates.length}</span><div class="progress"><div id="pBar"></div></div></div>
    <div class="v-figure-box"><canvas id="plate" class="plate"></canvas></div>
    <p class="center muted" style="margin:12px 0">Doira ichida qanday raqam ko'ryapsiz?</p>
    <form id="pForm" class="v-answers row"><input id="pIn" inputmode="numeric" maxlength="2" placeholder="Raqam" autocomplete="off">
      <button class="btn"><i data-i=circle-check></i> Javob</button><button type="button" class="btn ghost" id="pNone">Raqam ko'rmayapman</button></form>
  </div>`);
  bindExit();
  const show = () => {
    $('#pNo').textContent = i + 1; $('#pBar').style.width = ((i + 1) / plates.length * 100) + '%';
    drawPlate($('#plate'), plates[i].n, plates[i].control);
    $('#pIn').value = '';
    if (matchMedia('(pointer: fine)').matches) $('#pIn').focus({ preventScroll: true });
  };
  const answer = val => {
    const p = plates[i], right = parseInt(val, 10) === p.n;
    if (p.control) control = right; else if (right) score++;
    i++;
    if (i < plates.length) return show();
    Vision.save('color', { score, total: plates.length - 1, control });
    finishTest('Rang ajratish testi tugadi.');
  };
  $('#pForm').onsubmit = e => { e.preventDefault(); if ($('#pIn').value.trim()) answer($('#pIn').value); };
  $('#pNone').onclick = () => answer('');
  show();
}

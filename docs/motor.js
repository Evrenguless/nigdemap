// Motor sesi: her silindirin egzoz vuruşu egzoz borusundan ve susturucudan geçirilerek hesaplanır, devir devir kısa döngüler hâline getirilir.
// Sürerken devire en yakın iki döngü karışır; gaz verince ve bırakınca ayrı ses vardır. Kayıt kullanılmaz.
const HIZ = 22050; // örnek/sn

// atesleme: 720 derecelik turda ateşleme yerleri (0-1) ve egzoz borusu; boru: m; kisik: susturucunun kestiği frekans (Hz); tik: dizel vuruntusu
const DORTLU = [[0, 0], [0.25, 0], [0.5, 0], [0.75, 0]];
const MOTORLAR = {
  benzin: { atesleme: DORTLU, boru: [2.6], kisik: 950, sert: 0.022, tik: 0, guc: 0.8, rolanti: 800, enCok: 6200 },
  dizel: { atesleme: DORTLU, boru: [3.2], kisik: 900, sert: 0.016, tik: 0.5, guc: 0.9, rolanti: 760, enCok: 4300 },
  agir: { atesleme: DORTLU, boru: [3.9], kisik: 760, sert: 0.014, tik: 0.7, guc: 1, rolanti: 650, enCok: 3100 },
  // Çapraz krankta iki sıranın ateşlemesi eşit aralıklı değildir; homurtuyu bu verir
  v8: { atesleme: [[0, 0], [0.125, 1], [0.25, 1], [0.375, 0], [0.5, 1], [0.625, 0], [0.75, 0], [0.875, 1]], boru: [2.5, 2.9], kisik: 1250, sert: 0.022, tik: 0, guc: 1.05, rolanti: 700, enCok: 6600 },
};
export const ARAC_MOTORU = ['benzin', 'benzin', 'dizel', 'dizel', 'agir', 'v8']; // sıra docs/arabamodel.js
export const motoru = (tur) => MOTORLAR[ARAC_MOTORU[tur] ?? 'benzin'];
const ARALIK = [1, 1.55, 2.4, 3.7, 5.6, 8.2]; // döngülerin devri, rölantinin katı

/** Bir devirde, baştan sona kusursuz dönen ses parçası. yuk: 1 gazda, 0 gaz bırakılmış */
export function dongu(m, devir, yuk) {
  const tur = Math.max(8, Math.round((1.3 * devir) / 120)); // iki devirlik çevrim
  const n = Math.round((tur * 120 * HIZ) / devir);
  const [giris, cikti] = [m.boru.map(() => new Float32Array(n)), new Float32Array(n)];
  let tohum = 7;
  const rast = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647; };
  // Egzoz vuruşları: silindirler birbirinden, vuruşlar bir öncekinden biraz farklı
  const silindir = m.atesleme.map(() => 0.9 + 0.2 * rast());
  const cevrim = n / tur;
  const sert = m.sert * (1.5 - 0.5 * yuk);
  for (let t = 0; t < tur; t++) m.atesleme.forEach(([yer, boru], k) => {
    const guc = silindir[k] * (1 + (rast() - 0.5) * (yuk ? 0.14 : 0.3)) * (yuk ? 1 : 0.55);
    const ilk = (t + yer) * cevrim;
    const son = Math.ceil(sert * 9 * cevrim);
    for (let i = 0; i < son; i++) {
      const x = i / (sert * cevrim);
      const v = x < 0.25 ? x * 4 : Math.exp((0.25 - x) * 1.1); // supap açılınca birden yükselir, yavaş söner
      giris[boru][Math.floor(ilk + i) % n] += guc * v * (1 + (rast() - 0.5) * (0.5 + 0.35 * yuk));
      if (m.tik && i < 60) cikti[Math.floor(ilk + i) % n] += m.tik * (1 - 0.35 * yuk) * 0.3 * Math.exp(-i / 11) * (rast() - 0.5);
    }
  });
  // Boru: ağzından ters dönen yankı. İki kez dönülür; ikincisinde yankı oturmuş olur, parça ek yeri belli olmadan başa sarar
  const tik = cikti.slice();
  cikti.fill(0);
  m.boru.forEach((boy, b) => {
    const D = Math.round(((2 * boy) / 430) * HIZ);
    const hat = new Float32Array(D);
    let [a1, kisik] = [0, 0];
    for (let i = 0; i < n * 3; i++) {
      const geri = hat[i % D];
      a1 += (geri - a1) * 0.42; // uzun dalgalar döner, tizler dağılır
      const v = giris[b][i % n] - 0.56 * a1;
      hat[i % D] = v;
      kisik = v;
      if (i >= n * 2) cikti[i - n * 2] += kisik;
    }
  });
  // Susturucu (iki alçak geçiren), sonra doğru akımı atan yüksek geçiren ve gövde tınlaması
  const kes = Math.min(0.9, 1 - Math.exp((-2 * Math.PI * (m.kisik * (0.7 + 0.8 * yuk) + devir * 0.05)) / HIZ));
  const dc = 1 - Math.exp((-2 * Math.PI * 110) / HIZ);
  const tin = [[140, 0.5], [310, 0.5], [620, 0.35], [1150, 0.18]].map(([f, g]) => { const r = Math.exp((-Math.PI * f * 0.35) / HIZ); return { a: 2 * r * Math.cos((2 * Math.PI * f) / HIZ), b: -r * r, g: g * (1 - r), y1: 0, y2: 0 }; });
  const son = new Float32Array(n);
  let [p, q, d, once, h1, h2, zarf] = [0, 0, 0, 0, 0, 0, 0];
  const hava = new Float32Array(n).map(() => rast() - 0.5); // emme ve egzozdan geçen havanın hışırtısı, vuruşlarla kabarır
  for (let i = 0; i < n * 3; i++) {
    const x = cikti[i % n];
    p += (x - p) * kes; q += (p - q) * kes;
    const yay = (q - once) * 4 + q * 0.08; // açık havaya yayılan ses basıncın değişimidir: tizler güçlenir
    once = q;
    d += (yay - d) * dc;
    let y = yay - d;
    const s = y;
    for (const t of tin) { const v = s + t.a * t.y1 + t.b * t.y2; t.y2 = t.y1; t.y1 = v; y += v * t.g * 5; }
    zarf += (Math.abs(s) - zarf) * 0.02;
    h1 += (hava[i % n] - h1) * 0.42; h2 += (h1 - h2) * 0.16;
    if (i >= n * 2) son[i - n * 2] = y + tik[i % n] * (0.5 + zarf) + (h1 - h2) * zarf * (1 + 0.5 * yuk) * 7;
  }
  let kare = 0;
  for (const v of son) kare += v * v;
  const olcek = 0.2 / Math.sqrt(kare / n || 1);
  for (let i = 0; i < n; i++) son[i] = Math.tanh(son[i] * olcek * (1.1 + 0.7 * yuk)) * (1 - 0.3 * yuk);
  return son;
}

/** c: AudioContext, hedef: sesin gideceği düğüm. Döner: { sec(tur), adim({ devir, yuk, icerden, calisiyor }) } */
export function motorSesi(c, hedef) {
  const cik = c.createGain();
  cik.gain.value = 0;
  const suz = c.createBiquadFilter();
  Object.assign(suz, { type: 'lowpass' });
  suz.frequency.value = 2000;
  suz.Q.value = 0.5;
  suz.connect(cik).connect(hedef);
  const hazir = {}; // motor adı -> döngüler
  let simdiki;
  const git = (p, v, t) => p.setTargetAtTime(v, c.currentTime, t);
  const ayir = (ad) => {
    const m = MOTORLAR[ad];
    const kat = ARALIK.map((k) => m.rolanti * k).filter((d, i) => !i || d < m.enCok * 1.05);
    const e = hazir[ad] = { ad, m, dongu: kat.flatMap((devir) => [0, 1].map((yuk) => ({ devir, yuk }))) };
    const siradaki = (i) => { // her parça ayrı hesaplanır, oyun takılmaz
      if (i >= e.dongu.length) return;
      const o = e.dongu[i];
      const v = dongu(m, o.devir, o.yuk);
      o.ses = c.createBuffer(1, v.length, HIZ);
      o.ses.copyToChannel(v, 0);
      if (simdiki === e) cal(o);
      setTimeout(() => siradaki(i + 1), 12);
    };
    siradaki(0);
    return e;
  };
  const cal = (o) => {
    if (o.k || !o.ses) return;
    o.g = c.createGain(); o.g.gain.value = 0; o.g.connect(suz);
    o.k = c.createBufferSource(); o.k.buffer = o.ses; o.k.loop = true; o.k.connect(o.g); o.k.start();
  };
  return {
    sec(tur) {
      const ad = ARAC_MOTORU[tur] ?? 'benzin';
      if (simdiki?.ad === ad) return;
      for (const o of simdiki?.dongu ?? []) if (o.k) { o.k.stop(); o.g.disconnect(); o.k = null; }
      simdiki = hazir[ad];
      if (simdiki) simdiki.dongu.forEach(cal); else { simdiki = { ad }; simdiki = ayir(ad); simdiki.dongu.forEach(cal); }
    },
    adim({ devir, yuk, calisiyor, icerden = false }) {
      if (!simdiki) return;
      const { m, dongu: liste } = simdiki;
      const var_ = liste.filter((o) => o.k);
      if (!var_.length) return;
      const kat = [...new Set(var_.map((o) => o.devir))];
      let i = 0;
      while (i < kat.length - 1 && devir > kat[i + 1]) i++;
      const t = i < kat.length - 1 ? Math.min(1, Math.max(0, Math.log(devir / kat[i]) / Math.log(kat[i + 1] / kat[i]))) : 0;
      for (const o of var_) {
        const pay = o.devir === kat[i] ? Math.cos((t * Math.PI) / 2) : o.devir === kat[i + 1] ? Math.sin((t * Math.PI) / 2) : 0;
        git(o.g.gain, pay * (o.yuk ? Math.sqrt(yuk) : Math.sqrt(1 - yuk)), 0.03);
        git(o.k.playbackRate, Math.min(4, Math.max(0.3, devir / o.devir)), 0.03);
      }
      const d = Math.min(1, Math.max(0, (devir - m.rolanti) / (m.enCok - m.rolanti)));
      git(cik.gain, calisiyor ? m.guc * (0.24 + 0.34 * d + yuk * (0.3 + 0.36 * d)) * (icerden ? 0.75 : 1) : 0, calisiyor ? 0.05 : 0.12);
      git(suz.frequency, (700 + 1500 * yuk + 1900 * d) * (icerden ? 0.45 : 1), 0.06);
    },
  };
}

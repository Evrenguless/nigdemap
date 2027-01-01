// Sürülen arabanın ve trafikteki araçların ağları: yan profil ve enine kesitlerden örülen gövde, camlı kabin, teker ve iç mekân.
// Cam, far, ızgara, kapı aralığı gibi ayrıntıları docs/golgelendirici.js içindeki ARABA_FS çizer. +x ileri, +y sol, metre. Belli bir marka değildir.

export const MODEL_ALAN = 11; // yer (3), yön (3), ayrıntı koordinatı (3), tür, çatı çizgisine uzaklık
export const TUR_ARABA = { govde: 0, yan: 1, ust: 2, alt: 3, lastik: 4, jant: 5, ayna: 6, ic: 7, direksiyon: 8, gosterge: 9, dikiz: 10, otobus: 11 };
const T = TUR_ARABA;

// Kırık çizgiyi yumuşak geçişle okur: [[x, değer], ...] x artan
const oku = (n, x) => {
  if (x <= n[0][0]) return n[0][1];
  for (let i = 1; i < n.length; i++) {
    if (x <= n[i][0]) {
      const t = (x - n[i - 1][0]) / (n[i][0] - n[i - 1][0]);
      // Komşu eğimlerle Hermite: köşeler yuvarlanır, taşma olmaz
      const e = (k) => (n[k + 1][1] - n[k][1]) / (n[k + 1][0] - n[k][0]);
      const m = (k) => { if (k <= 0) return e(0); if (k >= n.length - 1) return e(n.length - 2); const [a, b] = [e(k - 1), e(k)]; return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
      const h = n[i][0] - n[i - 1][0];
      const [t2, t3] = [t * t, t * t * t];
      return n[i - 1][1] * (2 * t3 - 3 * t2 + 1) + m(i - 1) * h * (t3 - 2 * t2 + t) + n[i][1] * (3 * t2 - 2 * t3) + m(i) * h * (t3 - t2);
    }
  }
  return n[n.length - 1][1];
};

class Ag {
  constructor() { this.k = []; this.d = []; }

  // Satır satır noktalar; yönler komşu yüzlerin ortalaması. p: { yer, loc?, tip, uz? }
  izgara(satir, kapak = false) {
    const [n, m] = [satir.length, satir[0].length];
    const nokta = satir.flat();
    const yuz = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; yuz.push([a, a + 1, a + m + 1], [a, a + m + 1, a + m]); }
    if (kapak) for (const [i, ters] of [[0, false], [n - 1, true]]) {
      const h = satir[i];
      const orta = [0, 1, 2].map((e) => h.reduce((t, p) => t + p.yer[e], 0) / m);
      nokta.push({ yer: orta, loc: [h[0].loc[0], 0, orta[2]], tip: h[0].tip, uz: h[0].uz });
      for (let j = 0; j < m; j++) { const u = [nokta.length - 1, i * m + ((j + 1) % m), i * m + j]; yuz.push(ters ? u.reverse() : u); }
    }
    this.ekle(nokta, yuz);
  }

  ekle(nokta, yuz) {
    const yon = nokta.map(() => [0, 0, 0]);
    for (const [a, b, c] of yuz) {
      const [p, q, r] = [a, b, c].map((i) => nokta[i].yer);
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const s = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const i of [a, b, c]) for (let e = 0; e < 3; e++) yon[i][e] += s[e];
    }
    const ilk = this.k.length / MODEL_ALAN;
    nokta.forEach(({ yer, loc = yer, tip, uz = 0 }, i) => { const b = Math.hypot(...yon[i]) || 1; this.k.push(...yer, ...yon[i].map((v) => v / b), ...loc, tip, uz); });
    for (const y of yuz) this.d.push(...y.map((i) => ilk + i));
  }

  kutu([x0, y0, z0], [x1, y1, z1], tip) {
    const c = (i, j, k) => ({ yer: [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0], tip });
    for (const h of [[[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
      [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]]) this.ekle(h.map((q) => c(...q)), [[0, 1, 2], [0, 2, 3]]);
  }

  bitir() { return { kose: new Float32Array(this.k), dizin: new Uint16Array(this.d) }; }
}

/** Gövde. Ayrıntı koordinatı bütün modellerde binek arabanın ölçüsüne çevrilir: gölgelendirici farı, plakayı aynı yerde bulur. */
function govde({ bel, en, cati, tavanEn, on, arka, teker, tekerR = 0.33, taban = 0.23, spor = 0, ek = [] }) {
  const g = new Ag();
  const [x0, x1] = [bel[0][0], bel[bel.length - 1][0]];
  const loc = ([x, y, z]) => [x > 0 ? (x * 2.2) / x1 : (x * 2.2) / -x0, (y * 0.9) / en[Math.floor(en.length / 2)][1], z];
  const kemer = tekerR + 0.065;
  // Tekerin çevresinde sık, düz yerde seyrek kesit
  const x = new Set([x0, x1]);
  for (let u = x0; u < x1; u += 0.14) x.add(u);
  for (const u of [0.03, 0.08, 0.16]) { x.add(x0 + u); x.add(x1 - u); }
  for (const t of teker) for (let i = 0; i <= 12; i++) x.add(t - kemer * Math.cos((i * Math.PI) / 12));
  for (const [u] of cati) x.add(u);
  const sira = [...x].sort((a, b) => a - b).filter((v, i, d) => !i || v - d[i - 1] > 0.004);
  const dip = (u) => {
    let z = taban + 0.07 * Math.max(0, Math.abs(u - (x0 + x1) / 2) / ((x1 - x0) / 2) - 0.8) * 5;
    for (const t of teker) if (Math.abs(u - t) < kemer) z = Math.max(z, tekerR + Math.sqrt(kemer ** 2 - (u - t) ** 2));
    return z;
  };
  const kesit = (u, tip = T.govde) => {
    const [w, s, z] = [oku(en, u), oku(bel, u), dip(u)];
    const uc = Math.max(0, 1 - Math.min(u - x0, x1 - u) / 0.1) * Math.sign(u - (x0 + x1) / 2);
    const yari = [[w - 0.07, z], [w - 0.012, z + 0.05], [w, z + (s - z) * 0.4], [w - 0.004, z + (s - z) * 0.66], [w - 0.022, s - 0.07], [w - 0.045, s - 0.025], [w - 0.09, s], [w * 0.55, s + 0.022], [0, s + 0.03]];
    const tam = [...yari.map(([y, q]) => [-y, q]), ...yari.slice(0, -1).reverse()];
    // Tampon ortada hafif dışarı taşar
    return tam.map(([y, q]) => { const yer = [u + uc * 0.05 * Math.sin((Math.PI * (q - z)) / Math.max(s - z, 0.1)) * (1 - 0.4 * (y / w) ** 2), y, q]; return { yer, loc: loc(yer), tip, uz: spor }; }); // uz: gölgelendirici iki kapılı arabayı bundan tanır
  };
  for (const [a, b] of ek) g.kutu(a, b, T.alt);
  g.izgara(sira.map((u) => kesit(u)), true);
  // Teker boşluklarının ve altın koyu kaplaması
  const kutu = (a, b) => g.kutu([a, -0.55, taban], [b, 0.55, 0.45], T.alt);
  kutu(x0 + 0.12, teker[0] - kemer); kutu(teker[0] + kemer, teker[1] - kemer); kutu(teker[1] + kemer, x1 - 0.12);
  g.kutu([teker[0] - kemer, -0.5, taban], [teker[0] + kemer, 0.5, 0.76], T.alt);
  g.kutu([teker[1] - kemer, -0.5, taban], [teker[1] + kemer, 0.5, 0.76], T.alt);
  // Kabin
  const kab = sira.filter((u) => u >= cati[0][0] - 1e-6 && u <= cati[cati.length - 1][0] + 1e-6);
  const kk = kab.map((u) => {
    const [s, w] = [oku(bel, u) - 0.012, oku(en, u) - 0.075];
    const r = Math.max(oku(cati, u), s + 0.004);
    const f = Math.min((r - s) / 0.48, 1);
    const wt = w + (tavanEn - w) * f;
    return { u, s, w, r, wt };
  });
  // Eğimli cam kenarına dik uzaklık
  const dik = (i) => { const [a, b] = [kk[Math.max(i - 1, 0)], kk[Math.min(i + 1, kk.length - 1)]]; return 1 / Math.hypot(1, (b.r - a.r) / (b.u - a.u || 1)); };
  for (const y of [-1, 1]) {
    const h = kk.map((k, i) => [0, 0.33, 0.66, 1].map((t) => {
      const ust = k.r - 0.035 * Math.min((k.r - k.s) / 0.1, 1);
      const z = k.s + (ust - k.s) * t;
      const yer = [k.u, y * (k.w + (k.wt - k.w) * t + 0.015 * Math.sin(Math.PI * t)), z];
      return { yer, loc: [loc(yer)[0], y * (0.8 + 0.1 * spor), (z - k.s) / Math.max(ust - k.s, 0.01)], tip: T.yan, uz: (k.r - z) * dik(i) };
    }));
    g.izgara(y < 0 ? h : h.map((q) => [...q].reverse()));
  }
  g.izgara(kk.map((k) => {
    const e = Math.min((k.r - k.s) / 0.1, 1);
    return [[-1, -0.035], [-0.94, -0.01], [-0.8, 0], [0, 0.02], [0.8, 0], [0.94, -0.01], [1, -0.035]].map(([y, z]) => {
      const yer = [k.u, y * k.wt, k.r + z * e];
      // Ayrıntı: x yerine cam üzerindeki yer; ön cam 1..2, tavan 0..1, arka cam -1..0
      const t = k.u > on ? 1 + (k.u - on) / (cati[cati.length - 1][0] - on) : k.u < arka ? (k.u - arka) / (arka - cati[0][0]) : 0.5;
      return { yer, loc: [t, y, spor], tip: T.ust, uz: (1 - Math.abs(y)) * k.wt };
    });
  }));
  // Yan aynalar
  const ax = oku([[0, on + 0.42], [1, on + 0.42]], 0);
  for (const y of [-1, 1]) {
    const w = oku(en, ax);
    const h = Array.from({ length: 7 }, (_, i) => { const a = (i * Math.PI) / 6; return [ax - 0.02 + 0.09 * Math.sin(a), 0.055 * (0.35 + 0.65 * Math.sin(a)), i]; });
    const satir = h.map(([u, r]) => Array.from({ length: 9 }, (_, j) => { const f = (j * Math.PI) / 4; return { yer: [u, y * (w + 0.075) + 1.7 * r * Math.cos(f), oku(bel, ax) + 0.1 + r * Math.sin(f)], tip: T.ayna }; }));
    g.izgara(satir.map((q) => (y > 0 ? q : q)), false);
    g.kutu([ax - 0.02, Math.min(y * (w - 0.1), y * (w + 0.02)), oku(bel, ax) + 0.02], [ax + 0.03, Math.max(y * (w - 0.1), y * (w + 0.02)), oku(bel, ax) + 0.07], T.alt);
  }
  return g.bitir();
}

/** Niğde-Bor dolmuşlarının tipi: mavi midibüs. Camı, kapısı, farı docs/golgelendirici.js'te metreyle çizilir */
function midibus(teker, R) {
  const g = new Ag();
  const [L, kemer, taban] = [3.6, R + 0.08, 0.36];
  const x = new Set([-L, -L + 0.05, -L + 0.14, -L + 0.3, L - 0.6, L - 0.3, L - 0.14, L - 0.05, L]);
  for (let u = -3.2; u < 3; u += 0.4) x.add(u);
  for (const t of teker) for (let i = 0; i <= 12; i++) x.add(t - kemer * Math.cos((i * Math.PI) / 12));
  const en = [[-L, 0.86], [-L + 0.05, 0.94], [-L + 0.14, 0.985], [-L + 0.3, 1], [L - 0.6, 1], [L - 0.3, 0.985], [L - 0.14, 0.95], [L - 0.05, 0.9], [L, 0.83]];
  g.izgara([...x].sort((a, b) => a - b).filter((v, i, d) => !i || v - d[i - 1] > 0.004).map((u) => {
    let z = taban;
    for (const t of teker) if (Math.abs(u - t) < kemer) z = Math.max(z, R + Math.sqrt(kemer ** 2 - (u - t) ** 2));
    const [w, tepe] = [oku(en, u), 1 - 0.035 * Math.max(0, Math.abs(u) - L + 0.3) / 0.3];
    const yari = [[1.04, z], [1.11, z + 0.05], [1.13, Math.max(z + 0.08, 0.95)], [1.13, 1.32], [1.09, 2.35], [1.03, 2.6 * tepe], [0.92, 2.72 * tepe], [0.55, 2.79 * tepe], [0, 2.81 * tepe]];
    return [...yari.map(([y, q]) => [-y, q]), ...yari.slice(0, -1).reverse()].map(([y, q]) => {
      // Ön cam yukarı doğru geriye yatar
      const yer = [u - (Math.max(0, u - 2.7) / 0.9) * Math.max(0, q - 1.15) * 0.17, y * w, q];
      return { yer, loc: [u, yer[1], q], tip: T.otobus };
    });
  }), true);
  for (const [a, b] of [[-L + 0.15, teker[0] - kemer], [teker[0] + kemer, teker[1] - kemer], [teker[1] + kemer, L - 0.15]]) g.kutu([a, -0.95, 0.3], [b, 0.95, 0.6], T.alt);
  for (const t of teker) g.kutu([t - kemer, -0.72, 0.4], [t + kemer, 0.72, 1], T.alt);
  g.kutu([-1.6, -0.6, 2.74], [0.2, 0.6, 2.93], T.alt); // klima
  for (const y of [-1, 1]) { // kollu aynalar
    g.kutu([3.45, Math.min(y * 0.95, y * 1.28), 2.28], [3.5, Math.max(y * 0.95, y * 1.28), 2.32], T.alt);
    g.kutu([3.42, Math.min(y * 1.2, y * 1.38), 1.88], [3.52, Math.max(y * 1.2, y * 1.38), 2.3], T.alt);
  }
  return g.bitir();
}

function tekerlek(r, en) {
  const g = new Ag();
  const n = 22;
  const profil = [[r - 0.12, -en / 2 + 0.012], [r - 0.05, -en / 2], [r - 0.012, -en / 2 + 0.018], [r, -en / 2 + 0.045], [r, en / 2 - 0.045], [r - 0.012, en / 2 - 0.018], [r - 0.05, en / 2], [r - 0.12, en / 2 - 0.012]];
  g.izgara(Array.from({ length: n + 1 }, (_, i) => { const a = (i * 2 * Math.PI) / n; return profil.map(([q, y]) => ({ yer: [q * Math.cos(a), y, -q * Math.sin(a)], tip: T.lastik })); }));
  for (const y of [-1, 1]) {
    const h = Array.from({ length: n }, (_, i) => { const a = (i * 2 * Math.PI) / n; const q = r - 0.115; const p = [q * Math.cos(a), y * (en / 2 - 0.014), q * Math.sin(a)]; return { yer: p, loc: [p[0] / q, y, p[2] / q], tip: T.jant }; });
    h.push({ yer: [0, y * (en / 2 - 0.035), 0], loc: [0, y, 0], tip: T.jant });
    g.ekle(h, Array.from({ length: n }, (_, i) => (y < 0 ? [n, i, (i + 1) % n] : [n, (i + 1) % n, i])));
  }
  return g.bitir();
}

// Sürücü koltuğundan görünenler: ön panel, gösterge, direksiyon, dikiz aynası
export const DIREKSIYON = [0.4, 0.36, 0.9]; // göbeği
function icMekan() {
  const g = new Ag();
  const p = [[1.02, 0.95], [0.82, 0.985], [0.66, 0.975], [0.6, 0.94], [0.6, 0.93], [0.59, 0.85], [0.63, 0.7], [0.7, 0.45]];
  const yler = [-0.8, -0.5, -0.2, 0.05, 0.12, 0.22, 0.36, 0.5, 0.6, 0.66, 0.8];
  // Göstergenin üstünde siper
  g.izgara(yler.map((y) => { const k = Math.max(0, 1 - ((y - 0.36) / 0.24) ** 4); return p.map(([x, z], i) => ({ yer: [x - (i === 3 ? 0.1 : i === 2 ? 0.05 : 0) * k, y, z + (i === 3 ? 0.052 : i === 4 ? 0.055 : i === 2 ? 0.045 : i === 1 ? 0.02 : 0) * k], tip: T.ic })); }));
  const pano = (x, y0, y1, z0, z1, egik, n) => g.ekle([[y1, z0], [y0, z0], [y0, z1], [y1, z1]].map(([y, z]) => ({ yer: [x + (z - z0) * egik, y, z], loc: [(y1 - y) / (y1 - y0), (z - z0) / (z1 - z0), n], tip: T.gosterge })), [[0, 1, 2], [0, 2, 3]]);
  pano(0.545, 0.2, 0.52, 0.855, 0.98, 0.15, 0);
  pano(0.56, -0.18, 0.1, 0.8, 0.95, 0.12, 1);
  // Direksiyon: göbek çevresinde, düzlemi x ekseninden eğik; gölgelendirici loc ile çevirir
  const halka = (R, r, n, m) => Array.from({ length: n + 1 }, (_, i) => { const a = (i * 2 * Math.PI) / n; return Array.from({ length: m + 1 }, (_, j) => { const b = (j * 2 * Math.PI) / m; const q = R + r * Math.cos(b); return { yer: [r * Math.sin(b), q * Math.sin(a), q * Math.cos(a)], tip: T.direksiyon }; }); });
  g.izgara(halka(0.18, 0.015, 36, 8));
  const kol = (a, b, c, d) => g.kutu([-0.012, a, b], [0.012, c, d], T.direksiyon);
  kol(-0.175, -0.018, -0.05, 0.022); kol(0.05, -0.018, 0.175, 0.022); kol(-0.022, -0.175, 0.022, -0.04);
  g.kutu([-0.035, -0.062, -0.05], [0.02, 0.062, 0.045], T.direksiyon);
  // Dikiz aynası
  g.kutu([0.36, -0.12, 1.29], [0.39, 0.12, 1.355], T.alt);
  g.ekle([[0.112, 1.296], [-0.112, 1.296], [-0.112, 1.349], [0.112, 1.349]].map(([y, z]) => ({ yer: [0.358, y, z], tip: T.dikiz })), [[0, 1, 2], [0, 2, 3]]);
  // Kapı içleri
  for (const y of [-1, 1]) g.kutu([-1.2, y > 0 ? 0.74 : -0.84, 0.4], [0.95, y > 0 ? 0.84 : -0.74, 0.945], T.ic);
  return g.bitir();
}

const ON_EN = [[-2.2, 0.66], [-2.12, 0.78], [-1.9, 0.86], [-1.4, 0.895], [0, 0.9], [1.35, 0.895], [1.85, 0.85], [2.1, 0.74], [2.2, 0.6]];
/** Araç türleri: { ag, teker: ağ, tekerler: [x ön, x arka, y], r, boy, en, h: [gövde, tavan], kabin: [orta, yarı boy, yarı en] } */
export function arabaModelleri() {
  const sedan = {
    bel: [[-2.2, 0.8], [-2.13, 0.95], [-1.95, 0.99], [-1.5, 0.99], [-0.4, 0.955], [0.9, 0.93], [1.15, 0.915], [1.7, 0.83], [2.05, 0.71], [2.2, 0.58]], en: ON_EN,
    cati: [[-1.72, 0.98], [-0.98, 1.385], [-0.45, 1.455], [0.05, 1.445], [0.24, 1.405], [1.12, 0.92]], tavanEn: 0.6, on: 0.24, arka: -0.98, teker: [-1.42, 1.38],
  };
  const kasa = {
    bel: [[-1.95, 0.84], [-1.89, 0.98], [-1.7, 1.0], [-0.4, 0.965], [0.9, 0.935], [1.15, 0.92], [1.65, 0.84], [1.95, 0.72], [2.08, 0.6]], en: ON_EN.map(([x, w]) => [x > 0 ? (x * 2.08) / 2.2 : (x * 1.95) / 2.2, w * 0.985]),
    cati: [[-1.9, 0.99], [-1.55, 1.36], [-1.1, 1.465], [-0.1, 1.485], [0.2, 1.43], [1.08, 0.925]], tavanEn: 0.62, on: 0.2, arka: -1.55, teker: [-1.32, 1.3],
  };
  const minibus = {
    bel: [[-2.75, 1.1], [-2.7, 1.2], [-2.4, 1.2], [0.5, 1.18], [1.75, 1.14], [2.1, 1.06], [2.45, 0.9], [2.68, 0.74], [2.75, 0.62]], en: [[-2.75, 0.9], [-2.68, 0.96], [-2.3, 0.985], [0, 0.99], [1.7, 0.985], [2.3, 0.94], [2.6, 0.82], [2.75, 0.68]],
    cati: [[-2.72, 1.21], [-2.62, 2.18], [-2.3, 2.27], [0.7, 2.27], [1.2, 2.18], [2.1, 1.08]], tavanEn: 0.84, on: 1.2, arka: -2.62, teker: [-1.75, 1.75], tekerR: 0.35, taban: 0.3,
  };
  const ticari = {
    bel: [[-2.15, 0.94], [-2.1, 1.05], [-1.9, 1.06], [0.4, 1.04], [1.05, 1.02], [1.4, 0.98], [1.85, 0.84], [2.12, 0.72], [2.22, 0.6]], en: ON_EN.map(([x, w]) => [x > 0 ? (x * 2.22) / 2.2 : (x * 2.15) / 2.2, x < -1.5 ? Math.min(w * 1.06, 0.9) : w]),
    cati: [[-2.12, 1.06], [-2.02, 1.74], [-1.75, 1.83], [0.1, 1.84], [0.42, 1.76], [1.36, 1.0]], tavanEn: 0.7, on: 0.42, arka: -2.02, teker: [-1.36, 1.42],
  };
  const kupe = { // kuvvetli, iki kapılı, arkaya akan tavanlı araba
    bel: [[-2.28, 0.82], [-2.21, 0.97], [-2.02, 1.01], [-1.5, 1.0], [-0.5, 0.94], [0.6, 0.905], [1.0, 0.895], [1.7, 0.825], [2.15, 0.71], [2.34, 0.58]],
    en: [[-2.28, 0.72], [-2.2, 0.85], [-1.95, 0.935], [-1.4, 0.965], [-0.5, 0.94], [0.3, 0.935], [1.4, 0.955], [1.95, 0.9], [2.22, 0.79], [2.34, 0.66]],
    cati: [[-2.04, 1.0], [-1.4, 1.19], [-0.8, 1.32], [-0.3, 1.355], [0.05, 1.325], [1.0, 0.89]], tavanEn: 0.59, on: 0.05, arka: -0.8, teker: [-1.4, 1.44], tekerR: 0.35, taban: 0.17, spor: 1,
    ek: [[[-2.3, -0.8, 1.09], [-2.04, 0.8, 1.115]], [[-2.2, -0.62, 0.95], [-2.1, -0.58, 1.1]], [[-2.2, 0.58, 0.95], [-2.1, 0.62, 1.1]], [[1.05, -0.24, 0.86], [1.42, 0.24, 0.935]],
      [[2.05, -0.68, 0.16], [2.37, 0.68, 0.18]], ...[-0.66, -0.52, 0.52, 0.66].map((y) => [[-2.34, y - 0.045, 0.24], [-2.1, y + 0.045, 0.32]])], // kanat, kaput girişi, ön etek, egzozlar
  };
  const tur = (m, r, y, kabin) => {
    const [a, b] = [m.bel[0][0], m.bel[m.bel.length - 1][0]];
    return { ag: govde(m), tekerler: [m.teker[1], m.teker[0], y], r, boy: b - a, en: 1.8 * (m.en[4][1] / 0.9), olcu: [(a + b) / 2, (b - a) / 2 - 0.05, m.bel[3][1], ...kabin] };
  };
  const dolmus = { ag: midibus([-1.75, 2.15], 0.42), tekerler: [2.15, -1.75, 0.95], r: 0.42, buyuk: 0.42 / 0.33, boy: 7.2, en: 2.26, olcu: [0, 3.5, 1.3, -0.05, 3.4, 1.0, 2.75] };
  return {
    turler: [tur(sedan, 0.33, 0.785, [-0.32, 1.05, 0.68, 1.44]), tur(kasa, 0.33, 0.775, [-0.4, 1.2, 0.68, 1.47]), tur(minibus, 0.35, 0.865, [-0.5, 2.15, 0.9, 2.26]), tur(ticari, 0.33, 0.785, [-0.55, 1.5, 0.76, 1.82]), dolmus,
      { ...tur(kupe, 0.35, 0.83, [-0.45, 1.15, 0.7, 1.33]), buyuk: 0.35 / 0.33 }],
    teker: tekerlek(0.33, 0.21), ic: icMekan(),
  };
}

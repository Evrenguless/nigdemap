// Yayaların ve oyuncunun ağı: tek model; saç, sakal, başörtüsü, gözlük, etek ve çanta kişiye göre açılıp kapanır. Yakındakiler ince,
// uzaktakiler kaba ağla çizilir. Duruşu docs/poz.js hesaplar, docs/golgelendirici.js içindeki INSAN_VS büker. +x öne, +y sola, metre; boy 1,74.
export const INSAN_ALAN = 9; // yer (3), yön (3), parça, malzeme, aksesuar
export const PARCA = { govde: 0, solBacak: 1, sagBacak: 2, solKol: 3, sagKol: 4, etek: 5 };
export const MALZEME = { ten: 0, ust: 1, alt: 2, ayakkabi: 3, sac: 4, canta: 5, taban: 6, cam: 7, atki: 8 };
export const AKS = { kisaSac: 1, uzunSac: 2, ortu: 4, kasket: 8, etek: 16, canta: 32, sirt: 64, biyik: 128, gozluk: 256, sakal: 512, topuz: 1024, kivircik: 2048, kel: 4096, atki: 8192, kapuson: 16384, bere: 32768 };
/** Üst giysi: deseni INSAN_FS çizer */
export const GIYSI = { mont: 0, sisme: 1, gomlek: 2, ceket: 3, kapusonlu: 4, tisort: 5, cizgili: 6, onluk: 7, polis: 8, beyaz: 9, forma: 10, yelek: 11 };

const tepe = (v, orta, en) => Math.exp(-(((v - orta) / en) ** 2));
const gecis = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Başın yüzeyi. a: önden sola açı, e: yükseklik açısı, pay: yüzeyden dışarı (m). Döner: [x, y, z]
function yuzNoktasi(a, e, pay = 0) {
  const [ca, sa, ce, se] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)];
  const z = 1.635 + 0.118 * se * (se < 0 ? 1.02 : 1);
  const asagi = Math.max(0, (1.625 - z) / 0.11); // çeneye doğru
  const on = Math.max(0, ca);
  // Kafatası: arkası yuvarlak, yanları düz, çenesi dar
  let rx = (ca > 0 ? 0.094 : 0.104) * (1 - 0.1 * asagi * (ca > 0 ? 0.6 : 2.6));
  const ry = 0.0765 * (1 - 0.3 * asagi ** 1.6) * (1 + 0.03 * tepe(z, 1.69, 0.03));
  const kare = ce ** (se < 0 ? 0.62 : 0.86); // alt yarı dolgun: çene hattı
  let x = 0.006 + rx * ca * kare + (ca < 0 ? 0.01 * asagi * 0 : 0.008 * asagi);
  let y = ry * sa * kare;
  const ay = Math.abs(y);
  if (on > 0) {
    // Yüz düz iner; göz çukuru, kaş, elmacık, burun, dudak, çene
    const q = gecis(0.2, 0.75, on);
    x += q * (0.0035 * tepe(z, 1.678, 0.012) * tepe(ay, 0.03, 0.022) - 0.0105 * tepe(z, 1.652, 0.0125) * tepe(ay, 0.032, 0.0165) - 0.004 * tepe(z, 1.652, 0.02) * tepe(ay, 0.05, 0.02));
    x += q * 0.0045 * tepe(z, 1.618, 0.016) * tepe(ay, 0.042, 0.014);
    const burun = z > 1.6095 ? 0.006 + 0.0195 * gecis(1.672, 1.616, z) : 0.0255 * gecis(1.5955, 1.6095, z);
    x += q * burun * tepe(y, 0, 0.008 + 0.0062 * tepe(z, 1.6115, 0.01)) * (z < 1.68 ? 1 : tepe(z, 1.68, 0.012));
    x += q * (0.0075 * tepe(z, 1.5835, 0.0055) + 0.0072 * tepe(z, 1.5715, 0.0055) - 0.0035 * tepe(z, 1.5775, 0.0022)) * tepe(y, 0, 0.0185);
    x += q * 0.004 * tepe(z, 1.58, 0.018) * tepe(y, 0, 0.03) - q * 0.003 * tepe(z, 1.559, 0.006) * tepe(y, 0, 0.022);
    x += q * 0.0085 * tepe(z, 1.54, 0.014) * tepe(y, 0, 0.022);
    y += Math.sign(y) * 0.003 * tepe(z, 1.618, 0.018) * (1 - q);
  }
  rx = Math.hypot(ca * ce, sa * ce, se) || 1;
  return [x + (pay * ca * ce) / rx, y + (pay * sa * ce) / rx, z + (pay * se) / rx];
}

/** ince: yakından görünen ayrıntılı ağ; değilse uzaktakiler için kaba ağ */
export function insanModeli(ince = true) {
  const k = [];
  const d = [];
  const ekle = (nokta, yuz, parca, aks) => {
    const yon = nokta.map(() => [0, 0, 0]);
    for (const [a, b, c] of yuz) {
      const [p, q, r] = [nokta[a].p, nokta[b].p, nokta[c].p];
      const [u, v] = [[q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]];
      const s = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const i of [a, b, c]) for (let e = 0; e < 3; e++) yon[i][e] += s[e];
    }
    const ilk = k.length / INSAN_ALAN;
    nokta.forEach(({ p, m }, i) => { const l = Math.hypot(...yon[i]) || 1; k.push(...p, ...yon[i].map((v) => v / l), parca, m, aks); });
    for (const y of yuz) d.push(...y.map((i) => ilk + i));
  };
  // Üst üste halkalar: her halka n noktalı; aşağıdan yukarı
  const sar = (halka, parca, aks, alt = true, ust = true) => {
    const n = halka[0].length;
    const nokta = halka.flat();
    const yuz = [];
    for (let h = 0; h < halka.length - 1; h++) for (let i = 0; i < n; i++) { const [a, b] = [h * n + i, h * n + ((i + 1) % n)]; yuz.push([a, b, b + n], [a, b + n, a + n]); }
    for (const [var_, h, ters] of [[alt, 0, true], [ust, halka.length - 1, false]]) {
      if (!var_) continue;
      const o = nokta.length;
      nokta.push({ p: [0, 1, 2].map((e) => halka[h].reduce((t, q) => t + q.p[e], 0) / n), m: halka[h][0].m });
      for (let i = 0; i < n; i++) { const [a, b] = [h * n + i, h * n + ((i + 1) % n)]; yuz.push(ters ? [o, b, a] : [o, a, b]); }
    }
    ekle(nokta, yuz, parca, aks);
  };
  // Elips halkalar: [z, x yarıçapı, y yarıçapı, x merkez, y merkez, malzeme]; kose: 2 elips, büyüdükçe köşeli
  const tup = (tum, parca, aks = 0, n = 10, kapak = true, kose = 2) => {
    const halkalar = ince || tum.length < 5 ? tum : tum.filter((_, i) => i % 2 === 0 || i === tum.length - 1);
    const m0 = ince ? n : Math.max(5, Math.round(n * 0.5));
    const kuvvet = (v) => Math.sign(v) * Math.abs(v) ** (2 / kose);
    sar(halkalar.map(([z, rx, ry, cx = 0, cy = 0, m = 0]) => Array.from({ length: m0 }, (_, i) => { const a = (i * 2 * Math.PI) / m0; return { p: [cx + rx * kuvvet(Math.cos(a)), cy + ry * kuvvet(Math.sin(a)), z], m }; })), parca, aks, kapak, kapak);
  };
  // Bir eksen boyunca giden boru: [[x, y, z, yarıçap]]
  const boru = (nokta, parca, aks, m, n = 6) => {
    const birim = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
    const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let yan;
    sar(nokta.map((p, i) => {
      const e = birim([0, 1, 2].map((q) => nokta[Math.min(i + 1, nokta.length - 1)][q] - nokta[Math.max(i - 1, 0)][q]));
      yan = birim(capraz(capraz(e, yan ?? (Math.abs(e[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1])), e));
      const v = capraz(e, yan);
      return Array.from({ length: n }, (_, j) => { const a = (j * 2 * Math.PI) / n; return { p: [0, 1, 2].map((q) => p[q] + p[3] * (yan[q] * Math.cos(a) + v[q] * Math.sin(a))), m }; });
    }), parca, aks);
  };
  const { ten, ust, alt, ayakkabi, sac, canta, taban, cam, atki } = MALZEME;

  /* ---- Gövde: pantolon üstü, giysi, yaka, boyun ---- */
  tup([[0.79, 0.05, 0.06, 0, 0, alt], [0.84, 0.086, 0.13, -0.004, 0, alt], [0.89, 0.11, 0.163, -0.008, 0, alt], [0.95, 0.108, 0.16, -0.002, 0, alt], [1.0, 0.1, 0.15, 0, 0, alt]], 0, 0, 18, true, 2.25);
  tup([[0.915, 0.108, 0.162, -0.002, 0, ust], [0.905, 0.1235, 0.1755, -0.002, 0, ust], [0.93, 0.1265, 0.1785, -0.002, 0, ust], [0.99, 0.12, 0.171, 0, 0, ust], [1.06, 0.1135, 0.1625, 0.002, 0, ust], [1.13, 0.115, 0.1655, 0.004, 0, ust], [1.21, 0.1215, 0.1775, 0.006, 0, ust],
    [1.28, 0.1235, 0.188, 0.004, 0, ust], [1.34, 0.118, 0.1905, 0, 0, ust], [1.385, 0.107, 0.181, -0.006, 0, ust], [1.42, 0.094, 0.158, -0.01, 0, ust], [1.448, 0.08, 0.122, -0.01, 0, ust], [1.468, 0.069, 0.088, -0.006, 0, ust], [1.48, 0.064, 0.072, -0.004, 0, ust]], 0, 0, 24, true, 2.3);
  if (ince) tup([[1.455, 0.068, 0.082, -0.004, 0, ust], [1.492, 0.069, 0.073, -0.004, 0, ust], [1.506, 0.0655, 0.0685, -0.006, 0, ust], [1.494, 0.0585, 0.061, -0.005, 0, ust], [1.47, 0.056, 0.058, -0.004, 0, ust]], 0, 0, 18, false); // yaka
  tup([[1.44, 0.056, 0.062, -0.006, 0, ten], [1.48, 0.0535, 0.0565, -0.006, 0, ten], [1.52, 0.051, 0.053, -0.006, 0, ten], [1.575, 0.052, 0.053, -0.004, 0, ten], [1.6, 0.05, 0.05, -0.006, 0, ten]], 0, 0, 14, false);

  /* ---- Baş ---- */
  // pay(a, e): yüzeyden dışarı; saç ve sakal aynı yüzeyin dışına taşan kabuklarıdır, dipleri derinin altında kalır
  const kafa = (en, boy, pay, m, aks, { e0 = -1.5, e1 = 1.55 } = {}) => {
    const h = [];
    for (let i = 0; i <= boy; i++) {
      const e = e0 + ((e1 - e0) * i) / boy;
      h.push(Array.from({ length: en }, (_, j) => {
        let a = (j * 2 * Math.PI) / en;
        if (a > Math.PI) a -= 2 * Math.PI;
        a = ince ? a - 0.42 * Math.sin(a) * (pay ? 0.3 : 1) : a; // önde sık
        return { p: yuzNoktasi(a, e, pay ? pay(a, e) : 0), m };
      }));
    }
    sar(h, 0, aks);
  };
  if (ince) kafa(34, 34, null, ten, 0); else kafa(12, 9, null, ten, 0);
  for (const y of ince ? [-1, 1] : []) { // kulak: kepçe ve meme
    tup([[1.603, 0.007, 0.004, 0.002, y * 0.0725, ten], [1.615, 0.011, 0.0065, 0, y * 0.0755, ten], [1.635, 0.0145, 0.0075, -0.003, y * 0.0785, ten], [1.655, 0.0165, 0.0085, -0.006, y * 0.081, ten], [1.668, 0.013, 0.007, -0.007, y * 0.0815, ten], [1.675, 0.004, 0.003, -0.007, y * 0.08, ten]], 0, 0, 9);
  }
  const [en, boy] = ince ? [32, 20] : [9, 6];
  const dalga = (a, e, s) => Math.sin(a * 9 + e * 3) * Math.sin(e * 11 + a * 2) * s;
  // Saç çizgisi: önde alın, yanda şakak, arkada ense. + içeride
  const cizgi = (a, e, alin, sakak, ense) => { const q = Math.abs(a); const sinir = q < 0.95 ? alin : q < 1.55 ? alin + (sakak - alin) * gecis(0.95, 1.2, q) : sakak + (ense - sakak) * gecis(1.55, 2.1, q); return gecis(sinir - 0.17, sinir + 0.19, e); };
  const e0 = -0.95;
  kafa(en, boy, (a, e) => -0.008 + cizgi(a, e, 0.5, -0.12, -0.62) * (0.015 + 0.01 * gecis(0.5, 1.2, e) + 0.009 * tepe(a, 0.35, 0.9) * gecis(0.45, 0.8, e) + (ince ? dalga(a, e, 0.0028) : 0)), sac, AKS.kisaSac, { e0 });
  kafa(en, boy, (a, e) => -0.008 + cizgi(a, e, 0.56, -0.35, -0.8) * (0.03 + 0.012 * gecis(0.3, 1.2, e) + (ince ? dalga(a * 1.7, e * 1.6, 0.009) : 0)), sac, AKS.kivircik, { e0 });
  kafa(en, boy, (a, e) => -0.008 + cizgi(a, e, 1.35, -0.1, -0.62) * (1 - gecis(0.5, 0.75, e)) * 0.015, sac, AKS.kel, { e0 });
  kafa(en, boy, (a, e) => -0.008 + cizgi(a, e, 0.55, -0.55, -0.9) * (0.024 + 0.006 * gecis(0.5, 1.2, e) - 0.012 * tepe(a, 0, 0.05) * gecis(0.5, 0.7, e)), sac, AKS.uzunSac, { e0 });
  kafa(en, boy, (a, e) => -0.008 + cizgi(a, e, 0.52, -0.2, -0.7) * 0.016, sac, AKS.topuz, { e0 });
  kafa(en, boy, (a, e) => -0.008 + 0.0165 * gecis(0.2, 0.55, Math.abs(a)) * (1 - gecis(1.3, 1.8, Math.abs(a))) * (1 - gecis(-0.36, -0.02, e - 0.2 * gecis(0.9, 1.4, Math.abs(a)))) + 0.0165 * (1 - gecis(0.25, 0.6, Math.abs(a))) * (1 - gecis(-0.72, -0.5, e)), sac, AKS.sakal, { e0: -1.45, e1: 0.15 });
  kafa(en, boy, (a, e) => -0.01 + cizgi(a, e, 0.34, 0.02, -0.25) * (0.027 + 0.014 * tepe(e, 1.5, 0.5)), sac, AKS.bere, { e0: -0.6 });
  // Uzun saçın omza inen kısmı ve topuz
  tup([[1.33, 0.012, 0.055, -0.112, 0, sac], [1.37, 0.026, 0.083, -0.108, 0, sac], [1.44, 0.036, 0.098, -0.09, 0, sac], [1.52, 0.05, 0.1, -0.062, 0, sac], [1.6, 0.066, 0.099, -0.042, 0, sac], [1.66, 0.07, 0.092, -0.036, 0, sac]], 0, AKS.uzunSac, 16, true, 2.2);
  if (ince) for (const s of [-1, 1]) boru([[0.035, s * 0.083, 1.66, 0.012], [0.03, s * 0.092, 1.59, 0.02], [0.02, s * 0.098, 1.5, 0.022], [0.032, s * 0.1, 1.42, 0.016], [0.045, s * 0.098, 1.37, 0.004]], 0, AKS.uzunSac, sac, 8);
  tup([[1.685, 0.01, 0.012, -0.122, 0, sac], [1.7, 0.034, 0.036, -0.125, 0, sac], [1.725, 0.041, 0.044, -0.122, 0, sac], [1.748, 0.03, 0.033, -0.115, 0, sac], [1.758, 0.008, 0.008, -0.11, 0, sac]], 0, AKS.topuz, 12);
  // Başörtüsü: yüzü çevreler, çenenin altından bağlanır, omza ve göğse iner
  kafa(en, boy, (a, e) => { const q = Math.abs(a); const acik = Math.max(gecis(0.86, 1.38, q + 0.12 * tepe(e, -0.9, 0.3)), gecis(0.36, 0.78, e)); return -0.014 + acik * (0.032 + 0.007 * gecis(0.4, 1.3, e) + (ince ? 0.0016 * Math.sin(e * 16 + q * 7) : 0)); }, sac, AKS.ortu, { e0: -1.25 });
  tup([[1.27, 0.088, 0.13, 0.062, 0, sac], [1.285, 0.096, 0.15, 0.058, 0, sac], [1.33, 0.132, 0.2, 0.012, 0, sac], [1.385, 0.134, 0.2, -0.002, 0, sac], [1.43, 0.118, 0.165, -0.003, 0, sac], [1.465, 0.096, 0.115, -0.002, 0, sac], [1.5, 0.084, 0.092, 0, 0, sac], [1.53, 0.083, 0.083, -0.004, 0, sac], [1.56, 0.078, 0.082, -0.014, 0, sac], [1.6, 0.062, 0.083, -0.036, 0, sac]], 0, AKS.ortu, 20);
  // Kasket: sekiz dilimli yumuşak tepe ve siperlik
  tup([[1.692, 0.101, 0.0865, 0.002, 0, sac], [1.712, 0.11, 0.0945, 0.003, 0, sac], [1.735, 0.124, 0.108, 0.006, 0, sac], [1.752, 0.118, 0.103, 0.008, 0, sac], [1.768, 0.082, 0.072, 0.006, 0, sac], [1.774, 0.02, 0.02, 0.002, 0, sac]], 0, AKS.kasket, 18);
  tup([[1.689, 0.052, 0.07, 0.108, 0, sac], [1.694, 0.061, 0.078, 0.108, 0, sac], [1.703, 0.05, 0.073, 0.1, 0, sac], [1.716, 0.03, 0.066, 0.086, 0, sac]], 0, AKS.kasket, 14);
  if (ince) { // gözlük: iki çerçeve, köprü, saplar
    for (const s of [-1, 1]) {
      boru(Array.from({ length: 13 }, (_, i) => { const a = (i * Math.PI) / 6; return [0.1035 - 0.1 * Math.abs(0.02 * Math.cos(a)), s * (0.0325 + 0.0205 * Math.cos(a)), 1.65 + 0.0155 * Math.sin(a), 0.0016]; }), 0, AKS.gozluk, cam, 4);
      boru([[0.099, s * 0.053, 1.655, 0.0015], [0.06, s * 0.08, 1.656, 0.0015], [0, s * 0.083, 1.656, 0.0015]], 0, AKS.gozluk, cam, 4);
    }
    boru([[0.105, -0.012, 1.654, 0.0015], [0.1085, 0, 1.656, 0.0015], [0.105, 0.012, 1.654, 0.0015]], 0, AKS.gozluk, cam, 4);
  }
  // Atkı: boyna dolanır, bir ucu öne sarkar
  tup([[1.44, 0.07, 0.085, 0.002, 0, atki], [1.455, 0.092, 0.1, 0.004, 0, atki], [1.485, 0.095, 0.097, 0.006, 0, atki], [1.512, 0.083, 0.083, 0.004, 0, atki], [1.525, 0.062, 0.062, 0.002, 0, atki]], 0, AKS.atki, 16);
  tup([[1.13, 0.008, 0.036, 0.13, 0.045, atki], [1.2, 0.012, 0.036, 0.134, 0.046, atki], [1.35, 0.016, 0.034, 0.126, 0.044, atki], [1.46, 0.02, 0.03, 0.088, 0.035, atki]], 0, AKS.atki, 8);
  // Sırta düşen kapüşon
  tup([[1.35, 0.018, 0.065, -0.122, 0, ust], [1.39, 0.045, 0.105, -0.108, 0, ust], [1.44, 0.062, 0.112, -0.075, 0, ust], [1.485, 0.064, 0.095, -0.05, 0, ust], [1.505, 0.045, 0.075, -0.045, 0, ust]], 0, AKS.kapuson, 16);

  /* ---- Bacak, ayakkabı, kol, el: eklemleri gölgelendirici büker ---- */
  for (const [y, bacak, kol] of [[0.088, 1, 3], [-0.088, 2, 4]]) {
    const s = Math.sign(y);
    tup([[0.062, 0.05, 0.047, -0.014, y, alt], [0.075, 0.061, 0.055, -0.012, y, alt], [0.1, 0.0595, 0.0535, -0.012, y, alt], [0.18, 0.0575, 0.054, -0.014, y, alt], [0.27, 0.061, 0.0565, -0.014, y, alt], [0.35, 0.0625, 0.058, -0.01, y, alt], [0.42, 0.0605, 0.0565, 0, y, alt], [0.455, 0.061, 0.057, 0.004, y, alt], [0.485, 0.0625, 0.0575, 0.006, y, alt], [0.52, 0.064, 0.0595, 0.005, y, alt],
      [0.6, 0.0705, 0.066, 0.003, y, alt], [0.7, 0.08, 0.0745, 0.001, y, alt], [0.8, 0.0905, 0.0805, -0.002, y, alt], [0.88, 0.1, 0.0815, -0.004, y, alt], [0.94, 0.098, 0.076, -0.004, y, alt]], bacak, 0, 14);
    // Ayakkabı: taban, yüz, dil
    tup([[0.001, 0.13, 0.038, 0.047, y, taban], [0.006, 0.134, 0.0425, 0.047, y, taban], [0.022, 0.135, 0.0435, 0.047, y, taban], [0.0235, 0.129, 0.0405, 0.046, y, taban]], bacak, 0, 18, true, 2.6);
    tup([[0.02, 0.128, 0.0405, 0.046, y, ayakkabi], [0.042, 0.122, 0.0395, 0.041, y, ayakkabi], [0.06, 0.1, 0.0375, 0.022, y, ayakkabi], [0.078, 0.073, 0.0365, -0.002, y, ayakkabi], [0.1, 0.056, 0.0375, -0.014, y, ayakkabi], [0.118, 0.05, 0.036, -0.016, y, ayakkabi]], bacak, 0, 18, true, 2.3);
    // Kol ve manşet
    tup([[0.862, 0.0285, 0.027, 0.012, s * 0.2475, ust], [0.858, 0.0335, 0.0315, 0.012, s * 0.2475, ust], [0.885, 0.0345, 0.0325, 0.011, s * 0.2465, ust], [0.93, 0.0365, 0.0345, 0.009, s * 0.2445, ust], [1.0, 0.0405, 0.0385, 0.005, s * 0.241, ust], [1.06, 0.0425, 0.041, 0.001, s * 0.2365, ust], [1.1, 0.0435, 0.042, -0.002, s * 0.2335, ust], [1.14, 0.0445, 0.0425, -0.003, s * 0.23, ust], [1.2, 0.0485, 0.0455, -0.002, s * 0.222, ust], [1.28, 0.0535, 0.05, -0.002, s * 0.2085, ust],
      [1.345, 0.0585, 0.0535, -0.003, s * 0.1925, ust], [1.39, 0.0575, 0.0525, -0.005, s * 0.176, ust], [1.42, 0.048, 0.0455, -0.007, s * 0.158, ust], [1.44, 0.026, 0.028, -0.008, s * 0.142, ust]], kol, 0, 14);
    if (!ince) { tup([[0.735, 0.016, 0.012, 0.024, s * 0.248, ten], [0.77, 0.036, 0.018, 0.02, s * 0.25, ten], [0.82, 0.036, 0.022, 0.014, s * 0.251, ten], [0.87, 0.026, 0.024, 0.012, s * 0.25, ten]], kol, 0, 8); continue; }
    // El: bilek, avuç, dört parmak ve başparmak; hafif kıvrık durur
    const yc = s * 0.2475;
    tup([[0.776, 0.039, 0.0115, 0.0155, yc - s * 0.002, ten], [0.79, 0.041, 0.0135, 0.0145, yc - s * 0.001, ten], [0.815, 0.0385, 0.0155, 0.013, yc, ten], [0.836, 0.031, 0.0165, 0.012, yc, ten], [0.855, 0.0245, 0.0185, 0.012, yc, ten], [0.88, 0.0255, 0.0225, 0.0115, yc, ten]], kol, 0, 14, true, 2.4);
    [[0.0425, 0.067, 0.0078], [0.0235, 0.076, 0.0083], [0.004, 0.071, 0.0079], [-0.0145, 0.057, 0.0068]].forEach(([x, uzun, r]) => {
      const ic = -s; // avuç içi bedene bakar
      boru([[x * 0.9, yc, 0.792, r], [x, yc + ic * 0.003, 0.78 - uzun * 0.28, r * 1.02], [x, yc + ic * 0.011, 0.78 - uzun * 0.62, r * 0.95], [x - 0.001, yc + ic * 0.0235, 0.78 - uzun * 0.88, r * 0.86], [x - 0.001, yc + ic * 0.029, 0.78 - uzun * 0.95, r * 0.45]], kol, 0, ten, 7);
    });
    boru([[0.032, yc - s * 0.002, 0.835, 0.0105], [0.05, yc - s * 0.008, 0.815, 0.0105], [0.061, yc - s * 0.014, 0.79, 0.0088], [0.064, yc - s * 0.019, 0.768, 0.0075], [0.064, yc - s * 0.021, 0.759, 0.004]], kol, 0, ten, 7);
  }
  // Etek: pileli, diz altına iner
  const pile = ince ? 28 : 12;
  sar([[0.24, 0.185, 0.215, 1], [0.34, 0.176, 0.207, 0.9], [0.5, 0.162, 0.196, 0.7], [0.65, 0.15, 0.19, 0.5], [0.8, 0.138, 0.185, 0.3], [0.93, 0.126, 0.176, 0.1], [1.0, 0.118, 0.168, 0]].map(([z, rx, ry, p]) => Array.from({ length: pile }, (_, i) => { const a = (i * 2 * Math.PI) / pile; const q = 1 + (ince ? 0.035 * p * (i % 2 ? 1 : -1) : 0); return { p: [rx * q * Math.cos(a), ry * q * Math.sin(a), z], m: alt }; })), PARCA.etek, AKS.etek, false, false);
  // El çantası: omuzdan askılı
  tup([[0.9, 0.11, 0.032, 0.01, -0.225, canta], [0.915, 0.125, 0.042, 0.01, -0.226, canta], [1.02, 0.118, 0.036, 0.01, -0.222, canta], [1.045, 0.1, 0.018, 0.01, -0.22, canta]], 0, AKS.canta, 14, true, 3);
  if (ince) for (const x of [-0.07, 0.085]) boru([[x, -0.222, 1.04, 0.006], [x * 0.85, -0.215, 1.18, 0.006], [x * 0.6, -0.196, 1.33, 0.006], [x * 0.2, -0.165, 1.435, 0.006]], 0, AKS.canta, canta, 5);
  // Sırt çantası: gövde, ön cep, kapak, askılar
  tup([[0.985, 0.045, 0.115, -0.165, 0, canta], [1.0, 0.07, 0.14, -0.175, 0, canta], [1.12, 0.082, 0.148, -0.185, 0, canta], [1.27, 0.078, 0.143, -0.182, 0, canta], [1.36, 0.062, 0.125, -0.168, 0, canta], [1.395, 0.035, 0.09, -0.152, 0, canta]], 0, AKS.sirt, 16, true, 2.9);
  if (ince) {
    tup([[1.02, 0.03, 0.09, -0.25, 0, canta], [1.03, 0.038, 0.1, -0.25, 0, canta], [1.15, 0.038, 0.102, -0.252, 0, canta], [1.175, 0.022, 0.09, -0.248, 0, canta]], 0, AKS.sirt, 14, true, 3.4);
    boru([[-0.16, -0.02, 1.385, 0.006], [-0.155, -0.012, 1.425, 0.006], [-0.155, 0.012, 1.425, 0.006], [-0.16, 0.02, 1.385, 0.006]], 0, AKS.sirt, canta, 5);
    for (const s of [-1, 1]) boru([[-0.12, s * 0.1, 1.05, 0.012], [-0.04, s * 0.168, 1.08, 0.014], [0.06, s * 0.158, 1.14, 0.017], [0.118, s * 0.125, 1.25, 0.019], [0.108, s * 0.112, 1.36, 0.019], [0.05, s * 0.105, 1.432, 0.019], [-0.045, s * 0.1, 1.447, 0.018], [-0.13, s * 0.095, 1.37, 0.014]], 0, AKS.sirt, canta, 6);
  }
  return { kose: new Float32Array(k), dizin: new Uint16Array(d) };
}

const ayar = (r, d) => d[Math.floor(r() * d.length)];
const TEN = [[0.84, 0.64, 0.51], [0.79, 0.58, 0.45], [0.71, 0.5, 0.37], [0.88, 0.7, 0.58]];
const SAC = [[0.05, 0.04, 0.035], [0.1, 0.062, 0.042], [0.2, 0.12, 0.07], [0.55, 0.53, 0.5]];
const ORTU = [[0.62, 0.52, 0.42], [0.24, 0.27, 0.4], [0.58, 0.3, 0.34], [0.74, 0.7, 0.62], [0.2, 0.36, 0.33], [0.13, 0.13, 0.15], [0.5, 0.42, 0.55]];
const UST = [[0.12, 0.13, 0.16], [0.17, 0.21, 0.31], [0.33, 0.34, 0.35], [0.4, 0.31, 0.22], [0.28, 0.33, 0.24], [0.5, 0.12, 0.13], [0.72, 0.7, 0.66], [0.26, 0.4, 0.55], [0.56, 0.45, 0.3], [0.86, 0.85, 0.82]];
const ALT = [[0.13, 0.16, 0.24], [0.2, 0.27, 0.4], [0.1, 0.1, 0.12], [0.3, 0.29, 0.28], [0.44, 0.38, 0.29]];
const { mont, sisme, gomlek, ceket, kapusonlu, tisort, cizgili, forma } = GIYSI;
/** Rastgele bir kişinin görünüşü. r: 0-1 rastgele üreten işlev; cocuk: okul çağında biri */
export function gorunus(r = Math.random, cocuk = r() < 0.09) {
  const kadin = r() < 0.48;
  const yasli = !cocuk && r() < 0.2;
  let aks;
  let bas = ayar(r, SAC.slice(0, 3));
  if (yasli) [, , , bas] = SAC;
  if (kadin) {
    const ortulu = !cocuk && r() < (yasli ? 0.8 : 0.38);
    aks = ortulu ? AKS.ortu : r() < 0.35 ? AKS.topuz : AKS.uzunSac;
    if (ortulu) bas = ayar(r, ORTU);
    if (r() < (ortulu ? 0.65 : 0.18)) aks |= AKS.etek;
    if (!cocuk && r() < 0.55) aks |= AKS.canta;
  } else {
    aks = r() < 0.16 ? AKS.kivircik : !cocuk && r() < (yasli ? 0.4 : 0.1) ? AKS.kel : AKS.kisaSac;
    if (!cocuk && r() < (yasli ? 0.55 : 0.05)) { aks = AKS.kasket | AKS.kisaSac; if (r() < 0.7) bas = [0.24, 0.22, 0.2]; }
    if (!cocuk && r() < (yasli ? 0.6 : 0.25)) aks |= AKS.biyik;
    if (!cocuk && !yasli && r() < 0.28) aks |= AKS.sakal | AKS.biyik;
  }
  if (!cocuk && r() < (yasli ? 0.45 : 0.16)) aks |= AKS.gozluk;
  if (!yasli && !(aks & AKS.canta) && r() < (cocuk ? 0.7 : 0.25)) aks |= AKS.sirt;
  if (!(aks & AKS.ortu) && r() < 0.1) aks |= AKS.atki;
  const giysi = cocuk ? ayar(r, [tisort, kapusonlu, cizgili, forma, mont]) : yasli ? ayar(r, [ceket, mont, gomlek, cizgili]) : kadin ? ayar(r, [mont, tisort, cizgili, kapusonlu, gomlek, sisme]) : ayar(r, [gomlek, gomlek, tisort, kapusonlu, mont, ceket, sisme, cizgili]);
  if (giysi === kapusonlu && !(aks & (AKS.ortu | AKS.uzunSac))) aks |= AKS.kapuson;
  const boy = cocuk ? 0.7 + r() * 0.14 : (kadin ? 0.93 : 1) * (0.96 + r() * 0.08) * (yasli ? 0.97 : 1);
  return { aks, sac: bas, ten: ayar(r, TEN), ust: ayar(r, UST), alt: aks & AKS.etek && r() < 0.6 ? ayar(r, UST.slice(0, 5)) : ayar(r, ALT), boy, yasli, cocuk, giysi, kalip: cocuk ? 2 : kadin ? 1 : 0, kilo: cocuk ? r() * 0.15 : r() ** 2 * (yasli ? 0.75 : 0.55) - 0.08 };
}
export const OYUNCU = { aks: AKS.kisaSac | AKS.sirt | AKS.kapuson, sac: [0.06, 0.045, 0.035], ten: [0.79, 0.58, 0.45], ust: [0.56, 0.1, 0.09], alt: [0.13, 0.17, 0.27], boy: 1.02, giysi: kapusonlu, kalip: 0, kilo: 0 };

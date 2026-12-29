// Yayaların ve oyuncunun ağı: tek model; saç, başörtüsü, kasket, etek ve çanta kişiye göre açılıp kapanır.
// Yürüyüşü docs/golgelendirici.js içindeki INSAN_VS yapar. +x öne, +y sola, metre; boy 1,74.
export const INSAN_ALAN = 9; // yer (3), yön (3), parça, malzeme, aksesuar
export const PARCA = { govde: 0, solBacak: 1, sagBacak: 2, solKol: 3, sagKol: 4, etek: 5 };
export const MALZEME = { ten: 0, ust: 1, alt: 2, ayakkabi: 3, sac: 4, canta: 5 };
export const AKS = { kisaSac: 1, uzunSac: 2, ortu: 4, kasket: 8, etek: 16, canta: 32, sirt: 64, biyik: 128 };

export function insanModeli() {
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
  // Üst üste elipsler: [z, x yarıçapı, y yarıçapı, x merkez, y merkez, malzeme]; aşağıdan yukarı
  const tup = (halkalar, parca, aks = 0, n = 10, kapak = true) => {
    const nokta = [];
    for (const [z, rx, ry, cx = 0, cy = 0, m = 0] of halkalar) for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n; nokta.push({ p: [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z], m }); }
    const yuz = [];
    for (let h = 0; h < halkalar.length - 1; h++) for (let i = 0; i < n; i++) { const [a, b] = [h * n + i, h * n + ((i + 1) % n)]; yuz.push([a, b, b + n], [a, b + n, a + n]); }
    if (kapak) for (const [h, ters] of [[0, true], [halkalar.length - 1, false]]) {
      const [z, , , cx = 0, cy = 0, m = 0] = halkalar[h];
      nokta.push({ p: [cx, cy, z], m });
      const o = nokta.length - 1;
      for (let i = 0; i < n; i++) { const [a, b] = [h * n + i, h * n + ((i + 1) % n)]; yuz.push(ters ? [o, b, a] : [o, a, b]); }
    }
    ekle(nokta, yuz, parca, aks);
  };
  const { ten, ust, alt, ayakkabi, sac, canta } = MALZEME;
  // Gövde
  tup([[0.8, 0.045, 0.05, 0, 0, alt], [0.86, 0.088, 0.13, 0, 0, alt], [0.92, 0.112, 0.166, 0, 0, alt], [0.955, 0.114, 0.168, 0, 0, alt], [0.93, 0.124, 0.178, 0, 0, ust], [0.98, 0.122, 0.174, 0, 0, ust], [1.08, 0.112, 0.158, 0, 0, ust], [1.22, 0.122, 0.178, 0.005, 0, ust],
    [1.33, 0.12, 0.192, 0, 0, ust], [1.39, 0.108, 0.186, -0.005, 0, ust], [1.43, 0.09, 0.155, -0.008, 0, ust], [1.465, 0.074, 0.105, -0.006, 0, ust], [1.495, 0.064, 0.07, 0, 0, ust]], 0, 0, 14);
  tup([[1.45, 0.06, 0.062, 0, 0, ten], [1.5, 0.056, 0.057, 0.002, 0, ten], [1.57, 0.054, 0.054, 0.008, 0, ten]], 0, 0, 8, false);
  // Baş: çeneye doğru daralır
  const kure = (cx, cz, rx, ry, rz, m, aks, { bas = 0, son = 9, n = 12, sekil = (p) => p } = {}) => {
    const h = [];
    for (let i = bas; i <= son; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 9; h.push([cz + rz * Math.sin(a), Math.max(rx * Math.cos(a), 0.002), Math.max(ry * Math.cos(a), 0.002), cx, 0, m]); }
    tup(h.map(sekil), 0, aks, n);
  };
  kure(0.018, 1.635, 0.098, 0.078, 0.122, ten, 0, { sekil: ([z, rx, ry, cx, cy, m]) => { const t = Math.max(0, (1.62 - z) / 0.11); return [z, rx * (1 - 0.18 * t), ry * (1 - 0.16 * t), cx + 0.012 * t, cy, m]; } });
  tup([[1.6, 0.012, 0.014, 0.112, 0, ten], [1.625, 0.018, 0.012, 0.112, 0, ten], [1.66, 0.006, 0.008, 0.108, 0, ten]], 0, 0, 6); // burun
  for (const y of [-1, 1]) tup([[1.605, 0.012, 0.008, 0.005, y * 0.079, ten], [1.65, 0.018, 0.01, 0, y * 0.081, ten]], 0, 0, 6); // kulak
  // Saç: alın çizgisinin üstü ve ense
  const geri = (g) => ([z, rx, ry, cx, cy, m]) => [z, rx, ry, cx - g * Math.min(1, Math.max(0, (1.7 - z) / 0.06)), cy, m];
  kure(0.006, 1.65, 0.106, 0.087, 0.122, sac, AKS.kisaSac, { bas: 4, sekil: geri(0.036) });
  kure(-0.03, 1.62, 0.07, 0.084, 0.1, sac, AKS.kisaSac, { bas: 1, son: 6 });
  kure(0.004, 1.655, 0.112, 0.094, 0.124, sac, AKS.uzunSac, { bas: 4, sekil: geri(0.034) });
  tup([[1.36, 0.028, 0.08, -0.105, 0, sac], [1.45, 0.045, 0.1, -0.085, 0, sac], [1.6, 0.07, 0.097, -0.045, 0, sac], [1.7, 0.075, 0.094, -0.035, 0, sac]], 0, AKS.uzunSac);
  // Başörtüsü: yüzü açık bırakır, omza iner
  kure(0.0, 1.652, 0.116, 0.098, 0.13, sac, AKS.ortu, { bas: 4, sekil: geri(0.03) });
  tup([[1.38, 0.105, 0.17, -0.005, 0, sac], [1.45, 0.1, 0.13, 0, 0, sac], [1.505, 0.09, 0.092, 0.004, 0, sac], [1.54, 0.094, 0.094, -0.012, 0, sac], [1.6, 0.085, 0.1, -0.035, 0, sac], [1.7, 0.09, 0.098, -0.028, 0, sac]], 0, AKS.ortu, 12);
  // Kasket
  tup([[1.695, 0.108, 0.09, 0.008, 0, sac], [1.725, 0.128, 0.108, 0.014, 0, sac], [1.755, 0.11, 0.095, 0.01, 0, sac], [1.772, 0.05, 0.045, 0, 0, sac]], 0, AKS.kasket, 12);
  tup([[1.69, 0.05, 0.07, 0.115, 0, sac], [1.704, 0.052, 0.072, 0.108, 0, sac]], 0, AKS.kasket, 10);
  // Bacak ve kollar: eklemleri gölgelendirici büker
  for (const [y, bacak, kol] of [[0.088, 1, 3], [-0.088, 2, 4]]) {
    tup([[0.07, 0.05, 0.048, -0.012, y, alt], [0.12, 0.054, 0.05, -0.008, y, alt], [0.3, 0.062, 0.057, -0.006, y, alt], [0.42, 0.06, 0.056, 0.004, y, alt], [0.48, 0.063, 0.058, 0.008, y, alt], [0.55, 0.068, 0.064, 0.006, y, alt], [0.72, 0.084, 0.08, 0, y, alt], [0.84, 0.098, 0.086, 0, y, alt], [0.93, 0.106, 0.083, 0, y, alt]], bacak, 0, 9);
    tup([[0, 0.12, 0.04, 0.045, y, ayakkabi], [0.03, 0.126, 0.045, 0.045, y, ayakkabi], [0.055, 0.105, 0.043, 0.03, y, ayakkabi], [0.085, 0.058, 0.042, -0.01, y, ayakkabi], [0.1, 0.045, 0.038, -0.012, y, ayakkabi]], bacak, 0, 10);
    const s = Math.sign(y);
    tup([[0.85, 0.034, 0.032, 0.012, s * 0.25, ust], [0.98, 0.04, 0.038, 0.006, s * 0.242, ust], [1.09, 0.043, 0.042, 0, s * 0.232, ust], [1.15, 0.046, 0.044, -0.002, s * 0.225, ust], [1.27, 0.053, 0.05, -0.002, s * 0.207, ust], [1.35, 0.059, 0.054, -0.002, s * 0.188, ust], [1.395, 0.057, 0.052, -0.002, s * 0.174, ust], [1.43, 0.042, 0.042, -0.002, s * 0.152, ust], [1.45, 0.012, 0.014, -0.002, s * 0.135, ust]], kol, 0, 8);
    tup([[0.735, 0.016, 0.012, 0.024, s * 0.248, ten], [0.77, 0.036, 0.018, 0.02, s * 0.25, ten], [0.82, 0.036, 0.022, 0.014, s * 0.251, ten], [0.87, 0.026, 0.024, 0.012, s * 0.25, ten]], kol, 0, 7);
  }
  tup([[0.24, 0.19, 0.215, 0, 0, alt], [0.5, 0.165, 0.2, 0, 0, alt], [0.8, 0.14, 0.188, 0, 0, alt], [0.96, 0.127, 0.176, 0, 0, alt], [1.02, 0.12, 0.17, 0, 0, alt]], PARCA.etek, AKS.etek, 16, false);
  // El çantası ve sırt çantası
  tup([[0.86, 0.11, 0.045, 0, -0.3, canta], [0.88, 0.12, 0.05, 0, -0.3, canta], [1.02, 0.11, 0.045, 0, -0.28, canta], [1.04, 0.09, 0.03, 0, -0.275, canta]], 0, AKS.canta, 8);
  tup([[1.0, 0.06, 0.12, -0.155, 0, canta], [1.05, 0.075, 0.14, -0.17, 0, canta], [1.28, 0.07, 0.135, -0.17, 0, canta], [1.38, 0.045, 0.1, -0.15, 0, canta]], 0, AKS.sirt, 10);
  return { kose: new Float32Array(k), dizin: new Uint16Array(d) };
}

const ayar = (r, d) => d[Math.floor(r() * d.length)];
const TEN = [[0.87, 0.69, 0.56], [0.82, 0.63, 0.49], [0.76, 0.57, 0.43], [0.9, 0.73, 0.61]];
const SAC = [[0.09, 0.07, 0.06], [0.14, 0.09, 0.06], [0.24, 0.15, 0.09], [0.55, 0.53, 0.5]];
const ORTU = [[0.62, 0.52, 0.42], [0.24, 0.27, 0.4], [0.58, 0.3, 0.34], [0.74, 0.7, 0.62], [0.2, 0.36, 0.33], [0.13, 0.13, 0.15], [0.5, 0.42, 0.55]];
const UST = [[0.12, 0.13, 0.16], [0.17, 0.21, 0.31], [0.33, 0.34, 0.35], [0.4, 0.31, 0.22], [0.28, 0.33, 0.24], [0.5, 0.12, 0.13], [0.72, 0.7, 0.66], [0.26, 0.4, 0.55], [0.56, 0.45, 0.3], [0.86, 0.85, 0.82]];
const ALT = [[0.13, 0.16, 0.24], [0.2, 0.27, 0.4], [0.1, 0.1, 0.12], [0.3, 0.29, 0.28], [0.44, 0.38, 0.29]];
/** Rastgele bir kişinin görünüşü. r: 0-1 rastgele üreten işlev */
export function gorunus(r = Math.random) {
  const kadin = r() < 0.48;
  const yasli = r() < 0.2;
  let aks;
  let bas = ayar(r, SAC.slice(0, 3));
  if (yasli) [, , , bas] = SAC;
  if (kadin) {
    const ortulu = r() < (yasli ? 0.8 : 0.38);
    aks = ortulu ? AKS.ortu : AKS.uzunSac;
    if (ortulu) bas = ayar(r, ORTU);
    if (r() < (ortulu ? 0.65 : 0.18)) aks |= AKS.etek;
    if (r() < 0.55) aks |= AKS.canta;
  } else {
    aks = AKS.kisaSac;
    if (r() < (yasli ? 0.6 : 0.06)) { aks = AKS.kasket | AKS.kisaSac; if (r() < 0.7) bas = [0.24, 0.22, 0.2]; }
    if (r() < (yasli ? 0.6 : 0.22)) aks |= AKS.biyik;
  }
  if (!yasli && !(aks & AKS.canta) && r() < 0.25) aks |= AKS.sirt;
  return { aks, sac: bas, ten: ayar(r, TEN), ust: ayar(r, UST), alt: aks & AKS.etek && r() < 0.6 ? ayar(r, UST.slice(0, 5)) : ayar(r, ALT), boy: (kadin ? 0.93 : 1) * (0.96 + r() * 0.08) * (yasli ? 0.97 : 1), yasli };
}
export const OYUNCU = { aks: AKS.kisaSac | AKS.sirt, sac: [0.1, 0.075, 0.06], ten: [0.82, 0.63, 0.49], ust: [0.62, 0.13, 0.11], alt: [0.16, 0.2, 0.3], boy: 1.02 };

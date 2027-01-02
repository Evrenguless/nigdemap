// Sokak kedileri ve köpekleri: yumuşak yüzeyli küçük modeller. Yürüyüş sekiz karede, oturma ayrı bir modelde. +x önü, metre.
const karis = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Kürecik ve tüpler: her köşenin kendi yönü vardır. renk: [r, g, b] ya da (x, y, z) => [r, g, b]
function yuzey(v, fn, n, m, renk) {
  const p = [];
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) p.push(fn(j / n, i / m));
  const at = (i, j) => p[i * (n + 1) + j];
  const yon = (i, j) => {
    const [a, b] = [at(i, (j + 1) % n), at(i, (j + n - 1) % n)];
    const [c, d] = [at(Math.min(m, i + 1), j), at(Math.max(0, i - 1), j)];
    const [u, w] = [a.map((q, e) => q - b[e]), c.map((q, e) => q - d[e])];
    const s = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...s);
    return l > 1e-9 ? s.map((q) => q / l) : [0, 0, i ? 1 : -1];
  };
  const kose = (i, j) => { const q = at(i, j); v.push(...q, ...yon(i, j % n), ...(typeof renk === 'function' ? renk(...q) : renk)); };
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) kose(a, b);
}
const kure = (v, [x, y, z], [rx, ry, rz], renk, n = 10, m = 7) => yuzey(v, (a, b) => { const [p, q] = [a * 2 * Math.PI, (b - 0.5) * Math.PI]; return [x + rx * Math.cos(q) * Math.cos(p), y + ry * Math.cos(q) * Math.sin(p), z + rz * Math.sin(q)]; }, n, m, renk);
// Noktalar boyunca boru: [[x, y, z, yarıçap]]
function boru(v, nokta, renk, n = 7) {
  const uc = nokta.length - 1;
  yuzey(v, (a, b) => {
    const i = Math.round(b * uc);
    const [p, o, s] = [nokta[i], nokta[Math.max(0, i - 1)], nokta[Math.min(uc, i + 1)]];
    const e = [0, 1, 2].map((q) => s[q] - o[q]);
    const l = Math.hypot(...e) || 1;
    const [ex, ey, ez] = e.map((q) => q / l);
    const yan = Math.abs(ey) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [yan[1] * ez - yan[2] * ey, yan[2] * ex - yan[0] * ez, yan[0] * ey - yan[1] * ex];
    const ul = Math.hypot(...u) || 1;
    u = u.map((q) => q / ul);
    const w = [ey * u[2] - ez * u[1], ez * u[0] - ex * u[2], ex * u[1] - ey * u[0]];
    const [c, sn] = [Math.cos(a * 2 * Math.PI), Math.sin(a * 2 * Math.PI)];
    return [0, 1, 2].map((q) => p[q] + p[3] * (u[q] * c + w[q] * sn));
  }, n, uc, renk);
}

const TUR = {
  // boy: omuz yüksekliği; uzun: gövde; renk: [sırt, çizgi, karın]
  kedi: { h: 0.235, uzun: 0.3, r: 0.066, bacak: 0.019, bas: [0.052, 0.047, 0.044], burun: 0.018, kulak: 0.038, kuyruk: 0.26, kr: 0.013 },
  kopek: { h: 0.5, uzun: 0.58, r: 0.125, bacak: 0.034, bas: [0.1, 0.08, 0.08], burun: 0.075, kulak: 0.06, kuyruk: 0.34, kr: 0.026 },
};
const TUY = {
  tekir: [[0.36, 0.29, 0.21], [0.14, 0.11, 0.08], [0.72, 0.66, 0.56]], sari: [[0.68, 0.4, 0.15], [0.5, 0.26, 0.08], [0.87, 0.78, 0.64]], duman: [[0.34, 0.37, 0.42], [0.28, 0.3, 0.35], [0.5, 0.53, 0.57]], kara: [[0.04, 0.04, 0.045], [0.03, 0.03, 0.035], [0.75, 0.74, 0.72]],
  kangal: [[0.66, 0.53, 0.36], [0.6, 0.47, 0.31], [0.8, 0.72, 0.58]], alaca: [[0.3, 0.19, 0.11], [0.22, 0.14, 0.08], [0.82, 0.79, 0.73]],
};
export const KEDILER = ['tekir', 'sari', 'kara'];
export const KOPEKLER = ['kangal', 'alaca'];
export const KARE = 8;

/** tur: kedi, kopek; tuy: TUY; kare: 0-7 yürüyüş, 'otur', 'yat' */
function hayvan(tur, tuy, kare) {
  const v = [];
  const t = TUR[tur];
  const [sirt, cizgi, karin] = TUY[tuy];
  const kedi = tur === 'kedi';
  const otur = kare === 'otur' ? 1 : 0;
  const f = typeof kare === 'number' ? kare / KARE : 0;
  const yuruyor = typeof kare === 'number' ? 1 : 0;
  const zK = t.h - t.r * 0.2; // gövde ekseni
  const sal = yuruyor * Math.sin(f * 4 * Math.PI) * t.h * 0.018;
  const arkaZ = otur ? t.r * 1.15 : zK + sal;
  const onZ = (otur ? zK * 1.22 : zK) - sal;
  const [xa, xo] = [otur ? -t.uzun * 0.28 : -t.uzun / 2, otur ? t.uzun * 0.2 : t.uzun / 2];
  const boya = (x, y, z) => {
    const g = (z - arkaZ) * 0.5 + (x - xa) * 0; // alt taraf açık renk
    const alt = Math.min(1, Math.max(0, (zK - t.r * 0.55 - z + g * 0) / (t.r * 0.4)));
    const taban = kedi && tuy !== 'kara' && tuy !== 'duman' ? karis(sirt, cizgi, Math.sin(x * 95 + Math.abs(y) * 30) > 0.25 ? 0.75 : 0) : tuy === 'alaca' ? (Math.sin(x * 11 + 1) + Math.sin(y * 19 + x * 7) > 0.35 ? karin : sirt) : sirt;
    return karis(taban, karin, otur ? 0 : alt * 0.85);
  };
  // Gövde
  const ara = (a, b, q) => a + (b - a) * q;
  boru(v, [[xa - t.r * 0.75, 0, arkaZ, t.r * 0.25], [xa - t.r * 0.4, 0, arkaZ, t.r * 0.8], [xa + t.r * 0.2, 0, arkaZ, t.r * (otur ? 1.3 : 1.02)], [ara(xa, xo, 0.35), 0, ara(arkaZ, onZ, 0.35) - t.r * 0.04, t.r * (otur ? 1.18 : 0.95)], [ara(xa, xo, 0.65), 0, ara(arkaZ, onZ, 0.65) - t.r * 0.06, t.r * 1.02], [xo, 0, onZ, t.r * 0.98], [xo + t.r * 0.6, 0, onZ + t.r * 0.35, t.r * 0.66]], boya, 12);
  // Boyun ve baş
  const bx = xo + t.r * (kedi ? 1.25 : 1.5);
  const bz = onZ + t.r * (kedi ? 1.05 : 1.45);
  boru(v, [[xo, 0, onZ + t.r * 0.1, t.r * 0.8], [xo + t.r * 0.6, 0, onZ + t.r * 0.6, t.r * 0.62], [bx, 0, bz, t.r * 0.5]], sirt, 10);
  const [rx, ry, rz] = t.bas;
  kure(v, [bx, 0, bz], t.bas, (x, y, z) => (kedi && tuy !== 'kara' && tuy !== 'duman' && z > bz + rz * 0.35 && Math.sin(y * 260) > 0.3 ? cizgi : z < bz - rz * 0.35 ? karis(sirt, karin, 0.7) : sirt), 14, 10);
  const acik = kedi ? karin : karis(sirt, [0.08, 0.06, 0.05], tuy === 'kangal' ? 0.85 : 0.2);
  if (kedi) { for (const s of [-1, 1]) kure(v, [bx + rx * 0.8, s * ry * 0.26, bz - rz * 0.32], [t.burun, t.burun * 0.95, t.burun * 0.8], acik, 8, 6); kure(v, [bx + rx * 0.98, 0, bz - rz * 0.14], [0.007, 0.008, 0.006], [0.55, 0.28, 0.27], 6, 5); } else {
    boru(v, [[bx + rx * 0.4, 0, bz - rz * 0.25, ry * 0.68], [bx + rx * 0.95, 0, bz - rz * 0.35, ry * 0.52], [bx + rx + t.burun * 0.75, 0, bz - rz * 0.42, ry * 0.42], [bx + rx + t.burun, 0, bz - rz * 0.42, ry * 0.18]], acik, 9);
    kure(v, [bx + rx + t.burun * 0.95, 0, bz - rz * 0.18], [0.017, 0.021, 0.015], [0.03, 0.03, 0.03], 7, 5);
  }
  for (const s of [-1, 1]) {
    const g = [bx + rx * 0.8, s * ry * 0.47, bz + rz * 0.16];
    kure(v, g, [rx * 0.16, ry * 0.2, rz * 0.2], kedi ? [0.55, 0.6, 0.16] : [0.12, 0.07, 0.03], 8, 6);
    kure(v, [g[0] + rx * 0.1, g[1] + s * ry * 0.05, g[2]], [rx * 0.1, ry * (kedi ? 0.06 : 0.13), rz * 0.16], [0.01, 0.01, 0.01], 6, 5);
    // Kulak: kedide dik üçgen, köpekte düşük; köpeğin kulağında belediyenin aşı küpesi
    if (kedi) boru(v, [[bx - rx * 0.05, s * ry * 0.55, bz + rz * 0.55, t.kulak * 0.5], [bx - rx * 0.05, s * ry * 0.72, bz + rz * 0.55 + t.kulak * 0.55, t.kulak * 0.3], [bx - rx * 0.03, s * ry * 0.82, bz + rz * 0.55 + t.kulak, 0.001]], sirt, 7);
    else { boru(v, [[bx - rx * 0.1, s * ry * 0.7, bz + rz * 0.7, 0.02], [bx, s * ry * 1.1, bz + rz * 0.6, 0.032], [bx + rx * 0.1, s * ry * 1.25, bz + rz * 0.02, 0.028], [bx + rx * 0.12, s * ry * 1.2, bz - rz * 0.25, 0.006]], acik, 7); if (s > 0) kure(v, [bx + rx * 0.08, s * ry * 1.55, bz + rz * 0.25], [0.014, 0.005, 0.014], [0.9, 0.7, 0.05], 6, 5); }
  }
  // Bacaklar: [ön mü, yan, evre]. Çapraz yürüyüş
  for (const [on, s, ev] of [[1, 1, 0], [1, -1, 0.5], [0, 1, 0.55], [0, -1, 0.05]]) {
    const q = (f + ev) % 1;
    const adim = yuruyor * t.h * 0.34;
    const x0 = on ? xo + t.r * 0.1 : xa + t.r * 0.25;
    const y0 = s * t.r * 0.62;
    const ust = on ? onZ - t.r * 0.2 : arkaZ - t.r * 0.1;
    const ileri = q < 0.6 ? adim * (1 - (q / 0.6) * 2) : adim * (((q - 0.6) / 0.4) * 2 - 1);
    const kalk = q < 0.6 ? 0 : Math.sin(((q - 0.6) / 0.4) * Math.PI) * t.h * 0.16 * yuruyor;
    const ayak = [x0 + (otur && !on ? t.r * 1.5 : ileri), y0 * (otur && !on ? 1.5 : 0.92), t.bacak * 0.8 + kalk];
    const diz = on ? [x0 + ileri * 0.35 - t.h * 0.03, y0, ust * 0.52 + kalk * 0.5] : [x0 + ileri * 0.45 - t.h * 0.15, y0 * 1.02, ust * 0.5 + kalk * 0.6];
    const r = t.bacak;
    if (otur && !on) { kure(v, [x0 + t.r * 0.35, y0 * 1.35, t.r * 0.95], [t.r * 1.05, t.r * 0.5, t.r * 0.85], sirt, 10, 7); boru(v, [[x0 - t.r * 0.3, ayak[1], r, r], [ayak[0], ayak[1], r, r * 1.1], [ayak[0] + r, ayak[1], r, r * 0.5]], karin, 7); continue; }
    boru(v, [[x0, y0 * 0.85, ust, r * (on ? 2 : 2.7)], [(x0 + diz[0]) / 2 + (on ? 0 : t.h * 0.03), y0, (ust + diz[2]) / 2, r * (on ? 1.5 : 1.9)], [...diz, r * 1.1], [(diz[0] + ayak[0]) / 2, ayak[1], (diz[2] + ayak[2]) / 2, r * 0.88], [ayak[0], ayak[1], ayak[2] + r * 0.3, r * 0.95], [ayak[0], ayak[1], ayak[2] - r * 0.6, r * 0.7]], (x, y, z) => (z < t.h * 0.2 && tuy !== 'duman' ? karin : sirt), 7);
    kure(v, [ayak[0] + r * 0.6, ayak[1], ayak[2]], [r * 1.45, r * 1.1, r * 0.8], tuy === 'duman' ? sirt : karin, 7, 5);
  }
  // Kuyruk
  const k = t.kuyruk;
  const sl = Math.sin(f * 2 * Math.PI) * 0.06 * yuruyor;
  const kx = xa - t.r * 0.7;
  boru(v, otur ? [[kx, 0, t.kr * 1.5, t.kr], [kx - k * 0.1, k * 0.3, t.kr * 1.2, t.kr], [kx + k * 0.25, k * 0.55, t.kr, t.kr], [kx + k * 0.65, k * 0.5, t.kr, t.kr * 0.7]]
    : kedi ? [[kx, 0, arkaZ + t.r * 0.3, t.kr * 1.1], [kx - k * 0.22, sl * 0.2, arkaZ + k * 0.18, t.kr], [kx - k * 0.3, sl * 0.6, arkaZ + k * 0.5, t.kr], [kx - k * 0.22, sl, arkaZ + k * 0.8, t.kr * 0.95], [kx - k * 0.06, sl * 1.3, arkaZ + k * 0.95, t.kr * 0.4]]
      : [[kx, 0, arkaZ + t.r * 0.35, t.kr], [kx - k * 0.35, sl, arkaZ + k * 0.25, t.kr * 1.1], [kx - k * 0.4, sl * 2.4, arkaZ + k * 0.65, t.kr], [kx - k * 0.1, sl * 3, arkaZ + k * 0.85, t.kr * 0.4]], tuy === 'tekir' ? (x, y, z) => (Math.sin(z * 190) > 0.2 ? cizgi : sirt) : sirt, 7);
  return v;
}

/** Modeller: ad -> köşeler (yer, yön, renk) */
export const HAYVAN_MODEL = {};
// Mavisine 3 eklenen renk, gölgelendiricide tüy sayılır; göz ve burun (koyu) parlak kalır
const tuylu = (v) => { for (let i = 8; i < v.length; i += 9) if (v[i - 2] + v[i - 1] + v[i] > 0.06 && !(v[i] > 0.155 && v[i] < 0.165)) v[i] += 3; return v; };
for (const [tur, tuyler] of [['kedi', [...KEDILER, 'duman']], ['kopek', KOPEKLER]]) for (const tuy of tuyler) for (const kare of [0, 1, 2, 3, 4, 5, 6, 7, 'otur']) HAYVAN_MODEL[`${tur}-${tuy}-${kare}`] = () => tuylu(hayvan(tur, tuy, kare));

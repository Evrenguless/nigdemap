// Sokak ayrıntıları (araclar/sokak.py): lamba, bank, çöp kutusu, trafik ışığı, park etmiş arabalar ve dükkân tabelaları.
import { TUR } from './golgelendirici.js';

// Tabela zemini ve yazısı; sıra araclar/sokak.py ile aynı
const RENK = [[[28, 78, 156], [255, 255, 255]], [[186, 28, 30], [255, 255, 255]], [[24, 112, 62], [255, 255, 255]], [[30, 30, 34], [244, 214, 130]],
  [[226, 116, 24], [255, 255, 255]], [[238, 236, 230], [150, 26, 28]], [[104, 22, 40], [246, 226, 190]], [[22, 36, 82], [255, 255, 255]], [[244, 244, 242], [206, 20, 28]]];
const BOYA = [[236, 236, 234], [236, 236, 234], [226, 227, 228], [168, 172, 176], [150, 154, 158], [92, 96, 102], [40, 42, 46], [34, 36, 40], [142, 28, 30], [34, 62, 116], [120, 104, 84]];
export const ESYA_ALAN = 8; // yer (3), açı, eğim, boya (3)

/** Eşya modelleri: [{kose, dizin}]; köşe başına yer (3), yön (3), renk (3), tür. Türü 100'den büyük olan yüz arabanın boyasını alır. +x ileri. */
export function esyaOrguleri() {
  const [DUZ, CAM, ISIK, METAL] = [TUR.duz, TUR.panel, TUR.isik, TUR.duz];
  const kur = (f) => {
    const k = [];
    const d = [];
    const yuz = (p, renk, tur) => {
      const a = [0, 1, 2].map((i) => p[1][i] - p[0][i]);
      const b = [0, 1, 2].map((i) => p[p.length - 1][i] - p[0][i]);
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const u = Math.hypot(...n) || 1;
      const i = k.length / 10;
      for (const q of p) k.push(...q, ...n.map((v) => v / u), ...renk.map((v) => v / 255), tur);
      for (let j = 1; j < p.length - 1; j++) d.push(i, i + j, i + j + 1);
    };
    // Altı [x0, x1, yarı en, z], üstü [x0, x1, yarı en, z] olan kesik kutu
    const kutu = ([a, b, w, z], [A, B, W, Z], renk, tur = DUZ, ust = renk, ustTur = tur) => {
      const p = [[a, -w, z], [b, -w, z], [b, w, z], [a, w, z]];
      const q = [[A, -W, Z], [B, -W, Z], [B, W, Z], [A, W, Z]];
      for (let i = 0; i < 4; i++) yuz([p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]], renk, tur);
      yuz(q, ust, ustTur);
    };
    const direk = (r0, r1, z0, z1, renk, x = 0) => {
      const h = (r, z) => Array.from({ length: 6 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 3), r * Math.sin((i * Math.PI) / 3), z]);
      const [p, q] = [h(r0, z0), h(r1, z1)];
      for (let i = 0; i < 6; i++) yuz([p[i], p[(i + 1) % 6], q[(i + 1) % 6], q[i]], renk, METAL);
    };
    const teker = (x, y) => {
      const n = 8;
      const h = (z) => Array.from({ length: n }, (_, i) => [x + 0.32 * Math.cos((i * 2 * Math.PI) / n), z, 0.32 + 0.32 * Math.sin((i * 2 * Math.PI) / n)]);
      const jant = Array.from({ length: n }, (_, i) => [x + 0.19 * Math.cos((i * 2 * Math.PI) / n), y * 1.012, 0.32 + 0.19 * Math.sin((i * 2 * Math.PI) / n)]);
      yuz(y > 0 ? h(y).reverse() : h(y), [28, 28, 30], DUZ);
      yuz(y > 0 ? jant.reverse() : jant, [150, 152, 156], DUZ);
    };
    f({ yuz, kutu, direk, teker });
    return { kose: new Float32Array(k), dizin: new Uint16Array(d) };
  };
  const GRI = [122, 126, 130];
  const KOYU = [52, 54, 58];
  const lamba = (boy, kol) => kur(({ kutu, direk }) => {
    direk(0.16, 0.13, -0.6, 0.9, GRI);
    direk(0.085, 0.05, 0.9, boy, GRI);
    kutu([0, kol, 0.035, boy - 0.12], [0, kol, 0.035, boy - 0.03], GRI);
    kutu([kol - 0.12, kol + 0.55, 0.09, boy - 0.17], [kol - 0.12, kol + 0.5, 0.12, boy - 0.02], [96, 100, 104]);
    kutu([kol - 0.05, kol + 0.5, 0.075, boy - 0.21], [kol - 0.05, kol + 0.5, 0.075, boy - 0.17], [250, 238, 206], ISIK);
  });
  const araba = ({ boy, en, bel, tavan, on, arka, cam, ust }) => kur(({ yuz, kutu, teker }) => {
    const L = boy / 2;
    const W = en / 2;
    const B = 100 + DUZ;
    kutu([-L + 0.05, L - 0.05, W - 0.05, 0.2], [-L, L, W, 0.55], [70, 70, 72], B);
    kutu([-L, L, W, 0.55], [-L + 0.08, L - 0.12, W - 0.06, bel], [0, 0, 0], B);
    kutu([arka, on, W - 0.09, bel], [arka + cam, on - ust, W - 0.26, tavan], [34, 42, 50], CAM, [0, 0, 0], B); // camlar ve tavan
    for (const s of [-1, 1]) {
      const x = arka + (on - arka) * 0.52; // kapı direği
      const p = (dx, w, z) => [x + dx, s * w, z];
      const q = [p(-0.05, W - 0.08, bel), p(0.05, W - 0.08, bel), p(0.05, W - 0.245, tavan), p(-0.05, W - 0.245, tavan)];
      yuz(s > 0 ? q.reverse() : q, [0, 0, 0], B);
      for (const x1 of [-L + 0.78, L - 0.82]) teker(x1, s * (W + 0.005));
      const far = (x1, d, renk) => { const r = [[x1, s * (W - 0.12), 0.58], [x1, s * (W - 0.5), 0.58], [x1, s * (W - 0.5), 0.74], [x1, s * (W - 0.12), 0.74]]; yuz((s > 0) === (d > 0) ? r.reverse() : r, renk, DUZ); };
      far(L + 0.012, 1, [232, 236, 238]);
      far(-L - 0.012, -1, [150, 22, 24]);
    }
    yuz([[L + 0.012, -0.26, 0.36], [L + 0.012, 0.26, 0.36], [L + 0.012, 0.26, 0.47], [L + 0.012, -0.26, 0.47]], [240, 240, 238], DUZ);
    yuz([[-L - 0.012, 0.26, 0.4], [-L - 0.012, -0.26, 0.4], [-L - 0.012, -0.26, 0.51], [-L - 0.012, 0.26, 0.51]], [240, 240, 238], DUZ);
  });
  return [
    lamba(8.6, 1.7),
    lamba(5.6, 0.8),
    kur(({ kutu }) => { // bank
      const AHSAP = [146, 98, 58];
      kutu([-0.2, 0.24, 0.85, 0.42], [-0.2, 0.24, 0.85, 0.47], AHSAP);
      kutu([-0.27, -0.21, 0.85, 0.56], [-0.33, -0.28, 0.85, 0.88], AHSAP);
      kutu([-0.18, 0.2, 0.62, -0.2], [-0.18, 0.2, 0.62, 0.42], KOYU);
    }),
    kur(({ kutu, direk }) => { // çöp kutusu
      direk(0.24, 0.27, -0.1, 0.82, [58, 88, 70]);
      kutu([-0.2, 0.2, 0.2, 0.82], [-0.12, 0.12, 0.12, 0.92], KOYU);
    }),
    kur(({ yuz, direk, kutu }) => { // trafik ışığı: +x yönünden gelene bakar
      direk(0.075, 0.06, -0.4, 3.5, GRI);
      kutu([0.05, 0.27, 0.17, 2.5], [0.05, 0.27, 0.17, 3.45], [30, 32, 34]);
      [[2.68, [40, 190, 90]], [2.97, [120, 92, 20]], [3.26, [96, 24, 22]]].forEach(([z, renk], i) => yuz(
        Array.from({ length: 8 }, (_, j) => [0.275, 0.1 * Math.cos((j * Math.PI) / 4), z + 0.1 * Math.sin((j * Math.PI) / 4)]), renk, i ? DUZ : ISIK));
    }),
    araba({ boy: 4.45, en: 1.78, bel: 0.9, tavan: 1.44, on: 1.0, arka: -1.72, cam: 0.62, ust: 0.72 }),
    araba({ boy: 4.02, en: 1.75, bel: 0.92, tavan: 1.48, on: 1.0, arka: -1.9, cam: 0.28, ust: 0.7 }),
    araba({ boy: 4.4, en: 1.83, bel: 1.02, tavan: 1.84, on: 1.25, arka: -2.12, cam: 0.12, ust: 0.62 }),
  ];
}

const rast = (x, y, k = 0) => { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 43758.5453; return s - Math.floor(s); };

/** Karenin eşyaları türe göre sıralı: { yer: Float32Array, adet: [tür başına] } */
export function esyaKur(e, zemin) {
  const tur = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < e.length; i += 4) {
    const [x, y, a, t] = [e[i] / 10, e[i + 1] / 10, (e[i + 2] * Math.PI) / 1800, e[i + 3]];
    let z = zemin.yukseklik(x, y);
    let egim = 0;
    if (t > 4) { // araba yolun eğimine yatar
      const [c, s] = [Math.cos(a) * 1.4, Math.sin(a) * 1.4];
      const [on, arka] = [zemin.yukseklik(x + c, y + s), zemin.yukseklik(x - c, y - s)];
      egim = (on - arka) / 2.8;
      z = (on + arka) / 2 + 0.02;
    }
    tur[t].push(x, y, z, a, egim, ...BOYA[Math.floor(rast(x, y) * BOYA.length)].map((v) => (v * (0.92 + 0.1 * rast(x, y, 1))) / 255));
  }
  return { yer: new Float32Array(tur.flat()), adet: tur.map((k) => k.length / ESYA_ALAN) };
}

/** Tabelalar: ağ ve yazıların tek kanallı dokusu. en çok: dokunun izin verilen boyu (piksel) */
export function tabelaKur(t, enCok) {
  if (!t.length || typeof OffscreenCanvas === 'undefined') return null;
  const EN = 2048;
  const [g, b] = [[512, 64], [384, 48], [256, 32]].find(([q, r]) => Math.ceil(t.length / Math.floor(EN / q)) * r <= enCok) ?? [256, 32];
  const sira = Math.floor(EN / g);
  const boy = Math.min(Math.ceil(t.length / sira) * b, enCok);
  const c = new OffscreenCanvas(EN, boy).getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  c.fillStyle = '#000';
  c.fillRect(0, 0, EN, boy);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `bold ${Math.round(b * 0.66)}px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif`;
  const k = [];
  const d = [];
  t.slice(0, sira * Math.floor(boy / b)).forEach(([x, y, a, en, z, renk, ad], i) => {
    const [px, py] = [(i % sira) * g, Math.floor(i / sira) * b];
    const oran = (g / b) / (en / 6.6); // hücre tabeladan uzunsa yazı aynı oranda geniş çizilir
    const w = c.measureText(ad).width;
    c.save();
    c.translate(px + g / 2, py + b * 0.54);
    c.scale(Math.min(oran, (g - b * 0.5) / w), 1);
    c.fillText(ad, 0, 0);
    c.restore();
    const [zem, yaz] = RENK[renk].map((r) => r.map((v) => v / 255));
    const [ca, sa] = [Math.cos((a * Math.PI) / 1800), Math.sin((a * Math.PI) / 1800)];
    const [w2, z0, z1] = [en / 20, z / 10, z / 10 + 0.66];
    const p = (yan, dis, h) => [x / 10 + ca * dis - sa * yan, y / 10 + sa * dis + ca * yan, h];
    const yuz = (q, n, uv) => {
      const o = k.length / 14;
      q.forEach((v, j) => k.push(...v, ...(uv?.[j] ?? [-1, -1]), ...n, ...zem, ...yaz));
      d.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const [u0, u1, v0, v1] = [(px + 1) / EN, (px + g - 1) / EN, (py + b - 0.5) / boy, (py + 0.5) / boy];
    const D = 0.17;
    yuz([p(-w2, D, z0), p(w2, D, z0), p(w2, D, z1), p(-w2, D, z1)], [ca, sa, 0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    yuz([p(-w2, 0, z1), p(-w2, D, z1), p(w2, D, z1), p(w2, 0, z1)], [0, 0, 1]);
    yuz([p(-w2, 0, z0), p(w2, 0, z0), p(w2, D, z0), p(-w2, D, z0)], [0, 0, -1]);
    for (const s of [-1, 1]) yuz([p(s * w2, 0, z0), p(s * w2, D, z0), p(s * w2, D, z1), p(s * w2, 0, z1)], [-sa * s, ca * s, 0]);
  });
  const ham = c.getImageData(0, 0, EN, boy).data;
  const yazi = new Uint8Array(EN * boy);
  for (let i = 0; i < yazi.length; i++) yazi[i] = ham[i * 4];
  return { kose: new Float32Array(k), dizin: new Uint32Array(d), yazi, en: EN, boy };
}

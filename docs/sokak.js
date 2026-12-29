// Sokak ayrıntıları (araclar/sokak.py): lamba, bank, çöp kutusu, trafik ışığı, park etmiş arabalar, bahçe kapıları,
// kafe masaları, ağaç çukurları, meydan eşyaları, dükkân tabelaları ve tenteler.
import { TUR } from './golgelendirici.js';

// Tabela zemini ve yazısı; sıra araclar/sokak.py ile aynı
const RENK = [[[28, 78, 156], [255, 255, 255]], [[186, 28, 30], [255, 255, 255]], [[24, 112, 62], [255, 255, 255]], [[30, 30, 34], [244, 214, 130]],
  [[226, 116, 24], [255, 255, 255]], [[238, 236, 230], [150, 26, 28]], [[104, 22, 40], [246, 226, 190]], [[22, 36, 82], [255, 255, 255]], [[244, 244, 242], [206, 20, 28]]];
const BOYA = [[236, 236, 234], [236, 236, 234], [226, 227, 228], [168, 172, 176], [150, 154, 158], [92, 96, 102], [40, 42, 46], [34, 36, 40], [142, 28, 30], [34, 62, 116], [120, 104, 84]];
const DEMIR = [[38, 40, 44], [38, 40, 44], [70, 48, 36], [44, 62, 50], [150, 152, 154], [92, 34, 32]]; // bahçe kapıları
const KAYA = [[128, 84, 70], [146, 98, 82], [112, 92, 84], [176, 162, 146], [100, 72, 64]];
const CALI = [[96, 128, 52], [150, 168, 62], [74, 110, 50], [116, 46, 50], [150, 98, 56], [122, 146, 74]];
const SEMSIYE = [[168, 36, 34], [236, 226, 204], [34, 92, 62], [36, 58, 108], [206, 120, 40]];
const TENTE = [[168, 36, 34], [34, 92, 62], [36, 58, 108], [196, 104, 34], [112, 32, 44]];
export const ESYA_ALAN = 8; // yer (3), açı, eğim, boya (3)

/** Eşya modelleri: [{kose, dizin}]; köşe başına yer (3), yön (3), renk (3), tür. Türü 100'den büyük olan yüz eşyanın kendi boyasını alır. +x ileri. */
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
    const kutu = ([a, b, w, z], [A, B, W, Z], renk, tur = DUZ, ust = renk, ustTur = tur, y = 0) => {
      const p = [[a, y - w, z], [b, y - w, z], [b, y + w, z], [a, y + w, z]];
      const q = [[A, y - W, Z], [B, y - W, Z], [B, y + W, Z], [A, y + W, Z]];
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
  const araba = ({ boy, en, bel, tavan, on, arka, cam, ust, surulen }) => kur(({ yuz, kutu, teker }) => {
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
      if (!surulen) for (const x1 of [-L + 0.78, L - 0.82]) teker(x1, s * (W + 0.005));
      const far = (x1, d, renk) => { const r = [[x1, s * (W - 0.12), 0.58], [x1, s * (W - 0.5), 0.58], [x1, s * (W - 0.5), 0.74], [x1, s * (W - 0.12), 0.74]]; yuz((s > 0) === (d > 0) ? r.reverse() : r, renk, surulen ? ISIK : DUZ); };
      far(L + 0.012, 1, [232, 236, 238]);
      far(-L - 0.012, -1, [150, 22, 24]);
      if (surulen) kutu([on - 0.5, on - 0.3, 0.07, bel + 0.04], [on - 0.48, on - 0.32, 0.07, bel + 0.18], [0, 0, 0], B, undefined, B, s * (W + 0.02)); // ayna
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
    kur(({ kutu }) => { // iki kanatlı demir bahçe kapısı; x duvar boyunca
      const B = 100 + DUZ;
      for (const s of [-1, 1]) {
        const [a, b] = [Math.min(s * 1.2, s * 1.52), Math.max(s * 1.2, s * 1.52)];
        kutu([a, b, 0.16, -0.5], [a, b, 0.16, 1.78], [196, 186, 166]);
        kutu([a - 0.05, b + 0.05, 0.21, 1.78], [a - 0.05, b + 0.05, 0.21, 1.86], [214, 208, 196]);
        const [k0, k1] = [Math.min(s * 0.03, s * 1.18), Math.max(s * 0.03, s * 1.18)];
        kutu([k0, k1, 0.02, 0.1], [k0, k1, 0.02, 0.72], [0, 0, 0], B);
        kutu([k0, k1, 0.03, 1.48], [k0, k1, 0.03, 1.54], [0, 0, 0], B);
        for (let i = 0; i < 7; i++) { const x = k0 + 0.02 + (i * (k1 - k0 - 0.05)) / 6; kutu([x, x + 0.025, 0.012, 0.72], [x, x + 0.025, 0.012, 1.64], [0, 0, 0], B); }
      }
    }),
    kur(({ yuz, kutu, direk }) => { // şemsiyeli kafe masası
      const cember = (r, z, n = 8) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n), z]);
      direk(0.03, 0.03, 0, 2.5, [220, 218, 212]);
      yuz(cember(0.4, 0.74), [226, 220, 208], DUZ);
      const [alt, B] = [cember(1.15, 2.05), 100 + DUZ];
      alt.forEach((p, i) => yuz([p, alt[(i + 1) % 8], [0, 0, 2.55]], i % 2 ? [238, 232, 218] : [0, 0, 0], i % 2 ? DUZ : B));
      for (const x of [-0.72, 0.72]) {
        const k = Math.sign(x);
        kutu([x - 0.2, x + 0.2, 0.2, 0.42], [x - 0.2, x + 0.2, 0.2, 0.46], [96, 70, 50]);
        kutu([x + k * 0.18 - 0.02, x + k * 0.18 + 0.02, 0.2, 0.46], [x + k * 0.23 - 0.02, x + k * 0.23 + 0.02, 0.2, 0.86], [96, 70, 50]);
        for (const q of [-0.17, 0.17]) kutu([x + q - 0.02, x + q + 0.02, 0.18, 0], [x + q - 0.02, x + q + 0.02, 0.18, 0.42], [70, 52, 40]);
      }
    }),
    kur(({ yuz, kutu }) => { // kaldırımda ağacın çevresi: taş çerçeve, ortası toprak
      yuz([[-0.5, -0.5, 0.05], [0.5, -0.5, 0.05], [0.5, 0.5, 0.05], [-0.5, 0.5, 0.05]], [104, 84, 62], DUZ);
      for (const [a, b] of [[-0.58, -0.48], [0.48, 0.58]]) kutu([a, b, 0.58, -0.2], [a, b, 0.58, 0.1], [186, 182, 174]);
      for (const s of [-1, 1]) yuz([[-0.5, s * 0.53 - 0.05, 0.1], [0.5, s * 0.53 - 0.05, 0.1], [0.5, s * 0.53 + 0.05, 0.1], [-0.5, s * 0.53 + 0.05, 0.1]], [186, 182, 174], DUZ);
    }),
    kur(({ kutu, direk }) => { // refüjde iki kollu lamba
      direk(0.17, 0.14, -0.6, 0.9, GRI);
      direk(0.09, 0.055, 0.9, 9, GRI);
      kutu([-1.8, 1.8, 0.035, 8.88], [-1.8, 1.8, 0.035, 8.97], GRI);
      for (const s of [-1, 1]) {
        const [a, b] = s > 0 ? [1.65, 2.3] : [-2.3, -1.65];
        kutu([a, b, 0.09, 8.83], [a, b, 0.12, 8.98], [96, 100, 104]);
        kutu([a + 0.05, b - 0.05, 0.075, 8.79], [a + 0.05, b - 0.05, 0.075, 8.83], [250, 238, 206], ISIK);
      }
    }),
    kur(({ yuz, direk }) => { // saksıda çalı
      direk(0.5, 0.62, -0.15, 0.62, [198, 192, 180]);
      const h = (r, z, k) => Array.from({ length: 8 }, (_, i) => [r * Math.cos((i * Math.PI) / 4 + k), r * Math.sin((i * Math.PI) / 4 + k), z]);
      yuz(h(0.6, 0.56, 0), [84, 66, 48], DUZ);
      const kat = [h(0.42, 0.56, 0), h(0.78, 1.05, 0.2), h(0.62, 1.55, 0.4), h(0.2, 1.85, 0.6)];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) yuz([kat[j][i], kat[j][(i + 1) % 8], kat[j + 1][(i + 1) % 8], kat[j + 1][i]], (i + j) % 2 ? [66, 98, 44] : [78, 112, 50], TUR.cali);
      yuz(kat[3], [84, 118, 54], TUR.cali);
    }),
    kur(({ yuz, kutu }) => { // koyu çatılı gölgelik, altında masa ve oturaklar
      const [W, AHSAP] = [2.6, [120, 84, 56]];
      for (const x of [-2.1, 2.1]) for (const y of [-1, 1]) {
        const k = [[x - 0.07, y * 2.25 - 0.07], [x + 0.07, y * 2.25 - 0.07], [x + 0.07, y * 2.25 + 0.07], [x - 0.07, y * 2.25 + 0.07]];
        k.forEach((p, i) => { const q = k[(i + 1) % 4]; yuz([[...p, -0.3], [...q, -0.3], [...q, 2.75], [...p, 2.75]], AHSAP, DUZ); });
      }
      kutu([-2.5, 2.5, W, 2.75], [-2.5, 2.5, W, 2.9], AHSAP);
      kutu([-2.6, 2.6, W + 0.1, 2.9], [-0.3, 0.3, 0.4, 3.55], [52, 66, 70]);
      kutu([-1, 1, 0.4, 0.7], [-1, 1, 0.4, 0.76], [168, 126, 84]);
      kutu([-0.1, 0.1, 0.25, -0.1], [-0.1, 0.1, 0.25, 0.7], KOYU);
      for (const s of [-1, 1]) {
        const y = (u) => s * u;
        const kose = [[-1, y(0.75)], [1, y(0.75)], [1, y(1.1)], [-1, y(1.1)]];
        yuz((s > 0 ? kose : kose.reverse()).map((p) => [...p, 0.45]), [168, 126, 84], DUZ);
        yuz([[-1, y(0.75), 0.35], [1, y(0.75), 0.35], [1, y(0.75), 0.45], [-1, y(0.75), 0.45]], AHSAP, DUZ);
        for (const x of [-0.8, 0.8]) kutu([x - 0.04, x + 0.04, 1.05, 0], [x - 0.04, x + 0.04, 1.05, 0.05], KOYU);
      }
    }),
    kur(({ yuz }) => { // oval çimlerin üstündeki beyaz yapı: gergi örtü olarak yorumlandı
      const kose = [[-2.3, -2.3], [2.3, -2.3], [2.3, 2.3], [-2.3, 2.3]];
      for (const [x, y] of kose) {
        const k = [[x - 0.06, y - 0.06], [x + 0.06, y - 0.06], [x + 0.06, y + 0.06], [x - 0.06, y + 0.06]];
        k.forEach((p, i) => { const q = k[(i + 1) % 4]; yuz([[...p, -0.3], [...q, -0.3], [...q, 2.4], [...p, 2.4]], [214, 216, 216], DUZ); });
      }
      const ara = kose.map(([x, y]) => [x * 0.42, y * 0.42, 3.05]);
      kose.forEach((p, i) => {
        const j = (i + 1) % 4;
        yuz([[...p, 2.4], [...kose[j], 2.4], ara[j], ara[i]], [240, 240, 236], DUZ);
        yuz([ara[i], ara[j], [0, 0, 4.1]], [246, 246, 242], DUZ);
      });
    }),
    kur((A) => { // Atatürk Anıtı: koyu taş kaide üstünde şahlanan at ve binicisi (+x öne bakar)
      const { kutu } = A;
      const [TAS, DERZ, TUNC] = [[66, 68, 74], [150, 134, 112], [54, 56, 54]];
      kutu([-2.9, 2.9, 2.9, -0.8], [-2.9, 2.9, 2.9, 0.18], [150, 152, 156]);
      kutu([-2.25, 2.25, 2.25, 0.18], [-2.15, 2.15, 2.15, 4.9], TAS);
      for (const z of [1.55, 3.15]) kutu([-2.26, 2.26, 2.26, z], [-2.25, 2.25, 2.25, z + 0.1], DERZ);
      kutu([-1.5, 1.5, 0.8, 4.9], [-1.5, 1.5, 0.8, 5.02], TUNC);
      const c = (p, q, r0, r1) => cubuk(A, p, q, r0, r1, TUNC);
      for (const y of [-0.3, 0.3]) {
        c([-0.55, y, 5], [-0.95, y, 5.75], 0.11, 0.13); // arka bacak
        c([-0.95, y, 5.7], [-0.6, y, 6.5], 0.14, 0.3);
        c([0.75, y, 7.35], [1.45, y, 7.25], 0.2, 0.11); // ön bacak
        c([1.42, y, 7.3], [1.35, y, 6.6], 0.11, 0.08);
        c([0, y * 1.6, 7.75], [0.5, y * 1.95, 7.35], 0.17, 0.13); // binicinin bacağı
        c([0.48, y * 1.95, 7.4], [0.3, y * 1.95, 6.7], 0.12, 0.1);
        c([-0.1, y * 1.2, 8.6], [0.35, y * 1.4, 8.15], 0.11, 0.09);
      }
      c([-0.8, 0, 6.3], [0.85, 0, 7.55], 0.5, 0.48);
      c([0.7, 0, 7.5], [1.25, 0, 8.65], 0.36, 0.2);
      c([1.1, 0, 8.7], [1.85, 0, 8.4], 0.22, 0.12);
      c([-1, 0, 6.5], [-1.55, 0, 5.9], 0.12, 0.17);
      c([-1.55, 0, 5.95], [-1.6, 0, 5.05], 0.17, 0.06);
      c([-0.05, 0, 7.5], [-0.12, 0, 8.75], 0.3, 0.33);
      c([-0.1, 0, 8.75], [-0.08, 0, 9.2], 0.13, 0.15);
      c([-0.1, 0, 9.18], [-0.1, 0, 9.3], 0.2, 0.17);
    }),
    kur(({ yuz, kutu, direk }) => { // bulvarın kıvrık lambası: iki kol arasında turuncu delikli pano, ucunda armatür
      const [LACI, PANO] = [[34, 48, 62], [206, 122, 44]];
      direk(0.15, 0.13, -0.6, 1.3, LACI);
      direk(0.09, 0.08, 1.3, 3.4, LACI);
      const ic = [[0, 3.4], [0.02, 4.2], [-0.02, 5.2], [0.02, 6.4], [0.2, 7.6], [0.56, 8.6], [1.15, 9.4]];
      const dis = [[0, 3.4], [-0.34, 4.0], [-0.46, 5.0], [-0.42, 6.2], [-0.2, 7.4], [0.3, 8.6], [1.15, 9.4]];
      const kol = (h) => h.slice(1).forEach(([x1, z1], i) => {
        const [x0, z0] = h[i];
        const [e, w] = [0.045, 0.05];
        const k = [[x0 - e, z0], [x0 + e, z0], [x1 + e, z1], [x1 - e, z1]];
        yuz(k.map(([x, z]) => [x, -w, z]), LACI, DUZ);
        yuz([...k].reverse().map(([x, z]) => [x, w, z]), LACI, DUZ);
        yuz([[x0 + e, -w, z0], [x0 + e, w, z0], [x1 + e, w, z1], [x1 + e, -w, z1]], LACI, DUZ);
        yuz([[x0 - e, w, z0], [x0 - e, -w, z0], [x1 - e, -w, z1], [x1 - e, w, z1]], LACI, DUZ);
      });
      kol(ic);
      kol(dis);
      for (let i = 0; i < ic.length - 1; i++) for (const y of [-0.015, 0.015]) {
        const k = [[...dis[i]], [...ic[i]], [...ic[i + 1]], [...dis[i + 1]]].map(([x, z]) => [x, y, z]);
        yuz(y < 0 ? k : k.reverse(), i % 2 ? PANO : PANO.map((v) => v * 0.9), DUZ);
      }
      for (const y of [-0.03, 0.03]) { // panodaki yuvarlak arma
        const k = Array.from({ length: 10 }, (_, i) => [-0.22 + 0.17 * Math.cos((i * Math.PI) / 5), y, 4.35 + 0.17 * Math.sin((i * Math.PI) / 5)]);
        yuz(y < 0 ? k : k.reverse(), [232, 232, 228], DUZ);
      }
      kutu([1.05, 1.75, 0.11, 9.34], [1.05, 1.7, 0.13, 9.46], LACI);
      kutu([1.15, 1.68, 0.09, 9.3], [1.15, 1.68, 0.09, 9.34], [250, 238, 206], ISIK);
    }),
    kur((A) => { // Şehitler Anıtı: altı yıldızlı pano, tepede birleşen beyaz kaburgalar (+x basamaklı ön yüz)
      const { yuz, kutu, direk } = A;
      const [BEYAZ, PANO, YILDIZ, GRANIT] = [[240, 240, 238], [226, 228, 230], [198, 202, 208], [132, 136, 142]];
      const r = (z) => [[1.7, 4.2], [5, 3.95], [8, 3.7], [10.5, 3.2], [12, 2.3], [13, 1.2], [13.6, 0.12]].reduce((o, [q, e], i, h) => (i && z >= h[i - 1][0] ? h[i - 1][1] + ((e - h[i - 1][1]) * Math.min(1, (z - h[i - 1][0]) / (q - h[i - 1][0]))) : o), 4.2);
      const K = (a, z, e = 0) => [(r(z) + e) * Math.cos(a), (r(z) + e) * Math.sin(a), z];
      const aci = (z) => (z < 7.2 ? 0.06 + (0.4636 * (z - 1.7)) / 5.5 : Math.max(0, 0.5236 * (1 - (z - 7.2) / 3.6)));
      const kat = [1.7, 3.1, 4.5, 5.9, 7.2, 8.2, 9.2, 10.1, 10.8];
      kutu([-5.6, 5.6, 5.6, -1.2], [-5.6, 5.6, 5.6, 0.25], GRANIT);
      for (let i = 0; i < 3; i++) kutu([4, 7 - i * 0.4, 3.4, -1.2], [4, 7 - i * 0.4, 3.4, 0.4 + i * 0.16 - 0.3], [170, 173, 178]);
      kutu([-4.1, 4.1, 4.1, 0.25], [-5, 5, 5, 1.7], BEYAZ);
      yuz([[4.75, -1.3, 0.45], [4.75, 1.3, 0.45], [5.05, 1.3, 1.45], [5.05, -1.3, 1.45]], [34, 36, 38], DUZ);
      kutu([-0.9, 0.9, 0.9, 1.7], [-0.9, 0.9, 0.9, 4.2], [40, 44, 52]);
      for (let i = 0; i < 6; i++) {
        const t = (i * Math.PI) / 3 + Math.PI / 6;
        for (let j = 0; j < kat.length - 1; j++) {
          const [z0, z1] = [kat[j], kat[j + 1]];
          const [a0, a1] = [aci(z0), aci(z1)];
          const dis = [K(t - a0, z0), K(t, z0), K(t, z1), K(t - a1, z1)];
          const dis2 = [K(t, z0), K(t + a0, z0), K(t + a1, z1), K(t, z1)];
          yuz(dis, PANO, DUZ);
          yuz(dis2, PANO, DUZ);
          yuz([K(t - a1, z1, -0.3), K(t + a1, z1, -0.3), K(t + a0, z0, -0.3), K(t - a0, z0, -0.3)], PANO, DUZ);
          for (const s of [-1, 1]) cubuk(A, K(t + s * a0, z0, -0.1), K(t + s * a1, z1, -0.1), 0.19, 0.19, BEYAZ);
        }
        for (const [z0, z1] of [[10.8, 11.6], [11.6, 12.4], [12.4, 13], [13, 13.6]]) cubuk(A, K(t, z0, -0.1), K(t, z1, -0.1), 0.24, 0.24, BEYAZ);
        for (const [z, u] of [[3.4, 0], [4.6, 0], [5.7, -0.5], [5.7, 0.5], [6.9, 0], [6.9, -0.62], [6.9, 0.62], [8.1, -0.45], [8.1, 0.45], [9.2, 0]]) {
          const a = t + u * aci(z);
          const p = K(a, z, 0.07);
          const b = (q, w) => [p[0] - Math.sin(a) * q, p[1] + Math.cos(a) * q, z + w];
          const k = Array.from({ length: 11 }, (_, n) => { const [e, f] = [n % 2 ? 0.11 : 0.27, (n * Math.PI) / 5 + Math.PI / 2]; return b(e * Math.cos(f), e * Math.sin(f)); });
          yuz([b(0, 0), ...k], YILDIZ, DUZ);
        }
      }
      direk(0.22, 0.05, 13.5, 14, [70, 74, 80]);
      direk(0.05, 0.02, 14, 15, [70, 74, 80]);
    }),
    kur(({ yuz }) => { // genç ağacın çevresinde yuvarlak bank: gri taş, üstü ahşap
      const n = 14;
      const h = (r, z) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n), z]);
      const [a, b, c, d] = [h(1.4, -0.3), h(1.65, 0.46), h(0.95, 0.46), h(0.95, 0.1)];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        yuz([a[i], a[j], b[j], b[i]], [104, 107, 112], DUZ);
        yuz([b[i], b[j], c[j], c[i]], i % 7 === 6 ? [104, 107, 112] : [168, 96, 58], DUZ);
        yuz([c[i], c[j], d[j], d[i]], [92, 95, 100], DUZ);
      }
      yuz(d, [96, 78, 58], DUZ);
    }),
    kur(({ yuz, direk }) => { // bayrak direği
      const [KIRMIZI, AK] = [[206, 26, 38], [244, 244, 242]];
      direk(0.09, 0.05, -0.4, 10, [206, 208, 210]);
      const x = [0.06, 0.6, 1.2, 1.9];
      const y = [0, 0.1, -0.06, 0.08];
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
        const k = [[x[i], y[i], 8.5], [x[i + 1], y[i + 1], 8.4], [x[i + 1], y[i + 1], 9.7], [x[i], y[i], 9.8]];
        yuz(s > 0 ? k : k.reverse(), KIRMIZI, DUZ);
      }
      for (const s of [1, -1]) for (const [m, r, renk, e] of [[0.72, 0.3, AK, 0.13], [0.81, 0.24, KIRMIZI, 0.15], [1.16, 0.13, AK, 0.13]]) {
        const k = Array.from({ length: 10 }, (_, i) => [m + r * Math.cos((i * Math.PI) / 5), -s * e, 9.12 + r * Math.sin((i * Math.PI) / 5)]);
        yuz(s > 0 ? k : k.reverse(), renk, DUZ);
      }
    }),
    kur(({ yuz, direk }) => { // çam: kat kat inen dallar
      direk(0.2, 0.08, -0.2, 8, [92, 72, 54]);
      const n = 9;
      const h = (r, z, k, b = 0) => Array.from({ length: n }, (_, i) => { const q = r * (1 + b * Math.sin(i * 4.1 + k * 7)); return [q * Math.cos((i * 2 * Math.PI) / n + k), q * Math.sin((i * 2 * Math.PI) / n + k), z + b * 0.6 * Math.sin(i * 2.3 + k)]; });
      for (let j = 0; j < 7; j++) {
        const [z, r] = [1.5 + j * 1.12, 2.3 - j * 0.3];
        const [a, b] = [h(r, z, j * 0.5, 0.2), h(r * 0.22, z + 1.75, j * 0.5)];
        for (let i = 0; i < n; i++) {
          const renk = (i + j) % 2 ? [44, 70, 44] : [54, 82, 50];
          yuz([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], renk, TUR.cali);
          yuz([a[(i + 1) % n], a[i], [0, 0, z + 0.45]], [36, 56, 38], TUR.cali);
        }
        if (j === 6) b.forEach((p, i) => yuz([p, b[(i + 1) % n], [0, 0, z + 2.5]], [58, 88, 54], TUR.cali));
      }
    }),
    kur((A) => { // yaya caddesinin kemer biçimli beyaz lambası; +x yönüne eğilir
      const AK = [232, 234, 236];
      const p = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * 1.32; return [5.2 * (1 - Math.cos(t)), 0, 6.2 * Math.sin(t)]; });
      for (let i = 0; i < 8; i++) cubuk(A, i ? p[i] : [0, 0, -0.4], p[i + 1], 0.13 - i * 0.008, 0.122 - i * 0.008, AK);
      A.kutu([3.1, 3.85, 0.06, 5.72], [3.1, 3.85, 0.06, 5.8], [250, 238, 206], ISIK);
    }),
    kur((A) => { // Bor Yolu'nun iki kollu kavisli gri lambası: uzun kol yola (+x), kısa kol kaldırıma
      const [G, AK] = [[138, 150, 160], [214, 220, 224]];
      A.direk(0.2, 0.15, -0.6, 4.2, G);
      A.direk(0.19, 0.19, 4.2, 4.36, AK);
      const kol = (p, r) => p.slice(1).forEach((q, i) => cubuk(A, [p[i][0], 0, p[i][1]], [q[0], 0, q[1]], r - i * 0.012, r - (i + 1) * 0.012, G));
      kol([[0, 4.3], [0.04, 6.2], [0.26, 7.8], [0.72, 9.1], [1.5, 10.1], [2.3, 10.7]], 0.11);
      kol([[0, 4.3], [-0.12, 5.4], [-0.42, 6.4], [-0.95, 7.2], [-1.5, 7.6]], 0.085);
      for (const [a, b, z] of [[1.85, 2.65, 10.35], [-1.8, -1.15, 7.32]]) {
        A.kutu([a, b, 0.11, z], [a, b, 0.13, z + 0.12], [96, 102, 108]);
        A.kutu([a + 0.06, b - 0.06, 0.085, z - 0.04], [a + 0.06, b - 0.06, 0.085, z], [250, 238, 206], ISIK);
      }
    }),
    kur((A) => { // refüj kenarındaki siyah kavisli direk; göbeği +x yönüne bakar
      const p = [[0, -0.2], [0.24, 0.45], [0.36, 1.1], [0.3, 1.75], [0.06, 2.4]];
      for (let i = 0; i < 4; i++) cubuk(A, [p[i][0], 0, p[i][1]], [p[i + 1][0], 0, p[i + 1][1]], 0.1 - i * 0.008, 0.092 - i * 0.008, [40, 40, 42]);
    }),
    kur(({ yuz }) => { // kaya bahçesinin taşı: köşeli, alçak
      const n = 7;
      const h = (r, z, k) => Array.from({ length: n }, (_, i) => { const q = r * (0.82 + 0.3 * Math.abs(Math.sin(i * 2.7 + k))); return [q * 1.2 * Math.cos((i * 2 * Math.PI) / n), q * Math.sin((i * 2 * Math.PI) / n), z + 0.06 * Math.sin(i * 3.1 + k)]; });
      const [a, b, c] = [h(0.42, -0.15, 0), h(0.46, 0.2, 1), h(0.24, 0.44, 2)];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        yuz([a[i], a[j], b[j], b[i]], [0, 0, 0], 100 + DUZ);
        yuz([b[i], b[j], c[j], c[i]], [0, 0, 0], 100 + DUZ);
      }
      yuz(c, [0, 0, 0], 100 + DUZ);
    }),
    kur(({ yuz }) => { // renkli çalı (yeşil, sarı-yeşil, bordo, kızıl kahve)
      const n = 8;
      const h = (r, z, k) => Array.from({ length: n }, (_, i) => { const q = r * (0.86 + 0.24 * Math.sin(i * 2.3 + k)); return [q * Math.cos((i * 2 * Math.PI) / n), q * Math.sin((i * 2 * Math.PI) / n), z + 0.07 * Math.sin(i * 1.9 + k * 2)]; });
      const kat = [h(0.5, -0.1, 0), h(0.72, 0.3, 1), h(0.58, 0.66, 2), h(0.24, 0.92, 3)];
      for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) yuz([kat[j][i], kat[j][(i + 1) % n], kat[j + 1][(i + 1) % n], kat[j + 1][i]], [0, 0, 0], 100 + TUR.cali);
      yuz(kat[3], [0, 0, 0], 100 + TUR.cali);
    }),
    kur((A) => { // Atatürk Bulvarı anıtı: duvarın önünde ayakta duran koyu bronz heykel (+x öne bakar), kendi kaidesiyle
      const T = [48, 52, 50];
      const c = (p, q, r0, r1) => cubuk(A, p, q, r0, r1, T);
      A.kutu([-0.8, 0.8, 0.8, -0.3], [-0.75, 0.75, 0.75, 2.3], [38, 42, 42]);
      for (const y of [-0.24, 0.24]) {
        c([y > 0 ? 0.22 : -0.06, y, 2.3], [y > 0 ? 0.1 : 0, y, 3.3], 0.14, 0.17);
        c([y > 0 ? 0.1 : 0, y, 3.25], [0, y * 0.8, 4.2], 0.18, 0.24);
      }
      c([0, 0, 3.35], [0, 0, 4.4], 0.42, 0.36); // paltonun eteği
      c([0, 0, 4.35], [0.04, 0, 5.5], 0.36, 0.44);
      c([0.04, 0, 5.5], [0.04, 0, 5.75], 0.2, 0.13);
      c([0.06, 0, 5.72], [0.06, 0, 6.22], 0.19, 0.17);
      c([0, -0.52, 5.4], [0.1, -0.62, 4.65], 0.15, 0.13);
      c([0.1, -0.6, 4.7], [0.52, -0.3, 4.75], 0.13, 0.1);
      c([0, 0.52, 5.4], [0.1, 0.62, 4.65], 0.15, 0.13);
      c([0.1, 0.6, 4.7], [0.5, 0.25, 4.6], 0.13, 0.1);
    }),
    kur((A) => { // Derbent göbeğindeki altın rengi, delikli dört hilal: sırtları ortada, uçları dışarı bakar
      const [ALTIN, KOYU, BETON] = [[204, 176, 62], [168, 138, 40], [204, 204, 198]];
      for (const [derece, boy, kalin] of [[57, 13.4, 2.6], [-16, 10.4, 2.5], [158, 10, 2.5], [-103, 7.6, 1.8]]) {
        const [cs, sn] = [Math.cos((derece * Math.PI) / 180), Math.sin((derece * Math.PI) / 180)];
        const n = 15;
        const yay = (i, ic) => { // sırt yayı üstte dik, altta yere yakın uzanan kuyruk; ortada en kalın
          const s = i / n;
          const f = ((68 + 212 * s) * Math.PI) / 180;
          const w = kalin * Math.sin(Math.PI * s) ** 0.8;
          const R = boy * 0.5;
          const u = 0.9 + R * 1.02 + (R - ic * w) * Math.cos(f) * (Math.cos(f) > 0 ? 1.5 : 1);
          return [u, boy * 0.52 + 0.9 + (R - ic * w) * Math.sin(f)];
        };
        for (const y of [-0.3, 0.3]) {
          const q = ([u, z]) => [u * cs - y * sn, u * sn + y * cs, z];
          for (let i = 0; i < n; i++) {
            const [a, b, c, d] = [yay(i, 0), yay(i + 1, 0), yay(i, 1), yay(i + 1, 1)];
            const o = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
            cubuk(A, q(a), q(b), 0.13, 0.13, ALTIN);
            cubuk(A, q(c), q(d), 0.13, 0.13, ALTIN);
            if (i > 0) cubuk(A, q(a), q(c), 0.07, 0.07, KOYU);
            if (i > 0 && i < n - 1) for (const k of [a, b, c, d]) cubuk(A, q(k), q(o), 0.06, 0.06, i % 2 ? ALTIN : KOYU);
          }
        }
        for (let i = 0; i < n; i++) for (const e of [0, 1]) { // iki yüzü bağlayan sac
          const [a, b] = [yay(i, e), yay(i + 1, e)];
          const k = [[a, -0.3], [b, -0.3], [b, 0.3], [a, 0.3]].map(([[u, z], y]) => [u * cs - y * sn, u * sn + y * cs, z]);
          A.yuz(k, e ? KOYU : ALTIN, DUZ);
          A.yuz([...k].reverse(), e ? KOYU : ALTIN, DUZ);
        }
        const d = 0.9 + boy * 0.5;
        cubuk(A, [d * cs, d * sn, -0.3], [d * cs, d * sn, 1.1], 0.9, 0.55, BETON);
      }
      cubuk(A, [0, 0, -0.3], [0, 0, 1.6], 1.1, 0.7, BETON);
    }),
    kur(({ yuz }) => { // yolu ayıran siyah kazık çit: 3 metrelik parça, kazıklar bir uzun bir kısa
      const [SIYAH, TEPE] = [[40, 44, 50], [70, 76, 84]];
      for (let i = 0; i < 15; i++) {
        const [a, b, w, z] = [-1.5 + i * 0.2, -1.39 + i * 0.2, 0.035, i % 2 ? 1.02 : 1.16];
        yuz([[a, -w, 0], [b, -w, 0], [b, -w, z], [a, -w, z]], SIYAH, DUZ);
        yuz([[b, w, 0], [a, w, 0], [a, w, z], [b, w, z]], SIYAH, DUZ);
        yuz([[b, -w, 0], [b, w, 0], [b, w, z], [b, -w, z]], SIYAH, DUZ);
        yuz([[a, w, 0], [a, -w, 0], [a, -w, z], [a, w, z]], SIYAH, DUZ);
        yuz([[a, -w, z], [b, -w, z], [b, w, z], [a, w, z]], TEPE, DUZ);
      }
    }),
    // Kullanıcının sürdüğü araba (docs/araba.js): gövde ve tek teker; karelerin eşyasında yer almaz
    araba({ boy: 4.4, en: 1.8, bel: 0.9, tavan: 1.42, on: 1.05, arka: -1.8, cam: 0.5, ust: 0.75, surulen: true }),
    kur(({ yuz }) => {
      const n = 14;
      const h = (r, y) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), y, r * Math.sin((i * 2 * Math.PI) / n)]);
      const [a, b] = [h(0.33, -0.11), h(0.33, 0.11)];
      for (let i = 0; i < n; i++) yuz([a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]], [26, 26, 28], DUZ);
      yuz(a, [28, 28, 30], DUZ);
      yuz([...b].reverse(), [28, 28, 30], DUZ);
      yuz(h(0.21, -0.114), [176, 178, 182], DUZ);
      yuz(h(0.21, 0.114).reverse(), [176, 178, 182], DUZ);
    }),
  ];
}

/** İki nokta arasında kare kesitli çubuk; r0, r1: uçlardaki yarı kalınlık */
function cubuk({ yuz }, p, q, r0, r1, renk) {
  const u = p.map((v, i) => q[i] - v);
  const L = Math.hypot(...u) || 1;
  const w = u.map((v) => v / L);
  const yatay = Math.hypot(w[0], w[1]);
  const a = yatay > 0.05 ? [-w[1] / yatay, w[0] / yatay, 0] : [0, 1, 0];
  const b = [w[1] * a[2] - w[2] * a[1], w[2] * a[0] - w[0] * a[2], w[0] * a[1] - w[1] * a[0]];
  const h = (o, r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => o.map((v, i) => v + r * (s * a[i] + t * b[i])));
  const [A, B] = [h(p, r0), h(q, r1)];
  for (let i = 0; i < 4; i++) yuz([A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]], renk, TUR.duz);
  yuz(B, renk, TUR.duz);
  yuz([...A].reverse(), renk, TUR.duz);
}

const rast = (x, y, k = 0) => { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 43758.5453; return s - Math.floor(s); };

/** Karenin eşyaları türe göre sıralı: { yer: Float32Array, adet: [tür başına] } */
export function esyaKur(e, kapi, zemin) {
  const tur = Array.from({ length: 29 }, () => []);
  e = e.slice();
  for (let i = 0; i < kapi.length; i += 3) e.push(kapi[i], kapi[i + 1], kapi[i + 2], 8);
  for (let i = 0; i < e.length; i += 4) {
    const [x, y, a, t] = [e[i] / 10, e[i + 1] / 10, (e[i + 2] * Math.PI) / 1800, e[i + 3]];
    let z = zemin.yukseklik(x, y);
    let egim = 0;
    const boyalar = t === 8 ? DEMIR : t === 9 ? SEMSIYE : t === 24 ? KAYA : t === 25 ? CALI : BOYA;
    if (t > 4 && t < 8) { // araba yolun eğimine yatar
      const [c, s] = [Math.cos(a) * 1.4, Math.sin(a) * 1.4];
      const [on, arka] = [zemin.yukseklik(x + c, y + s), zemin.yukseklik(x - c, y - s)];
      egim = (on - arka) / 2.8;
      z = (on + arka) / 2 + 0.02;
    }
    tur[t].push(x, y, z, a, egim, ...boyalar[Math.floor(rast(x, y) * boyalar.length)].map((v) => (v * (0.92 + 0.1 * rast(x, y, 1))) / 255));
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
  t.slice(0, sira * Math.floor(boy / b)).forEach(([x, y, a, en, z, renk, ad, tente, h = 6.6], i) => {
    const [px, py] = [(i % sira) * g, Math.floor(i / sira) * b];
    const oran = (g / b) / (en / h); // hücre tabeladan uzunsa yazı aynı oranda geniş çizilir
    const w = c.measureText(ad).width;
    c.save();
    c.translate(px + g / 2, py + b * 0.54);
    c.scale(Math.min(oran, (g - b * 0.5) / w), 1);
    c.fillText(ad, 0, 0);
    c.restore();
    const [zem, yaz] = (Array.isArray(renk) ? renk : RENK[renk]).map((r) => r.map((v) => v / 255));
    const [ca, sa] = [Math.cos((a * Math.PI) / 1800), Math.sin((a * Math.PI) / 1800)];
    const [w2, z0, z1] = [en / 20, z / 10, (z + h) / 10];
    const p = (yan, dis, h) => [x / 10 + ca * dis - sa * yan, y / 10 + sa * dis + ca * yan, h];
    const yuz = (q, n, uv, r = zem) => {
      const o = k.length / 14;
      q.forEach((v, j) => k.push(...v, ...(uv?.[j] ?? [-1, -1]), ...n, ...r, ...yaz));
      d.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const [u0, u1, v0, v1] = [(px + 1) / EN, (px + g - 1) / EN, (py + b - 0.5) / boy, (py + 0.5) / boy];
    const D = 0.17;
    yuz([p(-w2, D, z0), p(w2, D, z0), p(w2, D, z1), p(-w2, D, z1)], [ca, sa, 0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    yuz([p(-w2, 0, z1), p(-w2, D, z1), p(w2, D, z1), p(w2, 0, z1)], [0, 0, 1]);
    yuz([p(-w2, 0, z0), p(w2, 0, z0), p(w2, D, z0), p(-w2, D, z0)], [0, 0, -1]);
    if (tente) { // çizgili tente: tabelanın altından dışarı iner
      const boya = TENTE[Math.floor(rast(x, y, 3) * TENTE.length)].map((v) => v / 255);
      const n = Math.max(4, Math.round((w2 * 2) / 0.45));
      const [ic, dis, e] = [z0 - 0.02, z0 - 0.32, 0.24];
      for (let j = 0; j < n; j++) {
        const [s0, s1] = [-w2 + (2 * w2 * j) / n, -w2 + (2 * w2 * (j + 1)) / n];
        const r = j % 2 ? [0.92, 0.9, 0.84] : boya;
        yuz([p(s0, 1.3, dis), p(s1, 1.3, dis), p(s1, 0, ic), p(s0, 0, ic)], [ca * e, sa * e, 0.97], null, r);
        yuz([p(s0, 1.3, dis - 0.17), p(s1, 1.3, dis - 0.17), p(s1, 1.3, dis), p(s0, 1.3, dis)], [ca, sa, 0], null, r);
      }
    }
    for (const s of [-1, 1]) yuz([p(s * w2, 0, z0), p(s * w2, D, z0), p(s * w2, D, z1), p(s * w2, 0, z1)], [-sa * s, ca * s, 0]);
  });
  const ham = c.getImageData(0, 0, EN, boy).data;
  const yazi = new Uint8Array(EN * boy);
  for (let i = 0; i < yazi.length; i++) yazi[i] = ham[i * 4];
  return { kose: new Float32Array(k), dizin: new Uint32Array(d), yazi, en: EN, boy };
}

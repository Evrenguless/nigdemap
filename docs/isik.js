// Işıklı kavşaklar ve dolmuş durakları: ışığın o anki rengi ile direklerin ağı. Yerler docs/veri/isik.json (araclar/isik.py).
// Hangi kavşakta ışık olduğu gerçek; direk yerleri ve süreler tahmindir.
const [YESIL, SARI, BOSLUK, HAZIR] = [18, 3, 2, 1.5]; // sn; HAZIR: yeşilden önce kırmızıyla sarı birlikte
const YARIM = YESIL + SARI + BOSLUK;
export const RENK = { kirmizi: 0, hazir: 1, yesil: 2, sari: 3 };

export class Isiklar {
  constructor({ kavsak }) {
    this.zaman = 0;
    this.kol = new Map(); // yolun numarası*2+yönü: kol
    this.kollar = kavsak.flatMap((k, i) => k.kol.map(([ad, grup, x, y, aci, px, py, en]) => {
      const a = (aci * Math.PI) / 180;
      const kol = { ad, x, y, yon: a, c: Math.cos(a), s: Math.sin(a), px, py, en, kay: i * 9 + grup * YARIM, kavsak: k.ad };
      this.kol.set(ad, kol);
      return kol;
    }));
  }

  #evre(kol) { return (this.zaman + kol.kay) % (2 * YARIM); }

  renk(kol) {
    const t = this.#evre(kol);
    return t < YESIL ? RENK.yesil : t < YESIL + SARI ? RENK.sari : t > 2 * YARIM - HAZIR ? RENK.hazir : RENK.kirmizi;
  }

  /** Yeşile kaç saniye var; yeşil ya da sarıysa 0 */
  kirmiziKalan(kol) { const t = this.#evre(kol); return t < YESIL + SARI ? 0 : 2 * YARIM - t; }

  yakin(x, y, R) { return this.kollar.filter((k) => Math.abs(k.x - x) < R && Math.abs(k.y - y) < R); }

  /** Noktanın dur çizgisine kalan yolu (m, geçince eksi) ve çizgiden yana kayması */
  static uzaklik(kol, x, y) { const [dx, dy] = [kol.x - x, kol.y - y]; return [dx * kol.c + dy * kol.s, dy * kol.c - dx * kol.s]; }

  /** Dur çizgisine kalan yol (m): uzaktayken kuş uçuşu (yol kıvrılabilir), yaklaşınca çizgiye dik */
  static kalan(kol, x, y) { const d = Math.hypot(kol.x - x, kol.y - y); return d > 25 ? d : Isiklar.uzaklik(kol, x, y)[0]; }
}

// Köşe: yer (3), yön (3), renk (3). Kırmızısı 5'ten büyük renkler kendiliğinden parlar (docs/golgelendirici.js ISARET_FS)
export class Dikme {
  constructor() { this.v = []; }

  // (x, y, z) noktasında, +p ekseni `yon`a bakan yerel çerçeve
  yerlestir(x, y, z, yon) { Object.assign(this, { x, y, z, c: Math.cos(yon), s: Math.sin(yon) }); return this; }

  yuz(p, n, renk) {
    const cev = ([a, b, h]) => [this.x + a * this.c - b * this.s, this.y + a * this.s + b * this.c, this.z + h];
    const yon = [n[0] * this.c - n[1] * this.s, n[0] * this.s + n[1] * this.c, n[2]];
    const q = p.map(cev);
    for (let i = 1; i < q.length - 1; i++) for (const k of [q[0], q[i], q[i + 1]]) this.v.push(...k, ...yon, ...renk);
  }

  kutu([a, b, h], [A, B, H], renk) {
    this.yuz([[A, b, h], [A, B, h], [A, B, H], [A, b, H]], [1, 0, 0], renk);
    this.yuz([[a, B, h], [a, b, h], [a, b, H], [a, B, H]], [-1, 0, 0], renk);
    this.yuz([[A, B, h], [a, B, h], [a, B, H], [A, B, H]], [0, 1, 0], renk);
    this.yuz([[a, b, h], [A, b, h], [A, b, H], [a, b, H]], [0, -1, 0], renk);
    this.yuz([[a, b, H], [A, b, H], [A, B, H], [a, B, H]], [0, 0, 1], renk);
    this.yuz([[a, B, h], [A, B, h], [A, b, h], [a, b, h]], [0, 0, -1], renk);
  }

  // İki nokta arasında altıgen boru
  boru(p, q, r, renk) {
    const d = q.map((v, i) => v - p[i]);
    const u = Math.hypot(...d) || 1;
    const e = d.map((v) => v / u);
    const a = Math.abs(e[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const cx = (m, k) => [m[1] * k[2] - m[2] * k[1], m[2] * k[0] - m[0] * k[2], m[0] * k[1] - m[1] * k[0]];
    let m = cx(e, a);
    m = m.map((v) => v / (Math.hypot(...m) || 1));
    const k = cx(e, m);
    const h = (i) => m.map((v, j) => v * Math.cos((i * Math.PI) / 3) + k[j] * Math.sin((i * Math.PI) / 3));
    for (let i = 0; i < 6; i++) {
      const [s, t] = [h(i), h(i + 1)];
      const nk = (o, w) => o.map((v, j) => v + w[j] * r);
      this.yuz([nk(p, s), nk(p, t), nk(q, t), nk(q, s)], h(i + 0.5), renk);
    }
  }

  daire(a, b, h, r, renk) { this.yuz(Array.from({ length: 10 }, (_, i) => [a, b + r * Math.cos((i * Math.PI) / 5), h + r * Math.sin((i * Math.PI) / 5)]), [1, 0, 0], renk); }

  // Üç gözlü ışık kutusu: önü +p yönünde, altı h yüksekliğinde
  kutuluIsik(b, h, renk) {
    this.kutu([-0.1, b - 0.15, h], [0.09, b + 0.15, h + 0.96], [0.035, 0.037, 0.04]);
    const goz = [[0.16, renk === RENK.yesil, [10.1, 11.0, 10.55], [0.03, 0.12, 0.07]], [0.48, renk === RENK.sari || renk === RENK.hazir, [11.0, 10.68, 10.08], [0.15, 0.11, 0.03]], [0.8, renk === RENK.kirmizi || renk === RENK.hazir, [11.0, 10.1, 10.06], [0.15, 0.03, 0.03]]];
    for (const [z, yanik, acik, sonuk] of goz) {
      this.daire(0.1, b, h + z, 0.115, yanik ? acik : sonuk);
      this.kutu([0.09, b - 0.13, h + z + 0.115], [0.27, b + 0.13, h + z + 0.13], [0.03, 0.03, 0.03]); // siperlik
    }
  }
}
const [GRI, MAVI, BEYAZ, SARI_R] = [[0.42, 0.44, 0.46], [0.03, 0.17, 0.55], [0.9, 0.9, 0.9], [0.95, 0.72, 0.08]];

/** Yakındaki ışık direkleri ve durak levhaları. duraklar: [{ x, y, yon }] (yon: aracın gidiş yönü) */
export function dikmeAgi(isiklar, kollar, duraklar, yukseklik) {
  const d = new Dikme();
  for (const k of kollar) {
    const z = yukseklik(k.px, k.py);
    if (z === undefined) continue;
    const renk = isiklar.renk(k);
    d.yerlestir(k.px, k.py, z, k.yon + Math.PI); // gelen araca bakar; yolun ortası -b yönünde
    d.boru([0, 0, -0.4], [0, 0, 3.7], 0.075, GRI);
    d.kutuluIsik(0, 2.55, renk);
    // Yaya geçidi levhası: mavi zemin, beyaz üçgen
    d.kutu([0.06, -0.3, 1.85], [0.08, 0.3, 2.45], SARI_R);
    d.yuz([[0.085, -0.26, 1.89], [0.085, 0.26, 1.89], [0.085, 0.26, 2.41], [0.085, -0.26, 2.41]], [1, 0, 0], MAVI);
    d.yuz([[0.09, -0.21, 1.95], [0.09, 0.21, 1.95], [0.09, 0, 2.36]], [1, 0, 0], BEYAZ);
    d.yuz([[0.095, -0.05, 1.98], [0.095, 0.05, 1.98], [0.095, 0.03, 2.22], [0.095, -0.03, 2.22]], [1, 0, 0], [0.04, 0.04, 0.05]);
    // Geniş yolda, yolun üstüne kıvrılan kol
    if (k.en > 6.4) {
      const kol = Math.min(k.en * 0.5 + 0.7, 5.2);
      let once = [0, 0, 3.7];
      for (let i = 1; i <= 7; i++) {
        const t = (i / 7) * (Math.PI / 2);
        const p = [0, -kol * (1 - Math.cos(t)) , 3.7 + 2.5 * Math.sin(t)];
        d.boru(once, p, 0.055, GRI);
        once = p;
      }
      d.kutuluIsik(-kol, 5.2, renk);
    }
    // Yaya ışığı: karşıya geçene yolun karşısından bakar gibi, yola dönük
    d.yerlestir(k.px, k.py, z, k.yon + Math.PI / 2);
    d.kutu([0.06, -0.14, 2.6], [0.22, 0.14, 3.2], [0.035, 0.037, 0.04]);
    const gec = renk === RENK.kirmizi;
    d.daire(0.23, 0, 3.03, 0.1, gec ? [0.15, 0.03, 0.03] : [11, 10.1, 10.06]);
    d.daire(0.23, 0, 2.76, 0.1, gec ? [10.1, 11, 10.55] : [0.03, 0.12, 0.07]);
  }
  for (const k of duraklar) {
    const z = yukseklik(k.x, k.y);
    if (z === undefined) continue;
    for (const [yon, on] of [[k.yon + Math.PI, true], [k.yon, false]]) {
      d.yerlestir(k.x, k.y, z, yon);
      if (on) { d.boru([0, 0, -0.3], [0, 0, 2.95], 0.04, GRI); d.kutu([-0.02, -0.32, 2.15], [0.02, 0.32, 2.95], MAVI); d.kutu([-0.02, -0.3, 1.45], [0.02, 0.3, 1.75], SARI_R); }
      // "D" harfi: gövde ve karın
      d.yuz([[0.05, -0.16, 2.3], [0.05, -0.06, 2.3], [0.05, -0.06, 2.8], [0.05, -0.16, 2.8]], [1, 0, 0], BEYAZ);
      for (let i = 0; i < 6; i++) {
        const [a, b] = [i, i + 1].map((j) => -Math.PI / 2 + (j * Math.PI) / 6);
        const p = (t, r, q) => [0.05, -0.07 + r * Math.cos(t), 2.55 + q * Math.sin(t)];
        d.yuz([p(a, 0.12, 0.15), p(a, 0.23, 0.25), p(b, 0.23, 0.25), p(b, 0.12, 0.15)], [1, 0, 0], BEYAZ);
      }
    }
  }
  return new Float32Array(d.v);
}

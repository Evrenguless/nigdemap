// Bir karenin (1 km) köşe ağları: binalar, çatılar, bahçe duvarları, arazi ve yol çizgileri.
// docs/isci.js içinde arka planda çalışır. Büyük çatıların ve toprağın rengi uydudan; cepheler, bacalar ve çatı donanımı temsilidir.
import { KAT, TUR } from './golgelendirici.js';
import { anitKur } from './anit.js';
import { cepheKur } from './cephe.js';
import { esyaKur, tabelaKur } from './sokak.js';

export const KARE = 1000; // m; araclar/sehir_detay.py ile aynı

const CEPHE = [[236, 226, 205], [228, 212, 184], [243, 238, 228], [222, 200, 168], [214, 208, 198], [233, 205, 176],
  [226, 218, 190], [205, 190, 170], [238, 222, 196], [216, 186, 160], [210, 216, 204], [246, 232, 204]];
// Kamu yapıları ve sac kaplı sanayi yapıları
const KAMU_CEPHE = [[236, 232, 222], [226, 214, 190], [214, 212, 206], [232, 218, 196], [205, 186, 158], [240, 236, 230]];
const SAC_CEPHE = [[206, 210, 212], [186, 196, 204], [222, 220, 210], [170, 182, 190], [214, 206, 188]];
const CATI = [[178, 92, 64], [166, 82, 58], [188, 104, 74], [152, 80, 62], [172, 98, 78]];
export const BOYUT = 36; // bir köşenin bayt sayısı


class Orgu {
  constructor() { this.n = 0; this.kap = 1 << 15; this.b = new ArrayBuffer(this.kap * BOYUT); this.gorunum(); this.dizin = []; }

  gorunum() { this.f = new Float32Array(this.b); this.i8 = new Int8Array(this.b); this.u8 = new Uint8Array(this.b); this.u16 = new Uint16Array(this.b); }

  kose(p, n, u, v, en, boy, tur, renk) {
    if (this.n === this.kap) {
      const eski = this.u8;
      this.kap *= 2; this.b = new ArrayBuffer(this.kap * BOYUT); this.gorunum(); this.u8.set(eski);
    }
    const o = this.n * BOYUT;
    this.f.set([p[0], p[1], p[2], u, v], o / 4);
    this.i8.set([n[0] * 127, n[1] * 127, n[2] * 127, 0], o + 20);
    this.u16.set([en * 10, boy * 10], (o + 24) / 2);
    this.u8.set([...renk, tur], o + 28);
    this.u8[o + 32] = this.tohum & 255;
    return this.n++;
  }

  // Dört köşeli yüzey; k: [[nokta, u, v] x4]
  dortgen(k, n, en, boy, tur, renk) {
    const [a, b, c, d] = k.map(([p, u, v]) => this.kose(p, n, u, v, en, boy, tur, renk));
    this.dizin.push(a, b, c, a, c, d);
  }
}

// Kulak kesme ile basit çokgen üçgenleme
function ucgenle(h) {
  const kalan = h.map((_, i) => i);
  const alan = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  const cikti = [];
  let deneme = 0;
  while (kalan.length > 3 && deneme < kalan.length) {
    const [i, j, k] = [kalan[0], kalan[1], kalan[2]];
    const kulak = alan(h[i], h[j], h[k]) > 0 && !kalan.some((m) => m !== i && m !== j && m !== k
      && alan(h[i], h[j], h[m]) >= 0 && alan(h[j], h[k], h[m]) >= 0 && alan(h[k], h[i], h[m]) >= 0);
    if (kulak) { cikti.push(i, j, k); kalan.splice(1, 1); deneme = 0; } else { kalan.push(kalan.shift()); deneme++; }
  }
  if (kalan.length === 3) cikti.push(...kalan);
  return cikti;
}

function kirmaCati(g, [cx, cy, aci, l, w], z, tur, renk) {
  const a = (aci * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const L = l / 10 + 0.45;
  const G = w / 10 + 0.45;
  const egim = tur === TUR.sac ? 0.18 : 0.42;
  const nokta = (x, y, h) => [cx / 10 + x * c - y * s, cy / 10 + x * s + y * c, z + h];
  const yon = (x, y) => { const b = Math.hypot(egim, 1); return [(x * c - y * s) * egim / b, (x * s + y * c) * egim / b, 1 / b]; };
  const m = L - G;
  const t = G * egim;
  for (const i of [1, -1]) {
    g.dortgen([[nokta(-L * i, -G * i, 0), 0, 0], [nokta(L * i, -G * i, 0), 2 * L, 0], [nokta(m * i, 0, t), L + m, G], [nokta(-m * i, 0, t), L - m, G]], yon(0, -i), 0, 0, tur, renk);
    g.dortgen([[nokta(L * i, -G * i, 0), 0, 0], [nokta(L * i, G * i, 0), 2 * G, 0], [nokta(m * i, 0, t), G, G], [nokta(m * i, 0, t), G, G]], yon(i, 0), 0, 0, tur, renk);
  }
  g.dortgen([[nokta(-L, -G, 0), 0, 0], [nokta(L, -G, 0), 0, 0], [nokta(L, G, 0), 0, 0], [nokta(-L, G, 0), 0, 0]], [0, 0, -1], 0, 0, TUR.duz, [150, 135, 118]);
}

// Dik duran kutu; c: orta, u: uzun kenarın yönü, yari: yarı ölçüler
function kutuEkle(g, c, u, [a, b], z0, z1, renk) {
  const v = [-u[1], u[0]];
  const p = (i, j, z) => [c[0] + u[0] * a * i + v[0] * b * j, c[1] + u[1] * a * i + v[1] * b * j, z];
  const yuz = (k, n) => g.dortgen(k.map((q) => [q, 0, 5]), n, 0, 0, TUR.duz, renk);
  for (const i of [1, -1]) {
    yuz([p(i, -i, z0), p(i, i, z0), p(i, i, z1), p(i, -i, z1)], [u[0] * i, u[1] * i, 0]);
    yuz([p(i, i, z0), p(-i, i, z0), p(-i, i, z1), p(i, i, z1)], [v[0] * i, v[1] * i, 0]);
  }
  yuz([p(-1, -1, z1), p(1, -1, z1), p(1, 1, z1), p(-1, 1, z1)], [0, 0, 1]);
}

// Güneye bakan güneş enerjisi: eğik panel ve arkasında su deposu
function gunesEnerjisi(g, [x, y], z) {
  const e = 0.72;
  const k = [[x - 0.95, y - 0.75, z + 0.1], [x + 0.95, y - 0.75, z + 0.1], [x + 0.95, y + 0.55, z + 1.25], [x - 0.95, y + 0.55, z + 1.25]];
  g.dortgen(k.map((p, i) => [p, i % 3 ? 1.9 : 0, i > 1 ? 1.7 : 0]), [0, -e, 0.69], 0, 0, TUR.panel, [38, 48, 72]);
  kutuEkle(g, [x, y + 0.85], [1, 0], [0.85, 0.27], z + 1.05, z + 1.6, [214, 214, 210]);
  kutuEkle(g, [x, y + 0.85], [1, 0], [0.7, 0.05], z - 0.5, z + 1.05, [120, 120, 118]);
}

// Baca, güneş enerjisi ve merdiven kulesi: yerleri temsili
function catiDonat(g, h, dikler, z, cati, tohum) {
  if (cati === 1) return;
  const r = (k) => { const s = Math.sin(tohum * 12.99 + k * 78.2) * 43758.5; return s - Math.floor(s); };
  if (dikler.length) {
    const [cx, cy, aci, l, w] = dikler.reduce((a, b) => (b[3] * b[4] > a[3] * a[4] ? b : a));
    const a = (aci * Math.PI) / 180;
    const u = [Math.cos(a), Math.sin(a)];
    const [L, G] = [l / 10, w / 10];
    const yer = (x, y) => [[cx / 10 + u[0] * x - u[1] * y, cy / 10 + u[1] * x + u[0] * y], z - 0.12 + (Math.min(G - Math.abs(y), L - Math.abs(x)) + 0.45) * 0.42];
    if (G < 2) return;
    for (let i = 0; i < 1 + (L > 9 && r(1) > 0.4); i++) {
      const [p, t] = yer((r(2 + i) - 0.5) * L * 1.1, (r(4 + i) > 0.5 ? 1 : -1) * G * 0.28);
      kutuEkle(g, p, u, [0.42, 0.32], t - 0.6, t + 1.25, r(9) > 0.5 ? [176, 120, 96] : [205, 198, 186]);
      kutuEkle(g, p, u, [0.5, 0.4], t + 1.25, t + 1.36, [150, 146, 140]);
    }
    if (r(6) < 0.42 && G > 3) {
      // Güneye bakan yamaca
      const yan = -u[0] < 0 ? -1 : 1;
      const [p, t] = yer((r(7) - 0.5) * L * 0.9, yan * G * 0.5);
      gunesEnerjisi(g, p, t);
    }
    return;
  }
  const m = h.reduce((t, p) => [t[0] + p[0] / h.length, t[1] + p[1] / h.length], [0, 0]);
  const enk = Math.min(...h.map((p, i) => { const q = h[(i + 1) % h.length]; const b = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return ((q[0] - p[0]) * (m[1] - p[1]) - (q[1] - p[1]) * (m[0] - p[0])) / b; }));
  if (enk < 3.2) return; // orta nokta kenara çok yakın ya da dışarıda
  const b = Math.hypot(h[1][0] - h[0][0], h[1][1] - h[0][1]) || 1;
  const u = [(h[1][0] - h[0][0]) / b, (h[1][1] - h[0][1]) / b];
  if (r(1) < 0.7) kutuEkle(g, m, u, [1.5, 1.3], z - 0.1, z + 2.3, [206, 198, 184]);
  if (r(2) < 0.6) for (const i of enk > 5 ? [-1, 1] : [1]) gunesEnerjisi(g, [m[0] + 3.4 * i * (enk > 5 ? 1 : 0.65), m[1] - 1.2], z);
}

// Kapının üstüne saçak, önüne basamak; kapının yeri cephe çizimiyle aynı (docs/golgelendirici.js)
function binaGirisi(g, a, u, n, en, z, kat, zemin) {
  const adet = Math.max(1, Math.floor(en / KAT));
  const s = ((Math.floor(adet / 2) + 0.5) * en) / adet;
  const yer = (d) => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d];
  const on = zemin.yukseklik(...yer(0.8));
  const TAS = [196, 190, 178];
  if (kat > 2) {
    kutuEkle(g, yer(0.75), u, [1.35, 0.75], z + 2.62, z + 2.8, [206, 202, 194]);
    for (const k of [-1, 1]) kutuEkle(g, [yer(0.12)[0] + u[0] * k * 1.02, yer(0.12)[1] + u[1] * k * 1.02], u, [0.14, 0.12], on - 0.5, z + 2.62, TAS);
  } else kutuEkle(g, yer(0.42), u, [1.0, 0.42], z + 2.5, z + 2.58, [150, 84, 62]);
  const h = Math.min(z + 0.05 - on, 1.2); // kapı eşiği yerden ne kadar yukarıda
  const n1 = Math.max(1, Math.min(5, Math.round(h / 0.17)));
  for (let k = 0; k < n1; k++) kutuEkle(g, yer(0.45 + 0.15 * k), u, [1.05 + 0.04 * k, 0.45 + 0.15 * k], on - 0.5, on + Math.max(h, 0.12) * (1 - k / n1), TAS);
}

// g: duvar ve çatı; ince: yalnızca yakında çizilen balkon ve çatı donanımı
function binaEkle(g, ince, zemin, [rakim, yuk, cati, on, dukkan, tohum, duz, dikler, uyduRengi, tip]) {
  const h = [];
  for (let i = 0; i < duz.length; i += 2) h.push([duz[i] / 10, duz[i + 1] / 10]);
  const z = rakim / 10;
  const H = yuk / 10;
  const kat = Math.max(1, Math.round(H / KAT));
  const renk = tip === 2 ? SAC_CEPHE[tohum % SAC_CEPHE.length] : tip === 1 ? KAMU_CEPHE[tohum % KAMU_CEPHE.length] : CEPHE[tohum % CEPHE.length];
  const catiRenk = uyduRengi ?? (cati === 1 ? [150, 158, 164] : CATI[tohum % CATI.length]);
  const korkuluk = cati === 2 ? 0.8 : 0;
  g.tohum = tohum;
  if (ince) ince.tohum = tohum;
  h.forEach((a, i) => {
    const b = h[(i + 1) % h.length];
    const en = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (en < 0.05) return;
    const u = [(b[0] - a[0]) / en, (b[1] - a[1]) / en];
    const n = [u[1], -u[0], 0];
    g.dortgen([[[...a, z - 4], 0, -4], [[...b, z - 4], en, -4], [[...b, z + H + korkuluk], en, H + korkuluk], [[...a, z + H + korkuluk], 0, H + korkuluk]],
      n, en, H, tip === 2 ? TUR.sanayi : tip === 1 ? (i !== on ? TUR.kamu : TUR.kamuGiris) : i !== on ? TUR.duvar : dukkan ? TUR.dukkan : TUR.giris, renk);
    if (ince && tip === 1 && i === on && en > 9) { // giriş saçağı
      const [x, y] = [a[0] + u[0] * en / 2 + n[0] * 1.4, a[1] + u[1] * en / 2 + n[1] * 1.4];
      kutuEkle(ince, [x, y], u, [Math.min(en * 0.2, 4), 1.4], z + 2.95, z + 3.25, [214, 210, 202]);
      for (const k of [-1, 1]) kutuEkle(ince, [x + u[0] * k * Math.min(en * 0.18, 3.6) + n[0], y + u[1] * k * Math.min(en * 0.18, 3.6) + n[1]], u, [0.16, 0.16], z - 1, z + 2.95, [214, 210, 202]);
    }
    if (ince && !tip && i === on && !dukkan && en > 4.2) binaGirisi(ince, a, u, n, en, z, kat, zemin);
    if (!ince || tip || i !== on || kat < 3 || en < 6.4) return;
    // Balkonlar pencere aralığına hizalı
    const adet = Math.floor(en / KAT);
    const aralik = en / adet;
    const gen = aralik * (adet >= 4 ? 2 : 1);
    const yerler = adet >= 6 ? [0.5, adet - 2.5] : [(adet - gen / aralik) / 2];
    const acik = renk.map((v) => Math.min(255, v + 14));
    for (const y of yerler) {
      const s0 = y * aralik + 0.25;
      const s1 = s0 + gen - 0.5;
      const p = (s, d, k) => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d, k];
      for (let k = 1; k < kat; k++) {
        const alt = z + (k * H) / kat - 0.15;
        const ust = alt + 1.1;
        const kutu = (q, m) => ince.dortgen(q.map((v) => [v, 0, 5]), m, 0, 0, TUR.duz, acik);
        kutu([p(s0, 1.25, alt), p(s1, 1.25, alt), p(s1, 1.25, ust), p(s0, 1.25, ust)], n);
        kutu([p(s0, 0, alt), p(s0, 1.25, alt), p(s0, 1.25, ust), p(s0, 0, ust)], [-u[0], -u[1], 0]);
        kutu([p(s1, 1.25, alt), p(s1, 0, alt), p(s1, 0, ust), p(s1, 1.25, ust)], [u[0], u[1], 0]);
        kutu([p(s0, 0, alt + 0.15), p(s1, 0, alt + 0.15), p(s1, 1.25, alt + 0.15), p(s0, 1.25, alt + 0.15)], [0, 0, 1]);
      }
    }
  });
  const ilk = h.map((p) => g.kose([...p, z + H - 0.05], [0, 0, 1], p[0], p[1], 0, 0, TUR.dam, cati === 2 && uyduRengi ? uyduRengi : [188, 182, 172]));
  for (const i of ucgenle(h)) g.dizin.push(ilk[i]);
  for (const d of dikler) kirmaCati(g, d, z + H - 0.12, cati === 1 ? TUR.sac : TUR.kiremit, catiRenk);
  if (ince && tip !== 2) catiDonat(ince, h, dikler, z + H, cati, tohum);
}

/** Karenin arazi ağı: yükseklik (m), renk ve yeşillik. Kenarda birer nokta fazlası var. */
class Zemin {
  constructor(i, j, base64) {
    Object.assign(this, { i, j, adim: 10 });
    this.n = KARE / this.adim + 3;
    this.x0 = i * KARE - this.adim;
    this.y0 = j * KARE - this.adim;
    const bayt = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    this.h = new Int16Array(bayt.buffer, 0, this.n * this.n);
    this.renk = new Uint8Array(bayt.buffer, this.n * this.n * 2);
  }

  yukseklik(x, y) {
    const { n, h } = this;
    const sinir = (v) => Math.min(Math.max(v, 0), n - 1.001);
    const [u, v] = [sinir((x - this.x0) / this.adim), sinir((y - this.y0) / this.adim)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const k = j * n + i;
    return ((h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b) / 10;
  }

  yon(x, y) {
    const e = this.adim;
    const [a, b] = [(this.yukseklik(x - e, y) - this.yukseklik(x + e, y)) / (2 * e), (this.yukseklik(x, y - e) - this.yukseklik(x, y + e)) / (2 * e)];
    const u = Math.hypot(a, b, 1);
    return [a / u, b / u, 1 / u];
  }

  // Köşe başına: yer (3 float), yön (3 float), renk (4 bayt)
  ag() {
    const { n } = this;
    const m = n - 2;
    const b = new ArrayBuffer(m * m * 28);
    const f = new Float32Array(b);
    const u = new Uint8Array(b);
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < m; i++) {
        const k = j * m + i;
        const e = (j + 1) * n + i + 1;
        const [x, y] = [this.x0 + (i + 1) * this.adim, this.y0 + (j + 1) * this.adim];
        f.set([x, y, this.h[e] / 10, ...this.yon(x, y)], k * 7);
        u.set(this.renk.subarray(e * 4, e * 4 + 4), k * 28 + 24);
      }
    }
    return f;
  }

  // Yol çizgileri; köşe başına yer, yön, tür, köşe (-1..1)
  cizgiler(cizgi) {
    const v = [];
    const d = [];
    for (let e = 0; e < cizgi.length; e += 6) {
      const [cx, cy, aci, boy, en, tur] = cizgi.slice(e, e + 6);
      const a = (aci * Math.PI) / 1800;
      const [c, s, l, w] = [Math.cos(a), Math.sin(a), boy / 20, en / 20];
      const n = v.length / 9;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, y] = [cx / 10 + c * l * i - s * w * j, cy / 10 + s * l * i + c * w * j];
        v.push(x, y, this.yukseklik(x, y) + 0.01 + (tur > 8 ? 1.5 : tur) * 0.02, ...this.yon(x, y), tur, i, j);
      }
      d.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    return [new Float32Array(v), new Uint32Array(d)];
  }
}

// Bahçe duvarları: arazinin eğimini izleyen ince kutular
function duvarEkle(g, zemin, duvar) {
  for (let e = 0; e < duvar.length; e += 6) {
    const [ax, ay, bx, by, boy, tur] = duvar.slice(e, e + 6);
    const [a, b] = [[ax / 10, ay / 10], [bx / 10, by / 10]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const n = [u[1], -u[0], 0];
    const H = boy / 10;
    const [za, zb] = [zemin.yukseklik(...a), zemin.yukseklik(...b)];
    const kay = ((ax + ay) % 97) / 10; // komşu parçanın dokusu başka yerden başlasın
    const p = (q, z, y, h) => [q[0] + n[0] * 0.1 * y, q[1] + n[1] * 0.1 * y, z + h];
    g.tohum = tur;
    for (const y of [1, -1]) {
      g.dortgen([[p(a, za, y, -0.6), kay, -0.6], [p(b, zb, y, -0.6), kay + l, -0.6], [p(b, zb, y, H), kay + l, H], [p(a, za, y, H), kay, H]], [n[0] * y, n[1] * y, 0], 0, 0, TUR.bahce, [200, 190, 170]);
    }
    g.dortgen([[p(a, za, 1.3, H), kay, H], [p(b, zb, 1.3, H), kay + l, H], [p(b, zb, -1.3, H), kay + l, H + 0.26], [p(a, za, -1.3, H), kay, H + 0.26]], [0, 0, 1], 0, 0, TUR.bahce, [200, 190, 170]);
    g.dortgen([[p(a, za, 1, -0.6), 0, 0], [p(a, za, -1, -0.6), 0.2, 0], [p(a, za, -1, H), 0.2, H], [p(a, za, 1, H), 0, H]], [-u[0], -u[1], 0], 0, 0, TUR.bahce, [200, 190, 170]);
  }
}

// Meydan bordürleri, oturma duvarları ve budanmış çalılar: [x0, y0, x1, y1, en, boy (dm)]...
function seritEkle(g, zemin, liste, tur, renk) {
  for (let e = 0; e < liste.length; e += 6) {
    const [ax, ay, bx, by, en, boy] = liste.slice(e, e + 6).map((v) => v / 10);
    const l = Math.hypot(bx - ax, by - ay);
    if (l < 0.05) continue;
    const u = [(bx - ax) / l, (by - ay) / l];
    const [w, uc] = [en / 2, en < 0.4 ? 0 : 0.05];
    const p = (s, y, z) => {
      const [x, q] = s ? [bx + u[0] * uc, by + u[1] * uc] : [ax - u[0] * uc, ay - u[1] * uc];
      return [x - u[1] * w * y, q + u[0] * w * y, zemin.yukseklik(x, q) + z];
    };
    const yuz = (k, n, uz, h) => g.dortgen(k.map((q, i) => [q, i % 3 ? uz : 0, i > 1 ? h : 0]), n, 0, 0, tur, renk);
    for (const y of [-1, 1]) yuz(y < 0 ? [p(0, y, -0.4), p(1, y, -0.4), p(1, y, boy), p(0, y, boy)] : [p(1, y, -0.4), p(0, y, -0.4), p(0, y, boy), p(1, y, boy)], [-u[1] * y, u[0] * y, 0], l, boy);
    yuz([p(0, -1, boy), p(1, -1, boy), p(1, 1, boy), p(0, 1, boy)], [0, 0, 1], l, en);
    yuz([p(0, 1, -0.4), p(0, -1, -0.4), p(0, -1, boy), p(0, 1, boy)], [-u[0], -u[1], 0], en, boy);
    yuz([p(1, -1, -0.4), p(1, 1, -0.4), p(1, 1, boy), p(1, -1, boy)], [u[0], u[1], 0], en, boy);
  }
}

// Kale, cami ve türbeler: bu karede duranlar
function anitEkle(g, { malzeme, model }, zemin) {
  for (const m of model) {
    if (Math.floor(m.o[0] / KARE) !== zemin.i || Math.floor(m.o[1] / KARE) !== zemin.j) continue;
    anitKur(g, m, malzeme, zemin.yukseklik(...m.o), ucgenle);
  }
}

const paket = (g) => ({ kose: g.b.slice(0, g.n * BOYUT), dizin: new Uint32Array(g.dizin) });

/** Karenin ağlarını kurar. ayrinti: balkon, baca, bahçe duvarı ve yol çizgileri; yalnızca yakındaki kareler için. */
export function kareyiKur(i, j, veri, anit, cephe, istek) {
  const zemin = new Zemin(i, j, veri.zemin);
  const cikti = {};
  const ana = new Orgu();
  const ince = new Orgu();
  for (const b of veri.bina) binaEkle(ana, istek.ayrinti ? ince : null, zemin, b);
  for (const b of cephe) if (b.t === `${i}_${j}`) cepheKur(ana, istek.ayrinti ? ince : null, b, ucgenle, kirmaCati);
  if (istek.ana) {
    anitEkle(ana, anit, zemin);
    cikti.ana = paket(ana);
    cikti.zemin = zemin.ag();
    let [alt, ust] = [Infinity, -Infinity];
    for (const h of zemin.h) { alt = Math.min(alt, h / 10); ust = Math.max(ust, h / 10); }
    Object.assign(cikti, { alt, ust });
    veri.agac = veri.agac.concat(veri.sira ?? []);
    const agac = new Float32Array((veri.agac.length / 3) * 4);
    for (let k = 0, e = 0; k < veri.agac.length; k += 3, e += 4) {
      const [x, y] = [veri.agac[k] / 10, veri.agac[k + 1] / 10];
      agac.set([x, y, zemin.yukseklik(x, y), veri.agac[k + 2] / 10], e);
    }
    cikti.agac = agac;
  }
  if (istek.ayrinti) {
    duvarEkle(ince, zemin, veri.duvar);
    seritEkle(ince, zemin, veri.bordur ?? [], TUR.duz, [206, 200, 188]);
    seritEkle(ince, zemin, veri.cali ?? [], TUR.cali, [62, 92, 40]);
    cikti.ince = paket(ince);
    const [kose, dizin] = zemin.cizgiler(veri.cizgi.concat(veri.sokak?.c ?? []));
    cikti.cizgi = { kose, dizin };
    if (veri.sokak) Object.assign(cikti, { esya: esyaKur(veri.sokak.e, veri.kapi ?? [], zemin), tabela: tabelaKur(veri.sokak.t, istek.yaziBoyu) });
  }
  return cikti;
}

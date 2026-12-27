// Niğde merkezinin ayrıntılı çizimi: zemin, çatı, cephe, ağaç ve güneş gölgesi.
// Büyük çatıların ve toprağın rengi, ağaçların yeri uydu verisinden; cepheler, bacalar ve çatı donanımı temsilidir.
// Veriyi araclar/merkez_detay.py ve merkez_zemin.py üretir. Kendi WebGL2 katmanlarımız olarak MapLibre içinde çalışır.
import {
  KAT, TUR, BINA_VS, BINA_FS, AGAC_VS, AGAC_FS, ZEMIN_VS, ZEMIN_FS, CIZGI_VS, CIZGI_FS, GOLGE_BINA_VS, GOLGE_AGAC_VS, GOLGE_FS,
} from './golgelendirici.js';

const CEPHE = [[236, 226, 205], [228, 212, 184], [243, 238, 228], [222, 200, 168], [214, 208, 198], [233, 205, 176],
  [226, 218, 190], [205, 190, 170], [238, 222, 196], [216, 186, 160], [210, 216, 204], [246, 232, 204]];
const CATI = [[178, 92, 64], [166, 82, 58], [188, 104, 74], [152, 80, 62], [172, 98, 78]];
const GUNES = [-0.405, -0.579, 0.707];
const FOTO_Z = 17; // 512 piksellik karede piksel başına yaklaşık 0,47 m
const KARE = 512;
const BOS = new Uint8Array(KARE * KARE * 4);
const BOYUT = 36; // bir köşenin bayt sayısı

class Orgu {
  constructor() { this.n = 0; this.kap = 1 << 18; this.b = new ArrayBuffer(this.kap * BOYUT); this.gorunum(); this.dizin = []; }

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

function binaEkle(g, [rakim, yuk, cati, on, dukkan, tohum, duz, dikler, uyduRengi]) {
  const h = [];
  for (let i = 0; i < duz.length; i += 2) h.push([duz[i] / 10, duz[i + 1] / 10]);
  const z = rakim / 10;
  const H = yuk / 10;
  const kat = Math.max(1, Math.round(H / KAT));
  const renk = CEPHE[tohum % CEPHE.length];
  const catiRenk = uyduRengi ?? (cati === 1 ? [150, 158, 164] : CATI[tohum % CATI.length]);
  const korkuluk = cati === 2 ? 0.8 : 0;
  g.tohum = tohum;
  h.forEach((a, i) => {
    const b = h[(i + 1) % h.length];
    const en = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (en < 0.05) return;
    const u = [(b[0] - a[0]) / en, (b[1] - a[1]) / en];
    const n = [u[1], -u[0], 0];
    g.dortgen([[[...a, z - 4], 0, -4], [[...b, z - 4], en, -4], [[...b, z + H + korkuluk], en, H + korkuluk], [[...a, z + H + korkuluk], 0, H + korkuluk]],
      n, en, H, i !== on ? TUR.duvar : dukkan ? TUR.dukkan : TUR.giris, renk);
    if (i !== on || kat < 3 || en < 6.4) return;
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
        const kutu = (q, m) => g.dortgen(q.map((v) => [v, 0, 5]), m, 0, 0, TUR.duz, acik);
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
  catiDonat(g, h, dikler, z + H, cati, tohum);
}

// Ağaç: gövde ve üst üste iki yumru taç; boyu 1 birim. Yaprak dokusu gölgelendiricide.
function agacOrgusu() {
  const k = [];
  const d = [];
  const N = 8;
  const halka = (r, z, renk, n, kay = 0, m = [0, 0], egri = 0) => {
    const ilk = k.length / 6;
    for (let i = 0; i < n; i++) {
      const a = ((i + kay) / n) * 2 * Math.PI;
      const q = r * (1 + egri * Math.sin(i * 2.4 + z * 19));
      k.push(m[0] + q * Math.cos(a), m[1] + q * Math.sin(a), z, ...renk);
    }
    return ilk;
  };
  const birlestir = (a, b, n) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; d.push(a + i, a + j, b + j, a + i, b + j, b + i); } };
  const kahve = [0.4, 0.31, 0.22];
  birlestir(halka(0.03, -0.2, kahve, 4), halka(0.02, 0.45, kahve, 4), 4);
  const tac = (m, olcek, z0, z1) => {
    const h = [[0.05, 0, 0.55], [0.22, 0.12, 0.66], [0.3, 0.36, 0.82], [0.27, 0.62, 0.98], [0.15, 0.88, 1.1], [0.01, 1, 1.16]]
      .map(([r, z, i], s) => halka(r * olcek, z0 + z * (z1 - z0), [0.33 * i, 0.44 * i, 0.2 * i], N, s * 0.5, m, 0.16));
    for (let i = 1; i < h.length; i++) birlestir(h[i - 1], h[i], N);
  };
  tac([0.03, 0], 1, 0.2, 1);
  tac([-0.13, 0.1], 0.66, 0.24, 0.72);
  return [new Float32Array(k), new Uint16Array(d)];
}

// Döşenebilir leke dokusu: r ve b iki ayrı yumuşak leke, g ince tane, a çatlak
function gurultuDokusu(gl) {
  const n = 256;
  let t = 7;
  const rast = () => { t = (Math.imul(t, 1103515245) + 12345) & 0x7fffffff; return t / 0x7fffffff; };
  const leke = (ilk, kat) => {
    const c = new Float32Array(n * n);
    let agirlik = 0;
    for (let k = 0, f = ilk, w = 1; k < kat; k++, f *= 2, w *= 0.55) {
      const g = Float32Array.from({ length: f * f }, rast);
      agirlik += w;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const [u, v] = [(x / n) * f, (y / n) * f];
          const [i, j] = [Math.floor(u), Math.floor(v)];
          const yum = (q) => q * q * (3 - 2 * q);
          const [a, b] = [yum(u - i), yum(v - j)];
          const [i1, j1] = [(i + 1) % f, (j + 1) % f];
          c[y * n + x] += w * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b);
        }
      }
    }
    // Karşıtlığı aç: ortalama 0,5 kalsın
    return c.map((v) => Math.min(1, Math.max(0, (v / agirlik - 0.5) * 1.9 + 0.5)));
  };
  const [a, b, c, e] = [leke(4, 6), leke(5, 6), leke(64, 2), leke(6, 4)];
  const v = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) v.set([a[i], c[i], b[i], Math.max(0, 1 - Math.abs(e[i] - 0.5) * 14)].map((q) => q * 255), i * 4);
  const d = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, d);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, v);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  suzgec(gl);
  return d;
}

function suzgec(gl, hedef = gl.TEXTURE_2D) {
  const ek = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ek) gl.texParameteri(hedef, ek.TEXTURE_MAX_ANISOTROPY_EXT, matchMedia('(pointer: coarse)').matches ? 2 : 4);
}

// Alt alta dizili doku fotoğraflarını katmanlı dokuya yükler
function dokuDizisi(gl, kareler) {
  const d = gl.createTexture();
  const n = kareler[0].width;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, d);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, kareler.length);
  kareler.forEach((k, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, k));
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  suzgec(gl, gl.TEXTURE_2D_ARRAY);
  return d;
}

function yuzeyDokusu(gl, resim) {
  const d = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, d);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, resim);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  suzgec(gl);
  return d;
}

/** Merkezin arazi ağı: yükseklik (m), renk ve yeşillik. */
class Zemin {
  constructor({ x0, y0, nx, ny, adim, olcek, cizgi, duvar }, bayt) {
    Object.assign(this, { x0, y0, nx, ny, adim, olcek, cizgi, duvar });
    this.h = new Int16Array(bayt, 0, nx * ny);
    this.renk = new Uint8Array(bayt, nx * ny * 2);
  }

  yukseklik(x, y) {
    const { nx, ny, h } = this;
    const sinir = (v, n) => Math.min(Math.max(v, 0), n - 1.001);
    const [u, v] = [sinir((x - this.x0) / this.adim, nx), sinir((y - this.y0) / this.adim, ny)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const k = j * nx + i;
    return ((h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + nx] * (1 - a) + h[k + nx + 1] * a) * b) / 10;
  }

  yon(x, y) {
    const e = this.adim;
    const [a, b] = [(this.yukseklik(x - e, y) - this.yukseklik(x + e, y)) / (2 * e), (this.yukseklik(x, y - e) - this.yukseklik(x, y + e)) / (2 * e)];
    const u = Math.hypot(a, b, 1);
    return [a / u, b / u, 1 / u];
  }

  // Köşe başına: yer (3 float), yön (3 float), renk (4 bayt)
  ag() {
    const { nx, ny } = this;
    const b = new ArrayBuffer(nx * ny * 28);
    const f = new Float32Array(b);
    const u = new Uint8Array(b);
    const d = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const [x, y] = [this.x0 + i * this.adim, this.y0 + j * this.adim];
        f.set([x, y, this.h[k] / 10, ...this.yon(x, y)], k * 7);
        u.set(this.renk.subarray(k * 4, k * 4 + 4), k * 28 + 24);
        if (i < nx - 1 && j < ny - 1) d.push(k, k + 1, k + nx + 1, k, k + nx + 1, k + nx);
      }
    }
    return [b, new Uint32Array(d)];
  }

  // Yol çizgileri; köşe başına yer, yön, tür, köşe (-1..1)
  cizgiler() {
    const v = [];
    const d = [];
    for (const [cx, cy, aci, boy, en, tur] of this.cizgi) {
      const a = (aci * Math.PI) / 180;
      const [c, s, l, w] = [Math.cos(a), Math.sin(a), boy / 20, en / 20];
      const n = v.length / 9;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, y] = [cx / 10 + c * l * i - s * w * j, cy / 10 + s * l * i + c * w * j];
        v.push(x, y, this.yukseklik(x, y) + 0.01 + tur * 0.02, ...this.yon(x, y), tur, i, j);
      }
      d.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    return [new Float32Array(v), new Uint32Array(d)];
  }
}

// Bahçe duvarları: arazinin eğimini izleyen ince kutular
function duvarEkle(g, zemin) {
  for (const [ax, ay, bx, by, boy, tur] of zemin.duvar) {
    const [a, b] = [[ax / 10, ay / 10], [bx / 10, by / 10]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const n = [u[1], -u[0], 0];
    const H = boy / 10;
    const [za, zb] = [zemin.yukseklik(...a), zemin.yukseklik(...b)];
    const kay = ((ax + ay) % 97) / 10;
    const p = (q, z, y, h) => [q[0] + n[0] * 0.1 * y, q[1] + n[1] * 0.1 * y, z + h];
    g.tohum = tur;
    for (const y of [1, -1]) {
      g.dortgen([[p(a, za, y, -0.6), kay, -0.6], [p(b, zb, y, -0.6), kay + l, -0.6], [p(b, zb, y, H), kay + l, H], [p(a, za, y, H), kay, H]], [n[0] * y, n[1] * y, 0], 0, 0, TUR.bahce, [200, 190, 170]);
    }
    g.dortgen([[p(a, za, 1.3, H), kay, H], [p(b, zb, 1.3, H), kay + l, H], [p(b, zb, -1.3, H), kay + l, H + 0.26], [p(a, za, -1.3, H), kay, H + 0.26]], [0, 0, 1], 0, 0, TUR.bahce, [200, 190, 170]);
    g.dortgen([[p(a, za, 1, -0.6), 0, 0], [p(a, za, -1, -0.6), 0.2, 0], [p(a, za, -1, H), 0.2, H], [p(a, za, 1, H), 0, H]], [-u[0], -u[1], 0], 0, 0, TUR.bahce, [200, 190, 170]);
  }
}

// Kale ve camiler MapLibre'de çizilir; burada yalnızca gölgeleri için
function anitOrgusu(ozellikler, o, kx, zemin) {
  const g = new Orgu();
  g.tohum = 0;
  for (const { geometry: { type, coordinates }, properties: { b = 0, h } } of ozellikler) {
    for (const [dis] of type === 'Polygon' ? [coordinates] : coordinates) {
      let p = dis.slice(0, -1).map(([x, y]) => [(x - o[0]) * kx, (y - o[1]) * 110950]);
      const m = p.reduce((t, q) => [t[0] + q[0] / p.length, t[1] + q[1] / p.length], [0, 0]);
      if (m[0] < zemin.x0 || m[1] < zemin.y0 || m[0] > zemin.x0 + zemin.nx * zemin.adim || m[1] > zemin.y0 + zemin.ny * zemin.adim) continue;
      if (p.reduce((t, q, i) => { const r = p[(i + 1) % p.length]; return t + q[0] * r[1] - r[0] * q[1]; }, 0) < 0) p = p.reverse();
      const z = zemin.yukseklik(...m);
      p.forEach((q, i) => {
        const r = p[(i + 1) % p.length];
        g.dortgen([[[...q, z + b], 0, 0], [[...r, z + b], 0, 0], [[...r, z + h], 0, 0], [[...q, z + h], 0, 0]], [0, 0, 1], 0, 0, 0, [0, 0, 0]);
      });
      const ilk = p.map((q) => g.kose([...q, z + h], [0, 0, 1], 0, 0, 0, 0, 0, [0, 0, 0]));
      for (const i of ucgenle(p)) g.dizin.push(ilk[i]);
    }
  }
  return g;
}

// Uydu fotoğrafının kamera çevresindeki parçası. Kareler halka gibi yeniden kullanılır: harita kaydıkça
// yalnızca yeni görünen kareler indirilir.
class Foto {
  constructor(gl, adet, yenile) {
    Object.assign(this, { gl, adet, yenile, yerler: new Map(), kuyruk: [], url: '' });
    this.doku = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.doku);
    const boy = adet * KARE;
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(boy)) + 1, gl.RGBA8, boy, boy);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ek = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ek) gl.texParameteri(gl.TEXTURE_2D, ek.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  // Çizim sırasında çağrılır; dönen değer pencerenin sol üst karesi
  guncelle(url, x, y) {
    const { gl, adet } = this;
    if (url !== this.url) { this.url = url; this.yerler.clear(); this.kuyruk = []; }
    const kose = [Math.round(x - adet / 2), Math.round(y - adet / 2)];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.doku);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    let degisti = false;
    for (let i = 0; i < adet; i++) {
      for (let j = 0; j < adet; j++) {
        const [kx, ky] = [kose[0] + i, kose[1] + j];
        const yer = `${kx % adet},${ky % adet}`;
        const kare = `${kx},${ky}`;
        if (this.yerler.get(yer) === kare) continue;
        this.yerler.set(yer, kare);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (kx % adet) * KARE, (ky % adet) * KARE, KARE, KARE, gl.RGBA, gl.UNSIGNED_BYTE, BOS);
        degisti = true;
        this.indir(url, kx, ky, yer, kare);
      }
    }
    for (const { resim, kx, ky, yer, kare } of this.kuyruk.splice(0, 6)) {
      if (this.yerler.get(yer) === kare) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (kx % adet) * KARE, (ky % adet) * KARE, gl.RGBA, gl.UNSIGNED_BYTE, resim);
        degisti = true;
      }
      resim.close();
    }
    if (degisti) gl.generateMipmap(gl.TEXTURE_2D);
    if (this.kuyruk.length) this.yenile();
    return kose;
  }

  async indir(url, kx, ky, yer, kare) {
    try {
      const y = await fetch(url.replace('{z}', FOTO_Z).replace('{x}', kx).replace('{y}', ky));
      if (!y.ok) return; // çatı modeldeki rengiyle kalır
      const resim = await createImageBitmap(await y.blob(), { resizeWidth: KARE, resizeHeight: KARE });
      if (this.url !== url || this.yerler.get(yer) !== kare) { resim.close(); return; }
      this.kuyruk.push({ resim, kx, ky, yer, kare });
      this.yenile();
    } catch { /* bağlantı yok: çatı modeldeki rengiyle kalır */ }
  }
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [tur, kod] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(tur);
    gl.shaderSource(s, kod);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = { p };
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return u;
}

function tampon(gl, hedef, veri) {
  const b = gl.createBuffer();
  gl.bindBuffer(hedef, b);
  gl.bufferData(hedef, veri, gl.STATIC_DRAW);
}

/**
 * Merkezin iki katmanı: [zemin, yapılar]. Zemin önce çizilir ve derinliğe yazmaz; yapılar arazinin derinliğine göre çizilir.
 * veri: merkez.json, zemin: Zemin, yuzey: üç resim, dokular: kare resimler, anit: anitlar.geojson özellikleri
 * durum(): { gece, gorunur, zemin, pus: [r,g,b], foto: karo adresi ya da '' } — her karede okunur.
 */
export function merkezKatmanlari({ veri, zeminBilgi, zeminBayt, yuzey, dokular, anit }, durum) {
  const [lon, lat] = veri.o;
  const cos = Math.cos((lat * Math.PI) / 180);
  const zemin = new Zemin(zeminBilgi, zeminBayt);
  // Metreden Mercator birimine; merkez çevresinde doğrusal
  const birim = 1 / (111320 * cos * 360);
  const mx = (lon + 180) / 360;
  const my = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
  const sy = -1 / (110950 * 360 * cos);
  const kareSayisi = 2 ** FOTO_Z;
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  const G = {}; // ekran kartı nesneleri
  let harita;
  let kare; // bu karenin ortak değerleri
  let golgeYeri; // gölge haritasının son çizildiği yer

  function kaynaklar(m, gl) {
    if (G.gl === gl) return;
    Object.assign(G, { gl });
    golgeYeri = undefined;
    harita = m;
    // Telefonda daha küçük pencere: belleği korur
    const kareler = Math.min(dokunmatik ? 5 : 8, Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / KARE));
    G.fotoYap = () => (G.foto ??= new Foto(gl, kareler, () => m.triggerRepaint()));
    for (const [ad, vs, fs] of [['bina', BINA_VS, BINA_FS], ['agac', AGAC_VS, AGAC_FS], ['zemin', ZEMIN_VS, ZEMIN_FS],
      ['cizgi', CIZGI_VS, CIZGI_FS], ['golgeBina', GOLGE_BINA_VS, GOLGE_FS], ['golgeAgac', GOLGE_AGAC_VS, GOLGE_FS]]) G[ad] = program(gl, vs, dokunmatik ? fs.replace('YUMUSAK 1', 'YUMUSAK 0').replace('UCUZ 0', 'UCUZ 1') : fs); // telefonda gölge kenarı ve dokular daha ucuz

    const orgu = (kose, dizin, adim, alanlar) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      tampon(gl, gl.ARRAY_BUFFER, kose);
      tampon(gl, gl.ELEMENT_ARRAY_BUFFER, dizin);
      alanlar.forEach(([n, t, o, k], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, o, adim, k); });
      return { vao, adet: dizin.length };
    };
    const BINA_ALAN = [[3, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 12], [4, gl.BYTE, true, 20], [2, gl.UNSIGNED_SHORT, false, 24],
      [4, gl.UNSIGNED_BYTE, false, 28], [1, gl.UNSIGNED_BYTE, false, 32]];
    const g = new Orgu();
    for (const b of veri.bina) binaEkle(g, b);
    duvarEkle(g, zemin);
    G.binaO = orgu(new Uint8Array(g.b, 0, g.n * BOYUT), new Uint32Array(g.dizin), BOYUT, BINA_ALAN);
    const a = anitOrgusu(anit, veri.o, 111320 * cos, zemin);
    G.anitO = orgu(new Uint8Array(a.b, 0, a.n * BOYUT), new Uint32Array(a.dizin), BOYUT, BINA_ALAN.slice(0, 1));
    const [ag, agDizin] = zemin.ag();
    G.zeminO = orgu(ag, agDizin, 28, [[3, gl.FLOAT, false, 0], [4, gl.UNSIGNED_BYTE, true, 24], [3, gl.FLOAT, false, 12]]);
    const [c, cDizin] = zemin.cizgiler();
    G.cizgiO = orgu(c, cDizin, 36, [[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12], [1, gl.FLOAT, false, 24], [2, gl.FLOAT, false, 28]]);
    G.agacO = orgu(...agacOrgusu(), 24, [[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12]]);
    tampon(gl, gl.ARRAY_BUFFER, new Float32Array(veri.agac.flat()).map((v) => v / 10));
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);

    gl.activeTexture(gl.TEXTURE0);
    G.gurultuD = gurultuDokusu(gl);
    G.yuzeyD = yuzey.map((r) => yuzeyDokusu(gl, r));
    G.dokuD = dokuDizisi(gl, dokular);
    G.golgeBoy = dokunmatik ? 1536 : 2048;
    G.golgeD = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, G.golgeD);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, G.golgeBoy, G.golgeBoy);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindTexture(gl.TEXTURE_2D, null);
    G.golgeF = gl.createFramebuffer();
    const onceki = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.golgeF);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, G.golgeD, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, onceki);
  }

  // Matris, kamera ve bakılan nokta; matrisi 64 bit çarp: ekran kartında 32 bit ile binalar titrerdi
  function hazirla(args) {
    const m = args.defaultProjectionData.mainMatrix;
    const r = new Array(16);
    const { lng, lat: enlem } = harita.getCenter();
    // Yükseklik MapLibre'nin dünya yarıçapıyla ve ekran ortasının enlemiyle ölçeklenir; yoksa yapılar 1-2 m gömülür
    const dikey = 1 / (2 * Math.PI * 6371008.8 * Math.cos((enlem * Math.PI) / 180));
    for (let i = 0; i < 4; i++) {
      r[i] = m[i] * birim;
      r[4 + i] = m[4 + i] * sy;
      r[8 + i] = m[8 + i] * dikey;
      r[12 + i] = m[i] * mx + m[4 + i] * my + m[12 + i];
    }
    // Kamera: ekran x, y ve derinliğin (w) sıfırlandığı nokta
    const [a, b, c] = [0, 1, 3].map((i) => [r[i], r[4 + i], r[8 + i], -r[12 + i]]);
    const det = (p, q, s) => p[0] * (q[1] * s[2] - q[2] * s[1]) - p[1] * (q[0] * s[2] - q[2] * s[0]) + p[2] * (q[0] * s[1] - q[1] * s[0]);
    const D = det(a, b, c);
    const goz = [0, 1, 2].map((k) => { const y = (s) => s.slice(0, 3).map((v, i) => (i === k ? s[3] : v)); return det(y(a), y(b), y(c)) / D; });
    const cx = (lng + 180) / 360;
    const cy = (1 - Math.asinh(Math.tan((enlem * Math.PI) / 180)) / Math.PI) / 2;
    const orta = [(cx - mx) / birim, (cy - my) / sy];
    orta.push(zemin.yukseklik(...orta));
    const wBirim = Math.hypot(c[0], c[1], c[2]);
    const A = (r[2] * c[0] + r[6] * c[1] + r[10] * c[2]) / (wBirim * wBirim);
    kare = {
      r: new Float32Array(r), goz, orta, cx, cy, wBirim, A, B: r[14] - A * r[15],
      uzak: Math.max(r[3] * orta[0] + r[7] * orta[1] + r[11] * orta[2] + r[15], 1e-6),
      metre: Math.hypot(...goz.map((v, i) => v - orta[i])), ...durum(), z: harita.getZoom(),
    };
    return kare;
  }

  // Güneşten bakan derinlik resmi; yalnızca bakılan yer yeterince değişince yeniden çizilir
  function golgeCiz(gl) {
    const { orta, goz, metre } = kare;
    const basamak = Math.round(Math.log(Math.min(Math.max(metre * 1.15, 110), 1000)) / Math.log(1.35));
    const R = 1.35 ** basamak;
    // Ekranın üst yarısı daha uzağı gösterir: pencereyi ileri kaydır
    const d = [orta[0] - goz[0], orta[1] - goz[1]];
    const b = Math.hypot(...d) || 1;
    const m = [orta[0] + (d[0] / b) * R * 0.45, orta[1] + (d[1] / b) * R * 0.45, orta[2]];
    if (golgeYeri && golgeYeri.basamak === basamak && Math.hypot(m[0] - golgeYeri.m[0], m[1] - golgeYeri.m[1]) < R * 0.12) return;
    const sag = [-GUNES[1], GUNES[0], 0].map((v) => v / Math.hypot(GUNES[0], GUNES[1]));
    const ust = [GUNES[1] * sag[2] - GUNES[2] * sag[1], GUNES[2] * sag[0] - GUNES[0] * sag[2], GUNES[0] * sag[1] - GUNES[1] * sag[0]];
    const ic = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const adim = (2 * R) / G.golgeBoy;
    const oturt = (v) => Math.round(v / adim) * adim; // kaydırırken gölge kenarı titremesin
    const Z = R + 220;
    const [s, u, g] = [oturt(ic(sag, m)), oturt(ic(ust, m)), ic(GUNES, m)];
    golgeYeri = { basamak, m, adim, M: new Float32Array([
      sag[0] / (2 * R), ust[0] / (2 * R), -GUNES[0] / (2 * Z), 0, sag[1] / (2 * R), ust[1] / (2 * R), -GUNES[1] / (2 * Z), 0,
      sag[2] / (2 * R), ust[2] / (2 * R), -GUNES[2] / (2 * Z), 0, 0.5 - s / (2 * R), 0.5 - u / (2 * R), 0.5 + g / (2 * Z), 1]) };
    const onceki = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const ekran = gl.getParameter(gl.VIEWPORT);
    const aralik = gl.getParameter(gl.DEPTH_RANGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.golgeF);
    gl.viewport(0, 0, G.golgeBoy, G.golgeBoy);
    gl.depthRange(0, 1);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.useProgram(G.golgeBina.p);
    gl.uniformMatrix4fv(G.golgeBina.golgeM, false, golgeYeri.M);
    for (const o of [G.binaO, G.anitO]) { gl.bindVertexArray(o.vao); gl.drawElements(gl.TRIANGLES, o.adet, gl.UNSIGNED_INT, 0); }
    gl.useProgram(G.golgeAgac.p);
    gl.uniformMatrix4fv(G.golgeAgac.golgeM, false, golgeYeri.M);
    gl.bindVertexArray(G.agacO.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, G.agacO.adet, gl.UNSIGNED_SHORT, 0, veri.agac.length);
    gl.bindVertexArray(null);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, onceki);
    gl.viewport(...ekran);
    gl.depthRange(...aralik);
  }

  function kur(gl, p) {
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.matris, false, kare.r);
    gl.uniform1f(p.gece, kare.gece ? 1 : 0);
    gl.uniform4f(p.pus, ...kare.pus, kare.uzak);
    gl.uniform3f(p.goz, ...kare.goz);
    gl.uniformMatrix4fv(p.golgeM, false, golgeYeri.M);
    gl.uniform1f(p.golgeAdim, golgeYeri.adim);
    gl.uniform1i(p.golge, 1);
    gl.uniform1i(p.gurultu, 2);
    if (p.derin) gl.uniform4f(p.derin, kare.A, kare.B, kare.wBirim, Math.min(1, (kare.z - 15) * 3));
    gl.uniform1i(p.dokular, 6);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, G.dokuD);
    [[1, G.golgeD], [2, G.gurultuD]].forEach(([i, d]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, d); });
  }
  const gizliMi = () => !kare || !kare.gorunur || kare.z < 15;

  const zeminKatmani = {
    id: 'merkez-zemin', type: 'custom', renderingMode: '3d',
    onAdd: kaynaklar,
    prerender(gl, args) {
      hazirla(args);
      if (!gizliMi()) golgeCiz(gl);
    },
    render(gl) {
      if (gizliMi() || !kare.zemin || !golgeYeri) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      kur(gl, G.zemin);
      G.yuzeyD.forEach((d, i) => { gl.activeTexture(gl.TEXTURE3 + i); gl.bindTexture(gl.TEXTURE_2D, d); gl.uniform1i(G.zemin[`yuzey${i + 1}`], 3 + i); });
      gl.uniform4f(G.zemin.alan, zemin.x0, zemin.y0, (zemin.nx - 1) * zemin.adim, (zemin.ny - 1) * zemin.adim);
      gl.uniform3f(G.zemin.olcek, ...zemin.olcek);
      gl.bindVertexArray(G.zeminO.vao);
      gl.drawElements(gl.TRIANGLES, G.zeminO.adet, gl.UNSIGNED_INT, 0);
      if (kare.z >= 16) {
        kur(gl, G.cizgi);
        gl.bindVertexArray(G.cizgiO.vao);
        gl.drawElements(gl.TRIANGLES, G.cizgiO.adet, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    },
  };

  const yapiKatmani = {
    id: 'merkez', type: 'custom', renderingMode: '3d',
    onAdd: kaynaklar,
    render(gl) {
      if (gizliMi() || !golgeYeri) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.disable(gl.STENCIL_TEST);
      let pencere = [0, 0, 0];
      let fotoYer = [0, 0, 0, 0];
      if (kare.foto) {
        // Pencereyi bakılan yöne kaydır: ekranın üstü daha uzağı gösterir
        const f = G.fotoYap();
        const yon = (harita.getBearing() * Math.PI) / 180;
        const ileri = Math.sin((harita.getPitch() * Math.PI) / 180) * f.adet * 0.22;
        const kose = f.guncelle(kare.foto, kare.cx * kareSayisi + Math.sin(yon) * ileri, kare.cy * kareSayisi - Math.cos(yon) * ileri);
        // Büyük kare numaraları ekran kartında yuvarlanır: halka boyunun katını çıkar
        const taban = kose.map((v) => v - (v % f.adet));
        fotoYer = [mx * kareSayisi - taban[0], my * kareSayisi - taban[1], birim * kareSayisi, sy * kareSayisi];
        pencere = [kose[0] - taban[0], kose[1] - taban[1], f.adet];
      }
      kur(gl, G.bina);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, G.foto?.doku ?? G.gurultuD);
      gl.uniform1i(G.bina.foto, 0);
      gl.uniform4f(G.bina.fotoYer, ...fotoYer);
      gl.uniform3f(G.bina.fotoPencere, ...pencere);
      gl.bindVertexArray(G.binaO.vao);
      gl.drawElements(gl.TRIANGLES, G.binaO.adet, gl.UNSIGNED_INT, 0);
      if (kare.z >= 15.4) {
        kur(gl, G.agac);
        gl.bindVertexArray(G.agacO.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, G.agacO.adet, gl.UNSIGNED_SHORT, 0, veri.agac.length);
      }
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
  return [zeminKatmani, yapiKatmani];
}

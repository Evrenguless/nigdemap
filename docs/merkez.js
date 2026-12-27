// Niğde merkezinin ayrıntılı çizimi: çatı, pencere, balkon ve ağaçlar.
// Büyük çatıların rengi ve ağaçların yeri uydu verisinden; cepheler temsilidir.
// Veriyi araclar/merkez_detay.py üretir. Kendi WebGL2 katmanımız olarak MapLibre içinde çalışır.

const KAT = 3.2;
const CEPHE = [[236, 226, 205], [228, 212, 184], [243, 238, 228], [222, 200, 168], [214, 208, 198], [233, 205, 176],
  [226, 218, 190], [205, 190, 170], [238, 222, 196], [216, 186, 160], [210, 216, 204], [246, 232, 204]];
const CATI = [[178, 92, 64], [166, 82, 58], [188, 104, 74], [152, 80, 62], [172, 98, 78]];
const TUR = { duvar: 0, dukkan: 1, kiremit: 2, sac: 3, dam: 4, duz: 5 };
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
      n, en, H, dukkan && i === on ? TUR.dukkan : TUR.duvar, renk);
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
}

// Az üçgenli ağaç: gövde ve iki parça taç; boyu 1 birim
function agacOrgusu() {
  const k = [];
  const d = [];
  const halka = (r, z, renk, n = 6, kay = 0) => {
    const ilk = k.length / 6;
    for (let i = 0; i < n; i++) { const a = ((i + kay) / n) * 2 * Math.PI; k.push(r * Math.cos(a), r * Math.sin(a), z, ...renk); }
    return ilk;
  };
  const birlestir = (a, b, n = 6) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; d.push(a + i, a + j, b + j, a + i, b + j, b + i); } };
  const kahve = [0.4, 0.31, 0.22];
  birlestir(halka(0.03, -0.2, kahve, 4), halka(0.022, 0.42, kahve, 4), 4);
  const h = [[0.05, 0.24, 0.62], [0.27, 0.38, 0.72], [0.31, 0.58, 0.9], [0.2, 0.82, 1.06], [0.02, 1, 1.18]]
    .map(([r, z, i], s) => halka(r, z, [0.38 * i, 0.5 * i, 0.26 * i], 6, s * 0.5));
  for (let i = 1; i < h.length; i++) birlestir(h[i - 1], h[i]);
  return [new Float32Array(k), new Uint16Array(d)];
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

const ISIK = `
const vec3 GUNES = vec3(-0.405, -0.579, 0.707);
vec3 aydinlat(vec3 c, vec3 n) {
  float g = max(dot(n, GUNES), 0.0);
  vec3 gunduz = c * (vec3(0.56, 0.60, 0.68) * (0.80 + 0.20 * n.z) + vec3(0.56, 0.51, 0.42) * g);
  vec3 geceC = c * vec3(0.20, 0.23, 0.36) * (0.75 + 0.35 * g);
  return mix(gunduz, geceC, gece);
}
uniform vec4 pus; // renk, kameranın baktığı noktaya uzaklık
vec3 puslu(vec3 c, float w) { return mix(c, pus.rgb, 0.75 * smoothstep(2.0, 14.0, w / pus.a)); }`;

const BINA_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 yer; layout(location=1) in vec2 uv; layout(location=2) in vec4 yon;
layout(location=3) in vec2 olcu; layout(location=4) in vec4 renk; layout(location=5) in float tohum;
uniform mat4 matris;
out vec2 vUv; out vec3 vRenk; out vec3 vYon; flat out vec2 vOlcu; flat out float vTur; flat out float vTohum;
out vec2 vYer; out float vW;
void main() {
  vYer = yer.xy;
  vUv = uv; vYon = yon.xyz; vOlcu = olcu * 0.1; vRenk = renk.rgb / 255.0; vTur = renk.a; vTohum = tohum;
  gl_Position = matris * vec4(yer, 1.0);
  vW = gl_Position.w;
}`;

const BINA_FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vRenk; in vec3 vYon; flat in vec2 vOlcu; flat in float vTur; flat in float vTohum;
in vec2 vYer; in float vW;
uniform float gece;
uniform sampler2D foto; uniform vec4 fotoYer; uniform vec3 fotoPencere; // pencere: köşe ve kare sayısı (0 = foto yok)
out vec4 cikti;
${ISIK}
float rast(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vTohum * 3.7) * 43758.5453); }
// Kenarları ekran çözünürlüğüne göre yumuşatılmış dikdörtgen
float kutu(vec2 p, vec2 a, vec2 b, vec2 e) {
  vec2 k = smoothstep(a - e, a + e, p) * (1.0 - smoothstep(b - e, b + e, p));
  return k.x * k.y;
}
void main() {
  vec3 n = normalize(vYon);
  vec3 c = vRenk;
  vec3 parlak = vec3(0.0);
  vec2 e = max(fwidth(vUv), vec2(1e-4));
  if (vTur < 1.5) {
    float en = vOlcu.x, H = vOlcu.y;
    float kat = max(1.0, floor(H / ${KAT.toFixed(1)} + 0.5));
    float kh = H / kat;
    float v = vUv.y;
    c *= mix(0.80, 1.0, smoothstep(-0.2, 3.5, v));
    if (en > 2.4 && v > 0.0 && v < H) {
      float adet = max(1.0, floor(en / ${KAT.toFixed(1)}));
      float cw = en / adet;
      vec2 hucre = vec2(floor(vUv.x / cw), floor(v / kh));
      vec2 f = vec2(vUv.x - hucre.x * cw, v - hucre.y * kh);
      float s = rast(hucre);
      bool vitrin = vTur > 0.5 && hucre.y < 0.5;
      float w = min(1.5, cw * 0.52);
      vec2 a = vec2((cw - w) * 0.5, 0.95), b = vec2((cw + w) * 0.5, min(2.45, kh - 0.35));
      if (vitrin) { a = vec2(0.22, 0.25); b = vec2(cw - 0.22, min(2.35, kh - 0.6)); }
      c = mix(c, c * 0.86, (1.0 - smoothstep(0.06, 0.06 + e.y, abs(f.y - 0.08))) * step(0.5, hucre.y));
      c = mix(c, vec3(0.93, 0.92, 0.89), kutu(f, a - 0.11, b + 0.11, e));
      vec3 cam = mix(vec3(0.20, 0.25, 0.30), vec3(0.50, 0.58, 0.64), clamp((f.y - a.y) / 1.6 * 0.6 + s * 0.4, 0.0, 1.0));
      if (!vitrin && s > 0.55) cam = mix(cam, vec3(0.84, 0.80, 0.73), 0.55); // perde
      float ic = kutu(f, a, b, e);
      ic *= 1.0 - (vitrin ? 0.0 : 0.8) * (1.0 - smoothstep(0.03, 0.03 + e.x, abs(f.x - cw * 0.5)));
      c = mix(c, cam, ic);
      if (vitrin) { // tabela
        vec3 t = 0.35 + 0.4 * cos(6.283 * (rast(vec2(floor(hucre.x / 2.0), 9.0)) + vec3(0.0, 0.33, 0.6)));
        float ta = kutu(f, vec2(-1.0, kh - 0.52), vec2(cw + 1.0, kh - 0.06), e);
        c = mix(c, t, ta);
        parlak += t * ta * 0.55;
      }
      float yanik = vitrin ? step(0.45, s) : step(0.62, rast(hucre + 31.0));
      parlak += vec3(1.0, 0.74, 0.40) * ic * yanik * (0.55 + 0.45 * s);
    }
  } else if (vTur < 2.5) {
    float yakin = 1.0 - smoothstep(0.08, 0.3, max(e.x, e.y));
    float oluk = sin(vUv.x * 6.283 / 0.28) * 0.5 + 0.5;
    float sira = fract(vUv.y / 0.38);
    c *= 1.0 - yakin * (0.20 * oluk + 0.16 * smoothstep(0.82, 1.0, sira));
    c *= 0.93 + 0.14 * rast(floor(vUv / vec2(1.7, 1.1)));
  } else if (vTur < 3.5) {
    c *= 1.0 - 0.18 * (1.0 - smoothstep(0.04, 0.04 + e.x, abs(fract(vUv.x / 0.9) - 0.5)));
  } else if (vTur < 4.5) {
    c *= 0.92 + 0.12 * rast(floor(vUv / 2.3));
  }
  vec3 son = aydinlat(c, n) + parlak * gece;
  if (vTur > 1.5 && vTur < 4.5 && fotoPencere.z > 0.0) {
    vec2 t = fotoYer.xy + vYer * fotoYer.zw;
    vec4 f = texture(foto, t / fotoPencere.z);
    vec2 d = t - fotoPencere.xy;
    float icinde = step(0.0, min(d.x, d.y)) * step(max(d.x, d.y), fotoPencere.z);
    // Fotoğrafta ışık zaten var: eğime göre yalnızca hafif ton farkı ekle
    vec3 fc = f.rgb * (0.92 + 0.22 * dot(n, GUNES)) * mix(vec3(1.0), vec3(0.24, 0.27, 0.40), gece);
    son = mix(son, fc, f.a * icinde * 0.9);
  }
  cikti = vec4(puslu(son, vW), 1.0);
}`;

const AGAC_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 yer; layout(location=1) in vec3 renk; layout(location=2) in vec4 agac;
uniform mat4 matris;
out vec3 vRenk; out vec3 vYon; out float vW;
void main() {
  float s = fract(agac.x * 0.37 + agac.y * 0.73);
  float a = s * 6.283;
  vec2 d = mat2(cos(a), sin(a), -sin(a), cos(a)) * yer.xy * (0.8 + 0.5 * s);
  vRenk = renk * mix(vec3(0.62, 0.72, 0.66), vec3(0.95, 0.88, 0.78), s);
  vYon = normalize(vec3(d * 1.6, yer.z - 0.45) + 1e-4);
  gl_Position = matris * vec4(agac.xyz + vec3(d, yer.z) * agac.w, 1.0);
  vW = gl_Position.w;
}`;
const AGAC_FS = `#version 300 es
precision highp float;
in vec3 vRenk; in vec3 vYon; in float vW;
uniform float gece;
out vec4 cikti;
${ISIK}
void main() { cikti = vec4(puslu(aydinlat(vRenk, normalize(vYon)), vW), 1.0); }`;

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
  for (const ad of ['matris', 'gece', 'pus', 'foto', 'fotoYer', 'fotoPencere']) u[ad] = gl.getUniformLocation(p, ad);
  return u;
}

function tampon(gl, hedef, veri) {
  const b = gl.createBuffer();
  gl.bindBuffer(hedef, b);
  gl.bufferData(hedef, veri, gl.STATIC_DRAW);
}

/** durum(): { gece, gorunur, pus: [r,g,b], foto: karo adresi ya da '' } — her karede okunur. */
export function merkezKatmani(veri, durum) {
  const [lon, lat] = veri.o;
  const cos = Math.cos((lat * Math.PI) / 180);
  // Metreden Mercator birimine; merkez çevresinde doğrusal
  const birim = 1 / (111320 * cos * 360);
  const mx = (lon + 180) / 360;
  const my = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
  const sy = -1 / (110950 * 360 * cos);
  let bina;
  let agac;
  let harita;
  let binaVao;
  let agacVao;
  let adet;
  let agacAdet;
  let foto;
  const kareSayisi = 2 ** FOTO_Z;

  return {
    id: 'merkez', type: 'custom', renderingMode: '3d',
    onAdd(m, gl) {
      harita = m;
      // Telefonda daha küçük pencere: belleği korur
      const kareler = Math.min(matchMedia('(pointer: coarse)').matches ? 5 : 8, Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / KARE));
      foto = new Foto(gl, kareler, () => m.triggerRepaint());
      bina = program(gl, BINA_VS, BINA_FS);
      agac = program(gl, AGAC_VS, AGAC_FS);
      const g = new Orgu();
      for (const b of veri.bina) binaEkle(g, b);
      adet = g.dizin.length;
      binaVao = gl.createVertexArray();
      gl.bindVertexArray(binaVao);
      tampon(gl, gl.ARRAY_BUFFER, new Uint8Array(g.b, 0, g.n * BOYUT));
      tampon(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.dizin));
      [[3, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 12], [4, gl.BYTE, true, 20], [2, gl.UNSIGNED_SHORT, false, 24],
        [4, gl.UNSIGNED_BYTE, false, 28], [1, gl.UNSIGNED_BYTE, false, 32]].forEach(([n, t, o, k], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, t, o, BOYUT, k);
      });
      const [k, d] = agacOrgusu();
      agacAdet = d.length;
      agacVao = gl.createVertexArray();
      gl.bindVertexArray(agacVao);
      tampon(gl, gl.ARRAY_BUFFER, k);
      tampon(gl, gl.ELEMENT_ARRAY_BUFFER, d);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
      tampon(gl, gl.ARRAY_BUFFER, new Float32Array(veri.agac.flat()).map((v) => v / 10));
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
      gl.vertexAttribDivisor(2, 1);
      gl.bindVertexArray(null);
    },
    render(gl, args) {
      const { gece, gorunur, pus, foto: adres } = durum();
      const z = harita.getZoom();
      if (!gorunur || z < 15) return;
      // Matrisi 64 bit çarp: ekran kartında 32 bit ile binalar titrerdi
      const m = args.defaultProjectionData.mainMatrix;
      const r = new Float32Array(16);
      for (let i = 0; i < 4; i++) {
        r[i] = m[i] * birim;
        r[4 + i] = m[4 + i] * sy;
        r[8 + i] = m[8 + i] * birim;
        r[12 + i] = m[i] * mx + m[4 + i] * my + m[12 + i];
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.disable(gl.STENCIL_TEST);
      const { lng, lat: enlem } = harita.getCenter();
      const [cx, cy] = [(lng + 180) / 360, (1 - Math.asinh(Math.tan((enlem * Math.PI) / 180)) / Math.PI) / 2];
      const uzak = Math.max(m[3] * cx + m[7] * cy + m[15], 1e-6);
      // Pencereyi bakılan yöne kaydır: ekranın üstü daha uzağı gösterir
      const yon = (harita.getBearing() * Math.PI) / 180;
      const ileri = Math.sin((harita.getPitch() * Math.PI) / 180) * foto.adet * 0.22;
      const kose = adres ? foto.guncelle(adres, cx * kareSayisi + Math.sin(yon) * ileri, cy * kareSayisi - Math.cos(yon) * ileri) : [0, 0];
      const kur = (p) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.matris, false, r); gl.uniform1f(p.gece, gece ? 1 : 0); gl.uniform4f(p.pus, ...pus, uzak); };
      kur(bina);
      // Büyük kare numaraları ekran kartında yuvarlanır: halka boyunun katını çıkar
      const n = foto.adet;
      const taban = kose.map((v) => v - (v % n));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, foto.doku);
      gl.uniform1i(bina.foto, 0);
      gl.uniform4f(bina.fotoYer, mx * kareSayisi - taban[0], my * kareSayisi - taban[1], birim * kareSayisi, sy * kareSayisi);
      gl.uniform3f(bina.fotoPencere, kose[0] - taban[0], kose[1] - taban[1], adres ? n : 0);
      gl.bindVertexArray(binaVao);
      gl.drawElements(gl.TRIANGLES, adet, gl.UNSIGNED_INT, 0);
      if (z >= 15.4) {
        kur(agac);
        gl.bindVertexArray(agacVao);
        gl.drawElementsInstanced(gl.TRIANGLES, agacAdet, gl.UNSIGNED_SHORT, 0, veri.agac.length);
      }
      gl.bindVertexArray(null);
    },
  };
}

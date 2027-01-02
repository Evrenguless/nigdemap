// Niğde ve Bor'un ayrıntılı çizimi: zemin, bina, ağaç ve güneş gölgesi. Kendi WebGL2 katmanlarımız olarak MapLibre içinde çalışır.
// Şehir 1 km'lik karelere bölünmüştür; yalnızca bakılan yerin çevresi arka planda (docs/isci.js) yüklenir, uzaklaşınca bellekten atılır.
import {
  BINA_VS, BINA_FS, AGAC_VS, AGAC_FS, ZEMIN_VS, ZEMIN_FS, CIZGI_VS, CIZGI_FS, GOLGE_BINA_VS, GOLGE_AGAC_VS, GOLGE_FS,
  ESYA_VS, GOLGE_ESYA_VS, TABELA_VS, TABELA_FS, ARABA_VS, ARABA_FS, LEKE_VS, LEKE_FS, INSAN_VS, INSAN_FS, ISARET_VS, ISARET_FS, IZ_VS, IZ_FS, TOZ_VS, TOZ_FS, YAGMUR_VS, YAGMUR_FS,
} from './golgelendirici.js';
import { BOYUT, KARE } from './orgu.js';
import { ESYA_ALAN, esyaOrguleri } from './sokak.js';
import { BOLUM_ALAN } from './bolum.js';
import { esyaModeli } from './esya3d.js';
import { insanModeli, INSAN_ALAN } from './insan.js';
import { dikmeAgi } from './isik.js';
import { arabaModelleri, DIREKSIYON, MODEL_ALAN } from './arabamodel.js';

const GUNES = [-0.405, -0.579, 0.707];
const FOTO_Z = 17; // 512 piksellik karede piksel başına yaklaşık 0,47 m
const FOTO_KARE = 512;
const BOS = new Uint8Array(FOTO_KARE * FOTO_KARE * 4);
const ENAZ_YAKINLIK = 15; // bundan uzakta sade kutular görünür

const YUZEY_PAY = 4; // m; kare dokularının dışarı taşan kenarı, araclar/sehir_zemin.py ile aynı
const YUZEY_BIRIM = [3, 4, 5, 7]; // doku birimleri

// Ağaç: gövde ve üst üste iki yumru taç; boyu 1 birim. Yaprak dokusu gölgelendiricide.
// sade: uzaktaki kareler için az yüzlü hâli
function agacOrgusu(sade) {
  const k = [];
  const d = [];
  const N = sade ? 5 : 8;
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
  if (!sade) birlestir(halka(0.03, -0.2, kahve, 4), halka(0.02, 0.45, kahve, 4), 4);
  const tac = (m, olcek, z0, z1) => {
    const halkalar = [[0.05, 0, 0.55], [0.22, 0.12, 0.66], [0.3, 0.36, 0.82], [0.27, 0.62, 0.98], [0.15, 0.88, 1.1], [0.01, 1, 1.16]];
    const h = halkalar.filter((_, s) => !sade || s % 2 || s === 0).map(([r, z, i], s) => halka(r * olcek, z0 + z * (z1 - z0), [0.33 * i, 0.44 * i, 0.2 * i], N, s * 0.5, m, 0.16));
    for (let i = 1; i < h.length; i++) birlestir(h[i - 1], h[i], N);
  };
  tac([0.03, 0], 1, 0.2, 1);
  if (!sade) tac([-0.13, 0.1], 0.66, 0.24, 0.72);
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

// kanal: 2 ya da 3; 1 m'lik haritalarda iki kanal yeter, bellek yarıya iner
function yuzeyDokusu(gl, resim, kanal) {
  const d = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, d);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, kanal === 2 ? gl.RG8 : gl.RGB8, kanal === 2 ? gl.RG : gl.RGB, gl.UNSIGNED_BYTE, resim);
  resim.close();
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  suzgec(gl);
  return d;
}

// Uydu fotoğrafının kamera çevresindeki parçası. Kareler halka gibi yeniden kullanılır: harita kaydıkça
// yalnızca yeni görünen kareler indirilir.
class Foto {
  constructor(gl, adet, yenile) {
    Object.assign(this, { gl, adet, yenile, yerler: new Map(), kuyruk: [], url: '' });
    this.doku = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.doku);
    const boy = adet * FOTO_KARE;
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
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (kx % adet) * FOTO_KARE, (ky % adet) * FOTO_KARE, FOTO_KARE, FOTO_KARE, gl.RGBA, gl.UNSIGNED_BYTE, BOS);
        degisti = true;
        this.indir(url, kx, ky, yer, kare);
      }
    }
    for (const { resim, kx, ky, yer, kare } of this.kuyruk.splice(0, 6)) {
      if (this.yerler.get(yer) === kare) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (kx % adet) * FOTO_KARE, (ky % adet) * FOTO_KARE, gl.RGBA, gl.UNSIGNED_BYTE, resim);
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
      const resim = await createImageBitmap(await y.blob(), { resizeWidth: FOTO_KARE, resizeHeight: FOTO_KARE });
      if (this.url !== url || this.yerler.get(yer) !== kare) { resim.close(); return; }
      this.kuyruk.push({ resim, kx, ky, yer, kare });
      this.yenile();
    } catch { /* bağlantı yok: çatı modeldeki rengiyle kalır */ }
  }
}

// Tabela yazıları: tek kanal, renk ağdan gelir
function yaziDokusu(gl, { yazi, en, boy }) {
  const d = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, d);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, en, boy, 0, gl.RED, gl.UNSIGNED_BYTE, yazi);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  suzgec(gl);
  return d;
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
  return b;
}

const MERCATOR = (enlem) => (1 - Math.asinh(Math.tan((enlem * Math.PI) / 180)) / Math.PI) / 2;
const LEKE_N = 6; // araçların yerdeki gölgesinin dilim sayısı
const LEKE_ALAN = 14; // yer (3), yerel (2), güneş (2), gövde kutusu (3), kabin kutusu (4)
const BINA_ALAN = [[3, 'FLOAT', false, 0], [2, 'FLOAT', false, 12], [4, 'BYTE', true, 20], [2, 'UNSIGNED_SHORT', false, 24],
  [4, 'UNSIGNED_BYTE', false, 28], [1, 'UNSIGNED_BYTE', false, 32]];

/**
 * Şehrin iki katmanı: [zemin, yapılar]. Zemin önce çizilir ve derinliğe yazmaz; yapılar arazinin derinliğine göre çizilir.
 * o: yerel metrelerin başlangıcı [boylam, enlem]; sinir: verinin [batı, güney, doğu, kuzey] sınırı; dokular: kare resimler
 * durum(): { gece, gorunur, zemin, pus: [r,g,b], foto: karo adresi ya da '' } — her karede okunur; zemin 0 yok, 1 çizim, 2 yalnızca gölge.
 * degisti(adlar): çizime hazır kareler değişince çağrılır.
 */
export function sehirKatmanlari({ o, sinir, dokular }, durum, degisti) {
  const [lon, lat] = o;
  const cos = Math.cos((lat * Math.PI) / 180);
  const metreye = (x, y) => [(x - lon) * 111320 * cos, (y - lat) * 110950];
  const [bx, by, dx, dy] = [...metreye(sinir[0], sinir[1]), ...metreye(sinir[2], sinir[3])];
  // Metreden Mercator birimine. Boylamda doğrusal; enlemde her kare kendi ortasında doğrusallaştırılır
  const birim = 1 / (111320 * cos * 360);
  const mx = (lon + 180) / 360;
  const dogrusal = (y) => {
    const enlem = lat + y / 110950;
    const sy = -1 / (110950 * 360 * Math.cos((enlem * Math.PI) / 180));
    return { sy, my: MERCATOR(enlem) - y * sy };
  };
  const kareSayisi = 2 ** FOTO_Z;
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  // Yükleme yarıçapı (en az, en çok), ince ayrıntının ve yakın ağacın uzaklığı (m), sokak eşyası, bellekteki en çok kare
  const SINIRLAR = dokunmatik ? { enAz: 900, enCok: 1600, ince: 550, incelik: 260, agac: 25, esya: 350, yakinEsya: 170, adet: 14 } : { enAz: 1500, enCok: 2800, ince: 1100, incelik: 900, agac: 220, esya: 800, yakinEsya: 420, adet: 36 };
  const G = {}; // ekran kartı nesneleri
  let harita;
  let kare; // bu karenin (ekran) ortak değerleri
  let golgeYeri; // gölge haritasının son çizildiği yer

  /* ---- Karelerin yüklenmesi ---- */
  const kareler = new Map(); // ad -> { ad, i, j, istenen: {ana, ince}, ana, ince, ... }
  const gelenler = [];
  let odak; // [x, y, yarıçap]: ayrıntılı zeminin göründüğü daire
  let isciler;
  let hazirlar = '';

  function isciKur() {
    isciler = Array.from({ length: dokunmatik ? 1 : 2 }, () => {
      const w = new Worker(new URL('./isci.js', import.meta.url), { type: 'module' });
      const isci = { w, is: 0 };
      w.onmessage = ({ data }) => { isci.is--; gelenler.push(data); harita.triggerRepaint(); };
      w.onerror = (e) => { console.warn('Arka plan işçisi çalışmadı, sade görünüm kullanılıyor.', e.message); isci.is = Infinity; };
      return isci;
    });
  }

  const uzaklik = (k, x, y) => Math.hypot(Math.max(k.i * KARE - x, 0, x - (k.i + 1) * KARE), Math.max(k.j * KARE - y, 0, y - (k.j + 1) * KARE));

  // Bakılan yerin çevresindeki kareleri iste, uzakta kalanları bırak
  function sec(gl) {
    const { orta, goz, metre } = kare;
    let R = Math.min(Math.max(metre * 1.7, SINIRLAR.enAz), SINIRLAR.enCok);
    const d = [orta[0] - goz[0], orta[1] - goz[1]];
    const b = Math.hypot(...d) || 1;
    // Ekranın üst yarısı daha uzağı gösterir; dik bakarken kaydırma
    const ileri = (R * 0.4 * Math.min(b / Math.max(metre, 1), 1)) / b;
    const [x, y] = [orta[0] + d[0] * ileri, orta[1] + d[1] * ileri];
    const adaylar = [];
    for (let i = Math.floor((x - R) / KARE); i <= Math.floor((x + R) / KARE); i++) {
      for (let j = Math.floor((y - R) / KARE); j <= Math.floor((y + R) / KARE); j++) {
        const k = { i, j };
        k.uzak = uzaklik(k, x, y);
        if (k.uzak < R && (i + 1) * KARE > bx && i * KARE < dx && (j + 1) * KARE > by && j * KARE < dy) adaylar.push(k);
      }
    }
    adaylar.sort((p, q) => p.uzak - q.uzak);
    if (adaylar.length > SINIRLAR.adet) { R = adaylar[SINIRLAR.adet].uzak; adaylar.length = SINIRLAR.adet; }
    odak = [x, y, R];
    const an = performance.now();
    const istenen = new Set();
    for (const { i, j } of adaylar) {
      const ad = `${i}_${j}`;
      istenen.add(ad);
      let k = kareler.get(ad);
      if (!k) { k = { ad, i, j, ...dogrusal((j + 0.5) * KARE), yolda: false, tekrar: 0, hata: 0 }; kareler.set(ad, k); }
      const yakin = Math.min(uzaklik(k, orta[0], orta[1]), uzaklik(k, goz[0], goz[1]));
      const istek = { ana: !k.ana, ayrinti: !k.ince && yakin < SINIRLAR.ince, yaziBoyu: dokunmatik ? 2048 : 4096 };
      if (k.yolda || !(istek.ana || istek.ayrinti) || an < k.tekrar) continue;
      const isci = isciler.find((w) => w.is < 3);
      if (!isci) continue;
      isci.is++;
      k.yolda = true;
      isci.w.postMessage({ ad, istek });
    }
    // Belleği koru: istenmeyenlerin en uzağından başla
    const fazla = [...kareler.values()].filter((k) => !istenen.has(k.ad) && !k.yolda)
      .map((k) => [uzaklik(k, x, y), k]).sort((p, q) => q[0] - p[0]);
    for (const [u, k] of fazla) {
      if (u < R + 600 && kareler.size <= SINIRLAR.adet + 4) break;
      birak(gl, k);
      kareler.delete(k.ad);
    }
  }

  function birak(gl, k) {
    for (const o of [k.ana, k.ince, k.zemin, k.cizgi, k.agacYakin, k.agacUzak, k.tabela, ...(k.esya ?? [])]) {
      if (!o) continue;
      gl.deleteVertexArray(o.vao);
      for (const t of o.tamponlar) gl.deleteBuffer(t);
    }
    for (const d of [...(k.yuzey ?? []), k.tabela?.doku]) if (d) gl.deleteTexture(d);
  }

  function orgu(gl, { kose, dizin, bolum }, adim, alanlar) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const tamponlar = [tampon(gl, gl.ARRAY_BUFFER, kose)];
    if (dizin.BYTES_PER_ELEMENT) tamponlar.push(tampon(gl, gl.ELEMENT_ARRAY_BUFFER, dizin));
    else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dizin);
    alanlar.forEach(([n, t, norm, k], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl[t], norm, adim, k); });
    return { vao, tamponlar, adet: dizin.length, bolum };
  }

  function agacBagla(gl, model, veri) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.dizin);
    gl.bindBuffer(gl.ARRAY_BUFFER, model.kose);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    gl.bindBuffer(gl.ARRAY_BUFFER, veri);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(2, 1);
    return { vao, tamponlar: [], adet: model.adet, veri };
  }

  // Karenin sokak eşyası: tek tampon, her tür kendi parçasını okur
  function esyaBagla(gl, { yer, adet }) {
    const veri = tampon(gl, gl.ARRAY_BUFFER, yer);
    let ilk = 0;
    return adet.flatMap((n, tur) => {
      const kay = ilk;
      ilk += n * ESYA_ALAN * 4;
      if (!n) return [];
      const model = G.esyaModel[tur];
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.dizin);
      gl.bindBuffer(gl.ARRAY_BUFFER, model.kose);
      [[3, 0], [3, 12], [4, 24]].forEach(([b, k], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, b, gl.FLOAT, false, 40, k); });
      gl.bindBuffer(gl.ARRAY_BUFFER, veri);
      for (const i of [3, 4]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, ESYA_ALAN * 4, kay + (i - 3) * 16); gl.vertexAttribDivisor(i, 1); }
      return [{ vao, tamponlar: [veri], adet: model.adet, n, tur }];
    });
  }

  // İşçiden gelen kareleri ekran kartına aktarır; takılmasın diye her ekran karesinde yaklaşık 8 ms'lik iş
  function gelenleriAktar(gl) {
    const son = performance.now() + 8;
    while (gelenler.length && performance.now() < son) aktar(gl, gelenler.shift());
    if (gelenler.length) harita.triggerRepaint();
  }
  function aktar(gl, g) {
    const k = kareler.get(g.ad);
    if (!k) { g.cikti?.yuzey?.forEach((r) => r.close()); return; }
    k.yolda = false;
    if (g.hata) {
      k.hata++;
      k.tekrar = performance.now() + 2000 * 2 ** k.hata;
      if (k.hata === 1) console.warn('Kare yüklenemedi:', g.hata);
      setTimeout(() => harita.triggerRepaint(), 2100 * 2 ** k.hata);
      return;
    }
    const c = g.cikti;
    if (c.ana && !k.ana) {
      Object.assign(k, { alt: c.alt - 5, ust: c.ust + 60, dogus: performance.now(), agac: c.agac.length / 4, agacBolum: c.agacBolum });
      k.ana = orgu(gl, c.ana, BOYUT, BINA_ALAN);
      k.yuk = Float32Array.from({ length: c.zemin.length / 7 }, (_, e) => c.zemin[e * 7 + 2]);
      k.zemin = orgu(gl, { kose: c.zemin, dizin: G.agDizin }, 28, [[3, 'FLOAT', false, 0], [4, 'UNSIGNED_BYTE', true, 24], [3, 'FLOAT', false, 12]]);
      gl.bindVertexArray(null);
      const agac = tampon(gl, gl.ARRAY_BUFFER, c.agac);
      k.agacYakin = agacBagla(gl, G.agacModel[0], agac);
      k.agacUzak = agacBagla(gl, G.agacModel[1], agac);
      k.agacUzak.tamponlar.push(agac);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
      k.yuzey = c.yuzey.map((r, i) => yuzeyDokusu(gl, r, i ? 3 : 2));
      bildir();
    }
    if (c.ince && !k.ince) {
      k.ince = orgu(gl, c.ince, BOYUT, BINA_ALAN);
      k.cizgi = orgu(gl, c.cizgi, 36, [[3, 'FLOAT', false, 0], [3, 'FLOAT', false, 12], [1, 'FLOAT', false, 24], [2, 'FLOAT', false, 28]]);
      gl.bindVertexArray(null);
      if (c.esya?.yer.length) { k.esya = esyaBagla(gl, c.esya); k.esyaVeri = c.esya; k.park = parkAyir(c.esya); parkYeri = undefined; }
      if (c.tabela) {
        k.tabela = orgu(gl, c.tabela, 56, [[3, 'FLOAT', false, 0], [2, 'FLOAT', false, 12], [3, 'FLOAT', false, 20], [3, 'FLOAT', false, 32], [3, 'FLOAT', false, 44]]);
        gl.activeTexture(gl.TEXTURE0);
        k.tabela.doku = yaziDokusu(gl, c.tabela);
      }
    }
    gl.bindVertexArray(null);
    // Yalnızca gölge penceresine giren kare gölgeyi eskitir
    if (golgeYeri && uzaklik(k, golgeYeri.m[0], golgeYeri.m[1]) < 1.35 ** golgeYeri.basamak * 1.45) golgeYeri = undefined;
    harita.triggerRepaint(); // sıradaki kareler istensin
  }

  // Hazır karelerin sade kutuları haritadan gizlensin
  function bildir() {
    const adlar = [...kareler.values()].filter((k) => k.ana).map((k) => k.ad).sort();
    if (adlar.join() === hazirlar) return;
    hazirlar = adlar.join();
    setTimeout(() => degisti(adlar), 0);
  }

  function kaynaklar(m, gl) {
    harita = m;
    if (!isciler) isciKur();
    if (G.gl === gl) return;
    for (const k of Object.keys(G)) delete G[k];
    kareler.clear(); // ekran kartı sıfırlandı: her şey yeniden yüklenir
    Object.assign(G, { gl });
    golgeYeri = undefined;
    // Telefonda daha küçük pencere: belleği korur
    const adet = Math.min(dokunmatik ? 5 : 8, Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / FOTO_KARE));
    G.fotoYap = () => (G.foto ??= new Foto(gl, adet, () => m.triggerRepaint()));
    for (const [ad, vs, fs] of [['bina', BINA_VS, BINA_FS], ['agac', AGAC_VS, AGAC_FS], ['zemin', ZEMIN_VS, ZEMIN_FS],
      ['cizgi', CIZGI_VS, CIZGI_FS], ['golgeBina', GOLGE_BINA_VS, GOLGE_FS], ['golgeAgac', GOLGE_AGAC_VS, GOLGE_FS],
      ['esya', ESYA_VS, BINA_FS], ['golgeEsya', GOLGE_ESYA_VS, GOLGE_FS], ['tabela', TABELA_VS, TABELA_FS], ['arac', ARABA_VS, ARABA_FS], ['leke', LEKE_VS, LEKE_FS],
      ['insan', INSAN_VS, INSAN_FS], ['isaret', ISARET_VS, ISARET_FS], ['iz', IZ_VS, IZ_FS], ['toz', TOZ_VS, TOZ_FS], ['yagmur', YAGMUR_VS, YAGMUR_FS]]) {
      // Telefonda gölge kenarı ve dokular daha ucuz
      G[ad] = program(gl, vs, dokunmatik ? fs.replace('YUMUSAK 1', 'YUMUSAK 0').replace('UCUZ 0', 'UCUZ 1') : fs);
    }
    gl.bindVertexArray(null);
    G.agacModel = [false, true].map((sade) => {
      const [kose, dizin] = agacOrgusu(sade);
      return { kose: tampon(gl, gl.ARRAY_BUFFER, kose), dizin: tampon(gl, gl.ELEMENT_ARRAY_BUFFER, dizin), adet: dizin.length };
    });
    G.esyaModel = esyaOrguleri().map(({ kose, dizin }) => ({ kose: tampon(gl, gl.ARRAY_BUFFER, kose), dizin: tampon(gl, gl.ELEMENT_ARRAY_BUFFER, dizin), adet: dizin.length }));
    // Bütün karelerin arazi ağı aynı düzende: dizin ortak
    const n = KARE / 10 + 1;
    const d = [];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; d.push(k, k + 1, k + n + 1, k, k + n + 1, k + n); }
    G.agDizin = tampon(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(d));
    G.agDizin.length = d.length;

    gl.activeTexture(gl.TEXTURE0);
    G.gurultuD = gurultuDokusu(gl);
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

  // Karenin kutusu ekranın bir kenarının tamamen dışındaysa çizme
  function ekranda({ i, j, alt, ust }, M) {
    const dis = [0, 0, 0, 0, 0];
    for (const x of [i, i + 1]) {
      for (const y of [j, j + 1]) {
        for (const z of [alt, ust]) {
          const [a, b, w] = [0, 1, 3].map((s) => M[s] * x * KARE + M[4 + s] * y * KARE + M[8 + s] * z + M[12 + s]);
          [a < -w, a > w, b < -w, b > w, w < 0].forEach((v, s) => { dis[s] += v; });
        }
      }
    }
    return !dis.includes(8);
  }

  // Matris, kamera ve bakılan nokta; matrisi 64 bit çarp: ekran kartında 32 bit ile binalar titrerdi
  function hazirla(args) {
    const m = args.defaultProjectionData.mainMatrix;
    const { lng, lat: enlem } = harita.getCenter();
    const orta = metreye(lng, enlem);
    // Yükseklik MapLibre'nin dünya yarıçapıyla ve ekran ortasının enlemiyle ölçeklenir; yoksa yapılar 1-2 m gömülür
    const dikey = 1 / (2 * Math.PI * 6371008.8 * Math.cos((enlem * Math.PI) / 180));
    const matris = ({ my, sy }) => {
      const r = new Array(16);
      for (let i = 0; i < 4; i++) {
        r[i] = m[i] * birim;
        r[4 + i] = m[4 + i] * sy;
        r[8 + i] = m[8 + i] * dikey;
        r[12 + i] = m[i] * mx + m[4 + i] * my + m[12 + i];
      }
      return r;
    };
    const r = matris(dogrusal(orta[1]));
    // Kamera: ekran x, y ve derinliğin (w) sıfırlandığı nokta
    const [a, b, c] = [0, 1, 3].map((i) => [r[i], r[4 + i], r[8 + i], -r[12 + i]]);
    const det = (p, q, s) => p[0] * (q[1] * s[2] - q[2] * s[1]) - p[1] * (q[0] * s[2] - q[2] * s[0]) + p[2] * (q[0] * s[1] - q[1] * s[0]);
    const D = det(a, b, c);
    const goz = [0, 1, 2].map((k) => { const y = (s) => s.slice(0, 3).map((v, i) => (i === k ? s[3] : v)); return det(y(a), y(b), y(c)) / D; });
    orta.push(harita.getCenterElevation());
    const wBirim = Math.hypot(c[0], c[1], c[2]);
    const A = (r[2] * c[0] + r[6] * c[1] + r[10] * c[2]) / (wBirim * wBirim);
    kare = {
      matris, goz, orta, cx: (lng + 180) / 360, cy: MERCATOR(enlem), wBirim, A, B: r[14] - A * r[15],
      uzak: Math.max(r[3] * orta[0] + r[7] * orta[1] + r[11] * orta[2] + r[15], 1e-6),
      metre: Math.hypot(...goz.map((v, i) => v - orta[i])), ...durum(), z: harita.getZoom(),
    };
    for (const k of kareler.values()) {
      if (!k.ana) continue;
      const M = matris(k);
      k.r = new Float32Array(M);
      k.gorunur = ekranda(k, M);
      k.yakinlik = uzaklik(k, orta[0], orta[1]);
    }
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
    const icinde = hazir().filter((k) => uzaklik(k, m[0], m[1]) < R * 1.45);
    // Yalnızca pencereye gölgesi düşebilecek bölümler
    const W = R * 1.15 + 45;
    const [mx0, my0] = [m[0] + GUNES[0] * 25, m[1] + GUNES[1] * 25];
    const pencerede = (x0, y0, z0, x1, y1) => x1 > mx0 - W && x0 < mx0 + W && y1 > my0 - W && y0 < my0 + W;
    for (const k of icinde) for (const o of [k.ana, R < (dokunmatik ? 90 : 700) && k.ince]) if (o) bolumCiz(gl, o, pencerede);
    gl.useProgram(G.golgeAgac.p);
    gl.uniformMatrix4fv(G.golgeAgac.golgeM, false, golgeYeri.M);
    for (const k of icinde) agacCiz(gl, k, R < 350 && !dokunmatik, pencerede);
    if (R < 450) {
      gl.useProgram(G.golgeEsya.p);
      gl.uniformMatrix4fv(G.golgeEsya.golgeM, false, golgeYeri.M);
      if (yakinEsya()) yakinEsyaCiz(gl); else for (const k of icinde) esyaCiz(gl, k);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, onceki);
    gl.viewport(...ekran);
    gl.depthRange(...aralik);
  }

  const hazir = () => [...kareler.values()].filter((k) => k.ana);
  function ciz(gl, o, tur = gl.UNSIGNED_INT) { gl.bindVertexArray(o.vao); gl.drawElements(gl.TRIANGLES, o.adet, tur, 0); }
  // Seçilen bölümleri, bellekte yan yana duranları birleştirerek dolaşır. sec(x0, y0, z0, x1, y1, z1): çizilsin mi
  function bolumler(bolum, sec, f) {
    let [ilk, son] = [0, 0];
    for (let i = 0; i < bolum.length; i += BOLUM_ALAN) {
      if (!sec(bolum[i + 2], bolum[i + 3], bolum[i + 4], bolum[i + 5], bolum[i + 6], bolum[i + 7])) continue;
      if (bolum[i] !== son) { if (son > ilk) f(ilk, son - ilk); ilk = bolum[i]; }
      son = bolum[i] + bolum[i + 1];
    }
    if (son > ilk) f(ilk, son - ilk);
  }
  function bolumCiz(gl, o, sec) {
    gl.bindVertexArray(o.vao);
    bolumler(o.bolum, sec, (ilk, n) => gl.drawElements(gl.TRIANGLES, n * 3, gl.UNSIGNED_INT, ilk * 12));
  }
  // Ekranın içinde kalan ve en çok `uzak` m ötedeki bölümler
  function gorunenler(M, uzak = Infinity, enAz = 0) {
    const duz = [];
    for (const [s, i] of [[1, 0], [-1, 0], [1, 1], [-1, 1]]) duz.push([0, 1, 2, 3].map((k) => M[4 * k + 3] + s * M[4 * k + i]));
    duz.push([0, 1, 2, 3].map((k) => M[4 * k + 3]));
    const [gx, gy] = kare.goz;
    return (x0, y0, z0, x1, y1, z1) => {
      if (uzak < Infinity || enAz) { const u = Math.hypot(Math.max(x0 - gx, 0, gx - x1), Math.max(y0 - gy, 0, gy - y1)); if (u >= uzak || u < enAz) return false; }
      for (const [a, b, c, e] of duz) if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + e < 0) return false;
      return true;
    };
  }
  function agacCiz(gl, k, yakin, sec) {
    if (!k.agac) return;
    const o = yakin ? k.agacYakin : k.agacUzak;
    gl.bindVertexArray(o.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, o.veri);
    bolumler(k.agacBolum, sec, (ilk, n) => {
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, ilk * 16);
      gl.drawElementsInstanced(gl.TRIANGLES, o.adet, gl.UNSIGNED_SHORT, 0, n);
    });
  }
  function esyaCiz(gl, k, kes) {
    for (const o of k.esya ?? []) { if (kes) gl.uniform1f(kes, PARK_TUR[o.tur] === undefined ? 0 : PARK_YAKIN); gl.bindVertexArray(o.vao); gl.drawElementsInstanced(gl.TRIANGLES, o.adet, gl.UNSIGNED_SHORT, 0, o.n); }
  }
  // Sokak seviyesinde yalnızca çevredeki eşyalar: bütün karelerden toplanır, her tür tek seferde çizilir
  const yakinEsya = () => kare.metre < SINIRLAR.yakinEsya * 0.5;
  function yakinEsyaCiz(gl, kes) {
    const [gx, gy] = kare.goz;
    const kaynak = hazir().filter((k) => k.esyaVeri && uzaklik(k, gx, gy) < SINIRLAR.yakinEsya + 20);
    const adlar = kaynak.map((k) => k.ad).join();
    const y = (G.yakinEsya ??= { tur: G.esyaModel.map((model) => ({ model, n: 0 })) });
    if (y.adlar !== adlar || Math.hypot(gx - y.x, gy - y.y) > 14) {
      Object.assign(y, { adlar, x: gx, y: gy });
      const R2 = (SINIRLAR.yakinEsya + 14) ** 2;
      const toplam = y.tur.map(() => []);
      for (const k of kaynak) {
        const { yer, adet } = k.esyaVeri;
        let e = 0;
        adet.forEach((n, t) => { for (let i = 0; i < n; i++, e += ESYA_ALAN) if ((yer[e] - gx) ** 2 + (yer[e + 1] - gy) ** 2 < R2) for (let q = 0; q < ESYA_ALAN; q++) toplam[t].push(yer[e + q]); });
      }
      y.tur.forEach((o, t) => {
        o.n = toplam[t].length / ESYA_ALAN;
        if (!o.n) return;
        if (!o.vao) {
          o.vao = gl.createVertexArray();
          gl.bindVertexArray(o.vao);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.model.dizin);
          gl.bindBuffer(gl.ARRAY_BUFFER, o.model.kose);
          [[3, 0], [3, 12], [4, 24]].forEach(([b, s], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, b, gl.FLOAT, false, 40, s); });
          o.veri = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, o.veri);
          for (const i of [3, 4]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, ESYA_ALAN * 4, (i - 3) * 16); gl.vertexAttribDivisor(i, 1); }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, o.veri);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(toplam[t]), gl.DYNAMIC_DRAW);
      });
    }
    y.tur.forEach((o, t) => {
      if (!o.n) return;
      if (kes) gl.uniform1f(kes, PARK_TUR[t] === undefined ? 0 : PARK_YAKIN);
      gl.bindVertexArray(o.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, o.model.adet, gl.UNSIGNED_SHORT, 0, o.n);
    });
  }
  // Çizilen arazinin yüksekliği (m); kare henüz inmediyse undefined
  function yukseklik(x, y) {
    const [i, j] = [Math.floor(x / KARE), Math.floor(y / KARE)];
    const h = kareler.get(`${i}_${j}`)?.yuk;
    if (!h) return undefined;
    const n = KARE / 10 + 1;
    const [u, v] = [(x - i * KARE) / 10, (y - j * KARE) / 10];
    const [p, q] = [Math.min(Math.floor(u), n - 2), Math.min(Math.floor(v), n - 2)];
    const [a, b, e] = [u - p, v - q, q * n + p];
    // Ağın üçgenleriyle aynı köşegen
    return a > b ? h[e] + (h[e + 1] - h[e]) * a + (h[e + n + 1] - h[e + 1]) * b : h[e] + (h[e + n] - h[e]) * b + (h[e + n + 1] - h[e + n]) * a;
  }

  /* ---- Sürülen araba ve trafik ---- */
  const modeller = arabaModelleri();
  let araba; // { ana: docs/araba.js'in durumu, trafik: [araç], icerden, gosterge: [hız, devir] (0-1), zaman, insanlar: [kişi], isaretler: [{tur, x, y}] } ya da null
  const ARAC_ALAN = 16; // yer (3), yön | eğim, yatma, direksiyon, teker dönüşü | boya (3), tohum | fren, sinyal, far, kir
  const BAS = [-0.16, 0.36, 1.25]; // sürücünün gözü
  function plakaDokusu(gl) {
    // Gerçek bir plakaya denk gelmesin diye yazılar uydurma; ilki sürülen arabanın
    const c = Object.assign(document.createElement('canvas'), { width: 512, height: 1000 }).getContext('2d');
    ['51 NİĞDE', '51 KALE', '51 BOR', '51 ELMA', '51 ÇİFTE', '51 TYANA', '51 ALADAĞ', '51 PATATES'].forEach((yazi, i) => {
      c.save();
      c.translate(0, i * 100);
      c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, 512, 100);
      c.fillStyle = '#1d3f94'; c.fillRect(0, 0, 50, 100);
      c.textAlign = 'center';
      c.fillStyle = '#fff'; c.font = 'bold 30px Arial, sans-serif'; c.fillText('TR', 25, 88);
      c.fillStyle = '#15151a'; c.font = 'bold 86px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif'; c.textBaseline = 'middle'; c.fillText(yazi, 281, 56, 430);
      c.restore();
    });
    // Dolmuşun camındaki hat tabelası ve yan yazısı (siyah zemin gövde rengi olur)
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.fillStyle = '#f2f5f7'; c.fillRect(0, 800, 120, 100);
    c.fillStyle = '#c6e02c'; c.fillRect(120, 800, 392, 100);
    c.fillStyle = '#12306e'; c.font = 'bold 92px Arial, sans-serif'; c.fillText('A', 60, 856);
    c.fillStyle = '#14210a'; c.font = 'bold 66px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif'; c.fillText('NİĞDE - BOR', 316, 854, 372);
    c.fillStyle = '#000'; c.fillRect(0, 900, 512, 100);
    c.fillStyle = '#fff'; c.font = 'bold 62px Arial, sans-serif'; c.fillText('NİĞDE · TOKİ · BOR', 256, 954, 490);
    const d = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, d);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return d;
  }
  function arabaHazirla(gl) {
    const bagla = (ag) => {
      gl.bindVertexArray(null);
      const [kose, dizin] = [tampon(gl, gl.ARRAY_BUFFER, ag.kose), tampon(gl, gl.ELEMENT_ARRAY_BUFFER, ag.dizin)];
      const [a, b] = [0, 1].map(() => diz(kose, dizin));
      return { ...a, parkVao: b.vao, parkVeri: b.veri, parkN: 0, adet: ag.dizin.length };
    };
    const diz = (kose, dizin) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, kose);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dizin);
      [[3, 0], [3, 12], [3, 24], [2, 36]].forEach(([b, k], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, b, gl.FLOAT, false, MODEL_ALAN * 4, k); });
      const veri = tampon(gl, gl.ARRAY_BUFFER, new Float32Array(ARAC_ALAN));
      for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, ARAC_ALAN * 4, i * 16); gl.vertexAttribDivisor(4 + i, 1); }
      return { vao, veri };
    };
    const [govde, teker, ic] = [modeller.turler.map((m) => bagla(m.ag)), bagla(modeller.teker), bagla(modeller.ic)];
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const veri = tampon(gl, gl.ARRAY_BUFFER, new Float32Array(LEKE_ALAN));
    [[3, 0], [2, 12], [2, 20], [3, 28], [4, 40]].forEach(([b, k], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, b, gl.FLOAT, false, LEKE_ALAN * 4, k); });
    gl.bindVertexArray(null);
    return { govde, teker, ic, leke: { vao, veri }, plaka: plakaDokusu(gl) };
  }
  // Yakındaki park etmiş arabalar da ayrıntılı modelle çizilir; uzaktakiler sade kalır
  const PARK_TUR = { 5: 0, 6: 1, 7: 3 };
  const PARK_YAKIN = dokunmatik ? 45 : 80; // m
  let parkYeri; // listenin kurulduğu yer
  function parkAyir({ yer, adet }) {
    let ilk = 0;
    return adet.flatMap((n, tur) => {
      const p = yer.slice(ilk * ESYA_ALAN, (ilk + n) * ESYA_ALAN);
      ilk += n;
      return PARK_TUR[tur] === undefined ? [] : [[PARK_TUR[tur], p]];
    });
  }
  function parkCiz(gl, yakin) {
    const o = (G.araba ??= arabaHazirla(gl));
    const [gx, gy] = kare.goz;
    if (!parkYeri || Math.hypot(gx - parkYeri[0], gy - parkYeri[1]) > 6) {
      parkYeri = [gx, gy];
      const govde = modeller.turler.map(() => []);
      const teker = [];
      for (const k of yakin) for (const [tur, p] of k.park ?? []) {
        const m = modeller.turler[tur];
        for (let i = 0; i < p.length; i += ESYA_ALAN) {
          const [x, y, z, a, egim, r, g, b] = p.subarray(i, i + ESYA_ALAN);
          if (Math.hypot(x - gx, y - gy) > PARK_YAKIN + 6) continue;
          const kir = 0.2 + 0.7 * Math.abs(Math.sin(x * 3.1 + y));
          govde[tur].push(x, y, z, a, egim, 0, 0, 0, r, g, b, Math.abs(x % 1), 0, 0, 0, kir);
          const [c, s] = [Math.cos(a), Math.sin(a)];
          for (const u of m.tekerler.slice(0, 2)) for (const w of [-m.tekerler[2], m.tekerler[2]]) teker.push(x + c * u - s * w, y + s * u + c * w, z + m.r + u * egim, a, 0, 0, 0, 1 + (Math.abs(x * 7) % 5), 0, 0, 0, 0, 0, 0, 0, kir);
        }
      }
      const yaz = (m, v) => { m.parkN = v.length / ARAC_ALAN; gl.bindBuffer(gl.ARRAY_BUFFER, m.parkVeri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); };
      govde.forEach((v, i) => yaz(o.govde[i], v));
      yaz(o.teker, teker);
    }
    if (!o.teker.parkN) return;
    arabaProgrami(gl, o, new Float32Array(kare.matris(dogrusal(gy))));
    for (const m of [...o.govde, o.teker]) {
      if (!m.parkN) continue;
      gl.bindVertexArray(m.parkVao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.adet, gl.UNSIGNED_SHORT, 0, m.parkN);
    }
  }
  function arabaProgrami(gl, o, M) {
    const p = G.arac;
    kur(gl, p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, o.plaka);
    gl.uniform1i(p.plaka, 0);
    gl.uniformMatrix4fv(p.matris, false, M);
    gl.uniform1f(p.zaman, araba?.zaman ?? 0);
    gl.uniform2f(p.gosterge, ...(araba?.gosterge ?? [0, 0]));
    gl.uniform3f(p.gobek, ...DIREKSIYON);
    gl.uniform1f(p.icerden, 0);
    gl.uniform3f(p.kay, 0, 0, 0);
    return p;
  }
  function arabaCiz(gl) {
    const o = (G.araba ??= arabaHazirla(gl));
    const { ana, trafik, icerden } = araba;
    const M = new Float32Array(kare.matris(dogrusal(kare.goz[1])));
    const hepsi = [ana, ...trafik];
    const yaz = (b, v) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); };

    // Yerdeki gölgeler ve far ışıkları: boyuna bölünür ki yolun eğimini izlesin
    const v = [];
    const leke = (a, p0, p1, w, g, kabin, birim) => {
      const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
      const gx = [(GUNES[0] * c + GUNES[1] * s) / GUNES[2], (GUNES[1] * c - GUNES[0] * s) / GUNES[2]];
      const k = (i, j) => {
        const p = p0 + ((p1 - p0) * i) / LEKE_N;
        const [x, y] = [a.x + c * p - s * w * j, a.y + s * p + c * w * j];
        v.push(x, y, (yukseklik(x, y) ?? a.z) + 0.06, ...(birim ? [i / LEKE_N, j] : [p, w * j]), ...gx, ...g, ...kabin);
      };
      for (let i = 0; i < LEKE_N; i++) for (const [a, b] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) k(i + a, b);
    };
    for (const a of hepsi) {
      const m = modeller.turler[a.tur ?? 0];
      const pay = kare.gece > 0.95 ? 0.3 : m.olcu[6];
      leke(a, m.olcu[0] - m.olcu[1] - pay, m.olcu[0] + m.olcu[1] + pay, m.en / 2 + 0.1 + pay, m.olcu.slice(0, 3), m.olcu.slice(3), false);
    }
    const golgeN = v.length / LEKE_ALAN;
    if (kare.gece > 0.35) for (const a of hepsi) leke(a, modeller.turler[a.tur ?? 0].boy / 2, 25, 5, [-1, 0, 0], [0, 0, 0, 0], true);
    kur(gl, G.leke);
    gl.uniformMatrix4fv(G.leke.matris, false, M);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    yaz(o.leke.veri, v);
    gl.bindVertexArray(o.leke.vao);
    gl.drawArrays(gl.TRIANGLES, icerden ? LEKE_N * 6 : 0, golgeN - (icerden ? LEKE_N * 6 : 0));
    if (v.length / LEKE_ALAN > golgeN) gl.drawArrays(gl.TRIANGLES, golgeN, v.length / LEKE_ALAN - golgeN);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    const p = arabaProgrami(gl, o, M);
    const far = Math.max(0.1, Math.min(1, (kare.gece - 0.25) * 2.5)); // gündüz yalnız gündüz farı
    const satir = (a) => [a.x, a.y, a.z + (a.tekZ ? 0.03 : 0), a.yon, a.egim, a.yatma, a.teker, 0, ...a.boya, a.tohum ?? 0, a.fren, a.sinyal ?? 0, far, a.kir ?? 0.25];
    const cizN = (m, dizi, icer = 0, kay = [0, 0, 0]) => {
      if (!dizi.length) return;
      gl.uniform1f(p.icerden, icer);
      gl.uniform3f(p.kay, ...kay);
      yaz(m.veri, dizi.flat());
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.adet, gl.UNSIGNED_SHORT, 0, dizi.length);
    };
    if (icerden) {
      // Arabayı kameranın gerçek yerine oturt: sürücünün başı hep aynı yerde kalır
      const [c, s] = [Math.cos(ana.yon), Math.sin(ana.yon)];
      const bas = [ana.x + BAS[0] * c - BAS[1] * s, ana.y + BAS[0] * s + BAS[1] * c, ana.z + BAS[2] + BAS[0] * ana.egim + BAS[1] * ana.yatma];
      const kay = kare.goz.map((q, i) => q - bas[i]);
      cizN(o.ic, [satir(ana)], 1, kay);
      cizN(o.govde[0], [satir(ana)], 1, kay);
    }
    const gorunen = icerden ? trafik : hepsi;
    modeller.turler.forEach((_, i) => cizN(o.govde[i], gorunen.filter((a) => (a.tur ?? 0) === i).map(satir)));
    cizN(o.teker, gorunen.flatMap((a) => {
      const m = modeller.turler[a.tur ?? 0];
      const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
      const egim = a.yolEgimi ?? a.egim;
      return [[0, -1], [0, 1], [1, -1], [1, 1]].map(([i, y]) => {
        const [u, w] = [m.tekerler[i], y * m.tekerler[2]];
        const z = a.tekZ ? a.tekZ[i * 2 + (y > 0 ? 0 : 1)] + 0.03 : a.z + u * egim; // süspansiyonlu araçta teker yere basar, gövde üstünde yaylanır
        return [a.x + c * u - s * w, a.y + s * u + c * w, z + m.r, a.yon + (i ? 0 : a.teker), 0, 0, 0, a.donus || 1e-4, (m.buyuk ?? 1) - 1, 0, 0, 0, 0, 0, 0, a.kir ?? 0.25];
      });
    }));
  }

  /* ---- İnsanlar ve oyunun işaretleri ---- */
  const KISI_ALAN = 48;
  const YAKIN_KISI = dokunmatik ? [9, 3] : [22, 9]; // [m, en çok kişi]: ince ağla çizilenler
  function insanHazirla(gl, ince) {
    const ag = insanModeli(ince);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    tampon(gl, gl.ARRAY_BUFFER, ag.kose);
    tampon(gl, gl.ELEMENT_ARRAY_BUFFER, ag.dizin);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, INSAN_ALAN * 4, i * 12); }
    const veri = tampon(gl, gl.ARRAY_BUFFER, new Float32Array(KISI_ALAN));
    for (let i = 0; i < 12; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, KISI_ALAN * 4, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindVertexArray(null);
    return { vao, veri, adet: ag.dizin.length };
  }
  const DURUS0 = new Float32Array(24);
  function insanCiz(gl, kisiler) {
    const o = (G.insanAg ??= [insanHazirla(gl, true), insanHazirla(gl, false)]);
    const [ux, uy] = [-GUNES[0] / GUNES[2], -GUNES[1] / GUNES[2]];
    const uzak = (k) => Math.hypot(k.x - kare.goz[0], k.y - kare.goz[1], k.z - kare.goz[2]);
    const sirali = kisiler.map((k) => [uzak(k), k]).sort((a, b) => a[0] - b[0]);
    const yakin = Math.min(YAKIN_KISI[1], sirali.findIndex(([l]) => l > YAKIN_KISI[0]) >>> 0, sirali.length);
    const v = new Float32Array(sirali.length * KISI_ALAN);
    sirali.forEach(([, k], i) => {
      const uc = (yukseklik(k.x + ux * 1.7, k.y + uy * 1.7) ?? k.z) - k.z;
      v.set([k.x, k.y, k.z + (k.hava ?? 0) + 0.02, k.yon, k.kilo ?? 0, k.kalip ?? 0, k.boy, k.aks, ...k.sac, k.agiz ?? 0, ...k.ten, uc / 1.7, ...k.ust, k.giysi ?? 0, ...k.alt, k.tohum ?? 0.3], i * KISI_ALAN);
      v.set(k.P ?? DURUS0, i * KISI_ALAN + 24);
    });
    const p = G.insan;
    kur(gl, p);
    gl.uniformMatrix4fv(p.matris, false, new Float32Array(kare.matris(dogrusal(kare.goz[1]))));
    gl.uniform1f(p.zaman, araba.zaman);
    gl.uniform2f(p.ekran, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(p.serim, 0);
    const ciz = (ag, ilk, son) => {
      if (son <= ilk) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, ag.veri);
      gl.bufferData(gl.ARRAY_BUFFER, v.subarray(ilk * KISI_ALAN, son * KISI_ALAN), gl.DYNAMIC_DRAW);
      gl.bindVertexArray(ag.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, ag.adet, gl.UNSIGNED_SHORT, 0, son - ilk);
    };
    ciz(o[0], 0, yakin);
    ciz(o[1], yakin, sirali.length);
    gl.uniform1f(p.serim, 1); // gölgeler hep kaba ağla
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LESS); // aynı derinliğe ikinci kez yazılmasın
    ciz(o[1], 0, sirali.length);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
  }
  // Işık sütunu ve elma: ikisi de döndürülmüş kesit
  function isaretHazirla(gl) {
    const doner = (kesit, n) => {
      const [k, d] = [[], []];
      kesit.forEach(([r, z, nr, nz, renk], h) => {
        for (let i = 0; i <= n; i++) {
          const a = (i * 2 * Math.PI) / n;
          k.push(r * Math.cos(a), r * Math.sin(a), z, nr * Math.cos(a), nr * Math.sin(a), nz, ...renk);
          if (h && i < n) { const q = h * (n + 1) + i; d.push(q - n - 1, q - n, q + 1, q - n - 1, q + 1, q); }
        }
      });
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      tampon(gl, gl.ARRAY_BUFFER, new Float32Array(k));
      tampon(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(d));
      for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
      gl.bindVertexArray(null);
      return { vao, n: d.length };
    };
    const elma = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI; // alttan üste; üstü ve altı çukur
      const r = 0.36 * Math.sin(a) * (1 + 0.12 * -Math.cos(a));
      elma.push([r, 0.36 - 0.33 * Math.cos(a) + 0.13 * Math.exp(-((r / 0.13) ** 2)) * Math.sign(Math.cos(a)), Math.sin(a), -Math.cos(a), i > 11 ? [0.72, 0.62, 0.2] : [0.78, 0.06, 0.07]]);
    }
    const kahve = [0.28, 0.18, 0.09];
    return { sutun: doner([[1, 0, 1, 0, kahve], [1, 1, 1, 0, kahve]], 28), elma: doner(elma, 18), sap: doner([[0.018, 0.5, 1, 0, kahve], [0.02, 0.8, 1, 0, kahve], [0.001, 0.81, 0, 1, kahve]], 6) };
  }
  // Tek çizilen eşyanın duruşu: dönüş açısı ve ölçek köşe dizisi yerine sabit verilir
  function durus(gl, x, y, z, yon, [a, b, c]) {
    const [k, s] = [Math.cos(yon), Math.sin(yon)];
    gl.vertexAttrib3f(3, k * a, s * a, 0);
    gl.vertexAttrib3f(4, -s * b, k * b, 0);
    gl.vertexAttrib3f(5, 0, 0, c);
    gl.vertexAttrib3f(6, x, y, z);
  }
  function isaretCiz(gl, isaretler) {
    const o = (G.isaretAg ??= isaretHazirla(gl));
    const p = G.isaret;
    kur(gl, p);
    gl.uniformMatrix4fv(p.matris, false, new Float32Array(kare.matris(dogrusal(kare.goz[1]))));
    gl.uniform1f(p.zaman, araba.zaman);
    gl.uniform1f(p.isikli, 0);
    for (const e of isaretler) {
      if (e.tur !== 'elma') continue;
      durus(gl, e.x, e.y, (yukseklik(e.x, e.y) ?? 0) + 0.55 + 0.12 * Math.sin(araba.zaman * 2 + e.x), araba.zaman * 1.4, [0.75, 0.75, 0.75]);
      for (const m of [o.elma, o.sap]) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(p.isikli, 1);
    gl.bindVertexArray(o.sutun.vao);
    for (const e of isaretler) {
      const [r, boy, renk] = e.tur === 'elma' ? [0.4, 6, [0.55, 0.2, 0.14]] : [e.r ?? 3, 26, e.renk ?? [1, 0.75, 0.2]];
      durus(gl, e.x, e.y, (yukseklik(e.x, e.y) ?? 0) - 0.3, 0, [r, r, boy]);
      gl.uniform3f(p.boya, ...renk);
      gl.drawElements(gl.TRIANGLES, o.sutun.n, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /* ---- Oyunun eşyaları (docs/esya3d.js): [{ model, x, y, z, yon, olcek: [x, y, z] }] ---- */
  function oyunEsyaCiz(gl, esyalar) {
    G.oyunEsya ??= new Map();
    const p = G.isaret;
    kur(gl, p);
    gl.uniformMatrix4fv(p.matris, false, new Float32Array(kare.matris(dogrusal(kare.goz[1]))));
    gl.uniform1f(p.isikli, 0);
    // Aynı modelden olanlar tek seferde çizilir
    const obek = new Map();
    for (const e of esyalar) {
      const z = e.z ?? yukseklik(e.x, e.y);
      if (z === undefined) continue;
      const [a, b, c] = e.olcek ?? [1, 1, 1];
      let d = e.don; // 3x3 dönüş: devrilen eşyalar
      if (!d) { const [k, s] = [Math.cos(e.yon ?? 0), Math.sin(e.yon ?? 0)]; d = [k, s, 0, -s, k, 0, 0, 0, 1]; }
      let v = obek.get(e.model);
      if (!v) obek.set(e.model, (v = []));
      v.push(d[0] * a, d[1] * a, d[2] * a, d[3] * b, d[4] * b, d[5] * b, d[6] * c, d[7] * c, d[8] * c, e.x, e.y, z + (e.ust ?? 0));
    }
    for (const [ad, v] of obek) {
      let m = G.oyunEsya.get(ad);
      if (!m) {
        const k = esyaModeli(ad);
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        tampon(gl, gl.ARRAY_BUFFER, k);
        for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
        const veri = tampon(gl, gl.ARRAY_BUFFER, new Float32Array(12));
        for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 3, gl.FLOAT, false, 48, i * 12); gl.vertexAttribDivisor(3 + i, 1); }
        G.oyunEsya.set(ad, (m = { vao, veri, n: k.length / 9 }));
      }
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.veri);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, v.length / 12);
    }
  }

  /* ---- Lastik izi, duman, kıvılcım ve yağmur (docs/efekt.js) ---- */
  function izCiz(gl, e) {
    if (!e.izN) return;
    G.izAg ??= (() => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const veri = tampon(gl, gl.ARRAY_BUFFER, e.iz);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
      return { vao, veri, surum: -1 };
    })();
    if (G.izAg.surum !== e.izSurum) { G.izAg.surum = e.izSurum; gl.bindBuffer(gl.ARRAY_BUFFER, G.izAg.veri); gl.bufferData(gl.ARRAY_BUFFER, e.iz, gl.DYNAMIC_DRAW); }
    gl.useProgram(G.iz.p);
    gl.uniform3f(G.iz.goz, ...kare.goz);
    gl.uniformMatrix4fv(G.iz.matris, false, new Float32Array(kare.matris(dogrusal(kare.goz[1]))));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(G.izAg.vao);
    gl.drawArrays(gl.TRIANGLES, 0, e.izN);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  function efektCiz(gl, e) {
    const M = new Float32Array(kare.matris(dogrusal(kare.goz[1])));
    const v = e.taneler();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (v.length) {
      G.tozAg ??= (() => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        tampon(gl, gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]));
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
        const veri = tampon(gl, gl.ARRAY_BUFFER, new Float32Array(12));
        for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
        return { vao, veri };
      })();
      const p = G.toz;
      kur(gl, p);
      gl.uniformMatrix4fv(p.matris, false, M);
      const [a, b] = [harita.getBearing(), harita.getPitch()].map((d) => (d * Math.PI) / 180);
      gl.uniform3f(p.sag, Math.cos(a), -Math.sin(a), 0);
      gl.uniform3f(p.ust, Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b));
      gl.bindVertexArray(G.tozAg.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.tozAg.veri);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, v.length / 12);
    }
    if (e.yagis > 0.02) {
      const n = e.damla;
      G.yagmurAg ??= (() => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const d = [];
        for (let i = 0; i < n; i++) { const r = [Math.random(), Math.random(), Math.random()]; d.push(...r, 0, ...r, 1); }
        tampon(gl, gl.ARRAY_BUFFER, new Float32Array(d));
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
        return { vao };
      })();
      const p = G.yagmur;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.matris, false, M);
      gl.uniform3f(p.goz, ...kare.goz);
      gl.uniform1f(p.gece, kare.gece);
      gl.uniform1f(p.zaman, araba.zaman);
      gl.uniform1f(p.yagis, e.yagis);
      gl.uniform3f(p.akis, 1.2, 0.6, -15);
      gl.bindVertexArray(G.yagmurAg.vao);
      gl.drawArrays(gl.LINES, 0, Math.round(n * Math.min(1, e.yagis * 1.2)) * 2);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /* ---- Işık direkleri ve durak levhaları (docs/isik.js) ---- */
  let isiklar;
  let duraklar = [];
  function dikmeCiz(gl) {
    const [x, y] = kare.metre < 400 ? kare.orta : kare.goz;
    const kollar = isiklar.yakin(x, y, 420);
    const yakin = duraklar.filter((d) => Math.abs(d.x - x) < 260 && Math.abs(d.y - y) < 260);
    if (!kollar.length && !yakin.length) return;
    G.dikme ??= (() => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const veri = tampon(gl, gl.ARRAY_BUFFER, new Float32Array(9));
      for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
      return { vao, veri };
    })();
    // Ağ yalnızca bir ışık değişince ya da çevre değişince yeniden kurulur
    const anahtar = `${kollar.map((k) => k.ad + ':' + isiklar.renk(k) + (yukseklik(k.px, k.py) === undefined ? '?' : ''))}|${yakin.map((d) => d.no + (yukseklik(d.x, d.y) === undefined ? '?' : ''))}`;
    if (G.dikme.anahtar !== anahtar) {
      const v = dikmeAgi(isiklar, kollar, yakin, yukseklik);
      Object.assign(G.dikme, { anahtar, n: v.length / 9 });
      gl.bindBuffer(gl.ARRAY_BUFFER, G.dikme.veri);
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
    }
    const p = G.isaret;
    kur(gl, p);
    gl.uniformMatrix4fv(p.matris, false, new Float32Array(kare.matris(dogrusal(kare.goz[1]))));
    gl.uniform1f(p.isikli, 0);
    durus(gl, 0, 0, 0, 0, [1, 1, 1]);
    gl.bindVertexArray(G.dikme.vao);
    gl.drawArrays(gl.TRIANGLES, 0, G.dikme.n);
  }

  // Zemin yeni gelen karede yumuşakça belirir
  function derinAyarla(gl, p, k, yazar = false) {
    const belirme = Math.min(1, (performance.now() - k.dogus) / 350);
    if (belirme < 1) harita.triggerRepaint();
    gl.uniform4f(p.derin, kare.A, kare.B, yazar ? -1 : kare.wBirim, Math.min(1, (kare.z - ENAZ_YAKINLIK) * 5) * belirme);
  }
  function kur(gl, p) {
    gl.useProgram(p.p);
    gl.uniform1f(p.gece, kare.gece);
    gl.uniform1f(p.kapali, araba?.efekt?.bulut ?? 0);
    gl.uniform4f(p.pus, ...kare.pus, kare.uzak);
    gl.uniform3f(p.goz, ...kare.goz);
    gl.uniformMatrix4fv(p.golgeM, false, golgeYeri.M);
    gl.uniform1f(p.golgeAdim, golgeYeri.adim);
    gl.uniform1i(p.golge, 1);
    gl.uniform1i(p.gurultu, 2);
    if (p.odak) {
      gl.uniform3f(p.odak, ...odak);
      gl.uniform4f(p.sinir, bx, by, dx, dy);
      gl.uniform1f(p.yalnizGolge, kare.zemin === 2 ? 1 : 0);
      gl.uniform1f(p.islak, araba?.efekt?.islak ?? 0);
    }
    gl.uniform1i(p.dokular, 6);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, G.dokuD);
    [[1, G.golgeD], [2, G.gurultuD]].forEach(([i, d]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, d); });
  }
  const gizliMi = () => !kare || !kare.gorunur || kare.z < ENAZ_YAKINLIK;

  const zeminKatmani = {
    id: 'sehir-zemin', type: 'custom', renderingMode: '3d',
    onAdd: kaynaklar,
    prerender(gl, args) {
      gelenleriAktar(gl);
      hazirla(args);
      if (!kare.gorunur) return;
      if (kare.z > ENAZ_YAKINLIK - 0.6) sec(gl); // yaklaşırken önceden iste
      bildir();
      if (!gizliMi()) golgeCiz(gl);
    },
    render(gl) {
      if (gizliMi() || !kare.zemin || !golgeYeri) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      // Oyunda yer bizim ağımızdır: kaba uzak arazi yolun üstüne taşmasın
      const bizim = Boolean(araba);
      gl.depthMask(bizim);
      if (bizim) gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      kur(gl, G.zemin);
      const gorunen = hazir().filter((k) => k.gorunur);
      YUZEY_BIRIM.forEach((b, i) => gl.uniform1i(G.zemin[`yuzey${i + 1}`], b));
      for (const k of gorunen) {
        if (uzaklik(k, odak[0], odak[1]) > odak[2]) continue;
        k.yuzey.forEach((d, i) => { gl.activeTexture(gl.TEXTURE0 + YUZEY_BIRIM[i]); gl.bindTexture(gl.TEXTURE_2D, d); });
        gl.uniformMatrix4fv(G.zemin.matris, false, k.r);
        gl.uniform4f(G.zemin.alan, k.i * KARE - YUZEY_PAY, k.j * KARE - YUZEY_PAY, KARE + 2 * YUZEY_PAY, KARE + 2 * YUZEY_PAY);
        derinAyarla(gl, G.zemin, k, bizim);
        ciz(gl, k.zemin, gl.UNSIGNED_SHORT);
      }
      gl.depthMask(false);
      if (kare.z >= 16 && kare.zemin === 1) {
        kur(gl, G.cizgi);
        for (const k of gorunen) {
          if (!k.cizgi) continue;
          gl.uniformMatrix4fv(G.cizgi.matris, false, k.r);
          derinAyarla(gl, G.cizgi, k);
          bolumCiz(gl, k.cizgi, gorunenler(k.r, SINIRLAR.ince));
        }
      }
      gl.bindVertexArray(null);
    },
  };

  const yapiKatmani = {
    id: 'sehir', type: 'custom', renderingMode: '3d',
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
      let taban;
      if (kare.foto) {
        // Pencereyi bakılan yöne kaydır: ekranın üstü daha uzağı gösterir
        const f = G.fotoYap();
        const yon = (harita.getBearing() * Math.PI) / 180;
        const ileri = Math.sin((harita.getPitch() * Math.PI) / 180) * f.adet * 0.22;
        const kose = f.guncelle(kare.foto, kare.cx * kareSayisi + Math.sin(yon) * ileri, kare.cy * kareSayisi - Math.cos(yon) * ileri);
        // Büyük kare numaraları ekran kartında yuvarlanır: halka boyunun katını çıkar
        taban = kose.map((v) => v - (v % f.adet));
        pencere = [kose[0] - taban[0], kose[1] - taban[1], f.adet];
      }
      kur(gl, G.bina);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, G.foto?.doku ?? G.gurultuD);
      gl.uniform1i(G.bina.foto, 0);
      gl.uniform3f(G.bina.fotoPencere, ...pencere);
      const gorunen = hazir().filter((k) => k.gorunur).sort((p, q) => p.yakinlik - q.yakinlik);
      for (const k of gorunen) {
        gl.uniformMatrix4fv(G.bina.matris, false, k.r);
        if (taban) gl.uniform4f(G.bina.fotoYer, mx * kareSayisi - taban[0], k.my * kareSayisi - taban[1], birim * kareSayisi, k.sy * kareSayisi);
        bolumCiz(gl, k.ana, gorunenler(k.r));
        if (k.ince && k.yakinlik < SINIRLAR.ince * 1.5) bolumCiz(gl, k.ince, gorunenler(k.r, Math.max(SINIRLAR.incelik, kare.metre * 1.6)));
      }
      if (kare.metre < SINIRLAR.esya * 1.6) {
        const yakin = gorunen.filter((k) => k.yakinlik < SINIRLAR.esya);
        kur(gl, G.esya);
        gl.uniform1i(G.esya.foto, 0);
        gl.uniform3f(G.esya.fotoPencere, 0, 0, 0);
        if (yakinEsya()) {
          gl.uniformMatrix4fv(G.esya.matris, false, new Float32Array(kare.matris(dogrusal(kare.goz[1]))));
          yakinEsyaCiz(gl, G.esya.yakinKes);
        } else for (const k of yakin) { gl.uniformMatrix4fv(G.esya.matris, false, k.r); esyaCiz(gl, k, G.esya.yakinKes); }
        parkCiz(gl, yakin);
        kur(gl, G.tabela);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(G.tabela.harfler, 0);
        for (const k of yakin) {
          if (!k.tabela) continue;
          gl.bindTexture(gl.TEXTURE_2D, k.tabela.doku);
          gl.uniformMatrix4fv(G.tabela.matris, false, k.r);
          ciz(gl, k.tabela);
        }
      }
      if (isiklar && kare.metre < SINIRLAR.esya * 1.6) dikmeCiz(gl);
      if (araba?.efekt) izCiz(gl, araba.efekt);
      if (araba) { arabaCiz(gl); if (araba.insanlar?.length) insanCiz(gl, araba.insanlar); }
      kur(gl, G.agac);
      gl.uniform3f(G.agac.bakan, ...kare.goz);
      for (const k of gorunen) {
        gl.uniformMatrix4fv(G.agac.matris, false, k.r);
        const sinirU = kare.metre < 900 ? SINIRLAR.agac + kare.metre : 0;
        if (sinirU) agacCiz(gl, k, true, gorunenler(k.r, sinirU));
        agacCiz(gl, k, false, gorunenler(k.r, Infinity, sinirU));
      }
      if (araba?.esyalar?.length) oyunEsyaCiz(gl, araba.esyalar);
      if (araba?.efekt) efektCiz(gl, araba.efekt);
      if (araba?.isaretler?.length) isaretCiz(gl, araba.isaretler);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
  const bekleyen = () => gelenler.length + [...kareler.values()].filter((k) => k.yolda || !k.ana).length;
  return { katmanlar: [zeminKatmani, yapiKatmani], bekleyen, yukseklik, modeller: modeller.turler, dikmeler: (i, d = []) => { isiklar = i; duraklar = d; }, araba: (d) => { araba = d; harita?.triggerRepaint(); } };
}

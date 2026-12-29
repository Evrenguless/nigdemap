// Şehir katmanlarının ekran kartı programları (GLSL): bina, ağaç, zemin, yol çizgisi ve gölge.
export const KAT = 3.2;
export const TUR = { duvar: 0, dukkan: 1, kiremit: 2, sac: 3, dam: 4, duz: 5, giris: 6, panel: 7, bahce: 8, tas: 9, kursun: 10, cam: 11, kamu: 12, sanayi: 13, kamuGiris: 14, isik: 15, cali: 16, kaplama: 17, pencere: 18 };

const BASLIK = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
precision mediump sampler2DArray;
#define YUMUSAK 1
#define UCUZ 0
`;

const ORTAK = `
const vec3 GUNES = vec3(-0.405, -0.579, 0.707);
uniform float gece;
uniform vec4 pus; // renk, kameranın baktığı noktaya uzaklık
uniform vec3 goz; // kameranın yeri, metre
uniform sampler2DShadow golge; uniform mat4 golgeM; uniform float golgeAdim;
uniform sampler2D gurultu; // r: yumuşak leke, g: ince tane, b: ikinci leke, a: çatlak
float golgede(vec3 p, vec3 n) {
  vec3 q = (golgeM * vec4(p + n * golgeAdim * 1.6, 1.0)).xyz;
  vec2 k = min(q.xy, 1.0 - q.xy);
  float ic = smoothstep(0.0, 0.06, min(k.x, k.y));
  if (ic <= 0.0 || q.z >= 1.0) return 1.0;
  float t = 0.0;
  vec2 a = 1.0 / vec2(textureSize(golge, 0));
  for (int i = -YUMUSAK; i <= YUMUSAK; i++) for (int j = -YUMUSAK; j <= YUMUSAK; j++) t += texture(golge, vec3(q.xy + vec2(i, j) * a, q.z - 0.0006));
  return mix(1.0, t / float((2 * YUMUSAK + 1) * (2 * YUMUSAK + 1)), ic);
}
vec3 aydinlat(vec3 c, vec3 n, float s) {
  float g = max(dot(n, GUNES), 0.0);
  vec3 gunduz = c * (vec3(0.47, 0.53, 0.64) * (0.78 + 0.22 * n.z) + vec3(0.78, 0.70, 0.55) * g * s);
  vec3 geceC = c * vec3(0.20, 0.23, 0.36) * (0.70 + 0.45 * g * s);
  return mix(gunduz, geceC, gece);
}
// Gerçek doku fotoğrafları (araclar/dokular.py ile aynı sırada). rgb: ortalaması 0,5 olan renk, a: yüzey yüksekliği
#define D_ASFALT 0.0
#define D_CATLAK 1.0
#define D_PARKE 2.0
#define D_BETON 3.0
#define D_TOPRAK 4.0
#define D_CAKIL 5.0
#define D_CIM 6.0
#define D_OT 7.0
#define D_KIRIK 8.0
#define D_PLAKA 9.0
#define D_KIREMIT 10.0
#define D_TAS 11.0
uniform sampler2DArray dokular;
// boy: dokunun gerçekte kapladığı metre
vec4 doku(float k, vec2 p, vec2 dx, vec2 dy, float boy) {
  if (max(dot(dx, dx), dot(dy, dy)) > 0.12 * boy * boy) return vec4(0.5); // uzakta zaten düz renge iner
  return textureGrad(dokular, vec3(p / boy, k), dx / boy, dy / boy);
}
// Tekrar belli olmasın: aynı doku iki ayrı yön ve kaydırmayla, lekeye göre karışır. Yalnızca düzensiz dokular için.
vec4 dokuSerbest(float k, vec2 p, vec2 dx, vec2 dy, float boy, float leke) {
#if UCUZ
  return doku(k, p, dx, dy, boy);
#endif
  const mat2 don = mat2(0.788, 0.616, -0.616, 0.788);
  float t = smoothstep(0.44, 0.56, leke);
  if (t <= 0.0) return doku(k, p, dx, dy, boy);
  vec4 b = doku(k, don * p * 0.83 + 7.3, don * dx * 0.83, don * dy * 0.83, boy);
  if (t >= 1.0) return b;
  vec4 a = doku(k, p, dx, dy, boy);
  return mix(a, b, t);
}
// Yüzey yüksekliğinden ışığa göre kabartı
vec3 kabart(vec3 n, vec3 p, float h) {
  vec3 px = dFdx(p), py = dFdy(p);
  vec3 r1 = cross(py, n), r2 = cross(n, px);
  float d = dot(px, r1);
  vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(max(abs(d), 1e-7) * n - g);
}
vec3 puslu(vec3 c, float w) { return mix(c, pus.rgb, 0.75 * smoothstep(2.0, 14.0, w / pus.a)); }`;

export const BINA_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec2 uv; layout(location=2) in vec4 yon;
layout(location=3) in vec2 olcu; layout(location=4) in vec4 renk; layout(location=5) in float tohum;
uniform mat4 matris;
out vec2 vUv; out vec3 vRenk; out vec3 vYon; flat out vec2 vOlcu; flat out float vTur; flat out float vTohum;
out vec3 vYer; out float vW;
void main() {
  vYer = yer;
  vUv = uv; vYon = yon.xyz; vOlcu = olcu * 0.1; vRenk = renk.rgb / 255.0; vTur = renk.a; vTohum = tohum;
  gl_Position = matris * vec4(yer, 1.0);
  vW = gl_Position.w;
}`;

export const BINA_FS = `${BASLIK}
in vec2 vUv; in vec3 vRenk; in vec3 vYon; flat in vec2 vOlcu; flat in float vTur; flat in float vTohum;
in vec3 vYer; in float vW;
uniform sampler2D foto; uniform vec4 fotoYer; uniform vec3 fotoPencere; // pencere: köşe ve kare sayısı (0 = foto yok)
out vec4 cikti;
${ORTAK}
float rast(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vTohum * 3.7) * 43758.5453); }
// Kenarları ekran çözünürlüğüne göre yumuşatılmış dikdörtgen
float kutu(vec2 p, vec2 a, vec2 b, vec2 e) {
  vec2 k = smoothstep(a - e, a + e, p) * (1.0 - smoothstep(b - e, b + e, p));
  return k.x * k.y;
}
float cizgi(float x, float yari, float e) { return 1.0 - smoothstep(yari, yari + e, abs(x)); }
void main() {
  vec3 n = normalize(vYon);
  vec3 bak = normalize(goz - vYer);
  vec3 c = vRenk;
  vec3 parlak = vec3(0.0), yansima = vec3(0.0);
  vec2 e = max(fwidth(vUv), vec2(1e-4));
  float yakin = 1.0 - smoothstep(0.05, 0.22, max(e.x, e.y));
  vec3 gok = mix(vec3(0.80, 0.84, 0.86), vec3(0.42, 0.58, 0.78), clamp(reflect(-bak, n).z * 1.5, 0.0, 1.0)) * (1.0 - 0.9 * gece);
  float yalama = pow(1.0 - clamp(dot(bak, n), 0.0, 1.0), 3.0);
  if (vTur < 1.5 || (vTur > 5.5 && vTur < 6.5) || (vTur > 11.5 && vTur < 14.5)) {
    bool kamu = vTur > 11.5 && abs(vTur - 13.0) > 0.5, sanayi = abs(vTur - 13.0) < 0.5;
    if (dot(n, bak) < 0.0) n = -n; // korkuluğun iç yüzü
    float en = vOlcu.x, H = vOlcu.y, v = vUv.y;
    float kat = max(1.0, floor(H / ${KAT.toFixed(1)} + 0.5));
    float kh = H / kat;
    float bs = rast(vec2(3.0, 5.0)), bs2 = rast(vec2(7.0, 1.0)), bs3 = rast(vec2(2.0, 8.0));
    vec2 kay = vec2(vTohum * 0.137, vTohum * 0.071);
    vec4 iri = texture(gurultu, vUv / vec2(13.0, 17.0) + kay);
    vec4 ince = texture(gurultu, vUv / 1.9 + kay);
    bool tas = H < 7.6 && bs < 0.38 && !sanayi;
    float adet = max(1.0, floor(en / ${KAT.toFixed(1)}));
    float cw = en / adet;
    vec2 hucre = vec2(floor(vUv.x / cw), floor(v / kh));
    vec2 f = vec2(vUv.x - hucre.x * cw, v - hucre.y * kh);
    if (tas) { // Niğde'nin sarımsı kesme taşı
      vec4 t = doku(D_TAS, vUv + kay * 9.0, dFdx(vUv), dFdy(vUv), 2.2);
      c = vec3(0.74, 0.65, 0.49) * mix(vec3(1.0), t.rgb * 2.0, 0.85) * (0.9 + 0.2 * bs2);
      n = normalize(mix(n, kabart(n, vYer, t.a * 0.05), yakin));
    } else if (sanayi) { // sac kaplama: dik oluklar, dibinde beton
      c *= 1.0 - 0.16 * cizgi(fract(vUv.x / 0.5) - 0.5, 0.10, e.x * 2.0) * (1.0 - smoothstep(0.15, 0.4, e.x));
      c = mix(vec3(0.60, 0.58, 0.55), c, smoothstep(1.1 - e.y, 1.1 + e.y, v));
    } else if (kamu) { // döşeme hizasında kuşak, aralarda dikey pilastr
      c = mix(c, c * vec3(0.84, 0.80, 0.74), max(1.0 - smoothstep(0.55, 0.55 + e.y, f.y), bs3 < 0.5 ? cizgi(min(f.x, cw - f.x), 0.22, e.x) : 0.0) * 0.8);
    } else if (kat > 2.5) { // renkli bantlar: katlar arası, dikey ya da köşe
      vec3 vurgu = bs2 < 0.3 ? c * vec3(0.80, 0.62, 0.50) : bs2 < 0.55 ? c * vec3(0.70, 0.73, 0.78) : bs2 < 0.8 ? c * vec3(0.93, 0.80, 0.58) : vec3(0.93, 0.92, 0.89);
      float bant = 0.0;
      if (bs3 < 0.34) bant = 1.0 - smoothstep(0.75, 0.75 + e.y, f.y);
      else if (bs3 < 0.68) bant = step(0.5, mod(hucre.x + floor(bs * 2.0), 2.0));
      if (hucre.y > 0.5) c = mix(c, vurgu, bant * 0.85);
    }
    // Sıva dokusu, yağmur izi ve zemine yakın kir
    c *= 0.88 + 0.24 * iri.r;
    c *= mix(1.0, 0.86 + 0.28 * ince.g, yakin);
    float akma = texture(gurultu, vec2(vUv.x / 2.3, v / 31.0) + kay).b;
    c *= 1.0 - 0.20 * smoothstep(0.52, 0.80, akma) * smoothstep(0.0, H, v + 1.0);
    c *= mix(0.74, 1.0, smoothstep(-0.2, 1.6 + iri.b, v));
    c = mix(c, c * 0.70, cizgi(v - H + 0.10, 0.10, e.y)); // saçak altı
    if (en > 2.4 && v > 0.0 && v < H) {
      float s = rast(hucre), s2 = rast(hucre + 17.0);
      bool vitrin = vTur > 0.5 && vTur < 1.5 && hucre.y < 0.5;
      bool kapi = vTur > 0.5 && !sanayi && abs(vTur - 12.0) > 0.5 && hucre.y < 0.5 && hucre.x == floor(adet * 0.5) && !(vitrin && adet < 2.5);
      float w = min(bs2 < 0.5 ? 1.45 : 1.75, cw * 0.56);
      if (s2 < 0.16 && !vitrin && !kamu && adet > 2.5) w = 0.65; // banyo penceresi
      vec2 a = vec2((cw - w) * 0.5, w < 0.7 ? 1.45 : 0.95), b = vec2((cw + w) * 0.5, min(2.45, kh - 0.35));
      if (vitrin) { a = vec2(0.14, 0.20); b = vec2(cw - 0.14, min(2.45, kh - 0.62)); }
      if (kapi) { a = vec2(cw * 0.5 - 0.75, 0.05); b = vec2(cw * 0.5 + 0.75, 2.35); }
      if (kamu) { w = cw * (bs2 < 0.5 ? 0.80 : 0.66); a = vec2((cw - w) * 0.5, 0.85); b = vec2((cw + w) * 0.5, min(2.65, kh - 0.3)); if (kapi) { a = vec2(0.1, 0.05); b = vec2(cw - 0.1, 2.6); } }
      bool pencere = true;
      if (sanayi) { // tepede ışık bandı, seyrek büyük kapılar
        bool buyuk = mod(hucre.x + floor(bs * 6.0), 7.0) < 0.5 && en > 14.0;
        f = vec2(f.x, v); kapi = false;
        a = buyuk ? vec2(-0.02, 0.05) : vec2(0.10, H - 1.9); b = buyuk ? vec2(cw + 0.02, min(4.2, H - 2.3)) : vec2(cw - 0.10, H - 0.9);
        pencere = !buyuk && H > 4.0;
        if (buyuk) c = mix(c, vec3(0.42, 0.47, 0.52) * (0.86 + 0.14 * sin(v * 21.0) * yakin), kutu(f, a, b, e));
      }
      vec3 dograma = kamu || sanayi ? vec3(0.62, 0.64, 0.66) : bs < 0.72 ? vec3(0.93, 0.93, 0.91) : vec3(0.40, 0.27, 0.18);
      // döşeme hizası, denizlik ve altındaki iz
      if (!sanayi) c = mix(c, c * 0.80, cizgi(f.y - 0.05, 0.05, e.y) * step(0.5, hucre.y));
      if (!sanayi) c *= 1.0 - 0.22 * kutu(f, vec2(a.x, a.y - 0.75), vec2(b.x, a.y - 0.1), e * 2.0 + 0.12) * iri.b * step(0.7, w);
      if (!kapi && !vitrin && !sanayi) c = mix(c, vec3(0.86, 0.84, 0.80), kutu(f, vec2(a.x - 0.12, a.y - 0.14), vec2(b.x + 0.12, a.y - 0.05), e));
      if (tas) c = mix(c, vec3(0.86, 0.79, 0.65), kutu(f, a - 0.18, b + 0.18, e));
      float cerceve = kutu(f, a - 0.02, b + 0.02, e) * float(pencere);
      float ic = kutu(f, a + 0.07, b - 0.07, e) * float(pencere);
      float kol = vitrin ? (cw > 2.6 ? cizgi(f.x - cw * 0.5, 0.035, e.x) : 0.0) : (w > 0.7 ? cizgi(f.x - cw * (bs3 < 0.5 ? 0.5 : 0.42), 0.04, e.x) : 0.0);
      ic *= 1.0 - kol;
      vec2 o = clamp((f - a) / (b - a), 0.0, 1.0);
      vec3 cam = mix(vec3(0.10, 0.13, 0.16), vec3(0.20, 0.25, 0.29), o.y);
      if (!vitrin && !kapi) {
        float per = s > 0.45 ? 1.0 - smoothstep(0.26 + 0.2 * s2, 0.28 + 0.2 * s2, abs(o.x - 0.5) < 0.5 ? min(o.x, 1.0 - o.x) : 0.0) : 0.0;
        float pli = 0.86 + 0.14 * sin(f.x * 62.0) * yakin;
        if (s > 0.82) per = 1.0; // kapalı tül
        if (kamu || sanayi) per = 0.0;
        cam = mix(cam, vec3(0.74, 0.71, 0.65) * pli, per * 0.72);
        float inik = sanayi ? 0.0 : s2 > 0.72 ? 0.25 + 0.75 * fract(s * 7.0) : 0.0; // panjur
        float pan = step(1.0 - inik, o.y);
        cam = mix(cam, vec3(0.80, 0.79, 0.75) * (0.9 + 0.1 * sin(f.y * 105.0) * yakin), pan * 0.95);
        ic *= 1.0; yansima = gok * (0.20 + 0.65 * yalama) * ic * (1.0 - pan) * (1.0 - per * 0.5);
      } else yansima = gok * (0.16 + 0.6 * yalama) * ic;
      if (kapi && !vitrin) cam = mix(cam, bs < 0.5 ? vec3(0.33, 0.22, 0.15) : vec3(0.30, 0.33, 0.36), 0.75);
      // Pencere duvarın içinde: üst ve güneş tarafı kenar gölgesi
      float cukur = max(1.0 - smoothstep(0.10, 0.22, b.y - f.y), 1.0 - smoothstep(0.05, 0.14, f.x - a.x)) * step(-0.05, dot(n, GUNES));
      c = mix(c, dograma * (1.0 - 0.45 * cukur), cerceve);
      c = mix(c, cam * (1.0 - 0.45 * cukur), ic);
      // Klima dış ünitesi
      if (!vitrin && !kapi && !sanayi && !kamu && s2 > 0.56 && s2 < 0.68 && kat > 1.5 && cw > 2.9) {
        vec2 m = vec2(b.x + 0.42, 0.62);
        if (m.x + 0.36 < cw) {
          vec2 q = f - m;
          c *= 1.0 - 0.35 * kutu(q, vec2(-0.28, -0.42), vec2(0.44, 0.22), e + 0.04);
          float g = kutu(q, vec2(-0.36, -0.27), vec2(0.36, 0.27), e);
          float r = length(q - vec2(-0.08, 0.0));
          c = mix(c, vec3(0.84, 0.84, 0.82) * (1.0 - 0.5 * (1.0 - smoothstep(0.19, 0.19 + e.y, r))), g);
        }
      }
      if (vitrin) { // vitrin üstü bandı; gerçek işletme adları ayrı çizilir (docs/sokak.js)
        vec3 t = bs3 < 0.5 ? vec3(0.36, 0.36, 0.37) : c * 0.72;
        c = mix(c, t, kutu(f, vec2(-1.0, kh - 0.58), vec2(cw + 1.0, kh - 0.06), e) * 0.8);
      }
      float yanik = vitrin ? step(0.45, s) : step(0.62, rast(hucre + 31.0));
      parlak += vec3(1.0, 0.74, 0.40) * ic * yanik * (0.55 + 0.45 * s);
    }
    // Yağmur borusu
    if (en > 8.0 && bs3 > 0.3) c = mix(c, vec3(0.78, 0.77, 0.74), cizgi(vUv.x - 0.35, 0.05, e.x) * 0.8);
  } else if (vTur < 2.5) { // kiremit
    vec4 leke = texture(gurultu, vYer.xy / 9.0), ince = texture(gurultu, vYer.xy / 1.7);
    vec4 t = doku(D_KIREMIT, vUv, dFdx(vUv), dFdy(vUv), 2.6);
    c = mix(c, vec3(dot(c, vec3(0.35, 0.45, 0.2))) * vec3(1.05, 0.98, 0.88), 0.12 + 0.28 * smoothstep(0.45, 0.8, leke.b));
    c *= 0.88 + 0.22 * leke.r;
    c *= mix(vec3(1.0), t.rgb * 2.0, 0.8) * (0.92 + 0.16 * ince.g);
    n = normalize(mix(n, kabart(n, vYer, t.a * 0.05), yakin));
  } else if (vTur < 3.5) { // sac
    vec4 leke = texture(gurultu, vYer.xy / 14.0);
    c *= 1.0 - 0.20 * cizgi(fract(vUv.x / 0.9) - 0.5, 0.04, e.x);
    c *= 0.93 + 0.12 * leke.r;
    c = mix(c, vec3(0.46, 0.33, 0.24), 0.14 * smoothstep(0.58, 0.80, leke.b));
  } else if (vTur < 4.5) { // düz dam: şap, su lekesi, membran ekleri
    vec4 leke = texture(gurultu, vYer.xy / 11.0), ince = texture(gurultu, vYer.xy / 2.1);
    c *= 0.86 + 0.24 * leke.r;
    c *= 1.0 - 0.14 * smoothstep(0.50, 0.70, leke.b);
    c *= 0.90 + 0.2 * ince.g;
    c *= 1.0 - 0.16 * yakin * step(0.97, fract(vYer.x + vYer.y * 0.2));
  } else if (vTur > 17.5) { // elle tanımlanan cephenin camı (docs/cephe.js): çerçeve, kayıt, perde
    if (dot(n, bak) < 0.0) n = -n;
    float bicim = floor(vTohum / 32.0), t = fract(vTohum * 0.618), t2 = fract(vTohum * 0.381 + 0.2);
    vec2 L = max(vOlcu, vec2(0.1)), k = min(vUv, L - vUv);
    float kenar = bicim > 2.5 ? 0.03 : 0.07;
    float adet = max(1.0, floor(L.x / (bicim < 0.5 ? 0.75 : bicim < 1.5 ? 1.7 : bicim < 2.5 ? 0.6 : 1.3) + 0.5));
    float ara = abs(fract(vUv.x / L.x * adet + 0.5) - 0.5) * L.x / adet;
    float ic = smoothstep(kenar - e.x, kenar + e.x, k.x) * smoothstep(kenar - e.y, kenar + e.y, k.y) * smoothstep(0.0, 0.03 + e.x, ara);
    if (bicim > 2.5) { // renkli cam korkuluk
      c = mix(vec3(0.42, 0.44, 0.45), c * (0.75 + 0.25 * k.y), ic);
      yansima = gok * (0.10 + 0.45 * yalama) * ic;
    } else {
      vec2 o = clamp(vUv / L, 0.0, 1.0);
      vec3 cam = mix(vec3(0.10, 0.13, 0.16), vec3(0.20, 0.25, 0.29), o.y);
      float per = 0.0;
      if (bicim < 0.5) per = t > 0.8 ? 1.0 : t > 0.35 ? 1.0 - smoothstep(0.22 + 0.2 * t2, 0.24 + 0.2 * t2, min(o.x, 1.0 - o.x)) : 0.0;
      else if (bicim > 1.5) { cam = vec3(0.34, 0.41, 0.41); per = t > 0.5 ? 0.6 : 0.15; }
      cam = mix(cam, vec3(0.74, 0.72, 0.67) * (0.88 + 0.12 * sin(vUv.x * 62.0) * yakin), per * 0.7);
      float cukur = bicim < 0.5 ? 1.0 - smoothstep(0.08, 0.22, L.y - vUv.y) : 0.0;
      c = mix(c, cam * (1.0 - 0.45 * cukur), ic);
      yansima = gok * (0.18 + 0.62 * yalama) * ic * (1.0 - per * 0.5);
      parlak += vec3(1.0, 0.74, 0.40) * ic * step(bicim > 0.5 && bicim < 1.5 ? 0.35 : 0.62, t2) * (0.5 + 0.4 * t);
    }
  } else if (vTur > 16.5) { // sıva ya da levha kaplama; penceresiz
    if (dot(n, bak) < 0.0) n = -n;
    vec4 iri = texture(gurultu, vUv / vec2(13.0, 17.0) + vYer.xy / 400.0), ince = texture(gurultu, vUv / 1.9);
    c *= 0.91 + 0.18 * iri.r;
    c *= mix(1.0, 0.92 + 0.16 * ince.g, yakin);
    c *= 1.0 - 0.12 * smoothstep(0.55, 0.80, texture(gurultu, vec2(vUv.x / 2.3, vUv.y / 31.0)).b);
    c *= mix(0.80, 1.0, smoothstep(-0.2, 1.4 + iri.b, vUv.y));
    if (vTohum > 127.5) c *= 1.0 - 0.16 * yakin * max(cizgi(fract(vUv.x / 1.5) * 1.5 - 0.75, 0.012, e.x), cizgi(fract(vUv.y / 0.75) * 0.75 - 0.375, 0.012, e.y));
  } else if (vTur > 15.5) { // budanmış çalı
    vec3 q = vYer * 2.3;
    float y = texture(gurultu, q.xy + q.z * 0.37).g * 0.5 + texture(gurultu, q.yx * 0.31 + q.z * 0.61).r * 0.5;
    c *= 0.55 + 0.95 * y;
    n = normalize(mix(n, kabart(n, vYer, y * 0.12), yakin));
  } else if (vTur > 14.5) { // lamba ve yeşil ışık: gece yanar
    parlak += c * 1.1;
  } else if (vTur > 10.5) { // cam: gündüz gökyüzünü yansıtır, gece içeriden aydınlık
    yansima = gok * (0.16 + 0.6 * yalama);
    parlak += vec3(1.0, 0.78, 0.45) * 0.55;
  } else if (vTur > 9.5) { // kurşun ya da sac kaplı kubbe ve külah
    vec4 leke = texture(gurultu, vYer.xy / 7.0 + vYer.z * 0.05);
    c *= 1.0 - 0.16 * cizgi(fract(vUv.x) - 0.5, 0.03, e.x) * (1.0 - smoothstep(0.25, 0.6, e.x));
    c *= 0.90 + 0.18 * leke.r;
    c = mix(c, c * 0.80, smoothstep(0.55, 0.80, leke.b));
    vec3 yari = normalize(bak + GUNES);
    yansima = vec3(1.0, 0.96, 0.88) * 0.30 * pow(max(dot(n, yari), 0.0), 26.0) * (1.0 - gece);
  } else if (vTur > 8.5) { // kesme taş duvar
    if (dot(n, bak) < 0.0) n = -n;
    vec4 leke = texture(gurultu, vUv / vec2(9.0, 13.0)), ince = texture(gurultu, vUv / 2.3);
    vec4 t = doku(D_TAS, vUv, dFdx(vUv), dFdy(vUv), 2.4);
    c *= mix(vec3(1.0), t.rgb * 2.0, 0.80) * (0.88 + 0.22 * leke.r) * (0.94 + 0.12 * ince.g);
    c *= mix(0.78, 1.0, smoothstep(-0.2, 1.8 + leke.b, vUv.y));
    n = normalize(mix(n, kabart(n, vYer, t.a * 0.05), yakin));
  } else if (vTur > 7.5) { // bahçe duvarı: sıvalı, taş ya da briket
    if (dot(n, bak) < 0.0) n = -n;
    vec4 leke = texture(gurultu, vUv / vec2(5.0, 9.0) + vTohum * 0.13);
    if (vTohum < 0.5) {
      vec4 t = doku(D_TAS, vUv + vTohum, dFdx(vUv), dFdy(vUv), 1.7);
      c = vec3(0.70, 0.62, 0.48) * mix(vec3(1.0), t.rgb * 2.0, 0.85);
      n = normalize(mix(n, kabart(n, vYer, t.a * 0.05), yakin));
    } else {
      vec4 t = doku(D_BETON, vUv, dFdx(vUv), dFdy(vUv), 2.4);
      c = (vTohum < 1.5 ? vec3(0.80, 0.76, 0.68) : vec3(0.60, 0.59, 0.57)) * mix(vec3(1.0), t.rgb * 2.0, 0.8);
      if (vTohum > 1.5 && n.z < 0.5) { // briket derzleri
        vec2 q = vec2(vUv.x / 0.4 + 0.5 * mod(floor(vUv.y / 0.2), 2.0), vUv.y / 0.2), m = abs(fract(q) - 0.5);
        c *= 1.0 - 0.25 * yakin * max(smoothstep(0.46, 0.49, m.x), smoothstep(0.42, 0.48, m.y));
      }
    }
    c *= 0.82 + 0.3 * leke.r;
    c *= mix(0.72, 1.0, smoothstep(0.0, 0.5, vUv.y));
  } else if (vTur > 6.5) { // güneş enerjisi paneli
    c *= 1.0 - 0.4 * cizgi(fract(vUv.x / 0.33) - 0.5, 0.06, e.x);
    yansima = gok * (0.25 + 0.6 * yalama);
  }
  float s = dot(n, GUNES) > 0.0 ? golgede(vYer, n) : 0.0;
  vec3 son = aydinlat(c, n, s) + parlak * gece + yansima * (0.55 + 0.45 * s);
  if (vTur > 1.5 && vTur < 4.5 && fotoPencere.z > 0.0) {
    vec2 t = fotoYer.xy + vYer.xy * fotoYer.zw;
    vec4 f = texture(foto, t / fotoPencere.z);
    vec2 d = t - fotoPencere.xy;
    float icinde = step(0.0, min(d.x, d.y)) * step(max(d.x, d.y), fotoPencere.z);
    // Fotoğrafta ışık zaten var: eğime göre yalnızca hafif ton farkı ekle
    vec3 fc = f.rgb * (0.92 + 0.22 * dot(n, GUNES)) * mix(vec3(1.0), vec3(0.24, 0.27, 0.40), gece);
    son = mix(son, fc, f.a * icinde * 0.9);
  }
  cikti = vec4(puslu(son, vW), 1.0);
}`;

// Sokak eşyası: aynı model, her biri kendi yerinde. Türü 100'ü aşan yüz arabanın boyasını alır.
const ESYA_YER = `
layout(location=0) in vec3 yer; layout(location=1) in vec3 yon; layout(location=2) in vec4 renk;
layout(location=3) in vec4 konum; layout(location=4) in vec4 boya; // boya.x: eğim
vec3 yerlestir(vec3 v) { float c = cos(konum.w), s = sin(konum.w); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z + v.x * boya.x); }`;
export const ESYA_VS = `${BASLIK}${ESYA_YER}
uniform mat4 matris;
out vec2 vUv; out vec3 vRenk; out vec3 vYon; flat out vec2 vOlcu; flat out float vTur; flat out float vTohum;
out vec3 vYer; out float vW;
void main() {
  vYer = konum.xyz + yerlestir(yer);
  float c = cos(konum.w), s = sin(konum.w);
  vYon = vec3(yon.x * c - yon.y * s, yon.x * s + yon.y * c, yon.z);
  bool boyali = renk.a > 99.0;
  vRenk = boyali ? boya.yzw : renk.rgb; vTur = boyali ? renk.a - 100.0 : renk.a;
  vUv = vec2(0.0, 5.0); vOlcu = vec2(0.0); vTohum = 0.0;
  gl_Position = matris * vec4(vYer, 1.0);
  vW = gl_Position.w;
}`;
export const GOLGE_ESYA_VS = `${BASLIK}${ESYA_YER}
uniform mat4 golgeM;
void main() { gl_Position = vec4((golgeM * vec4(konum.xyz + yerlestir(yer), 1.0)).xyz * 2.0 - 1.0, 1.0); }`;

export const TABELA_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec2 uv; layout(location=2) in vec3 yon; layout(location=3) in vec3 zemin; layout(location=4) in vec3 yazi;
uniform mat4 matris;
out vec3 vYer; out vec2 vUv; out vec3 vYon; out vec3 vZemin; out vec3 vYazi; out float vW;
void main() { vYer = yer; vUv = uv; vYon = yon; vZemin = zemin; vYazi = yazi; gl_Position = matris * vec4(yer, 1.0); vW = gl_Position.w; }`;
export const TABELA_FS = `${BASLIK}
in vec3 vYer; in vec2 vUv; in vec3 vYon; in vec3 vZemin; in vec3 vYazi; in float vW;
uniform sampler2D harfler;
out vec4 cikti;
${ORTAK}
void main() {
  vec3 n = normalize(vYon);
  float h = vUv.x < 0.0 ? 0.0 : smoothstep(0.15, 0.75, texture(harfler, vUv).r);
  vec3 c = mix(vZemin, vYazi, h) * (0.92 + 0.12 * texture(gurultu, vYer.xy / 5.0 + vYer.z).r);
  float s = dot(n, GUNES) > 0.0 ? golgede(vYer, n) : 0.0;
  cikti = vec4(puslu(aydinlat(c, n, s) + c * (0.25 + 0.55 * h) * gece, vW), 1.0);
}`;

const AGAC_YER = `
layout(location=0) in vec3 yer; layout(location=1) in vec3 renk; layout(location=2) in vec4 agac;
float tohumu() { return fract(agac.x * 0.37 + agac.y * 0.73); }
float boyu() { return agac.w > 99.0 ? agac.w - 100.0 : agac.w; }
vec3 bicim(float s) {
  float a = s * 6.283;
  // Uzun ağaçlar daha ince (kavak, selvi), kısalar yayvan
  float en = (0.85 + 0.5 * s) * mix(1.15, 0.62, smoothstep(7.0, 16.0, agac.w));
  if (agac.w > 99.0) { // çam: aşağıda geniş, kat kat daralan
    float k = clamp((yer.z - 0.2) / 0.8, 0.0, 1.0);
    en = (0.75 + 0.35 * s) * (yer.z < 0.2 ? 1.0 : mix(1.5, 0.35, k) * (1.0 + 0.16 * sin(yer.z * 34.0)));
  }
  return vec3(mat2(cos(a), sin(a), -sin(a), cos(a)) * yer.xy * en, yer.z);
}`;
export const AGAC_VS = `${BASLIK}${AGAC_YER}
uniform mat4 matris;
out vec3 vRenk; out vec3 vYon; out vec3 vYer; out vec3 vIc; out float vW;
void main() {
  float s = tohumu();
  vec3 d = bicim(s);
  vRenk = renk * mix(vec3(0.72, 0.82, 0.66), vec3(1.12, 1.0, 0.72), fract(s * 7.3));
  if (agac.w > 99.0) vRenk *= vRenk.g > vRenk.r ? vec3(0.70, 0.80, 0.95) : vec3(1.0);
  vYon = normalize(vec3(d.xy * 1.6, d.z - 0.52) + 1e-4);
  vYer = agac.xyz + d * boyu();
  vIc = d * boyu() + s * 40.0;
  gl_Position = matris * vec4(vYer, 1.0);
  vW = gl_Position.w;
}`;
export const AGAC_FS = `${BASLIK}
in vec3 vRenk; in vec3 vYon; in vec3 vYer; in vec3 vIc; in float vW;
out vec4 cikti;
${ORTAK}
void main() {
  vec3 n = normalize(vYon);
  vec3 bak = normalize(goz - vYer);
  vec4 iri = texture(gurultu, vec2(vIc.x + vIc.y * 0.6, vIc.z - vIc.y * 0.5) / 3.1);
  vec4 ince = texture(gurultu, vec2(vIc.x - vIc.y * 0.7, vIc.z + vIc.x * 0.3) / 1.1);
  bool tac = vRenk.g > vRenk.r;
  float yaprak = iri.r * 0.6 + ince.g * 0.4;
  if (tac && yaprak > 0.34 + abs(dot(n, bak)) * 1.3) discard; // tacın kenarı dişli
  vec3 c = vRenk;
  if (tac) {
    n = normalize(n + vec3(iri.r - 0.5, iri.b - 0.5, ince.b - 0.5) * 1.5);
    c *= 0.45 + 1.15 * yaprak;
  }
  float s = golgede(vYer + n * 0.6, n);
  cikti = vec4(puslu(aydinlat(c, n, mix(0.25, 1.0, s)), vW), 1.0);
}`;

export const GOLGE_BINA_VS = `${BASLIK}
layout(location=0) in vec3 yer; uniform mat4 golgeM;
void main() { gl_Position = vec4((golgeM * vec4(yer, 1.0)).xyz * 2.0 - 1.0, 1.0); }`;
export const GOLGE_AGAC_VS = `${BASLIK}${AGAC_YER}
uniform mat4 golgeM;
void main() { gl_Position = vec4((golgeM * vec4(agac.xyz + bicim(tohumu()) * boyu(), 1.0)).xyz * 2.0 - 1.0, 1.0); }`;
export const GOLGE_FS = `${BASLIK}
void main() {}`;

// MapLibre arazisi ile bizim ağımız birkaç desimetre ayrışabilir: derinliği kameraya doğru biraz çek
const DERINLIK = `
uniform vec4 derin; // izdüşümün iki sabiti, metre başına w, görünürlük
void derinlik() {
  float w = 1.0 / gl_FragCoord.w;
  float k = min(1.2 * derin.z + 0.03 * w, 0.5 * w);
  // MapLibre derinlik aralığını daraltır; gl_FragDepth'e bunu elle uygula
  gl_FragDepth = clamp(gl_DepthRange.near + gl_DepthRange.diff * (0.5 + 0.5 * (derin.x + derin.y / (w - k))), 0.0, 1.0);
}`;

export const ZEMIN_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec4 renk; layout(location=2) in vec3 yon;
uniform mat4 matris;
out vec3 vYer; out vec4 vRenk; out vec3 vYon; out float vW;
void main() { vYer = yer; vRenk = renk; vYon = yon; gl_Position = matris * vec4(yer, 1.0); vW = gl_Position.w; }`;
export const ZEMIN_FS = `${BASLIK}
in vec3 vYer; in vec4 vRenk; in vec3 vYon; in float vW;
// yuzey1: asfalt, kaldırım; yuzey2: yeşil, taş, saha; yuzey3: yerin türü ve tonu, kaldırım döşemesi; yuzey4: bina, toprak yol, su (araclar/sehir_zemin.py)
uniform sampler2D yuzey1; uniform sampler2D yuzey2; uniform sampler2D yuzey3; uniform sampler2D yuzey4;
uniform vec4 alan; uniform vec4 sinir; uniform vec3 odak; uniform float yalnizGolge;
out vec4 cikti;
${ORTAK}
${DERINLIK}
float kenar(float d, float e) { return smoothstep(-e, e, d); }
float karo(vec2 p, float bosluk, float e) {
  vec2 k = 0.5 - abs(fract(p) - 0.5);
  return smoothstep(bosluk, bosluk + e, min(k.x, k.y));
}
void main() {
  vec3 n = normalize(vYon);
  if (dot(n, goz - vYer) < 0.0) discard;
  vec2 p = vYer.xy;
  // Verinin sınırında ve ayrıntılı dairenin kenarında uydu zeminine karış
  vec2 kn = min(p - sinir.xy, sinir.zw - p);
  float a = smoothstep(4.0, 70.0, min(kn.x, kn.y)) * (1.0 - smoothstep(0.72, 0.97, distance(p, odak.xy) / odak.z)) * derin.w;
  if (a <= 0.0) discard;
  if (yalnizGolge > 0.5) {
    derinlik();
    cikti = vec4(0.0, 0.0, 0.0, a * 0.26 * (1.0 - golgede(vYer, n)));
    return;
  }
  float piksel = max(length(fwidth(p)) * 0.6, 0.02);
  float yakin = 1.0 - smoothstep(0.06, 0.30, piksel);
  vec2 uv = (p - alan.xy) / alan.zw; uv.y = 1.0 - uv.y;
  vec2 y1 = (texture(yuzey1, uv).rg * 255.0 - 128.0) / 24.0;
  vec3 y2 = (texture(yuzey2, uv).rgb * 255.0 - 128.0) / 20.0;
  vec3 y4 = (texture(yuzey4, uv).rgb * 255.0 - 128.0) / 20.0;
  // Lekeler, boyları birbirinin katı olmayan ve döndürülmüş iki kopyadan: açık arazide desen tekrarı görünmesin
  const mat2 dn = mat2(0.819, 0.574, -0.574, 0.819);
  vec4 genis = clamp((texture(gurultu, p / 97.0) + texture(gurultu, dn * p / 331.0) - 1.0) * 0.75 + 0.5, 0.0, 1.0);
  vec4 iri = clamp((texture(gurultu, p / 17.0) + texture(gurultu, dn * p / 61.0) - 1.0) * 0.75 + 0.5, 0.0, 1.0);
  float uzak = smoothstep(0.15, 0.8, piksel); // uzaktan bakınca çizim değil uydunun rengi baskın
  vec4 orta = texture(gurultu, p / 4.3), ince = texture(gurultu, p / 0.9);
  float dal = (iri.r - 0.5) * 1.6 + (orta.b - 0.5) * 0.8;
  vec2 dx = dFdx(p), dy = dFdy(p);
  float karis = iri.g * 0.3 + orta.r * 0.7;
  float h = 0.0; // dokunun yüksekliği, kabartı için
  vec4 t;

  float kal = kenar(y1.g, piksel), asf = kenar(y1.r, piksel);
  vec3 c = vec3(0.5);
  if (max(kal, asf) < 1.0) { // asfaltın ve kaldırımın altında kalan yeri hesaplama
  // Boş arsa ve toprak: rengi uydudan, dokusu fotoğraftan
  vec3 uyduR = mix(vec3(dot(vRenk.rgb, vec3(0.3, 0.6, 0.1))), vRenk.rgb, 0.6 + 0.15 * uzak);
  vec3 toprakR = mix(uyduR, vec3(0.62, 0.55, 0.45), 0.60 - 0.30 * uzak);
  toprakR *= min(1.0, 0.66 / max(dot(toprakR, vec3(0.3, 0.6, 0.1)), 0.01)); // uyduda parlayan açık toprak bembeyaz çıkmasın
  float cakil = smoothstep(0.40, 0.62, genis.r * 0.55 + iri.b * 0.45);
  t = cakil < 1.0 ? dokuSerbest(D_TOPRAK, p, dx, dy, 4.0, karis) : vec4(0.0);
  if (cakil > 0.0) t = mix(t, dokuSerbest(D_CAKIL, p, dx, dy, 3.4, karis), cakil);
  c = toprakR * t.rgb * 2.0 * mix(vec3(0.96, 0.93, 0.88), vec3(1.03), cakil) * (0.88 + 0.24 * iri.r);
  c = mix(c, toprakR * (0.92 + 0.14 * genis.r), uzak * 0.6);
  h = t.a * 0.05;

  // Yeşillik: uydunun gördüğü yerde, haritadaki parklarda daha kesin; arsalarda seyrek kuru ot
  float park = kenar(y2.r + dal * 0.35, 0.25);
  float yesil = smoothstep(0.27, 0.45, vRenk.a + dal * 0.12 + 0.12 * park);

  // Yerin türü ve tonu 1 m'lik haritadan (fotoğraftan ya da avlu tahmininden); sınırı hafifçe dalgalanır
  vec2 pk = p + (vec2(iri.b, iri.g) - 0.5) * 0.12;
  pk = clamp(vec2(pk.x - alan.x, alan.y + alan.w - pk.y), vec2(1.5), alan.zw - 1.5);
  ivec2 ik = ivec2(pk);
  vec2 w = fract(pk) - 0.5;
  // Dokuz komşudan ağırlığı en çok olan türü seç: kenar basamak değil düzgün eğri olur
  vec3 wx = vec3(0.5 * (0.5 - w.x) * (0.5 - w.x), 0.75 - w.x * w.x, 0.5 * (0.5 + w.x) * (0.5 + w.x));
  vec3 wy = vec3(0.5 * (0.5 - w.y) * (0.5 - w.y), 0.75 - w.y * w.y, 0.5 * (0.5 + w.y) * (0.5 + w.y));
  float oy[12] = float[12](0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  float tonu[12] = float[12](0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  float agir[12] = float[12](0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  float serpinti = (ince.r * 0.5 + orta.g * 0.8 - 0.62) * 2.4 * yakin;
  int no = 0;
  for (int k = 0; k < 9; k++) {
    int i = k % 3, j = k / 3;
    vec2 r = texelFetch(yuzey3, ik + ivec2(i - 1, j - 1), 0).rg;
    int m = clamp(int(r.r * 255.0 / 25.0 + 0.5), 0, 10);
    if (m == 7 && r.g > 0.5) m = 11; // iki meydan taşının sınırı da düzgün çıksın
    float ag = wx[i] * wy[j];
    // toprak, ot ve çakıl döşemenin kenarına serpilir, döşeme döşemeyle düz çizgide buluşur
    oy[m] += ag * (m == 1 || m == 2 || m == 10 ? 1.0 + serpinti : 1.0);
    if (ag > agir[m]) { agir[m] = ag; tonu[m] = r.g; }
    if (oy[m] > oy[no]) no = m;
  }
  float tur = no == 11 ? 7.0 : float(no), ton = tonu[no];
  float cimli = 0.0;
  if (tur > 0.5) {
    float acik = 0.84 + 0.30 * ton;
    if (tur < 1.5) { // toprak avlu
      c *= 0.92 * acik;
      cimli = smoothstep(0.50, 0.75, iri.b * 0.8 + orta.r * 0.2) * 0.34;
    } else if (tur < 2.5) cimli = smoothstep(0.16, 0.34, iri.r * 0.5 + orta.b * 0.5) * 0.95;
    else if (tur < 3.5) { // beton
      t = mix(dokuSerbest(D_BETON, p, dx, dy, 3.0, karis), doku(D_KIRIK, p, dx, dy, 2.6), smoothstep(0.60, 0.68, iri.b) * 0.8);
      c = vec3(0.62, 0.595, 0.545) * t.rgb * 2.0 * acik * (0.84 + 0.30 * iri.r); h = t.a * 0.02;
      c *= 1.0 - 0.16 * yakin * (1.0 - karo(p / 3.4 + ton * 5.0, 0.006, piksel / 3.4));
    } else if (tur < 4.5) { // kilit parke
      t = doku(D_PARKE, p, dx, dy, 1.9);
      c = mix(vec3(0.60, 0.57, 0.53), vec3(0.62, 0.45, 0.38), step(0.62, fract(ton * 7.7))) * t.rgb * 2.0 * acik * (0.86 + 0.26 * iri.r); h = t.a * 0.03;
    } else if (tur > 9.5) { // sıkışmış toprak ve çakıl: tozlu arsa, tekerlek izleri, kıyıda köşede kuru ot
      float iz = smoothstep(0.42, 0.60, genis.g * 0.6 + iri.r * 0.4);
      t = mix(dokuSerbest(D_TOPRAK, p, dx, dy, 4.6, karis), dokuSerbest(D_CAKIL, p, dx, dy, 3.0, karis), 0.25 + 0.5 * iz);
      c = mix(vec3(0.70, 0.63, 0.52), vec3(0.64, 0.60, 0.53), iz) * mix(vec3(1.0), t.rgb * 2.0, 0.72) * (0.80 + 0.30 * ton) * (0.90 + 0.22 * iri.b); h = t.a * 0.035;
      cimli = 0.55 * smoothstep(0.60, 0.74, orta.b * 0.45 + genis.b * 0.55) * smoothstep(0.2, 0.7, 1.15 - ton);
    } else if (tur > 8.5) { // çiçeklik: renk öbekleri
      vec2 q = p / 0.34, g0 = floor(q), f0 = fract(q) - 0.5;
      vec2 rs = fract(sin(vec2(dot(g0, vec2(12.9898, 78.233)), dot(g0, vec2(39.35, 11.13)))) * 43758.5);
      float cc = 1.0 - smoothstep(0.24, 0.34 + piksel, length(f0 + (rs - 0.5) * 0.35));
      vec3 cr = iri.g < 0.42 ? vec3(0.80, 0.16, 0.18) : iri.g < 0.52 ? vec3(0.90, 0.70, 0.16) : iri.g < 0.62 ? vec3(0.86, 0.82, 0.86) : vec3(0.50, 0.24, 0.62);
      vec3 yaprak = vec3(0.17, 0.30, 0.10) * (0.7 + 0.7 * ince.g);
      c = mix(yaprak, cr * (0.8 + 0.4 * rs.x), mix(0.42, cc * step(0.22, rs.y), yakin)); h = cc * 0.05;
    } else if (tur > 7.5) { // bakımlı çim
      t = dokuSerbest(D_CIM, p, dx, dy, 2.6, karis);
      c = vec3(0.24, 0.37, 0.12) * t.rgb * 2.0 * (0.86 + 0.22 * iri.r) * (0.97 + 0.06 * step(0.5, fract((p.x * 0.88 + p.y * 0.47) / 2.4))); h = t.a * 0.05;
    } else if (tur > 6.5) { // meydan taşı: açık traverten ya da gri granit, koyu kuşaklı
      vec2 q = mat2(0.883, -0.469, 0.469, 0.883) * p;
      bool gri = ton > 0.5;
      t = doku(D_PLAKA, q, dx, dy, gri ? 1.8 : 1.4);
      bool duz = gri && ton < 0.65; // düz gri plaka (yeni meydan ve yaya caddesi)
      float kusak = 1.0 - min(karo(q / vec2(gri ? 9.0 : 6.0, gri ? 4.5 : 6.0), gri ? 0.035 : 0.028, piksel / 6.0), 1.0);
      c = mix(gri ? vec3(0.62, 0.62, 0.60) : vec3(0.76, 0.70, 0.61), gri ? vec3(0.78, 0.75, 0.69) : vec3(0.44, 0.41, 0.38), kusak) * t.rgb * 2.0 * (0.92 + 0.14 * iri.r); h = t.a * 0.012;
      if (duz) { vec2 g0 = floor(q / vec2(1.2, 0.45)); c = mix(vec3(0.53, 0.55, 0.57), vec3(0.40, 0.42, 0.45), 0.7 * step(0.9, fract(sin(dot(g0, vec2(12.9898, 78.233))) * 43758.5)) * yakin) * t.rgb * 2.0 * (0.92 + 0.14 * iri.r); }
    } else if (tur > 5.5) { // koşu pisti
      t = dokuSerbest(D_ASFALT, p, dx, dy, 2.0, karis);
      c = vec3(0.60, 0.25, 0.17) * mix(vec3(1.0), t.rgb * 2.0, 0.5) * (0.90 + 0.18 * iri.r); h = t.a * 0.004;
    } else { // asfalt avlu
      t = dokuSerbest(D_ASFALT, p, dx, dy, 4.0, karis);
      c = vec3(0.45, 0.445, 0.44) * t.rgb * 2.0 * acik * (0.86 + 0.28 * iri.r); h = t.a * 0.01;
    }
    yesil *= tur < 1.5 ? 0.45 : tur < 2.5 ? 1.0 : tur > 9.5 ? 0.25 : tur < 6.5 ? 0.1 : 0.0;
    park *= tur < 1.5 ? 0.35 : tur < 2.5 ? 1.0 : 0.0;
  }
  cimli = max(max(yesil, cimli), 0.80 * park * smoothstep(0.24, 0.40, iri.b * 0.5 + orta.r * 0.5));
  if (cimli > 0.01) {
    float kuru = clamp(genis.b * 0.8 + iri.b * 0.7 - 0.38 - 0.5 * smoothstep(0.35, 0.6, vRenk.a), 0.0, 1.0);
    t = mix(dokuSerbest(D_CIM, p, dx, dy, 2.6, karis), dokuSerbest(D_OT, p, dx, dy, 2.2, karis), smoothstep(0.4, 0.6, iri.r));
    vec3 cim = mix(vec3(0.27, 0.36, 0.13), vec3(0.46, 0.43, 0.24), kuru) * t.rgb * 2.0 * (0.82 + 0.34 * orta.r);
    float ka = smoothstep(0.25, 0.75, cimli + (t.a - 0.5) * 0.5 * yakin);
    c = mix(c, cim, ka); h = mix(h, t.a * 0.07, ka);
  }

  // Toprak yol: çakıllı, ortasında ot kalmış iki tekerlek izi
  float ty = kenar(y4.g + (orta.r - 0.5) * 0.7, max(piksel, 0.3));
  if (ty > 0.0) {
    t = dokuSerbest(D_CAKIL, p, dx, dy, 3.0, karis);
    vec3 yolC = mix(toprakR, vec3(0.66, 0.59, 0.48), 0.6) * t.rgb * 2.0 * (0.92 + 0.2 * iri.r);
    c = mix(c, yolC, ty * (1.0 - 0.45 * smoothstep(0.9, 1.4, y4.g) * yakin)); h = mix(h, t.a * 0.03, ty);
  }

  float dos = kenar(y2.g, piksel);
  if (dos > 0.0) {
    t = doku(D_PLAKA, p, dx, dy, 1.8);
    c = mix(c, vec3(0.67, 0.64, 0.58) * t.rgb * 2.0 * (0.84 + 0.28 * iri.r), dos * 0.95); h = mix(h, t.a * 0.015, dos);
  }

  float saha = kenar(y2.b, piksel);
  if (saha > 0.0) {
    vec3 sahaC = mix(vec3(0.24, 0.42, 0.20), vec3(0.28, 0.47, 0.22), step(0.5, fract(p.x / 10.0))) * (0.85 + 0.3 * orta.r);
    sahaC = mix(sahaC, vec3(0.9), (1.0 - smoothstep(0.07, 0.07 + piksel, abs(y2.b - 0.8))) * 0.8);
    c = mix(c, sahaC, saha); h *= 1.0 - saha;
  }

  }

  // Kaldırım: her sokakta tek tip döşeme (1 gri kilit parke, 2 plaka, 3 kırmızı parke, 4 kılavuz çizgili plaka) ve bordür taşı
  if (kal > 0.0 && asf < 1.0) {
    float ds = floor(texelFetch(yuzey3, ivec2(clamp(vec2(uv.x, uv.y) * alan.zw, vec2(0.0), alan.zw - 1.0)), 0).b * 5.1 + 0.5);
    bool plaka = abs(ds - 2.0) < 0.5 || ds > 3.5;
    t = plaka ? doku(D_PLAKA, p, dx, dy, 1.5) : doku(D_PARKE, p, dx, dy, 1.9);
    vec3 kalC = plaka ? vec3(0.66, 0.65, 0.62) : vec3(0.61, 0.60, 0.57);
    float serit1 = kenar(y1.r + 0.62, piksel); // bordüre bitişik koyu sıra
    if (abs(ds - 3.0) < 0.5) kalC = mix(vec3(0.60, 0.43, 0.36), kalC, serit1);
    else if (plaka) kalC *= 1.0 - 0.22 * serit1;
    if (ds > 3.5) kalC = mix(kalC, vec3(0.74, 0.60, 0.24), (1.0 - smoothstep(0.16, 0.16 + piksel, abs(y1.r + 1.25))) * 0.85);
    kalC *= t.rgb * 2.0 * (0.90 + 0.18 * iri.r);
    float bordur = kenar(y1.r + 0.24, piksel);
    float ek = 1.0 - smoothstep(0.0, 0.02 + piksel, abs(fract((p.x + p.y) / 0.9) - 0.5) * 0.9);
    vec3 borC = vec3(0.70, 0.69, 0.66) * (0.88 + 0.24 * ince.g) * (1.0 - 0.3 * ek * yakin);
    borC *= 1.0 - 0.45 * kenar(y1.r + 0.07, piksel);
    c = mix(c, mix(kalC, borC, bordur), kal); h = mix(h, t.a * 0.03 * (1.0 - bordur), kal);
  }

  // Asfalt: sık kullanılan yerde koyu, kenarında toz, yer yer çatlak
  if (asf > 0.0) {
    t = dokuSerbest(D_ASFALT, p, dx, dy, 4.0, karis);
    vec4 ct = doku(D_CATLAK, p, dx, dy, 3.6);
    float catlak = smoothstep(0.54, 0.64, genis.r * 0.5 + iri.b * 0.5);
    vec3 asfC = vec3(0.415, 0.412, 0.41) * mix(t.rgb, ct.rgb, catlak * 0.8) * 2.0 * (0.88 + 0.24 * iri.r);
    asfC *= mix(1.0, 0.86 + 0.28 * ince.g, yakin);
    asfC *= 1.0 - 0.10 * smoothstep(1.2, 2.6, y1.r);
    asfC = mix(asfC, vec3(0.50, 0.46, 0.40), 0.50 * (1.0 - smoothstep(0.0, 1.0, y1.r + dal * 0.4)));
    asfC *= mix(0.72, 1.0, smoothstep(0.0, 0.16, y1.r)); // bordür dibi
    c = mix(c, asfC, asf); h = mix(h, mix(t.a, ct.a, catlak) * 0.012, asf);
  }
  float detay = 1.0 - smoothstep(0.01, 0.07, piksel);
  if (detay > 0.0) n = normalize(mix(n, kabart(n, vYer, h), detay));

  // Bina dibinde ışık azalır
  c *= mix(0.66, 1.0, smoothstep(-0.3, 2.6, y4.r));
  float s = golgede(vYer, n);
  vec3 son = aydinlat(c, n, s);
  son += gece * vec3(1.0, 0.66, 0.32) * c * 0.55 * kal * (0.35 + 0.65 * smoothstep(0.35, 0.75, genis.r * 0.4 + iri.r * 0.6));
  float su = kenar(y4.b, max(piksel, 0.15)) * (1.0 - max(kal, asf));
  if (su > 0.0) {
    vec3 bak = normalize(goz - vYer);
    vec3 sn = normalize(vec3((vec2(orta.r, orta.b) - 0.5) * 0.10 * yakin + (vec2(iri.r, iri.b) - 0.5) * 0.04, 1.0));
    float yans = 0.08 + 0.75 * pow(1.0 - max(dot(bak, sn), 0.0), 3.0);
    vec3 suC = mix(vec3(0.13, 0.22, 0.22), vRenk.rgb * 0.55, 0.35) * mix(vec3(1.0), vec3(0.16, 0.20, 0.34), gece);
    vec3 gokC = mix(vec3(0.62, 0.74, 0.86), vec3(0.05, 0.07, 0.15), gece);
    son = mix(son, mix(suC, gokC, yans) * (0.6 + 0.4 * s), su);
  }
  derinlik();
  cikti = vec4(puslu(son, vW) * a, a);
}`;

export const CIZGI_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec3 yon; layout(location=2) in float tur; layout(location=3) in vec2 kose;
uniform mat4 matris;
out vec3 vYer; out vec3 vYon; flat out float vTur; out float vW; out vec2 vKose;
void main() { vYer = yer; vYon = yon; vKose = kose; vTur = tur; gl_Position = matris * vec4(yer, 1.0); vW = gl_Position.w; }`;
export const CIZGI_FS = `${BASLIK}
in vec3 vYer; in vec3 vYon; flat in float vTur; in float vW; in vec2 vKose;
out vec4 cikti;
${ORTAK}
${DERINLIK}
void main() {
  vec4 orta = texture(gurultu, vYer.xy / 2.7), ince = texture(gurultu, vYer.xy / 0.6);
  vec3 c = vec3(0.86, 0.85, 0.80);
  float a = 0.88 - 0.7 * smoothstep(0.45, 0.75, orta.r * 0.6 + ince.g * 0.4); // aşınmış boya
  if (vTur > 8.5) { // boyalı kaldırım: 9 kırmızı, 10 mavi bisiklet yolu, 11 sarı kenar çizgisi
    c = vTur > 10.5 ? vec3(0.84, 0.66, 0.16) : vTur > 9.5 ? vec3(0.20, 0.40, 0.66) : vec3(0.60, 0.25, 0.25);
    c *= 0.86 + 0.28 * ince.g; a = 0.96 - 0.25 * smoothstep(0.55, 0.8, orta.r);
  } else if (vTur > 5.5) { // şerit oku: 6 düz, 7 düz ve sağ, 8 düz ve sol
    vec2 k = vKose; if (vTur > 7.5) k.y = -k.y;
    float e = max(fwidth(k.x), 0.01), f = max(fwidth(k.y), 0.02);
    float govde = (1.0 - smoothstep(0.09, 0.09 + f, abs(k.y))) * step(k.x, 0.5);
    float bas = step(0.45, k.x) * (1.0 - smoothstep(-f, f, abs(k.y) - (1.0 - k.x) * 0.62));
    float ok = max(govde, bas);
    if (vTur > 6.5) { // yana dönen kol
      ok = max(ok, step(k.y, 0.0) * step(-0.62, k.y) * (1.0 - smoothstep(0.05, 0.05 + e, abs(k.x + 0.15 + k.y * 0.25))));
      ok = max(ok, step(k.y, -0.55) * (1.0 - smoothstep(-e, e, abs(k.x + 0.0) - (k.y + 1.0) * 0.45)));
    }
    a *= ok;
  } else if (vTur > 4.5) { // mezar: mermer çerçeve, ortası toprak, başta taş
    vec2 k = 1.0 - abs(vKose);
    float ic = smoothstep(0.10, 0.16, k.x) * smoothstep(0.24, 0.34, k.y);
    c = mix(vec3(0.82, 0.81, 0.78), vec3(0.42, 0.38, 0.27) * (0.7 + 0.6 * ince.g), ic * step(vKose.x, 0.72));
    a = 1.0;
  } else if (vTur > 3.5) { // onarım yaması: koyu asfalt, ziftli kenar
    vec2 k = 1.0 - abs(vKose);
    c = vec3(0.27, 0.27, 0.275) * (0.8 + 0.4 * ince.g);
    a = 0.62 * smoothstep(0.0, 0.05, min(k.x, k.y) + (orta.r - 0.5) * 0.04);
  } else if (vTur > 2.5) { // rögar kapağı
    float r = length(vKose), e = fwidth(r);
    vec2 q = abs(fract(vKose * 5.0) - 0.5);
    c = mix(vec3(0.30, 0.29, 0.28), vec3(0.20), step(0.32, max(q.x, q.y)));
    c = mix(c, vec3(0.52, 0.51, 0.49), smoothstep(0.80 - e, 0.80 + e, r));
    a = 1.0 - smoothstep(0.97 - e, 0.97 + e, r);
  } else if (vTur > 1.5) { c = vec3(0.50, 0.46, 0.43); a = 1.0; }
  else if (vTur > 0.5) { c = vec3(0.47, 0.43, 0.38) * (0.5 + ince.g); a = 0.95; }
  vec3 n = normalize(vYon);
  a *= derin.w;
  derinlik();
  cikti = vec4(puslu(aydinlat(c, n, golgede(vYer, n)), vW) * a, a);
}`;

// Sürülen arabanın yerdeki gölgesi ve gece farlarının aydınlattığı yer
export const LEKE_VS = `#version 300 es
layout(location=0) in vec3 yer; layout(location=1) in vec2 kose;
uniform mat4 matris; out vec2 vK;
void main() { vK = kose; gl_Position = matris * vec4(yer, 1.0); }`;
export const LEKE_FS = `#version 300 es
precision highp float;
in vec2 vK; uniform float far; out vec4 cikti;
void main() {
  if (far > 0.5) { // iki huni; vK.x: 0 arabada, 1 en uzakta
    float u = clamp(vK.x, 0.0, 1.0), w = 0.12 + 0.55 * u;
    float k = max(1.0 - abs(vK.y - 0.2) / w, 0.0) + max(1.0 - abs(vK.y + 0.2) / w, 0.0);
    cikti = vec4(vec3(1.0, 0.92, 0.72) * k * smoothstep(0.0, 0.12, u) * pow(1.0 - u, 1.2) * 0.85, 0.0);
  } else {
    vec2 q = smoothstep(vec2(1.0), vec2(0.55), abs(vK));
    cikti = vec4(0.0, 0.0, 0.0, 0.62 * q.x * q.y);
  }
}`;

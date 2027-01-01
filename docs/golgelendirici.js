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
uniform float kapali; // bulut: yağmurda 1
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
  float g = max(dot(n, GUNES), 0.0) * (1.0 - 0.82 * kapali);
  c *= 1.0 - 0.1 * kapali;
  vec3 gunduz = c * (mix(vec3(0.47, 0.53, 0.64), vec3(0.62, 0.65, 0.70), kapali) * (0.78 + 0.22 * n.z) + vec3(0.78, 0.70, 0.55) * g * s);
  vec3 geceC = c * vec3(0.20, 0.23, 0.36) * (0.70 + 0.45 * g * s);
  return mix(gunduz, geceC, gece) * mix(vec3(1.0), vec3(1.16, 0.96, 0.84), 2.4 * gece * (1.0 - gece)); // gün batarken sıcak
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
vec3 puslu(vec3 c, float w) { return mix(c, pus.rgb, mix(0.75, 0.9, kapali) * smoothstep(2.0 - 1.2 * kapali, 14.0 - 6.0 * kapali, w / pus.a)); }`;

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
    if (bicim > 3.5) { // renkli cam cephe: cam boyunca ince kayıtlar
      float sat = max(1.0, floor(L.y / 1.25 + 0.5));
      float dik = abs(fract(vUv.y / L.y * sat + 0.5) - 0.5) * L.y / sat;
      ic *= smoothstep(0.0, 0.03 + e.y, dik);
      vec2 goz2 = floor(vUv / L * vec2(adet, sat));
      float ton = fract(sin(dot(goz2 + vTohum, vec2(12.9, 78.2))) * 43758.5);
      c = mix(c * 0.45, c * (0.80 + 0.30 * ton + 0.25 * vUv.y / L.y), ic);
      yansima = gok * (0.22 + 0.60 * yalama) * ic;
      parlak += vec3(1.0, 0.80, 0.50) * ic * step(0.66, ton) * 0.6;
    } else if (bicim > 2.5) { // renkli cam korkuluk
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
uniform mat4 matris; uniform vec3 goz; uniform float yakinKes; // bundan yakın arabaları ayrıntılı model çizer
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
  if (distance(konum.xy, goz.xy) < yakinKes) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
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
uniform mat4 matris; uniform vec3 bakan;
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
  if (distance(bakan, agac.xyz + vec3(0.0, 0.0, boyu() * 0.6)) < boyu() * 0.45) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // kamera tacın içinde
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
  float k = derin.z < 0.0 ? 0.0 : min(1.2 * derin.z + 0.03 * w, 0.5 * w); // eksi: yer kendi derinliğini yazıyor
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
uniform vec4 alan; uniform vec4 sinir; uniform vec3 odak; uniform float yalnizGolge; uniform float islak;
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
#if UCUZ == 0
  if ((no == 7 || no == 11) && yakin > 0.0) { // iki meydan taşı çaprazda 1 m'lik basamak yapmasın: daha geniş çevreye bak
    float fark = 0.0, en7 = 0.0, en11 = 0.0;
    for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
      vec2 r = texelFetch(yuzey3, clamp(ik + ivec2(i, j), ivec2(0), ivec2(alan.zw) - 1), 0).rg;
      if (int(r.r * 255.0 / 25.0 + 0.5) != 7) continue;
      vec2 u = vec2(i, j) - w;
      float ag = exp(-dot(u, u) * 0.28);
      if (r.g > 0.5) { fark += ag; if (ag > en11) { en11 = ag; tonu[11] = r.g; } } else { fark -= ag; if (ag > en7) { en7 = ag; tonu[7] = r.g; } }
    }
    no = fark > 0.0 ? 11 : 7;
  }
#endif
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
  if (islak > 0.01) { // yağmurda yer koyulaşır, asfaltta gök ve ışıklar parlar
    float yol = max(asf, kal * 0.55);
    son *= 1.0 - islak * (0.16 + 0.24 * yol);
    vec3 bak = normalize(goz - vYer);
    float birikinti = smoothstep(0.42, 0.72, genis.b * 0.55 + iri.b * 0.55) * asf;
    vec3 sn = normalize(mix(n, vec3(0.0, 0.0, 1.0), birikinti) + vec3((ince.r - 0.5) * 0.10 * (1.0 - birikinti), (ince.g - 0.5) * 0.10 * (1.0 - birikinti), 0.0) * yakin);
    float yans = (0.05 + 0.95 * pow(1.0 - max(dot(bak, sn), 0.0), 5.0)) * yol * (0.45 + 0.55 * birikinti);
    vec3 gokC = mix(vec3(0.58, 0.64, 0.70), vec3(0.10, 0.10, 0.15) + vec3(0.28, 0.17, 0.07) * iri.r, gece);
    son = mix(son, gokC, clamp(yans * islak * 0.85, 0.0, 0.8));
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

// Araçlar (docs/arabamodel.js): boya, cam ve ışıklar. Yansıyan gökyüzü ve bina çizgisi temsilîdir.
export const ARABA_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec3 yon; layout(location=2) in vec3 loc; layout(location=3) in vec2 tur;
layout(location=4) in vec4 konum; layout(location=5) in vec4 durus; // eğim, yana yatma, direksiyon, tekerin dönüşü
layout(location=6) in vec4 boya; layout(location=7) in vec4 isik; // fren, sinyal (-1 sağ, 1 sol), far, kir
uniform mat4 matris; uniform vec3 gobek; uniform vec3 kay;
out vec3 vYer; out vec3 vYon; out vec3 vLoc; out vec2 vTur; flat out vec4 vBoya; flat out vec4 vIsik; out float vW;
void main() {
  vec3 p = yer, n = yon;
  if (tur.x > 3.5 && tur.x < 5.5) p *= 1.0 + boya.x; // büyük aracın tekeri
  if (tur.x > 7.5 && tur.x < 8.5) { // direksiyon simidi
    float a = durus.z * 7.0, c = cos(a), s = sin(a);
    p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
    p = vec3(p.x * 0.906 + p.z * 0.423, p.y, -p.x * 0.423 + p.z * 0.906) + gobek; n = vec3(n.x * 0.906 + n.z * 0.423, n.y, -n.x * 0.423 + n.z * 0.906);
  }
  if (durus.w != 0.0) { float c = cos(durus.w), s = sin(durus.w); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); }
  p.z += p.x * durus.x + p.y * durus.y; n.xy -= n.z * durus.xy;
  float c = cos(konum.w), s = sin(konum.w);
  vYer = konum.xyz + kay + vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  vYon = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  vLoc = loc; vTur = tur; vBoya = boya; vIsik = isik;
  gl_Position = matris * vec4(vYer, 1.0); vW = gl_Position.w;
}`;
export const ARABA_FS = `${BASLIK}
in vec3 vYer; in vec3 vYon; in vec3 vLoc; in vec2 vTur; flat in vec4 vBoya; flat in vec4 vIsik; in float vW;
uniform float icerden; uniform float zaman; uniform vec2 gosterge; uniform sampler2D plaka;
out vec4 cikti;
${ORTAK}
float rast(float k) { return fract(sin(k * 12.9898) * 43758.5453); }
// Boyaya vuran çevre: gökyüzü ve ufukta sokaktaki binalar; araç ilerledikçe kayar
vec3 cevre(vec3 r) {
  vec3 gok = mix(vec3(0.88, 0.90, 0.92), vec3(0.34, 0.51, 0.78), smoothstep(0.0, 0.75, r.z));
  float k = atan(r.y, r.x) * 5.0 + dot(vYer.xy, vec2(0.11, 0.083)), e = fwidth(k) + 0.02;
  float b = floor(k), f = fract(k), h = mix(0.12 + 0.34 * rast(b), 0.12 + 0.34 * rast(b + 1.0), smoothstep(1.0 - min(e, 0.5), 1.0, f));
  vec3 bina = mix(vec3(0.66, 0.60, 0.52), vec3(0.40, 0.38, 0.37), rast(b + 7.0)) * 0.85;
  float bosluk = smoothstep(h - 0.05, h + 0.05, r.z);
  vec3 c = mix(vec3(0.20, 0.20, 0.205), mix(bina, gok, bosluk), smoothstep(-0.10, 0.03, r.z));
  vec3 g = mix(vec3(0.03, 0.035, 0.05), mix(vec3(0.045, 0.045, 0.065) + vec3(0.55, 0.40, 0.20) * step(0.72, rast(b + 3.0)) * step(0.0, r.z) * (1.0 - bosluk), vec3(0.05, 0.07, 0.14), bosluk), smoothstep(-0.1, 0.03, r.z));
  return mix(c, g, gece);
}
float k4(vec2 p, vec2 a, vec2 b, vec2 e) { vec2 k = smoothstep(a - e, a + e, p) * (1.0 - smoothstep(b - e, b + e, p)); return k.x * k.y; }
float cz(float x, float yari, float e) { return (1.0 - smoothstep(yari, yari + e, abs(x))) * min(1.0, yari * 2.0 / e); }
void main() {
  float t = vTur.x;
  vec3 bak = normalize(goz - vYer), n = normalize(vYon);
  bool arka = dot(n, bak) < 0.0;
  if (arka) n = -n;
  vec3 e = fwidth(vLoc) + 1e-4, c = vBoya.rgb, isikli = vec3(0.0);
  float cila = 1.0, cam = 0.0, mat = 0.0;
  float yanip = step(0.5, fract(zaman * 1.4));
  if (t < 0.5) { // gövde sacı
    vec3 p = vLoc;
    float ay = abs(p.y), satir = floor(vBoya.a * 7.99), spor = step(0.5, vTur.y);
    if (icerden > 0.5 && (arka || (p.x < 0.98 && p.x > -1.9))) discard;
    bool yanYuz = ay > 0.8 && p.z < 0.93;
    if (yanYuz) {
      float z = smoothstep(0.27, 0.33, p.z) * (1.0 - smoothstep(0.90, 0.93, p.z));
      float d = max(max(cz(p.x - 0.86 + 0.05 * smoothstep(0.6, 0.3, p.z), 0.006, e.x), cz(p.x + 0.17 + 0.28 * spor, 0.006, e.x)), cz(p.x + 1.03 - 0.16 * smoothstep(0.75, 0.45, p.z), 0.006, e.x) * (1.0 - spor)) * z;
      d = max(d, cz(p.z - 0.305, 0.005, e.z) * step(-0.87, p.x) * step(p.x, 0.81));
      c *= 1.0 - 0.8 * d; cila *= 1.0 - d;
      float kol = max(k4(p.xz, vec2(-0.10, 0.795), vec2(0.08, 0.825), e.xz), k4(p.xz, vec2(-0.98, 0.795), vec2(-0.80, 0.825), e.xz) * (1.0 - spor));
      c = mix(c, c * 0.55 + 0.12, kol);
      n.z += 0.35 * (smoothstep(0.70, 0.735, p.z) - smoothstep(0.735, 0.80, p.z)) * step(ay, 2.0) * sign(1.0); // yandaki kıvrım
      float etek = 1.0 - smoothstep(0.285, 0.295, p.z);
      mat = max(mat, etek); c = mix(c, vec3(0.05), etek);
      float yan = k4(p.xz, vec2(1.02, 0.60), vec2(1.13, 0.63), e.xz);
      c = mix(c, vec3(0.9, 0.5, 0.1), yan); isikli += vec3(1.0, 0.45, 0.05) * yan * yanip * step(0.5, vIsik.y * sign(p.y));
    }
    if (spor > 0.5 && n.z > 0.5) { // kaput ve bagajda iki şerit
      float ser = k4(vec2(ay, 0.0), vec2(0.10, -1.0), vec2(0.34, 1.0), e.yz); c = mix(c, dot(c, vec3(0.33)) < 0.09 ? vec3(0.62) : vec3(0.035), ser);
    }
    if (p.x > 1.75) { // ön
      float far = step(p.x, 9.0) * k4(vec2(ay, p.z), vec2(0.43, 0.575 + 0.05 * smoothstep(0.4, 0.8, ay)), vec2(0.84, 0.675 + 0.05 * smoothstep(0.4, 0.85, ay)), e.yz + 0.004) * smoothstep(1.86, 1.89, p.x);
      vec2 m = vec2(mod(ay - 0.46, 0.17) - 0.085, p.z - 0.645);
      float goz1 = 1.0 - smoothstep(0.045, 0.055, length(m));
      c = mix(c, mix(vec3(0.20, 0.21, 0.23), vec3(0.85, 0.88, 0.9), goz1), far);
      isikli += far * vIsik.z * (vec3(1.0, 0.95, 0.82) * (0.5 + 1.3 * goz1));
      isikli += far * smoothstep(0.70, 0.74, ay) * vec3(1.0, 0.45, 0.05) * yanip * step(0.5, vIsik.y * sign(p.y));
      float gun = far * (1.0 - smoothstep(0.012, 0.02, abs(p.z - 0.595 - 0.05 * smoothstep(0.4, 0.8, ay)))); isikli += gun * step(0.05, vIsik.z) * vec3(0.8, 0.85, 0.9) * (1.0 - 0.4 * gece);
      float ug = step(1.95, p.x), izg = ug * k4(vec2(ay, p.z), vec2(-1.0, 0.545), vec2(0.41, 0.635), e.yz + 0.004), alt = ug * k4(vec2(ay, p.z), vec2(-1.0, 0.30), vec2(0.58 - 0.25 * (p.z - 0.3), 0.40), e.yz + 0.004);
      float tel = smoothstep(0.3, 0.7, abs(fract(p.z / 0.022) - 0.5) * 2.0) * step(e.z, 0.012);
      c = mix(c, vec3(0.03 + 0.05 * tel), max(izg, alt)); mat = max(mat, max(izg, alt) * 0.8);
      float kr = ug * (k4(vec2(ay, p.z), vec2(-1.0, 0.632), vec2(0.42, 0.642), e.yz)); c = mix(c, vec3(0.75), kr);
      float sis = ug * (1.0 - smoothstep(0.035, 0.042, length(vec2(ay - 0.68, p.z - 0.36)))); c = mix(c, vec3(0.6), sis); isikli += sis * vIsik.z * 0.5;
      float P = ug * k4(p.yz, vec2(-0.26, 0.425), vec2(0.26, 0.525), e.yz);
      c = mix(c, texture(plaka, vec2(0.5 + p.y / 0.52, (satir + clamp(1.0 - (p.z - 0.425) / 0.10, 0.02, 0.98)) / 10.0)).rgb * 0.92, P); cila *= 1.0 - 0.8 * P; mat = max(mat * (1.0 - P), 0.0);
    } else if (p.x > 0.98) { // kaput aralığı
      float d = cz(ay - 0.735 + 0.05 * (p.x - 1.0), 0.005, e.y) * step(0.7, n.z);
      c *= 1.0 - 0.75 * d;
      n.xy += normalize(vYon.xy + 1e-5) * 0.0;
    }
    if (p.x < -1.75) { // arka
      float ug = step(p.x, -1.96);
      float s = k4(vec2(ay, p.z), vec2(0.50, 0.70), vec2(0.92, 0.845), e.yz + 0.004) * (1.0 - smoothstep(-1.90, -1.87, p.x));
      if (spor > 0.5) s = k4(vec2(ay, p.z), vec2(-1.0, 0.845), vec2(0.90, 0.905), e.yz + 0.004) * (1.0 - smoothstep(-1.90, -1.87, p.x)); // boydan boya ince lamba
      float geri = s * k4(vec2(ay, p.z), vec2(0.50, 0.70), vec2(0.62, 0.755), e.yz), sin1 = s * k4(vec2(ay, p.z), vec2(0.62, 0.70), vec2(1.0, 0.755), e.yz);
      float dilim = 0.75 + 0.25 * smoothstep(0.2, 0.6, abs(fract(p.z / 0.03) - 0.5) * 2.0);
      vec3 cr = mix(mix(vec3(0.50, 0.02, 0.03) * dilim, vec3(0.8), geri), vec3(0.62, 0.22, 0.04), sin1);
      c = mix(c, cr, s);
      isikli += s * (1.0 - geri) * (1.0 - sin1) * vec3(1.0, 0.06, 0.05) * (vIsik.x * 1.0 + 0.45 * vIsik.z * gece);
      isikli += sin1 * vec3(1.0, 0.45, 0.05) * yanip * step(0.5, vIsik.y * sign(p.y));
      float bag = ug * max(cz(p.z - 0.60, 0.005, e.z) * step(ay, 0.8), cz(ay - 0.80, 0.005, e.y) * step(0.6, p.z) * step(p.z, 0.70));
      c *= 1.0 - 0.8 * bag;
      float alt = ug * (1.0 - smoothstep(0.37, 0.38, p.z)); c = mix(c, vec3(0.055), alt); mat = max(mat, alt);
      float ref = ug * k4(vec2(ay, p.z), vec2(0.6, 0.40), vec2(0.78, 0.425), e.yz); c = mix(c, vec3(0.6, 0.03, 0.03), ref);
      float egz = ug * k4(vec2(p.y, p.z), vec2(0.45, 0.29), vec2(0.6, 0.33), e.yz + 0.004); c = mix(c, vec3(0.5), egz);
      float P = ug * k4(p.yz, vec2(-0.26, 0.715), vec2(0.26, 0.815), e.yz);
      c = mix(c, texture(plaka, vec2(0.5 - p.y / 0.52, (satir + clamp(1.0 - (p.z - 0.715) / 0.10, 0.02, 0.98)) / 10.0)).rgb * 0.92, P); cila *= 1.0 - 0.8 * P;
      isikli += P * gece * 0.25;
      float kr = ug * k4(vec2(ay, p.z), vec2(-1.0, 0.835), vec2(0.36, 0.85), e.yz); c = mix(c, vec3(0.72), kr);
    }
    float kir = vIsik.w * (1.0 - smoothstep(0.25, 0.62, p.z)) * (0.5 + 0.7 * texture(gurultu, vec2(p.x * 0.7, p.z * 1.4) + vBoya.a).r) * step(abs(n.z), 0.8);
    c = mix(c, vec3(0.43, 0.38, 0.31), clamp(kir, 0.0, 0.5)); cila *= 1.0 - 0.8 * clamp(kir, 0.0, 1.0);
  } else if (t < 1.5) { // kabinin yanı: v = vLoc.z, çerçeve uzaklığı = vTur.y
    float x = vLoc.x, v = vLoc.z, ev = e.z, spor = step(0.85, abs(vLoc.y));
    float ic = smoothstep(0.075 - e.x, 0.075 + e.x, vTur.y) * smoothstep(0.05, 0.05 + ev, v) * (1.0 - smoothstep(-1.42, -1.42 + 0.03, -1.0 * x - 2.84 + 0.0));
    ic *= smoothstep(-1.36, -1.34, x);
    float orta = 1.0 - smoothstep(0.035, 0.035 + e.x, abs(x + 0.17 + 0.3 * spor)), ince = (1.0 - smoothstep(0.012, 0.012 + e.x, abs(x + 0.98))) * (1.0 - spor);
    float seffaf = ic * (1.0 - max(orta, ince));
    float bant = ic * max(orta, ince) + (1.0 - ic) * smoothstep(0.045, 0.05, vTur.y) * smoothstep(-1.40, -1.38, x);
    if (icerden > 0.5) { if (seffaf > 0.5) discard; c = vec3(0.42, 0.41, 0.39); cila = 0.0; }
    else { c = mix(c, vec3(0.025), bant); mat = max(mat, bant * 0.7); cam = seffaf; }
  } else if (t < 2.5) { // tavan ve camlar
    float w = vLoc.x, seffaf = 0.0;
    if (vLoc.z > 0.5) { float ser = k4(vec2(abs(vLoc.y) * 0.95, 0.0), vec2(0.16, -1.0), vec2(0.56, 1.0), e.yz); c = mix(c, dot(c, vec3(0.33)) < 0.09 ? vec3(0.62) : vec3(0.035), ser); }
    if (w > 1.0) seffaf = smoothstep(0.055, 0.055 + e.y, vTur.y) * smoothstep(1.03, 1.03 + e.x, w);
    else if (w < 0.0) seffaf = smoothstep(0.09, 0.09 + e.y, vTur.y) * (1.0 - smoothstep(-0.05, -0.05 + e.x, w)) * smoothstep(-0.96, -0.94, w);
    float cerceve = (w > 1.0 || w < 0.0) ? smoothstep(0.03, 0.035, vTur.y) * (1.0 - seffaf) : 0.0;
    if (icerden > 0.5) { if (seffaf > 0.5) discard; c = vec3(0.50, 0.49, 0.46); cila = 0.0; }
    else {
      c = mix(c, vec3(0.025), cerceve); mat = max(mat, cerceve * 0.6); cam = seffaf;
      if (w < 0.0) c = mix(c, c * 0.5, seffaf * step(abs(fract(w * 9.0) - 0.5), 0.03));
      if (w < 0.0 && w > -0.16) isikli += seffaf * step(abs(vLoc.y), 0.16) * vIsik.x * vec3(1.0, 0.05, 0.04); // üçüncü fren lambası
    }
  } else if (t < 3.5) { c = vec3(0.035); cila = 0.0; mat = 1.0; }
  else if (t < 4.5) { c = vec3(0.045 + 0.02 * vIsik.w); cila = 0.0; mat = 1.0; }
  else if (t < 5.5) { // beş kollu jant
    float r = length(vLoc.xz), a = atan(vLoc.z, vLoc.x), d = abs(mod(a, 1.2566) - 0.6283) * r;
    float kol = max(1.0 - smoothstep(0.10 + 0.05 * r, 0.13 + 0.05 * r, d), max(smoothstep(0.86, 0.90, r), 1.0 - smoothstep(0.2, 0.23, r)));
    float disk = (1.0 - smoothstep(0.66, 0.68, r)) * 0.22;
    c = mix(vec3(0.03 + disk), vec3(0.62, 0.63, 0.65), kol); cila = 0.6 * kol; mat = 1.0 - kol;
  } else if (t < 6.5) { if (icerden > 0.5) cila = 0.4; }
  else if (t < 7.5) { c = mix(vec3(0.27, 0.265, 0.26), vec3(0.16, 0.16, 0.165), smoothstep(0.80, 0.93, vLoc.z)) * (0.85 + 0.3 * texture(gurultu, vYer.xy * 9.0).g); cila = 0.0; mat = 0.6; }
  else if (t < 8.5) { c = vec3(0.13); cila = 0.12; }
  else if (t < 9.5) { // gösterge: solda devir, sağda hız; ortadaki ekranda ince çizgiler
    vec2 p = vLoc.xy; c = vec3(0.015); cila = 0.1;
    if (vLoc.z < 0.5) for (int i = 0; i < 2; i++) {
      vec2 m = (p - vec2(i == 0 ? 0.26 : 0.74, 0.46)) * vec2(2.55, 1.0);
      float r = length(m), a = atan(m.x, m.y), v = i == 0 ? gosterge.y : gosterge.x, ib = -2.2 + 4.4 * clamp(v, 0.0, 1.0);
      float tik = smoothstep(0.30, 0.31, r) * (1.0 - smoothstep(0.39, 0.40, r)) * step(abs(a), 2.25) * (1.0 - smoothstep(0.02, 0.05, abs(fract((a + 2.2) / 0.44 + 0.5) - 0.5)));
      vec2 u = vec2(sin(ib), cos(ib));
      float ibre = (1.0 - smoothstep(0.012, 0.022, abs(m.x * u.y - m.y * u.x))) * step(-0.04, dot(m, u)) * step(r, 0.34);
      isikli += tik * vec3(0.8, 0.85, 0.9) + ibre * vec3(1.0, 0.18, 0.08) + (1.0 - smoothstep(0.008, 0.02, abs(r - 0.42))) * vec3(0.12, 0.2, 0.3);
    } else {
      float yol = 1.0 - smoothstep(0.02, 0.035, abs(p.x - 0.5 - 0.06 * sin(p.y * 5.0)));
      isikli += vec3(0.05, 0.07, 0.10) + yol * vec3(0.10, 0.32, 0.62) + 0.05 * step(0.96, max(fract(p.x * 4.0 + zaman * 0.0), fract(p.y * 3.0 + vYer.x * 0.05)));
    }
  } else if (t > 10.5) { // midibüs: ölçüler metre
    vec3 p = vLoc; float ay = abs(p.y), satir = floor(vBoya.a * 7.99);
    vec2 E = e.xz + 0.003, F = e.yz + 0.003;
    if (p.x > 3.3 && (abs(vLoc.x) > 3.54 || ay < 0.98)) { // ön
      float on = k4(vec2(ay, p.z), vec2(-1.0, 1.22), vec2(0.94, 2.34), F);
      cam = on; c = mix(c, vec3(0.02), k4(vec2(ay, p.z), vec2(-1.0, 1.16), vec2(0.99, 2.68), F) * (1.0 - on));
      float T = k4(p.yz, vec2(-0.08, 1.30), vec2(0.86, 1.52), F); // camdaki hat tabelası
      vec3 tab = texture(plaka, vec2((p.y + 0.08) / 0.94, (8.0 + clamp((1.52 - p.z) / 0.22, 0.02, 0.98)) / 10.0)).rgb;
      cam *= 1.0 - T; cila *= 1.0 - T; c = mix(c, tab, T); isikli += T * tab * 0.45 * gece;
      float R = min(length(vec2(ay - 0.80, p.z - 0.86)), length(vec2(ay - 0.56, p.z - 0.84))), far = 1.0 - smoothstep(0.095, 0.10 + F.x, R), goz1 = 1.0 - smoothstep(0.05, 0.075, R);
      c = mix(c, vec3(0.05), k4(vec2(ay, p.z), vec2(0.42, 0.72), vec2(0.97, 0.99), F)); c = mix(c, mix(vec3(0.5), vec3(0.9), goz1), far);
      isikli += far * vIsik.z * vec3(1.0, 0.95, 0.82) * (0.4 + 1.3 * goz1) + k4(vec2(ay, p.z), vec2(0.88, 0.66), vec2(1.0, 0.71), F) * vec3(1.0, 0.45, 0.05) * yanip * step(0.5, vIsik.y * sign(p.y));
      float izg = k4(vec2(ay, p.z), vec2(-1.0, 0.78), vec2(0.36, 0.90), F) + 1.0 - smoothstep(0.42, 0.43, p.z); c = mix(c, vec3(0.04), min(izg, 1.0)); mat = max(mat, min(izg, 1.0));
      float P = k4(p.yz, vec2(-0.26, 0.55), vec2(0.26, 0.65), F); c = mix(c, texture(plaka, vec2(0.5 + p.y / 0.52, (satir + clamp((0.65 - p.z) / 0.10, 0.02, 0.98)) / 10.0)).rgb * 0.92, P); cila *= 1.0 - 0.8 * P;
    } else if (p.x < -3.3 && (abs(vLoc.x) > 3.54 || ay < 0.98)) { // arka
      cam = k4(vec2(ay, p.z), vec2(-1.0, 1.5), vec2(0.80, 2.36), F); c = mix(c, vec3(0.02), k4(vec2(ay, p.z), vec2(-1.0, 1.44), vec2(0.86, 2.42), F) * (1.0 - cam));
      float s = k4(vec2(ay, p.z), vec2(0.80, 0.78), vec2(0.96, 1.22), F), sin1 = s * step(1.08, p.z), geri = s * step(p.z, 0.87);
      c = mix(c, sin1 > 0.5 ? vec3(0.62, 0.24, 0.04) : geri > 0.5 ? vec3(0.75) : vec3(0.5, 0.02, 0.03), s);
      isikli += s * (1.0 - sin1) * (1.0 - geri) * vec3(1.0, 0.06, 0.05) * (vIsik.x + 0.45 * vIsik.z * gece) + sin1 * vec3(1.0, 0.45, 0.05) * yanip * step(0.5, vIsik.y * sign(p.y));
      float A = k4(p.yz, vec2(-0.6, 1.08), vec2(0.6, 1.30), F); c = mix(c, vec3(0.93), A * texture(plaka, vec2(0.5 - p.y / 1.2, (9.0 + clamp((1.30 - p.z) / 0.22, 0.02, 0.98)) / 10.0)).r);
      float alt = 1.0 - smoothstep(0.50, 0.51, p.z); c = mix(c, vec3(0.05), alt); mat = max(mat, alt);
      float P = k4(p.yz, vec2(-0.26, 0.72), vec2(0.26, 0.82), F); c = mix(c, texture(plaka, vec2(0.5 - p.y / 0.52, (satir + clamp((0.82 - p.z) / 0.10, 0.02, 0.98)) / 10.0)).rgb * 0.92, P); cila *= 1.0 - 0.8 * P;
    } else if (ay > 0.93 && p.z < 2.5) { // yanlar: cam şeridi, sağda önde kapı
      float dir = step(abs(fract((p.x + 3.25) / 1.24) - 0.5), 0.462), kapi = step(p.y, 0.0) * k4(p.xz, vec2(2.02, 0.42), vec2(2.92, 2.38), E);
      float bant = k4(p.xz, vec2(-3.36, 1.34), vec2(3.2, 2.32), E);
      cam = bant * dir * (1.0 - kapi); c = mix(c, vec3(0.02), bant * (1.0 - cam));
      float kc = kapi * k4(p.xz, vec2(2.08, 0.52), vec2(2.86, 2.32), E) * step(0.03, abs(p.x - 2.47)); c = mix(c, vec3(0.03), kapi); cam = max(cam, kc);
      float A = k4(p.xz, vec2(-1.15, 0.94), vec2(1.45, 1.24), E); // yan yazı
      c = mix(c, vec3(0.93), A * texture(plaka, vec2(0.5 + sign(-p.y) * (p.x - 0.15) / 2.6, (9.0 + clamp((1.24 - p.z) / 0.30, 0.02, 0.98)) / 10.0)).r);
      float d = max(cz(p.z - 0.72, 0.006, e.z), cz(p.z - 1.30, 0.006, e.z)) * (1.0 - kapi); c *= 1.0 - 0.6 * d;
      isikli += k4(p.xz, vec2(-3.45, 0.86), vec2(-3.38, 0.92), E) * vec3(0.9, 0.3, 0.02) * (0.15 + gece) + k4(p.xz, vec2(3.02, 0.86), vec2(3.12, 0.92), E) * vec3(1.0, 0.45, 0.05) * yanip * step(0.5, vIsik.y * sign(p.y));
    }
    isikli += cam * vec3(0.42, 0.36, 0.26) * gece * smoothstep(0.2, 0.6, vIsik.z) * (0.55 + 0.45 * smoothstep(1.3, 2.3, p.z)) * step(p.x, 3.3); // içerisi aydınlık
    float kir = vIsik.w * (1.0 - smoothstep(0.35, 0.9, p.z)) * (0.5 + 0.7 * texture(gurultu, vec2(p.x * 0.5, p.z * 1.2) + vBoya.a).r);
    c = mix(c, vec3(0.43, 0.38, 0.31), clamp(kir, 0.0, 0.4)); cila *= 1.0 - 0.8 * clamp(kir, 0.0, 1.0);
  } else { c = vec3(0.02); cila = 0.0; isikli += cevre(normalize(vec3(-bak.xy, 0.06 + (vYer.z - goz.z) * 0.6))) * 0.7; }
  n = normalize(n);
  float s = golgede(vYer + GUNES * 2.4, n); // kendi kaba gölgesinin dışından bak
  if (icerden > 0.5 && t > 6.5) s *= 0.55;
  vec3 r = reflect(-bak, n), yan = cevre(r);
  float fr = pow(1.0 - max(dot(n, bak), 0.0), 5.0);
  float alt = 0.62 + 0.38 * smoothstep(-0.6, 0.4, n.z); // yere bakan yüz koyulaşır
  vec3 son = aydinlat(c, n, s) * alt;
  float parla = pow(max(dot(r, GUNES), 0.0), 380.0) * s * (1.0 - gece);
  if (cam > 0.0) {
    // Koyu iç mekân, üstünde güçlü yansıma
    vec3 ic = mix(vec3(0.07, 0.08, 0.085), vec3(0.012, 0.014, 0.02), gece);
    son = mix(son, mix(ic, yan, 0.26 + 0.74 * fr) + parla * 2.0, cam);
    cila *= 1.0 - cam;
  }
  float guc = cila * (0.09 + 0.75 * fr);
  son = mix(son, yan, guc) + vec3(1.0, 0.96, 0.88) * parla * cila * 1.6 + mat * 0.03 * yan * (0.3 + fr);
  son += isikli * mix(0.85, 1.0, gece);
  cikti = vec4(puslu(min(son, vec3(1.3)), vW), 1.0);
}`;

// Araçların yerdeki gölgesi (güneş yönünde gövde ve kabin kutularının izi) ve gece farlarının aydınlattığı yer
export const LEKE_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec2 kose; layout(location=2) in vec2 gunes; layout(location=3) in vec3 govde; layout(location=4) in vec4 kabin;
uniform mat4 matris; out vec2 vK; out vec3 vYer; flat out vec2 vG; flat out vec3 vGovde; flat out vec4 vKabin;
void main() { vK = kose; vYer = yer; vG = gunes; vGovde = govde; vKabin = kabin; gl_Position = matris * vec4(yer, 1.0); }`;
export const LEKE_FS = `${BASLIK}
in vec2 vK; in vec3 vYer; flat in vec2 vG; flat in vec3 vGovde; flat in vec4 vKabin; out vec4 cikti;
${ORTAK}
float dik(vec2 p, vec2 y, float e) { vec2 k = smoothstep(y + e, y - e, abs(p)); return k.x * k.y; }
void main() {
  if (vGovde.x < 0.0) { // far: iki huni; vK.x: 0 arabada, 1 en uzakta
    float u = clamp(vK.x, 0.0, 1.0), w = 0.12 + 0.55 * u;
    float k = max(1.0 - abs(vK.y - 0.2) / w, 0.0) + max(1.0 - abs(vK.y + 0.2) / w, 0.0);
    cikti = vec4(vec3(1.0, 0.92, 0.72) * k * smoothstep(0.0, 0.12, u) * pow(1.0 - u, 1.2) * 0.75 * smoothstep(0.35, 0.8, gece), 0.0);
    return;
  }
  // vGovde: orta x, yarı boy, bel; vKabin: orta x, yarı boy, yarı en, tavan
  float g = 0.0;
  if (gece < 0.95) {
    for (int i = 0; i < 5; i++) {
      float h = mix(0.22, vGovde.z, float(i) / 4.0);
      g = max(g, dik(vK + vG * h - vec2(vGovde.x, 0.0), vec2(vGovde.y, 0.87), 0.02 + 0.05 * h));
      h = mix(vGovde.z, vKabin.w, float(i) / 4.0);
      float u = float(i) / 4.0;
      g = max(g, dik(vK + vG * h - vec2(vKabin.x, 0.0), vec2(vKabin.y + 0.55 * (1.0 - u) * (1.0 - u), mix(0.82, vKabin.z, u)), 0.02 + 0.05 * h));
    }
    g *= golgede(vYer, vec3(0.0, 0.0, 1.0)) * (1.0 - gece);
  }
  float ao = dik(vK - vec2(vGovde.x, 0.0), vec2(vGovde.y - 0.05, 0.78), 0.34);
  cikti = vec4(0.0, 0.0, 0.0, 1.0 - (1.0 - 0.52 * g) * (1.0 - 0.72 * ao));
}`;

// İnsanlar (ağ: docs/insan.js). Yürüyüş, koşu, el sallama ve telefon burada bükülür; `serim` 1 iken aynı ağ yere serilip gölge olur
export const INSAN_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec3 yon; layout(location=2) in vec3 tur; // parça, malzeme, aksesuar
layout(location=3) in vec4 konum; layout(location=4) in vec4 hareket; // evre, genlik, boy, aksesuarlar
layout(location=5) in vec4 sacR; layout(location=6) in vec4 tenR; layout(location=7) in vec4 ustR; layout(location=8) in vec4 altR; // w: poz, gölge ucunun yüksekliği, koşu, tohum
uniform mat4 matris; uniform float serim; uniform float zaman;
out vec3 vYer; out vec3 vYon; out vec3 vLoc; flat out float vMal; flat out float vAks; out vec3 vRenk; out float vW; flat out vec3 vDuz;
void don(inout vec3 p, inout vec3 n, vec2 m, float a) {
  float c = cos(a), s = sin(a); vec2 q = p.xz - m;
  p.xz = m + vec2(q.x * c - q.y * s, q.x * s + q.y * c); n.xz = vec2(n.x * c - n.z * s, n.x * s + n.z * c);
}
void main() {
  vec3 p = yer, n = yon; int parca = int(tur.x + 0.5), aks = int(tur.z + 0.5), kisi = int(hareket.w + 0.5);
  float evre = hareket.x, A = hareket.y, kosu = ustR.w, poz = sacR.w, z = zaman + altR.w * 40.0;
  vLoc = yer; vMal = tur.y; vAks = hareket.w; vW = 1.0; vDuz = vec3(0.0);
  vRenk = tur.y < 0.5 ? tenR.rgb : tur.y < 1.5 ? ustR.rgb : tur.y < 2.5 ? altR.rgb : tur.y < 3.5 ? mix(vec3(0.09, 0.08, 0.08), vec3(0.8), step(0.75, altR.w)) : tur.y < 4.5 ? sacR.rgb : mix(vec3(0.24, 0.13, 0.08), vec3(0.09, 0.1, 0.14), step(0.5, altR.w));
  if (aks != 0 && (aks & kisi) == 0) { vYer = vec3(0.0); vYon = vec3(0.0, 0.0, 1.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (parca == 1 || parca == 2) {
    float f = evre + (parca == 2 ? 3.14159 : 0.0), kal = A * sin(f) + 0.12 * kosu;
    float diz = A * (0.35 + 1.15 * max(cos(f), 0.0)) * (0.7 + 0.9 * kosu);
    if (p.z < 0.12) don(p, n, vec2(-0.02, 0.08), 0.5 * A * max(-sin(f), 0.0) * step(0.0, 0.08 - p.z) * -1.0);
    don(p, n, vec2(0.0, 0.48), -diz * (1.0 - smoothstep(0.43, 0.53, yer.z)));
    don(p, n, vec2(0.0, 0.92), kal * (1.0 - smoothstep(0.84, 0.96, yer.z)));
  } else if (parca == 3 || parca == 4) {
    float f = evre + (parca == 3 ? 3.14159 : 0.0), sag = parca == 4 ? 1.0 : 0.0;
    float omuz = A * 0.9 * sin(f), dirsek = 0.16 + A * 0.5 + 1.15 * kosu + A * 0.3 * sin(f);
    if (poz > 0.5 && poz < 1.5 && sag > 0.5) { omuz = 2.75 + 0.1 * sin(z * 7.0); dirsek = 0.35 + 0.4 * sin(z * 7.0); }
    else if (poz > 1.5 && poz < 2.5 && sag > 0.5) { omuz = 0.55; dirsek = 1.55; }
    else if (poz > 3.5) { omuz = 0.62 + A * 0.05 * sin(f); dirsek = 0.98; } // önünde yük taşır
    else if (poz > 2.5) { float k = max(sin(z * 0.7 + sag * 2.5), 0.0); omuz += k * 0.35; dirsek += k * (1.1 + 0.25 * sin(z * 5.0)); }
    don(p, n, vec2(0.0, 1.11), dirsek * (1.0 - smoothstep(1.06, 1.16, yer.z)));
    don(p, n, vec2(0.0, 1.41), omuz * (1.0 - smoothstep(1.36, 1.45, yer.z) * 0.6));
  } else if (parca == 5) { p.x *= 1.0 + 1.1 * A * abs(sin(evre)) * (1.0 - smoothstep(0.24, 0.9, p.z)); }
  if (parca == 0 || parca > 2) { // gövde omuzlara doğru hafifçe döner, koşarken öne eğilir, dururken nefes alır
    float b = A * 0.16 * sin(evre) * smoothstep(0.95, 1.35, p.z) * (1.0 - smoothstep(1.5, 1.6, yer.z)), c = cos(b), s = sin(b);
    p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
    if (p.z > 0.9) don(p, n, vec2(0.0, 0.95), -(0.03 * step(0.05, A) + 0.13 * kosu));
    if (yer.z > 1.52 && poz > 1.5 && poz < 2.5) don(p, n, vec2(0.0, 1.55), -0.4);
    p.x += 0.004 * sin(z * 1.6) * smoothstep(1.0, 1.3, yer.z) * step(yer.z, 1.45);
  }
  p.z -= 0.9 * (1.0 - cos(A * sin(evre))) * (1.0 - 0.5 * kosu) - kosu * 0.05 * abs(cos(evre));
  p *= hareket.z;
  float c = cos(konum.w), s = sin(konum.w);
  p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  vYon = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  if (serim > 0.5) { // güneşin tersine yere serilir; yerin eğimi gölge ucundaki yükseklikten
    vec2 u = -GUNES.xy / GUNES.z * mix(1.0, 0.12, gece);
    float k = max(p.z, 0.0);
    p = vec3(p.xy + u * k, 0.045 + tenR.w * k);
    vec4 a = matris * vec4(konum.xy, konum.z + 0.045, 1.0), b = matris * vec4(konum.xy + u, konum.z + 0.045 + tenR.w, 1.0), e = matris * vec4(konum.xy + vec2(-u.y, u.x), konum.z + 0.045, 1.0);
    vec3 A3 = a.xyz / a.w, B3 = b.xyz / b.w - A3, C3 = e.xyz / e.w - A3; // düzlemin ekrandaki derinliği: üst üste binen parçalar bir kez karartsın
    float dt = B3.x * C3.y - B3.y * C3.x; dt = abs(dt) < 1e-9 ? 1e-9 : dt;
    vec2 g = vec2(B3.z * C3.y - B3.y * C3.z, B3.x * C3.z - B3.z * C3.x) / dt;
    vDuz = vec3(g, A3.z - dot(g, A3.xy));
  }
  vYer = konum.xyz + p;
  gl_Position = matris * vec4(vYer, 1.0); vW = gl_Position.w;
}`.replace('uniform mat4 matris;', 'const vec3 GUNES = vec3(-0.405, -0.579, 0.707); uniform float gece;\nuniform mat4 matris;');
export const INSAN_FS = `${BASLIK}
in vec3 vYer; in vec3 vYon; in vec3 vLoc; flat in float vMal; flat in float vAks; in vec3 vRenk; in float vW; flat in vec3 vDuz;
uniform float serim; uniform vec2 ekran; out vec4 cikti;
${ORTAK}
void main() {
  if (serim > 0.5) {
    gl_FragDepth = gl_DepthRange.near + gl_DepthRange.diff * clamp(dot(vDuz, vec3(gl_FragCoord.xy / ekran * 2.0 - 1.0, 1.0)) * 0.5 + 0.5, 0.0, 1.0);
    cikti = vec4(0.0, 0.0, 0.0, mix(0.10 + 0.38 * golgede(vYer, vec3(0.0, 0.0, 1.0)), 0.35, gece));
    return;
  }
  gl_FragDepth = gl_FragCoord.z;
  vec3 c = vRenk, n = normalize(vYon), p = vLoc;
  int aks = int(vAks + 0.5);
  float e = fwidth(p.z) + 0.001;
  if (vMal < 0.5 && p.z > 1.52) { // yüz
    float on = step(0.05, p.x), ay = abs(p.y);
    float goz1 = on * (1.0 - smoothstep(0.8, 1.0 + e * 60.0, length(vec2((ay - 0.031) / 0.014, (p.z - 1.652) / 0.0065))));
    c = mix(c, mix(vec3(0.85), vec3(0.08, 0.05, 0.04), 1.0 - smoothstep(0.35, 0.6, abs(ay - 0.031) / 0.014)), goz1);
    float kas = on * (1.0 - smoothstep(0.003, 0.004 + e, abs(p.z - 1.674 + 0.3 * max(ay - 0.036, 0.0)))) * step(0.013, ay) * step(ay, 0.05);
    c = mix(c, vRenk * 0.3, kas * 0.8);
    float agiz = on * (1.0 - smoothstep(0.004, 0.006 + e, abs(p.z - 1.578))) * step(ay, 0.024);
    c = mix(c, (aks & 6) != 0 ? vec3(0.62, 0.26, 0.24) : vRenk * vec3(0.72, 0.5, 0.48), agiz * 0.8);
    if ((aks & 128) != 0) c = mix(c, vec3(0.13, 0.1, 0.09), on * step(ay, 0.034) * (1.0 - smoothstep(0.007, 0.009 + e, abs(p.z - 1.593 + ay * 0.15))));
    c = mix(c, c * vec3(1.05, 0.86, 0.82), 0.4 * on * (1.0 - smoothstep(0.0, 0.03, length(vec2(ay - 0.045, p.z - 1.61)))));
  } else if (vMal > 0.5 && vMal < 1.5) { // üst: önde fermuar, altta lastik
    float on = step(0.0, p.x) * step(abs(p.y), 0.2);
    c *= 1.0 - 0.45 * on * (1.0 - smoothstep(0.003, 0.004 + fwidth(p.y), abs(p.y))) * step(0.93, p.z) * step(p.z, 1.46);
    c *= 1.0 - 0.25 * (1.0 - smoothstep(0.955, 0.965, p.z)) * step(abs(p.y), 0.19);
  }
  if (vMal > 0.5) c *= 0.9 + 0.22 * texture(gurultu, p.yz * 1.7 + p.x).r;
  float s = golgede(vYer + GUNES * 0.35, n);
  float alt = 0.7 + 0.3 * smoothstep(0.0, 0.9, p.z) - 0.18 * smoothstep(0.0, 0.8, -n.z);
  vec3 bak = normalize(goz - vYer);
  float kenar = pow(1.0 - max(dot(n, bak), 0.0), 3.0);
  vec3 son = aydinlat(c, n, s) * alt + kenar * mix(vec3(0.10, 0.12, 0.15), vec3(0.03, 0.035, 0.06), gece) * (0.4 + 0.6 * s);
  cikti = vec4(puslu(min(son, vec3(1.2)), vW), 1.0);
}`;

// Oyundaki işaretler: gidilecek yerin ışık sütunu ve toplanan elmalar
export const ISARET_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in vec3 yon; layout(location=2) in vec3 renk;
layout(location=3) in vec3 eksenX; layout(location=4) in vec3 eksenY; layout(location=5) in vec3 eksenZ; layout(location=6) in vec3 konum; // duruşu: dönüş ve ölçek
uniform mat4 matris; out vec3 vYer; out vec3 vYon; out vec3 vRenk; out float vZ; out float vW;
void main() {
  vYer = konum + eksenX * yer.x + eksenY * yer.y + eksenZ * yer.z; vYon = normalize(eksenX) * yon.x + normalize(eksenY) * yon.y + normalize(eksenZ) * yon.z;
  vRenk = renk; vZ = yer.z; gl_Position = matris * vec4(vYer, 1.0); vW = gl_Position.w;
}`;
export const ISARET_FS = `${BASLIK}
in vec3 vYer; in vec3 vYon; in vec3 vRenk; in float vZ; in float vW; uniform float isikli; uniform vec3 boya; uniform float zaman; out vec4 cikti;
${ORTAK}
void main() {
  if (isikli > 0.5) {
    float k = pow(1.0 - vZ, 1.6) * (0.42 + 0.10 * sin(zaman * 3.0)) + 0.5 * (1.0 - smoothstep(0.0, 0.05, vZ));
    k += 0.18 * (1.0 - smoothstep(0.0, 0.03, abs(fract(vZ * 2.0 - zaman * 0.35) - 0.5))) * (1.0 - vZ);
    k *= mix(0.85, 0.45, gece);
    cikti = vec4(boya * k, k * 0.5);
    return;
  }
  if (vRenk.r > 5.0) { cikti = vec4(puslu(vRenk - 10.0, vW), 1.0); return; } // yanan lamba
  vec3 n = normalize(vYon), bak = normalize(goz - vYer);
  float par = pow(max(dot(reflect(-bak, n), GUNES), 0.0), 40.0);
  vec3 c = vRenk * (0.85 + 0.3 * texture(gurultu, vec2(atan(n.y, n.x) * 0.5, n.z * 0.2)).r);
  cikti = vec4(puslu(min(aydinlat(c, n, 1.0) + par * 0.7 * (1.0 - gece) + c * 0.22 * (1.0 - 0.6 * gece), vec3(1.2)), vW), 1.0);
}`;

// Lastik izleri, duman, kıvılcım ve yağmur (docs/efekt.js)
export const IZ_VS = `${BASLIK}
layout(location=0) in vec3 yer; layout(location=1) in float koyu; uniform mat4 matris; uniform vec3 goz; out float vK; out float vW;
void main() { gl_Position = matris * vec4(yer, 1.0); vW = distance(yer, goz); vK = koyu; }`;
export const IZ_FS = `${BASLIK}
in float vK; in float vW; out vec4 cikti;
void main() { cikti = vec4(0.0, 0.0, 0.0, vK * (1.0 - smoothstep(60.0, 150.0, vW))); }`;
export const TOZ_VS = `${BASLIK}
layout(location=0) in vec2 kose; layout(location=1) in vec4 yer; layout(location=2) in vec4 renk; layout(location=3) in vec4 ek; // boy | saydamlık | dönüş, ışıma, uzama
uniform mat4 matris; uniform vec3 goz; uniform vec3 sag; uniform vec3 ust; out vec2 vK; out vec4 vRenk; out float vIsima; out float vW;
void main() {
  float c = cos(ek.x), s = sin(ek.x); vec2 k = vec2(kose.x, kose.y * (1.0 + ek.z)); k = vec2(k.x * c - k.y * s, k.x * s + k.y * c) * yer.w;
  gl_Position = matris * vec4(yer.xyz + sag * k.x + ust * k.y, 1.0); vK = kose; vRenk = renk; vIsima = ek.y; vW = distance(yer.xyz, goz);
}`;
export const TOZ_FS = `${BASLIK}
in vec2 vK; in vec4 vRenk; in float vIsima; in float vW; out vec4 cikti;
${ORTAK}
void main() {
  float r = dot(vK, vK); if (r > 1.0) discard;
  float l = vIsima > 0.5 ? 1.0 : 0.72 + 0.5 * texture(gurultu, vK * 0.23 + vRenk.xy).r;
  float a = vRenk.a * (1.0 - r) * (vIsima > 0.5 ? 1.0 - r * 0.5 : l);
  vec3 c = vRenk.rgb * (vIsima > 0.5 ? 1.6 : mix(1.0, 0.24, gece) * (0.8 + 0.2 * vK.y));
  cikti = vec4(puslu(c, vW) * a, vIsima > 0.5 ? a * 0.15 : a);
}`;
export const YAGMUR_VS = `${BASLIK}
layout(location=0) in vec4 damla; uniform mat4 matris; uniform vec3 goz; uniform float zaman; uniform vec3 akis; out float vA;
void main() {
  vec3 kutu = vec3(26.0, 26.0, 13.0);
  vec3 p = mod(damla.xyz * kutu + akis * zaman * (0.85 + 0.3 * fract(damla.x * 91.0)) - goz, kutu) - kutu * 0.5 + goz + vec3(0.0, 0.0, 2.0);
  p -= akis * damla.w * 0.022; vA = 1.0 - damla.w * 0.8;
  gl_Position = matris * vec4(p, 1.0);
}`;
export const YAGMUR_FS = `${BASLIK}
in float vA; uniform float gece; uniform float yagis; out vec4 cikti;
void main() { float a = vA * yagis * 0.55; cikti = vec4(mix(vec3(0.82, 0.86, 0.92), vec3(0.42, 0.46, 0.58), gece) * a, a); }`;

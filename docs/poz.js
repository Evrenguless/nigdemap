// İnsanların duruşu: yürüyüş, koşu, zıplama ve oturma, konuşma, halay gibi pozlar. Ayağın basacağı yer seçilir, kalça ve diz ondan
// hesaplanır; böylece basan ayak yerde kaymaz. Sonuç 24 açılık bir dizidir, docs/golgelendirici.js içindeki INSAN_VS ağı buna göre büker.
import { AKS } from './insan.js';

// kL kR: kalça öne, dL dR: diz, bL bR: bilek (burun yukarı), in: leğenin inişi (m), ly: leğen dönüşü | oL oR: omuz öne, eL eR: dirsek, aL aR: kol yana,
// ge: gövde öne, gd: gövde dönüşü (sola) | by: baş sola, be: baş öne, yat: bütün gövde sola, yan: leğen sola (m), iL iR: ön kol içe, cL cR: bacak yana
export const [kL, kR, dL, dR, bL, bR, IN, LY, oL, oR, eL, eR, aL, aR, GE, GD, BY, BE, YAT, YAN, iL, iR, cL, cR] = Array.from({ length: 24 }, (_, i) => i);
export const POZ = { yok: 0, el: 1, telefon: 2, sohbet: 3, yuk: 4, cep: 5, kavusuk: 6, otur: 7, sev: 8, tepsi: 9, halay: 10, sut: 11, kaleci: 12, alkis: 13, sevinc: 14, esne: 15, kucak: 16, uzgun: 17, selam: 18, bel: 19, omuz: 20, zurna: 21 };

const [UST, ALT] = [0.44, 0.4]; // uyluk ve baldır (m, boy 1,74'e göre)
const KALCA = 0.92;
const BILEK = 0.08;
const PI2 = Math.PI * 2;
const yumusak = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const kar = (a, b, t) => a + (b - a) * t;

/** Bir adım çiftinde alınan yol (m): hızlandıkça hem adım uzar hem sıklaşır */
export const adimBoyu = (hiz, kosu, boy) => kar(1.22 * Math.max(hiz, 0.15) ** 0.47, 1.05 + 0.48 * hiz, kosu) * boy;

// Bileği kalçaya göre (x önde, z yerden) noktasına koy; egim: tabanın eğimi (burun yukarı +)
function bacak(P, sol, x, z, egim, inis) {
  const [k, d, b] = sol ? [kL, dL, bL] : [kR, dR, bR];
  const h = KALCA - inis - z;
  const D = Math.min(Math.hypot(x, h), UST + ALT - 0.0012);
  const diz = Math.PI - Math.acos(Math.max(-1, Math.min(1, (UST * UST + ALT * ALT - D * D) / (2 * UST * ALT))));
  const kalca = Math.atan2(x, h) + Math.acos(Math.max(-1, Math.min(1, (UST * UST + D * D - ALT * ALT) / (2 * UST * D))));
  P[k] = kalca;
  P[d] = diz;
  P[b] = Math.max(-1.1, Math.min(0.75, egim - kalca + diz));
}

// Yürürken ayağın bir andaki yeri. t: 0-1, 0'da topuk yere değer. Döner: [x, z, taban eğimi]
function yuruyenAyak(t, S, g) {
  const bas = 0.62; // basma süresi
  const on = S * 0.46;
  if (t < bas) {
    const q = t / bas;
    const x = on - S * q;
    const topuk = 0.34 * g * (1 - yumusak(0, 0.16, q)); // topuğun üstüne basar, sonra taban oturur
    const kalk = 0.95 * g * yumusak(0.62, 1, q) ** 1.3; // arkada topuk kalkar, burun yerde kalır
    return [x + 0.13 * (1 - Math.cos(kalk)), BILEK + 0.13 * Math.sin(kalk) + 0.02 * topuk, topuk - kalk];
  }
  const q = (t - bas) / (1 - bas);
  const u = q * q * (3 - 2 * q);
  const [x0, z0] = [on - S + 0.13 * (1 - Math.cos(0.95 * g)), BILEK + 0.13 * Math.sin(0.95 * g)];
  return [kar(x0, on, u), kar(z0, BILEK + 0.007, u) + 0.05 * g * Math.sin(Math.PI * Math.min(1, q * 1.25)) * (1 - q * 0.6), kar(-0.95 * g, 0.34 * g, yumusak(0, 0.75, q))];
}

// Koşarken: kısa basış, topuk kalçaya doğru çekilir, diz öne fırlar
function kosanAyak(t, S, g) {
  const bas = 0.34;
  const on = S * 0.42;
  if (t < bas) {
    const q = t / bas;
    const kalk = 0.9 * yumusak(0.5, 1, q);
    return [on - S * q + 0.13 * (1 - Math.cos(kalk)), BILEK + 0.13 * Math.sin(kalk), 0.12 * (1 - yumusak(0, 0.2, q)) - kalk];
  }
  const q = (t - bas) / (1 - bas);
  const u = yumusak(0.05, 0.92, q);
  const arka = Math.sin(Math.PI * q) ** 1.2;
  return [kar(on - S + 0.04, on + 0.16 * Math.sin(Math.PI * q), u) - 0.1 * Math.sin(Math.PI * Math.min(1, q * 2)), BILEK + 0.1 * (1 - q) + (0.24 + 0.22 * g) * arka * (1 - 0.45 * q), kar(-1.15, 0.12, yumusak(0.1, 0.9, q))];
}

const A = new Float32Array(24);
const B = new Float32Array(24);

function yuru(P, k, hiz) {
  P.fill(0);
  const f = (((k.evre / PI2) % 1) + 1) % 1;
  const g = Math.min(1, hiz / 1.3);
  const S = adimBoyu(hiz, 0, 1) * 0.62 * Math.min(1, hiz / 0.5 + 0.25);
  const kadin = k.kalip === 1 ? 1 : 0;
  const inis = 0.012 + 0.034 * g + 0.017 * g * Math.cos(4 * Math.PI * (f - 0.06)) + (k.yasli ? 0.03 : 0);
  P[IN] = inis;
  P[YAN] = 0.022 * g * Math.sin(PI2 * (f - 0.06)) * (1 + 0.5 * kadin);
  P[LY] = -0.1 * g * Math.cos(PI2 * f) * (1 + 0.4 * kadin);
  bacak(P, true, ...yuruyenAyak(f, S, g), inis);
  bacak(P, false, ...yuruyenAyak((f + 0.5) % 1, S, g), inis);
  const s = Math.cos(PI2 * (f - 0.03));
  const kol = (0.2 + 0.24 * g) * Math.min(1, g * 1.6) * (k.yasli ? 0.6 : 1);
  P[oL] = -kol * s - 0.02;
  P[oR] = kol * s - 0.02;
  P[eL] = 0.24 + 0.14 * g - 0.2 * g * s;
  P[eR] = 0.24 + 0.14 * g + 0.2 * g * s;
  P[aL] = P[aR] = 0.05 + 0.02 * kadin;
  P[iL] = P[iR] = 0.35;
  P[cL] = P[cR] = -0.035 * g * (1 + kadin);
  P[GE] = 0.03 + 0.02 * g + (k.yasli ? 0.16 : 0);
  P[GD] = 0.09 * g * s;
  P[BY] = -0.07 * g * s;
  P[BE] = -0.02 + 0.015 * Math.cos(4 * Math.PI * f) * g - (k.yasli ? 0.1 : 0);
}

function kos(P, k, hiz) {
  P.fill(0);
  const f = (((k.evre / PI2) % 1) + 1) % 1;
  const g = Math.min(1, hiz / 5.8);
  const S = Math.min(adimBoyu(hiz, 1, 1) * 0.34, 1.02);
  const inis = 0.075 + 0.035 * Math.cos(4 * Math.PI * (f - 0.17));
  P[IN] = inis;
  P[YAN] = 0.012 * Math.sin(PI2 * f);
  P[LY] = -0.16 * Math.cos(PI2 * f);
  bacak(P, true, ...kosanAyak(f, S, g), inis);
  bacak(P, false, ...kosanAyak((f + 0.5) % 1, S, g), inis);
  const s = Math.cos(PI2 * (f - 0.04));
  const kol = 0.55 + 0.35 * g;
  P[oL] = -0.12 - kol * s;
  P[oR] = -0.12 + kol * s;
  P[eL] = 1.55 - 0.25 * s;
  P[eR] = 1.55 + 0.25 * s;
  P[aL] = P[aR] = 0.16;
  P[iL] = P[iR] = 0.45;
  P[cL] = P[cR] = -0.06;
  P[GE] = 0.1 + 0.1 * g;
  P[GD] = 0.2 * s;
  P[BY] = -0.16 * s;
  P[BE] = -0.1;
}

// Ayakta: ağırlık bir bacaktan öbürüne geçer, arada bir çevreye bakılır
function dur(P, k, z) {
  P.fill(0);
  const t = z * 0.19 + (k.tohum ?? 0) * 20;
  const w = Math.tanh(3 * Math.sin(t)); // hangi bacakta
  const yas = k.yasli ? 1 : 0;
  P[IN] = 0.006 + 0.02 * yas;
  P[YAN] = 0.032 * w;
  const ek = 0.05 * (1 - Math.abs(w)) * 0.3;
  bacak(P, true, w > 0 ? 0 : 0.05, BILEK, 0, P[IN] + ek + (w < 0 ? 0.01 : 0));
  bacak(P, false, w > 0 ? 0.05 : 0, BILEK, 0, P[IN] + ek + (w > 0 ? 0.01 : 0));
  if (w > 0) P[dR] += 0.2 * w; else P[dL] -= 0.2 * w;
  if (w > 0) { P[kR] += 0.1 * w; P[bR] += 0.1 * w; } else { P[kL] -= 0.1 * w; P[bL] -= 0.1 * w; }
  P[cL] = 0.03 - P[YAN] / 0.84;
  P[cR] = 0.03 + P[YAN] / 0.84;
  P[oL] = 0.03 + 0.015 * Math.sin(z * 1.7);
  P[oR] = 0.03 + 0.015 * Math.sin(z * 1.7 + 0.5);
  P[eL] = 0.22;
  P[eR] = 0.26;
  P[aL] = P[aR] = 0.05 + 0.006 * Math.sin(z * 1.6);
  P[iL] = P[iR] = 0.4;
  P[GE] = 0.02 + 0.17 * yas + 0.006 * Math.sin(z * 1.6);
  P[YAT] = -0.012 * w;
  P[BY] = 0.45 * Math.tanh(2.5 * Math.sin(z * 0.33 + (k.tohum ?? 0) * 31)) * yumusak(0.2, 0.7, Math.sin(z * 0.21 + (k.tohum ?? 0) * 9));
  P[BE] = 0.02 - 0.1 * yas;
}

// Üstüne binen pozlar. z: saniye, t: poz başlayalı geçen süre
const yere = (P, inis, on = 0.02, arka = -0.02) => { P[IN] = inis; P[YAN] = 0; P[cL] = P[cR] = 0.07; bacak(P, true, on, BILEK, 0, inis); bacak(P, false, arka, BILEK, 0, inis); };
const UZERINE = {
  [POZ.el]: (P, k, z) => { const s = Math.sin(z * 8); P[oR] = 0.25; P[aR] = 2.5 + 0.06 * s; P[eR] = 0.55 + 0.32 * s; P[iR] = -1.45; P[YAT] = 0.03; P[BE] -= 0.06; },
  [POZ.telefon]: (P, k, z) => { P[oR] = 0.62; P[eR] = 1.75; P[iR] = 0.5; P[aR] = 0.06; P[BE] = 0.48; P[BY] = -0.12; P[oL] = 0.05 + 0.4 * yumusak(0.4, 0.8, Math.sin(z * 0.5)); },
  [POZ.sohbet]: (P, k, z) => {
    const q = (k.tohum ?? 0) * 17;
    const konusan = Math.sin(z * 0.45 + q) > -0.1 ? 1 : 0;
    const el1 = yumusak(0.1, 0.7, Math.sin(z * 0.9 + q)) * konusan;
    const el2 = yumusak(0.3, 0.8, Math.sin(z * 0.63 + q * 2)) * konusan;
    P[oR] += 0.42 * el1 + 0.1 * Math.sin(z * 4.1) * el1; P[eR] += (1.15 + 0.3 * Math.sin(z * 5.3)) * el1; P[iR] = kar(P[iR], -0.1, el1);
    P[oL] += 0.35 * el2 + 0.1 * Math.sin(z * 3.6) * el2; P[eL] += (1.1 + 0.28 * Math.sin(z * 4.7)) * el2; P[iL] = kar(P[iL], -0.1, el2);
    P[BY] *= 0.25; P[BE] = konusan ? 0.05 * Math.sin(z * 3.1) : 0.07 + 0.07 * Math.max(0, Math.sin(z * 2.2)); P[GD] += 0.07 * Math.sin(z * 1.1);
    k.agiz = konusan ? Math.max(0, Math.sin(z * 13) * 0.5 + Math.sin(z * 8.3) * 0.5) : 0;
  },
  [POZ.yuk]: (P) => { P[oL] = P[oR] = 0.5; P[eL] = P[eR] = 1.05; P[iL] = P[iR] = 0.42; P[aL] = P[aR] = 0.16; P[GE] = Math.max(P[GE] - 0.09, -0.06); P[GD] *= 0.3; },
  [POZ.cep]: (P) => { P[oL] = P[oR] = -0.18; P[eL] = P[eR] = 0.62; P[aL] = P[aR] = 0.24; P[iL] = P[iR] = 0.55; P[GE] += 0.03; },
  [POZ.kavusuk]: (P) => { P[oL] = 0.62; P[oR] = 0.52; P[eL] = P[eR] = 1.62; P[iL] = P[iR] = 1.18; P[aL] = P[aR] = 0.1; P[GE] -= 0.05; },
  [POZ.otur]: (P, k, z) => { // 45 cm'lik bankta
    P[IN] = 0.4; P[YAN] = 0; bacak(P, true, 0.4, BILEK, 0, 0.4); bacak(P, false, 0.36, BILEK, 0, 0.4); P[cL] = 0.12; P[cR] = 0.12;
    P[oL] = P[oR] = 0.42; P[eL] = P[eR] = 0.62; P[iL] = P[iR] = 0.35; P[aL] = P[aR] = 0.08; P[GE] = -0.06 + 0.01 * Math.sin(z * 1.5); P[BE] = 0;
  },
  [POZ.sev]: (P, k, z) => { // çömelip kedi sever
    yere(P, 0.42, 0.16, -0.14); P[bR] -= 0.45; P[GE] = 0.55; P[oR] = 0.62 + 0.12 * Math.sin(z * 3.2); P[eR] = 0.25 + 0.14 * Math.sin(z * 3.2 + 1); P[aR] = 0.02; P[iR] = 0.2; P[oL] = 0.75; P[eL] = 1.0; P[iL] = 0.5; P[BE] = 0.3; P[BY] = 0;
  },
  [POZ.tepsi]: (P, k) => { P[oR] = 0.55; P[eR] = 1.5; P[iR] = -0.05; P[aR] = 0.14; P[GD] *= 0.2; P[GE] = 0.01; P[YAT] += (k.denge ?? 0) * 0.05; P[oL] *= 0.7; P[aL] = 0.12 + Math.abs(k.denge ?? 0) * 0.5; },
  // Halay: sekiz vuruşta üç adım sağa, sol ayağı öne sallama, sağ ayağı öne sallama; eller yanındakilerle omuz hizasında
  [POZ.halay]: (P, k) => {
    const v = (((k.vurus ?? 0) % 4) + 4) % 4; // 0-4
    const c = k.cosku ?? 1;
    const q = v - Math.floor(v);
    const yay = Math.sin(Math.PI * q); // her vuruşta bir esneme
    yere(P, 0.03 + 0.05 * c * (1 - yay), 0, 0);
    const kaldir = (sol, n) => { bacak(P, sol, 0.05 + 0.34 * n, BILEK + 0.3 * n, 0.3 * n, P[IN]); P[sol ? cL : cR] = 0.02; };
    if (v < 1) { P[cR] = 0.07 + 0.22 * yay; bacak(P, false, 0, BILEK + 0.1 * yay, 0, P[IN]); } else if (v < 2) { P[cL] = 0.07 - 0.3 * yay; bacak(P, true, 0.1 * yay, BILEK + 0.1 * yay, 0, P[IN]); } else if (v < 3) kaldir(true, yay * c); else kaldir(false, yay * c);
    const sal = 0.16 * c * Math.sin(PI2 * v);
    P[aL] = P[aR] = 0.72 + 0.1 * yay * c; P[oL] = P[oR] = 0.1 + sal; P[eL] = P[eR] = 1.85; P[iL] = P[iR] = -1.3;
    P[GE] = -0.03 + 0.06 * (1 - yay) * c; P[GD] = 0.08 * Math.sin((PI2 * v) / 4) * c; P[BE] = -0.05; P[BY] = 0.15 * Math.sin(k.vurus ?? 0); P[YAT] = 0.03 * Math.sin((PI2 * v) / 4);
  },
  [POZ.sut]: (P, k, z, t) => { // topa vuruş: gerilme, savurma, devamı
    yere(P, 0.05, 0.02, -0.1);
    const g = yumusak(0, 0.18, t);
    const s = yumusak(0.2, 0.34, t);
    const son = yumusak(0.5, 0.85, t);
    P[kR] = kar(kar(-0.55 * g, 1.15, s), 0.05, son); P[dR] = kar(kar(1.35 * g, 0.18, s), 0.1, son); P[bR] = kar(-0.5, 0.05, son); P[cR] = 0.1;
    P[GE] = kar(kar(0, 0.16, s), 0.03, son); P[GD] = kar(0.25 * g, -0.3, s) * (1 - son); P[aL] = 0.9 * (1 - son) + 0.1; P[oL] = kar(-0.3, 0.7, s) * (1 - son); P[eL] = 0.4; P[aR] = 0.5 * (1 - son); P[oR] = kar(0.3, -0.5, s) * (1 - son); P[BE] = 0.25 * (1 - s);
  },
  [POZ.kaleci]: (P, k, z) => { // k.dal: -1 sağa, 1 sola uçuş (0-1 arası büyür)
    const u = k.dal ?? 0;
    const n = Math.abs(u);
    yere(P, 0.16 + 0.03 * Math.sin(z * 6), 0.06, 0.06); P[cL] = P[cR] = 0.24;
    P[GE] = 0.28 * (1 - n); P[oL] = P[oR] = kar(0.55, 0.2, n); P[eL] = P[eR] = kar(0.9, 0.15, n); P[aL] = kar(0.55, 2.5, n); P[aR] = kar(0.55, 2.5, n); P[iL] = P[iR] = -0.4 * (1 - n); P[YAT] = -1.25 * u; P[BE] = -0.15;
    if (n > 0.05) { P[IN] *= 1 - n; bacak(P, u > 0, 0, BILEK, -0.3, P[IN]); P[u > 0 ? kR : kL] = 0.7 * n; P[u > 0 ? dR : dL] = 1.0 * n; }
  },
  [POZ.alkis]: (P, k, z) => { const s = Math.max(0, Math.sin(z * 13 + (k.tohum ?? 0) * 6)); P[oL] = P[oR] = 0.72; P[eL] = P[eR] = 1.25; P[iL] = P[iR] = 0.62 + 0.3 * s; P[aL] = P[aR] = 0.18; P[BE] = -0.05; },
  [POZ.sevinc]: (P, k, z) => { const s = Math.abs(Math.sin(z * 5.5)); P[aL] = P[aR] = 2.55 + 0.15 * s; P[oL] = P[oR] = 0.15; P[eL] = P[eR] = 0.55 - 0.35 * s; P[iL] = P[iR] = -0.8; P[GE] = -0.1; P[BE] = -0.25; if (!k.hiz) { yere(P, 0.1 * (1 - s), 0.02, -0.02); P[IN] -= 0.13 * yumusak(0.5, 1, s); } k.agiz = 1; },
  [POZ.esne]: (P, k, z, t) => { const s = yumusak(0, 0.9, t) * (1 - yumusak(2.1, 2.9, t)); P[aL] = kar(P[aL], 2.75, s); P[aR] = kar(P[aR], 2.75, s); P[eL] = kar(P[eL], 0.5, s); P[eR] = kar(P[eR], 0.5, s); P[GE] -= 0.14 * s; P[BE] = -0.3 * s; P[YAT] = 0.1 * s * Math.sin(t * 2.2); k.agiz = s * 0.8; },
  [POZ.kucak]: (P) => { P[oL] = 0.48; P[oR] = 0.42; P[eL] = 1.55; P[eR] = 1.5; P[iL] = 1.02; P[iR] = 0.98; P[aL] = P[aR] = 0.14; P[GD] *= 0.3; P[BE] = 0.16; },
  [POZ.uzgun]: (P, k, z) => { P[BE] = 0.42 + 0.03 * Math.sin(z * 1.2); P[GE] += 0.14; P[oL] = P[oR] = 0.1; P[eL] = P[eR] = 0.12; P[BY] = 0.1 * Math.sin(z * 0.8); },
  [POZ.selam]: (P, k, z, t) => { const s = yumusak(0, 0.25, t) * (1 - yumusak(1, 1.4, t)); P[oR] = kar(P[oR], 0.55, s); P[eR] = kar(P[eR], 1.95, s); P[iR] = kar(P[iR], 0.85, s); P[aR] = kar(P[aR], 0.22, s); P[BE] = 0.3 * yumusak(0.15, 0.4, t) * (1 - yumusak(0.7, 1.2, t)); P[GE] += 0.1 * s; },
  [POZ.bel]: (P) => { P[oL] = P[oR] = -0.2; P[eL] = P[eR] = 1.35; P[aL] = P[aR] = 0.62; P[iL] = P[iR] = 0.95; },
  [POZ.omuz]: (P, k) => { const s = Math.sin((k.vurus ?? 0) * PI2); P[oL] = P[oR] = 0.45; P[eL] = P[eR] = 1.5; P[iL] = 0.7; P[iR] = 0.2; P[aL] = 0.25; P[aR] = 0.5 + 0.35 * Math.max(0, s); P[YAT] = 0.06 * s; P[YAN] = 0.03 * s; }, // davul
  [POZ.zurna]: (P, k) => { const s = Math.sin((k.vurus ?? 0) * Math.PI); P[oL] = 0.95; P[oR] = 0.72; P[eL] = 1.35; P[eR] = 1.75; P[iL] = P[iR] = 0.75; P[aL] = P[aR] = 0.16; P[GE] = -0.05 + 0.03 * s; P[BE] = -0.08; P[BY] = 0; P[YAT] = 0.04 * s; },
};

/** Kişinin duruşunu (k.P) bir adım ilerletir. zaman: saniye */
export function pozla(k, dt, zaman) {
  const P = (k.P ??= new Float32Array(24));
  const hiz = Math.abs(k.hiz ?? 0) / (k.boy || 1);
  const z = zaman + (k.tohum ?? 0) * 40;
  k.agiz = 0;
  // Yürüyüş, koşu ve ayakta duruş birbirine karışır
  const yur = k.yur ?? 0;
  if (yur < 0.995) dur(A, k, z); else A.fill(0);
  if (yur > 0.005) {
    yuru(B, k, Math.max(hiz, 0.35));
    if (k.kosu > 0.005) { const C = (k.C ??= new Float32Array(24)); kos(C, k, Math.max(hiz, 2.4)); for (let i = 0; i < 24; i++) B[i] += (C[i] - B[i]) * k.kosu; }
    for (let i = 0; i < 24; i++) A[i] += (B[i] - A[i]) * yur;
  }
  // Hızlanırken öne, yavaşlarken geriye; dönerken içe yatar
  A[GE] += k.ivme ?? 0;
  A[YAT] += k.viraj ?? 0;
  A[BY] += (k.viraj ?? 0) * 1.6;
  if (k.hava > 0.02) { // havada: dizler toplanır, kollar açılır
    const h = Math.min(1, k.hava / 0.3);
    bacak(A, true, 0.12 * h + 0.02, BILEK + 0.24 * h, -0.5 * h, A[IN]);
    bacak(A, false, -0.16 * h, BILEK + 0.16 * h, -0.8 * h, A[IN]);
    A[aL] = kar(A[aL], 0.8, h); A[aR] = kar(A[aR], 0.8, h); A[oL] = kar(A[oL], 0.5, h); A[oR] = kar(A[oR], -0.1, h); A[eL] = A[eR] = kar(A[eL], 0.7, h);
  } else if (k.cok > 0) { // yere inince çöker
    const c = k.cok * 0.16;
    const [xl, xr] = [A[kL] - A[dL] / 2, A[kR] - A[dR] / 2];
    bacak(A, true, 0.5 * xl, BILEK, 0, c); bacak(A, false, 0.5 * xr, BILEK, 0, c); A[IN] = c; A[GE] += k.cok * 0.35;
  }
  // Poz değişince eskisinden yumuşakça geçilir
  const poz = k.poz ?? 0;
  if (poz !== k.pozOnce) { k.pozOnce = poz; k.pozT = 0; (k.P0 ??= new Float32Array(24)).set(P); k.gecis = k.pozVar ? 0 : 1; k.pozVar = true; }
  k.pozT += dt;
  UZERINE[poz]?.(A, k, z, k.pozT);
  if (k.bakYon !== undefined) { A[BY] = Math.max(-1.15, Math.min(1.15, k.bakYon)) - A[GD]; A[BE] += k.bakEgim ?? 0; } // bir şeye bakıyor
  if (k.aks & AKS.etek && !poz) { A[kL] *= 0.9; A[kR] *= 0.9; }
  // Baş gövdeden yavaş döner
  k.basY = (k.basY ?? 0) + (A[BY] - (k.basY ?? 0)) * (1 - Math.exp(-dt * 9));
  A[BY] = k.basY;
  k.gecis = Math.min(1, k.gecis + dt / 0.28);
  if (k.gecis < 1) { const s = yumusak(0, 1, k.gecis); for (let i = 0; i < 24; i++) P[i] = k.P0[i] + (A[i] - k.P0[i]) * s; } else P.set(A);
  return P;
}

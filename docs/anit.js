// Kale, cami, türbe ve benzeri yapıların ağları: araclar/anit_modelle.py'nin yazdığı parçalardan (docs/veri/anit.json) kurulur.
import { TUR } from './golgelendirici.js';

const uz = (a) => Math.hypot(...a) || 1;
const birimle = (a) => { const b = uz(a); return a.map((v) => v / b); };
const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const fark = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * Parçalar (metre; x doğu, y kuzey, z yapının oturduğu yerden yukarı):
 *  ['p', halka, alt, üst, malzeme, üstün ölçeği, üst malzeme]  düşey ya da daralan gövde
 *  ['d', x, y, [[r, z]...], kenar sayısı, açı, malzeme, pürüzsüz mü]  kubbe, minare, külah gibi dönel biçimler
 *  ['y', [[x, y, z]...], malzeme]  düz yüzey (çatı yamacı)
 *  ['w', x, y, dış yön x, dış yön y, z, en, boy, iç malzeme, çerçeve malzemesi, kemer: 0 düz, 1 yuvarlak, 2 sivri]  pencere, kapı, niş
 */
export function anitKur(g, model, malzeme, z0, ucgenle) {
  const M = malzeme;
  g.tohum = 0;
  const yuzey = (k, n, m, uv) => {
    const [tur, ...renk] = M[m];
    const ilk = k.map((p, i) => g.kose([p[0], p[1], p[2] + z0], n, ...uv(p, i), 0, 0, tur, renk));
    return ilk;
  };
  const dort = (a, b, c, d, n, m, u0, u1, v0, v1) => {
    const ilk = yuzey([a, b, c, d], n, m, (p, i) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]][i]);
    g.dizin.push(ilk[0], ilk[1], ilk[2], ilk[0], ilk[2], ilk[3]);
  };
  const cokgen = (k, n, m) => { // düzlemdeki çokgen: kendi eksenlerinde üçgenlenir
    const u = Math.abs(n[2]) > 0.95 ? [1, 0, 0] : birimle([-n[1], n[0], 0]);
    const v = capraz(n, u);
    const ic = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    let d = k.map((p) => [ic(p, u), ic(p, v)]);
    if (d.reduce((t, p, i) => { const q = d[(i + 1) % d.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) { k = [...k].reverse(); d = d.reverse(); }
    const ilk = yuzey(k, n, m, (_, i) => d[i]);
    for (const i of ucgenle(d)) g.dizin.push(ilk[i]);
  };
  const kur = {
    p([, h, alt, ust, m, olcek = 1, mUst = m]) {
      const o = h.reduce((t, p) => [t[0] + p[0] / h.length, t[1] + p[1] / h.length], [0, 0]);
      const t = olcek === 1 ? h : h.map((p) => [o[0] + (p[0] - o[0]) * olcek, o[1] + (p[1] - o[1]) * olcek]);
      let s = 0;
      h.forEach((a, i) => {
        const j = (i + 1) % h.length;
        const b = h[j];
        const en = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (en < 0.02) return;
        const A = [...a, alt], B = [...b, alt], C = [...t[j], ust], D = [...t[i], ust];
        dort(A, B, C, D, birimle(capraz(fark(B, A), fark(D, A))), m, s, s + en, alt, ust);
        s += en;
      });
      cokgen(t.map((p) => [...p, ust]), [0, 0, 1], mUst);
    },
    d([, x, y, profil, n, aci, m, puruzsuz]) {
      const a0 = (aci * Math.PI) / 180;
      const yon = Array.from({ length: n + 1 }, (_, i) => a0 + (2 * Math.PI * i) / n);
      const dilim = M[m][0] === TUR.kursun ? Math.max(1, Math.round(24 / n)) : 0; // kurşun levha dikişleri
      const egim = profil.map((p, i) => { // profilin dışa bakan yönü
        const q = profil[Math.max(i - 1, 0)], r = profil[Math.min(i + 1, profil.length - 1)];
        return birimle([r[1] - q[1], q[0] - r[0]]);
      });
      for (let j = 0; j + 1 < profil.length; j++) {
        const [[r0, h0], [r1, h1]] = [profil[j], profil[j + 1]];
        const duz = birimle([h1 - h0, r0 - r1]);
        for (let i = 0; i < n; i++) {
          const [p, q] = [yon[i], yon[i + 1]];
          const nokta = (r, a, h) => [x + r * Math.cos(a), y + r * Math.sin(a), h];
          const k = [nokta(r0, p, h0), nokta(r0, q, h0), nokta(r1, q, h1), nokta(r1, p, h1)];
          const or = (p + q) / 2;
          const yk = (a, e) => [Math.cos(a) * e[0], Math.sin(a) * e[0], e[1]];
          const en = Math.max(r0, r1) * (q - p);
          const [u0, u1] = dilim ? [i * dilim, (i + 1) * dilim] : [i * en, (i + 1) * en];
          if (puruzsuz) {
            const [tur, ...renk] = M[m];
            const nn = [yk(p, egim[j]), yk(q, egim[j]), yk(q, egim[j + 1]), yk(p, egim[j + 1])];
            const ilk = k.map((c, e) => g.kose([c[0], c[1], c[2] + z0], nn[e], e === 1 || e === 2 ? u1 : u0, e > 1 ? h1 : h0, 0, 0, tur, renk));
            g.dizin.push(ilk[0], ilk[1], ilk[2], ilk[0], ilk[2], ilk[3]);
          } else dort(...k, yk(or, duz), m, u0, u1, h0, h1);
        }
      }
    },
    y([, k, m]) {
      let n = birimle(capraz(fark(k[1], k[0]), fark(k[2], k[0])));
      if (n[2] < 0) n = n.map((v) => -v);
      cokgen(k, n, m);
    },
    w([, x, y, nx, ny, z, en, boy, ic, cer, kemer]) {
      const u = [-ny, nx];
      const sekil = (e, b, d, alt) => {
        const yay = kemer === 0 ? 0 : kemer === 1 ? e / 2 : e * 0.72;
        const k = [[-e / 2, alt], [e / 2, alt], [e / 2, b - yay]];
        if (kemer === 1) for (let i = 1; i < 8; i++) { const a = (Math.PI * i) / 8; k.push([(Math.cos(a) * e) / 2, b - yay + (Math.sin(a) * e) / 2]); }
        if (kemer === 2) { // iki merkezli sivri kemer
          const R = (e * e / 4 + yay * yay) / e;
          for (let i = 1; i < 6; i++) { const h = (yay * i) / 5; const w = Math.sqrt(Math.max(R * R - h * h, 0)) - (R - e / 2); if (i < 5) k.push([w, b - yay + h]); }
          k.push([0, b]);
          for (let i = 4; i > 0; i--) { const h = (yay * i) / 5; const w = Math.sqrt(Math.max(R * R - h * h, 0)) - (R - e / 2); k.push([-w, b - yay + h]); }
        }
        k.push([-e / 2, b - yay]);
        return k.map(([s, h]) => [x + u[0] * s + nx * d, y + u[1] * s + ny * d, z + h]);
      };
      const pay = Math.min(0.28, en * 0.16);
      cokgen(sekil(en + 2 * pay, boy + pay, 0.05, -pay * 0.6), [nx, ny, 0], cer);
      cokgen(sekil(en, boy, 0.09, 0), [nx, ny, 0], ic);
    },
  };
  for (const p of model.p) kur[p[0]](p);
}

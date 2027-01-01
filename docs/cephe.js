// Sokak görüntüsüne bakılarak elle tanımlanan binalar (araclar/cepheler.json -> docs/veri/cephe.json).
// Kat sayısı, renkler, balkon ve pencere düzeni gerçeğine göre; ölçüler yaklaşıktır. Fotoğraf kullanılmaz, her şey ağ olarak çizilir.
import { TUR } from './golgelendirici.js';

// Cam biçimleri (docs/golgelendirici.js): tohumun üst üç biti
const CAM = { pencere: 0, vitrin: 1, balkon: 2, korkuluk: 3, giydirme: 4 };
const on = (v) => Math.round(v * 10) / 10;
const kemerBoyu = (w, bicim) => w * (bicim === 's' ? 0.62 : bicim === 'b' ? 0.22 : 0.5);

/** Bir binayı kurar. g: duvar, pencere ve balkon; ince: yalnızca yakında çizilen demir korkuluk (yoksa null) */
export function cepheKur(g, ince, b, ucgenle, kirmaCati) {
  const R = (k) => b.renk[k];
  let sira = 0;
  for (const k of b.kutle) {
    const [alt, ust] = k.z;
    const z0 = b.z / 10;
    const saplama = k.panel ? 128 : 0; // kaplama derzleri
    const DUVAR = k.tas ? TUR.tas : TUR.kaplama; // kesme taş ya da sıva
    k.h.forEach((a, i) => {
      const c = k.h[(i + 1) % k.h.length];
      const en = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const u = [(c[0] - a[0]) / en, (c[1] - a[1]) / en];
      const n = [u[1], -u[0], 0];
      const P = (s, d, z) => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d, z0 + z];
      const duvar = (s0, s1, y0, y1, d, renk) => {
        if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
        g.tohum = saplama;
        g.dortgen([[P(s0, d, y0), s0, y0], [P(s1, d, y0), s1, y0], [P(s1, d, y1), s1, y1], [P(s0, d, y1), s0, y1]], n, 0, 0, DUVAR, renk);
      };
      // Duvara dik yüz; yon: 1 ise sağa (s artan yöne) bakar
      const ayni = (renk) => (renk === R(k.r) ? DUVAR : TUR.kaplama); // duvarla aynı renkteki çıkıntı duvarın malzemesinden
      const yan = (s, d0, d1, y0, y1, yon, renk, q = g) => {
        q.tohum = 0;
        const [p, r] = yon > 0 ? [d1, d0] : [d0, d1];
        q.dortgen([[P(s, p, y0), 0, y0], [P(s, r, y0), d1 - d0, y0], [P(s, r, y1), d1 - d0, y1], [P(s, p, y1), 0, y1]], [u[0] * yon, u[1] * yon, 0], 0, 0, ayni(renk), renk);
      };
      const yatay = (s0, s1, d0, d1, z, yon, renk, q = g) => {
        q.tohum = 0;
        const [p, r] = yon > 0 ? [d1, d0] : [d0, d1];
        q.dortgen([[P(s0, p, z), s0, 5], [P(s1, p, z), s1, 5], [P(s1, r, z), s1, 6], [P(s0, r, z), s0, 6]], [0, 0, yon], 0, 0, TUR.kaplama, renk);
      };
      const kutu = (s0, s1, y0, y1, d0, d1, renk, q = g) => {
        q.tohum = 0;
        q.dortgen([[P(s0, d1, y0), s0, y0], [P(s1, d1, y0), s1, y0], [P(s1, d1, y1), s1, y1], [P(s0, d1, y1), s0, y1]], n, 0, 0, ayni(renk), renk);
        yan(s0, d0, d1, y0, y1, -1, renk, q);
        yan(s1, d0, d1, y0, y1, 1, renk, q);
        yatay(s0, s1, d0, d1, y1, 1, renk, q);
        yatay(s0, s1, d0, d1, y0, -1, renk, q);
      };
      const cam = (s0, w, y0, h, d, bicim, renk) => {
        [w, h] = [on(w), on(h)];
        if (w < 0.2 || h < 0.2) return;
        g.tohum = bicim * 32 + ((sira += 7) % 32);
        g.dortgen([[P(s0, d, y0), 0, 0], [P(s0 + w, d, y0), w, 0], [P(s0 + w, d, y0 + h), w, h], [P(s0, d, y0 + h), 0, h]], n, w, h, TUR.pencere, renk);
      };
      const camYan = (s, d0, d1, y0, h, yon, bicim, renk) => {
        const w = on(d1 - d0);
        g.tohum = bicim * 32 + ((sira += 7) % 32);
        const [p, r] = yon > 0 ? [d1, d0] : [d0, d1];
        g.dortgen([[P(s, p, y0), 0, 0], [P(s, r, y0), w, 0], [P(s, r, y0 + on(h)), w, on(h)], [P(s, p, y0 + on(h)), 0, on(h)]], [u[0] * yon, u[1] * yon, 0], w, on(h), TUR.pencere, renk);
      };
      // Cepheye koşut çokgen levha: alınlık, kemer
      const levha = (p, d, kal, renk) => {
        for (const [q, yon] of [[d, 1], [d - kal, -1]]) {
          g.tohum = 0;
          const ilk = p.map(([s, y]) => g.kose(P(s, q, y), n.map((v) => v * yon), s, y, 0, 0, DUVAR, renk));
          for (const t of ucgenle(p)) g.dizin.push(ilk[t]);
        }
        p.forEach(([s, y], j) => {
          const [s1, y1] = p[(j + 1) % p.length];
          const l = Math.hypot(s1 - s, y1 - y) || 1;
          const m = [(u[0] * (y1 - y)) / l, (u[1] * (y1 - y)) / l, -(s1 - s) / l];
          g.dortgen([[P(s, d, y), 0, 5], [P(s, d - kal, y), kal, 5], [P(s1, d - kal, y1), kal, 6], [P(s1, d, y1), 0, 6]], m, 0, 0, TUR.kaplama, renk);
        });
      };
      // Kemerin sağdan sola noktaları. bicim: y yuvarlak, s sivri, b basık; e: dışa kayma
      const kemer = (s, w, y, bicim, e = 0) => {
        const a = w / 2;
        const r = kemerBoyu(w, bicim);
        const dis = (x, t) => [s + a + x * (1 + e / a), y + t * (1 + e / r)];
        if (bicim !== 's') return Array.from({ length: 9 }, (_, j) => dis(a * Math.cos((j * Math.PI) / 8), r * Math.sin((j * Math.PI) / 8)));
        const R1 = (a * a + r * r) / (2 * a);
        const son = Math.asin(r / R1);
        const sag = Array.from({ length: 5 }, (_, j) => [a - R1 + R1 * Math.cos((son * j) / 4), R1 * Math.sin((son * j) / 4)]);
        return [...sag, ...sag.slice(0, 4).reverse().map(([x, t]) => [-x, t])].map(([x, t]) => dis(x, t));
      };
      // Kemerli cam: y0 eşik, h düz kısmın boyu
      const kemerCam = (s, w, y0, h, d, bicim, renk, giydirme) => {
        const [L, H] = [on(w), on(h + kemerBoyu(w, bicim))];
        g.tohum = (giydirme ? CAM.giydirme : CAM.pencere) * 32 + ((sira += 7) % 32);
        const p = [[s, y0], [s + w, y0], ...kemer(s, w, y0 + h, bicim)];
        const ilk = p.map(([a1, y]) => g.kose(P(a1, d, y), n, ((a1 - s) * L) / w, ((y - y0) * H) / (h + kemerBoyu(w, bicim)), L, H, TUR.pencere, renk));
        for (let j = 1; j < ilk.length - 1; j++) g.dizin.push(ilk[0], ilk[j], ilk[j + 1]);
      };
      const kemerSove = (s, w, y0, h, d, bicim, renk, e) => {
        kutu(s - e, s, y0, y0 + h, d, d + 0.12, renk);
        kutu(s + w, s + w + e, y0, y0 + h, d, d + 0.12, renk);
        kutu(s - e - 0.06, s + w + e + 0.06, y0 - 0.2, y0, d, d + 0.18, renk);
        levha([...kemer(s, w, y0 + h, bicim, e), ...kemer(s, w, y0 + h, bicim).reverse()], d + 0.12, 0.12, renk);
      };
      const sove = (s0, s1, y0, y1, d, renk) => { // pencerenin çevresinde 18 cm'lik çıkıntılı çerçeve
        const e = 0.18;
        kutu(s0 - e, s1 + e, y1, y1 + e, d, d + 0.1, renk);
        kutu(s0 - e, s1 + e, y0 - e, y0, d, d + 0.1, renk);
        kutu(s0 - e, s0, y0, y1, d, d + 0.1, renk);
        kutu(s1, s1 + e, y0, y1, d, d + 0.1, renk);
      };
      const demir = (s0, s1, y, d) => { // pencere önü demir korkuluk
        if (!ince) return;
        const renk = [44, 46, 50];
        kutu(s0, s1, y + 0.95, y + 1, d + 0.06, d + 0.12, renk, ince);
        kutu(s0, s1, y + 0.05, y + 0.09, d + 0.06, d + 0.12, renk, ince);
        const m = Math.max(3, Math.round((s1 - s0) / 0.16));
        ince.tohum = 0;
        for (let j = 0; j <= m; j++) {
          const s = s0 + ((s1 - s0 - 0.03) * j) / m;
          ince.dortgen([[P(s, d + 0.1, y + 0.07), 0, 5], [P(s + 0.03, d + 0.1, y + 0.07), 0, 5], [P(s + 0.03, d + 0.1, y + 0.97), 0, 5], [P(s, d + 0.1, y + 0.97), 0, 5]], n, 0, 0, TUR.kaplama, renk);
        }
      };

      const yuz = k.yuz?.[i] ?? {};
      let z = alt || -4;
      const olcek = yuz.boy ? en / yuz.boy : 1; // kutu, kalkan ve tabelaların yazıldığı cephe boyu
      for (const t of yuz.bant ?? []) {
        duvar(0, en, z, t.z, 0, R(k.r));
        const top = t.kol.reduce((v, [, w]) => v + w, 0);
        let s0 = 0;
        const kol = t.kol.map(([ad, w]) => { const q = { d: 0, ...b.tip[ad], s0, s1: s0 + (w * en) / top }; s0 = q.s1; return q; });
        z = t.z + t.n * t.kh;
        kol.forEach((q, j) => {
          const renkler = [...(q.r ?? k.r)].map(R);
          const [sol, sag] = [kol[j - 1]?.d ?? 0, kol[j + 1]?.d ?? 0];
          if (renkler.length === 1) duvar(q.s0, q.s1, t.z, z, q.d, renkler[0]);
          else for (let m = 0; m < t.n; m++) duvar(q.s0, q.s1, t.z + m * t.kh, t.z + (m + 1) * t.kh, q.d, renkler[(m + (q.kay ?? 0)) % renkler.length]);
          if (q.d > sol) yan(q.s0, sol, q.d, t.z, z, -1, renkler[0]);
          if (q.d > sag) yan(q.s1, sag, q.d, t.z, z, 1, renkler[0]);
          if (q.d > 0) { yatay(q.s0, q.s1, 0, q.d, z, 1, renkler[0]); yatay(q.s0, q.s1, 0, q.d, t.z, -1, renkler[0]); }
          if (!q.t) return;
          const G = q.s1 - q.s0;
          const cr = q.cr ? R(q.cr) : [236, 236, 232];
          for (let m = 0; m < t.n; m++) {
            if (q.a && q.a[m % q.a.length] === '0') continue;
            const y = t.z + m * t.kh;
            if (q.t === 'v') { cam(q.s0 + 0.12, G - 0.24, y + 0.15, (q.h ?? t.kh - 0.9), q.d + 0.02, CAM.vitrin, cr); continue; }
            if (q.t === 'c') { cam(q.s0 + 0.08, G - 0.16, y + (q.e ?? 0.9), q.h ?? t.kh - 1.1, q.d + 0.02, CAM.balkon, cr); continue; }
            const adet = q.n ?? 1;
            const w = Math.min(q.w ?? 1.5, G / adet - 0.3);
            const [h, e] = q.t === 'p' ? [q.h ?? 1.4, q.e ?? 0.95] : [q.h ?? 2.2, q.e ?? 0.15];
            for (let l = 0; l < adet; l++) {
              const s = q.s0 + (G * (l + 0.5)) / adet - w / 2;
              if (q.km) { // kemerli pencere ya da kapı
                kemerCam(s, w, y + e, h, q.d + 0.02, q.km, cr, q.g);
                if (q.sv) kemerSove(s, w, y + e, h, q.d, q.km, R(q.sv), q.se ?? 0.24);
                continue;
              }
              cam(s, w, y + e, h, q.d + 0.02, q.g ? CAM.giydirme : CAM.pencere, cr);
              if (q.sv) sove(s, s + on(w), y + e, y + e + on(h), q.d, R(q.sv));
              if (q.al) { // üstünde üçgen alınlık
                const [a, c, t] = [s - 0.32, s + w + 0.32, y + e + h + 0.2];
                kutu(a, c, t, t + 0.14, q.d, q.d + 0.2, R(q.al));
                levha([[a, t + 0.14], [c, t + 0.14], [(a + c) / 2, t + 0.14 + (c - a) * 0.24]], q.d + 0.16, 0.16, R(q.al));
              }
              if (q.t === 'f') demir(s - 0.05, s + w + 0.05, y + e, q.d);
            }
            if (q.t !== 'b') continue;
            // Balkon: döşeme, korkuluk ve kapatılmışsa cam
            const [D, S] = [q.b, R(q.ks ?? 'doseme') ?? renkler[0]];
            const [p0, p1] = [q.s0 + (sol >= D ? 0 : 0.05), q.s1 - (sag >= D ? 0 : 0.05)];
            const kp = [...(q.kp ?? 'C')];
            const sira2 = kp[m % kp.length];
            kutu(p0, p1, y - 0.12, y + 0.1, q.d, D, S);
            if (m === t.n - 1) kutu(p0, p1, y + t.kh - 0.12, y + t.kh + 0.1, q.d, D, S);
            if (sira2 === 'C') { // cam korkuluk
              cam(p0, p1 - p0, y + 0.1, 0.9, D - 0.04, CAM.korkuluk, R(q.kr ?? 'cam') ?? [120, 140, 138]);
              if (sol < D) camYan(p0, Math.max(q.d, sol), D - 0.04, y + 0.1, 0.9, -1, CAM.korkuluk, R(q.kr ?? 'cam') ?? [120, 140, 138]);
              if (sag < D) camYan(p1, Math.max(q.d, sag), D - 0.04, y + 0.1, 0.9, 1, CAM.korkuluk, R(q.kr ?? 'cam') ?? [120, 140, 138]);
            } else {
              const K = R(sira2);
              kutu(p0, p1, y + 0.1, y + 1.0, D - 0.12, D, K);
              if (sol < D) kutu(p0, p0 + 0.12, y + 0.1, y + 1.0, q.d, D - 0.12, K);
              if (sag < D) kutu(p1 - 0.12, p1, y + 0.1, y + 1.0, q.d, D - 0.12, K);
            }
            if (q.c && q.c[m % q.c.length] === '1') {
              cam(p0, p1 - p0, y + 1.0, t.kh - 1.12, D - 0.06, CAM.balkon, [214, 218, 218]);
              if (sol < D) camYan(p0, Math.max(q.d, sol), D - 0.06, y + 1.0, t.kh - 1.12, -1, CAM.balkon, [214, 218, 218]);
              if (sag < D) camYan(p1, Math.max(q.d, sag), D - 0.06, y + 1.0, t.kh - 1.12, 1, CAM.balkon, [214, 218, 218]);
            }
          }
        });
      }
      duvar(0, en, z, ust + (k.p ?? 0), 0, R(k.r));
      for (const [s0, s1, y0, y1, d0, d1, renk] of yuz.kutu ?? []) kutu(s0 * olcek, s1 * olcek, y0, y1, d0, d1, R(renk));
      for (const [s0, s1, y0, d0, d1, renk] of yuz.camSerit ?? []) cam(s0 * olcek, (s1 - s0) * olcek, y0, 0.9, d1 ?? d0, CAM.korkuluk, R(renk));
      for (const [s0, s1, y0, y1, d, renk] of yuz.giydirme ?? []) cam(s0 * olcek, (s1 - s0) * olcek, y0, y1 - y0, d, CAM.giydirme, R(renk));
      for (const { k: kose, d = 0, en: kal = 0.3, r } of yuz.kalkan ?? []) { // çatının önündeki alınlık
        levha(kose.map(([s, y]) => [s * olcek, y]), d, kal, R(r));
      }
    });
    const C = k.cati ?? {};
    const ilk = k.h.map((p) => g.kose([...p, b.z / 10 + ust - 0.05], [0, 0, 1], p[0], p[1], 0, 0, TUR.dam, R(C.r) && !C.d ? R(C.r) : [196, 192, 184]));
    for (const i of ucgenle(k.h)) g.dizin.push(ilk[i]);
    if (C.d) kirmaCati(g, [C.d[0] * 10, C.d[1] * 10, C.d[2], C.d[3] * 10, C.d[4] * 10], b.z / 10 + ust + (k.p ?? 0) - 0.12, C.t === 'sac' ? TUR.sac : TUR.kiremit, R(C.r));
  }
}

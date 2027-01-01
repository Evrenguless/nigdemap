// Fiziğin sahnesi: sürülen araba, savrulan trafik, rakip ve polis araçları, yol kenarındaki devrilebilen eşyalar ve rampalar. Hesabı docs/fizik.js yapar.
import { GECITLER } from './gecit.js';
import { Arac, Kati, aracTemasi, carpistir } from './fizik.js';

const ADIM = 1 / 120;
const BOS = { gaz: 0, fren: 0, don: 0, el: false, nitro: false };
const SAVRUK = { gaz: 0, fren: 0.3, don: 0, el: false, nitro: false };
export const RAMPA = { boy: 7, en: 3.6, yuk: 1.05 };
const rast = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
// Yol kenarına konan kümeler: [eşya, ileri, yana]
const KUMELER = [
  [['bariyer', 0, 0], ['duba', -2.2, 0.1], ['duba', 2.2, 0.1], ['duba', -4.2, 0.25], ['duba', 4.2, 0.25]],
  [['koli', 0, 0], ['koli', 0.72, 0.1], ['koli', 0.34, 0, 0.5], ['koli', -0.9, 0.3]],
  [['copkutusu', 0, 0], ['copkutusu', 1.5, 0], ['koli', -1.1, 0.1]],
  [['kasacik', 0, 0], ['kasacik', 0, 0, 0.32], ['kasacik', 0.75, 0.1], ['kasacik', 0.75, 0.1, 0.32], ['kasacik', 1.5, 0]],
  [['varil', 0, 0], ['varil', 0.75, 0.2], ['varil', 0.35, -0.5]],
  [['masacik', 0, 0], ['sandalye', 0.85, 0], ['sandalye', -0.85, 0], ['masacik', 3, 0], ['sandalye', 3.85, 0], ['sandalye', 2.15, 0]],
];

export class Dunya {
  /** yukseklik(x, y): arazi; sinir: [x0, y0, x1, y1]; az: telefonda daha az eşya */
  constructor({ engel, trafik, yukseklik, sinir, az = false }) {
    Object.assign(this, { engel, trafik, arazi: yukseklik, sinir, az, ana: null, katilar: [], kumeler: new Map(), rampalar: [], olaylar: [], kaygan: 1, esyaYeri: null });
    this.zemin = (x, y, z) => this.zeminde(x, y, z);
    this.gecitler = new Map();
    for (const g of GECITLER) { const k = `${Math.floor(g[0] / 16)},${Math.floor(g[1] / 16)}`; if (!this.gecitler.has(k)) this.gecitler.set(k, []); this.gecitler.get(k).push(g); }
    this.duvar = (x, y, r) => { const t = engel.temaslar(x, y, 0, r, r)[0]; return t ? [t.nx, t.ny, t.derin] : null; };
  }

  /** Yolun binayla kapandığı yer mi */
  gecitte(x, y, r = 3) {
    for (let i = Math.floor((x - r) / 16); i <= (x + r) / 16; i++) for (let j = Math.floor((y - r) / 16); j <= (y + r) / 16; j++) if (this.gecitler.get(`${i},${j}`)?.some((g) => Math.hypot(g[0] - x, g[1] - y) < r)) return true;
    return false;
  }

  rampaKoy(liste) {
    this.rampalar = liste;
    for (const r of liste) {
      const [c, s] = [Math.cos(r.yon), Math.sin(r.yon)];
      const k = (p, q) => [r.x + c * p - s * q, r.y + s * p + c * q];
      const [L, W] = [RAMPA.boy / 2, RAMPA.en / 2];
      r.duvarlar = [];
      const icinde = (x, y) => { const [p, q] = [(x - r.x) * c + (y - r.y) * s, (y - r.y) * c - (x - r.x) * s]; return p < L && Math.abs(q) < W; };
      for (const [a, b] of [[k(L, -W), k(L, W)], [k(-0.3, -W), k(L, -W)], [k(-0.3, W), k(L, W)]]) {
        const e = { h: [...a, ...b], rampa: r, ust: Infinity, icinde }; // yalnız dışarıdan gelene duvar
        r.duvarlar.push(e);
        this.engel.koy(e, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
      }
    }
  }

  zeminde(x, y, z) {
    const h = this.arazi(x, y);
    if (h === undefined) return undefined;
    for (const r of this.rampalar) {
      const [dx, dy] = [x - r.x, y - r.y];
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) continue;
      const [c, s] = [Math.cos(r.yon), Math.sin(r.yon)];
      const [p, q] = [dx * c + dy * s, dy * c - dx * s];
      if (Math.abs(p) > RAMPA.boy / 2 || Math.abs(q) > RAMPA.en / 2) continue;
      const taban = (r.z ??= this.arazi(r.x, r.y) ?? undefined) ?? h;
      if (r.duvarlar[0].ust === Infinity) for (const e of r.duvarlar) e.ust = taban + 0.42;
      const t = (p + RAMPA.boy / 2) / RAMPA.boy;
      const ust = h + RAMPA.yuk * t * (0.45 + 0.55 * t); // ucuna doğru dikleşir
      return z !== undefined && ust > z + 0.55 ? h : ust;
    }
    return h;
  }

  /** Araca fizikli gövde ver (rakip, polis ya da çarpılan araç) */
  fizikVer(v, surucu = null) {
    const f = new Arac(v.tur, this.trafik.modeller[v.tur]);
    Object.assign(f, { x: v.x, y: v.y, z: v.z, yon: v.yon });
    f.hiz = v.hiz;
    f.oturt(this.zemin);
    f.hiz = v.hiz;
    Object.assign(v, { fiz: f, surucu, durgun: 0 });
    return f;
  }

  yaz(v) {
    const { fiz: f } = v;
    Object.assign(v, { x: f.x, y: f.y, z: f.z, yon: f.yon, hiz: f.hiz, teker: f.teker, egim: f.egim, yatma: f.yatma, yolEgimi: f.yolEgimi, donus: f.donus, tekZ: f.tekZ, kayma: f.kayma });
  }

  /** g: oyuncunun girdisi; surer: arabayı o mu sürüyor; m: oyuncunun yeri */
  adim(sure, g, surer, m) {
    const { ana, trafik, engel } = this;
    this.olaylar = [];
    const dt = Math.min(sure, 0.12);
    const araclar = trafik.liste;
    const fizikli = () => araclar.filter((v) => v.fiz);
    for (const v of fizikli()) { v.fiz.kaygan = this.kaygan; v.girdi = v.surucu ? v.surucu.girdi(dt, this, v) : SAVRUK; }
    ana.kaygan = this.kaygan;
    const n = dt > 1e-5 ? Math.max(1, Math.ceil(dt / ADIM - 1e-6)) : 0;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const hareketli = [[ana, null, surer ? g : ana.surat > 0.4 ? { ...BOS, fren: 0.6 } : BOS], ...fizikli().map((v) => [v.fiz, v, v.girdi ?? SAVRUK])];
      for (const [f, v, girdi] of hareketli) {
        const [x0, y0] = [f.x, f.y];
        f.kucuk(h, girdi, this.zemin);
        const [a, b, c, d] = this.sinir;
        if (f.x < a + 5 || f.x > c - 5 || f.y < b + 5 || f.y > d - 5 || !engel.hazir(f.x, f.y)) { Object.assign(f, { x: x0, y: y0 }); f.hiz = f.hiz * -0.1; continue; }
        if (v && Math.hypot(f.x - m.x, f.y - m.y) > 320) continue;
        if (f.surat > 0.02 && !(f === ana && ana.icinde)) {
          for (const t of engel.temaslar(f.x, f.y, f.yon, f.L, f.W, f.z)) {
            if (this.gecitte(t.px, t.py)) continue;
            const vur = carpistir(f, null, t, t.daire ? 0.1 : 0.16, 0.3);
            if (vur > 0.4) this.olaylar.push({ tur: 'duvar', f, v, hiz: vur, px: t.px, py: t.py, nx: t.nx, ny: t.ny });
            else if (f.surat > 3) this.olaylar.push({ tur: 'siyrik', f, v, hiz: f.surat, px: t.px, py: t.py, nx: t.nx, ny: t.ny });
          }
        }
      }
      // Araç araca; trafikteki araç ilk darbede fizikli olur
      for (let p = 0; p < hareketli.length; p++) {
        const [f, v] = hareketli[p];
        if (f.surat < 0.05 && f !== ana) continue;
        for (const w of araclar) {
          if (w === v || w.binili || Math.abs(w.x - f.x) > 12 || Math.abs(w.y - f.y) > 12) continue;
          if (w.fiz && hareketli.findIndex(([q]) => q === w.fiz) < p && hareketli.findIndex(([q]) => q === w.fiz) >= 0 && w.fiz.surat >= 0.05) continue;
          const model = trafik.modeller[w.tur ?? 0];
          const t = aracTemasi(f, w.fiz ?? { x: w.x, y: w.y, yon: w.yon, L: model.boy / 2, W: model.en / 2 });
          if (!t || Math.abs((w.fiz?.z ?? w.z) - f.z) > 1.5) continue;
          const g2 = w.fiz ?? this.fizikVer(w);
          const vur = carpistir(f, g2, t, 0.18, 0.3);
          if (vur > 0.3) this.olaylar.push({ tur: 'arac', f, v, w, hiz: vur, px: t.px, py: t.py, nx: t.nx, ny: t.ny });
        }
        if (v && !(v.surucu) && f !== ana) { // oyuncunun arabasına savrulan
          const t = aracTemasi(f, ana);
          if (t) { const vur = carpistir(f, ana, t, 0.18, 0.3); if (vur > 0.3) this.olaylar.push({ tur: 'arac', f: ana, v: null, w: v, hiz: vur, px: t.px, py: t.py, nx: -t.nx, ny: -t.ny }); }
        } else if (v) { const t = aracTemasi(f, ana); if (t) { const vur = carpistir(f, ana, t, 0.18, 0.3); if (vur > 0.3) this.olaylar.push({ tur: 'arac', f: ana, v: null, w: v, hiz: vur, px: t.px, py: t.py, nx: -t.nx, ny: -t.ny }); } }
      }
      for (const k of this.katilar) {
        if (!k.yakin) continue;
        for (const [f] of hareketli) { const vur = k.aracla(f); if (vur > 1.2) this.olaylar.push({ tur: 'esya', f, k, hiz: vur, px: k.p[0], py: k.p[1], ilk: !k.vuruldu }); if (vur) k.vuruldu = true; }
        k.adim(h, this.zemin, this.duvar);
      }
    }
    if (ana.icinde) ana.icinde = engel.degiyor(ana.x, ana.y, ana.yon, ana.L * 2, ana.W * 2);
    for (const v of fizikli()) {
      this.yaz(v);
      if (v.surucu) continue;
      // Duran araç yeniden trafiğe katılır
      v.fren = 1;
      v.durgun = v.fiz.surat < 0.4 ? v.durgun + dt : 0;
      if (v.durgun < 2.2) continue;
      const uzak = Math.hypot(v.x - m.x, v.y - m.y);
      if (v.yolu) {
        // Yolunun en yakın noktası; çok uzağa savrulduysa ya da ters döndüyse yolda bozuk kalır
        let [en, u, d] = [Infinity, v.u, 0];
        for (let q = Math.max(0, v.u - 25); q <= Math.min(v.yolu.uzun, v.u + 25); q++) { const [x, y, yon] = trafik.nokta(v.yolu, q); const l = Math.hypot(x - v.x, y - v.y); if (l < en) [en, u, d] = [l, q, Math.cos(yon - v.yon)]; }
        if (en < 4.5 && d > 0.3) { Object.assign(v, { fiz: undefined, tekZ: undefined, hiz: 0, teker: 0, u: Math.min(u + 2, v.yolu.uzun), bekle: 1, salla: 0, takili: 0 }); continue; }
      }
      if (!v.kalici && uzak > 70) v.bitti = true;
      v.sinyal = 1;
    }
    this.esyalarYenile(m);
  }

  /* Yol kenarındaki eşyalar: yeri yolun numarasından, hep aynı köşede */
  esyalarYenile(m) {
    const R = this.az ? 80 : 120;
    for (const k of this.katilar) k.yakin = Math.abs(k.p[0] - m.x) < 60 && Math.abs(k.p[1] - m.y) < 60;
    if (this.esyaYeri && Math.hypot(m.x - this.esyaYeri[0], m.y - this.esyaYeri[1]) < 18) return;
    this.esyaYeri = [m.x, m.y];
    for (const [ad, l] of this.kumeler) if (l.yer && Math.hypot(l.yer[0] - m.x, l.yer[1] - m.y) > R + 90) this.kumeler.delete(ad);
    const { trafik, engel } = this;
    for (let i = Math.floor((m.x - R) / 100); i <= (m.x + R) / 100; i++) for (let j = Math.floor((m.y - R) / 100); j <= (m.y + R) / 100; j++) for (const k of trafik.goz.get(`${i},${j}`) ?? []) {
      if (k.sinif > 4 || this.kumeler.has(k.no) || !engel.hazir(m.x, m.y)) continue;
      const l = Object.assign([], { yer: null });
      const r = rast(k.no);
      const uzun = (k.uzun ??= k.p.reduce((t, q, n) => (n ? t + Math.hypot(q[0] - k.p[n - 1][0], q[1] - k.p[n - 1][1]) : 0), 0));
      if (uzun < 34 || r > 0.42) { this.kumeler.set(k.no, l); continue; }
      let kalan = uzun * (0.3 + 0.4 * rast(k.no + 5));
      let n = 1;
      while (n < k.p.length - 1) { const u = Math.hypot(k.p[n][0] - k.p[n - 1][0], k.p[n][1] - k.p[n - 1][1]); if (kalan <= u) break; kalan -= u; n++; }
      const [[ax, ay], [bx, by]] = [k.p[n - 1], k.p[n]];
      const yon = Math.atan2(by - ay, bx - ax);
      const [c, s] = [Math.cos(yon), Math.sin(yon)];
      const [ox, oy] = [ax + c * kalan, ay + s * kalan];
      if (Math.hypot(ox - m.x, oy - m.y) > R + 40) continue;
      if (!engel.hazir(ox, oy) || this.arazi(ox, oy) === undefined) continue;
      l.yer = [ox, oy];
      this.kumeler.set(k.no, l);
      const yan = rast(k.no + 9) < 0.5 ? 1 : -1;
      const kume = KUMELER[Math.floor(rast(k.no + 3) * KUMELER.length)];
      for (const ek of [0.55, 1.1, 1.8]) { // kaldırımda, yola en yakın boş yer
        const q0 = yan * (k.en / 2 + ek);
        const yerler = kume.map(([ad, p, q, ust = 0]) => [ad, ox + c * p - s * (q0 + q * yan), oy + s * p + c * (q0 + q * yan), ust]);
        if (yerler.some(([ad, x, y]) => engel.kisi(x, y, 0.55)) || this.rampalar.some((e) => Math.hypot(e.x - ox, e.y - oy) < 14)) continue;
        for (const [ad, x, y, ust] of yerler) l.push(Object.assign(new Kati(ad, x, y, this.arazi(x, y) + ust, yon + (rast(x + y) - 0.5) * 0.3), { ilk: [x, y] }));
        break;
      }
    }
    this.katilar = [...this.kumeler.values()].flat();
    for (const k of this.katilar) k.yakin = Math.abs(k.p[0] - m.x) < 60 && Math.abs(k.p[1] - m.y) < 60;
  }

  /** Çizilecekler */
  esyalar(m) {
    const R = this.az ? 70 : 130;
    const son = this.katilar.filter((k) => Math.abs(k.p[0] - m.x) < R && Math.abs(k.p[1] - m.y) < R).map((k) => ({ model: k.ad, x: k.p[0], y: k.p[1], z: k.p[2], don: k.matris }));
    for (const r of this.rampalar) if (Math.hypot(r.x - m.x, r.y - m.y) < 220) son.push({ model: 'rampa', x: r.x, y: r.y, yon: r.yon });
    return son;
  }
}

/* ---- Kendi süren araç: rakip ve polis ---- */
const aci = (v) => Math.atan2(Math.sin(v), Math.cos(v));
export class Surucu {
  /** usta: 0-1, viraja ne kadar hızlı girdiği; enHizli: m/sn */
  constructor({ usta = 0.8, enHizli = 30 } = {}) { Object.assign(this, { usta, enHizli, p: [], i: 0, yan: 0, takili: 0, geri: 0, bitti: false, serbest: null }); }

  /** nokta: [[x, y], ...]. 4 m'de bir örneklenir, köşeler yumuşar, her noktanın güvenli hızı bulunur */
  yolVer(nokta) {
    const s = [];
    let kalan = 0;
    for (let i = 1; i < nokta.length; i++) {
      const [[ax, ay], [bx, by]] = [nokta[i - 1], nokta[i]];
      const l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-3) continue;
      while (kalan <= l) { s.push([ax + ((bx - ax) * kalan) / l, ay + ((by - ay) * kalan) / l]); kalan += 4; }
      kalan -= l;
    }
    if (nokta.length) s.push([...nokta[nokta.length - 1]]);
    for (let t = 0; t < 4; t++) for (let i = 1; i < s.length - 1; i++) s[i] = [(s[i - 1][0] + 2 * s[i][0] + s[i + 1][0]) / 4, (s[i - 1][1] + 2 * s[i][1] + s[i + 1][1]) / 4];
    const v = s.map((q, i) => {
      const [a, b] = [s[Math.max(0, i - 2)], s[Math.min(s.length - 1, i + 2)]];
      const d = Math.abs(aci(Math.atan2(b[1] - q[1], b[0] - q[0]) - Math.atan2(q[1] - a[1], q[0] - a[0])));
      const k = d / Math.max(4, (Math.hypot(b[0] - q[0], b[1] - q[1]) + Math.hypot(q[0] - a[0], q[1] - a[1])) / 2);
      return Math.min(this.enHizli, Math.sqrt((4 + 4.2 * this.usta) / Math.max(k, 1e-3)));
    });
    for (let i = s.length - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * (3 + 2.5 * this.usta) * 4));
    Object.assign(this, { p: s.map((q, i) => [q[0], q[1], v[i]]), i: 0, bitti: false, temiz: 0, onceki: 0 });
  }

  // Çizgi bir binaya, direğe ya da rampaya değiyorsa o noktalar yana kaydırılır (engeller yaklaştıkça yüklenir)
  acikla(dunya) {
    const { engel } = dunya;
    const { p } = this;
    for (; this.temiz < Math.min(p.length, this.i + 16); this.temiz++) {
      const n = this.temiz;
      const [x, y] = p[n];
      if (!engel.hazir(x, y)) return;
      if (dunya.gecitte(x, y, 5)) { p[n].ilk = [x, y, 0, 0, 0]; this.onceki = 0; continue; }
      const [a, b] = [p[Math.max(0, n - 1)], p[Math.min(p.length - 1, n + 1)]];
      const u = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [-(b[1] - a[1]) / u, (b[0] - a[0]) / u];
      let en = Infinity;
      let sec = 0;
      for (let k = -9; k <= 9; k++) {
        const o = k * 0.6;
        const fark = Math.abs(o - this.onceki);
        const puan = Math.abs(o) + fark * 1.4 + Math.max(0, fark - 1.3) * 6;
        if (puan >= en || engel.kisi(x + nx * o, y + ny * o, 1.25) || engel.kisi(x + nx * o + ny * 2, y + ny * o - nx * 2, 1.1)) continue;
        [en, sec] = [puan, o];
      }
      const kir = Math.abs(sec - this.onceki); // yana kaçış ne kadar keskinse o kadar yavaş
      if (kir > 0.3) for (let j = 0; j < 9 && n - j >= 0; j++) p[n - j][2] = Math.min(p[n - j][2], Math.sqrt((15 / Math.sqrt(kir)) ** 2 + 2 * 4.5 * 4 * j));
      if (en === Infinity) p[n][2] = Math.min(p[n][2], 5);
      this.onceki = sec;
      p[n].ilk = [x, y, nx, ny, sec];
      if (!sec) continue;
      p[n][0] += nx * sec; p[n][1] += ny * sec;
      for (let j = 1; j < 5 && n - j > this.i + 1; j++) { // öncesi yumuşakça o yana gelir
        const q = p[n - j].ilk;
        if (!q) break;
        const o = sec * (1 - j / 5);
        if (Math.abs(o) <= Math.abs(q[4]) || engel.kisi(q[0] + q[2] * o, q[1] + q[3] * o, 1.2)) continue;
        q[4] = o;
        p[n - j][0] = q[0] + q[2] * o; p[n - j][1] = q[1] + q[3] * o;
      }
    }
  }

  get kalan() { return Math.max(0, this.p.length - 1 - this.i) * 4; }

  girdi(dt, dunya, ben) {
    const f = ben.fiz;
    const u = f.hiz;
    const [c, s] = [Math.cos(f.yon), Math.sin(f.yon)];
    let hedef;
    let hizi;
    if (this.serbest) { [hedef, hizi] = [[this.serbest[0], this.serbest[1]], this.serbest[2]]; } else {
      const { p } = this;
      if (!p.length) return { gaz: 0, fren: 0.5, don: 0 };
      this.acikla(dunya);
      // En yakın nokta ileride aranır
      let en = Infinity;
      for (let i = this.i; i < Math.min(p.length, this.i + 14); i++) { const d = Math.hypot(p[i][0] - f.x, p[i][1] - f.y); if (d < en) { en = d; this.i = i; } }
      if (this.i >= p.length - 2) this.bitti = true;
      const ileri = Math.min(p.length - 1, this.i + Math.round((5 + Math.max(u, 0) * 0.42) / 4) + 1);
      hedef = p[ileri];
      hizi = Math.min(p[this.i][2], p[Math.min(p.length - 1, this.i + 1)][2]) * (this.carpan ?? 1);
      if (en > 9) hizi = Math.min(hizi, 9);
      if (this.bitti) hizi = 0;
      this.uzak = en;
    }
    // Öndeki araçtan kaç
    let kay = 0;
    const menzil = 9 + Math.max(u, 0) * 1.5;
    for (const w of [dunya.ana, ...dunya.trafik.liste]) {
      if (w === ben || w === this.hedefArac) continue;
      const [dx, dy] = [w.x - f.x, w.y - f.y];
      const [a, b] = [dx * c + dy * s, dy * c - dx * s];
      if (a < 1 || a > menzil || Math.abs(b) > 3) continue;
      const hizFark = u - (w.hiz ?? 0) * Math.cos(w.yon - f.yon);
      if (hizFark < 0.5) continue;
      const yonu = b > 0.2 ? -1 : b < -0.2 ? 1 : this.yan >= 0 ? 1 : -1;
      const pay = b + yonu * 2.7;
      kay = dunya.engel.kisi(f.x + c * a - s * pay, f.y + s * a + c * pay, 1.1) ? b - yonu * 2.7 : pay;
      if (a < 5 + hizFark * 0.55) hizi = Math.min(hizi, Math.max(3, (w.hiz ?? 0) + 2));
    }
    this.yan += (kay - this.yan) * (1 - Math.exp(-dt * 4));
    const [dx, dy] = [hedef[0] - s * this.yan - f.x, hedef[1] + c * this.yan - f.y];
    const a = aci(Math.atan2(dy, dx) - f.yon);
    const egri = (2 * Math.sin(a)) / Math.max(4, Math.hypot(dx, dy));
    const enCok = Math.min(f.f.don, Math.atan((f.dingil * f.f.tutus * f.kaygan * 10.6) / Math.max(u * u, 1)) + 0.085);
    let don = Math.max(-1, Math.min(1, Math.abs(a) > 1.4 ? Math.sign(a) : Math.atan(egri * f.dingil) / enCok));
    // Takılınca geri gel
    if (this.geri > 0) { this.geri -= dt; return { gaz: 0, fren: 0.9, don: -Math.sign(don || 1) * 0.9 }; }
    this.takili = hizi > 2 && Math.abs(u) < 0.9 ? this.takili + dt : Math.max(0, this.takili - dt * 2);
    if (this.takili > 1.3) { this.geri = 1.1 + Math.random() * 0.6; this.takili = 0; this.takilma = (this.takilma ?? 0) + 1; }
    const fark = hizi * f.kaygan ** 0.5 - u;
    if (Math.abs(a) > 1.2) hizi = Math.min(hizi, 6);
    return { gaz: fark > 0 ? Math.min(1, 0.25 + fark * 0.35) : 0, fren: fark < -1 ? Math.min(1, -fark * 0.25) : 0, don, el: false, nitro: Boolean(this.nitro) && fark > 4 && Math.abs(don) < 0.3 };
  }
}

/** Trafik ağından iki nokta arasında sürülebilir şerit çizgisi: [[x, y], ...] */
export function surusYolu(ag, bas, son) {
  const r = ag.rota(bas, son);
  if (!r?.dizi?.length) return r?.nokta ?? null;
  const n = [];
  r.dizi.forEach(({ k, yon }, i) => {
    let h = (ag.yol(k, yon) ?? { h: yon ? [...k.p].reverse() : k.p }).h;
    const yakin = ([x, y]) => h.reduce((e, [p, q], j) => { const d = Math.hypot(p - x, q - y); return d < e[0] ? [d, j] : e; }, [Infinity, 0])[1];
    if (i === r.dizi.length - 1) h = h.slice(0, yakin(r.nokta[r.nokta.length - 1]) + 1);
    if (i === 0) h = h.slice(yakin(r.nokta[0]));
    n.push(...(n.length ? h.slice(h.length > 3 ? 1 : 0) : h));
  });
  if (n.length < 2) return r.nokta;
  return n;
}

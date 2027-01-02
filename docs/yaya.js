// Kaldırımlarda ve meydanda yürüyen insanlar. Hatlar docs/veri/trafik.json'daki yolların iki kenarı ve yaya yollarıdır; kişiler temsilîdir.
import { gorunus } from './insan.js';
import { POZ, adimBoyu, pozla } from './poz.js';
import { Isiklar } from './isik.js';

const KALDIRIM = [2.6, 2.4, 2, 1.4, 1.2, 0]; // m; araclar/sehir_detay.py ile aynı
const YOGUN = [3, 4, 4, 2, 1, 9]; // yol sınıfına göre kalabalık
const YAYA = 5;
const ARALIK = 0.3; // iki kişi arasında kalacak boşluk (m)
export const aci = (a) => Math.atan2(Math.sin(a), Math.cos(a));

let saniye = 0;
/** İnsanların ortak saati (sn): nefes, bakınma ve konuşma bununla yürür */
export const insanSaati = (dt) => { saniye += dt; return saniye; };

/** Yürüyüşün evresini alınan yola göre ilerletir ve duruşu hesaplar (docs/poz.js): ayak yerde kaymaz */
export function yuruyusAdimi(p, dt) {
  const h = Math.abs(p.hiz);
  const oran = h / (p.boy || 1);
  p.yur = (p.yur ?? 0) + ((h > 0.12 ? 1 : 0) - (p.yur ?? 0)) * (1 - Math.exp(-dt * (h > 0.12 ? 9 : 6)));
  p.kosu += ((oran > (p.kosu > 0.5 ? 2.5 : 2.9) ? 1 : 0) - p.kosu) * (1 - Math.exp(-dt * 7));
  if (h > 0.05) p.evre = (p.evre + (dt * h * 2 * Math.PI) / adimBoyu(Math.max(oran, 0.35), p.kosu, p.boy || 1)) % (2 * Math.PI);
  pozla(p, dt, saniye);
}

export class Yayalar {
  /** ag: docs/trafik.js Trafik (yol ağı); engel: docs/engel.js; adet: en çok kişi; R: göründükleri uzaklık (m) */
  constructor(ag, engel, yukseklik, adet, R) {
    Object.assign(this, { ag, engel, yukseklik, adet, R, liste: [], carpilan: [], hatlar: new Map(), dolu: false });
  }

  // Yolun bir yanındaki yürüme hattı (yan: 1 sol, -1 sağ). Geçilemeyen yerden kesilir; kalan en uzun parça kullanılır, yoksa null
  hat(k, yan) {
    const ad = k.no * 2 + (yan > 0 ? 1 : 0);
    if (this.hatlar.has(ad)) return this.hatlar.get(ad);
    if (k.p.some(([x, y]) => !this.engel.hazir(x, y))) return null;
    const w = KALDIRIM[k.sinif];
    let en = null;
    for (const uzak of w ? [k.en / 2 + w * 0.55, k.en / 2 + w * 0.3, k.en / 2 + w * 0.85] : [Math.min(k.en * 0.22, 2)]) {
      // Kavşakta öbür yolun ortasına çıkma: uçları onun kenarında bitir
      const kes = k.uc.map((u) => (w ? Math.max(0, ...this.ag.dugum.get(u).filter((q) => q !== k && q.sinif !== YAYA).map((q) => q.en / 2 + KALDIRIM[q.sinif] * 0.5)) : 0));
      let toplam = 0;
      for (let i = 1; i < k.p.length; i++) toplam += Math.hypot(k.p[i][0] - k.p[i - 1][0], k.p[i][1] - k.p[i - 1][1]);
      if (toplam - kes[0] - kes[1] < 5) continue;
      let parca = [];
      const bitir = () => {
        if (parca.length > 3 && (!en || parca.length > en.length)) en = parca;
        parca = [];
      };
      let gidilen = 0;
      for (let i = 1; i < k.p.length; i++) {
        const [[ax, ay], [bx, by]] = [k.p[i - 1], k.p[i]];
        const l = Math.hypot(bx - ax, by - ay) || 1;
        const [c, s] = [(bx - ax) / l, (by - ay) / l];
        for (let u = 0; u < l; u += 1.5) {
          const yol = gidilen + u;
          const [x, y] = [ax + c * u - s * uzak * yan, ay + s * u + c * uzak * yan];
          if (yol < kes[0] || yol > toplam - kes[1] || this.engel.kisi(x, y, 0.32) || (w && this.yolda(x, y, k))) bitir();
          else parca.push([x, y]);
        }
        gidilen += l;
      }
      bitir();
      if (en && en.length * 1.5 > toplam * 0.6) break;
    }
    const sonuc = en && { h: en, k, yan };
    this.hatlar.set(ad, sonuc);
    return sonuc;
  }

  // Yanından geçen oyuncuya göz atar
  bak(p, kisi) {
    p.bakYon = undefined;
    if (!kisi || p.kacis > 0) return;
    const [dx, dy] = [kisi.x - p.x, kisi.y - p.y];
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) return;
    const f = aci(Math.atan2(dy, dx) - p.yon);
    if (Math.abs(f) < 1.5 && Math.hypot(dx, dy) < (p.tohum < 0.5 ? 4.5 : 2.2)) p.bakYon = f;
  }

  // Nokta başka bir yolun asfaltında ya da iki yol arasındaki dar refüjde mi
  yolda(x, y, k) {
    for (const q of this.ag.goz.get(`${Math.floor(x / 100)},${Math.floor(y / 100)}`) ?? []) {
      if (q === k || q.sinif === YAYA) continue;
      for (let i = 1; i < q.p.length; i++) {
        const [ax, ay, dx, dy] = [q.p[i - 1][0] - x, q.p[i - 1][1] - y, q.p[i][0] - q.p[i - 1][0], q.p[i][1] - q.p[i - 1][1]];
        const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(ax + t * dx, ay + t * dy) < q.en / 2 + Math.min(1, KALDIRIM[q.sinif] * 0.4)) return true;
      }
    }
    return false;
  }

  bosMu(ax, ay, bx, by) {
    const l = Math.hypot(bx - ax, by - ay);
    for (let u = 0; u <= l; u += 0.7) if (this.engel.kisi(ax + ((bx - ax) * u) / (l || 1), ay + ((by - ay) * u) / (l || 1), 0.3)) return false;
    return true;
  }

  yeni(x, y, yon, ek = {}) {
    const p = { ...gorunus(), x, y, z: this.yukseklik(x, y) ?? 0, yon, hiz: 0, evre: Math.random() * 6, kosu: 0, poz: 0, dur: 0, kacis: 0, tohum: Math.random() };
    p.tempo = (p.yasli ? 0.85 : 1.25) * (0.88 + Math.random() * 0.3) * (p.cocuk && Math.random() < 0.4 ? 2 : 1);
    return Object.assign(p, ek);
  }

  /** (x, y)'de araçtan inen kişi en yakın kaldırıma yürür; yer yoksa null */
  inen(x, y, yon) {
    const k = this.ag.enYakin(x, y, 0, false)?.k;
    const hat = k && (this.hat(k, -1) ?? this.hat(k, 1));
    if (!hat || this.engel.kisi(x, y)) return null;
    const i = hat.h.reduce((en, h, n) => (Math.hypot(h[0] - x, h[1] - y) < Math.hypot(hat.h[en][0] - x, hat.h[en][1] - y) ? n : en), 0);
    const p = this.yeni(x, y, yon, { hat, i, ileri: Math.random() < 0.5 ? 1 : -1 });
    this.liste.push(p);
    return p;
  }

  // Banka oturan biri
  oturt(m) {
    const bos = this.engel.banklar(m.x, m.y, this.R).filter((b) => Math.hypot(b.x - m.x, b.y - m.y) > (this.dolu ? 22 : 5) && !this.liste.some((p) => Math.hypot(p.x - b.x, p.y - b.y) < 2.2));
    if (!bos.length) return;
    const b = bos[Math.floor(Math.random() * bos.length)];
    const yan = (Math.random() - 0.5) * 0.9;
    const [x, y] = [b.x - Math.sin(b.yon) * yan, b.y + Math.cos(b.yon) * yan];
    const p = this.yeni(x, y, b.yon, { sabit: [x, y], bakis: b.yon, oturan: true, telefonda: Math.random() < 0.3 });
    if (p.cocuk) p.boy = 0.95;
    this.liste.push(p);
  }

  // m: oyuncunun yeri ve baktığı yön
  ekle(m) {
    if (Math.random() < 0.06) this.oturt(m);
    const [a, r] = [Math.random() * 2 * Math.PI, Math.sqrt(Math.random()) * this.R];
    const goz = this.ag.goz.get(`${Math.floor((m.x + Math.cos(a) * r) / 100)},${Math.floor((m.y + Math.sin(a) * r) / 100)}`);
    if (!goz) return;
    const kalabalik = goz.reduce((t, k) => t + YOGUN[k.sinif], 0);
    if (Math.random() * 120 > kalabalik + 15) return; // meydan ve cadde boyu kalabalık, arka sokak tenha
    let s = Math.random() * kalabalik;
    const k = goz.find((q) => (s -= YOGUN[q.sinif]) <= 0);
    const hat = k && this.hat(k, Math.random() < 0.5 ? 1 : -1);
    if (!hat) return;
    const i = Math.floor(Math.random() * (hat.h.length - 1));
    const [x, y] = hat.h[i];
    const uzak = Math.hypot(x - m.x, y - m.y);
    const onde = Math.cos(m.yon) * (x - m.x) + Math.sin(m.yon) * (y - m.y) > 0;
    if (uzak > this.R || uzak < 4 || (this.dolu && uzak < (onde ? this.R * 0.7 : 18)) || this.yukseklik(x, y) === undefined) return;
    if (this.liste.some((p) => Math.hypot(p.x - x, p.y - y) < 1.6)) return;
    const ileri = Math.random() < 0.5 ? 1 : -1;
    const yon = Math.atan2(hat.h[i + 1][1] - y, hat.h[i + 1][0] - x) + (ileri < 0 ? Math.PI : 0);
    const p = this.yeni(x, y, yon, { hat, i, ileri });
    this.liste.push(p);
    const z = Math.random();
    if (z < 0.14) { // yol kenarında sohbet eden iki kişi
      const es = this.yeni(x + Math.cos(yon) * 0.85, y + Math.sin(yon) * 0.85, yon + Math.PI, { hat, i, ileri, sohbet: true, dur: 1e9 });
      if (!this.engel.kisi(es.x, es.y)) { Object.assign(p, { sohbet: true, dur: 1e9 }); this.liste.push(es); }
    } else if (z < 0.36) { // yan yana yürüyen iki kişi
      this.liste.push(this.yeni(x - Math.sin(yon) * 0.62, y + Math.cos(yon) * 0.62, yon, { onder: p }));
    } else if (z < 0.46) Object.assign(p, { dur: 20 + Math.random() * 60, telefon: Math.random() < 0.5, hal: [POZ.cep, POZ.kavusuk, POZ.bel][Math.floor(Math.random() * 3)] });
  }

  // Hattın sonunda: aynı kavşaktan çıkan, arası boş olan bir hat seç; yoksa geri dön
  sonraki(p) {
    const son = p.hat.h[p.i];
    const adaylar = [];
    for (const u of p.hat.k.uc) for (const k of this.ag.dugum.get(u)) for (const yan of [1, -1]) {
      if (k === p.hat.k && yan === p.hat.yan) continue;
      const hat = this.hat(k, yan);
      if (!hat) continue;
      for (const [i, ileri] of [[0, 1], [hat.h.length - 1, -1]]) {
        const d = Math.hypot(hat.h[i][0] - son[0], hat.h[i][1] - son[1]);
        if (d < 16) adaylar.push([hat, i, ileri, d]);
      }
    }
    while (adaylar.length) {
      // Yakındaki uç yeğlenir: herkes karşıya geçmesin
      let s = Math.random() * adaylar.reduce((t, a) => t + 1 / (2 + a[3]), 0);
      const n = Math.max(0, adaylar.findIndex((a) => (s -= 1 / (2 + a[3])) <= 0));
      const [[hat, i, ileri, d]] = adaylar.splice(n, 1);
      if (this.bosMu(...son, ...hat.h[i])) return Object.assign(p, { hat, i, ileri, gec: d > 4 ? 6 : 0, kol: d > 4 ? this.kesilen(son, hat.h[i]) : null });
    }
    p.ileri *= -1;
  }

  // Karşıya geçerken önünden geçilen ışıklı kol
  kesilen([ax, ay], [bx, by]) {
    return this.ag.isiklar?.yakin(ax, ay, 30).find((k) => {
      const [p, q] = [Isiklar.uzaklik(k, ax, ay), Isiklar.uzaklik(k, bx, by)];
      return p[1] * q[1] < 0 && Math.abs(p[0] + q[0]) < 24 && Math.max(Math.abs(p[1]), Math.abs(q[1])) < 16;
    }) ?? null;
  }

  // Karşıya geçmeden önce: yaklaşan araç var mı
  aracGeliyor(p, araclar) {
    return araclar.some((v) => {
      const [dx, dy] = [p.x - v.x, p.y - v.y];
      const on = dx * Math.cos(v.yon) + dy * Math.sin(v.yon);
      return v.hiz > 1.2 && on > 0 && on < 7 + v.hiz * 2.2 && Math.abs(dy * Math.cos(v.yon) - dx * Math.sin(v.yon)) < 7;
    });
  }

  /** m: oyuncunun yeri { x, y, yon }; ana: oyuncunun arabası; araclar: trafik; kisi: oyuncu yürüyorsa kendisi. Döner: arabadan kaçanların sayısı */
  adim(sure, m, ana, araclar, kisi) {
    let kacan = 0;
    if (!this.ag.kenar) return kacan;
    const kalan = (p) => (p.sabit && !p.bakis) || Math.hypot(p.x - m.x, p.y - m.y) < this.R * 1.25;
    this.liste = this.liste.filter((p) => kalan(p) && (!p.onder || kalan(p.onder)));
    for (let i = 0; i < (this.dolu ? 4 : 60) && this.liste.length < this.adet; i++) this.ekle(m);
    if (this.liste.length > this.adet * 0.6) this.dolu = true;
    const hepsi = [ana, ...araclar];
    for (let dt = Math.min(sure, 0.25); dt > 1e-4; dt -= 0.05) {
      const d = Math.min(dt, 0.05);
      for (const p of this.liste) kacan += this.yurut(p, d, ana, hepsi, kisi);
    }
    return kacan;
  }

  yurut(p, dt, ana, araclar, kisi) {
    let kacti = 0;
    if (p.oturan) { // bankta
      p.poz = POZ.otur;
      p.hiz = 0;
      p.z = this.yukseklik(p.x, p.y) ?? p.z;
      this.bak(p, kisi, dt);
      yuruyusAdimi(p, dt);
      return 0;
    }
    // Üstüne gelen arabadan yana sıçra
    const [c, s] = [Math.cos(ana.yon), Math.sin(ana.yon)];
    const [dx, dy] = [p.x - ana.x, p.y - ana.y];
    const [on, yan] = [(dx * c + dy * s) * (Math.sign(ana.hiz) || 1), dy * c - dx * s];
    if (Math.abs(ana.hiz) > 1.5 && on > 0 && on < 3.5 + Math.abs(ana.hiz) * 0.95 && Math.abs(yan) < 1.75 && p.kacis <= 0) {
      let taraf = Math.sign(yan) || 1;
      if (this.engel.kisi(p.x - s * taraf * 1.6, p.y + c * taraf * 1.6)) taraf *= -1;
      Object.assign(p, { kacis: 0.95, kx: -s * taraf, ky: c * taraf });
      kacti = 1;
    }
    let [vx, vy] = [0, 0];
    let hedefYon = p.yon;
    let hiz = 0;
    p.poz = 0;
    if (p.kacis > 0) {
      p.kacis -= dt;
      hiz = 4.6;
      hedefYon = Math.atan2(p.ky, p.kx);
      [vx, vy] = [p.kx * hiz, p.ky * hiz];
      if (p.kacis <= 0) { p.dur = Math.max(p.dur, p.sabit || p.sohbet ? p.dur : 1.5); p.saskin = 1.5; }
    } else if (p.saskin > 0) { // arabanın arkasından baka kalır
      p.saskin -= dt;
      hedefYon = Math.atan2(-dy, -dx);
      p.poz = 3;
    } else if (p.selam > 0 && kisi) { // selamını alır
      p.selam -= dt;
      hedefYon = Math.atan2(kisi.y - p.y, kisi.x - p.x);
      p.poz = p.selam > 2.4 ? 0 : p.selam > 1 ? POZ.selam : POZ.sohbet;
    } else if (p.sabit) {
      p.poz = p.bakis === undefined ? 1 : p.telefon ? 2 : 0; // taksi çağıran el sallar, durakta bekleyen yola bakar
      hedefYon = p.bakis ?? Math.atan2(-dy, -dx);
      if (Math.hypot(p.x - p.sabit[0], p.y - p.sabit[1]) > 0.4) { [vx, vy, hiz] = [p.sabit[0] - p.x, p.sabit[1] - p.y, 1.4]; const l = Math.hypot(vx, vy); vx *= hiz / l; vy *= hiz / l; hedefYon = Math.atan2(vy, vx); p.poz = 0; }
    } else if (p.dur > 0) {
      p.dur -= dt;
      p.poz = p.sohbet ? 3 : p.telefon ? 2 : p.hal ?? 0;
    } else if (p.onder) {
      const o = p.onder;
      const [hx, hy] = [o.x - Math.sin(o.yon) * 0.62, o.y + Math.cos(o.yon) * 0.62];
      const l = Math.hypot(hx - p.x, hy - p.y);
      hiz = Math.min(l > 0.1 ? o.hiz + (l - 0.1) * 1.2 : o.hiz * 0.9, 3);
      hedefYon = l > 0.5 ? Math.atan2(hy - p.y, hx - p.x) : o.yon;
      if (l > 0.02) [vx, vy] = [((hx - p.x) / l) * hiz, ((hy - p.y) / l) * hiz];
    } else {
      const h = p.hat.h[p.i];
      const l = Math.hypot(h[0] - p.x, h[1] - p.y);
      if (l < 0.6) {
        p.gec = 0;
        p.i += p.ileri;
        if (p.i < 0 || p.i >= p.hat.h.length) { p.i = Math.max(0, Math.min(p.hat.h.length - 1, p.i)); this.sonraki(p); }
      } else {
        hiz = p.tempo;
        hedefYon = Math.atan2(h[1] - p.y, h[0] - p.x);
        // Işıklı geçitte araçlara kırmızı yanmasını ve geçecek kadar süre kalmasını bekler
        const isikta = p.gec > 0 && l > 3 && p.kol && this.ag.isiklar.kirmiziKalan(p.kol) < l / p.tempo + 1;
        if (isikta) hiz = 0;
        else if (p.gec > 0 && l > 3) { if (p.gec < 6 || this.aracGeliyor(p, araclar)) p.gec -= dt; if (p.gec > 0 && this.aracGeliyor(p, araclar)) hiz = 0; else if (p.gec > 0) p.gec = 0; }
        // Karşıdan gelene sağdan yol ver
        for (const q of this.liste) {
          if (q === p || q === p.onder || q.onder === p) continue;
          const [qx, qy] = [q.x - p.x, q.y - p.y];
          if (Math.abs(qx) > 1.8 || Math.abs(qy) > 1.8) continue;
          const [oy, yy] = [qx * Math.cos(hedefYon) + qy * Math.sin(hedefYon), qy * Math.cos(hedefYon) - qx * Math.sin(hedefYon)];
          if (oy > 0 && oy < 1.8 && Math.abs(yy) < 0.55) { hedefYon -= 0.75 * (yy >= -0.1 ? 1 : -1); break; }
        }
        [vx, vy] = [Math.cos(p.yon) * hiz, Math.sin(p.yon) * hiz];
      }
    }
    p.yon += aci(hedefYon - p.yon) * (1 - Math.exp(-dt * (p.kacis > 0 ? 14 : 6)));
    let [x, y] = [p.x + vx * dt, p.y + vy * dt];
    // Oyuncuyla ve araçlarla iç içe geçme
    if (kisi) { const [kx, ky] = [x - kisi.x, y - kisi.y]; const l = Math.hypot(kx, ky); if (l < 0.5 + ARALIK / 2 && l > 0.01) { if (kisi.hiz > 2.6 && !(p.carpti > 0)) { p.carpti = 4; p.saskin = 1.4; this.carpilan.push(p); kisi.hiz *= 0.35; kisi.sarsildi = 1; } x += (kx / l) * (0.65 - l); y += (ky / l) * (0.65 - l); } }
    for (const v of araclar) {
      const [ax, ay] = [x - v.x, y - v.y];
      if (Math.abs(ax) > 5 || Math.abs(ay) > 5) continue;
      const [vc, vs] = [Math.cos(v.yon), Math.sin(v.yon)];
      const [q, r] = [ax * vc + ay * vs, ay * vc - ax * vs];
      const yan2 = v.yari ? 1.4 : 1.2;
      if (Math.abs(q) < (v.yari ?? 2.2) + 0.3 && Math.abs(r) < yan2) { const it = (Math.sign(r) || 1) * yan2 - r; x -= vs * it; y += vc * it; }
    }
    const bosta = !this.engel.kisi(x, y, 0.22);
    if (bosta || p.biniyor || this.engel.kisi(p.x, p.y, 0.22)) { /* dolmuşa binen, direğe takılmaz */ p.x = x; p.y = y; } else if (!p.kacis && !p.sabit && !p.onder) { p.ileri *= -1; p.i = Math.max(0, Math.min(p.hat.h.length - 1, p.i + p.ileri)); hiz = 0; }
    p.hiz += ((bosta || p.biniyor ? hiz : 0) - p.hiz) * (1 - Math.exp(-dt * 10));
    if (p.carpti > 0) p.carpti -= dt;
    p.z = this.yukseklik(p.x, p.y) ?? p.z;
    this.bak(p, kisi, dt);
    yuruyusAdimi(p, dt);
    return kacti;
  }
}

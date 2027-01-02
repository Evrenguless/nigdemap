import { Isiklar, RENK } from './isik.js';

// Arabayla gezerken yollarda dolaşan araçlar. Yol ağı docs/veri/trafik.json (araclar/trafik.py); araçlar temsilîdir, canlı trafik değildir.
const HIZ = [16, 13.5, 12.5, 11, 7.5]; // m/sn; sıra araclar/trafik.py ile aynı: ana yol ... mahalle sokağı
const AGIRLIK = [6, 6, 6, 4, 1, 0];
const YAYA = 5; // yalnız yayaların gezdiği hat
const BOYA = [[0.9, 0.9, 0.89], [0.9, 0.9, 0.89], [0.88, 0.88, 0.87], [0.6, 0.62, 0.64], [0.6, 0.62, 0.64], [0.36, 0.38, 0.41], [0.36, 0.38, 0.41], [0.09, 0.095, 0.105], [0.09, 0.095, 0.105], [0.5, 0.07, 0.08], [0.12, 0.2, 0.36], [0.42, 0.36, 0.28]];
const aci = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Trafik {
  /** engel: docs/araba.js Engeller; yukseklik(x, y): arazi; modeller: docs/arabamodel.js türleri */
  constructor(engel, yukseklik, modeller, adet) {
    Object.assign(this, { engel, yukseklik, modeller, adet, liste: [], serit: new Map(), sayac: 0, dolu: false });
  }

  async yukle() {
    if (this.kenar) return;
    const y = await fetch('./veri/trafik.json');
    if (!y.ok) throw new Error(y.status);
    this.dugum = new Map();
    this.goz = new Map();
    this.kenar = (await y.json()).map(([sinif, tek, en, a, b, ...d], no) => {
      const p = [];
      let [x, z] = [0, 0];
      for (let i = 0; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; p.push([x / 10, z / 10]); }
      const k = { no, sinif, tek, en: en / 10, uc: [a, b], p };
      for (const u of [a, b]) { if (!this.dugum.has(u)) this.dugum.set(u, []); this.dugum.get(u).push(k); }
      for (const g of new Set(p.map(([q, r]) => `${Math.floor(q / 100)},${Math.floor(r / 100)}`))) { if (!this.goz.has(g)) this.goz.set(g, []); this.goz.get(g).push(k); }
      return k;
    });
  }

  // Yolun sağ şeridinin çizgisi; park etmiş arabaya ya da duvara değiyorsa ortaya kaydırılır, yine geçilemiyorsa null.
  // zorla: hattı belli olan dolmuş için, hepsi engelliyse en az yere değen çizgi
  yol(k, yon, zorla = false) {
    const ad = k.no * 2 + yon + (zorla ? 0.5 : 0);
    if (this.serit.has(ad)) return this.serit.get(ad);
    const p = yon ? [...k.p].reverse() : k.p;
    if (!zorla && p.some(([x, y]) => !this.engel.hazir(x, y))) { this.eksik = true; return null; } // çarpışma verisi daha inmedi
    let sonuc = null;
    const sag = k.tek ? (k.en > 6.5 ? (k.no % 2 ? 1 : -1) * k.en * 0.22 : 0) : Math.min(Math.max(k.en / 4, 0.9), 2.6);
    const kaylar = [sag, sag * 0.7, sag - 1.2, sag * 0.3, sag * 1.55, k.tek ? -sag : 0, ...(k.tek || zorla ? [-sag * 1.55] : [])];
    let enAz = Infinity; // zorla: en az yere değen kayma
    for (const kay of kaylar) {
      const h = p.map((q, i) => {
        const [a, b] = [p[Math.max(i - 1, 0)], p[Math.min(i + 1, p.length - 1)]];
        const u = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [q[0] + ((b[1] - a[1]) / u) * kay, q[1] - ((b[0] - a[0]) / u) * kay];
      });
      const boy = [0];
      let bos = true;
      let degen = 0;
      for (let i = 1; i < h.length; i++) {
        const [dx, dy] = [h[i][0] - h[i - 1][0], h[i][1] - h[i - 1][1]];
        const l = Math.hypot(dx, dy);
        boy.push(boy[i - 1] + l);
        for (let u = 0; (bos || zorla) && u <= l; u += 1.8) if (this.engel.degiyor(h[i - 1][0] + (dx * u) / (l || 1), h[i - 1][1] + (dy * u) / (l || 1), Math.atan2(dy, dx))) { bos = false; degen++; }
        if (!bos && !zorla) break;
      }
      if ((bos || (zorla && degen < enAz)) && boy[boy.length - 1] > 0.5) { enAz = degen; sonuc = { h, boy, uzun: boy[boy.length - 1], k, yon }; }
      if (bos && sonuc) break;
    }
    this.serit.set(ad, sonuc);
    return sonuc;
  }

  /** Arabanın başlayacağı yol: { x, y, yon, tek, k: yol, i: parçası }. Uzaktan bakılırken caddeler yeğlenir; çift yönlüyse bakılan yöne gider */
  enYakin(x, y, bakis, uzaktan, yaya = false) {
    // Önce çevredeki 100 m'lik gözlere bak; en az 100 m içinde bulunan kesin en yakındır
    const [gx, gy] = [Math.floor(x / 100), Math.floor(y / 100)];
    const yakin = new Set();
    if (!uzaktan) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const k of this.goz.get(`${gx + i},${gy + j}`) ?? []) yakin.add(k);
    const s = this.enYakinda(yakin, x, y, bakis, uzaktan, yaya);
    return s && s.uzak < 100 ? s : this.enYakinda(this.kenar, x, y, bakis, uzaktan, yaya);
  }

  enYakinda(kenarlar, x, y, bakis, uzaktan, yaya) {
    let en = Infinity;
    let sonuc;
    for (const k of kenarlar) {
      const { p, sinif, tek } = k;
      if (sinif === YAYA && !yaya) continue;
      const ceza = uzaktan ? [0, 0, 0, 200, 500][sinif] : 0;
      for (let i = 1; i < p.length; i++) {
        const [ax, ay, dx, dy] = [p[i - 1][0] - x, p[i - 1][1] - y, p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]];
        const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const uzak = Math.hypot(ax + t * dx, ay + t * dy) + ceza;
        if (uzak >= en) continue;
        en = uzak;
        const yon = Math.atan2(dy, dx);
        sonuc = { uzak, k, i, x: x + ax + t * dx, y: y + ay + t * dy, tek, yon: !tek && Math.cos(yon - bakis) < 0 ? yon + Math.PI : yon };
      }
    }
    return sonuc;
  }

  nokta({ h, boy }, u) {
    let i = 1;
    while (i < h.length - 1 && boy[i] < u) i++;
    const t = Math.min(1, Math.max(0, (u - boy[i - 1]) / (boy[i] - boy[i - 1] || 1)));
    return [h[i - 1][0] + (h[i][0] - h[i - 1][0]) * t, h[i - 1][1] + (h[i][1] - h[i - 1][1]) * t, Math.atan2(h[i][1] - h[i - 1][1], h[i][0] - h[i - 1][0])];
  }

  // Hatlı aracın sıradaki yolu
  plandaki(plan, i) { const { k, yon } = plan.dizi[i % plan.dizi.length]; return this.yol(k, yon) ?? this.yol(k, yon, true); }

  // Yolun ucundan gidilebilecek yollar: [şerit, ağırlık]
  adaylar(y) {
    const adaylar = [];
    const son = this.nokta(y, y.uzun)[2];
    for (const k of this.dugum.get(y.k.uc[y.yon ? 0 : 1])) {
      for (const yon of [0, 1]) {
        if (k.uc[yon] !== y.k.uc[y.yon ? 0 : 1] || (k === y.k) || (k.tek && yon) || k.sinif === YAYA) continue;
        const s = this.yol(k, yon);
        if (!s) continue;
        const d = Math.abs(aci(this.nokta(s, 0)[2] - son));
        if (d < 2.3) adaylar.push([s, AGIRLIK[k.sinif] * (d < 0.5 ? 3 : 1)]);
      }
    }
    return adaylar;
  }

  // Buradan en az n yol daha gidilebiliyor mu (çıkmaza sapmamak için)
  canli(y, n = 5) {
    if (!n) return true;
    this.canlilar ??= new Map();
    const ad = (y.k.no * 2 + y.yon) * 8 + n;
    const bilinen = this.canlilar.get(ad);
    if (bilinen !== undefined) return bilinen;
    const once = this.eksik;
    this.eksik = false;
    const c = this.adaylar(y).some(([s]) => this.canli(s, n - 1));
    const eksik = this.eksik;
    this.eksik ||= once;
    if (eksik) return true; // ilerideki yolların verisi inmedi: karar verme, akılda da tutma
    this.canlilar.set(ad, c);
    return c;
  }

  sonraki(y, plan) {
    if (plan) return plan.acik && plan.i + 1 >= plan.dizi.length ? undefined : this.plandaki(plan, plan.i + 1); // acik: sonunda durur
    let adaylar = this.adaylar(y);
    // Çıkmaza girmemeyi yeğler
    let acik;
    for (let n = 5; n > 0 && !acik?.length; n--) acik = adaylar.filter(([s]) => this.canli(s, n));
    if (acik.length) adaylar = acik;
    let r = Math.random() * adaylar.reduce((t, [, w]) => t + w, 0);
    return adaylar.find(([, w]) => (r -= w) <= 0)?.[0];
  }

  // Oyuncunun çevresinde, gözünün önünde belirmeyecek bir yere araç koy
  ekle(o) {
    const [a, r] = [Math.random() * 2 * Math.PI, 60 + Math.random() * 180];
    const gozdeki = this.goz.get(`${Math.floor((o.x + Math.cos(a) * r) / 100)},${Math.floor((o.y + Math.sin(a) * r) / 100)}`);
    if (!gozdeki) return;
    let s = Math.random() * gozdeki.reduce((t, k) => t + AGIRLIK[k.sinif], 0);
    const k = gozdeki.find((q) => q.sinif !== YAYA && (s -= AGIRLIK[q.sinif]) <= 0);
    if (!k) return;
    const y = this.yol(k, k.tek ? 0 : Math.round(Math.random()));
    if (!y || y.uzun < 8 || !this.canli(y)) return;
    const u = Math.random() * (y.uzun - 6);
    const [x, z, yon] = this.nokta(y, u);
    const uzak = Math.hypot(x - o.x, z - o.y);
    const onde = Math.cos(o.yon) * (x - o.x) + Math.sin(o.yon) * (z - o.y) > 0;
    if (uzak > 260 || uzak < 25 || (this.dolu && uzak < (onde ? 150 : 45))) return;
    if (this.liste.some((v) => Math.hypot(v.x - x, v.y - z) < 14) || this.yukseklik(x, z) === undefined) return;
    const c = Math.random();
    const tur = c < 0.45 ? 0 : c < 0.75 ? 1 : c < 0.91 ? 3 : 2;
    this.liste.push({
      no: this.sayac++, tur, x, y: z, z: 0, yon, hiz: HIZ[k.sinif] * 0.6, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 0, takili: 0, inat: 0,
      yolu: y, u: u + 4, boya: tur === 2 ? BOYA[Math.floor(Math.random() * 3)] : BOYA[Math.floor(Math.random() * BOYA.length)], kir: Math.random() * 0.8, tohum: Math.random(), huy: 0.85 + Math.random() * 0.3,
    });
  }

  // Öndeki engele kalan boşluk (m)
  onu(v, o) {
    const [c, s] = [Math.cos(v.yon), Math.sin(v.yon)];
    const { boy: uzunluk, en: genislik } = this.modeller[v.tur];
    const L = uzunluk / 2;
    const W = genislik / 2 + 0.05;
    const bak = 9 + v.hiz * 1.7;
    let en = Infinity;
    let kim;
    for (const w of [o, ...this.liste]) {
      if (w === v || (w === o ? v.dolan : v.inat > 0)) continue;
      const [dx, dy] = [w.x - v.x, w.y - v.y];
      const [p, q] = [dx * c + dy * s, dy * c - dx * s];
      if (p < 0 || p > bak + 6) continue;
      const fark = Math.abs(aci(w.yon - v.yon));
      const yanal = Math.abs(q - (v.teker * p * p) / 6); // direksiyonun döndüğü yöne bak
      const { boy: wb, en: we } = this.modeller[w.tur ?? 0];
      const [wl, ww] = [wb / 2, we / 2];
      const [boy, en2] = [Math.abs(Math.cos(fark)) * wl + Math.abs(Math.sin(fark)) * ww, Math.abs(Math.sin(fark)) * wl + Math.abs(Math.cos(fark)) * ww];
      let icerde = yanal < en2 + W + (w === o ? 0.25 : 0);
      if (fark > 2.4 && yanal > ww + W - 0.4) icerde = false; // karşı şerit
      // Kavşakta yandan gelene sırayla yol ver
      if (!icerde && w !== o && fark > 0.6 && fark < 2.5 && p < 13 && Math.abs(q) < 9 && w.hiz > 1 && w.no < v.no && q * Math.sin(aci(w.yon - v.yon)) < 0) icerde = true;
      if (icerde && p - boy - L < en) { en = p - boy - L; kim = w; }
    }
    // Yola çıkan yaya
    for (const w of this.yayalar ?? []) {
      if (v.inat > 0 && w !== this.oyuncu) continue;
      const [dx, dy] = [w.x - v.x, w.y - v.y];
      if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue;
      const [p, q] = [dx * c + dy * s, dy * c - dx * s];
      if (p > 0 && p < bak + 6 && Math.abs(q - (v.teker * p * p) / 6) < W + 0.4 && p - L - 0.6 < en) { en = p - L - 0.6; kim = w; }
    }
    return [en, kim];
  }

  // Önündeki ışığın dur çizgisine kalan yol; geçebiliyorsa Infinity
  isikta(v) {
    if (!this.isiklar) return Infinity;
    const L = this.modeller[v.tur].boy / 2;
    if (v.kol && Isiklar.kalan(v.kol, v.x, v.y) - L < -1.5) { v.gecilen = v.kol; v.kol = null; }
    if (!v.kol) {
      const yeni = [v.yolu, v.sonra].map((y) => y && this.isiklar.kol.get(y.k.no * 2 + y.yon)).find(Boolean);
      if (yeni && yeni !== v.gecilen) v.kol = yeni; else if (!yeni) v.gecilen = null;
    }
    if (!v.kol) return Infinity;
    const uzak = Isiklar.kalan(v.kol, v.x, v.y) - L;
    const renk = this.isiklar.renk(v.kol);
    if (uzak > 70 || uzak < -0.6 || renk === RENK.yesil) return Infinity;
    // Sarıda duramayacak kadar yakınsa geçer
    return renk === RENK.sari && (v.hiz * v.hiz) / 7 > uzak ? Infinity : uzak;
  }

  /** o: oyuncunun arabası { x, y, yon, hiz }; m: oyuncunun kendisi (yürüyorsa arabadan ayrı). Döner: korna çalan araçların uzaklıkları */
  adim(sure, o, m = o) {
    const korna = [];
    if (!this.kenar) return korna;
    for (let kalan = sure; kalan > 1e-4; kalan -= 1 / 30) this.kucukAdim(Math.min(kalan, 1 / 30), o, korna, m);
    return korna;
  }

  kucukAdim(dt, o, korna, m) {
    this.liste = this.liste.filter((v) => v.kalici || (!v.bitti && Math.hypot(v.x - m.x, v.y - m.y) < 330));
    for (let i = 0; i < (this.dolu ? 2 : 12) && this.liste.length < this.adet; i++) this.ekle(m);
    if (this.liste.length >= this.adet * 0.7) this.dolu = true;
    for (const v of this.liste) {
      if (v.fiz || v.kukla) continue; // savruluyor ya da kendi sürücüsü var: docs/dunya.js yürütür
      const uzak = Math.hypot(v.x - m.x, v.y - m.y);
      // Hedef nokta: yol üstünde aracın biraz ilerisi
      const dingil = v.dingil ?? 2.8;
      const bak = dingil * 1.5 + v.hiz * 0.38;
      let hedef = this.nokta(v.yolu, v.u);
      for (let i = 0; i < 40 && Math.hypot(hedef[0] - v.x, hedef[1] - v.y) < bak; i++) {
        v.u += 0.5;
        if (v.u > v.yolu.uzun - 22 && !v.sonra) {
          v.sonra = this.sonraki(v.yolu, v.plan);
          const d = v.sonra ? aci(this.nokta(v.sonra, Math.min(3, v.sonra.uzun))[2] - this.nokta(v.yolu, v.yolu.uzun)[2]) : 0;
          v.sinyal = Math.abs(d) > 0.6 ? Math.sign(d) : 0;
        }
        if (v.u >= v.yolu.uzun) {
          if (!v.sonra) { v.u = v.yolu.uzun; v.son = true; break; }
          if (v.plan) v.plan.i = (v.plan.i + 1) % v.plan.dizi.length;
          Object.assign(v, { u: v.u - v.yolu.uzun, yolu: v.sonra, sonra: null });
        }
        hedef = this.nokta(v.yolu, v.u);
      }
      // Yolu biten araç göz önünde değilse kaldırılır
      // Yolda bırakılmış arabanın solundan dolanır
      if (v.dolan && m === o) v.dolan = false; // sahibi bindi
      if (v.dolan) {
        const [ox, oy] = [o.x - v.x, o.y - v.y];
        if (Math.hypot(ox, oy) > 22 || ox * Math.cos(v.yon) + oy * Math.sin(v.yon) < -6) v.dolan = false;
      }
      v.kay = (v.kay ?? 0) + ((v.dolan ? 2.9 : 0) - (v.kay ?? 0)) * (1 - Math.exp(-dt * (v.dolan ? 4 : 1.2)));
      if (v.kay > 0.05) hedef = [hedef[0] - Math.sin(hedef[2]) * v.kay, hedef[1] + Math.cos(hedef[2]) * v.kay, hedef[2]];
      if (v.son && (uzak > 70 || (v.hiz < 0.3 && uzak > 20 && Math.cos(m.yon) * (v.x - m.x) + Math.sin(m.yon) * (v.y - m.y) < 0))) v.bitti = true;
      const a = aci(Math.atan2(hedef[1] - v.y, hedef[0] - v.x) - v.yon);
      const donus = Math.max(-0.62, Math.min(0.62, Math.atan((dingil * 2 * Math.sin(a)) / bak)));
      v.teker += (donus - v.teker) * (1 - Math.exp(-dt * 8));
      if (v.sinyal && Math.abs(v.teker) < 0.03 && v.yolu.uzun - v.u > 25 && v.u > 14) v.sinyal = 0;
      let istenen = HIZ[v.yolu.k.sinif] * v.huy * Math.max(0.28, 1 - Math.abs(a) * 1.7);
      if (v.sinyal && v.sonra) istenen = Math.min(istenen, 5.5 + (v.yolu.uzun - v.u) * 0.25);
      if (v.son) istenen = 0;
      // Kırmızı ışık ve durak: çizgide yumuşakça dursun
      const isik = this.isikta(v);
      const dur = v.durak ? Math.min(isik, Isiklar.kalan(v.durak, v.x, v.y)) : isik;
      if (dur < 70) istenen = Math.min(istenen, dur < 0.4 ? 0 : Math.sqrt(4.4 * (dur - 0.35)));
      const [bos, kim] = this.onu(v, o);
      v.isikli = (isik < 6 || (kim?.isikli && bos < 6)) && v.hiz < 2; // ışıkta ya da ışık kuyruğunda bekliyor
      if (bos < 9 + v.hiz * 1.7) istenen = Math.min(istenen, Math.max(0, (bos - 2.2) * 0.75));
      v.bekle = Math.max(0, v.bekle - dt);
      v.inat = Math.max(0, v.inat - dt);
      if (v.bekle) istenen = 0;
      // Uzun süre takılan araç yol ister ya da oyuncudan başkasını beklemeyi bırakır
      if (v.hiz < 0.3 && istenen < 0.3 && !v.son && !v.isikli && !v.durak) {
        v.takili += dt;
        if ((kim === o || kim === this.oyuncu) && v.takili > 3 && v.takili - dt <= 3) korna.push(uzak);
        if (kim === o && m !== o && v.takili > 4) Object.assign(v, { dolan: true, takili: 0 });
        if (v.takili > 11) { if (kim !== o) { v.inat = 3; } v.takili = 0; }
      } else v.takili = 0;
      const ivme = istenen > v.hiz ? Math.min(2.4, (istenen - v.hiz) * 2) : Math.max(-9, (istenen - v.hiz) * 3);
      v.hiz = Math.max(0, v.hiz + ivme * dt);
      v.fren += ((ivme < -1.2 || (v.hiz < 0.2 && istenen < 0.3) ? 1 : 0) - v.fren) * (1 - Math.exp(-dt * 18));
      v.yon += ((v.hiz * Math.tan(v.teker)) / dingil) * dt;
      v.x += Math.cos(v.yon) * v.hiz * dt;
      v.y += Math.sin(v.yon) * v.hiz * dt;
      v.donus = (v.donus + (v.hiz * dt) / 0.33) % (2 * Math.PI);
      const [c, s] = [Math.cos(v.yon) * 1.4, Math.sin(v.yon) * 1.4];
      const [on, ar] = [this.yukseklik(v.x + c, v.y + s), this.yukseklik(v.x - c, v.y - s)];
      if (on === undefined || ar === undefined) { v.bitti = !v.binili && !v.kalici; continue; } // oyuncunun bindiği dolmuş arazi inene dek yüksekliğini korur
      v.z = (on + ar) / 2 + 0.03;
      v.yolEgimi = (on - ar) / 2.8;
      v.salla = (v.salla ?? 0) + (Math.max(-0.02, Math.min(0.03, ivme * 0.0045)) - (v.salla ?? 0)) * (1 - Math.exp(-dt * 6));
      v.egim = v.yolEgimi + v.salla;
      v.yatma += ((v.hiz * v.hiz * Math.tan(v.teker)) / 2.8 * 0.004 - v.yatma) * (1 - Math.exp(-dt * 5));
    }
  }

  /** Korna: öndeki yakın araç birbirini beklemeyi bırakır, hızlanır */
  korna(o) {
    if (!o) return;
    for (const v of this.liste) {
      const [dx, dy] = [v.x - o.x, v.y - o.y];
      if (Math.hypot(dx, dy) < 25 && dx * Math.cos(o.yon) + dy * Math.sin(o.yon) > 0) Object.assign(v, { inat: 2.5, huy: 1.25 });
    }
  }

  /** Yürüyen oyuncunun değdiği araç */
  kisiDegen(x, y, ana) {
    return [ana, ...this.liste].find((v) => {
      const [dx, dy, c, s] = [x - v.x, y - v.y, Math.cos(v.yon), Math.sin(v.yon)];
      return Math.abs(dx * c + dy * s) < this.modeller[v.tur ?? 0].boy / 2 + 0.25 && Math.abs(dy * c - dx * s) < this.modeller[v.tur ?? 0].en / 2 + 0.25;
    });
  }

  /** Yoldan giden en kısa rota: { nokta: [[x, y], ...], uzun } ya da null. yaya: tek yönlere bakılmaz, yaya yolları da sayılır */
  rota(bas, son, yaya = false) {
    const [a, b] = [bas, son].map(([x, y]) => this.enYakin(x, y, 0, false, yaya));
    if (!a || !b) return null;
    const [uzak, once] = [new Map(), new Map()];
    const yigin = [];
    const it = (u, d, nereden) => {
      if (d >= (uzak.get(u) ?? Infinity)) return;
      uzak.set(u, d);
      once.set(u, nereden);
      let i = yigin.push([d, u]) - 1;
      while (i && yigin[(i - 1) >> 1][0] > yigin[i][0]) { const p = (i - 1) >> 1; [yigin[p], yigin[i]] = [yigin[i], yigin[p]]; i = p; }
    };
    const cek = () => {
      const ilk = yigin[0];
      const z = yigin.pop();
      if (yigin.length) {
        yigin[0] = z;
        for (let i = 0; ;) { let c = 2 * i + 1; if (c >= yigin.length) break; if (c + 1 < yigin.length && yigin[c + 1][0] < yigin[c][0]) c++; if (yigin[i][0] <= yigin[c][0]) break; [yigin[i], yigin[c]] = [yigin[c], yigin[i]]; i = c; }
      }
      return ilk;
    };
    const boy = (k) => (k.uzun ??= k.p.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - k.p[i - 1][0], q[1] - k.p[i - 1][1]) : 0), 0));
    // Kenarın içindeki bir noktadan başına (0) ya da sonuna (1) kadar olan parça; hep noktadan uca doğru
    const parca = (y, uc) => [[y.x, y.y], ...(uc ? y.k.p.slice(y.i) : y.k.p.slice(0, y.i).reverse())];
    const olc = (p) => p.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
    if (a.k === b.k && (!a.k.tek || yaya || a.i < b.i || (a.i === b.i && Math.hypot(a.x - a.k.p[a.i - 1][0], a.y - a.k.p[a.i - 1][1]) <= Math.hypot(b.x - a.k.p[a.i - 1][0], b.y - a.k.p[a.i - 1][1])))) {
      const ara = a.i <= b.i ? a.k.p.slice(a.i, b.i) : a.k.p.slice(b.i, a.i).reverse();
      const nokta = [[a.x, a.y], ...ara, [b.x, b.y]];
      return { nokta, uzun: olc(nokta), dizi: [{ k: a.k, yon: a.i < b.i || (a.i === b.i && Math.hypot(a.x - a.k.p[a.i - 1][0], a.y - a.k.p[a.i - 1][1]) <= Math.hypot(b.x - a.k.p[a.i - 1][0], b.y - a.k.p[a.i - 1][1])) ? 0 : 1 }] };
    }
    for (const uc of a.k.tek && !yaya ? [1] : [1, 0]) it(a.k.uc[uc], olc(parca(a, uc)), null);
    let en = null;
    for (const uc of b.k.tek && !yaya ? [0] : [0, 1]) (en ??= new Map()).set(b.k.uc[uc], olc(parca(b, uc)));
    let bitis;
    let enAz = Infinity;
    while (yigin.length) {
      const [d, u] = cek();
      if (d > uzak.get(u)) continue;
      if (d >= enAz) break;
      if (en.has(u) && d + en.get(u) < enAz) { enAz = d + en.get(u); bitis = u; }
      for (const k of this.dugum.get(u)) {
        if (k.sinif === YAYA && !yaya) continue;
        const yon = k.uc[0] === u ? 0 : 1;
        if (k.tek && yon && !yaya) continue;
        // Bilinen kapalı geçitten kaçın; sokak arası yerine cadde yeğlenir
        const kapali = !yaya && this.serit.get(k.no * 2 + yon) === null ? 12 : 1;
        it(k.uc[1 - yon], d + boy(k) * (yaya ? 1 : [1, 1, 1.05, 1.2, 1.5][k.sinif]) * kapali, [u, k, yon]);
      }
    }
    if (bitis === undefined) return null;
    const govde = [];
    const dizi = [{ k: b.k, yon: bitis === b.k.uc[1] && b.k.uc[0] !== b.k.uc[1] ? 1 : 0 }];
    let u = bitis;
    for (let e = once.get(u); e; e = once.get(u)) { dizi.unshift({ k: e[1], yon: e[2] }); govde.unshift(...(e[2] ? [...e[1].p].reverse() : e[1].p)); [u] = e; }
    dizi.unshift({ k: a.k, yon: u === a.k.uc[1] && a.k.uc[0] !== a.k.uc[1] ? 0 : a.k.tek ? 0 : 1 });
    const nokta = [...parca(a, u === a.k.uc[1] && (a.k.uc[0] !== a.k.uc[1]) ? 1 : 0), ...govde, ...parca(b, bitis === b.k.uc[1] ? 1 : 0).reverse()].filter((q, i, t) => !i || Math.hypot(q[0] - t[i - 1][0], q[1] - t[i - 1][1]) > 0.05);
    return { nokta, uzun: olc(nokta), dizi };
  }

  /** Oyuncunun değdiği araç. boy, en: oyuncunun aracı */
  degen(x, y, yon, boy = 4.4, en = 1.8) {
    for (const v of this.liste) {
      if (Math.hypot(v.x - x, v.y - y) > 3.3 + boy / 2) continue;
      const m = this.modeller[v.tur];
      if (kutular(x, y, yon, boy / 2, en / 2, v.x, v.y, v.yon, m.boy / 2, m.en / 2)) return v;
    }
    return null;
  }
}

// İki dönük dikdörtgen üst üste mi (ayıran eksen)
function kutular(ax, ay, a, al, aw, bx, by, b, bl, bw) {
  const [dx, dy] = [bx - ax, by - ay];
  for (const [t, l, w, l2, w2, f] of [[a, al, aw, bl, bw, b - a], [b, bl, bw, al, aw, a - b]]) {
    const [c, s, cf, sf] = [Math.cos(t), Math.sin(t), Math.abs(Math.cos(f)), Math.abs(Math.sin(f))];
    if (Math.abs(dx * c + dy * s) > l + l2 * cf + w2 * sf || Math.abs(dy * c - dx * s) > w + l2 * sf + w2 * cf) return false;
  }
  return true;
}

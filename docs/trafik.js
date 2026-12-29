// Arabayla gezerken yollarda dolaşan araçlar. Yol ağı docs/veri/trafik.json (araclar/trafik.py); araçlar temsilîdir, canlı trafik değildir.
const HIZ = [16, 13.5, 12.5, 11, 7.5]; // m/sn; sıra araclar/trafik.py ile aynı: ana yol ... mahalle sokağı
const AGIRLIK = [6, 6, 6, 4, 1];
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

  // Yolun sağ şeridinin çizgisi; park etmiş arabaya ya da duvara değiyorsa ortaya kaydırılır, yine geçilemiyorsa null
  yol(k, yon) {
    const ad = k.no * 2 + yon;
    if (this.serit.has(ad)) return this.serit.get(ad);
    const p = yon ? [...k.p].reverse() : k.p;
    if (p.some(([x, y]) => !this.engel.hazir(x, y))) return null; // çarpışma verisi daha inmedi
    let sonuc = null;
    const sag = k.tek ? (k.en > 6.5 ? (k.no % 2 ? 1 : -1) * k.en * 0.22 : 0) : Math.min(Math.max(k.en / 4, 0.9), 2.6);
    for (const kay of [sag, sag * 0.7, sag - 1.2, sag * 0.3, k.tek ? -sag : 0]) {
      const h = p.map((q, i) => {
        const [a, b] = [p[Math.max(i - 1, 0)], p[Math.min(i + 1, p.length - 1)]];
        const u = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [q[0] + ((b[1] - a[1]) / u) * kay, q[1] - ((b[0] - a[0]) / u) * kay];
      });
      const boy = [0];
      let bos = true;
      for (let i = 1; i < h.length; i++) {
        const [dx, dy] = [h[i][0] - h[i - 1][0], h[i][1] - h[i - 1][1]];
        const l = Math.hypot(dx, dy);
        boy.push(boy[i - 1] + l);
        for (let u = 0; bos && u <= l; u += 1.8) bos = !this.engel.degiyor(h[i - 1][0] + (dx * u) / (l || 1), h[i - 1][1] + (dy * u) / (l || 1), Math.atan2(dy, dx));
        if (!bos) break;
      }
      if (bos && boy[boy.length - 1] > 0.5) { sonuc = { h, boy, uzun: boy[boy.length - 1], k, yon }; break; }
    }
    this.serit.set(ad, sonuc);
    return sonuc;
  }

  /** Arabanın başlayacağı yol: { x, y, yon, tek }. Uzaktan bakılırken caddeler yeğlenir; çift yönlüyse bakılan yöne gider */
  enYakin(x, y, bakis, uzaktan) {
    let en = Infinity;
    let sonuc;
    for (const { p, sinif, tek } of this.kenar) {
      const ceza = uzaktan ? [0, 0, 0, 200, 500][sinif] : 0;
      for (let i = 1; i < p.length; i++) {
        const [ax, ay, dx, dy] = [p[i - 1][0] - x, p[i - 1][1] - y, p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]];
        const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const uzak = Math.hypot(ax + t * dx, ay + t * dy) + ceza;
        if (uzak >= en) continue;
        en = uzak;
        const yon = Math.atan2(dy, dx);
        sonuc = { x: x + ax + t * dx, y: y + ay + t * dy, tek, yon: !tek && Math.cos(yon - bakis) < 0 ? yon + Math.PI : yon };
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

  sonraki(y) {
    const adaylar = [];
    const son = this.nokta(y, y.uzun)[2];
    for (const k of this.dugum.get(y.k.uc[y.yon ? 0 : 1])) {
      for (const yon of [0, 1]) {
        if (k.uc[yon] !== y.k.uc[y.yon ? 0 : 1] || (k === y.k) || (k.tek && yon)) continue;
        const s = this.yol(k, yon);
        if (!s) continue;
        const d = Math.abs(aci(this.nokta(s, 0)[2] - son));
        if (d < 2.3) adaylar.push([s, AGIRLIK[k.sinif] * (d < 0.5 ? 3 : 1)]);
      }
    }
    let r = Math.random() * adaylar.reduce((t, [, w]) => t + w, 0);
    return adaylar.find(([, w]) => (r -= w) <= 0)?.[0];
  }

  // Oyuncunun çevresinde, gözünün önünde belirmeyecek bir yere araç koy
  ekle(o) {
    const [a, r] = [Math.random() * 2 * Math.PI, 60 + Math.random() * 180];
    const gozdeki = this.goz.get(`${Math.floor((o.x + Math.cos(a) * r) / 100)},${Math.floor((o.y + Math.sin(a) * r) / 100)}`);
    if (!gozdeki) return;
    let s = Math.random() * gozdeki.reduce((t, k) => t + AGIRLIK[k.sinif], 0);
    const k = gozdeki.find((q) => (s -= AGIRLIK[q.sinif]) <= 0) ?? gozdeki[0];
    const y = this.yol(k, k.tek ? 0 : Math.round(Math.random()));
    if (!y || y.uzun < 8) return;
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
    const L = this.modeller[v.tur].boy / 2;
    const bak = 9 + v.hiz * 1.7;
    let en = Infinity;
    let kim;
    for (const w of [o, ...this.liste]) {
      if (w === v || (w !== o && v.inat > 0)) continue;
      const [dx, dy] = [w.x - v.x, w.y - v.y];
      const [p, q] = [dx * c + dy * s, dy * c - dx * s];
      if (p < 0 || p > bak + 6) continue;
      const fark = Math.abs(aci(w.yon - v.yon));
      const yanal = Math.abs(q - (v.teker * p * p) / 6); // direksiyonun döndüğü yöne bak
      const wl = w === o ? 2.2 : this.modeller[w.tur].boy / 2;
      const [boy, en2] = [Math.abs(Math.cos(fark)) * wl + Math.abs(Math.sin(fark)) * 0.9, Math.abs(Math.sin(fark)) * wl + Math.abs(Math.cos(fark)) * 0.9];
      let icerde = yanal < en2 + 0.95 + (w === o ? 0.25 : 0);
      if (fark > 2.4 && yanal > 1.45) icerde = false; // karşı şerit
      // Kavşakta yandan gelene sırayla yol ver
      if (!icerde && w !== o && fark > 0.6 && fark < 2.5 && p < 13 && Math.abs(q) < 9 && w.hiz > 1 && w.no < v.no && q * Math.sin(aci(w.yon - v.yon)) < 0) icerde = true;
      if (icerde && p - boy - L < en) { en = p - boy - L; kim = w; }
    }
    return [en, kim];
  }

  /** o: sürülen araba { x, y, yon, hiz }. Döner: korna çalan araçların uzaklıkları */
  adim(sure, o) {
    const korna = [];
    if (!this.kenar) return korna;
    for (let kalan = sure; kalan > 1e-4; kalan -= 1 / 30) this.kucukAdim(Math.min(kalan, 1 / 30), o, korna);
    return korna;
  }

  kucukAdim(dt, o, korna) {
    this.liste = this.liste.filter((v) => !v.bitti && Math.hypot(v.x - o.x, v.y - o.y) < 330);
    for (let i = 0; i < (this.dolu ? 2 : 12) && this.liste.length < this.adet; i++) this.ekle(o);
    if (this.liste.length >= this.adet * 0.7) this.dolu = true;
    for (const v of this.liste) {
      const uzak = Math.hypot(v.x - o.x, v.y - o.y);
      // Hedef nokta: yol üstünde aracın biraz ilerisi
      const bak = 4.2 + v.hiz * 0.38;
      let hedef = this.nokta(v.yolu, v.u);
      for (let i = 0; i < 40 && Math.hypot(hedef[0] - v.x, hedef[1] - v.y) < bak; i++) {
        v.u += 0.5;
        if (v.u > v.yolu.uzun - 22 && !v.sonra) {
          v.sonra = this.sonraki(v.yolu);
          const d = v.sonra ? aci(this.nokta(v.sonra, Math.min(3, v.sonra.uzun))[2] - this.nokta(v.yolu, v.yolu.uzun)[2]) : 0;
          v.sinyal = Math.abs(d) > 0.6 ? Math.sign(d) : 0;
        }
        if (v.u >= v.yolu.uzun) {
          if (!v.sonra) { v.u = v.yolu.uzun; v.son = true; break; }
          Object.assign(v, { u: v.u - v.yolu.uzun, yolu: v.sonra, sonra: null, sonU: 0 });
        }
        hedef = this.nokta(v.yolu, v.u);
      }
      if (v.son && uzak > 70) v.bitti = true;
      const a = aci(Math.atan2(hedef[1] - v.y, hedef[0] - v.x) - v.yon);
      const donus = Math.max(-0.62, Math.min(0.62, Math.atan((2.8 * 2 * Math.sin(a)) / bak)));
      v.teker += (donus - v.teker) * (1 - Math.exp(-dt * 8));
      if (v.sinyal && Math.abs(v.teker) < 0.03 && v.yolu.uzun - v.u > 25 && v.u > 14) v.sinyal = 0;
      let istenen = HIZ[v.yolu.k.sinif] * v.huy * Math.max(0.28, 1 - Math.abs(a) * 1.7);
      if (v.sinyal && v.sonra) istenen = Math.min(istenen, 5.5 + (v.yolu.uzun - v.u) * 0.25);
      if (v.son) istenen = 0;
      const [bos, kim] = this.onu(v, o);
      if (bos < 9 + v.hiz * 1.7) istenen = Math.min(istenen, Math.max(0, (bos - 2.2) * 0.75));
      v.bekle = Math.max(0, v.bekle - dt);
      v.inat = Math.max(0, v.inat - dt);
      if (v.bekle) istenen = 0;
      // Uzun süre takılan araç yol ister ya da oyuncudan başkasını beklemeyi bırakır
      if (v.hiz < 0.3 && istenen < 0.3 && !v.son) {
        v.takili += dt;
        if (kim === o && v.takili > 3 && v.takili - dt <= 3) korna.push(uzak);
        if (v.takili > 11) { if (kim !== o) { v.inat = 3; } v.takili = 0; }
      } else v.takili = 0;
      const ivme = istenen > v.hiz ? Math.min(2.4, (istenen - v.hiz) * 2) : Math.max(-9, (istenen - v.hiz) * 3);
      v.hiz = Math.max(0, v.hiz + ivme * dt);
      v.fren += ((ivme < -1.2 || (v.hiz < 0.2 && istenen < 0.3) ? 1 : 0) - v.fren) * (1 - Math.exp(-dt * 18));
      v.yon += ((v.hiz * Math.tan(v.teker)) / 2.8) * dt;
      v.x += Math.cos(v.yon) * v.hiz * dt;
      v.y += Math.sin(v.yon) * v.hiz * dt;
      v.donus = (v.donus + (v.hiz * dt) / 0.33) % (2 * Math.PI);
      const [c, s] = [Math.cos(v.yon) * 1.4, Math.sin(v.yon) * 1.4];
      const [on, ar] = [this.yukseklik(v.x + c, v.y + s), this.yukseklik(v.x - c, v.y - s)];
      if (on === undefined || ar === undefined) { v.bitti = true; continue; }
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

  /** Oyuncunun değdiği araç */
  degen(x, y, yon) {
    for (const v of this.liste) {
      if (Math.hypot(v.x - x, v.y - y) > 5.5) continue;
      const m = this.modeller[v.tur];
      if (kutular(x, y, yon, 2.2, 0.9, v.x, v.y, v.yon, m.boy / 2, m.en / 2)) return v;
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

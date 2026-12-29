// Niğde-Bor dolmuşları: hatta dolaşan araçlar, durakta bekleyenler, oyuncunun binip inmesi.
// Hattın uğradığı yerler gerçek (araclar/isik.py); durakların tam yeri, araç sayısı ve sıklığı temsilîdir.
const ARA = 1150; // m: iki dolmuş arası
const HIZ = 7.6; // m/sn; uzaktaki dolmuşun duraklarla birlikte ortalaması
const KAPI = [2.45, -1.75]; // aracın ortasından ileri, sağa
export const UCRET = 30; // ₺; Niğde-Bor tam bileti (Niğde Haber)
const BOYA = [0.05, 0.27, 0.66];

export class Dolmuslar {
  /** ag: Trafik, yayalar: Yayalar, engel: Engeller; yolAdi(x, y): caddenin adı */
  constructor({ ag, yayalar, engel, ses, duyur, yolAdi }) { Object.assign(this, { ag, yayalar, engel, ses, duyur, yolAdi, filo: [], duraklar: [] }); }

  // Yol ağı yüklendikten sonra bir kez
  kur(hat) {
    if (this.dizi) return;
    this.dizi = hat.yol.map((e) => ({ k: this.ag.kenar[e >> 1], yon: e & 1 }));
    this.bas = [0]; // her parçanın hattaki başlangıcı (m)
    for (const { k } of this.dizi) this.bas.push(this.bas[this.bas.length - 1] + k.p.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - k.p[i - 1][0], q[1] - k.p[i - 1][1]) : 0), 0));
    this.boy = this.bas[this.bas.length - 1];
    this.duraklar = hat.durak.map(([i, u, ad, x, y, aci], no) => {
      const yon = (aci * Math.PI) / 180;
      const { en, tek } = this.dizi[i].k;
      const geri = en / 2 + 0.8 - (tek ? 0 : en / 4); // levhadan şeridin ortasına
      const [c, s] = [Math.cos(yon), Math.sin(yon)];
      // x, y: levha; dur: aracın ortasının geleceği yer (kapı levhanın önünde)
      return { no, i, s: this.bas[i] + u, ad, x, y, yon, bekleyen: [], dolu: 0, dur: { x: x - s * geri - c * KAPI[0], y: y + c * geri - s * KAPI[0], yon, c, s, en } };
    });
    const n = Math.round(this.boy / ARA);
    this.filo = Array.from({ length: n }, (_, i) => ({ s: (i * this.boy) / n, v: null }));
  }

  basla() {
    for (const d of this.filo) d.v = null;
    for (const d of this.duraklar) Object.assign(d, { bekleyen: [], dolu: 0 });
  }

  adi(d) { return (d.ad ||= this.yolAdi(d.x, d.y) || 'Durak'); }

  kapi(v) { const [c, s] = [Math.cos(v.yon), Math.sin(v.yon)]; return [v.x + c * KAPI[0] - s * KAPI[1], v.y + s * KAPI[0] + c * KAPI[1]]; }

  mod(s) { return ((s % this.boy) + this.boy) % this.boy; }

  sonrakiDurak(s) { return this.duraklar.find((d) => d.s > s) ?? this.duraklar[0]; }

  /** Durağa gelecek ilk dolmuşa kalan süre (sn) */
  sure(durak) { return Math.min(...this.filo.map((d) => this.mod(durak.s - d.s + (d.v?.durulan === durak ? 8 : 0)) / HIZ)); }

  // Oyuncuya yaklaşan dolmuşu gerçek araca çevir; göz önünde belirmez
  indir(d, m) {
    let i = this.bas.findIndex((b) => b > d.s) - 1;
    if (i < 0) i = this.dizi.length - 1;
    const plan = { dizi: this.dizi, i };
    const y = this.ag.plandaki(plan, i);
    const u = Math.min(((d.s - this.bas[i]) / (this.bas[i + 1] - this.bas[i])) * y.uzun, y.uzun - 0.5);
    const [x, z, yon] = this.ag.nokta(y, u);
    const uzak = Math.hypot(x - m.x, z - m.y);
    const onde = Math.cos(m.yon) * (x - m.x) + Math.sin(m.yon) * (z - m.y) > 0;
    if (uzak > 235 || uzak < 30 || (this.ag.dolu && uzak < (onde ? 150 : 60)) || this.ag.yukseklik(x, z) === undefined) return;
    if (this.ag.liste.some((v) => Math.hypot(v.x - x, v.y - z) < 17)) return;
    const v = {
      no: this.ag.sayac++, tur: 4, x, y: z, z: 0, yon, hiz: 6, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 0, takili: 0, inat: 0,
      yolu: y, u, plan, dingil: 3.9, yari: 3.6, boya: BOYA, kir: 0.2 + Math.random() * 0.4, tohum: Math.random(), huy: 0.85, dolmus: d,
    };
    d.v = v;
    d.durak = this.sonrakiDurak(d.s + 4);
    this.ag.liste.push(v);
  }

  /** dt; m: oyuncu { x, y, yon }; kisi: yürüyorsa kendisi (kisi.dolmus: bindiği araç) */
  adim(dt, m, kisi) {
    if (!this.dizi) return;
    const { liste } = this.ag;
    this.filo.forEach((d, sira) => {
      if (d.v && (!liste.includes(d.v) || d.v.bitti)) d.v = null;
      if (d.v) return this.sur(d, dt, m, kisi);
      // Uzakta: hat üzerinde kayar, öndekine yapışmaz
      const on = this.filo[(sira + 1) % this.filo.length];
      if (this.mod(on.s - d.s) > 120 || on === d) d.s = this.mod(d.s + HIZ * dt);
      this.indir(d, m);
    });
    this.bekleyenler(m);
  }

  sur(d, dt, m, kisi) {
    const { v } = d;
    const { i } = v.plan;
    // v.u aracın biraz ilerisindeki hedeftir
    const [hx, hy] = this.ag.nokta(v.yolu, v.u);
    d.s = this.mod(this.bas[i] + ((this.bas[i + 1] - this.bas[i]) * v.u) / v.yolu.uzun - Math.hypot(hx - v.x, hy - v.y));
    if (v.durus) return this.durakta(d, dt, kisi);
    const kalan = this.mod(d.durak.s - d.s);
    if (kalan > this.boy / 2 && kalan < this.boy - 12) d.durak = this.sonrakiDurak(d.s + 4); // durağı kaçırdı
    if (v.istek) { // el kaldıran ya da "müsait bir yerde" diyen oyuncu
      v.durak = v.istek;
      if (Math.hypot(v.istek.x - v.x, v.istek.y - v.y) > 60) v.istek = v.durak = null;
    } else v.durak = kalan < 70 ? d.durak.dur : null;
    if (v.durak && v.hiz < 0.15) {
      const [dx, dy] = [v.durak.x - v.x, v.durak.y - v.y];
      const ileri = dx * Math.cos(v.durak.yon) + dy * Math.sin(v.durak.yon);
      // Önü kapalıysa durağa birkaç metre kala da kapısını açar
      if (ileri < (v.istek ? 1.6 : 13) && ileri > -8 && Math.hypot(dx, dy) < 15) {
        v.durus = { t: 0, durak: v.istek ? null : d.durak, inecek: v.istek ? 0 : Math.floor(Math.random() * 3), ara: 0.8 };
        v.durulan = v.istek ? null : d.durak;
        v.istek = null;
        if (Math.hypot(v.x - m.x, v.y - m.y) < 40) this.ses.kapi();
        if (kisi && !kisi.dolmus && this.yakinKapi(kisi, v, 10)) this.duyur('Dolmuş geldi. Binmek için E.');
      }
    }
  }

  durakta(d, dt, kisi) {
    const { v } = d;
    const { durus } = v;
    durus.t += dt;
    v.durak = { x: v.x - 2 * Math.cos(v.yon), y: v.y - 2 * Math.sin(v.yon), yon: v.yon, c: Math.cos(v.yon), s: Math.sin(v.yon), en: 3 }; // yerinde tut
    const [kx, ky] = this.kapi(v);
    const bekleyen = durus.durak?.bekleyen ?? [];
    durus.ara -= dt;
    if (durus.inecek && durus.ara <= 0) { // önce inenler
      durus.inecek--;
      durus.ara = 1.3;
      const p = this.yayalar.inen(kx, ky, v.yon - Math.PI / 2);
      if (p) p.dur = 0.3;
    } else if (!durus.inecek && durus.ara <= 0) for (const p of bekleyen) {
      p.sabit = [kx, ky];
      p.biniyor = true;
      p.bakis = v.yon + Math.PI / 2;
      if (Math.hypot(p.x - kx, p.y - ky) < 0.75) p.bindi = true;
    }
    if (durus.durak) durus.durak.bekleyen = bekleyen.filter((p) => !p.bindi);
    if (bekleyen.some((p) => p.bindi)) this.yayalar.liste = this.yayalar.liste.filter((p) => !p.bindi);
    // Kapıdaki oyuncu biraz beklenir
    const oyuncu = kisi && !kisi.dolmus && this.yakinKapi(kisi, v, 14);
    if (durus.t > (oyuncu ? 11 : 3.5) && ((!durus.inecek && !durus.durak?.bekleyen.length) || durus.t > 15)) {
      v.durus = v.durak = null;
      if (durus.durak) { durus.durak.dolu = 45; d.durak = this.duraklar[(durus.durak.no + 1) % this.duraklar.length]; }
      if (Math.hypot(kx - (kisi?.x ?? 1e9), ky - (kisi?.y ?? 1e9)) < 30) this.ses.kapi();
    }
  }

  // Yakındaki duraklarda birkaç kişi bekler
  bekleyenler(m) {
    const burada = new Set(this.yayalar.liste);
    for (const d of this.duraklar) {
      const uzak = Math.hypot(d.x - m.x, d.y - m.y);
      if (uzak > 170) { if (d.bekleyen.length) { const git = new Set(d.bekleyen); this.yayalar.liste = this.yayalar.liste.filter((p) => !git.has(p)); d.bekleyen = []; } d.dolu = 0; continue; }
      d.bekleyen = d.bekleyen.filter((p) => burada.has(p)); // uzakta kalan kaldırılmış olabilir
      if (uzak > 125 || d.bekleyen.length || (d.dolu -= 1 / 60) > 0 || (uzak < 25 && d.dolu < 0) || !this.engel.hazir(d.x, d.y)) continue;
      d.dolu = 20;
      const n = Math.floor(Math.random() * 3.4);
      for (let i = 0; i < n; i++) {
        const [ileri, sag] = [-0.8 - i * 0.95, 0.1 + Math.random() * 0.8];
        const [x, y] = [d.x + d.dur.c * ileri + d.dur.s * sag, d.y + d.dur.s * ileri - d.dur.c * sag];
        if (this.engel.kisi(x, y) || this.yayalar.yukseklik(x, y) === undefined) continue;
        const bakis = d.yon + Math.PI / 2 + 0.9 * (Math.random() + 0.2); // yola ve gelen araca doğru
        const p = this.yayalar.yeni(x, y, bakis, { sabit: [x, y], bakis, telefon: Math.random() < 0.35 });
        this.yayalar.liste.push(p);
        d.bekleyen.push(p);
      }
    }
  }

  yakinKapi(kisi, v, pay = 5) { const [x, y] = this.kapi(v); return Math.hypot(kisi.x - x, kisi.y - y) < pay; }

  /** E tuşu, yürürken: kapıdaysa bindirir, uzaktan gelene el kaldırır. Döner: bindiği araç, 'el' ya da null */
  cagir(kisi) {
    const yakin = this.filo.filter((d) => d.v).map((d) => d.v);
    const duran = yakin.find((v) => v.durus && (this.yakinKapi(kisi, v) || this.ag.kisiDegen(kisi.x + 0.01, kisi.y, v)));
    if (duran) { duran.binili = true; return duran; }
    for (const v of yakin) {
      const [dx, dy, c, s] = [kisi.x - v.x, kisi.y - v.y, Math.cos(v.yon), Math.sin(v.yon)];
      const [ileri, yan] = [dx * c + dy * s, dy * c - dx * s];
      if (v.durus || ileri < 8 + (v.hiz * v.hiz) / 7 || ileri > 60 || Math.abs(yan) > 9) continue;
      const u = ileri - KAPI[0];
      v.istek = { x: v.x + c * u, y: v.y + s * u, yon: v.yon, c, s, en: 4 };
      return 'el';
    }
    return null;
  }

  /** E tuşu, dolmuştayken: duruyorsa indirir (kapının önünü verir), gidiyorsa müsait yerde durur */
  inecek(v) {
    if (v.durus || v.hiz < 0.3) {
      const [c, s] = [Math.cos(v.yon), Math.sin(v.yon)];
      const yer = [[2.45, -1.75], [2.45, -2.3], [0.5, -1.75], [-1.5, -1.75], [-4.3, 0], [2.4, 1.8], [0, 1.8]].map(([p, q]) => [v.x + c * p - s * q, v.y + s * p + c * q]).find(([x, y]) => !this.engel.kisi(x, y));
      if (yer) v.binili = false;
      return yer ?? null;
    }
    const u = 7 + (v.hiz * v.hiz) / 4;
    const kalan = v.yolu.uzun - v.u;
    if (kalan < u && !v.sonra) return null;
    const [x, y, yon] = kalan > u ? this.ag.nokta(v.yolu, v.u + u) : this.ag.nokta(v.sonra, Math.min(u - kalan + 6, v.sonra.uzun));
    v.istek = { x, y, yon, c: Math.cos(yon), s: Math.sin(yon), en: 4 };
    return null;
  }

  /** Paneldeki yazı: dolmuştayken sonraki durak, durağın yanında yürürken dolmuşun gelmesine kalan */
  yazi(m, kisi) {
    if (!kisi || !this.dizi) return '';
    if (kisi.dolmus) {
      const { v, durak } = kisi.dolmus.dolmus;
      return v?.istek ? 'Müsait yerde duruyor' : v?.durus?.durak ? this.adi(v.durus.durak) : `Sonraki durak: ${this.adi(durak)}`;
    }
    const d = this.duraklar.find((q) => Math.hypot(q.x - m.x, q.y - m.y) < 14);
    if (!d) return '';
    if (this.filo.some((q) => q.v?.durus?.durak === d)) return `Durak: ${this.adi(d)}. Dolmuş kapıda`;
    const s = this.sure(d);
    return `Durak: ${this.adi(d)}. Dolmuş ${s < 45 ? 'geliyor' : `${Math.round(s / 60) || 1} dakikaya gelir`}`;
  }
}

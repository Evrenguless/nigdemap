// Görev motoru: görev verenler, adımlar, süre ve yük, sonuç. Hikâye docs/gorevler.js; ekrandaki kutular docs/oyunekran.js.
import { ARACLAR, BOYA_PARA, GELISTIRME_PARA, TAMIR_PARA, DOLMUS_ARAC, GOREVLER, KISILER, RENKLER, SEVIYELER } from './gorevler.js';
import { aci, yuruyusAdimi } from './yaya.js';
import { EK_ADIMLAR } from './gorevek.js';
import { POZ } from './poz.js';

const uz = (a, x, y) => Math.hypot(a[0] - x, a[1] - y);
const SARI = [1, 0.75, 0.2];
const YESIL = [0.3, 0.85, 0.45];
const DUR_BEKLE = 0.6; // sn: hedefte durunca bu kadar sonra sayılır
const SAHNE = [-92, 257, 0.3]; // meydanda, yoldan uzak, önü ve arkası açık
const ISARET_R = 9; // m: arabayla varış

export class Gorevler {
  /** oyun: docs/oyun.js Oyun; ekran: docs/oyunekran.js; dis: { araba(), saatVer(s), yerlestir(x, y), arac(tur, boya) } */
  constructor({ oyun, ag, yayalar, engel, ses, duyur, ekran, dis }) {
    Object.assign(this, { oyun, ag, yayalar, engel, ses, duyur, ekran, dis, aktif: null, konusuyor: false, hedef: null, esyalar: [], isaretler: [], reddedilen: null, zaman: 0, temizlik: [], eylem: null, kontrol: null, gizleBen: false });
    this.verenler = Object.entries(KISILER).map(([id, k]) => ({ id, ...k, k: this.kisiYap(k.gor, ...k.yer) }));
    for (const { yer: [x, y, yon] } of this.verenler) { const [p, q] = [x - Math.cos(yon) * 0.95, y - Math.sin(yon) * 0.95]; engel.koy({ x: p, y: q, r: 0.55 }, p - 0.6, q - 0.6, p + 0.6, q + 0.6); }
  }

  get kayit() { return this.oyun.kayit; }
  get arac() { return this.gecici ?? ARACLAR.find((a) => a.tur === this.kayit.arac) ?? ARACLAR[0]; }
  get seviye() { return SEVIYELER.reduce((s, [xp], i) => (this.kayit.xp >= xp ? i : s), 0); }
  bittiMi(id) { return this.kayit.biten[id] !== undefined; }
  acikMi(g) { return g.once.every((id) => this.bittiMi(id)); }
  /** Sıradaki görev: seçilen, yoksa açık olan ilk bitmemiş görev */
  get siradaki() { return GOREVLER.find((g) => g.id === this.secili && this.acikMi(g)) ?? GOREVLER.find((g) => !this.bittiMi(g.id) && this.acikMi(g)); }

  kisiYap(gor, x, y, yon) { return { ...gor, x, y, z: 0, yon, hiz: 0, evre: 0, kosu: 0, poz: 0, hava: 0 }; }

  /* ---- Görevin akışı ---- */
  basla(id) {
    const g = GOREVLER.find((q) => q.id === id);
    if (!g || !this.acikMi(g)) return false;
    this.birak();
    this.oyun.birak();
    this.secili = null;
    this.aktif = { g, i: -1, saglam: 100, sure: null, toplam: 0, kazanc: 0, kisiler: [] };
    if (g.saat !== undefined) this.dis.saatVer(g.saat);
    if (g.arac !== undefined) { this.gecici = DOLMUS_ARAC; this.dis.arac(DOLMUS_ARAC.tur, [0.05, 0.27, 0.66]); }
    this.ses.tin(0.8);
    this.ileri();
    return true;
  }

  ileri() {
    const { aktif: a } = this;
    a.i++;
    a.kisiler = [];
    a.esya = null;
    a.d = {}; // adımın kendi durumu
    this.hedef = null;
    this.adimTemizle();
    const s = a.g.adim[a.i];
    if (!s) return this.tamam();
    a.s = s;
    a.yuk = s.yuk ?? null;
    a.elde = s.elde ?? null;
    a.kucak = s.kucak ?? null;
    if (s.kir && !a.kir) Object.assign(a, { kir: true, saglam: 100 });
    if (!s.sureSurer) a.sure = null;
    this[`${s.tur}Bas`]?.(s, a.d, a);
    if (s.soz) this.soyle(s.soz);
    return undefined;
  }

  // Adımın ardında bıraktıkları: düğmeler, kediler, konvoy
  adimTemizle() {
    for (const f of this.temizlik.splice(0)) f();
    Object.assign(this, { eylem: null, kontrol: null, gizleBen: false });
    if (this.sonKisi) Object.assign(this.sonKisi, { gorevPoz: undefined, denge: 0 });
  }

  // Sırayla konuşma; oyun bu sırada bekler
  soyle(satirlar, sonra) {
    const [ilk, ...kalan] = satirlar;
    if (!ilk) { this.konusuyor = false; this.ekran.kapat(); sonra?.(); return; }
    this.konusuyor = true;
    this.ekran.konus(ilk[0], ilk[1], [['Devam', () => this.soyle(kalan, sonra)]]);
  }

  // Süre: hedefe giden yolun uzunluğundan
  sureKur(s, a, uzun) {
    if (!s.sure) return;
    a.toplam = a.sure = Math.round((uzun / s.sure.hiz + s.sure.ek) / 5) * 5;
    a.sureler = (a.sureler ?? 0) + a.toplam;
  }

  yolUzun(x, y) { const m = this.m ?? this.dis.araba(); return this.ag.rota([m.x, m.y], [x, y])?.uzun ?? 600; }

  // 1-3 yıldız: kırılan yüke, artan süreye ya da yarış süresine göre
  yildiz(a) {
    if (a.madalya) return a.madalya;
    const y = [];
    if (a.cay !== undefined) y.push(a.cay >= 80 ? 3 : a.cay >= 50 ? 2 : 1);
    if (a.kir) y.push(a.saglam >= 90 ? 3 : a.saglam >= 65 ? 2 : 1);
    if (a.sureler) { const oran = ((a.artan ?? 0) + Math.max(a.sure ?? 0, 0)) / a.sureler; y.push(oran > 0.28 ? 3 : oran > 0.1 ? 2 : 1); }
    return y.length ? Math.min(...y) : 3;
  }

  tamam() {
    const { aktif: a } = this;
    const { g } = a;
    const yildiz = this.yildiz(a);
    const ilk = !this.bittiMi(g.id);
    const para = Math.round((g.para * (0.55 + 0.15 * yildiz) * (ilk ? 1 : 0.4)) / 5) * 5 + a.kazanc;
    const once = this.seviye;
    const k = this.kayit;
    k.para += para;
    if (ilk) k.xp += g.xp;
    this.say?.('gorev', 1);
    k.biten[g.id] = Math.max(k.biten[g.id] ?? 0, yildiz);
    if (a.gecen && (!k.rekor[g.id] || a.gecen < k.rekor[g.id])) k.rekor[g.id] = Math.round(a.gecen * 10) / 10;
    this.temizle();
    this.oyun.kaydet();
    this.oyun.yaz();
    this.ses.zafer?.();
    const ek = [`+${para} ₺${ilk ? `, +${g.xp} puan` : ''}`];
    if (a.gecen) ek.push(`Süren ${Math.floor(a.gecen / 60)}:${(a.gecen % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`);
    if (this.seviye > once) ek.push(`Yeni seviye: ${SEVIYELER[this.seviye][1]}`);
    const yeni = GOREVLER.filter((q) => ilk && q.once.includes(g.id) && this.acikMi(q) && !this.bittiMi(q.id));
    if (yeni.length) ek.push(`Yeni görev: ${yeni.map((q) => q.ad).join(', ')}`);
    this.konusuyor = true;
    this.ekran.konus(KISILER[g.kim].ad, g.son, [['Tamam', () => { this.konusuyor = false; this.ekran.kapat(); }]], { baslik: g.ad, yildiz, ek });
  }

  kaybet(neden) {
    const { g } = this.aktif;
    this.temizle();
    this.ses.olmadi?.();
    this.konusuyor = true;
    const kapat = () => { this.konusuyor = false; this.ekran.kapat(); };
    this.ekran.konus('Olmadı', neden, [['Yeniden dene', () => { kapat(); this.dis.yerlestir(...KISILER[g.kim].yer); this.basla(g.id); }], ['Bırak', kapat]], { baslik: g.ad });
  }

  /** Oyuncu vazgeçti ya da oyundan çıkıldı */
  birak() {
    if (this.aktif) this.temizle();
    this.konusuyor = false;
    this.teklifte = null;
    this.ekran.kapat();
  }

  temizle() {
    this.adimTemizle();
    if (this.aktif?.d?.v) this.aktif.d.v.kalici = false;
    for (const v of this.aktif?.konvoy ?? []) Object.assign(v, { kalici: false, bitti: true });
    this.aktif = null;
    this.hedef = null;
    this.esyalar = [];
    this.isaretler = [];
    this.ekran.is(null);
    if (this.gecici) { this.gecici = null; this.dis.arac(this.kayit.arac, RENKLER[this.kayit.renk]?.[1]); }
  }

  /** Araba bir şeye çarptı (m/sn) */
  carpti(hiz) {
    const { aktif: a } = this;
    if (a?.kir && a.yuk && hiz > 1.5) this.hasar(hiz * 2.6);
    if (a?.s?.tur === 'takip') a.d.suphe = Math.min(1, (a.d.suphe ?? 0) + 0.2);
  }

  hasar(n) {
    const a = this.aktif;
    a.saglam = Math.max(0, a.saglam - n * this.arac.kirilma);
    if (n > 2) this.ses.kirik?.();
    if (a.saglam <= 0) this.kaybet('Hepsi tuzla buz oldu. Bir dahakine virajlara ve frene dikkat.');
  }

  /* ---- Her kare ---- */
  /** m: oyuncu { x, y, yon (bakış) }; ana: araba; kisi: yürüyorsa kendisi */
  adim(dt, m, ana, kisi) {
    this.zaman += dt;
    Object.assign(this, { m, esyalar: [], isaretler: [], insanlar: [], kamera: null });
    this.sonKisi = kisi;
    this.eylem = null;
    if (kisi) kisi.gorevPoz = undefined;
    if (!kisi && ana) this.izYaz(ana);
    this.verenAdim(dt, m, ana, kisi);
    const { aktif: a } = this;
    if (a) {
      if (!this.konusuyor) {
        if (a.sure !== null) { a.sure -= dt; if (a.sure <= 0) return this.kaybet('Süre doldu. Yolu bildiğine göre bu sefer yetişirsin.'); }
        const bitti = this[`${a.s.tur}Adim`](a.s, a.d, dt, m, ana, kisi, a);
        if (this.aktif !== a) return undefined; // kaybedildi
        if (a.kir && a.yuk && !kisi) { // sert viraj ve fren
          const yanal = Math.abs(ana.yanal ?? (ana.hiz * ana.hiz * Math.tan(ana.teker)) / this.arac.dingil); // fizikten gelen yanal ivme
          if (yanal > 6.5) this.hasar((yanal - 6.5) * dt * 3.2);
          if (this.aktif !== a) return undefined;
        }
        if (bitti) { if (a.s.sure || a.s.sureSurer) { const sonra = a.g.adim[a.i + 1]; if (!sonra?.sureSurer) { a.artan = (a.artan ?? 0) + Math.max(a.sure ?? 0, 0); a.sure = null; } } this.ses.tin(1); this.ileri(); if (this.aktif !== a) return undefined; }
      }
      this.oyuncular(dt, a, m);
      this.yukler(a, ana, kisi);
      this.goster(a);
      if (a.g.sahne) this.esyalar.push({ model: 'sahne', x: SAHNE[0], y: SAHNE[1], yon: SAHNE[2] });
    } else if (!this.oyun.is && this.siradaki) {
      const v = KISILER[this.siradaki.kim];
      this.hedef = { x: v.yer[0], y: v.yer[1], renk: SARI, yazi: `${v.ad}: ${this.siradaki.ad}`, soluk: true };
    } else if (!this.oyun.is) this.hedef = null;
    if (this.hedef && uz([this.hedef.x, this.hedef.y], m.x, m.y) < 400 && !this.hedef.gizli && !(this.hedef.soluk && uz([this.hedef.x, this.hedef.y], m.x, m.y) < 14)) this.isaretler.push({ tur: 'hedef', x: this.hedef.x, y: this.hedef.y, r: this.hedef.r ?? 1.4, renk: this.hedef.renk });
    return undefined;
  }

  // Görev verenler: tezgâhları, ünlemleri ve teklif kutusu
  verenAdim(dt, m, ana, kisi) {
    const { aktif } = this;
    let yakinda = null;
    for (const v of this.verenler) {
      const [x, y, yon] = v.yer;
      const uzak = uz(v.yer, m.x, m.y);
      if (uzak > 190) continue;
      const g = this.gorevi(v.id);
      if (!(aktif?.s?.konuk?.includes(v.id))) { // sahnedeyse yerinde durmaz
        v.k.yon += aci((uzak < 12 ? Math.atan2(m.y - y, m.x - x) : yon) - v.k.yon) * (1 - Math.exp(-dt * 4));
        v.k.poz = g && !aktif ? (uzak < 6 ? POZ.sohbet : uzak < 45 ? POZ.el : 0) : v.hal ?? 0;
        yuruyusAdimi(v.k, dt);
        if (uzak < 130) this.insanlar.push(v.k);
      }
      if (uzak < 150) this.esyalar.push({ model: v.sahne, x, y, yon });
      if (!g || aktif) continue;
      this.esyalar.push({ model: 'unlem', x, y, ust: 2.15 + 0.08 * Math.sin(this.zaman * 3), yon: this.zaman * 1.5, olcek: [1.2, 1.2, 1.2] });
      if ((kisi ? uzak < 3.2 : uzak < 10 && Math.abs(ana.hiz) < 1) && !kisi?.dolmus) yakinda = { v, g };
      if (this.reddedilen === v.id && uzak > 24) this.reddedilen = null;
    }
    if (this.konusuyor || aktif || (this.ekran.acik && !this.teklifte)) return;
    if (yakinda && !this.oyun.is && this.reddedilen !== yakinda.v.id) {
      if (this.teklifte === yakinda.g.id) return;
      const { v, g } = yakinda;
      this.teklifte = g.id;
      this.ses.tin(0.9);
      const kapat = () => { this.teklifte = null; this.reddedilen = v.id; this.ekran.kapat(); };
      this.ekran.konus(v.ad, g.teklif, [[`Kabul et`, () => { kapat(); this.reddedilen = null; this.basla(g.id); }], ['Sonra', kapat]], { baslik: g.ad, ek: [`${g.para} ₺`] });
    } else if (!yakinda && this.teklifte) { this.teklifte = null; this.ekran.kapat(); }
  }

  /** Bu kişinin şimdi verebileceği görev */
  gorevi(kim) { return GOREVLER.find((g) => g.kim === kim && this.acikMi(g) && (!this.bittiMi(g.id) || g.id === this.secili)); }

  // Adımdaki kişiler: hedefine yürür, varınca kaybolur ya da bekler
  oyuncular(dt, a, m) {
    for (const k of a.kisiler) {
      if (k.git) {
        const l = uz(k.git, k.x, k.y);
        const hiz = k.git[2] ?? 1.5;
        if (l < 0.5) { k.git = null; k.hiz = 0; if (k.sonraYok) k.yok = true; } else { k.yon += aci(Math.atan2(k.git[1] - k.y, k.git[0] - k.x) - k.yon) * (1 - Math.exp(-dt * 8)); const u = Math.min(l, hiz * dt); k.x += ((k.git[0] - k.x) / l) * u; k.y += ((k.git[1] - k.y) / l) * u; k.hiz = hiz; }
      } else if (!k.kosan && !k.elde) { k.hiz = 0; if (k.bakan) k.yon += aci(Math.atan2(m.y - k.y, m.x - k.x) - k.yon) * (1 - Math.exp(-dt * 4)); }
      yuruyusAdimi(k, dt);
    }
    a.kisiler = a.kisiler.filter((k) => !k.yok);
    for (const k of a.kisiler) if (Math.hypot(k.x - m.x, k.y - m.y) < 130) this.insanlar.push(k);
  }

  yukler(a, ana, kisi) {
    const boy = this.dis.boy(ana.tur ?? 0);
    if (a.yuk) this.esyalar.push({ model: a.yuk, x: ana.x - Math.cos(ana.yon) * boy.geri, y: ana.y - Math.sin(ana.yon) * boy.geri, z: ana.z + boy.ust, yon: ana.yon });
    if (kisi) kisi.yuklu = Boolean(a.elde);
    if (kisi && a.elde) this.esyalar.push({ model: a.elde, x: kisi.x + Math.cos(kisi.yon) * 0.42, y: kisi.y + Math.sin(kisi.yon) * 0.42, z: kisi.z + kisi.hava + 0.92, yon: kisi.yon + Math.PI / 2, olcek: [0.8, 0.8, 0.8] });
    if (kisi && a.kucak) { // kucağında kedi
      kisi.gorevPoz = POZ.kucak;
      const [c, s] = [Math.cos(kisi.yon), Math.sin(kisi.yon)];
      this.esyalar.push({ model: a.kucak, x: kisi.x + c * 0.235 + s * 0.06, y: kisi.y + s * 0.235 - c * 0.06, z: kisi.z + kisi.hava + 1.06 * kisi.boy, yon: kisi.yon + Math.PI / 2 - 0.25 });
    }
    if (a.esya) this.esyalar.push(a.esya);
  }

  goster(a) {
    const { s, d } = a;
    const barlar = [];
    if (a.kir) barlar.push(['Yük sağlam', a.saglam / 100, a.saglam < 40]);
    if (d.bar) barlar.push(d.bar);
    const adimSayisi = a.g.adim.length;
    this.ekran.is({ ad: a.g.ad, adim: adimSayisi > 1 ? `${a.i + 1}/${adimSayisi}` : '', yazi: d.yazi ?? this.hedef?.yazi ?? '', sure: d.gecen ?? a.sure, sayan: d.gecen !== undefined, barlar });
    if (s.ad && this.hedef && !this.hedef.yazi) this.hedef.yazi = s.ad;
  }

  /* ---- git ---- */
  gitBas(s, d, a) {
    const [x, y] = s.yer;
    if (s.kisi) a.kisiler.push(Object.assign(this.kisiYap(s.kisi, x, y, 0), { bakan: true, poz: 1 }));
    if (s.indir) { const c = this.dis.araba(); a.kisiler.push(Object.assign(this.kisiYap(s.indir, c.x - Math.sin(c.yon) * -1.5, c.y + Math.cos(c.yon) * -1.5, c.yon), { git: [x + 0.8, y + 0.5, 1.3], bakan: true })); }
    if (s.esya) a.esya = { model: s.esya, x: x + 0.7, y: y + 0.4, yon: 0.5 };
    this.sureKur(s, a, s.sure ? this.yolUzun(x, y) : 0);
  }

  gitAdim(s, d, dt, m, ana, kisi) {
    const [x, y] = s.yer;
    const uzak = uz(s.yer, m.x, m.y);
    const al = s.kisi || s.esya;
    this.hedef = { x, y, r: s.yaya ? 0.9 : 2.2, renk: al ? SARI : YESIL, yazi: s.yazi ?? s.ad, yaya: s.yaya };
    if (s.yaya) { if (!kisi) d.yazi = uzak < 60 ? 'Arabadan in (E)' : undefined; else d.yazi = undefined; return Boolean(kisi) && !kisi.dolmus && uzak < 2; }
    if (s.yuru && uzak < 45) { d.yazi = kisi ? undefined : 'Arabadan in (E)'; return Boolean(kisi) && !kisi.dolmus && uzak < 4; }
    if (kisi) { d.yazi = uzak < 40 && !kisi.dolmus && !al ? undefined : 'Arabana bin (E)'; return uzak < 3 && !al && !kisi.dolmus && !s.yuk; }
    d.yazi = uzak < (s.r ?? ISARET_R) && Math.abs(ana.hiz) >= 1 ? 'Geldin, dur' : undefined;
    d.bekle = uzak < (s.r ?? ISARET_R) && Math.abs(ana.hiz) < 1 ? (d.bekle ?? 0) + dt : 0;
    if (d.bekle > DUR_BEKLE) { this.ses.kapi(); return true; }
    return false;
  }

  /* ---- topla: yol boyunca dağılan sandıklar ---- */
  toplaBas(s, d, a) {
    const r = this.ag.rota(s.bas, s.son);
    d.kalan = [];
    const ara = r.uzun / (s.adet + 0.5);
    let [gidilen, sira] = [0, 1];
    for (let i = 1; i < r.nokta.length; i++) {
      const [[ax, ay], [bx, by]] = [r.nokta[i - 1], r.nokta[i]];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      while (sira <= s.adet && sira * ara <= gidilen + l) {
        const t = (sira * ara - gidilen) / l;
        const yan = 1.1 + (sira % 3) * 0.5; // gidiş şeridinde
        d.kalan.push({ x: ax + (bx - ax) * t + ((by - ay) / l) * yan, y: ay + (by - ay) * t - ((bx - ax) / l) * yan, yon: sira * 1.3 });
        sira++;
      }
      gidilen += l;
    }
    d.adet = d.kalan.length;
    this.sureKur(s, a, r.uzun + this.yolUzun(...s.bas));
  }

  toplaAdim(s, d, dt, m, ana, kisi) {
    const once = d.kalan.length;
    d.kalan = d.kalan.filter((k) => Math.hypot(k.x - m.x, k.y - m.y) > (kisi ? 1.6 : 2.9));
    if (d.kalan.length < once) { this.ses.tin(0.9 + (d.adet - d.kalan.length) * 0.05); if (d.kalan.length) this.duyur(`${d.adet - d.kalan.length}/${d.adet} ${s.ad}`); }
    if (!d.kalan.length) return true;
    const e = d.kalan.reduce((p, k) => (Math.hypot(k.x - m.x, k.y - m.y) < Math.hypot(p.x - m.x, p.y - m.y) ? k : p));
    for (const k of d.kalan) if (Math.hypot(k.x - m.x, k.y - m.y) < 160) { this.esyalar.push({ model: 'sandik', x: k.x, y: k.y, yon: k.yon, olcek: [1.5, 1.5, 1.5] }); if (k !== e) this.isaretler.push({ tur: 'elma-isigi', x: k.x, y: k.y, r: 0.5, boy: 7, renk: SARI }); }
    this.hedef = { x: e.x, y: e.y, r: 0.7, renk: SARI, yazi: `Kasalar: ${d.adet - d.kalan.length}/${d.adet}` };
    return false;
  }

  /* ---- foto: yerinde durup yapıya bakmak ---- */
  fotoAdim(s, d, dt, m, ana, kisi) {
    const uzak = uz(s.yer, m.x, m.y);
    this.hedef = { x: s.yer[0], y: s.yer[1], r: 1.2, renk: YESIL, yazi: `${s.ad} fotoğrafı`, yaya: Boolean(kisi) };
    d.kare = false;
    if (uzak > 14) { d.yazi = undefined; d.dolan = 0; return false; }
    if (!kisi) { d.yazi = 'Arabadan in (E)'; return false; }
    const fark = aci(Math.atan2(s.bak[1] - m.y, s.bak[0] - m.x) - m.yon);
    if (Math.abs(fark) > 0.3) { d.yazi = fark > 0 ? 'Sola dön, yapıya bak' : 'Sağa dön, yapıya bak'; d.dolan = 0; return false; }
    d.dolan = Math.abs(kisi.hiz) < 0.6 ? (d.dolan ?? 0) + dt : 0;
    d.yazi = d.dolan ? 'Kıpırdama…' : 'Dur ve bak';
    if (d.dolan < 1.3) return false;
    this.ses.deklansor?.();
    this.ekran.flas?.();
    this.duyur(s.bilgi);
    return true;
  }

  /* ---- yakala: kaçanı koşarak tutmak ---- */
  yakalaBas(s, d, a) {
    const r = this.ag.rota(s.bas, s.son, true);
    Object.assign(d, { yol: r.nokta, i: 1, k: Object.assign(this.kisiYap(s.kisi, ...r.nokta[0], 0), { kosan: true }), basladi: false, zaman: 0 });
    // Oyuncunun biraz önünden başlasın
    let kalan = 16;
    while (kalan > 0 && d.i < d.yol.length - 1) { const l = uz(d.yol[d.i], d.k.x, d.k.y); if (l <= kalan) { [d.k.x, d.k.y] = d.yol[d.i++]; kalan -= l; } else { d.k.x += ((d.yol[d.i][0] - d.k.x) / l) * kalan; d.k.y += ((d.yol[d.i][1] - d.k.y) / l) * kalan; kalan = 0; } }
    a.kisiler.push(d.k);
  }

  yakalaAdim(s, d, dt, m, ana, kisi) {
    const { k } = d;
    const uzak = Math.hypot(k.x - m.x, k.y - m.y);
    this.hedef = { x: k.x, y: k.y, r: 0.5, renk: [1, 0.3, 0.2], yazi: `${s.ad}yı yakala`, yaya: true };
    if (!kisi) d.yazi = d.basladi && uzak > 12 ? 'Arabadan in, koşarak yakala (E)' : 'Arabadan in ve koş (E)'; else d.yazi = undefined;
    if (!d.basladi) { if (!kisi && Math.abs(ana.hiz) < 3) { k.hiz = 0; return false; } d.basladi = true; this.duyur('Kaçıyor, koş!'); }
    d.zaman += dt;
    // Yorulur: başta hızlı, sonra yavaşlar; arayı çok açarsa arkasına bakar
    const hiz = (d.zaman < 9 ? 5.5 : d.zaman < 28 ? 4.7 : 3.9) * (uzak > 32 ? 0.72 : 1);
    let adim = hiz * dt;
    while (adim > 0 && d.i < d.yol.length) {
      const l = uz(d.yol[d.i], k.x, k.y);
      if (l > 0.05) k.hedefYon = Math.atan2(d.yol[d.i][1] - k.y, d.yol[d.i][0] - k.x);
      if (l <= adim) { [k.x, k.y] = d.yol[d.i++]; adim -= l; } else { k.x += ((d.yol[d.i][0] - k.x) / l) * adim; k.y += ((d.yol[d.i][1] - k.y) / l) * adim; adim = 0; }
    }
    k.hiz = hiz;
    k.yon += aci((k.hedefYon ?? k.yon) - k.yon) * (1 - Math.exp(-dt * 10));
    this.esyalar.push({ model: 'canta', x: k.x - Math.sin(k.yon) * -0.36, y: k.y + Math.cos(k.yon) * -0.36, ust: 0.62, yon: k.yon });
    d.bar = ['Arayı kapat', Math.max(0, 1 - uzak / 80), uzak > 55];
    if (kisi && !kisi.dolmus && uzak < 1.7) { this.ses.kapi(); return true; }
    if (uzak > 80 || d.i >= d.yol.length) { this.kaybet('Kalabalığa karışıp gitti. Bir dahaki sefere daha yakından başla.'); }
    return false;
  }

  /* ---- takip ---- */
  takipBas(s, d, a) {
    const r = this.ag.rota(s.bas, s.son);
    d.r = r;
    d.suphe = 0;
    a.sure = null;
    return r;
  }

  takipKur(s, d) {
    // Yol ve arazi hazır olunca aracı rotanın başına koy
    const plan = { dizi: d.r.dizi, i: 0, acik: true };
    const y = this.ag.plandaki(plan, 0);
    if (!y) return;
    let [en, u] = [Infinity, 0];
    for (let q = 0; q <= y.uzun; q += 1) { const [px, py] = this.ag.nokta(y, q); const l = uz(d.r.nokta[0], px, py); if (l < en) { en = l; u = q; } }
    u = Math.min(u + 16, Math.max(y.uzun - 1, 0));
    const [x, z, yon] = this.ag.nokta(y, u);
    if (this.ag.yukseklik(x, z) === undefined) return;
    this.ag.liste = this.ag.liste.filter((v) => Math.hypot(v.x - x, v.y - z) > 12);
    d.v = { no: -1, tur: 0, x, y: z, z: this.ag.yukseklik(x, z), yon, hiz: 0, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 2.5, takili: 0, inat: 0, yolu: y, u: u + 2, plan, boya: s.boya, kir: 0.1, tohum: 0.4, huy: 1, kalici: true };
    this.ag.liste.push(d.v);
  }

  takipAdim(s, d, dt, m) {
    if (!d.v) { this.takipKur(s, d); this.hedef = { x: s.bas[0], y: s.bas[1], renk: YESIL, yazi: s.ad }; return false; }
    const { v } = d;
    const uzak = Math.hypot(v.x - m.x, v.y - m.y);
    if (!this.ag.liste.includes(v)) { this.kaybet('Araba gözden kayboldu.'); return false; }
    this.hedef = { x: v.x, y: v.y, r: 0.8, renk: uzak < 13 ? [1, 0.3, 0.2] : SARI, yazi: uzak < 13 ? 'Çok yakınsın, yavaşla' : uzak > 75 ? 'Kaçırıyorsun, yaklaş' : `${s.ad}yı izle`, arkasindan: true };
    d.suphe = Math.min(1, Math.max(0, d.suphe + (uzak < 9 ? 0.22 : uzak < 13 ? 0.1 : -0.03) * dt * (v.hiz < 1 ? 0.25 : 1)));
    d.kayip = uzak > 105 ? (d.kayip ?? 0) + dt : 0;
    d.bar = ['Şüphe', d.suphe, d.suphe > 0.6];
    if (d.suphe >= 1) { this.kaybet('Seni fark etti ve bastı gitti. Araya bir iki araba koy.'); return false; }
    if (d.kayip > 7) { this.kaybet('Araba gözden kayboldu. Işıklarda çok geride kalma.'); return false; }
    if (v.son && v.hiz < 0.3) { v.kalici = false; v.bekle = 60; v.bitti = false; return true; }
    return false;
  }

  /* ---- kapilar: süreye karşı ---- */
  kapilarBas(s, d) {
    d.kapi = [];
    let uzun = 0;
    let borc = 60; // ilk kapı
    for (let q = 1; q < s.yol.length; q++) {
      const r = this.ag.rota(s.yol[q - 1], s.yol[q]);
      uzun += r.uzun;
      for (let i = 1; i < r.nokta.length; i++) {
        const [[ax, ay], [bx, by]] = [r.nokta[i - 1], r.nokta[i]];
        const l = Math.hypot(bx - ax, by - ay);
        let u = borc;
        for (; u < l; u += 170) d.kapi.push({ x: ax + ((bx - ax) * u) / l, y: ay + ((by - ay) * u) / l, yon: Math.atan2(by - ay, bx - ax) });
        borc = u - l;
      }
    }
    // Bitiş kapısı en sonda
    const son = this.ag.enYakin(...s.yol[s.yol.length - 1], 0, false);
    const [p, q] = [son.k.p[son.i - 1], son.k.p[son.i]];
    d.kapi = d.kapi.filter((k) => Math.hypot(k.x - son.x, k.y - son.y) > 60);
    d.kapi.push({ x: son.x, y: son.y, yon: Math.atan2(q[1] - p[1], q[0] - p[0]), bitis: true });
    for (const k of d.kapi) { const y = this.ag.enYakin(k.x, k.y, k.yon, false); Object.assign(k, { en: Math.max(6, y.k.en + 0.8) }); }
    Object.assign(d, { no: 0, gecen: 0, uzun, sureler: [uzun / 12.5, uzun / 10, uzun / 7].map((v) => Math.round(v)) });
  }

  kapilarAdim(s, d, dt, m, ana, kisi, a) {
    if (d.no || Math.abs(ana.hiz) > 1) d.gecen += dt;
    const k = d.kapi[d.no];
    for (const [i, o] of [[0, 1], [1, 0.6]]) { const e = d.kapi[d.no + i]; if (e && Math.hypot(e.x - m.x, e.y - m.y) < 260) this.esyalar.push({ model: 'kapi', x: e.x, y: e.y, yon: e.yon, ust: -0.2, olcek: [o, e.en, i ? 0.8 : 1] }); }
    const [altin, gumus, bronz] = d.sureler;
    const madalya = d.gecen < altin ? 3 : d.gecen < gumus ? 2 : 1;
    this.hedef = { x: k.x, y: k.y, r: 0.6, renk: k.bitis ? YESIL : SARI, yazi: `Kapı ${d.no + 1}/${d.kapi.length}` };
    d.bar = [['', 'Bronz', 'Gümüş', 'Altın'][madalya], Math.max(0, 1 - d.gecen / [0, bronz, gumus, altin][madalya]), madalya === 1];
    if (kisi) { d.yazi = 'Arabana bin (E)'; return false; }
    d.yazi = undefined;
    if (d.gecen > bronz) { this.kaybet('Etap bitti ama süre yetmedi. Kapıları kaçırmadan daha akıcı sür.'); return false; }
    if (Math.hypot(k.x - ana.x, k.y - ana.y) > k.en / 2 + 1.5) return false;
    this.ses.tin(0.8 + d.no * 0.04);
    if (++d.no < d.kapi.length) return false;
    Object.assign(a, { madalya, gecen: d.gecen });
    return true;
  }

  /* ---- durak: dolmuşla yolcu alıp indirmek ---- */
  durakBas(s, d, a) {
    d.durak = this.oyun.dolmus.duraklar[s.no];
    const { x, y, dur } = d.durak;
    for (let i = 0; i < s.binen; i++) { const [p, q] = [x - dur.c * (0.9 + i * 0.95) + dur.s * 0.5, y - dur.s * (0.9 + i * 0.95) - dur.c * 0.5]; a.kisiler.push(Object.assign(this.kisiYap(this.yayalar.yeni(p, q, 0), p, q, dur.yon + Math.PI / 2), { bekler: true })); }
    this.sureKur(s, a, this.yolUzun(dur.x, dur.y));
  }

  durakAdim(s, d, dt, m, ana, kisi, a) {
    const { dur } = d.durak;
    const ad = s.ad ?? this.oyun.dolmus.adi(d.durak);
    this.hedef = { x: dur.x, y: dur.y, r: 1.6, renk: YESIL, yazi: `Durak: ${ad}` };
    if (kisi) { d.yazi = 'Dolmuşa bin (E)'; return false; }
    const uzak = Math.hypot(dur.x - ana.x, dur.y - ana.y);
    if (!d.acik) {
      const duz = Math.cos(ana.yon - dur.yon) > 0.7;
      d.yazi = uzak < 9 ? (duz ? (Math.abs(ana.hiz) < 0.6 ? undefined : 'Yanaş ve dur') : 'Yolun sağına, gidiş yönünde yanaş') : undefined;
      if (uzak < 5.5 && duz && Math.abs(ana.hiz) < 0.6) Object.assign(d, { acik: true, t: 0, inen: s.inen ?? 0, ara: 0.4 }), this.ses.kapi();
      return false;
    }
    d.t += dt;
    d.yazi = 'Yolcular biniyor, bekle';
    if (Math.abs(ana.hiz) > 1.2) { d.acik = false; for (const k of a.kisiler) if (k.bekler) k.git = null; return false; }
    const [c, sn] = [Math.cos(ana.yon), Math.sin(ana.yon)];
    const [kx, ky] = [ana.x + c * 2.45 + sn * 1.75, ana.y + sn * 2.45 - c * 1.75];
    d.ara -= dt;
    if (d.inen > 0) { if (d.ara <= 0) { d.inen--; d.ara = 0.9; this.yayalar.inen(kx, ky, ana.yon - Math.PI / 2); } return false; }
    for (const k of a.kisiler) if (k.bekler && !k.git) { Object.assign(k, { git: [kx, ky, 1.7], sonraYok: true }); a.kazanc += 30; k.bekler = false; }
    return !a.kisiler.length && d.ara <= 0;
  }

  /* ---- kutla: şenlik ve havai fişek ---- */
  kutlaBas(s, d, a) {
    this.dis.saatVer(s.saat);
    Object.assign(d, { t: 0, fisek: [], ara: 1 });
    const [ox, oy, yon] = SAHNE;
    s.konuk.forEach((k, i) => {
      const gor = typeof k === 'string' ? KISILER[k].gor : k;
      const [p, q] = i ? [2.6 + (i % 2) * 1.1, -2.6 + i * 0.75] : [-1.1, 0.35];
      const kisi = this.kisiYap(gor, ox + Math.cos(yon) * p - Math.sin(yon) * q, oy + Math.sin(yon) * p + Math.cos(yon) * q, i ? yon + Math.PI : yon);
      if (!i) kisi.hava = 0.55;
      kisi.poz = i ? (i % 3 ? 1 : 3) : 3;
      a.kisiler.push(kisi);
    });
  }

  kutlaAdim(s, d, dt, m) {
    d.t += dt;
    d.ara -= dt;
    // Seyircilerin arkasından, yavaşça yana kayan kamera
    const [ka, ku] = [SAHNE[2] + 0.22 * Math.sin(d.t * 0.16), globalThis.innerWidth < globalThis.innerHeight ? 21 : 13]; // dik ekranda sahne sığsın diye daha geriden
    this.kamera = { x: SAHNE[0] + Math.cos(ka) * ku, y: SAHNE[1] + Math.sin(ka) * ku, boy: 2.6, yon: ka + Math.PI, yatis: 84 };
    this.hedef = { x: SAHNE[0], y: SAHNE[1], renk: SARI, gizli: true, yazi: 'Şenlik başladı' };
    if (d.ara <= 0 && d.t < s.sn - 3) {
      d.ara = 0.5 + Math.random() * 0.9;
      const [a, u] = [SAHNE[2] + Math.PI - 0.25 + Math.random() * 0.5, 24 + Math.random() * 20]; // sahnenin ardındaki açık gökte
      const [x, y] = [SAHNE[0] + Math.cos(a) * u, SAHNE[1] + Math.sin(a) * u];
      d.fisek.push({ x, y, z: (this.ag.yukseklik(SAHNE[0], SAHNE[1]) ?? m.z ?? 0) + 9 + Math.random() * 5, t: 0, no: Math.floor(Math.random() * 4), r: 4.5 + Math.random() * 3 });
      this.ses.patla?.();
    }
    for (const f of d.fisek) { f.t += dt; const k = 1 - Math.exp(-f.t * 2.6); this.esyalar.push({ model: `fisek${f.no}`, x: f.x, y: f.y, z: f.z - f.t * f.t * 0.7, yon: f.t * 0.2, olcek: [f.r * k, f.r * k, f.r * k * Math.max(0.1, 1 - f.t * 0.16)] }); }
    d.fisek = d.fisek.filter((f) => f.t < 2.6);
    return d.t > s.sn;
  }

  /* ---- Garaj ---- */
  /** Döner: hata yazısı ya da undefined */
  aracAl(tur) {
    const a = ARACLAR.find((q) => q.tur === tur);
    const k = this.kayit;
    if (this.aktif) return 'Görev sürerken araba değişmez.';
    if (!k.araclar.includes(tur)) {
      if (this.seviye < (a.seviye ?? 0)) return `Önce "${SEVIYELER[a.seviye][1]}" seviyesine gel.`;
      if (k.para < a.para) return `${(a.para - k.para).toLocaleString('tr-TR')} ₺ daha lazım.`;
      k.para -= a.para;
      k.araclar.push(tur);
      this.ses.zafer?.();
    }
    k.arac = tur;
    this.dis.arac(tur, RENKLER[k.renk][1]);
    this.oyun.kaydet();
    this.oyun.yaz();
    return undefined;
  }

  /** Arabanın geliştirme basamakları */
  gelisme(tur = this.kayit.arac) { return this.gecici ? {} : this.kayit.gel[tur] ?? {}; }

  gelistir(ad) {
    const k = this.kayit;
    if (this.aktif) return 'Görev sürerken atölye kapalı.';
    const g = (k.gel[k.arac] ??= {});
    const fiyat = GELISTIRME_PARA[g[ad] ?? 0];
    if (!fiyat) return undefined;
    if (k.para < fiyat) return `${(fiyat - k.para).toLocaleString('tr-TR')} ₺ daha lazım.`;
    k.para -= fiyat;
    g[ad] = (g[ad] ?? 0) + 1;
    this.ses.zafer?.();
    this.dis.arac(k.arac, RENKLER[k.renk][1]);
    this.oyun.kaydet();
    this.oyun.yaz();
    return undefined;
  }

  tamirParasi() { return Math.ceil((this.dis.araba()?.hasar ?? 0) * TAMIR_PARA); }
  tamir() {
    const p = this.tamirParasi();
    if (this.kayit.para < p) return `Tamir ${p} ₺.`;
    this.oyun.ode(p);
    this.dis.tamir?.();
    return undefined;
  }

  boya(no) {
    const k = this.kayit;
    if (this.aktif) return 'Görev sürerken boya değişmez.';
    if (k.renk === no) return undefined;
    if (k.para < BOYA_PARA) return `Boya ${BOYA_PARA} ₺.`;
    k.para -= BOYA_PARA;
    k.renk = no;
    this.dis.arac(k.arac, RENKLER[no][1]);
    this.oyun.kaydet();
    this.oyun.yaz();
    return undefined;
  }
}

Object.assign(Gorevler.prototype, EK_ADIMLAR);

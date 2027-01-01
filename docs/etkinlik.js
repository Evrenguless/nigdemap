// Haritadaki meydan okumalar: rakipli yarış, savrulma, radar, rampa, kurye serisi ve kaçak kovalama; bir de günlük hedefler. Hepsi oyun için uydurulmuştur, yollar gerçektir.
import { Surucu, surusYolu } from './dunya.js';

const uz = (a, b, x, y) => Math.hypot(a - x, b - y);
const km = (v) => Math.round(v * 3.6);
const sn = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
export const TURLER = {
  yaris: { ad: 'Yarış', renk: [0.95, 0.25, 0.2], css: '#d8322a', harf: 'Y' },
  savrul: { ad: 'Savrulma', renk: [0.75, 0.35, 0.95], css: '#8a3fc0', harf: 'S' },
  kurye: { ad: 'Kurye', renk: [0.25, 0.75, 0.95], css: '#1f8fb8', harf: 'K' },
  kovala: { ad: 'Kovalama', renk: [1, 0.55, 0.1], css: '#d9731a', harf: '!' },
  radar: { ad: 'Radar', renk: [0.95, 0.9, 0.4], css: '#b09a10', harf: 'R' },
  rampa: { ad: 'Rampa', renk: [0.4, 0.9, 0.4], css: '#3c9a3c', harf: 'A' },
};
// yer [x, y]: en yakın yola oturtulur; yildiz: 1, 2 ve 3 yıldızın eşiği
export const ETKINLIKLER = [
  { id: 'y1', tur: 'yaris', ad: 'Gardan çıkış', yol: [[593.1, -220.4], [392.4, 344.4]], rakip: 2, usta: 0.45, odul: 220, xp: 40 },
  { id: 'y2', tur: 'yaris', ad: 'Yukarı etap', yol: [[-58, -645], [221.7, -942.1]], rakip: 3, usta: 0.6, odul: 300, xp: 50 },
  { id: 'y3', tur: 'yaris', ad: 'Meydandan gara', yol: [[-112, 250], [593.1, -220.4]], rakip: 3, usta: 0.75, odul: 420, xp: 60 },
  { id: 'y4', tur: 'yaris', ad: 'Büyük tur', yol: [[61.7, 501.7], [775.4, 446.6]], rakip: 3, usta: 0.9, odul: 600, xp: 80 },
  { id: 's1', tur: 'savrul', ad: 'Lastik dumanı', yer: [300, 330], yildiz: [350, 900, 1800], odul: 160, xp: 30 },
  { id: 's2', tur: 'savrul', ad: 'Kale altı', yer: [200, -60], yildiz: [500, 1200, 2400], odul: 200, xp: 35 },
  { id: 's3', tur: 'savrul', ad: 'Batı yakası', yer: [-420, 200], yildiz: [600, 1500, 3000], odul: 240, xp: 40 },
  { id: 'k1', tur: 'kurye', ad: 'Kurye serisi', yer: [-20, 330], yildiz: [4, 8, 14], odul: 200, xp: 45 },
  { id: 'k2', tur: 'kurye', ad: 'Gar kuryesi', yer: [470, -190], yildiz: [5, 10, 16], odul: 250, xp: 50 },
  { id: 'v1', tur: 'kovala', ad: 'Kırmızı kaçak', yer: [-380, 380], boya: [0.6, 0.05, 0.05], usta: 0.35, sure: 120, odul: 320, xp: 60 },
  { id: 'v2', tur: 'kovala', ad: 'Siyah hayalet', yer: [300, -240], boya: [0.05, 0.05, 0.06], usta: 0.65, sure: 110, odul: 480, xp: 80 },
  { id: 'r1', tur: 'radar', ad: 'Gar radarı', yer: [500, -60], yildiz: [70, 90, 108], odul: 90, xp: 20 },
  { id: 'r2', tur: 'radar', ad: 'Adliye radarı', yer: [640, 420], yildiz: [70, 92, 112], odul: 90, xp: 20 },
  { id: 'r3', tur: 'radar', ad: 'Kuzey radarı', yer: [60, 560], yildiz: [70, 88, 105], odul: 90, xp: 20 },
  { id: 'r4', tur: 'radar', ad: 'Batı radarı', yer: [-700, 200], yildiz: [75, 95, 115], odul: 90, xp: 20 },
];
const GUNLUK = [
  ['savrul', 600, (n) => `Toplam ${n} savrulma puanı topla`], ['kilpayi', 8, (n) => `${n} kez kıl payı geç`], ['devir', 15, (n) => `Yol kenarında ${n} eşya devir`],
  ['kombo', 2500, (n) => `Tek seferde ${n.toLocaleString('tr-TR')} puanlık kombo yap`, true], ['yaris', 1, () => 'Bir yarışta birinci ol'], ['paket', 6, (n) => `${n} paket teslim et`],
  ['radar', 90, (n) => `Bir radardan ${n} km/sa ile geç`, true], ['atlama', 14, (n) => `Rampadan ${n} metre uç`, true], ['kacis', 1, () => 'Polisten bir kez kaç'], ['taksi', 2, (n) => `${n} taksi yolcusu taşı`],
];
const GUN_ODUL = [150, 30];

export class Etkinlikler {
  /** dis: { ag, dunya, engel, yayalar, duyur, ses, ekran, oyun, akis, polis, araba(), yerlestir(x, y, yon), odul(para, xp), seviye() } */
  constructor(dis) {
    Object.assign(this, dis, { aktif: null, hedef: null, isaretler: [], esyalar: [], reddedilen: null, teklifte: null, t: 0, radarSon: new Map() });
    this.liste = ETKINLIKLER.map((e) => ({ ...e }));
  }

  get kayit() { return this.oyun.kayit; }
  yildizi(id) { return this.kayit.etk[id]?.[0] ?? 0; }
  rekoru(id) { return this.kayit.etk[id]?.[1]; }

  /** Yollar gelince: yerler yola oturur, rampalar eklenir */
  kur(rampalar) {
    for (const e of this.liste) {
      const q = this.ag.enYakin(...(e.yol?.[0] ?? e.yer), 0, false);
      if (q) Object.assign(e, { x: q.x, y: q.y, yon: q.yon });
    }
    rampalar.forEach((r, i) => this.liste.push({ id: `a${i + 1}`, tur: 'rampa', ad: r.ad, x: r.x, y: r.y, yon: r.yon, r, yildiz: [8, 14, 22], odul: 110, xp: 25 }));
  }

  /* ---- Günlük hedefler ---- */
  get gunluk() {
    const d = new Date();
    const gun = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    if (this.kayit.gunluk?.gun !== gun) {
      const sec = [];
      for (let i = 0, k = gun; sec.length < 3 && i < 50; i++) { k = (k * 1103515245 + 12345) % 2147483648; const n = Math.floor((k / 2147483648) * GUNLUK.length); if (!sec.includes(n)) sec.push(n); }
      this.kayit.gunluk = { gun, sec, say: [0, 0, 0], bitti: false };
    }
    return this.kayit.gunluk;
  }
  get gunlukYazi() { const g = this.gunluk; return g.sec.map((n, i) => ({ yazi: GUNLUK[n][2](GUNLUK[n][1]), oran: Math.min(1, g.say[i] / GUNLUK[n][1]) })); }

  say(ad, n = 1) {
    const g = this.gunluk;
    g.sec.forEach((no, i) => {
      const [tur, hedef, yazi, enIyi] = GUNLUK[no];
      if (tur !== ad || g.say[i] >= hedef) return;
      g.say[i] = Math.min(hedef, enIyi ? Math.max(g.say[i], n) : g.say[i] + n);
      if (g.say[i] < hedef) return;
      this.odul(...GUN_ODUL);
      this.ses.zafer();
      const hepsi = g.say.every((s, k) => s >= GUNLUK[g.sec[k]][1]);
      if (hepsi && !g.bitti) { g.bitti = true; this.odul(400, 60); }
      this.duyur(`Günlük hedef tamam: ${yazi(hedef)}. +${GUN_ODUL[0] + (hepsi ? 400 : 0)} ₺${hepsi ? ' Bugünün hepsi bitti!' : ''}`);
    });
  }

  /* ---- Akış ---- */
  get mesgul() { return Boolean(this.aktif); }

  birak() {
    const { aktif: a } = this;
    if (a) {
      for (const v of [...(a.rakipler ?? []), a.v].filter(Boolean)) { this.ag.liste = this.ag.liste.filter((q) => q !== v); }
      if (a.adet) this.ag.adet = a.adet;
      this.ekran.is(null);
    }
    Object.assign(this, { aktif: null, hedef: null });
    if (this.teklifte) { this.teklifte = null; this.ekran.kapat(); }
  }

  /** Sonuç: yıldız 0-3; deger: rekorla kıyaslanır (kucuk: küçük olan iyi) */
  sonuc(e, yildiz, deger, yazi, { kucuk = false, sessiz = false, ekOdul = 0 } = {}) {
    const [once, rekor] = this.kayit.etk[e.id] ?? [0];
    const yeniRekor = yildiz > 0 && (rekor === undefined || (kucuk ? deger < rekor : deger > rekor));
    const para = Math.round(((yildiz > once ? e.odul * (yildiz - once) * 0.6 : 0) + (yildiz ? e.odul * 0.25 : 0) + ekOdul) / 5) * 5;
    const xp = yildiz > once ? Math.round((e.xp * (yildiz - once)) / 2) : 0;
    this.kayit.etk[e.id] = [Math.max(once, yildiz), yeniRekor ? deger : rekor ?? deger];
    if (!yildiz && !once) delete this.kayit.etk[e.id];
    this.birak();
    if (para || xp) this.odul(para, xp);
    if (sessiz) return { para, yeniRekor };
    (yildiz ? this.ses.zafer() : this.ses.olmadi());
    const kapat = () => { this.ekran.kapat(); this.reddedilen = e.id; };
    this.ekran.konus(e.ad, yazi, [['Yeniden', () => { kapat(); this.git(e); this.basla(e); }], ['Devam', kapat]], { baslik: TURLER[e.tur].ad, yildiz, ek: [para ? `+${para} ₺` : '', xp ? `+${xp} puan` : '', yeniRekor && rekor !== undefined ? 'Yeni rekor!' : ''].filter(Boolean) });
    return { para, yeniRekor };
  }

  git(e) { this.yerlestir(e.x, e.y); }

  basla(e) {
    this.birak();
    this.oyun.birak();
    this.polis.birak();
    this.akis.sifirla();
    this.aktif = { e, t: 0, geri: 3 };
    this.ses.tin(0.8);
    this[`${e.tur}Bas`](e, this.aktif);
  }

  ozet(e) {
    return {
      yaris: () => `${e.rakip} rakip, tek yol. Savrularak ve kıl payı geçerek nitronu doldur, düzlükte bas.`,
      savrul: () => `40 saniyede ${e.yildiz[0]} savrulma puanı topla. Hızlan, direksiyonu kır, el frenine dokun, gazı bırakma.`,
      kurye: () => 'Paketi işaretli yere yetiştir, durmana gerek yok. Her teslimat süre kazandırır. Kaç tane yaparsın?',
      kovala: () => `Kaçan arabaya çarpa çarpa durdur. ${e.sure} saniyen var.`,
    }[e.tur]();
  }

  /** dt; a: oyuncunun aracı; surer: arabada mı; bos: başka görev yok */
  adim(dt, a, surer, bos) {
    this.t += dt;
    Object.assign(this, { isaretler: [], esyalar: [], hedef: null, kilit: false });
    const { aktif } = this;
    if (aktif) {
      if (!surer && aktif.e.tur !== 'kurye') { this.duyur('Arabadan indin, meydan okuma bitti.'); this.birak(); return; }
      if (aktif.geri > 0) {
        const once = Math.ceil(aktif.geri);
        aktif.geri -= dt;
        if (aktif.e.tur === 'yaris') this.kilit = true;
        if (Math.ceil(aktif.geri) !== once) this.ses.say(aktif.geri <= 0);
        this.ekran.buyuk(aktif.geri > 0 ? String(Math.ceil(aktif.geri)) : 'Haydi!');
      } else aktif.t += dt;
      this[`${aktif.e.tur}Adim`](aktif.e, aktif, dt, a);
      if (this.hedef) { const h = this.hedef; if (uz(h.x, h.y, a.x, a.y) < 400) this.isaretler.push({ tur: 'hedef', x: h.x, y: h.y, r: h.r ?? 4, renk: h.renk3 }); }
      return;
    }
    if (!bos || !surer) { if (this.teklifte) { this.teklifte = null; this.ekran.kapat(); } return; }
    let yakinda = null;
    for (const e of this.liste) {
      const u = uz(e.x, e.y, a.x, a.y);
      if (u > 260) continue;
      if (e.tur === 'radar') this.radar(e, a, u); else if (e.tur !== 'rampa') {
        if (u > 9) this.isaretler.push({ tur: 'hedef', x: e.x, y: e.y, r: 2.6, renk: TURLER[e.tur].renk });
        if (u < 8 && a.surat < 1.5) yakinda = e;
        if (this.reddedilen === e.id && u > 20) this.reddedilen = null;
      }
    }
    this.ucus(a);
    if (yakinda && this.reddedilen !== yakinda.id) {
      if (this.teklifte === yakinda.id || this.ekran.acik) return;
      const e = yakinda;
      this.teklifte = e.id;
      const kapat = () => { this.teklifte = null; this.reddedilen = e.id; this.ekran.kapat(); };
      this.ekran.konus(e.ad, this.ozet(e), [['Başla', () => { kapat(); this.basla(e); }], ['Sonra', kapat]], { baslik: TURLER[e.tur].ad, yildiz: this.yildizi(e.id), ek: [`${e.odul} ₺`, this.rekoru(e.id) !== undefined ? `Rekorun ${e.tur === 'yaris' || e.tur === 'kovala' ? sn(this.rekoru(e.id)) : Math.round(this.rekoru(e.id))}` : ''].filter(Boolean) });
    } else if (!yakinda && this.teklifte) { this.teklifte = null; this.ekran.kapat(); }
  }

  /* ---- Yarış ---- */
  yarisBas(e, d) {
    d.yol = [];
    d.ara = [];
    for (let i = 1; i < e.yol.length; i++) { const p = surusYolu(this.ag, e.yol[i - 1], e.yol[i]); d.yol.push(...p); d.ara.push(e.yol[i]); }
    d.adet = this.ag.adet;
    this.ag.adet = Math.round(d.adet * 0.55);
    const s = new Surucu();
    s.yolVer(d.yol);
    d.p = s.p;
    d.i = 0;
    d.bitti = 0;
    d.rakipler = [];
    const yon = (i) => Math.atan2(d.p[i + 1][1] - d.p[i][1], d.p[i + 1][0] - d.p[i][0]);
    this.yerlestir(d.p[0][0], d.p[0][1], yon(0));
    this.ag.liste = this.ag.liste.filter((v) => v.binili || uz(v.x, v.y, d.p[0][0], d.p[0][1]) > 75);
    const RENK = [[0.75, 0.08, 0.06], [0.1, 0.45, 0.18], [0.85, 0.5, 0.05]];
    d.kurulacak = Array.from({ length: e.rakip }, (_, n) => ({ n, i: 2 + n * 2, yon: yon(2 + n * 2), boya: RENK[n] }));
    d.ad = ['Selim', 'Kadir', 'Yavuz'];
  }

  rakipKoy(e, d, k) {
    const [x, y] = d.p[k.i];
    const z = this.ag.yukseklik(x, y);
    if (z === undefined) return false;
    const v = { no: `rakip${k.n}`, tur: 1, x, y, z, yon: k.yon, hiz: 0, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 0, takili: 0, inat: 0, boya: k.boya, kir: 0.1, tohum: k.n / 3, huy: 1, kalici: true, hedef: true };
    const s = new Surucu({ usta: e.usta - k.n * 0.07, enHizli: 24 + e.usta * 12 });
    s.yolVer(d.yol);
    s.i = k.i;
    this.ag.liste.push(v);
    this.dunya.fizikVer(v, s);
    d.rakipler.push(v);
    return true;
  }

  // Köşede kalan rakip iki denemede çıkamazsa yolunun biraz ilerisine konur
  kurtar(v, a) {
    const s = v.surucu;
    const once = s.sonTakilma ?? { n: 0, i: 0 };
    if (s.i > once.i + 8) s.sonTakilma = { n: s.takilma ?? 0, i: s.i };
    else if ((s.takilma ?? 0) - once.n >= (uz(v.x, v.y, a.x, a.y) > 40 ? 1 : 2)) {
      for (let i = s.i + 3; i < Math.min(s.p.length - 1, s.i + 14); i++) {
        const [[x, y], [x1, y1]] = [s.p[i], s.p[i + 1]];
        if (this.engel.kisi(x, y, 1.3) || uz(x, y, a.x, a.y) < 6 || this.ag.liste.some((w) => w !== v && uz(x, y, w.x, w.y) < 5)) continue;
        Object.assign(v.fiz, { x, y, yon: Math.atan2(y1 - y, x1 - x), hiz: 7 });
        v.fiz.oturt(this.dunya.zemin);
        Object.assign(s, { i, geri: 0, takili: 0, yan: 0, sonTakilma: { n: s.takilma, i } });
        return;
      }
    }
  }

  yarisAdim(e, d, dt, a) {
    if (d.kurulacak.length && this.engel.hazir(a.x, a.y)) d.kurulacak = d.kurulacak.filter((k) => !this.rakipKoy(e, d, k));
    // Oyuncunun yoldaki yeri
    let en = Infinity;
    for (let i = Math.max(0, d.i - 6); i < Math.min(d.p.length, d.i + 30); i++) { const u = uz(d.p[i][0], d.p[i][1], a.x, a.y); if (u < en) { en = u; d.i = i; } }
    for (const v of d.rakipler) {
      const s = v.surucu;
      if (d.geri > 0) { s.carpan = 0; continue; }
      const fark = (s.i - d.i) * 4; // önde olan biraz bekler, geride kalan asılır
      s.carpan = fark > 30 ? Math.max(0.74, 1 - (fark - 30) * 0.0025) : fark < -25 ? Math.min(1.16, 1 - (fark + 25) * 0.003) : 1;
      s.nitro = fark < -12;
      this.kurtar(v, a);
      if (s.bitti && !v.bitirdi) { v.bitirdi = true; d.bitti++; }
    }
    const sira = 1 + d.rakipler.filter((v) => v.bitirdi || v.surucu.i > d.i).length;
    if (sira < (d.sira ?? 9) && d.t > 1) this.ses.vin();
    d.sira = sira;
    const kalan = (d.p.length - 1 - d.i) * 4;
    const [bx, by] = d.p[d.p.length - 1];
    const son = d.p[d.p.length - 3];
    if (uz(bx, by, a.x, a.y) < 260) this.esyalar.push({ model: 'kapi', x: bx, y: by, yon: Math.atan2(by - son[1], bx - son[0]), ust: -0.2, olcek: [1, 9, 1] });
    this.hedef = { x: bx, y: by, renk: '#d8322a', renk3: TURLER.yaris.renk, r: 3, yol: d.p.slice(d.i) };
    this.ekran.is({ ad: e.ad, adim: '', yazi: `${sira}. sıra, ${Math.max(0, Math.round(kalan / 10) * 10)} m`, sure: d.t, sayan: true, barlar: [['Yol', d.i / d.p.length, false]] });
    if (d.i < d.p.length - 4 || uz(bx, by, a.x, a.y) > 14) { if (d.t > 240) this.sonuc(e, 0, d.t, 'Yarış çoktan bitti. Yolu biraz daha tanı, yine gel.', { kucuk: true }); return; }
    const derece = d.bitti + 1;
    const yildiz = derece === 1 ? 3 : derece === 2 ? 2 : derece === 3 ? 1 : 0;
    if (derece === 1) this.say('yaris', 1);
    this.sonuc(e, yildiz, d.t, derece === 1 ? `Birinci! Süren ${sn(d.t)}.` : `${derece}. oldun, süren ${sn(d.t)}. ${derece < 4 ? 'Birincilik çok yakın.' : 'Virajdan önce frene bas, çıkışta gaza.'}`, { kucuk: true });
  }

  /* ---- Savrulma ---- */
  savrulBas(e, d) { Object.assign(d, { geri: 2, puan: 0, once: this.akis.drift }); }

  savrulAdim(e, d, dt, a) {
    const SURE = 40;
    const artis = Math.max(0, this.akis.drift - d.once);
    d.once = this.akis.drift;
    if (d.geri <= 0) d.puan += artis;
    const [b, i, u] = e.yildiz;
    const yildiz = d.puan >= u ? 3 : d.puan >= i ? 2 : d.puan >= b ? 1 : 0;
    const sonraki = [b, i, u, u][yildiz];
    this.ekran.is({ ad: e.ad, adim: '', yazi: `Savrulma ${Math.round(d.puan)}`, sure: Math.max(0, SURE - d.t), barlar: [[yildiz < 3 ? `${yildiz + 1}. yıldız ${sonraki}` : 'Üç yıldız!', d.puan / sonraki, false]] });
    if (d.t >= SURE) this.sonuc(e, yildiz, Math.round(d.puan), yildiz ? `${Math.round(d.puan)} puanlık lastik yaktın.` : `${Math.round(d.puan)} puan. Hızlanıp direksiyonu kır, el frenine kısa dokun, sonra gazla sürdür.`);
  }

  /* ---- Kurye serisi ---- */
  kuryeBas(e, d, a = this.araba()) { Object.assign(d, { adet: undefined, n: 0, sure: 12, geri: 0, kazanc: 0 }); this.kuryeSec(d, a); }

  kuryeSec(d, a) {
    for (let i = 0; i < 24; i++) {
      const [yon, r] = [a.yon + (Math.random() - 0.5) * (i < 12 ? 3 : 6.2), 170 + Math.random() * 260 + d.n * 8];
      const q = this.ag.enYakin(a.x + Math.cos(yon) * r, a.y + Math.sin(yon) * r, 0, false);
      if (!q || q.k.sinif > 4 || uz(q.x, q.y, a.x, a.y) < 130) continue;
      const rota = this.ag.rota([a.x, a.y], [q.x, q.y]);
      const son = rota?.nokta?.[rota.nokta.length - 1];
      if (!son || rota.uzun > 700 || rota.uzun > 2.3 * uz(a.x, a.y, ...son) || uz(a.x, a.y, ...son) < 110) continue; // dolambaçlı yol eğlenceli değil
      d.hedef = { x: son[0], y: son[1] };
      d.sure += Math.max(8, rota.uzun / (9.5 + Math.min(d.n, 14) * 0.4) + 6);
      d.tam = d.sure;
      return;
    }
    d.hedef ??= { x: a.x, y: a.y };
  }

  kuryeAdim(e, d, dt, a) {
    d.sure -= dt;
    const h = d.hedef;
    this.hedef = { x: h.x, y: h.y, r: 4, renk: TURLER.kurye.css, renk3: TURLER.kurye.renk };
    this.esyalar.push({ model: 'sandik', x: h.x, y: h.y, ust: 1.4 + 0.2 * Math.sin(this.t * 3), yon: this.t * 2, olcek: [2, 2, 2] });
    this.ekran.is({ ad: e.ad, adim: '', yazi: `Paket ${d.n + 1}`, sure: Math.max(0, d.sure), barlar: [['Süre', d.sure / d.tam, d.sure < 8]] });
    if (uz(h.x, h.y, a.x, a.y) < 7.5) {
      d.n++;
      d.kazanc += 25 + d.n * 5;
      this.ses.tin(0.9 + d.n * 0.05);
      this.akis.ekle(90, 'Teslimat');
      this.say('paket', 1);
      this.kuryeSec(d, a);
      return;
    }
    if (d.sure > 0) return;
    const [b, i, u] = e.yildiz;
    this.sonuc(e, d.n >= u ? 3 : d.n >= i ? 2 : d.n >= b ? 1 : 0, d.n, d.n ? `${d.n} paket teslim ettin.` : 'Hiçbir paket yetişmedi. Mavi çizgiyi izle, köşeleri kes.', { ekOdul: d.kazanc });
  }

  /* ---- Kovalama ---- */
  kovalaBas(e, d) { Object.assign(d, { geri: 0, can: 100, sure: e.sure }); }

  kovalaAdim(e, d, dt, a) {
    if (!d.v) {
      const on = this.ag.enYakin(a.x + Math.cos(a.yon) * 40, a.y + Math.sin(a.yon) * 40, a.yon, false);
      const z = on && this.ag.yukseklik(on.x, on.y);
      if (z === undefined || z === null) return;
      const s = new Surucu({ usta: e.usta, enHizli: 21 + e.usta * 9 });
      const v = { no: 'kacak', tur: e.id === 'v1' ? 1 : 0, x: on.x, y: on.y, z, yon: on.yon, hiz: 6, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 0, takili: 0, inat: 0, boya: e.boya, kir: 0, tohum: 0.1, huy: 1, kalici: true, hedef: true };
      s.hedefArac = this.dunya.ana;
      this.ag.liste = this.ag.liste.filter((q) => q.binili || uz(q.x, q.y, on.x, on.y) > 12);
      this.ag.liste.push(v);
      this.dunya.fizikVer(v, s);
      d.v = v;
    }
    const { v } = d;
    const s = v.surucu;
    if (!s.p.length || s.bitti || s.kalan < 60) { // yeni kaçış yolu: oyuncudan uzağa
      const kac = Math.atan2(v.y - a.y, v.x - a.x);
      for (let i = 0; i < 6; i++) {
        const [yon, r] = [kac + (Math.random() - 0.5) * (1 + i * 0.6), 350 + Math.random() * 350];
        const yol = surusYolu(this.ag, [v.x, v.y], [v.x + Math.cos(yon) * r, v.y + Math.sin(yon) * r]);
        if (yol?.length > 12) { s.yolVer(yol); break; }
      }
    }
    for (const o of this.dunya.olaylar) if (o.tur === 'arac' && (o.w === v || o.v === v) && (o.f === a || o.w?.fiz === a) && o.hiz > 1.5) { d.can -= 4 + o.hiz * 6; this.akis.ekle(o.hiz * 12, 'Çarptın'); }
    const uzak = uz(v.x, v.y, a.x, a.y);
    s.carpan = (0.6 + 0.4 * Math.max(0.2, d.can / 100)) * Math.max(0.45, Math.min(1, 1 - (uzak - 30) * 0.0075)); // arayı çok açınca oyalanır
    d.sure -= dt;
    d.uzak = uzak > 230 ? (d.uzak ?? 0) + dt : 0;
    d.duman = 1 - d.can / 100;
    this.hedef = { x: v.x, y: v.y, r: 0.9, renk: TURLER.kovala.css, renk3: TURLER.kovala.renk };
    this.ekran.is({ ad: e.ad, adim: '', yazi: uzak > 90 ? 'Kaçırıyorsun!' : 'Çarp ve durdur', sure: Math.max(0, d.sure), barlar: [['Kaçak', d.can / 100, true]] });
    if (d.can <= 0) this.sonuc(e, d.sure > e.sure * 0.5 ? 3 : d.sure > e.sure * 0.25 ? 2 : 1, e.sure - d.sure, `Durdurdun! ${Math.round(e.sure - d.sure)} saniye sürdü.`, { kucuk: true });
    else if (d.sure <= 0 || d.uzak > 8) this.sonuc(e, 0, 999, 'Kaçtı. Köşelerde içeriden gir, nitroyu düzlüğe sakla.', { kucuk: true });
  }

  /* ---- Radar ve rampa: durmadan ---- */
  radar(e, a, u) {
    this.esyalar.push({ model: 'radar', x: e.x - Math.sin(e.yon) * -5.2, y: e.y + Math.cos(e.yon) * -5.2, yon: e.yon + Math.PI });
    if (u > 30) this.radarSon.delete(e.id);
    if (u > 6.5 || this.radarSon.has(e.id) || a.surat < 9) return;
    this.radarSon.set(e.id, 1);
    const hiz = km(a.surat);
    const [b, i, c] = e.yildiz;
    const yildiz = hiz >= c ? 3 : hiz >= i ? 2 : hiz >= b ? 1 : 0;
    this.ekran.flas();
    this.ses.deklansor();
    this.say('radar', hiz);
    const once = this.yildizi(e.id);
    const { para, yeniRekor } = yildiz ? this.sonuc(e, yildiz, hiz, '', { sessiz: true }) : { para: 0 };
    this.duyur(`${e.ad}: ${hiz} km/sa. ${yildiz > once ? `${'★'.repeat(yildiz)} ` : ''}${yeniRekor ? 'Yeni rekor! ' : ''}${para ? `+${para} ₺` : yildiz < 3 ? `Sonraki yıldız ${e.yildiz[yildiz]} km/sa.` : ''}`);
    this.akis.ekle(hiz, 'Radar');
    if (hiz > 85) this.polis.sucla(0.45, 'Hız sınırını çok aştın.');
  }

  ucus(a) {
    if (a.havada && !this.kalkis) {
      const r = this.liste.find((e) => e.tur === 'rampa' && uz(e.x, e.y, a.x, a.y) < 9);
      this.kalkis = { x: a.x, y: a.y, r };
    } else if (!a.havada && this.kalkis) {
      const { x, y, r: e } = this.kalkis;
      this.kalkis = null;
      const metre = Math.round(uz(x, y, a.x, a.y) * 10) / 10;
      if (!e || metre < 4) return;
      const yildiz = e.yildiz.filter((n) => metre >= n).length;
      this.say('atlama', metre);
      const once = this.yildizi(e.id);
      const { para, yeniRekor } = yildiz ? this.sonuc(e, yildiz, metre, '', { sessiz: true }) : { para: 0 };
      this.duyur(`${e.ad}: ${metre.toFixed(1).replace('.', ',')} m uçtun. ${yildiz > once ? `${'★'.repeat(yildiz)} ` : ''}${yeniRekor ? 'Yeni rekor! ' : ''}${para ? `+${para} ₺` : yildiz < 3 ? `Sonraki yıldız ${e.yildiz[yildiz]} m.` : ''}`);
    }
  }
}

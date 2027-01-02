// Yürüyerek oynanan görev adımları: kediyi arama, tepsiyle çay taşıma, bilmeceyle yer bulma, penaltı, düğün konvoyu ve halay.
// docs/gorev.js'teki Gorevler sınıfına eklenir; adım adı `tur` ise turBas kurar, turAdim her karede çağrılır ve bitince true döner.
import { OYUNCU, gorunus } from './insan.js';
import { GORUNUS, KISILER } from './gorevler.js';
import { POZ } from './poz.js';
import { aci } from './yaya.js';

const SARI = [1, 0.75, 0.2];
const YESIL = [0.3, 0.85, 0.45];
const uz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sec = (d) => d[Math.floor(Math.random() * d.length)];
const yerel = ([x, y, a], p, q) => [x + Math.cos(a) * p - Math.sin(a) * q, y + Math.sin(a) * p + Math.cos(a) * q];

/* ---- Penaltı ---- */
const KALE = { uzak: 9, yan: 2.45, ust: 2.05 };
/* ---- Halay ---- */
export const TEMPO = 116; // vuruş/dk
const YONLER = ['sol', 'fren', 'gaz', 'sag'];

export const EK_ADIMLAR = {
  /** (x, y) çevresinde, kaldırımda, birbirinden uzak n boş nokta */
  kaldirimda(x, y, enAz, enCok, n, ara = 25) {
    const aday = [];
    const goz = new Set();
    for (let p = -enCok; p <= enCok; p += 50) for (let q = -enCok; q <= enCok; q += 50) for (const k of this.ag.goz.get(`${Math.floor((x + p) / 100)},${Math.floor((y + q) / 100)}`) ?? []) goz.add(k);
    for (const k of goz) for (const yan of [1, -1]) {
      const h = this.yayalar.hat(k, yan)?.h ?? [];
      for (let i = 3; i < h.length - 3; i += 4) { const l = uz(h[i], [x, y]); if (l > enAz && l < enCok && !this.engel.kisi(...h[i], 0.7)) aday.push(h[i]); }
    }
    const s = [];
    for (let dene = 0; dene < 200 && s.length < n && aday.length; dene++) { const a = sec(aday); if (s.every((b) => uz(a, b) > ara)) s.push(a); }
    return s;
  },

  /* ---- ara: kaybolan kediyi sesinden bul, ürkütmeden yaklaş ---- */
  araBas(s, d) { Object.assign(d, { ses: 1, kacti: 0, t: 0 }); },

  araAdim(s, d, dt, m, ana, kisi) {
    const uzakta = uz(s.yer, [m.x, m.y]);
    if (!d.h) {
      this.hedef = { x: s.yer[0], y: s.yer[1], r: 2, renk: YESIL, yazi: s.yazi };
      if (uzakta > s.r || !this.engel.hazir(...s.yer)) return false;
      d.yerler = this.kaldirimda(...s.yer, 12, s.r, 4, 22);
      if (!d.yerler.length) return false;
      // En uzaktaki köşeden başlasın
      d.yerler.sort((a, b) => uz(b, [m.x, m.y]) - uz(a, [m.x, m.y]));
      const [x, y] = d.yerler[0];
      d.h = this.hayvanlar.yap('kedi', x, y, { tuy: s.tuy, ozel: true, sabit: 1, otur: true, sure: 1e9, hiz: 0 });
      this.temizlik.push(() => { this.hayvanlar.liste = this.hayvanlar.liste.filter((h) => h !== d.h); });
    }
    const { h } = d;
    const l = Math.hypot(h.x - m.x, h.y - m.y);
    d.t += dt;
    this.hedef = { x: l < 9 ? h.x : s.yer[0], y: l < 9 ? h.y : s.yer[1], r: 0.5, renk: SARI, yazi: '', gizli: l > 9 && uzakta < s.r + 30 };
    d.bar = [l > 45 ? 'Ses uzaktan' : l > 20 ? 'Yaklaşıyorsun' : 'Çok yakın', Math.max(0.03, 1 - l / 85), false];
    d.yazi = !kisi && l < 60 ? 'Arabadan in, sesi dinle (E)' : l < 7 ? 'Koşma, yavaşça yaklaş' : s.ara;
    d.ses -= dt;
    if (d.ses <= 0) { d.ses = l < 20 ? 2.6 : 4; if (!h.git) { this.ses.miyav(Math.max(0.05, 0.85 - l / 75), 1.1); if (l < 24) this.balon?.soyle(h, 'Miyav', 1.3, 0.5); } }
    if (kisi && l < 6 && kisi.hiz > 3.2 && !h.git && d.kacti < 3 && d.yerler.length > 1) {
      d.kacti++;
      const yer = d.yerler.slice(1).sort((a, b) => uz(a, [h.x, h.y]) - uz(b, [h.x, h.y]))[0];
      d.yerler = [yer, ...d.yerler.filter((q) => q !== yer)];
      h.git = [...yer, 6.2];
      this.ses.miyav(0.9, 1.35);
      this.duyur('Ürktü, kaçtı! Bu sefer koşmadan yaklaş.');
    }
    // Köşeye sıkışırsa gideceği yere bırakılır
    if (h.git) { d.gidis = (d.gidis ?? 0) + dt; if (d.gidis > 16) { [h.x, h.y] = h.git; d.gidis = 0; } } else d.gidis = 0;
    this.eylem = kisi && l < 1.9 && !h.git ? { ad: 'Kucağına al', is: () => { d.aldi = true; } } : null;
    if (!d.aldi) return false;
    this.ses.miril();
    return true;
  },

  /* ---- tepsi: çayı dökmeden dağıt ---- */
  tepsiBas(s, d, a) { Object.assign(d, { kalan: null, sal: 0, t: 0 }); a.cay = 100; },

  tepsiAdim(s, d, dt, m, ana, kisi, a) {
    if (!d.kalan) {
      const n = this.engel.hazir(...s.yer) ? this.kaldirimda(...s.yer, 18, s.r, 14, 14) : [];
      if (!n.length) { this.hedef = { x: s.yer[0], y: s.yer[1], r: 1, renk: YESIL, yazi: 'Çay ocağı' }; return false; }
      // Her seferinde yürüme yolu kısa olan, ama dip dibe olmayan esnaf
      let son = s.yer;
      let toplam = 0;
      d.kalan = [];
      while (n.length && d.kalan.length < s.adlar.length) {
        const aday = n.map((yer) => ({ yer, l: uz(yer, son) })).sort((p, q) => p.l - q.l).slice(0, 6).map((q) => ({ ...q, yol: Math.max(q.l, this.ag.rota(son, q.yer, true)?.uzun ?? 1e4) }));
        const q = aday.sort((p, r) => Math.abs(p.yol - 50) - Math.abs(r.yol - 50))[0];
        toplam += Math.min(q.yol, 250);
        son = q.yer;
        n.splice(n.indexOf(son), 1);
        d.kalan.push({ yer: son, ad: s.adlar[d.kalan.length] });
      }
      d.adet = d.kalan.length;
      for (const q of d.kalan) { q.k = Object.assign(this.kisiYap({ ...gorunus(Math.random, false), tohum: Math.random() }, ...q.yer, Math.random() * 6), { bakan: true }); a.kisiler.push(q.k); }
      this.sureKur(s, a, toplam * 1.25);
    }
    const q = d.kalan[0];
    const l = uz(q.yer, [m.x, m.y]);
    this.hedef = { x: q.yer[0], y: q.yer[1], r: 0.8, renk: YESIL, yazi: `Çay: ${q.ad}`, yaya: true };
    d.bar = ['Çay', a.cay / 100, a.cay < 45];
    if (!kisi) { d.yazi = 'Tepsi elinde, arabadan in (E)'; return false; }
    d.yazi = undefined;
    // Ani hızlanma, sert dönüş ve koşu çayı sallar
    const sars = Math.abs(kisi.dv ?? 0) * 0.055 + Math.abs(kisi.donusHizi ?? 0) * kisi.hiz * 0.05 + (kisi.hiz > 3 ? 0.62 : 0) + (kisi.hava ? 1.2 : 0);
    d.sal += (sars - d.sal) * (1 - Math.exp(-dt * 3.2));
    d.t += dt;
    Object.assign(kisi, { gorevPoz: POZ.tepsi, denge: Math.sin(d.t * 7) * Math.min(1, d.sal) });
    if (d.sal > 0.42) { const once = a.cay; a.cay = Math.max(0, a.cay - (d.sal - 0.42) * dt * 20); if (Math.floor(once / 12) !== Math.floor(a.cay / 12)) this.ses.sangirti(); }
    if (a.cay <= 0) { this.kaybet('Bardakta çay kalmadı. Koşma, köşeleri de geniş al.'); return false; }
    const [c, sn] = [Math.cos(kisi.yon), Math.sin(kisi.yon)];
    const eg = kisi.denge * 0.16;
    this.esyalar.push({ model: `tepsi${d.kalan.length}`, x: kisi.x + c * 0.36 + sn * 0.27, y: kisi.y + sn * 0.36 - c * 0.27, z: kisi.z + kisi.hava + 1.36 * kisi.boy, don: [c, sn, 0, -sn * Math.cos(eg), c * Math.cos(eg), Math.sin(eg), sn * Math.sin(eg), -c * Math.sin(eg), Math.cos(eg)] });
    if (l > 2.2) return false;
    d.kalan.shift();
    Object.assign(q.k, { poz: POZ.selam, pozOnce: undefined });
    this.balon?.soyle(q.k, a.cay > 70 ? sec(['Eline sağlık, sıcacık.', 'Ooo, tam zamanında!', 'Bereketli olsun.']) : sec(['Yarısı tepside kalmış bunun.', 'Olsun, içeriz.']), 2.6);
    this.ses.tin(1 + (d.adet - d.kalan.length) * 0.08);
    return !d.kalan.length;
  },

  /** Oyuncu birine çarptı */
  sarsil() { const { aktif: a } = this; if (a?.s?.tur === 'tepsi') { a.cay = Math.max(1, a.cay - 14); this.ses.sangirti(); this.duyur('Çarptın, çay döküldü.'); } },

  /* ---- bul: yeri tarif edilen yapı ---- */
  bulBas(s, d) { Object.assign(d, { t: 0, enYakin: null }); this.ekran.konus('Bilmece', s.bilmece, [['Anladım', () => { this.konusuyor = false; this.ekran.kapat(); }]], { baslik: s.baslik }); this.konusuyor = true; },

  bulAdim(s, d, dt, m, ana, kisi) {
    d.t += dt;
    const l = uz(s.yer, [m.x, m.y]);
    d.ilk ??= Math.max(l, 200);
    const ipucu = d.t > (s.ipucu ?? 100);
    this.hedef = { x: s.yer[0], y: s.yer[1], r: 2, renk: SARI, yazi: ipucu ? 'İpucu: haritada işaretli' : '', gizli: !ipucu };
    d.yazi = l < s.r + 25 ? (kisi ? 'Buralarda bir yerde…' : 'Arabadan in, yapıya yürü (E)') : s.kisa;
    d.bar = [l > 320 ? 'Buz gibi' : l > 170 ? 'Soğuk' : l > 90 ? 'Ilık' : l > s.r + 12 ? 'Sıcak' : 'Yanıyor', Math.max(0.04, 1 - l / (d.ilk * 1.1)), false];
    if (!kisi || kisi.dolmus || l > s.r) return false;
    this.ses.deklansor();
    this.balon?.soyle(kisi, s.ad, 3.5);
    this.duyur(s.bilgi);
    return true;
  },

  /* ---- penalti: beş vuruş, önce yön sonra yükseklik ---- */
  penaltiBas(s, d, a) {
    const S = [...s.saha];
    Object.assign(d, { S, no: 0, gol: [], hal: 'bekle', t: 0, top: [...yerel(S, 0, 0), 0.11] });
    const ben = Object.assign(this.kisiYap({ ...OYUNCU, tohum: 0.9 }, ...yerel(S, -1.5, 0.45), S[2]), { elde: true });
    const kaleci = Object.assign(this.kisiYap(s.kaleci, ...yerel(S, KALE.uzak - 0.35, 0), S[2] + Math.PI), { elde: true, poz: POZ.kaleci, dal: 0 });
    const cocuk = [[1.5, 3.9], [2.8, 4.3], [4.2, 4.1], [3.4, -4.2], [5, -4]].map(([p, q], i) => Object.assign(this.kisiYap({ ...gorunus(Math.random, true), tohum: i / 5 }, ...yerel(S, p, q), S[2] + (q > 0 ? -1.9 : 1.9)), { elde: true }));
    Object.assign(d, { ben, kaleci, cocuk });
    a.kisiler.push(ben, kaleci, ...cocuk);
    this.gizleBen = true;
    this.kontrol = (k) => { if (['gaz', 'el', 'korna'].includes(k)) this.penaltiBasildi(d); };
    this.ekran.vurDugme('Vur', () => this.penaltiBasildi(d));
    this.temizlik.push(() => { this.ekran.vurDugme(null); this.kontrol = null; this.gizleBen = false; });
  },

  penaltiBasildi(d) {
    if (d.hal === 'yon') { Object.assign(d, { hal: 'boy', y: d.nisan, t: 0 }); this.ses.tin(0.9); } else if (d.hal === 'boy') {
      const zor = d.no / 4;
      const bildi = Math.random() < 0.38 + 0.2 * zor;
      Object.assign(d, { hal: 'kos', z: d.boyu, t: 0, kacar: bildi ? d.y : (Math.sign(d.y) || 1) * -(0.5 + Math.random() * 1.6), tepki: 0.16 - 0.07 * zor });
    }
  },

  penaltiAdim(s, d, dt, m, ana, kisi, a) {
    const { S, ben, kaleci } = d;
    d.t += dt;
    const dik = globalThis.innerWidth < globalThis.innerHeight;
    const [kx, ky] = yerel(S, dik ? -8.6 : -5.1, dik ? -0.35 : -0.95);
    this.kamera = { x: kx, y: ky, boy: dik ? 2.1 : 1.72, yon: S[2] + (dik ? 0.02 : 0.1), yatis: dik ? 79 : 84 };
    this.hedef = { x: S[0], y: S[1], renk: SARI, gizli: true, yazi: '' };
    const golS = d.gol.filter(Boolean).length;
    d.bar = [`Gol ${golS}`, d.no / 5, false];
    const hiz = 1.5 + d.no * 0.22;
    const isaret = (y, z) => { const [x, q] = yerel(S, KALE.uzak - 0.1, y); this.esyalar.push({ model: 'nisan', x, y: q, z: this.yer(x, q) + z, yon: S[2] + Math.PI }); };
    const [gx, gy] = yerel(S, KALE.uzak, 0);
    this.esyalar.push({ model: 'kale', x: gx, y: gy, yon: S[2] + Math.PI });
    const seyirci = (poz) => d.cocuk.forEach((c, i) => { c.poz = poz === POZ.sevinc && i % 2 ? POZ.alkis : poz; });
    if (d.hal === 'bekle') {
      d.yazi = `${d.no + 1}. vuruş`;
      Object.assign(kaleci, { dal: 0, x: yerel(S, KALE.uzak - 0.35, 0)[0], y: yerel(S, KALE.uzak - 0.35, 0)[1], hava: 0 });
      [ben.x, ben.y] = yerel(S, -1.5, 0.45);
      Object.assign(ben, { poz: 0, hiz: 0, yon: S[2] });
      d.top = [...yerel(S, 0, 0), 0.11];
      seyirci(0);
      if (d.t > 0.9) Object.assign(d, { hal: 'yon', t: 0, faz: Math.random() * 6 });
    } else if (d.hal === 'yon') {
      d.yazi = 'Yönü seç: bas';
      d.nisan = (KALE.yan + 0.25) * Math.sin(d.t * hiz + d.faz);
      isaret(d.nisan, 0.95);
    } else if (d.hal === 'boy') {
      d.yazi = 'Yüksekliği seç: bas';
      d.boyu = 0.2 + 2.25 * (0.5 - 0.5 * Math.cos(d.t * hiz * 1.5));
      isaret(d.y, d.boyu);
    } else if (d.hal === 'kos') { // koşup vurur
      d.yazi = '…';
      const u = Math.min(1, d.t / 0.55);
      [ben.x, ben.y] = yerel(S, -1.5 + 1.2 * u, 0.45 - 0.22 * u);
      ben.hiz = u < 1 ? 2.3 : 0;
      if (d.t > 0.42) ben.poz = POZ.sut;
      if (d.t > 0.72) { Object.assign(d, { hal: 'uc', t: 0 }); this.ses.top(1); }
    } else if (d.hal === 'uc') {
      ben.hiz = 0;
      const sn = 0.62;
      const u = d.t / sn;
      const ky2 = Math.sign(d.kacar) * Math.min(Math.abs(d.kacar), Math.max(0, (d.t - d.tepki) * 4.9));
      kaleci.dal = -Math.sign(ky2) * Math.min(1, Math.abs(ky2) / 0.9) * (Math.abs(d.kacar) > 0.45 ? 1 : 0.1);
      [kaleci.x, kaleci.y] = yerel(S, KALE.uzak - 0.35, ky2 * 0.62);
      kaleci.hava = Math.abs(kaleci.dal) * 0.35 * Math.sin(Math.min(1, d.t / 0.6) * Math.PI * 0.8);
      const p = Math.min(u, d.tuttu ? 1 : 1.17);
      const [x, y] = yerel(S, KALE.uzak * p, d.y * p);
      const z = 0.11 + (d.z - 0.11) * p + 0.55 * Math.sin(Math.PI * Math.min(1, p)) * (1 - d.z / 4);
      if (!d.sonuc) d.top = [x, y, z];
      if (u >= 1 && !d.sonuc) {
        const iceri = Math.abs(d.y) < KALE.yan - 0.05 && d.z < KALE.ust - 0.06;
        d.tuttu = iceri && Math.abs(d.y - ky2) < 0.66 && d.z < 1.75;
        d.sonuc = d.tuttu ? 'Kaleci tuttu!' : iceri ? 'GOL!' : d.z >= KALE.ust - 0.06 && Math.abs(d.y) < KALE.yan ? 'Üstten dışarı' : 'Yandan dışarı';
        d.gol.push(iceri && !d.tuttu);
        d.bitT = d.t;
        this.ekran.buyuk(d.sonuc);
        if (iceri && !d.tuttu) { this.ses.seyirci(1); this.ses.tin(1.3); ben.poz = POZ.sevinc; seyirci(POZ.sevinc); } else { this.ses.top(0.6); ben.poz = POZ.uzgun; seyirci(d.tuttu ? 0 : POZ.bel); if (d.tuttu) [d.top[0], d.top[1]] = [kaleci.x - Math.cos(S[2]) * 0.3, kaleci.y - Math.sin(S[2]) * 0.3]; }
      }
      if (d.sonuc) {
        const g = d.t - d.bitT; // ağa değen top yere düşer
        if (!d.tuttu && d.gol.at(-1)) { const [x2, y2] = yerel(S, KALE.uzak + 0.75, d.y); d.top = [x2, y2, Math.max(0.11, d.z - 4.9 * g * g)]; } else if (!d.tuttu) { const [x2, y2] = yerel(S, KALE.uzak * (1 + g * 0.9), d.y * (1 + g * 0.9)); d.top = [x2, y2, Math.max(0.11, d.z - 2.5 * g * g)]; }
        d.yazi = d.sonuc;
        if (g > 1.9) {
          d.no++;
          Object.assign(d, { hal: 'bekle', t: 0, sonuc: null, tuttu: false });
          const gol = d.gol.filter(Boolean).length;
          if (d.no >= 5) { if (gol < 3) { this.kaybet(`${gol} gol attın. Takıma girmek için üç gol lazım.`); return false; } a.madalya = gol >= 5 ? 3 : gol === 4 ? 2 : 1; return true; }
          if (gol + 5 - d.no < 3) { this.kaybet(`${gol} gol attın, üçü artık bulamazsın.`); return false; }
        }
      }
    }
    this.esyalar.push({ model: 'top', x: d.top[0], y: d.top[1], z: this.yer(d.top[0], d.top[1]) + d.top[2], yon: d.hal === 'uc' ? d.t * 14 : 0 });
    return false;
  },

  yer(x, y) { return this.ag.yukseklik(x, y) ?? 0; },

  /* ---- konvoy: düğün arabaları peşinde ---- */
  konvoyBas(s, d, a) { Object.assign(d, { arac: [], korna: 2, kopuk: 0 }); a.konvoy = d.arac; this.iz = null; }, // görev bitince kaldırılırlar: docs/gorev.js

  // Arabanın arkasındaki yol: konvoy oradan dizilir
  geriIz(ana) {
    const q = this.ag.enYakin(ana.x, ana.y, ana.yon, false);
    const son = { x: ana.x, y: ana.y, yon: ana.yon };
    if (!q || q.uzak > 7) return [{ ...son, s: 0 }];
    const ters = Math.cos(Math.atan2(q.k.p[q.i][1] - q.k.p[q.i - 1][1], q.k.p[q.i][0] - q.k.p[q.i - 1][0]) - ana.yon) < 0;
    const gerisi = ters ? q.k.p.slice(q.i) : q.k.p.slice(0, q.i).reverse();
    const yan = -Math.sin(ana.yon) * (ana.x - q.x) + Math.cos(ana.yon) * (ana.y - q.y); // şeritteki yeri
    const nokta = [];
    let [x, y, kalan] = [q.x, q.y, 42];
    for (const [px, py] of gerisi) {
      const l = Math.hypot(px - x, py - y);
      const yon = Math.atan2(y - py, x - px);
      for (let u = 1; u <= Math.min(l, kalan); u++) nokta.push({ x: x + ((px - x) / l) * u - Math.sin(yon) * yan, y: y + ((py - y) / l) * u + Math.cos(yon) * yan, yon });
      kalan -= l;
      if (kalan <= 0) break;
      [x, y] = [px, py];
    }
    const iz = [...nokta.reverse(), son];
    iz.forEach((p, i) => { p.s = i ? iz[i - 1].s + Math.hypot(p.x - iz[i - 1].x, p.y - iz[i - 1].y) : 0; });
    return iz;
  },

  konvoyAdim(s, d, dt, m, ana, kisi, a) {
    const [x, y] = s.yer;
    const l = uz(s.yer, [ana.x, ana.y]);
    if (!kisi && !this.iz?.hazir) { this.iz = this.geriIz(ana); this.iz.hazir = true; }
    const iz = this.iz ?? [];
    this.hedef = { x, y, r: 2.2, renk: YESIL, yazi: s.yazi };
    // Arkada yer açıldıkça sıraya girerler
    const no = d.arac.length;
    if (iz.length && no < s.boyalar.length && iz.at(-1).s - iz[0].s > 10 + no * 8.5) {
      const v = { no: `dugun${no}`, tur: no === 1 ? 1 : 0, x: 0, y: 0, z: 0, yon: 0, hiz: 0, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 0, takili: 0, inat: 0, boya: s.boyalar[no], kir: 0.08, tohum: no / 3, huy: 1, kalici: true, kukla: true, s: iz.at(-1).s - 9.5 - no * 8.5 };
      this.konvoyYer(v, iz, 1);
      this.ag.liste = this.ag.liste.filter((q) => q.kalici || uz([q.x, q.y], [v.x, v.y]) > 7);
      d.arac.push(v);
      this.ag.liste.push(v);
    }
    const son = iz.at(-1)?.s ?? 0;
    let enAcik = 0;
    d.arac.forEach((v, i) => {
      if (v.fiz) { v.savruk = (v.savruk ?? 0) + dt; if (v.savruk < 2.5) return; v.fiz = undefined; v.savruk = 0; }
      const on = i ? d.arac[i - 1].s - 7.5 : son - 9;
      const ara = on - v.s;
      const istenen = Math.max(0, Math.min(18, ara * 0.9));
      v.hiz += Math.max(-9 * dt, Math.min(6 * dt, istenen - v.hiz));
      v.fren = istenen < v.hiz - 0.4 ? 1 : 0;
      v.s += v.hiz * dt;
      this.konvoyYer(v, iz, dt);
      if (!this.ag.liste.includes(v)) this.ag.liste.push(v);
      enAcik = Math.max(enAcik, ara);
    });
    const sonArac = d.arac.at(-1);
    d.bar = ['Konvoy', Math.max(0, 1 - enAcik / 55), enAcik > 34];
    d.kopuk = enAcik > 55 ? d.kopuk + dt : 0;
    if (d.kopuk > 2.5) { this.kaybet('Konvoy koptu. Arkadakilere bak, arayı açma.'); return false; }
    d.korna -= dt;
    if (d.korna <= 0 && sonArac) { const v = sec(d.arac); const g = Math.max(0.1, 0.55 - Math.hypot(v.x - m.x, v.y - m.y) / 90); [0, 0.22, 0.44, 0.58, 0.72].forEach((t) => setTimeout(() => this.ses.korna(g, 0.92 + v.tohum * 0.3, 0.09), t * 1000)); d.korna = 3.5 + Math.random() * 4; }
    if (ana) this.esyalar.push({ model: 'gelincicek', x: ana.x + Math.cos(ana.yon) * 0.25, y: ana.y + Math.sin(ana.yon) * 0.25, z: ana.z + this.dis.boy(ana.tur ?? 0).ust - 0.02, yon: ana.yon });
    if (kisi) { d.yazi = 'Arabana bin (E)'; return false; }
    d.yazi = enAcik > 34 ? 'Yavaşla, konvoy kopuyor' : l < 9 && Math.abs(ana.hiz) >= 1 ? 'Geldin, dur' : undefined;
    if (l < 9 && Math.abs(ana.hiz) < 1) for (const v of d.arac) v.fren = 1;
    d.bekle = l < 9 && Math.abs(ana.hiz) < 1 ? (d.bekle ?? 0) + dt : 0;
    return d.bekle > 0.8 && !a.bitti;
  },

  konvoyYer(v, iz, dt) {
    while (v.i === undefined || (v.i < iz.length - 2 && iz[v.i + 1].s < v.s)) v.i = (v.i ?? -1) + 1;
    const [p, q] = [iz[v.i], iz[Math.min(v.i + 1, iz.length - 1)]];
    const t = Math.min(1, Math.max(0, (v.s - p.s) / (q.s - p.s || 1)));
    [v.x, v.y] = [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t];
    const yon = q === p ? p.yon : Math.atan2(q.y - p.y, q.x - p.x);
    const f = aci(yon - v.yon) * (1 - Math.exp(-dt * 8));
    v.yon += dt === 1 ? aci(yon - v.yon) : f;
    v.teker = Math.max(-0.5, Math.min(0.5, aci(yon - v.yon)));
    v.donus = (v.donus + (v.hiz * (dt === 1 ? 0 : dt)) / 0.31) % (Math.PI * 2);
    v.z = this.ag.yukseklik(v.x, v.y) ?? v.z;
  },

  // Arabanın geçtiği yol: konvoy bunun üstünden gelir
  izYaz(ana) {
    const iz = (this.iz ??= []);
    const son = iz.at(-1);
    const l = son ? Math.hypot(ana.x - son.x, ana.y - son.y) : 1;
    if (l > 30) { iz.length = 0; iz.hazir = false; } // başka yere taşındı
    if (l > 0.6) iz.push({ x: ana.x, y: ana.y, yon: ana.yon, s: (iz.at(-1)?.s ?? 0) + (iz.length ? l : 0) });
  },

  /* ---- halay: davul zurnaya göre yön tuşları ---- */
  halayBas(s, d, a) {
    const S = s.saha;
    const vurus = 60 / TEMPO;
    // Notalar: önce vuruş başı, sonra araya yarım vuruşlar
    const not = [];
    const desen = ['0...1...2...3...', '0.0.3.3.1...2...', '0.3.0.3.1.1.2...', '0.3.1.2.0.33....', '0.0.33..1.2.12..', '0.3.0.33.1.2.12.', '0.33.0.33.12.12.'];
    for (let c = 0; c < s.cumle; c++) { const e = desen[Math.min(c, desen.length - 1)]; for (let i = 0; i < 16; i++) if (e[i] !== '.' && e[i] !== undefined) not.push({ t: (4 + c * 8 + i / 2) * vurus, yon: Number(e[i]) }); }
    Object.assign(d, { t: -0.6, not, vurus, son: (4 + s.cumle * 8 + 2) * vurus, puan: 0, seri: 0, enSeri: 0, cosku: 0.45, S });
    const n = s.konuk.length;
    d.dizi = s.konuk.map((k, i) => {
      const gor = k === 'ben' ? { ...OYUNCU, tohum: 0.9 } : typeof k === 'string' ? KISILER[k]?.gor ?? GORUNUS[k] : k;
      const o = (i - (n - 1) / 2) * 0.13; // hafif yay
      const p = Object.assign(this.kisiYap(gor, ...yerel(S, -Math.cos(o) * 6 + 6, Math.sin(o) * 6.05), S[2] - o), { elde: true, poz: POZ.halay, boy: (gor.boy ?? 1) * 0.5 + 0.5 });
      a.kisiler.push(p);
      return p;
    });
    d.davul = Object.assign(this.kisiYap(GORUNUS.davulcu, ...yerel(S, 2.9, 3.6), S[2] + Math.PI + 0.7), { elde: true, poz: POZ.omuz });
    d.zurna = Object.assign(this.kisiYap(GORUNUS.zurnaci, ...yerel(S, 3.4, 2.5), S[2] + Math.PI + 0.5), { elde: true, poz: POZ.zurna });
    d.seyirci = Array.from({ length: 9 }, (_, i) => { const o = (i - 4) * 0.2; return Object.assign(this.kisiYap({ ...gorunus(), tohum: Math.random() }, ...yerel(S, -3.1 - (i % 2) * 0.8, o * 6), S[2]), { elde: true, poz: POZ.alkis }); });
    a.kisiler.push(d.davul, d.zurna, ...d.seyirci);
    this.gizleBen = true;
    this.ekran.ritim(YONLER, (k) => this.halayBasildi(d, k));
    this.kontrol = (k) => this.halayBasildi(d, k);
    this.temizlik.push(() => { this.ekran.ritim(null); this.ses.halayDur?.(); this.kontrol = null; this.gizleBen = false; });
  },

  halayBasildi(d, k) {
    const y = YONLER.indexOf(k);
    if (y < 0) return;
    const n = d.not.find((q) => !q.bitti && q.yon === y && Math.abs(q.t - d.t) < 0.2);
    if (!n) { d.seri = 0; d.cosku = Math.max(0.15, d.cosku - 0.03); this.ekran.ritimSonuc(y, ''); return; }
    const iyi = Math.abs(n.t - d.t) < 0.095;
    n.bitti = true;
    d.puan += iyi ? 1 : 0.6;
    d.seri++;
    d.enSeri = Math.max(d.enSeri, d.seri);
    d.cosku = Math.min(1.15, d.cosku + 0.035);
    this.ekran.ritimSonuc(y, iyi ? 'Oyy!' : 'İyi');
  },

  halayAdim(s, d, dt, m, ana, kisi, a) {
    if (!d.basladi) { d.basladi = true; d.t = -0.6; this.ses.halay?.(TEMPO, s.cumle, 0.6); if (typeof this.ses.saat === 'number') d.t0 = this.ses.saat + 0.6; }
    d.t += dt;
    // Oklar müzikten kaymasın
    if (d.t0 !== undefined && typeof this.ses.saat === 'number') { const f = this.ses.saat - d.t0 - d.t; d.t += Math.abs(f) > 0.25 ? f : f * 0.15; }
    const v = d.t / d.vurus;
    for (const n of d.not) if (!n.bitti && d.t - n.t > 0.2) { n.bitti = true; n.kacti = true; d.seri = 0; d.cosku = Math.max(0.15, d.cosku - 0.06); }
    for (const p of d.dizi) Object.assign(p, { vurus: v, cosku: d.cosku });
    d.davul.vurus = v;
    d.zurna.vurus = v;
    this.ekran.ritimCiz(d.not, d.t, d.seri, d.puan / d.not.length);
    const [S, ka] = [d.S, 0.34 * Math.sin(d.t * 0.16)];
    const dik = globalThis.innerWidth < globalThis.innerHeight;
    const [kx, ky] = yerel(S, 0.3 + Math.cos(ka) * (dik ? 11 : 5.6), Math.sin(ka) * 5.6);
    const yon = Math.atan2(S[1] + Math.sin(S[2]) * 0.2 - ky, S[0] + Math.cos(S[2]) * 0.2 - kx);
    this.kamera = { x: kx, y: ky, boy: 1.75, yon, yatis: 81.5 };
    this.hedef = { x: S[0], y: S[1], renk: SARI, gizli: true, yazi: 'Halay' };
    // Başı çekenin mendili ve davul
    const bas = d.dizi[0];
    const sal = Math.sin(v * Math.PI * 2) * 0.16;
    const [mx, my] = yerel([bas.x, bas.y, bas.yon], 0.06 + sal, 0.5);
    this.esyalar.push({ model: 'mendil', x: mx, y: my, z: this.yer(mx, my) + 1.62 * bas.boy + Math.abs(sal) * 0.5, yon: bas.yon + sal * 5 });
    const [dx, dy] = yerel([d.davul.x, d.davul.y, d.davul.yon], 0.3, 0.08);
    this.esyalar.push({ model: 'davul', x: dx, y: dy, z: this.yer(dx, dy) + 0.98, yon: d.davul.yon + 0.15 });
    const [zx, zy] = yerel([d.zurna.x, d.zurna.y, d.zurna.yon], 0.13, 0);
    this.esyalar.push({ model: 'zurna', x: zx, y: zy, z: this.yer(zx, zy) + 1.57 * d.zurna.boy, yon: d.zurna.yon });
    if (d.t < d.son) return false;
    const oran = d.puan / d.not.length;
    if (oran < 0.45) { this.kaybet('Ayağın karıştı ama kimse alınmadı. Davulun vuruşunu dinle, ok çizgiye gelince bas.'); return false; }
    a.madalya = oran > 0.85 ? 3 : oran > 0.66 ? 2 : 1;
    return true;
  },
};

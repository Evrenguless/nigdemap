// Oyuncunun yürüyüşü: hızlanma, dönüş, zıplama, adım sesi, takip kamerası ve çevreyle etkileşim (oturma, kedi sevme, selam). Duruşu docs/poz.js hesaplar.
import { POZ } from './poz.js';
import { aci, yuruyusAdimi } from './yaya.js';

export const [YURUME, KOSMA] = [2.1, 5.8]; // m/sn
// [ad, kaç metre geriden, yerden yükseklik, eğim, omuz payı (sağa, m)]
export const BAKIS_YAYA = [['Arkadan', 3.9, 1.98, 80, 0.34], ['Gözünden', -0.12, 1.64, 83, 0], ['Yukarıdan', 17, 24, 38, 0]];
const YERCEKIMI = 11;
const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
const yaklas = (v, h, dt, k) => v + (h - v) * (1 - Math.exp(-dt * k));

const SELAM = ['Aleykümselam.', 'Merhaba, kolay gelsin.', 'Selam, hayırlı günler.', 'Aleykümselam kardeşim.', 'Merhaba, nasılsın?', 'Sağ ol, sana da iyi günler.', 'Hoş geldin, buyur.', 'Selam, hava da pek güzel.'];
const COCUK = ['Selam abi!', 'Merhaba!', 'Top oynayalım mı?', 'Selam! Araban çok güzelmiş.'];
const SOHBET = ['Elma bu sene bol.', 'Akşama maç var, bize gelsene.', 'Bor yolu yine kalabalıktı.', 'Yeni müdür nasıl biriymiş?', 'Oğlan üniversiteyi kazandı!', 'Patatesi bu sene kaça verdin?', 'Bir çay içelim mi şurada?', 'Kaleye çıktın mı hiç geceleyin?', 'Aladağlar\'da kar hâlâ duruyor.', 'Sen şimdi düz git, ışıklardan sola.', 'Gazoz içelim, soğuk soğuk.', 'Akşam tava yaptım, kalan sana.'];
const CARPTI = ['Yavaş biraz!', 'Hop, dikkat!', 'Önüne baksana!', 'Ne bu acele?', 'Pardon, görmedim.'];
const sec = (d) => d[Math.floor(Math.random() * d.length)];

/** Oyuncuyu kısa bir adım yürütür. g: { ileri, yanal, kos } (-1..1); dolu(x, y): orada durulamaz; yer(x, y): yükseklik; olay: { adim(güç), inis(hız) } */
export function yurut(k, g, dt, { dolu, yer, olay, surukle }) {
  const guc = Math.min(1, Math.hypot(g.ileri, g.yanal));
  const yavas = k.yavas ?? 1; // taşıdığı yük
  let hedef = guc > 0.12 ? (g.kos && yavas > 0.7 ? KOSMA * (k.hizli ?? 1) : YURUME * Math.max(0.45, guc)) * yavas : 0;
  const once = k.hiz;
  let donus = 0;
  if (hedef) {
    const fark = aci(k.bak + Math.atan2(-g.yanal, g.ileri) - k.yon);
    const enCok = k.hiz > 3.2 ? 6.5 : 11; // koşarken geniş döner
    donus = sinirla(fark * 9, -enCok, enCok);
    k.yon += Math.abs(donus * dt) > Math.abs(fark) ? fark : donus * dt;
    if (Math.abs(fark) > 1.9 && k.hiz > 3) hedef *= 0.25; // ters dönüşte önce frenler
    // Kamera yavaşça arkaya geçer; geriye yürürken ve elle bakarken dönmez
    if (g.ileri >= 0 && !surukle && !(k.elle > 0)) k.bak += aci(k.yon - k.bak) * (1 - Math.exp(-dt * (g.yanal ? 1.5 : 2.5)));
  }
  const ivme = k.hava ? 2 : hedef > k.hiz ? (g.kos ? 9 : 8) : 13;
  k.hiz += sinirla(hedef - k.hiz, -ivme * dt, ivme * dt);
  if (k.hiz < 0.02 && !hedef) k.hiz = 0;
  if (k.hiz > 0.05) {
    const sikisik = dolu(k.x, k.y);
    let gitti = false;
    for (const sap of [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15]) {
      const u = k.hiz * Math.cos(sap) * dt;
      const [x, y] = [k.x + Math.cos(k.yon + sap) * u, k.y + Math.sin(k.yon + sap) * u];
      if (dolu(x, y, sikisik)) continue;
      [k.x, k.y, gitti] = [x, y, true];
      if (Math.abs(sap) > 0.6) k.hiz = Math.min(k.hiz, YURUME); // duvara sürtünce yavaşlar
      break;
    }
    if (!gitti) k.hiz = 0;
  }
  k.dv = yaklas(k.dv ?? 0, (k.hiz - once) / dt, dt, 8);
  k.donusHizi = yaklas(k.donusHizi ?? 0, donus, dt, 8);
  k.ivme = sinirla(k.dv * 0.016, -0.13, 0.16);
  k.viraj = sinirla(k.donusHizi * k.hiz * 0.011, -0.24, 0.24);
  k.havaH -= YERCEKIMI * dt;
  k.hava += k.havaH * dt;
  if (k.hava <= 0) {
    if (k.havaH < -2) { olay.inis(-k.havaH); k.cok = Math.min(1, -k.havaH / 6); k.hiz *= 0.8; }
    k.hava = k.havaH = 0;
  }
  k.cok = Math.max(0, (k.cok ?? 0) - dt * 3.4);
  const z = yer(k.x, k.y);
  if (z !== undefined) k.z = Math.abs(z - k.z) > 1.2 ? z : yaklas(k.z, z, dt, 18); // basamakta sekmesin
  const adim = Math.floor(k.evre / Math.PI);
  yuruyusAdimi(k, dt);
  if (!k.hava && k.hiz > 0.4 && Math.floor(k.evre / Math.PI) !== adim) olay.adim(k.hiz);
  // Dururken: gözünün baktığı yere başını çevirir, uzun beklerse ellerini cebine sokar, gerinir
  k.bos = k.hiz > 0.1 || hedef ? 0 : (k.bos ?? 0) + dt;
  const fark = aci(k.bak - k.yon);
  k.bakYon = k.hiz < 3 && Math.abs(fark) < 2 ? sinirla(fark, -1.1, 1.1) : undefined;
}

/** Uzun süre durunca takınılan hâl */
export function bosPoz(k) {
  const t = k.bos ?? 0;
  if (t < 7) return POZ.yok;
  const u = (t - 7) % 26;
  return u < 11 ? POZ.cep : u < 14 ? POZ.esne : u < 20 ? POZ.kavusuk : POZ.telefon;
}

/** Omuz üstünden kamera. Döner: [göz x, y, z, yön, eğim] */
export function kameraYaya(k, dt, bakis, { bosluk, dik }) {
  const [, geri, boy, yatis0, omuz] = BAKIS_YAYA[bakis];
  const kos = bakis ? 0 : k.kosu ?? 0;
  const otur = !bakis && (k.oturan || k.seven) ? 1 : 0;
  const yatis = (bakis === 0 && dik ? 82 : yatis0) + (bakis === 1 ? 0 : k.egim ?? 0); // dik ekranda ufuk, üstteki kutuların altında kalsın
  const istenen = geri + (bakis === 0 && dik ? 1.5 : 0) + 0.9 * kos + (k.seven ? -1 : 0.5) * otur + (bakis ? 0 : k.uzakPay ?? 0);
  const g = bakis ? istenen : Math.min(istenen, Math.max(bosluk(k.x, k.y, k.bak + Math.PI, istenen + 0.6) - 0.6, 1.1));
  k.geri += (g - k.geri) * (1 - Math.exp(-dt * (g < k.geri ? 14 : 2.6)));
  const istenenBoy = boy + (bakis === 0 && dik ? 0.25 : 0) + 0.2 * kos - (k.seven ? 0.7 : 0.35) * otur - (bakis === 1 ? (k.cok ?? 0) * 0.12 : 0) + (bakis === 0 ? Math.max(0, -(k.egim ?? 0)) * 0.05 : 0);
  k.boyu = yaklas(k.boyu, istenenBoy, dt, 7);
  k.yatis = yaklas(k.yatis, yatis, dt, 9);
  k.goz = yaklas(k.goz, k.z + k.hava * 0.6, dt, 10);
  k.omuz = yaklas(k.omuz ?? 0, omuz * (dik ? 0.4 : 1) * Math.min(1, k.geri / geri), dt, 4);
  // Adımla birlikte çok hafif salınım; gözünden bakarken belirgin
  const s = (bakis === 2 ? 0 : bakis ? 0.022 : 0.007) * Math.min(1, k.hiz / 2) * (1 + kos);
  const sal = Math.cos(2 * k.evre - 0.7) * s;
  const [c, sn] = [Math.cos(k.bak), Math.sin(k.bak)];
  return [k.x - c * k.geri + sn * k.omuz, k.y - sn * k.geri - c * k.omuz, k.goz + k.boyu - sal, k.bak, k.yatis];
}

/** Yakındaki şeylerle etkileşim: E tuşuna ya da düğmeye basınca ne olacağı */
export class Etkilesim {
  /** dis: { engel, yayalar, hayvanlar, ses, balon, say } */
  constructor(dis) { Object.assign(this, dis, { secili: null, ara: 0, sohbetAra: 4 }); }

  adim(dt, k, mesgul) {
    this.ara -= dt;
    this.sohbetAra -= dt;
    if (this.ara <= 0) { this.ara = 0.2; this.secili = mesgul || k.hiz > 3.2 ? null : this.bul(k); }
    // Yanından geçtiklerinin konuşması duyulur
    if (this.sohbetAra <= 0) {
      const p = this.yayalar.liste.filter((q) => q.sohbet && !(q.kacis > 0) && Math.hypot(q.x - k.x, q.y - k.y) < 7);
      if (p.length) this.balon.soyle(sec(p), sec(SOHBET), 3.4);
      this.sohbetAra = p.length ? 5 + Math.random() * 5 : 1;
    }
    for (const p of this.yayalar.carpilan.splice(0)) { this.balon.soyle(p, sec(CARPTI), 2); this.ses.ayak(0.9); }
    if (k.oturan || k.seven) {
      const s = k.oturan ?? k.seven;
      s.t += dt;
      if (k.seven) { const h = k.seven.h; k.hedefYon = Math.atan2(h.y - k.y, h.x - k.x); k.yon += aci(k.hedefYon - k.yon) * (1 - Math.exp(-dt * 8)); if (s.t > 4.2) { k.seven = null; h.sevilen = 0; } }
    }
  }

  bul(k) {
    if (k.oturan) return { ad: 'Kalk', is: () => this.kalk(k) };
    if (k.seven || k.hava) return null;
    const onde = (x, y) => { const l = Math.hypot(x - k.x, y - k.y); return l + (1 - (Math.cos(k.bak) * (x - k.x) + Math.sin(k.bak) * (y - k.y)) / (l || 1)) * 0.5; };
    const aday = [];
    for (const h of this.hayvanlar.liste) if (Math.hypot(h.x - k.x, h.y - k.y) < 2 && !(h.kacis > 0)) aday.push([onde(h.x, h.y) - 0.6, { ad: h.tur === 'kedi' ? 'Kediyi sev' : 'Köpeği sev', is: () => this.sev(k, h) }]);
    for (const b of this.engel.banklar(k.x, k.y, 2)) if (!this.yayalar.liste.some((p) => Math.hypot(p.x - b.x, p.y - b.y) < 0.7)) aday.push([onde(b.x, b.y), { ad: 'Otur', is: () => this.otur(k, b) }]);
    for (const p of this.yayalar.liste) if (!p.selamli && !(p.kacis > 0) && Math.hypot(p.x - k.x, p.y - k.y) < 2.8) aday.push([onde(p.x, p.y) + 0.4, { ad: 'Selam ver', is: () => this.selam(k, p) }]);
    return aday.sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
  }

  otur(k, b) {
    k.oturan = { ...b, t: 0, eski: [k.x, k.y] };
    Object.assign(k, { x: b.x - Math.cos(b.yon) * 0.02, y: b.y - Math.sin(b.yon) * 0.02, yon: b.yon, hiz: 0, hava: 0, havaH: 0, bos: 0 });
    this.ses.ayak(0.5);
    this.secili = null;
  }

  kalk(k) {
    const { yon, eski } = k.oturan;
    const [x, y] = [k.x + Math.cos(yon) * 0.75, k.y + Math.sin(yon) * 0.75];
    [k.x, k.y] = this.engel.kisi(x, y) ? eski : [x, y];
    k.oturan = null;
    this.secili = null;
  }

  sev(k, h) {
    Object.assign(h, { sevilen: 4.2, alisik: (h.alisik ?? 0) + 1, hiz: 0 });
    h.yon = Math.atan2(k.y - h.y, k.x - h.x) + 1.1;
    // Eli yetecek kadar yanına çömelir
    const [l, yakin] = [Math.hypot(h.x - k.x, h.y - k.y) || 1, h.tur === 'kedi' ? 0.66 : 0.9];
    const [x, y] = [h.x + ((k.x - h.x) / l) * yakin, h.y + ((k.y - h.y) / l) * yakin];
    if (!this.engel.kisi(x, y)) [k.x, k.y] = [x, y];
    k.seven = { h, t: 0 };
    k.hiz = 0;
    if (h.tur === 'kedi') this.ses.miril(); else this.ses.hav(0.4);
    this.balon.soyle(h, h.tur === 'kedi' ? 'Mırrr…' : 'Hav!', 2.4, 0.55);
    this.say?.('hayvan', 1);
    this.secili = null;
  }

  selam(k, p) {
    k.selam = 1.4;
    const yon = Math.atan2(p.y - k.y, p.x - k.x);
    if (Math.abs(aci(yon - k.yon)) < 2.4) k.yon += aci(yon - k.yon) * 0.6;
    this.balon.soyle(k, sec(['Selamünaleyküm.', 'Merhaba!', 'Kolay gelsin.']), 1.5);
    Object.assign(p, { selamli: 1, selam: 3.2 });
    setTimeout(() => this.balon.soyle(p, sec(p.cocuk ? COCUK : SELAM), 2.4), 750);
    this.say?.('selam', 1);
    this.secili = null;
  }

  /** T tuşu: en yakındaki kişiye selam */
  selamla(k) {
    if (k.oturan || k.seven || k.selam > 0) return;
    const p = this.yayalar.liste.filter((q) => !(q.kacis > 0) && !(q.selam > 0) && Math.hypot(q.x - k.x, q.y - k.y) < 7).sort((a, b) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y))[0];
    if (p) this.selam(k, p); else k.selam = 1.4;
  }
}

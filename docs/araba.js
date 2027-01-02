// Oyun: araba sürme, inip yürüme, takip kamerası ve ekrandaki düğmeler. Araçları ve insanları docs/sehir.js çizer; görevler docs/oyun.js.
import { sesKur } from './ses.js';
import { Trafik } from './trafik.js';
import { Engeller } from './engel.js';
import { Yayalar, insanSaati } from './yaya.js';
import { BAKIS_YAYA, Etkilesim, bosPoz, kameraYaya, yurut } from './yuruyus.js';
import { Hayvanlar } from './hayvan.js';
import { Balonlar } from './balon.js';
import { OYUNCU } from './insan.js';
import { POZ } from './poz.js';
import { Oyun } from './oyun.js';
import { Isiklar, RENK } from './isik.js';
import { Dolmuslar, UCRET } from './dolmus.js';
import { Hiz, katmanGizle } from './hiz.js';
import { Gorevler } from './gorev.js';
import { Ekran } from './oyunekran.js';
import { RENKLER } from './gorevler.js';
import { Arac } from './fizik.js';
import { Dunya } from './dunya.js';
import { Efekt } from './efekt.js';
import { Akis } from './akis.js';
import { Polis, durusu } from './polis.js';
import { Etkinlikler, TURLER } from './etkinlik.js';
import { RAMPALAR } from './rampalar.js';
import { KANALLAR } from './radyo.js';

const TUSLAR = { ArrowUp: 'gaz', w: 'gaz', ArrowDown: 'fren', s: 'fren', ArrowLeft: 'sol', a: 'sol', ArrowRight: 'sag', d: 'sag', ' ': 'el', h: 'korna', Shift: 'kos', n: 'nitro' };
// Kamera: [bakılan noktaya uzaklık, eğim, bakılan nokta arabanın kaç metre önünde, araba görünsün mü]
const BAKIS = [['Arkadan', 14.5, 76, 5, true], ['İçeriden', 11.5, 83, 11.3, false], ['Yukarıdan', 52, 52, 10, true]];
// Dolmuştayken: [ad, geriden, yükseklik, eğim]
const BAKIS_DOLMUS = [['Arkadan', 13, 6.2, 71], ['Ön camdan', -3.75, 2.05, 82], ['Yukarıdan', 24, 38, 40]];
const CEZA = 50; // ₺, kırmızıda geçince (oyun için, gerçek ceza tutarı değildir)
const SAAT = 60; // sn: oyunda bir saat

const aci = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const uzaklikYaz = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

/**
 * o, sinir: docs/sehir.js ile aynı. sehir(): çizim katmanları. yolAdi([boylam, enlem]): caddenin adı. bekle(): arazi ve yollar insin.
 * isiklar(): docs/isik.js, isikVerisi: söz. gunes(0-1 ya da null): havayı karart; null: oyun bitti, düğmedeki hâline dön. geceMi(): düğmenin hâli
 * Döner: { basla(), bitir(), suruyor }
 */
export function arabaKur({ harita, o, sinir, sehir, bekle, yolAdi, duyur, isikVerisi, gunes, geceMi }) {
  const [kx, ky] = [111320 * Math.cos((o[1] * Math.PI) / 180), 110950];
  const metreye = ([x, y]) => [(x - o[0]) * kx, (y - o[1]) * ky];
  const [bx, by, dx, dy] = [...metreye(sinir), ...metreye(sinir.slice(2))];
  const engel = new Engeller(o, kx, ky);
  const $ = (id) => document.getElementById(id);
  const basili = new Set();
  const HAREKET = ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'boxZoom', 'keyboard'];
  let bakis = 0;
  let trafik;
  let yayalar;
  let oyun;
  let gorevler;
  let dunya; // fizik sahnesi
  let efekt;
  let akis;
  let polis;
  let etkinlik;
  let hayvanlar;
  let etkilesim;
  const balon = new Balonlar($('balonlar'));
  let hava = 'oto'; // oto, acik, yagmur
  let yagmur = { var: 0, kalan: 200 };
  let bozuk = 0; // sn: araba tamir beklerken
  let gorusAcisi; // haritanın kendi görüş açısı
  let kolDurum = { x: 0, y: 0, on: false }; // dokunmatik direksiyon; yürürken yön çubuğu
  let pad = { x: 0, y: 0, gaz: 0, fren: 0, el: false, nitro: false, kos: false };
  const ekran = new Ekran();
  // Yükün konacağı yer: tavanın yüksekliği ve ortasının aracın ortasından kaç metre geride olduğu
  const TAVAN = [[1.45, 0.42], [1.48, 0.5], [2.27, 0.6], [1.84, 0.55], [2.75, 1], [1.36, 0.4]].map(([ust, geri]) => ({ ust, geri }));
  let isiklar;
  let dolmus;
  let saat = 11; // oyundaki saat
  let saatHedef = 0; // düğmeye basılınca hızla ilerletilecek saat
  let kisi; // arabadan inildiyse oyuncunun kendisi
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  const ses = sesKur();
  const hiz = new Hiz(harita, dokunmatik);
  const sesliydi = (() => { try { return localStorage.getItem('nigde-araba-ses') !== '0'; } catch { return true; } })();
  let onceki = 0;
  let adZamani = 0;
  let sira = 0; // her başlayışta artar: yarıda kesilen başlangıç arabayı geri getirmesin
  let a; // sürülen araba: docs/fizik.js Arac ve kameranın durumu { kamera, uzak, yatis, ileri, kis, bakma, gorunur, boya, fren }
  const durum = { suruyor: false, basla, bitir, get araba() { return a; }, get trafik() { return trafik?.liste; }, get kisi() { return kisi; }, get yayalar() { return yayalar; }, get oyun() { return oyun; }, get gorevler() { return gorevler; }, get hiz() { return hiz; }, ekran, get dunya() { return dunya; }, get efekt() { return efekt; }, get hayvanlar() { return hayvanlar; }, get etkilesim() { return etkilesim; }, balon, get akis() { return akis; }, get polis() { return polis; }, get etkinlik() { return etkinlik; }, set hava(v) { hava = v; }, get basili() { return basili; }, get dolmus() { return dolmus; }, get isiklar() { return isiklar; }, get saat() { return saat; }, set saat(v) { saat = v; } };

  const zemin = (x, y) => sehir().yukseklik(x, y);
  // Direksiyonun başında: klavye, dokunmatik kol ya da oyun kolu
  function girdi() {
    const kol = kolDurum.on ? -Math.sign(kolDurum.x) * Math.abs(kolDurum.x) ** 1.35 : 0;
    const don = Math.max(-1, Math.min(1, basili.has('sol') - basili.has('sag') + kol - pad.x));
    const nitroIster = basili.has('kos') || basili.has('nitro') || pad.nitro;
    return { gaz: Math.max(Number(basili.has('gaz')), pad.gaz), fren: Math.max(Number(basili.has('fren')), pad.fren), don, el: basili.has('el') || pad.el, nitro: nitroIster && akis.nitro > 0.02 && !a.havada };
  }

  // Arabanın çarptıkları: ses, kıvılcım, hasar, görev ve polis
  function carpismalar(olaylar, ben) {
    for (const o of olaylar) {
      const benim = o.f === a || o.w?.fiz === a;
      const uzak = Math.hypot(o.px - ben.x, o.py - ben.y);
      if (uzak > 90) continue;
      if (o.tur === 'siyrik') { if (benim) a.siyrik = 1; if (Math.random() < 0.25) efekt.carpma(o, o.f.z); continue; }
      if (o.tur === 'esya') { if (o.hiz > 2) ses.devril(o.k.ad, o.hiz * Math.max(0.2, 1 - uzak / 60)); if (benim && o.ilk) polis.sucla(0.05, 'Ortalığı dağıttın.'); continue; }
      if (o.hiz < 1.2) continue;
      if (uzak < 60) { efekt.carpma(o, o.f.z); ses.carp(o.hiz * (benim ? 1 : Math.max(0.15, 0.7 - uzak / 80))); }
      if (!benim) continue;
      efekt.sars(Math.min(0.9, o.hiz * 0.055));
      gorevler.carpti(o.hiz);
      oyun.sarsildi(o.hiz);
      const kovalanan = o.w?.hedef || o.v?.hedef;
      if (o.hiz > 3) a.hasar = Math.min(100, a.hasar + (o.hiz - 3) * (kovalanan ? 0.5 : 1.5));
      if (o.tur === 'arac' && o.hiz > 3 && !(kovalanan && !o.w?.polis)) polis.sucla(o.w?.polis || o.v?.polis ? 0.2 : Math.min(0.55, o.hiz * 0.055), 'Trafikte çarpıp kaçtın.');
      a.hasarKaydi = 1;
    }
  }

  // Sürüş ve çevresi: fizik, izler, hasar
  function surus(dt, ben) {
    const g = girdi();
    if (gorevler.konusuyor || ekran.defterAcik || etkinlik.kilit || bozuk > 0 || gorevler.kamera) g.dur = true;
    if (!kisi && g.nitro && g.gaz && !g.dur) { akis.nitro = Math.max(0, akis.nitro - dt * 0.24); efekt.nitro(a); a.nitroda = true; } else a.nitroda = false;
    dunya.kaygan = 1 - 0.24 * efekt.islak;
    dunya.adim(dt, g, !kisi, ben);
    carpismalar(dunya.olaylar, ben);
    if (!kisi) akis.adim(dt, a, dunya.olaylar, trafik.liste, trafik.modeller);
    // İniş
    if (a.havada) a.ucan = a.havaSuresi; else if (a.ucan) { if (a.ucan > 0.3) { efekt.toz(a.x, a.y, a.z, 14); efekt.sars(Math.min(0.6, a.ucan * 0.5)); ses.carp(Math.min(5, a.ucan * 4)); } a.ucan = 0; }
    efekt.teker('ana', a, dt);
    for (const v of trafik.liste) if (v.fiz) { efekt.teker(v.no, v.fiz, dt); const d = v === etkinlik.aktif?.v ? etkinlik.aktif.duman : 0; if (d > 0.3) efekt.motor(v.fiz, dt, d); }
    if (a.hasar > 45) efekt.motor(a, dt, (a.hasar - 45) / 55);
    if (a.hasar >= 100 && !bozuk && !kisi) { bozuk = 3.5; duyur('Motor durdu. Usta yolda…'); }
    if (bozuk > 0) { bozuk -= dt; if (bozuk <= 0) { bozuk = 0; const n = oyun.ode(120); tamir(); duyur(`Usta arabanı tamir etti. −${n} ₺`); } }
    if (a.hasarKaydi) { a.hasarKaydi = 0; oyun.kayit.hasar[a.tur] = Math.round(a.hasar); oyun.kaydet(); }
    const fren = !kisi && (g.dur || (g.fren && a.hiz > -0.1) || g.el) ? 1 : 0;
    a.fren += (fren - a.fren) * (1 - Math.exp(-dt * 25));
    a.kir = 0.25 + a.hasar * 0.006;
    return g;
  }
  function tamir() { a.hasar = 0; delete oyun.kayit.hasar[a.tur]; oyun.kaydet(); }

  // Hava: arada bir yağar
  function havaGec(dt) {
    yagmur.kalan -= dt;
    if (yagmur.kalan <= 0) yagmur = yagmur.var ? { var: 0, kalan: 240 + Math.random() * 240 } : { var: 0.55 + Math.random() * 0.45, kalan: 70 + Math.random() * 60 };
    efekt.adim(dt, hava === 'yagmur' ? 0.85 : hava === 'acik' ? 0 : yagmur.var);
  }

  // Oyun kolu bağlıysa
  function padOku() {
    const p = navigator.getGamepads?.()?.find?.((q) => q?.connected && q.mapping === 'standard');
    if (!p) { if (pad.var) pad = { x: 0, y: 0, gaz: 0, fren: 0, el: false, nitro: false }; return; }
    const ol = (v) => (Math.abs(v) < 0.12 ? 0 : v);
    const b = (i) => p.buttons[i]?.pressed;
    const ilk = (i) => { const s = b(i); const o = pad.once?.[i]; (pad.once ??= {})[i] = s; return s && !o; };
    Object.assign(pad, { var: true, x: ol(p.axes[0]), y: ol(p.axes[1]), gaz: ol(p.buttons[7]?.value ?? 0), fren: ol(p.buttons[6]?.value ?? 0), el: b(0), nitro: b(2), kos: b(2) || b(7) });
    const bak = ol(p.axes[2] ?? 0);
    if (bak) { if (kisi?.dolmus) kisi.bakma = aci(kisi.bakma - bak * 0.04); else if (kisi) kisi.bak -= bak * 0.045; else a.bakma = aci(a.bakma - bak * 0.05); }
    if (ilk(0)) { if (ekran.acik) ekran.sec(0); else if (kisi && !kisi.dolmus) zipla(); }
    if (ilk(1) && ekran.acik) ekran.sec(ekran.secenek.length - 1);
    if (ilk(3)) inBin();
    if (ilk(5)) degistir();
    if (ilk(4)) { ses.korna(); trafik?.korna(a); }
  }

  // Yürüyen oyuncu: yön tuşları kameranın baktığı yöne göredir
  const doluMu = (x, y, sikisik = false) => x < bx + 5 || x > dx - 5 || y < by + 5 || y > dy - 5 || !engel.hazir(x, y) || (!sikisik && (engel.kisi(x, y) || trafik.kisiDegen(x, y, a)));
  const yuruyusOlayi = { adim: (h) => ses.ayak(h > 3 ? 0.8 : 0.4, efekt.islak), inis: (h) => { ses.ayak(Math.min(1.2, h * 0.28), efekt.islak); if (h > 3) efekt.toz(kisi.x, kisi.y, kisi.z, 3); } };
  function yuruKare(dt) {
    const k = kisi;
    const kol = kolDurum.on ? kolDurum : pad;
    const sinirli = (v) => Math.max(-1, Math.min(1, v));
    const g = { ileri: sinirli(basili.has('gaz') - basili.has('fren') - kol.y), yanal: sinirli(basili.has('sag') - basili.has('sol') + kol.x), kos: basili.has('kos') || pad.kos || (dokunmatik && basili.has('gaz')) };
    if (dokunmatik && kolDurum.on && basili.has('gaz')) g.ileri = sinirli(-kol.y); // parmak yönü, düğme hızı verir
    if (gorevler.kontrol || k.seven) Object.assign(g, { ileri: 0, yanal: 0, kos: false });
    if (k.oturan) { if (Math.hypot(g.ileri, g.yanal) > 0.4) etkilesim.kalk(k); else { g.ileri = g.yanal = 0; } }
    k.elle = surukle ? 0.9 : Math.max(0, (k.elle ?? 0) - dt);
    k.selam = Math.max(0, (k.selam ?? 0) - dt);
    for (let kalan = dt; kalan > 1e-4; kalan -= 1 / 60) yurut(k, g, Math.min(kalan, 1 / 60), { dolu: k.oturan ? () => false : doluMu, yer: zemin, olay: yuruyusOlayi, surukle });
    if (k.sarsildi) { k.sarsildi = 0; efekt.sars(0.12); gorevler.sarsil?.(1); }
  }

  function kameraYuru(dt) {
    const { clientWidth: gen, clientHeight: yuk } = harita.getCanvas();
    gozden(...kameraYaya(kisi, dt, bakis, { bosluk: (...v) => engel.bosluk(...v), dik: gen < yuk }));
  }

  // Dünyadaki nokta ekranda nerede: [x, y, uzaklık] ya da null. Son kameradan (gozden) hesaplanır
  let kameraYeri;
  function ekrana(x, y, z) {
    if (!kameraYeri) return null;
    const [gx, gy, gz, yon, yatis] = kameraYeri;
    const [c, s, e] = [Math.cos(yon), Math.sin(yon), ((90 - yatis) * Math.PI) / 180];
    const [px, py, pz] = [x - gx, y - gy, z - gz];
    const on = px * c + py * s;
    const ileri = on * Math.cos(e) - pz * Math.sin(e);
    if (ileri < 0.4) return null;
    const { clientWidth: gen, clientHeight: yuk } = harita.getCanvas();
    const odak = yuk / 2 / Math.tan((harita.getVerticalFieldOfView() * Math.PI) / 360);
    return [gen / 2 + ((px * s - py * c) / ileri) * odak, yuk / 2 - ((pz * Math.cos(e) + on * Math.sin(e)) / ileri) * odak, ileri];
  }

  // Dolmuşta: aracın arkasından, ön camından ya da yukarıdan; elle bakılan yön yavaşça geri döner
  function kameraDolmus(dt) {
    const v = kisi.dolmus;
    const [, geri, boy, yatis] = BAKIS_DOLMUS[bakis];
    if (!surukle) kisi.bakma *= Math.exp(-dt * 0.8);
    kisi.donus += aci(v.yon - kisi.donus) * (1 - Math.exp(-dt * (bakis === 1 ? 12 : 3)));
    kisi.bak = kisi.donus + kisi.bakma;
    const g = bakis ? geri : Math.min(geri, Math.max(engel.bosluk(v.x, v.y, kisi.bak + Math.PI, geri + 0.8) - 0.8, 5));
    if (kisi.aniden) { kisi.aniden = false; Object.assign(kisi, { geri: g, boyu: boy, yatis }); }
    const k = 1 - Math.exp(-dt * 5);
    kisi.geri += (g - kisi.geri) * k;
    kisi.boyu += (boy - kisi.boyu) * k;
    kisi.yatis += (yatis - kisi.yatis) * k;
    kisi.goz += (v.z - kisi.goz) * (1 - Math.exp(-dt * 10));
    // Ön camdan bakarken göz aracın burnunda kalır, yalnız bakış döner
    const y = bakis === 1 ? v.yon : kisi.bak;
    gozden(v.x - Math.cos(y) * kisi.geri, v.y - Math.sin(y) * kisi.geri, kisi.goz + kisi.boyu, kisi.bak, kisi.yatis);
  }

  // Kırmızıda geçen oyuncu
  function isikDenetle() {
    for (const k of isiklar.yakin(a.x, a.y, 40)) {
      const [on, yan] = Isiklar.uzaklik(k, a.x, a.y);
      const once = k.onceki;
      k.onceki = on - 2.2;
      if (once > 0 && on - 2.2 <= 0 && once < 3 && Math.abs(yan) < k.en / 2 + 1 && a.hiz > 2.5 && Math.cos(a.yon - k.yon) > 0.5 && isiklar.renk(k) === RENK.kirmizi) {
        polis.sucla(0.35, 'Kırmızıda geçtin.');
        const odenen = oyun.ode(CEZA);
        duyur(odenen ? `Kırmızıda geçtin! ${odenen} ₺ ceza.` : 'Kırmızıda geçtin! Bu seferlik uyarı.');
      }
    }
  }

  // Oyunun saati: bir saat bir dakika sürer. Güneş 6.00-7.30 arası doğar, 18.30-20.00 arası batar
  function zamanGec(dt) {
    const hizli = saatHedef > 0 ? Math.min(saatHedef, dt * 1.2) : 0;
    saatHedef -= hizli;
    saat = (saat + dt / SAAT + hizli) % 24;
    const gecis = (s) => { const t = Math.min(1, Math.max(0, s / 1.5)); return t * t * (3 - 2 * t); };
    gunes(saat < 12 ? 1 - gecis(saat - 6) : gecis(saat - 18.5), efekt?.bulut ?? 0);
    const dk = Math.floor((saat % 1) * 6) * 10;
    const yazi = `${String(Math.floor(saat)).padStart(2, '0')}:${String(dk).padStart(2, '0')}`;
    if ($('saat').textContent !== yazi) $('saat').textContent = yazi;
  }

  function kamera(dt) {
    const [, uzaklik, egim0, onde, gorunur] = BAKIS[bakis];
    const { clientWidth: gen, clientHeight: yuk } = harita.getCanvas();
    const dik = gorunur && gen < yuk ? 1.4 : 1; // dik tutulan telefonda araba ekranı kaplamasın
    const egim = dik > 1 && !bakis ? 80.5 : egim0; // dik ekranda ufuk, üstteki kutuların altında kalsın
    const buyuk = gorunur && !bakis ? Math.max(0, trafik.modeller[a.tur].boy - 4.4) : 0; // uzun araca biraz uzaktan bakılır
    const [uzak, ileri] = [uzaklik * dik + buyuk * 1.6, onde * dik];
    if (!surukle && Math.abs(a.hiz) > 1) a.bakma *= Math.exp(-dt * 1.8);
    const fark = aci(a.yon + (gorunur ? a.bakma + a.savrulma * 0.45 : 0) - a.kamera); // savrulurken gidilen yöne bakar
    a.kamera += fark * (gorunur ? 1 - Math.exp(-dt * 4) : 1);
    if (!gorunur) return iceriden();
    if (!a.gorunur) Object.assign(a, { gorunur: true, uzak: 9, yatis: 78, ileri: 4, kis: 0, kamera: a.yon });
    a.uzak += (uzak + (gorunur ? a.surat * (bakis ? 0.5 : 0.07) - Math.max(-2, Math.min(2, a.boyuna * -0.18)) : 0) - a.uzak) * (1 - Math.exp(-dt * 4)); // gazda geride kalır, frende yaklaşır
    a.yatis += (egim - a.yatis) * (1 - Math.exp(-dt * 6));
    a.ileri += (ileri - a.ileri) * (1 - Math.exp(-dt * 6));
    // Dar sokakta kamera arkadaki binanın içine girmesin: aynı yükseklikte arabaya yaklaşıp biraz aşağı bakar
    const rad = (v) => (v * Math.PI) / 180;
    const geri = a.uzak * Math.sin(rad(a.yatis)) - a.ileri;
    const enAz = 3.2;
    const kis = gorunur && bakis === 0 ? Math.max(geri - Math.max(engel.bosluk(a.x, a.y, a.kamera + Math.PI, geri + 0.8) - 0.8, enAz), 0) : 0;
    a.kis += (kis - a.kis) * (1 - Math.exp(-dt * (kis > a.kis ? 14 : 2)));
    const yatis = a.yatis - 14 * Math.min(a.kis / Math.max(geri - enAz, 1), 1);
    const boy = (a.uzak * Math.cos(rad(a.yatis))) / Math.cos(rad(yatis));
    const one = boy * Math.sin(rad(yatis)) - geri + a.kis;
    yerlestir(a.x + Math.cos(a.kamera) * one, a.y + Math.sin(a.kamera) * one, a.kamera, yatis, boy);
  }

  // Bakılan nokta, yön, eğim ve uzaklıktan (m) harita kamerası
  function yerlestir(x, y, yon, yatis, uzak) {
    const s = a && !kisi ? efekt.sarsinti + (a.nitroda ? 0.07 : 0) : efekt?.sarsinti ?? 0;
    if (s > 0.01) { const t = performance.now() / 1000; x += Math.sin(t * 71) * s * 0.28; y += Math.cos(t * 63) * s * 0.28; yatis = Math.min(84, yatis + Math.sin(t * 57) * s * 1.1); yon += Math.sin(t * 49) * s * 0.014; }
    const enlem = o[1] + y / ky;
    const piksel = harita.getCanvas().clientHeight / 2 / Math.tan((harita.getVerticalFieldOfView() * Math.PI) / 360);
    const zoom = Math.log2((2 * Math.PI * 6371008.8 * Math.cos((enlem * Math.PI) / 180) * piksel) / (512 * uzak));
    harita.jumpTo({ center: [o[0] + x / kx, enlem], bearing: 90 - (yon * 180) / Math.PI, pitch: yatis, zoom });
  }

  // Hızlandıkça görüş genişler
  function gorusAyarla(dt) {
    gorusAcisi ??= harita.getVerticalFieldOfView();
    const hedef = gorusAcisi + (kisi && !gorevler.kamera && !kisi.dolmus && bakis !== 2 ? 7 * (kisi.kosu ?? 0) : kisi || gorevler.kamera || bakis === 2 ? 0 : (dokunmatik ? 6 : 9) * Math.min(1, a.surat / 34) ** 1.6 + (a.nitroda ? 5 : 0));
    const su = harita.getVerticalFieldOfView();
    const yeni = su + (hedef - su) * (1 - Math.exp(-dt * 3.5));
    if (Math.abs(yeni - su) > 0.02) harita.setVerticalFieldOfView(yeni);
  }

  // Sürücünün gözünden
  function iceriden() {
    const yatis = Math.max(62, Math.min(83.8, 83 + (Math.atan(a.yolEgimi) * 180) / Math.PI));
    const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
    Object.assign(a, { gorunur: false, kamera: a.yon });
    // İç mekânı yalnızca sedanın var; öbürlerinde göz ön camın dışında durur
    const [on, yan, ust] = a.tur ? [trafik.modeller[a.tur].boy / 2 + 0.05, 0, { 4: 2, 5: 1.12 }[a.tur] ?? 1.35] : [-0.16, 0.36, 1.25];
    gozden(a.x + on * c - yan * s, a.y + on * s + yan * c, a.z + ust, a.yon, yatis);
  }

  // Göz (gx, gy, gz) noktasında dursun: bakılan yere uzaklık öndeki arazinin yüksekliğine göre bulunur
  function gozden(gx, gy, gz, yon, yatis) {
    kameraYeri = [gx, gy, gz, yon, yatis];
    const [sn, cs] = [Math.sin((yatis * Math.PI) / 180), Math.cos((yatis * Math.PI) / 180)];
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    let uzak = 10;
    for (let i = 0; i < 6; i++) {
      const z = sehir().yukseklik(gx + c * uzak * sn, gy + s * uzak * sn);
      if (z === undefined) break;
      uzak += (Math.min(45, Math.max(4.5, (gz - z) / cs)) - uzak) * 0.6;
    }
    yerlestir(gx + c * uzak * sn, gy + s * uzak * sn, yon, yatis, uzak);
  }

  function adim(t) {
    if (!durum.suruyor || !a) return;
    const dt = Math.min(Math.max((t - onceki) / 1000, 0), 0.25);
    hiz.kare(t - onceki);
    onceki = t;
    const ben = kisi ?? a;
    if (gorevler.konusuyor || ekran.defterAcik) { basili.clear(); kolDurum.on = false; } // konuşurken ve deftere bakarken durulur
    padOku();
    engel.iste(ben.x, ben.y, 270);
    zamanGec(dt);
    if (isiklar) isiklar.zaman += dt;
    insanSaati(dt);
    if (kisi && !kisi.dolmus) yuruKare(dt);
    const g = surus(dt, ben);
    havaGec(dt);
    const yuruyen = kisi?.dolmus ? undefined : kisi;
    const m = { x: ben.x, y: ben.y, yon: kisi ? kisi.bak : a.yon };
    dolmus?.adim(dt, m, kisi);
    if (isiklar && !kisi) isikDenetle();
    yayalar.adim(dt, m, a, trafik.liste, yuruyen);
    hayvanlar.adim(dt, m, yuruyen, [a, ...trafik.liste]);
    Object.assign(trafik, { yayalar: yuruyen ? [...yayalar.liste, kisi] : yayalar.liste, oyuncu: yuruyen });
    for (const uzak of trafik.adim(dt, a, m)) ses.korna(Math.max(0.12, 1 - uzak / 60), 0.86 + Math.random() * 0.3, 0.5);
    if (kisi?.dolmus) Object.assign(kisi, { x: kisi.dolmus.x, y: kisi.dolmus.y, z: kisi.dolmus.z, hiz: kisi.dolmus.hiz });
    if (kisi) { if (kisi.el > 0) kisi.el -= dt; kisi.poz = kisi.oturan ? POZ.otur : kisi.seven ? POZ.sev : kisi.gorevPoz ?? (kisi.el > 0 ? POZ.el : kisi.yuklu ? POZ.yuk : kisi.selam > 0 ? POZ.selam : bosPoz(kisi)); }
    etkilesimYaz(dt, yuruyen);
    const yazi = dolmus?.yazi(m, kisi);
    const isaretler = [...oyun.adim(dt, m, a, Boolean(kisi), yazi, Boolean(gorevler.aktif || ekran.acik || etkinlik.mesgul || polis.acik))];
    etkinlik.adim(ekran.defterAcik ? 0 : dt, a, !kisi, !gorevler.aktif && !gorevler.konusuyor && !gorevler.teklifte && !oyun.is && !polis.acik);
    if (etkinlik.mesgul) Object.assign(gorevler, { esyalar: [], isaretler: [], insanlar: [], hedef: null, kamera: null }); else gorevler.adim(ekran.defterAcik ? 0 : dt, m, a, kisi);
    polis.adim(ekran.defterAcik ? 0 : dt, kisi ? { x: kisi.x, y: kisi.y, yon: kisi.yon, vx: 0, vy: 0, surat: Math.abs(kisi.hiz) } : a, Boolean(kisi));
    isaretler.push(...gorevler.isaretler, ...etkinlik.isaretler);
    if (izlenen && (etkinlik.mesgul || gorevler.aktif || Math.hypot(izlenen.x - m.x, izlenen.y - m.y) < 12)) izlenen = null;
    const hedef = etkinlik.hedef ?? (gorevler.aktif ? gorevler.hedef : izlenen ?? gorevler.hedef);
    oyun.carpan = gorevler.arac.ucret;
    const renk = hedef && (typeof hedef.renk === 'string' ? hedef.renk : hedef.renk[1] > 0.8 ? '#2f9e55' : hedef.renk[1] < 0.5 ? '#d8322a' : '#e2a21c');
    oyun.verenler = gorevler.aktif ? [] : gorevler.verenler.filter((v) => gorevler.gorevi(v.id)).map((v) => v.yer);
    oyun.bitir(dt, m, a, Boolean(kisi) && !kisi.dolmus, hedef && !hedef.gizli ? { x: hedef.x, y: hedef.y, renk, yol: hedef.yol } : null);
    oyun.noktalar = gorevler.aktif || etkinlik.mesgul ? [] : noktalar;
    if (!yazi && !oyun.is) oyun.gorevYaz(gorevler.aktif || etkinlik.mesgul || !hedef ? '' : `${hedef.yazi}, ${uzaklikYaz(oyun.rota?.uzun ?? Math.hypot(hedef.x - m.x, hedef.y - m.y))}`);
    const esyalar = [...gorevler.esyalar, ...etkinlik.esyalar, ...polis.esyalar(), ...dunya.esyalar(m), ...hayvanlar.esyalar(m)];
    if (polis.acik && kareNo++ % 3 === 0) for (const v of polis.arabalar) { const s = polis.yanan ? 0.3 : -0.3; efekt.isik(v.x - Math.cos(v.yon) * 0.4 - Math.sin(v.yon) * s, v.y - Math.sin(v.yon) * 0.4 + Math.cos(v.yon) * s, v.z + 1.6, polis.yanan ? [1, 0.12, 0.08] : [0.12, 0.3, 1], 1.1, 0.55); }
    // Yolu gösteren oklar: önümüzde, rotanın üstünde akar
    if ((oyun.is || (hedef && !hedef.gizli)) && !kisi?.dolmus) {
      const [ilk, ara, k] = kisi ? [2.6, 1.8, 0.45] : [9, 5, 1.15];
      const ak = ((t / 1000) * (kisi ? 1.2 : 3.5)) % ara;
      const [c, s] = [Math.cos(m.yon), Math.sin(m.yon)];
      const oklar = oyun.onundeki(m, [0, 1, 2, 3].map((i) => ilk + i * ara + ak));
      // Yol arkada kalıyorsa: önümüzde duran, geriyi gösteren tek ok
      if (oklar.length && (oklar[0][0] - m.x) * c + (oklar[0][1] - m.y) * s < 0) oklar.splice(0, 4, [m.x + c * ilk, m.y + s * ilk, Math.atan2(oklar[0][1] - m.y, oklar[0][0] - m.x)]);
      for (const [x, y, yon] of oklar) esyalar.push({ model: 'ok', x, y, yon, ust: kisi ? 0.12 : 0.2, olcek: [k, k, k] });
    }
    if (oyun.is && a.tur !== 4) esyalar.push({ model: 'taksi', x: a.x - Math.cos(a.yon) * 0.1, y: a.y - Math.sin(a.yon) * 0.1, z: a.z + TAVAN[a.tur].ust + 0.01, don: durusu(a) });
    const kam = gorevler.kamera;
    document.body.classList.toggle('seyir', Boolean(kam));
    gorusAyarla(dt);
    if (kam) gozden(kam.x, kam.y, (sehir().yukseklik(kam.x, kam.y) ?? ben.z) + kam.boy, kam.yon, kam.yatis);
    else if (kisi?.dolmus) kameraDolmus(dt); else if (kisi) kameraYuru(dt); else kamera(dt);
    balon.adim(dt, ekrana);
    const gaz = kisi || g.dur ? 0 : a.hiz <= 0 ? Math.max(g.gaz, g.fren) : g.gaz;
    const bindigi = kisi?.dolmus;
    const devir = ses.adim(bindigi ? bindigi.hiz : a.hiz, bindigi ? Number(bindigi.fren < 0.3 && bindigi.hiz > 0.5) * 0.6 : gaz, Math.max(kisi ? 0 : a.havada ? 0 : a.kayma, a.siyrik ? 0.4 : 0), dt, !yuruyen && !bozuk, { devir: bindigi || yuruyen ? undefined : a.devir, tur: bindigi ? 4 : a.tur, vitesAra: !bindigi && a.vitesAra > 0, icerden: bindigi ? bakis === 1 : !a.gorunur, yolcu: Boolean(bindigi), nitro: a.nitroda, siren: polis.siren(m), yagmur: efekt.yagis, gergin: polis.acik || ['yaris', 'kovala', 'kurye'].includes(etkinlik.aktif?.e.tur), radyo: yuruyen ? 'kapali' : oyun.kayit.radyo });
    a.siyrik = 0;
    // Kameranın arkasında kalanları çizdirme
    const yon = kisi ? kisi.bak : a.kamera;
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    const insanlar = yayalar.liste.filter((p) => kam || (p.x - ben.x) * c + (p.y - ben.y) * s > (bakis === 2 ? -60 : -14));
    for (const p of gorevler.insanlar ?? []) { p.z = sehir().yukseklik(p.x, p.y) ?? p.z; insanlar.push(p); }
    if (yuruyen && !gorevler.gizleBen && (bakis !== 1 || kam)) insanlar.push(kisi);
    sehir().araba({ ana: a, trafik: trafik.liste, icerden: !kisi && !a.gorunur && !a.tur, gosterge: [(Math.abs(a.hiz) * 3.6) / 120, devir / 6000], efekt, zaman: (t / 1000) % 1000, insanlar, isaretler, esyalar });
    gostergeler(ben);
    if (t > adZamani) {
      adZamani = t + 900;
      $('cadde').textContent = yolAdi([o[0] + ben.x / kx, o[1] + ben.y / ky]);
    }
    requestAnimationFrame(adim);
  }

  // Nitro, hasar ve aranma
  function gostergeler(ben) {
    $('hiz').textContent = Math.round((kisi ? Math.abs(ben.hiz) : a.surat) * 3.6);
    const n = `${Math.round((akis.nitro / akis.kap) * 50) * 2}%`;
    if (gostergeler.n !== n) { gostergeler.n = n; $('nitro').firstElementChild.style.width = n; }
    const h = a.hasar > 25 ? `Hasar %${Math.round(a.hasar / 5) * 5}` : '';
    if ($('hasar').textContent !== h) { $('hasar').textContent = h; $('hasar').hidden = !h; }
    const y = polis.acik ? `${'★'.repeat(polis.yildiz)}${polis.kayip > 0.5 ? ` İzini kaybettiriyorsun %${Math.min(99, Math.round((polis.kayip / 9) * 100))}` : polis.tutma > 0.4 ? ' Kıpırda, yakalanıyorsun!' : ' Polis peşinde'}` : '';
    if ($('arananlar').textContent !== y) { $('arananlar').textContent = y; $('arananlar').hidden = !y; }
  }

  const arabaAyari = (tur) => (gorevler?.gecici ? {} : oyun.kayit.gel[tur] ?? {});
  /** Arabayı bir yere koy; süspansiyon yere oturur */
  function konum(x, y, yon, ek = {}) {
    Object.assign(a, { x, y, yon, hiz: 0, teker: 0, kamera: yon, bakma: 0, z: zemin(x, y) ?? a.z, hOnce: null, ...ek });
    a.oturt(dunya.zemin);
  }

  // Oyuncuyu en yakın yola, arabasının içine koyar; yön verilirse tam o noktaya
  function yerlestirArac(x, y, yonu) {
    const q = trafik.enYakin(x, y, a.yon, false);
    if (!q) return;
    const p = yonu === undefined ? bosYer(q.x, q.y, q.yon, q.tek) ?? [q.x, q.y] : [x, y];
    kisi = undefined;
    engel.iste(...p, 270);
    konum(...p, yonu ?? q.yon, { icinde: true });
    for (const v of [trafik, yayalar]) v.dolu = false;
    basili.clear();
    dugmeYaz();
  }
  let izlenen = null; // defterden seçilen meydan okuma
  let noktalar = [];
  let kareNo = 0;
  const yolaDon = () => { if (!a || kisi || gorevler.konusuyor || etkinlik.kilit) return; akis.yandi(); yerlestirArac(a.x, a.y); };
  const radyoSec = (ad) => { oyun.kayit.radyo = ad; oyun.kaydet(); };
  const radyoCevir = () => { const i = (KANALLAR.findIndex(([ad]) => ad === oyun.kayit.radyo) + 1) % KANALLAR.length; radyoSec(KANALLAR[i][0]); duyur(`Radyo: ${KANALLAR[i][1]}`); };
  const defterDis = { get gorevler() { return gorevler; }, hiz, duyur, git: ([x, y]) => yerlestirArac(x, y), get etkinlik() { return etkinlik; }, get kayit() { return oyun.kayit; }, araba: () => a, radyo: radyoSec, hava: (v) => { if (v) { hava = v; } return hava; }, polisAyar: (v) => { oyun.kayit.polis = v; oyun.kaydet(); if (!v) polis.birak(); },
    yolGoster: (e) => { izlenen = { x: e.x, y: e.y, renk: TURLER[e.tur].css, yazi: e.ad }; oyun.birak(); }, etkinlikGit: (e) => { if (e.tur === 'rampa') { yerlestirArac(e.x - Math.cos(e.yon) * 30, e.y - Math.sin(e.yon) * 30, e.yon); } else if (e.tur === 'radar') yerlestirArac(e.x - Math.cos(e.yon) * 150, e.y - Math.sin(e.yon) * 150); else yerlestirArac(e.x, e.y); izlenen = e.tur === 'radar' ? { x: e.x, y: e.y, renk: TURLER.radar.css, yazi: e.ad } : null; },
    sifirla: () => { etkinlik.birak(); polis.birak(); gorevler.birak(); oyun.sifirla(); aracYap(0, RENKLER[0][1]); } };
  const defter = () => { if (!a) return; if (ekran.defterAcik) ekran.defterKapat(); else { basili.clear(); ekran.defter(defterDis); } };
  function aracYap(tur, boya) { if (!a) return; if (a.tur !== tur) { a.icinde = true; a.uzak += 3; }
    a.boya = boya ?? a.boya;
    a.turKur(tur, trafik.modeller[tur], arabaAyari(tur));
    a.hasar = gorevler?.gecici ? 0 : oyun.kayit.hasar[tur] ?? 0;
    akis.kap = 1 + (arabaAyari(tur).nitro ?? 0) * 0.35;
    a.oturt(dunya.zemin);
  }

  // Yolun sağında, boş bir yer
  function bosYer(mx, my, yon, tek) {
    const { boy, en } = trafik.modeller[a?.tur ?? oyun.kayit.arac];
    let dar; // önü kapalı ama boş yer
    for (const ileri of [0, 6, -6, 12, -12, 18, -18, 25, -25]) for (const sag of tek ? [0, 1.7, -1.7] : [1.8, 0.9, 0, -1.8]) {
      const p = [mx + Math.cos(yon) * ileri + Math.sin(yon) * sag, my + Math.sin(yon) * ileri - Math.cos(yon) * sag];
      if (engel.degiyor(...p, yon, boy, en) || trafik.degen(...p, yon, boy, en)) continue;
      if ([-0.6, 0, 0.6].every((q) => engel.bosluk(p[0] - Math.sin(yon) * q, p[1] + Math.cos(yon) * q, yon, 16) > 14)) return p;
      dar ??= p;
    }
    return dar;
  }

  // Fizik, kombo, polis ve meydan okumalar birbirini buradan tanır
  function sahneKur() {
    if (dunya) return;
    const odul = (para, xp) => { const once = gorevler.seviye; oyun.kayit.para += para; oyun.kayit.xp += xp; oyun.kaydet(); oyun.yaz(); if (gorevler.seviye > once) { ses.zafer(); ekran.buyuk('Seviye atladın!'); } };
    const say = (ad, n) => etkinlik?.say(ad, n);
    dunya = new Dunya({ engel, trafik, yukseklik: zemin, sinir: [bx, by, dx, dy], az: dokunmatik });
    akis = new Akis({ kayit: oyun.kayit, odul, duyur, ses, say });
    polis = new Polis({ ag: trafik, dunya, engel, duyur, ses, kayit: oyun.kayit, odul, say, ceza: (n) => oyun.ode(n), serbestMi: () => !gorevler.aktif && !kisi?.dolmus && !etkinlik?.mesgul }, dokunmatik ? 2 : 3);
    etkinlik = new Etkinlikler({ ag: trafik, dunya, engel, yayalar, duyur, ses, ekran, oyun, akis, polis, odul, araba: () => a, yerlestir: yerlestirArac });
    Object.assign(oyun, { say });
    gorevler.say = say;
    hayvanlar = new Hayvanlar({ yayalar, engel, yukseklik: zemin, ses, adet: dokunmatik ? 3 : 6, R: dokunmatik ? 55 : 80 });
    etkilesim = new Etkilesim({ engel, yayalar, hayvanlar, ses, balon, say });
    Object.assign(gorevler, { hayvanlar, balon });
  }

  async function basla() {
    if (durum.suruyor) return;
    durum.suruyor = true;
    const bu = ++sira;
    a = kisi = undefined;
    document.body.classList.add('suruyor');
    dugmeYaz();
    document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    $('surus').hidden = false;
    $('hiz').textContent = '0';
    $('cadde').textContent = '';
    yazilar(false); // yazılar arabanın üstüne binmesin
    for (const k of HAREKET) harita[k].disable();
    harita.stop();
    ses.basla(); // tarayıcı sese ancak tıklama anında izin verir
    duyur('Araba getiriliyor…');
    const uzaktan = harita.getZoom() < 17;
    await bekle();
    const vazgecildi = () => !durum.suruyor || bu !== sira;
    if (vazgecildi()) return;
    trafik ??= new Trafik(engel, (x, y) => sehir().yukseklik(x, y), sehir().modeller, dokunmatik ? 9 : 18);
    yayalar ??= new Yayalar(trafik, engel, (x, y) => sehir().yukseklik(x, y), ...(dokunmatik ? [30, 65] : [90, 105]));
    oyun ??= new Oyun({ ag: trafik, yayalar, engel, ses, duyur, dokunmatik });
    efekt ??= new Efekt({ yukseklik: zemin, az: dokunmatik });
    efekt.temizle();
    gorevler ??= new Gorevler({ oyun, ag: trafik, yayalar, engel, ses, duyur, ekran, dis: { araba: () => a, boy: (t) => TAVAN[t], saatVer: (s) => { saatHedef = (s - saat + 24) % 24; }, yerlestir: (x, y) => yerlestirArac(x, y), arac: aracYap, tamir } });
    sahneKur();
    for (const v of [trafik, yayalar]) Object.assign(v, { liste: [], dolu: false });
    await trafik.yukle().catch((h) => console.warn('Trafik yüklenemedi, yollar boş.', h));
    await oyun.yukle().catch((h) => console.warn('Görevler yüklenemedi.', h));
    const veri = await isikVerisi;
    if (veri && trafik.kenar?.length) {
      if (!isiklar) for (const k of veri.isiklar.kollar) engel.koy({ x: k.px, y: k.py, r: 0.12 }, k.px - 0.2, k.py - 0.2, k.px + 0.2, k.py + 0.2);
      trafik.isiklar = isiklar = veri.isiklar;
      dolmus ??= new Dolmuslar({ ag: trafik, yayalar, engel, ses, duyur, yolAdi: (x, y) => yolAdi([o[0] + x / kx, o[1] + y / ky]) });
      dolmus.kur(veri.hat);
      dolmus.basla();
      oyun.dolmus = dolmus;
      oyun.isiklar = isiklar;
      sehir().dikmeler(isiklar, dolmus.duraklar);
    }
    if (trafik.kenar?.length && !noktalar.length) {
      dunya.rampaKoy(RAMPALAR);
      etkinlik.kur(RAMPALAR);
      noktalar = etkinlik.liste.map((e) => ({ x: e.x, y: e.y, renk: TURLER[e.tur].css, harf: TURLER[e.tur].harf }));
    }
    if (vazgecildi()) return;
    const m = harita.getCenter().toArray();
    const { x: mx, y: my, yon, tek } = trafik.kenar?.length ? trafik.enYakin(...metreye(m), ((90 - harita.getBearing()) * Math.PI) / 180, uzaktan) : { x: metreye(m)[0], y: metreye(m)[1], yon: ((90 - harita.getBearing()) * Math.PI) / 180, tek: 1 };
    const [center, bearing] = [[o[0] + mx / kx, o[1] + my / ky], 90 - (yon * 180) / Math.PI];
    engel.iste(mx, my);
    harita.jumpTo({ center, bearing, zoom: 19.5, pitch: 60 });
    const son = performance.now() + 20000;
    while (!vazgecildi() && (sehir()?.yukseklik(mx, my) === undefined || !engel.hazir(mx, my))) {
      if (performance.now() > son) { bitir(); return duyur('Araba getirilemedi. İnternet bağlantını kontrol edip yeniden dene.'); }
      harita.triggerRepaint();
      await new Promise((r) => { setTimeout(r, 120); });
    }
    if (vazgecildi()) return;
    const yer = bosYer(mx, my, yon, tek);
    a = Object.assign(new Arac(oyun.kayit.arac, trafik.modeller[oyun.kayit.arac], arabaAyari(oyun.kayit.arac)), { fren: 0, boya: RENKLER[oyun.kayit.renk][1], uzak: 30, yatis: 62, ileri: 5, kis: 0, gorunur: true, hasar: oyun.kayit.hasar[oyun.kayit.arac] ?? 0 });
    akis.kap = 1 + (arabaAyari(a.tur).nitro ?? 0) * 0.35;
    dunya.ana = a;
    dunya.esyaYeri = null;
    konum((yer ?? [mx])[0], (yer ?? [0, my])[1], yon, { icinde: !yer });
    akis.sifirla();
    oyun.basla();
    [saat, saatHedef] = [geceMi() ? 21 : 11, 0];
    harita.setMaxZoom(24);
    katmanGizle(harita, true, dokunmatik);
    hiz.basla();
    onceki = performance.now();
    requestAnimationFrame(adim);
    duyur(dokunmatik ? 'Sol yuvarlak direksiyon, sağdakiler gaz, fren, el freni ve nitro. Parmağını sürükleyerek etrafa bak.' : 'W A S D ile sür, Boşluk: el freni, Shift: nitro, E: in ve bin, R: yola dön, G: defter.');
  }

  function bitir(yaklas = true) {
    if (!durum.suruyor) return;
    durum.suruyor = false;
    basili.clear();
    ses.dur();
    etkinlik?.birak();
    polis?.birak();
    akis?.sifirla();
    for (const k of ['kombo', 'arananlar']) $(k).hidden = true;
    [izlenen, bozuk] = [null, 0];
    if (gorusAcisi) harita.setVerticalFieldOfView(gorusAcisi);
    gorevler?.birak();
    oyun?.birak();
    ekran.defterKapat();
    ekran.kapat();
    document.body.classList.remove('suruyor', 'seyir');
    $('surus').hidden = true;
    kolDurum.on = false;
    yazilar(true);
    for (const k of HAREKET) harita[k].enable();
    sehir()?.araba(null);
    balon.temizle();
    if (isiklar) sehir()?.dikmeler(isiklar);
    gunes(null);
    katmanGizle(harita, false, dokunmatik);
    hiz.bitir();
    const ben = kisi ?? a;
    const merkez = ben && [o[0] + ben.x / kx, o[1] + ben.y / ky];
    a = kisi = undefined;
    // Sürerken fazla yaklaşılıyor: önce normal sınıra dön
    if (harita.getZoom() > 22) harita.jumpTo({ zoom: 22, pitch: 70 });
    harita.setMaxZoom(22.5);
    if (yaklas && merkez) harita.easeTo({ center: merkez, zoom: 18, pitch: 60, duration: 1200 });
  }

  const yazilar = (v) => { for (const k of ['yol-adi', 'mekan', 'kurum']) if (harita.getLayer(k)) harita.setLayoutProperty(k, 'visibility', v ? 'visible' : 'none'); };
  const sesYaz = () => { $('sesli').textContent = ses.acik ? 'Ses açık' : 'Ses kapalı'; };
  ses.ayarla(sesliydi);
  sesYaz();
  $('sesli').onclick = () => {
    ses.ayarla(!ses.acik);
    sesYaz();
    try { localStorage.setItem('nigde-araba-ses', ses.acik ? '1' : '0'); } catch { /* gizli sekme */ }
    $('sesli').blur();
  };
  // İnince düğmelerin anlamı değişir
  function dugmeYaz() {
    $('bakis').textContent = `Bakış: ${(kisi?.dolmus ? BAKIS_DOLMUS : kisi ? BAKIS_YAYA : BAKIS)[bakis][0]}`;
    inYazi = '';
    etkilesimYaz(0);
    for (const [k, surerken, yururken] of [['gaz', 'Gaz', 'Koş'], ['fren', 'Fren', 'Geri'], ['korna', 'Korna', 'Zıpla'], ['nitro', 'Nitro', ''], ['el', 'El freni', '']]) {
      const b = document.querySelector(`#surus [data-tus=${k}]`);
      if (b) { b.textContent = kisi ? yururken : surerken; b.hidden = Boolean(kisi) && !yururken; }
    }
  }
  const degistir = () => { bakis = (bakis + 1) % BAKIS.length; if (kisi?.dolmus) kisi.aniden = true; dugmeYaz(); };
  // E'nin o an ne yapacağı: düğmede ve yürürken ekranın altında yazar
  let inYazi = '';
  function etkilesimYaz(dt = 0, yuruyen = kisi && !kisi.dolmus ? kisi : undefined) {
    if (yuruyen && etkilesim && dt) etkilesim.adim(dt, yuruyen, Boolean(gorevler.kontrol || gorevler.kamera || gorevler.konusuyor));
    const arabada = yuruyen && Math.hypot(yuruyen.x - a.x, yuruyen.y - a.y) < 4.5 && !yuruyen.oturan;
    const is = yuruyen && !arabada ? gorevler.eylem ?? etkilesim?.secili : null;
    const yazi = kisi?.dolmus ? 'Müsait yerde in' : yuruyen ? is?.ad ?? 'Bin' : 'Arabadan in';
    if (yazi === inYazi) return;
    inYazi = yazi;
    $('in').textContent = yazi;
    const ipucu = yuruyen && (is?.ad || arabada) ? `${dokunmatik ? '' : 'E: '}${is?.ad ?? 'Arabaya bin'}` : '';
    $('ipucu').textContent = ipucu;
    $('ipucu').hidden = !ipucu;
  }
  function inBin() {
    if (!a) return;
    if (gorevler.kontrol || kisi?.seven) return;
    if (kisi && !kisi.dolmus && (kisi.oturan || Math.hypot(kisi.x - a.x, kisi.y - a.y) > 4.5)) {
      const is = gorevler.eylem ?? (kisi.oturan ? { is: () => etkilesim.kalk(kisi) } : etkilesim.secili);
      if (is) { is.is(); inYazi = ''; return; }
    }
    if (kisi?.dolmus) {
      const yer = dolmus.inecek(kisi.dolmus);
      if (!yer) return duyur('Müsait bir yerde inecek var! Durunca yine E.');
      const { yon, z } = kisi.dolmus;
      Object.assign(kisi, { dolmus: undefined, x: yer[0], y: yer[1], z, goz: z, yon: yon - Math.PI / 2, bak: yon, hiz: 0, geri: 3, boyu: 1.7, yatis: 80 });
    } else if (kisi) {
      const uzak = Math.hypot(kisi.x - a.x, kisi.y - a.y);
      if (uzak > 4.5) {
        const v = dolmus?.cagir(kisi);
        if (v === 'el') { kisi.el = 2.5; return duyur('El kaldırdın, dolmuş duruyor.'); }
        if (v) {
          const odenen = oyun.ode(UCRET);
          Object.assign(kisi, { dolmus: v, bakma: 0, donus: v.yon, goz: v.z, aniden: true, el: 0, poz: 0, hava: 0, havaH: 0 });
          duyur(`${odenen === UCRET ? `Bir tam: ${UCRET} ₺ verdin.` : 'Paran yetmedi, şoför "olsun kardeşim, geç" dedi.'} İnmek için E.`);
          ses.kapi();
          basili.clear();
          return dugmeYaz();
        }
        if (uzak < 120) return duyur(`Araban ${Math.round(uzak)} m uzakta. Küçük haritada mavi nokta.`);
        return arabayiCagir();
      }
      a.kamera = kisi.bak;
      kisi = undefined;
    } else {
      if (a.surat > 2.5) return duyur('İnmek için önce dur.');
      const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
      const yer = [[0.3, 1.45], [0.3, -1.45], [-2.8, 0], [2.8, 0], [-1.2, 1.45], [-1.2, -1.45]].map(([p, q]) => [a.x + c * p - s * q, a.y + s * p + c * q]).find(([x, y]) => !engel.kisi(x, y) && !trafik.kisiDegen(x, y, a));
      if (!yer) return duyur('Burada kapı açılmıyor, biraz ilerle.');
      Object.assign(a, { hiz: 0, teker: 0, bakma: 0 });
      kisi = { ...OYUNCU, x: yer[0], y: yer[1], z: a.z, goz: a.z, yon: a.yon, bak: a.yon, hiz: 0, evre: 0, kosu: 0, hava: 0, havaH: 0, poz: 0, tohum: 0.9, geri: 2.4, boyu: 1.7, yatis: 80 };
      if (!inBin.anlatildi) duyur(dokunmatik ? 'Koşmak için sağdaki düğme, dönmek için soldakiler. Parmağını sürükleyerek etrafa bak.' : 'W A S D ile yürü, Shift ile koş, Boşluk ile zıpla, T ile selam ver. Fareyi sürükleyerek etrafa bak. E: bin, otur, sev.');
      inBin.anlatildi = true;
    }
    ses.kapi();
    basili.clear();
    dugmeYaz();
  }
  // Araba uzakta kaldıysa yakındaki yola getirilir
  function arabayiCagir() {
    const y = trafik.enYakin(kisi.x, kisi.y, kisi.bak, false);
    const p = y && bosYer(y.x, y.y, y.yon, y.tek);
    if (!p || Math.hypot(p[0] - kisi.x, p[1] - kisi.y) > 80) return duyur('Araba buraya gelemiyor. Bir caddeye yaklaşıp yeniden E\'ye bas.');
    konum(...p, y.yon, { icinde: false });
    duyur('Arkadaşın arabanı getirdi. Küçük haritada mavi nokta.');
  }
  $('defterac').onclick = () => { defter(); $('defterac').blur(); };
  const daralt = (dar) => {
    $('oyun').classList.toggle('dar', dar);
    const ad = `Küçük haritayı ${dar ? 'göster' : 'gizle'}`;
    Object.assign($('daralt'), { textContent: dar ? '+' : '−', title: `${ad} (K)`, ariaLabel: ad, ariaExpanded: String(!dar) });
    try { localStorage.setItem('nigde-dar', dar ? '1' : ''); } catch { /* gizli sekme */ }
  };
  let darKayit = false;
  try { darKayit = localStorage.getItem('nigde-dar') === '1'; } catch { /* gizli sekme */ }
  daralt(darKayit);
  $('daralt').onclick = () => { daralt(!$('oyun').classList.contains('dar')); $('daralt').blur(); };
  $('saat').onclick = () => { saatHedef += 3; $('saat').blur(); };
  $('bakis').onclick = () => { degistir(); $('bakis').blur(); };
  $('in').onclick = () => { inBin(); $('in').blur(); };
  $('cik').onclick = () => bitir();
  const zipla = () => { if (gorevler.kontrol) return; if (kisi.oturan) return etkilesim.kalk(kisi); if (!kisi.hava && !kisi.seven && !kisi.yavas) { kisi.havaH = kisi.hiz > 3 ? 4.3 : 3.7; kisi.bos = 0; } };
  const bas = (k) => {
    if (gorevler?.konusuyor || ekran.defterAcik) return undefined;
    if (kisi?.dolmus) return undefined;
    if (kisi && gorevler.kontrol) { if (!basili.has(k)) gorevler.kontrol(k === 'kos' || k === 'nitro' ? 'el' : k); basili.add(k); return undefined; }
    if (kisi && (k === 'korna' || k === 'el')) return zipla();
    if (k === 'korna' && !basili.has(k)) { ses.korna(); trafik?.korna(a); }
    basili.add(k);
  };
  // Haritayı sürükleyerek etrafa bakma
  let surukle; // { id, x }
  const tuval = harita.getCanvasContainer();
  tuval.addEventListener('pointerdown', (e) => { if (durum.suruyor && a && !surukle) surukle = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', (e) => {
    if (surukle?.id !== e.pointerId || !a) return;
    const d = (surukle.x - e.clientX) * 0.0065;
    surukle.x = e.clientX;
    if (kisi && !kisi.dolmus) kisi.egim = Math.max(-26, Math.min(3.5, (kisi.egim ?? 0) - (e.clientY - surukle.y) * 0.12));
    surukle.y = e.clientY;
    if (kisi?.dolmus) kisi.bakma = aci(kisi.bakma + d); else if (kisi) kisi.bak += d; else a.bakma = aci(a.bakma + d);
  });
  for (const olay of ['pointerup', 'pointercancel']) addEventListener(olay, (e) => { if (surukle?.id === e.pointerId) surukle = undefined; });
  const tus = (e) => TUSLAR[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  addEventListener('keydown', (e) => {
    if (!durum.suruyor || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return ekran.defterAcik ? ekran.defterKapat() : bitir();
    if (e.key.toLowerCase() === 'g' && !e.repeat) return defter();
    if (ekran.acik && !e.repeat && (e.key === 'Enter' || e.key.toLowerCase() === 'q') && !ekran.defterAcik) { e.preventDefault(); return ekran.sec(e.key === 'Enter' ? 0 : ekran.secenek.length - 1); }
    if (e.key.toLowerCase() === 'c' && !e.repeat) return degistir();
    if (e.key.toLowerCase() === 'e' && !e.repeat) return inBin();
    if (e.key.toLowerCase() === 'r' && !e.repeat) return yolaDon();
    if (e.key.toLowerCase() === 'm' && !e.repeat) return radyoCevir();
    if (e.key.toLowerCase() === 'k' && !e.repeat) return $('daralt').click();
    if (e.key.toLowerCase() === 't' && !e.repeat && kisi && !kisi.dolmus && !gorevler.kontrol) return etkilesim.selamla(kisi);
    if (tus(e)) { e.preventDefault(); bas(tus(e)); }
  });
  addEventListener('keyup', (e) => { basili.delete(tus(e)); if (tus(e)) gorevler?.birakti?.(tus(e)); });
  addEventListener('blur', () => basili.clear());
  // Dokunmatik direksiyon: parmağın ilk değdiği yer orta sayılır
  const kol = $('kol');
  const kolYaz = () => { kol.firstElementChild.style.transform = `translate(${kolDurum.on ? kolDurum.x * 34 : 0}px,${kolDurum.on && kisi ? kolDurum.y * 34 : 0}px)`; };
  let kolBas; // { id, x, y }
  kol.onpointerdown = (e) => { e.preventDefault(); kolBas = { id: e.pointerId, x: e.clientX, y: e.clientY }; kol.setPointerCapture?.(e.pointerId); const k = kol.getBoundingClientRect(); const ilk = (e.clientX - k.left - k.width / 2) / (k.width / 2); kolDurum = { x: kisi ? 0 : Math.max(-1, Math.min(1, ilk)), y: 0, on: true, kayik: kisi ? 0 : ilk * 46 }; kolYaz(); };
  kol.onpointermove = (e) => {
    if (kolBas?.id !== e.pointerId) return;
    const sinirla = (v) => Math.max(-1, Math.min(1, v / 46));
    Object.assign(kolDurum, { x: sinirla(e.clientX - kolBas.x + kolDurum.kayik), y: sinirla(e.clientY - kolBas.y), on: true });
    kolYaz();
  };
  kol.onpointerup = kol.onpointercancel = (e) => { if (kolBas?.id !== e.pointerId) return; kolBas = undefined; kolDurum = { x: 0, y: 0, on: false }; kolYaz(); };
  kol.oncontextmenu = (e) => e.preventDefault();
  for (const b of document.querySelectorAll('#surus [data-tus]')) {
    b.onpointerdown = (e) => { e.preventDefault(); bas(b.dataset.tus); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => { if (basili.delete(b.dataset.tus)) gorevler?.birakti?.(b.dataset.tus); };
    b.oncontextmenu = (e) => e.preventDefault();
  }
  return durum;
}

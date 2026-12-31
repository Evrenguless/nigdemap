// Oyun: araba sürme, inip yürüme, takip kamerası ve ekrandaki düğmeler. Araçları ve insanları docs/sehir.js çizer; görevler docs/oyun.js.
import { sesKur } from './ses.js';
import { Trafik } from './trafik.js';
import { Engeller } from './engel.js';
import { Yayalar, yuruyusAdimi } from './yaya.js';
import { OYUNCU } from './insan.js';
import { Oyun } from './oyun.js';
import { Isiklar, RENK } from './isik.js';
import { Dolmuslar, UCRET } from './dolmus.js';
import { Hiz, katmanGizle } from './hiz.js';
import { Gorevler } from './gorev.js';
import { Ekran } from './oyunekran.js';
import { RENKLER } from './gorevler.js';

const TUSLAR = { ArrowUp: 'gaz', w: 'gaz', ArrowDown: 'fren', s: 'fren', ArrowLeft: 'sol', a: 'sol', ArrowRight: 'sag', d: 'sag', ' ': 'el', h: 'korna', Shift: 'kos' };
// Kamera: [bakılan noktaya uzaklık, eğim, bakılan nokta arabanın kaç metre önünde, araba görünsün mü]
const BAKIS = [['Arkadan', 14.5, 76, 5, true], ['İçeriden', 11.5, 83, 11.3, false], ['Yukarıdan', 52, 52, 10, true]];
// Yürürken: [ad, kaç metre geriden, yerden yükseklik, eğim]
const BAKIS_YAYA = [['Arkadan', 5.4, 2.5, 76.5], ['Gözünden', -0.12, 1.66, 83], ['Yukarıdan', 17, 24, 38]];
// Dolmuştayken: [ad, geriden, yükseklik, eğim]
const BAKIS_DOLMUS = [['Arkadan', 13, 6.2, 71], ['Ön camdan', -3.75, 2.05, 82], ['Yukarıdan', 24, 38, 40]];
const CEZA = 50; // ₺, kırmızıda geçince (oyun için, gerçek ceza tutarı değildir)
const SAAT = 60; // sn: oyunda bir saat
const [YURUME, KOSMA] = [2.1, 5.8]; // m/sn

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
  const ekran = new Ekran();
  // Yükün konacağı yer: tavanın yüksekliği ve ortasının aracın ortasından kaç metre geride olduğu
  const TAVAN = [[1.45, 0.42], [1.48, 0.5], [2.27, 0.6], [1.84, 0.55], [2.75, 1]].map(([ust, geri]) => ({ ust, geri }));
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
  let a; // { x, y, z, yon, gidis, hiz, teker, egim, yatma, kamera, uzak, gorunur }
  const durum = { suruyor: false, basla, bitir, get araba() { return a; }, get trafik() { return trafik?.liste; }, get kisi() { return kisi; }, get yayalar() { return yayalar; }, get oyun() { return oyun; }, get gorevler() { return gorevler; }, get hiz() { return hiz; }, ekran, get dolmus() { return dolmus; }, get isiklar() { return isiklar; }, get saat() { return saat; }, set saat(v) { saat = v; } };

  // Bir küçük adım (en çok 1/60 sn)
  function ilerlet(dt) {
    const { ivme: IVME, enHizli: EN_HIZLI, dingil: DINGIL } = gorevler.arac;
    const { boy: BOY, en: EN } = trafik.modeller[a.tur];
    const gaz = basili.has('gaz');
    const fren = basili.has('fren');
    if (gaz) a.hiz += (a.hiz < 0 ? 11 : IVME * (1 - a.hiz / EN_HIZLI)) * dt;
    if (fren) a.hiz = Math.max(a.hiz - (a.hiz > 0 ? 11 : 3) * dt, -6);
    if (basili.has('el')) a.hiz -= Math.sign(a.hiz) * Math.min(Math.abs(a.hiz), 14 * dt);
    else if (!gaz && !fren) a.hiz -= Math.sign(a.hiz) * Math.min(Math.abs(a.hiz), (1.4 + Math.abs(a.hiz) * 0.08) * dt);
    // Hızlandıkça direksiyon daha az döner
    const hedef = (basili.has('sol') - basili.has('sag')) * (0.6 / (1 + (a.hiz / 9) ** 2) + 0.025);
    a.teker += (hedef - a.teker) * (1 - Math.exp(-dt * 7));
    if (Math.abs(a.hiz) < 0.02) { if (!gaz && !fren) a.hiz = 0; if (!a.hiz) return; }
    // El freninde arka kayar: burun döner, araba eski yönüne gitmeyi sürdürür
    const el = basili.has('el') && a.hiz > 4;
    const yon = a.yon + (a.hiz / DINGIL) * Math.tan(a.teker) * dt * (el ? 1.9 : 1);
    const kay = aci(yon - a.gidis);
    const gidis = a.gidis + kay * (1 - Math.exp(-dt * (el ? 1.6 : a.hiz > 6 ? 9 : 40)));
    a.kayma = Math.abs(a.hiz) > 3 ? Math.max(Math.min(Math.abs(kay) * 3.2 - 0.12, 1), el ? 0.6 : fren && a.hiz > 9 ? 0.35 : 0, 0) : 0;
    const dene = (d) => {
      const [x1, y1] = [a.x + Math.cos(gidis + d) * a.hiz * dt, a.y + Math.sin(gidis + d) * a.hiz * dt];
      if (x1 < bx + 5 || x1 > dx - 5 || y1 < by + 5 || y1 > dy - 5 || !engel.hazir(x1, y1) || (!a.icinde && engel.degiyor(x1, y1, yon + d, BOY, EN))) return false;
      const arac = trafik?.degen(x1, y1, yon + d, BOY, EN);
      if (arac && Math.hypot(arac.x - x1, arac.y - y1) < Math.hypot(arac.x - a.x, arac.y - a.y)) { vurulan = arac; return false; } // uzaklaşırken takılma
      Object.assign(a, { x: x1, y: y1, yon: yon + d, gidis: gidis + d });
      return true;
    };
    let vurulan;
    const onceki = a.hiz;
    if (!dene(0)) {
      // Sıyırınca duvar boyunca kay, karşıdan çarpınca dur
      if (Math.abs(a.hiz) > 1 && [0.05, -0.05, 0.12, -0.12, 0.22, -0.22].some(dene)) { a.hiz *= 0.985; a.siyrik = 1; } else {
        a.hiz *= -0.2;
        a.gidis = a.yon;
        if (Math.abs(onceki) > 1.2) { ses.carp(Math.abs(onceki)); gorevler.carpti(Math.abs(onceki)); a.sars = Math.min(Math.abs(onceki) * 0.006, 0.07) * Math.sign(onceki); }
      }
      if (vurulan) {
        const itme = Math.min(Math.abs(onceki) * 0.05, 0.5);
        const u = Math.atan2(vurulan.y - a.y, vurulan.x - a.x);
        if (!engel.degiyor(vurulan.x + Math.cos(u) * itme, vurulan.y + Math.sin(u) * itme, vurulan.yon)) { vurulan.x += Math.cos(u) * itme; vurulan.y += Math.sin(u) * itme; }
        Object.assign(vurulan, { hiz: 0, bekle: 2.5 });
      }
    }
    if (a.icinde) a.icinde = engel.degiyor(a.x, a.y, a.yon, BOY, EN);
  }

  // Yere oturt: dört tekerin altındaki arazi; gövde hızlanırken, frende ve virajda yaylanır
  function oturt(dt) {
    const h = (p, q) => sehir().yukseklik(a.x + Math.cos(a.yon) * p - Math.sin(a.yon) * q, a.y + Math.sin(a.yon) * p + Math.cos(a.yon) * q);
    const [on, arka, sol, sag] = [h(1.4, 0), h(-1.4, 0), h(0, 0.8), h(0, -0.8)];
    const ivme = dt > 0 ? (a.hiz - a.oncekiHiz) / dt : 0;
    a.oncekiHiz = a.hiz;
    const yay = (ad, hedef, k) => { // sönümlü yay
      let kalan = Math.min(dt, 0.25);
      while (kalan > 1e-4) { const d = Math.min(kalan, 1 / 60); a[`${ad}H`] += ((hedef - a[ad]) * k - a[`${ad}H`] * 9) * d; a[ad] += a[`${ad}H`] * d; kalan -= d; }
    };
    if (a.sars) { a.sallaH -= a.sars * 14; a.sars = 0; }
    yay('salla', Math.max(-0.035, Math.min(0.028, ivme * 0.0042)), 110);
    yay('yana', Math.max(-0.05, Math.min(0.05, ((a.hiz * a.hiz * Math.tan(a.teker)) / gorevler.arac.dingil) * 0.0048)), 90);
    a.donus = (a.donus + ((basili.has('el') ? 0 : a.hiz) * dt) / 0.33) % (2 * Math.PI);
    const fren = !kisi && ((basili.has('fren') && a.hiz > -0.1) || basili.has('el')) ? 1 : 0;
    a.fren += (fren - a.fren) * (1 - Math.exp(-dt * 25));
    if (on !== undefined && arka !== undefined) {
      a.z = (on + arka) / 2 + 0.03;
      a.yolEgimi = (on - arka) / 2.8;
    }
    a.egim = a.yolEgimi + a.salla;
    a.yatma = (sol !== undefined && sag !== undefined ? (sol - sag) / 1.6 : 0) + a.yana;
  }

  // Yürüyen oyuncunun bir küçük adımı: yön tuşları kameranın baktığı yöne göredir
  function yurut(dt) {
    const k = kisi;
    const ileri = basili.has('gaz') - basili.has('fren');
    const yanal = basili.has('sag') - basili.has('sol');
    const kos = basili.has('kos') || (dokunmatik && basili.has('gaz'));
    let hiz = ileri || yanal ? (kos ? KOSMA : YURUME) : 0;
    if (hiz) {
      const hedef = k.bak + Math.atan2(-yanal, ileri);
      k.yon += aci(hedef - k.yon) * (1 - Math.exp(-dt * 10));
      // Kamera yavaşça arkaya geçer; geriye yürürken ve elle bakarken dönmez
      if (ileri >= 0 && !surukle) k.bak += aci(k.yon - k.bak) * (1 - Math.exp(-dt * (yanal ? 1.5 : 2.5)));
    }
    k.hiz += (hiz - k.hiz) * (1 - Math.exp(-dt * 9));
    if (Math.abs(k.hiz) > 0.05) {
      const sikisik = engel.kisi(k.x, k.y) || trafik.kisiDegen(k.x, k.y, a);
      let gitti = false;
      for (const sap of [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15]) {
        const u = k.hiz * Math.cos(sap) * dt;
        const [x, y] = [k.x + Math.cos(k.yon + sap) * u, k.y + Math.sin(k.yon + sap) * u];
        if (x < bx + 5 || x > dx - 5 || y < by + 5 || y > dy - 5 || !engel.hazir(x, y) || (!sikisik && (engel.kisi(x, y) || trafik.kisiDegen(x, y, a)))) continue;
        [k.x, k.y, gitti] = [x, y, true];
        break;
      }
      if (!gitti) k.hiz = hiz = 0;
    }
    k.havaH -= 11 * dt;
    k.hava += k.havaH * dt;
    if (k.hava <= 0) { if (k.havaH < -2) ses.ayak(0.9); k.hava = k.havaH = 0; }
    k.z = sehir().yukseklik(k.x, k.y) ?? k.z;
    const once = Math.floor(k.evre / Math.PI);
    if (!k.hava) yuruyusAdimi(k, dt);
    if (k.hiz > 0.5 && Math.floor(k.evre / Math.PI) !== once) ses.ayak(k.hiz > 3 ? 0.8 : 0.4);
  }

  function kameraYaya(dt) {
    const [, geri, boy, yatis0] = BAKIS_YAYA[bakis];
    const { clientWidth: gen, clientHeight: yuk } = harita.getCanvas();
    const yatis = bakis === 0 && gen < yuk ? 81.5 : yatis0; // dik ekranda ufuk, üstteki kutuların altında kalsın
    const k = kisi;
    // Arkada duvar varsa kamera yaklaşır
    const g = bakis ? geri : Math.min(geri, Math.max(engel.bosluk(k.x, k.y, k.bak + Math.PI, geri + 0.6) - 0.6, 1.1));
    k.geri += (g - k.geri) * (1 - Math.exp(-dt * (g < k.geri ? 14 : 3)));
    k.boyu += (boy - k.boyu) * (1 - Math.exp(-dt * 7));
    k.yatis += (yatis - k.yatis) * (1 - Math.exp(-dt * 7));
    k.goz += (k.z + k.hava * 0.6 - k.goz) * (1 - Math.exp(-dt * 10));
    gozden(k.x - Math.cos(k.bak) * k.geri, k.y - Math.sin(k.bak) * k.geri, k.goz + k.boyu, k.bak, k.yatis);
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
    gunes(saat < 12 ? 1 - gecis(saat - 6) : gecis(saat - 18.5));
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
    const fark = aci(a.yon + (gorunur ? a.bakma : 0) - a.kamera);
    a.kamera += fark * (gorunur ? 1 - Math.exp(-dt * 4) : 1);
    if (!gorunur) return iceriden();
    if (!a.gorunur) Object.assign(a, { gorunur: true, uzak: 9, yatis: 78, ileri: 4, kis: 0, kamera: a.yon });
    a.uzak += (uzak + (gorunur ? Math.abs(a.hiz) * 0.22 : 0) - a.uzak) * (1 - Math.exp(-dt * 4));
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
    const enlem = o[1] + y / ky;
    const piksel = harita.getCanvas().clientHeight / 2 / Math.tan((harita.getVerticalFieldOfView() * Math.PI) / 360);
    const zoom = Math.log2((2 * Math.PI * 6371008.8 * Math.cos((enlem * Math.PI) / 180) * piksel) / (512 * uzak));
    harita.jumpTo({ center: [o[0] + x / kx, enlem], bearing: 90 - (yon * 180) / Math.PI, pitch: yatis, zoom });
  }

  // Sürücünün gözünden
  function iceriden() {
    const yatis = Math.max(62, Math.min(83.8, 83 + (Math.atan(a.yolEgimi) * 180) / Math.PI));
    const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
    Object.assign(a, { gorunur: false, kamera: a.yon });
    // İç mekânı yalnızca sedanın var; öbürlerinde göz ön camın dışında durur
    const [on, yan, ust] = a.tur ? [trafik.modeller[a.tur].boy / 2 + 0.05, 0, a.tur === 4 ? 2 : 1.35] : [-0.16, 0.36, 1.25];
    gozden(a.x + on * c - yan * s, a.y + on * s + yan * c, a.z + ust, a.yon, yatis);
  }

  // Göz (gx, gy, gz) noktasında dursun: bakılan yere uzaklık öndeki arazinin yüksekliğine göre bulunur
  function gozden(gx, gy, gz, yon, yatis) {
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
    if (gorevler.konusuyor || ekran.defterAcik) { basili.clear(); if (!kisi) a.hiz *= Math.exp(-dt * 4); } // konuşurken ve deftere bakarken durulur
    engel.iste(ben.x, ben.y, 270);
    zamanGec(dt);
    if (isiklar) isiklar.zaman += dt;
    if (!kisi?.dolmus) for (let kalan = dt; kalan > 1e-4; kalan -= 1 / 60) (kisi ? yurut : ilerlet)(Math.min(kalan, 1 / 60));
    oturt(dt);
    const yuruyen = kisi?.dolmus ? undefined : kisi;
    const m = { x: ben.x, y: ben.y, yon: kisi ? kisi.bak : a.yon };
    dolmus?.adim(dt, m, kisi);
    if (isiklar && !kisi) isikDenetle();
    yayalar.adim(dt, m, a, trafik.liste, yuruyen);
    Object.assign(trafik, { yayalar: yuruyen ? [...yayalar.liste, kisi] : yayalar.liste, oyuncu: yuruyen });
    for (const uzak of trafik.adim(dt, a, m)) ses.korna(Math.max(0.12, 1 - uzak / 60), 0.86 + Math.random() * 0.3, 0.5);
    if (kisi?.dolmus) Object.assign(kisi, { x: kisi.dolmus.x, y: kisi.dolmus.y, z: kisi.dolmus.z, hiz: kisi.dolmus.hiz });
    if (kisi) { if (kisi.el > 0) kisi.el -= dt; kisi.poz = kisi.el > 0 ? 1 : kisi.yuklu ? 4 : 0; }
    const yazi = dolmus?.yazi(m, kisi);
    const isaretler = [...oyun.adim(dt, m, a, Boolean(kisi), yazi, Boolean(gorevler.aktif || ekran.acik))];
    gorevler.adim(ekran.defterAcik ? 0 : dt, m, a, kisi);
    isaretler.push(...gorevler.isaretler);
    const { hedef } = gorevler;
    oyun.carpan = gorevler.arac.ucret;
    const renk = hedef && (hedef.renk[1] > 0.8 ? '#2f9e55' : hedef.renk[1] < 0.5 ? '#d8322a' : '#e2a21c');
    oyun.verenler = gorevler.aktif ? [] : gorevler.verenler.filter((v) => gorevler.gorevi(v.id)).map((v) => v.yer);
    oyun.bitir(dt, m, a, Boolean(kisi) && !kisi.dolmus, hedef && !hedef.gizli ? { x: hedef.x, y: hedef.y, renk } : null);
    if (!yazi && !oyun.is) oyun.gorevYaz(gorevler.aktif || !hedef ? '' : `${hedef.yazi}, ${uzaklikYaz(oyun.rota?.uzun ?? Math.hypot(hedef.x - m.x, hedef.y - m.y))}`);
    const { esyalar } = gorevler;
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
    if (oyun.is && a.tur !== 4) esyalar.push({ model: 'taksi', x: a.x - Math.cos(a.yon) * 0.1, y: a.y - Math.sin(a.yon) * 0.1, z: a.z + TAVAN[a.tur].ust - 0.02, yon: a.yon });
    const kam = gorevler.kamera;
    document.body.classList.toggle('seyir', Boolean(kam));
    if (kam) gozden(kam.x, kam.y, (sehir().yukseklik(kam.x, kam.y) ?? ben.z) + kam.boy, kam.yon, kam.yatis);
    else if (kisi?.dolmus) kameraDolmus(dt); else if (kisi) kameraYaya(dt); else kamera(dt);
    const gaz = !kisi && (basili.has('gaz') || (basili.has('fren') && a.hiz <= 0)) ? 1 : 0;
    const bindigi = kisi?.dolmus;
    const devir = ses.adim(bindigi ? bindigi.hiz : a.hiz, bindigi ? Number(bindigi.fren < 0.3 && bindigi.hiz > 0.5) * 0.6 : gaz, Math.max(a.kayma, a.siyrik ? 0.4 : 0), dt, !yuruyen);
    a.kayma = a.siyrik = 0;
    // Kameranın arkasında kalanları çizdirme
    const yon = kisi ? kisi.bak : a.kamera;
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    const insanlar = yayalar.liste.filter((p) => kam || (p.x - ben.x) * c + (p.y - ben.y) * s > (bakis === 2 ? -60 : -14));
    for (const p of gorevler.insanlar ?? []) { p.z = sehir().yukseklik(p.x, p.y) ?? p.z; insanlar.push(p); }
    if (yuruyen && bakis !== 1) insanlar.push(kisi);
    sehir().araba({ ana: a, trafik: trafik.liste, icerden: !kisi && !a.gorunur && !a.tur, gosterge: [(Math.abs(a.hiz) * 3.6) / 120, devir / 6000], zaman: (t / 1000) % 1000, insanlar, isaretler, esyalar });
    $('hiz').textContent = Math.round(Math.abs(ben.hiz) * 3.6);
    if (t > adZamani) {
      adZamani = t + 900;
      $('cadde').textContent = yolAdi([o[0] + ben.x / kx, o[1] + ben.y / ky]);
    }
    requestAnimationFrame(adim);
  }

  // Oyuncuyu en yakın yola, arabasının içine koyar
  function yerlestirArac(x, y) {
    const q = trafik.enYakin(x, y, a.yon, false);
    if (!q) return;
    const p = bosYer(q.x, q.y, q.yon, q.tek) ?? [q.x, q.y];
    kisi = undefined;
    engel.iste(...p, 270);
    Object.assign(a, { x: p[0], y: p[1], z: sehir().yukseklik(...p) ?? a.z, yon: q.yon, gidis: q.yon, kamera: q.yon, hiz: 0, teker: 0, icinde: true });
    for (const v of [trafik, yayalar]) v.dolu = false;
    basili.clear();
    dugmeYaz();
  }
  const defterDis = { get gorevler() { return gorevler; }, hiz, duyur, git: ([x, y]) => yerlestirArac(x, y), sifirla: () => { gorevler.birak(); oyun.sifirla(); aracYap(0, RENKLER[0][1]); } };
  const defter = () => { if (!a) return; if (ekran.defterAcik) ekran.defterKapat(); else { basili.clear(); ekran.defter(defterDis); } };
  function aracYap(tur, boya) { if (!a) return; if (a.tur !== tur) a.icinde = true; Object.assign(a, { tur, boya: boya ?? a.boya, uzak: a.uzak + 3 }); }

  // Yolun sağında, boş bir yer
  function bosYer(mx, my, yon, tek) {
    const { boy, en } = trafik.modeller[a?.tur ?? oyun.kayit.arac];
    for (const ileri of [0, 6, -6, 12, -12, 18, -18, 25, -25]) for (const sag of tek ? [0, 1.7, -1.7] : [1.8, 0.9, 0, -1.8]) {
      const p = [mx + Math.cos(yon) * ileri + Math.sin(yon) * sag, my + Math.sin(yon) * ileri - Math.cos(yon) * sag];
      if (!engel.degiyor(...p, yon, boy, en) && !trafik.degen(...p, yon, boy, en)) return p;
    }
    return undefined;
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
    gorevler ??= new Gorevler({ oyun, ag: trafik, yayalar, engel, ses, duyur, ekran, dis: { araba: () => a, boy: (t) => TAVAN[t], saatVer: (s) => { saatHedef = (s - saat + 24) % 24; }, yerlestir: yerlestirArac, arac: aracYap } });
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
    a = { x: (yer ?? [mx])[0], y: (yer ?? [0, my])[1], z: 0, yon, gidis: yon, hiz: 0, oncekiHiz: 0, teker: 0, donus: 0, fren: 0, kayma: 0, egim: 0, yolEgimi: 0, yatma: 0, salla: 0, sallaH: 0, yana: 0, yanaH: 0, boya: RENKLER[oyun.kayit.renk][1], tur: oyun.kayit.arac, kamera: yon, uzak: 30, yatis: 62, ileri: 5, kis: 0, bakma: 0, gorunur: true, icinde: !yer };
    oyun.basla();
    [saat, saatHedef] = [geceMi() ? 21 : 11, 0];
    harita.setMaxZoom(24);
    katmanGizle(harita, true, dokunmatik);
    hiz.basla();
    onceki = performance.now();
    requestAnimationFrame(adim);
    duyur(dokunmatik ? 'Sağdaki düğmeler gaz ve fren, soldakiler direksiyon. Parmağını sürükleyerek etrafa bak.' : 'W A S D ya da ok tuşlarıyla sür. E: in ve bin, Boşluk: el freni, C: bakış, H: korna, Esc: çık.');
  }

  function bitir(yaklas = true) {
    if (!durum.suruyor) return;
    durum.suruyor = false;
    basili.clear();
    ses.dur();
    gorevler?.birak();
    oyun?.birak();
    ekran.defterKapat();
    ekran.kapat();
    document.body.classList.remove('suruyor', 'seyir');
    $('surus').hidden = true;
    yazilar(true);
    for (const k of HAREKET) harita[k].enable();
    sehir()?.araba(null);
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
    $('in').textContent = kisi?.dolmus ? 'Müsait yerde in' : kisi ? 'Bin' : 'Arabadan in';
    for (const [k, surerken, yururken] of [['gaz', 'Gaz', 'Koş'], ['fren', 'Fren', 'Geri'], ['korna', 'Korna', 'Zıpla']]) {
      const b = document.querySelector(`#surus [data-tus=${k}]`);
      if (b) b.textContent = kisi ? yururken : surerken;
    }
  }
  const degistir = () => { bakis = (bakis + 1) % BAKIS.length; if (kisi?.dolmus) kisi.aniden = true; dugmeYaz(); };
  function inBin() {
    if (!a) return;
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
      if (Math.abs(a.hiz) > 2.5) return duyur('İnmek için önce dur.');
      const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
      const yer = [[0.3, 1.45], [0.3, -1.45], [-2.8, 0], [2.8, 0], [-1.2, 1.45], [-1.2, -1.45]].map(([p, q]) => [a.x + c * p - s * q, a.y + s * p + c * q]).find(([x, y]) => !engel.kisi(x, y) && !trafik.kisiDegen(x, y, a));
      if (!yer) return duyur('Burada kapı açılmıyor, biraz ilerle.');
      Object.assign(a, { hiz: 0, gidis: a.yon, teker: 0, bakma: 0 });
      kisi = { ...OYUNCU, x: yer[0], y: yer[1], z: a.z, goz: a.z, yon: a.yon, bak: a.yon, hiz: 0, genlik: 0, evre: 0, kosu: 0, hava: 0, havaH: 0, poz: 0, tohum: 0.9, geri: 3, boyu: 1.7, yatis: 80 };
      if (!inBin.anlatildi) duyur(dokunmatik ? 'Koşmak için sağdaki düğme, dönmek için soldakiler. Parmağını sürükleyerek etrafa bak.' : 'W A S D ile yürü, Shift ile koş, Boşluk ile zıpla. Fareyi sürükleyerek etrafa bak. E: arabaya ya da dolmuşa bin.');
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
    Object.assign(a, { x: p[0], y: p[1], yon: y.yon, gidis: y.yon, hiz: 0, teker: 0, icinde: false });
    duyur('Arkadaşın arabanı getirdi. Küçük haritada mavi nokta.');
  }
  $('defterac').onclick = () => { defter(); $('defterac').blur(); };
  $('saat').onclick = () => { saatHedef += 3; $('saat').blur(); };
  $('bakis').onclick = () => { degistir(); $('bakis').blur(); };
  $('in').onclick = () => { inBin(); $('in').blur(); };
  $('cik').onclick = () => bitir();
  const zipla = () => { if (!kisi.hava) kisi.havaH = 3.9; };
  const bas = (k) => {
    if (gorevler?.konusuyor || ekran.defterAcik) return undefined;
    if (kisi?.dolmus) return undefined;
    if (kisi && (k === 'korna' || k === 'el')) return zipla();
    if (k === 'korna' && !basili.has(k)) { ses.korna(); trafik?.korna(a); }
    basili.add(k);
  };
  // Haritayı sürükleyerek etrafa bakma
  let surukle; // { id, x }
  const tuval = harita.getCanvasContainer();
  tuval.addEventListener('pointerdown', (e) => { if (durum.suruyor && a && !surukle) surukle = { id: e.pointerId, x: e.clientX }; });
  addEventListener('pointermove', (e) => {
    if (surukle?.id !== e.pointerId || !a) return;
    const d = (surukle.x - e.clientX) * 0.0065;
    surukle.x = e.clientX;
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
    if (tus(e)) { e.preventDefault(); bas(tus(e)); }
  });
  addEventListener('keyup', (e) => basili.delete(tus(e)));
  addEventListener('blur', () => basili.clear());
  for (const b of document.querySelectorAll('#surus [data-tus]')) {
    b.onpointerdown = (e) => { e.preventDefault(); bas(b.dataset.tus); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => basili.delete(b.dataset.tus);
    b.oncontextmenu = (e) => e.preventDefault();
  }
  return durum;
}

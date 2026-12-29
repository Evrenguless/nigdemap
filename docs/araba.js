// Arabayla gezme: sürüş, çarpışma, trafik, ses, takip kamerası ve ekrandaki düğmeler. Araçları docs/sehir.js çizer.
import { sesKur } from './ses.js';
import { Trafik } from './trafik.js';

const [BOY, EN, DINGIL] = [4.4, 1.8, 2.7]; // m
const EN_HIZLI = 25; // m/sn (90 km/sa)
const KARE = 1000;
const TUSLAR = { ArrowUp: 'gaz', w: 'gaz', ArrowDown: 'fren', s: 'fren', ArrowLeft: 'sol', a: 'sol', ArrowRight: 'sag', d: 'sag', ' ': 'el', h: 'korna' };
// Kamera: [bakılan noktaya uzaklık, eğim, bakılan nokta arabanın kaç metre önünde, araba görünsün mü]
const BAKIS = [['Arkadan', 14.5, 76, 5, true], ['İçeriden', 11.5, 83, 11.3, false], ['Yukarıdan', 52, 52, 10, true]];

/* ---- Çarpışma ---- */
class Engeller {
  constructor(o, kx, ky) {
    Object.assign(this, { yer: { o, kx, ky }, kareler: new Map(), goz: new Map() });
  }

  // Arabanın çevresindeki kareleri arka planda hazırlat
  iste(x, y, pay = 80) {
    this.isci ??= this.isciKur();
    for (const p of [-pay, pay]) for (const q of [-pay, pay]) {
      const ad = `${Math.floor((x + p) / KARE)}_${Math.floor((y + q) / KARE)}`;
      if (this.kareler.has(ad)) continue;
      this.kareler.set(ad, 'yolda');
      this.isci.postMessage({ ad, ...this.yer });
    }
  }

  hazir(x, y) { return this.kareler.get(`${Math.floor(x / KARE)}_${Math.floor(y / KARE)}`) === 'hazir'; }

  isciKur() {
    const w = new Worker(new URL('./carpisma.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      this.kareler.set(data.ad, 'hazir');
      if (data.hata) return console.warn('Çarpışma verisi yüklenemedi:', data.hata);
      data.cokgen.forEach((h, sira) => {
        let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < h.length; i += 2) { a = Math.min(a, h[i]); b = Math.min(b, h[i + 1]); c = Math.max(c, h[i]); d = Math.max(d, h[i + 1]); }
        this.koy({ h, bina: sira < data.yuksek }, a, b, c, d);
      });
      for (const [x, y, r] of data.daire) this.koy({ x, y, r }, x - r, y - r, x + r, y + r);
    };
    w.onerror = () => { for (const k of this.kareler.keys()) this.kareler.set(k, 'hazir'); };
    return w;
  }

  // 16 m'lik gözlere dağıt: her adımda yalnızca yakındakilere bakılır
  koy(e, a, b, c, d) {
    for (let i = Math.floor(a / 16); i <= Math.floor(c / 16); i++) for (let j = Math.floor(b / 16); j <= Math.floor(d / 16); j++) {
      const k = `${i},${j}`;
      if (!this.goz.has(k)) this.goz.set(k, []);
      this.goz.get(k).push(e);
    }
  }

  // Verilen yönde ilk binaya kadar olan boşluk (m, en çok `son`)
  bosluk(x, y, yon, son) {
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    for (let u = 0; u < son; u += 0.5) for (const w of [0, -0.7, 0.7]) {
      const [p, q] = [x + c * u - s * w, y + s * u + c * w];
      if (this.goz.get(`${Math.floor(p / 16)},${Math.floor(q / 16)}`)?.some((e) => e.bina && icinde(e.h, p, q))) return u;
    }
    return son;
  }

  // Araba bu duruşta bir şeye değiyor mu
  degiyor(x, y, yon) {
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    const [L, W] = [BOY / 2, EN / 2];
    const nokta = [[L, -W], [L, 0], [L, W], [0, W], [-L, W], [-L, 0], [-L, -W], [0, -W]].map(([p, q]) => [x + c * p - s * q, y + s * p + c * q]);
    const bakilan = new Set();
    for (let i = Math.floor((x - 3) / 16); i <= Math.floor((x + 3) / 16); i++) for (let j = Math.floor((y - 3) / 16); j <= Math.floor((y + 3) / 16); j++) {
      for (const e of this.goz.get(`${i},${j}`) ?? []) {
        if (bakilan.has(e)) continue;
        bakilan.add(e);
        if (e.h) {
          if (nokta.some(([p, q]) => icinde(e.h, p, q))) return true;
          for (let k = 0; k < e.h.length; k += 2) { // engelin köşesi arabanın içinde mi; uzun ince duvarın arası da yoklanır
            const n = (k + 2) % e.h.length;
            const [ax, ay, bx, by] = [e.h[k] - x, e.h[k + 1] - y, e.h[n] - x, e.h[n + 1] - y];
            if (kesiyor(ax * c + ay * s, ay * c - ax * s, bx * c + by * s, by * c - bx * s, L, W)) return true;
          }
        } else {
          const [p, q] = [(e.x - x) * c + (e.y - y) * s, (e.y - y) * c - (e.x - x) * s];
          if (Math.hypot(Math.max(Math.abs(p) - L, 0), Math.max(Math.abs(q) - W, 0)) < e.r) return true;
        }
      }
    }
    return false;
  }
}
const aci = (v) => Math.atan2(Math.sin(v), Math.cos(v));
function icinde(h, x, y) {
  let ic = false;
  for (let i = 0, j = h.length - 2; i < h.length; j = i, i += 2) {
    if ((h[i + 1] > y) !== (h[j + 1] > y) && x < ((h[j] - h[i]) * (y - h[i + 1])) / (h[j + 1] - h[i + 1]) + h[i]) ic = !ic;
  }
  return ic;
}
// Doğru parçası, ortası sıfırda olan L x W yarı ölçülü dikdörtgene giriyor mu
function kesiyor(ax, ay, bx, by, L, W) {
  let [t0, t1] = [0, 1];
  for (const [p, d, w] of [[ax, bx - ax, L], [ay, by - ay, W]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > w) return false; continue; }
    const [u, v] = [(-w - p) / d, (w - p) / d];
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * o, sinir: docs/sehir.js ile aynı. sehir(): çizim katmanları. yolAdi([boylam, enlem]): caddenin adı. bekle(): arazi ve yollar insin.
 * Döner: { basla(), bitir(), suruyor }
 */
export function arabaKur({ harita, o, sinir, sehir, bekle, yolAdi, duyur }) {
  const [kx, ky] = [111320 * Math.cos((o[1] * Math.PI) / 180), 110950];
  const metreye = ([x, y]) => [(x - o[0]) * kx, (y - o[1]) * ky];
  const [bx, by, dx, dy] = [...metreye(sinir), ...metreye(sinir.slice(2))];
  const engel = new Engeller(o, kx, ky);
  const $ = (id) => document.getElementById(id);
  const basili = new Set();
  const HAREKET = ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'boxZoom', 'keyboard'];
  let bakis = 0;
  let trafik;
  const ses = sesKur();
  const sesliydi = (() => { try { return localStorage.getItem('nigde-araba-ses') !== '0'; } catch { return true; } })();
  let onceki = 0;
  let adZamani = 0;
  let sira = 0; // her başlayışta artar: yarıda kesilen başlangıç arabayı geri getirmesin
  let a; // { x, y, z, yon, gidis, hiz, teker, egim, yatma, kamera, uzak, gorunur }
  const durum = { suruyor: false, basla, bitir, get araba() { return a; }, get trafik() { return trafik?.liste; } };

  // Bir küçük adım (en çok 1/60 sn)
  function ilerlet(dt) {
    const gaz = basili.has('gaz');
    const fren = basili.has('fren');
    if (gaz) a.hiz += (a.hiz < 0 ? 11 : 6 * (1 - a.hiz / EN_HIZLI)) * dt;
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
      if (x1 < bx + 5 || x1 > dx - 5 || y1 < by + 5 || y1 > dy - 5 || !engel.hazir(x1, y1) || (!a.icinde && engel.degiyor(x1, y1, yon + d))) return false;
      const arac = trafik?.degen(x1, y1, yon + d);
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
        if (Math.abs(onceki) > 1.2) { ses.carp(Math.abs(onceki)); a.sars = Math.min(Math.abs(onceki) * 0.006, 0.07) * Math.sign(onceki); }
      }
      if (vurulan) {
        const itme = Math.min(Math.abs(onceki) * 0.05, 0.5);
        const u = Math.atan2(vurulan.y - a.y, vurulan.x - a.x);
        if (!engel.degiyor(vurulan.x + Math.cos(u) * itme, vurulan.y + Math.sin(u) * itme, vurulan.yon)) { vurulan.x += Math.cos(u) * itme; vurulan.y += Math.sin(u) * itme; }
        Object.assign(vurulan, { hiz: 0, bekle: 2.5 });
      }
    }
    if (a.icinde) a.icinde = engel.degiyor(a.x, a.y, a.yon);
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
    yay('yana', Math.max(-0.05, Math.min(0.05, ((a.hiz * a.hiz * Math.tan(a.teker)) / DINGIL) * 0.0048)), 90);
    a.donus = (a.donus + ((basili.has('el') ? 0 : a.hiz) * dt) / 0.33) % (2 * Math.PI);
    const fren = (basili.has('fren') && a.hiz > -0.1) || basili.has('el') ? 1 : 0;
    a.fren += (fren - a.fren) * (1 - Math.exp(-dt * 25));
    if (on !== undefined && arka !== undefined) {
      a.z = (on + arka) / 2 + 0.03;
      a.yolEgimi = (on - arka) / 2.8;
    }
    a.egim = a.yolEgimi + a.salla;
    a.yatma = (sol !== undefined && sag !== undefined ? (sol - sag) / 1.6 : 0) + a.yana;
  }

  function kamera(dt) {
    const [, uzaklik, egim, onde, gorunur] = BAKIS[bakis];
    const { clientWidth: gen, clientHeight: yuk } = harita.getCanvas();
    const dik = gorunur && gen < yuk ? 1.4 : 1; // dik tutulan telefonda araba ekranı kaplamasın
    const [uzak, ileri] = [uzaklik * dik, onde * dik];
    const fark = Math.atan2(Math.sin(a.yon - a.kamera), Math.cos(a.yon - a.kamera));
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

  // Sürücünün gözünden: göz arabanın içinde kalsın diye uzaklık öndeki arazinin yüksekliğine göre seçilir
  function iceriden() {
    const yatis = Math.max(62, Math.min(83.8, 83 + (Math.atan(a.yolEgimi) * 180) / Math.PI));
    const [sn, cs] = [Math.sin((yatis * Math.PI) / 180), Math.cos((yatis * Math.PI) / 180)];
    const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
    const [gx, gy, gz] = [a.x - 0.16 * c - 0.36 * s, a.y - 0.16 * s + 0.36 * c, a.z + 1.25];
    let uzak = 10;
    for (let i = 0; i < 6; i++) {
      const z = sehir().yukseklik(gx + c * uzak * sn, gy + s * uzak * sn);
      if (z === undefined) break;
      uzak += (Math.min(30, Math.max(4.5, (gz - z) / cs)) - uzak) * 0.6;
    }
    Object.assign(a, { gorunur: false, kamera: a.yon });
    yerlestir(gx + c * uzak * sn, gy + s * uzak * sn, a.yon, yatis, uzak);
  }

  function adim(t) {
    if (!durum.suruyor || !a) return;
    const dt = Math.min(Math.max((t - onceki) / 1000, 0), 0.25);
    onceki = t;
    engel.iste(a.x, a.y, 270);
    for (let kalan = dt; kalan > 1e-4; kalan -= 1 / 60) ilerlet(Math.min(kalan, 1 / 60));
    oturt(dt);
    for (const uzak of trafik?.adim(dt, a) ?? []) ses.korna(Math.max(0.12, 1 - uzak / 60), 0.86 + Math.random() * 0.3, 0.5);
    kamera(dt);
    const gaz = basili.has('gaz') || (basili.has('fren') && a.hiz <= 0) ? 1 : 0;
    const devir = ses.adim(a.hiz, gaz, Math.max(a.kayma, a.siyrik ? 0.4 : 0), dt);
    a.kayma = a.siyrik = 0;
    sehir().araba({ ana: a, trafik: trafik?.liste ?? [], icerden: !a.gorunur, gosterge: [(Math.abs(a.hiz) * 3.6) / 120, devir / 6000], zaman: (t / 1000) % 1000 });
    $('hiz').textContent = Math.round(Math.abs(a.hiz) * 3.6);
    if (t > adZamani) {
      adZamani = t + 900;
      $('cadde').textContent = yolAdi([o[0] + a.x / kx, o[1] + a.y / ky]);
    }
    requestAnimationFrame(adim);
  }

  async function basla() {
    if (durum.suruyor) return;
    durum.suruyor = true;
    const bu = ++sira;
    a = undefined;
    document.body.classList.add('suruyor');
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
    trafik ??= new Trafik(engel, (x, y) => sehir().yukseklik(x, y), sehir().modeller, matchMedia('(pointer: coarse)').matches ? 9 : 18);
    Object.assign(trafik, { liste: [], dolu: false });
    await trafik.yukle().catch((h) => console.warn('Trafik yüklenemedi, yollar boş.', h));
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
    // Yolun sağında, boş bir yerden başla
    let yer;
    for (const ileri of [0, 6, -6, 12, -12, 18, -18, 25, -25]) for (const sag of tek ? [0, 1.7, -1.7] : [1.8, 0.9, 0, -1.8]) {
      const p = [mx + Math.cos(yon) * ileri + Math.sin(yon) * sag, my + Math.sin(yon) * ileri - Math.cos(yon) * sag];
      if (!yer && !engel.degiyor(...p, yon)) yer = p;
    }
    a = { x: (yer ?? [mx])[0], y: (yer ?? [0, my])[1], z: 0, yon, gidis: yon, hiz: 0, oncekiHiz: 0, teker: 0, donus: 0, fren: 0, kayma: 0, egim: 0, yolEgimi: 0, yatma: 0, salla: 0, sallaH: 0, yana: 0, yanaH: 0, boya: [0.09, 0.24, 0.52], kamera: yon, uzak: 30, yatis: 62, ileri: 5, kis: 0, gorunur: true, icinde: !yer };
    harita.setMaxZoom(24);
    onceki = performance.now();
    requestAnimationFrame(adim);
    duyur(matchMedia('(pointer: coarse)').matches ? 'Sağdaki düğmeler gaz ve fren, soldakiler direksiyon.' : 'Ok tuşları ya da W A S D ile sür. Boşluk: el freni, C: bakış, H: korna, Esc: in.');
  }

  function bitir(yaklas = true) {
    if (!durum.suruyor) return;
    durum.suruyor = false;
    basili.clear();
    ses.dur();
    document.body.classList.remove('suruyor');
    $('surus').hidden = true;
    yazilar(true);
    for (const k of HAREKET) harita[k].enable();
    sehir()?.araba(null);
    const merkez = a && [o[0] + a.x / kx, o[1] + a.y / ky];
    a = undefined;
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
  const degistir = () => {
    bakis = (bakis + 1) % BAKIS.length;
    $('bakis').textContent = `Bakış: ${BAKIS[bakis][0]}`;
  };
  $('bakis').onclick = () => { degistir(); $('bakis').blur(); };
  $('in').onclick = () => bitir();
  const bas = (k) => { if (k === 'korna' && !basili.has(k)) { ses.korna(); trafik?.korna(a); } basili.add(k); };
  const tus = (e) => TUSLAR[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  addEventListener('keydown', (e) => {
    if (!durum.suruyor || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return bitir();
    if (e.key.toLowerCase() === 'c' && !e.repeat) return degistir();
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

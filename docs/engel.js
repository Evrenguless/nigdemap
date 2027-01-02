// Oyunda çarpılacak şeyler: docs/carpisma.js'in çıkardığı bina, duvar, ağaç ve direkler, 16 m'lik gözlere dağıtılmış.
const [BOY, EN] = [4.4, 1.8]; // sürülen araba (m)
const KARE = 1000;

export class Engeller {
  constructor(o, kx, ky) {
    Object.assign(this, { yer: { o, kx, ky }, kareler: new Map(), goz: new Map(), bankListe: [] });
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
      for (const [x, y, yon] of data.bank ?? []) this.bankListe.push({ x, y, yon });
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

  /** Çevredeki banklar: [{ x, y, yon (oturanın baktığı yer) }] */
  banklar(x, y, R) { return this.bankListe.filter((b) => Math.hypot(b.x - x, b.y - y) < R); }

  // Yarıçapı r olan kişi burada bir şeye değiyor mu
  kisi(x, y, r = 0.28) {
    for (const e of this.goz.get(`${Math.floor(x / 16)},${Math.floor(y / 16)}`) ?? []) {
      if (!e.h) { if (Math.hypot(e.x - x, e.y - y) < e.r + r) return true; continue; }
      if (icinde(e.h, x, y)) return true;
      for (let k = 0; k < e.h.length; k += 2) {
        const n = (k + 2) % e.h.length;
        const [ax, ay, ux, uy] = [e.h[k] - x, e.h[k + 1] - y, e.h[n] - e.h[k], e.h[n + 1] - e.h[k + 1]];
        const t = Math.min(1, Math.max(0, -(ax * ux + ay * uy) / (ux * ux + uy * uy || 1)));
        if (Math.hypot(ax + t * ux, ay + t * uy) < r) return true;
      }
    }
    return false;
  }

  // Çevredeki bina tabanları (mini harita için)
  binalar(x, y, R) {
    const s = new Set();
    for (let i = Math.floor((x - R) / 16); i <= (x + R) / 16; i++) for (let j = Math.floor((y - R) / 16); j <= (y + R) / 16; j++) for (const e of this.goz.get(`${i},${j}`) ?? []) if (e.bina) s.add(e.h);
    return s;
  }

  // Araba bu duruşta bir şeye değiyor mu
  degiyor(x, y, yon, boy = BOY, en = EN) {
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    const [L, W] = [boy / 2, en / 2];
    const pay = Math.hypot(L, W) + 0.7;
    const nokta = [[L, -W], [L, 0], [L, W], [0, W], [-L, W], [-L, 0], [-L, -W], [0, -W]].map(([p, q]) => [x + c * p - s * q, y + s * p + c * q]);
    const bakilan = new Set();
    for (let i = Math.floor((x - pay) / 16); i <= Math.floor((x + pay) / 16); i++) for (let j = Math.floor((y - pay) / 16); j <= Math.floor((y + pay) / 16); j++) {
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

  /** Aracın değdiği engeller: [{ px, py, nx, ny, derin, daire }], n engelden araca. L, W: yarı boy ve yarı en; z: aracın altı (alçak engelin üstündeyse değmez) */
  temaslar(x, y, yon, L, W, z = -Infinity) {
    const [c, s] = [Math.cos(yon), Math.sin(yon)];
    const pay = Math.hypot(L, W) + 0.5;
    const bakilan = new Set();
    const son = [];
    const ekle = (p, q, n, m, derin, daire) => son.push({ px: x + c * p - s * q, py: y + s * p + c * q, nx: c * n - s * m, ny: s * n + c * m, derin, daire });
    for (let i = Math.floor((x - pay) / 16); i <= Math.floor((x + pay) / 16); i++) for (let j = Math.floor((y - pay) / 16); j <= Math.floor((y + pay) / 16); j++) {
      for (const e of this.goz.get(`${i},${j}`) ?? []) {
        if (bakilan.has(e)) continue;
        bakilan.add(e);
        if (z > e.ust || e.icinde?.(x, y)) continue; // rampanın üstünden geçiyor
        if (!e.h) {
          const [p, q] = [(e.x - x) * c + (e.y - y) * s, (e.y - y) * c - (e.x - x) * s];
          const [kp, kq] = [Math.min(L, Math.max(-L, p)), Math.min(W, Math.max(-W, q))];
          const uz = Math.hypot(p - kp, q - kq);
          if (uz >= e.r) continue;
          if (uz > 1e-4) ekle(kp, kq, (kp - p) / uz, (kq - q) / uz, e.r - uz, true);
          else if (L - Math.abs(p) < W - Math.abs(q)) ekle(p, q, -Math.sign(p) || 1, 0, L - Math.abs(p) + e.r, true); else ekle(p, q, 0, -Math.sign(q) || 1, W - Math.abs(q) + e.r, true);
          continue;
        }
        const h = e.h;
        for (let k = 0; k < h.length; k += 2) {
          const n = (k + 2) % h.length;
          const [ax, ay, bx, by] = [h[k] - x, h[k + 1] - y, h[n] - x, h[n + 1] - y];
          if (Math.min(ax, bx) > pay || Math.max(ax, bx) < -pay || Math.min(ay, by) > pay || Math.max(ay, by) < -pay) continue;
          const t = kenarTemasi(ax * c + ay * s, ay * c - ax * s, bx * c + by * s, by * c - bx * s, L, W);
          if (t) ekle(...t);
        }
      }
    }
    return son;
  }

  /** İki nokta arasında bina var mı */
  goruyor(x, y, x1, y1) { const u = Math.hypot(x1 - x, y1 - y); return this.bosluk(x, y, Math.atan2(y1 - y, x1 - x), u) >= u - 0.6; }
}
// Duvar kenarı (a-b) ile ortası sıfırdaki dikdörtgen: [p, q, n, m, derin] ya da null
function kenarTemasi(ax, ay, bx, by, L, W) {
  if (!kesiyor(ax, ay, bx, by, L, W)) return null;
  const l = Math.hypot(bx - ax, by - ay);
  if (l < 1e-6) return null;
  // Kenarın dikmesi: arabanın ortasının bulunduğu yana
  let [n, m] = [-(by - ay) / l, (bx - ax) / l];
  let d = -(ax * n + ay * m);
  if (d < 0) { n = -n; m = -m; d = -d; }
  const yari = L * Math.abs(n) + W * Math.abs(m);
  let en = [0, 0, n, m, yari - d];
  // Kenarın ucu arabaya saplanıyorsa arabanın kendi yüzü daha sığ olabilir
  for (const [e, a1, b1, w] of [[0, ax, bx, L], [1, ay, by, W]]) {
    const [alt, ust] = [Math.min(a1, b1), Math.max(a1, b1)];
    const [u, v] = [w - alt, ust + w]; // + yüzden ve - yüzden girme
    const derin = Math.min(u, v);
    if (derin < en[4] - 0.02) en = e ? [0, 0, 0, u < v ? -1 : 1, derin] : [0, 0, u < v ? -1 : 1, 0, derin];
  }
  // Değme noktası: kenarın dikdörtgen içinde kalan parçasının ortası, arabanın yüzüne itilmiş
  let [t0, t1] = [0, 1];
  for (const [p, q, w] of [[ax, bx - ax, L], [ay, by - ay, W]]) { if (Math.abs(q) < 1e-9) continue; const [u, v] = [(-w - p) / q, (w - p) / q]; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
  const t = (t0 + t1) / 2;
  en[0] = ax + (bx - ax) * t;
  en[1] = ay + (by - ay) * t;
  return en;
}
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


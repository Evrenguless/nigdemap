// Oyunun fiziği: dört tekerli araç (süspansiyon, lastik tutuşu, ağırlık aktarımı, motor ve vites), çarpışma ve devrilen eşyalar.
// Saf hesap: çizim ve tarayıcı yok. Metre, saniye, kilogram; +x ileri, +y sol, açılar radyan. Değerler gerçeğe yakın, sürüş kolay olsun diye yardımlıdır.
import { motoru } from './motor.js';

export const YERCEKIMI = 9.81;
const aci = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const sik = (v, a, b) => Math.min(b, Math.max(a, v));

// tur: docs/arabamodel.js sırası. guc W, enHizli m/sn, arkaPay: gücün arkaya giden payı, agir: ağırlık merkezinin yüksekliği (m), yay: süspansiyon frekansı (Hz)
export const FIZIK = [
  { kutle: 1250, guc: 98e3, enHizli: 37, cekis: 7.6, arkaPay: 0.72, tutus: 1.04, fren: 9.6, agir: 0.52, yay: 1.75, don: 0.6, teker: [1.38, -1.42, 0.785] },
  { kutle: 1050, guc: 104e3, enHizli: 40, cekis: 8.4, arkaPay: 0.45, tutus: 1.1, fren: 10.2, agir: 0.5, yay: 1.95, don: 0.62, teker: [1.3, -1.32, 0.775] },
  { kutle: 2300, guc: 130e3, enHizli: 33, cekis: 6, arkaPay: 0.9, tutus: 0.92, fren: 8.2, agir: 0.72, yay: 1.5, don: 0.58, teker: [1.75, -1.75, 0.865] },
  { kutle: 1400, guc: 96e3, enHizli: 35, cekis: 7, arkaPay: 0.5, tutus: 1, fren: 9.2, agir: 0.58, yay: 1.65, don: 0.6, teker: [1.42, -1.36, 0.785] },
  { kutle: 5600, guc: 190e3, enHizli: 24, cekis: 4.4, arkaPay: 1, tutus: 0.86, fren: 7.2, agir: 0.95, yay: 1.35, don: 0.68, teker: [2.15, -1.75, 0.95] },
  { kutle: 1620, guc: 305e3, enHizli: 62, cekis: 11.2, arkaPay: 0.72, tutus: 1.22, fren: 11.8, agir: 0.45, yay: 2.05, don: 0.6, teker: [1.44, -1.4, 0.83], vites: [0.2, 0.32, 0.46, 0.63, 0.83, 1.2], destek: 1 },
];
const VITES = [0.24, 0.4, 0.58, 0.8, 1.22]; // her vitesin en yüksek hızı, aracın en yüksek hızına oranla; son vites uzundur, devri düşürür
const KOSE = [[0, 1], [0, -1], [1, 1], [1, -1]]; // [ön 0 arka 1, sol 1 sağ -1]
const ADIM = 1 / 120;

/** Sürülebilen araç. Dışarıya: x, y, z, yon, hiz (ileri, m/sn), teker, egim, yatma, tekZ, donus, kayma (0-1), yanal (m/sn²), devir, havada */
export class Arac {
  constructor(tur = 0, { boy, en } = { boy: 4.4, en: 1.8 }, ayar = {}) {
    Object.assign(this, { x: 0, y: 0, z: 0, yon: 0, vx: 0, vy: 0, vz: 0, w: 0, teker: 0, egim: 0, yatma: 0, egimH: 0, yatmaH: 0, yolEgimi: 0, donus: 0, devir: 850, vites: 1, vitesAra: 0, istek: 0, kayma: 0, patinaj: 0, yanal: 0, boyuna: 0, havada: false, havaSuresi: 0, drift: 0, hasar: 0, hOnce: null, tekZ: [0, 0, 0, 0], kaygan: 1 });
    this.turKur(tur, { boy, en }, ayar);
  }

  /** ayar: { motor, lastik, fren } geliştirme basamakları (0-3) */
  turKur(tur, { boy, en }, { motor = 0, lastik = 0, fren = 0 } = {}) {
    const f = FIZIK[tur] ?? FIZIK[0];
    Object.assign(this, { tur, f: { ...f, guc: f.guc * (1 + motor * 0.16), cekis: f.cekis * (1 + motor * 0.07), enHizli: f.enHizli * (1 + motor * 0.055), tutus: f.tutus * (1 + lastik * 0.06), fren: f.fren * (1 + fren * 0.1) }, L: boy / 2, W: en / 2, hOnce: null });
    const [on, arka, yan] = f.teker;
    this.tk = KOSE.map(([a, y]) => [a ? arka : on, y * yan]);
    this.dingil = on - arka;
    this.Iz = f.kutle * ((boy * boy + en * en) / 12) * 0.92;
    const k = (2 * Math.PI * f.yay) ** 2 * (f.kutle / 4);
    this.suspan = { k, d: 2 * 0.42 * Math.sqrt(k * (f.kutle / 4)) };
    this.Iy = f.kutle * 1.5 * (boy / 4.4) ** 2;
    this.Ix = f.kutle * 0.42 * (en / 1.8) ** 2;
    // Durağan yük: ağırlık merkezi sıfırda
    this.yuk = KOSE.map(([a]) => (f.kutle * YERCEKIMI * (a ? on : -arka)) / this.dingil / 2);
    this.surtunme = f.guc / f.enHizli ** 3; // en yüksek hızda motorun gücüne eşit
  }

  get kutle() { return this.f.kutle; }
  /** İleri hız; yazınca yana kayma sıfırlanır */
  get hiz() { return this.vx * Math.cos(this.yon) + this.vy * Math.sin(this.yon); }
  set hiz(v) { this.vx = Math.cos(this.yon) * v; this.vy = Math.sin(this.yon) * v; this.w = 0; }
  get surat() { return Math.hypot(this.vx, this.vy); }
  /** Gidiş yönüyle burun arasındaki açı */
  get savrulma() { return this.surat > 2 ? aci(Math.atan2(this.vy, this.vx) - this.yon) : 0; }

  /** Yer değiştirince süspansiyonu yere oturt */
  oturt(zemin) {
    const h = this.zeminler(zemin);
    if (!h) return;
    const [a, b, c, d] = h;
    Object.assign(this, { z: (a + b + c + d) / 4 - ((a + b - c - d) / 2 / this.dingil) * ((this.tk[0][0] + this.tk[2][0]) / 2), egim: (a + b - c - d) / 2 / this.dingil, yatma: (a + c - b - d) / 2 / (2 * this.tk[0][1]), vz: 0, egimH: 0, yatmaH: 0, w: 0, hOnce: h, tekZ: [...h], havada: false });
    this.yolEgimi = this.egim;
  }

  zeminler(zemin) {
    const [c, s] = [Math.cos(this.yon), Math.sin(this.yon)];
    const h = this.tk.map(([p, q]) => zemin(this.x + c * p - s * q, this.y + s * p + c * q, this.z));
    return h.some((v) => v === undefined) ? null : h;
  }

  /** g: { gaz 0-1, fren 0-1, don -1..1 (sol +), el, nitro }; zemin(x, y, z): yerin yüksekliği */
  adim(sure, g, zemin) {
    for (let kalan = sure; kalan > 1e-5; kalan -= ADIM) this.kucuk(Math.min(kalan, ADIM), g, zemin);
  }

  kucuk(dt, g, zemin) {
    const { f, tk, yuk } = this;
    const m = f.kutle;
    const [c, s] = [Math.cos(this.yon), Math.sin(this.yon)];
    const u = this.vx * c + this.vy * s;
    const v = this.vy * c - this.vx * s;
    const surat = Math.hypot(u, v);

    /* Süspansiyon: her köşenin yere göre çökmesi yükü verir */
    let h = this.zeminler(zemin) ?? this.hOnce ?? [this.z, this.z, this.z, this.z]; // arazi inmediyse düz say
    if (Math.abs((h[0] + h[1] + h[2] + h[3]) / 4 - this.z) > 3 && !this.havada) { this.oturt(zemin); h = this.hOnce ?? h; }
    const yukler = [0, 0, 0, 0];
    let [Fz, Mp, Mr, basan] = [0, 0, 0, 0];
    if (h) {
      const once = this.hOnce ?? h;
      for (let i = 0; i < 4; i++) {
        const [p, q] = tk[i];
        const kose = this.z + p * this.egim + q * this.yatma;
        const koseH = this.vz + p * this.egimH + q * this.yatmaH;
        const cokme = h[i] - kose;
        const yerH = sik((h[i] - once[i]) / dt, -14, 14);
        let F = yuk[i] + this.suspan.k * cokme + this.suspan.d * (yerH - koseH);
        if (cokme > 0.1) F += this.suspan.k * 7 * (cokme - 0.1); // takoz
        if (cokme < -0.16) F = 0; // teker boşta
        F = sik(F, 0, m * YERCEKIMI * 2.2);
        yukler[i] = F;
        if (F > 0) basan++;
        Fz += F; Mp += F * p; Mr += F * q;
        this.tekZ[i] = Math.max(h[i], kose - 0.16);
      }
      this.hOnce = h;
      this.yolEgimi = (h[0] + h[1] - h[2] - h[3]) / 2 / this.dingil;
    }
    const havada = h ? basan === 0 : false;
    this.havaSuresi = havada ? this.havaSuresi + dt : 0;
    this.havada = havada;

    /* Motor ve vites */
    const geri = g.fren > 0 && u < 0.6 && !g.gaz && !g.dur; // dur: yalnızca fren, geri vites yok
    const gaz = geri ? g.fren : u < -0.6 || g.dur ? 0 : g.gaz;
    const fren = g.dur ? 1 : geri ? 0 : u < -0.6 && g.gaz ? g.gaz : g.fren;
    const oran = Math.abs(u) / f.enHizli;
    // Otomatik vites: az gazda erken, uzun süre tam gazda ve nitroda geç büyütür
    const [V, mo] = [f.vites ?? VITES, motoru(this.tur)];
    const acele = g.nitro && gaz ? 1 : gaz * 0.8;
    this.istek += (acele - this.istek) * (1 - Math.exp(-dt / (acele > this.istek ? 1.3 : 0.6)));
    const buyut = 0.42 + 0.46 * this.istek;
    if (this.vitesAra > 0) this.vitesAra -= dt;
    else if (this.vites < V.length && oran > V[this.vites - 1] * buyut && !this.kaymaCok) { this.vites++; this.vitesAra = 0.2; }
    else if (this.vites > 1 && oran < V[this.vites - 2] * (buyut - 0.17)) this.vites--;
    const devirOran = sik(oran / V[this.vites - 1] + this.patinaj * 0.14, 0, 1.03);
    // Kalkışta debriyaj kaçırır, havada tekerler boşa döner
    const kavrama = gaz && this.vites === 1 ? mo.rolanti + (mo.enCok * 0.34 - mo.rolanti) * gaz * (0.5 + 0.5 * this.istek) : mo.rolanti;
    const hedefDevir = havada && gaz ? mo.enCok * 0.85 : Math.max(kavrama, mo.enCok * devirOran);
    this.devir += (hedefDevir - this.devir) * (1 - Math.exp(-dt * (this.vitesAra > 0 ? 14 : hedefDevir > this.devir ? 7 : 5)));
    const tork = 0.74 + 0.26 * Math.sin(Math.PI * sik(0.12 + devirOran * 0.8, 0, 1)); // düşük ve yüksek devirde zayıflar
    const saglam = 1 - Math.max(0, this.hasar - 40) * 0.006; // ağır hasarda güç düşer
    let Fm = 0;
    if (gaz) {
      const nitro = g.nitro && !geri ? 1.65 : 1;
      Fm = Math.min(m * f.cekis * (nitro > 1 ? 1.3 : 1), (f.guc * nitro) / Math.max(Math.abs(u), 3)) * gaz * tork * saglam * (this.vitesAra > 0 ? 0.35 : 1);
      if (geri) Fm = u < -7 ? 0 : -m * 3.2 * gaz;
    }

    /* Direksiyon: hızda daha az döner; savrulurken burnu gidiş yönüne çevirmeye yardım eder */
    const tut = f.tutus * this.kaygan;
    const beta = surat > 3 && u > 0 ? Math.atan2(v, u) : 0;
    const enCok = Math.min(f.don, Math.atan((this.dingil * tut * YERCEKIMI * 1.08) / Math.max(u * u, 1)) + 0.085);
    this.drift = Math.max(0, this.drift - dt);
    if (g.el && u > 5) this.drift = 0.55;
    else if (this.drift > 0 && Math.abs(beta) > 0.17 && gaz > 0.3) this.drift = 0.55; // gazla sürdürülür
    const drifte = this.drift > 0 && Math.abs(beta) > 0.1;
    const hedef = sik(g.don * enCok + (drifte ? beta * 0.82 : beta * 0.35), -f.don, f.don);
    const hizi = (Math.abs(hedef) < Math.abs(this.teker) || hedef * this.teker < 0 ? 5.2 : 3.4) / (1 + Math.max(u, 0) * 0.018);
    this.teker += sik(hedef - this.teker, -hizi * dt, hizi * dt);

    /* Lastikler */
    const [cd, sd] = [Math.cos(this.teker), Math.sin(this.teker)];
    let [Fx, Fy, Mz, kayma, patinaj] = [0, 0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const N = yukler[i];
      if (N <= 0) continue;
      const [p, q] = tk[i];
      const on = i < 2;
      const [wu, wv] = [u - this.w * q, v + this.w * p];
      const [bo, en] = on ? [wu * cd + wv * sd, wv * cd - wu * sd] : [wu, wv];
      const D = tut * N * (1.05 - 0.05 * (N / yuk[i])) * (on ? 1.02 : 1);
      // Boyuna: motor, fren, el freni, yuvarlanma
      const yon = Math.sign(bo);
      const durdur = (Math.abs(bo) * N) / YERCEKIMI / dt; // bir adımda durduracak kuvvetten fazlası geri iter
      const direnc = (fren ? fren * m * f.fren * (on ? 0.31 : 0.19) : 0) + (gaz ? 0 : m * (0.22 + Math.abs(u) * 0.014)); // fren ve motor freni
      let it = (Fm * (on ? 1 - f.arkaPay : f.arkaPay)) / 2;
      // Çekiş desteği: virajda gücü kısar, el freniyle savrulurken karışmaz
      if (f.destek && !this.drift) { const s = D * (0.9 - 0.42 * Math.min(1, Math.abs(g.don) * sik(u / 9, 0, 1))); it = sik(it, -s, s); }
      const istek = it - yon * Math.min(direnc, durdur);
      let yanPay = 1;
      const kilit = g.el && !on;
      let b = istek;
      if (kilit) { b = -yon * Math.min(D * 0.5, durdur); yanPay = 0.42; } else if (Math.abs(istek) > D * 0.97) { b = Math.sign(istek) * D * 0.93; if (gaz) patinaj = Math.max(patinaj, Math.min(1, Math.abs(istek) / D - 0.9)); else if (fren) kayma = Math.max(kayma, 0.45); }
      yanPay *= Math.sqrt(Math.max(0.16, 1 - (b / D) ** 2));
      // Yanal: kayma açısıyla artar, tepeden sonra azalır
      const alfa = Math.atan2(en, Math.max(Math.abs(bo), 1.2));
      let y = -D * Math.sin(1.42 * Math.atan(10.5 * alfa)) * yanPay;
      const tepe = (Math.abs(en) * N) / YERCEKIMI / dt * 0.85;
      y = sik(y, -tepe, tepe);
      if (surat > 3) kayma = Math.max(kayma, sik((Math.abs(alfa) - 0.14) * 3, 0, 1) * sik(N / yuk[i], 0, 1), kilit ? 0.6 : 0);
      const [fx, fy] = on ? [b * cd - y * sd, b * sd + y * cd] : [b, y];
      Fx += fx; Fy += fy; Mz += p * fy - q * fx;
    }
    const yerde = basan / 4;
    // Denge yardımı: el freni çekilmedikçe burun direksiyonun istediği kadar döner
    if (yerde && u > 3) {
      const istenen = sik((u * Math.tan(g.don * enCok)) / this.dingil, -(tut * YERCEKIMI) / u, (tut * YERCEKIMI) / u);
      if (!drifte) Mz += this.Iz * (this.drift > 0 ? 0.5 : 4.2) * (istenen - this.w) * yerde;
      else { // savrulma açısını direksiyon belirler: tam kırınca 40 derece dolayı, bırakınca toparlar
        const fark = sik(beta + g.don * 0.68, -0.8, 0.8);
        Mz += this.Iz * (13 * fark - 5 * (this.w - this.yanal / u)) * yerde;
      }
    }
    this.kaymaCok = patinaj > 0.25;
    this.patinaj += (patinaj - this.patinaj) * (1 - Math.exp(-dt * 12));
    this.kayma += (Math.max(kayma, patinaj * 0.8) * (yerde ? 1 : 0) - this.kayma) * (1 - Math.exp(-dt * 18));
    const hava = -this.surtunme * surat;
    Fx += hava * u; Fy += hava * v;
    const [ax, ay] = [Fx / m, Fy / m];
    // Yokuş
    let [ex, ey] = [0, 0];
    if (h && yerde) { ex = -YERCEKIMI * this.yolEgimi * yerde; ey = (-YERCEKIMI * yerde * (h[0] + h[2] - h[1] - h[3])) / (4 * tk[0][1]); }
    this.vx += ((ax + ex) * c - (ay + ey) * s) * dt;
    this.vy += ((ax + ex) * s + (ay + ey) * c) * dt;
    this.w = sik(this.w + (Mz / this.Iz) * dt, -4.5, 4.5);
    if (havada) this.w *= 1 - dt * 0.3;
    // Dururken el freni gibi: yokuşta kaymaz
    if (yerde && surat < 0.45 && !gaz) { const k = Math.exp(-dt * 30); this.vx *= k; this.vy *= k; this.w *= k; }
    this.boyuna += (ax - this.boyuna) * (1 - Math.exp(-dt * 20));
    this.yanal += (ay - this.yanal) * (1 - Math.exp(-dt * 20));

    /* Gövde: düşey, öne arkaya ve yana yaylanma */
    if (h) {
      this.vz += (Fz / m - YERCEKIMI) * dt;
      this.egimH += ((Mp + (m * ax * f.agir) * 0.8) / this.Iy) * dt;
      this.yatmaH += ((Mr + (m * ay * f.agir) * 0.55) / this.Ix) * dt;
      if (havada) { // havada burun uçuş çizgisini izler
        this.egimH += ((sik(this.vz / Math.max(surat, 6), -0.5, 0.4) * 0.6 - this.egim) * 9 - this.egimH * 4) * dt;
        this.yatmaH += (-this.yatma * 6 - this.yatmaH * 3) * dt;
      }
      this.z += this.vz * dt;
      this.egim = sik(this.egim + this.egimH * dt, -0.75, 0.75);
      this.yatma = sik(this.yatma + this.yatmaH * dt, -0.5, 0.5);
      const enAlt = (h[0] + h[1] + h[2] + h[3]) / 4 - 0.17;
      if (this.z < enAlt) { this.z = enAlt; if (this.vz < 0) this.vz *= -0.1; }
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.yon = aci(this.yon + this.w * dt);
    this.donus = (this.donus + ((g.el && !havada ? 0 : u + this.patinaj * 9) * dt) / 0.33) % (2 * Math.PI);
  }

  /** (px, py)'ye n yönünde darbe; döner: darbenin hız karşılığı (m/sn) */
  it(px, py, jx, jy) {
    this.vx += jx / this.kutle;
    this.vy += jy / this.kutle;
    this.w = sik(this.w + ((px - this.x) * jy - (py - this.y) * jx) / this.Iz, -6, 6);
  }

  noktaHizi(px, py) { return [this.vx - this.w * (py - this.y), this.vy + this.w * (px - this.x)]; }
}

/** İki cisim ya da duvar: n, b'den a'ya doğru. b yoksa duvar. Döner: çarpma hızı (m/sn) */
export function carpistir(a, b, { px, py, nx, ny, derin }, esneklik = 0.16, surtunme = 0.34) {
  const [ta, tb] = [1 / a.kutle, b ? 1 / b.kutle : 0];
  const pay = derin * 0.85;
  const top = ta + tb;
  a.x += (nx * pay * ta) / top; a.y += (ny * pay * ta) / top;
  if (b) { b.x -= (nx * pay * tb) / top; b.y -= (ny * pay * tb) / top; }
  const [ax, ay] = a.noktaHizi(px, py);
  const [bx, by] = b ? b.noktaHizi(px, py) : [0, 0];
  const [gx, gy] = [ax - bx, ay - by];
  const vn = gx * nx + gy * ny;
  if (vn >= 0) return 0;
  const ters = (x, y) => { const k = (c) => { const r = (px - c.x) * y - (py - c.y) * x; return (r * r) / c.Iz; }; return top + k(a) + (b ? k(b) : 0); };
  const j = (-(1 + (vn < -1.5 ? esneklik : 0)) * vn) / ters(nx, ny);
  const vt = gx * -ny + gy * nx;
  const jt = sik(-vt / ters(-ny, nx), -surtunme * j, surtunme * j);
  const [ix, iy] = [nx * j - ny * jt, ny * j + nx * jt];
  a.it(px, py, ix, iy);
  b?.it(px, py, -ix, -iy);
  return -vn;
}

// Dikdörtgenin köşeleri
const koseler = (a) => { const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)]; return [[a.L, a.W], [a.L, -a.W], [-a.L, -a.W], [-a.L, a.W]].map(([p, q]) => [a.x + c * p - s * q, a.y + s * p + c * q]); };
/** İki aracın teması ya da null; n: b'den a'ya. a, b: { x, y, yon, L, W } */
export function aracTemasi(a, b) {
  const [dx, dy] = [a.x - b.x, a.y - b.y];
  const R = Math.hypot(a.L, a.W) + Math.hypot(b.L, b.W);
  if (dx * dx + dy * dy > R * R) return null;
  const [A, B] = [koseler(a), koseler(b)];
  let en = Infinity;
  let n;
  for (const yon of [a.yon, a.yon + Math.PI / 2, b.yon, b.yon + Math.PI / 2]) {
    const [nx, ny] = [Math.cos(yon), Math.sin(yon)];
    const iz = (K) => { let [l, h] = [Infinity, -Infinity]; for (const [x, y] of K) { const t = x * nx + y * ny; l = Math.min(l, t); h = Math.max(h, t); } return [l, h]; };
    const [[a0, a1], [b0, b1]] = [iz(A), iz(B)];
    const d = Math.min(a1 - b0, b1 - a0);
    if (d <= 0) return null;
    if (d < en) { en = d; n = dx * nx + dy * ny >= 0 ? [nx, ny] : [-nx, -ny]; }
  }
  // Değme noktası: birbirinin içindeki köşelerin ortası
  const ic = (k, b2) => { const [c, s] = [Math.cos(b2.yon), Math.sin(b2.yon)]; const [p, q] = [k[0] - b2.x, k[1] - b2.y]; return Math.abs(p * c + q * s) <= b2.L + 0.03 && Math.abs(q * c - p * s) <= b2.W + 0.03; };
  const N = [...A.filter((k) => ic(k, b)), ...B.filter((k) => ic(k, a))];
  if (!N.length) N.push([(a.x + b.x) / 2, (a.y + b.y) / 2]);
  return { px: N.reduce((t, k) => t + k[0], 0) / N.length, py: N.reduce((t, k) => t + k[1], 0) / N.length, nx: n[0], ny: n[1], derin: en };
}

/* ---- Devrilen, yuvarlanan eşyalar: gerçek üç boyutlu dönüş ---- */
// kutle kg; yari: kutu ölçüsünün yarısı; nokta: yere değebilen köşeler (ağırlık merkezinden), taban: merkezin yerden yüksekliği
const kutuNokta = (x, y, z) => [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [i * x, j * y, k * z])));
const halka = (r, z, n) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n), z]);
export const KATILAR = {
  duba: { kutle: 4, r: 0.26, taban: 0.2, yari: [0.2, 0.2, 0.3], nokta: [...[[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]].map(([x, y]) => [x, y, -0.2]), [0, 0, 0.55]] },
  varil: { kutle: 22, r: 0.36, taban: 0.45, yari: [0.3, 0.3, 0.45], nokta: [...halka(0.3, -0.45, 8), ...halka(0.3, 0.45, 8)] },
  koli: { kutle: 7, r: 0.34, taban: 0.25, yari: [0.3, 0.25, 0.25], nokta: kutuNokta(0.3, 0.25, 0.25) },
  copkutusu: { kutle: 55, r: 0.6, taban: 0.6, yari: [0.42, 0.6, 0.6], nokta: kutuNokta(0.42, 0.6, 0.6) },
  sandalye: { kutle: 5, r: 0.34, taban: 0.42, yari: [0.24, 0.24, 0.42], nokta: kutuNokta(0.24, 0.24, 0.42) },
  masacik: { kutle: 14, r: 0.5, taban: 0.37, yari: [0.45, 0.45, 0.37], nokta: [...halka(0.45, 0.37, 8), ...halka(0.28, -0.37, 4)] },
  bariyer: { kutle: 16, r: 0.6, taban: 0.5, yari: [0.1, 0.75, 0.5], nokta: kutuNokta(0.18, 0.75, 0.5) },
  kasacik: { kutle: 9, r: 0.34, taban: 0.16, yari: [0.3, 0.2, 0.16], nokta: kutuNokta(0.3, 0.2, 0.16) },
};
const don = ([x, y, z, w], [a, b, c]) => { // dördeyle döndür
  const [tx, ty, tz] = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)];
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
export class Kati {
  constructor(ad, x, y, z, yon = 0) {
    const o = KATILAR[ad];
    Object.assign(this, { ad, o, p: [x, y, z + o.taban], q: [0, 0, Math.sin(yon / 2), Math.cos(yon / 2)], v: [0, 0, 0], w: [0, 0, 0], uyku: true, durgun: 0, yas: 0 });
    const [a, b, c] = o.yari.map((h) => (2 * h) ** 2);
    this.ters = [12 / (o.kutle * (b + c)), 12 / (o.kutle * (a + c)), 12 / (o.kutle * (a + b))];
  }

  // Dünya ekseninde açısal darbenin etkisi
  dondur(t) { const [x, y, z, w] = this.q; const g = don([-x, -y, -z, w], t); return don(this.q, [g[0] * this.ters[0], g[1] * this.ters[1], g[2] * this.ters[2]]); }

  darbe(r, j) {
    const k = 1 / this.o.kutle;
    for (let i = 0; i < 3; i++) this.v[i] += j[i] * k;
    const d = this.dondur([r[1] * j[2] - r[2] * j[1], r[2] * j[0] - r[0] * j[2], r[0] * j[1] - r[1] * j[0]]);
    for (let i = 0; i < 3; i++) this.w[i] = sik(this.w[i] + d[i], -16, 16);
    this.uyku = false;
    this.durgun = 0;
  }

  /** zemin(x, y); duvar(x, y, r): [nx, ny, derin] ya da null */
  adim(dt, zemin, duvar) {
    if (this.uyku) return;
    this.yas += dt;
    const { p, v, w, o } = this;
    v[2] -= YERCEKIMI * dt;
    const g = zemin(p[0], p[1]);
    if (g === undefined) { this.uyku = true; return; }
    const [gx, gy] = [((zemin(p[0] + 0.5, p[1]) ?? g) - g) * 2, ((zemin(p[0], p[1] + 0.5) ?? g) - g) * 2];
    const nb = Math.hypot(gx, gy, 1);
    const n = [-gx / nb, -gy / nb, 1 / nb];
    let degen = 0;
    if (p[2] - g < o.r * 2.2) {
      let derin = 0;
      for (const k of o.nokta) {
        const r = don(this.q, k);
        const d = (p[2] + r[2] - g - gx * r[0] - gy * r[1]) * n[2];
        if (d >= 0) continue;
        degen++;
        derin = Math.max(derin, -d);
        const h = [v[0] + w[1] * r[2] - w[2] * r[1], v[1] + w[2] * r[0] - w[0] * r[2], v[2] + w[0] * r[1] - w[1] * r[0]];
        const hn = h[0] * n[0] + h[1] * n[1] + h[2] * n[2];
        if (hn >= 0) continue;
        const kutle = (e) => { const t = this.dondur([r[1] * e[2] - r[2] * e[1], r[2] * e[0] - r[0] * e[2], r[0] * e[1] - r[1] * e[0]]); return 1 / o.kutle + (t[1] * r[2] - t[2] * r[1]) * e[0] + (t[2] * r[0] - t[0] * r[2]) * e[1] + (t[0] * r[1] - t[1] * r[0]) * e[2]; };
        const j = (-(1 + (hn < -1 ? 0.28 : 0)) * hn) / kutle(n);
        const t = h.map((e, i) => e - hn * n[i]);
        const tb = Math.hypot(...t);
        const it = n.map((e) => e * j);
        if (tb > 1e-3) { const e = t.map((q) => q / tb); const js = Math.min(tb / kutle(e), 0.55 * j); for (let i = 0; i < 3; i++) it[i] -= e[i] * js; }
        const durgun = this.durgun;
        this.darbe(r, it);
        this.durgun = durgun;
      }
      if (derin > 0.004) p[2] += (derin - 0.004) * 0.6;
    }
    if (Math.hypot(v[0], v[1]) > 0.6) {
      const t = duvar?.(p[0], p[1], o.r * 0.8);
      if (t) { const vn = v[0] * t[0] + v[1] * t[1]; p[0] += t[0] * t[2]; p[1] += t[1] * t[2]; if (vn < 0) { v[0] -= 1.35 * vn * t[0]; v[1] -= 1.35 * vn * t[1]; w[2] += vn * 0.6; } }
    }
    const sonum = Math.exp(-dt * (degen ? 2.4 : 0.15));
    const yav = degen ? Math.exp(-dt * 0.9) : 1;
    v[0] *= yav; v[1] *= yav;
    for (let i = 0; i < 3; i++) { p[i] += v[i] * dt; w[i] *= sonum; }
    const [x, y, z, q] = this.q;
    const y2 = [x + 0.5 * dt * (w[0] * q + w[1] * z - w[2] * y), y + 0.5 * dt * (w[1] * q + w[2] * x - w[0] * z), z + 0.5 * dt * (w[2] * q + w[0] * y - w[1] * x), q - 0.5 * dt * (w[0] * x + w[1] * y + w[2] * z)];
    const b = Math.hypot(...y2);
    this.q = y2.map((e) => e / b);
    this.durgun = degen && Math.hypot(...v) < 0.35 && Math.hypot(...w) < 0.6 ? this.durgun + dt : 0;
    if (this.durgun > 0.45) { this.uyku = true; v.fill(0); w.fill(0); }
  }

  /** Aracın kutusuna değdiyse savrulur; döner: çarpma hızı */
  aracla(a) {
    const [dx, dy] = [this.p[0] - a.x, this.p[1] - a.y];
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5 || this.p[2] - a.z > 2 + this.o.r || this.p[2] + this.o.r < a.z) return 0;
    const [c, s] = [Math.cos(a.yon), Math.sin(a.yon)];
    const [p, q] = [dx * c + dy * s, dy * c - dx * s];
    const [kp, kq] = [sik(p, -a.L, a.L), sik(q, -a.W, a.W)];
    let [np, nq] = [p - kp, q - kq];
    let uz = Math.hypot(np, nq);
    let derin = this.o.r - uz;
    if (derin <= 0) return 0;
    if (uz < 1e-4) { const [ep, eq] = [a.L - Math.abs(p), a.W - Math.abs(q)]; [np, nq, uz] = ep < eq ? [Math.sign(p) || 1, 0, 1] : [0, Math.sign(q) || 1, 1]; derin = Math.min(ep, eq) + this.o.r; }
    np /= uz; nq /= uz;
    const [nx, ny] = [np * c - nq * s, np * s + nq * c];
    this.p[0] += nx * derin; this.p[1] += ny * derin;
    const [hx, hy] = a.noktaHizi(this.p[0], this.p[1]);
    const vn = (this.v[0] - hx) * nx + (this.v[1] - hy) * ny;
    if (vn >= 0) return 0;
    const j = (-1.12 * vn) / (1 / this.o.kutle + 1 / a.kutle);
    a.it(a.x + (this.p[0] - a.x) * 0.5, a.y + (this.p[1] - a.y) * 0.5, -nx * j, -ny * j);
    // Tampon eşyanın alt yarısına vurur: eşya öne fırlarken geriye takla atar
    const r = [-nx * this.o.r * 0.8, -ny * this.o.r * 0.8, -this.o.taban * 0.35];
    const yan = (Math.random() - 0.5) * 0.9 * j; // tam ortadan da vurulsa yana savrulur
    this.darbe(r, [nx * j - ny * yan, ny * j + nx * yan, j * sik(0.1 - vn * 0.012, 0.1, 0.4)]);
    return -vn;
  }

  /** Çizim için 3x3 dönüş (sütun sırası) */
  get matris() { return [...don(this.q, [1, 0, 0]), ...don(this.q, [0, 1, 0]), ...don(this.q, [0, 0, 1])]; }
}

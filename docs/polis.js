// Polis kovalamacası: suçlar birikince yıldız gelir, polis arabaları gerçek fizikle peşine düşer. Görüşten çıkınca unutulursun; durdurulursan ceza ödersin. Oyun için uydurulmuştur.
import { Surucu, surusYolu } from './dunya.js';

const BEYAZ = [0.88, 0.89, 0.9];
const KACIS = 9; // sn: görüşten uzak kalınca
export class Polis {
  /** dis: { ag, dunya, engel, duyur, ses, kayit, ceza(₺), odul(₺, puan), say, serbestMi() } */
  constructor(dis, enCok = 3) { Object.assign(this, dis, { enCok, suc: 0, yildiz: 0, arabalar: [], kayip: 0, tutma: 0, ara: 0, t: 0, yanan: 0 }); }

  get acik() { return this.yildiz > 0; }

  birak() { for (const v of this.arabalar) Object.assign(v, { kalici: false, surucu: null, hedef: false, polis: false, durgun: 0 }); this.arabalar = []; Object.assign(this, { gordu: false, suc: 0, yildiz: 0, kayip: 0, tutma: 0 }); }

  /** n: 0-1 arası suç payı; 1 bir yıldız eder */
  sucla(n, neden) {
    if (!this.serbestMi() || this.kayit.polis === false) return;
    const once = this.yildiz;
    this.suc = Math.min(3.3, this.suc + n);
    this.yildiz = Math.max(once, Math.min(3, Math.floor(this.suc)));
    if (this.yildiz > once) { this.kayip = 0; this.ses.olmadi(); this.duyur(once ? 'Takviye geliyor!' : `${neden} Polis peşinde: gözden kaybol.`); this.ara = once ? 0 : 1.2; }
  }

  // Arkadaki ya da yandaki bir yoldan, görünmeyen yerde çıkar
  cikar(a) {
    const { ag } = this;
    for (let i = 0; i < 14; i++) { // yol aramak pahalı: bulunca durur
      const [yon, r] = [a.yon + Math.PI + (Math.random() - 0.5) * 3.4, 75 + Math.random() * 55];
      const q = ag.enYakin(a.x + Math.cos(yon) * r, a.y + Math.sin(yon) * r, 0, false);
      if (!q || Math.hypot(q.x - a.x, q.y - a.y) < 50 || !this.engel.hazir(q.x, q.y) || ag.yukseklik(q.x, q.y) === undefined) continue;
      const yol = surusYolu(ag, [q.x, q.y], [a.x, a.y]);
      if (!yol || yol.length < 2) continue;
      const uzun = yol.reduce((t, p, n) => (n ? t + Math.hypot(p[0] - yol[n - 1][0], p[1] - yol[n - 1][1]) : 0), 0);
      if (uzun > (i < 9 ? 1.7 : 2.6) * Math.hypot(q.x - a.x, q.y - a.y)) continue; // dolanıp gelecekse olmaz
      const [x, y] = yol[0];
      const d = Math.atan2(yol[1][1] - y, yol[1][0] - x);
      if (ag.liste.some((v) => Math.hypot(v.x - x, v.y - y) < 9) || this.engel.degiyor(x, y, d)) continue;
      const v = { no: `polis${this.t}`, tur: 0, x, y, z: ag.yukseklik(x, y), yon: d, hiz: 9, teker: 0, donus: 0, egim: 0, yatma: 0, fren: 0, sinyal: 0, bekle: 0, takili: 0, inat: 0, boya: BEYAZ, kir: 0.1, tohum: 0.9, huy: 1, kalici: true, polis: true, hedef: true };
      ag.liste.push(v);
      const s = new Surucu({ usta: 0.75 + this.yildiz * 0.08, enHizli: 24 + this.yildiz * 3 });
      s.hedefArac = this.dunya.ana;
      s.yolVer(yol);
      this.dunya.fizikVer(v, s);
      v.fiz.f.guc *= 1.15 + this.yildiz * 0.1;
      v.yolZamani = 1.5;
      this.arabalar.push(v);
      return true;
    }
    return false;
  }

  adim(dt, a, yuruyor) {
    this.t += dt;
    this.yanan = Math.floor(this.t * 5) % 2;
    if (!this.yildiz) { this.suc = Math.max(0, this.suc - dt * 0.012); return; }
    if (!this.serbestMi()) { this.birak(); return; }
    this.ara -= dt;
    if (this.arabalar.length < Math.min(this.yildiz, this.enCok) && this.ara <= 0) this.ara = this.cikar(a) ? 4 : 0.6;
    let enYakin = Infinity;
    let goren = false;
    for (const v of this.arabalar) {
      const uzak = Math.hypot(v.x - a.x, v.y - a.y);
      enYakin = Math.min(enYakin, uzak);
      const gorur = uzak < 95 && this.engel.goruyor(v.x, v.y, a.x, a.y);
      if (gorur || uzak < 22) goren = true;
      v.kor = gorur || uzak < 45 ? 0 : (v.kor ?? 0) + dt;
      if (!v.surucu || !v.fiz) continue;
      v.yolZamani -= dt;
      if (gorur && uzak < 42 && !(v.surucu.takili > 0.6)) { // doğrudan üstüne: gideceği yeri hesaplar
        const t = Math.min(1.1, uzak / 22);
        const yan = this.arabalar.indexOf(v) % 2 ? 1 : -1;
        const k = uzak > 12 ? 1.6 * yan : 0;
        v.surucu.serbest = [a.x + a.vx * t - Math.sin(a.yon) * k, a.y + a.vy * t + Math.cos(a.yon) * k, a.surat < 3 && uzak < 9 ? (uzak > 6 ? 3 : 1) : Math.min(v.surucu.enHizli, a.surat + 4 + uzak * 0.25)];
      } else {
        if (v.surucu.serbest) v.yolZamani = 0;
        v.surucu.serbest = null;
        if (v.yolZamani <= 0) { v.yolZamani = 2 + Math.random(); const yol = surusYolu(this.ag, [v.x, v.y], [a.x, a.y]); if (yol?.length > 1) v.surucu.yolVer(yol); }
      }
    }
    // Çok geride kalan araba yeni bir yerden çıkar
    for (const v of this.arabalar) if (Math.hypot(v.x - a.x, v.y - a.y) > 230 || (v.surucu.takilma ?? 0) > 4 || v.kor > 10) { v.kalici = false; this.ag.liste = this.ag.liste.filter((q) => q !== v); this.arabalar = this.arabalar.filter((q) => q !== v); }
    if (goren) this.gordu = true;
    this.kayip = goren || (!this.gordu && !this.arabalar.length) ? Math.max(0, this.kayip - dt * 1.5) : this.kayip + dt * (!this.gordu ? 0.2 : enYakin < 110 ? 0.65 : 1); // daha hiç görmediyse aramayı bırakmaz
    this.tutma = enYakin < 9 && a.surat < 1.8 ? this.tutma + dt : Math.max(0, this.tutma - dt * 2);
    const { yildiz } = this;
    if (this.tutma > 2.2 || (yuruyor && enYakin < 6)) {
      const c = this.ceza(150 * yildiz);
      this.birak();
      this.duyur(`Yakalandın. ${c} ₺ ceza.`);
      this.ses.olmadi();
      this.yakalandi?.();
    } else if (this.kayip > KACIS) {
      this.birak();
      const para = 120 * yildiz;
      this.odul(para, 15 * yildiz);
      this.say('kacis', 1);
      this.ses.zafer();
      this.duyur(`İzini kaybettirdin! +${para} ₺`);
    }
  }

  /** Siren sesi 0-1 */
  siren(m) { return this.arabalar.reduce((s, v) => Math.max(s, 1 - Math.hypot(v.x - m.x, v.y - m.y) / 130), 0); }

  esyalar() {
    return this.ag.liste.filter((v) => v.polis).map((v) => ({ model: v.surucu ? `polis${this.yanan}` : 'polis0', x: v.x, y: v.y, z: v.z + 0.03, don: durusu(v) }));
  }
}
/** Aracın eğimiyle birlikte 3x3 dönüşü: üstündeki eşya da yatar */
export function durusu(v) {
  const [c, s] = [Math.cos(v.yon), Math.sin(v.yon)];
  const [e, y] = [v.egim ?? 0, v.yatma ?? 0];
  return [c, s, e, -s, c, y, -e * c + y * s, -e * s - y * c, 1];
}

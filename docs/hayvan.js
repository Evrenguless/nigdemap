// Sokaktaki kediler ve köpekler: kaldırımda gezinir, oturur, koşandan ve arabadan kaçar; sevilen köpek bir süre peşinden gelir.
import { KARE, KEDILER, KOPEKLER } from './hayvan3d.js';
import { aci } from './yaya.js';

const sec = (d) => d[Math.floor(Math.random() * d.length)];
const BOY = { kedi: 0.3, kopek: 0.62 }; // bir adım döngüsünde alınan yol (m)

export class Hayvanlar {
  /** yayalar: kaldırım hatları buradan; adet: en çok hayvan; R: göründükleri uzaklık */
  constructor({ yayalar, engel, yukseklik, ses, adet, R }) { Object.assign(this, { yayalar, engel, yukseklik, ses, adet, R, liste: [], ara: 0 }); }

  yap(tur, x, y, ek = {}) {
    const h = { tur, tuy: sec(tur === 'kedi' ? KEDILER : KOPEKLER), x, y, z: this.yukseklik(x, y) ?? 0, yon: Math.random() * 6, hiz: 0, evre: 0, sure: 2 + Math.random() * 6, kacis: 0, olcek: 0.92 + Math.random() * 0.16, ...ek };
    this.liste.push(h);
    return h;
  }

  ekle(m) {
    const { ag } = this.yayalar;
    const [a, r] = [Math.random() * 2 * Math.PI, this.R * (0.35 + Math.random() * 0.6)];
    const k = ag.goz.get(`${Math.floor((m.x + Math.cos(a) * r) / 100)},${Math.floor((m.y + Math.sin(a) * r) / 100)}`);
    const hat = k && this.yayalar.hat(sec(k), Math.random() < 0.5 ? 1 : -1);
    if (!hat) return;
    const [x, y] = sec(hat.h);
    const uzak = Math.hypot(x - m.x, y - m.y);
    if (uzak > this.R || uzak < 14 || this.yukseklik(x, y) === undefined || this.liste.some((h) => Math.hypot(h.x - x, h.y - y) < 9)) return;
    this.yap(Math.random() < 0.68 ? 'kedi' : 'kopek', x, y);
  }

  /** m: oyuncunun yeri; kisi: yürüyorsa kendisi; araclar: ana araba ve trafik */
  adim(dt, m, kisi, araclar) {
    this.liste = this.liste.filter((h) => h.ozel || Math.hypot(h.x - m.x, h.y - m.y) < this.R * 1.4);
    this.ara -= dt;
    if (this.ara <= 0) { this.ara = 0.4; if (this.liste.filter((h) => !h.ozel).length < this.adet) this.ekle(m); }
    for (const h of this.liste) this.yurut(h, Math.min(dt, 0.1), kisi, araclar);
  }

  yurut(h, dt, kisi, araclar) {
    let hedef = 0;
    const kUzak = kisi ? Math.hypot(kisi.x - h.x, kisi.y - h.y) : 99;
    const korkak = h.tur === 'kedi' && !h.alisik;
    // Ürküten: hızlı gelen araba, üstüne koşan insan
    const tehlike = araclar.find((v) => Math.abs(v.hiz) > 2 && Math.hypot(v.x - h.x, v.y - h.y) < 5 + Math.abs(v.hiz) * 0.4) ?? (korkak && kUzak < 4.2 && kisi.hiz > 3.2 ? kisi : null);
    if (tehlike && !(h.kacis > 0.4) && !h.sabit) { h.kacis = 1.6; h.hedefYon = Math.atan2(h.y - tehlike.y, h.x - tehlike.x) + (Math.random() - 0.5) * 0.8; h.otur = false; if (kUzak < 12) this.ses.miyav?.(0.5, 1.25); }
    if (h.sevilen > 0) h.otur = true;
    else if (h.kacis > 0) { h.kacis -= dt; hedef = 5.2; } else if (h.git) { // belirli bir yere
      const l = Math.hypot(h.git[0] - h.x, h.git[1] - h.y);
      h.otur = false;
      if (l < 0.25) { h.git = null; h.otur = true; h.sure = 1e9; } else { hedef = Math.min(h.git[2] ?? 4.5, l * 4 + 0.5); h.hedefYon = Math.atan2(h.git[1] - h.y, h.git[0] - h.x); }
    } else if (h.tur === 'kopek' && h.alisik && kisi && kUzak < 40 && (h.takip = (h.takip ?? 70) - dt) > 0) { // sevdiği kişinin peşinde
      h.otur = kUzak < 2.2 && kisi.hiz < 0.3;
      if (kUzak > 1.9) hedef = Math.min(6.3, (kUzak - 1.5) * 1.8);
      h.hedefYon = Math.atan2(kisi.y - h.y, kisi.x - h.x);
      if (h.otur) { hedef = 0; h.yon += aci(h.hedefYon - h.yon) * (1 - Math.exp(-dt * 5)); }
    } else {
      h.sure -= dt;
      if (h.sure <= 0) { const z = Math.random(); h.sure = 3 + Math.random() * 7; h.otur = z < 0.5; h.gez = z > 0.62; h.hedefYon = h.yon + (Math.random() - 0.5) * 2.4; }
      if (h.gez && !h.otur) hedef = h.tur === 'kedi' ? 0.55 : 0.95;
      if (kUzak < 3.5 && !h.gez) h.yon += aci(Math.atan2(kisi.y - h.y, kisi.x - h.x) - h.yon) * (1 - Math.exp(-dt * 3));
    }
    h.hiz += (hedef - h.hiz) * (1 - Math.exp(-dt * 7));
    if (h.hiz > 0.05) {
      h.yon += aci((h.hedefYon ?? h.yon) - h.yon) * (1 - Math.exp(-dt * (h.kacis > 0 || h.git ? 12 : 4)));
      let gitti = false;
      for (const s of [0, 0.6, -0.6, 1.2, -1.2]) {
        const [x, y] = [h.x + Math.cos(h.yon + s) * h.hiz * dt, h.y + Math.sin(h.yon + s) * h.hiz * dt];
        if (this.engel.kisi(x, y, 0.12) && !this.engel.kisi(h.x, h.y, 0.12)) continue;
        [h.x, h.y, gitti] = [x, y, true];
        break;
      }
      if (!gitti) { h.hedefYon = h.yon + 2; h.hiz *= 0.5; }
      h.evre = (h.evre + (h.hiz * dt) / (BOY[h.tur] * (1 + h.hiz * 0.22))) % 1;
    }
    h.z = this.yukseklik(h.x, h.y) ?? h.z;
  }

  /** docs/sehir.js için eşya listesi */
  esyalar(m) {
    return this.liste.filter((h) => !h.gizli && Math.hypot(h.x - m.x, h.y - m.y) < this.R * 1.2).map((h) => ({ model: modelAdi(h), x: h.x, y: h.y, z: h.z + 0.02, yon: h.yon, olcek: [h.olcek, h.olcek, h.olcek] }));
  }
}
export const modelAdi = (h) => `${h.tur}-${h.tuy}-${h.otur && h.hiz < 0.15 ? 'otur' : Math.floor(h.evre * KARE) % KARE}`;

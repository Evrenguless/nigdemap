// Oyunun gözle görülen etkileri: lastik izi, duman, toz, kıvılcım, cam kırığı, egzoz alevi, yağmur ve kamera sarsıntısı. Çizimi docs/sehir.js.
const IZ_ALAN = 4; // yer (3), koyuluk
const rast = (a, b) => a + Math.random() * (b - a);

export class Efekt {
  /** az: telefonda daha az tane */
  constructor({ yukseklik, az = false }) {
    Object.assign(this, { yukseklik, az, tane: [], enCok: az ? 90 : 220, izBoy: az ? 260 : 700, izSira: 0, izN: 0, izSurum: 0, izUc: new Map(), damla: az ? 260 : 700, yagis: 0, bulut: 0, islak: 0, sarsinti: 0, hava: 0 });
    this.iz = new Float32Array(this.izBoy * 6 * IZ_ALAN);
  }

  temizle() { this.tane = []; this.izN = this.izSira = 0; this.izSurum++; this.izUc.clear(); this.sarsinti = 0; }

  ekle(t) { if (this.tane.length >= this.enCok) this.tane.shift(); this.tane.push({ vx: 0, vy: 0, vz: 0, yas: 0, omur: 1, boy: 0.3, buyu: 0, renk: [0.8, 0.8, 0.8], a: 0.4, don: Math.random() * 6, isima: 0, uzama: 0, agir: 0, surtunme: 1.5, ...t }); }

  /** Aracın arka (ve kilitli ön) tekerlerinden iz ve duman. anahtar: aracın kimliği */
  teker(anahtar, f, dt) {
    const guc = f.havada ? 0 : Math.max(f.kayma, 0);
    const c = Math.cos(f.yon);
    const s = Math.sin(f.yon);
    for (const i of [2, 3, 0, 1]) {
      const ad = `${anahtar}:${i}`;
      const g = i < 2 ? guc * 0.45 : guc;
      const uc = this.izUc.get(ad);
      if (g < 0.16) { if (uc) this.izUc.delete(ad); continue; }
      const [p, q] = f.tk[i];
      const [x, y] = [f.x + c * p - s * q, f.y + s * p + c * q];
      if (!uc) { this.izUc.set(ad, { x, y, k: 0 }); continue; }
      const [dx, dy] = [x - uc.x, y - uc.y];
      const l = Math.hypot(dx, dy);
      if (l > 4) { this.izUc.set(ad, { x, y, k: 0 }); continue; }
      if (l > 0.45) {
        const [nx, ny] = [(-dy / l) * 0.1, (dx / l) * 0.1];
        const k = Math.min(0.62, g * 0.75) * (1 - this.islak * 0.75);
        const z = (u, v) => (this.yukseklik(u, v) ?? f.z) + 0.045;
        const kose = [[uc.x + nx, uc.y + ny, uc.k], [uc.x - nx, uc.y - ny, uc.k], [x - nx, y - ny, k], [x + nx, y + ny, k]].map(([u, v, a]) => [u, v, z(u, v), a]);
        this.iz.set([0, 1, 2, 0, 2, 3].flatMap((e) => kose[e]), this.izSira * 6 * IZ_ALAN);
        this.izN = Math.max(this.izN, (this.izSira + 1) * 6);
        this.izSira = (this.izSira + 1) % this.izBoy; // en eskisinin üstüne yazılır
        this.izSurum++;
        this.izUc.set(ad, { x, y, k });
      }
      if (i > 1 && g > 0.3 && Math.random() < dt * (this.az ? 16 : 34) * g) {
        const z = f.tekZ[i] + 0.15;
        if (this.islak > 0.4) this.ekle({ x, y, z, vx: f.vx * 0.3 + rast(-1, 1), vy: f.vy * 0.3 + rast(-1, 1), vz: rast(1, 2.4), agir: 6, omur: 0.5, boy: 0.14, buyu: 0.9, renk: [0.78, 0.82, 0.86], a: 0.22 });
        else this.ekle({ x, y, z, vx: f.vx * 0.12 + rast(-0.5, 0.5), vy: f.vy * 0.12 + rast(-0.5, 0.5), vz: rast(0.3, 1), omur: rast(0.8, 1.7), boy: 0.28, buyu: 1.35, renk: [0.86, 0.86, 0.87], a: 0.2 + g * 0.22 });
      }
    }
  }

  nitro(f) {
    const [c, s] = [Math.cos(f.yon), Math.sin(f.yon)];
    for (const q of [-0.45, 0.45]) this.ekle({ x: f.x - c * (f.L + 0.05) - s * q, y: f.y - s * (f.L + 0.05) + c * q, z: f.z + 0.32, vx: f.vx - c * 5, vy: f.vy - s * 5, vz: 0.2, omur: 0.13, boy: 0.17, buyu: -0.8, renk: Math.random() < 0.4 ? [1, 0.55, 0.2] : [0.3, 0.55, 1], a: 0.85, isima: 1 });
  }

  /** Motordan duman; guc 0-1 */
  motor(f, dt, guc) {
    if (Math.random() > dt * (4 + guc * 14)) return;
    const [c, s] = [Math.cos(f.yon), Math.sin(f.yon)];
    const k = 0.6 - guc * 0.5;
    this.ekle({ x: f.x + c * f.L * 0.75, y: f.y + s * f.L * 0.75, z: f.z + 0.95, vx: f.vx * 0.5 + rast(-0.3, 0.3), vy: f.vy * 0.5 + rast(-0.3, 0.3), vz: 1.6, omur: 1.7, boy: 0.25, buyu: 0.9, renk: [k, k, k], a: 0.3 + guc * 0.25 });
  }

  carpma(o, z) {
    const guc = Math.min(1, o.hiz / 14);
    const n = Math.round((o.tur === 'siyrik' ? 2 : 5 + guc * 20) * (this.az ? 0.5 : 1));
    for (let i = 0; i < n; i++) this.ekle({ x: o.px, y: o.py, z: z + rast(0.3, 0.8), vx: o.nx * rast(0, 5) + rast(-3, 3) + (o.f?.vx ?? 0) * 0.5, vy: o.ny * rast(0, 5) + rast(-3, 3) + (o.f?.vy ?? 0) * 0.5, vz: rast(0.5, 4.5), agir: 9.8, omur: rast(0.25, 0.7), boy: rast(0.015, 0.035), uzama: 2, renk: [1, rast(0.5, 0.85), 0.25], a: 1, isima: 1, surtunme: 0.4 });
    if (o.tur === 'siyrik') return;
    for (let i = 0; i < n / 3; i++) this.ekle({ x: o.px, y: o.py, z: z + 0.5, vx: o.nx * rast(0, 2) + rast(-1.2, 1.2), vy: o.ny * rast(0, 2) + rast(-1.2, 1.2), vz: rast(0.2, 1.4), omur: rast(0.6, 1.3), boy: 0.25, buyu: 1.1, renk: [0.6, 0.57, 0.52], a: 0.3 });
    if (guc > 0.35) for (let i = 0; i < n / 2; i++) this.ekle({ x: o.px, y: o.py, z: z + 0.8, vx: rast(-3, 3) + (o.f?.vx ?? 0) * 0.4, vy: rast(-3, 3) + (o.f?.vy ?? 0) * 0.4, vz: rast(1, 4), agir: 9.8, omur: rast(0.5, 0.9), boy: rast(0.02, 0.045), renk: [0.75, 0.88, 0.9], a: 0.9, surtunme: 0.3 });
  }

  toz(x, y, z, n = 8, guc = 1) { for (let i = 0; i < (this.az ? n / 2 : n); i++) this.ekle({ x: x + rast(-1, 1), y: y + rast(-1, 1), z: z + 0.1, vx: rast(-2, 2) * guc, vy: rast(-2, 2) * guc, vz: rast(0.2, 1.3), omur: rast(0.6, 1.3), boy: 0.35, buyu: 1.5, renk: [0.68, 0.62, 0.53], a: 0.3 }); }

  isik(x, y, z, renk, boy = 0.9, a = 0.5) { this.ekle({ x, y, z, omur: 0.07, boy, renk, a, isima: 1, sabit: true }); }

  sars(n) { this.sarsinti = Math.min(1, this.sarsinti + n); }

  /** yagmur: istenen yağış 0-1 */
  adim(dt, yagmur = 0) {
    this.yagis += (yagmur - this.yagis) * (1 - Math.exp(-dt * 0.35));
    if (yagmur === 0 && this.yagis < 0.01) this.yagis = 0;
    this.islak += ((this.yagis > 0.08 ? 1 : 0) - this.islak) * (1 - Math.exp(-dt * (this.yagis > 0.08 ? 0.12 : 0.025)));
    if (this.islak < 0.01 && !this.yagis) this.islak = 0;
    this.bulut = Math.min(1, this.yagis * 1.7);
    this.sarsinti *= Math.exp(-dt * 4.5);
    for (const t of this.tane) {
      t.yas += dt;
      t.vz -= t.agir * dt;
      const k = Math.exp(-dt * t.surtunme);
      t.vx *= k; t.vy *= k; if (!t.agir) t.vz *= k;
      t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
      t.boy = Math.max(0.005, t.boy + t.buyu * dt);
      if (t.agir && t.vz < 0) { const h = this.yukseklik(t.x, t.y); if (h !== undefined && t.z < h + 0.03) { t.z = h + 0.03; t.vz *= -0.35; t.vx *= 0.6; t.vy *= 0.6; } }
    }
    this.tane = this.tane.filter((t) => t.yas < t.omur);
  }

  taneler() {
    const v = [];
    for (const t of this.tane) { const o = t.yas / t.omur; v.push(t.x, t.y, t.z, t.boy, ...t.renk, t.a * (t.sabit ? 1 : t.isima || t.agir ? 1 - o * o : Math.min(1, o * 6) * (1 - o)), t.don, t.isima, t.uzama, 0); }
    return v;
  }
}

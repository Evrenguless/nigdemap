// İnsanların başının üstünde çıkan kısa konuşma balonları.
const EN_COK = 3;
export class Balonlar {
  constructor(kutu) { this.kutu = kutu; this.liste = []; }

  /** k: { x, y, z, boy }; sn: ne kadar kalacağı; ust: yerden yükseklik (m), verilmezse başının üstü */
  soyle(k, metin, sn = 2.5, ust = (k.oturan ? 1.45 : 1.95) * (k.boy ?? 1)) {
    const eski = this.liste.find((b) => b.k === k);
    if (eski) this.sil(eski);
    if (this.liste.length >= EN_COK) this.sil(this.liste[0]);
    const e = document.createElement('p');
    e.textContent = metin;
    this.kutu.append(e);
    this.liste.push({ k, e, sn, ust });
  }

  sil(b) { b.e.remove(); this.liste = this.liste.filter((q) => q !== b); }
  temizle() { for (const b of [...this.liste]) this.sil(b); }

  /** ekrana(x, y, z): [px, py, uzaklık] ya da null (arkada) */
  adim(dt, ekrana) {
    for (const b of [...this.liste]) {
      b.sn -= dt;
      const p = b.sn > 0 && ekrana(b.k.x, b.k.y, (b.k.z ?? 0) + (b.k.hava ?? 0) + b.ust);
      if (b.sn <= 0) { this.sil(b); continue; }
      const gorunur = p && p[2] < 30;
      b.e.style.opacity = gorunur ? Math.min(1, b.sn * 3) : 0;
      if (gorunur) b.e.style.transform = `translate(-50%,-100%) translate(${Math.round(p[0])}px,${Math.round(p[1])}px)`;
    }
  }
}

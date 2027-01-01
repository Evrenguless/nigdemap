// Akış: savrulma, kıl payı geçiş, uçuş ve devirme puanları birleşip çoğalır (kombo); çarpınca yanar. Puan nitroyu doldurur, komboyu bitirince para olur.
const $ = (id) => document.getElementById(id);
const SURE = 3.2; // sn: kombo bu kadar boş kalırsa biter
const yaz = (n) => Math.round(n).toLocaleString('tr-TR');

export class Akis {
  /** dis: { kayit, odul(para, xp), duyur, ses, say(ad, n) }: günlük hedef sayacı */
  constructor(dis) { Object.assign(this, dis, { nitro: 0.5, kap: 1, puan: 0, kat: 1, sure: 0, yazi: '', drift: 0, yakin: new Map(), t: 0, sonKat: 1, sonYazi: '', enHava: 0 }); }

  sifirla() { Object.assign(this, { puan: 0, kat: 1, sure: 0, yazi: '', drift: 0, nitro: 0.5 }); this.yakin.clear(); $('kombo').hidden = true; }

  ekle(n, yazi, yeniIs = true) {
    this.puan += n;
    this.sure = SURE;
    if (yazi) this.yazi = yazi;
    if (yeniIs) { this.kat = Math.min(10, this.kat + 1); this.ses.kombo(this.kat); }
    this.nitro = Math.min(this.kap, this.nitro + n / 2600);
  }

  // Çarpınca biriken yanar
  yandi() {
    if (this.puan > 60) { this.goster('yandi', `${yaz(this.puan * this.kat)} yandı`); this.duyurulan = 1.4; }
    Object.assign(this, { puan: 0, kat: 1, sure: 0, drift: 0 });
  }

  bitir() {
    const top = Math.round(this.puan * this.kat);
    if (top > 100) {
      const para = Math.round(top / 45);
      this.odul(para, Math.round(top / 700));
      const rekor = top > (this.kayit.kombo ?? 0);
      if (rekor) this.kayit.kombo = top;
      this.say('kombo', top);
      this.goster('bitti', `${rekor && top > 3000 ? 'Rekor! ' : ''}+${para} ₺`);
      this.duyurulan = 1.6;
      if (top > 2000) this.ses.tin(1.3);
    }
    Object.assign(this, { puan: 0, kat: 1, drift: 0 });
  }

  /** f: oyuncunun aracı (Arac), olaylar: docs/dunya.js, araclar: trafik listesi */
  adim(dt, f, olaylar, araclar, modeller) {
    this.t += dt;
    let carpti = false;
    for (const o of olaylar) {
      if (o.f !== f && o.w?.fiz !== f) continue;
      if (o.tur === 'esya' && o.ilk) { this.ekle(40, 'Devirdin'); this.say('devir', 1); } else if ((o.tur === 'duvar' || o.tur === 'arac') && o.hiz > 3.2 && !(o.w ?? o.v)?.hedef) carpti = true;
    }
    if (carpti) { this.yandi(); this.carptigi = this.t; }
    const sav = Math.abs(f.savrulma);
    const surat = f.surat;
    // Savrulma
    if (!f.havada && sav > 0.2 && sav < 1.9 && surat > 6 && f.hiz > 0) {
      const n = (sav - 0.1) * surat * dt * 9;
      if (this.drift < 25 && this.drift + n >= 25) this.ekle(0, 'Savrulma');
      this.drift += n;
      if (this.drift >= 25) { this.ekle(n, `Savrulma ${yaz(this.drift)}`, false); this.say('savrul', n); }
    } else if (this.drift && (sav < 0.1 || surat < 4)) this.drift = 0;
    // Uçuş
    if (f.havada) this.enHava = f.havaSuresi; else if (this.enHava) { if (this.enHava > 0.38) { this.ekle(this.enHava * 420, `Uçuş ${this.enHava.toFixed(1).replace('.', ',')} sn`); this.ucus = this.enHava; } this.enHava = 0; }
    // Kıl payı: hızla, değmeden, yarım metreden yakın geçiş
    const [c, s] = [Math.cos(f.yon), Math.sin(f.yon)];
    for (const v of surat > 8 ? araclar : []) {
      const [dx, dy] = [v.x - f.x, v.y - f.y];
      const [p, q] = [dx * c + dy * s, dy * c - dx * s];
      const m = modeller[v.tur ?? 0];
      const bosluk = Math.abs(q) - f.W - m.en / 2;
      const k = this.yakin.get(v) ?? 0;
      if (Math.abs(p) < f.L + m.boy / 2 && bosluk < 1 && bosluk > -0.3) { if (k <= this.t) this.yakin.set(v, -1); } else if (k === -1 && p < -f.L) {
        this.yakin.set(v, this.t + 4);
        const karsi = Math.cos(v.yon - f.yon) < -0.5 && v.hiz > 2;
        if (this.t - (this.carptigi ?? -9) > 1 && Math.abs(surat - v.hiz * Math.cos(v.yon - f.yon)) > 6) { this.ekle(karsi ? 180 : 110, karsi ? 'Karşıdan kıl payı' : 'Kıl payı'); this.say('kilpayi', 1); this.ses.vin(); }
      }
    }
    if (this.yakin.size > 60) this.yakin.clear();
    // Hız
    if (surat > 24 && !f.havada) { this.ekle((surat - 20) * dt * 6, this.kat > 1 ? '' : 'Hız', false); }
    this.nitro = Math.min(this.kap, this.nitro + dt * 0.012);
    if (this.sure > 0) { this.sure -= dt * (surat < 2 ? 2 : 1); if (this.sure <= 0) this.bitir(); }
    this.duyurulan = Math.max(0, (this.duyurulan ?? 0) - dt);
    if (this.puan > 30) this.goster(this.sure < 1 ? 'az' : '', this.yazi, this.puan, this.kat, this.sure / SURE); else if (!this.duyurulan) $('kombo').hidden = true;
  }

  goster(sinif, yazi, puan, kat, kalan) {
    const k = $('kombo');
    k.hidden = false;
    if (k.className !== sinif) k.className = sinif;
    const anahtar = `${yazi}|${puan ? Math.round(puan) : ''}|${kat ?? ''}`;
    if (anahtar !== this.sonYazi) {
      this.sonYazi = anahtar;
      k.children[0].textContent = puan ? yaz(puan) : yazi;
      k.children[1].textContent = kat > 1 ? `×${kat}` : '';
      k.children[2].textContent = puan ? yazi : '';
      if (kat > this.sonKat) { k.children[1].classList.remove('at'); void k.offsetWidth; k.children[1].classList.add('at'); }
      this.sonKat = kat ?? 1;
    }
    k.style.setProperty('--kalan', Math.max(0, Math.min(1, kalan ?? 0)).toFixed(2));
  }
}

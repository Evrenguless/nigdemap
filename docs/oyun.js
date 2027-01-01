// Oyun kısmı: taksi çağrıları, para, saklı elmalar, rota ve mini harita. Hikâye görevleri docs/gorev.js. Yerler docs/veri/oyun.json (araclar/oyun.py). İlerleme yalnızca bu tarayıcıda saklanır.
const YERI = 'nigde-oyun';
const [ACILIS, KM, HIZLI] = [35, 30, 0.35]; // ₺; süresinde varınca ücretin bu kadarı bahşiş
const ALMA = 9; // m: yolcu bu uzaklıktan biner ve iner
const saat = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const uzaklikYaz = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

export class Oyun {
  /** ag: Trafik, yayalar: Yayalar, engel: Engeller, ses, duyur */
  constructor({ ag, yayalar, engel, ses, duyur, dokunmatik }) {
    Object.assign(this, { ag, yayalar, engel, ses, duyur, dokunmatik, is: null, ara: 3, cizim: 0, isaretler: [], kapali: new Set() });
    this.$ = (id) => document.getElementById(id);
    let k = {};
    try { k = JSON.parse(localStorage.getItem(YERI)) ?? {}; } catch { /* gizli sekme ya da bozuk kayıt */ }
    const nesne = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    this.kayit = {
      para: Number(k.para) || 0, is: Number(k.is) || 0, elma: Array.isArray(k.elma) ? k.elma.filter(Number.isInteger) : [],
      xp: Number(k.xp) || 0, biten: nesne(k.biten), rekor: nesne(k.rekor), araclar: [...new Set([0, 5, ...(Array.isArray(k.araclar) ? k.araclar.filter((t) => [1, 2, 3].includes(t)) : [])])], arac: k.kupe ? Number(k.arac) || 0 : 5, kupe: true, // kuvvetli araba herkese hediye, ilk açılışta onunla başlanır
      renk: k.renk >= 0 && k.renk < 6 ? k.renk : 0, taksi: Boolean(k.taksi),
      kombo: Number(k.kombo) || 0, etk: nesne(k.etk), gel: nesne(k.gel), gunluk: Array.isArray(k.gunluk?.sec) && Array.isArray(k.gunluk?.say) ? k.gunluk : null, hasar: nesne(k.hasar), polis: k.polis !== false, radyo: typeof k.radyo === 'string' ? k.radyo : 'oto',
    };
  }

  async yukle() {
    if (this.yer) return;
    const y = await fetch('./veri/oyun.json');
    if (!y.ok) throw new Error(y.status);
    const v = await y.json();
    this.yer = v.yer.map(([ad, x, z]) => ({ ad, x, y: z }));
    this.elma = v.elma.map(([x, z], no) => ({ no, x, y: z, tur: 'elma' }));
  }

  basla() {
    this.birak();
    this.ara = 6;
    this.yaz();
  }

  kaydet() { try { localStorage.setItem(YERI, JSON.stringify(this.kayit)); } catch { /* gizli sekme */ } }

  yaz() {
    this.$('para').textContent = `${this.kayit.para.toLocaleString('tr-TR')} ₺`;
    this.$('elma').textContent = `Elma ${this.kayit.elma.length}/${this.elma?.length ?? 51}`;
  }

  /** Her şeyi baştan */
  sifirla() {
    Object.assign(this.kayit, { para: 0, is: 0, elma: [], xp: 0, biten: {}, rekor: {}, araclar: [0, 5], arac: 0, renk: 0, taksi: false, kombo: 0, etk: {}, gel: {}, gunluk: null, hasar: {} });
    this.kaydet();
    this.yaz();
  }

  /** Cebinden öder; döner: ödenebilen tutar */
  ode(tutar) {
    const n = Math.min(tutar, this.kayit.para);
    this.kayit.para -= n;
    this.kaydet();
    this.yaz();
    return n;
  }

  // Yolcuyu ve işi kaldır
  birak() {
    if (this.is?.kisi) this.yayalar.liste = this.yayalar.liste.filter((p) => p !== this.is.kisi);
    this.is = null;
    this.rota = this.gosterilen = this.anlik = null;
    this.$('gorev').textContent = '';
  }

  // Yakındaki bir kaldırımda el sallayan yolcu
  yolcuCikar(m) {
    for (let i = 0; i < 40; i++) {
      const [a, r] = [Math.random() * 2 * Math.PI, 90 + Math.random() * 260];
      const goz = this.ag.goz.get(`${Math.floor((m.x + Math.cos(a) * r) / 100)},${Math.floor((m.y + Math.sin(a) * r) / 100)}`)?.filter((k) => k.sinif < 5);
      if (!goz?.length) continue;
      const k = goz[Math.floor(Math.random() * goz.length)];
      const serit = this.ag.yol(k, 0);
      const hat = this.yayalar.hat(k, -1);
      if (!serit || serit.uzun < 25 || !hat) continue;
      const [x, y] = hat.h[Math.floor(hat.h.length / 2)];
      if (this.yayalar.yukseklik(x, y) === undefined || Math.hypot(x - m.x, y - m.y) < 60) continue;
      const rota = this.ag.rota([m.x, m.y], [x, y]);
      if (!rota || rota.uzun > 900) continue;
      const adaylar = this.yer.filter((q) => { const u = Math.hypot(q.x - x, q.y - y); return u > 300 && u < 2800; }).sort(() => Math.random() - 0.5);
      for (const hedef of adaylar.slice(0, 4)) {
        const yol = this.ag.rota([x, y], [hedef.x, hedef.y]);
        if (!yol || yol.uzun < 400 || yol.uzun > 3400) continue;
        const [hx, hy] = yol.nokta[yol.nokta.length - 1];
        const kisi = this.yayalar.yeni(x, y, 0, { sabit: [x, y] });
        this.yayalar.liste.push(kisi);
        this.is = { asama: 'al', kisi, x, y, hedef: { ...hedef, x: hx, y: hy }, uzun: yol.uzun };
        this.rota = rota;
        this.rotaZamani = 0;
        this.ses.tin(0.7);
        this.duyur(`Yolcu var: ${hedef.ad} yönüne. Haritadaki sarı çizgiyi izle.`);
        return;
      }
    }
    this.ara = 4;
  }

  /** dt; m: oyuncu { x, y, yon }; ana: araba; yuruyor; bilgi: dolmuş ya da durak yazısı. Döner: çizilecek işaretler */
  adim(dt, m, ana, yuruyor, bilgi = '', gorevde = false) {
    if (!this.yer) return this.isaretler;
    // Elmalar
    const alinan = this.kayit.elma;
    for (const e of this.elma) {
      if (Math.abs(e.x - m.x) > 5 || Math.abs(e.y - m.y) > 5 || Math.hypot(e.x - m.x, e.y - m.y) > (yuruyor ? 1.6 : 3.2) || alinan.includes(e.no)) continue;
      alinan.push(e.no);
      this.kayit.para += 25;
      this.kaydet();
      this.yaz();
      this.ses.tin(1.2);
      this.duyur(alinan.length === this.elma.length ? `Bütün elmaları buldun! Niğde'nin elması senden sorulur.` : `Niğde elması buldun: ${alinan.length}/${this.elma.length}. +25 ₺`);
    }
    this.isaretler = this.elma.filter((e) => Math.abs(e.x - m.x) < 160 && Math.abs(e.y - m.y) < 160 && !alinan.includes(e.no));
    // Taksi işi
    if (!this.is) {
      this.ara -= dt;
      if (this.ara <= 0 && !yuruyor && !gorevde && this.kayit.taksi) this.yolcuCikar(m);
    } else {
      const { is } = this;
      const [hx, hy] = is.asama === 'al' ? [is.x, is.y] : [is.hedef.x, is.hedef.y];
      const uzak = Math.hypot(hx - ana.x, hy - ana.y);
      this.isaretler.push({ tur: 'hedef', x: hx, y: hy, r: is.asama === 'al' ? 1.6 : 4, renk: is.asama === 'al' ? [1, 0.75, 0.2] : [0.3, 0.85, 0.45] });
      if (is.asama === 'git') is.sure -= dt;
      if (!yuruyor && uzak < ALMA && Math.abs(ana.hiz) < 1) {
        is.bekle = (is.bekle ?? 0) + dt;
        if (is.bekle > 0.7) (is.asama === 'al' ? this.bindir() : this.indir(ana));
      } else is.bekle = 0;
      if (this.is && is.asama === 'al' && Math.hypot(is.x - m.x, is.y - m.y) > 1100) { this.birak(); this.ara = 5; this.duyur('Yolcu başka taksiye bindi.'); }
      if (this.is) {
        const h = is.asama === 'al' ? is : is.hedef;
        this.yolCiz(dt, m, { x: h.x, y: h.y, renk: is.asama === 'al' ? '#e2a21c' : '#2f9e55' }, yuruyor);
        const kalan = uzaklikYaz(this.rota?.uzun ?? uzak);
        const yazi = uzak < ALMA && !yuruyor && Math.abs(ana.hiz) >= 1 ? (is.asama === 'al' ? 'Yolcu burada, dur' : 'Geldin, dur') : is.asama === 'al' ? `Yolcuya ${kalan}` : `${is.hedef.ad}, ${kalan}, ${is.sure > 0 ? saat(is.sure) : 'geç kaldın'}`;
        if (!bilgi) this.gorevYaz(yazi);
      }
    }
    if (bilgi || !this.is) this.gorevYaz(bilgi);
    return this.isaretler;
  }

  /** Görevlerden sonra: hedef { x, y, renk } ya da null */
  bitir(dt, m, ana, yuruyor, hedef) {
    if (!this.is) { if (hedef) this.yolCiz(dt, m, hedef, yuruyor && !hedef.arabayla); else { this.rota = null; this.gosterilen = null; } }
    this.cizim -= dt;
    if (this.cizim <= 0) { this.cizim = this.dokunmatik ? 0.2 : 0.1; this.haritaCiz(m, ana, yuruyor); }
  }

  // Hedefe rota: 2,5 saniyede bir ya da hedef yer değiştirince. Uzaktaki takip aracında da yeterince sık
  yolCiz(dt, m, hedef, yuruyor) {
    const g = this.gosterilen;
    if (!g || Math.hypot(g.x - hedef.x, g.y - hedef.y) > 25) this.rotaZamani = Math.min(this.rotaZamani ?? 0, g ? 0.4 : 0);
    this.gosterilen = { ...hedef, x: g && this.rotaZamani > 0 ? g.x : hedef.x, y: g && this.rotaZamani > 0 ? g.y : hedef.y };
    this.anlik = hedef;
    this.rotaZamani -= dt;
    if (this.rotaZamani > 0) return;
    this.rotaZamani = 2.5;
    this.gosterilen = { ...hedef };
    this.rota = hedef.yol ? { nokta: hedef.yol, uzun: hedef.yol.length * 4 } : this.ag.rota([m.x, m.y], [hedef.x, hedef.y], yuruyor) ?? this.rota;
  }

  /** Rotada m'den [metre, ...] kadar ilerideki noktalar: [[x, y, yön], ...]; hedefi geçenler verilmez */
  onundeki(m, metreler) {
    const h = this.anlik;
    if (!h) return [];
    const p = this.rota?.nokta ?? [[m.x, m.y], [h.x, h.y]];
    let [en, i0, t0] = [Infinity, 1, 0];
    for (let i = 1; i < p.length; i++) {
      const [ax, ay, dx, dy] = [p[i - 1][0] - m.x, p[i - 1][1] - m.y, p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]];
      const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const u = Math.hypot(ax + t * dx, ay + t * dy);
      if (u < en) [en, i0, t0] = [u, i, t];
    }
    // Yolun sonundan hedefe kadar olan parça düz gidilir
    const yol = [[p[i0 - 1][0] + (p[i0][0] - p[i0 - 1][0]) * t0, p[i0 - 1][1] + (p[i0][1] - p[i0 - 1][1]) * t0], ...p.slice(i0), [h.x, h.y]];
    const cikti = [];
    let gidilen = 0;
    for (let i = 1, n = 0; i < yol.length && n < metreler.length; i++) {
      const [dx, dy] = [yol[i][0] - yol[i - 1][0], yol[i][1] - yol[i - 1][1]];
      const l = Math.hypot(dx, dy);
      for (; n < metreler.length && metreler[n] <= gidilen + l && l > 0; n++) { const t = (metreler[n] - gidilen) / l; cikti.push([yol[i - 1][0] + dx * t, yol[i - 1][1] + dy * t, Math.atan2(dy, dx)]); }
      gidilen += l;
    }
    return cikti;
  }

  gorevYaz(yazi) { if (this.$('gorev').textContent !== yazi) this.$('gorev').textContent = yazi; }

  bindir() {
    const { is } = this;
    this.yayalar.liste = this.yayalar.liste.filter((p) => p !== is.kisi);
    Object.assign(is, { asama: 'git', kisi: null, bekle: 0, keyif: 1, sure: Math.round(is.uzun / 7.5 + 30) });
    this.rotaZamani = 0;
    this.ses.kapi();
    this.duyur(`${is.hedef.ad}, lütfen. ${saat(is.sure)} içinde varırsan bahşiş var.`);
  }

  /** Yolcu varken çarpma ve savrulma; hiz m/sn */
  sarsildi(hiz) {
    const { is } = this;
    if (is?.asama !== 'git') return;
    is.keyif = Math.max(0, is.keyif - Math.min(0.35, hiz * 0.03));
    if (this.soylendi > performance.now()) return;
    this.soylendi = performance.now() + 6000;
    const soz = hiz > 8 ? ['Ne yapıyorsun, canımıza mı kastın?', 'Aman Allah\'ım, indir beni!', 'Ehliyeti nereden aldın sen?'] : ['Biraz yavaş evladım.', 'Arabaya yazık, yavaş.', 'Acelemiz yok kardeşim.'];
    this.duyur(`Yolcu: "${soz[Math.floor(Math.random() * 3)]}"`);
  }

  indir(ana) {
    const { is } = this;
    const ucret = Math.round(((ACILIS + (is.uzun / 1000) * KM) * (this.carpan ?? 1)) / 5) * 5;
    const bahsis = is.sure > 0 ? Math.round((ucret * HIZLI * (is.keyif ?? 1) * 1.3) / 5) * 5 : 0;
    this.kayit.para += ucret + bahsis;
    this.kayit.is++;
    this.say?.('taksi', 1);
    this.kaydet();
    this.birak();
    this.yaz();
    this.ses.kapi();
    this.ses.tin(1);
    this.duyur(`${is.hedef.ad}. ${ucret} ₺${bahsis ? ` ve ${bahsis} ₺ bahşiş` : ''} kazandın.`);
    // Yolcu kaldırıma iner
    for (const [p, q] of [[0, -1.6], [0, 1.6], [-2.8, -1.4]]) {
      const [x, y] = [ana.x + Math.cos(ana.yon) * p - Math.sin(ana.yon) * q, ana.y + Math.sin(ana.yon) * p + Math.cos(ana.yon) * q];
      if (this.yayalar.inen(x, y, ana.yon)) break;
    }
    this.ara = 9;
  }

  // Mini harita: gidilen yön yukarıda
  haritaCiz(m, ana, yuruyor) {
    const c = this.$('mini');
    const g = (this.g ??= c.getContext('2d'));
    if (!g) return;
    const [n, R] = [c.width, yuruyor ? 95 : 170];
    const koyu = document.body.classList.contains('gece');
    const olcek = n / 2 / R;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = koyu ? '#1d2433' : '#e9e2d5';
    g.fillRect(0, 0, n, n);
    // Dünya metresinden tuvale: bakılan yön yukarı
    const a = Math.PI / 2 - m.yon;
    const [cs, sn] = [Math.cos(a) * olcek, Math.sin(a) * olcek];
    const M = [cs, -sn, -sn, -cs, n / 2 - m.x * cs + m.y * sn, n * 0.6 + m.x * sn + m.y * cs];
    g.setTransform(...M);
    const cizgi = (p) => { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); };
    g.beginPath();
    for (const h of this.engel.binalar(m.x, m.y, R * 1.3)) { g.moveTo(h[0], h[1]); for (let i = 2; i < h.length; i += 2) g.lineTo(h[i], h[i + 1]); g.closePath(); }
    g.fillStyle = koyu ? '#2f3950' : '#d3c7b4';
    g.fill();
    g.lineCap = g.lineJoin = 'round';
    const gorulen = new Set();
    const S = R * 1.35;
    for (let i = Math.floor((m.x - S) / 100); i <= (m.x + S) / 100; i++) for (let j = Math.floor((m.y - S) / 100); j <= (m.y + S) / 100; j++) for (const k of this.ag.goz.get(`${i},${j}`) ?? []) gorulen.add(k);
    for (const [ince, renk, en] of [[true, koyu ? '#4a5672' : '#fbf8f2', 3.5], [false, koyu ? '#65738f' : '#ffffff', 8]]) {
      g.beginPath();
      for (const k of gorulen) if ((k.sinif > 3) === ince && k.sinif < 5) cizgi(k.p);
      g.strokeStyle = renk;
      g.lineWidth = en;
      g.stroke();
    }
    const hedef = this.gosterilen && this.anlik;
    if (hedef && this.rota) {
      g.beginPath();
      cizgi(this.rota.nokta);
      g.strokeStyle = hedef.renk;
      g.lineWidth = 5 / Math.max(olcek, 0.5);
      g.stroke();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const yer = (x, y, kenarda) => {
      let [p, q] = [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
      if (kenarda) { p = Math.min(n - 11, Math.max(11, p)); q = Math.min(n - 11, Math.max(11, q)); }
      return [p, q];
    };
    const nokta = ([p, q], r, renk) => { g.beginPath(); g.arc(p, q, r, 0, 7); g.fillStyle = renk; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); };
    // Duraklar, dolmuşlar ve ışıklar
    for (const d of this.dolmus?.duraklar ?? []) if (Math.abs(d.x - m.x) < S && Math.abs(d.y - m.y) < S) {
      const [p, q] = yer(d.x, d.y);
      g.fillStyle = '#1f4fa3';
      g.fillRect(p - 8, q - 8, 16, 16);
      g.fillStyle = '#fff';
      g.font = 'bold 13px sans-serif';
      g.textAlign = 'center';
      g.fillText('D', p, q + 5);
    }
    for (const k of this.isiklar?.yakin(m.x, m.y, S) ?? []) nokta(yer(k.x, k.y), 4, ['#d8322a', '#e2a21c', '#2f9e55', '#e2a21c'][this.isiklar.renk(k)]);
    for (const v of this.ag.liste) if (v.dolmus) {
      const [p, q] = yer(v.x, v.y);
      const b = v.yon - m.yon;
      g.save();
      g.translate(p, q);
      g.rotate(-b);
      g.fillStyle = '#2f7fe0';
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.rect(-5, -10, 10, 20);
      g.fill();
      g.stroke();
      g.restore();
    }
    for (const e of this.isaretler) if (e.tur === 'elma') nokta(yer(e.x, e.y), 5, '#cf2a26');
    // Görev verenler: sarı ünlem
    for (const [vx, vy] of this.verenler ?? []) {
      if (Math.abs(vx - m.x) > S || Math.abs(vy - m.y) > S) continue;
      const [p, q] = yer(vx, vy);
      nokta([p, q], 10, '#e2a21c');
      g.fillStyle = '#241a08';
      g.font = 'bold 15px sans-serif';
      g.textAlign = 'center';
      g.fillText('!', p, q + 5);
    }
    // Meydan okumalar ve polis
    for (const e of this.noktalar ?? []) {
      if (Math.abs(e.x - m.x) > S || Math.abs(e.y - m.y) > S) continue;
      const [p, q] = yer(e.x, e.y);
      g.save();
      g.translate(p, q);
      g.rotate(Math.PI / 4);
      g.fillStyle = e.renk;
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.rect(-9, -9, 18, 18);
      g.fill();
      g.stroke();
      g.restore();
      g.fillStyle = '#fff';
      g.font = 'bold 13px sans-serif';
      g.textAlign = 'center';
      g.fillText(e.harf, p, q + 5);
    }
    for (const v of this.ag.liste) if (v.hedef && v.surucu) nokta(yer(v.x, v.y, true), v.polis ? 8 : 7, v.polis ? (Math.floor(performance.now() / 200) % 2 ? '#1b46e0' : '#e0261b') : '#d9731a');
    if (hedef) nokta(yer(hedef.x, hedef.y, true), 9, hedef.renk);
    if (yuruyor) nokta(yer(ana.x, ana.y, true), 7, '#1f4fa3');
    const [p, q] = yer(m.x, m.y);
    g.beginPath();
    for (const [i, j] of [[0, -13], [9, 10], [0, 5], [-9, 10]]) g.lineTo(p + i, q + j);
    g.closePath();
    g.fillStyle = '#a8552f';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#fff';
    g.stroke();
  }
}

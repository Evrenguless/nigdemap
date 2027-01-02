// Oyunun kutuları: konuşma, görev göstergesi ve görev defteri (görevler, garaj, ayarlar). Kurallar docs/gorev.js.
import { FIZIK } from './fizik.js';
import { KANALLAR } from './radyo.js';
import { TURLER } from './etkinlik.js';
import { ARACLAR, BOYA_PARA, GELISTIRME, GELISTIRME_PARA, GOREVLER, KISILER, RENKLER, SEVIYELER } from './gorevler.js';
import { KIPLER } from './hiz.js';

const $ = (id) => document.getElementById(id);
const el = (ad, ek = {}, ...cocuk) => { const e = Object.assign(document.createElement(ad), ek); e.append(...cocuk.filter((c) => c !== null && c !== undefined && c !== false)); return e; };
const yildizlar = (n) => el('span', { className: 'yildiz', ariaLabel: `${n} yıldız` }, '★'.repeat(n), el('i', {}, '★'.repeat(3 - n)));
const saat = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Ekran {
  constructor() { this.secenek = []; this.son = ''; }

  /** dugmeler: [[yazı, işlev]]; ek: { baslik, yildiz, ek: [satır] } */
  konus(kim, metin, dugmeler, { baslik, yildiz, ek } = {}) {
    this.secenek = dugmeler;
    $('konusma').replaceChildren(
      el('p', { className: 'kim' }, el('b', {}, kim), baslik ? el('span', {}, baslik) : null, yildiz ? yildizlar(yildiz) : null),
      el('p', {}, metin),
      ek?.length ? el('p', { className: 'ek' }, ek.join('  ·  ')) : '',
      el('div', {}, ...dugmeler.map(([yazi, is], i) => el('button', { onclick: () => is(), className: i ? '' : 'asil' }, yazi))),
    );
    $('konusma').hidden = false;
  }

  kapat() { this.secenek = []; $('konusma').hidden = true; }

  get acik() { return this.secenek.length > 0; }

  /** Klavyeden: 0 ilk düğme, 1 ikinci */
  sec(i) { const s = this.secenek[i]; if (s) s[1](); return Boolean(s); }

  /** Üstteki görev göstergesi; bilgi: { ad, adim, yazi, sure, sayan, barlar: [[ad, 0-1, kötü mü]] } ya da null */
  is(b) {
    const k = $('isbilgi');
    if (!b) { if (this.son) { k.hidden = true; this.son = ''; } return; }
    const barlar = b.barlar.map(([ad, v, kotu]) => [ad, Math.round(Math.max(0, Math.min(1, v)) * 50) * 2, kotu]);
    const sure = b.sure === null || b.sure === undefined ? '' : saat(Math.max(0, b.sayan ? b.sure : Math.ceil(b.sure)));
    const anahtar = JSON.stringify([b.ad, b.adim, b.yazi, sure, barlar]);
    if (anahtar === this.son) return;
    this.son = anahtar;
    k.hidden = false;
    k.replaceChildren(
      el('p', {}, el('b', {}, b.yazi || b.ad), sure ? el('time', { className: !b.sayan && b.sure < 15 ? 'az' : '' }, sure) : null),
      el('p', { className: 'alt' }, `${b.ad}${b.adim ? `, ${b.adim}` : ''}`),
      ...barlar.map(([ad, v, kotu]) => { const i = el('i', { className: kotu ? 'kotu' : '' }); i.style.width = `${v}%`; return el('div', { className: 'bar' }, el('span', {}, ad), el('div', {}, i)); }),
    );
  }

  /** Ekranın ortasında büyük yazı: geri sayım */
  buyuk(yazi) { const b = $('buyuk'); if (b.textContent === yazi && b.classList.contains('yan')) return; b.textContent = yazi; b.classList.remove('yan'); void b.offsetWidth; b.classList.add('yan'); }

  /** Tek büyük düğme (penaltı); yazi null: kaldır */
  vurDugme(yazi, is) {
    $('vurus')?.remove();
    if (!yazi) return;
    const b = el('button', { id: 'vurus' }, yazi, el('small', {}, 'Boşluk'));
    b.onpointerdown = (e) => { e.preventDefault(); is(); };
    document.body.append(b);
  }

  /** Halay: dört yön, yukarıdan inen oklar. yonler: tuş adları; null: kaldır */
  ritim(yonler, bas) {
    $('ritim')?.remove();
    this.not = new Map();
    if (!yonler) return;
    const OK = { sol: '←', fren: '↓', gaz: '↑', sag: '→' };
    this.serit = yonler.map((y) => { const s = el('div', { className: 'serit' }, el('b', {}, OK[y])); s.onpointerdown = (e) => { e.preventDefault(); bas(y); }; return s; });
    this.ok = yonler.map((y) => OK[y]);
    this.ritimYazi = el('p', {});
    document.body.append(el('div', { id: 'ritim' }, this.ritimYazi, el('div', { className: 'seritler' }, ...this.serit)));
  }

  /** notalar: [{ t, yon, bitti, kacti }]; t: şarkının saniyesi */
  ritimCiz(notalar, t, seri, oran) {
    if (!this.serit) return;
    for (const n of notalar) {
      const kalan = n.t - t;
      let e = this.not.get(n);
      if (n.bitti || kalan > 1.7) { if (e) { e.remove(); this.not.delete(n); } continue; }
      if (!e) { e = el('i', {}, this.ok[n.yon]); this.serit[n.yon].append(e); this.not.set(n, e); }
      e.style.bottom = `calc(10px + ${(kalan / 1.7) * 100}% - ${(kalan / 1.7) * 60}px)`;
    }
    const yazi = t < 0.3 ? 'Davulu dinle' : `${seri > 2 ? `${seri} adım üst üste` : 'Halay'}, %${Math.round(oran * 100)}`;
    if (this.ritimYazi.textContent !== yazi) this.ritimYazi.textContent = yazi;
  }

  ritimSonuc(y, yazi) {
    const s = this.serit?.[y];
    if (!s) return;
    s.classList.remove('iyi', 'bos');
    void s.offsetWidth;
    s.classList.add(yazi ? 'iyi' : 'bos');
  }

  flas() { const f = $('flas'); f.classList.remove('yan'); void f.offsetWidth; f.classList.add('yan'); }

  /* ---- Defter ---- */
  /** dis: { gorevler, hiz, duyur, git(yer) } */
  defter(dis, sekme = this.sekme ?? 'gorev') {
    this.sekme = sekme;
    this.dis = dis;
    const { gorevler: g } = dis;
    const k = g.kayit;
    const { seviye } = g;
    const [alt, ust] = [SEVIYELER[seviye][0], SEVIYELER[seviye + 1]?.[0]];
    const i = el('i');
    i.style.width = `${ust ? ((k.xp - alt) / (ust - alt)) * 100 : 100}%`;
    const kutu = $('defter');
    const yer = kutu.querySelector('.liste')?.scrollTop ?? 0;
    kutu.replaceChildren(
      el('header', {}, el('b', {}, SEVIYELER[seviye][1]), el('div', { className: 'bar' }, el('div', {}, i), el('span', {}, ust ? `${k.xp}/${ust} puan` : `${k.xp} puan`)), el('span', {}, `${k.para.toLocaleString('tr-TR')} ₺`), el('button', { onclick: () => this.defterKapat(), ariaLabel: 'Defteri kapat' }, '✕')),
      el('nav', {}, ...[['gorev', 'Görevler'], ['meydan', 'Meydan okuma'], ['garaj', 'Garaj'], ['ayar', 'Ayarlar']].map(([ad, yazi]) => el('button', { className: ad === sekme ? 'asil' : '', onclick: () => this.defter(dis, ad) }, yazi))),
      el('div', { className: 'liste' }, ...this[`${sekme}Sayfa`](dis)),
    );
    kutu.hidden = false;
    kutu.querySelector('.liste').scrollTop = yer;
  }

  get defterAcik() { return !$('defter').hidden; }

  defterKapat() { $('defter').hidden = true; }

  gorevSayfa(dis) {
    const { gorevler: g } = dis;
    const sat = GOREVLER.map((q) => {
      const [bitti, acik, suren] = [g.bittiMi(q.id), g.acikMi(q), g.aktif?.g === q];
      const dugme = [];
      if (suren) dugme.push(el('button', { onclick: () => { g.birak(); this.defter(dis); dis.duyur('Görevi bıraktın.'); } }, 'Görevi bırak'));
      else if (acik && !g.aktif) {
        dugme.push(el('button', { onclick: () => { g.secili = q.id; g.oyun.birak(); g.reddedilen = null; this.defterKapat(); dis.duyur(`Yol çizildi: ${KISILER[q.kim].ad}.`); } }, 'Yol göster'));
        dugme.push(el('button', { onclick: () => { g.secili = q.id; g.oyun.birak(); g.reddedilen = null; this.defterKapat(); dis.git(KISILER[q.kim].yer); } }, 'Hemen git'));
      }
      const rekor = g.kayit.rekor[q.id];
      return el('article', { className: suren ? 'suren' : acik ? '' : 'kapali' },
        el('p', {}, el('b', {}, q.ad), bitti ? yildizlar(g.kayit.biten[q.id]) : el('span', {}, `${q.para} ₺`)),
        el('p', {}, acik ? `${KISILER[q.kim].ad}. ${q.ozet}${rekor ? ` Rekorun ${saat(rekor)}.` : ''}` : `Önce: ${q.once.filter((id) => !g.bittiMi(id)).map((id) => GOREVLER.find((r) => r.id === id).ad).join(', ')}`),
        dugme.length ? el('div', {}, ...dugme) : null);
    });
    if (g.bittiMi('ilk')) sat.push(el('article', {}, el('p', {}, el('b', {}, 'Taksi çağrıları'), el('span', {}, `${g.kayit.is} yolcu`)), el('p', {}, 'Hikâye görevleri dışında çevreden yolcu al.'), el('div', {}, el('button', { onclick: () => { g.kayit.taksi = !g.kayit.taksi; g.oyun.kaydet(); if (!g.kayit.taksi) g.oyun.birak(); else g.oyun.ara = 1; this.defter(dis); } }, g.kayit.taksi ? 'Çağrıları kapat' : 'Çağrıları aç'))));
    return sat;
  }

  meydanSayfa(dis) {
    const e = dis.etkinlik;
    const gun = el('article', { className: 'suren' }, el('p', {}, el('b', {}, 'Bugünün hedefleri'), el('span', {}, e.kayit.gunluk?.bitti ? 'Hepsi tamam' : 'Hepsi bitince +400 ₺')), ...e.gunlukYazi.map(({ yazi, oran }) => { const i = el('i'); i.style.width = `${oran * 100}%`; return el('div', { className: 'bar' }, el('span', {}, `${oran >= 1 ? '✓ ' : ''}${yazi}`), el('div', {}, i)); }));
    const rekor = (q, v) => (v === undefined ? '' : q.tur === 'yaris' || q.tur === 'kovala' ? ` Rekorun ${saat(v)}.` : ` Rekorun ${Math.round(v * 10) / 10}${{ radar: ' km/sa', rampa: ' m', kurye: ' paket' }[q.tur] ?? ' puan'}.`);
    const ozet = { radar: (q) => `${q.yildiz.join(', ')} km/sa ile geç.`, rampa: (q) => `${q.yildiz.join(', ')} metre uç.` };
    const kart = (q) => el('article', {}, el('p', {}, el('b', {}, q.ad), yildizlar(e.yildizi(q.id))), el('p', {}, `${TURLER[q.tur].ad}. ${(ozet[q.tur] ?? ((r) => e.ozet(r)))(q)}${rekor(q, e.rekoru(q.id))}`),
      dis.gorevler.aktif ? null : el('div', {}, el('button', { onclick: () => { this.defterKapat(); dis.yolGoster(q); } }, 'Yol göster'), el('button', { onclick: () => { this.defterKapat(); dis.etkinlikGit(q); } }, 'Hemen git')));
    return [gun, ...e.liste.map(kart)];
  }

  garajSayfa(dis) {
    const { gorevler: g } = dis;
    const de = (hata) => { if (hata) dis.duyur(hata); this.defter(dis); };
    return [
      ...ARACLAR.map((a) => {
        const [sahip, secili] = [g.kayit.araclar.includes(a.tur), g.kayit.arac === a.tur];
        return el('article', { className: secili ? 'suren' : '' }, el('p', {}, el('b', {}, a.ad), el('span', {}, sahip ? (secili ? 'Kullanıyorsun' : 'Senin') : `${a.para.toLocaleString('tr-TR')} ₺`)), el('p', {}, `${a.ozet}. En çok ${Math.round(FIZIK[a.tur].enHizli * (1 + (g.kayit.gel[a.tur]?.motor ?? 0) * 0.055) * 3.6)} km/sa.${!sahip && g.seviye < (a.seviye ?? 0) ? ` "${SEVIYELER[a.seviye][1]}" seviyesinde açılır.` : ''}`), secili ? null : el('div', {}, el('button', { onclick: () => de(g.aracAl(a.tur)) }, sahip ? 'Buna geç' : 'Satın al')));
      }),
      ...(g.gecici ? [] : [el('article', {}, el('p', {}, el('b', {}, 'Atölye'), el('span', {}, ARACLAR.find((a) => a.tur === g.kayit.arac).ad)), ...GELISTIRME.map(([ad, yazi, ozet]) => {
        const b = g.gelisme()[ad] ?? 0;
        return el('div', { className: 'gelis' }, el('span', {}, el('b', {}, yazi), ` ${'●'.repeat(b)}${'○'.repeat(3 - b)}`, el('small', {}, ozet)), b < 3 ? el('button', { onclick: () => de(g.gelistir(ad)) }, `${GELISTIRME_PARA[b].toLocaleString('tr-TR')} ₺`) : el('span', {}, 'Tam'));
      }), g.tamirParasi() ? el('div', { className: 'gelis' }, el('span', {}, el('b', {}, 'Tamir'), el('small', {}, `Hasar %${Math.round(dis.araba().hasar)}`)), el('button', { onclick: () => de(g.tamir()) }, `${g.tamirParasi()} ₺`)) : null)]),
      el('article', {}, el('p', {}, el('b', {}, 'Boya'), el('span', {}, `${BOYA_PARA} ₺`)), el('div', { className: 'renkler' }, ...RENKLER.map(([ad, r], i) => { const b = el('button', { title: ad, ariaLabel: ad, className: i === g.kayit.renk ? 'secili' : '', onclick: () => de(g.boya(i)) }); b.style.background = `rgb(${r.map((v) => Math.round(255 * v ** (1 / 2.2))).join()})`; return b; }))),
    ];
  }

  ayarSayfa(dis) {
    return [
      el('article', {}, el('p', {}, el('b', {}, 'Görüntü')), el('p', {}, 'Otomatik, telefonun hızına göre netliği ayarlar. Takılırsa akıcıyı seç.'), el('div', {}, ...KIPLER.map(([ad, yazi]) => el('button', { className: dis.hiz.kip === ad ? 'asil' : '', onclick: () => { dis.hiz.sec(ad); this.defter(dis); } }, yazi)))),
      el('article', {}, el('p', {}, el('b', {}, 'Radyo')), el('div', {}, ...KANALLAR.map(([ad, yazi]) => el('button', { className: dis.kayit.radyo === ad ? 'asil' : '', onclick: () => { dis.radyo(ad); this.defter(dis); } }, yazi)))),
      el('article', {}, el('p', {}, el('b', {}, 'Hava')), el('div', {}, ...[['oto', 'Değişken'], ['acik', 'Açık'], ['yagmur', 'Yağmurlu']].map(([ad, yazi]) => el('button', { className: dis.hava() === ad ? 'asil' : '', onclick: () => { dis.hava(ad); this.defter(dis); } }, yazi)))),
      el('article', {}, el('p', {}, el('b', {}, 'Polis kovalamacası')), el('div', {}, ...[[true, 'Açık'], [false, 'Kapalı']].map(([v, yazi]) => el('button', { className: dis.kayit.polis === v ? 'asil' : '', onclick: () => { dis.polisAyar(v); this.defter(dis); } }, yazi)))),
      el('article', {}, el('p', {}, el('b', {}, 'Tuşlar')), el('p', {}, 'W A S D sür ve yürü, Boşluk el freni ve zıpla, Shift nitro ve koş, E in, bin, otur, sev, T selam ver, K küçük haritayı gizle, R yola dön, C bakış, M radyo, H korna, G defter, Enter konuşmada ilk düğme, Esc çık. Oyun kolu: sol çubuk, tetikler gaz ve fren, A el freni, X nitro, Y in ve bin.')),
      el('article', {}, el('p', {}, el('b', {}, 'Baştan başla')), el('p', {}, 'Para, görevler, arabalar ve elmalar silinir.'), el('div', {}, el('button', { onclick: (e) => { if (!this.emin) { this.emin = true; e.target.textContent = 'Emin misin? Hepsini sil'; return; } this.emin = false; dis.sifirla(); this.defter(dis); } }, 'İlerlemeyi sil'))),
    ];
  }
}

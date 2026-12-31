// Akıcılık: arazinin gereksiz sık ağını seyreltir, oyunda altta kalan katmanları kapatır, çözünürlüğü cihazın hızına uydurur.

/** MapLibre her arazi karesini 128x128 gözle ve üç kez çizer; 60 m'lik karede bu boşa iştir. Yakında göz boyu 30 m, uzakta 100 m dolayında tutulur */
export function araziSeyrelt(harita) {
  const yama = () => {
    const sinif = harita.terrain && Object.getPrototypeOf(harita.terrain);
    if (!sinif?.getTerrainMesh || sinif.seyrek) return;
    const eski = sinif.getTerrainMesh;
    sinif.seyrek = true;
    sinif.getTerrainMesh = function agi(kare, ...ek) {
      const z = kare?.canonical?.z ?? 0;
      const goz = z >= 17 ? 8 : z === 16 ? 16 : z === 15 ? 32 : 48;
      const [boy, bellek] = [this.meshSize, this._meshCache];
      this._agBoy ??= {};
      this.meshSize = goz;
      this._meshCache = goz === boy ? bellek : (this._agBoy[goz] ??= {});
      try { return eski.call(this, kare, ...ek); } finally { this.meshSize = boy; this._meshCache = bellek; }
    };
  };
  harita.on('terrain', yama);
  harita.on('styledata', yama);
  yama();
}

const YERI = 'nigde-goruntu';
export const KIPLER = [['oto', 'Görüntü: otomatik'], ['akici', 'Görüntü: akıcı'], ['net', 'Görüntü: net']];

/** Oyunda çözünürlüğü kare süresine göre ayarlar. olay(basamak): 0 en net; yayalar ve uzaklık da buna uyar */
export class Hiz {
  constructor(harita, dokunmatik) {
    Object.assign(this, { harita, dokunmatik, basamak: 0, sureler: [], bekle: 0 });
    const tam = harita.getPixelRatio();
    this.tam = tam;
    this.oranlar = dokunmatik ? [tam, Math.min(tam, 1.4), Math.min(tam, 1.2), Math.min(tam, 1)] : [tam, Math.min(tam, 1.5), Math.min(tam, 1.2), Math.min(tam, 1), Math.min(tam, 0.8)];
    this.kip = 'oto';
    try { const k = localStorage.getItem(YERI); if (KIPLER.some(([ad]) => ad === k)) this.kip = k; } catch { /* gizli sekme */ }
    this.sonOto = dokunmatik ? 1 : 0;
  }

  yaz() { return KIPLER.find(([ad]) => ad === this.kip)[1]; }

  degistir() {
    this.kip = KIPLER[(KIPLER.findIndex(([ad]) => ad === this.kip) + 1) % KIPLER.length][0];
    try { localStorage.setItem(YERI, this.kip); } catch { /* gizli sekme */ }
    this.basla();
  }

  basla() { this.sureler.length = 0; this.bekle = 2.5; this.artis = 0; this.uygula(this.kip === 'oto' ? this.sonOto : this.kip === 'akici' ? 3 : 0); }

  bitir() { this.uygula(0); }

  uygula(b) {
    this.basamak = Math.min(Math.max(b, 0), this.oranlar.length - 1);
    const oran = this.oranlar[this.basamak];
    if (Math.abs(this.harita.getPixelRatio() - oran) > 0.01) this.harita.setPixelRatio(oran);
  }

  /** ms: son iki kare arasındaki süre */
  kare(ms) {
    if (this.kip !== 'oto' || ms > 400 || document.hidden) return;
    if (this.bekle > 0) { this.bekle -= ms / 1000; return; }
    this.sureler.push(ms);
    if (this.sureler.length < 45) return;
    const orta = this.sureler.sort((p, q) => p - q)[24];
    this.sureler.length = 0;
    if (orta > 25 && this.basamak < this.oranlar.length - 1) {
      this.artis = -6; // düşürdükten sonra geri çıkmakta acele etme
      this.sonOto = this.basamak + 1;
      this.uygula(this.sonOto);
      this.bekle = 1.2;
    } else if (orta < 17.6 && this.basamak > 0 && ++this.artis > 8 && !this.cikti) {
      this.cikti = this.dokunmatik; // telefonda bir kez dener: ısınınca gidip gelmesin
      this.artis = 0;
      this.sonOto = this.basamak - 1;
      this.uygula(this.sonOto);
      this.bekle = 1.2;
    }
  }
}

// Ayrıntılı çizimin altında kalan ya da oyunda işe yaramayan katmanlar
const ALTTA = ['arazi-ortusu', 'park', 'patika', 'ara-kenar', 'ana-kenar', 'ara-yol', 'ana-yol', 'serit', 'demiryolu', 'dere', 'foto-hat', 'foto-nokta', 'yerlesim', 'binalar-secim', 'anitlar'];
export function katmanGizle(harita, gizli, dokunmatik) {
  for (const k of dokunmatik ? [...ALTTA, 'kabartma'] : ALTTA) if (harita.getLayer(k)) harita.setLayoutProperty(k, 'visibility', gizli ? 'none' : 'visible');
}

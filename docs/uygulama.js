import { arabaKur } from './araba.js';
import * as maplibregl from './lib/maplibre-gl.mjs';
import { sehirKatmanlari } from './sehir.js';
import { Isiklar } from './isik.js';
import { araziSeyrelt } from './hiz.js';
import { MAPTILER_ANAHTARI } from './ayar.js';

const $ = (id) => document.getElementById(id);
const SINIR = [[34.3, 37.7], [35.0, 38.2]];
const VERI_SINIRI = [34.53, 37.86, 34.76, 38.03]; // araclar/veri_indir.py ile aynı
const BASLANGIC = { center: [34.6775, 37.9675], zoom: 15.6, pitch: 62, bearing: -25 };

const GUNDUZ = {
  zemin: '#eee8dd', yesil: '#cbd9b0', tarla: '#e6dfc4', su: '#9cc4d6', yol: '#ffffff', ana: '#f6d9a2', asfalt: '#a5a3a0', kenar: '#cfc4b3',
  yaya: '#cdb79c', yazi: '#443c35', hale: '#fffaf2', alcak: '#e2cfb7', orta: '#d3ae8c', yuksek: '#b9805f',
  bilinen: '#a8552f', bilinmeyen: '#ddd8cf', foto: '#176b87', gok: '#9fc6e2', ufuk: '#f3eadc', isik: '#ffffff', siddet: 0.4, golge: '#6b5f4c',
  anit: { tas: '#dcb878', acik: '#ecd9b0', koyu: '#a98a58', golge: '#6d5436', kubbe: '#7fa18e', kursun: '#98a3ab', alem: '#c9992e', kadran: '#fbfaf5' },
};
const GECE = {
  zemin: '#1a2030', yesil: '#1e2f2d', tarla: '#212738', su: '#17364f', yol: '#46506c', ana: '#a37a4a', asfalt: '#343a4d', kenar: '#111623',
  yaya: '#3b435a', yazi: '#e4e0d8', hale: '#141926', alcak: '#3d465f', orta: '#58607c', yuksek: '#8a7f8c',
  bilinen: '#f0a066', bilinmeyen: '#343c52', foto: '#6cc6e4', gok: '#0c1120', ufuk: '#29304a', isik: '#b9c6ff', siddet: 0.3, golge: '#05070d',
  anit: { tas: '#d79a4e', acik: '#efc27c', koyu: '#8a6136', golge: '#4a3322', kubbe: '#5f8f86', kursun: '#7384a0', alem: '#ffd36b', kadran: '#fff6d8' },
};

let gece = false;
let karanlik = 0; // 0 gündüz, 1 gece; oyunda gün batarken arada
let vurgula = false;
// Bu cihazda girilen MapTiler anahtarı, ayar.js içindekinin önüne geçer
const ANAHTAR_YERI = 'maptiler-anahtari';
let anahtar = MAPTILER_ANAHTARI;
try { anahtar = localStorage.getItem(ANAHTAR_YERI) || MAPTILER_ANAHTARI; } catch { /* gizli sekme */ }
// MapTiler fotoğrafı isteğe bağlı: açılmadıkça hiçbir istek gitmez
const NET_YERI = 'maptiler-acik';
let netUydu = false;
try { netUydu = Boolean(anahtar) && localStorage.getItem(NET_YERI) === '1'; } catch { /* gizli sekme */ }
let uydu = true;
let sehirHazir = false;
let hazirKareler = [];
// Ayrıntılı çizilen karelerde aynı binaların sade kutuları gizlenir
const ayrintili = () => sehirHazir && !vurgula;
const uzakSuzgeci = () => ['all', ['has', 'd'], ['!', ['in', ['get', 't'], ['literal', ayrintili() ? hazirKareler : []]]]];
const renk = () => (gece ? GECE : GUNDUZ);

const binaRengi = (r) => (vurgula
  ? ['case', ['==', ['get', 'k'], 1], r.bilinen, r.bilinmeyen]
  // Gündüz çatının rengi; ayrıntılı çizime geçişte renk değişmesin
  : gece ? ['interpolate', ['linear'], ['get', 'h'], 3, r.alcak, 12, r.orta, 30, r.yuksek]
    : ['to-color', ['concat', '#', ['get', 'c']], r.orta]);

const anitRengi = (r) => (gece ? ['match', ['get', 'm'], 9, r.anit.tas, r.anit.kursun] : ['to-color', ['concat', '#', ['get', 'r']], r.anit.tas]);
const anitSuzgeci = () => ['!', ['in', ['get', 't'], ['literal', ayrintili() ? hazirKareler : []]]];

const isik = (r) => ({ anchor: 'map', position: [1.4, 215, 45], color: r.isik, intensity: r.siddet });
// Uyduda ufuk mavimsi puslu; dağlar uzaklaştıkça solar
const ufuk = (r) => (uydu && !gece ? '#c9d6df' : r.ufuk);
const gok = (r) => ({
  'sky-color': uydu && !gece ? '#6fa3d0' : r.gok, 'horizon-color': ufuk(r), 'fog-color': ufuk(r),
  'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.7, 'fog-ground-blend': uydu ? 0.6 : 0.85,
});
const onaltilik = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

// Açık haritada eski yerinde kalmış kurum adları ("gizle") ve doğrulanmış yerleri
const kurumlar = await fetch('veri/kurumlar.geojson').then((y) => (y.ok ? y.json() : Promise.reject(y.status)))
  .catch(() => ({ type: 'FeatureCollection', gizle: [], features: [] }));

function stil() {
  const r = renk();
  const genislik = (a, b, c) => ['interpolate', ['exponential', 1.6], ['zoom'], 11, a, 15, b, 19, c, 22, c * 8];
  // Yaklaştıkça harita renginden asfalta geç
  const asfalt = (c) => (uydu ? (gece ? r.asfalt : '#8b8781') : ['interpolate', ['linear'], ['zoom'], 16, c, 18, r.asfalt]);
  const osm = (id, type, katman, ek) => ({ id, type, source: 'osm', 'source-layer': katman, ...ek });
  const sinif = (...s) => ['match', ['get', 'class'], s, true, false];
  const ana = sinif('motorway', 'trunk', 'primary', 'secondary');
  const ara = sinif('tertiary', 'minor', 'service');
  const ad = ['coalesce', ['get', 'name:tr'], ['get', 'name']];
  const yazi = { 'text-color': r.yazi, 'text-halo-color': r.hale, 'text-halo-width': 1.6 };
  const kutu = { 'fill-extrusion-color': binaRengi(r), 'fill-extrusion-base': ['coalesce', ['get', 'b'], 0], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': true };
  const anitBoya = {
    'fill-extrusion-color': anitRengi(r), 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': true,
  };
  const yuvarlak = { 'line-cap': 'round', 'line-join': 'round' };
  // Uydu açıkken çizim katmanları gizlenir; net görüntüde gölgeler de fotoğraftan gelir
  const net = uydu && netUydu;
  const gizli = new Set([
    ...(uydu ? ['arazi-ortusu', 'park', 'su', 'dere'] : ['uydu']),
  ]);
  // Net fotoğrafta yollar zaten görünür; sokak seviyesinde fotoğraf bulanıklaşınca çizim devreye girer
  const yolSaydam = net ? ['interpolate', ['linear'], ['zoom'], 18, 0, 19.2, 1]
    : uydu ? ['interpolate', ['linear'], ['zoom'], 13, 0.25, 16, 0.9] : 1;
  const s = {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    light: isik(r),
    sky: gok(r),
    terrain: { source: 'arazi', exaggeration: 1 },
    sources: {
      osm: {
        type: 'vector', url: 'https://tiles.openfreemap.org/planet',
        attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
      // Arazi ve gölge için ayrı kaynak: MapLibre ikisinin paylaşılmasını önermiyor
      arazi: dem(), golge: dem(),
      bina: {
        type: 'geojson', data: 'veri/binalar.geojson', generateId: true, tolerance: 0.1,
        attribution: '<a href="https://overturemaps.org">Overture Maps</a>, Microsoft | Çatı sınırları: <a href="https://www.maptiler.com/copyright/">© MapTiler</a> görüntüsünden | Yükseklik: GlobalBuildingAtlas, 3D-GloBFP | Copernicus Sentinel 2026 (değiştirilmiş) | Ağaçlar: Meta, WRI',
      },
      // Kale ve camiler: araclar/anit_modelle.py üretir
      anit: { type: 'geojson', data: 'veri/anitlar.geojson', tolerance: 0 },
      // Yeri resmî kaynaktan doğrulanan kurumlar: araclar/duzeltme.py üretir
      kurum: { type: 'geojson', data: kurumlar },
      foto: {
        type: 'vector', tiles: ['https://api.panoramax.xyz/api/map/{z}/{x}/{y}.mvt'], minzoom: 0, maxzoom: 15,
        attribution: '<a href="https://panoramax.fr">Panoramax</a>',
      },
    },
    layers: [
      { id: 'zemin', type: 'background', paint: { 'background-color': r.zemin } },
      osm('arazi-ortusu', 'fill', 'landcover', { paint: { 'fill-color': ['match', ['get', 'class'], 'farmland', r.tarla, ['wood', 'grass'], r.yesil, r.zemin], 'fill-opacity': 0.8 } }),
      osm('park', 'fill', 'landuse', { filter: sinif('cemetery', 'pitch', 'playground', 'stadium'), paint: { 'fill-color': r.yesil } }),
      {
        id: 'uydu', type: 'raster', source: 'uydu',
        paint: {
          'raster-brightness-max': gece ? 0.35 : 1, 'raster-saturation': gece ? -0.4 : 0,
          // 10 m'lik görüntü yakında bulanıklaşır: zemine karıştır
          'raster-opacity': net ? ['interpolate', ['linear'], ['zoom'], 18.5, 1, 20, 0.55] : ['interpolate', ['linear'], ['zoom'], 15, 1, 17.5, 0.45],
        },
      },
      { id: 'kabartma', type: 'hillshade', source: 'golge', paint: {
        // Uyduda yalnızca gölge: dağların kabartısı belirginleşir, şehirde fotoğraf olduğu gibi kalır
        'hillshade-exaggeration': uydu ? ['interpolate', ['linear'], ['zoom'], 13, 0.45, 16, 0.12] : 0.35,
        'hillshade-shadow-color': uydu ? '#1d2430' : r.golge, 'hillshade-highlight-color': uydu ? 'rgba(255,244,220,0.25)' : r.zemin,
        'hillshade-accent-color': uydu ? 'rgba(0,0,0,0)' : '#000000',
      } },
      osm('su', 'fill', 'water', { paint: { 'fill-color': r.su } }),
      osm('dere', 'line', 'waterway', { paint: { 'line-color': r.su, 'line-width': genislik(0.5, 2, 8) } }),
      osm('patika', 'line', 'transportation', { minzoom: 14, filter: sinif('path', 'track'), paint: { 'line-color': r.yaya, 'line-width': genislik(0.3, 1.2, 6) } }),
      osm('ara-kenar', 'line', 'transportation', { minzoom: 13, filter: ara, layout: yuvarlak, paint: { 'line-color': r.kenar, 'line-width': genislik(0.6, 4.4, 38) } }),
      osm('ana-kenar', 'line', 'transportation', { filter: ana, layout: yuvarlak, paint: { 'line-color': r.kenar, 'line-width': genislik(2, 8.5, 62) } }),
      osm('ara-yol', 'line', 'transportation', { minzoom: 12, filter: ara, layout: yuvarlak, paint: { 'line-color': asfalt(r.yol), 'line-width': genislik(0.3, 3.2, 34) } }),
      osm('ana-yol', 'line', 'transportation', { filter: ana, layout: yuvarlak, paint: { 'line-color': asfalt(r.ana), 'line-width': genislik(1.2, 6.5, 56) } }),
      osm('serit', 'line', 'transportation', { minzoom: 17.5, filter: ana, paint: { 'line-color': '#f4f1ea', 'line-width': genislik(0.1, 0.4, 2), 'line-dasharray': [14, 16] } }),
      osm('demiryolu', 'line', 'transportation', { filter: sinif('rail'), paint: { 'line-color': r.yaya, 'line-width': genislik(0.6, 1.8, 8), 'line-dasharray': [3, 2] } }),
      { id: 'foto-hat', type: 'line', source: 'foto', 'source-layer': 'sequences', minzoom: 11, paint: { 'line-color': r.foto, 'line-width': 3 } },
      { id: 'foto-nokta', type: 'circle', source: 'foto', 'source-layer': 'pictures', minzoom: 13, paint: { 'circle-color': r.foto, 'circle-radius': 7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } },
      {
        id: 'binalar', type: 'fill-extrusion', source: 'bina', minzoom: 13, filter: ['!', ['any', ['has', 'm'], ['has', 'd']]], paint: kutu,
      },
      {
        id: 'binalar-genel', type: 'fill-extrusion', source: 'bina', minzoom: 13, maxzoom: 15, filter: ['has', 'd'], paint: kutu,
      },
      // Yakında yalnızca ayrıntılı çizimi henüz yüklenmemiş kareler
      { id: 'binalar-uzak', type: 'fill-extrusion', source: 'bina', minzoom: 15, filter: uzakSuzgeci(), paint: kutu },
      // Görünmez: ayrıntılı binalara tıklanabilsin diye
      {
        id: 'binalar-secim', type: 'fill-extrusion', source: 'bina', minzoom: 15, filter: ['has', 'd'],
        paint: { 'fill-extrusion-base': ['coalesce', ['get', 'b'], 0], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0 },
      },
      { id: 'anitlar-genel', type: 'fill-extrusion', source: 'anit', minzoom: 13, maxzoom: 15, paint: anitBoya },
      { id: 'anitlar-uzak', type: 'fill-extrusion', source: 'anit', minzoom: 15, filter: anitSuzgeci(), paint: anitBoya },
      {
        id: 'anitlar', type: 'fill-extrusion', source: 'anit', minzoom: 15,
        paint: { 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0 },
      },
      osm('yol-adi', 'symbol', 'transportation_name', { minzoom: 14.5, layout: { 'symbol-placement': 'line', 'text-field': ad, 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11, 19, 16] }, paint: yazi }),
      osm('mekan', 'symbol', 'poi', { minzoom: 15.5, filter: ['all', ['has', 'name'], ['!', ['in', ['get', 'name'], ['literal', kurumlar.gizle]]]], layout: { 'symbol-sort-key': ['get', 'rank'], 'text-field': ad, 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-width': 8, 'text-padding': 12 }, paint: yazi }),
      {
        id: 'kurum', type: 'symbol', source: 'kurum', minzoom: 14.5,
        layout: { 'text-field': ['get', 'ad'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-max-width': 9, 'text-padding': 6 }, paint: yazi,
      },
      osm('yerlesim', 'symbol', 'place', { maxzoom: 16, layout: { 'text-field': ad, 'text-font': ['Noto Sans Bold'], 'text-size': ['match', ['get', 'class'], ['city', 'town'], 19, 13] }, paint: yazi }),
    ],
  };
  if (uydu) s.sources.uydu = uyduKaynagi();
  s.layers = s.layers.filter((k) => !gizli.has(k.id));
  for (const k of s.layers) if (k['source-layer'] === 'transportation') k.paint['line-opacity'] = yolSaydam;
  return s;
}

/* ---- Gündüzden geceye yumuşak geçiş (oyunun saati) ---- */
// İki hâl arası: sayılar ve renkler karışır; biçimi farklı ya da veriye bağlı ifadeler yarıda değişir
const RENKLI = /^#[0-9a-f]{6}$/i;
const veriye = (v) => Array.isArray(v) && (['get', 'has', 'match'].includes(v[0]) || v.some(veriye));
const ayni = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => (typeof v === 'string' && !RENKLI.test(v) ? v === b[i] : Array.isArray(v) ? ayni(v, b[i]) : typeof v === typeof b[i]));
function karistir(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (RENKLI.test(a) && RENKLI.test(b)) {
    const [p, q] = [onaltilik(a), onaltilik(b)];
    return `#${p.map((v, i) => Math.round((v + (q[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('')}`;
  }
  if (!veriye(a) && ayni(a, b)) return a.map((v, i) => karistir(v, b[i], t));
  return t > 0.5 ? b : a;
}
// f'nin gündüz ve gece sonucunu karanlığa göre karıştırır
function ikiHal(f) {
  if (karanlik === 0 || karanlik === 1) return halinde(karanlik === 1, f);
  return karistir(halinde(false, f), halinde(true, f), karanlik);
}
function halinde(h, f) {
  const once = gece;
  gece = h;
  try { return f(); } finally { gece = once; }
}
let uygulanan; // son boyanan karanlık
let iki; // [gündüz, gece] biçemi
/** t: 0-1; null: Gece düğmesindeki hâline dön */
let bulut = 0; // oyunda yağmur havası
function gunes(t, kapali = 0) {
  const dugme = $('gece').getAttribute('aria-pressed') === 'true';
  karanlik = t ?? Number(dugme);
  gece = karanlik > 0.5;
  if (document.body.classList.contains('gece') !== gece) document.body.classList.toggle('gece', gece);
  const adim = Math.round(karanlik * 32) / 32;
  const yeniBulut = Math.round(kapali * 10) / 10;
  if (yeniBulut !== bulut) { bulut = yeniBulut; if (adim === uygulanan) gokYaz(adim); }
  if (adim === uygulanan || !harita.getLayer('zemin')) return; // biçem yenileniyor
  iki ??= [false, true].map((h) => halinde(h, stil));
  const [g, n] = iki;
  for (const [i, k] of g.layers.entries()) {
    if (!harita.getLayer(k.id)) continue;
    for (const [ad, v] of Object.entries(k.paint ?? {})) {
      const w = n.layers[i].paint[ad];
      if (JSON.stringify(v) === JSON.stringify(w)) continue;
      const yeni = karistir(v, w, adim);
      if (JSON.stringify(yeni) !== JSON.stringify(harita.getPaintProperty(k.id, ad))) harita.setPaintProperty(k.id, ad, yeni, { validate: false });
    }
  }
  harita.setLight(arada(g.light, n.light, adim));
  gokYaz(adim);
  uygulanan = adim;
}
const arada = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, karistir(a[k], b[k], t)]));
const griye = (c) => karistir(c, karistir('#939ca3', '#1b1f27', karanlik), bulut * 0.85);
function gokYaz(t) { harita.setSky(Object.fromEntries(Object.entries(arada(iki[0].sky, iki[1].sky, t)).map(([k, v]) => [k, bulut && RENKLI.test(v) ? griye(v) : v]))); if (harita.getLayer('uydu')) { harita.setPaintProperty('uydu', 'raster-brightness-max', (1 - 0.65 * t) * (1 - 0.35 * bulut)); harita.setPaintProperty('uydu', 'raster-saturation', -0.4 * t - 0.45 * bulut * (1 - t)); } }

function uyduKaynagi() {
  if (netUydu) {
    return { type: 'raster', tileSize: 512, url: `https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=${encodeURIComponent(anahtar)}` };
  }
  const [b, g, d, k] = VERI_SINIRI;
  return { type: 'image', url: 'veri/uydu.jpg', coordinates: [[b, k], [d, k], [d, g], [b, g]] };
}

function dem() {
  return {
    // Niğde'de en ayrıntılı karo 12. seviye (Copernicus GLO-30)
    type: 'raster-dem', encoding: 'terrarium', tileSize: 512, maxzoom: 12,
    tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
    attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
  };
}

const harita = new maplibregl.Map({
  container: 'harita', style: stil(), ...BASLANGIC, hash: true,
  maxBounds: SINIR, minZoom: 10, maxZoom: 22.5, maxPitch: 84,
  attributionControl: { compact: true },
  canvasContextAttributes: { antialias: true },
  // Telefonların çok sık pikselli ekranında çizim yükünü azalt
  pixelRatio: Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.75 : 2),
});
window.harita = harita;
araziSeyrelt(harita);
harita.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
harita.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true }), 'top-right');
harita.addControl(new maplibregl.ScaleControl(), 'bottom-right');

/* ---- Şehrin ayrıntılı çizimi ---- */
let sehir;
function sehriEkle() {
  if (!sehir || harita.getLayer('sehir')) return;
  try {
    harita.addLayer(sehir.katmanlar[0], 'foto-hat');
    harita.addLayer(sehir.katmanlar[1], 'yol-adi');
    sehirHazir = true;
  } catch (h) {
    console.warn('Ayrıntılı şehir çizilemedi, sade görünüm kullanılıyor.', h);
    sehir = undefined;
    sehirHazir = false;
  }
  kutulariAyarla();
}
function kutulariAyarla() {
  if (harita.getLayer('binalar-uzak')) harita.setFilter('binalar-uzak', uzakSuzgeci());
  if (harita.getLayer('anitlar-uzak')) harita.setFilter('anitlar-uzak', anitSuzgeci());
}
const veriAl = (ad, tur) => fetch(`veri/${ad}`).then((y) => { if (!y.ok) throw new Error(`${ad}: ${y.status}`); return y[tur](); });
const resimAl = async (ad) => createImageBitmap(await veriAl(ad, 'blob'), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
// Tek resimde alt alta duran doku karelerini ayırır
async function dokulariAl() {
  const r = await resimAl('dokular.webp');
  const n = r.width;
  return Promise.all(Array.from({ length: r.height / n }, (_, i) => createImageBitmap(r, 0, i * n, n, n, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
}
Promise.all([dokulariAl(), new Promise((bitti) => { harita.once('style.load', bitti); })]).then(([dokular]) => {
  sehir = sehirKatmanlari({ o: [34.6775, 37.9675], sinir: VERI_SINIRI, dokular }, () => ({
    gece: karanlik, gorunur: ayrintili(), pus: bulut ? onaltilik(griye(ikiHal(() => ufuk(renk())))) : ikiHal(() => onaltilik(ufuk(renk()))), zemin: !uydu ? 2 : netUydu ? 0 : 1,
    foto: (uydu && netUydu && harita.getSource('uydu')?.tiles?.[0]) || '',
  }), (kareler) => { hazirKareler = kareler; kutulariAyarla(); });
  harita.sehirBekleyen = sehir.bekleyen; // deneme betikleri için
  sehriEkle();
}).catch((h) => console.warn('Şehir verisi yüklenemedi.', h));

harita.once('idle', () => { $('durum').textContent = ''; });
let zaman;
function duyur(metin) {
  clearTimeout(zaman);
  $('durum').textContent = metin;
  zaman = setTimeout(() => { $('durum').textContent = ''; }, 6000);
}
harita.on('error', (e) => {
  console.warn(e.error);
  if (e.sourceId === 'uydu' && netUydu && [401, 403, 429].includes(e.error?.status)) {
    netAyarla(false); // anahtar geçersiz ya da aylık kota doldu
    stiliYenile();
    duyur(e.error.status === 429 ? 'Bu ayki ücretsiz kota dolmuş, daha az ayrıntılı görüntü gösteriliyor.' : 'MapTiler anahtarı kabul edilmedi. “MapTiler fotoğrafı”ndan kontrol et.');
    return;
  }
  if (e.sourceId === 'bina') duyur('Binalar yüklenemedi. Sayfayı yenilemeyi dene.');
  else if (e.sourceId === 'osm') duyur('Yollar yüklenemedi. İnternet bağlantını kontrol et.');
});

// Arazi inmeden kamera oynatılırsa yükseklik sonradan değişir ve görünüm tepede takılı kalır; yollar da yürüyüş için gerekli
const yuklendi = () => ['arazi', 'osm'].every((k) => harita.getSource(k) && harita.isSourceLoaded(k)) && harita.getCenterElevation() > 0;
async function araziyiBekle() {
  const son = performance.now() + 15000;
  while (!yuklendi() && performance.now() < son) await new Promise((r) => { setTimeout(r, 150); });
}

/* ---- Bilgi kartı ---- */
function kart(...parcalar) {
  $('icerik').replaceChildren(...parcalar.filter(Boolean));
  $('kart').hidden = false;
}
function oge(etiket, metin, ozellik = {}) {
  const e = document.createElement(etiket);
  if (metin) e.textContent = metin;
  return Object.assign(e, ozellik);
}
const bag = (metin, href) => oge('a', metin, { href, target: '_blank', rel: 'noopener' });
$('kapat').onclick = () => { $('kart').hidden = true; };

// Yalnızca Google'ın kendi sayfasına bağlantı: buraya Google verisi alınmaz
const googleUydu = ({ lng, lat }) => `https://www.google.com/maps/@?api=1&map_action=map&center=${lat.toFixed(6)},${lng.toFixed(6)}&zoom=19&basemap=satellite`;
const googleSokak = ({ lng, lat }, yon = 0) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${Math.round(yon)}`;
// Sokak görünümü binanın içinden değil, önündeki yoldan binaya bakarak açılsın
const ARACLI = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'];
function yoldanBakis({ lng, lat }) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110950;
  let enYakin = 80, sonuc = [{ lng, lat }, harita.getBearing()];
  for (const { geometry: g } of harita.querySourceFeatures('osm', { sourceLayer: 'transportation', filter: ['in', ['get', 'class'], ['literal', ARACLI]] })) {
    for (const hat of g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) {
      const m = hat.map(([x, y]) => [(x - lng) * kx, (y - lat) * ky]);
      for (let i = 1; i < m.length; i++) {
        const [ax, ay] = m[i - 1], dx = m[i][0] - ax, dy = m[i][1] - ay;
        const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const x = ax + t * dx, y = ay + t * dy, uzak = Math.hypot(x, y);
        if (uzak < enYakin) {
          enYakin = uzak;
          sonuc = [{ lng: lng + x / kx, lat: lat + y / ky }, uzak > 1 ? (Math.atan2(-x, -y) * 180) / Math.PI : harita.getBearing()];
        }
      }
    }
  }
  return sonuc;
}
function googleSatiri(yer) {
  const p = oge('p', 'Google’da bak: ');
  p.append(bag('sokak görünümü', googleSokak(...yoldanBakis(yer))), ' · ', bag('uydu', googleUydu(yer)));
  return p;
}

function binaKarti(p, { lng, lat }) {
  const osm = `https://www.openstreetmap.org/edit#map=19/${lat.toFixed(6)}/${lng.toFixed(6)}`;
  const yukseklik = `${String(p.h).replace('.', ',')} m`;
  kart(
    oge('h2', p.ad || 'Bina'),
    oge('p', p.k ? `Yükseklik: ${yukseklik}${p.f ? ` (${p.f} kat)` : ''}` : p.u
      ? `Yükseklik: yaklaşık ${yukseklik}, ${Math.max(1, Math.round(p.h / 3.2))} kat (uydu ölçümü)`
      : `Yükseklik: yaklaşık ${yukseklik} (tahmin)`),
    oge('p', `Taban alanı: ${p.a.toLocaleString('tr')} m²`),
    p.d && oge('p', p.d === 3 ? 'Kat sayısı, renkler ve balkon düzeni sokak görüntüsüne bakılarak modellendi. Ölçüler yaklaşıktır.' : p.d === 2 ? 'Çatı rengi uydu görüntüsünden alındı. Pencere, balkon ve cephe rengi temsilidir.' : 'Çatı, pencere ve renkler temsilidir.', { className: 'soluk' }),
    !p.k && oge('p', 'Bu binanın kat sayısı açık veride yok. Biliyorsan OpenStreetMap’e ekleyebilirsin; veri yenilendiğinde burada da görünür.', { className: 'soluk' }),
    googleSatiri({ lng, lat }),
    bag(p.k ? 'OpenStreetMap’te düzenle' : 'Kat sayısını ekle', osm),
  );
}

// Bazı sunucularda küçük kopya eksik olabiliyor: sırayla diğer boyutları dene
function fotoOgesi(boyutlar, alt) {
  const adresler = ['sd', 'hd', 'thumb'].map((b) => boyutlar[b]?.href).filter(Boolean);
  const img = oge('img', '', { alt });
  img.onerror = () => {
    if (adresler.length) img.src = adresler.shift();
    else img.replaceWith(oge('p', 'Fotoğraf dosyası şu anda kaynağında bulunamıyor.'));
  };
  img.src = adresler.shift();
  return img;
}

function anitKarti(p, yer) {
  kart(
    oge('h2', p.ad || (p.tur ?? 'Cami')),
    p.bilgi && oge('p', p.bilgi),
    oge('p', p.kaynak
      ? 'Taban, çatı ve kubbe uydu fotoğrafından; ölçüler yayımlanmış kaynaktan. Cephe süsleri ve kaynakta yazmayan yükseklikler yaklaşıktır.'
      : 'Taban, çatı ve kubbe uydu fotoğrafından ölçüldü. Yükseklik, cephe ve minare yaklaşıktır.', { className: 'soluk' }),
    googleSatiri(yer),
    p.kaynak && bag('Yapının kaynağı', p.kaynak),
  );
}

async function fotoKarti(id) {
  kart(oge('h2', 'Sokak fotoğrafı'), oge('p', 'Yükleniyor…'));
  try {
    const y = await fetch(`https://api.panoramax.xyz/api/search?ids=${encodeURIComponent(id)}`);
    if (!y.ok) throw new Error(y.status);
    const f = (await y.json()).features[0];
    const tarih = new Date(f.properties.datetime).toLocaleDateString('tr', { year: 'numeric', month: 'long' });
    const cekenler = (f.providers || []).map((s) => s.name).filter(Boolean).join(', ');
    kart(
      oge('h2', 'Sokak fotoğrafı'),
      fotoOgesi(f.assets, `Sokak fotoğrafı, ${tarih}`),
      oge('p', [tarih, cekenler, f.properties.license].filter(Boolean).join(' · '), { className: 'soluk' }),
      bag('Büyük ve 360° görünüm', `https://api.panoramax.xyz/#focus=pic&pic=${encodeURIComponent(id)}`),
    );
  } catch (h) {
    console.warn(h);
    kart(oge('h2', 'Sokak fotoğrafı'), oge('p', 'Fotoğraf alınamadı. Biraz sonra yeniden dene.'));
  }
}

harita.on('click', (e) => {
  if (araba.suruyor) return;
  const kutu = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]];
  const foto = harita.queryRenderedFeatures(kutu, { layers: ['foto-nokta'] })[0];
  if (foto) return fotoKarti(foto.properties.id);
  const yapi = harita.queryRenderedFeatures(e.point, { layers: ['anitlar', 'anitlar-genel', 'binalar', 'binalar-genel', 'binalar-uzak', 'binalar-secim'] })[0];
  if (yapi?.layer.id.startsWith('anitlar')) return anitKarti(yapi.properties, e.lngLat);
  if (yapi) return binaKarti(yapi.properties, e.lngLat);
  $('kart').hidden = true;
});
for (const k of ['binalar', 'binalar-genel', 'binalar-uzak', 'binalar-secim', 'anitlar', 'anitlar-genel', 'foto-nokta']) {
  harita.on('mouseenter', k, () => { harita.getCanvas().style.cursor = 'pointer'; });
  harita.on('mouseleave', k, () => { harita.getCanvas().style.cursor = ''; });
}

/* ---- Görünüm düğmeleri ---- */
function stiliYenile() {
  uygulanan = iki = undefined;
  harita.setStyle(stil());
  harita.once('styledata', sehriEkle);
  uyduArayuzu();
}
function netAyarla(acik) {
  netUydu = acik && Boolean(anahtar);
  try { localStorage.setItem(NET_YERI, netUydu ? '1' : ''); } catch { /* gizli sekme: yalnızca bu açılışta geçerli */ }
}
function uyduArayuzu() {
  $('uydu').setAttribute('aria-pressed', uydu);
  $('maptiler').hidden = !(uydu && netUydu);
  if (uydu && netUydu) $('maptiler').firstElementChild.src = 'https://api.maptiler.com/resources/logo.svg';
  $('net').hidden = !uydu;
}
$('uydu').onclick = () => {
  uydu = !uydu;
  stiliYenile();
};
uyduArayuzu();
// Yürürken sokak görünümü, yukarıdan bakarken uydu
$('google').onclick = () => {
  const yer = harita.getCenter();
  window.open(yuruyor ? googleSokak(yer, harita.getBearing()) : googleUydu(yer), '_blank', 'noopener');
};
$('gece').onclick = () => {
  gece = !gece;
  karanlik = Number(gece);
  document.body.classList.toggle('gece', gece);
  $('gece').setAttribute('aria-pressed', gece);
  stiliYenile();
};
$('net').onclick = () => {
  const giris = oge('input', '', { value: anahtar, placeholder: 'Anahtarı yapıştır', autocomplete: 'off', spellcheck: false });
  giris.setAttribute('aria-label', 'MapTiler anahtarı');
  const form = oge('form');
  form.append(giris, oge('button', 'Kaydet', { type: 'submit', id: 'kaydet' }));
  form.onsubmit = (e) => {
    e.preventDefault();
    const yeni = giris.value.trim();
    anahtar = yeni || MAPTILER_ANAHTARI;
    netAyarla(true);
    try { localStorage.setItem(ANAHTAR_YERI, yeni); } catch { duyur('Bu tarayıcı anahtarı saklamıyor, sayfa kapanınca silinir.'); }
    $('kart').hidden = true;
    stiliYenile();
  };
  const dugme = oge('button', netUydu ? 'Fotoğrafı kapat' : 'Fotoğrafı aç', { type: 'button', id: 'net-ac' });
  dugme.onclick = () => { netAyarla(!netUydu); $('kart').hidden = true; stiliYenile(); };
  kart(
    oge('h2', 'MapTiler uydu fotoğrafı'),
    oge('p', 'İsteğe bağlı. Açarsan çizilmiş zeminin yerine MapTiler’ın gerçek uydu fotoğrafı gelir ve aylık ücretsiz kotandan harcar.'),
    anahtar && dugme,
    oge('p', 'Başka bir anahtar kullanacaksan yapıştır. Yalnızca bu cihazda saklanır; boş kaydedersen silinir.', { className: 'soluk' }),
    form,
    bag('Ücretsiz anahtar al', 'https://cloud.maptiler.com/account/keys/'),
  );
};
$('tahmin').onclick = async () => {
  vurgula = !vurgula;
  $('tahmin').setAttribute('aria-pressed', vurgula);
  for (const k of ['binalar', 'binalar-genel', 'binalar-uzak']) harita.setPaintProperty(k, 'fill-extrusion-color', binaRengi(renk()));
  kutulariAyarla();
  if (!vurgula) return;
  const b = await (await fetch('veri/bilgi.json')).json();
  duyur(`${b.bina.toLocaleString('tr')} binanın ${b.yuksekligi_bilinen} tanesinde kayıtlı yükseklik var (koyu renkli). Diğerleri uydu ölçümü ya da tahmin.`);
};

/* ---- Arama ---- */
const sade = (s) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const TUR = { bina: 'Bina', yol: 'Yol', kurum: 'Kurum' };
let dizin;
const dizinYukle = () => (dizin ??= fetch('veri/arama.json')
  .then((y) => { if (!y.ok) throw new Error(y.status); return y.json(); })
  .then((d) => d.map((k) => [sade(k[0]), k]))
  .catch((h) => { dizin = undefined; throw h; }));

let sonGidis = 0;
async function git(x, y) {
  if (yuruyor) yuruyusuBitir();
  araba.bitir(false);
  $('sonuc').hidden = true;
  const bu = ++sonGidis;
  await araziyiBekle();
  if (bu !== sonGidis) return; // bu arada başka yer seçildi
  harita.flyTo({ center: [x, y], zoom: 17.5, pitch: 60, duration: 2200 });
  isaret.setLngLat([x, y]).addTo(harita);
}
const isaret = new maplibregl.Marker({ color: '#a8552f' });

$('ara').oninput = async () => {
  const s = sade($('ara').value.trim());
  if (s.length < 2) { $('sonuc').hidden = true; if (!s) isaret.remove(); return; }
  let d;
  try { d = await dizinYukle(); } catch { return duyur('Arama listesi yüklenemedi.'); }
  if (s !== sade($('ara').value.trim())) return;
  const bulunan = d.filter(([a]) => a.includes(s))
    .sort((a, b) => b[0].startsWith(s) - a[0].startsWith(s) || a[0].length - b[0].length).slice(0, 12);
  $('sonuc').replaceChildren(...(bulunan.length ? bulunan.map(([, [ad, tur, x, y]]) => {
    const li = oge('li');
    const b = oge('button', ad);
    b.append(oge('small', TUR[tur] || 'Mekân'));
    b.onclick = () => { $('ara').value = ad; git(x, y); };
    li.append(b);
    return li;
  }) : [oge('p', 'Sonuç bulunamadı.')]));
  $('sonuc').hidden = false;
};
$('ara').onkeydown = (e) => {
  if (e.key === 'Enter') $('sonuc').querySelector('button')?.click();
  if (e.key === 'Escape') $('sonuc').hidden = true;
};
document.addEventListener('pointerdown', (e) => { if (!$('arama').contains(e.target)) $('sonuc').hidden = true; });

fetch('veri/yerler.json').then((y) => y.json()).then((yerler) => {
  for (const [ad, x, y] of yerler) $('yerler').append(oge('option', ad, { value: `${x},${y}` }));
}).catch(console.warn);
$('yerler').onchange = (e) => {
  if (e.target.value) git(...e.target.value.split(',').map(Number));
  e.target.value = '';
};

/* ---- Sokakta gezme ---- */
let yuruyor = false;
let onceki = 0;
const basili = new Set();
const TUSLAR = { ArrowUp: 'ileri', w: 'ileri', ArrowDown: 'geri', s: 'geri', ArrowLeft: 'sol', a: 'sol', ArrowRight: 'sag', d: 'sag' };

function adim(t) {
  if (!yuruyor) return;
  const dt = Math.min((t - onceki) / 1000, 0.1);
  onceki = t;
  const ileri = basili.has('ileri') - basili.has('geri');
  const don = basili.has('sag') - basili.has('sol');
  if (ileri || don) {
    const yon = harita.getBearing() + don * 70 * dt;
    const m = ileri * 14 * dt;
    const { lng, lat } = harita.getCenter();
    const a = (yon * Math.PI) / 180;
    harita.jumpTo({
      bearing: yon,
      center: [lng + (m * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (m * Math.cos(a)) / 110950],
    });
  }
  requestAnimationFrame(adim);
}
function yuruyusuBitir() {
  yuruyor = false;
  document.body.classList.remove('yuruyor');
  basili.clear();
  $('yuru').setAttribute('aria-pressed', false);
  $('yon').hidden = true;
  harita.keyboard.enable();
}
$('yuru').onclick = async () => {
  $('yuru').blur();
  if (yuruyor) {
    yuruyusuBitir();
    harita.easeTo({ zoom: 16.5, pitch: 60, duration: 1200 });
    return;
  }
  yuruyor = true;
  document.body.classList.add('yuruyor');
  // Kaynak yazısı yürüme düğmelerini örtmesin; (i) düğmesiyle yine açılır
  document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  $('yuru').setAttribute('aria-pressed', true);
  $('yon').hidden = false;
  harita.keyboard.disable();
  const bu = ++sonGidis;
  if (!yuklendi()) duyur('Yollar yükleniyor, birazdan sokağa ineceksin.');
  await araziyiBekle();
  if (!yuruyor || bu !== sonGidis) return; // beklerken vazgeçildi
  // En yakın yolun üstünden başla, bina içinde kalma
  const o = harita.project(harita.getCenter());
  const yollar = harita.queryRenderedFeatures([[o.x - 150, o.y - 150], [o.x + 150, o.y + 150]], { layers: ['ara-yol', 'ana-yol'] });
  harita.easeTo({ ...yolaOturt(yollar), zoom: 21.8, pitch: 82, duration: 1800 });
  duyur('Ok tuşları veya W A S D ile yürü. Telefonda sağ alttaki düğmeleri kullan.');
  onceki = performance.now();
  requestAnimationFrame(adim);
};
function yolaOturt(yollar) {
  const m = harita.getCenter();
  const kx = Math.cos((m.lat * Math.PI) / 180);
  let en = Infinity;
  let sonuc = {};
  for (const y of yollar) {
    const g = y.geometry;
    for (const hat of g.type === 'LineString' ? [g.coordinates] : g.coordinates) {
      for (let i = 1; i < hat.length; i++) {
        const [ax, ay] = hat[i - 1];
        const dx = (hat[i][0] - ax) * kx;
        const dy = hat[i][1] - ay;
        const boy = dx * dx + dy * dy;
        if (!boy) continue;
        const px = (m.lng - ax) * kx;
        const py = m.lat - ay;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / boy));
        const uzak = (px - t * dx) ** 2 + (py - t * dy) ** 2;
        if (uzak < en) {
          en = uzak;
          sonuc = { center: [ax + (t * dx) / kx, ay + t * dy], bearing: (Math.atan2(dx, dy) * 180) / Math.PI };
        }
      }
    }
  }
  return sonuc;
}
/* ---- Araba sürme (docs/araba.js) ---- */
// Noktanın üstünde olduğu caddenin adı
function yolAdi([lng, lat]) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  let [en, ad] = [22, ''];
  for (const { geometry: g, properties: o } of harita.querySourceFeatures('osm', { sourceLayer: 'transportation_name', filter: ['has', 'name'] })) {
    for (const hat of g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) {
      for (let i = 1; i < hat.length; i++) {
        const [ax, ay] = [(hat[i - 1][0] - lng) * kx, (hat[i - 1][1] - lat) * 110950];
        const [dx, dy] = [(hat[i][0] - hat[i - 1][0]) * kx, (hat[i][1] - hat[i - 1][1]) * 110950];
        const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const uzak = Math.hypot(ax + t * dx, ay + t * dy);
        if (uzak < en) [en, ad] = [uzak, o['name:tr'] ?? o.name];
      }
    }
  }
  return ad;
}
// Trafik ışıkları her zaman yanar; oyunda zamanı araba.js ilerletir
const isikVerisi = veriAl('isik.json', 'json').then(({ kavsak, hat }) => ({ isiklar: new Isiklar({ kavsak }), hat }))
  .catch((h) => { console.warn('Trafik ışıkları yüklenemedi.', h); return null; });
isikVerisi.then((v) => {
  if (!v) return;
  let once = '';
  let son = performance.now();
  setInterval(() => {
    const simdi = performance.now();
    if (!araba.suruyor) {
      v.isiklar.zaman += Math.min(2, (simdi - son) / 1000);
      if (sehir && !v.kondu) { v.kondu = true; sehir.dikmeler(v.isiklar); harita.triggerRepaint(); }
      if (harita.getZoom() > 16) { // yalnızca bir ışık değişince yeniden çiz
        const hal = v.isiklar.kollar.map((k) => v.isiklar.renk(k)).join('');
        if (hal !== once) { once = hal; harita.triggerRepaint(); }
      }
    }
    son = simdi;
  }, 500);
});
const araba = arabaKur({
  harita, o: [34.6775, 37.9675], sinir: VERI_SINIRI, sehir: () => sehir, duyur, yolAdi, isikVerisi, gunes, geceMi: () => $('gece').getAttribute('aria-pressed') === 'true',
  async bekle() {
    if (harita.getZoom() < 15) harita.jumpTo({ zoom: 16 }); // uzaktan bakarken yolların hepsi inmez
    await new Promise((r) => { setTimeout(r, 100); });
    await araziyiBekle();
  },
});
window.araba = araba;
$('araba').onclick = () => {
  $('araba').blur();
  if (vurgula) return duyur('Araba için önce tahmini yükseklikleri kapat.');
  if (yuruyor) yuruyusuBitir();
  sonGidis++;
  araba.basla();
};

// Sol üstteki menü gizlenebilir; seçim bu tarayıcıda hatırlanır
const MENU_YERI = 'nigde-menu-gizli';
function menuGoster(acik, odakla = true) {
  $('ust').hidden = !acik;
  $('menu').hidden = acik;
  $('menu').setAttribute('aria-expanded', acik);
  if (odakla) $(acik ? 'gizle' : 'menu').focus({ focusVisible: false });
  try { localStorage.setItem(MENU_YERI, acik ? '' : '1'); } catch { /* gizli sekme */ }
}
$('gizle').onclick = () => menuGoster(false);
$('menu').onclick = () => menuGoster(true);
try { if (localStorage.getItem(MENU_YERI)) menuGoster(false, false); } catch { /* gizli sekme */ }
addEventListener('keydown', (e) => {
  if (araba.suruyor || e.key.toLowerCase() !== 'm' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  menuGoster($('ust').hidden);
});
addEventListener('keydown', (e) => {
  if (!yuruyor || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'Escape') return $('yuru').click();
  const t = TUSLAR[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (t) { e.preventDefault(); basili.add(t); }
});
addEventListener('keyup', (e) => basili.delete(TUSLAR[e.key.length === 1 ? e.key.toLowerCase() : e.key]));
addEventListener('blur', () => basili.clear());
for (const b of $('yon').children) {
  b.onpointerdown = (e) => { e.preventDefault(); basili.add(b.dataset.tus); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => basili.delete(b.dataset.tus);
  b.oncontextmenu = (e) => e.preventDefault();
}

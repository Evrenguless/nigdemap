// Arka plan işçisi: karenin dosyalarını indirir, ağlarını kurar ve resmini böler. Ana sayfa takılmaz.
import { BOYUT, kareyiKur } from './orgu.js';
import { agBolumle, agacBolumle } from './bolum.js';

const PAY = 4; // m; araclar/sehir_zemin.py ile aynı
const EN = 1000 + 2 * PAY;
const SECENEK = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
const al = async (ad, tur) => {
  const y = await fetch(`./veri/${ad}`);
  if (!y.ok) throw new Error(`${ad}: ${y.status}`);
  return y[tur]();
};
let anit;
let cephe;

onmessage = async ({ data: { ad, istek } }) => {
  try {
    anit ??= al('anit.json', 'json').catch((h) => { anit = undefined; throw h; });
    cephe ??= al('cephe.json', 'json').catch((h) => { cephe = undefined; throw h; });
    const [veri, resim, a, c, sokak] = await Promise.all([
      al(`kare/${ad}.json`, 'json'),
      istek.ana && al(`kare/${ad}.webp`, 'blob').then((b) => createImageBitmap(b, SECENEK)),
      anit,
      cephe,
      istek.ayrinti && al(`sokak/${ad}.json`, 'json').catch(() => null), // olmazsa sokak eşyasız çizilir
    ]);
    veri.sokak = sokak;
    const cikti = kareyiKur(...ad.split('_').map(Number), veri, a, c, istek);
    const [i, j] = ad.split('_').map(Number);
    for (const [k, adim] of [[cikti.ana, BOYUT], [cikti.ince, BOYUT], [cikti.cizgi, 36]]) if (k) agBolumle(Object.assign(k, { i, j }), adim);
    if (cikti.agac) { const { agac, bolum } = agacBolumle(cikti.agac); Object.assign(cikti, { agac, agacBolum: bolum }); }
    if (resim) {
      const kes = (x, y, n) => createImageBitmap(resim, x, y, n, n, SECENEK);
      cikti.yuzey = await Promise.all([kes(0, 0, EN), kes(0, 2 * EN, EN / 2), kes(0, EN, EN), kes(EN / 2, 2 * EN, EN / 2)]);
      resim.close();
    }
    const aktar = [cikti.ana, cikti.ince, cikti.cizgi].filter(Boolean).flatMap((k) => [k.kose.buffer ?? k.kose, k.dizin.buffer]);
    if (cikti.tabela) aktar.push(cikti.tabela.kose.buffer, cikti.tabela.dizin.buffer, cikti.tabela.yazi.buffer);
    for (const k of [cikti.zemin, cikti.agac, cikti.esya?.yer]) if (k) aktar.push(k.buffer);
    postMessage({ ad, istek, cikti }, [...aktar, ...(cikti.yuzey ?? [])]);
  } catch (h) {
    postMessage({ ad, istek, hata: String(h) });
  }
};

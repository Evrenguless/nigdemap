// Arabayla gezerken çarpılacak şeyler: karenin binaları, duvarları, direkleri, ağaçları ve park etmiş arabaları. Arka planda çalışır.
// Çıktı: çokgenler [x0, y0, x1, y1, ...] ve daireler [x, y, r] (yerel metre). İlk `yuksek` çokgen binadır: kamera da içinden geçmez.
const al = async (ad) => { const y = await fetch(`./veri/${ad}`); if (!y.ok) throw new Error(`${ad}: ${y.status}`); return y.json(); };
const YARICAP = { 0: 0.2, 1: 0.2, 2: 0.55, 3: 0.3, 4: 0.15, 9: 0.9, 11: 0.2, 12: 0.7, 15: 2.9, 16: 0.2, 17: 5.4, 18: 1.65, 19: 0.12, 20: 0.35, 21: 0.15, 22: 0.22, 23: 0.12, 24: 0.45, 26: 0.8, 27: 1.2 };
const KUTU = { 5: [4.45, 1.78], 6: [4.02, 1.75], 7: [4.4, 1.83], 28: [3, 0.16] }; // park etmiş arabalar ve çit
let cephe;
let anit;

const kutu = (x, y, a, boy, en) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([i, j]) => [x + (c * boy * i - s * en * j) / 2, y + (s * boy * i + c * en * j) / 2]);
};

onmessage = async ({ data: { ad, o, kx, ky } }) => {
  try {
    cephe ??= al('cephe.json').catch(() => []);
    anit ??= al('anitlar.geojson').then((g) => g.features).catch(() => []);
    const [veri, sokak, c, a] = await Promise.all([al(`kare/${ad}.json`), al(`sokak/${ad}.json`).catch(() => ({ e: [] })), cephe, anit]);
    const cokgen = veri.bina.map((b) => b[6].map((v) => v / 10));
    for (const b of c) if (b.t === ad) for (const k of b.kutle) if (k.z[0] < 1.5 && k.z[1] > 0.4) cokgen.push(k.h.flat());
    for (const f of a) {
      if (f.properties.t !== ad || f.properties.b > 1.5 || f.properties.h < 0.4) continue;
      for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) cokgen.push(p[0].slice(0, -1).flatMap(([x, y]) => [(x - o[0]) * kx, (y - o[1]) * ky]));
    }
    const yuksek = cokgen.length;
    const d = veri.duvar ?? [];
    for (let i = 0; i < d.length; i += 6) {
      const [ax, ay, bx, by] = d.slice(i, i + 4).map((v) => v / 10);
      cokgen.push(kutu((ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), 0.22));
    }
    const daire = [];
    const bank = [];
    for (const t of [veri.agac, veri.sira ?? []]) for (let i = 0; i < t.length; i += 3) daire.push([t[i] / 10, t[i + 1] / 10, 0.28]);
    for (let i = 0; i < sokak.e.length; i += 4) {
      const [x, y, aci, tur] = [sokak.e[i] / 10, sokak.e[i + 1] / 10, (sokak.e[i + 2] * Math.PI) / 1800, sokak.e[i + 3]];
      if (tur === 2) bank.push([x, y, aci]);
      if (YARICAP[tur]) daire.push([x, y, YARICAP[tur]]);
      else if (KUTU[tur]) cokgen.push(kutu(x, y, aci, ...KUTU[tur]));
    }
    postMessage({ ad, cokgen, daire, bank, yuksek });
  } catch (h) {
    postMessage({ ad, hata: String(h) });
  }
};

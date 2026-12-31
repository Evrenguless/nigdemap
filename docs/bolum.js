// Karenin ağını 125 m'lik bölümlere ayırır: ekranda olmayan bölümler hiç çizilmez. Arka plan işçisinde çalışır.
export const BOL = 8; // bir kenarda bölüm sayısı
const KARE = 1000;
const EN = KARE / BOL;
export const BOLUM_ALAN = 8; // ilk, adet, x0, y0, z0, x1, y1, z1

// n parçayı bölümüne göre sıralar. Döner: { sira: eski numaralar, sinir: bölüm başına ilk parça }
function sirala(n, bolumu) {
  const sinir = new Uint32Array(BOL * BOL + 1);
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i++) { b[i] = bolumu(i); sinir[b[i] + 1]++; }
  for (let i = 0; i < BOL * BOL; i++) sinir[i + 1] += sinir[i];
  const yer = sinir.slice();
  const sira = new Uint32Array(n);
  for (let i = 0; i < n; i++) sira[yer[b[i]]++] = i;
  return { sira, sinir };
}
const goz = (x, y) => {
  const [i, j] = [x, y].map((v) => Math.min(BOL - 1, Math.max(0, Math.floor((v - Math.floor(v / KARE) * KARE) / EN))));
  return j * BOL + (j % 2 ? BOL - 1 - i : i); // yılan gibi: komşu bölümler belleğin de komşusu
};

function kutular(sinir, nokta) {
  const c = [];
  for (let b = 0; b < BOL * BOL; b++) {
    if (sinir[b] === sinir[b + 1]) continue;
    const k = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = sinir[b]; i < sinir[b + 1]; i++) nokta(i, (x, y, z) => { k[0] = Math.min(k[0], x); k[1] = Math.min(k[1], y); k[2] = Math.min(k[2], z); k[3] = Math.max(k[3], x); k[4] = Math.max(k[4], y); k[5] = Math.max(k[5], z); });
    c.push(sinir[b], sinir[b + 1] - sinir[b], ...k);
  }
  return new Float32Array(c);
}

/** ag: { kose: ArrayBuffer ya da dizi, dizin: Uint32Array }; adim: köşenin bayt sayısı. Dizini yerinde sıralar, bölümleri (üçgen sayısıyla) ekler */
export function agBolumle(ag, adim) {
  const v = new Float32Array(ag.kose.buffer ?? ag.kose);
  const a = adim / 4;
  const { dizin } = ag;
  const n = dizin.length / 3;
  const { sira, sinir } = sirala(n, (i) => {
    const [p, q, r] = [dizin[i * 3] * a, dizin[i * 3 + 1] * a, dizin[i * 3 + 2] * a];
    return bolumOrta((v[p] + v[q] + v[r]) / 3, (v[p + 1] + v[q + 1] + v[r + 1]) / 3, ag);
  });
  const yeni = new Uint32Array(dizin.length);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) yeni[i * 3 + k] = dizin[sira[i] * 3 + k];
  ag.dizin = yeni;
  ag.bolum = kutular(sinir, (i, f) => { for (let k = 0; k < 3; k++) { const p = yeni[i * 3 + k] * a; f(v[p], v[p + 1], v[p + 2]); } });
}
// Karenin dışına taşan köşe en yakın bölüme düşer
function bolumOrta(x, y, { i, j }) { return goz(Math.min(Math.max(x, i * KARE), (i + 1) * KARE - 0.01), Math.min(Math.max(y, j * KARE), (j + 1) * KARE - 0.01)); }

/** Ağaçlar [x, y, z, boy]: sıralanmış dizi ve bölümleri */
export function agacBolumle(agac) {
  const n = agac.length / 4;
  const { sira, sinir } = sirala(n, (i) => goz(agac[i * 4], agac[i * 4 + 1]));
  const yeni = new Float32Array(agac.length);
  for (let i = 0; i < n; i++) yeni.set(agac.subarray(sira[i] * 4, sira[i] * 4 + 4), i * 4);
  return { agac: yeni, bolum: kutular(sinir, (i, f) => { const [x, y, z, h] = yeni.subarray(i * 4, i * 4 + 4); const b = h % 100; f(x - b * 0.5, y - b * 0.5, z); f(x + b * 0.5, y + b * 0.5, z + b * 1.15); }) };
}

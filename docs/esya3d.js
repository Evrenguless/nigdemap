// Oyunun kendi eşyaları: görev verenlerin tezgâhları, taşınan yükler, yarış kapısı, yön oku, taksi levhası, havai fişek.
// Hepsi oyun için uydurulmuştur; gerçek bir dükkânı göstermez. Model ortası sıfırda, +x önü, metre. Çizimi docs/sehir.js.
import { Dikme } from './isik.js';
import { HAYVAN_MODEL } from './hayvan3d.js';

const [AHSAP, KOYU, DEMIR, BEYAZ, KIRMIZI, YESIL, SARI, LACI, KREM, LASTIK] = [[0.5, 0.34, 0.19], [0.27, 0.18, 0.11], [0.36, 0.38, 0.4], [0.88, 0.87, 0.84], [0.62, 0.1, 0.09], [0.16, 0.42, 0.2], [0.93, 0.68, 0.08], [0.07, 0.16, 0.38], [0.84, 0.76, 0.6], [0.05, 0.05, 0.055]];
const PARLAK = (r, g, b) => [10 + r, 10 + g, 10 + b]; // ışıklandırılmadan, olduğu gibi görünür

const HARF = {
  A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '01111 10000 10000 10000 01111', D: '11110 10001 10001 10001 11110', E: '11111 10000 11110 10000 11111',
  F: '11111 10000 11110 10000 10000', G: '01111 10000 10011 10001 01111', H: '10001 10001 11111 10001 10001', I: '1 1 1 1 1', K: '10010 10100 11000 10100 10010', L: '1000 1000 1000 1000 1111', M: '10001 11011 10101 10001 10001',
  N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110', P: '11110 10001 11110 10000 10000', R: '11110 10001 11110 10010 10001', S: '01111 10000 01110 00001 11110', T: '11111 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 01110', V: '10001 10001 10001 01010 00100', Y: '10001 01010 00100 00100 00100', Z: '11111 00010 00100 01000 11111', ' ': '00 00 00 00 00',
};
const EK = { İ: ['I', 'ust1'], Ğ: ['G', 'ust3'], Ö: ['O', 'ust2'], Ü: ['U', 'ust2'], Ç: ['C', 'alt'], Ş: ['S', 'alt'] };

class Esya extends Dikme {
  constructor() { super(); this.yerlestir(0, 0, 0, 0); }

  // Dönel cisim: [[z, yarıçap, renk]] aşağıdan yukarı, n kenarlı
  torna(cx, cy, halka, n = 10) {
    for (let i = 1; i < halka.length; i++) {
      const [[z0, r0], [z1, r1, renk]] = [halka[i - 1], halka[i]];
      const egim = (r0 - r1) / Math.hypot(z1 - z0, r0 - r1 || 1e-6);
      for (let k = 0; k < n; k++) {
        const [a, b] = [(k * 2 * Math.PI) / n, ((k + 1) * 2 * Math.PI) / n];
        const p = (t, r, z) => [cx + r * Math.cos(t), cy + r * Math.sin(t), z];
        const m = (a + b) / 2;
        const y = Math.sqrt(Math.max(0, 1 - egim * egim));
        this.yuz([p(a, r0, z0), p(b, r0, z0), p(b, r1, z1), p(a, r1, z1)], [Math.cos(m) * y, Math.sin(m) * y, egim], renk);
      }
    }
  }

  // İnce ip: iki çapraz şerit
  cizgi(a, b, r, renk) {
    const e = [0, 1, 2].map((i) => b[i] - a[i]);
    for (const u of [[0, 0, r], Math.abs(e[1]) > Math.abs(e[0]) ? [r, 0, 0] : [0, r, 0]]) for (const s of [1, -1]) this.yuz([a, b].flatMap((p, i) => (i ? [1, -1] : [-1, 1]).map((k) => p.map((v, q) => v + u[q] * k))), [s * u[2] / r, s * u[0] / r, s * (u[0] || u[1]) / r], renk);
  }

  // Yatay eksenli tekerlek (ekseni y)
  teker(x, y, z, r, en) {
    for (let k = 0; k < 14; k++) {
      const [a, b] = [(k * Math.PI) / 7, ((k + 1) * Math.PI) / 7];
      const p = (t, q, s) => [x + q * Math.cos(t), y + s, z + q * Math.sin(t)];
      const m = (a + b) / 2;
      this.yuz([p(a, r, -en), p(b, r, -en), p(b, r, en), p(a, r, en)], [Math.cos(m), 0, Math.sin(m)], LASTIK);
      for (const s of [-1, 1]) { this.yuz([p(a, r, en * s), p(b, r, en * s), p(b, r * 0.6, en * s), p(a, r * 0.6, en * s)], [0, s, 0], LASTIK); this.yuz([p(a, r * 0.6, en * s * 0.8), p(b, r * 0.6, en * s * 0.8), [x, y + en * s * 0.8, z]], [0, s, 0], [0.6, 0.62, 0.64]); }
    }
  }

  // Öne (+x) bakan yazı; ortası (y, z)
  yazi(metin, x, y, z, boy, renk) {
    const h = [...metin].map((c) => [HARF[EK[c]?.[0] ?? c].split(' '), EK[c]?.[1]]);
    const b = boy / 5;
    const en = h.reduce((t, [s]) => t + s[0].length + 1, -1) * b;
    let u = y - en / 2;
    const kare = (q, r, w = 1) => this.yuz([[x, u + q * b, z + boy / 2 - (r + 1) * b], [x, u + (q + w) * b, z + boy / 2 - (r + 1) * b], [x, u + (q + w) * b, z + boy / 2 - r * b], [x, u + q * b, z + boy / 2 - r * b]], [1, 0, 0], renk);
    for (const [s, ek] of h) {
      s.forEach((sat, r) => { for (let q = 0; q < sat.length;) { if (sat[q] === '0') { q++; continue; } let w = 1; while (sat[q + w] === '1') w++; kare(q, r, w); q += w; } });
      const o = (s[0].length - 1) / 2;
      if (ek === 'ust1') kare(o, -1.7); else if (ek === 'ust3') kare(1, -1.6, 3); else if (ek === 'ust2') { kare(1, -1.6); kare(3, -1.6); } else if (ek === 'alt') kare(o, 5.4);
      u += (s[0].length + 1) * b;
    }
  }

  levha(metin, x, z, en, boy, zemin, yazi) {
    this.kutu([x - 0.06, -en / 2, z - boy / 2], [x, en / 2, z + boy / 2], zemin);
    this.yazi(metin, x + 0.012, 0, z, boy * 0.5, yazi);
  }

  semsiye(x, y, z, r, a, b) {
    this.boru([x, y, 0], [x, y, z + 0.45], 0.03, DEMIR);
    for (let i = 0; i < 8; i++) {
      const [p, q] = [i, i + 1].map((k) => [x + r * Math.cos((k * Math.PI) / 4), y + r * Math.sin((k * Math.PI) / 4)]);
      const m = ((i + 0.5) * Math.PI) / 4;
      for (const s of [1, -1]) this.yuz([[...p, z], [...q, z], [x, y, z + 0.42]], [Math.cos(m) * 0.35 * s, Math.sin(m) * 0.35 * s, 0.93 * s], i % 2 ? a : b);
      this.yuz([[...p, z - 0.16], [...q, z - 0.16], [...q, z], [...p, z]], [Math.cos(m), Math.sin(m), 0], i % 2 ? a : b);
    }
  }

  // Tahta kasa: aralıklı tahtalar
  kasa(x, y, z, renk = AHSAP, [l, w, h] = [0.5, 0.36, 0.26]) {
    this.kutu([x - l / 2, y - w / 2, z], [x + l / 2, y + w / 2, z + 0.03], renk);
    for (const t of [0.04, 0.5]) {
      const [a, b] = [z + h * t + 0.01, z + h * t + h * 0.38];
      for (const s of [-1, 1]) { this.kutu([x - l / 2, y + (s * w) / 2 - 0.012, a], [x + l / 2, y + (s * w) / 2 + 0.012, b], renk); this.kutu([x + (s * l) / 2 - 0.012, y - w / 2, a], [x + (s * l) / 2 + 0.012, y + w / 2, b], renk); }
    }
    for (const s of [-1, 1]) for (const t of [-1, 1]) this.kutu([x + s * (l / 2 - 0.03) - 0.02, y + t * (w / 2 - 0.03) - 0.02, z], [x + s * (l / 2 - 0.03) + 0.02, y + t * (w / 2 - 0.03) + 0.02, z + h], KOYU);
  }

  elmaKasasi(x, y, z) {
    this.kasa(x, y, z);
    for (let i = 0; i < 12; i++) { const [p, q] = [x - 0.17 + (i % 4) * 0.112, y - 0.105 + Math.floor(i / 4) * 0.105]; const c = i % 5 === 2 ? [0.55, 0.62, 0.12] : [0.62 + (i % 3) * 0.08, 0.08, 0.06]; this.torna(p, q, [[z + 0.17, 0.02, c], [z + 0.215, 0.052, c], [z + 0.255, 0.046, c], [z + 0.275, 0.008, c]], 6); }
  }

  comlek(x, y, z, k = 1, renk = [0.62, 0.32, 0.18]) {
    const koyu = renk.map((v) => v * 0.72);
    this.torna(x, y, [[z, 0.001, renk], [z, 0.07 * k, koyu], [z + 0.1 * k, 0.13 * k, renk], [z + 0.2 * k, 0.145 * k, renk], [z + 0.23 * k, 0.143 * k, KREM], [z + 0.33 * k, 0.07 * k, renk], [z + 0.37 * k, 0.065 * k, renk], [z + 0.4 * k, 0.09 * k, koyu], [z + 0.4 * k, 0.06 * k, [0.1, 0.06, 0.04]], [z + 0.34 * k, 0.001, [0.1, 0.06, 0.04]]], 10);
  }

  ekmek(x, y, z, yan = false) {
    const c = [0.72, 0.44, 0.17];
    for (let i = 0; i < 4; i++) { const u = -0.12 + i * 0.08; const r = [0.045, 0.062, 0.062, 0.045][i]; const [p, q] = yan ? [x, y + u] : [x + u, y]; this.torna(p, q, [[z, r, c], [z + 0.04, r * 1.05, c], [z + 0.075, r * 0.6, [0.82, 0.56, 0.27]], [z + 0.08, 0.001, [0.85, 0.62, 0.34]]], 7); }
  }

  masa(x, en, renk, ortu) {
    this.kutu([x - 0.35, -en / 2, 0.74], [x + 0.35, en / 2, 0.79], renk);
    if (ortu) { const n = Math.round(en / 0.22); for (let i = 0; i < n; i++) this.kutu([x + 0.35, -en / 2 + (i * en) / n, 0.36], [x + 0.362, -en / 2 + ((i + 1) * en) / n, 0.76], i % 2 ? BEYAZ : ortu); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) this.kutu([x + s * 0.3 - 0.025, t * (en / 2 - 0.06) - 0.025, 0], [x + s * 0.3 + 0.025, t * (en / 2 - 0.06) + 0.025, 0.74], KOYU);
  }

  hoparlor(x, y, z) {
    this.kutu([x - 0.25, y - 0.28, z], [x + 0.25, y + 0.28, z + 0.85], [0.06, 0.06, 0.07]);
    for (const [h, r] of [[0.27, 0.19], [0.62, 0.12]]) { this.daire(x + 0.255, y, z + h, r, [0.2, 0.2, 0.22]); this.daire(x + 0.26, y, z + h, r * 0.45, [0.42, 0.42, 0.45]); }
  }
}

/* ---- Modeller. Tezgâhlar kişinin arkasında ve yanında durur: x eksi yönü duvar ---- */
const MODEL = {
  taksi: (d) => { d.kutu([-0.09, -0.3, 0], [0.09, 0.3, 0.2], SARI); d.kutu([-0.11, -0.34, -0.03], [0.11, 0.34, 0.01], LASTIK); d.yazi('TAKSİ', 0.095, 0, 0.1, 0.11, LASTIK); d.yerlestir(0, 0, 0, Math.PI); d.yazi('TAKSİ', 0.095, 0, 0.1, 0.11, LASTIK); },
  // Taksi durağı kulübesi
  duraktaksi: (d) => {
    const [x0, x1, w, h] = [-1.7, -0.5, 1.05, 2.25];
    d.kutu([x0, -w, 0], [x1, w, 0.12], DEMIR);
    d.kutu([x0, -w, 0.12], [x0 + 0.05, w, h], SARI);
    for (const s of [-1, 1]) { d.kutu([x0, s * w - 0.025, 0.12], [x1, s * w + 0.025, 0.95], SARI); d.kutu([x0, s * w - 0.012, 0.95], [x1, s * w + 0.012, h], [0.35, 0.47, 0.52]); d.kutu([x1 - 0.05, s * w - 0.04, 0], [x1, s * w + 0.04, h], LASTIK); }
    d.kutu([x1 - 0.04, 0.05, 0.12], [x1, w, 0.95], SARI);
    d.kutu([x0 - 0.12, -w - 0.12, h], [x1 + 0.35, w + 0.12, h + 0.09], LASTIK);
    d.levha('TAKSİ', x1 + 0.36, h + 0.3, 1.7, 0.42, SARI, LASTIK);
    d.kutu([x0 + 0.1, -0.8, 0.45], [x0 + 0.5, 0.2, 0.52], AHSAP); // bank
    d.torna(x1 - 0.35, 0.6, [[0.95, 0.02, DEMIR], [0.96, 0.16, DEMIR], [0.98, 0.16, DEMIR], [0.98, 0.05, BEYAZ], [1.04, 0.035, KIRMIZI], [1.08, 0.042, BEYAZ]], 8); // çay tepsisi
  },
  firin: (d) => {
    d.masa(-0.85, 1.9, AHSAP, [0.78, 0.45, 0.12]);
    for (let i = 0; i < 10; i++) d.ekmek(-1.02 + Math.floor(i / 5) * 0.32, -0.74 + (i % 5) * 0.37, 0.8, i % 3 === 1);
    for (let i = 0; i < 5; i++) d.ekmek(-0.86, -0.56 + i * 0.3, 0.87);
    for (const y of [-1, 1]) d.boru([-1.25, y, 0], [-1.25, y, 2.45], 0.035, DEMIR);
    for (const y of [-1, 1]) d.boru([-0.4, y, 0], [-0.4, y, 2.15], 0.035, DEMIR);
    for (let i = 0; i < 9; i++) for (const s of [1, -1]) d.yuz([[-0.25, -1.1 + i * 0.244, 2.1], [-0.25, -1.1 + (i + 1) * 0.244, 2.1], [-1.35, -1.1 + (i + 1) * 0.244, 2.5], [-1.35, -1.1 + i * 0.244, 2.5]], [0.34 * s, 0, 0.94 * s], i % 2 ? BEYAZ : [0.78, 0.45, 0.12]);
    d.levha('FIRIN', -0.24, 1.93, 1.5, 0.36, KOYU, KREM);
    d.kasa(-0.9, 1.4, 0, AHSAP, [0.6, 0.45, 0.4]);
    for (let i = 0; i < 4; i++) d.ekmek(-0.95 + (i % 2) * 0.12, 1.28 + Math.floor(i / 2) * 0.2, 0.32, true);
  },
  comlekci: (d) => {
    d.masa(-0.9, 2, KOYU);
    for (let i = 0; i < 6; i++) d.comlek(-1.05 + (i % 2) * 0.3, -0.8 + i * 0.32, 0.79, 0.75 + (i % 3) * 0.18, [[0.62, 0.32, 0.18], [0.5, 0.22, 0.13], [0.22, 0.4, 0.44]][i % 3]);
    d.comlek(-0.45, 1.35, 0, 1.9); d.comlek(-0.95, 1.5, 0, 2.3, [0.55, 0.27, 0.15]); d.comlek(-0.5, -1.4, 0, 1.5, [0.22, 0.4, 0.44]);
    d.semsiye(-1.1, 0, 2.15, 1.35, KIRMIZI, KREM);
    d.levha('ÇÖMLEK', -0.5, 0.52, 1.3, 0.3, KREM, KOYU);
  },
  fotografci: (d) => {
    for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3; d.boru([-0.5 + 0.42 * Math.cos(a), 0.95 + 0.42 * Math.sin(a), 0], [-0.5, 0.95, 1.35], 0.018, LASTIK); }
    d.kutu([-0.6, 0.85, 1.35], [-0.42, 1.05, 1.5], [0.06, 0.06, 0.07]);
    d.boru([-0.42, 0.95, 1.42], [-0.24, 0.95, 1.42], 0.055, [0.1, 0.1, 0.11]);
    d.daire(-0.235, 0.95, 1.42, 0.045, [0.25, 0.4, 0.55]);
    d.kutu([-0.8, -1.05, 0], [-0.35, -0.55, 0.32], [0.16, 0.17, 0.19]); // çanta
    d.kutu([-1.3, -0.8, 0], [-1.24, 0.6, 1.75], BEYAZ); // sergi panosu
    for (let i = 0; i < 6; i++) { const [y, z] = [-0.68 + (i % 3) * 0.45, 0.55 + Math.floor(i / 3) * 0.6]; d.kutu([-1.24, y, z], [-1.23, y + 0.36, z + 0.27], [0.45, 0.62, 0.78]); d.kutu([-1.23, y + 0.03, z], [-1.22, y + 0.33, z + 0.12], [0.55, 0.45, 0.32]); d.kutu([-1.22, y + 0.12, z + 0.1], [-1.215, y + 0.22, z + 0.21], [0.7, 0.62, 0.5]); }
  },
  elmaci: (d) => {
    for (const [x, y, z] of [[-0.8, -0.8, 0.4], [-0.8, -0.35, 0.4], [-0.8, 0.1, 0.4], [-1.3, -0.8, 0.7], [-1.3, -0.35, 0.7], [-1.3, 0.1, 0.7], [-0.5, 1.15, 0], [-1.05, 1.15, 0], [-0.8, 1.15, 0.27]]) d.elmaKasasi(x, y, z);
    d.kutu([-1.06, -1.05, 0], [-0.52, 0.35, 0.39], KOYU);
    d.kutu([-1.58, -1.05, 0], [-1.06, 0.35, 0.69], KOYU);
    d.semsiye(-1.15, 0.5, 2.1, 1.5, YESIL, BEYAZ);
    d.levha('ELMA', -0.5, 0.2, 1.1, 0.28, YESIL, BEYAZ);
  },
  polis: (d) => {
    for (const y of [-0.95, 0.95]) { d.kutu([-0.75, y - 0.55, 0.55], [-0.69, y + 0.55, 0.85], BEYAZ); for (let i = 0; i < 4; i++) d.kutu([-0.69, y - 0.5 + i * 0.27, 0.56], [-0.684, y - 0.37 + i * 0.27, 0.84], KIRMIZI); for (const s of [-1, 1]) { d.boru([-0.95, y + s * 0.45, 0], [-0.72, y + s * 0.45, 1], 0.025, DEMIR); d.boru([-0.48, y + s * 0.45, 0], [-0.72, y + s * 0.45, 1], 0.025, DEMIR); } }
    for (const y of [-1.75, 1.75]) d.torna(-0.5, y, [[0, 0.22, [0.85, 0.3, 0.06]], [0.04, 0.22, [0.85, 0.3, 0.06]], [0.05, 0.13, [0.85, 0.3, 0.06]], [0.3, 0.09, [0.85, 0.3, 0.06]], [0.45, 0.06, BEYAZ], [0.62, 0.03, [0.85, 0.3, 0.06]], [0.63, 0.001, [0.85, 0.3, 0.06]]], 10);
  },
  dolmuscu: (d) => {
    d.kutu([-1.2, -0.7, 0], [-0.6, 0.7, 1.05], LACI);
    d.kutu([-1.28, -0.78, 1.05], [-0.52, 0.78, 1.11], KREM);
    d.levha('DOLMUŞ', -0.57, 0.6, 1.3, 0.34, SARI, LACI);
    d.boru([-1.2, 1.15, 0], [-1.2, 1.15, 2.7], 0.04, DEMIR);
    d.kutu([-1.23, 0.75, 1.95], [-1.17, 1.55, 2.65], LACI);
    d.yazi('D', -1.16, 1.15, 2.3, 0.42, BEYAZ);
    d.torna(-0.9, -1.15, [[0, 0.2, KIRMIZI], [0.42, 0.17, KIRMIZI], [0.46, 0.2, KIRMIZI], [0.47, 0.001, KIRMIZI]], 9); // tabure
    d.torna(-0.85, 0.3, [[1.11, 0.09, DEMIR], [1.3, 0.1, DEMIR], [1.33, 0.05, DEMIR], [1.42, 0.06, DEMIR], [1.46, 0.01, DEMIR]], 9); // çaydanlık
  },
  yarisci: (d) => {
    for (const [y, n] of [[-1.2, 4], [1.25, 3]]) for (let i = 0; i < n; i++) d.torna(-0.8, y, [[i * 0.23, 0.18, LASTIK], [i * 0.23, 0.33, LASTIK], [i * 0.23 + 0.03, 0.36, LASTIK], [i * 0.23 + 0.19, 0.36, i % 2 ? BEYAZ : KIRMIZI], [i * 0.23 + 0.22, 0.33, LASTIK], [i * 0.23 + 0.22, 0.18, LASTIK]], 14);
    d.boru([-1, 0, 0], [-1, 0, 2.6], 0.03, DEMIR);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) for (const s of [1, -1]) d.yuz([[-1 + s * 0.005, i * 0.16 + 0.03, 1.95 + j * 0.16], [-1 + s * 0.005, i * 0.16 + 0.19, 1.95 + j * 0.16], [-1 + s * 0.005, i * 0.16 + 0.19, 2.11 + j * 0.16], [-1 + s * 0.005, i * 0.16 + 0.03, 2.11 + j * 0.16]], [s, 0, 0], (i + j) % 2 ? LASTIK : BEYAZ);
    d.kutu([-1.05, -0.75, 0], [-0.55, -0.2, 0.42], KIRMIZI); // takım çantası
    d.kutu([-0.84, -0.6, 0.42], [-0.76, -0.35, 0.47], LASTIK);
  },
  gizli: (d) => {
    d.kutu([-0.95, -1.6, 0.42], [-0.5, 0.1, 0.48], AHSAP); // bank
    d.kutu([-1, -1.6, 0.6], [-0.95, 0.1, 0.95], AHSAP);
    for (const y of [-1.45, -0.05]) { d.kutu([-0.95, y - 0.03, 0], [-0.9, y + 0.03, 0.95], DEMIR); d.kutu([-0.58, y - 0.03, 0], [-0.53, y + 0.03, 0.42], DEMIR); }
    d.kutu([-0.85, -1.3, 0.49], [-0.6, -0.95, 0.5], BEYAZ); // gazete
    d.kutu([-0.8, -0.7, 0.49], [-0.6, -0.45, 0.62], [0.75, 0.25, 0.4]); // hediye paketi
    d.kutu([-0.805, -0.6, 0.485], [-0.595, -0.55, 0.63], SARI);
  },
  eczaci: (d) => {
    d.masa(-0.85, 1.4, BEYAZ, [0.12, 0.5, 0.36]);
    for (let i = 0; i < 7; i++) d.kutu([-1.05 + (i % 2) * 0.22, -0.55 + i * 0.16, 0.79], [-0.9 + (i % 2) * 0.22, -0.44 + i * 0.16, 0.88 + (i % 3) * 0.05], [[0.2, 0.55, 0.75], BEYAZ, [0.85, 0.5, 0.2]][i % 3]);
    d.boru([-1.2, 1.05, 0], [-1.2, 1.05, 2.5], 0.035, DEMIR);
    for (const s of [0, Math.PI]) { d.yerlestir(-1.2 , 1.05, 2.6, s); d.kutu([-0.05, -0.12, -0.38], [0.06, 0.12, 0.38], PARLAK(0.95, 0.1, 0.12)); d.kutu([-0.05, -0.38, -0.12], [0.06, 0.38, 0.12], PARLAK(0.95, 0.1, 0.12)); }
    d.yerlestir(0, 0, 0, 0);
  },
  // Taşınanlar: araba tavanında ve elde
  bagaj: (d) => { d.kutu([-0.38, -0.25, 0], [0.38, 0.25, 0.48], [0.35, 0.1, 0.13]); for (const x of [-0.2, 0.2]) d.kutu([x - 0.03, -0.26, -0.005], [x + 0.03, 0.26, 0.49], [0.55, 0.4, 0.22]); d.kutu([-0.1, -0.03, 0.48], [0.1, 0.03, 0.53], LASTIK); },
  ekmekler: (d) => { d.kasa(0, 0, 0, AHSAP, [0.62, 0.5, 0.24]); for (let i = 0; i < 6; i++) d.ekmek(-0.14 + (i % 2) * 0.28, -0.15 + Math.floor(i / 2) * 0.15, 0.13 + (i % 2) * 0.02); },
  comlekler: (d) => { d.kasa(0, 0, 0, AHSAP, [0.95, 0.75, 0.24]); for (let i = 0; i < 6; i++) d.comlek(-0.28 + (i % 3) * 0.28, -0.17 + Math.floor(i / 3) * 0.34, 0.04, 0.95, [[0.62, 0.32, 0.18], [0.22, 0.4, 0.44]][i % 2]); },
  sandik: (d) => d.elmaKasasi(0, 0, 0),
  hoparlorler: (d) => { d.hoparlor(0, -0.33, 0); d.hoparlor(0, 0.33, 0); },
  ilac: (d) => { d.kutu([-0.18, -0.13, 0], [0.18, 0.13, 0.22], BEYAZ); for (const s of [0, Math.PI]) { d.yerlestir(0, 0, 0, s + Math.PI / 2); d.kutu([0.13, -0.025, 0.05], [0.135, 0.025, 0.17], KIRMIZI); d.kutu([0.13, -0.06, 0.085], [0.135, 0.06, 0.135], KIRMIZI); } },
  canta: (d) => { d.kutu([-0.16, -0.06, 0], [0.16, 0.06, 0.24], [0.4, 0.2, 0.1]); d.boru([-0.1, 0, 0.24], [0, 0, 0.36], 0.012, KOYU); d.boru([0.1, 0, 0.24], [0, 0, 0.36], 0.012, KOYU); },
  // Yarış kapısı: 1 m enle çizilir, yolun enine göre uzatılır
  kapi: (d) => {
    for (const s of [-1, 1]) { d.kutu([-0.16, s * 0.5 - 0.012, 0], [0.16, s * 0.5 + 0.012, 4.6], KIRMIZI); for (let i = 0; i < 4; i++) d.kutu([-0.165, s * 0.5 - 0.0125, 0.5 + i * 1.1], [0.165, s * 0.5 + 0.0125, 1.05 + i * 1.1], BEYAZ); }
    d.kutu([-0.1, -0.512, 4.6], [0.1, 0.512, 5.4], [0.06, 0.06, 0.07]);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) for (const s of [-1, 1]) d.yuz([[s * 0.105, -0.5 + i / 16, 4.62 + j * 0.38], [s * 0.105, -0.5 + (i + 1) / 16, 4.62 + j * 0.38], [s * 0.105, -0.5 + (i + 1) / 16, 5 + j * 0.38], [s * 0.105, -0.5 + i / 16, 5 + j * 0.38]], [s, 0, 0], PARLAK(0.95, 0.95, 0.92));
  },
  ok: (d) => { // yola serilen yön oku: kalın bir V
    const [r, k] = [PARLAK(1, 0.72, 0.1), PARLAK(0.68, 0.4, 0.03)];
    const v = [[0.62, 0], [-0.18, 0.95], [-0.62, 0.95], [0.12, 0], [-0.62, -0.95], [-0.18, -0.95]];
    const ust = ([x]) => 0.09 + (x + 0.62) * 0.5; // ucu kalkık: arkadan bakana yüzünü gösterir
    for (const q of [[0, 1, 2, 3], [0, 3, 4, 5]]) d.yuz(q.map((e) => [...v[e], ust(v[e])]), [0, 0, 1], r);
    v.forEach((p, i) => { const q = v[(i + 1) % 6]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); d.yuz([[...p, ust(p) - 0.09], [...q, ust(q) - 0.09], [...q, ust(q)], [...p, ust(p)]], [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0], k); });
  },
  unlem: (d) => { for (const [r, a, k] of [[PARLAK(1, 0.78, 0.1), 0, 1]]) { d.torna(0, a, [[0, 0.001, r], [0.02, 0.07 * k, r], [0.12, 0.08 * k, r], [0.16, 0.001, r]], 8); d.torna(0, a, [[0.24, 0.05, r], [0.62, 0.11, PARLAK(1, 0.85, 0.25)], [0.7, 0.001, PARLAK(1, 0.9, 0.4)]], 8); } },
  // Devrilebilenler: ortası ağırlık merkezinde (docs/fizik.js KATILAR ile aynı ölçüde)
  duba: (d) => { const T = [0.9, 0.3, 0.05]; d.kutu([-0.2, -0.2, -0.2], [0.2, 0.2, -0.16], T); d.torna(0, 0, [[-0.16, 0.15, T], [0.08, 0.1, T], [0.08, 0.1, BEYAZ], [0.28, 0.066, BEYAZ], [0.28, 0.066, T], [0.55, 0.025, T], [0.56, 0.001, T]], 10); },
  varil: (d) => { const T = [0.12, 0.3, 0.5]; d.torna(0, 0, [[-0.45, 0.001, T], [-0.45, 0.29, T], [-0.16, 0.29, T], [-0.15, 0.3, T], [-0.13, 0.29, T], [0.14, 0.29, BEYAZ], [0.15, 0.3, T], [0.17, 0.29, T], [0.45, 0.29, T], [0.43, 0.26, DEMIR], [0.43, 0.001, DEMIR]], 12); },
  koli: (d) => { const K = [0.56, 0.4, 0.24]; d.kutu([-0.3, -0.25, -0.25], [0.3, 0.25, 0.25], K); d.kutu([-0.303, -0.04, -0.253], [0.303, 0.04, 0.253], [0.72, 0.6, 0.42]); d.kutu([-0.18, 0.25, -0.05], [0.02, 0.253, 0.12], BEYAZ); },
  copkutusu: (d) => { const Y = [0.1, 0.32, 0.17]; d.kutu([-0.38, -0.56, -0.45], [0.38, 0.56, 0.45], Y); d.kutu([-0.43, -0.61, 0.43], [0.43, 0.61, 0.5], Y.map((v) => v * 0.8)); d.yuz([[-0.42, -0.6, 0.5], [0.42, -0.6, 0.5], [0.3, -0.5, 0.6], [-0.3, -0.5, 0.6]], [0, -0.7, 0.7], Y); d.kutu([-0.3, -0.5, 0.5], [0.3, 0.5, 0.6], Y); for (const x of [-0.3, 0.3]) for (const y of [-0.45, 0.45]) d.teker(x, y, -0.52, 0.08, 0.03); },
  sandalye: (d) => { const M = [0.16, 0.36, 0.55]; d.kutu([-0.22, -0.22, -0.02], [0.22, 0.22, 0.03], M); d.kutu([-0.24, -0.22, 0.1], [-0.2, 0.22, 0.42], M); for (const x of [-0.2, 0.2]) for (const y of [-0.2, 0.2]) d.kutu([x - 0.02, y - 0.02, -0.42], [x + 0.02, y + 0.02, x < 0 ? 0.12 : -0.02], M); },
  masacik: (d) => { d.torna(0, 0, [[0.33, 0.001, AHSAP], [0.33, 0.45, KOYU], [0.37, 0.45, AHSAP], [0.37, 0.001, AHSAP]], 14); d.boru([0, 0, -0.34], [0, 0, 0.33], 0.035, DEMIR); d.torna(0, 0, [[-0.37, 0.28, DEMIR], [-0.33, 0.24, DEMIR], [-0.31, 0.03, DEMIR]], 10); },
  bariyer: (d) => { for (const z of [0.22, -0.12]) { d.kutu([-0.03, -0.75, z - 0.11], [0.03, 0.75, z + 0.11], BEYAZ); for (let i = 0; i < 5; i++) d.kutu([-0.034, -0.72 + i * 0.3, z - 0.112], [0.034, -0.57 + i * 0.3, z + 0.112], KIRMIZI); } for (const y of [-0.62, 0.62]) for (const s of [-1, 1]) d.boru([s * 0.18, y, -0.5], [0, y, 0.34], 0.022, DEMIR); for (const y of [-0.6, 0.6]) d.torna(0, y, [[0.33, 0.06, DEMIR], [0.36, 0.07, PARLAK(1, 0.6, 0.05)], [0.48, 0.05, PARLAK(1, 0.6, 0.05)], [0.5, 0.001, DEMIR]], 8); },
  kasacik: (d) => { d.kasa(0, 0, -0.16, AHSAP, [0.6, 0.4, 0.3]); for (let i = 0; i < 12; i++) { const [p, q] = [-0.21 + (i % 4) * 0.14, -0.12 + Math.floor(i / 4) * 0.12]; d.torna(p, q, [[0.02, 0.03, KIRMIZI], [0.07, 0.06, KIRMIZI], [0.13, 0.03, [0.7, 0.16, 0.08]]], 6); } },
  // Atlama rampası: tahta yüzey, demir iskelet. Eğrisi docs/dunya.js RAMPA ile aynı
  rampa: (d) => {
    const [L, W, H, n] = [3.5, 1.8, 1.05, 10];
    const z = (t) => H * t * (0.45 + 0.55 * t);
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n];
      const [xa, xb, za, zb] = [-L + a * 2 * L, -L + b * 2 * L, z(a), z(b)];
      const l = Math.hypot(xb - xa, zb - za);
      const m = [-(zb - za) / l, 0, (xb - xa) / l];
      d.yuz([[xa, -W, za + 0.02], [xb, -W, zb + 0.02], [xb, W, zb + 0.02], [xa, W, za + 0.02]], m, i % 2 ? AHSAP : AHSAP.map((v) => v * 0.86));
      for (const s of [-1, 1]) { const q = [s * W - 0.2, s * W + 0.2]; d.yuz([[xa, q[0] - s * 0.2, za + 0.03], [xb, q[0] - s * 0.2, zb + 0.03], [xb, q[1] - s * 0.2, zb + 0.03], [xa, q[1] - s * 0.2, za + 0.03]], m, i % 2 ? SARI : LASTIK); d.yuz([[xa, s * W, 0], [xb, s * W, 0], [xb, s * W, zb + 0.02], [xa, s * W, za + 0.02]], [0, s, 0], i % 2 ? [0.3, 0.2, 0.12] : KOYU); }
    }
    d.yuz([[L, -W, -0.1], [L, W, -0.1], [L, W, H], [L, -W, H]], [1, 0, 0], KOYU);
    for (let i = 0; i < 3; i++) { const t = 0.25 + i * 0.25; const [x, u] = [-L + t * 2 * L, 0.55]; for (const s of [-1, 1]) d.yuz([[x + 0.5, 0, z(t + 0.07) + 0.035], [x - 0.1, s * u, z(t - 0.014) + 0.035], [x - 0.4, s * u, z(Math.max(0, t - 0.057)) + 0.035], [x + 0.2, 0, z(t + 0.028) + 0.035]], [0, 0, 1], PARLAK(1, 0.72, 0.1)); }
  },
  radar: (d) => { d.boru([0, 0, 0], [0, 0, 2.6], 0.05, DEMIR); d.kutu([-0.22, -0.2, 2.5], [0.18, 0.2, 2.95], BEYAZ); d.daire(0.185, 0, 2.8, 0.09, [0.05, 0.08, 0.12]); d.kutu([0.18, -0.15, 2.55], [0.19, 0.15, 2.66], PARLAK(1, 0.6, 0.1)); d.levha('RADAR', 0.06, 2.15, 1.1, 0.34, SARI, LASTIK); },
  // Polis arabasının tepesi, yazıları ve şeridi; sedanın üstüne oturur
  polis0: (d) => polisUstu(d, 0), polis1: (d) => polisUstu(d, 1),
  sahne: (d) => {
    d.kutu([-2.4, -3.2, 0], [0, 3.2, 0.5], KOYU);
    d.kutu([-2.4, -3.2, 0.5], [0, 3.2, 0.55], AHSAP);
    for (const y of [-3, 3]) { d.kutu([-0.35, y - 0.08, 0.5], [-0.19, y + 0.08, 4], DEMIR); d.kutu([-2.35, y - 0.08, 0.5], [-2.19, y + 0.08, 4], DEMIR); d.hoparlor(-0.5, y * 0.82, 0.55); d.hoparlor(-0.5, y * 0.82, 1.4); }
    d.kutu([-0.35, -3.08, 3.9], [-0.19, 3.08, 4.1], DEMIR);
    d.kutu([-2.35, -3.08, 0.55], [-2.3, 3.08, 4], KIRMIZI);
    d.yazi('NİĞDE', -2.28, 0, 2.7, 0.75, PARLAK(1, 0.85, 0.4));
    for (let i = 0; i < 7; i++) d.torna(-0.27, -2.4 + i * 0.8, [[3.72, 0.02, DEMIR], [3.74, 0.11, PARLAK(1, [0.3, 0.8, 0.5][i % 3], [0.2, 0.2, 0.9][i % 3])], [3.88, 0.07, DEMIR]], 7);
    d.boru([-0.9, 0, 0.55], [-0.9, 0, 1.95], 0.02, LASTIK);
    d.torna(-0.9, 0, [[1.95, 0.03, DEMIR], [2.05, 0.05, DEMIR], [2.1, 0.001, DEMIR]], 7);
  },
};
function polisUstu(d, yanan) {
  const [M, K, S] = [[0.1, 0.25, 1], [1, 0.1, 0.08], 0.22];
  d.kutu([-0.5, -0.5, 1.44], [-0.28, 0.5, 1.49], LASTIK);
  d.kutu([-0.48, -0.5, 1.49], [-0.3, -0.08, 1.59], PARLAK(...K.map((v) => v * (yanan ? 1 : S))));
  d.kutu([-0.48, 0.08, 1.49], [-0.3, 0.5, 1.59], PARLAK(...M.map((v) => v * (yanan ? S : 1))));
  d.kutu([-0.48, -0.08, 1.49], [-0.3, 0.08, 1.57], DEMIR);
  for (const y of [-0.915, 0.915]) { d.kutu([-1.5, y - 0.012, 0.56], [1.45, y + 0.012, 0.7], LACI); d.kutu([-1.5, y - 0.011, 0.53], [1.45, y + 0.011, 0.555], KIRMIZI); }
  for (const s of [-1, 1]) { d.yerlestir(-0.05, 0, 0, (s * Math.PI) / 2); d.yazi('POLİS', 0.93, 0, 0.63, 0.1, BEYAZ); }
  d.yerlestir(0, 0, 0, 0);
}
/* ---- Yürüyerek oynanan görevlerin eşyaları ---- */
// Ekseni (ux, uy) yönünde yatan, yarıçapı değişen boru: [[uzaklık, yarıçap, renk]]
function yatik(d, [x, y, z], [ux, uy, uz], halka, n = 10) {
  const [px, py] = [-uy, ux];
  const q = [-uz * ux, -uz * uy, Math.hypot(ux, uy)];
  const at = (a, [u, r]) => [x + ux * u + r * (Math.cos(a) * px + Math.sin(a) * q[0]), y + uy * u + r * (Math.cos(a) * py + Math.sin(a) * q[1]), z + uz * u + r * Math.sin(a) * q[2]];
  for (let i = 1; i < halka.length; i++) for (let k = 0; k < n; k++) {
    const [a, b, m] = [k, k + 1, k + 0.5].map((v) => (v * 2 * Math.PI) / n);
    const duz = Math.abs(halka[i][0] - halka[i - 1][0]) < 1e-4; // uç kapağı
    const s = halka[i][1] < halka[i - 1][1] ? 1 : -1;
    d.yuz([at(a, halka[i - 1]), at(b, halka[i - 1]), at(b, halka[i]), at(a, halka[i])], duz ? [ux * s, uy * s, uz * s] : [Math.cos(m) * px + Math.sin(m) * q[0], Math.cos(m) * py + Math.sin(m) * q[1], Math.sin(m) * q[2]], halka[i][2]);
  }
}
const cayBardagi = (d, x, y, z) => { const c = [0.42, 0.09, 0.02]; d.torna(x, y, [[z, 0.04, BEYAZ], [z + 0.004, 0.044, BEYAZ], [z + 0.006, 0.02, BEYAZ], [z + 0.008, 0.021, c], [z + 0.03, 0.025, c], [z + 0.05, 0.019, c], [z + 0.068, 0.024, c], [z + 0.068, 0.001, [0.3, 0.06, 0.015]], [z + 0.07, 0.025, [0.75, 0.8, 0.82]], [z + 0.08, 0.027, [0.75, 0.8, 0.82]]], 9); };
Object.assign(MODEL, {
  // Mahalle kalesi: borudan direkler, arkasında ağ. Önü +x
  kale: (d) => {
    const [w, h, g] = [2.45, 2.05, 0.95];
    for (const s of [-1, 1]) { d.boru([0, s * w, 0], [0, s * w, h], 0.05, BEYAZ); d.boru([-g, s * w, 0.02], [0, s * w, h], 0.02, DEMIR); d.boru([-g, s * w, 0.03], [0, s * w, 0.03], 0.02, DEMIR); }
    d.boru([0, -w, h], [0, w, h], 0.05, BEYAZ);
    d.boru([-g, -w, 0.03], [-g, w, 0.03], 0.02, DEMIR);
    const ip = [0.8, 0.8, 0.78];
    for (let i = 1; i < 16; i++) { const y = -w + (i * 2 * w) / 16; d.cizgi([-g, y, 0.03], [0, y, h], 0.007, ip); }
    for (let i = 1; i < 8; i++) { const t = i / 8; d.cizgi([-g * (1 - t), -w, h * t], [-g * (1 - t), w, h * t], 0.007, ip); for (const s of [-1, 1]) d.cizgi([-g * (1 - t), s * w, h * t], [0, s * w, h * t], 0.007, ip); }
  },
  top: (d) => {
    const g = (1 + Math.sqrt(5)) / 2;
    const kose = [[0, 1, g], [0, -1, g], [0, 1, -g], [0, -1, -g], [1, g, 0], [-1, g, 0], [1, -g, 0], [-1, -g, 0], [g, 0, 1], [-g, 0, 1], [g, 0, -1], [-g, 0, -1]].map((v) => v.map((q) => q / Math.hypot(1, g)));
    for (let i = 0; i < 20; i++) for (let j = 0; j < 10; j++) {
      const b = (k) => (k * Math.PI) / 10 - Math.PI / 2;
      const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => [Math.cos(b(v)) * Math.cos((u * Math.PI) / 10), Math.cos(b(v)) * Math.sin((u * Math.PI) / 10), Math.sin(b(v))]);
      const o = [0, 1, 2].map((e) => (p[0][e] + p[1][e] + p[2][e] + p[3][e]) / 4);
      const l = Math.hypot(...o) || 1;
      const siyah = kose.some((k) => (k[0] * o[0] + k[1] * o[1] + k[2] * o[2]) / l > 0.93);
      d.yuz(p.map((q) => q.map((v) => v * 0.11)), o.map((v) => v / l), siyah ? [0.04, 0.04, 0.045] : [0.9, 0.9, 0.88]);
    }
  },
  // Nişan halkası: önden görünür
  nisan: (d) => {
    for (const [r0, r1] of [[0.24, 0.31], [0, 0.06]]) for (let i = 0; i < 20; i++) {
      const [a, b] = [(i * Math.PI) / 10, ((i + 1) * Math.PI) / 10];
      const p = (t, r) => [0, r * Math.cos(t), r * Math.sin(t)];
      for (const s of [1, -1]) d.yuz([p(a, r0), p(b, r0), p(b, r1), p(a, r1)], [s, 0, 0], PARLAK(1, 0.55, 0.05));
    }
  },
  mendil: (d) => {
    const at = (i, j) => [0.012 * i * Math.sin(i * 1.7 + j), (j - 2) * (0.02 + 0.016 * i), -i * 0.065 + 0.01 * Math.sin(j * 2)];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const s of [1, -1]) d.yuz([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], [0.9 * s, 0.2, 0.3], (i + j) % 2 ? [0.78, 0.08, 0.1] : [0.85, 0.16, 0.14]);
  },
  // Davul: derileri iki yanda, önünde asılı
  davul: (d) => {
    const [deri, kasnak, ip] = [[0.86, 0.79, 0.64], [0.45, 0.1, 0.07], [0.8, 0.72, 0.5]];
    yatik(d, [0, 0, 0], [0, 1, 0], [[-0.17, 0.001, deri], [-0.17, 0.29, deri], [-0.18, 0.305, KOYU], [-0.14, 0.305, KOYU], [-0.14, 0.295, kasnak], [0.14, 0.295, kasnak], [0.14, 0.305, KOYU], [0.18, 0.305, KOYU], [0.17, 0.29, KOYU], [0.17, 0.001, deri]], 20);
    for (let i = 0; i < 16; i++) { const [a, b] = [(i * Math.PI) / 8, ((i + 0.5) * Math.PI) / 8]; d.cizgi([0.3 * Math.cos(a), -0.14, 0.3 * Math.sin(a)], [0.3 * Math.cos(b), 0.14, 0.3 * Math.sin(b)], 0.005, ip); }
    d.boru([0, -0.16, 0.3], [-0.2, -0.05, 0.52], 0.014, KOYU);
    d.boru([0, 0.16, 0.3], [-0.2, 0.05, 0.52], 0.014, KOYU);
  },
  zurna: (d) => { yatik(d, [0, 0, 0], [0.94, 0, -0.34], [[0, 0.001, KREM], [0, 0.005, KREM], [0.05, 0.006, KREM], [0.05, 0.014, SARI], [0.07, 0.014, SARI], [0.08, 0.013, KOYU], [0.3, 0.017, AHSAP], [0.36, 0.028, AHSAP], [0.42, 0.055, KOYU], [0.42, 0.045, KOYU], [0.36, 0.01, [0.05, 0.03, 0.02]]], 12); },
  // Gelin arabasının üstündeki çiçek ve kurdele
  gelincicek: (d) => {
    for (const s of [-1, 1]) { d.kutu([-0.02, s * 0.1, 0], [0.02, s * 0.72, 0.012], [0.85, 0.08, 0.14]); d.kutu([-0.1, s * 0.16 - 0.05, 0.01], [0.1, s * 0.16 + 0.05, 0.05], [0.85, 0.08, 0.14]); }
    for (let i = 0; i < 17; i++) { const [a, r] = [i * 2.39996, 0.045 * Math.sqrt(i)]; const [x, y, z] = [r * Math.cos(a), r * Math.sin(a) * 1.5, 0.05 + 0.07 * (1 - r / 0.2)]; const c = [[0.92, 0.9, 0.88], [0.85, 0.2, 0.3], [0.93, 0.62, 0.68]][i % 3]; d.torna(x, y, [[z, 0.02, YESIL], [z + 0.02, 0.045, c], [z + 0.045, 0.05, c], [z + 0.07, 0.03, c], [z + 0.075, 0.001, c.map((v) => v * 0.7)]], 7); }
  },
  // Ece'nin kartondan kedi evi, mama kabı
  kedievi: (d) => {
    const [k, k2] = [[0.6, 0.44, 0.27], [0.5, 0.35, 0.2]];
    d.kutu([-1.15, -0.35, 0], [-0.6, 0.35, 0.42], k);
    for (const s of [-1, 1]) d.yuz([[-1.2, s * 0.42, 0.38], [-0.55, s * 0.42, 0.38], [-0.55, 0, 0.66], [-1.2, 0, 0.66]], [0, s * 0.55, 0.83], k2);
    for (const x of [-1.15, -0.6]) d.yuz([[x, -0.35, 0.42], [x, 0.35, 0.42], [x, 0, 0.64]], [x < -1 ? -1 : 1, 0, 0], k);
    d.yuz([[-0.594, -0.14, 0.01], [-0.594, 0.14, 0.01], [-0.594, 0.14, 0.26], [-0.594, 0, 0.34], [-0.594, -0.14, 0.26]].slice(0, 4), [1, 0, 0], [0.06, 0.045, 0.03]);
    d.yuz([[-0.594, -0.14, 0.01], [-0.594, 0, 0.34], [-0.594, -0.14, 0.26]], [1, 0, 0], [0.06, 0.045, 0.03]);
    d.yazi('DUMAN', -0.592, 0, 0.45, 0.07, KIRMIZI);
    for (const [y, c] of [[0.6, [0.35, 0.18, 0.08]], [0.78, [0.5, 0.62, 0.68]]]) d.torna(-0.6, y, [[0, 0.06, KIRMIZI], [0.045, 0.075, KIRMIZI], [0.045, 0.062, KIRMIZI], [0.03, 0.058, c], [0.03, 0.001, c]], 10);
  },
  cayocagi: (d) => {
    d.masa(-0.95, 1.7, AHSAP, KIRMIZI);
    d.torna(-0.95, 0.42, [[0.79, 0.13, DEMIR], [0.83, 0.1, [0.72, 0.5, 0.18]], [0.9, 0.17, [0.8, 0.58, 0.22]], [1.16, 0.18, [0.8, 0.58, 0.22]], [1.22, 0.11, [0.72, 0.5, 0.18]], [1.25, 0.12, [0.8, 0.58, 0.22]], [1.27, 0.06, DEMIR]], 14);
    d.torna(-0.95, 0.42, [[1.27, 0.07, BEYAZ], [1.33, 0.095, BEYAZ], [1.4, 0.07, BEYAZ], [1.43, 0.02, KIRMIZI], [1.45, 0.001, KIRMIZI]], 12); // demlik
    d.boru([-0.78, 0.42, 0.9], [-0.7, 0.42, 0.9], 0.014, DEMIR);
    for (let i = 0; i < 8; i++) cayBardagi(d, -1.1 + (i % 2) * 0.16, -0.6 + Math.floor(i / 2) * 0.15, 0.79);
    d.kutu([-0.86, -0.08, 0.79], [-0.72, 0.1, 0.88], BEYAZ);
    for (const s of [-1, 1]) d.boru([-1.3, s * 0.85, 0], [-1.3, s * 0.85, 2.3], 0.03, DEMIR);
    d.levha('ÇAY', -1.26, 2.1, 1.1, 0.42, KIRMIZI, BEYAZ);
  },
  topsepeti: (d) => {
    d.kasa(-0.85, 0, 0, [0.16, 0.32, 0.55], [0.6, 0.8, 0.4]);
    for (const [x, y, z] of [[-0.95, -0.2, 0.2], [-0.72, 0.02, 0.2], [-0.95, 0.22, 0.2], [-0.84, 0.02, 0.36]]) { for (const [z0, r0, z1, r1] of [[-0.11, 0.01, -0.06, 0.092], [-0.06, 0.092, 0, 0.11], [0, 0.11, 0.06, 0.092], [0.06, 0.092, 0.11, 0.01]]) d.torna(x, y, [[z + z0, r0, BEYAZ], [z + z1, r1, z0 === -0.06 ? LASTIK : BEYAZ]], 9); }
    for (const [y, c] of [[-0.75, SARI], [0.75, [0.85, 0.35, 0.05]]]) d.torna(-0.7, y, [[0, 0.16, c], [0.02, 0.16, c], [0.03, 0.1, c], [0.3, 0.03, c], [0.31, 0.001, c]], 10);
  },
});
for (let n = 1; n <= 5; n++) MODEL[`tepsi${n}`] = (d) => { d.torna(0, 0, [[0, 0.001, DEMIR], [0, 0.18, DEMIR], [0.018, 0.195, [0.72, 0.73, 0.75]], [0.018, 0.185, [0.72, 0.73, 0.75]], [0.006, 0.175, [0.66, 0.67, 0.7]], [0.006, 0.001, [0.66, 0.67, 0.7]]], 20); for (let i = 0; i < n; i++) cayBardagi(d, i ? 0.115 * Math.cos(i * 1.5708) : 0, i ? 0.115 * Math.sin(i * 1.5708) : 0, 0.008); };
// Havai fişek: birim kürenin yüzeyinde parlak taneler; büyütülerek açılır
[[1, 0.3, 0.2], [1, 0.8, 0.25], [0.35, 0.75, 1], [0.5, 1, 0.45]].forEach((c, no) => {
  MODEL[`fisek${no}`] = (d) => {
    for (let i = 0; i < 70; i++) {
      const [z, a] = [1 - (2 * (i + 0.5)) / 70, i * 2.39996];
      const r = Math.sqrt(1 - z * z);
      for (const k of [1, 0.72, 0.45]) {
        const p = [r * Math.cos(a) * k, r * Math.sin(a) * k, z * k];
        const b = 0.018 * k;
        const renk = PARLAK(...c.map((v) => Math.min(1, v * (0.45 + 0.65 * k))));
        const u = [[b, 0, 0], [0, b, 0], [0, 0, b], [-b, 0, 0], [0, -b, 0], [0, 0, -b]].map((v) => v.map((q, e) => q + p[e]));
        for (const y of [[0, 1, 2], [1, 3, 2], [3, 4, 2], [4, 0, 2], [1, 0, 5], [4, 3, 5]]) d.yuz(y.map((e) => u[e]), [0, 0, 1], renk);
      }
    }
  };
});

/** Modelin köşeleri: yer, yön, renk (9 sayı); sırası sıradan üçgenler */
export function esyaModeli(ad) { if (HAYVAN_MODEL[ad]) return new Float32Array(HAYVAN_MODEL[ad]()); const d = new Esya(); MODEL[ad](d); return new Float32Array(d.v); }
export const ESYALAR = Object.keys(MODEL);

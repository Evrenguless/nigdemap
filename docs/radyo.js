// Arabanın radyosu: kayıt yok, ezgiler çalarken üretilir. Üç kanal; "Oto" sakinken Anadolu ve Gece, kovalamacada ve yarışta Tempo çalar.
export const KANALLAR = [['oto', 'Oto'], ['anadolu', 'Anadolu'], ['gece', 'Gece'], ['tempo', 'Tempo'], ['kapali', 'Kapalı']];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const sec = (d) => d[Math.floor(Math.random() * d.length)];
const HICAZ = [62, 63, 66, 67, 69, 70, 72, 74, 75, 78];
const MINOR = [57, 60, 62, 64, 67, 69, 72, 74, 76];

const KANAL = {
  // Dokuz sekizlik usul: 2+2+2+3, saz ve darbuka
  anadolu: { vurus: 0.19, olcu: 9, baslat: (d) => { d.yer = 4; d.cumle = []; } },
  gece: { vurus: 0.36, olcu: 8, baslat: (d) => { d.akor = 0; } },
  tempo: { vurus: 0.118, olcu: 16, baslat: (d) => { d.akor = 0; d.arp = [0, 2, 4, 7]; } },
};
const AKOR = { gece: [[50, 57, 60, 65], [46, 53, 57, 62], [53, 57, 60, 64], [48, 55, 59, 64]], tempo: [[45, 57, 60, 64], [41, 53, 57, 60], [48, 55, 60, 64], [43, 55, 59, 62]] };

export function radyoKur(c, hedef, gurultu) {
  const cikis = c.createGain();
  cikis.gain.value = 0;
  const suz = c.createBiquadFilter();
  suz.type = 'lowpass';
  suz.frequency.value = 5200;
  suz.connect(cikis).connect(hedef);
  let su; // çalan kanal
  let d = {};
  let n = 0;
  let zaman = 0;
  let degis = 0;
  let oto = 'anadolu';
  const nota = (f, t, sure, guc, tur, kes = 3000) => {
    const [o, z, s] = [c.createOscillator(), c.createGain(), c.createBiquadFilter()];
    o.type = tur;
    o.frequency.value = f;
    s.type = 'lowpass';
    s.frequency.setValueAtTime(kes, t);
    s.frequency.exponentialRampToValueAtTime(Math.max(200, kes * 0.3), t + sure);
    z.gain.setValueAtTime(0.0001, t);
    z.gain.linearRampToValueAtTime(guc, t + 0.008);
    z.gain.exponentialRampToValueAtTime(0.001, t + sure);
    o.connect(s).connect(z).connect(suz);
    o.start(t);
    o.stop(t + sure + 0.02);
  };
  const vur = (t, sure, guc, f, tur = 'lowpass') => {
    const [k, z, s] = [c.createBufferSource(), c.createGain(), c.createBiquadFilter()];
    k.buffer = gurultu;
    s.type = tur;
    s.frequency.value = f;
    z.gain.setValueAtTime(guc, t);
    z.gain.exponentialRampToValueAtTime(0.001, t + sure);
    k.connect(s).connect(z).connect(suz);
    k.start(t, Math.random());
    k.stop(t + sure + 0.02);
  };
  const davul = (t, guc, f = 120) => {
    const [o, z] = [c.createOscillator(), c.createGain()];
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    z.gain.setValueAtTime(guc, t);
    z.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(z).connect(suz);
    o.start(t);
    o.stop(t + 0.22);
  };
  const cal = {
    anadolu(t, i, olcu) {
      if ([0, 4].includes(i)) davul(t, 0.5, 105);
      if ([2, 6, 8].includes(i)) vur(t, 0.06, 0.22, 3200, 'bandpass');
      if (i === 7 && olcu % 2) vur(t, 0.05, 0.14, 4200, 'bandpass');
      if (i === 0) nota(hz(olcu % 8 < 6 ? 38 : 43), t, 0.5, 0.3, 'triangle', 700);
      // Ezgi: iki ölçülük cümle, sonra karşılığı biraz değişerek döner
      const k = (olcu % 2) * 9 + i;
      if (olcu % 4 < 2) {
        if (k === 0) d.cumle = [];
        const adim = [0, 2, 4, 6, 8].includes(i) || Math.random() < 0.3;
        if (adim) { d.yer = Math.min(HICAZ.length - 1, Math.max(0, d.yer + sec([-2, -1, -1, 0, 1, 1, 2]))); if (k === 17) d.yer = 0; }
        d.cumle[k] = adim ? d.yer : -1;
      }
      const y = d.cumle[k] ?? -1;
      if (y < 0) return;
      const f = hz(HICAZ[y] + (olcu % 16 > 11 ? 12 : 0));
      nota(f, t, 0.34, 0.17, 'sawtooth', 2600);
      nota(f * 2.003, t, 0.2, 0.05, 'triangle', 5000);
      if (i === 0 || i === 6) nota(f, t + KANAL.anadolu.vurus / 2, 0.2, 0.08, 'sawtooth', 2200);
    },
    gece(t, i, olcu) {
      const a = AKOR.gece[Math.floor(olcu / 2) % 4];
      if (i === 0 && olcu % 2 === 0) a.forEach((p, q) => nota(hz(p), t + q * 0.03, 4.6, 0.085, 'triangle', 1100));
      if (i === 0 || i === 5) davul(t, 0.38, 90);
      if (i === 4) vur(t, 0.14, 0.13, 1800, 'bandpass');
      if (i % 2) vur(t, 0.03, 0.04, 7000, 'highpass');
      if (Math.random() < 0.3) nota(hz(sec(MINOR) + 5 + (Math.random() < 0.3 ? 12 : 0)), t, 0.9, 0.07, 'sine', 3000);
    },
    tempo(t, i, olcu) {
      const a = AKOR.tempo[Math.floor(olcu / 2) % 4];
      if (i % 4 === 0) davul(t, 0.55, 140);
      if (i % 8 === 4) vur(t, 0.13, 0.24, 1700, 'bandpass');
      if (i % 4 === 2) vur(t, 0.04, 0.1, 7500, 'highpass');
      if (i % 2 === 0 || i === 7) nota(hz(a[0] - 12 + (i % 8 === 6 ? 12 : 0)), t, 0.13, 0.26, 'sawtooth', 900);
      if (olcu % 8 > 1) nota(hz(a[1 + ((i * 3 + olcu) % 3)] + 12), t, 0.12, 0.06, 'square', 2400 + 900 * Math.sin(olcu));
      if (olcu % 8 > 5 && i % 4 === 0) nota(hz(a[3] + (i % 8 ? 12 : 7)), t, 0.4, 0.07, 'sawtooth', 3200);
    },
  };
  return {
    /** Her karede çağrılır; gergin: kovalamaca ya da yarış */
    adim(gergin, kanal) {
      const t = c.currentTime;
      let hedefKanal = kanal;
      if (kanal === 'oto') {
        if (t > degis) { degis = t + 75; oto = oto === 'anadolu' ? 'gece' : 'anadolu'; }
        hedefKanal = gergin ? 'tempo' : oto;
      }
      cikis.gain.setTargetAtTime(hedefKanal === 'kapali' ? 0 : 0.42, t, 0.4);
      if (hedefKanal === 'kapali') { su = undefined; return; }
      if (hedefKanal !== su) { su = hedefKanal; d = {}; KANAL[su].baslat(d); n = 0; zaman = t + 0.1; }
      if (zaman < t - 0.3) zaman = t + 0.05; // sekme arka plandaydı
      for (; zaman < t + 0.3; n++) { cal[su](zaman, n % KANAL[su].olcu, Math.floor(n / KANAL[su].olcu)); zaman += KANAL[su].vurus; }
    },
  };
}

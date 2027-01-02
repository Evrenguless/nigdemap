// Oyunun sesleri: motor, yol, lastik, çarpma, korna, ayak sesi, kapı ve şehir uğultusu. Kayıt kullanılmaz, hepsi tarayıcıda üretilir.
import { motorSesi } from './motor.js';
import { radyoKur } from './radyo.js';

const VITES = [0, 4, 7.5, 12, 17, 40]; // m/sn; yolcu olunan dolmuşun vites geçtiği hızlar
export function sesKur() {
  let s; // { c, ana, ... }
  let acik = true;
  function kur() {
    const c = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
    const ana = c.createGain();
    ana.gain.value = 0;
    const sikistir = c.createDynamicsCompressor();
    ana.connect(sikistir).connect(c.destination);
    const gurultu = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const v = gurultu.getChannelData(0);
    for (let i = 0; i < v.length; i++) v[i] = Math.random() * 2 - 1;
    const kazanc = (hedef, g = 0) => { const k = c.createGain(); k.gain.value = g; k.connect(hedef); return k; };
    const suzgec = (tur, f, q, hedef) => { const k = c.createBiquadFilter(); Object.assign(k, { type: tur }); k.frequency.value = f; k.Q.value = q; k.connect(hedef); return k; };
    const uguldat = (hedef) => { const k = c.createBufferSource(); k.buffer = gurultu; k.loop = true; k.connect(hedef); k.start(); return k; };
    const motor = motorSesi(c, ana);
    const yol = kazanc(ana);
    const yolS = suzgec('lowpass', 300, 0.4, yol);
    uguldat(yolS);
    const lastik = kazanc(ana);
    uguldat(suzgec('bandpass', 950, 5, lastik));
    uguldat(suzgec('bandpass', 1420, 7, lastik));
    // Uzaktan gelen şehir uğultusu
    const sehir = kazanc(ana, 0.05);
    uguldat(suzgec('lowpass', 260, 0.3, sehir));
    // Siren, yağmur, nitro
    const siren = kazanc(ana);
    const sirenO = c.createOscillator();
    sirenO.type = 'sawtooth';
    sirenO.connect(suzgec('lowpass', 1900, 0.8, siren));
    sirenO.start();
    const yagmur = kazanc(ana);
    uguldat(suzgec('highpass', 1800, 0.3, yagmur));
    const nitro = kazanc(ana);
    const nitroS = suzgec('bandpass', 1600, 0.9, nitro);
    uguldat(nitroS);
    return { siren, sirenO, yagmur, nitro, nitroS, radyo: radyoKur(c, ana, gurultu), c, ana, motor, yol, yolS, lastik, gurultu, kazanc, suzgec };
  }
  const git = (p, v, t = 0.05) => p.setTargetAtTime(v, s.c.currentTime, t);
  let devir = 800;
  let [calisti, marsSon, onceGaz, patirti] = [false, 0, 0, 0];
  const vurus = (sure, f, guc) => {
    if (!s || !acik) return;
    const [t, k, z] = [s.c.currentTime, s.c.createBufferSource(), s.kazanc(s.ana)];
    k.buffer = s.gurultu;
    z.gain.setValueAtTime(guc, t);
    z.gain.exponentialRampToValueAtTime(0.001, t + sure);
    k.connect(s.suzgec('lowpass', f, 0.7, z));
    k.start(t, Math.random());
    k.stop(t + sure + 0.02);
  };
  let halayKazanc = null;
  return {
    get acik() { return acik; },
    basla() {
      try { s ??= kur(); } catch { return; } // ses desteklenmiyorsa sessiz sürülür
      s.c.resume?.();
      git(s.ana.gain, acik ? 0.5 : 0, 0.2);
    },
    dur() { if (!s) return; git(s.ana.gain, 0, 0.1); setTimeout(() => { if (s.ana.gain.value < 0.02) s.c.suspend?.(); }, 700); },
    ayarla(v) { acik = v; if (s) git(s.ana.gain, acik ? 0.5 : 0); },
    /** Her karede: hız (m/sn), gaz 0-1, kayma 0-1; ek: { devir, nitro, siren 0-1, yagmur 0-1, gergin, tur: araç, vitesAra: vites değişiyor, icerden, yolcu } Döner: devir/dk */
    adim(hiz, gaz, kayma, dt, calisiyor = true, ek = {}) {
      const h = Math.abs(hiz);
      let g = 1;
      while (g < 5 && h > VITES[g]) g++;
      const hedef = h < 0.4 ? 650 : Math.max(800, 2500 * (h / VITES[g]));
      devir = ek.devir ?? devir + (hedef - devir) * (1 - Math.exp(-dt * 5));
      if (s) {
        const z0 = s.c.currentTime;
        if (calisiyor && !calisti && !ek.yolcu) { // marş
          marsSon = z0 + 0.62;
          for (let i = 0; i < 6; i++) setTimeout(() => vurus(0.1, 900, 0.3), i * 95);
        }
        calisti = calisiyor;
        s.motor.sec(ek.tur ?? 0);
        s.motor.adim({ devir, yuk: ek.vitesAra ? 0.1 : gaz, calisiyor: calisiyor && z0 > marsSon, icerden: ek.icerden });
        // Kuvvetli arabada yüksek devirde gaz kesilince egzoz patırdar
        if (ek.tur === 5 && calisiyor && onceGaz > 0.6 && gaz < 0.1 && devir > 3600) patirti = 0.7;
        if (patirti > 0) { patirti -= dt; if (Math.random() < dt * 11) vurus(0.07, 380 + Math.random() * 300, 0.35 + Math.random() * 0.4); }
        onceGaz = gaz;
        git(s.yol.gain, Math.min(h / 25, 1) * 0.3);
        git(s.yolS.frequency, 180 + h * 32);
        git(s.lastik.gain, Math.min(kayma, 1) * 0.55 * (1 - 0.7 * (ek.yagmur ?? 0)), 0.04);
        const z = s.c.currentTime;
        git(s.siren.gain, (ek.siren ?? 0) * 0.16, 0.1);
        git(s.sirenO.frequency, 760 + 330 * Math.sin(z * 2.1) * (Math.floor(z / 7) % 2 ? 1 : 0) + 330 * Math.sin(z * 17) * (Math.floor(z / 7) % 2 ? 0 : 1), 0.02);
        git(s.yagmur.gain, (ek.yagmur ?? 0) * 0.09, 0.3);
        git(s.nitro.gain, ek.nitro ? 0.34 : 0, 0.06);
        git(s.nitroS.frequency, 1300 + h * 40);
        if (acik) s.radyo.adim(Boolean(ek.gergin), ek.radyo ?? 'kapali');
      }
      return devir;
    },
    carp(guc) {
      if (!s || !acik) return;
      const [t, k] = [s.c.currentTime, s.c.createBufferSource()];
      k.buffer = s.gurultu;
      const z = s.kazanc(s.ana);
      z.gain.setValueAtTime(Math.min(1.4, 0.25 + guc * 0.12), t);
      z.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      k.connect(s.suzgec('lowpass', 500 + guc * 140, 0.6, z));
      k.start(t, Math.random());
      k.stop(t + 0.5);
      const o = s.c.createOscillator();
      const y = s.kazanc(s.ana);
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.2);
      y.gain.setValueAtTime(Math.min(1, 0.2 + guc * 0.1), t);
      y.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(y);
      o.start(t);
      o.stop(t + 0.3);
    },
    /** Devrilen eşya: kutu boğuk, teneke çınlar */
    devril(ad, guc) { const teneke = ['varil', 'copkutusu', 'bariyer'].includes(ad); vurus(teneke ? 0.3 : 0.14, teneke ? 2600 : 900, Math.min(1, 0.25 + guc * 0.05)); if (teneke) this.ezgi([[310 + Math.random() * 90, 0], [470 + Math.random() * 120, 0.01]], 'square', 0.22, 0.05); },
    say(son) { this.ezgi([[son ? 1046 : 523, 0]], 'square', son ? 0.7 : 0.22, 0.14); },
    kombo(n) { this.ezgi([[440 * 2 ** (Math.min(n, 14) / 12), 0]], 'triangle', 0.18, 0.2); },
    vin() { vurus(0.32, 1500, 0.55); },
    /** Ayak sesi: topuk ve burun, arka arkaya iki kısa vuruş; ıslakta şıpırtı */
    ayak(guc = 0.5, islak = 0) {
      const f = 620 + Math.random() * 420;
      vurus(0.05, f, guc * 0.42);
      setTimeout(() => vurus(0.07, f * 1.9, guc * 0.2), guc > 0.6 ? 28 : 62);
      if (islak > 0.25) vurus(0.14, 3400, guc * 0.22 * islak);
    },
    /** Kedi mırıltısı */
    miril() {
      if (!s || !acik) return;
      const t = s.c.currentTime;
      const z = s.kazanc(s.ana);
      const o = s.c.createOscillator();
      const [dal, dalG] = [s.c.createOscillator(), s.c.createGain()];
      o.type = 'sawtooth'; o.frequency.value = 27;
      dal.frequency.value = 0.72; dalG.gain.value = 0.1;
      z.gain.setValueAtTime(0, t); z.gain.linearRampToValueAtTime(0.16, t + 0.4); z.gain.setValueAtTime(0.16, t + 3.2); z.gain.linearRampToValueAtTime(0, t + 4);
      dal.connect(dalG).connect(z.gain);
      o.connect(s.suzgec('lowpass', 420, 1.2, z));
      for (const q of [o, dal]) { q.start(t); q.stop(t + 4.1); }
    },
    /** Miyav: guc 0-1, ton: ince kalın */
    miyav(guc = 0.5, ton = 1) {
      if (!s || !acik || guc < 0.02) return;
      const t = s.c.currentTime;
      const z = s.kazanc(s.ana);
      const [b1, b2] = [s.suzgec('bandpass', 1100 * ton, 3, z), s.suzgec('bandpass', 2400 * ton, 5, z)];
      b1.frequency.setValueAtTime(700 * ton, t); b1.frequency.linearRampToValueAtTime(1500 * ton, t + 0.2); b1.frequency.linearRampToValueAtTime(650 * ton, t + 0.62);
      const o = s.c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(430 * ton, t); o.frequency.linearRampToValueAtTime(690 * ton, t + 0.17); o.frequency.linearRampToValueAtTime(390 * ton, t + 0.62);
      z.gain.setValueAtTime(0.0001, t); z.gain.linearRampToValueAtTime(0.55 * guc, t + 0.09); z.gain.setValueAtTime(0.5 * guc, t + 0.34); z.gain.exponentialRampToValueAtTime(0.001, t + 0.66);
      o.connect(b1); o.connect(b2); o.start(t); o.stop(t + 0.7);
    },
    hav(guc = 0.5) {
      if (!s || !acik) return;
      for (const gec of [0, 0.24]) {
        const t = s.c.currentTime + gec;
        const z = s.kazanc(s.ana);
        const o = s.c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.13);
        z.gain.setValueAtTime(0.0001, t); z.gain.linearRampToValueAtTime(0.6 * guc, t + 0.012); z.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        o.connect(s.suzgec('bandpass', 760, 1.4, z)); o.start(t); o.stop(t + 0.17);
      }
    },
    top(guc = 1) { vurus(0.12, 480, guc); this.ezgi([[120, 0]], 'sine', 0.12, 0.5 * guc); },
    seyirci(guc = 1) { vurus(1.6, 1500, 0.5 * guc); setTimeout(() => vurus(1.1, 2200, 0.35 * guc), 160); },
    sangirti() { this.ezgi([[2700, 0], [3600, 0.03], [3050, 0.07]], 'sine', 0.16, 0.07); },
    /** Ses saatinin saniyesi; ses çalışmıyorsa null */
    get saat() { return s?.c.state === 'running' ? s.c.currentTime : null; },
    /** Halay havası: davul ve zurna, baştan sona sıraya konur. gec: kaç sn sonra başlasın */
    halay(tempo, cumle, gec = 0) {
      if (!s) return;
      this.halayDur();
      const { c } = s;
      const ana = s.kazanc(s.ana);
      ana.gain.value = 0.9;
      halayKazanc = ana;
      const v = 60 / tempo;
      const bas = c.currentTime + gec;
      // Tokmak kalın ve tok, çubuk ince ve kuru
      const tokmak = (t, guc) => { const [o, z] = [c.createOscillator(), s.kazanc(ana)]; o.frequency.setValueAtTime(112, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.16); z.gain.setValueAtTime(guc, t); z.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(z); o.start(t); o.stop(t + 0.32); };
      const cubuk = (t, guc) => { const [k, z] = [c.createBufferSource(), s.kazanc(ana)]; k.buffer = s.gurultu; z.gain.setValueAtTime(guc, t); z.gain.exponentialRampToValueAtTime(0.001, t + 0.06); k.connect(s.suzgec('bandpass', 2300, 1.6, z)); k.start(t, Math.random()); k.stop(t + 0.08); };
      const z1 = s.suzgec('peaking', 1500, 2, ana);
      z1.gain.value = 9;
      const zurna = (t, n, sure, guc = 0.075) => {
        const f = 440 * 2 ** ((n - 69) / 12);
        const [o, z, dal, dg] = [c.createOscillator(), s.kazanc(s.suzgec('lowpass', 4200, 0.8, z1)), c.createOscillator(), c.createGain()];
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.965, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
        dal.frequency.value = 6.2;
        dg.gain.setValueAtTime(0, t);
        dg.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(0.3, sure));
        dal.connect(dg).connect(o.frequency);
        z.gain.setValueAtTime(0.0001, t);
        z.gain.linearRampToValueAtTime(guc, t + 0.025);
        z.gain.setValueAtTime(guc, t + Math.max(0.03, sure - 0.05));
        z.gain.linearRampToValueAtTime(0.0001, t + sure);
        o.connect(z);
        for (const q of [o, dal]) { q.start(t); q.stop(t + sure + 0.02); }
      };
      const toplam = 4 + cumle * 8 + 1;
      for (let i = 0; i < toplam; i++) {
        const t = bas + i * v;
        tokmak(t, i % 4 === 0 ? 0.95 : 0.7);
        if (i < 4) { cubuk(t, 0.3); continue; }
        cubuk(t + v / 2, 0.34);
        if (i % 2) cubuk(t + v * 0.75, 0.24);
        if (i % 8 === 7) tokmak(t + v / 2, 0.6);
      }
      // Ezgiler bu oyun için yazıldı: [nota, kaç vuruş]
      const A = [[74, 1], [75, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [69, 1], [70, 0.5], [72, 0.5], [70, 0.5], [69, 0.5], [66, 0.5], [67, 0.5], [69, 1]];
      const B = [[69, 0.5], [70, 0.5], [72, 0.5], [74, 0.5], [75, 1], [74, 1], [72, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [69, 0.5], [66, 0.5], [67, 0.5], [62, 0.5]];
      const C = [[81, 1], [79, 0.5], [78, 0.5], [79, 1], [75, 1], [74, 0.5], [75, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [72, 0.5], [74, 1]];
      let t = bas + 4 * v;
      for (let q = 0; q < cumle; q++) for (const [n, w] of [A, A, B, A, C, B, C][q % 7]) { zurna(t, n, w * v * 0.94); t += w * v; }
      zurna(t, 74, v * 1.2);
    },
    halayDur() { if (!halayKazanc) return; const k = halayKazanc; halayKazanc = null; git(k.gain, 0, 0.08); setTimeout(() => k.disconnect(), 500); },
    kapi() { vurus(0.16, 420, 1.1); setTimeout(() => vurus(0.05, 1800, 0.35), 90); },
    /** Para, elma ve yeni iş: iki notalık çınlama */
    tin(ton = 1) {
      if (!s || !acik) return;
      [[660, 0], [990, 0.09]].forEach(([f, gec]) => {
        const t = s.c.currentTime + gec;
        const o = s.c.createOscillator();
        const z = s.kazanc(s.ana);
        o.type = 'triangle';
        o.frequency.value = f * ton;
        z.gain.setValueAtTime(0.0001, t);
        z.gain.linearRampToValueAtTime(0.35, t + 0.01);
        z.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        o.connect(z);
        o.start(t);
        o.stop(t + 0.45);
      });
    },
    // Kısa ezgi: [frekans, başlangıç (sn)]
    ezgi(notalar, tur = 'triangle', sure = 0.35, guc = 0.3) {
      if (!s || !acik) return;
      for (const [f, gec] of notalar) {
        const t = s.c.currentTime + gec;
        const o = s.c.createOscillator();
        const z = s.kazanc(s.ana);
        o.type = tur;
        o.frequency.value = f;
        z.gain.setValueAtTime(0.0001, t);
        z.gain.linearRampToValueAtTime(guc, t + 0.015);
        z.gain.exponentialRampToValueAtTime(0.001, t + sure);
        o.connect(z);
        o.start(t);
        o.stop(t + sure + 0.05);
      }
    },
    zafer() { this.ezgi([[523, 0], [659, 0.13], [784, 0.26], [1047, 0.4], [784, 0.4], [659, 0.4]], 'triangle', 0.6); },
    olmadi() { this.ezgi([[392, 0], [349, 0.2], [262, 0.42]], 'triangle', 0.5, 0.25); },
    kirik() { vurus(0.18, 5200, 0.8); this.ezgi([[2300, 0], [3100, 0.04], [1900, 0.09]], 'square', 0.09, 0.05); },
    deklansor() { vurus(0.04, 4200, 0.8); setTimeout(() => vurus(0.05, 2800, 0.6), 70); },
    patla() { vurus(1.1, 260, 1.5); setTimeout(() => vurus(0.7, 3600, 0.25), 60); },
    /** guc: 0-1 (uzaktaki araç daha kısık), ton: araca göre */
    korna(guc = 1, ton = 1, sure = 0.35) {
      if (!s || !acik) return;
      const t = s.c.currentTime;
      const z = s.kazanc(s.ana);
      z.gain.setValueAtTime(0, t);
      z.gain.linearRampToValueAtTime(0.32 * guc, t + 0.02);
      z.gain.setValueAtTime(0.32 * guc, t + sure);
      z.gain.linearRampToValueAtTime(0, t + sure + 0.05);
      const f = s.suzgec('lowpass', 800 + 1700 * guc, 0.7, z);
      for (const q of [415, 523]) { const o = s.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q * ton; o.connect(f); o.start(t); o.stop(t + sure + 0.1); }
    },
  };
}

"""Kale, cami, türbe, medrese, bedesten ve kiliselerin 3D modelleri.

Kurulum: pip install pillow      Çalıştırma: python3 araclar/anit_modelle.py
duzeltme.py'den sonra, sehir_detay.py'den önce çalıştırılmalı.

Çıktı: docs/veri/anit.json (yakında çizilen ayrıntılı parçalar; biçimi docs/anit.js başında) ve
docs/veri/anitlar.geojson (uzaktan görünen, tıklanan sade kütleler). Modellerin tabanı binalar.geojson'a "m" ile yazılır,
altında kalan eski binalar silinir.

Yer, taban, kubbe çapı ve renkler uydu fotoğrafında ölçüldü (camiler: araclar/camiler.json). Tarihi yapıların ölçüleri
Kültür ve Turizm Bakanlığı sayfalarından ve yayınlardan. Yüksekliklerin çoğu gölgeden ya da orandan tahmindir.
Ölçüler metre, konumlar O noktasına göre (doğu, kuzey).
"""
import io
import json
import math
import urllib.request
from pathlib import Path

from PIL import Image

import egiklik

VERI = Path(__file__).resolve().parent.parent / "docs" / "veri"
O = (34.6775, 37.9675)
KX, KY = 111320 * math.cos(math.radians(O[1])), 110950

ALAADDIN = "https://www.ktb.gov.tr/Eklenti/48876,aladdinpdf.pdf"
SUNGURBEY = "https://www.ktb.gov.tr/Eklenti/50176,sungurbey-camipdf.pdf"
KALE = "https://nigde.ktb.gov.tr/TR-74362/kale-ve-kuleler.html"
CAMI = "https://nigde.ktb.gov.tr/TR-74357/camiler.html"
TURBE = "https://nigde.ktb.gov.tr/TR-74359/turbeler.html"
HAN = "https://nigde.ktb.gov.tr/TR-74349/hanlar-bedestenler-ve-kervansaraylar.html"


def metre(p):
    return ((p[0] - O[0]) * KX, (p[1] - O[1]) * KY)


def derece(p):
    return [round(O[0] + p[0] / KX, 7), round(O[1] + p[1] / KY, 7)]


# ---- Arazi ----
_karo = {}


def _piksel(x, y):
    k = (x // 512, y // 512)
    if k not in _karo:
        url = f"https://tiles.mapterhorn.com/12/{k[0]}/{k[1]}.webp"  # haritadaki araziyle aynı kaynak
        istek = urllib.request.Request(url, headers={"User-Agent": "nigde-harita"})
        _karo[k] = Image.open(io.BytesIO(urllib.request.urlopen(istek, timeout=30).read())).convert("RGB")
    r, g, b = _karo[k].getpixel((x % 512, y % 512))
    return r * 256 + g + b / 256 - 32768


def rakim(p):
    lon, lat = derece(p)
    n = 512 * 2 ** 12
    x = (lon + 180) / 360 * n - 0.5
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - 0.5
    x0, y0 = math.floor(x), math.floor(y)
    fx, fy = x - x0, y - y0
    return ((_piksel(x0, y0) * (1 - fx) + _piksel(x0 + 1, y0) * fx) * (1 - fy)
            + (_piksel(x0, y0 + 1) * (1 - fx) + _piksel(x0 + 1, y0 + 1) * fx) * fy)


def rakimlar(x, y):
    """rakim'in numpy dizileriyle çalışan hâli."""
    import numpy as np
    n = 512 * 2 ** 12
    u = (O[0] + x / KX + 180) / 360 * n - 0.5
    v = (1 - np.arcsinh(np.tan(np.radians(O[1] + y / KY))) / np.pi) / 2 * n - 0.5
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = u - i, v - j
    k0, k1, r0, r1 = i.min() // 512, (i.max() + 1) // 512, j.min() // 512, (j.max() + 1) // 512
    for k in range(k0, k1 + 1):
        for r in range(r0, r1 + 1):
            _piksel(k * 512, r * 512)
    m = np.vstack([np.hstack([np.asarray(_karo[k, r], float) for k in range(k0, k1 + 1)]) for r in range(r0, r1 + 1)])
    m = m[..., 0] * 256 + m[..., 1] + m[..., 2] / 256 - 32768
    i, j = i - k0 * 512, j - r0 * 512
    return (m[j, i] * (1 - a) + m[j, i + 1] * a) * (1 - b) + (m[j + 1, i] * (1 - a) + m[j + 1, i + 1] * a) * b


# ---- Malzemeler: [çizim türü (docs/golgelendirici.js TUR), kırmızı, yeşil, mavi] ----
KIREMIT, SAC, DAM, DUZ, TAS, KURSUN, CAM = 2, 3, 4, 5, 9, 10, 11
malzemeler = []


def mal(tur, renk):
    if isinstance(renk, str):
        renk = tuple(int(renk[i:i + 2], 16) for i in (0, 2, 4))
    k = [tur, *renk]
    if k not in malzemeler:
        malzemeler.append(k)
    return malzemeler.index(k)


SARI = mal(TAS, (203, 178, 132))     # Niğde'nin sarımsı trakiti
ACIK = mal(TAS, (226, 212, 182))
KUL = mal(TAS, (165, 160, 152))      # kül rengi kesme taş
SIVA = mal(TAS, (226, 216, 194))
MERMER = mal(TAS, (232, 229, 220))
KORNIS = mal(DUZ, (190, 172, 138))
CERCEVE = mal(DUZ, (232, 222, 198))
PENCERE = mal(CAM, (44, 54, 62))
NIS = mal(DUZ, (96, 80, 58))
KAPI = mal(DUZ, (92, 62, 40))
ALTIN = mal(DUZ, (201, 153, 46))
GRI = mal(KURSUN, (128, 138, 146))
TOPRAK = mal(DAM, (206, 192, 160))


# ---- Geometri ----
def cokgen(m, r, n=20, aci=0.0):
    return [(m[0] + r * math.cos(aci + 2 * math.pi * i / n), m[1] + r * math.sin(aci + 2 * math.pi * i / n))
            for i in range(n)]


def orta(h):
    return (sum(p[0] for p in h) / len(h), sum(p[1] for p in h) / len(h))


class Eksen:
    """Yapının kendi eksenleri: a doğuya, b kuzeye yakın; aci doğu ekseninin eğimi (derece)."""

    def __init__(self, o, aci):
        self.o, self.aci = o, aci
        r = math.radians(aci)
        self.u, self.v = (math.cos(r), math.sin(r)), (-math.sin(r), math.cos(r))

    def n(self, a, b):
        return (self.o[0] + a * self.u[0] + b * self.v[0], self.o[1] + a * self.u[1] + b * self.v[1])

    def yon(self, a, b):
        return (a * self.u[0] + b * self.v[0], a * self.u[1] + b * self.v[1])

    def dik(self, a0, b0, a1, b1):
        return [self.n(a0, b0), self.n(a1, b0), self.n(a1, b1), self.n(a0, b1)]


def yuv(v):
    return [yuv(x) for x in v] if isinstance(v, (list, tuple)) else round(v, 2)


class Model:
    def __init__(self, ad, o, kaynak=None, bilgi=None, tur=None):
        self.ad, self.o, self.kaynak, self.bilgi, self.tur = ad, o, kaynak, bilgi, tur
        self.p, self.kaba, self.tabanlar, self.yuk = [], [], [], 0

    # -- temel parçalar --
    def govde(self, h, alt, ust, m, olcek=1, damm=None):
        """Düşey duvarlı (ya da yukarı daralan) gövde. alt=0 ise eğimli arazide boşluk kalmasın diye toprağa gömülür."""
        if alt == 0:
            self.tabanlar.append(h)
        self.p.append(["p", yuv(h), alt if alt else -4, round(ust, 2), m, olcek, m if damm is None else damm])
        if ust - alt > 0.9:
            self.kaba.append((h, alt, ust, m if damm is None else damm))
        self.yuk = max(self.yuk, ust)

    def donel(self, m, profil, n, malz, duz=False, aci=0.0):
        self.p.append(["d", *yuv(m), yuv(profil), n, round(aci, 1), malz, 1 if duz else 0])
        z0, z1 = profil[0][1], profil[-1][1]
        self.yuk = max(self.yuk, z1)
        if max(r for r, _ in profil) < 0.8 or z1 - z0 < 0.8:
            return
        k = 5 if duz or profil[-1][0] < 0.2 else 1
        for i in range(k):
            a, b = z0 + (z1 - z0) * i / k, z0 + (z1 - z0) * (i + 1) / k
            o = (a + b) / 2
            for (r0, h0), (r1, h1) in zip(profil, profil[1:]):
                if min(h0, h1) <= o <= max(h0, h1):
                    r = r0 + (r1 - r0) * ((o - h0) / (h1 - h0) if h1 != h0 else 0)
                    if r > 0.3:
                        self.kaba.append((cokgen(m, r, 14, math.radians(aci)), a, b, malz))
                    break

    def yuz(self, k, m):
        k = [q for i, q in enumerate(k) if math.dist(q, k[i - 1]) > 0.02]  # kare planda mahya tek noktaya iner
        self.p.append(["y", yuv(k), m])

    def acik(self, yer, yon, z, en, boy, ic=PENCERE, cer=CERCEVE, kemer=1):
        self.p.append(["w", *yuv(yer), *(round(v, 3) for v in yon), round(z, 2), round(en, 2), round(boy, 2), ic, cer, kemer])

    # -- birleşik parçalar --
    def kubbe(self, m, r, z, malz=GRI, oran=0.88, alem=True):
        n = 9
        self.donel(m, [(max(r * math.cos(math.pi / 2 * i / n), 0.04), z + r * oran * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)],
                   32 if r > 3 else 16, malz, True)
        if alem:
            t, b = z + r * oran, min(0.7 + r * 0.16, 2.2)
            self.donel(m, [(0.16, t - 0.1), (0.09, t + b * 0.3), (0.24, t + b * 0.45), (0.07, t + b * 0.6), (0.15, t + b * 0.72), (0.02, t + b)], 8, ALTIN)

    def kasnak(self, m, r, z0, z1, malz, pencere=0, n=24, aci=0.0):
        self.donel(m, [(r, z0), (r, z1 - 0.25), (r + 0.18, z1 - 0.2), (r + 0.18, z1)], n, malz, False, aci)
        if pencere and z1 - z0 > 1.3:
            for i in range(pencere):
                a = math.radians(aci) + 2 * math.pi * (i + 0.5) / pencere
                k = r * math.cos(math.pi / n) if n > 12 else r * math.cos(math.pi / n)
                self.acik((m[0] + k * math.cos(a), m[1] + k * math.sin(a)), (math.cos(a), math.sin(a)), z0 + 0.35,
                          min(0.8, r * 0.17), min(z1 - z0 - 0.8, 1.8))

    def alti_kose(self, m, r, z, h, n, malz, aci=0.0):
        """Piramit ya da koni külah."""
        self.donel(m, [(r, z), (0.05, z + h)], n, malz, n > 16, aci)

    def kirma(self, e, a0, b0, a1, b1, z, egim, malz, sacak=0.5):
        a0, b0, a1, b1 = a0 - sacak, b0 - sacak, a1 + sacak, b1 + sacak
        A, B = a1 - a0, b1 - b0
        k = min(A, B) / 2
        t = z + k * egim
        N = lambda a, b, h: (*e.n(a, b), h)
        c = [N(a0, b0, z), N(a1, b0, z), N(a1, b1, z), N(a0, b1, z)]
        if A >= B:
            p, q = N(a0 + k, b0 + k, t), N(a1 - k, b0 + k, t)
            self.yuz([c[0], c[1], q, p], malz), self.yuz([c[2], c[3], p, q], malz)
            self.yuz([c[1], c[2], q], malz), self.yuz([c[3], c[0], p], malz)
        else:
            p, q = N(a0 + k, b0 + k, t), N(a0 + k, b1 - k, t)
            self.yuz([c[1], c[2], q, p], malz), self.yuz([c[3], c[0], p, q], malz)
            self.yuz([c[0], c[1], p], malz), self.yuz([c[2], c[3], q], malz)
        self.kaba.append((e.dik(a0 + k * 0.4, b0 + k * 0.4, a1 - k * 0.4, b1 - k * 0.4), z, z + (t - z) * 0.6, malz))
        self.yuk = max(self.yuk, t)

    def besik(self, e, a0, b0, a1, b1, z, egim, malz, duvar, yan=None, sacak=0.4):
        """Beşik çatı; mahya a ekseni boyunca. yan: güney yamacın malzemesi."""
        s = sacak
        o, t = (b0 + b1) / 2, z + (b1 - b0) / 2 * egim
        N = lambda a, b, h: (*e.n(a, b), h)
        d = z - s * egim
        self.yuz([N(a0 - s, b0 - s, d), N(a1 + s, b0 - s, d), N(a1 + s, o, t), N(a0 - s, o, t)], malz if yan is None else yan)
        self.yuz([N(a1 + s, b1 + s, d), N(a0 - s, b1 + s, d), N(a0 - s, o, t), N(a1 + s, o, t)], malz)
        for a in (a0, a1):
            self.yuz([N(a, b0, z), N(a, b1, z), N(a, o, t)], duvar)
        k = (b1 - b0) * 0.2
        self.kaba.append((e.dik(a0, b0 + k, a1, b1 - k), z, z + (t - z) * 0.6, malz))
        self.yuk = max(self.yuk, t)

    def pencereler(self, e, a0, b0, a1, b1, z, en, boy, ara, kemer=1, yanlar="gdkb", ic=PENCERE, cer=CERCEVE, bos=None):
        """Dikdörtgen gövdenin yanlarına eşit aralıklı açıklık; bos: {yan: (merkez, yarı en)} aralığı atlanır."""
        for y, (p, q, n) in {"g": ((a0, b0), (a1, b0), (0, -1)), "d": ((a1, b0), (a1, b1), (1, 0)),
                             "k": ((a1, b1), (a0, b1), (0, 1)), "b": ((a0, b1), (a0, b0), (-1, 0))}.items():
            if y not in yanlar:
                continue
            L = math.dist(p, q)
            adet = max(1, int((L - 1.2) / ara))
            for i in range(adet):
                t = (i + 0.5) / adet
                k = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
                s = k[0] if y in "gk" else k[1]
                if bos and y in bos and abs(s - bos[y][0]) < bos[y][1]:
                    continue
                self.acik(e.n(*k), e.yon(*n), z, en, boy, ic, cer, kemer)

    def minare(self, m, boy, r=1.15, kaide=7.0, tas=ACIK, kulah=GRI, serefe=1, aci=0.0):
        k = r * 1.45
        self.govde(cokgen(m, k * 1.12, 8, math.radians(aci + 22.5)), 0, kaide - 1.2, tas)
        self.donel(m, [(k * 1.12, kaide - 1.2), (r, kaide + 0.6)], 8, tas, False, aci + 22.5)
        govde = boy * 0.80
        son = kaide + 0.6
        for s in range(serefe):
            z = kaide + (govde - kaide) * ((s + 1) / serefe) * (0.86 if serefe == 1 else 0.95)
            self.donel(m, [(r, son), (r * 0.96, z - 1.5)], 16, tas, True)
            self.donel(m, [(r, z - 1.5), (r * 1.18, z - 1.1), (r * 1.22, z - 0.8), (r * 1.45, z - 0.5), (r * 1.8, z - 0.05), (r * 1.8, z + 0.1)], 16, tas)
            self.donel(m, [(r * 1.76, z + 0.1), (r * 1.76, z + 1.1), (r * 1.66, z + 1.1), (r * 1.66, z + 0.1)], 16, MERMER)
            self.donel(m, [(r * 1.7, z + 0.1), (0.1, z + 0.12)], 16, tas)
            son = z
        self.donel(m, [(r * 0.8, son), (r * 0.78, govde), (r * 0.98, govde + 0.15)], 16, tas, True)
        self.donel(m, [(r * 0.98, govde + 0.15), (0.06, boy)], 16, kulah, True)
        self.donel(m, [(0.1, boy - 0.2), (0.2, boy + 0.4), (0.05, boy + 0.7), (0.14, boy + 0.95), (0.02, boy + 1.7)], 6, ALTIN)

    def revak(self, e, a0, b0, a1, b1, h, sira, sutun, kub, duvar, dam, kubbe=True):
        """Son cemaat yeri: kemerli ön cephe, üstünde küçük kubbeler."""
        self.govde(e.dik(a0, b0, a1, b1), 0, h, duvar, 1, dam)
        self.govde(e.dik(a0 - 0.2, b0, a1 + 0.2, b1 + 0.2), h, h + 0.3, KORNIS, 1, dam)
        g, d = (a1 - a0) / sutun, (b1 - b0) / sira
        for i in range(sutun):
            self.acik(e.n(a0 + (i + 0.5) * g, b1), e.yon(0, 1), 0.15, g * 0.72, h * 0.80, PENCERE, CERCEVE, 2)
            for j in range(sira if kubbe else 0):
                o, r = e.n(a0 + (i + 0.5) * g, b0 + (j + 0.5) * d), min(g, d) * 0.40
                self.kubbe(o, r, h + 0.3, kub, 0.75, False)
        for j in range(sira):
            for a, n in ((a0, -1), (a1, 1)):
                self.acik(e.n(a, b0 + (j + 0.5) * d), e.yon(n, 0), 0.15, d * 0.7, h * 0.80, PENCERE, CERCEVE, 2)


# ---- Fotoğrafta ölçülen camiler ----
def kubbeli(s):
    e = Eksen((s["x"], s["y"]), s["aci"])
    A, B = s["en"] / 2, s["boy"] / 2
    kx, ky, r = s["kubbe"]
    H = 4.6 + 0.55 * r
    kursun, dam = mal(KURSUN, s["renk"]), mal(DAM, s["cati"])
    m = Model(s["ad"], (s["x"], s["y"]), s.get("kaynak"), s.get("bilgi"))
    m.govde(e.dik(-A, -B, A, B), 0, H, SIVA, 1, dam)
    m.govde(e.dik(-A - 0.3, -B - 0.3, A + 0.3, B + 0.3), H, H + 0.45, KORNIS, 1, dam)
    revak = s["revak"]
    bos = {} if revak else {"k": (0, 1.9)}
    yan = "gdb" if revak else "gdkb"
    m.pencereler(e, -A, -B, A, B, 1.1, 1.1, 2.0, 3.2, 1, yan, bos=bos)
    if H > 7.2:
        m.pencereler(e, -A, -B, A, B, H * 0.56, 1.0, min(2.2, H * 0.24), 3.2, 1, "gdkb" if H > 9 else yan, bos=bos)
    z = H + 0.45
    o = (kx, ky)
    m.govde(cokgen(o, min(r * 1.16, r + 1.4), 8, math.radians(s["aci"] + 22.5)), z, z + 0.10 * r + 0.3, SIVA, 1, dam)
    z += 0.10 * r + 0.3
    m.kasnak(o, r * 1.02, z, z + 0.16 * r + 0.8, SIVA, max(8, round(r * 2)), 32)
    z += 0.16 * r + 0.8
    m.kubbe(o, r, z, kursun)
    # Köşelerde yer varsa küçük kubbeler ya da ağırlık kuleleri
    bosluk = min(A, B) - r
    for i in (-1, 1):
        for j in (-1, 1):
            q = min(max(bosluk * 0.55, 0.9), r * 0.34)
            p = e.n(i * (A - q - 0.5), j * (B - q - 0.5))
            if math.dist(p, o) > r * 1.12 + q:
                m.kasnak(p, q, H + 0.45, H + 1.2 + q * 0.3, SIVA, 0, 12)
                m.kubbe(p, q, H + 1.2 + q * 0.3, kursun, 0.85, q > 1.4)
    if revak:
        sira = max(1, round(revak / 5.2))
        m.revak(e, -A, B, A, B + revak, 3.4 + H * 0.22, sira, max(3, round(2 * A / (revak / sira))), kursun, SIVA, dam, not s.get("duz"))
    else:
        m.acik(e.n(0, B), e.yon(0, 1), 0.1, 2.0, 3.4, KAPI, MERMER, 2)
    boy, mr = min(13 + 2.9 * r, 44), 0.85 + 0.045 * r
    for i in ((-1, 1) if s.get("cift") else (-1,)):
        m.minare(e.n(i * (A + mr * 0.9), B - 1.6), boy, mr, H * 0.9 + 1, ACIK, GRI, 2 if boy > 36 else 1, s["aci"])
    if "sadirvan" in s:
        x, y, q = s["sadirvan"]
        for i in range(8):
            a = math.pi / 4 * i
            m.govde(cokgen((x + q * 0.88 * math.cos(a), y + q * 0.88 * math.sin(a)), 0.2, 6), 0, 3.2, MERMER)
        m.donel((x, y), [(q, 3.2), (q, 3.8)], 8, SIVA)
        m.kubbe((x, y), q, 3.8, kursun, 0.6)
    return m


def catili(s):
    """Kiremit kırma çatılı, sekizgen üst örtülü ya da beşik çatılı (kiliseden çevrilme) cami."""
    e = Eksen((s["x"], s["y"]), s["aci"])
    A, B = s["en"] / 2, s["boy"] / 2
    ort = mal(KIREMIT, s["renk"]) if s["tip"] != "besik" else mal(SAC, s["renk"])
    m = Model(s["ad"], (s["x"], s["y"]), s.get("kaynak"), s.get("bilgi"))
    H = 8.5 if s["tip"] == "besik" else 5.6 + min(A, B) * 0.12
    tas = SARI if s["tip"] == "besik" else SIVA
    m.govde(e.dik(-A, -B, A, B), 0, H, tas)
    m.govde(e.dik(-A - 0.25, -B - 0.25, A + 0.25, B + 0.25), H - 0.35, H, KORNIS)
    m.pencereler(e, -A, -B, A, B, 1.5, 1.15, 2.6 if H < 8 else 4.2, 3.4, 1, bos={"k": (0, 1.9)})
    m.acik(e.n(0, B), e.yon(0, 1), 0.1, 1.9, 3.2, KAPI, MERMER, 1)
    if s["tip"] == "besik":
        if A >= B:
            m.besik(e, -A, -B, A, B, H, 0.36, ort, tas)
        else:
            m.besik(Eksen(e.o, s["aci"] + 90), -B, -A, B, A, H, 0.36, ort, tas)
    elif s["tip"] == "sekizgen":
        r = s["r"]
        o = e.n(*s.get("ust", (0, 0)))
        if min(A, B) > r * 1.1 or max(A, B) > r * 1.15:
            m.kirma(e, -A, -B, A, B, H, 0.16, ort)
        m.kasnak(o, r * 1.02, H, H + 2.6, SIVA, 8, 8, s["aci"] + 22.5)
        m.alti_kose(o, r * 1.10, H + 2.5, r * 0.52, 8, ort, s["aci"] + 22.5)
    else:
        m.kirma(e, -A, -B, A, B, H, 0.42, ort)
    yer = s.get("minare", 0)
    if yer is not None:
        m.minare(e.n(*yer) if yer else e.n(-A - 0.9, B - 1.6), 24 if max(A, B) < 12 else 30, 1.0, H, ACIK, GRI, 1, s["aci"])
    return m


# ---- Tarihi yapılar ----
def tackapi(m, e, a, b, yon, en, cikinti, boy, nis_en, nis_boy, tas, kapi=2.2):
    """Selçuklu tarzı taçkapı: öne taşan yüksek çerçeve, sivri kemerli derin niş, mukarnas dolgu ve kapı. yon: eksendeki dış yön."""
    x, y = yon
    t = (-y, x)
    def kutu(s0, s1, d0, d1):
        q = [(a + t[0] * s + x * d, b + t[1] * s + y * d) for s, d in ((s0, d0), (s1, d0), (s1, d1), (s0, d1))]
        q = [e.n(*k) for k in q]
        alan = sum(p[0] * r[1] - r[0] * p[1] for p, r in zip(q, q[1:] + q[:1]))
        return q if alan > 0 else q[::-1]
    m.govde(kutu(-en / 2, -nis_en / 2, -0.8, cikinti), 0, boy, tas)
    m.govde(kutu(nis_en / 2, en / 2, -0.8, cikinti), 0, boy, tas)
    m.govde(kutu(-nis_en / 2, nis_en / 2, -0.8, 0.15), 0, boy, tas)
    kat = 7
    for i in range(kat):  # yukarı doğru daralan niş: mukarnas dizileri
        w = nis_en / 2 * ((i + 1) / kat) ** 1.4
        z = nis_boy * (0.55 + 0.45 * i / kat)
        for s0, s1 in ((-nis_en / 2, -nis_en / 2 + w), (nis_en / 2 - w, nis_en / 2)):
            m.govde(kutu(s0, s1, 0.15, cikinti - 0.12), z, z + nis_boy * 0.45 / kat + 0.02, tas)
    m.govde(kutu(-nis_en / 2, nis_en / 2, 0.15, cikinti), nis_boy, boy, tas)
    m.govde(kutu(-en / 2 - 0.15, en / 2 + 0.15, -0.8, cikinti + 0.15), boy, boy + 0.4, KORNIS)
    n = e.yon(x, y)
    m.acik(e.n(a + x * 0.15, b + y * 0.15), n, 0.1, kapi, nis_boy * 0.42, KAPI, MERMER, 0)
    for s in (-1, 1):  # bezeme şeritleri
        k = s * (nis_en / 2 + (en - nis_en) / 4)
        m.acik(e.n(a + t[0] * k + x * cikinti, b + t[1] * k + y * cikinti), n, 0.8, (en - nis_en) * 0.22, boy - 1.6, NIS, CERCEVE, 0)


def alaaddin():
    e = Eksen((109.3, -124.6), -13.6)
    A, B = 12.4, 14.5
    m = Model("Alaeddin Camii", e.o, ALAADDIN, "1223, Selçuklu. Üç kubbe mihrap önünde, taçkapı doğuda, tek şerefeli minare kuzeydoğu köşesinde.")
    kur = mal(KURSUN, (84, 116, 118))
    for i, t in enumerate((0.7, 0.45, 0.2)):  # aşağı doğru genişleyen duvarlar
        m.govde(e.dik(-A - t, -B - t, A + t, B + t), i * 1.2, (i + 1) * 1.2, SARI)
    m.govde(e.dik(-A, -B, A, B), 3.6, 9.5, SARI)
    m.govde(e.dik(-A - 0.2, -B - 0.2, A + 0.2, B + 0.2), 9.5, 9.85, KUL, 1, kur)
    m.kirma(e, -A, -B, A, B, 9.85, 0.07, kur, 0)
    for b in (-B + 4, -2, B - 5):  # payandalar
        m.govde(e.dik(-A - 1.6, b, -A, b + 1.4), 0, 5.0, SARI, 1)
    for a, r in ((-8.1, 3.0), (0, 3.4), (8.1, 3.0)):
        o = e.n(a, -B + 5.2)
        m.govde(e.dik(a - r - 0.4, -B + 4.8 - r, a + r + 0.4, -B + 5.6 + r), 9.85, 10.7, SARI)
        m.kasnak(o, r + 0.1, 10.7, 11.7, SARI, 0, 8, e.aci + 22.5)
        m.kubbe(o, r, 11.7, kur, 0.72)
    m.govde(e.dik(-2, 1, 2, 7.6), 9.85, 11.6, ACIK, 1, mal(CAM, (60, 80, 84)))  # aydınlık feneri
    m.pencereler(e, -A, -B, A, B, 5.2, 0.55, 2.0, 6.2, 1, "gkb", cer=KUL)
    tackapi(m, e, A, -1.6, (1, 0), 7.0, 1.7, 13.0, 3.6, 10.2, SARI)
    tackapi(m, e, 1.0, B, (0, 1), 4.6, 0.9, 10.6, 2.4, 6.5, SARI, 1.6)
    o = e.n(A - 2.2, B - 2.2)  # minare: kare köşeden sekizgene, oradan açık-koyu şeritli silindire
    m.govde(e.dik(A - 4.9, B - 4.9, A + 0.3, B + 0.3), 0, 11.0, SARI)
    m.kasnak(o, 2.75, 11.0, 15.0, SARI, 0, 8, e.aci + 22.5)
    for i in range(14):
        m.donel(o, [(2.2 - i * 0.02, 15 + i * 0.9), (2.18 - i * 0.02, 15.9 + i * 0.9)], 20, KUL if i % 2 else ACIK, True)
    m.donel(o, [(1.95, 27.6), (2.1, 28.0), (2.4, 28.5), (2.9, 29.0), (2.9, 30.1), (2.75, 30.1), (2.75, 29.05), (0.1, 29.1)], 20, SARI)
    m.donel(o, [(1.45, 29.0), (1.4, 31.6), (1.55, 31.7)], 16, ACIK, True)
    m.kubbe(o, 1.5, 31.7, KUL, 0.7)
    return m


def sungurbey():
    e = Eksen((-11.8, -202.0), -7.2)
    A, B = 14.2, 18.5
    m = Model("Sungurbey Camii", e.o, SUNGURBEY, "1335 dolayı, İlhanlı dönemi. Dış ölçü 28,45 × 37,10 m. Doğuda çifte minare kaideli taçkapı ve sekizgen türbe; minarelerden biri 1948’de yenilendi.")
    m.govde(e.dik(-A, -B, A, B), 0, 11.5, SARI)
    m.govde(e.dik(-A - 0.25, -B - 0.25, A + 0.25, B + 0.25), 11.5, 11.9, KORNIS)
    m.kirma(e, -A, -B, A, B, 11.9, 0.30, mal(KIREMIT, (200, 84, 60)))
    o = e.n(1.6, -B + 6.4)  # mihrap önündeki mavi kubbe
    m.kasnak(o, 6.4, 11.9, 14.2, MERMER, 12, 24)
    m.kubbe(o, 6.2, 14.2, mal(KURSUN, (62, 126, 214)), 0.62)
    m.pencereler(e, -A, -B, A, B, 2.6, 1.5, 4.8, 7.0, 2, "gkb", bos={"k": (0, 4)})
    m.pencereler(e, -A, -B, A, B, 8.6, 1.0, 1.8, 7.0, 1, "gb")
    t = 1.0  # taçkapının ortası
    m.govde(e.dik(A, t - 6.3, A + 2.4, t - 2.9), 0, 15.5, SARI)
    m.govde(e.dik(A, t + 2.9, A + 2.4, t + 6.3), 0, 15.5, SARI)
    tackapi(m, e, A, t, (1, 0), 5.8, 2.2, 14.4, 4.4, 11.6, SARI, 2.4)
    for b in (t - 4.6, t + 4.6):
        m.acik(e.n(A + 2.4, b), e.yon(1, 0), 3.0, 1.2, 6.5, NIS, CERCEVE, 2)
    tackapi(m, e, 0, B, (0, 1), 7.6, 1.4, 14.2, 4.0, 10.5, SARI)
    m.minare(e.n(A + 0.9, t + 4.6), 38, 1.4, 17, ACIK)
    m.govde(cokgen(e.n(A + 0.9, t - 4.6), 1.7, 8), 15.5, 17.0, SARI)
    o = e.n(A + 4.4, -B + 5.0)  # türbe
    m.govde(e.dik(A, -B + 2.2, A + 3, -B + 7.8), 0, 8.0, SARI)
    m.govde(cokgen(o, 4.2, 8, math.radians(e.aci + 22.5)), 0, 9.0, SARI)
    m.kasnak(o, 4.3, 9.0, 9.5, KORNIS, 0, 8, e.aci + 22.5)
    m.alti_kose(o, 4.5, 9.5, 5.2, 8, SARI, e.aci + 22.5)
    for i in range(8):
        a = math.radians(e.aci + 45 * i)
        k = 4.2 * math.cos(math.pi / 8)
        m.acik((o[0] + k * math.cos(a), o[1] + k * math.sin(a)), (math.cos(a), math.sin(a)), 3.0, 1.2, 3.6, NIS, CERCEVE, 2)
    return m


def disari():
    e = Eksen((-299.6, 13.2), 6.5)
    A = 8.55
    m = Model("Dışarı Camii", e.o, CAMI, "Çelebi Hüsamettin Camii, XVI. yüzyıl. Harim 17,10 × 17,10 m, tek kubbeli; kuzeyde üç kubbeli son cemaat yeri, kuzeybatıda minare.")
    kur = mal(KURSUN, (70, 92, 104))
    m.govde(e.dik(-A, -A, A, A), 0, 10.2, SARI, 1, kur)
    m.govde(e.dik(-A - 0.25, -A - 0.25, A + 0.25, A + 0.25), 10.2, 10.6, KORNIS, 1, kur)
    m.pencereler(e, -A, -A, A, A, 1.3, 1.2, 2.2, 7.4, 0, "gdb")
    m.pencereler(e, -A, -A, A, A, 6.2, 1.0, 2.0, 7.4, 2, "gdb")
    m.kasnak(e.o, 8.1, 10.6, 12.8, SARI, 8, 16)
    m.kubbe(e.o, 7.9, 12.8, kur, 0.82)
    m.revak(e, -A, A, A, A + 5.4, 6.2, 1, 3, kur, SARI, kur)
    m.minare(e.n(-A - 0.2, A - 0.6), 32, 1.2, 11, KUL, GRI, 1, e.aci)
    return m


def pasa():
    e = Eksen((161.6, 453.2), 1.0)
    A, B = 15.3, 6.5
    m = Model("Paşa Camii", e.o, CAMI, "Murat Paşa Camii, 1670. Dıştan 13,00 × 30,60 m; farklı çapta dört kubbe, kuzeybatı köşede türbe, kuzey cephenin doğusunda tek şerefeli minare.")
    kur = mal(KURSUN, (168, 196, 196))
    m.govde(e.dik(-A, -B, A, B), 0, 8.4, SARI, 1, kur)
    m.govde(e.dik(-A - 0.25, -B - 0.25, A + 0.25, B + 0.25), 8.4, 8.8, KORNIS, 1, kur)
    m.pencereler(e, -A, -B, A, B, 1.2, 1.2, 2.1, 4.0, 0, "gdb")
    m.pencereler(e, -A, -B, A, B, 5.0, 1.0, 1.9, 4.0, 1, "gdb")
    for a, b, r, z in ((-1.2, 0.2, 5.7, 1.9), (10.2, 0.2, 4.6, 1.3), (-11.6, 3.0, 2.6, 0.8), (-11.6, -3.0, 2.6, 0.8)):
        o = e.n(a, b)
        m.kasnak(o, r + 0.1, 8.8, 8.8 + z, SARI, 8 if z > 1.4 else 0, 16)
        m.kubbe(o, r, 8.8 + z, kur, 0.72)
    beyaz = mal(SAC, (232, 236, 236))
    m.govde(e.dik(-8.5, B, 13.5, B + 6.0), 0, 4.6, SARI, 1, beyaz)  # önü kapatılmış son cemaat yeri
    m.pencereler(e, -8.5, B, 13.5, B + 6.0, 0.9, 2.2, 2.9, 3.6, 2, "dkb")
    m.govde(e.dik(11.4, -B - 8.5, 15.3, -B), 0, 3.6, SARI, 1, beyaz)
    m.minare(e.n(3.2, B + 0.6), 27, 1.15, 9.5, ACIK, GRI, 1, e.aci)
    o = (163.5, 431.5)  # avludaki şadırvan
    for i in range(8):
        a = math.pi / 4 * i
        m.govde(cokgen((o[0] + 3.4 * math.cos(a), o[1] + 3.4 * math.sin(a)), 0.2, 6), 0, 3.0, MERMER)
    m.donel(o, [(4.4, 3.0), (4.4, 3.4), (0.05, 5.6)], 8, GRI)
    return m


def kigili():
    e = Eksen((27.2, 72.4), 4.0)
    A, B = 7.9, 8.6
    m = Model("Kığılı Camii", e.o, CAMI, "1694-95, Hacı Hasan. Dıştan yaklaşık 15 × 17 m; 12 m çaplı kurşun kaplı kubbe, kuzeydoğu köşede tek şerefeli minare.")
    kur = mal(KURSUN, (136, 176, 186))
    m.govde(e.dik(-A, -B, A, B), 0, 8.6, SARI, 1, kur)
    m.govde(e.dik(-A - 0.25, -B - 0.25, A + 0.25, B + 0.25), 8.6, 9.0, KORNIS, 1, kur)
    m.pencereler(e, -A, -B, A, B, 1.2, 1.2, 2.1, 4.6, 0, "gdb", cer=MERMER)
    m.pencereler(e, -A, -B, A, B, 5.6, 0.9, 1.7, 7.0, 1, "gdb", cer=MERMER)
    m.acik(e.n(0, B), e.yon(0, 1), 0.1, 1.8, 3.2, KAPI, MERMER, 1)
    m.kasnak(e.o, 6.5, 9.0, 10.8, SARI, 8, 8, e.aci + 22.5)
    m.kubbe(e.o, 6.0, 10.8, kur, 0.78)
    m.minare(e.n(A - 0.6, B + 0.9), 27, 1.1, 9.6, ACIK, GRI, 1, e.aci)
    return m


def rahmaniye():
    e = Eksen((178.6, 23.2), 4.0)
    A = 4.9
    m = Model("Rahmaniye Camii", e.o, CAMI, "1747, Abdurrahman Paşa. Harim 9,25 × 12,20 m, kuzeyde üç gözlü son cemaat yeri, kuzeydoğu köşede tek şerefeli minare. Bugünkü kiremit çatı uydu fotoğrafından.")
    m.govde(e.dik(-A, -8, A, 4.2), 0, 6.0, SARI)
    m.govde(e.dik(-A, 4.2, A, 8), 0, 5.6, SARI)
    for a in (-3.2, 0, 3.2):
        m.acik(e.n(a, 8), e.yon(0, 1), 0.1, 2.3, 4.4, NIS, CERCEVE, 2)
    m.kirma(e, -A, -8, A, 8, 6.0, 0.40, mal(KIREMIT, (214, 122, 86)))
    m.pencereler(e, -A, -8, A, 4.2, 1.2, 1.0, 1.8, 3.6, 0, "gdb")
    m.minare(e.n(A + 0.6, 6.6), 20, 0.95, 6.4, ACIK, KUL, 1, e.aci)
    return m


def kible():
    e = Eksen((-186.3, -314.2), 6.0)
    m = Model("Kıble Camii", e.o, None, "Yeşil kubbeli küçük tarihi cami.")
    kur = mal(KURSUN, (92, 146, 122))
    m.govde(e.dik(-4.9, -4.9, 4.9, 4.9), 0, 6.4, SARI, 1, kur)
    m.govde(e.dik(-5.1, -5.1, 5.1, 5.1), 6.4, 6.75, KORNIS, 1, kur)
    m.pencereler(e, -4.9, -4.9, 4.9, 4.9, 1.4, 1.0, 1.8, 4.0, 1, "gd")
    m.kasnak(e.o, 4.5, 6.75, 8.2, SARI, 8, 8, e.aci + 22.5)
    m.kubbe(e.o, 4.3, 8.2, kur, 0.82)
    m.govde(e.dik(-12.0, -3.2, -4.9, 3.2), 0, 4.2, SARI)
    m.kirma(e, -12.0, -3.2, -4.9, 3.2, 4.2, 0.35, mal(KIREMIT, (188, 128, 104)), 0.3)
    m.minare(e.n(-5.6, 5.4), 18, 0.85, 6.6, ACIK, KUL, 1, e.aci)
    return m


def sokullu():
    e = Eksen(egiklik.anit_yeri((-10237.5, -8211.8)), 14.5)
    m = Model("Sokullu Mehmet Paşa Camii", e.o, "https://belleten.gov.tr/tam-metin/2497/tur",
              "Bor, 1574 dolayı. Bedesten ve arastanın üstüne kurulmuş cami, dıştan 24,10 × 24,30 m; kurşun çatılı, güneydoğu köşesinde tek şerefeli minare.")
    kur = mal(KURSUN, (196, 211, 210))
    almasik = mal(TAS, (196, 158, 128))  # taş ve tuğla sıraları
    A = 12.1
    m.govde(e.dik(-A, -A, A, A), 0, 5.2, SARI)  # bedesten katı
    m.govde(e.dik(-A, -A, A, A), 5.2, 11.6, almasik)
    m.govde(e.dik(-A - 0.3, -A - 0.3, A + 0.3, A + 0.3), 11.6, 12.0, KORNIS)
    m.kirma(e, -A, -A, A, A, 12.0, 0.24, kur)
    m.pencereler(e, -A, -A, A, A, 0.2, 2.2, 3.4, 4.0, 2, "db", KAPI)
    m.pencereler(e, -A, -A, A, A, 6.0, 1.3, 2.1, 3.9, 0)
    m.pencereler(e, -A, -A, A, A, 9.1, 1.0, 1.7, 3.9, 1)
    m.minare(e.n(A + 0.6, -A + 1.0), 33, 1.25, 12.4, ACIK, GRI, 1, e.aci)
    dam = mal(SAC, (206, 212, 202))
    m.govde(e.dik(-A - 8.5, -A - 9.5, A, -A), 0, 4.6, SARI, 1, dam)  # öndeki dükkân sırası
    m.govde(e.dik(-A - 8.5, -A, -A, 3.0), 0, 4.6, SARI, 1, dam)
    m.pencereler(e, -A - 8.5, -A - 9.5, A, -A, 0.1, 2.6, 3.2, 3.6, 1, "g", KAPI)
    return m


def hudavent():
    e = Eksen((-146.0, 541.6), 0)
    m = Model("Hüdavent Hatun Türbesi", e.o, TURBE, "1312, Selçuklu. Sekizgen gövde üstte on altı kenara dönüşür, üstü piramit külah; toplam yükseklik 15,5 m. Taçkapı doğuda.", "Türbe")
    m.govde(cokgen(e.o, 4.9, 8, math.pi / 8), 0, 1.2, SARI)
    m.govde(cokgen(e.o, 4.25, 8, math.pi / 8), 1.2, 7.4, SARI)
    m.donel(e.o, [(4.3, 7.4), (4.55, 7.9), (4.55, 9.2), (4.75, 9.35), (4.75, 9.7)], 16, SARI, False, 11.25)
    m.kasnak(e.o, 4.62, 8.2, 8.7, MERMER, 0, 16, 11.25)
    m.alti_kose(e.o, 4.8, 9.7, 5.4, 16, SARI, 11.25)
    m.donel(e.o, [(0.12, 14.9), (0.22, 15.2), (0.03, 15.6)], 6, ALTIN)
    k = 4.25 * math.cos(math.pi / 8)
    for i in range(1, 8):
        a = math.pi / 4 * i
        m.acik((e.o[0] + k * math.cos(a), e.o[1] + k * math.sin(a)), (math.cos(a), math.sin(a)), 1.9, 1.9, 4.6, NIS, CERCEVE, 2)
    tackapi(m, e, k, 0, (1, 0), 3.4, 0.6, 7.2, 1.9, 5.4, SARI, 1.1)
    return m


def gundogdu():
    e = Eksen((-151.4, 501.2), 0)
    A = 3.25
    m = Model("Gündoğdu Türbesi", e.o, TURBE, "1344 dolayı. Dıştan 6,50 × 6,50 m kare; köşeleri pahlı on iki kenarlı geçiş, piramit külah. Taçkapı doğuda, çift kollu merdivenli.", "Türbe")
    m.govde(e.dik(-A, -A, A, A), 0, 5.6, SARI)
    m.donel(e.o, [(3.7, 5.6), (3.45, 6.6), (3.45, 7.4), (3.65, 7.5), (3.65, 7.8)], 12, SARI, False, 15)
    m.alti_kose(e.o, 3.7, 7.8, 4.6, 12, SARI, 15)
    for n in ((0, 1), (-1, 0)):
        m.acik(e.n(A * n[0], A * n[1]), n, 2.6, 0.9, 1.6, PENCERE, MERMER, 0)
    tackapi(m, e, A, 0, (1, 0), 3.4, 0.45, 6.6, 1.9, 5.0, SARI, 1.0)
    m.govde(e.dik(A, -1.4, A + 1.6, 1.4), 0, 0.9, SARI)
    return m


def akmedrese():
    e = Eksen((-231.2, -106.6), 4.2)
    A, B = 10.9, 12.25
    m = Model("Ak Medrese", e.o, "https://kureansiklopedi.com/tr/detay/ak-medrese-nigde-a7474",
              "1409-10, Karamanoğlu Ali Bey. Dıştan 21,80 × 24,50 m, iki katlı; kuzeyde 12,10 m yüksek, 6,18 m geniş beyaz mermer taçkapı. Avlunun üstü bugün cam örtülü.", "Medrese")
    H = 9.4
    dam = mal(DAM, (222, 206, 174))
    a, b0, b1 = 4.6, -4.4, 6.4  # avlu
    for k in ((-A, -B, -a, B), (a, -B, A, B), (-a, -B, a, b0), (-a, b1, a, B)):
        m.govde(e.dik(*k), 0, H, SARI, 1, dam)
    for k in ((-A - 0.2, -B - 0.2, A + 0.2, -B + 0.35), (-A - 0.2, B - 0.35, A + 0.2, B + 0.2), (-A - 0.2, -B, -A + 0.35, B), (A - 0.35, -B, A + 0.2, B)):
        m.govde(e.dik(*k), H, H + 0.7, KORNIS)
    cam = mal(CAM, (70, 92, 92))
    m.govde(e.dik(-a, b0, a, b1), H - 0.4, H + 0.2, cam)
    m.kirma(e, -a, b0, a, b1, H + 0.2, 0.28, cam, 0.1)
    tackapi(m, e, 0, B, (0, 1), 6.18, 1.6, 12.1, 3.2, 8.8, MERMER, 1.7)
    for s in (-1, 1):  # taçkapının iki yanında ikiz kaş kemerli sofalar ve üst pencereler
        for d in (5.0, 8.6):
            m.acik(e.n(s * d, B), e.yon(0, 1), 5.2, 2.4, 3.2, NIS, CERCEVE, 2)
            m.acik(e.n(s * d, B), e.yon(0, 1), 1.3, 1.0, 1.9, PENCERE, CERCEVE, 0)
    m.pencereler(e, -A, -B, A, B, 1.6, 0.8, 1.4, 4.6, 0, "gdb")
    m.pencereler(e, -A, -B, A, B, 5.8, 0.9, 1.7, 4.6, 0, "gdb")
    return m


def serit(m, yol, z, tepe, tas, ort, sacak=0.3):
    """Kırık çizgi boyunca giden uzun yapı ve beşik çatısı. yol: [(batı kenarı, doğu kenarı)...]"""
    N = lambda p, h: (*p, h)
    ara = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    for (b0, d0), (b1, d1) in zip(yol, yol[1:]):
        m.govde([b1, d1, d0, b0], 0, z, tas)
        o0, o1 = ara(b0, d0, 0.5), ara(b1, d1, 0.5)
        m.yuz([N(b0, z), N(o0, tepe), N(o1, tepe), N(b1, z)], ort)
        m.yuz([N(d0, z), N(o0, tepe), N(o1, tepe), N(d1, z)], ort)
        m.kaba.append(([ara(b1, d1, 0.2), ara(b1, d1, 0.8), ara(b0, d0, 0.8), ara(b0, d0, 0.2)], z, z + (tepe - z) * 0.6, ort))
    for b, d in (yol[0], yol[-1]):
        m.yuz([N(b, z), N(d, z), N(ara(b, d, 0.5), tepe)], tas)


def bedesten():
    m = Model("Sokullu Mehmet Paşa Bedesteni", (23, -152), HAN, "1574 dolayı. Dıştan 14,70 × 76,50 m, arasta tipinde; 48 dükkân. Kendi türünün en uzun örneklerinden.", "Bedesten")
    yol = [((25.0, -114.6), (39.3, -117.4)), ((16.2, -150.0), (30.6, -152.6)), ((6.6, -186.8), (21.0, -190.2))]
    serit(m, yol, 5.6, 9.0, SARI, mal(KURSUN, (132, 176, 190)))
    for (b0, d0), (b1, d1) in zip(yol, yol[1:]):
        for (p, q), yan in (((b0, b1), -1), ((d1, d0), 1)):
            L = math.dist(p, q)
            n = ((q[1] - p[1]) / L, -(q[0] - p[0]) / L)
            if n[0] * yan < 0:
                n = (-n[0], -n[1])
            adet = int(L / 3.3)
            for i in range(adet):
                t = (i + 0.5) / adet
                m.acik((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), n, 0.1, 2.1, 3.3, KAPI, mal(DUZ, (178, 112, 84)), 2)
    for b, d, s in ((*yol[0], 1), (*yol[-1], -1)):
        L = math.dist(b, d)
        n = ((d[1] - b[1]) / L, -(d[0] - b[0]) / L)
        if n[1] * s < 0:
            n = (-n[0], -n[1])
        m.acik(((b[0] + d[0]) / 2, (b[1] + d[1]) / 2), n, 0.1, 3.4, 4.8, NIS, CERCEVE, 2)
    return m


def kilise(ad, bilgi, o, aci, A, B, H, tas, kuzey, guney, kaynak=None):
    o = egiklik.anit_yeri(o)
    e = Eksen(o, aci)
    m = Model(ad, o, kaynak, bilgi, "Kilise")
    m.govde(e.dik(-A, -B, A, B), 0, H, tas)
    m.govde(e.dik(-A - 0.3, -B - 0.3, A + 0.3, B + 0.3), H - 0.4, H, KORNIS)
    m.besik(e, -A, -B, A, B, H, 0.40, mal(SAC, kuzey), tas, mal(SAC, guney))
    m.pencereler(e, -A, -B, A, B, 3.0, 1.2, 3.4, 4.4, 1, "gk")
    m.pencereler(e, -A, -B, A, B, 4.2, 1.1, 2.6, 5.0, 1, "db")
    m.acik(e.n(-A, 0), e.yon(-1, 0), 0.1, 2.2, 3.6, KAPI, MERMER, 1)
    return m


KENVANTER = "https://www.kulturportali.gov.tr/turkiye/nigde/gezilecekyer/"


def sahmescidi():
    e = Eksen((342.4, 106.4), -1)
    A, B, H = 6.35, 4.35, 4.6
    m = Model("Şah Mescidi", e.o, KENVANTER + "sah-mescd", "XV. yüzyıl ortası. Dıştan 8,70 × 12,70 m, enine dikdörtgen; yıkılan ahşap tavanın yerine düz beton atılmış, minaresi ve son cemaat yeri yok.")
    m.govde(e.dik(-A, -B, A, B), 0, H, SARI, 1, mal(DAM, (222, 224, 206)))
    m.govde(e.dik(-A - 0.3, -B - 0.3, A + 0.3, B + 0.3), H, H + 0.25, KORNIS, 1, mal(DAM, (222, 224, 206)))
    m.pencereler(e, -A, -B, A, B, 1.3, 0.9, 1.5, 3.2, 0, bos={"k": (0, 1.6)})
    m.acik(e.n(0, B), e.yon(0, 1), 0.1, 1.5, 2.4, KAPI, MERMER, 1)
    return m


def hanim():
    """Çatının batı bölümü yayımlanan 8,70 × 16,90 m ölçüye uyuyor; doğusundaki ek fotoğraftan."""
    e = Eksen((262.6, -237.8), -15)
    A, B, H = 8.45, 4.35, 5.4
    ort = mal(KIREMIT, (186, 92, 88))
    m = Model("Hanım Camii", e.o, KENVANTER + "hanim-cam", "1452, Murat oğlu Hacı Dursun. Dıştan 8,70 × 16,90 m, enine dikdörtgen, düz ahşap tavanlı; tek şerefeli minareli, son cemaat yeri yok. Minarenin yeri temsilîdir.")
    m.govde(e.dik(-A, -B, A, B), 0, H, SARI)
    m.govde(e.dik(-A - 0.25, -B - 0.25, A + 0.25, B + 0.25), H - 0.3, H, KORNIS)
    m.pencereler(e, -A, -B, A, B, 1.5, 1.0, 1.9, 3.3, 1, "gkb", bos={"k": (0, 1.7)})
    m.acik(e.n(0, B), e.yon(0, 1), 0.1, 1.7, 2.8, KAPI, MERMER, 1)
    m.kirma(e, -A, -B, A, B, H, 0.40, ort)
    m.govde(e.dik(A, -B - 1.2, A + 9.6, B + 0.6), 0, H - 0.6, SIVA)
    m.pencereler(e, A, -B - 1.2, A + 9.6, B + 0.6, 1.4, 1.1, 1.6, 3.0, 0, "gdk")
    m.kirma(e, A, -B - 1.2, A + 9.6, B + 0.6, H - 0.6, 0.36, ort)
    m.minare(e.n(-A - 1.2, B - 1.4), 23, 0.95, 6.2, ACIK, GRI, 1, e.aci)
    return m


def kesikbas():
    e = Eksen((65.2, -450.6), 0)
    A, B, H = 8.4, 6.6, 6.2
    m = Model("Kesikbaş Camii", e.o, None, "Taban ve çatı uydu fotoğrafından; minarenin yeri ve duvar yüksekliği temsilîdir.")
    m.govde(e.dik(-A, -B, A, B), 0, H, SIVA)
    m.govde(e.dik(-A - 0.25, -B - 0.25, A + 0.25, B + 0.25), H - 0.3, H, KORNIS)
    m.pencereler(e, -A, -B, A, B, 1.6, 1.2, 2.6, 3.4, 1, bos={"k": (0, 1.9)})
    m.acik(e.n(0, B), e.yon(0, 1), 0.1, 1.9, 3.1, KAPI, MERMER, 1)
    m.kirma(e, -A, -B, A, B, H, 0.40, mal(KIREMIT, (176, 104, 78)))
    m.minare(e.n(-A - 1.0, B - 1.6), 27, 1.0, H, ACIK, GRI, 1)
    return m


def kesikbasturbe():
    e = Eksen((80.6, -453.4), 0)
    A, B, H = 4.975, 2.7, 3.8
    m = Model("Kesikbaş (Şemsi Tebrizi) Türbesi", e.o, KENVANTER + "kesikbas-semsi-tebrizi--turbesi", "Dıştan 5,40 × 9,95 m, doğu-batı doğrultulu, tek katlı; sarımtırak ince yonu trakit. Ağaçların altında kaldığı için yeri birkaç metre yaklaşıktır.", "Türbe")
    m.govde(e.dik(-A, -B, A, B), 0, H, SARI, 1, TOPRAK)
    m.govde(e.dik(-A - 0.2, -B - 0.2, A + 0.2, B + 0.2), H, H + 0.25, KORNIS, 1, TOPRAK)
    m.pencereler(e, -A, -B, A, B, 1.2, 0.8, 1.3, 3.2, 0, "gk")
    m.acik(e.n(A, 0), e.yon(1, 0), 0.1, 1.2, 2.1, KAPI, MERMER, 1)
    return m


TRIBUN_HARF = {  # 5 koltuk öbeği eninde, 7 sıra boyunda; üst satır en arkadaki sıra
    "N": ("1...1", "11..1", "1.1.1", "1.1.1", "1..11", "1...1", "1...1"), "İ": ("..1..", ".....", "..1..", "..1..", "..1..", "..1..", "..1.."),
    "Ğ": (".111.", ".....", ".111.", "1....", "1.111", "1...1", ".111."), "D": ("1111.", "1...1", "1...1", "1...1", "1...1", "1...1", "1111."),
    "E": ("11111", "1....", "1....", "1111.", "1....", "1....", "11111"), "5": ("11111", "1....", "1111.", "....1", "....1", "1...1", ".111."),
    "1": ("..1..", ".11..", "..1..", "..1..", "..1..", "..1..", ".111."),
}


def stat():
    """2022-2025'te yeniden yapıldı; saha, pist ve tribünlerin yeri Sentinel-2'den (Ekim 2026), görünüşü 2025 havadan fotoğraflarından."""
    import random
    zar = random.Random(51)
    e = Eksen((578, -31), -1.2)
    m = Model("Niğde 5 Şubat Stadyumu", e.o, "https://www.sporx.com/nigde-5-subat-sehir-stadi-acildi-SXHBQ1132180SXQ", "2025'te açılan 7.500 kişilik stat. Tribünlerin yeri ve boyu uydudan; koltuklar, katlanır çatı, arka cepheler, çevre duvarı ve ışık direkleri 2025 fotoğraflarından. Yükseklikler yaklaşıktır.", "Stadyum")
    beton, zar_ = mal(DAM, (196, 194, 188)), mal(DUZ, (238, 239, 239))
    duvar, acik, celik, koyu = mal(DUZ, (176, 181, 186)), mal(DUZ, (206, 209, 211)), mal(DUZ, (104, 108, 112)), mal(DUZ, (40, 42, 46))
    beyaz, kirmizi, mavi, sari, siyah = mal(DUZ, (240, 240, 238)), mal(DUZ, (186, 24, 40)), mal(DUZ, (38, 56, 142)), mal(DUZ, (236, 184, 34)), mal(DUZ, (52, 50, 54))
    yesil = mal(CAM, (58, 84, 84))
    B, SIRA, DERIN, KAT = 58, 14, 1.58, 0.68  # yarı boy, sıra sayısı, sıranın derinliği ve yükselişi
    A0 = 48.0
    for s, harfler in ((1, " NİĞDE "), (-1, "51   51")):
        N = lambda a, b, h: (*e.n(s * a, b), h)
        D = lambda a0, b0, a1, b1: e.dik(min(s * a0, s * a1), min(b0, b1), max(s * a0, s * a1), max(b0, b1))
        U = lambda u: -s * u  # u: sahadan bakana göre soldan sağa
        m.govde(D(A0, -B, A0 + 0.3, B), 0, 2.3, acik)
        for i in range(SIRA):
            m.govde(D(A0 + i * DERIN, -B, A0 + (i + 1) * DERIN + (0.1 if i < SIRA - 1 else 0), B), 0, 1.3 + i * KAT, beton)
        bolme, mer = 2 * B / 7, 1.7
        for k in range(7):
            u0 = -B + k * bolme
            vip = s < 0 and k in (2, 3, 4)
            for i in range(SIRA):  # sarı merdiven ve koltuk sıraları
                z, a = 1.3 + i * KAT, A0 + i * DERIN
                m.yuz([N(a + 0.02, U(u0 + 0.05), z + 0.06), N(a + 0.02, U(u0 + mer), z + 0.06), N(a + DERIN, U(u0 + mer), z + 0.06 + KAT * 0.9), N(a + DERIN, U(u0 + 0.05), z + 0.06 + KAT * 0.9)], sari)
                n, harf = 24, harfler[k]
                en = (bolme - mer) / n
                renk = []
                for q in range(n):
                    r = siyah if vip and (k == 3 or i > 4) else kirmizi
                    if i == SIRA - 1 or (i >= SIRA - 5 and zar.random() < 0.14 * (i - SIRA + 6)) or zar.random() < 0.04:
                        r = siyah if vip else mavi
                    if harf != " " and 3 <= i <= 9 and 7 <= q < 17 and TRIBUN_HARF[harf][9 - i][(q - 7) // 2] == "1":
                        r = beyaz
                    renk.append(r)
                q = 0
                while q < n:
                    p = q
                    while q < n and renk[q] == renk[p]:
                        q += 1
                    b0, b1 = U(u0 + mer + p * en), U(u0 + mer + q * en)
                    m.yuz([N(a + 0.35, b0, z + 0.34), N(a + 0.35, b1, z + 0.34), N(a + 1.1, b1, z + 0.86), N(a + 1.1, b0, z + 0.86)], renk[p])
        for b in (-B, B):  # tribünün yan duvarları
            y = b + (0.3 if b > 0 else -0.3)
            m.govde(D(A0, b, A0 + 8, y), 0, 5.2, acik)
            m.govde(D(A0 + 8, b, A0 + 16, y), 0, 9.2, acik)
            m.govde(D(A0 + 16, b, 74.5, y), 0, 12.4, acik)
        m.govde(D(70.1, -B, 74.5, B), 0, 12.4, duvar)
        G = 12
        g = 2 * B / G
        kar = lambda a, tepe: 14.0 + (74.8 - a) * 0.155 + (2.3 if tepe else 0)  # çatı sahaya doğru yükselir
        for i in range(G):  # katlanır beyaz örtü: her gözde bir sırt
            b0, bm, b1 = -B + i * g, -B + (i + 0.5) * g, -B + (i + 1) * g
            for p, q, tp, tq in ((b0, bm, 0, 1), (bm, b1, 1, 0)):
                m.yuz([N(49, p, kar(49, tp)), N(49, q, kar(49, tq)), N(75.3, q, kar(75.3, tq)), N(75.3, p, kar(75.3, tp))], zar_)
            m.yuz([N(74.7, b0, kar(75, 0)), N(74.7, b1, kar(75, 0)), N(74.7, bm, kar(75, 1) - 0.05)], duvar)  # arkadaki gri üçgen
            serit = lambda P, Q, w=0.16: m.yuz([(P[0], P[1], P[2] - w), (Q[0], Q[1], Q[2] - w), (Q[0], Q[1], Q[2] + w), (P[0], P[1], P[2] + w)], celik)
            m.govde(D(74.5, b0 - 0.22, 75.0, b0 + 0.22), 0, kar(75, 0), celik)
            serit(N(75.1, b0, kar(75, 0)), N(75.1, bm, kar(75, 1))), serit(N(75.1, bm, kar(75, 1)), N(75.1, b1, kar(75, 0)))
            serit(N(75.05, b0, 9.2), N(75.05, bm, 13.9), 0.1), serit(N(75.05, bm, 13.9), N(75.05, b1, 9.2), 0.1)
            serit(N(49.2, b0, kar(49, 0) - 0.2), N(74.6, b0, kar(75, 0) - 0.2)), serit(N(50, bm, kar(50, 1) - 0.25), N(71, b0, 11.2), 0.13)
            if i % 2 == 1 or i in (5, 6):  # camlı gözler: altta kapı, üstte pencere
                m.acik(e.n(s * 74.5, bm), e.yon(s, 0), 0.15, g * 0.72, 3.5, yesil, celik, 0)
                m.acik(e.n(s * 74.5, bm), e.yon(s, 0), 5.0, g * 0.72, 3.3, yesil, celik, 0)
            elif i % 4 == 2:
                m.acik(e.n(s * 74.5, bm), e.yon(s, 0), 0.15, 1.9, 2.4, koyu, celik, 0)
        m.govde(D(74.5, B - 0.22, 75.0, B + 0.22), 0, kar(75, 0), celik)
        m.govde(D(74.5, -B, 74.62, B), 4.2, 4.5, acik)
        m.kaba.append((D(49, -B, 75.3, B), 14.6, 17.6, zar_))
        m.yuk = max(m.yuk, 20.3)
        for b in (-20, 20):  # yedek kulübeleri
            m.govde(D(45.6, b - 5, 47, b + 5), 0.05, 2.1, acik)
    for s in (-1, 1):  # pistin iki ucunu saran duvar ve üstündeki beyaz kafes
        n, K = 22, []
        for i in range(n + 1):
            t = math.pi * i / n
            K.append((50.5 * math.cos(t), s * (58 + 36.5 * math.sin(t))))
        for i, (p, q) in enumerate(zip(K, K[1:])):
            o = (math.hypot(p[0], p[1] - s * 58), math.hypot(q[0], q[1] - s * 58))
            dis = lambda v, c: (v[0] * (1 + c / 50), s * 58 + (v[1] - s * 58) * (1 + c / 40))
            h = [e.n(*p), e.n(*q), e.n(*dis(q, 0.4)), e.n(*dis(p, 0.4))]
            m.govde(h if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(h, h[1:] + h[:1])) > 0 else h[::-1], 0, 3.1, duvar)
            P, Q = e.n(*dis(p, 0.2)), e.n(*dis(q, 0.2))
            bar = lambda X, Y, x, y, w=0.07: m.yuz([(*X, x - w), (*Y, y - w), (*Y, y + w), (*X, x + w)], beyaz)
            bar(P, Q, 4.95, 4.95, 0.1), bar(P, Q, 3.3, 3.3)
            O = ((P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2)
            bar(P, O, 3.2, 4.9), bar(O, Q, 4.9, 3.2)
    for a, b in ((-60, 68), (60, 68), (-60, -68), (60, -68)):  # dört ışık direği
        m.donel(e.n(a, b), [(0.55, -1), (0.42, 14), (0.26, 33)], 10, acik)
        y = math.atan2(-b, -a)
        d = Eksen(e.n(a, b), math.degrees(y) + e.aci)
        m.govde(d.dik(-0.1, -2.6, 0.35, 2.6), 30.6, 34.4, acik)
        for z in (31, 31.9, 32.8, 33.7):
            k = [d.n(0.42, -2.4), d.n(0.42, 2.4)]
            m.yuz([(*k[0], z), (*k[1], z), (*k[1], z + 0.55), (*k[0], z + 0.55)], beyaz)
    m.govde(e.dik(-4.6, 96, 4.6, 96.6), 5.4, 10.6, koyu)  # kuzey uçtaki skor tabelası
    for a in (-3.4, 3.4):
        m.govde(e.dik(a - 0.2, 96.1, a + 0.2, 96.5), 0, 5.5, celik)
    for s in (-1, 1):  # kaleler
        y = 4 + s * 52.4
        for a in (-3.66, 3.66):
            m.govde(e.dik(a - 0.06, y - 0.06, a + 0.06, y + 0.06), 0.05, 2.5, beyaz)
        m.govde(e.dik(-3.72, y - 0.06, 3.72, y + 0.06), 2.44, 2.56, beyaz)
    return m


def saat_modunu(h):
    alan = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(h, h[1:] + h[:1]))
    return h if alan > 0 else h[::-1]


def mazgal(m, h, alt, tas=SARI, adim=1.7):
    for (x0, y0), (x1, y1) in zip(h, h[1:] + h[:1]):
        b = math.hypot(x1 - x0, y1 - y0)
        e = Eksen((x0, y0), math.degrees(math.atan2(y1 - y0, x1 - x0)))
        for i in range(int(b / adim)):
            m.govde(e.dik(i * adim, 0, i * adim + adim * 0.55, 0.5), alt, alt + 0.85, tas)


def sur(m, yol, kalin, ust, tas=SARI, dis=True):
    for (x0, y0), (x1, y1) in zip(yol, yol[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        e = Eksen((x0, y0), math.degrees(math.atan2(y1 - y0, x1 - x0)))
        m.govde(e.dik(-kalin / 2, -kalin / 2, L + kalin / 2, kalin / 2), 0, ust, tas)
        for i in range(int(L / 1.7) if dis else 0):
            m.govde(e.dik(i * 1.7, -kalin / 2, i * 1.7 + 0.95, -kalin / 2 + 0.5), ust, ust + 0.85, tas)


def kale():
    """İç kale: üst düzlük, sur kalıntıları, ana kule ve köşe burcunda 1901-02 tarihli ongen saat kulesi."""
    m = Model("Niğde Kalesi", (180.0, 90.0), KALE, "Ana kule tepenin en yüksek yerinde. Saat kulesi 1901-02: kaidesi ve gövdesi ongen, minareyi andırır. Yerleri uydu fotoğrafından; yükseklikler gölge boyundan yaklaşık.", "Kale")
    duzluk = saat_modunu([(157, 106.5), (169.5, 110), (170, 115), (191, 115.5), (201, 102.5), (199, 88), (195.5, 78), (188, 77.5), (163, 87.5), (161.5, 98)])
    m.govde(duzluk, 0, 7.0, SARI, 1, mal(DAM, (206, 198, 166)))
    sur(m, [(157.5, 106), (169.5, 109.6), (170.4, 114.6), (191, 115)], 1.0, 8.0)
    sur(m, [(191, 115), (200.6, 102.5), (198.6, 88), (195.5, 79)], 1.0, 8.0, dis=False)
    sur(m, [(161.5, 87), (167.5, 83.6), (178.2, 76.2), (174.6, 67.6)], 2.6, 9.0)
    burc = saat_modunu([(158.6, 86.5), (159.6, 79.4), (164.6, 79.4), (164.6, 87.5)])
    m.govde(burc, 0, 10.5, SARI)
    mazgal(m, burc, 10.5)
    # Ana kule
    kule = saat_modunu([(183.2, 73.6), (199.2, 62.8), (193.2, 52.6), (177.4, 63.4)])
    m.govde([(orta(kule)[0] + (x - orta(kule)[0]) * 1.05, orta(kule)[1] + (y - orta(kule)[1]) * 1.05) for x, y in kule], 0, 5, SARI, 0.96)
    m.govde(kule, 5, 20.5, SARI, 1, mal(DAM, (222, 206, 182)))
    m.govde([(orta(kule)[0] + (x - orta(kule)[0]) * 1.03, orta(kule)[1] + (y - orta(kule)[1]) * 1.03) for x, y in kule], 19.9, 20.5, KORNIS, 1, mal(DAM, (222, 206, 182)))
    mazgal(m, kule, 20.5)
    for (x0, y0), (x1, y1) in zip(kule, kule[1:] + kule[:1]):
        L = math.hypot(x1 - x0, y1 - y0)
        n = ((y1 - y0) / L, -(x1 - x0) / L)
        for t in (0.25, 0.5, 0.75):
            m.acik((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), n, 13.0, 0.6, 2.2, NIS, CERCEVE, 1)
    # Saat kulesi
    o = (159.2, 101.4)
    m.govde(cokgen(o, 4.4, 10), 0, 9.5, SARI, 0.92)
    m.govde(cokgen(o, 3.0, 10), 9.5, 14.5, SARI)
    m.kasnak(o, 3.15, 14.5, 15.0, KORNIS, 0, 10)
    m.donel(o, [(2.3, 15.0), (2.15, 25.5)], 10, ACIK)
    m.donel(o, [(2.15, 25.5), (2.6, 26.1), (3.1, 26.5), (3.1, 27.6), (2.95, 27.6), (2.95, 26.6), (0.1, 26.6)], 10, SARI)
    m.donel(o, [(1.85, 26.6), (1.85, 32.0), (2.2, 32.3), (2.2, 32.6)], 10, ACIK)
    k = 1.85 * math.cos(math.pi / 10)
    for i in range(5):  # kadranlar
        a = math.pi / 10 + i * 2 * math.pi / 5
        m.acik((o[0] + k * math.cos(a), o[1] + k * math.sin(a)), (math.cos(a), math.sin(a)), 30.0, 0.95, 1.1, mal(DUZ, (250, 249, 242)), KUL, 1)
    for i in range(10):  # üstteki açık köşk
        a = 2 * math.pi * i / 10
        m.govde(cokgen((o[0] + 1.6 * math.cos(a), o[1] + 1.6 * math.sin(a)), 0.18, 6), 32.6, 35.0, SARI)
    m.donel(o, [(2.0, 35.0), (2.0, 35.4), (0.05, 38.0)], 10, GRI)
    m.donel(o, [(0.1, 37.8), (0.2, 38.4), (0.02, 39.2)], 6, ALTIN)
    return m


OZEL = [alaaddin, sungurbey, disari, pasa, kigili, rahmaniye, kible, sokullu, hudavent, gundogdu, akmedrese, bedesten, kale,
        sahmescidi, hanim, kesikbas, kesikbasturbe, stat,
        lambda: kilise("Ermeni Kilisesi", "XIX. yüzyıl. Taban ve çatı uydu fotoğrafından.", (-120.2, -292.0), -11.5, 12.3, 7.7, 9.5, SARI, (196, 188, 172), (214, 208, 188)),
        lambda: kilise("Bor Ermeni Kilisesi", "Taban, çatı ve yön uydu fotoğrafından; duvar yüksekliği gölgeden.", (-10355.5, -8168.5), 39.5, 14.2, 8.6, 10.0, SARI, (160, 182, 176), (208, 208, 202))]


def main():
    from shapely.geometry import Polygon, shape
    from shapely.ops import unary_union
    from shapely.strtree import STRtree
    listem = json.loads((Path(__file__).resolve().parent / "camiler.json").read_text(encoding="utf-8"))
    for s in listem:
        dx, dy = (b - a for a, b in zip((s["x"], s["y"]), egiklik.anit_yeri((s["x"], s["y"]))))
        s["x"], s["y"] = s["x"] + dx, s["y"] + dy
        for k in ("kubbe", "sadirvan"):
            if s.get(k):
                s[k] = [s[k][0] + dx, s[k][1] + dy, *s[k][2:]]
    modeller = [f() for f in OZEL] + [(kubbeli if s["tip"] == "kubbe" else catili)(s) for s in listem]
    yol = VERI / "binalar.geojson"
    veri = json.loads(yol.read_text(encoding="utf-8"))
    egiklik.yerine(veri)
    kalan = [f for f in veri["features"] if not f["properties"].get("m")]
    tabanlar = [unary_union([Polygon(h).buffer(0) for h in m.tabanlar]) for m in modeller]
    agac = STRtree(tabanlar)
    yeni, silinen = [], 0
    for f in kalan:
        g = f["geometry"]
        h = Polygon([metre(q) for q in (g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0])]).buffer(0)
        c = h.centroid
        ort = sum(h.intersection(tabanlar[i]).area for i in agac.query(h))
        # Haritadaki eski cami çizimleri fotoğrafa göre kaymış olabiliyor
        eski = f["properties"].get("s") == "mosque" and any(math.dist(c.coords[0], m.o) < 22 for m in modeller)
        if eski or ort > 0.35 * h.area:
            silinen += 1
        else:
            yeni.append(f)
    parcalar = []
    for m, t in zip(modeller, tabanlar):
        for g in getattr(t, "geoms", [t]):
            if g.area < 12:
                continue
            oz = {"h": round(m.yuk, 1), "m": 1, "s": "mosque" if not m.tur else "historic", "a": round(g.area), "k": 0}
            if m.ad:
                oz["ad"] = m.ad
            yeni.append({"type": "Feature", "properties": oz, "geometry": {"type": "Polygon", "coordinates": [[derece(p) for p in g.exterior.coords]]}})
        zemin, kare = rakim(m.o), f"{math.floor(m.o[0] / 1000)}_{math.floor(m.o[1] / 1000)}"
        for h, alt, ust, malz in m.kaba:
            # MapLibre her kütleyi kendi ortasındaki araziye oturtur; eğimde kaymasın diye farkı düzelt
            fark = zemin - rakim(orta(h))
            oz = {"b": round(max(0, alt + fark), 1) if alt > 0 else 0, "h": round(ust + fark, 1), "t": kare,
                  "r": "%02x%02x%02x" % tuple(malzemeler[malz][1:]), "m": malzemeler[malz][0]}
            oz.update({k: v for k, v in (("ad", m.ad), ("kaynak", m.kaynak), ("bilgi", m.bilgi), ("tur", m.tur)) if v})
            halka = [derece(p) for p in h]
            parcalar.append({"type": "Feature", "properties": oz, "geometry": {"type": "Polygon", "coordinates": [halka + halka[:1]]}})
    veri["features"] = yeni
    anit = {"malzeme": malzemeler, "model": [{"ad": m.ad, "o": yuv(m.o), "p": m.p} for m in modeller]}
    for ad, v in (("anitlar.geojson", {"type": "FeatureCollection", "features": parcalar}), ("anit.json", anit), ("binalar.geojson", veri)):
        d = VERI / ad
        d.write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{ad} {d.stat().st_size / 1e6:.1f} MB")
    print(len(modeller), "yapı;", silinen, "eski bina yerini modele bıraktı")


if __name__ == "__main__":
    main()

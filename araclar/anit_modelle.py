"""Kale ve camilerin 3D modellerini (sur, kubbe, minare) docs/veri/anitlar.geojson olarak üretir.

Kurulum: pip install pillow      Çalıştırma: python3 araclar/anit_modelle.py
veri_indir.py'den sonra çalıştırılmalı; modellenen binaları binalar.geojson'da "m" ile işaretler.

Her model, üst üste konan ince dilimlerden oluşur. Ölçüler metre, konumlar O noktasına göre (doğu, kuzey).
"""
import io
import json
import math
import urllib.request
from pathlib import Path

from PIL import Image

VERI = Path(__file__).resolve().parent.parent / "docs" / "veri"
O = (34.6775, 37.9675)
KX, KY = 111320 * math.cos(math.radians(O[1])), 110950

ALAADDIN = "https://www.ktb.gov.tr/Eklenti/48876,aladdinpdf.pdf"
SUNGURBEY = "https://www.ktb.gov.tr/Eklenti/50176,sungurbey-camipdf.pdf"
KALE = "https://nigde.ktb.gov.tr/TR-74362/kale-ve-kuleler.html"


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


# ---- Geometri ----
def orta(h):
    return (sum(p[0] for p in h) / len(h), sum(p[1] for p in h) / len(h))


def cokgen(m, r, n=20, aci=0.0):
    return [(m[0] + r * math.cos(aci + 2 * math.pi * i / n), m[1] + r * math.sin(aci + 2 * math.pi * i / n))
            for i in range(n)]


def olcekle(h, k, m=None):
    m = m or orta(h)
    return [(m[0] + (x - m[0]) * k, m[1] + (y - m[1]) * k) for x, y in h]


class Eksen:
    """Yapının kendi eksenleri: u ve v birim vektörleriyle yerel koordinat."""

    def __init__(self, baslangic, u):
        b = math.hypot(*u)
        self.o, self.u = baslangic, (u[0] / b, u[1] / b)
        self.v = (-self.u[1], self.u[0])
        self.aci = math.atan2(self.u[1], self.u[0])

    def n(self, a, b):
        return (self.o[0] + a * self.u[0] + b * self.v[0], self.o[1] + a * self.u[1] + b * self.v[1])

    def dik(self, a0, b0, a1, b1):
        return [self.n(a0, b0), self.n(a1, b0), self.n(a1, b1), self.n(a0, b1)]


class Model:
    def __init__(self, ad, zemin, kaynak=None):
        self.ad, self.zemin, self.kaynak, self.parcalar = ad, rakim(zemin), kaynak, []

    def ekle(self, halka, alt, ust, renk):
        # Harita her parçayı kendi ortasındaki araziye oturtur; eğimde parçalar kaymasın diye farkı düzelt
        fark = self.zemin - rakim(orta(halka))
        oz = {"b": round(max(0, alt + fark), 2) if alt > 0 else 0, "h": round(ust + fark, 2), "r": renk}
        if self.ad:
            oz["ad"] = self.ad
        if self.kaynak:
            oz["kaynak"] = self.kaynak
        halka = [derece(p) for p in halka]
        self.parcalar.append({"type": "Feature", "properties": oz,
                              "geometry": {"type": "Polygon", "coordinates": [halka + halka[:1]]}})

    def kubbe(self, m, r, alt, yukseklik, renk="kubbe", dilim=14):
        # Dilimler eşit açıyla: eğri tepede de düzgün görünür
        for i in range(dilim):
            a0, a1 = (math.pi / 2 * k / dilim for k in (i, i + 1))
            self.ekle(cokgen(m, max(r * math.cos((a0 + a1) / 2), 0.15), 28),
                      alt + yukseklik * math.sin(a0), alt + yukseklik * math.sin(a1), renk)
        self.ekle(cokgen(m, 0.15, 6), alt + yukseklik, alt + yukseklik + 1.4, "alem")

    def kulah(self, m, r, alt, yukseklik, n=16, renk="kursun", dilim=12, aci=0.0):
        for i in range(dilim):
            self.ekle(cokgen(m, max(r * (1 - (i + 0.5) / dilim), 0.12), n, aci),
                      alt + yukseklik * i / dilim, alt + yukseklik * (i + 1) / dilim, renk)

    def minare(self, m, boy, r=1.35, kaide=7.0):
        """Osmanlı tipi: kaide, gövde, tek şerefe, petek, kurşun külah."""
        serefe = kaide + (boy - kaide) * 0.62
        petek = kaide + (boy - kaide) * 0.80
        self.ekle(cokgen(m, r * 1.45, 8, math.pi / 8), 0, kaide, "tas")
        self.ekle(cokgen(m, r), kaide, serefe - 0.8, "acik")
        self.ekle(cokgen(m, r * 1.35), serefe - 0.8, serefe - 0.4, "tas")
        self.ekle(cokgen(m, r * 1.75), serefe - 0.4, serefe + 0.9, "tas")
        self.ekle(cokgen(m, r * 0.8), serefe + 0.9, petek, "acik")
        self.kulah(m, r * 1.0, petek, boy - petek)


def alaaddin(h):
    """1223. Üç kubbe güneyde, taçkapı doğuda, tek şerefeli minare kuzeydoğu köşesinde."""
    gd = max(h, key=lambda p: p[0] - p[1])
    kd = max(h, key=lambda p: p[0] + p[1])
    gb = min(h, key=lambda p: p[0] + p[1])
    e = Eksen(gd, (kd[0] - gd[0], kd[1] - gd[1]))  # a: güneyden kuzeye, b: doğudan batıya
    boy, en = math.dist(gd, kd), math.dist(gd, gb)
    m = Model("Alaaddin Camii", orta(h), ALAADDIN)
    # Aşağı doğru genişleyen duvarlar
    for i in range(4):
        t = 0.7 - i * 0.2
        m.ekle(e.dik(-t, -t, boy + t, en + t), i * 0.9, (i + 1) * 0.9, "tas")
    m.ekle(e.dik(0, 0, boy, en), 3.6, 9.5, "tas")
    m.ekle(e.dik(-0.2, -0.2, boy + 0.2, en + 0.2), 9.5, 9.8, "koyu")
    # Payandalar
    for a in (1.0, 6.5, boy - 9.5):
        m.ekle(e.dik(a, -1.3, a + 1.0, 0), 0, 4.5, "tas")
    # Mihrap önünde yan yana üç kubbe; ortadaki biraz büyük
    for k, r in ((1, 3.0), (3, 3.4), (5, 3.0)):
        o = e.n(5.0, en * k / 6)
        m.ekle(e.dik(5 - r - 0.4, en * k / 6 - r - 0.4, 5 + r + 0.4, en * k / 6 + r + 0.4), 9.8, 10.6, "tas")
        m.ekle(cokgen(o, r + 0.15, 8, e.aci + math.pi / 8), 10.6, 11.5, "tas")
        m.kubbe(o, r, 11.5, r * 0.75)
    # Orta bölümdeki aydınlık feneri
    m.ekle(e.dik(boy * 0.55, en / 2 - 2, boy * 0.55 + 4, en / 2 + 2), 9.8, 11.8, "acik")
    # Taçkapı: iki yan ayak, arkada gölgede kalan niş, üstte kemer
    t = boy * 0.40
    m.ekle(e.dik(t, -1.6, t + 1.7, 1.2), 0, 13.2, "tas")
    m.ekle(e.dik(t + 5.1, -1.6, t + 6.8, 1.2), 0, 13.2, "tas")
    m.ekle(e.dik(t + 1.7, -0.3, t + 5.1, 1.2), 0, 13.2, "golge")
    for i in range(7):  # sivri mukarnaslı niş
        w = 1.7 * (i + 1) / 7
        m.ekle(e.dik(t + 1.7, -1.6, t + 1.7 + w, -0.3), 6.2 + i * 0.6, 6.8 + i * 0.6, "tas")
        m.ekle(e.dik(t + 5.1 - w, -1.6, t + 5.1, -0.3), 6.2 + i * 0.6, 6.8 + i * 0.6, "tas")
    m.ekle(e.dik(t + 1.7, -1.6, t + 5.1, -0.3), 10.4, 13.2, "tas")
    m.ekle(e.dik(t - 0.2, -1.8, t + 7.0, 1.2), 13.2, 13.6, "koyu")
    # Minare: kare köşeden sekizgene, oradan silindire; açık-koyu taş şeritli
    o = e.n(boy - 2.6, 2.6)
    for i in range(6):
        k = 3.7 - i * 0.12
        m.ekle(cokgen(o, k * 1.06, 8, e.aci + math.pi / 8), i * 1.0, i + 1.0, "tas")
    for i in range(11):
        m.ekle(cokgen(o, 3.05, 8, e.aci + math.pi / 8), 6 + i * 0.8, 6.8 + i * 0.8, "acik" if i % 2 else "tas")
    m.ekle(cokgen(o, 3.3, 8, e.aci + math.pi / 8), 14.8, 15.2, "koyu")
    for i in range(12):
        m.ekle(cokgen(o, 2.45 - i * 0.03, 24), 15.2 + i, 16.2 + i, "acik" if i % 2 else "tas")
    for i in range(3):
        m.ekle(cokgen(o, 2.25 + i * 0.25, 24), 27.2 + i * 0.4, 27.6 + i * 0.4, "koyu" if i == 1 else "tas")
    m.ekle(cokgen(o, 2.85, 24), 28.4, 29.5, "tas")
    m.ekle(cokgen(o, 1.6, 24), 29.5, 31.6, "acik")
    m.kubbe(o, 1.6, 31.6, 0.9, "tas", 5)
    return m


def sungurbey(h):
    """1335 dolayı. Kitaptaki dış ölçü 28,45 x 37,10 m; doğuda minareli taçkapı, güneydoğuda türbe."""
    gd = max(h, key=lambda p: p[0] - p[1])
    kd = max(h, key=lambda p: p[0] + p[1])
    gb = min(h, key=lambda p: p[0] + p[1])
    e = Eksen(gd, (kd[0] - gd[0], kd[1] - gd[1]))
    boy, en = math.dist(gd, kd), math.dist(gd, gb)
    m = Model("Sungurbey Camii", orta(h), SUNGURBEY)
    m.ekle(h, 0, 11.5, "tas")
    m.ekle(olcekle(h, 1.015), 11.5, 11.9, "koyu")
    for i in range(12):  # alçak kırma çatı
        d = i * en / 2 / 12
        m.ekle(e.dik(d, d, boy - d, en - d), 11.9 + i * 0.27, 12.17 + i * 0.27, "kursun")
    # Doğu taçkapısı: kaburga tonozlu eyvan, iki minare kaidesi arasında
    t = boy * 0.50
    for a in (t, t + 9.2):
        m.ekle(e.dik(a, -2.2, a + 3.4, 1.4), 0, 15.0, "tas")
    m.ekle(e.dik(t + 3.4, 0, t + 9.2, 1.4), 0, 15.0, "golge")
    for i in range(8):
        w = 2.9 * (i + 1) / 8
        m.ekle(e.dik(t + 3.4, -2.2, t + 3.4 + w, 0), 7.6 + i * 0.55, 8.15 + i * 0.55, "tas")
        m.ekle(e.dik(t + 9.2 - w, -2.2, t + 9.2, 0), 7.6 + i * 0.55, 8.15 + i * 0.55, "tas")
    m.ekle(e.dik(t + 3.4, -2.2, t + 9.2, 0), 12.0, 15.0, "tas")
    m.ekle(e.dik(t - 0.2, -2.4, t + 12.8, 1.4), 15.0, 15.4, "koyu")
    # Yangından sonra yalnızca biri yeniden yapılan minare
    m.minare(e.n(t + 10.9, -0.4), 35, 1.4, 18)
    # Türbe: sekizgen gövde, piramit külah
    o = e.n(4.2, -3.4)
    aci = e.aci + math.pi / 8
    m.ekle(cokgen(o, 4.2, 8, aci), 0, 9.0, "tas")
    m.ekle(cokgen(o, 4.45, 8, aci), 9.0, 9.4, "koyu")
    m.kulah(o, 4.2, 9.4, 5.0, 8, "tas", 14, aci)
    return m


def mazgal(m, h, alt, renk="tas", adim=1.6):
    """Duvar üstü dişleri."""
    for (x0, y0), (x1, y1) in zip(h, h[1:] + h[:1]):
        b = math.hypot(x1 - x0, y1 - y0)
        e = Eksen((x0, y0), (x1 - x0, y1 - y0))
        for i in range(int(b / adim)):
            m.ekle(e.dik(i * adim, 0, i * adim + adim * 0.55, 0.5), alt, alt + 0.9, renk)


def saat_modunu(h):
    alan = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(h, h[1:] + h[:1]))
    return h if alan > 0 else h[::-1]


def kale(h):
    """Ana kule, sur ve batı burcu üstündeki 1901-02 tarihli ongen saat kulesi (toplam 41 m)."""
    bati = min(h, key=lambda p: p[0])
    m = Model("Niğde Kalesi", (178, 88), KALE)
    m.ekle(h, 0, 7.5, "tas")
    # Batı burcu
    burc = saat_modunu([(159.1, 94.5), (163.2, 84.2), (170.8, 89.1), (167.4, 98.6)])
    assert math.dist(bati, burc[0]) < 3 or min(math.dist(bati, p) for p in burc) < 3, "kale çizimi değişmiş"
    m.ekle(olcekle(burc, 1.05), 0, 3, "tas")
    m.ekle(burc, 3, 14.5, "tas")
    m.ekle(olcekle(burc, 1.04), 14.5, 15, "koyu")
    # Ana kule: tepenin en yüksek noktasında, surlardan çok daha yüksek
    e = Eksen((178.0, 78.0), (199.5 - 178.0, 64.6 - 78.0))
    kule = saat_modunu(e.dik(10.5, 0.3, 25.0, 14.5))
    m.ekle(olcekle(kule, 1.05), 0, 4, "tas")
    m.ekle(kule, 4, 21.5, "tas")
    m.ekle(olcekle(kule, 1.02), 21.5, 21.9, "koyu")
    mazgal(m, kule, 21.9)
    for a in (14.5, 20.0):  # dar pencereler
        m.ekle(e.dik(a, 0.05, a + 0.8, 0.4), 14.5, 17.0, "golge")
    # Saat kulesi
    o = orta(burc)
    m.ekle(cokgen(o, 3.0, 10), 15, 19, "tas")
    m.ekle(cokgen(o, 3.2, 10), 19, 19.4, "koyu")
    m.ekle(cokgen(o, 2.3, 10), 19.4, 29, "acik")
    m.ekle(cokgen(o, 2.7, 10), 29, 29.4, "tas")
    m.ekle(cokgen(o, 3.2, 10), 29.4, 30.5, "tas")
    m.ekle(cokgen(o, 1.8, 10), 30.5, 32.4, "acik")
    m.ekle(cokgen(o, 2.0, 10), 32.4, 35.2, "acik")
    for i in range(4):  # kadranlar
        a = math.pi / 4 + i * math.pi / 2
        m.ekle(cokgen((o[0] + 1.75 * math.cos(a), o[1] + 1.75 * math.sin(a)), 0.75, 12), 33.0, 34.6, "kadran")
    m.ekle(cokgen(o, 2.3, 10), 35.2, 35.5, "koyu")
    for i in range(5):  # üstteki açık köşk
        a = 2 * math.pi * i / 5
        m.ekle(cokgen((o[0] + 1.4 * math.cos(a), o[1] + 1.4 * math.sin(a)), 0.28, 6), 35.5, 38, "tas")
    m.ekle(cokgen(o, 1.8, 10), 38, 38.4, "koyu")
    m.kulah(o, 1.6, 38.4, 2.6, 10, "kursun", 8)
    return m


def temsili_cami(ad, h, alan):
    """Fotoğrafı elimizde olmayan camiler: boyutu tabana göre ayarlanan tek kubbe ve minare."""
    kenar = max(zip(h, h[1:] + h[:1]), key=lambda k: math.dist(*k))
    e = Eksen(kenar[0], (kenar[1][0] - kenar[0][0], kenar[1][1] - kenar[0][1]))
    a = [(p[0] - e.o[0]) * e.u[0] + (p[1] - e.o[1]) * e.u[1] for p in h]
    b = [(p[0] - e.o[0]) * e.v[0] + (p[1] - e.o[1]) * e.v[1] for p in h]
    en = min(max(a) - min(a), max(b) - min(b))
    o = e.n((max(a) + min(a)) / 2, (max(b) + min(b)) / 2)
    m = Model(ad, o)
    r = min(en * 0.34, 9)
    duvar = min(5.5 + en * 0.16, 10)
    m.ekle(h, 0, duvar, "tas")
    m.ekle(cokgen(o, r * 1.12, 8, e.aci + math.pi / 8), duvar, duvar + 1.6, "tas")
    m.kubbe(o, r, duvar + 1.6, r * 0.85, "kursun")
    boy = min(20 + math.sqrt(alan) * 0.55, 42)
    koseler = sorted(h, key=lambda p: p[0] - p[1])  # kuzeybatıdan güneydoğuya
    sec = koseler[:1]
    if ad and "çifte" in ad.lower():
        sec.append(max(h, key=lambda p: p[0] + p[1]))
    for k in sec:
        d = math.dist(k, o)
        m.minare((k[0] + (o[0] - k[0]) * 1.6 / d, k[1] + (o[1] - k[1]) * 1.6 / d), boy, 1.2, duvar + 1)
    return m


def icinde(p, h):
    ic = False
    for (x0, y0), (x1, y1) in zip(h, h[1:] + h[:1]):
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0:
            ic = not ic
    return ic


def main():
    yol = VERI / "binalar.geojson"
    veri = json.loads(yol.read_text(encoding="utf-8"))
    modeller = []
    for f in veri["features"]:
        p, g = f["properties"], f["geometry"]
        p.pop("m", None)
        halka = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
        h = [metre(q) for q in halka[:-1]]
        ad = p.get("ad")
        if ad == "Alaaddin Camii":
            model = alaaddin(h)
        elif ad == "Sungurbey Camii":
            model = sungurbey(h)
        elif abs(h[0][0]) < 400 and abs(h[0][1]) < 400 and icinde((190, 80), h):
            model = kale(h)
        elif p.get("s") == "mosque" or ad == "Niğde Evleri Osmanlı Camii":
            model = temsili_cami(ad, h, p["a"])
        else:
            continue
        p["m"] = 1
        modeller.append(model)
    adlar = {m.ad for m in modeller}
    eksik = {"Alaaddin Camii", "Sungurbey Camii", "Niğde Kalesi"} - adlar
    if eksik:
        raise SystemExit(f"Veride bulunamadı: {eksik}")
    parcalar = [x for m in modeller for x in m.parcalar]
    cikti = VERI / "anitlar.geojson"
    for y, v in ((cikti, {"type": "FeatureCollection", "features": parcalar}), (yol, veri)):
        y.write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(modeller), "yapı,", len(parcalar), "parça,", f"{cikti.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

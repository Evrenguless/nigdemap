"""Işıklı kavşaklar ve dolmuş hattı: docs/veri/isik.json. araclar/trafik.py'den sonra çalıştırılır (yollar sıra numarasıyla anılır).

Işıkların hangi kavşaklarda olduğu gerçek: üçü OpenStreetMap'te kayıtlı, üçü haberlerden (KAVSAK içindeki "kaynak"). Direklerin yeri ve
süreler tahmindir. Hattın uğradığı yerler (UGRAK) haberlerden; durakların tam yeri ve sıklığı temsilîdir, açık bir durak listesi yok.

Çıktı: {"kavsak": [{ad, x, y, kol: [[yol*2+yön, grup, dur x, dur y, açı°, direk x, direk y, yol eni], ...]}],
        "hat": {ad, yol: [yol*2+yön, ...], durak: [[sıra, yoldaki yer (m), ad, x, y, açı°], ...]}}; uzunluklar metre.
"""
import heapq
import json
import math
from pathlib import Path

VERI = Path(__file__).resolve().parent.parent / "docs" / "veri"
KX, KY = 111320 * math.cos(math.radians(37.9675)), 110950

KAVSAK = [  # ad, orta (m), yarıçap, kaynak, ışık konmayan küçük kollar (yaklaştığı yönün yaklaşık başlangıcı)
    ("İmam Hatip Meydanı", (128, 613), 34, "https://nigde.bel.tr/imam-hatip-meydanina-akilli-kavsak"),
    ("MEDAŞ Kavşağı", (-1130, -465), 45, "https://www.hamlegazetesi.com/haber/nigdede-kavsakta-dilencilik-tepkisi-38091"),
    ("Hastane Kavşağı", (-2745, -72), 52, "https://www.dmchaber.com/nigdede-hastane-kavsagina-trafik-isigi-yerlestirildi"),
    ("Otogar Kavşağı", (2000, -974), 38, "OpenStreetMap"),
    ("Eski Adana Yolu Kavşağı", (-1108, -5936), 32, "OpenStreetMap"),
    ("Bor Yolu Kavşağı", (-2452, -7784), 26, "OpenStreetMap"),
]
# Niğde Otogarı - Köy Garajı - Emin Erişirgil - Cumhuriyet Meydanı - Atatürk Bulvarı - TOKİ - Bor
UGRAK = [  # ad, gidişte (x, y, yön°), dönüşte (x, y, yön°)
    ("Niğde Otogarı", (1950, -968, 20), None), ("Köy Garajı", (700, 330, 150), (720, 270, -30)), ("İmam Hatip Meydanı", (200, 590, 155), (200, 575, -25)),
    ("Cumhuriyet Meydanı", (0, 385, -120), (-150, 118, 50)), ("MEDAŞ Kavşağı", (-1000, -470, 180), (-1250, -510, 5)),
    ("TOKİ Kavşağı", (-7760, -4720, -145), (-7760, -4720, 35)), ("Bor Otogarı", (-9850, -6720, -130), (-9850, -6720, 40)), ("Bor Hükümet Meydanı", (-10400, -8000, -100), None)]


def yukle():
    yol = []
    for sinif, tek, en, a, b, *d in json.loads((VERI / "trafik.json").read_text(encoding="utf-8")):
        x = y = 0
        p = []
        for i in range(0, len(d), 2):
            x, y = x + d[i], y + d[i + 1]
            p.append((x / 10, y / 10))
        yol.append({"sinif": sinif, "tek": tek, "en": en / 10, "uc": (a, b), "p": p, "boy": sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1))})
    return yol


YOL = yukle()
CIKAN = {}  # düğüm: oradan çıkılabilen yönlü yollar (no*2+yön)
for no, k in enumerate(YOL):
    if k["sinif"] < 5:
        CIKAN.setdefault(k["uc"][0], []).append(no * 2)
        if not k["tek"]:
            CIKAN.setdefault(k["uc"][1], []).append(no * 2 + 1)


def noktalar(e):
    p = YOL[e >> 1]["p"]
    return p[::-1] if e & 1 else p


def uclar(e):
    a, b = YOL[e >> 1]["uc"]
    return (b, a) if e & 1 else (a, b)


def yerinde(p, u):
    """Çizginin u metresindeki nokta ve yön."""
    for a, b in zip(p, p[1:]):
        d = math.dist(a, b)
        if u <= d or b == p[-1]:
            t = min(u / d, 1) if d else 0
            return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, math.atan2(b[1] - a[1], b[0] - a[0])
        u -= d


def fark(a, b):
    return abs(math.atan2(math.sin(a - b), math.cos(a - b)))


def kavsaklar():
    cikti = []
    for ad, orta, r, kaynak in KAVSAK:
        icinde = {n for k in YOL if k["sinif"] < 5 for n, q in zip(k["uc"], (k["p"][0], k["p"][-1])) if math.dist(q, orta) < r}
        kol = []
        for no, k in enumerate(YOL):
            if k["sinif"] > 3:
                continue  # mahalle sokağında ışık yok
            for e in ([no * 2] if k["tek"] else [no * 2, no * 2 + 1]):
                a, b = uclar(e)
                if b not in icinde or a in icinde:
                    continue
                p = noktalar(e)
                # Dur çizgisi kesişen yolun kenarının gerisinde
                karsi = [YOL[q]["en"] / 2 for q, z in enumerate(YOL) if q != no and z["sinif"] < 5 and b in z["uc"] and min(fark(math.atan2(*reversed([z["p"][-1][i] - z["p"][0][i] for i in (0, 1)])), yerinde(p, k["boy"])[2] + s) for s in (0, math.pi)) > 0.5]
                geri = min(max(karsi, default=2) + 4.5, k["boy"] * 0.7)
                x, y, aci = yerinde(p, k["boy"] - geri)
                sag = 0 if k["tek"] else k["en"] / 4
                kenar = k["en"] / 2 + 0.7
                uzak = yerinde(p, max(k["boy"] - 45, 0))  # grubu, kolun geldiği yön belirler (göbeğe girerken yol kıvrılır)
                kol.append([e, aci, x + math.sin(aci) * sag, y - math.cos(aci) * sag, x + math.sin(aci) * kenar, y - math.cos(aci) * kenar, k["en"] if k["tek"] else k["en"] / 2, math.atan2(orta[1] - uzak[1], orta[0] - uzak[0])])
        ana = max(kol, key=lambda q: (-YOL[q[0] >> 1]["sinif"], q[6]))[7]
        satir = [[e, int(abs(math.cos(g - ana)) < 0.72), *(round(v, 1) for v in (x, y)), round(math.degrees(a)), *(round(v, 1) for v in (dx, dy, en))] for e, a, x, y, dx, dy, en, g in kol]
        print(ad, [(q[0] >> 1, q[1], q[4], YOL[q[0] >> 1]["sinif"], round(YOL[q[0] >> 1]["boy"])) for q in satir])
        cikti.append({"ad": ad, "x": orta[0], "y": orta[1], "kaynak": kaynak, "kol": satir})
    return cikti


def yol_bul(bas, son):
    """Yönlü yoldan yönlü yola en kısa sıra; geri dönülmez, keskin dönüş ve ara sokak pahalıdır."""
    uzak, once, yigin = {bas: 0}, {}, [(0, bas)]
    while yigin:
        d, e = heapq.heappop(yigin)
        if e == son:
            sira = [e]
            while e != bas:
                e = once[e]
                sira.append(e)
            return sira[::-1]
        if d > uzak[e]:
            continue
        p = noktalar(e)
        bitis = yerinde(p, 1e9)[2]
        for s in CIKAN.get(uclar(e)[1], ()):
            if s >> 1 == e >> 1:
                continue
            f = fark(yerinde(noktalar(s), 0)[2], bitis)
            k = YOL[s >> 1]
            y = d + k["boy"] * (1, 1, 1.05, 1.25, 2.4)[k["sinif"]] + (400 if f > 2.3 else 25 if f > 0.8 else 0)
            if y < uzak.get(s, 1e18):
                uzak[s], once[s] = y, e
                heapq.heappush(yigin, (y, s))
    raise SystemExit(f"yol bulunamadı: {noktalar(bas)[0]} -> {noktalar(son)[0]}, {len(uzak)} yola ulaşıldı")


def en_yakin(x, y, yon):
    """Noktaya en yakın, verilen yöne giden cadde."""
    en = (1e9, None)
    for no, k in enumerate(YOL):
        if k["sinif"] > 3 or k["boy"] < 12:
            continue
        for e in ([no * 2] if k["tek"] else [no * 2, no * 2 + 1]):
            p = noktalar(e)
            for i in range(0, int(k["boy"]), 5):
                qx, qy, a = yerinde(p, i)
                d = math.hypot(qx - x, qy - y) + (60 if fark(a, yon) > 1.4 else 0)
                if d < en[0]:
                    en = (d, e)
    return en[1]


def hat():
    adlar = [n for n, _, _ in UGRAK]
    tur = [*(g for _, g, _ in UGRAK), *(d for _, _, d in reversed(UGRAK) if d)]  # gidiş ve dönüş; sona gelince başa bağlanır
    kenar = [en_yakin(x, y, math.radians(yon)) for x, y, yon in tur]
    sira = []
    for a, b in zip(kenar, kenar[1:] + kenar[:1]):
        sira += yol_bul(a, b)[:-1]
    boy = [YOL[e >> 1]["boy"] for e in sira]
    print("hat", round(sum(boy) / 1000, 1), "km,", len(sira), "parça; en dar sınıf", sorted({YOL[e >> 1]["sinif"] for e in sira}), adlar)
    # Duraklar: şehirde ~380 m, dışarıda ~1,1 km arayla; kavşak ağzına konmaz
    isim = [(ad, (x - 34.6775) * KX, (y - 37.9675) * KY, tur) for ad, tur, x, y in json.loads((VERI / "arama.json").read_text(encoding="utf-8"))]
    durak, biriken = [], 300
    for i, e in enumerate(sira):
        orta = yerinde(noktalar(e), boy[i] / 2)
        sehir = math.hypot(orta[0], orta[1]) < 2300 or math.hypot(orta[0] + 10200, orta[1] + 7600) < 1500
        aralik = 380 if sehir else 1100
        u = 0
        while boy[i] > 45 and biriken + (boy[i] - 22 - u) >= aralik and u < boy[i] - 22:
            u = max(u + aralik - biriken, 20)
            if u > boy[i] - 22:
                break
            x, y, a = yerinde(noktalar(e), u)
            k = YOL[e >> 1]
            yan = k["en"] / 2 + 0.8
            # Yakındaki kurumun adı; yoksa boş, oyunda caddenin adı yazılır
            en = min(((math.hypot(q[1] - x, q[2] - y), q[0]) for q in isim if q[3] == "kurum" and math.hypot(q[1] - x, q[2] - y) < 130), default=(0, ""))[1]
            durak.append([i, round(u, 1), en, round(x + math.sin(a) * yan, 1), round(y - math.cos(a) * yan, 1), round(math.degrees(a))])
            biriken = 0
            son = u
        biriken = biriken + boy[i] if not durak or durak[-1][0] != i else boy[i] - son
    print(len(durak), "durak")
    for d in durak:
        print("  ", d)
    return {"ad": "Niğde · Bor", "yol": sira, "durak": durak}


if __name__ == "__main__":
    v = {"kavsak": kavsaklar(), "hat": hat()}
    (VERI / "isik.json").write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

"""Niğde ve Bor'daki binalar için çatı, cephe ve ağaç verisini 1 km'lik karelere (docs/veri/kare/x_y.json) yazar.

Büyük binaların çatı rengi Sentinel-2 uydusundan, ağaçlar Meta/WRI ağaç boyu haritasından gelir; gerisi temsilidir.

Kurulum: pip install duckdb pillow shapely rasterio      Çalıştırma: python3 araclar/sehir_detay.py
anit_modelle.py'den sonra çalıştırılmalı; ayrıntılı binaları binalar.geojson'da
"d" (ayrıntı), "t" (kare) ve "c" (uzaktan görünen renk) ile işaretler. Ardından sehir_zemin.py çalıştırılmalı.
Uzunluklar desimetre, konumlar O noktasına göre (doğu, kuzey).
"""
import gzip
import json
import math
import random
import statistics
import urllib.request
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import transform_bounds
from rasterio.warp import transform as izdusum
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter1d, maximum_filter, median_filter
from shapely import STRtree, force_2d, points, transform
from shapely.geometry import LineString, Point, Polygon, box, shape

from anit_modelle import O, VERI, derece, metre, rakim
from veri_indir import BATI, DOGU, GUNEY, KUZEY, sorgu

KARE = 1000  # m; docs/sehir.js ile aynı
KLASOR = VERI / "kare"
# Fotoğrafta ölçülemeyen yolların asfalt ve kaldırım eni (m)
GENISLIK = {"motorway": 13, "trunk": 11, "primary": 10, "secondary": 9, "tertiary": 7.5, "residential": 6, "unclassified": 6,
            "living_street": 5.5, "service": 4.5, "pedestrian": 6, "unknown": 4.5}
KALDIRIM = {"primary": 2.6, "secondary": 2.4, "tertiary": 2.0, "residential": 1.4, "living_street": 1.2, "unclassified": 1.2}
# Cephe türü: 0 konut, 1 kamu yapısı (okul, hastane, resmî kurum), 2 sanayi yapısı ve depo
KAMU_BINA = ("school", "hospital", "university", "public", "civic", "education", "medical", "government", "train_station", "dormitory", "transportation", "college")
KAMU_ALAN = ("school", "university", "college", "hospital", "clinic")
KAMU_YER = ("kurum", "government_office", "elementary_school", "middle_school", "high_school", "hospital", "courthouse", "library",
            "museum", "police_station", "fire_station", "college_university", "stadium_arena", "jail_or_prison", "campus_building", "bank_or_credit_union")
KIREMIT, SAC, DUZ = 0, 1, 2
# docs/orgu.js içindeki renklerle aynı
CATI = ((178, 92, 64), (166, 82, 58), (188, 104, 74), (152, 80, 62), (172, 98, 78))
RENK_ALANI = 300  # m²; Sentinel-2 pikseli 10 m, daha küçük çatılarda komşular karışır
STAC = "https://earth-search.aws.element84.com/v1/search"
AGAC_BOYU = "https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/122110203.tif"


class Goruntu:
    """Uzaktaki bir rasterin şehri kaplayan parçası."""

    def __init__(self, url):
        with rasterio.open(url) as d:
            p = from_bounds(*transform_bounds("EPSG:4326", d.crs, BATI, GUNEY, DOGU, KUZEY), d.transform)
            p = p.round_offsets().round_lengths()
            self.v, self.crs, self.donusum = d.read(window=p), d.crs, d.window_transform(p)

    def piksel(self, noktalar):
        """Yerel metre noktalarının (sütun, satır) kesirli konumu."""
        lon, lat = zip(*(derece(p) for p in noktalar))
        x, y = izdusum("EPSG:4326", self.crs, lon, lat)
        t = ~self.donusum
        return [t * k for k in zip(x, y)]

    def konum(self, sutun, satir):
        lon, lat = izdusum(self.crs, "EPSG:4326", *zip(*(self.donusum * (a + 0.5, b + 0.5) for a, b in zip(sutun, satir))))
        return [metre(k) for k in zip(lon, lat)]


def uydu(yil, varlik="visual", adet=7):
    """Son yazın en bulutsuz görüntülerinin piksel piksel ortancası."""
    istek = {"collections": ["sentinel-2-l2a"], "limit": 12,
             "intersects": {"type": "Point", "coordinates": list(O)},
             "query": {"eo:cloud_cover": {"lt": 1}},
             "datetime": f"{yil}-06-15T00:00:00Z/{yil}-09-20T00:00:00Z"}
    q = urllib.request.Request(STAC, json.dumps(istek).encode(), {"content-type": "application/json", "User-Agent": "nigde-harita"})
    adres = {f["assets"][varlik]["href"] for f in json.load(urllib.request.urlopen(q, timeout=40))["features"]}
    adres = sorted(a for a in adres if "_36SXH_" in a)[:adet]  # aynı karo: pikseller üst üste gelir
    hepsi = [Goruntu(a) for a in adres]
    g = hepsi[0]
    g.v = np.median([h.v for h in hepsi], axis=0)
    print(len(hepsi), "uydu görüntüsü birleştirildi")
    return g


def cati_rengi(g, p):
    """Çatının içine düşen noktaların ortalama rengi; kenar payı komşu renkleri azaltır."""
    ic = p.buffer(-3)
    if ic.is_empty:
        ic = p
    x0, y0, x1, y1 = ic.bounds
    n = [(x, y) for x in np.arange(x0 + 0.5, x1, 2) for y in np.arange(y0 + 0.5, y1, 2) if ic.contains(Point(x, y))]
    n = n or [ic.representative_point().coords[0]]
    k = [g.v[:, min(max(int(b), 0), g.v.shape[1] - 1), min(max(int(a), 0), g.v.shape[2] - 1)] for a, b in g.piksel(n)]
    return [float(v) for v in np.mean(k, axis=0)]


def cati_tipi(renk, dik):
    r, _, b = renk
    if r > b * 1.28 and dik:
        return KIREMIT
    # Açık ya da mavi-gri geniş çatılar çoğunlukla sac; dik köşeli değilse düz çiz
    return SAC if dik and (statistics.mean(renk) > 150 or b > r * 1.04) else DUZ


def agac_tepeleri(g):
    """Ağaç boyu haritasında yaklaşık 3,5 m çevresinin en yüksek noktaları = ağaç tepeleri."""
    v = g.v[0]
    r = np.arange(-3, 4)
    satir, sutun = np.nonzero((v >= 2.5) & (v == maximum_filter(v, footprint=r[:, None] ** 2 + r ** 2 <= 10)))
    return g.konum(sutun, satir), v[satir, sutun]


def yerel(g):
    return transform(force_2d(g), lambda k: [metre(p) for p in k])


def duzgun_yol(k):
    """Fotoğraftan nokta nokta ölçülen yolun titremesini giderir: düz sokak düz, dönemeç yumuşak, genişlik ağır değişir. Uçlar yerinde kalır."""
    g = LineString(k[:, :2])
    if len(k) < 3 or g.length < 6:
        return k
    h = np.array(g.simplify(1.2).coords)
    for _ in range(2):  # köşeleri en çok 5 m gerisinden kırp
        yeni = [h[0]]
        for a, b, c in zip(h, h[1:], h[2:]):
            u, v = math.dist(a, b), math.dist(b, c)
            yeni += [b + (a - b) * min(0.25, 5 / max(u, 0.1)), b + (c - b) * min(0.25, 5 / max(v, 0.1))]
        h = np.array(yeni + [h[-1]])
    yeni = LineString(h)
    d0 = np.r_[0, np.cumsum(np.hypot(*np.diff(k[:, :2], axis=0).T))]
    ara = np.arange(0, d0[-1] + 2, 2.0)
    en = []
    for v in (k[:, 2], k[:, 3] - k[:, 2]):
        v = median_filter(np.interp(ara, d0, v), 31, mode="nearest")  # 60 m
        en.append(gaussian_filter1d(v, 15, mode="nearest"))
    d = np.array(sorted({0.0, yeni.length, *np.arange(0, yeni.length, 24), *(yeni.project(Point(p)) for p in h)}))
    p = np.array([yeni.interpolate(e).coords[0] for e in d])
    w, y = (np.interp(d / max(yeni.length, 0.1) * d0[-1], ara, v) for v in en)
    return np.column_stack([p, w, w + y])


def yollar(surum):
    """[(tür, ölçüldü mü, [[x, y, asfaltın yarı eni, kaldırımla yarı en]...])]: fotoğraftan ölçülmüş yollar (araclar/cati/NOT.md)."""
    yol = Path(__file__).resolve().parent / "yollar.json.gz"
    if yol.exists():
        return [(t, bool(o), duzgun_yol(np.array(k).reshape(-1, 4) / 10)) for t, o, k in json.loads(gzip.decompress(yol.read_bytes()))]
    cikti = []
    for s in sorgu(surum, "transportation", "segment", "class as tur, subtype"):
        if s["subtype"] == "road" and s["tur"] in GENISLIK:
            g = yerel(shape(json.loads(s["geo"])))
            en = GENISLIK[s["tur"]] / 2
            cikti += [(s["tur"], False, np.array([[*k[:2], en, en + KALDIRIM.get(s["tur"], 0)] for k in c.coords]))
                      for c in getattr(g, "geoms", [g])]
    return cikti


def dikdortgenler(p):
    """Dik köşeli çokgenin içindeki en büyük dikdörtgenler; kırma çatıların birleşimi L ve T planlara oturur."""
    h = list(p.simplify(0.6).exterior.coords)[:-1]
    kenar = list(zip(h, h[1:] + h[:1]))
    a, b = max(kenar, key=lambda k: math.dist(*k))
    boy = math.dist(a, b)
    u = ((b[0] - a[0]) / boy, (b[1] - a[1]) / boy)
    for a, b in kenar:
        d = math.dist(a, b)
        if d > 1.2 and min(abs((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1]),
                           abs((b[1] - a[1]) * u[0] - (b[0] - a[0]) * u[1])) > d * 0.22:
            return None
    q = [(x * u[0] + y * u[1], y * u[0] - x * u[1]) for x, y in h]

    def grupla(d):
        g = []
        for v in sorted(d):
            if g and v - g[-1][-1] < 1.0:
                g[-1].append(v)
            else:
                g.append([v])
        return [sum(k) / len(k) for k in g]

    X, Y = grupla([k[0] for k in q]), grupla([k[1] for k in q])
    if not 2 <= len(X) <= 9 or not 2 <= len(Y) <= 9:
        return None
    y = Polygon(q)
    ic = [[y.contains(Point((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2)) for j in range(len(Y) - 1)]
          for i in range(len(X) - 1)]
    hepsi = [(i0, i1, j0, j1) for i0 in range(len(X) - 1) for i1 in range(i0 + 1, len(X))
             for j0 in range(len(Y) - 1) for j1 in range(j0 + 1, len(Y))
             if all(ic[i][j] for i in range(i0, i1) for j in range(j0, j1))]
    enb = [r for r in hepsi if not any(s != r and s[0] <= r[0] and s[1] >= r[1] and s[2] <= r[2] and s[3] >= r[3]
                                       for s in hepsi)]
    cikti = []
    for i0, i1, j0, j1 in enb:
        l, w = X[i1] - X[i0], Y[j1] - Y[j0]
        m, n = (X[i0] + X[i1]) / 2, (Y[j0] + Y[j1]) / 2
        o = (m * u[0] - n * u[1], m * u[1] + n * u[0])
        yon = u if l >= w else (-u[1], u[0])
        if min(l, w) > 1.5:
            cikti.append([round(o[0] * 10), round(o[1] * 10), round(math.degrees(math.atan2(yon[1], yon[0])), 1),
                          round(max(l, w) * 5), round(min(l, w) * 5)])
    return cikti or None


def kare(x, y):
    return f"{math.floor(x / KARE)}_{math.floor(y / KARE)}"


def main():
    alan = box(*metre((BATI, GUNEY)), *metre((DOGU, KUZEY)))
    surum = json.loads((VERI / "bilgi.json").read_text())["surum"]
    yol = [(LineString(k[:, :2]), float(np.median(k[:, 2]))) for _, _, k in yollar(surum)]
    yol_agaci = STRtree([g for g, _ in yol])
    goruntu = uydu(surum[:4])
    agac_ham = sorgu(surum, "base", "land", "class as tur, subtype")

    mekan = [Point(metre(k[2:4])) for k in json.loads((VERI / "arama.json").read_text(encoding="utf-8"))
             if k[1] not in ("yol", "bina")]
    mekan_agaci = STRtree(mekan)

    kullanim = [(s["tur"], yerel(shape(json.loads(s["geo"])))) for s in sorgu(surum, "base", "land_use", "class as tur, subtype")]
    kamu = STRtree([g for t, g in kullanim if t in KAMU_ALAN and "Polygon" in g.geom_type])
    sanayi = STRtree([g for t, g in kullanim if t == "industrial" and "Polygon" in g.geom_type])
    kamu_yer = STRtree([Point(metre(k[2:4])) for k in json.loads((VERI / "arama.json").read_text(encoding="utf-8")) if k[1] in KAMU_YER])

    dosya = VERI / "binalar.geojson"
    veri = json.loads(dosya.read_text(encoding="utf-8"))
    tabanlar, isler = [], []
    for f in veri["features"]:
        oz = f["properties"]
        for k in "dtc":
            oz.pop(k, None)
        g = shape(f["geometry"])
        if g.geom_type == "MultiPolygon":
            g = max(g.geoms, key=lambda k: k.area)
        p = yerel(Polygon(g.exterior))
        if not p.is_valid or not alan.contains(p.centroid):
            continue
        tabanlar.append(p)
        if oz.get("m"):
            continue
        if oz.get("e") == 2:  # cepheler.json: ağını docs/cephe.js kurar
            oz.update(d=3, t=kare(p.centroid.x, p.centroid.y), c="".join(f"{round(int(oz['r'][i:i + 2], 16) * 0.75 + v * 0.25):02x}" for i, v in zip((0, 2, 4), (226, 214, 192))))
            continue
        p = Polygon(p.simplify(0.15).exterior)
        if not p.exterior.is_ccw:
            p = Polygon(list(p.exterior.coords)[::-1])
        isler.append((oz, p))
    with Pool() as havuz:
        dikler = havuz.map(dikdortgenler, [p for _, p in isler], chunksize=200)

    kareler = defaultdict(lambda: {"bina": [], "agac": []})
    say = defaultdict(int)
    for (oz, p), dik in zip(isler, dikler):
        h = list(p.exterior.coords)[:-1]
        a = p.area
        rnd = random.Random(repr((round(p.centroid.x / 10), round(p.centroid.y / 10))))  # yere bağlı: araya bina girince komşuların görünümü değişmesin
        if oz.get("s") in ("industrial", "commercial", "school", "hospital", "university") or a > 900:
            cati = SAC if dik and rnd.random() < 0.6 else DUZ
        else:
            cati = KIREMIT if dik and rnd.random() < 0.86 else DUZ
        renk = None
        oz["d"] = 1
        if oz.get("r"):  # yakın plan uydu fotoğrafındaki gerçek çatı rengi (cati_cikar.py)
            renk = [int(oz["r"][i:i + 2], 16) for i in (0, 2, 4)]
            cati = cati_tipi(renk, dik)
            renk = [round(min(v * 0.92 + 14, 225)) for v in renk]
            oz["d"] = 2
            say["renkli"] += 1
        elif a >= RENK_ALANI:
            renk = cati_rengi(goruntu, p)
            cati = cati_tipi(renk, dik)
            # Uydu görüntüsü doygun ve parlak; çizimdeki ışıkla dengelensin
            renk = [round(min(v * 0.92 + 8, 225)) for v in renk]
            oz["d"] = 2
            say["renkli"] += 1
        # Yola bakan cephe: balkon ve vitrin oraya konur
        on = -1
        yakin = yol_agaci.query_nearest(p.centroid)
        uygun = [i for i in range(len(h)) if math.dist(h[i], h[(i + 1) % len(h)]) > 5]
        if len(yakin) and uygun:
            y = yol[yakin[0]][0]
            on = min(uygun, key=lambda i: LineString([h[i], h[(i + 1) % len(h)]]).centroid.distance(y))
        dukkan = int(len(mekan_agaci.query(p.buffer(6), predicate="intersects")) > 0)
        tohum = rnd.randrange(1000)
        ic = p.representative_point()
        if oz.get("s") == "industrial" or (a > 200 and oz["h"] < 18 and len(sanayi.query(ic, predicate="within"))):
            tip = 2
        elif oz.get("s") in KAMU_BINA or (a > 120 and (len(kamu.query(ic, predicate="within")) or (a > 180 and len(kamu_yer.query(p, predicate="contains"))))):
            tip = 1
        elif a > 900 and cati == SAC and oz["h"] < 18:  # geniş sac çatı: depo, atölye, hal
            tip = 2
        else:
            tip = 0
        say[f"cephe {tip}"] += 1
        oz["t"] = kare(p.centroid.x, p.centroid.y)
        # Uzaktan görünen kutunun rengi: çatı ağırlıklı, biraz cephe
        c = renk or ((160, 162, 162) if cati == SAC else (186, 178, 165) if cati == DUZ else CATI[tohum % len(CATI)])
        oz["c"] = "".join(f"{round(v * 0.75 + k * 0.25):02x}" for v, k in zip(c, (226, 214, 192)))
        kareler[oz["t"]]["bina"].append([
            round(min(rakim(k) for k in h) * 10), round(oz["h"] * 10), cati, on, dukkan, tohum,
            [round(v * 10) for k in h for v in k], dik if cati != DUZ else [], renk, tip])
        say["bina"] += 1
        say[f"çatı {cati}"] += 1

    # Ağaçlar: uydudan ölçülen ağaç tepeleri ve OpenStreetMap'te kayıtlı ağaçlar
    kayitli = [metre(json.loads(s["geo"])["coordinates"]) for s in agac_ham if s["tur"] == "tree"]
    tepe, boy = agac_tepeleri(Goruntu(AGAC_BOYU))
    yer = np.array(kayitli + tepe)
    boy = np.concatenate([np.full(len(kayitli), 6.0), np.minimum(boy, 22)])
    n = points(yer)
    x0, y0, x1, y1 = alan.bounds
    uygun = (yer[:, 0] > x0) & (yer[:, 0] < x1) & (yer[:, 1] > y0) & (yer[:, 1] < y1)
    uygun[STRtree(tabanlar).query(n, predicate="within")[0]] = False
    # Yolun tam ortasına düşenler çoğunlukla konum kaymasıdır
    uygun[STRtree([g.buffer(max(en - 0.8, 1.5)) for g, en in yol]).query(n, predicate="within")[0]] = False
    # Ağaç haritasından sonra asfaltlanan yerler (duzeltmeler.json)
    elle = json.loads((Path(__file__).parent / "duzeltmeler.json").read_text(encoding="utf-8"))["guncel_zemin"]
    uygun[STRtree([yerel(Polygon(k["halka"])) for k in elle if k["tur"] == "yol"]).query(n, predicate="within")[0]] = False
    _, ilk = np.unique(np.round(yer / 3), axis=0, return_index=True)
    for i in np.sort(ilk):
        if uygun[i]:
            x, y = yer[i]
            kareler[kare(x, y)]["agac"] += [round(x * 10), round(y * 10), round(boy[i] * 10)]
            say["ağaç"] += 1

    KLASOR.mkdir(exist_ok=True)
    yaz = lambda y, v: y.write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # Zemin (sehir_zemin.py) korunur: küçük bir düzeltmeden sonra yalnızca değişen karelerin zemini yenilenebilir
    for e in KLASOR.glob("*.json"):
        eski = json.loads(e.read_text(encoding="utf-8"))
        kareler[e.stem].update({k: eski[k] for k in ("cizgi", "duvar", "zemin", "kapi", "bordur", "cali", "refuj", "refuj_beton", "sira") if k in eski})
    for ad, v in kareler.items():
        yaz(KLASOR / f"{ad}.json", v)
    yaz(dosya, veri)
    cephe = json.loads((Path(__file__).parent / "cepheler.json").read_text(encoding="utf-8"))["bina"]
    for b in cephe:
        b["z"] = round(min(rakim(p) for k in b["kutle"] if not k["z"][0] for p in k["h"]) * 10)
        b["t"] = kare(*np.mean(b["kutle"][0]["h"], axis=0))
        del b["kaynak"]
    yaz(VERI / "cephe.json", cephe)
    enk = max(kareler.items(), key=lambda k: len(k[1]["agac"]))
    print(len(kareler), "kare;", dict(say), "; en çok ağaç:", enk[0], len(enk[1]["agac"]) // 3)
    print(f"binalar.geojson {dosya.stat().st_size / 1e6:.1f} MB, kareler {sum(e.stat().st_size for e in KLASOR.glob('*')) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

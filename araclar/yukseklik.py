"""Kat sayısı bilinmeyen binalara uydudan ölçülmüş yükseklik yazar (docs/veri/binalar.geojson).

Kurulum: pip install numpy shapely pyshp
Kullanım: python araclar/yukseklik.py     (veri_indir.py'den sonra, sehir_detay.py'den önce; ~2,7 GB okur, saklamaz)

İki açık veri birlikte kullanılır:
- GlobalBuildingAtlas LoD1 (TU München, CC BY-NC 4.0): binaların neredeyse hepsi, ama olduğundan basık ölçer.
- 3D-GloBFP (Che ve ark. 2024, CC BY 4.0): daha az bina, yüksek yapılarda daha iyi.
Ham ölçü, Niğde'de kat sayısı OpenStreetMap'te kayıtlı binalara göre ayarlanır (AYAR).
"""
import io
import json
import re
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import shapefile
from shapely import STRtree, area, intersection, transform
from shapely.geometry import shape

from veri_indir import BATI, CIKTI, DOGU, GUNEY, KAT_M, KUZEY, yaz

HF = "https://huggingface.co/datasets/zhu-xlab/{}/resolve/main/{}africa/e030_n40_e035_n35.{}"  # Niğde bu klasörde
GLOBFP = "https://ndownloader.figshare.com/files/54039749"  # 1449_33.75_37.5_35.0_38.75_TU.zip
R = 6378137
# Ham GBA ölçüsü (m) -> gerçek yükseklik (m)
AYAR = [(1.5, 4.8), (3, 6.6), (13, 16), (17, 20.5), (27, 37)]
ENAZ_OLCU = 1.5  # altı: görüntüden sonra yapılmış ya da seçilemeyen bina


def ac(adres):
    return urllib.request.urlopen(urllib.request.Request(adres, headers={"User-Agent": "nigde-harita"}), timeout=120)


def merkator(x, y):
    return R * np.radians(x), R * np.log(np.tan(np.pi / 4 + np.radians(y) / 2))


def gba():
    x0, y0 = merkator(BATI, GUNEY)
    x1, y1 = merkator(DOGU, KUZEY)
    ilk = re.compile(rb"\[ (-?\d+\.\d+), (-?\d+\.\d+) \]")
    kayit = []
    with ac(HF.format("GBA.ODbLPolygon", "", "geojson")) as f:
        for satir in f:
            m = ilk.search(satir)
            if m and x0 < float(m[1]) < x1 and y0 < float(m[2]) < y1:
                kayit.append(json.loads(satir.strip().rstrip(b",")))
    with ac(HF.format("GBA.LoD1", "LoD1/", "json")) as f:
        olcu = json.load(f)
    sekil, h = [], []
    for k in kayit:
        p = k["properties"]
        o = olcu.get(p["source"] + p["id"] + p["region"])
        if o and o["height"] is not None:
            sekil.append(shape(k["geometry"]))
            h.append(o["height"])
    print("GlobalBuildingAtlas:", len(h), "bina")
    return sekil, np.array(h)


def globfp():
    z = zipfile.ZipFile(io.BytesIO(ac(GLOBFP).read()))
    ad = next(n[:-4] for n in z.namelist() if n.endswith(".shp"))
    ac_ = lambda u: io.BytesIO(z.read(ad + u))
    r = shapefile.Reader(shp=ac_(".shp"), shx=ac_(".shx"), dbf=ac_(".dbf"))
    sekil, h = [], []
    for k in r.iterShapeRecords(fields=["Height"], bbox=[BATI, GUNEY, DOGU, KUZEY]):
        sekil.append(transform(shape(k.shape), lambda a: np.column_stack(merkator(a[:, 0], a[:, 1]))))
        h.append(k.record[0])
    print("3D-GloBFP:", len(h), "bina")
    return sekil, np.array(h, float)


def esle(bina, sekil, h):
    """Her binaya, tabanının en az %30'uyla örtüşen ölçülmüş binanın yüksekliği."""
    sonuc, enIyi = np.full(len(bina), np.nan), np.full(len(bina), 0.3)
    sekil = np.array(sekil, dtype=object)
    i, j = STRtree(sekil).query(bina, predicate="intersects")
    oran = area(intersection(bina[i], sekil[j], grid_size=0.01)) / area(bina[i])
    for a, b, o in zip(i, j, oran):
        if o > enIyi[a]:
            enIyi[a], sonuc[a] = o, h[b]
    return sonuc


def tahmin(g, f, alan):
    """Ham ölçülerden (yükseklik, ölçüldü mü)."""
    if not g >= ENAZ_OLCU:
        return (1 if alan < 70 else 2) * KAT_M, False
    x, y = zip(*AYAR)
    h = np.interp(g, x, y)
    if g > 13 and f == f:  # yüksek binada iki kaynağın ortası
        h = (h + np.clip(f, h * 0.7, h * 1.6)) / 2
    if alan > 800:
        return round(float(h), 1), True
    kat = 1 if alan < 70 and g < 3 else max(1, round(h / KAT_M))
    return round(kat * KAT_M, 1), True


def main():
    veri = json.loads((CIKTI / "binalar.geojson").read_text())
    bina = np.array([transform(shape(f["geometry"]), lambda a: np.column_stack(merkator(a[:, 0], a[:, 1])))
                     for f in veri["features"]], dtype=object)
    with ThreadPoolExecutor(2) as h:
        a, b = h.submit(gba), h.submit(globfp)
        g, f = esle(bina, *a.result()), esle(bina, *b.result())
    fark, olculen = [], 0
    for o, x, y in zip((k["properties"] for k in veri["features"]), g, f):
        yeni, olculdu = tahmin(x, y, o["a"])
        if o["k"]:
            if olculdu:
                fark.append(abs(yeni - o["h"]) / KAT_M)
            continue
        o["h"] = yeni
        o.pop("u", None)
        if olculdu:
            o["u"] = 1
            olculen += 1
    print(olculen, "binaya uydu ölçüsü yazıldı; kat sayısı bilinen", len(fark), "binada ortalama fark",
          round(float(np.mean(fark)), 2), "kat, en çok 1 kat şaşan:", round(float(np.mean(np.array(fark) <= 1.05)), 2))
    yaz("binalar.geojson", veri)


if __name__ == "__main__":
    main()

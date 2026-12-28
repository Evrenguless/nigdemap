"""Niğde + Bor için Overture Maps açık verisini indirip docs/veri altına yazar; Microsoft'un daha yeni
listesinde olup Overture'da henüz olmayan binaları ekler.

Kurulum: pip install duckdb shapely      Çalıştırma: python3 araclar/veri_indir.py
Ardından araclar/anit_modelle.py çalıştırılmalı.
"""
import csv
import gzip
import io
import json
import math
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb
from shapely import STRtree
from shapely.geometry import mapping, shape
from shapely.ops import transform, unary_union

BATI, GUNEY, DOGU, KUZEY = 34.53, 37.86, 34.76, 38.03
KOVA = "overturemaps-us-west-2"
CIKTI = Path(__file__).resolve().parent.parent / "docs" / "veri"
KAT_M = 3.2
YOL_PAYI_M = 3
MICROSOFT = "https://raw.githubusercontent.com/microsoft/GlobalMLBuildingFootprints/main/README.md"


def son_surum():
    url = f"https://{KOVA}.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/"
    xml = urllib.request.urlopen(url, timeout=30).read().decode()
    return sorted(re.findall(r"<Prefix>release/([^<]+)/</Prefix>", xml))[-1]


def sorgu(surum, tema, tur, sutunlar):
    c = duckdb.connect()
    c.execute("install httpfs; load httpfs; install spatial; load spatial")
    # Kova herkese açık: boş anahtar = anonim erişim
    c.execute("create secret (type s3, provider config, key_id '', secret '', region 'us-west-2')")
    imlec = c.execute(f"""
        select {sutunlar}, ST_AsGeoJSON(geometry) as geo
        from read_parquet('s3://{KOVA}/release/{surum}/theme={tema}/type={tur}/*')
        where bbox.xmin between {BATI} and {DOGU} and bbox.ymin between {GUNEY} and {KUZEY}""")
    adlar = [d[0] for d in imlec.description]
    return [dict(zip(adlar, s)) for s in imlec.fetchall()]


def yuvarla(k):
    return round(k, 6) if isinstance(k, (int, float)) else [yuvarla(x) for x in k]


def alan_m2(halka):
    kx = 111320 * math.cos(math.radians(halka[0][1]))
    x0, y0 = halka[0]
    p = [((x - x0) * kx, (y - y0) * 110950) for x, y in halka]
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:]))) / 2


def tahmini_kat(alan):
    """Kaba tahmin: yalnızca taban alanına bakar, gerçek kat sayısı değildir."""
    if alan < 70:
        return 1
    if alan < 160:
        return 2
    if alan < 260:
        return 3
    if alan < 800:
        return 5
    return 2  # çok geniş tabanlar çoğunlukla depo, okul, fabrika


def binalar(satirlar):
    cikti = []
    for s in satirlar:
        g = json.loads(s["geo"])
        if g["type"] not in ("Polygon", "MultiPolygon"):
            continue
        dis = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
        alan = alan_m2(dis)
        o = {}
        if s["height"]:
            o["h"], o["k"] = round(s["height"], 1), 1
        elif s["num_floors"]:
            o["h"], o["k"] = round(s["num_floors"] * KAT_M, 1), 1
        else:
            o["h"], o["k"] = round(tahmini_kat(alan) * KAT_M, 1), 0
        if s["num_floors"]:
            o["f"] = s["num_floors"]
        if s["ad"]:
            o["ad"] = s["ad"]
        if s["sinif"]:
            o["s"] = s["sinif"]
        o["a"] = round(alan)
        cikti.append({"type": "Feature", "properties": o,
                      "geometry": {"type": g["type"], "coordinates": yuvarla(g["coordinates"])}})
    return cikti


def dortlu(x, y, z=9):
    """Noktanın karo numarası (quadkey)."""
    n = 2 ** z
    i = int((x + 180) / 360 * n)
    j = int((1 - math.asinh(math.tan(math.radians(y))) / math.pi) / 2 * n)
    return "".join(str((i >> k & 1) + 2 * (j >> k & 1)) for k in range(z - 1, -1, -1))


def microsoft_ekle(bina, yollar):
    """Microsoft'un güncel listesindeki, mevcut binalara değmeyen yapıları sona ekler.

    Overture yol çizgisine değen her Microsoft binasını eler. Burada yola taşan kenar kırpılır; geriye binanın
    %60'ı kalmıyorsa (yol ortasından geçiyorsa) ya da yapı 5000 m²'den büyükse (birleşmiş çatılar) alınmaz.
    """
    al = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "nigde-harita"}), timeout=90).read()
    dizin = max(re.findall(r"https://bfppub[^\s)\"]*/(\d{4}-\d\d-\d\d)/dataset-links\.csv", (sayfa := al(MICROSOFT).decode())))
    adres = next(u for u in re.findall(r"https://bfppub[^\s)\"]*dataset-links\.csv", sayfa) if dizin in u)
    kareler = {dortlu(x, y) for x in (BATI, DOGU) for y in (GUNEY, KUZEY)}
    yeni = []
    for s in csv.DictReader(io.StringIO(al(adres).decode())):
        if s["QuadKey"] in kareler and s["Location"] == "Turkey":
            for satir in gzip.decompress(al(s["Url"])).decode().splitlines():
                g = json.loads(satir)["geometry"]
                x, y = g["coordinates"][0][0]
                if BATI < x < DOGU and GUNEY < y < KUZEY:
                    yeni.append(g)
    sekil = [shape(g) for g in yeni]
    dolu = set(STRtree([shape(f["geometry"]) for f in bina]).query(sekil, predicate="intersects")[0])
    kx, ky = 111320 * math.cos(math.radians((GUNEY + KUZEY) / 2)), 110990
    metre = lambda g: transform(lambda x, y: (x * kx, y * ky), g)
    derece = lambda g: transform(lambda x, y: (round(x / kx, 7), round(y / ky, 7)), g)
    yol = [metre(shape(g)) for g in yollar]
    agac, ek = STRtree(yol), []
    for i, g in enumerate(sekil):
        if i in dolu:
            continue
        g = metre(g)
        yakin = agac.query(g, predicate="dwithin", distance=YOL_PAYI_M)
        kalan = g.difference(unary_union([yol[k] for k in yakin]).buffer(YOL_PAYI_M)) if len(yakin) else g
        kalan = max(getattr(kalan, "geoms", [kalan]), key=lambda p: p.area)
        if kalan.area >= 0.6 * g.area and 20 <= kalan.area and g.area <= 5000:
            ek.append(mapping(derece(kalan.simplify(0.2))))
    ek.sort(key=lambda g: g["coordinates"][0][0])
    print("Microsoft", dizin, "listesindeki", len(yeni) - len(dolu), "eksik yapıdan", len(ek), "tanesi eklendi")
    return bina + binalar([{"geo": json.dumps(g), "height": None, "num_floors": None, "ad": None, "sinif": None} for g in ek])


def orta(g):
    k = g["coordinates"]
    if g["type"] == "MultiLineString":
        k = max(k, key=len)
    if g["type"] == "Point":
        return yuvarla(k)
    return yuvarla(k[len(k) // 2])


def yaz(ad, veri):
    yol = CIKTI / ad
    yol.write_text(json.dumps(veri, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(ad, f"{yol.stat().st_size / 1e6:.1f} MB")


def main():
    CIKTI.mkdir(parents=True, exist_ok=True)
    surum = son_surum()
    with ThreadPoolExecutor(3) as h:
        b = h.submit(sorgu, surum, "buildings", "building",
                     "names.primary as ad, coalesce(class, subtype) as sinif, height, num_floors")
        m = h.submit(sorgu, surum, "places", "place",
                     "names.primary as ad, basic_category as tur, confidence as guven")
        y = h.submit(sorgu, surum, "transportation", "segment",
                     "names.primary as ad, class as tur, subtype")
        b, m, y = b.result(), m.result(), y.result()

    bina = microsoft_ekle(binalar(b), [json.loads(s["geo"]) for s in y if s["subtype"] == "road" and s["tur"] not in ("footway", "path", "steps")])
    hazir = Path(__file__).resolve().parent / "binalar.geojson.gz"
    if hazir.exists():  # çatıları fotoğraftan çıkarılmış, yüksekliği ölçülmüş liste (araclar/cati/NOT.md)
        bina = json.loads(gzip.decompress(hazir.read_bytes()))["features"]
    yaz("binalar.geojson", {"type": "FeatureCollection", "features": bina})

    # Arama dizini: [ad, tür, boylam, enlem]
    dizin, gorulen = [], set()
    for f in bina:
        if "ad" in f["properties"]:
            g = f["geometry"]
            halka = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
            dizin.append([f["properties"]["ad"], "bina", *halka[0]])
    for s in m:
        if s["ad"] and (s["guven"] or 0) >= 0.5:
            dizin.append([s["ad"], s["tur"] or "", *orta(json.loads(s["geo"]))])
    for s in y:
        if s["ad"] and s["subtype"] == "road":
            x, e = orta(json.loads(s["geo"]))
            # Aynı adlı yolun yakın parçalarını tek kayıt yap (~1 km kare)
            anahtar = (s["ad"], round(x, 2), round(e, 2))
            if anahtar not in gorulen:
                gorulen.add(anahtar)
                dizin.append([s["ad"], "yol", x, e])
    yaz("arama.json", dizin)
    yaz("bilgi.json", {"surum": surum, "bina": len(bina),
                       "yuksekligi_bilinen": sum(f["properties"]["k"] for f in bina)})


if __name__ == "__main__":
    main()

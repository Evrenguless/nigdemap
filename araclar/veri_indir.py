"""Niğde + Bor için Overture Maps açık verisini indirip docs/veri altına yazar.

Kurulum: pip install duckdb      Çalıştırma: python3 araclar/veri_indir.py
Ardından araclar/anit_modelle.py çalıştırılmalı.
"""
import json
import math
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb

BATI, GUNEY, DOGU, KUZEY = 34.53, 37.86, 34.76, 38.03
KOVA = "overturemaps-us-west-2"
CIKTI = Path(__file__).resolve().parent.parent / "docs" / "veri"
KAT_M = 3.2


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

    bina = binalar(b)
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

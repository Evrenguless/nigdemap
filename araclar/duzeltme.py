"""araclar/duzeltmeler.json dosyasındaki elle doğrulanmış düzeltmeleri veriye uygular.

Yıkılmış binaları siler, kat ve ad düzeltir, resmî kurumların güncel yerlerini docs/veri/kurumlar.geojson'a yazar,
arama dizininden eski kayıtları çıkarır. İkinci kez çalıştırmak zararsızdır.

Kullanım: python araclar/duzeltme.py     (yukseklik.py'den sonra, sehir_detay.py'den önce)
"""
import json
from collections import Counter
from pathlib import Path

from shapely import STRtree, union_all
from shapely.affinity import affine_transform, translate
from shapely.geometry import Point, Polygon, shape

import egiklik
from veri_indir import CIKTI, KAT_M, alan_m2, yaz

YIGIN = 8  # adresi çözülemeyen kayıtlar aynı noktaya yığılır; bu kadar kayıt aynı yerdeyse konum güvenilmez


def main():
    d = json.loads((Path(__file__).parent / "duzeltmeler.json").read_text(encoding="utf-8"))
    veri = json.loads((CIKTI / "binalar.geojson").read_text(encoding="utf-8"))
    egiklik.geri(veri)
    f = veri["features"]
    sekil = [shape(k["geometry"]) for k in f]
    agac = STRtree(sekil)

    def bul(x, y):
        return [f[i]["properties"] for i in agac.query(Point(x, y), predicate="within")]

    for x, y, kat, _ in d["kat"]:
        for p in bul(x, y):
            p.update(h=round(kat * KAT_M, 1), k=1, f=kat)
            p.pop("u", None)
    for x, y, kat, _ in d["kat_tahmin"]:
        for p in bul(x, y):
            p["h"] = round(kat * KAT_M, 1)
            p.pop("u", None)
    for x, y, ad in d["bina_adi"]:
        for p in bul(x, y):
            p["ad"] = ad

    sil = {int(i) for x, y, _ in d["yikik"] for i in agac.query(Point(x, y), predicate="within")}
    for a in d["yikik_alanlar"]:
        alan = Polygon(a["halka"])
        sil |= {int(i) for i in agac.query(alan, predicate="intersects")
                if alan.contains(sekil[i].representative_point()) and "ami" not in f[i]["properties"].get("ad", "")}
    # Sokak görüntüsünden elle tanımlanan binalar (cepheler.json): altlarında kalan eski çizimler silinir
    O, KX, KY = egiklik.O, egiklik.KX, egiklik.KY
    cephe = json.loads((Path(__file__).parent / "cepheler.json").read_text(encoding="utf-8"))["bina"]
    taban = union_all([Polygon(k["h"]) for b in cephe for k in b["kutle"]])
    genis = affine_transform(taban.envelope.buffer(30), [1 / KX, 0, 0, 1 / KY, O[0], O[1]])
    for i in agac.query(genis, predicate="intersects"):
        if f[i]["properties"].get("m"):
            continue
        h, x = min(f[i]["properties"]["h"], egiklik.EN_COK), (sekil[i].centroid.x - O[0]) * KX
        yer = translate(affine_transform(sekil[i], [KX, 0, 0, KY, -O[0] * KX, -O[1] * KY]), *(-k * h for k in egiklik.oran(x)))
        if yer.intersection(taban).area > 0.35 * yer.area:
            sil.add(int(i))
    veri["features"] = [k for i, k in enumerate(f) if i not in sil and not k["properties"].get("e")]
    for k in d["ekle"]:  # fotoğraftan ya da daha yeni uydu görüntüsünden elle eklenen binalar
        halka = k["halka"] + k["halka"][:1]
        oz = {"h": k["h"], "k": 0, "a": round(alan_m2(halka)), "e": 1} | {a: k[a] for a in ("ad", "s", "r", "u") if a in k}
        veri["features"].append({"type": "Feature", "properties": oz, "geometry": {"type": "Polygon", "coordinates": [halka]}})
    for b in cephe:
        for k in b["kutle"]:
            if k["z"][0] > 2 and Polygon(k["h"]).area < 1:  # bayrak: uzaktan görünen kutu yerden başladığı için çizilmez
                continue
            (a, c), h = egiklik.oran(k["h"][0][0]), k["z"][1]
            halka = [[round(O[0] + (x + a * h) / KX, 7), round(O[1] + (y + c * h) / KY, 7)] for x, y in k["h"] + k["h"][:1]]
            renk = b["renk"][k.get("cati", {}).get("r", k["r"])]
            oz = {"h": h, "k": 0, "a": round(Polygon(k["h"]).area), "e": 2, "ad": b["ad"], "r": "".join(f"{v:02x}" for v in renk), "u": 1}
            veri["features"].append({"type": "Feature", "properties": oz | ({"ic": 1, "b": k["z"][0]} if k["z"][0] else {}), "geometry": {"type": "Polygon", "coordinates": [halka]}})
    yaz("binalar.geojson", veri)

    bilgi = json.loads((CIKTI / "bilgi.json").read_text(encoding="utf-8"))
    bilgi.update(bina=len(veri["features"]), yuksekligi_bilinen=sum(k["properties"]["k"] for k in veri["features"]))
    yaz("bilgi.json", bilgi)

    dizin = json.loads((CIKTI / "arama.json").read_text(encoding="utf-8"))
    yeni = {k[0] for k in d["kurumlar"]}
    say = Counter(tuple(k[2:4]) for k in dizin if k[1] not in ("yol", "kurum"))
    yer = {tuple(k) for k in d["gizle_yer"]}
    kalan = [k for k in dizin if k[1] != "kurum" and k[0] not in d["gizle"] and k[0] not in yeni
             and (k[1] == "yol" or say[tuple(k[2:4])] < YIGIN) and (k[0], *k[2:4]) not in yer]
    yaz("arama.json", [[ad, "kurum", x, y] for ad, x, y, _ in d["kurumlar"]] + kalan)
    yaz("kurumlar.geojson", {"type": "FeatureCollection", "gizle": d["gizle"], "features": [
        {"type": "Feature", "properties": {"ad": ad}, "geometry": {"type": "Point", "coordinates": [x, y]}}
        for ad, x, y, _ in d["kurumlar"]]})
    print(len(sil), "yıkılmış bina silindi;", len(dizin) - len(kalan), "eski ya da yeri belirsiz arama kaydı çıkarıldı")


if __name__ == "__main__":
    main()

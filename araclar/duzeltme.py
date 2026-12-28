"""araclar/duzeltmeler.json dosyasındaki elle doğrulanmış düzeltmeleri veriye uygular.

Yıkılmış binaları siler, kat ve ad düzeltir, resmî kurumların güncel yerlerini docs/veri/kurumlar.geojson'a yazar,
arama dizininden eski kayıtları çıkarır. İkinci kez çalıştırmak zararsızdır.

Kullanım: python araclar/duzeltme.py     (yukseklik.py'den sonra, sehir_detay.py'den önce)
"""
import json
from collections import Counter
from pathlib import Path

from shapely import STRtree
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
    veri["features"] = [k for i, k in enumerate(f) if i not in sil and not k["properties"].get("e")]
    for k in d["ekle"]:  # fotoğraftan ya da daha yeni uydu görüntüsünden elle eklenen binalar
        halka = k["halka"] + k["halka"][:1]
        oz = {"h": k["h"], "k": 0, "a": round(alan_m2(halka)), "e": 1} | {a: k[a] for a in ("ad", "s", "r", "u") if a in k}
        veri["features"].append({"type": "Feature", "properties": oz, "geometry": {"type": "Polygon", "coordinates": [halka]}})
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

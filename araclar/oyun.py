"""Oyunun yerleri: taksi yolcularının gideceği yerler ve şehre dağıtılmış 51 elma (plaka kodu 51).

Çıktı: docs/veri/oyun.json {"yer": [[ad, x, y], ...], "elma": [[x, y], ...]}, yerel metre.
Yerler docs/veri/arama.json'daki elle doğrulanmış kurumlardan ve yerler.json'dan alınır. Elmalar docs/veri/trafik.json'daki
sokakların ve yaya yollarının üstüne, aralarında en az 95 m olacak biçimde konur. Yol verisi değişince yeniden çalıştırılır.
"""
import json
import math
import random
from pathlib import Path

VERI = Path(__file__).resolve().parent.parent / "docs" / "veri"
O, KX, KY = (34.6775, 37.9675), 111320 * math.cos(math.radians(37.9675)), 110950


def oku(ad):
    return json.loads((VERI / ad).read_text(encoding="utf-8"))


def metre(lon, lat):
    return [round((lon - O[0]) * KX, 1), round((lat - O[1]) * KY, 1)]


yer = {ad: metre(x, y) for ad, tur, x, y in oku("arama.json") if tur == "kurum" and ad != "Postane Sokak"}
yer |= {ad: metre(x, y) for ad, x, y in oku("yerler.json") if ad not in ("Bor", "Üniversite (Rektörlük)")}

nokta = []
for sinif, _, _, _, _, *d in oku("trafik.json"):
    x = y = 0
    for i in range(0, len(d), 2):
        x, y = x + d[i], y + d[i + 1]
        if 0 < i < len(d) - 2 and sinif in (3, 4, 5) and math.hypot(x, y) < 9000:
            nokta.append((x / 10, y / 10))
random.Random(51).shuffle(nokta)
nokta.sort(key=lambda p: math.hypot(p[0] + 150, p[1] - 150) > 450)  # meydan çevresi sık, dışarısı seyrek
ATLA = {7, 18, 26, 61}  # çarpışma verisinde duvara ya da ağaca denk gelen adaylar
elma = []
for p in nokta:
    if len(elma) < 80 and all(math.dist(p, q) > 95 for q in elma):
        elma.append(p)
(VERI / "oyun.json").write_text(json.dumps({"yer": [[k, *v] for k, v in yer.items()], "elma": [e for i, e in enumerate(elma) if i not in ATLA][:51]}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(yer), "yer,", len(elma), "elma adayı")

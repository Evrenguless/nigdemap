"""Uydu fotoğrafının eğik çekilmesinden gelen kaymayı giderir.

Fotoğraf hafif batıdan bakıyor: çatı, binanın yere bastığı yerden yüksekliğiyle orantılı olarak doğuya ve kuzeye kaymış görünür
(yüksek binaların batı cephesi de bu yüzden fotoğrafta seçilir). Oran iki bağımsız yoldan ölçüldü: görünen cephe genişliği / yükseklik
ve fotoğraftan ölçülen yollarla çakışmanın en az olduğu yer değiştirme. Bor'un fotoğrafı ayrı bir çekim ve daha eğik.
"""
import math

O = (34.6775, 37.9675)
KX, KY = 111320 * math.cos(math.radians(O[1])), 110950
SINIR = -8800  # metre, O'nun batısı: iki çekimin ek yeri
BOR, MERKEZ = (0.28, 0.25), (0.12, 0.04)  # metre yükseklik başına doğuya, kuzeye kayma
EN_COK = 45


def oran(x):
    return BOR if x < SINIR else MERKEZ


def _orta(g):
    h = (g["coordinates"] if g["type"] == "Polygon" else g["coordinates"][0])[0]
    return (sum(p[0] for p in h) / len(h) - O[0]) * KX


def _tasi(g, dx, dy):
    t = lambda halkalar: [[[round(p[0] + dx / KX, 7), round(p[1] + dy / KY, 7)] for p in h] for h in halkalar]
    g["coordinates"] = t(g["coordinates"]) if g["type"] == "Polygon" else [t(c) for c in g["coordinates"]]


def yerine(veri):
    """Çatıları binanın yere bastığı yere taşır."""
    if veri.get("egik"):
        return
    for f in veri["features"]:
        if not f["properties"].get("m"):
            h, (a, b) = min(f["properties"]["h"], EN_COK), oran(_orta(f["geometry"]))
            _tasi(f["geometry"], -a * h, -b * h)
    veri["egik"] = 1


def geri(veri):
    """yerine() işleminin tersi; düzeltmelerdeki noktalar fotoğraftaki yere göredir."""
    if not veri.pop("egik", None):
        return
    for f in veri["features"]:
        if not f["properties"].get("m"):
            h, x = min(f["properties"]["h"], EN_COK), _orta(f["geometry"])
            a, b = BOR if x + BOR[0] * h < SINIR else MERKEZ
            _tasi(f["geometry"], a * h, b * h)


def anit_yeri(o):
    """Tek tek modellenen yapılar: yalnızca Bor'da fark eder (duvar boyu ortalama 7 m)."""
    return (o[0] - BOR[0] * 7, o[1] - BOR[1] * 7) if o[0] < SINIR else o

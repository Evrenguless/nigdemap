"""Arabayla gezerken caddelerde dolaşan araçların yol ağı: docs/veri/trafik.json.

Yolun yeri ve eni ölçülmüş yollardan (araclar/yollar.json.gz), tek yönler Overture'dan. Araçların kendisi temsilîdir; canlı trafik verisi değildir.
Çalıştırma: python3 araclar/trafik.py
"""
import json
import math
from pathlib import Path

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Polygon, shape
from shapely.ops import unary_union

import sehir_detay as m
from veri_indir import CIKTI, son_surum, sorgu

SINIF = {"trunk": 0, "motorway": 0, "primary": 1, "secondary": 2, "tertiary": 3, "residential": 4, "unclassified": 4}


def ana():
    surum = son_surum()
    tekler = []  # (çizgi, gidişi yasak yön)
    for s in sorgu(surum, "transportation", "segment", "to_json(access_restrictions) as yasak, subtype"):
        for y in json.loads(s["yasak"] or "null") or []:
            yon = ((y.get("when") or {}).get("heading"))
            if s["subtype"] == "road" and y.get("access_type") == "denied" and yon in ("backward", "forward") and not (y["when"].get("mode") or y["when"].get("using")):
                tekler.append((m.yerel(shape(json.loads(s["geo"]))), yon))
    agac = STRtree([g for g, _ in tekler])
    plan = json.loads((Path(__file__).parent / "meydanlar.json").read_text(encoding="utf-8"))
    # Taş döşeli meydana araç girmez
    meydan = [Polygon(k["sinir"]) for k in plan["meydan"] if k["sinir"]]
    # Dr. Sami Yağız Caddesi 2025'ten beri tek yön, iki şeridi de kuzeydoğuya (meydana) gider; açık veri henüz bilmiyor
    sami = unary_union([Polygon(h) for h in plan["serit_bolge"]])
    dugum, cikti, tek = {}, [], 0
    for tur, _, k in m.yollar(surum):
        if tur not in SINIF or len(k) < 2:
            continue
        g = LineString(k[:, :2])
        if g.length < 1 or any(p.intersection(g).length > 4 for p in meydan):
            continue
        orta, u = g.interpolate(0.5, normalized=True), 0
        for i in agac.query(orta.buffer(4), predicate="intersects"):
            t, yasak = tekler[i]
            a = [t.interpolate(t.project(orta) + e) for e in (-1.5, 1.5)]
            b = [g.interpolate(g.length / 2 + e) for e in (-1.5, 1.5)]
            c = [(a[1].x - a[0].x, a[1].y - a[0].y), (b[1].x - b[0].x, b[1].y - b[0].y)]
            boy = math.hypot(*c[0]) * math.hypot(*c[1])
            ic = (c[0][0] * c[1][0] + c[0][1] * c[1][1]) / boy if boy else 0
            if abs(ic) > 0.95:
                u = 1 if (ic > 0) == (yasak == "backward") else -1
        if sami.contains(orta):
            u = 1 if k[-1][0] + k[-1][1] > k[0][0] + k[0][1] else -1
        s = np.array(g.simplify(0.25).coords)
        if u < 0:
            s = s[::-1]
        tek += u != 0
        uc = [dugum.setdefault((round(x), round(y)), len(dugum)) for x, y in (s[0], s[-1])]
        d = np.round(s * 10).astype(int)
        cikti.append([SINIF[tur], int(u != 0), round(float(np.median(k[:, 2])) * 20), *uc, *d[0].tolist(), *np.diff(d, axis=0).ravel().tolist()])
    (CIKTI / "trafik.json").write_text(json.dumps(cikti, separators=(",", ":")))
    print(len(cikti), "yol,", tek, "tek yönlü,", len(dugum), "düğüm")


if __name__ == "__main__":
    ana()

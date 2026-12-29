"""Niğde ve Bor'un çizilmiş zemini için 1 km'lik karelere arazi, yüzey, avlu ve yol çizgisi verisi yazar.

Yol, park, su ve kaldırım OpenStreetMap/Overture'dan, toprak rengi ve yeşillik Sentinel-2'den gelir.
Yol genişliği ve kaldırım, yolun türüne göre tahmindir. Avlu sınırı, türü ve duvarlar da tahmindir:
her bina çevresindeki en yakın boş alanı alır.

Kurulum: pip install duckdb pillow shapely rasterio scipy      Çalıştırma: python3 araclar/sehir_zemin.py [kare ...]
sehir_detay.py'den sonra çalıştırılmalı. docs/veri/kare içine her kare için:
  x_y.webp : üst üste üç bölüm. Uzaklıklar kenara metredir (dışarısı eksi), değer = 128 + uzaklık * ölçek
             1) 1 m: R asfalt, G kaldırım   2) 1 m: R avlu türü x 25, G avluya özgü ton (0 = avlu değil), B kaldırım döşemesi x 50
             3) 2 m: solda yeşil alan, taş döşeme, saha; sağda bina (dışarısı artı), toprak yol, su
  x_y.json : sehir_detay.py'nin yazdıklarına ek olarak cizgi, duvar, kapi ([x, y (dm), duvarın yönü (0,1 derece)]...) ve zemin (base64; 10 m aralıklı noktalarda
             yükseklik (dm, 16 bit), sonra renk ve yeşillik (4x8 bit)); bordur ve cali ([x0, y0, x1, y1, en, boy (dm)]...),
             refuj ([[x, y (dm)]...] çim ekili orta refüj ve göbekler)
Meydanların elle çizilmiş planı meydanlar.json'dadır. Şerit okları, dur çizgileri ve kavşak ağzındaki yaya geçitleri temsilidir.
"""
import base64
import gzip
import json
import math
import random
import sys
import time
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import shapely
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import transform as izdusum
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, map_coordinates
from shapely import STRtree, clip_by_rect, coverage_simplify, make_valid, segmentize, union_all, voronoi_polygons
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box, shape
from shapely.ops import linemerge, unary_union

import sehir_detay as m
from anit_modelle import KX, KY, O, VERI, metre, rakimlar
from sehir_detay import KARE
from veri_indir import sorgu

ADIM = 10  # m, arazi ağı
PAY = 4  # m; dokuların kare dışına taşan kenarı, dikişler belli olmasın
YOL_OLCEK, ALAN_OLCEK = 24, 20  # metre başına basamak
CIZGILI = ("motorway", "trunk", "primary", "secondary", "tertiary")
SU = {"river": 3, "canal": 2, "stream": 0.7, "drain": 0.6, "ditch": 0.6}  # m, çizgi olarak kayıtlı suların yarı genişliği
AVLU_PAYI = (4, 11)  # m; avlu, binayı çevreleyen köşeli alanın en çok bu kadar dışına taşar
TOPRAK, BAHCE, BETON, PARKE, ASFALT, PIST, MEYDAN, CIM, CICEK, STABILIZE = range(1, 11)  # STABILIZE: sıkışmış toprak ve çakıl, tozlu arsa
KILIT, KARO, KIRMIZI, SERITLI = 1, 2, 3, 4  # kaldırım döşemesi: gri kilit parke, plaka, kırmızı parke, sarı kılavuz çizgili plaka
G = {}  # bütün karelerin ortak verisi; işçi süreçlere çatallanarak geçer


def parcala(g):
    return [k for k in getattr(g, "geoms", [g]) if not k.is_empty]


def zar(*k):
    """Yere bağlı rastgelelik: komşu kareler aynı avluyu aynı çizer."""
    return random.Random(repr(k))


def avlular(binalar, bos, yesillik):
    """Her binaya en yakın boş alanı verir; [(alan, tür, ton)] ve duvar çizgilerini [x0, y0, x1, y1, boy (dm), tür] döndürür."""
    noktalar, sahip = [], {}
    for i, (p, _) in enumerate(binalar):
        ic = p.buffer(-0.15, join_style="mitre")  # bitişik binaların noktaları çakışmasın
        for k in segmentize((ic if ic.geom_type == "Polygon" and not ic.is_empty else p).exterior, 3).coords[:-1]:
            k = (round(k[0], 1), round(k[1], 1))  # üst üste binen kayıtlarda neredeyse aynı noktalar ağı bozar
            if k not in sahip:
                noktalar.append(k)
                sahip[k] = i
    hucreler = [make_valid(h) for h in voronoi_polygons(MultiPoint(noktalar)).geoms]
    nokta_agaci = STRtree(MultiPoint(noktalar).geoms)
    pay = [[] for _ in binalar]
    for h in hucreler:
        for k in nokta_agaci.query(h, predicate="contains")[:1]:
            pay[sahip[noktalar[k]]].append(h)
    pay = coverage_simplify([union_all(k, grid_size=0.01) for k in pay], 2.2)
    paylar = [p.buffer(0.45) for p, _ in binalar]
    pay_agaci = STRtree(paylar)
    cikti, duvar, kapilar = [], [], []

    def duvar_ekle(g, boy, tur, bosluk=None):
        if g.is_empty:
            return
        g = g.difference(unary_union([paylar[k] for k in pay_agaci.query(g)]))
        if bosluk is not None:
            g = g.difference(bosluk)
        g = [k for k in parcala(g) if k.geom_type == "LineString"]
        if not g:
            return
        for h in parcala(linemerge(g) if len(g) > 1 else g[0]):
            h = h.simplify(0.25)
            if h.length < 2.5:
                continue
            for a, b in zip(h.coords, h.coords[1:]):
                n = max(1, math.ceil(math.dist(a, b) / 8))
                for i in range(n):
                    q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n,
                         a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n]
                    if math.dist(q[:2], q[2:]) > 0.3:
                        duvar.append([round(v * 10) for v in q] + [boy, tur])

    sinir = bos.boundary.buffer(0.08)
    alanlar, dis, ev = [], [], []
    yer = [(round(p.centroid.x, 1), round(p.centroid.y, 1)) for p, _ in binalar]
    for (p, oz), c, k in zip(binalar, pay, yer):
        rnd = zar(k)
        kose = p.minimum_rotated_rectangle.buffer(rnd.uniform(*AVLU_PAYI), join_style="mitre")
        a = make_valid(c).intersection(kose)
        dis.append(kose.exterior)
        if not a.is_empty:
            a = a.intersection(make_valid(clip_by_rect(bos, *a.buffer(1).bounds)))
        a = yalniz_alan(a)
        alanlar.append(a)
        ev.append(oz["h"] < 7.5 and p.area < 260)
        if a.is_empty:
            cikti.append(None)
            continue
        y = yesillik(a)
        if p.area > 900:
            tur = ASFALT if y < 0.25 else rnd.choice((BETON, STABILIZE))
        elif y > (0.27 if ev[-1] else 0.36):
            tur = BAHCE
        else:
            tur = rnd.choices((TOPRAK, STABILIZE, BETON, PARKE, ASFALT), (4, 3, 3, 1, 0) if ev[-1] else (1, 2, 3, 5, 2))[0]
        cikti.append((a.difference(p), tur, rnd.randrange(60, 256)))
    agac = STRtree(pay)
    sinir_yakin = lambda a: clip_by_rect(sinir, *a.buffer(1).bounds)
    for i, a in enumerate(alanlar):
        if a.is_empty or binalar[i][1].get("e") == 2:  # cepheler.json'daki binaların önü kaldırım
            continue
        rnd = zar(yer[i], 2)
        tur = rnd.randrange(3)
        for j in agac.query(pay[i], predicate="touches"):
            if yer[j] > yer[i] and (ev[i] or ev[j] or zar(yer[i], yer[j]).random() < 0.35):
                ortak = pay[i].boundary.intersection(pay[j].boundary).intersection(a.buffer(0.1))
                duvar_ekle(ortak, zar(yer[j], yer[i]).choice((12, 14, 16)) if ev[i] else 9, tur)
        if ev[i]:  # boş arsaya bakan kenar
            duvar_ekle(a.boundary.intersection(dis[i].buffer(0.05)).difference(sinir_yakin(a)), 13, tur)
        # Sokak tarafı: kapı boşluğu binaya en yakın yerde
        if rnd.random() < (0.75 if ev[i] else 0.4):
            on = a.boundary.intersection(sinir_yakin(a))
            if on.length > 5:
                kapi = on.interpolate(on.project(binalar[i][0].centroid)) if on.geom_type == "LineString" else on.centroid
                duvar_ekle(on, rnd.choice((10, 13, 15)) if ev[i] else 7, tur, kapi.buffer(1.4 if ev[i] else 3))
                kenar = min(parcala(on), key=kapi.distance)
                if ev[i] and kenar.geom_type == "LineString" and not len(pay_agaci.query(kapi.buffer(0.7), predicate="intersects")):
                    d = kenar.project(kapi)
                    if 1.4 < d < kenar.length - 1.4:  # duvarın iki yanda da sürdüğü yer
                        kapilar.append((kenar.interpolate(d), yon(kenar, d)))
    return [c for c in cikti if c], duvar, kapilar


class Katman:
    """Geometriler ve etiketleri; bir pencereye düşenleri hızla verir."""

    def __init__(self, liste):
        self.liste = liste
        self.agac = STRtree([g for _, g in liste])

    def bul_g(self, pencere):
        return [g for _, g in self.bul(pencere)]

    def bul(self, pencere):
        return [self.liste[i] for i in sorted(self.agac.query(pencere, predicate="intersects"))]


def genislik(g):
    return 2 * g.area / max(g.length, 0.1)


def refujler(ana, asfalt, bina, cimler):
    """Ana yolların arasında kalan refüj ve göbekler: [(sınırı, çim olacak içi, çiçeklik, haritada kayıtlı mı)]. cimler: haritada kayıtlı çim alanlar."""
    dolu = ana.buffer(8, 6).buffer(-8, 6)
    bosluk = [k for k in parcala(dolu.difference(ana)) if "Polygon" in k.geom_type]
    bosluk += [Polygon(h) for k in parcala(ana) if k.geom_type == "Polygon" for h in k.interiors if Polygon(h).area < 1800]
    if not bosluk:
        return []
    kenar = asfalt.buffer(0.4)
    cikti = []
    for g in parcala(yalniz_alan(unary_union(bosluk).difference(asfalt).buffer(-0.3).buffer(0.3))):
        if g.area < 14 or g.intersection(bina).area > 2 or g.exterior.intersection(kenar).length < 0.78 * g.exterior.length:
            continue
        ic = g.buffer(-0.45)
        yuvarlak = 4 * math.pi * g.area / g.length ** 2 > 0.72
        kayit, kayitli = ic.intersection(cimler), False
        cicek = Polygon()
        if kayit.area > 0.25 * ic.area:  # çim dilimleri kayıtlı göbek: arası taş
            ic = kayit
            kayitli = True
        elif genislik(g) < 1.7:
            continue
        elif yuvarlak and g.area > 60:
            cicek = g.buffer(-1.6).difference(g.buffer(-3.2))
        ic = yalniz_alan(ic)
        if not ic.is_empty:
            cikti.append((g, ic, cicek, kayitli))
    return cikti


def serit(k, sutun):
    """Eni değişen yol şeridi. k: [[x, y, asfaltın yarı eni, kaldırımla yarı en]...]"""
    parca = [Point(x).buffer(r, 6) for x, r in zip(k[:, :2], k[:, sutun])]
    for a, b in zip(k, k[1:]):
        u = b[:2] - a[:2]
        u = np.array([-u[1], u[0]]) / max(math.hypot(*u), 1e-6)
        q = Polygon([a[:2] - u * a[sutun], b[:2] - u * b[sutun], b[:2] + u * b[sutun], a[:2] + u * a[sutun]])
        if q.is_valid and q.area > 0:
            parca.append(q)
    return union_all(parca, grid_size=0.01)


def yalniz_alan(*g):
    """Kesişimlerden artan çizgi ve noktaları atar; geometri kütüphanesi karışık türlerde takılıyor."""
    return union_all([p for k in g for p in parcala(make_valid(k)) if "Polygon" in p.geom_type], grid_size=0.01)


def seritleri(k):
    return serit(k, 2), serit(k, 3)


def yuvarla(yol, r):
    """Kavşak köşelerini r yarıçapıyla yuvarlar; paralel yolların arasındaki refüjü doldurmaz."""
    dolgu = yol.buffer(r, 6).buffer(-r, 6).difference(yol)
    kose = [k for k in parcala(dolgu) if k.geom_type == "Polygon" and k.area < 0.8 * r * r]
    yol = union_all([yol, *(k.buffer(0.02) for k in kose)], grid_size=0.01)
    return union_all([Polygon(k.exterior, [h for h in k.interiors if Polygon(h).area > 8]) for k in parcala(yol) if k.geom_type == "Polygon"], grid_size=0.01)


def temizle(tur, ton):
    """Fotoğraftan sınıflanan yüzeyin tırtıklı sınırını düzler, lekelerini yutturur."""
    if not tur.any():
        return tur, ton
    # Binaların altı boş: kenarındaki yüzeyle doldurulur ki duvar dibinde şerit kalmasın
    uz, (a, b) = distance_transform_edt(tur == 0, return_indices=True)
    tur, ton = np.where(uz < 6, tur[a, b], tur), np.where(uz < 6, ton[a, b], ton)
    oy = np.stack([gaussian_filter((tur == k).astype("float32"), 2.0) for k in range(STABILIZE + 1)])
    yeni = oy.argmax(0).astype("uint8")
    for k in range(1, STABILIZE + 1):  # 25 m2'den küçük parça çevresine katılır
        no, n = label(yeni == k)
        kucuk = np.bincount(no.ravel(), minlength=n + 1) < 25
        kucuk[0] = False
        oy[k][kucuk[no]] = -1
    yeni = oy.argmax(0).astype("uint8")
    for k in range(1, STABILIZE + 1):
        ic = yeni == k
        if ic.any() and (tur == k).any():
            a, b = distance_transform_edt(tur != k, return_distances=False, return_indices=True)
            ton = np.where(ic & (tur != k), ton[a, b], ton)
    return yeni, ton


def yon(g, d):
    a, b = g.interpolate(max(d - 1, 0)), g.interpolate(min(d + 1, g.length))
    return math.atan2(b.y - a.y, b.x - a.x)


def yan(p, a, e):
    return Point(p.x - math.sin(a) * e, p.y + math.cos(a) * e)


def cizgiler(alan):
    """[x, y, açı (0,1 derece), boy, en (dm), tür]...; 0 beyaz çizgi, 1 balast, 2 ray, 3 rögar kapağı, 4 asfalt yaması, 5 mezar, 6 düz ok, 7 düz ve sağ ok, 8 düz ve sol ok."""
    cikti = []
    x0, y0, x1, y1 = alan.bounds

    def ekle(p, a, l, w, tur):
        if x0 <= p.x < x1 and y0 <= p.y < y1 and not (tur != 1 and tur != 2 and G["meydan_alan"].contains(p)):
            cikti.extend((round(p.x * 10), round(p.y * 10), round(math.degrees(a) * 10), round(l * 10), round(w * 10), tur))

    def kavsak(g, p, a):
        for _, k in G["yol"].bul(p.buffer(9)):
            if k is not g and abs(math.sin(yon(k, k.project(p)) - a)) > 0.4:
                return True
        return False

    genis = alan.buffer(12)
    gecitte = lambda p: len(G["gecitler"].query(p.buffer(1), predicate="intersects")) > 0
    for x, y, a, l, w, tur in G["kavsak"]:
        if not G["serit_bolge"].contains(Point(x, y)):
            ekle(Point(x, y), a, l, w, tur)
    for x, y, a, l, w, tur in G["elle_cizgi"]:
        ekle(Point(x, y), a, l, w, tur)
    elle = lambda p: G["serit_bolge"].contains(p)  # çizgileri meydanlar.json'da elle verilen kesim
    for y, g in G["yol"].bul(genis):
        if y.tur not in CIZGILI and G["meydan_alan"].intersects(g):
            continue
        for h in parcala(g):
            rnd = zar(h.coords[0])
            if y.tur not in ("pedestrian", "service", "unknown"):
                for d in np.arange(rnd.uniform(5, 40), h.length - 2, 38):
                    e, f, var, ileri, boy, en, don = (rnd.random() for _ in range(7))
                    p, a = h.interpolate(d), yon(h, d)
                    ekle(yan(p, a, (e - 0.5) * 0.5 * y.en), a, 0.75, 0.75, 3)
                    if var < 0.6:
                        k = min(d + 4 + 11 * ileri, h.length)
                        p, a = h.interpolate(k), yon(h, k)
                        ekle(yan(p, a, (f - 0.5) * 0.6 * y.en), a + (math.pi / 2 if don > 0.66 else 0), 1.5 + 4.5 * boy, 0.8 + 0.8 * en, 4)
            if y.tur in CIZGILI:
                serit_n = max(1, round(y.en / 3.4)) if y.tek else 2
                aralar = [y.en * (i / serit_n - 0.5) for i in range(1, serit_n)]
                for d in np.arange(3, h.length - 3, 7.5):
                    p = h.interpolate(d)
                    if genis.contains(p) and not kavsak(g, p, a := yon(h, d)) and not gecitte(p) and not elle(p):
                        for e in aralar:
                            ekle(yan(p, a, e), a, 3, 0.15, 0)
                if y.tur in ("primary", "trunk", "motorway") or (y.tek and y.tur == "secondary"):  # kenar çizgisi
                    for d in np.arange(4, h.length - 4, 8):
                        p = h.interpolate(d)
                        if genis.contains(p) and not kavsak(g, p, a := yon(h, d)) and not gecitte(p) and not elle(p):
                            for e in (-1, 1):
                                ekle(yan(p, a, e * (np.interp(d, y.d, y.w) - 0.4)), a, 8.1, 0.12, 0)
    for _, g in G["gecit"].bul(genis):
        yakin = G["yol"].agac.query_nearest(g)
        y, h = G["yol"].liste[yakin[0]]
        d, w = h.project(g), y.en
        p, a = h.interpolate(d), yon(h, d)
        for e in np.arange(-w / 2 + 0.6, w / 2 - 0.3, 1):
            ekle(yan(p, a, e), a, 3.2, 0.5, 0)
    for _, g in G["ray"].bul(genis):
        for h in parcala(g):
            for tur, w, kay in ((1, 3.4, (0,)), (2, 0.12, (-0.72, 0.72))):
                for d in np.arange(2.5, h.length, 5):
                    p, a = h.interpolate(d), yon(h, d)
                    for e in kay:
                        ekle(yan(p, a, e), a, 5.1, w, tur)
    return cikti


def mezarlar(tasli, x0, y0):
    """Mezarlık: fotoğrafta taş görünen yerlere kıbleye dik uzanan mezar sıraları. Tek tek yerleri temsilidir."""
    cikti = []
    u, v = (math.cos(math.radians(17)), math.sin(math.radians(17))), (-math.sin(math.radians(17)), math.cos(math.radians(17)))
    if tasli.any():
        n = int(KARE / 2)
        a, b = np.meshgrid(np.arange(-n, n) * 3.1, np.arange(-n, n) * 2.3)
        x, y = x0 + KARE / 2 + a * u[0] + b * v[0], y0 + KARE / 2 + a * u[1] + b * v[1]
        ic = (x >= x0) & (x < x0 + KARE) & (y >= y0) & (y < y0 + KARE)
        for p, q in zip(x[ic], y[ic]):
            if tasli[int(y0 + KARE + PAY - q), int(p - x0 + PAY)] and zar(round(p), round(q)).random() < 0.8:
                cikti += [round(p * 10), round(q * 10), 170, 21, 10, 5]
    return cikti


def kareye_dusen(liste, alan):
    return [v for k in liste if alan.contains(Point((k[0] + k[2]) / 20, (k[1] + k[3]) / 20)) for v in k]


def kirik(noktalar, *son):
    """Kırık çizgiyi arazinin eğimini izleyecek kısa parçalara böler: [x0, y0, x1, y1 (dm), ...son]"""
    k = segmentize(LineString(noktalar), 5).coords
    return [[round(v * 10) for v in (*a, *b)] + list(son) for a, b in zip(k, k[1:])]


def gobek_yolu(g):
    """Göbeğin çevresinde dönen kısa ve kıvrık yol parçası mı?"""
    k = np.array(g.coords)
    a = np.unwrap(np.arctan2(*np.diff(k, axis=0).T[::-1]))
    return g.length < 140 and abs(a[-1] - a[0]) / g.length > 1 / 45


def kavsaklar():
    """Ana yolların kavşak ağzına yaya geçidi, dur çizgisi ve şerit oku. Yerleri kuralla bulunur, gerçekte farklı olabilir."""
    isaret, serit, yolu, izgara = [], [], [], defaultdict(list)
    izgara_yakin = lambda p: [k for i in (-1, 0, 1) for j in (-1, 0, 1) for k in izgara[int(p.x // 40) + i, int(p.y // 40) + j]]
    gercek = STRtree([g for _, g in G["gecit"].liste])
    for y, g in G["yol"].liste:
        if y.tur not in ("primary", "secondary", "tertiary") or g.length < 34 or (y.tek and gobek_yolu(g)):
            continue
        for son in (True, False):
            if y.tek and not son:
                continue
            L = g.length
            yer = lambda e: g.interpolate(L - e if son else e)
            ucu, a = yer(0), yon(g, L if son else 0) + (0 if son else math.pi)
            kesen = [k for k, h in G["yol"].bul(ucu.buffer(3)) if h is not g and k.tur in CIZGILI and h.distance(ucu) < 2.5
                     and abs(math.sin(yon(h, h.project(ucu)) - a)) > 0.45]
            if not kesen:
                continue
            d0 = next((e for e in np.arange(1, 22, 0.5) if not any(k.asf.distance(yer(e)) < 0.6 for k in kesen)), None)
            if d0 is None or L < d0 + 16:
                continue
            aci = lambda e: yon(g, L - e if son else e) + (0 if son else math.pi)
            w = lambda e: float(np.interp(L - e if son else e, y.d, y.w))
            e = d0 + 3.4
            p, a = yer(e), aci(e)
            if len(gercek.query(p.buffer(14), predicate="intersects")):
                continue
            en = LineString([yan(p, a, -w(e) - 0.2), yan(p, a, w(e) + 0.2)])
            alan = en.buffer(2.2, cap_style="flat")
            baska = [k.asf for k, h in G["yol"].bul(alan) if h is not g and k.tur in CIZGILI and (h.distance(ucu) > 2.5 or any(k is q for q in kesen))]
            if any(alan.distance(serit[k]) < 1 for k in izgara_yakin(p)) or unary_union(baska).intersection(alan).area > 4:
                continue
            for v in np.arange(-w(e) + 0.6, w(e) - 0.3, 1):
                q = yan(p, a, v)
                isaret.append((q.x, q.y, a, 3.0, 0.5, 0))
            izgara[int(p.x // 40), int(p.y // 40)].append(len(serit))
            serit.append(alan)
            yolu.append(LineString([yan(p, a, -w(e) - 7), yan(p, a, w(e) + 7)]).buffer(1.7, cap_style="flat"))
            # Dur çizgisi ve oklar gelen araca ait yarıda (sağda); tek yönde bütün şeritlerde
            e = d0 + 6.2
            p, a, ic = yer(e), aci(e), w(e) - 0.4
            orta, boy = (0, 2 * ic) if y.tek else (-ic / 2, ic)
            q = yan(p, a, orta)
            isaret.append((q.x, q.y, a + math.pi / 2, boy, 0.35, 0))
            if y.tur == "tertiary" or L < d0 + 24:
                continue
            e = d0 + 14
            p, a = yer(e), aci(e)
            if any(k.asf.distance(p) < 1 for k, h in G["yol"].bul(p.buffer(6)) if h is not g and k.tur in CIZGILI):
                continue
            n = max(1, round(y.en / 3.4)) if y.tek else 1
            for i in range(n):  # i = 0 en sağdaki şerit
                q = yan(p, a, y.en * ((i + 0.5) / n - 0.5) if y.tek else -y.en / 4)
                isaret.append((q.x, q.y, a, 4.2, 1.7, 7 if i == 0 else 8 if i == n - 1 else 6))
    return isaret, serit, yolu


def uret(ad):
    """Bir karenin .webp ve .json dosyalarını yazar."""
    x0, y0 = (int(k) * KARE for k in ad.split("_"))
    alan = box(x0, y0, x0 + KARE, y0 + KARE)
    genis = alan.buffer(100, join_style="mitre")
    kes = lambda g: make_valid(clip_by_rect(g, *genis.bounds))
    birlestir = lambda g: union_all([kes(k) for k in g], grid_size=0.01)

    binalar = G["bina"].bul(genis)
    bina = union_all([p for _, p in binalar], grid_size=0.01)
    yol = G["yol"].bul(genis.buffer(20))
    ek_yol = [g for k, g in G["guncel"] if k == "yol"]  # yeni açılan yol: kaldırılan göbeğin yeri
    asfalt = birlestir([y.asf for y, _ in yol if y.tur != "pedestrian"] + ek_yol)
    meydan = kes(G["meydan_alan"])
    asfalt = yuvarla(asfalt, 4).difference(meydan).difference(bina.buffer(0.9, join_style="mitre"))
    kaldirim = birlestir([y.kal for y, _ in yol] + [asfalt])
    # Kaldırımla bina arasında kalan dar şerit de kaldırımdır
    dolgu = union_all([kaldirim, bina], grid_size=0.01).buffer(1.4, 4).buffer(-1.4, 4).intersection(kaldirim.buffer(3)).difference(bina)
    kaldirim = union_all([kaldirim, dolgu], grid_size=0.01).buffer(-0.35).buffer(0.35)
    asfalt, kaldirim = yalniz_alan(asfalt), yalniz_alan(kaldirim, asfalt).difference(meydan)
    ince = kes(G["ince_refuj"])  # iki yönü ayıran dar beton: çevresi bordürlü kaldırım gibi yükselir
    asfalt = yalniz_alan(asfalt.difference(ince))
    # Refüj ve göbekler: bordürün içi çim, yaya geçidi hizası taş
    refuj = refujler(birlestir([y.asf for y, _ in yol if y.tur in CIZGILI] + ek_yol).buffer(0), asfalt, bina, birlestir(G["cim"].bul_g(genis)))
    gecit = unary_union([G["gecit_yolu"][i] for i in G["gecit_yolu_agaci"].query(genis)])
    refuj_cim = yalniz_alan(*(c.difference(gecit) for _, c, _, _ in refuj)) if refuj else Polygon()
    refuj_cim = yalniz_alan(refuj_cim.difference(unary_union([g for k, g in G["guncel"] if k == "beton"])))  # göbekteki platform
    refuj_cim = yalniz_alan(refuj_cim.difference(meydan))
    refuj_beton = yalniz_alan(refuj_cim.intersection(G["beton_refuj"]))  # bitkisiz, dar orta refüj
    refuj_cim = yalniz_alan(refuj_cim.difference(refuj_beton))
    cicekler = [f for f in (yalniz_alan(f.difference(meydan)) for _, _, f, _ in refuj) if not f.is_empty]
    for p in G["cicek_yeri"].bul_g(genis):  # uzun refüjde aralıklı çiçeklikler
        f = p.buffer(3.2, 8).intersection(refuj_cim.buffer(-0.5))
        if f.area > 6:
            cicekler.append(f)
    gobek = unary_union([g.buffer(-0.45) for g, _, _, var in refuj if var])  # çim dilimleri haritada kayıtlı göbeğin arası taş döşeli
    kaldirim = yalniz_alan(kaldirim.difference(unary_union([refuj_cim, gobek])))
    alanlar = {k: birlestir([g for t, g in G["alan"].bul(genis) if t == k]) for k in ("yesil", "tas", "yaya", "saha", "toprak", "su")}
    for k in alanlar:
        alanlar[k] = alanlar[k].difference(meydan)
    tas = union_all([alanlar["tas"], birlestir([y.asf for y, _ in yol if y.tur == "pedestrian"])], grid_size=0.01).difference(meydan)
    yaya = alanlar["yaya"]
    su = alanlar["su"].difference(kaldirim)

    # Fotoğraftan çıkarılan yer yüzeyi: tür ve ton, 1 m
    t = from_origin(x0 - PAY, y0 + KARE + PAY, 1, 1)
    boy = (KARE + 2 * PAY,) * 2
    ciz = lambda liste: rasterize(liste, boy, transform=t, dtype="uint8") if liste else np.zeros(boy, "uint8")
    i, j = (int(k) for k in ad.split("_"))
    halka = lambda h: [np.array(k).reshape(-1, 2) / 10 for k in h]
    yuzey = [(tur, ton, Polygon(halka(h)[0], halka(h)[1:]))
             for a in (-1, 0, 1) for b in (-1, 0, 1) for tur, ton, *h in G["yuzey"].get(f"{i + a}_{j + b}", ())]
    yuzey_tur = ciz([(g, k) for k, _, g in yuzey])
    yuzey_ton = ciz([(g, k) for _, k, g in yuzey])
    yuzey_tur, yuzey_ton = temizle(yuzey_tur, yuzey_ton)
    # Fotoğraf 2023'ten; sonradan değişen yerler (yenilenen stat, yıkılan binaların arsası) duzeltmeler.json'dan
    guncel = [(k, g) for k, g in G["guncel"] if g.intersects(genis)]
    zeminler = {"toprak": TOPRAK, "beton": BETON, "asfalt": ASFALT, "yol": ASFALT, "pist": PIST, "stabilize": STABILIZE}
    for k, g in guncel:
        if k in zeminler:
            ic = ciz([(g, 1)]) > 0
            yuzey_tur[ic], yuzey_ton[ic] = zeminler[k], 128
    # Meydanlar, refüjler ve göbekler
    tasi = {"tas1": (MEYDAN, 60), "tas2": (MEYDAN, 200), "tas3": (MEYDAN, 140), "cim": (CIM, 128), "cicek": (CICEK, 128), "beton": (BETON, 128)}
    ek = [(t, g) for t, g in zip(G["meydan_tas"], G["meydan_sinir"]) if g.intersects(genis)] + [k for k in G["meydan"] if k[1].intersects(genis)]
    ek += [("tas1", gobek)] * (not gobek.is_empty) + [("cim", refuj_cim)] * (not refuj_cim.is_empty) + [("beton", refuj_beton)] * (not refuj_beton.is_empty) + [("cicek", f) for f in cicekler]
    for k, g in ek:
        ic = ciz([(g, 1)]) > 0
        yuzey_tur[ic], yuzey_ton[ic] = tasi[k]
    # Mezarlıkta sert zemin sanılan yerler mermer mezarlardır
    mezar = birlestir([g for t, g in G["alan"].bul(genis) if t == "mezar"]).difference(unary_union([kaldirim, alanlar["yaya"], alanlar["toprak"]]).buffer(1))
    mezar_ici = ciz([(mezar, 1)]) > 0 if not mezar.is_empty else np.zeros(boy, bool)
    tasli = mezar_ici & np.isin(yuzey_tur, (BETON, ASFALT, STABILIZE))
    yuzey_tur[tasli] = BAHCE
    # Haritada kayıtlı saha fotoğrafta yeşil değilse (yıkılmış stat, asfalt okul sahası) fotoğraftaki yüzey çizilsin
    kalan = []
    for g in parcala(alanlar["saha"]):
        ic = yuzey_tur[ciz([(g, 1)]) > 0] if g.area > 0 else np.zeros(0)
        if (ic > 0).sum() < 20 or (ic == BAHCE).sum() > 0.4 * (ic > 0).sum():
            kalan.append(g)
    degisen = unary_union([g for _, g in guncel])
    alanlar["saha"] = unary_union([unary_union(kalan).difference(degisen), *(g for k, g in guncel if k == "saha")])
    for k in ("yesil", "tas", "toprak"):
        alanlar[k] = alanlar[k].difference(unary_union([degisen, meydan, refuj_cim, gobek]))
    # Okul bahçesi ve otopark gibi alanlar fotoğrafta toprak, yeşil ya da asfaltsa taş döşeli çizilmesin
    dosemesiz = np.isin(yuzey_tur, (TOPRAK, BAHCE, ASFALT, STABILIZE)).repeat(2, 0).repeat(2, 1)

    # Kenara uzaklık haritaları: 0,5 m'de ölçülür, araları doldurulunca keskin kenar verir
    def uzaklik(g, adim, olcek, taban, tavan, disi=None):
        n = KARE + 2 * PAY
        if g.is_empty or not g.intersects(alan.buffer(PAY + 8)):
            return np.full((n // adim,) * 2, round(128 + taban * olcek), "uint8")
        k = PAY + 8
        t = from_origin(x0 - k, y0 + KARE + k, 0.5, 0.5)
        v = rasterize([g], ((KARE + 2 * k) * 2,) * 2, transform=t)
        if disi is not None:
            v[2 * 8:-2 * 8, 2 * 8:-2 * 8][disi] = 0
        u = (distance_transform_edt(v) - distance_transform_edt(1 - v)) * 0.5 if not v.all() else np.full(v.shape, tavan, float)
        u = u[16:-16, 16:-16].reshape(n // adim, 2 * adim, n // adim, 2 * adim).mean((1, 3))
        return np.round(128 + np.clip(u, taban, tavan) * olcek).astype("uint8")

    def kesin(g, taban, tavan):
        """Yol kenarı düz çıksın diye uzaklık piksellerden değil çizginin kendisinden ölçülür."""
        u = (uzaklik(g, 1, YOL_OLCEK, taban, tavan).astype(float) - 128) / YOL_OLCEK
        if g.is_empty or u.max() <= taban:
            return np.round(128 + u * YOL_OLCEK).astype("uint8")
        parca = [np.array(h.coords) for k in parcala(g) if k.geom_type == "Polygon" for h in (k.exterior, *k.interiors)]
        a, b = np.vstack([h[:-1] for h in parca]), np.vstack([h[1:] for h in parca])
        i, j = np.nonzero((u > taban + 0.02) & (u < tavan - 0.02))
        p = shapely.points(x0 - PAY + j + 0.5, y0 + KARE + PAY - i - 0.5)
        (no, _), d = STRtree(shapely.linestrings(np.stack([a, b], 1))).query_nearest(p, return_distance=True, all_matches=False)
        shapely.prepare(g)
        u[i[no], j[no]] = np.where(shapely.contains_xy(g, shapely.get_x(p[no]), shapely.get_y(p[no])), d, -d)
        return np.round(128 + np.clip(u, taban, tavan) * YOL_OLCEK).astype("uint8")

    kucuk = lambda g, disi=None: uzaklik(g, 2, ALAN_OLCEK, -4, 4, disi)
    y1 = np.dstack([kesin(g, -2.5, 3.2) for g in (asfalt, kaldirim)])
    y2 = np.dstack([kucuk(g) for g in (alanlar["yesil"], alanlar["saha"])])
    y2 = np.insert(y2, 1, np.maximum(kucuk(tas, dosemesiz), kucuk(yaya)), axis=2)
    y4 = np.dstack([255 - np.maximum(kucuk(bina), 1), kucuk(alanlar["toprak"]), kucuk(su)])

    # Arazi ağı: dışarıdan birer nokta fazla, kare kenarında yön düzgün çıksın
    j, i = (round((v - b) / ADIM) - 1 for v, b in ((y0, G["y0"]), (x0, G["x0"])))
    n = KARE // ADIM + 3
    dilim = np.s_[j:j + n, i:i + n]
    zemin = base64.b64encode(G["yuk"][dilim].tobytes() + G["renk"][dilim].tobytes()).decode()

    def yesillik(a):
        c = a.representative_point()
        k = [(0, 0), (8, 0), (-8, 0), (0, 8), (0, -8)]
        sinir = lambda v, u: min(max(round(v / ADIM), 0), u - 1)
        r = G["renk"]
        return float(np.mean([r[sinir(c.y + q - G["y0"], r.shape[0]), sinir(c.x + p - G["x0"], r.shape[1]), 3] for p, q in k])) / 255

    avlu, duvar, kapilar = [], [], []
    if binalar:
        dolu = union_all([kaldirim, meydan, refuj_cim, tas.buffer(0.2), yaya, alanlar["yesil"], alanlar["saha"], alanlar["toprak"], su], grid_size=0.01)
        avlu, duvar, kapilar = avlular([(p, oz) for oz, p in binalar], genis.difference(dolu), yesillik)
    avlu = [k for k in avlu if not k[0].is_empty]
    bos = np.zeros(boy, "uint8")
    avlu_tur, avlu_ton = ciz([(g, k) for g, k, _ in avlu]), ciz([(g, k) for g, _, k in avlu])
    parke = ciz([(y.kal.buffer(2), y.parke * 50) for y, _ in sorted(yol, key=lambda k: k[0].parke == SERITLI)])
    ara_yol = asfalt.buffer(4).buffer(-4).difference(asfalt).difference(bina)  # iki yol arası: kılavuz çizgisi olmaz
    parke[ciz([(ara_yol.buffer(-0.7).buffer(1.7), 1)] + [(g.buffer(1), 1) for g, *_ in refuj]) > 0] = KILIT * 50
    y3 = np.dstack([np.where(yuzey_tur > 0, yuzey_tur, avlu_tur) * 25, np.where(yuzey_tur > 0, yuzey_ton, avlu_ton), parke])
    resim = np.vstack([np.dstack([y1, bos]), y3, np.hstack([y2, y4])])
    Image.fromarray(resim).save(m.KLASOR / f"{ad}.webp", lossless=True, quality=70, method=4)

    duvar = [k for d in duvar if x0 * 20 <= d[0] + d[2] < (x0 + KARE) * 20 and y0 * 20 <= d[1] + d[3] < (y0 + KARE) * 20 for k in d]
    kapi = [round(v) for p, a in kapilar if alan.contains(p) for v in (p.x * 10, p.y * 10, math.degrees(a) * 10)]
    yol_json = m.KLASOR / f"{ad}.json"
    veri = json.loads(yol_json.read_text()) if yol_json.exists() else {"bina": [], "agac": []}
    veri.update(cizgi=cizgiler(alan) + mezarlar(tasli, x0, y0), duvar=duvar + kareye_dusen(G["meydan_duvar"], alan), kapi=kapi, zemin=zemin,
                bordur=kareye_dusen(G["bordur"] + [b for _, c, _, var in refuj if var for h in parcala(c) for b in kirik(h.exterior.coords, 2, 2)], alan), cali=kareye_dusen(G["cali"], alan),
                **{ad_: [[round(v * 10) for q in k.exterior.coords[:-1] for v in q] for k in parcala(c.intersection(alan)) if k.geom_type == "Polygon" and k.area > 8]
                   for ad_, c in (("refuj", refuj_cim), ("refuj_beton", yalniz_alan(refuj_beton, ince)))})
    if not veri["refuj_beton"]:
        del veri["refuj_beton"]
    yol_json.write_text(json.dumps(veri, separators=(",", ":")))
    return ad, len(avlu), len(duvar) // 6, len(veri["cizgi"]) // 6


def hazirla():
    x0, y0 = metre((m.BATI, m.GUNEY))
    x1, y1 = metre((m.DOGU, m.KUZEY))
    kareler = [f"{i}_{j}" for i in range(math.floor(x0 / KARE), math.ceil(x1 / KARE)) for j in range(math.floor(y0 / KARE), math.ceil(y1 / KARE))]
    surum = json.loads((VERI / "bilgi.json").read_text())["surum"]
    al = lambda tema, tur: [(s["tur"], s["subtype"], m.yerel(shape(json.loads(s["geo"]))))
                            for s in sorgu(surum, tema, tur, "class as tur, subtype")]
    segment = al("transportation", "segment")
    kullanim = al("base", "land_use") + al("base", "land")
    altyapi = al("base", "infrastructure")
    def parke(t, k):  # belediye döşemeyi mahalle mahalle yapar; hangisinin nerede olduğu temsilidir
        if t in ("primary", "secondary", "trunk"):
            return SERITLI
        x, y = k[len(k) // 2, :2]
        return zar(math.floor(x / 420), math.floor(y / 420), "parke").choice((KILIT, KILIT, KARO, KIRMIZI))

    yollar = [(t, k) for t, _, k in m.yollar(surum) if len(k) > 1]
    # Tek yönlü yollar: haritada geriye gidişi yasak olanlar
    tekler = [m.yerel(shape(json.loads(s["geo"]))) for s in sorgu(surum, "transportation", "segment", "cast(access_restrictions as varchar) as yasak")
              if "denied" in (s["yasak"] or "") and "backward" in s["yasak"]]
    tek_agaci = STRtree(tekler)

    def tek(k):
        g = LineString(k[:, :2])
        p = g.interpolate(0.5, normalized=True)
        for i in tek_agaci.query(p.buffer(3), predicate="intersects"):
            if abs(math.sin(yon(tekler[i], tekler[i].project(p)) - yon(g, g.length / 2))) < 0.3:
                return True
        return False

    with Pool() as havuz:
        seritler = havuz.map(seritleri, [k for _, k in yollar], chunksize=100)
    G["yol"] = Katman([(SimpleNamespace(tur=t, parke=parke(t, k), en=2 * float(np.median(k[:, 2])), asf=a, kal=b,
                                        w=k[:, 2], d=np.r_[0, np.cumsum(np.hypot(*np.diff(k[:, :2], axis=0).T))], tek=tek(k)), LineString(k[:, :2]))
                       for (t, k), (a, b) in zip(yollar, seritler)])
    yol = Path(__file__).resolve().parent / "yuzey.json.gz"
    G["yuzey"] = json.loads(gzip.decompress(yol.read_bytes())) if yol.exists() else {}
    elle = json.loads((Path(__file__).resolve().parent / "duzeltmeler.json").read_text(encoding="utf-8"))["guncel_zemin"]
    G["guncel"] = [(k["tur"], m.yerel(Polygon(k["halka"]))) for k in elle]
    G["ray"] = Katman([(t, g) for t, alt, g in segment if alt == "rail"])
    G["gecit"] = Katman([(t, g) for t, _, g in altyapi if t == "crossing" and g.geom_type == "Point"])
    tur = {"yesil": ("grass", "park", "garden", "cemetery", "wood", "forest", "orchard", "vineyard"), "saha": ("pitch",), "mezar": ("cemetery",),
           "tas": ("pedestrian", "plaza", "school", "commercial", "playground")}
    G["alan"] = Katman(
        [(ad, g) for ad, k in tur.items() for t, _, g in kullanim if t in k and "Polygon" in g.geom_type]
        + [("tas", g) for t, _, g in altyapi if t == "parking" and "Polygon" in g.geom_type]
        + [("yaya", g.buffer(1.3)) for t, _, g in segment if t in ("footway", "steps")]
        + [("toprak", g.buffer(1.6 if t == "track" else 0.8)) for t, _, g in segment if t in ("track", "path")]
        + [("su", g if "Polygon" in g.geom_type else g.buffer(SU[t])) for t, _, g in al("base", "water")
           if "Polygon" in g.geom_type or ("Line" in g.geom_type and t in SU)])
    G["cim"] = Katman([(t, g) for t, _, g in kullanim if t in ("grass", "garden", "flowerbed") and "Polygon" in g.geom_type and g.area < 3000])
    isaret, serit, yolu = kavsaklar()
    G.update(kavsak=isaret, gecitler=STRtree(serit), gecit_yolu=yolu, gecit_yolu_agaci=STRtree(yolu))
    G["cicek_yeri"] = Katman([(None, yan(g.interpolate(d), yon(g, d), t * (float(np.interp(d, y.d, y.w)) + 1.6)))
                              for y, g in G["yol"].liste if y.tur in ("primary", "secondary", "trunk") for d in np.arange(20, g.length - 10, 44) for t in (-1, 1)])
    # Meydanların elle çizilmiş planı
    meydanlar = json.loads((Path(__file__).resolve().parent / "meydanlar.json").read_text(encoding="utf-8"))
    plan = meydanlar["meydan"]
    G["guncel"] += [("yol", Polygon(h)) for h in meydanlar.get("yeni_yol", ())]
    G["ince_refuj"] = unary_union([Polygon(h) for h in meydanlar.get("ince_refuj", ())])
    G["serit_bolge"] = unary_union([Polygon(h) for h in meydanlar.get("serit_bolge", ())])
    G["elle_cizgi"] = meydanlar.get("cizgi", [])
    G["beton_refuj"] = unary_union([Polygon(h) for h in meydanlar.get("beton_refuj", ())])
    G["meydan_sinir"] = [Polygon(p["sinir"]) for p in plan if p["sinir"]]
    G["meydan_tas"] = [p.get("tas", "tas1") for p in plan if p["sinir"]]
    G["meydan_alan"] = unary_union(G["meydan_sinir"])
    G["meydan"] = [(t, Polygon(h)) for p in plan for t, h in p["alan"]]
    G["bordur"] = [k for t, g in G["meydan"] if t == "cim" for k in kirik(g.exterior.coords, 2, 2)]
    G["bordur"] += [k for p in plan for h in p.get("oturma", ()) for k in kirik(h, 5, 5)]
    G["cali"] = [k for p in plan for h in p["cali"] for k in kirik(h, 9, 8)]
    G["meydan_duvar"] = [k for p in plan for h in p.get("duvar", ()) for k in kirik(h, 9, 0)]
    binalar = []
    for f in json.loads((VERI / "binalar.geojson").read_text(encoding="utf-8"))["features"]:
        if f["properties"].get("ic"):  # alt katların üstündeki kule
            continue
        g = shape(f["geometry"])
        for k in getattr(g, "geoms", [g]):
            p = m.yerel(Polygon(k.exterior))
            if p.is_valid and p.area > 1:
                binalar.append((f["properties"], p))
    G["bina"] = Katman(binalar)

    # Bütün şehrin arazi ağı: yükseklik, çatı ve yol karışmamış toprak rengi, bitki örtüsü
    x0, y0 = (math.floor(v / KARE) * KARE - ADIM for v in (x0, y0))
    nx, ny = (math.ceil(v / KARE) * KARE for v in (x1, y1))
    x, y = np.meshgrid(np.arange(x0, nx + 2 * ADIM, ADIM), np.arange(y0, ny + 2 * ADIM, ADIM))
    ny, nx = x.shape
    G.update(x0=x0, y0=y0, yuk=np.round(rakimlar(x, y) * 10).astype("<i2"))

    def ornekle(g):
        k = izdusum("EPSG:4326", g.crs, (O[0] + x / KX).ravel(), (O[1] + y / KY).ravel())
        a, b = ~g.donusum * (np.array(k[0]), np.array(k[1]))
        return [map_coordinates(v.astype("float32"), (b - 0.5, a - 0.5), order=1, mode="nearest").reshape(ny, nx) for v in g.v]

    renk = ornekle(m.uydu(surum[:4]))
    kirmizi, yakin = ornekle(m.uydu(surum[:4], "red", 3))[0], ornekle(m.uydu(surum[:4], "nir", 3))[0]
    ndvi = (yakin - kirmizi) / np.maximum(yakin + kirmizi, 1)
    t = from_origin(x0 - ADIM / 2, y0 + (ny - 0.5) * ADIM, 2, 2)
    ortu = rasterize([p.buffer(2) for _, p in binalar], (ny * ADIM // 2, nx * ADIM // 2), transform=t)
    ortu = ortu.reshape(ny, ADIM // 2, nx, ADIM // 2).mean((1, 3))[::-1]
    w = np.clip(1 - gaussian_filter(ortu, 0.7) * 1.6, 0.002, 1) ** 2
    s = 1.6
    toprak = [gaussian_filter(b * w, s) / gaussian_filter(w, s) for b in renk]
    G["renk"] = np.clip(np.stack([*toprak, ndvi * 255], -1), 0, 255).round().astype("uint8")
    print("yeşillik ortanca/üst:", np.percentile(ndvi, [50, 90]).round(2))
    return kareler


def main():
    t = time.time()
    kareler = hazirla()
    print(f"hazırlık {time.time() - t:.0f} sn", flush=True)
    if len(sys.argv) > 1:  # yalnızca verilen kareler
        kareler = [k for k in kareler if k in sys.argv[1:]]
    kareler.sort(key=lambda k: math.hypot(*(int(v) for v in k.split("_"))))  # önce merkez
    say = np.zeros(3, int)
    with Pool() as havuz:
        for k, (ad, *n) in enumerate(havuz.imap_unordered(uret, kareler), 1):
            say += n
            if k % 40 == 0:
                print(k, "/", len(kareler), flush=True)
    boy = lambda u: f"{sum(e.stat().st_size for e in m.KLASOR.glob(u)) / 1e6:.1f} MB"
    print(len(kareler), "kare; avlu, duvar, çizgi:", say, "; webp", boy("*.webp"), "json", boy("*.json"))


if __name__ == "__main__":
    main()

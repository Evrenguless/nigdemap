"""Sokak ayrıntıları: dükkân tabelaları, lambalar, trafik ışıkları, banklar, çöp kutuları, park etmiş arabalar,
sıra ağaçlar, kafe masaları ve park çizgileri.

Gerçek olanlar: tabelalardaki işletme adları ve yaklaşık yerleri (Overture Maps) ile trafik ışıklarının yeri (OpenStreetMap).
Temsilî olanlar: lamba, bank, çöp kutusu, araba, sıra ağaç, tente, masa ve park çizgileri. Açık veride Niğde için kayıtları yok; ölçülmüş yolların kenarına,
parklara ve meydanlara kuralla dizilir. Otobüs durağı kaydı da yok; uydurulmaz.

sehir_zemin.py'den sonra çalıştırılır (~1 dk). docs/veri/sokak/x_y.json yazar:
  e: [x, y (dm), açı (0,1 derece), tür]...   tür: docs/sokak.js ile aynı sırada
  t: [[x, y (dm), cephenin dışa bakan yönü (0,1 derece), en (dm), alt kenarın rakımı (dm), renk, ad, tente var mı]...]
  c: park çizgileri, x_y.json'daki cizgi ile aynı düzende
docs/veri/kare/x_y.json'a sira ekler: kaldırıma dizilen ağaçlar, agac ile aynı düzende [x, y, boy (dm)]...
"""
import json
import math
import random
import re
import unicodedata
from collections import Counter, defaultdict

import numpy as np
from shapely import STRtree, unary_union
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.geometry.polygon import orient

import sehir_detay as m
from anit_modelle import VERI, metre, rakim
from sehir_detay import KARE
from veri_indir import sorgu

LAMBA, KISA_LAMBA, BANK, COP, ISIK, SEDAN, KASA, MINIBUS, KAPI, MASA, CUKUR, CIFT_LAMBA, SAKSI, GOLGELIK, BEYAZ, ANIT, MOTIF, SEHITLER, YUVARLAK, BAYRAK, CAM, KEMER, GRI_LAMBA, KAVIS, KAYA, CALI, HEYKEL, HILAL, CIT = range(29)  # KAPI'ları sehir_zemin.py yazar
REFUJ_AGACI = 99
MEYDAN = {"bank": BANK, "lamba": KISA_LAMBA, "cop": COP, "saksi": SAKSI, "golgelik": GOLGELIK, "kameriye": GOLGELIK, "beyaz": BEYAZ, "anit": ANIT, "motif": MOTIF, "sehitler": SEHITLER, "yuvarlak": YUVARLAK, "bayrak": BAYRAK, "cam": CAM, "kemer": KEMER, "sedan": SEDAN, "kasa": KASA, "minibus": MINIBUS, "gri": GRI_LAMBA, "kavis": KAVIS, "kaya": KAYA, "cali": CALI, "heykel": HEYKEL, "hilal": HILAL, "cit": CIT}
ANA = ("motorway", "trunk", "primary", "secondary", "tertiary")
MAHALLE = ("residential", "living_street", "unclassified")
KAT = 3.2
GUVEN = 0.55  # Overture'ın güven puanı bunun altındaysa işletme kapanmış ya da yanlış olabilir
# Tabela rengi (docs/sokak.js RENK): 0 mavi, 1 kırmızı, 2 yeşil, 3 siyah, 4 turuncu, 5 beyaz, 6 bordo, 7 lacivert, 8 eczane
YEMEK = "restaurant casual_eatery cafe coffee_shop fast_food_restaurant food_and_beverage_store convenience_store non_alcoholic_beverage_venue superstore food_and_drink"
DUKKAN = """hardware_home_and_garden_store fashion_and_apparel_store automotive_service electronics_store shopping auto_dealer
 personal_or_beauty_service flowers_and_gifts_store books_music_and_video_store department_store printing_service vehicle_parts_store
 second_hand_store personal_care_and_beauty_store animal_and_pet_store sporting_goods_store specialty_store shipping_or_delivery_service
 rental_service laundry_service arts_crafts_and_hobby_store warehouse_club_store technical_service pharmacy_and_drug_store
 bank_or_credit_union shopping_mall wholesaler vehicle_dealer agricultural_service arcade animal_or_pet_service""" + " " + YEMEK
OFIS = """real_estate_service travel_service financial_service professional_service attorney_or_law_firm legal_service dental_clinic design_service
 building_or_construction_service media_service specialty_school gym hotel physical_medicine_and_rehabilitation corporate_or_business_office"""
YAZIM = dict(k.split(":") for k in """NİGDE:NİĞDE SUBESİ:ŞUBESİ SURUCU:SÜRÜCÜ KEBAPÇİ:KEBAPÇI KEBAPCİ:KEBAPÇI SARAYİ:SARAYI DUNYASİ:DÜNYASI DÜNYASİ:DÜNYASI
 İLETİSİM:İLETİŞİM İLETISIM:İLETİŞİM TATLİCİ:TATLICI AYDİNLATMA:AYDINLATMA KİRTASİYE:KIRTASİYE MOBILYA:MOBİLYA ELEKTRONIK:ELEKTRONİK KUAFOR:KUAFÖR BERBERI:BERBERİ
 FİRİNİ:FIRINI FİRİN:FIRIN MAMULLERI:MAMULLERİ LOKANTASİ:LOKANTASI BANKASİ:BANKASI GİDA:GIDA YAPİ:YAPI İNSAAT:İNŞAAT
 MAGAZASİ:MAĞAZASI MAĞAZASİ:MAĞAZASI PASTANESI:PASTANESİ GOZLUK:GÖZLÜK DİS:DİŞ KLİNİGİ:KLİNİĞİ KLİNİĞI:KLİNİĞİ SİGORTACİLİK:SİGORTACILIK CİCEK:ÇİÇEK CİCEKÇİLİK:ÇİÇEKÇİLİK
 CİCEKCİLİK:ÇİÇEKÇİLİK GAYRIMENKUL:GAYRİMENKUL HEDİYELIK:HEDİYELİK KASABİ:KASABI BALİKCİ:BALIKÇI URUNLERİ:ÜRÜNLERİ ÜRÜNLERI:ÜRÜNLERİ""".split())
OTURMALI = {"restaurant", "casual_eatery", "cafe", "coffee_shop", "fast_food_restaurant", "non_alcoholic_beverage_venue"}
DUKKAN, OFIS, YEMEK = (set(k.split()) for k in (DUKKAN, OFIS, YEMEK))


def renk(ad, tur, rnd):
    if tur == "pharmacy_and_drug_store" or re.search("eczane", ad, re.I):
        return 8
    if tur in YEMEK:
        return rnd.choice((1, 1, 4, 6, 3, 2))
    if tur in ("real_estate_service", "bank_or_credit_union", "financial_service"):
        return rnd.choice((0, 7, 2, 1))
    return rnd.choice((0, 1, 2, 3, 4, 5, 5, 6, 7))


def parcala(g):
    return getattr(g, "geoms", [g])


def temizle(ad):
    ad = "".join(c for c in ad if unicodedata.category(c)[0] in "LNPZ" or c in "+&")
    ad = re.sub(r"^[\W_]+", "", re.split(r"\s[-|–•/]\s|[|(]", ad)[0]).strip(" .,-/")
    kisa = re.sub(r"\s+(niğde|nigde|bor)( şubesi| merkez)?$", "", ad, flags=re.I)
    ad = " ".join((kisa if len(kisa) > 3 else ad).split())
    ad = ad.replace("i", "İ").replace("ı", "I").upper()
    for y, d in YAZIM.items():  # kayıtların çoğu Türkçe harfsiz girilmiş; yalnızca genel sözcükler düzeltilir
        ad = re.sub(rf"\b{y}\b", d, ad)
    while len(ad) > 30 and " " in ad:
        ad = ad.rsplit(" ", 1)[0]
    return ad[:30]


class Yol:
    def __init__(self, tur, k):
        self.tur, self.k, self.hat = tur, k, LineString(k[:, :2])
        self.d = np.r_[0, np.cumsum(np.hypot(*np.diff(k[:, :2], axis=0).T))]

    def yer(self, d):
        """Noktası, yönü, asfaltın ve kaldırımın yarı eni."""
        x, y, a, b = (np.interp(d, self.d, self.k[:, i]) for i in range(4))
        p, q = (self.hat.interpolate(min(max(d + e, 0), self.hat.length)) for e in (-1, 1))
        return x, y, math.atan2(q.y - p.y, q.x - p.x), a, b


def main():
    surum = json.loads((VERI / "bilgi.json").read_text())["surum"]
    yollar = [Yol(t, k) for t, _, k in m.yollar(surum) if len(k) > 1]
    agac = STRtree([y.hat for y in yollar])
    binalar = []
    for f in json.loads((VERI / "binalar.geojson").read_text(encoding="utf-8"))["features"]:
        if f["properties"].get("ic"):
            continue
        g = shape(f["geometry"])
        for k in parcala(g):
            p = Polygon([metre(q) for q in k.exterior.coords[:-1]])
            if p.is_valid and p.area > 12:
                binalar.append((f["properties"], orient(p)))
    bina_agaci = STRtree([p for _, p in binalar])
    kareler = defaultdict(lambda: {"e": [], "t": [], "c": []})
    kare = lambda x, y: kareler[f"{math.floor(x / KARE)}_{math.floor(y / KARE)}"]
    say, dolu = Counter(), defaultdict(list)
    kareler_eski = {f: json.loads(f.read_text()) for f in (VERI / "kare").glob("*.json")}
    engel = [(v["agac"][i] / 10, v["agac"][i + 1] / 10) for v in kareler_eski.values() for i in range(0, len(v["agac"]), 3)]
    engel += [(v["kapi"][i] / 10, v["kapi"][i + 1] / 10) for v in kareler_eski.values() for i in range(0, len(v.get("kapi", ())), 3)]
    engel_agaci, sira = STRtree([Point(p) for p in engel]), defaultdict(list)

    def yolda(p, pay, haric=None):
        for i in agac.query(p.buffer(14)):
            y = yollar[i]
            if y is haric:
                continue
            d = y.hat.project(p)
            if y.hat.distance(p) < np.interp(d, y.d, y.k[:, 2]) + pay:
                return True
        return False

    def koy(x, y, a, tur, ara, haric=None, pay=0.25, r=0.4):
        """Yolun ya da binanın içine, aynı türden birinin ara metre yakınına koymaz."""
        p, h = Point(x, y), (int(x // 40), int(y // 40))
        sinif = SEDAN if SEDAN <= tur <= MINIBUS else LAMBA if tur in (KISA_LAMBA, MOTIF, GRI_LAMBA) else tur
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                if any(s == sinif and math.hypot(x - u, y - v) < ara for u, v, s in dolu[h[0] + i, h[1] + j]):
                    return False
        if len(bina_agaci.query(p.buffer(r), predicate="intersects")) or yolda(p, pay, haric):
            return False
        dolu[h].append((x, y, sinif))
        kare(x, y)["e"].extend((round(x * 10), round(y * 10), round(math.degrees(a) * 10) % 3600, tur))
        say[tur] += 1
        return True

    yan = lambda x, y, a, e: (x - math.sin(a) * e, y + math.cos(a) * e)

    # Elle çizilmiş meydanlar (meydanlar.json)
    meydanlar = [k for k in json.loads((m.Path(__file__).resolve().parent / "meydanlar.json").read_text(encoding="utf-8"))["meydan"]]
    yeni_yol = [m.yerel(Polygon(k["halka"])) for k in json.loads((m.Path(__file__).resolve().parent / "duzeltmeler.json").read_text(encoding="utf-8"))["guncel_zemin"] if k["tur"] == "yol"]
    meydan_alan = STRtree([Polygon(k["sinir"]) for k in meydanlar if k["sinir"]] + yeni_yol)  # yeni açılan asfalta da lamba ve ağaç dizilmez
    meydanda = lambda x, y: len(meydan_alan.query(Point(x, y), predicate="within")) > 0
    for k in meydanlar:  # kaldırıma boyanmış bisiklet yolu: [x, y, açı°, boy, en (m), tür]; tür 9 kırmızı, 10 mavi, 11 sarı
        for x, y, a, boy, en, tur in k.get("boya", ()):
            kare(x, y)["c"].extend((round(x * 10), round(y * 10), round(a * 10), round(boy * 10), round(en * 10), tur))
    for k in meydanlar:
        for x, y, a, tur in k["esya"]:
            tur = MEYDAN[tur]
            dolu[int(x // 40), int(y // 40)].append((x, y, LAMBA if tur in (KISA_LAMBA, MOTIF, GRI_LAMBA) else tur))
            kare(x, y)["e"].extend((round(x * 10), round(y * 10), round(a * 10) % 3600, tur))
            say[tur] += 1
        for x, y, h in k["agac"]:
            sira[f"{math.floor(x / KARE)}_{math.floor(y / KARE)}"] += [round(x * 10), round(y * 10), round(h * 10)]

    # Çimli orta refüjler ve göbekler
    refuj = [Polygon(np.array(h).reshape(-1, 2) / 10) for v in kareler_eski.values() for h in v.get("refuj", ()) if len(h) > 5]
    refuj = [p for p in refuj if p.is_valid]
    refuj_agaci = STRtree(refuj)

    beton_refuj = unary_union([Polygon(np.array(h).reshape(-1, 2) / 10).buffer(0) for v in kareler_eski.values() for h in v.get("refuj_beton", ())]).buffer(1)
    plan = json.loads((m.Path(__file__).resolve().parent / "meydanlar.json").read_text(encoding="utf-8"))
    beton_refuj = unary_union([beton_refuj, *(Polygon(h).buffer(1) for h in plan.get("yeni_yol", ()))])  # asfaltlanan eski refüj de boş kalır
    betonda = lambda p: beton_refuj.contains(Point(p))  # dar beton refüje ağaç ve direk dikilmez

    def refuj_ortasi(x, y, a, w, t):
        """Yolun t yanındaki refüjün ortası ve eni; refüj yoksa None."""
        kesit = LineString([yan(x, y, a, t * (w + 0.2)), yan(x, y, a, t * (w + 15))])
        for i in refuj_agaci.query(kesit, predicate="intersects"):
            h = refuj[i].intersection(kesit)
            if h.geom_type == "LineString" and h.length > 1.1 and h.distance(Point(kesit.coords[0])) < 1.6:
                return (*h.interpolate(0.5, normalized=True).coords[0], h.length)
        return None


    # Trafik ışıkları: yolun iki yanında, gelen araca dönük
    altyapi = sorgu(surum, "base", "infrastructure", "class as tur, subtype")
    for s in altyapi:
        if s["tur"] == "traffic_signals":
            p = m.yerel(shape(json.loads(s["geo"])))
            y = yollar[agac.query_nearest(p)[0]]
            x0, y0, a, _, w = y.yer(y.hat.project(p))
            for b in (a, a + math.pi):
                any(koy(*yan(x0 - g * math.cos(b), y0 - g * math.sin(b), b, -w - e), b + math.pi, ISIK, 3, None, 0.1, 0.2)
                    for g in (0, 4, 8, 12, 16) for e in (0.3, 0.8, 1.5, 2.5, 3.5))

    # Lambalar ve arabalar
    cephe = json.loads((m.Path(__file__).resolve().parent / "cepheler.json").read_text(encoding="utf-8"))
    motif, gri, cam_yeri = (unary_union([Polygon(k) for k in cephe[ad]]) for ad in ("motif_lamba", "gri_lamba", "cam_refuj"))
    for y in yollar:
        L, rnd = y.hat.length, random.Random(repr((round(y.k[0, 0]), round(y.k[0, 1]), round(y.hat.length))))
        if y.tur in ("service", "unknown") or L < 12:
            continue
        ana, yaya = y.tur in ANA, y.tur == "pedestrian"
        adim, s = (30, 1) if ana else (18, 1) if yaya else (34, rnd.choice((-1, 1)))
        for i, d in enumerate(np.arange(min(8, L / 2), L, adim)):
            x, z, a, w, k = y.yer(d)
            if not ana and not yaya and not len(bina_agaci.query(Point(x, z).buffer(35))):
                continue
            t = s * (-1) ** i if ana and w > 4.5 else s
            orta = next((o for o in (refuj_ortasi(x, z, a, w, k) for k in (-1, 1)) if o), None) if ana else None
            motifli = ana and motif.contains(Point(x, z))  # sokak görüntülerinde görülen kıvrık lambalar
            kavisli = ana and gri.contains(Point(x, z))  # Bor Yolu: refüjde değil, iki kaldırımda
            if orta and not kavisli:  # iki kollu direk refüjün ortasına
                koy(orta[0], orta[1], a + math.pi / 2, MOTIF if motifli else CIFT_LAMBA, 21, y, 0.2, 0.3)
                continue
            if meydanda(x, z):
                continue
            if ana and betonda(yan(x, z, a, t * (w + 0.55))):
                t = -t
            koy(*yan(x, z, a, t * (max(w + 0.55, k - 0.6) if not yaya else w - 0.4)), a - t * math.pi / 2, GRI_LAMBA if kavisli else MOTIF if motifli else LAMBA if ana else KISA_LAMBA, adim * 0.6, y)
        if yaya:
            for i, d in enumerate(np.arange(9, L - 5, 21)):
                x, z, a, w, k = y.yer(d)
                t = (-1) ** i
                koy(*yan(x, z, a, t * max(w - 1.1, 0.8)), a - t * math.pi / 2, BANK, 6, y)
        if y.tur in MAHALLE + ("tertiary",):
            s = rnd.choice((-1, 1))
            for d in np.arange(10 + rnd.random() * 5, L - 10, 6.1):
                for t in (s, -s):
                    r = rnd.random()
                    if r > (0.42 if t == s else 0.10):
                        continue
                    x, z, a, w, _ = y.yer(d)
                    if w < 2.9 or (t != s and w < 3.8):
                        continue
                    yakin = len(bina_agaci.query(Point(x, z).buffer(28)))
                    if r * 14 > yakin * (0.42 if t == s else 0.10) * 2:  # seyrek yerleşimde az araba
                        continue
                    x, z = yan(x, z, a, t * (w - 1.0))
                    if meydanda(x, z) or refuj_ortasi(*y.yer(d)[:4], t):
                        continue
                    koy(x, z, a + (math.pi if t > 0 else 0), rnd.choice((SEDAN, SEDAN, KASA, KASA, MINIBUS)), 4.9, y, 1.2, 1.1)

            if y.tur == "tertiary" and L > 40:  # park yerlerinin çizgisi
                for d in np.arange(10, L - 12, 6.1):
                    x, z, a, w, _ = y.yer(d)
                    p = yan(x, z, a, s * (w - 1.1))
                    if w < 3.9 or meydanda(*p) or yolda(Point(p), 2.5, y):
                        continue
                    for (u, v), aci, l in ((yan(x - 3.05 * math.cos(a), z - 3.05 * math.sin(a), a, s * (w - 1.15)), a + math.pi / 2, 20),
                                           (yan(x, z, a, s * (w - 2.15)), a, 61)):
                        kare(u, v)["c"].extend((round(u * 10), round(v * 10), round(math.degrees(aci) * 10), l, 1, 0))
                    say["park yeri"] += 1

    # Refüj ağaçları tek sıra; dar refüjde alçak
    for y in yollar:
        if y.tur not in ANA:
            continue
        rnd = random.Random(repr((round(y.k[0, 0]), round(y.k[0, 1]), "refüj")))
        boy = rnd.uniform(38, 58)
        for d in np.arange(4, y.hat.length - 3, 4):
            x, z, a, w, _ = y.yer(d)
            for t in (-1, 1):
                o = refuj_ortasi(x, z, a, w, t)
                if not o or o[2] < 1.3 or meydanda(o[0], o[1]) or len(engel_agaci.query(Point(o[:2]).buffer(3), predicate="intersects")):
                    continue
                h = int(o[0] // 40), int(o[1] // 40)
                yakin = [(math.hypot(o[0] - u, o[1] - v), s) for i in (-1, 0, 1) for j in (-1, 0, 1) for u, v, s in dolu[h[0] + i, h[1] + j]]
                if any(e < (9 if s == REFUJ_AGACI else 3 if s in (CIFT_LAMBA, LAMBA, ISIK) else 6 if s == ANIT else 9 if s == SEHITLER else 0) for e, s in yakin) or yolda(Point(o[:2]), 0.3, y):
                    continue
                dolu[h].append((o[0], o[1], REFUJ_AGACI))
                sira[f"{math.floor(o[0] / KARE)}_{math.floor(o[1] / KARE)}"] += [round(o[0] * 10), round(o[1] * 10), round(min(boy, 30 + 12 * o[2]) * rnd.uniform(0.85, 1.15))]
                say["refüj ağacı"] += 1

    # Kaldırım yeterince genişse sıra ağaçlar; uydu haritasındaki gerçek ağaçların, kapıların ve lambaların önüne konmaz
    for y in yollar:
        L, rnd = y.hat.length, random.Random(repr((round(y.k[0, 0]), round(y.k[0, 1]), "ağaç")))
        if y.tur not in ANA + MAHALLE or y.tur in ("motorway", "trunk") or L < 25 or rnd.random() > (0.55 if y.tur in ANA else 0.22):
            continue
        ara, boy = rnd.choice((7, 8, 9)), rnd.uniform(40, 62)
        for t in (-1, 1):
            for d in np.arange(9, L - 9, ara):
                x, z, a, w, k = y.yer(d)
                if k - w < 1.7 or rnd.random() < 0.12 or len(bina_agaci.query(Point(x, z).buffer(30))) < 2:
                    continue
                if refuj_ortasi(x, z, a, w, t):
                    continue
                x, z = yan(x, z, a, t * (w + 0.85))
                if meydanda(x, z) or betonda((x, z)) or len(refuj_agaci.query(Point(x, z).buffer(0.8), predicate="intersects")):
                    continue
                if len(engel_agaci.query(Point(x, z).buffer(3.2), predicate="intersects")):
                    continue
                if any(s in (LAMBA, ISIK) and math.hypot(x - u, z - v) < 2.5 for i in (-1, 0, 1) for j in (-1, 0, 1)
                       for u, v, s in dolu[int(x // 40) + i, int(z // 40) + j]):
                    continue
                if koy(x, z, a, CUKUR, 6.5, y, 1.0, 2.1):
                    sira[f"{math.floor(x / KARE)}_{math.floor(z / KARE)}"] += [round(x * 10), round(z * 10), round(boy * rnd.uniform(0.85, 1.15))]

    # Parklar ve meydanlar
    kullanim = sorgu(surum, "base", "land_use", "class as tur, subtype")
    patika = [m.yerel(shape(json.loads(s["geo"]))) for s in sorgu(surum, "transportation", "segment", "class as tur, subtype") if s["tur"] == "footway"]
    patika_agaci = STRtree(patika)
    for s in kullanim:
        g = m.yerel(shape(json.loads(s["geo"])))
        if s["tur"] not in ("park", "pedestrian", "plaza") or "Polygon" not in g.geom_type:
            continue
        for p in parcala(g):
            if not 250 < p.area < 60000 or not p.is_valid:
                continue
            hatlar = [(c, 1.7) for i in patika_agaci.query(p, predicate="intersects") for c in parcala(patika[i].intersection(p)) if c.geom_type == "LineString" and c.length > 15]
            if not hatlar or s["tur"] != "park":
                hatlar += [(LineString(c.exterior.coords), 0) for c in parcala(p.buffer(-3)) if not c.is_empty]
            for h, e in hatlar:
                for i, d in enumerate(np.arange(5, h.length - 3, 11)):
                    a, b = h.interpolate(d - 0.5), h.interpolate(d + 0.5)
                    aci = math.atan2(b.y - a.y, b.x - a.x)
                    t = (-1) ** (i // 2)
                    x, z = yan(a.x, a.y, aci, e * t)
                    yon = aci - t * math.pi / 2 if e else math.atan2(p.centroid.y - z, p.centroid.x - x)
                    if i % 2:
                        koy(x, z, yon, KISA_LAMBA, 14)
                    elif koy(x, z, yon, BANK, 8) and i % 4 == 0:
                        koy(*yan(x, z, yon, 1.6), yon, COP, 12)

    # Tabelalar
    d = json.loads((m.Path(__file__).resolve().parent / "duzeltmeler.json").read_text(encoding="utf-8"))
    gizli = {k.lower() for k in d["gizle"]}
    isler = [s for s in sorgu(surum, "places", "place", "names.primary as ad, basic_category as tur, confidence as guven") if s["ad"]]
    yigin = Counter(s["geo"] for s in isler)
    gorulen, serit = set(), defaultdict(list)
    for s in sorted(isler, key=lambda s: (-s["guven"], s["ad"])):
        if s["tur"] not in DUKKAN | OFIS or s["guven"] < GUVEN or yigin[s["geo"]] >= 4 or s["ad"].lower() in gizli:
            continue
        ad = temizle(s["ad"])
        x, z = metre(json.loads(s["geo"])["coordinates"])
        if len(ad) < 3 or ad in ("NİĞDE", "BOR") or re.search(r"APARTMAN|SİTESİ|KONUTLARI|\bAPT\b", ad) or (ad, round(x / 150), round(z / 150)) in gorulen:
            continue
        p, boy = Point(x, z), min(max(len(ad) * 0.27 + 0.9, 2.6), 6.2)
        adaylar = []
        for i in bina_agaci.query(p.buffer(18), predicate="intersects"):
            oz, b = binalar[i]
            if oz.get("m") or (b.area < 35 and oz.get("e") != 2):
                continue
            kat = max(1, round(oz["h"] / KAT))
            h = list(b.exterior.coords)
            for j, (u, v) in enumerate(zip(h, h[1:])):
                en = math.dist(u, v)
                if en < 3:
                    continue
                n = ((v[1] - u[1]) / en, (u[0] - v[0]) / en)
                orta = Point((u[0] + v[0]) / 2 + n[0] * 5, (u[1] + v[1]) / 2 + n[1] * 5)
                yk = agac.query_nearest(orta)[0]
                q = yollar[yk].hat.interpolate(yollar[yk].hat.project(orta))
                yn = (q.x - (u[0] + v[0]) / 2, q.y - (u[1] + v[1]) / 2)
                uz = math.hypot(*yn)
                if uz > 24 or (yn[0] * n[0] + yn[1] * n[1]) < 0.6 * uz:  # yola bakmayan yan ve arka cephe
                    continue
                adaylar.append((LineString([u, v]).distance(p) + uz * 0.35, i, j, u, v, en, n, kat, oz["h"]))
        if adaylar and binalar[min(adaylar)[1]][0].get("e") == 2:  # tabelası cepheler.json'da
            say["elle tanımlı binada"] += 1
            continue
        for _, i, j, u, v, en, n, kat, H in sorted(adaylar)[:5]:
            ust = s["tur"] in OFIS and kat >= 3  # emlakçı, avukat, diş hekimi: birinci kat
            w = min(boy, en - 0.4)
            t0 = ((x - u[0]) * (v[0] - u[0]) + (z - u[1]) * (v[1] - u[1])) / en
            yer = None
            for kay in sorted(np.arange(-24, 24.1, 0.6), key=abs):
                t = t0 + kay
                if w / 2 + 0.15 <= t <= en - w / 2 - 0.15 and all(abs(t - a) > (w + b) / 2 + 0.25 for a, b in serit[i, j, ust]):
                    yer = t
                    break
            if yer is None:
                continue
            q = (u[0] + (v[0] - u[0]) * yer / en, u[1] + (v[1] - u[1]) * yer / en)
            if len(bina_agaci.query(Point(q[0] + n[0] * 0.8, q[1] + n[1] * 0.8), predicate="within")):  # bitişik duvar
                continue
            serit[i, j, ust].append((yer, w))
            taban = min(rakim(k) for k in binalar[i][1].exterior.coords)
            kh = H / kat
            alt = max(taban + kh - 0.72, rakim(q) + 2.25) + (kh if ust else 0)
            gorulen.add((ad, round(x / 150), round(z / 150)))
            rnd = random.Random(ad)
            kare(*q)["t"].append([round(q[0] * 10), round(q[1] * 10), round(math.degrees(math.atan2(n[1], n[0])) * 10) % 3600,
                                  round(w * 10), round(alt * 10), renk(ad, s["tur"], rnd), ad])
            on = lambda e, k=0: (q[0] + n[0] * e + (v[0] - u[0]) / en * k, q[1] + n[1] * e + (v[1] - u[1]) / en * k)
            tente = not ust and rnd.random() < (0.75 if s["tur"] in YEMEK else 0.4) and not yolda(Point(on(1.4)), 0.1)
            kare(*q)["t"][-1].append(int(tente))
            say["tente"] += tente
            if s["tur"] in OTURMALI and not ust:
                for k in (0, -2.3, 2.3):
                    if 0.8 < yer + k < en - 0.8 and not yolda(Point(on(2.2, k)), 0.4):
                        koy(*on(1.35, k), math.atan2(n[1], n[0]), MASA, 2.2, None, 0.8, 0.9)
            say["tabela"] += 1
            break
        else:
            say["yeri bulunamayan"] += 1

    for b in json.loads((VERI / "cephe.json").read_text(encoding="utf-8")):
        for s in b["tabela"]:
            h = b["kutle"][s["k"][0]]["h"]
            u, v = h[s["k"][1]], h[(s["k"][1] + 1) % len(h)]
            en = math.dist(u, v)
            e = ((v[0] - u[0]) / en, (v[1] - u[1]) / en)
            q = [u[i] + e[i] * s["s"] + n * s.get("d", 0.04) for i, n in enumerate((e[1], -e[0]))]
            kare(*q)["t"].append([round(q[0] * 10), round(q[1] * 10), round(math.degrees(math.atan2(-e[0], e[1])) * 10) % 3600, round(s["en"] * 10),
                                  b["z"] + round(s["z"] * 10), [s["zr"], s["yr"]], s["ad"], s.get("tente", 0), round(s["boy"] * 10)])
            say["elle tabela"] += 1

    klasor = VERI / "sokak"
    klasor.mkdir(exist_ok=True)
    for f, v in kareler_eski.items():
        v["sira"] = sira.get(f.stem, [])
        for liste in (v["agac"], v["sira"]):  # sokak görüntüsünde çam olan refüjler: boya 1000 eklenir, ağaç koni çizilir
            for i in range(0, len(liste), 3):
                if liste[i + 2] < 1000 and cam_yeri.contains(Point(liste[i] / 10, liste[i + 1] / 10)):
                    liste[i + 2] = 1000 + min(100, max(48, round(liste[i + 2] * 1.35)))
        f.write_text(json.dumps(v, separators=(",", ":")))
        k = kareler.get(f.stem, {"e": [], "t": [], "c": []})
        (klasor / f.name).write_text(json.dumps(k, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    adlar = ("lamba", "kısa lamba", "bank", "çöp kutusu", "trafik ışığı", "sedan", "kasa", "minibüs", "kapı", "masa", "sıra ağaç", "çift lamba", "saksı", "gölgelik", "beyaz gölgelik", "anıt", "motifli lamba", "Şehitler Anıtı", "yuvarlak bank", "bayrak", "çam", "kemerli lamba", "kavisli gri lamba", "refüj direği", "kaya", "renkli çalı", "ayakta heykel", "altın hilaller", "kazık çit")
    print({adlar[k] if isinstance(k, int) else k: v for k, v in say.items()})
    print(f"sokak: {sum(f.stat().st_size for f in klasor.glob('*.json')) / 1e6:.1f} MB, en çok tabela", max((len(k["t"]), a) for a, k in kareler.items()))


if __name__ == "__main__":
    main()

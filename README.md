# Niğde 3D Harita

Niğde merkez ve Bor'un tarayıcıda gezilebilen 3D haritası. Kullanılan her şey ücretsizdir; üyelik veya API anahtarı gerekmez.

## Çalıştırma

```bash
python3 -m http.server 8000 -d docs
```

Sonra tarayıcıda `http://localhost:8000` adresini aç.

## Ücretsiz yayınlama (GitHub Pages)

Repo herkese açık olmalı. **Settings → Pages → Deploy from a branch** altında dalı ve `/docs` klasörünü seç.

## Veriyi yenileme

OpenStreetMap'e eklenen kat sayıları, Overture'ın sonraki sürümünden sonra bu komutla haritaya gelir:

```bash
pip install duckdb pillow shapely rasterio
python3 araclar/veri_indir.py
python3 araclar/anit_modelle.py
python3 araclar/merkez_detay.py
```

## Bina yükseklikleri

Binaların çoğunun gerçek yüksekliği açık veride yok. Bunlara yalnızca taban alanına bakan kaba bir tahmin verilir ve
bina kartında "tahmin" yazar. **Bilinen yükseklikler** düğmesi gerçek verisi olan binaları gösterir.

## Kale ve camiler

`araclar/anit_modelle.py` bu yapıların 3D modellerini üretir. Niğde Kalesi, Alaaddin Camii ve Sungurbey Camii,
Kültür ve Turizm Bakanlığı yayınlarındaki fotoğraf ve bilgilere göre yaklaşık olarak modellendi. Diğer camilerin
kubbe ve minareleri temsilidir.

## Ayrıntılı merkez

Niğde merkezindeki binalar `docs/merkez.js` ile çatılı, pencereli ve balkonlu çizilir; verisini
`araclar/merkez_detay.py` üretir. 

- **Gerçek veriden:** bina yerleri, 300 m² üstü çatıların rengi (Sentinel-2, 2026 yazı) ve ağaçların yeri ile boyu
  (Meta/WRI haritası; kaynak görüntüler 2016 tarihli olabilir, yeni dikilen ya da kesilen ağaçları göstermez).
- **Temsili:** küçük binaların çatıları, cephe renkleri, pencereler, balkonlar ve tabelalar.


Alanı genişletmek için betikteki `BATI, GUNEY, DOGU, KUZEY` değerlerini değiştir.

## Uydu zemini

**Uydu** düğmesi varsayılan olarak `araclar/uydu_zemini.py` ile üretilen Sentinel-2 görüntüsünü (10 m ayrıntı) gösterir.
Net görüntü için Uydu açıkken **Net uydu ayarı** düğmesine basıp ücretsiz MapTiler anahtarını yapıştır. Bu anahtar yalnızca
o cihazda saklanır. Tüm cihazlar için `docs/ayar.js` dosyasına da yazılabilir; o zaman herkese görünür, bu yüzden MapTiler
panelinde "Allowed HTTP origins" ile sitenin adresine sınırlanmalı. Anahtar varsa Uydu açık başlar ve
merkezdeki çatılara da gerçek fotoğraf giydirilir. Aylık kota dolarsa harita kendiliğinden Sentinel-2 görüntüsüne döner.

## Kaynaklar

| Ne için | Kaynak | Lisans |
|---|---|---|
| Harita motoru | MapLibre GL JS | BSD-3 |
| Binalar | Overture Maps (OpenStreetMap, Microsoft) | ODbL |
| Mekân ve yol adları (arama) | Overture Maps | Kaynağa göre: CDLA-Permissive 2.0, ODbL ve diğerleri |
| Yollar, yeşil alanlar, yazılar | OpenFreeMap / OpenMapTiles / OpenStreetMap | ODbL |
| Arazi | Mapzen Terrain Tiles (AWS Open Data) | Kaynak gösterme |
| Çatı renkleri ve uydu zemini | Copernicus Sentinel-2 (2026, işlenmiş) | Kaynak gösterme |
| Ağaçlar | Meta ve World Resources Institute, High Resolution Canopy Height Maps (2024); kaynak görüntü © 2016 Maxar | CC BY 4.0 |
| Net uydu zemini (isteğe bağlı) | MapTiler Satellite | Ücretsiz plan: ticari olmayan kullanım, logo zorunlu |
| Sokak fotoğrafları | Panoramax | Fotoğrafa göre (kartta yazar) |

Haritadaki kaynak yazıları lisans gereğidir, kaldırılmamalı.

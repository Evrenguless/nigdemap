# Niğde 3D Harita

Niğde, Bor ve aradaki yerleşimlerin tarayıcıda gezilebilen 3D haritası. Kullanılan her şey ücretsizdir; üyelik veya API anahtarı gerekmez.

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
pip install duckdb pillow shapely rasterio scipy
python3 araclar/veri_indir.py
python3 araclar/anit_modelle.py
python3 araclar/yukseklik.py    # uydudan ölçülmüş bina yükseklikleri (~2,7 GB okur, saklamaz)
python3 araclar/duzeltme.py     # elle doğrulanmış düzeltmeler (araclar/duzeltmeler.json)
python3 araclar/sehir_detay.py
python3 araclar/sehir_zemin.py    # 4 çekirdekte yaklaşık 10 dakika
python3 araclar/dokular.py   # yalnızca doku fotoğraflarını değiştirmek için
```

## Bina yükseklikleri

Kat sayısı OpenStreetMap'te kayıtlı bina çok az. Kalanların yaklaşık %80'ine uydudan ölçülmüş iki açık veri setinin
(GlobalBuildingAtlas ve 3D-GloBFP) ayarlanmış değeri yazılır (`araclar/yukseklik.py`); bina kartında "uydu ölçümü" yazar,
1-2 kat şaşabilir. Ölçüsü olmayanlara 1 ya da 2 kat verilir ve kartta "tahmin" yazar. **Bilinen yükseklikler** düğmesi gerçek verisi olan binaları gösterir.

## Elle yapılan düzeltmeler

Açık veride taşınan kurumlar eski yerinde, yıkılan binalar ayakta kalabiliyor. `araclar/duzeltmeler.json` bunları
düzeltir: yıkılmış binalar ve alanlar, kat sayıları, kurumların güncel yerleri (her birinin kaynağıyla) ve gizlenecek
eski adlar. Kat düzeltmek için `kat` listesine `[boylam, enlem, kat, "not"]` eklenir. Adresi çözülemediği için aynı
noktaya yığılmış mekânlar da arama listesinden çıkarılır.

## Kale ve camiler

`araclar/anit_modelle.py` bu yapıların 3D modellerini üretir. Niğde Kalesi, Alaaddin Camii ve Sungurbey Camii,
Kültür ve Turizm Bakanlığı yayınlarındaki fotoğraf ve bilgilere göre yaklaşık olarak modellendi. Diğer camilerin
kubbe ve minareleri temsilidir.

## Ayrıntılı şehir

Yaklaşınca bütün binalar çatılı, pencereli ve balkonlu çizilir (`docs/sehir.js`); verisini `araclar/sehir_detay.py`
üretir. Şehir `docs/veri/kare` içinde 1 km'lik karelere bölünmüştür: yalnızca bakılan yerin çevresi arka planda
(`docs/isci.js`, `docs/orgu.js`) yüklenir, uzaklaşınca bellekten atılır. Daha uzaktaki binalar sade kutudur.

Zemin Niğde'nin fotoğrafı değil çizimdir (`araclar/sehir_zemin.py`): asfalt, parke, toprak, çim, taş ve
kiremit yüzeyleri Poly Haven'ın genel doku fotoğraflarıyla kaplanır (`araclar/dokular.py`); gölgeler güneşe göre hesaplanır.

- **Gerçek veriden:** bina yerleri, 300 m² üstü çatıların rengi (Sentinel-2, 2026 yazı) ve ağaçların yeri ile boyu
  (Meta/WRI haritası; kaynak görüntüler 2016 tarihli olabilir, yeni dikilen ya da kesilen ağaçları göstermez).
- **Gerçek veriden (zemin):** yolların, parkların, suların ve sahaların yeri (OpenStreetMap), toprağın rengi ve yeşillik (Sentinel-2).
- **Temsili:** küçük binaların çatıları, cephe renkleri, pencereler, balkonlar, tabelalar, bacalar ve güneş enerjileri;
  yol genişliği, kaldırımlar, şerit çizgileri, rögar kapakları, asfalt yamaları ve yüzey dokuları.
- **Tahmini:** avluların sınırı ve türü (toprak, bahçe, beton, parke, asfalt) ile bahçe duvarları. Her bina çevresindeki
  en yakın boş alanı alır; bahçe seçiminde uydunun gördüğü yeşillik kullanılır. Tapu parseli değildir.

Alanı genişletmek için `araclar/veri_indir.py` içindeki `BATI, GUNEY, DOGU, KUZEY` ile `docs/uygulama.js` içindeki
`VERI_SINIRI` değerlerini birlikte değiştir.

## Uydu zemini

Uydu açık başlar ve `araclar/uydu_zemini.py` ile üretilen Sentinel-2 görüntüsünü (10 m ayrıntı) gösterir.
MapTiler isteğe bağlıdır ve kapalı başlar; açılmadıkça hiçbir istek gitmez. Gerçek fotoğraf için **MapTiler fotoğrafı**
düğmesinden aç; gerekirse oraya ücretsiz anahtarını yapıştır. Yapıştırdığın anahtar yalnızca
o cihazda saklanır. Tüm cihazlar için `docs/ayar.js` dosyasına da yazılabilir; o zaman herkese görünür, bu yüzden MapTiler
panelinde "Allowed HTTP origins" ile sitenin adresine sınırlanmalı. Aylık kota dolarsa harita kendiliğinden Sentinel-2 görüntüsüne döner.

## Google'da aç

Bulunduğun noktayı Google Haritalar'da yeni sekmede açar: yürürken sokak görünümü, yukarıdan bakarken uydu. Bina ve cami
kartlarında da aynı bağlantılar var. Google'dan veri ya da görüntü alınmaz; şartları modele işlemeye izin vermez.

## Kaynaklar

| Ne için | Kaynak | Lisans |
|---|---|---|
| Harita motoru | MapLibre GL JS | BSD-3 |
| Binalar | Overture Maps (OpenStreetMap, Microsoft) | ODbL |
| Overture'ın yola değdiği için elediği binalar (yola taşan kenarı kırpılmış) | Microsoft Global ML Building Footprints (2014–2024 görüntüleri) | CDLA-Permissive 2.0 |
| Mekân ve yol adları (arama) | Overture Maps | Kaynağa göre: CDLA-Permissive 2.0, ODbL ve diğerleri |
| Yollar, yeşil alanlar, yazılar | OpenFreeMap / OpenMapTiles / OpenStreetMap | ODbL |
| Arazi | Mapterhorn (Copernicus GLO-30) | Kaynak gösterme |
| Bina yükseklikleri | GlobalBuildingAtlas LoD1 (TU München) | CC BY-NC 4.0: ticari kullanılamaz |
| Bina yükseklikleri | 3D-GloBFP (Che ve ark., 2024) | CC BY 4.0 |
| Çatı renkleri ve uydu zemini | Copernicus Sentinel-2 (2026, işlenmiş) | Kaynak gösterme |
| Ağaçlar | Meta ve World Resources Institute, High Resolution Canopy Height Maps (2024); kaynak görüntü © 2016 Maxar | CC BY 4.0 |
| Net uydu zemini (isteğe bağlı) | MapTiler Satellite | Ücretsiz plan: ticari olmayan kullanım, logo zorunlu |
| Yüzey dokuları | Poly Haven | CC0 (kamu malı) |
| Sokak fotoğrafları | Panoramax | Fotoğrafa göre (kartta yazar) |

Haritadaki kaynak yazıları lisans gereğidir, kaldırılmamalı.

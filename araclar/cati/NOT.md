# Fotoğraftan şehir çıkarma

Uydu fotoğrafından (MapTiler; koşulları ticari olmayan vektör türetmeye izin verir) çatıların yeri, yönü, şekli ve rengi, gölge boyu,
yolların genişliği ve yerin yüzeyi çıkarılır. Yollar geçici klasöre göre yazılı; yeni oturumda `OZ`, `D`, `W` yolları
düzeltilmeli. Fotoğraf, model ağırlıkları ve öznitelikler repoda yok ve konmamalı.

Gerekenler: torch (CPU), sam2, opencv-python-headless, shapely, scipy, rasterio; SAM 2.1 small ağırlığı Meta'nın adresinden.

1. **Çatılar:** `tara.py plan 3` → `tara.py indir` → `tara.py oz` → `ornek.py` → `ogren.py` → `etiket.py`/`yeniden.py` (elle etiket)
   → `topla.py` (şehrin tamamı, ~1 saat) → `birles.py` → `kaynas.py` → `kalanlar.py` (kaçan çatılar).
2. **Yükseklik:** `golgefit.py indir` → `onsel.py` (uydu yükseklik verisi) → `golgeolc.py` (gölge izdüşümü eşleştirme) → `icpay.py` → `katyaz.py yaz`.
   Gölge yönü merkezde 230,5°, Bor'da 214° (görüntü ekseninde); boy = 7,8 piksel/kat + 3,9. Eski yöntem: `golge2.py` (gölge boyu ve çatı rengi), `golgek.py` (bilinen katlarla ayar), `yukselt.py` (uydu ölçümü + gölge).
   Sonuç: `araclar/binalar.geojson.gz`; `veri_indir.py` bina listesini buradan alır.
3. **Yol ve yüzey:** `yolda.py` → `asf.py` (yol yüzeyi sınıflandırıcısı) → `asfhepsi.py 0..3` → `yuzhepsi.py -1`, sonra `0..3`
   → `yolgen.py` + `yolyaz.py` (`araclar/yollar.json.gz`) → `yuztemiz.py` (`araclar/yuzey.json.gz`).
   Sonra `yerrengi.py hepsi ÇIKTI` zemin sınıflarını rengine göre düzeltir (1 toprak, 2 yeşil, 3 beton, 4 parke, 5 asfalt, 10 toprak-çakıl).
   Girdisi `yuztemiz.py` çıktısının değişmemiş hâlidir. İlk sınıflandırma tarlaların çoğunu asfalt ve parke sanıyordu.
4. **Camiler:** `camiler.py` (cetvelli büyütmeler) → ölçüler elle `camiyaz.py` içine → `araclar/camiler.json`.

Denetim: `denet.py` (çizimi fotoğrafın üstüne basar), `supheli.py` (ölçüsü olmayan büyük binalar), `cetvel.py` (metre cetvelli kesit).

## Eğik çekim ve hayalet binalar

- Fotoğraf batıdan eğik: yüksek binaların batı cephesi ve gölgesi ayrı bina sanılabiliyor. Koyu ve komşusuna bitişik şeritler
  gözle elendi, `duzeltmeler.json` içinde "gölgesi ya da yan cephesi" notuyla duruyor. Yöntem yeniden çalıştırılırsa bu eleme de tekrarlanmalı.
- Çatının tabana göre kayması `araclar/egiklik.py` ile geri alınıyor. Merkezde metre başına 0,12 doğu / 0,04 kuzey, Bor'da 0,28 / 0,25.
  Bor'da 9 m ve üstü binaların ölçülen asfaltla çakışması 18.200 m²'den 9.100 m²'ye indi; merkezde değişmedi.

## Fotoğrafın tarihi

- Yakın plan fotoğraf yaklaşık 2023'ten (5 Şubat Stadyumu inşaat hâlinde görünüyor). "Fotoğrafta yok" tek başına yıkım kanıtı değildir;
  silmeden önce güncel Sentinel-2 görüntüsüyle (10 m) karşılaştırın.
- 2023 ile 2026 Sentinel-2 karşılaştırmasında açıkça seçilen 16 yeni bina `ekle` listesine yaklaşık ölçüyle eklendi. Küçük ya da
  gölgesi seçilmeyen yeni binalar bu yöntemle bulunamaz.

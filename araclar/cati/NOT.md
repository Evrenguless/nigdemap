# Fotoğraftan şehir çıkarma

Uydu fotoğrafından (MapTiler; koşulları ticari olmayan vektör türetmeye izin verir) çatıların yeri, yönü, şekli ve rengi, gölge boyu,
yolların genişliği ve yerin yüzeyi çıkarılır. Yollar geçici klasöre göre yazılı; yeni oturumda `OZ`, `D`, `W` yolları
düzeltilmeli. Fotoğraf, model ağırlıkları ve öznitelikler repoda yok ve konmamalı.

Gerekenler: torch (CPU), sam2, opencv-python-headless, shapely, scipy, rasterio; SAM 2.1 small ağırlığı Meta'nın adresinden.

1. **Çatılar:** `tara.py plan 3` → `tara.py indir` → `tara.py oz` → `ornek.py` → `ogren.py` → `etiket.py`/`yeniden.py` (elle etiket)
   → `topla.py` (şehrin tamamı, ~1 saat) → `birles.py` → `kaynas.py` → `kalanlar.py` (kaçan çatılar).
2. **Yükseklik:** `golge2.py` (gölge boyu ve çatı rengi), `golgek.py` (bilinen katlarla ayar), `yukselt.py` (uydu ölçümü + gölge).
   Sonuç: `araclar/binalar.geojson.gz`; `veri_indir.py` bina listesini buradan alır.
3. **Yol ve yüzey:** `yolda.py` → `asf.py` (yol yüzeyi sınıflandırıcısı) → `asfhepsi.py 0..3` → `yuzhepsi.py -1`, sonra `0..3`
   → `yolgen.py` + `yolyaz.py` (`araclar/yollar.json.gz`) → `yuztemiz.py` (`araclar/yuzey.json.gz`).
4. **Camiler:** `camiler.py` (cetvelli büyütmeler) → ölçüler elle `camiyaz.py` içine → `araclar/camiler.json`.

Denetim: `denet.py` (çizimi fotoğrafın üstüne basar), `supheli.py` (ölçüsü olmayan büyük binalar), `cetvel.py` (metre cetvelli kesit).

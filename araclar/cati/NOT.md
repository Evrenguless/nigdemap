# Fotoğraftan çatı çıkarma (sürüyor)

Uydu fotoğrafından (MapTiler, ticari olmayan türetme) çatıların gerçek yeri, yönü, şekli, rengi ve gölge boyu çıkarılır.
Yollar geçici klasöre göre yazılı; yeni oturumda `OZ`, `D`, `W` yolları düzeltilmeli. Fotoğraf, model ve öznitelikler repoda yok.

Sıra: `tara.py plan 3` → `tara.py indir` → `tara.py oz` → `ornek.py` → `ogren.py` → `etiket.py`/`yeniden.py` (elle etiket)
→ `topla.py` (şehrin tamamı, ~1 saat) → `birles.py` (tekilleştir, köşeleri dikleştir) → `kaynas.py` (eski kayıtlarla birleştir).
Gerekenler: torch (CPU), sam2, opencv-python-headless, shapely; SAM 2.1 small ağırlığı Meta'nın adresinden.

`catilar.geojson.gz`: sonuç. s = güven, r = çatı rengi, g = üç yönde [gölge pikseli (~0,235 m), ışın sayısı].

Kalanlar: `kaynas.py` sonucunu gözle denetle; gölgeden yükseklik ayarla (kat sayısı bilinen binalarla); yeni binalara kat ver;
`duzeltme.py` → `sehir_detay.py` → `sehir_zemin.py`; tarayıcıda bak; ancak ondan sonra `docs/` yayınla.

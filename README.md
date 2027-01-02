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
python3 araclar/duzeltme.py     # elle doğrulanmış düzeltmeler (araclar/duzeltmeler.json)
python3 araclar/anit_modelle.py # kale, camiler, türbeler ve diğer tarihi yapılar
python3 araclar/sehir_detay.py
python3 araclar/sehir_zemin.py  # 4 çekirdekte yaklaşık 15 dakika
python3 araclar/sokak.py
python3 araclar/dokular.py      # yalnızca doku fotoğraflarını değiştirmek için
```

## Binalar, yollar ve yer yüzeyi

Binaların yeri, yönü, şekli ve çatı rengi yakın plan uydu fotoğrafından çıkarıldı (`araclar/binalar.geojson.gz`); fotoğrafın kendisi
repoda yok. Yolların genişliği ve ince konumu (`araclar/yollar.json.gz`) ile yerin yüzeyi (`araclar/yuzey.json.gz`: toprak,
yeşil, sert zemin, asfalt) de aynı fotoğraftan ölçüldü. Yöntem `araclar/cati/NOT.md` içinde. Bu dosyalar durdukça
`veri_indir.py` bina listesini oradan alır; Overture'a sonradan eklenen binalar için dosya kaldırılıp yöntem yeniden çalıştırılmalı.

Fotoğraf hafif eğik çekildiği için çatılar, binanın yere bastığı yerden doğuya kaymış görünür (Bor'da 5 katlı bir binada 6 metre kadar).
`araclar/egiklik.py` bu kaymayı yüksekliğe göre geri alır; kalan hata çoğu binada birkaç metreyi geçmemelidir, ama tek tek ölçülmedi.

Yükseklikler üç kaynağın birleşimidir (`araclar/cati/`: `golgefit.py`, `golgeolc.py`, `icpay.py`, `katyaz.py`):

- **Gölge (binaların yaklaşık %40'ı):** her binanın gölge izdüşümü fotoğrafla eşleştirilir; komşu gölgesi ve ağaçla karışan yerler sayılmaz.
  Bir kat yaklaşık 1,8 metre gölgedir. Ölçek, 12 katlı olduğu bilinen bloklarla ve uydu yükseklik verisiyle karşılaştırıldı.
- **Uydu yükseklik verisi (yaklaşık %55'i):** GlobalBuildingAtlas ve 3D-GloBFP, yakındaki ölçülmüş binalarla birlikte. Bu yolla bulunan katlar
  gölgesi ölçülebilen binalarda denendiğinde dörtte üçü bir kat içinde tuttu.
- **Tahmin (yaklaşık %8'i):** ikisi de yoksa taban alanından ve komşulardan. Kartta tahmin diye yazar.

OpenStreetMap'te kat sayısı yazan binalar (yaklaşık 100) olduğu gibi kalır. Ölçülenler de 1-2 kat şaşabilir; ağaç dibindeki küçük
yapılarda ve bitişik sıralarda hata daha çoktur.
Gölgesi hiç olmayan ve yükseklik verisinde de bulunmayan 940 şekil (saha, branda, beton zemin, araç yığını) bina listesinden çıkarıldı.

Boş arsa, tarla ve avluların yüzeyi de fotoğrafın renginden ayrılır: gri olan beton ya da asfalt, bej olan sıkışmış toprak-çakıl,
sarı-kahve olan toprak (`araclar/cati/yerrengi.py`). Apartman aralarında çatı rengi ölçümü bozduğundan oralar daha kabadır.

## Elle modellenen cepheler

`araclar/cepheler.json` tek tek modellenen binaları tutar: taban, kat sayısı, sütun sütun pencere-balkon düzeni, renkler ve tabelalar.
Şimdilik on altı yer var:

- **Derbent kavşağı:** Kardelen, Aşiyan, iki kule ve alt katları, İnanç Apartmanı, UMT, Yerlikaya VIA ve komşuları.
- **Meydan çevresi:** Niğde Belediyesi, 112, Tarihi Niğdelioğulları, Saffet Öztürk, yeşil iş hanı, Grand Otel, MODA'm, Komten, Uzunkoç İş Merkezi,
  meydandaki taş cepheli bina ve iki cam kanopi.
- **Bankalar Caddesi (Ayhan Şahenk Bulvarı'nın meydan ile Konya yolu kavşağı arası):** caddenin iki yanındaki binalar, kavşağın çevresi ve Kızılay kulübesi.
- **Bor Yolu göbekli kavşak (Alparslan Türkeş Bulvarı, Ciğerci Yusuf köşesi):** Yavaşcan kuleleri, CarrefourSA, camlı ikiz kuleler ve Güneş Moda, altıgen kuşaklı bina,
  krem bloklar, yuvarlak balkonlu binalar, beyaz kule, sonradan yapılan beyaz-turuncu bina ve Atatürk Bulvarı anıtı.
- **Atatürk Bulvarı, göbekten Sofram köşesine:** Kemal Aydoğan okulu, renkli yaya üst geçidi ve kamera köprüsü, İkiz Kuleler, siyah kule, panjurlu cam kuleler,
  Aybarlar, Asklin/Beykoz, Bizim A.V.M. ve Sofram. Temmuz 2025 sokak görüntüsü videosuna gözle bakılarak yazıldı; taban ölçüleri uydu fotoğrafından, kat sayıları görüntüden.
  İskelet hâlindeki inşaat ve siyah kuleler uydu fotoğrafından sonra yapıldığı için yerleri birkaç metre oynayabilir; arka cepheler tahmindir.
- **Atatürk Bulvarı, Sofram köşesinden Shell'e:** Bellona ve Olympos Gym binaları, Özdemirler kuleleri, Enerya Kapadokyagaz, mavi-bej bina, İstikbal, Yiğit Mobilya, Bora Home,
  Shell, Vatan/Ramada, Çelikhan'ın yarış arabası; karşıda Rüya/Aris kulesi, Eren Park, Life, Kilim, Ergal, Armada ve Modern City. Aynı yöntemle; arka cepheler tahmindir.
- **Atatürk Bulvarı, Shell'den Derbent mezarlığına:** Mondihome ve arkasındaki apartman, üniversitenin taş kaplı binası, Temapark AVM, altın hilalli göbek, Hayat Hastanesi,
  şehitlik burcu, dikey bahçeli mezarlık duvarı, Civil/Özden (Çetintürk), ebebek/Sporjinal ikizleri ve üç koyu kule. Temapark'ın eldeki uyduda yalnız temel çukuru göründüğü için
  tabanı o çukurdan, biçimi inşaat hâlindeki sokak görüntüsünden alındı; duvardaki reklam panoları ve park eden arabalar temsilîdir.
- **Dr. Sami Yağız Caddesi, Derbent'ten yaklaşık 300 metre:** iki yakada on altı bina, Ekim 2026'da yıkılmış görünen bir bina yerine tahta perdeli arsa ve caddenin Ekim 2025'teki tek yön düzeni (dar beton ayırıcı, yan yol, park şeridi). Ekim 2025 tarihli
  [havadan haber fotoğrafına](https://www.marmarisyenisayfa.com/haber/nigde-de-trafikte-yeni-donem-basliyor-556139.html) (İHA) gözle bakılarak yazıldı; fotoğraf projede yoktur. Taban ölçüleri uydudan, boylar fotoğrafın çekim noktası hesaplanarak ölçüldü.
  Uzaktaki gri bloklar, koyu camlı ve beyaz binanın cephe ayrıntısı, bütün arka cepheler, park eden arabalar tahmindir.
  Süleyman Fethi köşesi [Kasım 2025 yakın fotoğrafından](https://www.aksiyon.com.tr/nigde-de-tek-yon-projesi-yeni-park-kurallari-ve-denetim-tedbirleri-221028), yıkılan bina [Ekim 2026 fotoğrafından](https://www.dmchaber.com/nigdede-otomobil-motosiklete-carpti-1-yarali-3).
- **Dr. Sami Yağız Caddesi, gri bloklardan Dışarı Camii'nin ötesine:** iki yakada on altı bina, yol ayırıcısının üstündeki siyah kazık çit, duraklar ve cami bahçesinin duvarı.
  Haber fotoğraflarına gözle bakılarak yazıldı, fotoğraflar projede yoktur: [kaldırım](https://www.dmchaber.com/nigdede-dr-sami-yagiz-caddesinde-kaldirim-duzenlemesi) (Edeler, camlı iş hanı, Madame Coco), [yangın](https://www.marmarisyenisayfa.com/haber/nigde-de-apartman-dairesindeki-ofiste-yangin-cikti-612992.html) (Pardole sırası),
  [kanalizasyon](https://www.dmchaber.com/nigdede-kanalizasyon-arizasi-nedeniyle-park-yerine-giris-kapatildi) (Yeni Parti ve Beykoza sırası), [otobüs durağı](https://www.dmchaber.com/nigdede-otobus-duragi-calismalari-suruyor) (çit ve duraklar), [Haziran 2026 cadde fotoğrafı](https://www.dmchaber.com/nigdede-zincirleme-trafik-kazasi-1) (mavi ve D'Bella). Yer ve boylar uydudan.
  FLO'dan Prenses'e üst katlar, mavi'nin ve on katlı komşusunun cephesi, tabelaların tam yeri ve bütün arka cepheler tahmindir. İŞKUR ve arada elle yazılmamış birkaç bina temsilî kalır.
- **Postane ve Postane Sokak:** PTT ve sokağın karşı yakasındaki apartmanlar: köşedeki alçak dükkânlardan Uzunkoç İş Merkezi'ne ve kahverengi apartmana kadar. Boylar ve cepheler Wikimedia Commons'taki Nisan 2026 meydan fotoğraflarından ([1](https://commons.wikimedia.org/wiki/File:H%C3%BCk%C3%BCmet_Meydan%C4%B1,_Ni%C4%9Fde_1.jpg), [2](https://commons.wikimedia.org/wiki/File:H%C3%BCk%C3%BCmet_Meydan%C4%B1,_Ni%C4%9Fde_2.jpg); Codas, CC BY-SA 4.0) ölçüldü, taban uydudan; binaların sırası daha yeni bir uydu görüntüsüyle gözle denetlendi.
  Sokağın yeri [Overture](https://overturemaps.org) dükkân adreslerinden bulundu. Ağaç ve bina arkasında kalan cepheler, zemin katlar, köşedeki dükkânların boyu, PTT tabelası ile dükkân tabelalarının yeri tahmindir.
- **Cumhuriyet Meydanı'nda taşın bittiği yer:** Tek yönden sonra boş kalan yol parçalarına [kaldırım taşı döşendi](https://www.dmchaber.com/nigdede-cumhuriyet-meydaninda-kaldirim-duzenlemesi) (Mart 2026). Dr. Sami Yağız tarafındaki güney ucu Nisan 2026 fotoğrafından ölçüldü, birkaç metre oynayabilir; oradan ötesi asfalt.
- **Dışarı Camii otoparkı:** temel inşaatı, [2 Kasım 2026 haberindeki](https://nigdeanadoluhaber.com.tr/nigdede-disari-cami-otoparki-insaati-hiz-kesmeden-yukseliyor) hâliyle; arazi düz çizildiği için çukur yerine yarım beton perdeler var.
- **Kamu binaları ve ulaşım:** taban uydudan; cephe, renk ve boylar fotoğraflara gözle bakılarak (fotoğraflar projede yoktur):
  [Valilik](https://dmchabercom.teimg.com/dmchaber-com/uploads/2025/08/whatsapp-image-2025-06-18-at-094256.jpeg),
  [Kültür Merkezi](https://nigde.ktb.gov.tr/Resim/451685,grsjpg.png?1), [Adalet Sarayı](https://rayp.adalet.gov.tr/Resimler/222/img-0456jpg29-07-20224-12-pm.jpg),
  [Niğde Garı](https://rayhaber.com/wp-content/uploads/2021/07/Nigde-Gar.jpg), [Köy Terminali](https://www.karamanhabercisi.com/d/other/2021/08/16/nigde-belediyesi-koy-terminali-hizmete-girdi-003.jpg),
  Niğde Müzesi (Wikimedia Commons ve İl Kültür ve Turizm Müdürlüğü), İl Emniyet Müdürlüğü (yenibakishaber.com) ve Otogar (neredennereye.com).
  Valilik hizmet binasının ve gar lojmanının bütün cephesi, öbürlerinin fotoğrafta görünmeyen yan ve arka cepheleri, Emniyet'in uzun cephesindeki pencere sayısı ve müze tabelasının yeri tahmindir.
- **Tarihî taş yapılar:** Göncü Konağı, E. Efe Yavaşcan'ın [makalesindeki](https://dergipark.org.tr/tr/download/article-file/4060943) ölçülü plan ve görünüşlerden;
  çevresindeki altı Cullaz Sokak evi [sokak fotoğraflarından](https://aile.gov.tr/nigde/haberler/tarihi-nigde-evleri/), ev ev eşleştirilemediği için cepheleri örnektir.
  [Dumlupınar (Prodromos Rum Okulu)](https://nigdedumlupinar.meb.k12.tr/meb_iys_dosyalar/51/01/339504/resimler/2016_10/17152031_dsc_0713.jpg) ile yanındaki eski erkek ve kız mektepleri [Rum okulları makalesi](https://dergipark.org.tr/tr/download/article-file/1931897) ve fotoğraflardan;
  Öğretmenevi Kültür Portalı ve haritane.com fotoğraflarından. Arka cepheler tahmindir.
- **Kalan kamu binaları:** taban uydudan, cephe ve boylar fotoğraflara gözle bakılarak. Eğitim ve Araştırma Hastanesi'nin eski binaları ile yeni ana bloğu, SGK, İl Özel İdaresi ve kapısı,
  Ömer Halisdemir Üniversitesi'nin kapısı ve Bankalar Caddesi'ndeki [eski Emniyet binasına taşınan](https://www.borhaber.net/nigde-defterdarligi-yeni-binasina-tasindi) Defterdarlık (önceden yanlışlıkla "BANKA" yazıyordu).
  Yeni hastane bloğu uyduda hâlâ şantiye olduğu için çevresindeki yollar ve kat boyları yaklaşıktır. Defterdarlık'ın yan blokları, hastanenin avluları ve bütün arka cepheler tahmindir.
- **Kadıoğlu Konağı (1861):** yeri [Wiki Loves Monuments kaydından](https://vikianitlariseviyor.toolforge.org/monuments/Q139425013), taban uydudan; sokağa bakan iki cephesi fotoğraflara göre.
  Sokağın ucundaki dilimli kemerli kapı cephesinin yeri sokak fotoğrafındaki bakıştan çıkarıldı, kesin değildir.
- **Okullar ve kalan kurumlar:** Şehit Efe Osman Apaydın Anadolu Lisesi, 5 Şubat ve 23 Nisan Havacılar ortaokulları, Selçuk, Mevlana, Nezihe ve Tahsin Kitapçı okulları,
  Recep Tayyip Erdoğan Anadolu İHL, Halk Eğitimi Merkezi, İl Milli Eğitim (2023'te [eski Endüstri Meslek Lisesi'nin](https://www.borhaber.net/nigde-milli-egitim-mudurlugu-tasinacak) taş binasına taşındı),
  İŞKUR, Müftülük, İl Tarım ve giriş takı, arkasındaki su kulesi, Çevre ve Şehircilik, İtfaiye, Ticaret ve Sanayi Odası, Nahita Otel, 75. Yıl Spor Salonu.
  Ön cepheler okul sitelerindeki ve haberlerdeki fotoğraflara, tabanlar uyduya göre. Arka ve yan cepheler tahmindir. Çevre ve Şehircilik (iki küçük fotoğraf), spor salonu
  (yalnız havadan fotoğraf), 5 Şubat Ortaokulu'nun giriş yeri ve Milli Eğitim'in arkadaki atölyeleri daha az kesindir; her binanın kaydında ayrıca yazar.
- **5 Şubat Stadyumu** (`anit_modelle.py`, `stat()`): koltuk yazıları, katlanır çatı, cam gözler, çevre duvarı, ışık direkleri ve iki otopark 2025 havadan fotoğraflarına göre;
  yükseklikler, park çizgisi sayısı ve batı tribünündeki ikinci "51"in yeri yaklaşıktır.
- **Kalan binalar, üçüncü tur** (basın, okul siteleri, otel tanıtımları, Kültür Envanteri ve Kültür Portalı fotoğrafları; tabanlar uydudan): NESOB Murat Zeren Eğitim-Hizmet Binası,
  Aşağı Kayabaşı Kilise Camii, İl Göç İdaresi, 5 Şubat Spor Salonu ile Gençlik ve Spor İl Müdürlüğü, Pazartesi Pazarı, Hotel Osmanbey, Stad Otel, Honour Hotel, Hotel Şahiner ve
  Hazım Tepeyran (B Blok), Necip Fazıl Kısakürek, Kanuni Sultan Süleyman, Mehmet ve Emet Aydoğan, 19 Mayıs, Şehit Fatih Özdemir, Cumhuriyet, Sakarya okulları.
  Uydu fotoğrafında spor salonunun yeri boş arsadır (eskisi yıkılmış); yeni binanın taban ölçüleri tahmindir. Sakarya ve Cumhuriyet okullarında yalnız giriş ve birkaç parça görüldü.
  Pazartesi Pazarı'nın direk sayısı, binaların çoğunun arka ve yan cepheleri de tahmindir; her binanın kaydında ayrıca yazar.

Derbent'te kat, renk ve balkon düzeni Nisan 2026 tarihli Google Sokak Görünümü ekran görüntülerine gözle bakılarak yazıldı; görüntülerin kendisi projede yoktur.
Meydan çevresi, Codas'ın 22 Nisan 2026'da çekip CC BY-SA 4.0 ile Wikimedia Commons'a koyduğu üç fotoğrafa bakılarak modellendi (fotoğraflar projede yoktur):
[Hükümet Meydanı 1](https://commons.wikimedia.org/wiki/File:H%C3%BCk%C3%BCmet_Meydan%C4%B1,_Ni%C4%9Fde_1.jpg),
[Hükümet Meydanı 2](https://commons.wikimedia.org/wiki/File:H%C3%BCk%C3%BCmet_Meydan%C4%B1,_Ni%C4%9Fde_2.jpg),
[Dr. Hüseyin Ülkü Caddesi](https://commons.wikimedia.org/wiki/File:Dr.H%C3%BCseyin_%C3%9Clk%C3%BC_Caddesi,_Ni%C4%9Fde.jpg).
Bankalar Caddesi, Nisan 2026 tarihli Google Sokak Görünümü ekran görüntülerine, meydanın son hâli de Google Haritalar'daki Şubat 2026 tarihli
gece panoramalarına (Bilal Tamer) gözle bakılarak yazıldı; görüntüler projede yoktur. Bina genişliği ve yüksekliği görüntülerin çekildiği nokta
hesaplanarak ölçüldü, bir iki metre oynayabilir. Türk Telekom ve Ziraat Bankası'nın adı OpenStreetMap'ten; okunamayan tabelalarda "BANKA", "MARKET" gibi
genel adlar var. Arka sıradaki binalar, arka cepheler ve yalnızca gece karelerinde görünen binaların renkleri tahminidir.
Bor Yolu kavşağı Temmuz 2025 tarihli Google Sokak Görünümü ekran görüntülerine gözle bakılarak yazıldı; taban ölçüleri uydu fotoğrafından. Beyaz-turuncu bina
uydu fotoğrafında yok, yeri iki kareden hesaplandı ve birkaç metre oynayabilir. Görüntülerde görünmeyen cepheler ile altıgen kuşaklı ve yuvarlak balkonlu binaların arka yüzleri tahminidir.
Grand Otel'in yaya caddesine bakan alt katları, Niğdelioğulları'nın arkasındaki bina ve taş cepheli binanın tam yeri tahminidir.
Taban ölçüleri uydu fotoğrafından, kat yükseklikleri ve görüntüde görünmeyen yan ve arka cepheler tahminidir.
Çizimi `docs/cephe.js` yapar. Yeni bina eklerken sıra: `duzeltme.py`, `anit_modelle.py`, `sehir_detay.py`, o karenin zemini, `sokak.py`.

## Elle yapılan düzeltmeler

Açık veride taşınan kurumlar eski yerinde, yıkılan binalar ayakta kalabiliyor. `araclar/duzeltmeler.json` bunları
düzeltir: yıkılmış binalar ve alanlar, fotoğrafta bina olmayan kayıtlar, elle eklenen binalar, 2023'ten sonra değişen zemin (yenilenen stat, yıkım arsaları), kat sayıları, kurumların güncel yerleri (her birinin kaynağıyla) ve gizlenecek
eski adlar. Kat düzeltmek için `kat` listesine `[boylam, enlem, kat, "not"]` eklenir. Adresi çözülemediği için aynı
noktaya yığılmış mekânlar da arama listesinden çıkarılır.

## Kale, camiler ve tarihi yapılar

`araclar/anit_modelle.py` bu yapıları tek tek modeller (`docs/veri/anit.json`; uzaktan görünen sade hâli `anitlar.geojson`).

- **Yayımlanmış ölçü ve plana göre:** Alaeddin, Sungurbey, Paşa, Dışarı, Kığılı, Rahmaniye ve Bor Sokullu camileri; Ak Medrese, Sokullu
  Bedesteni, Hüdavent Hatun ve Gündoğdu türbeleri. Kaynak bağlantısı yapının kartında. Çatı, kubbe yeri ve yön fotoğraftan.
- **Yayımlanmış ölçüyle, yeri fotoğraftan:** Şah Mescidi, Hanım Camii, Kesikbaş Türbesi. Kesikbaş Camii'nin yalnızca tabanı ve çatısı ölçülü.
- **5 Şubat Stadyumu:** saha, pist ve tribünlerin yeri 2026 Sentinel-2 görüntüsünden, yüksekliği temsilî.
- **Yalnızca fotoğraftan:** Niğde Kalesi'nin planı (yükseklikler gölgeden), Kıble Camii, Niğde ve Bor Ermeni kiliseleri ve diğer 64 cami
  (`araclar/camiler.json`): taban, kubbe çapı ve rengi, çatı türü ölçüldü; yükseklik, minare yeri ve cephe yaklaşıktır.
- **Temsili:** taş süslemeler, pencere düzeni ve kaynakta yazmayan bütün yükseklikler.

## Ayrıntılı şehir

Yaklaşınca bütün binalar çatılı, pencereli ve balkonlu çizilir (`docs/sehir.js`); verisini `araclar/sehir_detay.py`
üretir. Şehir `docs/veri/kare` içinde 1 km'lik karelere bölünmüştür: yalnızca bakılan yerin çevresi arka planda
(`docs/isci.js`, `docs/orgu.js`) yüklenir, uzaklaşınca bellekten atılır. Daha uzaktaki binalar sade kutudur.

Zemin Niğde'nin fotoğrafı değil çizimdir (`araclar/sehir_zemin.py`): asfalt, parke, toprak, çim, taş ve
kiremit yüzeyleri Poly Haven'ın genel doku fotoğraflarıyla kaplanır (`araclar/dokular.py`); gölgeler güneşe göre hesaplanır.

- **Fotoğraftan ölçülen:** çatıların yeri, şekli ve rengi; yolların yaklaşık %70'inin genişliği; yerin türü ve tonu.
- **Diğer gerçek veriden:** ağaçların yeri ile boyu (Meta/WRI haritası; kaynak görüntüler 2016 tarihli olabilir, yeni dikilen ya da
  kesilen ağaçları göstermez), yolların güzergâhı, parklar, sular ve sahalar (OpenStreetMap), kırların rengi (Sentinel-2).
- **Temsili:** cephe renkleri, pencereler, balkonlar, tabelalar, bacalar ve güneş enerjileri; kaldırım ile asfaltın ayrım çizgisi,
  şerit çizgileri, rögar kapakları, asfalt yamaları, mezarların tek tek yeri ve yüzey dokuları.
- **Tahmini:** bahçe duvarları ve fotoğrafın kapsamadığı yerlerde avluların türü. Tapu parseli değildir.

Alanı genişletmek için `araclar/veri_indir.py` içindeki `BATI, GUNEY, DOGU, KUZEY` ile `docs/uygulama.js` içindeki
`VERI_SINIRI` değerlerini birlikte değiştir.

## Sokak ayrıntıları

Yaklaşınca sokaklarda tabela, tente, lamba, bank, çöp kutusu, kafe masaları, sıra ağaçlar ve park etmiş arabalar
görünür (`docs/sokak.js`); verisini `araclar/sokak.py` üretir. Bahçe kapılarını duvarlarla birlikte `araclar/sehir_zemin.py` yazar.

- **Kayıttan gelen:** dükkân ve kurum adları (Overture mekân kayıtları).
  Tabela kaydın en yakınındaki binanın yola bakan cephesine asılır; cephedeki sırası, rengi ve yazı biçimi temsilidir.
  Kayıtlar eski olabilir: kapanan ya da taşınan işyerinin adı görünebilir.
- **Temsili:** lambalar, banklar, çöp kutuları, arabalar, tenteler, masalar, bahçe kapıları, apartman girişleri, park çizgileri ve
  ışık direklerinin kavşaktaki tam yeri. Bunların açık veride kaydı yok. Kaldırıma dizilen sıra ağaçlar da (`sira`) temsilidir;
  ağaç haritasından gelen gerçek ağaçlar (`agac`) ayrı tutulur.
- **Düzeltilen:** yolların fotoğraftan ölçülen kenarı titrediği için düzleştirilir, kavşak köşeleri yuvarlanır (`duzgun_yol`, `yuvarla`);
  kenar ölçümden bir metre kadar oynayabilir. Kaldırım döşemesinin türü mahalle mahalle seçilir ve temsilidir.

### Trafik ışıkları

`araclar/isik.py` kavşakları, direkleri ve dolmuş hattını `docs/veri/isik.json` içine yazar; `docs/isik.js` çizer. Işıklar oyun dışında da yanar.

- **Gerçek olan:** ışık olan kavşaklar. İmam Hatip Meydanı ([Niğde Belediyesi](https://nigde.bel.tr/imam-hatip-meydanina-akilli-kavsak), [DMC Haber](https://www.dmchaber.com/nigdede-yaya-gecidine-sesli-cihaz)),
  MEDAŞ Kavşağı ([Hamle Gazetesi](https://www.hamlegazetesi.com/haber/nigdede-kavsakta-dilencilik-tepkisi-38091)), Çatal Çeşme Caddesi'ndeki Hastane Kavşağı
  ([DMC Haber](https://www.dmchaber.com/nigdede-hastane-kavsagina-trafik-isigi-yerlestirildi); yeri sokak adından bulundu) ve OpenStreetMap'teki üç kavşak (Otogar, Eski Adana Yolu, Bor Yolu).
- **Tahmin olan:** direklerin tam yeri, sürelerin hepsi. Şehirde burada olmayan başka ışıklı kavşak bulunabilir.

## Oyun: araba, yürüyüş, dolmuş ve taksi

"Oyna" düğmesi, bakılan yere en yakın yola bir araba koyar; şehir uzaktan görünüyorsa en yakın büyük caddeyi seçer. E ile arabadan inilir, yürünür ve yeniden binilir; Esc oyundan çıkar.
Ok tuşları ya da W A S D sürer ve yürütür, C bakışı değiştirir, sürüklemek etrafa baktırır. Arabada boşluk el freni, Shift nitro, R yola dönüş, M radyo, H korna; yürürken Shift koşu, boşluk zıplama, T selam, E çevredeki işe göre: otur, sev, selam ver. Telefonda yuvarlak direksiyon ve düğmeler ekrandadır, oyun kolu da çalışır.
Oyunu `docs/araba.js` yürütür. Çarpılacak bina, duvar, ağaç, direk ve park etmiş arabaları karenin dosyalarından `docs/carpisma.js` arka planda çıkarır, `docs/engel.js` yoklar.

- **Araçlar:** ağları `docs/arabamodel.js` üretir, boya, cam ve ışıkları `docs/golgelendirici.js` çizer. Belli bir marka değildir, plakalar uydurmadır; boyaya vuran bina ve gökyüzü temsilîdir.
  Yakındaki park etmiş arabalar da aynı modelle, uzaktakiler sade çizilir.
- **Trafik:** `docs/trafik.js`. Yolların yeri ve eni ölçülmüş yollardan, tek yönler Overture'dan (`araclar/trafik.py`, `docs/veri/trafik.json`); Dr. Sami Yağız Caddesi'nin tek yönü ile Cumhuriyet Meydanı ve İmam Hatip Meydanı'ndaki bağlantılar elle verildi.
  Araçların sayısı, yeri ve hızı temsilîdir, canlı trafik verisi değildir. Kırmızıda dururlar (oyuncu geçerse oyun içi ceza öder); ışıksız kavşakta sırayla, yola çıkan yayaya her zaman yol verirler.
- **Yayalar:** `docs/yaya.js` yürütür, ağı ve kıyafetleri `docs/insan.js` üretir. Kaldırımlarda, yaya yollarında ve meydanda dolaşırlar; arabadan kaçarlar, ezilmezler. Yanlarından geçince bakar, selam alır, çarpınca söylenirler; konuşmaları `docs/balon.js` gösterir. Hepsi temsilîdir.
- **İnsan modeli ve duruşlar:** yüz, el, saç ve giysiler `docs/insan.js`; yürüyüş, koşu, oturma, halay gibi duruşlar `docs/poz.js` (ayak yere basar, kaymaz). Yalnızca en yakındakiler ayrıntılı ağla çizilir.
- **Yürüyüş:** hızlanma, dönüş, kamera ve çevreyle etkileşim `docs/yuruyus.js`.
- **Kediler ve köpekler:** davranışı `docs/hayvan.js`, modeli `docs/hayvan3d.js`; sayıları ve yerleri temsilîdir.
- **Dolmuş:** `docs/dolmus.js`. Durakta duran ya da el kaldırılan dolmuşa E ile binilir, yolda E "müsait yerde inecek var" demektir. Niğde-TOKİ-Bor hattı, uğradığı belli başlı yerler,
  mavi midibüs ve 30 ₺ tam bilet gerçektir ([Niğde Haber](https://www.nigdehaber.com.tr/nigde-bor-dolmus-ucretlerine-zam-yapildi), [güzergâh](https://www.minibussaatleri.com/nigde-bor-dolmus-saatleri/)).
  Açık bir durak listesi olmadığı için 61 durağın yeri, geçtiği sokakların hepsi ve sıklığı (oyunda birkaç dakikada bir) temsilîdir.
- **Gece ve gündüz:** oyunda bir saat bir dakika sürer; paneldeki saate basınca üç saat ilerler. Hava yumuşakça kararır, güneşin ve gölgelerin yönü ise sabittir.
- **Taksi, elma ve küçük harita:** `docs/oyun.js`. Yolcuların gideceği yerler gerçek kurumlardır; ücretler ve 51 elma oyun içindir (`araclar/oyun.py`, `docs/veri/oyun.json`).
  Para ve bulunan elmalar yalnızca o tarayıcıda saklanır. `trafik.json` yenilenince sırayla `isik.py` ve `oyun.py` de yeniden çalıştırılır.
- **Ses:** `docs/ses.js` hepsini tarayıcıda üretir, kayıt kullanılmaz.

### Görevler, garaj ve hız ayarı

- **Küçük harita:** sol üstteki paneli − düğmesi ya da K daraltır, + yeniden açar; seçim bu tarayıcıda kalır.
- **Görevler:** haritadaki ünlemlere git ya da G ile (telefonda "Görevler" düğmesi) defteri aç. Birbirini açan 16 görev var: yolcu ve ekmek taşıma, kayıp kedi, çay tepsisi, mahalle maçı (penaltı), taş bilmeceleri, düğün konvoyu ve halay, tarihi yapıları fotoğraflama, kırılacak yük, elma toplama, kovalamaca, dolmuş sürme, gece yarışı, gizli takip, ilaç yetiştirme ve meydanda şenlik.
  Metinler ve yerler `docs/gorevler.js`, işleyiş `docs/gorev.js` ve yürüyerek oynananlar için `docs/gorevek.js`, pencereler `docs/oyunekran.js` içinde. Kişiler, tezgâhlar, konuşmalar ve yarış uydurmadır; gidilen kurumlar ve tarihi yapılar gerçektir; bilmecelerdeki bilgiler yapıların kartındaki kaynaklardandır. Halay ezgisi oyun için yazıldı.
- **Garaj:** kazanılan parayla araba ve boya alınır; her arabanın hızı, tutuşu ve taşıma özelliği başkadır. Telefonla gelen taksi işleri defterden açılıp kapanır.
- **Eşyalar:** tezgâhlar, yükler, yarış kapıları, yoldaki oklar, sahne ve havai fişekler `docs/esya3d.js` ile üretilir.
- **Akıcılık:** `docs/bolum.js` kareleri 125 metrelik parçalara böler, görünmeyenler çizilmez. `docs/hiz.js` cihaz yavaşlarsa çözünürlüğü kendiliğinden düşürür; Defter, Ayarlar, Görüntü bölümünden elle de seçilir.

### Fizik, meydan okumalar ve polis

- **Fizik:** `docs/fizik.js` her arabanın ağırlığını, motorunu, vitesini, dört tekerinin süspansiyonunu ve lastik tutuşunu hesaplar; el freniyle savrulur, rampadan uçar, yağmurda kayar. `docs/dunya.js` çarpılan trafiği ve yol kenarındaki duba, varil, koli gibi eşyaları aynı kurallarla savurur.
- **Vites ve motor sesi:** otomatik vites gaza göre değiştirir, sakin sürüşte motor 2.000-3.000 devirde kalır. Ses hazır kayıt değildir: `docs/motor.js` silindirlerin ateşleme vuruşlarından üretir, devre ve gaza göre değişir; her araç türünün motoru ayrıdır.
- **Kuvvetli coupe:** sekiz silindirli, 415 beygirlik, arkadan itişli araç; garajda hazır ve ücretsizdir. Belli bir marka değildir.
- **Meydan okumalar:** `docs/etkinlik.js`. Rakipli yarış, savrulma, kurye serisi, kaçak kovalama, radar ve atlama rampası; üçer yıldız, rekor ve her gün değişen üç hedef. Haritadaki renkli işaretlerden ya da defterdeki "Meydan okuma" sayfasından açılır.
- **Kombo ve nitro:** `docs/akis.js`. Savrulma, kıl payı geçiş ve atlayış kombo yapar, kombo nitroyu doldurur ve para verir; çarpınca yanar.
- **Polis:** `docs/polis.js`. Çarpıp kaçmak ya da kırmızıda geçmek polisi peşine takar; gözden kaybolunca vazgeçer. Ayarlardan kapatılabilir.
- **Garajda atölye:** motor, lastik, fren ve nitro üç kademe geliştirilir, hasar tamir edilir.
- **Hava, etkiler ve radyo:** yağmur, lastik izi, duman ve kıvılcım `docs/efekt.js`; tarayıcıda üretilen müzik kanalları `docs/radyo.js`.

Rakipler, polis, rampalar ve meydan okumalar oyun için uydurulmuştur; yollar ve binalar haritanınkidir. Açık veride bir bina yolu bütünüyle kapatıyorsa orası geçilebilir sayılır (`docs/gecit.js`).

## Meydanlar ve bulvarlar

- **Ömer Halisdemir Meydanı ve Cumhuriyet Meydanı:** plan `araclar/meydanlar.json` içinde. Meydanın sınırı, oval çimleri, ağaç yatakları,
  gölgelikleri ve saksıları yaklaşık 2023 tarihli yakın fotoğraftan elle çizildi; üstüne Nisan 2026 fotoğraflarında görünenler eklendi:
  kaldırılan göbek, yolun karşısına taşınan atlı Atatürk Anıtı, Şehitler Anıtı, yeni gri döşeme, lambalar ve yuvarlak banklar.
  Yeni döşemenin sınırları fotoğraf açısından hesaplandı, birkaç metre oynayabilir. Kot farkları, basamaklar ve babalar yok;
  taş deseni, banklar, çiçekler ve bayrak direklerinin yeri temsilidir.
  Koyu çatılı gölgelikler ile oval çimlerin üstündeki beyaz yapılar fotoğraftan yorumlandı, başka bir şey de olabilir.
- **Dr. Hüseyin Ülkü Caddesi:** taşıt yolu yerine yaya caddesi; çimli yataklar, çamlar ve kemerli lambalar aynı fotoğraflardan, araları temsili.
- **Bankalar Caddesi:** otel önü ve anıt yanı otoparklar, Konya yolu kavşağının asfaltı, çakıl yollu orta refüj ve yeşil adalar aynı ekran görüntülerinden.
  Park etmiş arabalar ile çalıların yeri ve boyu temsilidir.
- **Bor Yolu göbekli kavşak:** kaya bahçeli göbek, kavisli gri lambalar, refüjdeki kavisli direkler ve anıt aynı görüntülerden; kaya, çalı, direk aralığı ve arabalar temsilidir.
- **Atatürk Bulvarı:** kuzey kaldırımındaki kırmızı ve mavi bisiklet yolu, refüjdeki çamlar ve kavisli direkler aynı videodan; çalı, fidan, bank ve arabaların yeri temsilîdir.
  Mavi-kırmızı bisiklet yolu çizilmedi.
- **Refüj ve göbekler:** ana yolların arasında kalan boşluk kuralla bulunur (`refujler`); yeri ve eni ölçülen yollardan, çimi, ağaçları,
  çiçekleri ve iki kollu lambaları temsilidir.
- **Yol çizgileri:** tek yönlü yollar OpenStreetMap'ten. Şerit sayısı yol genişliğinden tahmin edilir; oklar, dur çizgileri ve kavşak
  ağzındaki yaya geçitleri temsilidir (`kavsaklar`). Kayıtlı gerçek yaya geçitleri ayrıca çizilir.

## Uydu zemini

Uydu açık başlar ve `araclar/uydu_zemini.py` ile üretilen Sentinel-2 görüntüsünü (10 m ayrıntı) gösterir.

## Google bağlantıları

Bina ve cami kartlarında Google Haritalar'ı yeni sekmede açan sokak görünümü ve uydu bağlantıları var; sokak görünümü binanın önündeki yoldan binaya bakarak açılır. Google'dan veri ya da görüntü
alınmaz: şartları görüntüyü kopyalamayı, modele işlemeyi ve başka bir haritayla aynı ekranda göstermeyi yasaklıyor.
Tek istisna `araclar/cepheler.json` içindeki Derbent, Bankalar Caddesi, Bor Yolu ve Atatürk Bulvarı binaları ile `araclar/meydanlar.json` ve `araclar/duzeltmeler.json` içindeki Bankalar Caddesi, meydan, Bor Yolu ve Atatürk Bulvarı zemini: bunlar Google Haritalar ekran görüntülerine gözle bakılarak yazıldı.

## Kaynaklar

| Ne için | Kaynak | Lisans |
|---|---|---|
| Harita motoru | MapLibre GL JS | BSD-3 |
| Bina kayıtları | Overture Maps (OpenStreetMap, Microsoft) | ODbL |
| Çatı sınırı ve rengi, yol genişliği, yer yüzeyi (türetilmiş vektör veri) | MapTiler Satellite görüntüsü, © MapTiler | Ticari olmayan kullanım; görüntü saklanmaz ve dağıtılmaz |
| Overture'ın yola değdiği için elediği binalar (yola taşan kenarı kırpılmış) | Microsoft Global ML Building Footprints (2014–2024 görüntüleri) | CDLA-Permissive 2.0 |
| Mekân ve yol adları (arama, tabelalar) | Overture Maps | Kaynağa göre: CDLA-Permissive 2.0, ODbL ve diğerleri |
| Yollar, yeşil alanlar, yazılar | OpenFreeMap / OpenMapTiles / OpenStreetMap | ODbL |
| Arazi | Mapterhorn (Copernicus GLO-30) | Kaynak gösterme |
| Bina yükseklikleri | GlobalBuildingAtlas LoD1 (TU München) | CC BY-NC 4.0: ticari kullanılamaz |
| Bina yükseklikleri | 3D-GloBFP (Che ve ark., 2024) | CC BY 4.0 |
| Çatı renkleri ve uydu zemini | Copernicus Sentinel-2 (2026, işlenmiş) | Kaynak gösterme |
| Ağaçlar | Meta ve World Resources Institute, High Resolution Canopy Height Maps (2024); kaynak görüntü © 2016 Maxar | CC BY 4.0 |
| Yüzey dokuları | Poly Haven | CC0 (kamu malı) |
| Sokak fotoğrafları | Panoramax | Fotoğrafa göre (kartta yazar) |

Haritadaki kaynak yazıları lisans gereğidir, kaldırılmamalı.

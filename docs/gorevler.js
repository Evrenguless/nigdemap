// Oyunun hikâyesi: görev verenler ve görevler. Kişiler, tezgâhlar ve olaylar uydurmadır; gidilen yerler gerçektir.
// Yerler [x, y, yön]: docs/oyun.js metresi; kaldırımda, boş ve arabayla ulaşılabilir oldukları yol verisinden hesaplandı.
import { AKS, GIYSI } from './insan.js';

const kisi = (ad, yer, sahne, g) => ({ ad, yer, sahne, gor: { sac: [0.14, 0.09, 0.06], ten: [0.82, 0.63, 0.49], alt: [0.13, 0.16, 0.24], boy: 1, tohum: 0.4, ...g } });
const KIR = [0.55, 0.53, 0.5];
export const KISILER = {
  hasan: kisi('Hasan Usta', [-111.9, 252.3, 5.9], 'duraktaksi', { aks: AKS.kisaSac | AKS.kasket | AKS.biyik, sac: [0.24, 0.22, 0.2], ust: [0.4, 0.31, 0.22], giysi: GIYSI.yelek, kilo: 0.5, yasli: true }),
  zehra: kisi('Zehra Abla', [52.8, 332.6, 2.85], 'firin', { aks: AKS.ortu | AKS.etek, sac: [0.74, 0.7, 0.62], ust: [0.86, 0.85, 0.82], alt: [0.4, 0.31, 0.22], boy: 0.94, giysi: GIYSI.onluk, kalip: 1, kilo: 0.35 }),
  deniz: kisi('Deniz', [-177.2, -127.8, 0.54], 'fotografci', { aks: AKS.uzunSac | AKS.sirt | AKS.gozluk, ust: [0.26, 0.4, 0.55], alt: [0.2, 0.27, 0.4], boy: 0.95, giysi: GIYSI.mont, kalip: 1 }),
  riza: kisi('Rıza Dayı', [-41.9, -209.8, 2.7], 'comlekci', { aks: AKS.kisaSac | AKS.kasket | AKS.biyik, sac: KIR, ust: [0.28, 0.33, 0.24], boy: 0.97, giysi: GIYSI.ceket, yasli: true }),
  fatma: kisi('Fatma Nine', [-57.9, -645, 3.69], 'elmaci', { aks: AKS.ortu | AKS.etek, sac: [0.58, 0.3, 0.34], ust: [0.3, 0.42, 0.3], alt: [0.33, 0.2, 0.24], boy: 0.9, giysi: GIYSI.yelek, kalip: 1, kilo: 0.3, yasli: true }),
  nuri: kisi('Komiser Nuri', [-413.9, 394.4, 2.68], 'polis', { aks: AKS.kisaSac | AKS.kasket, sac: [0.05, 0.07, 0.16], ust: [0.08, 0.13, 0.27], alt: [0.05, 0.07, 0.14], boy: 1.03, giysi: GIYSI.polis }),
  veli: kisi('Kâhya Veli', [61.7, 501.7, 2.63], 'dolmuscu', { aks: AKS.kisaSac | AKS.biyik, sac: KIR, ust: [0.17, 0.21, 0.31], giysi: GIYSI.ceket, kilo: 0.65 }),
  selim: kisi('Selim', [592.3, -221.6, 2.53], 'yarisci', { aks: AKS.kisaSac, ust: [0.62, 0.08, 0.08], alt: [0.1, 0.1, 0.12], boy: 1.02, giysi: GIYSI.mont }),
  elif: kisi('Elif', [775.4, 446.6, 1.08], 'gizli', { aks: AKS.uzunSac | AKS.canta, sac: [0.24, 0.15, 0.09], ust: [0.5, 0.12, 0.13], alt: [0.13, 0.13, 0.15], boy: 0.95, giysi: GIYSI.ceket, kalip: 1 }),
  murat: kisi('Eczacı Murat', [-276, 322.6, 4.22], 'eczaci', { aks: AKS.kisaSac | AKS.gozluk, ust: [0.9, 0.9, 0.89], alt: [0.3, 0.29, 0.28], giysi: GIYSI.beyaz }),
  ece: kisi('Ece', [-623.4, 302.5, 5.76], 'kedievi', { aks: AKS.uzunSac, sac: [0.2, 0.11, 0.06], ust: [0.75, 0.3, 0.35], alt: [0.2, 0.25, 0.42], boy: 0.72, giysi: GIYSI.cizgili, kalip: 2, cocuk: true, tohum: 0.7 }),
  kadir: kisi('Çaycı Kadir', [-191.3, 93.2, 5.55], 'cayocagi', { aks: AKS.kisaSac | AKS.biyik | AKS.kel, sac: KIR, ust: [0.45, 0.5, 0.56], alt: [0.1, 0.1, 0.12], giysi: GIYSI.onluk, kilo: 0.3 }),
  mert: kisi('Mert', [-125.5, 349.4, 4.18], 'topsepeti', { aks: AKS.kisaSac, sac: [0.05, 0.04, 0.03], ust: [0.08, 0.2, 0.5], alt: [0.07, 0.08, 0.12], boy: 0.78, giysi: GIYSI.forma, kalip: 2, cocuk: true, tohum: 0.15 }),
};

// Görevin bir adımında rol alanlar
export const GORUNUS = {
  davulcu: { ad: 'Davulcu', aks: AKS.kisaSac | AKS.biyik, sac: [0.07, 0.05, 0.04], ten: [0.72, 0.52, 0.39], ust: [0.45, 0.06, 0.07], alt: [0.08, 0.08, 0.1], boy: 1.01, giysi: GIYSI.yelek, kilo: 0.45, tohum: 0.35 },
  zurnaci: { ad: 'Zurnacı', aks: AKS.kisaSac | AKS.kasket, sac: [0.1, 0.1, 0.11], ten: [0.76, 0.56, 0.42], ust: [0.12, 0.16, 0.24], alt: [0.08, 0.08, 0.1], boy: 0.98, giysi: GIYSI.yelek, tohum: 0.65 },
  damat: { ad: 'Damat', aks: AKS.kisaSac, sac: [0.06, 0.045, 0.035], ten: [0.82, 0.63, 0.49], ust: [0.045, 0.05, 0.075], alt: [0.045, 0.05, 0.075], boy: 1.03, giysi: GIYSI.ceket, tohum: 0.25 },
  gelin: { ad: 'Gelin', aks: AKS.uzunSac | AKS.etek, sac: [0.16, 0.09, 0.05], ten: [0.87, 0.69, 0.56], ust: [0.9, 0.89, 0.86], alt: [0.9, 0.89, 0.86], boy: 0.95, giysi: GIYSI.tisort, kalip: 1, tohum: 0.42 },
  kaleci: { ad: 'Kaleci Yusuf', aks: AKS.kisaSac | AKS.kivircik, sac: [0.09, 0.05, 0.03], ten: [0.8, 0.6, 0.46], ust: [0.85, 0.55, 0.05], alt: [0.06, 0.06, 0.07], boy: 0.86, giysi: GIYSI.forma, kalip: 2, cocuk: true, tohum: 0.02 },
};
const EMINE = { ad: 'Emine Teyze', aks: AKS.ortu | AKS.etek | AKS.canta, sac: [0.2, 0.36, 0.33], ten: [0.87, 0.69, 0.56], ust: [0.24, 0.27, 0.4], alt: [0.24, 0.27, 0.4], boy: 0.91, tohum: 0.2 };
const HIRSIZ = { ad: 'Kapkaççı', aks: AKS.kisaSac, sac: [0.06, 0.05, 0.05], ten: [0.76, 0.57, 0.43], ust: [0.1, 0.1, 0.12], alt: [0.2, 0.27, 0.4], boy: 1, tohum: 0.7 };
const OZAN = { ad: 'Ozan', aks: AKS.uzunSac | AKS.biyik | AKS.sirt, sac: [0.09, 0.07, 0.06], ten: [0.82, 0.63, 0.49], ust: [0.33, 0.2, 0.12], alt: [0.13, 0.16, 0.24], boy: 1.01, tohum: 0.55 };

/**
 * adim türleri (docs/gorev.js):
 *  git: yer'e var. yaya: yürüyerek; kisi/esya: orada duran; yuk: tavandaki yük, elde: eldeki yük; bunlar değişene dek sürer
 *  topla: hat boyunca dağılan sandıklar; foto: yer'de durup bak'a bakmak; yakala: kaçanı koşarak tutmak
 *  takip: arabayı uzaktan izlemek; kapilar: süreye karşı kapılardan geçmek; durak: dolmuşla durağa yanaşmak; kutla: havai fişek
 * yürüyerek (docs/gorevek.js): ara: kediyi sesinden bulmak; tepsi: çayı dökmeden dağıtmak; bul: tarifi verilen yapı; penalti: beş vuruş; konvoy: peşindekileri koparmamak; halay: vuruşa göre yön tuşu
 * sure: { hiz, ek }: yolun uzunluğu / hiz + ek saniye; kir: yük kırılabilir; soz: adım başında konuşma [kim, söz]
 */
export const GOREVLER = [
  {
    id: 'ilk', kim: 'hasan', ad: 'İlk müşteri', ozet: 'Gardan Emine Teyze\'yi al, bavuluyla kapısına kadar götür.', para: 150, xp: 60, once: [],
    teklif: 'Hoş geldin evlat! Durağa yeni şoför lazım. Emine Teyze trenden indi, garda bekliyor. Al, evine götür. Bavulu ağırdır, kapıya kadar taşıyıver.',
    adim: [
      { tur: 'git', yer: [593.1, -220.4], ad: 'Niğde Garı', kisi: EMINE, esya: 'bagaj', yazi: 'Emine Teyze\'yi gardan al' },
      { tur: 'git', yer: [-465.7, 302.6], ad: 'Emine Teyze\'nin sokağı', yuk: 'bagaj', soz: [['Emine Teyze', 'Allah razı olsun yavrum. Yavaş sür, acelemiz yok. Şu karşıdan sapıver.']] },
      { tur: 'git', yer: [-452, 330], ad: 'Kapı', yaya: true, elde: 'bagaj', indir: EMINE, yazi: 'Arabadan in, bavulu kapıya taşı', soz: [['Emine Teyze', 'Geldik işte. Bavulu kapıya bırakıver evladım, belim tutmuyor.']] },
    ],
    son: 'Emine Teyze seni öve öve bitiremedi. Bu şehirde önce güven kazanılır evlat. Artık taksi çağrısı da alabilirsin; deftere bak.',
  },
  {
    id: 'kedi', kim: 'ece', ad: 'Duman kayıp', ozet: 'Ece\'nin kedisini miyavlamasından bul, ürkütmeden eve getir.', para: 180, xp: 80, once: ['ilk'],
    teklif: 'Duman kaçtı! Gri bir kedi, korna sesinden ürktü. Müzenin oralara doğru koşmuş. Ben tek başıma gidemiyorum. Sesini duyarsan koşma, korkar. Yavaş yaklaş, olur mu?',
    adim: [
      { tur: 'ara', yer: [-421.1, 131], r: 75, tuy: 'duman', ad: 'Müze çevresi', yazi: 'Müzenin oraya git', ara: 'Duman\'ın sesini izle' },
      { tur: 'git', yer: [-623.4, 302.5], ad: 'Ece', kucak: 'kedi-duman-otur', yuru: true, yazi: 'Duman\'ı Ece\'ye götür', soz: [['Sen', 'Geldin mi oğlum? Gel bakalım, Ece seni bekliyor.']] },
    ],
    son: 'Duman! Seni yaramaz! Çok teşekkür ederim. Bak, mırlıyor, seni de sevdi. Artık sokaktaki kediler de senden korkmaz.',
  },
  {
    id: 'ekmek', kim: 'zehra', ad: 'Sıcak ekmek', ozet: 'Dört adrese ekmek soğumadan yetişsin.', para: 220, xp: 80, once: ['ilk'],
    teklif: 'Çırak bugün gelmedi, ekmekler de fırından yeni çıktı! Dört adres var. Soğumadan yetiştirirsen hem paranı alırsın hem duamı.',
    adim: [
      { tur: 'git', yer: [-276, 322.6], ad: 'Eczane', yuk: 'ekmekler', sure: { hiz: 7.5, ek: 22 } },
      { tur: 'git', yer: [-413.9, 394.4], ad: 'Valilik', yuk: 'ekmekler', sure: { hiz: 7.5, ek: 20 } },
      { tur: 'git', yer: [-421.1, 131], ad: 'Niğde Müzesi', yuk: 'ekmekler', sure: { hiz: 7.5, ek: 20 } },
      { tur: 'git', yer: [-157.7, 139.5], ad: 'Meydanın altı', yuk: 'ekmekler', sure: { hiz: 7.5, ek: 24 } },
    ],
    son: 'Hepsi sıcacık ulaşmış, telefonlar susmuyor. Al bu da senin payın, bir somun da benden.',
  },
  {
    id: 'cay', kim: 'kadir', ad: 'Çay tepsisi', ozet: 'Tepsiyi dökmeden dört esnafa çay yetiştir.', para: 240, xp: 90, once: ['ekmek'],
    teklif: 'Bugün çırak yok, çarşı çay bekliyor! Tepsiyi eline veriyorum: dört bardak, dört esnaf. Koşarsan dökülür, köşeyi sert dönersen yine dökülür. Yetişir misin?',
    adim: [{ tur: 'tepsi', yer: [-191.3, 93.2], r: 85, adlar: ['Terzi', 'Berber', 'Saatçi', 'Kitapçı'], ad: 'Çay', sure: { hiz: 1.5, ek: 35 } }],
    son: 'Bardakların dibi bile kuru geldi! Sende çaycı bileği var. Senin çayın artık bizden.',
  },
  {
    id: 'mac', kim: 'mert', ad: 'Mahalle maçı', ozet: 'Beş penaltının üçünü at, takıma gir.', para: 150, xp: 80, once: ['kedi'], tekrar: true,
    teklif: 'Abi bize bir kişi lazım! Ama önce penaltı atacaksın, kural böyle. Yusuf kalede, çok iyi tutar. Beş vuruşta üç gol atarsan takımdasın!',
    adim: [
      { tur: 'git', yer: [-152, 314], ad: 'Saha', yaya: true, yazi: 'Topun başına geç' },
      { tur: 'penalti', saha: [-152, 314, 0.35], kaleci: GORUNUS.kaleci, ad: 'Penaltı', soz: [['Yusuf', 'Hazır mısın? Önce yönü, sonra yüksekliği seç. Köşeye atarsan zor tutarım.']] },
    ],
    son: 'Takımdasın! Yusuf küstü ama yarına geçer. Ne zaman istersen gel, top hep burada.',
  },
  {
    id: 'foto', kim: 'deniz', ad: 'Taşların hikâyesi', ozet: 'Niğde\'nin dört eski yapısını fotoğrafla.', para: 260, xp: 90, once: ['ilk'],
    teklif: 'Merhaba! Niğde\'nin eski yapıları için bir sergi hazırlıyorum. Ayağım burkuldu, makineyi sana versem dört kare çeker misin? Arabadan inip yapıya bakman yeter.',
    adim: [
      { tur: 'foto', yer: [-144.8, -181.8], bak: [-176.8, -127], ad: 'Akmedrese', bilgi: 'Akmedrese, 1409, Karamanoğulları dönemi.' },
      { tur: 'foto', yer: [-62.7, -269.9], bak: [-27.7, -218.5], ad: 'Sungurbey Camii', bilgi: 'Sungurbey Camii, 1335 dolayları.' },
      { tur: 'foto', yer: [177.2, -112.9], bak: [119.2, -141], ad: 'Alaaddin Camii', bilgi: 'Alaaddin Camii, 1223, Selçuklu dönemi.' },
      { tur: 'foto', yer: [193.9, 120.7], bak: [143.8, 156.3], ad: 'Niğde Kalesi', bilgi: 'Niğde Kalesi, şehrin tepesindeki eski bekçi.' },
      { tur: 'git', yer: [-177.2, -127.8], ad: 'Deniz', yazi: 'Makineyi Deniz\'e götür' },
    ],
    son: 'Bunlar harika olmuş! Alaaddin\'in taş kapısındaki ışığı nasıl yakaladın öyle? Sergide adın yazacak.',
  },
  {
    id: 'bilmece', kim: 'deniz', ad: 'Taşın sırrı', ozet: 'Dört bilmece, dört eski yapı. Haritada işaret yok.', para: 380, xp: 130, once: ['foto', 'kedi'],
    teklif: 'Dedemin defterinde dört bilmece buldum, hepsi Niğde\'nin eski bir yapısını anlatıyor. Yerleri yazmıyor. Sıcak soğuk oynar gibi bulacaksın. Var mısın?',
    adim: [
      { tur: 'bul', yer: [-144.5, 541.6], r: 24, ad: 'Hüdavent Hatun Türbesi', baslik: '1/4', kisa: 'Sekiz köşe, yukarıda on altı; başında sivri külah', bilmece: 'Sekiz köşeyle başlarım, yukarıda on altı olurum. Başımda sivri bir külah, 1312\'den beri bir hatunu beklerim. Ben neyim?', bilgi: 'Hüdavent Hatun Türbesi, 1312. Sekizgen gövdesi üstte on altı kenara dönüşür.' },
      { tur: 'bul', yer: [21.1, -155.2], r: 42, ad: 'Sokullu Mehmet Paşa Bedesteni', baslik: '2/4', kisa: 'Kırk sekiz dükkânlı uzun taş çarşı', bilmece: 'Kırk sekiz dükkân bir çatının altında, yetmiş altı metre boyum var. Beni bir sadrazam yaptırdı, adım onun adı. Ben neyim?', bilgi: 'Sokullu Mehmet Paşa Bedesteni, 1574 dolayı. 76,5 metre boyunda, 48 dükkânlı.' },
      { tur: 'bul', yer: [161.8, 450.3], r: 32, ad: 'Paşa Camii', baslik: '3/4', kisa: 'Dört kubbe, dördü de ayrı boy', bilmece: 'Dört kubbem var, dördü de başka boyda. Köşemde bir türbe, adım bir paşadan, yaşım 1670\'ten. Ben neyim?', bilgi: 'Murat Paşa Camii, 1670. Farklı çapta dört kubbesi, kuzeybatı köşesinde türbesi var.' },
      { tur: 'bul', yer: [166.4, 97.3], r: 48, ad: 'Niğde Kalesi ve saat kulesi', baslik: '4/4', kisa: 'Minareye benzer, ezan okumaz; saat tutar', bilmece: 'Uzaktan minare sanırlar, ama ezan okumam. Tepeden bütün şehri görür, herkese vakti söylerim. Ben neyim?', bilgi: 'Kaledeki saat kulesi, 1901-02. Gövdesi ongendir, minareyi andırır.' },
    ],
    son: 'Dördünü de buldun! Dedem olsa seninle gurur duyardı. Bu şehrin taşları konuşuyor, dinlemeyi bilene.',
  },
  {
    id: 'comlek', kim: 'riza', ad: 'Kırılacak eşya', ozet: 'Çömlekleri kırmadan adliyenin yanındaki sergiye götür.', para: 320, xp: 110, once: ['ekmek'],
    teklif: 'Bunlar benim göz nurum, altı çömlek. Adliyenin oradaki sergiye gidecek. Çarpma, sert viraj alma. Kırık getirirsen parasını kırığına göre veririm!',
    adim: [{ tur: 'git', yer: [775.4, 446.6], ad: 'Sergi', yuk: 'comlekler', kir: true, soz: [['Rıza Dayı', 'Yavaş git, virajda iyice yavaşla. Haydi yolun açık olsun.']] }],
    son: 'Sergiden aradılar, çömlekler yerini bulmuş. Elin hafifmiş senin.',
  },
  {
    id: 'elma', kim: 'fatma', ad: 'Yola dökülen elmalar', ozet: 'Kamyondan düşen on kasayı topla, tarım müdürlüğüne yetiştir.', para: 340, xp: 110, once: ['ekmek'],
    teklif: 'Ah yavrum, kamyonun arkası açık kalmış! On kasa elma yol boyunca dökülmüş. Arabalar ezmeden topla, tarım müdürlüğündeki yarışmaya yetişsin.',
    adim: [
      { tur: 'topla', bas: [-57.9, -645], son: [221.7, -942.1], adet: 10, ad: 'elma kasası', sure: { hiz: 5, ek: 45 } },
      { tur: 'git', yer: [221.7, -942.1], ad: 'İl Tarım ve Orman Müdürlüğü', yuk: 'sandik', sureSurer: true },
    ],
    son: 'Niğde\'nin elması birinci olmuş! Bu kasa da senin olsun, yolda yersin.',
  },
  {
    id: 'kapkac', kim: 'nuri', ad: 'Kapkaççı', ozet: 'Kalede çanta çalan hırsızı koşarak yakala.', para: 400, xp: 130, once: ['foto'],
    teklif: 'Kale çevresinde bir kapkaççı var, ekiplerim yetişemiyor. Sen buraları iyi biliyorsun. Bulursan peşini bırakma, ben arkadan gelirim.',
    adim: [
      { tur: 'git', yer: [139.9, 161.5], ad: 'Niğde Kalesi', yazi: 'Kaleye git' },
      { tur: 'yakala', bas: [139.9, 161.5], son: [-413.9, 394.4], kisi: HIRSIZ, ad: 'Kapkaççı', soz: [['Bir kadın', 'İmdat, çantam! Şu siyah tişörtlü aldı, aşağı kaçıyor!']] },
      { tur: 'git', yer: [-413.9, 394.4], ad: 'Komiser Nuri', yazi: 'Çantayı Komiser Nuri\'ye götür', soz: [['Kapkaççı', 'Tamam tamam, al çantayı! Amma koştun be.']] },
    ],
    son: 'Eline sağlık. Çantanın sahibi teşekkür ediyor. Polis okulunu hiç düşündün mü?',
  },
  {
    id: 'dolmus', kim: 'veli', ad: 'Direksiyon sende', ozet: 'Dolmuşu sür, beş durakta yolcu al.', para: 420, xp: 140, once: ['comlek'], arac: 4, bas: [61.7, 501.7],
    teklif: 'Bizim şoförün düğünü var, hat boş kaldı! Beş durak yaparsın. Dolmuş uzundur, virajı geniş al. Durağa tam yanaş ki yolcu yola inmesin.',
    adim: [
      { tur: 'durak', no: 10, binen: 3, sure: { hiz: 6, ek: 40 } },
      { tur: 'durak', no: 11, binen: 2, inen: 1, sure: { hiz: 6, ek: 30 } },
      { tur: 'durak', no: 12, binen: 3, inen: 1, sure: { hiz: 6, ek: 30 } },
      { tur: 'durak', no: 13, binen: 2, inen: 2, sure: { hiz: 6, ek: 30 } },
      { tur: 'durak', no: 14, binen: 0, inen: 6, sure: { hiz: 6, ek: 30 }, ad: 'Son durak' },
    ],
    son: 'Hiç şikâyet gelmedi, bu bizim hatta rekor! Ne zaman istersen direksiyon senin.',
  },
  {
    id: 'dugun', kim: 'veli', ad: 'Düğün konvoyu', ozet: 'Gelin arabasını sür, konvoyu koparma, halayda yerini al.', para: 500, xp: 170, once: ['dolmus'], tekrar: true,
    teklif: 'Bizim şoförün düğünü bugün! Gelin arabası sensin. Arkanda üç araba var, hepsi korna çalacak. Çok basarsan kopar giderler. Meydanda davul zurna hazır.',
    adim: [
      { tur: 'konvoy', yer: [-111.9, 252.3], ad: 'Meydan', yazi: 'Konvoyu meydana götür', boyalar: [[0.88, 0.88, 0.87], [0.55, 0.05, 0.06], [0.5, 0.52, 0.55]], soz: [['Kâhya Veli', 'Haydi bismillah! Kornalara aldırma, âdettir. Arkadakileri gözden kaçırma.']] },
      { tur: 'git', yer: [-92, 257], ad: 'Halay', yaya: true, yazi: 'Arabadan in, halaya katıl' },
      { tur: 'halay', saha: [-92, 257, 0.3], cumle: 7, ad: 'Halay', konuk: ['damat', 'gelin', 'ben', 'veli', 'zehra', 'hasan'], soz: [['Kâhya Veli', 'Gel gel, ortaya gel! Davulu dinle, ok çizgiye gelince o yöne bas.']] },
    ],
    son: 'Helal olsun be! Gelin de damat da seni konuşuyor. Bundan sonra düğünlerin baş şoförü sensin.',
  },
  {
    id: 'yaris', kim: 'selim', ad: 'Gece etabı', ozet: 'Kapılardan geç, en iyi süreyi yap.', para: 450, xp: 140, once: ['comlek'], saat: 21.5, tekrar: true,
    teklif: 'Gece etabına var mısın? Gardan çık, kapıların hepsinden geç, yine garda bitir. Yolda başkaları da var, kimseye çarpma. Altın süreyi geçen daha çıkmadı.',
    adim: [{ tur: 'kapilar', yol: [[593.1, -220.4], [392.4, 344.4], [139.9, 161.5], [115.3, -146.6], [560, -205]], ad: 'Gece etabı' }],
    son: 'Sen bu yolları ezberlemişsin! Lastikler hâlâ sıcak.',
  },
  {
    id: 'takip', kim: 'elif', ad: 'Gizli takip', ozet: 'Beyaz arabayı fark ettirmeden izle.', para: 480, xp: 150, once: ['kapkac'],
    teklif: 'Yavaş konuş! Kardeşim günlerdir akşamları kayboluyor. Şu beyaz arabada. Peşine takıl ama fazla yaklaşma, seni görürse kaçar.',
    adim: [
      { tur: 'takip', bas: [775.4, 446.6], son: [139.9, 161.5], boya: [0.9, 0.9, 0.89], ad: 'Beyaz araba' },
      { tur: 'git', yer: [139.9, 161.5], r: 40, ad: 'Niğde Kalesi', yazi: 'Yanına yaklaş, ne yaptığına bak' },
    ],
    son: 'Ne? Bana sürpriz doğum günü mü hazırlıyormuş! Hiçbir şey bilmiyormuş gibi yapacağım. Sen de çağrılısın.',
  },
  {
    id: 'ilac', kim: 'murat', ad: 'Acil ilaç', ozet: 'İlacı hastaneye zamanında yetiştir.', para: 550, xp: 170, once: ['yaris'],
    teklif: 'Hastaneden aradılar, bu ilaç şehirde bir tek bizde kalmış. Dört kilometre var. Hızlı ol ama kırmızıda durmayı unutma, kaza yaparsan hiç ulaşmaz.',
    adim: [
      { tur: 'git', yer: [-2712.5, 191.2], ad: 'Niğde Eğitim ve Araştırma Hastanesi', yuk: 'ilac', sure: { hiz: 9, ek: 45 } },
      { tur: 'git', yer: [-2716.3, 150], ad: 'Hastane kapısı', yaya: true, elde: 'ilac', sureSurer: true, yazi: 'İlacı koşarak kapıya götür' },
    ],
    son: 'Tam zamanında! Doktor bizzat aradı, hasta iyiymiş. Sana bir can borçlandılar.',
  },
  {
    id: 'final', kim: 'hasan', ad: 'Meydanda şenlik', ozet: 'Herkes bir arada: sahneyi kur, ozanı yetiştir, geceyi başlat.', para: 1000, xp: 300, once: ['ekmek', 'foto', 'elma', 'dolmus', 'takip', 'ilac'], sahne: true,
    teklif: 'Bütün şehir seni konuşuyor evlat. Bu akşam meydanda şenlik var ama ses düzeni yok, ozan yolda kaldı. Bunu senden başkası toparlayamaz.',
    adim: [
      { tur: 'git', yer: [221.7, -942.1], ad: 'Ses düzeni', esya: 'hoparlorler', yazi: 'Hoparlörleri al' },
      { tur: 'git', yer: [-111.9, 252.3], ad: 'Meydan', yuk: 'hoparlorler', kir: true, soz: [['Hasan Usta', 'Aldın mı? Aman hoparlörlere dikkat, kiralık onlar!']] },
      { tur: 'git', yer: [593.1, -220.4], ad: 'Niğde Garı', kisi: OZAN, yazi: 'Ozanı gardan al', sure: { hiz: 8.5, ek: 30 }, soz: [['Hasan Usta', 'Sahne tamam. Şimdi ozan! Garda bekliyor, konser birazdan başlayacak.']] },
      { tur: 'git', yer: [-111.9, 252.3], ad: 'Meydan', sure: { hiz: 8.5, ek: 30 }, soz: [['Ozan', 'Sazım yanımda. Bas gaza dostum, Niğde bizi bekliyor!']] },
      { tur: 'kutla', saat: 21, sn: 26, konuk: [OZAN, 'zehra', 'riza', 'fatma', 'deniz', 'nuri', 'elif', 'selim'], soz: [['Hasan Usta', 'Geldiler! Işıkları yakın. Bu gece senin gecen evlat.']] },
    ],
    son: 'İlk geldiğin günü hatırlıyorum, yolu bile sorarak bulmuştun. Şimdi Niğde seni tanıyor. Hoş geldin, bizden biri oldun.',
  },
];

export const SEVIYELER = [[0, 'Acemi'], [120, 'Çırak'], [330, 'Şoför'], [600, 'Usta şoför'], [900, 'Kaptan'], [1300, 'Niğde\'nin tanıdığı'], [1900, 'Gece kuşu'], [2700, 'Asfaltın hâkimi'], [3800, 'Efsane']];

// tur: docs/arabamodel.js sırası (gücü, hızı ve tutuşu docs/fizik.js); dingil m; kirilma: yükün sarsıntıdan etkilenmesi, ucret: taksi ücretinin katı
export const ARACLAR = [
  { tur: 0, ad: 'Sedan', ozet: 'İlk göz ağrın', para: 0, dingil: 2.8, kirilma: 1, ucret: 1 },
  { tur: 5, ad: 'Kuvvetli coupe', ozet: 'Sekiz silindir, 415 beygir, arkadan itişli', para: 0, dingil: 2.84, kirilma: 1.15, ucret: 1 },
  { tur: 1, ad: 'Küçük araba', ozet: 'Çevik, önden çekişli, hızlı', para: 1200, seviye: 1, dingil: 2.6, kirilma: 1, ucret: 1 },
  { tur: 3, ad: 'Hafif ticari', ozet: 'Yükü az sarsar', para: 2000, seviye: 2, dingil: 2.78, kirilma: 0.55, ucret: 1.1 },
  { tur: 2, ad: 'Minibüs', ozet: 'Taksi ücreti bir buçuk kat', para: 3500, seviye: 3, dingil: 3.5, kirilma: 0.9, ucret: 1.5 },
];
export const DOLMUS_ARAC = { tur: 4, ad: 'Dolmuş', dingil: 3.9, kirilma: 1, ucret: 1 };
export const RENKLER = [['Mavi', [0.09, 0.24, 0.52]], ['Sarı', [0.9, 0.62, 0.05]], ['Kırmızı', [0.55, 0.05, 0.06]], ['Beyaz', [0.88, 0.88, 0.87]], ['Siyah', [0.06, 0.062, 0.07]], ['Yeşil', [0.07, 0.27, 0.15]]];
export const BOYA_PARA = 150;
// Her araba için ayrı ayrı, üç basamak
export const GELISTIRME = [['motor', 'Motor', 'Daha güçlü çekiş ve son hız'], ['lastik', 'Lastik', 'Virajda daha çok tutuş'], ['fren', 'Fren', 'Daha kısa duruş'], ['nitro', 'Nitro', 'Daha büyük tüp']];
export const GELISTIRME_PARA = [350, 900, 2000];
export const TAMIR_PARA = 1.5; // ₺, hasarın her yüzdesi

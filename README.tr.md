<div align="center">

<img src="public/favicon.svg" width="88" height="88" alt="Atmosphere Atlas logosu: yörünge içinde bir gezegen">

# Atmosphere Atlas

**Explore the Weather of Earth**

Tarayıcıda çalışan sinematik 3D hava atlası. Dünya'da bir yer seçin, tek ve kesintisiz bir uçuşla oraya gidin, sahne o yerin gerçek havasına dönüşsün.

[![CI](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/deploy.yml)
[![Sürüm](https://img.shields.io/github/package-json/v/cumalibilgic/atmosphere-atlas?label=s%C3%BCr%C3%BCm&color=4a93e6)](package.json)
[![Lisans: MIT](https://img.shields.io/github/license/cumalibilgic/atmosphere-atlas?label=lisans&color=4a93e6)](LICENSE)

**[Canlı demoyu aç](https://cumalibilgic.github.io/atmosphere-atlas/)** · [English](README.md)

</div>

![Kapalı bir günde New York, güneş alan Dünya ve 24 saatlik tahmin](docs/screenshot-explore.webp)

## Canlı demo

**<https://cumalibilgic.github.io/atmosphere-atlas/>** hesap veya API anahtarı istemez.

[![32 saniyelik demo: dünya turu iki durağa uçar, rüzgâr katmanı jet akımına çıkar, Zaman Makinesi Yakutsk'u 1976 ve 2026 için karşılaştırır](docs/demo.webp)](docs/demo.mp4)

<sub>Çalışan uygulamada, canlı veriyle kaydedildi. <a href="docs/demo.mp4">Daha net MP4 sürümü</a>.</sub>

## Öne çıkanlar

- **Sinematik Dünya:** Gece ve gündüz sınırı gerçek UTC zamanına göre çizilir. Kamera her şehre tek hareketle uçar; uçuşun ortasında başka şehir seçmek görüntüyü sıçratmaz.
- **Weather Cinema:** Güneş, yağmur, kar, sis, fırtına ve gece sahnelerini bulut oranı, yağış, rüzgâr, günün saati ve ay evresi belirler.
- **Küresel katmanlar:** Sıcaklık, rüzgâr, bulut örtüsü ve yağış, NOAA GFS modelinin 0,5° küresel ızgarasından gelir.
- **Atmosfer seviyeleri:** Rüzgâr katmanı 10 metreden 850, 700, 500, 250 ve 100 hPa seviyelerine çıkar. Zeminin seviyeden yüksek olduğu yerler boş bırakılır.
- **Dünya turu:** 24 örnek şehrin güncel havasından en çok yedi durak seçilir ve sırayla gezilir. Tur duraklatılabilir, ileri ve geri alınabilir; hareket azaltma açıkken kendiliğinden ilerlemez.
- **Zaman Makinesi:** 2 Ocak 1940'tan bu yana seçtiğiniz gün, arşivdeki en yeni yılın aynı günüyle karşılaştırılır. 31 günlük sıcaklık grafiği hareketlidir.
- **Hava hikâyesi:** Önünüzdeki saatleri anlatan kısa Türkçe veya İngilizce metin. Dil modeli değil, saatlik tahmine uygulanan sabit kurallar yazar.
- **Tahmin:** 24 saatlik çizelge, 7 günlük tahmin, güneş yolculuğu ve Avrupa hava kalitesi indeksi.
- **Keşif:** Üç şehre kadar karşılaştırma, favoriler, "Beni şaşırt" ve son 12 yerin geçmişi.

![Québec'te kar yağarken hava paneli](docs/screenshot-weather.webp)

![Amerika üzerinde 250 hPa rüzgârı ve jet akımları](docs/screenshot-wind.webp)

![Dünya turu, örnek havuzun en soğuk yeri Yakutsk'ta: −43°C](docs/screenshot-tour.webp)

![Zaman Makinesi: 8 Aralık 1976 ve 2026'da New York](docs/screenshot-past.webp)

| Mobil ilk ekran | Rüzgâr seviyeleri | Dünya turu |
| :---: | :---: | :---: |
| <img src="docs/screenshot-mobile.webp" width="260" alt="Arama, kompakt Dünya, şehir, sıcaklık ve hava durumu"> | <img src="docs/screenshot-mobile-layers.webp" width="260" alt="Açık katman menüsü, altı rüzgâr seviyesi ve lejant"> | <img src="docs/screenshot-mobile-tour.webp" width="260" alt="Gezinme çubuğunun üzerinde tur oynatıcısı"> |

## Kurulum

Node.js 22.12 veya üzeri gerekir.

```bash
git clone https://github.com/cumalibilgic/atmosphere-atlas.git
cd atmosphere-atlas
npm ci
npm run dev       # http://localhost:5173
npm test          # birim testleri
npm run build     # dist/ klasörüne üretim sürümü
```

WebGL olmayan tarayıcılardaki 2D görünümü denemek için adrese `?renderer=2d` ekleyin.

## GitHub Pages'te yayınlama

1. Depoyu fork'layın veya kendi deponuza gönderin.
2. **Settings → Pages** altında **Source** alanını **GitHub Actions** yapın.
3. `main` dalına push edin. [Yayın akışı](.github/workflows/deploy.yml) testleri çalıştırır, siteyi derler ve yayınlar.

Paylaşım görseli [docs/branding/social-preview.png](docs/branding/social-preview.png) dosyasıdır. GitHub bunu depodan kendisi almaz; **Settings → General → Social preview** altından bir kez elle yüklenmesi gerekir. [Nasıl üretildiği](docs/branding/README.md).

## Veri, gizlilik ve sınırlar

- Şehir verileri [Open-Meteo](https://open-meteo.com/) servisinden gelir (CC BY 4.0). Ücretsiz API ticari olmayan kullanım içindir.
- Tüm değerler hava modellerinden gelir, istasyon ölçümü değildir. Şehir paneli ile küresel katmanlar farklı modeller kullandığı için ayrışabilir.
- Zaman Makinesi [ERA5](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels) yeniden analizini (Copernicus, ECMWF) Open-Meteo üzerinden kullanır. Izgara yaklaşık 25 km'dir ve en yeni günler yaklaşık beş gün gecikir. Tek bir gün veya ay iklim değişikliğini göstermez.
- Basınç seviyelerinin yükseklikleri ortalamadır; gerçek yükseklik havaya göre değişir.
- Küresel katmanlar en yakın üç saatlik adımı gösterir; radar veya canlı ölçüm değildir.
- Varsayılan bulutlar dekoratiftir ve bir katman açıkken gizlenir.
- Hesap, çerez veya izleyici yoktur. Seçtiğiniz yerin koordinatları ve Zaman Makinesi'ndeki tarih Open-Meteo'ya gönderilir. "Konumumu kullan" yalnızca basınca izin ister; konumunuz kaydedilmez ve adrese yazılmaz.
- Sisteminiz hareketi azaltmayı istiyorsa animasyonlar kapalı başlar.

Mimari, veri kaynakları ve lisansların tamamı [İngilizce README](README.md) dosyasındadır.

## Lisans

[MIT](LICENSE) © Cumali Bilgiç

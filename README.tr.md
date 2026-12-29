# Atmosphere Atlas

**Explore the Weather of Earth.** Etkileşimli 3D Dünya üzerine kurulu canlı hava atlası: bir yer seçin, Dünya oraya dönsün ve panel o şehrin gökyüzüne açılan bir pencereye dönüşsün.

[English README](README.md)

![Ana ekran](docs/screenshot-explore.png)

**Canlı demo:** <https://cumalibilgic.github.io/atmosphere-atlas/>

## Öne çıkanlar

- **Sinematik Dünya:** ince saçılımlı atmosfer, gerçek UTC zamanından hesaplanan gece-gündüz sınırı ve kesintisiz kamera uçuşları.
- **Weather Cinema:** güneş, yağmur, kar, sis, fırtına ve gece sahneleri. Bulut oranı, yağış, rüzgâr, günün saati ve ay evresi gerçek veriden gelir.
- **Hava hikâyesi:** saatlik tahminden üretilen, ihtimalleri belirten kısa Türkçe ve İngilizce metin.
- **Küresel katmanlar:** NOAA GFS modelinin tam küresel ızgarasından sıcaklık, rüzgâr, bulut örtüsü ve yağış.
- **Keşif:** favoriler, şehir karşılaştırma, "Beni şaşırt" ve son 12 yerin geçmişi.

![Küresel rüzgâr katmanı](docs/screenshot-wind.png)

## Yerelde çalıştırma

Node.js 22.12 veya üzeri gerekir.

```powershell
npm install
npm run dev
npm test
npm run build
npm run preview
```

## GitHub Pages'te yayınlama (PowerShell)

1. GitHub'da `atmosphere-atlas` adında boş bir repository oluşturun.
2. Proje klasöründe:

   ```powershell
   git init -b main
   git add .
   git commit -m "Atmosphere Atlas"
   git remote add origin https://github.com/cumalibilgic/atmosphere-atlas.git
   git push -u origin main
   ```

3. GitHub'da **Settings → Pages → Source** alanında **GitHub Actions** seçin.
4. **Actions** sekmesini açın. İlk çalışma 3. adımdan önce başladığı için hata verdiyse **Deploy to GitHub Pages** akışını yeniden çalıştırın.

## Bilmeniz gerekenler

- Veriler [Open-Meteo](https://open-meteo.com/) servisinden canlı alınır (CC BY 4.0). Ücretsiz API ticari olmayan kullanım içindir.
- Değerler hava modellerinden gelir; yer istasyonu ölçümü değildir.
- Küresel katmanlar [NOAA GFS](https://registry.opendata.aws/noaa-gfs-bdp-pds/) model tahminidir; canlı ölçüm veya radar değildir. En yakın üç saatlik adımı gösterir ve şehir panelinden farklı bir modele dayandığı için değerler ayrışabilir. Veri yalnızca katman açılınca indirilir.
- Varsayılan bulut katmanı dekoratiftir ve küresel katman açıkken gizlenir. Gündüz ve gece sınırı ise gerçek UTC zamanından hesaplanır.
- "Konumumu kullan" yalnızca düğmeye basınca izin ister. Konumunuz hava verisi için Open-Meteo'ya gönderilir; kaydedilmez ve URL'ye yazılmaz.
- Sisteminiz hareketi azaltmayı istiyorsa animasyonlar kapalı başlar; ayarlardan açabilirsiniz.

Mimari, lisanslar ve sınırlamalar için [İngilizce README](README.md) dosyasına bakın.

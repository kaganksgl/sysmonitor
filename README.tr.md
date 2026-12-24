# sysmonitor

[English](README.md)

Bilgisayarının durumunu masaüstünde gösteren küçük bir Windows widget'ı: CPU, RAM, disk, ağ, GPU ve pil.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots.png">
  <img src="docs/demo.tr.webp" alt="Widget kullanımda: ana sayfa, CPU ve ağ sayfaları, renk temaları, kendi renklerini seçme ve mini mod">
</picture>

<sub>Gerçek widget, örnek verilerle kaydedildi.</sub>

- Masaüstünde, pencerelerinin arkasında durur; Win+D'ye basınca da görünür kalır
- Her bölüm için ayrı sayfa: son 60 ölçümün grafikleri, en çok CPU ve RAM kullanan programlar
- 16 renk teması ya da kendi renklerin, ayarlanabilir saydamlık ve blur
- İstersen her zaman üstte, istersen seçtiğin bir kısayolla öne gelir
- Dört boyut ve her şeyi tek satırda gösteren mini mod
- Türkçe ve İngilizce
- İsteğe bağlı bildirimler: CPU ya da RAM uzun süre yüksek kalınca, sistem sürücüsü dolmak üzereyken

## Kurulum

1. [Releases](https://github.com/kaganksgl/sysmonitor/releases) sayfasından `sysmonitor_…_x64-setup.exe` dosyasını indir.
2. Çalıştır. Yalnızca senin kullanıcına kurulur, yönetici izni istemez.

Kurulum dosyası ücretli bir sertifikayla imzalı olmadığı için Windows "Bilgisayarınızı korudu" uyarısı gösterebilir. Dosyayı yukarıdaki sayfadan indirdiysen **Ek bilgi → Yine de çalıştır**'ı seç. Dosyayı aynı sayfadaki `SHA256SUMS.txt` ile karşılaştırabilirsin:

```powershell
Get-FileHash .\sysmonitor_*_x64-setup.exe
```

Windows 11'de (64 bit) geliştirildi ve denendi. Windows 10'da da çalışması beklenir, orada pencere köşeleri düz görünür; bu denenmedi.

## Kullanım

- **Taşımak için** üst ya da alt kenarından sürükle. Yerini hatırlar.
- **Bir karta tıklayınca** sayfası açılır. Grafiğin üzerine gelince o andaki değeri okursun. `Esc` geri döner.
- **Mini mod:** dişlinin yanındaki oklar widget'ı tek satıra küçültür ve geri açar.
- **Her zaman üstte** ve **klavye kısayolu** ayarlardadır. Kısayol widget'ı pencerelerinin önüne getirir, yeniden basınca kaldırır.
- **Ayarlar** sağ alttaki dişli simgesindedir. Dişlinin üstündeki nokta yeni sürüm olduğunu gösterir; tek tıkla kurulur.
- **Tepsi simgesi** (saatin yanında): tıklayınca widget'ı gösterir ya da gizler; sağ tıkta konumu sıfırlama, Windows ile başlatma ve çıkış vardır.

## Gizlilik

sysmonitor hiçbir şey toplamaz, senin ya da bilgisayarın hakkında veri göndermez. Yalnızca GitHub'a bağlanır: günde bir son sürümü sorar, bu ayarlardaki **Yeni sürümleri denetle** ile kapatılabilir. Güncellemeyi yalnızca sen düğmeye basınca indirir ve ancak imzası gerçekse kurar. Hakkında bölümündeki bağlantılar tarayıcında açılır. Pencereyi, Microsoft'un sürdürdüğü bir Windows bileşeni olan Edge WebView2 çizer; bilgisayarda yoksa kurulum onu Microsoft'tan indirir. Ayarlar `%APPDATA%\com.kagan.sysmonitor`, günlükler `%LOCALAPPDATA%\com.kagan.sysmonitor\logs` klasöründedir.

## Bilmekte fayda var

- **Yaklaşık 150–200 MB bellek kullanır.** Neredeyse tamamı pencereyi çizen WebView2'ye aittir.
- **Blur kaydırıcı değil, üç seviyedir**, çünkü Windows blur şiddetini ayarlamaya izin vermez.
- **Tam yükte CPU %100'ün altında kalabilir.** Düşük güçlü çekirdekleri olan işlemcilerde Windows bu çekirdekleri uyutur.
- **Sıcaklık gösterilmez.** Windows bunu yalnızca yönetici olarak çalışan ya da kendi sürücüsü olan programlara verir.

Geliştirme ve sürüm yayınlama adımları [İngilizce README](README.md#develop) içindedir.

## Lisans

[MIT](LICENSE). Birlikte gelen [Oxanium](https://github.com/sevmeyer/oxanium) yazı tipi [SIL Open Font License](public/licenses/Oxanium-OFL.txt) ile dağıtılır.

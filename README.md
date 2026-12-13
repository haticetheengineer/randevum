# Randevum

Supabase kullanan, Electron ile masaüstünde çalışan randevu yönetim sistemi.
Örnek veri: üç çalışanlı bir kuaför salonu.
Kapadokya Üniversitesi KMYO, "Yapay Zekâ Destekli Modern Yazılım Geliştirme".

## Özellikler

- **Randevu oluşturma:** müşteri, telefon, hizmet (süre ve fiyatıyla), çalışan, tarih ve saat.
  Takvimde boş bir yere tıklayınca o saate yeni randevu açılır.
- **Çakışan randevuları engelleme:** form yalnızca boş saatleri gösterir. Seçilen saat doluysa
  en yakın boş yerleri (başka çalışanlar dahil) önerir. Aynı anda iki bilgisayardan aynı saat
  alınmaya çalışılırsa veritabanındaki kural da engeller.
- **Hatırlatma bildirimleri:** randevudan 10, 15, 30 ya da 60 dakika önce masaüstü bildirimi.
  Aynı randevu için iki kez bildirim gelmez (uygulama kapanıp açılsa bile).
- **Günlük ve haftalık takvim:** günlük görünümde her çalışanın kendi sütunu; haftalık görünümde
  her gün içinde çalışan başına bir şerit. Kırmızı çizgi şu anı gösterir. Pazar kapalıdır.
- Durumlar: Bekliyor, Geldi, Gelmedi, İptal. İptal edilen randevunun saati yeniden boşalır.
- Küçük ay takvimi, çalışanları gizleme/gösterme, günlük doluluk oranı, "sıradaki randevu" kartı
- Klavye: ← → ile önceki/sonraki gün ya da hafta
- İşletim sistemi koyu moddaysa koyu tema

## Çakışma iki katmanda engellenir

1. **Uygulamada** (`src/takvim.js` → `cakisiyorMu`, `bosSaatler`, `randevuGecerliMi`):
   kullanıcı dolu bir saati hiç seçemez; seçerse kimle çakıştığı söylenir.
2. **Veritabanında** (`supabase/kurulum.sql` → `exclude using gist`):
   aynı çalışanın iptal edilmemiş iki randevusunun zaman aralıkları kesişemez.
   İki resepsiyon görevlisi aynı saniyede aynı saati kaydetmeye çalışırsa ikincisi
   `23P01` hatası alır; uygulama bunu "Bu saat az önce doldu" diye gösterir.

Neden ikisi birden? Uygulamadaki kontrol hızlı ve kullanıcı dostudur ama o anki listeye bakar;
liste birkaç saniye eskiyse yanılabilir. Son sözü her zaman veritabanı söyler.

Aralıklar `[başlangıç, bitiş)` biçimindedir: 10:00–10:30 ile 10:30–11:00 çakışmaz.

## Gereksinimler

- Node.js 26 LTS (en az 22.12)
- Bir Supabase projesi (diğer ders projeleriyle aynı proje olabilir; tablo adları `randevum_` ile başlar)

## Kurulum

1. Bağımlılıkları kur:
   ```
   npm install
   ```
2. Supabase'te `supabase/kurulum.sql` dosyasını SQL Editor'de çalıştır.
   Çalışanlar, hizmetler ve bu hafta ile gelecek haftanın randevuları oluşur.
3. `.env.example` dosyasını kopyala, adını `.env` yap ve kendi Supabase URL'ini ve publishable anahtarını yaz.

## Çalıştırma

```
npm start
```

macOS ilk bildirimde izin isteyebilir: Sistem Ayarları → Bildirimler → Randevum (geliştirme sırasında "Electron").

## Testler

```
npx vitest
```

Tek seferlik çalıştırmak için: `npx vitest run`

## Paketleme

```
npm run dist
```

## Proje yapısı

| Dosya | Görevi |
| --- | --- |
| `main.js` | Electron ana süreci: pencereyi açar, `.env` dosyasını okur |
| `preload.js` | Sayfa ile ana süreç arasındaki güvenli köprü |
| `index.html` | Sol panel, takvim, randevu formu ve ayrıntı penceresi |
| `style.css` | Görünüm, açık ve koyu tema |
| `app.js` | Takvimi çizer, Supabase ile konuşur, hatırlatmaları gönderir |
| `src/takvim.js` | Saat/tarih hesapları, çakışma, boş saatler, yerleşim, hatırlatma, özetler |
| `tests/takvim.test.js` | `src/takvim.js` testleri |
| `supabase/kurulum.sql` | Tablolar, çakışma kuralı, güvenlik kuralları, deneme verisi |

## Güvenlik notları

- `.env` dosyası GitHub'a gönderilmez (`.gitignore` içinde).
- Uygulamaya yalnızca **publishable** anahtar konur. `sb_secret_` ile başlayan anahtar asla uygulamaya girmez.
- Müşteri telefonları kişisel veridir. `supabase/kurulum.sql` içindeki kurallar ders için açıktır
  (giriş yapmadan herkes okuyup yazabilir); gerçek bir salonda mutlaka kullanıcı girişi ve
  `auth.uid()` ile sınırlandırılmalı, deneme verisindeki numaralar da uydurmadır.

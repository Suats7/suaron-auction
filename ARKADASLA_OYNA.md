# SUARON AUCTION — Arkadaşla Özel Oyun Rehberi

Bu başlatıcı, uygulamayı herkese açık bir web sitesine yüklemeden **yalnızca arkadaşınla özel olarak** oynaman için hazırlandı.

## Tek Tıkla Başlatma

1. Masaüstündeki **`SUARON Arkadaşla Oyna`** kısayoluna çift tıkla (veya proje klasöründeki [`Arkadasla-Oyna.cmd`](Arkadasla-Oyna.cmd) dosyasını çalıştır; terminalden `npm run play:friend` komutu da aynı işi yapar).
2. Açılan menüden bağlantı modunu seç:
   - **`1` — Uzaktan İnternetten Oyna (Önerilen):**
     - Farklı evlerdeki / şehirlerdeki arkadaşlar için geçici, şifreli (`https://...trycloudflare.com` veya `https://...lhr.life`) tek oturumluk link oluşturur.
     - **Otomatik 2 aşamalı bağlantı:** Önce Cloudflare Quick Tunnel (`cloudflared.exe`) denenir; Cloudflare hesapsız kota/yoğunluk (`429`) nedeniyle yanıt vermezse Windows'un yerleşik OpenSSH aracı (`ssh.exe`) üzerinden otomatik olarak **`localhost.run`** yedeğine geçer.
     - İstersen doğrudan yedek tüneli zorlamak için terminalden `npm run play:friend -- --mode=tunnel --provider=lhr` çalıştırabilirsin.
     - Link otomatik olarak panoya kopyalanır ve tarayıcı açılır; Cloudflare aracı `tools/cloudflared.exe` altında hazır tutulur.
   - **`2` — Aynı Wi-Fi veya Tailscale Üzerinden Oyna:**
     - Aynı modemdeysen sana yerel ağ adresini (`http://192.168.x.x:3001`), Tailscale VPN açıksa özel `http://100.x.y.z:3001` adresini verir.
     - *Not:* Aynı Wi-Fi'da ilk kez açarken Windows Güvenlik Duvarı `Node.js` için izin isterse **"Özel ağlar"** seçeneğine izin ver.

## Oyun İçi Akış (2 Dakika)

1. Tarayıcıda **Online Oda Oluştur** butonuna tıkla; kategori ve senaryonu seç.
2. Çıkan **Davet Linki** butonuna basıp linki (veya oda kodunu) arkadaşına gönder.
3. Arkadaşın linke tıkladığında doğrudan lobiye düşer; kartları ve açık artırmayı gerçek zamanlı senkron şekilde oynarsınız.
4. Oyun bitince siyah terminal penceresini kapat — geçici HTTPS tüneli anında kapanır.

## Gizlilik ve Güvenlik Garantileri

- Başlatıcı her açılışta bellekte tek kullanımlık 64 karakterlik rastgele `ADMIN_API_KEY` üretir (`NODE_ENV=production` ile birlikte). Arkadaşın dahil hiç kimse dosya yükleyemez (`/api/uploads`) veya yönetici havuzlarını değiştiremez.
- Uzaktan modda sunucu yalnızca `127.0.0.1` üzerinde dinler; dış dünya sadece açık kaldığı sürece geçici şifreli HTTPS tüneli (`cloudflared` veya `localhost.run`) üzerinden erişir.
- Bu mod, masaüstü uygulamasının veritabanından (`%APPDATA%`) ayrı olarak `server/data/suaron.db` dosyasını kullanır; iki sürüm birbirini kilitlemez.

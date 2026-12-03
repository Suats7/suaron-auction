# SUARON AUCTION — Arkadaş Grubu İçin Özel Canlıya Alma Rehberi

Bu paket, oyunu **7/24 telefondan ve bilgisayardan kesintisiz** oynayabileceğin; ama arama motorlarının indexlemediği (`noindex` + `robots.txt`) ve yalnızca belirlediğin **`ACCESS_PASSCODE`** şifresini bilen arkadaşlarının girebildiği özel web yayınıdır.

---

## Seçenek A — Render.com ile Ücretsiz 5 Dakikada Canlıya Alma (Önerilen)

> *Not:* Vercel, Netlify veya GitHub Pages Socket.IO ve SQLite çalıştırmadığı için uygun değildir. Projede hazır [`render.yaml`](render.yaml) ve [`Dockerfile`](Dockerfile) Render ile birebir uyumludur.

1. Bu proje klasörünü **private (özel)** bir GitHub deposuna yükle (`.env` ve `tools/` zaten `.gitignore` içindedir, asla yüklenmez).
2. [dashboard.render.com](https://dashboard.render.com) üzerinde ücretsiz hesap aç -> **New +** -> **Blueprint** seç ve private GitHub deponu bağla.
3. Render `render.yaml` dosyasını otomatik okuyacak ve senden sadece **`ACCESS_PASSCODE`** isteyecek (`ADMIN_API_KEY` otomatik üretilir):
   - `ACCESS_PASSCODE` alanına arkadaş grubun için ortak bir şifre yaz (ör. `muco-suaron-2026`).
4. **Apply / Deploy**'a bas. ~3–4 dakika içinde sana `https://suaron-auction-private.onrender.com` benzeri kalıcı HTTPS linkini verir.

### Ücretsiz Render Planında Bilmen Gerekenler
- 15 dakika kimse siteye girmezse Render uyku moduna geçer; ilk açılış ~30 saniye sürer, ardından oyun süresince tam hızla çalışır.
- Ücretsiz planda disk geçici olduğu için sunucu yeniden uyandığında eski oda kayıtları sıfırlanır; ancak 10 kategori / 10.000 kartlık havuz sunucu açılışında otomatik olarak yeniden kurulur.

---

## Seçenek B — Railway / Fly.io / Kendi VPS'in (Docker ile Kalıcı Veri)

7/24 uyumasız çalışma ve kalıcı SQLite maç geçmişi / portre önbelleği için herhangi bir Docker sunucusunda çalıştırabilirsin:

```bash
docker build -t suaron-auction .
docker run -d \
  --name suaron-auction \
  --restart unless-stopped \
  -p 3001:3001 \
  -v suaron-data:/data \
  -e ACCESS_PASSCODE="arkadas-grubu-sifresi" \
  -e ADMIN_API_KEY="$(openssl rand -hex 32)" \
  suaron-auction
```

---

## Arkadaşın Nasıl Bağlanır?

1. Canlı linki (`https://....onrender.com`) aç, **`ACCESS_PASSCODE`** şifreni gir (tarayıcıda **30 gün** boyunca hatırlanır).
2. **Online Oda Oluştur** -> açılan lobideki davet linkini (`?join=ODAKODU`) arkadaşın Müco'ya at.
3. Müco linki açtığında şifre ekranını bir kez geçer geçmez otomatik olarak **Oda Kodu** penceresine düşer ve hemen maça katılır.
4. İşin bitince sağ alttaki **Çıkış / Kilitle** butonuyla oturumu kilitleyebilirsin.

---

## Güvenlik ve Gizlilik Özeti

- **Çift Katmanlı Koruma:** `ACCESS_PASSCODE` girilmeden hiçbir `/api/*` uç noktası, `/uploads/*` ve Socket.IO bağlantısı kabul edilmez (`401` / `ACCESS_REQUIRED`). Oturum HMAC-SHA256 imzalı `HttpOnly` çerezle doğrulanır.
- **Arama Motoru Engeli:** `NO_INDEX=true` ile her yanıta `X-Robots-Tag: noindex, nofollow, noarchive`, HTML'e `noindex, nofollow` ve `/robots.txt` dosyasına `Disallow: /` eklenir.
- **Yönetici Kilidi:** `ADMIN_API_KEY` olmadan misafirler dosya yükleyemez veya kategori/karakter havuzunu değiştiremez.

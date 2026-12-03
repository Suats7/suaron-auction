import { randomInt } from 'node:crypto';
import type { ScenarioOption } from '@suaron/shared';

export const BUILT_IN_SCENARIOS: readonly ScenarioOption[] = [
  // Tarihi Liderler ve Dâhiler
  {
    id: 'hist-field-battle',
    categorySlug: 'tarihi-liderler',
    title: 'Tarihin En Büyük Meydan Savaşı',
    description: 'Açık arazide iki ordu karşı karşıya! Manevra, moral ve taktikle üstün kadroyu kur.',
  },
  {
    id: 'hist-impossible-siege',
    categorySlug: 'tarihi-liderler',
    title: 'İmkânsız Kale Kuşatması',
    description: 'Aylarca sürecek zorlu kuşatma; mühendislik, sabır ve lojistik kurmayların ellerinde.',
  },
  {
    id: 'hist-empire-rebuild',
    categorySlug: 'tarihi-liderler',
    title: 'Sıfırdan Medeniyet Kurma',
    description: 'Boş bir kıtada sıfırdan devlet, hukuk, bilim ve eğitim düzeni inşa ediliyor.',
  },
  {
    id: 'hist-winter-campaign',
    categorySlug: 'tarihi-liderler',
    title: 'Dondurucu Kış Seferi',
    description: 'Zorlu iklimde ikmal hatlarını ayakta tutabilecek en dirençli liderleri seç.',
  },
  {
    id: 'hist-naval-armada',
    categorySlug: 'tarihi-liderler',
    title: 'Büyük Deniz Armadası Kapışması',
    description: 'Açık deniz hâkimiyeti için amiral zekâsı, rüzgâr okuma ve filo disiplini şart.',
  },
  {
    id: 'hist-diplomacy-summit',
    categorySlug: 'tarihi-liderler',
    title: 'Dünya Barış ve Diplomasi Zirvesi',
    description: 'Tek kurşun atmadan masada zafer kazandıracak müzakere ve devlet aklını topla.',
  },
  {
    id: 'hist-renaissance-academy',
    categorySlug: 'tarihi-liderler',
    title: 'Rönesans ve İcat Akademisi',
    description: 'İnsanlığı yüzyıl ileri taşıyacak mucit, mimar ve bilim dâhilerini kadroya kat.',
  },
  {
    id: 'hist-night-raid',
    categorySlug: 'tarihi-liderler',
    title: 'Büyük Kuşatma Altında Gece Harekâtı',
    description: 'Az sayıda seçkin birlikle imkânsız ablukayı yaracak sürpriz komutanları seç.',
  },

  // Doğa ve Yırtıcılar
  {
    id: 'nat-island-survival',
    categorySlug: 'doga-yirticilar',
    title: 'Issız Adada 100 Gün Hayatta Kalma',
    description: 'Sınırlı kaynakla hayatta kalacak en uyumlu ve dayanıklı vahşi ekibi kur.',
  },
  {
    id: 'nat-ice-age',
    categorySlug: 'doga-yirticilar',
    title: 'Buzul Çağında Hayatta Kalma',
    description: 'Sıfırın altında kar fırtınalarına göğüs gerecek kutup ve sürü avcılarını topla.',
  },
  {
    id: 'nat-biome-defense',
    categorySlug: 'doga-yirticilar',
    title: 'Beş Ekosistemin Şampiyonlar Takımı',
    description: 'Kara, deniz ve gökyüzünde hiçbir açık bırakmayan karma doğa kadrosu kur.',
  },
  {
    id: 'nat-night-hunt',
    categorySlug: 'doga-yirticilar',
    title: 'Zifiri Karanlık Gece Avı',
    description: 'Ses, koku ve pusu duyuları en keskin gece avcılarını bütçenle kap.',
  },
  {
    id: 'nat-pack-vs-giant',
    categorySlug: 'doga-yirticilar',
    title: 'Sürü Koordinasyonu ve Bölge Savunması',
    description: 'Hem tek başına yıkıcı hem ekiple uyumlu canlıları dengele.',
  },
  {
    id: 'nat-ocean-abyss',
    categorySlug: 'doga-yirticilar',
    title: 'Okyanus ve Kıyı Hâkimiyeti',
    description: 'Su altı pusularından açık deniz kovalamacasına en hızlı yüzücüleri topla.',
  },
  {
    id: 'nat-speed-chase',
    categorySlug: 'doga-yirticilar',
    title: 'Yıldırım Hızı ve Çeviklik Turnuvası',
    description: 'Yakalanamayan, her engeli sıçrayışla aşan saf hız takımını kur.',
  },
  {
    id: 'nat-rainforest',
    categorySlug: 'doga-yirticilar',
    title: 'Derin Yağmur Ormanı Keşfi',
    description: 'Sık ağaçlıklar ve nehir geçişlerinde gizlenme ustalarını kadrona kat.',
  },

  // Antik Mitoloji
  {
    id: 'myth-titans-awakening',
    categorySlug: 'antik-mitoloji',
    title: 'Efsaneler Konseyi: Gökyüzü Savaşı',
    description: 'Olimpos, Asgard ve Nil’in güçleri aynı sahada; dengeli mitolojik konsey kur.',
  },
  {
    id: 'myth-underworld-gate',
    categorySlug: 'antik-mitoloji',
    title: 'Yeraltı Kapılarından Çıkış',
    description: 'Labirentleri, bilmeceleri ve karanlık geçitleri aşacak ekibi topla.',
  },
  {
    id: 'myth-twelve-trials',
    categorySlug: 'antik-mitoloji',
    title: 'On İki İmkânsız Sınav',
    description: 'Kuvvet kadar bilgelik ve kurnazlık gerektiren kadim görevler seni bekliyor.',
  },
  {
    id: 'myth-prophecy-quest',
    categorySlug: 'antik-mitoloji',
    title: 'Kayıp Eser ve Kehanet Yolculuğu',
    description: 'Gemiyle fırtınaları aşıp kadim hazineyi bulacak kahramanları seç.',
  },
  {
    id: 'myth-monster-siege',
    categorySlug: 'antik-mitoloji',
    title: 'Kadim Canavarlara Karşı Sur Savunması',
    description: 'Dev mitolojik varlıkları durduracak kahraman ve muhafız hattını ör.',
  },
  {
    id: 'myth-cosmic-balance',
    categorySlug: 'antik-mitoloji',
    title: 'Işık ve Gölge Denge Mücadelesi',
    description: 'Element güçlerini birbirini tamamlayacak şekilde kadrona dağıt.',
  },
  {
    id: 'myth-hero-arena',
    categorySlug: 'antik-mitoloji',
    title: 'Büyük Destan Kahramanları Arenası',
    description: 'Ölümsüz silahlar olmadan da zekâsıyla galip gelebilecek savaşçıları al.',
  },
  {
    id: 'myth-forged-weapons',
    categorySlug: 'antik-mitoloji',
    title: 'Kutsal Demirci Ocağı Görevi',
    description: 'Efsanevi teçhizatları üretip kullanabilecek ustaları kadroya çek.',
  },

  // Dünya Şehirleri
  {
    id: 'city-world-tour',
    categorySlug: 'dunya-sehirleri',
    title: '30 Günde Rüya Gibi Dünya Turu Rotası',
    description: 'Tarih, deniz, gastronomi ve eğlenceyi en iyi birleştiren 5 duraklı rotayı kur.',
  },
  {
    id: 'city-live-forever',
    categorySlug: 'dunya-sehirleri',
    title: 'Ömür Boyu Yaşanacak En İyi 5 Şehir',
    description: 'İklim, kültür, iş fırsatları ve yaşam kalitesini dengeleyerek seçim yap.',
  },
  {
    id: 'city-global-hq',
    categorySlug: 'dunya-sehirleri',
    title: 'Küresel Teknoloji ve Ticaret Ağı',
    description: 'Beş kıtada merkez ofis açacağın en güçlü finans ve inovasyon şehirlerini kap.',
  },
  {
    id: 'city-history-festival',
    categorySlug: 'dunya-sehirleri',
    title: 'Büyük Tarih ve Kültür Mirası Koleksiyonu',
    description: 'Binlerce yıllık imparatorluk izi ve müze hazinesi taşıyan kentleri topla.',
  },
  {
    id: 'city-culinary-capital',
    categorySlug: 'dunya-sehirleri',
    title: 'Dünya Sokak Lezzetleri Maratonu',
    description: 'Her durağında bambaşka tatlar sunacak efsane gastronomi şehirlerini seç.',
  },
  {
    id: 'city-winter-escape',
    categorySlug: 'dunya-sehirleri',
    title: 'Yılbaşı ve Kış Masalı Rotası',
    description: 'Işıklı sokaklar, kar manzarası ve sıcak kültür duraklarıyla kadro kur.',
  },
  {
    id: 'city-derby-weekend',
    categorySlug: 'dunya-sehirleri',
    title: 'Dünyanın En Ateşli Spor & Konser Haftası',
    description: 'Hiç uyumayan caddeler ve dev stadyum atmosferi sunan şehirleri topla.',
  },
  {
    id: 'city-digital-nomad',
    categorySlug: 'dunya-sehirleri',
    title: 'Uzaktan Çalışma ve Huzur Vahası',
    description: 'Hem hızlı altyapı hem sakin doğa ve sahil sunan şehirleri dengele.',
  },

  // Dünya Mutfağı
  {
    id: 'food-century-feast',
    categorySlug: 'dunya-mutfagi',
    title: 'Yüzyılın Ziyafet Menüsü (Başlangıçtan Tatlıya)',
    description: 'Birbiriyle kusursuz uyum sağlayacak 5 tabaklık efsane tadım menüsü oluştur.',
  },
  {
    id: 'food-last-supper',
    categorySlug: 'dunya-mutfagi',
    title: 'Ömür Boyu Tek 5 Lezzet Hakkın Olsa!',
    description: 'Sabah, öğle ve akşam bıkmadan yiyeceğin en vazgeçilmez lezzetleri koru.',
  },
  {
    id: 'food-street-festival',
    categorySlug: 'dunya-mutfagi',
    title: 'Dünya Sokak Lezzetleri Festivali Standı',
    description: 'Kuyrukların hiç bitmeyeceği en popüler sokak yemeklerini standına çek.',
  },
  {
    id: 'food-fire-and-spice',
    categorySlug: 'dunya-mutfagi',
    title: 'Köz, Taş Fırın ve Baharat Savaşı',
    description: 'Ateşle buluşan et, hamur ve baharat şampiyonlarını kadrona yaz.',
  },
  {
    id: 'food-sweet-empire',
    categorySlug: 'dunya-mutfagi',
    title: 'Gece Geç Saat Tatlı ve Kahve Masası',
    description: 'Ana yemeği ve tatlı dengesini en iyi kuran masayı oluştur.',
  },
  {
    id: 'food-five-continents',
    categorySlug: 'dunya-mutfagi',
    title: 'Beş Kıtadan Şefin Tadım Masası',
    description: 'Anadolu, İtalya, Uzak Doğu ve Latin mutfaklarından yıldızları harmanla.',
  },
  {
    id: 'food-sunday-table',
    categorySlug: 'dunya-mutfagi',
    title: 'Pazar Günü Aile ve Dost Sofrası',
    description: 'Paylaşıldıkça büyüyen en sıcak tencere ve fırın lezzetlerini seç.',
  },
  {
    id: 'food-midnight-craving',
    categorySlug: 'dunya-mutfagi',
    title: 'Gece Yarısı Açlık Krizi Kurtarıcıları',
    description: 'Gecenin ikisinde kapı çalsa hayır diyemeyeceğin efsaneleri topla.',
  },

  // Spor Arenası (Sporcu Kadrosu Odaklı)
  {
    id: 'sport-goat-five',
    categorySlug: 'spor-arenasi',
    title: 'Tüm Zamanların En İyi 5 Sporcusu (GOAT Kadrosu)',
    description: 'Farklı branşlardan kupaları ve rekorlarıyla tarihe kazınmış en ikonik 5 sporcuyu topla.',
  },
  {
    id: 'sport-clutch-five',
    categorySlug: 'spor-arenasi',
    title: 'Son Saniye Baskısı: En Soğukkanlı Clutch 5’li',
    description: 'Son penaltıda, son topta ve final setinde eli titremeyen sporcuları kadroya kat.',
  },
  {
    id: 'sport-olympic-dream',
    categorySlug: 'spor-arenasi',
    title: 'Olimpiyat Altın Madalya Rüya Takımı',
    description: 'Piste, havuza, mindere ve korta çıktığında altın madalyayı garanti eden yıldızları seç.',
  },
  {
    id: 'sport-physical-peak',
    categorySlug: 'spor-arenasi',
    title: 'Fizik, Hız ve Dayanıklılık Süper Kadrosu',
    description: 'Saf atletizm, patlayıcı güç ve 90+ dakika bitmeyen kondisyon canavarlarını al.',
  },
  {
    id: 'sport-captains-table',
    categorySlug: 'spor-arenasi',
    title: 'Türk ve Dünya Sporunun Efsane Kaptanları',
    description: 'Kriz anında takımını ayağa kaldıran gerçek lider ruhlu kaptanları topla.',
  },
  {
    id: 'sport-final-night',
    categorySlug: 'spor-arenasi',
    title: 'Büyük Final Gecesi: Kazanmak İçin Doğanlar',
    description: 'Şampiyonluk maçlarında bambaşka bir seviyeye çıkan büyük sahne sporcularını kap.',
  },
  {
    id: 'sport-tactical-iq',
    categorySlug: 'spor-arenasi',
    title: 'Zekâ, Taktik ve Oyun Görüşü Ustaları',
    description: 'Fizikten önce beyniyle rakibini okuyan maestro ve stratejist sporcuları seç.',
  },
  {
    id: 'sport-first-transfers',
    categorySlug: 'spor-arenasi',
    title: 'Kulübünün İlk 5 Yıldız Transferi',
    description: 'Sıfırdan spor kulübü kuruyorsun — bütçeni aşmadan taraftarı coşturacak 5 yıldızı al!',
  },

  // Klasik Edebiyat
  {
    id: 'lit-detective-mystery',
    categorySlug: 'klasik-edebiyat',
    title: 'Sisli Şehirde Çözülemeyen Büyük Gizem',
    description: 'Kayıp elmas ve gizemli şifreyi çözecek en zeki klasik kahramanları seç.',
  },
  {
    id: 'lit-treasure-voyage',
    categorySlug: 'klasik-edebiyat',
    title: 'Yedi Denizlerde Kayıp Hazine Yolculuğu',
    description: 'Gemi mürettebatı, kılıç ustası ve deniz kaşifleriyle tayfanı kur.',
  },
  {
    id: 'lit-heist-plan',
    categorySlug: 'klasik-edebiyat',
    title: 'Kraliyet Sarayından İmkânsız Kaçış',
    description: 'Kılık değiştirme, ikna ve kılıç ustalığını birleştiren ekip kur.',
  },
  {
    id: 'lit-folklore-quest',
    categorySlug: 'klasik-edebiyat',
    title: 'Anadolu’dan Dünyaya Bilgelik ve Cesaret Masalı',
    description: 'Hem akılla güldüren hem bilek gücüyle yol açan efsaneleri birleştir.',
  },
  {
    id: 'lit-court-intrigue',
    categorySlug: 'klasik-edebiyat',
    title: 'Saray Entrikaları ve Büyük Adalet Davası',
    description: 'Kulis oyunlarını bozacak gözlemci ve ilkeli karakterleri topla.',
  },
  {
    id: 'lit-gothic-castle',
    categorySlug: 'klasik-edebiyat',
    title: 'Fırtınalı Gece: Gotik Şatoda 24 Saat',
    description: 'Korku ve doğaüstü efsanelere karşı soğukkanlı ekibi kur.',
  },
  {
    id: 'lit-dream-library',
    categorySlug: 'klasik-edebiyat',
    title: 'Zaman Yolculuğuyla Tek Kitap Kulübü',
    description: 'Aynı masada sabaha kadar sohbet etmek isteyeceğin 5 roman karakterini al.',
  },
  {
    id: 'lit-resistance-band',
    categorySlug: 'klasik-edebiyat',
    title: 'Zorbalığa Karşı Orman Direnişi',
    description: 'Halkın yanında duran keskin nişancı ve stratejistleri bir araya getir.',
  },

  // Tarihi İcatlar
  {
    id: 'tech-restart-earth',
    categorySlug: 'tarihi-icatlar',
    title: 'Medeniyet Sıfırlandı: Yanına Alacağın 5 İcat!',
    description: 'İnsanlığı taş devrinden modern çağa en hızlı çıkaracak 5 kritik buluşu seç.',
  },
  {
    id: 'tech-save-humanity',
    categorySlug: 'tarihi-icatlar',
    title: 'Küresel Krizden İnsanlığı Kurtarma Paketi',
    description: 'Enerji, tıp, iletişim ve gıda güvenliğini garantileyen buluşları topla.',
  },
  {
    id: 'tech-mars-colony-kit',
    categorySlug: 'tarihi-icatlar',
    title: 'Mars Kolonisine Gönderilecek İlk 5 Teknoloji',
    description: 'Başka gezegende sıfırdan yaşam ve sanayi başlatacak çekirdek araçları seç.',
  },
  {
    id: 'tech-life-expectancy',
    categorySlug: 'tarihi-icatlar',
    title: 'İnsan Ömrünü ve Yaşam Kalitesini Uzatma',
    description: 'Salgınları durduran, temiz su ve sağlık sağlayan devrimleri kadroya yaz.',
  },
  {
    id: 'tech-knowledge-revolution',
    categorySlug: 'tarihi-icatlar',
    title: 'Bilgi ve İletişim Patlaması',
    description: 'Tüm insanlığın ortak aklını birbirine bağlayan ağ ve kayıt buluşlarını al.',
  },
  {
    id: 'tech-speed-of-transport',
    categorySlug: 'tarihi-icatlar',
    title: 'Dünyayı Küçülten Ulaşım Devrimi',
    description: 'Kıtaları, denizleri ve atmosferi aşan motor ve yön bulma araçlarını topla.',
  },
  {
    id: 'tech-clean-future',
    categorySlug: 'tarihi-icatlar',
    title: '2100 Yılı Yeşil Gezegen Altyapısı',
    description: 'Sürdürülebilir enerji ve akıllı üretim sağlayacak teknolojileri birleştir.',
  },
  {
    id: 'tech-no-electricity-test',
    categorySlug: 'tarihi-icatlar',
    title: 'Büyük Elektrik Kesintisinde Ayakta Kalanlar',
    description: 'Hem dijital ağı koruyacak hem temel mekanik çözümleri üretecek dengeyi kur.',
  },

  // Meslekler ve Uzmanlar
  {
    id: 'job-crisis-room',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'Kriz Masası: Dünyayı Kurtarma Zirvesi',
    description: 'Büyük afet ve küresel sistem çöküşüne karşı 5 kişilik süper uzman ekibi kur.',
  },
  {
    id: 'job-new-city',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'Sıfırdan 100 Bin Kişilik Akıllı Şehir İnşası',
    description: 'Altyapı, sağlık, güvenlik ve yaşam kalitesini aynı anda ayağa kaldır.',
  },
  {
    id: 'job-expedition-crew',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'Kayıp Kıta ve Derin Okyanus Keşif Ekibi',
    description: 'Yön bulma, sağlık, mühendislik ve kayıt altına alma uzmanlarını dengele.',
  },
  {
    id: 'job-dream-company',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'Milyar Dolarlık Teknoloji & Medya Stüdyosu',
    description: 'Yazılım, güvenlik, tasarım ve yönetim dehalarını aynı çatı altında topla.',
  },
  {
    id: 'job-space-mission',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'İlk İnsanlı Derin Uzay Görevi Mürettebatı',
    description: 'Pilotaj, tıp, mühendislik ve psikolojik dayanıklılığı kusursuz tamamla.',
  },
  {
    id: 'job-emergency-unit',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: '7/24 Özel Afet ve Arama Kurtarma Timi',
    description: 'Karada, havada, denizde saniyeler içinde müdahale edecek ekibi kur.',
  },
  {
    id: 'job-festival-org',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'Dev Uluslararası Kültür ve Spor Organizasyonu',
    description: 'Lojistik, yayın, güvenlik ve sahne şefleriyle kusursuz etkinlik yönet.',
  },
  {
    id: 'job-artisan-guild',
    categorySlug: 'meslekler-ve-uzmanlar',
    title: 'Yaşayan Kültür ve Zanaat Loncası',
    description: 'El emeği, tarih, gastronomi ve sanatı geleceğe taşıyacak ustaları al.',
  },

  // Uzay ve Kozmos
  {
    id: 'space-new-system',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Sıfırdan Yeni Bir Yıldız Sistemi Kurulumu',
    description: 'Yıldızı, yaşanabilir gezegeni, koruyucu uydusu ve harikalarıyla sistem tasarla.',
  },
  {
    id: 'space-colony-destination',
    categorySlug: 'uzay-ve-kozmos',
    title: 'İnsanlığın Yeni Yuvası: En İyi Koloni Rotası',
    description: 'Su, enerji ve keşif potansiyeli en yüksek gök cisimlerini güvenceye al.',
  },
  {
    id: 'space-observatory-show',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Tarihin En Büyük Teleskop Gözlem Gecesi',
    description: 'İnsanları hayrete düşürecek en görkemli nebula ve galaksileri kadroya kat.',
  },
  {
    id: 'space-cosmic-power',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Evrenin En Yıkıcı Kozmik Güçleri',
    description: 'Kara deliklerden magnetarlara kadar saf kozmik enerji devi koleksiyonu kur.',
  },
  {
    id: 'space-fleet-voyage',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Büyük Yıldızlararası Keşif Görevi',
    description: 'İnsan yapımı sondalar ve çekim sıçrama noktalarıyla galaksiyi aş.',
  },
  {
    id: 'space-sky-photography',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Gece Gökyüzü Fotoğrafçılığı Sergisi',
    description: 'Kuyruklu yıldız, tutulma ve aurora gibi en estetik gök olaylarını topla.',
  },
  {
    id: 'space-deep-mystery',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Bilimin En Büyük Çözülmemiş Kozmik Sırları',
    description: 'Karanlık maddeden ötegezegenlere merak uyandıran en gizemli kartları kap.',
  },
  {
    id: 'space-solar-tour',
    categorySlug: 'uzay-ve-kozmos',
    title: 'Güneş Sistemi Büyük Keşif Yolculuğu',
    description: 'İç kayalık dünyalardan dev halkalı dış gezegenlere dengeli rota çiz.',
  },

  // Tüm kategorilerle uyumlu genel yaratıcı senaryolar
  {
    id: 'all-legendary-five',
    categorySlug: 'all',
    title: 'Tüm Zamanların En Efsanevi 5’lisi',
    description: 'Hiçbir bütçe kısıtı olmasa duvara asacağın en ikonik 5 kartı seç!',
  },
  {
    id: 'all-underdog-budget',
    categorySlug: 'all',
    title: 'Fiyat/Performans Şampiyonu Kadro',
    description: 'Bütçeni erken bitirmeden gizli cevherleri toplayıp rakipten yüksek değer üret.',
  },
  {
    id: 'all-perfect-synergy',
    categorySlug: 'all',
    title: 'Kusursuz Sinerji ve Takım Uyumu',
    description: 'Tek başına güçlü olanları değil, bir araya gelince birbirini tamamlayanları al.',
  },
  {
    id: 'all-time-capsule',
    categorySlug: 'all',
    title: '1000 Yıl Sonraya Bırakılacak Zaman Kapsülü',
    description: 'Gelecek nesillere bu dünyayı anlatacak en anlamlı 5 temsilciyi koru.',
  },
  {
    id: 'all-chaos-wildcard',
    categorySlug: 'all',
    title: 'Kaos ve Sürpriz Senaryosu',
    description: 'Öngörülemez şartlarda en hızlı uyum sağlayacak joker kadroyu topla.',
  },
  {
    id: 'all-grand-debate',
    categorySlug: 'all',
    title: 'Büyük Yayın Tartışması: Hangisi Daha İkonik?',
    description: 'Oyun sonunda seyirci veya hakem karşısında en iyi savunabileceğin kadroyu kur.',
  },
  {
    id: 'all-zero-mistake',
    categorySlug: 'all',
    title: 'Sıfır Hata Disiplin Kadrosu',
    description: 'Zayıf halkası olmayan, en istikrarlı ve güvenilir 5’liyi inşa et.',
  },
  {
    id: 'all-duel-captains',
    categorySlug: 'all',
    title: 'Kaptanların Büyük Düellosu',
    description: 'Bütçe blöflerini doğru yönet, rakibini yüksek teklife çekip kritik kartları kap!',
  },
  {
    id: 'all-golden-archive',
    categorySlug: 'all',
    title: 'SUARON Altın Koleksiyon Vitrini',
    description: 'Nadir uzmanlık varyantlarıyla en prestijli koleksiyon masasını tamamla.',
  },
  {
    id: 'all-final-boss',
    categorySlug: 'all',
    title: 'Büyük Final Mücadelesi',
    description: 'Bu beş kart seni zafere taşıyacak son kadron — her kredi puanını akıllı harca!',
  },
];

export function listScenariosForCategory(categorySlug?: string): ScenarioOption[] {
  const specific = categorySlug
    ? BUILT_IN_SCENARIOS.filter((s) => s.categorySlug === categorySlug)
    : [];
  const general = BUILT_IN_SCENARIOS.filter((s) => s.categorySlug === 'all');
  if (specific.length === 0) {
    return [...BUILT_IN_SCENARIOS];
  }
  return [...specific, ...general];
}

export function pickRandomScenario(
  categorySlug?: string,
  excludeTitle?: string | null
): ScenarioOption {
  const candidates = listScenariosForCategory(categorySlug);
  const filtered = excludeTitle
    ? candidates.filter((s) => s.title !== excludeTitle)
    : candidates;
  const pool = filtered.length > 0 ? filtered : candidates;
  const idx = randomInt(pool.length);
  return pool[idx] ?? BUILT_IN_SCENARIOS[0]!;
}

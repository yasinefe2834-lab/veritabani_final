/**
 * StokZeka - 18 Ileri Duzey SQL Analiz Sorgusu Katalogu
 * Tum sorgular salt-okunur (SELECT / CTE) olup kullanici girdileri
 * yalnizca parametreli SQL (@parametre) ile islenir.
 */

export const ANALYTICS_QUERIES = [
  {
    id: 1,
    code: 'Q01',
    name: 'Belirli Dönemde En Yüksek Ciro Getiren İlk 10 Ürün',
    purpose: 'Seçilen tarih aralığında en çok satış geliri üreten ilk 10 ürünü, kategori ve tahmini kâr bilgileriyle sıralar.',
    techniques: ['3+ Tablo JOIN', 'WHERE', 'BETWEEN', 'GROUP BY', 'SUM', 'ORDER BY'],
    params: [
      { name: 'BaslangicTarihi', label: 'Başlangıç Tarihi', type: 'date', defaultValue: '2025-01-01' },
      { name: 'BitisTarihi', label: 'Bitiş Tarihi', type: 'date', defaultValue: '2026-12-31' }
    ],
    sql: `SELECT TOP 10
    u.SKU,
    u.UrunAdi,
    k.KategoriAdi,
    u.Marka,
    COUNT(DISTINCT s.SiparisId) AS SiparisSayisi,
    SUM(sd.Adet) AS ToplamAdet,
    CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS ToplamCiro,
    CAST(SUM(sd.Adet * (sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) - u.MaliyetFiyat)) AS DECIMAL(14,2)) AS ToplamKar
FROM dbo.Siparisler s
INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
WHERE s.Durum <> N'Iptal'
  AND s.SiparisTarihi BETWEEN @BaslangicTarihi AND @BitisTarihi
GROUP BY u.SKU, u.UrunAdi, k.KategoriAdi, u.Marka
ORDER BY ToplamCiro DESC;`
  },
  {
    id: 2,
    code: 'Q02',
    name: 'Kendi Kategori Ortalamasının Üzerindeki Ürünler',
    purpose: 'İlişkili alt sorgu (Correlated Subquery) kullanarak her ürünün fiyatını kendi kategorisinin ortalama fiyatıyla kıyaslar.',
    techniques: ['Correlated Subquery', 'INNER JOIN', 'AVG', 'ORDER BY'],
    params: [
      { name: 'MinFarkYuzde', label: 'Min. Ort. Üstü Fark (%)', type: 'decimal', defaultValue: 10 }
    ],
    sql: `SELECT
    u.SKU,
    u.UrunAdi,
    k.KategoriAdi,
    u.BirimFiyat,
    (
        SELECT CAST(AVG(u2.BirimFiyat) AS DECIMAL(12,2))
        FROM dbo.Urunler u2
        WHERE u2.KategoriId = u.KategoriId AND u2.Aktif = 1
    ) AS KategoriOrtalamaFiyat,
    CAST(
        ((u.BirimFiyat - (SELECT AVG(u3.BirimFiyat) FROM dbo.Urunler u3 WHERE u3.KategoriId = u.KategoriId AND u3.Aktif = 1))
        / NULLIF((SELECT AVG(u4.BirimFiyat) FROM dbo.Urunler u4 WHERE u4.KategoriId = u.KategoriId AND u4.Aktif = 1), 0)) * 100
    AS DECIMAL(6,2)) AS FarkYuzdesi
FROM dbo.Urunler u
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
WHERE u.Aktif = 1
  AND u.BirimFiyat > (
        SELECT AVG(u5.BirimFiyat) * (1.0 + @MinFarkYuzde / 100.0)
        FROM dbo.Urunler u5
        WHERE u5.KategoriId = u.KategoriId AND u5.Aktif = 1
    )
ORDER BY FarkYuzdesi DESC;`
  },
  {
    id: 3,
    code: 'Q03',
    name: 'Hiç Sipariş Vermemiş Müşteriler ve Profil Bilgileri',
    purpose: 'Sisteme kayıtlı olduğu halde henüz hiç sipariş oluşturmamış müşterileri pazarlama kazanım kampanyaları için listeler.',
    techniques: ['LEFT JOIN', '3+ Tablo JOIN', 'WHERE', 'ORDER BY'],
    params: [
      { name: 'Segment', label: 'Müşteri Segmenti (Tümü için boş)', type: 'string', defaultValue: '' }
    ],
    sql: `SELECT
    m.MusteriKodu,
    m.AdSoyad,
    m.Eposta,
    m.Sehir,
    m.Bolge,
    m.Segment,
    mp.TercihEdilenKanal,
    mp.KrediLimiti,
    m.KayitTarihi
FROM dbo.Musteriler m
INNER JOIN dbo.MusteriProfilleri mp ON mp.MusteriId = m.MusteriId
LEFT JOIN dbo.Siparisler s ON s.MusteriId = m.MusteriId
WHERE s.SiparisId IS NULL
  AND (@Segment = N'' OR m.Segment = @Segment)
ORDER BY m.KayitTarihi ASC;`
  },
  {
    id: 4,
    code: 'Q04',
    name: 'Hiç Satılmamış Ürünler ve Depo Stok Maliyeti',
    purpose: 'Sipariş detaylarında hiç yer almayan hareketsiz ürünleri ve bunların depolarda bağladığı stok maliyetini tespit eder.',
    techniques: ['LEFT JOIN', '3+ Tablo JOIN', 'GROUP BY', 'SUM', 'HAVING'],
    params: [
      { name: 'MinStok', label: 'Minimum Toplam Stok', type: 'int', defaultValue: 0 }
    ],
    sql: `SELECT
    u.SKU,
    u.UrunAdi,
    k.KategoriAdi,
    u.VeriKaynagi,
    u.BirimFiyat,
    u.MaliyetFiyat,
    ISNULL(SUM(ds.MevcutMiktar), 0) AS DepodakiToplamStok,
    CAST(ISNULL(SUM(ds.MevcutMiktar), 0) * u.MaliyetFiyat AS DECIMAL(14,2)) AS BagliStokMaliyeti
FROM dbo.Urunler u
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
LEFT JOIN dbo.SiparisDetaylari sd ON sd.UrunId = u.UrunId
LEFT JOIN dbo.DepoStoklari ds ON ds.UrunId = u.UrunId
WHERE sd.SiparisDetayId IS NULL AND u.Aktif = 1
GROUP BY u.SKU, u.UrunAdi, k.KategoriAdi, u.VeriKaynagi, u.BirimFiyat, u.MaliyetFiyat
HAVING ISNULL(SUM(ds.MevcutMiktar), 0) >= @MinStok
ORDER BY BagliStokMaliyeti DESC;`
  },
  {
    id: 5,
    code: 'Q05',
    name: 'Aylık Satış Cirosu ve Önceki Aya Göre Değişim Oranı',
    purpose: 'View ve LAG pencere fonksiyonu kullanarak dönemsel büyüme veya daralma trendini yüzde bazında hesaplar.',
    techniques: ['View', 'CASE WHEN', 'ORDER BY', 'Window LAG'],
    params: [
      { name: 'Yil', label: 'Yıl (Tümü için 0)', type: 'int', defaultValue: 0 }
    ],
    sql: `WITH AylikVeri AS (
    SELECT
        Yil,
        Ay,
        Donem,
        SiparisSayisi,
        TekilMusteriSayisi,
        ToplamSatilanAdet,
        ToplamCiro,
        LAG(ToplamCiro) OVER (ORDER BY Yil, Ay) AS OncekiAyCiro
    FROM dbo.vw_AylikSatisPerformansi
    WHERE (@Yil = 0 OR Yil = @Yil)
)
SELECT
    Donem,
    SiparisSayisi,
    TekilMusteriSayisi,
    ToplamSatilanAdet,
    ToplamCiro,
    ISNULL(OncekiAyCiro, 0) AS OncekiAyCiro,
    CASE
        WHEN OncekiAyCiro IS NULL OR OncekiAyCiro = 0 THEN NULL
        ELSE CAST(((ToplamCiro - OncekiAyCiro) / OncekiAyCiro) * 100.0 AS DECIMAL(8,2))
    END AS DegisimYuzdesi,
    CASE
        WHEN OncekiAyCiro IS NULL THEN N'Baslangic Donemi'
        WHEN ToplamCiro > OncekiAyCiro THEN N'Artis'
        WHEN ToplamCiro < OncekiAyCiro THEN N'Azalis'
        ELSE N'Sabit'
    END AS Trend
FROM AylikVeri
ORDER BY Yil, Ay;`
  },
  {
    id: 6,
    code: 'Q06',
    name: 'Kategori Bazında Fiyat İstatistikleri ve Stok Değerlemesi',
    purpose: 'Her kategorideki ürün sayısı, en düşük/en yüksek/ortalama fiyat ve toplam stok değerini analiz eder.',
    techniques: ['INNER JOIN', 'GROUP BY', 'HAVING', 'COUNT', 'MIN', 'MAX', 'AVG', 'SUM'],
    params: [
      { name: 'MinUrunSayisi', label: 'En Az Ürün Sayısı', type: 'int', defaultValue: 3 }
    ],
    sql: `SELECT
    k.KategoriAdi,
    COUNT(DISTINCT u.UrunId) AS UrunSayisi,
    MIN(u.BirimFiyat) AS EnDusukFiyat,
    MAX(u.BirimFiyat) AS EnYuksekFiyat,
    CAST(AVG(u.BirimFiyat) AS DECIMAL(12,2)) AS OrtalamaFiyat,
    ISNULL(SUM(ds.MevcutMiktar), 0) AS ToplamStokAdedi,
    CAST(ISNULL(SUM(ds.MevcutMiktar * u.MaliyetFiyat), 0) AS DECIMAL(14,2)) AS ToplamStokMaliyeti
FROM dbo.Kategoriler k
INNER JOIN dbo.Urunler u ON u.KategoriId = k.KategoriId
LEFT JOIN dbo.DepoStoklari ds ON ds.UrunId = u.UrunId
WHERE u.Aktif = 1
GROUP BY k.KategoriAdi
HAVING COUNT(DISTINCT u.UrunId) >= @MinUrunSayisi
ORDER BY ToplamStokMaliyeti DESC;`
  },
  {
    id: 7,
    code: 'Q07',
    name: 'Her Kategoride En Çok Gelir Getiren İlk 3 Ürün',
    purpose: 'Her kategori içerisinde satış lideri olan ilk 3 ürünü pencere sıralaması ve alt sorgu ile çıkarır.',
    techniques: ['Subquery', '3+ Tablo JOIN', 'GROUP BY', 'SUM', 'ROW_NUMBER'],
    params: [
      { name: 'TopN', label: 'Kategori Başına İlk Kaç Ürün', type: 'int', defaultValue: 3 }
    ],
    sql: `SELECT
    Sira,
    KategoriAdi,
    SKU,
    UrunAdi,
    ToplamAdet,
    ToplamCiro
FROM (
    SELECT
        k.KategoriAdi,
        u.SKU,
        u.UrunAdi,
        SUM(sd.Adet) AS ToplamAdet,
        CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS ToplamCiro,
        ROW_NUMBER() OVER (
            PARTITION BY k.KategoriId
            ORDER BY SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) DESC
        ) AS Sira
    FROM dbo.Siparisler s
    INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
    INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
    INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
    WHERE s.Durum <> N'Iptal'
    GROUP BY k.KategoriId, k.KategoriAdi, u.SKU, u.UrunAdi
) AS Sirali
WHERE Sira <= @TopN
ORDER BY KategoriAdi ASC, Sira ASC;`
  },
  {
    id: 8,
    code: 'Q08',
    name: 'Her Kategorinin En Pahalı Ürünü',
    purpose: 'İlişkili alt sorgu (Correlated Subquery) kullanarak her kategoride maksimum birim fiyata sahip ürünü bulur.',
    techniques: ['Correlated Subquery', 'INNER JOIN', 'MAX', 'ORDER BY'],
    params: [],
    sql: `SELECT
    k.KategoriAdi,
    u.SKU,
    u.UrunAdi,
    u.Marka,
    u.BirimFiyat,
    u.VeriKaynagi
FROM dbo.Urunler u
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
WHERE u.Aktif = 1
  AND u.BirimFiyat = (
      SELECT MAX(u2.BirimFiyat)
      FROM dbo.Urunler u2
      WHERE u2.KategoriId = u.KategoriId AND u2.Aktif = 1
  )
ORDER BY u.BirimFiyat DESC;`
  },
  {
    id: 9,
    code: 'Q09',
    name: 'Bölgesel Satış ve Depo Operasyon Performansı',
    purpose: 'Türkiye coğrafi bölgelerine göre sipariş hacmi, toplam ciro, kâr ve ortalama teslim süresini karşılaştırır.',
    techniques: ['View', 'GROUP BY', 'HAVING', 'COUNT', 'SUM', 'AVG', 'DISTINCT'],
    params: [
      { name: 'MinCiro', label: 'Minimum Bölge Cirosu (TL)', type: 'decimal', defaultValue: 0 }
    ],
    sql: `SELECT
    DepoBolgesi AS Bolge,
    COUNT(DISTINCT SiparisId) AS SiparisSayisi,
    COUNT(DISTINCT MusteriId) AS TekilMusteriSayisi,
    SUM(Adet) AS SatilanUrunAdedi,
    CAST(SUM(NetSatirTutari) AS DECIMAL(14,2)) AS ToplamCiro,
    CAST(SUM(TahminiKar) AS DECIMAL(14,2)) AS ToplamTahminiKar,
    CAST(AVG(CAST(DATEDIFF(DAY, SiparisTarihi, ISNULL(TeslimTarihi, SiparisTarihi)) AS DECIMAL(10,2))) AS DECIMAL(6,2)) AS OrtTeslimGun
FROM dbo.vw_SiparisDetayAnaliz
WHERE SiparisDurumu <> N'Iptal'
GROUP BY DepoBolgesi
HAVING SUM(NetSatirTutari) >= @MinCiro
ORDER BY ToplamCiro DESC;`
  },
  {
    id: 10,
    code: 'Q10',
    name: 'Farklı Veri Kaynaklarının (DummyJSON vs FakeStore vs Manuel) Karşılaştırması',
    purpose: 'Otomatik çekilen farklı açık API kaynakları ile manuel eklenen ürünlerin fiyat, kâr marjı ve satış başarısını kıyaslar.',
    techniques: ['LEFT JOIN', 'GROUP BY', 'AVG', 'SUM', 'COUNT', 'CASE WHEN'],
    params: [],
    sql: `SELECT
    u.VeriKaynagi,
    COUNT(DISTINCT u.UrunId) AS UrunSayisi,
    CAST(AVG(u.BirimFiyat) AS DECIMAL(12,2)) AS OrtalamaFiyat,
    CAST(AVG(((u.BirimFiyat - u.MaliyetFiyat) / NULLIF(u.BirimFiyat, 0)) * 100.0) AS DECIMAL(6,2)) AS OrtalamaKarMarjiYuzde,
    ISNULL(SUM(sd.Adet), 0) AS ToplamSatilanAdet,
    CAST(ISNULL(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)), 0) AS DECIMAL(14,2)) AS ToplamCiro,
    CASE
        WHEN COUNT(DISTINCT u.UrunId) >= 50 THEN N'Ana Katalog Kaynagi'
        WHEN COUNT(DISTINCT u.UrunId) >= 15 THEN N'Destekleyici Kaynak'
        ELSE N'Manuel / Ozel Kaynak'
    END AS KaynakRolu
FROM dbo.Urunler u
LEFT JOIN dbo.SiparisDetaylari sd ON sd.UrunId = u.UrunId
LEFT JOIN dbo.Siparisler s ON s.SiparisId = sd.SiparisId AND s.Durum <> N'Iptal'
WHERE u.Aktif = 1
GROUP BY u.VeriKaynagi
ORDER BY ToplamCiro DESC;`
  },
  {
    id: 11,
    code: 'Q11',
    name: 'Kritik Stok Eşiği Altındaki Ürünler ve Öncelikli Tedarikçi Önerisi',
    purpose: 'Stoğu kritik eşiğin altında kalan ürünleri birincil tedarikçi, teslim süresi ve aciliyet derecesiyle raporlar.',
    techniques: ['View', '3+ Tablo JOIN', 'WHERE', 'IN', 'CASE WHEN', 'ORDER BY'],
    params: [
      { name: 'KategoriAdi', label: 'Kategori Filtresi (Tümü için boş)', type: 'string', defaultValue: '' }
    ],
    sql: `SELECT
    v.SKU,
    v.UrunAdi,
    v.KategoriAdi,
    v.ToplamStok,
    v.KritikStokSeviyesi,
    (v.KritikStokSeviyesi * 2 - v.ToplamStok) AS OnerilenSiparisMiktari,
    v.StokDurumu,
    t.FirmaAdi AS BirincilTedarikci,
    ut.TedarikFiyati,
    ut.TeslimSuresiGun,
    CASE
        WHEN v.ToplamStok = 0 THEN N'1 - Acil (Stok Yok)'
        WHEN v.ToplamStok <= v.KritikStokSeviyesi / 2 THEN N'2 - Yuksek Oncelik'
        ELSE N'3 - Standart Yenileme'
    END AS AciliyetSeviyesi
FROM dbo.vw_UrunStokOzet v
LEFT JOIN dbo.UrunTedarikcileri ut ON ut.UrunId = v.UrunId AND ut.BirincilMi = 1
LEFT JOIN dbo.Tedarikciler t ON t.TedarikciId = ut.TedarikciId
WHERE v.StokDurumu IN (N'Tukendi', N'Kritik')
  AND (@KategoriAdi = N'' OR v.KategoriAdi LIKE N'%' + @KategoriAdi + N'%')
ORDER BY v.ToplamStok ASC, ut.TeslimSuresiGun ASC;`
  },
  {
    id: 12,
    code: 'Q12',
    name: 'Kurumsal/VIP Olup Son X Günde Sipariş Vermeyen Müşteriler',
    purpose: 'Bir koşulu sağlayıp (VIP/Kurumsal segment) diğerini sağlamayan (yakın dönem siparişi olmayan) kayıp riskli müşterileri bulur.',
    techniques: ['Subquery', 'IN', 'NOT EXISTS', 'INNER JOIN', 'WHERE'],
    params: [
      { name: 'GunSayisi', label: 'Son Kaç Günde Sipariş Yok', type: 'int', defaultValue: 90 }
    ],
    sql: `SELECT
    m.MusteriKodu,
    m.AdSoyad,
    m.Segment,
    m.Sehir,
    m.Eposta,
    mp.KrediLimiti,
    mp.SadakatPuani,
    (
        SELECT MAX(s2.SiparisTarihi)
        FROM dbo.Siparisler s2
        WHERE s2.MusteriId = m.MusteriId AND s2.Durum <> N'Iptal'
    ) AS SonSiparisTarihi
FROM dbo.Musteriler m
INNER JOIN dbo.MusteriProfilleri mp ON mp.MusteriId = m.MusteriId
WHERE m.Segment IN (N'VIP', N'Kurumsal')
  AND NOT EXISTS (
      SELECT 1
      FROM dbo.Siparisler s
      WHERE s.MusteriId = m.MusteriId
        AND s.Durum <> N'Iptal'
        AND s.SiparisTarihi >= DATEADD(DAY, -@GunSayisi, CAST(GETDATE() AS DATE))
  )
ORDER BY mp.KrediLimiti DESC;`
  },
  {
    id: 13,
    code: 'Q13',
    name: 'İki Farklı Yılın Kategori Bazlı Satış Karşılaştırması',
    purpose: 'Seçilen iki yılın kategori bazındaki satış gelirlerini yan yana getirir ve yıllık büyüme oranını hesaplar.',
    techniques: ['CASE WHEN', '3+ Tablo JOIN', 'GROUP BY', 'SUM', 'HAVING', 'IN'],
    params: [
      { name: 'Yil1', label: '1. Karşılaştırma Yılı', type: 'int', defaultValue: 2025 },
      { name: 'Yil2', label: '2. Karşılaştırma Yılı', type: 'int', defaultValue: 2026 }
    ],
    sql: `SELECT
    k.KategoriAdi,
    CAST(SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil1 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END) AS DECIMAL(14,2)) AS Yil1Ciro,
    CAST(SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil2 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END) AS DECIMAL(14,2)) AS Yil2Ciro,
    CAST(
        SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil2 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END)
        - SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil1 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END)
    AS DECIMAL(14,2)) AS CiroFarki,
    CASE
        WHEN SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil1 THEN sd.Adet * sd.BirimFiyat ELSE 0 END) = 0 THEN NULL
        ELSE CAST(
            ((SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil2 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END)
            - SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil1 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END))
            / SUM(CASE WHEN YEAR(s.SiparisTarihi) = @Yil1 THEN sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) ELSE 0 END)) * 100.0
        AS DECIMAL(8,2))
    END AS DegisimYuzdesi
FROM dbo.Siparisler s
INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
WHERE s.Durum <> N'Iptal'
  AND YEAR(s.SiparisTarihi) IN (@Yil1, @Yil2)
GROUP BY k.KategoriAdi
HAVING SUM(sd.Adet) > 0
ORDER BY CiroFarki DESC;`
  },
  {
    id: 14,
    code: 'Q14',
    name: 'En Sık Birlikte Satın Alınan Ürün Çiftleri (Sepet Analizi)',
    purpose: 'Aynı siparişte birlikte geçen ürün çiftlerini Self-JOIN ile bularak çapraz satış fırsatlarını ortaya çıkarır.',
    techniques: ['Self-JOIN', '3+ Tablo JOIN', 'GROUP BY', 'COUNT', 'HAVING', 'ORDER BY'],
    params: [
      { name: 'MinBirliktelik', label: 'Minimum Birlikte Görülme', type: 'int', defaultValue: 2 }
    ],
    sql: `SELECT TOP 20
    u1.SKU AS Urun1SKU,
    u1.UrunAdi AS Urun1Adi,
    u2.SKU AS Urun2SKU,
    u2.UrunAdi AS Urun2Adi,
    COUNT(DISTINCT sd1.SiparisId) AS BirlikteSiparisSayisi
FROM dbo.SiparisDetaylari sd1
INNER JOIN dbo.SiparisDetaylari sd2
    ON sd1.SiparisId = sd2.SiparisId AND sd1.UrunId < sd2.UrunId
INNER JOIN dbo.Siparisler s ON s.SiparisId = sd1.SiparisId
INNER JOIN dbo.Urunler u1 ON u1.UrunId = sd1.UrunId
INNER JOIN dbo.Urunler u2 ON u2.UrunId = sd2.UrunId
WHERE s.Durum <> N'Iptal'
GROUP BY u1.SKU, u1.UrunAdi, u2.SKU, u2.UrunAdi
HAVING COUNT(DISTINCT sd1.SiparisId) >= @MinBirliktelik
ORDER BY BirlikteSiparisSayisi DESC;`
  },
  {
    id: 15,
    code: 'Q15',
    name: 'Müşteri Segmentlerinin Toplam Ciro İçindeki Payı',
    purpose: 'Bireysel, Kurumsal ve VIP segmentlerinin toplam gelirden aldığı yüzdelik payı alt sorgu ile hesaplar.',
    techniques: ['Subquery', 'INNER JOIN', 'GROUP BY', 'SUM', 'AVG', 'COUNT', 'DISTINCT'],
    params: [],
    sql: `SELECT
    m.Segment,
    COUNT(DISTINCT m.MusteriId) AS AktifMusteriSayisi,
    COUNT(DISTINCT s.SiparisId) AS ToplamSiparis,
    CAST(SUM(s.ToplamTutar) AS DECIMAL(14,2)) AS SegmentCirosu,
    CAST(AVG(s.ToplamTutar) AS DECIMAL(12,2)) AS OrtalamaSepet,
    CAST(
        (SUM(s.ToplamTutar) * 100.0) /
        NULLIF((SELECT SUM(s2.ToplamTutar) FROM dbo.Siparisler s2 WHERE s2.Durum <> N'Iptal'), 0)
    AS DECIMAL(6,2)) AS ToplamCiroPayiYuzde
FROM dbo.Musteriler m
INNER JOIN dbo.Siparisler s ON s.MusteriId = m.MusteriId
WHERE s.Durum <> N'Iptal'
GROUP BY m.Segment
ORDER BY SegmentCirosu DESC;`
  },
  {
    id: 16,
    code: 'Q16',
    name: 'Çok Kriterli Tedarikçi Performans ve Risk Sıralaması',
    purpose: 'Tedarikçileri güven puanı, ortalama teslim süresi ve ürün portföyü büyüklüğüne göre çok kriterli olarak derecelendirir.',
    techniques: ['View', 'LIKE', 'BETWEEN', 'CASE WHEN', 'ORDER BY'],
    params: [
      { name: 'AnahtarKelime', label: 'Firma / Şehir Ara', type: 'string', defaultValue: '' },
      { name: 'MinPuan', label: 'Min. Güven Puanı (1-5)', type: 'decimal', defaultValue: 3.0 }
    ],
    sql: `SELECT
    FirmaAdi,
    Sehir,
    Bolge,
    GuvenPuani,
    TedarikEdilenUrunSayisi,
    OrtalamaTedarikFiyati,
    OrtalamaTeslimSuresiGun,
    CAST((GuvenPuani * 20.0) - (OrtalamaTeslimSuresiGun * 1.5) + (TedarikEdilenUrunSayisi * 0.4) AS DECIMAL(8,2)) AS PerformansSkoru,
    CASE
        WHEN GuvenPuani >= 4.5 AND OrtalamaTeslimSuresiGun <= 5 THEN N'A - Stratejik Ortak'
        WHEN GuvenPuani >= 3.8 AND OrtalamaTeslimSuresiGun <= 8 THEN N'B - Guvenilir'
        ELSE N'C - Izleme Gerektirir'
    END AS Derece
FROM dbo.vw_TedarikciPerformans
WHERE GuvenPuani BETWEEN @MinPuan AND 5.00
  AND (@AnahtarKelime = N'' OR FirmaAdi LIKE N'%' + @AnahtarKelime + N'%' OR Sehir LIKE N'%' + @AnahtarKelime + N'%')
ORDER BY PerformansSkoru DESC;`
  },
  {
    id: 17,
    code: 'Q17',
    name: 'Faturası Eksik veya Ödemesi Bekleyen Yüksek Tutarlı Siparişler',
    purpose: 'Onaylanmış/Teslim edilmiş olduğu halde ödemesi bekleyen veya faturası oluşmamış riskli siparişleri tespit eder.',
    techniques: ['LEFT JOIN', 'Subquery', 'WHERE', 'IN', 'CASE WHEN'],
    params: [],
    sql: `SELECT
    s.SiparisNo,
    s.SiparisTarihi,
    s.Durum AS SiparisDurumu,
    m.AdSoyad AS MusteriAdi,
    m.Segment,
    s.ToplamTutar,
    ISNULL(f.FaturaNo, N'FATURA YOK') AS FaturaNo,
    ISNULL(f.OdemeDurumu, N'Olusturulmadi') AS OdemeDurumu,
    CASE
        WHEN f.FaturaId IS NULL THEN N'Eksik Fatura Kaydi'
        WHEN f.OdemeDurumu = N'Bekliyor' AND s.ToplamTutar >= (SELECT AVG(ToplamTutar) FROM dbo.Siparisler WHERE Durum <> N'Iptal')
            THEN N'Yuksek Tutarli Tahsilat Riski'
        ELSE N'Standart Takip'
    END AS RiskDurumu
FROM dbo.Siparisler s
INNER JOIN dbo.Musteriler m ON m.MusteriId = s.MusteriId
LEFT JOIN dbo.Faturalar f ON f.SiparisId = s.SiparisId
WHERE s.Durum IN (N'Onaylandi', N'Kargoda', N'TeslimEdildi')
  AND (f.FaturaId IS NULL OR f.OdemeDurumu = N'Bekliyor')
ORDER BY s.ToplamTutar DESC;`
  },
  {
    id: 18,
    code: 'Q18',
    name: 'Depo Kapasite Doluluk Oranları ve Stok Hareket Yoğunluğu',
    purpose: 'Her deponun kapasite kullanım yüzdesini, barındırdığı tekil ürün sayısını ve giriş/çıkış hareket hacmini özetler.',
    techniques: ['LEFT JOIN', 'Subquery', 'GROUP BY', 'SUM', 'COUNT', 'DISTINCT', 'CASE WHEN'],
    params: [],
    sql: `SELECT
    d.DepoKodu,
    d.DepoAdi,
    d.Sehir,
    d.Bolge,
    d.Kapasite,
    COUNT(DISTINCT ds.UrunId) AS UrunCesidiSayisi,
    ISNULL(SUM(ds.MevcutMiktar), 0) AS ToplamStok,
    CAST((ISNULL(SUM(ds.MevcutMiktar), 0) * 100.0) / NULLIF(d.Kapasite, 0) AS DECIMAL(6,2)) AS DolulukYuzdesi,
    (
        SELECT COUNT(*)
        FROM dbo.StokHareketleri sh
        WHERE sh.DepoId = d.DepoId
    ) AS ToplamHareketSayisi,
    CASE
        WHEN (ISNULL(SUM(ds.MevcutMiktar), 0) * 100.0) / NULLIF(d.Kapasite, 0) >= 85 THEN N'Yuksek Doluluk'
        WHEN (ISNULL(SUM(ds.MevcutMiktar), 0) * 100.0) / NULLIF(d.Kapasite, 0) >= 45 THEN N'Dengeli'
        ELSE N'Bos Kapasite Mevcut'
    END AS KapasiteDurumu
FROM dbo.Depolar d
LEFT JOIN dbo.DepoStoklari ds ON ds.DepoId = d.DepoId
WHERE d.Aktif = 1
GROUP BY d.DepoId, d.DepoKodu, d.DepoAdi, d.Sehir, d.Bolge, d.Kapasite
ORDER BY DolulukYuzdesi DESC;`
  }
];

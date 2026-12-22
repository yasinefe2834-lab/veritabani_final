-- ============================================================================
-- STOKZEKA: AKILLI STOK, DEPO VE E-TICARET ANALIZ PLATFORMU
-- Veritabani Semasi, Kisitlamalar, Indeksler ve Gorunumler (Views)
-- VTYS: Microsoft SQL Server (T-SQL) | Normalizasyon: 3NF | Tablo Sayisi: 14
-- ============================================================================

USE master;
GO

-- Eger veritabani mevcutsa aktif baglantilari kapatip temiz sekilde yeniden olustur
IF DB_ID(N'StokZekaDB') IS NOT NULL
BEGIN
    ALTER DATABASE StokZekaDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE StokZekaDB;
END
GO

CREATE DATABASE StokZekaDB;
GO

USE StokZekaDB;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- 1. KULLANICILAR TABLOSU (Rol Tabanli Erisim: Admin / Analist)
-- ============================================================================
CREATE TABLE dbo.Kullanicilar (
    KullaniciId     INT IDENTITY(1,1) NOT NULL,
    AdSoyad         NVARCHAR(120)     NOT NULL,
    Eposta          NVARCHAR(150)     NOT NULL,
    SifreHash       NVARCHAR(255)     NOT NULL,
    Rol             NVARCHAR(20)      NOT NULL CONSTRAINT DF_Kullanicilar_Rol DEFAULT N'Analist',
    Aktif           BIT               NOT NULL CONSTRAINT DF_Kullanicilar_Aktif DEFAULT 1,
    OlusturmaTarihi DATETIME2         NOT NULL CONSTRAINT DF_Kullanicilar_Tarih DEFAULT SYSDATETIME(),

    CONSTRAINT PK_Kullanicilar PRIMARY KEY (KullaniciId),
    CONSTRAINT UQ_Kullanicilar_Eposta UNIQUE (Eposta),
    CONSTRAINT CK_Kullanicilar_Rol CHECK (Rol IN (N'Admin', N'Analist'))
);
GO

-- ============================================================================
-- 2. KATEGORILER TABLOSU (Hiyerarsik Ust Kategori Destekli - 1:N)
-- ============================================================================
CREATE TABLE dbo.Kategoriler (
    KategoriId      INT IDENTITY(1,1) NOT NULL,
    KategoriAdi     NVARCHAR(100)     NOT NULL,
    Aciklama        NVARCHAR(300)     NULL,
    UstKategoriId   INT               NULL,
    Aktif           BIT               NOT NULL CONSTRAINT DF_Kategoriler_Aktif DEFAULT 1,

    CONSTRAINT PK_Kategoriler PRIMARY KEY (KategoriId),
    CONSTRAINT UQ_Kategoriler_Ad UNIQUE (KategoriAdi),
    CONSTRAINT FK_Kategoriler_UstKategori FOREIGN KEY (UstKategoriId)
        REFERENCES dbo.Kategoriler(KategoriId)
);
GO

-- ============================================================================
-- 3. TEDARIKCILER TABLOSU
-- ============================================================================
CREATE TABLE dbo.Tedarikciler (
    TedarikciId     INT IDENTITY(1,1) NOT NULL,
    FirmaAdi        NVARCHAR(150)     NOT NULL,
    YetkiliAdi      NVARCHAR(120)     NOT NULL,
    Eposta          NVARCHAR(150)     NOT NULL,
    Telefon         NVARCHAR(30)      NOT NULL,
    Ulke            NVARCHAR(60)      NOT NULL CONSTRAINT DF_Tedarikciler_Ulke DEFAULT N'Turkiye',
    Sehir           NVARCHAR(60)      NOT NULL,
    Bolge           NVARCHAR(40)      NOT NULL,
    GuvenPuani      DECIMAL(3,2)      NOT NULL CONSTRAINT DF_Tedarikciler_Puan DEFAULT 4.00,
    Aktif           BIT               NOT NULL CONSTRAINT DF_Tedarikciler_Aktif DEFAULT 1,

    CONSTRAINT PK_Tedarikciler PRIMARY KEY (TedarikciId),
    CONSTRAINT UQ_Tedarikciler_FirmaAdi UNIQUE (FirmaAdi),
    CONSTRAINT UQ_Tedarikciler_Eposta UNIQUE (Eposta),
    CONSTRAINT CK_Tedarikciler_GuvenPuani CHECK (GuvenPuani BETWEEN 1.00 AND 5.00)
);
GO

-- ============================================================================
-- 4. URUNLER TABLOSU (Kategoriler ile 1:N, Acik API Kaynak Izleme Destekli)
-- ============================================================================
CREATE TABLE dbo.Urunler (
    UrunId             INT IDENTITY(1,1) NOT NULL,
    SKU                NVARCHAR(50)      NOT NULL,
    UrunAdi            NVARCHAR(200)     NOT NULL,
    KategoriId         INT               NOT NULL,
    Marka              NVARCHAR(100)     NOT NULL CONSTRAINT DF_Urunler_Marka DEFAULT N'Genel',
    BirimFiyat         DECIMAL(12,2)     NOT NULL,
    MaliyetFiyat       DECIMAL(12,2)     NOT NULL,
    KritikStokSeviyesi INT               NOT NULL CONSTRAINT DF_Urunler_KritikStok DEFAULT 15,
    Aktif              BIT               NOT NULL CONSTRAINT DF_Urunler_Aktif DEFAULT 1,
    DisKaynakId        NVARCHAR(80)      NULL,
    VeriKaynagi        NVARCHAR(50)      NOT NULL CONSTRAINT DF_Urunler_Kaynak DEFAULT N'Manuel',
    GuncellenmeTarihi  DATETIME2         NOT NULL CONSTRAINT DF_Urunler_Guncellenme DEFAULT SYSDATETIME(),

    CONSTRAINT PK_Urunler PRIMARY KEY (UrunId),
    CONSTRAINT UQ_Urunler_SKU UNIQUE (SKU),
    CONSTRAINT FK_Urunler_Kategori FOREIGN KEY (KategoriId)
        REFERENCES dbo.Kategoriler(KategoriId),
    CONSTRAINT CK_Urunler_BirimFiyat CHECK (BirimFiyat > 0),
    CONSTRAINT CK_Urunler_MaliyetFiyat CHECK (MaliyetFiyat > 0),
    CONSTRAINT CK_Urunler_KritikStok CHECK (KritikStokSeviyesi >= 0),
    CONSTRAINT CK_Urunler_VeriKaynagi CHECK (VeriKaynagi IN (N'DummyJSON', N'FakeStore', N'Manuel'))
);
GO

-- Internetten alinan verilerin ayni kaynak+ID ile tekrar eklenmesini veritabani duzeyinde engelle
CREATE UNIQUE NONCLUSTERED INDEX UX_Urunler_DisKaynak
    ON dbo.Urunler (VeriKaynagi, DisKaynakId)
    WHERE DisKaynakId IS NOT NULL;
GO

-- ============================================================================
-- 5. URUN_TEDARIKCILERI TABLOSU (Urunler <-> Tedarikciler M:N Ara Tablosu)
-- ============================================================================
CREATE TABLE dbo.UrunTedarikcileri (
    UrunId          INT           NOT NULL,
    TedarikciId     INT           NOT NULL,
    TedarikFiyati   DECIMAL(12,2) NOT NULL,
    TeslimSuresiGun INT           NOT NULL CONSTRAINT DF_UrunTedarik_Teslim DEFAULT 5,
    BirincilMi      BIT           NOT NULL CONSTRAINT DF_UrunTedarik_Birincil DEFAULT 0,

    CONSTRAINT PK_UrunTedarikcileri PRIMARY KEY (UrunId, TedarikciId),
    CONSTRAINT FK_UrunTedarik_Urun FOREIGN KEY (UrunId)
        REFERENCES dbo.Urunler(UrunId) ON DELETE CASCADE,
    CONSTRAINT FK_UrunTedarik_Tedarikci FOREIGN KEY (TedarikciId)
        REFERENCES dbo.Tedarikciler(TedarikciId),
    CONSTRAINT CK_UrunTedarik_Fiyat CHECK (TedarikFiyati > 0),
    CONSTRAINT CK_UrunTedarik_Teslim CHECK (TeslimSuresiGun BETWEEN 1 AND 120)
);
GO

-- ============================================================================
-- 6. DEPOLAR TABLOSU
-- ============================================================================
CREATE TABLE dbo.Depolar (
    DepoId      INT IDENTITY(1,1) NOT NULL,
    DepoKodu    NVARCHAR(20)      NOT NULL,
    DepoAdi     NVARCHAR(120)     NOT NULL,
    Sehir       NVARCHAR(60)      NOT NULL,
    Bolge       NVARCHAR(40)      NOT NULL,
    Kapasite    INT               NOT NULL,
    Aktif       BIT               NOT NULL CONSTRAINT DF_Depolar_Aktif DEFAULT 1,

    CONSTRAINT PK_Depolar PRIMARY KEY (DepoId),
    CONSTRAINT UQ_Depolar_Kod UNIQUE (DepoKodu),
    CONSTRAINT CK_Depolar_Kapasite CHECK (Kapasite > 0),
    CONSTRAINT CK_Depolar_Bolge CHECK (Bolge IN (
        N'Marmara', N'Ege', N'Ic Anadolu', N'Akdeniz',
        N'Karadeniz', N'Dogu Anadolu', N'Guneydogu Anadolu'
    ))
);
GO

-- ============================================================================
-- 7. DEPO_STOKLARI TABLOSU (Depolar <-> Urunler M:N Ara Tablosu)
-- ============================================================================
CREATE TABLE dbo.DepoStoklari (
    DepoId        INT       NOT NULL,
    UrunId        INT       NOT NULL,
    MevcutMiktar  INT       NOT NULL CONSTRAINT DF_DepoStok_Mevcut DEFAULT 0,
    RezerveMiktar INT       NOT NULL CONSTRAINT DF_DepoStok_Rezerve DEFAULT 0,
    SonGuncelleme DATETIME2 NOT NULL CONSTRAINT DF_DepoStok_Guncelleme DEFAULT SYSDATETIME(),

    CONSTRAINT PK_DepoStoklari PRIMARY KEY (DepoId, UrunId),
    CONSTRAINT FK_DepoStok_Depo FOREIGN KEY (DepoId)
        REFERENCES dbo.Depolar(DepoId),
    CONSTRAINT FK_DepoStok_Urun FOREIGN KEY (UrunId)
        REFERENCES dbo.Urunler(UrunId) ON DELETE CASCADE,
    CONSTRAINT CK_DepoStok_Mevcut CHECK (MevcutMiktar >= 0),
    CONSTRAINT CK_DepoStok_Rezerve CHECK (RezerveMiktar >= 0)
);
GO

-- ============================================================================
-- 8. STOK_HAREKETLERI TABLOSU (Depo & Urun & Kullanici ile 1:N)
-- ============================================================================
CREATE TABLE dbo.StokHareketleri (
    HareketId     INT IDENTITY(1,1) NOT NULL,
    DepoId        INT               NOT NULL,
    UrunId        INT               NOT NULL,
    HareketTuru   NVARCHAR(20)      NOT NULL,
    Miktar        INT               NOT NULL,
    HareketTarihi DATETIME2         NOT NULL CONSTRAINT DF_StokHareket_Tarih DEFAULT SYSDATETIME(),
    Aciklama      NVARCHAR(250)     NULL,
    KullaniciId   INT               NULL,

    CONSTRAINT PK_StokHareketleri PRIMARY KEY (HareketId),
    CONSTRAINT FK_StokHareket_Depo FOREIGN KEY (DepoId)
        REFERENCES dbo.Depolar(DepoId),
    CONSTRAINT FK_StokHareket_Urun FOREIGN KEY (UrunId)
        REFERENCES dbo.Urunler(UrunId),
    CONSTRAINT FK_StokHareket_Kullanici FOREIGN KEY (KullaniciId)
        REFERENCES dbo.Kullanicilar(KullaniciId),
    CONSTRAINT CK_StokHareket_Tur CHECK (HareketTuru IN (N'GIRIS', N'CIKIS', N'IADE', N'SAYIM_DUZELTME')),
    CONSTRAINT CK_StokHareket_Miktar CHECK (Miktar > 0)
);
GO

-- ============================================================================
-- 9. MUSTERILER TABLOSU
-- ============================================================================
CREATE TABLE dbo.Musteriler (
    MusteriId   INT IDENTITY(1,1) NOT NULL,
    MusteriKodu NVARCHAR(30)      NOT NULL,
    AdSoyad     NVARCHAR(120)     NOT NULL,
    Eposta      NVARCHAR(150)     NOT NULL,
    Telefon     NVARCHAR(30)      NOT NULL,
    Sehir       NVARCHAR(60)      NOT NULL,
    Bolge       NVARCHAR(40)      NOT NULL,
    Segment     NVARCHAR(20)      NOT NULL CONSTRAINT DF_Musteriler_Segment DEFAULT N'Bireysel',
    KayitTarihi DATE              NOT NULL CONSTRAINT DF_Musteriler_Kayit DEFAULT CAST(GETDATE() AS DATE),

    CONSTRAINT PK_Musteriler PRIMARY KEY (MusteriId),
    CONSTRAINT UQ_Musteriler_Kod UNIQUE (MusteriKodu),
    CONSTRAINT UQ_Musteriler_Eposta UNIQUE (Eposta),
    CONSTRAINT CK_Musteriler_Segment CHECK (Segment IN (N'Bireysel', N'Kurumsal', N'VIP'))
);
GO

-- ============================================================================
-- 10. MUSTERI_PROFILLERI TABLOSU (Musteriler ile BIRE BIR - 1:1 Iliski)
-- ============================================================================
CREATE TABLE dbo.MusteriProfilleri (
    MusteriId         INT           NOT NULL,
    VergiNo           NVARCHAR(20)  NULL,
    KrediLimiti       DECIMAL(12,2) NOT NULL CONSTRAINT DF_MusteriProfil_Kredi DEFAULT 15000.00,
    SadakatPuani      INT           NOT NULL CONSTRAINT DF_MusteriProfil_Puan DEFAULT 0,
    TercihEdilenKanal NVARCHAR(20)  NOT NULL CONSTRAINT DF_MusteriProfil_Kanal DEFAULT N'Web',
    DogumTarihi       DATE          NULL,

    CONSTRAINT PK_MusteriProfilleri PRIMARY KEY (MusteriId),
    CONSTRAINT FK_MusteriProfil_Musteri FOREIGN KEY (MusteriId)
        REFERENCES dbo.Musteriler(MusteriId) ON DELETE CASCADE,
    CONSTRAINT CK_MusteriProfil_Kredi CHECK (KrediLimiti >= 0),
    CONSTRAINT CK_MusteriProfil_Puan CHECK (SadakatPuani >= 0),
    CONSTRAINT CK_MusteriProfil_Kanal CHECK (TercihEdilenKanal IN (N'Web', N'Mobil', N'B2B')),
    CONSTRAINT CK_MusteriProfil_Dogum CHECK (DogumTarihi IS NULL OR DogumTarihi < CAST(GETDATE() AS DATE))
);
GO

-- ============================================================================
-- 11. SIPARISLER TABLOSU (Musteriler ve Depolar ile 1:N)
-- ============================================================================
CREATE TABLE dbo.Siparisler (
    SiparisId     INT IDENTITY(1,1) NOT NULL,
    SiparisNo     NVARCHAR(30)      NOT NULL,
    MusteriId     INT               NOT NULL,
    DepoId        INT               NOT NULL,
    SiparisTarihi DATE              NOT NULL CONSTRAINT DF_Siparisler_Tarih DEFAULT CAST(GETDATE() AS DATE),
    TeslimTarihi  DATE              NULL,
    Durum         NVARCHAR(20)      NOT NULL CONSTRAINT DF_Siparisler_Durum DEFAULT N'Beklemede',
    ToplamTutar   DECIMAL(14,2)     NOT NULL CONSTRAINT DF_Siparisler_Toplam DEFAULT 0.00,

    CONSTRAINT PK_Siparisler PRIMARY KEY (SiparisId),
    CONSTRAINT UQ_Siparisler_No UNIQUE (SiparisNo),
    CONSTRAINT FK_Siparisler_Musteri FOREIGN KEY (MusteriId)
        REFERENCES dbo.Musteriler(MusteriId),
    CONSTRAINT FK_Siparisler_Depo FOREIGN KEY (DepoId)
        REFERENCES dbo.Depolar(DepoId),
    CONSTRAINT CK_Siparisler_Durum CHECK (Durum IN (N'Beklemede', N'Onaylandi', N'Kargoda', N'TeslimEdildi', N'Iptal')),
    CONSTRAINT CK_Siparisler_Toplam CHECK (ToplamTutar >= 0),
    CONSTRAINT CK_Siparisler_TarihSirasi CHECK (TeslimTarihi IS NULL OR TeslimTarihi >= SiparisTarihi)
);
GO

-- ============================================================================
-- 12. SIPARIS_DETAYLARI TABLOSU (Siparisler <-> Urunler M:N Ara Tablosu)
-- ============================================================================
CREATE TABLE dbo.SiparisDetaylari (
    SiparisDetayId INT IDENTITY(1,1) NOT NULL,
    SiparisId      INT               NOT NULL,
    UrunId         INT               NOT NULL,
    Adet           INT               NOT NULL,
    BirimFiyat     DECIMAL(12,2)     NOT NULL,
    IndirimOrani   DECIMAL(5,2)      NOT NULL CONSTRAINT DF_SiparisDetay_Indirim DEFAULT 0.00,

    CONSTRAINT PK_SiparisDetaylari PRIMARY KEY (SiparisDetayId),
    CONSTRAINT UQ_SiparisDetay_SiparisUrun UNIQUE (SiparisId, UrunId),
    CONSTRAINT FK_SiparisDetay_Siparis FOREIGN KEY (SiparisId)
        REFERENCES dbo.Siparisler(SiparisId) ON DELETE CASCADE,
    CONSTRAINT FK_SiparisDetay_Urun FOREIGN KEY (UrunId)
        REFERENCES dbo.Urunler(UrunId),
    CONSTRAINT CK_SiparisDetay_Adet CHECK (Adet > 0),
    CONSTRAINT CK_SiparisDetay_Fiyat CHECK (BirimFiyat > 0),
    CONSTRAINT CK_SiparisDetay_Indirim CHECK (IndirimOrani BETWEEN 0.00 AND 50.00)
);
GO

-- ============================================================================
-- 13. FATURALAR TABLOSU (Siparisler ile BIRE BIR - 1:1 Iliski)
-- ============================================================================
CREATE TABLE dbo.Faturalar (
    FaturaId      INT IDENTITY(1,1) NOT NULL,
    SiparisId     INT               NOT NULL,
    FaturaNo      NVARCHAR(30)      NOT NULL,
    FaturaTarihi  DATE              NOT NULL CONSTRAINT DF_Faturalar_Tarih DEFAULT CAST(GETDATE() AS DATE),
    OdemeYontemi  NVARCHAR(30)      NOT NULL,
    OdemeDurumu   NVARCHAR(20)      NOT NULL CONSTRAINT DF_Faturalar_Durum DEFAULT N'Bekliyor',
    KDVOrani      DECIMAL(5,2)      NOT NULL CONSTRAINT DF_Faturalar_KDV DEFAULT 20.00,
    GenelToplam   DECIMAL(14,2)     NOT NULL,

    CONSTRAINT PK_Faturalar PRIMARY KEY (FaturaId),
    CONSTRAINT UQ_Faturalar_SiparisId UNIQUE (SiparisId),
    CONSTRAINT UQ_Faturalar_FaturaNo UNIQUE (FaturaNo),
    CONSTRAINT FK_Faturalar_Siparis FOREIGN KEY (SiparisId)
        REFERENCES dbo.Siparisler(SiparisId) ON DELETE CASCADE,
    CONSTRAINT CK_Faturalar_Yontem CHECK (OdemeYontemi IN (N'KrediKarti', N'Havale', N'KapidaOdeme', N'KurumsalCari')),
    CONSTRAINT CK_Faturalar_Durum CHECK (OdemeDurumu IN (N'Odendi', N'Bekliyor', N'IadeEdildi')),
    CONSTRAINT CK_Faturalar_KDV CHECK (KDVOrani BETWEEN 0.00 AND 40.00),
    CONSTRAINT CK_Faturalar_Toplam CHECK (GenelToplam >= 0)
);
GO

-- ============================================================================
-- 14. VERI_AKTARIM_LOGLARI TABLOSU (API Senkronizasyon ve Kaynak Izleme)
-- ============================================================================
CREATE TABLE dbo.VeriAktarimLoglari (
    LogId             INT IDENTITY(1,1) NOT NULL,
    KaynakAdi         NVARCHAR(60)      NOT NULL,
    KaynakUrl         NVARCHAR(300)     NOT NULL,
    CalismaTarihi     DATETIME2         NOT NULL CONSTRAINT DF_VeriLog_Tarih DEFAULT SYSDATETIME(),
    ToplamOkunan      INT               NOT NULL CONSTRAINT DF_VeriLog_Okunan DEFAULT 0,
    EklenenSayisi     INT               NOT NULL CONSTRAINT DF_VeriLog_Eklenen DEFAULT 0,
    GuncellenenSayisi INT               NOT NULL CONSTRAINT DF_VeriLog_Guncellenen DEFAULT 0,
    AtlananMukerrer   INT               NOT NULL CONSTRAINT DF_VeriLog_Mukerrer DEFAULT 0,
    HataliKayit       INT               NOT NULL CONSTRAINT DF_VeriLog_Hatali DEFAULT 0,
    Durum             NVARCHAR(20)      NOT NULL CONSTRAINT DF_VeriLog_Durum DEFAULT N'Basarili',
    Notlar            NVARCHAR(400)     NULL,

    CONSTRAINT PK_VeriAktarimLoglari PRIMARY KEY (LogId),
    CONSTRAINT CK_VeriLog_Sayilar CHECK (
        ToplamOkunan >= 0 AND EklenenSayisi >= 0 AND
        GuncellenenSayisi >= 0 AND AtlananMukerrer >= 0 AND HataliKayit >= 0
    ),
    CONSTRAINT CK_VeriLog_Durum CHECK (Durum IN (N'Basarili', N'KismiBasarili', N'Basarisiz'))
);
GO

-- ============================================================================
-- PERFORMANS INDEKSLERI
-- ============================================================================
CREATE INDEX IX_Urunler_KategoriId ON dbo.Urunler(KategoriId);
CREATE INDEX IX_Siparisler_MusteriId ON dbo.Siparisler(MusteriId);
CREATE INDEX IX_Siparisler_TarihDurum ON dbo.Siparisler(SiparisTarihi, Durum);
CREATE INDEX IX_SiparisDetaylari_UrunId ON dbo.SiparisDetaylari(UrunId);
CREATE INDEX IX_StokHareketleri_Tarih ON dbo.StokHareketleri(HareketTarihi, DepoId, UrunId);
GO

-- ============================================================================
-- GORUNUMLER (VIEWS) - En Az 3 View Gereksinimi (4 View Tanimlandi)
-- ============================================================================

-- VIEW 1: Urun bazli toplam stok, rezerve stok ve kritik stok durum ozeti
CREATE OR ALTER VIEW dbo.vw_UrunStokOzet
AS
SELECT
    u.UrunId,
    u.SKU,
    u.UrunAdi,
    k.KategoriId,
    k.KategoriAdi,
    u.Marka,
    u.BirimFiyat,
    u.MaliyetFiyat,
    CAST(u.BirimFiyat - u.MaliyetFiyat AS DECIMAL(12,2)) AS BirimKar,
    u.KritikStokSeviyesi,
    u.VeriKaynagi,
    ISNULL(SUM(ds.MevcutMiktar), 0) AS ToplamStok,
    ISNULL(SUM(ds.RezerveMiktar), 0) AS ToplamRezerve,
    ISNULL(SUM(ds.MevcutMiktar - ds.RezerveMiktar), 0) AS KullanilabilirStok,
    CASE
        WHEN ISNULL(SUM(ds.MevcutMiktar), 0) = 0 THEN N'Tukendi'
        WHEN ISNULL(SUM(ds.MevcutMiktar), 0) <= u.KritikStokSeviyesi THEN N'Kritik'
        WHEN ISNULL(SUM(ds.MevcutMiktar), 0) <= u.KritikStokSeviyesi * 2 THEN N'Dikkat'
        ELSE N'Yeterli'
    END AS StokDurumu
FROM dbo.Urunler u
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
LEFT JOIN dbo.DepoStoklari ds ON ds.UrunId = u.UrunId
WHERE u.Aktif = 1
GROUP BY
    u.UrunId, u.SKU, u.UrunAdi, k.KategoriId, k.KategoriAdi,
    u.Marka, u.BirimFiyat, u.MaliyetFiyat, u.KritikStokSeviyesi, u.VeriKaynagi;
GO

-- VIEW 2: Siparis, musteri, depo, urun, kategori ve fatura birlestirilmis analiz gorunumu
CREATE OR ALTER VIEW dbo.vw_SiparisDetayAnaliz
AS
SELECT
    s.SiparisId,
    s.SiparisNo,
    s.SiparisTarihi,
    YEAR(s.SiparisTarihi) AS Yil,
    MONTH(s.SiparisTarihi) AS Ay,
    s.TeslimTarihi,
    s.Durum AS SiparisDurumu,
    m.MusteriId,
    m.AdSoyad AS MusteriAdi,
    m.Segment AS MusteriSegmenti,
    m.Sehir AS MusteriSehri,
    m.Bolge AS MusteriBolgesi,
    d.DepoId,
    d.DepoAdi,
    d.Bolge AS DepoBolgesi,
    u.UrunId,
    u.SKU,
    u.UrunAdi,
    u.VeriKaynagi,
    k.KategoriId,
    k.KategoriAdi,
    sd.Adet,
    sd.BirimFiyat,
    sd.IndirimOrani,
    CAST(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) AS DECIMAL(14,2)) AS NetSatirTutari,
    CAST(sd.Adet * (sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) - u.MaliyetFiyat) AS DECIMAL(14,2)) AS TahminiKar,
    f.FaturaNo,
    f.OdemeYontemi,
    f.OdemeDurumu
FROM dbo.Siparisler s
INNER JOIN dbo.Musteriler m ON m.MusteriId = s.MusteriId
INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
LEFT JOIN dbo.Faturalar f ON f.SiparisId = s.SiparisId;
GO

-- VIEW 3: Tedarikci performans ve maliyet ozeti
CREATE OR ALTER VIEW dbo.vw_TedarikciPerformans
AS
SELECT
    t.TedarikciId,
    t.FirmaAdi,
    t.Ulke,
    t.Sehir,
    t.Bolge,
    t.GuvenPuani,
    COUNT(ut.UrunId) AS TedarikEdilenUrunSayisi,
    CAST(ISNULL(AVG(ut.TedarikFiyati), 0) AS DECIMAL(12,2)) AS OrtalamaTedarikFiyati,
    CAST(ISNULL(AVG(CAST(ut.TeslimSuresiGun AS DECIMAL(10,2))), 0) AS DECIMAL(10,2)) AS OrtalamaTeslimSuresiGun,
    ISNULL(MIN(ut.TeslimSuresiGun), 0) AS EnHizliTeslimGun,
    ISNULL(MAX(ut.TeslimSuresiGun), 0) AS EnYavasTeslimGun
FROM dbo.Tedarikciler t
LEFT JOIN dbo.UrunTedarikcileri ut ON ut.TedarikciId = t.TedarikciId
WHERE t.Aktif = 1
GROUP BY t.TedarikciId, t.FirmaAdi, t.Ulke, t.Sehir, t.Bolge, t.GuvenPuani;
GO

-- VIEW 4: Aylik satis performansi ozeti (Iptal haric gerceklesen siparisler)
CREATE OR ALTER VIEW dbo.vw_AylikSatisPerformansi
AS
SELECT
    YEAR(s.SiparisTarihi) AS Yil,
    MONTH(s.SiparisTarihi) AS Ay,
    FORMAT(s.SiparisTarihi, 'yyyy-MM') AS Donem,
    COUNT(DISTINCT s.SiparisId) AS SiparisSayisi,
    COUNT(DISTINCT s.MusteriId) AS TekilMusteriSayisi,
    SUM(sd.Adet) AS ToplamSatilanAdet,
    CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS ToplamCiro,
    CAST(AVG(s.ToplamTutar) AS DECIMAL(12,2)) AS OrtalamaSiparisTutari
FROM dbo.Siparisler s
INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
WHERE s.Durum <> N'Iptal'
GROUP BY YEAR(s.SiparisTarihi), MONTH(s.SiparisTarihi), FORMAT(s.SiparisTarihi, 'yyyy-MM');
GO

PRINT N'StokZekaDB veritabani, 14 tablo, kisitlamalar ve 4 View basariyla olusturuldu.';
GO

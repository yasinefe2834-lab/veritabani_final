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


-- ============================================================================
-- BOLUM 2: VERI EKLEME (INSERT), GUNCELLEME (UPDATE) VE SILME (DELETE) SORGULARI
-- Not: Asagidaki DML sorgulari (6 INSERT, 6 UPDATE, 5 DELETE) her bir temel
-- tablo ve iliski tipi uzerinde calisacak sekilde hazirlanmistir.
-- ============================================================================

USE StokZekaDB;
GO

-- ----------------------------------------------------------------------------
-- INSERT-01: Yeni kategori ekleme
-- Amac: Urun kataloguna yeni bir ust/alt kategori tanimlamak.
-- ----------------------------------------------------------------------------
INSERT INTO dbo.Kategoriler (KategoriAdi, Aciklama, Aktif)
VALUES (N'Akıllı Ev Sistemleri', N'IoT tabanlı akıllı ev ve otomasyon ürünleri', 1);
GO

-- ----------------------------------------------------------------------------
-- INSERT-02: Yeni tedarikci ekleme
-- Amac: Guven puani ve bolge bilgileriyle yeni bir tedarikci kaydetmek.
-- ----------------------------------------------------------------------------
INSERT INTO dbo.Tedarikciler (FirmaAdi, YetkiliAdi, Eposta, Telefon, Ulke, Sehir, Bolge, GuvenPuani, Aktif)
VALUES (N'Trakya Akıllı Sistemler A.Ş.', N'Kadir Özcan', N'satis@trakyaakilli.com.tr', N'0282 310 4455', N'Turkiye', N'Tekirdağ', N'Marmara', 4.65, 1);
GO

-- ----------------------------------------------------------------------------
-- INSERT-03: Yeni urun ekleme (Manuel kaynak + fiyat/maliyet kisitlariyla)
-- Amac: Yeni eklenen kategoriye bagli benzersiz SKU'lu bir urun eklemek.
-- ----------------------------------------------------------------------------
INSERT INTO dbo.Urunler (SKU, UrunAdi, KategoriId, Marka, BirimFiyat, MaliyetFiyat, KritikStokSeviyesi, Aktif, VeriKaynagi)
VALUES (
    N'MAN-IOT-901',
    N'Akıllı Depo Sıcaklık ve Nem Sensörü Pro',
    (SELECT TOP 1 KategoriId FROM dbo.Kategoriler WHERE KategoriAdi = N'Akıllı Ev Sistemleri'),
    N'StokZeka IoT',
    1890.00,
    1120.00,
    20,
    1,
    N'Manuel'
);
GO

-- ----------------------------------------------------------------------------
-- INSERT-04: Yeni musteri ve 1:1 musteri profili ekleme
-- Amac: Musteriler tablosuna yeni kayit acip MusteriProfilleri ile 1:1 iliski kurmak.
-- ----------------------------------------------------------------------------
INSERT INTO dbo.Musteriler (MusteriKodu, AdSoyad, Eposta, Telefon, Sehir, Bolge, Segment, KayitTarihi)
VALUES (N'MST-DEMO-99', N'Cemre Aydınlık', N'cemre.aydinlik@ornek.com', N'0533 900 1122', N'İzmir', N'Ege', N'Kurumsal', CAST(GETDATE() AS DATE));

INSERT INTO dbo.MusteriProfilleri (MusteriId, VergiNo, KrediLimiti, SadakatPuani, TercihEdilenKanal)
VALUES (
    (SELECT MusteriId FROM dbo.Musteriler WHERE MusteriKodu = N'MST-DEMO-99'),
    N'TR9988776655',
    75000.00,
    500,
    N'B2B'
);
GO

-- ----------------------------------------------------------------------------
-- INSERT-05: Depo stok kaydi ve stok giris hareketi ekleme
-- Amac: Yeni urun icin merkez depoya ilk mal kabul stok girisini kaydetmek.
-- ----------------------------------------------------------------------------
INSERT INTO dbo.DepoStoklari (DepoId, UrunId, MevcutMiktar, RezerveMiktar)
VALUES (
    (SELECT TOP 1 DepoId FROM dbo.Depolar WHERE DepoKodu = N'DEP-IST-AVR'),
    (SELECT UrunId FROM dbo.Urunler WHERE SKU = N'MAN-IOT-901'),
    45,
    0
);

INSERT INTO dbo.StokHareketleri (DepoId, UrunId, HareketTuru, Miktar, Aciklama)
VALUES (
    (SELECT TOP 1 DepoId FROM dbo.Depolar WHERE DepoKodu = N'DEP-IST-AVR'),
    (SELECT UrunId FROM dbo.Urunler WHERE SKU = N'MAN-IOT-901'),
    N'GIRIS',
    45,
    N'İlk parti sensör mal kabul girişi'
);
GO

-- ----------------------------------------------------------------------------
-- INSERT-06: Yeni siparis, siparis detayi ve 1:1 fatura kaydi ekleme
-- Amac: Demo musterisi icin siparis, detay kalemi ve faturayi birlikte olusturmak.
-- ----------------------------------------------------------------------------
INSERT INTO dbo.Siparisler (SiparisNo, MusteriId, DepoId, SiparisTarihi, Durum, ToplamTutar)
VALUES (
    N'SIP-DEMO-99901',
    (SELECT MusteriId FROM dbo.Musteriler WHERE MusteriKodu = N'MST-DEMO-99'),
    (SELECT TOP 1 DepoId FROM dbo.Depolar WHERE DepoKodu = N'DEP-IST-AVR'),
    CAST(GETDATE() AS DATE),
    N'Onaylandi',
    3780.00
);

INSERT INTO dbo.SiparisDetaylari (SiparisId, UrunId, Adet, BirimFiyat, IndirimOrani)
VALUES (
    (SELECT SiparisId FROM dbo.Siparisler WHERE SiparisNo = N'SIP-DEMO-99901'),
    (SELECT UrunId FROM dbo.Urunler WHERE SKU = N'MAN-IOT-901'),
    2,
    1890.00,
    0.00
);

INSERT INTO dbo.Faturalar (SiparisId, FaturaNo, FaturaTarihi, OdemeYontemi, OdemeDurumu, KDVOrani, GenelToplam)
VALUES (
    (SELECT SiparisId FROM dbo.Siparisler WHERE SiparisNo = N'SIP-DEMO-99901'),
    N'FAT-DEMO-99901',
    CAST(GETDATE() AS DATE),
    N'KurumsalCari',
    N'Bekliyor',
    20.00,
    4536.00
);
GO

-- ----------------------------------------------------------------------------
-- UPDATE-01: Urun satis fiyati ve guncellenme tarihini guncelleme
-- Amac: Maliyet artisi nedeniyle secili urune %5 fiyat guncellemesi uygulamak.
-- ----------------------------------------------------------------------------
UPDATE dbo.Urunler
SET BirimFiyat = CAST(BirimFiyat * 1.05 AS DECIMAL(12,2)),
    GuncellenmeTarihi = SYSDATETIME()
WHERE SKU = N'MAN-IOT-901';
GO

-- ----------------------------------------------------------------------------
-- UPDATE-02: Depo stok miktarini siparis cikisi sonrasi guncelleme
-- Amac: Satilan 2 adet urunu merkez depo mevcut stokundan dusmek.
-- ----------------------------------------------------------------------------
UPDATE dbo.DepoStoklari
SET MevcutMiktar = MevcutMiktar - 2,
    SonGuncelleme = SYSDATETIME()
WHERE DepoId = (SELECT TOP 1 DepoId FROM dbo.Depolar WHERE DepoKodu = N'DEP-IST-AVR')
  AND UrunId = (SELECT UrunId FROM dbo.Urunler WHERE SKU = N'MAN-IOT-901')
  AND MevcutMiktar >= 2;
GO

-- ----------------------------------------------------------------------------
-- UPDATE-03: Siparis durumunu ve teslim tarihini guncelleme
-- Amac: Demo siparisini teslim edildi durumuna cekmek ve teslim tarihini islemek.
-- ----------------------------------------------------------------------------
UPDATE dbo.Siparisler
SET Durum = N'TeslimEdildi',
    TeslimTarihi = CAST(GETDATE() AS DATE)
WHERE SiparisNo = N'SIP-DEMO-99901';
GO

-- ----------------------------------------------------------------------------
-- UPDATE-04: Fatura odeme durumunu guncelleme (1:1 Fatura takibi)
-- Amac: Tahsilati gerceklesen faturanin durumunu 'Odendi' olarak isaretlemek.
-- ----------------------------------------------------------------------------
UPDATE dbo.Faturalar
SET OdemeDurumu = N'Odendi'
WHERE FaturaNo = N'FAT-DEMO-99901';
GO

-- ----------------------------------------------------------------------------
-- UPDATE-05: Musteri 1:1 profil kredi limiti ve sadakat puani artirimi
-- Amac: Alisveris yapan kurumsal musterinin sadakat puanini ve kredi limitini guncellemek.
-- ----------------------------------------------------------------------------
UPDATE dbo.MusteriProfilleri
SET SadakatPuani = SadakatPuani + 250,
    KrediLimiti = KrediLimiti + 10000.00
WHERE MusteriId = (SELECT MusteriId FROM dbo.Musteriler WHERE MusteriKodu = N'MST-DEMO-99');
GO

-- ----------------------------------------------------------------------------
-- UPDATE-06: Tedarikci guven puanini guncelleme
-- Amac: Zamaninda teslimat sonrasi tedarikci guven puanini 4.80'e yukseltmek.
-- ----------------------------------------------------------------------------
UPDATE dbo.Tedarikciler
SET GuvenPuani = 4.80
WHERE FirmaAdi = N'Trakya Akıllı Sistemler A.Ş.';
GO

-- ----------------------------------------------------------------------------
-- DELETE-01: Demo siparisin (ve ON DELETE CASCADE ile detay + faturanin) silinmesi
-- Amac: Test amacli olusturulan demo siparisi iliskili kayitlariyla temizlemek.
-- ----------------------------------------------------------------------------
DELETE FROM dbo.Siparisler
WHERE SiparisNo = N'SIP-DEMO-99901';
GO

-- ----------------------------------------------------------------------------
-- DELETE-02: Demo stok hareketinin silinmesi
-- Amac: Demo urune ait test stok hareketini kaldirmak.
-- ----------------------------------------------------------------------------
DELETE FROM dbo.StokHareketleri
WHERE UrunId = (SELECT UrunId FROM dbo.Urunler WHERE SKU = N'MAN-IOT-901');
GO

-- ----------------------------------------------------------------------------
-- DELETE-03: Demo urunun (ve DepoStoklari baglantilarinin) silinmesi
-- Amac: Iliskili siparisi kalmayan test urununu katalogdan silmek.
-- ----------------------------------------------------------------------------
DELETE FROM dbo.Urunler
WHERE SKU = N'MAN-IOT-901';
GO

-- ----------------------------------------------------------------------------
-- DELETE-04: Demo musterinin (ve 1:1 profilinin) silinmesi
-- Amac: Siparisi olmayan test musterisini sistemden kaldirmak.
-- ----------------------------------------------------------------------------
DELETE FROM dbo.Musteriler
WHERE MusteriKodu = N'MST-DEMO-99';
GO

-- ----------------------------------------------------------------------------
-- DELETE-05: Demo tedarikci ve bos demo kategorinin silinmesi
-- Amac: Iliskili urunu kalmayan test tedarikci ve kategoriyi temizlemek.
-- ----------------------------------------------------------------------------
DELETE FROM dbo.Tedarikciler
WHERE FirmaAdi = N'Trakya Akıllı Sistemler A.Ş.';

DELETE FROM dbo.Kategoriler
WHERE KategoriAdi = N'Akıllı Ev Sistemleri';
GO


-- ============================================================================
-- BOLUM 3: 18 ILERI DUZEY SQL ANALIZ VE RAPORLAMA SORGUSU
-- Tum sorgular web uygulamasindaki "SQL Sorgulama ve Raporlama Paneli" ile
-- birebir aynidir. Parametreli sorgularin ornek varsayilan degerleri asagida
-- DECLARE bloklariyla tanimlanmistir.
-- ============================================================================

USE StokZekaDB;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q01: Belirli Dönemde En Yüksek Ciro Getiren İlk 10 Ürün
-- Amac       : Seçilen tarih aralığında en çok satış geliri üreten ilk 10 ürünü, kategori ve tahmini kâr bilgileriyle sıralar.
-- Teknikler  : 3+ Tablo JOIN, WHERE, BETWEEN, GROUP BY, SUM, ORDER BY
-- ----------------------------------------------------------------------------
DECLARE @BaslangicTarihi DATE = '2025-01-01';
DECLARE @BitisTarihi DATE = '2026-12-31';
SELECT TOP 10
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
ORDER BY ToplamCiro DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q02: Kendi Kategori Ortalamasının Üzerindeki Ürünler
-- Amac       : İlişkili alt sorgu (Correlated Subquery) kullanarak her ürünün fiyatını kendi kategorisinin ortalama fiyatıyla kıyaslar.
-- Teknikler  : Correlated Subquery, INNER JOIN, AVG, ORDER BY
-- ----------------------------------------------------------------------------
DECLARE @MinFarkYuzde DECIMAL(14,2) = 10;
SELECT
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
ORDER BY FarkYuzdesi DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q03: Hiç Sipariş Vermemiş Müşteriler ve Profil Bilgileri
-- Amac       : Sisteme kayıtlı olduğu halde henüz hiç sipariş oluşturmamış müşterileri pazarlama kazanım kampanyaları için listeler.
-- Teknikler  : LEFT JOIN, 3+ Tablo JOIN, WHERE, ORDER BY
-- ----------------------------------------------------------------------------
DECLARE @Segment NVARCHAR(100) = N'';
SELECT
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
ORDER BY m.KayitTarihi ASC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q04: Hiç Satılmamış Ürünler ve Depo Stok Maliyeti
-- Amac       : Sipariş detaylarında hiç yer almayan hareketsiz ürünleri ve bunların depolarda bağladığı stok maliyetini tespit eder.
-- Teknikler  : LEFT JOIN, 3+ Tablo JOIN, GROUP BY, SUM, HAVING
-- ----------------------------------------------------------------------------
DECLARE @MinStok INT = 0;
SELECT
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
ORDER BY BagliStokMaliyeti DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q05: Aylık Satış Cirosu ve Önceki Aya Göre Değişim Oranı
-- Amac       : View ve LAG pencere fonksiyonu kullanarak dönemsel büyüme veya daralma trendini yüzde bazında hesaplar.
-- Teknikler  : View, CASE WHEN, ORDER BY, Window LAG
-- ----------------------------------------------------------------------------
DECLARE @Yil INT = 0;
WITH AylikVeri AS (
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
ORDER BY Yil, Ay;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q06: Kategori Bazında Fiyat İstatistikleri ve Stok Değerlemesi
-- Amac       : Her kategorideki ürün sayısı, en düşük/en yüksek/ortalama fiyat ve toplam stok değerini analiz eder.
-- Teknikler  : INNER JOIN, GROUP BY, HAVING, COUNT, MIN, MAX, AVG, SUM
-- ----------------------------------------------------------------------------
DECLARE @MinUrunSayisi INT = 3;
SELECT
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
ORDER BY ToplamStokMaliyeti DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q07: Her Kategoride En Çok Gelir Getiren İlk 3 Ürün
-- Amac       : Her kategori içerisinde satış lideri olan ilk 3 ürünü pencere sıralaması ve alt sorgu ile çıkarır.
-- Teknikler  : Subquery, 3+ Tablo JOIN, GROUP BY, SUM, ROW_NUMBER
-- ----------------------------------------------------------------------------
DECLARE @TopN INT = 3;
SELECT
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
ORDER BY KategoriAdi ASC, Sira ASC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q08: Her Kategorinin En Pahalı Ürünü
-- Amac       : İlişkili alt sorgu (Correlated Subquery) kullanarak her kategoride maksimum birim fiyata sahip ürünü bulur.
-- Teknikler  : Correlated Subquery, INNER JOIN, MAX, ORDER BY
-- ----------------------------------------------------------------------------
SELECT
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
ORDER BY u.BirimFiyat DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q09: Bölgesel Satış ve Depo Operasyon Performansı
-- Amac       : Türkiye coğrafi bölgelerine göre sipariş hacmi, toplam ciro, kâr ve ortalama teslim süresini karşılaştırır.
-- Teknikler  : View, GROUP BY, HAVING, COUNT, SUM, AVG, DISTINCT
-- ----------------------------------------------------------------------------
DECLARE @MinCiro DECIMAL(14,2) = 0;
SELECT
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
ORDER BY ToplamCiro DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q10: Farklı Veri Kaynaklarının (DummyJSON vs FakeStore vs Manuel) Karşılaştırması
-- Amac       : Otomatik çekilen farklı açık API kaynakları ile manuel eklenen ürünlerin fiyat, kâr marjı ve satış başarısını kıyaslar.
-- Teknikler  : LEFT JOIN, GROUP BY, AVG, SUM, COUNT, CASE WHEN
-- ----------------------------------------------------------------------------
SELECT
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
ORDER BY ToplamCiro DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q11: Kritik Stok Eşiği Altındaki Ürünler ve Öncelikli Tedarikçi Önerisi
-- Amac       : Stoğu kritik eşiğin altında kalan ürünleri birincil tedarikçi, teslim süresi ve aciliyet derecesiyle raporlar.
-- Teknikler  : View, 3+ Tablo JOIN, WHERE, IN, CASE WHEN, ORDER BY
-- ----------------------------------------------------------------------------
DECLARE @KategoriAdi NVARCHAR(100) = N'';
SELECT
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
ORDER BY v.ToplamStok ASC, ut.TeslimSuresiGun ASC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q12: Kurumsal/VIP Olup Son X Günde Sipariş Vermeyen Müşteriler
-- Amac       : Bir koşulu sağlayıp (VIP/Kurumsal segment) diğerini sağlamayan (yakın dönem siparişi olmayan) kayıp riskli müşterileri bulur.
-- Teknikler  : Subquery, IN, NOT EXISTS, INNER JOIN, WHERE
-- ----------------------------------------------------------------------------
DECLARE @GunSayisi INT = 90;
SELECT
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
ORDER BY mp.KrediLimiti DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q13: İki Farklı Yılın Kategori Bazlı Satış Karşılaştırması
-- Amac       : Seçilen iki yılın kategori bazındaki satış gelirlerini yan yana getirir ve yıllık büyüme oranını hesaplar.
-- Teknikler  : CASE WHEN, 3+ Tablo JOIN, GROUP BY, SUM, HAVING, IN
-- ----------------------------------------------------------------------------
DECLARE @Yil1 INT = 2025;
DECLARE @Yil2 INT = 2026;
SELECT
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
ORDER BY CiroFarki DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q14: En Sık Birlikte Satın Alınan Ürün Çiftleri (Sepet Analizi)
-- Amac       : Aynı siparişte birlikte geçen ürün çiftlerini Self-JOIN ile bularak çapraz satış fırsatlarını ortaya çıkarır.
-- Teknikler  : Self-JOIN, 3+ Tablo JOIN, GROUP BY, COUNT, HAVING, ORDER BY
-- ----------------------------------------------------------------------------
DECLARE @MinBirliktelik INT = 2;
SELECT TOP 20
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
ORDER BY BirlikteSiparisSayisi DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q15: Müşteri Segmentlerinin Toplam Ciro İçindeki Payı
-- Amac       : Bireysel, Kurumsal ve VIP segmentlerinin toplam gelirden aldığı yüzdelik payı alt sorgu ile hesaplar.
-- Teknikler  : Subquery, INNER JOIN, GROUP BY, SUM, AVG, COUNT, DISTINCT
-- ----------------------------------------------------------------------------
SELECT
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
ORDER BY SegmentCirosu DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q16: Çok Kriterli Tedarikçi Performans ve Risk Sıralaması
-- Amac       : Tedarikçileri güven puanı, ortalama teslim süresi ve ürün portföyü büyüklüğüne göre çok kriterli olarak derecelendirir.
-- Teknikler  : View, LIKE, BETWEEN, CASE WHEN, ORDER BY
-- ----------------------------------------------------------------------------
DECLARE @AnahtarKelime NVARCHAR(100) = N'';
DECLARE @MinPuan DECIMAL(14,2) = 3;
SELECT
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
ORDER BY PerformansSkoru DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q17: Faturası Eksik veya Ödemesi Bekleyen Yüksek Tutarlı Siparişler
-- Amac       : Onaylanmış/Teslim edilmiş olduğu halde ödemesi bekleyen veya faturası oluşmamış riskli siparişleri tespit eder.
-- Teknikler  : LEFT JOIN, Subquery, WHERE, IN, CASE WHEN
-- ----------------------------------------------------------------------------
SELECT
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
ORDER BY s.ToplamTutar DESC;
GO

-- ----------------------------------------------------------------------------
-- SORGU Q18: Depo Kapasite Doluluk Oranları ve Stok Hareket Yoğunluğu
-- Amac       : Her deponun kapasite kullanım yüzdesini, barındırdığı tekil ürün sayısını ve giriş/çıkış hareket hacmini özetler.
-- Teknikler  : LEFT JOIN, Subquery, GROUP BY, SUM, COUNT, DISTINCT, CASE WHEN
-- ----------------------------------------------------------------------------
SELECT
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
ORDER BY DolulukYuzdesi DESC;
GO

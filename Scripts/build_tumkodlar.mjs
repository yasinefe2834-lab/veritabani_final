/**
 * StokZeka - TumKodlar.sql Birlestirici Script
 * PDF Bolum 6 ve 13 gereksinimlerine uygun olarak:
 *   - Veritabani, 14 tablo, PK/FK, NOT NULL/UNIQUE/CHECK/DEFAULT kisitlamalari ve 4 View
 *   - 6 adet INSERT, 6 adet UPDATE, 5 adet DELETE (her biri numarali ve Turkce yorumlu)
 *   - 18 adet Ileri Duzey SELECT / JOIN / Subquery / Correlated Subquery / CASE WHEN / View analiz sorgusu
 * tek bir TumKodlar.sql dosyasinda toplanir.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ANALYTICS_QUERIES } from '../SourceCode/backend/src/queries/analyticsQueries.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const schemaSql = fs.readFileSync(path.join(ROOT, 'Scripts', 'schema.sql'), 'utf8');

const crudSection = `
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
`;

let analyticsSection = `
-- ============================================================================
-- BOLUM 3: 18 ILERI DUZEY SQL ANALIZ VE RAPORLAMA SORGUSU
-- Tum sorgular web uygulamasindaki "SQL Sorgulama ve Raporlama Paneli" ile
-- birebir aynidir. Parametreli sorgularin ornek varsayilan degerleri asagida
-- DECLARE bloklariyla tanimlanmistir.
-- ============================================================================

USE StokZekaDB;
GO
`;

for (const q of ANALYTICS_QUERIES) {
  analyticsSection += `\n-- ----------------------------------------------------------------------------\n`;
  analyticsSection += `-- SORGU ${q.code}: ${q.name}\n`;
  analyticsSection += `-- Amac       : ${q.purpose}\n`;
  analyticsSection += `-- Teknikler  : ${q.techniques.join(', ')}\n`;
  analyticsSection += `-- ----------------------------------------------------------------------------\n`;

  if (q.params && q.params.length > 0) {
    for (const p of q.params) {
      let sqlType = 'NVARCHAR(100)';
      let sqlVal = `N'${p.defaultValue}'`;
      if (p.type === 'int') {
        sqlType = 'INT';
        sqlVal = String(p.defaultValue);
      } else if (p.type === 'decimal') {
        sqlType = 'DECIMAL(14,2)';
        sqlVal = String(p.defaultValue);
      } else if (p.type === 'date') {
        sqlType = 'DATE';
        sqlVal = `'${p.defaultValue}'`;
      }
      analyticsSection += `DECLARE @${p.name} ${sqlType} = ${sqlVal};\n`;
    }
  }
  analyticsSection += `${q.sql}\nGO\n`;
}

const fullSql = `${schemaSql}\n${crudSection}\n${analyticsSection}`;
fs.writeFileSync(path.join(ROOT, 'TumKodlar.sql'), '\uFEFF' + fullSql, 'utf8');
console.log(`TumKodlar.sql basariyla olusturuldu (${fullSql.split('\n').length} satir).`);

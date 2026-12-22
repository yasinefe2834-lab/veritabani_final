import express from 'express';
import { executeQuery } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/dashboard/filters
 * Dinamik filtre seceneklerini veritabanindan canli olarak ceker.
 */
router.get('/filters', requireAuth, async (req, res) => {
  try {
    const [cats, regions, years] = await Promise.all([
      executeQuery('SELECT KategoriId, KategoriAdi FROM dbo.Kategoriler WHERE Aktif = 1 ORDER BY KategoriAdi;'),
      executeQuery('SELECT DISTINCT Bolge FROM dbo.Depolar WHERE Aktif = 1 ORDER BY Bolge;'),
      executeQuery('SELECT DISTINCT YEAR(SiparisTarihi) AS Yil FROM dbo.Siparisler ORDER BY Yil DESC;')
    ]);

    res.json({
      kategoriler: cats.recordset,
      bolgeler: regions.recordset.map((r) => r.Bolge),
      yillar: years.recordset.map((y) => y.Yil),
      durumlar: ['Beklemede', 'Onaylandi', 'Kargoda', 'TeslimEdildi', 'Iptal']
    });
  } catch (err) {
    res.status(500).json({ error: `Filtre verileri alınamadı: ${err.message}` });
  }
});

/**
 * GET /api/dashboard/overview
 * Secilen filtrelere gore 6 dinamik KPI ve 6 farkli grafik veri setini SQL ile hesaplar.
 */
router.get('/overview', requireAuth, async (req, res) => {
  try {
    const startDate = req.query.startDate || '2024-01-01';
    const endDate = req.query.endDate || '2026-12-31';
    const year = req.query.year ? Number(req.query.year) : 0;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : 0;
    const region = req.query.region || '';
    const status = req.query.status || '';

    const commonParams = [
      { name: 'StartDate', type: 'date', value: startDate },
      { name: 'EndDate', type: 'date', value: endDate },
      { name: 'Yil', type: 'int', value: year },
      { name: 'KategoriId', type: 'int', value: categoryId },
      { name: 'Bolge', type: 'string', value: region },
      { name: 'Durum', type: 'string', value: status }
    ];

    const filterWhere = `
      WHERE s.SiparisTarihi BETWEEN @StartDate AND @EndDate
        AND (@Yil = 0 OR YEAR(s.SiparisTarihi) = @Yil)
        AND (@KategoriId = 0 OR u.KategoriId = @KategoriId)
        AND (@Bolge = N'' OR d.Bolge = @Bolge)
        AND ((@Durum = N'' AND s.Durum <> N'Iptal') OR (@Durum <> N'' AND s.Durum = @Durum))
    `;

    // 1) KPI Sorgulari (6 Dinamik KPI)
    const kpiSalesRes = await executeQuery(
      `SELECT
          COUNT(DISTINCT s.SiparisId) AS ToplamSiparis,
          CAST(ISNULL(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)), 0) AS DECIMAL(14,2)) AS ToplamCiro,
          CAST(ISNULL(SUM(sd.Adet * (sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) - u.MaliyetFiyat)), 0) AS DECIMAL(14,2)) AS ToplamKar,
          ISNULL(SUM(sd.Adet), 0) AS SatilanAdet,
          CAST(
            CASE WHEN COUNT(DISTINCT s.SiparisId) = 0 THEN 0
                 ELSE SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) / COUNT(DISTINCT s.SiparisId)
            END AS DECIMAL(12,2)
          ) AS OrtalamaSepet
       FROM dbo.Siparisler s
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
       INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
       ${filterWhere};`,
      commonParams
    );

    const kpiInventoryRes = await executeQuery(
      `SELECT
          COUNT(*) AS AktifUrunSayisi,
          SUM(CASE WHEN StokDurumu IN (N'Kritik', N'Tukendi') THEN 1 ELSE 0 END) AS KritikStokSayisi,
          ISNULL(SUM(ToplamStok), 0) AS ToplamStokAdedi
       FROM dbo.vw_UrunStokOzet
       WHERE (@KategoriId = 0 OR KategoriId = @KategoriId);`,
      [{ name: 'KategoriId', type: 'int', value: categoryId }]
    );

    const kpiCustomerRes = await executeQuery(
      `SELECT COUNT(*) AS ToplamMusteri
       FROM dbo.Musteriler
       WHERE (@Bolge = N'' OR Bolge = @Bolge);`,
      [{ name: 'Bolge', type: 'string', value: region }]
    );

    // 2) Grafik 1 (Cizgi): Aylik Ciro ve Siparis Trendi
    const monthlyTrendRes = await executeQuery(
      `SELECT
          FORMAT(s.SiparisTarihi, 'yyyy-MM') AS Donem,
          COUNT(DISTINCT s.SiparisId) AS SiparisSayisi,
          CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS Ciro
       FROM dbo.Siparisler s
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
       INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
       ${filterWhere}
       GROUP BY FORMAT(s.SiparisTarihi, 'yyyy-MM')
       ORDER BY Donem ASC;`,
      commonParams
    );

    // 3) Grafik 2 (Cubuk): Kategori Bazli En Yuksek Ciro (Ilk 10 Kategori)
    const categorySalesRes = await executeQuery(
      `SELECT TOP 10
          k.KategoriAdi,
          CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS Ciro,
          SUM(sd.Adet) AS Adet
       FROM dbo.Siparisler s
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
       INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
       INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
       ${filterWhere}
       GROUP BY k.KategoriAdi
       ORDER BY Ciro DESC;`,
      commonParams
    );

    // 4) Grafik 3 (Halka / Doughnut): Musteri Segmenti Ciro Dagilimi
    const segmentSalesRes = await executeQuery(
      `SELECT
          m.Segment,
          COUNT(DISTINCT s.SiparisId) AS SiparisSayisi,
          CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS Ciro
       FROM dbo.Siparisler s
       INNER JOIN dbo.Musteriler m ON m.MusteriId = s.MusteriId
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
       INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
       ${filterWhere}
       GROUP BY m.Segment
       ORDER BY Ciro DESC;`,
      commonParams
    );

    // 5) Grafik 4 (Yatay Karsilastirmali Cubuk): Bolge Bazli Ciro ve Tahmini Kar
    const regionPerfRes = await executeQuery(
      `SELECT
          d.Bolge,
          CAST(SUM(sd.Adet * sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0)) AS DECIMAL(14,2)) AS Ciro,
          CAST(SUM(sd.Adet * (sd.BirimFiyat * (1.0 - sd.IndirimOrani / 100.0) - u.MaliyetFiyat)) AS DECIMAL(14,2)) AS Kar
       FROM dbo.Siparisler s
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
       INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
       ${filterWhere}
       GROUP BY d.Bolge
       ORDER BY Ciro DESC;`,
      commonParams
    );

    // 6) Grafik 5 (Dagilim / Scatter): Urun Birim Fiyati vs Toplam Satis Adedi
    const scatterRes = await executeQuery(
      `SELECT TOP 60
          u.UrunAdi,
          u.BirimFiyat,
          SUM(sd.Adet) AS SatisAdedi
       FROM dbo.Siparisler s
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       INNER JOIN dbo.SiparisDetaylari sd ON sd.SiparisId = s.SiparisId
       INNER JOIN dbo.Urunler u ON u.UrunId = sd.UrunId
       ${filterWhere}
       GROUP BY u.UrunAdi, u.BirimFiyat
       ORDER BY SatisAdedi DESC;`,
      commonParams
    );

    // 7) Grafik 6 (Yigilmis Cubuk): Depo Bazli Stok Hareketleri (GIRIS / CIKIS / IADE)
    const warehouseMovRes = await executeQuery(
      `SELECT
          d.DepoKodu,
          d.Sehir,
          SUM(CASE WHEN sh.HareketTuru = N'GIRIS' THEN sh.Miktar ELSE 0 END) AS GirisMiktar,
          SUM(CASE WHEN sh.HareketTuru = N'CIKIS' THEN sh.Miktar ELSE 0 END) AS CikisMiktar,
          SUM(CASE WHEN sh.HareketTuru = N'IADE' THEN sh.Miktar ELSE 0 END) AS IadeMiktar
       FROM dbo.Depolar d
       LEFT JOIN dbo.StokHareketleri sh
           ON sh.DepoId = d.DepoId
          AND CAST(sh.HareketTarihi AS DATE) BETWEEN @StartDate AND @EndDate
          AND (@Yil = 0 OR YEAR(sh.HareketTarihi) = @Yil)
       WHERE (@Bolge = N'' OR d.Bolge = @Bolge)
       GROUP BY d.DepoKodu, d.Sehir
       ORDER BY GirisMiktar DESC;`,
      [
        { name: 'StartDate', type: 'date', value: startDate },
        { name: 'EndDate', type: 'date', value: endDate },
        { name: 'Yil', type: 'int', value: year },
        { name: 'Bolge', type: 'string', value: region }
      ]
    );

    // 8) Kritik Stoktaki Ilk 8 Urun (Hizli Uyari Tablosu)
    const criticalListRes = await executeQuery(
      `SELECT TOP 8
          SKU, UrunAdi, KategoriAdi, ToplamStok, KritikStokSeviyesi, StokDurumu
       FROM dbo.vw_UrunStokOzet
       WHERE StokDurumu IN (N'Tukendi', N'Kritik')
         AND (@KategoriId = 0 OR KategoriId = @KategoriId)
       ORDER BY ToplamStok ASC;`,
      [{ name: 'KategoriId', type: 'int', value: categoryId }]
    );

    const salesKpi = kpiSalesRes.recordset[0] || {};
    const invKpi = kpiInventoryRes.recordset[0] || {};
    const custKpi = kpiCustomerRes.recordset[0] || {};

    res.json({
      kpis: {
        toplamCiro: Number(salesKpi.ToplamCiro || 0),
        toplamKar: Number(salesKpi.ToplamKar || 0),
        toplamSiparis: Number(salesKpi.ToplamSiparis || 0),
        satilanAdet: Number(salesKpi.SatilanAdet || 0),
        ortalamaSepet: Number(salesKpi.OrtalamaSepet || 0),
        aktifUrunSayisi: Number(invKpi.AktifUrunSayisi || 0),
        kritikStokSayisi: Number(invKpi.KritikStokSayisi || 0),
        toplamMusteri: Number(custKpi.ToplamMusteri || 0)
      },
      charts: {
        monthlyTrend: monthlyTrendRes.recordset,
        categorySales: categorySalesRes.recordset,
        segmentSales: segmentSalesRes.recordset,
        regionPerformance: regionPerfRes.recordset,
        priceVsQuantity: scatterRes.recordset,
        warehouseMovements: warehouseMovRes.recordset
      },
      criticalProducts: criticalListRes.recordset
    });
  } catch (err) {
    res.status(500).json({ error: `Dashboard verileri hesaplanamadı: ${err.message}` });
  }
});

export default router;

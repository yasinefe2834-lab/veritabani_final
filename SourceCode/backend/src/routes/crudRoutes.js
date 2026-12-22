import express from 'express';
import { executeQuery, executeTransaction, formatSqlError } from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { syncExternalApis } from '../services/syncService.js';

const router = express.Router();

// ============================================================================
// 1. URUNLER CRUD (Arama, Kategori, Stok Durumu, Kaynak, Fiyat Araligi Filtreli)
// ============================================================================
router.get('/products', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : 0;
    const stockStatus = String(req.query.stockStatus || '').trim();
    const source = String(req.query.source || '').trim();
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : 0;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : 99999999;

    const result = await executeQuery(
      `SELECT
          v.UrunId, v.SKU, v.UrunAdi, v.KategoriId, v.KategoriAdi, v.Marka,
          v.BirimFiyat, v.MaliyetFiyat, v.BirimKar, v.KritikStokSeviyesi,
          v.VeriKaynagi, v.ToplamStok, v.ToplamRezerve, v.KullanilabilirStok, v.StokDurumu,
          u.GuncellenmeTarihi
       FROM dbo.vw_UrunStokOzet v
       INNER JOIN dbo.Urunler u ON u.UrunId = v.UrunId
       WHERE (@Q = N'' OR v.UrunAdi LIKE N'%' + @Q + N'%' OR v.SKU LIKE N'%' + @Q + N'%' OR v.Marka LIKE N'%' + @Q + N'%')
         AND (@KatId = 0 OR v.KategoriId = @KatId)
         AND (@StokDurum = N'' OR v.StokDurumu = @StokDurum)
         AND (@Kaynak = N'' OR v.VeriKaynagi = @Kaynak)
         AND v.BirimFiyat BETWEEN @MinFiyat AND @MaxFiyat
       ORDER BY v.UrunId DESC;`,
      [
        { name: 'Q', type: 'string', value: q },
        { name: 'KatId', type: 'int', value: categoryId },
        { name: 'StokDurum', type: 'string', value: stockStatus },
        { name: 'Kaynak', type: 'string', value: source },
        { name: 'MinFiyat', type: 'decimal', value: minPrice },
        { name: 'MaxFiyat', type: 'decimal', value: maxPrice }
      ]
    );
    res.json({ items: result.recordset, total: result.recordset.length });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/products', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { sku, urunAdi, kategoriId, marka, birimFiyat, maliyetFiyat, kritikStokSeviyesi } = req.body || {};

    if (!sku || !urunAdi || !kategoriId) {
      return res.status(400).json({ error: 'Zorunlu alan hatası: SKU, Ürün Adı ve Kategori zorunludur.' });
    }
    if (Number(birimFiyat) <= 0 || Number(maliyetFiyat) <= 0) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Birim fiyat ve maliyet fiyatı sıfırdan büyük olmalıdır.' });
    }
    if (Number(kritikStokSeviyesi) < 0) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Kritik stok seviyesi negatif olamaz.' });
    }

    const inserted = await executeQuery(
      `INSERT INTO dbo.Urunler (
          SKU, UrunAdi, KategoriId, Marka, BirimFiyat, MaliyetFiyat,
          KritikStokSeviyesi, Aktif, VeriKaynagi, GuncellenmeTarihi
       )
       OUTPUT INSERTED.*
       VALUES (
          @SKU, @UrunAdi, @KategoriId, @Marka, @BirimFiyat, @MaliyetFiyat,
          @Kritik, 1, N'Manuel', SYSDATETIME()
       );`,
      [
        { name: 'SKU', type: 'string', value: String(sku).trim().toUpperCase() },
        { name: 'UrunAdi', type: 'string', value: String(urunAdi).trim() },
        { name: 'KategoriId', type: 'int', value: Number(kategoriId) },
        { name: 'Marka', type: 'string', value: String(marka || 'Genel').trim() },
        { name: 'BirimFiyat', type: 'decimal', value: Number(birimFiyat) },
        { name: 'MaliyetFiyat', type: 'decimal', value: Number(maliyetFiyat) },
        { name: 'Kritik', type: 'int', value: Number(kritikStokSeviyesi ?? 10) }
      ]
    );
    res.status(201).json({ message: 'Yeni ürün başarıyla eklendi.', item: inserted.recordset[0] });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.put('/products/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { sku, urunAdi, kategoriId, marka, birimFiyat, maliyetFiyat, kritikStokSeviyesi } = req.body || {};

    if (!sku || !urunAdi || !kategoriId) {
      return res.status(400).json({ error: 'Zorunlu alan hatası: SKU, Ürün Adı ve Kategori boş olamaz.' });
    }
    if (Number(birimFiyat) <= 0 || Number(maliyetFiyat) <= 0 || Number(kritikStokSeviyesi) < 0) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Fiyatlar pozitif, kritik stok 0 veya büyük olmalıdır.' });
    }

    const updated = await executeQuery(
      `UPDATE dbo.Urunler
       SET SKU = @SKU,
           UrunAdi = @UrunAdi,
           KategoriId = @KategoriId,
           Marka = @Marka,
           BirimFiyat = @BirimFiyat,
           MaliyetFiyat = @MaliyetFiyat,
           KritikStokSeviyesi = @Kritik,
           GuncellenmeTarihi = SYSDATETIME()
       OUTPUT INSERTED.*
       WHERE UrunId = @Id;`,
      [
        { name: 'Id', type: 'int', value: id },
        { name: 'SKU', type: 'string', value: String(sku).trim().toUpperCase() },
        { name: 'UrunAdi', type: 'string', value: String(urunAdi).trim() },
        { name: 'KategoriId', type: 'int', value: Number(kategoriId) },
        { name: 'Marka', type: 'string', value: String(marka || 'Genel').trim() },
        { name: 'BirimFiyat', type: 'decimal', value: Number(birimFiyat) },
        { name: 'MaliyetFiyat', type: 'decimal', value: Number(maliyetFiyat) },
        { name: 'Kritik', type: 'int', value: Number(kritikStokSeviyesi) }
      ]
    );
    if (updated.recordset.length === 0) {
      return res.status(404).json({ error: 'Güncellenecek ürün bulunamadı.' });
    }
    res.json({ message: 'Ürün bilgileri başarıyla güncellendi.', item: updated.recordset[0] });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.delete('/products/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const delRes = await executeQuery(
      'DELETE FROM dbo.Urunler OUTPUT DELETED.UrunId WHERE UrunId = @Id;',
      [{ name: 'Id', type: 'int', value: id }]
    );
    if (delRes.recordset.length === 0) {
      return res.status(404).json({ error: 'Silinecek ürün bulunamadı.' });
    }
    res.json({ message: 'Ürün veritabanından silindi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

// ============================================================================
// 2. KATEGORILER CRUD
// ============================================================================
router.get('/categories', requireAuth, async (req, res) => {
  try {
    const result = await executeQuery(
      `SELECT k.KategoriId, k.KategoriAdi, k.Aciklama, k.Aktif,
              COUNT(u.UrunId) AS UrunSayisi
       FROM dbo.Kategoriler k
       LEFT JOIN dbo.Urunler u ON u.KategoriId = k.KategoriId AND u.Aktif = 1
       GROUP BY k.KategoriId, k.KategoriAdi, k.Aciklama, k.Aktif
       ORDER BY k.KategoriAdi;`
    );
    res.json({ items: result.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/categories', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { kategoriAdi, aciklama } = req.body || {};
    if (!kategoriAdi || !String(kategoriAdi).trim()) {
      return res.status(400).json({ error: 'Kategori adı zorunludur.' });
    }
    const inserted = await executeQuery(
      `INSERT INTO dbo.Kategoriler (KategoriAdi, Aciklama, Aktif)
       OUTPUT INSERTED.*
       VALUES (@Ad, @Aciklama, 1);`,
      [
        { name: 'Ad', type: 'string', value: String(kategoriAdi).trim() },
        { name: 'Aciklama', type: 'string', value: aciklama ? String(aciklama).trim() : null }
      ]
    );
    res.status(201).json({ message: 'Kategori eklendi.', item: inserted.recordset[0] });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.put('/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { kategoriAdi, aciklama } = req.body || {};
    if (!kategoriAdi || !String(kategoriAdi).trim()) {
      return res.status(400).json({ error: 'Kategori adı zorunludur.' });
    }
    const updated = await executeQuery(
      `UPDATE dbo.Kategoriler
       SET KategoriAdi = @Ad, Aciklama = @Aciklama
       OUTPUT INSERTED.*
       WHERE KategoriId = @Id;`,
      [
        { name: 'Id', type: 'int', value: id },
        { name: 'Ad', type: 'string', value: String(kategoriAdi).trim() },
        { name: 'Aciklama', type: 'string', value: aciklama ? String(aciklama).trim() : null }
      ]
    );
    if (updated.recordset.length === 0) return res.status(404).json({ error: 'Kategori bulunamadı.' });
    res.json({ message: 'Kategori güncellendi.', item: updated.recordset[0] });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.delete('/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const delRes = await executeQuery(
      'DELETE FROM dbo.Kategoriler OUTPUT DELETED.KategoriId WHERE KategoriId = @Id;',
      [{ name: 'Id', type: 'int', value: id }]
    );
    if (delRes.recordset.length === 0) return res.status(404).json({ error: 'Kategori bulunamadı.' });
    res.json({ message: 'Kategori silindi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

// ============================================================================
// 3. TEDARIKCILER CRUD
// ============================================================================
router.get('/suppliers', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const result = await executeQuery(
      `SELECT t.*, ISNULL(v.TedarikEdilenUrunSayisi, 0) AS UrunSayisi,
              ISNULL(v.OrtalamaTeslimSuresiGun, 0) AS OrtTeslimGun
       FROM dbo.Tedarikciler t
       LEFT JOIN dbo.vw_TedarikciPerformans v ON v.TedarikciId = t.TedarikciId
       WHERE (@Q = N'' OR t.FirmaAdi LIKE N'%' + @Q + N'%' OR t.Sehir LIKE N'%' + @Q + N'%' OR t.Bolge LIKE N'%' + @Q + N'%')
       ORDER BY t.GuvenPuani DESC;`,
      [{ name: 'Q', type: 'string', value: q }]
    );
    res.json({ items: result.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/suppliers', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { firmaAdi, yetkiliAdi, eposta, telefon, ulke, sehir, bolge, guvenPuani } = req.body || {};
    if (!firmaAdi || !yetkiliAdi || !eposta || !telefon || !sehir || !bolge) {
      return res.status(400).json({ error: 'Zorunlu tedarikçi alanları boş bırakılamaz.' });
    }
    if (Number(guvenPuani) < 1 || Number(guvenPuani) > 5) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Güven puanı 1.00 ile 5.00 arasında olmalıdır.' });
    }
    const inserted = await executeQuery(
      `INSERT INTO dbo.Tedarikciler (FirmaAdi, YetkiliAdi, Eposta, Telefon, Ulke, Sehir, Bolge, GuvenPuani, Aktif)
       OUTPUT INSERTED.*
       VALUES (@Firma, @Yetkili, @Eposta, @Telefon, @Ulke, @Sehir, @Bolge, @Puan, 1);`,
      [
        { name: 'Firma', type: 'string', value: String(firmaAdi).trim() },
        { name: 'Yetkili', type: 'string', value: String(yetkiliAdi).trim() },
        { name: 'Eposta', type: 'string', value: String(eposta).trim().toLowerCase() },
        { name: 'Telefon', type: 'string', value: String(telefon).trim() },
        { name: 'Ulke', type: 'string', value: String(ulke || 'Turkiye').trim() },
        { name: 'Sehir', type: 'string', value: String(sehir).trim() },
        { name: 'Bolge', type: 'string', value: String(bolge).trim() },
        { name: 'Puan', type: 'decimal', value: Number(guvenPuani ?? 4.0) }
      ]
    );
    res.status(201).json({ message: 'Tedarikçi başarıyla eklendi.', item: inserted.recordset[0] });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.put('/suppliers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { firmaAdi, yetkiliAdi, eposta, telefon, ulke, sehir, bolge, guvenPuani } = req.body || {};
    if (Number(guvenPuani) < 1 || Number(guvenPuani) > 5) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Güven puanı 1.00 ile 5.00 arasında olmalıdır.' });
    }
    const updated = await executeQuery(
      `UPDATE dbo.Tedarikciler
       SET FirmaAdi = @Firma, YetkiliAdi = @Yetkili, Eposta = @Eposta, Telefon = @Telefon,
           Ulke = @Ulke, Sehir = @Sehir, Bolge = @Bolge, GuvenPuani = @Puan
       OUTPUT INSERTED.*
       WHERE TedarikciId = @Id;`,
      [
        { name: 'Id', type: 'int', value: id },
        { name: 'Firma', type: 'string', value: String(firmaAdi).trim() },
        { name: 'Yetkili', type: 'string', value: String(yetkiliAdi).trim() },
        { name: 'Eposta', type: 'string', value: String(eposta).trim().toLowerCase() },
        { name: 'Telefon', type: 'string', value: String(telefon).trim() },
        { name: 'Ulke', type: 'string', value: String(ulke || 'Turkiye').trim() },
        { name: 'Sehir', type: 'string', value: String(sehir).trim() },
        { name: 'Bolge', type: 'string', value: String(bolge).trim() },
        { name: 'Puan', type: 'decimal', value: Number(guvenPuani) }
      ]
    );
    if (updated.recordset.length === 0) return res.status(404).json({ error: 'Tedarikçi bulunamadı.' });
    res.json({ message: 'Tedarikçi güncellendi.', item: updated.recordset[0] });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.delete('/suppliers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const delRes = await executeQuery(
      'DELETE FROM dbo.Tedarikciler OUTPUT DELETED.TedarikciId WHERE TedarikciId = @Id;',
      [{ name: 'Id', type: 'int', value: id }]
    );
    if (delRes.recordset.length === 0) return res.status(404).json({ error: 'Tedarikçi bulunamadı.' });
    res.json({ message: 'Tedarikçi silindi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

// ============================================================================
// 4. DEPOLAR VE STOK HAREKETLERI (Negatif Stok Engeli + Atomik Stok Guncelleme)
// ============================================================================
router.get('/warehouses', requireAuth, async (req, res) => {
  try {
    const result = await executeQuery(
      `SELECT d.DepoId, d.DepoKodu, d.DepoAdi, d.Sehir, d.Bolge, d.Kapasite,
              COUNT(DISTINCT ds.UrunId) AS UrunCesidi,
              ISNULL(SUM(ds.MevcutMiktar), 0) AS ToplamStok
       FROM dbo.Depolar d
       LEFT JOIN dbo.DepoStoklari ds ON ds.DepoId = d.DepoId
       WHERE d.Aktif = 1
       GROUP BY d.DepoId, d.DepoKodu, d.DepoAdi, d.Sehir, d.Bolge, d.Kapasite
       ORDER BY d.DepoId;`
    );
    res.json({ items: result.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.get('/stock-movements', requireAuth, async (req, res) => {
  try {
    const depoId = req.query.depoId ? Number(req.query.depoId) : 0;
    const tur = String(req.query.tur || '').trim();
    const q = String(req.query.q || '').trim();

    const result = await executeQuery(
      `SELECT TOP 150
          sh.HareketId, sh.HareketTarihi, sh.HareketTuru, sh.Miktar, sh.Aciklama,
          d.DepoKodu, d.DepoAdi, u.SKU, u.UrunAdi,
          ISNULL(k.AdSoyad, N'Sistem') AS IslemYapan
       FROM dbo.StokHareketleri sh
       INNER JOIN dbo.Depolar d ON d.DepoId = sh.DepoId
       INNER JOIN dbo.Urunler u ON u.UrunId = sh.UrunId
       LEFT JOIN dbo.Kullanicilar k ON k.KullaniciId = sh.KullaniciId
       WHERE (@DepoId = 0 OR sh.DepoId = @DepoId)
         AND (@Tur = N'' OR sh.HareketTuru = @Tur)
         AND (@Q = N'' OR u.UrunAdi LIKE N'%' + @Q + N'%' OR u.SKU LIKE N'%' + @Q + N'%')
       ORDER BY sh.HareketTarihi DESC, sh.HareketId DESC;`,
      [
        { name: 'DepoId', type: 'int', value: depoId },
        { name: 'Tur', type: 'string', value: tur },
        { name: 'Q', type: 'string', value: q }
      ]
    );
    res.json({ items: result.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/stock-movements', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { depoId, urunId, hareketTuru, miktar, aciklama } = req.body || {};
    const qty = Number(miktar);
    if (!depoId || !urunId || !hareketTuru || !qty || qty <= 0) {
      return res.status(400).json({ error: 'Depo, ürün, hareket türü ve pozitif miktar zorunludur.' });
    }

    // Mevcut depo stokunu kontrol et (CIKIS isleminde negatif stok engeli)
    const curRes = await executeQuery(
      'SELECT MevcutMiktar FROM dbo.DepoStoklari WHERE DepoId = @DId AND UrunId = @UId;',
      [
        { name: 'DId', type: 'int', value: Number(depoId) },
        { name: 'UId', type: 'int', value: Number(urunId) }
      ]
    );
    const currentQty = curRes.recordset.length > 0 ? Number(curRes.recordset[0].MevcutMiktar) : 0;

    if (hareketTuru === 'CIKIS' && currentQty < qty) {
      return res.status(400).json({
        error: `Negatif stok engellendi: Seçilen depoda yalnızca ${currentQty} adet stok mevcut; ${qty} adet çıkış yapılamaz.`
      });
    }

    const delta = hareketTuru === 'CIKIS' ? -qty : qty;

    await executeTransaction([
      {
        sql: `IF EXISTS (SELECT 1 FROM dbo.DepoStoklari WHERE DepoId = @DId AND UrunId = @UId)
                UPDATE dbo.DepoStoklari
                SET MevcutMiktar = MevcutMiktar + @Delta, SonGuncelleme = SYSDATETIME()
                WHERE DepoId = @DId AND UrunId = @UId;
              ELSE
                INSERT INTO dbo.DepoStoklari (DepoId, UrunId, MevcutMiktar, RezerveMiktar, SonGuncelleme)
                VALUES (@DId, @UId, @Delta, 0, SYSDATETIME());`,
        params: [
          { name: 'DId', type: 'int', value: Number(depoId) },
          { name: 'UId', type: 'int', value: Number(urunId) },
          { name: 'Delta', type: 'int', value: delta }
        ]
      },
      {
        sql: `INSERT INTO dbo.StokHareketleri (DepoId, UrunId, HareketTuru, Miktar, HareketTarihi, Aciklama, KullaniciId)
              VALUES (@DId, @UId, @Tur, @Miktar, SYSDATETIME(), @Aciklama, @KId);`,
        params: [
          { name: 'DId', type: 'int', value: Number(depoId) },
          { name: 'UId', type: 'int', value: Number(urunId) },
          { name: 'Tur', type: 'string', value: hareketTuru },
          { name: 'Miktar', type: 'int', value: qty },
          { name: 'Aciklama', type: 'string', value: aciklama || 'Manuel depo stok hareketi' },
          { name: 'KId', type: 'int', value: req.user.kullaniciId }
        ]
      }
    ]);

    res.status(201).json({
      message: `Stok hareketi (${hareketTuru}) kaydedildi ve depo stoğu güncellendi. Yeni stok: ${currentQty + delta}`
    });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

// ============================================================================
// 5. MUSTERILER VE 1:1 MUSTERI PROFILLERI CRUD
// ============================================================================
router.get('/customers', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const segment = String(req.query.segment || '').trim();
    const result = await executeQuery(
      `SELECT m.MusteriId, m.MusteriKodu, m.AdSoyad, m.Eposta, m.Telefon, m.Sehir, m.Bolge, m.Segment, m.KayitTarihi,
              mp.VergiNo, mp.KrediLimiti, mp.SadakatPuani, mp.TercihEdilenKanal,
              COUNT(s.SiparisId) AS SiparisSayisi,
              CAST(ISNULL(SUM(CASE WHEN s.Durum <> N'Iptal' THEN s.ToplamTutar ELSE 0 END), 0) AS DECIMAL(14,2)) AS ToplamHarcama
       FROM dbo.Musteriler m
       INNER JOIN dbo.MusteriProfilleri mp ON mp.MusteriId = m.MusteriId
       LEFT JOIN dbo.Siparisler s ON s.MusteriId = m.MusteriId
       WHERE (@Q = N'' OR m.AdSoyad LIKE N'%' + @Q + N'%' OR m.Eposta LIKE N'%' + @Q + N'%' OR m.MusteriKodu LIKE N'%' + @Q + N'%' OR m.Sehir LIKE N'%' + @Q + N'%')
         AND (@Segment = N'' OR m.Segment = @Segment)
       GROUP BY m.MusteriId, m.MusteriKodu, m.AdSoyad, m.Eposta, m.Telefon, m.Sehir, m.Bolge, m.Segment, m.KayitTarihi,
                mp.VergiNo, mp.KrediLimiti, mp.SadakatPuani, mp.TercihEdilenKanal
       ORDER BY m.MusteriId DESC;`,
      [
        { name: 'Q', type: 'string', value: q },
        { name: 'Segment', type: 'string', value: segment }
      ]
    );
    res.json({ items: result.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/customers', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { musteriKodu, adSoyad, eposta, telefon, sehir, bolge, segment, vergiNo, krediLimiti, tercihEdilenKanal } = req.body || {};
    if (!musteriKodu || !adSoyad || !eposta || !telefon || !sehir || !bolge) {
      return res.status(400).json({ error: 'Zorunlu müşteri alanları eksik.' });
    }
    if (Number(krediLimiti ?? 0) < 0) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Kredi limiti negatif olamaz.' });
    }

    await executeTransaction([
      {
        sql: `DECLARE @NewMusteriId INT;
              INSERT INTO dbo.Musteriler (MusteriKodu, AdSoyad, Eposta, Telefon, Sehir, Bolge, Segment, KayitTarihi)
              VALUES (@Kod, @Ad, @Eposta, @Tel, @Sehir, @Bolge, @Segment, CAST(GETDATE() AS DATE));
              SET @NewMusteriId = SCOPE_IDENTITY();
              INSERT INTO dbo.MusteriProfilleri (MusteriId, VergiNo, KrediLimiti, SadakatPuani, TercihEdilenKanal)
              VALUES (@NewMusteriId, @VergiNo, @Kredi, 0, @Kanal);
              SELECT @NewMusteriId AS MusteriId;`,
        params: [
          { name: 'Kod', type: 'string', value: String(musteriKodu).trim().toUpperCase() },
          { name: 'Ad', type: 'string', value: String(adSoyad).trim() },
          { name: 'Eposta', type: 'string', value: String(eposta).trim().toLowerCase() },
          { name: 'Tel', type: 'string', value: String(telefon).trim() },
          { name: 'Sehir', type: 'string', value: String(sehir).trim() },
          { name: 'Bolge', type: 'string', value: String(bolge).trim() },
          { name: 'Segment', type: 'string', value: segment || 'Bireysel' },
          { name: 'VergiNo', type: 'string', value: vergiNo ? String(vergiNo).trim() : null },
          { name: 'Kredi', type: 'decimal', value: Number(krediLimiti ?? 15000) },
          { name: 'Kanal', type: 'string', value: tercihEdilenKanal || 'Web' }
        ]
      }
    ]);
    res.status(201).json({ message: 'Müşteri ve 1:1 müşteri profili başarıyla oluşturuldu.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.put('/customers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { adSoyad, eposta, telefon, sehir, bolge, segment, vergiNo, krediLimiti, tercihEdilenKanal } = req.body || {};
    if (Number(krediLimiti ?? 0) < 0) {
      return res.status(400).json({ error: 'İş kuralı ihlali: Kredi limiti negatif olamaz.' });
    }
    await executeTransaction([
      {
        sql: `UPDATE dbo.Musteriler
              SET AdSoyad = @Ad, Eposta = @Eposta, Telefon = @Tel, Sehir = @Sehir, Bolge = @Bolge, Segment = @Segment
              WHERE MusteriId = @Id;`,
        params: [
          { name: 'Id', type: 'int', value: id },
          { name: 'Ad', type: 'string', value: String(adSoyad).trim() },
          { name: 'Eposta', type: 'string', value: String(eposta).trim().toLowerCase() },
          { name: 'Tel', type: 'string', value: String(telefon).trim() },
          { name: 'Sehir', type: 'string', value: String(sehir).trim() },
          { name: 'Bolge', type: 'string', value: String(bolge).trim() },
          { name: 'Segment', type: 'string', value: segment || 'Bireysel' }
        ]
      },
      {
        sql: `UPDATE dbo.MusteriProfilleri
              SET VergiNo = @VergiNo, KrediLimiti = @Kredi, TercihEdilenKanal = @Kanal
              WHERE MusteriId = @Id;`,
        params: [
          { name: 'Id', type: 'int', value: id },
          { name: 'VergiNo', type: 'string', value: vergiNo ? String(vergiNo).trim() : null },
          { name: 'Kredi', type: 'decimal', value: Number(krediLimiti ?? 15000) },
          { name: 'Kanal', type: 'string', value: tercihEdilenKanal || 'Web' }
        ]
      }
    ]);
    res.json({ message: 'Müşteri ve profil bilgileri güncellendi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.delete('/customers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const delRes = await executeQuery(
      'DELETE FROM dbo.Musteriler OUTPUT DELETED.MusteriId WHERE MusteriId = @Id;',
      [{ name: 'Id', type: 'int', value: id }]
    );
    if (delRes.recordset.length === 0) return res.status(404).json({ error: 'Müşteri bulunamadı.' });
    res.json({ message: 'Müşteri ve 1:1 profil kaydı silindi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

// ============================================================================
// 6. SIPARISLER VE 1:1 FATURALAR CRUD
// ============================================================================
router.get('/orders', requireAuth, async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim();
    const startDate = req.query.startDate || '2024-01-01';
    const endDate = req.query.endDate || '2026-12-31';

    const result = await executeQuery(
      `SELECT TOP 150
          s.SiparisId, s.SiparisNo, s.SiparisTarihi, s.TeslimTarihi, s.Durum, s.ToplamTutar,
          m.AdSoyad AS MusteriAdi, m.Segment, d.DepoKodu, d.DepoAdi,
          f.FaturaNo, f.OdemeYontemi, f.OdemeDurumu, f.GenelToplam AS FaturaToplami,
          (SELECT COUNT(*) FROM dbo.SiparisDetaylari sd WHERE sd.SiparisId = s.SiparisId) AS KalemSayisi
       FROM dbo.Siparisler s
       INNER JOIN dbo.Musteriler m ON m.MusteriId = s.MusteriId
       INNER JOIN dbo.Depolar d ON d.DepoId = s.DepoId
       LEFT JOIN dbo.Faturalar f ON f.SiparisId = s.SiparisId
       WHERE s.SiparisTarihi BETWEEN @StartDate AND @EndDate
         AND (@Durum = N'' OR s.Durum = @Durum)
         AND (@Q = N'' OR s.SiparisNo LIKE N'%' + @Q + N'%' OR m.AdSoyad LIKE N'%' + @Q + N'%' OR ISNULL(f.FaturaNo, N'') LIKE N'%' + @Q + N'%')
       ORDER BY s.SiparisTarihi DESC, s.SiparisId DESC;`,
      [
        { name: 'StartDate', type: 'date', value: startDate },
        { name: 'EndDate', type: 'date', value: endDate },
        { name: 'Durum', type: 'string', value: status },
        { name: 'Q', type: 'string', value: q }
      ]
    );
    res.json({ items: result.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/orders', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { musteriId, depoId, urunId, adet, indirimOrani, odemeYontemi, siparisTarihi, teslimTarihi } = req.body || {};
    const qty = Number(adet);
    const discount = Number(indirimOrani || 0);

    if (!musteriId || !depoId || !urunId || qty <= 0) {
      return res.status(400).json({ error: 'Müşteri, depo, ürün ve pozitif adet seçimi zorunludur.' });
    }
    if (discount < 0 || discount > 50) {
      return res.status(400).json({ error: 'İş kuralı ihlali: İndirim oranı %0 ile %50 arasında olmalıdır.' });
    }
    const orderDate = siparisTarihi || new Date().toISOString().slice(0, 10);
    if (teslimTarihi && teslimTarihi < orderDate) {
      return res.status(400).json({ error: 'Geçersiz tarih: Teslim tarihi sipariş tarihinden önce olamaz.' });
    }

    // Urun fiyatini cek
    const prodRes = await executeQuery('SELECT BirimFiyat FROM dbo.Urunler WHERE UrunId = @UId;', [
      { name: 'UId', type: 'int', value: Number(urunId) }
    ]);
    if (prodRes.recordset.length === 0) {
      return res.status(404).json({ error: 'Seçilen ürün bulunamadı.' });
    }
    const unitPrice = Number(prodRes.recordset[0].BirimFiyat);
    const netTotal = Number((qty * unitPrice * (1 - discount / 100)).toFixed(2));
    const invoiceTotal = Number((netTotal * 1.2).toFixed(2));
    const uniqSuffix = String(Date.now()).slice(-6);
    const siparisNo = `SIP-${orderDate.slice(0, 4)}-${uniqSuffix}`;
    const faturaNo = `FAT-${orderDate.slice(0, 4)}-${uniqSuffix}`;

    await executeTransaction([
      {
        sql: `DECLARE @NewSiparisId INT;
              INSERT INTO dbo.Siparisler (SiparisNo, MusteriId, DepoId, SiparisTarihi, TeslimTarihi, Durum, ToplamTutar)
              VALUES (@SNo, @MId, @DId, @STarih, @TTarih, N'Onaylandi', @Toplam);
              SET @NewSiparisId = SCOPE_IDENTITY();
              INSERT INTO dbo.SiparisDetaylari (SiparisId, UrunId, Adet, BirimFiyat, IndirimOrani)
              VALUES (@NewSiparisId, @UId, @Adet, @Fiyat, @Indirim);
              INSERT INTO dbo.Faturalar (SiparisId, FaturaNo, FaturaTarihi, OdemeYontemi, OdemeDurumu, KDVOrani, GenelToplam)
              VALUES (@NewSiparisId, @FNo, @STarih, @OdemeYontemi, N'Odendi', 20.00, @FaturaToplam);
              SELECT @NewSiparisId AS SiparisId;`,
        params: [
          { name: 'SNo', type: 'string', value: siparisNo },
          { name: 'MId', type: 'int', value: Number(musteriId) },
          { name: 'DId', type: 'int', value: Number(depoId) },
          { name: 'STarih', type: 'date', value: orderDate },
          { name: 'TTarih', type: 'date', value: teslimTarihi || null },
          { name: 'Toplam', type: 'decimal', value: netTotal },
          { name: 'UId', type: 'int', value: Number(urunId) },
          { name: 'Adet', type: 'int', value: qty },
          { name: 'Fiyat', type: 'decimal', value: unitPrice },
          { name: 'Indirim', type: 'decimal', value: discount },
          { name: 'FNo', type: 'string', value: faturaNo },
          { name: 'OdemeYontemi', type: 'string', value: odemeYontemi || 'KrediKarti' },
          { name: 'FaturaToplam', type: 'decimal', value: invoiceTotal }
        ]
      }
    ]);

    res.status(201).json({
      message: `Sipariş (${siparisNo}) ve 1:1 Fatura (${faturaNo}) başarıyla oluşturuldu.`
    });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.put('/orders/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { durum, teslimTarihi, odemeDurumu } = req.body || {};

    const existing = await executeQuery('SELECT SiparisTarihi FROM dbo.Siparisler WHERE SiparisId = @Id;', [
      { name: 'Id', type: 'int', value: id }
    ]);
    if (existing.recordset.length === 0) return res.status(404).json({ error: 'Sipariş bulunamadı.' });

    const sipTarih = String(existing.recordset[0].SiparisTarihi).slice(0, 10);
    if (teslimTarihi && teslimTarihi < sipTarih) {
      return res.status(400).json({
        error: `Geçersiz tarih: Teslim tarihi (${teslimTarihi}), sipariş tarihinden (${sipTarih}) önce olamaz.`
      });
    }

    await executeTransaction([
      {
        sql: `UPDATE dbo.Siparisler
              SET Durum = @Durum, TeslimTarihi = @TTarih
              WHERE SiparisId = @Id;`,
        params: [
          { name: 'Id', type: 'int', value: id },
          { name: 'Durum', type: 'string', value: durum },
          { name: 'TTarih', type: 'date', value: teslimTarihi || null }
        ]
      },
      {
        sql: `IF @OdemeDurumu <> N''
              UPDATE dbo.Faturalar SET OdemeDurumu = @OdemeDurumu WHERE SiparisId = @Id;`,
        params: [
          { name: 'Id', type: 'int', value: id },
          { name: 'OdemeDurumu', type: 'string', value: odemeDurumu || '' }
        ]
      }
    ]);

    res.json({ message: 'Sipariş ve fatura durumu güncellendi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.delete('/orders/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const delRes = await executeQuery(
      'DELETE FROM dbo.Siparisler OUTPUT DELETED.SiparisId WHERE SiparisId = @Id;',
      [{ name: 'Id', type: 'int', value: id }]
    );
    if (delRes.recordset.length === 0) return res.status(404).json({ error: 'Sipariş bulunamadı.' });
    res.json({ message: 'Sipariş (ve ilişkili detay/fatura kayıtları) silindi.' });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

// ============================================================================
// 7. API VERI SENKRONIZASYONU VE IS KURALLARI IZLEME
// ============================================================================
router.get('/sync/logs', requireAuth, async (req, res) => {
  try {
    const logs = await executeQuery(
      `SELECT TOP 30 * FROM dbo.VeriAktarimLoglari ORDER BY CalismaTarihi DESC, LogId DESC;`
    );
    const counts = await executeQuery(
      `SELECT VeriKaynagi, COUNT(*) AS UrunSayisi, MAX(GuncellenmeTarihi) AS SonGuncelleme
       FROM dbo.Urunler
       GROUP BY VeriKaynagi;`
    );
    res.json({ logs: logs.recordset, sourceSummary: counts.recordset });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

router.post('/sync/run', requireAuth, requireAdmin, async (req, res) => {
  try {
    const results = await syncExternalApis({ saveRawFiles: true });
    res.json({
      message: 'Açık REST API senkronizasyonu tamamlandı. Mükerrer kayıtlar otomatik engellendi.',
      results
    });
  } catch (err) {
    res.status(500).json({ error: `Senkronizasyon hatası: ${err.message}` });
  }
});

router.get('/business-rules', requireAuth, async (req, res) => {
  try {
    const stats = await executeQuery(`
      SELECT
        (SELECT COUNT(*) FROM dbo.Urunler WHERE BirimFiyat <= 0 OR MaliyetFiyat <= 0) AS NegatifFiyatIhlali,
        (SELECT COUNT(*) FROM dbo.DepoStoklari WHERE MevcutMiktar < 0) AS NegatifStokIhlali,
        (SELECT COUNT(*) FROM dbo.Siparisler WHERE TeslimTarihi IS NOT NULL AND TeslimTarihi < SiparisTarihi) AS GecersizTarihIhlali,
        (SELECT COUNT(*) FROM dbo.vw_UrunStokOzet WHERE StokDurumu IN (N'Kritik', N'Tukendi')) AS KritikStokUrunSayisi,
        (SELECT ISNULL(SUM(AtlananMukerrer), 0) FROM dbo.VeriAktarimLoglari) AS EngellenenApiMukerrer,
        (SELECT COUNT(*) FROM dbo.Musteriler) AS ToplamMusteri,
        (SELECT COUNT(*) FROM dbo.MusteriProfilleri) AS ToplamProfil
    `);
    const s = stats.recordset[0] || {};
    res.json({
      rules: [
        { id: 1, title: 'Tekrarlanan Kayıtların Engellenmesi', mechanism: 'UNIQUE (SKU, Eposta, SiparisNo, FaturaNo, FirmaAdi)', status: 'Aktif', liveInfo: 'Veritabanı ve API katmanında aktif' },
        { id: 2, title: 'Zorunlu Alanların Kontrolü', mechanism: 'NOT NULL kısıtları + API girdi doğrulama', status: 'Aktif', liveInfo: 'Tüm tablolarda zorunlu alan koruması' },
        { id: 3, title: 'Negatif Fiyat ve Maliyet Engeli', mechanism: 'CHECK (BirimFiyat > 0 AND MaliyetFiyat > 0)', status: s.NegatifFiyatIhlali === 0 ? 'Doğrulandı' : 'Uyarı', liveInfo: `İhlal sayısı: ${s.NegatifFiyatIhlali}` },
        { id: 4, title: 'Negatif Stok Engeli', mechanism: 'CHECK (MevcutMiktar >= 0) + Transaction çıkış kontrolü', status: s.NegatifStokIhlali === 0 ? 'Doğrulandı' : 'Uyarı', liveInfo: `İhlal sayısı: ${s.NegatifStokIhlali}` },
        { id: 5, title: 'Geçersiz Tarih Girişlerinin Engellenmesi', mechanism: 'CHECK (TeslimTarihi IS NULL OR TeslimTarihi >= SiparisTarihi)', status: s.GecersizTarihIhlali === 0 ? 'Doğrulandı' : 'Uyarı', liveInfo: `İhlal sayısı: ${s.GecersizTarihIhlali}` },
        { id: 6, title: 'İlişkili Kayıtların Bütünlüğünün Korunması', mechanism: 'FOREIGN KEY kısıtları (14 tablo arası referans bütünlüğü)', status: 'Aktif', liveInfo: 'Siparişi olan ürün/müşteri silinemez' },
        { id: 7, title: 'Bire Bir (1:1) Profil ve Fatura Bütünlüğü', mechanism: 'PK+FK (MusteriProfilleri) ve UNIQUE FK (Faturalar)', status: 'Doğrulandı', liveInfo: `Müşteri: ${s.ToplamMusteri} / Profil: ${s.ToplamProfil}` },
        { id: 8, title: 'İnternetten Alınan Verilerin Tekrar Kontrolü', mechanism: 'UX_Urunler_DisKaynak (VeriKaynagi, DisKaynakId) + ETL Kontrolü', status: 'Aktif', liveInfo: `Toplam engellenen mükerrer: ${s.EngellenenApiMukerrer}` },
        { id: 9, title: 'Kaynak ve Güncellenme Tarihlerinin Saklanması', mechanism: 'VeriKaynagi, DisKaynakId, GuncellenmeTarihi + VeriAktarimLoglari', status: 'Aktif', liveInfo: 'DummyJSON, FakeStore ve Manuel izlenir' },
        { id: 10, title: 'Kritik Stok Eşiği İzleme ve Uyarı', mechanism: 'vw_UrunStokOzet CASE WHEN hesaplaması', status: 'İzleniyor', liveInfo: `Kritik/Tükenmiş ürün sayısı: ${s.KritikStokUrunSayisi}` },
        { id: 11, title: 'Rol Tabanlı Erişim ve Kontrolsüz SQL Koruması', mechanism: 'JWT Admin/Analist RBAC + Yalnızca Parametreli Katalog Sorguları', status: 'Aktif', liveInfo: 'Analist salt-okunur, serbest SQL kapalı' },
        { id: 12, title: 'İndirim ve Güven Puanı Sınır Kontrolü', mechanism: 'CHECK (IndirimOrani BETWEEN 0 AND 50), CHECK (GuvenPuani BETWEEN 1 AND 5)', status: 'Aktif', liveInfo: 'Sınır dışı değerler engellenir' }
      ]
    });
  } catch (err) {
    const e = formatSqlError(err);
    res.status(e.status).json({ error: e.message });
  }
});

export default router;

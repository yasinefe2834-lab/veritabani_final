import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { executeQuery } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../../../Data');

// Ingilizce acik API kategorilerini Turkce kurumsal kategori adlarina eslestirme tablosu
const CATEGORY_MAP = {
  beauty: 'Kozmetik ve Bakım',
  fragrances: 'Parfüm ve Koku',
  furniture: 'Mobilya ve Dekorasyon',
  groceries: 'Gıda ve Market',
  'home-decoration': 'Ev Dekorasyonu',
  'kitchen-accessories': 'Mutfak Gereçleri',
  laptops: 'Dizüstü Bilgisayarlar',
  'mens-shirts': 'Erkek Giyim',
  'mens-shoes': 'Erkek Ayakkabı',
  'mens-watches': 'Erkek Saat ve Aksesuar',
  'mobile-accessories': 'Mobil Aksesuarlar',
  motorcycle: 'Motosiklet Ekipmanları',
  'skin-care': 'Cilt Bakımı',
  smartphones: 'Akıllı Telefonlar',
  'sports-accessories': 'Spor ve Outdoor',
  sunglasses: 'Güneş Gözlüğü',
  tablets: 'Tabletler',
  tops: 'Üst Giyim',
  vehicle: 'Otomotiv ve Aksesuar',
  'womens-bags': 'Kadın Çanta',
  'womens-dresses': 'Kadın Giyim',
  'womens-jewellery': 'Takı ve Mücevher',
  'womens-shoes': 'Kadın Ayakkabı',
  'womens-watches': 'Kadın Saat',
  electronics: 'Elektronik',
  jewelery: 'Takı ve Mücevher',
  "men's clothing": 'Erkek Giyim',
  "women's clothing": 'Kadın Giyim'
};

/**
 * Ham kategori kodunu temiz Turkce kategori adina donusturur.
 */
function normalizeCategoryName(raw) {
  if (!raw || typeof raw !== 'string') return 'Genel Ürünler';
  const key = raw.trim().toLowerCase();
  if (CATEGORY_MAP[key]) return CATEGORY_MAP[key];
  return key
    .split(/[-_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Verilen kategori adi veritabaninda yoksa ekler ve KategoriId dondurur.
 */
export async function ensureCategory(categoryName) {
  const existing = await executeQuery(
    'SELECT KategoriId FROM dbo.Kategoriler WHERE KategoriAdi = @Ad;',
    [{ name: 'Ad', type: 'string', value: categoryName }]
  );
  if (existing.recordset.length > 0) {
    return existing.recordset[0].KategoriId;
  }

  const inserted = await executeQuery(
    `INSERT INTO dbo.Kategoriler (KategoriAdi, Aciklama, Aktif)
     OUTPUT INSERTED.KategoriId
     VALUES (@Ad, @Aciklama, 1);`,
    [
      { name: 'Ad', type: 'string', value: categoryName },
      { name: 'Aciklama', type: 'string', value: `${categoryName} ürün grubu (Otomatik ETL eşleştirmesi)` }
    ]
  );
  return inserted.recordset[0].KategoriId;
}

/**
 * DummyJSON ve FakeStore acik REST API'lerinden urun verilerini ceker,
 * temizler, Data/ klasorune ham JSON olarak kaydeder ve mukerrer kontrolu ile MSSQL'e aktarir.
 */
export async function syncExternalApis({ saveRawFiles = true } = {}) {
  if (saveRawFiles && !fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const sources = [
    {
      name: 'DummyJSON',
      url: 'https://dummyjson.com/products?limit=194',
      rawFile: 'raw_dummyjson_products.json',
      extract: (json) => (Array.isArray(json.products) ? json.products : []),
      mapItem: (p) => ({
        externalId: String(p.id ?? ''),
        sku: p.sku
          ? `DJ-${String(p.sku).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30)}`
          : `DJ-PRD-${p.id}`,
        name: String(p.title || '').trim(),
        category: normalizeCategoryName(p.category),
        brand: String(p.brand || 'Genel Marka').trim().slice(0, 100),
        priceTL: Number(p.price) > 0 ? Number((Number(p.price) * 34.5).toFixed(2)) : -1,
        criticalLevel: Math.max(8, Math.min(35, Math.round((Number(p.minimumOrderQuantity) || 10) * 1.5)))
      })
    },
    {
      name: 'FakeStore',
      url: 'https://fakestoreapi.com/products',
      rawFile: 'raw_fakestore_products.json',
      extract: (json) => (Array.isArray(json) ? json : []),
      mapItem: (p) => ({
        externalId: String(p.id ?? ''),
        sku: `FS-PRD-${String(p.id).padStart(4, '0')}`,
        name: String(p.title || '').trim(),
        category: normalizeCategoryName(p.category),
        brand: 'GlobalStore',
        priceTL: Number(p.price) > 0 ? Number((Number(p.price) * 34.5).toFixed(2)) : -1,
        criticalLevel: 12
      })
    }
  ];

  const results = [];

  for (const src of sources) {
    let totalRead = 0;
    let insertedCount = 0;
    let updatedCount = 0;
    let skippedDuplicate = 0;
    let invalidCount = 0;
    let status = 'Basarili';
    let notes = '';

    try {
      const response = await fetch(src.url, {
        headers: { 'User-Agent': 'StokZeka-Academic-ETL/1.0' }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} yanıtı alındı`);
      }

      const rawJson = await response.json();
      if (saveRawFiles) {
        fs.writeFileSync(
          path.join(DATA_DIR, src.rawFile),
          JSON.stringify(rawJson, null, 2),
          'utf8'
        );
      }

      const items = src.extract(rawJson);
      totalRead = items.length;

      for (const rawItem of items) {
        const item = src.mapItem(rawItem);

        // Veri temizleme ve dogrulama: bos ad, bos ID veya <= 0 fiyatli kayitlari ayikla
        if (!item.externalId || !item.name || item.priceTL <= 0) {
          invalidCount++;
          continue;
        }

        // Mukerrer kontrolu: Ayni VeriKaynagi + DisKaynakId veya ayni SKU zaten varsa ekleme
        const dupCheck = await executeQuery(
          `SELECT UrunId FROM dbo.Urunler
           WHERE (VeriKaynagi = @Kaynak AND DisKaynakId = @DisId)
              OR SKU = @SKU;`,
          [
            { name: 'Kaynak', type: 'string', value: src.name },
            { name: 'DisId', type: 'string', value: item.externalId },
            { name: 'SKU', type: 'string', value: item.sku }
          ]
        );

        if (dupCheck.recordset.length > 0) {
          skippedDuplicate++;
          continue;
        }

        const kategoriId = await ensureCategory(item.category);
        const costRatio = 0.64 + ((Number(item.externalId) % 12) * 0.01);
        const costTL = Number((item.priceTL * costRatio).toFixed(2));

        await executeQuery(
          `INSERT INTO dbo.Urunler (
              SKU, UrunAdi, KategoriId, Marka, BirimFiyat, MaliyetFiyat,
              KritikStokSeviyesi, Aktif, DisKaynakId, VeriKaynagi, GuncellenmeTarihi
           ) VALUES (
              @SKU, @UrunAdi, @KategoriId, @Marka, @BirimFiyat, @MaliyetFiyat,
              @Kritik, 1, @DisId, @Kaynak, SYSDATETIME()
           );`,
          [
            { name: 'SKU', type: 'string', value: item.sku.slice(0, 50) },
            { name: 'UrunAdi', type: 'string', value: item.name.slice(0, 200) },
            { name: 'KategoriId', type: 'int', value: kategoriId },
            { name: 'Marka', type: 'string', value: item.brand.slice(0, 100) },
            { name: 'BirimFiyat', type: 'decimal', value: item.priceTL },
            { name: 'MaliyetFiyat', type: 'decimal', value: Math.max(1, costTL) },
            { name: 'Kritik', type: 'int', value: item.criticalLevel },
            { name: 'DisId', type: 'string', value: item.externalId },
            { name: 'Kaynak', type: 'string', value: src.name }
          ]
        );
        insertedCount++;
      }

      notes = `${src.name} API senkronizasyonu tamamlandı. ${insertedCount} yeni ürün eklendi, ${skippedDuplicate} mükerrer kayıt engellendi.`;
    } catch (err) {
      status = 'Basarisiz';
      notes = `API bağlantı veya aktarım hatası: ${err.message}`;
    }

    await executeQuery(
      `INSERT INTO dbo.VeriAktarimLoglari (
          KaynakAdi, KaynakUrl, CalismaTarihi, ToplamOkunan, EklenenSayisi,
          GuncellenenSayisi, AtlananMukerrer, HataliKayit, Durum, Notlar
       ) VALUES (
          @KaynakAdi, @KaynakUrl, SYSDATETIME(), @Okunan, @Eklenen,
          @Guncellenen, @Mukerrer, @Hatali, @Durum, @Notlar
       );`,
      [
        { name: 'KaynakAdi', type: 'string', value: src.name },
        { name: 'KaynakUrl', type: 'string', value: src.url },
        { name: 'Okunan', type: 'int', value: totalRead },
        { name: 'Eklenen', type: 'int', value: insertedCount },
        { name: 'Guncellenen', type: 'int', value: updatedCount },
        { name: 'Mukerrer', type: 'int', value: skippedDuplicate },
        { name: 'Hatali', type: 'int', value: invalidCount },
        { name: 'Durum', type: 'string', value: status },
        { name: 'Notlar', type: 'string', value: notes.slice(0, 400) }
      ]
    );

    results.push({
      kaynakAdi: src.name,
      kaynakUrl: src.url,
      toplamOkunan: totalRead,
      eklenenSayisi: insertedCount,
      atlananMukerrer: skippedDuplicate,
      hataliKayit: invalidCount,
      durum: status,
      notlar: notes
    });
  }

  return results;
}

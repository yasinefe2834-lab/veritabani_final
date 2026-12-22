/**
 * StokZeka - Acik REST API Veri Cekme, Temizleme ve MSSQL Yukleme (ETL) Scripti
 * Kaynaklar:
 *   1) DummyJSON Products API (https://dummyjson.com/products?limit=194)
 *   2) FakeStore Products API (https://fakestoreapi.com/products)
 *   3) Kurumsal Operasyon Veri Uretici (Tedarikciler, Depolar, Musteriler, Siparisler, Faturalar, Stok Hareketleri)
 *
 * Calistirma: node Scripts/fetch_and_load_data.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from '../SourceCode/backend/node_modules/bcryptjs/index.js';
import { executeQuery, closeDb } from '../SourceCode/backend/src/db.js';
import { syncExternalApis, ensureCategory } from '../SourceCode/backend/src/services/syncService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../Data');

// Deterministik sozde rastgele sayi uretici (tekrarlanabilir sonuclar icin)
let seed = 20261213;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
function randInt(min, max) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}

function escapeCsv(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsv(r[h])).join(','));
  }
  fs.writeFileSync(filePath, '\uFEFF' + lines.join('\n'), 'utf8');
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function seedUsers() {
  const adminHash = await bcrypt.hash('Admin123!', 10);
  const analistHash = await bcrypt.hash('Analist123!', 10);

  const users = [
    { adSoyad: 'Sistem Yöneticisi (Admin)', eposta: 'admin@stokzeka.com', hash: adminHash, rol: 'Admin' },
    { adSoyad: 'Veri Analisti (Analist)', eposta: 'analist@stokzeka.com', hash: analistHash, rol: 'Analist' }
  ];

  for (const u of users) {
    await executeQuery(
      `IF NOT EXISTS (SELECT 1 FROM dbo.Kullanicilar WHERE Eposta = @Eposta)
       INSERT INTO dbo.Kullanicilar (AdSoyad, Eposta, SifreHash, Rol, Aktif)
       VALUES (@AdSoyad, @Eposta, @Hash, @Rol, 1);`,
      [
        { name: 'AdSoyad', type: 'string', value: u.adSoyad },
        { name: 'Eposta', type: 'string', value: u.eposta },
        { name: 'Hash', type: 'string', value: u.hash },
        { name: 'Rol', type: 'string', value: u.rol }
      ]
    );
  }
  const res = await executeQuery('SELECT KullaniciId, Rol FROM dbo.Kullanicilar;');
  return res.recordset;
}

async function seedSuppliers() {
  const suppliers = [
    ['Anadolu Teknoloji A.Ş.', 'Mehmet Kaya', 'satis@anadolutek.com.tr', '0212 444 1001', 'Turkiye', 'İstanbul', 'Marmara', 4.85],
    ['Ege Lojistik ve Tedarik Ltd.', 'Ayşe Demir', 'tedarik@egelog.com.tr', '0232 330 2010', 'Turkiye', 'İzmir', 'Ege', 4.60],
    ['Başkent Endüstriyel Ürünler', 'Ali Yılmaz', 'info@baskentend.com.tr', '0312 280 3040', 'Turkiye', 'Ankara', 'Ic Anadolu', 4.45],
    ['Marmara Elektronik Dağıtım', 'Zeynep Çelik', 'siparis@marmarael.com.tr', '0216 550 4050', 'Turkiye', 'Kocaeli', 'Marmara', 4.72],
    ['Akdeniz Moda ve Tekstil', 'Mustafa Şahin', 'ticaret@akdenizmoda.com.tr', '0242 310 5060', 'Turkiye', 'Antalya', 'Akdeniz', 4.15],
    ['Karadeniz Gıda ve Ambalaj', 'Fatma Arslan', 'satis@karadenizgida.com.tr', '0362 230 6070', 'Turkiye', 'Samsun', 'Karadeniz', 4.30],
    ['Güneydoğu Toptan Ticaret', 'Hasan Aydın', 'destek@gdtoptan.com.tr', '0342 320 7080', 'Turkiye', 'Gaziantep', 'Guneydogu Anadolu', 3.95],
    ['Doğu Yapı ve Mobilya A.Ş.', 'Emine Koç', 'kurumsal@doguyapi.com.tr', '0442 215 8090', 'Turkiye', 'Erzurum', 'Dogu Anadolu', 3.70],
    ['Bursa Otomotiv ve Ekipman', 'Burak Özdemir', 'b2b@bursaoto.com.tr', '0224 240 1122', 'Turkiye', 'Bursa', 'Marmara', 4.55],
    ['Konya Tarım ve Market Tedarik', 'Hatice Yıldız', 'satis@konyamarket.com.tr', '0332 250 3344', 'Turkiye', 'Konya', 'Ic Anadolu', 4.20],
    ['İzmir Kozmetik ve Bakım A.Ş.', 'Selin Acar', 'info@izmirkozmetik.com.tr', '0232 412 5566', 'Turkiye', 'İzmir', 'Ege', 4.78],
    ['Adana Ev ve Yaşam Ürünleri', 'Emre Polat', 'tedarik@adanaev.com.tr', '0322 458 7788', 'Turkiye', 'Adana', 'Akdeniz', 3.85],
    ['Trabzon Spor ve Outdoor Ltd.', 'Deniz Kurt', 'satis@trabzonsporout.com.tr', '0462 325 9900', 'Turkiye', 'Trabzon', 'Karadeniz', 4.10],
    ['Eskişehir Akıllı Cihazlar A.Ş.', 'Caner Güneş', 'b2b@eskisehircihaz.com.tr', '0222 234 1212', 'Turkiye', 'Eskişehir', 'Ic Anadolu', 4.65],
    ['Kayseri Mobilya İmalat A.Ş.', 'Hüseyin Taş', 'fabrika@kayserimob.com.tr', '0352 322 4545', 'Turkiye', 'Kayseri', 'Ic Anadolu', 4.50],
    ['Mersin Liman İthalat A.Ş.', 'Gülşah Eren', 'ithalat@mersinliman.com.tr', '0324 238 6767', 'Turkiye', 'Mersin', 'Akdeniz', 3.60],
    ['EuroTech GmbH Tedarik', 'Lukas Weber', 'orders@eurotech-de.example', '+49 30 5550192', 'Almanya', 'Berlin', 'Marmara', 4.90],
    ['Milano Moda Export Srl', 'Sofia Conti', 'export@milanomoda.example', '+39 02 5550148', 'Italya', 'Milano', 'Ege', 4.40],
    ['Tekirdağ Ambalaj ve Sarf Ltd.', 'Oğuzhan Şen', 'satis@tekirdagambalaj.com.tr', '0282 261 8899', 'Turkiye', 'Tekirdağ', 'Marmara', 3.45],
    ['Diyarbakır Bölge Dağıtım Ltd.', 'Merve Karaca', 'dagitim@diyarbakirbd.com.tr', '0412 228 4343', 'Turkiye', 'Diyarbakır', 'Guneydogu Anadolu', 3.80]
  ];

  for (const s of suppliers) {
    await executeQuery(
      `IF NOT EXISTS (SELECT 1 FROM dbo.Tedarikciler WHERE FirmaAdi = @FirmaAdi)
       INSERT INTO dbo.Tedarikciler (FirmaAdi, YetkiliAdi, Eposta, Telefon, Ulke, Sehir, Bolge, GuvenPuani, Aktif)
       VALUES (@FirmaAdi, @Yetkili, @Eposta, @Telefon, @Ulke, @Sehir, @Bolge, @Puan, 1);`,
      [
        { name: 'FirmaAdi', type: 'string', value: s[0] },
        { name: 'Yetkili', type: 'string', value: s[1] },
        { name: 'Eposta', type: 'string', value: s[2] },
        { name: 'Telefon', type: 'string', value: s[3] },
        { name: 'Ulke', type: 'string', value: s[4] },
        { name: 'Sehir', type: 'string', value: s[5] },
        { name: 'Bolge', type: 'string', value: s[6] },
        { name: 'Puan', type: 'decimal', value: s[7] }
      ]
    );
  }
  return (await executeQuery('SELECT TedarikciId, GuvenPuani FROM dbo.Tedarikciler;')).recordset;
}

async function seedWarehouses() {
  const warehouses = [
    ['DEP-IST-AVR', 'İstanbul Avrupa Merkez Depo', 'İstanbul', 'Marmara', 18000],
    ['DEP-IST-ANA', 'İstanbul Anadolu Lojistik Merkezi', 'İstanbul', 'Marmara', 15000],
    ['DEP-ANK-01', 'Ankara İç Anadolu Bölge Deposu', 'Ankara', 'Ic Anadolu', 12000],
    ['DEP-IZM-01', 'İzmir Ege Liman Deposu', 'İzmir', 'Ege', 11000],
    ['DEP-ANT-01', 'Antalya Akdeniz Dağıtım Deposu', 'Antalya', 'Akdeniz', 9000],
    ['DEP-SAM-01', 'Samsun Karadeniz Bölge Deposu', 'Samsun', 'Karadeniz', 7500],
    ['DEP-GAZ-01', 'Gaziantep Güneydoğu İkmal Deposu', 'Gaziantep', 'Guneydogu Anadolu', 8000],
    ['DEP-ERZ-01', 'Erzurum Doğu Anadolu Bölge Deposu', 'Erzurum', 'Dogu Anadolu', 6500]
  ];

  for (const w of warehouses) {
    await executeQuery(
      `IF NOT EXISTS (SELECT 1 FROM dbo.Depolar WHERE DepoKodu = @Kod)
       INSERT INTO dbo.Depolar (DepoKodu, DepoAdi, Sehir, Bolge, Kapasite, Aktif)
       VALUES (@Kod, @Ad, @Sehir, @Bolge, @Kapasite, 1);`,
      [
        { name: 'Kod', type: 'string', value: w[0] },
        { name: 'Ad', type: 'string', value: w[1] },
        { name: 'Sehir', type: 'string', value: w[2] },
        { name: 'Bolge', type: 'string', value: w[3] },
        { name: 'Kapasite', type: 'int', value: w[4] }
      ]
    );
  }
  return (await executeQuery('SELECT DepoId, DepoKodu, Bolge FROM dbo.Depolar;')).recordset;
}

async function seedManualProducts() {
  const manualProducts = [
    ['MAN-ERP-001', 'Endüstriyel Barkod Okuyucu Pro X2', 'Elektronik', 'StokZeka Hardware', 4850.0, 3100.0, 15],
    ['MAN-ERP-002', 'Termal Kargo Etiket Yazıcısı 300DPI', 'Elektronik', 'ZebraTech', 6900.0, 4600.0, 12],
    ['MAN-ERP-003', 'RFID Depo Palet Takip Okuyucu', 'Elektronik', 'StokZeka Hardware', 14500.0, 9800.0, 8],
    ['MAN-MOB-004', 'Ağır Hizmet Çelik Depo Raf Sistemi (5 Kat)', 'Mobilya ve Dekorasyon', 'RafPro', 8200.0, 5400.0, 10],
    ['MAN-MOB-005', 'Ergonomik Yönetici Çalışma Koltuğu', 'Mobilya ve Dekorasyon', 'OfisLine', 5400.0, 3450.0, 14],
    ['MAN-BIL-006', 'Kurumsal İş İstasyonu Dizüstü 32GB', 'Dizüstü Bilgisayarlar', 'ProBook', 42500.0, 31200.0, 6],
    ['MAN-BIL-007', '27 inç 4K IPS Analitik Monitör', 'Elektronik', 'ViewPro', 11900.0, 8100.0, 10],
    ['MAN-AKS-008', 'USB-C Çoklayıcı ve Gigabit Ethernet Hub', 'Mobil Aksesuarlar', 'ConnectX', 1290.0, 720.0, 25],
    ['MAN-AKS-009', 'Kablosuz Mekanik Klavye ve Fare Seti', 'Mobil Aksesuarlar', 'KeyMaster', 2650.0, 1650.0, 20],
    ['MAN-MUT-010', 'Paslanmaz Çelik Akıllı Termos 1.2L', 'Mutfak Gereçleri', 'ThermoTR', 1150.0, 640.0, 30],
    ['MAN-SPO-011', 'Su Geçirmez Trekking Sırt Çantası 45L', 'Spor ve Outdoor', 'AlpinTR', 3100.0, 1950.0, 15],
    ['MAN-GID-012', 'Ofis Premium Çekirdek Kahve 1Kg (Özel Seri)', 'Gıda ve Market', 'RoastCraft', 890.0, 510.0, 35]
  ];

  for (const p of manualProducts) {
    const katId = await ensureCategory(p[2]);
    await executeQuery(
      `IF NOT EXISTS (SELECT 1 FROM dbo.Urunler WHERE SKU = @SKU)
       INSERT INTO dbo.Urunler (
          SKU, UrunAdi, KategoriId, Marka, BirimFiyat, MaliyetFiyat,
          KritikStokSeviyesi, Aktif, DisKaynakId, VeriKaynagi, GuncellenmeTarihi
       ) VALUES (
          @SKU, @Ad, @KatId, @Marka, @Fiyat, @Maliyet,
          @Kritik, 1, NULL, N'Manuel', SYSDATETIME()
       );`,
      [
        { name: 'SKU', type: 'string', value: p[0] },
        { name: 'Ad', type: 'string', value: p[1] },
        { name: 'KatId', type: 'int', value: katId },
        { name: 'Marka', type: 'string', value: p[3] },
        { name: 'Fiyat', type: 'decimal', value: p[4] },
        { name: 'Maliyet', type: 'decimal', value: p[5] },
        { name: 'Kritik', type: 'int', value: p[6] }
      ]
    );
  }
}

async function seedProductSuppliers(products, suppliers) {
  const existingCount = (await executeQuery('SELECT COUNT(*) AS C FROM dbo.UrunTedarikcileri;')).recordset[0].C;
  if (existingCount > 0) return;

  const batchSqls = [];
  for (let i = 0; i < products.length; i++) {
    const u = products[i];
    const s1 = suppliers[i % suppliers.length];
    const s2 = suppliers[(i + 5) % suppliers.length];
    const cost1 = Number((u.MaliyetFiyat * (0.94 + rand() * 0.08)).toFixed(2));
    const cost2 = Number((u.MaliyetFiyat * (0.98 + rand() * 0.1)).toFixed(2));
    const days1 = s1.GuvenPuani >= 4.5 ? randInt(2, 5) : randInt(4, 9);
    const days2 = randInt(5, 14);

    batchSqls.push(`(${u.UrunId}, ${s1.TedarikciId}, ${cost1}, ${days1}, 1)`);
    if (s2.TedarikciId !== s1.TedarikciId) {
      batchSqls.push(`(${u.UrunId}, ${s2.TedarikciId}, ${cost2}, ${days2}, 0)`);
    }
  }

  // 100'er satirlik toplu INSERT
  for (let i = 0; i < batchSqls.length; i += 100) {
    const chunk = batchSqls.slice(i, i + 100).join(',\n');
    await executeQuery(
      `INSERT INTO dbo.UrunTedarikcileri (UrunId, TedarikciId, TedarikFiyati, TeslimSuresiGun, BirincilMi) VALUES ${chunk};`
    );
  }
}

async function seedWarehouseStocks(products, warehouses) {
  const existingCount = (await executeQuery('SELECT COUNT(*) AS C FROM dbo.DepoStoklari;')).recordset[0].C;
  if (existingCount > 0) return;

  const values = [];
  for (let i = 0; i < products.length; i++) {
    const u = products[i];
    // Ilk 28 urunu bilincli olarak kritik stokta veya tukenmis (0) birak (canli uyarilar icin)
    const isCritical = i < 22;
    const isOutOfStock = i >= 22 && i < 28;
    const numWarehouses = isOutOfStock ? 2 : randInt(3, 6);

    const chosenIds = new Set();
    while (chosenIds.size < numWarehouses) {
      chosenIds.add(pick(warehouses).DepoId);
    }

    let remainingForCritical = Math.max(2, Math.floor(u.KritikStokSeviyesi * 0.7));
    const chosenArr = Array.from(chosenIds);
    for (let j = 0; j < chosenArr.length; j++) {
      const depoId = chosenArr[j];
      let qty;
      if (isOutOfStock) {
        qty = 0;
      } else if (isCritical) {
        qty = j === 0 ? remainingForCritical : 0;
      } else {
        qty = randInt(12, 130);
      }
      const reserved = qty > 5 ? randInt(0, Math.min(8, Math.floor(qty * 0.2))) : 0;
      values.push(`(${depoId}, ${u.UrunId}, ${qty}, ${reserved})`);
    }
  }

  for (let i = 0; i < values.length; i += 100) {
    const chunk = values.slice(i, i + 100).join(',\n');
    await executeQuery(
      `INSERT INTO dbo.DepoStoklari (DepoId, UrunId, MevcutMiktar, RezerveMiktar) VALUES ${chunk};`
    );
  }
}

async function seedCustomers() {
  const existing = await executeQuery('SELECT MusteriId, Segment, Bolge FROM dbo.Musteriler;');
  if (existing.recordset.length > 0) return existing.recordset;

  const firstNames = [
    'Ahmet', 'Mehmet', 'Mustafa', 'Ali', 'Hüseyin', 'Hasan', 'İbrahim', 'Murat', 'Emre', 'Burak',
    'Can', 'Kerem', 'Yusuf', 'Ömer', 'Kaan', 'Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Merve',
    'Selin', 'Ece', 'Buse', 'Derya', 'Gamze', 'Gizem', 'Esra', 'Hatice', 'İrem', 'Ceren'
  ];
  const lastNames = [
    'Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir',
    'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek',
    'Polat', 'Korkmaz', 'Çakır', 'Erdoğan', 'Güneş', 'Aksoy', 'Acar', 'Taş', 'Karaca', 'Eren'
  ];
  const cities = [
    ['İstanbul', 'Marmara'], ['Ankara', 'Ic Anadolu'], ['İzmir', 'Ege'], ['Bursa', 'Marmara'],
    ['Antalya', 'Akdeniz'], ['Adana', 'Akdeniz'], ['Konya', 'Ic Anadolu'], ['Gaziantep', 'Guneydogu Anadolu'],
    ['Samsun', 'Karadeniz'], ['Trabzon', 'Karadeniz'], ['Kocaeli', 'Marmara'], ['Eskişehir', 'Ic Anadolu'],
    ['Kayseri', 'Ic Anadolu'], ['Mersin', 'Akdeniz'], ['Erzurum', 'Dogu Anadolu'], ['Diyarbakır', 'Guneydogu Anadolu'],
    ['Manisa', 'Ege'], ['Denizli', 'Ege']
  ];
  const segments = ['Bireysel', 'Bireysel', 'Bireysel', 'Kurumsal', 'Kurumsal', 'VIP'];
  const channels = ['Web', 'Mobil', 'B2B'];

  for (let i = 1; i <= 180; i++) {
    const fn = pick(firstNames);
    const ln = pick(lastNames);
    const fullName = `${fn} ${ln}`;
    const [sehir, bolge] = pick(cities);
    const segment = pick(segments);
    const kod = `MST-${String(i).padStart(4, '0')}`;
    const emailSafe = `${fn}.${ln}.${i}`
      .toLowerCase()
      .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
      .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/İ/g, 'i');
    const eposta = `${emailSafe}@musteri-ornek.com`;
    const telefon = `05${randInt(30, 59)} ${randInt(100, 999)} ${randInt(10, 99)} ${randInt(10, 99)}`;
    const regDate = new Date(2023, randInt(0, 23), randInt(1, 28));

    const inserted = await executeQuery(
      `INSERT INTO dbo.Musteriler (MusteriKodu, AdSoyad, Eposta, Telefon, Sehir, Bolge, Segment, KayitTarihi)
       OUTPUT INSERTED.MusteriId
       VALUES (@Kod, @Ad, @Eposta, @Tel, @Sehir, @Bolge, @Segment, @Kayit);`,
      [
        { name: 'Kod', type: 'string', value: kod },
        { name: 'Ad', type: 'string', value: fullName },
        { name: 'Eposta', type: 'string', value: eposta },
        { name: 'Tel', type: 'string', value: telefon },
        { name: 'Sehir', type: 'string', value: sehir },
        { name: 'Bolge', type: 'string', value: bolge },
        { name: 'Segment', type: 'string', value: segment },
        { name: 'Kayit', type: 'date', value: formatDate(regDate) }
      ]
    );
    const mId = inserted.recordset[0].MusteriId;

    // 1:1 MusteriProfilleri kaydi
    const vergiNo = segment === 'Bireysel' ? null : `TR${randInt(1000000000, 9999999999)}`;
    const kredi = segment === 'VIP' ? randInt(80, 250) * 1000 : segment === 'Kurumsal' ? randInt(40, 120) * 1000 : randInt(5, 25) * 1000;
    const puan = segment === 'VIP' ? randInt(1500, 9000) : randInt(50, 2500);
    const kanal = segment === 'Kurumsal' ? 'B2B' : pick(channels);
    const dogum = new Date(randInt(1972, 2001), randInt(0, 11), randInt(1, 28));

    await executeQuery(
      `INSERT INTO dbo.MusteriProfilleri (MusteriId, VergiNo, KrediLimiti, SadakatPuani, TercihEdilenKanal, DogumTarihi)
       VALUES (@MId, @VNo, @Kredi, @Puan, @Kanal, @Dogum);`,
      [
        { name: 'MId', type: 'int', value: mId },
        { name: 'VNo', type: 'string', value: vergiNo },
        { name: 'Kredi', type: 'decimal', value: kredi },
        { name: 'Puan', type: 'int', value: puan },
        { name: 'Kanal', type: 'string', value: kanal },
        { name: 'Dogum', type: 'date', value: formatDate(dogum) }
      ]
    );
  }

  return (await executeQuery('SELECT MusteriId, Segment, Bolge FROM dbo.Musteriler;')).recordset;
}

async function seedOrdersInvoicesMovements(products, warehouses, customers, users) {
  const existingOrders = (await executeQuery('SELECT COUNT(*) AS C FROM dbo.Siparisler;')).recordset[0].C;
  if (existingOrders > 0) return;

  // Son 15 musteriyi hic siparis vermemis olarak ayir (LEFT JOIN analizi icin)
  const activeCustomers = customers.slice(0, customers.length - 15);
  // Son 10 urunu hic satilmamis olarak ayir (Hareketsiz urun analizi icin)
  const sellableProducts = products.slice(0, products.length - 10);

  // Sepet analizi (Q14) icin sik birlikte alinan 6 urun cifti belirle
  const bundlePairs = [];
  for (let k = 0; k < 6 && k * 2 + 1 < sellableProducts.length; k++) {
    bundlePairs.push([sellableProducts[k * 2], sellableProducts[k * 2 + 1]]);
  }

  const statuses = ['TeslimEdildi', 'TeslimEdildi', 'TeslimEdildi', 'TeslimEdildi', 'Kargoda', 'Onaylandi', 'Beklemede', 'Iptal'];
  const paymentMethods = ['KrediKarti', 'Havale', 'KapidaOdeme', 'KurumsalCari'];
  const adminId = users.find((u) => u.Rol === 'Admin')?.KullaniciId || users[0].KullaniciId;

  const csvOrders = [];
  const csvMovements = [];

  // 2024-06-01 ile 2026-12-10 arasinda 660 siparis uret
  const startMs = new Date(2024, 5, 1).getTime();
  const endMs = new Date(2026, 11, 10).getTime();

  for (let i = 1; i <= 660; i++) {
    const cust = pick(activeCustomers);
    // VIP/Kurumsal musterilerin bir kismini son 120 gunde siparis vermemis birak (Q12 icin)
    let orderTimeMs = startMs + rand() * (endMs - startMs);
    if ((cust.Segment === 'VIP' || cust.Segment === 'Kurumsal') && cust.MusteriId % 5 === 0) {
      orderTimeMs = startMs + rand() * (new Date(2026, 6, 1).getTime() - startMs);
    }
    const orderDate = new Date(orderTimeMs);
    const status = pick(statuses);
    const teslimDate =
      status === 'TeslimEdildi'
        ? new Date(orderDate.getTime() + randInt(1, 7) * 86400000)
        : null;

    // Musterinin bolgesine uygun depo secme olasiligi yuksek olsun
    const sameRegionWarehouses = warehouses.filter((w) => w.Bolge === cust.Bolge);
    const depo = sameRegionWarehouses.length > 0 && rand() < 0.72 ? pick(sameRegionWarehouses) : pick(warehouses);

    // 1 ile 4 arasi urun kalemi sec
    const lineItems = [];
    const usedIds = new Set();

    // %18 olasilikla birlikte satin alinan urun cifti ekle
    if (rand() < 0.18 && bundlePairs.length > 0) {
      const [p1, p2] = pick(bundlePairs);
      for (const p of [p1, p2]) {
        usedIds.add(p.UrunId);
        const adet = cust.Segment === 'Kurumsal' ? randInt(2, 8) : randInt(1, 4);
        const indirim = cust.Segment === 'VIP' ? 10 : cust.Segment === 'Kurumsal' ? 7.5 : pick([0, 0, 5]);
        lineItems.push({ urun: p, adet, fiyat: p.BirimFiyat, indirim });
      }
    }

    const extraCount = randInt(1, 3);
    for (let j = 0; j < extraCount; j++) {
      const p = pick(sellableProducts);
      if (usedIds.has(p.UrunId)) continue;
      usedIds.add(p.UrunId);
      const adet = cust.Segment === 'Kurumsal' ? randInt(2, 10) : randInt(1, 4);
      const indirim = cust.Segment === 'VIP' ? pick([5, 10, 15]) : cust.Segment === 'Kurumsal' ? pick([5, 10]) : pick([0, 0, 0, 5]);
      lineItems.push({ urun: p, adet, fiyat: p.BirimFiyat, indirim });
    }

    const toplamTutar = Number(
      lineItems
        .reduce((acc, it) => acc + it.adet * it.fiyat * (1 - it.indirim / 100), 0)
        .toFixed(2)
    );
    const siparisNo = `SIP-${orderDate.getFullYear()}-${String(i).padStart(5, '0')}`;

    const sipRes = await executeQuery(
      `INSERT INTO dbo.Siparisler (SiparisNo, MusteriId, DepoId, SiparisTarihi, TeslimTarihi, Durum, ToplamTutar)
       OUTPUT INSERTED.SiparisId
       VALUES (@No, @MId, @DId, @STarih, @TTarih, @Durum, @Toplam);`,
      [
        { name: 'No', type: 'string', value: siparisNo },
        { name: 'MId', type: 'int', value: cust.MusteriId },
        { name: 'DId', type: 'int', value: depo.DepoId },
        { name: 'STarih', type: 'date', value: formatDate(orderDate) },
        { name: 'TTarih', type: 'date', value: teslimDate ? formatDate(teslimDate) : null },
        { name: 'Durum', type: 'string', value: status },
        { name: 'Toplam', type: 'decimal', value: toplamTutar }
      ]
    );
    const siparisId = sipRes.recordset[0].SiparisId;

    // SiparisDetaylari ekle
    const detailVals = lineItems
      .map((it) => `(${siparisId}, ${it.urun.UrunId}, ${it.adet}, ${it.fiyat}, ${it.indirim})`)
      .join(',');
    await executeQuery(
      `INSERT INTO dbo.SiparisDetaylari (SiparisId, UrunId, Adet, BirimFiyat, IndirimOrani) VALUES ${detailVals};`
    );

    // 1:1 Fatura olustur (bazi onayli/kargoda siparisleri risk analizi Q17 icin faturasiz veya Bekliyor birak)
    const skipInvoiceForRiskTest = i % 55 === 0 && status === 'Onaylandi';
    if (!skipInvoiceForRiskTest) {
      const faturaNo = `FAT-${orderDate.getFullYear()}-${String(i).padStart(5, '0')}`;
      const odemeYontemi = cust.Segment === 'Kurumsal' ? 'KurumsalCari' : pick(paymentMethods);
      let odemeDurumu = 'Odendi';
      if (status === 'Iptal') odemeDurumu = 'IadeEdildi';
      else if (status === 'Beklemede' || (i % 32 === 0 && status !== 'Iptal')) odemeDurumu = 'Bekliyor';

      const genelToplam = Number((toplamTutar * 1.2).toFixed(2));
      await executeQuery(
        `INSERT INTO dbo.Faturalar (SiparisId, FaturaNo, FaturaTarihi, OdemeYontemi, OdemeDurumu, KDVOrani, GenelToplam)
         VALUES (@SId, @FNo, @FTarih, @Yontem, @Durum, 20.00, @Toplam);`,
        [
          { name: 'SId', type: 'int', value: siparisId },
          { name: 'FNo', type: 'string', value: faturaNo },
          { name: 'FTarih', type: 'date', value: formatDate(orderDate) },
          { name: 'Yontem', type: 'string', value: odemeYontemi },
          { name: 'Durum', type: 'string', value: odemeDurumu },
          { name: 'Toplam', type: 'decimal', value: genelToplam }
        ]
      );
    }

    csvOrders.push({
      SiparisNo: siparisNo,
      MusteriId: cust.MusteriId,
      DepoKodu: depo.DepoKodu,
      SiparisTarihi: formatDate(orderDate),
      Durum: status,
      KalemSayisi: lineItems.length,
      ToplamTutar: toplamTutar
    });
  }

  // 1.250 gercekci StokHareketi (GIRIS, CIKIS, IADE, SAYIM_DUZELTME) olustur
  const moveTypes = ['GIRIS', 'GIRIS', 'CIKIS', 'CIKIS', 'CIKIS', 'IADE', 'SAYIM_DUZELTME'];
  const moveNotes = {
    GIRIS: 'Tedarikçi sevkiyatı mal kabul girişi',
    CIKIS: 'E-ticaret müşteri siparişi sevkiyat çıkışı',
    IADE: 'Müşteri iadesi kalite kontrol sonrası depoya alım',
    SAYIM_DUZELTME: 'Periyodik depo envanter sayım düzeltmesi'
  };

  const movValues = [];
  for (let m = 1; m <= 1250; m++) {
    const depo = pick(warehouses);
    const urun = pick(products);
    const tur = pick(moveTypes);
    const miktar = tur === 'GIRIS' ? randInt(15, 120) : tur === 'CIKIS' ? randInt(2, 45) : randInt(1, 12);
    const dt = new Date(startMs + rand() * (endMs - startMs));
    const dtIso = `${formatDate(dt)}T${String(randInt(8, 19)).padStart(2, '0')}:${String(randInt(0, 59)).padStart(2, '0')}:00`;
    movValues.push(
      `(${depo.DepoId}, ${urun.UrunId}, N'${tur}', ${miktar}, '${dtIso}', N'${moveNotes[tur]}', ${adminId})`
    );
    csvMovements.push({
      DepoKodu: depo.DepoKodu,
      SKU: urun.SKU,
      HareketTuru: tur,
      Miktar: miktar,
      HareketTarihi: dtIso
    });
  }

  for (let i = 0; i < movValues.length; i += 100) {
    const chunk = movValues.slice(i, i + 100).join(',\n');
    await executeQuery(
      `INSERT INTO dbo.StokHareketleri (DepoId, UrunId, HareketTuru, Miktar, HareketTarihi, Aciklama, KullaniciId) VALUES ${chunk};`
    );
  }

  // Temizlenmis CSV ciktilari Data/ klasorune yazilir
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  writeCsv(
    path.join(DATA_DIR, 'clean_orders.csv'),
    ['SiparisNo', 'MusteriId', 'DepoKodu', 'SiparisTarihi', 'Durum', 'KalemSayisi', 'ToplamTutar'],
    csvOrders
  );
  writeCsv(
    path.join(DATA_DIR, 'clean_stock_movements.csv'),
    ['DepoKodu', 'SKU', 'HareketTuru', 'Miktar', 'HareketTarihi'],
    csvMovements
  );
}

async function exportCleanProductsCsv() {
  const res = await executeQuery(
    `SELECT u.SKU, u.UrunAdi, k.KategoriAdi, u.Marka, u.BirimFiyat, u.MaliyetFiyat,
            u.KritikStokSeviyesi, u.VeriKaynagi, u.DisKaynakId
     FROM dbo.Urunler u
     INNER JOIN dbo.Kategoriler k ON k.KategoriId = u.KategoriId
     ORDER BY u.UrunId;`
  );
  writeCsv(
    path.join(DATA_DIR, 'clean_products.csv'),
    ['SKU', 'UrunAdi', 'KategoriAdi', 'Marka', 'BirimFiyat', 'MaliyetFiyat', 'KritikStokSeviyesi', 'VeriKaynagi', 'DisKaynakId'],
    res.recordset
  );
}

async function printSummary() {
  const res = await executeQuery(`
    SELECT t.name AS TabloAdi, SUM(p.rows) AS KayitSayisi
    FROM sys.tables t
    INNER JOIN sys.partitions p ON t.object_id = p.object_id
    WHERE p.index_id IN (0, 1)
    GROUP BY t.name
    ORDER BY KayitSayisi DESC;
  `);
  let total = 0;
  console.log('\n=== STOKZEKADB TABLO KAYIT OZETI ===');
  for (const row of res.recordset) {
    total += Number(row.KayitSayisi);
    console.log(`  - ${row.TabloAdi.padEnd(22)} : ${row.KayitSayisi}`);
  }
  console.log(`  -----------------------------------`);
  console.log(`  TOPLAM KAYIT SAYISI    : ${total}\n`);
}

async function main() {
  console.log('1) Demo kullanicilari olusturuluyor...');
  const users = await seedUsers();

  console.log('2) Acik REST API kaynaklarindan (DummyJSON & FakeStore) urunler cekiliyor...');
  const syncResults = await syncExternalApis({ saveRawFiles: true });
  for (const r of syncResults) {
    console.log(`   -> ${r.kaynakAdi}: Okunan=${r.toplamOkunan}, Eklenen=${r.eklenenSayisi}, Mukerrer=${r.atlananMukerrer}, Durum=${r.durum}`);
  }

  console.log('3) Kurumsal manuel urunler ekleniyor...');
  await seedManualProducts();

  console.log('4) Tedarikciler ve depolar yukleniyor...');
  const suppliers = await seedSuppliers();
  const warehouses = await seedWarehouses();

  const products = (
    await executeQuery('SELECT UrunId, SKU, BirimFiyat, MaliyetFiyat, KritikStokSeviyesi FROM dbo.Urunler ORDER BY UrunId;')
  ).recordset;

  console.log(`5) Urun-tedarikci (M:N) ve depo stoklari (M:N) olusturuluyor (${products.length} urun)...`);
  await seedProductSuppliers(products, suppliers);
  await seedWarehouseStocks(products, warehouses);

  console.log('6) Musteriler ve 1:1 profilleri yukleniyor...');
  const customers = await seedCustomers();

  console.log('7) Siparisler, detaylar, 1:1 faturalar ve stok hareketleri olusturuluyor...');
  await seedOrdersInvoicesMovements(products, warehouses, customers, users);

  console.log('8) Temizlenmis urun CSV dosyasi Data/ klasorune kaydediliyor...');
  await exportCleanProductsCsv();

  await printSummary();
  await closeDb();
}

main().catch(async (err) => {
  console.error('ETL Hatasi:', err);
  await closeDb();
  process.exit(1);
});

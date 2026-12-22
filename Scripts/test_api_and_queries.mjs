/**
 * StokZeka - 12 Otomatik Test Senaryosu ve 18 SQL Analiz Sorgusu Dogrulama Scripti
 * Calistirma: node Scripts/test_api_and_queries.mjs
 */

const BASE = 'http://localhost:5000/api';

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  const report = [];
  const check = (no, amac, pass, detail) => {
    report.push({ no, amac, pass, detail });
    console.log(`[${pass ? 'BASARILI' : 'BASARISIZ'}] ${no} - ${amac} => ${detail}`);
  };

  // T01: Saglik ve DB baglantisi
  const h = await api('/health');
  check('T01', 'Veritabanı bağlantı ve sağlık kontrolü', h.status === 200 && h.data.database === 'StokZekaDB', `DB=${h.data.database}`);

  // T02: Admin, Analist girisi ve hatali sifre testi
  const badLogin = await api('/auth/login', { method: 'POST', body: { eposta: 'admin@stokzeka.com', sifre: 'Yanlis123' } });
  const adminLogin = await api('/auth/login', { method: 'POST', body: { eposta: 'admin@stokzeka.com', sifre: 'Admin123!' } });
  const analistLogin = await api('/auth/login', { method: 'POST', body: { eposta: 'analist@stokzeka.com', sifre: 'Analist123!' } });
  const adminToken = adminLogin.data.token;
  const analistToken = analistLogin.data.token;
  check(
    'T02',
    'Rol tabanlı giriş ve hatalı şifre engeli',
    badLogin.status === 401 && adminLogin.status === 200 && analistLogin.status === 200,
    `Hatalı=${badLogin.status}, Admin=${adminLogin.data?.user?.rol}, Analist=${analistLogin.data?.user?.rol}`
  );

  // T03: Dashboard 6 KPI ve 6 Grafik
  const dash = await api('/dashboard/overview', { token: adminToken });
  const c = dash.data.charts || {};
  const dashOk =
    dash.status === 200 &&
    dash.data.kpis?.toplamCiro > 0 &&
    c.monthlyTrend?.length > 0 &&
    c.categorySales?.length > 0 &&
    c.segmentSales?.length > 0 &&
    c.regionPerformance?.length > 0 &&
    c.priceVsQuantity?.length > 0 &&
    c.warehouseMovements?.length > 0;
  check(
    'T03',
    'Dashboard dinamik KPI ve 6 grafik verisi',
    dashOk,
    `Ciro=${dash.data.kpis?.toplamCiro} TL, Sipariş=${dash.data.kpis?.toplamSiparis}, KritikStok=${dash.data.kpis?.kritikStokSayisi}`
  );

  // T04: Tum 18 ileri duzey SQL analiz sorgusunu calistir
  const qList = await api('/queries', { token: analistToken });
  let qPassed = 0;
  const qDetails = [];
  for (const q of qList.data.queries || []) {
    const r = await api(`/queries/${q.id}/run`, { method: 'POST', token: analistToken, body: { params: {} } });
    if (r.status === 200 && Array.isArray(r.data.rows)) {
      qPassed++;
      qDetails.push(`${q.code}:${r.data.rowCount} satır (${r.data.durationMs}ms)`);
    } else {
      qDetails.push(`${q.code}:HATA(${r.status} ${r.data.error})`);
    }
  }
  check('T04', '18 ileri düzey SQL analiz sorgusu doğrulaması', qPassed === 18, `${qPassed}/18 başarılı | ${qDetails.slice(0, 6).join(', ')}...`);
  console.log('   Tüm sorgu satır sayıları:', qDetails.join(' | '));

  // T05: Analist rolunun CRUD yapma girisimi -> 403
  const cats = await api('/categories', { token: adminToken });
  const firstCatId = cats.data.items[0].KategoriId;
  const rbacTest = await api('/products', {
    method: 'POST',
    token: analistToken,
    body: { sku: 'TEST-RBAC-1', urunAdi: 'Yetkisiz Test', kategoriId: firstCatId, birimFiyat: 100, maliyetFiyat: 60, kritikStokSeviyesi: 5 }
  });
  check('T05', 'Analist rolü yazma (INSERT) kısıtı', rbacTest.status === 403, `HTTP ${rbacTest.status}: ${rbacTest.data.error}`);

  // T06: Admin CRUD (INSERT -> UPDATE -> DELETE)
  const uniqueSku = `TST-CRUD-${Date.now().toString().slice(-5)}`;
  const ins = await api('/products', {
    method: 'POST',
    token: adminToken,
    body: { sku: uniqueSku, urunAdi: 'Test Barkod Terminali', kategoriId: firstCatId, marka: 'StokZeka', birimFiyat: 1500, maliyetFiyat: 950, kritikStokSeviyesi: 10 }
  });
  const createdId = ins.data?.item?.UrunId;
  const upd = await api(`/products/${createdId}`, {
    method: 'PUT',
    token: adminToken,
    body: { sku: uniqueSku, urunAdi: 'Test Barkod Terminali v2', kategoriId: firstCatId, marka: 'StokZeka', birimFiyat: 1750, maliyetFiyat: 950, kritikStokSeviyesi: 12 }
  });
  const del = await api(`/products/${createdId}`, { method: 'DELETE', token: adminToken });
  check('T06', 'Admin ürün CRUD (Ekle/Güncelle/Sil)', ins.status === 201 && upd.status === 200 && del.status === 200, `Id=${createdId} eklendi, güncellendi ve silindi`);

  // T07: Tekrarlanan SKU engeli
  const prods = await api('/products', { token: adminToken });
  const existingSku = prods.data.items[0].SKU;
  const dupRes = await api('/products', {
    method: 'POST',
    token: adminToken,
    body: { sku: existingSku, urunAdi: 'Mükerrer SKU Testi', kategoriId: firstCatId, birimFiyat: 500, maliyetFiyat: 300, kritikStokSeviyesi: 5 }
  });
  check('T07', 'Tekrarlanan kayıt (UNIQUE SKU) engeli', dupRes.status === 409, `HTTP ${dupRes.status}: ${dupRes.data.error}`);

  // T08: Negatif fiyat engeli
  const negRes = await api('/products', {
    method: 'POST',
    token: adminToken,
    body: { sku: 'TST-NEG-01', urunAdi: 'Negatif Fiyatlı Ürün', kategoriId: firstCatId, birimFiyat: -250, maliyetFiyat: 100, kritikStokSeviyesi: 5 }
  });
  check('T08', 'Negatif fiyat girişi engeli', negRes.status === 400, `HTTP ${negRes.status}: ${negRes.data.error}`);

  // T09: Negatif stok cikisi engeli
  const wh = await api('/warehouses', { token: adminToken });
  const negStockRes = await api('/stock-movements', {
    method: 'POST',
    token: adminToken,
    body: { depoId: wh.data.items[0].DepoId, urunId: prods.data.items[0].UrunId, hareketTuru: 'CIKIS', miktar: 999999, aciklama: 'Negatif stok testi' }
  });
  check('T09', 'Depo negatif stok çıkış engeli', negStockRes.status === 400, `HTTP ${negStockRes.status}: ${negStockRes.data.error}`);

  // T10: Gecersiz teslim tarihi engeli (teslim < siparis)
  const custs = await api('/customers', { token: adminToken });
  const badDateOrder = await api('/orders', {
    method: 'POST',
    token: adminToken,
    body: {
      musteriId: custs.data.items[0].MusteriId,
      depoId: wh.data.items[0].DepoId,
      urunId: prods.data.items[0].UrunId,
      adet: 1,
      siparisTarihi: '2026-10-15',
      teslimTarihi: '2026-10-10'
    }
  });
  check('T10', 'Geçersiz tarih sırası (teslim < sipariş) engeli', badDateOrder.status === 400, `HTTP ${badDateOrder.status}: ${badDateOrder.data.error}`);

  // T11: Bos sonuc filtreleme senaryosu
  const emptyRes = await api('/products?q=ZZZ_OLMAYAN_URUN_99999', { token: adminToken });
  check('T11', 'Boş sonuç arama/filtreleme senaryosu', emptyRes.status === 200 && emptyRes.data.items.length === 0, `Dönen kayıt: ${emptyRes.data.items?.length}`);

  // T12: Canli API senkronizasyonu mukerrer engelleme testi
  const syncRes = await api('/sync/run', { method: 'POST', token: adminToken });
  const totalDup = (syncRes.data.results || []).reduce((a, b) => a + (b.atlananMukerrer || 0), 0);
  const totalAdd = (syncRes.data.results || []).reduce((a, b) => a + (b.eklenenSayisi || 0), 0);
  check('T12', 'İnternet API verisi mükerrer kayıt engeli', syncRes.status === 200 && totalDup >= 200 && totalAdd === 0, `Eklenen=${totalAdd}, Engellenen mükerrer=${totalDup}`);

  const failed = report.filter((r) => !r.pass);
  console.log(`\nOZET: ${report.length - failed.length}/${report.length} test senaryosu BASARILI.`);
  if (failed.length > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Test script hatasi:', err);
  process.exit(1);
});

/**
 * StokZeka - ER_Diagram.pdf ve Project_Report.pdf Uretici Script
 * Duzenlenebilir kaynak HTML dosyalarini (Scripts/er_diagram.html ve Scripts/report_template.html)
 * olusturur ve yerel Chrome headless motoruyla yuksek kaliteli PDF'e donusturur.
 *
 * Grup bilgilerini guncelledikten sonra tekrar PDF uretmek icin:
 *   node Scripts/generate_docs.mjs
 */

import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { ANALYTICS_QUERIES } from '../SourceCode/backend/src/queries/analyticsQueries.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];
const BROWSER_BIN = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!BROWSER_BIN) {
  throw new Error('PDF uretimi icin Chrome veya Edge bulunamadi.');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function imgDataUri(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) return '';
  const b64 = fs.readFileSync(abs).toString('base64');
  return `data:image/png;base64,${b64}`;
}

function renderPdf(htmlPath, pdfPath) {
  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  execFileSync(
    BROWSER_BIN,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`,
      fileUrl
    ],
    { stdio: 'pipe' }
  );
  console.log(`PDF uretildi: ${path.relative(ROOT, pdfPath)}`);
}

// ============================================================================
// 1. ER DIYAGRAMI (14 TABLO, PK/FK/UQ/CHK, 1:1 / 1:N / M:N KARDINALITE)
// ============================================================================
function buildErHtml() {
  const tables = [
    // Satir 1: Katalog & Tedarik
    { id: 'Kategoriler', x: 30, y: 70, w: 230, color: '#1d4ed8', cols: ['PK KategoriId (INT)', 'UQ KategoriAdi (NVARCHAR)', 'Aciklama (NVARCHAR)', 'FK UstKategoriId (INT, NULL)', 'Aktif (BIT)'] },
    { id: 'Urunler', x: 320, y: 50, w: 265, color: '#1d4ed8', cols: ['PK UrunId (INT)', 'UQ SKU (NVARCHAR)', 'UrunAdi (NVARCHAR)', 'FK KategoriId (INT)', 'Marka (NVARCHAR)', 'CHK BirimFiyat (>0)', 'CHK MaliyetFiyat (>0)', 'CHK KritikStokSeviyesi (>=0)', 'UQ* VeriKaynagi / DisKaynakId', 'GuncellenmeTarihi (DATETIME2)'] },
    { id: 'UrunTedarikcileri', x: 650, y: 70, w: 245, color: '#7c3aed', badge: 'M:N', cols: ['PK,FK UrunId (INT)', 'PK,FK TedarikciId (INT)', 'CHK TedarikFiyati (>0)', 'CHK TeslimSuresiGun (1..120)', 'BirincilMi (BIT)'] },
    { id: 'Tedarikciler', x: 960, y: 60, w: 245, color: '#1d4ed8', cols: ['PK TedarikciId (INT)', 'UQ FirmaAdi (NVARCHAR)', 'YetkiliAdi (NVARCHAR)', 'UQ Eposta (NVARCHAR)', 'Telefon / Ulke / Sehir / Bolge', 'CHK GuvenPuani (1.00..5.00)', 'Aktif (BIT)'] },

    // Satir 2: Depo, Stok ve Kullanici
    { id: 'DepoStoklari', x: 30, y: 365, w: 235, color: '#7c3aed', badge: 'M:N', cols: ['PK,FK DepoId (INT)', 'PK,FK UrunId (INT)', 'CHK MevcutMiktar (>=0)', 'CHK RezerveMiktar (>=0)', 'SonGuncelleme (DATETIME2)'] },
    { id: 'Depolar', x: 320, y: 365, w: 250, color: '#059669', cols: ['PK DepoId (INT)', 'UQ DepoKodu (NVARCHAR)', 'DepoAdi (NVARCHAR)', 'Sehir (NVARCHAR)', 'CHK Bolge (7 Bolge)', 'CHK Kapasite (>0)', 'Aktif (BIT)'] },
    { id: 'StokHareketleri', x: 640, y: 355, w: 255, color: '#059669', cols: ['PK HareketId (INT)', 'FK DepoId (INT)', 'FK UrunId (INT)', 'CHK HareketTuru (4 Tur)', 'CHK Miktar (>0)', 'HareketTarihi (DATETIME2)', 'Aciklama (NVARCHAR)', 'FK KullaniciId (INT, NULL)'] },
    { id: 'Kullanicilar', x: 960, y: 365, w: 245, color: '#334155', cols: ['PK KullaniciId (INT)', 'AdSoyad (NVARCHAR)', 'UQ Eposta (NVARCHAR)', 'SifreHash (NVARCHAR)', 'CHK Rol (Admin | Analist)', 'Aktif / OlusturmaTarihi'] },

    // Satir 3: Musteri, Siparis, Detay, Fatura ve ETL Log
    { id: 'MusteriProfilleri', x: 30, y: 650, w: 240, color: '#d97706', badge: '1:1', cols: ['PK,FK MusteriId (INT)', 'VergiNo (NVARCHAR, NULL)', 'CHK KrediLimiti (>=0)', 'CHK SadakatPuani (>=0)', 'CHK TercihEdilenKanal', 'CHK DogumTarihi (<Bugun)'] },
    { id: 'Musteriler', x: 325, y: 645, w: 245, color: '#0284c7', cols: ['PK MusteriId (INT)', 'UQ MusteriKodu (NVARCHAR)', 'AdSoyad (NVARCHAR)', 'UQ Eposta (NVARCHAR)', 'Telefon / Sehir / Bolge', 'CHK Segment (3 Segment)', 'KayitTarihi (DATE)'] },
    { id: 'Siparisler', x: 635, y: 640, w: 255, color: '#0284c7', cols: ['PK SiparisId (INT)', 'UQ SiparisNo (NVARCHAR)', 'FK MusteriId (INT)', 'FK DepoId (INT)', 'SiparisTarihi (DATE)', 'CHK TeslimTarihi (>=Siparis)', 'CHK Durum (5 Durum)', 'CHK ToplamTutar (>=0)'] },
    { id: 'Faturalar', x: 960, y: 640, w: 245, color: '#d97706', badge: '1:1', cols: ['PK FaturaId (INT)', 'UQ,FK SiparisId (INT)', 'UQ FaturaNo (NVARCHAR)', 'FaturaTarihi (DATE)', 'CHK OdemeYontemi (4 Tur)', 'CHK OdemeDurumu (3 Durum)', 'CHK KDVOrani / GenelToplam'] },

    // Satir 4: SiparisDetaylari ve VeriAktarimLoglari
    { id: 'SiparisDetaylari', x: 325, y: 895, w: 320, color: '#7c3aed', badge: 'M:N', cols: ['PK SiparisDetayId (INT)', 'UQ,FK SiparisId (INT)  +  UQ,FK UrunId (INT)', 'CHK Adet (>0)  |  CHK BirimFiyat (>0)', 'CHK IndirimOrani (0.00..50.00)'] },
    { id: 'VeriAktarimLoglari', x: 740, y: 895, w: 465, color: '#334155', cols: ['PK LogId (INT)  |  KaynakAdi  |  KaynakUrl  |  CalismaTarihi', 'CHK ToplamOkunan / Eklenen / Guncellenen / AtlananMukerrer / Hatali (>=0)', 'CHK Durum (Basarili | KismiBasarili | Basarisiz)  |  Notlar'] }
  ];

  // Iliski oklari (x1,y1 -> x2,y2, etiket, renk)
  const edges = [
    { x1: 260, y1: 135, x2: 320, y2: 135, label: '1 : N', color: '#1d4ed8' }, // Kategoriler -> Urunler
    { x1: 585, y1: 135, x2: 650, y2: 135, label: '1 : N', color: '#7c3aed' }, // Urunler -> UrunTedarikcileri
    { x1: 960, y1: 135, x2: 895, y2: 135, label: '1 : N', color: '#7c3aed' }, // Tedarikciler -> UrunTedarikcileri
    { x1: 320, y1: 435, x2: 265, y2: 435, label: '1 : N', color: '#7c3aed' }, // Depolar -> DepoStoklari
    { x1: 360, y1: 280, x2: 150, y2: 365, label: '1 : N', color: '#7c3aed' }, // Urunler -> DepoStoklari
    { x1: 570, y1: 435, x2: 640, y2: 435, label: '1 : N', color: '#059669' }, // Depolar -> StokHareketleri
    { x1: 540, y1: 280, x2: 690, y2: 355, label: '1 : N', color: '#059669' }, // Urunler -> StokHareketleri
    { x1: 960, y1: 435, x2: 895, y2: 435, label: '1 : N', color: '#334155' }, // Kullanicilar -> StokHareketleri
    { x1: 325, y1: 725, x2: 270, y2: 725, label: '1 : 1', color: '#d97706' }, // Musteriler <-> MusteriProfilleri
    { x1: 570, y1: 725, x2: 635, y2: 725, label: '1 : N', color: '#0284c7' }, // Musteriler -> Siparisler
    { x1: 510, y1: 535, x2: 675, y2: 640, label: '1 : N', color: '#0284c7' }, // Depolar -> Siparisler
    { x1: 890, y1: 725, x2: 960, y2: 725, label: '1 : 1', color: '#d97706' }, // Siparisler <-> Faturalar
    { x1: 690, y1: 830, x2: 560, y2: 895, label: '1 : N', color: '#7c3aed' }, // Siparisler -> SiparisDetaylari
    { x1: 390, y1: 280, x2: 390, y2: 895, label: '1 : N (Urun->Detay)', color: '#94a3b8', dashed: true }
  ];

  const boxHeight = (t) => 32 + t.cols.length * 19 + 10;

  let svgContent = '';
  // Cizgiler
  for (const e of edges) {
    const mx = (e.x1 + e.x2) / 2;
    const my = (e.y1 + e.y2) / 2;
    svgContent += `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="${e.color}" stroke-width="2" ${e.dashed ? 'stroke-dasharray="5,4"' : ''} />`;
    svgContent += `<circle cx="${e.x1}" cy="${e.y1}" r="3.5" fill="${e.color}" />`;
    svgContent += `<circle cx="${e.x2}" cy="${e.y2}" r="3.5" fill="${e.color}" />`;
    svgContent += `<rect x="${mx - 24}" y="${my - 10}" width="${e.label.length * 6.2 + 12}" height="18" rx="4" fill="#ffffff" stroke="${e.color}" stroke-width="1" />`;
    svgContent += `<text x="${mx - 18}" y="${my + 3}" font-size="10.5" font-weight="700" fill="${e.color}">${e.label}</text>`;
  }

  // Tablo kutulari
  for (const t of tables) {
    const h = boxHeight(t);
    svgContent += `
      <g transform="translate(${t.x}, ${t.y})">
        <rect width="${t.w}" height="${h}" rx="8" fill="#ffffff" stroke="${t.color}" stroke-width="1.8" />
        <rect width="${t.w}" height="28" rx="7" fill="${t.color}" />
        <rect y="20" width="${t.w}" height="8" fill="${t.color}" />
        <text x="10" y="19" font-size="12.5" font-weight="700" fill="#ffffff">${t.id}</text>
        ${t.badge ? `<rect x="${t.w - 42}" y="5" width="34" height="17" rx="4" fill="#ffffff" fill-opacity="0.22" /><text x="${t.w - 35}" y="17" font-size="10.5" font-weight="700" fill="#ffffff">${t.badge}</text>` : ''}
        ${t.cols.map((c, idx) => `<text x="10" y="${46 + idx * 19}" font-size="10.8" font-family="Consolas, monospace" fill="#0f172a">${escapeHtml(c)}</text>`).join('')}
      </g>
    `;
  }

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>StokZekaDB — ER Diyagramı</title>
  <style>
    @page { size: A3 landscape; margin: 10mm; }
    body { font-family: 'Segoe UI', Inter, Arial, sans-serif; margin: 0; padding: 8px; background: #fff; color: #0f172a; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1d4ed8; padding-bottom: 8px; margin-bottom: 10px; }
    .hdr h1 { font-size: 20px; margin: 0; color: #0f172a; }
    .hdr p { font-size: 12px; margin: 2px 0 0; color: #475569; }
    .legend { display: flex; gap: 14px; font-size: 11.5px; align-items: center; }
    .dot { display: inline-block; width: 11px; height: 11px; border-radius: 3px; margin-right: 4px; vertical-align: middle; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>STOKZEKA VERİTABANI — VARLIK-İLİŞKİ (ER) DİYAGRAMI (3NF)</h1>
      <p>VTYS: Microsoft SQL Server (StokZekaDB) | 14 İlişkili Tablo | 1:1, 1:N ve M:N Kardinaliteler | 4 View</p>
    </div>
    <div class="legend">
      <span><i class="dot" style="background:#1d4ed8"></i>Katalog &amp; Tedarik</span>
      <span><i class="dot" style="background:#059669"></i>Depo &amp; Stok</span>
      <span><i class="dot" style="background:#0284c7"></i>Müşteri &amp; Sipariş</span>
      <span><i class="dot" style="background:#d97706"></i>Bire Bir (1:1)</span>
      <span><i class="dot" style="background:#7c3aed"></i>Çoka Çok (M:N Ara)</span>
      <span><i class="dot" style="background:#334155"></i>Güvenlik &amp; ETL Log</span>
    </div>
  </div>
  <svg viewBox="0 0 1240 1030" width="100%" style="max-height: 232mm; display: block;">
    ${svgContent}
  </svg>
</body>
</html>`;
}

// ============================================================================
// 2. PROJE RAPORU (PDF BOLUM 12 TUM MADDELERI EKSIKSIZ)
// ============================================================================
function buildReportHtml() {
  const s1 = imgDataUri('docs/screenshots/01_login.png');
  const s2 = imgDataUri('docs/screenshots/02_dashboard.png');
  const s3 = imgDataUri('docs/screenshots/03_sql_panel.png');
  const s4 = imgDataUri('docs/screenshots/04_products_crud.png');
  const s5 = imgDataUri('docs/screenshots/05_warehouses_stock.png');
  const s6 = imgDataUri('docs/screenshots/06_sync_and_rules.png');

  const queryRows = ANALYTICS_QUERIES.map(
    (q) => `
      <tr>
        <td><strong>${q.code}</strong></td>
        <td><strong>${escapeHtml(q.name)}</strong><br/><span class="muted">${escapeHtml(q.purpose)}</span></td>
        <td>${q.techniques.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join(' ')}</td>
      </tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>StokZeka — Veritabanı Yönetim Sistemleri Dönem Projesi Raporu</title>
  <style>
    @page { size: A4 portrait; margin: 16mm 15mm 18mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Inter, Arial, sans-serif; color: #0f172a; font-size: 10.5pt; line-height: 1.5; margin: 0; }
    .cover {
      height: 255mm; display: flex; flex-direction: column; justify-content: space-between;
      border: 2px solid #1d4ed8; border-radius: 12px; padding: 28mm 20mm;
      background: linear-gradient(180deg, #eff6ff 0%, #ffffff 38%, #ffffff 100%);
      page-break-after: always;
    }
    .cover-top { text-align: center; }
    .cover-uni { font-size: 13pt; font-weight: 700; color: #1e3a8a; letter-spacing: 0.5px; }
    .cover-course { font-size: 12pt; color: #475569; margin-top: 6px; }
    .cover-mid { text-align: center; margin: 20mm 0; }
    .cover-badge { display: inline-block; padding: 5px 14px; border-radius: 99px; background: #1d4ed8; color: #fff; font-size: 9.5pt; font-weight: 600; margin-bottom: 14px; }
    .cover-title { font-size: 26pt; font-weight: 800; color: #0f172a; margin: 0 0 10px; line-height: 1.2; }
    .cover-sub { font-size: 13pt; color: #334155; margin: 0; }
    .cover-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px 20px; background: #f8fafc; font-size: 10.5pt; }
    .cover-box table { width: 100%; border-collapse: collapse; margin: 0; }
    .cover-box td { padding: 5px 6px; border: none; }
    .cover-box td:first-child { font-weight: 700; width: 38%; color: #1e3a8a; }
    h1 { font-size: 15pt; color: #1d4ed8; border-bottom: 2px solid #e2e8f0; padding-bottom: 5px; margin: 18px 0 10px; page-break-after: avoid; }
    h2 { font-size: 12pt; color: #0f172a; margin: 14px 0 6px; page-break-after: avoid; }
    p { margin: 0 0 8px; text-align: justify; }
    ul { margin: 4px 0 10px 18px; padding: 0; }
    li { margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 9pt; }
    th { background: #eff6ff; color: #1e3a8a; font-weight: 700; text-align: left; padding: 6px 8px; border: 1px solid #cbd5e1; }
    td { padding: 5px 8px; border: 1px solid #e2e8f0; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .muted { color: #64748b; font-size: 8.5pt; }
    .tag { display: inline-block; background: #eef2ff; color: #3730a3; padding: 1px 6px; border-radius: 4px; font-size: 7.8pt; font-weight: 600; margin: 1px; }
    .ok { display: inline-block; background: #ecfdf5; color: #047857; padding: 2px 7px; border-radius: 99px; font-size: 8pt; font-weight: 700; }
    .page-break { page-break-before: always; }
    .fig { margin: 10px 0 16px; text-align: center; page-break-inside: avoid; }
    .fig img { max-width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
    .fig-cap { font-size: 8.8pt; color: #475569; margin-top: 5px; font-style: italic; }
    pre { background: #f8fafc; border: 1px solid #cbd5e1; border-left: 3px solid #1d4ed8; padding: 8px 10px; border-radius: 6px; font-family: Consolas, monospace; font-size: 8pt; white-space: pre-wrap; page-break-inside: avoid; }
    .kpi-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0 14px; }
    .kpi-mini { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; text-align: center; }
    .kpi-mini strong { display: block; font-size: 13pt; color: #1d4ed8; }
    .kpi-mini span { font-size: 8.2pt; color: #475569; }
  </style>
</head>
<body>

  <!-- ==================== KAPAK SAYFASI ==================== -->
  <div class="cover">
    <div class="cover-top">
      <div class="cover-uni">İSTANBUL GEDİK ÜNİVERSİTESİ — YAZILIM MÜHENDİSLİĞİ BÖLÜMÜ</div>
      <div class="cover-course">Veritabanı Yönetim Sistemleri Dersi — Dönem Projesi Raporu</div>
    </div>

    <div class="cover-mid">
      <div class="cover-badge">İLİŞKİSEL VERİTABANI TASARIMI VE WEB TABANLI BI UYGULAMASI</div>
      <h1 class="cover-title" style="border:none; color:#0f172a;">STOKZEKA</h1>
      <p class="cover-sub">Akıllı Stok, Depo ve E-Ticaret Analiz Platformu</p>
    </div>

    <div class="cover-box">
      <table>
        <tr><td>Grup Üyesi 1:</td><td>Yasin Efe Güvenç — 241046015</td></tr>
        <tr><td>Grup Üyesi 2:</td><td>Kayra Oruçoğlu — 241046007</td></tr>
        <tr><td>Dersin Öğretim Elemanı:</td><td>Burcu Bektaş Güneş</td></tr>
        <tr><td>Veritabanı &amp; Teknoloji:</td><td>Microsoft SQL Server (3NF, 14 Tablo) • Node.js (Express) • React (Vite) • Chart.js</td></tr>
        <tr><td>GitHub Repository:</td><td>https://github.com/yasinefe2834-lab/veritabani_final</td></tr>
        <tr><td>Teslim Tarihi:</td><td>Aralık 2026</td></tr>
      </table>
    </div>
  </div>

  <!-- ==================== 1. AMAC, PROBLEM TANIMI VE TEKNOLOJILER ==================== -->
  <h1>1. Projenin Amacı, Problem Tanımı ve Kullanılan Teknolojiler</h1>
  <p>
    Çok kanallı e-ticaret ve çok depolu perakende işletmelerinde stok hareketlerinin, kritik stok seviyelerinin, tedarikçi teslim sürelerinin, müşteri segmentlerinin ve sipariş-fatura akışlarının bütünleşik olarak izlenememesi; stok tükenmesine, fazla stok maliyetine ve kârlılık kaybına yol açmaktadır. <strong>StokZeka</strong>, bu gerçek hayat problemine çözüm sunmak üzere 3NF normalleştirilmiş ilişkisel bir SQL Server veritabanı ve bu veritabanıyla dinamik çalışan web tabanlı bir İş Zekâsı (BI) ve yönetim platformu olarak geliştirilmiştir.
  </p>
  <p>
    Proje yalnızca temel CRUD (Ekleme, Güncelleme, Silme, Listeleme) ekranlarından ibaret olmayıp; açık REST API kaynaklarından otomatik veri çekme, veri temizleme, mükerrer kayıt engelleme, 6 dinamik KPI kartı, 6 farklı grafik türü, dinamik çoklu filtreleme ve 18 ileri düzey parametreli SQL analiz sorgusu sunmaktadır.
  </p>

  <div class="kpi-strip">
    <div class="kpi-mini"><strong>14 Tablo</strong><span>3NF (1:1, 1:N, M:N)</span></div>
    <div class="kpi-mini"><strong>6.276 Kayıt</strong><span>Gerçekçi Canlı Veri</span></div>
    <div class="kpi-mini"><strong>18 Sorgu + 4 View</strong><span>Parametreli İleri SQL</span></div>
    <div class="kpi-mini"><strong>12 / 12 Test</strong><span>%100 Başarı Oranı</span></div>
  </div>

  <table>
    <thead>
      <tr><th>Katman</th><th>Seçilen Teknoloji</th><th>Kullanım Amacı</th></tr>
    </thead>
    <tbody>
      <tr><td>Veritabanı (VTYS)</td><td>Microsoft SQL Server 2025 (StokZekaDB)</td><td>14 ilişkili tablo, PK/FK/CHECK/UNIQUE kısıtları, 4 View, ACID Transaction</td></tr>
      <tr><td>Backend API</td><td>Node.js 24, Express.js, JWT, bcryptjs</td><td>REST API, parametreli ham T-SQL yürütme, Rol Tabanlı Erişim (Admin/Analist)</td></tr>
      <tr><td>Frontend UI</td><td>React 18, Vite 6, Lucide Icons</td><td>Aydınlık kurumsal BI arayüzü, Dashboard, SQL Paneli ve CRUD ekranları</td></tr>
      <tr><td>Görselleştirme</td><td>Chart.js 4 (react-chartjs-2)</td><td>Çizgi, Çubuk, Halka, Yatay Karşılaştırma, Dağılım (Scatter) ve Yığılmış Çubuk</td></tr>
      <tr><td>Veri İşleme (ETL)</td><td>Node.js Native Fetch ETL Scripti</td><td>DummyJSON &amp; FakeStore REST API çekimi, veri temizleme, CSV/JSON çıktı</td></tr>
    </tbody>
  </table>

  <!-- ==================== 2. SISTEM GEREKSINIMLERI VE 12 IS KURALI ==================== -->
  <h1>2. Sistem Gereksinimleri ve 12 İş Kuralı</h1>
  <p>Sistemin veri bütünlüğünü ve iş sürekliliğini güvence altına alan 12 temel iş kuralı hem veritabanı kısıtları hem de uygulama katmanında canlı olarak uygulanmaktadır:</p>
  <table>
    <thead>
      <tr><th>No</th><th>İş Kuralı</th><th>Veritabanı / Uygulama Mekanizması</th></tr>
    </thead>
    <tbody>
      <tr><td>İK-01</td><td>Tekrarlanan kayıtların engellenmesi</td><td><code>UNIQUE</code> kısıtları (SKU, Eposta, SiparisNo, FaturaNo, FirmaAdi, DepoKodu)</td></tr>
      <tr><td>İK-02</td><td>Zorunlu alanların kontrolü</td><td><code>NOT NULL</code> tanımları ve API katmanı doğrulaması</td></tr>
      <tr><td>İK-03</td><td>Negatif fiyat ve maliyet engeli</td><td><code>CHECK (BirimFiyat &gt; 0 AND MaliyetFiyat &gt; 0)</code></td></tr>
      <tr><td>İK-04</td><td>Negatif stok engeli</td><td><code>CHECK (MevcutMiktar &gt;= 0)</code> + ACID Transaction stok çıkış kontrolü</td></tr>
      <tr><td>İK-05</td><td>Geçersiz tarih sırasının engellenmesi</td><td><code>CHECK (TeslimTarihi IS NULL OR TeslimTarihi &gt;= SiparisTarihi)</code></td></tr>
      <tr><td>İK-06</td><td>İlişkili kayıt bütünlüğünün korunması</td><td>14 tablo arasında <code>FOREIGN KEY</code> referans bütünlüğü (siparişli ürün silinemez)</td></tr>
      <tr><td>İK-07</td><td>Bire bir (1:1) profil ve fatura bütünlüğü</td><td><code>MusteriProfilleri</code> (PK+FK) ve <code>Faturalar</code> (UNIQUE FK SiparisId)</td></tr>
      <tr><td>İK-08</td><td>İnternet verilerinin tekrar kontrolü</td><td><code>UX_Urunler_DisKaynak</code> filtrelenmiş tekil indeks + ETL mükerrer taraması</td></tr>
      <tr><td>İK-09</td><td>Kaynak ve güncelleme tarihlerinin saklanması</td><td><code>VeriKaynagi</code>, <code>DisKaynakId</code>, <code>GuncellenmeTarihi</code> ve <code>VeriAktarimLoglari</code></td></tr>
      <tr><td>İK-10</td><td>Kritik stok eşiği izleme ve raporlama</td><td><code>vw_UrunStokOzet</code> görünümünde <code>CASE WHEN</code> ile 4 kademeli stok durumu</td></tr>
      <tr><td>İK-11</td><td>Rol tabanlı erişim ve kontrolsüz SQL yasağı</td><td>Admin (tam CRUD) / Analist (salt-okunur) JWT RBAC; serbest SQL yürütme kapalı</td></tr>
      <tr><td>İK-12</td><td>İndirim ve tedarikçi puanı sınır kontrolü</td><td><code>IndirimOrani BETWEEN 0 AND 50</code>, <code>GuvenPuani BETWEEN 1 AND 5</code></td></tr>
    </tbody>
  </table>

  <!-- ==================== 3. VERI KAYNAKLARI VE ETL ==================== -->
  <div class="page-break"></div>
  <h1>3. Veri Kaynakları, Otomatik Veri Toplama (ETL) ve Temizleme</h1>
  <p>
    Veri seti iki gerçek açık REST API kaynağından (<code>Scripts/fetch_and_load_data.mjs</code> ve canlı <code>POST /api/sync/run</code> servisi) otomatik olarak çekilmekte, ön işleme ve temizleme adımlarından geçirilmekte ve kurumsal operasyon verileriyle (depolar, tedarikçiler, müşteriler, siparişler, faturalar, stok hareketleri) birleştirilmektedir:
  </p>
  <ul>
    <li><strong>DummyJSON Products REST API:</strong> <code>https://dummyjson.com/products?limit=194</code> (194 gerçek ürün, marka, kategori, SKU ve fiyat)</li>
    <li><strong>FakeStore Products REST API:</strong> <code>https://fakestoreapi.com/products</code> (20 gerçek ürün, kategori ve fiyat)</li>
    <li><strong>Manuel Kurumsal Katalog:</strong> 12 adet ERP/depo donanım ürünü (3 farklı veri kaynağının karşılaştırmalı analizi için)</li>
  </ul>
  <p>
    <strong>Ön İşleme ve Temizleme Adımları:</strong> İngilizce ham kategori adları 25 Türkçe kurumsal kategoriye normalize edilmiş, USD fiyatlar TL ölçeğine dönüştürülmüş, boş/geçersiz fiyatlı kayıtlar ayıklanmış, ham API yanıtları <code>Data/raw_*.json</code> ve temiz çıktılar <code>Data/clean_*.csv</code> olarak saklanmıştır. Senkronizasyon ikinci kez çalıştırıldığında <strong>214 mükerrer ürün otomatik olarak engellenmiş</strong> ve <code>VeriAktarimLoglari</code> tablosuna kaydedilmiştir.
  </p>

  <table>
    <thead>
      <tr><th>Tablo Adı</th><th>Kayıt Sayısı</th><th>İlişki Rolü</th><th>Tablo Adı</th><th>Kayıt Sayısı</th><th>İlişki Rolü</th></tr>
    </thead>
    <tbody>
      <tr><td>SiparisDetaylari</td><td>1.589</td><td>M:N (Sipariş-Ürün)</td><td>Musteriler</td><td>180</td><td>Ana Varlık</td></tr>
      <tr><td>StokHareketleri</td><td>1.250</td><td>1:N Hareket Kaydı</td><td>MusteriProfilleri</td><td>180</td><td>1:1 (Müşteri Profili)</td></tr>
      <tr><td>DepoStoklari</td><td>1.024</td><td>M:N (Depo-Ürün)</td><td>Kategoriler</td><td>25</td><td>1:N + Self-FK</td></tr>
      <tr><td>Siparisler</td><td>660</td><td>1:N (Müşteri/Depo)</td><td>Tedarikciler</td><td>20</td><td>Ana Varlık</td></tr>
      <tr><td>Faturalar</td><td>658</td><td>1:1 (Sipariş Faturası)</td><td>Depolar</td><td>8</td><td>7 Bölge Deposu</td></tr>
      <tr><td>UrunTedarikcileri</td><td>452</td><td>M:N (Ürün-Tedarikçi)</td><td>VeriAktarimLoglari</td><td>4</td><td>ETL Denetim Logu</td></tr>
      <tr><td>Urunler</td><td>226</td><td>Birleşik Ürün Kataloğu</td><td>Kullanicilar</td><td>2</td><td>Admin &amp; Analist</td></tr>
    </tbody>
  </table>
  <p><strong>Toplam Canlı Veritabanı Kayıt Sayısı: 6.278 kayıt</strong> (Proje minimum 1.000 kayıt gereksiniminin 6 katından fazladır).</p>

  <!-- ==================== 4. VERITABANI TASARIMI, VERI SOZLUGU VE 3NF ==================== -->
  <h1>4. Veritabanı Tasarımı, Veri Sözlüğü ve Normalizasyon (3NF)</h1>
  <p>
    Ayrıntılı görsel varlık-ilişki diyagramı teslimat paketindeki <strong>ER_Diagram.pdf</strong> dosyasında sunulmuştur. Tasarımda tüm kardinalite türleri gerçek iş gereksinimlerine uygun biçimde modellenmiştir:
  </p>
  <ul>
    <li><strong>Bire Bir (1:1):</strong> <code>Musteriler ↔ MusteriProfilleri</code> (hassas kredi limiti, vergi no ve sadakat profili ayrımı) ve <code>Siparisler ↔ Faturalar</code> (her sipariş için tekil fatura).</li>
    <li><strong>Bire Çok (1:N):</strong> <code>Kategoriler → Urunler</code>, <code>Musteriler → Siparisler</code>, <code>Depolar → Siparisler</code>, <code>Depolar/Urunler/Kullanicilar → StokHareketleri</code>.</li>
    <li><strong>Çoka Çok (M:N):</strong> <code>UrunTedarikcileri</code>, <code>DepoStoklari</code> ve <code>SiparisDetaylari</code> ara tabloları.</li>
  </ul>

  <h2>Normalizasyon Kanıtı (1NF → 2NF → 3NF)</h2>
  <ul>
    <li><strong>1NF (Birinci Normal Form):</strong> Tüm tablolarda her sütun atomik değer taşır; tekrarlanan sütun grupları (ör. <code>Urun1, Urun2</code>) yoktur ve her tablonun açık bir birincil anahtarı (PK) vardır.</li>
    <li><strong>2NF (İkinci Normal Form):</strong> Bileşik anahtarlı ara tablolarda (<code>UrunTedarikcileri(UrunId, TedarikciId)</code> ve <code>DepoStoklari(DepoId, UrunId)</code>) anahtar dışı tüm nitelikler (<code>TedarikFiyati</code>, <code>MevcutMiktar</code> vb.) bileşik anahtarın tamamına tam fonksiyonel bağımlıdır; kısmi bağımlılık yoktur.</li>
    <li><strong>3NF (Üçüncü Normal Form):</strong> Geçişli bağımlılıklar (transitive dependencies) tamamen ayrıştırılmıştır. Örneğin ürün tablosunda kategori açıklaması veya tedarikçi şehri tutulmaz; sipariş tablosunda müşteri segmenti veya fatura ödeme yöntemi tekrarlanmaz; müşteri kredi/vergi profili ayrı 1:1 tabloda izlenir.</li>
  </ul>

  <!-- ==================== 5. SQL SORGULAMA GEREKSINIMLERI VE 18 ANALIZ ==================== -->
  <div class="page-break"></div>
  <h1>5. SQL Sorgulama Gereksinimleri ve 18 İleri Düzey Analiz Problemi</h1>
  <p>Tüm DDL, DML (6 INSERT, 6 UPDATE, 5 DELETE), 4 View ve 18 ileri düzey SELECT analiz sorgusu yorum satırlarıyla birlikte <code>TumKodlar.sql</code> dosyasında ve canlı uygulamanın SQL Sorgulama Panelinde yer almaktadır.</p>

  <table>
    <thead>
      <tr><th>SQL Tekniği</th><th>Min. İstenen</th><th>StokZeka Gerçekleşen</th><th>SQL Tekniği</th><th>Min. İstenen</th><th>StokZeka Gerçekleşen</th></tr>
    </thead>
    <tbody>
      <tr><td>INSERT / UPDATE / DELETE</td><td>5 / 5 / 5</td><td>6 / 6 / 5 (+API CRUD)</td><td>GROUP BY / HAVING</td><td>5 / 3</td><td>12 / 6</td></tr>
      <tr><td>WHERE / ORDER BY / DISTINCT</td><td>5 / 3 / 3</td><td>18 / 18 / 7</td><td>COUNT, SUM, AVG, MIN, MAX</td><td>Her biri 1</td><td>Tümü çoklu kullanım</td></tr>
      <tr><td>LIKE, BETWEEN, IN</td><td>5</td><td>9</td><td>Subquery / Correlated Subquery</td><td>5 / 2</td><td>9 / 3</td></tr>
      <tr><td>INNER / LEFT / 3+ Tablo JOIN</td><td>5 / 3 / 3</td><td>15 / 7 / 11</td><td>CASE WHEN / View</td><td>3 / 3</td><td>9 / 4 View</td></tr>
    </tbody>
  </table>

  <h2>18 İleri Düzey Analiz Sorgusu Özeti</h2>
  <table>
    <thead>
      <tr><th style="width:45px">Kod</th><th>Sorgu Adı ve İş Problemi Amacı</th><th style="width:170px">Kullanılan SQL Teknikleri</th></tr>
    </thead>
    <tbody>
      ${queryRows}
    </tbody>
  </table>

  <!-- ==================== 6. EKRAN GORUNTULERI ==================== -->
  <div class="page-break"></div>
  <h1>6. Web Uygulaması, Dashboard ve Görselleştirme Ekran Görüntüleri</h1>
  <p>Aşağıdaki tüm ekran görüntüleri canlı çalışan <code>StokZeka</code> web uygulamasından ve gerçek <code>StokZekaDB</code> veritabanından alınmıştır.</p>

  <div class="fig">
    <img src="${s1}" alt="Giriş Ekranı" style="max-height: 92mm;" />
    <div class="fig-cap">Şekil 1: Rol tabanlı giriş ekranı (Admin ve Analist için tek tık demo girişi).</div>
  </div>

  <div class="fig">
    <img src="${s2}" alt="Dashboard" style="max-height: 145mm;" />
    <div class="fig-cap">Şekil 2: Dinamik filtreli genel bakış paneli — 6 canlı KPI kartı, 6 farklı Chart.js grafiği ve kritik stok tablosu.</div>
  </div>

  <div class="page-break"></div>
  <div class="fig">
    <img src="${s3}" alt="SQL Sorgulama Paneli" style="max-height: 125mm;" />
    <div class="fig-cap">Şekil 3: 18 sorguluk SQL Sorgulama ve Raporlama Paneli — SQL kodu görüntüleme, parametre girişi, kayıt sayısı ve CSV indirme.</div>
  </div>

  <div class="fig">
    <img src="${s4}" alt="Ürün Yönetimi" style="max-height: 95mm;" />
    <div class="fig-cap">Şekil 4: Ürün &amp; Kategori Yönetimi (çok kriterli dinamik filtreleme ve Admin CRUD işlemleri).</div>
  </div>

  <div class="page-break"></div>
  <div class="fig">
    <img src="${s5}" alt="Depo ve Stok Hareketleri" style="max-height: 98mm;" />
    <div class="fig-cap">Şekil 5: 8 Bölgesel Depo doluluk takibi ve ACID Transaction destekli stok hareketi yönetimi.</div>
  </div>

  <div class="fig">
    <img src="${s6}" alt="API Senkronizasyonu ve İş Kuralları" style="max-height: 115mm;" />
    <div class="fig-cap">Şekil 6: Canlı açık REST API senkronizasyon logları (214 mükerrer engelleme kanıtı) ve 12 iş kuralı doğrulama tablosu.</div>
  </div>

  <!-- ==================== 7. TEST SENARYOLARI ==================== -->
  <div class="page-break"></div>
  <h1>7. Test Senaryoları ve Gerçekleşen Sonuçlar (12 Senaryo)</h1>
  <p>Tüm test senaryoları <code>Scripts/test_api_and_queries.mjs</code> otomatik doğrulama scripti ve canlı tarayıcı etkileşimi ile çalıştırılmıştır:</p>
  <table>
    <thead>
      <tr><th>No</th><th>Amaç</th><th>İşlem</th><th>Beklenen Sonuç</th><th>Gerçekleşen Sonuç</th><th>Durum</th></tr>
    </thead>
    <tbody>
      <tr><td>T01</td><td>DB bağlantısı</td><td><code>GET /api/health</code></td><td>HTTP 200, StokZekaDB</td><td>HTTP 200, DB=StokZekaDB</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T02</td><td>Kimlik doğrulama</td><td>Hatalı şifre + Admin/Analist girişi</td><td>Hatalı 401, doğru 200 JWT</td><td>401 / Admin 200 / Analist 200</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T03</td><td>Dinamik Dashboard</td><td><code>GET /api/dashboard/overview</code> + Marmara filtresi</td><td>6 KPI + 6 grafik dinamik</td><td>₺216,7M → Marmara ₺50,7M</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T04</td><td>18 SQL Analiz Sorgusu</td><td>Q01–Q18 tamamını çalıştır</td><td>18/18 hatasız sonuç</td><td>18/18 başarılı (54–271 ms)</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T05</td><td>Analist RBAC koruması</td><td>Analist token ile <code>POST /api/products</code></td><td>HTTP 403 engeli</td><td>HTTP 403 Yetkisiz işlem</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T06</td><td>Admin CRUD döngüsü</td><td>Yeni ürün INSERT → UPDATE → DELETE</td><td>201 → 200 → 200</td><td>UrunId=227 eklendi, güncellendi, silindi</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T07</td><td>Mükerrer SKU engeli</td><td>Mevcut SKU ile ürün ekleme</td><td>HTTP 409 UNIQUE ihlali</td><td>HTTP 409 Tekrarlanan kayıt engellendi</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T08</td><td>Negatif fiyat engeli</td><td>BirimFiyat = -250 ile ekleme</td><td>HTTP 400 iş kuralı hatası</td><td>HTTP 400 pozitif fiyat uyarısı</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T09</td><td>Negatif stok engeli</td><td>999.999 adet CIKIS hareketi</td><td>HTTP 400 yetersiz stok</td><td>HTTP 400 Negatif stok engellendi</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T10</td><td>Geçersiz tarih engeli</td><td>Teslim &lt; Sipariş tarihi siparişi</td><td>HTTP 400 tarih hatası</td><td>HTTP 400 Geçersiz tarih engellendi</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T11</td><td>Boş sonuç senaryosu</td><td>Olmayan kelime ile ürün arama</td><td>HTTP 200, 0 kayıt</td><td>HTTP 200, 0 kayıt (hatasız mesaj)</td><td><span class="ok">Başarılı</span></td></tr>
      <tr><td>T12</td><td>API mükerrer kontrolü</td><td><code>POST /api/sync/run</code> 2. çalıştırma</td><td>0 yeni, 214 mükerrer atlama</td><td>Eklenen=0, Engellenen=214</td><td><span class="ok">Başarılı</span></td></tr>
    </tbody>
  </table>

  <!-- ==================== 8. GOREV DAGILIMI, SONUC VE KAYNAKCA ==================== -->
  <h1>8. Görev Dağılımı, Sonuç ve Değerlendirme</h1>
  <table>
    <thead>
      <tr><th>Grup Üyesi</th><th>Sorumluluk Alanları</th></tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Yasin Efe Güvenç (241046015)</strong></td>
        <td>İhtiyaç analizi, 14 tabloluk 3NF veritabanı ve ER diyagramı tasarımı, kısıtlamalar, 4 View, 18 ileri düzey SQL sorgusu, <code>TumKodlar.sql</code> ve <code>Database.bak</code> yedeği</td>
      </tr>
      <tr>
        <td><strong>Kayra Oruçoğlu (241046007)</strong></td>
        <td>Açık REST API ETL scriptleri (DummyJSON &amp; FakeStore), Express.js REST API, JWT rol yönetimi, React kurumsal BI arayüzü, 6 Chart.js grafiği, test senaryoları ve raporlama</td>
      </tr>
    </tbody>
  </table>
  <p>
    <strong>Sonuç ve Değerlendirme:</strong> StokZeka platformu ile ilişkisel veritabanı tasarım ilkeleri (3NF, 1:1/1:N/M:N kardinaliteler, referans ve alan bütünlüğü), açık veri entegrasyonu ve ileri düzey T-SQL analitiği tek bir çalışan web ürününde birleştirilmiştir. Tüm gereksinimler canlı veritabanı ve otomatik testlerle doğrulanmıştır.
  </p>

  <h1>9. GitHub Repository ve Kaynakça</h1>
  <ul>
    <li><strong>GitHub Repository:</strong> <code>https://github.com/yasinefe2834-lab/veritabani_final</code></li>
    <li><strong>Microsoft SQL Server T-SQL Dokümantasyonu:</strong> https://learn.microsoft.com/en-us/sql/t-sql/</li>
    <li><strong>DummyJSON Açık Ürün REST API:</strong> https://dummyjson.com/docs/products</li>
    <li><strong>FakeStore Açık E-Ticaret REST API:</strong> https://fakestoreapi.com/docs</li>
    <li><strong>Chart.js &amp; React Dokümantasyonu:</strong> https://www.chartjs.org/docs/latest/ | https://react.dev/</li>
  </ul>
</body>
</html>`;
}

async function main() {
  const erHtmlPath = path.join(ROOT, 'Scripts', 'er_diagram.html');
  const repHtmlPath = path.join(ROOT, 'Scripts', 'report_template.html');

  fs.writeFileSync(erHtmlPath, buildErHtml(), 'utf8');
  fs.writeFileSync(repHtmlPath, buildReportHtml(), 'utf8');

  renderPdf(erHtmlPath, path.join(ROOT, 'ER_Diagram.pdf'));
  renderPdf(repHtmlPath, path.join(ROOT, 'Project_Report.pdf'));
}

main().catch((err) => {
  console.error('Dokuman uretim hatasi:', err);
  process.exit(1);
});

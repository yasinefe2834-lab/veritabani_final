# StokZeka — Akıllı Stok, Depo ve E-Ticaret Analiz Platformu

> **Veritabanı Yönetim Sistemleri Dersi — Dönem Projesi**  
> Microsoft SQL Server (3NF, 14 Tablo, 4 View, 18 İleri Düzey SQL Sorgusu) + Node.js (Express) + React (Vite) + Chart.js

---

## 1. Proje Bilgileri ve Grup Üyeleri

| Alan | Bilgi |
|---|---|
| **Proje Adı** | StokZeka: Akıllı Stok, Depo ve E-Ticaret Analiz Platformu |
| **Grup Üyesi 1** | Yasin Efe Güvenç — `241046015` |
| **Grup Üyesi 2** | Kayra Oruçoğlu — `241046007` |
| **Üniversite / Bölüm** | İstanbul Gedik Üniversitesi — Yazılım Mühendisliği |
| **Ders / Öğretim Elemanı** | Veritabanı Yönetim Sistemleri — Burcu Bektaş Güneş |
| **GitHub Repository** | `https://github.com/yasinefe2834-lab/veritabani_final` |

---

## 2. Projenin Amacı ve Kapsamı

**StokZeka**, çok depolu ve çok kanallı e-ticaret işletmelerinde ürün kataloğu, stok hareketleri, kritik stok eşikleri, tedarikçi performansı, müşteri profilleri ve sipariş-fatura süreçlerini tek bir ilişkisel veritabanı ve web tabanlı İş Zekâsı (BI) panelinde yöneten tam entegre bir uygulamadır.

### Öne Çıkan Özellikler
- **14 İlişkili Tablo (3NF):** Bire bir (`Musteriler ↔ MusteriProfilleri`, `Siparisler ↔ Faturalar`), bire çok (`1:N`) ve çoka çok (`UrunTedarikcileri`, `DepoStoklari`, `SiparisDetaylari`) ilişkiler, `PK/FK/NOT NULL/UNIQUE/CHECK/DEFAULT` kısıtları.
- **Açık REST API ETL ve Veri Temizleme:** DummyJSON ve FakeStore açık API'lerinden otomatik ürün çekimi, Türkçe kategori normalizasyonu, mükerrer kayıt engelleme ve **6.276+ gerçekçi kayıt**.
- **6 Dinamik KPI + 6 Farklı Grafik Türü:** Çizgi (Zaman Serisi), Çubuk, Halka (Doughnut), Yatay Karşılaştırmalı Çubuk, Dağılım (Scatter) ve Yığılmış Çubuk (Stacked Bar) — tümü canlı SQL sonuçlarından ve çoklu dinamik filtrelerden beslenir.
- **Güvenli SQL Sorgulama ve Raporlama Paneli:** 18 ileri düzey parametreli T-SQL sorgusu (Subquery, Correlated Subquery, LEFT JOIN, 3+ Tablo JOIN, Self-JOIN, CASE WHEN, GROUP BY/HAVING, Window LAG/ROW_NUMBER, 4 View); her sorgu için SQL kodu görüntüleme, dinamik parametre girişi, kayıt sayısı, çalışma süresi ve CSV dışa aktarma. Kontrolsüz serbest SQL yürütmesi kapalıdır.
- **Rol Tabanlı Erişim (RBAC):** **Admin** (tam CRUD + ACID stok/sipariş işlemleri + API senkronizasyonu) ve **Analist** (salt-okunur Dashboard, filtreleme ve 18 analiz sorgusu) rolleri + sunum için tek tık demo girişi.

---

## 3. Kullanılan Teknolojiler

- **Veritabanı:** Microsoft SQL Server (`StokZekaDB`)
- **Backend:** Node.js 24, Express.js, `mssql`, JWT (`jsonwebtoken`), `bcryptjs`
- **Frontend:** React 18, Vite 6, Chart.js 4 (`react-chartjs-2`), Lucide React
- **Veri Toplama (ETL):** Node.js Native Fetch ETL Scripti (`Scripts/fetch_and_load_data.mjs`)

---

## 4. Veri Kaynakları

| Kaynak | Bağlantı | Açıklama |
|---|---|---|
| **DummyJSON Products API** | https://dummyjson.com/products?limit=194 | 194 gerçek ürün, kategori, marka ve fiyat verisi (ham çıktı: `Data/raw_dummyjson_products.json`) |
| **FakeStore API** | https://fakestoreapi.com/products | 20 gerçek e-ticaret ürünü (ham çıktı: `Data/raw_fakestore_products.json`) |
| **Temizlenmiş Veri Setleri** | `Data/clean_products.csv`, `Data/clean_orders.csv`, `Data/clean_stock_movements.csv` | ETL ön işleme, temizleme ve Türkçe kategori normalizasyonu sonrası çıktılar |

---

## 5. Proje Klasör Yapısı

```text
veritabani_final/
├── README.md                     # Kurulum, kullanım ve proje dokümantasyonu
├── Project_Report.pdf            # Kapsamlı dönem projesi raporu (ekran görüntülü)
├── ER_Diagram.pdf                # 14 tabloluk 3NF Varlık-İlişki (ER) diyagramı
├── TumKodlar.sql                 # DDL, kısıtlamalar, 4 View, CRUD ve 18 analiz sorgusu
├── Database.bak                  # SQL Server tam veritabanı yedeği
├── Data/                         # Ham API JSON ve temizlenmiş CSV veri setleri
├── Scripts/                      # Şema, ETL yükleyici, test ve PDF rapor scriptleri
├── docs/screenshots/             # Canlı uygulamadan alınan ekran görüntüleri
└── SourceCode/
    ├── backend/                  # Express.js API ve parametreli T-SQL katmanı
    └── frontend/                 # React + Vite + Chart.js kurumsal BI arayüzü
```

---

## 6. Kurulum ve Çalıştırma

### Ön Koşullar
- Microsoft SQL Server (2019 / 2022 / 2025) ve `sqlcmd`
- Node.js 20+ (önerilen: Node.js 24)

### Adım 1: Veritabanını Kurun (2 Seçenek)
**Seçenek A — Sıfırdan Şema + Açık API ETL ile Kurulum (Önerilen):**
```powershell
sqlcmd -S localhost -E -C -I -f 65001 -i "Scripts\schema.sql"
node Scripts/fetch_and_load_data.mjs
```

**Seçenek B — Hazır `Database.bak` Yedeğinden Geri Yükleme:**
SQL Server Management Studio (SSMS) üzerinden `Database.bak` dosyasını `StokZekaDB` adıyla geri yükleyin.

### Adım 2: Backend API'yi Başlatın
> İsteğe bağlı: `SourceCode/backend/.env.example` dosyasını `.env` olarak kopyalayıp kendi SQL Server bağlantı ayarlarınızı (`windows` veya `sql` kimlik doğrulama) düzenleyebilirsiniz. Varsayılan olarak yerel Windows kimlik doğrulaması (`localhost / StokZekaDB`) kullanılır.

```powershell
cd SourceCode\backend
npm install
npm start
# API http://localhost:5000 adresinde çalışır
```

### Adım 3: Frontend Uygulamasını Başlatın
```powershell
cd SourceCode\frontend
npm install
npm run dev
# Web uygulaması http://localhost:5173 adresinde açılır
```

### Demo Giriş Hesapları
- **Admin (Tam Yetki):** `admin@stokzeka.com` / `Admin123!`
- **Analist (Salt Okunur):** `analist@stokzeka.com` / `Analist123!`

### Otomatik 12 Test Senaryosu ve 18 SQL Sorgusunu Doğrulama
```powershell
node Scripts/test_api_and_queries.mjs
```

### Grup Bilgilerini Güncelleyip PDF Raporu Yeniden Üretme
`Scripts/generate_docs.mjs` içindeki grup üyesi/üniversite/GitHub alanlarını kendi bilgilerinizle güncelledikten sonra:
```powershell
node Scripts/generate_docs.mjs
```

---

## 7. Uygulama Ekran Görüntüleri

### Genel Bakış (Dashboard) — 6 Dinamik KPI ve 6 Grafik
![Dashboard](docs/screenshots/02_dashboard.png)

### SQL Sorgulama ve Raporlama Paneli (18 İleri Düzey Sorgu)
![SQL Panel](docs/screenshots/03_sql_panel.png)

### Ürün & Kategori Yönetimi (CRUD ve Çoklu Filtreleme)
![Ürün Yönetimi](docs/screenshots/04_products_crud.png)

### API Senkronizasyonu ve 12 İş Kuralı Canlı Doğrulaması
![API Senkronizasyonu ve İş Kuralları](docs/screenshots/06_sync_and_rules.png)

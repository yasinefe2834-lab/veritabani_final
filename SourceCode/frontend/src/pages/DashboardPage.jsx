import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line, Bar, Doughnut, Scatter } from 'react-chartjs-2';
import {
  TrendingUp,
  ShoppingCart,
  Package,
  AlertTriangle,
  Users,
  Wallet,
  Filter,
  RotateCcw
} from 'lucide-react';
import { apiFetch, formatTL, formatNumber } from '../api.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const INITIAL_FILTERS = {
  startDate: '2024-06-01',
  endDate: '2026-12-31',
  year: '',
  categoryId: '',
  region: '',
  status: ''
};

export default function DashboardPage() {
  const [filterOptions, setFilterOptions] = useState({ kategoriler: [], bolgeler: [], yillar: [], durumlar: [] });
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadOverview(activeFilters) {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) qs.set(k, v);
      });
      const res = await apiFetch(`/dashboard/overview?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    apiFetch('/dashboard/filters')
      .then((res) => setFilterOptions(res))
      .catch(() => {});
    loadOverview(INITIAL_FILTERS);
  }, []);

  function handleApply(e) {
    e.preventDefault();
    loadOverview(filters);
  }

  function handleReset() {
    setFilters(INITIAL_FILTERS);
    loadOverview(INITIAL_FILTERS);
  }

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};

  // 1) Aylik Ciro Trendi (Cizgi Grafik)
  const monthlyChartData = {
    labels: (charts.monthlyTrend || []).map((r) => r.Donem),
    datasets: [
      {
        label: 'Aylık Ciro (₺)',
        data: (charts.monthlyTrend || []).map((r) => Number(r.Ciro)),
        borderColor: '#1d4ed8',
        backgroundColor: 'rgba(29, 78, 216, 0.10)',
        fill: true,
        tension: 0.3,
        pointRadius: 3
      }
    ]
  };

  // 2) Kategori Bazli Ciro (Cubuk Grafik)
  const categoryChartData = {
    labels: (charts.categorySales || []).map((r) => r.KategoriAdi),
    datasets: [
      {
        label: 'Kategori Cirosu (₺)',
        data: (charts.categorySales || []).map((r) => Number(r.Ciro)),
        backgroundColor: '#2563eb',
        borderRadius: 5
      }
    ]
  };

  // 3) Musteri Segmenti Ciro Dagilimi (Halka Grafik)
  const segmentChartData = {
    labels: (charts.segmentSales || []).map((r) => r.Segment),
    datasets: [
      {
        data: (charts.segmentSales || []).map((r) => Number(r.Ciro)),
        backgroundColor: ['#1d4ed8', '#059669', '#d97706'],
        borderColor: '#ffffff',
        borderWidth: 2
      }
    ]
  };

  // 4) Bolgesel Ciro ve Tahmini Kar Karsilastirmasi (Yatay Cubuk)
  const regionChartData = {
    labels: (charts.regionPerformance || []).map((r) => r.Bolge),
    datasets: [
      {
        label: 'Toplam Ciro (₺)',
        data: (charts.regionPerformance || []).map((r) => Number(r.Ciro)),
        backgroundColor: '#1d4ed8',
        borderRadius: 4
      },
      {
        label: 'Tahmini Kâr (₺)',
        data: (charts.regionPerformance || []).map((r) => Number(r.Kar)),
        backgroundColor: '#10b981',
        borderRadius: 4
      }
    ]
  };

  // 5) Birim Fiyat vs Satis Adedi (Scatter Dagilim)
  const scatterChartData = {
    datasets: [
      {
        label: 'Ürünler (Fiyat ₺ vs Satış Adedi)',
        data: (charts.priceVsQuantity || []).map((r) => ({
          x: Number(r.BirimFiyat),
          y: Number(r.SatisAdedi),
          label: r.UrunAdi
        })),
        backgroundColor: 'rgba(79, 70, 229, 0.72)',
        pointRadius: 5
      }
    ]
  };

  // 6) Depo Bazli Stok Hareketleri (Yigilmis Cubuk)
  const warehouseChartData = {
    labels: (charts.warehouseMovements || []).map((r) => `${r.DepoKodu} (${r.Sehir})`),
    datasets: [
      {
        label: 'Giriş (Adet)',
        data: (charts.warehouseMovements || []).map((r) => Number(r.GirisMiktar)),
        backgroundColor: '#059669'
      },
      {
        label: 'Çıkış (Adet)',
        data: (charts.warehouseMovements || []).map((r) => Number(r.CikisMiktar)),
        backgroundColor: '#2563eb'
      },
      {
        label: 'İade (Adet)',
        data: (charts.warehouseMovements || []).map((r) => Number(r.IadeMiktar)),
        backgroundColor: '#f59e0b'
      }
    ]
  };

  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11.5 } } } }
  };

  return (
    <div>
      {/* Dinamik Filtreleme Cubugu */}
      <div className="card">
        <form className="filter-bar" onSubmit={handleApply}>
          <div className="field">
            <label>Başlangıç Tarihi</label>
            <input
              type="date"
              className="input"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Bitiş Tarihi</label>
            <input
              type="date"
              className="input"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
            />
          </div>
          <div className="field" style={{ minWidth: 110 }}>
            <label>Yıl</label>
            <select
              className="select"
              value={filters.year}
              onChange={(e) => setFilters({ ...filters, year: e.target.value })}
            >
              <option value="">Tümü</option>
              {filterOptions.yillar.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 180 }}>
            <label>Kategori</label>
            <select
              className="select"
              value={filters.categoryId}
              onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
            >
              <option value="">Tüm Kategoriler</option>
              {filterOptions.kategoriler.map((c) => (
                <option key={c.KategoriId} value={c.KategoriId}>{c.KategoriAdi}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 150 }}>
            <label>Bölge</label>
            <select
              className="select"
              value={filters.region}
              onChange={(e) => setFilters({ ...filters, region: e.target.value })}
            >
              <option value="">Tüm Bölgeler</option>
              {filterOptions.bolgeler.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 140 }}>
            <label>Sipariş Durumu</label>
            <select
              className="select"
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            >
              <option value="">Aktif (İptal Hariç)</option>
              {filterOptions.durumlar.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Filter size={15} />
            Uygula
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleReset} disabled={loading}>
            <RotateCcw size={15} />
            Sıfırla
          </button>
        </form>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* 6 Dinamik KPI Karti */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Toplam Ciro</span>
            <TrendingUp size={16} color="#1d4ed8" />
          </div>
          <div className="kpi-value">{formatTL(kpis.toplamCiro)}</div>
          <div className="kpi-sub">Tahmini Kâr: {formatTL(kpis.toplamKar)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Toplam Sipariş</span>
            <ShoppingCart size={16} color="#059669" />
          </div>
          <div className="kpi-value">{formatNumber(kpis.toplamSiparis)}</div>
          <div className="kpi-sub">Satılan Adet: {formatNumber(kpis.satilanAdet)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Ortalama Sepet</span>
            <Wallet size={16} color="#4f46e5" />
          </div>
          <div className="kpi-value">{formatTL(kpis.ortalamaSepet)}</div>
          <div className="kpi-sub">Sipariş başı net gelir</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Aktif Ürünler</span>
            <Package size={16} color="#0284c7" />
          </div>
          <div className="kpi-value">{formatNumber(kpis.aktifUrunSayisi)}</div>
          <div className="kpi-sub">3 veri kaynağından birleşik</div>
        </div>

        <div className="kpi-card kpi-danger">
          <div className="kpi-top">
            <span>Kritik Stok Uyarısı</span>
            <AlertTriangle size={16} color="#dc2626" />
          </div>
          <div className="kpi-value">{formatNumber(kpis.kritikStokSayisi)}</div>
          <div className="kpi-sub">Eşik altı veya tükenmiş ürün</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Kayıtlı Müşteri</span>
            <Users size={16} color="#d97706" />
          </div>
          <div className="kpi-value">{formatNumber(kpis.toplamMusteri)}</div>
          <div className="kpi-sub">1:1 profil destekli müşteri</div>
        </div>
      </div>

      {/* 6 Farkli Grafik Gridi */}
      <div className="charts-grid">
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <div className="card-title">1. Aylık Ciro Trendi (Zaman Serisi)</div>
              <div className="card-subtitle">SQL GROUP BY FORMAT(SiparisTarihi, 'yyyy-MM')</div>
            </div>
          </div>
          <div className="chart-box">
            <Line data={monthlyChartData} options={baseOptions} />
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <div className="card-title">2. Kategori Bazlı En Yüksek Gelirler</div>
              <div className="card-subtitle">İlk 10 kategori net satış geliri (Çubuk Grafik)</div>
            </div>
          </div>
          <div className="chart-box">
            <Bar data={categoryChartData} options={baseOptions} />
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <div className="card-title">3. Müşteri Segmentlerine Göre Ciro Payı</div>
              <div className="card-subtitle">Bireysel, Kurumsal ve VIP dağılımı (Halka Grafik)</div>
            </div>
          </div>
          <div className="chart-box">
            <Doughnut data={segmentChartData} options={baseOptions} />
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <div className="card-title">4. Bölgesel Ciro ve Tahmini Kâr Karşılaştırması</div>
              <div className="card-subtitle">7 coğrafi bölge depo satış performansı (Yatay Çubuk)</div>
            </div>
          </div>
          <div className="chart-box">
            <Bar data={regionChartData} options={{ ...baseOptions, indexAxis: 'y' }} />
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <div className="card-title">5. Birim Fiyat vs. Satış Adedi Dağılımı</div>
              <div className="card-subtitle">Ürün fiyat segmenti ve talep ilişkisi (Dağılım / Scatter)</div>
            </div>
          </div>
          <div className="chart-box">
            <Scatter
              data={scatterChartData}
              options={{
                ...baseOptions,
                scales: {
                  x: { title: { display: true, text: 'Birim Fiyat (₺)' } },
                  y: { title: { display: true, text: 'Toplam Satış Adedi' } }
                }
              }}
            />
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <div className="card-title">6. Depo Bazlı Stok Hareket Yoğunluğu</div>
              <div className="card-subtitle">Giriş, Çıkış ve İade dağılımı (Yığılmış Çubuk)</div>
            </div>
          </div>
          <div className="chart-box">
            <Bar
              data={warehouseChartData}
              options={{
                ...baseOptions,
                scales: { x: { stacked: true }, y: { stacked: true } }
              }}
            />
          </div>
        </div>
      </div>

      {/* Kritik Stok Uyari Tablosu */}
      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Acil Müdahale Gerektiren Kritik Stok Ürünleri</div>
            <div className="card-subtitle">vw_UrunStokOzet görünümünden anlık çekilen en düşük stoklu ilk 8 ürün</div>
          </div>
          <span className="badge badge-red">{data?.criticalProducts?.length || 0} Acil Uyarı</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Ürün Adı</th>
                <th>Kategori</th>
                <th>Mevcut Stok</th>
                <th>Kritik Eşik</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {(data?.criticalProducts || []).map((item) => (
                <tr key={item.SKU}>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{item.SKU}</td>
                  <td style={{ fontWeight: 500 }}>{item.UrunAdi}</td>
                  <td>{item.KategoriAdi}</td>
                  <td style={{ fontWeight: 700, color: '#dc2626' }}>{item.ToplamStok}</td>
                  <td>{item.KritikStokSeviyesi}</td>
                  <td>
                    <span className={`badge ${item.StokDurumu === 'Tukendi' ? 'badge-red' : 'badge-amber'}`}>
                      {item.StokDurumu === 'Tukendi' ? 'Tükendi' : 'Kritik Seviye'}
                    </span>
                  </td>
                </tr>
              ))}
              {(!data?.criticalProducts || data.criticalProducts.length === 0) && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: 20 }}>
                    Seçili filtrede kritik stok seviyesinde ürün bulunmuyor.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

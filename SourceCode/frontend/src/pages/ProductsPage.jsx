import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, X } from 'lucide-react';
import { apiFetch, formatTL } from '../api.js';

const EMPTY_PROD = {
  sku: '',
  urunAdi: '',
  kategoriId: '',
  marka: '',
  birimFiyat: '',
  maliyetFiyat: '',
  kritikStokSeviyesi: 15
};

export default function ProductsPage({ isAdmin }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({ q: '', categoryId: '', stockStatus: '', source: '', minPrice: '', maxPrice: '' });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_PROD);
  const [newCatName, setNewCatName] = useState('');

  async function loadAll(f = filters) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      Object.entries(f).forEach(([k, v]) => {
        if (v !== '' && v !== null) qs.set(k, v);
      });
      const [pRes, cRes] = await Promise.all([
        apiFetch(`/products?${qs.toString()}`),
        apiFetch('/categories')
      ]);
      setProducts(pRes.items || []);
      setCategories(cRes.items || []);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_PROD, kategoriId: categories[0]?.KategoriId || '' });
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditingId(item.UrunId);
    setForm({
      sku: item.SKU,
      urunAdi: item.UrunAdi,
      kategoriId: item.KategoriId,
      marka: item.Marka,
      birimFiyat: item.BirimFiyat,
      maliyetFiyat: item.MaliyetFiyat,
      kritikStokSeviyesi: item.KritikStokSeviyesi
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    try {
      if (editingId) {
        const res = await apiFetch(`/products/${editingId}`, { method: 'PUT', body: form });
        setMessage({ type: 'success', text: res.message });
      } else {
        const res = await apiFetch('/products', { method: 'POST', body: form });
        setMessage({ type: 'success', text: res.message });
      }
      setModalOpen(false);
      loadAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`"${item.UrunAdi}" ürününü silmek istediğinize emin misiniz?`)) return;
    setMessage({ type: '', text: '' });
    try {
      const res = await apiFetch(`/products/${item.UrunId}`, { method: 'DELETE' });
      setMessage({ type: 'success', text: res.message });
      loadAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleAddCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      const res = await apiFetch('/categories', { method: 'POST', body: { kategoriAdi: newCatName } });
      setMessage({ type: 'success', text: res.message });
      setNewCatName('');
      loadAll();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  function badgeClass(status) {
    if (status === 'Tukendi') return 'badge-red';
    if (status === 'Kritik') return 'badge-amber';
    if (status === 'Dikkat') return 'badge-blue';
    return 'badge-green';
  }

  return (
    <div>
      {!isAdmin && (
        <div className="alert alert-info">
          Analist rolü ile görüntülüyorsunuz. Ürün ekleme, güncelleme ve silme işlemleri yalnızca Admin rolüne açıktır.
        </div>
      )}
      {message.text && (
        <div className={`alert ${message.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <span>{message.text}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setMessage({ type: '', text: '' })}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* Filtreleme ve Hizli Kategori Ekleme */}
      <div className="card">
        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            loadAll(filters);
          }}
        >
          <div className="field" style={{ minWidth: 200 }}>
            <label>Ürün / SKU / Marka Ara</label>
            <input
              className="input"
              placeholder="Anahtar kelime..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Kategori</label>
            <select
              className="select"
              value={filters.categoryId}
              onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
            >
              <option value="">Tümü</option>
              {categories.map((c) => (
                <option key={c.KategoriId} value={c.KategoriId}>{c.KategoriAdi}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Stok Durumu</label>
            <select
              className="select"
              value={filters.stockStatus}
              onChange={(e) => setFilters({ ...filters, stockStatus: e.target.value })}
            >
              <option value="">Tümü</option>
              <option value="Tukendi">Tükendi</option>
              <option value="Kritik">Kritik</option>
              <option value="Dikkat">Dikkat</option>
              <option value="Yeterli">Yeterli</option>
            </select>
          </div>
          <div className="field">
            <label>Veri Kaynağı</label>
            <select
              className="select"
              value={filters.source}
              onChange={(e) => setFilters({ ...filters, source: e.target.value })}
            >
              <option value="">Tümü</option>
              <option value="DummyJSON">DummyJSON</option>
              <option value="FakeStore">FakeStore</option>
              <option value="Manuel">Manuel</option>
            </select>
          </div>
          <div className="field" style={{ minWidth: 100 }}>
            <label>Min Fiyat</label>
            <input
              type="number"
              className="input"
              value={filters.minPrice}
              onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })}
            />
          </div>
          <div className="field" style={{ minWidth: 100 }}>
            <label>Max Fiyat</label>
            <input
              type="number"
              className="input"
              value={filters.maxPrice}
              onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            <Search size={15} /> Filtrele
          </button>
          {isAdmin && (
            <button type="button" className="btn btn-success" onClick={openCreate} style={{ marginLeft: 'auto' }}>
              <Plus size={15} /> Yeni Ürün Ekle
            </button>
          )}
        </form>
      </div>

      {/* Urun Tablosu */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Ürün Kataloğu ve Stok Durumu</div>
            <div className="card-subtitle">Toplam {products.length} ürün listeleniyor</div>
          </div>
          {isAdmin && (
            <form onSubmit={handleAddCategory} style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                placeholder="Hızlı yeni kategori adı..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                style={{ width: 200 }}
              />
              <button type="submit" className="btn btn-secondary btn-sm">Kategori Ekle</button>
            </form>
          )}
        </div>

        <div className="table-wrap" style={{ maxHeight: 500, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Ürün Adı</th>
                <th>Kategori</th>
                <th>Marka</th>
                <th>Birim Fiyat</th>
                <th>Maliyet</th>
                <th>Toplam Stok</th>
                <th>Durum</th>
                <th>Kaynak</th>
                {isAdmin && <th>İşlem</th>}
              </tr>
            </thead>
            <tbody>
              {!loading && products.map((p) => (
                <tr key={p.UrunId}>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{p.SKU}</td>
                  <td style={{ fontWeight: 500 }}>{p.UrunAdi}</td>
                  <td>{p.KategoriAdi}</td>
                  <td>{p.Marka}</td>
                  <td style={{ fontWeight: 600 }}>{formatTL(p.BirimFiyat)}</td>
                  <td>{formatTL(p.MaliyetFiyat)}</td>
                  <td>
                    <strong>{p.ToplamStok}</strong>{' '}
                    <span style={{ fontSize: 11, color: '#64748b' }}>(Eşik: {p.KritikStokSeviyesi})</span>
                  </td>
                  <td><span className={`badge ${badgeClass(p.StokDurumu)}`}>{p.StokDurumu}</span></td>
                  <td><span className="badge badge-slate">{p.VeriKaynagi}</span></td>
                  {isAdmin && (
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}>
                          <Pencil size={13} />
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(p)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && products.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Arama kriterlerine uygun ürün bulunamadı.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Urun Ekleme / Guncelleme Modali */}
      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="card-header">
              <div className="card-title">{editingId ? 'Ürün Bilgilerini Güncelle' : 'Yeni Ürün Ekle'}</div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid-2">
                <div className="field">
                  <label>SKU (Benzersiz Kod)*</label>
                  <input className="input" required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
                </div>
                <div className="field">
                  <label>Kategori*</label>
                  <select className="select" required value={form.kategoriId} onChange={(e) => setForm({ ...form, kategoriId: e.target.value })}>
                    {categories.map((c) => (
                      <option key={c.KategoriId} value={c.KategoriId}>{c.KategoriAdi}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Ürün Adı*</label>
                <input className="input" required value={form.urunAdi} onChange={(e) => setForm({ ...form, urunAdi: e.target.value })} />
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label>Marka</label>
                  <input className="input" value={form.marka} onChange={(e) => setForm({ ...form, marka: e.target.value })} />
                </div>
                <div className="field">
                  <label>Kritik Stok Seviyesi*</label>
                  <input type="number" className="input" required value={form.kritikStokSeviyesi} onChange={(e) => setForm({ ...form, kritikStokSeviyesi: e.target.value })} />
                </div>
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label>Birim Satış Fiyatı (₺)*</label>
                  <input type="number" step="0.01" className="input" required value={form.birimFiyat} onChange={(e) => setForm({ ...form, birimFiyat: e.target.value })} />
                </div>
                <div className="field">
                  <label>Maliyet Fiyatı (₺)*</label>
                  <input type="number" step="0.01" className="input" required value={form.maliyetFiyat} onChange={(e) => setForm({ ...form, maliyetFiyat: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>İptal</button>
                <button type="submit" className="btn btn-primary">{editingId ? 'Güncelle' : 'Kaydet'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

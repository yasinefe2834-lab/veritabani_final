import React, { useEffect, useState } from 'react';
import { ArrowDownUp, Warehouse, PlusCircle } from 'lucide-react';
import { apiFetch, formatNumber } from '../api.js';

export default function StockPage({ isAdmin }) {
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [filterDepo, setFilterDepo] = useState('');
  const [filterTur, setFilterTur] = useState('');
  const [form, setForm] = useState({ depoId: '', urunId: '', hareketTuru: 'GIRIS', miktar: 10, aciklama: '' });
  const [msg, setMsg] = useState({ type: '', text: '' });

  async function loadData(depoId = filterDepo, tur = filterTur) {
    try {
      const qs = new URLSearchParams();
      if (depoId) qs.set('depoId', depoId);
      if (tur) qs.set('tur', tur);
      const [wRes, pRes, mRes] = await Promise.all([
        apiFetch('/warehouses'),
        apiFetch('/products'),
        apiFetch(`/stock-movements?${qs.toString()}`)
      ]);
      setWarehouses(wRes.items || []);
      setProducts(pRes.items || []);
      setMovements(mRes.items || []);
      setForm((prev) => ({
        ...prev,
        depoId: prev.depoId || wRes.items?.[0]?.DepoId || '',
        urunId: prev.urunId || pRes.items?.[0]?.UrunId || ''
      }));
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/stock-movements', { method: 'POST', body: form });
      setMsg({ type: 'success', text: res.message });
      setForm((prev) => ({ ...prev, aciklama: '' }));
      loadData();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  function moveBadge(tur) {
    if (tur === 'GIRIS') return 'badge-green';
    if (tur === 'CIKIS') return 'badge-blue';
    if (tur === 'IADE') return 'badge-amber';
    return 'badge-slate';
  }

  return (
    <div>
      {msg.text && (
        <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-success'}`}>{msg.text}</div>
      )}

      {/* 8 Bolgesel Depo Doluluk Kartlari */}
      <div className="warehouse-grid">
        {warehouses.map((w) => {
          const pct = Math.min(100, Math.round((Number(w.ToplamStok) / Number(w.Kapasite || 1)) * 100));
          return (
            <div className="card" key={w.DepoId} style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="badge badge-blue">{w.DepoKodu}</span>
                <Warehouse size={16} color="#64748b" />
              </div>
              <div style={{ fontWeight: 600, marginTop: 8 }}>{w.DepoAdi}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{w.Sehir} — {w.Bolge}</div>
              <div style={{ marginTop: 10, fontSize: 12.5 }}>
                <strong>{formatNumber(w.ToplamStok)}</strong> / {formatNumber(w.Kapasite)} adet ({pct}%)
              </div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${pct}%`, background: pct > 80 ? '#dc2626' : '#1d4ed8' }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Admin Icin Yeni Stok Hareketi Formu (Negatif Stok Korumali) */}
      {isAdmin && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Yeni Depo Stok Hareketi Oluştur</div>
              <div className="card-subtitle">
                ACID Transaction ile DepoStoklari ve StokHareketleri eşzamanlı güncellenir; mevcut stoktan fazla çıkış engellenir.
              </div>
            </div>
          </div>
          <form className="filter-bar" onSubmit={handleSubmit}>
            <div className="field" style={{ minWidth: 190 }}>
              <label>Depo</label>
              <select className="select" value={form.depoId} onChange={(e) => setForm({ ...form, depoId: e.target.value })}>
                {warehouses.map((w) => (
                  <option key={w.DepoId} value={w.DepoId}>{w.DepoKodu} - {w.Sehir}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ minWidth: 230 }}>
              <label>Ürün</label>
              <select className="select" value={form.urunId} onChange={(e) => setForm({ ...form, urunId: e.target.value })}>
                {products.slice(0, 120).map((p) => (
                  <option key={p.UrunId} value={p.UrunId}>{p.SKU} - {p.UrunAdi}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Hareket Türü</label>
              <select className="select" value={form.hareketTuru} onChange={(e) => setForm({ ...form, hareketTuru: e.target.value })}>
                <option value="GIRIS">GIRIS (Mal Kabul)</option>
                <option value="CIKIS">CIKIS (Sevkiyat)</option>
                <option value="IADE">IADE (Müşteri İadesi)</option>
                <option value="SAYIM_DUZELTME">SAYIM_DUZELTME</option>
              </select>
            </div>
            <div className="field" style={{ minWidth: 95 }}>
              <label>Miktar</label>
              <input
                type="number"
                className="input"
                min="1"
                required
                value={form.miktar}
                onChange={(e) => setForm({ ...form, miktar: e.target.value })}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 180 }}>
              <label>Açıklama</label>
              <input
                className="input"
                placeholder="Örn: Tedarikçi sevkiyatı..."
                value={form.aciklama}
                onChange={(e) => setForm({ ...form, aciklama: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <PlusCircle size={15} /> Hareketi Kaydet
            </button>
          </form>
        </div>
      )}

      {/* Stok Hareket Gecmisi Tablosu */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Son Depo Stok Hareketleri</div>
            <div className="card-subtitle">Depo ve hareket türüne göre dinamik filtrelenebilir</div>
          </div>
          <div className="filter-bar">
            <select
              className="select"
              value={filterDepo}
              onChange={(e) => {
                setFilterDepo(e.target.value);
                loadData(e.target.value, filterTur);
              }}
            >
              <option value="">Tüm Depolar</option>
              {warehouses.map((w) => (
                <option key={w.DepoId} value={w.DepoId}>{w.DepoKodu}</option>
              ))}
            </select>
            <select
              className="select"
              value={filterTur}
              onChange={(e) => {
                setFilterTur(e.target.value);
                loadData(filterDepo, e.target.value);
              }}
            >
              <option value="">Tüm Türler</option>
              <option value="GIRIS">GIRIS</option>
              <option value="CIKIS">CIKIS</option>
              <option value="IADE">IADE</option>
              <option value="SAYIM_DUZELTME">SAYIM_DUZELTME</option>
            </select>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Depo</th>
                <th>SKU</th>
                <th>Ürün Adı</th>
                <th>Tür</th>
                <th>Miktar</th>
                <th>Açıklama</th>
                <th>İşlem Yapan</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.HareketId}>
                  <td style={{ whiteSpace: 'nowrap' }}>{String(m.HareketTarihi).replace('T', ' ').slice(0, 16)}</td>
                  <td><span className="badge badge-slate">{m.DepoKodu}</span></td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{m.SKU}</td>
                  <td>{m.UrunAdi}</td>
                  <td><span className={`badge ${moveBadge(m.HareketTuru)}`}>{m.HareketTuru}</span></td>
                  <td style={{ fontWeight: 700 }}>{m.Miktar}</td>
                  <td>{m.Aciklama}</td>
                  <td>{m.IslemYapan}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

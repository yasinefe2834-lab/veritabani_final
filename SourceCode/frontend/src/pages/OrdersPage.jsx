import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Search, CheckCircle2 } from 'lucide-react';
import { apiFetch, formatTL } from '../api.js';

export default function OrdersPage({ isAdmin }) {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [filters, setFilters] = useState({ q: '', status: '', startDate: '2024-06-01', endDate: '2026-12-31' });
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [newOrder, setNewOrder] = useState({
    musteriId: '',
    depoId: '',
    urunId: '',
    adet: 2,
    indirimOrani: 0,
    odemeYontemi: 'KrediKarti',
    siparisTarihi: new Date().toISOString().slice(0, 10),
    teslimTarihi: ''
  });

  async function loadAll(f = filters) {
    try {
      const qs = new URLSearchParams(f);
      const [oRes, cRes, wRes, pRes] = await Promise.all([
        apiFetch(`/orders?${qs.toString()}`),
        apiFetch('/customers'),
        apiFetch('/warehouses'),
        apiFetch('/products')
      ]);
      setOrders(oRes.items || []);
      setCustomers(cRes.items || []);
      setWarehouses(wRes.items || []);
      setProducts(pRes.items || []);
      setNewOrder((prev) => ({
        ...prev,
        musteriId: prev.musteriId || cRes.items?.[0]?.MusteriId || '',
        depoId: prev.depoId || wRes.items?.[0]?.DepoId || '',
        urunId: prev.urunId || pRes.items?.[0]?.UrunId || ''
      }));
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/orders', { method: 'POST', body: newOrder });
      setMsg({ type: 'success', text: res.message });
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleStatusUpdate(order, nextStatus) {
    setMsg({ type: '', text: '' });
    try {
      const teslim = nextStatus === 'TeslimEdildi' ? new Date().toISOString().slice(0, 10) : order.TeslimTarihi;
      const res = await apiFetch(`/orders/${order.SiparisId}`, {
        method: 'PUT',
        body: {
          durum: nextStatus,
          teslimTarihi: teslim,
          odemeDurumu: nextStatus === 'Iptal' ? 'IadeEdildi' : 'Odendi'
        }
      });
      setMsg({ type: 'success', text: res.message });
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleDelete(order) {
    if (!window.confirm(`${order.SiparisNo} numaralı siparişi silmek istediğinize emin misiniz?`)) return;
    try {
      const res = await apiFetch(`/orders/${order.SiparisId}`, { method: 'DELETE' });
      setMsg({ type: 'success', text: res.message });
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  function statusBadge(st) {
    if (st === 'TeslimEdildi') return 'badge-green';
    if (st === 'Iptal') return 'badge-red';
    if (st === 'Kargoda') return 'badge-indigo';
    if (st === 'Onaylandi') return 'badge-blue';
    return 'badge-amber';
  }

  return (
    <div>
      {msg.text && (
        <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-success'}`}>{msg.text}</div>
      )}

      {isAdmin && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Yeni Sipariş ve 1:1 Fatura Oluştur</div>
              <div className="card-subtitle">
                Sipariş, sipariş detayı ve 1:1 fatura kaydı tek ACID işleminde oluşur; teslim tarihi sipariş tarihinden önce olamaz.
              </div>
            </div>
          </div>
          <form className="filter-bar" onSubmit={handleCreate}>
            <div className="field" style={{ minWidth: 180 }}>
              <label>Müşteri</label>
              <select className="select" value={newOrder.musteriId} onChange={(e) => setNewOrder({ ...newOrder, musteriId: e.target.value })}>
                {customers.slice(0, 60).map((c) => (
                  <option key={c.MusteriId} value={c.MusteriId}>{c.MusteriKodu} - {c.AdSoyad}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ minWidth: 150 }}>
              <label>Sevk Deposu</label>
              <select className="select" value={newOrder.depoId} onChange={(e) => setNewOrder({ ...newOrder, depoId: e.target.value })}>
                {warehouses.map((w) => (
                  <option key={w.DepoId} value={w.DepoId}>{w.DepoKodu}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ minWidth: 210 }}>
              <label>Ürün</label>
              <select className="select" value={newOrder.urunId} onChange={(e) => setNewOrder({ ...newOrder, urunId: e.target.value })}>
                {products.slice(0, 80).map((p) => (
                  <option key={p.UrunId} value={p.UrunId}>{p.SKU} - {p.UrunAdi}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ minWidth: 75 }}>
              <label>Adet</label>
              <input type="number" min="1" className="input" value={newOrder.adet} onChange={(e) => setNewOrder({ ...newOrder, adet: e.target.value })} />
            </div>
            <div className="field" style={{ minWidth: 90 }}>
              <label>İndirim %</label>
              <input type="number" min="0" max="50" className="input" value={newOrder.indirimOrani} onChange={(e) => setNewOrder({ ...newOrder, indirimOrani: e.target.value })} />
            </div>
            <div className="field">
              <label>Sipariş Tarihi</label>
              <input type="date" className="input" value={newOrder.siparisTarihi} onChange={(e) => setNewOrder({ ...newOrder, siparisTarihi: e.target.value })} />
            </div>
            <div className="field">
              <label>Teslim Tarihi (Ops.)</label>
              <input type="date" className="input" value={newOrder.teslimTarihi} onChange={(e) => setNewOrder({ ...newOrder, teslimTarihi: e.target.value })} />
            </div>
            <div className="field">
              <label>Ödeme Yöntemi</label>
              <select className="select" value={newOrder.odemeYontemi} onChange={(e) => setNewOrder({ ...newOrder, odemeYontemi: e.target.value })}>
                <option value="KrediKarti">KrediKarti</option>
                <option value="Havale">Havale</option>
                <option value="KapidaOdeme">KapidaOdeme</option>
                <option value="KurumsalCari">KurumsalCari</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary">
              <Plus size={15} /> Sipariş Oluştur
            </button>
          </form>
        </div>
      )}

      {/* Siparis Filtre ve Tablosu */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Siparişler ve 1:1 Fatura Takibi</div>
            <div className="card-subtitle">Son 150 sipariş listeleniyor</div>
          </div>
          <form
            className="filter-bar"
            onSubmit={(e) => {
              e.preventDefault();
              loadAll(filters);
            }}
          >
            <input
              className="input"
              placeholder="Sipariş/Fatura No veya Müşteri..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
            <select className="select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">Tüm Durumlar</option>
              <option value="Beklemede">Beklemede</option>
              <option value="Onaylandi">Onaylandi</option>
              <option value="Kargoda">Kargoda</option>
              <option value="TeslimEdildi">TeslimEdildi</option>
              <option value="Iptal">Iptal</option>
            </select>
            <button type="submit" className="btn btn-secondary">
              <Search size={14} /> Ara
            </button>
          </form>
        </div>

        <div className="table-wrap" style={{ maxHeight: 460, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Sipariş No</th>
                <th>Tarih</th>
                <th>Müşteri</th>
                <th>Depo</th>
                <th>Durum</th>
                <th>Net Tutar</th>
                <th>Fatura No (1:1)</th>
                <th>Ödeme</th>
                {isAdmin && <th>İşlem</th>}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.SiparisId}>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, fontWeight: 600 }}>{o.SiparisNo}</td>
                  <td>{String(o.SiparisTarihi).slice(0, 10)}</td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{o.MusteriAdi}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{o.Segment}</div>
                  </td>
                  <td>{o.DepoKodu}</td>
                  <td><span className={`badge ${statusBadge(o.Durum)}`}>{o.Durum}</span></td>
                  <td style={{ fontWeight: 600 }}>{formatTL(o.ToplamTutar)}</td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>
                    {o.FaturaNo || <span className="badge badge-red">Fatura Yok</span>}
                  </td>
                  <td>
                    {o.OdemeDurumu ? (
                      <span className={`badge ${o.OdemeDurumu === 'Odendi' ? 'badge-green' : o.OdemeDurumu === 'Bekliyor' ? 'badge-amber' : 'badge-red'}`}>
                        {o.OdemeDurumu}
                      </span>
                    ) : '-'}
                  </td>
                  {isAdmin && (
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {o.Durum !== 'TeslimEdildi' && o.Durum !== 'Iptal' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title="Teslim Edildi İşaretle"
                            onClick={() => handleStatusUpdate(o, 'TeslimEdildi')}
                          >
                            <CheckCircle2 size={13} color="#059669" />
                          </button>
                        )}
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(o)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

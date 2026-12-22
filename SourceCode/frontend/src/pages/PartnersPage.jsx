import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Search, X } from 'lucide-react';
import { apiFetch, formatTL } from '../api.js';

const BOLGELER = ['Marmara', 'Ege', 'Ic Anadolu', 'Akdeniz', 'Karadeniz', 'Dogu Anadolu', 'Guneydogu Anadolu'];

export default function PartnersPage({ isAdmin }) {
  const [tab, setTab] = useState('customers');
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [modalOpen, setModalOpen] = useState(false);

  const [custForm, setCustForm] = useState({
    musteriKodu: '',
    adSoyad: '',
    eposta: '',
    telefon: '',
    sehir: 'İstanbul',
    bolge: 'Marmara',
    segment: 'Bireysel',
    vergiNo: '',
    krediLimiti: 20000,
    tercihEdilenKanal: 'Web'
  });

  const [supForm, setSupForm] = useState({
    firmaAdi: '',
    yetkiliAdi: '',
    eposta: '',
    telefon: '',
    ulke: 'Turkiye',
    sehir: 'İstanbul',
    bolge: 'Marmara',
    guvenPuani: 4.5
  });

  async function loadAll(qVal = search, segVal = segment) {
    try {
      const [cRes, sRes] = await Promise.all([
        apiFetch(`/customers?q=${encodeURIComponent(qVal)}&segment=${encodeURIComponent(segVal)}`),
        apiFetch(`/suppliers?q=${encodeURIComponent(qVal)}`)
      ]);
      setCustomers(cRes.items || []);
      setSuppliers(sRes.items || []);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSaveCustomer(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/customers', { method: 'POST', body: custForm });
      setMsg({ type: 'success', text: res.message });
      setModalOpen(false);
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleSaveSupplier(e) {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/suppliers', { method: 'POST', body: supForm });
      setMsg({ type: 'success', text: res.message });
      setModalOpen(false);
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  async function handleDelete(endpoint, label) {
    if (!window.confirm(`${label} kaydını silmek istediğinize emin misiniz?`)) return;
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch(endpoint, { method: 'DELETE' });
      setMsg({ type: 'success', text: res.message });
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  return (
    <div>
      {msg.text && (
        <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-success'}`}>{msg.text}</div>
      )}

      <div className="card">
        <div className="tabs">
          <button
            type="button"
            className={`btn ${tab === 'customers' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('customers')}
          >
            Müşteriler & 1:1 Profiller ({customers.length})
          </button>
          <button
            type="button"
            className={`btn ${tab === 'suppliers' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('suppliers')}
          >
            Tedarikçiler ({suppliers.length})
          </button>
        </div>

        <form
          className="filter-bar"
          style={{ marginBottom: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            loadAll(search, segment);
          }}
        >
          <input
            className="input"
            placeholder={tab === 'customers' ? 'Ad, kod, e-posta, şehir ara...' : 'Firma adı, şehir, bölge ara...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 250 }}
          />
          {tab === 'customers' && (
            <select className="select" value={segment} onChange={(e) => setSegment(e.target.value)}>
              <option value="">Tüm Segmentler</option>
              <option value="Bireysel">Bireysel</option>
              <option value="Kurumsal">Kurumsal</option>
              <option value="VIP">VIP</option>
            </select>
          )}
          <button type="submit" className="btn btn-secondary">
            <Search size={14} /> Filtrele
          </button>
          {isAdmin && (
            <button type="button" className="btn btn-success" style={{ marginLeft: 'auto' }} onClick={() => setModalOpen(true)}>
              <Plus size={15} /> {tab === 'customers' ? 'Yeni Müşteri Ekle' : 'Yeni Tedarikçi Ekle'}
            </button>
          )}
        </form>

        {tab === 'customers' ? (
          <div className="table-wrap" style={{ maxHeight: 480, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kod</th>
                  <th>Ad Soyad</th>
                  <th>Segment</th>
                  <th>Şehir / Bölge</th>
                  <th>Kanal (1:1)</th>
                  <th>Kredi Limiti (1:1)</th>
                  <th>Sipariş</th>
                  <th>Toplam Harcama</th>
                  {isAdmin && <th>Sil</th>}
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.MusteriId}>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{c.MusteriKodu}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{c.AdSoyad}</div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{c.Eposta}</div>
                    </td>
                    <td>
                      <span className={`badge ${c.Segment === 'VIP' ? 'badge-amber' : c.Segment === 'Kurumsal' ? 'badge-blue' : 'badge-slate'}`}>
                        {c.Segment}
                      </span>
                    </td>
                    <td>{c.Sehir} ({c.Bolge})</td>
                    <td><span className="badge badge-indigo">{c.TercihEdilenKanal}</span></td>
                    <td>{formatTL(c.KrediLimiti)}</td>
                    <td>{c.SiparisSayisi}</td>
                    <td style={{ fontWeight: 600 }}>{formatTL(c.ToplamHarcama)}</td>
                    {isAdmin && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(`/customers/${c.MusteriId}`, c.AdSoyad)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap" style={{ maxHeight: 480, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Firma Adı</th>
                  <th>Yetkili</th>
                  <th>Ülke / Şehir</th>
                  <th>Bölge</th>
                  <th>Güven Puanı</th>
                  <th>Ürün Sayısı</th>
                  <th>Ort. Teslim (Gün)</th>
                  {isAdmin && <th>Sil</th>}
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.TedarikciId}>
                    <td style={{ fontWeight: 600 }}>{s.FirmaAdi}</td>
                    <td>
                      <div>{s.YetkiliAdi}</div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{s.Eposta}</div>
                    </td>
                    <td>{s.Ulke} / {s.Sehir}</td>
                    <td>{s.Bolge}</td>
                    <td><span className={`badge ${Number(s.GuvenPuani) >= 4.5 ? 'badge-green' : 'badge-blue'}`}>{Number(s.GuvenPuani).toFixed(2)} / 5</span></td>
                    <td>{s.UrunSayisi}</td>
                    <td>{Number(s.OrtTeslimGun).toFixed(1)} gün</td>
                    {isAdmin && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(`/suppliers/${s.TedarikciId}`, s.FirmaAdi)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Ekleme Modali */}
      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="card-header">
              <div className="card-title">{tab === 'customers' ? 'Yeni Müşteri ve 1:1 Profil Ekle' : 'Yeni Tedarikçi Ekle'}</div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                <X size={14} />
              </button>
            </div>
            {tab === 'customers' ? (
              <form onSubmit={handleSaveCustomer} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="form-grid-2">
                  <div className="field">
                    <label>Müşteri Kodu*</label>
                    <input className="input" required placeholder="MST-9001" value={custForm.musteriKodu} onChange={(e) => setCustForm({ ...custForm, musteriKodu: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Ad Soyad*</label>
                    <input className="input" required value={custForm.adSoyad} onChange={(e) => setCustForm({ ...custForm, adSoyad: e.target.value })} />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label>E-Posta*</label>
                    <input type="email" className="input" required value={custForm.eposta} onChange={(e) => setCustForm({ ...custForm, eposta: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Telefon*</label>
                    <input className="input" required placeholder="0532 100 20 30" value={custForm.telefon} onChange={(e) => setCustForm({ ...custForm, telefon: e.target.value })} />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label>Şehir*</label>
                    <input className="input" required value={custForm.sehir} onChange={(e) => setCustForm({ ...custForm, sehir: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Bölge*</label>
                    <select className="select" value={custForm.bolge} onChange={(e) => setCustForm({ ...custForm, bolge: e.target.value })}>
                      {BOLGELER.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label>Segment</label>
                    <select className="select" value={custForm.segment} onChange={(e) => setCustForm({ ...custForm, segment: e.target.value })}>
                      <option value="Bireysel">Bireysel</option>
                      <option value="Kurumsal">Kurumsal</option>
                      <option value="VIP">VIP</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Kredi Limiti (₺)</label>
                    <input type="number" className="input" value={custForm.krediLimiti} onChange={(e) => setCustForm({ ...custForm, krediLimiti: e.target.value })} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>İptal</button>
                  <button type="submit" className="btn btn-primary">Kaydet</button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveSupplier} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field">
                  <label>Firma Adı*</label>
                  <input className="input" required value={supForm.firmaAdi} onChange={(e) => setSupForm({ ...supForm, firmaAdi: e.target.value })} />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label>Yetkili Adı*</label>
                    <input className="input" required value={supForm.yetkiliAdi} onChange={(e) => setSupForm({ ...supForm, yetkiliAdi: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>E-Posta*</label>
                    <input type="email" className="input" required value={supForm.eposta} onChange={(e) => setSupForm({ ...supForm, eposta: e.target.value })} />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label>Telefon*</label>
                    <input className="input" required value={supForm.telefon} onChange={(e) => setSupForm({ ...supForm, telefon: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Güven Puanı (1-5)*</label>
                    <input type="number" step="0.05" min="1" max="5" className="input" required value={supForm.guvenPuani} onChange={(e) => setSupForm({ ...supForm, guvenPuani: e.target.value })} />
                  </div>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label>Şehir*</label>
                    <input className="input" required value={supForm.sehir} onChange={(e) => setSupForm({ ...supForm, sehir: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Bölge*</label>
                    <select className="select" value={supForm.bolge} onChange={(e) => setSupForm({ ...supForm, bolge: e.target.value })}>
                      {BOLGELER.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>İptal</button>
                  <button type="submit" className="btn btn-primary">Kaydet</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

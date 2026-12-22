import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Globe } from 'lucide-react';
import { apiFetch } from '../api.js';

export default function SyncRulesPage({ isAdmin }) {
  const [logs, setLogs] = useState([]);
  const [sourceSummary, setSourceSummary] = useState([]);
  const [rules, setRules] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  async function loadAll() {
    try {
      const [sRes, rRes] = await Promise.all([apiFetch('/sync/logs'), apiFetch('/business-rules')]);
      setLogs(sRes.logs || []);
      setSourceSummary(sRes.sourceSummary || []);
      setRules(rRes.rules || []);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleRunSync() {
    setSyncing(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/sync/run', { method: 'POST' });
      const totalDup = (res.results || []).reduce((a, b) => a + (b.atlananMukerrer || 0), 0);
      const totalAdd = (res.results || []).reduce((a, b) => a + (b.eklenenSayisi || 0), 0);
      setMsg({
        type: 'success',
        text: `${res.message} (Yeni Eklenen: ${totalAdd}, Mükerrer Engellenen: ${totalDup})`
      });
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div>
      {msg.text && (
        <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-success'}`}>{msg.text}</div>
      )}

      {/* Acik API Kaynaklari ve Canli Senkronizasyon */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Açık REST API Otomatik Veri Aktarımı ve Mükerrer Kontrolü</div>
            <div className="card-subtitle">
              DummyJSON ve FakeStore API'lerinden ürün kataloğunu çeker, temizler ve aynı kayıtların tekrar eklenmesini engeller
            </div>
          </div>
          {isAdmin && (
            <button type="button" className="btn btn-primary" onClick={handleRunSync} disabled={syncing}>
              <RefreshCw size={15} />
              {syncing ? 'Senkronize Ediliyor...' : 'Canlı API Senkronizasyonu Çalıştır'}
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 16 }}>
          {sourceSummary.map((s) => (
            <div key={s.VeriKaynagi} style={{ padding: 14, borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700 }}>{s.VeriKaynagi}</span>
                <Globe size={16} color="#1d4ed8" />
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{s.UrunSayisi} Ürün</div>
              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                Son Güncelleme: {String(s.SonGuncelleme || '').replace('T', ' ').slice(0, 16)}
              </div>
            </div>
          ))}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Çalışma Tarihi</th>
                <th>Kaynak</th>
                <th>Okunan</th>
                <th>Eklenen</th>
                <th>Engellenen Mükerrer</th>
                <th>Hatalı</th>
                <th>Durum</th>
                <th>Notlar</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.LogId}>
                  <td style={{ whiteSpace: 'nowrap' }}>{String(l.CalismaTarihi).replace('T', ' ').slice(0, 19)}</td>
                  <td><span className="badge badge-blue">{l.KaynakAdi}</span></td>
                  <td>{l.ToplamOkunan}</td>
                  <td style={{ fontWeight: 600, color: '#059669' }}>{l.EklenenSayisi}</td>
                  <td style={{ fontWeight: 600, color: '#d97706' }}>{l.AtlananMukerrer}</td>
                  <td>{l.HataliKayit}</td>
                  <td>
                    <span className={`badge ${l.Durum === 'Basarili' ? 'badge-green' : 'badge-red'}`}>{l.Durum}</span>
                  </td>
                  <td style={{ fontSize: 12 }}>{l.Notlar}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 12 Is Kurali Canli Dogrulama Tablosu */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Sistem Gereksinimleri ve 12 İş Kuralı Canlı Doğrulaması</div>
            <div className="card-subtitle">Veritabanı kısıtları ve uygulama seviyesi iş kurallarının anlık durumu</div>
          </div>
          <span className="badge badge-green">
            <ShieldCheck size={13} style={{ marginRight: 4 }} />
            {rules.length} İş Kuralı Aktif
          </span>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>İş Kuralı</th>
                <th>Uygulama / Veritabanı Mekanizması</th>
                <th>Canlı Veritabanı Durumu</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 700, color: '#1d4ed8', whiteSpace: 'nowrap' }}>İK-{String(r.id).padStart(2, '0')}</td>
                  <td style={{ fontWeight: 600 }}>{r.title}</td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11.5 }}>{r.mechanism}</td>
                  <td>{r.liveInfo}</td>
                  <td><span className="badge badge-green">{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

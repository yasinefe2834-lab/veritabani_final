import React, { useState } from 'react';
import { Database, ShieldCheck, BarChart3, LogIn } from 'lucide-react';
import { apiFetch, setStoredAuth } from '../api.js';

export default function LoginPage({ onLogin }) {
  const [eposta, setEposta] = useState('admin@stokzeka.com');
  const [sifre, setSifre] = useState('Admin123!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitLogin(emailVal, passVal) {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: { eposta: emailVal, sifre: passVal }
      });
      setStoredAuth(data);
      onLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitLogin(eposta, sifre);
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-icon">
            <Database size={22} />
          </div>
          <div>
            <h1>StokZeka BI</h1>
            <p>Akıllı Stok, Depo ve E-Ticaret Analiz Platformu</p>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label htmlFor="eposta">Kurumsal E-Posta</label>
            <input
              id="eposta"
              type="email"
              className="input"
              value={eposta}
              onChange={(e) => setEposta(e.target.value)}
              placeholder="ornek@stokzeka.com"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="sifre">Şifre</label>
            <input
              id="sifre"
              type="password"
              className="input"
              value={sifre}
              onChange={(e) => setSifre(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', height: 40 }}>
            <LogIn size={16} />
            {loading ? 'Giriş Yapılıyor...' : 'Sisteme Giriş Yap'}
          </button>
        </form>

        <div className="demo-box">
          <div className="demo-box-title">Değerlendirme ve Sunum İçin Tek Tık Demo Girişi</div>
          <div className="demo-buttons">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={loading}
              onClick={() => submitLogin('admin@stokzeka.com', 'Admin123!')}
            >
              <ShieldCheck size={15} color="#1d4ed8" />
              Admin Girişi
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={loading}
              onClick={() => submitLogin('analist@stokzeka.com', 'Analist123!')}
            >
              <BarChart3 size={15} color="#059669" />
              Analist Girişi
            </button>
          </div>
          <p style={{ fontSize: 11.5, color: '#64748b', marginTop: 10 }}>
            <strong>Admin:</strong> Tüm CRUD, stok hareketi, sipariş ve API senkronizasyonu yetkisi.<br />
            <strong>Analist:</strong> Dashboard, dinamik filtreler ve 18 SQL sorgusu salt-okunur erişimi.
          </p>
        </div>
      </div>
    </div>
  );
}

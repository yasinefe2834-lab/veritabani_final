import React, { useState } from 'react';
import {
  LayoutDashboard,
  TerminalSquare,
  Package,
  Warehouse,
  ShoppingCart,
  Users,
  ShieldCheck,
  Database,
  LogOut
} from 'lucide-react';
import { getStoredAuth, setStoredAuth } from './api.js';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import SqlPanelPage from './pages/SqlPanelPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import StockPage from './pages/StockPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import PartnersPage from './pages/PartnersPage.jsx';
import SyncRulesPage from './pages/SyncRulesPage.jsx';

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Genel Bakış (Dashboard)', icon: LayoutDashboard },
  { key: 'sql', label: 'SQL Sorgulama Paneli', icon: TerminalSquare },
  { key: 'products', label: 'Ürün & Kategori Yönetimi', icon: Package },
  { key: 'stock', label: 'Depo & Stok Hareketleri', icon: Warehouse },
  { key: 'orders', label: 'Siparişler & Faturalar', icon: ShoppingCart },
  { key: 'partners', label: 'Müşteri & Tedarikçiler', icon: Users },
  { key: 'sync', label: 'API Senkronizasyon & Kurallar', icon: ShieldCheck }
];

export default function App() {
  const [auth, setAuth] = useState(() => getStoredAuth());
  const [activePage, setActivePage] = useState('dashboard');

  if (!auth?.token) {
    return <LoginPage onLogin={(data) => setAuth(data)} />;
  }

  const isAdmin = auth.user?.rol === 'Admin';
  const activeMeta = NAV_ITEMS.find((n) => n.key === activePage) || NAV_ITEMS[0];

  function handleLogout() {
    setStoredAuth(null);
    setAuth(null);
    setActivePage('dashboard');
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="brand-icon" style={{ width: 36, height: 36 }}>
            <Database size={18} />
          </div>
          <div>
            <div className="sidebar-title">StokZeka BI</div>
            <div className="sidebar-sub">Stok, Depo & E-Ticaret</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                className={`nav-item ${activePage === item.key ? 'active' : ''}`}
                onClick={() => setActivePage(item.key)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div>
              <div className="user-name">{auth.user?.adSoyad}</div>
              <div className="user-role">{auth.user?.eposta}</div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title="Çıkış Yap"
              onClick={handleLogout}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <h2>{activeMeta.label}</h2>
          <div className="topbar-meta">
            <span className="badge badge-slate">MSSQL: StokZekaDB</span>
            <span className={`badge ${isAdmin ? 'badge-blue' : 'badge-green'}`}>
              Rol: {auth.user?.rol} {isAdmin ? '(Tam Yetki)' : '(Salt Okunur)'}
            </span>
          </div>
        </header>

        <div className="content-wrap">
          {activePage === 'dashboard' && <DashboardPage />}
          {activePage === 'sql' && <SqlPanelPage />}
          {activePage === 'products' && <ProductsPage isAdmin={isAdmin} />}
          {activePage === 'stock' && <StockPage isAdmin={isAdmin} />}
          {activePage === 'orders' && <OrdersPage isAdmin={isAdmin} />}
          {activePage === 'partners' && <PartnersPage isAdmin={isAdmin} />}
          {activePage === 'sync' && <SyncRulesPage isAdmin={isAdmin} />}
        </div>
      </main>
    </div>
  );
}

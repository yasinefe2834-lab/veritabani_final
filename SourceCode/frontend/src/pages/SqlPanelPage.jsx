import React, { useEffect, useMemo, useState } from 'react';
import { Play, Code2, Download, Search, Clock, Rows3, Copy, Check } from 'lucide-react';
import { apiFetch, downloadCsv } from '../api.js';

export default function SqlPanelPage() {
  const [queries, setQueries] = useState([]);
  const [search, setSearch] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [paramValues, setParamValues] = useState({});
  const [showCode, setShowCode] = useState(true);
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch('/queries')
      .then((res) => {
        setQueries(res.queries || []);
        if (res.queries?.length > 0) {
          selectQuery(res.queries[0], true);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  const allTechniques = useMemo(() => {
    const set = new Set();
    queries.forEach((q) => q.techniques.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [queries]);

  const filteredQueries = useMemo(() => {
    return queries.filter((q) => {
      const matchText =
        !search ||
        q.name.toLowerCase().includes(search.toLowerCase()) ||
        q.purpose.toLowerCase().includes(search.toLowerCase()) ||
        q.code.toLowerCase().includes(search.toLowerCase());
      const matchTech = !techFilter || q.techniques.includes(techFilter);
      return matchText && matchTech;
    });
  }, [queries, search, techFilter]);

  function selectQuery(q, autoRun = false) {
    setSelected(q);
    setResult(null);
    setError('');
    const defaults = {};
    (q.params || []).forEach((p) => {
      defaults[p.name] = p.defaultValue ?? '';
    });
    setParamValues(defaults);
    if (autoRun) {
      runQuery(q, defaults);
    }
  }

  async function runQuery(qObj = selected, customParams = paramValues) {
    if (!qObj) return;
    setRunning(true);
    setError('');
    try {
      const res = await apiFetch(`/queries/${qObj.id}/run`, {
        method: 'POST',
        body: { params: customParams }
      });
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  function handleCopySql() {
    if (!selected) return;
    navigator.clipboard?.writeText(selected.sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div>
      <div className="alert alert-info">
        <span>
          <strong>Güvenli SQL Sorgulama ve Raporlama Ekranı:</strong> Kontrolsüz serbest SQL çalıştırması kapalıdır.
          Tüm 18 ileri düzey analiz sorgusu parametreli T-SQL (<code>@parametre</code>) ile canlı SQL Server üzerinde çalışır.
        </span>
        <span className="badge badge-blue">{queries.length} Hazır Analiz Sorgusu</span>
      </div>

      {/* Sorgu Katalogu Tablosu (PDF Bolum 9.3 formati) */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">SQL Analiz Sorguları Kataloğu</div>
            <div className="card-subtitle">
              Her sorgunun kodunu inceleyebilir, parametrelerini değiştirerek anlık çalıştırabilirsiniz
            </div>
          </div>
          <div className="filter-bar">
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                className="input"
                placeholder="Sorgu adı veya amaç ara..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: 220, paddingLeft: 32 }}
              />
              <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: '#64748b' }} />
            </div>
            <select
              className="select"
              value={techFilter}
              onChange={(e) => setTechFilter(e.target.value)}
            >
              <option value="">Tüm SQL Teknikleri</option>
              {allTechniques.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 330, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 65 }}>No</th>
                <th>Sorgu Adı ve Amacı</th>
                <th>SQL Tekniği</th>
                <th style={{ width: 210 }}>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {filteredQueries.map((q) => {
                const isActive = selected?.id === q.id;
                return (
                  <tr key={q.id} style={isActive ? { background: '#eff6ff' } : undefined}>
                    <td style={{ fontWeight: 700, color: '#1d4ed8' }}>{q.code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{q.name}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{q.purpose}</div>
                    </td>
                    <td>
                      <div className="tech-tags">
                        {q.techniques.map((t) => (
                          <span key={t} className="badge badge-indigo">{t}</span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            selectQuery(q, false);
                            setShowCode(true);
                          }}
                        >
                          <Code2 size={13} />
                          Kodu Gör
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => selectQuery(q, true)}
                        >
                          <Play size={13} />
                          Çalıştır
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Secili Sorgu Calisma ve Sonuc Alani */}
      {selected && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                {selected.code} — {selected.name}
              </div>
              <div className="card-subtitle">{selected.purpose}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCode((v) => !v)}
              >
                <Code2 size={14} />
                {showCode ? 'SQL Kodunu Gizle' : 'SQL Kodunu Göster'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopySql}>
                {copied ? <Check size={14} color="#059669" /> : <Copy size={14} />}
                {copied ? 'Kopyalandı' : 'SQL Kopyala'}
              </button>
            </div>
          </div>

          {showCode && (
            <div style={{ marginBottom: 16 }}>
              <pre className="sql-code-block">{selected.sql}</pre>
            </div>
          )}

          {/* Parametre Girisleri ve Calistir Butonu */}
          <form
            className="filter-bar"
            style={{ marginBottom: 16, padding: 14, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}
            onSubmit={(e) => {
              e.preventDefault();
              runQuery();
            }}
          >
            {(selected.params || []).length === 0 && (
              <span style={{ fontSize: 13, color: '#475569', alignSelf: 'center', marginRight: 'auto' }}>
                Bu sorgu ek parametre gerektirmiyor; doğrudan çalıştırabilirsiniz.
              </span>
            )}
            {(selected.params || []).map((p) => (
              <div className="field" key={p.name}>
                <label>{p.label} (<code>@{p.name}</code>)</label>
                <input
                  type={p.type === 'date' ? 'date' : p.type === 'int' || p.type === 'decimal' ? 'number' : 'text'}
                  step={p.type === 'decimal' ? '0.01' : '1'}
                  className="input"
                  value={paramValues[p.name] ?? ''}
                  onChange={(e) => setParamValues({ ...paramValues, [p.name]: e.target.value })}
                />
              </div>
            ))}
            <button type="submit" className="btn btn-primary" disabled={running}>
              <Play size={15} />
              {running ? 'Çalıştırılıyor...' : 'Sorguyu Çalıştır'}
            </button>
          </form>

          {error && <div className="alert alert-error">{error}</div>}

          {result && (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                  flexWrap: 'wrap',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span className="badge badge-green">
                    <Rows3 size={13} style={{ marginRight: 4 }} />
                    Kayıt Sayısı: {result.rowCount}
                  </span>
                  <span className="badge badge-slate">
                    <Clock size={13} style={{ marginRight: 4 }} />
                    Süre: {result.durationMs} ms
                  </span>
                </div>
                {result.rows.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => downloadCsv(`${selected.code}_sonuc.csv`, result.columns, result.rows)}
                  >
                    <Download size={14} />
                    CSV İndir
                  </button>
                )}
              </div>

              {result.rows.length === 0 ? (
                <div className="alert alert-info">
                  Verilen parametrelere uygun kayıt bulunamadı (0 sonuç döndü).
                </div>
              ) : (
                <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        {result.columns.map((col) => (
                          <th key={col}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, idx) => (
                        <tr key={idx}>
                          <td style={{ color: '#64748b' }}>{idx + 1}</td>
                          {result.columns.map((col) => (
                            <td key={col}>
                              {row[col] === null || row[col] === undefined ? (
                                <span style={{ color: '#94a3b8' }}>NULL</span>
                              ) : typeof row[col] === 'number' ? (
                                Number.isInteger(row[col])
                                  ? row[col].toLocaleString('tr-TR')
                                  : row[col].toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                              ) : (
                                String(row[col])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

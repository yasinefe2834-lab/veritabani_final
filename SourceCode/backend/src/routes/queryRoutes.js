import express from 'express';
import { executeQuery } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { ANALYTICS_QUERIES } from '../queries/analyticsQueries.js';

const router = express.Router();

/**
 * GET /api/queries
 * Tanimli 18 ileri duzey SQL analiz sorgusunun meta verisini ve SQL kodlarini listeler.
 */
router.get('/', requireAuth, (req, res) => {
  res.json({
    total: ANALYTICS_QUERIES.length,
    queries: ANALYTICS_QUERIES
  });
});

/**
 * POST /api/queries/:id/run
 * Sadece onceden dogrulanmis SELECT analiz sorgusunu parametreli olarak calistirir.
 * Kontrolsuz SQL komutu calistirilmasina izin verilmez.
 */
router.post('/:id/run', requireAuth, async (req, res) => {
  try {
    const queryId = Number(req.params.id);
    const queryDef = ANALYTICS_QUERIES.find((q) => q.id === queryId);

    if (!queryDef) {
      return res.status(404).json({ error: 'İstenen analiz sorgusu katalogda bulunamadı.' });
    }

    const bodyParams = req.body?.params || {};
    const boundParams = [];

    for (const pDef of queryDef.params) {
      let rawVal = bodyParams[pDef.name];
      if (rawVal === undefined || rawVal === null || rawVal === '') {
        rawVal = pDef.defaultValue;
      }

      if (pDef.type === 'int') {
        const parsed = Number.parseInt(rawVal, 10);
        if (Number.isNaN(parsed)) {
          return res.status(400).json({ error: `"${pDef.label}" alanı geçerli bir tam sayı olmalıdır.` });
        }
        boundParams.push({ name: pDef.name, type: 'int', value: parsed });
      } else if (pDef.type === 'decimal') {
        const parsed = Number(rawVal);
        if (Number.isNaN(parsed)) {
          return res.status(400).json({ error: `"${pDef.label}" alanı geçerli bir sayısal değer olmalıdır.` });
        }
        boundParams.push({ name: pDef.name, type: 'decimal', value: parsed });
      } else if (pDef.type === 'date') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(rawVal))) {
          return res.status(400).json({ error: `"${pDef.label}" alanı YYYY-AA-GG tarih biçiminde olmalıdır.` });
        }
        boundParams.push({ name: pDef.name, type: 'date', value: String(rawVal) });
      } else {
        boundParams.push({ name: pDef.name, type: 'string', value: String(rawVal) });
      }
    }

    const start = Date.now();
    const result = await executeQuery(queryDef.sql, boundParams);
    const durationMs = Date.now() - start;

    const rows = result.recordset || [];
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

    res.json({
      query: {
        id: queryDef.id,
        code: queryDef.code,
        name: queryDef.name,
        purpose: queryDef.purpose,
        techniques: queryDef.techniques
      },
      appliedParams: boundParams.reduce((acc, item) => {
        acc[item.name] = item.value;
        return acc;
      }, {}),
      rowCount: rows.length,
      durationMs,
      columns,
      rows
    });
  } catch (err) {
    res.status(500).json({ error: `Sorgu çalıştırılırken hata oluştu: ${err.message}` });
  }
});

export default router;

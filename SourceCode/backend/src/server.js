import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { executeQuery, closeDb } from './db.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import queryRoutes from './routes/queryRoutes.js';
import crudRoutes from './routes/crudRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Saglik kontrolu uc noktasi
app.get('/api/health', async (req, res) => {
  try {
    const dbCheck = await executeQuery('SELECT DB_NAME() AS Veritabani, SYSDATETIME() AS SunucuZamani;');
    res.json({
      status: 'ok',
      app: 'StokZeka API',
      database: dbCheck.recordset[0]?.Veritabani,
      serverTime: dbCheck.recordset[0]?.SunucuZamani
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// API Rotalari
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/queries', queryRoutes);
app.use('/api', crudRoutes);

// Genel hata yakalayici
app.use((err, req, res, _next) => {
  console.error('Beklenmeyen sunucu hatasi:', err);
  res.status(500).json({ error: 'Sunucu tarafında beklenmeyen bir hata oluştu.' });
});

const server = app.listen(PORT, () => {
  console.log(`StokZeka Backend API http://localhost:${PORT} adresinde çalışıyor.`);
});

// Temiz kapanis
process.on('SIGINT', async () => {
  server.close();
  await closeDb();
  process.exit(0);
});

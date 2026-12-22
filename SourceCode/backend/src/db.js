import dotenv from 'dotenv';
import path from 'path';
import readline from 'readline';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import sql from 'mssql';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ortam degiskenlerini yukle (.env yoksa yerel SQL Server Windows Auth kullanilir)
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const AUTH_MODE = (process.env.DB_AUTH_MODE || 'windows').toLowerCase();
const DB_SERVER = process.env.DB_SERVER || 'localhost';
const DB_NAME = process.env.DB_NAME || 'StokZekaDB';

// ============================================================================
// WINDOWS INTEGRATED SECURITY KALICI KOPRU YONETICISI
// ============================================================================
let bridgeProc = null;
let bridgeReadyPromise = null;
let nextReqId = 1;
const pendingRequests = new Map();

function ensureWindowsBridge() {
  if (bridgeReadyPromise) return bridgeReadyPromise;

  bridgeReadyPromise = new Promise((resolve, reject) => {
    const scriptPath = path.resolve(__dirname, 'mssqlWindowsBridge.ps1');
    const connStr = `Server=${DB_SERVER};Database=${DB_NAME};Integrated Security=True;TrustServerCertificate=True;`;

    bridgeProc = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-ConnectionString', connStr],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );

    const rl = readline.createInterface({ input: bridgeProc.stdout });
    let stderrBuf = '';

    bridgeProc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
    });

    rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const msg = JSON.parse(line);
        if (msg.ready) {
          resolve(bridgeProc);
          return;
        }
        const pending = pendingRequests.get(msg.id);
        if (pending) {
          pendingRequests.delete(msg.id);
          if (msg.ok) {
            pending.resolve(msg.result);
          } else {
            const err = new Error(msg.error || 'SQL Server sorgu hatasi');
            err.number = msg.errorNumber;
            pending.reject(err);
          }
        }
      } catch (e) {
        // Beklenmeyen ciktiyi yutma, hata logla
        console.error('SQL koprusu JSON ayristirma hatasi:', e.message, line);
      }
    });

    bridgeProc.on('exit', (code) => {
      bridgeProc = null;
      bridgeReadyPromise = null;
      for (const [, pending] of pendingRequests) {
        pending.reject(new Error(`SQL Server baglanti koprusu kapandi (kod: ${code})`));
      }
      pendingRequests.clear();
      if (code !== 0) {
        reject(new Error(`SQL Server koprusu baslatilamadi: ${stderrBuf}`));
      }
    });
  });

  return bridgeReadyPromise;
}

async function sendBridgePayload(payload) {
  const proc = await ensureWindowsBridge();
  const id = nextReqId++;
  return new Promise((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject });
    proc.stdin.write(JSON.stringify({ id, ...payload }) + '\n', 'utf8');
  });
}

// ============================================================================
// STANDART SQL AUTH (TCP/IP) BAGLANTI HAVUZU
// ============================================================================
let tcpPoolPromise = null;

async function getTcpPool() {
  if (!tcpPoolPromise) {
    tcpPoolPromise = sql
      .connect({
        server: DB_SERVER,
        port: Number(process.env.DB_PORT || 1433),
        database: DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        options: {
          encrypt: process.env.DB_ENCRYPT === 'true',
          trustServerCertificate: process.env.DB_TRUST_CERT !== 'false'
        },
        pool: { max: 15, min: 1, idleTimeoutMillis: 30000 }
      })
      .catch((err) => {
        tcpPoolPromise = null;
        throw err;
      });
  }
  return tcpPoolPromise;
}

function mapTediousType(typeName) {
  switch (typeName) {
    case 'int':
      return sql.Int;
    case 'decimal':
      return sql.Decimal(18, 2);
    case 'date':
      return sql.Date;
    case 'bit':
      return sql.Bit;
    default:
      return sql.NVarChar;
  }
}

/**
 * Parametreli T-SQL sorgusunu guvenli sekilde calistirir.
 * @param {string} queryText - T-SQL sorgusu
 * @param {Array<{name: string, type?: string, value: any}>} params - Parametre dizisi
 */
export async function executeQuery(queryText, params = []) {
  const normalizedParams = params.map((p) => ({
    name: p.name,
    type: typeof p.type === 'string' ? p.type : inferParamType(p.value),
    value: p.value === undefined ? null : p.value
  }));

  if (AUTH_MODE === 'windows') {
    return sendBridgePayload({ sql: queryText, params: normalizedParams });
  }

  const pool = await getTcpPool();
  const request = pool.request();
  for (const p of normalizedParams) {
    request.input(p.name, mapTediousType(p.type), p.value);
  }
  return request.query(queryText);
}

/**
 * Birden fazla SQL ifadesini tek bir ACID transaction icinde calistirir.
 * @param {Array<{sql: string, params?: Array}>} statements
 */
export async function executeTransaction(statements) {
  const normalized = statements.map((st) => ({
    sql: st.sql,
    params: (st.params || []).map((p) => ({
      name: p.name,
      type: typeof p.type === 'string' ? p.type : inferParamType(p.value),
      value: p.value === undefined ? null : p.value
    }))
  }));

  if (AUTH_MODE === 'windows') {
    return sendBridgePayload({ transactionStatements: normalized });
  }

  const pool = await getTcpPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    let lastResult = null;
    for (const st of normalized) {
      const req = new sql.Request(tx);
      for (const p of st.params) {
        req.input(p.name, mapTediousType(p.type), p.value);
      }
      lastResult = await req.query(st.sql);
    }
    await tx.commit();
    return lastResult;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

function inferParamType(val) {
  if (typeof val === 'boolean') return 'bit';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? 'int' : 'decimal';
  }
  return 'string';
}

/**
 * SQL Server kisitlama hatalarini anlasilir Turkce is kurali mesajlarina cevirir.
 */
export function formatSqlError(err) {
  const num = err?.number;
  const msg = err?.message || 'Veritabanı işlemi sırasında beklenmeyen bir hata oluştu.';
  if (num === 2627 || num === 2601) {
    return {
      status: 409,
      message: 'Tekrarlanan kayıt engellendi: Bu benzersiz değer (SKU, e-posta, kod veya fatura/sipariş numarası) sistemde zaten mevcut.'
    };
  }
  if (num === 547) {
    if (msg.includes('DELETE')) {
      return {
        status: 409,
        message: 'İlişkili kayıt bütünlüğü koruması: Bu kayıt başka tablolarda (sipariş, stok hareketi veya ürün) kullanıldığı için silinemez.'
      };
    }
    if (msg.includes('CHECK')) {
      return {
        status: 400,
        message: 'İş kuralı ihlali: Girilen değer veritabanı kısıtlamalarına (negatif fiyat/stok, geçersiz tarih sırası veya geçersiz durum) aykırı.'
      };
    }
    return {
      status: 400,
      message: 'Referans bütünlüğü hatası: Seçilen ilişkili kayıt (kategori, depo, müşteri veya ürün) bulunamadı.'
    };
  }
  if (num === 515) {
    return {
      status: 400,
      message: 'Zorunlu alan hatası: Boş bırakılamayacak bir alan eksik gönderildi.'
    };
  }
  return { status: 500, message: msg };
}

/**
 * Uygulama kapanirken acik baglantilari temizler.
 */
export async function closeDb() {
  if (bridgeProc) {
    bridgeProc.stdin.end();
    bridgeProc = null;
    bridgeReadyPromise = null;
  }
  if (tcpPoolPromise) {
    const pool = await tcpPoolPromise;
    await pool.close();
    tcpPoolPromise = null;
  }
}

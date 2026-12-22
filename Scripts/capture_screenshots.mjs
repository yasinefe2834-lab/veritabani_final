/**
 * StokZeka - Canli Uygulamadan Yuksek Cozunurluklu Ekran Goruntuleri Yakalama Scripti
 * Chrome DevTools Protocol (CDP) ile yerel Chrome uzerinden gercek ekran goruntulerini
 * docs/screenshots/ klasorune kaydeder (harici kutuphane gerektirmez).
 */

import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SHOT_DIR = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9229;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) {
        return page.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(300);
  }
  throw new Error('Chrome CDP portuna baglanilamadi.');
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 1;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function run() {
  const userDataDir = path.join(ROOT, 'Scripts', '.chrome_tmp_profile');
  fs.rmSync(userDataDir, { recursive: true, force: true });

  const proc = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1440,960',
      'http://localhost:5173'
    ],
    { stdio: 'ignore' }
  );

  try {
    const wsUrl = await connectCdp();
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });

    const cdp = new CdpClient(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 960,
      deviceScaleFactor: 1.5,
      mobile: false
    });

    const evalJs = async (expression) => {
      const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      return r?.result?.value;
    };

    const shot = async (filename, fullPage = false) => {
      let clip;
      if (fullPage) {
        const metrics = await cdp.send('Page.getLayoutMetrics');
        const h = Math.min(2200, Math.ceil(metrics.contentSize.height));
        clip = { x: 0, y: 0, width: 1440, height: h, scale: 1 };
      }
      const res = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: fullPage,
        ...(clip ? { clip } : {})
      });
      fs.writeFileSync(path.join(SHOT_DIR, filename), Buffer.from(res.data, 'base64'));
      console.log(`Kaydedildi: docs/screenshots/${filename}`);
    };

    // 1) Giris sayfasi
    await sleep(2200);
    await shot('01_login.png', false);

    // Admin girisi butonuna tikla
    await evalJs(`
      Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Admin Girişi'))?.click();
    `);
    await sleep(3200);
    // 2) Dashboard (tam sayfa - 6 KPI + 6 grafik + kritik stok tablosu)
    await shot('02_dashboard.png', true);

    // 3) SQL Sorgulama Paneli
    await evalJs(`
      Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('SQL Sorgulama'))?.click();
    `);
    await sleep(2200);
    await shot('03_sql_panel.png', true);

    // 4) Urun & Kategori Yonetimi
    await evalJs(`
      Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('Ürün & Kategori'))?.click();
    `);
    await sleep(1800);
    await shot('04_products_crud.png', false);

    // 5) Depo & Stok Hareketleri
    await evalJs(`
      Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('Depo & Stok'))?.click();
    `);
    await sleep(1800);
    await shot('05_warehouses_stock.png', false);

    // 6) API Senkronizasyon & 12 Is Kurali
    await evalJs(`
      Array.from(document.querySelectorAll('.nav-item')).find(b => b.textContent.includes('API Senkronizasyon'))?.click();
    `);
    await sleep(1800);
    await shot('06_sync_and_rules.png', true);

    ws.close();
  } finally {
    proc.kill();
    await sleep(500);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('Ekran goruntusu alma hatasi:', err);
  process.exit(1);
});

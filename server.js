const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ADMIN_PIN = '1234';
const DATA_FILE = path.join(__dirname, 'data.json');
const TG_FILE = path.join(__dirname, 'telegram.json');

const DEFAULT_STATE = {
  brands: [
    { name: 'Apple', color: '#c026d3' },
    { name: 'Samsung', color: '#0ea5e9' },
    { name: 'Xiaomi', color: '#f97316' },
    { name: 'OPPO', color: '#10b981' },
    { name: 'Vivo', color: '#6366f1' },
    { name: 'Tecno', color: '#06b6d4' },
    { name: 'Infinix', color: '#84cc16' },
    { name: 'Nubia', color: '#ef4444' },
    { name: 'Realme', color: '#eab308' },
    { name: 'Alldocube', color: '#8b5cf6' }
  ],
  products: [
    { id: 1, brand: 'Apple', model: 'iPhone 16 Pro Max', spec: '256GB สีไทเทเนียมธรรมชาติ', price: 48900, stock: 5 },
    { id: 2, brand: 'Apple', model: 'iPhone 16', spec: '128GB สีดำ', price: 29900, stock: 8 },
    { id: 3, brand: 'Samsung', model: 'Galaxy S24 Ultra', spec: '256GB Titanium Gray', price: 42900, stock: 4 },
    { id: 4, brand: 'Samsung', model: 'Galaxy A55 5G', spec: '128GB Awesome Navy', price: 13999, stock: 10 },
    { id: 5, brand: 'Xiaomi', model: 'Xiaomi 14T Pro', spec: '512GB Titan Black', price: 21990, stock: 2 },
    { id: 6, brand: 'OPPO', model: 'Reno 12 5G', spec: '256GB Astro Silver', price: 14999, stock: 0 },
    { id: 7, brand: 'Vivo', model: 'V40 5G', spec: '256GB Stellar Silver', price: 15999, stock: 6 }
  ]
};

function readJson(file, fallback) {
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (e) {
    console.error('Read JSON error:', e);
  }
  return structuredClone(fallback);
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

if (!fs.existsSync(DATA_FILE)) {
  writeJson(DATA_FILE, DEFAULT_STATE);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];

  if (url === '/api/state' && req.method === 'GET') {
    return sendJson(res, 200, readJson(DATA_FILE, DEFAULT_STATE));
  }

  if (url === '/api/state' && req.method === 'POST') {
    if (req.headers['x-admin-pin'] !== ADMIN_PIN) {
      return sendJson(res, 403, { error: 'Unauthorized' });
    }
    try {
      const body = await parseBody(req);
      if (!Array.isArray(body.brands) || !Array.isArray(body.products)) {
        return sendJson(res, 400, { error: 'Invalid state payload' });
      }
      writeJson(DATA_FILE, { brands: body.brands, products: body.products });
      return sendJson(res, 200, { ok: true });
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON' });
    }
  }

  if (url === '/api/checkout' && req.method === 'POST') {
    try {
      const { items } = await parseBody(req);
      const state = readJson(DATA_FILE, DEFAULT_STATE);
      if (Array.isArray(items)) {
        items.forEach((item) => {
          const prod = state.products.find((p) => p.id === item.id);
          if (prod) {
            prod.stock = Math.max(0, prod.stock - (Number(item.qty) || 0));
          }
        });
        writeJson(DATA_FILE, state);
      }
      return sendJson(res, 200, state);
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON' });
    }
  }

  if (url === '/api/telegram' && req.method === 'GET') {
    return sendJson(res, 200, readJson(TG_FILE, { token: '', chatId: '' }));
  }

  if (url === '/api/telegram' && req.method === 'POST') {
    if (req.headers['x-admin-pin'] !== ADMIN_PIN) {
      return sendJson(res, 403, { error: 'Unauthorized' });
    }
    try {
      const { token, chatId } = await parseBody(req);
      writeJson(TG_FILE, { token: String(token || '').trim(), chatId: String(chatId || '').trim() });
      return sendJson(res, 200, { ok: true });
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON' });
    }
  }

  const filePath = path.join(__dirname, url === '/' ? 'index.html' : url);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    return fs.createReadStream(filePath).pipe(res);
  }

  res.writeHead(404);
  res.end('Not Found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Banana Lotus Prakhonchai server running at http://localhost:${PORT}`);
});

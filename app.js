const ADMIN_PIN = '1234';
const STORAGE_KEY = 'banana_lotus_shop_v1';
const TELEGRAM_KEY = 'banana_lotus_telegram_v1';
const DEFAULT_TG_TOKEN = '9281149463:AAG4rPPVCew9jkfzW9wggQuLvjDfzPv03eg';
const DEFAULT_TG_CHAT_ID = '8653565068';

const DEFAULT_BRANDS = [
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
];

const DEFAULT_PRODUCTS = [
  { id: 1, brand: 'Apple', model: 'iPhone 16 Pro Max', spec: '256GB สีไทเทเนียมธรรมชาติ', price: 48900, stock: 5 },
  { id: 2, brand: 'Apple', model: 'iPhone 16', spec: '128GB สีดำ', price: 29900, stock: 8 },
  { id: 3, brand: 'Samsung', model: 'Galaxy S24 Ultra', spec: '256GB Titanium Gray', price: 42900, stock: 4 },
  { id: 4, brand: 'Samsung', model: 'Galaxy A55 5G', spec: '128GB Awesome Navy', price: 13999, stock: 10 },
  { id: 5, brand: 'Xiaomi', model: 'Xiaomi 14T Pro', spec: '512GB Titan Black', price: 21990, stock: 2 },
  { id: 6, brand: 'OPPO', model: 'Reno 12 5G', spec: '256GB Astro Silver', price: 14999, stock: 0 },
  { id: 7, brand: 'Vivo', model: 'V40 5G', spec: '256GB Stellar Silver', price: 15999, stock: 6 }
];

let state = loadState();
let selectedBrand = 'ทั้งหมด';
let searchQuery = '';
let isAdmin = false;
let pendingAdminAction = null;
let cart = [];

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.brands) && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load state:', e);
  }
  return {
    brands: structuredClone(DEFAULT_BRANDS),
    products: structuredClone(DEFAULT_PRODUCTS)
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (window.location.protocol.startsWith('http')) {
    fetch('/api/state', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-pin': ADMIN_PIN
      },
      body: JSON.stringify(state)
    }).catch((e) => console.warn('Sync state failed:', e));
  }
}

async function syncFromServer() {
  if (!window.location.protocol.startsWith('http')) return;
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (res.ok) {
      const serverState = await res.json();
      if (Array.isArray(serverState.brands) && Array.isArray(serverState.products)) {
        state = serverState;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderBrands();
        renderProducts();
        if (isAdmin && !document.getElementById('adminModal').hidden) {
          renderAdminStockList();
        }
      }
    }
    const tgRes = await fetch('/api/telegram', { cache: 'no-store' });
    if (tgRes.ok) {
      const tg = await tgRes.json();
      if (tg.token && tg.chatId) {
        localStorage.setItem(TELEGRAM_KEY, JSON.stringify(tg));
      }
    }
  } catch (e) {
    console.warn('Server sync skipped:', e);
  }
}

function loadTelegramConfig() {
  try {
    const raw = localStorage.getItem(TELEGRAM_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.token && parsed.chatId) return parsed;
    }
  } catch (e) {
    console.warn('Failed to load Telegram config:', e);
  }
  return { token: DEFAULT_TG_TOKEN, chatId: DEFAULT_TG_CHAT_ID };
}

function saveTelegramConfig(token, chatId) {
  const payload = { token: token.trim(), chatId: chatId.trim() };
  localStorage.setItem(TELEGRAM_KEY, JSON.stringify(payload));
  if (window.location.protocol.startsWith('http')) {
    fetch('/api/telegram', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-pin': ADMIN_PIN
      },
      body: JSON.stringify(payload)
    }).catch((e) => console.warn('Sync Telegram config failed:', e));
  }
}

async function sendTelegramMessage(text) {
  const { token, chatId } = loadTelegramConfig();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML'
      })
    });
    return res.ok;
  } catch (e) {
    console.warn('Telegram notify error:', e);
    return false;
  }
}

function nowThaiTime() {
  return new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
}

function notifyPageView() {
  const isMobile = /Mobi|Android|iPhone/i.test(navigator.userAgent);
  const device = isMobile ? 'มือถือ' : 'คอมพิวเตอร์';
  const msg =
    `👀 <b>มีผู้เข้าชมเว็บไซต์</b>\n` +
    `🏪 ร้าน: Banana Lotus Prakhonchai\n` +
    `📱 อุปกรณ์: ${device}\n` +
    `🕒 เวลา: ${nowThaiTime()}\n` +
    `🔗 หน้า: ${window.location.href}`;
  sendTelegramMessage(msg);
}

function getBrandColor(brandName) {
  const found = state.brands.find((b) => b.name.toLowerCase() === brandName.toLowerCase());
  return found ? found.color : '#f97316';
}

function formatPrice(num) {
  return '฿' + Number(num).toLocaleString('th-TH');
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 2600);
}

function openModal(id) {
  document.getElementById(id).hidden = false;
}

function closeModal(id) {
  document.getElementById(id).hidden = true;
}

function requireAdmin(actionFn) {
  if (isAdmin) {
    actionFn();
    return;
  }
  pendingAdminAction = actionFn;
  document.getElementById('pinInput').value = '';
  document.getElementById('pinError').hidden = true;
  openModal('pinModal');
  setTimeout(() => document.getElementById('pinInput').focus(), 50);
}

function updateAdminUI() {
  const badge = document.getElementById('modeBadge');
  const btnText = document.getElementById('adminBtnText');
  if (isAdmin) {
    badge.classList.add('admin-active');
    badge.innerHTML = '<span class="dot"></span> โหมดแอดมิน (ปลดล็อคแล้ว)';
    btnText.textContent = 'จัดการสต็อค (Admin ✓)';
  } else {
    badge.classList.remove('admin-active');
    badge.innerHTML = '<span class="dot"></span> โหมดทดลอง (Local)';
    btnText.textContent = 'จัดการสต็อค (Admin)';
  }
}

function renderBrands() {
  const bar = document.getElementById('brandBar');
  const allNames = ['ทั้งหมด', ...state.brands.map((b) => b.name)];

  bar.innerHTML = allNames
    .map(
      (name) =>
        `<button type="button" class="brand-pill ${selectedBrand === name ? 'active' : ''}" data-brand="${name}">${name}</button>`
    )
    .join('') + `<button type="button" class="brand-pill-add" id="btnAddBrand">+ เพิ่มแบรนด์</button>`;

  bar.querySelectorAll('.brand-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedBrand = btn.dataset.brand;
      renderBrands();
      renderProducts();
    });
  });

  document.getElementById('btnAddBrand').addEventListener('click', () => {
    requireAdmin(() => {
      document.getElementById('newBrandName').value = '';
      openModal('brandModal');
    });
  });
}

function phoneSvg(color) {
  return `
    <svg class="phone-svg" viewBox="0 0 64 112" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="56" height="104" rx="12" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="4"/>
      <rect x="10" y="14" width="44" height="82" rx="6" fill="${color}" fill-opacity="0.85"/>
      <rect x="24" y="8" width="16" height="3" rx="1.5" fill="#0f172a"/>
      <circle cx="32" cy="52" r="10" fill="#ffffff" fill-opacity="0.25"/>
      <path d="M27.5 52L30.5 55L36.5 49" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="22" y="72" width="20" height="3" rx="1.5" fill="#ffffff" fill-opacity="0.7"/>
    </svg>
  `;
}

function renderProducts() {
  const grid = document.getElementById('productGrid');
  const q = searchQuery.trim().toLowerCase();

  const filtered = state.products.filter((p) => {
    const matchBrand = selectedBrand === 'ทั้งหมด' || p.brand.toLowerCase() === selectedBrand.toLowerCase();
    const matchSearch =
      !q ||
      p.brand.toLowerCase().includes(q) ||
      p.model.toLowerCase().includes(q) ||
      p.spec.toLowerCase().includes(q);
    return matchBrand && matchSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state">ไม่พบสินค้าที่ตรงกับเงื่อนไขการค้นหา</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const color = getBrandColor(p.brand);
      let stockClass = 'stock-ok';
      let stockText = `มีสินค้า ${p.stock} เครื่อง`;
      if (p.stock === 0) {
        stockClass = 'stock-out';
        stockText = 'สินค้าหมด';
      } else if (p.stock <= 2) {
        stockClass = 'stock-low';
        stockText = `ใกล้หมด (${p.stock} เครื่อง)`;
      }

      return `
        <article class="product-card">
          <div class="phone-preview">${phoneSvg(color)}</div>
          <div class="card-info">
            <span class="card-brand">${p.brand}</span>
            <h2 class="card-model">${p.model}</h2>
            <p class="card-spec">${p.spec}</p>
            <div class="card-price">${formatPrice(p.price)}</div>
          </div>
          <div class="card-footer">
            <span class="stock-badge ${stockClass}">${stockText}</span>
            <button type="button" class="btn-order" data-id="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>+ สั่งซื้อ</button>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('.btn-order').forEach((btn) => {
    btn.addEventListener('click', () => addToCart(Number(btn.dataset.id)));
  });
}

function addToCart(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product || product.stock <= 0) return;

  const existing = cart.find((item) => item.id === productId);
  const currentQty = existing ? existing.qty : 0;
  if (currentQty >= product.stock) {
    showToast(`สินค้า ${product.model} มีในสต็อคเพียง ${product.stock} เครื่อง`);
    return;
  }

  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id: product.id, qty: 1 });
  }
  updateCartCount();
  showToast(`เพิ่ม ${product.model} ลงตะกร้าแล้ว`);
  sendTelegramMessage(
    `🛒 <b>มีคนกดปุ่ม + สั่งซื้อ</b>\n` +
      `📱 รุ่น: ${product.brand} ${product.model}\n` +
      `🎨 รายละเอียด: ${product.spec}\n` +
      `💰 ราคา: ${formatPrice(product.price)}\n` +
      `📦 สต็อคคงเหลือ: ${product.stock} เครื่อง\n` +
      `🕒 เวลา: ${nowThaiTime()}`
  );
}

function updateCartCount() {
  const total = cart.reduce((sum, item) => sum + item.qty, 0);
  document.getElementById('cartCount').textContent = total;
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const totalEl = document.getElementById('cartTotal');

  if (cart.length === 0) {
    container.innerHTML = `<p class="modal-desc" style="text-align:center; padding: 24px 0;">ยังไม่มีสินค้าในตะกร้า</p>`;
    totalEl.textContent = '฿0';
    return;
  }

  let total = 0;
  container.innerHTML = cart
    .map((item) => {
      const p = state.products.find((prod) => prod.id === item.id);
      if (!p) return '';
      const sub = p.price * item.qty;
      total += sub;
      return `
        <div class="cart-row">
          <div class="cart-row-info">
            <strong>${p.model}</strong>
            <span>${p.spec} · ${formatPrice(p.price)} x ${item.qty}</span>
          </div>
          <div class="stock-controls">
            <button type="button" class="btn-step" data-cart-dec="${p.id}">-</button>
            <span>${item.qty}</span>
            <button type="button" class="btn-step" data-cart-inc="${p.id}">+</button>
          </div>
        </div>
      `;
    })
    .join('');

  totalEl.textContent = formatPrice(total);

  container.querySelectorAll('[data-cart-dec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.cartDec);
      const idx = cart.findIndex((c) => c.id === id);
      if (idx !== -1) {
        cart[idx].qty -= 1;
        if (cart[idx].qty <= 0) cart.splice(idx, 1);
        updateCartCount();
        renderCart();
      }
    });
  });

  container.querySelectorAll('[data-cart-inc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      addToCart(Number(btn.dataset.cartInc));
      renderCart();
    });
  });
}

function renderAdminStockList() {
  if (!isAdmin) return;
  const list = document.getElementById('adminStockList');
  list.innerHTML = state.products
    .map(
      (p) => `
      <div class="admin-row">
        <div class="admin-row-info">
          <strong>${p.brand} · ${p.model}</strong>
          <span>${p.spec} · ${formatPrice(p.price)}</span>
        </div>
        <div class="stock-controls">
          <button type="button" class="btn-step" data-dec="${p.id}">-</button>
          <input type="number" class="stock-input" min="0" value="${p.stock}" data-input="${p.id}" />
          <button type="button" class="btn-step" data-inc="${p.id}">+</button>
        </div>
      </div>
    `
    )
    .join('');

  list.querySelectorAll('[data-dec]').forEach((btn) => {
    btn.addEventListener('click', () => adjustStock(Number(btn.dataset.dec), -1));
  });
  list.querySelectorAll('[data-inc]').forEach((btn) => {
    btn.addEventListener('click', () => adjustStock(Number(btn.dataset.inc), 1));
  });
  list.querySelectorAll('[data-input]').forEach((inp) => {
    inp.addEventListener('change', () => {
      if (!isAdmin) return;
      const id = Number(inp.dataset.input);
      const val = Math.max(0, parseInt(inp.value, 10) || 0);
      const prod = state.products.find((p) => p.id === id);
      if (prod) {
        prod.stock = val;
        saveState();
        renderProducts();
        renderAdminStockList();
      }
    });
  });
}

function adjustStock(productId, delta) {
  if (!isAdmin) {
    showToast('ต้องเข้าสู่ระบบแอดมินก่อนแก้ไขสต็อค');
    return;
  }
  const prod = state.products.find((p) => p.id === productId);
  if (!prod) return;
  prod.stock = Math.max(0, prod.stock + delta);
  saveState();
  renderProducts();
  renderAdminStockList();
}

function populateBrandSelect() {
  const select = document.getElementById('prodBrand');
  select.innerHTML = state.brands.map((b) => `<option value="${b.name}">${b.name}</option>`).join('');
}

// Event Listeners
document.getElementById('searchInput').addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderProducts();
});

document.getElementById('btnAdmin').addEventListener('click', () => {
  requireAdmin(() => {
    const tg = loadTelegramConfig();
    document.getElementById('tgToken').value = tg.token || '';
    document.getElementById('tgChatId').value = tg.chatId || '';
    renderAdminStockList();
    openModal('adminModal');
  });
});

document.getElementById('btnTestTelegram').addEventListener('click', async () => {
  if (!isAdmin) return;
  const token = document.getElementById('tgToken').value.trim();
  const chatId = document.getElementById('tgChatId').value.trim();
  saveTelegramConfig(token, chatId);
  if (!token || !chatId) {
    showToast('กรุณากรอก Bot Token และ Chat ID');
    return;
  }
  const ok = await sendTelegramMessage(`✅ <b>ทดสอบการแจ้งเตือนสำเร็จ</b>\n🏪 Banana Lotus Prakhonchai\n🕒 ${nowThaiTime()}`);
  showToast(ok ? 'บันทึกและส่งข้อความทดสอบไปยัง Telegram แล้ว' : 'ส่งไม่สำเร็จ กรุณาตรวจสอบ Token หรือ Chat ID');
});

document.getElementById('btnAddProduct').addEventListener('click', () => {
  requireAdmin(() => {
    populateBrandSelect();
    openModal('productModal');
  });
});

document.getElementById('adminBtnAddBrand').addEventListener('click', () => {
  requireAdmin(() => {
    document.getElementById('newBrandName').value = '';
    openModal('brandModal');
  });
});

document.getElementById('adminBtnAddProduct').addEventListener('click', () => {
  requireAdmin(() => {
    populateBrandSelect();
    openModal('productModal');
  });
});

document.getElementById('btnLogoutAdmin').addEventListener('click', () => {
  isAdmin = false;
  updateAdminUI();
  closeModal('adminModal');
  showToast('ออกจากโหมดแอดมินแล้ว');
});

document.getElementById('btnResetData').addEventListener('click', () => {
  if (!isAdmin) return;
  state = {
    brands: structuredClone(DEFAULT_BRANDS),
    products: structuredClone(DEFAULT_PRODUCTS)
  };
  saveState();
  renderBrands();
  renderProducts();
  renderAdminStockList();
  showToast('รีเซ็ตข้อมูลเริ่มต้นเรียบร้อย');
});

document.getElementById('pinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const val = document.getElementById('pinInput').value.trim();
  if (val === ADMIN_PIN) {
    isAdmin = true;
    updateAdminUI();
    closeModal('pinModal');
    showToast('เข้าสู่ระบบแอดมินสำเร็จ');
    if (typeof pendingAdminAction === 'function') {
      const fn = pendingAdminAction;
      pendingAdminAction = null;
      fn();
    }
  } else {
    document.getElementById('pinError').hidden = false;
  }
});

document.getElementById('brandForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!isAdmin) return;
  const name = document.getElementById('newBrandName').value.trim();
  const color = document.getElementById('newBrandColor').value;
  if (!name) return;

  if (state.brands.some((b) => b.name.toLowerCase() === name.toLowerCase())) {
    showToast('มีแบรนด์นี้อยู่แล้ว');
    return;
  }

  state.brands.push({ name, color });
  saveState();
  renderBrands();
  populateBrandSelect();
  closeModal('brandModal');
  showToast(`เพิ่มแบรนด์ ${name} แล้ว`);
});

document.getElementById('productForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!isAdmin) return;
  const brand = document.getElementById('prodBrand').value;
  const model = document.getElementById('prodModel').value.trim();
  const spec = document.getElementById('prodSpec').value.trim();
  const price = Math.max(0, Number(document.getElementById('prodPrice').value));
  const stock = Math.max(0, parseInt(document.getElementById('prodStock').value, 10) || 0);

  if (!model || !spec) return;

  const nextId = state.products.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  state.products.unshift({ id: nextId, brand, model, spec, price, stock });
  saveState();
  renderProducts();
  renderAdminStockList();
  e.target.reset();
  closeModal('productModal');
  showToast(`เพิ่มสินค้า ${model} แล้ว`);
});

document.getElementById('btnCart').addEventListener('click', () => {
  renderCart();
  openModal('cartModal');
});

document.getElementById('btnClearCart').addEventListener('click', () => {
  cart = [];
  updateCartCount();
  renderCart();
});

document.getElementById('btnCheckout').addEventListener('click', async () => {
  if (cart.length === 0) return;
  let total = 0;
  const lines = [];
  const itemsToCheckout = cart.map((item) => ({ ...item }));
  cart.forEach((item) => {
    const prod = state.products.find((p) => p.id === item.id);
    if (prod) {
      prod.stock = Math.max(0, prod.stock - item.qty);
      total += prod.price * item.qty;
      lines.push(`• ${prod.brand} ${prod.model} (${prod.spec}) x${item.qty} = ${formatPrice(prod.price * item.qty)}`);
    }
  });
  cart = [];
  if (window.location.protocol.startsWith('http')) {
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToCheckout })
      });
      if (res.ok) {
        state = await res.json();
      }
    } catch (e) {
      console.warn('Checkout sync failed:', e);
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateCartCount();
  renderProducts();
  closeModal('cartModal');
  showToast('สั่งซื้อสำเร็จ! ระบบได้ตัดสต็อคเรียบร้อยแล้ว');
  sendTelegramMessage(
    `✅ <b>ยืนยันคำสั่งซื้อใหม่!</b>\n` +
      `${lines.join('\n')}\n` +
      `💵 <b>ยอดรวม: ${formatPrice(total)}</b>\n` +
      `🕒 เวลา: ${nowThaiTime()}`
  );
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

// Initial render
updateAdminUI();
renderBrands();
renderProducts();
syncFromServer().then(() => notifyPageView());
setInterval(syncFromServer, 5000);

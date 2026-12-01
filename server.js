const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function ensureOrdersFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ORDERS_FILE)) {
    fs.writeFileSync(ORDERS_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

function readProducts() {
  const raw = fs.readFileSync(PRODUCTS_FILE, 'utf8');
  return JSON.parse(raw);
}

function writeProducts(products) {
  fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2), 'utf8');
}

function readOrders() {
  ensureOrdersFile();
  const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
  return JSON.parse(raw);
}

function writeOrders(orders) {
  ensureOrdersFile();
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf8');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function filterProducts(products, query) {
  let list = [...products];
  const q = (query.get('q') || '').trim().toLowerCase();
  const category = (query.get('category') || '').trim();
  const size = (query.get('size') || '').trim();
  const minPrice = Number(query.get('minPrice') || 0);
  const maxPrice = Number(query.get('maxPrice') || 0);
  const minRating = Number(query.get('minRating') || 0);
  const prime = query.get('prime') === 'true';
  const deal = query.get('deal') === 'true';
  const sort = query.get('sort') || 'featured';

  if (q) {
    list = list.filter((p) => {
      const haystack = [
        p.title,
        p.subtitle,
        p.categoryLabel,
        p.graphicTheme,
        p.description,
        ...(p.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  if (category && category !== 'all') {
    list = list.filter((p) => p.category === category);
  }
  if (size && size !== 'all') {
    list = list.filter((p) => Array.isArray(p.sizes) && p.sizes.includes(size));
  }
  if (minPrice > 0) {
    list = list.filter((p) => p.price >= minPrice);
  }
  if (maxPrice > 0) {
    list = list.filter((p) => p.price <= maxPrice);
  }
  if (minRating > 0) {
    list = list.filter((p) => p.rating >= minRating);
  }
  if (prime) {
    list = list.filter((p) => p.isPrime);
  }
  if (deal) {
    list = list.filter((p) => p.isFlashDeal);
  }

  switch (sort) {
    case 'price_asc':
      list.sort((a, b) => a.price - b.price);
      break;
    case 'price_desc':
      list.sort((a, b) => b.price - a.price);
      break;
    case 'rating':
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case 'bestseller':
      list.sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));
      break;
    default:
      list.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
      break;
  }

  return list;
}

const PROMO_CODES = {
  BOYS15: 0.15,
  DRIP10: 0.10,
};

async function handleApi(req, res, parsedUrl) {
  const pathname = parsedUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/products') {
    const products = readProducts();
    const filtered = filterProducts(products, parsedUrl.searchParams);
    return sendJson(res, 200, { products: filtered, total: filtered.length });
  }

  const productMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (req.method === 'GET' && productMatch) {
    const id = decodeURIComponent(productMatch[1]);
    const products = readProducts();
    const product = products.find((p) => p.id === id);
    if (!product) {
      return sendJson(res, 404, { error: 'المنتج غير موجود' });
    }
    return sendJson(res, 200, { product });
  }

  const reviewMatch = pathname.match(/^\/api\/products\/([^/]+)\/reviews$/);
  if (req.method === 'POST' && reviewMatch) {
    const id = decodeURIComponent(reviewMatch[1]);
    try {
      const body = await parseBody(req);
      const author = String(body.author || '').trim();
      const comment = String(body.comment || '').trim();
      const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating || 5))));

      if (!author || !comment) {
        return sendJson(res, 400, { error: 'يرجى كتابة الاسم والتعليق' });
      }

      const products = readProducts();
      const idx = products.findIndex((p) => p.id === id);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'المنتج غير موجود' });
      }

      const product = products[idx];
      const newReview = {
        id: `rev-${Date.now()}`,
        author,
        rating,
        comment,
        date: new Date().toISOString().split('T')[0],
        verified: true,
      };
      product.reviews = [newReview, ...(product.reviews || [])];
      const totalScore = product.reviews.reduce((sum, r) => sum + Number(r.rating), 0);
      product.reviewCount = product.reviews.length;
      product.rating = Number((totalScore / product.reviewCount).toFixed(1));
      products[idx] = product;
      writeProducts(products);

      return sendJson(res, 201, { product, review: newReview });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'GET' && pathname === '/api/orders') {
    const orders = readOrders();
    return sendJson(res, 200, { orders });
  }

  if (req.method === 'POST' && pathname === '/api/orders') {
    try {
      const body = await parseBody(req);
      const customer = body.customer || {};
      const items = Array.isArray(body.items) ? body.items : [];
      const promoCode = String(body.promoCode || '').trim().toUpperCase();
      const paymentMethod = String(body.paymentMethod || 'cod');

      if (!customer.name || !customer.phone || !customer.governorate || !customer.address) {
        return sendJson(res, 400, { error: 'يرجى استكمال بيانات التوصيل بالكامل' });
      }
      if (items.length === 0) {
        return sendJson(res, 400, { error: 'عربة التسوق فارغة' });
      }

      const products = readProducts();
      const resolvedItems = [];
      let subtotal = 0;

      for (const item of items) {
        const product = products.find((p) => p.id === item.productId);
        if (!product) continue;
        const qty = Math.max(1, Math.min(20, Number(item.qty || 1)));
        const lineTotal = product.price * qty;
        subtotal += lineTotal;
        resolvedItems.push({
          productId: product.id,
          title: product.title,
          image: product.image,
          size: item.size || 'M (12-14 سنة)',
          color: item.color || (product.colors && product.colors[0] ? product.colors[0].name : 'أسود'),
          price: product.price,
          qty,
          lineTotal,
        });
      }

      if (resolvedItems.length === 0) {
        return sendJson(res, 400, { error: 'لم يتم العثور على منتجات صالحة في الطلب' });
      }

      const discountRate = PROMO_CODES[promoCode] || 0;
      const discount = Math.round(subtotal * discountRate);
      const shipping = subtotal >= 1000 ? 0 : 60;
      const total = Math.max(0, subtotal - discount + shipping);

      const order = {
        id: `DZ-${Math.floor(100000 + Math.random() * 900000)}`,
        createdAt: new Date().toISOString(),
        status: 'قيد التجهيز',
        estimatedDelivery: 'خلال 24 - 48 ساعة',
        customer: {
          name: String(customer.name).trim(),
          phone: String(customer.phone).trim(),
          governorate: String(customer.governorate).trim(),
          address: String(customer.address).trim(),
        },
        paymentMethod,
        promoCode: discountRate > 0 ? promoCode : null,
        items: resolvedItems,
        subtotal,
        discount,
        shipping,
        total,
      };

      const orders = readOrders();
      orders.unshift(order);
      writeOrders(orders);

      return sendJson(res, 201, { order });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  return sendJson(res, 404, { error: 'API endpoint not found' });
}

function serveStatic(req, res, parsedUrl) {
  let reqPath = decodeURIComponent(parsedUrl.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const indexFile = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexFile, (indexErr, content) => {
        if (indexErr) {
          res.writeHead(404);
          return res.end('Not Found');
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  if (parsedUrl.pathname.startsWith('/api/')) {
    handleApi(req, res, parsedUrl);
  } else {
    serveStatic(req, res, parsedUrl);
  }
});

ensureOrdersFile();
server.listen(PORT, () => {
  console.log(`DripZone Boys Streetwear Store running at http://localhost:${PORT}`);
});

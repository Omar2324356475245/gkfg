// يعمل فقط عند فتح index.html مباشرة (file://). مع السيرفر لا يفعل أي شيء.
// الطلبات والتقييمات تتحفظ في المتصفح فقط.
(() => {
  if (location.protocol !== 'file:') return;

  const PROMO_CODES = { BOYS15: 0.15, DRIP10: 0.1 };
  const realFetch = window.fetch.bind(window);

  function load(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch {
      return fallback;
    }
  }
  const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));

  function getProducts() {
    const saved = load('dz_local_reviews', {});
    return window.DZ_PRODUCTS.map((p) => {
      const product = { ...p };
      if (saved[p.id]) {
        product.reviews = [...saved[p.id], ...(p.reviews || [])];
        const score = product.reviews.reduce((s, r) => s + Number(r.rating), 0);
        product.reviewCount = product.reviews.length;
        product.rating = Number((score / product.reviewCount).toFixed(1));
      }
      return product;
    });
  }

  const reply = (status, payload) =>
    new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });

  function addReview(id, body) {
    const author = String(body.author || '').trim();
    const comment = String(body.comment || '').trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating || 5))));
    if (!author || !comment) return reply(400, { error: 'يرجى كتابة الاسم والتعليق' });
    if (!getProducts().some((p) => p.id === id)) return reply(404, { error: 'المنتج غير موجود' });

    const review = {
      id: `rev-${Date.now()}`, author, rating, comment,
      date: new Date().toISOString().split('T')[0], verified: true,
    };
    const saved = load('dz_local_reviews', {});
    saved[id] = [review, ...(saved[id] || [])];
    save('dz_local_reviews', saved);
    return reply(201, { product: getProducts().find((p) => p.id === id), review });
  }

  function createOrder(body) {
    const c = body.customer || {};
    if (!c.name || !c.phone || !c.governorate || !c.address) {
      return reply(400, { error: 'يرجى استكمال بيانات التوصيل بالكامل' });
    }
    const products = getProducts();
    const items = (body.items || []).flatMap((item) => {
      const p = products.find((x) => x.id === item.productId);
      if (!p) return [];
      const qty = Math.max(1, Math.min(20, Number(item.qty || 1)));
      return [{
        productId: p.id, title: p.title, image: p.image,
        size: item.size || 'M (12-14 سنة)',
        color: item.color || (p.colors && p.colors[0] ? p.colors[0].name : 'أسود'),
        price: p.price, qty, lineTotal: p.price * qty,
      }];
    });
    if (!items.length) return reply(400, { error: 'عربة التسوق فارغة' });

    const promo = String(body.promoCode || '').trim().toUpperCase();
    const rate = PROMO_CODES[promo] || 0;
    const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
    const discount = Math.round(subtotal * rate);
    const shipping = subtotal >= 1000 ? 0 : 60;
    const order = {
      id: `DZ-${Math.floor(100000 + Math.random() * 900000)}`,
      createdAt: new Date().toISOString(),
      status: 'قيد التجهيز',
      estimatedDelivery: 'خلال 24 - 48 ساعة',
      customer: c,
      paymentMethod: body.paymentMethod || 'cod',
      promoCode: rate ? promo : null,
      items, subtotal, discount, shipping,
      total: subtotal - discount + shipping,
    };
    save('dz_local_orders', [order, ...load('dz_local_orders', [])]);
    return reply(201, { order });
  }

  window.fetch = async (url, options = {}) => {
    if (typeof url !== 'string' || !url.startsWith('/api/')) return realFetch(url, options);
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : {};

    if (url === '/api/products' && method === 'GET') {
      const products = getProducts().sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
      return reply(200, { products, total: products.length });
    }
    const review = url.match(/^\/api\/products\/([^/]+)\/reviews$/);
    if (review && method === 'POST') return addReview(decodeURIComponent(review[1]), body);
    if (url === '/api/orders' && method === 'GET') return reply(200, { orders: load('dz_local_orders', []) });
    if (url === '/api/orders' && method === 'POST') return createOrder(body);
    return reply(404, { error: 'API endpoint not found' });
  };
})();

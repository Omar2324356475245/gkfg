(() => {
  const PROMOS = { BOYS15: 0.15, DRIP10: 0.1 };
  const FREE_SHIPPING_THRESHOLD = 1000;
  const SHIPPING_FEE = 60;

  const CATEGORY_NAMES = {
    all: 'كل ملابس الأولاد والهوديز',
    hoodies: 'هوديز أولادي برسومات وجرافيك',
    tshirts: 'تيشيرتات جرافيك وأوفرسايز',
    jackets: 'جواكت فاريستي وبومبر للأولاد',
    pants: 'بناطيل كارجو وستريت وير',
    accessories: 'كابات سناب باك وإكسسوارات',
  };

  const state = {
    allProducts: [],
    filteredProducts: [],
    cart: JSON.parse(localStorage.getItem('dz_cart') || '[]'),
    wishlist: JSON.parse(localStorage.getItem('dz_wishlist') || '[]'),
    promoCode: localStorage.getItem('dz_promo') || '',
    city: localStorage.getItem('dz_city') || 'القاهرة',
    wishlistOnly: false,
    filters: {
      q: '',
      category: 'all',
      size: 'all',
      minPrice: 0,
      maxPrice: 0,
      minRating: 0,
      prime: false,
      deal: false,
      sort: 'featured',
    },
    selectedSizesPerCard: {},
    heroIndex: 0,
    activeProduct: null,
    modalSelectedSize: '',
    modalSelectedColor: '',
    modalQty: 1,
    paymentMethod: 'cod',
  };

  // ==================== HELPERS ====================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatEgp(amount) {
    return `${Number(amount).toLocaleString('ar-EG')} ج.م`;
  }

  function renderStars(rating) {
    const full = Math.floor(rating);
    const half = rating - full >= 0.4 ? 1 : 0;
    const empty = Math.max(0, 5 - full - half);
    return '★'.repeat(full) + (half ? '⯨' : '') + '☆'.repeat(empty);
  }

  function calcDiscountPct(price, originalPrice) {
    if (!originalPrice || originalPrice <= price) return 0;
    return Math.round(((originalPrice - price) / originalPrice) * 100);
  }

  function showToast(message) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function saveState() {
    localStorage.setItem('dz_cart', JSON.stringify(state.cart));
    localStorage.setItem('dz_wishlist', JSON.stringify(state.wishlist));
    localStorage.setItem('dz_promo', state.promoCode);
    localStorage.setItem('dz_city', state.city);
  }

  // ==================== API CALLS ====================
  async function loadProducts() {
    const res = await fetch('/api/products');
    const data = await res.json();
    state.allProducts = data.products || [];
    applyFiltersAndRender();
    renderDealsStrip();
  }

  // ==================== HERO & COUNTDOWN ====================
  function initHeroCarousel() {
    const slides = document.querySelectorAll('.hero-slide');
    const dots = document.querySelectorAll('.hero-dots .dot');

    function goToSlide(idx) {
      state.heroIndex = (idx + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('active', i === state.heroIndex));
      dots.forEach((d, i) => d.classList.toggle('active', i === state.heroIndex));
    }

    document.getElementById('heroPrevBtn').addEventListener('click', () => goToSlide(state.heroIndex - 1));
    document.getElementById('heroNextBtn').addEventListener('click', () => goToSlide(state.heroIndex + 1));
    dots.forEach((dot) => {
      dot.addEventListener('click', () => goToSlide(Number(dot.dataset.dot)));
    });

    setInterval(() => goToSlide(state.heroIndex + 1), 6500);
  }

  function initCountdown() {
    let seconds = 4 * 3600 + 45 * 60 + 19;
    const timerEl = document.getElementById('dealTimer');
    setInterval(() => {
      seconds = seconds > 0 ? seconds - 1 : 5 * 3600;
      const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
      const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      timerEl.textContent = `${h}:${m}:${s}`;
    }, 1000);
  }

  // ==================== DEALS STRIP ====================
  function renderDealsStrip() {
    const scroller = document.getElementById('dealsScroller');
    const deals = state.allProducts.filter((p) => p.isFlashDeal);
    scroller.innerHTML = deals
      .map((p) => {
        const pct = calcDiscountPct(p.price, p.originalPrice);
        return `
          <div class="deal-card">
            <div>
              <div class="deal-img-wrap" onclick="window.appOpenProduct('${escapeHtml(p.id)}')">
                <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
              </div>
              <div class="deal-badge-row">
                <span class="deal-discount-pill">خصم ${pct}%</span>
                <span class="deal-tag-text">عرض اليوم</span>
              </div>
              <div class="deal-title" onclick="window.appOpenProduct('${escapeHtml(p.id)}')">${escapeHtml(p.title)}</div>
              <div class="deal-price-row">
                <span class="deal-price-now">${formatEgp(p.price)}</span>
                <span class="deal-price-old">${formatEgp(p.originalPrice)}</span>
              </div>
            </div>
            <button type="button" class="btn-amz-primary full-w" onclick="window.appQuickAdd('${escapeHtml(p.id)}')">
              + أضف للعربة
            </button>
          </div>
        `;
      })
      .join('');
  }

  // ==================== FILTERING & RENDERING ====================
  function applyFiltersAndRender() {
    const f = state.filters;
    let list = [...state.allProducts];

    if (state.wishlistOnly) {
      list = list.filter((p) => state.wishlist.includes(p.id));
    }

    if (f.q) {
      const q = f.q.toLowerCase();
      list = list.filter((p) => {
        const text = [p.title, p.subtitle, p.categoryLabel, p.graphicTheme, p.description, ...(p.tags || [])]
          .join(' ')
          .toLowerCase();
        return text.includes(q);
      });
    }

    if (f.category !== 'all') {
      list = list.filter((p) => p.category === f.category);
    }
    if (f.size !== 'all') {
      list = list.filter((p) => (p.sizes || []).includes(f.size));
    }
    if (f.minPrice > 0) {
      list = list.filter((p) => p.price >= f.minPrice);
    }
    if (f.maxPrice > 0) {
      list = list.filter((p) => p.price <= f.maxPrice);
    }
    if (f.minRating > 0) {
      list = list.filter((p) => p.rating >= f.minRating);
    }
    if (f.prime) {
      list = list.filter((p) => p.isPrime);
    }
    if (f.deal) {
      list = list.filter((p) => p.isFlashDeal);
    }

    switch (f.sort) {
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

    state.filteredProducts = list;
    renderCatalog();
    syncFilterControlsUI();
  }

  function syncFilterControlsUI() {
    const f = state.filters;
    document.getElementById('searchCategorySelect').value = f.category;
    document.getElementById('sortSelect').value = f.sort;
    document.getElementById('primeOnlyCheckbox').checked = f.prime;
    document.getElementById('dealsOnlyCheckbox').checked = f.deal;

    document.querySelectorAll('#categoryFilterList .filter-opt').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cat === f.category);
    });
    document.querySelectorAll('#sizeFilterGrid .size-filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.size === f.size);
    });
    document.querySelectorAll('#ratingFilterList .filter-opt').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.rating) === f.minRating);
    });
    document.getElementById('wishlistFilterBtn').classList.toggle('active', state.wishlistOnly);

    const heading = state.wishlistOnly
      ? 'قائمة المفضلة الخاصة بك ❤️'
      : CATEGORY_NAMES[f.category] || CATEGORY_NAMES.all;
    document.getElementById('catalogHeading').textContent = heading;
    document.getElementById('resultsCountText').textContent = `عرض ${state.filteredProducts.length} من أصل ${state.allProducts.length} منتج ولادي`;

    const chips = [];
    if (f.q) chips.push({ label: `بحث: "${f.q}"`, clear: () => { state.filters.q = ''; document.getElementById('searchInput').value = ''; } });
    if (f.category !== 'all') chips.push({ label: CATEGORY_NAMES[f.category], clear: () => { state.filters.category = 'all'; } });
    if (f.size !== 'all') chips.push({ label: `المقاس: ${f.size}`, clear: () => { state.filters.size = 'all'; } });
    if (f.deal) chips.push({ label: 'عروض اليوم 🔥', clear: () => { state.filters.deal = false; } });
    if (f.prime) chips.push({ label: 'توصيل برايم ⚡', clear: () => { state.filters.prime = false; } });
    if (state.wishlistOnly) chips.push({ label: 'المفضلة ❤️', clear: () => { state.wishlistOnly = false; } });

    const chipsEl = document.getElementById('activeChips');
    chipsEl.innerHTML = '';
    chips.forEach((chip) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'active-chip';
      btn.textContent = `${chip.label} ✕`;
      btn.addEventListener('click', () => {
        chip.clear();
        applyFiltersAndRender();
      });
      chipsEl.appendChild(btn);
    });
  }

  function renderCatalog() {
    const grid = document.getElementById('productsGrid');
    const empty = document.getElementById('emptyState');

    if (state.filteredProducts.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = state.filteredProducts
      .map((p) => {
        const discount = calcDiscountPct(p.price, p.originalPrice);
        const isWished = state.wishlist.includes(p.id);
        const selectedSize = state.selectedSizesPerCard[p.id] || (p.sizes && p.sizes[0]) || 'M';
        const badgeClass = p.badge && p.badge.includes('عرض') ? 'badge-deal' : p.badge && p.badge.includes('مبيعاً') ? 'badge-best' : '';

        return `
          <article class="product-card">
            <div class="card-media" onclick="window.appOpenProduct('${escapeHtml(p.id)}')">
              <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" loading="lazy" />
              ${p.badge ? `<span class="card-badge ${badgeClass}">${escapeHtml(p.badge)}</span>` : ''}
              <button
                type="button"
                class="wishlist-heart-btn ${isWished ? 'active' : ''}"
                onclick="event.stopPropagation(); window.appToggleWishlist('${escapeHtml(p.id)}')"
                aria-label="إضافة للمفضلة"
              >${isWished ? '❤️' : '🤍'}</button>
            </div>
            <div class="card-body">
              <div class="card-theme-tag">${escapeHtml(p.graphicTheme)} • ولادي</div>
              <h3 class="card-title" onclick="window.appOpenProduct('${escapeHtml(p.id)}')">${escapeHtml(p.title)}</h3>
              <div class="card-rating-row">
                <span class="stars">${renderStars(p.rating)}</span>
                <span class="review-num">${p.rating} (${p.reviewCount})</span>
                <span class="sold-num">• +${p.soldCount} مبيعاً</span>
              </div>
              <div class="card-price-row">
                <span class="price-now">${Number(p.price).toLocaleString('ar-EG')} <span class="price-currency">ج.م</span></span>
                ${p.originalPrice > p.price ? `<span class="price-old">${formatEgp(p.originalPrice)}</span>` : ''}
                ${discount > 0 ? `<span class="discount-off">وفّر ${discount}%</span>` : ''}
              </div>
              <div class="prime-delivery-note">⚡ برايم • التوصيل إلى ${escapeHtml(state.city)} غداً</div>
              <div class="quick-size-row">
                ${(p.sizes || [])
                  .slice(0, 4)
                  .map((s) => {
                    const shortLabel = s.split(' ')[0];
                    return `<button type="button" class="quick-size-btn ${selectedSize === s ? 'active' : ''}" onclick="window.appSelectCardSize('${escapeHtml(p.id)}', '${escapeHtml(s)}')">${escapeHtml(shortLabel)}</button>`;
                  })
                  .join('')}
              </div>
              <div class="card-actions">
                <button type="button" class="btn-amz-primary full-w" onclick="window.appQuickAdd('${escapeHtml(p.id)}')">
                  أضف إلى العربة
                </button>
                <button type="button" class="btn-details-mini" onclick="window.appOpenProduct('${escapeHtml(p.id)}')">
                  التفاصيل
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ==================== CART LOGIC ====================
  function addToCart(product, size, color, qty = 1) {
    const chosenSize = size || (product.sizes && product.sizes[0]) || 'M (12-14 سنة)';
    const chosenColor = color || (product.colors && product.colors[0] && product.colors[0].name) || 'أسود';
    const existing = state.cart.find(
      (item) => item.productId === product.id && item.size === chosenSize && item.color === chosenColor
    );
    if (existing) {
      existing.qty = Math.min(20, existing.qty + qty);
    } else {
      state.cart.push({
        productId: product.id,
        title: product.title,
        image: product.image,
        price: product.price,
        size: chosenSize,
        color: chosenColor,
        qty,
      });
    }
    saveState();
    renderCartUI();
    showToast(`تمت إضافة "${product.title.slice(0, 34)}..." إلى العربة`);
  }

  function computeCartTotals() {
    const subtotal = state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const count = state.cart.reduce((sum, item) => sum + item.qty, 0);
    const rate = PROMOS[state.promoCode] || 0;
    const discount = Math.round(subtotal * rate);
    const shipping = subtotal === 0 ? 0 : subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = Math.max(0, subtotal - discount + shipping);
    return { count, subtotal, discount, shipping, total };
  }

  function renderCartUI() {
    const totals = computeCartTotals();
    document.getElementById('cartCountBadge').textContent = totals.count;
    document.getElementById('drawerCartCount').textContent = totals.count;
    document.getElementById('headerCartTotal').textContent = formatEgp(totals.total);
    document.getElementById('wishlistCount').textContent = state.wishlist.length;

    // Free shipping progress
    const shipBar = document.getElementById('freeShippingBar');
    if (totals.subtotal >= FREE_SHIPPING_THRESHOLD) {
      shipBar.innerHTML = `✅ مبروك! طلبك مؤهل للشحن المجاني السريع إلى ${escapeHtml(state.city)} <div class="ship-progress-track"><div class="ship-progress-fill" style="width:100%"></div></div>`;
    } else {
      const remaining = FREE_SHIPPING_THRESHOLD - totals.subtotal;
      const pct = Math.min(100, Math.round((totals.subtotal / FREE_SHIPPING_THRESHOLD) * 100));
      shipBar.innerHTML = `أضف بـ <strong>${formatEgp(remaining)}</strong> إضافية للحصول على شحن مجاني! <div class="ship-progress-track"><div class="ship-progress-fill" style="width:${pct}%"></div></div>`;
    }

    const listEl = document.getElementById('cartItemsList');
    const footerEl = document.getElementById('cartFooter');
    if (state.cart.length === 0) {
      footerEl.classList.add('hidden');
      listEl.innerHTML = `
        <div class="cart-empty-box">
          <div style="font-size:2.4rem;margin-bottom:8px;">🛒</div>
          <h4>عربة التسوق فارغة حالياً</h4>
          <p style="font-size:0.86rem;margin-top:4px;">اختار أحلى هوديز وتيشيرتات برسومات للأولاد وأضفها هنا.</p>
        </div>
      `;
    } else {
      footerEl.classList.remove('hidden');
      listEl.innerHTML = state.cart
        .map(
          (item, index) => `
          <div class="cart-item">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" />
            <div class="cart-item-info">
              <div class="cart-item-title">${escapeHtml(item.title)}</div>
              <div class="cart-item-meta">المقاس: ${escapeHtml(item.size)} • اللون: ${escapeHtml(item.color)}</div>
              <div class="cart-item-controls">
                <div class="qty-stepper">
                  <button type="button" onclick="window.appChangeCartQty(${index}, -1)">-</button>
                  <span>${item.qty}</span>
                  <button type="button" onclick="window.appChangeCartQty(${index}, 1)">+</button>
                </div>
                <strong>${formatEgp(item.price * item.qty)}</strong>
                <button type="button" class="cart-remove-btn" onclick="window.appRemoveCartItem(${index})">حذف</button>
              </div>
            </div>
          </div>
        `
        )
        .join('');
    }

    document.getElementById('cartSubtotalVal').textContent = formatEgp(totals.subtotal);
    document.getElementById('cartShippingVal').textContent = totals.shipping === 0 ? 'مجاني ⚡' : formatEgp(totals.shipping);
    document.getElementById('cartTotalVal').textContent = formatEgp(totals.total);

    const discountRow = document.getElementById('cartDiscountRow');
    if (totals.discount > 0) {
      discountRow.classList.remove('hidden');
      document.getElementById('appliedPromoTag').textContent = state.promoCode;
      document.getElementById('cartDiscountVal').textContent = `- ${formatEgp(totals.discount)}`;
    } else {
      discountRow.classList.add('hidden');
    }
    document.getElementById('cartPromoInput').value = state.promoCode;
  }

  // ==================== PRODUCT DETAIL MODAL ====================
  function openProductModal(productId) {
    const product = state.allProducts.find((p) => p.id === productId);
    if (!product) return;

    state.activeProduct = product;
    state.modalSelectedSize = state.selectedSizesPerCard[product.id] || (product.sizes && product.sizes[0]) || 'M';
    state.modalSelectedColor = (product.colors && product.colors[0] && product.colors[0].name) || 'أسود';
    state.modalQty = 1;

    renderProductModalBody();
    document.getElementById('productModalBackdrop').classList.remove('hidden');
  }

  function renderProductModalBody() {
    const p = state.activeProduct;
    if (!p) return;
    const discount = calcDiscountPct(p.price, p.originalPrice);

    document.getElementById('productModalBody').innerHTML = `
      <div class="pd-grid">
        <div>
          <div class="pd-image-box">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
          </div>
          <div class="pd-trust-strip">
            <div class="pd-trust-pill">🧵 قطن مضمون 100%</div>
            <div class="pd-trust-pill">🎨 طباعة لا تتقشر</div>
            <div class="pd-trust-pill">🔄 استبدال 14 يوم</div>
          </div>
        </div>
        <div class="pd-info">
          <span class="card-theme-tag">${escapeHtml(p.categoryLabel)} • ${escapeHtml(p.graphicTheme)}</span>
          <h2>${escapeHtml(p.title)}</h2>
          <p class="pd-subtitle">${escapeHtml(p.subtitle)}</p>
          <div class="card-rating-row">
            <span class="stars">${renderStars(p.rating)}</span>
            <span class="review-num">${p.rating} من 5 (${p.reviewCount} تقييم)</span>
            <span class="sold-num">• متوفر في المخزون ✅</span>
          </div>

          <div class="pd-price-box">
            <div class="card-price-row">
              <span class="price-now">${formatEgp(p.price)}</span>
              ${p.originalPrice > p.price ? `<span class="price-old">${formatEgp(p.originalPrice)}</span>` : ''}
              ${discount > 0 ? `<span class="discount-off">خصم ${discount}%</span>` : ''}
            </div>
            <div class="prime-delivery-note" style="margin-bottom:0">
              ⚡ توصيل مجاني مع برايم للطلبات فوق 1000 ج.م — يصل إلى ${escapeHtml(state.city)} خلال 24-48 ساعة
            </div>
          </div>

          <div class="pd-option-group">
            <label>اللون المتاح: <span>${escapeHtml(state.modalSelectedColor)}</span></label>
            <div class="pd-chips">
              ${(p.colors || [])
                .map(
                  (c) => `
                  <button type="button" class="pd-chip ${state.modalSelectedColor === c.name ? 'active' : ''}" onclick="window.appSetModalColor('${escapeHtml(c.name)}')">
                    <span class="color-dot" style="background:${escapeHtml(c.hex)}"></span>
                    ${escapeHtml(c.name)}
                  </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="pd-option-group">
            <label>اختر المقاس (ولادي):</label>
            <div class="pd-chips">
              ${(p.sizes || [])
                .map(
                  (s) => `
                  <button type="button" class="pd-chip ${state.modalSelectedSize === s ? 'active' : ''}" onclick="window.appSetModalSize('${escapeHtml(s)}')">
                    ${escapeHtml(s)}
                  </button>`
                )
                .join('')}
            </div>
          </div>

          <ul class="pd-specs-list">
            <li><strong>الخامة:</strong> ${escapeHtml(p.material)}</li>
            <li><strong>تكنولوجيا الطباعة:</strong> ${escapeHtml(p.printTech)}</li>
            <li><strong>الوصف:</strong> ${escapeHtml(p.description)}</li>
          </ul>

          <div class="pd-cta-row">
            <div class="qty-stepper">
              <button type="button" onclick="window.appSetModalQty(-1)">-</button>
              <span id="modalQtyVal">${state.modalQty}</span>
              <button type="button" onclick="window.appSetModalQty(1)">+</button>
            </div>
            <button type="button" class="btn-amz-primary" style="flex:1" onclick="window.appAddModalToCart(false)">
              🛒 أضف إلى العربة
            </button>
            <button type="button" class="btn-amz-buy" style="flex:1" onclick="window.appAddModalToCart(true)">
              ⚡ اشترِ الآن
            </button>
          </div>

          <details class="size-guide-box">
            <summary style="cursor:pointer;font-weight:800;">📏 دليل مقاسات الأولاد (حسب السن والطول)</summary>
            <table>
              <thead><tr><th>المقاس</th><th>السن التقريبي</th><th>الطول (سم)</th><th>عرض الصدر</th></tr></thead>
              <tbody>
                <tr><td>XS</td><td>8 - 10 سنين</td><td>128 - 140</td><td>43 سم</td></tr>
                <tr><td>S</td><td>10 - 12 سنة</td><td>140 - 152</td><td>47 سم</td></tr>
                <tr><td>M</td><td>12 - 14 سنة</td><td>152 - 164</td><td>51 سم</td></tr>
                <tr><td>L</td><td>شبابي (15+)</td><td>164 - 175</td><td>55 سم</td></tr>
              </tbody>
            </table>
          </details>
        </div>
      </div>

      <div class="pd-reviews-section">
        <h3>⭐ تقييمات العملاء (${p.reviewCount})</h3>
        <div class="reviews-grid">
          <div class="review-form-box">
            <h4 style="margin-bottom:8px;">أضف تقييمك لهذا المنتج</h4>
            <form id="reviewSubmitForm">
              <input type="text" id="revAuthorInput" placeholder="اسمك (مثال: محمد أشرف)" required />
              <select id="revRatingInput">
                <option value="5">★★★★★ ممتاز (5/5)</option>
                <option value="4">★★★★☆ جيد جداً (4/5)</option>
                <option value="3">★★★☆☆ جيد (3/5)</option>
                <option value="2">★★☆☆☆ مقبول (2/5)</option>
                <option value="1">★☆☆☆☆ ضعيف (1/5)</option>
              </select>
              <textarea id="revCommentInput" rows="3" placeholder="اكتب رأيك في الخامة والمقاس والرسمة..." required></textarea>
              <button type="submit" class="btn-amz-primary full-w">نشر التقييم</button>
            </form>
          </div>
          <div>
            ${(p.reviews || [])
              .map(
                (r) => `
                <div class="review-card">
                  <div class="review-card-head">
                    <strong>👤 ${escapeHtml(r.author)}</strong>
                    <span class="stars">${renderStars(r.rating)}</span>
                  </div>
                  <div class="verified-badge">✔ عملية شراء مؤكدة • ${escapeHtml(r.date)}</div>
                  <p style="font-size:0.88rem;margin-top:4px;">${escapeHtml(r.comment)}</p>
                </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('reviewSubmitForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const author = document.getElementById('revAuthorInput').value.trim();
      const rating = Number(document.getElementById('revRatingInput').value);
      const comment = document.getElementById('revCommentInput').value.trim();

      const res = await fetch(`/api/products/${encodeURIComponent(p.id)}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, rating, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'تعذر حفظ التقييم');
        return;
      }

      const idx = state.allProducts.findIndex((item) => item.id === p.id);
      if (idx !== -1) state.allProducts[idx] = data.product;
      state.activeProduct = data.product;
      renderProductModalBody();
      applyFiltersAndRender();
      showToast('شكراً! تم نشر تقييمك بنجاح ⭐');
    });
  }

  // ==================== CHECKOUT & ORDERS ====================
  function openCheckoutModal() {
    if (state.cart.length === 0) {
      showToast('عربة التسوق فارغة!');
      return;
    }
    const totals = computeCartTotals();
    document.getElementById('checkoutModalBody').innerHTML = `
      <h2>💳 إتمام الطلب — دريب زون</h2>
      <p style="font-size:0.86rem;color:var(--text-muted)">املأ بيانات التوصيل واضغط تأكيد الطلب</p>
      <form id="checkoutForm">
        <div class="checkout-form-grid">
          <div class="checkout-field">
            <label>الاسم بالكامل</label>
            <input type="text" id="chkName" placeholder="مثال: كريم أحمد" required />
          </div>
          <div class="checkout-field">
            <label>رقم الموبايل</label>
            <input type="tel" id="chkPhone" placeholder="01xxxxxxxxx" required />
          </div>
          <div class="checkout-field">
            <label>المحافظة</label>
            <select id="chkGov">
              ${['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا', 'أسيوط']
                .map((g) => `<option value="${g}" ${state.city === g ? 'selected' : ''}>${g}</option>`)
                .join('')}
            </select>
          </div>
          <div class="checkout-field">
            <label>كود الخصم (اختياري)</label>
            <input type="text" id="chkPromo" value="${escapeHtml(state.promoCode)}" placeholder="BOYS15" />
          </div>
          <div class="checkout-field full">
            <label>العنوان بالتفصيل</label>
            <input type="text" id="chkAddress" placeholder="الشارع، رقم العمارة، الدور، الشقة، علامة مميزة" required />
          </div>
        </div>

        <label style="font-weight:800;font-size:0.88rem;">طريقة الدفع</label>
        <div class="payment-methods" id="paymentMethodsBox">
          <button type="button" class="pay-option ${state.paymentMethod === 'cod' ? 'active' : ''}" data-pay="cod">💵 الدفع عند الاستلام</button>
          <button type="button" class="pay-option ${state.paymentMethod === 'vodafone' ? 'active' : ''}" data-pay="vodafone">📱 محفظة إلكترونية</button>
          <button type="button" class="pay-option ${state.paymentMethod === 'card' ? 'active' : ''}" data-pay="card">💳 بطاقة بنكية</button>
        </div>

        <div class="pd-price-box">
          <div class="summary-line"><span>عدد القطع:</span><strong>${totals.count}</strong></div>
          <div class="summary-line"><span>المجموع الفرعي:</span><strong>${formatEgp(totals.subtotal)}</strong></div>
          ${totals.discount > 0 ? `<div class="summary-line discount-line"><span>الخصم (${escapeHtml(state.promoCode)}):</span><strong>- ${formatEgp(totals.discount)}</strong></div>` : ''}
          <div class="summary-line"><span>مصاريف الشحن:</span><strong>${totals.shipping === 0 ? 'مجاني ⚡' : formatEgp(totals.shipping)}</strong></div>
          <div class="summary-line total-line"><span>الإجمالي المطلوب عند الاستلام:</span><strong>${formatEgp(totals.total)}</strong></div>
        </div>

        <button type="submit" class="btn-amz-buy full-w" style="padding:12px;font-size:1rem;">
          ✅ تأكيد وإرسال الطلب الآن
        </button>
      </form>
    `;

    document.querySelectorAll('#paymentMethodsBox .pay-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.paymentMethod = btn.dataset.pay;
        document.querySelectorAll('#paymentMethodsBox .pay-option').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const promoCode = document.getElementById('chkPromo').value.trim().toUpperCase();
      const payload = {
        customer: {
          name: document.getElementById('chkName').value.trim(),
          phone: document.getElementById('chkPhone').value.trim(),
          governorate: document.getElementById('chkGov').value,
          address: document.getElementById('chkAddress').value.trim(),
        },
        paymentMethod: state.paymentMethod,
        promoCode,
        items: state.cart,
      };

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'حدث خطأ أثناء إتمام الطلب');
        return;
      }

      const order = data.order;
      state.cart = [];
      saveState();
      renderCartUI();
      closeCartDrawer();

      document.getElementById('checkoutModalBody').innerHTML = `
        <div style="text-align:center;padding:24px 10px;">
          <div style="font-size:3rem;margin-bottom:8px;">🎉</div>
          <h2 style="color:var(--amz-green);margin-bottom:6px;">تم تأكيد طلبك بنجاح!</h2>
          <p style="margin-bottom:14px;">رقم الطلب: <strong>#${escapeHtml(order.id)}</strong> • التوصيل المتوقع: <strong>${escapeHtml(order.estimatedDelivery)}</strong></p>
          <div class="pd-price-box" style="text-align:right;">
            <p><strong>العميل:</strong> ${escapeHtml(order.customer.name)} (${escapeHtml(order.customer.phone)})</p>
            <p><strong>العنوان:</strong> ${escapeHtml(order.customer.governorate)} - ${escapeHtml(order.customer.address)}</p>
            <p><strong>الإجمالي:</strong> ${formatEgp(order.total)}</p>
          </div>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:14px;">
            <button type="button" class="btn-amz-primary" onclick="document.getElementById('checkoutModalBackdrop').classList.add('hidden'); window.appOpenOrdersModal();">
              📦 عرض سجل طلباتي
            </button>
            <button type="button" class="btn-details-mini" onclick="document.getElementById('checkoutModalBackdrop').classList.add('hidden');">
              العودة للتسوق
            </button>
          </div>
        </div>
      `;
    });

    document.getElementById('checkoutModalBackdrop').classList.remove('hidden');
  }

  async function openOrdersModal() {
    document.getElementById('ordersModalBackdrop').classList.remove('hidden');
    const bodyEl = document.getElementById('ordersModalBody');
    bodyEl.innerHTML = '<p>جاري تحميل الطلبات...</p>';

    const res = await fetch('/api/orders');
    const data = await res.json();
    const orders = data.orders || [];

    if (orders.length === 0) {
      bodyEl.innerHTML = `
        <div style="text-align:center;padding:30px;">
          <div style="font-size:2.2rem;">📦</div>
          <h4>لا توجد طلبات مسجلة حتى الآن</h4>
          <p style="font-size:0.86rem;color:var(--text-muted)">أضف منتجات لعربة التسوق وأتمم الطلب ليظهر هنا فوراً.</p>
        </div>
      `;
      return;
    }

    bodyEl.innerHTML = orders
      .map(
        (o) => `
        <div class="order-card">
          <div class="order-card-head">
            <div><strong>طلب رقم #${escapeHtml(o.id)}</strong> • ${new Date(o.createdAt).toLocaleDateString('ar-EG')}</div>
            <span class="order-status-pill">${escapeHtml(o.status)}</span>
          </div>
          <p style="font-size:0.84rem;margin-bottom:8px;">
            📍 ${escapeHtml(o.customer.governorate)} - ${escapeHtml(o.customer.address)} | 📞 ${escapeHtml(o.customer.phone)}
          </p>
          <div style="font-size:0.84rem;margin-bottom:8px;">
            ${o.items.map((it) => `• ${escapeHtml(it.title)} (${escapeHtml(it.size)}) × ${it.qty}`).join('<br/>')}
          </div>
          <div style="display:flex;justify-content:space-between;font-weight:800;font-size:0.9rem;">
            <span>التوصيل: ${escapeHtml(o.estimatedDelivery)}</span>
            <span>الإجمالي: ${formatEgp(o.total)}</span>
          </div>
        </div>
      `
      )
      .join('');
  }

  // ==================== SEARCH & SUGGESTIONS ====================
  function initSearch() {
    const input = document.getElementById('searchInput');
    const suggestions = document.getElementById('searchSuggestions');
    const catSelect = document.getElementById('searchCategorySelect');

    input.addEventListener('input', () => {
      const val = input.value.trim().toLowerCase();
      if (!val) {
        suggestions.classList.add('hidden');
        return;
      }
      const matches = state.allProducts
        .filter((p) => (p.title + ' ' + p.graphicTheme + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(val))
        .slice(0, 5);

      if (matches.length === 0) {
        suggestions.classList.add('hidden');
        return;
      }

      suggestions.innerHTML = matches
        .map(
          (m) => `
          <button type="button" class="suggestion-item" data-id="${escapeHtml(m.id)}">
            <img src="${escapeHtml(m.image)}" alt="" />
            <span>${escapeHtml(m.title)}</span>
            <span class="suggestion-price">${formatEgp(m.price)}</span>
          </button>`
        )
        .join('');
      suggestions.classList.remove('hidden');

      suggestions.querySelectorAll('.suggestion-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          suggestions.classList.add('hidden');
          openProductModal(btn.dataset.id);
        });
      });
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-input-wrap')) {
        suggestions.classList.add('hidden');
      }
    });

    document.getElementById('searchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      suggestions.classList.add('hidden');
      state.wishlistOnly = false;
      state.filters.q = input.value.trim();
      state.filters.category = catSelect.value;
      applyFiltersAndRender();
      document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });

    catSelect.addEventListener('change', () => {
      state.wishlistOnly = false;
      state.filters.category = catSelect.value;
      applyFiltersAndRender();
    });
  }

  // ==================== DRAWER & UI BINDINGS ====================
  function openCartDrawer() {
    document.getElementById('drawerBackdrop').classList.remove('hidden');
    document.getElementById('cartDrawer').classList.remove('hidden');
  }

  function closeCartDrawer() {
    document.getElementById('cartDrawer').classList.add('hidden');
    document.getElementById('drawerBackdrop').classList.add('hidden');
  }

  function openNavDrawer() {
    document.getElementById('drawerBackdrop').classList.remove('hidden');
    document.getElementById('navDrawer').classList.remove('hidden');
  }

  function closeNavDrawer() {
    document.getElementById('navDrawer').classList.add('hidden');
    document.getElementById('drawerBackdrop').classList.add('hidden');
  }

  function resetAllFilters() {
    state.wishlistOnly = false;
    state.filters = {
      q: '',
      category: 'all',
      size: 'all',
      minPrice: 0,
      maxPrice: 0,
      minRating: 0,
      prime: false,
      deal: false,
      sort: 'featured',
    };
    document.getElementById('searchInput').value = '';
    document.querySelectorAll('#priceFilterList .filter-opt').forEach((b, i) => b.classList.toggle('active', i === 0));
    applyFiltersAndRender();
  }

  function copyPromoAndNotify() {
    state.promoCode = 'BOYS15';
    saveState();
    renderCartUI();
    if (navigator.clipboard) {
      navigator.clipboard.writeText('BOYS15').catch(() => {});
    }
    showToast('تم نسخ وتفعيل كود الخصم BOYS15 (خصم 15%) 🎉');
  }

  function initEvents() {
    document.getElementById('selectedCityLabel').textContent = state.city;
    document.getElementById('logoHomeBtn').addEventListener('click', () => {
      resetAllFilters();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Subnav quick filters
    document.querySelectorAll('.subnav-btn[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.appFilterByCategory(btn.dataset.cat);
      });
    });

    document.querySelectorAll('.subnav-btn[data-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.quick;
        resetAllFilters();
        if (mode === 'deals') state.filters.deal = true;
        if (mode === 'bestseller') state.filters.sort = 'bestseller';
        if (mode === 'prime') state.filters.prime = true;
        applyFiltersAndRender();
        document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Sidebar filter listeners
    document.querySelectorAll('#categoryFilterList .filter-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wishlistOnly = false;
        state.filters.category = btn.dataset.cat;
        applyFiltersAndRender();
      });
    });

    document.querySelectorAll('#sizeFilterGrid .size-filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filters.size = btn.dataset.size;
        applyFiltersAndRender();
      });
    });

    document.querySelectorAll('#priceFilterList .filter-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#priceFilterList .filter-opt').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const range = btn.dataset.price;
        if (range === 'all') {
          state.filters.minPrice = 0;
          state.filters.maxPrice = 0;
        } else {
          const [min, max] = range.split('-').map(Number);
          state.filters.minPrice = min;
          state.filters.maxPrice = max;
        }
        applyFiltersAndRender();
      });
    });

    document.querySelectorAll('#ratingFilterList .filter-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filters.minRating = Number(btn.dataset.rating);
        applyFiltersAndRender();
      });
    });

    document.getElementById('primeOnlyCheckbox').addEventListener('change', (e) => {
      state.filters.prime = e.target.checked;
      applyFiltersAndRender();
    });

    document.getElementById('dealsOnlyCheckbox').addEventListener('change', (e) => {
      state.filters.deal = e.target.checked;
      applyFiltersAndRender();
    });

    document.getElementById('sortSelect').addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      applyFiltersAndRender();
    });

    document.getElementById('resetFiltersBtn').addEventListener('click', resetAllFilters);

    // Mobile filter drawer
    document.getElementById('mobileFilterBtn').addEventListener('click', () => {
      document.getElementById('filtersSidebar').classList.add('open-mobile');
    });
    document.getElementById('closeMobileFilterBtn').addEventListener('click', () => {
      document.getElementById('filtersSidebar').classList.remove('open-mobile');
    });

    // Wishlist toggle
    document.getElementById('wishlistFilterBtn').addEventListener('click', () => {
      state.wishlistOnly = !state.wishlistOnly;
      applyFiltersAndRender();
      document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });

    // Drawers & Modals
    document.getElementById('openCartBtn').addEventListener('click', openCartDrawer);
    document.getElementById('closeCartBtn').addEventListener('click', closeCartDrawer);
    document.getElementById('openDrawerMenuBtn').addEventListener('click', openNavDrawer);
    document.getElementById('closeNavDrawerBtn').addEventListener('click', closeNavDrawer);
    document.getElementById('drawerBackdrop').addEventListener('click', () => {
      closeCartDrawer();
      closeNavDrawer();
    });

    document.getElementById('applyPromoBtn').addEventListener('click', () => {
      const code = document.getElementById('cartPromoInput').value.trim().toUpperCase();
      if (!code) {
        state.promoCode = '';
        saveState();
        renderCartUI();
        return;
      }
      if (!PROMOS[code]) {
        showToast('كود الخصم غير صالح. جرب BOYS15 أو DRIP10');
        return;
      }
      state.promoCode = code;
      saveState();
      renderCartUI();
      showToast(`تم تطبيق كود ${code} بنجاح!`);
    });

    document.getElementById('proceedCheckoutBtn').addEventListener('click', openCheckoutModal);
    document.getElementById('ordersModalBtn').addEventListener('click', openOrdersModal);

    document.getElementById('closeProductModalBtn').addEventListener('click', () => {
      document.getElementById('productModalBackdrop').classList.add('hidden');
    });
    document.getElementById('closeCheckoutModalBtn').addEventListener('click', () => {
      document.getElementById('checkoutModalBackdrop').classList.add('hidden');
    });
    document.getElementById('closeOrdersModalBtn').addEventListener('click', () => {
      document.getElementById('ordersModalBackdrop').classList.add('hidden');
    });

    // Location picker
    document.getElementById('locationBtn').addEventListener('click', () => {
      document.getElementById('locationModalBackdrop').classList.remove('hidden');
    });
    document.getElementById('closeLocationModalBtn').addEventListener('click', () => {
      document.getElementById('locationModalBackdrop').classList.add('hidden');
    });
    document.querySelectorAll('#cityGrid .city-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.city === state.city);
      btn.addEventListener('click', () => {
        state.city = btn.dataset.city;
        saveState();
        document.getElementById('selectedCityLabel').textContent = state.city;
        document.querySelectorAll('#cityGrid .city-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('locationModalBackdrop').classList.add('hidden');
        renderCatalog();
        renderCartUI();
        showToast(`تم تحديث التوصيل إلى ${state.city}`);
      });
    });

    // Backdrop click close for modals
    ['productModalBackdrop', 'checkoutModalBackdrop', 'ordersModalBackdrop', 'locationModalBackdrop'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('click', (e) => {
        if (e.target === el) el.classList.add('hidden');
      });
    });

    // Hero buttons
    document.getElementById('heroShopHoodiesBtn').addEventListener('click', () => window.appFilterByCategory('hoodies'));
    document.getElementById('copyPromoHeroBtn').addEventListener('click', copyPromoAndNotify);
    document.getElementById('copyPromoCardBtn').addEventListener('click', () => {
      copyPromoAndNotify();
      window.appActivateDeals();
    });
  }

  // ==================== GLOBAL HANDLERS FOR INLINE ACTIONS ====================
  window.appOpenProduct = openProductModal;
  window.appOpenOrdersModal = openOrdersModal;
  window.appCloseNavDrawer = closeNavDrawer;
  window.appResetFilters = resetAllFilters;

  window.appFilterByCategory = (cat) => {
    state.wishlistOnly = false;
    state.filters.category = cat;
    applyFiltersAndRender();
    document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
  };

  window.appActivateDeals = () => {
    resetAllFilters();
    state.filters.deal = true;
    applyFiltersAndRender();
    document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
  };

  window.appSelectCardSize = (productId, size) => {
    state.selectedSizesPerCard[productId] = size;
    renderCatalog();
  };

  window.appQuickAdd = (productId) => {
    const product = state.allProducts.find((p) => p.id === productId);
    if (!product) return;
    const size = state.selectedSizesPerCard[productId] || (product.sizes && product.sizes[0]);
    addToCart(product, size);
  };

  window.appToggleWishlist = (productId) => {
    const idx = state.wishlist.indexOf(productId);
    if (idx === -1) {
      state.wishlist.push(productId);
      showToast('تمت الإضافة إلى قائمة المفضلة ❤️');
    } else {
      state.wishlist.splice(idx, 1);
      showToast('تمت الإزالة من المفضلة');
    }
    saveState();
    renderCartUI();
    applyFiltersAndRender();
  };

  window.appChangeCartQty = (index, delta) => {
    const item = state.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) state.cart.splice(index, 1);
    saveState();
    renderCartUI();
  };

  window.appRemoveCartItem = (index) => {
    state.cart.splice(index, 1);
    saveState();
    renderCartUI();
  };

  window.appSetModalColor = (colorName) => {
    state.modalSelectedColor = colorName;
    renderProductModalBody();
  };

  window.appSetModalSize = (size) => {
    state.modalSelectedSize = size;
    renderProductModalBody();
  };

  window.appSetModalQty = (delta) => {
    state.modalQty = Math.max(1, Math.min(20, state.modalQty + delta));
    const el = document.getElementById('modalQtyVal');
    if (el) el.textContent = state.modalQty;
  };

  window.appAddModalToCart = (buyNow) => {
    if (!state.activeProduct) return;
    addToCart(state.activeProduct, state.modalSelectedSize, state.modalSelectedColor, state.modalQty);
    document.getElementById('productModalBackdrop').classList.add('hidden');
    if (buyNow) {
      openCheckoutModal();
    } else {
      openCartDrawer();
    }
  };

  // ==================== BOOT ====================
  initHeroCarousel();
  initCountdown();
  initSearch();
  initEvents();
  renderCartUI();
  loadProducts();
})();

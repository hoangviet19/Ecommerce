'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const cards = $$('.product');

// Stable indexes preserve existing Home cart and wishlist data on either page.
const catalog = [
  {
    name: 'Essential Cotton Tee',
    description: 'Regular fit · Trắng ngà',
    color: 'Trắng ngà',
    price: 299000,
    image: 'assets/imgNhSnPhmEssentialCottonTee.png',
  },
  {
    name: 'Everyday Boxy Tee',
    description: 'Boxy fit · Đen than',
    color: 'Đen than',
    price: 329000,
    image: 'assets/imgNhSnPhmEverydayBoxyTee.png',
  },
  {
    name: 'Washed Oversized Tee',
    description: 'Oversized · Xanh sage',
    color: 'Xanh sage',
    price: 349000,
    image: 'assets/imgNhSnPhmWashedOversizedTee.png',
  },
  {
    name: 'Outside Club Graphic Tee',
    description: 'Relaxed fit · Kem cát',
    color: 'Kem cát',
    price: 389000,
    image: 'assets/imgNhSnPhmOutsideClubGraphicTee.png',
  },
];
const sizes = ['S', 'M', 'L', 'XL'];
const colors = ['Trắng ngà', 'Đen than', 'Xanh sage', 'Kem cát'];
const money = value => value.toLocaleString('vi-VN') + '₫';

const readSaved = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The interface also works when browser storage is unavailable.
  }
};

function loadCart() {
  const saved = readSaved('form-cart', []);
  if (!Array.isArray(saved)) return [];
  return saved.filter(item =>
    item && Number.isInteger(item.index) && catalog[item.index] && sizes.includes(item.size)
  ).map(item => ({
    index: item.index,
    size: item.size,
    color: colors.includes(item.color) ? item.color : catalog[item.index].color,
    quantity: Number.isInteger(item.quantity) && item.quantity > 0
      ? Math.min(item.quantity, 999)
      : 1,
  }));
}

function loadFavorites() {
  const saved = readSaved('form-favorites', []);
  return Array.isArray(saved)
    ? [...new Set(saved.filter(index => Number.isInteger(index) && catalog[index]))]
    : [];
}

let cart = loadCart();
let favorites = loadFavorites();
let activeProduct = 0;
let toastTimer;

function toast(message) {
  const element = $('#toast');
  if (!element) return;
  element.textContent = message;
  element.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('visible'), 3000);
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog && !dialog.open) dialog.showModal();
}

$$('[data-open]').forEach(button => {
  button.addEventListener('click', () => openDialog(button.dataset.open));
});

$$('[data-close]').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});

$$('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom
    ) {
      dialog.close();
    }
  });
});

$('.menu-button')?.addEventListener('click', event => {
  const isOpen = $('.header nav').classList.toggle('open');
  event.currentTarget.setAttribute('aria-expanded', String(isOpen));
});

$$('.header nav a').forEach(link => {
  link.addEventListener('click', () => {
    $('.header nav').classList.remove('open');
    $('.menu-button').setAttribute('aria-expanded', 'false');
  });
});

const normalizeSearch = text => text.toLocaleLowerCase('vi')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

function filterProducts(query = '', category = '') {
  const status = $('#filter-status');
  if (!status) return;
  let count = 0;
  const normalized = normalizeSearch(query);
  cards.forEach(card => {
    const show = (!category || card.dataset.category === category) &&
      (!normalized || normalizeSearch(card.textContent).includes(normalized));
    card.hidden = !show;
    if (show) count++;
  });
  $$('.fit-option').forEach(link => {
    link.classList.toggle('active', link.dataset.fit === category);
  });
  status.hidden = !query && !category;
  status.textContent = category
    ? category + ' · ' + count + ' sản phẩm'
    : count + ' kết quả cho “' + query + '”';
  $('#no-results').hidden = count > 0;
}

$$('[data-fit]').forEach(link => {
  link.addEventListener('click', () => filterProducts('', link.dataset.fit));
});

$$('[data-reset]').forEach(link => {
  link.addEventListener('click', () => filterProducts());
});

$('#search-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const query = $('#search').value.trim();
  if (!$('#filter-status')) {
    window.location.href = 'index.html?search=' + encodeURIComponent(query) + '#products';
    return;
  }
  filterProducts(query);
  $('#search-dialog').close();
  $('#products').scrollIntoView({ behavior: 'smooth' });
});

function favoriteIndex(button) {
  if (button.hasAttribute('data-favorite-index')) {
    return Number(button.dataset.favoriteIndex);
  }
  const card = button.closest('.product');
  return card?.hasAttribute('data-product-index')
    ? Number(card.dataset.productIndex)
    : cards.indexOf(card);
}

function renderFavorites() {
  $$('.favorite, [data-favorite-index]').forEach(button => {
    button.setAttribute('aria-pressed', String(favorites.includes(favoriteIndex(button))));
  });
}

$$('.favorite, [data-favorite-index]').forEach(button => {
  button.addEventListener('click', () => {
    const index = favoriteIndex(button);
    if (!catalog[index]) return;
    favorites = loadFavorites();
    const liked = !favorites.includes(index);
    favorites = liked ? [...favorites, index] : favorites.filter(item => item !== index);
    save('form-favorites', favorites);
    renderFavorites();
    toast(liked ? 'Đã thêm vào danh sách yêu thích.' : 'Đã bỏ khỏi danh sách yêu thích.');
  });
});

$$('[data-product]').forEach(button => {
  button.addEventListener('click', () => {
    activeProduct = Number(button.dataset.product);
    const product = catalog[activeProduct];
    if (!product) return;
    $('#product-dialog-title').textContent = product.name;
    $('#quick-image').src = product.image;
    $('#quick-image').alt = product.name;
    $('#quick-description').textContent = product.description;
    $('#quick-price').textContent = money(product.price);
    $('#size').value = '';
    openDialog('product-dialog');
  });
});

function renderCart() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  if ($('#cart-count')) $('#cart-count').textContent = '(' + count + ')';
  const container = $('#cart-items');
  if (!container) return;
  container.replaceChildren();
  if (!cart.length) {
    const text = document.createElement('p');
    text.textContent = 'Giỏ hàng của bạn đang trống.';
    container.append(text);
    return;
  }

  cart.forEach((item, index) => {
    const product = catalog[item.index];
    const row = document.createElement('div');
    row.className = 'cart-row';
    const description = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = product.name;
    const detail = document.createElement('span');
    detail.textContent = item.color + ' · Size ' + item.size + ' · Số lượng ' +
      item.quantity + ' · ' + money(product.price * item.quantity);
    const remove = document.createElement('button');
    remove.textContent = 'Xóa';
    remove.setAttribute('aria-label', 'Xóa ' + product.name);
    remove.addEventListener('click', () => {
      cart.splice(index, 1);
      save('form-cart', cart);
      renderCart();
    });
    description.append(name, detail);
    row.append(description, remove);
    container.append(row);
  });

  const total = document.createElement('p');
  total.style.marginTop = '24px';
  const amount = cart.reduce((sum, item) =>
    sum + catalog[item.index].price * item.quantity, 0
  );
  total.textContent = 'Tổng cộng: ' + money(amount);
  container.append(total);
}

function addToCart(index, size, color, quantity = 1) {
  if (
    !catalog[index] || !sizes.includes(size) || !colors.includes(color) ||
    !Number.isInteger(quantity) || quantity < 1 || quantity > 99
  ) return false;
  cart = loadCart();
  const existing = cart.find(item =>
    item.index === index && item.size === size && item.color === color
  );
  if (existing) {
    existing.quantity = Math.min(999, existing.quantity + quantity);
  } else {
    cart.push({ index, size, color, quantity });
  }
  save('form-cart', cart);
  renderCart();
  toast('Đã thêm sản phẩm vào giỏ hàng.');
  return true;
}

$('#add-cart-form')?.addEventListener('submit', event => {
  event.preventDefault();
  const product = catalog[activeProduct];
  if (addToCart(activeProduct, $('#size').value, product.color)) {
    $('#product-dialog').close();
  }
});

$('#newsletter-form')?.addEventListener('submit', event => {
  event.preventDefault();
  $('#newsletter-message').textContent =
    'Cảm ơn bạn! Đây là biểu mẫu mẫu; email chưa được gửi hoặc đăng ký.';
  $('#email').value = '';
});

const help = {
  size: [
    'Hướng dẫn chọn size',
    'Chọn sản phẩm để xem các size S, M, L và XL. Liên hệ hello@form.studio để được tư vấn số đo phù hợp.',
  ],
  shipping: [
    'Giao hàng & đổi trả',
    'FORM. giao hàng toàn quốc, miễn phí cho đơn từ 499.000₫ và hỗ trợ đổi trả trong 30 ngày. Liên hệ FORM. để được hướng dẫn chi tiết.',
  ],
  care: [
    'Hướng dẫn bảo quản',
    'Liên hệ FORM. để được hướng dẫn bảo quản phù hợp với từng sản phẩm.',
  ],
  faq: [
    'Câu hỏi thường gặp',
    'Bạn có thể lọc theo phom, xem sản phẩm và thêm vào giỏ hàng mẫu. Để được hỗ trợ đơn hàng, vui lòng liên hệ hello@form.studio.',
  ],
  privacy: [
    'Chính sách bảo mật',
    'Trang mẫu chỉ lưu giỏ hàng và danh sách yêu thích trong trình duyệt của bạn. Biểu mẫu email chưa kết nối dịch vụ đăng ký.',
  ],
  terms: [
    'Điều khoản sử dụng',
    'Đây là bản triển khai giao diện mẫu. Thanh toán và đặt hàng trực tuyến chưa được kết nối.',
  ],
};

$$('[data-help]').forEach(button => {
  button.addEventListener('click', () => {
    if (button.dataset.help === 'size' && $('#size-guide')) {
      $('#size-guide').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const content = help[button.dataset.help];
    $('#help-title').textContent = content[0];
    $('#help-copy').textContent = content[1];
    openDialog('help-dialog');
  });
});

window.addEventListener('storage', event => {
  if (event.key === 'form-cart' || event.key === null) {
    cart = loadCart();
    renderCart();
  }
  if (event.key === 'form-favorites' || event.key === null) {
    favorites = loadFavorites();
    renderFavorites();
  }
});

window.addEventListener('pageshow', () => {
  cart = loadCart();
  favorites = loadFavorites();
  renderCart();
  renderFavorites();
});

const searchQuery = new URLSearchParams(window.location.search).get('search');
if (searchQuery && $('#filter-status')) filterProducts(searchQuery);

renderCart();
renderFavorites();

// Product detail adds its own interactions through this small shared interface.
window.FormStore = { addToCart, openDialog, toast, readSaved, save };


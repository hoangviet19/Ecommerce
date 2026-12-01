'use strict';

(() => {
  const page = document.querySelector('.product-detail-page');
  if (!page) return;

  const { addToCart, openDialog, toast, readSaved, save } = window.FormStore;
  const find = selector => page.querySelector(selector);
  const findAll = selector => [...page.querySelectorAll(selector)];
  let selectedColor = 'Trắng ngà';
  let selectedSize = 'M';
  const quantityInput = find('#product-quantity');

  findAll('[data-color]').forEach(button => {
    button.addEventListener('click', () => {
      selectedColor = button.dataset.color;
      find('#selected-color').textContent = selectedColor;
      findAll('[data-color]').forEach(option => {
        option.setAttribute('aria-pressed', String(option === button));
      });
    });
  });

  function updateSizeTable() {
    const selectedColumn = ['S', 'M', 'L', 'XL'].indexOf(selectedSize) + 1;
    findAll('.pd-size-table tr').forEach(row => {
      [...row.children].forEach((cell, index) => {
        cell.classList.toggle('selected', index === selectedColumn);
      });
    });
    findAll('.pd-size-table col').forEach((column, index) => {
      column.classList.toggle('selected', index === selectedColumn);
    });
  }

  findAll('[data-size]').forEach(button => {
    button.addEventListener('click', () => {
      selectedSize = button.dataset.size;
      find('#selected-size').textContent = selectedSize;
      findAll('[data-size]').forEach(option => {
        option.setAttribute('aria-pressed', String(option === button));
      });
      updateSizeTable();
    });
  });

  function updateQuantity(value = quantityInput.value) {
    const parsed = Number(value);
    const quantity = Number.isFinite(parsed) ? Math.min(99, Math.max(1, Math.trunc(parsed))) : 1;
    quantityInput.value = quantity;
    find('#quantity-minus').disabled = quantity <= 1;
    find('#quantity-plus').disabled = quantity >= 99;
    return quantity;
  }

  find('#quantity-minus').addEventListener('click', () => {
    updateQuantity(updateQuantity() - 1);
  });

  find('#quantity-plus').addEventListener('click', () => {
    updateQuantity(updateQuantity() + 1);
  });

  quantityInput.addEventListener('change', () => updateQuantity());

  function addSelection() {
    return addToCart(0, selectedSize, selectedColor, updateQuantity());
  }

  find('#pd-add-cart').addEventListener('click', addSelection);
  find('#pd-buy-now').addEventListener('click', () => {
    if (addSelection()) openDialog('cart-dialog');
  });

  const gallery = findAll('[data-gallery] img').map(image => ({
    src: image.getAttribute('src'),
    alt: image.alt,
  }));
  const galleryDialog = find('#gallery-dialog');
  let currentImage = 0;

  function selectMobileImage(index) {
    currentImage = (index + gallery.length) % gallery.length;
    const image = gallery[currentImage];
    const main = find('.pm-main-photo img');
    main.src = image.src;
    main.alt = image.alt;
    find('.pm-image-count').textContent =
      String(currentImage + 1).padStart(2, '0') + ' / 03';
    findAll('[data-thumbnail]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.thumbnail) === currentImage));
    });
  }

  function showImage(index) {
    selectMobileImage(index);
    const image = gallery[currentImage];
    find('#pd-large-image').src = image.src;
    find('#pd-large-image').alt = image.alt;
    find('#pd-gallery-caption').textContent =
      (currentImage + 1) + ' / ' + gallery.length + ' · ' + image.alt;
  }

  findAll('[data-gallery]').forEach(button => {
    button.addEventListener('click', () => {
      showImage(Number(button.dataset.gallery));
      openDialog('gallery-dialog');
    });
  });

  findAll('[data-thumbnail]').forEach(button => {
    button.addEventListener('click', () => selectMobileImage(Number(button.dataset.thumbnail)));
  });

  find('.pm-main-photo').addEventListener('click', () => {
    showImage(currentImage);
    openDialog('gallery-dialog');
  });

  // Use the same cotton block in the two positions specified by Figma.
  const mobileQuery = window.matchMedia('(max-width: 600px)');
  const cottonBlock = find('.pd-gallery-bottom');
  function syncMobileLayout() {
    if (mobileQuery.matches) {
      find('.pd-details').prepend(cottonBlock);
    } else {
      find('.pd-gallery').append(cottonBlock);
    }
  }
  mobileQuery.addEventListener('change', syncMobileLayout);
  syncMobileLayout();

  const cartCount = find('#cart-count');
  function syncCartBadge() {
    cartCount.dataset.empty = String(cartCount.textContent.trim() === '(0)');
  }
  new MutationObserver(syncCartBadge).observe(cartCount, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  syncCartBadge();

  find('.pd-gallery-previous').addEventListener('click', () => showImage(currentImage - 1));
  find('.pd-gallery-next').addEventListener('click', () => showImage(currentImage + 1));
  galleryDialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showImage(currentImage + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });

  function loadReviews() {
    const saved = readSaved('form-product-reviews', []);
    return Array.isArray(saved) ? saved.filter(review =>
      review && typeof review.name === 'string' && typeof review.comment === 'string' &&
      Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
    ).slice(-50) : [];
  }

  function renderReviews() {
    const container = find('#pd-all-reviews');
    container.replaceChildren();
    findAll('.pd-review-grid .pd-review').forEach(review => {
      const clone = review.cloneNode(true);
      clone.classList.add('pd-dialog-review');
      container.append(clone);
    });
    for (const review of loadReviews().reverse()) {
      const element = document.createElement('article');
      element.className = 'pd-dialog-review';
      const name = document.createElement('strong');
      name.textContent = review.name.slice(0, 80);
      const rating = document.createElement('p');
      rating.textContent = review.rating + ' / 5 · Đánh giá mẫu của bạn';
      const comment = document.createElement('p');
      comment.textContent = review.comment.slice(0, 1500);
      element.append(name, rating, comment);
      container.prepend(element);
    }
  }

  find('#pd-review-from-list').addEventListener('click', () => {
    find('#all-reviews-dialog').close();
    openDialog('write-review-dialog');
  });

  find('#pd-review-form').addEventListener('submit', event => {
    event.preventDefault();
    const nameInput = find('#review-name');
    const commentInput = find('#review-comment');
    const name = nameInput.value.trim();
    const comment = commentInput.value.trim();
    if (!name || !comment) {
      const field = !name ? nameInput : commentInput;
      field.setCustomValidity('Vui lòng nhập nội dung.');
      field.reportValidity();
      return;
    }
    const reviews = loadReviews();
    reviews.push({
      name,
      comment,
      rating: Number(find('#review-rating').value),
    });
    save('form-product-reviews', reviews.slice(-50));
    event.currentTarget.reset();
    find('#write-review-dialog').close();
    renderReviews();
    toast('Đã lưu đánh giá mẫu của bạn.');
  });

  findAll('#pd-review-form input, #pd-review-form textarea').forEach(input => {
    input.addEventListener('input', () => input.setCustomValidity(''));
  });

  updateSizeTable();
  updateQuantity();
  renderReviews();
})();


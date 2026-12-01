const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function findPlaywright() {
  try { return require('playwright'); } catch {}
  const cache = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
  if (fs.existsSync(cache)) {
    for (const name of fs.readdirSync(cache)) {
      const candidate = path.join(cache, name, 'node_modules', 'playwright');
      if (fs.existsSync(candidate)) return require(candidate);
    }
  }
  throw new Error('Playwright is required to run browser verification.');
}

const { chromium } = findPlaywright();
const origin = 'http://127.0.0.1:4173';

(async () => {
  const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const browser = await chromium.launch({
    headless: true,
    ...(fs.existsSync(edge) ? { executablePath: edge } : {}),
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    const failedRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) {
        errors.push(message.text());
      }
    });
    page.on('response', response => {
      if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
        failedRequests.push(response.status() + ' ' + response.url());
      }
    });
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    if (process.argv.includes('--baseline')) {
      await page.screenshot({ path: '.home-before-1920.png', fullPage: true });
      console.log('Home baseline saved.');
      return;
    }
    await page.screenshot({ path: '.home-after-1920.png', fullPage: true });
    if (fs.existsSync('.home-before-1920.png')) {
      const identical = fs.readFileSync('.home-before-1920.png')
        .equals(fs.readFileSync('.home-after-1920.png'));
      console.log('Home screenshot unchanged:', identical);
      assert.equal(identical, true, 'Home has a visual change at 1920px');
    }

    const homeLink = page.locator('.product').first().locator('.product-view');
    assert.equal(await homeLink.getAttribute('href'), 'product-detail.html');
    assert.equal(
      await page.locator('.product').first().locator('.product-title').getAttribute('href'),
      'product-detail.html'
    );
    await page.locator('.favorite').first().click();
    await homeLink.click();
    await page.waitForURL('**/product-detail.html');
    assert.equal(await page.locator('.pd-wishlist').getAttribute('aria-pressed'), 'true');
    await page.locator('.pd-wishlist').click();
    assert.equal(await page.locator('.pd-wishlist').getAttribute('aria-pressed'), 'false');

    const assetAudit = [];
    for (const width of [1920, 1440, 1024, 820, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1080 });
      await page.goto(origin + '/product-detail.html');
      await page.evaluate(() => document.fonts.ready);
      const geometry = await page.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        height: document.body.scrollHeight,
        overflow: [...document.querySelectorAll('body *')].filter(element =>
          element.getBoundingClientRect().right > innerWidth + 1
        ).map(element => element.tagName + '.' + element.className),
        assets: [...document.images].filter(image =>
          image.getAttribute('src') && image.getBoundingClientRect().width > 0
        ).map(image => ({
          src: new URL(image.currentSrc).pathname.slice(1),
          loaded: image.complete && image.naturalWidth > 0,
          width: image.getBoundingClientRect().width,
          height: image.getBoundingClientRect().height,
          fit: getComputedStyle(image).objectFit,
          slot: image.closest('[class]')?.className,
        })),
      }));
      console.log('Product viewport:', width, 'height:', geometry.height,
        'scroll width:', geometry.scrollWidth);
      if (geometry.scrollWidth > width) console.log(geometry.overflow);
      assert.equal(geometry.scrollWidth, width, 'Horizontal overflow at ' + width);
      assert.equal(geometry.assets.every(asset => asset.loaded), true);
      for (const asset of geometry.assets) {
        assert.equal(fs.statSync(asset.src).size > 0, true);
        if (asset.src.endsWith('.svg')) {
          const root = fs.readFileSync(asset.src, 'utf8').match(/<svg[^>]+>/)[0];
          const expectedWidth = Number(root.match(/\bwidth="([^"]+)"/)[1]);
          const expectedHeight = Number(root.match(/\bheight="([^"]+)"/)[1]);
          assert.ok(Math.abs(asset.width - expectedWidth) < 0.1, asset.src + ' width');
          assert.ok(Math.abs(asset.height - expectedHeight) < 0.1, asset.src + ' height');
        }
      }
      if (width === 1920) {
        const frames = await page.evaluate(() => [
          '.pd-product', '.benefits', '.pd-details', '.pd-size-table',
          '.pd-size-table thead tr', '.pd-size-table tbody tr',
          '.pd-reviews', '.pd-review-score', '.pd-related', '.newsletter', '.footer',
        ].map(selector => {
          const rect = document.querySelector(selector).getBoundingClientRect();
          return { selector, top: rect.top, height: rect.height };
        }));
        const figmaFrames = [
          [225, 1004], [1229, 159], [1388, 692], [1581, 259],
          [1581, 61], [1642, 66], [2080, 455], [2246, 209],
          [2535, 1070], [3605, 239], [3844, 425],
        ];
        assert.equal(geometry.height, 4269);
        frames.forEach((frame, index) => {
          assert.deepEqual([frame.top, frame.height], figmaFrames[index], frame.selector);
        });
        console.log('Desktop section positions and page height match Figma.');
        const image = geometry.assets.find(asset =>
          asset.src === 'assets/imgNhSnPhmEssentialCottonTee.png'
        );
        assert.equal(image.width, 500);
        assert.equal(image.height, 600);
        const cotton = geometry.assets.find(asset => asset.src.includes('ChiTitCotton'));
        assert.equal(cotton.width, 500);
        assert.equal(cotton.height, 300);
        const related = geometry.assets.find(asset =>
          asset.src === 'assets/imgNhSnPhmEverydayBoxyTee.png'
        );
        assert.equal(related.width, 568);
        assert.equal(related.height, 646);
      }
      assetAudit.push({ width, assets: geometry.assets });
      if ([1920, 768, 390].includes(width)) {
        await page.screenshot({ path: 'product-preview-' + width + '.png', fullPage: true });
      }
    }
    fs.writeFileSync('product-asset-audit.json', JSON.stringify(assetAudit, null, 2));

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(origin + '/product-detail.html');
    await page.locator('[data-product="1"].product-title').click();
    assert.equal(await page.locator('#product-dialog-title').textContent(), 'Everyday Boxy Tee');
    await page.locator('#product-dialog [data-close]').click();
    await page.locator('[data-color="Xanh sage"]').click();
    await page.locator('[data-size="L"]').click();
    assert.equal(await page.locator('#selected-color').textContent(), 'Xanh sage');
    assert.equal(await page.locator('[data-color][aria-pressed="true"]').count(), 1);
    assert.equal(await page.locator('#selected-size').textContent(), 'L');
    assert.equal(await page.locator('[data-size][aria-pressed="true"]').count(), 1);
    assert.equal((await page.locator('.pd-size-table thead .selected').textContent()).trim(), 'L');
    assert.equal(await page.locator('#quantity-minus').isDisabled(), true);
    await page.locator('#quantity-plus').click();
    await page.locator('#quantity-plus').click();
    await page.locator('#quantity-minus').click();
    assert.equal(await page.locator('#product-quantity').inputValue(), '2');
    await page.locator('#product-quantity').fill('0');
    await page.locator('#product-quantity').blur();
    assert.equal(await page.locator('#product-quantity').inputValue(), '1');
    await page.locator('#product-quantity').fill('100');
    await page.locator('#product-quantity').blur();
    assert.equal(await page.locator('#product-quantity').inputValue(), '99');
    assert.equal(await page.locator('#quantity-plus').isDisabled(), true);
    await page.locator('#product-quantity').fill('2');
    await page.locator('#product-quantity').blur();
    await page.locator('#pd-add-cart').click();
    assert.equal(await page.locator('#cart-count').textContent(), '(2)');
    let savedCart = await page.evaluate(() => JSON.parse(localStorage.getItem('form-cart')));
    assert.deepEqual(savedCart, [{ index: 0, size: 'L', color: 'Xanh sage', quantity: 2 }]);
    await page.locator('#pd-buy-now').click();
    assert.equal(await page.locator('#cart-dialog').evaluate(dialog => dialog.open), true);
    assert.match(await page.locator('#cart-items').textContent(), /Xanh sage.*L.*4/);
    assert.equal(await page.locator('#cart-count').textContent(), '(4)');
    await page.locator('#cart-dialog [data-close]').click();
    await page.reload();
    assert.equal(await page.locator('#cart-count').textContent(), '(4)');

    await page.locator('[data-gallery="0"]').click();
    await page.locator('#pd-large-image').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#gallery-dialog').evaluate(dialog => dialog.open), true);
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('#pd-large-image').getAttribute('src'), /NgiMc/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#gallery-dialog').evaluate(dialog => dialog.open), false);
    const accordion = page.locator('.pd-accordions details').first();
    await accordion.locator('summary').click();
    assert.equal(await accordion.getAttribute('open'), '');
    await accordion.locator('summary').click();
    assert.equal(await accordion.getAttribute('open'), null);
    await page.locator('.pd-option-heading a').click();
    assert.equal(new URL(page.url()).hash, '#size-guide');

    await page.locator('[data-open="write-review-dialog"]').click();
    await page.locator('#review-name').fill('Người kiểm tra');
    await page.locator('#review-comment').fill('Áo mềm, phom vừa vặn.');
    await page.locator('#pd-review-form button').click();
    await page.locator('[data-open="all-reviews-dialog"]').click();
    assert.match(await page.locator('#pd-all-reviews').textContent(), /Người kiểm tra/);
    await page.locator('#all-reviews-dialog [data-close]').click();

    await page.locator('.logo').click();
    await page.waitForURL('**/index.html');
    assert.equal(await page.locator('#cart-count').textContent(), '(4)');
    assert.equal(await page.locator('.favorite').first().getAttribute('aria-pressed'), 'false');
    await page.locator('[data-fit="Boxy fit"]').click();
    assert.equal(await page.locator('.product:visible').count(), 1);
    await page.locator('.product:visible .product-title').click();
    await page.locator('#size').selectOption({ label: 'M' });
    await page.locator('#add-cart-form button').click();
    assert.equal(await page.locator('#cart-count').textContent(), '(5)');
    await page.locator('.section-heading [data-reset]').click();
    assert.equal(await page.locator('.product:visible').count(), 4);
    await page.locator('[data-open="cart-dialog"]').click();
    assert.match(await page.locator('#cart-items').textContent(), /Everyday Boxy Tee/);
    await page.locator('.cart-row button').last().click();
    assert.equal(await page.locator('#cart-count').textContent(), '(4)');
    await page.locator('#cart-dialog [data-close]').click();

    await page.evaluate(() => {
      localStorage.setItem('form-cart', JSON.stringify([
        { index: 0, size: 'S' }, { index: 3, size: 'XL' },
      ]));
      localStorage.setItem('form-favorites', JSON.stringify([0, 2]));
    });
    await page.goto(origin + '/product-detail.html');
    assert.equal(await page.locator('#cart-count').textContent(), '(2)');
    assert.equal(await page.locator('.pd-wishlist').getAttribute('aria-pressed'), 'true');
    assert.equal(
      await page.locator('[data-product-index="2"] .favorite').getAttribute('aria-pressed'),
      'true'
    );
    await page.locator('[data-open="cart-dialog"]').click();
    assert.match(await page.locator('#cart-items').textContent(), /Outside Club Graphic Tee/);
    await page.locator('#cart-dialog [data-close]').click();

    await page.locator('[data-open="search-dialog"]').click();
    await page.locator('#search').fill('sage');
    await page.locator('#search-form button').click();
    await page.waitForURL('**/index.html?search=sage#products');
    assert.equal(await page.locator('.product:visible').count(), 1);
    assert.match(await page.locator('.product:visible').textContent(), /Washed Oversized Tee/);
    await page.goto(origin + '/product-detail.html');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.menu-button').click();
    assert.equal(await page.locator('.menu-button').getAttribute('aria-expanded'), 'true');
    await page.locator('.header nav a').first().click();
    await page.waitForURL('**/index.html#products');
    await page.locator('#email').fill('sample@example.com');
    await page.locator('#newsletter-form button').click();
    assert.match(await page.locator('#newsletter-message').textContent(), /Cảm ơn/);
    assert.deepEqual(errors, []);
    assert.deepEqual(failedRequests, []);
    console.log('PASS: layouts, exact asset geometry, Home visual regression, navigation,');
    console.log('options, quantity, cart persistence/migration, wishlist, gallery, accordion,');
    console.log('size guide, reviews, search, newsletter and mobile navigation; no JS errors.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

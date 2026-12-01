const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
let playwright;
try { playwright = require('playwright'); } catch {
  const cache = path.join(process.env.LOCALAPPDATA, 'npm-cache', '_npx');
  for (const entry of fs.readdirSync(cache)) {
    const candidate = path.join(cache, entry, 'node_modules/playwright');
    if (fs.existsSync(candidate)) { playwright = require(candidate); break; }
  }
}
const origin = 'http://127.0.0.1:4173';
(async () => {
  const browser = await playwright.chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    for (const [url, name, width] of [
      ['/product-detail.html', 'desktop', 1920],
      ['/index.html', 'home', 390],
    ]) {
      await page.setViewportSize({ width, height: 1080 });
      await page.goto(origin + url);
      await page.evaluate(() => document.fonts.ready);
      const actual = await page.screenshot({ fullPage: true });
      const baseline = '.mobile-' + name + '-before.png';
      if (process.argv.includes('--baseline')) {
        fs.writeFileSync(baseline, actual);
        console.log('Saved baseline:', name);
      } else if (fs.existsSync(baseline)) {
        assert.equal(actual.equals(fs.readFileSync(baseline)), true, name + ' changed');
        console.log('Unchanged:', name);
      }
    }
    if (process.argv.includes('--baseline')) return;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) {
        errors.push(message.text());
      }
    });
    for (const width of [390, 430, 360, 320, 600, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(origin + '/product-detail.html');
      await page.evaluate(() => document.fonts.ready);
      const result = await page.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        height: document.body.scrollHeight,
        overflow: [...document.querySelectorAll('body *')].filter(element =>
          element.getBoundingClientRect().right > innerWidth + 1
        ).map(element => element.tagName + '.' + element.className),
        frames: [
          '.announcement', '.header', '.breadcrumb', '.pd-product',
          '.pm-gallery', '.pd-information', '.benefits', '.pd-details',
          '.pd-gallery-bottom', '.pd-cotton', '.pd-description', '.pd-size-guide',
          '.pd-reviews', '.pd-review-score', '.pd-review', '.pd-related',
          '.newsletter', '.footer',
        ].map(selector => {
          const rect = document.querySelector(selector).getBoundingClientRect();
          return { selector, top: rect.top, width: rect.width, height: rect.height };
        }),
        assets: [...document.images].filter(image =>
          image.getAttribute('src') && image.getBoundingClientRect().width > 0
        ).map(image => ({
          src: new URL(image.currentSrc).pathname.slice(1),
          loaded: image.complete && image.naturalWidth > 0,
          width: image.getBoundingClientRect().width,
          height: image.getBoundingClientRect().height,
        })),
      }));
      console.log('Mobile width:', width, 'page height:', result.height,
        'scroll width:', result.scrollWidth);
      if (result.scrollWidth > width) console.log(result.overflow);
      assert.equal(result.scrollWidth, width);
      assert.equal(result.assets.every(asset => asset.loaded), true);
      for (const asset of result.assets) {
        assert.equal(fs.statSync(asset.src).size > 0, true);
        if (asset.src.endsWith('.svg')) {
          const root = fs.readFileSync(asset.src, 'utf8').match(/<svg[^>]+>/)[0];
          const expectedWidth = Number(root.match(/\bwidth="([^"]+)"/)[1]);
          const expectedHeight = Number(root.match(/\bheight="([^"]+)"/)[1]);
          assert.ok(Math.abs(asset.width - expectedWidth) < 0.1, asset.src + ' width');
          assert.ok(Math.abs(asset.height - expectedHeight) < 0.1, asset.src + ' height');
        }
      }
      if (width === 390) {
        const expectedFrames = [
          [0, 33], [33, 60], [93, 41], [134, 1417], [134, 536], [670, 849],
          [1551, 282], [1833, 1404], [1873, 386], [2083, 176],
          [2291, 424], [2755, 442], [3237, 693], [3362, 104],
          [3490, 188], [3930, 704], [4634, 275], [4909, 734],
        ];
        assert.equal(result.height, 5643);
        result.frames.forEach((frame, index) => {
          assert.deepEqual(
            [frame.top, frame.height], expectedFrames[index], frame.selector
          );
        });
        console.log('390px frame positions and page height match Figma (390 × 5643).');
        fs.writeFileSync('mobile-layout-audit.json', JSON.stringify(result, null, 2));
        await page.screenshot({ path: 'product-preview-390.png', fullPage: true });
        await page.screenshot({ path: '.mobile-top.png' });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin + '/product-detail.html');
    await page.locator('[data-thumbnail="1"]').click();
    assert.equal(await page.locator('[data-thumbnail="1"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.pm-image-count').textContent(), '02 / 03');
    assert.match(await page.locator('.pm-main-photo img').getAttribute('src'), /NgiMc/);
    await page.locator('.pm-main-photo').click();
    assert.equal(await page.locator('#gallery-dialog').evaluate(dialog => dialog.open), true);
    assert.match(await page.locator('#pd-large-image').getAttribute('src'), /NgiMc/);
    await page.locator('.pd-gallery-next').click();
    assert.equal(await page.locator('.pm-image-count').textContent(), '03 / 03');
    await page.keyboard.press('Escape');
    await page.locator('[data-color="Đen than"]').click();
    await page.locator('[data-size="L"]').click();
    await page.locator('#quantity-plus').click();
    await page.locator('#pd-add-cart').click();
    assert.equal(await page.locator('#cart-count').textContent(), '(2)');
    assert.equal(await page.locator('#cart-count').isVisible(), true);
    await page.reload();
    assert.equal(await page.locator('#cart-count').textContent(), '(2)');
    await page.locator('.pd-wishlist').click();
    await page.reload();
    assert.equal(await page.locator('.pd-wishlist').getAttribute('aria-pressed'), 'true');
    await page.locator('.pd-accordions summary').first().click();
    assert.equal(await page.locator('.pd-accordions details').first().getAttribute('open'), '');
    await page.locator('.menu-button').click();
    assert.equal(await page.locator('.header nav').isVisible(), true);
    await page.locator('.menu-button').click();
    await page.locator('.pd-related .product-title').first().click();
    assert.equal(await page.locator('#product-dialog').evaluate(dialog => dialog.open), true);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1920, height: 1080 });
    assert.equal(
      await page.locator('.pd-gallery > .pd-gallery-bottom').count(), 1,
      'Cotton block returns to desktop gallery'
    );
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('.pd-details > .pd-gallery-bottom').count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS: responsive assets, desktop/Home regression, gallery thumbnails,');
    console.log('zoom, options, quantity, cart badge/persistence, wishlist, menu and accordion.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });


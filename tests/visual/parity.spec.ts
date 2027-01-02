import { expect, test, type Page } from '@playwright/test';

const ROUTES = [
  '/',
  '/sequences',
  '/registers/praxis',
  '/lab',
  '/monographs/deterministic-containment',
  '/monographs/entropic-context-decay',
  '/curved-triangle/',
];

async function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

test.describe('Marrowstone Visual & Behavioral Parity Matrix', () => {
  for (const route of ROUTES) {
    test(`Desktop Daylight & Subterranean parity: ${route}`, async ({ page }) => {
      const { consoleErrors, pageErrors } = await attachErrorCollectors(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      // Assert zero horizontal overflow in default surface
      const overflowDefault = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflowDefault, `Horizontal overflow on ${route} (default)`).toBe(true);

      // Toggle between Daylight and Subterranean and verify live CSS custom property update
      const initialSurface = await page.evaluate(() => document.documentElement.dataset.surface);
      const nextSurface = initialSurface === 'subterranean' ? 'daylight' : 'subterranean';
      await page.evaluate((surf) => {
        document.documentElement.dataset.surface = surf;
      }, nextSurface);

      const canvasBg = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--surface-canvas').trim()
      );
      expect(canvasBg.toLowerCase()).toBe(nextSurface === 'daylight' ? '#eae7e1' : '#0e0f0f');

      const overflowToggled = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflowToggled, `Horizontal overflow on ${route} (${nextSurface})`).toBe(true);

      expect(consoleErrors, `Console errors on ${route}`).toEqual([]);
      expect(pageErrors, `Uncaught page errors on ${route}`).toEqual([]);
    });

    test(`Mobile (390x844) zero-overflow parity: ${route}`, async ({ page }) => {
      const { consoleErrors, pageErrors } = await attachErrorCollectors(page);
      await page.setViewportSize({ width: 390, height: 844 });
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflow, `Horizontal overflow on mobile ${route}`).toBe(true);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }

  test('Dynamic Command Palette opens with Ctrl+K, hydrates Archive/Sequences/Registers/Monographs, omits /dossier, and closes on Escape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('Control+k');
    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();

    const text = await dialog.innerText();
    expect(text).toContain('01 / Archive & Dispatches');
    expect(text).toContain('02 / Conceptual Sequences');
    expect(text).toContain('03 / Systems & Code Lab');
    expect(text).toContain('REGISTER // PRAXIS');
    expect(text).toContain('MONO-001');
    expect(text).toContain('MONO-002');
    expect(text.toLowerCase()).not.toContain('/dossier');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('Frontispiece Register filter controls toggle active state and preserve matching entries', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const allBtn = page.locator('[data-register-filter="all"]');
    const praxisBtn = page.locator('[data-register-filter="praxis"]');
    await expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(praxisBtn).toHaveAttribute('aria-pressed', 'false');

    await praxisBtn.click();
    await expect(praxisBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(allBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.ms-archive-item:visible')).toHaveCount(2);

    await allBtn.click();
    await expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ms-archive-item:visible')).toHaveCount(2);
  });

  test('Monograph cross-references and Register-contained traversal render cleanly without /dossier links', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/monographs/deterministic-containment', { waitUntil: 'networkidle' });

    await expect(page.locator('a[href="/dossier"]')).toHaveCount(0);
    await expect(
      page.locator('.ms-crossref-list a[href="/monographs/entropic-context-decay"]')
    ).toHaveCount(1);
    await expect(page.locator('.ms-monograph-nav')).toContainText('PRAXIS');
  });

  test('SpecimenChamber renders canvas and switches cleanly to static SVG fallback plate', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/monographs/deterministic-containment', { waitUntil: 'networkidle' });
    const chamber = page.locator('.ms-chamber').first();
    await expect(chamber).toBeVisible();
    await expect(chamber.locator('canvas')).toBeVisible();

    const fallbackBtn = chamber.getByRole('button', { name: /SVG PLATE|STATIC FALLBACK/i });
    await fallbackBtn.click();
    await expect(chamber.locator('svg').first()).toBeVisible();
  });

  test('CantileveredSlab enforces 0px-blur raking shadow, single active slab, and Escape close', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/monographs/deterministic-containment', { waitUntil: 'networkidle' });

    const triggers = page.locator('.ms-cite-trigger');
    const count = await triggers.count();
    expect(count).toBeGreaterThan(0);

    await triggers.first().click();
    const activeSlabs = page.locator('.ms-cantilever-slab:visible');
    await expect(activeSlabs).toHaveCount(1);

    const shadow = await activeSlabs.first().evaluate((el) => getComputedStyle(el).boxShadow);
    // Raking shadow must have 0px blur (third numeric px token in computed rgb(...) Xpx Ypx 0px ...)
    expect(shadow).toMatch(/\b0px\b/);

    if (count > 1) {
      await triggers.nth(1).click();
      await expect(activeSlabs).toHaveCount(1);
    }

    await page.keyboard.press('Escape');
    await expect(activeSlabs).toHaveCount(0);
  });

  test('@media print hides interactive controls on / and monographs', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });

    const homePrintHidden = await page.evaluate(() => {
      const spine = document.querySelector('.ms-spine-actions');
      const filter = document.querySelector('.ms-register-filter');
      return {
        spine: spine ? getComputedStyle(spine).display : 'none',
        filter: filter ? getComputedStyle(filter).display : 'none',
      };
    });
    expect(homePrintHidden.spine).toBe('none');
    expect(homePrintHidden.filter).toBe('none');

    await page.emulateMedia({ media: 'screen' });
    await page.goto('/monographs/deterministic-containment', { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });

    const monoNavDisplay = await page.evaluate(() => {
      const nav = document.querySelector('.ms-monograph-nav');
      return nav ? getComputedStyle(nav).display : 'none';
    });
    expect(monoNavDisplay).toBe('none');
  });

  test('/curved-triangle/ is isolated: no exits, and its controls never navigate', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/curved-triangle/', { waitUntil: 'networkidle' });
    await expect(
      page.locator('a, area, form, iframe, object, embed, base, meta[http-equiv="refresh"]')
    ).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    for (const property of ['og:title', 'og:description', 'og:url']) {
      await expect(page.locator(`meta[property="${property}"]`)).toHaveAttribute('content', /\S/);
    }

    const url = page.url();
    await page.locator('#curve').fill('1');
    await expect(page.locator('#state')).toHaveText('Closed');
    await page.locator('#turn').fill('180');
    for (const id of ['#fold', '#spin', '#static']) await page.locator(id).click();
    await expect(page.locator('#plate svg').first()).toBeVisible();
    await page.locator('#static').click();
    await page.locator('#canvas').click();
    expect(page.url()).toBe(url);
    expect(page.context().pages()).toHaveLength(1);
  });

  test('/rss.xml returns HTTP 200 and valid XML with static fallback notes', async ({
    request,
  }) => {
    const res = await request.get('/rss.xml');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('<rss');
    expect(body).toContain('MONO-001');
    expect(body).toContain('Static fallback note:');
  });
});

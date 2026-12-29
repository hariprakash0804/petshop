import { test, expect } from '@playwright/test';

const PUBLIC_ROUTES = ['/', '/products', '/pets', '/cart', '/login', '/register'];

test.describe('WCAG 2.2 AA Accessibility Baseline Checks', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`validates landmarks, labels, alt text, and button names on ${route}`, async ({
      page,
    }) => {
      await page.goto(route, { waitUntil: 'networkidle' });

      const audit = await page.evaluate(() => {
        const lang = document.documentElement.getAttribute('lang');
        const hasMain = Boolean(document.querySelector('main'));
        const hasBanner = Boolean(document.querySelector('header, [role="banner"]'));
        const hasNav = Boolean(document.querySelector('nav, [role="navigation"]'));
        const hasContentInfo = Boolean(document.querySelector('footer, [role="contentinfo"]'));
        const h1Count = document.querySelectorAll('h1').length;

        const imgsWithoutAlt = Array.from(document.querySelectorAll('img')).filter(
          (img) => !img.hasAttribute('alt'),
        ).length;

        const inputsWithoutLabel = Array.from(
          document.querySelectorAll('input, select, textarea'),
        )
          .filter((el) => {
            const htmlEl = el as HTMLInputElement;
            if (htmlEl.type === 'hidden') return false;
            const id = htmlEl.id;
            const hasForLabel = id ? Boolean(document.querySelector(`label[for="${id}"]`)) : false;
            const hasAria =
              Boolean(htmlEl.getAttribute('aria-label')) ||
              Boolean(htmlEl.getAttribute('aria-labelledby')) ||
              Boolean(htmlEl.closest('label'));
            return !hasForLabel && !hasAria;
          })
          .map((el) => ({
            tag: el.tagName,
            name: el.getAttribute('name'),
            placeholder: el.getAttribute('placeholder'),
          }));

        const buttonsWithoutName = Array.from(document.querySelectorAll('button')).filter(
          (btn) => {
            const text = (btn.textContent ?? '').trim();
            const aria = btn.getAttribute('aria-label') || btn.getAttribute('aria-labelledby');
            return !text && !aria;
          },
        ).length;

        return {
          lang,
          hasMain,
          hasBanner,
          hasNav,
          hasContentInfo,
          h1Count,
          imgsWithoutAlt,
          inputsWithoutLabel,
          buttonsWithoutName,
        };
      });

      expect(audit.lang).toBe('en');
      expect(audit.hasMain).toBe(true);
      expect(audit.hasBanner).toBe(true);
      expect(audit.hasNav).toBe(true);
      expect(audit.hasContentInfo).toBe(true);
      expect(audit.h1Count).toBeGreaterThanOrEqual(1);
      expect(audit.imgsWithoutAlt).toBe(0);
      expect(audit.inputsWithoutLabel).toEqual([]);
      expect(audit.buttonsWithoutName).toBe(0);
    });
  }
});

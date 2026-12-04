import { test, expect } from '@playwright/test';

test.describe('Dashboard Layout Auth Guard', () => {
  test('redirects to /login without flashing dashboard when both token and userType are missing', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
    });

    await page.goto('/dashboard/calendar', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/login**', { timeout: 15_000 });

    await expect(page.locator('[data-sidebar="sidebar"]')).toHaveCount(0);
    expect(page.url()).toContain('/login');
  });

  test('redirects to /login without flashing dashboard when token is present but userType is missing', async ({ page }) => {
    let sidebarEverVisible = false;

    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('token', 'fake-partial-token');
    });

    await page.exposeFunction('__reportSidebarVisible', () => {
      sidebarEverVisible = true;
    });

    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        if (document.querySelector('[data-sidebar="sidebar"], [data-slot="sidebar"]')) {
          (window as unknown as { __reportSidebarVisible: () => void }).__reportSidebarVisible();
        }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    });

    await page.goto('/dashboard/calendar', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/login**', { timeout: 15_000 });

    expect(sidebarEverVisible).toBe(false);
    expect(page.url()).toContain('/login');
  });

  test('redirects to /login without flashing dashboard when token is present but userType is empty string', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('token', 'fake-partial-token');
      localStorage.setItem('userType', '');
    });

    await page.goto('/dashboard/calendar', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/login**', { timeout: 15_000 });

    await expect(page.locator('[data-sidebar="sidebar"]')).toHaveCount(0);
    expect(page.url()).toContain('/login');
  });

  test('redirects to /login when userType is present but token is missing', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('userType', 'admin');
    });

    await page.goto('/dashboard/calendar', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/login**', { timeout: 15_000 });

    await expect(page.locator('[data-sidebar="sidebar"]')).toHaveCount(0);
    expect(page.url()).toContain('/login');
  });

  test('renders dashboard shell when both token and userType are present', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('token', 'valid-test-token');
      localStorage.setItem('userType', 'admin');
      localStorage.setItem('userInfo', JSON.stringify({ id: 1, email: 'test@example.com' }));
    });

    await page.goto('/dashboard/calendar', { waitUntil: 'domcontentloaded' });

    // Should stay on /dashboard/calendar and render the dashboard shell
    await page.waitForSelector('[data-sidebar="sidebar"], [data-slot="sidebar"]', { timeout: 15_000 });
    expect(page.url()).toContain('/dashboard/calendar');
  });
});

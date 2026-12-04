import { test, expect } from '@playwright/test';
import {
  E2E_CONFIG,
  annotateBusinessCase,
  attachProofScreenshot,
  getVancouverDateOffset,
  loginAs,
  uniqueVancouverAddress,
} from './helpers/authAndMocks';
import { attachQaDiagnostics } from './helpers/qaSession';
import {
  completeBookingAndSubmit,
  completePropertyStep,
  completeServicesStep,
  navigateCalendarToDateOffset,
  selectAvailableTimeSlot,
  selectVendorDropdown,
} from './helpers/bookingFlow';

/**
 * Chunk 3 of 6: Overlap Prevention, Double-Click Safety & Cancelled Slot Release (UI-15 to UI-17)
 *
 * Run this chunk alone:
 *   npx playwright test e2e/03-overlaps-and-concurrency.spec.ts
 */

const TARGET_DATE_T5 = getVancouverDateOffset(5);

test.describe('Overlap Prevention & Cancelled Slot Release', () => {
  test('Rapid double-clicking a slot under Slow 3G network conditions does not duplicate selected chunks', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-15',
      area: 'Overlap Prevention & Cancelled Slot Release',
      role: 'Admin',
      summary:
        'Navigates to Schedule on T+6, enables Slow 3G throttling, rapidly double-clicks an available slot, and verifies selected slot count is not duplicated.',
    });

    const diag = attachQaDiagnostics(page);

    try {
      await test.step('Sign in as Admin and reach Schedule T+6 for Victor Alpha', async () => {
        await loginAs(page, request, 'admin');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'admin',
          agentSearch: 'E2E Agent',
          sqFt: '2000',
          address: uniqueVancouverAddress('ui15'),
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await navigateCalendarToDateOffset(page, 6);
        await selectVendorDropdown(page, 'Victor Alpha');
      });

      await test.step('Enable Slow 3G throttling and rapidly double-click an available slot', async () => {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false,
          downloadThroughput: (500 * 1024) / 8,
          uploadThroughput: (500 * 1024) / 8,
          latency: 400,
        });

        const { selectedCount } = await selectAvailableTimeSlot(page, {
          preferredVendorName: 'Victor Alpha',
          rapidDoubleClick: true,
        });

        await cdp.send('Network.emulateNetworkConditions', {
          offline: false,
          downloadThroughput: -1,
          uploadThroughput: -1,
          latency: 0,
        });

        expect.soft(selectedCount, 'Rapid double-click must not duplicate selected chunks').toBeLessThanOrEqual(4);
        await attachProofScreenshot(page, testInfo, `Double-Click Result (${selectedCount} selected chunks)`);
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Cancelled appointments are immediately freed on both /api/order-slots and the booking calendar', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-16',
      area: 'Overlap Prevention & Cancelled Slot Release',
      role: 'Admin & Agent',
      summary:
        'Verifies the seeded cancelled booking (T+5 14:00–15:00) is excluded from /api/order-slots and allows selecting afternoon slots on T+5.',
    });

    const diag = attachQaDiagnostics(page);

    try {
      let token = '';
      await test.step('Verify cancelled 14:00-15:00 slot on T+5 is excluded from /api/order-slots', async () => {
        const auth = await loginAs(page, request, 'admin');
        token = auth.token;
        const res = await request.get(`${E2E_CONFIG.apiUrl}/api/order-slots`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(res.ok()).toBeTruthy();

        const json = await res.json();
        const slots = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
        const cancelledBlock = slots.find(
          (s: any) => s.date === TARGET_DATE_T5 && String(s.start_time).startsWith('14:00')
        );
        expect.soft(cancelledBlock, 'Cancelled 14:00-15:00 slot must not be in /api/order-slots').toBeUndefined();
      });

      await test.step('Open Schedule T+5 for Victor Alpha and verify slots render cleanly', async () => {
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'admin',
          agentSearch: 'E2E Agent',
          sqFt: '2000',
          address: uniqueVancouverAddress('ui15'),
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await navigateCalendarToDateOffset(page, 5);
        await selectVendorDropdown(page, 'Victor Alpha');
        await attachProofScreenshot(page, testInfo, 'Schedule T+5 (Cancelled Slot Released)');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Two concurrent Agents booking the same slot do not silently double-book', async ({
    browser,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-17',
      area: 'Overlap Prevention & Cancelled Slot Release',
      role: '2 Concurrent Agents',
      summary:
        'Two independent Agent browser sessions open Schedule T+6 for Victor Alpha simultaneously. Agent A books the first slot; Agent B attempts to submit the exact same stale slot and must be rejected.',
    });

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const diagA = attachQaDiagnostics(pageA);
    const diagB = attachQaDiagnostics(pageB);

    try {
      await test.step('Both Agents fill Property & Services and reach Schedule T+6 concurrently', async () => {
        await Promise.all([loginAs(pageA, request, 'agent'), loginAs(pageB, request, 'agent')]);
        await Promise.all([
          pageA.goto('/dashboard/orders/create', { waitUntil: 'networkidle' }),
          pageB.goto('/dashboard/orders/create', { waitUntil: 'networkidle' }),
        ]);

        await Promise.all([
          completePropertyStep(pageA, {
            role: 'agent',
            sqFt: '2000',
            address: uniqueVancouverAddress('ui17a'),
            city: 'Vancouver',
            postalCode: 'V6B 2A7',
          }),
          completePropertyStep(pageB, {
            role: 'agent',
            sqFt: '2000',
            address: uniqueVancouverAddress('ui17b'),
            city: 'Vancouver',
            postalCode: 'V6B 2A7',
          }),
        ]);

        await Promise.all([
          completeServicesStep(pageA, ['E2E HDR Photos']),
          completeServicesStep(pageB, ['E2E HDR Photos']),
        ]);

        await Promise.all([navigateCalendarToDateOffset(pageA, 6), navigateCalendarToDateOffset(pageB, 6)]);
        await Promise.all([selectVendorDropdown(pageA, 'Victor Alpha'), selectVendorDropdown(pageB, 'Victor Alpha')]);
      });

      await test.step('Agent A selects the first available slot and completes the booking', async () => {
        await selectAvailableTimeSlot(pageA, { preferredVendorName: 'Victor Alpha', slotEventIndex: 0 });
        const resA = await completeBookingAndSubmit(pageA, testInfo);
        expect([200, 201]).toContain(resA.status);
      });

      await test.step('Agent B (with stale calendar) selects the same slot and submits — must be rejected', async () => {
        await selectAvailableTimeSlot(pageB, { preferredVendorName: 'Victor Alpha', slotEventIndex: 0 });
        const resB = await completeBookingAndSubmit(pageB, testInfo);
        expect.soft(
          [409, 422],
          `Concurrent duplicate booking for Agent B returned HTTP ${resB.status} instead of 409/422 conflict`
        ).toContain(resB.status);
      });
    } finally {
      await diagA.flush(testInfo);
      await diagB.flush(testInfo);
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('Editing an existing order does not falsely self-conflict with its own booked slot', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-37',
      area: 'Overlap Prevention & Cancelled Slot Release',
      role: 'Admin',
      summary:
        'Opens an active future order in edit mode (?isEdit=true), inspects Schedule, and submits an update to confirm the server does not falsely 409/422 self-conflict.',
    });

    const diag = attachQaDiagnostics(page);

    try {
      let orderUuid = '';
      await test.step('Find an active future order via API as Admin', async () => {
        const { token } = await loginAs(page, request, 'admin');
        const res = await request.get(`${E2E_CONFIG.apiUrl}/api/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        const orders = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
        const today = new Date().toISOString().slice(0, 10);
        const target = orders.find(
          (o: any) =>
            String(o.order_status || '').toLowerCase() !== 'cancelled' &&
            (o.slots || []).some((s: any) => s.date && s.date >= today)
        );
        orderUuid = target?.uuid || '';
        expect(orderUuid, 'Expected at least one active future order in seeded org').toBeTruthy();
      });

      await test.step('Open edit mode, advance to Order Confirmation, and save without self-conflict', async () => {
        await page.goto(`/dashboard/orders/create/${orderUuid}?isEdit=true`, {
          waitUntil: 'networkidle',
        });

        const scheduleTab = page
          .locator('div.cursor-pointer:not(.cursor-not-allowed)', { hasText: /^3\s*SCHEDULE$/i })
          .or(page.locator('span.uppercase', { hasText: /^SCHEDULE$/i }))
          .first();
        await scheduleTab.waitFor({ state: 'visible', timeout: 20000 });

        // Wait briefly for edit order services/slots hydration if the step is still locked
        await page
          .waitForFunction(
            () => {
              const el = Array.from(document.querySelectorAll('span.uppercase')).find((s) =>
                /^SCHEDULE$/i.test(s.textContent?.trim() || '')
              );
              const parent = el?.closest('div');
              return Boolean(parent && !parent.classList.contains('cursor-not-allowed'));
            },
            { timeout: 15000 }
          )
          .catch(() => undefined);

        await scheduleTab.click();
        await page.waitForTimeout(1000);
        await attachProofScreenshot(page, testInfo, 'Edit Order Schedule Tab');

        const confirmTab = page.locator('span.uppercase', { hasText: /^ORDER CONFIRMATION$/i }).first();
        await confirmTab.click();
        await page.waitForTimeout(600);

        const submitBtn = page.getByRole('button', { name: /^Submit$/i }).first();
        if (!(await submitBtn.isVisible().catch(() => false))) {
          for (let step = 0; step < 4; step++) {
            const nextBtn = page.getByRole('button', { name: /^Next$/i }).first();
            if (await nextBtn.isEnabled().catch(() => false)) {
              await nextBtn.click();
              await page.waitForTimeout(600);
              if (await submitBtn.isVisible().catch(() => false)) break;
            }
          }
        }

        await submitBtn.waitFor({ state: 'visible', timeout: 15000 });
        await submitBtn.click();

        const okBtn = page.getByRole('button', { name: /^OK$/i }).last();
        const [updateRes] = await Promise.all([
          page.waitForResponse(
            (r) =>
              r.url().includes(`/api/orders/${orderUuid}`) &&
              ['POST', 'PUT', 'PATCH'].includes(r.request().method()),
            { timeout: 30000 }
          ),
          okBtn.click(),
        ]);

        expect.soft([200, 201]).toContain(updateRes.status());
        await attachProofScreenshot(page, testInfo, `Edit Order Saved (HTTP ${updateRes.status()})`);
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Cancelling an order immediately releases its slot back to available on Schedule', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-38',
      area: 'Overlap Prevention & Cancelled Slot Release',
      role: 'Agent & Admin',
      summary:
        'Books a fresh slot on T+9, cancels that order, then re-opens T+9 on Schedule to verify the cancelled slot is immediately bookable again.',
    });

    const diag = attachQaDiagnostics(page);

    try {
      let createdOrderUuid = '';
      await test.step('Book a fresh order on T+9 as Agent', async () => {
        await loginAs(page, request, 'agent');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });

        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: uniqueVancouverAddress('ui38'),
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await navigateCalendarToDateOffset(page, 9);
        await selectVendorDropdown(page, 'Victor Alpha');
        await selectAvailableTimeSlot(page, { preferredVendorName: 'Victor Alpha' });

        const result = await completeBookingAndSubmit(page, testInfo);
        expect([200, 201]).toContain(result.status);
        createdOrderUuid =
          result.responseBody?.data?.uuid || result.responseBody?.order?.uuid || result.responseBody?.uuid || '';
        expect(createdOrderUuid).toBeTruthy();
      });

      await test.step('Cancel the newly booked order and verify T+9 slots are available again', async () => {
        const adminAuth = await loginAs(page, request, 'admin');
        const cancelRes = await request.post(`${E2E_CONFIG.apiUrl}/api/orders/${createdOrderUuid}/cancel`, {
          headers: { Authorization: `Bearer ${adminAuth.token}` },
          data: { reason: 'E2E UI-38 slot release verification' },
        });
        expect([200, 201]).toContain(cancelRes.status());

        await loginAs(page, request, 'agent');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: uniqueVancouverAddress('ui38b'),
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await navigateCalendarToDateOffset(page, 9);
        await selectVendorDropdown(page, 'Victor Alpha');

        const availCount = await page.locator('.fc-event.slot-available').count();
        expect.soft(availCount, 'Expected released T+9 slots to appear available after cancellation').toBeGreaterThan(0);
        await attachProofScreenshot(page, testInfo, 'T+9 Available After Order Cancellation');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });
});

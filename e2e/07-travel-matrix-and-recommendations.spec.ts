import { test, expect } from '@playwright/test';
import {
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
  selectAvailableTimeSlot,
  selectVendorDropdown,
  waitForSlotsCalculated,
} from './helpers/bookingFlow';
import {
  augmentScheduleFixtures,
  calculateVancouverSunsetWindow,
  cancelOrderSafely,
  configureDistanceMatrixMock,
  findCleanWeekdayOnDevApi,
  getFutureWorkingVancouverDates,
  getNextWorkingVancouverDate,
  getSeededFixtureIds,
  jumpCalendarToDate,
  toggleRecommendBestTime,
} from './helpers/travelScenarioHelpers';

/**
 * Chunk 7 of 7: Comprehensive Launch-Readiness Slot Booking, Travel Matrix & Recommend Best Time Suite (UI-41 to UI-56)
 *
 * Run this chunk alone:
 *   npx playwright test e2e/07-travel-matrix-and-recommendations.spec.ts
 */

function toHHmm(totalMins: number): string {
  const m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

test.describe('Travel Matrix, Buffers, Max Commute & Smart Recommendations', () => {
  test('Long travel time (55m drive -> 60m buffer) after a 9:00–10:00 booking blocks 10:00–10:45 for Agents and shows 60m travel adjustment for Admins', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-41',
      area: 'Appointment-to-Appointment Travel Matrix',
      role: 'Agent & Admin',
      summary:
        'Verifies that when a photographer has a 9:00–10:00 AM shoot 55 minutes away, the full 60-minute buffer blocks 10:00–10:45 AM for Agents (preventing the old 30-min bug) and renders Travel Adjustment (60m) for Admins.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await test.step('Verify Agent cannot book 10:00–10:45 AM when previous booking is 55m away', async () => {
        await configureDistanceMatrixMock(page, {
          defaultDurationMins: 12,
          rules: [
            {
              originIncludes: '100 Robson St',
              destIncludes: '8500 River District',
              bidirectional: true,
              durationMins: 55,
              distanceKm: 28.4,
            },
          ],
        });
        await augmentScheduleFixtures(page, {
          victorUuid: ids.victorUuid,
          victorId: ids.victorId,
          defaultServiceUuid: ids.hdrServiceUuid,
          commuteMinutes: 120,
          isolatedDates: [targetDate],
          replaceVictorCalendarEvents: true,
          syntheticOrders: [
            {
              date: targetDate,
              startTime: '09:00:00',
              endTime: '10:00:00',
              address: '100 Robson St',
            },
          ],
        });

        await loginAs(page, request, 'agent');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: '8500 River District Crossing',
          city: 'Vancouver',
          postalCode: 'V5S 0C4',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        for (const hhmm of ['1000', '1015', '1030', '1045']) {
          const slotEl = page.locator(`.fc-event.slot-time-${hhmm}`).first();
          await expect(slotEl, `Slot ${hhmm} must NOT be available within 60m travel window`).not.toHaveClass(
            /slot-available/
          );
        }
        await expect(page.locator('.fc-event.slot-time-1100').first()).toHaveClass(/slot-available/);
        await attachProofScreenshot(page, testInfo, 'Agent 60m Post-Shoot Travel Buffer Enforced');
      });

      await test.step('Verify Admin sees Travel Adjustment (60m) on blocked transit slots', async () => {
        await loginAs(page, request, 'admin');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'admin',
          agentSearch: 'E2E Agent',
          sqFt: '2000',
          address: '8500 River District Crossing',
          city: 'Vancouver',
          postalCode: 'V5S 0C4',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        await expect(page.locator('.fc-event.slot-time-1030').first()).toHaveClass(/slot-travel-adjustment/);
        await expect(page.locator('.fc-event.slot-travel-adjustment').first()).toContainText(/Travel Adjustment \(60m\)/i);
        await attachProofScreenshot(page, testInfo, 'Admin Sees Travel Adjustment (60m)');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Bidirectional travel check blocks slots that would leave insufficient time BEFORE a later 3:00 PM booking', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-42',
      area: 'Appointment-to-Appointment Travel Matrix',
      role: 'Agent & Admin',
      summary:
        'Places an existing 3:00–4:00 PM shoot 42 minutes away (45m rounded buffer) and confirms 1:30 PM (only 30m before 3:00 PM) is blocked while 1:15 PM (45m exact buffer) remains bookable.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 12,
        rules: [
          {
            originIncludes: '2500 Marine Dr',
            destIncludes: '1250 Pacific Blvd',
            bidirectional: true,
            durationMins: 42,
            distanceKm: 21.5,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: targetDate,
            startTime: '15:00:00',
            endTime: '16:00:00',
            address: '2500 Marine Dr',
          },
        ],
      });

      await test.step('Verify pre-appointment 45m travel buffer for a 60-minute Agent booking', async () => {
        await loginAs(page, request, 'agent');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: '1250 Pacific Blvd',
          city: 'Vancouver',
          postalCode: 'V6Z 2Y8',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        // 1:15 PM -> 2:15 PM leaves exactly 45 mins before 3:00 PM -> Available
        await expect(page.locator('.fc-event.slot-time-1315').first()).toHaveClass(/slot-available/);
        // 1:30 PM -> 2:30 PM leaves only 30 mins before 3:00 PM (< 45m required) -> Blocked
        await expect(page.locator('.fc-event.slot-time-1330').first()).not.toHaveClass(/slot-available/);
        await attachProofScreenshot(page, testInfo, 'Bidirectional Pre-Appointment Travel Buffer Verified');
      });

      await test.step('Verify Admin sees Travel Adjustment (45m) immediately before 3:00 PM booking', async () => {
        await loginAs(page, request, 'admin');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'admin',
          agentSearch: 'E2E Agent',
          sqFt: '2000',
          address: '1250 Pacific Blvd',
          city: 'Vancouver',
          postalCode: 'V6Z 2Y8',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        await expect(page.locator('.fc-event.slot-time-1415').first()).toHaveClass(/slot-travel-adjustment/);
        await expect(page.locator('.fc-event.slot-time-1430').first()).toHaveClass(/slot-travel-adjustment/);
        await attachProofScreenshot(page, testInfo, 'Admin Bidirectional 45m Travel Adjustment');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Same property allows 0-minute back-to-back booking while a 10-minute drive enforces a 15-minute minimum buffer', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-43',
      area: 'Same-Property Zero-Buffer vs Minimum Slot Buffer',
      role: 'Agent',
      summary:
        'Tests a 9:00–10:00 AM shoot at 100 Robson St: rebooking at 100 Robson St unlocks 10:00 AM immediately (0m buffer), whereas a nearby 10-minute drive rounds to 15m and starts availability at 10:15 AM.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await test.step('Same-property booking allows 10:00 AM immediately after 9:00–10:00 AM shoot', async () => {
        await configureDistanceMatrixMock(page, { defaultDurationMins: 10, defaultDistanceKm: 3.2 });
        await augmentScheduleFixtures(page, {
          victorUuid: ids.victorUuid,
          victorId: ids.victorId,
          defaultServiceUuid: ids.hdrServiceUuid,
          commuteMinutes: 120,
          isolatedDates: [targetDate],
          replaceVictorCalendarEvents: true,
          syntheticOrders: [
            {
              date: targetDate,
              startTime: '09:00:00',
              endTime: '10:00:00',
              address: '100 Robson St',
            },
          ],
        });

        await loginAs(page, request, 'agent');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: '100 Robson St',
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        await expect(page.locator('.fc-event.slot-time-1000').first()).toHaveClass(/slot-available/);
        await attachProofScreenshot(page, testInfo, 'Same Property 0-Min Back-to-Back Available');
      });

      await test.step('Different nearby property (10m drive) rounds up to 15m buffer: blocks 10:00 AM, opens 10:15 AM', async () => {
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: '450 Homer St',
          city: 'Vancouver',
          postalCode: 'V6B 2V6',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        await expect(page.locator('.fc-event.slot-time-1000').first()).not.toHaveClass(/slot-available/);
        await expect(page.locator('.fc-event.slot-time-1015').first()).toHaveClass(/slot-available/);
        await attachProofScreenshot(page, testInfo, 'Nearby 10m Drive Rounded to 15m Buffer');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Multi-service same-order back-to-back booking submits real calculated travel metadata (from_home and same_property)', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-44',
      area: 'Same-Order Multi-Service & Order Payload Integrity',
      role: 'Agent',
      summary:
        'Schedules two services consecutively for Victor Alpha at the same property, submits a real order to Dev API, and verifies both from_home and same_property travel fields persist with HTTP 200/201.',
    });

    const diag = attachQaDiagnostics(page);
    let createdOrderUuid = '';
    let adminToken = '';

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      adminToken = adminAuth.token;
      const ids = await getSeededFixtureIds(request, adminToken);
      const cleanDate = await findCleanWeekdayOnDevApi(request, adminToken, ids.victorUuid, 2, 20);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 14,
        defaultDistanceKm: 5.8,
      });

      await loginAs(page, request, 'agent');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'agent',
        sqFt: '1500',
        address: uniqueVancouverAddress('ui44'),
        city: 'Vancouver',
        postalCode: 'V6B 2A7',
      });
      await completeServicesStep(page, ['E2E HDR Photos', 'E2E Floor Plan']);

      await test.step('Book Service 1 at 9:00 AM and Service 2 immediately back-to-back at 10:00 AM', async () => {
        await jumpCalendarToDate(page, cleanDate, 0);
        await selectVendorDropdown(page, 'Victor Alpha', 0);
        await page.locator('.fc').nth(0).locator('.fc-event.slot-time-0900.slot-available').first().click();
        await waitForSlotsCalculated(page);

        await selectVendorDropdown(page, 'Victor Alpha', 1);
        const s2Slot1000 = page.locator('.fc').nth(1).locator('.fc-event.slot-time-1000').first();
        await expect(s2Slot1000).toHaveClass(/slot-available/);
        await s2Slot1000.click();
        await expect(page.locator('.fc').nth(1).locator('.fc-event.slot-selected').first()).toBeVisible();
        await attachProofScreenshot(page, testInfo, 'Multi-Service Same-Order Back-to-Back Selected');
      });

      await test.step('Submit order and verify travel, buffer_minutes, est_time & distance in outgoing payload', async () => {
        let capturedPayload: any = null;
        page.on('request', (req) => {
          if (req.method() === 'POST' && req.url().includes('/api/orders') && !req.url().includes('/orders/')) {
            try {
              capturedPayload = req.postDataJSON();
            } catch {
              // ignore non-json
            }
          }
        });

        const res = await completeBookingAndSubmit(page, testInfo);
        expect([200, 201]).toContain(res.status);
        createdOrderUuid =
          res.responseBody?.data?.uuid || res.responseBody?.order?.uuid || res.responseBody?.uuid || '';

        const slots: any[] = capturedPayload?.slots || [];
        expect(slots.length).toBeGreaterThanOrEqual(5);

        const firstSvcSlots = slots.filter((s) => s.service_id === ids.hdrServiceUuid);
        const secondSvcSlots = slots.filter((s) => s.service_id === ids.floorPlanServiceUuid);
        expect(firstSvcSlots.length).toBe(4);
        expect(secondSvcSlots.length).toBeGreaterThan(0);

        expect(firstSvcSlots[0].travel).toBe('from_home');
        expect(firstSvcSlots[0].buffer_minutes).toBe(0);
        expect(firstSvcSlots[0].est_time).toBe(14);
        expect(firstSvcSlots[0].distance).toBe(5.8);

        expect(secondSvcSlots[0].travel).toBe('same_property');
        expect(secondSvcSlots[0].buffer_minutes).toBe(0);
        expect(secondSvcSlots[0].est_time).toBe(0);
        expect(secondSvcSlots[0].distance).toBe(0);
      });
    } finally {
      await cancelOrderSafely(request, adminToken, createdOrderUuid);
      await diag.flush(testInfo);
    }
  });

  test('Morning home-to-first-job commute does NOT eat into the 9:00 AM work start slot', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-45',
      area: 'Morning Commute & Start-of-Day Rule',
      role: 'Agent',
      summary:
        'When a photographer has no prior bookings on a clean day and lives 28 minutes away, 9:00 AM remains open and bookable rather than delaying work start to 9:30 AM.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, { defaultDurationMins: 28, defaultDistanceKm: 16.4 });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
      });

      await loginAs(page, request, 'agent');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'agent',
        sqFt: '2000',
        address: uniqueVancouverAddress('ui45'),
        city: 'Vancouver',
        postalCode: 'V6B 2A7',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);
      await selectVendorDropdown(page, 'Victor Alpha');
      await jumpCalendarToDate(page, targetDate);

      await expect(page.locator('.fc-event.slot-time-0900').first()).toHaveClass(/slot-available/);
      await attachProofScreenshot(page, testInfo, 'Morning 9:00 AM Slot Open Despite 28m Home Commute');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Max commute cap (145m > 120m limit) hard-blocks Agents from over-commute while keeping Admin flexible', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-46',
      area: 'Max Commute Limit Enforcement',
      role: 'Agent vs. Admin',
      summary:
        'When drive time from home is 145 minutes (above the 120-minute commute limit), Agents see zero bookable slots for that vendor on the date while Admins retain full scheduling flexibility.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, { defaultDurationMins: 145, defaultDistanceKm: 132 });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
      });

      await test.step('Agent sees zero available slots when commute (145m) exceeds vendor 120m limit', async () => {
        await loginAs(page, request, 'agent');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'agent',
          sqFt: '2000',
          address: uniqueVancouverAddress('ui46a'),
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        const availCount = await page.locator('.fc-event.slot-available').count();
        expect(availCount).toBe(0);
        await attachProofScreenshot(page, testInfo, 'Agent Blocked When Drive Exceeds 120m Max Commute');
      });

      await test.step('Admin is still allowed to schedule when drive exceeds 120m max commute', async () => {
        await loginAs(page, request, 'admin');
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role: 'admin',
          agentSearch: 'E2E Agent',
          sqFt: '2000',
          address: uniqueVancouverAddress('ui46b'),
          city: 'Vancouver',
          postalCode: 'V6B 2A7',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);

        const availCount = await page.locator('.fc-event.slot-available').count();
        expect(availCount).toBeGreaterThan(0);
        await attachProofScreenshot(page, testInfo, 'Admin Allowed Despite 145m Max Commute');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('External Google Calendar event with a real address enforces Google Maps travel buffer while synced Order # events are deduplicated', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-47',
      area: 'External Google Calendar Travel Integration',
      role: 'Admin',
      summary:
        'External Google Calendar event (9:00–10:00 AM at 4700 Kingsway, Burnaby — 26m away) blocks 10:00–10:30 AM (30m travel buffer), whereas a duplicate synced "Order #99999" summary at 2:00 PM is ignored so 2:00 PM remains open.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 12,
        rules: [
          {
            originIncludes: '4700 Kingsway',
            destIncludes: '100 Robson St',
            bidirectional: true,
            durationMins: 26,
            distanceKm: 13.5,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
        calendarEvents: [
          {
            id: 'ext-burnaby-1',
            summary: 'Personal Consultation',
            location: '4700 Kingsway, Burnaby, BC, Canada',
            start: `${targetDate}T09:00:00-08:00`,
            end: `${targetDate}T10:00:00-08:00`,
            all_day: false,
          },
          {
            id: 'ext-synced-order-dup',
            summary: 'Order #99999 - Synced Echo',
            location: '900 W Hastings St, Vancouver, BC, Canada',
            start: `${targetDate}T14:00:00-08:00`,
            end: `${targetDate}T15:00:00-08:00`,
            all_day: false,
          },
        ],
      });

      await loginAs(page, request, 'admin');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'admin',
        agentSearch: 'E2E Agent',
        sqFt: '2000',
        address: '100 Robson St',
        city: 'Vancouver',
        postalCode: 'V6B 2A7',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);
      await selectVendorDropdown(page, 'Victor Alpha');
      await jumpCalendarToDate(page, targetDate);

      await expect(page.locator('.fc-event.slot-time-0900').first()).toHaveClass(/slot-external-event/);
      await expect(page.locator('.fc-event.slot-time-1000').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1015').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1000').first()).toContainText(/Travel Adjustment \(30m\)/i);
      await expect(page.locator('.fc-event.slot-time-1030').first()).toHaveClass(/slot-available/);

      // Synced Order #99999 summary must be skipped -> 2:00 PM remains available
      await expect(page.locator('.fc-event.slot-time-1400').first()).toHaveClass(/slot-available/);
      await attachProofScreenshot(page, testInfo, 'External Event 30m Buffer & Synced Order Dedup');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('External Google Calendar event WITHOUT a location enforces a 60-minute safety buffer both before and after', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-48',
      area: 'External Google Calendar Travel Integration',
      role: 'Admin',
      summary:
        'An external Google Calendar event (2:00–3:00 PM) with no address location blocks a full 60-minute buffer before (1:00–2:00 PM) and after (3:00–4:00 PM), leaving 4:00 PM available.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, { defaultDurationMins: 12 });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
        calendarEvents: [
          {
            id: 'ext-no-loc-1',
            summary: 'Private Errand',
            location: '',
            start: `${targetDate}T14:00:00-08:00`,
            end: `${targetDate}T15:00:00-08:00`,
            all_day: false,
          },
        ],
      });

      await loginAs(page, request, 'admin');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'admin',
        agentSearch: 'E2E Agent',
        sqFt: '2000',
        address: uniqueVancouverAddress('ui48'),
        city: 'Vancouver',
        postalCode: 'V6B 2A7',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);
      await selectVendorDropdown(page, 'Victor Alpha');
      await jumpCalendarToDate(page, targetDate);

      await expect(page.locator('.fc-event.slot-time-1300').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1400').first()).toHaveClass(/slot-external-event/);
      await expect(page.locator('.fc-event.slot-time-1500').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1545').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1600').first()).toHaveClass(/slot-available/);
      await attachProofScreenshot(page, testInfo, 'No-Location External Event 60m Pre/Post Buffer');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Recommend Best Time scans next 7 days, lists nearby clustered slots, and click-to-jump selects the target date & slot', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-49',
      area: 'Multi-Day Recommend Best Time',
      role: 'Admin',
      summary:
        'Enables Recommend Best Time on Schedule, finds a future nearby booking within 30 mins in the next 7 days (12m drive -> 10:15 AM slot), and verifies clicking the suggestion jumps dates and selects the slot.',
    });

    const diag = attachQaDiagnostics(page);
    const clusterDate = getNextWorkingVancouverDate(3);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 52,
        rules: [
          {
            originIncludes: '100 Robson St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 12,
            distanceKm: 2.1,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [
          getVancouverDateOffset(1),
          getVancouverDateOffset(2),
          getVancouverDateOffset(3),
          getVancouverDateOffset(4),
          getVancouverDateOffset(5),
          getVancouverDateOffset(6),
          getVancouverDateOffset(7),
        ],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: clusterDate,
            startTime: '09:00:00',
            endTime: '10:00:00',
            address: '100 Robson St',
          },
        ],
      });

      await loginAs(page, request, 'admin');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'admin',
        agentSearch: 'E2E Agent',
        sqFt: '2000',
        address: '450 Homer St',
        city: 'Vancouver',
        postalCode: 'V6B 2V6',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);
      await toggleRecommendBestTime(page, true, 0);

      await expect(page.getByText('Best Nearby Times (Next 7 Days)')).toBeVisible();
      const recButton = page.locator('button').filter({ hasText: '10:15 AM' }).filter({ hasText: 'Victor' }).first();
      await expect(recButton).toBeVisible({ timeout: 15000 });
      await expect(recButton).toContainText('12m');
      await attachProofScreenshot(page, testInfo, 'Recommend Best Time 7-Day Panel');

      await recButton.click();
      await waitForSlotsCalculated(page);
      await expect(page.locator(`.fc-event.slot-date-${clusterDate}.slot-selected`).first()).toBeVisible({
        timeout: 10000,
      });
      await attachProofScreenshot(page, testInfo, 'Calendar Jumped and Selected Recommended Slot');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Recommend Best Time expands on-demand from 7 days to Days 8–14 when week 1 has no nearby clusters', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-50',
      area: 'Multi-Day Recommend Best Time',
      role: 'Admin',
      summary:
        'When Days 1–7 have no nearby clustered shoots within 30 minutes, Admin clicks "Search Days 8–14" to expand the scan window on demand and jumps directly to the week-2 match.',
    });

    const diag = attachQaDiagnostics(page);
    const week2Date = getNextWorkingVancouverDate(8);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 55,
        rules: [
          {
            originIncludes: '100 Robson St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 11,
            distanceKm: 1.9,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [
          getVancouverDateOffset(1),
          getVancouverDateOffset(2),
          getVancouverDateOffset(3),
          getVancouverDateOffset(4),
          getVancouverDateOffset(5),
          getVancouverDateOffset(6),
          getVancouverDateOffset(7),
          week2Date,
        ],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: week2Date,
            startTime: '09:00:00',
            endTime: '10:00:00',
            address: '100 Robson St',
          },
        ],
      });

      await loginAs(page, request, 'admin');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'admin',
        agentSearch: 'E2E Agent',
        sqFt: '2000',
        address: '450 Homer St',
        city: 'Vancouver',
        postalCode: 'V6B 2V6',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);
      await toggleRecommendBestTime(page, true, 0);

      await expect(page.getByText(/No clustered slots within 30 min/i)).toBeVisible();
      const searchMoreBtn = page.getByRole('button', { name: /Search Days 8–14/i }).first();
      await expect(searchMoreBtn).toBeVisible();
      await attachProofScreenshot(page, testInfo, 'Week 1 Empty State With Days 8-14 Button');

      await searchMoreBtn.click();
      await expect(page.getByText('Best Nearby Times (Next 14 Days)')).toBeVisible({ timeout: 15000 });
      const recButton = page.locator('button').filter({ hasText: '10:15 AM' }).filter({ hasText: 'Victor' }).first();
      await expect(recButton).toBeVisible({ timeout: 15000 });

      await recButton.click();
      await waitForSlotsCalculated(page);
      await expect(page.locator(`.fc-event.slot-date-${week2Date}.slot-selected`).first()).toBeVisible({
        timeout: 10000,
      });
      await attachProofScreenshot(page, testInfo, 'Week 2 Match Selected After Expansion');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Twilight photography enforces real 60m travel buffer from a cross-town late-afternoon shoot', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-51',
      area: 'Twilight Photography & Sunset Travel Protection',
      role: 'Admin & Agent',
      summary:
        'Schedules an afternoon cross-town booking (55m drive -> 60m buffer) ending 15 mins before the sunset window start and verifies early sunset slots are blocked for travel.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(3);
    const tw = calculateVancouverSunsetWindow(targetDate);
    const priorEndMins = tw.firstSlotMins - 15;
    const priorStartMins = priorEndMins - 60;

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 12,
        rules: [
          {
            originIncludes: '8500 River District',
            destIncludes: '100 Robson St',
            bidirectional: true,
            durationMins: 55,
            distanceKm: 28,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: targetDate,
            startTime: `${toHHmm(priorStartMins)}:00`,
            endTime: `${toHHmm(priorEndMins)}:00`,
            address: '8500 River District Crossing',
          },
        ],
      });

      await loginAs(page, request, 'admin');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'admin',
        agentSearch: 'E2E Agent',
        sqFt: '2000',
        address: '100 Robson St',
        city: 'Vancouver',
        postalCode: 'V6B 2A7',
      });
      await completeServicesStep(page, ['E2E Twilight Shoot']);
      await selectVendorDropdown(page, 'Victor Alpha');
      await jumpCalendarToDate(page, targetDate);

      const firstSunsetClass = `slot-time-${tw.firstSlotClassHHmm}`;
      await expect(page.locator(`.fc-event.${firstSunsetClass}`).first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-travel-adjustment').first()).toContainText(
        /Travel Adjustment \(60m\)/i
      );
      await attachProofScreenshot(page, testInfo, 'Twilight Sunset Start Blocked By 60m Travel');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Twilight "Recommend Best Time" excludes mid-day clusters, recommends only valid sunset-window slots, and submits cleanly', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-52',
      area: 'Twilight Photography & Sunset Travel Protection',
      role: 'Agent',
      summary:
        'Tests Option B smart Twilight clustering: Day A has a mid-day 9–10 AM nearby shoot (excluded), Day B has a nearby late-afternoon shoot ending right before sunset (recommended), clicks it, and submits HTTP 200/201.',
    });

    const diag = attachQaDiagnostics(page);
    let createdOrderUuid = '';
    let adminToken = '';

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      adminToken = adminAuth.token;
      const ids = await getSeededFixtureIds(request, adminToken);

      const dayB = await findCleanWeekdayOnDevApi(request, adminToken, ids.victorUuid, 2, 7);
      const dayA = getNextWorkingVancouverDate(1, [dayB]);
      const twB = calculateVancouverSunsetWindow(dayB);
      const afternoonEndMins = twB.firstSlotMins - 15;
      const afternoonStartMins = afternoonEndMins - 60;

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 55,
        rules: [
          {
            originIncludes: '100 Robson St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 10,
            distanceKm: 1.5,
          },
          {
            originIncludes: '555 W Hastings St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 10,
            distanceKm: 1.5,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [
          getVancouverDateOffset(1),
          getVancouverDateOffset(2),
          getVancouverDateOffset(3),
          getVancouverDateOffset(4),
          getVancouverDateOffset(5),
          getVancouverDateOffset(6),
          getVancouverDateOffset(7),
        ],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: dayA,
            startTime: '09:00:00',
            endTime: '10:00:00',
            address: '100 Robson St',
          },
          {
            date: dayB,
            startTime: `${toHHmm(afternoonStartMins)}:00`,
            endTime: `${toHHmm(afternoonEndMins)}:00`,
            address: '100 Robson St',
          },
        ],
      });

      await loginAs(page, request, 'agent');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'agent',
        sqFt: '2000',
        address: '450 Homer St',
        city: 'Vancouver',
        postalCode: 'V6B 2V6',
      });
      await completeServicesStep(page, ['E2E Twilight Shoot']);
      await toggleRecommendBestTime(page, true, 0);

      await expect(page.getByText('Best Nearby Twilight Times (Next 7 Days)')).toBeVisible();

      const recPanel = page.locator('div').filter({ has: page.getByText('Best Nearby Twilight Times') }).last();
      // Mid-day 10:15 AM from Day A must NEVER appear in Twilight recommendations
      await expect(recPanel.getByText('10:15 AM')).toHaveCount(0);

      const twilightRecBtn = recPanel.locator('button').filter({ hasText: 'Best Fit' }).first();
      await expect(twilightRecBtn).toBeVisible({ timeout: 15000 });
      await attachProofScreenshot(page, testInfo, 'Twilight Smart Sunset Clustering List');

      await twilightRecBtn.click();
      await waitForSlotsCalculated(page);
      await expect(page.locator(`.fc-event.slot-date-${dayB}.slot-selected`).first()).toBeVisible({
        timeout: 10000,
      });
      await attachProofScreenshot(page, testInfo, 'Twilight Recommended Sunset Slot Selected');

      const result = await completeBookingAndSubmit(page, testInfo);
      expect([200, 201]).toContain(result.status);
      createdOrderUuid =
        result.responseBody?.data?.uuid || result.responseBody?.order?.uuid || result.responseBody?.uuid || '';
    } finally {
      await cancelOrderSafely(request, adminToken, createdOrderUuid);
      await diag.flush(testInfo);
    }
  });

  test('Strict Admin vs Agent UX policy shows full travel details & color legend to Admins while keeping Agent UI simple', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-53',
      area: 'Admin Detail vs Agent Simplicity Policy',
      role: 'Admin & Agent',
      summary:
        'Validates that Admins see the Travel Color Legend, Travel Adjustment labels, drive minutes, and adjacent order info while Agents see a zero-friction clean view without internal address/minute clutter.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      const setupTravelView = async (role: 'admin' | 'agent') => {
        await configureDistanceMatrixMock(page, {
          defaultDurationMins: 12,
          rules: [
            {
              originIncludes: '100 Robson St',
              destIncludes: '450 Homer St',
              bidirectional: true,
              durationMins: 12,
              distanceKm: 2.2,
            },
          ],
        });
        await augmentScheduleFixtures(page, {
          victorUuid: ids.victorUuid,
          victorId: ids.victorId,
          defaultServiceUuid: ids.hdrServiceUuid,
          commuteMinutes: 120,
          isolatedDates: [
            getVancouverDateOffset(1),
            getVancouverDateOffset(2),
            getVancouverDateOffset(3),
            getVancouverDateOffset(4),
            getVancouverDateOffset(5),
            getVancouverDateOffset(6),
            getVancouverDateOffset(7),
          ],
          replaceVictorCalendarEvents: true,
          syntheticOrders: [
            {
              date: targetDate,
              startTime: '09:00:00',
              endTime: '10:00:00',
              address: '100 Robson St',
            },
          ],
        });

        await loginAs(page, request, role);
        await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
        await completePropertyStep(page, {
          role,
          agentSearch: role === 'admin' ? 'E2E Agent' : undefined,
          sqFt: '2000',
          address: '450 Homer St',
          city: 'Vancouver',
          postalCode: 'V6B 2V6',
        });
        await completeServicesStep(page, ['E2E HDR Photos']);
        await selectVendorDropdown(page, 'Victor Alpha');
        await jumpCalendarToDate(page, targetDate);
        await toggleRecommendBestTime(page, true, 0);
      };

      await test.step('Admin sees full travel decision metadata and color legend', async () => {
        await setupTravelView('admin');
        await expect(page.getByText('Travel Time Within 15 Minutes')).toBeVisible();
        await expect(page.getByText('Estimated / Fallback')).toBeVisible();
        await expect(page.locator('.fc-event.slot-travel-adjustment').first()).toContainText(/Travel Adjustment/i);
        await expect(page.getByText(/12m drive after/i).first()).toBeVisible();
        await attachProofScreenshot(page, testInfo, 'Admin Full Travel Metadata & Legend');
      });

      await test.step('Agent sees simplified UI with zero travel legend or internal origin leaks', async () => {
        await setupTravelView('agent');
        await expect(page.getByText('Travel Time Within 15 Minutes')).toHaveCount(0);
        await expect(page.getByText('Estimated / Fallback')).toHaveCount(0);
        await expect(page.locator('.fc-event.slot-travel-adjustment')).toHaveCount(0);
        await expect(page.getByText('Best Fit').first()).toBeVisible();
        await expect(page.getByText(/12m drive after/i)).toHaveCount(0);
        await attachProofScreenshot(page, testInfo, 'Agent Simplified Zero-Clutter View');
      });
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Google Maps Distance Matrix failure triggers 30m conservative fallback buffer and displays fallback alert to Admin only', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-54',
      area: 'API Resilience & Fallback Buffers',
      role: 'Admin & Agent',
      summary:
        'Simulates Google DistanceMatrix OVER_QUERY_LIMIT failure, confirms the scheduler stays responsive using a conservative 30m fallback buffer, and shows the fallback warning banner only to Admins.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        serviceStatus: 'OVER_QUERY_LIMIT',
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: targetDate,
            startTime: '09:00:00',
            endTime: '10:00:00',
            address: '100 Robson St',
          },
        ],
      });

      await loginAs(page, request, 'admin');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'admin',
        agentSearch: 'E2E Agent',
        sqFt: '2000',
        address: '450 Homer St',
        city: 'Vancouver',
        postalCode: 'V6B 2V6',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);
      await selectVendorDropdown(page, 'Victor Alpha');
      await jumpCalendarToDate(page, targetDate);

      await expect(page.getByText(/Fallback travel estimates are active/i)).toBeVisible();
      await expect(page.locator('.fc-event.slot-time-1000').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1015').first()).toHaveClass(/slot-travel-adjustment/);
      await expect(page.locator('.fc-event.slot-time-1030').first()).toHaveClass(/slot-available/);
      await attachProofScreenshot(page, testInfo, 'Admin Sees Conservative 30m Fallback Warning');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Consecutive-booking rule (next_booking_slot_only) enforces the exact post-travel start slot (10:30 AM after 10:00 AM + 30m buffer)', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-55',
      area: 'Consecutive Slot Rule + Travel Buffer Integration',
      role: 'Agent',
      summary:
        'Enables next_booking_slot_only on Victor Alpha with an existing 9:00–10:00 AM shoot 22 mins away (30m buffer) and verifies Floor Plan restricts post-booking start strictly to 10:30 AM.',
    });

    const diag = attachQaDiagnostics(page);
    const targetDate = getNextWorkingVancouverDate(2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 12,
        rules: [
          {
            originIncludes: '100 Robson St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 22,
            distanceKm: 11.4,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        nextBookingSlotOnly: true,
        isolatedDates: [targetDate],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: targetDate,
            startTime: '09:00:00',
            endTime: '10:00:00',
            address: '100 Robson St',
          },
        ],
      });

      await loginAs(page, request, 'agent');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'agent',
        sqFt: '1500',
        address: '450 Homer St',
        city: 'Vancouver',
        postalCode: 'V6B 2V6',
      });
      await completeServicesStep(page, ['E2E Floor Plan']);
      await selectVendorDropdown(page, 'Victor Alpha');
      await jumpCalendarToDate(page, targetDate);

      // 10:00 & 10:15 blocked by 30m travel buffer; 10:30 AM is the forced consecutive start; 2:00 PM is blocked by consecutive rule
      await expect(page.locator('.fc-event.slot-time-1000').first()).not.toHaveClass(/slot-available/);
      await expect(page.locator('.fc-event.slot-time-1015').first()).not.toHaveClass(/slot-available/);
      await expect(page.locator('.fc-event.slot-time-1030').first()).toHaveClass(/slot-available/);
      await expect(page.locator('.fc-event.slot-time-1400').first()).not.toHaveClass(/slot-available/);
      await attachProofScreenshot(page, testInfo, 'Consecutive Rule Starts Strictly at 10:30 AM After 30m Travel');
    } finally {
      await diag.flush(testInfo);
    }
  });

  test('Rapid toggling of Recommend Best Time, cross-date jumping, and vendor switching keep exact 60-minute selection with zero leaked slots', async ({
    page,
    request,
  }, testInfo) => {
    annotateBusinessCase(testInfo, {
      caseId: 'UI-56',
      area: 'State Stability & Rapid User Switching',
      role: 'Agent',
      summary:
        'Rapidly selects a multi-day recommended slot, toggles Recommend Best Time off, navigates to a different weekday, replaces selection, and verifies zero stale slots remain.',
    });

    const diag = attachQaDiagnostics(page);
    const [dateA, dateB] = getFutureWorkingVancouverDates(2, 2);

    try {
      const adminAuth = await loginAs(page, request, 'admin');
      const ids = await getSeededFixtureIds(request, adminAuth.token);

      await configureDistanceMatrixMock(page, {
        defaultDurationMins: 50,
        rules: [
          {
            originIncludes: '100 Robson St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 12,
            distanceKm: 2.0,
          },
          {
            originIncludes: '555 W Hastings St',
            destIncludes: '450 Homer St',
            bidirectional: true,
            durationMins: 12,
            distanceKm: 2.0,
          },
        ],
      });
      await augmentScheduleFixtures(page, {
        victorUuid: ids.victorUuid,
        victorId: ids.victorId,
        defaultServiceUuid: ids.hdrServiceUuid,
        commuteMinutes: 120,
        isolatedDates: [
          getVancouverDateOffset(1),
          dateA,
          dateB,
        ],
        replaceVictorCalendarEvents: true,
        syntheticOrders: [
          {
            date: dateA,
            startTime: '09:00:00',
            endTime: '10:00:00',
            address: '100 Robson St',
          },
        ],
      });

      await loginAs(page, request, 'agent');
      await page.goto('/dashboard/orders/create', { waitUntil: 'networkidle' });
      await completePropertyStep(page, {
        role: 'agent',
        sqFt: '2000',
        address: '450 Homer St',
        city: 'Vancouver',
        postalCode: 'V6B 2V6',
      });
      await completeServicesStep(page, ['E2E HDR Photos']);

      // 1. Toggle Recommend Best Time ON -> click match on dateA
      await toggleRecommendBestTime(page, true, 0);
      const recBtn = page.locator('button').filter({ hasText: '10:15 AM' }).filter({ hasText: 'Best Fit' }).first();
      await expect(recBtn).toBeVisible({ timeout: 15000 });
      await recBtn.click();
      await waitForSlotsCalculated(page);
      await expect(page.locator(`.fc-event.slot-date-${dateA}.slot-selected`).first()).toBeVisible();

      // 2. Toggle Recommend Best Time OFF -> jump to dateB -> select 9:00 AM -> accept replacement modal
      await toggleRecommendBestTime(page, false, 0);
      await selectVendorDropdown(page, 'Victor Alpha', 0);
      const replaceOk1 = page.getByRole('button', { name: /^OK$|^Confirm$/i }).first();
      if (await replaceOk1.isVisible({ timeout: 1000 }).catch(() => false)) {
        await replaceOk1.click();
      }
      await jumpCalendarToDate(page, dateB, 0);
      await selectAvailableTimeSlot(page, { preferredVendorName: 'Victor Alpha', slotEventIndex: 0 });

      await expect(page.locator(`.fc-event.slot-date-${dateB}.slot-selected`)).toHaveCount(1);
      await expect(page.getByText(/60 min/i).first()).toBeVisible();
      await expect(page.getByRole('button', { name: /^Next$/i }).first()).toBeEnabled();
      await attachProofScreenshot(page, testInfo, 'Clean Single Grouped Selection After Rapid Navigation');
    } finally {
      await diag.flush(testInfo);
    }
  });
});

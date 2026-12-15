import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { fetchWithRateLimitGuard, waitForApiBudget } from './apiRateLimiter';
import { E2E_CONFIG, getVancouverDateOffset } from './authAndMocks';
import { waitForSlotsCalculated } from './bookingFlow';

export interface DistanceRule {
  originIncludes?: string;
  destIncludes?: string;
  bidirectional?: boolean;
  durationMins: number;
  distanceKm?: number;
  status?: 'OK' | 'NOT_FOUND' | 'ZERO_RESULTS';
}

export interface DistanceMatrixMockConfig {
  rules?: DistanceRule[];
  defaultDurationMins?: number;
  defaultDistanceKm?: number;
  defaultElementStatus?: 'OK' | 'NOT_FOUND' | 'ZERO_RESULTS';
  serviceStatus?: 'OK' | 'OVER_QUERY_LIMIT' | 'REQUEST_DENIED' | 'UNKNOWN_ERROR';
}

export interface SeededIds {
  victorUuid: string;
  victorId: number | string;
  victorHomeAddress: string;
  vanessaUuid: string;
  charlieUuid: string;
  hdrServiceUuid: string;
  floorPlanServiceUuid: string;
  twilightServiceUuid: string;
}

export interface SyntheticOrderInput {
  date: string;
  startTime: string; // HH:mm:ss
  endTime: string; // HH:mm:ss
  address: string;
  city?: string;
  province?: string;
  country?: string;
  serviceUuid?: string;
  vendorUuid?: string;
  vendorId?: number | string;
  vendorFirstName?: string;
  vendorLastName?: string;
}

export interface ExternalCalendarEventInput {
  id: string;
  summary: string;
  location?: string;
  start: string; // ISO string with offset e.g. 2026-12-17T10:00:00-08:00
  end: string;
  all_day?: boolean;
  status?: string;
}

export interface ScheduleFixtureOptions {
  victorUuid: string;
  victorId?: number | string;
  defaultServiceUuid: string;
  commuteMinutes?: number;
  nextBookingSlotOnly?: boolean;
  isolatedDates?: string[];
  syntheticOrders?: SyntheticOrderInput[];
  replaceVictorCalendarEvents?: boolean;
  calendarEvents?: ExternalCalendarEventInput[];
  clearOtherVendorBookingsOnDates?: string[];
}

const seededIdsCache = new Map<string, SeededIds>();

/**
 * Configures per-test Google Maps DistanceMatrix rules on the Playwright page
 * and resets bcf_travel_matrix_cache_v1 so cached legs never bleed across scenarios.
 */
export async function configureDistanceMatrixMock(
  page: Page,
  config: DistanceMatrixMockConfig
): Promise<void> {
  await page.addInitScript((cfg) => {
    (window as any).__BCF_E2E_DISTANCE_RULES__ = cfg;
    try {
      window.sessionStorage.removeItem('bcf_travel_matrix_cache_v1');
    } catch {
      // ignore storage errors before navigation
    }
  }, config);

  const currentUrl = page.url();
  if (currentUrl.startsWith('http://') || currentUrl.startsWith('https://')) {
    await page
      .evaluate((cfg) => {
        (window as any).__BCF_E2E_DISTANCE_RULES__ = cfg;
        try {
          window.sessionStorage.removeItem('bcf_travel_matrix_cache_v1');
        } catch {
          // ignore
        }
      }, config)
      .catch(() => undefined);
  }
}

/**
 * Returns the day of week (0=Sun..6=Sat) in America/Vancouver for a YYYY-MM-DD string.
 */
export function getVancouverDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcMidday = new Date(Date.UTC(y, m - 1, d, 20, 0, 0));
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Vancouver',
    weekday: 'short',
  }).format(utcMidday);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? 1;
}

/**
 * Picks the next weekday (Mon-Fri) in America/Vancouver starting at >= minDaysAhead,
 * skipping Victor Alpha's seeded T+10..T+12 multi-day time-off and any excluded dates.
 */
export function getNextWorkingVancouverDate(
  minDaysAhead = 1,
  excludeDates: string[] = []
): string {
  const seededBlocked = new Set<string>([
    getVancouverDateOffset(10),
    getVancouverDateOffset(11),
    getVancouverDateOffset(12),
    ...excludeDates,
  ]);

  for (let offset = minDaysAhead; offset <= 45; offset++) {
    const candidate = getVancouverDateOffset(offset);
    if (seededBlocked.has(candidate)) continue;
    const dow = getVancouverDayOfWeek(candidate);
    if (dow >= 1 && dow <= 5) {
      return candidate;
    }
  }
  return getVancouverDateOffset(minDaysAhead);
}

/**
 * Returns `count` distinct working weekdays in America/Vancouver starting at >= minDaysAhead.
 */
export function getFutureWorkingVancouverDates(
  count: number,
  minDaysAhead = 1,
  excludeDates: string[] = []
): string[] {
  const out: string[] = [];
  const used = new Set(excludeDates);
  let cursorOffset = minDaysAhead;
  while (out.length < count && cursorOffset <= 60) {
    const candidate = getVancouverDateOffset(cursorOffset);
    cursorOffset += 1;
    if (
      used.has(candidate) ||
      candidate === getVancouverDateOffset(10) ||
      candidate === getVancouverDateOffset(11) ||
      candidate === getVancouverDateOffset(12)
    ) {
      continue;
    }
    const dow = getVancouverDayOfWeek(candidate);
    if (dow >= 1 && dow <= 5) {
      out.push(candidate);
      used.add(candidate);
    }
  }
  return out;
}

/**
 * Finds a clean weekday with no existing Victor Alpha slots on the live Dev API
 * (ideal when tests submit real POST /api/orders payloads that shouldn't collide with prior runs).
 */
export async function findCleanWeekdayOnDevApi(
  request: APIRequestContext,
  token: string,
  victorUuid: string,
  minDaysAhead = 2,
  maxDaysAhead = 21,
  excludeDates: string[] = []
): Promise<string> {
  await waitForApiBudget(`${E2E_CONFIG.apiUrl}/api/order-slots`);
  const res = await request.get(`${E2E_CONFIG.apiUrl}/api/order-slots`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const blockedDates = new Set<string>(excludeDates);
  if (res.ok()) {
    const json = await res.json();
    const slots = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
    for (const s of slots) {
      const vid = s?.vendor?.uuid || s?.vendor_id;
      if (vid === victorUuid && s?.date && String(s?.status || '').toLowerCase() !== 'cancelled') {
        blockedDates.add(String(s.date));
      }
    }
  }

  for (let d = minDaysAhead; d <= maxDaysAhead; d++) {
    const candidate = getVancouverDateOffset(d);
    if (
      blockedDates.has(candidate) ||
      candidate === getVancouverDateOffset(10) ||
      candidate === getVancouverDateOffset(11) ||
      candidate === getVancouverDateOffset(12)
    ) {
      continue;
    }
    const dow = getVancouverDayOfWeek(candidate);
    if (dow >= 1 && dow <= 5) {
      return candidate;
    }
  }

  return getNextWorkingVancouverDate(minDaysAhead, excludeDates);
}

function formatMinsToHHmm(totalMins: number): string {
  const m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Deterministic Vancouver (49.2827, -123.1207) sunset window calculation matching
 * backend TwilightCalculatorService.php & lib/travelTimeEngine.ts.
 */
export function calculateVancouverSunsetWindow(dateStr: string): {
  sunsetMins: number;
  windowStartMins: number;
  windowEndMins: number;
  windowStartHHmm: string;
  windowEndHHmm: string;
  firstSlotMins: number;
  firstSlotHHmm: string;
  firstSlotClassHHmm: string;
} {
  const lat = 49.2827;
  const lng = -123.1207;
  const [y, m, d] = dateStr.split('-').map(Number);
  const deg2rad = (deg: number) => (deg * Math.PI) / 180;
  const rad2deg = (rad: number) => (rad * 180) / Math.PI;
  const utcMidnight = Date.UTC(y, m - 1, d);
  const utcJan1 = Date.UTC(y, 0, 1);
  const N = Math.floor((utcMidnight - utcJan1) / 86400000) + 1;

  const lngHour = lng / 15.0;
  const t = N + (18.0 - lngHour) / 24.0;
  const M = 0.9856 * t - 3.289;
  let L = M + 1.916 * Math.sin(deg2rad(M)) + 0.02 * Math.sin(deg2rad(2 * M)) + 282.634;
  L = ((L % 360) + 360) % 360;
  let RA = rad2deg(Math.atan(0.91764 * Math.tan(deg2rad(L))));
  RA = ((RA % 360) + 360) % 360;
  RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15.0;
  const sinDec = 0.39782 * Math.sin(deg2rad(L));
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH =
    (Math.cos(deg2rad(90.8333)) - sinDec * Math.sin(deg2rad(lat))) /
    (cosDec * Math.cos(deg2rad(lat)));
  const H = rad2deg(Math.acos(cosH)) / 15.0;
  const T = H + RA - 0.06571 * t - 6.622;
  const UTRaw = T - lngHour;
  const dayOffset = Math.floor(UTRaw / 24.0);
  const UT = UTRaw - dayOffset * 24.0;
  const utSec = Math.round(UT * 3600);
  const utcDt = new Date(
    Date.UTC(y, m - 1, d + dayOffset, Math.floor(utSec / 3600), Math.floor((utSec % 3600) / 60), 0)
  );
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Vancouver',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(utcDt);
  const map: Record<string, string> = {};
  parts.forEach((p) => {
    if (p.type !== 'literal') map[p.type] = p.value;
  });
  const localH = Number(map.hour) === 24 ? 0 : Number(map.hour);
  const sunsetMins = localH * 60 + Number(map.minute);
  const windowStartMins = sunsetMins - 45;
  const windowEndMins = sunsetMins + 15;
  const firstSlotMins = Math.ceil(windowStartMins / 15) * 15;

  return {
    sunsetMins,
    windowStartMins,
    windowEndMins,
    windowStartHHmm: formatMinsToHHmm(windowStartMins),
    windowEndHHmm: formatMinsToHHmm(windowEndMins),
    firstSlotMins,
    firstSlotHHmm: formatMinsToHHmm(firstSlotMins),
    firstSlotClassHHmm: formatMinsToHHmm(firstSlotMins).replace(':', ''),
  };
}

/**
 * Fetches and caches UUIDs for the E2E seeded vendors and services once per run.
 */
export async function getSeededFixtureIds(
  request: APIRequestContext,
  token: string
): Promise<SeededIds> {
  const existing = seededIdsCache.get('default');
  if (existing) return existing;

  await waitForApiBudget(`${E2E_CONFIG.apiUrl}/api/vendors`);
  const vRes = await request.get(`${E2E_CONFIG.apiUrl}/api/vendors`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(vRes.ok()).toBeTruthy();
  const vJson = await vRes.json();
  const vendors: any[] = Array.isArray(vJson?.data) ? vJson.data : Array.isArray(vJson) ? vJson : [];

  await waitForApiBudget(`${E2E_CONFIG.apiUrl}/api/services`);
  const sRes = await request.get(`${E2E_CONFIG.apiUrl}/api/services`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(sRes.ok()).toBeTruthy();
  const sJson = await sRes.json();
  const services: any[] = Array.isArray(sJson?.data) ? sJson.data : Array.isArray(sJson) ? sJson : [];

  const victor = vendors.find((v) => v.email === E2E_CONFIG.vendor.email || v.first_name === 'Victor');
  const vanessa = vendors.find((v) => v.first_name === 'Vanessa');
  const charlie = vendors.find((v) => v.first_name === 'Charlie');
  const hdr = services.find((s) => String(s.name || '').includes('E2E HDR Photos'));
  const fp = services.find((s) => String(s.name || '').includes('E2E Floor Plan'));
  const tw = services.find((s) => String(s.name || '').includes('E2E Twilight Shoot'));

  const homeObj = (victor?.addresses || []).find((a: any) => a?.type === 'start_location');
  const victorHomeAddress = homeObj
    ? `${homeObj.address_line_1}, ${homeObj.city}, ${homeObj.province}, ${homeObj.country}`
    : '555 W Hastings St, Vancouver, BC, Canada';

  const result: SeededIds = {
    victorUuid: victor?.uuid || '',
    victorId: victor?.id || '',
    victorHomeAddress,
    vanessaUuid: vanessa?.uuid || '',
    charlieUuid: charlie?.uuid || '',
    hdrServiceUuid: hdr?.uuid || '',
    floorPlanServiceUuid: fp?.uuid || '',
    twilightServiceUuid: tw?.uuid || '',
  };

  seededIdsCache.set('default', result);
  return result;
}

/**
 * Intercepts GET /api/vendors* and GET /api/orders* cleanly (using fetchWithRateLimitGuard)
 * to set commute_minutes, next_booking_slot_only, external Google Calendar events, and
 * synthetic orders for deterministic travel/clustering scenarios without polluting Dev DB.
 */
export async function augmentScheduleFixtures(
  page: Page,
  options: ScheduleFixtureOptions
): Promise<void> {
  await page.route('**/api/vendors*', async (route) => {
    const req = route.request();
    if (req.method().toUpperCase() !== 'GET') {
      return route.continue();
    }

    const response = await fetchWithRateLimitGuard(route);
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) {
      return route.fulfill({ response });
    }

    const json = await response.json();
    const list = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : null;

    if (list) {
      for (const vendor of list) {
        const isVictor =
          vendor?.uuid === options.victorUuid ||
          vendor?.email === E2E_CONFIG.vendor.email ||
          vendor?.first_name === 'Victor';

        if (!isVictor) continue;

        if (typeof options.commuteMinutes === 'number' && vendor.work_hours) {
          vendor.work_hours = {
            ...vendor.work_hours,
            commute_minutes: options.commuteMinutes,
          };
        }

        if (typeof options.nextBookingSlotOnly === 'boolean') {
          vendor.settings = {
            ...(vendor.settings || {}),
            next_booking_slot_only: options.nextBookingSlotOnly,
          };
        }

        if (options.calendarEvents) {
          vendor.calendar_events = options.replaceVictorCalendarEvents
            ? [...options.calendarEvents]
            : [...(vendor.calendar_events || []), ...options.calendarEvents];
        } else if (options.replaceVictorCalendarEvents) {
          vendor.calendar_events = [];
        }
      }
    }

    await route.fulfill({ response, json });
  });

  if (options.syntheticOrders || (options.isolatedDates && options.isolatedDates.length > 0)) {
    const isolatedSet = new Set(options.isolatedDates || []);
    await page.route('**/api/orders*', async (route) => {
      const req = route.request();
      let pathname = '';
      try {
        pathname = new URL(req.url()).pathname.replace(/\/+$/, '');
      } catch {
        return route.continue();
      }

      if (req.method().toUpperCase() !== 'GET' || pathname !== '/api/orders') {
        return route.continue();
      }

      const response = await fetchWithRateLimitGuard(route);
      const contentType = response.headers()['content-type'] || '';
      if (!contentType.includes('application/json')) {
        return route.fulfill({ response });
      }

      const json = await response.json();
      const ordersArr: any[] | null = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json)
          ? json
          : null;

      if (ordersArr) {
        if (isolatedSet.size > 0) {
          for (const ord of ordersArr) {
            if (Array.isArray(ord?.slots)) {
              ord.slots = ord.slots.filter((s: any) => !isolatedSet.has(String(s?.date || '')));
            }
          }
        }

        (options.syntheticOrders || []).forEach((syn, idx) => {
          const vUuid = syn.vendorUuid || options.victorUuid;
          const vId = syn.vendorId ?? options.victorId ?? 0;
          const fullAddr = `${syn.address}, ${syn.city || 'Vancouver'}, ${syn.province || 'BC'}, ${syn.country || 'Canada'}`;
          ordersArr.push({
            id: 980000 + idx,
            uuid: `e2e-synthetic-order-${idx}-${Date.now()}`,
            order_status: 'Processing',
            payment_status: 'UNPAID',
            property_address: fullAddr,
            property_location: '',
            property: {
              address: syn.address,
              city: syn.city || 'Vancouver',
              province: syn.province || 'BC',
              country: syn.country || 'Canada',
            },
            agent: { first_name: 'E2E', last_name: 'Agent' },
            slots: [
              {
                id: 990000 + idx,
                uuid: `e2e-synthetic-slot-${idx}-${Date.now()}`,
                vendor_id: vUuid,
                vendor: {
                  uuid: vUuid,
                  id: vId,
                  first_name: syn.vendorFirstName || 'Victor',
                  last_name: syn.vendorLastName || 'Alpha',
                },
                service_id: syn.serviceUuid || options.defaultServiceUuid,
                date: syn.date,
                start_time: syn.startTime,
                end_time: syn.endTime,
                address: fullAddr,
                status: 'booked',
              },
            ],
          });
        });
      }

      await route.fulfill({ response, json });
    });
  }
}

/**
 * Jumps Master Date Selection directly to an exact YYYY-MM-DD working date,
 * even if that date currently has 0 available slots (unlike `.fc-customNext-button` which skips full/blocked days).
 */
export async function jumpCalendarToDate(
  page: Page,
  targetDateYYYYMMDD: string,
  serviceIndex = 0
): Promise<void> {
  await waitForSlotsCalculated(page);

  const calendar = page.locator('.fc').nth(serviceIndex);
  await calendar.waitFor({ state: 'visible', timeout: 15000 });

  const alreadyOnDate = (await calendar.locator(`.fc-event.slot-date-${targetDateYYYYMMDD}`).count()) > 0;
  if (alreadyOnDate) return;

  const masterTrigger = page
    .locator('xpath=//span[normalize-space()="Master Date Selection:"]/following-sibling::button[1]')
    .first();
  await masterTrigger.click();

  const popoverCal = page.locator('[data-slot="calendar"]').last();
  await popoverCal.waitFor({ state: 'visible', timeout: 8000 });

  const [y, m, d] = targetDateYYYYMMDD.split('-').map(Number);
  const targetMonthLabel = new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  for (let nav = 0; nav < 3; nav++) {
    const caption = await popoverCal.innerText();
    if (caption.includes(targetMonthLabel)) break;
    await popoverCal.locator('button[aria-label*="next" i]').first().click();
    await page.waitForTimeout(150);
  }

  const dayButton = popoverCal
    .locator('button[data-day]:not([disabled])')
    .filter({ hasNot: page.locator('..[data-outside="true"]') })
    .filter({ hasText: new RegExp(`^${d}$`) })
    .first();

  if (await dayButton.isVisible().catch(() => false)) {
    await dayButton.click();
  } else {
    // Fallback using normalized date matching on data-day attribute
    const clicked = await page.evaluate(
      ({ targetY, targetM, targetD }) => {
        const cal = document.querySelector('[data-slot="calendar"]');
        if (!cal) return false;
        const buttons = Array.from(cal.querySelectorAll('button[data-day]')) as HTMLButtonElement[];
        for (const btn of buttons) {
          if (btn.disabled) continue;
          const dayCell = btn.closest('[data-outside="true"]');
          if (dayCell) continue;
          const raw = btn.getAttribute('data-day');
          if (!raw) continue;
          const parsed = new Date(raw);
          if (
            !Number.isNaN(parsed.getTime()) &&
            parsed.getFullYear() === targetY &&
            parsed.getMonth() + 1 === targetM &&
            parsed.getDate() === targetD
          ) {
            btn.click();
            return true;
          }
        }
        return false;
      },
      { targetY: y, targetM: m, targetD: d }
    );
    expect(clicked, `Expected date ${targetDateYYYYMMDD} to be clickable in Master Date calendar`).toBe(true);
  }

  await page.waitForTimeout(300);
  await waitForSlotsCalculated(page);
  await calendar
    .locator(`.fc-event.slot-date-${targetDateYYYYMMDD}`)
    .first()
    .waitFor({ state: 'visible', timeout: 15000 });
}

/**
 * Toggles the "Recommend Best Time" switch and waits for multi-day travel clustering to settle.
 */
export async function toggleRecommendBestTime(
  page: Page,
  enable: boolean,
  serviceIndex = 0
): Promise<void> {
  const sw = page.locator(`#recommend-time-${serviceIndex}`);
  await sw.waitFor({ state: 'visible', timeout: 10000 });
  const checked = (await sw.getAttribute('aria-checked')) === 'true';
  if (checked !== enable) {
    await sw.click();
  }

  if (enable) {
    await page.getByText(/Best Nearby.*Times/i).first().waitFor({ state: 'visible', timeout: 15000 });
    const spinnerText = page.getByText(/Finding closest adjacent appointments/i);
    if (await spinnerText.isVisible({ timeout: 1500 }).catch(() => false)) {
      await spinnerText.waitFor({ state: 'hidden', timeout: 25000 });
    }
    await page.waitForTimeout(400);
  } else {
    await page.waitForTimeout(300);
  }
}

/**
 * Best-effort cleanup of orders created on the Dev backend during submission tests.
 */
export async function cancelOrderSafely(
  request: APIRequestContext,
  adminToken: string,
  orderUuid?: string
): Promise<void> {
  if (!orderUuid) return;
  try {
    await request.post(`${E2E_CONFIG.apiUrl}/api/orders/${orderUuid}/cancel`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { reason: 'E2E automated test cleanup' },
    });
  } catch {
    // Ignore cleanup errors
  }
}

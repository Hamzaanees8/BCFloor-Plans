import type { Page, APIRequestContext, TestInfo } from '@playwright/test';
import {
  attachApiRateLimitGuard,
  fetchWithRateLimitGuard,
  waitForApiBudget,
} from './apiRateLimiter';

/**
 * Adds plain-English business metadata for the Executive/Client HTML report.
 */
export function annotateBusinessCase(
  testInfo: TestInfo,
  meta: { caseId: string; area: string; role: string; summary: string }
): void {
  testInfo.annotations.push(
    { type: 'caseId', description: meta.caseId },
    { type: 'area', description: meta.area },
    { type: 'role', description: meta.role },
    { type: 'summary', description: meta.summary }
  );
}

/**
 * Captures a visual proof screenshot on PASS (embedded directly into client-summary.html).
 */
export async function attachProofScreenshot(
  page: Page,
  testInfo: TestInfo,
  label: string
): Promise<void> {
  const buffer = await page.screenshot({ fullPage: false });
  await testInfo.attach(label, {
    body: buffer,
    contentType: 'image/png',
  });
}

export const E2E_CONFIG = {
  baseUrl: process.env.E2E_BASE_URL || 'http://localhost:3000',
  apiUrl: process.env.E2E_API_URL || 'http://localhost:8000',
  admin: {
    email: process.env.E2E_ADMIN_EMAIL || 'admin@e2e.test',
    password: process.env.E2E_ADMIN_PASSWORD || 'Password123!',
  },
  agent: {
    email: process.env.E2E_AGENT_EMAIL || 'agent@e2e.test',
    password: process.env.E2E_AGENT_PASSWORD || 'Password123!',
  },
  vendor: {
    email: process.env.E2E_VENDOR_EMAIL || 'vendora@e2e.test',
    password: process.env.E2E_VENDOR_PASSWORD || 'Password123!',
  },
};

export type E2ERole = 'admin' | 'agent' | 'vendor';

// Cache API login tokens per role across tests so we never hit Laravel's throttle:10,1 on /api/login
const authCache = new Map<E2ERole, { token: string; user: Record<string, unknown> }>();

/**
 * Authenticates via POST /api/login (cached per role) and injects localStorage tokens matching bcf-admin's login flow.
 */
export async function loginAs(
  page: Page,
  request: APIRequestContext,
  role: E2ERole
): Promise<{ token: string; user: Record<string, unknown> }> {
  let cached = authCache.get(role);

  if (!cached) {
    const creds = E2E_CONFIG[role];
    const loginPayload = {
      email: creds.email,
      password: creds.password,
      role,
    };

    let res;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await waitForApiBudget(`${E2E_CONFIG.apiUrl}/api/login`);
        res = await request.post(`${E2E_CONFIG.apiUrl}/api/login`, { data: loginPayload });
        break;
      } catch (err) {
        if (attempt === 1) throw err;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }

    if (!res) {
      throw new Error(`E2E API login failed for ${role}: no response`);
    }

    if (res.status() === 429) {
      const retryHeader = Number(res.headers()['retry-after'] || '15');
      const waitMs = Math.min(Math.max(Number.isFinite(retryHeader) ? retryHeader : 15, 5), 65) * 1000;
      await new Promise((r) => setTimeout(r, waitMs));
      res = await request.post(`${E2E_CONFIG.apiUrl}/api/login`, { data: loginPayload });
    }

    if (!res.ok()) {
      throw new Error(`E2E API login failed for ${role} (${res.status()}): ${await res.text()}`);
    }

    const body = await res.json();
    const token: string = body?.data?.token || body?.token;
    let user: Record<string, unknown> = body?.data?.user || body?.user || {};

    if (!token) {
      throw new Error(`No token returned from /api/login for ${role}`);
    }

    // Hydrate admin permissions & roles so ProtectedAdminRoute doesn't redirect /dashboard/orders/create
    if (role === 'admin' && typeof user.uuid === 'string') {
      const profileRes = await request.get(`${E2E_CONFIG.apiUrl}/api/users/${user.uuid}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (profileRes.ok()) {
        const profileJson = await profileRes.json();
        user = profileJson?.data || profileJson || user;
      }
    }

    cached = { token, user };
    authCache.set(role, cached);
  }

  const { token, user } = cached;

  await attachApiRateLimitGuard(page);

  // Hit a lightweight static asset on the origin to unlock localStorage immediately without a blank Next.js SSR compile
  await page.goto(`${E2E_CONFIG.baseUrl}/default-favicon.png`, { waitUntil: 'domcontentloaded' });

  await page.evaluate(
    ({ authToken, authRole, authUser }) => {
      localStorage.setItem('token', authToken);
      if (authRole === 'agent') {
        localStorage.setItem('agentToken', authToken);
      }
      localStorage.setItem('userType', authRole);
      localStorage.setItem('userInfo', JSON.stringify(authUser));
    },
    { authToken: token, authRole: role, authUser: user }
  );

  return { token, user };
}

/**
 * Intercepts GET /api/vendors* and injects deterministic mock external Google Calendar events
 * so UI-05, UI-07, and UI-29 run without needing live Google OAuth tokens.
 */
export async function mockVendorGoogleEvents(
  page: Page,
  targetDate: string,
  events: Array<{ id: string; summary: string; start: string; end: string; all_day?: boolean }> = [
    {
      id: 'mock-gcal-ext-1',
      summary: 'Personal Dentist Visit',
      start: `${targetDate}T13:00:00-08:00`,
      end: `${targetDate}T14:00:00-08:00`,
      all_day: false,
    },
  ]
): Promise<void> {
  await page.route('**/api/vendors*', async (route) => {
    const response = await fetchWithRateLimitGuard(route);
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) {
      return route.fulfill({ response });
    }

    const json = await response.json();
    const list = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : null;

    if (list) {
      for (const vendor of list) {
        if (vendor?.email === E2E_CONFIG.vendor.email || vendor?.first_name === 'Victor') {
          vendor.calendar_events = [...(vendor.calendar_events || []), ...events];
        }
      }
    }

    await route.fulfill({
      response,
      json,
    });
  });
}

/**
 * Returns YYYY-MM-DD for N days from today in America/Vancouver (matches BookingE2ESeeder).
 */
export function getVancouverDateOffset(daysFromToday: number): string {
  const now = new Date();
  now.setDate(now.getDate() + daysFromToday);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Vancouver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

const VANCOUVER_STREETS = ['Homer St', 'Cambie St', 'Richards St', 'Seymour St', 'Thurlow St', 'Bute St'];
let addressSeq = 0;

/**
 * Generates a unique Downtown Vancouver address inside Victor Alpha's service-area polygon
 * so new-order tests never collide with existing properties or merge into prior orders.
 */
export function uniqueVancouverAddress(tag: string): string {
  addressSeq += 1;
  const street = VANCOUVER_STREETS[addressSeq % VANCOUVER_STREETS.length];
  const suffix = String(Date.now()).slice(-4);
  const num = 300 + ((addressSeq * 37 + Number(suffix)) % 650);
  const cleanTag = tag.replace(/[^a-z0-9]/gi, '').slice(0, 4);
  return `${num}${cleanTag ? '' : ''} ${street}`;
}

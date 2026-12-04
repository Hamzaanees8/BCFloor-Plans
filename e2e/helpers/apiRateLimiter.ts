import type { APIResponse, Page, Route } from '@playwright/test';

interface ThrottleBucket {
  key: string;
  pattern: RegExp;
  maxPerWindow: number;
  windowMs: number;
}

/**
 * Matches Laravel's routes/api.php throttle middleware with conservative headroom
 * so sequential Playwright tests never trigger HTTP 429 on the shared Dev API.
 */
const THROTTLE_BUCKETS: ThrottleBucket[] = [
  {
    key: 'login',
    pattern: /\/api\/login(\?|$)/i,
    maxPerWindow: 7,
    windowMs: 63_000,
  },
  {
    key: 'vendors',
    pattern: /\/api\/vendors(\/|\?|$)/i,
    maxPerWindow: 22,
    windowMs: 63_000,
  },
  {
    key: 'services',
    pattern: /\/api\/services(\/|\?|$)/i,
    maxPerWindow: 22,
    windowMs: 63_000,
  },
  {
    key: 'packages',
    pattern: /\/api\/packages(\/|\?|$)/i,
    maxPerWindow: 22,
    windowMs: 63_000,
  },
  {
    key: 'public_orgs',
    pattern: /\/api\/public\/organizations(\/|\?|$)/i,
    maxPerWindow: 22,
    windowMs: 63_000,
  },
];

const bucketTimestamps = new Map<string, number[]>();
const bucketLocks = new Map<string, Promise<void>>();
const guardedPages = new WeakSet<Page>();

function getBucketForUrl(url: string): ThrottleBucket | undefined {
  return THROTTLE_BUCKETS.find((bucket) => bucket.pattern.test(url));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Waits cleanly if a throttled API bucket is approaching its 1-minute window limit,
 * serializing concurrent page requests per bucket so bursts don't slip through.
 */
export async function waitForApiBudget(url: string): Promise<void> {
  const bucket = getBucketForUrl(url);
  if (!bucket) return;

  const previousLock = bucketLocks.get(bucket.key) ?? Promise.resolve();
  let releaseLock!: () => void;
  const currentLock = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  bucketLocks.set(bucket.key, currentLock);

  await previousLock;
  try {
    const now = Date.now();
    const recent = (bucketTimestamps.get(bucket.key) ?? []).filter(
      (ts) => now - ts < bucket.windowMs
    );

    if (recent.length >= bucket.maxPerWindow) {
      const oldest = recent[0];
      const waitMs = Math.max(oldest + bucket.windowMs - now + 250, 500);
      console.log(
        `[E2E RateLimiter] Pacing "${bucket.key}" (${recent.length}/${bucket.maxPerWindow} in 60s) — waiting ${Math.ceil(waitMs / 1000)}s to protect Dev API`
      );
      await sleep(waitMs);
    }

    const afterWait = Date.now();
    const updated = (bucketTimestamps.get(bucket.key) ?? []).filter(
      (ts) => afterWait - ts < bucket.windowMs
    );
    updated.push(afterWait);
    bucketTimestamps.set(bucket.key, updated);
  } finally {
    releaseLock();
  }
}

/**
 * Executes route.fetch() with sliding-window budget pacing and automatic 429 backoff retries on GET requests.
 */
export async function fetchWithRateLimitGuard(
  route: Route,
  maxRetries = 2
): Promise<APIResponse> {
  const request = route.request();
  const url = request.url();
  const isGet = request.method().toUpperCase() === 'GET';

  await waitForApiBudget(url);
  let response = await route.fetch();

  let attempt = 0;
  while (isGet && response.status() === 429 && attempt < maxRetries) {
    attempt += 1;
    const retryHeader = Number(response.headers()['retry-after'] || '15');
    const waitSec = Math.min(Math.max(Number.isFinite(retryHeader) ? retryHeader : 15, 5), 65);
    console.log(
      `[E2E RateLimiter] Received HTTP 429 on GET ${url} (attempt ${attempt}/${maxRetries}) — backing off ${waitSec}s`
    );
    await sleep(waitSec * 1000);
    await waitForApiBudget(url);
    response = await route.fetch();
  }

  return response;
}

/**
 * Installs a lightweight route interceptor once per Playwright Page that paces
 * throttled Dev API GET endpoints and automatically retries HTTP 429 responses.
 */
export async function attachApiRateLimitGuard(page: Page): Promise<void> {
  if (guardedPages.has(page)) return;
  guardedPages.add(page);

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = request.url();
    const isGet = request.method().toUpperCase() === 'GET';

    if (!isGet || !getBucketForUrl(url)) {
      await route.continue();
      return;
    }

    try {
      const response = await fetchWithRateLimitGuard(route);
      await route.fulfill({ response });
    } catch {
      await route.continue().catch(() => undefined);
    }
  });
}

export const DEFAULT_MAX_COMMUTE_MINUTES = 120;
export const DEFAULT_HOME_COMMUTE_MINUTES = 60;
export const EXTERNAL_NO_LOCATION_BUFFER_MINS = 60;
export const INTERNAL_FALLBACK_BUFFER_MINS = 30;
export const RECOMMEND_MAX_TRAVEL_MINUTES = 30;
export const TWILIGHT_MAX_PRE_SUNSET_SLACK_MINS = 90;
export const TWILIGHT_MAX_POST_SUNSET_SLACK_MINS = 60;
export const DEFAULT_TWILIGHT_LAT = 49.2827;
export const DEFAULT_TWILIGHT_LNG = -123.1207;
export const DEFAULT_TWILIGHT_TZ = "America/Vancouver";

export interface TwilightSunsetWindow {
  date: string;
  sunsetHHmm: string;
  sunsetMins: number;
  windowStartMins: number; // sunsetMins - 45
  windowEndMins: number;   // sunsetMins + 15
  expandedStartMins: number;
  expandedEndMins: number;
  formattedSunset: string;
  formattedWindow: string;
}

const TRAVEL_CACHE_STORAGE_KEY = "bcf_travel_matrix_cache_v1";
const TRAVEL_CACHE_TTL_MS = 30 * 60 * 1000;
const TRAVEL_CACHE_MAX_ENTRIES = 500;
const GOOGLE_BATCH_LIMIT = 25;

export type TravelLegSource =
  | "cache"
  | "google"
  | "haversine"
  | "fallback"
  | "same_property";

export interface TravelLegMetrics {
  durationMins: number;
  distanceKm: number;
  isFallback: boolean;
  source: TravelLegSource;
  status: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface TravelPairInput {
  origin: string;
  destination: string;
  isExternal?: boolean;
  originCoords?: LatLngPoint | null;
  destCoords?: LatLngPoint | null;
}

export interface SlotTravelMeta {
  driveMins: number | null;
  bufferMins: number;
  isFromHome: boolean;
  isSameProperty: boolean;
  isFallback: boolean;
  originLabel?: string;
  originAddress?: string;
  distanceKm?: number | null;
}

interface CachedEntry {
  metrics: TravelLegMetrics;
  expiresAt: number;
}

const memoryCache = new Map<string, CachedEntry>();
const inflightRequests = new Map<string, Promise<TravelLegMetrics>>();
let sessionCacheHydrated = false;

export interface TravelDiagnosticEntry {
  timestamp: string;
  origin: string;
  destination: string;
  source: TravelLegSource | "api_error";
  status: string;
  durationMins: number;
  distanceKm: number;
  isFallback: boolean;
  note?: string;
}

const travelDiagnosticsLog: TravelDiagnosticEntry[] = [];
const MAX_DIAGNOSTIC_ENTRIES = 200;

export function recordTravelDiagnostic(entry: Omit<TravelDiagnosticEntry, "timestamp">) {
  travelDiagnosticsLog.push({
    ...entry,
    timestamp: new Date().toISOString(),
  });
  if (travelDiagnosticsLog.length > MAX_DIAGNOSTIC_ENTRIES) {
    travelDiagnosticsLog.splice(0, travelDiagnosticsLog.length - MAX_DIAGNOSTIC_ENTRIES);
  }
}

export function getTravelDiagnostics(): TravelDiagnosticEntry[] {
  return [...travelDiagnosticsLog];
}

export function clearTravelDiagnostics() {
  travelDiagnosticsLog.length = 0;
}

export function normalizeAddress(addr?: string | null): string {
  if (!addr) return "";
  return String(addr)
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/^,\s*|,\s*$/g, "")
    .trim();
}

export function makeTravelPairKey(origin: string, destination: string): string {
  return `${normalizeAddress(origin).toLowerCase()}__TO__${normalizeAddress(destination).toLowerCase()}`;
}

function hydrateSessionCache() {
  if (sessionCacheHydrated || typeof window === "undefined") return;
  sessionCacheHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(TRAVEL_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedEntry>;
    const now = Date.now();
    Object.entries(parsed).forEach(([key, entry]) => {
      if (entry && entry.expiresAt > now && entry.metrics) {
        memoryCache.set(key, entry);
      }
    });
  } catch {
    // Ignore malformed or unavailable sessionStorage
  }
}

function persistSessionCache() {
  if (typeof window === "undefined") return;
  try {
    const now = Date.now();
    const validEntries: [string, CachedEntry][] = [];
    memoryCache.forEach((entry, key) => {
      if (entry.expiresAt > now) {
        validEntries.push([key, entry]);
      }
    });
    const trimmed = validEntries.slice(-TRAVEL_CACHE_MAX_ENTRIES);
    if (trimmed.length < memoryCache.size) {
      memoryCache.clear();
      trimmed.forEach(([k, v]) => memoryCache.set(k, v));
    }
    const obj: Record<string, CachedEntry> = {};
    trimmed.forEach(([k, v]) => {
      obj[k] = v;
    });
    window.sessionStorage.setItem(TRAVEL_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function getCachedLeg(key: string): TravelLegMetrics | null {
  hydrateSessionCache();
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.metrics;
}

function setCachedLeg(key: string, metrics: TravelLegMetrics) {
  hydrateSessionCache();
  memoryCache.set(key, {
    metrics,
    expiresAt: Date.now() + TRAVEL_CACHE_TTL_MS,
  });
  persistSessionCache();
}

export function clearTravelTimeCache() {
  memoryCache.clear();
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(TRAVEL_CACHE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

export function buildFullAddress(parts: {
  address?: string | null;
  address_line_1?: string | null;
  city?: string | null;
  province?: string | null;
  state?: string | null;
  country?: string | null;
  location?: string | null;
}): string {
  const base = normalizeAddress(parts.address || parts.address_line_1 || "");
  const segments: string[] = base ? [base] : [];
  const existingLower = base.toLowerCase();

  const candidates = [
    ...(parts.location ? String(parts.location).split(",") : []),
    parts.city,
    parts.province || parts.state,
    parts.country,
  ];

  for (const raw of candidates) {
    const clean = normalizeAddress(raw);
    if (!clean) continue;
    if (!existingLower.includes(clean.toLowerCase()) && !segments.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      segments.push(clean);
    }
  }

  return normalizeAddress(segments.join(", "));
}

export function buildVendorHomeAddress(vendor: any): string {
  const startLocation = vendor?.addresses?.find(
    (addr: any) => addr?.type === "start_location",
  );
  // On the vendor form, start_location.address_line_1 is a static title (e.g. "Main Office")
  // and address_line_2 holds the actual street address. Never send the static title to Maps;
  // fall back to the vendor's company/headquarter (or billing) address if address_line_2 is empty.
  const startStreet = String(startLocation?.address_line_2 || "").trim();
  if (startStreet) {
    return buildFullAddress({
      address_line_1: startStreet,
      city: startLocation.city,
      province: startLocation.province,
      country: startLocation.country,
    });
  }

  const fallbackAddr =
    vendor?.addresses?.find(
      (addr: any) =>
        addr?.type === "company" && String(addr?.address_line_1 || "").trim(),
    ) ||
    vendor?.addresses?.find(
      (addr: any) =>
        addr?.type === "billing" && String(addr?.address_line_1 || "").trim(),
    );

  if (!fallbackAddr) return "";
  return buildFullAddress({
    address_line_1: String(fallbackAddr.address_line_1).trim(),
    city: fallbackAddr.city,
    province: fallbackAddr.province,
    country: fallbackAddr.country,
  });
}

export function buildBookedSlotAddress(slot: any): string {
  if (!slot) return "";
  if (slot.property_full_address) {
    return normalizeAddress(slot.property_full_address);
  }
  const prop = slot.order?.property;
  return buildFullAddress({
    address:
      slot.property_address ||
      prop?.address ||
      slot.order?.property_address ||
      slot.address ||
      "",
    location: slot.property_location || slot.order?.property_location || "",
    city: prop?.city || slot.city || "",
    province: prop?.province || prop?.state || slot.province || "",
    country: prop?.country || slot.country || "",
  });
}

export function isSamePropertyAddress(
  addrA?: string | null,
  addrB?: string | null,
): boolean {
  const cleanA = normalizeAddress(addrA);
  const cleanB = normalizeAddress(addrB);
  if (!cleanA || !cleanB) return false;

  if (cleanA.toLowerCase() === cleanB.toLowerCase()) return true;

  const partsA = cleanA.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
  const partsB = cleanB.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (!partsA.length || !partsB.length) return false;

  if (partsA[0] !== partsB[0]) return false;

  // If both carry a city segment, require city to match too so identical street names in different cities do not collide
  if (partsA.length >= 2 && partsB.length >= 2) {
    return partsA[1] === partsB[1];
  }
  return true;
}

export function roundTravelToSlotBuffer(
  driveMinutes: number,
  isSameProperty: boolean = false,
): number {
  if (isSameProperty || !Number.isFinite(driveMinutes) || driveMinutes <= 0) {
    return 0;
  }
  return Math.max(15, Math.ceil(driveMinutes / 15) * 15);
}

export function isVendorHomeCommuteRestricted(vendor: any): boolean {
  const val = vendor?.settings?.restrict_home_commute;
  return val === true || val === 1 || val === "1" || val === "true";
}

export function getVendorMaxCommuteMinutes(
  vendor: any,
  globalCommuteOrPortalSettings?:
    | number
    | {
        default_commute_minutes?: number | null;
        max_commute_minutes?: number | null;
        commute_minutes?: number | null;
      }
    | null,
  orgMaxCommuteMinutes?: number | null,
): number {
  let orgDefault: number | null | undefined;
  let orgMax: number | null | undefined = orgMaxCommuteMinutes;

  if (
    globalCommuteOrPortalSettings &&
    typeof globalCommuteOrPortalSettings === "object"
  ) {
    orgDefault =
      globalCommuteOrPortalSettings.default_commute_minutes ??
      globalCommuteOrPortalSettings.commute_minutes;
    if (orgMax === undefined) {
      orgMax = globalCommuteOrPortalSettings.max_commute_minutes;
    }
  } else {
    orgDefault = globalCommuteOrPortalSettings;
  }

  const vendorCap = Number(vendor?.work_hours?.commute_minutes);
  const defaultCap = Number(orgDefault);
  let resolved = DEFAULT_MAX_COMMUTE_MINUTES;

  if (Number.isFinite(vendorCap) && vendorCap > 0) {
    resolved = vendorCap;
  } else if (Number.isFinite(defaultCap) && defaultCap > 0) {
    resolved = defaultCap;
  }

  const maxCap = Number(orgMax);
  if (Number.isFinite(maxCap) && maxCap > 0) {
    return Math.min(resolved, maxCap);
  }
  return resolved;
}

export function getVendorHomeMaxCommuteMinutes(
  vendor: any,
  globalCommuteOrPortalSettings?:
    | number
    | {
        default_commute_minutes?: number | null;
        max_commute_minutes?: number | null;
        default_home_commute_minutes?: number | null;
        max_home_commute_minutes?: number | null;
        commute_minutes?: number | null;
      }
    | null,
  orgMaxCommuteMinutes?: number | null,
): number {
  if (!isVendorHomeCommuteRestricted(vendor)) {
    if (
      globalCommuteOrPortalSettings &&
      typeof globalCommuteOrPortalSettings === "object" &&
      (globalCommuteOrPortalSettings.default_home_commute_minutes != null ||
        globalCommuteOrPortalSettings.max_home_commute_minutes != null)
    ) {
      const orgHomeDefault =
        globalCommuteOrPortalSettings.default_home_commute_minutes ??
        globalCommuteOrPortalSettings.default_commute_minutes ??
        globalCommuteOrPortalSettings.commute_minutes;
      const orgHomeMax =
        orgMaxCommuteMinutes !== undefined
          ? orgMaxCommuteMinutes
          : (globalCommuteOrPortalSettings.max_home_commute_minutes ??
            globalCommuteOrPortalSettings.max_commute_minutes);
      const parsedDefault = Number(orgHomeDefault);
      const resolved =
        Number.isFinite(parsedDefault) && parsedDefault > 0
          ? parsedDefault
          : DEFAULT_HOME_COMMUTE_MINUTES;
      const parsedMax = Number(orgHomeMax);
      return Number.isFinite(parsedMax) && parsedMax > 0
        ? Math.min(resolved, parsedMax)
        : resolved;
    }

    return getVendorMaxCommuteMinutes(
      vendor,
      globalCommuteOrPortalSettings,
      orgMaxCommuteMinutes,
    );
  }

  let orgDefault: number | null | undefined;
  let orgMax: number | null | undefined = orgMaxCommuteMinutes;

  if (
    globalCommuteOrPortalSettings &&
    typeof globalCommuteOrPortalSettings === "object"
  ) {
    orgDefault =
      globalCommuteOrPortalSettings.default_home_commute_minutes ??
      globalCommuteOrPortalSettings.default_commute_minutes ??
      globalCommuteOrPortalSettings.commute_minutes;
    if (orgMax === undefined) {
      orgMax =
        globalCommuteOrPortalSettings.max_home_commute_minutes ??
        globalCommuteOrPortalSettings.max_commute_minutes;
    }
  } else {
    orgDefault = globalCommuteOrPortalSettings;
  }

  const homeCap = Number(vendor?.settings?.home_commute_minutes);
  const defaultCap = Number(orgDefault);
  let resolved = DEFAULT_HOME_COMMUTE_MINUTES;

  if (Number.isFinite(homeCap) && homeCap > 0) {
    resolved = homeCap;
  } else if (Number.isFinite(defaultCap) && defaultCap > 0) {
    resolved = defaultCap;
  }

  const maxCap = Number(orgMax);
  if (Number.isFinite(maxCap) && maxCap > 0) {
    return Math.min(resolved, maxCap);
  }
  return resolved;
}

export function getSlotTravelColor(
  driveMinutes: number | undefined | null,
  options?: { isFromHome?: boolean; isFallback?: boolean },
): string {
  if (
    options?.isFallback ||
    driveMinutes === undefined ||
    driveMinutes === null ||
    !Number.isFinite(driveMinutes)
  ) {
    return "#CCCCCC";
  }
  if (options?.isFromHome) return "#2BC6FF";
  if (driveMinutes <= 15) return "#FD7DFF";
  if (driveMinutes <= 30) return "#E8B611";
  if (driveMinutes <= 45) return "#E2F202";
  if (driveMinutes <= 60) return "#9900A7";
  return "#171484";
}

export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

export function estimateFallbackMetrics(pair: TravelPairInput): TravelLegMetrics {
  if (pair.originCoords && pair.destCoords) {
    const straightKm = haversineDistanceKm(pair.originCoords, pair.destCoords);
    const roadKm = Math.round(straightKm * 1.3 * 100) / 100;
    const estMins = Math.max(
      INTERNAL_FALLBACK_BUFFER_MINS,
      Math.ceil((roadKm / 40) * 60),
    );
    return {
      durationMins: estMins,
      distanceKm: roadKm,
      isFallback: true,
      source: "haversine",
      status: "HAVERSINE_FALLBACK",
    };
  }

  return {
    durationMins: pair.isExternal
      ? EXTERNAL_NO_LOCATION_BUFFER_MINS
      : INTERNAL_FALLBACK_BUFFER_MINS,
    distanceKm: 0,
    isFallback: true,
    source: "fallback",
    status: "CONSERVATIVE_FALLBACK",
  };
}

function queryDistanceMatrixChunk(
  origins: string[],
  destinations: string[],
): Promise<{ status: string; response: google.maps.DistanceMatrixResponse | null }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { status: string; response: google.maps.DistanceMatrixResponse | null }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({ status: "TIMEOUT", response: null });
    }, 12000);

    try {
      const mapsApi = typeof window !== "undefined" ? window.google?.maps : undefined;
      if (!mapsApi?.DistanceMatrixService) {
        finish({ status: "GOOGLE_MAPS_UNAVAILABLE", response: null });
        return;
      }
      const service = new mapsApi.DistanceMatrixService();
      const travelMode =
        mapsApi.TravelMode?.DRIVING || ("DRIVING" as google.maps.TravelMode);
      const maybePromise = service.getDistanceMatrix(
        {
          origins,
          destinations,
          travelMode,
        },
        (response, status) => {
          finish({ status: String(status), response });
        },
      ) as unknown as Promise<google.maps.DistanceMatrixResponse> | undefined;

      if (maybePromise && typeof (maybePromise as any).catch === "function") {
        (maybePromise as any).catch(() => {
          finish({ status: "REJECTED", response: null });
        });
      }
    } catch {
      finish({ status: "EXCEPTION", response: null });
    }
  });
}

export async function batchResolveTravelPairs(
  pairs: TravelPairInput[],
): Promise<Map<string, TravelLegMetrics>> {
  const results = new Map<string, TravelLegMetrics>();
  if (!pairs || pairs.length === 0) return results;

  const pendingByKey = new Map<string, TravelPairInput>();
  const waiters = new Map<string, Promise<TravelLegMetrics>>();

  for (const rawPair of pairs) {
    const origin = normalizeAddress(rawPair.origin);
    const destination = normalizeAddress(rawPair.destination);
    const key = makeTravelPairKey(origin, destination);

    if (!origin || !destination) {
      results.set(key, estimateFallbackMetrics({ ...rawPair, origin, destination }));
      continue;
    }

    if (isSamePropertyAddress(origin, destination)) {
      results.set(key, {
        durationMins: 0,
        distanceKm: 0,
        isFallback: false,
        source: "same_property",
        status: "OK",
      });
      continue;
    }

    const cached = getCachedLeg(key);
    if (cached) {
      results.set(key, { ...cached, source: "cache" });
      continue;
    }

    const inflight = inflightRequests.get(key);
    if (inflight) {
      waiters.set(key, inflight);
      continue;
    }

    if (!pendingByKey.has(key)) {
      pendingByKey.set(key, { ...rawPair, origin, destination });
    }
  }

  if (waiters.size > 0) {
    await Promise.all(
      Array.from(waiters.entries()).map(async ([key, promise]) => {
        results.set(key, await promise);
      }),
    );
  }

  if (pendingByKey.size === 0) {
    return results;
  }

  let googleAvailable =
    typeof window !== "undefined" && Boolean(window.google?.maps?.DistanceMatrixService);

  if (
    !googleAvailable &&
    typeof window !== "undefined" &&
    typeof (window.google?.maps as any)?.importLibrary === "function"
  ) {
    try {
      await (window.google.maps as any).importLibrary("routes");
      googleAvailable = Boolean(window.google?.maps?.DistanceMatrixService);
    } catch {
      // Ignore importLibrary failure and fall through to fallback
    }
  }

  if (!googleAvailable) {
    pendingByKey.forEach((pair, key) => {
      const fallback = estimateFallbackMetrics(pair);
      results.set(key, fallback);
      recordTravelDiagnostic({
        origin: pair.origin,
        destination: pair.destination,
        source: "fallback",
        status: "GOOGLE_MAPS_UNAVAILABLE",
        durationMins: fallback.durationMins,
        distanceKm: fallback.distanceKm,
        isFallback: true,
        note: "window.google.maps.DistanceMatrixService not ready yet",
      });
    });
    return results;
  }

  // Group either by destination (many origins -> 1 dest) or by origin (1 origin -> many dests)
  // depending on which yields fewer Google Maps DistanceMatrix calls.
  const byDest = new Map<string, { key: string; pair: TravelPairInput }[]>();
  const byOrig = new Map<string, { key: string; pair: TravelPairInput }[]>();

  pendingByKey.forEach((pair, key) => {
    const dList = byDest.get(pair.destination) || [];
    dList.push({ key, pair });
    byDest.set(pair.destination, dList);

    const oList = byOrig.get(pair.origin) || [];
    oList.push({ key, pair });
    byOrig.set(pair.origin, oList);
  });

  const groupByOrigin = byOrig.size < byDest.size;
  const groups = groupByOrigin ? byOrig : byDest;

  // Register inflight promises for deduplicating concurrent calls
  const resolvers = new Map<string, (m: TravelLegMetrics) => void>();
  pendingByKey.forEach((_, key) => {
    const p = new Promise<TravelLegMetrics>((res) => {
      resolvers.set(key, res);
    });
    inflightRequests.set(key, p);
  });

  try {
    const batchTasks: Promise<void>[] = [];

    groups.forEach((items, anchor) => {
      for (let i = 0; i < items.length; i += GOOGLE_BATCH_LIMIT) {
        const chunk = items.slice(i, i + GOOGLE_BATCH_LIMIT);
        const origins = groupByOrigin
          ? [anchor]
          : chunk.map((c) => c.pair.origin);
        const destinations = groupByOrigin
          ? chunk.map((c) => c.pair.destination)
          : [anchor];

        batchTasks.push(
          queryDistanceMatrixChunk(origins, destinations).then(({ status, response }) => {
            chunk.forEach((item, idx) => {
              const rowIdx = groupByOrigin ? 0 : idx;
              const colIdx = groupByOrigin ? idx : 0;
              const element =
                status === "OK"
                  ? response?.rows?.[rowIdx]?.elements?.[colIdx]
                  : undefined;

              let metrics: TravelLegMetrics;
              if (element && element.status === "OK") {
                const durationMins = element.duration.value / 60;
                const distanceKm = element.distance.value / 1000;
                metrics = {
                  durationMins,
                  distanceKm,
                  isFallback: false,
                  source: "google",
                  status: "OK",
                };
                setCachedLeg(item.key, metrics);
                recordTravelDiagnostic({
                  origin: item.pair.origin,
                  destination: item.pair.destination,
                  source: "google",
                  status: "OK",
                  durationMins,
                  distanceKm,
                  isFallback: false,
                });
              } else {
                metrics = estimateFallbackMetrics(item.pair);
                recordTravelDiagnostic({
                  origin: item.pair.origin,
                  destination: item.pair.destination,
                  source: "api_error",
                  status: element?.status || status || "UNKNOWN_ERROR",
                  durationMins: metrics.durationMins,
                  distanceKm: metrics.distanceKm,
                  isFallback: true,
                  note: `DistanceMatrix chunk status=${status}, elementStatus=${element?.status || "N/A"}`,
                });
              }

              results.set(item.key, metrics);
              resolvers.get(item.key)?.(metrics);
            });
          }),
        );
      }
    });

    await Promise.all(batchTasks);
  } finally {
    pendingByKey.forEach((_, key) => {
      inflightRequests.delete(key);
    });
  }

  return results;
}

export async function resolveTravelToDestination(
  origins: { address: string; isExternal?: boolean; bidirectional?: boolean }[],
  destination: string,
): Promise<Map<string, TravelLegMetrics>> {
  const cleanDest = normalizeAddress(destination);
  if (!cleanDest || origins.length === 0) return new Map();

  const forwardPairs: TravelPairInput[] = [];
  const reversePairs: TravelPairInput[] = [];

  for (const o of origins) {
    const origin = normalizeAddress(o.address);
    if (!origin) continue;
    forwardPairs.push({
      origin,
      destination: cleanDest,
      isExternal: o.isExternal,
    });
    if (o.bidirectional !== false) {
      reversePairs.push({
        origin: cleanDest,
        destination: origin,
        isExternal: o.isExternal,
      });
    }
  }

  if (forwardPairs.length === 0) return new Map();
  if (reversePairs.length === 0) {
    return batchResolveTravelPairs(forwardPairs);
  }

  // Run forward (Nx1) and reverse (1xN) separately so each groups by a single shared anchor
  // (at most 2 batched Distance Matrix requests total instead of N+1).
  const [fwdMap, revMap] = await Promise.all([
    batchResolveTravelPairs(forwardPairs),
    batchResolveTravelPairs(reversePairs),
  ]);
  const combined = new Map<string, TravelLegMetrics>(fwdMap);
  revMap.forEach((val, key) => combined.set(key, val));
  return combined;
}

/**
 * Synchronously checks session/memory cache for all requested `(origin -> destination)` pairs
 * (and their reverse direction when bidirectional !== false). Returns a populated Map only when
 * EVERY requested pair is already cached; returns `null` if any pair still needs async resolution.
 */
export function peekCachedTravelToDestination(
  origins: { address: string; isExternal?: boolean; bidirectional?: boolean }[],
  destination: string,
): Map<string, TravelLegMetrics> | null {
  hydrateSessionCache();
  const cleanDest = normalizeAddress(destination);
  if (!cleanDest || origins.length === 0) return new Map();

  const results = new Map<string, TravelLegMetrics>();
  for (const originItem of origins) {
    const cleanOrigin = normalizeAddress(originItem.address);
    if (!cleanOrigin) continue;

    const dirs: TravelPairInput[] = [
      { origin: cleanOrigin, destination: cleanDest, isExternal: originItem.isExternal },
    ];
    if (originItem.bidirectional !== false) {
      dirs.push({
        origin: cleanDest,
        destination: cleanOrigin,
        isExternal: originItem.isExternal,
      });
    }

    for (const pair of dirs) {
      const key = makeTravelPairKey(pair.origin, pair.destination);
      if (results.has(key)) continue;

      if (!pair.origin || !pair.destination) {
        results.set(key, estimateFallbackMetrics(pair));
        continue;
      }

      if (isSamePropertyAddress(pair.origin, pair.destination)) {
        results.set(key, {
          durationMins: 0,
          distanceKm: 0,
          isFallback: false,
          source: "same_property",
          status: "OK",
        });
        continue;
      }

      const cached = getCachedLeg(key);
      if (!cached) {
        return null;
      }
      results.set(key, { ...cached, source: "cache" });
    }
  }

  return results;
}

function normalizeDayMinutes(mins: number): number {
  return ((Math.round(mins) % 1440) + 1440) % 1440;
}

function formatMinutesToHHmm(mins: number): string {
  const m = normalizeDayMinutes(mins);
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function formatMinutesTo12Hour(mins: number): string {
  const m = normalizeDayMinutes(mins);
  const h24 = Math.floor(m / 60);
  const min = m % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, "0")} ${period}`;
}

function getSeasonalSunsetHHmm(dateStr: string): string {
  const monthPart = Number(dateStr.split("-")[1]);
  switch (monthPart) {
    case 1:
      return "16:45";
    case 2:
      return "17:30";
    case 3:
      return "19:15";
    case 4:
      return "20:00";
    case 5:
      return "20:45";
    case 6:
      return "21:15";
    case 7:
      return "21:00";
    case 8:
      return "20:15";
    case 9:
      return "19:15";
    case 10:
      return "18:15";
    case 11:
      return "16:45";
    case 12:
    default:
      return "16:15";
  }
}

export function parseHHmmToMinutes(timeStr: string): number {
  const parts = String(timeStr || "").trim().split(":");
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  return h * 60 + m;
}

/**
 * Builds a TwilightSunsetWindow from sunset minutes-from-midnight, applying symmetrical
 * 15-minute slot overflow expansion when required service duration exceeds the window.
 */
export function buildTwilightWindowFromSunsetMinutes(
  dateStr: string,
  sunsetMins: number,
  requiredSlotsCount = 1,
  explicitWindowStartMins?: number,
  explicitWindowEndMins?: number,
): TwilightSunsetWindow {
  const windowStartMins = explicitWindowStartMins ?? sunsetMins - 45;
  const windowEndMins = explicitWindowEndMins ?? sunsetMins + 15;
  const windowMinutes = Math.max(15, windowEndMins - windowStartMins);
  const windowSlots = Math.max(1, Math.round(windowMinutes / 15));
  const overflowSlots = Math.max(0, requiredSlotsCount - windowSlots);

  let expandedStartMins = windowStartMins;
  const expandedEndMins = windowEndMins;
  if (overflowSlots > 0) {
    expandedStartMins = windowStartMins - overflowSlots * 15;
  }

  return {
    date: dateStr,
    sunsetHHmm: formatMinutesToHHmm(sunsetMins),
    sunsetMins,
    windowStartMins,
    windowEndMins,
    expandedStartMins,
    expandedEndMins,
    formattedSunset: formatMinutesTo12Hour(sunsetMins),
    formattedWindow: `${formatMinutesTo12Hour(windowStartMins)} – ${formatMinutesTo12Hour(windowEndMins)}`,
  };
}

/**
 * Deterministic NOAA solar sunset calculation matching TwilightCalculatorService.php
 * (zenith 90.8333 deg, window [sunset - 45m, sunset + 15m]) with seasonal fallback.
 */
export function calculateSunsetWindowForDate(
  dateStr: string,
  latitude?: number | null,
  longitude?: number | null,
  timezone: string = DEFAULT_TWILIGHT_TZ,
  requiredSlotsCount = 1,
): TwilightSunsetWindow {
  const lat =
    typeof latitude === "number" && Number.isFinite(latitude)
      ? latitude
      : DEFAULT_TWILIGHT_LAT;
  const lng =
    typeof longitude === "number" && Number.isFinite(longitude)
      ? longitude
      : DEFAULT_TWILIGHT_LNG;
  const tz = timezone && timezone.trim() ? timezone : DEFAULT_TWILIGHT_TZ;

  let sunsetMins: number | null = null;

  try {
    const [yearStr, monthStr, dayStr] = dateStr.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);

    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      const deg2rad = (d: number) => (d * Math.PI) / 180;
      const rad2deg = (r: number) => (r * 180) / Math.PI;

      const utcMidnight = Date.UTC(year, month - 1, day);
      const utcJan1 = Date.UTC(year, 0, 1);
      const N = Math.floor((utcMidnight - utcJan1) / 86400000) + 1;

      const lngHour = lng / 15.0;
      const t = N + (18.0 - lngHour) / 24.0;
      const M = 0.9856 * t - 3.289;

      let L =
        M +
        1.916 * Math.sin(deg2rad(M)) +
        0.02 * Math.sin(deg2rad(2 * M)) +
        282.634;
      L = ((L % 360) + 360) % 360;

      let RA = rad2deg(Math.atan(0.91764 * Math.tan(deg2rad(L))));
      RA = ((RA % 360) + 360) % 360;

      const Lquadrant = Math.floor(L / 90) * 90;
      const RAquadrant = Math.floor(RA / 90) * 90;
      RA = (RA + (Lquadrant - RAquadrant)) / 15.0;

      const sinDec = 0.39782 * Math.sin(deg2rad(L));
      const cosDec = Math.cos(Math.asin(sinDec));
      const zenith = 90.8333;
      const cosH =
        (Math.cos(deg2rad(zenith)) - sinDec * Math.sin(deg2rad(lat))) /
        (cosDec * Math.cos(deg2rad(lat)));

      if (cosH > 1 || cosH < -1) {
        sunsetMins = 20 * 60 + 15;
      } else {
        const H = rad2deg(Math.acos(cosH)) / 15.0;
        const T = H + RA - 0.06571 * t - 6.622;
        const UTRaw = T - lngHour;
        const dayOffset = Math.floor(UTRaw / 24.0);
        const UT = UTRaw - dayOffset * 24.0;

        const utSec = Math.round(UT * 3600);
        const utHours = Math.floor(utSec / 3600);
        const utMins = Math.floor((utSec % 3600) / 60);

        const utcDt = new Date(
          Date.UTC(year, month - 1, day + dayOffset, utHours, utMins, 0),
        );
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(utcDt);
        const map: Record<string, string> = {};
        parts.forEach((p) => {
          if (p.type !== "literal") map[p.type] = p.value;
        });
        const localHour = Number(map.hour) === 24 ? 0 : Number(map.hour);
        const localMin = Number(map.minute);
        if (Number.isFinite(localHour) && Number.isFinite(localMin)) {
          sunsetMins = localHour * 60 + localMin;
        }
      }
    }
  } catch {
    sunsetMins = null;
  }

  if (sunsetMins === null || !Number.isFinite(sunsetMins)) {
    sunsetMins = parseHHmmToMinutes(getSeasonalSunsetHHmm(dateStr));
  }

  return buildTwilightWindowFromSunsetMinutes(
    dateStr,
    sunsetMins,
    requiredSlotsCount,
  );
}

function getLocalWallClockMinutes(dateOrIso: string): number {
  const d = new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return -1;
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Validates that a candidate Twilight block fits inside the expanded sunset window
 * (matching the calendar UI grid) and its midpoint falls within [windowStartMins, windowEndMins]
 * (matching backend OrderController::validateTwilightSlots).
 */
export function isProposedTwilightBlockValid(
  proposedSlots: { start: string; end: string }[],
  window: TwilightSunsetWindow,
): boolean {
  if (!proposedSlots || proposedSlots.length === 0) return false;

  const firstStartMins = getLocalWallClockMinutes(proposedSlots[0].start);
  const lastEndRaw = getLocalWallClockMinutes(
    proposedSlots[proposedSlots.length - 1].end,
  );
  if (firstStartMins < 0 || lastEndRaw < 0) return false;

  const lastEndMins =
    lastEndRaw <= firstStartMins ? lastEndRaw + 1440 : lastEndRaw;

  const durationMins = Math.max(15, lastEndMins - firstStartMins);
  const windowMins = Math.max(15, window.windowEndMins - window.windowStartMins);
  const prepMins = Math.max(0, durationMins - windowMins);
  const shootStartMins = firstStartMins + prepMins;

  const midMins = Math.round((shootStartMins + lastEndMins) / 2);
  return (
    midMins >= window.windowStartMins && midMins <= window.windowEndMins
  );
}

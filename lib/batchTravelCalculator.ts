/**
 * BATCH TRAVEL CALCULATOR
 * Optimized version that reduces Google Maps API calls from N to 1
 * 
 * PROBLEM: Calling calculateDistance() in a loop = N API calls
 * SOLUTION: Batch all distances in ONE DistanceMatrix call
 * 
 * Example:
 * - 3 orders → 4 legs (Vendor → Order1 → Order2 → Order3 → Vendor)
 * - OLD: 4 API calls (one per leg)
 * - NEW: 1 API call (all legs at once)
 */

import {
  batchResolveTravelPairs,
  isSamePropertyAddress,
  makeTravelPairKey,
} from "./travelTimeEngine";

export interface TravelLeg {
  from: string;        // origin address
  to: string;          // destination address
  legIndex: number;    // order in trip sequence (0, 1, 2...)
}

export interface LegResult {
  legIndex: number;
  distance: number;    // km
  duration: number;    // minutes
  status: string;
  from: string;
  to: string;
}

export interface BatchTravelResult {
  status: "OK" | "PARTIAL_FAILURE" | "ERROR";
  legs: LegResult[];
  totalDistance: number;
  totalDuration: number;
  failedLegs: LegResult[];
}

/**
 * Calculate all travel legs using the shared batched & cached travel engine.
 * Automatically deduplicates pairs, chunks requests to stay within Google Maps
 * Distance Matrix limits, and caches resolved address pairs.
 * 
 * @param legs Array of trip legs to calculate
 * @returns Batch result with all distances
 */
export async function batchCalculateTravelCosts(
  legs: TravelLeg[]
): Promise<BatchTravelResult> {
  if (typeof window === "undefined" || !window.google?.maps) {
    console.warn("Google Maps API not loaded.");
    return {
      status: "ERROR",
      legs: [],
      totalDistance: 0,
      totalDuration: 0,
      failedLegs: legs.map((l) => ({
        legIndex: l.legIndex,
        distance: 0,
        duration: 0,
        status: "GOOGLE_MAPS_UNAVAILABLE",
        from: l.from,
        to: l.to,
      })),
    };
  }

  if (legs.length === 0) {
    return {
      status: "OK",
      legs: [],
      totalDistance: 0,
      totalDuration: 0,
      failedLegs: [],
    };
  }

  try {
    const resolvedMap = await batchResolveTravelPairs(
      legs.map((l) => ({ origin: l.from, destination: l.to })),
    );

    const results: LegResult[] = [];
    const failedLegs: LegResult[] = [];
    let totalDistance = 0;
    let totalDuration = 0;

    legs.forEach((leg) => {
      const key = makeTravelPairKey(leg.from, leg.to);
      const metrics = resolvedMap.get(key);

      if (!metrics || metrics.isFallback) {
        failedLegs.push({
          legIndex: leg.legIndex,
          distance: 0,
          duration: 0,
          status: metrics?.status || "NO_ELEMENT",
          from: leg.from,
          to: leg.to,
        });
        return;
      }

      results.push({
        legIndex: leg.legIndex,
        distance: metrics.distanceKm,
        duration: metrics.durationMins,
        status: "OK",
        from: leg.from,
        to: leg.to,
      });

      totalDistance += metrics.distanceKm;
      totalDuration += metrics.durationMins;
    });

    const hasFailures = failedLegs.length > 0;

    return {
      status: hasFailures
        ? failedLegs.length === legs.length
          ? "ERROR"
          : "PARTIAL_FAILURE"
        : "OK",
      legs: results,
      totalDistance,
      totalDuration,
      failedLegs,
    };
  } catch (error) {
    console.error("❌ Exception in batchCalculateTravelCosts:", error);
    const failedLegs = legs.map((leg) => ({
      legIndex: leg.legIndex,
      distance: 0,
      duration: 0,
      status: "EXCEPTION",
      from: leg.from,
      to: leg.to,
    }));

    return {
      status: "ERROR",
      legs: [],
      totalDistance: 0,
      totalDuration: 0,
      failedLegs,
    };
  }
}

export function resolveVendorTravelMode(
  vendorTravelPayMode: string | null | undefined,
  orgOnlyBetweenAppointments: boolean = true,
): boolean {
  if (vendorTravelPayMode === "include_home") return false;
  if (vendorTravelPayMode === "between_appointments") return true;
  return orgOnlyBetweenAppointments;
}

export interface DailyTravelStop {
  id: string | number;
  address: string;
  date?: string;
  startTime?: string;
}

export interface DailyTravelLeg extends TravelLeg {
  stopIndex: number;
  stop: DailyTravelStop;
  isFromHome: boolean;
}

/**
 * Build day-wise chained travel legs for vendor billing.
 * - between_appointments: Stop 1 is excluded ($0), Stop 2+ = prev -> current
 * - include_home: Stop 1 = Home -> Stop 1, Stop 2+ = prev -> current
 * NEVER includes a Last Booking -> Home return leg.
 */
export function buildDailyTravelLegs(
  stops: DailyTravelStop[],
  options: {
    startLocationAddress?: string;
    isBetweenAppointments: boolean;
  },
): {
  legs: DailyTravelLeg[];
  skippedFirstStops: DailyTravelStop[];
  samePropertyStops: { stop: DailyTravelStop; prevStop: DailyTravelStop }[];
} {
  const dateGroups: Record<string, DailyTravelStop[]> = {};
  stops.forEach((s) => {
    const key = s.date || "unknown-date";
    if (!dateGroups[key]) dateGroups[key] = [];
    dateGroups[key].push(s);
  });

  const legs: DailyTravelLeg[] = [];
  const skippedFirstStops: DailyTravelStop[] = [];
  const samePropertyStops: { stop: DailyTravelStop; prevStop: DailyTravelStop }[] = [];
  let legIdx = 0;

  Object.entries(dateGroups).forEach(([, dayStops]) => {
    const sorted = [...dayStops].sort((a, b) =>
      (a.startTime || "08:00").localeCompare(b.startTime || "08:00"),
    );

    sorted.forEach((stop, idx) => {
      if (idx === 0) {
        if (options.isBetweenAppointments || !options.startLocationAddress) {
          skippedFirstStops.push(stop);
          return;
        }
        legs.push({
          from: options.startLocationAddress,
          to: stop.address,
          legIndex: legIdx++,
          stopIndex: idx,
          stop,
          isFromHome: true,
        });
        return;
      }

      const prevStop = sorted[idx - 1];
      if (isSamePropertyAddress(prevStop.address, stop.address)) {
        samePropertyStops.push({ stop, prevStop });
        return;
      }

      legs.push({
        from: prevStop.address,
        to: stop.address,
        legIndex: legIdx++,
        stopIndex: idx,
        stop,
        isFromHome: false,
      });
    });
  });

  return { legs, skippedFirstStops, samePropertyStops };
}

/**
 * Helper: Build trip chain legs from orders
 * 
 * @example
 * buildTripChainLegs(
 *   "123 Main St",
 *   ["Order1 Address", "Order2 Address", "Order3 Address"]
 * )
 * // Returns:
 * // [
 * //   { from: "123 Main St", to: "Order1 Address", legIndex: 0 },
 * //   { from: "Order1 Address", to: "Order2 Address", legIndex: 1 },
 * //   { from: "Order2 Address", to: "Order3 Address", legIndex: 2 },
 * //   { from: "Order3 Address", to: "123 Main St", legIndex: 3 },
 * // ]
 */
export function buildTripChainLegs(
  vendorStartLocation: string,
  orderLocations: string[]
): TravelLeg[] {
  const legs: TravelLeg[] = [];
  let currentLocation = vendorStartLocation;
  let index = 0;

  // Vendor → Each order (in sequence)
  for (const orderLocation of orderLocations) {
    legs.push({
      from: currentLocation,
      to: orderLocation,
      legIndex: index++,
    });
    currentLocation = orderLocation;
  }

  // Return to vendor
  legs.push({
    from: currentLocation,
    to: vendorStartLocation,
    legIndex: index,
  });

  return legs;
}

/**
 * Helper: Calculate travel cost from batch result
 */
export function calculateTravelCostFromBatch(
  batchResult: BatchTravelResult,
  paymentPerKm: number
): { cost: number; distance: number; failureCount: number } {
  return {
    cost: batchResult.totalDistance * paymentPerKm,
    distance: batchResult.totalDistance,
    failureCount: batchResult.failedLegs.length,
  };
}

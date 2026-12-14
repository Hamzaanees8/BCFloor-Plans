"use client";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  Dispatch,
  SetStateAction,
} from "react";
import { useParams } from "next/navigation";
import dayjs from "dayjs";
import { SelectedService } from "./Services";
import isSameOrAfter from "dayjs/plugin/isSameOrAfter";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore";
import { EventClickArg, DatesSetArg } from "@fullcalendar/core";
import { useOrderContext, Slot } from "../context/OrderContext";
import { useAppContext } from "@/app/context/AppContext";
import { VendorData } from "../[id]/page";
import { Order } from "../page";
import {
  convertVendorWorkHoursToPropertyTimezone,
  convertVendorBreaksToPropertyTimezone,
  fetchTwilightTime,
  TwilightResponse,
  formatTwilightTime,
  convertUTCToTimezone,
} from "../orders";
import { toast } from "sonner";
import { Services } from "../../services/page";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getEffectiveServiceDuration, getVendorServiceTimeAdjustment } from "../utils/serviceTimeUtils";
import { Loader2, X } from "lucide-react";
import ConfirmationDialog from "@/components/ConfirmationDialog";

declare global {
  interface Window {
    google: typeof google;
  }
}

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

interface WorkHours {
  start_time?: string;
  end_time?: string;
  break_start?: string;
  break_end?: string;
  timezone?: string;
  work_days?: {
    day: string;
    start_time: string;
    end_time: string;
    is_off: string | number | boolean;
    is_twilight: string | number | boolean;
  }[];
}

interface Slots {
  start: string;
  end: string;
  title: string;
  className: string;
  vendor_id?: string;
  extendedProps?: {
    availableVendorIds?: string[];
  };
  [key: string]: string | undefined | { availableVendorIds?: string[] };
}
interface CalendarProps {
  selectedVendors: string[];
  service: SelectedService;
  recommendTime: number;
  showAllVendors: number;
  scheduleOverride: number;
  calendarIdx: number;
  serviceKey: string;
  showAllVendorsMap: Record<string, 0 | 1>;
  scheduleOverrideMap: Record<string, 0 | 1>;
  recommendTimeMap: Record<string, 0 | 1>;
  setSelectedDate: (date: string) => void;
  vendorDistances: Record<string, number>;
  propertyTimezone?: string;
  masterDate: Date;
  externalSetSelectedSlots?: Dispatch<SetStateAction<Slot[]>>;
  externalSelectedSlots?: Slot[];
  externalBookedSlots?: Slot[];
  externalVendorsData?: VendorData[];
  externalServicesData?: Services[];
  onVendorSelected?: (vendorId: string) => void;
  isCalculating?: boolean;
  twilightData?: TwilightResponse | null;
  className?: string;
  selectedListingId?: string;
  targetDate?: string;
  currentOrderId?: number | string;
  squareFootage?: number | string;
  hideStatusBorder?: boolean;
  minRequiredDuration?: number;
}

interface MinimalSlot {
  date: string;
  start_time: string;
  end_time: string;
  vendor_id?: string;
  vendor?: {
    uuid?: string;
  };
  est_time?: string | number | null;
  distance?: string | number | null;
}

interface VendorTimeOff {
  id?: number;
  uuid?: string;
  vendor_id?: number;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  address?: string;
  start_date?: string;
  end_date?: string;
}

interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: string;
  end: string;
  start_formatted?: string;
  end_formatted?: string;
  all_day: boolean;
  status: string;
  location?: string;
  created?: string;
  updated?: string;
}

function isNextBookingSlotOnlyEnabled(vendor: VendorData): boolean {
  const value = vendor.settings?.next_booking_slot_only;
  return (
    value === true ||
    value === 1 ||
    value === "1" ||
    (typeof value === "string" && value.toLowerCase() === "true")
  );
}

function getLatestBookedEndBoundary(
  date: string,
  vendorId: string,
  allBookedSlots: MinimalSlot[],
): dayjs.Dayjs | null {
  const relevantBookedSlots =
    allBookedSlots
      ?.filter(
        (s) =>
          (s?.vendor?.uuid || s?.vendor_id) === vendorId && s?.date === date,
      )
      .map((s) => dayjs(`${s.date}T${s.end_time}`)) || [];

  if (relevantBookedSlots.length === 0) {
    return null;
  }

  return relevantBookedSlots.reduce((latest, current) =>
    current.isAfter(latest) ? current : latest,
  );
}

function getVendorRequiredSlotStart(
  vendor: VendorData,
  date: string,
  allBookedSlots: MinimalSlot[],
  vendorAvailableSlots: Slots[],
): string | null {
  if (
    !isNextBookingSlotOnlyEnabled(vendor) ||
    vendorAvailableSlots.length === 0
  ) {
    return null;
  }

  const vendorId = vendor.uuid ?? "";
  if (!vendorId) {
    return null;
  }

  const latestBookedEnd = getLatestBookedEndBoundary(
    date,
    vendorId,
    allBookedSlots,
  );
  const boundary = latestBookedEnd ?? dayjs(vendorAvailableSlots[0].start);
  const requiredSlot = vendorAvailableSlots.find(
    (slot) => !dayjs(slot.start).isBefore(boundary),
  );

  return requiredSlot?.start ?? null;
}

function isFloorPlanService(
  serviceTitle: string | undefined,
  serviceUuid: string | undefined,
  serviceId: string | number | undefined,
  servicesData: Services[],
): boolean {
  const currentServiceData = servicesData.find(
    (s) => s.uuid === serviceUuid || String(s.id) === String(serviceId),
  );
  const searchable = [
    serviceTitle || "",
    currentServiceData?.name || "",
    currentServiceData?.category?.name || "",
  ]
    .join(" ")
    .toLowerCase();

  return /2d\s*floor|2dfloor|floor\s*plan|floorplan/.test(searchable);
}

function isMatterportService(
  serviceTitle: string | undefined,
  serviceUuid: string | undefined,
  serviceId: string | number | undefined,
  servicesData: Services[],
): boolean {
  const currentServiceData = servicesData.find(
    (s) => s.uuid === serviceUuid || String(s.id) === String(serviceId),
  );
  const searchable = [
    serviceTitle || "",
    currentServiceData?.name || "",
    currentServiceData?.category?.name || "",
  ]
    .join(" ")
    .toLowerCase();

  return /matterport|3d\s*tour|3dtour|iguide/.test(searchable);
}

export interface ValidStartSlotResult {
  startSlots: Slots[];
  proposedSlotsMap: Map<string, { start: string; end: string }[]>;
  travelSlotsSet: Set<string>;
  freeWorkingSlotsSet: Set<string>;
  bookableSlotsSet?: Set<string>;
}

export function parseToPropertyTimezone(
  isoString: string | undefined | null,
  targetTz?: string,
): dayjs.Dayjs {
  if (!isoString) return dayjs(isoString);
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoString.trim())) {
    return dayjs(`${isoString.trim()}T00:00:00`);
  }
  const tz = targetTz || "America/Vancouver";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return dayjs(isoString);
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(d);
    const map: Record<string, string> = {};
    parts.forEach((p) => {
      map[p.type] = p.value;
    });
    const normalizedHour = map.hour === "24" ? "00" : map.hour;
    return dayjs(
      `${map.year}-${map.month}-${map.day}T${normalizedHour}:${map.minute}:${map.second}`,
    );
  } catch {
    return dayjs(isoString);
  }
}

export interface TravelBufferInfo {
  isValid: boolean;
  travelBeforeMins: number;
  travelAfterMins: number;
  serviceSlotsNeeded: number;
  totalSlotsNeeded: number;
}

export function getRequiredTravelBufferInfo(
  vendorId: string,
  date: string,
  candidateStart: dayjs.Dayjs,
  serviceDurationMins: number,
  isTravelRequired: boolean = true,
  currentPropertyAddress?: string,
  allBookedSlots: MinimalSlot[] = [],
  otherServiceSlots: MinimalSlot[] = [],
  selectedSlots: Slot[] = [],
  calendarEvents: CalendarEvent[] = [],
  targetTimezone?: string,
  currentServiceUuid?: string,
): TravelBufferInfo {
  const serviceSlotsNeeded = Math.ceil(serviceDurationMins / 15);
  const serviceEnd = candidateStart.add(serviceDurationMins, "minute");

  if (!isTravelRequired) {
    // Case 6: Service does not require travel -> 0 travel mins
    return {
      isValid: true,
      travelBeforeMins: 0,
      travelAfterMins: 0,
      serviceSlotsNeeded,
      totalSlotsNeeded: serviceSlotsNeeded,
    };
  }

  type BookingRef = {
    start: dayjs.Dayjs;
    end: dayjs.Dayjs;
    address?: string;
    isSameProperty?: boolean;
    isExternal?: boolean;
  };

  const vendorBookings: BookingRef[] = [];

  allBookedSlots
    ?.filter(
      (s) => (s?.vendor?.uuid || s?.vendor_id) === vendorId && s?.date === date,
    )
    .forEach((s) => {
      const bStart = dayjs(`${s.date}T${s.start_time}`);
      const bEnd = dayjs(`${s.date}T${s.end_time}`);
      const addr =
        (s as any).property_address ||
        (s as any).order?.property?.address ||
        (s as any).address ||
        "";
      const normalizeStreet = (a: string) =>
        a.split(",")[0].trim().toLowerCase();
      const isSame = !!(
        currentPropertyAddress &&
        addr &&
        normalizeStreet(currentPropertyAddress) === normalizeStreet(addr)
      );
      vendorBookings.push({
        start: bStart,
        end: bEnd,
        address: addr,
        isSameProperty: isSame,
        isExternal: false,
      });
    });

  selectedSlots
    ?.filter(
      (s) =>
        (s?.vendor_id === vendorId || s?.vendor?.uuid === vendorId) &&
        s?.date === date &&
        (!currentServiceUuid ||
          (s.service_id !== currentServiceUuid &&
            String(s.service_id) !== String(currentServiceUuid))),
    )
    .forEach((s) => {
      const bStart = dayjs(`${s.date}T${s.start_time}`);
      const bEnd = dayjs(`${s.date}T${s.end_time}`);
      vendorBookings.push({
        start: bStart,
        end: bEnd,
        address: currentPropertyAddress || "",
        isSameProperty: true,
      });
    });

  otherServiceSlots
    ?.filter(
      (s) =>
        (s?.vendor_id === vendorId || s?.vendor?.uuid === vendorId) &&
        s?.date === date,
    )
    .forEach((s) => {
      const bStart = dayjs(`${s.date}T${s.start_time}`);
      const bEnd = dayjs(`${s.date}T${s.end_time}`);
      vendorBookings.push({
        start: bStart,
        end: bEnd,
        address: currentPropertyAddress || "",
        isSameProperty: true,
      });
    });

  // External Google Calendar Events
  calendarEvents
    ?.filter((event) => {
      if (!event || event.status === "cancelled") return false;
      const summary = (event.summary || "").trim();
      if (/^Order\s*#\d+/i.test(summary) || /^External:\s*Order\s*#\d+/i.test(summary)) return false;
      const bStart = parseToPropertyTimezone(event.start, targetTimezone);
      return bStart.format("YYYY-MM-DD") === date;
    })
    .forEach((event) => {
      const bStart = parseToPropertyTimezone(event.start, targetTimezone);
      const bEnd = parseToPropertyTimezone(event.end, targetTimezone);
      const addr = (event as any).location || "";
      const isSame = !!(
        currentPropertyAddress &&
        addr &&
        currentPropertyAddress.trim().toLowerCase() === addr.trim().toLowerCase()
      );
      vendorBookings.push({
        start: bStart,
        end: bEnd,
        address: addr,
        isSameProperty: isSame,
        isExternal: true,
      });
    });

  vendorBookings.sort((a, b) => a.start.valueOf() - b.start.valueOf());

  // Overlapping booking check: if any booking directly overlaps [candidateStart, serviceEnd)
  const overlappingBooking = vendorBookings.find(
    (b) => b.start.isBefore(serviceEnd) && b.end.isAfter(candidateStart),
  );
  if (overlappingBooking) {
    return {
      isValid: false,
      travelBeforeMins: 0,
      travelAfterMins: 0,
      serviceSlotsNeeded,
      totalSlotsNeeded: serviceSlotsNeeded,
    };
  }

  // Find latest prior booking ending at or before candidateStart
  const priorBookings = vendorBookings.filter((b) =>
    b.end.isSameOrBefore(candidateStart),
  );
  const priorBooking =
    priorBookings.length > 0 ? priorBookings[priorBookings.length - 1] : null;

  // Find earliest subsequent booking starting at or after serviceEnd
  const subsequentBookings = vendorBookings.filter((b) =>
    b.start.isSameOrAfter(serviceEnd),
  );
  const subsequentBooking =
    subsequentBookings.length > 0 ? subsequentBookings[0] : null;

  let travelBeforeMins = 0;
  let travelAfterMins = 0;

  if (!priorBooking || priorBooking.isExternal) {
    // Case 1: First booking of the day -> 0 mins travel before
    travelBeforeMins = 0;
  } else if (priorBooking.isSameProperty) {
    // Case 3: Same property -> 0 mins travel before
    travelBeforeMins = 0;
  } else {
    const gapBeforeMins = candidateStart.diff(priorBooking.end, "minute");
    if (gapBeforeMins >= 30) {
      // Case 5A: Existing gap (>= 30 mins) before candidateStart covers travel
      travelBeforeMins = 0;
    } else {
      travelBeforeMins = 30;
    }
  }

  if (!subsequentBooking || subsequentBooking.isExternal) {
    travelAfterMins = 0;
  } else if (subsequentBooking.isSameProperty) {
    // Case 3: Same property next booking -> 0 travel after
    travelAfterMins = 0;
  } else {
    const gapAfterMins = subsequentBooking.start.diff(serviceEnd, "minute");
    if (gapAfterMins >= 30) {
      // Case 5A: Gap after is >= 30 mins -> covers travel
      travelAfterMins = 0;
    } else {
      // Case 5B: Insufficient travel time to reach next booking at diff property
      return {
        isValid: false,
        travelBeforeMins: 0,
        travelAfterMins: 0,
        serviceSlotsNeeded,
        totalSlotsNeeded: serviceSlotsNeeded,
      };
    }
  }

  if (travelBeforeMins > 0 && priorBooking) {
    const travelStart = candidateStart.subtract(travelBeforeMins, "minute");
    if (travelStart.isBefore(priorBooking.end)) {
      return {
        isValid: false,
        travelBeforeMins: 0,
        travelAfterMins: 0,
        serviceSlotsNeeded,
        totalSlotsNeeded: serviceSlotsNeeded,
      };
    }
  }

  const travelBeforeSlots = Math.ceil(travelBeforeMins / 15);
  const travelAfterSlots = Math.ceil(travelAfterMins / 15);
  const totalSlotsNeeded =
    serviceSlotsNeeded + travelBeforeSlots + travelAfterSlots;

  return {
    isValid: true,
    travelBeforeMins,
    travelAfterMins,
    serviceSlotsNeeded,
    totalSlotsNeeded,
  };
}

function isBreakActiveOnDate(
  brk: { date?: string; start_date?: string; end_date?: string },
  targetDate: string,
): boolean {
  const cleanTarget = String(targetDate || "").slice(0, 10);
  const startDate = brk.start_date ? String(brk.start_date).slice(0, 10) : "";
  const endDate = brk.end_date ? String(brk.end_date).slice(0, 10) : "";
  const singleDate = brk.date ? String(brk.date).slice(0, 10) : "";

  if (startDate && endDate) {
    return cleanTarget >= startDate && cleanTarget <= endDate;
  }
  if (startDate) {
    return cleanTarget === startDate;
  }
  if (singleDate) {
    return cleanTarget === singleDate;
  }
  return true;
}

export function getVendorValidStartSlots(
  vendor: VendorData,
  date: string,
  workHours: WorkHours,
  allBookedSlots: MinimalSlot[],
  otherServiceSlots: MinimalSlot[] = [],
  vendorTimeOffs: VendorTimeOff[] = [],
  calendarEvents: CalendarEvent[] = [],
  requiredSlotsCount: number = 1,
  allowBookingThroughLunch: boolean = false,
  shouldEnforceRule: boolean = true,
  currentServiceUuid?: string,
  selectedSlots?: Slot[],
  interval = 15,
  isTwilightService: boolean = false,
  isTravelRequired: boolean = true,
  currentPropertyAddress?: string,
  propertyTimezone?: string,
): ValidStartSlotResult {
  if (!workHours)
    return {
      startSlots: [],
      proposedSlotsMap: new Map(),
      travelSlotsSet: new Set(),
      freeWorkingSlotsSet: new Set(),
    };

  const targetTimezone =
    propertyTimezone || workHours.timezone || vendor?.work_hours?.timezone || "America/Vancouver";

  const currentDateObj = dayjs(date);
  const dayOfWeek = currentDateObj.format("ddd").toLowerCase();
  const daySchedule = workHours.work_days?.find((d) => d.day === dayOfWeek);

  const isTwilightChecked =
    daySchedule &&
    (daySchedule.is_twilight === "1" ||
      daySchedule.is_twilight === 1 ||
      daySchedule.is_twilight === true);

  // For a twilight service, vendor MUST have is_twilight enabled for this day
  if (isTwilightService && !isTwilightChecked) {
    return {
      startSlots: [],
      proposedSlotsMap: new Map(),
      travelSlotsSet: new Set(),
      freeWorkingSlotsSet: new Set(),
    };
  }

  // If vendor has work_days and is off today, return no slots (unless twilight checked and it's a twilight service)
  if (
    daySchedule &&
    (daySchedule.is_off === "1" ||
      daySchedule.is_off === 1 ||
      daySchedule.is_off === true)
  ) {
    if (!isTwilightService || !isTwilightChecked) {
      return {
        startSlots: [],
        proposedSlotsMap: new Map(),
        travelSlotsSet: new Set(),
        freeWorkingSlotsSet: new Set(),
      };
    }
  }

  const effectiveStartTime = daySchedule?.start_time || workHours.start_time;
  let effectiveEndTime = daySchedule?.end_time || workHours.end_time;

  // If vendor profile has twilight checked for this day and service is Twilight, extend work window to end of day
  if (isTwilightService && isTwilightChecked) {
    effectiveEndTime = "23:59:59";
  }

  if (!effectiveStartTime || !effectiveEndTime)
    return {
      startSlots: [],
      proposedSlotsMap: new Map(),
      travelSlotsSet: new Set(),
      freeWorkingSlotsSet: new Set(),
    };

  const vendorId = vendor.uuid ?? "";
  const start = dayjs(`${date}T${effectiveStartTime}`);
  let end = dayjs(`${date}T${effectiveEndTime}`);

  if (end.isBefore(start) || end.isSame(start)) {
    end = end.add(1, "day");
  }

  const effectiveBreakStartStr =
    (daySchedule as any)?.break_start || workHours.break_start;
  const effectiveBreakEndStr =
    (daySchedule as any)?.break_end || workHours.break_end;
  const breakStart = effectiveBreakStartStr
    ? dayjs(`${date}T${effectiveBreakStartStr}`)
    : null;
  const breakEnd = effectiveBreakEndStr
    ? dayjs(`${date}T${effectiveBreakEndStr}`)
    : null;
  const hasLunchBreak = !!(
    breakStart &&
    breakEnd &&
    breakEnd.isAfter(breakStart)
  );

  const relevantBookedSlots =
    allBookedSlots
      ?.filter(
        (s) =>
          (s?.vendor?.uuid || s?.vendor_id) === vendorId && s?.date === date,
      )
      .map((s) => {
        const bStart = dayjs(`${s.date}T${s.start_time}`);
        const bEnd = dayjs(`${s.date}T${s.end_time}`);
        const rawAddr =
          (s as any).property_address ||
          (s as any).order?.property?.address ||
          (s as any).address ||
          "";
        const normalizeStreet = (a: string) =>
          a.split(",")[0].trim().toLowerCase();
        const isSame = !!(
          currentPropertyAddress &&
          rawAddr &&
          normalizeStreet(currentPropertyAddress) === normalizeStreet(rawAddr)
        );
        // Internal bookings require 30 mins travel buffer unless at the exact same property
        const travelMins = isSame ? 0 : 30;
        return {
          start: bStart,
          end: bEnd,
          travelStart:
            travelMins > 0 ? bStart.subtract(travelMins, "minute") : bStart,
          travelEnd: travelMins > 0 ? bEnd.add(travelMins, "minute") : bEnd,
        };
      }) || [];

  const relevantOtherSlots =
    otherServiceSlots
      ?.filter(
        (s) =>
          (s?.vendor_id === vendorId || s?.vendor?.uuid === vendorId) &&
          s?.date === date,
      )
      .map((s) => ({
        start: dayjs(`${s.date}T${s.start_time}`),
        end: dayjs(`${s.date}T${s.end_time}`),
      })) || [];

  const relevantTimeOffs = vendorTimeOffs
    ?.map((timeOff) => {
      const timeOffStartDate = timeOff.start_date || timeOff.date;
      const timeOffEndDate = timeOff.end_date || timeOff.date;
      const startDateObj = dayjs(timeOffStartDate);
      const endDateObj = dayjs(timeOffEndDate);

      const isDateInRange =
        currentDateObj.isSameOrAfter(startDateObj, "day") &&
        currentDateObj.isSameOrBefore(endDateObj, "day");

      if (!isDateInRange) return null;

      const isStartDay = currentDateObj.isSame(startDateObj, "day");
      const isEndDay = currentDateObj.isSame(endDateObj, "day");

      if (isStartDay && isEndDay) {
        return {
          start: dayjs(`${date}T${timeOff.start_time}`),
          end: dayjs(`${date}T${timeOff.end_time}`),
        };
      } else if (isStartDay) {
        return {
          start: dayjs(`${date}T${timeOff.start_time}`),
          end: null,
          type: "start",
        };
      } else if (isEndDay) {
        return {
          start: null,
          end: dayjs(`${date}T${timeOff.end_time}`),
          type: "end",
        };
      } else {
        return { type: "full" };
      }
    })
    .filter(Boolean);

  const relevantCalendarEvents = calendarEvents
    ?.filter((event) => {
      if (!event || event.status === "cancelled") return false;
      const summary = (event.summary || "").trim();
      if (/^Order\s*#\d+/i.test(summary) || /^External:\s*Order\s*#\d+/i.test(summary)) return false;
      const bStart = parseToPropertyTimezone(event.start, targetTimezone);
      return bStart.format("YYYY-MM-DD") === date;
    })
    .map((e) => ({
      start: parseToPropertyTimezone(e.start, targetTimezone),
      end: parseToPropertyTimezone(e.end, targetTimezone),
    }));

  const now = parseToPropertyTimezone(new Date().toISOString(), targetTimezone);
  const isToday = currentDateObj.isSame(now, "day");

  interface IntervalStatus {
    start: dayjs.Dayjs;
    end: dayjs.Dayjs;
    isFreeWorking: boolean;
    isLunch: boolean;
  }
  const intervals: IntervalStatus[] = [];
  let cur = start;
  while (cur.isBefore(end)) {
    const nxt = cur.add(interval, "minute");

    const breaksToCheck = (vendorTimeOffs && vendorTimeOffs.length > 0) ? vendorTimeOffs : (vendor.additional_breaks || []);
    const inAdditionalBreak = breaksToCheck.some(
      (brk: { date?: string; start_date?: string; end_date?: string; start_time?: string; end_time?: string }) => {
        if (!brk.start_time || !brk.end_time) return false;
        if (!isBreakActiveOnDate(brk, date)) return false;
        const bStart = dayjs(`${date}T${brk.start_time}`);
        const bEnd = dayjs(`${date}T${brk.end_time}`);
        return (
          (cur.isSameOrAfter(bStart) && cur.isBefore(bEnd)) ||
          (nxt.isAfter(bStart) && nxt.isSameOrBefore(bEnd)) ||
          (cur.isBefore(bStart) && nxt.isAfter(bEnd))
        );
      },
    );

    const inRecurringLunch =
      hasLunchBreak &&
      ((cur.isSameOrAfter(breakStart) && cur.isBefore(breakEnd)) ||
        (nxt.isAfter(breakStart) && nxt.isSameOrBefore(breakEnd)) ||
        (cur.isBefore(breakStart) && nxt.isAfter(breakEnd)));

    const inBreak = inRecurringLunch || inAdditionalBreak;

    const isBooked = relevantBookedSlots.some(
      (s) =>
        (cur.isSameOrAfter(s.start) && nxt.isSameOrBefore(s.end)) ||
        (cur.isSameOrAfter(s.travelStart) && nxt.isSameOrBefore(s.travelEnd)),
    );

    const isConflict = relevantOtherSlots.some(
      (s) => cur.isSameOrAfter(s.start) && nxt.isSameOrBefore(s.end),
    );

    const isTimeOff = relevantTimeOffs.some((timeOff) => {
      if (!timeOff) return false;
      if (timeOff.type === "full") return true;
      if (timeOff.type === "start") return cur.isSameOrAfter(timeOff.start);
      if (timeOff.type === "end") return cur.isBefore(timeOff.end);
      return (
        (cur.isSameOrAfter(timeOff.start) && cur.isBefore(timeOff.end)) ||
        (nxt.isAfter(timeOff.start) && nxt.isSameOrBefore(timeOff.end)) ||
        (cur.isBefore(timeOff.start) && nxt.isAfter(timeOff.end))
      );
    });

    const isCalendarEvent = relevantCalendarEvents.some((event) => {
      return (
        (cur.isSameOrAfter(event.start) && cur.isBefore(event.end)) ||
        (nxt.isAfter(event.start) && nxt.isSameOrBefore(event.end)) ||
        (cur.isBefore(event.start) && nxt.isAfter(event.end))
      );
    });

    const isPastTime = isToday && cur.isBefore(now);

    const isFreeWorking =
      !inBreak &&
      !isBooked &&
      !isConflict &&
      !isTimeOff &&
      !isCalendarEvent &&
      !isPastTime;

    intervals.push({
      start: cur,
      end: nxt,
      isFreeWorking,
      isLunch: !!inRecurringLunch,
    });

    cur = nxt;
  }

  const freeWorkingSlotsSet = new Set<string>();
  intervals.forEach((interval) => {
    if (interval.isFreeWorking) {
      freeWorkingSlotsSet.add(interval.start.toISOString());
    }
  });

  const validStartSlots: Slots[] = [];
  const proposedSlotsMap = new Map<string, { start: string; end: string }[]>();
  const travelSlotsSet = new Set<string>();

  for (let i = 0; i < intervals.length; i++) {
    const candidate = intervals[i];
    if (!candidate.isFreeWorking) continue;

    const travelInfo = getRequiredTravelBufferInfo(
      vendorId,
      date,
      candidate.start,
      requiredSlotsCount * 15,
      isTravelRequired,
      currentPropertyAddress,
      allBookedSlots,
      otherServiceSlots,
      selectedSlots,
      calendarEvents,
      targetTimezone,
      currentServiceUuid,
    );

    if (!travelInfo.isValid) continue;

    const travelBeforeSlots = Math.ceil(travelInfo.travelBeforeMins / 15);
    const serviceStartIdx = i + travelBeforeSlots;
    if (
      serviceStartIdx >= intervals.length ||
      !intervals[serviceStartIdx].isFreeWorking
    )
      continue;

    let workingCount = 0;
    const collected: { start: string; end: string }[] = [];
    let j = serviceStartIdx;

    while (workingCount < requiredSlotsCount && j < intervals.length) {
      const step = intervals[j];
      if (step.isFreeWorking) {
        collected.push({
          start: step.start.toISOString(),
          end: step.end.toISOString(),
        });
        workingCount++;
        j++;
      } else if (allowBookingThroughLunch && step.isLunch && workingCount > 0) {
        collected.push({
          start: step.start.toISOString(),
          end: step.end.toISOString(),
        });
        j++;
      } else {
        break;
      }
    }

    if (workingCount === requiredSlotsCount) {
      const startISO = candidate.start.toISOString();
      const endISO = candidate.end.toISOString();
      validStartSlots.push({
        id: startISO,
        start: startISO,
        end: endISO,
        title: "Available",
        className: "slot-available",
        vendor_id: vendorId,
      });
      proposedSlotsMap.set(startISO, collected);

      // Record travel buffer slots ONLY when candidate slot is valid and bookable
      for (let k = 0; k < travelBeforeSlots && i + k < intervals.length; k++) {
        const step = intervals[i + k];
        travelSlotsSet.add(
          `${step.start.toISOString()}_${step.end.toISOString()}`,
        );
      }
    }
  }

  const buildBookableSlotsSet = (starts: Slots[]) => {
    const bookable = new Set<string>();
    starts.forEach((s) => {
      bookable.add(s.start);
      const proposed = proposedSlotsMap.get(s.start);
      proposed?.forEach((p) => {
        bookable.add(p.start);
      });
    });
    return bookable;
  };

  // Handle Next Booking Slot Only rule
  if (
    shouldEnforceRule &&
    isNextBookingSlotOnlyEnabled(vendor) &&
    validStartSlots.length > 0
  ) {
    const requiredSlotStart = getVendorRequiredSlotStart(
      vendor,
      date,
      allBookedSlots,
      validStartSlots,
    );
    if (requiredSlotStart) {
      const selectedSlotStarts =
        selectedSlots
          ?.filter(
            (s) =>
              (s.vendor_id === vendor.uuid || s.vendor?.uuid === vendor.uuid) &&
              s.service_id === currentServiceUuid &&
              s.date === date,
          )
          .map((s) => dayjs(`${s.date}T${s.start_time}`).toISOString()) || [];

      const filteredStartSlots = validStartSlots.filter(
        (slot) =>
          dayjs(slot.start).isSame(requiredSlotStart) ||
          selectedSlotStarts.includes(slot.start),
      );

      return {
        startSlots: filteredStartSlots,
        proposedSlotsMap,
        travelSlotsSet,
        freeWorkingSlotsSet,
        bookableSlotsSet: buildBookableSlotsSet(filteredStartSlots),
      };
    }
  }

  return {
    startSlots: validStartSlots,
    proposedSlotsMap,
    travelSlotsSet,
    freeWorkingSlotsSet,
    bookableSlotsSet: buildBookableSlotsSet(validStartSlots),
  };
}

export interface BreakOverlapDetail {
  spansBreak: boolean;
  lunchLabel: string;
  preBreakMinutes: number;
  breakMinutes: number;
  postBreakMinutes: number;
  breakStartStr: string;
  breakEndStr: string;
}

/**
 * Returns overlap details when proposed slots span across a vendor's break window (lunch or additional break).
 */
export function getVendorBreakOverlapInfo(
  vendor: VendorData,
  date: string,
  proposed: { start: string; end: string }[],
): BreakOverlapDetail | null {
  if (!proposed || proposed.length === 0) return null;

  const breaks: { start: dayjs.Dayjs; end: dayjs.Dayjs }[] = [];

  if (vendor.work_hours) {
    const dayOfWeek = dayjs(date).format("ddd").toLowerCase();
    const daySchedule = vendor.work_hours.work_days?.find(
      (d) => d.day === dayOfWeek,
    );
    const bStartStr =
      (daySchedule as any)?.break_start || vendor.work_hours.break_start;
    const bEndStr =
      (daySchedule as any)?.break_end || vendor.work_hours.break_end;
    if (bStartStr && bEndStr) {
      const bStart = dayjs(`${date}T${bStartStr}`);
      const bEnd = dayjs(`${date}T${bEndStr}`);
      if (bEnd.isAfter(bStart)) {
        breaks.push({ start: bStart, end: bEnd });
      }
    }
  }

  (vendor.additional_breaks || []).forEach((brk) => {
    if (brk.start_time && brk.end_time && isBreakActiveOnDate(brk, date)) {
      const bStart = dayjs(`${date}T${brk.start_time}`);
      const bEnd = dayjs(`${date}T${brk.end_time}`);
      if (bEnd.isAfter(bStart)) {
        breaks.push({ start: bStart, end: bEnd });
      }
    }
  });

  for (const brk of breaks) {
    const breakSlots = proposed.filter((s) => {
      const sStart = dayjs(s.start);
      return sStart.isSameOrAfter(brk.start) && sStart.isBefore(brk.end);
    });

    if (breakSlots.length > 0) {
      const preBreakSlots = proposed.filter((s) =>
        dayjs(s.start).isBefore(brk.start),
      );
      const postBreakSlots = proposed.filter((s) =>
        dayjs(s.start).isSameOrAfter(brk.end),
      );

      const preBreakMinutes = preBreakSlots.length * 15;
      const breakMinutes = breakSlots.length * 15;
      const postBreakMinutes = postBreakSlots.length * 15;
      const lunchLabel = `${brk.start.format("h:mm A")} – ${brk.end.format("h:mm A")}`;

      return {
        spansBreak: true,
        lunchLabel,
        preBreakMinutes,
        breakMinutes,
        postBreakMinutes,
        breakStartStr: brk.start.format("HH:mm:ss"),
        breakEndStr: brk.end.format("HH:mm:ss"),
      };
    }
  }

  return null;
}

export interface AdminBreakEvaluation {
  hasBreak: boolean;
  isShorterDuration: boolean;
  preBreakMinutes: number;
  breakMinutes: number;
  postBreakMinutes: number;
  totalWorkingMinutes: number;
  requiredDurationMinutes: number;
  deficitMinutes: number;
  breakStartStr: string;
  breakEndStr: string;
  breakLabel: string;
  totalSpanMinutes: number;
  proposedSlots: { start: string; end: string }[];
}

/**
 * Evaluates whether a proposed start time encounters a vendor break (lunch or additional break)
 * before the full service duration is satisfied, and determines:
 * - Case 1: Full service duration achievable by extending across break (Service Duration + Break Time)
 * - Case 2: Shorter service duration (available working slots before/after break are less than required duration)
 */
export function getAdminBreakSpannedSlots(
  vendor: VendorData,
  date: string,
  startISO: string,
  requiredDurationMinutes: number,
  events?: Slots[],
  targetTimezone?: string,
): AdminBreakEvaluation | null {
  if (!vendor || !date || !startISO || requiredDurationMinutes <= 0) {
    return null;
  }

  const breaks: { start: dayjs.Dayjs; end: dayjs.Dayjs; label: string }[] = [];
  const tz = targetTimezone || "America/Vancouver";
  const vendorTz = vendor.work_hours?.timezone || tz;

  if (vendor.work_hours) {
    const convertedWH = convertVendorWorkHoursToPropertyTimezone(
      date,
      vendor.work_hours,
      vendorTz,
      tz,
    );
    const dayOfWeek = dayjs(date).format("ddd").toLowerCase();
    const daySchedule = convertedWH?.work_days?.find(
      (d) => d.day === dayOfWeek,
    );
    const bStartStr =
      (daySchedule as any)?.break_start || convertedWH?.break_start;
    const bEndStr =
      (daySchedule as any)?.break_end || convertedWH?.break_end;
    if (bStartStr && bEndStr) {
      const bStart = dayjs(`${date}T${bStartStr}`);
      const bEnd = dayjs(`${date}T${bEndStr}`);
      if (bEnd.isAfter(bStart)) {
        breaks.push({
          start: bStart,
          end: bEnd,
          label: `${bStart.format("h:mm A")} – ${bEnd.format("h:mm A")}`,
        });
      }
    }
  }

  const convertedBreaks = convertVendorBreaksToPropertyTimezone(
    date,
    vendor.additional_breaks || [],
    vendorTz,
    tz,
  );

  (convertedBreaks || []).forEach((brk) => {
    if (brk.start_time && brk.end_time && isBreakActiveOnDate(brk, date)) {
      const bStart = dayjs(`${date}T${brk.start_time}`);
      const bEnd = dayjs(`${date}T${brk.end_time}`);
      if (bEnd.isAfter(bStart)) {
        breaks.push({
          start: bStart,
          end: bEnd,
          label: `${bStart.format("h:mm A")} – ${bEnd.format("h:mm A")}`,
        });
      }
    }
  });

  const requiredSlots = Math.ceil(requiredDurationMinutes / 15);
  let cur = dayjs(startISO);
  const endOfDay = dayjs(`${date}T23:59:59`);

  const preBreakSlots: { start: string; end: string }[] = [];
  const breakSlots: { start: string; end: string }[] = [];
  const postBreakSlots: { start: string; end: string }[] = [];

  let workingCount = 0;
  let breakEncountered = false;

  for (let i = 0; i < 96 && cur.isBefore(endOfDay); i++) {
    const nxt = cur.add(15, "minute");
    const slotObj = {
      start: cur.toISOString(),
      end: nxt.toISOString(),
    };

    const matchingBreak = breaks.find((b) => {
      return (
        (cur.isSameOrAfter(b.start) && cur.isBefore(b.end)) ||
        (nxt.isAfter(b.start) && nxt.isSameOrBefore(b.end)) ||
        (cur.isBefore(b.start) && nxt.isAfter(b.end))
      );
    });

    const calEvent = events?.find((e) =>
      dayjs(e.start).isSame(cur),
    );
    const isBreakClass = calEvent?.className?.includes("slot-vendor-break");

    const isBreak = Boolean(matchingBreak || isBreakClass);

    if (isBreak) {
      if (workingCount < requiredSlots) {
        breakEncountered = true;
        breakSlots.push(slotObj);
        cur = nxt;
        continue;
      } else {
        break;
      }
    }

    const isBooked = calEvent?.className?.includes("slot-booked");
    const isExt = calEvent?.className?.includes("slot-external-event");
    const isUnavail = calEvent?.className?.includes("slot-unavailable");
    const isTravel = calEvent?.className?.includes("slot-travel-adjustment");

    if (isBooked || isExt || isUnavail || isTravel) {
      break;
    }

    if (breakEncountered) {
      postBreakSlots.push(slotObj);
      workingCount++;
      if (workingCount >= requiredSlots) {
        break;
      }
    } else {
      preBreakSlots.push(slotObj);
      workingCount++;
      if (workingCount >= requiredSlots) {
        break;
      }
    }

    cur = nxt;
  }

  if (!breakEncountered) {
    return {
      hasBreak: false,
      isShorterDuration: false,
      preBreakMinutes: preBreakSlots.length * 15,
      breakMinutes: 0,
      postBreakMinutes: 0,
      totalWorkingMinutes: preBreakSlots.length * 15,
      requiredDurationMinutes,
      deficitMinutes: 0,
      breakStartStr: "",
      breakEndStr: "",
      breakLabel: "",
      totalSpanMinutes: preBreakSlots.length * 15,
      proposedSlots: preBreakSlots,
    };
  }

  const preBreakMinutes = preBreakSlots.length * 15;
  const breakMinutes = breakSlots.length * 15;
  const postBreakMinutes = postBreakSlots.length * 15;
  const totalWorkingMinutes = preBreakMinutes + postBreakMinutes;
  const totalSpanMinutes =
    (preBreakSlots.length + breakSlots.length + postBreakSlots.length) * 15;
  const isShorterDuration = totalWorkingMinutes < requiredDurationMinutes;
  const deficitMinutes = Math.max(0, requiredDurationMinutes - totalWorkingMinutes);

  const bStart = breakSlots.length > 0 ? dayjs(breakSlots[0].start) : null;
  const bEnd = breakSlots.length > 0 ? dayjs(breakSlots[breakSlots.length - 1].end) : null;
  const breakStartStr = bStart ? bStart.format("HH:mm:ss") : "";
  const breakEndStr = bEnd ? bEnd.format("HH:mm:ss") : "";
  const breakLabel =
    bStart && bEnd
      ? `${bStart.format("h:mm A")} – ${bEnd.format("h:mm A")}`
      : "Vendor Break";

  return {
    hasBreak: true,
    isShorterDuration,
    preBreakMinutes,
    breakMinutes,
    postBreakMinutes,
    totalWorkingMinutes,
    requiredDurationMinutes,
    deficitMinutes,
    breakStartStr,
    breakEndStr,
    breakLabel,
    totalSpanMinutes,
    proposedSlots: [...preBreakSlots, ...breakSlots, ...postBreakSlots],
  };
}



function generateAllDaySlots(
  date: string,
  interval = 15,
  startTime = "00:00:00",
  endTime = "24:00:00",
): Slots[] {
  const slots: Slots[] = [];
  const start = dayjs(`${date}T${startTime}`);
  let end = dayjs(`${date}T${endTime}`);
  if (endTime === "24:00:00" || endTime === "24:00") {
    end = dayjs(`${date}T00:00:00`).add(1, "day");
  }
  let current = start;

  while (current.isBefore(end)) {
    const next = current.add(interval, "minute");
    slots.push({
      start: current.toISOString(),
      end: next.toISOString(),
      title: "",
      className: "slot-unavailable",
    });
    current = next;
  }

  return slots;
}

export function getVendorDayBounds(
  date: string,
  vendors: VendorData[],
  propertyTimezone: string | undefined,
  isTwilightService: boolean,
  twilightData: TwilightResponse | null,
  selectedSlotsOnDate: Slot[] = [],
  scheduleOverride: number = 0,
  requiredSlotsCount: number = 1,
): { startTime: string; endTime: string } {
  let earliestMinutes = 24 * 60;
  let latestMinutes = 0;

  vendors.forEach((vendor) => {
    if (!vendor.uuid) return;
    const vendorHasNextBookingFlag = isNextBookingSlotOnlyEnabled(vendor);
    const useFullDay = scheduleOverride === 1 && !vendorHasNextBookingFlag;

    if (useFullDay) {
      earliestMinutes = Math.min(earliestMinutes, 0);
      latestMinutes = Math.max(latestMinutes, 24 * 60);
      return;
    }

    if (!vendor.work_hours) return;

    const vendorTimezone = vendor.work_hours.timezone || "America/Vancouver";
    const targetTimezone = propertyTimezone || "America/Vancouver";

    const convertedWH = convertVendorWorkHoursToPropertyTimezone(
      date,
      vendor.work_hours,
      vendorTimezone,
      targetTimezone,
    );

    if (!convertedWH) return;

    const currentDateObj = dayjs(date);
    const dayOfWeek = currentDateObj.format("ddd").toLowerCase();
    const daySchedule = convertedWH.work_days?.find((d) => d.day === dayOfWeek);

    const isTwilightChecked =
      daySchedule &&
      (daySchedule.is_twilight === "1" ||
        daySchedule.is_twilight === 1 ||
        daySchedule.is_twilight === true);
    const isOff =
      daySchedule &&
      (daySchedule.is_off === "1" ||
        daySchedule.is_off === 1 ||
        daySchedule.is_off === true);

    // For a twilight service, vendor MUST have is_twilight enabled for this day
    if (isTwilightService && !isTwilightChecked) {
      return;
    }

    if (isOff && (!isTwilightService || !isTwilightChecked)) {
      return;
    }

    const startTimeStr = daySchedule?.start_time || convertedWH.start_time;
    let endTimeStr = daySchedule?.end_time || convertedWH.end_time;

    if (isTwilightService && isTwilightChecked) {
      if (twilightData?.sunset) {
        let windowEndStr = "21:00:00";
        let windowStartStr = "19:00:00";

        if ((twilightData as any).window_end) {
          windowEndStr = (twilightData as any).window_end;
        } else {
          const sunsetLocalStr = convertUTCToTimezone(
            twilightData.sunset,
            targetTimezone,
          );
          const twEnd = dayjs(`${date}T${sunsetLocalStr}`).add(30, "minute");
          windowEndStr = twEnd.format("HH:mm:ss");
        }

        if ((twilightData as any).window_start) {
          windowStartStr = (twilightData as any).window_start;
        } else {
          const sunsetLocalStr = convertUTCToTimezone(
            twilightData.sunset,
            targetTimezone,
          );
          const twStart = dayjs(`${date}T${sunsetLocalStr}`).subtract(
            45,
            "minute",
          );
          windowStartStr = twStart.format("HH:mm:ss");
        }

        const coreStart = dayjs(`${date}T${windowStartStr}`);
        const coreEnd = dayjs(`${date}T${windowEndStr}`);
        const windowMinutes = coreEnd.diff(coreStart, "minute");
        const windowSlots = Math.max(1, Math.round(windowMinutes / 15));
        const overflowSlots = Math.max(0, requiredSlotsCount - windowSlots);
        const extraEnd = Math.floor(overflowSlots / 2);
        const expandedEnd = coreEnd.add(extraEnd * 15, "minute");
        const expandedEndStr = expandedEnd.format("HH:mm:ss");

        if (!endTimeStr || expandedEndStr > endTimeStr) {
          endTimeStr = expandedEndStr;
        }
      } else {
        endTimeStr = "22:00:00";
      }
    }

    if (startTimeStr) {
      const parts = startTimeStr.split(":").map(Number);
      if (!isNaN(parts[0])) {
        const startMins = parts[0] * 60 + (parts[1] || 0);
        earliestMinutes = Math.min(earliestMinutes, startMins);
      }
    }
    if (endTimeStr) {
      const parts = endTimeStr.split(":").map(Number);
      if (!isNaN(parts[0])) {
        const endMins = parts[0] * 60 + (parts[1] || 0);
        latestMinutes = Math.max(latestMinutes, endMins);
      }
    }
  });

  selectedSlotsOnDate.forEach((s) => {
    if (s.start_time) {
      const parts = s.start_time.split(":").map(Number);
      if (!isNaN(parts[0])) {
        earliestMinutes = Math.min(
          earliestMinutes,
          parts[0] * 60 + (parts[1] || 0),
        );
      }
    }
    if (s.end_time) {
      const parts = s.end_time.split(":").map(Number);
      if (!isNaN(parts[0])) {
        latestMinutes = Math.max(
          latestMinutes,
          parts[0] * 60 + (parts[1] || 0),
        );
      }
    }
  });

  if (earliestMinutes >= latestMinutes) {
    earliestMinutes = 8 * 60;
    latestMinutes = 17 * 60;
  }

  const formatMinutes = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const hh = String(h).padStart(2, "0");
    const mm = String(m).padStart(2, "0");
    return `${hh}:${mm}:00`;
  };

  const startTime = formatMinutes(earliestMinutes);
  const endTime =
    latestMinutes >= 24 * 60 ? "24:00:00" : formatMinutes(latestMinutes);

  return { startTime, endTime };
}

export function getDistanceColor(distance: number | undefined): string {
  if (distance === undefined || distance === null) return "#CCCCCC";
  if (distance === 0) return "#2BC6FF";
  if (distance <= 15) return "#FD7DFF";
  if (distance <= 30) return "#E8B611";
  if (distance <= 45) return "#E2F202";
  if (distance <= 60) return "#9900A7";
  return "#171484";
}

export default function OneDayCalendar({
  setSelectedDate,
  selectedVendors,
  service,
  showAllVendorsMap,
  recommendTimeMap,
  serviceKey,
  vendorDistances,
  propertyTimezone,
  masterDate,
  externalSetSelectedSlots,
  externalSelectedSlots,
  externalBookedSlots,
  externalVendorsData,
  externalServicesData,
  onVendorSelected,
  isCalculating,
  scheduleOverride,
  twilightData: externalTwilightData,
  className,
  squareFootage,
  hideStatusBorder,
  minRequiredDuration,
}: CalendarProps) {
  const {
    selectedSlots: contextSelectedSlots,
    setSelectedSlots: contextSetSelectedSlots,
    selectedServices,
    vendorsData: contextVendorsData,
    ordersData,
    setOrdersData,
    selectedCurrentListing,
    tempPropertyData,
    servicesData: contextServicesData,
    portalSettings,
    isBookNowMode,
  } = useOrderContext();

  // Use external data if provided (for BookNow), otherwise use context
  const selectedSlots = externalSelectedSlots || contextSelectedSlots;
  const setSelectedSlots = externalSetSelectedSlots || contextSetSelectedSlots;
  const vendorsData = externalVendorsData || contextVendorsData;
  const servicesData = externalServicesData || contextServicesData;
  const { userType } = useAppContext();
  const isAdmin =
    userType === "admin" || (userType as string)?.toLowerCase() === "admin";
  const isAgent =
    (userType as string)?.toLowerCase() === "agent" ||
    (Boolean(isBookNowMode) && !isAdmin) ||
    !isAdmin;
  const { id } = useParams();
  const activeSquareFootage =
    Number(squareFootage) ||
    tempPropertyData?.square_footage ||
    selectedCurrentListing?.square_footage;

  const getServiceDurationForVendor = useCallback(
    (vendor?: VendorData | null) => {
      const svcAny = service as any;
      const targetUuid = svcAny?.service?.uuid || svcAny?.uuid;
      const targetId = svcAny?.service?.id ?? svcAny?.id;
      const matchedService = servicesData?.find(
        (s) =>
          (targetUuid && s.uuid === targetUuid) ||
          (targetId !== undefined &&
            targetId !== null &&
            String(s.id) === String(targetId)),
      );
      const optId = svcAny?.option_id || svcAny?.option?.uuid;
      const matchedOption = matchedService?.product_options?.find(
        (opt) =>
          (optId && opt.uuid === optId) ||
          (optId && opt.id !== undefined && String(opt.id) === String(optId)),
      );
      const vendorAdjustment = getVendorServiceTimeAdjustment(
        vendor,
        matchedService || svcAny?.service || service,
        matchedOption || optId,
      );
      const duration = getEffectiveServiceDuration(
        matchedOption || svcAny?.option,
        matchedService || svcAny?.service,
        activeSquareFootage,
        vendorAdjustment,
      );
      return {
        duration,
        slotsCount: Math.max(1, Math.ceil(duration / 15)),
        vendorAdjustment,
        matchedService,
        matchedOption,
      };
    },
    [servicesData, service, activeSquareFootage],
  );

  const minDate = React.useMemo(() => {
    const nowInPropTz = parseToPropertyTimezone(
      new Date().toISOString(),
      propertyTimezone || "America/Vancouver",
    );

    const serviceSlotDates =
      selectedSlots
        ?.filter(
          (s) =>
            s.service_id === service.uuid ||
            String(s.service_id) === String(service.id),
        )
        .map((s) => s.date)
        .filter(Boolean) || [];

    if (serviceSlotDates.length > 0) {
      const earliest = [...serviceSlotDates].sort()[0];
      const [y, m, d] = earliest.split("-").map(Number);
      const earliestObj = new Date(y, m - 1, d);
      const today = new Date(
        nowInPropTz.year(),
        nowInPropTz.month(),
        nowInPropTz.date(),
        0,
        0,
        0,
        0,
      );
      if (earliestObj < today) {
        return earliestObj;
      }
    }

    const date = new Date(
      nowInPropTz.year(),
      nowInPropTz.month(),
      nowInPropTz.date(),
      0,
      0,
      0,
      0,
    );

    if (
      portalSettings?.disable_next_day_booking &&
      portalSettings.booking_cutoff_time
    ) {
      const [cutoffHour, cutoffMinute] = portalSettings.booking_cutoff_time
        .split(":")
        .map(Number);
      const nowMinutes = nowInPropTz.hour() * 60 + nowInPropTz.minute();
      const cutoffMinutes = cutoffHour * 60 + cutoffMinute;

      if (nowMinutes >= cutoffMinutes) {
        date.setDate(date.getDate() + 2);
      } else {
        date.setDate(date.getDate() + 1);
      }
    }
    return date;
  }, [portalSettings, propertyTimezone, selectedSlots, service.uuid, service.id]);

  const isServiceSlotForBorder = (s: Slot) => {
    const svcAny = service as any;
    const svcUuid = svcAny?.service?.uuid || service.uuid;
    const svcId = svcAny?.service?.id ?? service.id;
    return (
      (svcUuid && String(s.service_id) === String(svcUuid)) ||
      (svcId !== undefined &&
        svcId !== null &&
        String(s.service_id) === String(svcId))
    );
  };

  const borderAssignedSlot = selectedSlots.find(isServiceSlotForBorder);
  const borderVendorId =
    borderAssignedSlot?.vendor?.uuid ||
    borderAssignedSlot?.vendor_id ||
    (selectedVendors.length === 1 ? selectedVendors[0] : undefined);
  const borderVendor = borderVendorId
    ? vendorsData.find((v) => v.uuid === borderVendorId)
    : undefined;
  const requiredDurationForBorder =
    getServiceDurationForVendor(borderVendor).duration;
  const effectiveRequiredDurationForBorder =
    minRequiredDuration !== undefined
      ? minRequiredDuration
      : requiredDurationForBorder;
  const requiredSlotsCountForBorder = Math.ceil(
    effectiveRequiredDurationForBorder / 15,
  );

  const hasSelectedSlotsForBorder = selectedSlots.some(isServiceSlotForBorder);
  const currentServiceSlotsCountForBorder = selectedSlots.filter(
    isServiceSlotForBorder,
  ).length;
  const isUnderScheduled =
    hasSelectedSlotsForBorder &&
    currentServiceSlotsCountForBorder < requiredSlotsCountForBorder;

  const existingSlot = selectedSlots.find(
    (s: Slot) =>
      s.service_id === service.uuid ||
      String(s.service_id) === String(service.id),
  );
  const initialDateStr = existingSlot
    ? existingSlot.date
    : dayjs(masterDate).format("YYYY-MM-DD");

  const [events, setEvents] = useState<Slots[]>([]);
  const [slotMinTime, setSlotMinTime] = useState<string>("08:00:00");
  const [slotMaxTime, setSlotMaxTime] = useState<string>("18:00:00");
  const [currentDate, setCurrentDate] = useState<string>(initialDateStr);
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [clickedSlot, setClickedSlot] = useState<{
    start: string;
    end: string;
  } | null>(null);
  const [availableSlotVendors, setAvailableSlotVendors] = useState<
    VendorData[]
  >([]);
  const [twilightData, setTwilightData] = useState<TwilightResponse | null>(
    null,
  );
  const [showConfirmDayChange, setShowConfirmDayChange] = useState(false);
  const [showConfirmVendorChange, setShowConfirmVendorChange] = useState(false);
  const [showConfirmReplaceSelection, setShowConfirmReplaceSelection] =
    useState(false);
  const [showConfirmTravelOverride, setShowConfirmTravelOverride] =
    useState(false);
  const [pendingTravelOverride, setPendingTravelOverride] =
    useState<EventClickArg | null>(null);
  const [pendingSelection, setPendingSelection] = useState<any | null>(null);
  const [pendingVendorAssignment, setPendingVendorAssignment] = useState<{
    vendor: VendorData;
    slots: { start: string; end: string }[];
    previousVendorName?: string;
  } | null>(null);
  const [pendingReplaceSelection, setPendingReplaceSelection] = useState<{
    info: EventClickArg;
    proposedSlots: { start: string; end: string }[];
    slotTime: string;
  } | null>(null);
  const [showConfirmDeselect, setShowConfirmDeselect] = useState(false);
  const [pendingDeselect, setPendingDeselect] = useState<{
    slotStart: string;
    slotEnd: string;
    selectedDate: string;
    serviceSlotsForDate: Slot[];
    clickedEvent: any;
    slotRangeText: string;
    isGrouped?: boolean;
  } | null>(null);
  const [showAgain, setShowAgain] = useState(true);
  const [showConfirmUnbookSlot, setShowConfirmUnbookSlot] = useState(false);
  const [pendingUnbookSlot, setPendingUnbookSlot] = useState<{
    booking: any;
    isFirstOfGroup: boolean;
    isLastOfGroup: boolean;
    slotStart: any;
    slotEnd: any;
  } | null>(null);
  const [unbookedSlotsKeys, setUnbookedSlotsKeys] = useState<Set<string>>(
    new Set(),
  );

  const isTwilightService = React.useMemo(() => {
    const svcObj = service as any;
    const matchedService = servicesData?.find(
      (s: any) =>
        s.uuid === svcObj?.uuid ||
        String(s.id) === String(svcObj?.id) ||
        (svcObj?.service &&
          (s.uuid === svcObj?.service?.uuid ||
            String(s.id) === String(svcObj?.service?.id || svcObj?.service))),
    ) as any;
    return Boolean(
      matchedService?.category?.name === "Twilight Photos" ||
      svcObj?.title?.toLowerCase()?.includes("twilight") ||
      svcObj?.name?.toLowerCase()?.includes("twilight") ||
      svcObj?.service?.name?.toLowerCase()?.includes("twilight") ||
      matchedService?.name?.toLowerCase()?.includes("twilight") ||
      matchedService?.title?.toLowerCase()?.includes("twilight") ||
      svcObj?.is_twilight === true ||
      svcObj?.is_twilight === 1 ||
      svcObj?.is_twilight === "1" ||
      matchedService?.is_twilight === true ||
      matchedService?.is_twilight === 1 ||
      matchedService?.is_twilight === "1"
    );
  }, [servicesData, service]);

  // Vendor Break Override confirmation dialog state (admin only)
  const [showConfirmBreakOverride, setShowConfirmBreakOverride] = useState(false);
  const [pendingBreakOverride, setPendingBreakOverride] = useState<{
    vendor: VendorData;
    slots: { start: string; end: string }[];
    breakLabel: string;
    preBreakMinutes: number;
    breakMinutes: number;
    postBreakMinutes: number;
    totalWorkingMinutes: number;
    requiredDurationMinutes: number;
    deficitMinutes: number;
    totalSpanMinutes: number;
    isShorterDuration: boolean;
    forceProceed?: boolean;
  } | null>(null);

  const handleConfirmUnbookSlot = async () => {
    if (!pendingUnbookSlot || !pendingUnbookSlot.booking) {
      setShowConfirmUnbookSlot(false);
      return;
    }

    const booking = pendingUnbookSlot.booking;
    const dateStr = booking.date || currentDate;
    const vId = booking.vendor_id || booking.vendor?.uuid || "";

    let newStartTime = booking.start_time;
    let newEndTime = booking.end_time;

    const chunkStart = dayjs(pendingUnbookSlot.slotStart).format("HH:mm:ss");
    const chunkEnd = dayjs(pendingUnbookSlot.slotEnd).format("HH:mm:ss");

    if (pendingUnbookSlot.isLastOfGroup) {
      newEndTime = chunkStart;
    } else if (pendingUnbookSlot.isFirstOfGroup) {
      newStartTime = chunkEnd;
    }

    // Resolve UUIDs for order, service, order_service, slot, and vendor
    const matchedOrder = ordersData?.find(
      (o: any) =>
        o.uuid === booking.order?.uuid ||
        o.uuid === booking.order_uuid ||
        String(o.id) === String(booking.order_id || booking.order?.id),
    );
    const orderUuid =
      matchedOrder?.uuid || booking.order?.uuid || booking.order_uuid || "";

    // Find the specific OrderService item inside matchedOrder.services
    const matchedOrderService = matchedOrder?.services?.find(
      (os: any) =>
        String(os.service_id) === String(booking.service_id) ||
        os.service?.uuid === booking.service_uuid ||
        os.service?.uuid === booking.service?.uuid ||
        String(os.service?.id) === String(booking.service_id),
    );

    const orderServiceId =
      matchedOrderService?.uuid ||
      booking.order_service?.uuid ||
      booking.order_service_uuid ||
      (typeof booking.order_service_id === "string" &&
      booking.order_service_id.includes("-")
        ? booking.order_service_id
        : "");

    const globalService = servicesData?.find(
      (s) =>
        s.uuid === matchedOrderService?.service?.uuid ||
        s.uuid === booking.service?.uuid ||
        s.uuid === booking.service_uuid ||
        String(s.id) ===
          String(booking.service_id || matchedOrderService?.service_id),
    );
    const serviceUuid =
      matchedOrderService?.service?.uuid ||
      globalService?.uuid ||
      booking.service?.uuid ||
      booking.service_uuid ||
      "";

    const slotUuid = booking.slot_uuid || booking.uuid || "";

    const matchedVendor = vendorsData.find(
      (v) =>
        v.uuid === vId ||
        v.uuid === booking.vendor?.uuid ||
        v.uuid === booking.vendor_id ||
        String((v as any).id) === String(booking.vendor_id || vId),
    );
    const vendorUuid =
      matchedVendor?.uuid ||
      booking.vendor?.uuid ||
      (typeof vId === "string" && vId.includes("-") ? vId : "");

    const payload = {
      order_uuid: orderUuid,
      order_service_id: orderServiceId,
      service_uuid: serviceUuid,
      slot_uuid: slotUuid,
      vendor_uuid: vendorUuid,
      date: dateStr,
      start_time: newStartTime,
      end_time: newEndTime,
    };

    console.log("=== UNBOOK / TRIM SLOT DEBUG DATA ===", {
      order_uuid: orderUuid,
      orderObject: matchedOrder,
      serviceObject: matchedOrderService || globalService,
      globalServiceObject: globalService,
      vendorObject: matchedVendor || booking.vendor,
      slotObject: booking,
      payload,
    });

    try {
      const token =
        localStorage.getItem("token") || localStorage.getItem("agentToken");
      const API_URL = process.env.NEXT_PUBLIC_API_URL;
      const endpoint = API_URL
        ? `${API_URL}/orders/update-slot-time`
        : "/api/orders/update-slot-time";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        let errorMsg = "Failed to update slot time.";
        if (data?.errors) {
          if (typeof data.errors === "object") {
            errorMsg = Object.values(data.errors).flat().join(", ");
          } else {
            errorMsg = String(data.errors);
          }
        } else if (data?.message) {
          if (typeof data.message === "object") {
            errorMsg = Object.values(data.message).flat().join(", ");
          } else {
            errorMsg = String(data.message);
          }
        } else if (data?.error) {
          errorMsg = String(data.error);
        }
        toast.error(errorMsg);
        return;
      }

      // API returned success -> update local calendar state & show success toast
      const keyUuid = `${dateStr}_${vendorUuid}_${chunkStart}_${chunkEnd}`;
      const keyId = `${dateStr}_${vId}_${chunkStart}_${chunkEnd}`;
      setUnbookedSlotsKeys((prev) => {
        const next = new Set(prev);
        if (vendorUuid) next.add(keyUuid);
        if (vId) next.add(keyId);
        return next;
      });

      // 1. Update ordersData in OrderContext locally so AllBookedSlots and computedEvents recalculate immediately
      setOrdersData((prevOrders: any[]) => {
        if (!prevOrders) return prevOrders;
        return prevOrders.map((ord: any) => {
          if (
            ord.uuid === orderUuid ||
            String(ord.id) === String(booking.order_id || booking.order?.id)
          ) {
            const updatedSlots = (ord.slots || []).map((s: any) => {
              if (
                s.uuid === slotUuid ||
                s.uuid === booking.uuid ||
                String(s.id) === String(booking.id) ||
                (s.service_id === booking.service_id &&
                  (s.vendor_id === booking.vendor_id ||
                    s.vendor?.uuid === vendorUuid))
              ) {
                return {
                  ...s,
                  start_time: newStartTime,
                  end_time: newEndTime,
                };
              }
              return s;
            });
            return {
              ...ord,
              slots: updatedSlots,
            };
          }
          return ord;
        });
      });

      // 2. Refetch orders from backend API to ensure complete data sync
      try {
        const refetchRes = await fetch(`${API_URL || ""}/orders`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : "",
            Accept: "application/json",
          },
        });
        if (refetchRes.ok) {
          const freshData = await refetchRes.json();
          const ordersList = Array.isArray(freshData.data)
            ? freshData.data
            : Array.isArray(freshData)
              ? freshData
              : null;
          if (ordersList) {
            setOrdersData(ordersList);
          }
        }
      } catch (refetchErr) {
        console.log("Error refetching orders after slot update:", refetchErr);
      }

      toast.success(data?.message || "Order slot time successfully updated.");
    } catch (err: any) {
      console.log("Error invoking /orders/update-slot-time:", err);
      toast.error(
        err?.message || "An error occurred while updating slot time.",
      );
    } finally {
      setShowConfirmUnbookSlot(false);
      setPendingUnbookSlot(null);
    }
  };
  const [hoveredSlotStart, setHoveredSlotStart] = useState<string | null>(null);
  const calendarRef = React.useRef<FullCalendar>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const hasJumpedToInitialDate = React.useRef(false);
  const hasScrolledToFirstSlot = React.useRef(false);
  const lastMasterDateStr = React.useRef(initialDateStr);

  useEffect(() => {
    if (
      existingSlot &&
      !hasJumpedToInitialDate.current &&
      calendarRef.current
    ) {
      const calendarApi = calendarRef.current.getApi();
      calendarApi.gotoDate(existingSlot.date);
      setCurrentDate(existingSlot.date);
      hasJumpedToInitialDate.current = true;
    }
  }, [existingSlot]);

  // React to masterDate change
  useEffect(() => {
    const formattedDate = dayjs(masterDate).format("YYYY-MM-DD");
    if (formattedDate === lastMasterDateStr.current) return;

    lastMasterDateStr.current = formattedDate;

    if (calendarRef.current) {
      const calendarApi = calendarRef.current.getApi();
      // setTimeout to avoid flushSync warning during render
      setTimeout(() => {
        calendarApi.gotoDate(formattedDate);
        setCurrentDate(formattedDate);
        setSelectedDate(formattedDate);
      }, 0);
    }
  }, [masterDate, setSelectedDate]);

  useEffect(() => {
    if (externalSetSelectedSlots) return;
    const selectedServiceIds = selectedServices.map((s) => s.uuid);
    setSelectedSlots((prev: Slot[]) =>
      prev.filter((slot: Slot) => selectedServiceIds.includes(slot.service_id)),
    );
  }, [selectedServices, setSelectedSlots, externalSetSelectedSlots]);

  const destinationAddress = selectedCurrentListing
    ? `${selectedCurrentListing.address},${selectedCurrentListing.city},${selectedCurrentListing.country}`
    : tempPropertyData
      ? `${tempPropertyData.address},${tempPropertyData.city},${tempPropertyData.country}`
      : "";

  const orderIdParam = Array.isArray(id) ? id[0] : id;

  const AllBookedSlots = useMemo(() => {
    if (externalBookedSlots) {
      return externalBookedSlots;
    }
    return (
      ordersData
        ?.filter((order: Order) => order.uuid !== orderIdParam)
        .map((order: Order) => {
          return (order.slots || []).map((s) => {
            const serviceObj = servicesData.find(
              (srv) =>
                String(srv.id) === String(s.service_id) ||
                srv.uuid === String(s.service_id),
            );
            const vendorObj = vendorsData.find(
              (v) =>
                String((v as any).id) === String(s.vendor_id) ||
                v.uuid === String(s.vendor_id),
            );
            return {
              ...s,
              order_id: order.id,
              order_uuid: order.uuid,
              property_address: order.property_address || "",
              agent_name: order.agent
                ? `${order.agent.first_name} ${order.agent.last_name}`
                : "N/A",
              service_name:
                serviceObj?.name || (s as any).service?.name || "Service",
              vendor_name: vendorObj
                ? `${vendorObj.first_name} ${vendorObj.last_name}`
                : (s as any).vendor
                  ? `${(s as any).vendor.first_name} ${(s as any).vendor.last_name}`
                  : "N/A",
            };
          });
        })
        .flat() || []
    );
  }, [
    ordersData,
    orderIdParam,
    externalBookedSlots,
    servicesData,
    vendorsData,
  ]);

  const computedEvents = useMemo(() => {
    const date = currentDate;
    const filteredVendors = vendorsData.filter(
      (vendor) => vendor.uuid && selectedVendors?.includes(vendor.uuid),
    );

    const selectedSlotsOnCurrentDate = selectedSlots.filter((s: Slot) => {
      const sidMatch =
        s.service_id === service.uuid ||
        String(s.service_id) === String(service.id) ||
        (service.uuid && String(s.service_id) === String(service.uuid));
      return sidMatch && s.date === date;
    });

    if (
      filteredVendors.length === 0 &&
      selectedSlotsOnCurrentDate.length === 0
    ) {
      return { events: [], minTime: "08:00:00", maxTime: "17:00:00" };
    }

    const baseServiceDurationInfo = getServiceDurationForVendor(null);
    const currentServiceDataForSlots = baseServiceDurationInfo.matchedService;
    const isTwilightService =
      currentServiceDataForSlots?.category?.name === "Twilight Photos" ||
      service?.title?.includes("Twilight") ||
      (service as any)?.is_twilight === true;

    const requiredSlotsCountForService =
      filteredVendors.length === 1
        ? getServiceDurationForVendor(filteredVendors[0]).slotsCount
        : filteredVendors.length > 1
          ? Math.max(
              ...filteredVendors.map(
                (v) => getServiceDurationForVendor(v).slotsCount,
              ),
            )
          : baseServiceDurationInfo.slotsCount;

    const { startTime: dayStartTime, endTime: dayEndTime } = getVendorDayBounds(
      date,
      filteredVendors,
      propertyTimezone,
      isTwilightService,
      twilightData,
      selectedSlotsOnCurrentDate,
      scheduleOverride,
      requiredSlotsCountForService,
    );

    const groupSelectedSlotsForEvents = (slotsList: Slots[]): Slots[] => {
      if (!isAgent) return slotsList;

      const currentServiceSelectedSlots = selectedSlotsOnCurrentDate
        .filter(
          (s: Slot) =>
            s.service_id === service.uuid ||
            String(s.service_id) === String(service.id),
        )
        .sort((a, b) => a.start_time.localeCompare(b.start_time));

      if (currentServiceSelectedSlots.length === 0) return slotsList;

      // Group contiguous selected slots by same vendor and continuous times
      const groups: Slot[][] = [];
      let currentGroup: Slot[] = [currentServiceSelectedSlots[0]];

      for (let i = 1; i < currentServiceSelectedSlots.length; i++) {
        const prev = currentGroup[currentGroup.length - 1];
        const curr = currentServiceSelectedSlots[i];
        const prevVendor = prev.vendor?.uuid || prev.vendor_id;
        const currVendor = curr.vendor?.uuid || curr.vendor_id;
        if (prev.end_time === curr.start_time && prevVendor === currVendor) {
          currentGroup.push(curr);
        } else {
          groups.push(currentGroup);
          currentGroup = [curr];
        }
      }
      groups.push(currentGroup);

      // Create grouped event objects
      const groupedEvents: Slots[] = groups.map((grp) => {
        const first = grp[0];
        const last = grp[grp.length - 1];
        const vendorId = first.vendor?.uuid || first.vendor_id;
        const matchedVendor = vendorsData.find((v) => v.uuid === vendorId);
        const vendorName = matchedVendor
          ? `${matchedVendor.first_name} ${matchedVendor.last_name}`
          : "Assigned Vendor";
        const dist = vendorId ? vendorDistances[vendorId] : undefined;

        const startISO = dayjs(`${date}T${first.start_time}`).toISOString();
        const endISO = dayjs(`${date}T${last.end_time}`).toISOString();

        return {
          start: startISO,
          end: endISO,
          title: `${vendorName}\n${service.title}`,
          className: `slot-selected slot-grouped vendor-${vendorId}`,
          extendedProps: {
            isGroupedSelected: true,
            serviceId: service.uuid,
            serviceTitle: service.title,
            vendorId,
            vendorName,
            distance: dist,
            slotsCount: grp.length,
            durationMinutes: grp.length * 15,
            startTime: first.start_time,
            endTime: last.end_time,
            availableVendorIds: [],
          },
        };
      });

      // Filter out individual 15-min selected slots that fall inside any group range
      const nonSelectedSlots = slotsList.filter((slot) => {
        const slotStart = dayjs(slot.start);
        const isInsideGroup = groups.some((grp) => {
          const first = grp[0];
          const last = grp[grp.length - 1];
          const grpStart = dayjs(`${date}T${first.start_time}`);
          const grpEnd = dayjs(`${date}T${last.end_time}`);
          return (
            (slotStart.isSame(grpStart) || slotStart.isAfter(grpStart)) &&
            slotStart.isBefore(grpEnd)
          );
        });
        return !isInsideGroup;
      });

      return [...nonSelectedSlots, ...groupedEvents].sort((a, b) =>
        dayjs(a.start).diff(dayjs(b.start)),
      );
    };

    // When filteredVendors is empty but there are selected slots to display,
    // generate slot grid for day bounds so matchingSelected can find the right
    // time positions and mark them as slot-selected.
    if (filteredVendors.length === 0 && selectedSlotsOnCurrentDate.length > 0) {
      const fullDaySlots = generateAllDaySlots(
        date,
        15,
        dayStartTime,
        dayEndTime,
      );
      const currentServiceData = servicesData.find(
        (s) => s.uuid === service.uuid || String(s.id) === String(service.id),
      );
      const mappedEvents = fullDaySlots.map((slot) => {
        const matchingSelected = selectedSlotsOnCurrentDate.find((s) => {
          const sStart = dayjs(`${s.date} ${s.start_time}`);
          const sEnd = dayjs(`${s.date} ${s.end_time}`);
          const slotStart = dayjs(slot.start);
          const slotEnd = dayjs(slot.end);
          return (
            sStart.isSame(slotStart, "minute") && sEnd.isSame(slotEnd, "minute")
          );
        });
        if (matchingSelected) {
          const vendorId =
            matchingSelected.vendor?.uuid || matchingSelected.vendor_id;
          const matchedVendor = vendorsData.find((v) => v.uuid === vendorId);
          const vendorName = matchedVendor
            ? `${matchedVendor.first_name} ${matchedVendor.last_name}`
            : "Unknown";
          const isTwilightService =
            currentServiceData?.category?.name === "Twilight Photos" ||
            service?.title?.includes("Twilight");
          return {
            ...slot,
            title: `${vendorName}\n${service.title}`,
            className: `slot-selected vendor-${vendorId}`,
            extendedProps: {
              availableVendorIds: [],
              twilightRecommended: isTwilightService,
            },
          };
        }
        return {
          ...slot,
          title: "Unavailable",
          className: "slot-unavailable",
          extendedProps: { availableVendorIds: [] },
        };
      });
      return {
        events: groupSelectedSlotsForEvents(mappedEvents),
        minTime: dayStartTime,
        maxTime: dayEndTime,
      };
    }

    const fullDaySlots = generateAllDaySlots(
      date,
      15,
      dayStartTime,
      dayEndTime,
    );
    const slotVendorsMap = new Map<string, string[]>();
    const freeWorkingVendorsMap = new Map<string, string[]>();
    const bookedVendorsMap = new Map<string, Set<string>>();
    const externalEventVendorsMap = new Map<string, Set<string>>();
    const travelVendorsMap = new Map<string, Set<string>>();
    const breakVendorsMap = new Map<string, Set<string>>();
    const bookingInfoMap = new Map<
      string,
      { booking: any; isFirst: boolean; isLast: boolean }
    >();
    const externalEventInfoMap = new Map<
      string,
      { summary: string; location: string; isFirst: boolean; isLast: boolean }
    >();

    // Collect booked slots, travel buffers, and breaks per vendor
    filteredVendors.forEach((vendor) => {
      const vId = vendor.uuid ?? "";
      if (!vId) return;

      const vendorTimezone = vendor.work_hours?.timezone || "America/Vancouver";
      const targetTimezone = propertyTimezone || "America/Vancouver";
      const convertedWH = vendor.work_hours
        ? convertVendorWorkHoursToPropertyTimezone(
            date,
            vendor.work_hours,
            vendorTimezone,
            targetTimezone,
          )
        : null;
      const convertedBreaks = convertVendorBreaksToPropertyTimezone(
        date,
        vendor.additional_breaks || [],
        vendorTimezone,
        targetTimezone,
      );

      // 1. Mark break slots for this vendor
      fullDaySlots.forEach((slot) => {
        const slotStart = dayjs(slot.start);
        const slotEnd = dayjs(slot.end);
        const slotKey = `${slot.start}_${slot.end}`;

        let inBreak = false;
        if (convertedWH) {
          const dayOfWeek = dayjs(date).format("ddd").toLowerCase();
          const daySchedule = convertedWH.work_days?.find(
            (d) => d.day === dayOfWeek,
          );
          const breakStartStr =
            (daySchedule as any)?.break_start || convertedWH.break_start;
          const breakEndStr =
            (daySchedule as any)?.break_end || convertedWH.break_end;
          if (breakStartStr && breakEndStr) {
            const brkStart = dayjs(`${date}T${breakStartStr}`);
            const brkEnd = dayjs(`${date}T${breakEndStr}`);
            if (brkEnd.isAfter(brkStart)) {
              if (
                (slotStart.isSameOrAfter(brkStart) &&
                  slotStart.isBefore(brkEnd)) ||
                (slotEnd.isAfter(brkStart) && slotEnd.isSameOrBefore(brkEnd))
              ) {
                inBreak = true;
              }
            }
          }
        }

        if (!inBreak) {
          inBreak = (convertedBreaks || []).some((brk) => {
            if (!brk.start_time || !brk.end_time) return false;
            if (!isBreakActiveOnDate(brk, date)) return false;
            const brkStart = dayjs(`${date}T${brk.start_time}`);
            const brkEnd = dayjs(`${date}T${brk.end_time}`);
            return (
              (slotStart.isSameOrAfter(brkStart) &&
                slotStart.isBefore(brkEnd)) ||
              (slotEnd.isAfter(brkStart) && slotEnd.isSameOrBefore(brkEnd))
            );
          });
        }

        if (inBreak) {
          if (!breakVendorsMap.has(slotKey))
            breakVendorsMap.set(slotKey, new Set());
          breakVendorsMap.get(slotKey)!.add(vId);
        }
      });

      // 2. Mark booked slots for this vendor and compute effective booking bounds
      const vendorBookings = (AllBookedSlots || [])
        .filter((s) => {
          const slotVendorUuid =
            s?.vendor?.uuid ||
            (s as any).vendor_uuid ||
            vendorsData.find(
              (v) =>
                v.uuid === s?.vendor_id ||
                String((v as any).id) === String(s?.vendor_id),
            )?.uuid ||
            s?.vendor_id;
          const isSameVendor =
            slotVendorUuid === vId ||
            String(slotVendorUuid) === String(vId) ||
            String(s?.vendor_id) === String(vId) ||
            ((vendor as any).id &&
              String(s?.vendor_id) === String((vendor as any).id));
          return isSameVendor && s?.date === date;
        })
        .map((s) => {
          const parseDateTime = (d: string, t: string) => {
            if (!t) return dayjs(d);
            const cleanT = String(t).trim();
            if (cleanT.includes("T") || cleanT.includes(" ")) {
              return dayjs(cleanT);
            }
            return dayjs(`${d}T${cleanT}`);
          };

          let bStart = parseDateTime(s.date, s.start_time);
          let bEnd = parseDateTime(s.date, s.end_time);

          fullDaySlots.forEach((slot) => {
            const slotStart = dayjs(slot.start);
            const slotEnd = dayjs(slot.end);
            if (
              slotStart.isSameOrAfter(bStart) &&
              slotEnd.isSameOrBefore(bEnd)
            ) {
              const chunkKey = `${date}_${vId}_${slotStart.format("HH:mm:ss")}_${slotEnd.format("HH:mm:ss")}`;
              const chunkKeyAlt = `${date}_${s.vendor_id}_${slotStart.format("HH:mm:ss")}_${slotEnd.format("HH:mm:ss")}`;
              if (
                unbookedSlotsKeys.has(chunkKey) ||
                unbookedSlotsKeys.has(chunkKeyAlt)
              ) {
                if (slotStart.isSame(bStart, "minute")) {
                  bStart = slotEnd;
                } else if (slotEnd.isSame(bEnd, "minute")) {
                  bEnd = slotStart;
                }
              }
            }
          });

          const rawAddr =
            (s as any).property_address ||
            (s as any).order?.property?.address ||
            (s as any).address ||
            "";
          const normalizeStreet = (a: string) =>
            a.split(",")[0].trim().toLowerCase();
          const isSame = !!(
            destinationAddress &&
            rawAddr &&
            normalizeStreet(destinationAddress) === normalizeStreet(rawAddr)
          );

          return {
            rawSlot: s,
            start: bStart,
            end: bEnd,
            address: rawAddr,
            isSameProperty: isSame,
          };
        })
        .filter((b) => b.end.isAfter(b.start))
        .sort((a, b) => a.start.valueOf() - b.start.valueOf());

      vendorBookings.forEach((b) => {
        fullDaySlots.forEach((slot) => {
          const slotStart = dayjs(slot.start);
          const slotEnd = dayjs(slot.end);
          const slotKey = `${slot.start}_${slot.end}`;

          if (
            slotStart.isSameOrAfter(b.start) &&
            slotEnd.isSameOrBefore(b.end)
          ) {
            if (!bookedVendorsMap.has(slotKey))
              bookedVendorsMap.set(slotKey, new Set());
            bookedVendorsMap.get(slotKey)!.add(vId);

            const isFirst = slotStart.isSame(b.start, "minute");
            const isLast = slotEnd.isSame(b.end, "minute");
            bookingInfoMap.set(slotKey, {
              booking: b.rawSlot,
              isFirst,
              isLast,
            });
          }
        });
      });

      // 3. Mark 30-minute travel buffer before & after each internal booking at a different property
      vendorBookings.forEach((b) => {
        // Skip travel buffer if booking is at the exact same property
        if (b.isSameProperty) return;

        // Travel buffer BEFORE booking (transit to the shoot)
        const tBeforeStart = b.start.subtract(30, "minute");
        const tBeforeEnd = b.start;

        fullDaySlots.forEach((slot) => {
          const slotStart = dayjs(slot.start);
          const slotEnd = dayjs(slot.end);
          const slotKey = `${slot.start}_${slot.end}`;

          if (
            slotStart.isSameOrAfter(tBeforeStart) &&
            slotEnd.isSameOrBefore(tBeforeEnd)
          ) {
            const inBreak = breakVendorsMap.get(slotKey)?.has(vId);
            const isBooked = bookedVendorsMap.get(slotKey)?.has(vId);
            if (!inBreak && !isBooked) {
              if (!travelVendorsMap.has(slotKey))
                travelVendorsMap.set(slotKey, new Set());
              travelVendorsMap.get(slotKey)!.add(vId);
            }
          }
        });

        // Travel buffer AFTER booking (transit from the shoot)
        const tAfterStart = b.end;
        const tAfterEnd = b.end.add(30, "minute");

        fullDaySlots.forEach((slot) => {
          const slotStart = dayjs(slot.start);
          const slotEnd = dayjs(slot.end);
          const slotKey = `${slot.start}_${slot.end}`;

          if (
            slotStart.isSameOrAfter(tAfterStart) &&
            slotEnd.isSameOrBefore(tAfterEnd)
          ) {
            const inBreak = breakVendorsMap.get(slotKey)?.has(vId);
            const isBooked = bookedVendorsMap.get(slotKey)?.has(vId);
            if (!inBreak && !isBooked) {
              if (!travelVendorsMap.has(slotKey))
                travelVendorsMap.set(slotKey, new Set());
              travelVendorsMap.get(slotKey)!.add(vId);
            }
          }
        });
      });

      // 4. Mark external Google Calendar events and travel buffers for this vendor
      const vendorExtEvents = (vendor.calendar_events || [])
        .filter((e) => {
          if (!e || e.status === "cancelled") return false;
          const summary = (e.summary || "").trim();
          if (/^Order\s*#\d+/i.test(summary) || /^External:\s*Order\s*#\d+/i.test(summary)) return false;
          const bStart = parseToPropertyTimezone(e.start, targetTimezone);
          return bStart.format("YYYY-MM-DD") === date;
        })
        .map((e) => ({
          start: parseToPropertyTimezone(e.start, targetTimezone),
          end: parseToPropertyTimezone(e.end, targetTimezone),
          summary: e.summary || "External Event",
          location: (e as any).location || "",
        }))
        .filter((e) => e.end.isAfter(e.start));

      vendorExtEvents.forEach((ev) => {
        fullDaySlots.forEach((slot) => {
          const slotStart = dayjs(slot.start);
          const slotEnd = dayjs(slot.end);
          const slotKey = `${slot.start}_${slot.end}`;

          if (
            slotStart.isSameOrAfter(ev.start) &&
            slotEnd.isSameOrBefore(ev.end)
          ) {
            if (!externalEventVendorsMap.has(slotKey))
              externalEventVendorsMap.set(slotKey, new Set());
            externalEventVendorsMap.get(slotKey)!.add(vId);

            const isFirst = slotStart.isSame(ev.start, "minute");
            const isLast = slotEnd.isSame(ev.end, "minute");
            externalEventInfoMap.set(slotKey, {
              summary: ev.summary,
              location: ev.location,
              isFirst,
              isLast,
            });
          }
        });

        // Add 30-minute travel buffer before & after external appointment if travel is required
        if (false as boolean) { // No travel buffer for external appointments
          // Travel buffer before external appointment
          const tBeforeStart = ev.start.subtract(30, "minute");
          const tBeforeEnd = ev.start;
          fullDaySlots.forEach((slot) => {
            const slotStart = dayjs(slot.start);
            const slotEnd = dayjs(slot.end);
            const slotKey = `${slot.start}_${slot.end}`;

            if (slotStart.isSameOrAfter(tBeforeStart) && slotEnd.isSameOrBefore(tBeforeEnd)) {
              const inBreak = breakVendorsMap.get(slotKey)?.has(vId);
              if (!inBreak) {
                if (!travelVendorsMap.has(slotKey))
                  travelVendorsMap.set(slotKey, new Set());
                travelVendorsMap.get(slotKey)!.add(vId);
              }
            }
          });

          // Travel buffer after external appointment
          const tStart = ev.end;
          const tEnd = ev.end.add(30, "minute");
          fullDaySlots.forEach((slot) => {
            const slotStart = dayjs(slot.start);
            const slotEnd = dayjs(slot.end);
            const slotKey = `${slot.start}_${slot.end}`;

            if (slotStart.isSameOrAfter(tStart) && slotEnd.isSameOrBefore(tEnd)) {
              const inBreak = breakVendorsMap.get(slotKey)?.has(vId);
              if (!inBreak) {
                if (!travelVendorsMap.has(slotKey))
                  travelVendorsMap.set(slotKey, new Set());
                travelVendorsMap.get(slotKey)!.add(vId);
              }
            }
          });
        }
      });
    });

    const otherServiceSlots = selectedSlots.filter(
      (s: Slot) => s.service_id !== service.uuid && s.date === date,
    );

    const isFloorPlan = isFloorPlanService(
      service.title,
      service.uuid,
      service.id,
      servicesData,
    );
    const isMatterport = isMatterportService(
      service.title,
      service.uuid,
      service.id,
      servicesData,
    );
    const isSpecialService = isFloorPlan || isMatterport;

    const allowBookingThroughLunch =
      userType === "admin" &&
      (portalSettings?.allow_booking_through_lunch ?? false);

    filteredVendors.forEach((vendor) => {
      const vendorId = vendor.uuid ?? "";
      if (!vendorId) return;

      const { slotsCount: vendorRequiredSlotsCount } =
        getServiceDurationForVendor(vendor);

      const vendorHasNextBookingFlag = isNextBookingSlotOnlyEnabled(vendor);
      const shouldEnforceForVendor = isSpecialService
        ? vendorHasNextBookingFlag
        : true;

      const useFullDay =
        scheduleOverride === 1 &&
        !(isSpecialService && vendorHasNextBookingFlag);

      if (useFullDay) {
        const fullDayWorkHours: WorkHours = {
          start_time: "00:00:00",
          end_time: "23:59:59",
          timezone: propertyTimezone || "America/Vancouver",
          work_days: [
            {
              day: dayjs(currentDate).format("ddd").toLowerCase(),
              start_time: "00:00:00",
              end_time: "23:59:59",
              is_off: 0,
              is_twilight: 0,
            },
          ],
        };

        const { startSlots, travelSlotsSet: vendorTravelSlots, freeWorkingSlotsSet, bookableSlotsSet } =
          getVendorValidStartSlots(
            vendor,
            currentDate,
            fullDayWorkHours,
            AllBookedSlots,
            otherServiceSlots,
            vendor.additional_breaks || [],
            vendor.calendar_events || [],
            vendorRequiredSlotsCount,
            allowBookingThroughLunch,
            shouldEnforceForVendor,
            service.uuid,
            selectedSlots,
            15,
            isTwilightService,
            currentServiceDataForSlots?.is_travel_required !== false,
            destinationAddress,
          );

        const effectiveFreeSlots =
          userType === "admin"
            ? freeWorkingSlotsSet
            : (bookableSlotsSet ?? freeWorkingSlotsSet);

        effectiveFreeSlots?.forEach((startISO) => {
          if (!freeWorkingVendorsMap.has(startISO))
            freeWorkingVendorsMap.set(startISO, []);
          freeWorkingVendorsMap.get(startISO)!.push(vendorId);
        });

        vendorTravelSlots?.forEach((key) => {
          if (!travelVendorsMap.has(key)) travelVendorsMap.set(key, new Set());
          travelVendorsMap.get(key)!.add(vendorId);
        });

        startSlots.forEach((slot) => {
          const key = `${slot.start}_${slot.end}`;
          if (!slotVendorsMap.has(key)) slotVendorsMap.set(key, []);
          slotVendorsMap.get(key)!.push(vendorId);
        });
      } else {
        if (!vendor.work_hours) return;

        const vendorTimezone =
          vendor.work_hours.timezone || "America/Vancouver";
        const targetTimezone = propertyTimezone || "America/Vancouver";

        const convertedWorkHours = convertVendorWorkHoursToPropertyTimezone(
          currentDate,
          vendor.work_hours,
          vendorTimezone,
          targetTimezone,
        );
        const convertedBreaks = convertVendorBreaksToPropertyTimezone(
          currentDate,
          vendor.additional_breaks || [],
          vendorTimezone,
          targetTimezone,
        );

        const { startSlots, travelSlotsSet: vendorTravelSlots, freeWorkingSlotsSet, bookableSlotsSet } =
          getVendorValidStartSlots(
            vendor,
            currentDate,
            convertedWorkHours,
            AllBookedSlots,
            otherServiceSlots,
            convertedBreaks,
            vendor.calendar_events || [],
            vendorRequiredSlotsCount,
            allowBookingThroughLunch,
            shouldEnforceForVendor,
            service.uuid,
            selectedSlots,
            15,
            isTwilightService,
            currentServiceDataForSlots?.is_travel_required !== false,
            destinationAddress,
          );

        const effectiveFreeSlots =
          userType === "admin"
            ? freeWorkingSlotsSet
            : (bookableSlotsSet ?? freeWorkingSlotsSet);

        effectiveFreeSlots?.forEach((startISO) => {
          if (!freeWorkingVendorsMap.has(startISO))
            freeWorkingVendorsMap.set(startISO, []);
          freeWorkingVendorsMap.get(startISO)!.push(vendorId);
        });

        vendorTravelSlots?.forEach((key) => {
          if (!travelVendorsMap.has(key)) travelVendorsMap.set(key, new Set());
          travelVendorsMap.get(key)!.add(vendorId);
        });

        startSlots.forEach((slot) => {
          const key = `${slot.start}_${slot.end}`;
          if (!slotVendorsMap.has(key)) slotVendorsMap.set(key, []);
          slotVendorsMap.get(key)!.push(vendorId);
        });
      }
    });

    // --- Twilight Window Calculation with Symmetrical Overflow Distribution ---
    let twilightWindowStart: dayjs.Dayjs | null = null;
    let twilightWindowEnd: dayjs.Dayjs | null = null;
    let expandedWindowStart: dayjs.Dayjs | null = null;
    let expandedWindowEnd: dayjs.Dayjs | null = null;

    const currentServiceDataForTwilight = servicesData.find(
      (s) => s.uuid === service.uuid || String(s.id) === String(service.id),
    );
    const isTwilightServiceForCalc =
      currentServiceDataForTwilight?.category?.name === "Twilight Photos" ||
      service?.title?.includes("Twilight") ||
      (service as any)?.is_twilight === true;

    if (isTwilightServiceForCalc && twilightData?.sunset) {
      if (
        (twilightData as any).window_start &&
        (twilightData as any).window_end
      ) {
        twilightWindowStart = dayjs(
          `${date}T${(twilightData as any).window_start}`,
        );
        twilightWindowEnd = dayjs(
          `${date}T${(twilightData as any).window_end}`,
        );
      } else {
        const targetTimezone = propertyTimezone || "America/Vancouver";
        const sunsetLocalTimeStr = convertUTCToTimezone(
          twilightData.sunset,
          targetTimezone,
        );
        const twilightTime = dayjs(`${date}T${sunsetLocalTimeStr}`);
        twilightWindowStart = twilightTime.subtract(45, "minute");
        twilightWindowEnd = twilightTime.add(15, "minute");
      }

      const windowMinutes = twilightWindowEnd.diff(
        twilightWindowStart,
        "minute",
      );
      const windowSlots = Math.max(1, Math.round(windowMinutes / 15));
      const overflowSlots = Math.max(
        0,
        requiredSlotsCountForService - windowSlots,
      );

      if (overflowSlots > 0) {
        const extraEnd = Math.floor(overflowSlots / 2);
        const extraStart = overflowSlots - extraEnd; // odd -> extra slot goes to start
        expandedWindowStart = twilightWindowStart.subtract(
          extraStart * 15,
          "minute",
        );
        expandedWindowEnd = twilightWindowEnd.add(extraEnd * 15, "minute");
      } else {
        expandedWindowStart = twilightWindowStart;
        expandedWindowEnd = twilightWindowEnd;
      }
    }

    let availableSlotsCount = 0;
    const finalSlots = fullDaySlots.map((slot) => {
      const key = `${slot.start}_${slot.end}`;
      const availableVendorIds = slotVendorsMap.get(key) || [];

      let isTwilightRestricted = false;
      const currentServiceData = servicesData.find(
        (s) => s.uuid === service.uuid || String(s.id) === String(service.id),
      );
      const isTwilightServiceForSlot =
        currentServiceData?.category?.name === "Twilight Photos" ||
        service?.title?.includes("Twilight") ||
        (service as any)?.is_twilight === true;

      if (
        isTwilightServiceForSlot &&
        expandedWindowStart &&
        expandedWindowEnd
      ) {
        const slotStartTime = dayjs(slot.start);
        if (
          slotStartTime.isBefore(expandedWindowStart) ||
          slotStartTime.isAfter(expandedWindowEnd)
        ) {
          isTwilightRestricted = true;
        }
      }

      const matchingSelected = selectedSlots.find((s) => {
        const sidMatch =
          s.service_id === service.uuid ||
          String(s.service_id) === String(service.id);
        const dateMatch = s.date === date;
        const sStart = dayjs(`${s.date} ${s.start_time}`);
        const sEnd = dayjs(`${s.date} ${s.end_time}`);
        const slotStart = dayjs(slot.start);
        const slotEnd = dayjs(slot.end);
        return (
          sidMatch &&
          dateMatch &&
          sStart.isSame(slotStart, "minute") &&
          sEnd.isSame(slotEnd, "minute")
        );
      });

      if (matchingSelected) {
        const vendorId =
          matchingSelected.vendor?.uuid || matchingSelected.vendor_id;
        const matchedVendor = vendorsData.find((v) => v.uuid === vendorId);
        const vendorName = matchedVendor
          ? `${matchedVendor.first_name} ${matchedVendor.last_name}`
          : "Unknown";
        const isTwilightService =
          currentServiceData?.category?.name === "Twilight Photos" ||
          service?.title?.includes("Twilight");
        let isRecommended = false;
        if (isTwilightService || recommendTimeMap[serviceKey] === 1) {
          isRecommended =
            availableVendorIds.length > 0 && !isTwilightRestricted;
        }
        return {
          ...slot,
          title: `${vendorName}\n${service.title}`,
          className: `slot-selected vendor-${vendorId}${isRecommended ? " slot-recommended" : ""}`,
          extendedProps: {
            availableVendorIds: [],
            twilightRecommended: Boolean(isTwilightService && isRecommended),
          },
        };
      }

      // 1. Common Booked Slot check (ALL selected vendors are booked for this slot)
      const bookedCount = bookedVendorsMap.get(key)?.size || 0;
      const isCommonBooked =
        filteredVendors.length > 0 && bookedCount === filteredVendors.length;
      if (isCommonBooked) {
        const info = bookingInfoMap.get(key);
        return {
          ...slot,
          title: "Booked",
          className: "slot-booked",
          extendedProps: {
            availableVendorIds: [],
            booking: info?.booking,
            isFirstOfGroup: info?.isFirst || false,
            isLastOfGroup: info?.isLast || false,
          },
        };
      }

      // 1b. External Event Slot check (vendors are blocked by an external Google Calendar appointment)
      const externalCount = externalEventVendorsMap.get(key)?.size || 0;
      const isExternalBlocked =
        filteredVendors.length > 0 &&
        availableVendorIds.length === 0 &&
        (externalCount === filteredVendors.length ||
          (bookedCount + externalCount >= filteredVendors.length && externalCount > 0));
      if (isExternalBlocked) {
        const info = externalEventInfoMap.get(key);
        const isAdmin = userType === "admin";
        return {
          ...slot,
          title: isAdmin ? (info?.summary || "External Event") : "Booked",
          className: isAdmin ? "slot-external-event" : "slot-booked",
          extendedProps: {
            availableVendorIds: [],
            isExternalEvent: true,
            summary: info?.summary || "External Event",
            location: info?.location || "",
            isFirstOfGroup: info?.isFirst || false,
            isLastOfGroup: info?.isLast || false,
          },
        };
      }

      // 2. Vendor Break Slot check (vendor(s) on break during this slot, when no vendor is available for service start)
      const breakCount = breakVendorsMap.get(key)?.size || 0;
      if (breakCount > 0 && availableVendorIds.length === 0) {
        return {
          ...slot,
          title: userType === "admin" ? "Vendor Break" : "Booked",
          className: userType === "admin" ? "slot-vendor-break" : "slot-booked",
          extendedProps: { availableVendorIds: [] },
        };
      }

      // 3. Travel Adjustment Slot check (vendor(s) in transit to/from a booking at a different property)
      const travelCount = travelVendorsMap.get(key)?.size || 0;
      if (travelCount > 0 && availableVendorIds.length === 0) {
        if (userType === "admin") {
          return {
            ...slot,
            title: "Travel Adjustment",
            className: "slot-travel-adjustment",
            extendedProps: { availableVendorIds: [] },
          };
        } else {
          return {
            ...slot,
            title: "Booked",
            className: "slot-booked",
            extendedProps: { availableVendorIds: [] },
          };
        }
      }

      // 4. Available Slots check (either valid start slot or free working slot within vendor hours)
      const isAvailableStart = availableVendorIds.length > 0 && !isTwilightRestricted;
      const freeWorkingVendorIds = freeWorkingVendorsMap.get(slot.start) || [];
      const isFreeWorking = freeWorkingVendorIds.length > 0 && !isTwilightRestricted;

      if (isAvailableStart || isFreeWorking) {
        const effectiveVendorIds = isAvailableStart ? availableVendorIds : freeWorkingVendorIds;
        let isRecommended = false;
        const isTwilightService =
          currentServiceData?.category?.name === "Twilight Photos" ||
          service?.title?.includes("Twilight");

        let maxRecommended = 1;
        if (isTwilightService) {
          const firstRecommendedVendor =
            effectiveVendorIds.length > 0
              ? vendorsData.find((v) => v.uuid === effectiveVendorIds[0])
              : undefined;
          maxRecommended = getServiceDurationForVendor(
            firstRecommendedVendor,
          ).slotsCount;
        }

        if (
          isAvailableStart &&
          availableSlotsCount < maxRecommended &&
          (recommendTimeMap[serviceKey] === 1 || isTwilightService)
        ) {
          isRecommended = true;
          availableSlotsCount++;
        }

        if (isRecommended) {
          return {
            ...slot,
            title: "Recommended",
            className: "slot-available slot-recommended",
            extendedProps: {
              availableVendorIds: effectiveVendorIds,
              twilightRecommended: isTwilightService,
              isShortDuration: false,
            },
          };
        }

        return {
          ...slot,
          title: "",
          className: "slot-available",
          extendedProps: {
            availableVendorIds: effectiveVendorIds,
            isShortDuration: !isAvailableStart,
          },
        };
      }

      // 5. Fallback: Unavailable (weekends, off-days, outside working hours, or insufficient duration)
      return {
        ...slot,
        title: "Unavailable",
        className: "slot-unavailable",
        extendedProps: { availableVendorIds: [] },
      };
    });

    const isAdmin = userType === "admin";
    let finalMinTime = dayStartTime;
    let finalMaxTime = dayEndTime;

    if (!isAdmin) {
      const activeIndices = finalSlots
        .map((s, idx) => ({
          idx,
          isRelevant:
            s.className?.includes("slot-available") ||
            s.className?.includes("slot-selected") ||
            s.className?.includes("slot-recommended"),
        }))
        .filter((item) => item.isRelevant);

      if (activeIndices.length > 0) {
        const firstIdx = activeIndices[0].idx;
        const lastIdx = activeIndices[activeIndices.length - 1].idx;

        finalMinTime = dayjs(finalSlots[firstIdx].start).format("HH:mm:ss");
        finalMaxTime = dayjs(finalSlots[lastIdx].end).format("HH:mm:ss");
      }
    }

    return {
      events: groupSelectedSlotsForEvents(finalSlots),
      minTime: finalMinTime,
      maxTime: finalMaxTime,
    };
  }, [
    vendorsData,
    currentDate,
    selectedVendors,
    selectedSlots,
    service,
    AllBookedSlots,
    propertyTimezone,
    recommendTimeMap,
    serviceKey,
    scheduleOverride,
    twilightData,
    servicesData,
    portalSettings?.allow_booking_through_lunch,
    destinationAddress,
    unbookedSlotsKeys,
    userType,
    isAgent,
    vendorDistances,
    getServiceDurationForVendor,
  ]);

  // Sync computedEvents to state only when they actually change (reference-stable write)
  useEffect(() => {
    setEvents(computedEvents.events);
    if (computedEvents.minTime) setSlotMinTime(computedEvents.minTime);
    if (computedEvents.maxTime) setSlotMaxTime(computedEvents.maxTime);
  }, [computedEvents]);

  useEffect(() => {
    async function loadTwilight() {
      if (!selectedCurrentListing && !tempPropertyData) return;
      const address = selectedCurrentListing
        ? `${selectedCurrentListing.address}, ${selectedCurrentListing.city}, ${selectedCurrentListing.country}`
        : `${tempPropertyData?.address}, ${tempPropertyData?.city}, ${tempPropertyData?.country}`;
      const result = await fetchTwilightTime(address, currentDate);
      if (result) setTwilightData(result);
    }

    if (
      externalTwilightData !== undefined &&
      masterDate &&
      dayjs(currentDate).format("YYYY-MM-DD") ===
        dayjs(masterDate).format("YYYY-MM-DD")
    ) {
      setTwilightData(externalTwilightData);
      return;
    }

    loadTwilight();
  }, [
    selectedCurrentListing,
    tempPropertyData,
    currentDate,
    externalTwilightData,
    masterDate,
  ]);

  useEffect(() => {
    if (!containerRef.current || events.length === 0) return;

    if (!hasScrolledToFirstSlot.current) {
      setTimeout(() => {
        if (!containerRef.current) return;

        // Try to find the element in the DOM
        // Priority: Selected > Recommended > Available
        let targetEl = containerRef.current.querySelector(".slot-selected");

        if (!targetEl) {
          targetEl = containerRef.current.querySelector(".slot-recommended");
        }

        if (!targetEl) {
          targetEl = containerRef.current.querySelector(".slot-available");
        }

        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
          hasScrolledToFirstSlot.current = true;
        }
      }, 300);
    }
  }, [events]);

  const isDateAvailable = useCallback(
    (targetDate: string): boolean => {
      const activeVendors = vendorsData.filter(
        (v) => v.uuid && selectedVendors?.includes(v.uuid),
      );
      if (activeVendors.length === 0) return false;

      const currentServiceForCheck = getServiceDurationForVendor(null).matchedService;

      const isFloorPlan = isFloorPlanService(
        service.title,
        service.uuid,
        service.id,
        servicesData,
      );
      const isMatterport = isMatterportService(
        service.title,
        service.uuid,
        service.id,
        servicesData,
      );
      const isSpecialService = isFloorPlan || isMatterport;
      const allowLunch =
        userType === "admin" &&
        (portalSettings?.allow_booking_through_lunch ?? false);

      const otherServiceSlots = selectedSlots.filter(
        (s: Slot) => s.service_id !== service.uuid && s.date === targetDate,
      );

      for (const vendor of activeVendors) {
        const { slotsCount: requiredSlotsCount } =
          getServiceDurationForVendor(vendor);
        const vendorHasNextBookingFlag = isNextBookingSlotOnlyEnabled(vendor);
        const shouldEnforce = isSpecialService
          ? vendorHasNextBookingFlag
          : true;
        const useFullDay =
          scheduleOverride === 1 &&
          !(isSpecialService && vendorHasNextBookingFlag);

        let validResult: ValidStartSlotResult;
        if (useFullDay) {
          const fullDayWorkHours: WorkHours = {
            start_time: "00:00:00",
            end_time: "23:59:59",
            timezone: propertyTimezone || "America/Vancouver",
            work_days: [
              {
                day: dayjs(targetDate).format("ddd").toLowerCase(),
                start_time: "00:00:00",
                end_time: "23:59:59",
                is_off: 0,
                is_twilight: 0,
              },
            ],
          };
          validResult = getVendorValidStartSlots(
            vendor,
            targetDate,
            fullDayWorkHours,
            AllBookedSlots,
            otherServiceSlots,
            vendor.additional_breaks || [],
            vendor.calendar_events || [],
            requiredSlotsCount,
            allowLunch,
            shouldEnforce,
            service.uuid,
            selectedSlots,
            15,
            isTwilightService,
            currentServiceForCheck?.is_travel_required !== false,
            destinationAddress,
          );
        } else {
          if (!vendor.work_hours) continue;
          const vendorTimezone =
            vendor.work_hours.timezone || "America/Vancouver";
          const targetTimezone = propertyTimezone || "America/Vancouver";
          const convertedWorkHours = convertVendorWorkHoursToPropertyTimezone(
            targetDate,
            vendor.work_hours,
            vendorTimezone,
            targetTimezone,
          );
          const convertedBreaks = convertVendorBreaksToPropertyTimezone(
            targetDate,
            vendor.additional_breaks || [],
            vendorTimezone,
            targetTimezone,
          );
          validResult = getVendorValidStartSlots(
            vendor,
            targetDate,
            convertedWorkHours,
            AllBookedSlots,
            otherServiceSlots,
            convertedBreaks,
            vendor.calendar_events || [],
            requiredSlotsCount,
            allowLunch,
            shouldEnforce,
            service.uuid,
            selectedSlots,
            15,
            isTwilightService,
            currentServiceForCheck?.is_travel_required !== false,
            destinationAddress,
          );
        }

        if (validResult.startSlots.length > 0) {
          return true;
        }
      }
      return false;
    },
    [
      vendorsData,
      selectedVendors,
      servicesData,
      service,
      portalSettings?.allow_booking_through_lunch,
      userType,
      selectedSlots,
      scheduleOverride,
      propertyTimezone,
      AllBookedSlots,
      isTwilightService,
      destinationAddress,
      getServiceDurationForVendor,
    ],
  );

  const handleNextDay = useCallback(() => {
    let nextDate = dayjs(currentDate).add(1, "day");
    for (let i = 0; i < 30; i++) {
      const dateStr = nextDate.format("YYYY-MM-DD");
      if (isDateAvailable(dateStr)) {
        break;
      }
      nextDate = nextDate.add(1, "day");
    }

    const targetDateStr = nextDate.format("YYYY-MM-DD");
    lastMasterDateStr.current = targetDateStr;
    setCurrentDate(targetDateStr);
    setSelectedDate(targetDateStr);
    if (calendarRef.current) {
      calendarRef.current.getApi().gotoDate(targetDateStr);
    }
  }, [currentDate, isDateAvailable, setSelectedDate]);

  const handlePrevDay = useCallback(() => {
    const prevDate = dayjs(currentDate).subtract(1, "day");
    if (minDate && prevDate.isBefore(dayjs(minDate).startOf("day"))) {
      return;
    }
    const targetDateStr = prevDate.format("YYYY-MM-DD");
    lastMasterDateStr.current = targetDateStr;
    setCurrentDate(targetDateStr);
    setSelectedDate(targetDateStr);
    if (calendarRef.current) {
      calendarRef.current.getApi().gotoDate(targetDateStr);
    }
  }, [currentDate, minDate, setSelectedDate]);

  // Initial jump on mount if the starting date has no available slots
  useEffect(() => {
    if (existingSlot) return;
    if (hasJumpedToInitialDate.current) return;
    if (!calendarRef.current) return;
    if (isCalculating || vendorsData.length === 0 || selectedVendors.length === 0) return;

    if (!isDateAvailable(currentDate)) {
      let nextDate = dayjs(currentDate).add(1, "day");
      for (let i = 0; i < 30; i++) {
        const dateStr = nextDate.format("YYYY-MM-DD");
        if (isDateAvailable(dateStr)) {
          lastMasterDateStr.current = dateStr;
          setCurrentDate(dateStr);
          setSelectedDate(dateStr);
          calendarRef.current.getApi().gotoDate(dateStr);
          break;
        }
        nextDate = nextDate.add(1, "day");
      }
    }
    hasJumpedToInitialDate.current = true;
  }, [existingSlot, isDateAvailable, currentDate, setSelectedDate, isCalculating, vendorsData.length, selectedVendors.length]);

  const vendorsKey = JSON.stringify(selectedVendors);
  const recommendVal = recommendTimeMap?.[serviceKey];
  useEffect(() => {
    hasScrolledToFirstSlot.current = false;
  }, [vendorsKey, recommendVal]); // intentionally exclude currentDate

  useEffect(() => {
    hasScrolledToFirstSlot.current = false;
  }, [currentDate]);

  // ── Helper to get matching eligible vendors and their valid proposed slots for a clicked start ISO ──
  const getMatchingVendorsForClick = useCallback(
    (startISO: string, targetDate: string = currentDate) => {
      const candidates: {
        vendor: VendorData;
        proposedSlots: { start: string; end: string }[];
        requiredDuration: number;
      }[] = [];

      const currentServiceClick = getServiceDurationForVendor(null).matchedService;

      const isFloorPlanClick = isFloorPlanService(
        service.title,
        service.uuid,
        service.id,
        servicesData,
      );
      const isMatterportClick = isMatterportService(
        service.title,
        service.uuid,
        service.id,
        servicesData,
      );
      const isSpecialServiceClick = isFloorPlanClick || isMatterportClick;
      const allowBookingThroughLunch =
        userType === "admin" &&
        (portalSettings?.allow_booking_through_lunch ?? false);

      vendorsData.forEach((vendor) => {
        if (!vendor.uuid || !selectedVendors.includes(vendor.uuid)) return;

        const { duration: vendorDuration, slotsCount: vendorSlotsCount } =
          getServiceDurationForVendor(vendor);

        const vendorHasNextBookingFlag = isNextBookingSlotOnlyEnabled(vendor);
        const shouldEnforceForVendor = isSpecialServiceClick
          ? vendorHasNextBookingFlag
          : true;
        const useFullDayClick =
          scheduleOverride === 1 &&
          !(isSpecialServiceClick && vendorHasNextBookingFlag);

        const otherSlotsForDate = selectedSlots.filter(
          (s: Slot) =>
            s.service_id !== service.uuid &&
            String(s.service_id) !== String(service.id) &&
            s.date === targetDate,
        );
        const selectedSlotsWithoutCurrentService = selectedSlots.filter(
          (s: Slot) =>
            s.service_id !== service.uuid &&
            String(s.service_id) !== String(service.id),
        );

        let validResult: ValidStartSlotResult;
        if (useFullDayClick) {
          const fullDayWorkHours: WorkHours = {
            start_time: "00:00:00",
            end_time: "23:59:59",
            timezone: propertyTimezone || "America/Vancouver",
            work_days: [
              {
                day: dayjs(targetDate).format("ddd").toLowerCase(),
                start_time: "00:00:00",
                end_time: "23:59:59",
                is_off: 0,
                is_twilight: 0,
              },
            ],
          };
          const isTwilightSvc =
            currentServiceClick?.category?.name === "Twilight Photos" ||
            service?.title?.includes("Twilight") ||
            (service as any)?.is_twilight === true;
          validResult = getVendorValidStartSlots(
            vendor,
            targetDate,
            fullDayWorkHours,
            AllBookedSlots,
            otherSlotsForDate,
            vendor.additional_breaks || [],
            vendor.calendar_events || [],
            vendorSlotsCount,
            allowBookingThroughLunch,
            shouldEnforceForVendor,
            service.uuid,
            selectedSlotsWithoutCurrentService,
            15,
            isTwilightSvc,
            currentServiceClick?.is_travel_required !== false,
            destinationAddress,
          );
        } else {
          if (!vendor.work_hours) return;
          const vendorTimezone =
            vendor.work_hours.timezone || "America/Vancouver";
          const targetTimezone = propertyTimezone || "America/Vancouver";
          const convertedWorkHours = convertVendorWorkHoursToPropertyTimezone(
            targetDate,
            vendor.work_hours,
            vendorTimezone,
            targetTimezone,
          );
          const convertedBreaks = convertVendorBreaksToPropertyTimezone(
            targetDate,
            vendor.additional_breaks || [],
            vendorTimezone,
            targetTimezone,
          );
          const isTwilightSvc =
            currentServiceClick?.category?.name === "Twilight Photos" ||
            service?.title?.includes("Twilight") ||
            (service as any)?.is_twilight === true;
          validResult = getVendorValidStartSlots(
            vendor,
            targetDate,
            convertedWorkHours,
            AllBookedSlots,
            otherSlotsForDate,
            convertedBreaks,
            vendor.calendar_events || [],
            vendorSlotsCount,
            allowBookingThroughLunch,
            shouldEnforceForVendor,
            service.uuid,
            selectedSlotsWithoutCurrentService,
            15,
            isTwilightSvc,
            currentServiceClick?.is_travel_required !== false,
            destinationAddress,
          );
        }

        if (validResult.proposedSlotsMap.has(startISO)) {
          candidates.push({
            vendor,
            proposedSlots: validResult.proposedSlotsMap.get(startISO)!,
            requiredDuration: vendorDuration,
          });
        }
      });

      return candidates;
    },
    [
      servicesData,
      service,
      portalSettings?.allow_booking_through_lunch,
      userType,
      vendorsData,
      selectedVendors,
      scheduleOverride,
      selectedSlots,
      currentDate,
      propertyTimezone,
      AllBookedSlots,
      destinationAddress,
      getServiceDurationForVendor,
    ],
  );

  // ── Hover preview computation ──────────────────────────────────────────────
  // Determines which slots to highlight and whether the preview is valid
  // (i.e., enough consecutive available slots exist for the full service duration).
  const hoverPreviewSlots = useMemo(() => {
    if (!hoveredSlotStart) return { slots: [] as string[], isValid: false };

    const currentServiceSlotsForHover = selectedSlots.filter(
      (slot: Slot) =>
        slot.service_id === service.uuid ||
        String(slot.service_id) === String(service.id),
    );
    const currentAssignedVendorIdForHover =
      currentServiceSlotsForHover.length > 0
        ? currentServiceSlotsForHover[0].vendor?.uuid ||
          currentServiceSlotsForHover[0].vendor_id
        : selectedVendors.length === 1
          ? selectedVendors[0]
          : null;
    const hoverVendor = currentAssignedVendorIdForHover
      ? vendorsData.find((v) => v.uuid === currentAssignedVendorIdForHover)
      : undefined;
    const {
      slotsCount: requiredSlotsForHover,
    } = getServiceDurationForVendor(hoverVendor);

    // Account for already-selected slots so the preview only shows remaining needed
    const alreadySelectedCount = selectedSlots.filter(
      (s: Slot) => s.service_id === service.uuid,
    ).length;
    const remainingNeeded = Math.max(
      1,
      requiredSlotsForHover - alreadySelectedCount,
    );

    const hoveredEvent = events.find((e) => e.start === hoveredSlotStart);
    if (!hoveredEvent || !hoveredEvent.className?.includes("slot-available")) {
      return { slots: [] as string[], isValid: false };
    }

    const allowBookingThroughLunch =
      userType === "admin" &&
      (portalSettings?.allow_booking_through_lunch ?? false);

    if (userType === "admin" && allowBookingThroughLunch) {
      const currentAssignedVendorId =
        currentServiceSlotsForHover.length > 0
          ? currentServiceSlotsForHover[0].vendor?.uuid ||
            currentServiceSlotsForHover[0].vendor_id
          : null;

      const targetVendor = currentAssignedVendorId
        ? vendorsData.find((v) => v.uuid === currentAssignedVendorId)
        : vendorsData.find((v) => selectedVendors.includes(v.uuid ?? "")) ||
          vendorsData[0];

      if (targetVendor) {
        const targetVendorDuration =
          getServiceDurationForVendor(targetVendor).duration;
        const breakEval = getAdminBreakSpannedSlots(
          targetVendor,
          currentDate,
          hoveredSlotStart,
          targetVendorDuration,
          events,
          propertyTimezone,
        );

        if (breakEval && breakEval.hasBreak) {
          return {
            slots: breakEval.proposedSlots.map((s) => s.start),
            isValid: !breakEval.isShorterDuration,
          };
        }
      }
    }

    if (alreadySelectedCount === 0 || isAgent) {
      const matching = getMatchingVendorsForClick(
        hoveredSlotStart,
        currentDate,
      );
      if (matching.length > 0 && matching[0].proposedSlots.length > 0) {
        const availableMins = matching[0].proposedSlots.length * 15;
        return {
          slots: matching[0].proposedSlots.map((s) => s.start),
          isValid: availableMins >= matching[0].requiredDuration,
        };
      }
    }

    const preview: string[] = [];
    for (let i = 0; i < remainingNeeded; i++) {
      const slotStart = dayjs(hoveredSlotStart)
        .add(i * 15, "minute")
        .toISOString();
      const candidate = events.find((e) => e.start === slotStart);
      if (!candidate || !candidate.className?.includes("slot-available")) break;
      preview.push(slotStart);
    }

    return {
      slots: preview,
      isValid: preview.length >= remainingNeeded,
    };
  }, [
    hoveredSlotStart,
    events,
    service.uuid,
    service.id,
    selectedSlots,
    getMatchingVendorsForClick,
    currentDate,
    isAgent,
    userType,
    vendorsData,
    selectedVendors,
    propertyTimezone,
    portalSettings?.allow_booking_through_lunch,
    getServiceDurationForVendor,
  ]);

  const prevDateRef = React.useRef<string>(currentDate);
  const isFirstRender = React.useRef(true);

  const vendorsString = JSON.stringify(selectedVendors);
  const prevVendorsString = React.useRef(vendorsString);

  useEffect(() => {
    if (id) return;

    // Skip on first render to prevent clearing slots on component mount/remount
    if (isFirstRender.current) {
      console.log("OneDayCalendar: First render, skipping slot clear");
      isFirstRender.current = false;
      prevVendorsString.current = vendorsString;
      prevDateRef.current = currentDate;
      return;
    }

    const vendorsChanged = prevVendorsString.current !== vendorsString;
    const dateChanged = prevDateRef.current !== currentDate;

    if (vendorsChanged || dateChanged) {
      // We do NOT clear slots anymore based on user feedback.
      // Slots should persist even if view date or vendors list changes (e.g. via filter).
      // User must explicitly remove them.

      console.log(
        "OneDayCalendar: Date or Vendors changed, preserving slots.",
        {
          vendorsChanged,
          dateChanged,
          prevVendors: prevVendorsString.current,
          newVendors: vendorsString,
          prevDate: prevDateRef.current,
          newDate: currentDate,
        },
      );
      // REMOVED CLEARING LOGIC
      // setSelectedSlots((prev: Slot[]) =>
      //    prev.filter((slot: Slot) => slot.service_id !== service.uuid)
      // );

      prevVendorsString.current = vendorsString;
      prevDateRef.current = currentDate;
    }
  }, [vendorsString, currentDate, id, setSelectedSlots, service.uuid]);

  function geocodeAddress(address: string): Promise<string> {
    if (
      typeof window === "undefined" ||
      !window.google ||
      !window.google.maps
    ) {
      return Promise.reject("Google Maps API not loaded");
    }
    const geocoder = new window.google.maps.Geocoder();

    return new Promise((resolve, reject) => {
      geocoder.geocode(
        { address },
        (
          results: google.maps.GeocoderResult[] | null,
          status: google.maps.GeocoderStatus,
        ) => {
          if (status === "OK" && results && results[0]) {
            const formattedAddress = results[0].formatted_address;
            resolve(formattedAddress);
          } else {
            reject(`Geocode failed: ${status}`);
          }
        },
      );
    });
  }

  function normalizeAddress(address: string): string {
    return address?.trim() || "";
  }

  async function calculateDistance(
    originInput: string,
    destinationInput: string,
  ): Promise<{ est_time: number; distance: number } | null> {
    try {
      if (
        typeof window === "undefined" ||
        !window.google ||
        !window.google.maps
      ) {
        console.error("Google Maps API not loaded");
        return null;
      }
      if (!originInput || !destinationInput) {
        console.error("Origin or destination address is empty.");
        return null;
      }
      const originResolved = await geocodeAddress(
        normalizeAddress(originInput),
      );
      const destinationResolved = await geocodeAddress(
        normalizeAddress(destinationInput),
      );

      const service = new window.google.maps.DistanceMatrixService();

      return new Promise((resolve) => {
        service.getDistanceMatrix(
          {
            origins: [originResolved],
            destinations: [destinationResolved],
            travelMode: window.google.maps.TravelMode.DRIVING,
          },
          (
            response: google.maps.DistanceMatrixResponse | null,
            status: google.maps.DistanceMatrixStatus,
          ) => {
            if (status !== "OK") {
              console.error("Distance Matrix failed:", status);
              resolve(null);
              return;
            }

            const result = response?.rows?.[0]?.elements?.[0];
            if (!result || result.status !== "OK") {
              console.error("Invalid element in Distance Matrix:", result);
              resolve(null);
              return;
            }

            const distance = result.distance.value / 1000;
            const est_time = result.duration.value / 60;

            resolve({ est_time, distance });
          },
        );
      });
    } catch (err) {
      console.error("Error:", err);
      return null;
    }
  }

  // ── Hover preview handlers ─────────────────────────────────────────────────
  const onEventMouseEnter = (info: {
    event: { classNames?: string[]; start: Date | null };
  }) => {
    const classNames = info.event.classNames || [];
    if (
      classNames.includes("slot-booked") ||
      classNames.includes("slot-vendor-break") ||
      classNames.includes("slot-travel-adjustment") ||
      classNames.includes("slot-unavailable") ||
      classNames.includes("slot-external-event")
    ) {
      return;
    }
    if (info.event.start) {
      setHoveredSlotStart(info.event.start.toISOString());
    }
  };

  const onEventMouseLeave = () => {
    setHoveredSlotStart(null);
  };

  const onEventClick = async (info: EventClickArg, forceProceed = false) => {
    if (!info.event.start || !info.event.end) return;

    const classNames = info.event.classNames || [];
    const isBooked = classNames.includes("slot-booked");
    const isVendorBreak = classNames.includes("slot-vendor-break");
    const isTravelAdjustment = classNames.includes("slot-travel-adjustment");
    const isUnavailable = classNames.includes("slot-unavailable");
    const isExternalEvent = classNames.includes("slot-external-event");

    const isAdmin = userType === "admin";

    // Booked slots are NOT clickable for anyone (Admin or Agent)
    if (isBooked) {
      return;
    }

    // Travel Adjustment click for Admin triggers override confirmation dialog
    if (isAdmin && isTravelAdjustment && !forceProceed) {
      setPendingTravelOverride(info);
      setShowConfirmTravelOverride(true);
      return;
    }

    // For Agent/Client users, Vendor Break, Travel Adjustment, Unavailable, and External Event slots are NOT clickable
    if (!isAdmin) {
      if (isVendorBreak || isTravelAdjustment || isUnavailable || isExternalEvent) {
        return;
      }
    }

    const allowBookingThroughLunch =
      userType === "admin" &&
      (portalSettings?.allow_booking_through_lunch ?? false);

    // For Admin: Vendor Break is only clickable/overridable when allow_booking_through_lunch is enabled in Portal Settings
    if (isAdmin && isVendorBreak && !allowBookingThroughLunch) {
      toast.info(
        "Booking through vendor breaks is disabled. Enable 'Allow appointments to book through lunch time' in Portal Settings to override breaks.",
      );
      return;
    }

    // External Google Calendar private events are never overridable, even when Schedule Override is ON
    if (isAdmin && isExternalEvent) {
      toast.info(
        "This slot is blocked by an external Google Calendar appointment and cannot be overridden.",
      );
      return;
    }

    const clicked = {
      start: info.event.start.toISOString(),
      end: info.event.end.toISOString(),
    };
    const slotStart = dayjs(info.event.start).format("HH:mm:ss");
    const slotEnd = dayjs(info.event.end).format("HH:mm:ss");
    const selectedDate = dayjs(info.event.start).format("YYYY-MM-DD");

    // SERVICE DURATION VALIDATION
    // Get the service duration (either defined or calculated from square footage, adjusted for vendor)
    const existingOnDateSlot = selectedSlots.find(
      (slot: Slot) =>
        (slot.service_id === service.uuid ||
          String(slot.service_id) === String(service.id)) &&
        slot.date === selectedDate,
    );
    const existingClickVendorId =
      existingOnDateSlot?.vendor?.uuid || existingOnDateSlot?.vendor_id;
    const activeClickVendorId =
      existingClickVendorId && selectedVendors.includes(existingClickVendorId)
        ? existingClickVendorId
        : selectedVendors.length === 1
          ? selectedVendors[0]
          : existingClickVendorId || null;
    const activeVendorForClick = activeClickVendorId
      ? vendorsData.find((v) => v.uuid === activeClickVendorId)
      : undefined;
    const { duration: requiredDuration, slotsCount: requiredSlots } =
      getServiceDurationForVendor(activeVendorForClick);

    const isGroupedEvent =
      Boolean(info.event.extendedProps?.isGroupedSelected) ||
      info.event.classNames.includes("slot-grouped");

    const isAlreadySelected = isGroupedEvent
      ? selectedSlots.some(
          (slot: Slot) =>
            (slot.service_id === service.uuid ||
              String(slot.service_id) === String(service.id)) &&
            slot.date === selectedDate,
        )
      : selectedSlots.find(
          (slot: Slot) =>
            (slot.service_id === service.uuid ||
              String(slot.service_id) === String(service.id)) &&
            slot.start_time === slotStart &&
            slot.end_time === slotEnd &&
            slot.date === selectedDate,
        );

    if (!forceProceed && !isAlreadySelected) {
      const existingSlots = selectedSlots.filter(
        (slot: Slot) =>
          slot.service_id === service.uuid ||
          String(slot.service_id) === String(service.id),
      );
      const hasDifferentDate = existingSlots.some(
        (slot: Slot) => slot.date !== selectedDate,
      );
      if (hasDifferentDate) {
        setPendingSelection(info);
        setShowConfirmDayChange(true);
        return;
      }
    }

    if (isAlreadySelected) {
      const serviceSlotsForDate = selectedSlots
        .filter(
          (slot: Slot) =>
            (slot.service_id === service.uuid ||
              String(slot.service_id) === String(service.id)) &&
            slot.date === selectedDate,
        )
        .sort((a, b) => a.start_time.localeCompare(b.start_time));

      if (serviceSlotsForDate.length > 0 && !isAgent && !isGroupedEvent) {
        const firstSlot = serviceSlotsForDate[0];
        const lastSlot = serviceSlotsForDate[serviceSlotsForDate.length - 1];
        const isFirst = firstSlot.start_time === slotStart;
        const isLast = lastSlot.start_time === slotStart;
        if (isFirst || isLast) {
          setSelectedSlots((prev: Slot[]) =>
            prev.filter(
              (s: Slot) =>
                !(
                  (s.service_id === service.uuid ||
                    String(s.service_id) === String(service.id)) &&
                  s.start_time === slotStart &&
                  s.end_time === slotEnd &&
                  s.date === selectedDate
                ),
            ),
          );
          return;
        }
      }

      const formatTime = (time: string) => {
        const [h, m] = time.split(":");
        const hour = parseInt(h);
        const meridian = hour >= 12 ? "PM" : "AM";
        const formattedHour = hour % 12 || 12;
        return `${formattedHour}:${m} ${meridian}`;
      };

      const firstSlot = serviceSlotsForDate[0];
      const lastSlot = serviceSlotsForDate[serviceSlotsForDate.length - 1];
      const slotRangeText = `${formatTime(firstSlot.start_time)} - ${formatTime(lastSlot.end_time)}`;

      setPendingDeselect({
        slotStart: firstSlot.start_time,
        slotEnd: lastSlot.end_time,
        selectedDate,
        serviceSlotsForDate,
        clickedEvent: clicked,
        slotRangeText,
        isGrouped: isGroupedEvent || isAgent,
      });
      setShowConfirmDeselect(true);
      return;
    }

    const currentServiceSlots = selectedSlots.filter(
      (slot: Slot) =>
        (slot.service_id === service.uuid ||
          String(slot.service_id) === String(service.id)) &&
        slot.date === selectedDate,
    );

    const currentAssignedVendorId =
      currentServiceSlots.length > 0
        ? currentServiceSlots[0].vendor?.uuid ||
          currentServiceSlots[0].vendor_id
        : null;
    const isSwitchingVendor =
      currentAssignedVendorId &&
      !selectedVendors.includes(currentAssignedVendorId);

    const effectiveCurrentServiceSlots = isSwitchingVendor
      ? []
      : currentServiceSlots;

    const getAdminOverrideSlots = (startISO: string, slotsCount: number) => {
      const slots: { start: string; end: string }[] = [];
      let cur = dayjs(startISO);
      for (let i = 0; i < slotsCount; i++) {
        const nxt = cur.add(15, "minute");
        slots.push({
          start: cur.toISOString(),
          end: nxt.toISOString(),
        });
        cur = nxt;
      }
      return slots;
    };

    if (effectiveCurrentServiceSlots.length > 0 && !forceProceed) {
      const sortedCurrentSlots = [...effectiveCurrentServiceSlots].sort(
        (a, b) => a.start_time.localeCompare(b.start_time),
      );
      const firstSlot = sortedCurrentSlots[0];
      const lastSlot = sortedCurrentSlots[sortedCurrentSlots.length - 1];

      const isAdjacentToEnd =
        slotStart === lastSlot.end_time ||
        dayjs(clicked.start).isSame(
          dayjs(`${selectedDate}T${lastSlot.end_time}`),
        );
      const isAdjacentToStart =
        slotEnd === firstSlot.start_time ||
        dayjs(clicked.end).isSame(
          dayjs(`${selectedDate}T${firstSlot.start_time}`),
        );

      if ((isAdjacentToEnd || isAdjacentToStart) && !isAgent) {
        const currentDurationMins = effectiveCurrentServiceSlots.length * 15;
        if (!isAdmin && currentDurationMins >= requiredDuration) {
          // Agent already has full required duration selected; proceed to replacement selection prompt
        } else {
          const newSlot: Slot = {
            ...firstSlot,
            start_time: slotStart,
            end_time: slotEnd,
          };

          setSelectedSlots((prev: Slot[]) => [...prev, newSlot]);
          return;
        }
      }

      const candidateMatches = getMatchingVendorsForClick(
        clicked.start,
        selectedDate,
      );
      if (candidateMatches.length === 0) {
        if (isAdmin) {
          const targetVendor = currentAssignedVendorId
            ? vendorsData.find((v) => v.uuid === currentAssignedVendorId)
            : vendorsData.find((v) => selectedVendors.includes(v.uuid ?? "")) ||
              vendorsData[0];
          const targetVendorDur = getServiceDurationForVendor(targetVendor);

          if (targetVendor) {
            const breakEval = getAdminBreakSpannedSlots(
              targetVendor,
              selectedDate,
              clicked.start,
              targetVendorDur.duration,
              events,
              propertyTimezone,
            );

            if (breakEval && breakEval.hasBreak) {
              if (allowBookingThroughLunch) {
                setPendingBreakOverride({
                  vendor: targetVendor,
                  slots: breakEval.proposedSlots,
                  breakLabel: breakEval.breakLabel,
                  preBreakMinutes: breakEval.preBreakMinutes,
                  breakMinutes: breakEval.breakMinutes,
                  postBreakMinutes: breakEval.postBreakMinutes,
                  totalWorkingMinutes: breakEval.totalWorkingMinutes,
                  requiredDurationMinutes: breakEval.requiredDurationMinutes,
                  deficitMinutes: breakEval.deficitMinutes,
                  totalSpanMinutes: breakEval.totalSpanMinutes,
                  isShorterDuration: breakEval.isShorterDuration,
                  forceProceed: true,
                });
                setShowConfirmBreakOverride(true);
                return;
              } else {
                toast.error(
                  `There are not ${targetVendorDur.duration} min consecutive available slots before the vendor's break. Enable 'Allow appointments to book through lunch time' in Portal Settings to book through breaks.`,
                );
                return;
              }
            }
          }

          const overrideSlots = getAdminOverrideSlots(
            clicked.start,
            targetVendor ? targetVendorDur.slotsCount : requiredSlots,
          );
          setPendingReplaceSelection({
            info,
            proposedSlots: overrideSlots,
            slotTime: dayjs(clicked.start).format("hh:mm A"),
          });
          setShowConfirmReplaceSelection(true);
          return;
        }
        toast.error(
          `There are not ${requiredDuration} min consecutive available slots starting at this time. Please select another slot.`,
        );
        return;
      }

      const repMatch = candidateMatches[0];
      const repDurationMins = repMatch.proposedSlots.length * 15;
      if (repDurationMins < repMatch.requiredDuration && !isAdmin) {
        toast.error(
          `Selected available duration (${repDurationMins} min) is less than the required service duration (${repMatch.requiredDuration} min). Please select another slot.`,
        );
        return;
      }

      setPendingReplaceSelection({
        info,
        proposedSlots: repMatch.proposedSlots,
        slotTime: dayjs(clicked.start).format("hh:mm A"),
      });
      setShowConfirmReplaceSelection(true);
      return;
    }

    const matching = getMatchingVendorsForClick(clicked.start, selectedDate);
    if (isAdmin && !forceProceed) {
      const targetVendor = currentAssignedVendorId
        ? vendorsData.find((v) => v.uuid === currentAssignedVendorId)
        : vendorsData.find((v) => selectedVendors.includes(v.uuid ?? "")) ||
          vendorsData[0];

      if (targetVendor) {
        const targetVendorDur = getServiceDurationForVendor(targetVendor);
        const breakEval = getAdminBreakSpannedSlots(
          targetVendor,
          selectedDate,
          clicked.start,
          targetVendorDur.duration,
          events,
          propertyTimezone,
        );

        if (breakEval && breakEval.hasBreak) {
          if (allowBookingThroughLunch) {
            setPendingBreakOverride({
              vendor: targetVendor,
              slots: breakEval.proposedSlots,
              breakLabel: breakEval.breakLabel,
              preBreakMinutes: breakEval.preBreakMinutes,
              breakMinutes: breakEval.breakMinutes,
              postBreakMinutes: breakEval.postBreakMinutes,
              totalWorkingMinutes: breakEval.totalWorkingMinutes,
              requiredDurationMinutes: breakEval.requiredDurationMinutes,
              deficitMinutes: breakEval.deficitMinutes,
              totalSpanMinutes: breakEval.totalSpanMinutes,
              isShorterDuration: breakEval.isShorterDuration,
              forceProceed: true,
            });
            setShowConfirmBreakOverride(true);
            return;
          } else {
            toast.error(
              `There are not ${targetVendorDur.duration} min consecutive available slots before the vendor's break. Enable 'Allow appointments to book through lunch time' in Portal Settings to book through breaks.`,
            );
            return;
          }
        }
      }
    }

    if (matching.length === 0) {
      if (isAdmin) {
        const adminVendor =
          vendorsData.find(
            (v) =>
              (v.uuid && currentAssignedVendorId === v.uuid) ||
              (v.uuid && selectedVendors.includes(v.uuid)),
          ) || vendorsData[0];
        if (adminVendor) {
          const adminVendorDur = getServiceDurationForVendor(adminVendor);
          const breakEval = getAdminBreakSpannedSlots(
            adminVendor,
            selectedDate,
            clicked.start,
            adminVendorDur.duration,
            events,
            propertyTimezone,
          );
          if (breakEval?.hasBreak && !allowBookingThroughLunch) {
            toast.error(
              `There are not ${adminVendorDur.duration} min consecutive available slots before the vendor's break. Enable 'Allow appointments to book through lunch time' in Portal Settings to book through breaks.`,
            );
            return;
          }
          const overrideSlots = getAdminOverrideSlots(
            clicked.start,
            adminVendorDur.slotsCount,
          );
          assignVendorWithLunchCheck(adminVendor, overrideSlots, forceProceed);
          return;
        }
      }
      toast.error(
        `There are not ${requiredDuration} min consecutive available slots for any eligible vendor starting at this time. Please select another slot.`,
      );
      return;
    }

    // Check if best matching vendor's available duration is less than requiredDuration
    const bestMatch = currentAssignedVendorId
      ? matching.find((m) => m.vendor.uuid === currentAssignedVendorId) ||
        matching[0]
      : matching[0];
    const availableDurationMins = bestMatch.proposedSlots.length * 15;
    if (availableDurationMins < bestMatch.requiredDuration && !isAdmin) {
      toast.error(
        `Selected available duration (${availableDurationMins} min) is less than the required service duration (${bestMatch.requiredDuration} min). Please select another slot.`,
      );
      return;
    }

    if (currentAssignedVendorId) {
      const sticky = matching.find(
        (m) => m.vendor.uuid === currentAssignedVendorId,
      );
      if (sticky) {
        assignVendorWithLunchCheck(
          sticky.vendor,
          sticky.proposedSlots,
          forceProceed,
        );
        return;
      }
    }

    if (matching.length === 1) {
      assignVendorWithLunchCheck(
        matching[0].vendor,
        matching[0].proposedSlots,
        forceProceed,
      );
    } else {
      setClickedSlot(clicked);
      setAvailableSlotVendors(matching.map((m) => m.vendor));
      setShowVendorModal(true);
    }
  };

  const handleConfirmDeselect = () => {
    if (!pendingDeselect) return;

    setSelectedSlots((prev: Slot[]) =>
      prev.filter((slot: Slot) => slot.service_id !== service.uuid),
    );
    toast.success(`Removed all selected slots for ${service.title}.`);
    setPendingDeselect(null);
    setShowConfirmDeselect(false);
  };

  const handleCancelDeselect = () => {
    if (!pendingDeselect) return;
    if (isAgent || pendingDeselect.isGrouped) {
      setPendingDeselect(null);
      setShowConfirmDeselect(false);
      return;
    }
    const { slotStart, slotEnd, selectedDate, serviceSlotsForDate } =
      pendingDeselect;

    if (serviceSlotsForDate.length > 1) {
      const firstSlot = serviceSlotsForDate[0];
      const lastSlot = serviceSlotsForDate[serviceSlotsForDate.length - 1];

      const isFirstSlot =
        slotStart === firstSlot.start_time && slotEnd === firstSlot.end_time;
      const isLastSlot =
        slotStart === lastSlot.start_time && slotEnd === lastSlot.end_time;

      if (!isFirstSlot && !isLastSlot) {
        toast.error(
          "You can only remove slots from the start or end of your booking. Please unselect the first or last slot.",
        );
        setPendingDeselect(null);
        setShowConfirmDeselect(false);
        return;
      }
    }

    setSelectedSlots((prev: Slot[]) =>
      prev.filter(
        (slot: Slot) =>
          !(
            slot.service_id === service.uuid &&
            slot.start_time === slotStart &&
            slot.end_time === slotEnd &&
            slot.date === selectedDate
          ),
      ),
    );

    const deselectVendorId =
      serviceSlotsForDate[0]?.vendor?.uuid ||
      serviceSlotsForDate[0]?.vendor_id ||
      (selectedVendors.length === 1 ? selectedVendors[0] : undefined);
    const deselectVendor = deselectVendorId
      ? vendorsData.find((v) => v.uuid === deselectVendorId)
      : undefined;
    const requiredSlots =
      getServiceDurationForVendor(deselectVendor).slotsCount;

    const formatTime = (time: string) => {
      const [h, m] = time.split(":");
      const hour = parseInt(h);
      const meridian = hour >= 12 ? "PM" : "AM";
      const formattedHour = hour % 12 || 12;
      return `${formattedHour}:${m} ${meridian}`;
    };
    const slotTimeRange = `${formatTime(slotStart)} - ${formatTime(slotEnd)}`;
    const deficit = requiredSlots - (serviceSlotsForDate.length - 1);
    if (deficit > 0) {
      toast.warning(
        `You have unselected a slot from ${slotTimeRange} and have ${deficit} less slot${deficit > 1 ? "s" : ""}. Please select ${deficit === 1 ? "one" : deficit} more slot${deficit > 1 ? "s" : ""}.`,
      );
    }

    setPendingDeselect(null);
    setShowConfirmDeselect(false);
  };

  const handleConfirmDayChange = async () => {
    if (!pendingSelection) return;
    setSelectedSlots((prev: Slot[]) =>
      prev.filter((slot: Slot) => slot.service_id !== service.uuid),
    );
    const info = pendingSelection;
    setPendingSelection(null);
    setShowConfirmDayChange(false);
    await onEventClick(info, true);
  };

  const handleConfirmReplaceSelection = async () => {
    if (!pendingReplaceSelection) return;
    const { info } = pendingReplaceSelection;
    setSelectedSlots((prev: Slot[]) =>
      prev.filter((slot: Slot) => slot.service_id !== service.uuid),
    );
    setPendingReplaceSelection(null);
    setShowConfirmReplaceSelection(false);
    await onEventClick(info, true);
  };

  // ── Book-Through-Lunch / Vendor Break Override confirm handler ──────────────
  const handleConfirmBreakOverride = async () => {
    if (!pendingBreakOverride) return;
    const { vendor, slots } = pendingBreakOverride;
    setPendingBreakOverride(null);
    setShowConfirmBreakOverride(false);
    await handleAssignVendor(vendor, slots, true);
  };

  /**
   * Wraps handleAssignVendor with a vendor break override check for Admin.
   * Prompts admin with Case 1 (Full Duration + Break Time) or Case 2 (Shorter Duration Warning)
   * if a break intervenes before the service duration is complete.
   */
  const assignVendorWithLunchCheck = async (
    vendor: VendorData,
    proposed: { start: string; end: string }[],
    forceProceed = false,
  ) => {
    const isAdmin = userType === "admin";
    const allowBookingThroughLunch =
      userType === "admin" &&
      (portalSettings?.allow_booking_through_lunch ?? false);

    if (
      isAdmin &&
      allowBookingThroughLunch &&
      !forceProceed &&
      proposed.length > 0
    ) {
      const requiredDurationForCheck =
        getServiceDurationForVendor(vendor).duration;

      const breakEval = getAdminBreakSpannedSlots(
        vendor,
        currentDate,
        proposed[0].start,
        requiredDurationForCheck,
        events,
        propertyTimezone,
      );

      if (breakEval && breakEval.hasBreak) {
        setPendingBreakOverride({
          vendor,
          slots: breakEval.proposedSlots,
          breakLabel: breakEval.breakLabel,
          preBreakMinutes: breakEval.preBreakMinutes,
          breakMinutes: breakEval.breakMinutes,
          postBreakMinutes: breakEval.postBreakMinutes,
          totalWorkingMinutes: breakEval.totalWorkingMinutes,
          requiredDurationMinutes: breakEval.requiredDurationMinutes,
          deficitMinutes: breakEval.deficitMinutes,
          totalSpanMinutes: breakEval.totalSpanMinutes,
          isShorterDuration: breakEval.isShorterDuration,
          forceProceed: true,
        });
        setShowConfirmBreakOverride(true);
        return;
      }
    }
    await handleAssignVendor(vendor, proposed, forceProceed);
  };
  // ────────────────────────────────────────────────────────────────────────────

  const handleConfirmVendorChange = async () => {
    if (!pendingVendorAssignment) return;
    const { vendor, slots } = pendingVendorAssignment;
    setPendingVendorAssignment(null);
    setShowConfirmVendorChange(false);
    await handleAssignVendor(vendor, slots, true);
  };

  const handleAssignVendor = async (
    vendor: VendorData,
    slots: { start: string; end: string }[],
    forceVendorChange = false,
  ) => {
    const existingSlots = selectedSlots.filter(
      (slot: Slot) => slot.service_id === service.uuid,
    );
    const currentAssignedVendorId =
      existingSlots.length > 0
        ? existingSlots[0].vendor?.uuid || existingSlots[0].vendor_id
        : null;

    if (
      !forceVendorChange &&
      currentAssignedVendorId &&
      currentAssignedVendorId !== vendor.uuid
    ) {
      const previousVendor = vendorsData.find(
        (v) => v.uuid === currentAssignedVendorId,
      );
      const previousVendorName = previousVendor
        ? `${previousVendor.first_name} ${previousVendor.last_name || ""}`.trim()
        : "the previous vendor";

      setPendingVendorAssignment({ vendor, slots, previousVendorName });
      setShowConfirmVendorChange(true);
      setShowVendorModal(false);
      return;
    }

    const originAddress = vendor?.addresses?.find(
      (address) => address.type === "start_location",
    );
    const origin =
      originAddress?.address_line_1 +
      "," +
      originAddress?.city +
      "," +
      originAddress?.province +
      "," +
      originAddress?.country;

    const result = await calculateDistance(origin, destinationAddress);

    const updatedEvents = events.map((event: Slots) => {
      const isMatchingSlot = slots.some(
        (slot) =>
          dayjs(event.start).isSame(slot.start) &&
          dayjs(event.end).isSame(slot.end),
      );

      if (isMatchingSlot) {
        return {
          ...event,
          title: `${vendor.first_name} ${vendor.last_name}\n${service.title}`,
          className: `slot-selected vendor-${vendor.uuid}`,
        };
      }
      return event;
    });

    setEvents(updatedEvents);

    const newSlots = slots.map((slot) => ({
      service_id: service.uuid ?? "",
      vendor_id: vendor.uuid ? vendor.uuid : "",
      show_all_vendors: showAllVendorsMap[serviceKey] ?? 0,
      schedule_override: scheduleOverride ?? 0,
      recommend_time: recommendTimeMap[serviceKey] ?? 0,
      travel: null,
      start_time: dayjs(slot.start).format("HH:mm:ss"),
      end_time: dayjs(slot.end).format("HH:mm:ss"),
      date: dayjs(slot.start).format("YYYY-MM-DD"),
      est_time: result?.est_time ?? null,
      distance: result?.distance ?? null,
      km_price: null,
    }));

    setSelectedSlots((prev: Slot[]) => {
      let nextSlots = prev;
      if (forceVendorChange) {
        nextSlots = prev.filter((slot) => slot.service_id !== service.uuid);
      }
      return [...nextSlots, ...newSlots];
    });
    setShowVendorModal(false);

    // Show informational message about slot selection progress
    // Recalculate service duration and current slots for toast message
    const requiredDuration = getServiceDurationForVendor(vendor).duration;

    const selectedDate = dayjs(slots[0].start).format("YYYY-MM-DD");
    const currentServiceSlots = forceVendorChange
      ? []
      : selectedSlots.filter(
          (s: Slot) => s.service_id === service.uuid && s.date === selectedDate,
        );
    const newTotalSlots = currentServiceSlots.length + slots.length;
    const newTotalDuration = newTotalSlots * 15;

    if (newTotalDuration < requiredDuration) {
      // Toast removed - validation now happens on "Next" button click
    } else if (newTotalDuration === requiredDuration) {
      // Toast removed - validation now handled elsewhere for better UX
    } else {
      toast.info(
        `Note: You have selected more time than the required ${requiredDuration} minutes for "${service.title}".`,
      );
    }
    onVendorSelected?.(vendor.uuid || "");
  };

  const vendorColorStyles = Object.entries(
    vendorDistances as Record<string, number>,
  )
    .map(([uuid, distance]) => {
      const color = getDistanceColor(distance);
      return `
      .vendor-${uuid}::before {
        background-color: ${color} !important;
      }
    `;
    })
    .join("\n");

  const customStyles = `
    ${vendorColorStyles}
    .slot-recommended:not(.slot-selected) {
      background-color: #B2FFB2 !important;
    }
    .twilight-recommended-slot {
      border: 2px solid orange !important;
    }
    .recommended-corner-indicator {
      position: absolute;
      top: 0;
      right: 0;
      width: 0;
      height: 0;
      border-style: solid;
      border-width: 0 24px 24px 0;
      border-color: transparent #E8B611 transparent transparent;
      z-index: 10;
    }
    .recommended-corner-indicator svg {
      position: absolute;
      top: 2px;
      right: -22px;
    }
    .fc-header-toolbar {
      position: sticky !important;
      top: 0 !important;
      background: #EEEEEE !important;
      z-index: 10 !important;
      margin-bottom: 0 !important;
      padding-top: 10px;
      padding-bottom: 10px;
      border-bottom: 1px solid #BBBBBB;
    }
    /* Hover preview: enough consecutive slots — bright green with darker border per slot */
    .slot-hover-preview:not(.slot-selected):not(.slot-unavailable) {
      background-color: #5CFF6C !important;
      border: 1.5px solid #2db83d !important;
      opacity: 1;
      transition: background-color 0.08s ease, border-color 0.08s ease;
    }
    /* Hover preview: insufficient consecutive slots — light red warning */
    .slot-hover-preview-error:not(.slot-selected):not(.slot-unavailable) {
      background-color: #ffb3b3 !important;
      border: 1.5px solid #ff4d4d !important;
      opacity: 0.9;
      transition: background-color 0.08s ease, border-color 0.08s ease;
    }
    .slot-booked {
      background-color: #F1F5F9 !important;
      color: #64748B !important;
      border: 1px solid #E2E8F0 !important;
      font-weight: 600;
      cursor: not-allowed !important;
    }
    .slot-booked .fc-event-main-frame,
    .slot-booked .fc-event-main,
    .slot-booked .fc-event-title-container,
    .slot-booked .fc-event-title {
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      text-align: center !important;
      width: 100% !important;
      margin: 0 auto !important;
    }
    .slot-travel-adjustment {
      background-color: #FEF3C7 !important;
      color: #B45309 !important;
      border: 1px solid #FDE68A !important;
      font-weight: 600;
      cursor: ${userType === "admin" ? "pointer" : "not-allowed"} !important;
    }
    .slot-vendor-break {
      background-color: #EEF2FF !important;
      color: #4F46E5 !important;
      border: 1px solid #E0E7FF !important;
      font-weight: 600;
      cursor: ${userType === "admin" ? "pointer" : "not-allowed"} !important;
    }
    .slot-external-event {
      background-color: #F5F3FF !important;
      color: #7C3AED !important;
      border: 1px solid #DDD6FE !important;
      font-weight: 600;
      cursor: ${userType === "admin" ? "pointer" : "not-allowed"} !important;
    }
    .slot-external-event .fc-event-main-frame,
    .slot-external-event .fc-event-main,
    .slot-external-event .fc-event-title-container,
    .slot-external-event .fc-event-title {
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      text-align: center !important;
      width: 100% !important;
      margin: 0 auto !important;
    }
    .slot-unavailable {
      cursor: not-allowed !important;
    }
    .slot-selected.slot-grouped {
      background-color: #0ade19 !important;
      border: 1px dashed black !important;
      border-radius: 6px !important;
      cursor: pointer !important;
    }
  `;

  return (
    <>
      <div
        ref={containerRef}
        className={`mt-[20px] relative custom-scroll ${className || ""}`}
        style={{
          border: hideStatusBorder
            ? "2px solid #BBBBBB"
            : isUnderScheduled
              ? "3px solid #EF4444"
              : hasSelectedSlotsForBorder
                ? "3px solid #6bae41"
                : "2px solid #BBBBBB",
          borderRadius: "6px",
          maxHeight: 430,
          height: 430,
          overflowY: "auto",
          width: "100%",
        }}
      >
        {isCalculating && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 gap-3 z-[100]">
            <Loader2 className="w-8 h-8 animate-spin text-[#6bae41]" />
            <span className="text-sm font-medium text-gray-500 font-alexandria">
              Calculating slots & travel times...
            </span>
          </div>
        )}
        <FullCalendar
          ref={calendarRef}
          plugins={[timeGridPlugin]}
          initialView="timeGridDay"
          slotDuration="00:15:00"
          slotLabelInterval="00:15:00"
          slotMinTime={slotMinTime || "08:00:00"}
          slotMaxTime={slotMaxTime || "18:00:00"}
          allDaySlot={false}
          events={events}
          eventContent={(eventInfo) => {
            const isRecommended =
              eventInfo.event.classNames.includes("slot-recommended");
            const isAvailable =
              eventInfo.event.classNames.includes("slot-available");
            const isTwilightRecommended =
              eventInfo.event.extendedProps?.twilightRecommended;
            const isGrouped =
              eventInfo.event.extendedProps?.isGroupedSelected ||
              eventInfo.event.classNames.includes("slot-grouped");

            if (isGrouped) {
              const vendorName =
                eventInfo.event.extendedProps?.vendorName ||
                eventInfo.event.title?.split("\n")[0] ||
                "Assigned Vendor";
              const serviceTitle =
                eventInfo.event.extendedProps?.serviceTitle ||
                service.title;
              const durationMins =
                eventInfo.event.extendedProps?.durationMinutes ||
                (eventInfo.event.start && eventInfo.event.end
                  ? dayjs(eventInfo.event.end).diff(
                      dayjs(eventInfo.event.start),
                      "minute",
                    )
                  : 0);

              const startTimeStr = eventInfo.event.start
                ? dayjs(eventInfo.event.start).format("h:mm A")
                : "";
              const endTimeStr = eventInfo.event.end
                ? dayjs(eventInfo.event.end).format("h:mm A")
                : "";

              return (
                <div
                  className={`fc-event-main-frame w-full h-full relative flex flex-col items-center justify-center text-center px-2 py-1 gap-0.5 select-none ${isTwilightRecommended ? "twilight-recommended-slot" : ""}`}
                  style={{
                    color: "#424242",
                  }}
                  title={`Selected: ${startTimeStr} - ${endTimeStr} (${durationMins} min)`}
                >
                  <div className="text-[10px] font-semibold text-[#1a1a1a] leading-tight">
                    {startTimeStr} - {endTimeStr} ({durationMins} min)
                  </div>
                  <div className="text-[10px] font-bold text-[#1a1a1a] truncate w-full leading-tight">
                    {serviceTitle}
                  </div>
                  <div className="text-[9px] font-medium text-[#424242] truncate w-full">
                    {vendorName}
                  </div>
                  {isRecommended && !isTwilightRecommended && (
                    <div className="recommended-corner-indicator">
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="white"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    </div>
                  )}
                </div>
              );
            }

            const availableVendorIds =
              eventInfo.event.extendedProps?.availableVendorIds || [];

            // Get vendor data sorted by distance
            const availableVendors = availableVendorIds
              .map((vendorId: string) =>
                vendorsData.find((v: VendorData) => v.uuid === vendorId),
              )
              .filter(
                (v: VendorData | undefined): v is VendorData => v !== undefined,
              )
              .sort((a: VendorData, b: VendorData) => {
                const distA = vendorDistances[a.uuid ?? ""] ?? Infinity;
                const distB = vendorDistances[b.uuid ?? ""] ?? Infinity;
                return distA - distB;
              });

            const visibleVendors = availableVendors.slice(0, 3);
            const overflowVendors = availableVendors.slice(3);

            const content = (
              <div
                className={`fc-event-main-frame w-full h-full relative flex flex-col items-center justify-center p-1 gap-0.5 ${isTwilightRecommended ? "twilight-recommended-slot" : ""}`}
              >
                {isAvailable && availableVendors.length > 0 ? (
                  <TooltipProvider delayDuration={200}>
                    <div className="flex flex-wrap gap-0.5 items-center justify-center w-full">
                      {visibleVendors.map((vendor: VendorData) => {
                        const distance = vendorDistances[vendor.uuid ?? ""];
                        const color = getDistanceColor(distance);
                        return (
                          <div
                            key={vendor.uuid}
                            className="flex items-center rounded-sm text-[9px] px-1.5 py-0.5 bg-white/90"
                            style={{
                              borderLeft: `5px solid ${color}`,
                              maxWidth: "100%",
                            }}
                          >
                            <span className="truncate text-[#424242] font-medium">
                              {vendor.first_name}
                            </span>
                          </div>
                        );
                      })}
                      {overflowVendors.length > 0 && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="flex items-center rounded-sm text-[9px] px-1.5 py-0.5 bg-gray-200 cursor-pointer">
                              <span className="text-[#424242] font-medium">
                                +{overflowVendors.length}
                              </span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent
                            side="right"
                            className="bg-white border border-gray-200 shadow-lg p-2"
                          >
                            <div className="flex flex-col gap-1">
                              {overflowVendors.map((vendor: VendorData) => {
                                const distance =
                                  vendorDistances[vendor.uuid ?? ""];
                                const color = getDistanceColor(distance);
                                return (
                                  <div
                                    key={vendor.uuid}
                                    className="flex items-center gap-1.5 text-[11px]"
                                  >
                                    <div
                                      className="w-1 h-4 rounded-sm"
                                      style={{
                                        backgroundColor: color,
                                        width: "4px",
                                      }}
                                    />
                                    <span className="text-[#424242]">
                                      {vendor.first_name} {vendor.last_name}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </TooltipProvider>
                ) : eventInfo.event.classNames.includes("slot-booked") ? (
                  (() => {
                    const isAdmin =
                      userType === "admin" ||
                      (userType as string)?.toLowerCase() === "admin" ||
                      !userType;
                    const booking = eventInfo.event.extendedProps?.booking;

                    const format12h = (timeStr?: string) => {
                      if (!timeStr) return "";
                      const parts = timeStr.split(":");
                      if (parts.length < 2) return timeStr;
                      const h = parseInt(parts[0], 10);
                      const m = parts[1];
                      const meridian = h >= 12 ? "PM" : "AM";
                      const displayHour = h % 12 || 12;
                      return `${String(displayHour).padStart(2, "0")}:${m} ${meridian}`;
                    };

                    const eventInner = (
                      <div className="flex items-center justify-center w-full h-full px-1 text-center relative">
                        <span className="fc-event-title text-[9px] text-[#64748B] font-semibold text-center w-full truncate">
                          Booked
                        </span>
                        {isAdmin &&
                          (eventInfo.event.extendedProps?.isFirstOfGroup ||
                            eventInfo.event.extendedProps?.isLastOfGroup) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                setPendingUnbookSlot({
                                  booking:
                                    eventInfo.event.extendedProps?.booking,
                                  isFirstOfGroup:
                                    eventInfo.event.extendedProps
                                      ?.isFirstOfGroup,
                                  isLastOfGroup:
                                    eventInfo.event.extendedProps
                                      ?.isLastOfGroup,
                                  slotStart: eventInfo.event.start,
                                  slotEnd: eventInfo.event.end,
                                });
                                setShowConfirmUnbookSlot(true);
                              }}
                              className="absolute right-1 w-3.5 h-3.5 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-colors shrink-0 z-50 cursor-pointer shadow-sm"
                              title="Trim/Unselect this slot"
                            >
                              <X className="w-2.5 h-2.5 stroke-[3]" />
                            </button>
                          )}
                      </div>
                    );

                    if (booking) {
                      return (
                        <TooltipProvider delayDuration={150}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="w-full h-full cursor-pointer flex items-center justify-center">
                                {eventInner}
                              </div>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              className="bg-white border border-gray-200 shadow-xl p-3 text-xs text-gray-700 space-y-1.5 font-alexandria rounded-md z-[999] min-w-[220px]"
                            >
                              <div className="font-semibold text-gray-800 border-b border-gray-100 pb-1 flex items-center justify-between gap-4">
                                <span>
                                  Order #
                                  {booking.order_id ||
                                    booking.order?.id ||
                                    "N/A"}
                                </span>
                                {(booking.start_time || booking.end_time) && (
                                  <span className="text-[10px] text-gray-400 font-normal">
                                    {format12h(booking.start_time)} -{" "}
                                    {format12h(booking.end_time)}
                                  </span>
                                )}
                              </div>
                              <div className="space-y-1">
                                <p className="truncate">
                                  <span className="font-medium text-gray-400">
                                    Service:
                                  </span>{" "}
                                  {booking.service_name ||
                                    booking.service?.name ||
                                    "N/A"}
                                </p>
                                <p className="truncate">
                                  <span className="font-medium text-gray-400">
                                    Vendor:
                                  </span>{" "}
                                  {booking.vendor_name ||
                                    (booking.vendor
                                      ? `${booking.vendor.first_name} ${booking.vendor.last_name}`
                                      : "N/A")}
                                </p>
                                <p className="truncate">
                                  <span className="font-medium text-gray-400">
                                    Address:
                                  </span>{" "}
                                  {booking.property_address ||
                                    booking.address ||
                                    booking.order?.property_address ||
                                    "N/A"}
                                </p>
                                <p className="truncate">
                                  <span className="font-medium text-gray-400">
                                    Agent:
                                  </span>{" "}
                                  {booking.agent_name ||
                                    (booking.agent
                                      ? `${booking.agent.first_name} ${booking.agent.last_name}`
                                      : "N/A")}
                                </p>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      );
                    }

                    return eventInner;
                  })()
                ) : eventInfo.event.classNames.includes("slot-external-event") ? (
                  <TooltipProvider delayDuration={150}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex items-center justify-center w-full h-full px-1 text-center cursor-default">
                          <span className="fc-event-title text-[9px] text-[#7C3AED] font-semibold text-center w-full truncate">
                            {eventInfo.event.title || "External Event"}
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="bg-[#1E1B4B] text-white text-[11px] p-2 rounded max-w-xs z-50 shadow-md">
                        <p className="font-semibold text-violet-300">Google Calendar Event</p>
                        <p className="text-white mt-0.5">{eventInfo.event.extendedProps?.summary || "Busy"}</p>
                        {eventInfo.event.extendedProps?.location && (
                          <p className="text-gray-300 text-[10px] mt-1">📍 {eventInfo.event.extendedProps.location}</p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  <div
                    className="fc-event-title fc-sticky text-center"
                    style={{
                      fontSize: "9px",
                      color: eventInfo.event.classNames.includes("slot-booked")
                        ? "#64748B"
                        : eventInfo.event.classNames.includes(
                              "slot-travel-adjustment",
                            )
                          ? "#B45309"
                          : eventInfo.event.classNames.includes(
                                "slot-vendor-break",
                              )
                            ? "#4F46E5"
                            : eventInfo.event.classNames.includes(
                                  "slot-external-event",
                                )
                              ? "#7C3AED"
                              : "#424242",
                    }}
                  >
                    {eventInfo.event.title}
                  </div>
                )}
                {isRecommended && !isTwilightRecommended && (
                  <div className="recommended-corner-indicator">
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="white"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                  </div>
                )}
              </div>
            );

            if (isTwilightRecommended) {
              return (
                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>{content}</TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="bg-orange-500 text-white border-none text-xs p-2"
                    >
                      Recommended for Twilight
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            }

            return content;
          }}
          height="auto"
          dayHeaders={false}
          eventClick={onEventClick}
          eventMouseEnter={onEventMouseEnter}
          eventMouseLeave={onEventMouseLeave}
          eventClassNames={(arg) => {
            const eventStart = arg.event.start?.toISOString();
            if (!eventStart) return [];
            if (hoverPreviewSlots.slots.includes(eventStart)) {
              return hoverPreviewSlots.isValid
                ? ["slot-hover-preview"]
                : ["slot-hover-preview-error"];
            }
            return [];
          }}
          selectable={true}
          editable={true}
          initialDate={initialDateStr}
          customButtons={{
            customPrev: {
              icon: "chevron-left",
              click: handlePrevDay,
            },
            customNext: {
              icon: "chevron-right",
              click: handleNextDay,
            },
          }}
          headerToolbar={{
            left: "customPrev,customNext",
            center: "title",
            right: "",
          }}
          validRange={React.useMemo(() => ({ start: minDate }), [minDate])}
          titleFormat={{ weekday: "short", day: "numeric" }}
          datesSet={(arg: DatesSetArg) => {
            const calendarDate = dayjs(arg.start).format("YYYY-MM-DD");
            if (calendarDate !== currentDate) {
              setCurrentDate(calendarDate);
              setSelectedDate(calendarDate);
            }
          }}
        />

        {showVendorModal && clickedSlot && (
          <div
            onClick={() => setShowVendorModal(false)}
            style={{ height: "-webkit-fill-available" }}
            className="sticky top-0 inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#EEEEEE] rounded-lg p-4 w-[300px] shadow-lg"
            >
              {availableSlotVendors.length === 0 ? (
                <p className="text-gray-500">
                  No vendors available for this service at selected time.
                </p>
              ) : (
                <ul className="space-y-2 max-h-60 overflow-y-auto">
                  {[...availableSlotVendors]
                    .sort((a, b) => {
                      const timeA = vendorDistances[a.uuid ?? ""] ?? Infinity;
                      const timeB = vendorDistances[b.uuid ?? ""] ?? Infinity;
                      return timeA - timeB;
                    })
                    .map((vendor: VendorData) => {
                      const travelTime = vendor.uuid
                        ? vendorDistances[vendor.uuid]
                        : undefined;
                      const color = getDistanceColor(travelTime);
                      const formatTravelTime = (minutes: number) => {
                        const h = Math.floor(minutes / 60);
                        const m = Math.round(minutes % 60);
                        if (h > 0) return `${h}h ${m}m`;
                        return `${m}m`;
                      };

                      const {
                        duration: vendorModalDuration,
                        slotsCount: requiredSlotsForModal,
                        vendorAdjustment: vendorModalAdj,
                      } = getServiceDurationForVendor(vendor);

                      return (
                        <li
                          key={vendor.uuid}
                          className="cursor-pointer p-2 flex items-center gap-1 hover:bg-gray-100"
                          onClick={() => {
                            const currentServiceDataForModal =
                              getServiceDurationForVendor(null).matchedService ||
                              servicesData.find(
                                (s) =>
                                  s.uuid === service.uuid ||
                                  String(s.id) === String(service.id),
                              );
                            const isNoTravelModal =
                              currentServiceDataForModal?.is_travel_required ===
                              false;
                            const isFloorPlanModal = isFloorPlanService(
                              service.title,
                              service.uuid,
                              service.id,
                              servicesData,
                            );
                            const isMatterportModal = isMatterportService(
                              service.title,
                              service.uuid,
                              service.id,
                              servicesData,
                            );
                            const isSpecialServiceModal =
                              isFloorPlanModal || isMatterportModal;
                            const allowBookingThroughLunchModal =
                              userType === "admin" &&
                              (portalSettings?.allow_booking_through_lunch ??
                                false);

                            const vendorHasNextBookingFlag =
                              isNextBookingSlotOnlyEnabled(vendor);
                            const shouldEnforceForVendor = isSpecialServiceModal
                              ? vendorHasNextBookingFlag
                              : true;
                            const useFullDayModal = isNoTravelModal
                              ? !vendorHasNextBookingFlag
                              : scheduleOverride === 1 &&
                                !(
                                  isSpecialServiceModal &&
                                  vendorHasNextBookingFlag
                                );

                            const selectedDateForModal = dayjs(
                              clickedSlot.start,
                            ).format("YYYY-MM-DD");
                            const otherSlotsForDate = selectedSlots.filter(
                              (s: Slot) =>
                                s.service_id !== service.uuid &&
                                s.date === selectedDateForModal,
                            );

                            let validResult: ValidStartSlotResult;
                            if (useFullDayModal) {
                              const fullDayWH: WorkHours = {
                                start_time: "00:00:00",
                                end_time: "23:59:59",
                                timezone:
                                  propertyTimezone || "America/Vancouver",
                                work_days: [
                                  {
                                    day: dayjs(selectedDateForModal)
                                      .format("ddd")
                                      .toLowerCase(),
                                    start_time: "00:00:00",
                                    end_time: "23:59:59",
                                    is_off: 0,
                                    is_twilight:
                                      vendor.work_hours?.work_days?.find(
                                        (d: any) =>
                                          d.day ===
                                          dayjs(selectedDateForModal)
                                            .format("ddd")
                                            .toLowerCase(),
                                      )?.is_twilight ?? 0,
                                  },
                                ],
                              };
                              validResult = getVendorValidStartSlots(
                                vendor,
                                selectedDateForModal,
                                fullDayWH,
                                AllBookedSlots,
                                otherSlotsForDate,
                                [],
                                [],
                                requiredSlotsForModal,
                                allowBookingThroughLunchModal,
                                shouldEnforceForVendor,
                                service.uuid,
                                selectedSlots,
                                15,
                                isTwilightService,
                                currentServiceDataForModal?.is_travel_required !==
                                  false,
                                destinationAddress,
                              );
                            } else {
                              if (!vendor.work_hours) {
                                toast.error(
                                  "Vendor work hours not configured.",
                                );
                                return;
                              }
                              const vendorTimezone =
                                vendor.work_hours.timezone ||
                                "America/Vancouver";
                              const targetTimezone =
                                propertyTimezone || "America/Vancouver";
                              const convertedWH =
                                convertVendorWorkHoursToPropertyTimezone(
                                  selectedDateForModal,
                                  vendor.work_hours,
                                  vendorTimezone,
                                  targetTimezone,
                                );
                              const convertedBreaks =
                                convertVendorBreaksToPropertyTimezone(
                                  selectedDateForModal,
                                  vendor.additional_breaks || [],
                                  vendorTimezone,
                                  targetTimezone,
                                );
                              validResult = getVendorValidStartSlots(
                                vendor,
                                selectedDateForModal,
                                convertedWH,
                                AllBookedSlots,
                                otherSlotsForDate,
                                convertedBreaks,
                                vendor.calendar_events || [],
                                requiredSlotsForModal,
                                allowBookingThroughLunchModal,
                                shouldEnforceForVendor,
                                service.uuid,
                                selectedSlots,
                                15,
                                isTwilightService,
                                currentServiceDataForModal?.is_travel_required !==
                                  false,
                                destinationAddress,
                              );
                            }

                            const proposed = validResult.proposedSlotsMap.get(
                              clickedSlot.start,
                            );
                            if (proposed && proposed.length > 0) {
                              assignVendorWithLunchCheck(
                                vendor,
                                proposed,
                                true,
                              );
                            } else {
                              toast.error(
                                "Vendor is not available for the full duration starting at this time.",
                              );
                            }
                          }}
                        >
                          <span
                            style={{ backgroundColor: color }}
                            className={`flex h-[16px] w-[5px]`}
                          ></span>
                          <span className="text-[14px] truncate">
                            {vendor.first_name} {vendor.last_name}
                          </span>
                          {vendorModalAdj !== 0 && (
                            <span className="text-blue-600 text-[11px] font-medium shrink-0">
                              ({vendorModalDuration} min)
                            </span>
                          )}
                          {travelTime !== undefined && (
                            <span className="text-gray-500 text-[12px] ml-auto">
                              ({formatTravelTime(travelTime)})
                            </span>
                          )}
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          </div>
        )}
        <style>{customStyles}</style>
      </div>

      {twilightData && isTwilightService && (
        <div className="mt-4 p-3 bg-amber-50 rounded-md border border-amber-200">
          <h4 className="text-sm font-[600] text-amber-900 mb-1 flex items-center gap-1.5">
            <span>🌅</span>
            <span>Twilight Time ({dayjs(currentDate).format("MMM D")})</span>
          </h4>
          <div className="text-xs text-amber-800 font-medium">
            Sunset Window:{" "}
            {twilightData.formatted_window ||
              `${formatTwilightTime(twilightData.sunset, propertyTimezone || "America/Vancouver")} – ${formatTwilightTime(twilightData.civil_twilight_end, propertyTimezone || "America/Vancouver")}`}
          </div>
          <div className="text-xs text-amber-700 mt-1">
            Twilight shoots are scheduled around sunset for optimal lighting.
          </div>
        </div>
      )}
      <ConfirmationDialog
        open={showConfirmDayChange}
        setOpen={(open) => {
          setShowConfirmDayChange(open);
          if (!open) {
            setPendingSelection(null);
          }
        }}
        onConfirm={handleConfirmDayChange}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain((prev) => !prev)}
        title="Change Selected Date?"
        description={`Selecting a slot for this day will remove the previous day selection for ${service.title || "this service"}.`}
      />
      <ConfirmationDialog
        open={showConfirmVendorChange}
        setOpen={(open) => {
          setShowConfirmVendorChange(open);
          if (!open) {
            setPendingVendorAssignment(null);
          }
        }}
        onConfirm={handleConfirmVendorChange}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain((prev) => !prev)}
        title="Change Vendor?"
        description={`Selecting a slot for this vendor will remove the previously selected slots for ${pendingVendorAssignment?.previousVendorName || "the previous vendor"}.`}
      />
      <ConfirmationDialog
        open={showConfirmReplaceSelection}
        setOpen={(open) => {
          setShowConfirmReplaceSelection(open);
          if (!open) {
            setPendingReplaceSelection(null);
          }
        }}
        onConfirm={handleConfirmReplaceSelection}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain((prev) => !prev)}
        title="Replace Selection?"
        description={`Do you want to select slots from ${pendingReplaceSelection?.slotTime} onwards? On clicking confirm, your previous selection for "${service.title}" will be removed.`}
      />
      <ConfirmationDialog
        open={showConfirmDeselect}
        setOpen={(open) => {
          setShowConfirmDeselect(open);
          if (!open) {
            setPendingDeselect(null);
          }
        }}
        onConfirm={handleConfirmDeselect}
        onCancel={handleCancelDeselect}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain((prev) => !prev)}
        dialogType="deselect"
        title="Remove Selection?"
        description={`Did you want to remove the selection? Clicking confirm will remove the selected slots (${pendingDeselect?.slotRangeText || ""}) of ${service.title}.`}
      />
      <ConfirmationDialog
        open={showConfirmTravelOverride}
        setOpen={(open) => {
          setShowConfirmTravelOverride(open);
          if (!open) {
            setPendingTravelOverride(null);
          }
        }}
        onConfirm={() => {
          if (pendingTravelOverride) {
            onEventClick(pendingTravelOverride, true);
          }
          setShowConfirmTravelOverride(false);
          setPendingTravelOverride(null);
        }}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain((prev) => !prev)}
        title="Travel Adjustment Override"
        description="This slot is currently reserved as a Travel Adjustment time for the vendor to travel to this property. Do you want to convert/select it as a Booked Service slot?"
      />
      <ConfirmationDialog
        open={showConfirmUnbookSlot}
        setOpen={(open) => {
          setShowConfirmUnbookSlot(open);
          if (!open) {
            setPendingUnbookSlot(null);
          }
        }}
        onConfirm={handleConfirmUnbookSlot}
        onCancel={() => {
          setShowConfirmUnbookSlot(false);
          setPendingUnbookSlot(null);
        }}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain((prev) => !prev)}
        title="Trim / Unbook Slot?"
        description="Are you sure you want to trim this slot from the previously booked order? The updated schedule will be saved."
      />
      {/* Vendor Break Override confirmation dialog — admin only */}
      <ConfirmationDialog
        open={showConfirmBreakOverride}
        setOpen={(open) => {
          setShowConfirmBreakOverride(open);
          if (!open) setPendingBreakOverride(null);
        }}
        onConfirm={handleConfirmBreakOverride}
        onCancel={() => {
          setShowConfirmBreakOverride(false);
          setPendingBreakOverride(null);
        }}
        hideShowAgain={true}
        title={
          pendingBreakOverride?.isShorterDuration
            ? "Vendor Break Ahead: Shorter Service Duration"
            : "Vendor Break Between Slots: Override & Extend?"
        }
        description={
          pendingBreakOverride
            ? pendingBreakOverride.isShorterDuration
              ? `The vendor has a scheduled break (${pendingBreakOverride.breakLabel}, ${pendingBreakOverride.breakMinutes} min) ahead. Only ${pendingBreakOverride.totalWorkingMinutes} min of service time is available across this window (${pendingBreakOverride.preBreakMinutes} min before break + ${pendingBreakOverride.postBreakMinutes} min after break), which is ${pendingBreakOverride.deficitMinutes} min less than the required ${pendingBreakOverride.requiredDurationMinutes} min service duration. Do you want to override the break and book these available slots with a shorter service duration of ${pendingBreakOverride.totalWorkingMinutes} min (total window: ${pendingBreakOverride.totalSpanMinutes} min including break)?`
              : `The vendor has a scheduled break (${pendingBreakOverride.breakLabel}, ${pendingBreakOverride.breakMinutes} min) between the available slots. Available time before the break is only ${pendingBreakOverride.preBreakMinutes} min (required: ${pendingBreakOverride.requiredDurationMinutes} min). Do you want to override the break? Confirming will select slots equal to Service Duration + Break Time (${pendingBreakOverride.requiredDurationMinutes} min service + ${pendingBreakOverride.breakMinutes} min break = ${pendingBreakOverride.totalSpanMinutes} min total window).`
            : ""
        }
        confirmText={
          pendingBreakOverride?.isShorterDuration
            ? "Book Shorter Duration"
            : "Override & Book"
        }
        cancelText="Cancel"
      />
    </>
  );
}

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  Bug,
  CalendarIcon,
  Check,
  Copy,
  Images,
  Info,
  Loader2,
  MapPin,
} from "lucide-react";
import FloorplanAreasModal from "./FloorplanAreasModal";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import React, { useEffect, useState } from "react";
import { useLoadScript } from "@react-google-maps/api";
import OneDayCalendar, {
  getDistanceColor,
  parseToPropertyTimezone,
} from "./OneDayCalendar";
import {
  getPropertyTimezone,
  PropertyLocation,
  getCachedGeocode,
  geocodeCache,
  fetchBackendTwilightWindow,
  TwilightResponse,
  GetVendors,
  convertVendorWorkHoursToPropertyTimezone,
} from "../orders";
import { toast } from "sonner";
import {
  buildFullAddress,
  buildVendorHomeAddress,
  calculateSunsetWindowForDate,
  DEFAULT_MAX_COMMUTE_MINUTES,
  getTravelDiagnostics,
  getVendorHomeMaxCommuteMinutes,
  getVendorMaxCommuteMinutes,
  isSamePropertyAddress,
  makeTravelPairKey,
  normalizeAddress,
  peekCachedTravelToDestination,
  resolveTravelToDestination,
  roundTravelToSlotBuffer,
} from "@/lib/travelTimeEngine";
import { VendorData } from "../[id]/page";
import { Order } from "../page";
import { useOrderContext, Slot } from "../context/OrderContext";
import VendorWorkCarousel from "./VendorWorkCarousel";
import {
  getEffectiveServiceDuration,
  getVendorServiceTimeAdjustment,
  isDiyPrintService,
  isExactBookedSlotMatch,
  isServiceRequiringTravel,
  validateAgentSlotDuration,
} from "../utils/serviceTimeUtils";
import { Services } from "../../services/page";
import { CleanedProductOption } from "../../services/services";
import { useParams, useSearchParams } from "next/navigation";
import { useAppContext } from "@/app/context/AppContext";
import { useOrganization } from "@/app/context/OrganizationContext";
import { GetTourSettings } from "@/app/dashboard/global-settings/global-settings";
import ConfirmationDialog from "@/components/ConfirmationDialog";
import { isPastBooking } from "@/lib/bookingUtils";

interface Coordinate {
  lat: number;
  lng: number;
}

function isPointInPolygon(point: Coordinate, polygon: Coordinate[]): boolean {
  let inside = false;
  const { lat, lng } = point;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng,
      yi = polygon[i].lat;
    const xj = polygon[j].lng,
      yj = polygon[j].lat;

    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;

    if (intersect) inside = !inside;
  }

  return inside;
}

async function isPropertyInsideVendorArea(
  propertyCoords: Coordinate | null,
  vendor: VendorData,
): Promise<boolean> {
  if (!propertyCoords || !vendor.coordinates) return false;

  try {
    const polygon: Coordinate[] = JSON.parse(
      vendor.coordinates as unknown as string,
    );
    if (!Array.isArray(polygon) || polygon.length < 3) return false;

    return isPointInPolygon(propertyCoords, polygon);
  } catch (err) {
    console.error("Invalid vendor coordinates:", err);
    return false;
  }
}

export interface ScheduleProps {
  invalidServices?: string[];
  bookedServiceDurations?: Record<string, number>;
  bookedServiceOverrides?: Record<string, boolean>;
  bookedServiceSlotKeys?: Record<string, string[]>;
}

const Schedule = ({
  invalidServices = [],
  bookedServiceDurations = {},
  bookedServiceOverrides = {},
  bookedServiceSlotKeys = {},
}: ScheduleProps) => {
  const { organization } = useOrganization();
  const { id } = useParams();
  const orderIdParam = Array.isArray(id) ? id[0] : id;
  const searchParams = useSearchParams();
  const isEdit = searchParams.get("isEdit") === "true";
  const { isLoaded: isGoogleScriptLoaded, loadError: googleScriptError } = useLoadScript({
    id: "google-map-script",
    googleMapsApiKey: process.env.NEXT_PUBLIC_PLACES_API_KEY || "",
    version: "3.64",
  });
  const [googleReady, setGoogleReady] = useState(
    typeof window !== "undefined" && !!window.google?.maps?.DistanceMatrixService,
  );
  const [selectedVendorMap, setSelectedVendorMap] = React.useState<
    Record<string, string | string[]>
  >({});
  const [filteredVendorsByService, setFilteredVendorsByService] = useState<
    Record<string, VendorData[]>
  >({});
  // Vendors with force_service_area=false whose property is OUTSIDE their geofence.
  // These are hidden by default but become available when the admin enables Schedule Override.
  const [overridableVendorsByService, setOverridableVendorsByService] =
    useState<Record<string, VendorData[]>>({});
  const [masterDate, setMasterDate] = useState<Date>(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date;
  });
  const [serviceDates, setServiceDates] = useState<Record<string, Date | null>>(
    {},
  );
  const [vendorDistances, setVendorDistances] = useState<
    Record<string, number>
  >({});
  const [vendorDistanceKm, setVendorDistanceKm] = useState<
    Record<string, number>
  >({});
  const [orgContact, setOrgContact] = useState<{
    phone: string;
    email: string;
  } | null>(null);

  useEffect(() => {
    try {
      const userInfoStr = localStorage.getItem("userInfo");
      if (userInfoStr) {
        const userInfo = JSON.parse(userInfoStr);
        const org = userInfo?.organization || userInfo?.data?.organization;
        if (org) {
          setOrgContact({
            phone: org.contact_phone || org.primary_phone || "",
            email: org.contact_email || org.from_email || org.email || "",
          });
        }
      }
    } catch (e) {
      console.error("Failed to parse userInfo for org contact", e);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isGoogleScriptLoaded && window.google?.maps) {
      if (window.google.maps.DistanceMatrixService) {
        setGoogleReady(true);
        return;
      }
      if (typeof (window.google.maps as any).importLibrary === "function") {
        (window.google.maps as any)
          .importLibrary("routes")
          .then(() => {
            if (window.google?.maps?.DistanceMatrixService) {
              setGoogleReady(true);
            }
          })
          .catch(() => {});
      }
    }

    const interval = setInterval(() => {
      if (window.google?.maps?.DistanceMatrixService) {
        setGoogleReady(true);
        clearInterval(interval);
      }
    }, 300);

    return () => clearInterval(interval);
  }, [isGoogleScriptLoaded]);
  const [selectedVendorForModal, setSelectedVendorForModal] =
    useState<VendorData | null>(null);
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [pendingVendorChange, setPendingVendorChange] = useState<{
    serviceKey: string;
    serviceUuid?: string;
    serviceId?: string | number;
    value: string;
  } | null>(null);
  const [pendingFarVendorSelection, setPendingFarVendorSelection] = useState<{
    serviceKey: string;
    serviceUuid?: string;
    serviceId?: string | number;
    vendor: VendorData;
    value: string;
    travelMins: number;
    distanceKm?: number;
    maxCommuteMins: number;
    vendorAddress: string;
    propertyAddress: string;
    hasExistingSlots: boolean;
  } | null>(null);
  const [isCalculating, setIsCalculating] = useState(true);
  const [propertyLocation, setPropertyLocation] =
    useState<PropertyLocation | null>(null);
  const { userType } = useAppContext();

  const {
    selectedCurrentListing,
    selectedServices,
    setSelectedServices,
    vendorsData,
    setVendorsData,
    ordersData,
    servicesData,
    tempPropertyData,
    selectedSlots,
    setSelectedSlots,
    scheduleOverrideMap,
    setScheduleOverrideMap,
    showAllVendorsMap,
    setShowAllVendorsMap,
    recommendTimeMap,
    setRecommendTimeMap,
    portalSettings,
    setPortalSettings,
    floorplanAreas,
    isBookNowMode,
  } = useOrderContext();

  const isAdmin = (userType as string)?.toLowerCase() === "admin";
  const isAgent =
    (userType as string)?.toLowerCase() === "agent" ||
    (isBookNowMode && !isAdmin);

  const [isFloorplanModalOpen, setIsFloorplanModalOpen] = useState(false);

  useEffect(() => {
    if (vendorsData.length === 0) {
      const token =
        localStorage.getItem("agentToken") || localStorage.getItem("token");
      if (token) {
        GetVendors(token, organization?.slug)
          .then((res: any) => {
            const fetched = Array.isArray(res.data) ? res.data : [];
            if (fetched.length > 0) setVendorsData(fetched);
          })
          .catch((err) =>
            console.log("Error fetching vendors fallback in Schedule:", err),
          );
      }
    }
  }, [vendorsData.length, organization?.slug, setVendorsData]);

  useEffect(() => {
    GetTourSettings()
      .then((res: any) => {
        if (res?.portal_settings) setPortalSettings(res.portal_settings);
        else if (res?.data?.portal_settings)
          setPortalSettings(res.data.portal_settings);
      })
      .catch((err) =>
        console.log("Error fetching global settings in Schedule:", err),
      );
  }, [setPortalSettings]);

  const servicesToSchedule = isEdit
    ? selectedServices.filter(
        (s: any) => String(s?.status || "").toLowerCase() !== "cancelled",
      )
    : selectedServices.filter(
        (s: any) =>
          !s.service_uuid &&
          String(s?.status || "").toLowerCase() !== "cancelled",
      );
  const serviceCount = servicesToSchedule?.length || 0;

  const travelServices = React.useMemo(
    () =>
      (servicesToSchedule || []).filter((s) =>
        isServiceRequiringTravel(s, servicesData),
      ),
    [servicesToSchedule, servicesData],
  );
  const hasAnyTwilightService = React.useMemo(
    () =>
      travelServices.some((svc) => {
        const svcObj = svc as any;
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
          matchedService?.is_twilight === "1",
        );
      }),
    [travelServices, servicesData],
  );
  const nonTravelServices = React.useMemo(
    () =>
      (servicesToSchedule || []).filter(
        (s) => !isServiceRequiringTravel(s, servicesData),
      ),
    [servicesToSchedule, servicesData],
  );

  const [nonTravelAccordion, setNonTravelAccordion] = useState<string>("");
  useEffect(() => {
    if (nonTravelServices.length > 0 && travelServices.length === 0) {
      setNonTravelAccordion("non-travel-services");
    }
  }, [nonTravelServices.length, travelServices.length]);

  const getAvailableNonTravelVendors = React.useCallback(
    (service: any): VendorData[] => {
      const svcUuid = service?.uuid;
      const svcId = service?.id;
      const fromFiltered = svcUuid
        ? filteredVendorsByService[svcUuid]
        : undefined;
      const baseList =
        fromFiltered && fromFiltered.length > 0
          ? [...fromFiltered]
          : vendorsData.filter((v) =>
              v.vendor_services?.some(
                (vs) =>
                  (svcUuid && vs.service?.uuid === svcUuid) ||
                  (svcId && String(vs.service?.id) === String(svcId)),
              ),
            );

      if (
        service?.vendor_id &&
        service.vendor_id !== "all" &&
        service.vendor_id !== "none"
      ) {
        const exists = baseList.some((v) => v.uuid === service.vendor_id);
        if (!exists) {
          const bookedVendor = vendorsData.find(
            (v) => v.uuid === service.vendor_id,
          );
          if (bookedVendor) baseList.push(bookedVendor);
        }
      }
      return baseList;
    },
    [filteredVendorsByService, vendorsData],
  );

  const autoAssignedNonTravelRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!vendorsData.length || !servicesToSchedule.length) return;

    const currentKeys = new Set(
      nonTravelServices.map(
        (s: any, idx: number) => s.uuid || `nontravel-${idx}`,
      ),
    );
    Array.from(autoAssignedNonTravelRef.current).forEach((k) => {
      if (!currentKeys.has(k)) {
        autoAssignedNonTravelRef.current.delete(k);
      }
    });

    const assignmentsToApply: Record<string, string> = {};

    nonTravelServices.forEach((service: any, idx: number) => {
      const key = service.uuid || `nontravel-${idx}`;
      if (autoAssignedNonTravelRef.current.has(key)) return;

      // DIY flyers / tabloids are agent self-service and never auto-assigned to a vendor
      if (isDiyPrintService(service, servicesData)) {
        autoAssignedNonTravelRef.current.add(key);
        return;
      }

      // Preserve existing assignment in Edit mode or if already set
      if (service.vendor_id || (isEdit && service.service_uuid)) {
        autoAssignedNonTravelRef.current.add(key);
        return;
      }

      const availableVendors = getAvailableNonTravelVendors(service);
      autoAssignedNonTravelRef.current.add(key);

      if (availableVendors.length > 0 && availableVendors[0].uuid) {
        assignmentsToApply[key] = availableVendors[0].uuid;
      }
    });

    if (Object.keys(assignmentsToApply).length > 0) {
      setSelectedVendorMap((prev) => ({ ...prev, ...assignmentsToApply }));
      setSelectedServices((prev: any[]) =>
        prev.map((s: any, idx: number) => {
          const key = s.uuid || `nontravel-${idx}`;
          const assignedUuid = assignmentsToApply[key];
          if (assignedUuid && !s.vendor_id) {
            return { ...s, vendor_id: assignedUuid };
          }
          return s;
        }),
      );
    }
  }, [
    vendorsData,
    servicesToSchedule,
    nonTravelServices,
    servicesData,
    isEdit,
    getAvailableNonTravelVendors,
    setSelectedServices,
  ]);

  useEffect(() => {
    if (servicesToSchedule && servicesToSchedule.length > 0) {
      setSelectedVendorMap((prev) => {
        const updated = { ...prev };
        let changed = false;
        servicesToSchedule.forEach((s: any, idx: number) => {
          const key = s.uuid || `service-${idx}`;
          if (s.vendor_id && !updated[key]) {
            updated[key] = s.vendor_id;
            changed = true;
          }
        });
        return changed ? updated : prev;
      });
    }
  }, [servicesToSchedule]);

  const minDate = React.useMemo(() => {
    const nowInPropTz = parseToPropertyTimezone(
      new Date().toISOString(),
      propertyLocation?.timeZoneId || "America/Vancouver",
    );

    if (selectedSlots.length > 0) {
      const slotDates = selectedSlots.map((s) => s.date).filter(Boolean);
      if (slotDates.length > 0) {
        const earliestSlotDate = [...slotDates].sort()[0];
        const [y, m, d] = earliestSlotDate.split("-").map(Number);
        const slotDateObj = new Date(y, m - 1, d);
        const today = new Date(
          nowInPropTz.year(),
          nowInPropTz.month(),
          nowInPropTz.date(),
          0,
          0,
          0,
          0,
        );
        if (slotDateObj < today) {
          return slotDateObj;
        }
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
  }, [portalSettings, propertyLocation?.timeZoneId, selectedSlots]);

  const [twilightData, setTwilightData] = useState<TwilightResponse | null>(
    null,
  );
  const [showLoggerModal, setShowLoggerModal] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);
  const lastAddressRef = React.useRef<string>("");
  const calcRunIdRef = React.useRef<number>(0);
  // Capture the initial selected slots once for edit-mode and tab-navigation vendor force-injection.
  // Using a ref avoids adding selectedSlots to loadAndCalculate's deps, which would
  // trigger the heavy vendor/geofence recalculation on every slot selection.
  const initialEditSlotsRef = React.useRef<Slot[]>([]);
  useEffect(() => {
    if (selectedSlots.length > 0 && initialEditSlotsRef.current.length === 0) {
      initialEditSlotsRef.current = selectedSlots;
    }
  }, [selectedSlots]);

  const addressString = React.useMemo(() => {
    if (selectedCurrentListing) {
      return `${selectedCurrentListing.address}, ${selectedCurrentListing.city}, ${selectedCurrentListing.country}`.replace(
        /,\s*,/g,
        ",",
      );
    }
    if (tempPropertyData) {
      return `${tempPropertyData.address}, ${tempPropertyData.city}, ${tempPropertyData.country}`.replace(
        /,\s*,/g,
        ",",
      );
    }
    return "";
  }, [selectedCurrentListing, tempPropertyData]);

  const fullAddress = React.useMemo(() => {
    if (selectedCurrentListing) {
      return `${selectedCurrentListing.address}, ${selectedCurrentListing.city}, ${selectedCurrentListing.province || ""}, ${selectedCurrentListing.country}`.replace(
        /,\s*,/g,
        ",",
      );
    }
    if (tempPropertyData) {
      return `${tempPropertyData.address}, ${tempPropertyData.city}, ${tempPropertyData.province || ""}, ${tempPropertyData.country}`.replace(
        /,\s*,/g,
        ",",
      );
    }
    return "";
  }, [selectedCurrentListing, tempPropertyData]);

  const canonicalDestinationAddress = React.useMemo(() => {
    if (selectedCurrentListing) {
      return buildFullAddress({
        address: selectedCurrentListing.address,
        city: selectedCurrentListing.city,
        province: selectedCurrentListing.province,
        country: selectedCurrentListing.country,
      });
    }
    if (tempPropertyData) {
      return buildFullAddress({
        address: tempPropertyData.address,
        city: tempPropertyData.city,
        province: tempPropertyData.province,
        country: tempPropertyData.country,
      });
    }
    return "";
  }, [selectedCurrentListing, tempPropertyData]);

  const knownPropertyCoords = React.useMemo(() => {
    const rawLat =
      (selectedCurrentListing as any)?.latitude ??
      tempPropertyData?.latitude;
    const rawLng =
      (selectedCurrentListing as any)?.longitude ??
      tempPropertyData?.longitude;
    if (
      rawLat === null ||
      rawLat === undefined ||
      rawLat === "" ||
      rawLng === null ||
      rawLng === undefined ||
      rawLng === ""
    ) {
      return null;
    }
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const coords = { lat, lng };
    if (addressString) geocodeCache.set(addressString, coords);
    if (fullAddress) geocodeCache.set(fullAddress, coords);
    if (canonicalDestinationAddress) {
      geocodeCache.set(canonicalDestinationAddress, coords);
    }
    return coords;
  }, [
    selectedCurrentListing,
    tempPropertyData,
    addressString,
    fullAddress,
    canonicalDestinationAddress,
  ]);

  const sharedAllBookedSlots = React.useMemo(() => {
    const serviceByKey = new Map<string, any>();
    servicesData.forEach((srv) => {
      if (srv.uuid) serviceByKey.set(srv.uuid, srv);
      if (srv.id !== undefined && srv.id !== null) {
        serviceByKey.set(String(srv.id), srv);
      }
    });
    const vendorByKey = new Map<string, VendorData>();
    vendorsData.forEach((v) => {
      if (v.uuid) vendorByKey.set(v.uuid, v);
      if ((v as any).id !== undefined && (v as any).id !== null) {
        vendorByKey.set(String((v as any).id), v);
      }
    });

    return (
      ordersData
        ?.filter((order: Order) => order.uuid !== orderIdParam)
        .flatMap((order: Order) => {
          const orderFullAddress = buildFullAddress({
            address: order.property_address || order.property?.address || "",
            location: order.property_location || "",
            city: order.property?.city || "",
            province: order.property?.province || (order.property as any)?.state || "",
            country: order.property?.country || "",
          });
          return (order.slots || []).map((s) => {
            const serviceObj = serviceByKey.get(String(s.service_id));
            const vendorObj = vendorByKey.get(String(s.vendor_id));
            return {
              ...s,
              order_id: order.id,
              order_uuid: order.uuid,
              property_address: order.property_address || "",
              property_location: order.property_location || "",
              property_full_address: orderFullAddress,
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
        }) || []
    );
  }, [ordersData, orderIdParam, servicesData, vendorsData]);

  useEffect(() => {
    if (!hasAnyTwilightService) {
      setTwilightData(null);
      return;
    }
    let cancelled = false;
    async function loadTwilight() {
      const formattedDate = format(masterDate, "yyyy-MM-dd");
      const propId = selectedCurrentListing?.uuid;
      const cachedCoords = addressString
        ? geocodeCache.get(addressString) || null
        : null;
      const lat =
        knownPropertyCoords?.lat ??
        cachedCoords?.lat ??
        null;
      const lng =
        knownPropertyCoords?.lng ??
        cachedCoords?.lng ??
        null;
      let result = await fetchBackendTwilightWindow(
        formattedDate,
        propId,
        addressString,
        lat,
        lng,
        propertyLocation?.timeZoneId,
      );
      if (!result) {
        const fallbackWin = calculateSunsetWindowForDate(
          formattedDate,
          lat,
          lng,
          propertyLocation?.timeZoneId || "America/Vancouver",
        );
        result = {
          address: addressString || "",
          coordinates: {
            latitude: lat ?? 49.2827,
            longitude: lng ?? -123.1207,
          },
          date: formattedDate,
          sunrise: `${formattedDate}T06:00:00`,
          sunset: `${formattedDate}T${fallbackWin.sunsetHHmm}:00`,
          civil_twilight_begin: `${formattedDate}T${String(Math.floor(fallbackWin.windowStartMins / 60)).padStart(2, "0")}:${String(fallbackWin.windowStartMins % 60).padStart(2, "0")}:00`,
          civil_twilight_end: `${formattedDate}T${String(Math.floor(fallbackWin.windowEndMins / 60)).padStart(2, "0")}:${String(fallbackWin.windowEndMins % 60).padStart(2, "0")}:00`,
          nautical_twilight_begin: `${formattedDate}T${String(Math.floor(fallbackWin.windowStartMins / 60)).padStart(2, "0")}:${String(fallbackWin.windowStartMins % 60).padStart(2, "0")}:00`,
          nautical_twilight_end: `${formattedDate}T${String(Math.floor(fallbackWin.windowEndMins / 60)).padStart(2, "0")}:${String(fallbackWin.windowEndMins % 60).padStart(2, "0")}:00`,
          window_start: `${String(Math.floor(fallbackWin.windowStartMins / 60)).padStart(2, "0")}:${String(fallbackWin.windowStartMins % 60).padStart(2, "0")}`,
          window_end: `${String(Math.floor(fallbackWin.windowEndMins / 60)).padStart(2, "0")}:${String(fallbackWin.windowEndMins % 60).padStart(2, "0")}`,
          formatted_sunset: fallbackWin.formattedSunset,
          formatted_window: fallbackWin.formattedWindow,
        };
      }
      if (!cancelled && result) setTwilightData(result);
    }
    loadTwilight();
    return () => {
      cancelled = true;
    };
  }, [hasAnyTwilightService, addressString, masterDate, selectedCurrentListing, knownPropertyCoords, propertyLocation?.timeZoneId]);

  useEffect(() => {
    const runId = ++calcRunIdRef.current;

    async function loadAndCalculate() {
      if (!vendorsData.length || !addressString || !servicesData.length) {
        setFilteredVendorsByService({});
        setOverridableVendorsByService({});
        setIsCalculating(false);
        return;
      }

      setIsCalculating(true);

      try {
        const uniqueVendorsMap = new Map<string, VendorData>();
        vendorsData.forEach((v) => {
          if (v.uuid) uniqueVendorsMap.set(v.uuid, v);
        });
        const uniqueVendors = Array.from(uniqueVendorsMap.values());
        const distAddress = canonicalDestinationAddress || fullAddress;

        const propertyCoords =
          knownPropertyCoords ?? (await getCachedGeocode(addressString));
        if (runId !== calcRunIdRef.current) return;

        const slotsToPreserve =
          selectedSlots.length > 0
            ? selectedSlots
            : initialEditSlotsRef.current;

        // Evaluate property geofence at most ONCE per unique vendor rather than once per (service x vendor)
        const vendorGeoStatusMap = new Map<
          string,
          { inside: boolean; canOverride: boolean }
        >();
        await Promise.all(
          uniqueVendors.map(async (vendor) => {
            if (!vendor.uuid) return;
            const enable_service_area = vendor.settings?.enable_service_area;
            const isServiceAreaEnabled =
              enable_service_area === 1 || enable_service_area === true;

            if (!isServiceAreaEnabled) {
              vendorGeoStatusMap.set(vendor.uuid, { inside: true, canOverride: false });
              return;
            }

            const force_service_area = vendor.settings?.force_service_area;
            const isForced =
              force_service_area === 1 || force_service_area === true;

            let hasCoordinates = false;
            try {
              const coords = JSON.parse(
                vendor.coordinates as unknown as string,
              );
              hasCoordinates = Array.isArray(coords) && coords.length >= 3;
            } catch {
              hasCoordinates = false;
            }

            if (isForced) {
              const inside = await isPropertyInsideVendorArea(
                propertyCoords,
                vendor,
              );
              vendorGeoStatusMap.set(vendor.uuid, { inside, canOverride: false });
              return;
            }

            if (!hasCoordinates) {
              vendorGeoStatusMap.set(vendor.uuid, { inside: true, canOverride: false });
              return;
            }

            const inside = await isPropertyInsideVendorArea(
              propertyCoords,
              vendor,
            );
            vendorGeoStatusMap.set(vendor.uuid, { inside, canOverride: !inside });
          }),
        );
        if (runId !== calcRunIdRef.current) return;

        // 1. Filter vendors by service/area using precomputed per-vendor geofence status
        const result: Record<string, VendorData[]> = {};
        const overridable: Record<string, VendorData[]> = {};

        for (const service of servicesData) {
          const vendorsForService = vendorsData.filter((v) =>
            v.vendor_services?.some((vs) => vs.service?.uuid === service.uuid),
          );

          const isTravelReq = isServiceRequiringTravel(service, servicesData);
          if (!isTravelReq) {
            result[service.uuid] = vendorsForService;
            overridable[service.uuid] = [];
            continue;
          }

          const inArea: VendorData[] = [];
          const canOverrideList: VendorData[] = [];
          vendorsForService.forEach((vendor) => {
            const status = vendor.uuid
              ? vendorGeoStatusMap.get(vendor.uuid)
              : undefined;
            if (!status || status.inside) {
              inArea.push(vendor);
            } else if (status.canOverride) {
              canOverrideList.push(vendor);
            }
          });

          result[service.uuid] = inArea;
          overridable[service.uuid] = canOverrideList;
        }

        // ── Force-include previously-booked / assigned vendors ──────────
        for (const service of servicesData) {
          const bookedVendorIds = new Set<string>();

          slotsToPreserve
            .filter(
              (s) =>
                String(s.service_id) === String(service.uuid) ||
                (service.id && String(s.service_id) === String(service.id)),
            )
            .map((s) => s.vendor?.uuid || s.vendor_id)
            .filter(Boolean)
            .forEach((id) => bookedVendorIds.add(id));

          const assignedSvc = servicesToSchedule?.find(
            (s) =>
              s.uuid === service.uuid ||
              (service.id && String(s.id) === String(service.id)),
          );
          if (
            assignedSvc?.vendor_id &&
            assignedSvc.vendor_id !== "all" &&
            assignedSvc.vendor_id !== "none"
          ) {
            bookedVendorIds.add(assignedSvc.vendor_id);
          }

          bookedVendorIds.forEach((vendorId) => {
            const alreadyInResult = (result[service.uuid] ?? []).some(
              (v) => v.uuid === vendorId,
            );
            if (!alreadyInResult) {
              const vendorData = vendorsData.find((v) => v.uuid === vendorId);
              if (vendorData) {
                if (!result[service.uuid]) result[service.uuid] = [];
                result[service.uuid].push(vendorData);
              }
            }
          });
        }

        setFilteredVendorsByService(result);
        setOverridableVendorsByService(overridable);
        // Unblock service calendars immediately once vendor area filtering is ready.
        setIsCalculating(false);

        // Fetch property timezone and warm shared vendor home-to-property distances in parallel.
        const [location] = await Promise.all([
          getPropertyTimezone(fullAddress, propertyCoords),
          uniqueVendors.length > 0 && distAddress && googleReady
            ? calculateAllVendorDistances(distAddress, uniqueVendors)
            : Promise.resolve(),
        ]);
        if (runId !== calcRunIdRef.current) return;

        if (location) {
          setPropertyLocation(location);
        } else {
          console.error("Failed to fetch property timezone");
        }

        lastAddressRef.current = addressString;
      } catch (err) {
        console.error("Error in loadAndCalculate:", err);
      } finally {
        if (runId === calcRunIdRef.current) {
          setIsCalculating(false);
        }
      }
    }

    loadAndCalculate();
    // NOTE: selectedSlots intentionally omitted from deps — see initialEditSlotsRef above.
    // Adding selectedSlots would cause the heavy vendor/geofence recalculation to run on
    // every single slot click, showing a loading spinner on ALL service calendars.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    addressString,
    fullAddress,
    knownPropertyCoords,
    vendorsData,
    servicesData,
    googleReady,
    isEdit,
  ]);

  useEffect(() => {
    if (!selectedSlots.length || !servicesData.length) return;

    const newShowAllVendorsMap: Record<string, 0 | 1> = {};
    const newScheduleOverrideMap: Record<string, 0 | 1> = {};
    const newRecommendTimeMap: Record<string, 0 | 1> = {};
    const newServiceDates: Record<string, Date> = {};
    const newSelectedVendorMap: Record<string, string> = {};
    let earliestDateObj: Date | null = null;

    servicesToSchedule.forEach((service, idx) => {
      const serviceKey = service.uuid || `service-${idx}`;
      const slot = selectedSlots.find(
        (s) =>
          String(s.service_id) === String(service.uuid) ||
          s.service_id === service.uuid,
      );

      if (slot) {
        newShowAllVendorsMap[serviceKey] = slot.show_all_vendors ? 1 : 0;
        newScheduleOverrideMap[serviceKey] = slot.schedule_override ? 1 : 0;
        newRecommendTimeMap[serviceKey] = slot.recommend_time ? 1 : 0;

        if (slot.date) {
          const [y, m, d] = slot.date.split("-").map(Number);
          const slotDate = new Date(y, m - 1, d);
          newServiceDates[serviceKey] = slotDate;
          if (!earliestDateObj || slotDate < earliestDateObj) {
            earliestDateObj = slotDate;
          }
        }

        const vendorId = slot.vendor?.uuid || slot.vendor_id;
        if (vendorId) {
          newSelectedVendorMap[serviceKey] = vendorId;
        }
      }
    });

    setShowAllVendorsMap((prev) => ({ ...prev, ...newShowAllVendorsMap }));
    setScheduleOverrideMap((prev) => ({ ...prev, ...newScheduleOverrideMap }));
    setRecommendTimeMap((prev) => ({ ...prev, ...newRecommendTimeMap }));
    setServiceDates((prev) => ({ ...prev, ...newServiceDates }));
    if (Object.keys(newSelectedVendorMap).length > 0) {
      setSelectedVendorMap((prev) => ({ ...prev, ...newSelectedVendorMap }));
    }
    if (earliestDateObj) {
      setMasterDate(earliestDateObj);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, selectedSlots, servicesData]);

  const formatTravelTime = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (mins === 0) return `${hours} hour${hours > 1 ? "s" : ""}`;
    return `${hours} hour${hours > 1 ? "s" : ""} ${mins} min`;
  };

  async function calculateAllVendorDistances(
    address: string,
    availableVendors: VendorData[],
  ) {
    const cleanDest = normalizeAddress(address);
    if (!cleanDest || availableVendors.length === 0) return;

    const vendorHomePairs: { vendorUUID: string; homeAddress: string }[] = [];
    const seenOrigins = new Map<string, boolean>();

    availableVendors.forEach((vendor) => {
      const homeAddress = normalizeAddress(buildVendorHomeAddress(vendor));
      if (vendor.uuid && homeAddress) {
        vendorHomePairs.push({ vendorUUID: vendor.uuid, homeAddress });
        if (!seenOrigins.has(homeAddress)) {
          seenOrigins.set(homeAddress, true);
        }
      }
    });

    if (vendorHomePairs.length === 0) return;

    const origins = Array.from(seenOrigins.keys()).map((addr) => ({
      address: addr,
      isExternal: false,
      bidirectional: false,
    }));

    // Home/start locations only need one-way (vendor home -> property) travel metrics,
    // cutting Distance Matrix API calls for vendor home addresses in half while still
    // warming the shared travelTimeEngine cache for OneDayCalendar.
    const travelMap = await resolveTravelToDestination(origins, cleanDest);
    const estimatedTimes: Record<string, number> = {};
    const estimatedKm: Record<string, number> = {};

    vendorHomePairs.forEach(({ vendorUUID, homeAddress }) => {
      const forwardKey = makeTravelPairKey(homeAddress, cleanDest);
      const metrics = travelMap.get(forwardKey);
      if (metrics) {
        estimatedTimes[vendorUUID] = Math.ceil(metrics.durationMins);
        if (Number.isFinite(metrics.distanceKm)) {
          estimatedKm[vendorUUID] = metrics.distanceKm;
        }
      }
    });

    if (Object.keys(estimatedTimes).length === 0) return;

    setVendorDistances((prev) => {
      let changed = false;
      for (const [k, v] of Object.entries(estimatedTimes)) {
        if (prev[k] !== v) {
          changed = true;
          break;
        }
      }
      return changed ? { ...prev, ...estimatedTimes } : prev;
    });

    if (Object.keys(estimatedKm).length > 0) {
      setVendorDistanceKm((prev) => {
        let changed = false;
        for (const [k, v] of Object.entries(estimatedKm)) {
          if (prev[k] !== v) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...estimatedKm } : prev;
      });
    }
  }

  const checkVendorBookableForAgent = (
    v: VendorData,
    dateStr: string,
    isTravelReq: boolean,
    srvSlots: Slot[],
    selVendor: string | string[],
    svcScheduleOverride: number = 0,
  ): boolean => {
    if (!isTravelReq) return true;
    if (svcScheduleOverride === 1) return true;
    const globalRestrictHome =
      (portalSettings as any)?.restrict_home_commute ?? true;
    if (!globalRestrictHome) return true;
    if (
      srvSlots.some((s) => (s.vendor?.uuid || s.vendor_id) === v.uuid) ||
      (selVendor &&
        selVendor !== "all" &&
        selVendor !== "none" &&
        v.uuid === selVendor)
    ) {
      return true;
    }
    const homeDist = vendorDistances[v.uuid ?? ""];
    const maxCommute = getVendorHomeMaxCommuteMinutes(v, portalSettings as any);
    if (homeDist !== undefined && homeDist > maxCommute) {
      const destAddr = normalizeAddress(
        canonicalDestinationAddress || fullAddress || "",
      );
      const btbMaxCommute = getVendorMaxCommuteMinutes(
        v,
        portalSettings as any,
      );
      const isOriginWithinBtbLimit = (rawOrigin?: string | null): boolean => {
        const cleanOrigin = normalizeAddress(rawOrigin || "");
        if (!cleanOrigin || !destAddr) return false;
        if (isSamePropertyAddress(cleanOrigin, destAddr)) return true;
        const cached = peekCachedTravelToDestination(
          [{ address: cleanOrigin, bidirectional: false }],
          destAddr,
        );
        if (!cached) return false;
        const metrics = cached.get(makeTravelPairKey(cleanOrigin, destAddr));
        if (!metrics || metrics.isFallback) return false;
        return metrics.durationMins <= btbMaxCommute;
      };

      const hasOrderOnDate = (ordersData || []).some((ord: any) => {
        const orderAddress = buildFullAddress({
          address: ord.property_address || ord.property?.address || "",
          location: ord.property_location || "",
          city: ord.property?.city || "",
          province: ord.property?.province || ord.property?.state || "",
          country: ord.property?.country || "",
        });
        const hasVendorSlotOnDate = (ord.slots || []).some(
          (sl: any) =>
            (sl.vendor?.uuid || sl.vendor_id) === v.uuid &&
            sl.date === dateStr,
        );
        return hasVendorSlotOnDate && isOriginWithinBtbLimit(orderAddress);
      });
      const tz = propertyLocation?.timeZoneId || "America/Vancouver";
      const hasEventOnDate = (v.calendar_events || []).some((ev: any) => {
        if (!ev || ev.status === "cancelled" || !ev.start) return false;
        const eventLocation = normalizeAddress(ev.location || "");
        // Ignore events without an address or outside the vendor's B2B travel limit
        if (!eventLocation || !isOriginWithinBtbLimit(eventLocation)) return false;
        const rawStart = String(ev.start);
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawStart.trim())) {
          return rawStart.trim() === dateStr;
        }
        try {
          const d = new Date(rawStart);
          if (isNaN(d.getTime())) return rawStart.slice(0, 10) === dateStr;
          const localDate = new Intl.DateTimeFormat("en-CA", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(d);
          return localDate === dateStr;
        } catch {
          return rawStart.slice(0, 10) === dateStr;
        }
      });
      const hasSelectedOrderOnDate = selectedSlots.some(
        (sl) =>
          (sl.vendor?.uuid || sl.vendor_id) === v.uuid &&
          sl.date === dateStr,
      );
      return hasOrderOnDate || hasEventOnDate || hasSelectedOrderOnDate;
    }
    return true;
  };

  return (
    <div className="font-alexandria">
      <div className="px-4 md:px-16 py-4 bg-white border-b border-[#EEEEEE]">
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-3 shadow-sm">
          <Info className="w-5 h-5 text-blue-600 shrink-0" />
          <p className="text-[14px] text-blue-800 leading-relaxed font-medium">
            {serviceCount === 1 ? "This service is" : "These services are"}{" "}
            currently held waiting for completion of booking. Your appointment
            is not confirmed until you complete all steps and receive a
            confirmation message. If you do not see the time you are hoping for
            please call or email the office.
          </p>
        </div>
      </div>
      {/* Book-Through-Lunch info banner — admin only, when setting is ON */}
      {userType === "admin" && portalSettings?.allow_booking_through_lunch && (
        <div className="px-4 md:px-16 py-3 bg-white border-b border-[#EEEEEE]">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3 shadow-sm">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[13px] text-amber-800 leading-relaxed">
              <span className="font-semibold">
                Book Through Lunch is enabled.
              </span>{" "}
              If an appointment overlaps a vendor&apos;s lunch break, you will
              be asked to confirm before booking through it. The lunch break
              duration will be added to the total appointment time.
            </p>
          </div>
        </div>
      )}
      {travelServices.length > 0 && (
        <div className="flex justify-between items-center px-4 md:px-16 py-4 border-b border-[#EEEEEE] bg-white">
          <div className="flex items-center gap-4">
            <span className="text-[12px] text-[#7D7D7D]">
              Master Date Selection:
            </span>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant={"outline"}
                  className={cn(
                    "w-[240px] h-[42px] justify-start text-left font-normal bg-[#EEEEEE] border-[#BBBBBB] text-[#7D7D7D]",
                    !masterDate && "text-muted-foreground",
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {masterDate ? (
                    format(masterDate, "PPP")
                  ) : (
                    <span>Pick a date</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="single"
                  selected={masterDate}
                  onSelect={(date) => {
                    if (date) {
                      setMasterDate(date);
                      setServiceDates({}); // Reset individual overrides when master changes
                    }
                  }}
                  disabled={{ before: minDate }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowLoggerModal(true)}
              className="flex items-center gap-1.5 text-xs border-slate-300 text-slate-700 hover:bg-slate-100"
            >
              <Bug className="w-3.5 h-3.5 text-slate-600" />
              <span>Schedule Logger</span>
            </Button>
          )}
        </div>
      )}
      {servicesToSchedule.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center bg-white rounded-lg border border-[#BBBBBB] my-8 mx-4 md:mx-16 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-4">
            <CalendarIcon className="w-8 h-8 text-[#4290E9]" />
          </div>
          <h3 className="text-xl font-semibold text-[#424242] mb-2">
            No Services Selected
          </h3>
          <p className="text-[#7D7D7D] max-w-md mb-4">
            Please go back to the Services step to select services.
          </p>
        </div>
      ) : (
        <>
          {travelServices.length > 0 && (
            <div className="flex flex-col md:grid md:grid-cols-3 gap-8 md:gap-16 text-[#7D7D7D] px-4 md:px-16 py-6 auto-rows-max">
              {(() => {
                return travelServices.map((service, idx) => {
                  const serviceKey = service.uuid || `service-${idx}`;
                  const isTravelRequired = isServiceRequiringTravel(
                    service,
                    servicesData,
                  );
                  const selectedVendor =
                    selectedVendorMap[serviceKey] ??
                    ((service as any).vendor_id || "all");

                  const handleVendorChange = (value: string) => {
                    setSelectedVendorMap((prev) => ({
                      ...prev,
                      [serviceKey]: value,
                    }));
                    setSelectedServices((prev: any[]) =>
                      prev.map((s: any) => {
                        const sKey = s.uuid || s.service_uuid || s.id;
                        if (sKey === serviceKey || s.uuid === service.uuid) {
                          return {
                            ...s,
                            vendor_id:
                              value !== "all" && value !== "none"
                                ? value
                                : undefined,
                          };
                        }
                        return s;
                      }),
                    );
                  };
                  const handleVendorDropdownChange = (value: string) => {
                    if (value === selectedVendor) return;
                    if (
                      isAdmin &&
                      isTravelRequired &&
                      value !== "all" &&
                      value !== "none"
                    ) {
                      const chosenVendor = vendorsData.find(
                        (v) => v.uuid === value,
                      );
                      const travelMins = chosenVendor?.uuid
                        ? vendorDistances[chosenVendor.uuid]
                        : undefined;
                      const maxCommuteMins = chosenVendor
                        ? getVendorHomeMaxCommuteMinutes(
                            chosenVendor,
                            portalSettings as any,
                          )
                        : DEFAULT_MAX_COMMUTE_MINUTES;

                      if (
                        chosenVendor &&
                        travelMins !== undefined &&
                        travelMins > maxCommuteMins
                      ) {
                        setPendingFarVendorSelection({
                          serviceKey,
                          serviceUuid: service.uuid,
                          serviceId: service.id,
                          vendor: chosenVendor,
                          value,
                          travelMins,
                          distanceKm: chosenVendor.uuid
                            ? vendorDistanceKm[chosenVendor.uuid]
                            : undefined,
                          maxCommuteMins,
                          vendorAddress:
                            buildVendorHomeAddress(chosenVendor) || "Not set",
                          propertyAddress:
                            canonicalDestinationAddress ||
                            fullAddress ||
                            addressString,
                          hasExistingSlots: serviceSlots.length > 0,
                        });
                        return;
                      }
                    }
                    if (serviceSlots.length > 0) {
                      setPendingVendorChange({
                        serviceKey,
                        serviceUuid: service.uuid,
                        serviceId: service.id,
                        value,
                      });
                      return;
                    }
                    handleVendorChange(value);
                  };
  const timeStrToMinutes = (timeStr?: string): number | null => {
    if (!timeStr) return null;
    const parts = timeStr.split(":").map(Number);
    if (isNaN(parts[0]) || isNaN(parts[1])) return null;
    return parts[0] * 60 + parts[1];
  };

  const hasSlotsRequiringScheduleOverride = (
    serviceUuid: string | undefined,
    serviceNumericId: string | number | undefined,
    serviceSlots: Slot[],
  ): { requiresOverride: boolean; reason?: string } => {
    if (!serviceSlots.length) return { requiresOverride: false };

    const eligibleVendorIds = new Set(
      (serviceUuid ? (filteredVendorsByService[serviceUuid] ?? []) : [])
        .map((v) => v.uuid)
        .filter((uuid): uuid is string => typeof uuid === "string"),
    );

    const propertyTz = propertyLocation?.timeZoneId || "America/Vancouver";

    for (const slot of serviceSlots) {
      const vendorId = slot.vendor?.uuid || slot.vendor_id;
      if (!vendorId) continue;

      if (!eligibleVendorIds.has(vendorId)) {
        return {
          requiresOverride: true,
          reason:
            "The selected vendor is outside the normal service/travel area. Change to an eligible vendor or select a slot within schedule before turning Schedule Override off.",
        };
      }

      const vendor = vendorsData.find((v) => v.uuid === vendorId);
      if (!vendor?.work_hours || !slot.date) {
        return {
          requiresOverride: true,
          reason:
            "The booked slot is outside the vendor's normal schedule. Please select a slot within the vendor's schedule before turning Schedule Override off, or keep Schedule Override on.",
        };
      }

      const vendorTz = vendor.work_hours.timezone || "America/Vancouver";
      const convertedWH = convertVendorWorkHoursToPropertyTimezone(
        slot.date,
        vendor.work_hours,
        vendorTz,
        propertyTz,
      );

      const [y, m, d] = slot.date.split("-").map(Number);
      const dayOfWeek = format(new Date(y, m - 1, d), "EEE").toLowerCase();
      const daySchedule = convertedWH.work_days?.find(
        (wd) => wd.day === dayOfWeek,
      );

      const isOff =
        daySchedule &&
        (daySchedule.is_off === "1" ||
          daySchedule.is_off === 1 ||
          daySchedule.is_off === true);

      if (isOff) {
        return {
          requiresOverride: true,
          reason:
            "This slot is booked on the vendor's day off. Please select a slot on an active working day before turning Schedule Override off, or keep Schedule Override on.",
        };
      }

      const whStart = timeStrToMinutes(
        daySchedule?.start_time || convertedWH.start_time,
      );
      const whEnd = timeStrToMinutes(
        daySchedule?.end_time || convertedWH.end_time,
      );
      const slotStart = timeStrToMinutes(slot.start_time);
      const slotEnd = timeStrToMinutes(slot.end_time);

      if (
        whStart === null ||
        whEnd === null ||
        slotStart === null ||
        slotEnd === null ||
        slotStart < whStart ||
        slotEnd > whEnd
      ) {
        return {
          requiresOverride: true,
          reason:
            "This slot is booked outside the vendor's normal schedule. Please select a slot within the vendor's schedule before turning Schedule Override off, or keep Schedule Override on.",
        };
      }
    }

    return { requiresOverride: false };
  };

  const showAllVendors = showAllVendorsMap[serviceKey] ?? 0;
  const isAdmin = userType === "admin";
  const scheduleOverride = isAdmin ? (scheduleOverrideMap[serviceKey] ?? 0) : 0;
                  const recommendTime = recommendTimeMap[serviceKey] ?? 0;

                  const currentService = servicesData?.find(
                    (s: Services) =>
                      s.uuid === service.uuid ||
                      (service.id && String(s.id) === String(service.id)),
                  );
                  const productOption = currentService?.product_options?.find(
                    (option: CleanedProductOption) =>
                      (service.option_id &&
                        option.uuid === service.option_id) ||
                      (service.option_id &&
                        String(option.id) === String(service.option_id)),
                  );

                  const serviceSlots = selectedSlots.filter(
                    (s: Slot) =>
                      s.service_id === service.uuid ||
                      String(s.service_id) === String(service.uuid) ||
                      (service.id &&
                        String(s.service_id) === String(service.id)),
                  );
                  const activeVendorId =
                    typeof selectedVendor === "string" &&
                    selectedVendor !== "all" &&
                    selectedVendor !== "none"
                      ? selectedVendor
                      : serviceSlots[0]?.vendor?.uuid ||
                        serviceSlots[0]?.vendor_id;
                  const activeVendor = activeVendorId
                    ? vendorsData.find((v) => v.uuid === activeVendorId)
                    : undefined;
                  const vendorAdjustment = getVendorServiceTimeAdjustment(
                    activeVendor,
                    currentService || service,
                    productOption || service.option_id,
                  );

                  const squareFootage =
                    selectedCurrentListing?.square_footage ||
                    tempPropertyData?.square_footage;
                  const requiredDuration = getEffectiveServiceDuration(
                    productOption,
                    currentService,
                    squareFootage,
                    vendorAdjustment,
                  );

                  const currentDuration = serviceSlots.length * 15;
                  const bookedDuration =
                    (service.uuid
                      ? bookedServiceDurations[service.uuid]
                      : undefined) ??
                    (service.id
                      ? bookedServiceDurations[String(service.id)]
                      : undefined) ??
                    0;
                  const hasBookedOverride = Boolean(
                    (service.uuid
                      ? bookedServiceOverrides[service.uuid]
                      : undefined) ??
                    (service.id
                      ? bookedServiceOverrides[String(service.id)]
                      : undefined),
                  );
                  const bookedSlotKeys =
                    (service.uuid
                      ? bookedServiceSlotKeys[service.uuid]
                      : undefined) ??
                    (service.id
                      ? bookedServiceSlotKeys[String(service.id)]
                      : undefined);
                  const isExactBookedSlot = isExactBookedSlotMatch(
                    serviceSlots,
                    bookedSlotKeys,
                  );
                  const slotValidation = validateAgentSlotDuration({
                    currentDuration,
                    requiredDuration,
                    bookedDuration,
                    hasBookedOverride,
                    isExactBookedSlot,
                    isEdit,
                    isAdmin,
                    hasSelectedSlots: serviceSlots.length > 0,
                  });
                  const minRequiredDuration =
                    slotValidation.minRequiredDuration;
                  const isUnderMinDuration =
                    isAgent &&
                    isTravelRequired &&
                    serviceSlots.length > 0 &&
                    !slotValidation.isValid;
                  const isVendorAssigned = Boolean(
                    selectedVendor &&
                    selectedVendor !== "all" &&
                    selectedVendor !== "none",
                  );

                  const isFullyScheduled = !isTravelRequired
                    ? isVendorAssigned
                    : isAdmin
                      ? serviceSlots.length > 0
                      : slotValidation.isValid;

                  const isInvalid = !isTravelRequired
                    ? !isVendorAssigned &&
                      (invalidServices.includes(service.uuid || "") ||
                        (service.id &&
                          invalidServices.includes(String(service.id))))
                    : isAdmin
                      ? serviceSlots.length === 0 &&
                        invalidServices.includes(service.uuid || "")
                      : invalidServices.includes(service.uuid || "");

                  const isPastDate =
                    isEdit &&
                    isTravelRequired &&
                    isPastBooking({ slots: serviceSlots });

                  const sTitle = (
                    service.title ||
                    currentService?.name ||
                    ""
                  ).toLowerCase();
                  const sCat = (
                    currentService?.category?.name || ""
                  ).toLowerCase();
                  const isFloorPlanService =
                    sTitle.includes("floor plan") ||
                    sTitle.includes("floorplan") ||
                    sCat.includes("floor plan");

                  return (
                    <React.Fragment key={idx}>
                      <div
                        className={cn(
                          "flex flex-col gap-4 p-4 rounded-lg border transition-all",
                          isInvalid
                            ? "border-red-500 bg-red-50/30"
                            : "border-transparent",
                          isPastDate && !isAdmin
                            ? "pointer-events-none opacity-60 bg-gray-50 bg-opacity-50"
                            : "",
                        )}
                      >
                        {isPastDate && !isAdmin && (
                          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md">
                            <Info className="w-4 h-4 text-amber-600 shrink-0" />
                            <p className="text-[11px] text-amber-800 leading-snug">
                              This appointment is in the past and cannot be
                              rescheduled by an agent. Please contact an admin.
                            </p>
                          </div>
                        )}
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px]">
                              {isTravelRequired
                                ? `Select Service Time (${idx + 1} of ${servicesToSchedule?.length})`
                                : `Select Service Vendor (${idx + 1} of ${servicesToSchedule?.length})`}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-[16px] font-[700] max-w-[200px] truncate">
                                {service.title}
                              </p>
                            </div>
                            <p className="text-[12px]">
                              Approx. Duration <br />
                              <span className="text-[16px] font-[700] block min-h-[24px]">
                                {isTravelRequired ? (
                                  (() => {
                                    const isCalculated =
                                      !productOption?.service_duration ||
                                      Number(productOption.service_duration) ===
                                        0 ||
                                      (Boolean(squareFootage) &&
                                        (squareFootage ?? 0) > 2000);

                                    return (
                                      <>
                                        {requiredDuration} Minutes
                                        {isCalculated && (
                                          <span className="text-[10px] font-[400] text-gray-500 block mt-1">
                                            (Calculated based on property size)
                                          </span>
                                        )}
                                        {vendorAdjustment !== 0 && (
                                          <span className="text-[10px] font-[400] text-blue-600 block mt-0.5">
                                            (
                                            {vendorAdjustment < 0
                                              ? `Reduced by ${Math.abs(vendorAdjustment)} mins`
                                              : `Increased by ${vendorAdjustment} mins`}{" "}
                                            for {activeVendor?.first_name}{" "}
                                            {activeVendor?.last_name})
                                          </span>
                                        )}
                                      </>
                                    );
                                  })()
                                ) : (
                                  <>
                                    Direct Service
                                    <span className="text-[10px] font-[400] text-gray-500 block mt-1">
                                      (No travel required)
                                    </span>
                                  </>
                                )}
                              </span>
                            </p>
                            {isFloorPlanService && (
                              <div className="mt-2.5 pt-2 border-t border-dashed border-gray-200">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setIsFloorplanModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer shadow-xs"
                                >
                                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                                  {floorplanAreas.length > 0
                                    ? `Other Areas to Measure (${floorplanAreas.length})`
                                    : `+ Add Other Areas to Measure`}
                                </button>
                                {floorplanAreas.length > 0 && (
                                  <p
                                    className="text-[11px] text-gray-600 mt-1 line-clamp-1"
                                    title={floorplanAreas.join(", ")}
                                  >
                                    <span className="font-semibold text-gray-700">
                                      Other Areas:
                                    </span>{" "}
                                    {floorplanAreas.join(", ")}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                          <div
                            className={cn(
                              "shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition-colors shadow-xs",
                              isFullyScheduled
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : isTravelRequired
                                  ? "bg-gray-100 text-gray-600 border border-gray-200"
                                  : "bg-amber-50 text-amber-700 border border-amber-300/80",
                            )}
                          >
                            {isFullyScheduled ? (
                              <>
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                {isTravelRequired
                                  ? "Scheduled"
                                  : "Vendor Assigned"}
                              </>
                            ) : (
                              <>
                                <span
                                  className={cn(
                                    "w-1.5 h-1.5 rounded-full shrink-0",
                                    isTravelRequired
                                      ? "bg-gray-400"
                                      : "bg-amber-500",
                                  )}
                                />
                                {isTravelRequired
                                  ? "Pending"
                                  : "Vendor Required"}
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col gap-4">
                          {userType === "admin" && (
                            <div className="flex flex-col gap-4">
                              {/* <div className="flex justify-start gap-6 items-center">
                                                    <Switch
                                                        id={`show-all-vendors-${idx}`}
                                                        checked={!!showAllVendors}
                                                        onCheckedChange={(checked) =>
                                                            setShowAllVendorsMap((prev) => ({
                                                                ...prev,
                                                                [serviceKey]: checked ? 1 : 0,
                                                            }))
                                                        }
                                                        className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                                                    />
                                                    <label htmlFor={`show-all-vendors-${idx}`} className="text-[12px] cursor-pointer">Show all Vendors Regardless of Travel Time</label>
                                                </div> */}
                              <div className="flex justify-start gap-6 items-center">
                                <Switch
                                  id={`schedule-override-${idx}`}
                                  checked={!!scheduleOverride}
                                  onCheckedChange={(checked) => {
                                    if (!checked) {
                                      const check = hasSlotsRequiringScheduleOverride(
                                        service.uuid,
                                        service.id,
                                        serviceSlots,
                                      );
                                      if (check.requiresOverride) {
                                        toast.warning(
                                          check.reason ||
                                            "This slot is booked outside the vendor's normal schedule. Please select a slot within the vendor's schedule before turning Schedule Override off, or keep Schedule Override on.",
                                        );
                                        return;
                                      }
                                    }

                                    const nextVal: 0 | 1 = checked ? 1 : 0;
                                    setScheduleOverrideMap((prev) => ({
                                      ...prev,
                                      [serviceKey]: nextVal,
                                    }));
                                    setSelectedSlots((prev) =>
                                      prev.map((slot) => {
                                        const matchesService =
                                          String(slot.service_id) ===
                                            String(service.uuid) ||
                                          (service.id &&
                                            String(slot.service_id) ===
                                              String(service.id));
                                        return matchesService
                                          ? { ...slot, schedule_override: nextVal }
                                          : slot;
                                      }),
                                    );
                                  }}
                                  className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                                />
                                <label
                                  htmlFor={`schedule-override-${idx}`}
                                  className="text-[12px] cursor-pointer"
                                >
                                  Schedule Override
                                </label>
                              </div>
                            </div>
                          )}
                          {isTravelRequired && (
                            <div className="flex justify-start gap-6 items-center">
                              <Switch
                                id={`recommend-time-${idx}`}
                                checked={!!recommendTime}
                                onCheckedChange={(checked) => {
                                  setRecommendTimeMap((prev) => ({
                                    ...prev,
                                    [serviceKey]: checked ? 1 : 0,
                                  }));

                                  // Keep "all" selected when enabling Recommend Best Time so the
                                  // multi-day engine evaluates all eligible vendors for closest appointments.
                                  if (!checked && !serviceSlots.length) {
                                    setSelectedVendorMap((prev) => ({
                                      ...prev,
                                      [serviceKey]: "all",
                                    }));
                                  }
                                }}
                                className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                              />
                              <label
                                htmlFor={`recommend-time-${idx}`}
                                className="text-[12px] cursor-pointer"
                              >
                                Recommend Best Time
                              </label>
                            </div>
                          )}
                        </div>
                        <div>
                          {(() => {
                            const overridableVendors = service.uuid
                              ? (overridableVendorsByService[service.uuid] ??
                                [])
                              : [];
                            const hasOverridable =
                              overridableVendors.length > 0;
                            // When override is ON, merge filtered + overridable vendors
                            const visibleVendors = service.uuid
                              ? [
                                  ...(filteredVendorsByService[service.uuid] ??
                                    []),
                                  ...(scheduleOverride === 1
                                    ? overridableVendors
                                    : []),
                                ]
                              : [];
                            const overridableUUIDs = new Set(
                              overridableVendors.map((v) => v.uuid),
                            );
                            const visibleUUIDs = new Set(
                              visibleVendors.map((v) => v.uuid),
                            );

                            // Also guarantee any vendor who is already booked in serviceSlots or assigned to this service is included
                            const bookedVendorsForService = vendorsData.filter(
                              (v) =>
                                (serviceSlots.some(
                                  (s) =>
                                    (s.vendor?.uuid || s.vendor_id) === v.uuid,
                                ) ||
                                  (selectedVendor &&
                                    selectedVendor !== "all" &&
                                    selectedVendor !== "none" &&
                                    v.uuid === selectedVendor)) &&
                                !visibleUUIDs.has(v.uuid),
                            );
                            const vDateStr = format(
                              serviceDates[serviceKey] || masterDate,
                              "yyyy-MM-dd",
                            );
                            const allVisibleVendors = [
                              ...visibleVendors,
                              ...bookedVendorsForService,
                            ].filter((v) =>
                              checkVendorBookableForAgent(
                                v,
                                vDateStr,
                                isTravelRequired,
                                serviceSlots,
                                selectedVendor,
                                scheduleOverride,
                              ),
                            );
                            const allVisibleUUIDs = new Set(
                              allVisibleVendors.map((v) => v.uuid),
                            );

                            // Issue 2: When Schedule Override is ON, compute vendors who don't
                            // offer this service at all (not in filteredVendors or overridable).
                            const nonServiceVendors: VendorData[] =
                              scheduleOverride === 1
                                ? vendorsData.filter(
                                    (v) =>
                                      v.uuid && !allVisibleUUIDs.has(v.uuid),
                                  )
                                : [];

                            const noVendors =
                              !isCalculating &&
                              !!service.uuid &&
                              allVisibleVendors.length === 0 &&
                              nonServiceVendors.length === 0;

                            return (
                              <>
                                {/* Show override hint when there are overridable vendors and override is OFF */}
                                {!isCalculating &&
                                  hasOverridable &&
                                  scheduleOverride === 0 &&
                                  userType === "admin" &&
                                  (
                                    filteredVendorsByService[
                                      service.uuid ?? ""
                                    ] ?? []
                                  ).length === 0 && (
                                    <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md">
                                      <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                      <p className="text-[11px] text-amber-700 leading-snug">
                                        <span className="font-semibold">
                                          {overridableVendors.length} vendor
                                          {overridableVendors.length > 1
                                            ? "s are"
                                            : " is"}{" "}
                                          available outside their service area.
                                        </span>{" "}
                                        Enable{" "}
                                        <span className="font-semibold">
                                          Schedule Override
                                        </span>{" "}
                                        to include them.
                                      </p>
                                    </div>
                                  )}
                                {/* Show hint that override will reveal non-service vendors */}
                                {!isCalculating &&
                                  scheduleOverride === 0 &&
                                  userType === "admin" &&
                                  allVisibleVendors.length === 0 &&
                                  !hasOverridable &&
                                  vendorsData.length > 0 && (
                                    <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md">
                                      <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                      <p className="text-[11px] text-amber-700 leading-snug">
                                        <span className="font-semibold">
                                          No vendors offer this service in the
                                          area.
                                        </span>{" "}
                                        Enable{" "}
                                        <span className="font-semibold">
                                          Schedule Override
                                        </span>{" "}
                                        to assign any vendor.
                                      </p>
                                    </div>
                                  )}
                                <Select
                                  value={
                                    noVendors
                                      ? "none"
                                      : typeof selectedVendor === "string"
                                        ? selectedVendor
                                        : "all"
                                  }
                                  onValueChange={handleVendorDropdownChange}
                                  disabled={noVendors}
                                >
                                  <SelectTrigger
                                    className={cn(
                                      "w-full h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB] mt-[12px]",
                                      noVendors &&
                                        "border-red-500 text-red-500 font-semibold",
                                    )}
                                  >
                                    {noVendors ? (
                                      "No vendor available"
                                    ) : (
                                      <SelectValue placeholder="Select Vendor" />
                                    )}
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="all">
                                      All Vendors
                                    </SelectItem>
                                    {isCalculating ? (
                                      <SelectItem value="loading" disabled>
                                        <div className="flex items-center gap-2">
                                          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                                          <span>
                                            Calculating travel times &amp;
                                            vendors...
                                          </span>
                                        </div>
                                      </SelectItem>
                                    ) : (
                                      <>
                                        {/* Group 1: vendors offering the service (in-area + overridable + booked) */}
                                        {allVisibleVendors.length > 0 && (
                                          <SelectGroup>
                                            {scheduleOverride === 1 && (
                                              <SelectLabel className="text-[10px] text-gray-500 font-semibold uppercase tracking-wide px-2 py-1">
                                                Offering This Service
                                              </SelectLabel>
                                            )}
                                            {[...allVisibleVendors]
                                              .map((vendor) => {
                                                const vDate = format(
                                                  serviceDates[serviceKey] ||
                                                    masterDate,
                                                  "yyyy-MM-dd",
                                                );
                                                const isAlreadyOnOrder =
                                                  selectedSlots.some(
                                                    (s) =>
                                                      (s.vendor?.uuid ||
                                                        s.vendor_id) ===
                                                        vendor.uuid &&
                                                      s.date === vDate &&
                                                      String(s.service_id) !==
                                                        String(service.uuid) &&
                                                      (!service.id ||
                                                        String(s.service_id) !==
                                                          String(service.id)),
                                                  );
                                                const effectiveTravel =
                                                  isAlreadyOnOrder
                                                    ? 0
                                                    : vendorDistances[
                                                        vendor.uuid ?? ""
                                                      ];
                                                return {
                                                  vendor,
                                                  travelTime: effectiveTravel,
                                                };
                                              })
                                              .sort((a, b) => {
                                                const timeA =
                                                  a.travelTime ?? Infinity;
                                                const timeB =
                                                  b.travelTime ?? Infinity;
                                                return timeA - timeB;
                                              })
                                              .map(
                                                (
                                                  {
                                                    vendor,
                                                    travelTime,
                                                  },
                                                  vidx,
                                                ) => {
                                                  const color =
                                                    getDistanceColor(
                                                      travelTime,
                                                    );
                                                const isOverride =
                                                  overridableUUIDs.has(
                                                    vendor.uuid,
                                                  );
                                                // Check if vendor actually offers this service (for edit-mode force-injected vendors)
                                                const offersService =
                                                  vendor.vendor_services?.some(
                                                    (vs: any) =>
                                                      vs.service?.uuid ===
                                                      service.uuid,
                                                  ) ?? false;
                                                return (
                                                  <SelectItem
                                                    className="flex justify-between text-nowrap"
                                                    key={`svc-${vidx}`}
                                                    value={vendor.uuid ?? ""}
                                                  >
                                                    <div className="flex items-center gap-2 text-nowrap truncate">
                                                      {isAdmin && (
                                                        <span
                                                          className="w-2 h-4"
                                                          style={{
                                                            backgroundColor:
                                                              color,
                                                          }}
                                                        />
                                                      )}
                                                      {!offersService && (
                                                        <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                                                      )}
                                                      <span>
                                                        {vendor.first_name}{" "}
                                                        {vendor.last_name}
                                                      </span>
                                                      {isOverride && (
                                                        <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-300 rounded px-1 py-0.5 leading-none">
                                                          Outside Area
                                                        </span>
                                                      )}
                                                      {!offersService && (
                                                        <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-300 rounded px-1 py-0.5 leading-none">
                                                          Not Offering
                                                        </span>
                                                      )}
                                                      {isAdmin &&
                                                        travelTime !==
                                                          undefined && (
                                                        <span className="text-gray-500 text-[12px] ml-1">
                                                          (
                                                          {formatTravelTime(
                                                            travelTime,
                                                          )}
                                                          )
                                                        </span>
                                                      )}
                                                    </div>
                                                  </SelectItem>
                                                );
                                              })}
                                          </SelectGroup>
                                        )}

                                        {/* Group 2: vendors NOT offering this service (only when Override is ON) */}
                                        {nonServiceVendors.length > 0 && (
                                          <>
                                            {allVisibleVendors.length > 0 && (
                                              <SelectSeparator />
                                            )}
                                            <SelectGroup>
                                              <SelectLabel className="text-[10px] text-amber-600 font-semibold uppercase tracking-wide px-2 py-1 flex items-center gap-1">
                                                <AlertTriangle className="w-3 h-3" />
                                                Not Offering This Service
                                              </SelectLabel>
                                              {[...nonServiceVendors]
                                                .sort((a, b) => {
                                                  const timeA =
                                                    vendorDistances[
                                                      a.uuid ?? ""
                                                    ] ?? Infinity;
                                                  const timeB =
                                                    vendorDistances[
                                                      b.uuid ?? ""
                                                    ] ?? Infinity;
                                                  return timeA - timeB;
                                                })
                                                .map((vendor, vidx) => {
                                                  const travelTime =
                                                    vendorDistances[
                                                      vendor.uuid ?? ""
                                                    ];
                                                  const color =
                                                    getDistanceColor(
                                                      travelTime,
                                                    );
                                                  return (
                                                    <SelectItem
                                                      className="flex justify-between text-nowrap"
                                                      key={`nsvc-${vidx}`}
                                                      value={vendor.uuid ?? ""}
                                                    >
                                                      <div className="flex items-center gap-2 text-nowrap truncate">
                                                        {isAdmin && (
                                                          <span
                                                            className="w-2 h-4"
                                                            style={{
                                                              backgroundColor:
                                                                color,
                                                            }}
                                                          />
                                                        )}
                                                        <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                                                        <span>
                                                          {vendor.first_name}{" "}
                                                          {vendor.last_name}
                                                        </span>
                                                        {isAdmin &&
                                                          travelTime !==
                                                            undefined && (
                                                          <span className="text-gray-500 text-[12px] ml-1">
                                                            (
                                                            {formatTravelTime(
                                                              travelTime,
                                                            )}
                                                            )
                                                          </span>
                                                        )}
                                                      </div>
                                                    </SelectItem>
                                                  );
                                                })}
                                            </SelectGroup>
                                          </>
                                        )}

                                        {/* Fallback when truly no vendors */}
                                        {allVisibleVendors.length === 0 &&
                                          nonServiceVendors.length === 0 && (
                                            <SelectItem value="none" disabled>
                                              No vendors available for this
                                              service in the selected area
                                            </SelectItem>
                                          )}
                                      </>
                                    )}
                                  </SelectContent>
                                </Select>
                                {noVendors && (
                                  <div className="mt-3 px-3 py-2.5 bg-red-50 border border-red-200 rounded-md space-y-2">
                                    <div className="flex items-start gap-2">
                                      <Info className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                                      <p className="text-[11px] text-red-700 leading-snug">
                                        <span className="font-semibold">
                                          No vendors available.
                                        </span>{" "}
                                        {portalSettings?.show_org_details_on_empty_schedule &&
                                        orgContact ? (
                                          <>
                                            Please contact us at{" "}
                                            <span className="font-semibold">
                                              {orgContact.phone || ""}
                                            </span>{" "}
                                            {orgContact.email ? `or ` : ""}
                                            <span className="font-semibold">
                                              {orgContact.email || ""}
                                            </span>{" "}
                                            to schedule this service.
                                          </>
                                        ) : (
                                          "No vendor is available to perform this service for the selected property."
                                        )}
                                      </p>
                                    </div>
                                    {isAgent &&
                                      service.payment_status?.toUpperCase() !==
                                        "PAID" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedServices((prev: any[]) =>
                                              prev.filter(
                                                (s: any) =>
                                                  !(
                                                    (service.uuid &&
                                                      s.uuid === service.uuid) ||
                                                    (service.id &&
                                                      String(s.id) ===
                                                        String(service.id))
                                                  ),
                                              ),
                                            );
                                            setSelectedSlots((prev: Slot[]) =>
                                              prev.filter(
                                                (sl: Slot) =>
                                                  !(
                                                    (service.uuid &&
                                                      String(sl.service_id) ===
                                                        String(service.uuid)) ||
                                                    (service.id &&
                                                      String(sl.service_id) ===
                                                        String(service.id))
                                                  ),
                                              ),
                                            );
                                          }}
                                          className="text-[11px] font-semibold text-red-700 hover:text-red-900 underline cursor-pointer"
                                        >
                                          Remove Service from Order
                                        </button>
                                      )}
                                  </div>
                                )}
                              </>
                            );
                          })()}

                          {/* SELECTED VENDOR DISPLAY */}
                          <div className="mt-3 flex flex-col gap-2">
                            {selectedVendor !== "all"
                              ? (() => {
                                  const allVisible = service.uuid
                                    ? [
                                        ...(filteredVendorsByService[
                                          service.uuid
                                        ] ?? []),
                                        ...(scheduleOverride === 1
                                          ? (overridableVendorsByService[
                                              service.uuid
                                            ] ?? [])
                                          : []),
                                      ]
                                    : [];
                                  const vendor = allVisible.find(
                                    (v) => v.uuid === selectedVendor,
                                  );
                                  if (!vendor) return null;

                                  return (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setSelectedVendorForModal(vendor);
                                        setIsVendorModalOpen(true);
                                      }}
                                      className="w-full text-blue-600 border-blue-200 hover:bg-blue-50 hover:text-blue-700 flex gap-2 items-center justify-center mt-2 capitalize"
                                    >
                                      <Images className="w-4 h-4" />
                                      {`View Portfolio`}
                                    </Button>
                                  );
                                })()
                              : null}
                          </div>

                          {isTravelRequired && (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button
                                  variant={"outline"}
                                  className={cn(
                                    "w-full h-[42px] justify-start text-left font-normal bg-[#EEEEEE] border-[#BBBBBB] text-[#7D7D7D] mt-3",
                                  )}
                                >
                                  <CalendarIcon className="mr-2 h-4 w-4" />
                                  {serviceDates[serviceKey] || masterDate ? (
                                    format(
                                      serviceDates[serviceKey] || masterDate,
                                      "PPP",
                                    )
                                  ) : (
                                    <span>Pick a date</span>
                                  )}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-auto p-0"
                                align="end"
                              >
                                <Calendar
                                  mode="single"
                                  selected={
                                    serviceDates[serviceKey] || masterDate
                                  }
                                  onSelect={(date) => {
                                    if (date) {
                                      setServiceDates((prev) => ({
                                        ...prev,
                                        [serviceKey]: date,
                                      }));
                                    }
                                  }}
                                  disabled={{ before: minDate }}
                                  initialFocus
                                />
                              </PopoverContent>
                            </Popover>
                          )}

                          {isVendorModalOpen && selectedVendorForModal && (
                            <VendorWorkCarousel
                              open={isVendorModalOpen}
                              setOpen={setIsVendorModalOpen}
                              images={
                                selectedVendorForModal?.portfolio_images ?? []
                              }
                              title={`${selectedVendorForModal.first_name} ${selectedVendorForModal.last_name}'s Work`}
                            />
                            // <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                            //     <div className="bg-white p-6 rounded-lg w-[400px] shadow-lg">
                            //         <h2 className="text-xl font-semibold mb-4">
                            //             {selectedVendorForModal.first_name} {selectedVendorForModal.last_name}
                            //         </h2>

                            //         <p className="text-sm text-gray-600 mb-4">
                            //             Vendor UUID: {selectedVendorForModal.uuid}
                            //         </p>

                            //         <button
                            //             onClick={() => setIsVendorModalOpen(false)}
                            //             className="mt-4 px-4 py-2 bg-blue-600 text-white rounded"
                            //         >
                            //             Close
                            //         </button>
                            //     </div>
                            // </div>
                          )}

                          {serviceSlots.length > 0 && (
                            <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-lg flex flex-col gap-1 text-[12px] text-green-855 font-raleway font-semibold">
                              <p className="font-bold text-green-900 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                                Selected Appointment:
                              </p>
                              {(() => {
                                const slotsByDate: Record<string, Slot[]> = {};
                                serviceSlots.forEach((slot) => {
                                  if (!slotsByDate[slot.date]) {
                                    slotsByDate[slot.date] = [];
                                  }
                                  slotsByDate[slot.date].push(slot);
                                });

                                return Object.entries(slotsByDate).map(
                                  ([dateStr, slots]) => {
                                    slots.sort((a, b) =>
                                      a.start_time.localeCompare(b.start_time),
                                    );
                                    const mergedRanges: {
                                      start: string;
                                      end: string;
                                    }[] = [];
                                    if (slots.length > 0) {
                                      let currentRange = {
                                        start: slots[0].start_time,
                                        end: slots[0].end_time,
                                      };
                                      for (let i = 1; i < slots.length; i++) {
                                        const slot = slots[i];
                                        if (
                                          slot.start_time === currentRange.end
                                        ) {
                                          currentRange.end = slot.end_time;
                                        } else {
                                          mergedRanges.push(currentRange);
                                          currentRange = {
                                            start: slot.start_time,
                                            end: slot.end_time,
                                          };
                                        }
                                      }
                                      mergedRanges.push(currentRange);
                                    }

                                    const formattedDate = dateStr
                                      ? new Date(
                                          `${dateStr}T00:00:00`,
                                        ).toLocaleDateString("en-US", {
                                          year: "numeric",
                                          month: "long",
                                          day: "numeric",
                                        })
                                      : "";

                                    const formatTime = (time: string) => {
                                      const [h, m] = time.split(":");
                                      const hour = parseInt(h);
                                      const meridian = hour >= 12 ? "PM" : "AM";
                                      const formattedHour = hour % 12 || 12;
                                      return `${formattedHour}:${m} ${meridian}`;
                                    };

                                    return mergedRanges.map((range, rIdx) => {
                                      const startTime = range.start
                                        ? formatTime(range.start)
                                        : "";
                                      const endTime = range.end
                                        ? formatTime(range.end)
                                        : "";
                                      return (
                                        <div
                                          key={`${dateStr}-${rIdx}`}
                                          className="pl-3.5 text-green-700 font-medium text-[13px]"
                                        >
                                          {formattedDate} | {startTime} -{" "}
                                          {endTime}
                                        </div>
                                      );
                                    });
                                  },
                                );
                              })()}
                            </div>
                          )}

                          <div className="mt-[20px]">
                            {(() => {
                              if (!isTravelRequired) {
                                return (
                                  <div className="flex flex-col items-center justify-center p-6 bg-slate-50/80 rounded-xl border border-dashed border-slate-300 text-center gap-2.5 my-2">
                                    <div className="w-9 h-9 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                                      <Info className="w-5 h-5" />
                                    </div>
                                    <p className="text-[13px] font-semibold text-slate-800">
                                      Direct Service Fulfillment
                                    </p>
                                    <p className="text-[12px] text-slate-600 leading-relaxed max-w-xs">
                                      Please select an assigned vendor for this
                                      service using the dropdown above. Since
                                      this service does not require on-site
                                      travel, calendar time slots are not
                                      required.
                                    </p>
                                  </div>
                                );
                              }

                              // Issue 1 Fix: For past-date bookings, always render the calendar
                              // so previously-booked slots show as selected (read-only).
                              // For current/future dates with no vendors, show the error block.
                              const svcUuid = service.uuid ?? "";
                              const hasAnyVendor = !svcUuid
                                ? false
                                : (filteredVendorsByService[svcUuid] ?? [])
                                    .length > 0 ||
                                  serviceSlots.length > 0 ||
                                  isVendorAssigned ||
                                  (scheduleOverride === 1 &&
                                    (overridableVendorsByService[svcUuid] ?? [])
                                      .length > 0) ||
                                  (scheduleOverride === 1 &&
                                    vendorsData.some((v) => {
                                      const visUUIDs = new Set(
                                        [
                                          ...(filteredVendorsByService[
                                            svcUuid
                                          ] ?? []),
                                          ...(overridableVendorsByService[
                                            svcUuid
                                          ] ?? []),
                                        ].map((x) => x.uuid),
                                      );
                                      return v.uuid && !visUUIDs.has(v.uuid);
                                    }));

                              if (
                                !isPastDate &&
                                !isCalculating &&
                                svcUuid &&
                                !hasAnyVendor
                              )
                                return (
                                  <div className="flex flex-col items-center justify-center p-6 border border-red-200 bg-red-50/50 rounded-lg text-center gap-4">
                                    <Info className="w-8 h-8 text-red-500 animate-bounce" />
                                    <div className="text-[14px] text-red-800 font-medium font-alexandria">
                                      This service currently has no available
                                      vendors. Please remove the service from
                                      selection.
                                    </div>
                                    <Button
                                      variant="destructive"
                                      onClick={() => {
                                        if (isEdit) {
                                          if (service.id) {
                                            if (
                                              window.confirm(
                                                "Are you sure you want to remove this service?",
                                              )
                                            ) {
                                              setSelectedServices(
                                                (prev: any[]) =>
                                                  prev.filter(
                                                    (s: any) =>
                                                      s.uuid !== service.uuid,
                                                  ),
                                              );
                                            }
                                          } else {
                                            setSelectedServices((prev: any[]) =>
                                              prev.filter(
                                                (s: any) =>
                                                  s.uuid !== service.uuid,
                                              ),
                                            );
                                          }
                                        } else {
                                          setSelectedServices((prev: any[]) =>
                                            prev.filter(
                                              (s: any) =>
                                                s.uuid !== service.uuid,
                                            ),
                                          );
                                        }
                                      }}
                                      className="w-full max-w-[200px] h-[40px] font-alexandria font-semibold"
                                    >
                                      Remove Service
                                    </Button>
                                    {portalSettings?.show_org_details_on_empty_schedule && (
                                      <div className="text-[13px] text-red-700 mt-2 font-alexandria">
                                        Please contact office at{" "}
                                        {orgContact?.phone ||
                                          organization?.contact_phone ||
                                          "(Phone number)"}{" "}
                                        &amp;{" "}
                                        {orgContact?.email ||
                                          organization?.contact_email ||
                                          organization?.from_email ||
                                          "(email)"}
                                      </div>
                                    )}
                                  </div>
                                );

                              return (
                                <>
                                  <OneDayCalendar
                                    selectedVendors={
                                      selectedVendor === "all"
                                        ? service.uuid
                                          ? (() => {
                                              // Issue 2: When Override is ON include non-service vendors too;
                                              // Issue 1: For past dates, also include the previously-booked vendor
                                              const normalVendors = [
                                                ...(filteredVendorsByService[
                                                  service.uuid
                                                ] ?? []),
                                                ...(scheduleOverride === 1
                                                  ? (overridableVendorsByService[
                                                      service.uuid
                                                    ] ?? [])
                                                  : []),
                                              ];
                                              const normalUUIDs = new Set(
                                                normalVendors.map(
                                                  (v) => v.uuid,
                                                ),
                                              );
                                              const extraVendors =
                                                scheduleOverride === 1
                                                  ? vendorsData.filter(
                                                      (v) =>
                                                        v.uuid &&
                                                        !normalUUIDs.has(
                                                          v.uuid,
                                                        ),
                                                    )
                                                  : [];
                                              const bookedVendors =
                                                vendorsData.filter(
                                                  (v) =>
                                                    v.uuid &&
                                                    !normalUUIDs.has(v.uuid) &&
                                                    serviceSlots.some(
                                                      (s) =>
                                                        (s.vendor?.uuid ||
                                                          s.vendor_id) ===
                                                        v.uuid,
                                                    ),
                                                );
                                              return [
                                                ...normalVendors,
                                                ...extraVendors,
                                                ...bookedVendors,
                                              ]
                                                .filter((v) =>
                                                  checkVendorBookableForAgent(
                                                    v,
                                                    format(
                                                      serviceDates[serviceKey] ||
                                                        masterDate,
                                                      "yyyy-MM-dd",
                                                    ),
                                                    isTravelRequired,
                                                    serviceSlots,
                                                    selectedVendor,
                                                    scheduleOverride,
                                                  ),
                                                )
                                                .map((v) => v.uuid)
                                                .filter(
                                                  (uuid): uuid is string =>
                                                    typeof uuid === "string",
                                                );
                                            })()
                                          : []
                                        : [selectedVendor].filter(
                                            (uuid): uuid is string =>
                                              typeof uuid === "string",
                                          )
                                    }
                                    service={service}
                                    calendarIdx={idx}
                                    serviceKey={serviceKey}
                                    showAllVendorsMap={showAllVendorsMap}
                                    scheduleOverrideMap={isAdmin ? scheduleOverrideMap : {}}
                                    recommendTimeMap={recommendTimeMap}
                                    recommendTime={recommendTime}
                                    showAllVendors={showAllVendors}
                                    scheduleOverride={scheduleOverride}
                                    isAllVendorsMode={selectedVendor === "all"}
                                    setSelectedDate={(date) => {
                                      if (date) {
                                        const [y, m, d] = date
                                          .split("-")
                                          .map(Number);
                                        const newDate = new Date(y, m - 1, d);
                                        setServiceDates((prev) => ({
                                          ...prev,
                                          [serviceKey]: newDate,
                                        }));
                                      }
                                    }}
                                    vendorDistances={vendorDistances}
                                    propertyTimezone={
                                      propertyLocation?.timeZoneId
                                    }
                                    masterDate={
                                      serviceDates[serviceKey] || masterDate
                                    }
                                    onVendorSelected={handleVendorChange}
                                    externalBookedSlots={sharedAllBookedSlots}
                                    isCalculating={isCalculating}
                                    twilightData={twilightData}
                                    googleReady={googleReady}
                                    minRequiredDuration={
                                      isAgent ? minRequiredDuration : undefined
                                    }
                                  />
                                  {isUnderMinDuration && (
                                    <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-md">
                                      <Info className="w-4 h-4 text-red-600 shrink-0" />
                                      <p className="text-[11px] text-red-700 leading-snug">
                                        {`Selected time (${currentDuration} min) is shorter than the required ${minRequiredDuration} min. Please select at least ${minRequiredDuration} min to proceed.`}
                                      </p>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>

                          {/* Twilight display moved to OneDayCalendar */}
                        </div>
                      </div>

                      {isAdmin &&
                        ((idx + 1) % 3 === 0 ||
                          idx === travelServices.length - 1) && (
                        <div className="col-span-1 md:col-span-3 w-full">
                          <div className="flex flex-col md:flex-row flex-wrap justify-between items-start md:items-center gap-2 border border-[#EEEEEE] bg-white p-4 rounded-lg">
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#2BC6FF] inline-block" />
                              <span>Travel From Home</span>
                            </div>
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#FD7DFF] inline-block" />
                              <span>Travel Time Within 15 Minutes</span>
                            </div>
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#E8B611] inline-block" />
                              <span>Travel Time Within 30 Minutes</span>
                            </div>
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#E2F202] inline-block" />
                              <span>Travel Time Within 45 Minutes</span>
                            </div>
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#9900A7] inline-block" />
                              <span>Travel Time Within 60 Minutes</span>
                            </div>
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#171484] inline-block" />
                              <span>Travel Time More Than 60 Minutes</span>
                            </div>
                            <div className="flex items-center gap-2 text-[9px] text-[#424242]">
                              <span className="w-3 h-3 bg-[#CCCCCC] inline-block" />
                              <span>Estimated / Fallback</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                });
              })()}
            </div>
          )}

          {nonTravelServices.length > 0 && (
            <div className="px-4 md:px-16 pb-8 pt-2">
              <Accordion
                type="single"
                collapsible
                value={nonTravelAccordion}
                onValueChange={setNonTravelAccordion}
                className="border border-[#DDDDDD] rounded-lg bg-white overflow-hidden shadow-xs"
              >
                <AccordionItem
                  value="non-travel-services"
                  className="border-none"
                >
                  <AccordionTrigger className="px-5 py-4 hover:no-underline bg-[#F8FAFC] border-b border-[#EEEEEE]">
                    <div className="flex flex-wrap items-center justify-between w-full pr-3 gap-2">
                      <div className="flex items-center gap-2.5 text-left">
                        <span className="text-[14px] font-semibold text-[#424242]">
                          Non-Travel / Direct Services (
                          {nonTravelServices.length})
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                          No Scheduling Required
                        </span>
                      </div>
                      <span className="text-[12px] font-normal text-[#7D7D7D]">
                        No travel or mandatory vendor required
                      </span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-5 py-4 space-y-4">
                    <div className="flex items-start gap-2.5 p-3.5 bg-blue-50/70 border border-blue-200 rounded-md">
                      <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <p className="text-[12px] text-blue-800 leading-relaxed">
                        These services do not require on-site travel,
                        appointment time slots, or a mandatory vendor. For
                        non-DIY services, an available vendor is selected
                        automatically; if none is available, the service is
                        booked for Company / Admin fulfillment. DIY flyer
                        services remain agent self-service with no vendor
                        linked.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {nonTravelServices.map((service: any, idx: number) => {
                        const serviceKey = service.uuid || `nontravel-${idx}`;
                        const isDiy = isDiyPrintService(service, servicesData);
                        const availableVendors = isDiy
                          ? []
                          : getAvailableNonTravelVendors(service);
                        const currentVendorVal = isDiy
                          ? "none"
                          : (selectedVendorMap[serviceKey] ??
                            (service.vendor_id || "none"));
                        const effectiveVendorUuid =
                          typeof currentVendorVal === "string" &&
                          currentVendorVal !== "all" &&
                          currentVendorVal !== "none"
                            ? currentVendorVal
                            : "";
                        const assignedVendor = effectiveVendorUuid
                          ? vendorsData.find(
                              (v) => v.uuid === effectiveVendorUuid,
                            )
                          : undefined;

                        const handleNonTravelVendorChange = (value: string) => {
                          setSelectedVendorMap((prev) => ({
                            ...prev,
                            [serviceKey]: value,
                          }));
                          setSelectedServices((prev: any[]) =>
                            prev.map((s: any) => {
                              const sKey = s.uuid || s.service_uuid || s.id;
                              if (
                                sKey === serviceKey ||
                                s.uuid === service.uuid
                              ) {
                                return {
                                  ...s,
                                  vendor_id:
                                    value !== "all" && value !== "none"
                                      ? value
                                      : undefined,
                                };
                              }
                              return s;
                            }),
                          );
                        };

                        return (
                          <div
                            key={serviceKey}
                            className="flex flex-col justify-between gap-3 p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p
                                  className="text-[14px] font-bold text-[#424242] truncate"
                                  title={service.title}
                                >
                                  {service.title}
                                </p>
                                <p className="text-[11px] text-[#7D7D7D] mt-0.5">
                                  {service.optionName
                                    ? `${service.optionName} • `
                                    : ""}
                                  Direct Service (No travel required)
                                </p>
                              </div>
                              <span
                                className={cn(
                                  "shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border",
                                  isDiy || assignedVendor
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-blue-50 text-blue-700 border-blue-200",
                                )}
                              >
                                <span
                                  className={cn(
                                    "w-1.5 h-1.5 rounded-full shrink-0",
                                    isDiy || assignedVendor
                                      ? "bg-emerald-500"
                                      : "bg-blue-500",
                                  )}
                                />
                                {isDiy
                                  ? "Self-Service (DIY)"
                                  : assignedVendor
                                    ? "Vendor Assigned"
                                    : "Admin Fulfilled"}
                              </span>
                            </div>

                            {isDiy ? (
                              <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-3 py-2">
                                Agent creates and manages this flyer directly in
                                File Manager. No vendor is assigned.
                              </p>
                            ) : availableVendors.length > 0 ? (
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-medium text-[#666666] block">
                                  Assigned Vendor (Optional)
                                </label>
                                <Select
                                  value={effectiveVendorUuid || "none"}
                                  onValueChange={handleNonTravelVendorChange}
                                >
                                  <SelectTrigger className="w-full h-[38px] bg-white border border-[#CCCCCC] text-[12px]">
                                    <SelectValue placeholder="Select Vendor (Optional)" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">
                                      Company / Admin (No Vendor)
                                    </SelectItem>
                                    {availableVendors.map((vendor) => (
                                      <SelectItem
                                        key={vendor.uuid}
                                        value={vendor.uuid ?? ""}
                                      >
                                        {vendor.first_name} {vendor.last_name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-3 py-2">
                                No vendor assigned — this service will be booked
                                for Company / Admin fulfillment.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          )}
        </>
      )}
      <FloorplanAreasModal
        open={isFloorplanModalOpen}
        onOpenChange={setIsFloorplanModalOpen}
      />
      <ConfirmationDialog
        open={Boolean(pendingVendorChange)}
        setOpen={(open) => {
          if (!open) setPendingVendorChange(null);
        }}
        onConfirm={() => {
          if (!pendingVendorChange) return;
          const {
            serviceKey: pKey,
            serviceUuid,
            serviceId,
            value,
          } = pendingVendorChange;
          setSelectedSlots((prev: Slot[]) =>
            prev.filter(
              (s: Slot) =>
                !(
                  s.service_id === serviceUuid ||
                  (serviceUuid &&
                    String(s.service_id) === String(serviceUuid)) ||
                  (serviceId && String(s.service_id) === String(serviceId))
                ),
            ),
          );
          setSelectedVendorMap((prev) => ({ ...prev, [pKey]: value }));
          setSelectedServices((prev: any[]) =>
            prev.map((s: any) => {
              const sKey = s.uuid || s.service_uuid || s.id;
              if (sKey === pKey || (serviceUuid && s.uuid === serviceUuid)) {
                return {
                  ...s,
                  vendor_id:
                    value !== "all" && value !== "none" ? value : undefined,
                };
              }
              return s;
            }),
          );
          setPendingVendorChange(null);
        }}
        hideShowAgain={true}
        title="Change Vendor?"
        description="Changing the vendor will unselect the currently selected time slot(s) for this service. Do you want to continue?"
        confirmText="Confirm"
        cancelText="Cancel"
      />

      <Dialog
        open={Boolean(pendingFarVendorSelection)}
        onOpenChange={(open) => {
          if (!open) setPendingFarVendorSelection(null);
        }}
      >
        <DialogContent className="max-w-md font-alexandria">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 text-base">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Long Travel Distance Warning</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-1">
              The selected vendor exceeds the allowed travel time limit for this property.
            </DialogDescription>
          </DialogHeader>
          {pendingFarVendorSelection && (
            <div className="space-y-3 text-xs text-slate-700 py-1">
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                <div>
                  <span className="font-semibold text-slate-900">Vendor:</span>{" "}
                  {pendingFarVendorSelection.vendor.first_name}{" "}
                  {pendingFarVendorSelection.vendor.last_name}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Vendor Start Location:</span>{" "}
                  {pendingFarVendorSelection.vendorAddress}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Property Address:</span>{" "}
                  {pendingFarVendorSelection.propertyAddress}
                </div>
                <div className="pt-1 border-t border-amber-200/80 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    <span className="font-semibold text-amber-900">Estimated Travel:</span>{" "}
                    <span className="font-semibold text-red-700">
                      {formatTravelTime(pendingFarVendorSelection.travelMins)}
                      {pendingFarVendorSelection.distanceKm !== undefined
                        ? ` (${pendingFarVendorSelection.distanceKm.toFixed(1)} km)`
                        : ""}
                    </span>
                  </span>
                  <span>
                    <span className="font-semibold text-amber-900">Allowed Limit:</span>{" "}
                    {formatTravelTime(pendingFarVendorSelection.maxCommuteMins)}
                  </span>
                </div>
              </div>
              {pendingFarVendorSelection.hasExistingSlots && (
                <p className="text-[11px] text-amber-800">
                  Note: Confirming will also clear the currently selected time slot(s) for this service.
                </p>
              )}
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingFarVendorSelection(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => {
                if (!pendingFarVendorSelection) return;
                const {
                  serviceKey: pKey,
                  serviceUuid,
                  serviceId,
                  value,
                  hasExistingSlots,
                } = pendingFarVendorSelection;
                if (hasExistingSlots) {
                  setSelectedSlots((prev: Slot[]) =>
                    prev.filter(
                      (s: Slot) =>
                        !(
                          s.service_id === serviceUuid ||
                          (serviceUuid &&
                            String(s.service_id) === String(serviceUuid)) ||
                          (serviceId &&
                            String(s.service_id) === String(serviceId))
                        ),
                    ),
                  );
                }
                setSelectedVendorMap((prev) => ({ ...prev, [pKey]: value }));
                setSelectedServices((prev: any[]) =>
                  prev.map((s: any) => {
                    const sKey = s.uuid || s.service_uuid || s.id;
                    if (
                      sKey === pKey ||
                      (serviceUuid && s.uuid === serviceUuid)
                    ) {
                      return {
                        ...s,
                        vendor_id:
                          value !== "all" && value !== "none"
                            ? value
                            : undefined,
                      };
                    }
                    return s;
                  }),
                );
                setPendingFarVendorSelection(null);
              }}
            >
              Select Vendor Anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isAdmin && (
        <Dialog open={showLoggerModal} onOpenChange={setShowLoggerModal}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto font-alexandria">
          <DialogHeader>
            <div className="flex items-center justify-between pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <Bug className="w-4 h-4 text-slate-700" />
                  <span>Schedule & Travel Diagnostic Logger</span>
                </DialogTitle>
                <DialogDescription className="text-xs mt-1">
                  Detailed breakdown of property, vendor addresses, API calls, travel calculations, buffer rounding, and twilight windows.
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs flex items-center gap-1.5"
                onClick={() => {
                  const diagEntries = getTravelDiagnostics();
                  const payload = {
                    timestamp: new Date().toISOString(),
                    userType,
                    googleReady,
                    isCalculating,
                    masterDate: format(masterDate, "yyyy-MM-dd"),
                    property: {
                      uuid: selectedCurrentListing?.uuid || null,
                      address: fullAddress || addressString || "(none)",
                      timezone: propertyLocation?.timeZoneId || "America/Vancouver (default)",
                      coords:
                        knownPropertyCoords ??
                        (addressString ? geocodeCache.get(addressString) || null : null),
                    },
                    twilightData,
                    services: servicesToSchedule.map((srv, idx) => {
                      const sKey = srv.uuid || `service-${idx}`;
                      const isTravelReq = isServiceRequiringTravel(srv, servicesData);
                      const selVendorId = selectedVendorMap[sKey] || "all";
                      const sDate = format(serviceDates[sKey] || masterDate, "yyyy-MM-dd");
                      const srvSlots = selectedSlots.filter(
                        (s) =>
                          String(s.service_id) === String(srv.uuid) ||
                          s.service_id === srv.uuid,
                      );
                      const matchedVendor =
                        selVendorId !== "all" && selVendorId !== "none"
                          ? vendorsData.find((v) => v.uuid === selVendorId)
                          : vendorsData.find((v) => v.uuid === (srvSlots[0]?.vendor?.uuid || srvSlots[0]?.vendor_id));
                      return {
                        title: srv.title,
                        uuid: srv.uuid,
                        isTravelRequired: isTravelReq,
                        serviceDate: sDate,
                        recommendTime: !!recommendTimeMap[sKey],
                        scheduleOverride: !!scheduleOverrideMap[sKey],
                        showAllVendors: !!showAllVendorsMap[sKey],
                        selectedVendorFilter: selVendorId,
                        vendor: matchedVendor
                          ? {
                              uuid: matchedVendor.uuid,
                              name: `${matchedVendor.first_name} ${matchedVendor.last_name}`,
                              homeAddress: buildVendorHomeAddress(matchedVendor) || "(no start_location)",
                              homeToPropertyMins:
                                matchedVendor.uuid && vendorDistances[matchedVendor.uuid] !== undefined
                                  ? vendorDistances[matchedVendor.uuid]
                                  : null,
                              maxCommuteMins: getVendorHomeMaxCommuteMinutes(matchedVendor, portalSettings as any),
                              nextBookingSlotOnly: Boolean(matchedVendor.settings?.next_booking_slot_only),
                            }
                          : null,
                        selectedSlots: srvSlots.map((sl) => ({
                          date: sl.date,
                          start_time: sl.start_time,
                          end_time: sl.end_time,
                          vendor_id: sl.vendor_id || sl.vendor?.uuid,
                          travel: sl.travel || null,
                          est_time: sl.est_time ?? null,
                          distance_km: sl.distance ?? null,
                          buffer_minutes: sl.buffer_minutes ?? null,
                        })),
                      };
                    }),
                    apiDiagnostics: diagEntries,
                  };
                  navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
                  setCopiedLog(true);
                  setTimeout(() => setCopiedLog(false), 2000);
                }}
              >
                {copiedLog ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy JSON</span>
                  </>
                )}
              </Button>
            </div>
          </DialogHeader>

          {(() => {
            const diagEntries = getTravelDiagnostics();
            const failedApis = diagEntries.filter(
              (d) => d.source === "api_error" || d.isFallback,
            );
            const propCoords =
              (selectedCurrentListing as any)?.latitude != null
                ? {
                    lat: (selectedCurrentListing as any).latitude,
                    lng: (selectedCurrentListing as any).longitude,
                  }
                : geocodeCache.get(addressString) || null;

            return (
              <div className="space-y-4 text-xs">
                {/* Property & System Status */}
                <div className="p-3 rounded-md border bg-slate-50 space-y-1.5">
                  <div className="font-semibold text-slate-800">Property & Environment</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-slate-700">
                    <div><span className="font-medium">Property Address:</span> {fullAddress || addressString || "(none)"}</div>
                    <div><span className="font-medium">Timezone:</span> {propertyLocation?.timeZoneId || "America/Vancouver (fallback)"}</div>
                    <div><span className="font-medium">Coordinates:</span> {propCoords ? `${propCoords.lat}, ${propCoords.lng}` : "Not geocoded"}</div>
                    <div>
                      <span className="font-medium">Google Maps API:</span>{" "}
                      <span className={googleReady ? "text-green-700 font-semibold" : "text-red-600 font-semibold"}>
                        {googleReady
                          ? "Loaded (DistanceMatrix Ready)"
                          : googleScriptError
                            ? `Load Error: ${googleScriptError.message}`
                            : isGoogleScriptLoaded
                              ? "Script Loaded (Waiting for DistanceMatrixService)"
                              : "Loading Google Maps Script..."}
                      </span>
                    </div>
                    <div><span className="font-medium">Master Date:</span> {format(masterDate, "yyyy-MM-dd")}</div>
                    <div><span className="font-medium">User Role:</span> {userType || "unknown"}</div>
                  </div>
                </div>

                {/* Twilight Summary */}
                <div className="p-3 rounded-md border bg-amber-50/70 space-y-1">
                  <div className="font-semibold text-amber-900">Twilight Sunset Window</div>
                  {twilightData ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1 text-amber-800">
                      <div><span className="font-medium">Sunset:</span> {twilightData.formatted_sunset || twilightData.sunset}</div>
                      <div><span className="font-medium">Allowed Window:</span> {twilightData.formatted_window || `${twilightData.window_start || "?"} – ${twilightData.window_end || "?"}`}</div>
                      <div><span className="font-medium">Window Coords:</span> {twilightData.coordinates ? `${twilightData.coordinates.latitude}, ${twilightData.coordinates.longitude}` : "Default"}</div>
                      <div><span className="font-medium">Date:</span> {twilightData.date}</div>
                    </div>
                  ) : (
                    <div className="text-amber-700">No twilight data loaded yet.</div>
                  )}
                </div>

                {/* Per-Service Breakdown */}
                <div className="space-y-2">
                  <div className="font-semibold text-slate-800">Services ({servicesToSchedule.length})</div>
                  {servicesToSchedule.map((srv, idx) => {
                    const sKey = srv.uuid || `service-${idx}`;
                    const isTravelReq = isServiceRequiringTravel(srv, servicesData);
                    const selVendorId = selectedVendorMap[sKey] || "all";
                    const sDate = format(serviceDates[sKey] || masterDate, "yyyy-MM-dd");
                    const srvSlots = selectedSlots.filter(
                      (s) =>
                        String(s.service_id) === String(srv.uuid) ||
                        s.service_id === srv.uuid,
                    );
                    const assignedVendorId =
                      selVendorId !== "all" && selVendorId !== "none"
                        ? selVendorId
                        : (srvSlots[0]?.vendor?.uuid || srvSlots[0]?.vendor_id);
                    const vendor = assignedVendorId
                      ? vendorsData.find((v) => v.uuid === assignedVendorId)
                      : undefined;
                    const homeAddr = vendor ? buildVendorHomeAddress(vendor) : "";
                    const homeDist = vendor?.uuid ? vendorDistances[vendor.uuid] : undefined;
                    const firstSlot = srvSlots[0];
                    const lastSlot = srvSlots[srvSlots.length - 1];
                    const estMins = firstSlot?.est_time;
                    const bufMins = firstSlot?.buffer_minutes;

                    return (
                      <div key={sKey} className="p-3 rounded-md border bg-white space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {idx + 1}. {srv.title}
                          </span>
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">Date: {sDate}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              Travel Req: {isTravelReq ? "Yes" : "No"}
                            </span>
                            {recommendTimeMap[sKey] === 1 && (
                              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">Recommend ON</span>
                            )}
                            {scheduleOverrideMap[sKey] === 1 && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Override ON</span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1 text-slate-700">
                          <div>
                            <span className="font-medium">Vendor Selected:</span>{" "}
                            {vendor
                              ? `${vendor.first_name} ${vendor.last_name}`
                              : selVendorId === "all"
                                ? "All Eligible (not assigned yet)"
                                : selVendorId}
                          </div>
                          <div>
                            <span className="font-medium">Vendor Home Address:</span>{" "}
                            {homeAddr || "(not configured)"}
                          </div>
                          <div>
                            <span className="font-medium">Home → Property (Schedule):</span>{" "}
                            {homeDist !== undefined ? `${homeDist} min` : "Not calculated / N/A"}
                          </div>
                          <div>
                            <span className="font-medium">Vendor Max Commute:</span>{" "}
                            {vendor ? `${getVendorHomeMaxCommuteMinutes(vendor, portalSettings as any)} min` : "N/A"}
                          </div>
                        </div>

                        {srvSlots.length > 0 ? (
                          <div className="mt-1.5 p-2 rounded bg-emerald-50/70 border border-emerald-200 text-emerald-900 space-y-1">
                            <div>
                              <span className="font-medium">Booked Range:</span>{" "}
                              {firstSlot.date} · {firstSlot.start_time} – {lastSlot.end_time} ({srvSlots.length} × 15m slots)
                            </div>
                            <div>
                              <span className="font-medium">Travel Type:</span>{" "}
                              <code className="bg-white px-1 rounded">{firstSlot.travel || "N/A"}</code>{" "}
                              | <span className="font-medium">Drive Time:</span>{" "}
                              {estMins !== null && estMins !== undefined ? `${estMins} min` : "N/A"}{" "}
                              | <span className="font-medium">Distance:</span>{" "}
                              {firstSlot.distance !== null && firstSlot.distance !== undefined ? `${firstSlot.distance} km` : "N/A"}{" "}
                              | <span className="font-medium">Slot Buffer:</span>{" "}
                              {bufMins !== null && bufMins !== undefined ? `${bufMins} min` : "N/A"}
                            </div>
                            <div className="text-[11px] text-emerald-800">
                              <span className="font-medium">Calculation Formula:</span>{" "}
                              {firstSlot.travel === "same_property" || firstSlot.travel === "no_travel_required"
                                ? "0 min buffer (same property or no travel required)"
                                : firstSlot.travel === "from_home"
                                  ? `First booking of day from Home (${estMins ?? "?"}m drive) → 0m pre-start slot buffer`
                                  : estMins !== null && estMins !== undefined
                                    ? `ceil(${estMins}m / 15) × 15 = ${roundTravelToSlotBuffer(estMins, false)}m slot buffer`
                                    : "Fallback buffer applied (see API Diagnostics below)"}
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-500 italic">No slot selected yet for this service.</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* API Failures & Travel Matrix Calls */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      Distance Matrix & Fallback Log ({diagEntries.length} calls, {failedApis.length} fallbacks/errors)
                    </span>
                  </div>
                  {diagEntries.length === 0 ? (
                    <div className="p-3 rounded border bg-slate-50 text-slate-500">
                      No Distance Matrix API calls recorded in this session yet (cached pairs or no travel legs evaluated yet).
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto border rounded divide-y">
                      {diagEntries.slice().reverse().map((entry, i) => (
                        <div
                          key={`${entry.timestamp}-${i}`}
                          className={`p-2 text-[11px] ${
                            entry.source === "api_error" || entry.isFallback
                              ? "bg-red-50 text-red-900"
                              : "bg-white text-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-medium">
                            <span>
                              [{entry.source.toUpperCase()} · {entry.status}] {Math.ceil(entry.durationMins)}m ({entry.distanceKm.toFixed(1)} km)
                            </span>
                            <span className="text-[10px] opacity-70">{entry.timestamp.slice(11, 19)}</span>
                          </div>
                          <div className="truncate">From: {entry.origin || "(empty)"} → To: {entry.destination || "(empty)"}</div>
                          {entry.note && <div className="text-[10px] text-red-700 mt-0.5">{entry.note}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default Schedule;

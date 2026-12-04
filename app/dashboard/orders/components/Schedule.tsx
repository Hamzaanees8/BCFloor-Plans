import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Switch } from '@/components/ui/switch'
import { Calendar } from "@/components/ui/calendar"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { Button } from '@/components/ui/button'
import { AlertTriangle, CalendarIcon, Images, Info, Loader2, MapPin } from 'lucide-react'
import FloorplanAreasModal from './FloorplanAreasModal'
import { format } from "date-fns"
import { cn } from "@/lib/utils"
import React, { useEffect, useState } from 'react'
import OneDayCalendar, { getDistanceColor, parseToPropertyTimezone } from './OneDayCalendar'
import { getPropertyTimezone, PropertyLocation, getCachedGeocode, fetchTwilightTime, fetchBackendTwilightWindow, TwilightResponse, GetVendors } from '../orders'
import { VendorData } from '../[id]/page'
import { useOrderContext, Slot } from '../context/OrderContext'
import VendorWorkCarousel from './VendorWorkCarousel'
import { getEffectiveServiceDuration, getMinRequiredDuration, getVendorServiceTimeAdjustment, isDiyPrintService, isServiceRequiringTravel } from '../utils/serviceTimeUtils'
import { Services } from '../../services/page'
import { CleanedProductOption } from '../../services/services'
import { useSearchParams } from 'next/navigation'
import { useAppContext } from '@/app/context/AppContext'
import { useOrganization } from '@/app/context/OrganizationContext';
import { GetTourSettings } from '@/app/dashboard/global-settings/global-settings';
import ConfirmationDialog from '@/components/ConfirmationDialog';

interface Coordinate {
    lat: number
    lng: number
}

function isPointInPolygon(point: Coordinate, polygon: Coordinate[]): boolean {
    let inside = false
    const { lat, lng } = point

    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].lng,
            yi = polygon[i].lat
        const xj = polygon[j].lng,
            yj = polygon[j].lat

        const intersect =
            yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi

        if (intersect) inside = !inside
    }

    return inside
}

async function isPropertyInsideVendorArea(propertyCoords: Coordinate | null, vendor: VendorData): Promise<boolean> {
    if (!propertyCoords || !vendor.coordinates) return false

    try {
        const polygon: Coordinate[] = JSON.parse(vendor.coordinates as unknown as string);
        if (!Array.isArray(polygon) || polygon.length < 3) return false

        return isPointInPolygon(propertyCoords, polygon)
    } catch (err) {
        console.error('Invalid vendor coordinates:', err)
        return false
    }
}

export interface ScheduleProps {
    invalidServices?: string[];
    bookedServiceDurations?: Record<string, number>;
}

const Schedule = ({ invalidServices = [], bookedServiceDurations = {} }: ScheduleProps) => {
    const { organization } = useOrganization();
    const searchParams = useSearchParams();
    const isEdit = searchParams.get('isEdit') === 'true';
    const [googleReady, setGoogleReady] = useState(typeof window !== 'undefined' && !!window.google && !!window.google.maps);
    const [selectedVendorMap, setSelectedVendorMap] = React.useState<Record<string, string | string[]>>({});
    const [filteredVendorsByService, setFilteredVendorsByService] = useState<Record<string, VendorData[]>>({});
    // Vendors with force_service_area=false whose property is OUTSIDE their geofence.
    // These are hidden by default but become available when the admin enables Schedule Override.
    const [overridableVendorsByService, setOverridableVendorsByService] = useState<Record<string, VendorData[]>>({});
    const [masterDate, setMasterDate] = useState<Date>(() => {
        const date = new Date();
        date.setDate(date.getDate() + 1);
        return date;
    });
    const [serviceDates, setServiceDates] = useState<Record<string, Date | null>>({});
    const [vendorDistances, setVendorDistances] = useState<Record<string, number>>({});
    const [orgContact, setOrgContact] = useState<{ phone: string, email: string } | null>(null);

    useEffect(() => {
        try {
            const userInfoStr = localStorage.getItem('userInfo');
            if (userInfoStr) {
                const userInfo = JSON.parse(userInfoStr);
                const org = userInfo?.organization || userInfo?.data?.organization;
                if (org) {
                    setOrgContact({
                        phone: org.contact_phone || org.primary_phone || '',
                        email: org.contact_email || org.from_email || org.email || ''
                    });
                }
            }
        } catch (e) {
            console.error('Failed to parse userInfo for org contact', e);
        }
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (window.google && window.google.maps) return;

        const interval = setInterval(() => {
            if (window.google && window.google.maps) {
                setGoogleReady(true);
                clearInterval(interval);
            }
        }, 500);

        return () => clearInterval(interval);
    }, []);
    const [selectedVendorForModal, setSelectedVendorForModal] = useState<VendorData | null>(null);
    const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
    const [pendingVendorChange, setPendingVendorChange] = useState<{
        serviceKey: string;
        serviceUuid?: string;
        serviceId?: string | number;
        value: string;
    } | null>(null);
    const [isCalculating, setIsCalculating] = useState(true);
    const [propertyLocation, setPropertyLocation] = useState<PropertyLocation | null>(null);
    const { userType } = useAppContext();

    const {
        selectedCurrentListing,
        selectedServices,
        setSelectedServices,
        vendorsData,
        setVendorsData,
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

    const isAdmin = (userType as string)?.toLowerCase() === 'admin';
    const isAgent = (userType as string)?.toLowerCase() === 'agent' || (isBookNowMode && !isAdmin);


    const [isFloorplanModalOpen, setIsFloorplanModalOpen] = useState(false);



    useEffect(() => {
        if (vendorsData.length === 0) {
            const token = localStorage.getItem('agentToken') || localStorage.getItem('token');
            if (token) {
                GetVendors(token, organization?.slug).then((res: any) => {
                    const fetched = Array.isArray(res.data) ? res.data : [];
                    if (fetched.length > 0) setVendorsData(fetched);
                }).catch(err => console.log("Error fetching vendors fallback in Schedule:", err));
            }
        }
    }, [vendorsData.length, organization?.slug, setVendorsData]);

    useEffect(() => {
        GetTourSettings().then((res: any) => {
            if (res?.portal_settings) setPortalSettings(res.portal_settings);
            else if (res?.data?.portal_settings) setPortalSettings(res.data.portal_settings);
        }).catch(err => console.log("Error fetching global settings in Schedule:", err));
    }, [setPortalSettings]);

    const servicesToSchedule = isEdit ? selectedServices : selectedServices.filter((s: any) => !s.service_uuid);
    const serviceCount = servicesToSchedule?.length || 0;

    const travelServices = React.useMemo(
        () => (servicesToSchedule || []).filter((s) => isServiceRequiringTravel(s, servicesData)),
        [servicesToSchedule, servicesData]
    );
    const nonTravelServices = React.useMemo(
        () => (servicesToSchedule || []).filter((s) => !isServiceRequiringTravel(s, servicesData)),
        [servicesToSchedule, servicesData]
    );

    const [nonTravelAccordion, setNonTravelAccordion] = useState<string>('');
    useEffect(() => {
        if (nonTravelServices.length > 0 && travelServices.length === 0) {
            setNonTravelAccordion('non-travel-services');
        }
    }, [nonTravelServices.length, travelServices.length]);

    const getAvailableNonTravelVendors = React.useCallback(
        (service: any): VendorData[] => {
            const svcUuid = service?.uuid;
            const svcId = service?.id;
            const fromFiltered = svcUuid ? filteredVendorsByService[svcUuid] : undefined;
            const baseList =
                fromFiltered && fromFiltered.length > 0
                    ? [...fromFiltered]
                    : vendorsData.filter((v) =>
                        v.vendor_services?.some(
                            (vs) =>
                                (svcUuid && vs.service?.uuid === svcUuid) ||
                                (svcId && String(vs.service?.id) === String(svcId))
                        )
                    );

            if (service?.vendor_id && service.vendor_id !== 'all' && service.vendor_id !== 'none') {
                const exists = baseList.some((v) => v.uuid === service.vendor_id);
                if (!exists) {
                    const bookedVendor = vendorsData.find((v) => v.uuid === service.vendor_id);
                    if (bookedVendor) baseList.push(bookedVendor);
                }
            }
            return baseList;
        },
        [filteredVendorsByService, vendorsData]
    );

    const autoAssignedNonTravelRef = React.useRef<Set<string>>(new Set());

    useEffect(() => {
        if (!vendorsData.length || !servicesToSchedule.length) return;

        const currentKeys = new Set(
            nonTravelServices.map((s: any, idx: number) => s.uuid || `nontravel-${idx}`)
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
                })
            );
        }
    }, [vendorsData, servicesToSchedule, nonTravelServices, servicesData, isEdit, getAvailableNonTravelVendors, setSelectedServices]);

    useEffect(() => {
        if (servicesToSchedule && servicesToSchedule.length > 0) {
            setSelectedVendorMap(prev => {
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
            propertyLocation?.timeZoneId || 'America/Vancouver'
        );

        if (selectedSlots.length > 0) {
            const slotDates = selectedSlots.map(s => s.date).filter(Boolean);
            if (slotDates.length > 0) {
                const earliestSlotDate = [...slotDates].sort()[0];
                const [y, m, d] = earliestSlotDate.split('-').map(Number);
                const slotDateObj = new Date(y, m - 1, d);
                const today = new Date(
                    nowInPropTz.year(),
                    nowInPropTz.month(),
                    nowInPropTz.date(),
                    0, 0, 0, 0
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
            0, 0, 0, 0
        );

        if (portalSettings?.disable_next_day_booking && portalSettings.booking_cutoff_time) {
            const [cutoffHour, cutoffMinute] = portalSettings.booking_cutoff_time.split(':').map(Number);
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

    const [twilightData, setTwilightData] = useState<TwilightResponse | null>(null);
    const lastAddressRef = React.useRef<string>('');
    const isRunningRef = React.useRef<boolean>(false);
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
            return `${selectedCurrentListing.address}, ${selectedCurrentListing.city}, ${selectedCurrentListing.country}`.replace(/,\s*,/g, ',');
        }
        if (tempPropertyData) {
            return `${tempPropertyData.address}, ${tempPropertyData.city}, ${tempPropertyData.country}`.replace(/,\s*,/g, ',');
        }
        return '';
    }, [selectedCurrentListing, tempPropertyData]);

    const fullAddress = React.useMemo(() => {
        if (selectedCurrentListing) {
            return `${selectedCurrentListing.address}, ${selectedCurrentListing.city}, ${selectedCurrentListing.province || ''}, ${selectedCurrentListing.country}`.replace(/,\s*,/g, ',');
        }
        if (tempPropertyData) {
            return `${tempPropertyData.address}, ${tempPropertyData.city}, ${tempPropertyData.province || ''}, ${tempPropertyData.country}`.replace(/,\s*,/g, ',');
        }
        return '';
    }, [selectedCurrentListing, tempPropertyData]);

    useEffect(() => {
        async function loadTwilight() {
            const formattedDate = format(masterDate, 'yyyy-MM-dd');
            const propId = selectedCurrentListing?.uuid;
            let result = await fetchBackendTwilightWindow(formattedDate, propId, addressString);
            if (!result && addressString) {
                result = await fetchTwilightTime(addressString, formattedDate);
            }
            if (result) setTwilightData(result);
        }
        loadTwilight();
    }, [addressString, masterDate, selectedCurrentListing]);

    useEffect(() => {
        async function loadAndCalculate() {
            if (!vendorsData.length || !addressString || !servicesData.length) {
                setFilteredVendorsByService({});
                setOverridableVendorsByService({});
                if (!addressString && !selectedCurrentListing && !tempPropertyData) {
                    setIsCalculating(false);
                }
                return;
            }

            if (isRunningRef.current) return;
            isRunningRef.current = true;
            setIsCalculating(true);

            try {
                // Fetch geocode once for all ops
                const propertyCoords = await getCachedGeocode(addressString);

                // 1. Filter vendors by service/area
                const result: Record<string, VendorData[]> = {};
                const overridable: Record<string, VendorData[]> = {};

                for (const service of servicesData) {
                    const vendorsForService = vendorsData.filter(v =>
                        v.vendor_services?.some(vs => vs.service?.uuid === service.uuid)
                    );

                    const isTravelReq = isServiceRequiringTravel(service, servicesData);
                    if (!isTravelReq) {
                        result[service.uuid] = vendorsForService;
                        overridable[service.uuid] = [];
                        continue;
                    }

                    const insideResults = await Promise.all(
                        vendorsForService.map(async vendor => {
                            const enable_service_area = vendor.settings?.enable_service_area;
                            const isServiceAreaEnabled = enable_service_area === 1 || enable_service_area === true;

                            if (!isServiceAreaEnabled) {
                                return { vendor, inside: true, canOverride: false };
                            }

                            const force_service_area = vendor.settings?.force_service_area;
                            const isForced = force_service_area === 1 || force_service_area === true;

                            let hasCoordinates = false;
                            try {
                                const coords = JSON.parse(vendor.coordinates as unknown as string);
                                hasCoordinates = Array.isArray(coords) && coords.length >= 3;
                            } catch {
                                hasCoordinates = false;
                            }

                            if (isForced) {
                                const inside = await isPropertyInsideVendorArea(propertyCoords, vendor);
                                return { vendor, inside, canOverride: false };
                            }

                            if (!hasCoordinates) {
                                return { vendor, inside: true, canOverride: false };
                            }

                            const inside = await isPropertyInsideVendorArea(propertyCoords, vendor);
                            return { vendor, inside, canOverride: !inside };
                        })
                    );

                    result[service.uuid] = insideResults
                        .filter(r => r.inside)
                        .map(r => r.vendor);

                    overridable[service.uuid] = insideResults
                        .filter(r => r.canOverride)
                        .map(r => r.vendor);
                }

                // ── Force-include previously-booked / assigned vendors ──────────
                // When editing an existing order OR navigating between tabs, ensure any vendor
                // who was already booked in selectedSlots / initialEditSlotsRef OR assigned in servicesToSchedule
                // always appears in result[service.uuid] — even if they are outside their service area
                // (e.g. booked via Admin Schedule Override) or fail geofence filtering.
                // This guarantees both Admins and Agents always see the assigned/booked vendor.
                const slotsToPreserve = selectedSlots.length > 0 ? selectedSlots : initialEditSlotsRef.current;
                for (const service of servicesData) {
                    const bookedVendorIds = new Set<string>();

                    slotsToPreserve
                        .filter(s => String(s.service_id) === String(service.uuid) || (service.id && String(s.service_id) === String(service.id)))
                        .map(s => s.vendor?.uuid || s.vendor_id)
                        .filter(Boolean)
                        .forEach(id => bookedVendorIds.add(id));

                    const assignedSvc = servicesToSchedule?.find(s => s.uuid === service.uuid || (service.id && String(s.id) === String(service.id)));
                    if (assignedSvc?.vendor_id && assignedSvc.vendor_id !== 'all' && assignedSvc.vendor_id !== 'none') {
                        bookedVendorIds.add(assignedSvc.vendor_id);
                    }

                    bookedVendorIds.forEach(vendorId => {
                        const alreadyInResult = (result[service.uuid] ?? []).some(v => v.uuid === vendorId);
                        if (!alreadyInResult) {
                            const vendorData = vendorsData.find(v => v.uuid === vendorId);
                            if (vendorData) {
                                if (!result[service.uuid]) result[service.uuid] = [];
                                result[service.uuid].push(vendorData);
                            }
                        }
                    });
                }

                setFilteredVendorsByService(result);
                setOverridableVendorsByService(overridable);

                // 2. Load property timezone (uses cached geocode under the hood)
                const location = await getPropertyTimezone(fullAddress);
                if (location) {
                    setPropertyLocation(location);
                } else {
                    console.error('Failed to fetch property timezone');
                }

                // 3. Calculate distances for ALL vendors (not just in-area/overridable)
                // so that vendors shown in the "Not Offering This Service" group and the
                // calendar slot popup also have correct travel times.
                const uniqueVendorsMap = new Map<string, VendorData>();
                vendorsData.forEach(v => {
                    if (v.uuid) uniqueVendorsMap.set(v.uuid, v);
                });

                const uniqueVendors = Array.from(uniqueVendorsMap.values());

                if (uniqueVendors.length > 0) {
                    for (let i = 0; i < uniqueVendors.length; i += 25) {
                        const batch = uniqueVendors.slice(i, i + 25);
                        await calculateAllVendorDistances(fullAddress, batch);
                    }
                }

                lastAddressRef.current = addressString;
            } catch (err) {
                console.error("Error in loadAndCalculate:", err);
            } finally {
                setIsCalculating(false);
                isRunningRef.current = false;
            }
        }

        loadAndCalculate();
    // NOTE: selectedSlots intentionally omitted from deps — see initialEditSlotsRef above.
    // Adding selectedSlots would cause the heavy vendor/geofence recalculation to run on
    // every single slot click, showing a loading spinner on ALL service calendars.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [addressString, fullAddress, vendorsData, servicesData, googleReady, isEdit]);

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
                (s) => String(s.service_id) === String(service.uuid) || s.service_id === service.uuid
            );

            if (slot) {
                newShowAllVendorsMap[serviceKey] = slot.show_all_vendors ? 1 : 0;
                newScheduleOverrideMap[serviceKey] = slot.schedule_override ? 1 : 0;
                newRecommendTimeMap[serviceKey] = slot.recommend_time ? 1 : 0;

                if (slot.date) {
                    const [y, m, d] = slot.date.split('-').map(Number);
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
        if (mins === 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
        return `${hours} hour${hours > 1 ? 's' : ''} ${mins} min`;
    };

    async function calculateAllVendorDistances(
        address: string,
        availableVendors: VendorData[]
    ) {
        if (!window.google || !window.google.maps) return;

        const service = new window.google.maps.DistanceMatrixService();
        const destinations: string[] = [];
        const vendorUUIDs: string[] = [];

        availableVendors.forEach((vendor) => {
            const originAddress = vendor?.addresses?.find(
                (addr) => addr.type === "start_location"
            );

            if (
                originAddress?.address_line_1 &&
                originAddress?.city &&
                originAddress?.province &&
                originAddress?.country
            ) {
                const fullAddress = `${originAddress.address_line_1}, ${originAddress.city}, ${originAddress.province}, ${originAddress.country}`;
                destinations.push(fullAddress);
                vendorUUIDs.push(vendor.uuid || "");
            }
        });

        if (destinations.length === 0) return;

        const estimatedTimes: Record<string, number> = {};

        await new Promise<void>((resolve) => {
            service.getDistanceMatrix(
                {
                    origins: [address],
                    destinations,
                    travelMode: window.google.maps.TravelMode.DRIVING,
                },
                (response, status) => {
                    if (status === "OK" && response?.rows?.[0]?.elements?.length) {
                        response.rows[0].elements.forEach((element, i) => {
                            const vendorUUID = vendorUUIDs[i];
                            if (vendorUUID && element.status === "OK") {
                                const durationInMinutes = Math.ceil(
                                    element.duration.value / 60
                                );
                                estimatedTimes[vendorUUID] = durationInMinutes;
                            }
                        });
                    } else {
                        console.error("Distance Matrix failed:", status, response);
                    }
                    resolve();
                }
            );
        });

        setVendorDistances((prev) => ({ ...prev, ...estimatedTimes }));
    }

    return (
        <div className='font-alexandria'>
            <div className="px-4 md:px-16 py-4 bg-white border-b border-[#EEEEEE]">
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-3 shadow-sm">
                    <Info className="w-5 h-5 text-blue-600 shrink-0" />
                    <p className="text-[14px] text-blue-800 leading-relaxed font-medium">
                        {serviceCount === 1 ? "This service is" : "These services are"} currently held waiting for completion of booking. Your appointment is not confirmed until you complete all steps and receive a confirmation message. If you do not see the time you are hoping for please call or email the office.
                    </p>
                </div>
            </div>
            {/* Book-Through-Lunch info banner — admin only, when setting is ON */}
            {userType === 'admin' && portalSettings?.allow_booking_through_lunch && (
                <div className="px-4 md:px-16 py-3 bg-white border-b border-[#EEEEEE]">
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3 shadow-sm">
                        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <p className="text-[13px] text-amber-800 leading-relaxed">
                            <span className="font-semibold">Book Through Lunch is enabled.</span>{' '}
                            If an appointment overlaps a vendor&apos;s lunch break, you will be asked to confirm before booking through it. The lunch break duration will be added to the total appointment time.
                        </p>
                    </div>
                </div>
            )}
            {travelServices.length > 0 && (
                <div className="flex justify-between items-center px-4 md:px-16 py-4 border-b border-[#EEEEEE] bg-white">
                    <div className="flex items-center gap-4">
                        <span className="text-[12px] text-[#7D7D7D]">Master Date Selection:</span>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                    variant={"outline"}
                                    className={cn(
                                        "w-[240px] h-[42px] justify-start text-left font-normal bg-[#EEEEEE] border-[#BBBBBB] text-[#7D7D7D]",
                                        !masterDate && "text-muted-foreground"
                                    )}
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {masterDate ? format(masterDate, "PPP") : <span>Pick a date</span>}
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
                </div>
            )}
            {servicesToSchedule.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-12 text-center bg-white rounded-lg border border-[#BBBBBB] my-8 mx-4 md:mx-16 shadow-sm">
                    <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-4">
                        <CalendarIcon className="w-8 h-8 text-[#4290E9]" />
                    </div>
                    <h3 className="text-xl font-semibold text-[#424242] mb-2">No Services Selected</h3>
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
                        const isTravelRequired = isServiceRequiringTravel(service, servicesData);
                        const selectedVendor = selectedVendorMap[serviceKey] ?? ((service as any).vendor_id || 'all');

                        const handleVendorChange = (value: string) => {
                            setSelectedVendorMap((prev) => ({ ...prev, [serviceKey]: value }));
                            setSelectedServices((prev: any[]) => prev.map((s: any) => {
                                const sKey = s.uuid || s.service_uuid || s.id;
                                if (sKey === serviceKey || s.uuid === service.uuid) {
                                    return { ...s, vendor_id: value !== 'all' && value !== 'none' ? value : undefined };
                                }
                                return s;
                            }));
                        };
                        const handleVendorDropdownChange = (value: string) => {
                            if (value === selectedVendor) return;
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
                        const showAllVendors = showAllVendorsMap[serviceKey] ?? 0;
                        const scheduleOverride = scheduleOverrideMap[serviceKey] ?? 0;
                        const recommendTime = recommendTimeMap[serviceKey] ?? 0;

                        const currentService = servicesData?.find((s: Services) => s.uuid === service.uuid || (service.id && String(s.id) === String(service.id)));
                        const productOption = currentService?.product_options?.find(
                            (option: CleanedProductOption) =>
                                (service.option_id && option.uuid === service.option_id) ||
                                (service.option_id && String(option.id) === String(service.option_id))
                        );

                        const serviceSlots = selectedSlots.filter(
                            (s: Slot) => s.service_id === service.uuid || String(s.service_id) === String(service.uuid) || (service.id && String(s.service_id) === String(service.id))
                        );
                        const activeVendorId =
                            typeof selectedVendor === 'string' && selectedVendor !== 'all' && selectedVendor !== 'none'
                                ? selectedVendor
                                : (serviceSlots[0]?.vendor?.uuid || serviceSlots[0]?.vendor_id);
                        const activeVendor = activeVendorId ? vendorsData.find((v) => v.uuid === activeVendorId) : undefined;
                        const vendorAdjustment = getVendorServiceTimeAdjustment(
                            activeVendor,
                            currentService || service,
                            productOption || service.option_id
                        );

                        const squareFootage = selectedCurrentListing?.square_footage || tempPropertyData?.square_footage;
                        const requiredDuration = getEffectiveServiceDuration(
                            productOption,
                            currentService,
                            squareFootage,
                            vendorAdjustment
                        );

                        const currentDuration = serviceSlots.length * 15;
                        const bookedDuration =
                            (service.uuid ? bookedServiceDurations[service.uuid] : undefined) ??
                            (service.id ? bookedServiceDurations[String(service.id)] : undefined) ??
                            0;
                        const minRequiredDuration = getMinRequiredDuration({
                            requiredDuration,
                            bookedDuration,
                            isEdit,
                            isAdmin,
                        });
                        const isUnderMinDuration =
                            isAgent &&
                            isTravelRequired &&
                            serviceSlots.length > 0 &&
                            minRequiredDuration > 0 &&
                            currentDuration < minRequiredDuration;
                        const isVendorAssigned = Boolean(selectedVendor && selectedVendor !== 'all' && selectedVendor !== 'none');

                        const isFullyScheduled = !isTravelRequired
                            ? isVendorAssigned
                            : (isAdmin
                                ? serviceSlots.length > 0
                                : (minRequiredDuration > 0 ? currentDuration >= minRequiredDuration : serviceSlots.length > 0));

                        const isInvalid = !isTravelRequired
                            ? (!isVendorAssigned && (invalidServices.includes(service.uuid || '') || (service.id && invalidServices.includes(String(service.id)))))
                            : (isAdmin ? (serviceSlots.length === 0 && invalidServices.includes(service.uuid || '')) : invalidServices.includes(service.uuid || ''));

                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        const isPastDate = isEdit && isTravelRequired && serviceSlots.some((slot: Slot) => {
                            if (!slot.date) return false;
                            const slotDate = new Date(slot.date + 'T00:00:00');
                            return slotDate < today;
                        });

                        const sTitle = (service.title || currentService?.name || '').toLowerCase();
                        const sCat = (currentService?.category?.name || '').toLowerCase();
                        const isFloorPlanService = sTitle.includes('floor plan') || sTitle.includes('floorplan') || sCat.includes('floor plan');

                        return (
                            <React.Fragment key={idx}>
                                <div className={cn(
                                    "flex flex-col gap-4 p-4 rounded-lg border transition-all",
                                    isInvalid ? "border-red-500 bg-red-50/30" : "border-transparent",
                                    isPastDate && !isAdmin ? "pointer-events-none opacity-60 bg-gray-50 bg-opacity-50" : ""
                                )}>
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[12px]">
                                                {isTravelRequired
                                                    ? `Select Service Time (${idx + 1} of ${servicesToSchedule?.length})`
                                                    : `Select Service Vendor (${idx + 1} of ${servicesToSchedule?.length})`}
                                            </p>
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <p className="text-[16px] font-[700] max-w-[200px] truncate">{service.title}</p>
                                            </div>
                                            <p className="text-[12px]">
                                                Approx. Duration <br />
                                                <span className="text-[16px] font-[700] block min-h-[24px]">
                                                    {isTravelRequired ? (
                                                        (() => {
                                                            const isCalculated = !productOption?.service_duration || Number(productOption.service_duration) === 0 || (Boolean(squareFootage) && (squareFootage ?? 0) > 2000);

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
                                                                            ({vendorAdjustment < 0 ? `Reduced by ${Math.abs(vendorAdjustment)} mins` : `Increased by ${vendorAdjustment} mins`} for {activeVendor?.first_name} {activeVendor?.last_name})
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
                                                        <p className="text-[11px] text-gray-600 mt-1 line-clamp-1" title={floorplanAreas.join(", ")}>
                                                            <span className="font-semibold text-gray-700">Other Areas:</span> {floorplanAreas.join(", ")}
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <div className={cn(
                                            "shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition-colors shadow-xs",
                                            isFullyScheduled
                                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                : (isTravelRequired ? "bg-gray-100 text-gray-600 border border-gray-200" : "bg-amber-50 text-amber-700 border border-amber-300/80")
                                        )}>
                                            {isFullyScheduled ? (
                                                <>
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                                    {isTravelRequired ? "Scheduled" : "Vendor Assigned"}
                                                </>
                                            ) : (
                                                <>
                                                    <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", isTravelRequired ? "bg-gray-400" : "bg-amber-500")} />
                                                    {isTravelRequired ? "Pending" : "Vendor Required"}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-4">
                                        {userType === 'admin' && (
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
                                                        onCheckedChange={(checked) =>
                                                            setScheduleOverrideMap((prev) => ({
                                                                ...prev,
                                                                [serviceKey]: checked ? 1 : 0,
                                                            }))
                                                        }
                                                        className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                                                    />
                                                    <label htmlFor={`schedule-override-${idx}`} className="text-[12px] cursor-pointer">Schedule Override</label>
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

                                                        if (checked) {
                                                            const serviceVendors = filteredVendorsByService[service.uuid || ''] || [];
                                                            if (serviceVendors.length > 0) {
                                                                let nearestVendorId = '';
                                                                let minDistance = Infinity;

                                                                serviceVendors.forEach(vendor => {
                                                                    const distance = vendorDistances[vendor.uuid || ''];
                                                                    if (distance !== undefined && distance < minDistance) {
                                                                        minDistance = distance;
                                                                        nearestVendorId = vendor.uuid || '';
                                                                    }
                                                                });

                                                                if (nearestVendorId) {
                                                                    setSelectedVendorMap((prev) => ({ ...prev, [serviceKey]: nearestVendorId }));
                                                                }
                                                            }
                                                        } else {
                                                            setSelectedVendorMap((prev) => ({ ...prev, [serviceKey]: 'all' }));
                                                        }
                                                    }}
                                                    className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                                                />
                                                <label htmlFor={`recommend-time-${idx}`} className="text-[12px] cursor-pointer">Recommend Best Time</label>
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        {(() => {
                                            const overridableVendors = service.uuid ? (overridableVendorsByService[service.uuid] ?? []) : [];
                                            const hasOverridable = overridableVendors.length > 0;
                                            // When override is ON, merge filtered + overridable vendors
                                            const visibleVendors = service.uuid
                                                ? [
                                                    ...(filteredVendorsByService[service.uuid] ?? []),
                                                    ...(scheduleOverride === 1 ? overridableVendors : []),
                                                ]
                                                : [];
                                            const overridableUUIDs = new Set(overridableVendors.map(v => v.uuid));
                                            const visibleUUIDs = new Set(visibleVendors.map(v => v.uuid));

                                            // Also guarantee any vendor who is already booked in serviceSlots or assigned to this service is included
                                            const bookedVendorsForService = vendorsData.filter(v =>
                                                (serviceSlots.some(s => (s.vendor?.uuid || s.vendor_id) === v.uuid) ||
                                                (selectedVendor && selectedVendor !== 'all' && selectedVendor !== 'none' && v.uuid === selectedVendor)) &&
                                                !visibleUUIDs.has(v.uuid)
                                            );
                                            const allVisibleVendors = [...visibleVendors, ...bookedVendorsForService];
                                            const allVisibleUUIDs = new Set(allVisibleVendors.map(v => v.uuid));

                                            // Issue 2: When Schedule Override is ON, compute vendors who don't
                                            // offer this service at all (not in filteredVendors or overridable).
                                            const nonServiceVendors: VendorData[] = scheduleOverride === 1
                                                ? vendorsData.filter(v => v.uuid && !allVisibleUUIDs.has(v.uuid))
                                                : [];

                                            const noVendors = !isCalculating && !!service.uuid && allVisibleVendors.length === 0 && nonServiceVendors.length === 0;

                                            return (
                                                <>
                                                    {/* Show override hint when there are overridable vendors and override is OFF */}
                                                    {!isCalculating && hasOverridable && scheduleOverride === 0 && userType === 'admin' && (filteredVendorsByService[service.uuid ?? ''] ?? []).length === 0 && (
                                                        <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md">
                                                            <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                                            <p className="text-[11px] text-amber-700 leading-snug">
                                                                <span className="font-semibold">{overridableVendors.length} vendor{overridableVendors.length > 1 ? 's are' : ' is'} available outside their service area.</span>{' '}
                                                                Enable <span className="font-semibold">Schedule Override</span> to include them.
                                                            </p>
                                                        </div>
                                                    )}
                                                    {/* Show hint that override will reveal non-service vendors */}
                                                    {!isCalculating && scheduleOverride === 0 && userType === 'admin' && allVisibleVendors.length === 0 && !hasOverridable && vendorsData.length > 0 && (
                                                        <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md">
                                                            <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                                            <p className="text-[11px] text-amber-700 leading-snug">
                                                                <span className="font-semibold">No vendors offer this service in the area.</span>{' '}
                                                                Enable <span className="font-semibold">Schedule Override</span> to assign any vendor.
                                                            </p>
                                                        </div>
                                                    )}
                                                    <Select
                                                        value={noVendors ? "none" : (typeof selectedVendor === 'string' ? selectedVendor : 'all')}
                                                        onValueChange={handleVendorDropdownChange}
                                                        disabled={noVendors}
                                                    >
                                                        <SelectTrigger
                                                            className={cn(
                                                                "w-full h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB] mt-[12px]",
                                                                noVendors && "border-red-500 text-red-500 font-semibold"
                                                            )}
                                                        >
                                                            {noVendors ? "No vendor available" : <SelectValue placeholder="Select Vendor" />}
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="all">All Vendors</SelectItem>
                                                            {isCalculating ? (
                                                                <SelectItem value="loading" disabled>
                                                                    <div className="flex items-center gap-2">
                                                                        <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                                                                        <span>Calculating travel times &amp; vendors...</span>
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
                                                                                .sort((a, b) => {
                                                                                    const timeA = vendorDistances[a.uuid ?? ''] ?? Infinity;
                                                                                    const timeB = vendorDistances[b.uuid ?? ''] ?? Infinity;
                                                                                    return timeA - timeB;
                                                                                })
                                                                                .map((vendor, vidx) => {
                                                                                    const travelTime = vendorDistances[vendor.uuid ?? ''];
                                                                                    const color = getDistanceColor(travelTime);
                                                                                    const isOverride = overridableUUIDs.has(vendor.uuid);
                                                                                    // Check if vendor actually offers this service (for edit-mode force-injected vendors)
                                                                                    const offersService = vendor.vendor_services?.some(
                                                                                        (vs: any) => vs.service?.uuid === service.uuid
                                                                                    ) ?? false;
                                                                                    return (
                                                                                        <SelectItem className='flex justify-between text-nowrap' key={`svc-${vidx}`} value={vendor.uuid ?? ''}>
                                                                                            <div className="flex items-center gap-2 text-nowrap truncate">
                                                                                                <span className="w-2 h-4" style={{ backgroundColor: color }} />
                                                                                                {!offersService && (
                                                                                                    <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                                                                                                )}
                                                                                                <span>{vendor.first_name} {vendor.last_name}</span>
                                                                                                {isOverride && (
                                                                                                    <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-300 rounded px-1 py-0.5 leading-none">Outside Area</span>
                                                                                                )}
                                                                                                {!offersService && (
                                                                                                    <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-300 rounded px-1 py-0.5 leading-none">Not Offering</span>
                                                                                                )}
                                                                                                {travelTime !== undefined && (
                                                                                                    <span className="text-gray-500 text-[12px] ml-1">
                                                                                                        ({formatTravelTime(travelTime)})
                                                                                                    </span>
                                                                                                )}
                                                                                            </div>
                                                                                        </SelectItem>
                                                                                    );
                                                                                })
                                                                            }
                                                                        </SelectGroup>
                                                                    )}

                                                                    {/* Group 2: vendors NOT offering this service (only when Override is ON) */}
                                                                    {nonServiceVendors.length > 0 && (
                                                                        <>
                                                                            {allVisibleVendors.length > 0 && <SelectSeparator />}
                                                                            <SelectGroup>
                                                                                <SelectLabel className="text-[10px] text-amber-600 font-semibold uppercase tracking-wide px-2 py-1 flex items-center gap-1">
                                                                                    <AlertTriangle className="w-3 h-3" />
                                                                                    Not Offering This Service
                                                                                </SelectLabel>
                                                                                {[...nonServiceVendors]
                                                                                    .sort((a, b) => {
                                                                                        const timeA = vendorDistances[a.uuid ?? ''] ?? Infinity;
                                                                                        const timeB = vendorDistances[b.uuid ?? ''] ?? Infinity;
                                                                                        return timeA - timeB;
                                                                                    })
                                                                                    .map((vendor, vidx) => {
                                                                                        const travelTime = vendorDistances[vendor.uuid ?? ''];
                                                                                        const color = getDistanceColor(travelTime);
                                                                                        return (
                                                                                            <SelectItem className='flex justify-between text-nowrap' key={`nsvc-${vidx}`} value={vendor.uuid ?? ''}>
                                                                                                <div className="flex items-center gap-2 text-nowrap truncate">
                                                                                                    <span className="w-2 h-4" style={{ backgroundColor: color }} />
                                                                                                    <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                                                                                                    <span>{vendor.first_name} {vendor.last_name}</span>
                                                                                                    {travelTime !== undefined && (
                                                                                                        <span className="text-gray-500 text-[12px] ml-1">
                                                                                                            ({formatTravelTime(travelTime)})
                                                                                                        </span>
                                                                                                    )}
                                                                                                </div>
                                                                                            </SelectItem>
                                                                                        );
                                                                                    })
                                                                                }
                                                                            </SelectGroup>
                                                                        </>
                                                                    )}

                                                                    {/* Fallback when truly no vendors */}
                                                                    {allVisibleVendors.length === 0 && nonServiceVendors.length === 0 && (
                                                                        <SelectItem value="none" disabled>
                                                                            No vendors available for this service in the selected area
                                                                        </SelectItem>
                                                                    )}
                                                                </>
                                                            )}
                                                        </SelectContent>
                                                    </Select>
                                                    {noVendors && portalSettings?.show_org_details_on_empty_schedule && orgContact && (
                                                        <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-md">
                                                            <Info className="w-4 h-4 text-red-600 shrink-0" />
                                                            <p className="text-[11px] text-red-700 leading-snug">
                                                                <span className="font-semibold">No vendors available.</span>{' '}
                                                                Please contact us at <span className="font-semibold">{orgContact.phone || ''}</span> {orgContact.email ? `or ` : ''}<span className="font-semibold">{orgContact.email || ''}</span> to schedule this service.
                                                            </p>
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}

                                        {/* SELECTED VENDOR DISPLAY */}
                                        <div className="mt-3 flex flex-col gap-2">

                                            {selectedVendor !== 'all' ? (
                                                (() => {
                                                    const allVisible = service.uuid
                                                        ? [
                                                            ...(filteredVendorsByService[service.uuid] ?? []),
                                                            ...(scheduleOverride === 1 ? (overridableVendorsByService[service.uuid] ?? []) : []),
                                                        ]
                                                        : [];
                                                    const vendor = allVisible.find((v) => v.uuid === selectedVendor);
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
                                            ) : null}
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
                                                        {serviceDates[serviceKey] || masterDate ? format(serviceDates[serviceKey] || masterDate, "PPP") : <span>Pick a date</span>}
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-auto p-0" align="end">
                                                    <Calendar
                                                        mode="single"
                                                        selected={serviceDates[serviceKey] || masterDate}
                                                        onSelect={(date) => {
                                                            if (date) {
                                                                setServiceDates(prev => ({ ...prev, [serviceKey]: date }));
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
                                                images={selectedVendorForModal?.portfolio_images ?? []}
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
                                                    serviceSlots.forEach(slot => {
                                                        if (!slotsByDate[slot.date]) {
                                                            slotsByDate[slot.date] = [];
                                                        }
                                                        slotsByDate[slot.date].push(slot);
                                                    });

                                                    return Object.entries(slotsByDate).map(([dateStr, slots]) => {
                                                        slots.sort((a, b) => a.start_time.localeCompare(b.start_time));
                                                        const mergedRanges: { start: string; end: string }[] = [];
                                                        if (slots.length > 0) {
                                                            let currentRange = { start: slots[0].start_time, end: slots[0].end_time };
                                                            for (let i = 1; i < slots.length; i++) {
                                                                const slot = slots[i];
                                                                if (slot.start_time === currentRange.end) {
                                                                    currentRange.end = slot.end_time;
                                                                } else {
                                                                    mergedRanges.push(currentRange);
                                                                    currentRange = { start: slot.start_time, end: slot.end_time };
                                                                }
                                                            }
                                                            mergedRanges.push(currentRange);
                                                        }

                                                        const formattedDate = dateStr
                                                            ? new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", {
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
                                                            const startTime = range.start ? formatTime(range.start) : "";
                                                            const endTime = range.end ? formatTime(range.end) : "";
                                                            return (
                                                                <div key={`${dateStr}-${rIdx}`} className="pl-3.5 text-green-700 font-medium text-[13px]">
                                                                    {formattedDate} | {startTime} - {endTime}
                                                                </div>
                                                            );
                                                        });
                                                    });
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
                                                            <p className="text-[13px] font-semibold text-slate-800">Direct Service Fulfillment</p>
                                                            <p className="text-[12px] text-slate-600 leading-relaxed max-w-xs">
                                                                Please select an assigned vendor for this service using the dropdown above. Since this service does not require on-site travel, calendar time slots are not required.
                                                            </p>
                                                        </div>
                                                    );
                                                }

                                                // Issue 1 Fix: For past-date bookings, always render the calendar
                                                // so previously-booked slots show as selected (read-only).
                                                // For current/future dates with no vendors, show the error block.
                                                const svcUuid = service.uuid ?? '';
                                                const hasAnyVendor = !svcUuid ? false : (
                                                    (filteredVendorsByService[svcUuid] ?? []).length > 0 ||
                                                    serviceSlots.length > 0 ||
                                                    isVendorAssigned ||
                                                    (scheduleOverride === 1 && (overridableVendorsByService[svcUuid] ?? []).length > 0) ||
                                                    (scheduleOverride === 1 && vendorsData.some(v => {
                                                        const visUUIDs = new Set([
                                                            ...(filteredVendorsByService[svcUuid] ?? []),
                                                            ...(overridableVendorsByService[svcUuid] ?? [])
                                                        ].map(x => x.uuid));
                                                        return v.uuid && !visUUIDs.has(v.uuid);
                                                    }))
                                                );

                                                if (!isPastDate && !isCalculating && svcUuid && !hasAnyVendor) return (
                                                    <div className="flex flex-col items-center justify-center p-6 border border-red-200 bg-red-50/50 rounded-lg text-center gap-4">
                                                        <Info className="w-8 h-8 text-red-500 animate-bounce" />
                                                        <div className="text-[14px] text-red-800 font-medium font-alexandria">
                                                            This service currently has no available vendors. Please remove the service from selection.
                                                        </div>
                                                        <Button
                                                            variant="destructive"
                                                            onClick={() => {
                                                                if (isEdit) {
                                                                    if (service.id) {
                                                                        if (window.confirm("Are you sure you want to remove this service?")) {
                                                                            setSelectedServices((prev: any[]) => prev.filter((s: any) => s.uuid !== service.uuid));
                                                                        }
                                                                    } else {
                                                                        setSelectedServices((prev: any[]) => prev.filter((s: any) => s.uuid !== service.uuid));
                                                                    }
                                                                } else {
                                                                    setSelectedServices((prev: any[]) => prev.filter((s: any) => s.uuid !== service.uuid));
                                                                }
                                                            }}
                                                            className="w-full max-w-[200px] h-[40px] font-alexandria font-semibold"
                                                        >
                                                            Remove Service
                                                        </Button>
                                                        {portalSettings?.show_org_details_on_empty_schedule && (
                                                            <div className="text-[13px] text-red-700 mt-2 font-alexandria">
                                                                Please contact office at {orgContact?.phone || organization?.contact_phone || '(Phone number)'} &amp; {orgContact?.email || organization?.contact_email || organization?.from_email || '(email)'}
                                                            </div>
                                                        )}
                                                    </div>
                                                );

                                                return (
                                                    <>
                                                        <OneDayCalendar
                                                            selectedVendors={
                                                                selectedVendor === 'all'
                                                                    ? (
                                                                        service.uuid
                                                                            ? (() => {
                                                                                // Issue 2: When Override is ON include non-service vendors too;
                                                                                // Issue 1: For past dates, also include the previously-booked vendor
                                                                                const normalVendors = [
                                                                                    ...(filteredVendorsByService[service.uuid] ?? []),
                                                                                    ...(scheduleOverride === 1 ? (overridableVendorsByService[service.uuid] ?? []) : []),
                                                                                ];
                                                                                const normalUUIDs = new Set(normalVendors.map(v => v.uuid));
                                                                                const extraVendors = scheduleOverride === 1
                                                                                    ? vendorsData.filter(v => v.uuid && !normalUUIDs.has(v.uuid))
                                                                                    : [];
                                                                                const bookedVendors = vendorsData.filter(v =>
                                                                                    v.uuid &&
                                                                                    !normalUUIDs.has(v.uuid) &&
                                                                                    serviceSlots.some(s => (s.vendor?.uuid || s.vendor_id) === v.uuid)
                                                                                );
                                                                                return [...normalVendors, ...extraVendors, ...bookedVendors]
                                                                                    .map((v) => v.uuid)
                                                                                    .filter((uuid): uuid is string => typeof uuid === 'string');
                                                                            })()
                                                                            : []
                                                                    )
                                                                    : [selectedVendor].filter(
                                                                        (uuid): uuid is string => typeof uuid === 'string'
                                                                    )
                                                            }
                                                            service={service}
                                                            calendarIdx={idx}
                                                            serviceKey={serviceKey}
                                                            showAllVendorsMap={showAllVendorsMap}
                                                            scheduleOverrideMap={scheduleOverrideMap}
                                                            recommendTimeMap={recommendTimeMap}
                                                            recommendTime={recommendTime}
                                                            showAllVendors={showAllVendors}
                                                            scheduleOverride={scheduleOverride}
                                                            setSelectedDate={(date) => {
                                                                if (date) {
                                                                    const [y, m, d] = date.split('-').map(Number);
                                                                    const newDate = new Date(y, m - 1, d);
                                                                    setServiceDates(prev => ({ ...prev, [serviceKey]: newDate }));
                                                                }
                                                            }}
                                                            vendorDistances={vendorDistances}
                                                            propertyTimezone={propertyLocation?.timeZoneId}
                                                            masterDate={serviceDates[serviceKey] || masterDate}
                                                            onVendorSelected={handleVendorChange}
                                                            isCalculating={isCalculating}
                                                            twilightData={twilightData}
                                                            minRequiredDuration={isAgent ? minRequiredDuration : undefined}
                                                        />
                                                        {isUnderMinDuration && (
                                                            <div className="flex items-center gap-2 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-md">
                                                                <Info className="w-4 h-4 text-red-600 shrink-0" />
                                                                <p className="text-[11px] text-red-700 leading-snug">
                                                                    Selected time ({currentDuration} min) is shorter than the required {minRequiredDuration} min. Please select at least {minRequiredDuration} min to proceed.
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

                                {((idx + 1) % 3 === 0 || idx === travelServices.length - 1) && (
                                    <div className="col-span-1 md:col-span-3 w-full">
                                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 md:gap-0 border border-[#EEEEEE] bg-white p-4 rounded-lg">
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
                                <AccordionItem value="non-travel-services" className="border-none">
                                    <AccordionTrigger className="px-5 py-4 hover:no-underline bg-[#F8FAFC] border-b border-[#EEEEEE]">
                                        <div className="flex flex-wrap items-center justify-between w-full pr-3 gap-2">
                                            <div className="flex items-center gap-2.5 text-left">
                                                <span className="text-[14px] font-semibold text-[#424242]">
                                                    Non-Travel / Direct Services ({nonTravelServices.length})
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
                                                These services do not require on-site travel, appointment time slots, or a mandatory vendor. For non-DIY services, an available vendor is selected automatically; if none is available, the service is booked for Company / Admin fulfillment. DIY flyer services remain agent self-service with no vendor linked.
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                            {nonTravelServices.map((service: any, idx: number) => {
                                                const serviceKey = service.uuid || `nontravel-${idx}`;
                                                const isDiy = isDiyPrintService(service, servicesData);
                                                const availableVendors = isDiy ? [] : getAvailableNonTravelVendors(service);
                                                const currentVendorVal = isDiy
                                                    ? 'none'
                                                    : (selectedVendorMap[serviceKey] ?? (service.vendor_id || 'none'));
                                                const effectiveVendorUuid =
                                                    typeof currentVendorVal === 'string' &&
                                                    currentVendorVal !== 'all' &&
                                                    currentVendorVal !== 'none'
                                                        ? currentVendorVal
                                                        : '';
                                                const assignedVendor = effectiveVendorUuid
                                                    ? vendorsData.find((v) => v.uuid === effectiveVendorUuid)
                                                    : undefined;

                                                const handleNonTravelVendorChange = (value: string) => {
                                                    setSelectedVendorMap((prev) => ({ ...prev, [serviceKey]: value }));
                                                    setSelectedServices((prev: any[]) =>
                                                        prev.map((s: any) => {
                                                            const sKey = s.uuid || s.service_uuid || s.id;
                                                            if (sKey === serviceKey || s.uuid === service.uuid) {
                                                                return {
                                                                    ...s,
                                                                    vendor_id: value !== 'all' && value !== 'none' ? value : undefined,
                                                                };
                                                            }
                                                            return s;
                                                        })
                                                    );
                                                };

                                                return (
                                                    <div
                                                        key={serviceKey}
                                                        className="flex flex-col justify-between gap-3 p-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <p className="text-[14px] font-bold text-[#424242] truncate" title={service.title}>
                                                                    {service.title}
                                                                </p>
                                                                <p className="text-[11px] text-[#7D7D7D] mt-0.5">
                                                                    {service.optionName ? `${service.optionName} • ` : ''}
                                                                    Direct Service (No travel required)
                                                                </p>
                                                            </div>
                                                            <span
                                                                className={cn(
                                                                    "shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border",
                                                                    isDiy || assignedVendor
                                                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                                        : "bg-blue-50 text-blue-700 border-blue-200"
                                                                )}
                                                            >
                                                                <span
                                                                    className={cn(
                                                                        "w-1.5 h-1.5 rounded-full shrink-0",
                                                                        isDiy || assignedVendor ? "bg-emerald-500" : "bg-blue-500"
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
                                                                Agent creates and manages this flyer directly in File Manager. No vendor is assigned.
                                                            </p>
                                                        ) : availableVendors.length > 0 ? (
                                                            <div className="space-y-1.5">
                                                                <label className="text-[11px] font-medium text-[#666666] block">
                                                                    Assigned Vendor (Optional)
                                                                </label>
                                                                <Select
                                                                    value={effectiveVendorUuid || 'none'}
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
                                                                            <SelectItem key={vendor.uuid} value={vendor.uuid ?? ''}>
                                                                                {vendor.first_name} {vendor.last_name}
                                                                            </SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                        ) : (
                                                            <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-3 py-2">
                                                                No vendor assigned — this service will be booked for Company / Admin fulfillment.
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
                    const { serviceKey: pKey, serviceUuid, serviceId, value } = pendingVendorChange;
                    setSelectedSlots((prev: Slot[]) =>
                        prev.filter(
                            (s: Slot) =>
                                !(
                                    s.service_id === serviceUuid ||
                                    (serviceUuid && String(s.service_id) === String(serviceUuid)) ||
                                    (serviceId && String(s.service_id) === String(serviceId))
                                )
                        )
                    );
                    setSelectedVendorMap((prev) => ({ ...prev, [pKey]: value }));
                    setSelectedServices((prev: any[]) =>
                        prev.map((s: any) => {
                            const sKey = s.uuid || s.service_uuid || s.id;
                            if (sKey === pKey || (serviceUuid && s.uuid === serviceUuid)) {
                                return { ...s, vendor_id: value !== 'all' && value !== 'none' ? value : undefined };
                            }
                            return s;
                        })
                    );
                    setPendingVendorChange(null);
                }}
                hideShowAgain={true}
                title="Change Vendor?"
                description="Changing the vendor will unselect the currently selected time slot(s) for this service. Do you want to continue?"
                confirmText="Confirm"
                cancelText="Cancel"
            />
        </div>
    )
}

export default Schedule
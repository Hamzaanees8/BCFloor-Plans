import React, { useEffect, useMemo, useState } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import PricingCard from './PricingCard'
import PackageCard from './PackageCard'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel'
import { Info, Package, Tag } from 'lucide-react'
// import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Services, Packages } from '../../services/page'
import { useOrderContext } from '../context/OrderContext'
import { useBookNowOrg } from '@/app/agent/book-now/context/BookNowOrgContext'
import { useAppContext } from '@/app/context/AppContext'
import { useWhiteLabel } from '@/app/context/Whitelabel'
import { Listings } from '@/lib/types'
import { useSearchParams, useParams } from 'next/navigation'
import { isSqFtInRange } from '@/lib/pricingUtils'
import { resolveServiceDiscountForItem, ResolvedServiceDiscount } from '../utils/discountUtils'
import { isServiceRequiringTravel } from '../utils/serviceTimeUtils'
import { geocodeCache, GetOneOrder, PreviewCancelService, CancelService } from '../orders'
import CancelOrderDialog, { CancelPreviewData } from './CancelOrderDialog'
import { Order } from '../page'
import { toast } from 'sonner'



export interface SelectedService {
    title?: string;
    id?: string;
    uuid?: string;
    service_uuid?: string;
    price?: number;
    custom?: string;
    quantity?: number;
    option_id?: string;
    optionName?: string;
    payment_status?: string;
    is_completed?: boolean | number;
    is_travel_required?: boolean | number;
    allow_travel?: boolean | number;
    allowed_travel?: boolean | number;
    type?: string;
    vendor_id?: string;
    status?: string;
    cancelled_by_label?: string;
    cancellation_fee?: number;
    cancellation_reason?: string;
    addOns?: { uuid?: string; title: string; amount: number }[];
}






interface GeoCoord {
    lat: number;
    lng: number;
}

function isPointInPolygon(point: GeoCoord, polygon: GeoCoord[]): boolean {
    let inside = false;
    const { lat, lng } = point;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].lng;
        const yi = polygon[i].lat;
        const xj = polygon[j].lng;
        const yj = polygon[j].lat;
        const intersect =
            yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
}

const PricingCardSkeleton = () => (
    <div className="w-full h-[190px] border-[#BBBBBB] bg-[#f5f5f5] border-2 rounded-[6px] px-2 py-4">
        <div className="flex items-start justify-between mb-2">
            <div className="flex justify-between gap-2 w-full items-center">
                <Skeleton className="w-6 h-6 rounded-md bg-gray-300" />
                <Skeleton className="h-4 w-24 bg-gray-300" />
                <Skeleton className="h-6 w-24 bg-gray-300" />
            </div>
        </div>
        <div className="space-y-2 mt-4">
            <Skeleton className="h-3 w-full bg-gray-300" />
            <Skeleton className="h-3 w-3/4 bg-gray-300" />
            <Skeleton className="h-3 w-1/2 bg-gray-300" />
        </div>
        <div className="flex flex-col justify-start gap-4 mt-4">
            <Skeleton className="h-3 w-[60px] bg-gray-300" />
            <div className="flex gap-4">
                <Skeleton className="h-5 w-[60px] bg-gray-300" />
                <Skeleton className="h-5 flex-1 bg-gray-300" />
                <Skeleton className="h-5 w-[40px] bg-gray-300" />
            </div>
        </div>
    </div>
);

const Services = ({ showAll }: { showAll: boolean }) => {
    const searchParams = useSearchParams();
    const params = useParams();
    const isEdit = searchParams.get('isEdit') === 'true';
    const userId = params?.id as string;
    const isAddFlow = !!userId && !isEdit;

    const {
        selectedServices,
        setSelectedServices,
        selectedOptions,
        setSelectedOptions,
        selectedListingId,
        servicesData: contextServicesData,
        listingsData: contextListingsData,
        packagesData,
        activePackage,
        setActivePackage,
        tempPropertyData,
        setTempPropertyData,
        selectedCurrentListing,
        vendorsData,
        isBookNowMode,
        isServicesLoading,
        agentDiscount,
        appliedCodeDiscount,
        appliedQuantityDiscounts,
        selectedAgentId,
        agentsData,
        ordersData,
        setSelectedSlots
    } = useOrderContext();

    const [cancelTargetService, setCancelTargetService] = useState<{ uuid: string; name: string } | null>(null);
    const [cancelPreviewData, setCancelPreviewData] = useState<CancelPreviewData | null>(null);
    const [cancelOrderObj, setCancelOrderObj] = useState<Order | null>(null);
    const [showCancelServiceDialog, setShowCancelServiceDialog] = useState(false);
    const [isCancelServiceLoading, setIsCancelServiceLoading] = useState(false);

    const handleCancelBookedService = async (orderServiceUuid: string, serviceName: string) => {
        const token = localStorage.getItem('token') || localStorage.getItem('agentToken');
        if (!token || !userId) {
            toast.error('Unable to cancel service right now.');
            return;
        }
        setIsCancelServiceLoading(true);
        setCancelTargetService({ uuid: orderServiceUuid, name: serviceName });
        try {
            let orderObj = ordersData?.find((o) => o.uuid === userId) || null;
            if (!orderObj) {
                const orderRes = await GetOneOrder(token, userId);
                orderObj = orderRes?.data || null;
            }
            if (!orderObj) {
                toast.error('Order details could not be loaded.');
                return;
            }
            setCancelOrderObj(orderObj);
            const data = await PreviewCancelService(userId, orderServiceUuid, token);
            setCancelPreviewData(data.data);
            setShowCancelServiceDialog(true);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to preview service cancellation');
        } finally {
            setIsCancelServiceLoading(false);
        }
    };

    const handleConfirmCancelService = async (reason?: string, waiveFee?: boolean) => {
        const token = localStorage.getItem('token') || localStorage.getItem('agentToken');
        if (!token || !userId || !cancelTargetService) return;
        setIsCancelServiceLoading(true);
        try {
            await CancelService(userId, cancelTargetService.uuid, token, reason, isAdmin, waiveFee);
            const cancelledItem = selectedServices.find((s) => s.service_uuid === cancelTargetService.uuid);
            const appliedFee =
                waiveFee
                    ? undefined
                    : cancelPreviewData?.cancellation_fee && cancelPreviewData.cancellation_fee > 0
                        ? cancelPreviewData.cancellation_fee
                        : undefined;
            setSelectedServices((prev) =>
                prev.map((s) =>
                    s.service_uuid === cancelTargetService.uuid
                        ? {
                              ...s,
                              status: 'cancelled',
                              cancelled_by_label: isAdmin ? 'Admin' : 'Agent',
                              cancellation_fee: appliedFee,
                              cancellation_reason: reason || undefined,
                          }
                        : s
                )
            );
            if (cancelledItem) {
                setSelectedSlots((prev) =>
                    prev.filter(
                        (slot) =>
                            String(slot.service_id) !== String(cancelledItem.uuid) &&
                            (!cancelledItem.id || String(slot.service_id) !== String(cancelledItem.id))
                    )
                );
            }
            toast.success('Service cancelled successfully');
            setShowCancelServiceDialog(false);
            return true;
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to cancel service');
        } finally {
            setIsCancelServiceLoading(false);
        }
    };

    const { userType } = useAppContext()
    const { orgSlug } = useBookNowOrg();
    const { appliedSettings } = useWhiteLabel();
    const role = (userType as string)?.toLowerCase() || (isBookNowMode ? 'agent' : 'admin');
    const isAdmin = role === 'admin';
    const roleSettings = appliedSettings[role as keyof typeof appliedSettings] || appliedSettings['admin'];

    const headerBg = `color-mix(in srgb, ${roleSettings.pageBg} 90%, black)`;
    const fieldBg = `color-mix(in srgb, ${roleSettings.pageBg} 95%, black)`;
    const fieldBorder = `color-mix(in srgb, ${roleSettings.pageBg} 80%, black)`;

    // const [selected, setSelected] = React.useState('Alphabetically')
    const [servicesData, setServicesData] = useState<Services[]>([]);
    const [openAccordions, setOpenAccordions] = useState<string[]>([]);
    const [listingData, setListingData] = useState<Listings | undefined>(undefined);

    const propertyCoords = useMemo<GeoCoord | null>(() => {
        const toCoord = (latVal: unknown, lngVal: unknown): GeoCoord | null => {
            const lat = Number(latVal);
            const lng = Number(lngVal);
            if (latVal != null && lngVal != null && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
                return { lat, lng };
            }
            return null;
        };

        const direct =
            toCoord(tempPropertyData?.latitude, tempPropertyData?.longitude) ||
            toCoord((selectedCurrentListing as any)?.latitude, (selectedCurrentListing as any)?.longitude) ||
            toCoord((listingData as any)?.latitude, (listingData as any)?.longitude);
        if (direct) return direct;

        const addrSource = selectedCurrentListing || listingData || tempPropertyData;
        if (addrSource?.address && addrSource?.city && addrSource?.country) {
            const addrKey = `${addrSource.address}, ${addrSource.city}, ${addrSource.country}`.replace(/,\s*,/g, ',');
            const cached = geocodeCache.get(addrKey);
            if (cached) return cached;
        }
        return null;
    }, [tempPropertyData, selectedCurrentListing, listingData]);

    const serviceAvailabilityMap = useMemo(() => {
        const map = new Map<string, { available: boolean; reason?: string }>();
        if (!vendorsData || vendorsData.length === 0) return map;

        const vendorCoversProperty = (vendor: (typeof vendorsData)[number]): boolean => {
            const enableArea = vendor.settings?.enable_service_area;
            const isAreaEnabled = enableArea === 1 || enableArea === true;
            if (!isAreaEnabled) return true;

            let polygon: GeoCoord[] | null = null;
            try {
                const parsed = JSON.parse(vendor.coordinates as unknown as string);
                if (Array.isArray(parsed) && parsed.length >= 3) {
                    polygon = parsed;
                }
            } catch {
                polygon = null;
            }

            if (!propertyCoords) return true;

            const forceArea = vendor.settings?.force_service_area;
            const isForced = forceArea === 1 || forceArea === true;
            if (!polygon) {
                return !isForced;
            }
            return isPointInPolygon(propertyCoords, polygon);
        };

        (contextServicesData || []).forEach((svc) => {
            const isTravelReq = isServiceRequiringTravel(svc, contextServicesData);
            let status: { available: boolean; reason?: string };

            if (!isTravelReq) {
                status = { available: true };
            } else {
                const offeringVendors = vendorsData.filter((v) =>
                    v.vendor_services?.some(
                        (vs) =>
                            (svc.uuid && vs.service?.uuid === svc.uuid) ||
                            (svc.id !== undefined && svc.id !== null && String(vs.service?.id) === String(svc.id)),
                    ),
                );

                if (offeringVendors.length === 0) {
                    status = {
                        available: false,
                        reason: 'No vendor available to perform this service.',
                    };
                } else if (propertyCoords && !offeringVendors.some(vendorCoversProperty)) {
                    status = {
                        available: false,
                        reason: "No vendor available for this service in this property's area.",
                    };
                } else {
                    status = { available: true };
                }
            }

            if (svc.uuid) map.set(String(svc.uuid), status);
            if (svc.id !== undefined && svc.id !== null) map.set(String(svc.id), status);
        });

        return map;
    }, [contextServicesData, vendorsData, propertyCoords]);

    const getPackageUnavailableNames = (pkg: Packages): string[] => {
        if (serviceAvailabilityMap.size === 0) return [];
        const names: string[] = [];
        (pkg.services || []).forEach((pkgS) => {
            const avail =
                (pkgS.uuid ? serviceAvailabilityMap.get(String(pkgS.uuid)) : undefined) ||
                (pkgS.id !== undefined && pkgS.id !== null ? serviceAvailabilityMap.get(String(pkgS.id)) : undefined);
            if (avail && !avail.available && pkgS.name) {
                names.push(pkgS.name);
            }
        });
        return names;
    };

    const handleSelectPackage = (pkg: Packages) => {
        const isCurrentActive = activePackage?.id === pkg.id || (!!activePackage?.uuid && activePackage.uuid === pkg.uuid);

        if (!isCurrentActive && !isAdmin && getPackageUnavailableNames(pkg).length > 0) {
            return;
        }

        if (isCurrentActive) {
            setActivePackage(null);
            const pkgServiceUuids = new Set(
                (pkg.services || [])
                    .map(pkgS => {
                        const fullS = contextServicesData.find(s => 
                            (pkgS.uuid && s.uuid === pkgS.uuid) || 
                            (pkgS.id && (s.id === pkgS.id || String(s.id) === String(pkgS.id)))
                        );
                        return fullS?.uuid || pkgS.uuid;
                    })
                    .filter(Boolean) as string[]
            );
            setSelectedServices(prev => prev.filter(s => s.uuid ? !pkgServiceUuids.has(s.uuid) : true));
            return;
        }

        const sqft = tempPropertyData?.square_footage || listingData?.square_footage || 0;

        const newSelectedServices: SelectedService[] = [];
        const newSelectedOptions: Record<string, string> = { ...selectedOptions };

        (pkg.services || []).forEach((pkgService) => {
            const fullService = contextServicesData.find((s: Services) => 
                (pkgService.uuid && s.uuid === pkgService.uuid) ||
                (pkgService.id && (s.id === pkgService.id || String(s.id) === String(pkgService.id))) ||
                (pkgService.uuid && s.id && String(s.id) === String(pkgService.uuid))
            ) || pkgService;

            const targetUuid = fullService.uuid || pkgService.uuid;
            if (!targetUuid) return;

            const options = fullService.product_options || pkgService.product_options || [];

            let matchedOption = options.length > 0 ? options[0] : null;

            if (options.length > 0 && sqft > 0) {
                const inRangeOption = options.find((opt) => {
                    if (opt.sq_ft_range && typeof opt.sq_ft_range === 'string' && opt.sq_ft_range.trim() !== '') {
                        return isSqFtInRange(opt.sq_ft_range, sqft);
                    }
                    return false;
                });
                if (inRangeOption) {
                    matchedOption = inRangeOption;
                } else {
                    const rateOption = options.find(opt => opt.sq_ft_rate && parseFloat(opt.sq_ft_rate) > 0);
                    if (rateOption) {
                        matchedOption = rateOption;
                    }
                }
            }

            let price = 0;
            let quantity = 1;
            let option_id: string | undefined = undefined;
            let optionName = '';

            if (matchedOption) {
                if (
                    (!matchedOption.sq_ft_range || String(matchedOption.sq_ft_range).trim() === '') &&
                    matchedOption.sq_ft_rate &&
                    parseFloat(matchedOption.sq_ft_rate) > 0 &&
                    sqft > 0
                ) {
                    const calculated = parseFloat(matchedOption.sq_ft_rate) * sqft;
                    price = matchedOption.min_price ? Math.max(calculated, matchedOption.min_price) : calculated;
                } else {
                    price = matchedOption.amount ?? 0;
                }
                quantity = matchedOption.quantity || 1;
                option_id = matchedOption.uuid;
                optionName = matchedOption.title || '';

                newSelectedOptions[targetUuid] = matchedOption.title || '';
            }

            newSelectedServices.push({
                uuid: targetUuid,
                id: String(fullService.id || pkgService.id || ''),
                title: fullService.name || pkgService.name || '',
                price: price,
                quantity: quantity,
                option_id: option_id,
                optionName: optionName,
                is_travel_required: (fullService as any)?.is_travel_required ?? (pkgService as any)?.is_travel_required,
                allow_travel: (fullService as any)?.allow_travel ?? (pkgService as any)?.allow_travel,
                allowed_travel: (fullService as any)?.allowed_travel ?? (pkgService as any)?.allowed_travel,
                type: (fullService as any)?.type ?? (pkgService as any)?.type,
            });
        });

        // Filter out services from previous active package if switching packages
        const prevPkgServiceIds = new Set<string>();
        if (activePackage?.services) {
            activePackage.services.forEach(pkgS => {
                const fullS = contextServicesData.find(s => 
                    (pkgS.uuid && s.uuid === pkgS.uuid) || 
                    (pkgS.id && (s.id === pkgS.id || String(s.id) === String(pkgS.id)))
                );
                if (fullS?.uuid) prevPkgServiceIds.add(fullS.uuid);
                if (pkgS.uuid) prevPkgServiceIds.add(pkgS.uuid);
            });
        }

        const preservedNonPkgServices = selectedServices.filter(s => !s.uuid || !prevPkgServiceIds.has(s.uuid));
        const newPkgTargetUuids = new Set(newSelectedServices.map(s => s.uuid).filter(Boolean));

        const finalSelectedServices = [
            ...preservedNonPkgServices.filter(s => !s.uuid || !newPkgTargetUuids.has(s.uuid)),
            ...newSelectedServices
        ];

        setSelectedOptions(newSelectedOptions);
        setSelectedServices(finalSelectedServices);
        setActivePackage(pkg);
    };

    useEffect(() => {
        const selectedIds = selectedServices.map(s => s.uuid).filter(Boolean) as string[];

        const createCountMap = (arr: string[]) => arr.reduce<Record<string, number>>((acc, id) => {
            acc[id] = (acc[id] || 0) + 1;
            return acc;
        }, {});

        const selectedCount = createCountMap(selectedIds);

        // If a package is actively selected, verify all required package services remain in selectedServices
        if (activePackage) {
            const activePkgServiceIds = (activePackage.services || []).map(pkgS => {
                const fullS = contextServicesData.find(s => 
                    (pkgS.uuid && s.uuid === pkgS.uuid) || 
                    (pkgS.id && (s.id === pkgS.id || String(s.id) === String(pkgS.id)))
                );
                return fullS?.uuid || pkgS.uuid;
            }).filter(Boolean) as string[];

            const hasAllActivePkgServices = activePkgServiceIds.length > 0 && activePkgServiceIds.every(id => (selectedCount[id] || 0) > 0);

            if (hasAllActivePkgServices) {
                return;
            } else {
                // User removed a service from the package; dissolve active package
                setActivePackage(null);
                return;
            }
        }

        let foundPackage = null;

        for (const pkg of packagesData) {
            const pkgServiceIds = (pkg.services || []).map(pkgS => {
                const fullS = contextServicesData.find(s => 
                    (pkgS.uuid && s.uuid === pkgS.uuid) || 
                    (pkgS.id && (s.id === pkgS.id || String(s.id) === String(pkgS.id)))
                );
                return fullS?.uuid || pkgS.uuid;
            }).filter(Boolean) as string[];
            if (pkgServiceIds.length === 0) continue;

            const pkgCount = createCountMap(pkgServiceIds);

            const hasAllPackageServices = Object.keys(pkgCount).every((uuid) => {
                return (selectedCount[uuid] || 0) >= pkgCount[uuid];
            });

            if (hasAllPackageServices) {
                if (!foundPackage || (Number(pkg.discount) || 0) > (Number(foundPackage.discount) || 0)) {
                    foundPackage = pkg;
                }
            }
        }

        setActivePackage(foundPackage);
    }, [selectedServices, packagesData, contextServicesData, activePackage, setActivePackage]);

    useEffect(() => {
        const filteredListings = contextListingsData.find(
            (listing: Listings) => listing.status !== false && listing.uuid === selectedListingId
        );
        setListingData(filteredListings);
    }, [contextListingsData, selectedListingId]);

    useEffect(() => {
        const fetched = contextServicesData;

        const filteredServices = fetched.filter((service: Services) => {
            if (service.status === false) return false;

            // const name = service.name?.toLowerCase() || '';
            // const cat = service.category?.name?.toLowerCase() || '';
            // const keywords = ['photo', 'twilight', 'hdr', 'still', 'drone', 'video', 'pano', 'matterport'];
            // const isPhotoService = keywords.some(k => name.includes(k) || cat.includes(k));

            // Prioritize tempPropertyData from the form over existing listing data
            const sqft = tempPropertyData?.square_footage || listingData?.square_footage;

            // If no sqft, show all services
            if (!sqft) return true;

            // Always show the service card — if no tier matches the entered sqft, the
            // PricingCard component will display a "no tier match" info message and
            // auto-select the custom option. Hiding the card here prevents the user
            // from being able to add the service at all.
            return true;
        });

        const finalData = (showAll ? fetched : filteredServices).filter((service: Services) => {
            const name = service.name?.toLowerCase() || '';
            const catName = service.category?.name?.toLowerCase() || '';

            // Exclude legacy hardcoded feature sheets
            if (name === 'feature sheets') return false;

            // For Print category: include Managed Design & Print AND DIY print services (flyer, tabloid)
            if (catName === 'print') {
                return (
                    service.type === 'design_and_print' ||
                    service.type === 'flyer' ||
                    service.type === 'tabloid'
                );
            }

            return true;
        });
        setServicesData(finalData);

    }, [contextServicesData, listingData, showAll, tempPropertyData?.square_footage]);

    // Set of UUIDs/IDs belonging to the currently active package
    const packageServiceUuids = useMemo(() => {
        if (!activePackage || !activePackage.services) return new Set<string>();
        const ids = new Set<string>();
        (activePackage.services || []).forEach(pkgS => {
            if (pkgS.uuid) ids.add(String(pkgS.uuid));
            if (pkgS.id) ids.add(String(pkgS.id));
            const fullS = contextServicesData.find(s => 
                (pkgS.uuid && s.uuid === pkgS.uuid) || 
                (pkgS.id && (s.id === pkgS.id || String(s.id) === String(pkgS.id)))
            );
            if (fullS?.uuid) ids.add(String(fullS.uuid));
            if (fullS?.id) ids.add(String(fullS.id));
        });
        return ids;
    }, [activePackage, contextServicesData]);

    // Services included in the selected package
    const packageServices = useMemo(() => {
        if (!activePackage || packageServiceUuids.size === 0) return [];
        return (contextServicesData || []).filter(s => 
            (s.uuid && packageServiceUuids.has(String(s.uuid))) ||
            (s.id && packageServiceUuids.has(String(s.id)))
        );
    }, [contextServicesData, packageServiceUuids, activePackage]);

    // Remaining services NOT in the selected package
    const nonPackageServices = useMemo(() => {
        if (!activePackage || packageServiceUuids.size === 0) return servicesData;
        return servicesData.filter(s => 
            (!s.uuid || !packageServiceUuids.has(String(s.uuid))) &&
            (!s.id || !packageServiceUuids.has(String(s.id)))
        );
    }, [servicesData, packageServiceUuids, activePackage]);

    const groupedByCategory = useMemo(() => {
        return nonPackageServices.reduce((acc, service) => {
            const category = service.category?.name ?? "";
            if (!category) return acc;
            if (!acc[category]) {
                acc[category] = [];
            }
            acc[category].push(service);
            return acc;
        }, {} as Record<string, Services[]>);
    }, [nonPackageServices]);

    useEffect(() => {
        const categoryKeys = Object.keys(groupedByCategory).map((_, idx) => `group-${idx}`);
        setOpenAccordions(prev => {
            if (prev.length === 0) {
                return activePackage ? ['selected-package', ...categoryKeys] : categoryKeys;
            }
            return prev;
        });
    }, [groupedByCategory, activePackage]);

    useEffect(() => {
        if (activePackage) {
            setOpenAccordions(prev => prev.includes('selected-package') ? prev : ['selected-package', ...prev]);
        }
    }, [activePackage]);

    const displayedServices = isAddFlow ? selectedServices.filter(s => !s.service_uuid) : selectedServices;

    const rawTotalPrice = displayedServices?.reduce((total, service) => {
        if (service.status?.toLowerCase() === 'cancelled') return total;
        if (service.payment_status?.toUpperCase() === 'PAID') return total;
        return total + (Number(service.price) || 0);
    }, 0);

    const eligiblePackagePrice = displayedServices?.reduce((total, service) => {
        if (service.status?.toLowerCase() === 'cancelled') return total;
        if (service.payment_status?.toUpperCase() === 'PAID') return total;
        const sUuid = service.uuid || service.service_uuid;
        const sId = service.id;
        const isEligible = (sUuid && packageServiceUuids.has(String(sUuid))) ||
                           (sId && packageServiceUuids.has(String(sId)));
        if (isEligible) {
            return total + (Number(service.price) || 0);
        }
        return total;
    }, 0) || 0;

    const selectedAgent = agentsData?.find(a => a.uuid === selectedAgentId || String(a.id) === String(selectedAgentId));
    let agentName = selectedAgent ? `${selectedAgent.first_name || ''} ${selectedAgent.last_name || ''}`.trim() : '';
    if (!agentName && typeof window !== 'undefined') {
        try {
            const storedUserInfo = localStorage.getItem('userInfo');
            if (storedUserInfo) {
                const parsed = JSON.parse(storedUserInfo);
                agentName = `${parsed.first_name || ''} ${parsed.last_name || ''}`.trim();
            }
        } catch {
            // ignore
        }
    }

    // Per-Service Best Discount Engine (Package vs Agent vs Quantity/Code):
    const isAgentEligible = agentDiscount ? (() => {
        const minSpend = Number(agentDiscount.minimum_spend || 0);
        if (minSpend > 0 && (rawTotalPrice || 0) < minSpend) return false;
        return Number(agentDiscount.amount || 0) > 0;
    })() : false;

    const agentPct = (isAgentEligible && Boolean(agentDiscount?.is_percentage ?? true)) ? Number(agentDiscount.amount) : 0;
    const pkgPct = (activePackage && activePackage.discount_type !== 'dollar') ? Number(activePackage.discount || 0) : 0;

    const serviceDiscountResults = useMemo(() => {
        return displayedServices.map((service) => {
            const origPrice = service.payment_status?.toUpperCase() === 'PAID' ? 0 : (Number(service.price) || 0);
            const sUuid = service.uuid || service.service_uuid;
            const sId = service.id;
            const inPkg = Boolean(
                (sUuid && packageServiceUuids.has(String(sUuid))) ||
                (sId && packageServiceUuids.has(String(sId)))
            );
            return resolveServiceDiscountForItem({
                service,
                originalPrice: origPrice,
                totalOriginalPrice: rawTotalPrice || 0,
                activePackage,
                eligiblePackageTotal: eligiblePackagePrice,
                isServiceInPackage: inPkg,
                agentDiscount,
                appliedCodeDiscount,
                appliedQuantityDiscounts,
            });
        });
    }, [
        displayedServices,
        packageServiceUuids,
        rawTotalPrice,
        activePackage,
        eligiblePackagePrice,
        agentDiscount,
        appliedCodeDiscount,
        appliedQuantityDiscounts,
    ]);

    let appliedPackageDiscount = 0;
    let appliedAgentDiscount = 0;
    let appliedCodeOrQtyDiscount = 0;
    const codeOrQtyBreakdownMap = new Map<string, { name: string; rateText: string; discountType?: 'code' | 'quantity'; amount: number }>();

    serviceDiscountResults.forEach((res, idx) => {
        if (displayedServices[idx]?.status?.toLowerCase() === 'cancelled') return;
        if (res.type === 'package') {
            appliedPackageDiscount += res.savings;
        } else if (res.type === 'agent') {
            appliedAgentDiscount += res.savings;
        } else if (res.type === 'code' && res.savings > 0) {
            appliedCodeOrQtyDiscount += res.savings;
            const key = res.discountUuid || res.name;
            const existing = codeOrQtyBreakdownMap.get(key);
            if (existing) {
                existing.amount += res.savings;
            } else {
                codeOrQtyBreakdownMap.set(key, {
                    name: res.name,
                    rateText: res.rateText,
                    discountType: res.discountType,
                    amount: res.savings,
                });
            }
        }
    });

    appliedPackageDiscount = Math.round(appliedPackageDiscount * 100) / 100;
    appliedAgentDiscount = Math.round(appliedAgentDiscount * 100) / 100;
    appliedCodeOrQtyDiscount = Math.round(appliedCodeOrQtyDiscount * 100) / 100;
    const codeOrQtyBreakdown = Array.from(codeOrQtyBreakdownMap.values()).map((item) => ({
        ...item,
        amount: Math.round(item.amount * 100) / 100,
    }));

    const totalPrice = Math.max(0, (rawTotalPrice || 0) - appliedPackageDiscount - appliedAgentDiscount - appliedCodeOrQtyDiscount);

    return (
        <div className='px-[10px] flex flex-col gap-[15px] font-alexandria mt-[20px]'>

            {/* Packages Carousel Section (Positioned above Square Footage field - Full Width) */}
            {packagesData && packagesData.filter(p => p.status !== false).length > 0 && (
                <div className="w-full space-y-2 mt-[10px]">
                    <h2
                        className="text-[15px] font-[600] px-3 py-1.5 rounded-md"
                        style={{ color: roleSettings.pageTabColor, backgroundColor: fieldBg }}
                    >
                        Packages
                    </h2>
                    <div className="relative px-2">
                        <Carousel
                            opts={{
                                align: 'start',
                                loop: false,
                            }}
                            className="w-full"
                        >
                            <CarouselContent className="-ml-2">
                                {packagesData
                                    .filter(pkg => pkg.status !== false)
                                    .map((pkg) => {
                                        const isSelected = activePackage?.id === pkg.id || (!!activePackage?.uuid && activePackage.uuid === pkg.uuid);
                                        const unavailableNames = getPackageUnavailableNames(pkg);
                                        const pkgUnavailable = unavailableNames.length > 0;
                                        const pkgUnavailableReason = pkgUnavailable
                                            ? isAdmin
                                                ? `No in-area vendor for ${unavailableNames.join(', ')} — override needed on Schedule.`
                                                : `Unavailable for this property: ${unavailableNames.join(', ')} has no available vendor in this area.`
                                            : undefined;
                                        return (
                                            <CarouselItem
                                                key={pkg.uuid || pkg.id}
                                                className="pl-2 basis-full sm:basis-1/2 md:basis-1/4"
                                            >
                                                <PackageCard
                                                    pkg={pkg}
                                                    isSelected={isSelected}
                                                    onSelect={() => handleSelectPackage(pkg)}
                                                    isUnavailableForProperty={pkgUnavailable}
                                                    unavailableReason={pkgUnavailableReason}
                                                    isAdminNote={isAdmin}
                                                />
                                            </CarouselItem>
                                        );
                                    })}
                            </CarouselContent>
                            {packagesData.filter(p => p.status !== false).length > 4 && (
                                <>
                                    <CarouselPrevious className="-left-3 h-7 w-7 border-gray-300 shadow-sm" />
                                    <CarouselNext className="-right-3 h-7 w-7 border-gray-300 shadow-sm" />
                                </>
                            )}
                        </Carousel>
                    </div>

                    {/* Notification message line when a package is selected */}
                    {activePackage && (
                        <div
                            className="mt-3 p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm transition-all shadow-sm"
                            style={{
                                backgroundColor: fieldBg,
                                borderColor: `color-mix(in srgb, ${roleSettings.pageTabColor} 45%, transparent)`,
                            }}
                        >
                            <div className="flex items-start sm:items-center gap-2.5">
                                <Info
                                    className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0"
                                    style={{ color: roleSettings.pageTabColor }}
                                />
                                <p className="leading-snug" style={{ color: roleSettings.pageText }}>
                                    You have selected the <strong className="font-semibold">{activePackage.name}</strong> package. You can change the selected options, square footage, or quantity in the <strong className="font-semibold">Selected Package</strong> accordion below.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => handleSelectPackage(activePackage)}
                                className="shrink-0 text-xs font-semibold underline hover:opacity-80 transition-opacity self-start sm:self-center cursor-pointer"
                                style={{ color: roleSettings.pageTabColor }}
                            >
                                Deselect Package
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Discount & Package Notification Banner */}
            {(agentDiscount || appliedPackageDiscount > 0 || appliedCodeOrQtyDiscount > 0) && (
                <div
                    className="px-3.5 py-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm transition-all shadow-xs bg-emerald-50/70 border-emerald-200"
                >
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <div className="p-1.5 rounded-md bg-emerald-100 text-emerald-700 shrink-0">
                            <Tag className="w-4 h-4" />
                        </div>
                        {(appliedPackageDiscount > 0 || appliedCodeOrQtyDiscount > 0 || appliedAgentDiscount > 0) ? (
                            <div className="flex items-center gap-2 flex-wrap">
                                {appliedPackageDiscount > 0 && activePackage && (
                                    <span className="text-blue-800 font-semibold text-xs bg-blue-100 border border-blue-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                                        ✓ Package: {activePackage.name} ({activePackage.discount_type === 'dollar' ? `$${activePackage.discount}` : `${pkgPct}%`} OFF)
                                    </span>
                                )}
                                {appliedAgentDiscount > 0 && agentDiscount && (
                                    <span className="text-emerald-800 font-semibold text-xs bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                                        ✓ Agent Discount ({agentDiscount.is_percentage ? `${agentPct}%` : `$${agentDiscount.amount}`} OFF)
                                    </span>
                                )}
                                {codeOrQtyBreakdown.map((item, idx) => (
                                    <span key={idx} className="text-purple-800 font-semibold text-xs bg-purple-100 border border-purple-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                                        ✓ {item.discountType === 'quantity' ? 'Quantity Discount' : 'Coupon'}: {item.name} ({item.rateText})
                                    </span>
                                ))}
                            </div>
                        ) : agentDiscount ? (
                            <div className="flex items-center gap-2 flex-wrap text-xs text-gray-800 font-medium">
                                <span>
                                    {agentName ? `${agentName}: ` : ''}Agent Discount:
                                </span>
                                <span className="font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                                    {agentDiscount.is_percentage ? `${agentDiscount.amount}% OFF` : `$${agentDiscount.amount} OFF`}
                                </span>
                                {Number(agentDiscount.minimum_spend || 0) > 0 && (
                                    <span className="text-gray-500 text-[11px]">
                                        (Orders over ${Number(agentDiscount.minimum_spend).toLocaleString()})
                                    </span>
                                )}
                            </div>
                        ) : null}
                    </div>
                    <span className="shrink-0 text-xs font-bold px-3 py-1 rounded-full text-white shadow-xs bg-emerald-600">
                        {(appliedPackageDiscount + appliedAgentDiscount + appliedCodeOrQtyDiscount) > 0
                            ? `Saved $${(appliedPackageDiscount + appliedAgentDiscount + appliedCodeOrQtyDiscount).toFixed(2)}`
                            : `${agentDiscount?.is_percentage ? `${agentDiscount.amount}% OFF` : `$${agentDiscount?.amount} OFF`}`
                        }
                    </span>
                </div>
            )}

            {!selectedListingId && (
                <div className='flex gap-[12px] items-center py-[10px]'>
                    <div className='flex flex-col gap-2'>
                        <label className='text-[14px] font-[500]' style={{ color: roleSettings.pageText }}>Square Footage</label>
                        <div className='relative w-[280px]'>
                            <input
                                type="number"
                                value={tempPropertyData?.square_footage || listingData?.square_footage || ''}
                                onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    setTempPropertyData((prev) => {
                                        if (!prev && !listingData) return {
                                            square_footage: val,
                                            // minimal required fields to satisfy type, though usually this would be populated
                                            listing_price: 0,
                                            mls_number: '',
                                            bedrooms: 0,
                                            bathrooms: 0,
                                            agent_id: '',
                                            lot_size: '',
                                            year_constructed: 0,
                                            parking_spots: 0,
                                            property_type: '',
                                            property_status: '',
                                            heading: '',
                                            description: '',
                                            suite: '',
                                            address: '',
                                            city: '',
                                            province: '',
                                            postal_code: '',
                                            country: '',
                                        };

                                        return {
                                            ...prev!,
                                            square_footage: val
                                        };
                                    });
                                }}
                                className='w-full h-[42px] pl-3 pr-12 border-[1px] border-[#BBBBBB] rounded-md focus:outline-none focus:ring-1 focus:ring-black'
                                style={{ backgroundColor: fieldBg, color: roleSettings.pageText }}
                                placeholder="Square Footage"
                            />
                            <span
                                className='absolute right-3 top-1/2 -translate-y-1/2 text-sm pointer-events-none select-none font-[500]'
                                style={{ color: 'color-mix(in srgb, currentColor 60%, transparent)' }}
                            >
                                Sqft.
                            </span>
                        </div>
                    </div>
                </div>
            )}

            <div className='flex flex-col lg:flex-row gap-5'>
                <div className="w-full md:w-[70%] space-y-4">
                    {(servicesData.length > 0 || (activePackage && packageServices.length > 0)) && groupedByCategory ? (
                        <Accordion
                            type="multiple"
                            value={openAccordions}
                            onValueChange={setOpenAccordions}
                            className='w-full'
                        >
                            {/* Selected Package Accordion */}
                            {activePackage && packageServices.length > 0 && (
                                <AccordionItem
                                    value="selected-package"
                                    className="rounded-xl border transition-all mb-4 overflow-hidden shadow-xs"
                                    style={{
                                        borderColor: `color-mix(in srgb, ${roleSettings.pageTabColor} 28%, #d1d5db)`,
                                        backgroundColor: `color-mix(in srgb, ${roleSettings.pageTabColor} 3%, #ffffff)`,
                                    }}
                                >
                                    <AccordionTrigger
                                        className='text-[16px] md:text-[17px] font-[500] px-4 py-3 border-b transition-colors decoration-transparent hover:no-underline'
                                        style={{
                                            color: roleSettings.pageText || '#1f2937',
                                            backgroundColor: `color-mix(in srgb, ${roleSettings.pageTabColor} 7%, ${fieldBg})`,
                                            borderBottomColor: `color-mix(in srgb, ${roleSettings.pageTabColor} 18%, transparent)`,
                                        }}
                                    >
                                        <div className="flex items-center gap-2.5 flex-wrap text-left">
                                            <div
                                                className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                                                style={{
                                                    backgroundColor: `color-mix(in srgb, ${roleSettings.pageTabColor} 15%, transparent)`,
                                                    color: roleSettings.pageTabColor,
                                                }}
                                            >
                                                <Package className="w-4 h-4" />
                                            </div>
                                            <div className="flex items-baseline gap-1.5 flex-wrap">
                                                <span className="text-gray-500 font-normal text-[14px]">Package:</span>
                                                <span className="font-medium text-gray-900">{activePackage.name}</span>
                                            </div>
                                            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-normal text-emerald-800 bg-emerald-50 border border-emerald-200">
                                                {packageServices.length} {packageServices.length === 1 ? 'Service' : 'Services'} Included
                                            </span>
                                            {typeof activePackage.discount === 'number' && activePackage.discount > 0 && (
                                                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-normal text-blue-800 bg-blue-50 border border-blue-200">
                                                    {activePackage.discount_type === 'dollar' ? `$${activePackage.discount} OFF` : `${activePackage.discount}% OFF`}
                                                </span>
                                            )}
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="border-none px-3.5 pb-4 pt-2">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-[10px]">
                                            {packageServices.map((service) => {
                                                const svcAvail =
                                                    (service.uuid ? serviceAvailabilityMap.get(String(service.uuid)) : undefined) ||
                                                    (service.id !== undefined && service.id !== null ? serviceAvailabilityMap.get(String(service.id)) : undefined);
                                                return (
                                                    <PricingCard
                                                        key={service.uuid}
                                                        pricingOptions={service.product_options}
                                                        title={service.name ?? ''}
                                                        selectedServices={selectedServices}
                                                        setSelectedServices={setSelectedServices}
                                                        service={service}
                                                        squareFootage={tempPropertyData?.square_footage || listingData?.square_footage || 0}
                                                        showAll={showAll}
                                                        isUnavailableForProperty={svcAvail ? !svcAvail.available : false}
                                                        unavailableReason={svcAvail?.reason}
                                                        onCancelBookedService={handleCancelBookedService}
                                                    />
                                                );
                                            })}
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            )}

                            {Object.entries(groupedByCategory).map(([category, services], idx) => (
                                <AccordionItem key={category || idx} value={`group-${idx}`} className="border-none">
                                    <AccordionTrigger
                                        className='text-[18px] font-[600] px-4 py-3 my-2 rounded-lg border-none transition-colors decoration-transparent hover:no-underline'
                                        style={{ color: roleSettings.pageTabColor, backgroundColor: fieldBg }}
                                    >
                                        {category}
                                    </AccordionTrigger>
                                    <AccordionContent className="border-none">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-[10px]">
                                            {services.map((service) => {
                                                const svcAvail =
                                                    (service.uuid ? serviceAvailabilityMap.get(String(service.uuid)) : undefined) ||
                                                    (service.id !== undefined && service.id !== null ? serviceAvailabilityMap.get(String(service.id)) : undefined);
                                                return (
                                                    <PricingCard
                                                        key={service.uuid}
                                                        pricingOptions={service.product_options}
                                                        title={service.name ?? ''}
                                                        selectedServices={selectedServices}
                                                        setSelectedServices={setSelectedServices}
                                                        service={service}
                                                        squareFootage={tempPropertyData?.square_footage || listingData?.square_footage || 0}
                                                        showAll={showAll}
                                                        isUnavailableForProperty={svcAvail ? !svcAvail.available : false}
                                                        unavailableReason={svcAvail?.reason}
                                                        onCancelBookedService={handleCancelBookedService}
                                                    />
                                                );
                                            })}
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>
                    ) : isServicesLoading ? (
                        <div className="w-full space-y-8 mt-4">
                            {[1, 2, 3].map((groupIndex) => (
                                <div key={groupIndex} className="space-y-4">
                                    <Skeleton className="h-8 w-48 mb-4 ml-2 bg-gray-200" />
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {[1, 2, 3, 4].map((cardIndex) => (
                                            <PricingCardSkeleton key={cardIndex} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="w-full py-12 px-6 text-center rounded-lg border border-dashed border-gray-300 bg-gray-50/60 mt-4">
                            <p className="text-[16px] font-[500] text-[#444]">
                                {isBookNowMode && !orgSlug
                                    ? 'Please select an organization on the Property tab to view available services.'
                                    : 'No services available for this organization.'}
                            </p>
                        </div>
                    )}
                </div>

                {/* <Accordion type="multiple" defaultValue={['hdr0', 'hdr', 'hdr1', 'hdr2']} className='w-full md:w-[70%]'>
                    {groupedByCategory &&
                        Object.entries(groupedByCategory).map(([category, services], idx) => (
                            <AccordionItem key={category || idx} value={`group-${idx}`} className="border-none">
                                <AccordionTrigger className='text-[18px] font-[600] text-[#4290E9] pl-[10px] my-[10px] border-none'>
                                    {category}
                                </AccordionTrigger>
                                <AccordionContent className="border-none">
                                    <div className="grid grid-cols-[repeat(auto-fill,250px)] gap-4 mt-[10px]">
                                        {services.map((service) => (
                                            <PricingCard
                                                key={service.id}
                                                pricingOptions={service.pricingOptions}
                                                title={service.name??''}
                                            />
                                        ))}
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        ))}

                    <AccordionItem value="hdr" className="border-none">
                        <AccordionTrigger className='text-[18px] font-[600] text-[#4290E9] pl-[10px] my-[10px] border-none'>
                            HDR Photos and Drone
                        </AccordionTrigger>
                        <AccordionContent className="border-none ">
                            <div className="grid grid-cols-[repeat(auto-fill,250px)] mt-[10px] gap-4">
                                <PricingCard pricingOptions={pricingOptions} title='HDR Still Photos' />
                                <PricingCard pricingOptions={pricingOptions} title='HDR Still Photos & Panos' />
                                <PricingCard pricingOptions={pricingOptions} title='HDR Still Photo & Drone' />
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="hdr1" className="border-none">
                        <AccordionTrigger className='text-[18px] font-[600] text-[#4290E9] pl-[10px] my-[10px] border-none'>
                            Standard Photos and Drone
                        </AccordionTrigger>
                        <AccordionContent className="border-none">
                            <div className="grid grid-cols-[repeat(auto-fill,250px)] mt-[10px]  gap-4">
                                <PricingCard pricingOptions={pricingOptions} title='Standard Still Photos' />
                                <PricingCard pricingOptions={pricingOptions} title='Standard Still Photos and Panos' />
                                <PricingCard pricingOptions={pricingOptions} title='Standard Still Photos and Panos' />

                            </div>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="hdr2" className="border-none">
                        <AccordionTrigger className='text-[18px] font-[600] text-[#4290E9] pl-[10px] my-[10px] border-none'>
                            Twilight Photos and Drone
                        </AccordionTrigger>
                        <AccordionContent className="border-none">
                            <div className="grid grid-cols-[repeat(auto-fill,250px)] mt-[10px]  gap-4">
                                <PricingCard pricingOptions={pricingOptions} title='Twilight HDR Photos' />
                                <PricingCard pricingOptions={pricingOptions} title='Twilight HDR & Drone' />
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="hdr2" className="border-none">
                        <AccordionTrigger className='text-[18px] font-[600] text-[#4290E9] pl-[10px] my-[10px] border-none'>
                            Staging
                        </AccordionTrigger>
                        <AccordionContent className="border-none">
                            <div className="grid grid-cols-[repeat(auto-fill,250px)] mt-[10px]  gap-4">
                                <PricingCard title='Consultation' />
                                <PricingCard title='Book a Free Quote' />
                                <PricingCard title='Stage' />
                                <PricingCard pricingOptions={pricingOptions} title='Twilight HDR & Drone' />
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion> */}
                <div className="hidden lg:block w-full lg:w-[40%] relative" style={{ color: roleSettings.pageText }}>
                    <div className="rounded-[8px] p-4 md:p-5 border shadow-md py-5 sticky top-[100px] max-h-[calc(100vh-120px)] flex flex-col justify-between overflow-y-auto thin-scroll" style={{ backgroundColor: headerBg, borderColor: fieldBorder }}>
                        <h2 className="font-[600] mb-3 text-[22px]" style={{ color: roleSettings.pageTabColor }}>Order</h2>

                        <div className="space-y-[10px] text-[14px] text-[#666666] max-h-[220px] overflow-y-auto pr-1 thin-scroll">
                            <div className="flex justify-between pb-1">
                                <span className="text-[#888] text-[11px] font-[700] uppercase tracking-wider">Services</span>
                            </div>
                            {displayedServices.map((service, idx) => {
                                const isCancelled = service.status?.toLowerCase() === 'cancelled';
                                const discInfo: ResolvedServiceDiscount | undefined = serviceDiscountResults[idx];
                                const hasDiscount = !isCancelled && discInfo && discInfo.savings > 0;
                                return (
                                <div key={idx} className={`flex flex-col gap-y-1 ${isCancelled ? 'opacity-65' : ''}`}>
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="flex items-center gap-x-2 flex-wrap">
                                            <div className="flex flex-col">
                                                <span title={service.title + ' - ' + service.optionName} className={`max-w-[190px] truncate cursor-pointer font-medium ${isCancelled ? 'line-through text-gray-500' : 'text-gray-800'}`}>
                                                    {service.title} - <span className='text-xs text-gray-600'>{service.optionName}</span>
                                                </span>
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    {service.quantity && service.quantity > 0 && (
                                                        <span className='text-[10px] text-[#888] font-[500]'>Qty: {service.quantity}</span>
                                                    )}
                                                    {hasDiscount && (
                                                        <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-full border ${
                                                            discInfo.type === 'package'
                                                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                                : discInfo.type === 'agent'
                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                    : 'bg-purple-50 text-purple-700 border-purple-200'
                                                        }`}>
                                                            {discInfo.type === 'package'
                                                                ? `Package (${discInfo.rateText})`
                                                                : discInfo.type === 'agent'
                                                                    ? `Agent (${discInfo.rateText})`
                                                                    : `${discInfo.discountType === 'quantity' ? 'Qty' : 'Coupon'} (${discInfo.rateText})`}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            {isCancelled ? (
                                                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-sm shrink-0 bg-red-50 text-red-500 border border-red-200">
                                                    CANCELLED
                                                </span>
                                            ) : (isEdit || isAddFlow) && service.payment_status && service.service_uuid && (
                                                <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-sm shrink-0 ${service.payment_status.toUpperCase() === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                    {service.payment_status}
                                                </span>
                                            )}
                                        </div>
                                        {isCancelled ? (
                                            <span className="whitespace-nowrap shrink-0 font-medium text-gray-400 line-through">$ {Number(service.price).toFixed(2)}</span>
                                        ) : hasDiscount ? (
                                            <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                                                <span className="text-[11px] text-gray-400 line-through">${Number(service.price).toFixed(2)}</span>
                                                <span className="font-semibold text-emerald-600">${discInfo.netPrice.toFixed(2)}</span>
                                            </div>
                                        ) : (
                                            <span className="whitespace-nowrap shrink-0 font-medium">$ {Number(service.price).toFixed(2)}</span>
                                        )}
                                    </div>
                                    {service.addOns && service.addOns.length > 0 && (
                                        <div className="flex flex-col gap-y-0.5 pl-3 border-l border-gray-200 ml-1 mt-0.5">
                                            {service.addOns.map((addon, aIdx) => (
                                                <div key={aIdx} className="flex justify-between text-xs text-gray-500">
                                                    <span className="truncate max-w-[180px]" title={addon.title}>↳ + {addon.title}</span>
                                                    <span className="whitespace-nowrap shrink-0">+${Number(addon.amount).toFixed(2)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                );
                            })}
                        </div>

                        <div className='w-full mt-3 pt-2 border-t border-gray-200'>
                            <div className="flex justify-between items-center font-[500] text-[14px] text-gray-800 py-1">
                                <span>Sub Total:</span>
                                <span className="whitespace-nowrap font-semibold">$ {rawTotalPrice.toFixed(2)}</span>
                            </div>

                            {/* Package Breakdown */}
                            {activePackage && appliedPackageDiscount > 0 && (
                                <div className="space-y-1 my-1">
                                    <div className="flex justify-between items-center text-[13px] md:text-[14px] text-blue-700 font-[500]">
                                        <span>Package:</span>
                                        <span className="font-[500]">{activePackage.name}</span>
                                    </div>
                                    <div className="flex justify-between items-start text-[13px] md:text-[14px] text-emerald-600 font-[500] py-0.5 gap-2">
                                        <span className="flex items-center gap-1.5 flex-wrap">
                                            <span>Package Savings ({activePackage.discount_type === 'dollar' ? `$${activePackage.discount}` : `${activePackage.discount}%`} OFF)</span>
                                        </span>
                                        <span className="whitespace-nowrap shrink-0 font-bold">- ${appliedPackageDiscount.toFixed(2)}</span>
                                    </div>
                                </div>
                            )}

                            {/* Agent Discount Breakdown */}
                            {agentDiscount && appliedAgentDiscount > 0 && (
                                <div className="space-y-1 my-1">
                                    <div className="flex justify-between items-start text-[13px] md:text-[14px] text-emerald-600 font-[500] py-0.5 gap-2">
                                        <span className="flex items-center gap-1.5 flex-wrap">
                                            <Tag className="w-3.5 h-3.5 shrink-0" />
                                            <span>Agent Discount ({agentDiscount.is_percentage ? `${agentDiscount.amount}%` : `$${agentDiscount.amount}`} OFF)</span>
                                        </span>
                                        <span className="whitespace-nowrap shrink-0 font-bold">- ${appliedAgentDiscount.toFixed(2)}</span>
                                    </div>
                                </div>
                            )}

                            {/* Quantity / Coupon Discount Breakdown */}
                            {codeOrQtyBreakdown.length > 0 && (
                                <div className="space-y-1 my-1">
                                    {codeOrQtyBreakdown.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-start text-[13px] md:text-[14px] text-emerald-600 font-[500] py-0.5 gap-2">
                                            <span className="flex items-center gap-1.5 flex-wrap">
                                                <Tag className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                    {item.discountType === 'quantity' ? 'Quantity Discount' : 'Coupon Discount'} ({item.name} &mdash; {item.rateText})
                                                </span>
                                            </span>
                                            <span className="whitespace-nowrap shrink-0 font-bold">- ${item.amount.toFixed(2)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Min Spend Not Met */}
                            {agentDiscount && Number(agentDiscount.minimum_spend || 0) > 0 && !isAgentEligible && (
                                <div className="flex justify-between items-center text-[11px] text-amber-700 bg-amber-50/90 border border-amber-200 p-1.5 rounded my-1">
                                    <span>Agent Discount ({agentDiscount.amount}%): Min. ${Number(agentDiscount.minimum_spend).toLocaleString()}</span>
                                    <span className="font-semibold text-amber-800">Add ${(Number(agentDiscount.minimum_spend) - (rawTotalPrice || 0)).toFixed(2)} more</span>
                                </div>
                            )}

                            <div className="flex justify-between items-center text-[12px] text-gray-600 py-0.5">
                                <span>Taxes</span>
                                <span className="whitespace-nowrap">${0}</span>
                            </div>

                            <div className="flex justify-between font-[400] text-[15px] mt-3 pt-2.5 border-t" style={{ borderColor: fieldBorder }}>
                                <span>Order/Quote approx:</span>
                                <span className="whitespace-nowrap">${totalPrice.toFixed(2)}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {cancelOrderObj && (
                <CancelOrderDialog
                    open={showCancelServiceDialog}
                    onOpenChange={setShowCancelServiceDialog}
                    orderData={cancelOrderObj}
                    isLoading={isCancelServiceLoading}
                    previewData={cancelPreviewData}
                    mode="service"
                    targetName={cancelTargetService?.name}
                    onConfirm={handleConfirmCancelService}
                />
            )}
        </div >
    )
}

export default Services
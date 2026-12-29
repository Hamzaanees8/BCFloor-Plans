"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, X } from "lucide-react";
import WarningIcon from "@/components/Icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { isPastBooking } from "@/lib/bookingUtils";
import { GetOne, GetVendors } from "../orders";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Property from "@/app/dashboard/orders/components/Property";
import Services from "@/app/dashboard/orders/components/Services";
import Schedule from "@/app/dashboard/orders/components/Schedule";
import Contact from "@/app/dashboard/orders/components/Contact";
import Confirmation, {
  OrderConfirmationHandle,
} from "../components/Confirmation";
import { useOrderContext } from "../context/OrderContext";
import { useUnsaved } from "@/app/context/UnsavedContext";
import { Order, OrderService, Slot as OrderSlot } from "../page";
import { Get } from "../../agents/agents";
import { GetServices, GetPackages } from "../../services/services";
import { Services as ServiceType, Packages } from "../../services/page";
import { Agent } from "@/lib/types";
import { useAppContext } from "@/app/context/AppContext";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import OrderStepper from "../components/OrderStepper";
import {
  buildBookedSlotKeys,
  getEffectiveServiceDuration,
  getVendorServiceTimeAdjustment,
  splitSlotInto15MinChunks,
  isExactBookedSlotMatch,
  isServiceRequiringTravel,
  validateAgentSlotDuration,
} from "../utils/serviceTimeUtils";
import { toast } from "sonner";
import {
  fetchServicesForBookNow,
  fetchVendorForBookNow,
} from "@/app/agent/book-now/book-now";

import { useBookNowOrg } from "@/app/agent/book-now/context/BookNowOrgContext";
import { useOrganization } from "@/app/context/OrganizationContext";
import { RealtorSignInModal } from "@/app/agent/book-now/components/RealtorLogin";
import { isLocalhostDomain } from "@/lib/config/domains";
import { cleanDomain } from "@/lib/config/domains";
import { getAppHostname } from "@/lib/utils";

const OrderForm = () => {
  const confirmationRef = useRef<OrderConfirmationHandle>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEdit = searchParams.get("isEdit") === "true";
  // type CurrentUser = {
  //     uuid: string;
  //     first_name?: string;
  //     last_name?: string;
  //     role_id: number;
  //     primary_email?: string;
  //     secondary_email?: string;
  //     notification_email: boolean;
  //     email_type?: string;
  //     primary_phone?: string;
  //     secondary_phone?: string;
  //     agent: { uuid: string, first_name: string, last_name: string, email: string, created_at: string },
  //     company_name?: string;
  //     website?: string;
  //     avatar: string | null;
  //     company_logo: string | null;
  //     company_banner: string | null;
  //     address?: string;
  //     city?: string;
  //     province?: string;
  //     country?: string;
  //     permissions?: number[];
  //     avatar_url?: string;
  //     company_logo_url?: string;
  //     company_banner_url?: string;
  //     // add other fields as needed
  // };
  const params = useParams();
  const userId = params?.id as string;
  // Read org slug from URL path ([org_slug] segment) OR from ?slug= query param
  const { orgSlug: ctxOrgSlug } = useBookNowOrg();
  const searchParamsSlug = searchParams.get("slug");
  const { organization } = useOrganization();

  const hostname =
    typeof window !== "undefined" ? cleanDomain(getAppHostname()) : "";
  const resolvedWhitelabelSlug =
    !isLocalhostDomain(hostname) && organization?.slug
      ? organization.slug
      : null;

  const orgSlug =
    resolvedWhitelabelSlug || ctxOrgSlug || searchParamsSlug || null;

  const tabs = ["property", "services", "schedule", "contact", "order"];
  const steps = [
    { id: "property", label: "PROPERTY" },
    { id: "services", label: "SERVICES" },
    { id: "schedule", label: "SCHEDULE" },
    { id: "contact", label: "CONTACT" },
    { id: "order", label: "ORDER CONFIRMATION" },
  ];
  const [active, setActive] = useState("property");
  const [invalidServices, setInvalidServices] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<Order | null>(null);
  const { userType } = useAppContext();
  const { appliedSettings } = useWhiteLabel();

  const {
    selectedServices,
    selectedListingId,
    setSelectedAgentId,
    setSelectedListingId,
    setSelectedServices,
    setAgentNotes,
    setCoAgents,
    setIsSplitInvoice,
    setSelectedSlots,
    setSelectedOptions,
    setCustomPrices,
    setCustomServiceNames,
    selectedSlots,
    isSubmitted,
    setIsSubmitted,
    setInitComplete,
    setFloorplanAreas,
    setFloorplanNotes,
    isLoading,
    setServicesData,
    setAgentsData,
    setPackagesData,
    vendorsData,
    setVendorsData,
    isPropertyValid,
    servicesData,
    tempPropertyData,
    setTempPropertyData,
    selectedCurrentListing,
    setSelectedCurrentListing,
    setLastPopulatedAgentId,
    resetOrderData,
    isBookNowMode,
    setIsServicesLoading,
  } = useOrderContext();

  const role =
    (userType as string)?.toLowerCase() || (isBookNowMode ? "agent" : "admin");
  const roleSettings =
    appliedSettings[role as keyof typeof appliedSettings] ||
    appliedSettings["admin"];

  const { setIsDirty } = useUnsaved();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showFailedRetryModal, setShowFailedRetryModal] = useState(false);
  const [orderFailedError, setOrderFailedError] = useState("");
  const [isRetryingOrder, setIsRetryingOrder] = useState(false);
  const [notifyAgent, setNotifyAgent] = useState(true);
  const [notifyVendor, setNotifyVendor] = useState(true);
  const [notifyAdmin, setNotifyAdmin] = useState(true);
  const [isUpdatingOrder, setIsUpdatingOrder] = useState(false);
  const [isContextReady, setIsContextReady] = useState(
    Boolean(userId || isEdit || searchParams.get("transfer") === "true"),
  );

  const isOrderUpdate = Boolean(userId) || isEdit || Boolean(currentUser);

  const {
    bookedServiceDurations,
    bookedServiceOverrides,
    bookedServiceSlotKeys,
  } = useMemo(() => {
    const durations: Record<string, number> = {};
    const overrides: Record<string, boolean> = {};
    const slotKeys: Record<string, string[]> = {};
    if (!currentUser?.slots?.length)
      return {
        bookedServiceDurations: durations,
        bookedServiceOverrides: overrides,
        bookedServiceSlotKeys: slotKeys,
      };
    for (const slot of currentUser.slots) {
      const matchedService = (currentUser.services || []).find(
        (s: OrderService) => s.service?.id === slot.service_id,
      );
      const mins =
        splitSlotInto15MinChunks(slot.start_time, slot.end_time).length * 15;
      const hasOverride = Boolean(Number(slot.schedule_override));
      const keysForSlot = buildBookedSlotKeys([slot]);
      if (matchedService?.service?.uuid) {
        durations[matchedService.service.uuid] =
          (durations[matchedService.service.uuid] || 0) + mins;
        if (hasOverride) overrides[matchedService.service.uuid] = true;
        slotKeys[matchedService.service.uuid] = [
          ...(slotKeys[matchedService.service.uuid] || []),
          ...keysForSlot,
        ];
      }
      if (slot.service_id !== undefined && slot.service_id !== null) {
        const sid = String(slot.service_id);
        durations[sid] = (durations[sid] || 0) + mins;
        if (hasOverride) overrides[sid] = true;
        slotKeys[sid] = [...(slotKeys[sid] || []), ...keysForSlot];
      }
    }
    return {
      bookedServiceDurations: durations,
      bookedServiceOverrides: overrides,
      bookedServiceSlotKeys: slotKeys,
    };
  }, [currentUser]);

  const handleOpenSubmitModal = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (role === "agent") {
      setNotifyVendor(true);
      setNotifyAdmin(true);
      setNotifyAgent(true);
    } else {
      setNotifyAgent(true);
      setNotifyVendor(true);
      setNotifyAdmin(false);
    }
    setShowConfirmation(true);
  };

  const handleConfirmSubmit = async () => {
    setIsUpdatingOrder(true);
    try {
      const success = await confirmationRef.current?.handleSubmitOrder(
        undefined,
        {
          notify_agent: role === "agent" ? true : notifyAgent,
          notify_vendor: notifyVendor,
          notify_admin: role === "agent" ? true : notifyAdmin,
        },
      );
      if (success) {
        setShowConfirmation(false);
        setIsSubmitted(true);
      } else {
        setShowConfirmation(false);
        const errorMsg =
          confirmationRef.current?.getLastError?.() || "Failed to create order";
        setOrderFailedError(errorMsg);
        setShowFailedRetryModal(true);
      }
    } finally {
      setIsUpdatingOrder(false);
    }
  };

  const handleRetrySubmit = async () => {
    setIsRetryingOrder(true);
    try {
      const success = await confirmationRef.current?.handleSubmitOrder(
        undefined,
        {
          notify_agent: role === "agent" ? true : notifyAgent,
          notify_vendor: notifyVendor,
          notify_admin: role === "agent" ? true : notifyAdmin,
        },
      );
      if (success) {
        setShowFailedRetryModal(false);
        setIsSubmitted(true);
      } else {
        const errorMsg =
          confirmationRef.current?.getLastError?.() || "Failed to create order";
        setOrderFailedError(errorMsg);
      }
    } finally {
      setIsRetryingOrder(false);
    }
  };

  // Check token and listen to login events
  useEffect(() => {
    const checkAuth = () => {
      // Support both agentToken (book-now login) and token (dashboard login)
      const token =
        localStorage.getItem("agentToken") || localStorage.getItem("token");
      setIsAuthenticated(!!token);
    };

    checkAuth();
    window.addEventListener("agentLogin", checkAuth);
    return () => window.removeEventListener("agentLogin", checkAuth);
  }, []);

  // Refetch services when user authenticates in book-now mode
  useEffect(() => {
    if (isBookNowMode && isAuthenticated) {
      const token =
        localStorage.getItem("agentToken") || localStorage.getItem("token");
      if (token) {
        setIsServicesLoading(true);
        GetServices(token, orgSlug)
          .then((res: { data: ServiceType[] }) =>
            setServicesData(Array.isArray(res.data) ? res.data : []),
          )
          .finally(() => setIsServicesLoading(false));
      }
    }
  }, [
    isAuthenticated,
    isBookNowMode,
    setServicesData,
    setIsServicesLoading,
    orgSlug,
  ]);

  useEffect(() => {
    const isTransfer = searchParams.get("transfer") === "true";
    if (!userId && !isEdit && !isTransfer) {
      resetOrderData();
    } else {
      // Ensure edit/add-service sessions never inherit a stale isSubmitted=true from a prior order
      setIsSubmitted(false);
    }
    setIsContextReady(true);
  }, [userId, isEdit, searchParams, resetOrderData, setIsSubmitted]);

  useEffect(() => {
    const hasStartedBooking =
      ["services", "schedule", "contact", "order"].includes(active) ||
      Boolean(selectedListingId) ||
      Boolean(tempPropertyData?.address?.trim()) ||
      selectedServices.length > 0 ||
      selectedSlots.length > 0;

    if (hasStartedBooking && !isSubmitted) {
      if (!isOrderUpdate) {
        setIsDirty(true, {
          title: "Leave Without Saving Booking?",
          description:
            "Your booking has not been submitted yet. If you leave this page now, your booking will not be saved and all entered property, service, and schedule details will be lost.",
          confirmLabel: "Leave & Discard",
          cancelLabel: "Stay on Page",
        });
      } else {
        setIsDirty(true, {
          title: "Discard Unsaved Booking Changes?",
          description:
            "You have unsaved changes to this booking. If you leave this page now, your updates will not be saved and all unsaved changes will be lost.",
          confirmLabel: "Discard & Leave",
          cancelLabel: "Stay on Page",
        });
      }
    } else {
      setIsDirty(false);
    }

    return () => {
      setIsDirty(false);
    };
  }, [
    active,
    isSubmitted,
    isOrderUpdate,
    selectedListingId,
    tempPropertyData?.address,
    selectedServices.length,
    selectedSlots.length,
    setIsDirty,
  ]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [active]);

  useEffect(() => {
    const token =
      localStorage.getItem("agentToken") || localStorage.getItem("token");
    if (token) {
      setIsServicesLoading(true);
      // Fetch global data
      Promise.all([
        GetServices(token, orgSlug).then((res: { data: ServiceType[] }) =>
          setServicesData(Array.isArray(res.data) ? res.data : []),
        ),
        Get().then((res: { data: Agent[] }) =>
          setAgentsData(Array.isArray(res.data) ? res.data : []),
        ),
        GetPackages(token, orgSlug).then((res: { data: Packages[] }) =>
          setPackagesData(Array.isArray(res.data) ? res.data : []),
        ),
        GetVendors(token, orgSlug, true).then((res: { data: any[] }) =>
          setVendorsData(Array.isArray(res.data) ? res.data : []),
        ),
      ])
        .catch((err) => console.log("Error fetching global data:", err))
        .finally(() => setIsServicesLoading(false));
    } else if (isBookNowMode) {
      if (!orgSlug) {
        setServicesData([]);
        setVendorsData([]);
        setIsServicesLoading(false);
        return;
      }
      setIsServicesLoading(true);
      // Fetch public services and vendors for guests
      Promise.all([
        fetchServicesForBookNow(orgSlug).then((res) =>
          setServicesData(Array.isArray(res) ? res : []),
        ),
        fetchVendorForBookNow(undefined, orgSlug).then((res) =>
          setVendorsData(Array.isArray(res) ? res : []),
        ),
      ])
        .catch((err) =>
          console.log("Error fetching public services/vendors:", err),
        )
        .finally(() => setIsServicesLoading(false));
    }
  }, [
    setServicesData,
    setAgentsData,
    setPackagesData,
    setVendorsData,
    setIsServicesLoading,
    isBookNowMode,
    orgSlug,
  ]);
  const handleDoneClick = () => {
    if (isBookNowMode) {
      router.push("/dashboard/calendar");
    } else {
      router.push("/dashboard/listings");
    }
    resetOrderData();
  };
  useEffect(() => {
    if (currentUser) {
      setSelectedAgentId(currentUser.agent?.uuid || "");
      setSelectedListingId(currentUser.property?.uuid || "");
      setSelectedCurrentListing((currentUser.property as any) || null);
      if (currentUser.property) {
        const prop = currentUser.property as any;
        setTempPropertyData({
          address: prop.address || prop.property_address || "",
          city: prop.city || "",
          province: prop.province || "",
          country: prop.country || "CA",
          postal_code: prop.postal_code || "",
          square_footage: prop.square_footage
            ? Number(prop.square_footage)
            : undefined,
          lot_size: prop.lot_size || undefined,
          year_constructed:
            prop.year_constructed !== undefined &&
            prop.year_constructed !== null
              ? Number(prop.year_constructed)
              : undefined,
          parking_spots:
            prop.parking_spots !== undefined && prop.parking_spots !== null
              ? Number(prop.parking_spots)
              : undefined,
          bedrooms:
            prop.bedrooms !== undefined && prop.bedrooms !== null
              ? Number(prop.bedrooms)
              : undefined,
          bathrooms:
            prop.bathrooms !== undefined && prop.bathrooms !== null
              ? Number(prop.bathrooms)
              : undefined,
          listing_price: prop.listing_price
            ? Number(prop.listing_price)
            : undefined,
          mls_number: prop.mls_number || "",
          agent_id: currentUser.agent?.uuid || "",
          property_type: prop.property_type || "",
          property_status: prop.property_status || "",
          heading: prop.heading || "",
          description: prop.description || "",
          suite: prop.suite || "",
        });
      }
      setSelectedServices(() => {
        const orderCancelledByRaw = String(
          (currentUser as any).cancelled_by_type || "",
        ).toLowerCase();
        const orderCancelledByLabel = orderCancelledByRaw.includes("subaccount")
          ? "Sub-Account"
          : orderCancelledByRaw.includes("agent")
            ? "Agent"
            : orderCancelledByRaw.includes("user")
              ? "Admin"
              : undefined;
        const orderCancellationFee = Number(
          (currentUser as any).cancellation_fee || 0,
        );
        const orderCancellationReason = (currentUser as any).cancellation_reason
          ? String((currentUser as any).cancellation_reason)
          : undefined;

        return (currentUser.services || []).map((s: OrderService) => {
          const isSvcCancelled =
            String((s as any).status || "").toLowerCase() === "cancelled";
          const svcCancelledByRaw = String(
            (s as any).cancelled_by_type || "",
          ).toLowerCase();
          const svcCancelledByLabel = svcCancelledByRaw.includes("subaccount")
            ? "Sub-Account"
            : svcCancelledByRaw.includes("agent")
              ? "Agent"
              : svcCancelledByRaw.includes("user")
                ? "Admin"
                : orderCancelledByLabel;
          const svcFee = Number(
            (s as any).cancellation_fee ??
              (isSvcCancelled ? orderCancellationFee : 0),
          );
          return {
            title: s.service.name,
            uuid: s.service.uuid, // Service template UUID
            id: String(s.service.id),
            service_uuid: s.uuid, // Order service UUID for updates
            price: Number(s.amount),
            quantity: s.option?.quantity ?? 1,
            option_id:
              s.option?.uuid ||
              (s.option_id
                ? String(s.option_id)
                : s.option?.id
                  ? String(s.option.id)
                  : undefined),
            service_duration: s.option?.service_duration,
            custom: s.custom,
            optionName: s.option?.title ?? s.custom ?? "",
            payment_status: s.payment_status,
            is_completed: s.is_completed,
            status: (s as any).status,
            cancelled_by_label: isSvcCancelled
              ? svcCancelledByLabel
              : undefined,
            cancellation_fee: isSvcCancelled && svcFee > 0 ? svcFee : undefined,
            cancellation_reason: isSvcCancelled
              ? (s as any).cancellation_reason || orderCancellationReason
              : undefined,
            is_travel_required: (s.service as any)?.is_travel_required,
            allow_travel: (s.service as any)?.allow_travel,
            allowed_travel: (s.service as any)?.allowed_travel,
            type: (s.service as any)?.type,
            vendor_id:
              (s as any).vendor_id ||
              (s as any).vendor?.uuid ||
              (currentUser.slots || []).find(
                (sl) => sl.service_id === s.service.id,
              )?.vendor?.uuid,
          };
        });
      });
      setCustomServiceNames(() => {
        const names: Record<string, string> = {};
        (currentUser.services || []).forEach((s: OrderService) => {
          if (s.custom) {
            names[s.service.uuid] = s.custom;
          }
        });
        return names;
      });

      // Set customPrices
      setCustomPrices(() => {
        const prices: Record<string, string> = {};
        (currentUser.services || []).forEach((s: OrderService) => {
          if (s.custom) {
            prices[s.service.uuid] = s.amount;
          }
        });
        return prices;
      });
      setSelectedOptions(() => {
        const options: Record<string, string> = {};
        currentUser.services.forEach((service: OrderService) => {
          if (service.option?.title) {
            options[service.service.uuid] = service.option.title;
          } else if (service.custom) {
            options[service.service.uuid] = "custom";
          } else {
            options[service.service.uuid] = "";
          }
        });
        return options;
      });
      setSelectedSlots(
        (currentUser.slots || [])
          .filter(
            (slot: OrderSlot) =>
              String((slot as any).status || "").toLowerCase() !== "cancelled",
          )
          .flatMap((slot: OrderSlot) => {
            const matchedService = (currentUser.services || []).find(
              (s: OrderService) => s.service?.id === slot.service_id,
            );

            const chunks = splitSlotInto15MinChunks(
              slot.start_time,
              slot.end_time,
            );

            return chunks.map((chunk) => ({
              ...slot,
              start_time: chunk.start_time,
              end_time: chunk.end_time,
              vendor_id: slot.vendor?.uuid || slot.vendor_id || "",
              service_id:
                matchedService?.service?.uuid || String(slot.service_id),
              show_all_vendors: Number(slot.show_all_vendors),
              schedule_override: Number(slot.schedule_override),
              recommend_time: Number(slot.recommend_time),
              est_time: slot.est_time ? Number(slot.est_time) : null,
              distance: slot.distance ? Number(slot.distance) : null,
              km_price: slot.km_price ? Number(slot.km_price) : null,
            }));
          }),
      );

      setAgentNotes(() => {
        if (typeof currentUser.notes === "string") {
          try {
            const parsed = JSON.parse(currentUser.notes);
            return Array.isArray(parsed)
              ? parsed.filter((n: any) => n?.note && String(n.note).trim())
              : [];
          } catch {
            return [];
          }
        }
        return Array.isArray(currentUser.notes)
          ? currentUser.notes.filter(
              (n: any) => n?.note && String(n.note).trim(),
            )
          : [];
      });
      setCoAgents(() => {
        if (typeof currentUser.co_agents === "string") {
          try {
            const parsed = JSON.parse(currentUser.co_agents);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        }
        return Array.isArray(currentUser.co_agents)
          ? currentUser.co_agents
          : [];
      });
      setIsSplitInvoice(currentUser.split_invoice || false);
      setLastPopulatedAgentId(currentUser.agent?.uuid || "");
      if (currentUser.meta) {
        try {
          const parsedMeta =
            typeof currentUser.meta === "string"
              ? JSON.parse(currentUser.meta)
              : currentUser.meta;
          if (
            parsedMeta?.floorplan_areas &&
            Array.isArray(parsedMeta.floorplan_areas)
          ) {
            setFloorplanAreas(parsedMeta.floorplan_areas);
          }
          if (
            parsedMeta?.floorplan_notes &&
            typeof parsedMeta.floorplan_notes === "string"
          ) {
            setFloorplanNotes(parsedMeta.floorplan_notes);
          }
        } catch (e) {
          console.error("Failed to parse order meta for floorplan areas", e);
        }
      }
      setTimeout(() => {
        setInitComplete(true);
      }, 50);
    }
  }, [
    currentUser,
    setSelectedAgentId,
    setSelectedListingId,
    setSelectedCurrentListing,
    setTempPropertyData,
    setSelectedServices,
    setAgentNotes,
    setCoAgents,
    setIsSplitInvoice,
    setSelectedSlots,
    setSelectedOptions,
    setInitComplete,
    setCustomServiceNames,
    setCustomPrices,
    setLastPopulatedAgentId,
    setFloorplanAreas,
    setFloorplanNotes,
  ]);
  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      console.log("Token not found.");
      return;
    }

    if (userId) {
      GetOne(token, userId)
        .then((data) => setCurrentUser(data.data))
        .catch((err) => console.log(err.message));
    } else {
      console.log("User ID is undefined.");
    }
  }, [userId]);

  const handleNext = () => {
    const currentIndex = tabs.indexOf(active);
    const nextIndex = currentIndex + 1;

    if (active === "services" && isBookNowMode && !isAuthenticated) {
      setShowSignIn(true);
      return;
    }

    if (active === "schedule") {
      const newInvalidServices: string[] = [];
      let firstErrorToastShown = false;

      const servicesToSchedule = isEdit
        ? selectedServices.filter(
            (s) =>
              String((s as any).status || "").toLowerCase() !== "cancelled",
          )
        : selectedServices.filter(
            (s) =>
              !(s as any).service_uuid &&
              String((s as any).status || "").toLowerCase() !== "cancelled",
          );
      const squareFootage =
        tempPropertyData?.square_footage ||
        selectedCurrentListing?.square_footage;

      for (const service of servicesToSchedule) {
        const serviceUuid =
          typeof service === "string" ? service : service.uuid;
        if (!serviceUuid) continue;

        // Non-travel services do not require a time slot or mandatory vendor
        const isTravelReq = isServiceRequiringTravel(service, servicesData);
        if (!isTravelReq) {
          continue;
        }

        const globalService = servicesData?.find(
          (s) =>
            s.uuid === serviceUuid ||
            (service.id && String(s.id) === String(serviceUuid)),
        );

        const productOption = globalService?.product_options?.find(
          (opt) =>
            opt.uuid === (service as any).option_id ||
            (opt.id && String(opt.id) === String((service as any).option_id)),
        );

        const serviceSlots = selectedSlots.filter(
          (s) =>
            s.service_id === serviceUuid ||
            String(s.service_id) === String(serviceUuid) ||
            (service.id && String(s.service_id) === String(service.id)),
        );
        const assignedVendorId =
          serviceSlots[0]?.vendor?.uuid ||
          serviceSlots[0]?.vendor_id ||
          (service as any).vendor_id;
        const assignedVendor = assignedVendorId
          ? vendorsData.find((v) => v.uuid === assignedVendorId)
          : undefined;
        const vendorAdjustment = getVendorServiceTimeAdjustment(
          assignedVendor,
          globalService || service,
          productOption || (service as any).option_id,
        );

        const requiredDuration = getEffectiveServiceDuration(
          productOption,
          globalService,
          squareFootage,
          vendorAdjustment,
        );

        const currentDuration = serviceSlots.length * 15;

        const bookedDuration =
          bookedServiceDurations[serviceUuid] ??
          (service.id
            ? bookedServiceDurations[String(service.id)]
            : undefined) ??
          0;
        const hasBookedOverride = Boolean(
          bookedServiceOverrides[serviceUuid] ??
          (service.id ? bookedServiceOverrides[String(service.id)] : undefined),
        );
        const bookedSlotKeys =
          bookedServiceSlotKeys[serviceUuid] ??
          (service.id ? bookedServiceSlotKeys[String(service.id)] : undefined);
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
          isAdmin: role === "admin",
          hasSelectedSlots: serviceSlots.length > 0,
        });

        if (!slotValidation.isValid) {
          newInvalidServices.push(serviceUuid);
          if (!firstErrorToastShown) {
            const slotsNeeded = Math.ceil(
              (slotValidation.minRequiredDuration - currentDuration) / 15,
            );
            toast.error(
              `Please add ${slotsNeeded > 0 ? slotsNeeded : 1} more slot(s) for "${service.title}". Required: ${slotValidation.minRequiredDuration} min, Selected: ${currentDuration} min`,
            );
            firstErrorToastShown = true;
          }
        }
      }

      setInvalidServices(newInvalidServices);
      if (newInvalidServices.length > 0) return;
    }

    if (isValid() && nextIndex < tabs.length) {
      setActive(tabs[nextIndex]);
      setInvalidServices([]); // Clear errors on successful navigation
    }
  };

  const validateScheduleServices = () => {
    const servicesToSchedule = isEdit
      ? selectedServices.filter(
          (s) => String((s as any).status || "").toLowerCase() !== "cancelled",
        )
      : selectedServices.filter(
          (s) =>
            !(s as any).service_uuid &&
            String((s as any).status || "").toLowerCase() !== "cancelled",
        );
    const squareFootage =
      tempPropertyData?.square_footage ||
      selectedCurrentListing?.square_footage;
    const invalidServiceIds: string[] = [];

    servicesToSchedule.forEach((service) => {
      const serviceId = typeof service === "string" ? service : service.uuid;
      if (!serviceId) return;

      // Non-travel services do not require a time slot or mandatory vendor
      if (!isServiceRequiringTravel(service, servicesData)) {
        return;
      }

      const globalService = servicesData?.find(
        (s) =>
          s.uuid === serviceId ||
          (service.id && String(s.id) === String(serviceId)),
      );

      const productOption = globalService?.product_options?.find(
        (opt) =>
          opt.uuid === (service as any).option_id ||
          (opt.id && String(opt.id) === String((service as any).option_id)),
      );
      const serviceSlots = selectedSlots.filter(
        (slot) =>
          slot.service_id === serviceId ||
          String(slot.service_id) === String(serviceId) ||
          (service.id && String(slot.service_id) === String(service.id)),
      );
      const assignedVendorId =
        serviceSlots[0]?.vendor?.uuid ||
        serviceSlots[0]?.vendor_id ||
        (service as any).vendor_id;
      const assignedVendor = assignedVendorId
        ? vendorsData.find((v) => v.uuid === assignedVendorId)
        : undefined;
      const vendorAdjustment = getVendorServiceTimeAdjustment(
        assignedVendor,
        globalService || service,
        productOption || (service as any).option_id,
      );
      const requiredDuration = getEffectiveServiceDuration(
        productOption,
        globalService,
        squareFootage,
        vendorAdjustment,
      );
      const currentDuration = serviceSlots.length * 15;

      const bookedDuration =
        bookedServiceDurations[serviceId] ??
        (service.id ? bookedServiceDurations[String(service.id)] : undefined) ??
        0;
      const hasBookedOverride = Boolean(
        bookedServiceOverrides[serviceId] ??
        (service.id ? bookedServiceOverrides[String(service.id)] : undefined),
      );
      const bookedSlotKeys =
        bookedServiceSlotKeys[serviceId] ??
        (service.id ? bookedServiceSlotKeys[String(service.id)] : undefined);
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
        isAdmin: role === "admin",
        hasSelectedSlots: serviceSlots.length > 0,
      });

      if (!slotValidation.isValid) {
        if (!invalidServiceIds.includes(serviceId)) {
          invalidServiceIds.push(serviceId);
        }
      }
    });

    return invalidServiceIds;
  };

  const handleTabClick = (tabName: string) => {
    const currentIndex = tabs.indexOf(active);
    const targetIndex = tabs.indexOf(tabName);

    // Allow moving backward freely
    if (targetIndex < currentIndex) {
      setActive(tabName);
    }
    // For moving forward, validate current tab
    else if (targetIndex > currentIndex && isValid()) {
      setActive(tabName);
    }
    // If on same tab, allow click
    else if (targetIndex === currentIndex) {
      setActive(tabName);
    }
  };

  const handleBack = () => {
    const currentIndex = tabs.indexOf(active);
    const prevIndex = currentIndex - 1;
    if (prevIndex >= 0) {
      setActive(tabs[prevIndex]);
    }
  };
  const isValid = () => {
    if (active === "property" && isPropertyValid) {
      return true;
    } else if (active === "services" && selectedServices.length > 0) {
      if (!isEdit) {
        // Must have at least one new service selected (without service_uuid)
        return selectedServices.some((s) => !(s as any).service_uuid);
      }
      return true;
    } else if (active === "schedule") {
      const servicesToSchedule = isEdit
        ? selectedServices.filter(
            (s) =>
              String((s as any).status || "").toLowerCase() !== "cancelled",
          )
        : selectedServices.filter(
            (s) =>
              !(s as any).service_uuid &&
              String((s as any).status || "").toLowerCase() !== "cancelled",
          );
      if (servicesToSchedule.length === 0) return false;

      const invalidScheduleServices = validateScheduleServices();
      return invalidScheduleServices.length === 0;
    } else if (active === "contact") {
      return true;
    } else if (active === "order") {
      return true;
    }
    return false;
  };

  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    // Find the closest ancestor with overflow-x-hidden that might be blocking sticky
    // The layout has a div with "flex-1 overflow-x-hidden"
    let ancestor = header.parentElement;
    while (ancestor) {
      const style = window.getComputedStyle(ancestor);
      if (
        style.overflowX === "hidden" ||
        ancestor.classList.contains("overflow-x-hidden")
      ) {
        ancestor.style.setProperty("overflow-x", "visible", "important");
        ancestor.style.setProperty("overflow-y", "visible", "important"); // Ensure Y isn't affected negatively if needed, though usually x-hidden causes block
        // Actually, cleaning up 'overflow' shorthand might be safer, but specifically we want to kill the 'hidden' effect

        // We keep a reference to clean up
        const target = ancestor;
        return () => {
          target.style.removeProperty("overflow-x");
          target.style.removeProperty("overflow-y");
        };
      }
      ancestor = ancestor.parentElement;
    }
  }, []);

  const canNavigateTo = (tabName: string) => {
    const targetIndex = tabs.indexOf(tabName);
    const currentIndex = tabs.indexOf(active);

    // Can always go backward
    if (targetIndex <= currentIndex) return true;

    // Require authentication only when moving past 'services' (index 1)
    if (isBookNowMode && !isAuthenticated && targetIndex > 1) return false;

    // Check each tab up to the one before target
    for (let i = 0; i < targetIndex; i++) {
      const tabToCheck = tabs[i];

      // Property tab validation
      if (tabToCheck === "property" && !isPropertyValid) return false;

      // Services tab validation
      if (tabToCheck === "services" && selectedServices.length === 0)
        return false;

      // Schedule tab validation
      if (tabToCheck === "schedule") {
        const invalidScheduleServices = validateScheduleServices();
        if (invalidScheduleServices.length > 0) return false;
      }
    }
    return true;
  };

  const headerBg = `color-mix(in srgb, ${roleSettings.pageBg} 90%, black)`;
  const fieldBg = `color-mix(in srgb, ${roleSettings.pageBg} 95%, black)`;
  const fieldBorder = `color-mix(in srgb, ${roleSettings.pageBg} 80%, black)`;

  const isPast = isPastBooking(currentUser);

  return (
    // <OrderProvider>
    <div
      className="font-alexandria"
      style={{ backgroundColor: roleSettings.pageBg }}
    >
      <RealtorSignInModal
        open={showSignIn}
        setOpen={setShowSignIn}
        accentColor={roleSettings.pageTabColor}
        description="Please sign in or sign up for scheduling."
      />
      <div
        ref={headerRef}
        className={`w-full min-h-[80px] h-auto py-3 md:py-0 font-alexandria sticky ${isBookNowMode ? "top-[104px]" : "top-0"} z-50 flex flex-col md:flex-row justify-between gap-3 md:gap-0 px-[20px] items-center border-b`}
        style={{
          backgroundColor: headerBg,
          borderColor: fieldBorder,
          boxShadow: "0px 4px 4px #0000001F",
        }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <p
            className={`text-[16px] md:text-[24px] font-[400]`}
            style={{ color: roleSettings.pageTabColor }}
          >
            {" "}
            Orders
            {currentUser
              ? ` › ${currentUser.id} ${`(${currentUser?.property?.address})`}`
              : " › Add New Order"}
          </p>
        </div>
        <div className="flex gap-2">
          {active !== "property" && !isSubmitted && (
            <Button
              onClick={handleBack}
              className={`w-[110px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] bg-white text-[14px] md:text-[16px] font-[400] flex gap-[5px] items-center transition-all`}
              style={{
                borderColor: roleSettings.pageTabColor,
                color: roleSettings.pageTabColor,
              }}
            >
              Back
            </Button>
          )}

          {active !== "order" ? (
            <Button
              onClick={handleNext}
              disabled={!isValid()}
              className={`w-[110px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-[14px] md:text-[16px] font-[400] text-white flex gap-[5px] items-center justify-center transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
              style={{
                backgroundColor: isValid()
                  ? roleSettings.pageTabColor
                  : "#BBBBBB",
                borderColor: isValid() ? roleSettings.pageTabColor : "#BBBBBB",
              }}
            >
              Next
            </Button>
          ) : isSubmitted ? (
            <Button
              onClick={handleDoneClick}
              className={`w-[110px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-white text-[14px] md:text-[16px] font-[400] flex gap-[5px] items-center transition-all`}
              style={{
                backgroundColor: roleSettings.pageTabColor,
                borderColor: roleSettings.pageTabColor,
              }}
            >
              Done
            </Button>
          ) : (
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {isPast && role !== "admin" && (
                <span className="text-[12px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                  Past appointments cannot be modified by agents. Please contact
                  an admin.
                </span>
              )}
              <Button
                disabled={
                  isLoading ||
                  isUpdatingOrder ||
                  isRetryingOrder ||
                  (isPast && role !== "admin")
                }
                title={
                  isPast && role !== "admin"
                    ? "Past appointments cannot be modified by agents. Please contact an admin."
                    : undefined
                }
                onClick={async (e) => {
                  if (isOrderUpdate) {
                    handleOpenSubmitModal(e);
                  } else {
                    setIsUpdatingOrder(true);
                    try {
                      const success =
                        await confirmationRef.current?.handleSubmitOrder(e);
                      if (success) {
                        setIsSubmitted(true);
                      } else {
                        const errorMsg =
                          confirmationRef.current?.getLastError?.() ||
                          "Failed to create order";
                        setOrderFailedError(errorMsg);
                        setShowFailedRetryModal(true);
                      }
                    } finally {
                      setIsUpdatingOrder(false);
                    }
                  }
                }}
                className={`w-[110px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-[14px] md:text-[16px] font-[400] text-white flex gap-[5px] items-center justify-center transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
                style={{
                  backgroundColor: roleSettings.pageTabColor,
                  borderColor: roleSettings.pageTabColor,
                }}
              >
                {isLoading || isUpdatingOrder || isRetryingOrder ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Submit"
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
      <div
        className={`sticky ${isBookNowMode ? "top-[184px]" : "top-[80px]"} z-40 flex justify-center items-center gap-x-2.5 px-0 sm:px-[14px] py-[19px] border-t-[1px] border-b-[1px] h-[80px] text-[18px] font-[600] shadow-sm`}
        style={{ backgroundColor: fieldBg, borderColor: fieldBorder }}
      >
        <OrderStepper
          currentTab={active}
          onTabChange={handleTabClick}
          steps={steps}
          canNavigateTo={canNavigateTo}
          userType={role}
        />
      </div>

      {isContextReady && (
        <div>
          {active === "property" && (
            <div>
              <Property onSetActiveTab={setActive} />
            </div>
          )}
          {active === "services" && (
            <div>
              <Services showAll={false} />
            </div>
          )}
          {active === "schedule" && (
            <div>
              <Schedule
                invalidServices={invalidServices}
                bookedServiceDurations={bookedServiceDurations}
                bookedServiceOverrides={bookedServiceOverrides}
                bookedServiceSlotKeys={bookedServiceSlotKeys}
              />
            </div>
          )}
          {active === "contact" && (
            <div>
              <Contact />
            </div>
          )}
          {active === "order" && (
            <div>
              <Confirmation ref={confirmationRef} />
            </div>
          )}
        </div>
      )}

      <AlertDialog open={showConfirmation} onOpenChange={setShowConfirmation}>
        <AlertDialogContent className="w-[320px] md:w-[565px] max-w-[565px] rounded-[8px] p-4 md:p-6 gap-[10px] font-alexandria">
          <AlertDialogHeader className="mb-2">
            <AlertDialogTitle
              className={`flex items-center justify-between ${userType}-text text-[18px] font-[600] border-b-[1px] border-[#E4E4E4] pb-2`}
            >
              SAVE AND EXIT
              <AlertDialogCancel
                onClick={() => setShowConfirmation(false)}
                className="border-none !shadow-none p-0 h-auto bg-transparent hover:bg-transparent"
              >
                <X className="!w-[20px] !h-[20px] cursor-pointer text-[#7D7D7D]" />
              </AlertDialogCancel>
            </AlertDialogTitle>
          </AlertDialogHeader>

          <div className="flex items-start gap-3">
            <div className="w-fit">
              <WarningIcon width={48} />
            </div>
            <AlertDialogDescription className="text-[16px] font-[400] text-[#666666]">
              Are you sure you want to save and exit? This cannot be undone.
            </AlertDialogDescription>
          </div>

          <div className="mt-4 flex justify-start items-center gap-8 border-b-[1px] border-[#E4E4E4] pb-3">
            {role !== "agent" && (
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id="notifyAgent"
                  checked={notifyAgent}
                  onCheckedChange={(checked) =>
                    setNotifyAgent(Boolean(checked))
                  }
                  className="w-5 h-5 rounded-[4px] cursor-pointer text-white data-[state=checked]:text-white border-[#BBBBBB]"
                  style={{
                    backgroundColor: notifyAgent
                      ? roleSettings.pageTabColor
                      : undefined,
                    borderColor: notifyAgent
                      ? roleSettings.pageTabColor
                      : "#BBBBBB",
                  }}
                />
                <label
                  htmlFor="notifyAgent"
                  className="text-[16px] font-[400] text-[#666666] cursor-pointer select-none"
                >
                  Inform Agent
                </label>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <Checkbox
                id="notifyVendor"
                checked={notifyVendor}
                onCheckedChange={(checked) => setNotifyVendor(Boolean(checked))}
                className="w-5 h-5 rounded-[4px] cursor-pointer text-white data-[state=checked]:text-white border-[#BBBBBB]"
                style={{
                  backgroundColor: notifyVendor
                    ? roleSettings.pageTabColor
                    : undefined,
                  borderColor: notifyVendor
                    ? roleSettings.pageTabColor
                    : "#BBBBBB",
                }}
              />
              <label
                htmlFor="notifyVendor"
                className="text-[16px] font-[400] text-[#666666] cursor-pointer select-none"
              >
                Inform Vendor
              </label>
            </div>
          </div>

          <AlertDialogFooter className="flex flex-col md:flex-row md:justify-end gap-[5px] mt-2 font-alexandria">
            <AlertDialogCancel
              onClick={() => setShowConfirmation(false)}
              disabled={isUpdatingOrder}
              className={`bg-white w-full md:w-[170px] h-[44px] text-[20px] font-[400] ${userType}-text ${userType}-border text-[#0078D4] hover-${userType}-bg hover:opacity-95 ${userType}-button`}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isUpdatingOrder}
              className={`${userType}-border hover:opacity-95 text-white ${userType}-bg hover-${userType}-bg w-full md:w-[170px] h-[44px] font-[400] text-[20px] flex items-center justify-center gap-2`}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmSubmit();
              }}
            >
              {isUpdatingOrder && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>OK</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Order Creation Failed - Retry Modal */}
      <AlertDialog
        open={showFailedRetryModal}
        onOpenChange={setShowFailedRetryModal}
      >
        <AlertDialogContent className="w-[340px] md:w-[540px] max-w-[540px] rounded-[10px] p-5 md:p-6 gap-4 font-alexandria shadow-lg">
          <AlertDialogHeader className="border-b border-[#E4E4E4] pb-3">
            <AlertDialogTitle className="flex items-center justify-between text-red-600 text-[18px] font-[600]">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                <span>Order Creation Failed</span>
              </div>
              <AlertDialogCancel
                onClick={() => setShowFailedRetryModal(false)}
                className="border-none !shadow-none p-0 h-auto bg-transparent hover:bg-transparent"
              >
                <X className="!w-[20px] !h-[20px] cursor-pointer text-[#7D7D7D]" />
              </AlertDialogCancel>
            </AlertDialogTitle>
          </AlertDialogHeader>

          <div className="flex items-start gap-3.5 my-1">
            <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center shrink-0 mt-0.5">
              <WarningIcon width={24} />
            </div>
            <div className="flex flex-col gap-1.5 text-[14px]">
              <p className="font-[600] text-gray-800">
                We could not complete your booking:
              </p>
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-[13px] leading-relaxed break-words font-medium">
                {orderFailedError ||
                  "An unexpected error occurred while processing your order."}
              </div>
              <p className="text-[#666666] text-[13px] mt-1">
                The property has already been saved to your account. You can
                click <strong>Retry Order</strong> to try creating the order
                again, or click <strong>Review Details</strong> to adjust your
                services or schedule.
              </p>
            </div>
          </div>

          <AlertDialogFooter className="flex flex-col-reverse md:flex-row md:justify-end gap-2.5 pt-2 border-t border-[#E4E4E4]">
            <AlertDialogCancel
              onClick={() => setShowFailedRetryModal(false)}
              disabled={isRetryingOrder}
              className="w-full md:w-[150px] h-[40px] text-[15px] font-[500] border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Review Details
            </AlertDialogCancel>
            <Button
              disabled={isRetryingOrder}
              onClick={handleRetrySubmit}
              className="w-full md:w-[160px] h-[40px] text-[15px] font-[500] text-white flex items-center justify-center gap-2 shadow-sm"
              style={{ backgroundColor: roleSettings.pageTabColor }}
            >
              {isRetryingOrder && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isRetryingOrder ? "Retrying..." : "Retry Order"}</span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    // </OrderProvider>
  );
};

export default OrderForm;

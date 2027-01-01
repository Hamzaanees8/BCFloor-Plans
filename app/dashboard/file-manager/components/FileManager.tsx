"use client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import React, { useEffect, useState, useRef } from "react";
import { BackArrow } from "@/components/Icons";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { GetOneOrder, EditOrderStatus } from "../../orders/orders";
import Service from "./2DFloor";
import { Order, Slot } from "../../orders/page";
import { GetServices } from "../../services/services";
import { Services } from "../../services/page";
import FileTab1 from "./HDRStill";
import FileTab2 from "./3DFloor";
import TourTabs from "./TourTabs";
import Video from "./Video";
import {
  MediaTypeToggle,
  MediaFilterType,
  MediaViewType,
} from "./MediaTypeToggle";
import { ExtraMediaAccordion } from "./ExtraMediaAccordion";
import CreateFeatureSheet, {
  CreateFeatureSheetRef,
} from "./CreateFeatureSheet";
import QuoteServiceTab from "./QuoteServiceTab";
import PrintServiceTab from "./PrintServiceTab";
import DownloadTab from "./DownloadTab";
import HiddenMediaModal from "./HiddenMediaModal";
import PackageLimitWarningModal from "./PackageLimitWarningModal";
import UpgradeServicePopup from "./UpgradeServicePopup";
import SelectMediaRequiredModal from "./SelectMediaRequiredModal";
import BlockedMediaMessage from "./BlockedMediaMessage";
import { useAppContext } from "@/app/context/AppContext";
import { Button } from "@/components/ui/button";
import ReleaseMediaConfirmDialog from "../../orders/components/ReleaseMediaConfirmDialog";
import RevokeMediaReleaseConfirmDialog from "../../orders/components/RevokeMediaReleaseConfirmDialog";
import MediaReleaseNoticeModal from "./MediaReleaseNoticeModal";
import { useFileManagerContext, Files } from "../FileManagerContext";
import { useGlobalFileUpload } from "@/context/GlobalFileUploadContext";
import { useUnsaved } from "@/app/context/UnsavedContext";
import { useOrganization } from "@/app/context/OrganizationContext";
import { toast } from "sonner";
import {
  GetInvoicesByOrder,
  PayInvoiceWithStripe,
  UpdateInvoiceExtraItems,
  UpdateInvoice,
  DownloadInvoice,
} from "../../invoice/invoice_api";
import InvoiceDocument from "../../invoice/components/InvoiceDocument";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { GetFilesData, GetTourSettings } from "../file-manager";
import { GetOneListing } from "../../listings/listing";
import { Listings } from "@/lib/types";
import SafeLink from "@/components/SafeLink";
import { GetTourDefaultSettings } from "@/app/dashboard/global-settings/global-settings";
import { Loader2, X, Edit2, Save, Trash2, Download, Film, Images } from "lucide-react";
import SendToClientModal from "./SendToClientModal";
import { resolveServicePrice } from "@/lib/pricingUtils";
import { isUserCoAgent } from "@/lib/permissions";
import { isVoidOrCancelled } from "../../billing/billing";
import {
  isRenewalInvoice,
  isMainInvoice,
  isInvoiceLinkedToService,
} from "../../invoice/invoice_utils";
import DeleteInvoiceModal from "../../invoice/components/DeleteInvoiceModal";
import OrderBillingModal from "./OrderBillingModal";
import HouseSheetModal from "./HouseSheetModal";

type OrerServices = NonNullable<Order>["services"][0];

export type MediaDateBoundary = {
  from: Date | null;
  to: Date | null;
};

const FileManager = () => {
  const router = useRouter();
  const { organization } = useOrganization();
  const orgName = organization?.slug?.toUpperCase() || "Tojuco Solutions";
  const API_URL = process.env.NEXT_PUBLIC_FILES_API_URL;
  const [servicesData, setServicesData] = React.useState<Services[]>([]);
  const [services, setServices] = React.useState<OrerServices[]>([]);

  // Helper to filter services for vendor including slot services and direct assigned non-travel services (like design_and_print)
  const filterServicesForVendor = React.useCallback(
    (
      orderServices: OrerServices[] | undefined,
      orderSlots: Slot[] | undefined,
      orderVendor: any,
      currentVendorUUID?: string,
      currentVendorId?: string | number,
      catalogServices?: Services[],
    ) => {
      if (!orderServices || !Array.isArray(orderServices)) return [];

      return orderServices.filter((srv: any) => {
        // 1. Check if vendor has a matching slot for this service in order.slots
        const hasMatchingSlot = (orderSlots ?? []).some((slot: Slot) => {
          const slotVendorUuid =
            slot.vendor?.uuid ||
            (typeof slot.vendor_id === "string" ? slot.vendor_id : undefined);
          const slotVendorId =
            (slot.vendor as any)?.id ||
            (typeof slot.vendor_id === "number" ? slot.vendor_id : undefined);

          const isSlotForVendor =
            (slotVendorUuid &&
              currentVendorUUID &&
              slotVendorUuid === currentVendorUUID) ||
            (currentVendorId &&
              (String(slotVendorId) === String(currentVendorId) ||
                String(slot.vendor_id) === String(currentVendorId))) ||
            (slot.vendor_id &&
              currentVendorUUID &&
              String(slot.vendor_id) === String(currentVendorUUID));

          if (!isSlotForVendor) return false;

          return (
            slot.service_id === srv.service_id ||
            String(slot.service_id) === String(srv.service_id) ||
            (srv.service?.id != null &&
              (slot.service_id === srv.service.id ||
                String(slot.service_id) === String(srv.service.id))) ||
            (srv.service?.uuid &&
              (slot.service_id === srv.service.uuid ||
                String(slot.service_id) === String(srv.service.uuid)))
          );
        });

        if (hasMatchingSlot) return true;

        // 2. Direct vendor assignment on the service item (e.g. non-slot services like design_and_print)
        const srvVendorUuid =
          srv.vendor?.uuid ||
          (srv as any).vendor_uuid ||
          (typeof srv.vendor_id === "string" ? srv.vendor_id : undefined);
        const srvVendorId =
          srv.vendor?.id ||
          (typeof srv.vendor_id === "number" ? srv.vendor_id : undefined);

        const isDirectlyAssigned = Boolean(
          (srvVendorUuid &&
            currentVendorUUID &&
            srvVendorUuid === currentVendorUUID) ||
          (currentVendorId &&
            (String(srvVendorId) === String(currentVendorId) ||
              String(srv.vendor_id) === String(currentVendorId))) ||
          (srv.vendor_id &&
            currentVendorUUID &&
            String(srv.vendor_id) === String(currentVendorUUID)),
        );

        if (isDirectlyAssigned) return true;

        // 3. Fallback: Order-level vendor assignment if service is design_and_print (or print category)
        const orderVendorUuid =
          orderVendor?.uuid ||
          (typeof orderVendor?.vendor_id === "string"
            ? orderVendor.vendor_id
            : undefined);
        const orderVendorId =
          orderVendor?.id ||
          (typeof orderVendor?.vendor_id === "number"
            ? orderVendor.vendor_id
            : undefined);

        const isOrderLevelVendor = Boolean(
          (orderVendorUuid &&
            currentVendorUUID &&
            orderVendorUuid === currentVendorUUID) ||
          (currentVendorId &&
            (String(orderVendorId) === String(currentVendorId) ||
              String(orderVendor?.vendor_id) === String(currentVendorId))) ||
          (orderVendor?.vendor_id &&
            currentVendorUUID &&
            String(orderVendor.vendor_id) === String(currentVendorUUID)),
        );

        const hasDifferentVendorAssigned = Boolean(
          (srvVendorUuid &&
            currentVendorUUID &&
            srvVendorUuid !== currentVendorUUID) ||
          (srv.vendor_id &&
            currentVendorUUID &&
            String(srv.vendor_id) !== String(currentVendorUUID) &&
            (!currentVendorId ||
              String(srv.vendor_id) !== String(currentVendorId))),
        );

        if (isOrderLevelVendor && !hasDifferentVendorAssigned) {
          const fullService =
            (catalogServices ?? []).find(
              (s) =>
                (s.uuid && s.uuid === srv.service?.uuid) ||
                (s.id != null && s.id === srv.service?.id) ||
                (s.id != null && s.id === srv.service_id),
            ) || srv.service;

          const sType = (
            (fullService as any)?.type ||
            (srv as any)?.type ||
            ""
          ).toLowerCase();
          const catName = (
            (fullService as any)?.category?.name ||
            (srv.service as any)?.category?.name ||
            ""
          ).toLowerCase();

          if (
            sType === "design_and_print" ||
            (catName === "print" && sType !== "flyer" && sType !== "tabloid")
          ) {
            return true;
          }
        }

        return false;
      });
    },
    [],
  );

  const [coAgentTransferSummary, setCoAgentTransferSummary] = useState<{
    has_transferred: boolean;
    all_transferred: boolean;
    owned_order_service_ids: number[];
    owned_service_ids: number[];
  } | null>(null);

  // --- Duplicate service grouping ---
  // Group services by service.uuid (definition UUID), sorted by created_at asc
  const groupedServices = React.useMemo(() => {
    const map = new Map<string, OrerServices[]>();
    (services ?? []).forEach((os) => {
      // Partial transfer for co-agent: hide transferred services, keep only paid/owned ones
      if (
        coAgentTransferSummary?.has_transferred &&
        !coAgentTransferSummary?.all_transferred
      ) {
        const ownedOsIds = coAgentTransferSummary.owned_order_service_ids || [];
        const ownedSvcIds = coAgentTransferSummary.owned_service_ids || [];
        const isOwned =
          (os.id != null && ownedOsIds.includes(Number(os.id))) ||
          (os.service_id != null && ownedSvcIds.includes(Number(os.service_id)));
        if (!isOwned) return;
      }

      // Lookup the full catalog service definition from servicesData if available
      const fullService =
        servicesData?.find(
          (s) =>
            (s.uuid && s.uuid === os.service?.uuid) ||
            (s.id != null && s.id === os.service?.id) ||
            (s.id != null && s.id === os.service_id),
        ) || os.service;

      const catName = (
        (fullService as any)?.category?.name ||
        (os.service as any)?.category?.name ||
        ""
      ).toLowerCase();
      const serviceType = (
        (fullService as any)?.type ||
        (os.service as any)?.type ||
        ""
      ).toLowerCase();

      // Exclude any service linked to a feature sheet (flyer/tabloid DIY print bookings are handled in the Feature Sheets tab)
      const hasFeatureSheet = Boolean(
        (os as any).feature_sheet_id ||
        (os as any).feature_sheet_uuid ||
        (os as any).feature_sheet ||
        ((os as any).custom &&
          (os as any).custom.toLowerCase().includes("feature sheet")),
      );
      if (hasFeatureSheet) return;

      // Handle Print category services or flyer/tabloid types:
      // If service is in category "Print", only include it if type === "design_and_print"
      // (Flyer and Tabloid DIY print requests are handled under the "Feature Sheets" tab)
      if (
        serviceType === "flyer" ||
        serviceType === "tabloid" ||
        (catName === "print" && serviceType !== "design_and_print")
      ) {
        return;
      }

      const key =
        os.service?.uuid ||
        fullService?.uuid ||
        (os.service_id ? String(os.service_id) : undefined) ||
        (os.service?.id ? String(os.service.id) : undefined);
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(os);
    });
    // Sort each group by created_at ascending
    map.forEach((group) =>
      group.sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      ),
    );
    return map;
  }, [services, servicesData, coAgentTransferSummary]);

  const [activeTab, setActiveTab] = useState<string>("download");

  const [activeServiceIndex, setActiveServiceIndex] = useState<number>(0);
  const [mediaFilterByService, setMediaFilterByService] = useState<Record<string, MediaFilterType>>({});
  const [orderData, setOrderData] = React.useState<Order | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const scrollHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      );
      const clientHeight = window.innerHeight;
      const scrollableHeight = scrollHeight - clientHeight;

      // Calculate the approximate height reduction when scrolled (shrink amount)
      // Max shrink amount is around 120px (header 25px + tabs 40px + listing sub-header 20px + booking sub-tabs 9px + local tab toolbars 22px)
      // We use 250px to provide a safe buffer and prevent scroll jitter (dancing) on short pages.
      const shrinkAmount = 250;

      setIsScrolled((prev) => {
        if (scrollY > 120) {
          if (prev) {
            // If already collapsed, keep collapsed unless we scroll up,
            // or if the remaining scrollable height is too small to sustain collapse.
            // But if we are clamped at the very bottom of the page, do not uncollapse.
            const isAtBottom = scrollY >= scrollableHeight - 10;
            if (isAtBottom && scrollableHeight > 0) {
              return true;
            }
            if (scrollableHeight < 120) {
              return false;
            }
            return true;
          } else {
            // If expanded, collapse only if we scrolled past 120 and the page has enough height to not immediately bounce back
            if (scrollableHeight >= 120 + shrinkAmount) {
              return true;
            }
            return false;
          }
        } else {
          // scrollY <= 120: ordinarily we uncollapse, EXCEPT if we were already collapsed
          // and the browser clamped us to the bottom of a very short page.
          if (prev) {
            const isAtBottom = scrollY >= scrollableHeight - 10;
            if (isAtBottom && scrollableHeight > 0) {
              return true;
            }
          }
          return false;
        }
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    // Evaluate initial scroll state
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [activeTab, activeServiceIndex]);

  const { userType } = useAppContext();
  const isAgentRole =
    userType === "agent" ||
    userType === "agent_admin" ||
    userType === "co_agent" ||
    userType === "assistant";
  const isAdmin =
    userType === "admin" ||
    userType === "superadmin" ||
    userType === "super_admin" ||
    (typeof window !== "undefined" &&
      ["admin", "superadmin", "super_admin"].includes(
        localStorage.getItem("userType") || "",
      ));
  const {
    selectedFiles,
    setSelectedFiles,
    selectedVideoFiles,
    setSelectedVideoFiles,
    links,
    floorFiles,
    setFloorFiles,
    droppedMarkers,
    delay,
    transition,
    selectedAudioTrack,
    autoPlay,
    filesData,
    setFilesData,
    setTransition,
    setSelectedAudioTrack,
    setDelay,
    changedFileUuids,
    setChangedFileUuids,
    setSelectionChangedUuids,
    setFileManagerMode,
    isSaving,
    setIsSaving,
    includeHidden,
    setIncludeHidden,
    deletedSnapshotUuids,
    setDeletedSnapshotUuids,
    setDroppedMarkers,
    tourSettings,
    tourDefaultSettings,
    setTourSettings,
    setTourDefaultSettings,
    approvalSelectedUuids,
    setApprovalSelectedUuids,
    heroType,
    setHeroType,
    realtorBranding,
    heroVideoUuid,
    setHeroVideoUuid,
    panAdjust,
    setPanAdjust,
    setMediaCacheVersion,
    setWatermarkProcessing,
  } = useFileManagerContext();
  const [isHiddenMediaModalOpen, setIsHiddenMediaModalOpen] = useState(false);
  const [selectMediaTarget, setSelectMediaTarget] = useState<{
    serviceUuid?: string;
    serviceName?: string;
  } | null>(null);
  const [isHiddenMediaFetching, setIsHiddenMediaFetching] = useState(false);
  const [currentOrderStatus, setCurrentOrderStatus] = useState<string>(
    orderData?.order_status || "",
  );
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const featureSheetRef = useRef<CreateFeatureSheetRef>(null);
  const { startUpload, isUploading } = useGlobalFileUpload();

  useEffect(() => {
    if (orderData?.order_status) {
      setCurrentOrderStatus(orderData.order_status);
    }
  }, [orderData?.order_status]);

  const handleUpdateOrderStatus = async (newStatus: string) => {
    if (!orderId) return;
    const token = localStorage.getItem("token") || "";
    setIsUpdatingStatus(true);
    try {
      await EditOrderStatus(
        orderId as string,
        { order_status: newStatus },
        token,
      );
      setCurrentOrderStatus(newStatus);
      if (orderData) {
        orderData.order_status = newStatus;
      }
      toast.success(`Order status updated to "${newStatus}"`);
    } catch (err: any) {
      console.error("Failed to update status:", err);
      toast.error(err?.message || "Failed to update order status");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const [showReleaseMediaConfirm, setShowReleaseMediaConfirm] = useState(false);
  const [showRevokeMediaConfirm, setShowRevokeMediaConfirm] = useState(false);
  const [showReleaseSuccessModal, setShowReleaseSuccessModal] = useState(false);
  const [, setIsReleaseBannerDismissed] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [isReleaseMediaLoading, setIsReleaseMediaLoading] = useState(false);
  const [isSendToClientOpen, setIsSendToClientOpen] = useState(false);
  const [sendToClientService, setSendToClientService] = useState<any>(null);
  const [isSqFtModalOpen, setIsSqFtModalOpen] = useState(false);

  const handleOpenSendToClient = (serviceToUse?: any) => {
    setSendToClientService(serviceToUse ?? activeService);
    setIsSendToClientOpen(true);
  };

  const handleApproveAllMediaForService = async (serviceToApprove?: any) => {
    const target = serviceToApprove ?? sendToClientService ?? activeService;
    const isTargetFile = (f: any) => {
      if (!target) return true;
      if (
        target.uuid &&
        (f.service?.uuid === target.uuid || f.service_uuid === target.uuid)
      )
        return true;
      if (
        target.id &&
        (String(f.service_id) === String(target.id) ||
          String(f.service?.id) === String(target.id))
      )
        return true;
      return false;
    };

    const filesToApprove =
      filesData?.files?.filter(
        (f) =>
          isTargetFile(f) &&
          !f.is_admin_approved &&
          !f.is_deleted &&
          !f.is_hidden,
      ) || [];
    if (filesToApprove.length === 0) return;

    const approvedFiles = filesToApprove.map((f) => ({
      ...f,
      is_admin_approved: true,
    }));

    setFilesData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files.map((f) => {
          if (isTargetFile(f) && !f.is_admin_approved) {
            return { ...f, is_admin_approved: true };
          }
          return f;
        }),
        links: (prev.links || []).map((l: any) => {
          if (
            (!target?.id || String(l.service_id) === String(target.id)) &&
            !l.is_admin_approved
          ) {
            return { ...l, is_admin_approved: true };
          }
          return l;
        }),
        ...(prev.tours
          ? {
              tours: {
                ...prev.tours,
                links: (prev.tours.links || []).map((l: any) => {
                  if (
                    (!target?.id ||
                      String(l.service_id) === String(target.id)) &&
                    !l.is_admin_approved
                  ) {
                    return { ...l, is_admin_approved: true };
                  }
                  return l;
                }),
              },
            }
          : {}),
      };
    });

    setChangedFileUuids((prevSet) => {
      const newSet = new Set(prevSet);
      filesToApprove.forEach((f) => newSet.add(f.uuid));
      return newSet;
    });

    setApprovalSelectedUuids(new Set());
    await handleSave(approvedFiles);
  };

  const handleSendToClientSuccess = (delivery?: any) => {
    const deliveredService = sendToClientService ?? activeService;
    setOrderData((prev: any) => {
      if (!prev) return prev;
      const prevMeta =
        typeof prev.meta === "string"
          ? (() => {
              try {
                return JSON.parse(prev.meta);
              } catch {
                return {};
              }
            })()
          : prev.meta || {};
      const prevHistory = Array.isArray(prevMeta.media_delivery_history)
        ? prevMeta.media_delivery_history
        : [];
      const nextMeta = delivery
        ? {
            ...prevMeta,
            media_delivery_history: [...prevHistory, delivery],
            last_media_sent_to_client: delivery,
          }
        : prevMeta;

      return {
        ...prev,
        meta: nextMeta,
        services:
          deliveredService && Array.isArray(prev.services)
            ? prev.services.map((s: any) => {
                if (
                  s.service?.uuid === deliveredService.uuid ||
                  s.service_id === deliveredService.id
                ) {
                  return { ...s, is_completed: true };
                }
                return s;
              })
            : prev.services,
      };
    });
    handleRefreshAll();
  };

  const handleToggleReleaseMedia = async (enable: boolean) => {
    if (enable) {
      setShowReleaseMediaConfirm(true);
    } else {
      setShowRevokeMediaConfirm(true);
    }
  };

  const executeReleaseMedia = async (enable: boolean) => {
    if (!orderId) return;
    const token = localStorage.getItem("token") || "";
    setIsReleaseMediaLoading(true);
    try {
      await EditOrderStatus(
        orderId as string,
        {
          release_media_before_payment: enable,
          suppress_email: true,
          _method: "PUT",
        },
        token,
      );
      if (orderData) {
        orderData.release_media_before_payment = enable;
        setOrderData({ ...orderData, release_media_before_payment: enable });
      }
      setShowReleaseMediaConfirm(false);
      setShowRevokeMediaConfirm(false);
      if (enable) {
        const currentId = orderId || orderData?.id;
        const currentUuid = orderData?.uuid;
        const wasDismissed =
          (currentId &&
            localStorage.getItem(
              `media_release_banner_dismissed_${currentId}`,
            ) === "true") ||
          (currentUuid &&
            localStorage.getItem(
              `media_release_banner_dismissed_${currentUuid}`,
            ) === "true");

        if (!wasDismissed) {
          setIsReleaseBannerDismissed(false);
        }
        setShowReleaseSuccessModal(true);
        toast.success("Media Released to Agent", {
          description:
            "Media access is unlocked. Background processing is generating unwatermarked images (typically takes a couple of minutes).",
          duration: 8000,
        });
      } else {
        toast.info("Media Release Revoked", {
          description: "Pre-payment media release has been revoked.",
        });
      }
      handleRefreshAll();
    } catch (err: any) {
      console.error("Failed to update media release:", err);
      toast.error(err?.message || "Failed to update media release status");
    } finally {
      setIsReleaseMediaLoading(false);
    }
  };

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    let ancestor = header.parentElement;
    while (ancestor) {
      const style = window.getComputedStyle(ancestor);
      if (
        style.overflowX === "hidden" ||
        ancestor.classList.contains("overflow-x-hidden")
      ) {
        ancestor.style.setProperty("overflow-x", "visible", "important");
        ancestor.style.setProperty("overflow-y", "visible", "important");

        const target = ancestor;
        return () => {
          target.style.removeProperty("overflow-x");
          target.style.removeProperty("overflow-y");
        };
      }
      ancestor = ancestor.parentElement;
    }
  }, []);

  const params = useParams();
  const searchParams = useSearchParams();
  const orderId = params?.id as string;
  const listingId = searchParams.get("listingId");
  const isListing = listingId ? true : false;

  // Persist media release banner dismissal per order
  useEffect(() => {
    const currentId = orderId || orderData?.id;
    const currentUuid = orderData?.uuid;
    if (!currentId && !currentUuid) return;
    try {
      const isDismissed =
        (currentId &&
          localStorage.getItem(
            `media_release_banner_dismissed_${currentId}`,
          ) === "true") ||
        (currentUuid &&
          localStorage.getItem(
            `media_release_banner_dismissed_${currentUuid}`,
          ) === "true");
      setIsReleaseBannerDismissed(Boolean(isDismissed));
    } catch (e) {
      console.error("Error reading release banner dismiss status:", e);
    }
  }, [orderId, orderData?.id, orderData?.uuid]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _handleDismissReleaseBanner = React.useCallback(() => {
    setIsReleaseBannerDismissed(true);
    const currentId = orderId || orderData?.id;
    const currentUuid = orderData?.uuid;
    try {
      if (currentId) {
        localStorage.setItem(
          `media_release_banner_dismissed_${currentId}`,
          "true",
        );
      }
      if (currentUuid) {
        localStorage.setItem(
          `media_release_banner_dismissed_${currentUuid}`,
          "true",
        );
      }
    } catch (e) {
      console.error("Error saving release banner dismiss status:", e);
    }
  }, [orderId, orderData?.id, orderData?.uuid]);

  const hasInitializedTab = useRef(false);
  const hasInitializedAgentDownloadTab = useRef(false);

  useEffect(() => {
    if (!userType) return;
    if (isAgentRole) {
      hasInitializedTab.current = true;
      return;
    }
    if (
      !hasInitializedTab.current &&
      groupedServices.size > 0 &&
      activeTab === "download"
    ) {
      const serviceIdFromURL = searchParams?.get("serviceId");
      if (!serviceIdFromURL) {
        const firstServiceUuid = Array.from(groupedServices.keys())[0];
        if (firstServiceUuid) {
          setActiveTab(firstServiceUuid);
        }
      }
      hasInitializedTab.current = true;
    }
  }, [groupedServices, searchParams, activeTab, userType, isAgentRole]);

  useEffect(() => {
    if (!userType || !isAgentRole || hasInitializedAgentDownloadTab.current) {
      return;
    }
    setActiveTab("download");
    if (searchParams?.get("serviceId")) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("serviceId");
      const qs = params.toString();
      router.replace(qs ? `?${qs}` : window.location.pathname);
      return;
    }
    hasInitializedAgentDownloadTab.current = true;
  }, [userType, isAgentRole, searchParams, router]);

  const [showInvoicesModal, setShowInvoicesModal] = useState(false);
  const [serviceInvoicesChoice, setServiceInvoicesChoice] = useState<{
    serviceName: string;
    invoices: any[];
  } | null>(null);
  const [selectedBillingServiceUuid, setSelectedBillingServiceUuid] = useState<string | null>(null);
  const [payingInvoiceUuid, setPayingInvoiceUuid] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<any[]>([]);

  const [, setIsAgentPaymentBannerDismissed] = useState(false);

  const isOrderOrInvoicePaid = React.useMemo(() => {
    if (orderData?.payment_status === "PAID") return true;
    if (
      Array.isArray(orderData?.services) &&
      orderData.services.some(
        (s: any) => (s?.payment_status || "").toUpperCase() === "PAID",
      )
    ) {
      return true;
    }
    if (
      Array.isArray(invoices) &&
      invoices.some((inv: any) => (inv?.status || "").toUpperCase() === "PAID")
    ) {
      return true;
    }
    return false;
  }, [orderData?.payment_status, orderData?.services, invoices]);

  useEffect(() => {
    if (userType !== "agent") return;
    const currentId = orderId || orderData?.id;
    const currentUuid = orderData?.uuid;
    if (!currentId && !currentUuid) return;
    try {
      const isDismissed =
        (currentId &&
          localStorage.getItem(
            `agent_media_payment_notice_dismissed_${currentId}`,
          ) === "true") ||
        (currentUuid &&
          localStorage.getItem(
            `agent_media_payment_notice_dismissed_${currentUuid}`,
          ) === "true");
      setIsAgentPaymentBannerDismissed(Boolean(isDismissed));
    } catch (e) {
      console.error("Error reading agent payment banner dismiss status:", e);
    }
  }, [orderId, orderData?.id, orderData?.uuid, userType]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _handleDismissAgentPaymentBanner = React.useCallback(() => {
    setIsAgentPaymentBannerDismissed(true);
    const currentId = orderId || orderData?.id;
    const currentUuid = orderData?.uuid;
    try {
      if (currentId) {
        localStorage.setItem(
          `agent_media_payment_notice_dismissed_${currentId}`,
          "true",
        );
      }
      if (currentUuid) {
        localStorage.setItem(
          `agent_media_payment_notice_dismissed_${currentUuid}`,
          "true",
        );
      }
    } catch (e) {
      console.error("Error saving agent payment banner dismiss status:", e);
    }
  }, [orderId, orderData?.id, orderData?.uuid]);
  const [viewingInvoice, setViewingInvoice] = useState<any | null>(null);
  const [openingInvoiceKey, setOpeningInvoiceKey] = useState<string | null>(null);
  const [deleteInvoiceModal, setDeleteInvoiceModal] = useState<{
    open: boolean;
    invoice: any;
  }>({ open: false, invoice: null });
  const [isEditingInvoice, setIsEditingInvoice] = useState<boolean>(false);
  const [editingInvoiceData, setEditingInvoiceData] = useState<any>(null);
  const [isSavingInvoice, setIsSavingInvoice] = useState<boolean>(false);
  const [downloadingInvoiceUuid, setDownloadingInvoiceUuid] = useState<string | null>(null);

  const handleDownloadInvoice = async (inv: any) => {
    if (!inv?.uuid) return;
    setDownloadingInvoiceUuid(inv.uuid);
    try {
      await DownloadInvoice(inv.uuid, inv.invoice_number || inv.id);
      toast.success("Invoice downloaded successfully");
    } catch (err: any) {
      console.error("Failed to download invoice:", err);
      toast.error("Failed to download invoice");
    } finally {
      setDownloadingInvoiceUuid(null);
    }
  };
  const [currentListing, setCurrentListing] = useState<Listings | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const info = localStorage.getItem("userInfo");
    if (info) {
      try {
        setCurrentUser(JSON.parse(info));
      } catch (e) {
        console.error("Failed to parse userInfo", e);
      }
    }
  }, []);



  const serviceIdFromURL = searchParams.get("serviceId");

  useEffect(() => {
    const fetchListing = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        console.log("Token not found.");
        return;
      }

      if (!listingId) {
        console.log("Listing ID is undefined.");
        return;
      }

      try {
        const res = await GetOneListing(listingId);
        const data = res.data;

        if (data) {
          setCurrentListing(data);
        }
      } catch (err) {
        console.log(err);
      }
    };

    fetchListing();
  }, [listingId]);

  const fetchOrder = React.useCallback(async () => {
    const token = localStorage.getItem("token");
    const userInfo = JSON.parse(localStorage.getItem("userInfo") || "{}");
    const currentVendorUUID = userInfo?.uuid || userInfo?.data?.uuid;
    const currentVendorId = userInfo?.id || userInfo?.data?.id;
    const userType = localStorage.getItem("userType");

    if (!token) {
      console.log("Token not found.");
      return;
    }

    try {
      const data = await GetOneOrder(token, orderId || "");
      const order = data.data;
      setOrderData(order);

      let filteredServices = order.services;

      if (userType === "vendor") {
        filteredServices = filterServicesForVendor(
          order.services,
          order.slots,
          order.vendor,
          currentVendorUUID,
          currentVendorId,
          servicesData,
        );
      }

      setServices(filteredServices);
    } catch (err: any) {
      console.log(err.message);
    }
  }, [orderId, filterServicesForVendor, servicesData]);

  const handleRefreshFiles = React.useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token || !orderData?.uuid) return;
    setIsManualRefreshing(true);
    try {
      const filesRes = await GetFilesData(token, orderData.uuid, includeHidden);
      if (filesRes?.data && filesRes.data.length > 0) {
        const updatedTour = filesRes.data[0];
        if (updatedTour.files) {
          updatedTour.files = updatedTour.files.map((f: any) => ({
            ...f,
            is_processing: Boolean(
              f.status === "processing" ||
              f.is_processing === true ||
              f.is_processing === 1 ||
              f.is_processing === "1" ||
              f.is_processing === "true",
            ),
          }));
        }
        setFilesData(updatedTour);
      }
      setMediaCacheVersion(Date.now());
      await fetchOrder();
      toast.success("Media files refreshed successfully");
    } catch (err: any) {
      console.error("Failed to refresh files:", err);
      toast.error("Failed to refresh files");
    } finally {
      setIsManualRefreshing(false);
    }
  }, [
    orderData?.uuid,
    includeHidden,
    setFilesData,
    fetchOrder,
    setMediaCacheVersion,
  ]);

  // Keep vendor services in sync when servicesData catalog finishes loading or orderData updates
  useEffect(() => {
    const userType = localStorage.getItem("userType");
    if (userType === "vendor" && orderData?.services) {
      const userInfo = JSON.parse(localStorage.getItem("userInfo") || "{}");
      const currentVendorUUID = userInfo?.uuid || userInfo?.data?.uuid;
      const currentVendorId = userInfo?.id || userInfo?.data?.id;

      const filtered = filterServicesForVendor(
        orderData.services,
        orderData.slots,
        orderData.vendor,
        currentVendorUUID,
        currentVendorId,
        servicesData,
      );
      setServices(filtered);
    }
  }, [servicesData, orderData, filterServicesForVendor]);

  const processedSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    if (!sessionId) return; // no payment session to process

    // Guard against duplicate execution (e.g. multiple re-renders before session_id is stripped)
    if (processedSessionIdRef.current === sessionId) return;
    processedSessionIdRef.current = sessionId;

    const processStripePayment = async () => {
      toast.info("Processing your payment, please wait...");

      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/stripe/session?session_id=${sessionId}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
            },
          },
        );
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || result.error || "Payment processing failed",
          );
        }

        const currentId = orderId || orderData?.id;
        const currentUuid = orderData?.uuid;
        try {
          if (currentId)
            localStorage.removeItem(
              `agent_media_payment_notice_dismissed_${currentId}`,
            );
          if (currentUuid)
            localStorage.removeItem(
              `agent_media_payment_notice_dismissed_${currentUuid}`,
            );
        } catch {}
        setIsAgentPaymentBannerDismissed(false);

        toast.success("Payment Processed Successfully!", {
          description:
            "Your media is now unlocked. Background servers are removing watermarks (typically takes a couple of minutes). Previews will update shortly.",
          duration: 8000,
        });

        // Re-fetch order, invoices, and files to get updated payment_status and media processing flags
        await handleRefreshAll();

        // remove session_id and renewed from URL
        const params = new URLSearchParams(searchParams.toString());
        params.delete("session_id");
        params.delete("renewed");
        const query = params.toString();
        router.replace(query ? `?${query}` : window.location.pathname);
      } catch (error) {
        console.error("Stripe session error:", error);
        toast.error(
          error instanceof Error
            ? error.message || "Unable to verify payment session."
            : "Unable to verify payment session.",
        );
      }
    };

    processStripePayment();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchParams,
    router,
    fetchOrder,
    orderData?.uuid,
    userType,
    orderId,
    orderData?.id,
  ]);

  const refreshInvoices = React.useCallback(async () => {
    const currentUserType =
      userType ||
      (typeof window !== "undefined" ? localStorage.getItem("userType") : null);
    if (!orderData?.uuid || currentUserType === "vendor") return;
    try {
      const res = await GetInvoicesByOrder(orderData.uuid);
      const list = Array.isArray(res.data) ? res.data : [];
      setInvoices(
        currentUserType === "agent"
          ? list.filter((inv: any) => !isVoidOrCancelled(inv?.status))
          : list,
      );
      setCoAgentTransferSummary(res?.transfer_summary || null);
    } catch (e) {
      console.log("Failed to load invoices", e);
    }
  }, [orderData?.uuid, userType]);

  const handleRefreshAll = React.useCallback(async () => {
    const token = localStorage.getItem("token");
    const targetUuid = orderData?.uuid || orderId;
    if (
      !token ||
      !targetUuid ||
      targetUuid === "undefined" ||
      targetUuid === "null"
    )
      return;

    try {
      // 1. Fetch updated order (updates orderData, services, package limits)
      await fetchOrder();

      // 2. Refresh invoices
      const currentUserType =
        userType ||
        (typeof window !== "undefined"
          ? localStorage.getItem("userType")
          : null);
      if (currentUserType !== "vendor") {
        try {
          const invRes = await GetInvoicesByOrder(targetUuid);
          const list = Array.isArray(invRes?.data) ? invRes.data : [];
          setInvoices(
            currentUserType === "agent"
              ? list.filter((inv: any) => !isVoidOrCancelled(inv?.status))
              : list,
          );
          setCoAgentTransferSummary(invRes?.transfer_summary || null);
        } catch (invErr) {
          console.error("Failed to refresh invoices:", invErr);
        }
      }

      // 3. Refresh whole tour media files
      try {
        const filesRes = await GetFilesData(token, targetUuid, includeHidden);
        if (filesRes?.data && filesRes.data.length > 0) {
          const updatedTour = filesRes.data[0];
          if (updatedTour.files) {
            updatedTour.files = updatedTour.files.map((f: any) => ({
              ...f,
              is_processing: Boolean(
                f.status === "processing" ||
                f.is_processing === true ||
                f.is_processing === 1 ||
                f.is_processing === "1" ||
                f.is_processing === "true",
              ),
            }));
          }
          setFilesData(updatedTour);
        }
        setMediaCacheVersion(Date.now());
      } catch (fileErr) {
        console.error("Failed to refresh tour files:", fileErr);
      }

      // 4. Reset package limit warning modal state
      setPkgWarningConfig((prev) => ({ ...prev, open: false }));
    } catch (err) {
      console.error("Failed in handleRefreshAll:", err);
    }
  }, [
    orderData?.uuid,
    orderId,
    fetchOrder,
    userType,
    includeHidden,
    setFilesData,
    setMediaCacheVersion,
  ]);

  useEffect(() => {
    refreshInvoices();
  }, [refreshInvoices]);

  const handlePayInvoice = async (
    invoice: any,
    mode?: "on_behalf" | "self",
  ) => {
    if (!orderData) return;
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Not authenticated");
      return;
    }
    try {
      // Sync dynamically calculated Extra Photos to the backend before redirecting to Stripe
      let finalInvoiceForPayment = invoice;
      try {
        finalInvoiceForPayment = await syncExtraItemsToInvoice(invoice);
      } catch (syncErr) {
        console.error("Failed to sync extra items before payment:", syncErr);
        // Continue with the locally calculated invoice if sync fails
      }

      const isSplit = !!invoice.split_details;
      const payerUuid = userType === "agent" ? currentUser?.uuid : undefined;
      const isOwner =
        currentUser?.uuid === (invoice.agent?.uuid || invoice.agent_uuid);

      let paymentMode: "on_behalf" | "self" | undefined = mode;

      if (isSplit && !paymentMode) {
        if (isOwner) {
          paymentMode = "self";
        } else {
          paymentMode =
            invoice.agent_type === "primary" && userType !== "admin"
              ? "self"
              : "on_behalf";
        }
      }

      await PayInvoiceWithStripe(
        finalInvoiceForPayment,
        orderData,
        window.location.href,
        undefined,
        isSplit ? paymentMode : undefined,
        isSplit ? payerUuid : undefined,
      );
    } catch (err) {
      console.error(err);
      toast.error("Failed to initiate payment.");
    }
  };

  // --- Agent media restriction ---
  // Build a set of service IDs that have at least one file or link uploaded
  const serviceIdsWithMedia = React.useMemo(() => {
    const set = new Set<number | string>();
    const files = filesData?.files ?? [];
    files.forEach((f) => {
      if (f.service_id != null) {
        set.add(f.service_id);
        set.add(String(f.service_id));
      }
      if (f.service?.id != null) {
        set.add(f.service.id);
        set.add(String(f.service.id));
      }
      if (f.service?.uuid) {
        set.add(f.service.uuid);
      }
    });

    const isLinkPresent = (l: any) => {
      if (l.has_link === true) return true;
      if (l.has_link === false) return false;
      if (typeof l.link === "string") return l.link.trim() !== "";
      if ((l.link === null || l.link === undefined) && (l.uuid || l.id))
        return true;
      return false;
    };

    const links = filesData?.links ?? [];
    links.forEach((l) => {
      if (isLinkPresent(l)) {
        if (l.service_id != null) {
          set.add(l.service_id);
          set.add(String(l.service_id));
        }
        if (l.service?.id != null) {
          set.add(l.service.id);
          set.add(String(l.service.id));
        }
        if (l.service?.uuid) {
          set.add(l.service.uuid);
        }
      }
    });

    // If any 3D link exists in the tour, match any 3D/Matterport service in the order
    const hasAny3DLink = links.some(isLinkPresent);
    if (hasAny3DLink) {
      services.forEach((s) => {
        const sName = (
          s.service?.name ||
          (s as any).service_name ||
          (s as any).name ||
          ""
        ).toLowerCase();
        const cName = (
          (s.service as any)?.category?.name ||
          (s as any)?.category_name ||
          ""
        ).toLowerCase();
        if (
          sName.includes("matterport") ||
          sName.includes("3d tour") ||
          sName.includes("3d floor") ||
          sName.includes("virtual tour") ||
          sName.includes("3d rendering") ||
          sName.includes("3d walkthrough") ||
          sName.includes("3d/matterport") ||
          sName.includes("3d / matterport") ||
          sName === "3d" ||
          cName.includes("3d") ||
          cName.includes("matterport")
        ) {
          if (s.service_id != null) {
            set.add(s.service_id);
            set.add(String(s.service_id));
          }
          if (s.service?.id != null) {
            set.add(s.service.id);
            set.add(String(s.service.id));
          }
          if (s.service?.uuid) {
            set.add(s.service.uuid);
          }
          if ((s as any).order_service_uuid) {
            set.add((s as any).order_service_uuid);
          }
          if (s.uuid) {
            set.add(s.uuid);
          }
        }
      });
    }

    return set;
  }, [filesData, services]);

  // Returns array of services without media for a given invoice (or order-wide if no invoice provided)
  const getMissingServicesForInvoice = React.useCallback(
    (invoice?: any) => {
      if (userType !== "agent") return [];
      if (
        invoice &&
        String(invoice.notes || "").toLowerCase().includes("late cancellation fee")
      ) {
        return [];
      }
      if (!filesData) return []; // media not loaded yet

      let targetServices = services;

      if (invoice && invoice.items && invoice.items.length > 0) {
        const itemSvcIds = new Set<string | number>();
        invoice.items.forEach((item: any) => {
          const sId =
            item.order_service?.service_id ||
            item.order_service?.service?.id ||
            item.orderService?.service_id ||
            item.orderService?.service?.id ||
            item.service_id;
          if (sId != null) {
            itemSvcIds.add(sId);
            itemSvcIds.add(String(sId));
          }

          const sUuid =
            item.order_service?.service?.uuid ||
            item.orderService?.service?.uuid ||
            item.service_uuid;
          if (sUuid) itemSvcIds.add(sUuid);
        });

        if (itemSvcIds.size > 0) {
          const matched = services.filter(
            (svc) =>
              itemSvcIds.has(svc.service_id) ||
              itemSvcIds.has(String(svc.service_id)) ||
              (svc.service?.uuid && itemSvcIds.has(svc.service.uuid)),
          );
          if (matched.length > 0) {
            targetServices = matched;
          }
        }
      }

      return targetServices.filter((svc) => {
        const svcStatus = String(svc.status || "").toLowerCase();
        const nestedStatus = String((svc.service as any)?.status || "").toLowerCase();
        if (svcStatus === "cancelled" || nestedStatus === "cancelled") {
          return false;
        }
        // Sheet / print services (flyer, tabloid, design_and_print) can be paid before media is uploaded
        const svcType = String((svc.service as any)?.type || (svc as any)?.service_type || "").toLowerCase();
        const svcName = String(svc.service?.name || svc.custom || "").toLowerCase();
        if (
          svcType === "flyer" ||
          svcType === "tabloid" ||
          svcType === "design_and_print" ||
          svcName.includes("flyer") ||
          svcName.includes("tabloid") ||
          svcName.includes("print")
        ) {
          return false;
        }
        const id = svc.service_id;
        return (
          !serviceIdsWithMedia.has(id) && !serviceIdsWithMedia.has(String(id))
        );
      });
    },
    [userType, filesData, services, serviceIdsWithMedia],
  );

  const renderAgentBlockedTooltipContent = (missingSvcs: any[]) => {
    if (!missingSvcs || missingSvcs.length === 0) return null;
    return (
      <TooltipContent
        side="left"
        align="center"
        className="max-w-xs bg-gray-900 text-white p-3 rounded-md shadow-2xl border border-gray-700 z-[99999] text-left font-sans leading-relaxed"
      >
        <span className="font-semibold block mb-1 text-amber-400">
          ⚠ Payment Unavailable
        </span>
        {missingSvcs.length === 1 ? (
          <span>
            Media for{" "}
            {missingSvcs[0].service?.name ||
              `Service #${missingSvcs[0].service_id}`}{" "}
            has not been uploaded by the vendor yet. Payment will be available
            once the media is added.
          </span>
        ) : (
          <div>
            <span className="block mb-1">
              Media has not yet been uploaded for the following services:
            </span>
            <ul className="list-disc list-inside space-y-0.5 my-1 font-medium text-amber-200/90">
              {missingSvcs.map((s) => (
                <li key={s.service_id}>
                  {s.service?.name || `Service #${s.service_id}`}
                </li>
              ))}
            </ul>
            <span className="block mt-1">
              Payment will be available once the required media has been added.
            </span>
          </div>
        )}
      </TooltipContent>
    );
  };

  useEffect(() => {
    fetchOrder().then(() => {
      if (!serviceIdFromURL) {
        if (
          activeTab === "tour" ||
          activeTab === "CreateFeatureSheet" ||
          activeTab === "download"
        )
          return;
        setActiveTab("download");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  useEffect(() => {
    if (!userType) return;
    if (isAgentRole && !hasInitializedAgentDownloadTab.current) return;
    if (serviceIdFromURL) {
      if (activeTab === "tour" || activeTab === "CreateFeatureSheet") return;
      const matchedOrderService = orderData?.services?.find(
        (os: any) =>
          os.service?.uuid === serviceIdFromURL ||
          os.uuid === serviceIdFromURL ||
          String(os.service_id) === serviceIdFromURL ||
          String(os.service?.id) === serviceIdFromURL,
      );
      const matchedService = servicesData?.find(
        (s: any) =>
          s.uuid === serviceIdFromURL || String(s.id) === serviceIdFromURL,
      );
      const resolvedTabUuid =
        matchedOrderService?.service?.uuid || matchedService?.uuid;
      if (resolvedTabUuid) {
        setActiveTab(resolvedTabUuid);
        if (matchedOrderService?.uuid) {
          const group = groupedServices.get(resolvedTabUuid);
          if (group && group.length > 1) {
            const idx = group.findIndex(
              (g: any) => g.uuid === matchedOrderService.uuid,
            );
            if (idx >= 0) setActiveServiceIndex(idx);
          }
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceIdFromURL, orderData?.services, servicesData, userType, isAgentRole]);

  useEffect(() => {
    setApprovalSelectedUuids(new Set());
  }, [activeTab, activeServiceIndex, setApprovalSelectedUuids]);

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      console.log("Token not found.");
      return;
    }

    GetServices(token)
      .then((data) => {
        setServicesData(data.data);
      })
      .catch((err) => console.log(err.message));
  }, [orderId]);

  const vendorHasFloorPlan = React.useMemo(() => {
    if (userType !== "vendor") return true;
    return services.some((srv: any) => {
      const fullService =
        servicesData?.find(
          (s) =>
            (s.uuid && s.uuid === srv.service?.uuid) ||
            (s.id != null && s.id === srv.service?.id) ||
            (s.id != null && s.id === srv.service_id),
        ) || srv.service;
      const catName = (
        (fullService as any)?.category?.name ||
        (srv.service as any)?.category?.name ||
        ""
      ).toLowerCase();
      const sName = (
        (fullService as any)?.name ||
        (srv.service as any)?.name ||
        srv.title ||
        ""
      ).toLowerCase();
      return (
        catName.includes("floor") ||
        sName.includes("floor plan") ||
        sName.includes("floorplan") ||
        sName.includes("2d floor") ||
        sName.includes("3d floor")
      );
    });
  }, [userType, services, servicesData]);

  // Redirect unauthorized service tabs for vendor
  useEffect(() => {
    if (!orderData || userType !== "vendor") return;

    if (activeTab === "tour") {
      if (!vendorHasFloorPlan && services.length > 0) {
        const firstServiceUuid = Array.from(groupedServices.keys())[0];
        if (firstServiceUuid) {
          setActiveTab(firstServiceUuid);
          const params = new URLSearchParams(searchParams.toString());
          params.set("serviceId", firstServiceUuid);
          router.replace(`?${params.toString()}`);
        }
      }
      return;
    }

    const isUnauthorizedService =
      services.length > 0 &&
      !groupedServices.has(activeTab) &&
      activeTab !== "download" &&
      activeTab !== "CreateFeatureSheet";
    const isHiddenTab =
      activeTab === "download" || activeTab === "CreateFeatureSheet";

    if (isHiddenTab || isUnauthorizedService) {
      const firstServiceUuid = Array.from(groupedServices.keys())[0];
      if (firstServiceUuid) {
        setActiveTab(firstServiceUuid);
        const params = new URLSearchParams(searchParams.toString());
        params.set("serviceId", firstServiceUuid);
        router.replace(`?${params.toString()}`);
      } else if (vendorHasFloorPlan) {
        setActiveTab("tour");
        const params = new URLSearchParams(searchParams.toString());
        params.delete("serviceId");
        router.replace(`?${params.toString()}`);
      }

      if (isUnauthorizedService) {
        toast.error("You are not authorized to view this service.");
      }
    }
  }, [
    activeTab,
    services,
    groupedServices,
    orderData,
    userType,
    searchParams,
    router,
    vendorHasFloorPlan,
  ]);

  const activeService = servicesData?.find((srv) => srv.uuid === activeTab);
  const activeSlot = orderData?.slots?.find(
    (slot) => slot.service_id === activeService?.id,
  );

  let rawReviewFiles;
  if (userType === "vendor") {
    // Prefer live order/slot data over potentially-stale localStorage value.
    // The slot vendor reflects the current review_files setting from the API.
    const liveVendorReviewFiles =
      activeSlot?.vendor?.review_files ??
      orderData?.slots?.find((s: any) => s.vendor)?.vendor?.review_files;
    rawReviewFiles =
      liveVendorReviewFiles !== undefined
        ? liveVendorReviewFiles
        : currentUser?.review_files;
  } else {
    rawReviewFiles =
      activeSlot?.vendor?.review_files ?? orderData?.vendor?.review_files;
  }
  const reviewFilesEnabled =
    rawReviewFiles === true ||
    rawReviewFiles === 1 ||
    rawReviewFiles === "1" ||
    rawReviewFiles === "true";

  // Compute the media date boundary for the current service + sub-tab index
  type OrderServiceEntry = NonNullable<typeof orderData>["services"][0];
  const computeMediaBoundary = (
    group: OrderServiceEntry[] | undefined,
    index: number,
  ): MediaDateBoundary => {
    if (!group || group.length <= 1) return { from: null, to: null };
    const from = index === 0 ? null : new Date(group[index].created_at);
    const to =
      index < group.length - 1 ? new Date(group[index + 1].created_at) : null;
    return { from, to };
  };

  const activeServiceGroup = groupedServices.get(activeTab);
  const hasSubTabs = activeServiceGroup && activeServiceGroup.length > 1;
  const stickyOffset = isListing
    ? 145 // 55 (header) + 40 (property links) + 50 (tabs)
    : hasSubTabs
      ? 141
      : 105; // 55 (header) + 50 (tabs) + (36 subtabs if present)
  const mediaDateBoundary = computeMediaBoundary(
    activeServiceGroup,
    activeServiceIndex,
  );

  const syncExtraItemsToInvoice = async (invoice: any): Promise<any> => {
    if (!filesData?.files || !orderData) return invoice;

    // Do not modify paid, void, or refunded invoices
    const invStatus = (invoice.status || "").toLowerCase();
    if (invStatus === "paid" || invStatus === "void" || invStatus === "refunded") {
      return invoice;
    }

    const baseItems = invoice.items || [];
    // Filter out previously injected extra media to recalculate accurately
    const cleanedBaseItems = baseItems.filter(
      (i: any) =>
        !i.description?.match(/Extra (Photos|Media|Videos|Floor Plans|Files)/i),
    );

    const extraItems: {
      order_service_id: number;
      description: string;
      quantity: number;
      unit_price: number;
    }[] = [];

    // Track processed order_service_ids to avoid duplicate extra-photo entries.
    // Discount/area-charge items (is_extra=true) share the same order_service_id as the
    // base service item, which causes one extra-photo line to be generated per invoice item
    // for the same service (e.g. one for the base line + one for the agent discount line).
    const seenExtraServiceIds = new Set<number>();

    cleanedBaseItems.forEach((item: any) => {
      // Skip is_extra items (agent discounts, package discounts, area charges).
      // They share order_service_id with the base service item and would produce
      // a duplicate "N Extra Photos (Agent Discount: ...)" line for the same service.
      const isDiscountOrExtra =
        item.is_extra ||
        item.meta?.type === "package_discount" ||
        item.meta?.type === "agent_discount" ||
        item.description?.toLowerCase().includes("discount");
      if (isDiscountOrExtra) return;

      let os = item.order_service || item.orderService;

      // If the invoice item's order_service lacks the option data, fetch it from orderData.services
      if (!os || !os.option) {
        const matchedService = orderData.services?.find(
          (s: any) => s.id === (item.order_service_id || os?.id),
        );
        if (matchedService) {
          os = matchedService;
        } else {
          return;
        }
      }

      // Deduplicate: only process each order_service once
      const osIdForDedup = os?.id as number | undefined;
      if (osIdForDedup && seenExtraServiceIds.has(osIdForDedup)) return;
      if (osIdForDedup) seenExtraServiceIds.add(osIdForDedup);

      const serviceId = os.service_id || os.service?.id;

      // Skip sqft-based services (Floor Plans, Matterport, Video with no quantity limit).
      // These services have quantity = null/0 and are priced per sq-ft, not per photo.
      // Extra media files uploaded by the vendor are NOT "extra photos" — they are
      // delivery files, so we must never generate an extra-items line for them.
      // Also skip by category name: floor plan and matterport services are always sqft-based
      // regardless of what option.quantity may be set to in the database.
      const optionQty = Number(os.option?.quantity);
      const catNameForSkip = (os.service?.category?.name || os.service?.name || "").toLowerCase();
      const isSqftBasedCategory =
        catNameForSkip.includes("floor") ||
        catNameForSkip.includes("matterport") ||
        catNameForSkip.includes("floor plan") ||
        catNameForSkip.includes("floorplan");
      if (!optionQty || optionQty <= 0 || isSqftBasedCategory) return;
      const baseLimit = optionQty;

      // Count extra items already paid on any existing paid invoice (use max per invoice to avoid double-counting consolidated vs service invoices)
      let alreadyPaidExtraCount = 0;
      if (invoices && Array.isArray(invoices)) {
        const extraPerInvoice = invoices
          .filter(
            (inv: any) =>
              (inv.status || "").toLowerCase() === "paid" &&
              inv.id !== invoice.id &&
              inv.uuid !== invoice.uuid,
          )
          .map((inv: any) => {
            let invCount = 0;
            (inv.items || []).forEach((item: any) => {
              const isThisService =
                (os.id && Number(item.order_service_id) === Number(os.id)) ||
                (os.service?.name &&
                  item.description
                    ?.toLowerCase()
                    .includes(os.service.name.toLowerCase()));
              const isExtraItem =
                Boolean(item.is_extra) ||
                /Extra (Photos|Media|Videos|Floor Plans|Files)/i.test(
                  item.description || "",
                );
              const isDiscount =
                item.meta?.type === "package_discount" ||
                item.meta?.type === "agent_discount" ||
                (item.description || "").toLowerCase().includes("discount");
              if (isThisService && isExtraItem && !isDiscount) {
                invCount = Math.max(invCount, Number(item.quantity) || 0);
              }
            });
            return invCount;
          });
        alreadyPaidExtraCount = extraPerInvoice.length > 0 ? Math.max(...extraPerInvoice, 0) : 0;
      }

      const effectiveLimit = baseLimit + alreadyPaidExtraCount;

      const selectedCount = filesData.files.filter(
        (f: any) =>
          (Number(f.service?.id) === Number(serviceId) ||
            Number(f.service_id) === Number(serviceId) ||
            f.service?.uuid === os.service?.uuid) &&
          f.is_agent_approved &&
          !f.is_complimentary &&
          !f.is_deleted &&
          (f.type || "").toLowerCase() !== "video",
      ).length;

      if (selectedCount > effectiveLimit) {
        const extraCount = selectedCount - effectiveLimit;

        // Calculate unit price reflecting any applied discount (agent discount, package discount, etc.)
        const serviceDiscountItem = cleanedBaseItems.find(
          (i: any) =>
            Number(i.order_service_id) === Number(os.id) &&
            (i.meta?.type === "package_discount" ||
              i.meta?.type === "agent_discount" ||
              i.meta?.type === "code_discount" ||
              (i.description || "").toLowerCase().includes("discount")),
        );
        const rawAmount = parseFloat(os.option.amount || "0");
        const discountAmt = serviceDiscountItem
          ? Math.abs(parseFloat(serviceDiscountItem.amount || "0"))
          : 0;
        const effectiveAmt = Math.max(0, rawAmount - discountAmt);
        const unitPrice = effectiveAmt > 0 ? effectiveAmt / baseLimit : rawAmount / baseLimit;

        let extraLabel = "Photos";
        const catName = os.service?.category?.name?.toLowerCase() || "";
        if (catName.includes("video")) {
          extraLabel = "Videos";
        } else if (catName.includes("floor")) {
          extraLabel = "Floor Plans";
        } else if (
          catName.includes("drone") ||
          catName.includes("render") ||
          catName.includes("staging") ||
          catName.includes("tour")
        ) {
          extraLabel = "Files";
        }

        extraItems.push({
          order_service_id: os.id,
          description: `${extraCount} Extra ${extraLabel} (${os.service?.name || item.description || os.option?.title || "Service"})`,
          quantity: extraCount,
          unit_price: parseFloat(unitPrice.toFixed(2)),
        });
      }
    });

    try {
      await UpdateInvoiceExtraItems(invoice.uuid, extraItems);
      const refreshed = await GetInvoicesByOrder(orderData.uuid);
      if (refreshed?.data) {
        const updatedList = Array.isArray(refreshed.data) ? refreshed.data : [];
        setInvoices(updatedList);
        return updatedList.find((i: any) => i.uuid === invoice.uuid) || invoice;
      }
    } catch (err) {
      console.error("Failed to sync extra items:", err);
      // Fallback: manually calculate and update the object to return
      if (
        extraItems.length > 0 ||
        cleanedBaseItems.length !== baseItems.length
      ) {
        const newItems = [
          ...cleanedBaseItems,
          ...extraItems.map((item) => ({
            ...item,
            amount: (item.quantity * item.unit_price).toFixed(2),
          })),
        ];
        const subtotal = newItems.reduce(
          (sum: number, i: any) =>
            sum + (parseFloat(i.quantity) * parseFloat(i.unit_price) || 0),
          0,
        );
        const taxAmount =
          subtotal * (parseFloat(invoice.tax_rate || "0") / 100);
        const newTotal = subtotal + taxAmount;

        return {
          ...invoice,
          items: newItems,
          subtotal: subtotal.toFixed(2),
          tax_amount: taxAmount.toFixed(2),
          total: newTotal.toFixed(2),
        };
      }
    }

    return invoice;
  };

  const findBookingInvoices = (booking: any) => {
    if (!booking || userType === "vendor") {
      return { cancelFeeInvoice: null, serviceOwnInvoice: null, isFeePaid: false };
    }
    const cancelFeeInvoice =
      (invoices || []).find((inv: any) => {
        if (isVoidOrCancelled(inv?.status)) return false;
        const notes = String(inv?.notes || "").toLowerCase();
        if (!notes.includes("late cancellation fee")) return false;
        const matchesItem = inv?.items?.some(
          (i: any) =>
            (booking.uuid &&
              (i.order_service?.uuid === booking.uuid ||
                i.order_service_uuid === booking.uuid)) ||
            (booking.id && Number(i.order_service_id) === Number(booking.id)),
        );
        if (matchesItem) return true;
        if (
          booking.service_id &&
          notes.includes(`service #${booking.service_id}`.toLowerCase())
        ) {
          return true;
        }
        if (
          orderData?.id &&
          notes.includes(`order #${orderData.id}`.toLowerCase()) &&
          !notes.includes("service #")
        ) {
          return true;
        }
        return false;
      }) || null;

    const serviceOwnInvoice = (() => {
      const candidates = (invoices || []).filter((inv: any) => {
        const notes = String(inv?.notes || "").toLowerCase();
        if (notes.includes("late cancellation fee")) return false;
        const matchesItem = inv?.items?.some((i: any) => {
          const os = i.order_service || i.orderService;
          const osId = i.order_service_id || i.orderServiceId || os?.id;
          const osUuid = os?.uuid || i.order_service_uuid;
          if (booking.uuid && osUuid === booking.uuid) return true;
          if (booking.id && osId && Number(osId) === Number(booking.id)) {
            return true;
          }
          if (booking.service?.name) {
            const desc = String(i.description || "").toLowerCase();
            const sName = booking.service.name.toLowerCase();
            if (desc.includes(sName) || sName.includes(desc)) {
              return true;
            }
          }
          return false;
        });
        return Boolean(matchesItem);
      });
      const singleSvc = candidates.find(
        (inv: any) =>
          !String(inv?.notes || "").toLowerCase().includes("consolidated") ||
          inv?.items?.length === 1,
      );
      return singleSvc || candidates[0] || null;
    })();

    const isFeePaid = cancelFeeInvoice
      ? String(cancelFeeInvoice.status || "").toLowerCase() === "paid" ||
        (parseFloat(cancelFeeInvoice.paid_amount || "0") > 0 &&
          parseFloat(cancelFeeInvoice.paid_amount || "0") >=
            parseFloat(cancelFeeInvoice.total || "0") - 0.01)
      : false;

    return { cancelFeeInvoice, serviceOwnInvoice, isFeePaid };
  };

  const openSpecificInvoice = async (targetInvoice: any, loadingKey?: string) => {
    if (!targetInvoice) return;
    if (loadingKey) setOpeningInvoiceKey(loadingKey);
    try {
      let resolvedInvoice = targetInvoice;
      if (orderData?.uuid) {
        try {
          const res = await GetInvoicesByOrder(orderData.uuid);
          if (res && res.data && Array.isArray(res.data)) {
            setInvoices(res.data);
            const refreshed = res.data.find(
              (inv: any) =>
                (targetInvoice.uuid && inv.uuid === targetInvoice.uuid) ||
                (targetInvoice.id && Number(inv.id) === Number(targetInvoice.id)),
            );
            if (refreshed) resolvedInvoice = refreshed;
          }
        } catch (e) {
          console.error("Failed to refresh invoices:", e);
        }
      }
      try {
        const synced = await syncExtraItemsToInvoice(resolvedInvoice);
        setViewingInvoice(synced);
      } catch (err) {
        console.error("Failed to sync extra items:", err);
        setViewingInvoice(resolvedInvoice);
      }
    } finally {
      if (loadingKey) setOpeningInvoiceKey(null);
    }
  };

  const handleOpenInvoice = async (
    serviceName?: string,
    orderServiceUuid?: string,
    featureSheetUuid?: string,
    featureSheetId?: number,
  ) => {
    // Refresh latest invoices list from API if orderData exists
    let allInvoices = invoices;
    if (orderData?.uuid) {
      try {
        const res = await GetInvoicesByOrder(orderData.uuid);
        if (res && res.data && Array.isArray(res.data)) {
          allInvoices =
            userType === "agent"
              ? res.data.filter((inv: any) => !isVoidOrCancelled(inv?.status))
              : res.data;
          setInvoices(allInvoices);
        }
      } catch (e) {
        console.error("Failed to refresh invoices:", e);
      }
    }

    const isSpecificServiceRequested = Boolean(
      orderServiceUuid || featureSheetUuid || featureSheetId || serviceName,
    );



    // Find target order service in orderData or services state
    const matchedBooking = (orderData?.services || services || []).find(
      (s: any) =>
        (orderServiceUuid && s.uuid === orderServiceUuid) ||
        (featureSheetUuid &&
          (s.feature_sheet_uuid === featureSheetUuid ||
            s.feature_sheet?.uuid === featureSheetUuid)) ||
        (featureSheetId &&
          (Number(s.feature_sheet_id) === Number(featureSheetId) ||
            Number(s.feature_sheet?.id) === Number(featureSheetId))),
    );

    const targetServiceUuid = matchedBooking?.uuid || orderServiceUuid;
    const targetServiceId = matchedBooking?.id;

    if (userType === "agent" && !isSpecificServiceRequested) {
      setSelectedBillingServiceUuid(null);
      setShowInvoicesModal(true);
      return;
    }

    const targetFsUuid =
      (matchedBooking as any)?.feature_sheet_uuid ||
      (matchedBooking as any)?.feature_sheet?.uuid ||
      featureSheetUuid;
    const targetFsId =
      (matchedBooking as any)?.feature_sheet_id ||
      (matchedBooking as any)?.feature_sheet?.id ||
      featureSheetId;

    const isItemMatch = (i: any) => {
      const os = i.order_service || i.orderService;
      const osId = i.order_service_id || i.orderServiceId || os?.id;
      const osUuid = os?.uuid || i.order_service_uuid;

      if (targetServiceUuid && osUuid === targetServiceUuid) return true;
      if (targetServiceId && osId && Number(osId) === Number(targetServiceId))
        return true;
      if (
        targetFsUuid &&
        (os?.feature_sheet_uuid === targetFsUuid ||
          i.feature_sheet_uuid === targetFsUuid)
      )
        return true;
      if (
        targetFsId &&
        (Number(os?.feature_sheet_id) === Number(targetFsId) ||
          Number(i.feature_sheet_id) === Number(targetFsId))
      )
        return true;
      if (serviceName) {
        const desc = (i.description || "").toLowerCase();
        const custom = (i.custom || "").toLowerCase();
        const sName = serviceName.toLowerCase();
        // Do not match hosting renewal descriptions when matching a service by name
        const isRenewalItem =
          desc.includes("hosting renewal") ||
          (desc.includes("renewal") &&
            (desc.includes("matterport") || desc.includes("3d tour")));
        if (
          !isRenewalItem &&
          (desc.includes(sName) ||
            sName.includes(desc) ||
            custom.includes(sName))
        )
          return true;
      }
      return false;
    };

    // Filter matching invoices for agent if user is agent
    const userUuid = currentUser?.data?.uuid || currentUser?.uuid;
    const userEmail = (
      currentUser?.data?.primary_email ||
      currentUser?.primary_email ||
      currentUser?.data?.email ||
      currentUser?.email ||
      ""
    )
      .toLowerCase()
      .trim();

    const isCoAgent =
      userType === "agent" && isUserCoAgent(currentUser, userType);

    const scopedInvoices =
      userType === "agent"
        ? allInvoices.filter((inv: any) => {
            const invEmail = (inv?.agent?.email || inv?.email || "")
              .toLowerCase()
              .trim();
            const invUuid = inv?.agent?.uuid || inv?.agent_uuid;
            if (userUuid && invUuid && invUuid === userUuid) return true;
            if (
              userEmail &&
              invEmail &&
              (invEmail === userEmail || invEmail.includes(userEmail))
            )
              return true;
            return isCoAgent
              ? inv?.agent_type === "co-agent" || inv?.agent_type === "co_agent"
              : inv?.agent_type === "primary" ||
                  (!inv?.split_details &&
                    inv?.agent_type !== "co-agent" &&
                    inv?.agent_type !== "co_agent");
          })
        : allInvoices;

    const invoicesToSearch =
      scopedInvoices.length > 0 ? scopedInvoices : allInvoices;

    // Find all invoices that contain a matching item (including late cancellation / reschedule fee invoices)
    const isAppointmentFee = (inv: any) =>
      /late (?:cancellation|reschedule) fee/i.test(String(inv?.notes || ""));
    const isUnlinkedAppointmentFee = (inv: any) =>
      isAppointmentFee(inv) &&
      !inv.items?.some(
        (i: any) =>
          i.order_service_id ||
          i.order_service?.id ||
          i.order_service?.uuid ||
          i.orderService?.id ||
          i.orderService?.uuid ||
          i.order_service_uuid ||
          i.service_id,
      );

    let matchingInvoices = invoicesToSearch.filter(
      (inv: any) =>
        !isVoidOrCancelled(inv.status) &&
        (isUnlinkedAppointmentFee(inv) || inv.items?.some(isItemMatch)),
    );
    if (matchingInvoices.length === 0 && userType !== "agent") {
      matchingInvoices = invoicesToSearch.filter(
        (inv: any) =>
          isUnlinkedAppointmentFee(inv) || inv.items?.some(isItemMatch),
      );
    }

    // When a specific service is requested (e.g. from BlockedMediaMessage), strictly prefer service invoices over renewal invoices
    if (isSpecificServiceRequested) {
      const nonRenewals = matchingInvoices.filter(
        (inv: any) => !isRenewalInvoice(inv),
      );
      if (nonRenewals.length > 0) {
        matchingInvoices = nonRenewals;
      }
    }

    // Prefer single-service invoices over consolidated if both exist (always keep appointment fee invoices)
    const singleMatching = matchingInvoices.filter(
      (inv: any) =>
        isAppointmentFee(inv) ||
        !inv.notes?.toLowerCase().includes("consolidated") ||
        inv.items?.length === 1,
    );
    const candidateInvoices =
      singleMatching.length > 0 ? singleMatching : matchingInvoices;

    // Show a simple picker popup when a service has both its service invoice and a late fee invoice
    const hasAppointmentFeeInvoice = candidateInvoices.some(isAppointmentFee);
    if (candidateInvoices.length > 1 && hasAppointmentFeeInvoice) {
      setServiceInvoicesChoice({
        serviceName: serviceName || "Service",
        invoices: [...candidateInvoices].sort((a, b) => {
          const aFee = isAppointmentFee(a) ? 1 : 0;
          const bFee = isAppointmentFee(b) ? 1 : 0;
          return aFee - bFee;
        }),
      });
      return;
    }
    if (userType !== "agent" && candidateInvoices.length > 1) {
      setShowInvoicesModal(true);
      return;
    }

    // Pick the most specific invoice (e.g. smallest item count) or the first matching invoice
    const serviceInv: any =
      candidateInvoices.sort(
        (a: any, b: any) => (a.items?.length || 0) - (b.items?.length || 0),
      )[0] || null;

    if (serviceInv) {
      try {
        const synced = await syncExtraItemsToInvoice(serviceInv);
        setViewingInvoice(synced);
      } catch (err) {
        console.error("Failed to sync extra items:", err);
        setViewingInvoice(serviceInv);
      }
    } else if (isSpecificServiceRequested) {
      toast.info("Invoice for this specific print request is not available.");
    } else {
      const fallbackInv = invoicesToSearch[0] || allInvoices[0];
      if (fallbackInv) {
        setViewingInvoice(fallbackInv);
      } else {
        setShowInvoicesModal(true);
      }
    }
  };

  const renderContent = () => {
    if (activeTab === "tour") {
      return (
        <TourTabs
          orderData={orderData}
          setOrderData={setOrderData}
          onRefresh={async () => {
            await fetchOrder();
            await refreshInvoices();
          }}
          isScrolled={isScrolled}
          isListing={isListing}
          vendorHasFloorPlan={vendorHasFloorPlan}
        />
      );
    }

    if (activeTab === "download") {
      return (
        <DownloadTab
          orderData={orderData}
          groupedOrderServices={groupedServices}
          onOpenInvoice={handleOpenInvoice}
        />
      );
    }

    if (activeTab === "CreateFeatureSheet") {
      const sheetUuid = searchParams.get("sheetUuid");
      return (
        <CreateFeatureSheet
          ref={featureSheetRef}
          orderData={orderData}
          onRefreshOrder={handleRefreshAll}
          onOpenInvoice={handleOpenInvoice}
          previewSheetUuid={sheetUuid || undefined}
        />
      );
    }
    const category =
      activeService?.category?.name ||
      (activeServiceGroup?.[0]?.service as any)?.category?.name;

    const userUuid = currentUser?.data?.uuid || currentUser?.uuid;
    const userEmail = (
      currentUser?.data?.primary_email ||
      currentUser?.primary_email ||
      currentUser?.data?.email ||
      currentUser?.email ||
      ""
    )
      .toLowerCase()
      .trim();
    const isPrimaryOwner = Boolean(
      userUuid &&
      ((orderData as any)?.agent_uuid === userUuid ||
        (orderData as any)?.agent?.uuid === userUuid),
    );
    const isCoAgentUser =
      userType === "agent" && isUserCoAgent(currentUser, userType);

    // Calculate splitMultiplier
    let splitMultiplier = 1;
    if (userType === "agent") {
      const rawCo =
        (orderData as any)?.co_agents ||
        (orderData as any)?.coagents ||
        (orderData as any)?.order?.co_agents;
      let coList: any[] = [];
      if (Array.isArray(rawCo)) coList = rawCo;
      else if (typeof rawCo === "string") {
        try {
          const parsed = JSON.parse(rawCo);
          if (Array.isArray(parsed)) coList = parsed;
        } catch {}
      }

      const matchingCo = coList.find((ca: any) => {
        if (!ca) return false;
        const caEmail = (ca.email || (typeof ca === "string" ? ca : ""))
          .toLowerCase()
          .trim();
        const caId = ca.agent_id || ca.id || ca.uuid;
        return (
          (userEmail && caEmail && caEmail === userEmail) ||
          (userUuid && caId && String(caId) === String(userUuid))
        );
      });

      if (matchingCo) {
        const pct = Number(
          matchingCo.split ||
            matchingCo.split_percentage ||
            matchingCo.percentage ||
            0,
        );
        if (pct > 0) splitMultiplier = pct / 100;
      } else if (isPrimaryOwner && coList.length > 0) {
        const totalCoSplit = coList.reduce((sum: number, ca: any) => {
          return (
            sum +
            Number(ca?.split || ca?.split_percentage || ca?.percentage || 0)
          );
        }, 0);
        if (totalCoSplit > 0 && totalCoSplit < 100) {
          splitMultiplier = (100 - totalCoSplit) / 100;
        }
      } else if (Array.isArray(invoices)) {
        for (const inv of invoices) {
          if (inv.split_details?.splits) {
            const foundSplit = inv.split_details.splits.find(
              (s: any) =>
                (userEmail && s.email?.toLowerCase() === userEmail) ||
                (userUuid &&
                  (s.agent_uuid === userUuid ||
                    s.agent_id === currentUser?.id)),
            );
            if (foundSplit) {
              const pct = Number(foundSplit.percentage || 0);
              if (pct > 0) splitMultiplier = pct / 100;
              break;
            }
          }
          if (
            isPrimaryOwner &&
            (inv.agent_type === "primary" ||
              (!inv.split_details && inv.agent_type !== "co-agent")) &&
            ((userEmail && inv.agent?.email?.toLowerCase() === userEmail) ||
              (userUuid &&
                (inv.agent?.uuid === userUuid || inv.agent_uuid === userUuid)))
          ) {
            const pct = Number(inv.split_percentage || inv.percentage || 0);
            if (pct > 0 && pct < 100) {
              splitMultiplier = pct / 100;
              break;
            }
          }
          if (
            (inv.agent_type === "co-agent" || inv.agent_type === "co_agent") &&
            ((userEmail && inv.agent?.email?.toLowerCase() === userEmail) ||
              (userUuid &&
                (inv.agent?.uuid === userUuid || inv.agent_uuid === userUuid)))
          ) {
            const pct = Number(inv.split_percentage || inv.percentage || 0);
            if (pct > 0) {
              splitMultiplier = pct / 100;
              break;
            }
          }
        }
      }
    }

    let currentBookedService = activeServiceGroup?.[activeServiceIndex] as any;

    const userTargetInvoice =
      invoices.find((inv) =>
        userType === "agent"
          ? (userUuid &&
              (inv.agent?.uuid === userUuid || inv.agent_uuid === userUuid)) ||
            (userEmail &&
              inv.agent?.email &&
              inv.agent.email.toLowerCase() === userEmail) ||
            (isCoAgentUser
              ? inv.agent_type === "co-agent" || inv.agent_type === "co_agent"
              : inv.agent_type === "primary" ||
                (!inv.split_details &&
                  inv.agent_type !== "co-agent" &&
                  inv.agent_type !== "co_agent"))
          : inv.agent_type === "primary" || (inv.agent && !inv.split_details),
      ) || invoices[0];

    // Find the dedicated single-service invoice for this specific booked service if it exists,
    // so we use its specific tax rate rather than the main invoice's combined/blended tax rate.
    const matchesServiceItem = (inv: any) =>
      inv.items?.some(
        (it: any) =>
          it.order_service_id === currentBookedService?.id ||
          it.order_service?.uuid === currentBookedService?.uuid ||
          (it.description &&
            currentBookedService?.service?.name &&
            it.description.toLowerCase().trim() ===
              currentBookedService.service.name.toLowerCase().trim()),
      );

    const serviceDedicatedInvoice = currentBookedService
      ? invoices.find(
          (inv) =>
            (inv.notes?.toLowerCase().includes("service invoice") ||
              inv.items?.length === 1) &&
            !inv.notes?.toLowerCase().includes("consolidated") &&
            matchesServiceItem(inv),
        ) ||
        invoices.find(
          (inv) =>
            !inv.notes?.toLowerCase().includes("consolidated") &&
            matchesServiceItem(inv),
        )
      : null;

    const effectiveInvoiceForTax = serviceDedicatedInvoice || userTargetInvoice || invoices[0];
    const gstRate =
      parseFloat(effectiveInvoiceForTax?.tax_rate || "0") / 100;
    if (currentBookedService) {
      const squareFootage = orderData?.property?.square_footage
        ? parseFloat(orderData.property.square_footage.toString())
        : 0;
      const displayPrice = resolveServicePrice({
        orderService: currentBookedService,
        catalogService: activeService,
        squareFootage,
        invoices,
        userType,
        currentUser,
        isCoAgentUser,
        splitMultiplier,
        packageData:
          (orderData as any)?.package ||
          (orderData as any)?.meta?.applied_package,
      });
      currentBookedService = {
        ...currentBookedService,
        option: {
          ...currentBookedService.option,
          amount: displayPrice.toString(),
        },
      };
    }

    const isServiceCancelled =
      currentBookedService?.status === "cancelled" ||
      (currentBookedService?.service as any)?.status === "cancelled";

    const isDesignAndPrint =
      category?.toLowerCase() === "print" ||
      ((activeService as any)?.type || (currentBookedService?.service as any)?.type || "").toLowerCase() === "design_and_print";

    const isMediaBlockedForAgent =
      userType === "agent" &&
      (isServiceCancelled ||
        (!isDesignAndPrint &&
          !orderData?.release_media_before_payment &&
          (currentBookedService?.media_access === false ||
            (currentBookedService?.service as any)?.media_access === false)));

    if (isMediaBlockedForAgent) {
      const { cancelFeeInvoice, serviceOwnInvoice, isFeePaid } =
        findBookingInvoices(currentBookedService);
      return (
        <BlockedMediaMessage
          serviceName={
            activeService?.name || currentBookedService?.service?.name
          }
          orderService={currentBookedService}
          onOpenInvoice={handleOpenInvoice}
          onOpenSpecificInvoice={openSpecificInvoice}
          serviceOwnInvoice={serviceOwnInvoice}
          cancelFeeInvoice={cancelFeeInvoice}
          isFeePaid={isFeePaid}
          bookingIndex={activeServiceIndex}
          isCancelled={isServiceCancelled}
        />
      );
    }

    const renderPhotoVideoService = (primaryType: MediaViewType) => {
      const serviceKey = `${activeService?.uuid || category}-${activeServiceIndex}`;
      const secondaryType: MediaViewType = primaryType === "photo" ? "video" : "photo";
      const secondaryLabel = secondaryType === "video" ? "video" : "photo";
      const secondaryLabelPlural = secondaryType === "video" ? "Videos" : "Photos";

      const isInBoundary = (f: Files) => {
        if (!mediaDateBoundary) return true;
        const fileDate = new Date(f.created_at).getTime();
        const from = mediaDateBoundary.from ? mediaDateBoundary.from.getTime() : 0;
        const to = mediaDateBoundary.to ? mediaDateBoundary.to.getTime() : Infinity;
        return fileDate >= from && fileDate < to;
      };

      const savedServiceFiles = (filesData?.files ?? []).filter((f) => {
        if (
          f?.service?.uuid !== activeService?.uuid ||
          f.is_hidden ||
          f.is_deleted ||
          !isInBoundary(f)
        ) {
          return false;
        }
        // Match HDRStill.tsx / Video.tsx agent visibility gate:
        // hide media (including bonus/complimentary) until service is sent to client (is_completed)
        if (isAgentRole) {
          if (!currentBookedService?.is_completed) return false;
          if (f.is_show === false || f.is_admin_approved !== true) return false;
        }
        return true;
      });
      const savedBonusFiles = savedServiceFiles.filter((f) =>
        secondaryType === "video"
          ? (f.type || "").toLowerCase() === "video"
          : (f.type || "").toLowerCase() !== "video",
      );
      const savedPhotoCount = savedServiceFiles.filter(
        (f) => (f.type || "").toLowerCase() !== "video",
      ).length;
      const savedVideoCount = savedServiceFiles.filter(
        (f) => (f.type || "").toLowerCase() === "video",
      ).length;

      const unsavedPhotoCount = selectedFiles.filter(
        (f) => f.service_id === activeService?.uuid && !f.is_deleted,
      ).length;
      const unsavedVideoCount = selectedVideoFiles.filter(
        (f) => f.service_id === activeService?.uuid && !f.is_deleted,
      ).length;

      const photoCount = savedPhotoCount + unsavedPhotoCount;
      const videoCount = savedVideoCount + unsavedVideoCount;
      const secondaryCount = secondaryType === "photo" ? photoCount : videoCount;

      const requestedFilter = mediaFilterByService[serviceKey] ?? "all";
      const activeFilter: MediaFilterType =
        isAgentRole && secondaryCount === 0 ? "all" : requestedFilter;

      const setFilter = (nextFilter: MediaFilterType) =>
        setMediaFilterByService((prev) => ({ ...prev, [serviceKey]: nextFilter }));

      const mediaTypeToggle = (
        <MediaTypeToggle
          activeFilter={activeFilter}
          onChange={setFilter}
          primaryType={primaryType}
          photoCount={photoCount}
          videoCount={videoCount}
          isAgent={isAgentRole}
          isScrolled={isScrolled}
        />
      );

      const BonusIcon = secondaryType === "video" ? Film : Images;

      const agentBonusBanner =
        isAgentRole && secondaryCount > 0 ? (
          <div className="w-[92%] max-w-[900px] mx-auto mt-2 mb-1 px-3 py-1.5 rounded-[8px] border border-emerald-400 bg-gradient-to-r from-emerald-50 via-blue-50 to-emerald-50 text-slate-800 flex flex-wrap items-center justify-between gap-2 font-alexandria shadow-xs animate-in fade-in slide-in-from-top-2 duration-500">
            <div className="flex items-center gap-2 text-[12px] leading-tight">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shrink-0 animate-bounce">
                <BonusIcon className="w-3 h-3" />
              </span>
              <span>
                Includes{" "}
                <strong className="font-semibold text-emerald-800">
                  {secondaryCount} complimentary {secondaryLabel}
                  {secondaryCount > 1 ? "s" : ""}
                </strong>
                .{" "}
                {activeFilter === secondaryType
                  ? `Showing bonus ${secondaryLabelPlural.toLowerCase()} only.`
                  : "Scroll down or filter above."}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setFilter(activeFilter === secondaryType ? "all" : secondaryType)
              }
              className="px-2.5 py-1 rounded-[5px] text-[11px] font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-all duration-200 active:scale-[0.96] cursor-pointer shrink-0"
            >
              {activeFilter === secondaryType
                ? "Show All"
                : `View ${secondaryLabelPlural}`}
            </button>
          </div>
        ) : null;

      const accordionComponent = (
        <ExtraMediaAccordion
          mediaType={secondaryType}
          currentService={activeService}
          currentBookedService={currentBookedService}
          orderData={orderData}
          mediaDateBoundary={mediaDateBoundary}
          reviewFilesEnabled={reviewFilesEnabled}
          onSave={handleSave}
          defaultExpanded={true}
          forceExpanded={activeFilter === secondaryType}
          isAgent={isAgentRole}
          isServiceCancelled={isServiceCancelled}
        />
      );

      const primaryComponent =
        primaryType === "video" ? (
          <Video
            currentService={activeService}
            orderData={orderData}
            currentBookedService={currentBookedService}
            invoices={
              userType === "agent"
                ? invoices.filter((inv: any) => !isVoidOrCancelled(inv?.status))
                : invoices
            }
            isListing={false}
            reviewFilesEnabled={reviewFilesEnabled}
            onShowHiddenMedia={() => {
              setIsHiddenMediaModalOpen(true);
              setIncludeHidden(true);
            }}
            onSave={handleSave}
            mediaDateBoundary={mediaDateBoundary}
            onOpenInvoice={handleOpenInvoice}
            gstRate={gstRate}
            isScrolled={isScrolled}
            stickyOffset={stickyOffset}
            onRefreshAll={handleRefreshAll}
            onSendToClient={() => handleOpenSendToClient(activeService)}
            mediaTypeToggle={mediaTypeToggle}
            defaultComplimentary={false}
            afterHeaderContent={agentBonusBanner}
            hideUploadBox={activeFilter === "all" && secondaryCount > 0}
            customBodyContent={
              activeFilter === secondaryType ? accordionComponent : undefined
            }
            downloadFilesOverride={
              activeFilter === secondaryType ? savedBonusFiles : undefined
            }
          />
        ) : (
          <FileTab1
            currentService={activeService}
            orderData={orderData}
            currentBookedService={currentBookedService}
            invoices={
              userType === "agent"
                ? invoices.filter((inv: any) => !isVoidOrCancelled(inv?.status))
                : invoices
            }
            isListing={false}
            reviewFilesEnabled={reviewFilesEnabled}
            onShowHiddenMedia={() => {
              setIsHiddenMediaModalOpen(true);
              setIncludeHidden(true);
            }}
            onSave={handleSave}
            mediaDateBoundary={mediaDateBoundary}
            onOpenInvoice={handleOpenInvoice}
            gstRate={gstRate}
            isScrolled={isScrolled}
            stickyOffset={stickyOffset}
            onRefreshAll={handleRefreshAll}
            onSendToClient={() => handleOpenSendToClient(activeService)}
            mediaTypeToggle={mediaTypeToggle}
            defaultComplimentary={false}
            afterHeaderContent={agentBonusBanner}
            hideUploadBox={activeFilter === "all" && secondaryCount > 0}
            customBodyContent={
              activeFilter === secondaryType ? accordionComponent : undefined
            }
            downloadFilesOverride={
              activeFilter === secondaryType ? savedBonusFiles : undefined
            }
          />
        );

      // Filtered to primary or secondary media only: keep the exact real service header & action buttons
      if (activeFilter === primaryType || activeFilter === secondaryType) {
        return primaryComponent;
      }

      // Default ("all"): primary media on top + simple accordion at bottom
      return (
        <div>
          {primaryComponent}
          {accordionComponent}
        </div>
      );
    };

    switch (category) {
      case "Video":
        return renderPhotoVideoService("video");
      case "Floor Plan":
        return (
          <Service
            orderData={orderData}
            setOrderData={setOrderData}
            currentService={activeService}
            currentBookedService={currentBookedService}
            invoices={
              userType === "agent"
                ? invoices.filter((inv: any) => !isVoidOrCancelled(inv?.status))
                : invoices
            }
            isListing={false}
            reviewFilesEnabled={reviewFilesEnabled}
            onShowHiddenMedia={() => {
              setIsHiddenMediaModalOpen(true);
              setIncludeHidden(true);
            }}
            onSave={handleSave}
            mediaDateBoundary={mediaDateBoundary}
            onOpenInvoice={handleOpenInvoice}
            gstRate={gstRate}
            isScrolled={isScrolled}
            stickyOffset={stickyOffset}
            onRefreshAll={handleRefreshAll}
            onSendToClient={() => handleOpenSendToClient(activeService)}
          />
        );
      case "HDR Photos":
        return renderPhotoVideoService("photo");
      case "3d rendering":
        return (
          <FileTab2
            currentService={activeService}
            orderData={orderData}
            currentBookedService={currentBookedService}
            isListing={false}
            reviewFilesEnabled={reviewFilesEnabled}
            onShowHiddenMedia={() => {
              setIsHiddenMediaModalOpen(true);
              setIncludeHidden(true);
            }}
            onOpenInvoice={handleOpenInvoice}
            gstRate={gstRate}
            onSave={handleSave}
            isScrolled={isScrolled}
            stickyOffset={stickyOffset}
            onRefreshAll={handleRefreshAll}
            onSendToClient={() => handleOpenSendToClient(activeService)}
          />
        );
      case "drone":
        return renderPhotoVideoService("photo");
      case "Staging":
      case "staging":
        return (
          <QuoteServiceTab
            gstRate={gstRate}
            reviewFilesEnabled={reviewFilesEnabled}
            onSendToClient={() => handleOpenSendToClient(activeService)}
            orderData={orderData}
            currentService={activeService}
            currentBookedService={currentBookedService}
            onOpenInvoice={handleOpenInvoice}
            onSave={handleSave}
          />
        );
      case "Print":
      case "print":
        return (
          <PrintServiceTab
            reviewFilesEnabled={reviewFilesEnabled}
            onSendToClient={() => handleOpenSendToClient(activeService)}
            orderData={orderData}
            currentService={activeService}
            currentBookedService={currentBookedService}
            onOpenInvoice={handleOpenInvoice}
            onSave={handleSave}
            gstRate={gstRate}
            isScrolled={isScrolled}
            stickyOffset={stickyOffset}
            onNavigateToTab={(tab) => handleTabChange(tab)}
          />
        );
      case "Standard Photos":
        return renderPhotoVideoService("photo");
      case "Twilight Photos":
        return renderPhotoVideoService("photo");
      case "3D Tour":
        return (
          <FileTab2
            currentService={activeService}
            orderData={orderData}
            currentBookedService={currentBookedService}
            isListing={false}
            reviewFilesEnabled={reviewFilesEnabled}
            onShowHiddenMedia={() => {
              setIsHiddenMediaModalOpen(true);
              setIncludeHidden(true);
            }}
            onOpenInvoice={handleOpenInvoice}
            gstRate={gstRate}
            onSave={handleSave}
            isScrolled={isScrolled}
            stickyOffset={stickyOffset}
            onRefreshAll={handleRefreshAll}
            onSendToClient={() => handleOpenSendToClient(activeService)}
          />
        );
      default:
        return (
          <div className="flex justify-center font-alexandria mt-20">
            <p>Default Component</p>
          </div>
        );
    }
  };

  // currentService removed — no longer needed after invoice-first flow

  useEffect(() => {
    async function fetchTourSettings() {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        const settingsRes = await GetTourSettings(token);
        if (settingsRes?.value) {
          setTourSettings(settingsRes.value);
        }
      } catch (err) {
        console.error("Failed to fetch tour settings", err);
      }
      try {
        const effectiveFromOrder = (orderData as any)?.effective_tour_settings;
        if (effectiveFromOrder) {
          setTourDefaultSettings(effectiveFromOrder);
          return;
        }
        const orgUuid =
          (orderData as any)?.organization_uuid ||
          (orderData as any)?.organization?.uuid ||
          organization?.uuid;
        const agentUuid =
          (orderData as any)?.agent?.uuid || (orderData as any)?.agent_uuid;
        const defaultSettingsRes = await GetTourDefaultSettings(orgUuid, agentUuid);
        if (defaultSettingsRes?.value) {
          setTourDefaultSettings(defaultSettingsRes.value);
        }
      } catch (err) {
        console.error("Failed to fetch tour default settings", err);
      }
    }
    fetchTourSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderData?.uuid, (orderData as any)?.agent?.uuid]);

  useEffect(() => {
    const rawSlideShow =
      (filesData as any)?.slide_show ||
      (orderData as any)?.tours?.[0]?.slide_show;
    let savedSlideShow = rawSlideShow;
    if (typeof rawSlideShow === "string") {
      try {
        savedSlideShow = JSON.parse(rawSlideShow);
      } catch {
        savedSlideShow = null;
      }
    }

    if (savedSlideShow?.hero_type) return;

    const defaultHeroType = tourDefaultSettings?.hero_type;
    if (
      defaultHeroType === "slideshow" ||
      defaultHeroType === "single_photo" ||
      defaultHeroType === "video"
    ) {
      setHeroType(defaultHeroType);
    }
  }, [
    filesData,
    orderData,
    tourDefaultSettings?.hero_type,
    setHeroType,
  ]);

  useEffect(() => {
    async function fetchFilesData() {
      const token = localStorage.getItem("token");
      if (!token || !orderData) {
        console.log("Token not found.");
        return;
      }
      if (includeHidden) setIsHiddenMediaFetching(true);
      try {
        const filesData = await GetFilesData(
          token,
          orderData?.uuid || "",
          includeHidden,
        );
        if (filesData.data && filesData.data.length > 0) {
          const updatedTour = filesData.data[0];
          if (updatedTour.files) {
            updatedTour.files = updatedTour.files.map((f: any) => ({
              ...f,
              is_processing: Boolean(
                f.status === "processing" ||
                f.is_processing === true ||
                f.is_processing === 1 ||
                f.is_processing === "1" ||
                f.is_processing === "true",
              ),
            }));
          }
          setFilesData(updatedTour);
          // Removed accidental setInterval call

          if (filesData.data[0].slide_show) {
            const ss =
              typeof filesData.data[0].slide_show === "string"
                ? (() => {
                    try {
                      return JSON.parse(filesData.data[0].slide_show);
                    } catch {
                      return null;
                    }
                  })()
                : filesData.data[0].slide_show;

            if (ss) {
              setSelectedAudioTrack(ss.background_audio || "none");
              setTransition(ss.transitions || "fade-in");
              setDelay(ss.slide_delay || 3000);
              if (ss.hero_type) {
                setHeroType(ss.hero_type);
              }
              if (ss.hero_video_uuid !== undefined) {
                setHeroVideoUuid(ss.hero_video_uuid);
              }
              if (ss.pan_adjust !== undefined) {
                const p = ss.pan_adjust;
                setPanAdjust(
                  p === true || p === "1" || p === 1 || p === "true",
                );
              }
            }
          }
        } else {
          // If no data found, set to an empty object to stop the loader in children
          setFilesData({ files: [], links: [], snapshots: [] } as any);
        }
      } catch (error) {
        console.error("Error fetching files data:", error);
        // Also set to empty state on error to prevent infinite loader
        setFilesData({ files: [], links: [], snapshots: [] } as any);
      } finally {
        setIsHiddenMediaFetching(false);
      }
    }
    fetchFilesData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderData, includeHidden]);

  // ------------------------------------------------------------------
  // SILENT BACKGROUND POLLING FOR PROCESSING MEDIA & WATERMARK REMOVAL
  // ------------------------------------------------------------------
  const hasProcessingFiles = React.useMemo(() => {
    return filesData?.files?.some(
      (f) =>
        !f.is_deleted &&
        ((f as any).status === "processing" ||
          f.is_processing === true ||
          (f as any).is_processing === 1 ||
          (f as any).is_processing === "1" ||
          (f as any).is_processing === "true"),
    );
  }, [filesData?.files]);

  const watermarkProcessingStats = React.useMemo(() => {
    const photoFiles =
      filesData?.files?.filter((f) => f.type === "photo" && !f.is_deleted) ||
      [];
    const total = photoFiles.length;
    const processingPhotos = photoFiles.filter((f) => f.is_processing);
    const processing = processingPhotos.length;
    const completed = total - processing;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 100;
    const isProcessing = processing > 0;

    const isWatermarkRemoval =
      (userType === "agent" &&
        (isOrderOrInvoicePaid || photoFiles.some((f) => f.is_paid))) ||
      (userType === "admin" &&
        (orderData?.release_media_before_payment ||
          isOrderOrInvoicePaid ||
          photoFiles.some((f) => f.is_paid)));

    // Reprocessing is active if any photo is processing and either:
    // 1. It has existing variants being swapped (reprocessing), OR
    // 2. The order/service is released or paid
    const isReprocessing = photoFiles.some(
      (f) =>
        f.is_processing &&
        f.variant_urls &&
        Object.keys(f.variant_urls).length > 0,
    );

    const isRevertingWatermark = !isWatermarkRemoval && isReprocessing;
    const shouldShowInfo =
      isProcessing && (isWatermarkRemoval || isRevertingWatermark);

    const title = isRevertingWatermark
      ? "Applying Watermarks in Progress"
      : "Watermark Removal in Progress";

    const description = isRevertingWatermark
      ? `Background processing is applying watermarks (${completed} of ${total} photos ready). It may take a couple of minutes to apply watermarks.`
      : `Background processing is generating unwatermarked versions (${completed} of ${total} photos ready). It may take a couple of minutes to generate unwatermarked media.`;

    return {
      isProcessing,
      total,
      processing,
      completed,
      percent,
      shouldShowInfo,
      title,
      description,
      isRefreshing: isManualRefreshing,
      onRefresh: handleRefreshFiles,
    };
  }, [
    filesData?.files,
    userType,
    isOrderOrInvoicePaid,
    orderData?.release_media_before_payment,
    isManualRefreshing,
    handleRefreshFiles,
  ]);

  React.useEffect(() => {
    setWatermarkProcessing(watermarkProcessingStats);
  }, [watermarkProcessingStats, setWatermarkProcessing]);

  const shouldPollMedia =
    !isUploading &&
    (Boolean(hasProcessingFiles) ||
      Boolean(watermarkProcessingStats?.shouldShowInfo));

  React.useEffect(() => {
    if (!shouldPollMedia || !orderData?.uuid) {
      return;
    }

    // Polling frequency set to 14s (12-15 sec) to minimize server load
    const pollInterval = 14000;

    const intervalId = setInterval(async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      try {
        const res = await GetFilesData(token, orderData.uuid, includeHidden);
        if (res.data && res.data.length > 0) {
          const updatedTour = res.data[0];
          if (updatedTour.files) {
            updatedTour.files = updatedTour.files.map((f: any) => ({
              ...f,
              is_processing: Boolean(
                f.status === "processing" ||
                f.is_processing === true ||
                f.is_processing === 1 ||
                f.is_processing === "1" ||
                f.is_processing === "true",
              ),
            }));
          }
          setFilesData(updatedTour);
          setMediaCacheVersion(Date.now());
        }
      } catch (err) {
        console.error(
          "Silent background polling error for processing media:",
          err,
        );
      }
    }, pollInterval);

    return () => clearInterval(intervalId);
  }, [
    shouldPollMedia,
    hasProcessingFiles,
    orderData?.uuid,
    includeHidden,
    setFilesData,
    setMediaCacheVersion,
  ]);

  const handleUpload = React.useCallback(
    async (overrideChangedFiles?: Files[]) => {
      setFileManagerMode("upload");
      const token = localStorage.getItem("token");
      if (!token) return;

      // Get all files to upload
      const allFiles = [
        ...selectedFiles,
        ...floorFiles,
        ...selectedVideoFiles,
      ].filter((f) => !f.is_deleted);

      let changedFiles: Files[] = [];
      if (overrideChangedFiles) {
        changedFiles = overrideChangedFiles;
      } else if (filesData) {
        // Filter only the files that have changed (featured status changed)
        changedFiles = filesData.files.filter((file) =>
          changedFileUuids.has(file.uuid),
        );
      }

      // Merge existing snapshots (excluding those marked for deletion) with new ones
      const activeSnapshots = [
        ...(filesData?.snapshots || [])
          .filter((snap) => !deletedSnapshotUuids.has(snap.uuid))
          .map((snap) => ({
            uuid: snap.uuid,
            x: Number(snap.x_axis),
            y: Number(snap.y_axis),
            floorImageUrl: snap.file_name,
            isApi: true,
            name: snap.name ?? undefined,
            description: snap.description ?? undefined,
            file_path: snap.file_path,
            url: snap.url,
            thumbnail_url: snap.thumbnail_url,
            variant_urls: snap.variant_urls,
          })),
        ...droppedMarkers,
      ];

      const response = await startUpload({
        token,
        orderUuid: orderData?.uuid,
        filesDataUuid: filesData?.uuid,
        files: allFiles,
        links,
        droppedMarkers: activeSnapshots,
        delay,
        transition,
        selectedAudioTrack: selectedAudioTrack || "none",
        changedFiles,
        isUpdate: !!filesData,
        heroType,
        heroVideoUuid,
        autoPlay,
        realtorBranding: Boolean(realtorBranding),
        panAdjust,
      });

      // If we're here, the upload was successful
      if (response) {
        console.log("Upload successful. Fetching fresh data...");

        try {
          const freshFilesData = await GetFilesData(
            token,
            orderData?.uuid || "",
          );

          if (freshFilesData.data && freshFilesData.data[0]) {
            const updatedTour = freshFilesData.data[0];

            // Map status='processing' to is_processing=true
            if (updatedTour.files) {
              updatedTour.files = updatedTour.files.map((f: any) => ({
                ...f,
                is_processing: Boolean(
                  f.status === "processing" ||
                  f.is_processing === true ||
                  f.is_processing === 1 ||
                  f.is_processing === "1" ||
                  f.is_processing === "true",
                ),
              }));
            }

            setFilesData(updatedTour);

            if (updatedTour.slide_show) {
              const ss =
                typeof updatedTour.slide_show === "string"
                  ? (() => {
                      try {
                        return JSON.parse(updatedTour.slide_show);
                      } catch {
                        return null;
                      }
                    })()
                  : updatedTour.slide_show;
              if (ss?.hero_type) {
                setHeroType(ss.hero_type);
              }
              if (ss?.hero_video_uuid !== undefined) {
                setHeroVideoUuid(ss.hero_video_uuid);
              }
              if (ss?.pan_adjust !== undefined) {
                const p = ss.pan_adjust;
                setPanAdjust(
                  p === true || p === "1" || p === 1 || p === "true",
                );
              }
            }
          }

          // Clear local pending files
          setSelectedFiles([]);
          setFloorFiles([]);
          setSelectedVideoFiles([]);
          setChangedFileUuids(new Set());
          setSelectionChangedUuids(new Set());
          setDeletedSnapshotUuids(new Set());
          setDroppedMarkers([]);
        } catch (err) {
          console.error("Error fetching fresh data:", err);
          // Fallback or toast error? For now just log it, as the upload itself succeeded.
        }
      } else {
        console.log("Upload finished but response is falsy:", response);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      selectedFiles,
      floorFiles,
      selectedVideoFiles,
      filesData,
      changedFileUuids,
      startUpload,
      orderData?.uuid,
      links,
      droppedMarkers,
      delay,
      transition,
      selectedAudioTrack,
      autoPlay,
      heroType,
      heroVideoUuid,
      realtorBranding,
      panAdjust,
      setSelectedFiles,
      setFloorFiles,
      setSelectedVideoFiles,
      setChangedFileUuids,
      setSelectionChangedUuids,
      setFilesData,
      setFileManagerMode,
      deletedSnapshotUuids,
      setDeletedSnapshotUuids,
      setDroppedMarkers,
      tourSettings,
      tourDefaultSettings,
    ],
  );

  const [pkgWarningConfig, setPkgWarningConfig] = useState<{
    open: boolean;
    type: "over_limit" | "under_limit";
    selectedCount: number;
    packageLimit: number;
    mediaLabel: string;
    targetTab?: string;
    onProceedCallback?: () => void;
    currentService?: any;
    currentOption?: any;
    currentBookedService?: any;
  }>({
    open: false,
    type: "over_limit",
    selectedCount: 0,
    packageLimit: 0,
    mediaLabel: "photos",
  });

  const [openUpgradeFromWarning, setOpenUpgradeFromWarning] = useState(false);

  const checkPackageLimitForTab = React.useCallback(
    (tabUuidToCheck: string) => {
      // Package limit warning applies to agent users when selected media exceeds package quantity
      if (userType !== "agent") return null;

      const group = groupedServices.get(tabUuidToCheck);
      const bookingToUse =
        group?.[activeServiceIndex] ||
        orderData?.services?.find(
          (s: any) =>
            s.service?.uuid === tabUuidToCheck ||
            s.service_id === tabUuidToCheck ||
            s.uuid === tabUuidToCheck,
        );
      const packageLimit = bookingToUse?.option?.quantity;

      if (
        bookingToUse?.media_access === false ||
        (bookingToUse?.service as any)?.media_access === false
      ) {
        return null;
      }

      if (packageLimit && packageLimit > 0) {
        const serviceFiles =
          filesData?.files?.filter(
            (f) =>
              (f.service?.uuid === tabUuidToCheck ||
                String(f.service_id) === String(tabUuidToCheck) ||
                (bookingToUse?.service_id &&
                  String(f.service?.id) === String(bookingToUse.service_id)) ||
                (bookingToUse?.service?.id &&
                  String(f.service?.id) === String(bookingToUse.service.id))) &&
              !f.is_deleted &&
              !f.is_hidden,
          ) || [];
        const selectedCount = serviceFiles.filter(
          (f) => f.is_agent_approved && !f.is_complimentary,
        ).length;

        const isServicePaid =
          bookingToUse?.payment_status === "PAID" ||
          orderData?.payment_status === "PAID";

        let paidExtraCount = 0;
        if (invoices && Array.isArray(invoices)) {
          const extraPerInvoice = invoices
            .filter((inv: any) => (inv.status || "").toLowerCase() === "paid")
            .map((inv: any) => {
              let invCount = 0;
              (inv.items || []).forEach((item: any) => {
                const isThisService =
                  (bookingToUse?.id &&
                    Number(item.order_service_id) === Number(bookingToUse.id)) ||
                  (bookingToUse?.service?.name &&
                    item.description
                      ?.toLowerCase()
                      .includes(bookingToUse.service.name.toLowerCase()));
                const isExtraItem =
                  Boolean(item.is_extra) ||
                  /Extra (Photos|Media|Videos|Floor Plans|Files)/i.test(
                    item.description || "",
                  );
                const isDiscount =
                  item.meta?.type === "package_discount" ||
                  item.meta?.type === "agent_discount" ||
                  (item.description || "").toLowerCase().includes("discount");
                if (isThisService && isExtraItem && !isDiscount) {
                  invCount = Math.max(invCount, Number(item.quantity) || 0);
                }
              });
              return invCount;
            });
          paidExtraCount = extraPerInvoice.length > 0 ? Math.max(...extraPerInvoice, 0) : 0;
        }

        const hasUnpaidExtraInvoice = Boolean(
          invoices?.some((inv: any) => {
            const isUnpaid =
              (inv.status || "").toLowerCase() !== "paid" &&
              (inv.status || "").toLowerCase() !== "void";
            if (!isUnpaid) return false;
            return (inv.items || []).some((item: any) => {
              const matchesService =
                (bookingToUse?.id &&
                  Number(item.order_service_id) === Number(bookingToUse.id)) ||
                (bookingToUse?.service?.name &&
                  item.description
                    ?.toLowerCase()
                    .includes(bookingToUse.service.name.toLowerCase()));
              const isExtra =
                item.is_extra ||
                /Extra (Photos|Media|Videos|Floor Plans|Files)/i.test(
                  item.description || "",
                );
              return matchesService && isExtra;
            });
          }),
        );

        const effectivePaidExtra =
          paidExtraCount > 0
            ? paidExtraCount
            : isServicePaid && !hasUnpaidExtraInvoice
              ? Math.max(0, selectedCount - packageLimit)
              : 0;

        const effectiveLimit = packageLimit + effectivePaidExtra;

        const serviceName = bookingToUse?.service?.name?.toLowerCase() || "";
        let mediaLabel = "photos";
        if (serviceName.includes("video") || serviceName.includes("reel"))
          mediaLabel = "videos";
        else if (serviceName.includes("floor") || serviceName.includes("plan"))
          mediaLabel = "floor plans";
        else if (
          serviceName.includes("matterport") ||
          serviceName.includes("3d")
        )
          mediaLabel = "tours";

        if (selectedCount > effectiveLimit) {
          const fullService =
            servicesData?.find(
              (srv) =>
                srv.uuid === tabUuidToCheck ||
                srv.id === bookingToUse?.service_id ||
                srv.id === bookingToUse?.service?.id,
            ) || bookingToUse?.service;

          return {
            type: "over_limit" as const,
            selectedCount,
            packageLimit: effectiveLimit,
            mediaLabel,
            bookingToUse,
            currentService: fullService,
            currentOption: bookingToUse?.option,
          };
        }
      }
      return null;
    },
    [
      userType,
      groupedServices,
      activeServiceIndex,
      orderData,
      filesData,
      servicesData,
      invoices,
    ],
  );

  const executeNavigation = React.useCallback(
    (targetTab?: string, customProceed?: () => void) => {
      if (customProceed) {
        customProceed();
        return;
      }
      if (!targetTab) return;

      setActiveTab(targetTab);
      setActiveServiceIndex(0);
      const params = new URLSearchParams(searchParams.toString());
      if (
        targetTab === "download" ||
        targetTab === "tour" ||
        targetTab === "CreateFeatureSheet"
      ) {
        params.delete("serviceId");
      } else {
        params.set("serviceId", targetTab);
      }
      router.replace(`?${params.toString()}`);
    },
    [searchParams, router],
  );

  const handleTabChange = React.useCallback(
    (targetTab?: string, customProceed?: () => void) => {
      if (targetTab && activeTab === targetTab) return;

      const warning = checkPackageLimitForTab(activeTab);
      if (warning) {
        setPkgWarningConfig({
          open: true,
          type: warning.type,
          selectedCount: warning.selectedCount,
          packageLimit: warning.packageLimit,
          mediaLabel: warning.mediaLabel,
          targetTab,
          onProceedCallback: customProceed,
          currentService: warning.currentService,
          currentOption: warning.currentOption,
          currentBookedService: warning.bookingToUse,
        });
        return;
      }

      executeNavigation(targetTab, customProceed);
    },
    [activeTab, checkPackageLimitForTab, executeNavigation],
  );

  React.useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const warning = checkPackageLimitForTab(activeTab);
      if (warning) {
        e.preventDefault();
        e.returnValue = "";
        return "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [activeTab, checkPackageLimitForTab]);

  const isSavingFileManagerRef = React.useRef(false);
  const pendingSaveOverrideRef = React.useRef<Files[] | null>(null);

  const handleSave = React.useCallback(
    async (overrideChangedFiles?: Files[]) => {
      const warning = checkPackageLimitForTab(activeTab);
      if (warning && !overrideChangedFiles) {
        setPkgWarningConfig({
          open: true,
          type: warning.type,
          selectedCount: warning.selectedCount,
          packageLimit: warning.packageLimit,
          mediaLabel: warning.mediaLabel,
          onProceedCallback: async () => {
            setIsSaving(true);
            try {
              if (activeTab === "CreateFeatureSheet") {
                if (featureSheetRef.current) {
                  await featureSheetRef.current.handleSave();
                }
              } else {
                await handleUpload(overrideChangedFiles);
              }
            } catch (error) {
              console.error("Error during save:", error);
            } finally {
              setIsSaving(false);
            }
          },
          currentService: warning.currentService,
          currentOption: warning.currentOption,
          currentBookedService: warning.bookingToUse,
        });
        return;
      }

      if (isSavingFileManagerRef.current) {
        if (overrideChangedFiles) {
          pendingSaveOverrideRef.current = overrideChangedFiles;
        }
        return;
      }

      isSavingFileManagerRef.current = true;
      setIsSaving(true);
      try {
        if (activeTab === "CreateFeatureSheet") {
          if (featureSheetRef.current) {
            await featureSheetRef.current.handleSave();
          }
        } else {
          await handleUpload(overrideChangedFiles);
        }
      } catch (error) {
        console.error("Error during save:", error);
      } finally {
        isSavingFileManagerRef.current = false;
        setIsSaving(false);
        if (pendingSaveOverrideRef.current) {
          const nextOverride = pendingSaveOverrideRef.current;
          pendingSaveOverrideRef.current = null;
          handleSave(nextOverride);
        }
      }
    },
    [activeTab, checkPackageLimitForTab, handleUpload, setIsSaving],
  );

  const { setIsDirty, confirmNavigation } = useUnsaved();

  const unsavedCount = React.useMemo(() => {
    return (
      selectedFiles.length +
      floorFiles.length +
      selectedVideoFiles.length +
      changedFileUuids.size
    );
  }, [selectedFiles, floorFiles, selectedVideoFiles, changedFileUuids]);

  React.useEffect(() => {
    if (unsavedCount > 0) {
      setIsDirty(true, {
        title: "Unsaved Changes",
        description: `You have ${unsavedCount} file(s) unsaved. Are you sure you want to leave? Your changes will not be saved.`,
        confirmLabel: "Leave Anyway",
        onSave: handleSave,
      });
    } else {
      setIsDirty(false);
    }

    return () => {
      setIsDirty(false);
    };
  }, [unsavedCount, setIsDirty, handleSave]);

  const handleBackNavigation = () => {
    confirmNavigation(() => {
      handleTabChange(undefined, () => {
        if (isListing) {
          router.back();
        } else {
          router.push(`/dashboard/orders/${orderData?.uuid}`);
        }
      });
    });
  };

  return (
    <div>
      {/* Upload Progress Overlay */}
      <div
        ref={headerRef}
        className={`w-full font-alexandria sticky top-0 z-50 flex flex-row justify-between items-center transition-all duration-300 px-2 md:pr-5 md:pl-0 gap-2 md:gap-y-0 ${
          isScrolled
            ? "min-h-[55px] shadow-md py-1"
            : "min-h-[60px] md:min-h-[80px] py-2 md:py-0"
        }`}
        style={{
          backgroundColor: `color-mix(in srgb, var(--${userType}-page-bg, #E4E4E4), black 5%)`,
        }}
      >
        {/* Order Billing & Invoices Modal - Exact Billing Screen UI Layout */}
        <OrderBillingModal
          onGoToService={(svcUuid) => {
            setShowInvoicesModal(false);
            handleTabChange(svcUuid);
          }}
          open={showInvoicesModal}
          onOpenChange={(open) => {
            setShowInvoicesModal(open);
            if (!open) setSelectedBillingServiceUuid(null);
          }}
          targetServiceUuid={selectedBillingServiceUuid || undefined}
          onNavigateToDownload={() => {
            setShowInvoicesModal(false);
            setActiveTab("download");
          }}
          orderId={orderId || orderData?.id}
          orderUuid={orderData?.uuid}
          orderData={orderData}
          invoices={
            userType === "agent"
              ? invoices.filter((inv: any) => !isVoidOrCancelled(inv?.status))
              : invoices
          }
          onRefreshInvoices={async () => {
            await refreshInvoices();
            await fetchOrder();
          }}
          filesData={filesData}
        />

        {/* Service Invoices Picker Popup (Service Invoice + Late Fee Invoice) */}
        <Dialog
          open={!!serviceInvoicesChoice}
          onOpenChange={(open) => {
            if (!open) setServiceInvoicesChoice(null);
          }}
        >
          <DialogContent className="max-w-lg w-[95vw] rounded-[8px] p-0 font-alexandria overflow-hidden [&>button]:hidden">
            {serviceInvoicesChoice && (
              <>
                <DialogHeader className="p-4 border-b border-[#E4E4E4] bg-white">
                  <DialogTitle className="flex items-center justify-between w-full font-alexandria">
                    <span
                      className="text-[16px] font-[700] uppercase tracking-wide"
                      style={{ color: `var(--${userType}-page-tab-color)` }}
                    >
                      {serviceInvoicesChoice.serviceName} Invoices
                    </span>
                    <button
                      type="button"
                      onClick={() => setServiceInvoicesChoice(null)}
                      className="p-1 rounded-full hover:bg-gray-100 text-gray-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </DialogTitle>
                </DialogHeader>
                <div className="p-4 space-y-2.5 bg-[#F9F9F9] max-h-[60vh] overflow-y-auto">
                  {serviceInvoicesChoice.invoices.map((inv: any) => {
                    const invNotes = String(inv?.notes || "");
                    const isRescheduleFee = /late reschedule fee/i.test(invNotes);
                    const isCancelFee = /late cancellation fee/i.test(invNotes);
                    const statusUpper = String(inv?.status || "unpaid").toUpperCase();
                    const statusBg =
                      statusUpper === "PAID"
                        ? "#6BAE41"
                        : statusUpper === "ISSUED"
                          ? "#4A90E2"
                          : statusUpper === "VOID"
                            ? "#A0A0A0"
                            : statusUpper.includes("PARTIAL")
                              ? "#DC9600"
                              : "#E06D5E";

                    return (
                      <button
                        key={inv.uuid || inv.id}
                        type="button"
                        onClick={async () => {
                          setServiceInvoicesChoice(null);
                          try {
                            const synced = await syncExtraItemsToInvoice(inv);
                            setViewingInvoice(synced);
                          } catch {
                            setViewingInvoice(inv);
                          }
                        }}
                        className="w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-[6px] border border-[#DDDDDD] bg-white hover:border-[#4290E9] hover:bg-blue-50/30 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[14px] text-gray-800">
                              Invoice #{inv.invoice_number || inv.id}
                            </span>
                            <span
                              className="text-white px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase"
                              style={{ backgroundColor: statusBg }}
                            >
                              {statusUpper.replace(/_/g, " ")}
                            </span>
                            {isRescheduleFee ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-100 text-amber-800 border border-amber-300">
                                Late Reschedule Fee
                              </span>
                            ) : isCancelFee ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-red-100 text-red-800 border border-red-300">
                                Late Cancellation Fee
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                                Service Invoice
                              </span>
                            )}
                          </div>
                          {inv.notes && (
                            <p className="text-[12px] text-gray-500 truncate">
                              {inv.notes}
                            </p>
                          )}
                        </div>
                        <span className="font-bold text-[15px] text-gray-800 whitespace-nowrap shrink-0">
                          ${parseFloat(inv.total || "0").toFixed(2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Invoice Document View Modal */}
        <Dialog
          open={!!viewingInvoice}
          onOpenChange={(open) => {
            if (!open) {
              setViewingInvoice(null);
              setIsEditingInvoice(false);
              setEditingInvoiceData(null);
            }
          }}
        >
          <DialogContent className="max-w-4xl w-[95vw] rounded-[8px] p-0 font-alexandria overflow-hidden [&>button]:hidden">
            {viewingInvoice && (
              <>
                <DialogHeader className="p-4 md:p-6 border-b border-[#E4E4E4] bg-white">
                  <DialogTitle className="flex flex-col gap-3 w-full font-alexandria">
                    {/* Row 1: Title and badges on the left, Close button on the right */}
                    <div className="flex justify-between items-center w-full gap-3">
                      <div className="flex flex-col items-start min-w-0">
                        <span
                          className="text-[20px] md:text-[22px] font-[700] uppercase tracking-wide leading-none"
                          style={{ color: `var(--${userType}-page-tab-color)` }}
                        >
                          Invoice
                        </span>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-[13px] md:text-[15px] font-[500] text-gray-500 whitespace-nowrap">
                            #
                            {viewingInvoice.invoice_number || viewingInvoice.id}
                          </span>
                          {isRenewalInvoice(viewingInvoice) ? (
                            <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-purple-100 text-purple-700 uppercase border border-purple-200 whitespace-nowrap">
                              Hosting Renewal Invoice
                            </span>
                          ) : isMainInvoice(viewingInvoice) ? (
                            <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-emerald-100 text-emerald-800 uppercase border border-emerald-300 whitespace-nowrap">
                              Main Invoice
                            </span>
                          ) : isInvoiceLinkedToService(viewingInvoice) ? (
                            <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-blue-100 text-blue-700 uppercase border border-blue-200 whitespace-nowrap">
                              Service Order Invoice
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-amber-100 text-amber-800 uppercase border border-amber-300 whitespace-nowrap">
                              Orphan Invoice
                            </span>
                          )}
                        </div>
                      </div>

                      <Button
                        className="border-none !shadow-none bg-transparent hover:bg-transparent p-0 shrink-0 transition-opacity hover:opacity-70"
                        onClick={() => setViewingInvoice(null)}
                      >
                        <X className="!w-[22px] !h-[22px] cursor-pointer text-[#7D7D7D]" />
                      </Button>
                    </div>

                    {/* Row 2: Action buttons underneath on the right side */}
                    <div className="flex items-center justify-end gap-2 w-full flex-wrap">
                      {!isEditingInvoice && (
                        <Button
                          variant="outline"
                          disabled={downloadingInvoiceUuid === viewingInvoice.uuid}
                          onClick={() => handleDownloadInvoice(viewingInvoice)}
                          className="h-[30px] text-xs px-3 font-medium border border-gray-300 text-gray-700 hover:bg-gray-100 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm bg-white"
                        >
                          {downloadingInvoiceUuid === viewingInvoice.uuid ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          Download PDF
                        </Button>
                      )}
                      {isAdmin &&
                        !["paid", "void", "refunded"].includes(
                          (viewingInvoice.status || "").toLowerCase(),
                        ) &&
                        (isEditingInvoice ? (
                          <div className="flex items-center gap-2">
                            <Button
                              disabled={isSavingInvoice}
                              onClick={() => {
                                setIsEditingInvoice(false);
                                setEditingInvoiceData(null);
                              }}
                              variant="outline"
                              className="h-[30px] text-xs px-3 font-medium rounded-[6px] shadow-sm transition-all bg-white hover:bg-gray-700 hover:text-white hover:border-gray-700 border-gray-300 text-gray-700"
                            >
                              Cancel
                            </Button>
                            <Button
                              disabled={isSavingInvoice}
                              onClick={async () => {
                                setIsSavingInvoice(true);
                                try {
                                  await UpdateInvoice(viewingInvoice.uuid, {
                                    notes: editingInvoiceData.notes,
                                    tax_rate: editingInvoiceData.tax_rate,
                                    items: editingInvoiceData.items.map(
                                      (item: any) => ({
                                        uuid: item.uuid,
                                        description: item.description,
                                        quantity: parseInt(
                                          item.quantity || "1",
                                          10,
                                        ),
                                        unit_price: parseFloat(
                                          item.unit_price || "0",
                                        ),
                                        order_service_uuid:
                                          item.order_service?.uuid ||
                                          item.orderService?.uuid ||
                                          item.order_service_uuid,
                                      }),
                                    ),
                                  });
                                  toast.success(
                                    "Invoice updated successfully!",
                                  );
                                  setIsEditingInvoice(false);

                                  if (orderData?.uuid) {
                                    const updatedInvoices =
                                      await GetInvoicesByOrder(orderData.uuid);
                                    setInvoices(
                                      Array.isArray(updatedInvoices.data)
                                        ? updatedInvoices.data
                                        : [],
                                    );
                                    const updatedInvoice = Array.isArray(
                                      updatedInvoices.data,
                                    )
                                      ? updatedInvoices.data.find(
                                          (i: any) =>
                                            i.uuid === viewingInvoice.uuid,
                                        )
                                      : null;
                                    if (updatedInvoice)
                                      setViewingInvoice(updatedInvoice);
                                  }
                                } catch (error) {
                                  console.error(
                                    "Error updating invoice:",
                                    error,
                                  );
                                  toast.error("Failed to update invoice");
                                } finally {
                                  setIsSavingInvoice(false);
                                }
                              }}
                              className="h-[30px] text-xs px-3 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-[6px] border-none shadow-sm transition-all flex items-center gap-1.5"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {isSavingInvoice ? "Saving..." : "Save Changes"}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            {parseFloat(viewingInvoice.paid_amount || "0") <=
                              0 &&
                              ![
                                "paid",
                                "partially_paid",
                                "partial_paid",
                              ].includes(
                                (viewingInvoice.status || "").toLowerCase(),
                              ) && (
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setDeleteInvoiceModal({
                                      open: true,
                                      invoice: viewingInvoice,
                                    });
                                  }}
                                  className="h-[30px] text-xs px-3 font-medium border border-red-500 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm bg-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete Invoice
                                </Button>
                              )}
                            <Button
                              variant="outline"
                              onClick={() => {
                                setIsEditingInvoice(true);
                                setEditingInvoiceData(
                                  JSON.parse(JSON.stringify(viewingInvoice)),
                                );
                              }}
                              className="h-[30px] text-xs px-3 font-medium border border-blue-500 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm bg-white"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit Invoice
                            </Button>
                          </div>
                        ))}
                      {userType !== "vendor" &&
                        viewingInvoice.status?.toUpperCase() !== "PAID" &&
                        viewingInvoice.status?.toUpperCase() !== "VOID" &&
                        viewingInvoice.status?.toUpperCase() !== "REFUNDED" &&
                        viewingInvoice.status?.toUpperCase() !==
                          "PARTIALLY_REFUNDED" &&
                        (currentUser?.uuid ===
                        (viewingInvoice.agent?.uuid ||
                          viewingInvoice.agent_uuid) ? (
                          (() => {
                            const missingSvcs =
                              getMissingServicesForInvoice(viewingInvoice);
                            return missingSvcs.length > 0 ? (
                              <TooltipProvider delayDuration={0}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-block cursor-not-allowed">
                                      <Button
                                        disabled
                                        className={`h-[30px] text-xs px-4 font-medium text-white opacity-50 cursor-not-allowed rounded-[6px] ${userType}-bg border-none shadow-sm`}
                                      >
                                        Pay Now
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  {renderAgentBlockedTooltipContent(
                                    missingSvcs,
                                  )}
                                </Tooltip>
                              </TooltipProvider>
                            ) : (
                              <Button
                                disabled={payingInvoiceUuid !== null}
                                onClick={async () => {
                                  setPayingInvoiceUuid(viewingInvoice.uuid || "pay");
                                  try {
                                    await handlePayInvoice(viewingInvoice);
                                  } finally {
                                    setPayingInvoiceUuid(null);
                                  }
                                }}
                                className={`h-[30px] text-xs px-4 font-medium text-white hover:brightness-110 rounded-[6px] transition-all active:scale-[0.98] shadow-sm ${userType}-bg border-none flex items-center gap-1.5`}
                              >
                                {payingInvoiceUuid !== null && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                )}
                                {payingInvoiceUuid !== null ? "Processing..." : "Pay Now"}
                              </Button>
                            );
                          })()
                        ) : (
                          <div className="flex items-center gap-2">
                            {(isAdmin ||
                              (viewingInvoice.agent_type === "co-agent" &&
                                viewingInvoice.split_details)) && (
                              <Button
                                disabled={payingInvoiceUuid !== null}
                                onClick={async () => {
                                  setPayingInvoiceUuid(viewingInvoice.uuid || "on_behalf");
                                  try {
                                    await handlePayInvoice(viewingInvoice, "on_behalf");
                                  } finally {
                                    setPayingInvoiceUuid(null);
                                  }
                                }}
                                className="h-[30px] text-xs px-3 font-medium text-white hover:brightness-110 rounded-[6px] transition-all active:scale-[0.98] shadow-sm admin-bg border-none flex items-center gap-1.5"
                              >
                                {payingInvoiceUuid !== null && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                )}
                                {payingInvoiceUuid !== null ? "Processing..." : "Pay on Behalf"}
                              </Button>
                            )}
                            {!isAdmin && (
                              <Button
                                disabled={payingInvoiceUuid !== null}
                                onClick={async () => {
                                  setPayingInvoiceUuid(viewingInvoice.uuid || "self");
                                  try {
                                    await handlePayInvoice(viewingInvoice, "self");
                                  } finally {
                                    setPayingInvoiceUuid(null);
                                  }
                                }}
                                className="h-[30px] text-xs px-3 font-medium text-white hover:brightness-110 rounded-[6px] transition-all active:scale-[0.98] shadow-sm agent-bg border-none flex items-center gap-1.5"
                              >
                                {payingInvoiceUuid !== null && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                )}
                                {payingInvoiceUuid !== null ? "Processing..." : "Pay Self"}
                              </Button>
                            )}
                          </div>
                        ))}
                    </div>
                  </DialogTitle>
                </DialogHeader>

                <div className="max-h-[70vh] overflow-y-auto p-4 md:p-8 bg-[#F9F9F9]">
                  <div className="flex flex-col items-center">
                    <InvoiceDocument
                      invoice={viewingInvoice}
                      editData={editingInvoiceData || viewingInvoice}
                      isEditing={isEditingInvoice}
                      updateItem={(index, field, value) => {
                        setEditingInvoiceData((prev: any) => {
                          const newItems = [...prev.items];
                          newItems[index][field] = value;
                          newItems[index].amount = (
                            parseFloat(newItems[index].quantity || "0") *
                            parseFloat(newItems[index].unit_price || "0")
                          ).toFixed(2);

                          const subtotal = newItems.reduce(
                            (acc: number, item: any) =>
                              acc + parseFloat(item.amount || "0"),
                            0,
                          );
                          const taxAmount =
                            subtotal * (parseFloat(prev.tax_rate || "0") / 100);
                          const total = subtotal + taxAmount;

                          return {
                            ...prev,
                            items: newItems,
                            subtotal: subtotal.toFixed(2),
                            tax_amount: taxAmount.toFixed(2),
                            total: total.toFixed(2),
                          };
                        });
                      }}
                      addItem={() => {
                        setEditingInvoiceData((prev: any) => ({
                          ...prev,
                          items: [
                            ...prev.items,
                            {
                              description: "",
                              quantity: 1,
                              unit_price: 0,
                              amount: 0,
                            },
                          ],
                        }));
                      }}
                      removeItem={(index) => {
                        setEditingInvoiceData((prev: any) => {
                          const newItems = prev.items.filter(
                            (_: any, i: number) => i !== index,
                          );
                          const subtotal = newItems.reduce(
                            (acc: number, item: any) =>
                              acc + parseFloat(item.amount || "0"),
                            0,
                          );
                          const taxAmount =
                            subtotal * (parseFloat(prev.tax_rate || "0") / 100);
                          const total = subtotal + taxAmount;
                          return {
                            ...prev,
                            items: newItems,
                            subtotal: subtotal.toFixed(2),
                            tax_amount: taxAmount.toFixed(2),
                            total: total.toFixed(2),
                          };
                        });
                      }}
                      updateTaxRate={(val) => {
                        setEditingInvoiceData((prev: any) => {
                          const subtotal = parseFloat(prev.subtotal || "0");
                          const taxAmount =
                            subtotal * (parseFloat(val || "0") / 100);
                          const total = subtotal + taxAmount;
                          return {
                            ...prev,
                            tax_rate: val,
                            tax_amount: taxAmount.toFixed(2),
                            total: total.toFixed(2),
                          };
                        });
                      }}
                      setEditData={setEditingInvoiceData}
                      roleSettings={{
                        pageTabColor: `var(--${userType}-page-tab-color, #4290E9)`,
                        pageBg: `var(--${userType}-page-bg, #FFFFFF)`,
                      }}
                    />
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
        {/* Left: org badge + title */}
        <div className="flex items-center gap-x-1 md:gap-x-4 min-w-0 flex-1">
          {!isListing && (() => {
            const loggedInFirstName =
              currentUser?.first_name || currentUser?.data?.first_name || "";
            const loggedInLastName =
              currentUser?.last_name || currentUser?.data?.last_name || "";
            const loggedInFullName =
              `${loggedInFirstName} ${loggedInLastName}`.trim() ||
              currentUser?.name ||
              currentUser?.data?.name ||
              "";
            const loggedInAvatar =
              currentUser?.avatar_url ||
              currentUser?.data?.avatar_url ||
              "https://github.com/shadcn.png";
            const loggedInInitials =
              `${loggedInFirstName?.[0] || ""}${loggedInLastName?.[0] || ""}`.toUpperCase() ||
              "CN";

            return (
              <div
                className={`flex items-center gap-x-2 ${userType}-bg shrink-0 transition-all duration-300 ${
                  isScrolled ? "px-3 py-1" : "p-3 md:p-4"
                } hidden md:flex`}
                style={{
                  width: isScrolled ? undefined : "200px",
                  minWidth: isScrolled ? "120px" : "160px",
                }}
              >
                <Avatar
                  className={`transition-all duration-300 shrink-0 ${isScrolled ? "h-6 w-6" : "h-8 w-8"}`}
                >
                  <AvatarImage src={loggedInAvatar} />
                  <AvatarFallback>{loggedInInitials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 overflow-hidden">
                  <p
                    className={`font-normal text-white font-alexandria leading-4 truncate transition-all duration-300 ${
                      isScrolled ? "text-[11px]" : "text-[13px]"
                    }`}
                  >
                    {orgName}
                  </p>
                  <p
                    className={`font-normal text-white font-alexandria leading-4 truncate transition-all duration-300 ${
                      isScrolled ? "text-[10px]" : "text-[11px]"
                    }`}
                  >
                    {loggedInFullName}
                  </p>
                </div>
              </div>
            );
          })()}
          <p
            className={`font-[400] truncate ${userType}-text transition-all duration-300 ${
              isScrolled
                ? "text-[10px] md:text-[16px]"
                : "text-[11px] md:text-[22px]"
            } pl-1 md:pl-5`}
          >
            {isListing
              ? `Listings › ${currentListing?.address || ""}`
              : `File Manager › Order #${orderData?.id || ""}`}
          </p>
        </div>
        {/* Right: action buttons */}
        <div className="flex items-center gap-x-1 md:gap-x-2 shrink-0">
          <Button
            onClick={() => handleSave()}
            disabled={isSaving}
            className={`rounded-[6px] border-[1px] ${userType}-border font-[500] ${userType}-text flex gap-[5px] justify-center items-center hover:text-[#fff] hover-${userType}-bg ${userType}-button transition-all duration-300 h-[28px] w-[80px] text-[10px] px-1 md:h-[35px] md:w-[130px] md:text-[14px] md:px-4`}
            style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-1 h-3 w-3 md:h-4 md:w-4 animate-spin" />
                <span className="hidden sm:inline">Saving...</span>
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
          {userType !== "vendor" && (
            <Button
              onClick={async () => {
                await refreshInvoices();
                setShowInvoicesModal(true);
              }}
              className={`rounded-[6px] border-[1px] ${userType}-border font-[400] ${userType}-text flex gap-[5px] justify-center items-center hover:text-[#fff] hover-${userType}-bg ${userType}-button transition-all duration-300 h-[28px] w-[60px] text-[10px] px-1 md:h-[35px] md:w-[110px] md:text-[14px] md:px-4`}
              style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
            >
              Invoice
            </Button>
          )}
        </div>
        {/* Invoice Payment Dialog */}
      </div>
      <div
        className={`w-full h-[160px] ${userType}-bg flex flex-col md:flex-row justify-between items-start py-[32px] px-[25px] relative overflow-hidden`}
        style={{
          backgroundImage: `url('${(() => {
            const featured =
              filesData?.files.find((f) => f.is_featured) ||
              filesData?.files[0];
            if (!featured) return "";
            return (
              featured.variant_urls?.landing ||
              featured.variant_urls?.popup ||
              featured.url ||
              (featured.file_path
                ? featured.file_path.startsWith("http")
                  ? featured.file_path
                  : `${API_URL}/${featured.file_path}`
                : "")
            );
          })()}')`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        {/* Dark overlay to ensure text is readable */}
        <div className="absolute inset-0 bg-black/40 z-0"></div>

        <div className="relative z-10 w-full flex flex-col md:flex-row justify-between items-start md:items-center">
          <div>
            <p className="text-[14px] md:text-[20px] font-[500] text-white">
              {isListing
                ? currentListing?.address &&
                  currentListing?.province &&
                  currentListing?.postal_code &&
                  currentListing?.country
                  ? `${currentListing?.address}, ${currentListing?.province}, ${currentListing?.postal_code}, ${currentListing?.country}`
                  : `Create Your Property Listing`
                : orderData?.property?.address &&
                    orderData?.property?.province &&
                    orderData?.property?.postal_code &&
                    orderData?.property?.country
                  ? `${orderData?.property?.address}, ${orderData?.property?.province}, ${orderData?.property?.postal_code}, ${orderData?.property?.country}`
                  : orderData?.property?.address || "Property Details"}
            </p>
          </div>
          <div className="mt-4 md:mt-0">
            <p className="text-[12px] md:text-[16px] font-[500] text-white">
              {orgName}
            </p>
          </div>
        </div>
      </div>
      {isListing && (
        <div
          className={`w-full font-alexandria px-0 sticky z-40 flex items-center border-b border-[#BBBBBB] transition-all duration-300 ${
            isScrolled ? "top-[55px] h-[40px]" : "top-[80px] h-[60px]"
          }`}
          style={{
            backgroundColor: `color-mix(in srgb, var(--${userType}-page-bg, #E4E4E4), black 5%)`,
          }}
        >
          <div className="flex items-center justify-center w-full overflow-x-auto whitespace-nowrap scrollbar-none px-2 md:px-4">
            <div className="flex items-center justify-center gap-x-2 md:gap-x-6 shrink-0 w-full md:w-auto">
              <div
                className={`cursor-pointer flex items-center uppercase justify-center font-medium text-[9px] md:text-[11px] border px-2 text-center rounded-[4px] transition-all duration-200 flex-1 md:flex-none md:min-w-[95px] ${
                  isScrolled
                    ? "h-[26px] w-full md:w-[120px]"
                    : "h-[30px] w-full md:w-[150px]"
                } ${
                  true
                    ? `${userType}-bg text-white font-[700] ${userType}-border`
                    : `text-[#666666] font-[700]`
                }`}
                style={{
                  backgroundColor: true ? undefined : "#FFFFFF",
                }}
              >
                Media
              </div>
              {userType !== "vendor" && (
                <SafeLink
                  href={`/dashboard/listings/create/${currentListing?.uuid}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleTabChange(undefined, () =>
                      router.push(
                        `/dashboard/listings/create/${currentListing?.uuid}`,
                      ),
                    );
                  }}
                  className={`cursor-pointer flex items-center uppercase justify-center font-medium text-[9px] md:text-[11px] border px-2 text-center rounded-[4px] transition-all duration-200 flex-1 md:flex-none md:min-w-[95px] ${
                    isScrolled
                      ? "h-[26px] w-full md:w-[120px]"
                      : "h-[30px] w-full md:w-[150px]"
                  } ${
                    false
                      ? `${userType}-bg text-white font-[700] ${userType}-border`
                      : `text-[#666666] font-[700]`
                  }`}
                  style={{
                    backgroundColor: true
                      ? `var(--${userType}-page-bg, #FFFFFF)`
                      : "#FFFFFF",
                  }}
                >
                  Property details
                </SafeLink>
              )}
              <SafeLink
                href={`/dashboard/orders/${orderId}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleTabChange(undefined, () =>
                    router.push(`/dashboard/orders/${orderId}`),
                  );
                }}
                className={`cursor-pointer flex items-center uppercase justify-center font-medium text-[9px] md:text-[11px] border px-2 text-center rounded-[4px] transition-all duration-200 flex-1 md:flex-none md:min-w-[95px] ${
                  isScrolled
                    ? "h-[26px] w-full md:w-[120px]"
                    : "h-[30px] w-full md:w-[150px]"
                } ${
                  false
                    ? `${userType}-bg text-white font-[700] ${userType}-border`
                    : `text-[#666666] font-[700]`
                }`}
                style={{
                  backgroundColor: true
                    ? `var(--${userType}-page-bg, #FFFFFF)`
                    : "#FFFFFF",
                }}
              >
                Order details
              </SafeLink>
              {currentOrderStatus && (
                <div className="flex items-center gap-1.5 ml-1 shrink-0">
                  <span className="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase hidden sm:inline">
                    Status:
                  </span>
                  {userType === "admin" ? (
                    <div className="flex items-center gap-1">
                      <select
                        value={currentOrderStatus}
                        disabled={isUpdatingStatus}
                        onChange={(e) =>
                          handleUpdateOrderStatus(e.target.value)
                        }
                        className={`text-[9px] md:text-[10px] font-bold rounded px-2 py-1 border cursor-pointer transition-colors shadow-sm outline-none ${
                          currentOrderStatus === "Completed"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : currentOrderStatus === "Processing"
                              ? "bg-blue-600 text-white border-blue-600"
                              : currentOrderStatus === "In Progress"
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : currentOrderStatus === "Pending"
                                  ? "bg-amber-500 text-white border-amber-500"
                                  : currentOrderStatus === "Cancelled"
                                    ? "bg-rose-500 text-white border-rose-500"
                                    : "bg-gray-500 text-white border-gray-500"
                        } ${isUpdatingStatus ? "opacity-70 cursor-not-allowed" : ""}`}
                      >
                        <option
                          value="Processing"
                          className="bg-white text-gray-800"
                        >
                          Processing
                        </option>
                        <option
                          value="In Progress"
                          className="bg-white text-gray-800"
                        >
                          In Progress
                        </option>
                        <option
                          value="Pending"
                          className="bg-white text-gray-800"
                        >
                          Pending
                        </option>
                        <option
                          value="Completed"
                          className="bg-white text-gray-800"
                        >
                          Completed
                        </option>
                        <option
                          value="On Hold"
                          className="bg-white text-gray-800"
                        >
                          On Hold
                        </option>
                        <option
                          value="Cancelled"
                          className="bg-white text-gray-800"
                        >
                          Cancelled
                        </option>
                      </select>
                      {isUpdatingStatus && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-500" />
                      )}
                    </div>
                  ) : (
                    <span
                      className={`text-[9px] md:text-[10px] font-bold rounded px-2 py-1 text-white ${
                        currentOrderStatus === "Completed"
                          ? "bg-emerald-600"
                          : currentOrderStatus === "Processing"
                            ? "bg-blue-600"
                            : currentOrderStatus === "In Progress"
                              ? "bg-indigo-600"
                              : currentOrderStatus === "Pending"
                                ? "bg-amber-500"
                                : currentOrderStatus === "Cancelled"
                                  ? "bg-rose-500"
                                  : "bg-gray-500"
                      }`}
                    >
                      {currentOrderStatus}
                    </span>
                  )}
                </div>
              )}
              {userType === "admin" && (
                <div className="flex items-center gap-1.5 ml-2 pl-2 border-l border-gray-300 shrink-0">
                  <span className="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase hidden lg:inline">
                    Pre-Payment Release:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleReleaseMedia(
                        !orderData?.release_media_before_payment,
                      )
                    }
                    disabled={isReleaseMediaLoading}
                    title={
                      orderData?.release_media_before_payment
                        ? "Click to revoke pre-payment media release"
                        : "Click to release media to agent before payment"
                    }
                    className={`text-[9px] md:text-[10px] font-bold rounded px-2 py-1 transition-all shadow-sm flex items-center gap-1 border cursor-pointer ${
                      orderData?.release_media_before_payment
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                        : "bg-white hover:bg-gray-50 text-gray-700 border-gray-300"
                    } ${isReleaseMediaLoading ? "opacity-70 cursor-not-allowed" : ""}`}
                  >
                    {isReleaseMediaLoading && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>
                      {orderData?.release_media_before_payment
                        ? "Media Released"
                        : "Release Media"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {orderData?.order_status === "Cancelled" ? (
        <div className="w-full flex items-center justify-center py-20 font-alexandria px-4">
          <div className="flex flex-col items-center justify-center p-8 border border-gray-200 bg-gray-50 rounded-lg max-w-md text-center shadow-sm">
            <span className="text-[40px] mb-4 opacity-70">🚫</span>
            <h2 className="text-[20px] font-bold text-gray-800 mb-2">
              Order Cancelled
            </h2>
            <p className="text-[14px] text-gray-600">
              The file manager is unavailable because this order has been
              cancelled. No media can be managed for cancelled orders.
            </p>
          </div>
        </div>
      ) : coAgentTransferSummary?.all_transferred ? (
        <div className="w-full flex items-center justify-center py-20 font-alexandria px-4">
          <div className="flex flex-col items-center justify-center p-8 border border-indigo-200 bg-indigo-50/70 rounded-lg max-w-md text-center shadow-sm">
            <span className="text-[36px] mb-4">⇄</span>
            <h2 className="text-[20px] font-bold text-indigo-950 mb-2">
              Invoices &amp; Services Transferred
            </h2>
            <p className="text-[14px] text-indigo-900/80">
              All of your invoices and services for this order have been
              transferred to the main agent.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div
            className={`w-full font-alexandria px-0 flex items-center border-b border-[#BBBBBB] transition-all duration-300 sticky z-30 ${
              isScrolled
                ? `${isListing ? "top-[95px] h-[50px] shadow-sm" : "top-[55px] h-[50px] shadow-sm"}`
                : `${isListing ? "top-[140px] h-[90px]" : "top-[80px] h-[90px]"}`
            }`}
            style={{
              backgroundColor: `color-mix(in srgb, var(--${userType}-page-bg, #E4E4E4), black 5%)`,
            }}
          >
            {!isListing && (
              <div className="px-[26px]">
                <div
                  className={`min-h-[32px] w-[115px] flex items-center cursor-pointer rounded-[24px] ${userType}-bg transition-all duration-300 ${
                    isScrolled ? "scale-90" : "scale-100"
                  }`}
                  onClick={handleBackNavigation}
                >
                  <div className="flex items-center px-[14px] py-[4px] gap-x-[10px]">
                    <BackArrow />
                    <p className="text-[16px] font-semibold text-white font-alexandria">
                      BACK
                    </p>
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center justify-start md:justify-center w-full overflow-x-auto whitespace-nowrap scrollbar-none py-2 px-2 md:px-4">
              <div className="flex items-center gap-x-2 md:gap-x-6 shrink-0 w-max mx-auto md:w-auto">
                {userType !== "vendor" && (
                  <div
                    key="download"
                    onClick={() => handleTabChange("download")}
                    className={`cursor-pointer flex items-center justify-center font-medium text-[8px] md:text-[9px] w-[75px] md:w-[95px] shrink-0 border px-1 text-center rounded-[4px] transition-all duration-300 break-words whitespace-normal overflow-hidden ${
                      isScrolled
                        ? "h-[32px] md:h-[36px]"
                        : "h-[45px] md:h-[60px]"
                    } ${
                      activeTab === "download"
                        ? `bg-[#DC9600] text-white border-[#DC9600]`
                        : `text-[#DC9600] border-[#DC9600] hover:!bg-[#DC9600] hover:!text-white`
                    }`}
                    style={{
                      backgroundColor:
                        activeTab === "download"
                          ? undefined
                          : `var(--${userType}-page-bg, #F2F2F2)`,
                    }}
                  >
                    Download
                  </div>
                )}
                {/* Render one tab per unique service uuid */}
                {Array.from(groupedServices.entries()).map(
                  ([serviceUuid, group]) => {
                    const isActive = serviceUuid === activeTab;
                    const isGroupCancelled = group.every(
                      (s: any) =>
                        s.status === "cancelled" ||
                        s.service?.status === "cancelled",
                    );
                    return (
                      <div
                        key={serviceUuid}
                        onClick={() => handleTabChange(serviceUuid)}
                        className={`cursor-pointer flex flex-col items-center justify-center font-medium text-[8px] md:text-[9px] w-[75px] md:w-[95px] shrink-0 border px-1 text-center rounded-[4px] transition-all duration-300 break-words whitespace-normal overflow-hidden ${
                          isScrolled
                            ? "h-[32px] md:h-[36px]"
                            : "h-[45px] md:h-[60px]"
                        } ${
                          isGroupCancelled
                            ? isActive
                              ? "bg-red-600 text-white border-red-700"
                              : "text-red-700 border-red-300 bg-red-50 hover:bg-red-100"
                            : isActive
                              ? `${userType}-bg text-white ${userType}-border`
                              : `${userType}-text ${userType}-border hover-${userType}-bg hover:!text-white`
                        }`}
                        style={{
                          backgroundColor: isActive
                            ? isGroupCancelled
                              ? "#DC2626"
                              : undefined
                            : isGroupCancelled
                              ? "#FEF2F2"
                              : `var(--${userType}-page-bg, #F2F2F2)`,
                        }}
                      >
                        <span className={isGroupCancelled ? "line-through" : ""}>
                          {group[0].service.name}
                        </span>
                        {isGroupCancelled && (
                          <span className="text-[6.5px] md:text-[7.5px] font-bold bg-red-600 text-white px-1 py-0.2 rounded mt-0.5 uppercase tracking-tight">
                            Cancelled
                          </span>
                        )}
                      </div>
                    );
                  },
                )}

                {(userType !== "vendor" || vendorHasFloorPlan) && (
                  <div
                    key="tour"
                    onClick={() => handleTabChange("tour")}
                    className={`cursor-pointer flex items-center justify-center font-medium text-[8px] md:text-[9px] w-[75px] md:w-[95px] shrink-0 border px-1 text-center rounded-[4px] transition-all duration-300 break-words whitespace-normal overflow-hidden ${
                      isScrolled ? "h-[32px] md:h-[36px]" : "h-[45px] md:h-[60px]"
                    } ${
                      activeTab === "tour"
                        ? `${userType}-bg text-white ${userType}-border`
                        : `${userType}-text ${userType}-border hover-${userType}-bg hover:!text-white`
                    }`}
                    style={{
                      backgroundColor:
                        activeTab === "tour"
                          ? undefined
                          : `var(--${userType}-page-bg, #F2F2F2)`,
                    }}
                  >
                    Tour
                  </div>
                )}
                {userType !== "vendor" &&
                  (() => {
                    const featureSheetBookings = (
                      orderData?.services || []
                    ).filter((os: any) => {
                      const fullService =
                        servicesData?.find(
                          (s) =>
                            (s.uuid && s.uuid === os.service?.uuid) ||
                            (s.id != null && s.id === os.service?.id) ||
                            (s.id != null && s.id === os.service_id),
                        ) || os.service;
                      const catName = (
                        (fullService as any)?.category?.name ||
                        (os.service as any)?.category?.name ||
                        ""
                      ).toLowerCase();
                      const serviceType = (
                        (fullService as any)?.type ||
                        (os.service as any)?.type ||
                        ""
                      ).toLowerCase();
                      const sName = (
                        fullService?.name ||
                        os.service?.name ||
                        ""
                      ).toLowerCase();

                      return (
                        catName === "print" ||
                        catName === "feature_sheets" ||
                        catName === "feature sheets" ||
                        sName === "feature sheets" ||
                        sName === "print" ||
                        serviceType === "flyer" ||
                        serviceType === "tabloid"
                      );
                    });
                    const isBooked = featureSheetBookings.length > 0;

                    return (
                      <div
                        key="CreateFeatureSheet"
                        onClick={() => handleTabChange("CreateFeatureSheet")}
                        className={`cursor-pointer flex items-center justify-center font-medium text-[8px] md:text-[9px] w-[75px] md:w-[95px] shrink-0 border px-1 text-center rounded-[4px] transition-all duration-300 break-words whitespace-normal overflow-hidden ${
                          isScrolled
                            ? "h-[32px] md:h-[36px]"
                            : "h-[45px] md:h-[60px]"
                        } ${
                          activeTab === "CreateFeatureSheet"
                            ? `${userType}-bg text-white ${userType}-border`
                            : `${userType}-text ${userType}-border hover-${userType}-bg hover:!text-white`
                        }`}
                        style={{
                          backgroundColor:
                            activeTab === "CreateFeatureSheet"
                              ? undefined
                              : `var(--${userType}-page-bg, #F2F2F2)`,
                        }}
                      >
                        {isBooked ? "Feature Sheets" : "Create Feature Sheet"}
                      </div>
                    );
                  })()}
              </div>
            </div>
            {/* {userType !== 'vendor' && (
          <div className="flex items-center gap-x-4 pr-6">
            <Button
              onClick={() => {
                setIsHiddenMediaModalOpen(true);
                setIncludeHidden(true); // Ensure hidden files are fetched when opening the modal
              }}
              className={`rounded-[6px] border-[1px] transition-all duration-200 text-[12px] md:text-[14px] font-[500] flex items-center gap-2 ${userType}-border ${userType}-text hover:text-white hover-${userType}-bg ${userType}-button ${isScrolled ? "h-[28px] px-2 text-[10px]" : "h-[40px] px-4"
                }`}
              style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
            >
              Show Hidden Media
            </Button>
          </div>
        )} */}
          </div>

          {/* Sub-tabs for duplicate service bookings */}
          {activeServiceGroup && activeServiceGroup.length > 1 && (
            <div
              className={`w-full flex flex-col gap-0 border-b border-[#BBBBBB] transition-all duration-300 sticky z-20 ${
                isScrolled
                  ? `${isListing ? "top-[145px] h-[36px] shadow-sm" : "top-[105px] h-[36px] shadow-sm"}`
                  : `${isListing ? "top-[230px] h-[45px]" : "top-[170px] h-[45px]"}`
              }`}
              style={{
                backgroundColor: `color-mix(in srgb, var(--${userType}-page-bg, #E4E4E4), white 40%)`,
              }}
            >
              <div
                className={`flex items-stretch transition-all duration-300 ${isScrolled ? "h-[36px]" : "h-[45px]"}`}
              >
                {activeServiceGroup.map((booking, idx) => {
                  const isSubActive = idx === activeServiceIndex;
                  const bookingDate = new Date(
                    booking.created_at,
                  ).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  const isRefunded =
                    booking.payment_status === "REFUNDED" ||
                    orderData?.payment_status === "REFUNDED";
                  const isPaid =
                    orderData?.payment_status === "PAID" ||
                    booking.payment_status === "PAID";
                  const svcType = String(
                    (booking.service as any)?.type || "",
                  ).toLowerCase();
                  const svcCat = String(
                    (booking.service as any)?.category?.name || "",
                  ).toLowerCase();
                  const svcName = String(
                    booking.service?.name || "",
                  ).toLowerCase();
                  const hasAttachedFeatureSheet = Boolean(
                    (booking as any).feature_sheet_id ||
                      (booking as any).feature_sheet_uuid ||
                      (booking as any).feature_sheet ||
                      (booking as any).featureSheet,
                  );
                  const isDIYFeatureSheetService =
                    svcType === "flyer" ||
                    svcType === "tabloid" ||
                    svcCat === "feature sheets" ||
                    svcCat === "feature_sheets" ||
                    svcName === "feature sheets";
                  const isDIYFeatureSheetBooking =
                    isDIYFeatureSheetService && hasAttachedFeatureSheet;
                  const isBookingInProgress =
                    userType === "agent" &&
                    (isDIYFeatureSheetService
                      ? !hasAttachedFeatureSheet
                      : !booking.is_completed);

                  return (
                    <div
                      key={booking.uuid}
                      onClick={() => setActiveServiceIndex(idx)}
                      className={`flex-1 cursor-pointer border-r border-[#BBBBBB] last:border-r-0 transition-all duration-200 flex items-center justify-between px-6 ${
                        isSubActive
                          ? `${userType}-bg shadow-inner`
                          : "bg-white/50 hover:bg-white/80"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`text-[13px] font-bold tracking-tight ${
                            isSubActive ? "text-white" : `${userType}-text`
                          }`}
                        >
                          Booking #{idx + 1}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            isSubActive ? "text-white/80" : "text-[#7D7D7D]"
                          }`}
                        >
                          {bookingDate}
                        </span>
                      </div>

                      {/* Status Badge */}
                      <div className="flex items-center gap-2">
                        {booking.status === "cancelled" ? (
                          (() => {
                            const { cancelFeeInvoice, serviceOwnInvoice, isFeePaid } =
                              findBookingInvoices(booking);

                            return (
                              <>
                                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-red-600 text-white uppercase tracking-wider">
                                  CANCELLED
                                </span>
                                {serviceOwnInvoice && (
                                  <button
                                    disabled={openingInvoiceKey !== null}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openSpecificInvoice(
                                        serviceOwnInvoice,
                                        `sub-service-${booking.uuid}`,
                                      );
                                    }}
                                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border-2 ${userType}-border ${userType}-text bg-white hover-${userType}-bg hover:!text-white transition-all flex items-center gap-1 disabled:opacity-60`}
                                  >
                                    {openingInvoiceKey === `sub-service-${booking.uuid}` && (
                                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                    )}
                                    {openingInvoiceKey === `sub-service-${booking.uuid}`
                                      ? "Loading..."
                                      : "View Invoice"}
                                  </button>
                                )}
                                {cancelFeeInvoice && (
                                  <button
                                    disabled={openingInvoiceKey !== null}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openSpecificInvoice(
                                        cancelFeeInvoice,
                                        `sub-fee-${booking.uuid}`,
                                      );
                                    }}
                                    className={
                                      isFeePaid
                                        ? `text-[10px] font-bold px-2.5 py-0.5 rounded-full border-2 ${userType}-border ${userType}-text bg-white hover-${userType}-bg hover:!text-white transition-all flex items-center gap-1 disabled:opacity-60`
                                        : "text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#DC9600] text-white hover:bg-[#b87d00] transition-colors flex items-center gap-1 disabled:opacity-60"
                                    }
                                  >
                                    {openingInvoiceKey === `sub-fee-${booking.uuid}` && (
                                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                    )}
                                    {openingInvoiceKey === `sub-fee-${booking.uuid}`
                                      ? "Loading..."
                                      : isFeePaid
                                        ? "View Cancellation Fee"
                                        : "Pay Cancellation Fee"}
                                  </button>
                                )}
                              </>
                            );
                          })()
                        ) : userType !== "vendor" ? (
                          isRefunded ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenInvoice(booking.service?.name);
                              }}
                              className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#D0021B] text-white hover:bg-[#b00217] transition-colors"
                            >
                              REFUNDED
                            </button>
                          ) : isPaid ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenInvoice(booking.service?.name);
                              }}
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border-2 ${userType}-border ${userType}-text bg-white hover-${userType}-bg hover:!text-white transition-all`}
                            >
                              View
                            </button>
                          ) : isBookingInProgress ? (
                            <button
                              disabled
                              className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#9E9E9E] text-white opacity-80 cursor-not-allowed"
                              title="Service is currently in progress."
                            >
                              IN PROGRESS
                            </button>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isDIYFeatureSheetBooking) {
                                  const serviceFiles = (filesData?.files || []).filter(
                                    (f: any) =>
                                      !f.is_hidden &&
                                      (f.is_admin_approved === true || f.is_complimentary === true) &&
                                      (f.service_id === booking.service_id ||
                                        f.service?.id === booking.service_id ||
                                        (booking.service?.uuid && f.service?.uuid === booking.service.uuid)),
                                  );
                                  const hasServiceFiles = serviceFiles.length > 0;
                                  const hasSelectedMedia = serviceFiles.some((f: any) =>
                                    Boolean(f.is_agent_approved || f.is_complimentary),
                                  );
                                  if (userType === "agent" && hasServiceFiles && !hasSelectedMedia) {
                                    setSelectMediaTarget({
                                      serviceUuid: booking.service?.uuid,
                                      serviceName: booking.service?.name,
                                    });
                                    return;
                                  }
                                }
                                handleOpenInvoice(booking.service?.name, booking.uuid);
                              }}
                              className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#DC9600] text-white hover:bg-[#b87d00] transition-colors"
                            >
                              {userType === "agent"
                                ? isDIYFeatureSheetBooking ||
                                  (filesData?.files || []).some(
                                    (f: any) =>
                                      !f.is_hidden &&
                                      (f.is_admin_approved === true || f.is_complimentary === true) &&
                                      (f.service_id === booking.service_id ||
                                        f.service?.id === booking.service_id ||
                                        (booking.service?.uuid && f.service?.uuid === booking.service.uuid)) &&
                                      Boolean(f.is_agent_approved || f.is_complimentary),
                                  )
                                  ? "AWAITING PAYMENT"
                                  : "PAY TO DOWNLOAD"
                                : "UNPAID"}
                            </button>
                          )
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Admin Approval Widget */}
          {userType === "admin" &&
            reviewFilesEnabled &&
            activeService &&
            (() => {
              const unapprovedFiles =
                filesData?.files?.filter(
                  (f) =>
                    f.service?.uuid === activeService.uuid &&
                    !f.is_admin_approved,
                ) || [];
              if (unapprovedFiles.length === 0) return null;

              return (
                <div className="mx-[25px] my-4 p-4 border border-amber-200 bg-amber-50 rounded-[8px] flex flex-col md:flex-row justify-between items-center gap-4 font-alexandria shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="text-[20px]">⚠️</span>
                    <div>
                      <p className="text-[14px] font-bold text-amber-800">
                        Admin Approval Required
                      </p>
                      <p className="text-[12px] text-amber-700">
                        This vendor requires your approval.{" "}
                        {unapprovedFiles.length} file(s) are currently locked
                        and hidden from the client/agent. Check the box on the
                        thumbnail for specific files to approve them.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                    {approvalSelectedUuids.size > 0 && (
                      <Button
                        onClick={async () => {
                          if (approvalSelectedUuids.size === 0) return;

                          const filesToApprove =
                            filesData?.files?.filter(
                              (f) =>
                                approvalSelectedUuids.has(f.uuid) &&
                                !f.is_admin_approved,
                            ) || [];
                          if (filesToApprove.length === 0) return;

                          const approvedFiles = filesToApprove.map((f) => ({
                            ...f,
                            is_admin_approved: true,
                          }));

                          setFilesData((prev) => {
                            if (!prev) return prev;
                            return {
                              ...prev,
                              files: prev.files.map((f) => {
                                if (
                                  approvalSelectedUuids.has(f.uuid) &&
                                  !f.is_admin_approved
                                ) {
                                  return { ...f, is_admin_approved: true };
                                }
                                return f;
                              }),
                            };
                          });

                          setChangedFileUuids((prevSet) => {
                            const newSet = new Set(prevSet);
                            filesToApprove.forEach((f) => newSet.add(f.uuid));
                            return newSet;
                          });

                          setApprovalSelectedUuids(new Set());
                          await handleSave(approvedFiles);
                          toast.success(
                            `${filesToApprove.length} file(s) approved and released successfully!`,
                          );
                        }}
                        className="bg-[#6BAE41] hover:bg-[#5fa43a] text-white font-[500] h-[36px] px-6 rounded-[6px] transition-colors"
                      >
                        Approve Selected Media ({approvalSelectedUuids.size})
                      </Button>
                    )}
                    <Button
                      onClick={async () => {
                        const filesToApprove =
                          filesData?.files?.filter(
                            (f) =>
                              f.service?.uuid === activeService.uuid &&
                              !f.is_admin_approved,
                          ) || [];
                        if (filesToApprove.length === 0) return;

                        const approvedFiles = filesToApprove.map((f) => ({
                          ...f,
                          is_admin_approved: true,
                        }));

                        setFilesData((prev) => {
                          if (!prev) return prev;
                          return {
                            ...prev,
                            files: prev.files.map((f) => {
                              if (
                                f.service?.uuid === activeService.uuid &&
                                !f.is_admin_approved
                              ) {
                                return { ...f, is_admin_approved: true };
                              }
                              return f;
                            }),
                          };
                        });

                        setChangedFileUuids((prevSet) => {
                          const newSet = new Set(prevSet);
                          filesToApprove.forEach((f) => newSet.add(f.uuid));
                          return newSet;
                        });

                        setApprovalSelectedUuids(new Set());
                        await handleSave(approvedFiles);
                        toast.success(
                          "All files approved and released successfully!",
                        );
                      }}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-[500] h-[36px] px-6 rounded-[6px] transition-colors"
                    >
                      Approve All Media
                    </Button>
                  </div>
                </div>
              );
            })()}

          {/* Vendor Pending Approval Notice */}
          {userType === "vendor" &&
            reviewFilesEnabled &&
            (() => {
              const pendingFiles =
                filesData?.files?.filter(
                  (f) =>
                    !f.is_admin_approved &&
                    !f.is_deleted &&
                    (activeService
                      ? f.service?.uuid === activeService.uuid
                      : true),
                ) || [];
              if (pendingFiles.length === 0) return null;

              return (
                <div className="mx-[25px] my-4 p-4 border border-blue-200 bg-blue-50 rounded-[8px] flex items-start gap-3 font-alexandria shadow-sm">
                  <span className="text-[20px] shrink-0 mt-0.5">🕐</span>
                  <div>
                    <p className="text-[14px] font-bold text-blue-800">
                      Uploads Pending Admin Approval
                    </p>
                    <p className="text-[12px] text-blue-700 mt-0.5">
                      Your uploads are undergoing Admin Approval. Once approved
                      by the administrator, they will be released to the booking
                      agent.
                    </p>
                  </div>
                </div>
              );
            })()}

          <div className="pb-24 md:pb-0">
            {activeServiceGroup &&
              (activeServiceGroup[activeServiceIndex]?.status === "cancelled" ||
                (activeServiceGroup[activeServiceIndex]?.service as any)?.status ===
                  "cancelled") &&
              (() => {
                const activeBooking = activeServiceGroup[activeServiceIndex];
                const { cancelFeeInvoice, serviceOwnInvoice, isFeePaid } =
                  findBookingInvoices(activeBooking);

                return (
                  <div className="w-full bg-red-50 border border-red-200 rounded-lg p-4 mb-4 flex flex-wrap items-center justify-between gap-3 font-alexandria shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center shrink-0 text-red-600 font-bold text-sm">
                        !
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold bg-red-600 text-white px-2 py-0.5 rounded uppercase tracking-wider">
                            Cancelled Service
                          </span>
                          <span className="text-sm font-semibold text-red-900">
                            {activeBooking?.service?.name || "This Service"}
                          </span>
                        </div>
                        <p className="text-xs text-red-700 mt-0.5">
                          {userType === "vendor"
                            ? "This service booking has been cancelled. Uploading and modifying files is disabled."
                            : userType === "agent"
                              ? "This service booking was cancelled. Media access is restricted."
                              : "This service booking was cancelled. Media access is restricted for the agent."}
                        </p>
                      </div>
                    </div>

                    {userType !== "vendor" &&
                      (serviceOwnInvoice || cancelFeeInvoice) && (
                        <div className="flex items-center gap-2 ml-auto">
                          {serviceOwnInvoice && (
                            <button
                              disabled={openingInvoiceKey !== null}
                              onClick={() =>
                                openSpecificInvoice(
                                  serviceOwnInvoice,
                                  `banner-service-${activeBooking?.uuid}`,
                                )
                              }
                              className={`h-[34px] px-4 text-xs font-semibold rounded-[6px] border ${userType}-border ${userType}-text bg-white hover-${userType}-bg hover:!text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60`}
                            >
                              {openingInvoiceKey ===
                                `banner-service-${activeBooking?.uuid}` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {openingInvoiceKey ===
                              `banner-service-${activeBooking?.uuid}`
                                ? "Loading..."
                                : "View Invoice"}
                            </button>
                          )}
                          {cancelFeeInvoice && (
                            <button
                              disabled={openingInvoiceKey !== null}
                              onClick={() =>
                                openSpecificInvoice(
                                  cancelFeeInvoice,
                                  `banner-fee-${activeBooking?.uuid}`,
                                )
                              }
                              className={
                                isFeePaid
                                  ? `h-[34px] px-4 text-xs font-semibold rounded-[6px] border ${userType}-border ${userType}-text bg-white hover-${userType}-bg hover:!text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60`
                                  : "h-[34px] px-4 text-xs font-semibold rounded-[6px] bg-[#DC9600] text-white hover:bg-[#b87d00] transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
                              }
                            >
                              {openingInvoiceKey ===
                                `banner-fee-${activeBooking?.uuid}` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              {openingInvoiceKey ===
                              `banner-fee-${activeBooking?.uuid}`
                                ? "Loading..."
                                : isFeePaid
                                  ? "View Cancellation Fee"
                                  : "Pay Cancellation Fee"}
                            </button>
                          )}
                        </div>
                      )}
                  </div>
                );
              })()}
            {renderContent()}
          </div>
        </>
      )}

      <HiddenMediaModal
        open={isHiddenMediaModalOpen}
        onClose={() => setIsHiddenMediaModalOpen(false)}
        currentService={activeService}
        mediaDateBoundary={mediaDateBoundary}
        isFetching={isHiddenMediaFetching}
      />

      <PackageLimitWarningModal
        open={pkgWarningConfig.open}
        onOpenChange={(open) =>
          setPkgWarningConfig((prev) => ({ ...prev, open }))
        }
        type={pkgWarningConfig.type}
        selectedCount={pkgWarningConfig.selectedCount}
        packageLimit={pkgWarningConfig.packageLimit}
        mediaLabel={pkgWarningConfig.mediaLabel}
        currentOption={pkgWarningConfig.currentOption}
        onConfirmProceed={() => {
          executeNavigation(
            pkgWarningConfig.targetTab,
            pkgWarningConfig.onProceedCallback,
          );
        }}
        onUpgradePackage={() => {
          setOpenUpgradeFromWarning(true);
        }}
      />

      <SelectMediaRequiredModal
        open={Boolean(selectMediaTarget)}
        onOpenChange={(open) => !open && setSelectMediaTarget(null)}
        serviceName={selectMediaTarget?.serviceName}
        actionLabel={
          selectMediaTarget?.serviceName
            ? `Go to ${selectMediaTarget.serviceName}`
            : "Start Selecting"
        }
        onStartSelecting={() => {
          if (selectMediaTarget?.serviceUuid) {
            handleTabChange(selectMediaTarget.serviceUuid);
          }
          setSelectMediaTarget(null);
        }}
      />

      {pkgWarningConfig.currentService && (

        <UpgradeServicePopup
          open={openUpgradeFromWarning}
          setOpen={setOpenUpgradeFromWarning}
          currentService={pkgWarningConfig.currentService}
          currentOption={pkgWarningConfig.currentOption}
          orderData={orderData}
          currentBookedService={pkgWarningConfig.currentBookedService}
          onSuccess={handleRefreshAll}
        />
      )}

      {userType === "admin" && (
        <>
          <ReleaseMediaConfirmDialog
            open={showReleaseMediaConfirm}
            onOpenChange={setShowReleaseMediaConfirm}
            orderData={orderData}
            isLoading={isReleaseMediaLoading}
            onConfirm={() => executeReleaseMedia(true)}
          />

          <RevokeMediaReleaseConfirmDialog
            open={showRevokeMediaConfirm}
            onOpenChange={setShowRevokeMediaConfirm}
            orderData={orderData}
            isLoading={isReleaseMediaLoading}
            onConfirm={() => executeReleaseMedia(false)}
          />

          <MediaReleaseNoticeModal
            open={showReleaseSuccessModal}
            onOpenChange={setShowReleaseSuccessModal}
            orderId={orderData?.id}
            onRefresh={handleRefreshFiles}
            isRefreshing={isManualRefreshing}
          />
        </>
      )}

      {deleteInvoiceModal.open && deleteInvoiceModal.invoice && (
        <DeleteInvoiceModal
          isOpen={deleteInvoiceModal.open}
          onClose={() => setDeleteInvoiceModal({ open: false, invoice: null })}
          invoice={deleteInvoiceModal.invoice}
          onSuccess={async () => {
            setViewingInvoice(null);
            await refreshInvoices();
          }}
        />
      )}

      <SendToClientModal
        open={isSendToClientOpen}
        onOpenChange={setIsSendToClientOpen}
        orderData={orderData}
        currentService={sendToClientService ?? activeService}
        currentBookedService={activeServiceGroup?.[activeServiceIndex]}
        filesData={filesData}
        onApproveAllMedia={async () => {
          await handleApproveAllMediaForService(
            sendToClientService ?? activeService,
          );
        }}
        onSuccess={handleSendToClientSuccess}
        onAddSquareFootage={() => setIsSqFtModalOpen(true)}
      />

      <HouseSheetModal
        open={isSqFtModalOpen}
        setOpen={setIsSqFtModalOpen}
        uuid={orderData?.uuid}
        setArea={(areas) =>
          setOrderData((prev: any) => (prev ? { ...prev, areas } : prev))
        }
        onSuccess={async (updatedOrder) => {
          if (updatedOrder) {
            setOrderData(updatedOrder);
          }
          await handleRefreshAll();
        }}
      />
    </div>
  );
};

export default FileManager;

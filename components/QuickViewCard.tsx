import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  MapPin,
  Mail,
  Phone,
  Smartphone,
  X,
  File,
  Calendar,
  Clock,
  CheckCircle,
  FolderOpen,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import React, { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import NotificationDialog from "./NotificationDialog";
import Link from "next/link";
import { Listings } from "@/lib/types";
import { Address, NotificationData } from "@/lib/types";
import { useAppContext } from "@/app/context/AppContext";
import { useOrganization } from "@/app/context/OrganizationContext";
import { format, parse } from "date-fns";
import { GetFilesData } from "@/app/dashboard/file-manager/file-manager";
import { GetOneOrder } from "@/app/dashboard/orders/orders";
import { GetServices } from "@/app/dashboard/services/services";
import { GetOneListing } from "@/app/dashboard/listings/listing";
import PaymentNotificationDetails from "./notifications/PaymentNotificationDetails";
import OrderUpdatedNotificationDetails from "./notifications/OrderUpdatedNotificationDetails";
import PrintRequestNotificationDetails from "./notifications/PrintRequestNotificationDetails";
import OrderServicesSlotsList from "./notifications/OrderServicesSlotsList";
import { formatNotificationSummary } from "@/lib/notificationSummary";

export interface AgentData {
  uuid?: string;
  first_name: string;
  company_name: string;
  last_name: string;
  payment_status: string;
  email: string;
  created_at: string;
  notes: string;
  status?: boolean;
  permissions?: { id: number; name: string }[];
  roles?: { id: number; name: string }[];
  headquarter_address?: string;
  primary_phone?: string;
  secondary_phone?: string;
  avatar_url?: string;
  activity?: string;
}

export interface VendorData {
  uuid?: string;
  full_name: string;
  first_name: string;
  company_name: string;
  last_name: string;
  email: string;
  company?: { uuid: string; company_name: string };
  status?: boolean;
  address?: string;
  addresses: Address[];
  primary_phone?: string;
  secondary_phone?: string;
  avatar_url?: string;
  calendar_events?: {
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
  }[];
}
export interface AdminData {
  uuid?: string;
  full_name?: string;
  address?: string;
  email?: string;
  avatar_url?: string;
  primary_phone?: string;
  secondary_phone?: string;
  permissions?: { name: string }[];
  roles?: [{ id: string; name: string | undefined }];
  created_at: string;
  status?: boolean;
}
export interface SubAccountData {
  uuid?: string;
  primary_email: string;
  first_name?: string;
  last_name: string;
  full_name: string;
  email: string;
  created_at: string;
  notes: string;
  status?: boolean;
  permissions?: { id: number; name: string }[];
  role?: { id: number; name: string };
  agent: {
    uuid: string;
    first_name: string;
    last_name: string;
    email: string;
    created_at: string;
    company_name: string;
    payment_status: string;
    notes: string;
    status?: boolean;
    permissions?: { id: number; name: string }[];
    roles?: { id: number; name: string }[];
    headquarter_address?: string;
    primary_phone?: string;
    secondary_phone?: string;
    avatar_url?: string;
    activity?: string;
  };
  address?: string;
  activity: string;
  primary_phone?: string;
  secondary_phone?: string;
  avatar_url?: string;
}

const typeToLabelMap: Record<QuickViewCardProps["type"], string> = {
  agent: "Agent Quick View",
  admin: "Admin Quick View",
  vendors: "Vendor Quick View",
  listing: "Listing Quick View",
  notification: "Notification Quick View",
  subaccount: "Sub Account Quick View",
};
type QuickViewCardProps =
  | { type: "admin"; data: AdminData; onClose?: () => void; hideEdit?: boolean }
  | { type: "agent"; data: AgentData; onClose?: () => void; hideEdit?: boolean }
  | { type: "vendors"; data: VendorData; onClose?: () => void; hideEdit?: boolean }
  | { type: "listing"; data: Listings; onClose?: () => void; hideEdit?: boolean }
  | { type: "subaccount"; data: SubAccountData; onClose?: () => void; hideEdit?: boolean }
  | { type: "notification"; data: NotificationData; onClose?: () => void; hideEdit?: boolean };

export default function QuickViewCard(props: QuickViewCardProps) {
  const { type, data, onClose } = props;
  const hideEdit = "hideEdit" in props ? props.hideEdit : false;
  const { userType } = useAppContext();
  const { organization } = useOrganization();
  const orgCreatedByName = organization?.name || organization?.from_name || "Support Team";
  const [showDialog, setShowDialog] = useState(false);

  // Notification-specific resolved values
  const notifData = type === "notification" ? (data as NotificationData) : null;
  const isApprovalNotification = Boolean(
    notifData &&
      (notifData.type === "admin_approval_required" ||
        (notifData.type || "").toLowerCase().includes("approval") ||
        (notifData.description || "").toLowerCase().includes("approval") ||
        (notifData.Subject || "").toLowerCase().includes("approval"))
  );
  const isServiceCompletedNotification = Boolean(
    notifData &&
      (notifData.type === "service_completed" ||
        (notifData.type || "").toLowerCase().includes("service_completed") ||
        (notifData.Subject || "").toLowerCase().includes("service completed"))
  );
  const isMediaUploadedNotification = Boolean(
    notifData &&
      (notifData.type === "media_uploaded" ||
        (notifData.type || "").toLowerCase().includes("media_uploaded") ||
        (notifData.type || "").toLowerCase().includes("media ready") ||
        (notifData.Subject || "").toLowerCase().includes("media"))
  );
  const notifOrderUuid =
    (notifData?.meta_data as any)?.order_uuid ||
    (notifData?.order as any)?.uuid ||
    (notifData?.source?.toLowerCase() === "order" ? notifData?.source_id : undefined) ||
    (notifData?.source === "AgentPayment"
      ? (notifData?.diff_data?.payment_details?.after as any)?.order_uuid
      : undefined);
  const notifOrderId =
    (notifData?.meta_data as any)?.order_id ||
    (notifData?.order as any)?.id ||
    (notifData?.source === "AgentPayment" &&
    (notifData?.diff_data?.payment_details?.after as any)?.order_uuid
      ? "Order"
      : undefined);
  // Prefer UUID from property, but only a numeric property_id may be available from the notification payload.
  // We'll resolve it async after fetching the full order.
  const initialListingId =
    (notifData?.meta_data as any)?.property_uuid ||
    (notifData?.order as any)?.property?.uuid;

  const [detectedApprovalServiceUuid, setDetectedApprovalServiceUuid] = useState<string | null>(null);
  const [detectedApprovalServiceName, setDetectedApprovalServiceName] = useState<string | null>(null);
  const [unapprovedServiceSet, setUnapprovedServiceSet] = useState<Set<string>>(new Set());
  const [resolvedListingId, setResolvedListingId] = useState<string | null>(initialListingId ? String(initialListingId) : null);
  const [loadedOrderServices, setLoadedOrderServices] = useState<any[]>([]);
  const [loadedOrder, setLoadedOrder] = useState<any | null>(null);
  const [showSecondaryNotifDetails, setShowSecondaryNotifDetails] = useState(false);

  const notifUuid = (data as NotificationData)?.uuid;

  React.useEffect(() => {
    setShowSecondaryNotifDetails(false);
  }, [notifUuid, notifOrderUuid]);
  // Starts true for approval notifications so the link is blocked until service detection finishes
  const [isResolvingService, setIsResolvingService] = useState<boolean>(
    type === "notification" && isApprovalNotification && !!notifOrderUuid
  );

  React.useEffect(() => {
    if (type !== "notification" || !notifOrderUuid) {
      setDetectedApprovalServiceUuid(null);
      setDetectedApprovalServiceName(null);
      setUnapprovedServiceSet(new Set());
      setLoadedOrderServices([]);
      setLoadedOrder(null);
      setIsResolvingService(false);
      return;
    }

    // Start loading every time notifOrderUuid changes
    setIsResolvingService(true);

    const token = localStorage.getItem("token");
    if (!token) return;

    let isMounted = true;

    Promise.allSettled([
      GetFilesData(token, notifOrderUuid, true),
      GetOneOrder(token, notifOrderUuid),
      GetServices(token),
    ]).then(async ([filesResult, orderResult, servicesResult]) => {
      if (!isMounted) return;

      const filesRes = filesResult.status === "fulfilled" ? filesResult.value : null;
      const orderRes = orderResult.status === "fulfilled" ? orderResult.value : null;
      const servicesRes = servicesResult.status === "fulfilled" ? servicesResult.value : null;

      const orderData = orderRes?.data || notifData?.order || null;
      if (orderData) {
        setLoadedOrder(orderData);
      }
      const catalogServices: any[] = Array.isArray(servicesRes?.data) ? servicesRes.data : [];
      const orderServices: any[] = orderData?.services || orderData?.order_services || (notifData?.order as any)?.services || [];

      if (orderServices.length > 0) {
        setLoadedOrderServices(orderServices);
      }

      // Resolve the listing UUID — prefer property.uuid from the full order response.
      // If the full order only has a numeric property_id, fetch the listing to get the UUID.
      let listingUuid: string | null =
        orderData?.property?.uuid ||
        orderData?.property_uuid ||
        (notifData?.order as any)?.property?.uuid ||
        null;

      if (!listingUuid) {
        const rawPropertyId =
          orderData?.property_id ||
          orderData?.property?.id ||
          (notifData?.order as any)?.property_id ||
          (notifData?.order as any)?.property?.id ||
          (notifData?.meta_data as any)?.property_id;
        if (rawPropertyId) {
          try {
            const listingRes = await GetOneListing(String(rawPropertyId));
            const listingData = listingRes?.data || listingRes;
            const fetchedUuid = listingData?.uuid || listingData?.data?.uuid;
            if (fetchedUuid) listingUuid = fetchedUuid;
          } catch {
            // ignore — we'll link without listingId
          }
        }
      }

      if (!isMounted) return;
      if (listingUuid) {
        setResolvedListingId(String(listingUuid));
      }

      const isFileUnapproved = (f: any) => {
        return (
          f.is_admin_approved === false ||
          f.is_admin_approved === 0 ||
          f.is_admin_approved === "0" ||
          f.is_admin_approved === "false" ||
          f.is_admin_approved === null ||
          (!f.is_admin_approved && f.is_admin_approved !== true && f.is_admin_approved !== 1 && f.is_admin_approved !== "1")
        );
      };

      const tours: any[] = Array.isArray(filesRes?.data)
        ? filesRes.data
        : filesRes?.data
          ? [filesRes.data]
          : [];

      const unapprovedUuids = new Set<string>();
      let firstUnapprovedUuid: string | null = null;
      let firstUnapprovedName: string | null = null;

      for (const tour of tours) {
        for (const f of tour.files || []) {
          if (isFileUnapproved(f)) {
            // The FileManager tab key is os.service?.uuid (catalog service UUID).
            // Resolve it by matching the file's service_id against order services first.
            let resolvedServiceUuid: string | null = null;
            let resolvedServiceName: string | null = null;

            // Step 1: if the file already carries the service uuid, use it directly
            if (f.service?.uuid) {
              resolvedServiceUuid = f.service.uuid;
              resolvedServiceName = f.service.name || null;
            }

            // Step 2: match file's service_id (numeric) to an order service, then use os.service.uuid
            if (!resolvedServiceUuid && (f.service_id != null || f.service?.id != null)) {
              const targetId = f.service_id ?? f.service?.id;
              const matchedOrderService = orderServices.find((os: any) =>
                os.service_id === targetId ||
                os.service?.id === targetId ||
                Number(os.service_id) === Number(targetId) ||
                Number(os.service?.id) === Number(targetId)
              );
              if (matchedOrderService?.service?.uuid) {
                resolvedServiceUuid = matchedOrderService.service.uuid;
                resolvedServiceName = matchedOrderService.service?.name || null;
              } else if (matchedOrderService) {
                // Fallback to catalog lookup if order service doesn't carry uuid
                const cs = catalogServices.find(
                  (c: any) =>
                    c.id === matchedOrderService.service_id ||
                    c.id === matchedOrderService.service?.id ||
                    Number(c.id) === Number(matchedOrderService.service_id) ||
                    Number(c.id) === Number(matchedOrderService.service?.id)
                );
                if (cs?.uuid) {
                  resolvedServiceUuid = cs.uuid;
                  resolvedServiceName = cs.name || null;
                }
              }
            }

            // Step 3: last resort — direct catalog lookup by numeric id
            if (!resolvedServiceUuid && (f.service_id != null || f.service?.id != null)) {
              const targetId = f.service_id ?? f.service?.id;
              const cs = catalogServices.find(
                (c: any) => c.id === targetId || Number(c.id) === Number(targetId)
              );
              if (cs?.uuid) {
                resolvedServiceUuid = cs.uuid;
                resolvedServiceName = cs.name || null;
              }
            }

            // Always add numeric IDs to the unapproved set so per-service highlighting works
            if (f.service_id != null) unapprovedUuids.add(String(f.service_id));
            if (f.service?.id != null) unapprovedUuids.add(String(f.service.id));

            if (resolvedServiceUuid) {
              unapprovedUuids.add(resolvedServiceUuid);
              if (!firstUnapprovedUuid) {
                firstUnapprovedUuid = resolvedServiceUuid;
                firstUnapprovedName = resolvedServiceName;
              }
            }
          }
        }
      }

      // If no unapproved files detected in files array, check notification text for service name
      if (!firstUnapprovedUuid && isApprovalNotification) {
        const desc = `${notifData?.description || ""} ${notifData?.Subject || ""}`.toLowerCase();
        for (const os of orderServices) {
          const sName = (os.service?.name || "").toLowerCase();
          if (sName && desc.includes(sName)) {
            const cs = catalogServices.find(
              (c) => c.uuid === os.service?.uuid || c.id === os.service_id || c.id === os.service?.id
            );
            firstUnapprovedUuid = cs?.uuid || os.service?.uuid || String(os.service_id);
            firstUnapprovedName = cs?.name || os.service?.name || "Service";
            if (firstUnapprovedUuid) unapprovedUuids.add(firstUnapprovedUuid);
            break;
          }
        }
      }

      setUnapprovedServiceSet(unapprovedUuids);
      if (firstUnapprovedUuid) {
        setDetectedApprovalServiceUuid(firstUnapprovedUuid);
        setDetectedApprovalServiceName(firstUnapprovedName);
      }
      // Resolution finished — allow the link to be clicked
      setIsResolvingService(false);
    });

    return () => {
      isMounted = false;
    };
  }, [type, notifOrderUuid, notifData, isApprovalNotification]);

  const effectiveOrder = loadedOrder || notifData?.order || null;
  const effectiveListingId = resolvedListingId || initialListingId;
  const targetServiceUuid =
    (notifData?.meta_data as any)?.service_uuid ||
    (notifData?.meta_data as any)?.serviceId ||
    (notifData?.meta_data as any)?.service_id ||
    detectedApprovalServiceUuid;

  const notifServiceName =
    (notifData?.meta_data as any)?.service_name ||
    detectedApprovalServiceName ||
    null;

  const notifFileManagerUrl = notifOrderUuid
    ? `/dashboard/file-manager/${notifOrderUuid}?${new URLSearchParams({
        ...(effectiveListingId ? { listingId: String(effectiveListingId) } : {}),
        ...(targetServiceUuid ? { serviceId: String(targetServiceUuid) } : {}),
      }).toString()}`
    : null;

  function formatTimeRange(start: string, end: string): string {
    const startDate = parse(start, "HH:mm:ss", new Date());
    const endDate = parse(end, "HH:mm:ss", new Date());
    return `${format(startDate, "h:mm a")} - ${format(endDate, "h:mm a")}`;
  }
  return (
    <>
      <Card
        style={{
          top: "var(--env-banner-height, 0px)",
          height: "calc(100vh - var(--env-banner-height, 0px))",
          maxHeight: "calc(100vh - var(--env-banner-height, 0px))",
          minHeight: "calc(100vh - var(--env-banner-height, 0px))",
          backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
        }}
        className="w-full sm:w-[405px] flex flex-col font-alexandria border-[1px] border-[#BBBBBB] rounded-none fixed right-0 z-[100]"
      >

        {/* Fixed Header */}
        <div className="flex justify-between items-center p-4 border-b border-[#CCCCCC] shrink-0">
          <h2 className="text-[24px] font-[400] text-[#666666] leading-8">
            {typeToLabelMap[type]}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Container */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4 flex flex-col justify-between relative">
          <CardContent className="flex flex-col gap-[12px] p-0 shrink-0">
          {userType === "agent" ||
            (type === "listing" && (
              <div className="">
                <div
                  className={`grid grid-cols-[auto_1fr]  gap-x-3 items-start`}
                >
                  <Avatar className="h-8 w-8 row-span-2">
                    <AvatarImage
                      src={
                        data.agent.avatar_url
                          ? data.agent.avatar_url
                          : "https://github.com/shadcn.png"
                      }
                    />
                    <AvatarImage src={"https://github.com/shadcn.png"} />
                    <AvatarFallback>CN</AvatarFallback>
                  </Avatar>

                  <div className="text-[#4290E9] font-[400] text-[15px]">
                    <div
                      className={`text-[24px] font-[400] ${userType}-text font-alexandria`}
                    >
                      {data.agent.first_name} {data.agent.last_name}
                    </div>
                  </div>

                  <div className="text-[15px] font-[400] text-[#666666]">
                    {data.agent.company_name}
                  </div>
                </div>
              </div>
            ))}

          {/* Profile Info */}

          <div
            className={`grid grid-cols-[auto_1fr] ${type === "notification" ? "grid-rows-1" : "grid-rows-2"
              } gap-x-3 items-start`}
          >
            {type === "agent" && (
              <Avatar className="h-8 w-8 row-span-2">
                <AvatarImage
                  src={
                    data.avatar_url
                      ? data.avatar_url
                      : "https://github.com/shadcn.png"
                  }
                />
                <AvatarFallback>CN</AvatarFallback>
              </Avatar>
            )}
            {type === "subaccount" && (
              <Avatar className="h-8 w-8 row-span-2">
                <AvatarImage
                  src={
                    data.avatar_url
                      ? data.avatar_url
                      : "https://github.com/shadcn.png"
                  }
                />
                <AvatarFallback>CN</AvatarFallback>
              </Avatar>
            )}
            {type === "vendors" && (
              <Avatar className="h-8 w-8 row-span-2">
                <AvatarImage
                  src={
                    data.avatar_url
                      ? data.avatar_url
                      : "https://github.com/shadcn.png"
                  }
                />
                <AvatarFallback>CN</AvatarFallback>
              </Avatar>
            )}
            {/* {(type === "listing") && (
                            <Avatar className="h-8 w-8 row-span-2">
                                <AvatarImage src={data.avatar_url ? data.avatar_url : "https://github.com/shadcn.png"} />
                                <AvatarFallback>CN</AvatarFallback>
                            </Avatar>
                        )} */}
            {type === "admin" && (
              <Avatar className="h-8 w-8 row-span-2">
                <AvatarImage
                  src={
                    data.avatar_url
                      ? data.avatar_url
                      : "https://github.com/shadcn.png"
                  }
                />
                <AvatarFallback>CN</AvatarFallback>
              </Avatar>
            )}

            <div className="text-[#4290E9] font-[400] text-[15px]">
              {type === "notification" && (
                <div className="flex flex-col gap-1.5">
                  <div className={`text-[22px] font-[500] leading-tight ${
                    isApprovalNotification
                      ? "text-amber-900 bg-amber-50 border border-amber-300 p-2.5 rounded-md"
                      : isServiceCompletedNotification
                      ? "text-emerald-900 bg-emerald-50 border border-emerald-300 p-2.5 rounded-md"
                      : isMediaUploadedNotification
                      ? "text-blue-900 bg-blue-50 border border-blue-300 p-2.5 rounded-md"
                      : "text-[#666666]"
                  }`}>
                    <div className="flex items-center gap-2">
                      {isApprovalNotification && (
                        <span className="w-2 h-2 rounded-full bg-amber-600 animate-pulse shrink-0" />
                      )}
                      {isServiceCompletedNotification && (
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                      )}
                      {isMediaUploadedNotification && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                      )}
                      <span>
                        {(() => {
                          const rawType = (data?.type || "").toLowerCase();
                          const map: Record<string, string> = {
                            order_created: "Order Created",
                            admin_order_created: "Order Created",
                            order_updated: "Order Updated",
                            admin_order_updated: "Order Updated",
                            order_updated_vendor: "Order Updated",
                            price_changed: "Price Change",
                            admin_price_changed: "Price Change",
                            agent_payment: "Agent Payment",
                            agent_payment_confirmed: "Agent Payment",
                            vendor_payment: "Vendor Payment",
                            slot_booked: "Slot Booked",
                            service_cancelled: "Service Cancelled",
                            service_completed: "Service Completed",
                            media_uploaded: "Media Uploaded",
                            admin_approval_required: "Approval Required",
                            admin_print_request_ready: "Print Ready",
                            print_request_completed: "Print Completed",
                            print_request: "Print Request",
                          };
                          return (
                            map[rawType] ||
                            data?.type
                              ?.replace(/_/g, " ")
                              ?.replace(/\b\w/g, (char) => char.toUpperCase())
                          );
                        })()}
                      </span>
                    </div>
                    {isApprovalNotification && (
                      <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                        <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                        Approval Pending
                      </span>
                    )}
                    {isServiceCompletedNotification && (
                      <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                        Service Completed
                      </span>
                    )}
                    {isMediaUploadedNotification && (
                      <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-blue-800 border border-blue-300">
                        <FolderOpen className="w-3 h-3 text-blue-600 shrink-0" />
                        Media Ready
                      </span>
                    )}
                  </div>
                </div>
              )}
              {type === "notification" && (
                <span className="text-[15px] font-[400] text-[#666666] mt-1 block">
                  {data.source === "AgentPayment" ||
                    data.source === "VendorPayment" ? (
                    <>
                      {data.source === "AgentPayment" ? "Agent: " : "Vendor: "}
                      <span className="text-[#4290E9]">
                        {data.source === "AgentPayment"
                          ? data.meta_data?.agent_name ||
                          data.diff_data?.payment_details?.after
                            ?.agent_name ||
                          "Unknown"
                          : data.meta_data?.vendor_name ||
                          data.diff_data?.payment_details?.after
                            ?.vendor_name ||
                          "Unknown"}
                      </span>
                    </>
                  ) : (
                    <>
                      Contact:{" "}
                      <span className="text-[#4290E9]">
                        {effectiveOrder?.agent
                          ? `${effectiveOrder.agent.first_name || ""} ${effectiveOrder.agent.last_name || ""}`.trim()
                          : (data.meta_data as any)?.agent_name ||
                            data.created_by_name ||
                            "Support Team"}
                      </span>
                    </>
                  )}
                </span>
              )}
              {type === "admin" && (
                <div className="text-[24px] font-[400] text-[#666666] font-alexandria">
                  {(data as AdminData).full_name}{" "}
                </div>
              )}
              {type === "listing" && (
                <div className="text-[24px] font-[400] text-[#666666] font-alexandria">
                  {(data as Listings).full_name}{" "}
                </div>
              )}
              {type === "agent" && (
                <div className="text-[24px] font-[400] text-[#666666] font-alexandria">
                  {(data as AgentData).first_name}{" "}
                  {(data as AgentData).last_name}
                </div>
              )}
              {type === "subaccount" && (
                <div className={`text-[24px] font-[400] ${userType}-text font-alexandria`}>
                  {(data as SubAccountData).first_name}{" "}
                  {(data as SubAccountData).last_name}
                </div>
              )}
              {type === "vendors" && (
                <div className="text-[24px] font-[400] text-[#666666] font-alexandria">
                  {(data as VendorData).first_name}{" "}
                  {(data as VendorData).last_name}
                </div>
              )}
            </div>

            {/* {(type === "agent" || type === "listing") && (
                            <div className="text-[15px] font-[400] text-[#666666]">{data.company}</div>
                        )} */}
            {type === "agent" && (
              <div className="text-[15px] font-[400] text-[#666666]">
                {data.company_name}
              </div>
            )}
            {type === "vendors" && (
              <div className="text-[15px] font-[400] text-[#666666]">
                {data.company?.company_name}
              </div>
            )}
            {type === "subaccount" && (
              <div>
                <div className="text-[15px] font-[400] text-[#666666]">
                  Agent:{" "}
                  <span className={`${userType}-text font-[400] text-[15px]`}>
                    {data.agent?.first_name} {data.agent?.last_name}
                  </span>
                </div>
                <div className="text-[15px] font-[400] text-[#666666]">
                  Role: {data.role?.name}
                </div>
              </div>
            )}
            {type === "admin" && (
              <div className="text-[15px] font-[400] text-[#666666]">
                {" "}
                {type === "admin" && (data as AdminData).roles?.[0]?.name}
              </div>
            )}
          </div>

          {/* Details Section */}
          <div className="space-y-2 text-sm">
            {type === "notification" && isApprovalNotification && notifOrderUuid && (
              <div className="bg-amber-50 border-2 border-amber-400 rounded-lg p-3.5 space-y-2.5 shadow-sm mb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 uppercase tracking-wide">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Approval Required</span>
                  </div>
                  {notifOrderId && (
                    <span className="text-xs font-semibold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded">
                      Order #{notifOrderId}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-amber-900 leading-snug">
                  {data.description || "Vendor uploaded media requires admin approval."}
                </p>
                {detectedApprovalServiceName && (
                  <div className="text-xs font-medium text-amber-800 bg-amber-100/90 px-2.5 py-1 rounded border border-amber-200">
                    Service: <span className="font-bold text-amber-900">{detectedApprovalServiceName}</span>
                  </div>
                )}
                {isResolvingService ? (
                  /* Blocked until service URL is fully resolved */
                  <div className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 text-[13px] font-semibold text-amber-200 bg-amber-500/70 rounded-md cursor-not-allowed select-none">
                    <svg className="w-4 h-4 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a10 10 0 100 10v-2a8 8 0 01-8-8z" />
                    </svg>
                    <span>Resolving service...</span>
                  </div>
                ) : notifFileManagerUrl ? (
                  <Link
                    href={notifFileManagerUrl}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 text-[13px] font-semibold text-white bg-amber-600 hover:bg-amber-700 active:bg-amber-800 rounded-md transition-all shadow cursor-pointer text-center"
                  >
                    <FolderOpen className="w-4 h-4 shrink-0" />
                    <span>
                      {detectedApprovalServiceName
                        ? `Open ${detectedApprovalServiceName} in File Manager`
                        : "Open in File Manager"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 ml-0.5" />
                  </Link>
                ) : null}
              </div>
            )}
            {type === "notification" && isServiceCompletedNotification && notifOrderUuid && (
              <div className="bg-emerald-50 border-2 border-emerald-400 rounded-lg p-3.5 space-y-2.5 shadow-sm mb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 uppercase tracking-wide">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Service Completed</span>
                  </div>
                  {notifOrderId && (
                    <span className="text-xs font-semibold text-emerald-800 bg-emerald-200/70 px-2 py-0.5 rounded">
                      Order #{notifOrderId}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-emerald-900 leading-snug">
                  {data.description || "A service has been marked as completed."}
                </p>
                {notifServiceName && (
                  <div className="text-xs font-medium text-emerald-800 bg-emerald-100/90 px-2.5 py-1 rounded border border-emerald-200">
                    Service: <span className="font-bold text-emerald-900">{notifServiceName}</span>
                  </div>
                )}
                {notifFileManagerUrl && (
                  <Link
                    href={notifFileManagerUrl}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 text-[13px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-md transition-all shadow cursor-pointer text-center"
                  >
                    <FolderOpen className="w-4 h-4 shrink-0" />
                    <span>
                      {notifServiceName
                        ? `Open ${notifServiceName} in File Manager`
                        : "Open in File Manager"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 ml-0.5" />
                  </Link>
                )}
              </div>
            )}
            {type === "notification" && isMediaUploadedNotification && notifOrderUuid && (
              <div className="bg-blue-50 border-2 border-blue-400 rounded-lg p-3.5 space-y-2.5 shadow-sm mb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 uppercase tracking-wide">
                    <FolderOpen className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Media Ready</span>
                  </div>
                  {notifOrderId && (
                    <span className="text-xs font-semibold text-blue-800 bg-blue-200/70 px-2 py-0.5 rounded">
                      Order #{notifOrderId}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-blue-900 leading-snug">
                  {data.description || "New media files have been uploaded and are ready."}
                </p>
                {notifServiceName && (
                  <div className="text-xs font-medium text-blue-800 bg-blue-100/90 px-2.5 py-1 rounded border border-blue-200">
                    Service: <span className="font-bold text-blue-900">{notifServiceName}</span>
                  </div>
                )}
                {notifFileManagerUrl && (
                  <Link
                    href={notifFileManagerUrl}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-md transition-all shadow cursor-pointer text-center"
                  >
                    <FolderOpen className="w-4 h-4 shrink-0" />
                    <span>
                      {notifServiceName
                        ? `View ${notifServiceName} in File Manager`
                        : "View in File Manager"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 ml-0.5" />
                  </Link>
                )}
              </div>
            )}
            {type === "notification" && (notifOrderUuid || notifOrderId) && (
              <div className="flex items-center space-x-[18px] ">
                <File className="w-[24px] text-[#666666]" strokeWidth={1} />
                {notifOrderUuid ? (
                  <Link
                    href={`/dashboard/orders/${notifOrderUuid}`}
                    className={`hover:underline text-[15px] font-[400] ${userType}-text leading-[25px] text-[#4290E9]`}
                  >
                    #{notifOrderId || "View Order"}
                  </Link>
                ) : (
                  <p
                    className={`text-[15px] font-[400] ${userType}-text leading-[25px] text-[#4290E9]`}
                  >
                    #{notifOrderId || "N/A"}
                  </p>
                )}
              </div>
            )}
            {type === "vendors" && data.addresses?.length > 0 && (
              <div className="flex items-center space-x-[18px]">
                <MapPin className="w-[24px] text-[#666666]" strokeWidth={1} />
                <p
                  className={`hover:underline text-[15px] font-[400] ${userType}-text leading-[25px]`}
                >
                  {data.addresses[0].address_line_1}
                </p>
              </div>
            )}
            {(type === "admin" ||
              type === "subaccount" ||
              type === "listing" ||
              type === "notification") && (
                <div className="flex items-center space-x-[18px] ">
                  <MapPin
                    className="w-[24px] basis-[7%] text-[#666666]"
                    strokeWidth={1}
                  />
                  {type === "notification" ? (() => {
                    const notifAddress =
                      (data as NotificationData).meta_data?.property_address ||
                      effectiveOrder?.property_address ||
                      (data as NotificationData)?.order?.property_address ||
                      ((data as NotificationData).source === "AgentPayment" ||
                      (data as NotificationData).source === "VendorPayment"
                        ? "Payment Transaction"
                        : null);
                    const notifLocation =
                      (data as NotificationData).meta_data?.property_location ||
                      effectiveOrder?.property_location ||
                      (data as NotificationData)?.order?.property_location ||
                      "";
                    const fullAddressDisplay = notifAddress
                      ? `${notifAddress}${notifLocation && !notifAddress.includes(notifLocation) ? `, ${notifLocation}` : ""}`
                      : null;
                    const mapsUrl = notifAddress && notifAddress !== "Payment Transaction"
                      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddressDisplay || notifAddress)}`
                      : null;
                    return mapsUrl ? (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`hover:underline text-[15px] font-[400] ${userType}-text leading-[25px] cursor-pointer`}
                      >
                        {fullAddressDisplay}
                      </a>
                    ) : (
                      <p className={`text-[15px] font-[400] ${userType}-text leading-[25px]`}>
                        {fullAddressDisplay || notifAddress || "-"}
                      </p>
                    );
                  })() : type === "listing" ? (() => {
                    const listingAddress = [
                      (data as Listings)?.address && (data as Listings)?.suite
                        ? `${(data as Listings).suite} - ${(data as Listings).address}`
                        : (data as Listings)?.address || (data as Listings)?.suite,
                      (data as Listings)?.city,
                      (data as Listings)?.province,
                      (data as Listings)?.postal_code,
                      (data as Listings)?.country,
                    ]
                      .filter(Boolean)
                      .join(", ");
                    const mapsUrl = listingAddress
                      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(listingAddress)}`
                      : null;
                    return mapsUrl ? (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`hover:underline text-[15px] font-[400] ${userType}-text leading-[25px] cursor-pointer`}
                      >
                        {listingAddress}
                      </a>
                    ) : (
                      <p className={`text-[15px] font-[400] ${userType}-text leading-[25px]`}>
                        {listingAddress}
                      </p>
                    );
                  })() : (
                  <p
                    className={`hover:underline text-[15px] font-[400] ${userType}-text leading-[25px]`}
                  >
                    {type === "admin" && (data as AdminData).address}
                    {type === "subaccount" && (data as SubAccountData).address}
                    {type === "subaccount" && (data as SubAccountData).address}
                  </p>
                  )}
                </div>
              )}
            {type === "listing" && (
              <div className="mb-5 pb-5">
                <div className="flex items-center space-x-[18px] mt-4 ">
                  <Calendar
                    className="w-[24px] basis-[7%] text-[#666666]"
                    strokeWidth={1}
                  />
                  <div className="text-[15px] font-[400] text-[#8E8E8E]">
                    {data?.created_at
                      ? new Date(data.created_at).toLocaleDateString("en-US", {
                        month: "numeric",
                        day: "numeric",
                        year: "2-digit",
                      })
                      : "N/A"}
                  </div>
                </div>
                <div className="flex flex-col items-start  w-full mt-4 ">
                  <div className="flex items-center gap-5 w-full">
                    <File
                      className="w-[24px] basis-[7%] text-[#666666]"
                      strokeWidth={1}
                    />
                    <div
                      className={`hover:underline text-[15px] font-[400] text-[#8E8E8E] leading-[25px]`}
                    >
                      <span>Order:</span>{" "}
                      {data?.orders?.[0] ? (
                        <Link
                          href={`/dashboard/orders/${data.orders[0].uuid}`}
                          className={`${userType}-text hover:underline text-[#4290E9] ml-1`}
                        >
                          #{data.orders[0].id}
                        </Link>
                      ) : (
                        <span className="ml-1 text-[#8E8E8E]">N/A</span>
                      )}
                    </div>
                  </div>
                  <div className="w-full mt-4">
                    <div className="grid grid-cols-3 gap-x-4 gap-y-[19px] text-[15px] font-[400] text-[#666666]">
                      <div className="flex flex-col items-start gap-[12px]">
                        <span className="text-[10px] text-[#8E8E8E] font-[700]">
                          Payment Status
                        </span>
                      </div>
                      <div className="flex flex-col items-start gap-[12px]">
                        <span className="text-[10px] text-[#8E8E8E] font-[700]">
                          Order Status
                        </span>
                      </div>
                      <div className="flex flex-col items-start gap-[12px]">
                        <span className="text-[10px] text-[#8E8E8E] font-[700]">
                          Tour Status
                        </span>
                      </div>
                      {/* <span className="text-[10px] text-[#8E8E8E] font-[700]">
                    Media Uploaded
                  </span> */}
                    </div>

                    <div className="mt-2">
                      {data?.orders?.[0] ? (
                        <div className="grid grid-cols-3 gap-x-4 gap-y-[19px] text-[10px] font-[400] text-[#666666]">
                          <span
                            className={`text-[10px] ${data.orders[0].payment_status === "PAID" ? "bg-green-500 text-white px-2 rounded-full" : "bg-red-500 text-white px-2 rounded-full"} w-fit`}
                          >
                            {data.orders[0].payment_status || "UNPAID"}
                          </span>

                          <span
                            className={`text-[10px] ${data.orders[0].order_status === "Completed" ? "bg-green-500 text-white px-2 rounded-full" : "bg-red-500 text-white px-2 rounded-full"} w-fit`}
                          >
                            {data.orders[0].order_status || "N/A"}
                          </span>

                          <span
                            className={`text-[10px] ${data.tour_activated === true ? "bg-green-500 text-white px-2 rounded-full" : "bg-red-500 text-white px-2 rounded-full"} w-fit`}
                          >
                            {data.tour_activated === true
                              ? "ACTIVE"
                              : "INACTIVE"}
                          </span>
                        </div>
                      ) : (
                        <p className="text-[#666666] text-[15px] mt-2">
                          No bookings found
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {type === "agent" && (
              <div className="flex items-center space-x-[18px] ">
                <MapPin className="w-[24px] text-[#666666]" strokeWidth={1} />
                <p
                  className={`hover:underline text-[15px] font-[400] ${userType}-text leading-[25px]`}
                >
                  {(data as AgentData).headquarter_address || "N/A"}
                </p>
              </div>
            )}

            {(type === "agent" || (type === "listing" && (data as Listings).agent)) && (
              <div className="grid grid-cols-1 gap-y-[12px]">
                <div className="flex items-center space-x-[18px]">
                  <Mail className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span
                    className={`text-[15px] font-[400] text-[#4290E9] leading-[32px] ${userType}-text`}
                  >
                    {type === "listing" ? (data as Listings).agent?.email : (data as AgentData).email}
                  </span>
                </div>
                <div className="flex items-center space-x-[18px]">
                  <Smartphone
                    className="w-[24px] text-[#666666]"
                    strokeWidth={1}
                  />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {type === "listing" ? (data as Listings).agent?.primary_phone : (data as AgentData).primary_phone}
                  </span>
                </div>
                <div className="flex items-center space-x-[18px]">
                  <Phone className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {type === "listing" ? ((data as Listings).agent?.secondary_phone || "N/A") : ((data as AgentData).secondary_phone || "N/A")}
                  </span>
                </div>
                {type === "agent" && userType !== "agent" && (
                  <>
                    <div className="text-[10px] text-[#8E8E8E] uppercase font-[700]">
                      Notes (Hidden from Agent)
                    </div>
                    <p className="text-[15px] font-[400] text-[#666666]">
                      {(data as AgentData).notes || "No Notes"}
                    </p>
                  </>
                )}
              </div>
            )}
            {type === "listing" && (
              <div>
                <div className="grid grid-cols-3 gap-x-4 gap-y-[19px] text-[15px] font-[400] text-[#666666]">
                  {userType !== 'vendor' && (
                    <div className="flex flex-col items-start gap-[12px]">
                      <span className="text-[10px] text-[#8E8E8E] font-[700]">
                        Listing Price
                      </span>{" "}
                      ${data?.listing_price}
                    </div>
                  )}
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Bedrooms
                    </span>{" "}
                    {data?.bedrooms}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Bathrooms
                    </span>{" "}
                    {data?.bathrooms}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Square Footage
                    </span>{" "}
                    {data?.square_footage}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Year
                    </span>{" "}
                    {data?.year_constructed}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Parking Spots
                    </span>{" "}
                    {data?.parking_spots}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Property Type
                    </span>{" "}
                    {data?.property_type}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Lot Size
                    </span>{" "}
                    {data?.lot_size}
                  </div>
                  <div className="flex flex-col items-start gap-[12px]">
                    <span className="text-[10px] text-[#8E8E8E] font-[700]">
                      Property Status
                    </span>{" "}
                    {data?.property_status}
                  </div>
                </div>
                <p className="text-[10px] text-[#8E8E8E] font-[700] !mt-[44px]">
                  Statistics
                </p>
                <div className="grid grid-cols-4 gap-x-4 gap-y-1 text-[15px] font-[400] text-[#666666]">
                  <div className="flex flex-col-reverse items-center gap-[12px] text-center h-fit">
                    <span>Photos Viewed</span> {data?.stats?.photos ?? 0}
                  </div>
                  <div className="flex flex-col-reverse items-center gap-[12px] text-center h-fit">
                    <span>Tour Viewed</span> {data?.stats?.tours ?? 0}
                  </div>
                  <div className="flex flex-col-reverse items-center gap-[12px] text-center h-fit">
                    <span>Total Visitors</span> {data?.stats?.visitors ?? 0}
                  </div>
                  <div className="flex flex-col-reverse items-center gap-[12px] text-center h-fit">
                    <span>Visitor Image View</span>{" "}
                    {data?.stats?.imageViews ?? 0}
                  </div>
                </div>
              </div>
            )}
            {(type === "admin" || type === "vendors") && (
              <div className="grid grid-cols-1 gap-y-[12px] ">
                <div className="flex items-center space-x-[18px]">
                  <Mail className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span
                    className={`text-[15px] font-[400] ${userType}-text leading-[32px]`}
                  >
                    {data.email}
                  </span>
                </div>
                <div className="flex items-center space-x-[18px]">
                  <Smartphone
                    className="w-[24px] text-[#666666]"
                    strokeWidth={1}
                  />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {data.primary_phone}
                  </span>
                </div>
                <div className="flex items-center space-x-[18px]">
                  <Phone className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {data.secondary_phone || "n/a"}
                  </span>
                </div>
              </div>
            )}

            {type === "notification" && (
              <>
                {(data as NotificationData).source === "AgentPayment" ||
                  (data as NotificationData).source === "VendorPayment" ? (
                  <PaymentNotificationDetails
                    data={data as NotificationData}
                    userType={userType}
                  />
                ) : (data as NotificationData).source?.toLowerCase() === "order" ||
                  (data as NotificationData).source === "PrintRequest" ||
                  (data as NotificationData).type?.toLowerCase().includes("print_request") ||
                  Boolean((data as NotificationData).order) ||
                  Boolean(effectiveOrder) ||
                  (data as NotificationData).source === "OrderSlot" ||
                  (data as NotificationData).source === "OrderService" ||
                  Boolean((data as NotificationData).meta_data?.order_id || (data as NotificationData).meta_data?.order_uuid) ? (
                  (() => {
                    const notif = data as NotificationData;
                    const rawType = (notif.type || "").toLowerCase();
                    const isPrintReq =
                      notif.source === "PrintRequest" ||
                      rawType.includes("print_request");
                    const isUpdateOrPrice =
                      rawType.includes("updated") ||
                      rawType.includes("price_change") ||
                      Boolean(notif.meta_data?.change_items?.length) ||
                      Boolean(notif.diff_data?.amount);

                    const actorName = ["agent", "co_agent", "agent_admin", "assistant"].includes(
                      (userType || "").toLowerCase()
                    )
                      ? orgCreatedByName
                      : notif.created_by_name?.trim() ||
                        notif.meta_data?.updated_by ||
                        orgCreatedByName;

                    const rawSummary = formatNotificationSummary(notif, actorName);
                    const heroSummary = rawSummary !== "-" ? rawSummary : null;

                    const accentBorder = isPrintReq
                      ? "border-l-purple-500"
                      : rawType.includes("price")
                        ? "border-l-indigo-500"
                        : isApprovalNotification
                          ? "border-l-amber-500"
                          : isServiceCompletedNotification
                            ? "border-l-emerald-500"
                            : "border-l-[#4290E9]";

                    const isSlotBooking =
                      notif.source === "OrderSlot" ||
                      rawType.includes("slot") ||
                      rawType.includes("appointment") ||
                      Boolean(notif.meta_data?.slot_uuid);
                    const bookedOrOrderedLabel = isSlotBooking ? "Booked by" : "Ordered by";
                    const agentFullName = effectiveOrder?.agent
                      ? `${effectiveOrder.agent.first_name || ""} ${effectiveOrder.agent.last_name || ""}`.trim()
                      : (data.meta_data as any)?.agent_name || null;
                    const creatorName = data.created_by_name || null;

                    return (
                      <div className="grid grid-cols-1 gap-y-3">
                        {/* 1. Hero "What Happened" Callout */}
                        {heroSummary && (
                          <div
                            className={`bg-white p-3 border rounded-md border-l-4 ${accentBorder} space-y-1`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#8E8E8E] uppercase font-[700]">
                                What Happened
                              </span>
                              <span className="text-[11px] text-[#8E8E8E]">
                                {data.updated_at
                                  ? format(new Date(data.updated_at), "MMM dd, h:mm a")
                                  : data.created_at
                                    ? format(new Date(data.created_at), "MMM dd, h:mm a")
                                    : ""}
                              </span>
                            </div>
                            <p className="text-[14px] text-[#333333] leading-snug">
                              {heroSummary}
                            </p>
                          </div>
                        )}

                        {/* 2. Primary Event Card (only what matters for this event) */}
                        {isPrintReq ? (
                          <PrintRequestNotificationDetails
                            data={notif}
                            userType={userType}
                          />
                        ) : isUpdateOrPrice ? (
                          <OrderUpdatedNotificationDetails
                            data={notif}
                            userType={userType}
                          />
                        ) : (
                          <OrderServicesSlotsList
                            data={notif}
                            effectiveOrder={effectiveOrder}
                            loadedOrderServices={loadedOrderServices}
                            notifOrderUuid={notifOrderUuid}
                            effectiveListingId={effectiveListingId}
                            unapprovedServiceSet={unapprovedServiceSet}
                            formatTimeRange={formatTimeRange}
                          />
                        )}

                        {/* 3. Collapsible Secondary Details (Agent + Full Order) */}
                        <div className="border border-[#E2E8F0] rounded-md overflow-hidden bg-white">
                          <button
                            type="button"
                            onClick={() => setShowSecondaryNotifDetails((prev) => !prev)}
                            aria-expanded={showSecondaryNotifDetails}
                            className="w-full flex items-center justify-between bg-[#F4F6F9] hover:bg-[#EAEFF5] transition-colors px-3 py-2.5 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-[12px] font-bold uppercase tracking-wide text-[#555555]">
                                Agent &amp; Full Order Details
                              </span>
                              <span className="text-[11px] text-[#8E8E8E] font-normal">
                                {showSecondaryNotifDetails ? "Hide" : "Click to expand"}
                              </span>
                            </div>
                            <span className="w-6 h-6 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0">
                              {showSecondaryNotifDetails ? (
                                <ChevronUp className="w-3.5 h-3.5 text-[#555555]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-[#555555]" />
                              )}
                            </span>
                          </button>

                          {showSecondaryNotifDetails && (
                            <div className="p-3 space-y-3 border-t border-[#E2E8F0] bg-[#FAFAFA]">
                            <div className="bg-white p-3 border rounded-md">
                              <div className="text-[12px] text-[#8E8E8E] uppercase font-[700] mb-2">
                                Agent Details
                              </div>
                              <div className="grid grid-cols-1 gap-y-1">
                                {(effectiveOrder?.agent?.company_name ||
                                  (data.meta_data as any)?.agent_company) && (
                                  <div className="text-[14px] text-[#666666]">
                                    <span className="font-bold">Company:</span>{" "}
                                    {effectiveOrder?.agent?.company_name ||
                                      (data.meta_data as any)?.agent_company}
                                  </div>
                                )}
                                {agentFullName &&
                                creatorName &&
                                agentFullName.toLowerCase() !== creatorName.toLowerCase() ? (
                                  <>
                                    <div className="text-[14px] text-[#666666]">
                                      <span className="font-bold">Agent:</span> {agentFullName}
                                    </div>
                                    <div className="text-[14px] text-[#666666]">
                                      <span className="font-bold">{bookedOrOrderedLabel}:</span>{" "}
                                      {creatorName}
                                    </div>
                                  </>
                                ) : (
                                  (agentFullName || creatorName) && (
                                    <div className="text-[14px] text-[#666666]">
                                      <span className="font-bold">{bookedOrOrderedLabel}:</span>{" "}
                                      {agentFullName || creatorName}
                                    </div>
                                  )
                                )}
                                {(effectiveOrder?.agent?.email ||
                                  (data.meta_data as any)?.agent_email) && (
                                  <div className="flex items-center space-x-2.5">
                                    <Mail className="w-4 h-4 text-[#666666]" strokeWidth={1.5} />
                                    <a
                                      href={`mailto:${
                                        effectiveOrder?.agent?.email ||
                                        (data.meta_data as any)?.agent_email
                                      }`}
                                      className={`text-[14px] ${userType}-text hover:underline`}
                                    >
                                      {effectiveOrder?.agent?.email ||
                                        (data.meta_data as any)?.agent_email}
                                    </a>
                                  </div>
                                )}
                                {(effectiveOrder?.agent?.primary_phone ||
                                  (data.meta_data as any)?.agent_phone) && (
                                  <div className="flex items-center space-x-2.5">
                                    <Smartphone
                                      className="w-4 h-4 text-[#666666]"
                                      strokeWidth={1.5}
                                    />
                                    <a
                                      href={`tel:${
                                        effectiveOrder?.agent?.primary_phone ||
                                        (data.meta_data as any)?.agent_phone
                                      }`}
                                      className="text-[14px] text-[#666666] hover:underline"
                                    >
                                      {effectiveOrder?.agent?.primary_phone ||
                                        (data.meta_data as any)?.agent_phone}
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>

                            {(isPrintReq || isUpdateOrPrice) && (
                              <OrderServicesSlotsList
                                data={notif}
                                effectiveOrder={effectiveOrder}
                                loadedOrderServices={loadedOrderServices}
                                notifOrderUuid={notifOrderUuid}
                                effectiveListingId={effectiveListingId}
                                unapprovedServiceSet={unapprovedServiceSet}
                                formatTimeRange={formatTimeRange}
                              />
                            )}

                            {(effectiveOrder?.amount != null ||
                              (data.meta_data as any)?.amount != null ||
                              (effectiveOrder?.services &&
                                effectiveOrder.services.length > 0)) && (
                              <div className="bg-white p-3 border rounded-md flex items-center justify-between text-[14px]">
                                <span className="text-[#666666] font-bold">Order Total</span>
                                <span className={`${userType}-text font-semibold`}>
                                  $
                                  {Number(
                                    effectiveOrder?.amount ??
                                      (data.meta_data as any)?.amount ??
                                      (effectiveOrder?.services || []).reduce(
                                        (t: number, s: any) => t + Number(s.amount || 0),
                                        0
                                      )
                                  ).toFixed(2)}
                                </span>
                              </div>
                            )}

                            {(effectiveOrder?.created_at || data.order?.created_at) && (
                              <div className="bg-white p-3 border rounded-md text-[13px] text-[#666666]">
                                <span className="font-bold">Order Created:</span>{" "}
                                {format(
                                  new Date(
                                    effectiveOrder?.created_at || data.order!.created_at
                                  ),
                                  "MMM dd, yyyy h:mm a"
                                )}
                              </div>
                            )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="grid grid-cols-1 gap-y-[12px]">
                    {(effectiveOrder?.agent?.email || (data.meta_data as any)?.agent_email) && (
                      <div className="flex items-center space-x-[18px]">
                        <Mail
                          className="w-[24px] text-[#666666]"
                          strokeWidth={1}
                        />
                        <a
                          href={`mailto:${effectiveOrder?.agent?.email || (data.meta_data as any)?.agent_email}`}
                          className={`text-[15px] font-[400] ${userType}-text leading-[32px] hover:underline`}
                        >
                          {effectiveOrder?.agent?.email || (data.meta_data as any)?.agent_email}
                        </a>
                      </div>
                    )}
                    {(effectiveOrder?.agent?.primary_phone || (data.meta_data as any)?.agent_phone) && (
                      <div className="flex items-center space-x-[18px]">
                        <Smartphone
                          className="w-[24px] text-[#666666]"
                          strokeWidth={1}
                        />
                        <a
                          href={`tel:${effectiveOrder?.agent?.primary_phone || (data.meta_data as any)?.agent_phone}`}
                          className="text-[15px] font-[400] text-[#666666] leading-[32px] hover:underline"
                        >
                          {effectiveOrder?.agent?.primary_phone || (data.meta_data as any)?.agent_phone}
                        </a>
                      </div>
                    )}
                    {effectiveOrder?.agent?.secondary_phone && (
                      <div className="flex items-center space-x-[18px]">
                        <Phone
                          className="w-[24px] text-[#666666]"
                          strokeWidth={1}
                        />
                        <a
                          href={`tel:${effectiveOrder.agent.secondary_phone}`}
                          className="text-[15px] font-[400] text-[#666666] leading-[32px] hover:underline"
                        >
                          {effectiveOrder.agent.secondary_phone}
                        </a>
                      </div>
                    )}
                    {(effectiveOrder?.amount != null || (data.meta_data as any)?.amount != null) && (
                      <div>
                        <div className="text-[10px] text-[#8E8E8E] uppercase font-[700]">
                          Total
                        </div>
                        <p className="text-[15px] font-[400] text-[#666666]">
                          Price:{" "}
                          <span className={`${userType}-text font-semibold`}>
                            ${Number(effectiveOrder?.amount ?? (data.meta_data as any)?.amount).toFixed(2)}
                          </span>
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            {type === "subaccount" && (
              <div className="grid grid-cols-1 gap-y-[12px]">
                <div className="flex items-center space-x-[18px]">
                  <Mail className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span
                    className={`text-[15px] font-[400] ${userType}-text leading-[32px]`}
                  >
                    {data.primary_email}
                  </span>
                </div>
                <div className="flex items-center space-x-[18px]">
                  <Smartphone
                    className="w-[24px] text-[#666666]"
                    strokeWidth={1}
                  />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {data.primary_phone}
                  </span>
                </div>
                <div className="flex items-center space-x-[18px]">
                  <Phone className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {data.secondary_phone || "N/A"}
                  </span>
                </div>
                {/* <div className="text-[10px] text-[#8E8E8E] uppercase font-[700]">
                                Notes (Hidden from Agent)
                            </div>
                            <p className="text-[15px] font-[400] text-[#666666]">{data.notes || "No Notes"}</p> */}
              </div>
            )}

            {(type === "agent" || type === "listing") && (
              <div>
                <div className="text-[10px] text-[#8E8E8E] uppercase font-[700]">
                  Recent Activity
                </div>
                <p className="text-[15px] mt-[12px] font-[400] text-[#666666]">
                  {data.activity || "No records"}
                </p>
              </div>
            )}

            {type === "admin" && (
              <div>
                <div className="text-[10px] text-[#8E8E8E] uppercase font-[700]">
                  Access
                </div>
                <p className="text-[15px] font-[400] text-[#666666]">
                  {(() => {
                    const roles = (data as AdminData).roles || [];
                    const perms = (data as AdminData).permissions || [];
                    const names = perms.map(p => (p as any).name);
                    
                    const superAdmin = roles.find(r => 
                        r.name?.toLowerCase().includes("super") || 
                        String((r as any).id) === "1"
                    );
                    
                    const bookingAgent = roles.find(r => 
                        r.name?.toLowerCase().includes("book") || 
                        r.name?.toLowerCase().includes("agent") ||
                        String((r as any).id) === "3" || 
                        String((r as any).id) === "4"
                    );

                    let roleTitle = "Admin";
                    let sep = " - ";

                    if (superAdmin) {
                        roleTitle = "Super Admin";
                    } else if (bookingAgent) {
                        roleTitle = bookingAgent.name || "Booking Agent";
                        sep = " = ";
                    } else if (roles.length > 0) {
                        roleTitle = roles[0]?.name || "Admin";
                    }

                    return (roleTitle === "Super Admin") 
                        ? "Super Admin" 
                        : `${roleTitle}${sep}${names.join(", ")}`;
                  })()}
                </p>
              </div>
            )}
          </div>
          {/* Actions */}
        </CardContent>
        <CardFooter className="p-0 !mt-[40px]">
          {userType !== "vendor" && (
            <div className=" w-full flex justify-end gap-[10px] mr-[15px]">
              {type === "agent" && !hideEdit && (
                <Link
                  href={`/dashboard/agents/create/${data.uuid}`}
                  className={`bg-transparent ${userType}-border flex justify-center items-center ${userType}-text rounded-none w-[132px] h-[32px] ${userType}-button hover-${userType}-bg`}
                >
                  Edit
                </Link>
              )}
              {type === "subaccount" && !hideEdit && (
                <Link
                  href={`/dashboard/sub-accounts/create?agentId=${data.agent?.uuid}&subAccountId=${data.uuid}`}
                  className={`bg-transparent ${userType}-border flex justify-center items-center ${userType}-text rounded-none w-[132px] h-[32px] ${userType}-button hover-${userType}-bg`}
                >
                  Edit
                </Link>
              )}
              {type === "admin" && !hideEdit && (
                <Link
                  href={`/dashboard/admin/create/${data.uuid}`}
                  className={`bg-transparent ${userType}-border flex justify-center items-center ${userType}-text rounded-none w-[132px] h-[32px] ${userType}-button hover-${userType}-bg`}
                >
                  Edit
                </Link>
              )}

              {type === "listing" && !hideEdit && (
                <Link
                  href={`/dashboard/listings/create/${data.uuid}`}
                  className={`bg-transparent ${userType}-border flex justify-center items-center ${userType}-text rounded-none w-[132px] h-[32px] ${userType}-button hover-${userType}-bg`}
                >
                  Edit
                </Link>
              )}
              {type === "vendors" && !hideEdit && (
                <Link
                  href={`/dashboard/vendors/create/${data.uuid}`}
                  className={`bg-transparent ${userType}-border flex justify-center items-center ${userType}-text rounded-none w-[132px] h-[32px] ${userType}-button hover-${userType}-bg`}
                >
                  Edit
                </Link>
              )}

              {/* <Button
                            className="bg-[#4290E9] rounded-none text-white w-[132px] h-[32px] hover:bg-[#4290E9]"
                            onClick={() => setShowDialog(true)}
                            >
                            History
                            </Button> */}
            </div>
          )}
          {type === "listing" &&
            Array.isArray((data as Listings)?.orders) &&
            (data?.orders?.length ?? 0) > 0 && (
              <Link
                href={`/dashboard/file-manager/${(data as Listings)?.orders?.[0]?.uuid ?? ""}?listingId=${data.uuid}`}
                className={`bg-transparent ${userType}-border flex justify-center items-center ${userType}-text rounded-none w-[132px] h-[32px] ${userType}-button hover-${userType}-bg`}
              >
                Media
              </Link>
            )}
          {type === "notification" && (() => {
            const notif = data as NotificationData;
            const rawType = (notif.type || "").toLowerCase();
            const isPayment =
              notif.source === "AgentPayment" ||
              notif.source === "VendorPayment" ||
              rawType.includes("payment");
            const isPrintReq =
              notif.source === "PrintRequest" ||
              rawType.includes("print_request");
            const isMediaOrApproval =
              isApprovalNotification ||
              isServiceCompletedNotification ||
              isMediaUploadedNotification;

            let actionHref: string | null = null;
            let actionLabel = "";

            if (isPrintReq) {
              actionHref = "/dashboard/print-requests";
              actionLabel = "Open Print Requests";
            } else if (isPayment) {
              actionHref = userType === "vendor" ? "/dashboard/vendor-billing" : "/dashboard/billing";
              actionLabel = "View Billing";
            } else if (isMediaOrApproval && notifOrderUuid) {
              actionHref = `/dashboard/file-manager/${notifOrderUuid}${
                effectiveListingId ? `?listingId=${effectiveListingId}` : ""
              }`;
              actionLabel = "Open File Manager";
            } else if (notifOrderUuid) {
              actionHref = `/dashboard/orders/${notifOrderUuid}`;
              actionLabel = `Open Order${notifOrderId ? ` #${notifOrderId}` : ""}`;
            }

            if (!actionHref) return null;

            return (
              <div className="w-full flex justify-end px-1">
                <Link
                  href={actionHref}
                  className="bg-[#4290E9] hover:bg-[#357dd1] text-white flex justify-center items-center rounded-md px-4 h-[34px] text-[13px] font-semibold"
                >
                  {actionLabel}
                </Link>
              </div>
            );
          })()}
        </CardFooter>
        </div>
      </Card>
      <NotificationDialog
        open={showDialog}
        setOpen={setShowDialog}
        onConfirm={() => {
          setShowDialog(false);
        }}
        showAgain={false}
        toggleShowAgain={() => { }}
      />
    </>
  );
}

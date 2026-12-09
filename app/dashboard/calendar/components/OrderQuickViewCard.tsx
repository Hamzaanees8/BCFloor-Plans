import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Calendar,
  File,
  Mail,
  MapPin,
  Phone,
  Smartphone,
  X,
} from "lucide-react";
import React from "react";
import { CalanderVendor } from "./BigCalendar";
import dayjs from "dayjs";
import { Agent } from "@/lib/types";
import { Services } from "../../services/page";
import { Order } from "../../orders/page";
import { Button } from "@/components/ui/button";
import { useAppContext } from "@/app/context/AppContext";
import Link from "next/link";
import CancelOrderDialog, {
  CancelPreviewData,
} from "../../orders/components/CancelOrderDialog";
import RemoveServiceModal from "../../orders/components/RemoveServiceModal";
import VendorSwapReassignModal from "./VendorSwapReassignModal";
import { PreviewCancelService, CancelService } from "../../orders/orders";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { isPastBooking } from "@/lib/bookingUtils";

export type CalendarEvent = {
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  vendor_id?: string;
  service_id?: number;
  color_id?: number;
  order_id?: string | number;
  custom_duration?: number;
  custom_end_time?: string;
  buffer_minutes?: number;
  property_timezone?: string;
  vendor_timezone?: string;
  property_start_time?: string;
  property_end_time?: string;
};

type QuickViewCardProps = {
  data: CalendarEvent;
  onClose: () => void;
  setOpenDetails: (value: boolean) => void;
  vendorData: CalanderVendor[];
  agentData: Agent[];
  serviceData: Services[];
  orderData: Order[];
  refreshOrders?: () => void;
};

export default function OrderQuickViewCard({
  data,
  onClose,
  vendorData,
  serviceData,
  orderData,
  setOpenDetails,
  refreshOrders,
}: QuickViewCardProps) {
  const { userType } = useAppContext();
  const [showCancelServiceDialog, setShowCancelServiceDialog] =
    React.useState(false);
  const [cancelServicePreviewData, setCancelServicePreviewData] =
    React.useState<CancelPreviewData | null>(null);
  const [isCancelServiceLoading, setIsCancelServiceLoading] =
    React.useState(false);
  const [cancelTargetService, setCancelTargetService] = React.useState<{
    uuid: string;
    name: string;
  } | null>(null);
  const [showSwapModal, setShowSwapModal] = React.useState(false);
  const [showRemoveServiceModal, setShowRemoveServiceModal] = React.useState(false);
  const OrderVendor = vendorData?.find((vendor) => {
    return vendor.uuid == data.vendor_id;
  });
  const CurrentService = serviceData?.find((service) => {
    return service.id === Number(data.service_id);
  });
  const CurrentOrder = orderData?.find((order) => {
    return order.uuid === data.order_id;
  });

  const allNotes = Array.isArray(CurrentOrder?.notes)
    ? CurrentOrder.notes
    : typeof CurrentOrder?.notes === "string"
      ? JSON.parse(CurrentOrder.notes)
      : [];

  const agentNotes = allNotes.filter(
    (note: any) =>
      note.internal === "false" ||
      note.is_internal === false ||
      (!note.internal && !note.is_internal),
  );
  const internalNotes = allNotes.filter(
    (note: any) => note.internal === "true" || note.is_internal === true,
  );

  const orderMeta = React.useMemo(() => {
    if (!CurrentOrder?.meta) return null;
    if (typeof CurrentOrder.meta === "string") {
      try {
        return JSON.parse(CurrentOrder.meta);
      } catch {
        return null;
      }
    }
    return CurrentOrder.meta;
  }, [CurrentOrder?.meta]);

  const floorplanAreas = orderMeta?.floorplan_areas;
  const floorplanNotes = orderMeta?.floorplan_notes;

  const serviceOptions = CurrentOrder?.services?.find((service) => {
    return service.service.uuid == CurrentService?.uuid;
  });

  const queryParams = new URLSearchParams();
  if (CurrentOrder?.property?.uuid)
    queryParams.append("listingId", CurrentOrder.property.uuid);
  if (CurrentService?.uuid)
    queryParams.append("serviceId", CurrentService.uuid);
  const queryString = queryParams.toString();
  const fileManagerHref = `/dashboard/file-manager/${CurrentOrder?.uuid}${queryString ? `?${queryString}` : ""}`;

  const isPast = isPastBooking(CurrentOrder);

  const isPaid = serviceOptions?.payment_status?.toUpperCase() === "PAID";

  const showCancelButton =
    !!CurrentOrder &&
    CurrentOrder.order_status !== "Cancelled" &&
    (userType === "admin" || (userType === "agent" && !isPast));

  const showRemoveButton =
    userType === "admin" &&
    !!CurrentOrder &&
    CurrentOrder.order_status !== "Cancelled" &&
    !isPaid &&
    !!serviceOptions;

  const handleCancelServiceClick = async () => {
    const token = localStorage.getItem("token");
    if (!token || !CurrentOrder || !CurrentService) return;

    if (!serviceOptions?.uuid) {
      toast.error("Service booking not found in this order.");
      return;
    }

    setIsCancelServiceLoading(true);
    setCancelTargetService({
      uuid: serviceOptions.uuid,
      name: CurrentService.name || "",
    });

    try {
      const data = await PreviewCancelService(
        CurrentOrder.uuid,
        serviceOptions.uuid,
        token,
      );
      setCancelServicePreviewData(data.data);
    } catch {
      setCancelServicePreviewData({
        order_uuid: CurrentOrder.uuid,
        service_uuid: serviceOptions.uuid,
        can_cancel: true,
        is_free: false,
        cancellation_fee: 0,
        total_paid: parseFloat(CurrentOrder.paid_amount || "0"),
        expected_refund: 0,
        threshold_hours: 0,
        fee_percentage: 0,
        booking_datetime:
          CurrentOrder.slots?.[0]?.date || new Date().toISOString(),
        deadline: "",
        timezone: "",
        message: "Cancellation for past service",
      });
    } finally {
      setIsCancelServiceLoading(false);
      setShowCancelServiceDialog(true);
    }
  };

  const handleCancelService = async (reason?: string) => {
    const token = localStorage.getItem("token");
    if (!token || !CurrentOrder || !cancelTargetService) return;
    const statusUpper = (CurrentOrder.payment_status || "")
      .toUpperCase()
      .trim();
    const paidAmt = parseFloat(String(CurrentOrder.paid_amount || "0"));
    if (
      statusUpper === "PAID" ||
      statusUpper === "PARTIALLY_PAID" ||
      statusUpper === "PARTIAL" ||
      statusUpper === "PARTIALLY PAID" ||
      (!isNaN(paidAmt) && paidAmt > 0)
    ) {
      toast.error(
        "You cannot cancel a paid order. You can only refund the order.",
      );
      return;
    }

    setIsCancelServiceLoading(true);
    try {
      await CancelService(
        CurrentOrder.uuid,
        cancelTargetService.uuid,
        token,
        reason,
      );
      toast.success("Service cancelled successfully");
      if (refreshOrders) {
        refreshOrders();
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to cancel service",
      );
    } finally {
      setIsCancelServiceLoading(false);
    }
  };

  return (
    <Card
      className="w-full sm:w-[405px] font-alexandria p-4 border-[1px] border-[#BBBBBB] rounded-none space-y-4 fixed right-0 z-50 overflow-y-auto flex flex-col justify-between"
      style={{
        top: "var(--env-banner-height, 0px)",
        height: "calc(100vh - var(--env-banner-height, 0px))",
        maxHeight: "calc(100vh - var(--env-banner-height, 0px))",
        backgroundColor: `var(--${userType}-page-bg, #EEEEEE)`,
      }}
    >

      <CardContent className="flex flex-col gap-[12px] p-0 custom-scrollbar">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-[24px] font-[400] text-[#666666] leading-8">
            Appointment Quick View
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-[auto_1fr] gap-x-3 items-start">
          <div className="text-[24px] font-[400] text-[#666666] font-alexandria">
            {CurrentService?.name}
          </div>
        </div>

        <div className="space-y-2 text-sm overflow-auto custom-scrollbar">
          <p
            className={`text-[15px] font-[400] leading-[32px] ${userType}-text`}
          >
            <span className="text-[#666666] mr-1">Agent:</span>
{userType === "admin" ? (
              <Link
                className="hover:underline"
                href={`/dashboard/agents/create/${CurrentOrder?.agent?.uuid}`}
              >
                {CurrentOrder?.agent?.first_name}{" "}
                {CurrentOrder?.agent?.last_name}
              </Link>
            ) : (
              <span>
                {CurrentOrder?.agent?.first_name}{" "}
                {CurrentOrder?.agent?.last_name}
              </span>
            )}
          </p>
          <p
            className={` text-[15px] font-[400] leading-[32px] ${userType}-text`}
          >
            <span className="text-[#666666] mr-1">Vendor:</span>
{userType === "admin" ? (
              <Link
                className="hover:underline"
                href={`/dashboard/vendors/create/${OrderVendor?.uuid}`}
              >
                {OrderVendor?.first_name} {OrderVendor?.last_name}
              </Link>
            ) : (
              <span>
                {" "}
                {OrderVendor?.first_name} {OrderVendor?.last_name}
              </span>
            )}
          </p>
          {/* <p className="hover:underline text-[15px] font-[400] text-[#666666] leading-[32px]">
                        <span className="text-[#666666]">Time:</span>  {`${dayjs(new Date(data.start)).format('hh:mm A')} - ${dayjs(new Date(data.end)).format('hh:mm A')}`}
                    </p> */}
          <div className="flex items-center space-x-[18px]">
            <MapPin className="w-[24px] text-[#666666]" strokeWidth={1} />
            <a
              className={`hover:underline text-[15px] font-[400] leading-[32px] ${userType}-text`}
              href={`https://www.google.com/maps?q=${CurrentOrder?.property_address + "," + CurrentOrder?.property_location}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {CurrentOrder?.property_address},{" "}
              {CurrentOrder?.property_location}
            </a>
          </div>

          <div className="flex items-center space-x-[18px]">
            <File className="w-[24px] text-[#666666]" strokeWidth={1} />
            <Link
              href={`/dashboard/orders/${CurrentOrder?.uuid}`}
              className={`hover:underline text-[15px] font-[400] leading-[32px] ${userType}-text`}
            >
              Order #{CurrentOrder?.id}
            </Link>
          </div>
          <div className="flex  items-start space-x-[18px]">
            <Calendar
              className="w-[24px] mt-[7px] text-[#666666]"
              strokeWidth={1}
            />
            <div className="flex flex-col">
              <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                {dayjs(CurrentOrder?.created_at).format("MMMM, DD, YYYY")}
              </span>
              <span className="text-[#666666] ml-0">{`${dayjs(new Date(data.start)).format("hh:mm A")} - ${dayjs(new Date(data.end)).format("hh:mm A")}`}</span>
              {data.property_timezone && data.vendor_timezone && data.property_timezone !== data.vendor_timezone && (
                <span className="text-[12px] text-amber-700 font-medium">
                  Property Local: {dayjs(`2000-01-01 ${data.property_start_time}`).isValid() ? dayjs(`2000-01-01 ${data.property_start_time}`).format("hh:mm A") : data.property_start_time?.slice(0, 5)} – {dayjs(`2000-01-01 ${data.property_end_time}`).isValid() ? dayjs(`2000-01-01 ${data.property_end_time}`).format("hh:mm A") : data.property_end_time?.slice(0, 5)} ({data.property_timezone.split('/')[1]?.replace(/_/g, ' ') || data.property_timezone})
                </span>
              )}
              {data.custom_duration ? (
                <span className="text-[12px] text-blue-600 font-semibold mt-0.5">
                  Duration: {Math.floor(data.custom_duration / 60) > 0 ? `${Math.floor(data.custom_duration / 60)}h ` : ''}{data.custom_duration % 60}m (Overridden)
                </span>
              ) : null}
              {data.buffer_minutes ? (
                <span className="text-[12px] text-gray-500 font-medium">
                  Buffer / Travel: {data.buffer_minutes}m
                </span>
              ) : null}
            </div>
          </div>
          {userType !== "agent" && (
            <>
              <div className="flex items-center space-x-[18px]">
                <Mail className="w-[24px] text-[#666666]" strokeWidth={1} />
                <span
                  className={`hover:underline text-[15px] font-[400] leading-[32px] ${userType}-text`}
                >
                  {OrderVendor?.email}
                </span>
              </div>
              {OrderVendor?.primary_phone && (
                <div className="flex items-center space-x-[18px]">
                  <Phone className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {OrderVendor?.primary_phone}
                  </span>
                </div>
              )}
              {OrderVendor?.secondary_phone && (
                <div className="flex items-center space-x-[18px]">
                  <Smartphone className="w-[24px] text-[#666666]" strokeWidth={1} />
                  <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
                    {OrderVendor?.secondary_phone}
                  </span>
                </div>
              )}
            </>
          )}
          <div className="grid grid-cols-1 gap-y-[0px]">
            <span className="text-[#8E8E8E] text-[10px] font-[700]">
              Service
            </span>
            <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
              {CurrentService?.name}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-y-[0px]">
            <span className="text-[#8E8E8E] text-[10px] font-[700]">
              Service Option
            </span>
            <span className="text-[15px] font-[400] text-[#666666] leading-[32px]">
              {serviceOptions?.option?.title}
            </span>
          </div>
          {floorplanAreas && Array.isArray(floorplanAreas) && floorplanAreas.length > 0 && (
            <div className="grid grid-cols-1 gap-y-[2px] p-2.5 bg-blue-50/70 border border-blue-200 rounded-md my-1">
              <span className="text-blue-900 text-[11px] font-[700] uppercase tracking-wide">
                📐 Other Areas to Measure
              </span>
              <span className="text-[13px] font-medium text-blue-800 leading-snug">
                {floorplanAreas.join(", ")}
              </span>
              {floorplanNotes && (
                <span className="text-[12px] text-blue-700 italic mt-0.5">
                  Note: {floorplanNotes}
                </span>
              )}
            </div>
          )}
          {userType === "admin" ? (
            <>
              <div className="grid grid-cols-1 gap-y-[0px]">
                <span className="text-[#8E8E8E] text-[10px] font-[700]">
                  Notes viewable by agent
                </span>
                {agentNotes.length > 0 ? (
                  agentNotes.map((note: { note: string }, idx: number) => (
                    <span
                      key={idx}
                      className="text-[15px] font-[400] text-[#666666] leading-[32px]"
                    >
                      {note.note}
                    </span>
                  ))
                ) : (
                  <span className="text-[15px] font-[400] text-[#8E8E8E] italic leading-[32px]">
                    No agent notes
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-y-[0px] mt-2">
                <span className="text-[#8E8E8E] text-[10px] font-[700]">
                  Internal notes not viewable by agent
                </span>
                {internalNotes.length > 0 ? (
                  internalNotes.map((note: { note: string }, idx: number) => (
                    <span
                      key={idx}
                      className="text-[15px] font-[400] text-[#666666] leading-[32px]"
                    >
                      <span className="text-[10px] bg-[#E06D5E] text-white px-2 py-0.5 rounded-full uppercase mr-2 relative -top-0.5">
                        Internal
                      </span>
                      {note.note}
                    </span>
                  ))
                ) : (
                  <span className="text-[15px] font-[400] text-[#8E8E8E] italic leading-[32px]">
                    No internal notes
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 gap-y-[0px]">
              <span className="text-[#8E8E8E] text-[10px] font-[700]">
                Notes
              </span>
              {agentNotes.length > 0 ? (
                agentNotes.map((note: { note: string }, idx: number) => (
                  <span
                    key={idx}
                    className="text-[15px] font-[400] text-[#666666] leading-[32px]"
                  >
                    {note.note}
                  </span>
                ))
              ) : (
                <span className="text-[15px] font-[400] text-[#8E8E8E] italic leading-[32px]">
                  No notes
                </span>
              )}
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="p-0 mt-10">
        <div className="w-full grid grid-cols-2 gap-[10px]">
          <Link
            href={fileManagerHref}
            className={`${userType}-bg border-[1px] text-[14px] flex justify-center items-center ${userType}-border text-[#fff] rounded-none w-full h-[32px] hover:text-white hover:brightness-110`}
          >
            Manage Media
          </Link>
          {userType === "admin" && (
            <Button
              onClick={() => setShowSwapModal(true)}
              className={`bg-transparent border-[1px] text-[14px] flex justify-center items-center ${userType}-border ${userType}-text hover:text-white rounded-none w-full h-[32px] hover-${userType}-bg ${userType}-button`}
            >
              Reassign / Swap
            </Button>
          )}
          <Button
            onClick={() => {
              setOpenDetails(true);
            }}
            className={`bg-transparent border-[1px] text-[14px] flex justify-center items-center ${userType}-border ${userType}-text hover:text-white rounded-none w-full h-[32px] hover-${userType}-bg ${userType}-button`}
          >
            Detail View
          </Button>

          {showCancelButton && (
            <Button
              onClick={handleCancelServiceClick}
              disabled={isCancelServiceLoading}
              className={`bg-transparent border-[1px] text-[14px] flex justify-center items-center ${userType}-border text-red-500 hover:text-white rounded-none w-full h-[32px] hover:bg-red-500 hover:border-red-500`}
            >
              {isCancelServiceLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                "Cancel Service"
              )}
            </Button>
          )}

          {showRemoveButton && (
            <Button
              onClick={() => setShowRemoveServiceModal(true)}
              className="bg-red-50 border-[1px] border-red-300 text-[14px] flex justify-center items-center text-red-700 hover:text-white rounded-none w-full h-[32px] hover:bg-red-600 hover:border-red-600 font-semibold"
            >
              Remove Service
            </Button>
          )}
        </div>
      </CardFooter>

      {showRemoveServiceModal && CurrentOrder && serviceOptions && (
        <RemoveServiceModal
          isOpen={showRemoveServiceModal}
          onClose={() => setShowRemoveServiceModal(false)}
          orderUuid={CurrentOrder.uuid}
          serviceUuid={serviceOptions.uuid}
          serviceName={CurrentService?.name || serviceOptions.optionName || "Service"}
          servicePrice={parseFloat(serviceOptions.amount || "0")}
          onSuccess={() => {
            refreshOrders?.();

          }}
        />
      )}

      {showCancelServiceDialog && CurrentOrder && (
        <CancelOrderDialog
          open={showCancelServiceDialog}
          onOpenChange={setShowCancelServiceDialog}
          orderData={CurrentOrder}
          isLoading={isCancelServiceLoading}
          previewData={cancelServicePreviewData}
          mode="service"
          targetName={cancelTargetService?.name}
          onConfirm={handleCancelService}
        />
      )}

      {showSwapModal && CurrentOrder && CurrentService && (
        <VendorSwapReassignModal
          open={showSwapModal}
          onClose={() => setShowSwapModal(false)}
          currentOrder={CurrentOrder}
          currentService={CurrentService}
          vendors={vendorData}
          allOrders={orderData}
          refreshOrders={refreshOrders}
        />
      )}
    </Card>
  );
}

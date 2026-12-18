"use client";
import React from "react";
import Link from "next/link";
import { Clock, ExternalLink, FolderOpen } from "lucide-react";
import { NotificationData } from "@/lib/types";

interface Props {
  data: NotificationData;
  effectiveOrder: any;
  loadedOrderServices: any[];
  notifOrderUuid: string | null;
  effectiveListingId: string | null;
  unapprovedServiceSet: Set<string>;
  formatTimeRange: (start: string, end: string) => string;
}

export default function OrderServicesSlotsList({
  data,
  effectiveOrder,
  loadedOrderServices,
  notifOrderUuid,
  effectiveListingId,
  unapprovedServiceSet,
  formatTimeRange,
}: Props) {
  const liveServices: any[] =
    effectiveOrder?.services?.length > 0
      ? effectiveOrder.services
      : (data.order?.services?.length ?? 0) > 0
        ? data.order.services
        : loadedOrderServices;

  const snapshotServices = data.meta_data?.services_snapshot || [];

  if (liveServices.length > 0) {
    const allSlots: any[] = effectiveOrder?.slots || data.order?.slots || [];

    return (
      <div className="bg-white p-3 border rounded-md">
        <div className="text-[12px] text-[#8E8E8E] uppercase font-[700] mb-3">
          Services &amp; Slots ({liveServices.length})
        </div>
        <div className="space-y-4">
          {liveServices.map((service: any, idx: number) => {
            const serviceSlots = allSlots.filter(
              (slot: any) => slot.service_id == service.service_id
            );
            const targetServiceId =
              service.service?.uuid || service.uuid || service.service_id;
            const isThisServiceUnapproved =
              (service.service?.uuid && unapprovedServiceSet.has(service.service.uuid)) ||
              (service.uuid && unapprovedServiceSet.has(service.uuid)) ||
              unapprovedServiceSet.has(String(service.service_id)) ||
              unapprovedServiceSet.has(String(service.service?.id));

            const serviceSpecificUrl = notifOrderUuid
              ? `/dashboard/file-manager/${notifOrderUuid}?${new URLSearchParams({
                  ...(effectiveListingId ? { listingId: String(effectiveListingId) } : {}),
                  ...(targetServiceId ? { serviceId: String(targetServiceId) } : {}),
                }).toString()}`
              : null;

            return (
              <div
                key={idx}
                className={`border-b last:border-b-0 pb-3 last:pb-0 ${
                  isThisServiceUnapproved
                    ? "bg-amber-50/70 p-2 rounded border border-amber-300"
                    : ""
                }`}
              >
                <div className="text-[15px] font-[500] text-[#666666] flex justify-between items-start flex-wrap gap-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>{service.service?.name || "Service"}</span>
                    {isThisServiceUnapproved && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900 border border-amber-400">
                        <Clock className="w-2.5 h-2.5 text-amber-700 shrink-0" />
                        Needs Approval
                      </span>
                    )}
                  </div>
                  {service.amount != null && (
                    <span className="font-semibold">
                      ${Number(service.amount).toFixed(2)}
                    </span>
                  )}
                </div>
                {service.option?.title && (
                  <div className="text-[13px] text-[#8E8E8E] mb-1">
                    Option: {service.option.title}
                  </div>
                )}
                {serviceSpecificUrl && (
                  <div className="mt-1 mb-1.5">
                    <Link
                      href={serviceSpecificUrl}
                      className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer ${
                        isThisServiceUnapproved ? "text-amber-800" : "text-[#4290E9]"
                      }`}
                      title={`Open ${service.service?.name || "Service"} in File Manager`}
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Open in File Manager</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </Link>
                  </div>
                )}
                {serviceSlots.length > 0 ? (
                  <div className="space-y-2 mt-2">
                    {serviceSlots.map((slot: any, sIdx: number) => (
                      <div
                        key={slot.uuid || sIdx}
                        className="text-[14px] text-[#666666] pl-2 border-l-2 border-[#E4E4E4]"
                      >
                        {slot.vendor && (
                          <div>
                            <span className="font-medium">Vendor:</span>{" "}
                            {slot.vendor.first_name} {slot.vendor.last_name}
                          </div>
                        )}
                        {slot.date && (
                          <div>
                            <span className="font-medium">Date:</span> {slot.date}
                          </div>
                        )}
                        {(slot.start_time || slot.end_time) && (
                          <div>
                            <span className="font-medium">Time:</span>{" "}
                            {formatTimeRange(slot.start_time ?? "", slot.end_time ?? "")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[13px] text-[#8E8E8E] italic mt-1 pl-2">
                    No slot scheduled yet.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (snapshotServices.length > 0) {
    return (
      <div className="bg-white p-3 border rounded-md">
        <div className="text-[12px] text-[#8E8E8E] uppercase font-[700] mb-3">
          Booked Services ({snapshotServices.length})
        </div>
        <div className="space-y-3">
          {snapshotServices.map((svc, idx) => (
            <div key={idx} className="border-b last:border-b-0 pb-2.5 last:pb-0">
              <div className="flex justify-between text-[14px] font-medium text-[#333333]">
                <span>{svc.service_name}</span>
                <span>${Number(svc.amount || 0).toFixed(2)}</span>
              </div>
              {svc.option_title && (
                <div className="text-[12px] text-[#8E8E8E]">
                  Option: {svc.option_title}
                </div>
              )}
              {svc.slots && svc.slots.length > 0 && (
                <div className="mt-1.5 space-y-1 pl-2 border-l-2 border-[#E4E4E4] text-[13px] text-[#666666]">
                  {svc.slots.map((slot, sIdx) => (
                    <div key={sIdx}>
                      {slot.vendor_name && <span className="font-medium">{slot.vendor_name} · </span>}
                      {slot.date}
                      {slot.start_time
                        ? ` · ${formatTimeRange(slot.start_time, slot.end_time ?? "")}`
                        : ""}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (data.meta_data?.service_name || data.meta_data?.date) {
    return (
      <div className="bg-white p-3 border rounded-md">
        <div className="text-[12px] text-[#8E8E8E] uppercase font-[700] mb-2">
          Scheduled Service
        </div>
        <div className="space-y-1.5 text-[14px] text-[#666666]">
          {data.meta_data?.service_name && (
            <div className="font-medium text-[#333333]">{data.meta_data.service_name}</div>
          )}
          {data.meta_data?.date && (
            <div>
              <span className="font-medium">Date:</span> {data.meta_data.date}
            </div>
          )}
          {(data.meta_data?.start_time || data.meta_data?.end_time) && (
            <div>
              <span className="font-medium">Time:</span>{" "}
              {formatTimeRange(data.meta_data.start_time ?? "", data.meta_data.end_time ?? "")}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}

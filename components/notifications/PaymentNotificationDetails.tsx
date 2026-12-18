"use client";
import React from "react";
import { format } from "date-fns";
import { NotificationData } from "@/lib/types";

interface Props {
  data: NotificationData;
  userType: string;
}

const formatMoney = (val: unknown) => `$${Number(val || 0).toFixed(2)}`;

export default function PaymentNotificationDetails({ data, userType }: Props) {
  const meta = data.meta_data || {};
  const paymentAfter = data.diff_data?.payment_details?.after;
  const summary = meta.payment_summary;
  const currency = summary?.currency || meta.currency || "CAD";

  const rawServices = Array.isArray(meta.services) ? meta.services : [];
  const lineServices = rawServices.filter(
    (s) =>
      !s.is_discount &&
      Number(s.amount ?? 0) >= 0 &&
      !(s.service_name || "").toLowerCase().includes("coupon")
  );
  const discounts = rawServices.filter(
    (s) =>
      s.is_discount ||
      Number(s.amount ?? 0) < 0 ||
      (s.service_name || "").toLowerCase().includes("coupon")
  );

  const paidNow = summary?.paid_this_transaction ?? Number(meta.amount || paymentAfter?.amount || 0);
  const orderTotal = summary?.order_total;
  const totalPaidToDate = summary?.total_paid_to_date;
  const remainingBalance = summary?.remaining_balance;
  const isPaidInFull =
    remainingBalance != null ? remainingBalance <= 0.009 : summary?.payment_status_label === "Paid in Full";

  const renderStatusBadge = (status?: string) => {
    switch (status) {
      case "paid_now":
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Paid Now
          </span>
        );
      case "previously_paid":
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            Paid Earlier
          </span>
        );
      case "unpaid":
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            Unpaid
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="grid grid-cols-1 gap-y-[12px]">
      {/* Header Info */}
      <div className="flex flex-col gap-[4px] mb-1">
        <span className="text-[14px] text-[#666666]">
          <span className="font-bold">Payment Type:</span>{" "}
          {data.source === "AgentPayment" ? "Agent Payment" : "Vendor Payment"}
          {meta.payment_scope ? ` · ${meta.payment_scope}` : ""}
        </span>
        <span className="text-[14px] text-[#666666]">
          <span className="font-bold">Date:</span>{" "}
          {meta.timestamp
            ? format(new Date(meta.timestamp), "MMM dd, yyyy h:mm a")
            : data.created_at
              ? format(new Date(data.created_at), "MMM dd, yyyy h:mm a")
              : "N/A"}
        </span>
      </div>

      {/* Financial Summary Card */}
      <div className="bg-white p-3 border rounded-md space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[#8E8E8E] uppercase font-[700]">
            Payment Summary
          </span>
          {summary?.payment_status_label && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                isPaidInFull
                  ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                  : "bg-amber-100 text-amber-800 border-amber-200"
              }`}
            >
              {summary.payment_status_label}
            </span>
          )}
        </div>

        <div className="space-y-1.5 text-[14px]">
          {data.source === "VendorPayment" && (
            <div className="flex justify-between">
              <span className="text-[#666666]">Vendor:</span>
              <span className={`${userType}-text font-medium`}>
                {meta.vendor_name || "Unknown"}
              </span>
            </div>
          )}
          {data.source === "AgentPayment" && (
            <div className="flex justify-between">
              <span className="text-[#666666]">Agent:</span>
              <span className={`${userType}-text font-medium`}>
                {meta.agent_name || "Unknown"}
              </span>
            </div>
          )}

          {orderTotal != null && (
            <div className="flex justify-between pt-1.5 border-t">
              <span className="text-[#666666]">Order Total:</span>
              <span className="text-[#333333] font-medium">
                {formatMoney(orderTotal)} {currency}
              </span>
            </div>
          )}

          <div className="flex justify-between items-center pt-1.5 border-t">
            <span className="text-[#333333] font-bold">Paid Now:</span>
            <span className="text-emerald-700 font-bold text-base">
              {formatMoney(paidNow)} {currency}
            </span>
          </div>

          {totalPaidToDate != null && totalPaidToDate !== paidNow && (
            <div className="flex justify-between">
              <span className="text-[#666666]">Total Paid to Date:</span>
              <span className="text-[#333333] font-medium">
                {formatMoney(totalPaidToDate)} {currency}
              </span>
            </div>
          )}

          {remainingBalance != null && (
            <div className="flex justify-between pt-1.5 border-t">
              <span className="text-[#666666] font-semibold">Remaining Balance:</span>
              <span
                className={`font-bold ${
                  isPaidInFull ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {formatMoney(remainingBalance)} {currency}
              </span>
            </div>
          )}

          <div className="flex justify-between pt-1.5 border-t">
            <span className="text-[#666666]">Method:</span>
            <span className="text-[#666666]">{meta.payment_method || "N/A"}</span>
          </div>

          {paymentAfter?.status && (
            <div className="flex justify-between">
              <span className="text-[#666666]">Status:</span>
              <span
                className={`font-medium ${
                  paymentAfter.status === "Payment Transferred" ||
                  paymentAfter.status === "Payment Received"
                    ? "text-emerald-600"
                    : "text-amber-600"
                }`}
              >
                {paymentAfter.status}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Services Breakdown */}
      {lineServices.length > 0 && (
        <div className="bg-white p-3 border rounded-md">
          <div className="text-[12px] text-[#8E8E8E] uppercase font-[700] mb-2.5">
            Services ({lineServices.length})
          </div>
          <div className="space-y-2">
            {lineServices.map((service, idx) => (
              <div
                key={service.uuid || `${service.service_id}-${idx}`}
                className="flex justify-between items-start gap-2 text-[14px] pb-2 border-b last:border-b-0 last:pb-0"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`${userType}-text font-medium`}>
                      {service.service_name}
                    </span>
                    {renderStatusBadge(service.service_payment_status)}
                  </div>
                  {service.option_title && (
                    <p className="text-[12px] text-[#8E8E8E] mt-0.5">
                      {service.option_title}
                    </p>
                  )}
                </div>
                <span className="text-[#333333] font-semibold shrink-0">
                  {formatMoney(service.amount)}
                </span>
              </div>
            ))}
          </div>

          {discounts.length > 0 && (
            <div className="mt-2.5 pt-2 border-t space-y-1">
              {discounts.map((d, idx) => (
                <div
                  key={d.uuid || `discount-${idx}`}
                  className="flex justify-between items-center text-[13px] text-emerald-700"
                >
                  <span>{d.service_name}</span>
                  <span className="font-medium">{formatMoney(d.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Brief Note */}
      {(data.description || data.Subject) && (
        <div className="bg-white p-3 border rounded-md">
          <div className="text-[10px] text-[#8E8E8E] uppercase font-[700] mb-1">
            Summary
          </div>
          <p className="text-[14px] text-[#666666]">
            {data.description || data.Subject}
          </p>
        </div>
      )}
    </div>
  );
}

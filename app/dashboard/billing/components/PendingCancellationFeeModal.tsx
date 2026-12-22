"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Calendar, CreditCard, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";

export interface PendingFeeInvoiceItem {
  uuid: string;
  invoice_number: string;
  order_id: number;
  order_uuid?: string | null;
  agent_uuid?: string | null;
  service_name?: string | null;
  description?: string | null;
  cancelled_at?: string | null;
  currency?: string;
  total: number;
  paid_amount: number;
  remaining: number;
}

interface PendingCancellationFeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pendingFees: PendingFeeInvoiceItem[];
  message?: string;
  fallbackAgentUuid?: string | null;
  onViewInvoice: (fee: PendingFeeInvoiceItem) => void;
}

function formatDateTime(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(d);
  } catch {
    return null;
  }
}

export function PendingCancellationFeeModal({
  open,
  onOpenChange,
  pendingFees,
  message,
  fallbackAgentUuid,
  onViewInvoice,
}: PendingCancellationFeeModalProps) {
  const [payingUuid, setPayingUuid] = useState<string | null>(null);

  const handlePayFee = async (fee: PendingFeeInvoiceItem) => {
    setPayingUuid(fee.uuid);
    try {
      let returnUrl = "/dashboard/billing";
      if (typeof window !== "undefined") {
        const parsed = new URL(window.location.href);
        parsed.searchParams.delete("session_id");
        returnUrl = parsed.toString();
      }

      const response = await api.post("/agent/pay/create-session", {
        agent_uuid: fee.agent_uuid || fallbackAgentUuid || "",
        url: returnUrl,
        amount: fee.remaining > 0 ? fee.remaining : fee.total,
        currency: (fee.currency || "cad").toLowerCase(),
        order_id: fee.order_id,
        invoice_uuid: fee.uuid,
        description: `Late Cancellation Fee - Invoice #${fee.invoice_number}`,
        payment_type: "full",
      });

      const checkoutUrl =
        response.data?.url || response.data?.data?.url || response.data?.checkout_url;

      if (response.data?.success && checkoutUrl) {
        toast.success("Redirecting to Stripe payment...");
        window.location.href = checkoutUrl;
        return;
      }

      toast.error(response.data?.message || "Failed to initiate payment session.");
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to initiate payment session.";
      toast.error(msg);
    } finally {
      setPayingUuid(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-[95vw] p-6 bg-white rounded-xl shadow-2xl border border-amber-200 font-alexandria">
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-2.5 text-amber-700">
            <div className="p-2 rounded-full bg-amber-100 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <DialogTitle className="text-lg font-semibold text-[#1F2937]">
              Pending Cancellation Fee Required
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm text-[#4B5563]">
            {message ||
              "You have a pending late cancellation fee. Please pay it before paying this service or other invoices."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 max-h-[340px] overflow-y-auto space-y-3 pr-1">
          {pendingFees.map((fee) => {
            const formattedDate = formatDateTime(fee.cancelled_at);
            const isPayingThis = payingUuid === fee.uuid;
            const amount = fee.remaining > 0 ? fee.remaining : fee.total;

            return (
              <div
                key={fee.uuid}
                className="rounded-lg border border-gray-200 bg-gray-50/80 p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">
                      {fee.service_name || "Late Cancellation Fee"}
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Order #{fee.order_id} • Invoice {fee.invoice_number}
                    </p>
                    {formattedDate && (
                      <p className="text-xs text-[#6B7280] mt-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>Cancelled: {formattedDate}</span>
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold text-[#DC2626]">
                      ${amount.toFixed(2)}
                    </p>
                    <p className="text-[10px] uppercase tracking-wide text-[#6B7280]">
                      {(fee.currency || "CAD").toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onViewInvoice(fee)}
                    disabled={payingUuid !== null}
                    className="h-8 text-xs gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Fee Invoice
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handlePayFee(fee)}
                    disabled={payingUuid !== null}
                    className="h-8 text-xs gap-1.5 bg-[#4290E9] hover:bg-[#357AD0] text-white cursor-pointer"
                  >
                    {isPayingThis ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Redirecting...
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-3.5 h-3.5" />
                        Pay Fee
                      </>
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={payingUuid !== null}
            className="text-xs cursor-pointer"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

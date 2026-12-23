"use client";

import React, { useEffect, useState } from "react";
import {
  PendingCancellationFeeModal,
  PendingFeeInvoiceItem,
} from "@/app/dashboard/billing/components/PendingCancellationFeeModal";
import InvoiceModal from "@/app/dashboard/invoice/components/InvoiceModal";

export function PendingCancellationFeeHost() {
  const [modalState, setModalState] = useState<{
    pendingFees: PendingFeeInvoiceItem[];
    message?: string;
    agentUuid?: string | null;
  } | null>(null);
  const [viewInvoiceUuid, setViewInvoiceUuid] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (Array.isArray(detail?.pendingFees) && detail.pendingFees.length > 0) {
        setModalState({
          pendingFees: detail.pendingFees,
          message: detail.message,
          agentUuid: detail.agentUuid || null,
        });
      }
    };

    window.addEventListener("bcfloor:pending-cancellation-fee", handler);
    return () => {
      window.removeEventListener("bcfloor:pending-cancellation-fee", handler);
    };
  }, []);

  return (
    <>
      <PendingCancellationFeeModal
        open={Boolean(modalState)}
        onOpenChange={(open) => !open && setModalState(null)}
        pendingFees={modalState?.pendingFees || []}
        message={modalState?.message}
        fallbackAgentUuid={modalState?.agentUuid}
        onViewInvoice={(fee) => {
          setModalState(null);
          setViewInvoiceUuid(fee.uuid);
        }}
      />

      {viewInvoiceUuid && (
        <InvoiceModal
          uuid={viewInvoiceUuid}
          isOpen={Boolean(viewInvoiceUuid)}
          onClose={() => setViewInvoiceUuid(null)}
        />
      )}
    </>
  );
}

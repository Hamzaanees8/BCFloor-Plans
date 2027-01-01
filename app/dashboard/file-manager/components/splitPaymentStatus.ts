export interface SplitServicePaymentState {
  isSplitOrder: boolean;
  /**
   * True when the current agent's own share for this service is paid
   * (even if the other party's split or a transferred co-agent invoice is still unpaid).
   */
  isOwnSharePaid: boolean;
  /**
   * Short helper message to display directly below the payment button.
   * Examples: "Co-agent payment pending", "Main agent payment pending", "Transferred invoice payment pending".
   */
  pendingNote: string | null;
  isTransferredPending: boolean;
}

const isInvoicePaid = (inv: any): boolean => {
  if (!inv) return false;
  const status = String(inv.status || "").toLowerCase();
  if (["paid", "succeeded"].includes(status)) return true;
  const total = parseFloat(String(inv.total ?? "0")) || 0;
  const paid = parseFloat(String(inv.paid_amount ?? "0")) || 0;
  return total > 0 && paid >= total - 0.01;
};

const isVoidOrRefunded = (inv: any): boolean => {
  if (!inv) return true;
  const status = String(inv.status || "").toLowerCase();
  return ["void", "cancelled", "canceled", "refunded"].includes(status);
};

const isAppointmentFee = (inv: any): boolean => {
  const notes = String(inv?.notes || "").toLowerCase();
  return (
    notes.includes("cancellation fee") ||
    notes.includes("reschedule fee") ||
    notes.includes("late cancellation") ||
    notes.includes("late reschedule")
  );
};

const isTransferredInvoice = (inv: any): boolean => {
  return Boolean(inv?.original_agent_id || inv?.transferred_at || inv?.original_agent);
};

const isCoAgentInvoice = (inv: any): boolean => {
  const type = String(inv?.agent_type || "").toLowerCase();
  return type === "co-agent" || type === "co_agent";
};

const invoiceMatchesService = (inv: any, booking: any): boolean => {
  if (!booking) return false;
  const items = Array.isArray(inv?.items) ? inv.items : [];
  if (items.length === 0) return false;

  const bookingUuid = booking.uuid || booking.order_service_uuid;
  const bookingId = booking.id ?? booking.order_service_id;
  const bookingServiceId = booking.service_id ?? booking.service?.id;

  return items.some((it: any) => {
    if (it?.is_extra) return false;
    const itemOsUuid = it?.order_service?.uuid || it?.orderService?.uuid || it?.order_service_uuid;
    const itemOsId = it?.order_service_id ?? it?.order_service?.id ?? it?.orderService?.id;
    const itemServiceId = it?.order_service?.service_id ?? it?.orderService?.service_id ?? it?.service_id;

    if (bookingUuid && itemOsUuid && String(itemOsUuid) === String(bookingUuid)) return true;
    if (bookingId != null && itemOsId != null && String(itemOsId) === String(bookingId)) return true;
    if (bookingServiceId != null && itemServiceId != null && String(itemServiceId) === String(bookingServiceId)) {
      return true;
    }
    return false;
  });
};

const isConsolidatedInvoice = (inv: any): boolean => {
  const notes = String(inv?.notes || "").toLowerCase();
  if (notes.includes("consolidated") || notes.includes("add-on service invoice")) return true;
  if (notes.includes("service invoice")) return false;
  const distinctSvcs = new Set(
    (Array.isArray(inv?.items) ? inv.items : [])
      .filter((it: any) => !it?.is_extra && (it?.order_service_id || it?.order_service?.id))
      .map((it: any) => String(it?.order_service_id ?? it?.order_service?.id)),
  );
  return distinctSvcs.size > 1;
};

const isInvoiceForCurrentUser = (inv: any, currentUser: any): boolean => {
  if (!inv || !currentUser) return false;
  const invAgentId = inv.agent_id ?? inv.agent?.id;
  const invAgentUuid = inv.agent?.uuid ?? inv.agent_uuid;
  const invAgentEmail = String(inv.agent?.email || "").toLowerCase();

  if (currentUser.id != null && invAgentId != null && String(invAgentId) === String(currentUser.id)) {
    return true;
  }
  if (currentUser.uuid && invAgentUuid && String(invAgentUuid) === String(currentUser.uuid)) {
    return true;
  }
  const userEmail = String(currentUser.email || currentUser.primary_email || "").toLowerCase();
  if (userEmail && invAgentEmail && userEmail === invAgentEmail) {
    return true;
  }
  return false;
};

export function getSplitServicePaymentState({
  invoices,
  booking,
  orderData,
  userType,
  currentUser,
  isCoAgentView,
}: {
  invoices?: any[];
  booking?: any;
  orderData?: any;
  userType?: string;
  currentUser?: any;
  /** Optional explicit override used inside OrderBillingModal sections. */
  isCoAgentView?: boolean;
}): SplitServicePaymentState {
  const activeInvoices = (Array.isArray(invoices) ? invoices : []).filter(
    (inv) => inv && !isVoidOrRefunded(inv) && !isAppointmentFee(inv),
  );

  const hasCoOrTransferredInvoice = activeInvoices.some(
    (inv) => isCoAgentInvoice(inv) || isTransferredInvoice(inv),
  );
  const isSplitOrder = Boolean(orderData?.split_invoice) || hasCoOrTransferredInvoice;

  if (!isSplitOrder || activeInvoices.length === 0) {
    return {
      isSplitOrder: false,
      isOwnSharePaid: false,
      pendingNote: null,
      isTransferredPending: false,
    };
  }

  // Prefer service-specific invoices that match this booking; fall back to consolidated invoices containing it.
  const matchingInvoices = activeInvoices.filter((inv) => invoiceMatchesService(inv, booking));
  const pool = matchingInvoices.length > 0 ? matchingInvoices : activeInvoices;

  const pickBest = (list: any[]) => {
    if (list.length === 0) return [];
    const specific = list.filter((inv) => !isConsolidatedInvoice(inv));
    return specific.length > 0 ? specific : list;
  };

  const primaryOriginal = pickBest(
    pool.filter((inv) => !isCoAgentInvoice(inv) && !isTransferredInvoice(inv)),
  );
  const coAgentOriginal = pickBest(
    pool.filter((inv) => isCoAgentInvoice(inv) && !isTransferredInvoice(inv)),
  );
  const transferred = pickBest(pool.filter((inv) => isTransferredInvoice(inv)));

  const primaryPaid = primaryOriginal.length > 0 && primaryOriginal.every(isInvoicePaid);
  const coAgentPaid = coAgentOriginal.length > 0 && coAgentOriginal.every(isInvoicePaid);
  const hasUnpaidPrimary = primaryOriginal.some((inv) => !isInvoicePaid(inv));
  const hasUnpaidCoAgent = coAgentOriginal.some((inv) => !isInvoicePaid(inv));
  const hasUnpaidTransferred = transferred.some((inv) => !isInvoicePaid(inv));

  // Determine whether the viewer is looking at the co-agent share or main agent share.
  let viewingAsCoAgent = false;
  if (typeof isCoAgentView === "boolean") {
    viewingAsCoAgent = isCoAgentView;
  } else if (userType === "agent" && currentUser) {
    const orderPrimaryAgentId = orderData?.agent_id ?? orderData?.agent?.id;
    const orderPrimaryAgentUuid = orderData?.agent?.uuid ?? orderData?.agent_uuid;
    const isOrderPrimary =
      (orderPrimaryAgentId != null &&
        currentUser.id != null &&
        String(orderPrimaryAgentId) === String(currentUser.id)) ||
      (Boolean(orderPrimaryAgentUuid) &&
        Boolean(currentUser.uuid) &&
        String(orderPrimaryAgentUuid) === String(currentUser.uuid));

    if (!isOrderPrimary) {
      viewingAsCoAgent =
        coAgentOriginal.some((inv) => isInvoiceForCurrentUser(inv, currentUser)) ||
        Boolean(
          orderData?.co_agents?.some?.((ca: any) => {
            const caEmail = String(ca?.email || ca?.primary_email || "").toLowerCase();
            const userEmail = String(currentUser.email || currentUser.primary_email || "").toLowerCase();
            return (
              (ca?.agent_id != null &&
                currentUser.id != null &&
                String(ca.agent_id) === String(currentUser.id)) ||
              (ca?.agent_uuid &&
                currentUser.uuid &&
                String(ca.agent_uuid) === String(currentUser.uuid)) ||
              (caEmail && userEmail && caEmail === userEmail)
            );
          }),
        );
    }
  }

  if (viewingAsCoAgent) {
    return {
      isSplitOrder: true,
      isOwnSharePaid: coAgentPaid,
      pendingNote: coAgentPaid && hasUnpaidPrimary ? "Main agent payment pending" : null,
      isTransferredPending: false,
    };
  }

  // Main agent view (or OrderBillingModal primary section)
  if (primaryPaid) {
    if (hasUnpaidTransferred) {
      return {
        isSplitOrder: true,
        isOwnSharePaid: true,
        pendingNote: "Transferred invoice payment pending",
        isTransferredPending: true,
      };
    }
    if (hasUnpaidCoAgent) {
      return {
        isSplitOrder: true,
        isOwnSharePaid: true,
        pendingNote: "Co-agent payment pending",
        isTransferredPending: false,
      };
    }
    return {
      isSplitOrder: true,
      isOwnSharePaid: true,
      pendingNote: null,
      isTransferredPending: false,
    };
  }

  // Primary share is unpaid; if co-agent already paid, show a helpful note below the button.
  if (coAgentPaid && hasUnpaidPrimary) {
    return {
      isSplitOrder: true,
      isOwnSharePaid: false,
      pendingNote: "Co-agent share already paid",
      isTransferredPending: false,
    };
  }

  return {
    isSplitOrder: true,
    isOwnSharePaid: false,
    pendingNote: null,
    isTransferredPending: false,
  };
}

export interface ServiceInvoiceSplit {
  originalInvoice: any | null;
  transferredInvoices: any[];
  hasRemainingCoAgentInvoices: boolean;
}

/**
 * Separates a service's primary original invoice from any co-agent invoices
 * that were transferred to the main agent, so the UI can display both clearly
 * inside the same service card without hiding a paid original invoice.
 */
export function getServiceOriginalAndTransferredInvoices({
  invoices,
  service,
}: {
  invoices?: any[];
  service?: any;
}): ServiceInvoiceSplit {
  const activeInvoices = (Array.isArray(invoices) ? invoices : []).filter(
    (inv) => inv && !isVoidOrRefunded(inv) && !isAppointmentFee(inv),
  );

  const hasRemainingCoAgentInvoices = activeInvoices.some(
    (inv) => isCoAgentInvoice(inv) && !isTransferredInvoice(inv),
  );

  const matchingInvoices = service
    ? activeInvoices.filter((inv) => invoiceMatchesService(inv, service))
    : activeInvoices;

  const pickBestSingle = (list: any[]) => {
    if (list.length === 0) return null;
    const specific = list.filter((inv) => !isConsolidatedInvoice(inv));
    return (specific.length > 0 ? specific : list)[0] || null;
  };

  const primaryOriginals = matchingInvoices.filter(
    (inv) => !isCoAgentInvoice(inv) && !isTransferredInvoice(inv),
  );
  const transferredMatches = matchingInvoices.filter((inv) =>
    isTransferredInvoice(inv),
  );
  const specificTransferred = transferredMatches.filter(
    (inv) => !isConsolidatedInvoice(inv),
  );

  return {
    originalInvoice: pickBestSingle(primaryOriginals),
    transferredInvoices:
      specificTransferred.length > 0 ? specificTransferred : transferredMatches,
    hasRemainingCoAgentInvoices,
  };
}

export function getTransferredFromLabel(inv: any): string {
  const orig = inv?.original_agent;
  if (orig) {
    const fullName = `${orig.first_name || ""} ${orig.last_name || ""}`.trim();
    if (fullName) return `Transferred from ${fullName}`;
    if (orig.email) return `Transferred from ${orig.email}`;
  }
  return "Transferred from Co-Agent";
}

export function isSingleInvoicePaid(inv: any): boolean {
  return isInvoicePaid(inv);
}

/**
 * Shared check for DIY / Sheet / Print services that do not require
 * vendor media upload or completion before payment.
 */
export function isDIYOrPrintService(svc: any, orderServices?: any[]): boolean {
  const candidates: any[] = [];
  if (Array.isArray(orderServices) && svc) {
    const matched = orderServices.filter(
      (os: any) =>
        (svc.order_service_uuid && os.uuid === svc.order_service_uuid) ||
        (svc.uuid && os.uuid === svc.uuid) ||
        (svc.id != null && os.id != null && String(os.id) === String(svc.id)) ||
        (svc.service_id != null &&
          String(os.service_id ?? os.service?.id) === String(svc.service_id)),
    );
    candidates.push(...matched);
  }
  if (svc) candidates.push(svc);

  return candidates.some((row: any) => {
    const typeStr = String(
      row?.service?.type || row?.service_type || row?.type || "",
    ).toLowerCase();
    const nameStr = String(
      row?.service?.name || row?.service_name || row?.custom || "",
    ).toLowerCase();
    return (
      typeStr === "flyer" ||
      typeStr === "tabloid" ||
      typeStr === "design_and_print" ||
      nameStr.includes("flyer") ||
      nameStr.includes("tabloid") ||
      nameStr.includes("print")
    );
  });
}


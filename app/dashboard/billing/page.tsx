"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useUser } from "@/context/UserContext";
import { GetOrganizations } from "@/app/dashboard/global-settings/global-settings";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import BillingDialog from "@/components/BillingDialog";
import RefundReceiptModal from "../invoice/components/RefundReceiptModal";
import SelectMediaRequiredModal from "../file-manager/components/SelectMediaRequiredModal";
import {
  PendingCancellationFeeModal,
  PendingFeeInvoiceItem,
} from "./components/PendingCancellationFeeModal";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useAppContext } from "@/app/context/AppContext";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import {
  BillingItem,
  computeSplitOrderInvoiceTotals,
  createQuickBilling,
  filterInvoicesByAgentRole,
  getBillings,
  isVoidOrCancelled,
  isPaidOrSucceeded,
  isRefunded,
  isPartiallyRefunded,
  getBestTargetInvoice,
  getCancellationFeeInvoice,
  getAppointmentFeeButtonLabel,
  isAppointmentFeeInvoice,
  isLateRescheduleFeeInvoice,
  isLateCancellationFeeInvoice,
  resolveOrderInvoiceTotals,
  prepareOrderInvoicePreview,
  getServiceActualInvoicePricing,
  prepareServiceInvoicePreview,
  formatOrderDate,
} from "./billing";
import {
  isRenewalInvoice,
  isMainInvoice,
  isInvoiceLinkedToService,
  filterVisibleInvoices,
  isSingleServiceOrder,
} from "../invoice/invoice_utils";
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Edit2,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileBillingOverview from "@/components/mobile/admin/MobileBillingOverview";
import { isUserCoAgent } from "@/lib/permissions";
import MobileBillingDetail from "@/components/mobile/admin/MobileBillingDetail";
import InvoiceModal from "../invoice/components/InvoiceModal";
import RefundModal from "../invoice/components/RefundModal";
import DeleteInvoiceModal from "../invoice/components/DeleteInvoiceModal";
import {
  GetInvoice,
  GetInvoicesByOrder,
  PayInvoiceWithStripe,
  MarkPaid,
  UpdateInvoice,
  DownloadInvoice,
  TransferInvoiceToPrimary,
} from "../invoice/invoice_api";
import InvoiceDocument from "../invoice/components/InvoiceDocument";
import { GetFilesData } from "../file-manager/file-manager";
import {
  getSplitServicePaymentState,
  getServiceOriginalAndTransferredInvoices,
  getTransferredFromLabel,
  isSingleInvoicePaid,
  isDIYOrPrintService,
} from "../file-manager/components/splitPaymentStatus";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const Page = () => {
  const { userType } = useAppContext();
  const { appliedSettings } = useWhiteLabel();
  const role = (userType as string) || "admin";
  const roleSettings =
    appliedSettings[role as keyof typeof appliedSettings] ||
    appliedSettings["admin"];
  const isMobile = useIsMobile();
  const searchParams = useSearchParams();
  const router = useRouter();
  const headerRef = useRef<HTMLDivElement>(null);
  const processedSessionIdRef = useRef<string | null>(null);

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

  const [billings, setBillings] = useState<BillingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { isSuperAdmin } = useUser();
  const isAdmin =
    role === "admin" ||
    userType === "admin" ||
    isSuperAdmin ||
    (typeof window !== "undefined" &&
      ["admin", "superadmin", "super_admin"].includes(
        localStorage.getItem("userType") || "",
      ));
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [orgFilter, setOrgFilter] = useState<string>("all");

  useEffect(() => {
    if (isSuperAdmin) {
      GetOrganizations()
        .then((res) => {
          if (res.status && Array.isArray(res.data)) {
            setOrganizations(res.data);
          }
        })
        .catch((err) => console.error("Failed to fetch organizations:", err));
    }
  }, [isSuperAdmin]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [showAgain, setShowAgain] = useState(true);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  // Filter states
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [addressFilter, setAddressFilter] = useState<string>("");
  const [sortField, setSortField] = useState<"order_id" | "created_at">(
    "order_id",
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [deleteInvoiceModal, setDeleteInvoiceModal] = useState<{
    open: boolean;
    invoice: any;
  }>({ open: false, invoice: null });
  const [transferModal, setTransferModal] = useState<{
    open: boolean;
    invoice: any | null;
  }>({ open: false, invoice: null });
  const [transferReason, setTransferReason] = useState("");
  const [isTransferringInvoice, setIsTransferringInvoice] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [refundDefaultAmount, setRefundDefaultAmount] = useState<
    number | undefined
  >(undefined);
  const [fetchingInvoice, setFetchingInvoice] = useState(false);
  const [selectedOrderUuid, setSelectedOrderUuid] = useState("");
  const [serviceInvoicePopup, setServiceInvoicePopup] = useState<{
    invoice: any;
    billing: BillingItem;
    serviceId?: string;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState<{
    id: string | number;
    action: "pay" | "view" | "refund";
  } | null>(null);

  const [showInvoicesModal, setShowInvoicesModal] = useState(false);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<any | null>(null);
  const [isEditingInvoice, setIsEditingInvoice] = useState(false);
  const [editingInvoiceData, setEditingInvoiceData] = useState<any | null>(
    null,
  );
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);
  const [selectedBilling, setSelectedBilling] = useState<BillingItem | null>(
    null,
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    null,
  );
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [rowInvoices, setRowInvoices] = useState<{
    [orderUuid: string]: any[];
  }>({});
  const [rowInvoicesLoading, setRowInvoicesLoading] = useState<{
    [orderUuid: string]: boolean;
  }>({});
  const [selectedRefundPayment, setSelectedRefundPayment] = useState<any>(null);
  const [selectedReceiptInvoice, setSelectedReceiptInvoice] =
    useState<any>(null);
  const [isRefundReceiptOpen, setIsRefundReceiptOpen] = useState(false);
  const [downloadingInvoiceUuid, setDownloadingInvoiceUuid] = useState<
    string | null
  >(null);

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

  // Tracks which service IDs have at least one media file, keyed by orderUuid
  const [rowServiceMedia, setRowServiceMedia] = useState<{
    [orderUuid: string]: Set<number | string>;
  }>({});
  // Tracks which service IDs have at least one agent-selected media file, keyed by orderUuid
  const [rowServiceSelectedMedia, setRowServiceSelectedMedia] = useState<{
    [orderUuid: string]: Set<number | string>;
  }>({});
  const [rowServiceUuidMap, setRowServiceUuidMap] = useState<{
    [orderUuid: string]: Record<string, string>;
  }>({});
  const [pendingFeeModal, setPendingFeeModal] = useState<{
    pendingFees: PendingFeeInvoiceItem[];
    message?: string;
    agentUuid?: string | null;
  } | null>(null);
  const [selectMediaModalTarget, setSelectMediaModalTarget] = useState<{
    orderUuid: string;
    serviceId: string;
    serviceName?: string;
  } | null>(null);
  const [rowMediaLoading, setRowMediaLoading] = useState<{
    [orderUuid: string]: boolean;
  }>({});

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

  // Manual Payment states
  const [manualPaymentOpen, setManualPaymentOpen] = useState(false);
  const [manualPaymentInvoice, setManualPaymentInvoice] = useState<any | null>(
    null,
  );
  const [manualPaymentAmount, setManualPaymentAmount] = useState<string>("");
  const [manualPaymentMethod, setManualPaymentMethod] =
    useState<string>("E-Transfer");
  const [manualPaymentNotes, setManualPaymentNotes] = useState<string>("");
  const [submittingManualPayment, setSubmittingManualPayment] = useState(false);

  const handleOpenManualPayment = (invoice: any) => {
    setManualPaymentInvoice(invoice);
    const totalVal = parseFloat(invoice.total || invoice.total_amount || "0");
    const paidVal = parseFloat(
      invoice.paid_amount || invoice.total_paid || "0",
    );
    const remaining = Math.max(0, totalVal - paidVal);
    setManualPaymentAmount(remaining.toFixed(2));
    setManualPaymentMethod("E-Transfer");
    setManualPaymentNotes("");
    setManualPaymentOpen(true);
  };

  const handleSubmitManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPaymentInvoice) return;

    const amountNum = parseFloat(manualPaymentAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error("Please enter a valid amount.");
      return;
    }

    try {
      setSubmittingManualPayment(true);

      const response = await MarkPaid(
        manualPaymentInvoice.uuid,
        amountNum,
        undefined,
        undefined,
        manualPaymentMethod,
        manualPaymentNotes,
      );

      if (response.success) {
        toast.success(
          response.message || "Manual payment recorded successfully!",
        );
        const updatedInvoice = response.data;
        const targetOrderUuid =
          manualPaymentInvoice.order?.uuid ||
          manualPaymentInvoice.order_uuid ||
          selectedBilling?.order_uuid ||
          serviceInvoicePopup?.billing?.order_uuid ||
          selectedOrderUuid;

        setManualPaymentOpen(false);
        setManualPaymentInvoice(null);

        // 1. Refresh rowInvoices and modal invoices for the affected order
        if (targetOrderUuid) {
          try {
            const res = await GetInvoicesByOrder(targetOrderUuid);
            const invoicesList = Array.isArray(res.data)
              ? res.data
              : [res.data];
            setRowInvoices((prev) => ({
              ...prev,
              [targetOrderUuid]: invoicesList,
            }));
            setInvoices(invoicesList);
          } catch (err) {
            console.error("Failed to refresh order invoices:", err);
          }
        }

        // 2. Update serviceInvoicePopup if open
        if (serviceInvoicePopup) {
          if (
            updatedInvoice &&
            serviceInvoicePopup.invoice?.uuid === updatedInvoice.uuid
          ) {
            setServiceInvoicePopup((prev) =>
              prev ? { ...prev, invoice: updatedInvoice } : null,
            );
          } else if (targetOrderUuid) {
            try {
              const res = await GetInvoicesByOrder(targetOrderUuid);
              const invoicesList = Array.isArray(res.data)
                ? res.data
                : [res.data];
              const bestTarget = getBestTargetInvoice(
                invoicesList,
                serviceInvoicePopup.serviceId,
                undefined,
                currentUser,
                userType,
              );
              if (bestTarget) {
                setServiceInvoicePopup((prev) =>
                  prev ? { ...prev, invoice: bestTarget } : null,
                );
              }
            } catch (err) {
              console.error(
                "Failed to refresh serviceInvoicePopup invoice:",
                err,
              );
            }
          }
        }

        // 3. Update viewingInvoice if open
        if (viewingInvoice) {
          if (updatedInvoice && viewingInvoice.uuid === updatedInvoice.uuid) {
            setViewingInvoice(updatedInvoice);
          } else {
            setViewingInvoice((prev: any) =>
              prev
                ? { ...prev, status: "paid", paid_amount: prev.total }
                : null,
            );
          }
        }

        // 4. Reload overall billings table data
        await loadBillings();
      } else {
        toast.error(response.message || "Failed to record manual payment.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to record manual payment.");
    } finally {
      setSubmittingManualPayment(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setServiceInvoicePopup(null);
        setViewingInvoice(null);
        setIsEditingInvoice(false);
        setEditingInvoiceData(null);
      }
    };
    if (serviceInvoicePopup || viewingInvoice) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [serviceInvoicePopup, viewingInvoice]);

  const updateInvoiceItem = (index: number, field: string, value: any) => {
    setEditingInvoiceData((prev: any) => {
      const current = prev || viewingInvoice || serviceInvoicePopup?.invoice;
      const newItems = [...(current?.items || [])];
      newItems[index] = { ...newItems[index], [field]: value };

      if (field === "quantity" || field === "unit_price") {
        const qty = parseFloat(newItems[index].quantity || "0");
        const price = parseFloat(newItems[index].unit_price || "0");
        newItems[index].amount = (qty * price).toFixed(2);
      }

      const subtotal = newItems.reduce(
        (acc: number, item: any) => acc + parseFloat(item.amount || "0"),
        0,
      );
      const taxRate = parseFloat(current?.tax_rate || "0");
      const taxAmount = subtotal * (taxRate / 100);
      const total = subtotal + taxAmount;

      return {
        ...current,
        items: newItems,
        subtotal: subtotal.toFixed(2),
        tax_amount: taxAmount.toFixed(2),
        total: total.toFixed(2),
      };
    });
  };

  const addInvoiceItem = () => {
    setEditingInvoiceData((prev: any) => {
      const current = prev || viewingInvoice || serviceInvoicePopup?.invoice;
      const newItems = [
        ...(current?.items || []),
        {
          description: "",
          quantity: 1,
          unit_price: 0,
          amount: 0,
          gst_enabled: true,
          pst_enabled: false,
        },
      ];
      const subtotal = newItems.reduce(
        (acc: number, item: any) => acc + parseFloat(item.amount || "0"),
        0,
      );
      const taxRate = parseFloat(current?.tax_rate || "0");
      const taxAmount = subtotal * (taxRate / 100);
      const total = subtotal + taxAmount;
      return {
        ...current,
        items: newItems,
        subtotal: subtotal.toFixed(2),
        tax_amount: taxAmount.toFixed(2),
        total: total.toFixed(2),
      };
    });
  };

  const removeInvoiceItem = (index: number) => {
    setEditingInvoiceData((prev: any) => {
      const current = prev || viewingInvoice || serviceInvoicePopup?.invoice;
      const newItems = (current?.items || []).filter(
        (_: any, i: number) => i !== index,
      );
      const subtotal = newItems.reduce(
        (acc: number, item: any) => acc + parseFloat(item.amount || "0"),
        0,
      );
      const taxRate = parseFloat(current?.tax_rate || "0");
      const taxAmount = subtotal * (taxRate / 100);
      const total = subtotal + taxAmount;
      return {
        ...current,
        items: newItems,
        subtotal: subtotal.toFixed(2),
        tax_amount: taxAmount.toFixed(2),
        total: total.toFixed(2),
      };
    });
  };

  const updateInvoiceTaxRate = (val: string) => {
    setEditingInvoiceData((prev: any) => {
      const current = prev || viewingInvoice || serviceInvoicePopup?.invoice;
      const subtotal = parseFloat(current?.subtotal || "0");
      const taxRate = parseFloat(val || "0");
      const taxAmount = subtotal * (taxRate / 100);
      const total = subtotal + taxAmount;
      return {
        ...current,
        tax_rate: val,
        tax_amount: taxAmount.toFixed(2),
        total: total.toFixed(2),
      };
    });
  };

  const handleSaveInvoice = async () => {
    const currentInvoice = viewingInvoice || serviceInvoicePopup?.invoice;
    const targetUuid = currentInvoice?.uuid;
    if (!editingInvoiceData || !targetUuid) return;
    setIsSavingInvoice(true);
    try {
      const payload = {
        notes: editingInvoiceData.notes,
        tax_rate: editingInvoiceData.tax_rate,
        tax_rate_override: editingInvoiceData.tax_rate
          ? parseFloat(editingInvoiceData.tax_rate)
          : undefined,
        items: (editingInvoiceData.items || []).map((item: any) => ({
          uuid: item.uuid || undefined,
          description: item.description,
          quantity: parseFloat(item.quantity) || 1,
          unit_price: parseFloat(item.unit_price) || 0,
          gst_enabled:
            item.gst_enabled !== undefined ? Boolean(item.gst_enabled) : true,
          pst_enabled:
            item.pst_enabled !== undefined ? Boolean(item.pst_enabled) : false,
          order_service_id:
            item.order_service_id ||
            item.order_service?.id ||
            item.orderService?.id ||
            null,
          order_service_uuid:
            item.order_service_uuid ||
            item.order_service?.uuid ||
            item.orderService?.uuid ||
            null,
        })),
      };

      await UpdateInvoice(targetUuid, payload);
      toast.success("Invoice updated successfully!");
      setIsEditingInvoice(false);
      setEditingInvoiceData(null);

      const targetOrderUuid =
        currentInvoice.order_uuid ||
        currentInvoice.order?.uuid ||
        selectedOrderUuid ||
        selectedBilling?.order_uuid ||
        serviceInvoicePopup?.billing?.order_uuid;

      if (targetOrderUuid) {
        const res = await GetInvoicesByOrder(targetOrderUuid);
        const updatedList = Array.isArray(res.data) ? res.data : [];
        setInvoices(updatedList);
        const updated = updatedList.find(
          (i: any) => i.uuid === targetUuid || i.id === currentInvoice.id,
        );
        if (updated) {
          if (viewingInvoice) setViewingInvoice(updated);
          if (serviceInvoicePopup)
            setServiceInvoicePopup((prev) =>
              prev ? { ...prev, invoice: updated } : null,
            );
        }
        await fetchOrderInvoices(targetOrderUuid);
      }
      await loadBillings();
    } catch (error: any) {
      console.error("Error updating invoice:", error);
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to update invoice",
      );
    } finally {
      setIsSavingInvoice(false);
    }
  };

  useEffect(() => {
    if (showInvoicesModal && !invoicesLoading && invoices.length > 0) {
      const isCoAgentUser =
        userType === "agent" && isUserCoAgent(currentUser, userType);
      let isMatterportService = false;
      if (selectedServiceId && selectedBilling?.services) {
        const targetSvc = selectedBilling.services.find(
          (s: any) =>
            s.uuid === selectedServiceId ||
            s.order_service_uuid === selectedServiceId ||
            s.service_id?.toString() === selectedServiceId,
        );
        const name = (targetSvc?.service_name || "").toLowerCase();
        if (
          name.includes("matterport") ||
          name.includes("3d tour") ||
          name.includes("3d floor") ||
          name.includes("virtual tour")
        ) {
          isMatterportService = true;
        }
      }

      const isUnlinkedAppointmentFee = (inv: any) =>
        isAppointmentFeeInvoice(inv) &&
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

      let list = selectedServiceId
        ? invoices.filter((inv) => {
            const hasServiceItem = inv.items?.some((i: any) => {
              const sUuid =
                i.order_service?.uuid ||
                i.orderService?.uuid ||
                i.order_service_uuid;
              const sId =
                i.order_service_id || i.order_service?.id || i.orderService?.id;
              const svcId =
                i.order_service?.service_id ||
                i.order_service?.service?.id ||
                i.orderService?.service_id ||
                i.orderService?.service?.id ||
                i.service_id;
              return (
                sUuid === selectedServiceId ||
                sId?.toString() === selectedServiceId ||
                (svcId != null && svcId.toString() === selectedServiceId)
              );
            });
            if (hasServiceItem) return true;
            if (isUnlinkedAppointmentFee(inv)) return true;
            if (isMatterportService && isRenewalInvoice(inv)) return true;
            return false;
          })
        : invoices.filter(
            (inv) =>
              Boolean(inv.split_details) ||
              inv.agent_type === "co-agent" ||
              inv.agent_type === "primary" ||
              inv.notes?.toLowerCase().includes("consolidated") ||
              isAppointmentFeeInvoice(inv) ||
              inv.notes?.toLowerCase().includes("late fee") ||
              inv.notes?.toLowerCase().includes("late_fee") ||
              inv.type === "late_fee" ||
              inv.is_late_fee ||
              isRenewalInvoice(inv),
          );

      const isSingleSvc = isSingleServiceOrder(selectedBilling?.services, list);
      if (
        !isSingleSvc &&
        selectedServiceId &&
        list.some(
          (inv) =>
            !isAppointmentFeeInvoice(inv) &&
            (!inv.notes?.toLowerCase().includes("consolidated") ||
              inv.items?.length === 1),
        )
      ) {
        list = list.filter(
          (inv) =>
            isAppointmentFeeInvoice(inv) ||
            !inv.notes?.toLowerCase().includes("consolidated") ||
            inv.items?.length === 1,
        );
      }
      list = filterVisibleInvoices(list, selectedBilling?.services);

      if (userType === "agent") {
        list = list.filter((inv) => !isVoidOrCancelled(inv.status));
      }

      if (isCoAgentUser) {
        list = list.filter((inv) => {
          const isOwner =
            currentUser?.uuid &&
            (inv.agent?.uuid === currentUser.uuid ||
              inv.agent_uuid === currentUser.uuid ||
              inv.agent?.email === currentUser.email);
          return isOwner || inv.agent_type === "co-agent";
        });
      }

      const activeList = list.filter((inv) => !isVoidOrCancelled(inv.status));
      const candidates =
        userType === "agent"
          ? activeList
          : activeList.length > 0
            ? activeList
            : list;

      if (candidates.length === 1) {
        setShowInvoicesModal(false);
        setViewingInvoice(candidates[0]);
      }
    }
  }, [
    showInvoicesModal,
    invoicesLoading,
    invoices,
    selectedServiceId,
    selectedBilling,
    userType,
    currentUser,
  ]);

  const handlePayInvoice = async (
    invoice: any,
    billing: BillingItem,
    mode?: "on_behalf" | "self",
    serviceId?: string,
    readyServiceUuids?: string[],
  ) => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Not authenticated");
      return;
    }
    try {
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

      const isReadyBatch =
        Array.isArray(readyServiceUuids) && readyServiceUuids.length > 0;

      await PayInvoiceWithStripe(
        invoice,
        { agent: { uuid: billing.agent_uuid }, id: billing.order_id },
        typeof window !== "undefined"
          ? window.location.href
          : "dashboard/billing",
        isReadyBatch ? undefined : serviceId,
        isSplit ? paymentMode : undefined,
        isSplit ? payerUuid : undefined,
        isReadyBatch ? readyServiceUuids : undefined,
      );
    } catch (err: any) {
      const respData = err?.response?.data;
      if (
        respData?.code === "PENDING_CANCELLATION_FEE" &&
        Array.isArray(respData?.pending_fee_invoices) &&
        respData.pending_fee_invoices.length > 0
      ) {
        setPendingFeeModal({
          pendingFees: respData.pending_fee_invoices,
          message: respData.message,
          agentUuid: billing.agent_uuid,
        });
        return;
      }
      console.error(err);
      toast.error(respData?.message || "Failed to initiate payment.");
    }
  };

  const canTransferInvoiceToPrimary = useCallback(
    (inv: any) => {
      if (!isAdmin || !inv) return false;
      const agentType = (inv.agent_type || "").toLowerCase();
      const status = (inv.status || "").toLowerCase();
      if (!["co-agent", "co_agent"].includes(agentType)) return false;
      // Case #3A: allow transfer from a partially paid co-agent main invoice (moves only unpaid services)
      if (status === "partially_paid" && isMainInvoice(inv)) return true;
      return (
        ["draft", "issued"].includes(status) &&
        parseFloat(inv.paid_amount || "0") <= 0 &&
        !inv.quickbooks_invoice_id
      );
    },
    [isAdmin],
  );

  const handleConfirmTransferToPrimary = async () => {
    const targetInvoice = transferModal.invoice;
    if (!targetInvoice?.uuid) return;
    setIsTransferringInvoice(true);
    try {
      const res = await TransferInvoiceToPrimary(
        targetInvoice.uuid,
        transferReason,
      );
      if (res?.success) {
        toast.success(res.message || "Invoice transferred to main agent.");
        const updatedInvoice = res?.data;
        if (updatedInvoice) {
          setViewingInvoice((prev: any) =>
            prev && prev.uuid === targetInvoice.uuid ? updatedInvoice : prev,
          );
          setServiceInvoicePopup((prev) =>
            prev && prev.invoice?.uuid === targetInvoice.uuid
              ? { ...prev, invoice: updatedInvoice }
              : prev,
          );
        }
        const targetOrderUuid =
          targetInvoice.order_uuid ||
          targetInvoice.order?.uuid ||
          selectedOrderUuid ||
          selectedBilling?.order_uuid ||
          serviceInvoicePopup?.billing?.order_uuid;
        if (targetOrderUuid) {
          await fetchOrderInvoices(targetOrderUuid);
        }
        setTransferModal({ open: false, invoice: null });
        setTransferReason("");
        await loadBillings();
      } else {
        toast.error(res?.message || "Failed to transfer invoice.");
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to transfer invoice.",
      );
    } finally {
      setIsTransferringInvoice(false);
    }
  };

  const hasAttachedDIYFeatureSheet = (svc: any) => {
    const serviceType = String(
      svc?.service?.type || svc?.service_type || "",
    ).toLowerCase();
    const isDIYPrintService =
      serviceType === "flyer" || serviceType === "tabloid";
    const hasAttachedSheet = Boolean(
      svc?.feature_sheet_id ||
        svc?.feature_sheet_uuid ||
        svc?.feature_sheet?.id ||
        svc?.feature_sheet?.uuid ||
        svc?.featureSheet?.id ||
        svc?.featureSheet?.uuid,
    );
    return isDIYPrintService && hasAttachedSheet;
  };

  const isDIYServiceItem = (svc: any) => {
    const svcTypeStr = String(
      svc?.service?.type || svc?.service_type || "",
    ).toLowerCase();
    const svcNameStr = String(
      svc?.service?.name || svc?.custom || svc?.service_name || "",
    ).toLowerCase();
    return (
      svcTypeStr === "flyer" ||
      svcTypeStr === "tabloid" ||
      svcTypeStr === "design_and_print" ||
      svcNameStr.includes("flyer") ||
      svcNameStr.includes("tabloid") ||
      svcNameStr.includes("print")
    );
  };

  const handleInvoiceAction = async (
    billing: BillingItem,
    action: "pay" | "view",
    serviceId?: string,
    serviceAmount?: number,
    serviceNumericId?: number | string,
    targetAgentRole?: "primary" | "co-agent",
    readyServiceUuids?: string[],
  ) => {
    try {
      setInvoicesLoading(true);
      setActionLoading({ id: serviceId || billing.order_id, action });
      const res = await GetInvoicesByOrder(billing.order_uuid);
      const rawInvoicesList = Array.isArray(res.data) ? res.data : [res.data];
      const visibleInvoices = filterVisibleInvoices(
        rawInvoicesList,
        billing.services,
      );
      const roleFilteredInvoices =
        userType === "agent"
          ? visibleInvoices.filter((inv: any) => !isVoidOrCancelled(inv.status))
          : visibleInvoices;
      const invoicesList = targetAgentRole
        ? filterInvoicesByAgentRole(roleFilteredInvoices, targetAgentRole)
        : roleFilteredInvoices;

      const isCoAgent =
        targetAgentRole === "co-agent" ||
        (userType === "agent" && isUserCoAgent(currentUser, userType));

      const targetInvoice = getBestTargetInvoice(
        invoicesList,
        serviceId,
        serviceNumericId,
        currentUser,
        userType,
        targetAgentRole,
      );

      // Find all invoices matching this specific service (including unlinked order-level appointment fee invoices)
      const isUnlinkedFeeInvoice = (inv: any) =>
        isAppointmentFeeInvoice(inv) &&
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

      const matchingServiceInvoices =
        serviceId || serviceNumericId != null
          ? invoicesList.filter(
              (inv: any) =>
                isUnlinkedFeeInvoice(inv) ||
                inv.items?.some((i: any) => {
                  const sUuid =
                    i.order_service?.uuid ||
                    i.orderService?.uuid ||
                    i.order_service_uuid;
                  const sId =
                    i.order_service_id ||
                    i.order_service?.id ||
                    i.orderService?.id;
                  const svcId =
                    i.order_service?.service_id ||
                    i.order_service?.service?.id ||
                    i.orderService?.service_id ||
                    i.orderService?.service?.id ||
                    i.service_id;
                  return (
                    (serviceId &&
                      (sUuid === serviceId ||
                        sId?.toString() === serviceId ||
                        (svcId != null && svcId.toString() === serviceId))) ||
                    (serviceNumericId != null &&
                      (svcId === serviceNumericId ||
                        svcId?.toString() === serviceNumericId.toString() ||
                        sId === serviceNumericId ||
                        sId?.toString() === serviceNumericId.toString()))
                  );
                }),
            )
          : [];

      const activeServiceInvoices = matchingServiceInvoices.filter(
        (inv: any) => !isVoidOrCancelled(inv.status),
      );
      // const isSplitService =
      //   (matchingServiceInvoices.length > 1 ||
      //     matchingServiceInvoices.some(
      //       (inv: any) =>
      //         Boolean(inv.split_details) || inv.agent_type === "co-agent",
      //     )) &&
      //   !isCoAgent;

      if (action === "view") {
        const activeCandidates = serviceId
          ? activeServiceInvoices
          : invoicesList.filter((inv: any) => !isVoidOrCancelled(inv.status));
        const hasAppointmentFeeInCandidates = activeCandidates.some((inv: any) =>
          isAppointmentFeeInvoice(inv),
        );

        if (
          activeCandidates.length > 1 &&
          (userType !== "agent" || hasAppointmentFeeInCandidates)
        ) {
          setActionLoading(null);
          setInvoices(invoicesList);
          setSelectedBilling(billing);
          setSelectedOrderUuid(billing.order_uuid);
          setSelectedServiceId(serviceId || null);
          setShowInvoicesModal(true);
          setInvoicesLoading(false);
          return;
        }

        const finalTargetInvoice =
          targetInvoice ||
          invoicesList.find((inv: any) => !isVoidOrCancelled(inv.status)) ||
          invoicesList[0];

        if (finalTargetInvoice) {
          setActionLoading(null);
          const matchedService = serviceId
            ? billing.services?.find(
                (s: any) =>
                  s.uuid === serviceId ||
                  s.order_service_uuid === serviceId ||
                  s.service_id === serviceNumericId,
              )
            : null;

          const previewInvoice = serviceId
            ? prepareServiceInvoicePreview(
                finalTargetInvoice,
                serviceId,
                serviceNumericId,
                matchedService?.service_name,
              ) || finalTargetInvoice
            : prepareOrderInvoicePreview(
                invoicesList,
                finalTargetInvoice,
                billing,
              ) || finalTargetInvoice;
          setServiceInvoicePopup({
            invoice: previewInvoice,
            billing,
            serviceId,
          });
        } else {
          setActionLoading(null);
          toast.error("No active invoice available for this selection.");
        }
      } else if (action === "pay") {
        const unpaidInvoices = (
          serviceId ? activeServiceInvoices : invoicesList
        ).filter((inv: any) => {
          const s = (inv.status || "").toLowerCase();
          return (
            !isPaidOrSucceeded(s) && !isVoidOrCancelled(s) && !isRefunded(s)
          );
        });

        const hasCoAgentInvoice = unpaidInvoices.some(
          (inv: any) => inv.agent_type === "co-agent",
        );
        const uniqueAgents = new Set(
          unpaidInvoices
            .map((inv: any) => inv.agent?.uuid || inv.agent_uuid)
            .filter(Boolean),
        );

        const hasUnpaidAppointmentFee = unpaidInvoices.some((inv: any) =>
          isAppointmentFeeInvoice(inv),
        );

        if (
          unpaidInvoices.length > 1 &&
          (hasUnpaidAppointmentFee ||
            (!isCoAgent && (hasCoAgentInvoice || uniqueAgents.size > 1)))
        ) {
          setActionLoading(null);
          setInvoices(invoicesList);
          setSelectedBilling(billing);
          setSelectedOrderUuid(billing.order_uuid);
          setSelectedServiceId(serviceId || null);
          setShowInvoicesModal(true);
          setInvoicesLoading(false);
          return;
        }

        const isTargetUnpaid =
          targetInvoice &&
          !isPaidOrSucceeded(targetInvoice.status) &&
          !isVoidOrCancelled(targetInvoice.status) &&
          !isRefunded(targetInvoice.status);

        const invoiceToPay = isCoAgent
          ? isTargetUnpaid
            ? targetInvoice
            : unpaidInvoices.find((inv: any) => inv.agent_type === "co-agent")
          : serviceId
            ? isTargetUnpaid
              ? targetInvoice
              : unpaidInvoices.find((inv: any) =>
                  inv.notes?.toLowerCase().includes("consolidated"),
                ) ||
                unpaidInvoices.find(
                  (inv: any) => inv.agent_type === "primary",
                ) ||
                unpaidInvoices[0]
            : unpaidInvoices.find((inv: any) =>
                inv.notes?.toLowerCase().includes("consolidated"),
              ) ||
              unpaidInvoices.find((inv: any) => inv.agent_type === "primary") ||
              unpaidInvoices[0] ||
              (isTargetUnpaid ? targetInvoice : null);

        if (invoiceToPay) {
          await handlePayInvoice(
            invoiceToPay,
            billing,
            undefined,
            serviceId,
            readyServiceUuids,
          );
        } else {
          if (targetInvoice && isVoidOrCancelled(targetInvoice.status)) {
            toast.error("This invoice has been voided and cannot be paid.");
            setActionLoading(null);
            setInvoicesLoading(false);
            return;
          }
          const amount = serviceId
            ? serviceAmount || 0
            : billing.remaining_amount;
          await handlePay(billing.order_id, billing.agent_uuid ?? "", amount, {
            paymentType: serviceId ? "service" : "full",
            serviceId,
          });
        }
      }

      setActionLoading(null);
      setInvoicesLoading(false);
    } catch (err) {
      setActionLoading(null);
      setInvoicesLoading(false);
      console.error(err);
      toast.error("Failed to process invoice action.");
    }
  };

  const confirmAndExecute = () => {
    pendingAction?.();
    setPendingAction(null);
  };

  const fetchOrderInvoices = useCallback(async (orderUuid: string) => {
    setRowInvoicesLoading((prev) => ({
      ...prev,
      [orderUuid]: true,
    }));
    try {
      const res = await GetInvoicesByOrder(orderUuid);
      const invoicesList = Array.isArray(res.data)
        ? res.data
        : [res.data].filter(Boolean);
      setRowInvoices((prev) => ({
        ...prev,
        [orderUuid]: invoicesList,
      }));
      return invoicesList;
    } catch (err) {
      console.error("Failed to load row invoice:", err);
      return [];
    } finally {
      setRowInvoicesLoading((prev) => ({
        ...prev,
        [orderUuid]: false,
      }));
    }
  }, []);

  const fetchOrderMedia = useCallback(
    async (orderUuid: string, services?: any[]) => {
      setRowMediaLoading((prev) => ({ ...prev, [orderUuid]: true }));
      try {
        const token = localStorage.getItem("token") || "";
        const filesData = await GetFilesData(token, orderUuid);
        // API returns { data: Tour[] } where each Tour has .files[] and .links[]
        const tours: any[] = Array.isArray(filesData?.data)
          ? filesData.data
          : [];
        const files: any[] = tours.flatMap((t: any) =>
          Array.isArray(t.files) ? t.files : [],
        );
        const links: any[] = tours.flatMap((t: any) =>
          Array.isArray(t.links) ? t.links : [],
        );
        const serviceIdsWithMedia = new Set<number | string>();
        const serviceIdsWithSelectedMedia = new Set<number | string>();
        const serviceUuidLookup: Record<string, string> = {};
        const recordServiceUuid = (item: any) => {
          const resolvedUuid = item?.service?.uuid;
          if (!resolvedUuid) return;
          if (item.service_id != null) serviceUuidLookup[String(item.service_id)] = resolvedUuid;
          if (item.service?.id != null) serviceUuidLookup[String(item.service.id)] = resolvedUuid;
          if (item.order_service_uuid) serviceUuidLookup[String(item.order_service_uuid)] = resolvedUuid;
        };
        const addIdsToSet = (set: Set<number | string>, item: any) => {
          if (item.service_id != null) {
            set.add(item.service_id);
            set.add(String(item.service_id));
          }
          if (item.service?.id != null) {
            set.add(item.service.id);
            set.add(String(item.service.id));
          }
          if (item.id != null && item.service_name !== undefined) {
            set.add(item.id);
            set.add(String(item.id));
          }
          if (item.service?.uuid) {
            set.add(item.service.uuid);
          }
          if (item.order_service_uuid) {
            set.add(item.order_service_uuid);
          }
          if (item.uuid && item.service_name !== undefined) {
            set.add(item.uuid);
          }
        };

        const servicesWithFiles = new Set<number | string>();
        files.forEach((f: any) => {
          recordServiceUuid(f);
          if (f.is_hidden) return;
          if (f.is_admin_approved !== true && f.is_complimentary !== true) return;
          addIdsToSet(serviceIdsWithMedia, f);
          addIdsToSet(servicesWithFiles, f);
          if (f.is_agent_approved === true || f.is_complimentary === true) {
            addIdsToSet(serviceIdsWithSelectedMedia, f);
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

        links.forEach((l: any) => {
          if (!l.is_hidden && l.is_admin_approved === true && isLinkPresent(l)) {
            addIdsToSet(serviceIdsWithMedia, l);
            const hasFileForService =
              (l.service_id != null && servicesWithFiles.has(l.service_id)) ||
              (l.service?.uuid && servicesWithFiles.has(l.service.uuid));
            if (!hasFileForService) {
              addIdsToSet(serviceIdsWithSelectedMedia, l);
            }
          }
        });

        // Match 3D/Matterport service if any 3D link exists in tour
        const hasAny3DLink = links.some(isLinkPresent);
        const targetServices =
          Array.isArray(services) && services.length > 0
            ? services
            : billings.find((b) => b.order_uuid === orderUuid)?.services || [];

        if (hasAny3DLink && Array.isArray(targetServices)) {
          targetServices.forEach((s: any) => {
            const sName = (
              s.service_name ||
              s.service?.name ||
              s.name ||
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
                serviceIdsWithMedia.add(s.service_id);
                serviceIdsWithMedia.add(String(s.service_id));
              }
              if (s.service?.id != null) {
                serviceIdsWithMedia.add(s.service.id);
                serviceIdsWithMedia.add(String(s.service.id));
              }
              if (s.id != null) {
                serviceIdsWithMedia.add(s.id);
                serviceIdsWithMedia.add(String(s.id));
              }
              if (s.service?.uuid) {
                serviceIdsWithMedia.add(s.service.uuid);
              }
              if (s.order_service_uuid) {
                serviceIdsWithMedia.add(s.order_service_uuid);
              }
              if (s.uuid) {
                serviceIdsWithMedia.add(s.uuid);
              }
              addIdsToSet(serviceIdsWithSelectedMedia, s);
            }
          });
        }
        setRowServiceMedia((prev) => ({
          ...prev,
          [orderUuid]: serviceIdsWithMedia,
        }));
        setRowServiceSelectedMedia((prev) => ({
          ...prev,
          [orderUuid]: serviceIdsWithSelectedMedia,
        }));
        setRowServiceUuidMap((prev) => ({
          ...prev,
          [orderUuid]: serviceUuidLookup,
        }));
      } catch (err) {
        console.error("Failed to load media for billing row:", err);
        // On error, store empty set so we don't retry forever
        setRowServiceMedia((prev) => ({
          ...prev,
          [orderUuid]: new Set(),
        }));
        setRowServiceSelectedMedia((prev) => ({
          ...prev,
          [orderUuid]: new Set(),
        }));
      } finally {
        setRowMediaLoading((prev) => ({ ...prev, [orderUuid]: false }));
      }
    },
    [billings],
  );

  const toggleRow = (orderUuid: string) => {
    setExpandedRow((prev) => (prev === orderUuid ? null : orderUuid));
  };

  const handleViewRefundReceipt = (txn: any, billing: any) => {
    const mockPayment = {
      id: txn.payment_id || Math.floor(Math.random() * 1000),
      amount: txn.amount,
      paid_at: txn.paid_at,
      payment_method: txn.payment_method || "manual",
      meta: {
        notes: txn.notes || "Refund processed manually.",
      },
    };

    const mockInvoice = {
      invoice_number: `ORDER-${billing.order_id}`,
      id: billing.order_id,
      agent: {
        first_name: billing.agent_name?.split(" ")[0] || "",
        last_name: billing.agent_name?.split(" ").slice(1).join(" ") || "Agent",
        email: "",
      },
      order: {
        property: {
          address: billing.property_address || "—",
        },
      },
    };

    setSelectedRefundPayment(mockPayment);
    setSelectedReceiptInvoice(mockInvoice);
    setIsRefundReceiptOpen(true);
  };

  const loadBillings = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getBillings();
      setBillings(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load billings:", err);
      setBillings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBillings();
  }, [loadBillings]);

  // Reactive fetch for expanded order invoices and media
  useEffect(() => {
    if (!expandedRow) return;
    const currentBilling = billings.find((b) => b.order_uuid === expandedRow);
    if (!currentBilling) return;

    if (!rowInvoices[expandedRow] && !rowInvoicesLoading[expandedRow]) {
      fetchOrderInvoices(expandedRow);
    }
    if (!rowServiceMedia[expandedRow] && !rowMediaLoading[expandedRow]) {
      fetchOrderMedia(expandedRow, currentBilling.services);
    }
  }, [
    expandedRow,
    billings,
    rowInvoices,
    rowInvoicesLoading,
    rowServiceMedia,
    rowMediaLoading,
    fetchOrderInvoices,
    fetchOrderMedia,
  ]);

  const handlePaymentSuccess = useCallback(async () => {
    await loadBillings();
    if (expandedRow) {
      await fetchOrderInvoices(expandedRow);
    }
  }, [loadBillings, expandedRow, fetchOrderInvoices]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const channel = new BroadcastChannel("billing_payment_channel");
    channel.onmessage = (event) => {
      if (event.data === "payment_success") {
        handlePaymentSuccess();
      }
    };
    return () => {
      channel.close();
    };
  }, [handlePaymentSuccess]);

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    if (!sessionId || processedSessionIdRef.current === sessionId) return;
    processedSessionIdRef.current = sessionId;

    const processStripePayment = async () => {
      const loadingToastId = toast.loading(
        "Processing your payment, please wait...",
      );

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

        toast.success("Payment processed successfully!", {
          id: loadingToastId,
        });

        if (typeof window !== "undefined") {
          const channel = new BroadcastChannel("billing_payment_channel");
          channel.postMessage("payment_success");
          channel.close();
        }

        await handlePaymentSuccess();

        const params = new URLSearchParams(searchParams.toString());
        params.delete("session_id");
        params.delete("renewed");
        const query = params.toString();
        router.replace(query ? `?${query}` : window.location.pathname);

        setTimeout(() => {
          window.close();
        }, 2500);
      } catch (error) {
        console.error("Stripe session error:", error);
        toast.error(
          error instanceof Error
            ? error.message || "Unable to verify payment session."
            : "Unable to verify payment session.",
          { id: loadingToastId },
        );
      }
    };

    processStripePayment();
  }, [searchParams, router, handlePaymentSuccess]);

  const getBillingSplitInfo = useCallback(
    (billing: BillingItem) => {
      if (!currentUser) return null;
      const userUuid = currentUser.uuid || currentUser.data?.uuid;
      const userEmail = (
        currentUser.primary_email ||
        currentUser.email ||
        currentUser.data?.primary_email ||
        currentUser.data?.email ||
        ""
      )
        .toLowerCase()
        .trim();
      const userName =
        `${currentUser.first_name || ""} ${currentUser.last_name || ""}`
          .toLowerCase()
          .trim();
      const isPrimaryOwner = Boolean(
        userUuid && billing.agent_uuid === userUuid,
      );

      // Parse co_agents
      const rawCo =
        (billing as any).co_agents ||
        (billing as any).coagents ||
        (billing as any).order?.co_agents;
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
        const caName = (
          ca.name || `${ca.first_name || ""} ${ca.last_name || ""}`
        )
          .toLowerCase()
          .trim();
        const caId = ca.agent_id || ca.id || ca.uuid;
        return (
          (userEmail && caEmail && caEmail === userEmail) ||
          (userName &&
            caName &&
            (caName === userName ||
              userName.includes(caName) ||
              caName.includes(userName))) ||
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
        return {
          isOwner: isPrimaryOwner,
          isShared: !isPrimaryOwner,
          splitPercentage: pct || 0,
          coAgent: matchingCo,
          allCoAgents: coList,
        };
      }

      // Check rowInvoices
      const orderInvoices = rowInvoices[billing.order_uuid] || [];
      for (const inv of orderInvoices) {
        if (inv.split_details?.splits) {
          const foundSplit = inv.split_details.splits.find(
            (s: any) =>
              (userEmail && s.email?.toLowerCase() === userEmail) ||
              (userUuid &&
                (s.agent_uuid === userUuid || s.agent_id === currentUser.id)),
          );
          if (foundSplit) {
            const pct = Number(foundSplit.percentage || 0);
            return {
              isOwner: isPrimaryOwner,
              isShared: pct < 100,
              splitPercentage: pct,
              splitDetails: inv.split_details,
              allCoAgents: coList,
            };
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
            return {
              isOwner: true,
              isShared: true,
              splitPercentage: pct,
              allCoAgents: coList,
            };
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
            return {
              isOwner: isPrimaryOwner,
              isShared: !isPrimaryOwner,
              splitPercentage: pct,
              allCoAgents: coList,
            };
          }
        }
      }

      if (isPrimaryOwner && coList.length > 0) {
        const totalCoSplit = coList.reduce((sum: number, ca: any) => {
          return (
            sum +
            Number(ca?.split || ca?.split_percentage || ca?.percentage || 0)
          );
        }, 0);
        if (totalCoSplit > 0 && totalCoSplit < 100) {
          return {
            isOwner: true,
            isShared: true,
            splitPercentage: 100 - totalCoSplit,
            allCoAgents: coList,
          };
        }
      }

      return {
        isOwner: isPrimaryOwner,
        isShared: false,
        splitPercentage: 100,
        allCoAgents: coList,
      };
    },
    [currentUser, rowInvoices],
  );

  const uniqueAgents = Array.from(
    new Set(billings.map((billing) => billing.agent_name).filter(Boolean)),
  );

  const filteredBillings = billings.filter((billing) => {
    if (orgFilter !== "all" && String(billing.organization_id) !== orgFilter) {
      return false;
    }

    if (statusFilter !== "all" && billing.status !== statusFilter) {
      return false;
    }

    if (agentFilter !== "all" && billing.agent_name !== agentFilter) {
      return false;
    }

    if (addressFilter) {
      const searchTerm = addressFilter.toLowerCase().trim();
      const propertyAddr = (billing.property_address || "").toLowerCase();
      const propertyLoc = (billing.property_location || "").toLowerCase();
      const matchesProperty =
        propertyAddr.includes(searchTerm) || propertyLoc.includes(searchTerm);

      const matchesAddress = billing.slots.some((slot) =>
        `${slot.address || ""} ${slot.location || ""}`
          .toLowerCase()
          .includes(searchTerm),
      );
      const matchesOrderId =
        (billing.order_id != null &&
          String(billing.order_id).toLowerCase().includes(searchTerm)) ||
        (billing.order_uuid != null &&
          String(billing.order_uuid).toLowerCase().includes(searchTerm));

      if (!matchesProperty && !matchesAddress && !matchesOrderId) {
        return false;
      }
    }

    return true;
  });

  const sortedBillings = [...filteredBillings].sort((a, b) => {
    if (sortField === "created_at") {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
    }
    const orderA = a.order_id || 0;
    const orderB = b.order_id || 0;
    return sortOrder === "asc" ? orderA - orderB : orderB - orderA;
  });

  const getOrderInvoiceUrl = (billing: BillingItem) => {
    if (billing.invoices && billing.invoices.length > 0) {
      const target = getBestTargetInvoice(
        billing.invoices,
        undefined,
        undefined,
        currentUser,
        userType,
      );
      return target?.invoice_url || billing.invoices[0]?.invoice_url || null;
    }
    return null;
  };

  const handlePay = async (
    order_uuid: number,
    agent_uuid: string,
    amount: number,
    options?: {
      serviceId?: string;
      paymentType?: "full" | "service";
      serviceName?: string;
    },
  ) => {
    try {
      const url =
        typeof window !== "undefined"
          ? window.location.href
          : "/dashboard/billing";
      await createQuickBilling(order_uuid, url, agent_uuid, amount, options);
    } catch (error) {
      console.log(error);
    }
  };

  const handleRefundClick = async (
    e: React.MouseEvent,
    orderUuid: string,
    serviceUuid?: string,
    serviceAmount?: number,
  ) => {
    e.stopPropagation();
    try {
      if (serviceUuid) {
        setActionLoading({ id: serviceUuid, action: "refund" });
      } else {
        setFetchingInvoice(true);
      }
      const res = await GetInvoicesByOrder(orderUuid);
      const rawInvoicesList = Array.isArray(res.data) ? res.data : [res.data];
      const currentBilling = billings.find((b) => b.order_uuid === orderUuid);
      const invoicesList = filterVisibleInvoices(
        rawInvoicesList,
        currentBilling?.services,
      );
      const targetInvoice = getBestTargetInvoice(invoicesList, serviceUuid);

      if (targetInvoice) {
        setSelectedInvoice(targetInvoice);
        if (serviceAmount !== undefined) {
          const taxRate = parseFloat(targetInvoice.tax_rate || "0");
          setRefundDefaultAmount(serviceAmount * (1 + taxRate / 100));
        } else {
          setRefundDefaultAmount(undefined);
        }
        setIsRefundModalOpen(true);
      } else {
        toast.error("Could not find an active invoice to refund.");
      }
    } catch (error) {
      console.error("Failed to fetch invoice for refund:", error);
      toast.error("Failed to process refund request.");
    } finally {
      setFetchingInvoice(false);
      setActionLoading(null);
    }
  };

  const totalPages = Math.ceil(sortedBillings.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedBillings = sortedBillings.slice(startIndex, endIndex);

  // Mobile view for billing
  if (isMobile) {
    const orderParam = searchParams.get("order");
    if (orderParam) {
      return (
        <MobileBillingDetail
          orderId={orderParam}
          onBack={() => router.push("/dashboard/billing")}
        />
      );
    }
    return <MobileBillingOverview />;
  }

  return (
    <div>
      <div
        ref={headerRef}
        className="w-full h-[80px] font-alexandria sticky top-0 z-50 flex justify-between px-[20px] items-center"
        style={{
          backgroundColor: roleSettings.pageBg,
          boxShadow: "0px 4px 4px #0000001F",
        }}
      >
        <div className="flex items-center gap-4">
          <p
            className="text-[16px] md:text-[24px] font-[400]"
            style={{ color: roleSettings.pageTabColor }}
          >
            Billing ({sortedBillings.length})
          </p>
        </div>

        {role === "admin" && (
          <Button
            onClick={() => router.push("/dashboard/invoice/create")}
            className="w-[140px] md:w-[170px] h-[35px] md:h-[44px] rounded-[6px] text-[14px] md:text-[16px] font-[400] text-white flex gap-[5px] justify-center items-center hover:brightness-110 active:scale-[0.98] transition-all"
            style={{
              backgroundColor: roleSettings.pageTabColor,
              borderColor: roleSettings.pageTabColor,
            }}
          >
            <Plus className="h-4 w-4" /> Create Invoice
          </Button>
        )}
      </div>

      {/* Filters Section */}
      <div
        className="p-4 border-b sticky top-[80px] z-40 border-[#BBBBBB]"
        style={{ backgroundColor: roleSettings.pageBg }}
      >
        <div
          className={`grid grid-cols-1 md:grid-cols-2 ${
            isSuperAdmin
              ? "lg:grid-cols-4"
              : userType !== "agent"
                ? "lg:grid-cols-3"
                : "lg:grid-cols-2"
          } gap-4`}
        >
          {/* Organization Filter - Super Admin Only */}
          {isSuperAdmin && (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Organization
              </label>
              <Select value={orgFilter} onValueChange={setOrgFilter}>
                <SelectTrigger
                  className="w-full border-[#BBBBBB]"
                  style={{ backgroundColor: roleSettings.pageBg }}
                >
                  <SelectValue placeholder="Filter by organization" />
                </SelectTrigger>
                <SelectContent style={{ backgroundColor: roleSettings.pageBg }}>
                  <SelectItem value="all">All Organizations</SelectItem>
                  {organizations.map((org) => (
                    <SelectItem key={org.id} value={String(org.id)}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {/* Status Filter */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">
              Status
            </label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger
                className="w-full border-[#BBBBBB]"
                style={{ backgroundColor: roleSettings.pageBg }}
              >
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent style={{ backgroundColor: roleSettings.pageBg }}>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="unpaid">Unpaid</SelectItem>
                <SelectItem value="partial">Partial</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Agent Filter - Hide for agents */}
          {userType !== "agent" && (
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Agent
              </label>
              <Select value={agentFilter} onValueChange={setAgentFilter}>
                <SelectTrigger
                  className="w-full border-[#BBBBBB]"
                  style={{ backgroundColor: roleSettings.pageBg }}
                >
                  <SelectValue placeholder="Filter by agent" />
                </SelectTrigger>
                <SelectContent style={{ backgroundColor: roleSettings.pageBg }}>
                  <SelectItem value="all">All Agents</SelectItem>
                  {uniqueAgents.map((agent) => (
                    <SelectItem key={agent} value={agent ? agent : ""}>
                      {agent}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Address/Order ID Filter */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">
              Address / Order ID
            </label>
            <input
              type="text"
              placeholder="Search address or order ID..."
              value={addressFilter}
              onChange={(e) => setAddressFilter(e.target.value)}
              className="w-full px-[14px] h-[40px] py-[10px] bg-[#EEEEEE] border border-[#BBBBBB] rounded-[6px] focus:outline-none focus:ring-2 transition-all"
              style={
                {
                  backgroundColor: roleSettings.pageBg,
                  "--tw-ring-color": roleSettings.activeColor,
                } as React.CSSProperties
              }
            />
          </div>
        </div>
      </div>

      <div className="w-full relative">
        <Table className="font-alexandria px-0 overflow-x-auto whitespace-nowrap">
          <TableHeader>
            <TableRow
              className="font-alexandria h-[54px]"
              style={{ backgroundColor: roleSettings.pageBg }}
            >
              <TableHead
                className="text-[14px] font-[700] text-[#7D7D7D] pl-[20px] cursor-pointer select-none"
                style={{
                  color:
                    sortField === "order_id"
                      ? roleSettings.pageTabColor
                      : "#7D7D7D",
                }}
                onClick={() => {
                  if (sortField === "order_id") {
                    setSortOrder(sortOrder === "asc" ? "desc" : "asc");
                  } else {
                    setSortField("order_id");
                    setSortOrder("desc");
                  }
                }}
              >
                <div className="flex items-center gap-2">
                  Order ID
                  {sortField === "order_id" ? (
                    sortOrder === "asc" ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )
                  ) : (
                    <ChevronsUpDown className="w-4 h-4 text-gray-400" />
                  )}
                </div>
              </TableHead>
              {userType !== "agent" && (
                <TableHead className="text-[14px] font-[700] text-[#7D7D7D]">
                  Agent
                </TableHead>
              )}
              {isSuperAdmin && (
                <TableHead className="text-[14px] font-[700] text-[#7D7D7D]">
                  Organization
                </TableHead>
              )}
              <TableHead className="text-[14px] font-[700] text-[#7D7D7D]">
                Address
              </TableHead>
              <TableHead
                className="text-[14px] font-[700] text-[#7D7D7D] cursor-pointer select-none"
                style={{
                  color:
                    sortField === "created_at"
                      ? roleSettings.pageTabColor
                      : "#7D7D7D",
                }}
                onClick={() => {
                  if (sortField === "created_at") {
                    setSortOrder(sortOrder === "asc" ? "desc" : "asc");
                  } else {
                    setSortField("created_at");
                    setSortOrder("desc");
                  }
                }}
              >
                <div className="flex items-center gap-2">
                  Order Date
                  {sortField === "created_at" ? (
                    sortOrder === "asc" ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )
                  ) : (
                    <ChevronsUpDown className="w-4 h-4 text-gray-400" />
                  )}
                </div>
              </TableHead>
              <TableHead className="text-[14px] font-[700] text-[#7D7D7D]">
                Total Amount
              </TableHead>
              <TableHead className="text-[14px] font-[700] text-[#7D7D7D]">
                Paid Amount
              </TableHead>
              <TableHead className="text-[14px] font-[700] text-[#7D7D7D]">
                Pending Amount
              </TableHead>
              <TableHead className="text-[14px] font-[700] text-[#7D7D7D] text-center">
                Status
              </TableHead>
              <TableHead className="text-[14px] font-[700] text-[#7D7D7D] text-center">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              // Skeleton Loading State
              Array.from({ length: 5 }).map((_, index) => (
                <TableRow
                  key={index}
                  className="bg-white hover:bg-white border-b border-[#E4E4E4]"
                >
                  <TableCell className="py-4">
                    <Skeleton className="h-4 w-[60px] bg-gray-200" />
                  </TableCell>
                  {userType !== "agent" && (
                    <TableCell className="py-4">
                      <Skeleton className="h-4 w-[100px] bg-gray-200" />
                    </TableCell>
                  )}
                  {isSuperAdmin && (
                    <TableCell className="py-4">
                      <Skeleton className="h-4 w-[120px] bg-gray-200" />
                    </TableCell>
                  )}
                  <TableCell className="py-4">
                    <Skeleton className="h-4 w-[150px] bg-gray-200" />
                  </TableCell>
                  <TableCell className="py-4">
                    <Skeleton className="h-4 w-[90px] bg-gray-200" />
                  </TableCell>
                  <TableCell className="py-4">
                    <Skeleton className="h-4 w-[80px] bg-gray-200" />
                  </TableCell>
                  <TableCell className="py-4">
                    <Skeleton className="h-4 w-[80px] bg-gray-200" />
                  </TableCell>
                  <TableCell className="py-4">
                    <Skeleton className="h-4 w-[80px] bg-gray-200" />
                  </TableCell>
                  <TableCell className="py-4 text-center px-[20px]">
                    <Skeleton className="h-5 w-[60px] bg-gray-200 rounded-full mx-auto" />
                  </TableCell>
                  <TableCell className="py-4 text-center">
                    <Skeleton className="h-5 w-5 bg-gray-200 rounded mx-auto" />
                  </TableCell>
                </TableRow>
              ))
            ) : paginatedBillings.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={
                    (userType !== "agent" ? 1 : 0) + (isSuperAdmin ? 1 : 0) + 8
                  }
                  className="py-10 text-center text-gray-500 text-lg"
                >
                  No billings found.
                </TableCell>
              </TableRow>
            ) : (
              paginatedBillings.map((billing) => {
                const orderInvoiceUrl = getOrderInvoiceUrl(billing);
                const address = billing.property_address
                  ? `${billing.property_address}${billing.property_location ? `, ${billing.property_location}` : ""}`
                  : billing.slots?.[0]
                    ? `${billing.slots[0].address}${billing.slots[0].location ? `, ${billing.slots[0].location}` : ""}`
                    : "N/A";

                const orderInvoices = rowInvoices[billing.order_uuid] || [];
                const {
                  primaryInvoice,
                  grandTotalVal: rowGrandTotal,
                } = resolveOrderInvoiceTotals(orderInvoices, billing);
                const isRowOrderRefunded =
                  isRefunded(billing.status) ||
                  isRefunded(primaryInvoice?.status);
                const safeTotalPaid = Math.max(0, billing.total_paid || 0);
                const rawRemaining = rowGrandTotal - safeTotalPaid;
                const rowRemaining =
                  billing.status === "paid" ||
                  isRowOrderRefunded ||
                  rawRemaining <= 0.02
                    ? 0
                    : Math.max(0, rawRemaining);

                const splitInfo = getBillingSplitInfo(billing);
                const isCoAgentUser =
                  userType === "agent" && isUserCoAgent(currentUser, userType);
                const isAgentShared =
                  userType === "agent" &&
                  splitInfo?.isShared &&
                  (splitInfo?.splitPercentage || 0) > 0;
                const isCoAgentShared = isAgentShared;
                const splitMultiplier = isAgentShared
                  ? (splitInfo?.splitPercentage || 100) / 100
                  : 1;

                const displayGrandTotal = rowGrandTotal * splitMultiplier;
                const displayTotalPaid = isRowOrderRefunded
                  ? 0
                  : safeTotalPaid * splitMultiplier;
                const displayRemaining = isRowOrderRefunded
                  ? 0
                  : rowRemaining * splitMultiplier;

                return (
                  <React.Fragment key={billing.order_uuid}>
                    {/* Main Order Row */}
                    <TableRow
                      onClick={() => toggleRow(billing.order_uuid)}
                      className="cursor-pointer hover:bg-gray-100"
                    >
                      <TableCell className="text-[15px] py-[19px] font-[400] text-[#7D7D7D]">
                        #{billing.order_id}
                      </TableCell>
                      {userType !== "agent" && (
                        <TableCell
                          className={`text-[15px] py-[19px] font-[400] ${userType}-text`}
                        >
                          {billing.agent_name || "N/A"}
                        </TableCell>
                      )}
                      {isSuperAdmin && (
                        <TableCell className="text-[15px] py-[19px] font-[400] text-[#7D7D7D]">
                          {billing.organization?.name || "Global / None"}
                        </TableCell>
                      )}
                      <TableCell className="text-[15px] py-[19px] font-[400] text-[#7D7D7D]">
                        {address}
                      </TableCell>
                      <TableCell className="text-[15px] py-[19px] font-[400] text-[#7D7D7D]">
                        {formatOrderDate(billing.created_at)}
                      </TableCell>
                      <TableCell className="text-[15px] py-[19px] font-[400] text-[#7D7D7D]">
                        {billing.all_co_agent_invoices_transferred ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>
                              {displayGrandTotal.toLocaleString("en-US", {
                                style: "currency",
                                currency: "USD",
                              })}
                            </span>
                            {isCoAgentShared && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-700 border border-blue-200">
                                Split ({splitInfo?.splitPercentage}%)
                              </span>
                            )}
                            {billing.has_transferred_invoices && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200 uppercase">
                                <ArrowRightLeft className="h-2.5 w-2.5" />
                                Transferred
                              </span>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-[15px] py-[19px] font-[400] text-[#6BAE41]">
                        {billing.all_co_agent_invoices_transferred ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          displayTotalPaid.toLocaleString("en-US", {
                            style: "currency",
                            currency: "USD",
                          })
                        )}
                      </TableCell>
                      <TableCell className="text-[15px] py-[19px] font-[400] text-[#E06D5E]">
                        {billing.all_co_agent_invoices_transferred ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          displayRemaining.toLocaleString("en-US", {
                            style: "currency",
                            currency: "USD",
                          })
                        )}
                      </TableCell>
                      <TableCell className="text-[10px] py-[19px] px-[20px] text-center font-[400] text-[#7D7D7D]">
                        {billing.all_co_agent_invoices_transferred ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[10px] text-[10px] font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200 uppercase leading-none">
                            <ArrowRightLeft className="h-2.5 w-2.5" />
                            Transferred
                          </span>
                        ) : (
                          <label
                            className={`px-[7px] py-[1.5px] text-white rounded-[10px] leading-[100%] 
                                 ${
                                   billing.status === "paid"
                                     ? "!bg-[#6BAE41]" // green
                                     : billing.status === "unpaid"
                                       ? "!bg-[#E06D5E]" // red
                                       : billing.status === "partial"
                                         ? "!bg-[#DC9600]" // orange (partial)
                                         : "!bg-[#E06D5E]"
                                 }`}
                          >
                            {billing.status}
                          </label>
                        )}
                      </TableCell>
                      <TableCell className="w-[120px] text-center">
                        <div className="flex items-center justify-center gap-3">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 transition-colors"
                            style={{ color: "#7D7D7D" }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color =
                                roleSettings.activeColor;
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = "#7D7D7D";
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInvoiceAction(billing, "view");
                            }}
                            title="View Invoice"
                          >
                            {actionLoading?.id === billing.order_id &&
                            actionLoading?.action === "view" ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <FileText className="h-4 w-4" />
                            )}
                          </Button>
                          {expandedRow === billing.order_uuid ? (
                            <ChevronUp className="h-5 w-5 text-gray-600" />
                          ) : (
                            <ChevronDown className="h-5 w-5 text-gray-600" />
                          )}
                        </div>
                      </TableCell>
                    </TableRow>

                    {/* Expanded Services Row */}
                    {expandedRow === billing.order_uuid &&
                      (() => {
                        const orderInvoices =
                          rowInvoices[billing.order_uuid] || [];
                        const isRowInvoicesLoading =
                          !!rowInvoicesLoading[billing.order_uuid];
                        const hasLoadedInvoices = Array.isArray(
                          rowInvoices[billing.order_uuid],
                        );
                        const targetOrderInvoice = getBestTargetInvoice(
                          orderInvoices,
                          undefined,
                          undefined,
                          currentUser,
                          userType,
                        );
                        const resolvedExpandedTotals = resolveOrderInvoiceTotals(
                          orderInvoices,
                          billing,
                          targetOrderInvoice,
                        );
                        const primaryInvoice =
                          resolvedExpandedTotals.primaryInvoice;

                        const isOrderPaid =
                          billing.status === "paid" ||
                          (orderInvoices.length > 0 &&
                            orderInvoices.every(
                              (inv) =>
                                isPaidOrSucceeded(inv.status) ||
                                isPartiallyRefunded(inv.status),
                            ));
                        const isOrderRefunded =
                          isRefunded(billing.status) ||
                          isRefunded(targetOrderInvoice?.status);

                        const actualOrderCancelled =
                          isVoidOrCancelled(billing.status) ||
                          isVoidOrCancelled((billing as any).order_status) ||
                          (orderInvoices.length > 0 &&
                            isVoidOrCancelled(
                              orderInvoices[0]?.order?.order_status,
                            ));
                        const isOrderCancelledOrVoid =
                          actualOrderCancelled ||
                          (targetOrderInvoice
                            ? isVoidOrCancelled(targetOrderInvoice.status)
                            : orderInvoices.length > 0 &&
                              orderInvoices.every((inv) =>
                                isVoidOrCancelled(inv.status),
                              ));

                        const hasCancellationFee = orderInvoices.some(
                          (inv) =>
                            !isVoidOrCancelled(inv.status) &&
                            (isAppointmentFeeInvoice(inv) ||
                              inv.items?.some((i: any) =>
                                /(?:cancellation|reschedule) fee/i.test(i.description || ""),
                              )),
                        );

                        const taxRate = resolvedExpandedTotals.taxRate;
                        const orderHasSplits =
                          Boolean(
                            (billing as any).split_invoice ||
                            (billing as any).order?.split_invoice,
                          ) ||
                          orderInvoices.some(
                            (inv: any) =>
                              inv.agent_type === "co-agent" ||
                              inv.agent_type === "co_agent" ||
                              inv.is_co_agent ||
                              (inv.split_details?.splits &&
                                inv.split_details.splits.length > 1),
                          );

                        const splitTotals = orderHasSplits
                          ? computeSplitOrderInvoiceTotals(orderInvoices)
                          : { subtotal: 0, tax: 0, total: 0, paid: 0, taxDetails: null };
                        const combinedInvoicesTotal = splitTotals.total;
                        const combinedInvoicesSubtotal = splitTotals.subtotal;
                        const combinedInvoicesTax = splitTotals.tax;
                        const combinedInvoicesPaid = splitTotals.paid;

                        const orderTaxDetails =
                          (orderHasSplits && splitTotals.taxDetails) ||
                          primaryInvoice?.tax_details ||
                          billing.tax_details ||
                          null;

                        const subtotalVal =
                          orderHasSplits && combinedInvoicesSubtotal > 0
                            ? combinedInvoicesSubtotal
                            : resolvedExpandedTotals.subtotalVal;
                        const taxAmount =
                          orderHasSplits && combinedInvoicesTax > 0
                            ? combinedInvoicesTax
                            : resolvedExpandedTotals.taxAmount;
                        const grandTotalVal =
                          orderHasSplits && combinedInvoicesTotal > 0
                            ? combinedInvoicesTotal
                            : resolvedExpandedTotals.grandTotalVal;
                        const totalRefunded = billing.total_refunded || 0;
                        const effectiveGrandTotal = Math.max(
                          0,
                          grandTotalVal - totalRefunded,
                        );
                        const safeRowTotalPaid =
                          orderHasSplits && combinedInvoicesPaid > 0
                            ? combinedInvoicesPaid
                            : Math.max(0, billing.total_paid || 0);
                        const rawRowRemaining =
                          effectiveGrandTotal - safeRowTotalPaid;
                        const displayRemaining =
                          isOrderPaid ||
                          isOrderRefunded ||
                          (actualOrderCancelled && !hasCancellationFee) ||
                          rawRowRemaining <= 0.02
                            ? 0
                            : Math.max(0, rawRowRemaining);
                        // Agent media restriction: for Pay All, check uploaded + selected media
                        const serviceMediaSet =
                          rowServiceMedia[billing.order_uuid];
                        const serviceSelectedMediaSet =
                          rowServiceSelectedMedia[billing.order_uuid];
                        const agentMediaRestriction =
                          userType === "agent" && serviceMediaSet !== undefined;
                        const isOwnSharePaidForAgent = (svc: any): boolean => {
                          const svcStatus = (svc.status || "").toLowerCase();
                          if (isPaidOrSucceeded(svcStatus)) return true;
                          if (!orderHasSplits || userType !== "agent") return false;
                          return getSplitServicePaymentState({
                            invoices: orderInvoices,
                            booking: svc,
                            orderData: billing,
                            userType,
                            currentUser,
                            isCoAgentView: isCoAgentUser,
                          }).isOwnSharePaid;
                        };
                        const servicesWithoutMedia = agentMediaRestriction
                          ? billing.services.filter((svc) => {
                              const svcStatus = (svc.status || "").toLowerCase();
                              if (
                                isOwnSharePaidForAgent(svc) ||
                                isRefunded(svcStatus) ||
                                svcStatus === "cancelled" ||
                                svcStatus === "canceled"
                              ) {
                                return false;
                              }
                              if (
                                hasAttachedDIYFeatureSheet(svc) ||
                                isDIYOrPrintService(svc)
                              ) {
                                return false;
                              }
                              const svcId = svc.service_id;
                              const hasMedia =
                                serviceMediaSet.has(svcId) ||
                                serviceMediaSet.has(String(svcId)) ||
                                (svc.order_service_uuid &&
                                  serviceMediaSet.has(
                                    svc.order_service_uuid,
                                  )) ||
                                (svc.uuid && serviceMediaSet.has(svc.uuid));
                              const isCompleted = Boolean(
                                (svc as any).is_completed,
                              );
                              return !isCompleted && !hasMedia;
                            })
                          : [];
                        const servicesWithoutSelectedMedia =
                          agentMediaRestriction &&
                          serviceSelectedMediaSet !== undefined
                            ? billing.services.filter((svc) => {
                                const svcStatus = (
                                  svc.status || ""
                                ).toLowerCase();
                                if (
                                  isOwnSharePaidForAgent(svc) ||
                                  isRefunded(svcStatus) ||
                                  svcStatus === "cancelled" ||
                                  svcStatus === "canceled"
                                ) {
                                  return false;
                                }
                                if (
                                  hasAttachedDIYFeatureSheet(svc) ||
                                  isDIYOrPrintService(svc)
                                ) {
                                  return false;
                                }
                                const svcId = svc.service_id;
                                const hasMedia =
                                  serviceMediaSet.has(svcId) ||
                                  serviceMediaSet.has(String(svcId)) ||
                                  (svc.order_service_uuid &&
                                    serviceMediaSet.has(
                                      svc.order_service_uuid,
                                    )) ||
                                  (svc.uuid && serviceMediaSet.has(svc.uuid));
                                if (!hasMedia) return false;
                                const hasSelected =
                                  serviceSelectedMediaSet.has(svcId) ||
                                  serviceSelectedMediaSet.has(String(svcId)) ||
                                  (svc.order_service_uuid &&
                                    serviceSelectedMediaSet.has(
                                      svc.order_service_uuid,
                                    )) ||
                                  (svc.uuid &&
                                    serviceSelectedMediaSet.has(svc.uuid));
                                return !hasSelected;
                              })
                            : [];
                        const unpaidActiveServices = billing.services.filter(
                          (svc) => {
                            const svcStatus = (svc.status || "").toLowerCase();
                            return (
                              !isOwnSharePaidForAgent(svc) &&
                              !isRefunded(svcStatus) &&
                              svcStatus !== "cancelled" &&
                              svcStatus !== "canceled"
                            );
                          },
                        );
                        const blockedServiceKeys = new Set(
                          [
                            ...servicesWithoutMedia,
                            ...servicesWithoutSelectedMedia,
                          ].map((svc) =>
                            String(
                              svc.order_service_uuid ||
                                svc.uuid ||
                                svc.service_id,
                            ),
                          ),
                        );
                        const readyUnpaidServices = agentMediaRestriction
                          ? unpaidActiveServices.filter(
                              (svc) =>
                                !blockedServiceKeys.has(
                                  String(
                                    svc.order_service_uuid ||
                                      svc.uuid ||
                                      svc.service_id,
                                  ),
                                ),
                            )
                          : [];
                        const readyUnpaidServiceUuids = readyUnpaidServices
                          .map((svc) => svc.order_service_uuid || svc.uuid)
                          .filter((u): u is string => Boolean(u));
                        const hasPartialReadyServices =
                          agentMediaRestriction &&
                          !hasCancellationFee &&
                          readyUnpaidServiceUuids.length > 0 &&
                          (servicesWithoutMedia.length > 0 ||
                            servicesWithoutSelectedMedia.length > 0);
                        const payAllBlockedByMedia =
                          agentMediaRestriction &&
                          servicesWithoutMedia.length > 0 &&
                          !hasPartialReadyServices;
                        const fullInvoiceBlockedByIncomplete =
                          agentMediaRestriction &&
                          servicesWithoutMedia.length > 0;

                        const isPartiallyRefundedOrder =
                          isPartiallyRefunded(billing.status) ||
                          isPartiallyRefunded(primaryInvoice?.status);

                        const shouldShowPayAll =
                          displayRemaining > 0 &&
                          (!isOrderCancelledOrVoid || hasCancellationFee) &&
                          !isOrderPaid &&
                          !isOrderRefunded &&
                          !isPartiallyRefundedOrder;
                        const hasInvoice = orderInvoices.length > 0;

                        if (billing.all_co_agent_invoices_transferred) {
                          return (
                            <TableRow className="bg-gray-50/50">
                              <TableCell
                                colSpan={
                                  (userType !== "agent" ? 1 : 0) +
                                  (isSuperAdmin ? 1 : 0) +
                                  8
                                }
                                className="p-0 whitespace-normal"
                              >
                                <div className="p-6">
                                  <div className="flex flex-col items-center justify-center rounded-[8px] border border-indigo-200 bg-indigo-50/70 px-6 py-8 text-center">
                                    <ArrowRightLeft className="h-7 w-7 text-indigo-600 mb-3" />
                                    <h3 className="text-[16px] font-bold text-indigo-950 mb-1">
                                      Invoices &amp; Services Transferred
                                    </h3>
                                    <p className="text-[13px] text-indigo-900/80 max-w-md">
                                      All of your invoices and services for this
                                      order have been transferred to the main
                                      agent.
                                    </p>
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        }

                        return (
                          <TableRow className="bg-gray-50/50">
                            <TableCell
                              colSpan={
                                (userType !== "agent" ? 1 : 0) +
                                (isSuperAdmin ? 1 : 0) +
                                8
                              }
                              className="p-0 whitespace-normal"
                            >
                              <div className="overflow-visible transition-all duration-300 p-6 whitespace-normal">
                                <div className="space-y-4">
                                  {/* Order Summary */}
                                  <div className="bg-white p-6 rounded-[6px] border border-[#BBBBBB]">
                                    <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-4 md:gap-0">
                                      <h3
                                        className="text-[16px] font-[600] uppercase tracking-wide font-alexandria m-0"
                                        style={{
                                          color: roleSettings.pageTabColor,
                                        }}
                                      >
                                        Order Summary
                                      </h3>
                                      <div className="flex flex-wrap items-center gap-4">
                                        {orderInvoiceUrl && (
                                          <a
                                            href={orderInvoiceUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center gap-1 text-xs font-medium hover:underline"
                                            style={{
                                              color: roleSettings.activeColor,
                                            }}
                                          >
                                            <ExternalLink className="w-4 h-4" />
                                            Stripe Invoice
                                          </a>
                                        )}
                                        <div className="flex flex-wrap gap-2 items-center">
                                          {isRowInvoicesLoading &&
                                          !hasLoadedInvoices ? (
                                            <Button
                                              disabled
                                              className="h-[35px] px-4 border border-[#BBBBBB] text-gray-400 bg-gray-50 rounded-[6px] text-xs font-normal flex items-center justify-center min-w-[100px] cursor-not-allowed opacity-80"
                                            >
                                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />{" "}
                                              Loading...
                                            </Button>
                                          ) : targetOrderInvoice ? (
                                            <>
                                              <Button
                                                onClick={() =>
                                                  handleInvoiceAction(
                                                    billing,
                                                    "view",
                                                  )
                                                }
                                                disabled={
                                                  actionLoading !== null ||
                                                  (userType === "agent" &&
                                                    fullInvoiceBlockedByIncomplete)
                                                }
                                                title={
                                                  userType === "agent" &&
                                                  fullInvoiceBlockedByIncomplete
                                                    ? "Invoices are currently being calculated and will be available once all services are ready."
                                                    : undefined
                                                }
                                                className={`h-[35px] px-4 border border-[#BBBBBB] text-[#666666] bg-white rounded-[6px] text-xs font-normal transition-colors flex items-center justify-center min-w-[100px] ${
                                                  userType === "agent" &&
                                                  fullInvoiceBlockedByIncomplete
                                                    ? "opacity-50 cursor-not-allowed"
                                                    : "cursor-pointer"
                                                }`}
                                                onMouseEnter={(e) => {
                                                  if (
                                                    userType === "agent" &&
                                                    fullInvoiceBlockedByIncomplete
                                                  )
                                                    return;
                                                  e.currentTarget.style.backgroundColor =
                                                    roleSettings.pageTabColor;
                                                  e.currentTarget.style.color =
                                                    "white";
                                                  e.currentTarget.style.borderColor =
                                                    roleSettings.pageTabColor;
                                                }}
                                                onMouseLeave={(e) => {
                                                  e.currentTarget.style.backgroundColor =
                                                    "white";
                                                  e.currentTarget.style.color =
                                                    "#666666";
                                                  e.currentTarget.style.borderColor =
                                                    "#BBBBBB";
                                                }}
                                              >
                                                {actionLoading?.id ===
                                                  billing.order_id &&
                                                actionLoading?.action ===
                                                  "view" ? (
                                                  <>
                                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                                    Loading...
                                                  </>
                                                ) : (
                                                  "Invoice"
                                                )}
                                              </Button>
                                              <Button
                                                onClick={() =>
                                                  handleDownloadInvoice(
                                                    targetOrderInvoice,
                                                  )
                                                }
                                                disabled={
                                                  (userType === "agent" &&
                                                    fullInvoiceBlockedByIncomplete) ||
                                                  downloadingInvoiceUuid ===
                                                    targetOrderInvoice.uuid
                                                }
                                                className={`h-[35px] px-3 border border-[#BBBBBB] text-[#666666] bg-white rounded-[6px] text-xs font-normal transition-colors flex items-center justify-center gap-1.5 ${
                                                  userType === "agent" &&
                                                  fullInvoiceBlockedByIncomplete
                                                    ? "opacity-50 cursor-not-allowed"
                                                    : "cursor-pointer"
                                                }`}
                                                title={
                                                  userType === "agent" &&
                                                  fullInvoiceBlockedByIncomplete
                                                    ? "Invoices are currently being calculated and will be available once all services are ready."
                                                    : "Download Invoice PDF"
                                                }
                                                onMouseEnter={(e) => {
                                                  if (
                                                    userType === "agent" &&
                                                    fullInvoiceBlockedByIncomplete
                                                  )
                                                    return;
                                                  e.currentTarget.style.backgroundColor =
                                                    roleSettings.pageTabColor;
                                                  e.currentTarget.style.color =
                                                    "white";
                                                  e.currentTarget.style.borderColor =
                                                    roleSettings.pageTabColor;
                                                }}
                                                onMouseLeave={(e) => {
                                                  e.currentTarget.style.backgroundColor =
                                                    "white";
                                                  e.currentTarget.style.color =
                                                    "#666666";
                                                  e.currentTarget.style.borderColor =
                                                    "#BBBBBB";
                                                }}
                                              >
                                                {downloadingInvoiceUuid ===
                                                targetOrderInvoice.uuid ? (
                                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                  <Download className="h-3.5 w-3.5" />
                                                )}
                                                <span>Download PDF</span>
                                              </Button>
                                            </>
                                          ) : (
                                            <Button
                                              disabled
                                              className="h-[35px] px-4 border border-gray-200 text-gray-400 bg-gray-100 rounded-[6px] text-xs font-normal flex items-center justify-center min-w-[100px] cursor-not-allowed opacity-80"
                                            >
                                              No Invoice
                                            </Button>
                                          )}

                                          {shouldShowPayAll &&
                                            (payAllBlockedByMedia ? (
                                              <TooltipProvider
                                                delayDuration={0}
                                              >
                                                <Tooltip>
                                                  <TooltipTrigger asChild>
                                                    <span className="inline-block cursor-not-allowed">
                                                      <Button
                                                        disabled
                                                        className="h-[35px] px-4 text-white rounded-[6px] text-xs font-normal opacity-50 cursor-not-allowed min-w-[100px]"
                                                        style={{
                                                          backgroundColor:
                                                            roleSettings.pageTabColor,
                                                        }}
                                                      >
                                                        {hasCancellationFee
                                                          ? "Pay Cancellation Fee"
                                                          : "Pay for All Available Services"}
                                                      </Button>
                                                    </span>
                                                  </TooltipTrigger>
                                                  <TooltipContent
                                                    side="left"
                                                    align="center"
                                                    className="max-w-xs bg-gray-900 text-white p-3 rounded-md shadow-2xl border border-gray-700 z-[99999] text-left font-sans leading-relaxed"
                                                  >
                                                    <span className="font-semibold block mb-1 text-amber-400">
                                                      ⚠ Payment Unavailable
                                                    </span>
                                                    {servicesWithoutMedia.length ===
                                                    1 ? (
                                                      <span>
                                                        Media for{" "}
                                                        {
                                                          servicesWithoutMedia[0]
                                                            .service_name
                                                        }{" "}
                                                        has not been uploaded by
                                                        the vendor yet. Payment
                                                        will be available once
                                                        the media is added.
                                                      </span>
                                                    ) : (
                                                      <div>
                                                        <span className="block mb-1">
                                                          Media has not yet been
                                                          uploaded for the
                                                          following services:
                                                        </span>
                                                        <ul className="list-disc list-inside space-y-0.5 my-1 font-medium text-amber-200/90">
                                                          {servicesWithoutMedia.map(
                                                            (s) => (
                                                              <li
                                                                key={
                                                                  s.service_id
                                                                }
                                                              >
                                                                {s.service_name}
                                                              </li>
                                                            ),
                                                          )}
                                                        </ul>
                                                        <span className="block mt-1">
                                                          Payment will be
                                                          available once the
                                                          required media has
                                                          been added.
                                                        </span>
                                                      </div>
                                                    )}
                                                  </TooltipContent>
                                                </Tooltip>
                                              </TooltipProvider>
                                            ) : (
                                              <Button
                                                onClick={() => {
                                                  if (
                                                    userType === "agent" &&
                                                    !hasCancellationFee &&
                                                    !hasPartialReadyServices &&
                                                    servicesWithoutSelectedMedia.length >
                                                      0
                                                  ) {
                                                    const missingSvc =
                                                      servicesWithoutSelectedMedia[0];
                                                    setSelectMediaModalTarget({
                                                      orderUuid:
                                                        billing.order_uuid,
                                                      serviceId: String(
                                                        missingSvc?.uuid ||
                                                          missingSvc?.order_service_uuid ||
                                                          missingSvc?.service_id ||
                                                          "",
                                                      ),
                                                      serviceName:
                                                        missingSvc?.service_name,
                                                    });
                                                    return;
                                                  }
                                                  handleInvoiceAction(
                                                    billing,
                                                    "pay",
                                                    undefined,
                                                    undefined,
                                                    undefined,
                                                    undefined,
                                                    hasPartialReadyServices
                                                      ? readyUnpaidServiceUuids
                                                      : undefined,
                                                  );
                                                }}
                                                disabled={
                                                  actionLoading !== null
                                                }
                                                title={
                                                  hasPartialReadyServices
                                                    ? `Pay your ${readyUnpaidServiceUuids.length} ready service(s) now on the main invoice. Remaining services stay unpaid until ready.`
                                                    : undefined
                                                }
                                                className="h-[35px] px-4 text-white rounded-[6px] text-xs font-normal transition-all flex items-center justify-center min-w-[100px] cursor-pointer hover:brightness-110 active:scale-[0.98]"
                                                style={{
                                                  backgroundColor:
                                                    roleSettings.pageTabColor,
                                                }}
                                              >
                                                {actionLoading?.id ===
                                                  billing.order_id &&
                                                actionLoading?.action ===
                                                  "pay" ? (
                                                  <>
                                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                                    Processing...
                                                  </>
                                                ) : hasCancellationFee ? (
                                                  "Pay Cancellation Fee"
                                                ) : hasPartialReadyServices ? (
                                                  `Pay Ready Services (${readyUnpaidServiceUuids.length} of ${unpaidActiveServices.length})`
                                                ) : (
                                                  "Pay for All Available Services"
                                                )}
                                              </Button>
                                            ))}

                                          {role === "admin" &&
                                            shouldShowPayAll && (
                                              <Button
                                                onClick={async () => {
                                                  try {
                                                    setActionLoading({
                                                      id: billing.order_id,
                                                      action: "pay",
                                                    });
                                                    const res =
                                                      await GetInvoicesByOrder(
                                                        billing.order_uuid,
                                                      );
                                                    const invoicesList =
                                                      Array.isArray(res.data)
                                                        ? res.data
                                                        : [res.data];
                                                    const invoiceToPay =
                                                      getBestTargetInvoice(
                                                        invoicesList,
                                                        undefined,
                                                        undefined,
                                                        currentUser,
                                                        userType,
                                                      );

                                                    if (
                                                      invoiceToPay &&
                                                      !isVoidOrCancelled(
                                                        invoiceToPay.status,
                                                      )
                                                    ) {
                                                      handleOpenManualPayment(
                                                        invoiceToPay,
                                                      );
                                                    } else {
                                                      toast.error(
                                                        "No valid invoice found to mark as paid.",
                                                      );
                                                    }
                                                  } catch (err) {
                                                    console.error(
                                                      "Failed to load invoice for manual payment:",
                                                      err,
                                                    );
                                                    toast.error(
                                                      "Failed to load invoice.",
                                                    );
                                                  } finally {
                                                    setActionLoading(null);
                                                  }
                                                }}
                                                disabled={
                                                  actionLoading !== null
                                                }
                                                className="h-[35px] px-4 text-emerald-600 bg-white border border-emerald-500 rounded-[6px] text-xs font-normal transition-all flex items-center justify-center min-w-[100px] cursor-pointer hover:bg-emerald-600 hover:text-white active:scale-[0.98]"
                                              >
                                                {actionLoading?.id ===
                                                  billing.order_id &&
                                                actionLoading?.action ===
                                                  "pay" ? (
                                                  <>
                                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                                    Loading...
                                                  </>
                                                ) : (
                                                  "Mark Paid"
                                                )}
                                              </Button>
                                            )}

                                          {isOrderPaid && !isOrderRefunded && (
                                            <Button
                                              disabled
                                              className="h-[35px] px-4 text-white rounded-[6px] text-xs font-normal flex items-center justify-center min-w-[100px] bg-[#6BAE41] cursor-not-allowed opacity-90"
                                            >
                                              Paid
                                            </Button>
                                          )}

                                          {role === "admin" &&
                                            isOrderPaid &&
                                            !isOrderRefunded && (
                                              <Button
                                                variant="outline"
                                                onClick={(e) =>
                                                  handleRefundClick(
                                                    e,
                                                    billing.order_uuid,
                                                  )
                                                }
                                                className="h-[35px] px-4 border border-orange-200 text-orange-600 rounded-[6px] text-xs font-normal transition-colors flex items-center justify-center min-w-[100px] cursor-pointer hover:bg-orange-50"
                                                disabled={fetchingInvoice}
                                              >
                                                {fetchingInvoice ? (
                                                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                                ) : (
                                                  <RotateCcw className="h-4 w-4 mr-2" />
                                                )}{" "}
                                                Refund
                                              </Button>
                                            )}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-sm">
                                      <div className="min-w-0">
                                        <p className="text-gray-600 mb-1">
                                          Property Address
                                        </p>
                                        <p className="font-medium whitespace-normal break-words leading-snug">
                                          {billing.property_address || "—"}
                                          {billing.property_location
                                            ? `, ${billing.property_location}`
                                            : ""}
                                        </p>
                                      </div>
                                      {role !== "agent" && (
                                        <div className="min-w-0">
                                          <p className="text-gray-600 mb-1">
                                            Vendors
                                          </p>
                                          <p className="font-medium whitespace-normal break-words leading-snug">
                                            {Array.from(
                                              new Set(
                                                billing.slots
                                                  .map(
                                                    (slot) => slot.vendor_name,
                                                  )
                                                  .filter(
                                                    (name): name is string =>
                                                      Boolean(
                                                        name && name.trim(),
                                                      ),
                                                  ),
                                              ),
                                            ).join(", ") || "—"}
                                          </p>
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <p className="text-gray-600 mb-1">
                                          Created Date
                                        </p>
                                        <p className="font-medium whitespace-normal break-words leading-snug">
                                          {formatOrderDate(billing.created_at)}
                                        </p>
                                      </div>
                                    </div>

                                    {/* GST Breakdown container */}
                                    {rowInvoicesLoading[billing.order_uuid] ? (
                                      <div className="flex items-center gap-2 text-xs text-gray-500 mt-4 pt-4 border-t border-gray-100">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        <span>
                                          Loading pricing & tax breakdown...
                                        </span>
                                      </div>
                                    ) : hasInvoice ? (
                                      <>
                                        <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap justify-between items-center gap-4 text-sm font-alexandria">
                                          <div className="flex gap-6">
                                            {(() => {
                                              const packageDiscountItem =
                                                primaryInvoice?.items?.find(
                                                  (i: any) =>
                                                    i.description
                                                      ?.toLowerCase()
                                                      .includes(
                                                        "package discount",
                                                      ),
                                                );

                                              // Sum all package discount items across all invoices for this order
                                              const allOrderDiscountItemsSum =
                                                orderInvoices
                                                  .flatMap(
                                                    (inv: any) =>
                                                      inv.items || [],
                                                  )
                                                  .filter((i: any) =>
                                                    i.description
                                                      ?.toLowerCase()
                                                      .includes(
                                                        "package discount",
                                                      ),
                                                  )
                                                  .reduce(
                                                    (sum: number, i: any) =>
                                                      sum +
                                                      Math.abs(
                                                        parseFloat(
                                                          i.amount || "0",
                                                        ),
                                                      ),
                                                    0,
                                                  );

                                              // If primary invoice has the package discount line (consolidated invoice), use it.
                                              // Otherwise, if multiple service invoices exist, use their combined discount sum.
                                              let packageDiscountVal =
                                                packageDiscountItem
                                                  ? Math.abs(
                                                      parseFloat(
                                                        packageDiscountItem.amount ||
                                                          "0",
                                                      ),
                                                    )
                                                  : allOrderDiscountItemsSum;

                                              // Fallback to billing.package percentage if no discount line items
                                              if (
                                                packageDiscountVal === 0 &&
                                                billing.package
                                              ) {
                                                const discPercent = parseFloat(
                                                  billing.package.discount ??
                                                    billing.package
                                                      .package_discount ??
                                                    "0",
                                                );
                                                const discType = (
                                                  billing.package
                                                    .discount_type ??
                                                  billing.package
                                                    .package_discount_type ??
                                                  "percentage"
                                                ).toLowerCase();
                                                if (
                                                  discPercent > 0 &&
                                                  discType === "percentage"
                                                ) {
                                                  const originalSubtotal =
                                                    subtotalVal /
                                                    (1 - discPercent / 100);
                                                  packageDiscountVal =
                                                    Math.round(
                                                      (originalSubtotal -
                                                        subtotalVal) *
                                                        100,
                                                    ) / 100;
                                                }
                                              }

                                              const packageName =
                                                billing.package?.name ||
                                                (billing.package as any)
                                                  ?.package_name ||
                                                null;

                                              if (
                                                packageDiscountVal > 0 &&
                                                !(
                                                  userType === "agent" &&
                                                  payAllBlockedByMedia
                                                )
                                              ) {
                                                return (
                                                  <>
                                                    <div>
                                                      <span className="text-gray-500 block text-xs">
                                                        Original Subtotal
                                                      </span>
                                                      <span className="font-semibold text-gray-500 line-through">
                                                        {(
                                                          subtotalVal +
                                                          packageDiscountVal
                                                        ).toLocaleString(
                                                          "en-US",
                                                          {
                                                            style: "currency",
                                                            currency: "USD",
                                                          },
                                                        )}
                                                      </span>
                                                    </div>
                                                    <div>
                                                      <span className="text-gray-500 block text-xs">
                                                        Discount{" "}
                                                        {packageName
                                                          ? `(${packageName})`
                                                          : ""}
                                                      </span>
                                                      <span className="font-semibold text-emerald-600">
                                                        -
                                                        {packageDiscountVal.toLocaleString(
                                                          "en-US",
                                                          {
                                                            style: "currency",
                                                            currency: "USD",
                                                          },
                                                        )}
                                                      </span>
                                                    </div>
                                                  </>
                                                );
                                              }
                                              return null;
                                            })()}
                                             <div>
                                               <span className="text-gray-500 block text-xs">
                                                 Subtotal
                                               </span>
                                               <span className="font-semibold text-gray-700">
                                                 {userType === "agent" &&
                                                 payAllBlockedByMedia
                                                   ? "—"
                                                   : (
                                                       subtotalVal *
                                                       splitMultiplier
                                                     ).toLocaleString("en-US", {
                                                       style: "currency",
                                                       currency: "USD",
                                                     })}
                                               </span>
                                             </div>
                                             {orderTaxDetails &&
                                             Object.keys(orderTaxDetails)
                                               .length > 0 ? (
                                               Object.entries(
                                                 orderTaxDetails,
                                               ).map(
                                                 ([taxKey, taxVal]: [
                                                   string,
                                                   any,
                                                 ]) => {
                                                   const rate =
                                                     taxVal?.rate ?? taxRate;
                                                   const amt = parseFloat(
                                                     taxVal?.amount || 0,
                                                   );
                                                   return (
                                                     <div key={taxKey}>
                                                       <span className="text-gray-500 block text-xs">
                                                         {taxKey} ({rate}%)
                                                       </span>
                                                       <span className="font-semibold text-[#DC9600]">
                                                         {userType ===
                                                           "agent" &&
                                                         payAllBlockedByMedia
                                                           ? "—"
                                                           : amt.toLocaleString(
                                                               "en-US",
                                                               {
                                                                 style:
                                                                   "currency",
                                                                 currency:
                                                                   "USD",
                                                               },
                                                             )}
                                                       </span>
                                                     </div>
                                                   );
                                                 },
                                               )
                                             ) : taxRate > 0 ? (
                                               <div>
                                                 <span className="text-gray-500 block text-xs">
                                                   GST/HST ({taxRate}%)
                                                 </span>
                                                 <span className="font-semibold text-[#DC9600]">
                                                   {userType === "agent" &&
                                                   payAllBlockedByMedia
                                                     ? "—"
                                                     : taxAmount.toLocaleString(
                                                         "en-US",
                                                         {
                                                           style: "currency",
                                                           currency: "USD",
                                                         },
                                                       )}
                                                 </span>
                                               </div>
                                             ) : null}
                                             <div>
                                               <span className="text-gray-500 block text-xs">
                                                 Grand Total
                                                 {userType === "agent" &&
                                                 payAllBlockedByMedia
                                                   ? " (Quote Approx.)"
                                                   : ""}
                                               </span>
                                               <span className="font-bold text-gray-800">
                                                 {grandTotalVal.toLocaleString(
                                                   "en-US",
                                                   {
                                                     style: "currency",
                                                     currency: "USD",
                                                   },
                                                 )}
                                               </span>
                                             </div>
                                             <div>
                                               <span className="text-gray-500 block text-xs">
                                                 Total Paid
                                               </span>
                                               <span className="font-semibold text-[#6BAE41]">
                                                 {userType === "agent" &&
                                                 payAllBlockedByMedia
                                                   ? "—"
                                                   : safeRowTotalPaid.toLocaleString(
                                                       "en-US",
                                                       {
                                                         style: "currency",
                                                         currency: "USD",
                                                       },
                                                     )}
                                               </span>
                                             </div>
                                             {!(
                                               userType === "agent" &&
                                               payAllBlockedByMedia
                                             ) &&
                                               totalRefunded > 0 && (
                                               <div>
                                                 <span className="text-gray-500 block text-xs">
                                                   Total Refunded
                                                 </span>
                                                 <span className="font-semibold text-red-500">
                                                   {totalRefunded.toLocaleString(
                                                     "en-US",
                                                     {
                                                       style: "currency",
                                                       currency: "USD",
                                                     },
                                                   )}
                                                 </span>
                                               </div>
                                             )}
                                             <div>
                                               <span className="text-gray-500 block text-xs">
                                                 Balance Due
                                               </span>
                                               <span className="font-bold text-[#E06D5E]">
                                                 {userType === "agent" &&
                                                 payAllBlockedByMedia
                                                   ? "—"
                                                   : displayRemaining.toLocaleString(
                                                       "en-US",
                                                       {
                                                         style: "currency",
                                                         currency: "USD",
                                                       },
                                                     )}
                                               </span>
                                             </div>
                                          </div>
                                        </div>

                                        {/* Transaction History & Receipts */}
                                        {billing.invoices &&
                                          billing.invoices.length > 0 && (
                                            <div className="mt-6 pt-4 border-t border-gray-100">
                                              <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3">
                                                Transaction History
                                              </h4>
                                              <div className="overflow-x-auto">
                                                <table className="min-w-full divide-y divide-gray-100 text-xs">
                                                  <thead>
                                                    <tr className="text-left text-gray-500 font-semibold uppercase tracking-wider">
                                                      <th className="pb-2">
                                                        Date
                                                      </th>
                                                      <th className="pb-2">
                                                        Type
                                                      </th>
                                                      <th className="pb-2">
                                                        Method
                                                      </th>
                                                      <th className="pb-2 text-right">
                                                        Amount
                                                      </th>
                                                      <th className="pb-2 text-center">
                                                        Receipt
                                                      </th>
                                                    </tr>
                                                  </thead>
                                                  <tbody className="divide-y divide-gray-50 text-gray-600">
                                                    {(() => {
                                                      const userEmail = (
                                                        currentUser?.primary_email ||
                                                        currentUser?.email ||
                                                        ""
                                                      )
                                                        .toLowerCase()
                                                        .trim();
                                                      const userUuid =
                                                        currentUser?.uuid ||
                                                        currentUser?.data?.uuid;

                                                      const displayedTxns =
                                                        isCoAgentUser
                                                          ? billing.invoices.filter(
                                                              (txn: any) => {
                                                                const invEmail =
                                                                  (
                                                                    txn.agent
                                                                      ?.email ||
                                                                    txn.email ||
                                                                    ""
                                                                  )
                                                                    .toLowerCase()
                                                                    .trim();
                                                                const invUuid =
                                                                  txn.agent
                                                                    ?.uuid ||
                                                                  txn.agent_uuid;
                                                                const isCoAgentType =
                                                                  txn.agent_type ===
                                                                    "co_agent" ||
                                                                  txn.agent_type ===
                                                                    "co-agent";
                                                                return (
                                                                  (userUuid &&
                                                                    invUuid &&
                                                                    invUuid ===
                                                                      userUuid) ||
                                                                  (userEmail &&
                                                                    invEmail &&
                                                                    invEmail ===
                                                                      userEmail) ||
                                                                  isCoAgentType
                                                                );
                                                              },
                                                            )
                                                          : billing.invoices;

                                                      return displayedTxns.map(
                                                        (
                                                          txn: any,
                                                          idx: number,
                                                        ) => {
                                                          const isRefund =
                                                            txn.status ===
                                                              "refunded" ||
                                                            parseFloat(
                                                              txn.amount,
                                                            ) < 0;
                                                          const displayAmount =
                                                            Math.abs(
                                                              parseFloat(
                                                                txn.amount,
                                                              ),
                                                            );
                                                          return (
                                                            <tr key={idx}>
                                                              <td className="py-2">
                                                                {txn.paid_at
                                                                  ? formatOrderDate(
                                                                      txn.paid_at,
                                                                    )
                                                                  : "—"}
                                                              </td>
                                                              <td className="py-2 font-semibold">
                                                                {isRefund ? (
                                                                  <span className="text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                                                                    Refund
                                                                  </span>
                                                                ) : (
                                                                  <span className="text-green-600 bg-green-50 px-1.5 py-0.5 rounded">
                                                                    Payment
                                                                  </span>
                                                                )}
                                                              </td>
                                                              <td className="py-2 capitalize">
                                                                {txn.payment_method ||
                                                                  "manual"}
                                                              </td>
                                                              <td
                                                                className={`py-2 text-right font-semibold ${isRefund ? "text-red-600" : "text-green-600"}`}
                                                              >
                                                                {isRefund
                                                                  ? "-"
                                                                  : ""}
                                                                $
                                                                {displayAmount.toFixed(
                                                                  2,
                                                                )}
                                                              </td>
                                                              <td className="py-2 text-center">
                                                                {isRefund ? (
                                                                  <Button
                                                                    variant="link"
                                                                    className="text-blue-600 hover:text-blue-800 p-0 h-auto text-xs font-medium"
                                                                    onClick={() =>
                                                                      handleViewRefundReceipt(
                                                                        txn,
                                                                        billing,
                                                                      )
                                                                    }
                                                                  >
                                                                    View Receipt
                                                                  </Button>
                                                                ) : txn.invoice_url ? (
                                                                  <a
                                                                    href={
                                                                      txn.invoice_url
                                                                    }
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="text-blue-600 hover:underline"
                                                                  >
                                                                    Stripe
                                                                  </a>
                                                                ) : (
                                                                  "—"
                                                                )}
                                                              </td>
                                                            </tr>
                                                          );
                                                        },
                                                      );
                                                    })()}
                                                  </tbody>
                                                </table>
                                              </div>
                                            </div>
                                          )}
                                      </>
                                    ) : (
                                      <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap justify-between items-center gap-4 text-sm font-alexandria">
                                        <div className="flex gap-6">
                                          <div>
                                            <span className="text-gray-500 block text-xs">
                                              Total Amount
                                            </span>
                                            <span className="font-bold text-gray-800">
                                              {billing.total_amount.toLocaleString(
                                                "en-US",
                                                {
                                                  style: "currency",
                                                  currency: "USD",
                                                },
                                              )}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-gray-500 block text-xs">
                                              Total Paid
                                            </span>
                                            <span className="font-semibold text-[#6BAE41]">
                                              {(isOrderRefunded
                                                ? 0
                                                : Math.max(
                                                    0,
                                                    billing.total_paid || 0,
                                                  )
                                              ).toLocaleString("en-US", {
                                                style: "currency",
                                                currency: "USD",
                                              })}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-gray-500 block text-xs">
                                              Balance Due
                                            </span>
                                            <span className="font-bold text-[#E06D5E]">
                                              {displayRemaining.toLocaleString(
                                                "en-US",
                                                {
                                                  style: "currency",
                                                  currency: "USD",
                                                },
                                              )}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Services List */}
                                  <div className="space-y-3">
                                    <h3
                                      className="text-[16px] font-[600] uppercase tracking-wide font-alexandria"
                                      style={{
                                        color: roleSettings.pageTabColor,
                                      }}
                                    >
                                      Services ({billing.services.length})
                                    </h3>
                                    {(() => {
                                      const orderHasSplits =
                                        Boolean(
                                          (billing as any).split_invoice ||
                                          (billing as any).order?.split_invoice,
                                        ) ||
                                        orderInvoices.some(
                                          (inv: any) =>
                                            inv.agent_type === "co-agent" ||
                                            inv.agent_type === "co_agent" ||
                                            inv.is_co_agent ||
                                            (inv.split_details?.splits &&
                                              inv.split_details.splits.length >
                                                1),
                                        );

                                      let mainSplitPct = 50;
                                      let coSplitPct = 50;
                                      let coAgentName = "Co-Agent";

                                      const splitInv = orderInvoices.find(
                                        (inv: any) =>
                                          inv.split_details?.splits &&
                                          inv.split_details.splits.length > 0,
                                      );
                                      if (splitInv?.split_details?.splits) {
                                        const primarySplit =
                                          splitInv.split_details.splits.find(
                                            (s: any) =>
                                              s.type === "primary" ||
                                              s.role === "primary",
                                          );
                                        const coSplit =
                                          splitInv.split_details.splits.find(
                                            (s: any) =>
                                              s.type === "co-agent" ||
                                              s.type === "co_agent" ||
                                              s.role === "co-agent",
                                          );
                                        if (primarySplit?.percentage)
                                          mainSplitPct = Number(
                                            primarySplit.percentage,
                                          );
                                        if (coSplit?.percentage)
                                          coSplitPct = Number(
                                            coSplit.percentage,
                                          );
                                        if (coSplit?.name)
                                          coAgentName = coSplit.name;
                                      } else {
                                        const rawCo =
                                          (billing as any).co_agents ||
                                          (billing as any).coagents ||
                                          (billing as any).order?.co_agents;
                                        let coList: any[] = [];
                                        if (Array.isArray(rawCo))
                                          coList = rawCo;
                                        else if (typeof rawCo === "string") {
                                          try {
                                            const parsed = JSON.parse(rawCo);
                                            if (Array.isArray(parsed))
                                              coList = parsed;
                                          } catch {}
                                        }
                                        if (coList.length > 0) {
                                          const firstCo = coList[0];
                                          const pct = Number(
                                            firstCo.split ||
                                              firstCo.split_percentage ||
                                              firstCo.percentage ||
                                              50,
                                          );
                                          coSplitPct = pct;
                                          mainSplitPct = 100 - pct;
                                          if (
                                            firstCo.name ||
                                            firstCo.first_name
                                          ) {
                                            coAgentName =
                                              firstCo.name ||
                                              `${firstCo.first_name || ""} ${firstCo.last_name || ""}`.trim();
                                          }
                                        }
                                        const isFullyMergedToPrimary = (
                                          Array.isArray(orderInvoices)
                                            ? orderInvoices
                                            : []
                                        ).some(
                                          (inv: any) =>
                                            inv &&
                                            !isVoidOrCancelled(inv.status) &&
                                            Boolean(
                                              inv.split_details
                                                ?.merged_full_order,
                                            ),
                                        );
                                        if (isFullyMergedToPrimary) {
                                          mainSplitPct = 100;
                                          coSplitPct = 0;
                                        }
                                      }

                                      // const mainAgentInvoices = orderInvoices.filter(
                                      //   (inv: any) =>
                                      //     inv.agent_type === "primary" ||
                                      //     (!inv.split_details &&
                                      //       inv.agent_type !== "co-agent" &&
                                      //       inv.agent_type !== "co_agent"),
                                      // );
                                      // const coAgentInvoices = orderInvoices.filter(
                                      //   (inv: any) =>
                                      //     inv.agent_type === "co-agent" ||
                                      //     inv.agent_type === "co_agent" ||
                                      //     inv.is_co_agent ||
                                      //     (inv.split_details && inv.agent_type !== "primary"),
                                      // );

                                      const renderOrderServiceCard = (
                                        service: any,
                                        currentSplitMultiplier: number,
                                        isCoAgentSection: boolean,
                                      ) => {
                                        const serviceUuid =
                                          service.uuid ||
                                          service.order_service_uuid;
                                        const sectionRole:
                                          | "primary"
                                          | "co-agent"
                                          | undefined = orderHasSplits
                                          ? isCoAgentSection
                                            ? "co-agent"
                                            : "primary"
                                          : undefined;
                                        const sectionInvoices = sectionRole
                                          ? filterInvoicesByAgentRole(
                                              orderInvoices,
                                              sectionRole,
                                            )
                                          : orderInvoices;
                                        const splitForCard =
                                          orderHasSplits && !isCoAgentSection
                                            ? getServiceOriginalAndTransferredInvoices(
                                                {
                                                  invoices: orderInvoices,
                                                  service,
                                                },
                                              )
                                            : null;
                                        const transferredInvoicesForCard =
                                          splitForCard?.transferredInvoices ||
                                          [];
                                        const serviceTargetInvoice =
                                          (orderHasSplits && !isCoAgentSection
                                            ? splitForCard?.originalInvoice
                                            : null) ||
                                          getBestTargetInvoice(
                                            sectionInvoices,
                                            serviceUuid,
                                            service.service_id,
                                            currentUser,
                                            userType,
                                            sectionRole,
                                          );
                                        const cancelFeeInvoice =
                                          getCancellationFeeInvoice(
                                            sectionInvoices,
                                            serviceUuid,
                                            service.service_id,
                                          );
                                        const isCancelFeePaid = cancelFeeInvoice
                                          ? isPaidOrSucceeded(
                                              cancelFeeInvoice.status,
                                            ) ||
                                            (parseFloat(
                                              cancelFeeInvoice.paid_amount || 0,
                                            ) > 0 &&
                                              parseFloat(
                                                cancelFeeInvoice.paid_amount ||
                                                  0,
                                              ) >=
                                                parseFloat(
                                                  cancelFeeInvoice.total || 0,
                                                ) -
                                                  0.01)
                                          : false;

                                        const isServiceRefunded =
                                          isRefunded(service.status) ||
                                          isRefunded(
                                            serviceTargetInvoice?.status,
                                          );
                                        const isServicePartiallyRefunded =
                                          !isServiceRefunded &&
                                          (isPartiallyRefunded(
                                            service.status,
                                          ) ||
                                            isPartiallyRefunded(
                                              serviceTargetInvoice?.status,
                                            ));
                                        const isTargetInvoicePaid =
                                          serviceTargetInvoice
                                            ? isPaidOrSucceeded(
                                                serviceTargetInvoice.status,
                                              ) ||
                                              (parseFloat(
                                                serviceTargetInvoice.paid_amount ||
                                                  0,
                                              ) > 0 &&
                                                parseFloat(
                                                  serviceTargetInvoice.paid_amount ||
                                                    0,
                                                ) >=
                                                  parseFloat(
                                                    serviceTargetInvoice.total ||
                                                      0,
                                                  ) -
                                                    0.01)
                                            : false;
                                        const isServicePaid =
                                          (orderHasSplits &&
                                          serviceTargetInvoice
                                            ? isTargetInvoicePaid
                                            : isPaidOrSucceeded(
                                                service.status,
                                              ) ||
                                              isTargetInvoicePaid ||
                                              billing.status === "paid") &&
                                          !isServiceRefunded &&
                                          !isServicePartiallyRefunded;
                                        const isServiceVoid =
                                          hasLoadedInvoices &&
                                          !isRowInvoicesLoading &&
                                          serviceTargetInvoice === null;

                                        // Agent media restriction per service
                                        const serviceNumericId =
                                          service.service_id;
                                        const svcMediaSet =
                                          rowServiceMedia[billing.order_uuid];
                                        const serviceHasMedia =
                                          svcMediaSet === undefined ||
                                          svcMediaSet.has(serviceNumericId) ||
                                          svcMediaSet.has(
                                            String(serviceNumericId),
                                          ) ||
                                          (service.order_service_uuid &&
                                            svcMediaSet.has(
                                              service.order_service_uuid,
                                            )) ||
                                          (service.uuid &&
                                            svcMediaSet.has(service.uuid));
                                        const isDIYServiceRow =
                                          isDIYServiceItem(service);
                                        const servicePayBlockedByMedia =
                                          userType === "agent" &&
                                          !isDIYServiceRow &&
                                          svcMediaSet !== undefined &&
                                          !serviceHasMedia;
                                        const svcSelectedMediaSet =
                                          rowServiceSelectedMedia[
                                            billing.order_uuid
                                          ];
                                        const serviceHasSelectedMedia =
                                          svcSelectedMediaSet === undefined ||
                                          svcSelectedMediaSet.has(
                                            serviceNumericId,
                                          ) ||
                                          svcSelectedMediaSet.has(
                                            String(serviceNumericId),
                                          ) ||
                                          (service.order_service_uuid &&
                                            svcSelectedMediaSet.has(
                                              service.order_service_uuid,
                                            )) ||
                                          (service.uuid &&
                                            svcSelectedMediaSet.has(
                                              service.uuid,
                                            ));
                                        const serviceNeedsMediaSelection =
                                          userType === "agent" &&
                                          svcMediaSet !== undefined &&
                                          serviceHasMedia &&
                                          svcSelectedMediaSet !== undefined &&
                                          !serviceHasSelectedMedia;

                                        const shouldHideServicePay =
                                          actualOrderCancelled ||
                                          isServiceVoid ||
                                          isServicePaid ||
                                          isServicePartiallyRefunded ||
                                          isServiceRefunded;
                                        const isServiceInProgress =
                                          servicePayBlockedByMedia &&
                                          !shouldHideServicePay;
                                        return (
                                          <div
                                            key={service.service_id}
                                            className="border border-[#BBBBBB] rounded-[6px] bg-white p-4 transition-all"
                                          >
                                            <div className="flex justify-between items-start">
                                              <div className="flex-1">
                                                <div className="flex justify-between items-center">
                                                  <div className="flex items-center gap-4 mb-2">
                                                    <p className="font-semibold text-gray-800">
                                                      {service.service_name}
                                                    </p>
                                                    <span
                                                      className={`px-2 py-0.5 text-[10px] rounded-full text-white font-medium uppercase ml-2
                                                   ${
                                                     isServicePartiallyRefunded
                                                       ? "bg-[#D97706]"
                                                       : isServicePaid
                                                         ? "bg-[#6BAE41]"
                                                         : isServiceRefunded
                                                           ? "bg-[#DC9600]"
                                                           : service.status ===
                                                               "pending"
                                                             ? "bg-[#DC9600]"
                                                             : isServiceVoid ||
                                                                 service.status ===
                                                                   "cancelled"
                                                               ? "bg-[#E06D5E]"
                                                               : "bg-[#7D7D7D]"
                                                   }`}
                                                    >
                                                      {isServicePartiallyRefunded
                                                        ? "partially refunded"
                                                        : isServicePaid
                                                          ? "paid"
                                                          : isServiceRefunded
                                                            ? "refunded"
                                                            : isServiceVoid
                                                              ? "no invoice"
                                                              : service.status ||
                                                                "unpaid"}
                                                    </span>
                                                  </div>
                                                  <div className="flex gap-2">
                                                    {isRowInvoicesLoading &&
                                                    !hasLoadedInvoices ? (
                                                      <Button
                                                        disabled
                                                        className="h-[30px] px-3 bg-gray-50 border border-gray-200 text-gray-400 rounded-[6px] text-xs font-normal flex items-center justify-center min-w-[90px] cursor-not-allowed opacity-80"
                                                      >
                                                        <Loader2 className="h-3 w-3 animate-spin mr-1" />{" "}
                                                        Loading
                                                      </Button>
                                                    ) : isServiceInProgress ? (
                                                      <>
                                                        <Button
                                                          disabled
                                                          className="h-[30px] px-3 bg-[#666666] border border-[#666666] text-white rounded-[6px] text-xs font-medium flex items-center justify-center min-w-[90px] cursor-not-allowed shadow-none"
                                                        >
                                                          Invoice
                                                        </Button>
                                                        <Button
                                                          disabled
                                                          className="h-[30px] px-3 bg-[#666666] border border-[#666666] text-white rounded-[6px] text-xs font-medium flex items-center justify-center min-w-[90px] cursor-not-allowed shadow-none"
                                                        >
                                                          In Progress
                                                        </Button>
                                                      </>
                                                    ) : serviceTargetInvoice ? (
                                                      <Button
                                                        onClick={() =>
                                                          handleInvoiceAction(
                                                            billing,
                                                            "view",
                                                            serviceUuid,
                                                            service.amount,
                                                            service.service_id,
                                                            sectionRole,
                                                          )
                                                        }
                                                        disabled={
                                                          actionLoading !== null
                                                        }
                                                        className="h-[30px] px-3 bg-white border border-[#BBBBBB] text-[#666666] rounded-[6px] text-xs font-normal transition-colors flex items-center justify-center min-w-[90px] cursor-pointer hover:bg-gray-50"
                                                        onMouseEnter={(e) => {
                                                          e.currentTarget.style.backgroundColor =
                                                            roleSettings.pageTabColor;
                                                          e.currentTarget.style.color =
                                                            "white";
                                                          e.currentTarget.style.borderColor =
                                                            roleSettings.pageTabColor;
                                                        }}
                                                        onMouseLeave={(e) => {
                                                          e.currentTarget.style.backgroundColor =
                                                            "white";
                                                          e.currentTarget.style.color =
                                                            "#666666";
                                                          e.currentTarget.style.borderColor =
                                                            "#BBBBBB";
                                                        }}
                                                      >
                                                        {actionLoading?.id ===
                                                          serviceUuid &&
                                                        actionLoading?.action ===
                                                          "view" ? (
                                                          <>
                                                            <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                                            Loading...
                                                          </>
                                                        ) : (
                                                          "Invoice"
                                                        )}
                                                      </Button>
                                                    ) : (
                                                      <Button
                                                        disabled
                                                        className="h-[30px] px-3 bg-[#666666] border border-[#666666] text-white rounded-[6px] text-xs font-medium flex items-center justify-center min-w-[90px] cursor-not-allowed shadow-none"
                                                      >
                                                        No Invoice
                                                      </Button>
                                                    )}

                                                    {cancelFeeInvoice && (
                                                      <Button
                                                        onClick={() => {
                                                          setSelectedBilling(
                                                            billing,
                                                          );
                                                          setViewingInvoice(
                                                            cancelFeeInvoice,
                                                          );
                                                        }}
                                                        disabled={
                                                          actionLoading !== null
                                                        }
                                                        className={
                                                          isCancelFeePaid
                                                            ? "h-[30px] px-3 bg-[#6BAE41] hover:bg-[#5fa43a] text-white rounded-[6px] text-xs font-normal transition-all flex items-center justify-center min-w-[90px] cursor-pointer"
                                                            : "h-[30px] px-3 bg-[#DC9600] hover:bg-[#b87d00] text-white rounded-[6px] text-xs font-normal transition-all flex items-center justify-center min-w-[90px] cursor-pointer active:scale-[0.98]"
                                                        }
                                                      >
                                                        {getAppointmentFeeButtonLabel(
                                                          cancelFeeInvoice,
                                                          isCancelFeePaid,
                                                        )}
                                                      </Button>
                                                    )}

                                                    {!shouldHideServicePay &&
                                                      !isServiceInProgress && (
                                                        <>
                                                          <Button
                                                            onClick={() => {
                                                              if (serviceNeedsMediaSelection) {
                                                                const resolvedSvcUuid =
                                                                  rowServiceUuidMap[billing.order_uuid]?.[
                                                                    String(serviceNumericId)
                                                                  ] ||
                                                                  (service as any)?.service?.uuid ||
                                                                  service.order_service_uuid ||
                                                                  service.uuid ||
                                                                  String(service.service_id);
                                                                setSelectMediaModalTarget({
                                                                  orderUuid: billing.order_uuid,
                                                                  serviceId: String(resolvedSvcUuid),
                                                                  serviceName: service.service_name,
                                                                });
                                                                return;
                                                              }
                                                              handleInvoiceAction(
                                                                billing,
                                                                "pay",
                                                                serviceUuid,
                                                                service.amount,
                                                                service.service_id,
                                                                sectionRole,
                                                              );
                                                            }}
                                                            disabled={
                                                              actionLoading !==
                                                              null
                                                            }
                                                            className="h-[30px] px-3 text-white rounded-[6px] text-xs font-normal transition-all flex items-center justify-center min-w-[90px] cursor-pointer hover:brightness-110 active:scale-[0.98]"
                                                            style={{
                                                              backgroundColor:
                                                                roleSettings.pageTabColor,
                                                            }}
                                                          >
                                                            {actionLoading?.id ===
                                                              serviceUuid &&
                                                            actionLoading?.action ===
                                                              "pay" ? (
                                                              <>
                                                                <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                                                Processing...
                                                              </>
                                                            ) : userType ===
                                                              "agent" ? (
                                                              serviceNeedsMediaSelection ? (
                                                                "Pay to Download"
                                                              ) : (
                                                                "Awaiting Payment"
                                                              )
                                                            ) : (
                                                              "Pay Now"
                                                            )}
                                                          </Button>

                                                          {role === "admin" && (
                                                            <Button
                                                              onClick={async () => {
                                                                try {
                                                                  setActionLoading(
                                                                    {
                                                                      id: serviceUuid,
                                                                      action:
                                                                        "pay",
                                                                    },
                                                                  );
                                                                  const res =
                                                                    await GetInvoicesByOrder(
                                                                      billing.order_uuid,
                                                                    );
                                                                  const invoicesList =
                                                                    Array.isArray(
                                                                      res.data,
                                                                    )
                                                                      ? res.data
                                                                      : [
                                                                          res.data,
                                                                        ];
                                                                  const targetInvoice =
                                                                    getBestTargetInvoice(
                                                                      invoicesList,
                                                                      serviceUuid,
                                                                      undefined,
                                                                      currentUser,
                                                                      userType,
                                                                    );

                                                                  if (
                                                                    targetInvoice &&
                                                                    !isVoidOrCancelled(
                                                                      targetInvoice.status,
                                                                    )
                                                                  ) {
                                                                    handleOpenManualPayment(
                                                                      targetInvoice,
                                                                    );
                                                                  } else {
                                                                    toast.error(
                                                                      "No valid invoice found for this service.",
                                                                    );
                                                                  }
                                                                } catch (err) {
                                                                  console.error(
                                                                    err,
                                                                  );
                                                                  toast.error(
                                                                    "Failed to load invoice.",
                                                                  );
                                                                } finally {
                                                                  setActionLoading(
                                                                    null,
                                                                  );
                                                                }
                                                              }}
                                                              disabled={
                                                                actionLoading !==
                                                                null
                                                              }
                                                              className="h-[30px] px-3 text-emerald-600 bg-white border border-emerald-500 rounded-[6px] text-xs font-normal transition-all flex items-center justify-center min-w-[90px] cursor-pointer hover:bg-emerald-600 hover:text-white active:scale-[0.98]"
                                                            >
                                                              {actionLoading?.id ===
                                                                serviceUuid &&
                                                              actionLoading?.action ===
                                                                "pay" ? (
                                                                <>
                                                                  <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                                                  Loading...
                                                                </>
                                                              ) : (
                                                                "Mark Paid"
                                                              )}
                                                            </Button>
                                                          )}
                                                        </>
                                                      )}
                                                    {isServicePaid &&
                                                      !isServiceRefunded &&
                                                      !isServicePartiallyRefunded && (
                                                        <>
                                                          <Button
                                                            disabled
                                                            className="h-[30px] px-3 text-white rounded-[6px] text-xs font-normal flex items-center justify-center min-w-[90px] bg-[#6BAE41] cursor-not-allowed opacity-90"
                                                          >
                                                            Paid
                                                          </Button>
                                                          {role === "admin" && (
                                                            <Button
                                                              variant="outline"
                                                              onClick={(e) =>
                                                                handleRefundClick(
                                                                  e,
                                                                  billing.order_uuid,
                                                                  serviceUuid,
                                                                  service.amount,
                                                                )
                                                              }
                                                              disabled={
                                                                actionLoading !==
                                                                null
                                                              }
                                                              className="h-[30px] px-3 border border-orange-200 text-orange-600 rounded-[6px] text-xs font-normal transition-colors flex items-center justify-center min-w-[90px] cursor-pointer hover:bg-orange-50"
                                                            >
                                                              {actionLoading?.id ===
                                                                serviceUuid &&
                                                              actionLoading?.action ===
                                                                "refund" ? (
                                                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                                              ) : (
                                                                <RotateCcw className="h-4 w-4 mr-2" />
                                                              )}{" "}
                                                              Refund
                                                            </Button>
                                                          )}
                                                        </>
                                                      )}

                                                    {isServicePartiallyRefunded && (
                                                      <>
                                                        <Button
                                                          disabled
                                                          className="h-[30px] px-3 text-white rounded-[6px] text-xs font-normal flex items-center justify-center min-w-[120px] bg-[#D97706] cursor-not-allowed opacity-90"
                                                        >
                                                          Partially Refunded
                                                        </Button>
                                                        {role === "admin" && (
                                                          <Button
                                                            variant="outline"
                                                            onClick={(e) =>
                                                              handleRefundClick(
                                                                e,
                                                                billing.order_uuid,
                                                                serviceUuid,
                                                                service.amount,
                                                              )
                                                            }
                                                            disabled={
                                                              actionLoading !==
                                                              null
                                                            }
                                                            className="h-[30px] px-3 border border-orange-200 text-orange-600 rounded-[6px] text-xs font-normal transition-colors flex items-center justify-center min-w-[90px] cursor-pointer hover:bg-orange-50"
                                                          >
                                                            {actionLoading?.id ===
                                                              serviceUuid &&
                                                            actionLoading?.action ===
                                                              "refund" ? (
                                                              <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                                            ) : (
                                                              <RotateCcw className="h-4 w-4 mr-2" />
                                                            )}{" "}
                                                            Refund
                                                          </Button>
                                                        )}
                                                      </>
                                                    )}
                                                  </div>
                                                </div>
                                                {isServiceInProgress &&
                                                userType === "agent" ? (
                                                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-[4px] px-3 py-2 mt-1">
                                                    Invoices are currently being
                                                    calculated and will be shown
                                                    once media is ready.
                                                  </p>
                                                ) : (
                                                <div className="text-sm text-gray-600 space-y-0.5">
                                                  {(() => {
                                                    const pricing =
                                                      getServiceActualInvoicePricing(
                                                        {
                                                          invoices:
                                                            sectionInvoices,
                                                          service,
                                                          splitMultiplier:
                                                            currentSplitMultiplier,
                                                          isCoAgentUser:
                                                            isCoAgentSection,
                                                          userType,
                                                          currentUser,
                                                          fallbackTaxRate:
                                                            taxRate,
                                                          targetAgentRole:
                                                            sectionRole,
                                                        },
                                                      );

                                                    const serviceBasePrice =
                                                      pricing.basePrice;
                                                    const serviceTaxAmount =
                                                      pricing.taxAmount;
                                                    const serviceTotalPrice =
                                                      pricing.totalPrice;
                                                    const effectiveTaxRate =
                                                      pricing.appliedTaxRate;
                                                    const serviceTaxDetails =
                                                      pricing.taxDetails;
                                                    const servicePaidAmount =
                                                      pricing.paidAmount ?? 0;
                                                    const serviceRefundedAmount =
                                                      pricing.refundedAmount ??
                                                      0;
                                                    const serviceOriginalPrice =
                                                      pricing.originalPrice;
                                                    const serviceDiscountAmount =
                                                      pricing.discountAmount;

                                                    return (
                                                      <>
                                                        <p>
                                                          Base Price:{" "}
                                                          <span className="font-medium text-gray-800">
                                                            {serviceOriginalPrice &&
                                                            serviceDiscountAmount &&
                                                            serviceDiscountAmount >
                                                              0 ? (
                                                              <>
                                                                <span className="line-through text-gray-400 font-normal mr-1.5">
                                                                  {serviceOriginalPrice.toLocaleString(
                                                                    "en-US",
                                                                    {
                                                                      style:
                                                                        "currency",
                                                                      currency:
                                                                        "USD",
                                                                    },
                                                                  )}
                                                                </span>
                                                                <span>
                                                                  {serviceBasePrice.toLocaleString(
                                                                    "en-US",
                                                                    {
                                                                      style:
                                                                        "currency",
                                                                      currency:
                                                                        "USD",
                                                                    },
                                                                  )}
                                                                </span>
                                                              </>
                                                            ) : (
                                                              serviceBasePrice.toLocaleString(
                                                                "en-US",
                                                                {
                                                                  style:
                                                                    "currency",
                                                                  currency:
                                                                    "USD",
                                                                },
                                                              )
                                                            )}
                                                          </span>
                                                          {serviceDiscountAmount &&
                                                          serviceDiscountAmount >
                                                            0 ? (
                                                            <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                              Discount: -
                                                              {serviceDiscountAmount.toLocaleString(
                                                                "en-US",
                                                                {
                                                                  style:
                                                                    "currency",
                                                                  currency:
                                                                    "USD",
                                                                },
                                                              )}
                                                            </span>
                                                          ) : null}
                                                          {(orderHasSplits ||
                                                            isCoAgentShared) && (
                                                            <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-700 border border-blue-200">
                                                              {serviceTargetInvoice
                                                                ?.split_details
                                                                ?.merged_full_order
                                                                ? "100% share"
                                                                : `${Math.round(
                                                                    currentSplitMultiplier *
                                                                      100,
                                                                  )}% share`}
                                                            </span>
                                                          )}
                                                        </p>
                                                        {serviceTaxDetails &&
                                                        Object.keys(
                                                          serviceTaxDetails,
                                                        ).length > 0 ? (
                                                          Object.entries(
                                                            serviceTaxDetails,
                                                          ).map(
                                                            ([taxKey, taxVal]: [
                                                              string,
                                                              any,
                                                            ]) => {
                                                              const rate =
                                                                taxVal?.rate ??
                                                                effectiveTaxRate;
                                                              const amt =
                                                                parseFloat(
                                                                  taxVal?.amount ||
                                                                    0,
                                                                );
                                                              return (
                                                                <p
                                                                  key={taxKey}
                                                                  className="text-xs text-gray-500"
                                                                >
                                                                  {taxKey} (
                                                                  {rate}%):{" "}
                                                                  <span className="font-medium">
                                                                    {amt.toLocaleString(
                                                                      "en-US",
                                                                      {
                                                                        style:
                                                                          "currency",
                                                                        currency:
                                                                          "USD",
                                                                      },
                                                                    )}
                                                                  </span>
                                                                </p>
                                                              );
                                                            },
                                                          )
                                                        ) : serviceTaxAmount >
                                                          0 ? (
                                                          <p className="text-xs text-gray-500">
                                                            {effectiveTaxRate >
                                                            0
                                                              ? "Tax (" +
                                                                effectiveTaxRate +
                                                                "%):"
                                                              : "Tax:"}{" "}
                                                            <span className="font-medium">
                                                              {serviceTaxAmount.toLocaleString(
                                                                "en-US",
                                                                {
                                                                  style:
                                                                    "currency",
                                                                  currency:
                                                                    "USD",
                                                                },
                                                              )}
                                                            </span>
                                                          </p>
                                                        ) : null}
                                                        <p className="text-[13px] font-semibold text-gray-700">
                                                          Total Price:{" "}
                                                          <span className="text-[#6BAE41]">
                                                            {serviceTotalPrice.toLocaleString(
                                                              "en-US",
                                                              {
                                                                style:
                                                                  "currency",
                                                                currency: "USD",
                                                              },
                                                            )}
                                                          </span>
                                                        </p>
                                                        {servicePaidAmount >
                                                          0 && (
                                                          <p className="text-xs text-gray-600">
                                                            Amount Paid:{" "}
                                                            <span className="font-semibold text-[#6BAE41]">
                                                              {servicePaidAmount.toLocaleString(
                                                                "en-US",
                                                                {
                                                                  style:
                                                                    "currency",
                                                                  currency:
                                                                    "USD",
                                                                },
                                                              )}
                                                            </span>
                                                          </p>
                                                        )}
                                                        {serviceRefundedAmount >
                                                          0 && (
                                                          <p className="text-xs text-gray-600">
                                                            Amount Refunded:{" "}
                                                            <span className="font-semibold text-red-500">
                                                              {serviceRefundedAmount.toLocaleString(
                                                                "en-US",
                                                                {
                                                                  style:
                                                                    "currency",
                                                                  currency:
                                                                    "USD",
                                                                },
                                                              )}
                                                            </span>
                                                          </p>
                                                        )}
                                                      </>
                                                    );
                                                  })()}
                                                </div>
                                                )}

                                                {!(
                                                  isServiceInProgress &&
                                                  userType === "agent"
                                                ) &&
                                                  (() => {
                                                  const serviceSlot =
                                                    billing.slots.find(
                                                      (s) =>
                                                        s.service_id ===
                                                        service.service_id,
                                                    );
                                                  if (!serviceSlot) return null;
                                                  return (
                                                    <div className="mt-2 text-xs text-gray-500 bg-gray-50 p-2 rounded border border-gray-100 flex flex-wrap gap-x-4">
                                                      <div>
                                                        <span className="font-semibold">
                                                          Scheduled:
                                                        </span>{" "}
                                                        {formatOrderDate(
                                                          serviceSlot.slot_date,
                                                        )}{" "}
                                                        at{" "}
                                                        {serviceSlot.start_time}{" "}
                                                        - {serviceSlot.end_time}
                                                      </div>
                                                    </div>
                                                  );
                                                })()}

                                                {/* Service-specific invoices */}
                                                {service.related_invoices &&
                                                  service.related_invoices
                                                    .length > 0 && (
                                                    <div className="mt-2 space-y-1">
                                                      {service.related_invoices.map(
                                                        (
                                                          invoice: any,
                                                          invoiceIndex: number,
                                                        ) => (
                                                          <div
                                                            key={invoiceIndex}
                                                            className="flex items-center gap-2"
                                                          >
                                                            <ExternalLink
                                                              className="w-3 h-3 flex-shrink-0"
                                                              style={{
                                                                color:
                                                                  roleSettings.activeColor,
                                                              }}
                                                            />
                                                            <a
                                                              href={
                                                                invoice.invoice_url
                                                              }
                                                              target="_blank"
                                                              rel="noopener noreferrer"
                                                              className="text-xs font-medium hover:underline truncate"
                                                              style={{
                                                                color:
                                                                  roleSettings.activeColor,
                                                              }}
                                                              title={
                                                                invoice.invoice_url
                                                              }
                                                            >
                                                              Service Invoice{" "}
                                                              {invoiceIndex + 1}
                                                            </a>
                                                            <span className="text-xs text-gray-500">
                                                              (
                                                              {formatOrderDate(
                                                                invoice.paid_at,
                                                              )}
                                                              )
                                                            </span>
                                                          </div>
                                                        ),
                                                      )}
                                                    </div>
                                                  )}

                                                {/* Transferred Co-Agent Invoice Sub-Rows (shown inside Main Agent card) */}
                                                {transferredInvoicesForCard.length >
                                                  0 && (
                                                  <div className="mt-3 space-y-2">
                                                    {transferredInvoicesForCard.map(
                                                      (tInv: any) => {
                                                        const tPaid =
                                                          isSingleInvoicePaid(
                                                            tInv,
                                                          );
                                                        const tBlockedInProgress =
                                                          !tPaid &&
                                                          isServiceInProgress &&
                                                          userType === "agent";
                                                        const tTotal =
                                                          parseFloat(
                                                            String(
                                                              tInv.total || "0",
                                                            ),
                                                          ) || 0;
                                                        const tLabel =
                                                          getTransferredFromLabel(
                                                            tInv,
                                                          );
                                                        return (
                                                          <div
                                                            key={
                                                              tInv.uuid ||
                                                              tInv.id
                                                            }
                                                            className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-indigo-200 bg-indigo-50/60 px-3 py-2.5"
                                                          >
                                                            <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-950">
                                                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 border border-indigo-300 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 uppercase">
                                                                <ArrowRightLeft className="h-3 w-3" />
                                                                {tLabel}
                                                              </span>
                                                              {!tBlockedInProgress && (
                                                                <span className="font-medium text-indigo-900">
                                                                  {tInv.invoice_number ||
                                                                    `INV-${tInv.id}`}
                                                                </span>
                                                              )}
                                                              <span
                                                                className={`px-2 py-0.5 text-[10px] rounded-full text-white font-medium uppercase ${
                                                                  tPaid
                                                                    ? "bg-[#6BAE41]"
                                                                    : "bg-[#7D7D7D]"
                                                                }`}
                                                              >
                                                                {tPaid
                                                                  ? "paid"
                                                                  : tBlockedInProgress
                                                                    ? "in progress"
                                                                    : tInv.status ||
                                                                      "unpaid"}
                                                              </span>
                                                              {!tBlockedInProgress && (
                                                                <span className="font-semibold text-gray-900">
                                                                  {tTotal.toLocaleString(
                                                                    "en-US",
                                                                    {
                                                                      style:
                                                                        "currency",
                                                                      currency:
                                                                        "USD",
                                                                    },
                                                                  )}
                                                                </span>
                                                              )}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                              {tBlockedInProgress ? (
                                                                <>
                                                                  <Button
                                                                    type="button"
                                                                    disabled
                                                                    className="h-[28px] px-3 bg-[#666666] border border-[#666666] text-white rounded-[6px] text-xs font-medium cursor-not-allowed shadow-none"
                                                                  >
                                                                    Invoice
                                                                  </Button>
                                                                  <Button
                                                                    type="button"
                                                                    disabled
                                                                    className="h-[28px] px-3 bg-[#666666] border border-[#666666] text-white rounded-[6px] text-xs font-medium cursor-not-allowed shadow-none"
                                                                  >
                                                                    In Progress
                                                                  </Button>
                                                                </>
                                                              ) : (
                                                                <>
                                                                  <Button
                                                                    type="button"
                                                                    onClick={() =>
                                                                      setViewingInvoice(
                                                                        tInv,
                                                                      )
                                                                    }
                                                                    className="h-[28px] px-3 bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-600 hover:text-white rounded-[6px] text-xs font-medium cursor-pointer transition-colors"
                                                                  >
                                                                    Invoice
                                                                  </Button>
                                                                  {!tPaid && (
                                                                    <>
                                                                      <Button
                                                                        type="button"
                                                                        onClick={() =>
                                                                          handlePayInvoice(
                                                                            tInv,
                                                                            billing,
                                                                          )
                                                                        }
                                                                        className="h-[28px] px-3 text-white rounded-[6px] text-xs font-normal cursor-pointer hover:brightness-110 transition-all"
                                                                        style={{
                                                                          backgroundColor:
                                                                            roleSettings.pageTabColor,
                                                                        }}
                                                                      >
                                                                        Pay Now
                                                                      </Button>
                                                                      {role ===
                                                                        "admin" && (
                                                                        <Button
                                                                          type="button"
                                                                          onClick={() =>
                                                                            handleOpenManualPayment(
                                                                              tInv,
                                                                            )
                                                                          }
                                                                          className="h-[28px] px-3 text-emerald-600 bg-white border border-emerald-500 rounded-[6px] text-xs font-normal cursor-pointer hover:bg-emerald-600 hover:text-white transition-all"
                                                                        >
                                                                          Mark Paid
                                                                        </Button>
                                                                      )}
                                                                    </>
                                                                  )}
                                                                  {tPaid && (
                                                                    <Button
                                                                      type="button"
                                                                      disabled
                                                                      className="h-[28px] px-3 text-white rounded-[6px] text-xs font-normal bg-[#6BAE41] cursor-not-allowed opacity-90"
                                                                    >
                                                                      Paid
                                                                    </Button>
                                                                  )}
                                                                </>
                                                              )}
                                                            </div>
                                                          </div>
                                                        );
                                                      },
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      };

                                      if (orderHasSplits) {
                                        if (isCoAgentUser) {
                                          const coAgentOwnedInvs =
                                            filterInvoicesByAgentRole(
                                              orderInvoices,
                                              "co-agent",
                                            ).filter(
                                              (inv: any) =>
                                                !isVoidOrCancelled(inv?.status),
                                            );
                                          const visibleCoServices =
                                            coAgentOwnedInvs.length === 0
                                              ? []
                                              : billing.services.filter(
                                                  (service: any) =>
                                                    coAgentOwnedInvs.some(
                                                      (inv: any) =>
                                                        (Array.isArray(
                                                          inv?.items,
                                                        )
                                                          ? inv.items
                                                          : []
                                                        ).some(
                                                          (it: any) =>
                                                            !it?.is_extra &&
                                                            ((service.uuid &&
                                                              (it?.order_service
                                                                ?.uuid ===
                                                                service.uuid ||
                                                                it?.orderService
                                                                  ?.uuid ===
                                                                  service.uuid ||
                                                                it?.order_service_uuid ===
                                                                  service.uuid)) ||
                                                              (service.id !=
                                                                null &&
                                                                String(
                                                                  it?.order_service_id ??
                                                                    it
                                                                      ?.order_service
                                                                      ?.id ??
                                                                    "",
                                                                ) ===
                                                                  String(
                                                                    service.id,
                                                                  )) ||
                                                              (service.service_id !=
                                                                null &&
                                                                String(
                                                                  it
                                                                    ?.order_service
                                                                    ?.service_id ??
                                                                    it
                                                                      ?.orderService
                                                                      ?.service_id ??
                                                                    "",
                                                                ) ===
                                                                  String(
                                                                    service.service_id,
                                                                  ))),
                                                        ),
                                                    ),
                                                );
                                          return (
                                            <div className="space-y-4">
                                              <div className="border border-[#93C5FD] rounded-[6px] bg-white overflow-hidden shadow-xs">
                                                <div className="px-5 py-3.5 bg-[#DBEAFE] border-b border-[#BFDBFE] flex items-center justify-between">
                                                  <div className="flex items-center gap-2.5">
                                                    <span className="text-sm font-semibold uppercase tracking-wide text-blue-950">
                                                      Co-Agent Services &
                                                      Invoice
                                                    </span>
                                                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-600 text-white shadow-xs">
                                                      {coSplitPct}% Share
                                                    </span>
                                                  </div>
                                                </div>
                                                <div className="p-4 space-y-3 bg-white">
                                                  {visibleCoServices.length ===
                                                  0 ? (
                                                    <div className="flex items-center gap-2 rounded-[6px] border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-900">
                                                      <ArrowRightLeft className="h-4 w-4 text-indigo-600 shrink-0" />
                                                      <span>
                                                        All of your invoices and
                                                        services for this order
                                                        have been transferred to
                                                        the main agent.
                                                      </span>
                                                    </div>
                                                  ) : (
                                                    <div className="space-y-3">
                                                      {visibleCoServices.map(
                                                        (service) =>
                                                          renderOrderServiceCard(
                                                            service,
                                                            coSplitPct / 100,
                                                            true,
                                                          ),
                                                      )}
                                                    </div>
                                                  )}
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        }

                                        return (
                                          <Accordion
                                            type="multiple"
                                            defaultValue={[
                                              "main-agent-section",
                                              "co-agent-section",
                                            ]}
                                            className="w-full space-y-4"
                                          >
                                            <AccordionItem
                                              value="main-agent-section"
                                              className="border border-[#CBD5E1] rounded-[6px] bg-white overflow-hidden shadow-xs"
                                            >
                                              <AccordionTrigger className="px-5 py-3.5 bg-[#E2E8F0] hover:bg-[#CBD5E1] border-b border-[#CBD5E1] text-slate-900 text-sm font-semibold uppercase tracking-wide">
                                                <div className="flex items-center gap-2.5">
                                                  <span>
                                                    Main Agent Invoices &
                                                    Services
                                                  </span>
                                                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shadow-xs">
                                                    {mainSplitPct}% Share
                                                  </span>
                                                </div>
                                              </AccordionTrigger>
                                              <AccordionContent className="p-4 space-y-3 bg-white">
                                                {(() => {
                                                  const primaryMain =
                                                    getBestTargetInvoice(
                                                      orderInvoices,
                                                      undefined,
                                                      undefined,
                                                      currentUser,
                                                      userType,
                                                      "primary",
                                                    );
                                                  const mergedFrom: any[] =
                                                    Array.isArray(
                                                      primaryMain?.split_details
                                                        ?.merged_from,
                                                    )
                                                      ? primaryMain
                                                          .split_details
                                                          .merged_from
                                                      : [];
                                                  if (mergedFrom.length === 0)
                                                    return null;
                                                  return (
                                                    <div className="space-y-1.5">
                                                      {mergedFrom.map(
                                                        (
                                                          entry: any,
                                                          i: number,
                                                        ) => (
                                                          <div
                                                            key={`${entry.agent_id || i}-${entry.transferred_at || i}`}
                                                            className="flex items-center gap-2 rounded-[6px] border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-950"
                                                          >
                                                            <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                                                            <span>
                                                              <strong>
                                                                {entry.mode ===
                                                                "full_merge"
                                                                  ? "Transferred & Merged (Full):"
                                                                  : "Transferred & Merged (Partial):"}
                                                              </strong>{" "}
                                                              Unpaid share from{" "}
                                                              <strong>
                                                                {entry.agent_name ||
                                                                  "Co-Agent"}
                                                              </strong>{" "}
                                                              was merged into
                                                              this invoice
                                                              {entry.transferred_at
                                                                ? ` on ${new Date(entry.transferred_at).toLocaleDateString()}`
                                                                : ""}
                                                              {entry.reason
                                                                ? ` — ${entry.reason}`
                                                                : ""}{" "}
                                                              (recorded for
                                                              audit &amp;
                                                              history).
                                                            </span>
                                                          </div>
                                                        ),
                                                      )}
                                                    </div>
                                                  );
                                                })()}
                                                {(() => {
                                                  const transferredMainInvs = (
                                                    Array.isArray(orderInvoices)
                                                      ? orderInvoices
                                                      : []
                                                  ).filter((inv: any) => {
                                                    if (!inv) return false;
                                                    const isTrans = Boolean(
                                                      inv.original_agent_id ||
                                                        inv.transferred_at ||
                                                        inv.original_agent,
                                                    );
                                                    if (!isTrans) return false;
                                                    const st = String(
                                                      inv.status || "",
                                                    ).toLowerCase();
                                                    if (
                                                      [
                                                        "void",
                                                        "cancelled",
                                                        "canceled",
                                                      ].includes(st)
                                                    )
                                                      return false;
                                                    const notes = String(
                                                      inv.notes || "",
                                                    ).toLowerCase();
                                                    if (
                                                      notes.includes(
                                                        "consolidated",
                                                      ) ||
                                                      notes.includes(
                                                        "add-on service invoice",
                                                      )
                                                    )
                                                      return true;
                                                    if (
                                                      notes.includes(
                                                        "service invoice",
                                                      )
                                                    )
                                                      return false;
                                                    return isMainInvoice(inv);
                                                  });
                                                  if (
                                                    transferredMainInvs.length ===
                                                    0
                                                  )
                                                    return null;
                                                  return (
                                                    <div className="space-y-2">
                                                      {transferredMainInvs.map(
                                                        (tmInv: any) => {
                                                          const tmPaid =
                                                            isSingleInvoicePaid(
                                                              tmInv,
                                                            );
                                                          const tmBlocked =
                                                            !tmPaid &&
                                                            userType ===
                                                              "agent" &&
                                                            payAllBlockedByMedia;
                                                          const tmTotal =
                                                            parseFloat(
                                                              String(
                                                                tmInv.total ||
                                                                  "0",
                                                              ),
                                                            ) || 0;
                                                          return (
                                                            <div
                                                              key={
                                                                tmInv.uuid ||
                                                                tmInv.id
                                                              }
                                                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-[6px] bg-indigo-50/70 border border-indigo-200"
                                                            >
                                                              <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-950">
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 border border-indigo-300 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 uppercase">
                                                                  <ArrowRightLeft className="h-3 w-3" />
                                                                  {getTransferredFromLabel(
                                                                    tmInv,
                                                                  )}
                                                                </span>
                                                                <span className="font-semibold">
                                                                  Transferred
                                                                  Main Invoice:
                                                                </span>
                                                                {!tmBlocked && (
                                                                  <span>
                                                                    {tmInv.invoice_number ||
                                                                      `INV-${tmInv.id}`}
                                                                  </span>
                                                                )}
                                                                <span
                                                                  className={`px-2 py-0.5 text-[10px] rounded-full uppercase font-medium ${
                                                                    tmPaid
                                                                      ? "bg-emerald-100 text-emerald-800"
                                                                      : "bg-indigo-100 text-indigo-800"
                                                                  }`}
                                                                >
                                                                  {tmPaid
                                                                    ? "paid"
                                                                    : tmBlocked
                                                                      ? "in progress"
                                                                      : tmInv.status ||
                                                                        "unpaid"}
                                                                </span>
                                                                {!tmBlocked && (
                                                                  <span className="font-semibold text-gray-900">
                                                                    {tmTotal.toLocaleString(
                                                                      "en-US",
                                                                      {
                                                                        style:
                                                                          "currency",
                                                                        currency:
                                                                          "USD",
                                                                      },
                                                                    )}
                                                                  </span>
                                                                )}
                                                              </div>
                                                              <div className="flex items-center gap-2">
                                                                <Button
                                                                  type="button"
                                                                  disabled={
                                                                    tmBlocked
                                                                  }
                                                                  onClick={() =>
                                                                    setViewingInvoice(
                                                                      tmInv,
                                                                    )
                                                                  }
                                                                  className={`h-[30px] px-3 bg-white border border-indigo-300 text-indigo-700 rounded-[6px] text-xs font-medium transition-colors ${
                                                                    tmBlocked
                                                                      ? "opacity-50 cursor-not-allowed"
                                                                      : "hover:bg-indigo-600 hover:text-white cursor-pointer"
                                                                  }`}
                                                                >
                                                                  View
                                                                  Transferred
                                                                  Invoice
                                                                </Button>
                                                                {!tmPaid &&
                                                                  !tmBlocked && (
                                                                    <Button
                                                                      type="button"
                                                                      onClick={() =>
                                                                        handlePayInvoice(
                                                                          tmInv,
                                                                          billing,
                                                                        )
                                                                      }
                                                                      className="h-[30px] px-3 text-white rounded-[6px] text-xs font-normal cursor-pointer hover:brightness-110 transition-all"
                                                                      style={{
                                                                        backgroundColor:
                                                                          roleSettings.pageTabColor,
                                                                      }}
                                                                    >
                                                                      Pay Now
                                                                    </Button>
                                                                  )}
                                                              </div>
                                                            </div>
                                                          );
                                                        },
                                                      )}
                                                    </div>
                                                  );
                                                })()}
                                                <div className="space-y-3">
                                                  {billing.services.map(
                                                    (service) =>
                                                      renderOrderServiceCard(
                                                        service,
                                                        mainSplitPct / 100,
                                                        false,
                                                      ),
                                                  )}
                                                </div>
                                              </AccordionContent>
                                            </AccordionItem>

                                            <AccordionItem
                                              value="co-agent-section"
                                              className="border border-[#93C5FD] rounded-[6px] bg-white overflow-hidden shadow-xs"
                                            >
                                              <AccordionTrigger className="px-5 py-3.5 bg-[#DBEAFE] hover:bg-[#BFDBFE] border-b border-[#BFDBFE] text-blue-950 text-sm font-semibold uppercase tracking-wide">
                                                <div className="flex items-center gap-2.5">
                                                  <span>
                                                    Co-Agent Invoices & Services
                                                    ({coAgentName})
                                                  </span>
                                                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-600 text-white shadow-xs">
                                                    {coSplitPct}% Share
                                                  </span>
                                                </div>
                                              </AccordionTrigger>
                                              <AccordionContent className="p-4 space-y-3 bg-white">
                                                {(() => {
                                                  const hasRemainingCoAgent =
                                                    getServiceOriginalAndTransferredInvoices(
                                                      {
                                                        invoices: orderInvoices,
                                                      },
                                                    ).hasRemainingCoAgentInvoices;
                                                  if (!hasRemainingCoAgent) {
                                                    return (
                                                      <div className="flex items-center gap-2 rounded-[6px] border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-900">
                                                        <ArrowRightLeft className="h-4 w-4 text-indigo-600 shrink-0" />
                                                        <span>
                                                          All co-agent invoices
                                                          for this order have
                                                          been transferred to
                                                          the main agent. View
                                                          and pay them inside
                                                          the Main Agent section
                                                          above.
                                                        </span>
                                                      </div>
                                                    );
                                                  }
                                                  const coAgentMainInv =
                                                    getBestTargetInvoice(
                                                      orderInvoices,
                                                      undefined,
                                                      undefined,
                                                      currentUser,
                                                      userType,
                                                      "co-agent",
                                                    );
                                                  return (
                                                    <>
                                                      {coAgentMainInv && (
                                                    <div className="flex items-center justify-between px-3 py-2 rounded-[6px] bg-blue-50/70 border border-blue-200">
                                                      <div className="flex items-center gap-2 text-xs text-blue-950">
                                                        <span className="font-semibold">
                                                          Co-Agent Main Invoice:
                                                        </span>
                                                        <span>
                                                          {coAgentMainInv.invoice_number ||
                                                            `INV-${coAgentMainInv.id}`}
                                                        </span>
                                                        <span className="px-2 py-0.5 text-[10px] rounded-full bg-blue-100 text-blue-800 uppercase font-medium">
                                                          {coAgentMainInv.status ||
                                                            "unpaid"}
                                                        </span>
                                                      </div>
                                                      <div className="flex items-center gap-2">
                                                        {canTransferInvoiceToPrimary(
                                                          coAgentMainInv,
                                                        ) && (
                                                          <Button
                                                            type="button"
                                                            disabled={
                                                              isTransferringInvoice
                                                            }
                                                            onClick={() =>
                                                              setTransferModal({
                                                                open: true,
                                                                invoice:
                                                                  coAgentMainInv,
                                                              })
                                                            }
                                                            className="h-[30px] px-3 bg-white border border-indigo-400 text-indigo-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 rounded-[6px] text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                                                          >
                                                            <ArrowRightLeft className="h-3.5 w-3.5" />
                                                            Transfer to Main
                                                            Agent
                                                          </Button>
                                                        )}
                                                        <Button
                                                          type="button"
                                                          disabled={
                                                            userType ===
                                                              "agent" &&
                                                            payAllBlockedByMedia
                                                          }
                                                          onClick={() =>
                                                            handleInvoiceAction(
                                                              billing,
                                                              "view",
                                                              undefined,
                                                              undefined,
                                                              undefined,
                                                              "co-agent",
                                                            )
                                                          }
                                                          className={`h-[30px] px-3 bg-white border border-blue-300 text-blue-700 rounded-[6px] text-xs font-medium transition-colors ${
                                                            userType ===
                                                              "agent" &&
                                                            payAllBlockedByMedia
                                                              ? "opacity-50 cursor-not-allowed"
                                                              : "hover:bg-blue-600 hover:text-white cursor-pointer"
                                                          }`}
                                                        >
                                                          View Co-Agent Invoice
                                                        </Button>
                                                      </div>
                                                    </div>
                                                      )}
                                                      <div className="space-y-3">
                                                        {(() => {
                                                          const activeCoInvoices =
                                                            filterInvoicesByAgentRole(
                                                              orderInvoices,
                                                              "co-agent",
                                                            ).filter(
                                                              (inv: any) =>
                                                                !isVoidOrCancelled(
                                                                  inv?.status,
                                                                ),
                                                            );
                                                          const coServices =
                                                            billing.services.filter(
                                                              (service: any) =>
                                                                activeCoInvoices.some(
                                                                  (inv: any) =>
                                                                    (Array.isArray(
                                                                      inv?.items,
                                                                    )
                                                                      ? inv.items
                                                                      : []
                                                                    ).some(
                                                                      (
                                                                        it: any,
                                                                      ) =>
                                                                        !it?.is_extra &&
                                                                        ((service.uuid &&
                                                                          (it
                                                                            ?.order_service
                                                                            ?.uuid ===
                                                                            service.uuid ||
                                                                            it
                                                                              ?.orderService
                                                                              ?.uuid ===
                                                                              service.uuid ||
                                                                            it?.order_service_uuid ===
                                                                              service.uuid)) ||
                                                                          (service.id !=
                                                                            null &&
                                                                            String(
                                                                              it?.order_service_id ??
                                                                                it
                                                                                  ?.order_service
                                                                                  ?.id ??
                                                                                "",
                                                                            ) ===
                                                                              String(
                                                                                service.id,
                                                                              )) ||
                                                                          (service.service_id !=
                                                                            null &&
                                                                            String(
                                                                              it
                                                                                ?.order_service
                                                                                ?.service_id ??
                                                                                it
                                                                                  ?.orderService
                                                                                  ?.service_id ??
                                                                                "",
                                                                            ) ===
                                                                              String(
                                                                                service.service_id,
                                                                              ))),
                                                                    ),
                                                                ),
                                                            );
                                                          return coServices.map(
                                                            (service) =>
                                                              renderOrderServiceCard(
                                                                service,
                                                                coSplitPct /
                                                                  100,
                                                                true,
                                                              ),
                                                          );
                                                        })()}
                                                      </div>
                                                    </>
                                                  );
                                                })()}
                                              </AccordionContent>
                                            </AccordionItem>
                                          </Accordion>
                                        );
                                      }

                                      return (
                                        <div className="space-y-3">
                                          {billing.services.map((service) =>
                                            renderOrderServiceCard(
                                              service,
                                              splitMultiplier,
                                              false,
                                            ),
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })()}
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>

        {filteredBillings.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t">
            <div className="text-sm text-[#666666]">
              Showing {paginatedBillings.length} of {filteredBillings.length}{" "}
              Billings
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="text-[#666666]"
              >
                Previous
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (page) => (
                    <Button
                      key={page}
                      variant={currentPage === page ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(page)}
                      className={`min-w-[40px] ${
                        currentPage === page ? "text-white" : "text-[#666666]"
                      }`}
                      style={{
                        backgroundColor:
                          currentPage === page
                            ? roleSettings.pageTabColor
                            : "transparent",
                        borderColor:
                          currentPage === page
                            ? roleSettings.pageTabColor
                            : undefined,
                      }}
                    >
                      {page}
                    </Button>
                  ),
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="text-[#666666]"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <BillingDialog
        open={confirmOpen}
        setOpen={setConfirmOpen}
        onConfirm={confirmAndExecute}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain(!showAgain)}
      />

      <InvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        uuid={selectedOrderUuid}
      />

      <RefundReceiptModal
        isOpen={isRefundReceiptOpen}
        onClose={() => setIsRefundReceiptOpen(false)}
        payment={selectedRefundPayment}
        invoice={selectedReceiptInvoice}
      />

      {deleteInvoiceModal.open && deleteInvoiceModal.invoice && (
        <DeleteInvoiceModal
          isOpen={deleteInvoiceModal.open}
          onClose={() => setDeleteInvoiceModal({ open: false, invoice: null })}
          invoice={deleteInvoiceModal.invoice}
          onSuccess={async () => {
            setViewingInvoice(null);
            setServiceInvoicePopup(null);
            setShowInvoicesModal(false);
            await loadBillings();
            const targetOrderUuid =
              deleteInvoiceModal.invoice?.order?.uuid ||
              deleteInvoiceModal.invoice?.order_uuid ||
              selectedOrderUuid;
            if (targetOrderUuid) {
              fetchOrderInvoices(targetOrderUuid);
            }
          }}
        />
      )}

      {/* Multiple Invoices Modal for Split Invoices */}
      <Dialog open={showInvoicesModal} onOpenChange={setShowInvoicesModal}>
        <DialogContent className="max-w-4xl w-[95vw] md:w-[850px] rounded-[6px] p-0 font-alexandria overflow-hidden border border-[#BBBBBB] bg-white [&>button]:hidden">
          <DialogHeader className="p-4 sm:p-6 border-b border-[#BBBBBB] bg-white">
            <DialogTitle
              className="flex items-center justify-between text-base sm:text-lg font-bold tracking-tight uppercase"
              style={{ color: roleSettings.pageTabColor }}
            >
              <span>Order Split Invoices</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 hover:bg-gray-100 rounded-full animate-none"
                onClick={() => setShowInvoicesModal(false)}
              >
                <X className="h-5 w-5 text-gray-500" />
              </Button>
            </DialogTitle>
          </DialogHeader>

          <div className="max-h-[65vh] overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#F9F9F9]">
            {invoicesLoading ? (
              <div className="flex flex-col justify-center items-center py-20 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                <span className="text-sm text-gray-500 font-medium">
                  Fetching split invoices...
                </span>
              </div>
            ) : (
              (() => {
                const isCoAgentUser =
                  userType === "agent" && isUserCoAgent(currentUser, userType);
                let isMatterportService = false;
                if (selectedServiceId && selectedBilling?.services) {
                  const targetSvc = selectedBilling.services.find(
                    (s: any) =>
                      s.uuid === selectedServiceId ||
                      s.order_service_uuid === selectedServiceId ||
                      s.service_id?.toString() === selectedServiceId,
                  );
                  const name = (targetSvc?.service_name || "").toLowerCase();
                  if (
                    name.includes("matterport") ||
                    name.includes("3d tour") ||
                    name.includes("3d floor") ||
                    name.includes("virtual tour")
                  ) {
                    isMatterportService = true;
                  }
                }

                const isUnlinkedAppointmentFee = (inv: any) =>
                  isAppointmentFeeInvoice(inv) &&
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

                let filteredList = selectedServiceId
                  ? invoices.filter((inv) => {
                      const hasServiceItem = inv.items?.some((i: any) => {
                        const sUuid =
                          i.order_service?.uuid ||
                          i.orderService?.uuid ||
                          i.order_service_uuid;
                        const sId =
                          i.order_service_id ||
                          i.order_service?.id ||
                          i.orderService?.id;
                        const svcId =
                          i.order_service?.service_id ||
                          i.order_service?.service?.id ||
                          i.orderService?.service_id ||
                          i.orderService?.service?.id ||
                          i.service_id;
                        return (
                          sUuid === selectedServiceId ||
                          sId?.toString() === selectedServiceId ||
                          (svcId != null &&
                            svcId.toString() === selectedServiceId)
                        );
                      });
                      if (hasServiceItem) return true;
                      if (isUnlinkedAppointmentFee(inv)) return true;
                      // Include renewal invoices when viewing Matterport service
                      if (isMatterportService && isRenewalInvoice(inv)) {
                        return true;
                      }
                      return false;
                    })
                  : invoices.filter(
                      (inv) =>
                        Boolean(inv.split_details) ||
                        inv.agent_type === "co-agent" ||
                        inv.agent_type === "primary" ||
                        inv.notes?.toLowerCase().includes("consolidated") ||
                        isAppointmentFeeInvoice(inv) ||
                        inv.notes?.toLowerCase().includes("late fee") ||
                        inv.notes?.toLowerCase().includes("late_fee") ||
                        inv.type === "late_fee" ||
                        inv.is_late_fee ||
                        isRenewalInvoice(inv),
                    );

                const isSingleSvc = isSingleServiceOrder(
                  selectedBilling?.services,
                  filteredList,
                );
                // If single-service invoices exist for this service, prefer them over consolidated (multi-service only)
                if (
                  !isSingleSvc &&
                  selectedServiceId &&
                  filteredList.some(
                    (inv) =>
                      !isAppointmentFeeInvoice(inv) &&
                      (!inv.notes?.toLowerCase().includes("consolidated") ||
                        inv.items?.length === 1),
                  )
                ) {
                  filteredList = filteredList.filter(
                    (inv) =>
                      isAppointmentFeeInvoice(inv) ||
                      !inv.notes?.toLowerCase().includes("consolidated") ||
                      inv.items?.length === 1,
                  );
                }
                filteredList = filterVisibleInvoices(
                  filteredList,
                  selectedBilling?.services,
                );

                if (userType === "agent") {
                  filteredList = filteredList.filter(
                    (inv) => !isVoidOrCancelled(inv.status),
                  );
                }

                if (isCoAgentUser) {
                  // For Co-Agent, strictly show their own invoice only (1 invoice)
                  filteredList = filteredList.filter((inv) => {
                    const isOwner =
                      currentUser?.uuid &&
                      (inv.agent?.uuid === currentUser.uuid ||
                        inv.agent_uuid === currentUser.uuid ||
                        inv.agent?.email === currentUser.email);
                    return isOwner || inv.agent_type === "co-agent";
                  });
                }

                // Sort: Main invoice first, then service order invoices, then hosting renewals, then by issued_at descending
                filteredList.sort((a, b) => {
                  const aMain = isMainInvoice(a) ? 1 : 0;
                  const bMain = isMainInvoice(b) ? 1 : 0;
                  if (aMain !== bMain) return bMain - aMain;

                  const aRenewal = isRenewalInvoice(a) ? 1 : 0;
                  const bRenewal = isRenewalInvoice(b) ? 1 : 0;
                  if (aRenewal !== bRenewal) return aRenewal - bRenewal;
                  return (
                    new Date(b.issued_at || 0).getTime() -
                    new Date(a.issued_at || 0).getTime()
                  );
                });

                if (filteredList.length === 0) {
                  return (
                    <div className="text-center py-16 italic text-gray-500 font-medium">
                      No matching split invoices found for this{" "}
                      {selectedServiceId ? "service" : "order"}.
                    </div>
                  );
                }

                const hasCoAgentInvoices = filteredList.some(
                  (inv: any) =>
                    (inv.agent_type &&
                      inv.agent_type.toLowerCase() === "co-agent") ||
                    inv.is_co_agent ||
                    (inv.split_details?.splits &&
                      inv.split_details.splits.length > 1),
                );

                return (
                  <div className="flex flex-col gap-4">
                    {filteredList.map((invoice) => {
                      const status = (invoice.status || "unpaid").toUpperCase();
                      let badgeBg = "#E06D5E"; // Unpaid
                      let badgeText = "Unpaid";
                      if (status === "PAID") {
                        badgeBg = "#6BAE41";
                        badgeText = "Paid";
                      } else if (status === "ISSUED") {
                        badgeBg = "#4A90E2";
                        badgeText = "Issued";
                      } else if (status === "VOID") {
                        badgeBg = "#A0A0A0";
                        badgeText = "Void";
                      } else if (
                        status === "PARTIAL_PAID" ||
                        status === "PARTIALLY_PAID" ||
                        status === "PARTIAL"
                      ) {
                        badgeBg = "#DC9600";
                        badgeText = "Partial";
                      } else if (status === "REFUNDED") {
                        badgeBg = "#D0021B";
                        badgeText = "Refunded";
                      } else if (
                        status === "PARTIALLY_REFUNDED" ||
                        status === "PARTIAL_REFUNDED"
                      ) {
                        badgeBg = "#D9534F";
                        badgeText = "Partially Refunded";
                      }

                      const isOwner =
                        currentUser?.uuid ===
                        (invoice.agent?.uuid || invoice.agent_uuid);
                      const splitPercentage =
                        invoice.split_details?.splits?.find(
                          (s: any) =>
                            s.email === invoice.agent?.email ||
                            s.agent_id === invoice.agent_id,
                        )?.percentage || null;

                      return (
                        <div
                          key={invoice.uuid}
                          className="group flex flex-col p-4 sm:p-5 rounded-[6px] border border-[#BBBBBB] bg-white transition-all duration-300 gap-3"
                        >
                          {/* Top Header Row: Title & inline badges with full width on left, Total & Paid on right */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
                              <span className="font-bold text-[16px] text-gray-800 tracking-tight whitespace-nowrap">
                                Invoice #{invoice.invoice_number || invoice.id}
                              </span>
                              <span
                                className="text-white px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase leading-none whitespace-nowrap"
                                style={{ backgroundColor: badgeBg }}
                              >
                                {badgeText}
                              </span>
                              {isLateRescheduleFeeInvoice(invoice) ? (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-amber-100 text-amber-800 uppercase border border-amber-300 whitespace-nowrap">
                                  Late Reschedule Fee
                                </span>
                              ) : isLateCancellationFeeInvoice(invoice) ? (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-red-100 text-red-800 uppercase border border-red-300 whitespace-nowrap">
                                  Late Cancellation Fee
                                </span>
                              ) : isRenewalInvoice(invoice) ? (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-purple-100 text-purple-700 uppercase border border-purple-200 whitespace-nowrap">
                                  Hosting Renewal
                                </span>
                              ) : isMainInvoice(invoice) ? (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-emerald-100 text-emerald-800 uppercase border border-emerald-300 whitespace-nowrap">
                                  Main Invoice
                                </span>
                              ) : isInvoiceLinkedToService(invoice) ? (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-blue-100 text-blue-700 uppercase border border-blue-200 whitespace-nowrap">
                                  Service Invoice
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-amber-100 text-amber-800 uppercase border border-amber-300 whitespace-nowrap">
                                  Orphan Invoice
                                </span>
                              )}
                              {invoice.agent_type &&
                                (invoice.agent_type.toLowerCase() ===
                                  "co-agent" ||
                                  hasCoAgentInvoices) && (
                                  <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-gray-100 text-gray-600 uppercase border border-[#BBBBBB] whitespace-nowrap">
                                    {invoice.agent_type}{" "}
                                    {splitPercentage
                                      ? `(${splitPercentage}%)`
                                      : ""}
                                  </span>
                                )}
                            </div>

                            <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                              <span className="text-[18px] sm:text-[20px] font-bold text-gray-800">
                                ${parseFloat(invoice.total).toFixed(2)}
                              </span>
                              {parseFloat(invoice.paid_amount) > 0 && (
                                <span className="text-[11px] sm:text-[12px] text-[#6BAE41] font-semibold">
                                  Paid: $
                                  {parseFloat(invoice.paid_amount).toFixed(2)}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Middle Details */}
                          <div className="flex flex-col gap-1 text-[13px] text-gray-500 py-0.5">
                            <span className="font-medium text-gray-700">
                              Agent: {invoice.agent?.first_name}{" "}
                              {invoice.agent?.last_name} ({invoice.agent?.email}
                              )
                            </span>
                            <span>
                              Issued:{" "}
                              {new Date(invoice.issued_at).toLocaleDateString(
                                "en-US",
                                {
                                  year: "numeric",
                                  month: "long",
                                  day: "numeric",
                                },
                              )}
                            </span>
                            {invoice.items && invoice.items.length > 0 && (
                              <div className="text-[12px] font-normal text-[#7D7D7D] line-clamp-1">
                                Services:{" "}
                                {invoice.items
                                  .map(
                                    (i: any) => i.description || "Service Item",
                                  )
                                  .join(", ")}
                              </div>
                            )}
                          </div>

                          {/* Bottom Action Footer Row */}
                          <div className="pt-2.5 border-t border-gray-100 flex items-center gap-2 flex-wrap justify-end">
                            <Button
                              variant="outline"
                              onClick={() => {
                                setShowInvoicesModal(false);
                                setViewingInvoice(invoice);
                              }}
                              className="h-[30px] text-xs px-3 font-medium border border-[#BBBBBB] hover:bg-gray-700 hover:text-white hover:border-gray-700 text-[#555555] rounded-[6px] transition-colors shadow-sm"
                            >
                              View Invoice
                            </Button>

                            <Button
                              variant="outline"
                              disabled={downloadingInvoiceUuid === invoice.uuid}
                              onClick={() => handleDownloadInvoice(invoice)}
                              className="h-[30px] text-xs px-3 font-medium border border-[#BBBBBB] hover:bg-gray-700 hover:text-white hover:border-gray-700 text-[#555555] rounded-[6px] transition-colors shadow-sm bg-white flex items-center gap-1.5"
                            >
                              {downloadingInvoiceUuid === invoice.uuid ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Download className="h-3 w-3" />
                              )}
                              Download
                            </Button>

                            {isAdmin &&
                              !["paid", "void", "refunded"].includes(
                                (invoice.status || "").toLowerCase(),
                              ) && (
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setShowInvoicesModal(false);
                                    setViewingInvoice(invoice);
                                    setEditingInvoiceData(
                                      JSON.parse(JSON.stringify(invoice)),
                                    );
                                    setIsEditingInvoice(true);
                                  }}
                                  className="h-[30px] text-xs px-3 font-medium border border-blue-500 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm"
                                >
                                  <Edit2 className="h-3 w-3" />
                                  Edit Invoice
                                </Button>
                              )}

                            {status !== "PAID" &&
                              status !== "VOID" &&
                              !isRefunded(status) &&
                              !isPartiallyRefunded(status) &&
                              selectedBilling && (
                                <>
                                  {role === "admin" && (
                                    <Button
                                      onClick={() => {
                                        setShowInvoicesModal(false);
                                        handleOpenManualPayment(invoice);
                                      }}
                                      className="h-[30px] text-xs px-3 font-medium text-emerald-600 bg-white border border-emerald-500 rounded-[6px] hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors cursor-pointer shadow-sm"
                                    >
                                      Mark Paid
                                    </Button>
                                  )}

                                  {isOwner ? (
                                    (() => {
                                      const mediaSet =
                                        rowServiceMedia[
                                          selectedBilling.order_uuid
                                        ];
                                      let invoiceServicesToCheck: any[] = [];
                                      if (selectedServiceId) {
                                        invoiceServicesToCheck =
                                          selectedBilling.services.filter(
                                            (svc) =>
                                              svc.uuid === selectedServiceId ||
                                              svc.order_service_uuid ===
                                                selectedServiceId ||
                                              svc.service_id?.toString() ===
                                                selectedServiceId.toString(),
                                          );
                                      } else if (
                                        invoice.items &&
                                        invoice.items.length > 0
                                      ) {
                                        invoiceServicesToCheck =
                                          selectedBilling.services.filter(
                                            (svc) =>
                                              invoice.items.some(
                                                (item: any) => {
                                                  const sUuid =
                                                    item.order_service?.uuid ||
                                                    item.orderService?.uuid;
                                                  const sId =
                                                    item.order_service_id ||
                                                    item.order_service?.id ||
                                                    item.orderService?.id;
                                                  const svcId =
                                                    item.order_service
                                                      ?.service_id ||
                                                    item.order_service?.service
                                                      ?.id ||
                                                    item.orderService
                                                      ?.service_id ||
                                                    item.orderService?.service
                                                      ?.id ||
                                                    item.service_id;
                                                  return (
                                                    sUuid === svc.uuid ||
                                                    sUuid ===
                                                      svc.order_service_uuid ||
                                                    sId?.toString() ===
                                                      svc.uuid ||
                                                    sId?.toString() ===
                                                      svc.order_service_uuid ||
                                                    (svcId != null &&
                                                      svcId.toString() ===
                                                        svc.service_id?.toString()) ||
                                                    sId?.toString() ===
                                                      svc.service_id?.toString()
                                                  );
                                                },
                                              ),
                                          );
                                      }
                                      if (invoiceServicesToCheck.length === 0) {
                                        invoiceServicesToCheck =
                                          selectedBilling.services;
                                      }

                                      const missingServices =
                                        userType === "agent" &&
                                        mediaSet !== undefined
                                          ? invoiceServicesToCheck.filter(
                                              (svc) =>
                                                !mediaSet.has(svc.service_id) &&
                                                !mediaSet.has(
                                                  String(svc.service_id),
                                                ),
                                            )
                                          : [];
                                      const hasAnyMissingMedia =
                                        missingServices.length > 0;

                                      if (hasAnyMissingMedia) {
                                        return (
                                          <TooltipProvider delayDuration={0}>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <span className="inline-block cursor-not-allowed">
                                                  <Button
                                                    disabled
                                                    className="h-[30px] text-xs px-3 font-normal text-white opacity-50 cursor-not-allowed rounded-[6px]"
                                                    style={{
                                                      backgroundColor:
                                                        roleSettings.pageTabColor,
                                                    }}
                                                  >
                                                    Pay Now
                                                  </Button>
                                                </span>
                                              </TooltipTrigger>
                                              <TooltipContent
                                                side="left"
                                                align="center"
                                                className="max-w-xs bg-gray-900 text-white p-3 rounded-md shadow-2xl border border-gray-700 z-[99999] text-left font-sans leading-relaxed"
                                              >
                                                <span className="font-semibold block mb-1 text-amber-400">
                                                  ⚠ Payment Unavailable
                                                </span>
                                                {missingServices.length ===
                                                1 ? (
                                                  <span>
                                                    Media for{" "}
                                                    {
                                                      missingServices[0]
                                                        .service_name
                                                    }{" "}
                                                    has not been uploaded by the
                                                    vendor yet. Payment will be
                                                    available once the media is
                                                    added.
                                                  </span>
                                                ) : (
                                                  <div>
                                                    <span className="block mb-1">
                                                      Media has not yet been
                                                      uploaded for the following
                                                      services:
                                                    </span>
                                                    <ul className="list-disc list-inside space-y-0.5 my-1 font-medium text-amber-200/90">
                                                      {missingServices.map(
                                                        (s) => (
                                                          <li
                                                            key={s.service_id}
                                                          >
                                                            {s.service_name}
                                                          </li>
                                                        ),
                                                      )}
                                                    </ul>
                                                    <span className="block mt-1">
                                                      Payment will be available
                                                      once the required media
                                                      has been added.
                                                    </span>
                                                  </div>
                                                )}
                                              </TooltipContent>
                                            </Tooltip>
                                          </TooltipProvider>
                                        );
                                      }
                                      return (
                                        <Button
                                          onClick={() => {
                                            setShowInvoicesModal(false);
                                            handlePayInvoice(
                                              invoice,
                                              selectedBilling,
                                            );
                                          }}
                                          className="h-[30px] text-xs px-3 font-normal text-white hover:brightness-110 rounded-[6px] transition-all active:scale-[0.98]"
                                          style={{
                                            backgroundColor:
                                              isAppointmentFeeInvoice(invoice)
                                                ? "#DC9600"
                                                : roleSettings.pageTabColor,
                                          }}
                                        >
                                          {isLateRescheduleFeeInvoice(invoice)
                                            ? "Pay Reschedule Fee"
                                            : isLateCancellationFeeInvoice(
                                                  invoice,
                                                )
                                              ? "Pay Cancellation Fee"
                                              : "Pay Now"}
                                        </Button>
                                      );
                                    })()
                                  ) : (
                                    <div className="flex gap-2">
                                      {(userType === "admin" ||
                                        (invoice.agent_type === "co-agent" &&
                                          invoice.split_details)) && (
                                        <Button
                                          onClick={() => {
                                            setShowInvoicesModal(false);
                                            handlePayInvoice(
                                              invoice,
                                              selectedBilling,
                                              "on_behalf",
                                            );
                                          }}
                                          className="h-[30px] text-xs px-3 font-normal text-white hover:brightness-110 rounded-[6px] transition-all active:scale-[0.98] animate-none"
                                          style={{
                                            backgroundColor:
                                              roleSettings.pageTabColor,
                                          }}
                                        >
                                          Pay on Behalf
                                        </Button>
                                      )}
                                      {userType !== "admin" && (
                                        <Button
                                          onClick={() => {
                                            setShowInvoicesModal(false);
                                            handlePayInvoice(
                                              invoice,
                                              selectedBilling,
                                              "self",
                                            );
                                          }}
                                          className="h-[30px] text-xs px-3 font-normal text-white hover:brightness-110 rounded-[6px] transition-all active:scale-[0.98] animate-none"
                                          style={{
                                            backgroundColor:
                                              roleSettings.pageTabColor,
                                          }}
                                        >
                                          Pay Self
                                        </Button>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}

                            {isAdmin &&
                              ![
                                "paid",
                                "void",
                                "refunded",
                                "partially_paid",
                                "partial_paid",
                              ].includes(
                                (invoice.status || "").toLowerCase(),
                              ) &&
                              parseFloat(invoice.paid_amount || "0") <= 0 && (
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setDeleteInvoiceModal({
                                      open: true,
                                      invoice,
                                    });
                                  }}
                                  className="h-[30px] text-xs px-3 font-medium border border-red-500 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete Invoice
                                </Button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Secondary popup for viewing a single invoice document from the split list */}
      {viewingInvoice && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 p-4 sm:p-6 md:p-8"
          onClick={() => {
            setViewingInvoice(null);
            setIsEditingInvoice(false);
            setEditingInvoiceData(null);
          }}
        >
          <div
            className="bg-white rounded-[6px] border border-[#BBBBBB] shadow-2xl w-full max-w-4xl h-[95vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-3 p-4 border-b border-[#BBBBBB]">
              {/* Row 1: Title and badges on the left, Close button on the right */}
              <div className="flex justify-between items-center w-full gap-3">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <h2
                    className="text-base sm:text-xl font-bold whitespace-nowrap"
                    style={{ color: roleSettings.pageTabColor }}
                  >
                    Invoice #
                    {viewingInvoice.invoice_number || viewingInvoice.id}
                  </h2>
                  {(() => {
                    const status = (
                      viewingInvoice.status || "unpaid"
                    ).toUpperCase();
                    let badgeBg = "#E06D5E";
                    let badgeText = "Unpaid";
                    if (status === "PAID") {
                      badgeBg = "#6BAE41";
                      badgeText = "Paid";
                    } else if (status === "ISSUED") {
                      badgeBg = "#4A90E2";
                      badgeText = "Issued";
                    } else if (status === "VOID") {
                      badgeBg = "#A0A0A0";
                      badgeText = "Void";
                    } else if (status.includes("PARTIAL")) {
                      badgeBg = "#DC9600";
                      badgeText = "Partial";
                    } else if (status === "REFUNDED") {
                      badgeBg = "#D0021B";
                      badgeText = "Refunded";
                    } else if (status.includes("REFUNDED")) {
                      badgeBg = "#D9534F";
                      badgeText = "Partially Refunded";
                    }

                    return (
                      <span
                        className="text-white px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase leading-none whitespace-nowrap"
                        style={{ backgroundColor: badgeBg }}
                      >
                        {badgeText}
                      </span>
                    );
                  })()}
                  {isRenewalInvoice(viewingInvoice) ? (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-purple-100 text-purple-700 uppercase border border-purple-200 whitespace-nowrap">
                      Hosting Renewal
                    </span>
                  ) : isMainInvoice(viewingInvoice) ? (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-emerald-100 text-emerald-800 uppercase border border-emerald-300 whitespace-nowrap">
                      Main Invoice
                    </span>
                  ) : isInvoiceLinkedToService(viewingInvoice) ? (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-blue-100 text-blue-700 uppercase border border-blue-200 whitespace-nowrap">
                      Service Invoice
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-amber-100 text-amber-800 uppercase border border-amber-300 whitespace-nowrap">
                      Orphan Invoice
                    </span>
                  )}
                  {(viewingInvoice.transferred_at ||
                    viewingInvoice.original_agent) && (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-indigo-100 text-indigo-800 uppercase border border-indigo-300 whitespace-nowrap">
                      Transferred
                      {viewingInvoice.original_agent
                        ? ` from ${
                            `${viewingInvoice.original_agent.first_name || ""} ${viewingInvoice.original_agent.last_name || ""}`.trim() ||
                            viewingInvoice.original_agent.email
                          }`
                        : ""}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    setViewingInvoice(null);
                    setIsEditingInvoice(false);
                    setEditingInvoiceData(null);
                  }}
                  className="h-8 w-8 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
                  title="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Row 2: Action buttons under title on the right side */}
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
                  ) && (
                    <div className="flex items-center gap-2">
                      {isEditingInvoice ? (
                        <>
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
                            onClick={handleSaveInvoice}
                            className="h-[30px] text-xs px-3 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-[6px] border-none shadow-sm transition-all flex items-center gap-1.5"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {isSavingInvoice ? "Saving..." : "Save Changes"}
                          </Button>
                        </>
                      ) : (
                        <>
                          {parseFloat(viewingInvoice.paid_amount || "0") <= 0 &&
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
                                className="h-[30px] text-xs px-3 font-medium border border-red-500 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm"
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
                            className="h-[30px] text-xs px-3 font-medium border border-blue-500 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit Invoice
                          </Button>
                          {canTransferInvoiceToPrimary(viewingInvoice) && (
                            <Button
                              variant="outline"
                              disabled={isTransferringInvoice}
                              onClick={() =>
                                setTransferModal({
                                  open: true,
                                  invoice: viewingInvoice,
                                })
                              }
                              className="h-[30px] text-xs px-3 font-medium border border-indigo-500 text-indigo-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm bg-white"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                              Transfer to Main Agent
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  )}

                {!isEditingInvoice &&
                  viewingInvoice.status?.toUpperCase() !== "PAID" &&
                  !isRefunded(viewingInvoice.status) &&
                  !isPartiallyRefunded(viewingInvoice.status) &&
                  selectedBilling && (
                    <div className="flex items-center gap-2">
                      {role === "admin" && (
                        <Button
                          onClick={() => {
                            setViewingInvoice(null);
                            handleOpenManualPayment(viewingInvoice);
                          }}
                          className="h-[30px] text-xs px-3 font-medium text-emerald-600 bg-white border border-emerald-500 rounded-[6px] cursor-pointer hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors shrink-0 shadow-sm"
                        >
                          Mark Paid
                        </Button>
                      )}

                      {(() => {
                        const mediaSet =
                          rowServiceMedia[selectedBilling.order_uuid];
                        const hasAnyMissingMedia =
                          userType === "agent" &&
                          mediaSet !== undefined &&
                          selectedBilling.services.some(
                            (svc) =>
                              !mediaSet.has(svc.service_id) &&
                              !mediaSet.has(String(svc.service_id)),
                          );
                        if (hasAnyMissingMedia) {
                          const missingServices =
                            selectedBilling.services.filter(
                              (svc) =>
                                !mediaSet.has(svc.service_id) &&
                                !mediaSet.has(String(svc.service_id)),
                            );
                          return (
                            <TooltipProvider delayDuration={0}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-block cursor-not-allowed">
                                    <Button
                                      disabled
                                      className="h-[30px] text-xs px-4 font-normal text-white opacity-50 cursor-not-allowed rounded-[6px]"
                                      style={{
                                        backgroundColor:
                                          roleSettings.pageTabColor,
                                      }}
                                    >
                                      Pay Now
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent
                                  side="left"
                                  align="center"
                                  className="max-w-xs bg-gray-900 text-white p-3 rounded-md shadow-2xl border border-gray-700 z-[99999] text-left font-sans leading-relaxed"
                                >
                                  <span className="font-semibold block mb-1 text-amber-400">
                                    ⚠ Payment Unavailable
                                  </span>
                                  {missingServices.length === 1 ? (
                                    <span>
                                      Media for{" "}
                                      {missingServices[0].service_name} has not
                                      been uploaded by the vendor yet. Payment
                                      will be available once the media is added.
                                    </span>
                                  ) : (
                                    <div>
                                      <span className="block mb-1">
                                        Media has not yet been uploaded for the
                                        following services:
                                      </span>
                                      <ul className="list-disc list-inside space-y-0.5 my-1 font-medium text-amber-200/90">
                                        {missingServices.map((s) => (
                                          <li key={s.service_id}>
                                            {s.service_name}
                                          </li>
                                        ))}
                                      </ul>
                                      <span className="block mt-1">
                                        Payment will be available once the
                                        required media has been added.
                                      </span>
                                    </div>
                                  )}
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          );
                        }
                        return (
                          <Button
                            onClick={() => {
                              setViewingInvoice(null);
                              handlePayInvoice(viewingInvoice, selectedBilling);
                            }}
                            className="h-[30px] text-xs px-4 font-normal text-white hover:brightness-110 rounded-[6px] cursor-pointer transition-all active:scale-[0.98]"
                            style={{
                              backgroundColor: roleSettings.pageTabColor,
                            }}
                          >
                            Pay Now
                          </Button>
                        );
                      })()}
                    </div>
                  )}
              </div>
            </div>
            <div className="overflow-y-auto p-4 flex-1">
              <InvoiceDocument
                invoice={viewingInvoice}
                editData={editingInvoiceData || viewingInvoice}
                isEditing={isEditingInvoice}
                updateItem={updateInvoiceItem}
                addItem={addInvoiceItem}
                removeItem={removeInvoiceItem}
                updateTaxRate={updateInvoiceTaxRate}
                setEditData={setEditingInvoiceData}
                roleSettings={roleSettings}
              />
            </div>
          </div>
        </div>
      )}

      <RefundModal
        isOpen={isRefundModalOpen}
        onClose={() => {
          setIsRefundModalOpen(false);
          setSelectedInvoice(null);
          setRefundDefaultAmount(undefined);
        }}
        invoice={selectedInvoice}
        defaultAmount={refundDefaultAmount}
        onSuccess={async (updatedInvoice?: any) => {
          const targetOrderUuid =
            selectedInvoice?.order?.uuid ||
            selectedInvoice?.order_uuid ||
            expandedRow ||
            selectedBilling?.order_uuid ||
            serviceInvoicePopup?.billing?.order_uuid ||
            selectedOrderUuid;

          // 1. Refresh rowInvoices and modal invoices for the affected order
          if (targetOrderUuid) {
            try {
              const res = await GetInvoicesByOrder(targetOrderUuid);
              const invoicesList = Array.isArray(res.data)
                ? res.data
                : [res.data].filter(Boolean);
              setRowInvoices((prev) => ({
                ...prev,
                [targetOrderUuid]: invoicesList,
              }));
              setInvoices(invoicesList);
            } catch (err) {
              console.error(
                "Failed to refresh order invoices after refund:",
                err,
              );
            }
          }

          // 2. If an expanded row is open, re-fetch its invoices to update service badges and action buttons
          if (expandedRow && expandedRow !== targetOrderUuid) {
            try {
              await fetchOrderInvoices(expandedRow);
            } catch (err) {
              console.error("Failed to refresh expanded row invoices:", err);
            }
          }

          // 3. Update serviceInvoicePopup if open
          if (serviceInvoicePopup && targetOrderUuid) {
            try {
              const res = await GetInvoicesByOrder(targetOrderUuid);
              const invoicesList = Array.isArray(res.data)
                ? res.data
                : [res.data].filter(Boolean);
              const bestTarget = getBestTargetInvoice(
                invoicesList,
                serviceInvoicePopup.serviceId,
                undefined,
                currentUser,
                userType,
              );
              if (bestTarget) {
                setServiceInvoicePopup((prev) =>
                  prev ? { ...prev, invoice: bestTarget } : null,
                );
              }
            } catch (err) {
              console.error(
                "Failed to refresh serviceInvoicePopup invoice:",
                err,
              );
            }
          }

          // 4. Update viewingInvoice if open
          if (viewingInvoice) {
            if (updatedInvoice && viewingInvoice.uuid === updatedInvoice.uuid) {
              setViewingInvoice(updatedInvoice);
            }
          }

          // 5. Reload overall billings table data
          await loadBillings();
        }}
      />

      {/* Invoice Popup from Invoice Button */}
      {serviceInvoicePopup && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 p-4 sm:p-6 md:p-8"
          onClick={() => {
            setServiceInvoicePopup(null);
            setIsEditingInvoice(false);
            setEditingInvoiceData(null);
          }}
        >
          <div
            className="bg-white rounded-[6px] border border-[#BBBBBB] shadow-xl w-full max-w-4xl h-[95vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-3 p-4 border-b border-[#BBBBBB]">
              {/* Row 1: Title and badges on the left, Close button on the right */}
              <div className="flex justify-between items-center w-full gap-3">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <h2
                    className="text-base sm:text-xl font-bold whitespace-nowrap"
                    style={{ color: roleSettings.pageTabColor }}
                  >
                    Invoice #
                    {serviceInvoicePopup.invoice.invoice_number ||
                      serviceInvoicePopup.invoice.id}
                  </h2>
                  {(() => {
                    const status = (
                      serviceInvoicePopup.invoice.status || "unpaid"
                    ).toUpperCase();
                    let badgeBg = "#E06D5E";
                    let badgeText = "Unpaid";
                    if (status === "PAID") {
                      badgeBg = "#6BAE41";
                      badgeText = "Paid";
                    } else if (status === "ISSUED") {
                      badgeBg = "#4A90E2";
                      badgeText = "Issued";
                    } else if (status === "VOID") {
                      badgeBg = "#A0A0A0";
                      badgeText = "Void";
                    } else if (status.includes("PARTIAL")) {
                      badgeBg = "#DC9600";
                      badgeText = "Partial";
                    } else if (status === "REFUNDED") {
                      badgeBg = "#D0021B";
                      badgeText = "Refunded";
                    } else if (status.includes("REFUNDED")) {
                      badgeBg = "#D9534F";
                      badgeText = "Partially Refunded";
                    }

                    return (
                      <span
                        className="text-white px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase leading-none whitespace-nowrap"
                        style={{ backgroundColor: badgeBg }}
                      >
                        {badgeText}
                      </span>
                    );
                  })()}
                  {isRenewalInvoice(serviceInvoicePopup.invoice) ? (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-purple-100 text-purple-700 uppercase border border-purple-200 whitespace-nowrap">
                      Hosting Renewal
                    </span>
                  ) : isMainInvoice(serviceInvoicePopup.invoice) ? (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-emerald-100 text-emerald-800 uppercase border border-emerald-300 whitespace-nowrap">
                      Main Invoice
                    </span>
                  ) : isInvoiceLinkedToService(serviceInvoicePopup.invoice) ? (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-blue-100 text-blue-700 uppercase border border-blue-200 whitespace-nowrap">
                      Service Invoice
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-amber-100 text-amber-800 uppercase border border-amber-300 whitespace-nowrap">
                      Orphan Invoice
                    </span>
                  )}
                  {(serviceInvoicePopup.invoice.transferred_at ||
                    serviceInvoicePopup.invoice.original_agent) && (
                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-indigo-100 text-indigo-800 uppercase border border-indigo-300 whitespace-nowrap">
                      Transferred
                      {serviceInvoicePopup.invoice.original_agent
                        ? ` from ${
                            `${serviceInvoicePopup.invoice.original_agent.first_name || ""} ${serviceInvoicePopup.invoice.original_agent.last_name || ""}`.trim() ||
                            serviceInvoicePopup.invoice.original_agent.email
                          }`
                        : ""}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    setServiceInvoicePopup(null);
                    setIsEditingInvoice(false);
                    setEditingInvoiceData(null);
                  }}
                  className="h-8 w-8 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
                  title="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Row 2: Action buttons under title on the right side */}
              <div className="flex items-center justify-end gap-2 w-full flex-wrap">
                {!isEditingInvoice && (
                  <Button
                    variant="outline"
                    disabled={
                      downloadingInvoiceUuid ===
                      serviceInvoicePopup.invoice.uuid
                    }
                    onClick={() =>
                      handleDownloadInvoice(serviceInvoicePopup.invoice)
                    }
                    className="h-[30px] text-xs px-3 font-medium border border-gray-300 text-gray-700 hover:bg-gray-100 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm bg-white"
                  >
                    {downloadingInvoiceUuid ===
                    serviceInvoicePopup.invoice.uuid ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Download PDF
                  </Button>
                )}
                {isAdmin &&
                  !["paid", "void", "refunded"].includes(
                    (serviceInvoicePopup.invoice.status || "").toLowerCase(),
                  ) && (
                    <div className="flex items-center gap-2">
                      {isEditingInvoice ? (
                        <>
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
                            onClick={handleSaveInvoice}
                            className="h-[30px] text-xs px-3 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-[6px] border-none shadow-sm transition-all flex items-center gap-1.5"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {isSavingInvoice ? "Saving..." : "Save Changes"}
                          </Button>
                        </>
                      ) : (
                        <>
                          {parseFloat(
                            serviceInvoicePopup.invoice.paid_amount || "0",
                          ) <= 0 &&
                            ![
                              "paid",
                              "partially_paid",
                              "partial_paid",
                            ].includes(
                              (
                                serviceInvoicePopup.invoice.status || ""
                              ).toLowerCase(),
                            ) && (
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setDeleteInvoiceModal({
                                    open: true,
                                    invoice: serviceInvoicePopup.invoice,
                                  });
                                }}
                                className="h-[30px] text-xs px-3 font-medium border border-red-500 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm"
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
                                JSON.parse(
                                  JSON.stringify(serviceInvoicePopup.invoice),
                                ),
                              );
                            }}
                            className="h-[30px] text-xs px-3 font-medium border border-blue-500 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit Invoice
                          </Button>
                          {canTransferInvoiceToPrimary(
                            serviceInvoicePopup.invoice,
                          ) && (
                            <Button
                              variant="outline"
                              disabled={isTransferringInvoice}
                              onClick={() =>
                                setTransferModal({
                                  open: true,
                                  invoice: serviceInvoicePopup.invoice,
                                })
                              }
                              className="h-[30px] text-xs px-3 font-medium border border-indigo-500 text-indigo-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 rounded-[6px] transition-colors flex items-center gap-1.5 shadow-sm bg-white"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                              Transfer to Main Agent
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  )}

                {!isEditingInvoice &&
                  !serviceInvoicePopup.invoice.blocked_by_cancellation &&
                  ![
                    "PAID",
                    "VOID",
                    "CANCELLED",
                    "CANCELED",
                    "REFUNDED",
                    "PARTIALLY_REFUNDED",
                  ].includes(
                    serviceInvoicePopup.invoice.status?.toUpperCase() || "",
                  ) && (
                    <div className="flex items-center gap-2">
                      {role === "admin" && (
                        <Button
                          onClick={() => {
                            setServiceInvoicePopup(null);
                            handleOpenManualPayment(
                              serviceInvoicePopup.invoice,
                            );
                          }}
                          disabled={actionLoading !== null}
                          className="h-[30px] text-xs px-3 font-medium text-emerald-600 bg-white border border-emerald-500 rounded-[6px] cursor-pointer hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-all active:scale-[0.98] shrink-0 shadow-sm"
                        >
                          Mark Paid
                        </Button>
                      )}

                      {(() => {
                        const mediaSet =
                          rowServiceMedia[
                            serviceInvoicePopup.billing.order_uuid
                          ];
                        let targetServices =
                          serviceInvoicePopup.billing.services;

                        if (serviceInvoicePopup.serviceId) {
                          const matchedSvc =
                            serviceInvoicePopup.billing.services.find(
                              (s) =>
                                s.order_service_uuid ===
                                  serviceInvoicePopup.serviceId ||
                                s.uuid === serviceInvoicePopup.serviceId,
                            );
                          if (matchedSvc) targetServices = [matchedSvc];
                        } else if (
                          serviceInvoicePopup.invoice?.items &&
                          serviceInvoicePopup.invoice.items.length > 0
                        ) {
                          const itemSvcIds = new Set<string | number>();
                          serviceInvoicePopup.invoice.items.forEach(
                            (item: any) => {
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
                            },
                          );
                          if (itemSvcIds.size > 0) {
                            const matched =
                              serviceInvoicePopup.billing.services.filter(
                                (s) =>
                                  itemSvcIds.has(s.service_id) ||
                                  itemSvcIds.has(String(s.service_id)),
                              );
                            if (matched.length > 0) targetServices = matched;
                          }
                        }

                        const missingServices = targetServices.filter(
                          (svc) =>
                            !mediaSet?.has(svc.service_id) &&
                            !mediaSet?.has(String(svc.service_id)),
                        );

                        const hasAnyMissingMedia =
                          userType === "agent" &&
                          mediaSet !== undefined &&
                          missingServices.length > 0;

                        if (hasAnyMissingMedia) {
                          const targetService =
                            targetServices.length === 1
                              ? targetServices[0]
                              : null;
                          return (
                            <TooltipProvider delayDuration={0}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-block cursor-not-allowed">
                                    <Button
                                      disabled
                                      className="h-[30px] text-xs px-4 font-normal text-white opacity-50 cursor-not-allowed rounded-[6px]"
                                      style={{
                                        backgroundColor:
                                          roleSettings.pageTabColor,
                                      }}
                                    >
                                      Pay Now
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent
                                  side="left"
                                  align="center"
                                  className="max-w-xs bg-gray-900 text-white p-3 rounded-md shadow-2xl border border-gray-700 z-[99999] text-left font-sans leading-relaxed"
                                >
                                  <span className="font-semibold block mb-1 text-amber-400">
                                    ⚠ Payment Unavailable
                                  </span>
                                  {targetService ||
                                  missingServices.length === 1 ? (
                                    <span>
                                      Media for{" "}
                                      {targetService?.service_name ||
                                        missingServices[0]?.service_name}{" "}
                                      has not been uploaded by the vendor yet.
                                      Payment will be available once the media
                                      is added.
                                    </span>
                                  ) : (
                                    <div>
                                      <span className="block mb-1">
                                        Media has not yet been uploaded for the
                                        following services:
                                      </span>
                                      <ul className="list-disc list-inside space-y-0.5 my-1 font-medium text-amber-200/90">
                                        {missingServices.map((s) => (
                                          <li key={s.service_id}>
                                            {s.service_name}
                                          </li>
                                        ))}
                                      </ul>
                                      <span className="block mt-1">
                                        Payment will be available once the
                                        required media has been added.
                                      </span>
                                    </div>
                                  )}
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          );
                        }
                        return (
                          <Button
                            onClick={async () => {
                              try {
                                setActionLoading({
                                  id:
                                    serviceInvoicePopup.serviceId ||
                                    serviceInvoicePopup.billing.order_id,
                                  action: "pay",
                                });
                                await handlePayInvoice(
                                  serviceInvoicePopup.invoice,
                                  serviceInvoicePopup.billing,
                                  undefined,
                                  serviceInvoicePopup.serviceId,
                                );
                              } finally {
                                setActionLoading(null);
                              }
                            }}
                            disabled={actionLoading !== null}
                            className="h-[30px] text-xs px-4 font-normal text-white hover:brightness-110 rounded-[6px] cursor-pointer transition-all active:scale-[0.98]"
                            style={{
                              backgroundColor: roleSettings.pageTabColor,
                            }}
                          >
                            {actionLoading?.id ===
                              (serviceInvoicePopup.serviceId ||
                                serviceInvoicePopup.billing.order_id) &&
                            actionLoading?.action === "pay" ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                                Processing...
                              </>
                            ) : (
                              "Pay Now"
                            )}
                          </Button>
                        );
                      })()}
                    </div>
                  )}
              </div>
            </div>
            <div className="overflow-y-auto p-4 flex-1">
              <InvoiceDocument
                invoice={serviceInvoicePopup.invoice}
                editData={editingInvoiceData || serviceInvoicePopup.invoice}
                isEditing={isEditingInvoice}
                updateItem={updateInvoiceItem}
                addItem={addInvoiceItem}
                removeItem={removeInvoiceItem}
                updateTaxRate={updateInvoiceTaxRate}
                setEditData={setEditingInvoiceData}
                roleSettings={roleSettings}
              />
            </div>
          </div>
        </div>
      )}

      {/* Manual Payment Dialog */}
      <Dialog open={manualPaymentOpen} onOpenChange={setManualPaymentOpen}>
        <DialogContent className="max-w-md w-[95vw] rounded-[6px] p-0 font-alexandria overflow-hidden border border-[#BBBBBB] bg-white [&>button]:hidden">
          <DialogHeader className="p-6 border-b border-[#BBBBBB] bg-white">
            <DialogTitle
              className="flex items-center justify-between text-lg font-bold tracking-tight uppercase"
              style={{ color: roleSettings.pageTabColor }}
            >
              <span>Record Manual Payment</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 hover:bg-gray-100 rounded-full animate-none"
                onClick={() => setManualPaymentOpen(false)}
              >
                <X className="h-5 w-5 text-gray-500" />
              </Button>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmitManualPayment} className="p-6 space-y-4">
            {manualPaymentInvoice &&
              (() => {
                const totalVal = parseFloat(
                  manualPaymentInvoice.total ||
                    manualPaymentInvoice.total_amount ||
                    "0",
                );
                const paidVal = parseFloat(
                  manualPaymentInvoice.paid_amount ||
                    manualPaymentInvoice.total_paid ||
                    "0",
                );
                const remaining = Math.max(0, totalVal - paidVal);
                return (
                  <div className="bg-gray-50 p-4 rounded-[6px] border border-[#E4E4E4] text-sm space-y-1">
                    <p className="font-semibold text-gray-700">
                      Invoice: #
                      {manualPaymentInvoice.invoice_number ||
                        manualPaymentInvoice.id}
                    </p>
                    <p className="text-gray-500">
                      Total Amount: ${totalVal.toFixed(2)}
                    </p>
                    <p className="text-gray-500">
                      Already Paid: ${paidVal.toFixed(2)}
                    </p>
                    <p className="font-semibold text-red-600">
                      Balance Due: ${remaining.toFixed(2)}
                    </p>
                  </div>
                );
              })()}

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700 block">
                Payment Amount ($ CAD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={manualPaymentAmount}
                onChange={(e) => setManualPaymentAmount(e.target.value)}
                className="w-full px-[14px] h-[40px] py-[10px] bg-white border border-[#BBBBBB] rounded-[6px] focus:outline-none focus:ring-2 transition-all text-sm"
                style={
                  {
                    "--tw-ring-color": roleSettings.activeColor,
                  } as React.CSSProperties
                }
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700 block">
                Payment Method
              </label>
              <Select
                value={manualPaymentMethod}
                onValueChange={setManualPaymentMethod}
              >
                <SelectTrigger className="w-full border-[#BBBBBB] h-[40px] bg-white">
                  <SelectValue placeholder="Select payment method" />
                </SelectTrigger>
                <SelectContent className="bg-white border border-[#BBBBBB]">
                  <SelectItem value="E-Transfer">E-Transfer</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Credit Card">
                    Credit Card (Manual)
                  </SelectItem>
                  <SelectItem value="Other">Other / Manual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700 block">
                Reference Notes
              </label>
              <textarea
                placeholder="Enter transaction reference, e-transfer details, cheque numbers, dates..."
                value={manualPaymentNotes}
                onChange={(e) => setManualPaymentNotes(e.target.value)}
                rows={3}
                className="w-full px-[14px] py-[10px] bg-white border border-[#BBBBBB] rounded-[6px] focus:outline-none focus:ring-2 transition-all text-sm resize-none"
                style={
                  {
                    "--tw-ring-color": roleSettings.activeColor,
                  } as React.CSSProperties
                }
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[#BBBBBB]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualPaymentOpen(false)}
                className="h-[38px] px-4 border border-[#BBBBBB] rounded-[6px]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingManualPayment}
                className="h-[38px] px-6 text-white rounded-[6px] font-medium transition-all hover:brightness-110 active:scale-[0.98]"
                style={{ backgroundColor: roleSettings.pageTabColor }}
              >
                {submittingManualPayment ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving...
                  </>
                ) : (
                  "Record Payment"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <PendingCancellationFeeModal
        open={Boolean(pendingFeeModal)}
        onOpenChange={(open) => !open && setPendingFeeModal(null)}
        pendingFees={pendingFeeModal?.pendingFees || []}
        message={pendingFeeModal?.message}
        fallbackAgentUuid={pendingFeeModal?.agentUuid}
        onViewInvoice={async (fee) => {
          try {
            const res = await GetInvoice(fee.uuid);
            const inv = res?.data || res;
            if (inv && (inv.uuid || inv.id)) {
              setPendingFeeModal(null);
              setViewingInvoice(inv);
            } else {
              toast.error("Could not load fee invoice.");
            }
          } catch (e) {
            console.error("Failed to load fee invoice:", e);
            toast.error("Failed to load fee invoice.");
          }
        }}
      />

      <SelectMediaRequiredModal
        open={Boolean(selectMediaModalTarget)}
        onOpenChange={(open) => !open && setSelectMediaModalTarget(null)}
        serviceName={selectMediaModalTarget?.serviceName}
        actionLabel="Start Selecting"
        onStartSelecting={() => {
          if (selectMediaModalTarget) {
            router.push(
              `/dashboard/file-manager/${selectMediaModalTarget.orderUuid}${
                selectMediaModalTarget.serviceId
                  ? `?serviceId=${encodeURIComponent(selectMediaModalTarget.serviceId)}`
                  : ""
              }`,
            );
          }
          setSelectMediaModalTarget(null);
        }}
      />

      <Dialog
        open={transferModal.open}
        onOpenChange={(open) => {
          if (!isTransferringInvoice) {
            setTransferModal({
              open,
              invoice: open ? transferModal.invoice : null,
            });
            if (!open) setTransferReason("");
          }
        }}
      >
        <DialogContent className="max-w-md font-alexandria">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
              Transfer to Main Agent
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-gray-700">
            <p>
              This will transfer this co-agent&apos;s unpaid invoice(s) to the
              main agent. Any already-paid co-agent services stay with the
              co-agent.
            </p>
            <p className="text-xs text-gray-500">
              If the main agent has not paid yet, unpaid shares are merged into
              the main agent&apos;s invoice so only one invoice syncs to
              QuickBooks (with an audit note kept for history). If the main
              agent has already paid, the unpaid share stays as a separate
              Transferred invoice.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700">
                Reason (optional)
              </label>
              <textarea
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                rows={3}
                placeholder="e.g., Co-agent did not pay; main agent taking over responsibility."
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isTransferringInvoice}
              onClick={() => {
                setTransferModal({ open: false, invoice: null });
                setTransferReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isTransferringInvoice}
              onClick={handleConfirmTransferToPrimary}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {isTransferringInvoice && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Confirm Transfer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Page;

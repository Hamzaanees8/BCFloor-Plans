"use client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Copy, File, Loader2, RotateCcw, Edit2, Save, X, Trash2, Ban, ChevronDown } from "lucide-react";
import { isPastBooking } from "@/lib/bookingUtils";
//import Link from 'next/link';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Info } from "lucide-react";
import { EditOrderStatus, GetOneOrder, CancelOrder, PreviewCancelOrder, PreviewCancelService, CancelService } from "../orders";
import { GetServices } from "../../services/services";
import { Services } from "../../services/page";
import { useParams, useRouter } from "next/navigation";
import { Order, OrderService } from "../page";
import { Country } from "country-state-city";
import { useAppContext } from "@/app/context/AppContext";
import { useOrderContext } from "../context/OrderContext";
import VendorOrderEdit from "../components/VendorOrderEdit";
import AddServiceDialog from "../components/AddServiceDialog";
import CancelOrderDialog, { CancelPreviewData } from "../components/CancelOrderDialog";
import OrderNotesDialog from "../components/OrderNotesDialog";
import RemoveServiceModal from "../components/RemoveServiceModal";
import DeleteInvoiceModal from "../../invoice/components/DeleteInvoiceModal";
import { Agent } from "@/lib/types";
import { GetAgents } from "../../calendar/calendar";
import { toast } from "sonner";
import { VendorPortfolioImage } from "../../vendors/create/page";
import { useEffect, useState } from "react";
import { createPayment, GetFilesData } from "../../file-manager/file-manager";
import { FilesData } from "../../file-manager/FileManagerContext";
import Link from "next/link";
import { resolveServicePrice } from "@/lib/pricingUtils";
// import OrderDetailView from "../../calendar/components/OrderDetailView";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import { GetInvoicesByOrder, PayInvoiceWithStripe, UpdateInvoice } from "../../invoice/invoice_api";
import { isAppointmentFeeInvoice, isVoidOrCancelled } from "../../billing/billing";
import { isRenewalInvoice } from "../../invoice/invoice_utils";
import InvoiceDocument from "../../invoice/components/InvoiceDocument";
import RefundModal from "../../invoice/components/RefundModal";
import ReleaseMediaConfirmDialog from "../components/ReleaseMediaConfirmDialog";
import RevokeMediaReleaseConfirmDialog from "../components/RevokeMediaReleaseConfirmDialog";
import MediaReleaseNoticeModal from "../../file-manager/components/MediaReleaseNoticeModal";
import { isUserCoAgent } from "@/lib/permissions";
import { useOrganization } from "@/app/context/OrganizationContext";
import { getTourDomainUrl } from "@/lib/config/domains";
import { slugify } from "@/lib/utils";
export interface VendorAddress {
  type: "company" | "billing" | string;
  address_line_1: string;
  address_line_2?: string | null;
  city: string;
  province: string;
  country: string;
}

export interface VendorData {
  uuid: string;
  first_name: string;
  last_name: string;
  email: string;
  work_hours: {
    start_time?: string;
    end_time?: string;
    break_start: string;
    break_end: string;
    timezone?: string;
    work_days?: {
      day: string;
      start_time: string;
      end_time: string;
      is_off: string | number | boolean;
      is_twilight: string | number | boolean;
    }[];
  };
  addresses?: VendorAddress[];
  vendor_services: {
    uuid?: string;
    service_id?: number | string;
    service?: { id?: number | string; uuid: string; name?: string };
    options?: {
      uuid?: string;
      option_id?: number | string;
      option_uuid?: string;
      vendor_adjustment_time?: number | string | null;
      adjustment_time?: number | string | null;
      product_option?: { id?: number | string; uuid?: string; title?: string } | null;
      productOption?: { id?: number | string; uuid?: string; title?: string } | null;
    }[];
  }[];
  coordinates: string[];
  company: { vendor_id: string };
  portfolio_images?: VendorPortfolioImage[];
  settings?: {
    enable_service_area?: number | boolean;
    force_service_area: number | boolean;
    next_booking_slot_only?: number | boolean | string;
  };
  additional_breaks?: {
    id?: number;
    uuid?: string;
    vendor_id?: number;
    title: string;
    date: string;
    start_time: string;
    end_time: string;
    address?: string;
    start_date?: string;
    end_date?: string;
  }[];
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
export interface OrderData {
  uuid: string;
  agent: {
    first_name: string;
    last_name: string;
    company_name: string;
    email: string;
    uuid: string;
  };
  vendor: {
    first_name: string;
    last_name: string;
    email: string;
    uuid: string;
    company_name: string;
  };
}

function Page() {
  const { organization } = useOrganization();
  const orgName = organization?.slug?.toUpperCase() || "Tojuco Solutions";
  const [orderData, setOrderData] = useState<Order | null>(null);
  const [order_status, setOrder_status] = useState("");
  const [property_website, setProperty_website] = useState("");
  const [mls_property, setMls_property] = useState("");
  const [country, setCountry] = useState("");
  const [countries, setCountries] = useState<
    { name: string; isoCode: string }[]
  >([]);
  const [selectedVendors, setselectedVendors] = useState("");
  const [openEditPopup, setOpenEditPopup] = useState<boolean>(false);
  const [openAddServiceDialog, setOpenAddServiceDialog] = useState<boolean>(false);
  const [openNotesPopup, setOpenNotesPopup] = useState<boolean>(false);
  const { userType } = useAppContext();
  const { setIsSubmitted } = useOrderContext();
  const { appliedSettings } = useWhiteLabel();
  const API_URL = process.env.NEXT_PUBLIC_FILES_API_URL;
  const role = (userType as string)?.toLowerCase() || "admin";
  const roleSettings =
    appliedSettings[role as keyof typeof appliedSettings] ||
    appliedSettings["admin"];
  const headerBg = `color-mix(in srgb, ${roleSettings.pageBg} 90%, black)`;
  const fieldBg = `color-mix(in srgb, ${roleSettings.pageBg} 95%, black)`;

  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [tooltipLocked, setTooltipLocked] = useState(false);

  useEffect(() => {
    if (!tooltipLocked) return;
    const handleOutsideClick = () => {
      setTooltipLocked(false);
      setTooltipOpen(false);
    };
    document.addEventListener("click", handleOutsideClick);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
    };
  }, [tooltipLocked]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [agentData, setAgentData] = useState<Agent[]>([]);
  const [isChecked, setIsChecked] = useState(true);
  const [releaseMediaBeforePayment, setReleaseMediaBeforePayment] = useState(false);
  const [showReleaseMediaConfirm, setShowReleaseMediaConfirm] = useState(false);
  const [showRevokeMediaConfirm, setShowRevokeMediaConfirm] = useState(false);
  const [showReleaseSuccessModal, setShowReleaseSuccessModal] = useState(false);
  const [isReleaseMediaLoading, setIsReleaseMediaLoading] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPaymentLoading, setIsPaymentLoading] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isCancelLoading, setIsCancelLoading] = useState(false);
  const [cancelPreviewData, setCancelPreviewData] = useState<CancelPreviewData | null>(null);

  const [showCancelServiceDialog, setShowCancelServiceDialog] = useState(false);
  const [isCancelServiceLoading, setIsCancelServiceLoading] = useState(false);
  const [cancelServicePreviewData, setCancelServicePreviewData] = useState<CancelPreviewData | null>(null);
  const [cancelTargetService, setCancelTargetService] = useState<{uuid: string, name: string} | null>(null);
  const [removeServiceModal, setRemoveServiceModal] = useState<{ open: boolean; service: any }>({ open: false, service: null });
  const [deleteInvoiceModal, setDeleteInvoiceModal] = useState<{ open: boolean; invoice: any }>({ open: false, invoice: null });



  const [services, setServices] = useState<Services[]>([]);
  const [filesData, setFilesData] = useState<FilesData | null>(null);

  const [invoices, setInvoices] = useState<any[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [showInvoicesModal, setShowInvoicesModal] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<any | null>(null);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [invoiceFilter, setInvoiceFilter] = useState<"all" | "primary" | "co-agent">("all");
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isEditingInvoice, setIsEditingInvoice] = useState(false);
  const [editingInvoiceData, setEditingInvoiceData] = useState<any | null>(null);
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);

  const refreshOrders = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      const data = await GetOneOrder(token, orderId);
      setOrderData(data.data);
      setCountry(data.data.property?.country || "CA");
      setOrder_status(data.data.order_status);
      setProperty_website(data.data.property.property_website);
      setMls_property(data.data.property.mls_number);
      setselectedVendors(data.data.vendor?.uuid || data.data.slots?.[0]?.vendor?.uuid || "");
      setIsChecked(data.data.lock_materials ?? true);
      setReleaseMediaBeforePayment(data.data.release_media_before_payment ?? false);
    } catch (err) {
      console.log("Error refreshing order:", err);
    }
  };

  const getServiceDetailLabel = (sel: OrderService): string | null => {
    const anySel = sel as any;
    const catalogService = services?.find((s) => s.uuid === sel.service?.uuid);
    const serviceName = (catalogService?.name || sel.service?.name || sel.optionName || "").toLowerCase();
    const isPrintService =
      serviceName.includes("feature sheet") ||
      serviceName.includes("flyer") ||
      serviceName.includes("tabloid") ||
      serviceName.includes("print");

    // 1. Active print request copies (most authoritative for feature sheets)
    const printRequests =
      anySel?.feature_sheet?.print_requests ||
      anySel?.featureSheet?.print_requests ||
      [];
    if (Array.isArray(printRequests) && printRequests.length > 0) {
      const activePr = [...printRequests]
        .reverse()
        .find((pr: any) => String(pr?.status || "").toLowerCase() !== "cancelled");
      if (activePr && Number(activePr.copies) > 0) {
        return `${Number(activePr.copies)} Copies`;
      }
    }

    // 2. Explicit custom quantity or custom sqft
    const customStr = String(sel.custom || "").trim();
    const customQtyMatch = customStr.match(/^\s*(\d+)\s*(?:units?|copies|pcs?)?\s*$/i);
    if (customQtyMatch) {
      const qty = parseInt(customQtyMatch[1], 10);
      if (qty > 0) {
        return isPrintService ? `${qty} Copies` : customStr;
      }
    }

    // 3. Amount-matched catalog option if booked/invoice price differs from booked option's catalog amount
    const bookedAmount = getOriginalPrice(sel) || parseFloat(String(sel.amount ?? "0")) || 0;
    const productOptions: any[] = catalogService?.product_options || [];
    const bookedCatalogOption = productOptions.find(
      (opt: any) =>
        (sel.option?.uuid && opt.uuid === sel.option.uuid) ||
        (sel.option_id && String(opt.id) === String(sel.option_id)),
    );
    const bookedCatalogAmount = bookedCatalogOption
      ? parseFloat(String(bookedCatalogOption.amount ?? "0")) || 0
      : 0;
    const amountMatchedOption =
      bookedAmount > 0 &&
      bookedCatalogOption &&
      Math.abs(bookedCatalogAmount - bookedAmount) > 0.01
        ? productOptions.find(
            (opt: any) =>
              Math.abs((parseFloat(String(opt.amount ?? "0")) || 0) - bookedAmount) <= 0.01,
          )
        : undefined;

    const effectiveOption = amountMatchedOption || sel.option;
    const optionTitle = (effectiveOption?.title || sel.optionName || "").trim();
    const sqFt = Number(orderData?.property?.square_footage || 0);

    // 4. Per-sqft rate option: show option title + property square footage
    const isSqFtRateOption =
      effectiveOption &&
      (!effectiveOption.sq_ft_range || String(effectiveOption.sq_ft_range).trim() === "") &&
      effectiveOption.sq_ft_rate &&
      parseFloat(String(effectiveOption.sq_ft_rate)) > 0;

    if (optionTitle) {
      if (isSqFtRateOption && sqFt > 0 && !/sq\s*ft|sqft/i.test(optionTitle)) {
        return `${optionTitle} (${sqFt.toLocaleString()} sq ft)`;
      }
      if (
        effectiveOption?.quantity &&
        effectiveOption.quantity > 1 &&
        !/\d+/.test(optionTitle)
      ) {
        return `${optionTitle} (${effectiveOption.quantity})`;
      }
      return optionTitle;
    }

    if (effectiveOption?.quantity && effectiveOption.quantity > 0) {
      return isPrintService
        ? `${effectiveOption.quantity} Copies`
        : `Qty: ${effectiveOption.quantity}`;
    }

    if (customStr) {
      return customStr;
    }

    return null;
  };

  const getInvoiceServiceItemPrice = (sel: OrderService): number | null => {
    if (!Array.isArray(invoices) || invoices.length === 0) return null;
    const activeInvoices = invoices.filter(
      (inv: any) => !isVoidOrCancelled(inv?.status) && !isRenewalInvoice(inv),
    );
    if (activeInvoices.length === 0) return null;

    const svcName = (sel.service?.name || sel.optionName || "").toLowerCase().trim();
    const isDiscountLine = (it: any) =>
      parseFloat(String(it?.amount ?? "0")) < 0 ||
      Boolean(it?.meta?.type && String(it.meta.type).includes("discount")) ||
      (it?.description || "").toLowerCase().includes("discount");

    const matchesService = (it: any) => {
      if (isDiscountLine(it)) return false;
      const itemOsUuid = it.order_service?.uuid || it.orderService?.uuid || it.order_service_uuid;
      const itemOsId = it.order_service_id || it.order_service?.id || it.orderService?.id;
      const itemSvcId = it.order_service?.service_id || it.orderService?.service_id || it.service_id;
      if (sel.uuid && itemOsUuid && itemOsUuid === sel.uuid) return true;
      if (sel.id && itemOsId != null && String(itemOsId) === String(sel.id)) return true;
      if (sel.service?.id && itemSvcId != null && String(itemSvcId) === String(sel.service.id)) return true;
      if (svcName && it.description && it.description.toLowerCase().trim() === svcName) return true;
      return false;
    };

    const matchingInvs = activeInvoices.filter(
      (inv: any) => Array.isArray(inv?.items) && inv.items.some(matchesService),
    );
    if (matchingInvs.length === 0) return null;

    // Group by agent so split invoices sum to 100% without double-counting consolidated + single-service invoices
    const agentMap = new Map<string, any[]>();
    matchingInvs.forEach((inv: any) => {
      const key =
        inv.agent?.uuid || inv.agent_uuid
          ? `uuid:${inv.agent?.uuid || inv.agent_uuid}`
          : inv.agent?.email || inv.email
            ? `email:${(inv.agent?.email || inv.email).toLowerCase()}`
            : inv.agent_type
              ? `type:${inv.agent_type}`
              : `inv:${inv.id || inv.uuid}`;
      if (!agentMap.has(key)) agentMap.set(key, []);
      agentMap.get(key)!.push(inv);
    });

    let total = 0;
    let found = false;
    agentMap.forEach((agentInvs) => {
      const singleSvc = agentInvs.find(
        (inv: any) =>
          !inv.notes?.toLowerCase().includes("consolidated") ||
          inv.items?.filter((it: any) => !isDiscountLine(it)).length === 1,
      );
      const chosen = singleSvc || agentInvs[0];
      const matchedItems = (chosen?.items || []).filter(matchesService);
      if (matchedItems.length > 0) {
        const amt = matchedItems.reduce((sum: number, it: any) => {
          const val = parseFloat(String(it.amount ?? "")) ||
            (parseFloat(String(it.quantity ?? 1)) || 1) * (parseFloat(String(it.unit_price ?? 0)) || 0);
          return sum + val;
        }, 0);
        if (amt > 0) {
          total += amt;
          found = true;
        }
      }
    });

    return found ? total : null;
  };

  const getOriginalPrice = (sel: OrderService) => {
    const invoicePrice = getInvoiceServiceItemPrice(sel);
    if (invoicePrice !== null && invoicePrice > 0) {
      return invoicePrice;
    }

    const squareFootage = Number(orderData?.property?.square_footage || 0);
    const catalogService = services?.find((s) => s.uuid === sel.service?.uuid);

    return resolveServicePrice({
      orderService: sel,
      catalogService,
      squareFootage,
      invoices: [],
    });
  };

  const getDiscountedPrice = (sel: OrderService) => {
    const squareFootage = Number(orderData?.property?.square_footage || 0);
    const catalogService = services?.find((s) => s.uuid === sel.service?.uuid);

    return resolveServicePrice({
      orderService: sel,
      catalogService,
      squareFootage,
      invoices,
      packageData:
        (orderData as any)?.package ||
        (orderData as any)?.meta?.applied_package,
    });
  };


  const router = useRouter();
  const params = useParams();
  const orderId = params?.id as string;

  useEffect(() => {
    setCountries(Country.getAllCountries());
  }, []);

  useEffect(() => {
    if (orderData) {
      setselectedVendors(orderData?.vendor?.uuid || orderData?.slots?.[0]?.vendor?.uuid || "");
    }
  }, [orderData]);
  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      console.log("Token not found.");
      return;
    }

    GetAgents()
      .then((data) => {
        const allAgents = Array.isArray(data.data) ? data.data : [];
        const filteredAgents = allAgents.filter(
          (agent: Agent) => agent.status === true,
        );
        setAgentData(filteredAgents);
      })
      .catch((err) => console.log("Error fetching data:", err.message));
  }, []);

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
  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      console.log("Token not found.");
      return;
    }

    GetOneOrder(token, orderId)
      .then((data) => {
        setOrderData(data.data);
        setCountry(data.data.property?.country || "CA");
        setOrder_status(data.data.order_status);
        setProperty_website(data.data.property.property_website);
        setMls_property(data.data.property.mls_number);
        setselectedVendors(data.data.vendor?.uuid || data.data.slots?.[0]?.vendor?.uuid || "");
        setIsChecked(data.data.lock_materials ?? true);
        setReleaseMediaBeforePayment(data.data.release_media_before_payment ?? false);
      })
      .catch((err) => console.log(err.message));
  }, [orderId]);
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    GetServices(token)
      .then((res) => setServices(Array.isArray(res.data) ? res.data : []))
      .catch(console.log);

    GetFilesData(token, orderId)
      .then((data) => {
        if (data && data.data && data.data[0]) {
          setFilesData(data.data[0]);
        }
      })
      .catch((err) => console.log("Error fetching files data:", err));
  }, [orderId]);

  const [transferSummary, setTransferSummary] = useState<{
    has_transferred: boolean;
    all_transferred: boolean;
    owned_order_service_ids: number[];
    owned_service_ids: number[];
  } | null>(null);

  const fetchInvoices = () => {
    if (!orderData?.uuid || userType === "vendor") return;
    setInvoicesLoading(true);
    GetInvoicesByOrder(orderData.uuid)
      .then((res) => {
        const invs = Array.isArray(res.data) ? res.data : [];
        setInvoices(invs);
        setTransferSummary(res?.transfer_summary || null);
        if (viewingInvoice) {
          const updated = invs.find((i: any) => i.uuid === viewingInvoice.uuid || i.id === viewingInvoice.id);
          if (updated) setViewingInvoice(updated);
        }
      })
      .catch(() => console.log("Failed to load invoices"))
      .finally(() => setInvoicesLoading(false));
  };

  useEffect(() => {
    fetchInvoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderData?.uuid, userType]);

  const updateInvoiceItem = (index: number, field: string, value: any) => {
    setEditingInvoiceData((prev: any) => {
      const current = prev || viewingInvoice;
      const newItems = [...(current?.items || [])];
      newItems[index] = { ...newItems[index], [field]: value };

      if (field === "quantity" || field === "unit_price") {
        const qty = parseFloat(newItems[index].quantity || "0");
        const price = parseFloat(newItems[index].unit_price || "0");
        newItems[index].amount = (qty * price).toFixed(2);
      }

      const subtotal = newItems.reduce(
        (acc: number, item: any) => acc + parseFloat(item.amount || "0"),
        0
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
      const current = prev || viewingInvoice;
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
        0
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
      const current = prev || viewingInvoice;
      const newItems = (current?.items || []).filter(
        (_: any, i: number) => i !== index
      );
      const subtotal = newItems.reduce(
        (acc: number, item: any) => acc + parseFloat(item.amount || "0"),
        0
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
      const current = prev || viewingInvoice;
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
    if (!editingInvoiceData || !viewingInvoice?.uuid) return;
    setIsSavingInvoice(true);
    try {
      const payload = {
        notes: editingInvoiceData.notes,
        tax_rate: editingInvoiceData.tax_rate,
        tax_rate_override: editingInvoiceData.tax_rate ? parseFloat(editingInvoiceData.tax_rate) : undefined,
        items: (editingInvoiceData.items || []).map((item: any) => ({
          uuid: item.uuid || undefined,
          description: item.description,
          quantity: parseFloat(item.quantity) || 1,
          unit_price: parseFloat(item.unit_price) || 0,
          gst_enabled: item.gst_enabled !== undefined ? Boolean(item.gst_enabled) : true,
          pst_enabled: item.pst_enabled !== undefined ? Boolean(item.pst_enabled) : false,
          order_service_id: item.order_service_id || item.order_service?.id || item.orderService?.id || null,
          order_service_uuid: item.order_service_uuid || item.order_service?.uuid || item.orderService?.uuid || null,
        })),
      };

      await UpdateInvoice(viewingInvoice.uuid, payload);
      toast.success("Invoice updated successfully!");
      setIsEditingInvoice(false);
      setEditingInvoiceData(null);

      // Refresh invoices and order data
      fetchInvoices();
      await refreshOrders();
    } catch (error: any) {
      console.error("Error updating invoice:", error);
      toast.error(error?.response?.data?.message || error?.message || "Failed to update invoice");
    } finally {
      setIsSavingInvoice(false);
    }
  };

  const handlePayInvoice = async (invoice: any, mode?: "on_behalf" | "self") => {
    if (!orderData) return;
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Not authenticated");
      return;
    }
    try {

      // Split invoice logic
      const isSplit = !!invoice.split_details;
      const payerUuid = userType === "agent" ? currentUser?.uuid : undefined;
      const isOwner = currentUser?.uuid === (invoice.agent?.uuid || invoice.agent_uuid);

      let paymentMode: "on_behalf" | "self" | undefined = mode;

      if (isSplit && !paymentMode) {
        // If owner pays, it's always 'self'
        // If someone else pays for co-agent, it's 'on_behalf'
        // If someone else pays for primary, it's 'self' (taking ownership)
        // Note: Admins always default to 'on_behalf' for split tracking
        if (isOwner) {
          paymentMode = "self";
        } else {
          paymentMode = (invoice.agent_type === "primary" && userType !== "admin") ? "self" : "on_behalf";
        }
      }

      await PayInvoiceWithStripe(
        invoice,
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

  // Use backend amount as the source of truth for the Grand Total (Net Price)
  const calculatedGrandTotal = parseFloat(orderData?.amount || "0");
  const calculatedPaidAmount = parseFloat(orderData?.paid_amount || "0") || 0;
  const calculatedRefundedAmount = parseFloat(orderData?.refunded_amount || "0") || 0;
  const calculatedNetPaid = Math.max(0, calculatedPaidAmount - calculatedRefundedAmount);

  // For Balance Due, we subtract the net paid amount from the total
  const calculatedBalanceDue = Math.max(
    0,
    calculatedGrandTotal - calculatedNetPaid,
  );

  const uniqueVendorsMap = new Map();

  if (Array.isArray(orderData?.slots)) {
    orderData?.slots.forEach((slot) => {
      const vendor = slot?.vendor;
      if (vendor && !uniqueVendorsMap.has(vendor.uuid)) {
        uniqueVendorsMap.set(vendor.uuid, vendor);
      }
    });
  }

  // Also include direct vendor if assigned directly to order or services without slots
  if (orderData?.vendor?.uuid && !uniqueVendorsMap.has(orderData.vendor.uuid)) {
    uniqueVendorsMap.set(orderData.vendor.uuid, orderData.vendor);
  }
  if (Array.isArray(orderData?.services)) {
    orderData.services.forEach((s: any) => {
      const v = s?.vendor;
      if (v?.uuid && !uniqueVendorsMap.has(v.uuid)) {
        uniqueVendorsMap.set(v.uuid, v);
      }
    });
  }
  function getCountryNameByIso(
    isoCode: string,
    countries: { name: string; isoCode: string }[],
  ) {
    const found = countries.find((c) => c.isoCode === isoCode);
    return found ? found.name : isoCode;
  }
  const uniqueVendors = Array.from(uniqueVendorsMap.values());

  const displayedVendors = (() => {
    if (userType === "admin" || userType === "agent") {
      let list = uniqueVendors || [];
      if (list.length === 0 && orderData?.vendor?.uuid) {
        list = [orderData.vendor];
      }
      return list;
    } else if (userType === "vendor") {
      const loggedInVendor = uniqueVendors?.find((v) => v.uuid === currentUser?.uuid) || (currentUser ? {
        uuid: currentUser.uuid,
        first_name: currentUser.first_name,
        last_name: currentUser.last_name,
        company: currentUser.company,
        email: currentUser.email,
      } : null);
      return loggedInVendor ? [loggedInVendor] : [];
    }
    return [];
  })();

  const handleToggleReleaseMedia = (checked: boolean) => {
    if (checked) {
      setShowReleaseMediaConfirm(true);
    } else {
      setShowRevokeMediaConfirm(true);
    }
  };

  const executeReleaseMedia = async (enable: boolean) => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Not authenticated");
      return;
    }

    setIsReleaseMediaLoading(true);
    try {
      await EditOrderStatus(
        orderId,
        {
          release_media_before_payment: enable,
          suppress_email: true,
          _method: "PUT",
        },
        token
      );
      setReleaseMediaBeforePayment(enable);
      setOrderData((prev) =>
        prev ? { ...prev, release_media_before_payment: enable } : prev
      );
      setShowReleaseMediaConfirm(false);
      setShowRevokeMediaConfirm(false);
      if (enable) {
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
    } catch (error) {
      console.error("Error updating media release status:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to update media release status"
      );
    } finally {
      setIsReleaseMediaLoading(false);
    }
  };

  const handleSubmit = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      console.log("Token not found.");
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        order_status: order_status,
        lock_materials: isChecked,
        release_media_before_payment: releaseMediaBeforePayment,
        property_website: property_website,
        mls_property: mls_property,
        vendor_uuid: selectedVendors,
        _method: "PUT",
      };

      await EditOrderStatus(orderId, payload, token);

      await refreshOrders();

      toast.success("Order updated successfully");
    } catch (error) {
      console.error("Error updating order:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update order");
    } finally {
      setIsLoading(false);
    }
  };
  const handleCancelOrder = async (reason?: string, waiveFee?: boolean) => {
    const token = localStorage.getItem("token");
    if (!token || !orderData) return;
    const statusUpper = (orderData.payment_status || "").toUpperCase().trim();
    const paidAmt = parseFloat(String(orderData.paid_amount || "0"));
    if (
      statusUpper === "PAID" ||
      statusUpper === "PARTIALLY_PAID" ||
      statusUpper === "PARTIAL" ||
      statusUpper === "PARTIALLY PAID" ||
      (!isNaN(paidAmt) && paidAmt > 0)
    ) {
      toast.error("You cannot cancel a paid order. You can only refund the order.");
      return;
    }
    setIsCancelLoading(true);
    try {
      await CancelOrder(orderData.uuid, token, reason, true, waiveFee);
      toast.success("Order cancelled successfully");
      setOrder_status("Cancelled");
      refreshOrders();
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to cancel order"
      );
    } finally {
      setIsCancelLoading(false);
    }
  };

  const handleCancelClick = async () => {
    const token = localStorage.getItem("token");
    if (!token || !orderData) return;
    
    // Use isCancelLoading for the spinner on the button itself while fetching preview
    setIsCancelLoading(true);
    try {
      const data = await PreviewCancelOrder(orderData.uuid, token);
      setCancelPreviewData(data.data);
      setShowCancelDialog(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to preview order cancellation");
    } finally {
      setIsCancelLoading(false);
    }
  };

  const handleCancelServiceClick = async (serviceUuid: string, serviceName: string) => {
    const token = localStorage.getItem("token");
    if (!token || !orderData) return;
    
    setIsCancelServiceLoading(true);
    setCancelTargetService({ uuid: serviceUuid, name: serviceName });
    
    try {
      const data = await PreviewCancelService(orderData.uuid, serviceUuid, token);
      setCancelServicePreviewData(data.data);
      setShowCancelServiceDialog(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to preview service cancellation");
    } finally {
      setIsCancelServiceLoading(false);
    }
  };

  const handleCancelService = async (reason?: string, waiveFee?: boolean) => {
    const token = localStorage.getItem("token");
    if (!token || !orderData || !cancelTargetService) return;
    const statusUpper = (orderData.payment_status || "").toUpperCase().trim();
    const paidAmt = parseFloat(String(orderData.paid_amount || "0"));
    if (
      statusUpper === "PAID" ||
      statusUpper === "PARTIALLY_PAID" ||
      statusUpper === "PARTIAL" ||
      statusUpper === "PARTIALLY PAID" ||
      (!isNaN(paidAmt) && paidAmt > 0)
    ) {
      toast.error("You cannot cancel a paid order. You can only refund the order.");
      return;
    }
    
    setIsCancelServiceLoading(true);
    try {
      await CancelService(orderData.uuid, cancelTargetService.uuid, token, reason, true, waiveFee);
      toast.success("Service cancelled successfully");
      refreshOrders();
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to cancel service"
      );
    } finally {
      setIsCancelServiceLoading(false);
    }
  };

  const handlePaymentClick = async () => {
    if (invoices.length > 0) {
      setShowInvoicesModal(true);
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Token not found");
      return;
    }

    if (!orderData) {
      toast.error("Order data not available");
      return;
    }

    setIsPaymentLoading(true);
    try {
      const currentUrl =
        typeof window !== "undefined"
          ? window.location.href
          : "";

      await createPayment(orderData, token, currentUrl, {
        paymentType: "full",
        amount: calculatedBalanceDue.toFixed(2),
      });
    } catch (error) {
      console.error("Payment error:", error);
      toast.error("Failed to initiate payment. Please try again.");
    } finally {
      setIsPaymentLoading(false);
    }
  };

  const isPast = isPastBooking(orderData);

  // --- Tour URL resolution matching Confirmation tab ---
  const activeOrg = organization || (orderData as any)?.organization;
  const propAddress = orderData?.property_address || orderData?.property?.address || "";
  const propLocation =
    orderData?.property_location ||
    (orderData?.property?.city
      ? `${orderData.property.city}${orderData.property.province ? `-${orderData.property.province}` : ""}`
      : "");
  const addressSlug = [slugify(propAddress), slugify(propLocation)].filter(Boolean).join("-") || slugify(propAddress);
  const tourUrl = orderData?.uuid
    ? `${getTourDomainUrl(activeOrg)}/tour/${addressSlug}/${orderData.uuid}`
    : "";

  // --- Cancel Order visibility logic ---
  const showCancelButton =
    !!orderData &&
    orderData.order_status !== "Cancelled" &&
    orderData.order_status !== "Completed" &&
    !orderData.services?.some((service) => service.is_completed) &&
    (userType === "admin" || (userType === "agent" && !isPast));

  return (
    <div
      className="font-alexandria"
      style={{
        backgroundColor: roleSettings.pageBg,
        minHeight: "100vh",
        color: roleSettings.pageText,
      }}
    >
      {openEditPopup && userType === "vendor" && (
        <VendorOrderEdit
          currentOrder={orderData ?? undefined}
          open={openEditPopup}
          onOpenChange={setOpenEditPopup}
        />
      )}
      {openAddServiceDialog && orderData && (
        <AddServiceDialog
          open={openAddServiceDialog}
          onOpenChange={setOpenAddServiceDialog}
          orderData={orderData}
          onSuccess={refreshOrders}
          roleSettings={roleSettings}
        />
      )}
      {openNotesPopup && orderData && currentUser && (
        <OrderNotesDialog
          open={openNotesPopup}
          onOpenChange={setOpenNotesPopup}
          orderData={orderData}
          orderId={orderId}
          currentUser={currentUser}
          onNotesUpdated={refreshOrders}
          roleSettings={roleSettings}
        />
      )}
      {showCancelDialog && orderData && (
        <CancelOrderDialog
          open={showCancelDialog}
          onOpenChange={setShowCancelDialog}
          orderData={orderData}
          isLoading={isCancelLoading}
          previewData={cancelPreviewData}
          onConfirm={handleCancelOrder}
        />
      )}
      {showCancelServiceDialog && cancelTargetService && (
        <CancelOrderDialog
          open={showCancelServiceDialog}
          onOpenChange={setShowCancelServiceDialog}
          orderData={orderData!}
          mode="service"
          targetName={cancelTargetService.name}
          isLoading={isCancelServiceLoading}
          previewData={cancelServicePreviewData}
          onConfirm={handleCancelService}
        />
      )}
      <div
        className="w-full h-[80px] font-alexandria z-50 sticky top-[var(--env-banner-height,0px)] flex justify-between px-[20px] items-center"
        style={{
          backgroundColor: headerBg,
          boxShadow: "0px 4px 4px #0000001F",
        }}
      >
        <div className="flex items-center gap-2">
          <p
            className={`text-[16px] md:text-[24px] font-[400]`}
            style={{ color: roleSettings.pageTabColor }}
          >
            Orders ›{" "}
            <span
              className="hidden md:inline-block"
              style={{ color: roleSettings.pageTabColor }}
            >
              {" "}
              {orderData?.id || ""} {`(${orderData?.property?.address || ""})`}
            </span>
          </p>
          {orderData?.order_status === "Cancelled" && (
            <span className="px-2 py-1 bg-red-100 text-red-800 text-xs font-semibold rounded-md border border-red-200">
              CANCELLED
            </span>
          )}
          {transferSummary?.has_transferred && (
            <span className="px-2 py-1 bg-indigo-100 text-indigo-800 text-xs font-semibold rounded-md border border-indigo-200 uppercase">
              Transferred
            </span>
          )}
        </div>
        <div className="flex gap-[18px]">
          <Button
            onClick={() => setOpenNotesPopup(true)}
            className={`w-[110px] rounded-[6px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-[14px] md:text-[16px] font-[400] flex gap-[5px] justify-center items-center hover:opacity-90`}
            style={{
              backgroundColor: roleSettings.pageBg,
              color: roleSettings.pageTabColor,
              borderColor: roleSettings.pageTabColor,
            }}
          >
            Order Notes
          </Button>
          {userType !== "vendor" && (
            <>
              {orderData?.order_status !== "Cancelled" &&
                !transferSummary?.has_transferred && (
              <Button
                onClick={() => {
                  setIsSubmitted(false);
                  router.push(`/dashboard/orders/create/${orderData?.uuid}?isEdit=true`);
                }}
                className={`w-[110px] rounded-[6px] md:w-[143px] h-[35px] md:h-[44px]  border-[1px] text-[14px] md:text-[16px] font-[400] flex gap-[5px] justify-center items-center hover:opacity-90`}
                style={{
                  backgroundColor: roleSettings.pageBg,
                  color: roleSettings.pageTabColor,
                  borderColor: roleSettings.pageTabColor,
                }}
              >
                Edit Order
              </Button>
            )}
            {orderData?.order_status !== "Cancelled" && (
              <Button
                disabled={isLoading}
                onClick={handleSubmit}
                className={`w-[110px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-[14px] md:text-[16px] font-[400] text-[#EEEEEE] flex gap-[5px] items-center hover:opacity-90`}
                style={{
                  backgroundColor: roleSettings.pageTabColor,
                  borderColor: roleSettings.pageTabColor,
                }}
              >
                {isLoading ? (
                  <div role="status">
                    <svg
                      aria-hidden="true"
                      className="w-[28px] h-[28px] text-gray-600 animate-spin fill-[#fff]"
                      viewBox="0 0 100 101"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
                        fill="currentColor"
                      />
                      <path
                        d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
                        fill="currentFill"
                      />
                    </svg>
                    <span className="sr-only">Loading...</span>
                  </div>
                ) : (
                  "Save Changes"
                )}
              </Button>
            )}
            </>
          )}
        </div>
      </div>
      <div
        className={` relative w-full h-[160px] flex flex-col md:flex-row justify-between items-start py-[32px] px-[25px]`}
        style={{ backgroundColor: roleSettings.pageTabColor }}
      >
        <div
          className="absolute inset-0 bg-center bg-cover"
          style={{
            backgroundImage: `url('${(() => {
              const featured = filesData?.files?.find(f => f.is_featured) || filesData?.files?.[0];
              if (!featured) return "/ordersBgImg.png";
              return featured.variant_urls?.landing || featured.variant_urls?.popup || featured.url || (featured.file_path ? (featured.file_path.startsWith('http') ? featured.file_path : `${API_URL}/${featured.file_path}`) : "/ordersBgImg.png");
            })()}')`,
          }}
        ></div>

        <div className="absolute left-0 top-0 h-full w-1/3 bg-gradient-to-r from-black/70 to-transparent z-[9]" />
        <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-black/70 to-transparent z-[9]" />

        <div className="relative z-10 w-full flex flex-col md:flex-row justify-between items-start md:items-center">
          <p className="text-[14px] md:text-[20px] font-[500] text-[#F2F2F2]">
            {orderData?.property?.address || ""}
            <br />
            {getCountryNameByIso(country, countries) || ""} <br />
            {orderData?.property?.postal_code || ""}
          </p>
          <div className="mt-4 md:mt-0">
            <p className="text-[12px] md:text-[16px] font-[500] text-white">
              {orgName}
            </p>
          </div>
        </div>
      </div>
      <div
        className="w-full h-[60px] font-alexandria pr-5 z-40 sticky top-[calc(var(--env-banner-height,0px)+80px)] flex items-center border-b border-[#BBBBBB]"
        style={{ backgroundColor: headerBg }}
      >
        <div className="flex items-center justify-center w-full px-2 md:px-0 overflow-x-auto whitespace-nowrap scrollbar-none">
          <div className="flex items-center justify-center gap-x-2 md:gap-x-6 shrink-0 w-full md:w-auto">
            <Link
              href={`/dashboard/file-manager/${orderId}?listingId=${orderData?.property?.uuid}`}
              className="h-[30px] w-full md:w-[150px] flex-1 md:flex-none cursor-pointer flex items-center uppercase justify-center font-bold text-[11px] border px-1 text-center rounded-[4px] transition-all duration-200 md:min-w-[95px]"
              style={
                false
                  ? {
                    backgroundColor: roleSettings.pageTabColor,
                    borderColor: roleSettings.pageTabColor,
                    color: "#FFFFFF",
                  }
                  : {
                    backgroundColor: "#FFFFFF",
                    borderColor: roleSettings.pageTabColor,
                    color: roleSettings.pageTabColor,
                  }
              }
            >
              Media
            </Link>
            {userType !== "vendor" && (
              <Link
                href={`/dashboard/listings/create/${orderData?.property?.uuid}`}
                className="h-[30px] w-full md:w-[150px] flex-1 md:flex-none cursor-pointer flex items-center uppercase justify-center font-bold text-[11px] border px-1 text-center rounded-[4px] transition-all duration-200 md:min-w-[95px]"
                style={
                  false
                    ? {
                      backgroundColor: roleSettings.pageTabColor,
                      borderColor: roleSettings.pageTabColor,
                      color: "#FFFFFF",
                    }
                    : {
                      backgroundColor: "#FFFFFF",
                      borderColor: roleSettings.pageTabColor,
                      color: roleSettings.pageTabColor,
                    }
                }
              >
                Property details
              </Link>
            )}
            <Link
              href={`/dashboard/orders/${orderData?.uuid}`}
              className="h-[30px] w-full md:w-[150px] flex-1 md:flex-none cursor-pointer flex items-center uppercase justify-center font-bold text-[11px] border px-1 text-center rounded-[4px] transition-all duration-200 md:min-w-[95px]"
              style={
                true
                  ? {
                    backgroundColor: roleSettings.pageTabColor,
                    borderColor: roleSettings.pageTabColor,
                    color: "#FFFFFF",
                  }
                  : {
                    backgroundColor: "#FFFFFF",
                    borderColor: roleSettings.pageTabColor,
                    color: roleSettings.pageTabColor,
                  }
              }
            >
              Order details
            </Link>
          </div>
        </div>
      </div>
      {transferSummary?.all_transferred ? (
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
      <Accordion
        type="multiple"
        defaultValue={["property", "additional", "statistics"]}
        className="w-full space-y-4"
      >
        <AccordionItem value="property">
          <AccordionTrigger
            className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] text-[18px] font-[600] uppercase [&>svg]:w-6 [&>svg]:h-6  [&>svg]:stroke-[2] [&>svg]:text-current`}
            style={{
              backgroundColor: headerBg,
              color: roleSettings.pageTabColor,
            }}
          >
            Order Details
          </AccordionTrigger>
          <AccordionContent className="grid gap-4">
            <div className="w-full flex flex-col items-center">
              <div
                className="w-full md:w-[470px] py-[32px] px-[10px] md:px-0 flex justify-center flex-col gap-[16px] text-[14px] font-[400]"
                style={{ color: roleSettings.pageText }}
              >
                <div className="grid grid-cols-2 gap-[16px]">
                  <div className="col-span-2">
                    <label htmlFor="">
                      Order Status <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-2 mt-[12px]">
                      <div className="flex-1">
                        <Select
                          value={order_status}
                          onValueChange={(value) => setOrder_status(value)}
                          disabled={userType !== "admin"}
                        >
                          <SelectTrigger
                            className="w-full h-[42px] border-[1px] border-[#BBBBBB]"
                            style={{ backgroundColor: fieldBg }}
                          >
                            <SelectValue placeholder="Select Order Status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Processing">Processing</SelectItem>
                            <SelectItem value="In Progress">In Progress</SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                            <SelectItem value="On Hold">On Hold</SelectItem>
                            {orderData?.order_status === "Cancelled" && (
                              <SelectItem value="Cancelled" disabled>Cancelled</SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                      <TooltipProvider>
                        <Tooltip open={tooltipOpen}>
                          <TooltipTrigger asChild>
                            <div
                              className="cursor-pointer p-2 rounded-md border-[1px] border-[#BBBBBB] h-[42px] w-[42px] flex justify-center items-center hover:bg-gray-200 transition-colors"
                              style={{ backgroundColor: fieldBg }}
                              onClick={(e) => {
                                e.stopPropagation();
                                const nextLocked = !tooltipLocked;
                                setTooltipLocked(nextLocked);
                                setTooltipOpen(nextLocked);
                              }}
                              onMouseEnter={() => setTooltipOpen(true)}
                              onMouseLeave={() => {
                                if (!tooltipLocked) setTooltipOpen(false);
                              }}
                            >
                              <Info
                                className="h-5 w-5"
                                style={{
                                  color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 20%)`,
                                }}
                              />
                            </div>
                          </TooltipTrigger>
                          <TooltipContent
                            className="w-80 p-0 border-[#BBBBBB] shadow-[0px_4px_4px_#0000001F] rounded-[6px] font-alexandria overflow-hidden"
                            style={{
                              backgroundColor: roleSettings.pageBg,
                              color: roleSettings.pageText,
                            }}
                            sideOffset={5}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex flex-col">
                              <div
                                className="px-4 py-3 border-b border-[#BBBBBB]"
                                style={{ backgroundColor: headerBg }}
                              >
                                <h4
                                  className="font-[600] text-[14px] uppercase"
                                  style={{ color: roleSettings.pageText }}
                                >
                                  Order Details
                                </h4>
                              </div>
                              <div className="p-4 space-y-4">
                                <div className="grid grid-cols-2 gap-2 text-[13px]">
                                  <span
                                    style={{
                                      color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 30%)`,
                                    }}
                                  >
                                    Status:
                                  </span>
                                  <span className="font-[500]">
                                    {orderData?.order_status || "N/A"}
                                  </span>
                                  <span
                                    style={{
                                      color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 30%)`,
                                    }}
                                  >
                                    Payment:
                                  </span>
                                  <span
                                    className={`font-[500] px-2 py-0.5 rounded-full w-fit text-[11px] ${orderData?.payment_status === "PAID"
                                      ? "bg-green-500 text-white"
                                      : orderData?.payment_status === "UNPAID"
                                        ? "bg-red-500 text-white text-nowrap"
                                        : "bg-orange-100 text-orange-700"
                                      }`}
                                  >
                                    {orderData?.payment_status || "N/A"}
                                  </span>
                                </div>

                                <div>
                                  <h4
                                    className="font-[600] text-[13px] mb-2 border-b pb-1"
                                    style={{
                                      color: roleSettings.pageText,
                                      borderColor: `color-mix(in srgb, ${roleSettings.pageText}, transparent 80%)`,
                                    }}
                                  >
                                    Services
                                  </h4>
                                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                    {orderData?.services?.map(
                                      (service, index) => (
                                        <div
                                          key={index}
                                          className="flex flex-col text-[12px] p-2 rounded-[4px] border border-[#E4E4E4] gap-2"
                                          style={{ backgroundColor: fieldBg }}
                                        >
                                          <span
                                            className="font-[600]"
                                            style={{
                                              color: roleSettings.pageText,
                                            }}
                                          >
                                            {service.service?.name ||
                                              service.optionName ||
                                              "Unknown Service"}
                                          </span>
                                          <div className="flex justify-between items-center">
                                            <span
                                              style={{
                                                color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 30%)`,
                                              }}
                                            >
                                              Payment:
                                            </span>
                                            <span
                                              className={`px-2 py-0.5 rounded-full text-[11px] font-[500] ${service.payment_status ===
                                                "PAID"
                                                ? "bg-green-500 text-white"
                                                : "bg-red-500 text-white"
                                                }`}
                                            >
                                              {service.payment_status ||
                                                "Pending"}
                                            </span>
                                          </div>
                                          <div className="flex justify-between items-center">
                                            <span
                                              style={{
                                                color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 30%)`,
                                              }}
                                            >
                                              Completion:
                                            </span>
                                            <span
                                              className={`px-2 py-0.5 rounded-full text-[11px] font-[500] ${service.is_completed
                                                ? "bg-green-500 text-white"
                                                : "bg-gray-200 text-gray-700"
                                                }`}
                                            >
                                              {service.is_completed
                                                ? "Completed"
                                                : "Pending"}
                                            </span>
                                          </div>
                                        </div>
                                      ),
                                    )}
                                    {(!orderData?.services ||
                                      orderData.services.length === 0) && (
                                        <p
                                          style={{
                                            color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 40%)`,
                                          }}
                                          className="text-[12px] italic"
                                        >
                                          No services found
                                        </p>
                                      )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </div>
                  {/* <div className="col-span-2 flex flex-col gap-[16px]">

                    <label htmlFor="">Order Fulfilled Email</label>
                    <div className=' grid grid-cols-5 gap-[16px]'>
                      <Button
                        className="col-span-2 w-full rounded-[3px] md:w-full h-[32px] md:h-[32px]  border-[1px] border-[#4290E9] bg-[#EEEEEE] text-[14px] md:text-[14px] font-[600] text-[#4290E9] flex gap-[5px] justify-center items-center hover:text-[#fff] hover:bg-[#4290E9] font-raleway"
                      >
                        Customize
                      </Button>
                      <Button
                        // disabled={isLoading}
                        // onClick={() => {
                        //     setPendingAction1(() => handleSubmit);
                        //     setConfirmOpen1(true);
                        // }}
                        className="col-span-3 w-full md:w-full h-[32px] md:h-[32px] rounded-[3px] border-[1px] border-[#4290E9] bg-[#4290E9] text-[14px] md:text-[14px] font-[600] text-[#EEEEEE] flex gap-[5px] items-center hover:text-[#fff] hover:bg-[#4290E9] font-raleway "
                      >
                        Preview/Send
                      </Button>
                    </div>

                  </div> */}
                  <div className="col-span-2">
                    <label htmlFor="">
                      {displayedVendors.length > 1 ? "Team Members" : "Team Member"} <span className="text-red-500">*</span>
                    </label>
                    <Select
                      value={selectedVendors}
                      onValueChange={() => { }}
                      disabled={displayedVendors.length === 0}
                    >
                      <SelectTrigger
                        className="w-full h-[42px] border-[1px] border-[#BBBBBB] mt-[12px] text-left"
                        style={{ backgroundColor: fieldBg }}
                      >
                        <span className="truncate pr-4">
                          {displayedVendors.length > 0
                            ? displayedVendors.map((v) => `${v.first_name} ${v.last_name}`).join(", ")
                            : "Select Team Member"}
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        {displayedVendors.map((vendor) => (
                          <SelectItem key={vendor.uuid} value={vendor.uuid}>
                            {`${vendor.first_name} ${vendor.last_name}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {orderData?.order_status !== "Cancelled" && (
                    <div className="col-span-2">
                      <label htmlFor="">Property Website</label>
                      {orderData?.uuid ? (
                        <div className="relative w-full">
                          <Input
                            value={tourUrl}
                            readOnly
                            type="text"
                            className="h-[42px] border-[1px] border-[#BBBBBB] truncate mt-[12px] pr-10"
                            style={{ backgroundColor: fieldBg }}
                          />
                          <Copy
                            onClick={() => {
                              if (tourUrl) {
                                navigator.clipboard.writeText(tourUrl);
                                toast.success("Tour link copied to clipboard");
                              }
                            }}
                            className="cursor-pointer absolute right-3 top-[calc(50%+6px)] -translate-y-1/2 h-[20px] w-[20px]"
                            style={{ color: roleSettings.pageTabColor }}
                            strokeWidth={1}
                          />
                        </div>
                      ) : (
                        <>
                          <Input
                            value={property_website}
                            onChange={(e) => setProperty_website(e.target.value)}
                            placeholder="Enter Property Website URL"
                            className="h-[42px] border-[1px] border-[#BBBBBB] mt-[12px]"
                            style={{ backgroundColor: fieldBg }}
                            type="text"
                            readOnly
                          />
                          <div className="flex justify-end">
                            <p
                              className={`underline text-[12px] w-fit cursor-pointer`}
                              style={{ color: roleSettings.pageTabColor }}
                            >
                              Customize URL
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  <div className="col-span-2">
                    <label htmlFor="">
                      MLS Property <span className="text-red-500">*</span>
                    </label>
                    <Input
                      value={mls_property}
                      onChange={(e) => setMls_property(e.target.value)}
                      placeholder="Enter MLS Property"
                      className="h-[42px] border-[1px] border-[#BBBBBB] mt-[12px]"
                      style={{ backgroundColor: fieldBg }}
                      type="text"
                    />
                    {/* {fieldErrors.heading && (
                                            <p className="text-red-500 text-[10px]">
                                                {fieldErrors.heading[0]}
                                            </p>
                                        )} */}
                  </div>
                  <div className="col-span-2 flex flex-col gap-[16px]">
                    <Button
                      onClick={() =>
                        router.push(
                          `/dashboard/file-manager/${orderId}?listingId=${orderData?.property?.uuid}`,
                        )
                      }
                      className={`col-span-3 w-full md:w-full h-[32px] md:h-[32px] rounded-[3px] border-[1px] text-[14px] md:text-[14px] font-[600] text-[#EEEEEE] flex gap-[5px] items-center hover:opacity-85 font-raleway`}
                      style={{
                        backgroundColor: roleSettings.pageTabColor,
                        borderColor: roleSettings.pageTabColor,
                      }}
                    >
                      Go To File Manager
                    </Button>
                    {userType === "admin" && (
                      <div className="flex flex-col gap-[16px] w-full">
                        <div
                          className="grid grid-cols-2 gap-[16px] font-[400] text-[14px] justify-items-end items-center"
                          style={{ color: roleSettings.pageText }}
                        >
                          <p>Require payment before releasing materials</p>
                          <Switch
                            checked={isChecked}
                            onCheckedChange={setIsChecked}
                            className="data-[state=checked]:bg-transparent"
                            style={{
                              backgroundColor: isChecked
                                ? roleSettings.pageTabColor
                                : undefined,
                            }}
                          />
                        </div>
                        <div
                          className="grid grid-cols-2 gap-[16px] font-[400] text-[14px] justify-items-end items-center"
                          style={{ color: roleSettings.pageText }}
                        >
                          <div className="text-left w-full">
                            <p className="font-semibold text-gray-800">Release Media Before Payment</p>
                            <p className="text-[12px] text-gray-500">
                              Allow agent to view and download media without paying
                            </p>
                          </div>
                          <Switch
                            checked={releaseMediaBeforePayment}
                            onCheckedChange={handleToggleReleaseMedia}
                            disabled={isReleaseMediaLoading}
                            className="data-[state=checked]:bg-transparent"
                            style={{
                              backgroundColor: releaseMediaBeforePayment
                                ? "#16a34a"
                                : undefined,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  {userType !== "vendor" && orderData?.order_status !== "Cancelled" && (
                    <div className="col-span-2 flex flex-col gap-[16px] mt-[40px]">
                      <Button
                        onClick={() => setOpenAddServiceDialog(true)}
                        className={`col-span-3 w-full md:w-full h-[32px] md:h-[32px] rounded-[3px] border-[1px] text-[14px] md:text-[14px] font-[600] text-[#EEEEEE] flex gap-[5px] items-center hover:opacity-85 font-raleway`}
                        style={{
                          backgroundColor: roleSettings.pageTabColor,
                          borderColor: roleSettings.pageTabColor,
                        }}
                      >
                        Add Service
                      </Button>
                    </div>
                  )}


                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="additional">
          <AccordionTrigger
            className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] text-[18px] font-[600] uppercase [&>svg]:w-6 [&>svg]:h-6  [&>svg]:stroke-[2] [&>svg]:text-current`}
            style={{
              backgroundColor: headerBg,
              color: roleSettings.pageTabColor,
            }}
          >
            Order Details
          </AccordionTrigger>
          <AccordionContent className="grid gap-4">
            <div className="w-full flex flex-col items-center">
              <div className="w-full max-w-[560px] py-[32px] px-[10px] md:px-0 flex justify-center flex-col gap-[48px] text-[#424242] text-[14px] font-[400]">
                <div className="flex flex-col gap-[10px]">
                  <div className="flex justify-between gap-[12px]">
                    <div className="flex gap-[12px] items-center">
                      <File
                        className="h-[24px] w-[30px] md:h-[36px] md:w-[40px]"
                        style={{ color: roleSettings.pageTabColor }}
                      />
                      <p
                        className="text-[24px] md:text-[36px] font-[400]"
                        style={{ color: roleSettings.pageTabColor }}
                      >
                        Order {orderData?.id}
                      </p>
                    </div>
                    <div className="items-center gap-[12px] hidden">
                      <Switch className=" data-[state=checked]:bg-[#6BAE41] " />
                      <p className="text-[#666666] text-[16px]">Open</p>
                    </div>
                  </div>
                  <p className="text-[#666666] text-[16px] font-[400]">
                    This is only a quote. Invoiced amount will likely change
                    based on actual measured area.
                  </p>
                </div>
                <div className="text-[#666666] flex gap-x-[20px]">
                  <div className="flex flex-col gap-y-[20px] w-1/2 text-wrap">
                    <p>{uniqueVendors?.length > 1 ? "Vendors" : "Vendor"}</p>
                    {uniqueVendors?.map((vendor) => (
                      <div key={vendor.uuid}>
                        <p>
                          {vendor.first_name} {vendor.last_name}
                        </p>
                        <p>{vendor.company?.company_name ?? "N/A"}</p>
                        <p>{vendor.email}</p>
                      </div>
                    ))}
                  </div>

                  <div className="w-1/2 text-wrap">
                    <p className="mb-[20px]">Customer</p>
                    <p>Realtor</p>
                    <p>
                      {orderData?.agent?.first_name}{" "}
                      {orderData?.agent?.last_name}
                    </p>
                    <p>{orderData?.agent?.company_name}</p>
                    <p>{orderData?.agent?.email}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-[18px] text-[#666666] text-[16px]">
                  <p className="text-[20px] text-[#666666] font-[700]">
                    Order Details
                  </p>
                  {(() => {
                    const appliedPackage = (orderData as any)?.meta?.applied_package || (orderData as any)?.package;
                    const packageName = appliedPackage?.package_name || appliedPackage?.name;
                    const totalServicePrice = orderData?.services?.reduce(
                      (total, service) => total + getOriginalPrice(service),
                      0,
                    ) || 0;
                    const packageDiscountItem = orderData?.totals?.find((t: any) => t.discount_type === 'package');
                    const packageDiscountAmount = packageDiscountItem 
                      ? Math.abs(parseFloat(packageDiscountItem.amount || '0')) 
                      : (parseFloat(appliedPackage?.package_discount_amount || '0') || 0);
                    const packagePrice = Math.max(0, totalServicePrice - packageDiscountAmount);

                    if (packageName) {
                      return (
                        <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                          <span>Package ({packageName})</span>
                          {userType !== "vendor" ? (
                            <>
                              <span className="text-right whitespace-nowrap min-w-[70px]">
                                ${packagePrice.toFixed(2)}
                              </span>
                              <span />
                            </>
                          ) : (
                            <>
                              <span />
                              <span />
                            </>
                          )}
                        </p>
                      );
                    }

                    return (
                      <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                        <span>Services Total</span>
                        {userType !== "vendor" ? (
                          <>
                            <span className="text-right whitespace-nowrap min-w-[70px]">
                              ${totalServicePrice.toFixed(2)}
                            </span>
                            <span />
                          </>
                        ) : (
                          <>
                            <span />
                            <span />
                          </>
                        )}
                      </p>
                    );
                  })()}

                  <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                    <span>Items</span>
                    <span className="text-right whitespace-nowrap min-w-[70px]">
                      {orderData?.services?.length}
                    </span>
                    <span />
                  </p>
                  {Number(orderData?.property?.square_footage) > 0 && (
                    <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                      <span>Square Footage</span>
                      <span className="text-right whitespace-nowrap min-w-[70px]">
                        {Number(orderData?.property?.square_footage).toLocaleString()} sq ft
                      </span>
                      <span />
                    </p>
                  )}
                  <div className="grid gap-[15px]">
                    {orderData?.services?.map((service) => {
                      const isCancelled = (service as any).status === "cancelled";
                      const isPaid =
                        service.payment_status?.toUpperCase() === "PAID";
                      const originalPrice = getOriginalPrice(service);
                      const detailLabel = getServiceDetailLabel(service);
                      const addOns = Array.isArray((service as any).add_ons)
                        ? (service as any).add_ons
                        : [];

                      const serviceSlots = orderData.slots?.filter(
                        (slot) => slot.service_id === service.service_id,
                      );
                      const canCancel =
                        !isCancelled &&
                        !service.is_completed &&
                        orderData.order_status !== "Cancelled" &&
                        orderData.order_status !== "Completed" &&
                        (userType === "admin" ||
                          (userType === "agent" && !isPastBooking({ slots: serviceSlots })));
                      const canRemove =
                        userType === "admin" &&
                        !isPaid &&
                        !isCancelled &&
                        orderData?.order_status !== "Cancelled";
                      const hasActions = canCancel || canRemove;

                      return (
                        <div
                          key={service.id}
                          className={`grid grid-cols-[1fr_auto_100px] gap-x-4 items-center group relative ${isCancelled ? "opacity-60" : ""}`}
                        >
                          <div className="min-w-0">
                            <div className={`flex items-center gap-2 min-w-0 ${isCancelled ? "line-through text-gray-500" : ""}`}>
                              <span className="truncate">
                                {service.service?.name ||
                                  service.optionName ||
                                  "Unknown Service"}
                              </span>
                              {isCancelled ? (
                                <span className="text-[11px] bg-red-100 text-red-600 border border-red-200 px-2.5 py-0.5 rounded-full font-medium no-underline shrink-0">
                                  Cancelled
                                </span>
                              ) : isPaid ? (
                                <span className="text-[11px] bg-[#6BAE41] text-white px-2 py-0.5 rounded-full font-semibold uppercase shrink-0">
                                  Paid
                                </span>
                              ) : (
                                <span className="text-[11px] bg-green-100 text-green-700 px-2.5 py-0.5 rounded-full font-medium shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            {detailLabel && (
                              <p className={`text-[12px] text-[#8E8E8E] truncate mt-0.5 ${isCancelled ? "line-through" : ""}`}>
                                {detailLabel}
                              </p>
                            )}
                            {addOns.length > 0 && (
                              <p className={`text-[11px] text-[#8E8E8E] truncate mt-0.5 ${isCancelled ? "line-through" : ""}`}>
                                Add-ons: {addOns.map((a: any) => a.title).filter(Boolean).join(", ")}
                              </p>
                            )}
                          </div>

                          {userType !== "vendor" ? (
                            <span className={`text-right whitespace-nowrap min-w-[70px] ${isCancelled ? "line-through text-gray-400" : ""}`}>
                              <span>${originalPrice.toFixed(2)}</span>
                            </span>
                          ) : (
                            <span />
                          )}

                          <div className="flex justify-end items-center">
                            {hasActions && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-gray-300 rounded-md text-[13px] font-medium text-gray-700 hover:bg-gray-50 focus:outline-none shadow-sm cursor-pointer transition-colors group data-[state=open]:bg-gray-100"
                                  >
                                    <span>Actions</span>
                                    <ChevronDown className="w-3.5 h-3.5 text-gray-500 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                  align="end"
                                  className="w-[170px] bg-white rounded-lg shadow-lg border border-gray-200 p-1 font-alexandria z-50"
                                >
                                  {canCancel && (
                                    <DropdownMenuItem
                                      onClick={() =>
                                        handleCancelServiceClick(
                                          service.uuid,
                                          service.service?.name ||
                                            service.optionName ||
                                            "Unknown Service"
                                        )
                                      }
                                      className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-gray-700 hover:bg-gray-100 hover:text-gray-900 rounded-md cursor-pointer outline-none font-normal"
                                    >
                                      <Ban className="w-4 h-4 text-gray-600" />
                                      <span>Cancel Service</span>
                                    </DropdownMenuItem>
                                  )}
                                  {canRemove && (
                                    <DropdownMenuItem
                                      onClick={() =>
                                        setRemoveServiceModal({
                                          open: true,
                                          service,
                                        })
                                      }
                                      className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-gray-700 hover:bg-gray-100 hover:text-gray-900 rounded-md cursor-pointer outline-none font-normal"
                                    >
                                      <Trash2 className="w-4 h-4 text-gray-600" />
                                      <span>Remove Service</span>
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {userType !== "vendor" && (() => {
                    const orderCancelled = orderData?.order_status === "Cancelled";
                    const activeInvoices = orderCancelled ? [] : invoices.filter(
                      (inv) => !isVoidOrCancelled(inv.status) && !isRenewalInvoice(inv) && !isAppointmentFeeInvoice(inv),
                    );
                    const primaryInvoice = activeInvoices.find((inv) =>
                      (inv.notes?.toLowerCase().includes("consolidated") || inv.notes?.toLowerCase().includes("add-on service invoice")) &&
                      (inv.agent_type === "primary" || (!inv.split_details && inv.agent_type !== "co-agent"))
                    ) || activeInvoices.find((inv) =>
                      inv.notes?.toLowerCase().includes("consolidated") || inv.notes?.toLowerCase().includes("add-on service invoice")
                    ) || activeInvoices.find((inv) =>
                      !inv.notes?.toLowerCase().includes("service invoice") &&
                      (inv.agent_type === "primary" || (inv.agent && !inv.split_details))
                    ) || activeInvoices[0];
                    const taxRate = parseFloat(primaryInvoice?.tax_rate || "0");

                    // Calculate subtotal from services (actual catalog / booking prices, excluding cancelled)
                    const subtotal = orderCancelled ? 0 : (
                      orderData?.services
                        ?.filter((s: any) => s.status !== "cancelled")
                        ?.reduce(
                          (sum, s) => sum + getOriginalPrice(s),
                          0,
                        ) || 0
                    );

                    // Calculate total discount from orderData.totals array or applied package
                    const totalDiscount =
                      orderData?.totals?.reduce((total, item) => {
                        if (item.amount && parseFloat(item.amount) < 0) {
                          return total + Math.abs(parseFloat(item.amount));
                        }
                        return total;
                      }, 0) || 0;

                    // Calculate discount percentage
                    const discountPercent =
                      subtotal > 0
                        ? ((totalDiscount / subtotal) * 100).toFixed(2)
                        : "0.00";

                    const netSubtotal = Math.max(0, subtotal - totalDiscount);

                    const hasCoAgentSplits =
                      Boolean(orderData?.split_invoice) ||
                      activeInvoices.some(
                        (inv: any) =>
                          inv.agent_type === "co-agent" ||
                          inv.agent_type === "co_agent" ||
                          inv.is_co_agent ||
                          (inv.split_details?.splits && inv.split_details.splits.length > 1),
                      );

                    const combinedTax = hasCoAgentSplits
                      ? activeInvoices
                          .reduce((sum, inv) => sum + parseFloat(inv.tax_amount || "0"), 0)
                      : 0;

                    const gstAmount =
                      hasCoAgentSplits && combinedTax > 0
                        ? combinedTax
                        : primaryInvoice && parseFloat(primaryInvoice.tax_amount || "0") > 0 && !hasCoAgentSplits
                          ? parseFloat(primaryInvoice.tax_amount)
                          : netSubtotal * (taxRate / 100);

                    // Grand total is net subtotal + tax
                    const grandTotal = netSubtotal + gstAmount;

                    // Get paid amount and refunded amount from order data
                    const paidAmount =
                      parseFloat(orderData?.paid_amount || "0") || 0;
                    const refundedAmount =
                      parseFloat(orderData?.refunded_amount || "0") || 0;
                    const netPaid = Math.max(0, paidAmount - refundedAmount);

                    // Calculate balance due
                    const balanceDue = orderCancelled ? 0 : grandTotal - netPaid;

                    return (
                      <>
                        {/* Subtotal */}
                        <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                          <span>Subtotal</span>
                          <span className="text-right whitespace-nowrap min-w-[70px]">
                            ${subtotal.toFixed(2)}
                          </span>
                          <span />
                        </p>

                        {/* Discount */}
                        {totalDiscount > 0 && (
                          <>
                            <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                              <span>Discount</span>
                              <span className="text-right whitespace-nowrap min-w-[70px]">
                                -${totalDiscount.toFixed(2)} ({discountPercent}%)
                              </span>
                              <span />
                            </p>
                            {(() => {
                              const agentTotalItem = orderData?.totals?.find((t: any) => t.discount_type === 'agent');
                              if (agentTotalItem && parseFloat(agentTotalItem.amount) < 0) {
                                const agentMetaName = (orderData as any)?.meta?.agent_discount?.name || "VIP";
                                return (
                                  <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center text-emerald-600 text-[13px] pl-2">
                                    <span>↳ Agent Discount ({agentMetaName})</span>
                                    <span className="text-right whitespace-nowrap min-w-[70px]">
                                      -${Math.abs(parseFloat(agentTotalItem.amount)).toFixed(2)}
                                    </span>
                                    <span />
                                  </p>
                                );
                              }
                              return null;
                            })()}
                          </>
                        )}

                        {/* GST/HST */}
                        <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                          <span>GST/HST {taxRate > 0 ? `(${taxRate}%)` : ""}</span>
                          <span className="text-right whitespace-nowrap min-w-[70px]">${gstAmount.toFixed(2)}</span>
                          <span />
                        </p>

                        {/* PST/RST/QST */}
                        <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                          <span>PST/RST/QST</span>
                          <span className="text-right whitespace-nowrap min-w-[70px]">$0.00</span>
                          <span />
                        </p>

                        {/* Order/Quote approx. */}
                        <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center">
                          <span>Order/Quote approx.</span>
                          <span className="text-right whitespace-nowrap min-w-[70px]">
                            ${grandTotal.toFixed(2)}
                          </span>
                          <span />
                        </p>

                        {/* Show paid amount if any payment has been made */}
                        {paidAmount > 0 && (
                          <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center text-[#6BAE41]">
                            <span>Paid</span>
                            <span className="text-right whitespace-nowrap min-w-[70px]">
                              -${paidAmount.toFixed(2)}
                            </span>
                            <span />
                          </p>
                        )}

                        {/* Show refunded amount if any refund has been processed */}
                        {refundedAmount > 0 && (
                          <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center text-red-500">
                            <span>Refunded</span>
                            <span className="text-right whitespace-nowrap min-w-[70px]">
                              +${refundedAmount.toFixed(2)}
                            </span>
                            <span />
                          </p>
                        )}

                        {/* Show balance due */}
                        <p className="grid grid-cols-[1fr_auto_100px] gap-x-4 items-center text-[20px] md:text-[24px] font-[500] border-t pt-2">
                          <span>
                            {(paidAmount > 0 || refundedAmount > 0) ? "Balance Due" : "Amount Due"}
                          </span>
                          <span className="text-right whitespace-nowrap min-w-[70px]">
                            ${Math.max(0, balanceDue).toFixed(2)}
                          </span>
                          <span />
                        </p>
                      </>
                    );
                  })()}
                  {userType !== "vendor" && orderData?.order_status === "Cancelled" && (
                    <div className="col-span-2 flex flex-col gap-3 w-full">
                      <Button
                        disabled
                        className="w-full rounded-[3px] h-[36px] border-[1px] text-[14px] font-[600] flex gap-[5px] justify-center items-center font-raleway bg-gray-300 text-gray-600 border-gray-300 cursor-not-allowed"
                      >
                        Cancelled
                      </Button>
                      <div className="p-3 bg-red-50 border border-red-200 rounded-[4px] text-red-700 text-[13px] flex items-center gap-2">
                        <span className="font-semibold">Notice:</span>
                        <span>This order has been cancelled. No further payment or edit actions can be taken.</span>
                      </div>
                    </div>
                  )}
                  {userType !== "vendor" && orderData?.order_status !== "Cancelled" && (
                    <div className="col-span-2 flex flex-col sm:flex-row gap-4 w-full">
                      {invoices.length > 0 ? (
                        <>
                          {/* If current user is a co-agent on any invoice, just show "Pay Now" */}
                          {invoices.some(inv => (inv.agent?.uuid === currentUser?.uuid || inv.agent_uuid === currentUser?.uuid) && inv.status !== 'paid') ? (
                            <Button
                              onClick={() => {
                                setInvoiceFilter("all");
                                setShowInvoicesModal(true);
                              }}
                              className={`w-full rounded-[3px] h-[32px] border-[1px] text-[14px] font-[600] flex gap-[5px] justify-center items-center hover:opacity-90 font-raleway`}
                              style={{
                                backgroundColor: roleSettings.pageTabColor,
                                color: "#FFFFFF",
                                borderColor: roleSettings.pageTabColor,
                              }}
                            >
                              Pay Now
                            </Button>
                          ) : (
                            <>
                              {invoices.some((inv) => inv.agent_type === "primary") && (
                                <Button
                                  onClick={() => {
                                    setInvoiceFilter("primary");
                                    setShowInvoicesModal(true);
                                  }}
                                  className={`w-full rounded-[3px] h-[32px] border-[1px] text-[14px] font-[600] flex gap-[5px] justify-center items-center hover:opacity-90 font-raleway`}
                                  style={{
                                    backgroundColor: roleSettings.pageTabColor,
                                    color: "#FFFFFF",
                                    borderColor: roleSettings.pageTabColor,
                                  }}
                                >
                                  {userType === "admin" ? "Pay Now" : "Pay Self"}
                                </Button>
                              )}
                              {invoices.some((inv) => inv.agent_type === "co-agent") && (
                                <Button
                                  onClick={() => {
                                    setInvoiceFilter("co-agent");
                                    setShowInvoicesModal(true);
                                  }}
                                  variant="outline"
                                  className={`w-full rounded-[3px] h-[32px] border-[1px] text-[14px] font-[600] flex gap-[5px] justify-center items-center hover:opacity-90 font-raleway bg-white`}
                                  style={{
                                    color: roleSettings.pageTabColor,
                                    borderColor: roleSettings.pageTabColor,
                                  }}
                                >
                                  Co-agent&apos;s Payment
                                </Button>
                              )}
                            </>
                          )}
                        </>
                      ) : (
                        orderData?.payment_status !== "PAID" && (
                          <Button
                            onClick={handlePaymentClick}
                            disabled={isPaymentLoading}
                            className={`w-full rounded-[3px] h-[32px] border-[1px] text-[14px] font-[600] flex gap-[5px] justify-center items-center hover:opacity-90 font-raleway`}
                            style={{
                              backgroundColor: roleSettings.pageTabColor,
                              color: "#FFFFFF",
                              borderColor: roleSettings.pageTabColor,
                            }}
                          >
                            {isPaymentLoading
                              ? "Processing..."
                              : `Make Payment $${calculatedBalanceDue.toFixed(2)}`}
                          </Button>
                        )
                      )}
                    </div>
                  )}
                </div>
                {userType !== "vendor" && showCancelButton && (
                  <div className="flex flex-col mt-[0px] w-full">
                    <Button
                      onClick={handleCancelClick}
                      disabled={isCancelLoading}
                      className="w-full rounded-[3px] h-[32px] border-[1px] text-[14px] font-[600] flex gap-[5px] justify-center items-center hover:opacity-90 font-raleway border-red-600 bg-red-600 hover:bg-red-500 text-white shadow-sm"
                    >
                      {isCancelLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        "Cancel Order"
                      )}
                    </Button>
                    <p className="text-[12px] text-red-600 mt-2 text-center">
                      Canceling an order cannot be undone. A cancellation fee may apply depending on the schedule.
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-[12px]">
                    <span className="text-[14px] font-[500]">Important Final Pricing Notice:</span> The amount shown above is an estimated quote.
                    Final billing is calculated post-service and may vary based on actual on-site measurements (square footage),
                    travel expenses, and any additional services requested during the shoot.
                    The final invoice will be generated and sent to you upon project completion.
                  </p>
                </div>

                {/* Danger Zone */}

              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

      </Accordion>
      )}

      <Dialog open={showInvoicesModal} onOpenChange={setShowInvoicesModal}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle
              className="text-xl font-bold uppercase"
              style={{ color: roleSettings.pageTabColor }}
            >
              {invoiceFilter === "primary"
                ? "Main Agent Invoices"
                : invoiceFilter === "co-agent"
                  ? "Co-agent Invoices"
                  : "Order Invoices"}
            </DialogTitle>
          </DialogHeader>

          <div className="py-2 grid gap-4">
            {invoicesLoading ? (
              <div className="flex justify-center p-4">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : (() => {
              const isCoAgentUser = userType === "agent" && isUserCoAgent(currentUser, userType);
              const filteredList = invoices.filter((inv) => {
                if (userType === "agent" && isVoidOrCancelled(inv.status)) {
                  return false;
                }
                if (isCoAgentUser) {
                  return (
                    inv.agent_type === "co-agent" ||
                    (currentUser?.uuid &&
                      (inv.agent?.uuid === currentUser.uuid ||
                        inv.agent_uuid === currentUser.uuid)) ||
                    (currentUser?.email &&
                      inv.agent?.email === currentUser.email)
                  );
                }
                return invoiceFilter === "all"
                  ? true
                  : inv.agent_type === invoiceFilter;
              });

              if (filteredList.length === 0) {
                if (transferSummary?.all_transferred) {
                  return (
                    <div className="rounded-[6px] border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-center text-sm text-indigo-900">
                      All of your invoices and services for this order have been
                      transferred to the main agent.
                    </div>
                  );
                }
                return (
                  <p
                    className="text-center italic"
                    style={{
                      color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 40%)`,
                    }}
                  >
                    No{" "}
                    {invoiceFilter === "primary"
                      ? "primary"
                      : invoiceFilter === "co-agent"
                        ? "co-agent"
                        : ""}{" "}
                    invoices found for this order.
                  </p>
                );
              }

              const renderInvoiceCard = (invoice: any) => {
                const status = (invoice.status || "unpaid").toUpperCase();
                let badgeBg = "#E06D5E"; // Unpaid
                if (status === "PAID") badgeBg = "#6BAE41";
                else if (status === "ISSUED") badgeBg = "#4A90E2";
                else if (status === "VOID") badgeBg = "#A0A0A0";
                else if (
                  status === "PARTIALLY_PAID" ||
                  status === "PARTIAL"
                )
                  badgeBg = "#F5A623";
                else if (status === "REFUNDED") badgeBg = "#D0021B";
                else if (status === "PARTIALLY_REFUNDED" || status === "PARTIAL_REFUNDED") badgeBg = "#D9534F";

                const splitPercentage =
                  invoice.split_details?.splits?.find(
                    (s: any) =>
                      s.email === invoice.agent?.email ||
                      s.agent_id === invoice.agent_id,
                  )?.percentage || null;

                return (
                  <div
                    key={invoice.uuid}
                    className="flex flex-col md:flex-row justify-between items-start md:items-center p-4 rounded border border-[#E4E4E4] gap-4"
                    style={{ backgroundColor: fieldBg }}
                  >
                    <div className="flex flex-col gap-1 w-full md:w-1/2">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span
                          className="font-[600] text-[16px]"
                          style={{ color: roleSettings.pageText }}
                        >
                          #{invoice.invoice_number || invoice.id}
                        </span>
                        <span
                          className="text-white px-2 py-0.5 rounded-full text-[10px] font-medium uppercase"
                          style={{ backgroundColor: badgeBg }}
                        >
                          {status.replace(/_/g, ' ')}
                        </span>
                        {invoice.agent_type && (
                          <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-gray-100 text-gray-600 uppercase border border-[#BBBBBB]">
                            {invoice.agent_type}{" "}
                            {splitPercentage ? `(${splitPercentage}%)` : ""}
                          </span>
                        )}
                        {(invoice.original_agent_id ||
                          invoice.transferred_at ||
                          invoice.original_agent) && (
                          <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-indigo-100 text-indigo-800 uppercase border border-indigo-300">
                            Transferred
                            {invoice.original_agent
                              ? ` from ${
                                  `${invoice.original_agent.first_name || ""} ${invoice.original_agent.last_name || ""}`.trim() ||
                                  invoice.original_agent.email
                                }`
                              : ""}
                          </span>
                        )}
                      </div>
                      <span
                        className="text-[12px]"
                        style={{
                          color: `color-mix(in srgb, ${roleSettings.pageText}, transparent 30%)`,
                        }}
                      >
                        Issued:{" "}
                        {new Date(invoice.issued_at).toLocaleDateString()}
                      </span>

                      {invoice.items && invoice.items.length > 0 && (
                        <div
                          className="mt-2 text-[12px] truncate opacity-80"
                          style={{ color: roleSettings.pageText }}
                        >
                          Services:{" "}
                          {invoice.items
                            .map((i: any) => i.description || "Service Item")
                            .join(", ")}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col md:flex-row items-start md:items-center gap-4 w-full md:w-auto">
                      <div className="flex flex-col md:items-end">
                        <span
                          className="text-[18px] font-bold"
                          style={{ color: roleSettings.pageText }}
                        >
                          ${parseFloat(invoice.total).toFixed(2)}
                        </span>
                        {parseFloat(invoice.paid_amount) > 0 && (
                          <span className="text-[12px] text-[#6BAE41]">
                            Paid: ${parseFloat(invoice.paid_amount).toFixed(2)}
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2 flex-wrap justify-start md:justify-end">
                        <Button
                          variant="outline"
                          onClick={() => {
                            setViewingInvoice(invoice);
                            setIsEditingInvoice(false);
                            setEditingInvoiceData(null);
                          }}
                          className="h-[32px] text-[12px] px-3 font-semibold hover:opacity-80 border"
                          style={{
                            borderColor: roleSettings.pageTabColor,
                            color: roleSettings.pageTabColor,
                          }}
                        >
                          View Document
                        </Button>
                        {userType === "admin" &&
                          !['paid', 'void', 'refunded'].includes((invoice.status || '').toLowerCase()) && (
                            <Button
                              variant="outline"
                              onClick={() => {
                                setViewingInvoice(invoice);
                                setEditingInvoiceData(JSON.parse(JSON.stringify(invoice)));
                                setIsEditingInvoice(true);
                              }}
                              className="h-[32px] text-[12px] px-3 font-semibold hover:opacity-80 border flex items-center"
                              style={{
                                borderColor: roleSettings.pageTabColor,
                                color: roleSettings.pageTabColor,
                              }}
                            >
                              <Edit2 className="mr-1.5 h-3.5 w-3.5" /> Edit
                            </Button>
                          )}
                        {status !== "PAID" && status !== "VOID" && status !== "REFUNDED" && status !== "PARTIALLY_REFUNDED" && (
                          currentUser?.uuid === (invoice.agent?.uuid || invoice.agent_uuid) ? (
                            <Button
                              onClick={() => {
                                setShowInvoicesModal(false);
                                handlePayInvoice(invoice);
                              }}
                              className="h-[32px] text-[12px] px-3 font-semibold text-white hover:opacity-90"
                              style={{
                                backgroundColor: roleSettings.pageTabColor,
                                borderColor: roleSettings.pageTabColor,
                              }}
                            >
                              Pay Now
                            </Button>
                          ) : (
                            <div className="flex gap-2">
                              {/* Admins always pay on behalf. Agents pay on behalf for co-agents. */}
                              {(userType === "admin" || (invoice.agent_type === "co-agent" && invoice.split_details)) && (
                                <Button
                                  onClick={() => {
                                    setShowInvoicesModal(false);
                                    handlePayInvoice(invoice, "on_behalf");
                                  }}
                                  className="h-[32px] text-[12px] px-3 font-semibold text-white hover:opacity-90"
                                  style={{
                                    backgroundColor: roleSettings.pageTabColor,
                                    borderColor: roleSettings.pageTabColor,
                                  }}
                                >
                                  Pay on Behalf
                                </Button>
                              )}
                              {/* Agents can pay self (take ownership) for any invoice. Admins cannot. */}
                              {userType !== "admin" && (
                                <Button
                                  onClick={() => {
                                    setShowInvoicesModal(false);
                                    handlePayInvoice(invoice, "self");
                                  }}
                                  className="h-[32px] text-[12px] px-3 font-semibold text-white hover:opacity-90"
                                  style={{
                                    backgroundColor: roleSettings.pageTabColor,
                                    borderColor: roleSettings.pageTabColor,
                                  }}
                                >
                                  Pay Self
                                </Button>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              };

              const hasCoAgentSplits = filteredList.some(
                (inv: any) =>
                  inv.agent_type === "co-agent" ||
                  inv.agent_type === "co_agent" ||
                  inv.is_co_agent ||
                  (inv.split_details?.splits && inv.split_details.splits.length > 1),
              );

              if (hasCoAgentSplits && !isCoAgentUser && invoiceFilter === "all") {
                const mainInvoices = filteredList.filter(
                  (inv: any) =>
                    inv.agent_type === "primary" ||
                    (!inv.split_details && inv.agent_type !== "co-agent" && inv.agent_type !== "co_agent"),
                );
                const coInvoices = filteredList.filter(
                  (inv: any) =>
                    inv.agent_type === "co-agent" ||
                    inv.agent_type === "co_agent" ||
                    inv.is_co_agent ||
                    (inv.split_details && inv.agent_type !== "primary"),
                );

                return (
                  <div className="pb-10">
                    <Accordion type="multiple" defaultValue={["main-agent-invoices", "co-agent-invoices"]} className="w-full space-y-4">
                      <AccordionItem value="main-agent-invoices" className="border border-[#CBD5E1] rounded-[6px] bg-white overflow-hidden shadow-sm">
                        <AccordionTrigger className="px-5 py-3.5 bg-[#E2E8F0] hover:bg-[#CBD5E1] border-b border-[#CBD5E1] text-slate-900 text-sm font-semibold uppercase tracking-wide">
                          <div className="flex items-center gap-2">
                            <span>Main Agent Invoices</span>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">
                              {mainInvoices.length}
                            </span>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-4 space-y-3">
                          {mainInvoices.length > 0 ? (
                            mainInvoices.map((inv: any) => renderInvoiceCard(inv))
                          ) : (
                            <p className="text-center italic text-gray-500 py-3 text-xs">No main agent invoices found.</p>
                          )}
                        </AccordionContent>
                      </AccordionItem>

                      {coInvoices.length > 0 && (
                        <AccordionItem value="co-agent-invoices" className="border border-[#93C5FD] rounded-[6px] bg-white overflow-hidden shadow-sm">
                          <AccordionTrigger className="px-5 py-3.5 bg-[#DBEAFE] hover:bg-[#BFDBFE] border-b border-[#BFDBFE] text-blue-950 text-sm font-semibold uppercase tracking-wide">
                            <div className="flex items-center gap-2">
                              <span>Co-Agent Invoices</span>
                              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-600 text-white">
                                {coInvoices.length}
                              </span>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="p-4 space-y-3">
                            {coInvoices.map((inv: any) => renderInvoiceCard(inv))}
                          </AccordionContent>
                        </AccordionItem>
                      )}
                    </Accordion>
                  </div>
                );
              }

              return (
                <div className="flex flex-col gap-4 pb-10">
                  {filteredList.map((invoice) => renderInvoiceCard(invoice))}
                </div>
              );
            })()}
          </div>
        </DialogContent>
      </Dialog>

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
        <DialogContent className="max-w-4xl w-[95vw] max-h-[90vh] flex flex-col rounded-[8px] p-0 font-alexandria overflow-hidden">
          {viewingInvoice && (
            <>
              <DialogHeader className="p-4 md:p-6 border-b border-[#E4E4E4] bg-white shrink-0">
                <DialogTitle className="flex flex-col md:flex-row items-start md:items-center w-full font-alexandria relative pr-8 md:pr-0">
                  <div className="flex flex-col items-start w-full md:w-auto">
                    <span className="text-[20px] md:text-[22px] font-[700] uppercase tracking-wide leading-none" style={{ color: roleSettings.pageTabColor }}>
                      Invoice
                    </span>
                    <span className="text-[13px] md:text-[15px] font-[500] text-gray-500 mt-1.5 break-all">
                      #{viewingInvoice?.invoice_number || viewingInvoice?.id}
                    </span>
                    {(viewingInvoice?.original_agent_id ||
                      viewingInvoice?.transferred_at ||
                      viewingInvoice?.original_agent) && (
                      <span className="mt-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-indigo-100 text-indigo-800 uppercase border border-indigo-300">
                        Transferred
                        {viewingInvoice?.original_agent
                          ? ` from ${
                              `${viewingInvoice.original_agent.first_name || ""} ${viewingInvoice.original_agent.last_name || ""}`.trim() ||
                              viewingInvoice.original_agent.email
                            }`
                          : ""}
                      </span>
                    )}
                  </div>

                  <div className={`flex w-full md:w-auto md:ml-auto md:items-center gap-2 mt-4 md:mt-0 md:pr-4 ${userType === 'admin' ? 'flex-row' : 'flex-col md:flex-row items-start'}`}>
                    {userType === "admin" &&
                      !['paid', 'void', 'refunded'].includes((viewingInvoice.status || '').toLowerCase()) && (
                        isEditingInvoice ? (
                          <div className="flex gap-2 w-full md:w-auto flex-1">
                            <Button
                              onClick={handleSaveInvoice}
                              disabled={isSavingInvoice}
                              className={`flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-white hover:brightness-90 hover:!text-white rounded-[6px] border-none w-full md:w-auto shadow-sm transition-all`}
                              style={{ backgroundColor: roleSettings.pageTabColor }}
                            >
                              {isSavingInvoice ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                                </>
                              ) : (
                                <>
                                  <Save className="mr-2 h-4 w-4" /> Save Changes
                                </>
                              )}
                            </Button>
                            <Button
                              onClick={() => {
                                setIsEditingInvoice(false);
                                setEditingInvoiceData(null);
                              }}
                              disabled={isSavingInvoice}
                              variant="outline"
                              className="flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold rounded-[6px] w-full md:w-auto shadow-sm transition-all bg-white hover:bg-gray-50"
                            >
                              <X className="mr-2 h-4 w-4" /> Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            onClick={() => {
                              setIsEditingInvoice(true);
                              setEditingInvoiceData(
                                JSON.parse(JSON.stringify(viewingInvoice))
                              );
                            }}
                            className={`flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-white hover:brightness-90 hover:!text-white rounded-[6px] border-none w-full md:w-auto shadow-sm transition-all flex items-center`}
                            style={{ backgroundColor: roleSettings.pageTabColor }}
                          >
                            <Edit2 className="mr-2 h-4 w-4" /> Edit Invoice
                          </Button>
                        )
                      )}

                    {!isEditingInvoice && userType === "admin" &&
                      ['paid', 'partially_refunded', 'partial_refunded'].includes((viewingInvoice.status || '').toLowerCase()) &&
                      (parseFloat(viewingInvoice.paid_amount || viewingInvoice.total || 0) - parseFloat(viewingInvoice.refunded_amount || 0)) > 0 && (
                        <Button
                          variant="outline"
                          onClick={() => setIsRefundModalOpen(true)}
                          className="flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-orange-600 border border-orange-200 hover:bg-orange-50 rounded-[6px] shadow-sm transition-all"
                        >
                          <RotateCcw className="mr-2 h-4 w-4" /> Refund
                        </Button>
                      )}
                    {!isEditingInvoice && userType === "admin" &&
                      !['paid', 'partially_paid', 'partial_paid'].includes((viewingInvoice.status || '').toLowerCase()) &&
                      parseFloat(viewingInvoice.paid_amount || '0') <= 0 && (
                        <Button
                          variant="outline"
                          onClick={() => setDeleteInvoiceModal({ open: true, invoice: viewingInvoice })}
                          className="flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-[6px] shadow-sm transition-all"
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> Delete Invoice
                        </Button>
                      )}
                    {!isEditingInvoice && userType !== "vendor" &&
                      viewingInvoice.status?.toUpperCase() !== "PAID" &&
                      viewingInvoice.status?.toUpperCase() !== "VOID" &&
                      viewingInvoice.status?.toUpperCase() !== "REFUNDED" &&
                      viewingInvoice.status?.toUpperCase() !== "PARTIALLY_REFUNDED" && (
                        currentUser?.uuid === (viewingInvoice.agent?.uuid || viewingInvoice.agent_uuid) ? (
                          <Button
                            onClick={() => {
                              handlePayInvoice(viewingInvoice);
                              setViewingInvoice(null);
                            }}
                            className={`flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-white hover:brightness-90 hover:!text-white rounded-[6px] ${userType}-bg hover-${userType}-bg border-none w-full md:w-auto shadow-sm transition-all`}
                            style={{ backgroundColor: roleSettings.pageTabColor }}
                          >
                            Pay Now
                          </Button>
                        ) : (
                          <div className="flex flex-row sm:flex-row gap-2 w-full md:w-auto flex-1">
                            {(userType === "admin" || (viewingInvoice.agent_type === "co-agent" && viewingInvoice.split_details)) && (
                              <Button
                                onClick={() => {
                                  handlePayInvoice(viewingInvoice, "on_behalf");
                                  setViewingInvoice(null);
                                }}
                                className={`flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-white hover:brightness-90 hover:!text-white rounded-[6px] ${userType}-bg hover-${userType}-bg border-none w-full md:w-auto shadow-sm transition-all`}
                                style={{ backgroundColor: roleSettings.pageTabColor }}
                              >
                                Pay on Behalf
                              </Button>
                            )}
                            {userType !== "admin" && (
                              <Button
                                onClick={() => {
                                  handlePayInvoice(viewingInvoice, "self");
                                  setViewingInvoice(null);
                                }}
                                className={`flex-1 h-[40px] md:h-[36px] px-2 md:px-6 text-[12px] md:text-[14px] font-semibold text-white hover:brightness-90 hover:!text-white rounded-[6px] ${userType}-bg hover-${userType}-bg border-none w-full md:w-auto shadow-sm transition-all`}
                                style={{ backgroundColor: roleSettings.pageTabColor }}
                              >
                                Pay Self
                              </Button>
                            )}
                          </div>
                        )
                      )}
                  </div>
                </DialogTitle>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-[#F9F9F9]">
                <div className="flex flex-col items-center">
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
              <DialogFooter className="border-t p-4 shrink-0 bg-white shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
                {isEditingInvoice ? (
                  <div className="flex gap-2 w-full sm:w-auto ml-auto">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setIsEditingInvoice(false);
                        setEditingInvoiceData(null);
                      }}
                      disabled={isSavingInvoice}
                      className="px-6 h-10 w-full sm:w-auto"
                    >
                      <X className="mr-2 h-4 w-4" /> Cancel
                    </Button>
                    <Button
                      onClick={handleSaveInvoice}
                      disabled={isSavingInvoice}
                      className="text-white hover:brightness-110 transition-all px-8 h-10 w-full sm:w-auto"
                      style={{ backgroundColor: roleSettings.pageTabColor }}
                    >
                      {isSavingInvoice ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                        </>
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" /> Save Changes
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  <Button 
                      onClick={() => {
                        setViewingInvoice(null);
                        setIsEditingInvoice(false);
                        setEditingInvoiceData(null);
                      }}
                      className="text-white hover:brightness-110 transition-all px-8 h-10 w-full sm:w-auto"
                      style={{ backgroundColor: roleSettings.pageTabColor }}
                  >
                      Close
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <RefundModal
        isOpen={isRefundModalOpen}
        onClose={() => setIsRefundModalOpen(false)}
        invoice={viewingInvoice}
        onSuccess={() => {
          fetchInvoices();
          refreshOrders();
        }}
      />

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
            onRefresh={refreshOrders}
          />
        </>
      )}

      {removeServiceModal.open && removeServiceModal.service && orderData?.uuid && (
        <RemoveServiceModal
          isOpen={removeServiceModal.open}
          onClose={() => setRemoveServiceModal({ open: false, service: null })}
          orderUuid={orderData.uuid}
          serviceUuid={removeServiceModal.service.uuid}
          serviceName={removeServiceModal.service.service?.name || removeServiceModal.service.optionName || "Service"}
          servicePrice={getDiscountedPrice(removeServiceModal.service) || getOriginalPrice(removeServiceModal.service)}
          onSuccess={() => {
            fetchInvoices();
            refreshOrders();
          }}
        />
      )}

      {deleteInvoiceModal.open && deleteInvoiceModal.invoice && (
        <DeleteInvoiceModal
          isOpen={deleteInvoiceModal.open}
          onClose={() => setDeleteInvoiceModal({ open: false, invoice: null })}
          invoice={deleteInvoiceModal.invoice}
          onSuccess={() => {
            setViewingInvoice(null);
            fetchInvoices();
            refreshOrders();
          }}
        />
      )}
    </div>
  );
}

export default Page;

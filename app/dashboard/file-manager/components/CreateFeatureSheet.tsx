import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Loader2, RotateCcw, FileText } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import React, {
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
  useMemo,
} from "react";
import { Order } from "../../orders/page";
import FeatureSheetThumbnail from "./FeatureSheetThumbnail";
import { HexColorPicker } from "react-colorful";

import { useFileManagerContext, initialFormData } from "../FileManagerContext";
import { useGlobalFileUpload } from "@/context/GlobalFileUploadContext";
import BcfpStandard from "./BcfpStandard";
import ConfirmationDialog from "@/components/ConfirmationDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import DownloadPdf from "./DownloadPdf";
import TabloidPdfGenerator from "./TabloidPdfGenerator";
// import BcfpStandard1 from "./BcfpStandard1";
import BcfpStandard2 from "./BcfpStandard2";
import BcfpStandard3 from "./BcfpStandard3";
import BcfpStandard4 from "./BcfpStandard4";
// import BcfpStandard5 from "./BcfpStandard5";
import BcfpStandard6 from "./BcfpStandard6";
import BcfpStandard7 from "./BcfpStandard7";
import BcfpStandard8 from "./BcfpStandard8";
import BcfpStandard9 from "./BcfpStandard9";
import BcfpStandard10 from "./BcfpStandard10";
import BcfpStandard11 from "./BcfpStandard11";
import BcfpStandard13 from "./BcfpStandard13";
import BcfpStandard14 from "./BcfpStandard14";
import BcfpStandard15 from "./BcfpStandard15";
import BcfpStandard16 from "./BcfpStandard16";
import BcfpStandard17 from "./BcfpStandard17";
import BcfpStandard18 from "./BcfpStandard18";
import BcfpStandard19 from "./BcfpStandard19";
import BcfpStandard20 from "./BcfpStandard20";
import BcfpStandard21 from "./BcfpStandard21";
import BcfpStandard22 from "./BcfpStandard22";
import BcfpStandard23 from "./BcfpStandard23";
import BcfpStandard24 from "./BcfpStandard24";
import { useAppContext } from "@/app/context/AppContext";
import { featureSheetService } from "../file-manager";
import {
  FeatureSheetResponse,
  FeatureSheetPayload,
  StyledTextField,
  getTemplateLabel,
  templateImages,
} from "../types/featureSheetTypes";
import CopyStylePopup from "./CopyStylePopup";
import PrintRequestModal from "./PrintRequestModal";
import { Printer } from "lucide-react";
import InvoicePaymentDialog from "./invoicePaymentDialog";
import UpgradeServicePopup from "./UpgradeServicePopup";
import { GetServices } from "../../orders/orders";
import { usePortalSettings } from "@/app/hooks/usePortalSettings";
import {
  FieldPanelProvider,
  useFieldPanel,
  closeFeatureSheetSidebars,
} from "./FieldPanelContext";

const formatPdfName = (
  name: string | undefined | null,
  index: number = 0,
): string => {
  if (!name) return `Custom Sheet ${index + 1}`;
  const trimmed = name.trim();

  // If standard template label exists (e.g. Flyer 1, Tabloid 1), return it
  const templateLabel = getTemplateLabel(trimmed);
  if (templateLabel && templateLabel !== trimmed && !trimmed.includes("-")) {
    return templateLabel;
  }

  // Check if string is a raw UUID (e.g. ab12b7c6-2983-4e27-aed4-29e08290690d) or long UUID key
  const isUuid =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
      trimmed,
    );
  if (isUuid || (trimmed.length > 25 && trimmed.includes("-"))) {
    return `Custom Sheet ${index + 1}`;
  }

  // If it's a PDF filename (e.g. "my_flyer.pdf"), clean it up
  if (trimmed.toLowerCase().endsWith(".pdf")) {
    const clean = trimmed.slice(0, -4).replace(/[-_]/g, " ").trim();
    if (clean) return clean;
  }

  return trimmed;
};

export const isTabloidTemplate = (
  templateKey: string | undefined | null,
): boolean => {
  if (!templateKey) return false;
  const found = templateImages.find(
    (t) => t.id === templateKey || t.url === templateKey,
  );
  if (found) {
    return found.type === "tabloid";
  }
  const keyLower = templateKey.toLowerCase();
  if (keyLower.includes("tabloid")) return true;
  if (
    [
      "bcfpstandard2",
      "bcfpstandard3",
      "bcfpstandard4",
      "bcfpstandard6",
      "bcfpstandard7",
      "bcfpstandard8",
      "bcfpstandard9",
      "bcfpstandard10",
      "bcfpstandard11",
      "bcfpstandard14",
      "bcfpstandard23",
      "bcfpstandard24",
    ].includes(keyLower)
  ) {
    return true;
  }
  return false;
};

export const getSheetDisplayName = (
  templateKey: string | undefined | null,
  isTabloidFallback?: boolean,
): string => {
  if (!templateKey) {
    return isTabloidFallback ? "Tabloid" : "Flyer";
  }
  const label = getTemplateLabel(templateKey);
  if (
    label &&
    (label.toLowerCase().includes("flyer") ||
      label.toLowerCase().includes("tabloid"))
  ) {
    return label;
  }
  const isTabloid =
    isTabloidFallback !== undefined
      ? isTabloidFallback
      : isTabloidTemplate(templateKey);
  return isTabloid ? "Tabloid" : "Flyer";
};
import FieldSidePanel from "./FieldSidePanel";
import DeletedFieldsPanel from "./DeletedFieldsPanel";

interface FeatureSheetComponentRef {
  exportToPayload: () => Promise<FeatureSheetPayload>;
  importFromPayload: (payload: FeatureSheetResponse) => void;
}

interface CreateFeatureSheetProps {
  orderData: Order | null;
  isReadonly?: boolean;
  previewSheetUuid?: string;
  onRefreshOrder?: () => Promise<void>;
  onOpenInvoice?: (
    serviceName?: string,
    orderServiceUuid?: string,
    featureSheetUuid?: string,
    featureSheetId?: number,
  ) => void;
}

export interface CreateFeatureSheetRef {
  handleSave: () => Promise<FeatureSheetResponse | void>;
}

/**
 * Thin consumer that reads FieldPanelContext and renders the right-side FieldSidePanel.
 * Must be rendered INSIDE a <FieldPanelProvider>.
 */
function FieldSidePanelConsumer({
  handleSaveFeatureSheet,
  isSaving,
  userType,
  saveButtonText,
}: {
  handleSaveFeatureSheet: () => Promise<FeatureSheetResponse | void>;
  isSaving: boolean;
  userType: string;
  saveButtonText?: string;
}) {
  const fieldPanel = useFieldPanel();
  if (!fieldPanel) return null;

  const { activeField, closePanel, updateActiveStyle } = fieldPanel;

  return (
    <FieldSidePanel
      isOpen={!!activeField}
      activeField={activeField}
      onStyleChange={updateActiveStyle}
      onSave={handleSaveFeatureSheet}
      isSaving={isSaving}
      onClose={closePanel}
      userType={userType}
      saveButtonText={saveButtonText}
    />
  );
}

export const getSheetBookingAndInvoiceStatus = (
  sheet: any,
  orderData: Order | null,
) => {
  if (!sheet || !orderData) {
    return {
      isBooked: false,
      paymentStatus: null,
      invoice: null,
      orderService: null,
    };
  }

  // 1. Find matching order service line item in orderData.services.
  //    Priority: direct feature_sheet_id / feature_sheet_uuid match first,
  //    then custom-string match, then isFS-only fallback.
  //    We intentionally do NOT gate on isFS first because the nested `service`
  //    object is not always hydrated (category.name may be missing), which
  //    would silently drop perfectly valid matches.
  const matchingOrderService = (orderData.services || []).find((os: any) => {
    const osFsId = os.feature_sheet_id || os.feature_sheet?.id;
    const osFsUuid = os.feature_sheet_uuid || os.feature_sheet?.uuid;

    // Direct ID match — most reliable, no isFS check needed
    if (osFsId && sheet.id && Number(osFsId) === Number(sheet.id)) return true;
    if (osFsUuid && sheet.uuid && osFsUuid === sheet.uuid) return true;

    // Custom string contains sheet UUID
    const customStr = (os.custom || "").toLowerCase();
    if (sheet.uuid && customStr.includes(sheet.uuid.toLowerCase())) return true;

    return false;
  });

  const isBackendRequested =
    Boolean(sheet.print_request) ||
    Boolean(sheet.is_print_requested) ||
    (Array.isArray(sheet.print_requests) && sheet.print_requests.length > 0);

  if (!matchingOrderService) {
    return {
      isBooked: isBackendRequested,
      paymentStatus: isBackendRequested ? "UNPAID" : null,
      invoice: null,
      orderService: null,
    };
  }

  // 2. Find matching invoice in orderData.invoices (or orderData invoices array)
  const matchingInvoice = (orderData as any).invoices?.find((inv: any) =>
    inv.items?.some(
      (item: any) =>
        item.order_service_id === matchingOrderService.id ||
        item.order_service?.id === matchingOrderService.id ||
        item.order_service?.uuid === matchingOrderService.uuid,
    ),
  );

  return {
    isBooked: true,
    paymentStatus:
      matchingOrderService.payment_status ||
      (matchingInvoice?.status === "paid" ? "PAID" : "UNPAID"),
    invoice: matchingInvoice || null,
    orderService: matchingOrderService,
  };
};

const CreateFeatureSheet = forwardRef<
  CreateFeatureSheetRef,
  CreateFeatureSheetProps
>(function CreateFeatureSheet(
  {
    orderData,
    isReadonly = false,
    previewSheetUuid,
    onRefreshOrder,
    onOpenInvoice,
  },
  ref,
) {
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [email, setEmail] = useState<string>("");
  const [linkedin, setLinkedin] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  // const [previewMode] = useState<"print" | "fit">("print");
  const {
    formData,
    setFormData,
    updateFormData,
    featureSheets,
    setFeatureSheets,
    filesData,
    setFilesData,
    restoreDetailFieldHandler,
    restoreAllDetailFieldsHandler,
  } = useFileManagerContext();
  const { userType } = useAppContext();
  const { allowPrintRequest } = usePortalSettings(!isReadonly);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isOpeningInvoice, setIsOpeningInvoice] = useState(false);
  const [openingInvoiceSheetUuid, setOpeningInvoiceSheetUuid] = useState<
    string | null
  >(null);
  const [isLocalhost, setIsLocalhost] = useState(false);

  useEffect(() => {
    const h = window.location.hostname;
    const isPrivateIp =
      /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
    setIsLocalhost(
      h === "localhost" ||
        h.endsWith(".localhost") ||
        h === "0.0.0.0" ||
        h === "::1" ||
        h.endsWith(".local") ||
        isPrivateIp,
    );
  }, []);

  useEffect(() => {
    const storedUserInfo = localStorage.getItem("userInfo");
    if (storedUserInfo) {
      try {
        setUserInfo(JSON.parse(storedUserInfo));
      } catch (e) {
        console.error("Failed to parse userInfo from localStorage", e);
      }
    }
  }, []);

  const [openColorPicker, setOpenColorPicker] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef1 = useRef<HTMLDivElement | null>(null);
  const lastLoadedSheetKeyRef = useRef<string | null>(null);
  const pendingImportPayloadRef = useRef<FeatureSheetResponse | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [realtorPreview, setRealtorPreview] = useState<string | null>(null);
  const realtorInputRef = useRef<HTMLInputElement | null>(null);
  const searchParams = useSearchParams();
  const listingId = searchParams.get("listingId");
  const [customPdf, setCustomPdf] = useState<{
    name: string;
    url: string;
  } | null>(null);
  const [uploadedPdfs, setUploadedPdfs] = useState<
    { name: string; url: string }[]
  >([]);
  const { startUpload } = useGlobalFileUpload();
  const [pdfViewerBlobUrl, setPdfViewerBlobUrl] = useState<string | null>(null);
  const [isLoadingPdfViewerBlob, setIsLoadingPdfViewerBlob] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "listing" | "tabloid" | "my_sheets"
  >("listing");
  const pdfSectionRef = useRef<HTMLDivElement>(null);

  const [agentSheets, setAgentSheets] = useState<FeatureSheetResponse[]>([]);
  const [loadingAgentSheets, setLoadingAgentSheets] = useState(false);
  const activeStandardRef = useRef<FeatureSheetComponentRef>(null);
  const [selectedSheetUuid, setSelectedSheetUuid] = useState<string | null>(
    null,
  );
  // Stable session instance key: only changes when user explicitly selects a different sheet/template, NOT on save
  const [sheetInstanceId, setSheetInstanceId] = useState<string>(
    () => "inst_" + Math.random().toString(36).substring(2, 9),
  );

  const currentSavedSheet = featureSheets.find(
    (s) => s.uuid === selectedSheetUuid,
  );
  const effectiveTemplateKey =
    selectedTemplate || currentSavedSheet?.template_key || "";
  const isCurrentTabloid =
    isTabloidTemplate(effectiveTemplateKey) ||
    (activeTab === "tabloid" && !effectiveTemplateKey);
  const lastSavedPayloadRef = useRef<FeatureSheetResponse | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [saveStageStatus, setSaveStageStatus] = useState<string | null>(null);
  const [copyStyleOpen, setCopyStyleOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [sheetToDelete, setSheetToDelete] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
  const [showAgain, setShowAgain] = useState(true);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const [printedSheetUuids, setPrintedSheetUuids] = useState<string[]>(() => {
    if (typeof window !== "undefined" && orderData?.uuid) {
      try {
        const saved = localStorage.getItem(`printed_sheets_${orderData.uuid}`);
        return saved ? JSON.parse(saved) : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== "undefined" && orderData?.uuid) {
      try {
        const saved = localStorage.getItem(`printed_sheets_${orderData.uuid}`);
        if (saved) {
          setPrintedSheetUuids(JSON.parse(saved));
        }
      } catch {
        // ignore JSON parse errors
      }
    }
  }, [orderData?.uuid]);

  const [claimedOrderServiceUuids, setClaimedOrderServiceUuids] = useState<
    string[]
  >([]);

  const handlePrintRequestSuccess = (
    sheetUuid: string,
    claimedServiceUuid?: string,
  ) => {
    if (!sheetUuid) return;
    if (claimedServiceUuid) {
      setClaimedOrderServiceUuids((prev) =>
        prev.includes(claimedServiceUuid)
          ? prev
          : [...prev, claimedServiceUuid],
      );
    }
    setPrintedSheetUuids((prev) => {
      if (prev.includes(sheetUuid)) return prev;
      const updated = [...prev, sheetUuid];
      if (typeof window !== "undefined" && orderData?.uuid) {
        localStorage.setItem(
          `printed_sheets_${orderData.uuid}`,
          JSON.stringify(updated),
        );
      }
      return updated;
    });
    // Refresh the order data so the new service record appears immediately
    onRefreshOrder?.();
  };

  const currentSheet = useMemo(() => {
    if (!selectedSheetUuid) return null;
    return featureSheets.find((s) => s.uuid === selectedSheetUuid) || null;
  }, [selectedSheetUuid, featureSheets]);

  const [isPublished, setIsPublished] = useState<boolean>(false);

  useEffect(() => {
    if (currentSheet) {
      setIsPublished(Boolean(currentSheet.is_published));
    } else {
      setIsPublished(false);
    }
  }, [currentSheet]);

  const isCurrentSheetPrinted = useMemo(() => {
    if (!selectedSheetUuid && !selectedTemplate) return false;

    if (currentSheet) {
      const statusInfo = getSheetBookingAndInvoiceStatus(
        currentSheet,
        orderData,
      );
      if (statusInfo.isBooked) return true;
    }

    if (selectedSheetUuid && printedSheetUuids.includes(selectedSheetUuid)) {
      return true;
    }

    return false;
  }, [
    currentSheet,
    selectedSheetUuid,
    selectedTemplate,
    printedSheetUuids,
    orderData,
  ]);

  const bookedFeatureSheetsService = useMemo(() => {
    if (!orderData?.services || !isCurrentSheetPrinted || !currentSheet)
      return null;
    const statusInfo = getSheetBookingAndInvoiceStatus(currentSheet, orderData);
    return statusInfo.orderService || null;
  }, [orderData, isCurrentSheetPrinted, currentSheet]);

  // Detect a pre-booked unpaired DIY service on this order matching the current template type
  const preBookedDIYService = useMemo(() => {
    if (!orderData?.services || isCurrentSheetPrinted) return null;
    const currentTemplateKey =
      selectedTemplate ||
      (currentSheet as any)?.template_key ||
      (currentSheet as any)?.template ||
      "";
    const matchingTemplate = templateImages.find(
      (t) =>
        t.id.toLowerCase() === currentTemplateKey.toLowerCase() ||
        t.url.toLowerCase() === currentTemplateKey.toLowerCase(),
    );
    const isTabloid =
      matchingTemplate?.type === "tabloid" ||
      currentTemplateKey.toLowerCase().includes("tabloid") ||
      (activeTab === "tabloid" && !currentTemplateKey);
    // Determine the expected service type based on the open template
    const targetType = isTabloid ? "tabloid" : "flyer";
    return (
      (orderData.services as any[]).find((os: any) => {
        const osFsId = os.feature_sheet_id || os.feature_sheet?.id;
        const osFsUuid = os.feature_sheet_uuid || os.feature_sheet?.uuid;
        const isClaimed = os.uuid && claimedOrderServiceUuids.includes(os.uuid);
        const hasNoSheet = !osFsId && !osFsUuid && !isClaimed;
        if (!hasNoSheet) return false;

        const sType = (os.service?.type || "").toLowerCase();
        const sName = (os.service?.name || os.custom || "").toLowerCase();
        const catName = (os.service?.category?.name || "").toLowerCase();

        const isPrintOrFS =
          catName === "print" ||
          catName === "feature_sheets" ||
          catName === "feature sheets" ||
          sName.includes("flyer") ||
          sName.includes("tabloid") ||
          sName.includes("feature sheet") ||
          sType === "flyer" ||
          sType === "tabloid";

        const matchesType =
          targetType === "tabloid"
            ? sType === "tabloid" || sName.includes("tabloid")
            : sType === "flyer" || (!sType && !sName.includes("tabloid"));

        return isPrintOrFS && matchesType;
      }) || null
    );
  }, [
    orderData,
    isCurrentSheetPrinted,
    selectedTemplate,
    currentSheet,
    activeTab,
    claimedOrderServiceUuids,
  ]);

  // Match booked DIY sheet services (flyer / tabloid) for the active browsing tab
  // so agents & admins can pay them even before a sheet is created or printed.
  const activeTabDIYServices = useMemo(() => {
    if (!orderData?.services || !Array.isArray(orderData.services)) return [];
    return (orderData.services as any[]).filter((os: any) => {
      const status = String(os.status || "").toLowerCase();
      if (status === "cancelled" || status === "canceled") return false;

      const sType = (os.service?.type || "").toLowerCase();
      const sName = (os.service?.name || os.custom || "").toLowerCase();
      // Only show DIY sheet services (flyer / tabloid) in the Feature Sheets tab;
      // design_and_print services already have their own dedicated tab.
      if (sType === "design_and_print") return false;
      const isDIY =
        sType === "flyer" ||
        sType === "tabloid" ||
        (!sType && (sName.includes("flyer") || sName.includes("tabloid")));
      if (!isDIY) return false;

      const isTabloidSvc = sType === "tabloid" || sName.includes("tabloid");
      if (activeTab === "tabloid") return isTabloidSvc;
      if (activeTab === "listing") return !isTabloidSvc;
      return true; // my_sheets shows both
    });
  }, [orderData, activeTab]);

  // Show the header payment bar for either a printed sheet's service OR a pre-booked DIY service
  const headerPaymentService = bookedFeatureSheetsService || preBookedDIYService;

  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [openingTabInvoiceUuid, setOpeningTabInvoiceUuid] = useState<string | null>(null);
  const [featureSheetsFullService, setFeatureSheetsFullService] = useState<
    any | null
  >(null);

  // Close all feature sheet sidebars whenever any modal opens
  useEffect(() => {
    if (
      isPrintModalOpen ||
      isPaymentModalOpen ||
      isUpgradeModalOpen ||
      confirmOpen ||
      copyStyleOpen
    ) {
      closeFeatureSheetSidebars();
    }
  }, [
    isPrintModalOpen,
    isPaymentModalOpen,
    isUpgradeModalOpen,
    confirmOpen,
    copyStyleOpen,
  ]);

  const handleOpenUpgradeModal = async () => {
    const targetBookedService = headerPaymentService;
    try {
      const token = localStorage.getItem("token") || "";
      const response = await GetServices(token);
      const servicesList = Array.isArray(response.data)
        ? response.data
        : Array.isArray(response)
          ? response
          : [];

      const currentTemplateKey =
        selectedTemplate ||
        (currentSheet as any)?.template_key ||
        (currentSheet as any)?.template ||
        "";
      const matchingTemplate = templateImages.find(
        (t) =>
          t.id.toLowerCase() === currentTemplateKey.toLowerCase() ||
          t.url.toLowerCase() === currentTemplateKey.toLowerCase(),
      );
      const isTabloid =
        matchingTemplate?.type === "tabloid" ||
        currentTemplateKey.toLowerCase().includes("tabloid") ||
        (activeTab === "tabloid" && !currentTemplateKey);
      const targetType = isTabloid ? "tabloid" : "flyer";

      // 1. If targetBookedService has a valid DIY service (not design_and_print), match it directly
      const bookedType = (
        (targetBookedService?.service as any)?.type || ""
      ).toLowerCase();
      const targetServiceUuid =
        bookedType !== "design_and_print"
          ? targetBookedService?.service?.uuid
          : undefined;
      const targetServiceId =
        bookedType !== "design_and_print"
          ? (targetBookedService?.service?.id ??
            targetBookedService?.service_id)
          : undefined;

      let fsService = servicesList.find(
        (s: any) =>
          (targetServiceUuid && s.uuid === targetServiceUuid) ||
          (targetServiceId &&
            (s.id === targetServiceId || s.uuid === String(targetServiceId))),
      );

      // 2. Match by category "Print" and type ("tabloid" vs "flyer")
      if (!fsService) {
        fsService = servicesList.find(
          (s: any) =>
            s.category?.name?.toLowerCase() === "print" &&
            s.type?.toLowerCase() === targetType,
        );
      }

      // 3. Fallback matching
      if (!fsService) {
        fsService = servicesList.find((s: any) => {
          const cat = s.category?.name?.toLowerCase() || "";
          const name = s.name?.toLowerCase() || "";
          const isPrintCat =
            cat === "print" ||
            cat === "feature_sheets" ||
            cat === "feature sheets";
          if (!isPrintCat) return false;
          if (targetType === "tabloid") {
            return (
              s.type?.toLowerCase() === "tabloid" || name.includes("tabloid")
            );
          } else {
            return (
              s.type?.toLowerCase() === "flyer" ||
              (!s.type &&
                !name.includes("tabloid") &&
                s.type !== "design_and_print")
            );
          }
        });
      }

      setFeatureSheetsFullService(
        fsService ||
          (bookedType !== "design_and_print"
            ? targetBookedService?.service
            : null),
      );
    } catch (e) {
      console.error("Failed to fetch full service options for upgrade:", e);
    }
    setIsUpgradeModalOpen(true);
  };

  const STORAGE_KEY_DELETE = "confirmation_dialog_delete_show_again";

  useEffect(() => {
    const savedDelete = localStorage.getItem(STORAGE_KEY_DELETE);
    if (savedDelete !== null) {
      setShowAgain(JSON.parse(savedDelete));
    }
  }, []);

  const [numPdfPages, setNumPdfPages] = useState(1);
  const [currentPreviewPage, setCurrentPreviewPage] = useState(1);
  const isScrollingRef = useRef(false);

  // Tabloid Preview Mode states (Edit mode vs Preview mode)
  const [previewMode, setPreviewMode] = useState<"edit" | "preview">(
    isReadonly ? "preview" : "edit",
  );
  const [previewZoom, setPreviewZoom] = useState(isReadonly ? 0.55 : 1.0);
  const [showGuide, setShowGuide] = useState(isReadonly ? false : true);
  const [showBleed, setShowBleed] = useState(isReadonly ? false : true);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const startPanPos = useRef({ x: 0, y: 0 });
  const previewContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isReadonly) {
      setPreviewMode("preview");
      setShowGuide(false);
      setShowBleed(false);
      setPreviewZoom(0.55);
    }
  }, [isReadonly]);

  const handlePanMouseDown = (e: React.MouseEvent) => {
    // Only respond to left click (0) or middle click (1)
    if (e.button !== 0 && e.button !== 1) return;

    const isMiddleClick = e.button === 1;

    if (previewMode === "preview") {
      // Read-Only Preview Mode: left or middle drag anywhere pans the canvas
      setIsPanning(true);
      startPanPos.current = {
        x: e.clientX - panOffset.x,
        y: e.clientY - panOffset.y,
      };
      return;
    }

    // Interactive Edit Mode:
    const target = e.target as HTMLElement;
    const isInsidePdfSection =
      target && (target.id === "pdf-section" || target.closest("#pdf-section"));

    // Alt + Drag (e.altKey) or Middle Click explicitly activates canvas panning even over the sheet
    const isAltPan = e.altKey && e.button === 0;

    if (isMiddleClick || isAltPan || !isInsidePdfSection) {
      setIsPanning(true);
      startPanPos.current = {
        x: e.clientX - panOffset.x,
        y: e.clientY - panOffset.y,
      };
      if (isAltPan) {
        e.preventDefault();
      }
    }
  };

  const handlePanMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPanOffset({
      x: e.clientX - startPanPos.current.x,
      y: e.clientY - startPanPos.current.y,
    });
  };

  const handlePanMouseUp = () => {
    setIsPanning(false);
  };

  // Ctrl / Cmd + Mouse Wheel canvas zooming listener (attached to window with passive: false to prevent browser whole-page zoom)
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.08 : -0.08;
        setPreviewZoom((prev) => {
          const nextZoom = Number((prev + delta).toFixed(2));
          return Math.min(3.0, Math.max(0.25, nextZoom));
        });
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", handleWheel);
    };
  }, []);

  const resetPanAndZoom = () => {
    setPreviewZoom(isReadonly ? 0.55 : 1.0);
    setPanOffset({ x: 0, y: 0 });
  };

  const scrollToPage = (pageNumber: number) => {
    const pages = document.querySelectorAll(".pdf-page");
    const targetPage = pages[pageNumber - 1] as HTMLElement;
    const container = previewContainerRef.current;
    if (targetPage && container) {
      isScrollingRef.current = true;

      const containerRect = container.getBoundingClientRect();
      const targetRect = targetPage.getBoundingClientRect();
      const relativeTop =
        targetRect.top - containerRect.top + container.scrollTop;

      container.scrollTo({
        top: Math.max(0, relativeTop - 20),
        behavior: "smooth",
      });

      setCurrentPreviewPage(pageNumber);

      setTimeout(() => {
        isScrollingRef.current = false;
      }, 800);
    }
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (isScrollingRef.current) return;

        let mostVisiblePage = -1;
        let maxRatio = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio > maxRatio) {
            maxRatio = entry.intersectionRatio;
            const allPages = Array.from(document.querySelectorAll(".pdf-page"));
            mostVisiblePage = allPages.indexOf(entry.target) + 1;
          }
        });

        if (mostVisiblePage !== -1) {
          setCurrentPreviewPage((prev) =>
            prev !== mostVisiblePage ? mostVisiblePage : prev,
          );
        }
      },
      {
        threshold: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
      },
    );

    const intervalId = setInterval(() => {
      const pages = document.querySelectorAll(".pdf-page");
      pages.forEach((p) => observer.observe(p));
      if (pages.length > 0) {
        setNumPdfPages((prev) => (prev !== pages.length ? pages.length : prev));
      }
    }, 500);

    return () => {
      clearInterval(intervalId);
      observer.disconnect();
    };
  }, []);

  // Snap pdf-section height to multiples of 11in (1056px) for full page rendering
  useEffect(() => {
    const el = pdfSectionRef.current;
    if (!el) return;

    const resizeObserver = new ResizeObserver(() => {
      // Temporarily clear minHeight to measure true scrollHeight
      el.style.minHeight = "11in";

      // Use setTimeout to allow DOM to recalculate after resetting minHeight
      setTimeout(() => {
        if (!el) return;
        const pages = el.querySelectorAll(".pdf-page");
        const isExplicitPage = pages.length > 0;
        let numPages;

        if (isExplicitPage) {
          numPages = pages.length;
        } else {
          const contentHeight = el.scrollHeight;
          const pHeight = 1056; // 11 inches at 96dpi
          numPages = Math.max(1, Math.ceil(contentHeight / pHeight));
        }

        if (numPages !== numPdfPages) {
          setNumPdfPages(numPages);
        }
      }, 0);
    });

    resizeObserver.observe(el);

    return () => resizeObserver.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTemplate]);

  const handleToggleShowAgain = () => {
    const newValue = !showAgain;
    setShowAgain(newValue);
    localStorage.setItem(STORAGE_KEY_DELETE, JSON.stringify(newValue));
  };

  const handleDeleteFeatureSheet = async (uuid: string) => {
    const targetSheet = featureSheets.find((s) => s.uuid === uuid);
    const deleteLabel = getSheetDisplayName(
      targetSheet?.template_key,
      isTabloidTemplate(targetSheet?.template_key),
    );
    const isTab = isTabloidTemplate(targetSheet?.template_key);
    try {
      await featureSheetService.deleteFeatureSheet(uuid);
      setFeatureSheets((prev) => prev.filter((s) => s.uuid !== uuid));
      if (selectedSheetUuid === uuid) {
        setSelectedSheetUuid(null);
        setSelectedTemplate("");
      }
      updateFormData({
        ...initialFormData,
        avatar_url: orderData?.agent.avatar_url || "",
        AvatarfileName: orderData?.agent.avatar || "",
        images: {},
        imageScales: {},
        imagePositions: {},
        imageRotations: {},
        fieldPositions: {},
        deletedDetailFields: [],
        deletedStandardFieldIds: [],
      });
      toast.success(`${deleteLabel} deleted successfully!`);
    } catch (error) {
      console.error("Error deleting sheet:", error);
      toast.error(`Failed to delete ${isTab ? "tabloid" : "flyer"}.`);
    } finally {
      setSheetToDelete(null);
      setConfirmOpen(false);
    }
  };

  const [isDownloading, setIsDownloading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [safeZone] = useState<boolean>(false);

  const handleDownload = async (
    withBleed: boolean,
    useSafeZone: boolean = safeZone,
  ) => {
    // Force HMR reload to pull updated DownloadPdf.js logic
    setIsDownloading(true);
    try {
      const propertyAddress = orderData?.property_address || "Property";
      const templateLabel =
        getTemplateLabel(selectedTemplate) || selectedTemplate;
      const bleedSuffix = withBleed ? "_With_Bleed" : "_No_Bleed";
      const fileName = `${propertyAddress.replace(/[/\\?%*:|"<>]/g, "-")}_${templateLabel}${bleedSuffix}.pdf`;

      const currentTemplate = templateImages.find(
        (t) => t.id === selectedTemplate,
      );
      const isTabloid = currentTemplate?.type === "tabloid";

      if (isTabloid) {
        await TabloidPdfGenerator(
          "pdf-section",
          fileName,
          withBleed,
          useSafeZone,
        );
      } else {
        const paperSize = { width: 8.5, height: 11 }; // Default Letter
        await DownloadPdf(
          "pdf-section",
          fileName,
          withBleed,
          paperSize,
          useSafeZone,
        );
      }
    } catch (error) {
      console.error("Download failed:", error);
      toast.error("Failed to generate PDF. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  // Helper to get thumbnail URLs with fallback
  const getThumbnailUrls = (templateKey: string): string[] => {
    if (!templateKey || typeof templateKey !== "string") {
      return ["/featuresheetimage1.png"];
    }

    // Special case for the base template which doesn't have a BcfpStandard.png
    if (templateKey === "BCFPStandard") {
      return ["/featuresheetimage1.png"];
    }

    const template = templateImages.find((t) => t.id === templateKey) as any;
    if (template?.pages && template.pages.length > 0) {
      return template.pages;
    }

    let fallbackUrl = "";
    if (template?.url) {
      fallbackUrl = `/${template.url}.png`;
    } else {
      // Fallback: convert BCFPStandardX to BcfpStandardX.png
      const normalizedKey = templateKey.replace("BCFP", "Bcfp");
      fallbackUrl = `/${normalizedKey}.png`;
    }

    if (template?.type === "listing" || template?.type === "tabloid") {
      return [fallbackUrl, fallbackUrl];
    }
    return [fallbackUrl];
  };

  const triggerRealtorInput = () => {
    realtorInputRef.current?.click();
  };

  const handleRealtorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setRealtorPreview(URL.createObjectURL(file));
    }
  };

  const saveFeatureSheetInternal = async (
    publishStatus: boolean,
    options?: { isPublishToggle?: boolean },
  ): Promise<FeatureSheetResponse | undefined> => {
    // Blur any active element (StyledInput) so any in-progress text edits commit immediately
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }

    const wasUnsaved = !selectedSheetUuid;
    setIsSaving(true);
    setSaveStageStatus(
      options?.isPublishToggle
        ? publishStatus
          ? wasUnsaved
            ? `Saving & publishing ${isCurrentTabloid ? "tabloid" : "flyer"}...`
            : `Publishing ${isCurrentTabloid ? "tabloid" : "flyer"}...`
          : `Unpublishing ${isCurrentTabloid ? "tabloid" : "flyer"}...`
        : `Saving ${isCurrentTabloid ? "tabloid" : "flyer"} & media...`,
    );
    try {
      if (activeStandardRef.current) {
        const payload = await activeStandardRef.current.exportToPayload();
        payload.is_published = publishStatus;

        let result: FeatureSheetResponse;
        if (selectedSheetUuid) {
          result = await featureSheetService.updateFeatureSheet(
            selectedSheetUuid,
            payload,
          );
          // Update local state list
          setFeatureSheets((prev) =>
            prev.map((s) => (s.uuid === selectedSheetUuid ? result : s)),
          );
        } else {
          result = await featureSheetService.uploadFeatureSheet(payload);
          // Set lastLoadedSheetKeyRef BEFORE updating selectedSheetUuid to prevent remount effect from clobbering state
          lastLoadedSheetKeyRef.current = `${selectedTemplate}_${result.uuid}`;
          // Add to local state list
          setFeatureSheets((prev) => [...prev, result]);
          setSelectedSheetUuid(result.uuid);
        }

        setIsPublished(Boolean(result.is_published ?? publishStatus));
        lastLoadedSheetKeyRef.current = `${selectedTemplate}_${result.uuid}`;
        lastSavedPayloadRef.current = result;
        setHasUnsavedChanges(false);

        // Immediately update active standard component with server state & processing slots
        if (activeStandardRef.current?.importFromPayload) {
          activeStandardRef.current.importFromPayload(result);
        }

        // Update processing image status if any variant is being generated in background
        const hasProcessing = result.images?.some(
          (img) =>
            img.is_processing === true ||
            (img.source === "upload" && !img.file_path && !img.url),
        );
        if (hasProcessing) {
          setSaveStageStatus("Saved · Optimizing print media in background...");
          setTimeout(() => setSaveStageStatus(null), 4000);
        } else {
          setSaveStageStatus(null);
        }

        const savedTemplateKey =
          result.template_key ||
          selectedTemplate ||
          currentSavedSheet?.template_key ||
          "";
        const savedLabel = getSheetDisplayName(
          savedTemplateKey,
          isCurrentTabloid,
        );
        if (options?.isPublishToggle) {
          toast.success(
            publishStatus
              ? wasUnsaved
                ? `${savedLabel} saved and published to public tour!`
                : `${savedLabel} published to public tour!`
              : `${savedLabel} unpublished from public tour.`,
          );
        } else {
          toast.success(`${savedLabel} saved successfully!`);
        }
        return result;
      } else {
        setSaveStageStatus(null);
        toast.error(
          "Save functionality is not available for this template yet.",
        );
      }
    } catch (error) {
      console.error(
        `Error ${options?.isPublishToggle ? "updating publish status for" : "saving"} ${isCurrentTabloid ? "tabloid" : "flyer"}:`,
        error,
      );
      setSaveStageStatus(null);
      toast.error(
        options?.isPublishToggle
          ? "Failed to update publish status."
          : `Failed to save ${isCurrentTabloid ? "tabloid" : "flyer"}. Please try again.`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublish = async (newStatus: boolean) => {
    if (isSaving) return;
    await saveFeatureSheetInternal(newStatus, { isPublishToggle: true });
  };

  const handleSaveFeatureSheet = async (): Promise<
    FeatureSheetResponse | undefined
  > => {
    return saveFeatureSheetInternal(isPublished);
  };

  /** Revert to the last saved payload or clean initial state */
  const handleDiscardChanges = () => {
    if (!lastSavedPayloadRef.current) {
      toast.info("No saved state to revert to.");
      return;
    }
    if (activeStandardRef.current?.importFromPayload) {
      activeStandardRef.current.importFromPayload(lastSavedPayloadRef.current);
      setHasUnsavedChanges(false);
      toast.success("Reverted to last saved version.");
    }
  };

  /**
   * Test Helper: Fill whole sheet's fields with appropriate text according to that property
   */
  const handleAutoFillTestData = () => {
    try {
      const prop = orderData?.property;
      const agent = orderData?.agent;

      // Price
      const rawPrice = prop?.listing_price
        ? String(prop.listing_price).trim()
        : "";
      const priceFormatted = rawPrice
        ? rawPrice.startsWith("$")
          ? rawPrice
          : `${rawPrice}`
        : "$1,498,000";

      // Agent Info
      const agentName =
        `${agent?.first_name || ""} ${agent?.last_name || ""}`.trim() ||
        "Sarah Jenkins";
      const agentEmail = agent?.email || "sarah.jenkins@realtyexecutives.com";
      const agentPhone = agent?.primary_phone || "604.555.0199";
      const company = agent?.company_name || "Prestige Real Estate Group";

      // Address Fields
      const rawStreet =
        prop?.address ||
        (orderData as any)?.property_address?.split(",")[0] ||
        "16405 100 Avenue Northwest";
      let streetAddress = rawStreet.trim();
      let suiteNumber = prop?.suite ? String(prop.suite).trim() : "101";
      const mlsNumber = prop?.mls_number
        ? String(prop.mls_number).trim()
        : "0000-0000";

      // Detect suite prefix in address
      const suiteMatch = streetAddress.match(
        /^(?:#\s*|suite\s*|unit\s*)?(\d+[A-Za-z]?)\s*[-–—]\s*(.*)$/i,
      );
      if (suiteMatch) {
        if (!suiteNumber || suiteNumber === "101") suiteNumber = suiteMatch[1];
        streetAddress = suiteMatch[2].trim();
      }

      // Check 2-number vs 1-number
      const twoNumMatch = streetAddress.match(
        /^(\d+[A-Za-z]?)\s+(\d+(?:st|nd|rd|th|[A-Za-z])?)\s+(.+)$/i,
      );
      const oneNumMatch = streetAddress.match(/^(\d+[A-Za-z]?)\s+(.+)$/);
      let parsedCode = mlsNumber;
      let parsedStreetNum = "100";
      let parsedStreetName = "Avenue Northwest";

      if (twoNumMatch) {
        parsedCode = twoNumMatch[1];
        parsedStreetNum = twoNumMatch[2];
        parsedStreetName = twoNumMatch[3];
      } else if (oneNumMatch) {
        parsedStreetNum = oneNumMatch[1];
        parsedStreetName = oneNumMatch[2];
      } else {
        parsedStreetNum = "";
        parsedStreetName = streetAddress;
      }

      const cityParts: string[] = [];
      if (prop?.city) cityParts.push(String(prop.city).trim());
      if (prop?.province) cityParts.push(String(prop.province).trim());
      if (prop?.country && prop.country !== "CA" && prop.country !== "Canada")
        cityParts.push(String(prop.country).trim());
      if (prop?.postal_code) cityParts.push(String(prop.postal_code).trim());
      let cityLineFormatted = cityParts.join(", ") || "Edmonton, AB T5P 4Y2";
      cityLineFormatted = cityLineFormatted
        .replace(/,\s*(?:CA|Canada)\s*,?/gi, ", ")
        .replace(/,\s*,+/g, ", ")
        .trim();

      const isListing = [
        "BCFPStandard13",
        "BCFPStandard15",
        "BCFPStandard16",
        "BCFPStandard17",
        "BCFPStandard18",
        "BCFPStandard19",
        "BCFPStandard20",
        "BCFPStandard21",
        "BCFPStandard22",
      ].includes(selectedTemplate || "");

      const suiteVal = !suiteNumber || suiteNumber === "0" ? "" : suiteNumber;

      // Specs
      const bedrooms = prop?.bedrooms ? String(prop.bedrooms).trim() : "4";
      const bathrooms = prop?.bathrooms ? String(prop.bathrooms).trim() : "3.5";
      const sqft = prop?.square_footage
        ? String(prop.square_footage).trim()
        : "2,850";
      const builtYear = prop?.year_constructed
        ? String(prop.year_constructed).trim()
        : "2021";
      const propDescription =
        prop?.description?.trim() ||
        "Exquisite contemporary home crafted with meticulous attention to detail. Featuring an expansive open floor plan, soaring ceilings, chef-inspired kitchen with premium quartz island, and seamless indoor-outdoor living.";

      const filesApiUrl = process.env.NEXT_PUBLIC_FILES_API_URL || "";
      const tourImageUrls: string[] = Array.isArray(filesData?.files)
        ? filesData.files
            .filter((f: any) => {
              if (!f || f.is_deleted) return false;
              const typeStr = String(f.type || "").toLowerCase();
              const nameStr = String(f.name || f.file_path || "");
              return (
                typeStr === "photo" ||
                typeStr.startsWith("image/") ||
                /\.(jpg|jpeg|png|webp|gif|bmp|avif)$/i.test(nameStr)
              );
            })
            .map(
              (f: any) =>
                f.variant_urls?.print ||
                f.variant_urls?.landing ||
                f.thumbnail_url ||
                f.url ||
                (f.file_path && filesApiUrl
                  ? `${filesApiUrl}/${f.file_path}`
                  : null),
            )
            .filter((u: any): u is string => typeof u === "string" && u.length > 0)
        : [];

      const hasAgentLogo = Boolean(
        (agent as any)?.company_logo_url ||
          (agent as any)?.company_logo ||
          (agent as any)?.logo_url ||
          (agent as any)?.logo ||
          (orderData as any)?.property?.realtor_logo ||
          (orderData as any)?.realtor_logo ||
          (orderData as any)?.organization?.company_logo_url ||
          (orderData as any)?.organization?.logo_url ||
          (orderData as any)?.organization?.company_logos_urls?.[0] ||
          (agent as any)?.avatar_url,
      );

      const logoSlotsForTemplate =
        selectedTemplate === "BCFPStandard11" && hasAgentLogo
          ? new Set(["image1", "image3"])
          : new Set<string>();

      const autoFilledImageMap: Record<string, string> = {};
      const autoFilledImagesPayload: Array<{
        id: number;
        uuid: string;
        slot: string;
        url: string;
      }> = [];

      if (tourImageUrls.length > 0) {
        let photoIdx = 0;
        for (let i = 1; i <= 20; i++) {
          const slot = `image${i}`;
          if (logoSlotsForTemplate.has(slot)) continue;
          const url = tourImageUrls[photoIdx % tourImageUrls.length];
          autoFilledImageMap[slot] = url;
          autoFilledImagesPayload.push({
            id: i,
            uuid: `autofill-${slot}`,
            slot,
            url,
          });
          photoIdx++;
        }
      }

      const testPayload: any = {
        id: 0,
        uuid: selectedSheetUuid || "test-uuid",
        order_id: orderData?.uuid || "",
        type: "template",
        template_key: selectedTemplate,
        uploaded_by: "admin",
        content: {
          offeredAtPrice: { value: priceFormatted },
          realtorName: { value: agentName },
          realtorTitle: { value: "Personal Real Estate Corporation" },
          companyName: { value: company },
          emailLink: { value: agentEmail },
          phoneNumber: { value: agentPhone },
          contactLabel: { value: isListing ? "CONTACT:" : "Call Direct:" },
          contactInfo: { value: `${agentPhone} | ${agentEmail}` },
          propertyNotesTitle: { value: isListing ? suiteVal : streetAddress },
          propertyNotesDescription: { value: propDescription },
          expandedDetail1Title: { value: "BY-LAW RESTRICTIONS:" },
          expandedDetail1Description: {
            value: "Pets Allowed w/Rest., Rentals Allowed (Min 30 Days)",
          },
          expandedDetail2Title: { value: "MAINT. FEES:" },
          expandedDetail2Description: { value: "$485.00" },
          expandedDetail3Title: { value: "MAINT. FEES INCLUDE:" },
          expandedDetail3Description: {
            value:
              "Caretaker, Gardening, Garbage Pickup, Management, Recreation Facility, Water",
          },
          expandedDetail4Title: { value: "FEATURES INCLUDED:" },
          expandedDetail4Description: {
            value:
              "Air Conditioning, ClthWsh/Dryr/Frdg/Stve/DW, Microwave, Security",
          },
          keyHighlightLabel: { value: "SITE INFLUENCES:" },
          keyHighlights: {
            value: [
              "Central Location",
              "Golf Course Nearby",
              "Marina Nearby",
              "Private Setting",
              "Recreation Nearby",
              "Shopping Nearby",
            ],
          },
          otherDetails: {
            bedroom: { value: bedrooms },
            bathroom: { value: bathrooms },
            sqft: { value: sqft },
            builtYear: { value: builtYear },
            amount: { value: priceFormatted },
            number: { value: agentPhone },
            phone: { value: agentPhone },
            phoneLabel: { value: isListing ? "Phone:" : "PHONE:" },
            emailLabel: { value: isListing ? "Email:" : "EMAIL:" },
            contactLabel: { value: isListing ? "CONTACT:" : "Call Direct:" },
            addressCode: { value: parsedCode },
            mlsNumber: { value: parsedCode },
            roadName: { value: isListing ? suiteVal : streetAddress },
            cityLine: { value: cityLineFormatted },
            suite: { value: suiteVal },
            propertyName: { value: company },
            headline: { value: "EXCEPTIONAL ARCHITECTURAL MASTERPIECE" },
            amenities: {
              value:
                "Clubhouse, Exercise Centre, In Suite Laundry, Storage, Swirlpool/Hot Tub",
            },
            view: {
              value: "Panoramic City, Water & North Shore Mountain Views",
            },
            byLawRestrictions: {
              value: "Pets Allowed w/Rest., Rentals Allowed (Min 30 Days)",
            },
            maintFees: { value: "$485.00" },
            maintenanceFees: { value: "$485.00" },
            maintFeesInclude: {
              value:
                "Caretaker, Gardening, Garbage Pickup, Management, Recreation Facility, Water",
            },
            maintenanceFeesInclude: {
              value:
                "Caretaker, Gardening, Garbage Pickup, Management, Recreation Facility, Water",
            },
            featuresIncluded: {
              value:
                "Air Conditioning, ClthWsh/Dryr/Frdg/Stve/DW, Microwave, Security",
            },
            siteInfluences: {
              value:
                "Central Location, Golf Course Nearby, Marina Nearby, Private Setting, Recreation Nearby, Shopping Nearby",
            },
            roadLabelBefore: { value: parsedStreetNum },
            roadLabelAfter: { value: parsedStreetName },
            addressHash: { value: "#" },
            page2AddressHash: { value: "#" },
            disclaimerText: {
              value:
                "All information deemed reliable but not guaranteed and should be independently verified. All properties are subject to prior sale, change or withdrawal. Neither listing broker(s) nor BC Floor Plans shall be responsible for any typographical errors, misinformation, misprints and shall be held totally harmless.",
            },
            _leftDetailFields: [
              {
                id: "byLawRestrictions",
                title: "BY-LAW RESTRICTIONS:",
                value: "Pets Allowed w/Rest., Rentals Allowed (Min 30 Days)",
              },
              { id: "maintFees", title: "MAINT. FEES:", value: "$485.00" },
              {
                id: "maintFeesInclude",
                title: "MAINT. FEES INCLUDE:",
                value:
                  "Caretaker, Gardening, Garbage Pickup, Management, Recreation Facility, Water",
              },
              {
                id: "featuresIncluded",
                title: "FEATURES INCLUDED:",
                value:
                  "Air Conditioning, ClthWsh/Dryr/Frdg/Stve/DW, Microwave, Security",
              },
            ],
            _rightDetailFields: [
              {
                id: "siteInfluences",
                title: "SITE INFLUENCES:",
                value:
                  "Central Location, Golf Course Nearby, Marina Nearby, Private Setting, Recreation Nearby, Shopping Nearby",
              },
              {
                id: "amenities",
                title: "AMENITIES:",
                value:
                  "Clubhouse, Exercise Centre, In Suite Laundry, Storage, Swirlpool/Hot Tub",
              },
              {
                id: "view",
                title: "VIEW:",
                value: "Panoramic City, Water & North Shore Mountain Views",
              },
            ],
          },
        },
        images: autoFilledImagesPayload,
      };

      // 1. Update active component
      if (activeStandardRef.current?.importFromPayload) {
        activeStandardRef.current.importFromPayload(testPayload);
      }

      // 2. Update context state
      updateFormData({
        title: priceFormatted,
        amount: priceFormatted,
        fullName: agentName,
        realtorName: agentName,
        email: agentEmail,
        phone: agentPhone,
        number: agentPhone,
        propertyName: company,
        roadName: isListing ? suiteVal : streetAddress,
        cityLine: cityLineFormatted,
        suite: suiteVal,
        addressCode: parsedCode,
        mlsNumber: parsedCode,
        bedroom: bedrooms,
        bathroom: bathrooms,
        sqft: sqft,
        builtYear: builtYear,
        description: propDescription,
        byLawRestrictions:
          "Pets Allowed w/Rest., Rentals Allowed (Min 30 Days)",
        maintenanceFees: "$485.00",
        maintenanceFeesInclude:
          "Caretaker, Gardening, Garbage Pickup, Management, Recreation Facility, Water",
        featuresIncluded:
          "Air Conditioning, ClthWsh/Dryr/Frdg/Stve/DW, Microwave, Security",
        siteInfluences:
          "Central Location, Golf Course Nearby, Marina Nearby, Private Setting, Recreation Nearby, Shopping Nearby",
        amenities:
          "Clubhouse, Exercise Centre, In Suite Laundry, Storage, Swirlpool/Hot Tub",
        view: "Panoramic City, Water & North Shore Mountain Views",
        headline: "EXCEPTIONAL ARCHITECTURAL MASTERPIECE",
        roadLabelBefore: parsedStreetNum,
        roadLabelAfter: parsedStreetName,
        disclaimerText:
          "All information deemed reliable but not guaranteed and should be independently verified. All properties are subject to prior sale, change or withdrawal. Neither listing broker(s) nor BC Floor Plans shall be responsible for any typographical errors, misinformation, misprints and shall be held totally harmless.",
        ...(Object.keys(autoFilledImageMap).length > 0
          ? { images: autoFilledImageMap }
          : {}),
      });

      setHasUnsavedChanges(true);
      toast.success("Sheet auto-filled with property test data!");
    } catch (err) {
      console.error("Error auto-filling test data:", err);
      toast.error("Failed to auto-fill test data.");
    }
  };

  /**
   * Apply style properties from a source sheet to the currently open sheet.
   * Only the `style` object of each StyledTextField is applied.
   * Content `value` fields are left completely untouched.
   */
  const handleApplyStyle = async (sourceSheet: FeatureSheetResponse) => {
    try {
      if (!activeStandardRef.current) {
        toast.error("No template is open to apply style to.");
        return;
      }

      // 1. Extract styles from the chosen source sheet
      const { contentStyles, imageStyles } =
        featureSheetService.extractStylesFromContent(sourceSheet);

      // 2. Get the current sheet's full payload (inc. its own values)
      const currentPayload = await activeStandardRef.current.exportToPayload();

      // 3. Merge: replace only the `style` on each field, keep the `value`
      const mergedContent = { ...(currentPayload.content || {}) };
      for (const key of Object.keys(contentStyles)) {
        // Handle nested styles in otherDetails
        if (key.startsWith("otherDetails.")) {
          const subKey = key.split(".")[1];
          if (!mergedContent.otherDetails)
            (mergedContent as any).otherDetails = {};
          const details = mergedContent.otherDetails as Record<string, any>;
          const existingField = details[subKey];

          if (
            existingField &&
            typeof existingField === "object" &&
            "value" in existingField
          ) {
            details[subKey] = {
              ...(existingField as StyledTextField),
              style: contentStyles[key],
            };
          } else {
            details[subKey] = {
              value: typeof existingField === "string" ? existingField : "",
              style: contentStyles[key],
            };
          }
          continue;
        }

        const existingField = mergedContent[key];
        if (
          existingField &&
          typeof existingField === "object" &&
          "value" in existingField
        ) {
          mergedContent[key] = {
            ...(existingField as StyledTextField),
            style: contentStyles[key],
          } as any;
        } else {
          // Field doesn't exist in current sheet yet — add with its value + source style
          mergedContent[key] = {
            value: typeof existingField === "string" ? existingField : "",
            style: contentStyles[key],
          } as any;
        }
      }

      // 4. Build a merged payload to hand to importFromPayload
      const mergedPayload: FeatureSheetResponse = {
        ...sourceSheet, // carry over metadata shape
        id: 0, // placeholder — won't be saved
        uuid: selectedSheetUuid || "",
        order_id: currentPayload.order_uuid,
        type: currentPayload.type || "template",
        template_key: currentPayload.template_key || selectedTemplate,
        uploaded_by: currentPayload.uploaded_by || "admin",
        content: mergedContent as FeatureSheetResponse["content"],
        // Keep current images but apply source image scales/positions
        images: sourceSheet.images.map((img) => ({
          ...img,
          meta: {
            ...img.meta,
            scale: imageStyles[img.slot]?.scale ?? img.meta?.scale ?? 1,
            position: imageStyles[img.slot]?.position ??
              img.meta?.position ?? { x: 0, y: 0 },
          },
        })),
      };

      console.log("[CopyStyle] merged content:", mergedPayload.content);

      // 5. Push into the active template component
      activeStandardRef.current.importFromPayload(mergedPayload);

      const sourceLabel =
        getSheetDisplayName(
          sourceSheet.template_key,
          isTabloidTemplate(sourceSheet.template_key),
        ) || sourceSheet.template_key;
      toast.success(`Style copied from ${sourceLabel}!`);
    } catch (err) {
      console.error("[CopyStyle] Failed to apply style:", err);
      toast.error("Failed to apply style. Please try again.");
    }
  };

  const handleMySheetClick = async (sheet: FeatureSheetResponse) => {
    if (sheet.type === "pdf") {
      const key = sheet.template_key || sheet.uuid;
      handleTemplateChange(key);
      setSelectedSheetUuid(sheet.uuid);
      const pdfUrl =
        sheet.url ||
        featureSheetService.buildStorageUrl(sheet.pdf_url) ||
        featureSheetService.buildStorageUrl(sheet.pdf_path) ||
        ((sheet as any).pdf_s3_key
          ? featureSheetService.buildStorageUrl((sheet as any).pdf_s3_key)
          : "");
      setCustomPdf({
        name: key,
        url: pdfUrl || "",
      });
      return;
    }

    if (!selectedTemplate) {
      // Open the template
      handleTemplateChange(sheet.template_key);
      // Wait for the component to mount and then apply style
      // We use a small delay to ensure the template component ref is ready
      setTimeout(() => {
        handleApplyStyle(sheet);
      }, 300);
    } else {
      // Already have a template open, just apply style
      handleApplyStyle(sheet);
    }
  };

  useImperativeHandle(ref, () => ({
    handleSave: handleSaveFeatureSheet,
  }));

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const triggerLogoInput = () => {
    logoInputRef.current?.click();
  };

  useEffect(() => {
    if (orderData) {
      setFormData((prev) => ({
        ...prev,
        avatar_url: orderData.agent.avatar_url,
        AvatarfileName: orderData.agent.avatar,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderData]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        event.target instanceof Node &&
        !wrapperRef.current.contains(event.target)
      ) {
        setOpenColorPicker(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside1(event: MouseEvent) {
      if (
        wrapperRef1.current &&
        event.target instanceof Node &&
        !wrapperRef1.current.contains(event.target)
      ) {
        // setOpenColorPicker1(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside1);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside1);
    };
  }, []);

  // Silent background polling for processing images in feature sheets (every 10 seconds)
  const hasProcessingSheetImages = useMemo(() => {
    return featureSheets.some((sheet) =>
      sheet.images?.some(
        (img) =>
          img.is_processing === true ||
          (img.source === "upload" && !img.file_path && !img.url),
      ),
    );
  }, [featureSheets]);

  useEffect(() => {
    if (!orderData?.uuid || isReadonly) return;

    let pollingInterval: NodeJS.Timeout | null = null;

    const checkAndPollSheets = async () => {
      try {
        const response = await featureSheetService.getFeatureSheetsByOrder(
          orderData.uuid,
        );
        const dataArray = Array.isArray(response)
          ? response
          : (response as unknown as { data: FeatureSheetResponse[] }).data ||
            [];

        if (dataArray.length > 0) {
          setFeatureSheets(dataArray);

          const pdfSheets = dataArray
            .filter((sheet) => sheet.type === "pdf")
            .map((sheet) => ({
              name: sheet.template_key,
              url: featureSheetService.buildStorageUrl(sheet.pdf_url) || "",
            }));
          setUploadedPdfs(pdfSheets);

          // If the active sheet is in this order and finished processing any media, silently update resolved URLs
          // Only update if an existing saved sheet is currently selected and loaded (never overwrite a fresh sheet)
          const activeSheet = selectedSheetUuid
            ? dataArray.find((s) => s.uuid === selectedSheetUuid)
            : null;

          if (activeSheet && activeStandardRef.current?.importFromPayload) {
            // Update lastSavedPayloadRef with latest server state
            lastSavedPayloadRef.current = activeSheet;
            // Silent sync without destroying text state
            activeStandardRef.current.importFromPayload(activeSheet);
          }
        }
      } catch (error) {
        console.error("Error polling feature sheets:", error);
      }
    };

    // Initial fetch
    checkAndPollSheets();

    // Setup 10-second polling interval if any images are processing
    if (hasProcessingSheetImages) {
      pollingInterval = setInterval(checkAndPollSheets, 10000);
    }

    return () => {
      if (pollingInterval) clearInterval(pollingInterval);
    };
  }, [
    orderData?.uuid,
    isReadonly,
    hasProcessingSheetImages,
    selectedSheetUuid,
    selectedTemplate,
    setFeatureSheets,
    setUploadedPdfs,
  ]);

  useEffect(() => {
    const fetchAgentSheets = async () => {
      if (activeTab !== "my_sheets" || isReadonly) return;
      setLoadingAgentSheets(true);
      try {
        const response = await featureSheetService.getFeatureSheetsByAgent();
        // Filter to only include template sheets (not raw PDF uploads)
        const templateSheets = response.filter((s) => s.type === "template");
        setAgentSheets(templateSheets);
      } catch (error) {
        console.error("Error fetching agent feature sheets:", error);
        toast.error("Failed to load your saved sheets.");
      } finally {
        setLoadingAgentSheets(false);
      }
    };

    fetchAgentSheets();
  }, [activeTab, isReadonly]);

  // Force load the specific sheet if previewSheetUuid is provided or in readonly mode
  useEffect(() => {
    if (featureSheets.length > 0 && !selectedSheetUuid) {
      if (previewSheetUuid) {
        const sheet = featureSheets.find((s) => s.uuid === previewSheetUuid);
        if (sheet) {
          setSelectedTemplate(sheet.template_key || sheet.uuid);
          setSelectedSheetUuid(sheet.uuid);
          return;
        }
      }
      if (isReadonly && featureSheets.length > 0) {
        setSelectedTemplate(
          featureSheets[0].template_key || featureSheets[0].uuid,
        );
        setSelectedSheetUuid(featureSheets[0].uuid);
      }
    }
  }, [isReadonly, featureSheets, selectedSheetUuid, previewSheetUuid]);

  // Load data into formData when selectedTemplate or selectedSheetUuid changes
  useEffect(() => {
    if (!selectedTemplate) {
      lastLoadedSheetKeyRef.current = null;
      return;
    }

    const currentKey = `${selectedTemplate}_${selectedSheetUuid || "new"}`;

    const sheetData = selectedSheetUuid
      ? featureSheets.find((s) => s.uuid === selectedSheetUuid)
      : featureSheets.find((s) => s.template_key === selectedTemplate);

    if (sheetData) {
      // Prevent repeated re-imports if this sheet is already loaded into the active editor
      if (lastLoadedSheetKeyRef.current === currentKey) {
        return;
      }
      lastLoadedSheetKeyRef.current = currentKey;
      pendingImportPayloadRef.current = sheetData;
      setSheetInstanceId("inst_" + Math.random().toString(36).substring(2, 9));
      lastSavedPayloadRef.current = sheetData || null;
      setHasUnsavedChanges(false);

      console.log("Loading data for template:", selectedTemplate, sheetData);
      if (sheetData.type === "pdf") {
        const resolvedUrl =
          sheetData.url ||
          featureSheetService.buildStorageUrl(sheetData.pdf_url) ||
          featureSheetService.buildStorageUrl(sheetData.pdf_path) ||
          ((sheetData as any).pdf_s3_key
            ? featureSheetService.buildStorageUrl((sheetData as any).pdf_s3_key)
            : "");
        if (resolvedUrl) {
          setCustomPdf({
            name: sheetData.template_key || sheetData.uuid,
            url: resolvedUrl,
          });
        }
      } else {
        setCustomPdf(null);
      }
      const state = featureSheetService.parsePayloadToState(sheetData);

      const rawOther =
        (sheetData.content?.otherDetails as Record<string, any>) || {};
      const restoredDeletedDetail =
        rawOther._deletedDetailFields ||
        rawOther.deletedDetailFields ||
        state.deletedDetailFields ||
        [];
      const restoredDeletedStandard =
        rawOther._deletedStandardFieldIds ||
        rawOther.deletedStandardFieldIds ||
        state.deletedStandardFieldIds ||
        [];

      const restoredFieldStyles =
        (state as any).fieldStyles ||
        (sheetData.content as any)?.fieldStyles ||
        (rawOther as any)?.fieldStyles ||
        {};
      const restoredFieldPositions =
        (state as any).fieldPositions ||
        (sheetData.content as any)?.fieldPositions ||
        (rawOther as any)?.fieldPositions ||
        {};

      updateFormData({
        ...state,
        siteInfluences: (state.siteInfluences as string) || "",
        grossTaxes: (state.grossTaxes as string) || "",
        featuresIncluded: (state.featuresIncluded as string) || "",
        images: state.images || {},
        imageScales: state.imageScales || {},
        imagePositions: state.imagePositions || {},
        imageRotations: state.imageRotations || {},
        fieldPositions: restoredFieldPositions,
        fieldStyles: restoredFieldStyles,
        deletedDetailFields: restoredDeletedDetail,
        deletedStandardFieldIds: restoredDeletedStandard,
      });

      if (activeStandardRef.current?.importFromPayload) {
        activeStandardRef.current.importFromPayload(sheetData);
        pendingImportPayloadRef.current = null;
      }
    } else if (selectedSheetUuid) {
      // Saved sheet UUID is set, but featureSheets list hasn't updated in state closure yet — DO NOT WIPE FORM DATA!
      return;
    } else {
      if (lastLoadedSheetKeyRef.current === currentKey) {
        return;
      }
      lastLoadedSheetKeyRef.current = currentKey;
      pendingImportPayloadRef.current = null;
      setSheetInstanceId("inst_" + Math.random().toString(36).substring(2, 9));
      lastSavedPayloadRef.current = sheetData || null;
      setHasUnsavedChanges(false);

      // If no selectedSheetUuid and no saved sheet data, reset to clean initialFormData with dual branding if co-agents exist
      const primaryAgentName =
        `${orderData?.agent?.first_name || ""} ${orderData?.agent?.last_name || ""}`.trim();
      const rawCo =
        (orderData as any)?.co_agents ||
        (orderData as any)?.property?.co_agents ||
        (orderData as any)?.coagents;
      let coList: any[] = [];
      if (Array.isArray(rawCo)) coList = rawCo;
      else if (typeof rawCo === "string") {
        try {
          const p = JSON.parse(rawCo);
          if (Array.isArray(p)) coList = p;
        } catch {}
      }
      const coNames = coList
        .map(
          (c: any) =>
            c.name || `${c.first_name || ""} ${c.last_name || ""}`.trim(),
        )
        .filter(Boolean);
      const combinedAgentNames =
        coNames.length > 0
          ? `${primaryAgentName} & ${coNames.join(" & ")}`
          : primaryAgentName || initialFormData.fullName;

      setFormData({
        ...initialFormData,
        fullName: combinedAgentNames,
        realtorName: combinedAgentNames,
        avatar_url: orderData?.agent.avatar_url || "",
        AvatarfileName: orderData?.agent.avatar || "",
        images: {},
        imageScales: {},
        imagePositions: {},
        imageRotations: {},
        fieldPositions: {},
        deletedDetailFields: [],
        deletedStandardFieldIds: [],
      });
      if (!selectedTemplate || selectedTemplate.startsWith("BCFPStandard")) {
        setCustomPdf(null);
      }
    }
  }, [
    selectedTemplate,
    selectedSheetUuid,
    featureSheets,
    updateFormData,
    setFormData,
    orderData,
  ]);

  // Apply pending saved sheet payload after the new sheetInstanceId mounts
  useEffect(() => {
    if (
      pendingImportPayloadRef.current &&
      activeStandardRef.current?.importFromPayload
    ) {
      const payloadToImport = pendingImportPayloadRef.current;
      pendingImportPayloadRef.current = null;
      activeStandardRef.current.importFromPayload(payloadToImport);
    }
  }, [sheetInstanceId, selectedTemplate, selectedSheetUuid]);

  // Fetch PDF with authentication header to bypass 403 Forbidden on protected storage URLs
  useEffect(() => {
    let currentBlobUrl: string | null = null;
    let isCancelled = false;

    const currentSheet =
      featureSheets.find((s) => s.uuid === selectedSheetUuid) ||
      featureSheets.find((s) => s.template_key === selectedTemplate);

    const isPdf =
      currentSheet?.type === "pdf" ||
      customPdf !== null ||
      (selectedTemplate && !selectedTemplate.startsWith("BCFPStandard"));

    if (!isPdf) {
      setPdfViewerBlobUrl(null);
      setIsLoadingPdfViewerBlob(false);
      return;
    }

    const rawUrl =
      customPdf?.url ||
      currentSheet?.url ||
      uploadedPdfs.find((p) => p.name === selectedTemplate)?.url ||
      (currentSheet
        ? featureSheetService.buildStorageUrl(currentSheet.pdf_url) ||
          featureSheetService.buildStorageUrl(currentSheet.pdf_path) ||
          ((currentSheet as any).pdf_s3_key
            ? featureSheetService.buildStorageUrl(
                (currentSheet as any).pdf_s3_key,
              )
            : null)
        : null);

    if (!rawUrl) {
      setPdfViewerBlobUrl(null);
      setIsLoadingPdfViewerBlob(false);
      return;
    }

    // If it's already a local blob URL or data URL, use it directly
    if (rawUrl.startsWith("blob:") || rawUrl.startsWith("data:")) {
      setPdfViewerBlobUrl(rawUrl);
      setIsLoadingPdfViewerBlob(false);
      return;
    }

    // Fetch PDF securely with Authorization Bearer token to eliminate 403 Forbidden
    const loadPdfBlob = async () => {
      setIsLoadingPdfViewerBlob(true);
      try {
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("token") || ""
            : "";
        const headers: Record<string, string> = {};
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
        const response = await fetch(rawUrl, { headers });
        if (!response.ok) {
          throw new Error(`Failed to load PDF (${response.status})`);
        }
        const blob = await response.blob();
        if (isCancelled) return;
        const pdfBlob = new Blob([blob], { type: "application/pdf" });
        currentBlobUrl = URL.createObjectURL(pdfBlob);
        setPdfViewerBlobUrl(currentBlobUrl);
      } catch (err) {
        console.error("Error loading PDF blob with auth:", err);
        if (!isCancelled) {
          setPdfViewerBlobUrl(rawUrl);
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingPdfViewerBlob(false);
        }
      }
    };

    loadPdfBlob();

    return () => {
      isCancelled = true;
      if (currentBlobUrl) {
        URL.revokeObjectURL(currentBlobUrl);
      }
    };
  }, [
    selectedTemplate,
    selectedSheetUuid,
    customPdf,
    featureSheets,
    uploadedPdfs,
  ]);

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!orderData?.uuid) {
      toast.error("No order data available. Cannot upload PDF.");
      return;
    }

    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token") || ""
          : "";

      // Trigger global uploading media popup overlay
      const uploadItem = {
        file,
        type: "pdf",
        service_id: orderData.uuid,
      };

      startUpload({
        token,
        orderUuid: orderData.uuid,
        files: [uploadItem],
        links: [],
        droppedMarkers: [],
        delay: 1000,
        transition: "fade-in",
        selectedAudioTrack: "none",
        changedFiles: [],
        isUpdate: false,
        showToast: false,
      });

      const localUrl = URL.createObjectURL(file);

      // Upload to S3 and create feature sheet record via presigned URL workflow
      const newSheet = await featureSheetService.uploadPdfFeatureSheet(
        orderData.uuid,
        file,
        (userType as "admin" | "agent" | "vendor") || "admin",
      );

      const storageUrl =
        newSheet.url ||
        featureSheetService.buildStorageUrl(newSheet.pdf_url) ||
        featureSheetService.buildStorageUrl(newSheet.pdf_path) ||
        localUrl;

      // Update the UI with the new sheet
      const pdfData = {
        name: newSheet.template_key || file.name,
        url: storageUrl,
      };
      setCustomPdf(pdfData);
      setSelectedTemplate(newSheet.template_key || file.name);
      setUploadedPdfs((prev) => {
        const exists = prev.find(
          (pdf) => pdf.name === (newSheet.template_key || file.name),
        );
        if (!exists) return [...prev, pdfData];
        return prev;
      });
      setFeatureSheets((prev) => [...prev, newSheet]);
      setSelectedSheetUuid(newSheet.uuid);

      toast.success(
        `PDF ${isCurrentTabloid ? "tabloid" : "flyer"} uploaded successfully!`,
      );
    } catch (error) {
      console.error("Error uploading PDF feature sheet:", error);
      toast.error("Failed to upload PDF. Please try again.");
    } finally {
    }
  };
  const handleTemplateChange = (template: string) => {
    if (!template) return;

    const savedSheet = featureSheets.find(
      (s) => s.template_key === template || s.uuid === template,
    );

    const effectiveKey = savedSheet
      ? savedSheet.template_key || savedSheet.uuid
      : template;

    setSelectedTemplate(effectiveKey);

    if (savedSheet) {
      setSelectedSheetUuid(savedSheet.uuid);
      if (savedSheet.type === "pdf") {
        const pdfUrl =
          savedSheet.url ||
          featureSheetService.buildStorageUrl(savedSheet.pdf_url) ||
          featureSheetService.buildStorageUrl(savedSheet.pdf_path) ||
          ((savedSheet as any).pdf_s3_key
            ? featureSheetService.buildStorageUrl(
                (savedSheet as any).pdf_s3_key,
              )
            : "");
        setCustomPdf({
          name: effectiveKey,
          url: pdfUrl || "",
        });
      }
    } else {
      setSelectedSheetUuid(null);
      // Reset form data for new template
      setFormData({
        ...initialFormData,
        avatar_url: orderData?.agent.avatar_url || "",
        AvatarfileName: orderData?.agent.avatar || "",
        images: {},
        imageScales: {},
        imagePositions: {},
        imageRotations: {},
        fieldPositions: {},
        deletedDetailFields: [],
        deletedStandardFieldIds: [],
      });
    }

    if (template !== "BCFPStandard" && !template.startsWith("BCFPStandard")) {
      const pdf = uploadedPdfs.find((pdf) => pdf.name === template);
      if (pdf) {
        setCustomPdf(pdf);
      } else if (savedSheet && savedSheet.type === "pdf") {
        const fallbackUrl =
          savedSheet.url ||
          featureSheetService.buildStorageUrl(savedSheet.pdf_url) ||
          featureSheetService.buildStorageUrl(savedSheet.pdf_path) ||
          ((savedSheet as any).pdf_s3_key
            ? featureSheetService.buildStorageUrl(
                (savedSheet as any).pdf_s3_key,
              )
            : "") ||
          "";
        setCustomPdf({
          name: effectiveKey,
          url: fallbackUrl,
        });
      }
    } else {
      setCustomPdf(null);
    }
  };

  const pdfSectionWidth = isCurrentTabloid
    ? previewMode === "preview"
      ? showBleed
        ? "17.25in"
        : "17in"
      : showBleed
        ? "calc(17.25in * 0.55)"
        : "calc(17in * 0.55)"
    : showBleed
      ? "8.75in"
      : "8.5in";

  const pdfSectionStyle: React.CSSProperties = {
    width: "max-content",
    minWidth: pdfSectionWidth,
    minHeight: `${numPdfPages * 11}in`,
    position: "relative",
    backgroundColor: "transparent",
    fontFamily: "'Alexandria', sans-serif",
  };

  return (
    <FieldPanelProvider>
      <FieldSidePanelConsumer
        handleSaveFeatureSheet={handleSaveFeatureSheet}
        isSaving={isSaving}
        userType={userType as string}
        saveButtonText={isCurrentTabloid ? "Save Tabloid" : "Save Flyer"}
      />
      <>
        <div className="w-full h-auto">
          {!isReadonly && (
            <div className="flex justify-between h-[60px] items-center bg-[#E4E4E4] px-4">
              <div className="flex gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      disabled={isDownloading}
                      className={`flex items-center justify-center gap-2 px-4 py-2 text-[13px] w-[164px] h-[32px] transition-colors ${userType}-bg text-white rounded-[6px] font-[500] disabled:opacity-50`}
                    >
                      {isDownloading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        "Download PDF"
                      )}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-[220px]">
                    <DropdownMenuItem
                      onClick={() => handleDownload(false, false)}
                      className="cursor-pointer"
                    >
                      Download (No Bleed)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleDownload(true, false)}
                      className="cursor-pointer"
                    >
                      Download (With Bleed)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Safe Zone Toggle Toolbar Button */}
                {/* <button
                type="button"
                onClick={() => setSafeZone(!safeZone)}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 text-[13px] h-[32px] transition-colors border-2 rounded-[6px] font-[500] ${
                  safeZone
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                }`}
                title="Toggle 0.25-inch safe zone for PDF export"
              >
                <Shield className="w-3.5 h-3.5" />
                Safe Zone:{" "}
                <span className="font-bold">{safeZone ? "ON" : "OFF"}</span>
              </button> */}

                {/* Copy Style button — only visible when a template is open */}
                {selectedTemplate && (
                  <button
                    type="button"
                    onClick={() => setCopyStyleOpen(true)}
                    className={`flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] h-[32px] transition-colors border-2 ${userType}-border ${userType}-text bg-white rounded-[6px] font-[500] hover:opacity-80`}
                  >
                    Copy Style
                  </button>
                )}

                {allowPrintRequest &&
                  (userType === "agent" || userType === "admin") &&
                  selectedTemplate &&
                  selectedSheetUuid &&
                  !isCurrentSheetPrinted && (
                    <>
                      {preBookedDIYService && (
                        <div
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-medium border ${
                            preBookedDIYService.payment_status?.toUpperCase() ===
                            "PAID"
                              ? "bg-green-50 border-green-300 text-green-700"
                              : "bg-amber-50 border-amber-300 text-amber-700"
                          }`}
                        >
                          <Printer className="w-3 h-3" />
                          {preBookedDIYService.payment_status?.toUpperCase() ===
                          "PAID"
                            ? "Pre-booked (paid) — attach only"
                            : "Pre-booked (unpaid) — attach & pay"}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsPrintModalOpen(true)}
                        className={`flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] h-[32px] transition-colors border-2 ${userType}-border ${userType}-text bg-white rounded-[6px] font-[500] hover:bg-gray-50`}
                      >
                        <Printer className="w-4 h-4" />
                        {preBookedDIYService
                          ? "Attach & Send Print Request"
                          : "Send Print Request"}
                      </button>
                    </>
                  )}
              </div>
              <div className="text-center">
                <div
                  className={`text-[16px] font-alexandria font-bold ${userType}-text`}
                >
                  Feature Sheets
                </div>
              </div>
              <div className="flex gap-3 items-center">
                {/* Publish Check Toggle - Top Right Header (only visible when a sheet is open) */}
                {selectedTemplate && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleTogglePublish(!isPublished)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-1.5 text-[13px] h-[32px] font-semibold rounded-[6px] border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                      isPublished
                        ? "bg-cyan-50 text-cyan-700 border-cyan-300 hover:bg-cyan-100 shadow-2xs"
                        : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                    }`}
                    title={
                      selectedSheetUuid
                        ? "Toggle publish status for public tour"
                        : "Save and publish sheet to public tour"
                    }
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isPublished
                          ? "bg-cyan-500 animate-pulse"
                          : "bg-gray-400"
                      }`}
                    />
                    <span>
                      {isPublished ? "Published in Tour" : "Publish to Tour"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!selectedTemplate && !isReadonly && (
            <div className="flex flex-col items-center w-full">
              <div className="flex gap-[20px] justify-center items-center bg-[#E4E4E4] w-full h-[60px] border-t-[1px] border-[#BBBBBB]">
                <button
                  onClick={() => setActiveTab("listing")}
                  className={`flex items-center w-[200px] justify-center font-medium text-sm transition-colors h-[40px] rounded-[6px] ${
                    activeTab === "listing"
                      ? `text-white border-b-2 ${userType}-bg`
                      : "bg-[#EEEEEE] hover:text-gray-700"
                  }`}
                >
                  Listing Flyers
                </button>
                <button
                  onClick={() => setActiveTab("tabloid")}
                  className={`flex items-center w-[200px] justify-center font-medium text-sm transition-colors h-[40px] rounded-[6px] ${
                    activeTab === "tabloid"
                      ? `text-white border-b-2  ${userType}-bg`
                      : "bg-[#EEEEEE] hover:text-gray-700"
                  }`}
                >
                  Tabloid Sheets
                </button>
                <button
                  onClick={() => setActiveTab("my_sheets")}
                  className={`flex items-center w-[200px] justify-center font-medium text-sm transition-colors h-[40px] rounded-[6px] ${
                    activeTab === "my_sheets"
                      ? `text-white border-b-2  ${userType}-bg`
                      : "bg-[#EEEEEE] hover:text-gray-700"
                  }`}
                >
                  My Sheets
                </button>
              </div>

              {/* Booked DIY Sheet Services Payment Bar (before sheet creation or print request) */}
              {activeTabDIYServices.length > 0 && (
                <div className="w-full px-4 md:px-20 mt-6 flex flex-col gap-3">
                  {activeTabDIYServices.map((diySvc: any) => {
                    const svcAmount =
                      parseFloat(
                        String(diySvc.option?.amount || diySvc.amount || 0),
                      ) || 0;
                    const payStatus = String(
                      diySvc.payment_status || "UNPAID",
                    ).toUpperCase();
                    const isPaid = payStatus === "PAID";
                    const isRefunded = payStatus === "REFUNDED";
                    const svcLabel =
                      diySvc.custom ||
                      diySvc.service?.name ||
                      "Feature Sheet Service";
                    const optionLabel =
                      diySvc.option?.title ||
                      (diySvc.option?.quantity
                        ? `${diySvc.option.quantity} Copies`
                        : "DIY Print Service");
                    const isLoadingThis = openingTabInvoiceUuid === diySvc.uuid;

                    return (
                      <div
                        key={diySvc.uuid || diySvc.id}
                        className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md border border-[#BBBBBB] bg-[#F9F9F9]"
                      >
                        <div className="flex flex-col">
                          <span className="text-[14px] font-alexandria font-semibold text-[#333333]">
                            {svcLabel}
                          </span>
                          <span className="text-[12px] font-alexandria text-[#7D7D7D]">
                            {optionLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          {svcAmount > 0 && (
                            <span
                              className={`text-[16px] font-alexandria font-semibold ${
                                isRefunded
                                  ? "text-[#D0021B]"
                                  : isPaid
                                    ? "text-[#6BAE41]"
                                    : "text-[#E06D5E]"
                              }`}
                            >
                              ${svcAmount.toFixed(2)}
                            </span>
                          )}
                          {svcAmount > 0 && (
                            <Button
                              type="button"
                              disabled={isLoadingThis || isOpeningInvoice}
                              onClick={async () => {
                                if (onOpenInvoice) {
                                  setOpeningTabInvoiceUuid(diySvc.uuid);
                                  try {
                                    await onOpenInvoice(
                                      svcLabel,
                                      diySvc.uuid,
                                      diySvc.feature_sheet_uuid ||
                                        diySvc.feature_sheet?.uuid,
                                      diySvc.feature_sheet_id ||
                                        diySvc.feature_sheet?.id,
                                    );
                                  } finally {
                                    setOpeningTabInvoiceUuid(null);
                                  }
                                } else {
                                  setIsPaymentModalOpen(true);
                                }
                              }}
                              className={`h-[32px] min-w-[95px] text-[12px] flex justify-center items-center cursor-pointer px-3 text-white font-semibold rounded-md shadow-xs ${
                                isRefunded
                                  ? "bg-[#D0021B] hover:bg-[#b00217]"
                                  : isPaid
                                    ? "bg-[#6BAE41] hover:bg-[#5fa43a]"
                                    : "bg-[#DC9600] hover:bg-[#eda304]"
                              }`}
                              title={
                                isPaid
                                  ? "Click to view receipt / invoice"
                                  : "Click to view and pay invoice"
                              }
                            >
                              {isLoadingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isRefunded ? (
                                "Refunded"
                              ) : isPaid ? (
                                "Paid"
                              ) : (
                                "Pay Now"
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {userType !== "agent" && (
                <div className="mt-10">
                  <button
                    onClick={() =>
                      document.getElementById("custom-pdf-upload")?.click()
                    }
                    className={`px-6 py-2 ${userType}-bg text-white rounded-md text-sm font-medium hover:opacity-90`}
                  >
                    + Upload {activeTab === "tabloid" ? "Tabloid" : "Flyer"}
                  </button>
                  <input
                    id="custom-pdf-upload"
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={handlePdfUpload}
                  />
                </div>
              )}
            </div>
          )}

          {!selectedTemplate && !isReadonly && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 md:gap-20 mt-8 mb-20 h-auto px-4 md:px-20">
              {/* Saved Feature Sheets Section */}
              {featureSheets.length > 0 && (
                <>
                  <div className="col-span-full">
                    <h2
                      className={`text-[24px] font-semibold ${userType}-text mb-4`}
                    >
                      {activeTab === "tabloid"
                        ? "Saved Tabloids"
                        : activeTab === "listing"
                          ? "Saved Flyers"
                          : "Saved Flyers & Tabloids"}
                    </h2>
                  </div>
                  {featureSheets
                    .filter((sheet) => {
                      if (activeTab === "my_sheets") return true;
                      const template = templateImages.find(
                        (t) => t.id === sheet.template_key,
                      );
                      if (!template) return activeTab === "listing";
                      return template?.type === activeTab;
                    })
                    .map((sheet, sheetIndex) => {
                      const statusInfo = getSheetBookingAndInvoiceStatus(
                        sheet,
                        orderData,
                      );
                      const isSheetPaid =
                        statusInfo.isBooked &&
                        statusInfo.paymentStatus === "PAID";
                      const isSheetBookedUnpaid =
                        statusInfo.isBooked &&
                        statusInfo.paymentStatus !== "PAID";

                      return (
                        <div key={sheet.uuid} className="flex flex-col gap-2">
                          <div className="text-start">
                            <div className="flex items-center justify-between">
                              <p className="text-[24px] text-[#666666]">
                                {formatPdfName(
                                  sheet.template_key || sheet.uuid,
                                  sheetIndex,
                                )}
                              </p>
                              {statusInfo.invoice && (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onOpenInvoice) {
                                      onOpenInvoice(
                                        statusInfo.orderService?.custom ||
                                          "Feature Sheets",
                                        statusInfo.orderService?.uuid,
                                        sheet.uuid,
                                        sheet.id,
                                      );
                                    }
                                  }}
                                  className="text-[11px] font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-200 cursor-pointer"
                                  title="Click to view invoice"
                                >
                                  {statusInfo.invoice.invoice_number}
                                </span>
                              )}
                            </div>
                            <p className="text-[12px] text-[#888888]">
                              Last updated:{" "}
                              {new Date(sheet.updated_at).toLocaleDateString()}
                            </p>
                            <div className="flex gap-4">
                              <p
                                className={`text-[15px] ${userType}-text hover:underline cursor-pointer`}
                                onClick={() => {
                                  handleTemplateChange(
                                    sheet.template_key || sheet.uuid,
                                  );
                                  setSelectedSheetUuid(sheet.uuid);
                                }}
                              >
                                {isTabloidTemplate(sheet.template_key)
                                  ? "Edit Tabloid"
                                  : "Edit Flyer"}
                              </p>
                              {allowPrintRequest && (
                                <p
                                  className={`text-[15px] ${userType}-text hover:underline cursor-pointer`}
                                  onClick={() => {
                                    setSelectedSheetUuid(sheet.uuid);
                                    setIsPrintModalOpen(true);
                                  }}
                                >
                                  Print
                                </p>
                              )}
                              <p
                                className="text-[15px] text-red-500 hover:underline cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (showAgain) {
                                    setSheetToDelete(sheet.uuid);
                                    setConfirmOpen(true);
                                  } else {
                                    handleDeleteFeatureSheet(sheet.uuid);
                                  }
                                }}
                              >
                                Delete
                              </p>
                            </div>
                          </div>
                          <div
                            onClick={() => {
                              handleTemplateChange(
                                sheet.template_key || sheet.uuid,
                              );
                              setSelectedSheetUuid(sheet.uuid);
                            }}
                            className={`cursor-pointer border-2 rounded-lg overflow-hidden hover:scale-[1.03] transition-transform ${selectedTemplate === sheet.template_key && selectedSheetUuid === sheet.uuid ? `${userType}-border shadow-md` : "border-gray-300 shadow-md"} relative`}
                          >
                            {sheet.type === "pdf" ? (
                              <div className="w-full h-[400px] bg-gradient-to-br from-red-50/70 to-gray-50 border border-gray-200 rounded-lg flex flex-col items-center justify-center p-6 text-center group hover:border-red-300 transition-all relative">
                                <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-red-100 flex items-center justify-center text-red-500 mb-4 group-hover:scale-110 transition-transform">
                                  <FileText className="w-8 h-8 text-red-600" />
                                </div>
                                <span className="text-sm font-bold text-gray-800 line-clamp-2 px-2 max-w-full break-words">
                                  {formatPdfName(
                                    sheet.template_key || sheet.uuid,
                                    sheetIndex,
                                  )}
                                </span>
                                <span className="text-xs text-gray-400 mt-1 font-semibold uppercase tracking-wider">
                                  Uploaded PDF{" "}
                                  {isTabloidTemplate(sheet.template_key)
                                    ? "Tabloid"
                                    : "Flyer"}
                                </span>
                                <div className="mt-4 px-3 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full flex items-center gap-1.5">
                                  <FileText className="w-3.5 h-3.5" />
                                  PDF Document
                                </div>
                                <div
                                  onClick={async (e) => {
                                    if (isSheetBookedUnpaid) {
                                      e.stopPropagation();
                                      if (
                                        onOpenInvoice &&
                                        statusInfo.orderService
                                      ) {
                                        setOpeningInvoiceSheetUuid(sheet.uuid);
                                        try {
                                          await onOpenInvoice(
                                            statusInfo.orderService.custom ||
                                              "Feature Sheets",
                                            statusInfo.orderService.uuid,
                                            sheet.uuid,
                                            sheet.id,
                                          );
                                        } finally {
                                          setOpeningInvoiceSheetUuid(null);
                                        }
                                      } else {
                                        setSelectedSheetUuid(sheet.uuid);
                                        setIsPaymentModalOpen(true);
                                      }
                                    }
                                  }}
                                  title={
                                    isSheetBookedUnpaid
                                      ? "Click to view invoice / pay print request"
                                      : undefined
                                  }
                                  className={`absolute top-2 right-2 text-white text-xs px-2.5 py-1 rounded z-20 font-medium ${
                                    isSheetPaid
                                      ? "bg-[#6BAE41]"
                                      : isSheetBookedUnpaid
                                        ? "bg-amber-500 hover:bg-amber-600 cursor-pointer shadow-sm flex items-center justify-center min-w-[50px]"
                                        : `${userType}-bg`
                                  }`}
                                >
                                  {openingInvoiceSheetUuid === sheet.uuid ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isSheetPaid ? (
                                    "Paid"
                                  ) : isSheetBookedUnpaid ? (
                                    "Booked (Unpaid)"
                                  ) : (
                                    "PDF Sheet"
                                  )}
                                </div>
                              </div>
                            ) : (
                              <FeatureSheetThumbnail
                                images={getThumbnailUrls(sheet.template_key)}
                                className="w-full h-[400px]"
                              >
                                <div
                                  onClick={async (e) => {
                                    if (isSheetBookedUnpaid) {
                                      e.stopPropagation();
                                      if (
                                        onOpenInvoice &&
                                        statusInfo.orderService
                                      ) {
                                        setOpeningInvoiceSheetUuid(sheet.uuid);
                                        try {
                                          await onOpenInvoice(
                                            statusInfo.orderService.custom ||
                                              "Feature Sheets",
                                            statusInfo.orderService.uuid,
                                            sheet.uuid,
                                            sheet.id,
                                          );
                                        } finally {
                                          setOpeningInvoiceSheetUuid(null);
                                        }
                                      } else {
                                        setSelectedSheetUuid(sheet.uuid);
                                        setIsPaymentModalOpen(true);
                                      }
                                    }
                                  }}
                                  title={
                                    isSheetBookedUnpaid
                                      ? "Click to view invoice / pay print request"
                                      : undefined
                                  }
                                  className={`absolute top-2 right-2 text-white text-xs px-2.5 py-1 rounded z-20 font-medium ${
                                    isSheetPaid
                                      ? "bg-[#6BAE41]"
                                      : isSheetBookedUnpaid
                                        ? "bg-amber-500 hover:bg-amber-600 cursor-pointer shadow-sm flex items-center justify-center min-w-[50px]"
                                        : `${userType}-bg`
                                  }`}
                                >
                                  {openingInvoiceSheetUuid === sheet.uuid ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isSheetPaid ? (
                                    "Paid"
                                  ) : isSheetBookedUnpaid ? (
                                    "Booked (Unpaid)"
                                  ) : (
                                    "Saved"
                                  )}
                                </div>
                              </FeatureSheetThumbnail>
                            )}
                          </div>
                        </div>
                      );
                    })}

                  {activeTab !== "my_sheets" && (
                    <div className="col-span-full mt-4">
                      <h2 className="text-[24px] font-semibold text-[#666666] mb-4">
                        {activeTab === "tabloid"
                          ? "Create New Tabloid"
                          : "Create New Flyer"}
                      </h2>
                    </div>
                  )}
                </>
              )}

              {/* My Sheets Tab Content */}
              {activeTab === "my_sheets" && (
                <>
                  <div className="col-span-full">
                    <h2
                      className={`text-[24px] font-semibold ${userType}-text mb-4`}
                    >
                      My Saved Sheets (Style Sources)
                    </h2>
                    <p className="text-sm text-[#7D7D7D] mb-6">
                      Click a sheet to apply its styling (fonts, colors, layout)
                      to your current order.
                    </p>
                  </div>

                  {loadingAgentSheets ? (
                    <div className="col-span-full flex flex-col items-center justify-center py-20 gap-4">
                      <Loader2
                        className={`w-10 h-10 animate-spin ${userType}-text`}
                      />
                      <p className="text-[#7D7D7D]">Loading your sheets...</p>
                    </div>
                  ) : agentSheets.length === 0 ? (
                    <div className="col-span-full flex flex-col items-center justify-center py-20">
                      <p className="text-[#7D7D7D]">No saved sheets found.</p>
                    </div>
                  ) : (
                    agentSheets.map((sheet) => {
                      return (
                        <div key={sheet.uuid} className="flex flex-col gap-2">
                          <div className="text-start">
                            <p className="text-[20px] font-medium text-[#444444] truncate">
                              {getTemplateLabel(sheet.template_key)}
                            </p>
                            <p className="text-[12px] text-[#888888]">
                              Last updated:{" "}
                              {new Date(sheet.updated_at).toLocaleDateString()}
                            </p>
                            <button
                              onClick={() => handleMySheetClick(sheet)}
                              className={`mt-2 text-[14px] ${userType}-text hover:underline font-medium`}
                            >
                              Apply Style →
                            </button>
                          </div>
                          <div
                            onClick={() => handleMySheetClick(sheet)}
                            className={`cursor-pointer border-2 rounded-lg overflow-hidden hover:scale-[1.03] transition-transform border-gray-300 shadow-sm hover:${userType}-border relative group`}
                          >
                            <FeatureSheetThumbnail
                              images={getThumbnailUrls(sheet.template_key)}
                              className="w-full h-[300px]"
                            >
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center pointer-events-none z-20">
                                <span className="bg-white/90 text-black px-4 py-2 rounded-full text-sm font-medium shadow-md opacity-0 group-hover:opacity-100 transition-opacity">
                                  Use This Style
                                </span>
                              </div>
                            </FeatureSheetThumbnail>
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {/* Template Options */}
              {activeTab !== "my_sheets" &&
                templateImages
                  .filter((template) => template.type === activeTab)
                  .map((template) => (
                    <div key={template.id} className="flex flex-col gap-2">
                      <div className="text-start">
                        <p className="text-[24px] text-[#666666]">
                          {template.label ?? template.id}
                        </p>
                        <p
                          className={`text-[15px] ${userType}-text hover:underline cursor-pointer`}
                          onClick={() => {
                            handleTemplateChange(template.id);
                          }}
                        >
                          {template.type === "tabloid"
                            ? "Edit Tabloid"
                            : "Edit Flyer"}
                        </p>
                      </div>
                      <div
                        onClick={() => {
                          handleTemplateChange(template.id);
                        }}
                        className={`cursor-pointer border-2 rounded-lg overflow-hidden hover:scale-[1.03] transition-transform ${
                          selectedTemplate === template.id && !selectedSheetUuid
                            ? `${userType}-border shadow-md`
                            : "border-gray-300"
                        }`}
                      >
                        <FeatureSheetThumbnail
                          images={getThumbnailUrls(template.id)}
                          className="w-full h-[400px]"
                        >
                          <div className="absolute top-2 right-2 bg-gray-500 text-white text-xs px-2 py-1 rounded opacity-80 pointer-events-none z-20">
                            New
                          </div>
                        </FeatureSheetThumbnail>
                      </div>
                    </div>
                  ))}
            </div>
          )}
          {selectedTemplate && (
            <form>
              <Accordion
                type="multiple"
                defaultValue={
                  isReadonly
                    ? ["FeatureSheetPreview"]
                    : ["FeatureSheetSettings", "FeatureSheetPreview"]
                }
                className="w-full space-y-4"
              >
                {!isReadonly && (
                  <AccordionItem value="FeatureSheetSettings">
                    <AccordionTrigger
                      className={` overflow-visible px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] bg-[#E4E4E4] ${userType}-text text-[18px] font-[600] uppercase [&>svg]:currentColor  [&>svg]:w-6 [&>svg]:h-6  [&>svg]:stroke-[2] [&>svg]:stroke-current`}
                    >
                      General Information
                    </AccordionTrigger>
                    <AccordionContent className="grid gap-4 !overflow-visible">
                      <div className="w-full flex flex-col items-center px-[16px]">
                        {headerPaymentService && (
                          <div className="flex w-full gap-3 mt-4 justify-end items-center">
                            {(parseFloat(
                              String(
                                headerPaymentService.option?.amount ||
                                  headerPaymentService.amount ||
                                  0,
                              ),
                            ) || 0) > 0 && (
                              <>
                                <div className="text-right">
                                  <div
                                    className={`text-[15px] md:text-[18px] font-alexandria font-semibold leading-none mb-1 ${
                                      headerPaymentService.payment_status ===
                                      "REFUNDED"
                                        ? "text-[#D0021B]"
                                        : headerPaymentService.payment_status ===
                                            "PAID"
                                          ? "text-[#6BAE41]"
                                          : "text-[#E06D5E]"
                                    }`}
                                  >
                                    $
                                    {(
                                      parseFloat(
                                        String(
                                          headerPaymentService.option
                                            ?.amount ||
                                            headerPaymentService.amount ||
                                            0,
                                        ),
                                      ) || 0
                                    ).toFixed(2)}
                                  </div>
                                  <div className="text-[11px] md:text-[12px] font-alexandria text-[#7D7D7D]">
                                    {headerPaymentService.option?.title ||
                                      `${headerPaymentService.option?.quantity || 25} Copies`}
                                  </div>
                                </div>
                                <Button
                                  type="button"
                                  disabled={isOpeningInvoice}
                                  onClick={async () => {
                                    if (onOpenInvoice) {
                                      setIsOpeningInvoice(true);
                                      try {
                                        await onOpenInvoice(
                                          headerPaymentService.custom ||
                                            headerPaymentService.service?.name ||
                                            "Feature Sheets",
                                          headerPaymentService.uuid,
                                          currentSheet?.uuid,
                                          currentSheet?.id,
                                        );
                                      } finally {
                                        setIsOpeningInvoice(false);
                                      }
                                    } else {
                                      setIsPaymentModalOpen(true);
                                    }
                                  }}
                                  className={`h-[28px] min-w-[85px] text-[10px] md:h-[32px] md:min-w-[110px] md:text-[13px] flex justify-center items-center cursor-pointer px-3 text-white font-semibold rounded-md shadow-xs ${
                                    headerPaymentService.payment_status ===
                                    "REFUNDED"
                                      ? "bg-[#D0021B] hover:bg-[#b00217]"
                                      : headerPaymentService.payment_status ===
                                          "PAID"
                                        ? "bg-[#6BAE41] hover:bg-[#5fa43a]"
                                        : "bg-[#DC9600] hover:bg-[#eda304]"
                                  }`}
                                  title="Click to view invoice"
                                >
                                  {isOpeningInvoice ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : headerPaymentService.payment_status ===
                                    "REFUNDED" ? (
                                    "Refunded"
                                  ) : headerPaymentService.payment_status ===
                                    "PAID" ? (
                                    "Paid"
                                  ) : (
                                    "Pay Now"
                                  )}
                                </Button>
                              </>
                            )}
                            {userType !== "vendor" &&
                              !(
                                userType === "agent" &&
                                (bookedFeatureSheetsService?.media_access ===
                                  false ||
                                  (bookedFeatureSheetsService?.service as any)
                                    ?.media_access === false)
                              ) && (
                                <button
                                  type="button"
                                  onClick={handleOpenUpgradeModal}
                                  className={`text-center px-4 py-2 text-[13px] h-[32px] transition-colors ${userType}-bg hover:brightness-90 text-white rounded-[6px] font-[500] border-none shadow-sm cursor-pointer`}
                                >
                                  Upgrade Plan
                                </button>
                              )}
                          </div>
                        )}
                        <div className="grid-cols-1 md:grid-cols-3 gap-6 !hidden">
                          <div className="">
                            <div ref={wrapperRef} className="relative w-full">
                              <label
                                htmlFor="bgcolor"
                                className="block text-sm font-medium text-gray-700"
                              >
                                Primary Color
                              </label>

                              {/* Box + Input side by side */}
                              <div className="flex items-center gap-3 mt-2">
                                {/* Color preview box */}
                                <div
                                  className="w-8 h-8 border border-gray-400 rounded"
                                  style={{
                                    backgroundColor: `#${formData.background || "ffffff"}`,
                                  }}
                                />

                                {/* Input wrapper */}
                                <div className="relative flex-1">
                                  <span
                                    className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-700"
                                    style={{
                                      color: `#${formData.background || ""}`,
                                    }}
                                  >
                                    #
                                  </span>

                                  <Input
                                    id="bgcolor"
                                    value={formData.background}
                                    onFocus={() => setOpenColorPicker(true)}
                                    onClick={() => setOpenColorPicker(true)}
                                    onChange={(e) => {
                                      const value = e.target.value
                                        .replace(/[^0-9a-fA-F]/g, "")
                                        .slice(0, 6);
                                      setFormData((prev) => ({
                                        ...prev,
                                        background: value,
                                      }));
                                    }}
                                    className="pl-6 pr-4 w-full h-[42px] bg-[#E4E4E4] border border-[#BBBBBB]"
                                    maxLength={6}
                                    style={{
                                      color: `#${formData.background || ""}`,
                                    }}
                                  />
                                </div>
                              </div>

                              {openColorPicker && (
                                <div className="absolute z-10 mt-2 rounded shadow-md border border-gray-300 bg-white p-3">
                                  <HexColorPicker
                                    className="!w-[175px]"
                                    color={`#${formData.background}`}
                                    onChange={(newColor) =>
                                      setFormData((prev) => ({
                                        ...prev,
                                        background: newColor.replace(/^#/, ""),
                                      }))
                                    }
                                  />
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="mt-4 w-full">
                                <label className="text-[#666666]">Logo</label>
                                <div className="flex flex-col sm:flex-row gap-3">
                                  {/* Preview */}
                                  <div className="flex h-[128px] items-end gap-x-[6px]">
                                    <div className="w-[193px] h-[128px] bg-[#E4E4E4] rounded-[6px] overflow-hidden border">
                                      {logoPreview && (
                                        <Image
                                          unoptimized
                                          src={logoPreview}
                                          alt="Logo Preview"
                                          width={193}
                                          height={128}
                                          className="object-cover w-full h-full"
                                        />
                                      )}
                                    </div>
                                  </div>

                                  {/* Button */}
                                  <div className="flex flex-1 w-full">
                                    <div className="flex flex-col gap-3 justify-between w-full self-center">
                                      <div>
                                        <button
                                          type="button"
                                          onClick={triggerLogoInput}
                                          className="px-4 py-2 bg-[#E4E4E4] text-base font-normal w-[156px] h-full rounded-[6px] text-[#666666] border border-[#A8A8A8]"
                                        >
                                          Choose Image
                                        </button>
                                      </div>
                                      <input
                                        type="file"
                                        accept="image/png, image/jpeg"
                                        ref={logoInputRef}
                                        onChange={handleLogoChange}
                                        className="hidden"
                                      />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="">
                            <div>
                              <label htmlFor="">Template</label>
                              <Select
                                value={selectedTemplate}
                                onValueChange={handleTemplateChange}
                              >
                                <SelectTrigger className="w-full h-[52px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                                  <SelectValue placeholder="Select Template" />
                                </SelectTrigger>
                                <SelectContent>
                                  {/* Listing Flyers */}
                                  <div className="px-2 py-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                    Listing Flyers
                                  </div>
                                  {templateImages
                                    .filter(
                                      (template) => template.type === "listing",
                                    )
                                    .map((template) => {
                                      const thumb = getThumbnailUrls(
                                        template.id,
                                      )[0];
                                      const label = getTemplateLabel(
                                        template.id,
                                      );
                                      return (
                                        <SelectItem
                                          key={template.id}
                                          value={template.id}
                                          className="cursor-pointer py-1.5"
                                        >
                                          <div className="flex items-center gap-3">
                                            {thumb && (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img
                                                src={thumb}
                                                alt={label}
                                                className="w-7 h-9 object-cover rounded border border-gray-200 shrink-0 bg-gray-100 shadow-sm"
                                              />
                                            )}
                                            <span className="font-medium text-sm text-gray-800">
                                              {label}
                                            </span>
                                          </div>
                                        </SelectItem>
                                      );
                                    })}

                                  {/* Tabloid Sheets */}
                                  <div className="px-2 py-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider bg-gray-50 sticky top-0 z-10 border-b border-gray-100 mt-2">
                                    Tabloid Sheets
                                  </div>
                                  {templateImages
                                    .filter(
                                      (template) => template.type === "tabloid",
                                    )
                                    .map((template) => {
                                      const thumb = getThumbnailUrls(
                                        template.id,
                                      )[0];
                                      const label = getTemplateLabel(
                                        template.id,
                                      );
                                      return (
                                        <SelectItem
                                          key={template.id}
                                          value={template.id}
                                          className="cursor-pointer py-1.5"
                                        >
                                          <div className="flex items-center gap-3">
                                            {thumb && (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img
                                                src={thumb}
                                                alt={label}
                                                className="w-7 h-9 object-cover rounded border border-gray-200 shrink-0 bg-gray-100 shadow-sm"
                                              />
                                            )}
                                            <span className="font-medium text-sm text-gray-800">
                                              {label}
                                            </span>
                                          </div>
                                        </SelectItem>
                                      );
                                    })}

                                  {/* Uploaded PDF Sheets */}
                                  {(uploadedPdfs.length > 0 ||
                                    featureSheets.some(
                                      (s) => s.type === "pdf",
                                    )) && (
                                    <>
                                      <div className="px-2 py-1.5 text-xs font-bold text-red-500 uppercase tracking-wider bg-red-50 sticky top-0 z-10 border-b border-red-100 mt-2">
                                        Uploaded PDF Sheets
                                      </div>
                                      {uploadedPdfs.map((pdf, idx) => (
                                        <SelectItem
                                          key={`uploaded-${pdf.name || idx}`}
                                          value={pdf.name}
                                          className="cursor-pointer py-1.5"
                                        >
                                          <div className="flex items-center gap-3">
                                            <div className="w-7 h-9 bg-red-50 border border-red-200 rounded flex items-center justify-center text-[10px] font-bold text-red-600 shrink-0 shadow-sm">
                                              PDF
                                            </div>
                                            <span className="font-medium text-sm text-gray-800 truncate max-w-[200px]">
                                              {formatPdfName(pdf.name, idx)}
                                            </span>
                                          </div>
                                        </SelectItem>
                                      ))}
                                      {featureSheets
                                        .filter(
                                          (s) =>
                                            s.type === "pdf" &&
                                            !uploadedPdfs.some(
                                              (p) =>
                                                p.name ===
                                                (s.template_key || s.uuid),
                                            ),
                                        )
                                        .map((sheet, idx) => {
                                          const key =
                                            sheet.template_key || sheet.uuid;
                                          return (
                                            <SelectItem
                                              key={sheet.uuid || key}
                                              value={key}
                                              className="cursor-pointer py-1.5"
                                            >
                                              <div className="flex items-center gap-3">
                                                <div className="w-7 h-9 bg-red-50 border border-red-200 rounded flex items-center justify-center text-[10px] font-bold text-red-600 shrink-0 shadow-sm">
                                                  PDF
                                                </div>
                                                <span className="font-medium text-sm text-gray-800 truncate max-w-[200px]">
                                                  {formatPdfName(
                                                    key,
                                                    uploadedPdfs.length + idx,
                                                  )}
                                                </span>
                                              </div>
                                            </SelectItem>
                                          );
                                        })}
                                    </>
                                  )}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="mt-4 w-full">
                              <label className="text-[#666666]">
                                Realtor Image
                              </label>
                              <div className="flex flex-col sm:flex-row gap-3 mt-2">
                                {/* Circle Preview */}
                                <div className="flex items-center gap-x-[6px]">
                                  <div className="w-[62px] h-[62px] bg-[#E4E4E4] rounded-full overflow-hidden border">
                                    {realtorPreview && (
                                      <Image
                                        unoptimized
                                        src={realtorPreview}
                                        alt="Realtor Preview"
                                        width={62}
                                        height={62}
                                        className="object-cover w-full h-full rounded-full"
                                      />
                                    )}
                                  </div>
                                </div>

                                {/* Button */}
                                <div className="flex flex-1 w-full">
                                  <div className="flex flex-col gap-3 justify-between w-full self-center">
                                    <div>
                                      <button
                                        type="button"
                                        onClick={triggerRealtorInput}
                                        className="px-4 py-2 bg-[#E4E4E4] text-base font-normal w-[156px] h-full rounded-[6px] text-[#666666] border border-[#A8A8A8]"
                                      >
                                        Choose Image
                                      </button>
                                    </div>
                                    <input
                                      type="file"
                                      accept="image/png, image/jpeg"
                                      ref={realtorInputRef}
                                      onChange={handleRealtorChange}
                                      className="hidden"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div>
                            <div className="space-y-4 mt-4">
                              {/* Email Link */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700">
                                  Email Link
                                </label>
                                <input
                                  type="email"
                                  value={email}
                                  onChange={(e) => setEmail(e.target.value)}
                                  placeholder="email@gmail.com"
                                  className="pl-2 pr-2 w-full h-[42px] bg-[#E4E4E4] border border-[#BBBBBB] text-black rounded-md placeholder:text-[#7D7D7D]"
                                />
                              </div>

                              {/* LinkedIn Link */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700">
                                  LinkedIn Link
                                </label>
                                <input
                                  type="url"
                                  value={linkedin}
                                  onChange={(e) => setLinkedin(e.target.value)}
                                  placeholder="linkedin.com/in/yourname"
                                  className="pl-2 pr-2 w-full h-[42px] bg-[#E4E4E4] border border-[#BBBBBB] text-black rounded-md placeholder:text-[#7D7D7D]"
                                />
                              </div>

                              {/* Phone Number */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700">
                                  Phone Number
                                </label>
                                <input
                                  type="tel"
                                  value={phone}
                                  onChange={(e) => setPhone(e.target.value)}
                                  placeholder="123-123-1234"
                                  className="pl-2 pr-2 w-full h-[42px] bg-[#E4E4E4] border border-[#BBBBBB] text-black rounded-md placeholder:text-[#7D7D7D]"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex w-full flex-col">
                          <div className="mb-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTemplate("");
                                setSelectedSheetUuid(null);
                                updateFormData({
                                  ...initialFormData,
                                  avatar_url: orderData?.agent.avatar_url || "",
                                  AvatarfileName: orderData?.agent.avatar || "",
                                  images: {},
                                  imageScales: {},
                                  imagePositions: {},
                                  imageRotations: {},
                                  fieldPositions: {},
                                  deletedDetailFields: [],
                                  deletedStandardFieldIds: [],
                                });
                              }}
                              className={`flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] h-[32px] w-full sm:w-[20%] transition-colors border-2 ${userType}-border ${userType}-bg text-white rounded-[6px] font-[500] hover:opacity-80`}
                            >
                              ← Back
                            </button>
                          </div>
                          <div className="flex w-full">
                            <div className="w-full sm:w-[20%]">
                              <label htmlFor="">Template</label>
                              <Select
                                value={selectedTemplate}
                                onValueChange={handleTemplateChange}
                              >
                                <SelectTrigger className="w-full h-[52px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                                  <SelectValue placeholder="Select Template" />
                                </SelectTrigger>
                                <SelectContent>
                                  {/* Listing Flyers */}
                                  <div className="px-2 py-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                    Listing Flyers
                                  </div>
                                  {templateImages
                                    .filter(
                                      (template) => template.type === "listing",
                                    )
                                    .map((template) => {
                                      const thumb = getThumbnailUrls(
                                        template.id,
                                      )[0];
                                      const label = getTemplateLabel(
                                        template.id,
                                      );
                                      return (
                                        <SelectItem
                                          key={template.id}
                                          value={template.id}
                                          className="cursor-pointer py-1.5"
                                        >
                                          <div className="flex items-center gap-3">
                                            {thumb && (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img
                                                src={thumb}
                                                alt={label}
                                                className="w-7 h-9 object-cover rounded border border-gray-200 shrink-0 bg-gray-100 shadow-sm"
                                              />
                                            )}
                                            <span className="font-medium text-sm text-gray-800">
                                              {label}
                                            </span>
                                          </div>
                                        </SelectItem>
                                      );
                                    })}

                                  {/* Tabloid Sheets */}
                                  <div className="px-2 py-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider bg-gray-50 sticky top-0 z-10 border-b border-gray-100 mt-2">
                                    Tabloid Sheets
                                  </div>
                                  {templateImages
                                    .filter(
                                      (template) => template.type === "tabloid",
                                    )
                                    .map((template) => {
                                      const thumb = getThumbnailUrls(
                                        template.id,
                                      )[0];
                                      const label = getTemplateLabel(
                                        template.id,
                                      );
                                      return (
                                        <SelectItem
                                          key={template.id}
                                          value={template.id}
                                          className="cursor-pointer py-1.5"
                                        >
                                          <div className="flex items-center gap-3">
                                            {thumb && (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img
                                                src={thumb}
                                                alt={label}
                                                className="w-7 h-9 object-cover rounded border border-gray-200 shrink-0 bg-gray-100 shadow-sm"
                                              />
                                            )}
                                            <span className="font-medium text-sm text-gray-800">
                                              {label}
                                            </span>
                                          </div>
                                        </SelectItem>
                                      );
                                    })}

                                  {/* Uploaded Sheets */}
                                  {uploadedPdfs.length > 0 && (
                                    <>
                                      <div className="px-2 py-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider bg-gray-50 sticky top-0 z-10 border-b border-gray-100 mt-2">
                                        Uploaded Sheets
                                      </div>
                                      {uploadedPdfs.map((pdf, idx) => (
                                        <SelectItem
                                          key={pdf.name || idx}
                                          value={pdf.name}
                                          className="cursor-pointer py-1.5"
                                        >
                                          <div className="flex items-center gap-3">
                                            <div className="w-7 h-9 bg-red-50 border border-red-200 rounded flex items-center justify-center text-[10px] font-bold text-red-600 shrink-0 shadow-sm">
                                              PDF
                                            </div>
                                            <span className="font-medium text-sm text-gray-800 truncate max-w-[200px]">
                                              {formatPdfName(pdf.name, idx)}
                                            </span>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </>
                                  )}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                )}

                <AccordionItem
                  value="FeatureSheetPreview"
                  className="feature-sheet-preview-item border-t-[1px] border-[#BBBBBB] relative z-[55]"
                >
                  <div className="sticky top-0 z-[60] flex items-center justify-between w-full bg-[#E4E4E4] pr-4 border-b border-[#BBBBBB]">
                    <AccordionTrigger
                      className={`px-[14px] py-[19px] h-[60px] bg-[#E4E4E4] flex-1 ${userType}-text text-[18px] font-[600] uppercase [&>svg]:text-[#4290E9] [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current hover:no-underline`}
                    >
                      <span className="flex items-center gap-2">
                        {isCurrentTabloid ? "Tabloid Preview" : "Flyer Preview"}
                        {selectedTemplate && (
                          <span className="normal-case text-[14px]">
                            ({formatPdfName(selectedTemplate)})
                          </span>
                        )}
                      </span>
                    </AccordionTrigger>
                    {!isReadonly && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-2.5 normal-case tracking-normal shrink-0 z-10"
                      >
                        {/* Status feedback & Revert / Discard */}
                        {hasUnsavedChanges && !isSaving && (
                          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 text-amber-700 border border-amber-300 text-xs font-medium shadow-2xs">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                            <span>Unsaved changes</span>
                          </div>
                        )}
                        {isSaving ? (
                          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>
                              {saveStageStatus ||
                                (isCurrentTabloid
                                  ? "Saving tabloid..."
                                  : "Saving flyer...")}
                            </span>
                          </div>
                        ) : saveStageStatus ? (
                          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium animate-fade-in">
                            <span>✓</span>
                            <span>{saveStageStatus}</span>
                          </div>
                        ) : null}

                        {/* Discard Changes Button (shows when saved snapshot exists) */}
                        {lastSavedPayloadRef.current && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => setRevertConfirmOpen(true)}
                            className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] h-[32px] text-red-600 hover:text-red-700 bg-white hover:bg-red-50 border-2 border-red-500 hover:border-red-600 rounded-[6px] font-semibold transition-colors disabled:opacity-50"
                            title={`Revert to last saved version of this ${isCurrentTabloid ? "tabloid" : "flyer"}`}
                          >
                            Revert to Saved
                          </button>
                        )}

                        {/* Auto-Fill Test Data button (local only) */}
                        {isLocalhost && (
                          <button
                            type="button"
                            onClick={handleAutoFillTestData}
                            className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] h-[32px] text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-[6px] font-semibold transition-colors shadow-2xs cursor-pointer"
                            title="Fill all sheet fields with appropriate test data for this property"
                          >
                            <span>⚡</span>
                            <span>Auto-Fill Test Data</span>
                          </button>
                        )}

                        {/* Save Feature Sheet button */}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={handleSaveFeatureSheet}
                          className={`flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] h-[32px] transition-colors border-2 ${userType}-border ${userType}-text bg-white rounded-[6px] font-[500] hover:bg-gray-50 disabled:opacity-50`}
                        >
                          {isSaving ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Saving...
                            </>
                          ) : isCurrentTabloid ? (
                            "Save Tabloid"
                          ) : (
                            "Save Flyer"
                          )}
                        </button>

                        {/* Download PDF Dropdown */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              disabled={isDownloading}
                              className={`flex items-center justify-center gap-2 px-4 py-2 text-[13px] w-[164px] h-[32px] transition-colors ${userType}-bg text-white rounded-[6px] font-[500] disabled:opacity-50`}
                            >
                              {isDownloading ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  Processing...
                                </>
                              ) : (
                                "Download PDF"
                              )}
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-[220px]"
                          >
                            <DropdownMenuItem
                              onClick={() => handleDownload(false, false)}
                              className="cursor-pointer"
                            >
                              Download (No Bleed)
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDownload(true, false)}
                              className="cursor-pointer"
                            >
                              Download (With Bleed)
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Publish Check Toggle */}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTogglePublish(!isPublished);
                          }}
                          className={`flex items-center justify-center gap-1.5 px-3 py-1.5 text-[13px] h-[32px] font-semibold rounded-[6px] border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                            isPublished
                              ? "bg-cyan-50 text-cyan-700 border-cyan-300 hover:bg-cyan-100 shadow-2xs"
                              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                          }`}
                          title={
                            selectedSheetUuid
                              ? "Toggle publish status for public tour"
                              : "Save and publish sheet to public tour"
                          }
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isPublished
                                ? "bg-cyan-500 animate-pulse"
                                : "bg-gray-400"
                            }`}
                          />
                          <span>
                            {isPublished
                              ? "Published in Tour"
                              : "Publish to Tour"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  <AccordionContent className="grid gap-4 !overflow-visible !max-h-full preview-accordion-content">
                    <style>{`
                      .pdf-page {
                        scroll-margin-top: 140px;
                      }
                      /* Override Shadcn AccordionContent overflow */
                      .feature-sheet-preview-item > div {
                        overflow: visible !important;
                        clip-path: none !important;
                      }
                      /* Tabloid Preview Mode: convert scale from .55 to 1.0 & center canvas */
                      .tabloid-preview-un-editable .pdf-page {
                        zoom: 1 !important;
                        margin-left: auto !important;
                        margin-right: auto !important;
                      }
                      .tabloid-preview-un-editable div[data-html2canvas-ignore="true"] {
                        zoom: 1 !important;
                        margin: 0 auto 32px auto !important;
                      }
                      .tabloid-preview-un-editable > div {
                        align-items: center !important;
                        justify-content: center !important;
                      }
                      .tabloid-preview-un-editable,
                      .tabloid-preview-un-editable * {
                        pointer-events: none !important;
                        user-select: none !important;
                        -webkit-user-select: none !important;
                      }
                      .tabloid-preview-un-editable [contenteditable] {
                        -webkit-user-modify: read-only !important;
                      }
                    `}</style>
                    <div className="flex flex-col border border-gray-200 rounded-md bg-gray-50 relative w-full">
                      {/* Sticky Header Toolbar Container */}
                      <div className="sticky top-[60px] z-[50] pointer-events-none w-full">
                        <div className="w-full bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between gap-4 shadow-sm overflow-x-auto whitespace-nowrap scrollbar-none pointer-events-auto">
                          {/* Left Group: Mode Switcher & Pan/Zoom Hint */}
                          <div className="flex items-center gap-3 shrink-0">
                            {!isReadonly && (
                              <>
                                {/* Segmented Mode Switcher */}
                                <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewMode("edit")}
                                    className={`px-3 py-1.5 font-medium rounded-md transition-all flex items-center gap-1.5 ${
                                      previewMode === "edit"
                                        ? "bg-white text-gray-900 shadow-xs border border-gray-200/80 font-semibold"
                                        : "text-gray-500 hover:text-gray-800"
                                    }`}
                                  >
                                    <svg
                                      className="w-3.5 h-3.5 text-blue-600"
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                                      />
                                    </svg>
                                    Editable
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewMode("preview");
                                      setTimeout(() => {
                                        if (previewContainerRef.current) {
                                          const el =
                                            previewContainerRef.current;
                                          el.scrollLeft =
                                            (el.scrollWidth - el.clientWidth) /
                                            2;
                                          el.scrollTop = 0;
                                        }
                                      }, 50);
                                    }}
                                    className={`px-3 py-1.5 font-medium rounded-md transition-all flex items-center gap-1.5 ${
                                      previewMode === "preview"
                                        ? "bg-white text-gray-900 shadow-xs border border-gray-200/80 font-semibold"
                                        : "text-gray-500 hover:text-gray-800"
                                    }`}
                                  >
                                    <svg
                                      className="w-3.5 h-3.5 text-emerald-600"
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                      />
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                      />
                                    </svg>
                                    Read-Only
                                  </button>
                                </div>

                                {/* Pan & Zoom Hint */}
                                {previewMode === "edit" && (
                                  <div className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 bg-amber-50/80 border border-amber-200/70 text-amber-800 text-[11px] rounded-md font-medium">
                                    <span>💡</span>
                                    <kbd className="px-1 py-0.5 bg-amber-100/90 border border-amber-300/70 rounded text-[10px] font-mono">
                                      Alt
                                    </kbd>
                                    <span>+ Drag to Pan</span>
                                    <span className="text-amber-300">|</span>
                                    <kbd className="px-1 py-0.5 bg-amber-100/90 border border-amber-300/70 rounded text-[10px] font-mono">
                                      Ctrl
                                    </kbd>
                                    <span>+ Scroll to Zoom</span>
                                    <span className="text-amber-300">|</span>
                                    <kbd className="px-1 py-0.5 bg-amber-100/90 border border-amber-300/70 rounded text-[10px] font-mono">
                                      Ctrl
                                    </kbd>
                                    <span>+</span>
                                    <kbd className="px-1 py-0.5 bg-amber-100/90 border border-amber-300/70 rounded text-[10px] font-mono">
                                      Del
                                    </kbd>
                                    <span>Delete Field</span>
                                  </div>
                                )}
                              </>
                            )}
                          </div>

                          {/* Center Group: Page Navigation */}
                          <div
                            className="flex items-center gap-2 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                if (currentPreviewPage > 1)
                                  scrollToPage(currentPreviewPage - 1);
                              }}
                              disabled={currentPreviewPage <= 1}
                              className={`px-3 py-1.5 bg-white border border-gray-200 rounded-md text-xs font-medium transition-colors text-gray-700 hover:bg-gray-50 hover:text-gray-900 shadow-2xs ${
                                currentPreviewPage <= 1
                                  ? "opacity-40 cursor-not-allowed"
                                  : "cursor-pointer"
                              }`}
                            >
                              Previous
                            </button>
                            <span className="text-xs font-semibold text-gray-600 px-1 min-w-[75px] text-center select-none">
                              Page {currentPreviewPage} of {numPdfPages}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                if (currentPreviewPage < numPdfPages)
                                  scrollToPage(currentPreviewPage + 1);
                              }}
                              disabled={currentPreviewPage >= numPdfPages}
                              className={`px-3 py-1.5 bg-white border border-gray-200 rounded-md text-xs font-medium transition-colors text-gray-700 hover:bg-gray-50 hover:text-gray-900 shadow-2xs ${
                                currentPreviewPage >= numPdfPages
                                  ? "opacity-40 cursor-not-allowed"
                                  : "cursor-pointer"
                              }`}
                            >
                              Next
                            </button>
                          </div>

                          {/* Right Group: Zoom Controls & Guideline / Bleed Toggles */}
                          <div className="flex items-center gap-2 shrink-0">
                            {/* Zoom Control Group */}
                            <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewZoom((z) =>
                                    Math.max(
                                      0.25,
                                      Number((z - 0.1).toFixed(2)),
                                    ),
                                  )
                                }
                                className="w-6 h-6 bg-white border border-gray-200 rounded hover:bg-gray-50 flex items-center justify-center text-gray-600 font-medium shadow-2xs transition-colors"
                                title="Zoom Out"
                              >
                                -
                              </button>
                              <span className="font-semibold text-gray-700 w-11 text-center select-none text-[11px]">
                                {Math.round(previewZoom * 100)}%
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewZoom((z) =>
                                    Math.min(3.0, Number((z + 0.1).toFixed(2))),
                                  )
                                }
                                className="w-6 h-6 bg-white border border-gray-200 rounded hover:bg-gray-50 flex items-center justify-center text-gray-600 font-medium shadow-2xs transition-colors"
                                title="Zoom In"
                              >
                                +
                              </button>
                              <select
                                value={
                                  [
                                    0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5,
                                    3.0,
                                  ].includes(previewZoom)
                                    ? previewZoom
                                    : ""
                                }
                                onChange={(e) => {
                                  if (e.target.value)
                                    setPreviewZoom(parseFloat(e.target.value));
                                }}
                                className="bg-white border border-gray-200 rounded px-1.5 py-0.5 text-[11px] font-medium text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                              >
                                {![
                                  0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5,
                                  3.0,
                                ].includes(previewZoom) && (
                                  <option value="">
                                    {Math.round(previewZoom * 100)}%
                                  </option>
                                )}
                                <option value={0.25}>25%</option>
                                <option value={0.5}>50%</option>
                                <option value={0.75}>75%</option>
                                <option value={1.0}>100%</option>
                                <option value={1.25}>125%</option>
                                <option value={1.5}>150%</option>
                                <option value={2.0}>200%</option>
                                <option value={2.5}>250%</option>
                                <option value={3.0}>300%</option>
                              </select>
                              <button
                                type="button"
                                onClick={resetPanAndZoom}
                                className="p-1 bg-white border border-gray-200 rounded text-gray-600 hover:bg-gray-50 flex items-center justify-center transition-colors shadow-2xs"
                                title="Reset View (100%)"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {!isReadonly && (
                              <>
                                {/* Divider */}
                                <div className="w-px h-5 bg-gray-200 mx-0.5" />

                                {/* Guidelines Toggle */}
                                <button
                                  type="button"
                                  onClick={() => setShowGuide((prev) => !prev)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all flex items-center gap-1.5 ${
                                    showGuide
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                                      : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:text-gray-800"
                                  }`}
                                  title="Toggle Guideline Borders"
                                >
                                  <svg
                                    className="w-3.5 h-3.5"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M4 5a1 1 0 011-1h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5z"
                                      strokeDasharray="3 3"
                                    />
                                  </svg>
                                  <span>Guidelines</span>
                                </button>

                                {/* Bleed Area Toggle */}
                                <button
                                  type="button"
                                  onClick={() => setShowBleed((prev) => !prev)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all flex items-center gap-1.5 ${
                                    showBleed
                                      ? "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
                                      : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:text-gray-800"
                                  }`}
                                  title="Toggle Bleed Area"
                                >
                                  <svg
                                    className="w-3.5 h-3.5"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2z"
                                    />
                                  </svg>
                                  <span>Bleed Area</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Deleted Fields Floating Button (attached 30px below the header, scrolls with header) */}
                        {!isReadonly && (
                          <div className="absolute top-[calc(100%+30px)] left-6 pointer-events-auto z-[999]">
                            <DeletedFieldsPanel
                              deletedFields={formData.deletedDetailFields || []}
                              onRestore={(id) =>
                                restoreDetailFieldHandler?.(id)
                              }
                              onRestoreAll={() =>
                                restoreAllDetailFieldsHandler?.()
                              }
                              userType={userType as string}
                            />
                          </div>
                        )}
                      </div>

                      <div
                        ref={previewContainerRef}
                        onMouseDown={handlePanMouseDown}
                        onMouseMove={handlePanMouseMove}
                        onMouseUp={handlePanMouseUp}
                        onMouseLeave={handlePanMouseUp}
                        onClickCapture={(e) => {
                          const target = e.target as HTMLElement | null;
                          if (!target) return;
                          // If user clicks an image element, image edit button, or select image placeholder
                          const isImageTarget =
                            target.closest(
                              'button[title*="image" i], button[title*="photo" i], [data-image-slot], .image-container, img',
                            ) ||
                            target.textContent?.trim()?.toLowerCase() ===
                              "select image";
                          if (isImageTarget) {
                            closeFeatureSheetSidebars();
                          }
                        }}
                        style={{
                          paddingTop: "48px",
                          paddingBottom: "120px",
                        }}
                        className={`flex-1 flex flex-col items-center px-6 overflow-auto relative min-h-[700px] w-full max-w-full ${
                          isPanning
                            ? "cursor-grabbing select-none"
                            : previewMode === "preview"
                              ? "cursor-grab select-none"
                              : ""
                        }`}
                      >
                        <div
                          className={`relative flex flex-col items-center justify-center ${
                            isPanning
                              ? "transition-none"
                              : "transition-transform duration-75"
                          } mx-auto w-max`}
                          style={{
                            transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${previewZoom})`,
                            transformOrigin: "top center",
                          }}
                        >
                          {/* Stage 1 Saving Canvas Lock Overlay */}
                          {isSaving && (
                            <div
                              data-html2canvas-ignore="true"
                              className="absolute inset-0 w-full h-full z-[100] bg-white/40 backdrop-blur-[1px] flex flex-col items-center justify-center rounded-xl pointer-events-auto cursor-wait"
                              style={{
                                minWidth: pdfSectionWidth,
                              }}
                            >
                              <div className="bg-white/95 px-5 py-3 rounded-xl shadow-xl border border-gray-200 flex items-center gap-3">
                                <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                                <div className="flex flex-col">
                                  <span className="text-sm font-semibold text-gray-800">
                                    {isCurrentTabloid
                                      ? "Saving Tabloid..."
                                      : "Saving Flyer..."}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    Uploading media & persisting changes
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          <div
                            id="pdf-section"
                            ref={pdfSectionRef}
                            style={pdfSectionStyle}
                            className={`flex flex-col items-center justify-center ${
                              isReadonly || previewMode === "preview"
                                ? "pointer-events-none select-none tabloid-preview-un-editable"
                                : ""
                            }`}
                          >
                            {selectedTemplate === "BCFPStandard" && (
                              <BcfpStandard
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                              />
                            )}
                            {/* {selectedTemplate === "BCFPStandard1" && <BcfpStandard1 orderData={orderData || null} />} */}
                            {selectedTemplate === "BCFPStandard2" && (
                              <BcfpStandard2
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard3" && (
                              <BcfpStandard3
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard4" && (
                              <BcfpStandard4
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {/* {selectedTemplate === "BCFP Standard5" && <BcfpStandard5 orderData={orderData || null} />} */}
                            {selectedTemplate === "BCFPStandard6" && (
                              <BcfpStandard6
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard7" && (
                              <BcfpStandard7
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard8" && (
                              <BcfpStandard8
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard9" && (
                              <BcfpStandard9
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard10" && (
                              <BcfpStandard10
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard11" && (
                              <BcfpStandard11
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard13" && (
                              <BcfpStandard13
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard14" && (
                              <BcfpStandard14
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard15" && (
                              <BcfpStandard15
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard16" && (
                              <BcfpStandard16
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard17" && (
                              <BcfpStandard17
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard18" && (
                              <BcfpStandard18
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard19" && (
                              <BcfpStandard19
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard20" && (
                              <BcfpStandard20
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard21" && (
                              <BcfpStandard21
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard22" && (
                              <BcfpStandard22
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                                showBleed={showBleed}
                                showGuide={showGuide}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard23" && (
                              <BcfpStandard23
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                              />
                            )}
                            {selectedTemplate === "BCFPStandard24" && (
                              <BcfpStandard24
                                key={`${selectedTemplate}_${sheetInstanceId}`}
                                ref={activeStandardRef}
                                orderData={orderData || null}
                              />
                            )}

                            {/* Custom PDF Upload / Saved PDF Sheet Preview */}
                            {(() => {
                              const currentSheet =
                                featureSheets.find(
                                  (s) => s.uuid === selectedSheetUuid,
                                ) ||
                                featureSheets.find(
                                  (s) => s.template_key === selectedTemplate,
                                );

                              const isPdf =
                                currentSheet?.type === "pdf" ||
                                customPdf !== null ||
                                (selectedTemplate &&
                                  !selectedTemplate.startsWith("BCFPStandard"));

                              if (!isPdf) return null;

                              const activePdfUrl =
                                customPdf?.url ||
                                currentSheet?.url ||
                                uploadedPdfs.find(
                                  (p) => p.name === selectedTemplate,
                                )?.url ||
                                (currentSheet
                                  ? featureSheetService.buildStorageUrl(
                                      currentSheet.pdf_url,
                                    ) ||
                                    featureSheetService.buildStorageUrl(
                                      currentSheet.pdf_path,
                                    ) ||
                                    ((currentSheet as any).pdf_s3_key
                                      ? featureSheetService.buildStorageUrl(
                                          (currentSheet as any).pdf_s3_key,
                                        )
                                      : null)
                                  : null);
                              const rawPdfName =
                                customPdf?.name ||
                                currentSheet?.template_key ||
                                selectedTemplate;
                              const activePdfName = formatPdfName(
                                rawPdfName,
                                0,
                              );

                              const displayUrl =
                                pdfViewerBlobUrl || activePdfUrl;

                              return (
                                <div className="w-full flex flex-col items-center p-4">
                                  {/* PDF Header Info Banner */}
                                  <div className="w-full max-w-[8.5in] flex items-center justify-between bg-white border border-gray-200 p-4 rounded-xl shadow-xs mb-4">
                                    <div className="flex items-center gap-3">
                                      <div className="p-3 bg-red-50 text-red-600 rounded-lg border border-red-100">
                                        <FileText className="w-6 h-6" />
                                      </div>
                                      <div>
                                        <h4 className="text-sm font-bold text-gray-800">
                                          {activePdfName}
                                        </h4>
                                        <p className="text-xs text-gray-500 font-medium">
                                          Uploaded PDF Feature Sheet Document
                                        </p>
                                      </div>
                                    </div>
                                  </div>

                                  {/* PDF Viewer Container / Loading State */}
                                  <div className="w-[8.5in] h-[11in] bg-white rounded-xl border border-gray-200 overflow-hidden shadow-md pointer-events-auto relative">
                                    {isLoadingPdfViewerBlob ? (
                                      <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-gray-400 bg-gray-50 p-8">
                                        <Loader2 className="w-10 h-10 animate-spin text-red-500" />
                                        <p className="text-sm font-medium text-gray-600">
                                          Loading PDF Document Preview...
                                        </p>
                                      </div>
                                    ) : displayUrl ? (
                                      <iframe
                                        src={`${displayUrl}#toolbar=0&navpanes=0&view=FitH`}
                                        className="w-full h-full border-0"
                                        title={
                                          activePdfName ||
                                          "PDF Feature Sheet Preview"
                                        }
                                      />
                                    ) : (
                                      <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-gray-400 bg-gray-50 p-8">
                                        <Loader2 className="w-10 h-10 animate-spin text-red-500" />
                                        <p className="text-sm font-medium text-gray-600">
                                          Loading PDF Document Preview...
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </form>
          )}
        </div>

        {/* Copy Style Popup */}
        <CopyStylePopup
          isOpen={copyStyleOpen}
          onClose={() => setCopyStyleOpen(false)}
          onApply={handleApplyStyle}
          currentSheetUuid={selectedSheetUuid}
          currentTemplateKey={selectedTemplate}
        />

        <Dialog open={revertConfirmOpen} onOpenChange={setRevertConfirmOpen}>
          <DialogContent className="max-w-[420px] bg-white p-6 rounded-lg shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-red-600 font-bold text-lg flex items-center gap-2">
                Revert to Saved Version?
              </DialogTitle>
              <DialogDescription className="text-gray-600 pt-2 text-sm leading-relaxed">
                Are you sure you want to revert to the last saved version of
                this {isCurrentTabloid ? "tabloid" : "flyer"}? All unsaved edits
                made during this session will be discarded and cannot be
                recovered.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex gap-2 sm:justify-end pt-4">
              <button
                type="button"
                onClick={() => setRevertConfirmOpen(false)}
                className="px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-[6px] hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setRevertConfirmOpen(false);
                  handleDiscardChanges();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-[6px] transition-colors shadow-2xs"
              >
                Revert Changes
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={confirmOpen}
          setOpen={(open) => {
            setConfirmOpen(open);
            if (!open) setSheetToDelete(null);
          }}
          onConfirm={() => {
            if (sheetToDelete) handleDeleteFeatureSheet(sheetToDelete);
          }}
          showAgain={showAgain}
          toggleShowAgain={handleToggleShowAgain}
          dialogType="delete"
          title="Confirm Deletion"
          description={`Are you sure you want to delete this ${isTabloidTemplate(featureSheets.find((s) => s.uuid === sheetToDelete)?.template_key) ? "tabloid" : "flyer"}? This action cannot be undone.`}
        />
        <PrintRequestModal
          open={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          featureSheetUuid={selectedSheetUuid}
          featureSheetId={currentSheet?.id}
          templateKey={selectedTemplate}
          agentId={
            orderData?.agent?.uuid ||
            (userType === "agent" ? userInfo?.uuid : undefined)
          }
          propertyId={listingId || orderData?.property?.uuid}
          tourId={filesData?.uuid || orderData?.tours?.[0]?.uuid}
          orderUuid={orderData?.uuid}
          orderData={orderData}
          onTourCreated={setFilesData}
          onSaveSheet={handleSaveFeatureSheet}
          onRequestSuccess={handlePrintRequestSuccess}
        />

        {isPaymentModalOpen && (
          <InvoicePaymentDialog
            open={isPaymentModalOpen}
            onClose={() => setIsPaymentModalOpen(false)}
            orderData={orderData}
            currentService={
              bookedFeatureSheetsService
                ? {
                    uuid: bookedFeatureSheetsService.uuid,
                    name:
                      bookedFeatureSheetsService.custom ||
                      bookedFeatureSheetsService.service?.name ||
                      "Feature Sheets",
                    amount: Number(bookedFeatureSheetsService.amount) || 0,
                  }
                : null
            }
            activeTab="feature_sheets"
            userType={userType}
            url={typeof window !== "undefined" ? window.location.href : ""}
          />
        )}

        {isUpgradeModalOpen && (
          <UpgradeServicePopup
            open={isUpgradeModalOpen}
            setOpen={setIsUpgradeModalOpen}
            currentService={
              featureSheetsFullService || headerPaymentService?.service
            }
            currentOption={headerPaymentService?.option}
            orderData={orderData}
            currentBookedService={headerPaymentService || undefined}
            onSuccess={() => {
              toast.success("Print plan upgraded successfully!");
              if (onRefreshOrder) {
                onRefreshOrder();
              } else if (typeof window !== "undefined") {
                window.location.reload();
              }
            }}
          />
        )}
      </>
    </FieldPanelProvider>
  );
});

const CreateFeatureSheetComponent = CreateFeatureSheet;
CreateFeatureSheetComponent.displayName = "CreateFeatureSheet";
export default CreateFeatureSheetComponent;

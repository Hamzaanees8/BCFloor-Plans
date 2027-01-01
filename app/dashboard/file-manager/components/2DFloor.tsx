import ConfirmationDialog from "@/components/ConfirmationDialog";
import NextImage from "next/image";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import HouseSheetModal from "./HouseSheetModal";
import SendToClientButton from "./SendToClientButton";
import SquareFootage from "../../calendar/components/SquareFootage";
import { format } from "date-fns";

import { Order, OrderService } from "../../orders/page";
import { Check, Loader2, Eye, EyeOff, FileText } from "lucide-react";
import { DownloadFile, HideMediaFiles } from "../file-manager";
import { S3UploadService } from "@/lib/upload/s3-service";
import FilePreviewModal from "./FilePreviewModal";
import { naturalSortFiles } from "../utils/naturalSort";
import { Services } from "../../services/page";
import {
  Files,
  SelectedFiles,
  useFileManagerContext,
} from "../FileManagerContext";
import { DownloadIcon } from "@/components/Icons";
import { useAppContext } from "@/app/context/AppContext";
import ManualPayment from "./ManualPayment";
import UpgradeServicePopup from "./UpgradeServicePopup";
import PhotoPreviewModal from "./PhotoPreviewModal";
import DownloadModal from "./DownloadModal";
import { toast } from "sonner";
import PayInvoiceModal from "./PayInvoiceModal";
import AgentNotificationModal from "./AgentNotificationModal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  OptimizedImagePreview,
  PdfPlaceholder,
  ImagePlaceholder,
} from "./OptimizedPreview";
import { DualModeFileManager } from "./dual-mode/DualModeFileManager";
import { ModeToggle } from "./dual-mode/ModeToggle";
import { api } from "@/lib/api";
import { FileItem, DualMode } from "./dual-mode/types";
import {
  canDownloadFile,
  getDownloadBlockReason,
} from "../utils/filePermissions";
import { GridSizeToggle } from "./dual-mode/GridSizeToggle";
import { MediaDateBoundary } from "./FileManager";
import RequestedAreasPopover from "./RequestedAreasPopover";
import { getSplitServicePaymentState } from "./splitPaymentStatus";
type Props = {
  orderData: Order | null;
  setOrderData?: React.Dispatch<React.SetStateAction<Order | null>>;
  currentService?: Services;
  isListing: boolean;
  reviewFilesEnabled?: boolean;
  mediaDateBoundary?: MediaDateBoundary;
  currentBookedService?: OrderService;
  onOpenInvoice?: (serviceName?: string, orderServiceUuid?: string) => void;
  gstRate?: number;
  onSave?: (overrideChangedFiles?: Files[]) => void;
  isScrolled?: boolean;
  stickyOffset?: number;
  onShowHiddenMedia?: () => void;
  onRefreshAll?: () => Promise<void> | void;
  onSendToClient?: () => void;
  invoices?: any[];
};
const Service: React.FC<
  Props & { onSave?: (overrideChangedFiles?: Files[]) => void }
> = ({
  orderData,
  setOrderData,
  currentService,
  isListing,
  reviewFilesEnabled,
  onSave,
  mediaDateBoundary,
  currentBookedService,
  onOpenInvoice,
  gstRate,
  isScrolled,
  stickyOffset,
  onShowHiddenMedia,
  onRefreshAll,
  onSendToClient,
  invoices,
}) => {
  const {
    floorFiles,
    setFloorFiles,
    filesData,
    setFilesData,
    setChangedFileUuids,
    imagesPerRow,
    filesToHide,
    setFilesToHide,
    isHidingMode,
    setIsHidingMode,
    approvalSelectedUuids,
    setApprovalSelectedUuids,
    setFileManagerMode,
    fileManagerMode,
    tourSettings,
    tourDefaultSettings,
    isSaving,
    isPackageUpgrading,
    setFloorPlanSubtype,
  } = useFileManagerContext();
  const isAlwaysSort = Boolean(
    tourSettings?.always_enable_sorting ??
    tourDefaultSettings?.always_enable_sorting,
  );
  const isSortingActive = isAlwaysSort || fileManagerMode === "reorder";
  const [replacingFile, setReplacingFile] = useState<File | null>(null);
  const [openPreview, setOpenPreview] = useState(false);
  const [mediaUploaded, setMediaUploaded] = useState<boolean>(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [showAgain, setShowAgain] = useState(true);

  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [openPayment, setOpenPayment] = useState(false);
  const [, setSuccess] = useState(false);
  const [isHiding, setIsHiding] = useState(false);
  const [openUpgrade, setOpenUpgrade] = useState(false);
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [isOpeningInvoice, setIsOpeningInvoice] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [imagePopupOpen, setImagePopupOpen] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | File>("");
  const [showEmailConfirmation, setShowEmailConfirmation] = useState(false);
  const { userType } = useAppContext();
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmitAdminApproval = async () => {
    setIsSubmitting(true);
    try {
      const token = localStorage.getItem("token") || "";
      const vendor = orderData?.vendor;
      const vendorName = vendor
        ? `${vendor.first_name} ${vendor.last_name}`
        : "Vendor";

      await api.post(
        `/notifications`,
        {
          source: "order",
          source_id: orderData?.uuid || "",
          type: "admin_approval_required",
          description: `Media submitted by Vendor ${vendorName} for Order #${orderData?.id || ""} requires Admin Approval.`,
          role: "admin",
          created_by_name: vendorName,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      await api.post(
        `/notifications/email`,
        {
          to: "info@bcfplatform.com",
          subject: `Order #${orderData?.id || ""}: Media Submitted for Admin Approval`,
          html: `
                    <div style="font-family: 'Alexandria', sans-serif; padding: 20px; color: #333;">
                        <h2 style="color: #4290E9;">Media Submitted for Admin Approval</h2>
                        <p>Vendor <strong>${vendorName}</strong> has uploaded and submitted media files for Order <strong>#${orderData?.id || ""}</strong>.</p>
                        <p>This vendor is marked for mandatory admin review before files are released to the client/agent.</p>
                        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
                        <p style="font-size: 13px; color: #666;">Please log in to your admin dashboard, navigate to the File Manager for Order #${orderData?.id || ""}, and approve the files.</p>
                    </div>
                `,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (onSave) onSave();
      setMediaUploaded(true);
      toast.success(
        "Submitted successfully! The admins have been notified to review your files.",
      );
    } catch (error) {
      console.error("Submission failed:", error);
      toast.error("Failed to submit for approval. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloadingFiles, setDownloadingFiles] = useState<
    Record<string, boolean>
  >({});
  const [editingFile, setEditingFile] = useState<SelectedFiles | Files | null>(
    null,
  );
  const [fileItems, setFileItems] = useState<FileItem[]>([]);

  // Cleanup generated blob URLs to prevent memory leaks
  useEffect(() => {
    return () => {
      fileItems.forEach((item) => {
        if (item.status === "local" && item.url) {
          URL.revokeObjectURL(item.url);
        }
      });
    };
  }, [fileItems]);
  const floorPlans = useMemo(() => {
    if (
      Array.isArray(tourDefaultSettings?.floorplan_names) &&
      tourDefaultSettings.floorplan_names.length > 0
    ) {
      return tourDefaultSettings.floorplan_names;
    }
    return [
      "Dimensions PDF",
      "Branded Floor Plan",
      "UnBranded Floor Plan",
      "Branded Image",
      "Unbranded Image",
      "Additional Files",
    ];
  }, [tourDefaultSettings?.floorplan_names]);

  const API_URL = process.env.NEXT_PUBLIC_FILES_API_URL;

  const handleModeChange = (newMode: DualMode) => {
    setFileManagerMode(newMode);
    if (newMode === "upload" && onSave) {
      onSave(); // Trigger API request
    }
  };

  const confirmAndExecute = () => {
    pendingAction?.();
    setPendingAction(null);
  };

  const [open, setOpen] = useState(false);
  const [area, setArea] = useState<any[]>([]);

  useEffect(() => {
    if (orderData?.areas && area.length === 0) {
      setArea(orderData.areas);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderData]);

  // Filter existing files safely with useMemo to prevent infinite loops
  const currentServiceFiles = useMemo(() => {
    let files = filesData?.files
      ?.filter((file) => {
        if (file?.service?.uuid !== currentService?.uuid) return false;

        // Exclude hidden files from the main gallery
        if (file.is_hidden) return false;

        // Date boundary filter for duplicate service bookings
        if (mediaDateBoundary) {
          const fileDate = new Date(file.created_at).getTime();
          const from = mediaDateBoundary.from
            ? mediaDateBoundary.from.getTime()
            : 0;
          const to = mediaDateBoundary.to
            ? mediaDateBoundary.to.getTime()
            : Infinity;
          if (fileDate < from || fileDate >= to) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.sort_order !== undefined && b.sort_order !== undefined) {
          return a.sort_order - b.sort_order;
        }
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });

    if (userType === "agent") {
      if (!currentBookedService?.is_completed) {
        return [];
      }
      files = files?.filter(
        (file) =>
          file.is_show !== false &&
          (file.is_admin_approved === true || file.is_complimentary === true),
      );
    }
    return files || [];
  }, [
    filesData?.files,
    currentService?.uuid,
    userType,
    currentBookedService?.is_completed,
    mediaDateBoundary,
  ]);

  const contextualLocal = useMemo(() => {
    let local = floorFiles.filter((f) => f.service_id === currentService?.uuid);
    if (userType === "agent") {
      local = local.filter((f) => f.is_show !== false);
    }
    return local;
  }, [floorFiles, currentService?.uuid, userType]);

  // const hasUnsavedFiles = floorFiles.some(file =>
  //     file.service_id === currentService?.uuid && (userType !== 'agent' || file.is_show !== false)
  // );

  const handleAddPayment = (paymentData: any) => {
    console.log("Payment Added:", paymentData);
    setSuccess(true);
  };

  const isServiceCancelled =
    currentBookedService?.status === "cancelled" ||
    (currentBookedService?.service as any)?.status === "cancelled";

  const handleFilesChange = (selectedFiles: File[]) => {
    if (userType === "agent" || isServiceCancelled) {
      if (isServiceCancelled) {
        toast.error("Cannot upload files to a cancelled service.");
      }
      return;
    }

    const validFiles = selectedFiles.filter(
      (file) => !file.type.startsWith("video/"),
    );
    const hasVideo = selectedFiles.some((file) =>
      file.type.startsWith("video/"),
    );

    if (hasVideo) {
      toast.error("Video files are not allowed here.");
    }

    if (validFiles.length === 0) return;

    const hasSqFt =
      Array.isArray(orderData?.areas) && orderData.areas.length > 0;
    if (!hasSqFt) {
      toast.warning(
        "Reminder: Square footage has not been added yet. Please add square footage before sending floor plans to the client.",
      );
    }

    const renamedFiles = validFiles.map((file) => {
      const randomId = Math.floor(100000 + Math.random() * 900000);
      const ext = file.name.split(".").pop();
      const baseName = file.name.replace(/\.[^/.]+$/, "");
      const newName = `${baseName}_${randomId}.${ext}`;

      return new File([file], newName, { type: file.type });
    });

    const newFile = renamedFiles[0];

    if (replacingFile) {
      setFloorFiles((prev) =>
        prev.map((f) =>
          f.file === replacingFile ? { ...f, file: newFile } : f,
        ),
      );
      setReplacingFile(null);
      return;
    }

    setFiles(naturalSortFiles(renamedFiles));
  };

  useEffect(() => {
    if (files.length > 0) {
      setOpenPreview(true);
    }
  }, [files]);

  useEffect(() => {
    setFileItems((current) => {
      const newFileItems: FileItem[] = [];

      currentServiceFiles.forEach((apiFile, index) => {
        const existing = current.find((item) => item.serverId === apiFile.uuid);
        if (existing) {
          newFileItems.push({
            ...existing,
            originalData: apiFile,
            order:
              apiFile.sort_order !== undefined
                ? apiFile.sort_order
                : existing.order,
          });
        } else {
          newFileItems.push({
            clientId: crypto.randomUUID(),
            serverId: apiFile.uuid,
            url: apiFile.url || "",
            status: "uploaded",
            order:
              apiFile.sort_order !== undefined ? apiFile.sort_order : index + 1,
            originalData: apiFile,
          });
        }
      });

      contextualLocal.forEach((localFile) => {
        const existing = current.find(
          (item) => item.originalData?.file === localFile.file,
        );
        if (existing) {
          newFileItems.push({
            ...existing,
            originalData: localFile,
            order:
              localFile.sort_order !== undefined
                ? localFile.sort_order
                : existing.order,
          });
        } else {
          newFileItems.push({
            clientId: crypto.randomUUID(),
            file: localFile.file,
            url: URL.createObjectURL(localFile.file),
            status: "local",
            order:
              localFile.sort_order !== undefined
                ? localFile.sort_order
                : newFileItems.length + 1,
            originalData: localFile,
          });
        }
      });

      return newFileItems.sort((a, b) => a.order - b.order);
    });
  }, [contextualLocal, currentServiceFiles]);

  // Use passed currentBookedService
  const bookingToUse = useMemo(() => {
    return (
      currentBookedService ||
      orderData?.services.find(
        (service) => service.service.uuid === currentService?.uuid,
      )
    );
  }, [currentBookedService, orderData?.services, currentService?.uuid]);
  const currentSlot = orderData?.slots?.find(
    (slot) => slot.service_id === currentService?.id,
  );
  const vendor = currentSlot?.vendor || orderData?.vendor;
  const vendorName = vendor
    ? `${vendor.first_name} ${vendor.last_name}`
    : "Taylor Tayburn";

  const handleImageClick = useCallback(
    (imageUrl: string | File, file: SelectedFiles | Files) => {
      if (
        userType === "agent" &&
        !orderData?.release_media_before_payment &&
        !(
          bookingToUse?.payment_status === "PAID" ||
          orderData?.payment_status === "PAID" ||
          (bookingToUse as any)?.media_access === true ||
          (bookingToUse?.service as any)?.media_access === true ||
          ("is_paid" in file && (file as any).is_paid)
        ) &&
        !("is_complimentary" in file && file.is_complimentary)
      ) {
        onOpenInvoice?.(currentService?.name, bookingToUse?.uuid);
        return;
      }
      setSelectedImageUrl(imageUrl);
      setEditingFile(file);
      setImagePopupOpen(true);
    },
    [
      bookingToUse,
      currentService?.name,
      onOpenInvoice,
      orderData?.payment_status,
      orderData?.release_media_before_payment,
      userType,
    ],
  );

  const handledownloadFile = useCallback(
    async (fileUuid: string, fileName: string) => {
      setDownloadingFiles((prev) => ({ ...prev, [fileUuid]: true }));
      try {
        const token = localStorage.getItem("token") ?? "";

        const response = await DownloadFile(token, fileUuid);

        if (!response.ok)
          throw new Error(`Download failed: ${response.statusText}`);

        const blob = await response.blob();

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      } catch (err: any) {
        console.error("Download error:", err);
        toast.error(err?.message || "Download failed. Please try again.");
      } finally {
        setDownloadingFiles((prev) => {
          const next = { ...prev };
          delete next[fileUuid];
          return next;
        });
      }
    },
    [],
  );

  const handleDeleteUploadedFile = async (fileUuid: string) => {
    try {
      await S3UploadService.deleteUploads({
        uuids: [fileUuid],
        type: "tour-file",
      });

      // Update local state by removing the file
      if (filesData) {
        setFilesData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            files: prev.files.filter((f: Files) => f.uuid !== fileUuid),
          };
        });
      }
      toast.success("File deleted successfully");
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("Failed to delete file. Please try again.");
    }
  };

  const handleHideSubmit = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("No authentication token found");
      return;
    }

    if (filesToHide.size === 0) {
      setIsHidingMode(false);
      return;
    }

    setIsHiding(true);
    try {
      await HideMediaFiles(token, Array.from(filesToHide), true);
      toast.success("Media hidden successfully");
      setIsHidingMode(false);
      setFilesToHide(new Set());
      setFilesData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          files: prev.files.map((f) =>
            filesToHide.has(f.uuid) ? { ...f, is_hidden: true } : f,
          ),
        };
      });
    } catch (error: any) {
      toast.error(error.message || "Failed to hide media");
    } finally {
      setIsHiding(false);
    }
  };

  const { brandedRankMap, unbrandedRankMap } = useMemo(() => {
    const bMap = new Map<string, number>();
    const uMap = new Map<string, number>();
    let bCount = 0;
    let uCount = 0;
    fileItems.forEach((item) => {
      const f = item.originalData;
      if (!f) return;
      const targetId = f.uuid || f.name || f.file?.name || "";
      const isB = f.subtype === "branded_floorplan" || f.subtype === "branded";
      const isU =
        f.subtype === "unbranded_floorplan" || f.subtype === "unbranded";
      if (isB) {
        bCount++;
        bMap.set(targetId, bCount);
      } else if (isU) {
        uCount++;
        uMap.set(targetId, uCount);
      }
    });
    return { brandedRankMap: bMap, unbrandedRankMap: uMap };
  }, [fileItems]);

  const renderFileItem = useCallback(
    (item: FileItem, isDragging?: boolean) => {
      const isLocal = item.status === "local";
      const file = item.originalData;

      const isPdf =
        !isLocal &&
        (file.file_path?.toLowerCase().endsWith(".pdf") ||
          file.type === "pdf" ||
          file.type === "application/pdf");

      // Resolve preview URL: first thumbnail_url, then variant_urls, then url / file_path
      const pdfPreviewUrl: string | null = (() => {
        if (
          file.thumbnail_url &&
          typeof file.thumbnail_url === "string" &&
          file.thumbnail_url.trim()
        ) {
          return file.thumbnail_url.trim();
        }
        if (
          file.variant_urls &&
          typeof file.variant_urls === "object" &&
          !Array.isArray(file.variant_urls)
        ) {
          const v =
            file.variant_urls.thumb ||
            file.variant_urls.popup ||
            file.variant_urls.landing ||
            file.variant_urls.slider ||
            file.variant_urls.print;
          if (v && typeof v === "string" && v.trim()) return v.trim();
        }
        if (file.url && typeof file.url === "string" && file.url.trim()) {
          return file.url.trim();
        }
        if (
          file.file_path &&
          typeof file.file_path === "string" &&
          file.file_path.trim()
        ) {
          const p = file.file_path.trim();
          return p.startsWith("http") ? p : `${API_URL}/${p}`;
        }
        return null;
      })();

      const isBranded =
        file.subtype === "branded_floorplan" || file.subtype === "branded";
      const isUnbranded =
        file.subtype === "unbranded_floorplan" || file.subtype === "unbranded";
      const fileTargetId =
        file.uuid || file.name || (file as any).file?.name || "";

      const brandedRank = brandedRankMap.get(fileTargetId);
      const unbrandedRank = unbrandedRankMap.get(fileTargetId);

      let displayType = "Floor Plan";
      if (isLocal) {
        displayType =
          file.group && file.group.trim()
            ? file.group.trim()
            : file.type &&
                file.type !== "photo" &&
                file.type !== "document" &&
                file.type !== "pdf"
              ? file.type
              : "Floor Plan";
      } else {
        displayType =
          file.group && file.group.trim()
            ? file.group.trim()
            : file.type &&
                file.type !== "photo" &&
                file.type !== "document" &&
                file.type !== "pdf"
              ? file.type
              : "Floor Plan";
      }

      return (
        <div
          className={`justify-self-center group w-full ${isDragging ? "opacity-80 scale-105" : ""}`}
        >
          <div>
            <div className="flex items-center justify-between pl-2 pb-2 pr-2">
              <p
                className={`uppercase font-semibold ${userType}-text block truncate flex-1`}
                style={{
                  fontSize:
                    imagesPerRow >= 6
                      ? "10px"
                      : imagesPerRow >= 5
                        ? "13px"
                        : "18px",
                }}
                title={displayType}
              >
                {displayType}
                {file.is_hidden && (
                  <span className="ml-2 bg-red-600 text-white text-[10px] px-1.5 py-0.5 rounded-full uppercase font-bold">
                    Hidden
                  </span>
                )}
              </p>
              {isSortingActive && (
                <div
                  className="flex items-center justify-center w-[22px] h-[22px] text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing select-none shrink-0 ml-1"
                  title="Drag to reorder"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <circle cx="5.5" cy="3" r="1.25" />
                    <circle cx="10.5" cy="3" r="1.25" />
                    <circle cx="5.5" cy="8" r="1.25" />
                    <circle cx="10.5" cy="8" r="1.25" />
                    <circle cx="5.5" cy="13" r="1.25" />
                    <circle cx="10.5" cy="13" r="1.25" />
                  </svg>
                </div>
              )}
            </div>
            <div
              className="relative w-full aspect-[4/3] border border-[#A8A8A8] rounded-[6px] overflow-hidden"
              style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
            >
              {/* Subtype Badge Indicator */}
              {isBranded && (
                <span className="absolute top-1 left-1 z-30 bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow pointer-events-none flex items-center gap-1">
                  ✓{" "}
                  {brandedRank === 1
                    ? "Primary Branded (#1)"
                    : `Branded (#${brandedRank || 1})`}
                </span>
              )}
              {isUnbranded && (
                <span className="absolute top-1 left-1 z-30 bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow pointer-events-none flex items-center gap-1">
                  ✓{" "}
                  {unbrandedRank === 1
                    ? "Primary Unbranded (#1)"
                    : `Unbranded (#${unbrandedRank || 1})`}
                </span>
              )}
              {isLocal ? (
                <div className="absolute inset-0 overflow-hidden rounded-[6px]">
                  <OptimizedImagePreview
                    file={file.file}
                    alt="Preview"
                    className={`absolute inset-0 w-full h-full object-contain cursor-pointer transition-all duration-300 ${file.is_deleted ? "blur-[2px] opacity-40 grayscale" : !file.is_admin_approved && reviewFilesEnabled && userType === "admin" ? "opacity-70" : ""} ${file.is_hidden ? "grayscale opacity-60" : ""}`}
                    draggable={false}
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        if (!file.is_deleted) handleImageClick(item.url, file);
                      }
                    }}
                  />
                  <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center z-[20] pointer-events-none">
                    <p className="text-white font-medium text-sm drop-shadow-md">
                      Processing...
                    </p>
                  </div>
                  {file.uuid && filesToHide.has(file.uuid) && (
                    <div className="absolute inset-0 bg-black/50 z-[25] flex flex-col items-center justify-center pointer-events-none">
                      <Check color="white" size={48} className="opacity-100" />
                    </div>
                  )}
                  {(userType === "admin" || userType === "agent") &&
                    file.uuid && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            className="cursor-pointer absolute top-2 right-2 z-[26] bg-white/50 p-1 rounded-full hover:bg-white/80 transition"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setFilesToHide((prev) => {
                                const next = new Set(prev);
                                if (next.has(file.uuid)) next.delete(file.uuid);
                                else next.add(file.uuid);
                                return next;
                              });
                            }}
                          >
                            {filesToHide.has(file.uuid) ? (
                              <EyeOff size={16} className="text-[#E06D5E]" />
                            ) : (
                              <Eye size={16} className="text-gray-700" />
                            )}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="max-w-[240px] text-xs leading-tight">
                            {filesToHide.has(file.uuid)
                              ? "Hidden Floor Plan: Click to show on property tour & client downloads"
                              : "Visible Floor Plan: Click to hide from property tour & client downloads"}
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    )}
                  {file.is_deleted && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/20 z-[30] gap-2">
                      <p className="text-white font-medium text-lg drop-shadow-lg uppercase mb-4">
                        Deleted
                      </p>
                      <Button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setFloorFiles((prev) =>
                            prev.map((f) =>
                              f.file === file.file
                                ? { ...f, is_deleted: false }
                                : f,
                            ),
                          );
                        }}
                        className="h-7 px-2 md:px-3 text-[11px] md:text-xs font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-200"
                      >
                        Restore
                      </Button>
                    </div>
                  )}
                </div>
              ) : userType === "agent" &&
                !orderData?.release_media_before_payment &&
                bookingToUse?.payment_status !== "PAID" &&
                orderData?.payment_status !== "PAID" &&
                (bookingToUse as any)?.media_access !== true &&
                (bookingToUse?.service as any)?.media_access !== true &&
                !("is_paid" in file && (file as any).is_paid) &&
                !file.is_complimentary ? (
                isPdf ? (
                  <PdfPlaceholder
                    className="w-full h-full object-contain cursor-pointer"
                    isRestricted={true}
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        onOpenInvoice?.(
                          currentService?.name,
                          bookingToUse?.uuid,
                        );
                      }
                    }}
                  />
                ) : (
                  <ImagePlaceholder
                    className="w-full h-full object-contain cursor-pointer"
                    isRestricted={true}
                    message="Floor Plan preview is disabled until the service is paid."
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        onOpenInvoice?.(
                          currentService?.name,
                          bookingToUse?.uuid,
                        );
                      }
                    }}
                  />
                )
              ) : file.is_processing ? (
                <div className="w-full h-full flex flex-col gap-2 items-center justify-center bg-gray-200">
                  <p className="text-gray-500 font-medium text-sm">
                    Processing...
                  </p>
                </div>
              ) : isPdf ? (
                userType === "agent" &&
                !orderData?.release_media_before_payment &&
                bookingToUse?.payment_status !== "PAID" &&
                orderData?.payment_status !== "PAID" &&
                (bookingToUse as any)?.media_access !== true &&
                (bookingToUse?.service as any)?.media_access !== true &&
                !("is_paid" in file && (file as any).is_paid) &&
                !file.is_complimentary ? (
                  <PdfPlaceholder
                    className="w-full h-full object-contain cursor-pointer"
                    message="Service is not paid yet"
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        onOpenInvoice?.(
                          currentService?.name,
                          bookingToUse?.uuid,
                        );
                      }
                    }}
                  />
                ) : !pdfPreviewUrl ? (
                  <div
                    className={`flex flex-col items-center justify-center w-full h-full p-3 text-center bg-gray-50 cursor-pointer transition-all duration-300 ${!file.is_admin_approved && reviewFilesEnabled && userType === "admin" ? "opacity-70" : ""} ${file.is_hidden ? "grayscale opacity-60" : ""}`}
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        toast.info(
                          "PDF preview URL is not available yet. You can download the file using the download icon below.",
                        );
                      }
                    }}
                  >
                    <div className="bg-red-50 rounded-full p-3 mb-2 shadow-xs">
                      <FileText className="w-8 h-8 text-red-500" />
                    </div>
                    <span
                      className="text-[11px] font-semibold text-gray-700 max-w-[90%] truncate block"
                      title={file.name || "PDF Document"}
                    >
                      {file.name || "PDF Document"}
                    </span>
                    <span className="inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      URL Missing
                    </span>
                  </div>
                ) : (
                  <div className="absolute inset-0 overflow-hidden rounded-[6px]">
                    <div
                      className={`relative overflow-hidden cursor-pointer w-full h-full transition-all duration-300 ${!file.is_admin_approved && reviewFilesEnabled && userType === "admin" ? "opacity-70" : ""} ${file.is_hidden ? "grayscale opacity-60" : ""}`}
                      onClick={() => {
                        if (isHidingMode && file.uuid) {
                          setFilesToHide((prev) => {
                            const next = new Set(prev);
                            if (next.has(file.uuid)) next.delete(file.uuid);
                            else next.add(file.uuid);
                            return next;
                          });
                        } else if (!isHidingMode) {
                          handleImageClick(pdfPreviewUrl, file);
                        }
                      }}
                    >
                      {pdfPreviewUrl.toLowerCase().includes(".pdf") ? (
                        <iframe
                          src={`${pdfPreviewUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                          className="w-full h-full pointer-events-none border-none object-cover scale-[1.14] origin-top"
                          tabIndex={-1}
                          scrolling="no"
                        />
                      ) : (
                        <NextImage
                          src={pdfPreviewUrl}
                          alt={file.name || "PDF Preview"}
                          fill
                          draggable={false}
                          className="object-contain"
                        />
                      )}
                      <div className="absolute inset-0 bg-transparent" />
                    </div>
                  </div>
                )
              ) : (
                <>
                  <NextImage
                    src={
                      file.variant_urls?.thumb ||
                      file.thumbnail_url ||
                      file.url ||
                      `${API_URL}/${file.file_path}`
                    }
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        handleImageClick(
                          file.variant_urls?.popup ||
                            file.url ||
                            `${API_URL}/${file.file_path}`,
                          file,
                        );
                      }
                    }}
                    alt="Preview"
                    fill
                    draggable={false}
                    className={`object-contain cursor-pointer ${!file.is_admin_approved && reviewFilesEnabled && userType === "admin" ? "opacity-70" : ""} ${file.is_hidden ? "grayscale opacity-60" : ""}`}
                  />
                  {file.uuid &&
                    filesToHide.has(file.uuid) &&
                    (!file.file || typeof file.file === "string") && (
                      <div className="absolute inset-0 bg-black/50 z-[25] flex flex-col items-center justify-center pointer-events-none">
                        <Check
                          color="white"
                          size={48}
                          className="opacity-100"
                        />
                      </div>
                    )}
                  {(userType === "admin" || userType === "agent") &&
                    file.uuid &&
                    (!file.file || typeof file.file === "string") && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            className="cursor-pointer absolute top-2 right-2 z-[26] bg-white/50 p-1 rounded-full hover:bg-white/80 transition"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setFilesToHide((prev) => {
                                const next = new Set(prev);
                                if (next.has(file.uuid)) next.delete(file.uuid);
                                else next.add(file.uuid);
                                return next;
                              });
                            }}
                          >
                            {filesToHide.has(file.uuid) ? (
                              <EyeOff size={16} className="text-[#E06D5E]" />
                            ) : (
                              <Eye size={16} className="text-gray-700" />
                            )}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="max-w-[240px] text-xs leading-tight">
                            {filesToHide.has(file.uuid)
                              ? "Hidden Floor Plan: Click to show on property tour & client downloads"
                              : "Visible Floor Plan: Click to hide from property tour & client downloads"}
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    )}
                </>
              )}

              {/* Unsaved media remove button hidden during processing */}

              {userType === "admin" && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className="absolute flex justify-between items-center bottom-2 left-2 z-10 cursor-pointer bg-white/90 p-1.5 rounded-[4px] shadow-sm border border-gray-200"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isLocal) {
                          setFloorFiles((prev) =>
                            prev.map((f) =>
                              f.file === file.file
                                ? {
                                    ...f,
                                    is_admin_approved: !f.is_admin_approved,
                                  }
                                : f,
                            ),
                          );
                        } else {
                          if (file.is_admin_approved) {
                            setFilesData((prev) => {
                              if (!prev) return prev;
                              return {
                                ...prev,
                                files: prev.files.map((f) => {
                                  if (f.uuid === file.uuid) {
                                    setChangedFileUuids((prevSet) => {
                                      const newSet = new Set(prevSet);
                                      newSet.add(f.uuid);
                                      return newSet;
                                    });
                                    return { ...f, is_admin_approved: false };
                                  }
                                  return f;
                                }),
                              };
                            });
                          } else {
                            setApprovalSelectedUuids((prev) => {
                              const next = new Set(prev);
                              if (next.has(file.uuid!)) {
                                next.delete(file.uuid!);
                              } else {
                                next.add(file.uuid!);
                              }
                              return next;
                            });
                          }
                        }
                      }}
                    >
                      {isLocal || file.is_admin_approved ? (
                        <>
                          <div
                            className={`w-4 h-4 border rounded mr-1.5 flex items-center justify-center ${file.is_admin_approved ? `${userType}-bg ${userType}-border` : "bg-white border-[#7D7D7D]"}`}
                          >
                            {file.is_admin_approved && (
                              <Check color="white" size={12} />
                            )}
                          </div>
                          <span className="text-[11px] font-bold text-[#7D7D7D]">
                            Approved
                          </span>
                        </>
                      ) : (
                        <>
                          <div
                            className={`w-4 h-4 border rounded mr-1.5 flex items-center justify-center transition-colors ${approvalSelectedUuids.has(file.uuid!) ? "bg-amber-500 border-amber-500" : "bg-white border-gray-400"}`}
                          >
                            {approvalSelectedUuids.has(file.uuid!) && (
                              <Check color="white" size={12} />
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-bold ${approvalSelectedUuids.has(file.uuid!) ? "text-amber-700" : "text-gray-500"}`}
                          >
                            Select for Approval
                          </span>
                        </>
                      )}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-[240px] text-xs leading-tight">
                      {file.is_admin_approved
                        ? "Admin Approved: Floor plan has been quality checked and approved by admin, making it available for the agent to review, select, and download"
                        : approvalSelectedUuids.has(file.uuid!)
                          ? "Selected for Admin Approval: Click to toggle selection"
                          : "Select for Admin Approval: Click to include in batch admin approval"}
                    </p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            {/* Checkbox controls for Branded & Unbranded */}
            <div className="flex items-center justify-between gap-1 w-full pt-1.5 pb-0.5 text-[11px]">
              <label
                className={`flex-1 flex items-center justify-center gap-1 cursor-pointer select-none px-1.5 py-1 rounded border transition-colors ${
                  isBranded
                    ? "bg-blue-100 text-blue-800 border-blue-300 font-semibold"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={isBranded}
                  onChange={(e) => {
                    e.stopPropagation();
                    setFloorPlanSubtype?.(
                      fileTargetId,
                      isBranded ? null : "branded_floorplan",
                    );
                  }}
                  className="h-3 w-3 accent-blue-600 cursor-pointer"
                />
                <span>Branded {brandedRank ? `(#${brandedRank})` : ""}</span>
              </label>
              <label
                className={`flex-1 flex items-center justify-center gap-1 cursor-pointer select-none px-1.5 py-1 rounded border transition-colors ${
                  isUnbranded
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={isUnbranded}
                  onChange={(e) => {
                    e.stopPropagation();
                    setFloorPlanSubtype?.(
                      fileTargetId,
                      isUnbranded ? null : "unbranded_floorplan",
                    );
                  }}
                  className="h-3 w-3 accent-emerald-600 cursor-pointer"
                />
                <span>
                  Unbranded {unbrandedRank ? `(#${unbrandedRank})` : ""}
                </span>
              </label>
            </div>
          </div>
          <div
            className="grid grid-cols-4 gap-1 justify-between items-center px-1 py-1"
            style={{
              backgroundColor: `var(--${userType}-page-bg, #ffffff)`,
              fontSize: "14px",
            }}
          >
            <p
              className="col-span-2 text-[#8E8E8E] mt-1 truncate"
              style={{ fontSize: "14px" }}
              title={`Uploaded by: ${vendorName}`}
            >
              {isLocal
                ? "Uploaded by: " + vendorName
                : "Uploaded by: " + vendorName}
            </p>
            <div
              className="col-span-2 flex items-center justify-between overflow-hidden"
              style={{ fontSize: "14px" }}
            >
              <p
                className="text-[#8E8E8E] mt-1 truncate pr-1"
                style={{ fontSize: "14px" }}
              >
                {isLocal
                  ? format(new Date(), "MM/dd/yyyy")
                  : file.created_at
                    ? format(new Date(file.created_at), "MM/dd/yyyy")
                    : format(new Date(), "MM/dd/yyyy")}
              </p>
              {isLocal ? null : canDownloadFile({
                  file: file as Files,
                  currentService,
                  orderData,
                  userType,
                }) ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      disabled={!!downloadingFiles[file.uuid]}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!downloadingFiles[file.uuid]) {
                          handledownloadFile(file.uuid, file.name);
                        }
                      }}
                      className={`flex shrink-0 items-center justify-center rounded p-0.5 transition-all duration-200 ${
                        downloadingFiles[file.uuid]
                          ? "cursor-wait bg-[#6BAE41]/10"
                          : "cursor-pointer hover:bg-[#6BAE41]/15 hover:scale-110 active:scale-95"
                      }`}
                      style={{
                        width: imagesPerRow >= 6 ? "18px" : "24px",
                        height: imagesPerRow >= 6 ? "18px" : "24px",
                      }}
                      aria-label={
                        downloadingFiles[file.uuid]
                          ? "Downloading file..."
                          : "Download File"
                      }
                    >
                      {downloadingFiles[file.uuid] ? (
                        <Loader2 className="animate-spin text-[#6BAE41] w-full h-full" />
                      ) : (
                        <DownloadIcon
                          width="100%"
                          height="100%"
                          fill="#6BAE41"
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p className="text-xs font-medium">
                      {downloadingFiles[file.uuid]
                        ? "Downloading..."
                        : "Download File"}
                    </p>
                  </TooltipContent>
                </Tooltip>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="flex shrink-0 items-center justify-center cursor-not-allowed opacity-50 p-0.5"
                      style={{
                        width: imagesPerRow >= 6 ? "18px" : "24px",
                        height: imagesPerRow >= 6 ? "18px" : "24px",
                      }}
                    >
                      <DownloadIcon width="100%" height="100%" fill="#6BAE41" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p className="text-xs font-medium">
                      {getDownloadBlockReason({
                        file: file as Files,
                        currentService,
                        orderData,
                        userType,
                      }) || "Download not available"}
                    </p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </div>
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      API_URL,
      approvalSelectedUuids,
      bookingToUse?.payment_status,
      bookingToUse?.uuid,
      currentService,
      filesToHide,
      handleImageClick,
      handledownloadFile,
      downloadingFiles,
      imagesPerRow,
      isHidingMode,
      onOpenInvoice,
      orderData,
      reviewFilesEnabled,
      setApprovalSelectedUuids,
      setChangedFileUuids,
      setFilesData,
      setFilesToHide,
      setFloorFiles,
      setFloorPlanSubtype,
      brandedRankMap,
      unbrandedRankMap,
      isSortingActive,
      userType,
      vendorName,
    ],
  );

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _selectedAction =
    userType === "agent" ? (
      <div
        className="flex items-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <Button
          disabled={isHiding}
          onClick={(e) => {
            e.stopPropagation();
            if (isHiding) return;
            if (filesToHide.size > 0) {
              handleHideSubmit();
            } else {
              if (onShowHiddenMedia) onShowHiddenMedia();
            }
          }}
          className={`h-7 md:h-8 px-2.5 md:px-3.5 text-[11px] md:text-xs font-semibold rounded-[6px] transition-all shadow-sm flex items-center gap-1.5 cursor-pointer ${
            filesToHide.size > 0
              ? "bg-amber-600 hover:bg-amber-700 text-white border-none"
              : "border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
          }`}
        >
          {isHiding ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : filesToHide.size > 0 ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-slate-500" />
          )}
          <span>
            {filesToHide.size > 0
              ? `Hide Media (${filesToHide.size})`
              : "Show Hidden Media"}
          </span>
        </Button>
      </div>
    ) : null;

  const adminSavedFilesAction =
    userType === "admin" ? (
      <div
        className="flex items-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <Button
          disabled={isHiding}
          onClick={(e) => {
            e.stopPropagation();
            if (isHiding) return;
            if (filesToHide.size > 0) {
              handleHideSubmit();
            } else {
              if (onShowHiddenMedia) onShowHiddenMedia();
            }
          }}
          className={`h-7 md:h-8 px-2.5 md:px-3.5 text-[11px] md:text-xs font-semibold rounded-[6px] transition-all shadow-sm flex items-center gap-1.5 cursor-pointer ${
            filesToHide.size > 0
              ? "bg-amber-600 hover:bg-amber-700 text-white border-none"
              : "border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
          }`}
        >
          {isHiding ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : filesToHide.size > 0 ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-slate-500" />
          )}
          <span>
            {filesToHide.size > 0
              ? `Hide Media (${filesToHide.size})`
              : "Show Hidden Media"}
          </span>
        </Button>
      </div>
    ) : null;

  return (
    <div>
      {!isListing && (
        <div
          className={`w-full flex flex-wrap justify-between items-center px-4 font-alexandria overflow-visible transition-all duration-300 z-20 gap-y-2 ${
            isScrolled
              ? "sticky min-h-[44px] py-1 shadow-sm"
              : "relative min-h-[66px] py-2"
          }`}
          style={{
            backgroundColor: `color-mix(in srgb, var(--${userType}-page-bg, #E4E4E4), black 5%)`,
            top: isScrolled ? `${stickyOffset}px` : "auto",
          }}
        >
          <div className="shrink-0">
            {userType !== "agent" ? (
              <div className="flex gap-2 items-center">
                <Button
                  onClick={() => {
                    if (isServiceCancelled) {
                      toast.error(
                        "Cannot upload files to a cancelled service.",
                      );
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  disabled={isServiceCancelled}
                  className={`justify-center rounded-[6px] font-raleway border-[1px] ${
                    isServiceCancelled
                      ? "bg-gray-400 border-gray-400 cursor-not-allowed opacity-60 text-white"
                      : `${userType}-border ${userType}-bg text-[#EEEEEE] hover:text-[#fff] hover-${userType}-bg`
                  } flex gap-[5px] items-center transition-all duration-300 ${
                    isScrolled
                      ? "h-[24px] w-[70px] text-[10px]"
                      : "h-[26px] w-[80px] text-[10px] md:h-[32px] md:w-[130px] md:text-[12px]"
                  } px-1 md:px-4`}
                  title={
                    isServiceCancelled
                      ? "Cannot upload files to a cancelled service"
                      : undefined
                  }
                >
                  Add File
                </Button>
                {userType === "admin" && (
                  <Button
                    onClick={() => {
                      setShowDownloadModal(true);
                    }}
                    className={`${userType}-bg hover-${userType}-bg flex justify-center items-center cursor-pointer whitespace-nowrap transition-all duration-300 ${
                      isScrolled
                        ? "h-[24px] w-auto min-w-[70px] text-[10px] px-2"
                        : "h-[26px] w-auto min-w-[80px] text-[10px] px-2 md:h-[32px] md:min-w-[130px] md:text-[12px] md:px-4"
                    }`}
                  >
                    Download Files
                  </Button>
                )}
                <RequestedAreasPopover
                  orderData={orderData}
                  isScrolled={isScrolled}
                />
              </div>
            ) : (
              <div className="flex gap-2 items-center">
                <Button
                  onClick={() => {
                    setShowDownloadModal(true);
                  }}
                  title={
                    userType === "agent" &&
                    !(
                      orderData?.release_media_before_payment ||
                      bookingToUse?.payment_status === "PAID" ||
                      orderData?.payment_status === "PAID" ||
                      (bookingToUse as any)?.media_access === true ||
                      (bookingToUse?.service as any)?.media_access === true
                    )
                      ? "service not paid yet"
                      : ""
                  }
                  disabled={
                    userType === "agent" &&
                    !(
                      orderData?.release_media_before_payment ||
                      bookingToUse?.payment_status === "PAID" ||
                      orderData?.payment_status === "PAID" ||
                      (bookingToUse as any)?.media_access === true ||
                      (bookingToUse?.service as any)?.media_access === true
                    )
                  }
                  className={`${userType}-bg hover-${userType}-bg flex justify-center items-center whitespace-nowrap transition-all duration-300 ${
                    isScrolled
                      ? "h-[24px] w-auto min-w-[70px] text-[10px] px-2"
                      : "h-[26px] w-auto min-w-[80px] text-[10px] px-2 md:h-[32px] md:min-w-[130px] md:text-[12px] md:px-4"
                  } ${
                    userType === "agent" &&
                    !(
                      orderData?.release_media_before_payment ||
                      bookingToUse?.payment_status === "PAID" ||
                      orderData?.payment_status === "PAID" ||
                      (bookingToUse as any)?.media_access === true ||
                      (bookingToUse?.service as any)?.media_access === true
                    )
                      ? "opacity-50 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                >
                  Download Files
                </Button>
                <RequestedAreasPopover
                  orderData={orderData}
                  isScrolled={isScrolled}
                />
              </div>
            )}
          </div>
          <div className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <p className="flex flex-col items-center pointer-events-auto">
              <span
                className={`font-bold transition-all duration-300 ${userType}-text ${isScrolled ? "text-[13px]" : "text-[16px]"}`}
              >
                {currentService ? currentService.name : ""}
              </span>
              {!isScrolled && (
                <span className="text-[12px] text-[#7D7D7D]">
                  {isPackageUpgrading ? (
                    <Skeleton className="h-4 w-20 inline-block align-middle" />
                  ) : (
                    bookingToUse?.option?.title ||
                    `${bookingToUse?.option?.quantity || 0} Files`
                  )}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-x-2 shrink-0">
            <div className="flex justify-center items-center gap-x-2 md:gap-x-[14px] shrink-0">
              {/* {(userType === 'agent') && (
                                <Button
                                    onClick={() => {
                                        if (isHidingMode) {
                                            handleHideSubmit();
                                        } else {
                                            setIsHidingMode(true);
                                            setFilesToHide(new Set());
                                        }
                                    }}
                                    variant={isHidingMode ? 'default' : 'outline'}
                                    className={`flex justify-center items-center transition-all duration-300 ${
                                        isScrolled ? "h-[28px] w-[100px] text-[11px]" : "h-[32px] w-[120px]"
                                    } ${isHidingMode ? 'bg-[#E06D5E] hover:bg-[#c45a4d] text-white' : 'border-[#E06D5E] text-[#E06D5E] hover:bg-red-50'}`}
                                >
                                    {isHidingMode ? 'Save' : 'Hide Media'}
                                </Button>
                            )} */}
              {!isHidingMode && userType === "vendor" && reviewFilesEnabled && (
                <Button
                  onClick={handleSubmitAdminApproval}
                  disabled={isSubmitting}
                  className={`${mediaUploaded ? "bg-[#6BAE41] hover:bg-[#7dc94f]" : `${userType}-bg hover-${userType}-bg`} flex justify-center items-center font-alexandria transition-all duration-300 ${
                    isScrolled
                      ? "h-[24px] min-w-[100px] w-fit px-2 text-[10px]"
                      : "h-[26px] min-w-[120px] text-[10px] md:h-[32px] md:min-w-[150px] w-fit px-2 md:px-4 md:text-[12px]"
                  }`}
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : mediaUploaded ? (
                    <Check color="#fff" size={14} className="mr-2" />
                  ) : null}
                  {mediaUploaded ? "Submitted" : "Submit for Admin Approval"}
                </Button>
              )}
              {!isHidingMode &&
                (userType === "admin" ||
                  userType === "subaccount" ||
                  userType === "agent_admin" ||
                  userType === "assistant" ||
                  (userType === "vendor" && !reviewFilesEnabled)) &&
                onSendToClient && (
                  <SendToClientButton
                    onClick={onSendToClient}
                    orderData={orderData}
                    currentService={currentService}
                    currentBookedService={currentBookedService}
                    isScrolled={isScrolled}
                  />
                )}

              <AgentNotificationModal
                open={showEmailConfirmation}
                onClose={() => setShowEmailConfirmation(false)}
                serviceDate={currentService ? currentService : null}
                orderData={orderData ? orderData : null}
              />
              {userType === "agent" ? (
                (() => {
                  let currentUserObj: any = null;
                  if (typeof window !== "undefined") {
                    try {
                      const raw = localStorage.getItem("userInfo");
                      if (raw) currentUserObj = JSON.parse(raw);
                    } catch {}
                  }
                  const splitState = getSplitServicePaymentState({
                    invoices,
                    booking: bookingToUse,
                    orderData,
                    userType,
                    currentUser: currentUserObj,
                  });
                  const isPaidForViewer =
                    paymentSuccess ||
                    bookingToUse?.payment_status == "PAID" ||
                    orderData?.payment_status === "PAID" ||
                    splitState.isOwnSharePaid;
                  const isRefundedForViewer =
                    bookingToUse?.payment_status === "REFUNDED" ||
                    orderData?.payment_status === "REFUNDED";
                  return (
                <div className="flex items-center gap-[5px] md:gap-[10px] md:mr-2">
                  <div className="flex flex-col justify-center items-end mr-1 md:mr-2 text-right">
                    <p
                      className={`text-[13px] md:text-[18px] ${isRefundedForViewer ? "text-[#D0021B]" : isPaidForViewer ? "text-[#6BAE41]" : "text-[#E06D5E]"} leading-none mb-1`}
                    >
                      $
                      {(
                        parseFloat(bookingToUse?.option?.amount || "0") +
                        (gstRate
                          ? parseFloat(bookingToUse?.option?.amount || "0") *
                            gstRate
                          : 0)
                      ).toFixed(2)}
                    </p>
                    <p className="text-[#7D7D7D] text-[9px] md:text-[10px] leading-none">
                      {gstRate ? (
                        `incl. $${(parseFloat(bookingToUse?.option?.amount || "0") * gstRate).toFixed(2)} GST`
                      ) : isPackageUpgrading ? (
                        <Skeleton className="h-3 w-10 inline-block align-middle" />
                      ) : (
                        `${bookingToUse?.option?.quantity || 1} Files`
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                  <Button
                    disabled={
                      isOpeningInvoice ||
                      (!bookingToUse?.is_completed &&
                        !isPaidForViewer &&
                        !isRefundedForViewer)
                    }
                    onClick={async () => {
                      setIsOpeningInvoice(true);
                      try {
                        await onOpenInvoice?.(
                          currentService?.name,
                          bookingToUse?.uuid,
                        );
                      } finally {
                        setIsOpeningInvoice(false);
                      }
                    }}
                    className={`h-[24px] min-w-[60px] text-[10px] md:h-[32px] md:min-w-[100px] md:text-[13px] flex justify-center items-center cursor-pointer px-2 md:px-4 text-white rounded-md font-semibold
                                            ${
                                              isRefundedForViewer
                                                ? "bg-[#D0021B] hover:bg-[#b00217]"
                                                : isPaidForViewer
                                                  ? "bg-[#6BAE41] hover:bg-[#5fa43a]"
                                                  : !bookingToUse?.is_completed
                                                    ? "bg-[#9E9E9E] hover:bg-[#9E9E9E] opacity-80 cursor-not-allowed"
                                                    : "bg-[#DC9600] hover:bg-[#eda304]"
                                            }`}
                    title={
                      !bookingToUse?.is_completed && !isPaidForViewer
                        ? "Service is currently in progress. It will be available to download once completed."
                        : undefined
                    }
                  >
                    {isOpeningInvoice ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isRefundedForViewer ? (
                      "Refunded"
                    ) : isPaidForViewer ? (
                      "Paid"
                    ) : !bookingToUse?.is_completed ? (
                      "In Progress"
                    ) : (
                      "Pay to Download"
                    )}
                  </Button>
                  {splitState.pendingNote && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInvoice?.(currentService?.name, bookingToUse?.uuid)
                      }
                      className="text-[10px] leading-tight text-amber-700 hover:text-amber-900 hover:underline font-medium whitespace-nowrap cursor-pointer"
                    >
                      {splitState.pendingNote}
                    </button>
                  )}
                  </div>
                </div>
                  );
                })()
              ) : userType === "admin" ? (
                <div className="flex items-center gap-[5px] md:gap-[10px] md:mr-2">
                  <div className="flex flex-col justify-center items-end mr-1 md:mr-2 text-right">
                    <p
                      className={`text-[13px] md:text-[18px] ${bookingToUse?.payment_status === "REFUNDED" || orderData?.payment_status === "REFUNDED" ? "text-[#D0021B]" : paymentSuccess || bookingToUse?.payment_status == "PAID" || orderData?.payment_status === "PAID" ? "text-[#6BAE41]" : "text-[#E06D5E]"} leading-none mb-1`}
                    >
                      $
                      {(
                        parseFloat(bookingToUse?.option?.amount || "0") +
                        (gstRate
                          ? parseFloat(bookingToUse?.option?.amount || "0") *
                            gstRate
                          : 0)
                      ).toFixed(2)}
                    </p>
                    <p className="text-[#7D7D7D] text-[9px] md:text-[10px] leading-none">
                      {gstRate ? (
                        `incl. $${(parseFloat(bookingToUse?.option?.amount || "0") * gstRate).toFixed(2)} GST`
                      ) : isPackageUpgrading ? (
                        <Skeleton className="h-3 w-10 inline-block align-middle" />
                      ) : (
                        `${bookingToUse?.option?.quantity || 1} Files`
                      )}
                    </p>
                  </div>
                  <Button
                    disabled={isOpeningInvoice}
                    onClick={async () => {
                      setIsOpeningInvoice(true);
                      try {
                        await onOpenInvoice?.(
                          currentService?.name,
                          bookingToUse?.uuid,
                        );
                      } finally {
                        setIsOpeningInvoice(false);
                      }
                    }}
                    className={`h-[24px] w-[60px] text-[10px] md:h-[32px] md:w-[100px] md:text-[14px] flex justify-center items-center font-bold text-white cursor-pointer px-1 md:px-4
                                            ${
                                              bookingToUse?.payment_status ===
                                                "REFUNDED" ||
                                              orderData?.payment_status ===
                                                "REFUNDED"
                                                ? "bg-[#D0021B] hover:bg-[#b00217]"
                                                : paymentSuccess ||
                                                    bookingToUse?.payment_status ==
                                                      "PAID" ||
                                                    orderData?.payment_status ===
                                                      "PAID"
                                                  ? "bg-[#6BAE41] hover:bg-[#5fa43a]"
                                                  : "bg-[#DC9600] hover:bg-[#eda304]"
                                            }`}
                  >
                    {isOpeningInvoice ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : bookingToUse?.payment_status === "REFUNDED" ||
                      orderData?.payment_status === "REFUNDED" ? (
                      "REFUNDED"
                    ) : bookingToUse?.payment_status == "PAID" ||
                      orderData?.payment_status === "PAID" ? (
                      "PAID"
                    ) : (
                      "UNPAID"
                    )}
                  </Button>
                </div>
              ) : null}
              <PayInvoiceModal
                open={openPaymentModal}
                setOpen={setOpenPaymentModal}
                success={paymentSuccess}
                setSuccess={setPaymentSuccess}
              />
              <UpgradeServicePopup
                open={openUpgrade}
                setOpen={setOpenUpgrade}
                currentService={currentService}
                currentOption={bookingToUse?.option}
                orderData={orderData}
                currentBookedService={currentBookedService}
                onSuccess={onRefreshAll}
              />
            </div>
            <input
              type="file"
              accept="image/*,application/pdf"
              multiple
              ref={fileInputRef}
              className="hidden"
              onChange={(e) => {
                const selected = Array.from(e.target.files || []);
                handleFilesChange(selected);
                e.target.value = "";
              }}
            />
            <FilePreviewModal
              type="floor_plans"
              open={openPreview}
              onOpenChange={() => {
                setOpenPreview(false);
              }}
              files={files}
              setSelectedFiles={setFloorFiles}
              serviceUuid={currentService?.uuid || ""}
              reviewFilesEnabled={reviewFilesEnabled}
              onSave={onSave}
              floorPlanSuggestions={floorPlans}
            />
          </div>
        </div>
      )}
      {userType === "admin" && (
        <div className="">
          {/* {!success ? (
                                    <Button
                                        onClick={() => setOpenPayment(true)}
                                        className="bg-[#4290E9] text-white hover:bg-[#4999f5] cursor-pointer  h-[32px]"
                                    >
                                        Add Manual Payment
                                    </Button>
                                ) : (
                                    <Button
                                        // disabled
                                        className="bg-[#6BAE41] hover:bg-[#7dc94f]  text-white  h-[32px] flex items-center gap-2 cursor-default"
                                    >
                                        <CheckCircle2 className="w-5 h-5" />
                                        Payment Added
                                    </Button>
                                )} */}

          {/* Popup */}
          <ManualPayment
            open={openPayment}
            setOpen={setOpenPayment}
            addPayment={handleAddPayment}
          />
        </div>
      )}
      {!isListing && (
        <div
          className={`p-3 md:p-4 flex flex-row flex-wrap justify-between items-center gap-x-4 gap-y-3 border-b border-gray-200 font-alexandria`}
        >
          <div className="flex items-center gap-2 w-auto">
            <div>
              <ModeToggle
                mode={fileManagerMode}
                onModeChange={handleModeChange}
                isAlwaysSort={isAlwaysSort}
                isSaving={isSaving}
              />
            </div>
            <GridSizeToggle />
          </div>

          <div className="flex items-center gap-4 md:gap-8 flex-wrap w-auto justify-end">
            <div className="flex flex-col items-center">
              <span className="text-[20px] md:text-[26px] font-medium text-[#666666] leading-none">
                {currentServiceFiles?.filter(
                  (f) => !f.is_deleted && !f.is_complimentary,
                ).length || 0}
              </span>
              <span className="text-[11px] md:text-[12px] text-[#666666] mt-1">
                Total Files
              </span>
              {(() => {
                const complimentaryCount =
                  currentServiceFiles?.filter(
                    (f) => !f.is_deleted && f.is_complimentary,
                  ).length || 0;
                return (
                  complimentaryCount > 0 && (
                    <span
                      className="text-[10px] md:text-[11px] text-[#6BAE41] font-medium mt-0.5 whitespace-nowrap"
                      title={`${complimentaryCount} complimentary file${complimentaryCount !== 1 ? "s" : ""}`}
                    >
                      +{complimentaryCount} complimentary
                    </span>
                  )
                );
              })()}
            </div>
            {/* {userType !== 'vendor' && (
                            <Button
                                variant="outline"
                                onClick={() => setOpenUpgrade(true)}
                                className={`${userType}-bg hover-${userType}-bg text-white hover:!text-white hover:brightness-90 h-[28px] md:h-[32px] w-auto px-2 md:px-4 flex justify-center items-center ml-2 border-none text-[11px] md:text-sm`}
                            >
                                Upgrade Plan
                            </Button>
                        )} */}
          </div>
        </div>
      )}
      <div className="w-full px-4 md:px-[200px] pt-6 md:pt-[54px]">
        <div className="w-full px-2 md:px-[80px] pb-8 md:pb-[60px] gap-y-6">
          <p className={`font-semibold text-lg ${userType}-text uppercase`}>
            Square Footage
          </p>
          <div className="flex justify-center w-full">
            <div className="w-full md:w-[700px] pt-4 md:pt-6 overflow-x-auto">
              <SquareFootage
                currentOrder={orderData || undefined}
                currentService={bookingToUse}
              />
            </div>
          </div>
          {userType !== "agent" && (
            <div className="flex items-center justify-end pt-6">
              <Button
                onClick={() => setOpen(true)}
                className={`w-[150px] md:w-[143px] h-[32px] md:h-[32px]  justify-center rounded-[6px] font-raleway border-[1px] ${userType}-border ${userType}-bg text-[14px] md:text-[16px] font-[600] text-[#EEEEEE] flex gap-[5px] items-center hover:text-[#fff] hover-${userType}-bg`}
              >
                Edit
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="w-full pb-[54px] flex flex-col items-center justify-center">
        {userType === "vendor" && reviewFilesEnabled && (
          <div className="w-[80%] max-w-[800px] mb-6 p-4 border border-blue-200 bg-blue-50 rounded-[8px] flex items-start gap-3 font-alexandria shadow-sm self-center">
            <span className="text-[18px] text-blue-600 mt-0.5">ℹ️</span>
            <p className="text-[13px] text-blue-700 leading-relaxed font-medium">
              Your uploads are undergoing Admin Approval. Once approved by the
              administrator, they will be released to the booking agent.
            </p>
          </div>
        )}
        {fileItems.length > 0 && (
          <div className="w-[95%] max-w-[1200px] mb-4 p-3.5 border border-blue-200 bg-blue-50/70 rounded-[8px] flex items-start sm:items-center gap-3 font-alexandria shadow-sm self-center">
            <span className="text-[18px] text-blue-600 mt-0.5 sm:mt-0">ℹ️</span>
            <p className="text-[12px] sm:text-[13px] text-blue-900 leading-relaxed font-medium">
              <strong className="font-semibold text-blue-950">
                Public Tour Display:
              </strong>{" "}
              The top-ranked branded and unbranded floor plans (#1) will be
              featured as the primary view in their respective tours. Switch to
              Reorder mode to rearrange their display order.
            </p>
          </div>
        )}
        <DualModeFileManager
          mode={fileManagerMode}
          items={fileItems}
          onItemsChange={(newItems) => {
            setFileItems(newItems);

            const newlyChangedFiles: Files[] = [];
            newItems.forEach((item, index) => {
              const newSortOrder = index + 1;
              if (item.status === "local") {
                // For files not yet uploaded, update SelectedFiles
                setFloorFiles((prev) =>
                  prev.map((f) => {
                    if (f.file === item.file) {
                      return { ...f, sort_order: newSortOrder };
                    }
                    return f;
                  }),
                );
              } else if (item.status === "uploaded" && filesData) {
                // For existing files, update FilesData and mark as changed
                const fileObj = filesData.files.find(
                  (f) => f.uuid === item.serverId,
                );
                if (fileObj && fileObj.sort_order !== newSortOrder) {
                  newlyChangedFiles.push({
                    ...fileObj,
                    sort_order: newSortOrder,
                  });
                }
              }
            });

            if (newlyChangedFiles.length > 0) {
              setChangedFileUuids((prevSet) => {
                const newSet = new Set(prevSet);
                newlyChangedFiles.forEach((f) => newSet.add(f.uuid));
                return newSet;
              });

              setFilesData((prev) => {
                if (!prev) return prev;
                const changedMap = new Map(
                  newlyChangedFiles.map((f) => [f.uuid, f.sort_order]),
                );
                return {
                  ...prev,
                  files: prev.files.map((f) => {
                    const updatedSort = changedMap.get(f.uuid);
                    if (updatedSort !== undefined) {
                      return { ...f, sort_order: updatedSort };
                    }
                    return f;
                  }),
                };
              });

              if (isAlwaysSort && onSave) {
                onSave(newlyChangedFiles);
              }
            }
          }}
          onDropFiles={handleFilesChange}
          onClickUpload={
            userType === "agent" || isServiceCancelled
              ? undefined
              : () => fileInputRef.current?.click()
          }
          renderItem={renderFileItem}
          disabled={isSaving}
          userTypeOverride={userType}
          onSave={onSave}
          savedFilesAction={adminSavedFilesAction}
          singleAccordionTitle="all floor plans"
          hideDashedBorder={true}
          uploadSubtitle="RAW, JPG, PNG, PDF"
          uploadSizeText="Max 100MB per file"
          modeToggleButton={
            <ModeToggle
              mode={fileManagerMode}
              onModeChange={handleModeChange}
              isAlwaysSort={isAlwaysSort}
              isSaving={isSaving}
            />
          }
        />
      </div>
      <ConfirmationDialog
        open={showConfirmation}
        setOpen={setShowConfirmation}
        onConfirm={confirmAndExecute}
        showAgain={showAgain}
        toggleShowAgain={() => setShowAgain(!showAgain)}
      />
      <HouseSheetModal
        setArea={setArea}
        uuid={orderData?.uuid}
        open={open}
        setOpen={setOpen}
        onSuccess={async (updatedOrder) => {
          if (updatedOrder && setOrderData) {
            setOrderData(updatedOrder);
          }
          if (onRefreshAll) {
            await onRefreshAll();
          }
        }}
      />

      <PhotoPreviewModal
        open={imagePopupOpen}
        onClose={() => {
          setImagePopupOpen(false);
          setEditingFile(null);
        }}
        file={
          editingFile && "file" in editingFile
            ? editingFile.file
            : selectedImageUrl
        }
        title={(() => {
          if (!editingFile) return "Floor Plan";
          if ("file" in editingFile) {
            if (
              editingFile.group &&
              typeof editingFile.group === "string" &&
              editingFile.group.trim()
            ) {
              return editingFile.group.trim();
            }
            if (
              editingFile.type &&
              editingFile.type !== "photo" &&
              editingFile.type !== "document" &&
              editingFile.type !== "pdf"
            ) {
              return editingFile.type;
            }
            return "Floor Plan";
          }
          const f = editingFile as Files;
          if (f.group && typeof f.group === "string" && f.group.trim()) {
            return f.group.trim();
          }
          if (
            f.type &&
            f.type !== "photo" &&
            f.type !== "document" &&
            f.type !== "pdf"
          ) {
            return f.type;
          }
          return "Floor Plan";
        })()}
        initialName={(() => {
          if (!editingFile) return "Floor Plan";
          if ("file" in editingFile) {
            if (
              editingFile.group &&
              typeof editingFile.group === "string" &&
              editingFile.group.trim()
            ) {
              return editingFile.group.trim();
            }
            if (
              editingFile.type &&
              editingFile.type !== "photo" &&
              editingFile.type !== "document" &&
              editingFile.type !== "pdf"
            ) {
              return editingFile.type;
            }
            return "Floor Plan";
          }
          const f = editingFile as Files;
          if (f.group && typeof f.group === "string" && f.group.trim()) {
            return f.group.trim();
          }
          if (
            f.type &&
            f.type !== "photo" &&
            f.type !== "document" &&
            f.type !== "pdf"
          ) {
            return f.type;
          }
          return "Floor Plan";
        })()}
        initialSubtype={
          editingFile
            ? "file" in editingFile
              ? (editingFile as any).subtype
              : (editingFile as Files).subtype
            : null
        }
        type="floor_plans"
        suggestions={floorPlans}
        isPaid={Boolean(
          orderData?.release_media_before_payment ||
          bookingToUse?.payment_status === "PAID" ||
          orderData?.payment_status === "PAID" ||
          (bookingToUse as any)?.media_access === true ||
          (bookingToUse?.service as any)?.media_access === true ||
          (editingFile &&
            !("file" in editingFile) &&
            ((editingFile as Files).is_complimentary ||
              (editingFile as Files).is_paid)),
        )}
        isAgentApproved={
          editingFile && !("file" in editingFile)
            ? (editingFile as Files).is_agent_approved
            : false
        }
        onSave={(newName, newSubtype) => {
          if (!editingFile) return;

          if ("file" in editingFile) {
            // Unsaved
            setFloorFiles((prev) =>
              prev.map((f) => {
                if (f.file === editingFile.file) {
                  return {
                    ...f,
                    type: newName,
                    group: newName,
                    subtype: newSubtype !== undefined ? newSubtype : f.subtype,
                  };
                }
                return f;
              }),
            );
            setFileItems((prev) =>
              prev.map((item) => {
                if (
                  item.originalData &&
                  "file" in item.originalData &&
                  item.originalData.file === editingFile.file
                ) {
                  return {
                    ...item,
                    originalData: {
                      ...item.originalData,
                      type: newName,
                      group: newName,
                      subtype:
                        newSubtype !== undefined
                          ? newSubtype
                          : item.originalData.subtype,
                    },
                  };
                }
                return item;
              }),
            );
          } else {
            // Saved
            const targetUuid = (editingFile as Files).uuid;
            setChangedFileUuids((prevSet) => {
              const newSet = new Set(prevSet);
              newSet.add(targetUuid);
              return newSet;
            });

            setFilesData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                files: prev.files.map((f) => {
                  if (f.uuid === targetUuid) {
                    return {
                      ...f,
                      group: newName,
                      type: newName,
                      subtype:
                        newSubtype !== undefined ? newSubtype : f.subtype,
                    };
                  }
                  return f;
                }),
              };
            });

            setFileItems((prev) =>
              prev.map((item) => {
                if (
                  item.serverId === targetUuid ||
                  (item.originalData &&
                    "uuid" in item.originalData &&
                    item.originalData.uuid === targetUuid)
                ) {
                  return {
                    ...item,
                    originalData: {
                      ...item.originalData,
                      group: newName,
                      type: newName,
                      subtype:
                        newSubtype !== undefined
                          ? newSubtype
                          : item.originalData?.subtype,
                    },
                  };
                }
                return item;
              }),
            );

            if (onSave) {
              onSave();
            }
          }
        }}
        onDelete={
          editingFile
            ? () => {
                if ("file" in editingFile) {
                  // Unsaved
                  setFloorFiles((prev) =>
                    prev.map((f) =>
                      f.file === editingFile.file
                        ? { ...f, is_deleted: true }
                        : f,
                    ),
                  );
                } else if ((editingFile as Files).uuid) {
                  // Saved
                  handleDeleteUploadedFile((editingFile as Files).uuid);
                }
              }
            : undefined
        }
        onReplace={
          editingFile && "file" in editingFile && !isServiceCancelled
            ? () => {
                setReplacingFile(editingFile.file);
                fileInputRef.current?.click();
              }
            : undefined
        }
      />
      <DownloadModal
        open={showDownloadModal}
        onClose={() => setShowDownloadModal(false)}
        // localFiles={floorFiles}
        apiFiles={currentServiceFiles || []}
      />
    </div>
  );
};

export default Service;

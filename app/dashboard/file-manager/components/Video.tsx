import React, {
  useRef,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import CopyableFileName from "./CopyableFileName";
import FilePreviewModal from "./FilePreviewModal";
import SendToClientButton from "./SendToClientButton";
import { getSplitServicePaymentState } from "./splitPaymentStatus";
import { naturalSortFiles } from "../utils/naturalSort";
import { Check, PlayCircle, Loader2, Eye, EyeOff, Trash2, Film } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DownloadIcon } from "@/components/Icons";
import { Button } from "@/components/ui/button";
import { Services } from "../../services/page";
import {
  Files,
  SelectedFiles,
  useFileManagerContext,
} from "../FileManagerContext";
import { toast } from "sonner";
import ManualPayment from "./ManualPayment";
import { useAppContext } from "@/app/context/AppContext";
import { Order, OrderService } from "../../orders/page";
import UpgradeServicePopup from "./UpgradeServicePopup";
import SelectMediaRequiredModal from "./SelectMediaRequiredModal";
import PayInvoiceModal from "./PayInvoiceModal";
import AgentNotificationModal from "./AgentNotificationModal";
import DownloadModal from "./DownloadModal";
import PhotoPreviewModal from "./PhotoPreviewModal";
import { Skeleton } from "@/components/ui/skeleton";
import { DownloadFile, HideMediaFiles, GetFilesData } from "../file-manager";
import { S3UploadService } from "@/lib/upload/s3-service";
import { OptimizedImagePreview } from "./OptimizedPreview";
import { DualModeFileManager } from "./dual-mode/DualModeFileManager";
import { ModeToggle } from "./dual-mode/ModeToggle";
import { FileItem, DualMode } from "./dual-mode/types";
import { GridSizeToggle } from "./dual-mode/GridSizeToggle";
import { MediaDateBoundary } from "./FileManager";
import ConfirmationDialog from "@/components/ConfirmationDialog";
import { api } from "@/lib/api";
const isVideoUrl = (url?: string): boolean => {
  if (!url) return false;
  const clean = url.split("?")[0].split("#")[0].toLowerCase();
  return /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(clean);
};

const VideoThumbnailDisplay = ({
  thumbUrl,
  videoUrl,
  isAdminApproved,
  reviewFilesEnabled,
  userType,
  isDragging,
  isHidden,
  letterboxClass = "object-contain",
}: {
  file: any;
  thumbUrl?: string;
  videoUrl?: string;
  isAdminApproved?: boolean;
  reviewFilesEnabled?: boolean;
  userType?: string;
  isDragging?: boolean;
  isHidden?: boolean;
  letterboxClass?: string;
}) => {
  const [imgError, setImgError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const hasValidThumb =
    Boolean(thumbUrl && thumbUrl.trim() !== "") &&
    !isVideoUrl(thumbUrl) &&
    !imgError;
  const stateClasses = `${!isAdminApproved && reviewFilesEnabled && userType === "admin" ? "opacity-70" : ""} ${isDragging ? "opacity-0" : "opacity-100"} ${isHidden ? "grayscale opacity-60" : ""}`;
  const commonClass = `absolute inset-0 w-full h-full ${letterboxClass} ${stateClasses}`;

  if (hasValidThumb) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={thumbUrl}
        alt="Video thumbnail"
        onError={() => setImgError(true)}
        className={commonClass}
      />
    );
  }

  return (
    <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 flex items-center justify-center">
      {(!videoReady || videoError || !videoUrl) && (
        <Film className="w-9 h-9 text-white/40" />
      )}
      {videoUrl && !videoError && (
        <video
          src={`${videoUrl}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          onLoadedData={() => setVideoReady(true)}
          onError={() => setVideoError(true)}
          className={`absolute inset-0 w-full h-full ${letterboxClass} transition-opacity duration-300 ${
            videoReady ? stateClasses : "opacity-0"
          }`}
        />
      )}
    </div>
  );
};

const isVideoFile = (file: File) =>
  file.type.startsWith("video/") ||
  /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(file.name);

function Video({
  currentService,
  orderData,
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
  mediaTypeToggle,
  defaultComplimentary = false,
  afterHeaderContent,
  hideUploadBox = false,
  customBodyContent,
  downloadFilesOverride,
}: {
  currentService?: Services;
  orderData: Order | null;
  isListing?: boolean;
  reviewFilesEnabled?: boolean;
  onSave?: (overrideChangedFiles?: Files[]) => void;
  mediaDateBoundary?: MediaDateBoundary;
  currentBookedService?: OrderService;
  onOpenInvoice?: (serviceName?: string, orderServiceUuid?: string) => void;
  gstRate?: number;
  isScrolled?: boolean;
  stickyOffset?: number;
  onShowHiddenMedia?: () => void;
  onRefreshAll?: () => Promise<void> | void;
  onSendToClient?: () => void;
  invoices?: any[];
  mediaTypeToggle?: React.ReactNode;
  defaultComplimentary?: boolean;
  afterHeaderContent?: React.ReactNode;
  hideUploadBox?: boolean;
  customBodyContent?: React.ReactNode;
  downloadFilesOverride?: Files[];
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [mediaUploaded, setMediaUploaded] = useState<boolean>(false);
  const [open, setOpen] = useState(false);
  const [openPayment, setOpenPayment] = useState(false);
  const [isHiding, setIsHiding] = useState(false);
  const [, setSuccess] = useState(false);
  const [openUpgrade, setOpenUpgrade] = useState(false);
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [showSelectMediaModal, setShowSelectMediaModal] = useState(false);
  const galleryContainerRef = useRef<HTMLDivElement | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [isOpeningInvoice, setIsOpeningInvoice] = useState(false);
  const {
    selectedVideoFiles,
    setSelectedVideoFiles,
    setSelectedFiles,
    filesData,
    setFilesData,
    setChangedFileUuids,
    setSelectionChangedUuids,
    fileManagerMode,
    setFileManagerMode,
    imagesPerRow,
    filesToHide,
    setFilesToHide,
    isHidingMode,
    setIsHidingMode,
    approvalSelectedUuids,
    setApprovalSelectedUuids,
    tourSettings,
    tourDefaultSettings,
    isSaving,
    isPackageUpgrading,
  } = useFileManagerContext();
  const [downloadingFiles, setDownloadingFiles] = useState<
    Record<string, boolean>
  >({});
  const isAlwaysSort = Boolean(
    tourSettings?.always_enable_sorting ??
    tourDefaultSettings?.always_enable_sorting,
  );
  const isReorderActive = fileManagerMode === "reorder" && !isAlwaysSort;
  // Letterbox Correction (global tour setting): ON → object-contain (original ratio + black bars), OFF → object-cover (fill card)
  const letterboxClass = tourDefaultSettings?.letterbox_correction
    ? "object-contain"
    : "object-cover";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [fileToDeleteUuid, setFileToDeleteUuid] = useState<string | null>(null);
  const [imagePopupOpen, setImagePopupOpen] = useState(false);
  const [selectedVideoUrl, setSelectedVideoUrl] = useState<string>("");
  const [editingFile, setEditingFile] = useState<SelectedFiles | Files | null>(
    null,
  );
  const [replacingFile, setReplacingFile] = useState<File | null>(null);
  const [updatingThumbnailUuid, setUpdatingThumbnailUuid] = useState<
    string | null
  >(null);
  const [uploadingThumbnailUuid, setUploadingThumbnailUuid] = useState<
    string | null
  >(null);
  const thumbnailUpdateRef = useRef<HTMLInputElement | null>(null);
  const [localThumbnailPreviews, setLocalThumbnailPreviews] = useState<
    Record<string, string>
  >({});
  const previewsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    previewsRef.current = localThumbnailPreviews;
  }, [localThumbnailPreviews]);

  useEffect(() => {
    return () => {
      Object.values(previewsRef.current).forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch (e) {
          console.error(e);
        }
      });
    };
  }, []);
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

  const videoOptions = [
    "Branded Video",
    "Unbranded Video",
    "Social Media Teaser",
    "Reel / Short",
    "Aerial Highlight",
  ];

  const API_URL = process.env.NEXT_PUBLIC_FILES_API_URL;

  const handleModeChange = (newMode: DualMode) => {
    setFileManagerMode(newMode);
    if (newMode === "upload" && onSave) {
      onSave(); // Trigger API request
    }
  };

  // Filter existing files safely with useMemo
  const currentServiceFiles = useMemo(() => {
    let files = filesData?.files
      ?.filter((file) => {
        if (
          file?.service?.uuid !== currentService?.uuid ||
          file.type !== "video"
        )
          return false;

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

    // If Agent, only show admin-approved files once service is sent to client (is_completed)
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

  const isServiceCancelled =
    currentBookedService?.status === "cancelled" ||
    (currentBookedService?.service as any)?.status === "cancelled";

  const handleFileInputClick = () => {
    if (isServiceCancelled) {
      toast.error("Cannot upload files to a cancelled service.");
      return;
    }
    setFiles([]);
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 0) {
      if (replacingFile) {
        const replacement = selected.find(isVideoFile);
        if (!replacement) {
          toast.error("Please select a video file to replace this video.");
          e.target.value = "";
          return;
        }
        setSelectedVideoFiles((prev) =>
          prev.map((f) => {
            if (f.file === replacingFile) {
              return { ...f, file: replacement };
            }
            return f;
          }),
        );
        setReplacingFile(null);
        setFiles([]);
        e.target.value = "";
        return;
      }
      setFiles(naturalSortFiles(selected));
    }
    e.target.value = "";
  };

  const handleThumbnailFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !updatingThumbnailUuid) return;

    const uuid = updatingThumbnailUuid;
    setUpdatingThumbnailUuid(null);
    e.target.value = ""; // Reset input

    const localUrl = URL.createObjectURL(file);
    setLocalThumbnailPreviews((prev) => ({ ...prev, [uuid]: localUrl }));

    const toastId = toast.loading("Uploading thumbnail...");
    setUploadingThumbnailUuid(uuid);
    try {
      // Step 1: Request presigned URL with entity_type "video-thumbnail"
      // entity_id is the video TourFile UUID so the backend can locate the parent video record
      const presignedResponse = await S3UploadService.getPresignedUrls({
        entity_type: "video-thumbnail",
        entity_id: uuid,
        files: [
          {
            filename: file.name,
            content_type: file.type,
            size: file.size,
          },
        ],
      });

      if (
        !presignedResponse.success ||
        !presignedResponse.data.uploads.length
      ) {
        throw new Error("Failed to get presigned URL for thumbnail");
      }

      const uploadData = presignedResponse.data.uploads[0];

      // Step 2: Upload image directly to S3 via presigned URL
      await S3UploadService.uploadToS3(
        uploadData.presigned_url,
        file,
        uploadData.content_type,
      );

      // Step 3: Confirm upload — backend generates thumb (300px) & player (1280px)
      // webp variants, stores them in the video's variants JSON, and cleans up the original
      const confirmResponse = await S3UploadService.confirmUpload({
        entity_type: "video-thumbnail",
        entity_id: uuid,
        uploads: [
          {
            upload_id: uploadData.upload_id,
            s3_key: uploadData.s3_key,
            original_filename: uploadData.original_filename,
            content_type: uploadData.content_type,
          },
        ],
      });

      if (!confirmResponse.success) {
        throw new Error("Backend failed to process thumbnail variants");
      }

      // Step 4: Update local filesData state with the returned variant_urls
      const updatedFile = confirmResponse.data.files.find(
        (f) => f.uuid === uuid,
      );
      setFilesData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          files: prev.files.map((f) => {
            if (f.uuid === uuid) {
              const newVariantUrls = updatedFile?.variant_urls;
              return {
                ...f,
                variant_urls: {
                  slider: f.variant_urls?.slider || "",
                  landing: f.variant_urls?.landing || "",
                  popup: f.variant_urls?.popup || "",
                  thumb: newVariantUrls?.thumb || f.variant_urls?.thumb || "",
                },
              };
            }
            return f;
          }),
        };
      });

      toast.success("Thumbnail updated successfully!", { id: toastId });

      // Step 5: Fetch fresh data from backend
      const token = localStorage.getItem("token") || "";
      if (token && orderData?.uuid) {
        try {
          const freshFilesData = await GetFilesData(token, orderData.uuid);
          if (freshFilesData?.data?.[0]) {
            const updatedTour = freshFilesData.data[0];
            if (updatedTour.files) {
              updatedTour.files = updatedTour.files.map((f: any) => ({
                ...f,
                is_processing:
                  f.status === "processing" ||
                  f.is_processing ||
                  (f.type === "photo" &&
                    (!f.variant_urls ||
                      Object.keys(f.variant_urls).length === 0)),
              }));
            }
            setFilesData(updatedTour);

            // If backend now has the generated variant urls, we can clean up the local preview
            const newlyFetchedFile = updatedTour.files?.find(
              (f: any) => f.uuid === uuid,
            );
            if (
              newlyFetchedFile?.variant_urls?.thumb ||
              newlyFetchedFile?.thumbnail_url
            ) {
              setLocalThumbnailPreviews((prev) => {
                const next = { ...prev };
                if (next[uuid]) {
                  URL.revokeObjectURL(next[uuid]);
                  delete next[uuid];
                }
                return next;
              });
            }
          }
        } catch (fetchError) {
          console.error(
            "Failed to fetch latest files after thumbnail upload:",
            fetchError,
          );
        }
      }
    } catch (error) {
      console.error("Failed to upload thumbnail:", error);
      toast.error("Failed to update thumbnail.", { id: toastId });
      // Clean up local preview on error
      setLocalThumbnailPreviews((prev) => {
        const next = { ...prev };
        if (next[uuid]) {
          URL.revokeObjectURL(next[uuid]);
          delete next[uuid];
        }
        return next;
      });
    } finally {
      setUploadingThumbnailUuid(null);
    }
  };

  const handleFilesChange = (selectedVideoFiles: File[]) => {
    setFiles(selectedVideoFiles);
  };

  useEffect(() => {
    if (files.length > 0) {
      setOpen(true);
    }
  }, [files]);
  const bookingToUse =
    currentBookedService ||
    orderData?.services.find(
      (service) => service.service.uuid === currentService?.uuid,
    );

  const filesForService = useMemo(() => {
    return selectedVideoFiles.filter(
      (f) => f.service_id === currentService?.uuid,
    );
  }, [selectedVideoFiles, currentService?.uuid]);

  const [fileItems, setFileItems] = useState<FileItem[]>([]);

  useEffect(() => {
    const sortedServerFiles = (currentServiceFiles || []).map((f, index) => ({
      clientId: f.uuid,
      serverId: f.uuid,
      url:
        f.variant_urls?.thumb ||
        f.thumbnail_url ||
        f.url ||
        `${API_URL}/${f.file_path}`,
      status: "uploaded" as const,
      order: f.sort_order !== undefined ? f.sort_order : index + 1,
      originalData: f,
    }));

    const localItems = filesForService.map((f, index) => {
      const existing = fileItems.find((item) => item.file === f.file);
      return {
        clientId: existing ? existing.clientId : crypto.randomUUID(),
        file: f.file,
        url: URL.createObjectURL(f.file),
        status: "local" as const,
        order:
          f.sort_order !== undefined
            ? f.sort_order
            : sortedServerFiles.length + index + 1,
        originalData: f,
      };
    });

    // Combine them and sort by order
    setFileItems(
      [...localItems, ...sortedServerFiles].sort((a, b) => a.order - b.order),
    );

    return () => {
      localItems.forEach((item) => URL.revokeObjectURL(item.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentServiceFiles, filesForService]);

  const handleFileItemsChange = (newItems: FileItem[]) => {
    setFileItems(newItems);

    const newlyChangedFiles: Files[] = [];
    newItems.forEach((item, index) => {
      const newSortOrder = index + 1;
      if (item.status === "local") {
        // For files not yet uploaded, update SelectedFiles
        setSelectedVideoFiles((prev) =>
          prev.map((f) => {
            if (f.file === item.file) {
              return { ...f, sort_order: newSortOrder };
            }
            return f;
          }),
        );
      } else if (item.status === "uploaded" && filesData) {
        // For existing files, update FilesData and mark as changed
        const fileObj = filesData.files.find((f) => f.uuid === item.serverId);
        if (fileObj && fileObj.sort_order !== newSortOrder) {
          newlyChangedFiles.push({ ...fileObj, sort_order: newSortOrder });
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
  };

  const handleDropFiles = (droppedFiles: File[]) => {
    if (userType === "agent" || isServiceCancelled) {
      if (isServiceCancelled) {
        toast.error("Cannot upload files to a cancelled service.");
      }
      return;
    }

    if (droppedFiles.length > 0) {
      handleFilesChange(droppedFiles);
    }
  };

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

  const handleDeleteUploadedFile = useCallback((fileUuid: string) => {
    setFileToDeleteUuid(fileUuid);
  }, []);

  const executeDeleteUploadedFile = useCallback(
    async (fileUuid: string) => {
      try {
        await S3UploadService.deleteUploads({
          uuids: [fileUuid],
          type: "tour-file",
        });

        if (filesData) {
          setFilesData((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              files: prev.files.filter((f) => f.uuid !== fileUuid),
            };
          });
        }
        toast.success("File deleted successfully");
      } catch (err) {
        console.error("Delete error:", err);
        toast.error("Failed to delete file. Please try again.");
      }
    },
    [filesData, setFilesData],
  );

  const handleToggleComplimentary = useCallback(
    async (fileUuid: string, currentVal: boolean) => {
      const newVal = !currentVal;
      setFilesData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          files: prev.files.map((f) =>
            f.uuid === fileUuid ? { ...f, is_complimentary: newVal } : f,
          ),
        };
      });
      setChangedFileUuids((prevSet) => {
        const next = new Set(prevSet);
        next.add(fileUuid);
        return next;
      });
      toast.success(
        newVal
          ? "File marked as complimentary"
          : "Complimentary status removed",
      );
    },
    [setFilesData, setChangedFileUuids],
  );

  const renderFileItem = useCallback(
    (item: FileItem, isDragging?: boolean) => {
      const isLocal = item.status === "local";
      const file = item.originalData;

      if (!file) return null;

      const idx = fileItems.findIndex((f) => f.clientId === item.clientId);
      const totalUploaded = currentServiceFiles?.length || 0;

      return (
        <div
          className="h-auto relative group flex flex-col overflow-hidden"
          style={{ backgroundColor: `var(--${userType}-page-bg, #BBBBBB)` }}
        >
          <div className="relative w-full aspect-video bg-black overflow-hidden">
            {file.is_complimentary && (
              <div className="absolute top-0 left-1/2 -translate-x-1/2 bg-[#DC9600] text-white text-[8px] sm:text-[10px] px-3 sm:px-4 py-0.5 rounded-b-xl font-medium z-[100] flex items-center justify-center shadow-md">
                Complimentary
              </div>
            )}
            {isLocal ? (
              <>
                <OptimizedImagePreview
                  file={file.file}
                  alt="Video thumbnail"
                  isRestricted={
                    userType === "agent" &&
                    !orderData?.release_media_before_payment &&
                    bookingToUse?.payment_status !== "PAID" &&
                    orderData?.payment_status !== "PAID" &&
                    (bookingToUse as any)?.media_access !== true &&
                    (bookingToUse?.service as any)?.media_access !== true
                  }
                  className={`absolute inset-0 w-full h-full object-contain cursor-pointer transition-all duration-300 ${file.is_deleted ? "blur-[2px] opacity-40 grayscale" : ""} ${file.is_hidden ? "grayscale opacity-60" : ""}`}
                  onClick={() => {
                    if (isHidingMode && file.uuid) {
                      setFilesToHide((prev) => {
                        const next = new Set(prev);
                        if (next.has(file.uuid)) next.delete(file.uuid);
                        else next.add(file.uuid);
                        return next;
                      });
                    } else if (!isHidingMode) {
                      if (!file.is_deleted)
                        handleVideoClick(URL.createObjectURL(file.file), file);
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
                {(userType === "admin" ||
                  (userType === "agent" &&
                    (file.is_agent_approved || file.is_complimentary))) &&
                  file.uuid && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          className={`cursor-pointer absolute top-2 right-2 z-[26] bg-white/50 p-1 rounded-full hover:bg-white/80 transition ${isReorderActive ? "hidden" : "block"}`}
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
                        <p className="max-w-[220px] text-xs leading-tight">
                          {filesToHide.has(file.uuid)
                            ? "Hidden Video: Click to show on property tour & client downloads"
                            : "Visible Video: Click to hide from property tour & client downloads"}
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
                        setSelectedVideoFiles((prev) =>
                          prev.map((f) => {
                            if (
                              f.file === file.file &&
                              f.service_id === file.service_id
                            ) {
                              return { ...f, is_deleted: false };
                            }
                            return f;
                          }),
                        );
                      }}
                      className="bg-white text-black hover:bg-gray-100 h-7 px-3 text-[10px] font-bold rounded-full shadow-lg"
                    >
                      Restore
                    </Button>
                  </div>
                )}
                {userType === "admin" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div
                        className={`absolute bottom-2 left-2 z-10 ${isReorderActive ? "hidden" : "flex"} items-center bg-white/80 p-1 rounded cursor-pointer`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVideoFiles((prev) =>
                            prev.map((f) => {
                              if (
                                f.file === file.file &&
                                f.service_id === file.service_id
                              ) {
                                return {
                                  ...f,
                                  is_admin_approved: !f.is_admin_approved,
                                };
                              }
                              return f;
                            }),
                          );
                        }}
                      >
                        <div
                          className={`w-4 h-4 border rounded mr-1 flex items-center justify-center ${file.is_admin_approved ? "bg-green-500 border-green-500" : "bg-white border-gray-400"}`}
                        >
                          {file.is_admin_approved && (
                            <Check color="white" size={12} />
                          )}
                        </div>
                        <span className="text-[10px] font-bold">Approved</span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-[240px] text-xs leading-tight">
                        {file.is_admin_approved
                          ? "Admin Approved: Video has been quality checked and approved by admin, making it available for the agent to review, select, and download"
                          : "Approve Video: Click to mark video as approved by admin"}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                )}

                {/* Unsaved media green and red edge removed */}
                {/* Unsaved media remove button hidden during processing */}
              </>
            ) : (
              <>
                {file.is_processing ? (
                  <div className="w-full h-full flex flex-col gap-2 items-center justify-center bg-gray-200">
                    <p className="text-gray-500 font-medium text-sm">
                      Processing...
                    </p>
                  </div>
                ) : (
                  <div
                    className="relative w-full h-full cursor-pointer group"
                    onClick={() => {
                      if (isHidingMode && file.uuid) {
                        setFilesToHide((prev) => {
                          const next = new Set(prev);
                          if (next.has(file.uuid)) next.delete(file.uuid);
                          else next.add(file.uuid);
                          return next;
                        });
                      } else if (!isHidingMode) {
                        handleVideoClick(
                          file.variant_urls?.popup ||
                            file.url ||
                            `${API_URL}/${file.file_path}`,
                          file,
                        );
                      }
                    }}
                  >
                    {userType !== "agent" && (
                      <button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (uploadingThumbnailUuid === file.uuid) return;
                          setUpdatingThumbnailUuid(file.uuid);
                          thumbnailUpdateRef.current?.click();
                        }}
                        disabled={uploadingThumbnailUuid === file.uuid}
                        className={`absolute top-2 left-2 z-20 bg-white/90 hover:bg-white text-[10px] font-semibold px-2 py-1 rounded shadow-sm text-gray-700 transition-colors ${isReorderActive ? "hidden" : "flex"} items-center gap-1 disabled:opacity-70 disabled:cursor-not-allowed`}
                      >
                        {uploadingThumbnailUuid === file.uuid ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Uploading...
                          </>
                        ) : (
                          "Change Thumb"
                        )}
                      </button>
                    )}
                    <VideoThumbnailDisplay
                      file={file}
                      thumbUrl={
                        localThumbnailPreviews[file.uuid] ||
                        file.variant_urls?.thumb ||
                        file.thumbnail_url
                      }
                      videoUrl={file.url || `${API_URL}/${file.file_path}`}
                      isAdminApproved={file.is_admin_approved}
                      reviewFilesEnabled={reviewFilesEnabled}
                      userType={userType}
                      isDragging={isDragging}
                      isHidden={file.is_hidden}
                      letterboxClass={letterboxClass}
                    />
                    <div className="absolute inset-0 flex items-center justify-center transition-opacity duration-300 pointer-events-none">
                      <PlayCircle className="w-12 h-12 text-white/90 drop-shadow-md group-hover:scale-110 transition-transform duration-300 fill-black/40" />
                    </div>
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
                    {(userType === "admin" ||
                      (userType === "agent" &&
                        (file.is_agent_approved || file.is_complimentary))) &&
                      file.uuid && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              className={`cursor-pointer absolute top-2 right-2 z-[26] bg-white/50 p-1 rounded-full hover:bg-white/80 transition ${isReorderActive ? "hidden" : "block"}`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setFilesToHide((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(file.uuid))
                                    next.delete(file.uuid);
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
                            <p className="max-w-[220px] text-xs leading-tight">
                              {filesToHide.has(file.uuid)
                                ? "Hidden Video: Click to show on property tour & client downloads"
                                : "Visible Video: Click to hide from property tour & client downloads"}
                            </p>
                          </TooltipContent>
                        </Tooltip>
                      )}
                  </div>
                )}
                {userType === "admin" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div
                        className={`absolute bottom-2 left-2 z-10 ${isReorderActive ? "hidden" : "flex"} items-center bg-white/90 p-1.5 rounded-[4px] cursor-pointer shadow-sm border border-gray-200`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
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
                        }}
                      >
                        {file.is_admin_approved ? (
                          <>
                            <div
                              className={`w-4 h-4 border rounded mr-1.5 flex items-center justify-center ${userType}-bg ${userType}-border`}
                            >
                              <Check color="white" size={12} />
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
                          ? "Admin Approved: Video has been quality checked and approved by admin, making it available for the agent to review, select, and download"
                          : approvalSelectedUuids.has(file.uuid!)
                            ? "Selected for Admin Approval: Click to toggle selection"
                            : "Select for Admin Approval: Click to include in batch admin approval"}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </>
            )}
          </div>
          <div
            className="w-full flex items-center justify-between gap-1.5 px-2 py-1.5 min-h-[36px] overflow-hidden"
            style={{ backgroundColor: `var(--${userType}-page-bg, #BBBBBB)` }}
          >
            <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden text-[#8E8E8E] text-[11px] md:text-[13px]">
              <span className="truncate font-medium">
                <CopyableFileName
                  name={
                    isLocal ? file.type || "Exterior" : file.group || "Exterior"
                  }
                />
              </span>
              <span className="shrink-0 text-[10px] md:text-[11px] opacity-80">
                ({idx + 1}
                {!isLocal ? ` of ${totalUploaded}` : ""})
              </span>
              {file.is_hidden && (
                <span className="shrink-0 ml-1 bg-red-600 text-white text-[8px] px-1 py-0.5 rounded-full uppercase font-bold">
                  Hidden
                </span>
              )}
            </div>
            {isLocal ? (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedVideoFiles((prev) =>
                    prev.map((f) => {
                      if (
                        f.file === file.file &&
                        f.service_id === file.service_id
                      ) {
                        return { ...f, is_complimentary: !f.is_complimentary };
                      }
                      return f;
                    }),
                  );
                }}
                className={`flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${file.is_complimentary ? "text-[#6BAE41]" : "text-gray-400 hover:text-[#6BAE41]"}`}
                title="Mark as Complimentary"
              >
                <div
                  className={`border-2 rounded flex items-center justify-center ${file.is_complimentary ? "bg-[#6BAE41] border-[#6BAE41]" : "border-gray-400"}`}
                  style={{
                    width: imagesPerRow >= 6 ? "14px" : "18px",
                    height: imagesPerRow >= 6 ? "14px" : "18px",
                  }}
                >
                  {file.is_complimentary && (
                    <Check color="white" size={imagesPerRow >= 6 ? 10 : 14} />
                  )}
                </div>
                {imagesPerRow < 6 && (
                  <span className="text-[10px] md:text-[11px] font-medium whitespace-nowrap">
                    Complimentary
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                {userType === "admin" && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleComplimentary(
                          file.uuid,
                          !!file.is_complimentary,
                        );
                      }}
                      className={`flex items-center gap-1 cursor-pointer transition-colors ${file.is_complimentary ? "text-[#6BAE41]" : "text-gray-400 hover:text-[#6BAE41]"}`}
                      title={
                        file.is_complimentary
                          ? "Complimentary: Click to remove"
                          : "Click to mark as Complimentary"
                      }
                    >
                      <div
                        className={`border-2 rounded flex items-center justify-center ${file.is_complimentary ? "bg-[#6BAE41] border-[#6BAE41]" : "border-gray-400"}`}
                        style={{
                          width: imagesPerRow >= 6 ? "13px" : "16px",
                          height: imagesPerRow >= 6 ? "13px" : "16px",
                        }}
                      >
                        {file.is_complimentary && (
                          <Check
                            color="white"
                            size={imagesPerRow >= 6 ? 9 : 12}
                          />
                        )}
                      </div>
                      {imagesPerRow < 6 && (
                        <span className="text-[9px] md:text-[11px] font-medium whitespace-nowrap">
                          Complimentary
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteUploadedFile(file.uuid);
                      }}
                      className="text-red-400 hover:text-red-600 transition-colors p-0.5 rounded cursor-pointer shrink-0"
                      title="Delete Video Item"
                    >
                      <Trash2 size={imagesPerRow >= 6 ? 13 : 16} />
                    </button>
                  </>
                )}

                {userType === "agent" && file.is_complimentary && (
                  <span className="text-[#6BAE41] font-semibold text-[10px] sm:text-[11px] bg-[#6BAE41]/10 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">
                    Complimentary
                  </span>
                )}

                {userType === "admin" ||
                userType === "vendor" ||
                (userType === "agent" &&
                  (orderData?.release_media_before_payment ||
                    bookingToUse?.payment_status === "PAID" ||
                    orderData?.payment_status === "PAID" ||
                    file.is_complimentary)) ? (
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
                            ? "Downloading video..."
                            : "Download Video"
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
                          : "Download Video"}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                ) : userType === "agent" && !file.is_agent_approved ? null : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        className="flex shrink-0 items-center justify-center cursor-not-allowed opacity-50 p-0.5"
                        style={{
                          width: imagesPerRow >= 6 ? "18px" : "24px",
                          height: imagesPerRow >= 6 ? "18px" : "24px",
                        }}
                        aria-label="Service not paid yet"
                      >
                        <DownloadIcon
                          width="100%"
                          height="100%"
                          fill="#6BAE41"
                        />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p className="text-xs font-medium">
                        Service not paid yet
                      </p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            )}
          </div>
        </div>
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      API_URL,
      bookingToUse?.payment_status,
      currentServiceFiles?.length,
      fileItems,
      imagesPerRow,
      orderData?.payment_status,
      reviewFilesEnabled,
      setChangedFileUuids,
      setSelectionChangedUuids,
      setFilesData,
      setSelectedVideoFiles,
      userType,
      isHidingMode,
      filesToHide,
      setFilesToHide,
      uploadingThumbnailUuid,
      setUpdatingThumbnailUuid,
      localThumbnailPreviews,
      handledownloadFile,
      downloadingFiles,
      handleDeleteUploadedFile,
      handleToggleComplimentary,
    ],
  );

  const handleVideoClick = (url: string, file: SelectedFiles | Files) => {
    setSelectedVideoUrl(url);
    setEditingFile(file);
    setImagePopupOpen(true);
  };

  const handleAddPayment = (paymentData: any) => {
    console.log("Payment Added:", paymentData);
    setSuccess(true);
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

  const selectedAction =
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
          asChild
          disabled={isHiding}
          variant={filesToHide.size > 0 ? "default" : "outline"}
          className={`h-7 px-2 md:px-3 text-[11px] md:text-xs font-medium transition-all duration-300 ${
            filesToHide.size > 0
              ? "bg-[#E06D5E] hover:bg-[#c45a4d] text-white border-none"
              : "border-[#E06D5E] text-[#E06D5E] hover:bg-red-50 bg-white"
          }`}
        >
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (isHiding) return;
              if (filesToHide.size > 0) {
                handleHideSubmit();
              } else {
                if (onShowHiddenMedia) onShowHiddenMedia();
              }
            }}
          >
            {isHiding ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            {filesToHide.size > 0
              ? `Hide Media (${filesToHide.size})`
              : "Show Hidden Media"}
          </div>
        </Button>
      </div>
    ) : null;

  return (
    <div className="pb-24 md:pb-0">
      <div
        className={`w-full flex flex-wrap justify-between items-center px-4 font-alexandria overflow-visible transition-all duration-300 z-10 gap-y-2 ${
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
                onClick={handleFileInputClick}
                disabled={isServiceCancelled}
                className={`${
                  isServiceCancelled
                    ? "bg-gray-400 cursor-not-allowed opacity-60 text-white"
                    : `${userType}-bg hover-${userType}-bg cursor-pointer`
                } flex justify-center items-center transition-all duration-300 ${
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
                  className={`${userType}-bg hover-${userType}-bg flex justify-center items-center cursor-pointer transition-all duration-300 ${
                    isScrolled
                      ? "h-[24px] w-[70px] text-[10px]"
                      : "h-[26px] w-[80px] text-[10px] md:h-[32px] md:w-[130px] md:text-[12px]"
                  } px-1 md:px-4`}
                >
                  Download
                </Button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                accept="video/*,video/quicktime,.mov,.mp4,.webm,.avi,image/*"
                onChange={handleFileSelect}
              />
              <input
                ref={thumbnailUpdateRef}
                type="file"
                hidden
                accept="image/*"
                onChange={handleThumbnailFileSelect}
              />
            </div>
          ) : (
            <div className="flex gap-2 items-center">
              <Button
                onClick={() => {
                  setShowDownloadModal(true);
                }}
                disabled={
                  !(
                    orderData?.release_media_before_payment ||
                    bookingToUse?.payment_status === "PAID" ||
                    orderData?.payment_status === "PAID" ||
                    (bookingToUse as any)?.media_access === true ||
                    (bookingToUse?.service as any)?.media_access === true
                  )
                }
                className={`${userType}-bg hover-${userType}-bg flex justify-center items-center transition-all duration-300 ${
                  isScrolled
                    ? "h-[24px] w-[70px] text-[10px]"
                    : "h-[26px] w-[80px] text-[10px] md:h-[32px] md:w-[130px] md:text-[12px]"
                } px-1 md:px-4 ${!(orderData?.release_media_before_payment || bookingToUse?.payment_status === "PAID" || orderData?.payment_status === "PAID" || (bookingToUse as any)?.media_access === true || (bookingToUse?.service as any)?.media_access === true) ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
              >
                Download
              </Button>
              {mediaTypeToggle}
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
                  `${bookingToUse?.option?.quantity || 1} Files`
                )}
                {userType !== "agent" && (
                  <span className="ml-1">
                    (
                    {currentServiceFiles?.filter(
                      (f) => !f.is_deleted && !f.is_complimentary,
                    ).length || 0}{" "}
                    /{" "}
                    {isPackageUpgrading ? (
                      <Skeleton className="h-3 w-6 inline-block align-middle" />
                    ) : (
                      bookingToUse?.option?.quantity || 1
                    )}
                    )
                  </span>
                )}
              </span>
            )}
          </p>
        </div>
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
                  ? "h-[28px] min-w-[120px] w-fit px-2 text-[11px]"
                  : "h-[32px] min-w-[150px] w-fit px-4"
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
                compact
              />
            )}

          <AgentNotificationModal
            open={showConfirmation}
            onClose={() => setShowConfirmation(false)}
            serviceDate={currentService ? currentService : null}
            orderData={orderData ? orderData : null}
          />
          {userType === "agent" ? (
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
              {(() => {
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
              <div className="flex flex-col items-end gap-0.5">
              <Button
                onClick={async () => {
                  const isUnpaid = !isPaidForViewer && !isRefundedForViewer;
                  const hasSelectedMedia = currentServiceFiles.some((f) =>
                    Boolean(f.is_agent_approved || f.is_complimentary),
                  );
                  if (
                    userType === "agent" &&
                    isUnpaid &&
                    bookingToUse?.is_completed &&
                    currentServiceFiles.length > 0 &&
                    !hasSelectedMedia
                  ) {
                    setShowSelectMediaModal(true);
                    return;
                  }
                  setIsOpeningInvoice(true);
                  try {
                    await onOpenInvoice?.(
                      currentService?.name,
                      currentBookedService?.uuid,
                    );
                  } finally {
                    setIsOpeningInvoice(false);
                  }
                }}
                disabled={
                  isOpeningInvoice ||
                  (!bookingToUse?.is_completed &&
                    !isPaidForViewer &&
                    !isRefundedForViewer)
                }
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
                ) : currentServiceFiles.some((f) =>
                    Boolean(f.is_agent_approved || f.is_complimentary),
                  ) ? (
                  "Awaiting Payment"
                ) : (
                  "Pay to Download"
                )}
              </Button>
              {splitState.pendingNote && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenInvoice?.(currentService?.name, currentBookedService?.uuid)
                  }
                  className="text-[10px] leading-tight text-amber-700 hover:text-amber-900 hover:underline font-medium whitespace-nowrap cursor-pointer"
                >
                  {splitState.pendingNote}
                </button>
              )}
              </div>
                );
              })()}
            </div>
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
                  {gstRate
                    ? `incl. $${(parseFloat(bookingToUse?.option?.amount || "0") * gstRate).toFixed(2)} GST`
                    : `${bookingToUse?.option?.quantity || 1} Files`}
                </p>
              </div>
              <Button
                disabled={isOpeningInvoice}
                onClick={async () => {
                  setIsOpeningInvoice(true);
                  try {
                    await onOpenInvoice?.(
                      currentService?.name,
                      currentBookedService?.uuid,
                    );
                  } finally {
                    setIsOpeningInvoice(false);
                  }
                }}
                className={`h-[32px] w-[100px] flex justify-center items-center font-bold text-white cursor-pointer
                                    ${
                                      bookingToUse?.payment_status ===
                                        "REFUNDED" ||
                                      orderData?.payment_status === "REFUNDED"
                                        ? "bg-[#D0021B] hover:bg-[#b00217]"
                                        : paymentSuccess ||
                                            bookingToUse?.payment_status ==
                                              "PAID" ||
                                            orderData?.payment_status === "PAID"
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
          <SelectMediaRequiredModal
            open={showSelectMediaModal}
            onOpenChange={setShowSelectMediaModal}
            serviceName={currentService?.name}
            onStartSelecting={() => {
              galleryContainerRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
          />
        </div>
      </div>
      {userType === "admin" && (
        <div className="">
          <ManualPayment
            open={openPayment}
            setOpen={setOpenPayment}
            addPayment={handleAddPayment}
          />
        </div>
      )}
      <div
        className={`p-3 md:p-4 flex flex-wrap md:flex-nowrap justify-between items-start md:items-center gap-x-4 gap-y-3 border-b border-gray-200 font-alexandria`}
      >
        <div className="flex items-center gap-2 flex-nowrap w-auto order-1">
          {userType !== "agent" && mediaTypeToggle}
          <GridSizeToggle />
        </div>

        {userType !== "vendor" && userType !== "agent" && (
          <div className="flex flex-col items-end order-2 md:order-2 ml-auto md:ml-0">
            {isPackageUpgrading ? (
              <Skeleton className="h-[32px] w-[105px] rounded" />
            ) : (
              <Button
                variant="outline"
                onClick={() => setOpenUpgrade(true)}
                className={`${userType}-bg hover-${userType}-bg text-white hover:!text-white hover:brightness-90 h-[32px] w-auto px-[10px] flex justify-center items-center border-none`}
              >
                Upgrade Plan
              </Button>
            )}
          </div>
        )}
      </div>
      {afterHeaderContent}

      <div className="py-4">
        <FilePreviewModal
          type="video"
          open={open}
          onOpenChange={() => {
            setOpen(false);
          }}
          files={files}
          setSelectedFiles={setSelectedVideoFiles}
          setSelectedCrossMediaFiles={setSelectedFiles}
          serviceUuid={currentService?.uuid ?? ""}
          reviewFilesEnabled={reviewFilesEnabled}
          onSave={onSave}
          defaultComplimentary={defaultComplimentary}
        />

        {customBodyContent ? (
          customBodyContent
        ) : (
        <div className="mt-4 flex flex-col items-center justify-center">
          {userType === "vendor" && reviewFilesEnabled && (
            <div className="w-[80%] max-w-[800px] mb-6 p-4 border border-blue-200 bg-blue-50 rounded-[8px] flex items-start gap-3 font-alexandria shadow-sm self-center">
              <span className="text-[18px] text-blue-600 mt-0.5">ℹ️</span>
              <p className="text-[13px] text-blue-700 leading-relaxed font-medium">
                Your uploads are undergoing Admin Approval. Once approved by the
                administrator, they will be released to the booking agent.
              </p>
            </div>
          )}
          <DualModeFileManager
            mode={fileManagerMode}
            items={fileItems}
            onItemsChange={handleFileItemsChange}
            onDropFiles={handleDropFiles}
            onClickUpload={
              userType === "agent" || isServiceCancelled || hideUploadBox
                ? undefined
                : handleFileInputClick
            }
            renderItem={renderFileItem}
            disabled={isSaving}
            userTypeOverride={userType}
            onSave={onSave}
            savedFilesAction={adminSavedFilesAction}
            selectedAction={selectedAction}
            singleAccordionTitle="all videos"
            hideDashedBorder={true}
            uploadSubtitle="MP4, MOV, JPG, PNG"
            uploadSizeText="Max 50GB per file"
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
        )}
        <PhotoPreviewModal
          open={imagePopupOpen}
          onClose={() => {
            setImagePopupOpen(false);
            setEditingFile(null);
          }}
          file={selectedVideoUrl}
          poster={
            editingFile && !("file" in editingFile)
              ? localThumbnailPreviews[(editingFile as Files).uuid] ||
                ((editingFile as Files).variant_urls as any)?.player ||
                (editingFile as Files).variant_urls?.thumb ||
                (editingFile as Files).thumbnail_url
              : undefined
          }
          title={
            editingFile
              ? "file" in editingFile
                ? editingFile.type
                : (editingFile as Files).group ||
                  (editingFile as Files).type ||
                  "Video"
              : "Video"
          }
          initialName={
            editingFile
              ? "file" in editingFile
                ? editingFile.type
                : (editingFile as Files).group ||
                  (editingFile as Files).type ||
                  "Video"
              : ""
          }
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
          onOpenInvoice={() =>
            onOpenInvoice?.(currentService?.name, currentBookedService?.uuid)
          }
          onSave={(newName) => {
            if (!editingFile) return;

            if ("file" in editingFile) {
              // Unsaved file (SelectedFiles)
              setSelectedVideoFiles((prev) =>
                prev.map((f) => {
                  if (
                    f.file === editingFile.file &&
                    f.service_id === editingFile.service_id
                  ) {
                    return { ...f, type: newName };
                  }
                  return f;
                }),
              );
            } else {
              // Saved file (Files)
              setFilesData((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  files: prev.files.map((f) => {
                    if (f.uuid === editingFile.uuid) {
                      setChangedFileUuids((prevSet) => {
                        const newSet = new Set(prevSet);
                        newSet.add(f.uuid);
                        return newSet;
                      });
                      return { ...f, group: newName };
                    }
                    return f;
                  }),
                };
              });
            }
          }}
          onDelete={
            editingFile
              ? () => {
                  if ("file" in editingFile) {
                    // Unsaved
                    setSelectedVideoFiles((prev) =>
                      prev.map((f) => {
                        if (
                          f.file === editingFile.file &&
                          f.service_id === editingFile.service_id
                        ) {
                          return { ...f, is_deleted: true };
                        }
                        return f;
                      }),
                    );
                  } else {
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
          suggestions={videoOptions}
          type="video"
        />
      </div>
      <DownloadModal
        open={showDownloadModal}
        onClose={() => setShowDownloadModal(false)}
        localFiles={downloadFilesOverride !== undefined ? undefined : filesForService}
        apiFiles={
          downloadFilesOverride !== undefined
            ? downloadFilesOverride
            : currentServiceFiles || []
        }
      />
      <ConfirmationDialog
        open={!!fileToDeleteUuid}
        setOpen={(open) => {
          if (!open) setFileToDeleteUuid(null);
        }}
        onConfirm={() => {
          if (fileToDeleteUuid) {
            executeDeleteUploadedFile(fileToDeleteUuid);
            setFileToDeleteUuid(null);
          }
        }}
        showAgain={false}
        toggleShowAgain={() => {}}
        title="Delete Video Item"
        dialogType="delete"
        description="Are you sure you want to delete this video? This action cannot be undone."
      />
    </div>
  );
}

export default Video;

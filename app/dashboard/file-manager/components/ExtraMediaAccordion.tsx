"use client";
import React, { useMemo, useRef, useState } from "react";
import { DownloadIcon } from "@/components/Icons";
import {
  Check,
  ChevronDown,
  Film,
  Image as ImageIcon,
  Loader2,
  PlayCircle,
  Plus,
  Trash2,
  Video as VideoIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAppContext } from "@/app/context/AppContext";
import { Services } from "../../services/page";
import { Order, OrderService } from "../../orders/page";
import { Files, useFileManagerContext } from "../FileManagerContext";
import { DownloadFile } from "../file-manager";
import { S3UploadService } from "@/lib/upload/s3-service";
import { MediaDateBoundary } from "./FileManager";
import FilePreviewModal from "./FilePreviewModal";
import PhotoPreviewModal from "./PhotoPreviewModal";
import DownloadModal from "./DownloadModal";
import CopyableFileName from "./CopyableFileName";
import ConfirmationDialog from "@/components/ConfirmationDialog";
import { naturalSortFiles } from "../utils/naturalSort";

interface ExtraMediaAccordionProps {
  mediaType: "photo" | "video";
  currentService?: Services;
  currentBookedService?: OrderService;
  orderData: Order | null;
  mediaDateBoundary?: MediaDateBoundary;
  reviewFilesEnabled?: boolean;
  onSave?: (overrideChangedFiles?: Files[]) => void;
  defaultExpanded?: boolean;
  forceExpanded?: boolean;
  isAgent?: boolean;
  isServiceCancelled?: boolean;
  showServiceHeader?: boolean;
  mediaTypeToggle?: React.ReactNode;
  afterHeaderContent?: React.ReactNode;
  isScrolled?: boolean;
  stickyOffset?: number;
}

const API_URL = process.env.NEXT_PUBLIC_FILES_API_URL;

const isVideoUrl = (url?: string): boolean => {
  if (!url) return false;
  const clean = url.split("?")[0].split("#")[0].toLowerCase();
  return /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(clean);
};

const BonusVideoThumbnail = ({
  thumbUrl,
  videoUrl,
  alt,
}: {
  thumbUrl?: string;
  videoUrl: string;
  alt: string;
}) => {
  const [imgError, setImgError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const hasValidThumb =
    Boolean(thumbUrl && thumbUrl.trim() !== "") &&
    !isVideoUrl(thumbUrl) &&
    !imgError;

  if (hasValidThumb) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={thumbUrl}
        alt={alt}
        onError={() => setImgError(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    );
  }

  return (
    <div className="relative w-full h-full bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 flex items-center justify-center">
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
          className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.03] ${
            videoReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
};

const resolveMediaUrl = (file: Files): string => {
  if (file.url) return file.url;
  if (!file.file_path) return "";
  if (file.file_path.startsWith("http")) return file.file_path;
  return `${API_URL}/${file.file_path.replace(/^\/+/, "")}`;
};

export function ExtraMediaAccordion({
  mediaType,
  currentService,
  currentBookedService,
  orderData,
  mediaDateBoundary,
  reviewFilesEnabled,
  onSave,
  defaultExpanded = false,
  forceExpanded = false,
  isAgent = false,
  isServiceCancelled = false,
  showServiceHeader = false,
  mediaTypeToggle,
  afterHeaderContent,
  isScrolled = false,
  stickyOffset = 0,
}: ExtraMediaAccordionProps) {
  const { userType } = useAppContext();
  const {
    filesData,
    setFilesData,
    selectedFiles,
    setSelectedFiles,
    selectedVideoFiles,
    setSelectedVideoFiles,
    setChangedFileUuids,
    isSaving,
  } = useFileManagerContext();

  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [pickedFiles, setPickedFiles] = useState<File[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadingMap, setDownloadingMap] = useState<Record<string, boolean>>(
    {},
  );
  const [deletingMap, setDeletingMap] = useState<Record<string, boolean>>({});
  const [lightboxFile, setLightboxFile] = useState<Files | null>(null);
  const [deleteTargetUuid, setDeleteTargetUuid] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isVideo = mediaType === "video";
  const label = isVideo ? "Bonus Videos" : "Bonus Photos";
  const subtitle = isVideo
    ? "AI / complimentary videos"
    : "Extracted / complimentary photos";
  const addLabel = isVideo ? "Add Video" : "Add Photos";
  const Icon = isVideo ? VideoIcon : ImageIcon;

  const isDownloadAllowed =
    !isAgent ||
    Boolean(
      orderData?.release_media_before_payment ||
      currentBookedService?.payment_status === "PAID" ||
      orderData?.payment_status === "PAID" ||
      (currentBookedService as any)?.media_access === true ||
      (currentBookedService?.service as any)?.media_access === true,
    );

  const savedItems = useMemo(() => {
    if (isAgent && !currentBookedService?.is_completed) {
      return [];
    }
    return (filesData?.files ?? []).filter((f) => {
      if (f?.service?.uuid !== currentService?.uuid) return false;
      if (f.is_hidden || f.is_deleted) return false;
      if (isAgent && (f.is_show === false || f.is_admin_approved !== true)) {
        return false;
      }
      const fIsVideo = (f.type || "").toLowerCase() === "video";
      if (isVideo ? !fIsVideo : fIsVideo) return false;
      if (mediaDateBoundary) {
        const fileDate = new Date(f.created_at).getTime();
        const from = mediaDateBoundary.from
          ? mediaDateBoundary.from.getTime()
          : 0;
        const to = mediaDateBoundary.to
          ? mediaDateBoundary.to.getTime()
          : Infinity;
        if (fileDate < from || fileDate >= to) return false;
      }
      return true;
    });
  }, [
    filesData?.files,
    currentService?.uuid,
    isVideo,
    mediaDateBoundary,
    isAgent,
    currentBookedService?.is_completed,
  ]);

  const stagedItems = useMemo(() => {
    const source = isVideo ? selectedVideoFiles : selectedFiles;
    return source.filter(
      (f) => f.service_id === currentService?.uuid && !f.is_deleted,
    );
  }, [isVideo, selectedVideoFiles, selectedFiles, currentService?.uuid]);

  const totalCount = savedItems.length + stagedItems.length;
  const expanded = forceExpanded || isExpanded;

  // Hide completely for all roles until bonus media exists
  if (totalCount === 0) {
    return null;
  }

  const handleOpenPicker = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isServiceCancelled) {
      toast.error("Cannot upload files to a cancelled service.");
      return;
    }
    setPickedFiles([]);
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files || []);
    if (chosen.length === 0) return;

    const valid = chosen.filter((file) => {
      const looksVideo =
        file.type.startsWith("video/") ||
        /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(file.name);
      return isVideo ? looksVideo : !looksVideo;
    });

    if (valid.length < chosen.length) {
      toast.error(
        isVideo
          ? "Only video files are allowed here."
          : "Only photo files are allowed here.",
      );
    }

    if (valid.length > 0) {
      setPickedFiles(naturalSortFiles(valid));
      setPreviewOpen(true);
      if (!forceExpanded) setIsExpanded(true);
    }
    e.target.value = "";
  };

  const handleDownload = async (file: Files) => {
    if (!isDownloadAllowed) {
      toast.error("This service has not been paid yet.");
      return;
    }
    const token = localStorage.getItem("token") || "";
    setDownloadingMap((prev) => ({ ...prev, [file.uuid]: true }));
    try {
      const response = await DownloadFile(token, file.uuid);
      if (!response.ok) {
        throw new Error(`Download failed: ${response.statusText}`);
      }
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = file.name || "download";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      const url = resolveMediaUrl(file);
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        toast.error("Failed to download file.");
      }
    } finally {
      setDownloadingMap((prev) => ({ ...prev, [file.uuid]: false }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetUuid) return;
    const fileUuid = deleteTargetUuid;
    setDeleteTargetUuid(null);
    setDeletingMap((prev) => ({ ...prev, [fileUuid]: true }));
    try {
      await S3UploadService.deleteUploads({
        uuids: [fileUuid],
        type: "tour-file",
      });

      setFilesData((prev) =>
        prev
          ? {
              ...prev,
              files: prev.files.filter((f) => f.uuid !== fileUuid),
            }
          : prev,
      );
      setChangedFileUuids((prev) => {
        if (!prev.has(fileUuid)) return prev;
        const next = new Set(prev);
        next.delete(fileUuid);
        return next;
      });
      toast.success("File deleted successfully");
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("Failed to delete file. Please try again.");
    } finally {
      setDeletingMap((prev) => {
        const next = { ...prev };
        delete next[fileUuid];
        return next;
      });
    }
  };

  const handleRemoveStaged = (targetFile: File) => {
    if (isVideo) {
      setSelectedVideoFiles((prev) =>
        prev.filter((f) => f.file !== targetFile),
      );
    } else {
      setSelectedFiles((prev) => prev.filter((f) => f.file !== targetFile));
    }
  };

  return (
    <div className="w-full font-alexandria">
      {showServiceHeader && (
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
            {!isAgent ? (
              <div className="flex gap-2 items-center">
                <Button
                  type="button"
                  onClick={handleOpenPicker}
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
                >
                  Add File
                </Button>
                {userType === "admin" && (
                  <Button
                    type="button"
                    onClick={() => setDownloadModalOpen(true)}
                    disabled={savedItems.length === 0}
                    className={`${userType}-bg hover-${userType}-bg flex justify-center items-center cursor-pointer transition-all duration-300 ${
                      isScrolled
                        ? "h-[24px] w-[70px] text-[10px]"
                        : "h-[26px] w-[80px] text-[10px] md:h-[32px] md:w-[130px] md:text-[12px]"
                    } px-1 md:px-4 ${savedItems.length === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    Download
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex gap-2 items-center">
                <Button
                  type="button"
                  onClick={() => setDownloadModalOpen(true)}
                  disabled={!isDownloadAllowed || savedItems.length === 0}
                  title={!isDownloadAllowed ? "service not paid yet" : ""}
                  className={`${userType}-bg hover-${userType}-bg flex justify-center items-center transition-all duration-300 ${
                    isScrolled
                      ? "h-[24px] w-[70px] text-[10px]"
                      : "h-[26px] w-[80px] text-[10px] md:h-[32px] md:w-[130px] md:text-[12px]"
                  } px-1 md:px-4 ${
                    !isDownloadAllowed || savedItems.length === 0
                      ? "opacity-50 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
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
                className={`font-bold transition-all duration-300 ${userType}-text ${
                  isScrolled ? "text-[13px]" : "text-[16px]"
                }`}
              >
                {currentService ? currentService.name : ""}
              </span>
              {!isScrolled && (
                <span className="text-[12px] text-[#7D7D7D]">
                  {currentBookedService?.option?.title ||
                    `${currentBookedService?.option?.quantity || 1} Files`}
                </span>
              )}
            </p>
          </div>
        </div>
      )}
      {showServiceHeader && !isAgent && mediaTypeToggle && (
        <div className="w-full flex items-center justify-between px-4 py-2 border-b border-gray-200 bg-white/60">
          <div className="flex items-center gap-2">{mediaTypeToggle}</div>
        </div>
      )}
      {showServiceHeader && afterHeaderContent}
      <div className="px-4 py-3 font-alexandria">
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden transition-shadow duration-200 hover:shadow-md">
          {/* Accordion Header */}
          <div
            onClick={() => {
              if (!forceExpanded) setIsExpanded((prev) => !prev);
            }}
            className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-gray-50/90 border-b transition-colors duration-200 ${
              expanded ? "border-gray-200" : "border-transparent"
            } ${forceExpanded ? "" : "cursor-pointer hover:bg-gray-100/80"}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {!forceExpanded && (
                <ChevronDown
                  className={`w-4 h-4 text-gray-500 shrink-0 transition-transform duration-200 ${
                    expanded ? "rotate-0" : "-rotate-90"
                  }`}
                />
              )}
              <Icon className="w-4 h-4 text-[#4A4A4A] shrink-0" />
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="text-sm font-semibold text-[#333333]">
                  {label}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-200 text-gray-700">
                  {totalCount}
                </span>
                <span className="hidden sm:inline text-xs text-gray-500">
                  {subtitle}
                </span>
              </div>
            </div>

            {!isAgent && (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  disabled={isServiceCancelled || isSaving}
                  onClick={handleOpenPicker}
                  className={`${userType}-bg hover-${userType}-bg text-white h-7 md:h-8 px-2.5 md:px-3 text-[11px] md:text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-transform active:scale-[0.97]`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  {addLabel}
                </Button>
              </div>
            )}
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept={
              isVideo
                ? "video/*,video/quicktime,.mov,.mp4,.webm,.avi"
                : "image/*"
            }
            onChange={handleFileSelect}
          />

          {/* Smooth Expandable Content */}
          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
              expanded
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="p-4">
                {totalCount === 0 ? (
                  <div className="border border-dashed border-gray-300 rounded-lg py-8 px-4 text-center space-y-2">
                    <Icon className="w-6 h-6 mx-auto text-gray-400" />
                    <p className="text-xs md:text-sm font-medium text-gray-700">
                      No {label.toLowerCase()} uploaded yet
                    </p>
                    <p className="text-xs text-gray-500">
                      {isVideo
                        ? "Upload AI or bonus videos created for this photo service. They are pre-checked as complimentary."
                        : "Upload photos captured during this video service. They are pre-checked as complimentary."}
                    </p>
                    {!isAgent && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isServiceCancelled}
                        onClick={handleOpenPicker}
                        className="mt-1 h-8 px-3 text-xs cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        {addLabel}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                    {/* Saved Files */}
                    {savedItems.map((file, idx) => {
                      const thumbUrl =
                        file.thumbnail_url ||
                        file.variant_urls?.thumb ||
                        resolveMediaUrl(file);
                      const fullUrl = resolveMediaUrl(file);
                      const isDownloading = Boolean(downloadingMap[file.uuid]);
                      const isDeleting = Boolean(deletingMap[file.uuid]);

                      return (
                        <div
                          key={file.uuid}
                          className="group relative flex flex-col justify-self-center w-full"
                        >
                          <div
                            onClick={() => setLightboxFile(file)}
                            className="relative w-full aspect-[4/3] bg-black/5 rounded-sm overflow-hidden cursor-pointer flex items-center justify-center"
                          >
                            {isVideo ? (
                              <>
                                <BonusVideoThumbnail
                                  thumbUrl={file.thumbnail_url}
                                  videoUrl={fullUrl}
                                  alt={file.name}
                                />
                                <div className="absolute inset-0 flex items-center justify-center transition-opacity duration-300 pointer-events-none">
                                  <PlayCircle className="w-12 h-12 text-white/90 drop-shadow-md group-hover:scale-110 transition-transform duration-300 fill-black/40" />
                                </div>
                              </>
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumbUrl}
                                alt={file.name}
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                            )}
                          </div>

                          {/* Footer row matching Video.tsx */}
                          <div className="flex items-center justify-between gap-2 w-full min-w-0 py-2">
                            <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden text-[#8E8E8E] text-[11px] md:text-[13px]">
                              <span className="truncate font-medium">
                                <CopyableFileName
                                  name={file.group || file.name}
                                />
                              </span>
                              <span className="shrink-0 text-[10px] md:text-[11px] opacity-80">
                                ({idx + 1} of {savedItems.length})
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                              {file.is_complimentary && (
                                <span
                                  className="flex items-center gap-1 text-[#6BAE41] text-[10px] md:text-[11px] font-medium whitespace-nowrap"
                                  title="Complimentary"
                                >
                                  <span className="w-4 h-4 rounded bg-[#6BAE41] flex items-center justify-center shrink-0">
                                    <Check color="white" size={11} />
                                  </span>
                                  <span className="hidden sm:inline">
                                    Complimentary
                                  </span>
                                </span>
                              )}
                              {!isAgent && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTargetUuid(file.uuid)}
                                  disabled={isDeleting}
                                  title={
                                    isDeleting
                                      ? "Deleting..."
                                      : isVideo
                                        ? "Delete Video Item"
                                        : "Delete Photo Item"
                                  }
                                  className={`p-0.5 rounded transition-colors shrink-0 ${
                                    isDeleting
                                      ? "text-red-500 cursor-wait opacity-80"
                                      : "text-red-400 hover:text-red-600 cursor-pointer"
                                  }`}
                                >
                                  {isDeleting ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Trash2 size={16} />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownload(file)}
                                disabled={isDownloading || !isDownloadAllowed}
                                title={
                                  !isDownloadAllowed
                                    ? "Service not paid yet"
                                    : isDownloading
                                      ? "Downloading..."
                                      : "Download"
                                }
                                className={`flex shrink-0 items-center justify-center rounded p-0.5 w-6 h-6 transition-all duration-200 ${
                                  !isDownloadAllowed
                                    ? "opacity-40 cursor-not-allowed"
                                    : isDownloading
                                      ? "cursor-wait bg-[#6BAE41]/10"
                                      : "cursor-pointer hover:bg-[#6BAE41]/15 hover:scale-110 active:scale-95"
                                }`}
                              >
                                {isDownloading ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-[#6BAE41]" />
                                ) : (
                                  <DownloadIcon
                                    fill="#6BAE41"
                                    width="16px"
                                    height="16px"
                                  />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Unsaved Staged Files */}
                    {stagedItems.map((item, idx) => {
                      const objectUrl = URL.createObjectURL(item.file);
                      return (
                        <div
                          key={`staged-${item.file.name}-${idx}`}
                          className="rounded-lg border border-amber-300 bg-amber-50/40 overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[4/3] bg-gray-100 overflow-hidden flex items-center justify-center">
                            {isVideo ? (
                              <video
                                src={objectUrl}
                                muted
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={objectUrl}
                                alt={item.file.name}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-medium">
                              Pending Save
                            </span>
                            {item.is_complimentary && (
                              <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-medium">
                                Complimentary
                              </span>
                            )}
                          </div>
                          <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                            <span className="truncate text-gray-700">
                              {item.group || item.file.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveStaged(item.file)}
                              title="Remove"
                              className="p-1 rounded hover:bg-red-50 text-gray-500 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Original-style Upload Drop Box at the end of the screen */}
        {!isAgent && totalCount > 0 && (
          <div className="w-full flex justify-center mt-6 mb-4">
            <div
              onClick={handleOpenPicker}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (isServiceCancelled) {
                  toast.error("Cannot upload files to a cancelled service.");
                  return;
                }
                const dropped = Array.from(e.dataTransfer?.files || []);
                if (dropped.length === 0) return;
                const valid = dropped.filter((file) => {
                  const looksVideo =
                    file.type.startsWith("video/") ||
                    /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(file.name);
                  return isVideo ? looksVideo : !looksVideo;
                });
                if (valid.length < dropped.length) {
                  toast.error(
                    isVideo
                      ? "Only video files are allowed here."
                      : "Only photo files are allowed here.",
                  );
                }
                if (valid.length > 0) {
                  setPickedFiles(naturalSortFiles(valid));
                  setPreviewOpen(true);
                }
              }}
              className={`w-[370px] h-[220px] border-2 border-dashed rounded-[6px] flex flex-col items-center justify-center cursor-pointer transition-all duration-200 border-[#8E8E8E] bg-[#EEEEEE] hover:bg-gray-100 ${
                isSaving || isServiceCancelled
                  ? "opacity-60 cursor-not-allowed pointer-events-none"
                  : ""
              }`}
            >
              <div className="text-4xl border-2 flex justify-center items-center w-[72px] h-[72px] rounded-[6px] transition-colors border-[#8E8E8E]">
                <Plus color="#8E8E8E" size={42} strokeWidth={1} />
              </div>
              <p className="mt-2 text-[#8E8E8E] font-medium">
                Drag &amp; Drop Files
              </p>
              <p className="text-[#8E8E8E] text-sm">
                {isVideo
                  ? "MP4, MOV, JPG, PNG"
                  : "RAW, JPG, PNG, PDF, MP4, MOV"}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {isVideo ? "Max 50GB per file" : "Max 100MB per file"}
              </p>
            </div>
          </div>
        )}

        {/* Upload Preview Modal (always defaults to Complimentary) */}
        <FilePreviewModal
          type={isVideo ? "video" : "HDR_photos"}
          open={previewOpen}
          onOpenChange={() => setPreviewOpen(false)}
          files={pickedFiles}
          setSelectedFiles={isVideo ? setSelectedVideoFiles : setSelectedFiles}
          serviceUuid={currentService?.uuid ?? ""}
          reviewFilesEnabled={reviewFilesEnabled}
          onSave={onSave}
          defaultComplimentary={true}
        />

        {/* Preview Popup (matches Video.tsx / HDRStill.tsx) */}
        <PhotoPreviewModal
          open={Boolean(lightboxFile)}
          onClose={() => setLightboxFile(null)}
          file={lightboxFile ? resolveMediaUrl(lightboxFile) : ""}
          type={isVideo ? "video" : "photo"}
          poster={
            lightboxFile
              ? (lightboxFile.variant_urls as any)?.player ||
                lightboxFile.variant_urls?.thumb ||
                lightboxFile.thumbnail_url
              : undefined
          }
          title={
            lightboxFile
              ? lightboxFile.group ||
                lightboxFile.name ||
                (isVideo ? "Video" : "Photo")
              : ""
          }
          initialName={
            lightboxFile
              ? lightboxFile.group ||
                lightboxFile.name ||
                (isVideo ? "Video" : "Photo")
              : ""
          }
          isPaid={isDownloadAllowed}
          isAgentApproved={Boolean(
            lightboxFile?.is_agent_approved || lightboxFile?.is_complimentary,
          )}
        />

        {/* Delete Confirmation */}
        <ConfirmationDialog
          open={Boolean(deleteTargetUuid)}
          setOpen={(open) => {
            if (!open) setDeleteTargetUuid(null);
          }}
          onConfirm={handleConfirmDelete}
          title="Delete File?"
          description="Are you sure you want to remove this bonus file from the service?"
        />

        {/* Download Modal scoped strictly to this secondary media type */}
        <DownloadModal
          open={downloadModalOpen}
          onClose={() => setDownloadModalOpen(false)}
          apiFiles={savedItems as any}
        />
      </div>
    </div>
  );
}

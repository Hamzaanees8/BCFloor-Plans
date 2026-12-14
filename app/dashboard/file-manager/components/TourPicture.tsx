"use client";
import CopyableFileName from './CopyableFileName';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import React, { useState, useCallback, useEffect } from "react";
import { useFileManagerContext } from "../FileManagerContext";
import { Check, X, GripVertical, ArrowLeftRight, Play, Video, Loader2 } from "lucide-react";
import { PanoramaBadge } from "./PanoramaBadge";
import { isPanoramaFile } from "../utils/panoramaUtils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import CustomSlideshow from "./CustomPreview";
import { useGlobalFileUpload } from "@/context/GlobalFileUploadContext";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Order } from "../../orders/page";
import { useAppContext } from "@/app/context/AppContext";
import { OptimizedImagePreview, PdfPlaceholder } from "./OptimizedPreview";
import { GetAgentAudios, AgentAudio } from "../../agents/agent-audio";
import { SortableGrid } from "./dual-mode/SortableGrid";
import { GridSizeToggle } from "./dual-mode/GridSizeToggle";
import { FileItem } from "./dual-mode/types";
import { getGlobalPhotoOrder, computeGlobalReorderUpdates } from "../utils/sortOrderUtils";
import { Files } from "../FileManagerContext";
import { Button } from "@/components/ui/button";
import { GetFilesData } from "../file-manager";

const TRANSITION_OPTIONS = [
  { label: "Ken Burns", value: "kenburns" },
  { label: "Fade In", value: "fade-in" },
  { label: "Slide Right-Left", value: "slide-right-left" },
  { label: "Slide Left-Right", value: "slide-left-right" },
  { label: "Slide Top-Bottom", value: "slide-top-bottom" },
  { label: "Slide Bottom-Top", value: "slide-bottom-top" },
  { label: "Reveal Left-Right", value: "reveal-left-right" },
  { label: "Rotate Bottom-Left", value: "rotate-bottom-left" },
  { label: "Rotate Bottom-Right", value: "rotate-bottom-right" },
  { label: "Rotate Left-Bottom", value: "rotate-left-bottom" },
  { label: "Rotate Left-Top", value: "rotate-left-top" },
  { label: "Fade Move Left", value: "fade-move-left" },
  { label: "Fade Move Right", value: "fade-move-right" },
  { label: "Fade Across Right", value: "fade-across-right" },
  { label: "Fade Across Left", value: "fade-across-left" },
  { label: "Zoom Fast", value: "zoom-fast" },
  { label: "Zoom Slow", value: "zoom-slow" },
];

function TourPicture({ orderData }: { orderData: Order | null }) {
  const { userType } = useAppContext();
  const isVendor = userType === "vendor";
  const {
    selectedFiles,
    setSelectedFiles,
    delay,
    setDelay,
    transition,
    setTransition,
    audioUrl,
    setAudioUrl,
    selectedAudioTrack,
    setSelectedAudioTrack,
    autoPlay,
    setAutoPlay,
    filesData,
    setFilesData,
    links,
    isSaving,
    setIsSaving,
    imagesPerRow,
    deletedSnapshotUuids,
    tourSettings,
    tourDefaultSettings,
    heroType,
    setHeroType,
    realtorBranding,
    setRealtorBranding,
    heroVideoUuid,
    setHeroVideoUuid,
    panAdjust,
    setPanAdjust,
  } = useFileManagerContext();

  const { startUpload } = useGlobalFileUpload();

  const [agentAudios, setAgentAudios] = useState<AgentAudio[]>([]);
  const [loadingAudios, setLoadingAudios] = useState<boolean>(false);
  const [isReorderMode, setIsReorderMode] = useState<boolean>(false);

  // FileItem list for the drag-sortable grid — rebuilt whenever filesData changes
  const [fileItems, setFileItems] = useState<FileItem[]>([]);

  const API_URL = process.env.NEXT_PUBLIC_FILES_API_URL;

  const availableVideos = React.useMemo(() => {
    return filesData?.files?.filter((f) => f.type === "video" && !f.is_deleted) || [];
  }, [filesData?.files]);

  const selectedHeroVideo = React.useMemo(() => {
    if (!availableVideos || availableVideos.length === 0) return null;
    return (
      availableVideos.find((v) => v.uuid === heroVideoUuid) ||
      availableVideos[0]
    );
  }, [availableVideos, heroVideoUuid]);

  const selectedHeroVideoUrl = React.useMemo(() => {
    if (!selectedHeroVideo) return "";
    return (
      selectedHeroVideo.variant_urls?.landing ||
      selectedHeroVideo.variant_urls?.slider ||
      selectedHeroVideo.url ||
      (selectedHeroVideo.file_path ? `${API_URL}/${selectedHeroVideo.file_path}` : "")
    );
  }, [selectedHeroVideo, API_URL]);

  // ─── Agent audio fetch ─────────────────────────────────────────────────────
  React.useEffect(() => {
    const fetchAgentAudios = async () => {
      if (!orderData?.agent?.uuid) return;
      setLoadingAudios(true);
      try {
        const response = await GetAgentAudios(orderData.agent.uuid);
        if (response.status && Array.isArray(response.data)) {
          setAgentAudios(response.data);
        }
      } catch (error) {
        console.error("Error fetching agent audios:", error);
      } finally {
        setLoadingAudios(false);
      }
    };
    fetchAgentAudios();
  }, [orderData?.agent?.uuid]);

  // ─── Legacy audio hydration ────────────────────────────────────────────────
  React.useEffect(() => {
    if (selectedAudioTrack && selectedAudioTrack !== "none" && !audioUrl) {
      if (selectedAudioTrack.startsWith("http")) {
        setAudioUrl(selectedAudioTrack);
      } else {
        const loadLegacyAudio = async () => {
          try {
            const response = await fetch(`/audio/${selectedAudioTrack}.mp3`);
            if (response.ok) {
              const blob = await response.blob();
              setAudioUrl(URL.createObjectURL(blob));
            }
          } catch (error) {
            console.error("Error loading legacy audio:", error);
          }
        };
        loadLegacyAudio();
      }
    }
  }, [selectedAudioTrack, audioUrl, setAudioUrl]);

  React.useEffect(() => {
    // Determine the source of truth for default settings:
    // Prefer resolved agent/org effective defaults (tourDefaultSettings), falling back to global tourSettings.
    const rawSlideShow = (filesData as any)?.slide_show;
    const slideShow =
      typeof rawSlideShow === "string"
        ? (() => {
            try {
              return JSON.parse(rawSlideShow);
            } catch {
              return null;
            }
          })()
        : rawSlideShow;
    const autoPlayConfigured =
      slideShow?.auto_play_configured === true ||
      slideShow?.auto_play_configured === 1 ||
      slideShow?.auto_play_configured === "1" ||
      slideShow?.auto_play_configured === "true";
    if (autoPlayConfigured) {
      setAutoPlay(
        slideShow.auto_play === true ||
          slideShow.auto_play === 1 ||
          slideShow.auto_play === "1" ||
          slideShow.auto_play === "true",
      );
    } else {
      const effectiveAutoplay =
        tourDefaultSettings?.autoplay_enabled ?? tourSettings?.autoplay_enabled;
      if (typeof effectiveAutoplay === "boolean") {
        setAutoPlay(effectiveAutoplay);
      }
    }

    const preferredTransition =
      (Array.isArray(tourDefaultSettings?.transition_effect) &&
      tourDefaultSettings.transition_effect.length > 0
        ? tourDefaultSettings.transition_effect[0]
        : undefined) ??
      (Array.isArray(tourSettings?.transition_effect) &&
      tourSettings.transition_effect.length > 0
        ? tourSettings.transition_effect[0]
        : undefined);

    if (preferredTransition && !slideShow?.transitions) {
      setTransition(preferredTransition);
    }

    const isAlways = Boolean(tourSettings?.always_enable_sorting ?? tourDefaultSettings?.always_enable_sorting);
    if (isAlways && !isVendor) {
      setIsReorderMode(true);
    }
  }, [tourSettings, tourDefaultSettings, filesData, setAutoPlay]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    // If no audio is currently selected (or it's "none") and we have an org default audio, auto-select it.
    // This applies primarily to new tours that haven't saved a specific audio track yet.
    if ((!selectedAudioTrack || selectedAudioTrack === "none") && tourDefaultSettings?.default_audio_uuid) {
      // Find the corresponding URL from agentAudios, or fallback to the UUID string directly (since backend might accept UUID)
      const matchedAudio = agentAudios.find(a => a.uuid === tourDefaultSettings.default_audio_uuid);
      if (matchedAudio && matchedAudio.audio_url) {
        handleAudioTrackChange(matchedAudio.audio_url);
      }
    }
  }, [selectedAudioTrack, tourDefaultSettings, agentAudios]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Compute globally-sorted photo list ───────────────────────────────────
  const isMediaApprovedByAgent = React.useCallback((file: any) => {
    if (userType !== "agent") return true;
    return (
      file?.is_agent_approved === true ||
      file?.is_agent_approved === 1 ||
      file?.is_agent_approved === "1" ||
      file?.is_agent_approved === "true" ||
      file?.is_complimentary === true ||
      file?.is_complimentary === 1 ||
      file?.is_complimentary === "1" ||
      file?.is_complimentary === "true"
    );
  }, [userType]);

  const rawPhotos = filesData?.files || orderData?.tours?.[0]?.files || (orderData as any)?.files || [];

  const validPhotos = rawPhotos.filter(
    (file: any) =>
      file?.service?.name !== "2D Floor Plans" &&
      file?.service?.name !== "3D Floor Plans" &&
      file?.service?.category?.name !== "Floor Plan" &&
      file.type === "photo" &&
      !isPanoramaFile(file)
  ) || [];

  let globalSortedPhotos: Files[] = validPhotos.length > 0
    ? getGlobalPhotoOrder(validPhotos)
    : [];

  globalSortedPhotos = globalSortedPhotos.filter(isMediaApprovedByAgent);

  // ─── Rebuild FileItem[] whenever the API files change ─────────────────────
  // We only rebuild from filesData / orderData, NOT on every fileItems setState, to avoid loops.
  useEffect(() => {
    const rawPhotosForEffect = filesData?.files || orderData?.tours?.[0]?.files || (orderData as any)?.files || [];
    const validPhotosForEffect = rawPhotosForEffect.filter(
      (file: any) =>
        file?.service?.name !== "2D Floor Plans" &&
        file?.service?.name !== "3D Floor Plans" &&
        file?.service?.category?.name !== "Floor Plan" &&
        file.type === "photo" &&
        !isPanoramaFile(file)
    ) || [];
    const globalPhotos = validPhotosForEffect.length > 0 ? getGlobalPhotoOrder(validPhotosForEffect) : [];
    const agentFiltered = globalPhotos.filter(isMediaApprovedByAgent);

    setFileItems(
      agentFiltered.map((file, index) => ({
        clientId: file.uuid,
        serverId: file.uuid,
        url:
          file.variant_urls?.thumb ||
          file.thumbnail_url ||
          file.url ||
          (file.file_path ? `${API_URL}/${file.file_path}` : ""),
        status: "uploaded" as const,
        order: index + 1,
        originalData: file,
      }))
    );
  }, [filesData?.files, orderData, isMediaApprovedByAgent, API_URL]);

  const pendingSaveRef = React.useRef<FileItem[] | null>(null);
  const isSavingRef = React.useRef(isSaving);
  isSavingRef.current = isSaving;

  const saveReorderedFiles = useCallback(
    async (itemsToSave: FileItem[]) => {
      if (!filesData) return;

      if (isSavingRef.current) {
        pendingSaveRef.current = itemsToSave;
        return;
      }

      // Compute globally-unique sort_orders: position 0 → sort_order 1, etc.
      const reorderedFiles = itemsToSave
        .map((item) => item.originalData as Files)
        .filter(Boolean);
      const updates = computeGlobalReorderUpdates(reorderedFiles);
      const updatesMap = new Map(updates.map((u) => [u.uuid, u.sort_order]));

      const newlyChangedFiles: Files[] = [];
      const newFilesList = filesData.files.map((f) => {
        const newOrder = updatesMap.get(f.uuid);
        if (newOrder !== undefined && f.sort_order !== newOrder) {
          const updatedFile = { ...f, sort_order: newOrder };
          newlyChangedFiles.push(updatedFile);
          return updatedFile;
        }
        return f;
      });

      const isAlwaysSort = Boolean(tourSettings?.always_enable_sorting ?? tourDefaultSettings?.always_enable_sorting);

      if (newlyChangedFiles.length === 0) {
        setIsReorderMode(isAlwaysSort);
        return;
      }

      // Write new sort_orders into context immediately for UI update
      setFilesData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          files: newFilesList,
        };
      });

      const token = localStorage.getItem("token");
      if (!token || !orderData) {
        toast.error("Could not save image order. Missing data.");
        return;
      }

      // Map API snapshots (x_axis/y_axis) → DroppedMarker shape (x/y)
      // Filter out deleted snapshots based on local state
      const activeSnapshots = (filesData.snapshots || [])
        .filter((s) => !deletedSnapshotUuids.has(s.uuid))
        .map((snap) => ({
          uuid: snap.uuid,
          x: Number(snap.x_axis ?? 0),
          y: Number(snap.y_axis ?? 0),
          floorImageUrl: snap.file_name ?? "",
          isApi: true as const,
          name: snap.name ?? undefined,
          description: snap.description ?? undefined,
          file_path: snap.file_path,
          url: snap.url,
          thumbnail_url: snap.thumbnail_url,
          variant_urls: snap.variant_urls,
        }));

      setIsSaving(true);
      try {
        await startUpload({
          token,
          orderUuid: orderData.uuid,
          filesDataUuid: filesData.uuid,
          files: [],
          links: links,
          droppedMarkers: activeSnapshots,
          delay: delay,
          transition: transition,
          selectedAudioTrack: selectedAudioTrack || "none",
          changedFiles: newlyChangedFiles,
          isUpdate: true,
          successMessage: "Images sorted successfully.",
          heroType,
          heroVideoUuid,
          autoPlay,
          realtorBranding: Boolean(realtorBranding),
          panAdjust,
        });

        // Fetch fresh data to ensure context filesData is fully consistent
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
                    (!f.variant_urls || Object.keys(f.variant_urls).length === 0)),
              }));
            }
            setFilesData(updatedTour);
          }
        } catch (fetchErr) {
          console.error("Error refreshing files data after sort:", fetchErr);
        }

        setIsReorderMode(isAlwaysSort);
      } catch (error) {
        console.error("Failed to save reorder", error);
        toast.error("Failed to save image order");
        setIsReorderMode(isAlwaysSort);
      } finally {
        setIsSaving(false);
        if (pendingSaveRef.current) {
          const nextItems = pendingSaveRef.current;
          pendingSaveRef.current = null;
          saveReorderedFiles(nextItems);
        }
      }
    },
    [
      filesData,
      setFilesData,
      setIsSaving,
      startUpload,
      orderData,
      delay,
      transition,
      selectedAudioTrack,
      deletedSnapshotUuids,
      links,
      tourSettings,
      tourDefaultSettings,
      heroType,
      heroVideoUuid,
      autoPlay,
      realtorBranding,
      panAdjust,
    ]
  );

  // ─── Global reorder handler ────────────────────────────────────────────────
  const handleGlobalReorder = useCallback(
    (newItems: FileItem[]) => {
      setFileItems(newItems);
      const isAlwaysSort = Boolean(tourSettings?.always_enable_sorting ?? tourDefaultSettings?.always_enable_sorting);
      if (isAlwaysSort) {
        saveReorderedFiles(newItems);
      }
    },
    [saveReorderedFiles, tourSettings, tourDefaultSettings]
  );

  const handleSaveReorder = useCallback(async () => {
    await saveReorderedFiles(fileItems);
  }, [saveReorderedFiles, fileItems]);

  const handleCancelReorder = useCallback(() => {
    const isAlwaysSort = Boolean(tourSettings?.always_enable_sorting ?? tourDefaultSettings?.always_enable_sorting);
    // Revert fileItems to match filesData
    const validPhotosForCancel = filesData?.files?.filter(
      (file) =>
        file?.service?.name !== "2D Floor Plans" &&
        file?.service?.name !== "3D Floor Plans" &&
        file.type === "photo"
    ) || [];
    const globalPhotos = validPhotosForCancel.length > 0 ? getGlobalPhotoOrder(validPhotosForCancel) : [];
    const agentFiltered = userType === 'agent'
      ? globalPhotos.filter(f => f.is_agent_approved || f.is_complimentary)
      : globalPhotos;

    setFileItems(
      agentFiltered.map((file, index) => ({
        clientId: file.uuid,
        serverId: file.uuid,
        url:
          file.variant_urls?.thumb ||
          file.thumbnail_url ||
          file.url ||
          (file.file_path ? `${API_URL}/${file.file_path}` : ""),
        status: "uploaded" as const,
        order: index + 1,
        originalData: file,
      }))
    );
    setIsReorderMode(isAlwaysSort);
  }, [filesData?.files, userType, API_URL, tourSettings, tourDefaultSettings]);

  // ─── Render a single photo card inside the global drag grid ───────────────
  const renderPhotoCard = useCallback(
    (item: FileItem) => {
      const file = item.originalData as Files;
      if (!file) return null;

      const imgSrc =
        file.variant_urls?.thumb ||
        file.thumbnail_url ||
        file.url ||
        (file.file_path ? `${API_URL}/${file.file_path}` : "");

      return (
        <div className="relative bg-black rounded-sm overflow-hidden group select-none">
          <div className="relative w-full aspect-video overflow-hidden">
            {isPanoramaFile(file) && <PanoramaBadge />}
            {file.is_processing ? (
              <div className="w-full h-full flex flex-col gap-2 items-center justify-center bg-gray-200">
                <p className="text-gray-500 font-medium text-sm">Processing…</p>
              </div>
            ) : file.file_path?.toLowerCase().endsWith(".pdf") || file.type === "pdf" ? (
              <PdfPlaceholder className="absolute inset-0 w-full h-full object-contain" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imgSrc}
                alt="preview"
                className="absolute inset-0 w-full h-full object-contain"
                draggable={false}
              />
            )}
            {/* Drag hint shown on hover in reorder mode */}
            {isReorderMode && (
              <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <GripVertical className="text-white w-8 h-8 drop-shadow-lg" />
              </div>
            )}
          </div>
          <div className="flex items-center justify-between px-1 py-1 bg-[#BBBBBB]">
            <p className="text-[#8E8E8E] truncate max-w-[80%] text-[9px] md:text-[12px]">
              <CopyableFileName name={file.service?.name ?? "Photo"} />
            </p>
            {/* Show the current global position number */}
            <span className="text-[#aaa] text-[8px] md:text-[10px] ml-1 shrink-0">
              #{file.sort_order}
            </span>
          </div>
        </div>
      );
    },
    [isReorderMode, API_URL]
  );

  // ─── Audio track handler ───────────────────────────────────────────────────
  const handleAudioTrackChange = async (track: string) => {
    setSelectedAudioTrack(track);
    if (track === "none") { setAudioUrl(undefined); return; }
    if (track.startsWith("http")) { setAudioUrl(track); return; }
    try {
      const response = await fetch(`/audio/${track}.mp3`);
      const blob = await response.blob();
      setAudioUrl(URL.createObjectURL(blob));
    } catch (error) {
      console.error("Error loading audio track:", error);
      setAudioUrl(undefined);
    }
  };

  const checkedImages = selectedFiles.filter((f) => f.upload === true);

  // ─── Empty state ───────────────────────────────────────────────────────────
  if (
    (!globalSortedPhotos || globalSortedPhotos.length === 0) &&
    (!selectedFiles || selectedFiles.length === 0)
  ) {
    const rawAllPhotos = filesData?.files || orderData?.tours?.[0]?.files || (orderData as any)?.files || [];
    const allPhotos =
      rawAllPhotos.filter(
        (file: any) =>
          file?.service?.name !== "2D Floor Plans" &&
          file?.service?.name !== "3D Floor Plans" &&
          file?.service?.category?.name !== "Floor Plan" &&
          file.type === "photo" &&
          !isPanoramaFile(file)
      ) || [];

    if (userType === "agent") {
      if (allPhotos.length > 0) {
        return (
          <div className="font-alexandria w-full h-[50vh] text-[#4290E9] flex justify-center items-center font-[500] text-[18px]">
            <p>You have not approved any photos yet. Go to Photo service and approve media.</p>
          </div>
        );
      }
      return (
        <div className="font-alexandria w-full h-[50vh] text-[#E06D5E] flex justify-center items-center font-[500] text-[18px]">
          <p>Vendor has not uploaded any photos yet.</p>
        </div>
      );
    }
    return (
      <div className="font-alexandria w-full h-[50vh] text-gray-500 flex justify-center items-center">
        <p>No Photo found — please add Photos or select a Photo service.</p>
      </div>
    );
  }

  // ─── Main render ──────────────────────────────────────────────────────────
  return (
    <div>
      <Accordion type="multiple" defaultValue={["item-1", "item-2", "item-3"]} className="w-full">

        {/* ── Slideshow Settings ─────────────────────────────────────────── */}
        <AccordionItem value="item-2">
          <AccordionTrigger className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] bg-[#E4E4E4] ${userType}-text text-[14px] md:text-[18px] font-[600] uppercase [&>svg]:text-current [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current`} style={{ backgroundColor: `var(--${userType}-page-bg, #E4E4E4)` }}>
            Slideshow Video Settings
          </AccordionTrigger>
          <AccordionContent className="grid gap-4">
            {isVendor && (
              <div className="pt-4 flex justify-center">
                <div className="w-full md:w-[410px] bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3.5 py-2 rounded-lg flex items-center gap-2">
                  <span>View only: Vendors cannot modify slideshow video settings.</span>
                </div>
              </div>
            )}
            <div className={`w-full flex flex-col items-center ${isVendor ? "pointer-events-none select-none opacity-80" : ""}`}>
              <div className="w-full md:w-[410px] py-[32px] px-[10px] md:px-0 flex justify-center flex-col gap-[16px] text-[#424242] text-[14px] font-[400]">
                <div className="grid grid-cols-2 gap-[16px]">
                  <div className="col-span-2">
                    <label className="text-sm text-gray-700">Select Background Audio</label>
                    <Select value={selectedAudioTrack} onValueChange={handleAudioTrackChange}>
                      <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                        <SelectValue placeholder={loadingAudios ? "Loading Audios..." : "Select Audio Track"} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Audio</SelectItem>

                        {/* Agent's own private uploads */}
                        {agentAudios.filter(a => a.source === 'agent').length > 0 && (
                          <SelectGroup>
                            <SelectLabel className="text-[10px] font-bold uppercase tracking-wider text-[#999] px-2 py-1.5">
                              Your Uploads
                            </SelectLabel>
                            {agentAudios
                              .filter(a => a.source === 'agent')
                              .map((audio) => (
                                <SelectItem key={audio.uuid} value={audio.audio_url || audio.file_url || ""}>
                                  {audio.name}
                                </SelectItem>
                              ))}
                          </SelectGroup>
                        )}

                        {/* Organization shared audio */}
                        {agentAudios.filter(a => a.source === 'organization').length > 0 && (
                          <SelectGroup>
                            <SelectLabel className="text-[10px] font-bold uppercase tracking-wider text-[#999] px-2 py-1.5">
                              Organization Shared
                            </SelectLabel>
                            {agentAudios
                              .filter(a => a.source === 'organization')
                              .map((audio) => (
                                <SelectItem key={audio.uuid} value={audio.audio_url || audio.file_url || ""}>
                                  {audio.name}
                                </SelectItem>
                              ))}
                          </SelectGroup>
                        )}

                        {/* Default / global audio */}
                        {agentAudios.filter(a => a.source === 'default').length > 0 && (
                          <SelectGroup>
                            <SelectLabel className="text-[10px] font-bold uppercase tracking-wider text-[#999] px-2 py-1.5">
                              Default Library
                            </SelectLabel>
                            {agentAudios
                              .filter(a => a.source === 'default')
                              .map((audio) => (
                                <SelectItem key={audio.uuid} value={audio.audio_url || audio.file_url || ""}>
                                  {audio.name}
                                </SelectItem>
                              ))}
                          </SelectGroup>
                        )}

                        {/* Fallback legacy built-in tracks when no audios loaded */}
                        {agentAudios.length === 0 && !loadingAudios && (
                          <SelectGroup>
                            <SelectLabel className="text-[10px] font-bold uppercase tracking-wider text-[#999] px-2 py-1.5">
                              Default Library
                            </SelectLabel>
                            <SelectItem value="tell-me-what">Tell-me-what</SelectItem>
                            <SelectItem value="embrace">Embrace</SelectItem>
                            <SelectItem value="sandbreaker">Sandbreaker</SelectItem>
                            <SelectItem value="showreel">Showreel</SelectItem>
                          </SelectGroup>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-[16px]">
                  <div className="col-span-2">
                    <label htmlFor="">Transitions</label>
                    <Select value={transition} onValueChange={setTransition}>
                      <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                        <SelectValue placeholder="Select Animation Effect" />
                      </SelectTrigger>
                      <SelectContent>
                        {TRANSITION_OPTIONS.map(({ label, value }) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-[16px]">
                  <div className="col-span-2">
                    <label htmlFor="">Slide Delay</label>
                    <Select value={String(delay)} onValueChange={(val) => setDelay(Number(val))}>
                      <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                        <SelectValue placeholder="Select Slide Duration" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="3000">3 Seconds</SelectItem>
                        <SelectItem value="4000">4 Seconds</SelectItem>
                        <SelectItem value="5000">5 Seconds</SelectItem>
                        <SelectItem value="10000">10 Seconds</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="col-span-2 flex items-center gap-[16px]">
                  <Switch
                    checked={autoPlay}
                    onCheckedChange={setAutoPlay}
                    className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#4CAF50]"
                  />
                  <Label className="text-[14px] text-[#424242]">Auto Play Audio</Label>
                </div>

                <div className="col-span-2 flex items-center gap-[16px]">
                  <Switch
                    checked={panAdjust}
                    onCheckedChange={setPanAdjust}
                    className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#4CAF50]"
                  />
                  <div className="flex flex-col">
                    <Label className="text-[14px] text-[#424242] font-medium">Pan Adjust (Ken Burns Animation)</Label>
                    <span className="text-[12px] text-gray-500">Automatically pan tall or wide images smoothly to reveal the full picture</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-[16px]">
                  <div className="col-span-2">
                    <label htmlFor="">Home Page Hero Media</label>
                    <Select value={heroType} onValueChange={(val: any) => setHeroType(val)}>
                      <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                        <SelectValue placeholder="Select Hero Media Type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="slideshow">Photo Slideshow (Default)</SelectItem>
                        <SelectItem value="single_photo">Single Cover Photo</SelectItem>
                        <SelectItem value="video">Video Hero</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {heroType === "video" && (
                  <div className="grid grid-cols-2 gap-[16px]">
                    <div className="col-span-2 space-y-2">
                      <label className="text-sm font-medium text-[#424242]">Select Hero Video</label>
                      {availableVideos.length > 0 ? (
                        <div className="space-y-3">
                          {/* Visual Video Cards Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[280px] overflow-y-auto pr-1">
                            {availableVideos.map((v, i) => {
                              const isSelected = (heroVideoUuid || availableVideos[0]?.uuid) === v.uuid;
                              const videoSrc =
                                v.variant_urls?.landing ||
                                v.variant_urls?.slider ||
                                v.url ||
                                (v.file_path ? `${API_URL}/${v.file_path}` : "");
                              const thumbSrc =
                                v.variant_urls?.thumb ||
                                v.thumbnail_url;

                              return (
                                <div
                                  key={v.uuid || i}
                                  onClick={() => setHeroVideoUuid(v.uuid)}
                                  className={`relative rounded-xl border-2 p-2 cursor-pointer transition-all flex flex-col gap-2 ${
                                    isSelected
                                      ? "border-[#1b365d] bg-[#1b365d]/5 shadow-md ring-2 ring-[#1b365d]/20"
                                      : "border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50/80"
                                  }`}
                                >
                                  <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-black flex items-center justify-center">
                                    {thumbSrc ? (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img
                                        src={thumbSrc}
                                        alt={v.name || `Video ${i + 1}`}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <video
                                        src={videoSrc}
                                        className="w-full h-full object-cover pointer-events-none"
                                        preload="metadata"
                                        muted
                                      />
                                    )}
                                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                      <div className="w-8 h-8 rounded-full bg-white/90 text-[#1b365d] flex items-center justify-center shadow-md">
                                        <Play size={14} className="translate-x-0.5" />
                                      </div>
                                    </div>
                                    {isSelected && (
                                      <div className="absolute top-2 right-2 bg-[#1b365d] text-white p-1 rounded-full shadow">
                                        <Check size={12} />
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between px-1">
                                    <span className="text-xs font-semibold text-gray-800 truncate max-w-[170px]" title={v.name}>
                                      {v.name || `Video ${i + 1}`}
                                    </span>
                                    {isSelected && (
                                      <span className="text-[10px] uppercase font-bold text-[#1b365d] bg-[#1b365d]/10 px-2 py-0.5 rounded-full">
                                        Active
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 text-xs text-amber-600 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                          No videos uploaded yet. Please upload a video in the Videos tab first.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-[16px]">
                  <div className="col-span-2">
                    <label htmlFor="">Video Overlay</label>
                    <Select
                      value={realtorBranding ? "realtor" : "none"}
                      onValueChange={(value) =>
                        setRealtorBranding(value === "realtor")
                      }
                    >
                      <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] mt-[12px] border border-[#BBBBBB]">
                        <SelectValue placeholder="Select Branding Option" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Branding</SelectItem>
                        <SelectItem value="realtor">Realtor Branding</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* ── Arrange Photos ─────────────────────────────────────────────── */}
        <AccordionItem value="item-1">
          <div className="flex items-center justify-between pr-4 bg-[#E4E4E4] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px]">
            <AccordionTrigger className={`px-[14px] py-[19px] flex-1 hover:no-underline ${userType}-text text-[14px] md:text-[18px] font-[600] uppercase [&>svg]:text-current [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current border-none h-full`}>
              Arrange Photos ({globalSortedPhotos.length + selectedFiles.length})
            </AccordionTrigger>
            {globalSortedPhotos.length > 0 && !isVendor && (
              <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                {Boolean(tourSettings?.always_enable_sorting ?? tourDefaultSettings?.always_enable_sorting) ? (
                  <div className="flex items-center gap-2">
                    {isSaving ? (
                      <span className="flex items-center gap-1.5 text-[12px] font-medium text-amber-600 bg-white/90 px-2.5 py-1 rounded-md border border-amber-300 shadow-sm">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving sort…
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[12px] font-medium text-emerald-700 bg-white/90 px-2.5 py-1 rounded-md border border-emerald-300 shadow-sm">
                        <Check className="w-3.5 h-3.5" /> Auto-sort active
                      </span>
                    )}
                  </div>
                ) : isReorderMode ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-[12px] border-[#BBBBBB] text-[#666666]"
                      onClick={handleCancelReorder}
                      disabled={isSaving}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className={`h-8 text-[12px] ${userType}-bg hover:${userType}-bg hover:opacity-90 text-white transition-all`}
                      onClick={handleSaveReorder}
                      disabled={isSaving}
                    >
                      {isSaving ? "Saving..." : "Done"}
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    className={`h-8 text-[12px] gap-1.5 font-medium ${userType}-bg hover:opacity-90 text-white transition-all`}
                    onClick={() => setIsReorderMode(true)}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Sort Images
                  </Button>
                )}
              </div>
            )}
          </div>
          <AccordionContent>
            <div>
              {(selectedFiles?.length > 0 || globalSortedPhotos.length > 0) && (
                <div className="flex items-center justify-between px-4 pt-3 pb-2">
                  <p className="text-[#666666] text-[13px] font-medium">
                    Note: The sorted images will be shown in public tour and MLS sync.
                  </p>
                  <GridSizeToggle />
                </div>
              )}
              {(selectedFiles?.length > 0 || globalSortedPhotos.length > 0) && (
                <div className="w-full bg-[#BBBBBB] p-3 space-y-3">
                  {/* Pending (local, not-yet-uploaded) files — shown above the grid */}
                  {selectedFiles.length > 0 && (
                    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${imagesPerRow}, minmax(0, 1fr))` }}>
                      {selectedFiles.map((file, idx) => (
                        <div key={idx} className="bg-[#BBBBBB] h-auto relative">
                          <div className="relative w-full aspect-video overflow-hidden">
                            <OptimizedImagePreview
                              file={file.file}
                              alt="preview"
                              className="absolute inset-0 w-full h-full object-contain"
                            />
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  className={`absolute top-0 right-0 w-[60px] h-[60px] flex justify-end items-start p-[10px] ${isVendor ? "cursor-default" : "cursor-pointer"}`}
                                  style={{
                                    clipPath: "polygon(100% 0, 0 0, 100% 100%)",
                                    backgroundColor: file.upload ? "#6BAE41" : "#E06D5E",
                                  }}
                                  onClick={() => {
                                    if (isVendor) return;
                                    setSelectedFiles((prev) =>
                                      prev.flatMap((f) => {
                                        if (f.file === file.file && f.service_id === file.service_id) {
                                          return f.upload ? [{ ...f, upload: false }] : [];
                                        }
                                        return [f];
                                      })
                                    );
                                  }}
                                >
                                  {file.upload ? <Check color="#fff" size={14} /> : <X color="#fff" size={14} />}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="left" align="start" className="mt-2 mr-2">
                                {isVendor ? "Visibility setting" : file.upload ? "Hide from agent" : "Make visible to agent"}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                          <div className="flex items-center justify-between px-2 py-1 bg-[#BBBBBB] text-[14px]">
                            <p className="text-[#8E8E8E] mt-1 flex items-center gap-1">
                              <CopyableFileName name={file.type || "Exterior"} /> ({idx + 1} of {selectedFiles.length})
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Globally ordered uploaded photos — drag-sortable in reorder mode */}
                  {fileItems.length > 0 && (
                    <SortableGrid
                      items={fileItems}
                      onOrderChange={handleGlobalReorder}
                      mode={isReorderMode ? "reorder" : "upload"}
                      renderItem={renderPhotoCard}
                      columns={imagesPerRow}
                      disabled={isSaving}
                      readOnly={isVendor}
                    />
                  )}
                </div>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* ── Preview Section (Dynamically reflects Home Hero Media selection) ────────────────── */}
        <AccordionItem value="item-3">
          <AccordionTrigger
            className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] bg-[#E4E4E4] ${userType}-text text-[14px] md:text-[18px] font-[600] uppercase [&>svg]:text-current [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current`}
            style={{ backgroundColor: `var(--${userType}-page-bg, #E4E4E4)` }}
          >
            {heroType === "video"
              ? "Home Video Hero Preview"
              : heroType === "single_photo"
              ? "Home Single Cover Photo Preview"
              : "Slideshow Video Preview"}
          </AccordionTrigger>
          <AccordionContent>
            <div className="p-4 space-y-4 h-[350px] md:h-[700px]">
              {heroType === "video" ? (
                selectedHeroVideoUrl ? (
                  <div className="w-full h-full rounded-xl overflow-hidden bg-black flex items-center justify-center shadow-lg border border-gray-200 relative">
                    <video
                      src={selectedHeroVideoUrl}
                      controls
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gray-100 rounded-xl border border-dashed border-gray-300 text-gray-500">
                    <Video size={40} className="mb-2 text-gray-400" />
                    <p className="font-semibold text-sm">No Hero Video Selected</p>
                    <p className="text-xs text-gray-400">Please upload and select a video in the settings above</p>
                  </div>
                )
              ) : heroType === "single_photo" ? (
                globalSortedPhotos.length > 0 ? (
                  (() => {
                    const coverPhoto = globalSortedPhotos.find((f: any) => f.is_featured) || globalSortedPhotos[0];
                    return (
                      <div className="w-full h-full rounded-xl overflow-hidden bg-black flex items-center justify-center shadow-lg border border-gray-200 relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={
                            coverPhoto?.variant_urls?.landing ||
                            coverPhoto?.variant_urls?.slider ||
                            coverPhoto?.url ||
                            (coverPhoto?.file_path ? `${API_URL}/${coverPhoto?.file_path}` : "")
                          }
                          alt="Cover Photo Preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    );
                  })()
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gray-100 rounded-xl border border-dashed border-gray-300 text-gray-500">
                    <p className="font-semibold text-sm">No Cover Photo Available</p>
                  </div>
                )
              ) : (
                <CustomSlideshow
                  images={checkedImages}
                  delay={delay}
                  transition={transition}
                  audioUrl={audioUrl}
                  api_images={globalSortedPhotos}
                  watermarkWidth={(orderData as any)?.tours?.[0]?.effective_tour_appearance?.logoWidth}
                  watermarkUrl={(() => {
                    if (!realtorBranding) return undefined;
                    const customTourLogo =
                      (orderData as any)?.tours?.[0]?.effective_tour_appearance?.logo ||
                      (orderData as any)?.effective_tour_appearance?.logo;
                    if (customTourLogo) return customTourLogo;
                    const agent: any = orderData?.agent;
                    if (!agent) return undefined;
                    const primaryLogo =
                      agent.company_logos_urls?.find((l: any) => l.type === "primary_logo") ||
                      agent.company_logos?.find((l: any) => l.type === "primary_logo");
                    if (primaryLogo && (primaryLogo.url || primaryLogo.path)) {
                      const logoPath = primaryLogo.url || primaryLogo.path;
                      return logoPath.startsWith("http") ? logoPath : `${API_URL}/${logoPath}`;
                    }
                    return agent.logo_url || agent.company_logo_url || agent.avatar_url || undefined;
                  })()}
                  propIsPlaying={autoPlay}
                  propSetIsPlaying={setAutoPlay}
                  className="w-full h-full"
                  panAdjust={panAdjust}
                />
              )}
            </div>
          </AccordionContent>
        </AccordionItem>

      </Accordion>
    </div>
  );
}

export default TourPicture;

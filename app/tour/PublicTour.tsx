"use client";

import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { fetchPublicTourData, OrderData, recordTourStat } from "./tour";
import TourConfirm from "../dashboard/file-manager/components/TourConfirm";
import { useOrganization } from "@/app/context/OrganizationContext";
import { isLocalhostDomain, cleanDomain } from "@/lib/config/domains";
import { getAppHostname } from "@/lib/utils";

export interface Snapshoots {
  x_axis: number;
  y_axis: number;
  file_name: string;
  file_path?: string;
  floorImageUrl: string;
  name?: string;
  description?: string;
  isApi?: boolean;
  variant_urls?: {
    thumb?: string;
    popup?: string;
    slider?: string;
    landing?: string;
  };
}

const getVisitorId = () => {
  if (typeof window === "undefined") return "";
  let storedId = localStorage.getItem("tour_visitor_id");
  if (!storedId) {
    storedId = crypto.randomUUID();
    localStorage.setItem("tour_visitor_id", storedId);
  }
  return storedId;
};

const PublicTour = () => {
  const params = useParams();
  const searchParams = useSearchParams();
  const orderuuid = params.orderuuid as string;
  const { organization } = useOrganization();

  const hostname =
    typeof window !== "undefined" ? cleanDomain(getAppHostname()) : "";
  const resolvedWhitelabelSlug =
    !isLocalhostDomain(hostname) && organization?.slug ? organization.slug : null;
  const queryOrgSlug = searchParams.get("org_slug");
  const orgSlug = queryOrgSlug || resolvedWhitelabelSlug || undefined;

  const tourType = searchParams.get("type");
  const isPreview = searchParams.get("preview") === "true";

  const [orderData, setOrderData] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentImageIndex] = useState(0);
  const [activeTab, setActiveTab] = useState("Home");
  const [mainVideo, setMainVideo] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | undefined>();
  const [isAudioPlaying, setIsAudioPlaying] = useState(true);
  const [hasSetInitialAudioState, setHasSetInitialAudioState] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [visitorId, setVisitorId] = useState<string>("");
  const viewedMediaRef = useRef<Set<string>>(new Set());

  const isBranded = tourType === "branded";

  const API_URL =
    process.env.NEXT_PUBLIC_FILES_API_URL ||
    "https://bcf-media.s3.amazonaws.com";

  const getAgentLogo = () => {
    if (!isBranded || !orderData?.agent) return undefined;

    const customTourLogo =
      (orderData as any)?.tours?.[0]?.effective_tour_appearance?.logo ||
      (orderData as any)?.effective_tour_appearance?.logo;
    if (customTourLogo) return customTourLogo;

    const agent: any = orderData.agent;
    const primaryLogo =
      agent.company_logos_urls?.find((l: any) => l.type === "primary_logo") ||
      agent.company_logos?.find((l: any) => l.type === "primary_logo");

    if (primaryLogo && (primaryLogo.url || primaryLogo.path)) {
      const logoPath = primaryLogo.url || primaryLogo.path;
      if (logoPath.startsWith("http")) {
        return logoPath;
      } else {
        return `${API_URL}/${logoPath}`;
      }
    }

    return agent.logo_url || agent.company_logo_url || agent.avatar_url;
  };

  const savedRealtorBranding = (orderData as any)?.tours?.[0]?.slide_show
    ?.realtor_branding;
  const hasSavedRealtorBranding = savedRealtorBranding !== undefined &&
    savedRealtorBranding !== null;
  const isRealtorBrandingEnabled = hasSavedRealtorBranding
    ? savedRealtorBranding === true ||
      savedRealtorBranding === 1 ||
      savedRealtorBranding === "1" ||
      savedRealtorBranding === "true"
    : isBranded;
  const watermarkLogo =
    isBranded && isRealtorBrandingEnabled ? getAgentLogo() : undefined;

  useEffect(() => {
    setVisitorId(getVisitorId());
  }, []);

  useEffect(() => {
    const fetchOrderData = async () => {
      try {
        const data = await fetchPublicTourData(orderuuid, orgSlug);
        setOrderData(data);

        // Track Page View
        if (data && data.tours && data.tours.length > 0) {
          const vId = getVisitorId();
          recordTourStat(data.tours[0].uuid, {
            type: "view",
            visitor_id: vId,
            referrer: document.referrer,
            ...(isPreview && { preview: true }),
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "An error occurred");
      } finally {
        setLoading(false);
      }
    };

    if (orderuuid) {
      fetchOrderData();
    }
  }, [orderuuid, orgSlug, isPreview]);

  useEffect(() => {
    if (orderData && !hasSetInitialAudioState) {
      const effectiveSettings =
        (orderData as any)?.tours?.[0]?.effective_tour_settings ||
        (orderData as any)?.effective_tour_settings;
      const musicEnabled = effectiveSettings?.music_enabled ?? true;
      setIsAudioPlaying(Boolean(musicEnabled));
      setHasSetInitialAudioState(true);
    }
  }, [orderData, hasSetInitialAudioState]);

  const isFileApprovedByAgent = useCallback((file: any) => {
    if (isPreview) return true;
    const sName = (file?.service?.name || "").toLowerCase();
    const catName = (file?.service?.category?.name || "").toLowerCase();
    const fName = (file?.name || file?.file_name || "").toLowerCase();
    const isPano =
      file?.type === "panorama" ||
      file?.type === "360" ||
      file?.image_type === "panorama" ||
      file?.image_type === "360" ||
      file?.isPanorama === true ||
      file?.is_panorama === true ||
      sName.includes("360") ||
      sName.includes("panorama") ||
      sName.includes("pano") ||
      catName.includes("360") ||
      catName.includes("panorama") ||
      catName.includes("pano") ||
      fName.includes("360") ||
      fName.includes("pano");

    if (isPano) return true;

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
  }, [isPreview]);

  // Extract files from orderData.tours[0].files or orderData.files
  const rawTourFiles = useMemo(() => {
    return orderData?.tours?.[0]?.files || (orderData as any)?.files || [];
  }, [orderData]);

  const tourPhotos = useMemo(() => {
    const filtered =
      rawTourFiles.filter((file: any) => {
        const sName = (file.service?.name || "").toLowerCase();
        const catName = (file.service?.category?.name || "").toLowerCase();
        const fName = (file.name || file.file_name || "").toLowerCase();
        const isPano =
          (file.type as string) === "panorama" ||
          (file.type as string) === "360" ||
          (file as any).image_type === "panorama" ||
          (file as any).image_type === "360" ||
          (file as any).isPanorama === true ||
          (file as any).is_panorama === true ||
          sName.includes("360") ||
          sName.includes("panorama") ||
          sName.includes("pano") ||
          catName.includes("360") ||
          catName.includes("panorama") ||
          catName.includes("pano") ||
          fName.includes("360") ||
          fName.includes("pano");

        const isPhotoOrPano =
          (file.type === "photo" || isPano) &&
          file.service?.name !== "2D Floor Plans" &&
          file.service?.name !== "3D Floor Plans" &&
          file.service?.category?.name !== "2D Floor Plans" &&
          file.service?.category?.name !== "3D Floor Plans" &&
          file.is_show !== false &&
          isFileApprovedByAgent(file) &&
          ((file as any).variant_urls && Object.keys((file as any).variant_urls).length > 0 || file.file_path || file.url);
        return isPhotoOrPano;
      }) || [];

    return filtered.sort((a: any, b: any) => {
      const orderDiff =
        ((a as any).sort_order ?? 0) - ((b as any).sort_order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return ((a as any).service_id ?? 0) - ((b as any).service_id ?? 0);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawTourFiles, isPreview, isFileApprovedByAgent]);

  const videoFiles = useMemo(
    () =>
      rawTourFiles.filter((file: any) => {
        const categoryName = file?.service?.category?.name?.toLowerCase() || "";
        const serviceName = file?.service?.name?.toLowerCase() || "";
        const isVideo =
          (file?.type === "video" ||
            categoryName.includes("video") ||
            serviceName.includes("video")) &&
          file.is_show !== false &&
          isFileApprovedByAgent(file);

        return isVideo;
      }) || [],
    [rawTourFiles, isFileApprovedByAgent],
  );

  const floorPlanFiles = useMemo(() => {
    const isPaid = orderData?.payment_status === "PAID" || isPreview;
    if (!isPaid) return [];

    const filtered =
      orderData?.tours?.[0]?.files?.filter((file) => {
        const isFloorPlan =
          (file.service?.category?.name === "Floor Plan" ||
            file.service?.name?.toLowerCase().includes("floor plan") ||
            file.service?.category?.name
              ?.toLowerCase()
              .includes("floor plan")) &&
          file.is_show !== false;
        if (!isFloorPlan) return false;

        // Date check
        const createdDate = new Date(file.created_at);
        const cutoffDate = new Date("2026-02-11");
        if (createdDate < cutoffDate) return false;

        return true;
      }) || [];

    const sorted = filtered.sort((a, b) => {
      const orderA =
        (a as any).sort_order !== undefined && (a as any).sort_order !== null
          ? Number((a as any).sort_order)
          : 999999;
      const orderB =
        (b as any).sort_order !== undefined && (b as any).sort_order !== null
          ? Number((b as any).sort_order)
          : 999999;
      if (orderA !== orderB) return orderA - orderB;
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateA - dateB;
    });

    if (isBranded) {
      const brandedFiles = sorted.filter(
        (f) => f.subtype === "branded_floorplan" || f.subtype === "branded"
      );
      if (brandedFiles.length > 0) return [brandedFiles[0]];
    } else {
      const unbrandedFiles = sorted.filter(
        (f) => f.subtype === "unbranded_floorplan" || f.subtype === "unbranded"
      );
      if (unbrandedFiles.length > 0) return [unbrandedFiles[0]];
    }

    return sorted.length > 0 ? [sorted[0]] : [];
  }, [orderData, isPreview, isBranded]);
  const matterportLinks = useMemo(() => {
    const rawLinks = orderData?.tours?.[0]?.links || [];
    return rawLinks.filter((l) => {
      if (!l.link) return false;
      if (l.expiry_date) {
        const expiry = new Date(l.expiry_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (expiry < today) return false;
      }
      return true;
    });
  }, [orderData]);


  const visibleTabs = useMemo(() => {
    const tabs = ["Home", "Overview", "Contact"];
    if (tourPhotos.length > 0) tabs.push("Photos");
    if (videoFiles.length > 0) tabs.push("Videos");
    if (floorPlanFiles.length > 0) tabs.push("Floor Plan");
    if (matterportLinks.length > 0) tabs.push("Matterport");
    return tabs;
  }, [tourPhotos, videoFiles, floorPlanFiles, matterportLinks]);

  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) {
      setActiveTab("Home");
    }
  }, [visibleTabs, activeTab]);

  useEffect(() => {
    if (!mainVideo && videoFiles.length > 0) {
      // Use file.url if available (post-cutoff), else fallback to API_URL construction
      const videoUrl =
        videoFiles[0].url || `${API_URL}/${videoFiles[0].file_path}`;
      setMainVideo(videoUrl);
    }
  }, [videoFiles, mainVideo, API_URL]);

  // Track audio
  const effectiveTourSettings =
    (orderData as any)?.tours?.[0]?.effective_tour_settings ||
    (orderData as any)?.effective_tour_settings;
  const savedBackgroundAudio =
    orderData?.tours?.[0]?.slide_show?.background_audio;
  const audioFileName =
    effectiveTourSettings?.music_enabled === false
      ? "none"
      : savedBackgroundAudio && savedBackgroundAudio !== "none"
        ? savedBackgroundAudio
        : effectiveTourSettings?.default_song;
  useEffect(() => {
    let active = true;
    let createdUrl: string | undefined;

    const fetchAudio = async () => {
      if (!audioFileName || audioFileName === "none") {
        if (active) setAudioUrl(undefined);
        return;
      }

      if (audioFileName.startsWith("http://") || audioFileName.startsWith("https://")) {
        if (active) setAudioUrl(audioFileName);
        return;
      }

      try {
        const cleanName = audioFileName.replace(/\.mp3$/i, "");
        const response = await fetch(`/audio/${cleanName}.mp3`);
        if (response.ok) {
          const blob = await response.blob();
          if (!active) return;
          createdUrl = URL.createObjectURL(blob);
          setAudioUrl(createdUrl);
          return;
        }
      } catch {
        // Fallback to S3 / API URL if local audio fetch fails
      }

      if (active) {
        const fallbackUrl = audioFileName.startsWith("/")
          ? `${API_URL}${audioFileName}`
          : `${API_URL}/${audioFileName}`;
        setAudioUrl(fallbackUrl);
      }
    };

    fetchAudio();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [audioFileName, API_URL]);

  // Handle audio side-effects and autoplay unlocking
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !audioUrl) return;

    const attemptPlay = () => {
      if (!audioEl) return;
      if (isAudioPlaying) {
        audioEl.play().catch((err) => {
          console.log("Autoplay blocked, waiting for user interaction:", err);
        });
      } else {
        audioEl.pause();
      }
    };

    attemptPlay();

    const handleUnlock = () => {
      if (!audioEl) return;
      if (isAudioPlaying && audioEl.paused) {
        audioEl.play().catch(() => {});
      }
    };

    window.addEventListener("click", handleUnlock);
    window.addEventListener("touchstart", handleUnlock);
    window.addEventListener("keydown", handleUnlock);

    return () => {
      window.removeEventListener("click", handleUnlock);
      window.removeEventListener("touchstart", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
    };
  }, [audioUrl, isAudioPlaying]);

  const trackMediaView = (mediaUuid?: string) => {
    if (!mediaUuid || !orderData?.tours?.[0]?.uuid || !visitorId) return;

    // Only track if this media hasn't been viewed in this session
    if (viewedMediaRef.current.has(mediaUuid)) return;

    viewedMediaRef.current.add(mediaUuid);
    recordTourStat(orderData.tours[0].uuid, {
      type: "media_view",
      visitor_id: visitorId,
      media_uuid: mediaUuid,
      ...(isPreview && { preview: true }),
    });
  };

  // Track Home Tab Slider (manual)
  useEffect(() => {
    if (activeTab === "Home" && tourPhotos[currentImageIndex]) {
      trackMediaView(tourPhotos[currentImageIndex].uuid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentImageIndex, activeTab]);

  // Track Video View
  useEffect(() => {
    if (activeTab === "Videos" && mainVideo && videoFiles.length > 0) {
      // Find video UUID based on URL
      const normalizeUrl = (url: string) => url.split("?")[0]; // Simple normalization
      const matchedVideo = videoFiles.find(
        (v: any) =>
          normalizeUrl(`${API_URL}/${v.file_path}`) === normalizeUrl(mainVideo),
      );

      if (matchedVideo) {
        trackMediaView(matchedVideo.uuid);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainVideo, activeTab]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="text-lg font-alexandria">Loading...</div>
      </div>
    );
  }

  const isPublished = orderData?.tours?.[0]?.is_publish ?? false;

  if (error || !isPublished) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="text-[#444] text-2xl font-alexandria font-medium text-center border p-10 rounded-lg shadow-sm">
          This tour is not published yet.
        </div>
      </div>
    );
  }

  return (
    <div className="w-full font-alexandria relative overflow-hidden">
      <TourConfirm
        orderData={orderData as any}
        isPublicView={true}
        hideAccordion={true}
        publicAudioUrl={audioUrl}
        onMediaView={trackMediaView}
        publicTourPhotos={tourPhotos}
        publicVideoFiles={videoFiles}
        publicFloorPlanFiles={floorPlanFiles}
        publicMatterportLinks={matterportLinks}
        isAudioPlaying={isAudioPlaying}
        isAudioMuted={isAudioMuted}
        setIsAudioPlaying={setIsAudioPlaying}
        setIsAudioMuted={setIsAudioMuted}
        watermarkLogo={watermarkLogo}
        publicTourType={tourType as any}
      />

      {audioUrl && (
        <audio
          ref={audioRef}
          key={audioUrl}
          src={audioUrl}
          loop
          muted={isAudioMuted}
        />
      )}
    </div>
  );
};

export default PublicTour;

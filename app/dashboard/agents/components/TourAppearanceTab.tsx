"use client";

import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  Facebook,
  FileText,
  Home as HomeIcon,
  Image as ImageIcon,
  Info,
  Loader2,
  Mail,
  Maximize,
  Maximize2,
  MoreVertical,
  Pause,
  Phone,
  Play,
  Plus,
  RotateCcw,
  Twitter,
  Upload,
  Video,
  Volume2,
  ZoomIn,
  ZoomOut,
  MapPin,
} from "lucide-react";

export interface TourAppearanceSettings {
  pageBg: string;
  pageText: string;
  propertyTitleColor: string;
  sidebarBg: string;
  sidebarText: string;
  sidebarHoverBg: string;
  sidebarHoverText: string;
  activeColor: string;
  pageTabColor: string;
  logo: string;
  logoWidth: string;
}

const DEFAULT_TOUR_APPEARANCE: TourAppearanceSettings = {
  pageBg: "#EFEFEF",
  pageText: "#6D6D6D",
  propertyTitleColor: "#FFFFFF",
  sidebarBg: "#E4E4E4",
  sidebarText: "#6D6D6D",
  sidebarHoverBg: "#F4F4F5",
  sidebarHoverText: "#6D6D6D",
  activeColor: "#4290E9",
  pageTabColor: "#4290E9",
  logo: "",
  logoWidth: "32",
};

interface TourAppearanceTabProps {
  agentUuid?: string;
  agentName?: string;
  companyName?: string;
  onSavingChange?: (saving: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export interface TourAppearanceTabHandle {
  save: () => Promise<boolean>;
  reset: () => void;
  isDirty: () => boolean;
}

const PREVIEW_TABS = [
  { id: "Home", label: "HOME", icon: HomeIcon },
  { id: "Overview", label: "OVERVIEW", icon: Info },
  { id: "Contact", label: "CONTACT", icon: Mail },
  { id: "Photos", label: "PHOTOS", icon: ImageIcon },
  { id: "Videos", label: "VIDEOS", icon: Video },
  { id: "Floorplan", label: "FLOOR PLAN", icon: FileText },
  { id: "360° Panos", label: "360° PANOS", icon: Compass },
  { id: "Matterport", label: "MATTERPORT", icon: Box },
] as const;

const DUMMY_PHOTOS = [
  "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=85",
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600573472592-401b489a3cdc?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80",
];

const DUMMY_VIDEOS = [
  {
    title: "7578540-uhd_3840_2160_30fps.mp4",
    thumb: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80",
  },
  {
    title: "7578546-uhd_3840_2160_30fps.mp4",
    thumb: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
  },
  {
    title: "14763266_3840_2160_60fps.mp4",
    thumb: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80",
  },
];

const DUMMY_PANOS = [
  {
    name: "Living_Room_Panorama...",
    thumb: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85",
  },
  {
    name: "Kitchen_Panorama...",
    thumb: "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=85",
  },
  {
    name: "Exterior_Patio_Panorama...",
    thumb: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=85",
  },
];

const COLOR_FIELDS: {
  key: keyof Omit<TourAppearanceSettings, "logo" | "logoWidth">;
  label: string;
  hint: string;
}[] = [
  { key: "pageBg", label: "Page Background", hint: "Main background on Overview, Photos, Contact & Media" },
  { key: "pageText", label: "Page Text & Heading Color", hint: "Headings, agent name & body text" },
  { key: "propertyTitleColor", label: "Property Address Title Color", hint: "Property address & location heading at the top of the tour" },
  { key: "pageTabColor", label: "Buttons & Accent Color", hint: "Email/Contact buttons, Share icons, View Fullscreen & Contact tab" },
  { key: "activeColor", label: "Active Tab Color", hint: "Currently selected tour navigation tab" },
  { key: "sidebarBg", label: "Tab / Menu Background", hint: "Inactive tour navigation tab background" },
  { key: "sidebarText", label: "Tab / Menu Text Color", hint: "Inactive tour navigation tab text color" },
  { key: "sidebarHoverBg", label: "Tab Hover Background", hint: "Inactive tab background on hover" },
  { key: "sidebarHoverText", label: "Tab Hover Text Color", hint: "Inactive tab text color on hover" },
];

const sanitizeAppearance = (
  raw?: Partial<TourAppearanceSettings> | null,
  fallback: TourAppearanceSettings = DEFAULT_TOUR_APPEARANCE
): TourAppearanceSettings => ({
  pageBg: raw?.pageBg || fallback.pageBg,
  pageText: raw?.pageText || fallback.pageText,
  propertyTitleColor: raw?.propertyTitleColor || fallback.propertyTitleColor,
  sidebarBg: raw?.sidebarBg || fallback.sidebarBg,
  sidebarText: raw?.sidebarText || fallback.sidebarText,
  sidebarHoverBg: raw?.sidebarHoverBg || fallback.sidebarHoverBg,
  sidebarHoverText: raw?.sidebarHoverText || fallback.sidebarHoverText,
  activeColor: raw?.activeColor || fallback.activeColor,
  pageTabColor: raw?.pageTabColor || fallback.pageTabColor,
  logo: raw?.logo ?? fallback.logo ?? "",
  logoWidth: String(raw?.logoWidth || fallback.logoWidth || "32"),
});

const TourAppearanceTab = forwardRef<TourAppearanceTabHandle, TourAppearanceTabProps>(
  function TourAppearanceTab(
    {
      agentUuid,
      agentName = "Charlotte Harris",
      companyName = "ParkView Homes Realty",
      onSavingChange,
      onDirtyChange,
    },
    ref
  ) {
  const [appearance, setAppearance] = useState<TourAppearanceSettings>(DEFAULT_TOUR_APPEARANCE);
  const [savedAppearance, setSavedAppearance] = useState<TourAppearanceSettings>(DEFAULT_TOUR_APPEARANCE);
  const [orgDefaults, setOrgDefaults] = useState<TourAppearanceSettings>(DEFAULT_TOUR_APPEARANCE);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [previewTab, setPreviewTab] = useState<string>("Home");
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [photoGridSize, setPhotoGridSize] = useState<"small" | "medium" | "large">("medium");
  const [selectedVideoIdx, setSelectedVideoIdx] = useState<number>(0);
  const [selectedPanoIdx, setSelectedPanoIdx] = useState<number>(0);
  const [floorplanZoom, setFloorplanZoom] = useState<number>(100);
  const [isSideContactOpen, setIsSideContactOpen] = useState<boolean>(false);

  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchAppearance = async () => {
      setLoading(true);
      try {
        const endpoint = agentUuid
          ? `/agents/${agentUuid}/tour-appearance`
          : `/agent/tour-appearance`;
        const res = await api.get(endpoint, { params: { _t: Date.now() } });
        if (cancelled) return;

        if (res.data?.status === false) {
          throw new Error(res.data?.message || "Failed to load tour appearance");
        }

        const data = res.data?.data;
        const resolvedOrgDefaults = sanitizeAppearance(data?.org_defaults, DEFAULT_TOUR_APPEARANCE);
        const resolvedEffective = sanitizeAppearance(
          data?.effective_tour_appearance,
          resolvedOrgDefaults
        );

        setOrgDefaults(resolvedOrgDefaults);
        setAppearance(resolvedEffective);
        setSavedAppearance(resolvedEffective);
      } catch (err) {
        console.error("Failed to load tour appearance:", err);
        toast.error("Could not load tour appearance settings. Using defaults.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchAppearance();
    return () => {
      cancelled = true;
    };
  }, [agentUuid]);

  const updateField = <K extends keyof TourAppearanceSettings>(
    key: K,
    value: TourAppearanceSettings[K]
  ) => {
    setAppearance((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo image must be smaller than 2MB.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      updateField("logo", (reader.result as string) || "");
    };
    reader.readAsDataURL(file);
  };

  const handleReset = () => {
    setAppearance({ ...savedAppearance });
  };

  const handleResetToOrgDefaults = async () => {
    setResetting(true);
    try {
      const endpoint = agentUuid
        ? `/agents/${agentUuid}/tour-appearance`
        : `/agent/tour-appearance`;
      const res = await api.delete(endpoint);
      if (res.data?.status === false) {
        throw new Error(res.data?.message || "Failed to reset tour appearance");
      }

      const next = sanitizeAppearance(
        res.data?.data?.effective_tour_appearance,
        orgDefaults
      );
      setAppearance(next);
      setSavedAppearance(next);
      setOrgDefaults(
        sanitizeAppearance(res.data?.data?.org_defaults, orgDefaults)
      );
      toast.success("Reset to organization defaults");
    } catch (err) {
      console.error("Failed to reset agent tour appearance:", err);
      toast.error("Failed to reset tour appearance");
    } finally {
      setResetting(false);
    }
  };

  const handleSave = async (): Promise<boolean> => {
    const hexRegex = /^#[0-9A-Fa-f]{6}$/;
    for (const { key, label } of COLOR_FIELDS) {
      if (!hexRegex.test(appearance[key])) {
        toast.error(`${label} must be a valid 6-digit hex color (e.g. #4290E9).`);
        return false;
      }
    }

    setSaving(true);
    onSavingChange?.(true);
    try {
      const payload: TourAppearanceSettings = {
        pageBg: appearance.pageBg,
        pageText: appearance.pageText,
        propertyTitleColor: appearance.propertyTitleColor,
        sidebarBg: appearance.sidebarBg,
        sidebarText: appearance.sidebarText,
        sidebarHoverBg: appearance.sidebarHoverBg,
        sidebarHoverText: appearance.sidebarHoverText,
        activeColor: appearance.activeColor,
        pageTabColor: appearance.pageTabColor,
        logo: appearance.logo || "",
        logoWidth: String(appearance.logoWidth || "32"),
      };

      const endpoint = agentUuid
        ? `/agents/${agentUuid}/tour-appearance`
        : `/agent/tour-appearance`;

      const res = await api.post(endpoint, payload);
      if (res.data?.status === false) {
        throw new Error(res.data?.message || "Failed to save tour appearance");
      }
      const updated = res.data?.data?.effective_tour_appearance;
      const nextSaved = updated
        ? sanitizeAppearance(updated, orgDefaults)
        : payload;
      setAppearance(nextSaved);
      setSavedAppearance(nextSaved);
      toast.success("Public tour appearance saved successfully!");
      return true;
    } catch (err: any) {
      console.error("Failed to save tour appearance:", err);
      const msg =
        err?.response?.data?.message || "Failed to save tour appearance settings.";
      toast.error(msg);
      return false;
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  const isDirty =
    !loading &&
    (appearance.pageBg !== savedAppearance.pageBg ||
      appearance.pageText !== savedAppearance.pageText ||
      appearance.propertyTitleColor !== savedAppearance.propertyTitleColor ||
      appearance.sidebarBg !== savedAppearance.sidebarBg ||
      appearance.sidebarText !== savedAppearance.sidebarText ||
      appearance.sidebarHoverBg !== savedAppearance.sidebarHoverBg ||
      appearance.sidebarHoverText !== savedAppearance.sidebarHoverText ||
      appearance.activeColor !== savedAppearance.activeColor ||
      appearance.pageTabColor !== savedAppearance.pageTabColor ||
      appearance.logo !== savedAppearance.logo ||
      appearance.logoWidth !== savedAppearance.logoWidth);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  useImperativeHandle(ref, () => ({
    save: handleSave,
    reset: handleReset,
    isDirty: () => isDirty,
  }));

  const activeTabBg = appearance.activeColor || appearance.pageTabColor;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[420px] gap-2 text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Loading tour appearance settings...</span>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-[1520px] mx-auto font-alexandria">
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Left Column: Color & Logo Controls */}
        <div className="w-full xl:w-[340px] shrink-0 bg-white p-5 rounded-lg border border-[#BBBBBB] space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-700 border-b pb-2">
            Color Palette
          </h3>

          <div className="grid grid-cols-1 gap-3">
            {COLOR_FIELDS.map(({ key, label, hint }) => (
              <div key={key} className="space-y-1">
                <Label htmlFor={`tour-${key}`} className="text-xs font-medium text-gray-700">
                  {label}
                </Label>
                <div className="flex gap-2 items-center">
                  <Input
                    id={`tour-${key}`}
                    value={appearance[key]}
                    onChange={(e) => updateField(key, e.target.value)}
                    placeholder="#000000"
                    className="font-mono text-xs h-9 border-[#BBBBBB]"
                  />
                  <input
                    type="color"
                    aria-label={label}
                    value={/^#[0-9A-Fa-f]{6}$/.test(appearance[key]) ? appearance[key] : "#000000"}
                    onChange={(e) => updateField(key, e.target.value)}
                    className="w-9 h-9 p-0.5 rounded border border-[#BBBBBB] cursor-pointer shrink-0 bg-white"
                  />
                </div>
                <p className="text-[11px] text-gray-400">{hint}</p>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-gray-200 space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
              Tour Logo
            </h3>

            <div className="flex gap-2 items-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => logoInputRef.current?.click()}
                className="flex-1 h-9 border-[#BBBBBB] text-xs flex items-center gap-1.5"
              >
                <Upload className="h-3.5 w-3.5" />
                {appearance.logo ? "Change Logo" : "Upload Logo"}
              </Button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              {appearance.logo && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => updateField("logo", "")}
                  className="h-9 border-red-200 text-red-600 hover:bg-red-50 text-xs px-3"
                >
                  Remove
                </Button>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="tour-logoWidth" className="text-xs font-medium text-gray-700">
                Logo Width (px)
              </Label>
              <Input
                id="tour-logoWidth"
                type="number"
                min={20}
                max={200}
                value={appearance.logoWidth}
                onChange={(e) => updateField("logoWidth", e.target.value)}
                className="h-9 border-[#BBBBBB] text-xs"
              />
            </div>

            <div className="pt-2 border-t border-gray-200">
              <Button
                type="button"
                variant="outline"
                onClick={handleResetToOrgDefaults}
                disabled={saving || resetting}
                className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 flex items-center justify-center gap-1.5 text-xs"
              >
                {resetting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Reset to Organization Defaults
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column: Exact Public Tour UI Preview */}
        <div className="w-full flex-1 rounded-lg border border-[#BBBBBB] overflow-hidden shadow-lg relative">
          <div
            className="relative min-h-[600px] max-h-[680px] overflow-y-auto w-full flex flex-col transition-colors duration-200"
            style={{
              backgroundColor: appearance.pageBg,
              color: appearance.pageText,
            }}
          >
            {/* Top Center Address & Tabs (identical to PublicTour / TourConfirm) */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2.5 w-[96%] pointer-events-auto">
              <div className="flex flex-col items-center text-center bg-transparent px-2 py-1">
                <span
                  className="font-bold text-[18px] md:text-[24px] leading-tight tracking-wide"
                  style={{
                    color: appearance.propertyTitleColor,
                    textShadow: "0px 2px 8px rgba(0, 0, 0, 0.35)",
                  }}
                >
                  11815 173 Avenue North West
                </span>
                <span
                  className="font-semibold text-[11px] md:text-[13px] leading-tight mt-0.5"
                  style={{
                    color: appearance.propertyTitleColor,
                    opacity: 0.9,
                    textShadow: "0px 1px 6px rgba(0, 0, 0, 0.3)",
                  }}
                >
                  Edmonton, AB
                </span>
              </div>

              <div className="flex flex-wrap justify-center gap-1.5 px-2 py-1 w-full">
                {PREVIEW_TABS.map(({ id, label, icon: Icon }) => {
                  const isActive = previewTab === id;
                  const isHovered = hoveredTab === id;

                  const bg = isActive
                    ? activeTabBg
                    : isHovered
                      ? appearance.sidebarHoverBg
                      : appearance.sidebarBg;
                  const txt = isActive
                    ? "#FFFFFF"
                    : isHovered
                      ? appearance.sidebarHoverText
                      : appearance.sidebarText;

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewTab(id)}
                      onMouseEnter={() => setHoveredTab(id)}
                      onMouseLeave={() => setHoveredTab(null)}
                      className="text-[11px] font-bold px-3 py-1.5 rounded-md uppercase shrink-0 transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                      style={{ backgroundColor: bg, color: txt }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* HOME TAB */}
            {previewTab === "Home" && (
              <div className="relative w-full h-[600px] bg-black overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={DUMMY_PHOTOS[0]}
                  alt="Property Hero"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* OVERVIEW TAB */}
            {previewTab === "Overview" && (
              <div className="pt-[135px] px-4 md:px-8 flex flex-col gap-6 max-w-4xl mx-auto w-full pb-12">
                {/* Stat Card */}
                <div className="flex justify-start">
                  <div className="bg-white/95 rounded-2xl p-4 border border-gray-200/80 shadow-sm flex flex-col items-center justify-center gap-1.5 w-[130px]">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center"
                      style={{
                        backgroundColor: `${appearance.pageTabColor}15`,
                        color: appearance.pageTabColor,
                      }}
                    >
                      <HomeIcon className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] font-bold opacity-60 uppercase tracking-wider">
                      SQ FT
                    </span>
                    <span className="text-sm font-bold" style={{ color: appearance.pageText }}>
                      3000 FT²
                    </span>
                  </div>
                </div>

                {/* Agent Card + About Property */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className="md:col-span-5 bg-white rounded-2xl p-5 border border-gray-200/80 shadow-sm flex flex-col gap-3">
                    <div className="w-36 h-36 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center p-2">
                      {appearance.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={appearance.logo}
                          alt="Agent Logo"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <div
                          className="w-16 h-16 rounded-xl flex items-center justify-center text-white font-bold text-xl"
                          style={{ backgroundColor: appearance.pageTabColor }}
                        >
                          {agentName
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-bold opacity-60 uppercase tracking-widest">
                      LISTING AGENT
                    </span>
                    <h3 className="text-lg font-bold" style={{ color: appearance.pageText }}>
                      {agentName}
                    </h3>
                    <p className="text-xs italic opacity-75">{companyName}</p>
                    <p className="text-xs flex items-center gap-1.5" style={{ color: appearance.pageTabColor }}>
                      <Phone className="w-3.5 h-3.5" /> +1 (780) 555-1204
                    </p>
                    <p className="text-[11px] opacity-65">https://www.parkviewhomes.ca</p>
                    <div
                      className="w-full py-2 rounded-lg text-xs font-semibold text-white text-center flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: appearance.pageTabColor }}
                    >
                      <Mail className="w-3.5 h-3.5" /> Email Agent
                    </div>
                  </div>

                  <div className="md:col-span-7 bg-white rounded-2xl p-5 border border-gray-200/80 shadow-sm space-y-3">
                    <h4 className="text-sm font-bold uppercase tracking-wide flex items-center gap-2" style={{ color: appearance.pageText }}>
                      <FileText className="w-4 h-4" /> ABOUT THE PROPERTY
                    </h4>
                    <p className="text-xs leading-relaxed opacity-85">
                      Welcome to this beautifully maintained property offering a blend of comfort, functionality, and modern appeal. Featuring spacious living areas, a well-designed layout, and abundant natural light, this home is ideal for both everyday living and entertaining.
                    </p>
                  </div>
                </div>

                {/* Share Property */}
                <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-sm flex flex-col items-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-widest opacity-60">
                    SHARE PROPERTY
                  </span>
                  <div className="flex items-center gap-3">
                    {[Mail, Facebook, Twitter, Plus].map((SocialIcon, i) => (
                      <div
                        key={i}
                        className="w-9 h-9 rounded-full text-white flex items-center justify-center"
                        style={{ backgroundColor: appearance.pageTabColor }}
                      >
                        <SocialIcon className="w-4 h-4" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Location Map */}
                <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-sm space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-center" style={{ color: appearance.pageText }}>
                    LOCATION MAP
                  </h4>
                  <div className="relative h-48 rounded-xl overflow-hidden border border-gray-200 bg-[#e5efe8] flex items-center justify-center">
                    <div className="absolute top-2 left-2 bg-white rounded shadow-sm border border-gray-200 flex text-[11px] font-semibold overflow-hidden">
                      <span className="px-2.5 py-1 bg-white text-gray-800">Map</span>
                      <span className="px-2.5 py-1 bg-gray-100 text-gray-500">Satellite</span>
                    </div>
                    <MapPin className="w-8 h-8 text-red-500 drop-shadow" />
                  </div>
                </div>
              </div>
            )}

            {/* CONTACT TAB */}
            {previewTab === "Contact" && (
              <div className="pt-[135px] px-4 md:px-8 max-w-3xl mx-auto w-full pb-12 space-y-6">
                <h3 className="text-2xl font-bold text-center" style={{ color: appearance.pageText }}>
                  Contact
                </h3>
                <div className="bg-white rounded-2xl p-6 border border-gray-200/80 shadow-sm flex flex-col sm:flex-row items-center gap-6">
                  <div className="w-40 h-40 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center p-2 shrink-0">
                    {appearance.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={appearance.logo}
                        alt="Agent Logo"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <div
                        className="w-20 h-20 rounded-xl flex items-center justify-center text-white font-bold text-2xl"
                        style={{ backgroundColor: appearance.pageTabColor }}
                      >
                        {agentName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 text-center sm:text-left">
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">
                      PRESENTED BY
                    </span>
                    <h4 className="text-xl font-bold" style={{ color: appearance.pageText }}>
                      {agentName}
                    </h4>
                    <p className="text-xs italic opacity-75">{companyName}</p>
                    <p className="text-xs font-bold uppercase text-red-600">{companyName}</p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-white text-[11px] font-semibold px-3.5 py-1.5 rounded-full"
                        style={{ backgroundColor: appearance.pageTabColor }}
                      >
                        <Mail className="w-3.5 h-3.5" /> agent@parkviewhomes.ca
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 text-white text-[11px] font-semibold px-3.5 py-1.5 rounded-full"
                        style={{ backgroundColor: appearance.pageTabColor }}
                      >
                        <Phone className="w-3.5 h-3.5" /> +1 (780) 555-1204
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PHOTOS TAB */}
            {previewTab === "Photos" && (
              <div className="pt-[135px] px-4 md:px-8 max-w-6xl mx-auto w-full pb-12 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-sm">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4" style={{ color: appearance.pageText }} />
                    <span className="font-bold text-sm" style={{ color: appearance.pageText }}>
                      Photo Gallery
                    </span>
                    <span className="text-[11px] bg-gray-100 text-gray-600 font-semibold px-2 py-0.5 rounded-full">
                      {DUMMY_PHOTOS.length} Photos
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-gray-100 p-0.5 rounded-xl border border-gray-200 text-[11px] font-semibold">
                      {(["small", "medium", "large"] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setPhotoGridSize(sz)}
                          className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${
                            photoGridSize === sz
                              ? "bg-white text-gray-900 shadow-sm"
                              : "text-gray-500"
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                    <div
                      className="inline-flex items-center gap-1.5 text-white text-[11px] font-semibold px-3 py-1.5 rounded-xl"
                      style={{ backgroundColor: appearance.pageTabColor }}
                    >
                      <Maximize className="w-3.5 h-3.5" />
                      <span>View Fullscreen</span>
                    </div>
                  </div>
                </div>

                <div
                  className={`grid gap-3 ${
                    photoGridSize === "small"
                      ? "grid-cols-3 md:grid-cols-5"
                      : photoGridSize === "large"
                        ? "grid-cols-1 md:grid-cols-2"
                        : "grid-cols-2 md:grid-cols-4"
                  }`}
                >
                  {DUMMY_PHOTOS.map((src, idx) => (
                    <div
                      key={idx}
                      className="aspect-[4/3] rounded-xl overflow-hidden bg-white border border-gray-200 shadow-sm"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Property ${idx + 1}`} className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIDEOS TAB */}
            {previewTab === "Videos" && (
              <div className="pt-[135px] px-4 md:px-8 max-w-5xl mx-auto w-full pb-12 space-y-5">
                <div className="relative aspect-video rounded-xl overflow-hidden bg-black shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={DUMMY_VIDEOS[selectedVideoIdx].thumb}
                    alt={DUMMY_VIDEOS[selectedVideoIdx].title}
                    className="w-full h-full object-cover"
                  />
                  {/* Native-style Video Controls Bar */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-4 py-2.5 flex items-center justify-between text-white text-xs">
                    <div className="flex items-center gap-3">
                      <Play className="w-4 h-4 fill-white" />
                      <span className="font-mono text-[11px]">0:00 / 0:15</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Volume2 className="w-4 h-4" />
                      <Maximize2 className="w-4 h-4" />
                      <MoreVertical className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold" style={{ color: appearance.pageText }}>
                    All Videos ({DUMMY_VIDEOS.length})
                  </h4>
                  <div className="grid grid-cols-3 gap-3">
                    {DUMMY_VIDEOS.map((vid, idx) => (
                      <button
                        key={vid.title}
                        type="button"
                        onClick={() => setSelectedVideoIdx(idx)}
                        className="relative aspect-video rounded-xl overflow-hidden border-2 cursor-pointer bg-black text-left"
                        style={{
                          borderColor: selectedVideoIdx === idx ? activeTabBg : "transparent",
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={vid.thumb} alt={vid.title} className="w-full h-full object-cover opacity-80" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-9 h-9 rounded-full bg-white/90 text-gray-800 flex items-center justify-center shadow">
                            <Play className="w-4 h-4 translate-x-0.5" />
                          </div>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 bg-black/75 px-2.5 py-1 text-[10px] text-white truncate">
                          {vid.title}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* FLOORPLAN TAB */}
            {previewTab === "Floorplan" && (
              <div className="pt-[135px] px-4 md:px-8 max-w-5xl mx-auto w-full pb-12">
                <div className="relative bg-white rounded-2xl p-6 border border-gray-200 shadow-sm flex items-center justify-center min-h-[380px]">
                  {/* Floating Zoom Pill (matches screenshot) */}
                  <div className="absolute top-4 right-4 bg-white border border-gray-200 rounded-xl shadow-sm px-2.5 py-1.5 flex items-center gap-2.5 text-xs font-semibold text-gray-700">
                    <button
                      type="button"
                      onClick={() => setFloorplanZoom((z) => Math.max(60, z - 10))}
                      className="hover:text-gray-900 cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span>{floorplanZoom}%</span>
                    <button
                      type="button"
                      onClick={() => setFloorplanZoom((z) => Math.min(150, z + 10))}
                      className="hover:text-gray-900 cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Floorplan Blueprint SVG */}
                  <svg
                    viewBox="0 0 600 300"
                    className="w-full max-w-[540px] h-auto transition-transform"
                    style={{ transform: `scale(${floorplanZoom / 100})` }}
                  >
                    <rect x="20" y="20" width="560" height="260" fill="#ffffff" stroke="#1e293b" strokeWidth="3" />
                    <line x1="220" y1="20" x2="220" y2="180" stroke="#1e293b" strokeWidth="2" />
                    <line x1="20" y1="180" x2="400" y2="180" stroke="#1e293b" strokeWidth="2" />
                    <line x1="400" y1="20" x2="400" y2="280" stroke="#1e293b" strokeWidth="2" />
                    <text x="120" y="100" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e293b">
                      LIVING ROOM
                    </text>
                    <text x="120" y="118" textAnchor="middle" fontSize="10" fill="#64748b">
                      18&apos;0&quot; × 14&apos;6&quot;
                    </text>
                    <text x="310" y="100" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e293b">
                      KITCHEN
                    </text>
                    <text x="310" y="118" textAnchor="middle" fontSize="10" fill="#64748b">
                      14&apos;2&quot; × 12&apos;0&quot;
                    </text>
                    <text x="490" y="145" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e293b">
                      DETACHED GARAGE
                    </text>
                    <text x="490" y="163" textAnchor="middle" fontSize="10" fill="#64748b">
                      21&apos;0&quot; × 19&apos;5&quot;
                    </text>
                    <text x="210" y="230" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#1e293b">
                      MAIN LEVEL • 1,820 SQ FT
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {/* 360° PANOS TAB */}
            {previewTab === "360° Panos" && (
              <div className="pt-[135px] px-4 md:px-8 max-w-5xl mx-auto w-full pb-12">
                <div className="relative h-[400px] rounded-2xl overflow-hidden bg-slate-900 shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={DUMMY_PANOS[selectedPanoIdx].thumb}
                    alt={DUMMY_PANOS[selectedPanoIdx].name}
                    className="w-full h-full object-cover"
                  />

                  {/* Top-Left Pano Info Pill */}
                  <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md text-white px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs">
                    <Compass className="w-4 h-4 text-amber-400" />
                    <div>
                      <p className="font-semibold leading-tight">{DUMMY_PANOS[selectedPanoIdx].name}</p>
                      <p className="text-[10px] text-white/70">
                        Panorama {selectedPanoIdx + 1} of {DUMMY_PANOS.length}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded">
                      360° Sphere
                    </span>
                  </div>

                  {/* Top-Right & Zoom Controls */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    {[Pause, RotateCcw, Maximize2].map((Icon, i) => (
                      <div key={i} className="w-7 h-7 rounded-lg bg-black/65 text-white flex items-center justify-center">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                    ))}
                  </div>
                  <div className="absolute right-3 top-14 flex flex-col gap-1.5">
                    {[ZoomIn, ZoomOut].map((Icon, i) => (
                      <div key={i} className="w-7 h-7 rounded-lg bg-black/65 text-white flex items-center justify-center">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                    ))}
                  </div>

                  {/* Left / Right Arrows */}
                  <button
                    type="button"
                    onClick={() => setSelectedPanoIdx((p) => (p - 1 + DUMMY_PANOS.length) % DUMMY_PANOS.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPanoIdx((p) => (p + 1) % DUMMY_PANOS.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {/* Bottom-Left Hint */}
                  <div className="absolute bottom-3 left-3 bg-black/65 text-white/90 text-[10px] px-2.5 py-1 rounded-lg">
                    Drag to look around | Scroll to Zoom
                  </div>

                  {/* Bottom-Center Thumbnails */}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 bg-black/55 p-1.5 rounded-xl">
                    {DUMMY_PANOS.map((pano, idx) => (
                      <button
                        key={pano.name}
                        type="button"
                        onClick={() => setSelectedPanoIdx(idx)}
                        className="w-12 h-8 rounded-lg overflow-hidden border-2 cursor-pointer"
                        style={{ borderColor: selectedPanoIdx === idx ? "#F59E0B" : "transparent" }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={pano.thumb} alt={pano.name} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MATTERPORT TAB (matches TourConfirm Matterport iframe container) */}
            {previewTab === "Matterport" && (
              <div className="pt-[135px] px-4 md:px-8 max-w-5xl mx-auto w-full pb-12">
                <div className="relative w-full h-[420px] border border-gray-300 bg-black overflow-hidden shadow-md">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85"
                    alt="Matterport 3D Tour"
                    className="w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />

                  {/* Center Matterport Play / Explore Ring */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
                    <div className="w-16 h-16 rounded-full border-2 border-white/80 bg-black/45 backdrop-blur-sm flex items-center justify-center shadow-xl">
                      <Play className="w-7 h-7 fill-white translate-x-0.5" />
                    </div>
                    <span className="text-sm font-semibold tracking-wide drop-shadow">
                      Explore 3D Space
                    </span>
                  </div>

                  {/* Matterport Bottom HUD */}
                  <div className="absolute inset-x-0 bottom-0 px-4 py-3 flex items-center justify-between text-white text-xs">
                    <div className="flex items-center gap-2">
                      <Box className="w-4 h-4 text-white/90" />
                      <span className="font-semibold">Powered by Matterport</span>
                    </div>
                    <div className="flex items-center gap-3 text-white/90">
                      <span className="text-[11px] bg-white/15 px-2 py-0.5 rounded">Dollhouse</span>
                      <span className="text-[11px] bg-white/15 px-2 py-0.5 rounded">Floor Plan</span>
                      <Maximize2 className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Floating Right-Edge CONTACT Tab (identical to TourConfirm lines 2515-2532) */}
            <div className="absolute right-0 top-1/2 -translate-y-1/2 z-40 flex items-center">
              {!isSideContactOpen ? (
                <button
                  type="button"
                  onClick={() => setIsSideContactOpen(true)}
                  className="text-white py-3.5 px-1.5 rounded-l-xl shadow-xl cursor-pointer flex flex-col items-center gap-2 select-none transition-all"
                  style={{ backgroundColor: appearance.pageTabColor }}
                  title="Open Contact Info"
                >
                  <div
                    className="w-4 h-4 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0"
                    style={{ color: appearance.pageTabColor }}
                  >
                    <ChevronLeft size={12} strokeWidth={3} />
                  </div>
                  <span className="font-bold text-[10px] tracking-widest uppercase [writing-mode:vertical-lr] rotate-180 select-none">
                    CONTACT
                  </span>
                </button>
              ) : (
                <div className="bg-[#ededed] border border-gray-300 rounded-l-2xl shadow-2xl p-4 w-[240px] flex flex-col gap-2.5 text-gray-800">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setIsSideContactOpen(false)}
                      className="w-6 h-6 rounded-full bg-[#1b365d] text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight size={14} strokeWidth={3} />
                    </button>
                  </div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Listing Agent
                  </p>
                  <p className="text-sm font-bold text-[#1b365d]">{agentName}</p>
                  <p className="text-xs text-gray-600 italic">{companyName}</p>
                  <p className="text-xs text-[#1b365d] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> +1 (780) 555-1204
                  </p>
                  <p className="text-xs text-[#1b365d] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> agent@parkviewhomes.ca
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default TourAppearanceTab;

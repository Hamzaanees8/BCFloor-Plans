"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useAppContext } from "@/app/context/AppContext";
import { uploadAudioFile } from "@/lib/upload/audio-upload";
import {
  AgentAudio,
  DeleteAgentAudio,
  GetAgentAudios,
  GetOrganizationAudios,
} from "../agent-audio";
import { AudioLibrary } from "./AudioLibrary";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import ConfirmationDialog from "@/components/ConfirmationDialog";
import { Loader2, RotateCcw } from "lucide-react";

export interface AgentTourSettingsData {
  music_enabled: boolean;
  default_song: string;
  default_audio_uuid: string | null;
  transition_effect: string[];
  layout_option: string;
  video_slideshow_enabled: boolean;
  hero_type: "slideshow" | "single_photo" | "video";
  letterbox_correction: boolean;
  aspect_ratio: string;
  autoplay_enabled: boolean;
}

const DEFAULT_AGENT_TOUR_SETTINGS: AgentTourSettingsData = {
  music_enabled: true,
  default_song: "tell-me-what",
  default_audio_uuid: null,
  transition_effect: ["kenburns"],
  layout_option: "standard",
  video_slideshow_enabled: true,
  hero_type: "slideshow",
  letterbox_correction: true,
  aspect_ratio: "16:9",
  autoplay_enabled: true,
};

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

export interface AgentTourSettingsTabHandle {
  save: () => Promise<boolean>;
  reset: () => void;
  isDirty: () => boolean;
}

interface AgentTourSettingsTabProps {
  agentUuid?: string;
  organizationUuid?: string;
  onSavingChange?: (saving: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

function normalizeTourSettings(
  raw: Partial<AgentTourSettingsData> | null | undefined,
  fallback: AgentTourSettingsData
): AgentTourSettingsData {
  if (!raw || typeof raw !== "object") return { ...fallback };
  return {
    music_enabled:
      typeof raw.music_enabled === "boolean"
        ? raw.music_enabled
        : fallback.music_enabled,
    default_song:
      typeof raw.default_song === "string"
        ? raw.default_song
        : fallback.default_song,
    default_audio_uuid: raw.default_audio_uuid ?? fallback.default_audio_uuid,
    transition_effect: Array.isArray(raw.transition_effect)
      ? raw.transition_effect
      : [...fallback.transition_effect],
    layout_option: raw.layout_option || fallback.layout_option,
    video_slideshow_enabled:
      typeof raw.video_slideshow_enabled === "boolean"
        ? raw.video_slideshow_enabled
        : fallback.video_slideshow_enabled,
    hero_type:
      raw.hero_type === "slideshow" ||
      raw.hero_type === "single_photo" ||
      raw.hero_type === "video"
        ? raw.hero_type
        : fallback.hero_type,
    letterbox_correction:
      typeof raw.letterbox_correction === "boolean"
        ? raw.letterbox_correction
        : fallback.letterbox_correction,
    aspect_ratio: raw.aspect_ratio || fallback.aspect_ratio,
    autoplay_enabled:
      typeof raw.autoplay_enabled === "boolean"
        ? raw.autoplay_enabled
        : fallback.autoplay_enabled,
  };
}

const AgentTourSettingsTab = forwardRef<
  AgentTourSettingsTabHandle,
  AgentTourSettingsTabProps
>(({ agentUuid, organizationUuid, onSavingChange, onDirtyChange }, ref) => {
  const { userType } = useAppContext();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [isCustomized, setIsCustomized] = useState(false);

  const [resolvedAgentUuid, setResolvedAgentUuid] = useState<string | undefined>(
    agentUuid
  );
  const [orgDefaults, setOrgDefaults] = useState<AgentTourSettingsData>(
    DEFAULT_AGENT_TOUR_SETTINGS
  );
  const [settings, setSettings] = useState<AgentTourSettingsData>(
    DEFAULT_AGENT_TOUR_SETTINGS
  );
  const [savedSettings, setSavedSettings] = useState<AgentTourSettingsData>(
    DEFAULT_AGENT_TOUR_SETTINGS
  );

  const [agentAudios, setAgentAudios] = useState<AgentAudio[]>([]);
  const [orgAudios, setOrgAudios] = useState<AgentAudio[]>([]);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [audioToDelete, setAudioToDelete] = useState<string | null>(null);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [showAgain, setShowAgain] = useState(false);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = agentUuid
        ? `/agents/${agentUuid}/tour-settings`
        : `/agent/tour-settings`;
      const res = await api.get(endpoint, { params: { _t: Date.now() } });
      if (res.data?.status === false) {
        throw new Error(res.data?.message || "Failed to load tour settings");
      }

      const data = res.data?.data;
      if (data?.agent_uuid) {
        setResolvedAgentUuid(data.agent_uuid);
      }
      setIsCustomized(Boolean(data?.tour_settings));

      const resolvedOrg = normalizeTourSettings(
        data?.org_defaults,
        DEFAULT_AGENT_TOUR_SETTINGS
      );
      const resolvedEffective = normalizeTourSettings(
        data?.effective_tour_settings,
        resolvedOrg
      );

      setOrgDefaults(resolvedOrg);
      setSettings(resolvedEffective);
      setSavedSettings(resolvedEffective);
    } catch (err) {
      console.error("Failed to load agent tour settings:", err);
      toast.error("Could not load tour settings. Using defaults.");
    } finally {
      setLoading(false);
    }
  }, [agentUuid]);

  const fetchAudios = useCallback(async (targetAgentUuid?: string) => {
    try {
      const effectiveAgentId = targetAgentUuid || agentUuid;
      if (effectiveAgentId) {
        const res = await GetAgentAudios(effectiveAgentId);
        if (res?.data && Array.isArray(res.data)) {
          setAgentAudios(res.data);
        }
      }

      let orgUuid = organizationUuid;
      if (!orgUuid && typeof window !== "undefined") {
        const userInfoStr = localStorage.getItem("userInfo");
        if (userInfoStr) {
          const userInfo = JSON.parse(userInfoStr);
          orgUuid =
            userInfo?.organization?.uuid ||
            userInfo?.data?.organization?.uuid ||
            userInfo?.data?.uuid ||
            userInfo?.organization_uuid;
        }
      }
      if (orgUuid) {
        const orgRes = await GetOrganizationAudios(orgUuid);
        if (orgRes?.data && Array.isArray(orgRes.data)) {
          setOrgAudios(orgRes.data);
        }
      }
    } catch (err) {
      console.error("Failed to fetch audios:", err);
    }
  }, [agentUuid, organizationUuid]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (resolvedAgentUuid || agentUuid) {
      fetchAudios(resolvedAgentUuid || agentUuid);
    }
  }, [resolvedAgentUuid, agentUuid, fetchAudios]);

  const isDirty = useMemo(() => {
    if (loading) return false;
    return JSON.stringify(settings) !== JSON.stringify(savedSettings);
  }, [loading, settings, savedSettings]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const updateField = <K extends keyof AgentTourSettingsData>(
    key: K,
    value: AgentTourSettingsData[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const orgAvailableTransitions = useMemo(() => {
    const orgList =
      Array.isArray(orgDefaults.transition_effect) &&
      orgDefaults.transition_effect.length > 0
        ? orgDefaults.transition_effect
        : TRANSITION_OPTIONS.map((t) => t.value);
    return orgList.map((val) => {
      const found = TRANSITION_OPTIONS.find((opt) => opt.value === val);
      return {
        value: val,
        label:
          found?.label ||
          val.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
      };
    });
  }, [orgDefaults.transition_effect]);

  const handleSave = async (): Promise<boolean> => {
    setSaving(true);
    onSavingChange?.(true);
    try {
      const endpoint = agentUuid
        ? `/agents/${agentUuid}/tour-settings`
        : `/agent/tour-settings`;

      const res = await api.post(endpoint, settings);
      if (res.data?.status === false) {
        throw new Error(res.data?.message || "Failed to save tour settings");
      }

      const updated = normalizeTourSettings(
        res.data?.data?.effective_tour_settings,
        settings
      );
      setSettings(updated);
      setSavedSettings(updated);
      setIsCustomized(true);
      toast.success("Tour settings saved successfully!");
      return true;
    } catch (err: unknown) {
      console.error("Failed to save agent tour settings:", err);
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to save tour settings.";
      toast.error(msg);
      return false;
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  const handleResetToOrgDefaults = async () => {
    setResetting(true);
    try {
      const endpoint = agentUuid
        ? `/agents/${agentUuid}/tour-settings`
        : `/agent/tour-settings`;
      const res = await api.delete(endpoint);
      if (res.data?.status === false) {
        throw new Error(res.data?.message || "Failed to reset tour settings");
      }
      const nextOrg = normalizeTourSettings(
        res.data?.data?.effective_tour_settings || orgDefaults,
        orgDefaults
      );
      setSettings(nextOrg);
      setSavedSettings(nextOrg);
      setIsCustomized(false);
      toast.success("Reset to organization defaults");
    } catch (err) {
      console.error("Failed to reset tour settings:", err);
      toast.error("Failed to reset tour settings");
    } finally {
      setResetting(false);
    }
  };

  useImperativeHandle(ref, () => ({
    save: handleSave,
    reset: () => setSettings({ ...savedSettings }),
    isDirty: () => isDirty,
  }));

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const targetAgentId = resolvedAgentUuid || agentUuid;
    if (!targetAgentId) {
      toast.error("Please save the agent profile first before uploading audio.");
      e.target.value = "";
      return;
    }

    const remainingSlots = Math.max(0, 5 - agentAudios.length);
    if (remainingSlots === 0) {
      toast.error("Maximum 5 custom audio files allowed.");
      e.target.value = "";
      return;
    }

    const validAudioTypes = [
      "audio/mpeg",
      "audio/wav",
      "audio/mp3",
      "audio/x-m4a",
      "audio/ogg",
    ];

    setIsUploadingAudio(true);
    try {
      const selectedFiles = Array.from(files).slice(0, remainingSlots);
      let lastUploadedUuid: string | null = null;
      let lastUploadedName: string | null = null;

      for (const file of selectedFiles) {
        const isAudio =
          file.type.startsWith("audio/") || validAudioTypes.includes(file.type);
        if (!isAudio || file.type.startsWith("video/")) {
          toast.error(`${file.name} is not a supported audio format.`);
          continue;
        }
        const result = await uploadAudioFile({
          entityType: "agent-audio",
          entityId: targetAgentId,
          file,
        });
        if (!result.success) {
          toast.error(result.error || `Failed to upload ${file.name}`);
          continue;
        }
        if (result.audio?.uuid) {
          lastUploadedUuid = result.audio.uuid;
          lastUploadedName = result.audio.filename || file.name;
        }
      }

      await fetchAudios(targetAgentId);

      if (lastUploadedUuid) {
        setSettings((prev) => ({
          ...prev,
          default_audio_uuid: lastUploadedUuid,
          default_song: lastUploadedName || prev.default_song,
        }));
      }
      toast.success("Audio uploaded to Tour Settings");
    } catch (err) {
      console.error("Failed to upload audio:", err);
      toast.error("Failed to upload audio file.");
    } finally {
      setIsUploadingAudio(false);
      e.target.value = "";
    }
  };

  const performDeleteAudio = async (audioUuid: string) => {
    try {
      await DeleteAgentAudio(audioUuid);
      toast.success("Audio deleted successfully");
      setAgentAudios((prev) => prev.filter((a) => a.uuid !== audioUuid));
      if (settings.default_audio_uuid === audioUuid) {
        setSettings((prev) => ({
          ...prev,
          default_audio_uuid: null,
          default_song: orgDefaults.default_song || "tell-me-what",
        }));
      }
    } catch (err) {
      console.error("Failed to delete audio:", err);
      toast.error("Failed to delete audio");
    }
  };

  const handleDeleteAudio = (audioUuid: string) => {
    const confirmSkip =
      typeof window !== "undefined" &&
      localStorage.getItem("confirmation_dialog_audio") === "true";
    if (confirmSkip) {
      performDeleteAudio(audioUuid);
    } else {
      setAudioToDelete(audioUuid);
      setOpenDeleteDialog(true);
    }
  };

  const allAudios = useMemo(() => {
    const seen = new Set<string>();
    const combined: AgentAudio[] = [];
    for (const a of [...agentAudios, ...orgAudios]) {
      if (a?.uuid && !seen.has(a.uuid)) {
        seen.add(a.uuid);
        combined.push(a);
      }
    }
    return combined;
  }, [agentAudios, orgAudios]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[420px] gap-2 text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Loading tour settings...</span>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-[1280px] mx-auto font-alexandria space-y-6">
      <ConfirmationDialog
        open={openDeleteDialog}
        setOpen={setOpenDeleteDialog}
        onConfirm={() => audioToDelete && performDeleteAudio(audioToDelete)}
        showAgain={showAgain}
        toggleShowAgain={() => {
          const next = !showAgain;
          setShowAgain(next);
          if (typeof window !== "undefined") {
            localStorage.setItem("confirmation_dialog_audio", String(next));
          }
        }}
        title="DELETE AUDIO"
        description="Are you sure you want to delete this audio file?"
      />

      {/* Status Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-[#F8F9FA] border border-[#DDDDDD]">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-[16px] font-semibold text-gray-800">
              Agent Tour &amp; Media Settings
            </h3>
            {isCustomized ? (
              <Badge
                variant="outline"
                className="border-blue-400 text-blue-600 bg-blue-50 text-xs font-medium px-2.5 py-0.5 rounded-full"
              >
                Customized for Agent
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-gray-300 text-gray-600 bg-gray-100 text-xs font-medium px-2.5 py-0.5 rounded-full"
              >
                Inherited from Organization
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-500">
            By default, your tours inherit your organization&apos;s settings. Save
            any changes here to apply custom defaults to all of your tours.
          </p>
        </div>

        {isCustomized && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={resetting || saving}
            onClick={handleResetToOrgDefaults}
            className="text-xs h-9 px-3 border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center gap-1.5 shrink-0"
          >
            {resetting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            Reset to Organization Defaults
          </Button>
        )}
      </div>

      {/* Main Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6 bg-white p-6 rounded-lg border border-[#BBBBBB]">
        {/* Left Column: Slideshow, Audio & Layout */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Label className="text-[#666666] font-semibold">
              Background Music
            </Label>
            <Switch
              checked={settings.music_enabled}
              onCheckedChange={(val) => updateField("music_enabled", val)}
              className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#6BAE41]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-[#666666] font-semibold">
              Default Audio
            </Label>
            <Select
              value={settings.default_audio_uuid || settings.default_song || ""}
              onValueChange={(val) => {
                const matched = allAudios.find((a) => a.uuid === val);
                setSettings((prev) => ({
                  ...prev,
                  default_audio_uuid: matched ? matched.uuid : null,
                  default_song: matched ? matched.name : val,
                }));
              }}
            >
              <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] border-[#BBBBBB]">
                <SelectValue
                  placeholder={
                    allAudios.length > 0
                      ? "Select Default Audio"
                      : "No audio files uploaded"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {agentAudios.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>My Uploaded Audio</SelectLabel>
                    {agentAudios.map((audio) => (
                      <SelectItem key={audio.uuid} value={audio.uuid}>
                        {audio.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
                {orgAudios.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>Organization Library</SelectLabel>
                    {orgAudios.map((audio) => (
                      <SelectItem key={audio.uuid} value={audio.uuid}>
                        {audio.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
                {agentAudios.length === 0 && orgAudios.length === 0 && (
                  <SelectItem value="none" disabled>
                    No audio files found
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-[#666666] font-semibold">
              Default Transition Effect
            </Label>
            <Select
              value={settings.transition_effect[0] || ""}
              onValueChange={(val) => updateField("transition_effect", [val])}
            >
              <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] border-[#BBBBBB]">
                <SelectValue placeholder="Select Default Transition" />
              </SelectTrigger>
              <SelectContent>
                {orgAvailableTransitions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-[#666666] font-semibold">
              Tour Layout Options
            </Label>
            <Select
              value={settings.layout_option}
              onValueChange={(val) => updateField("layout_option", val)}
            >
              <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] border-[#BBBBBB]">
                <SelectValue placeholder="Select Layout" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="modern">Modern</SelectItem>
                <SelectItem value="minimalist">Minimalist</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <Label className="text-[#666666] font-semibold">
              Video Slideshow Mode
            </Label>
            <Switch
              checked={settings.video_slideshow_enabled}
              onCheckedChange={(val) =>
                updateField("video_slideshow_enabled", val)
              }
              className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#6BAE41]"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-[#666666] font-semibold">
                Letterbox Correction
              </Label>
              <p className="text-[12px] text-gray-500">
                Controls how photos fit inside tour &amp; gallery preview
                frames. Does not affect downloaded or MLS-synced file sizes.
              </p>
            </div>
            <Switch
              checked={settings.letterbox_correction}
              onCheckedChange={(val) =>
                updateField("letterbox_correction", val)
              }
              className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#6BAE41] shrink-0"
            />
          </div>
        </div>

        {/* Right Column: Aspect Ratio & Playback */}
        <div className="space-y-6">
          <div className="space-y-2">
            <Label className="text-[#666666] font-semibold">
              Image Aspect Ratio
            </Label>
            <Select
              value={settings.aspect_ratio}
              onValueChange={(val) => updateField("aspect_ratio", val)}
            >
              <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] border-[#BBBBBB]">
                <SelectValue placeholder="Select Ratio" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="16:9">16:9</SelectItem>
                <SelectItem value="4:3">4:3</SelectItem>
                <SelectItem value="3:2">3:2</SelectItem>
                <SelectItem value="1:1">1:1</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-[#666666] font-semibold">
              Home Page Hero Media
            </Label>
            <Select
              value={settings.hero_type}
              onValueChange={(val: "slideshow" | "single_photo" | "video") =>
                updateField("hero_type", val)
              }
            >
              <SelectTrigger className="w-full h-[42px] bg-[#EEEEEE] border-[#BBBBBB]">
                <SelectValue placeholder="Select Home Page Media" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="slideshow">Photo Slideshow</SelectItem>
                <SelectItem value="single_photo">Single Photo</SelectItem>
                <SelectItem value="video">Video</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-gray-500">
              Sets the default hero mode for new tours. Select the video for each tour in File Manager.
            </p>
          </div>

          <div className="flex items-center justify-between">
            <Label className="text-[#666666] font-semibold">
              Autoplay Slideshow
            </Label>
            <Switch
              checked={settings.autoplay_enabled}
              onCheckedChange={(val) => updateField("autoplay_enabled", val)}
              className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#6BAE41]"
            />
          </div>
        </div>
      </div>

      {/* Agent Custom Audio Library */}
      <div className="bg-white p-6 rounded-lg border border-[#BBBBBB] space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-gray-800 uppercase tracking-wide">
              Upload Tour Audio
            </h4>
            <p className="text-xs text-gray-500">
              Upload up to 5 custom audio tracks (MP3, WAV, M4A, OGG) and click
              any track to set it as your default tour audio.
            </p>
          </div>
          {isUploadingAudio && (
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Uploading...</span>
            </div>
          )}
        </div>

        <AudioLibrary
          audios={agentAudios}
          selectedAudioId={settings.default_audio_uuid || ""}
          onSelect={(id) => {
            const matched = agentAudios.find((a) => a.uuid === id);
            setSettings((prev) => ({
              ...prev,
              default_audio_uuid: id,
              default_song: matched ? matched.name : prev.default_song,
            }));
          }}
          onDelete={handleDeleteAudio}
          onUploadClick={() => audioInputRef.current?.click()}
          userType={userType}
          maxFiles={5}
        />

        <input
          type="file"
          ref={audioInputRef}
          className="hidden"
          accept="audio/*"
          multiple
          onChange={handleAudioUpload}
        />
      </div>
    </div>
  );
});

AgentTourSettingsTab.displayName = "AgentTourSettingsTab";

export default AgentTourSettingsTab;

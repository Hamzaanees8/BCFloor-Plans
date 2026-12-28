"use client";
import React from "react";
import { Image as ImageIcon, Video as VideoIcon } from "lucide-react";

export type MediaFilterType = "all" | "photo" | "video";
export type MediaViewType = "photo" | "video";

interface MediaTypeToggleProps {
  activeFilter: MediaFilterType;
  onChange: (filter: MediaFilterType) => void;
  primaryType: MediaViewType;
  photoCount: number;
  videoCount: number;
  isAgent?: boolean;
  isScrolled?: boolean;
}

export function MediaTypeToggle({
  activeFilter,
  onChange,
  primaryType,
  photoCount,
  videoCount,
  isAgent = false,
  isScrolled = false,
}: MediaTypeToggleProps) {
  const secondaryType: MediaViewType =
    primaryType === "photo" ? "video" : "photo";
  const secondaryCount = secondaryType === "photo" ? photoCount : videoCount;

  // Hide the toggle for agents when no bonus media exists for the secondary type
  if (isAgent && secondaryCount === 0) {
    return null;
  }

  const orderedTypes: MediaViewType[] = [primaryType, secondaryType];

  const handleToggle = (type: MediaViewType) => {
    // Clicking the already-active filter turns it OFF (shows both sections)
    onChange(activeFilter === type ? "all" : type);
  };

  const hasBonusWhileUnfiltered = secondaryCount > 0;

  return (
    <>
      <style>{`
        @keyframes bonusBorderRipple {
          0% {
            transform: scale(1);
            opacity: 0.95;
            box-shadow: 0 0 0 0 rgba(220, 150, 0, 0.55);
          }
          75% {
            transform: scale(1.08, 1.32);
            opacity: 0;
            box-shadow: 0 0 10px 2px rgba(220, 150, 0, 0.25);
          }
          100% {
            transform: scale(1.08, 1.32);
            opacity: 0;
            box-shadow: 0 0 0 0 rgba(220, 150, 0, 0);
          }
        }
        @keyframes bonusBorderGlow {
          0%, 100% {
            border-color: rgba(220, 150, 0, 1);
            box-shadow: 0 0 0 1px rgba(220, 150, 0, 0.35);
          }
          50% {
            border-color: rgba(220, 150, 0, 0.4);
            box-shadow: 0 0 0 0 rgba(220, 150, 0, 0);
          }
        }
        .bonus-border-glow {
          animation: bonusBorderGlow 2.4s ease-in-out infinite;
        }
        .bonus-border-ripple {
          animation: bonusBorderRipple 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `}</style>
      <div
        className={`relative inline-flex items-center gap-0.5 rounded-[6px] bg-white/95 p-0.5 shadow-sm transition-all duration-300 ${
          isScrolled ? "h-[24px]" : "h-[26px] md:h-[32px]"
        } ${
          hasBonusWhileUnfiltered
            ? "border-[1.5px] border-[#DC9600] bonus-border-glow"
            : "border border-gray-300"
        }`}
        role="group"
        aria-label="Filter media type"
      >
        {hasBonusWhileUnfiltered && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2px] rounded-[7px] border-2 border-[#DC9600] bonus-border-ripple"
          />
        )}
        {orderedTypes.map((type) => {
          const isActive = activeFilter === type;
          const count = type === "photo" ? photoCount : videoCount;
          const label = type === "photo" ? "Photos" : "Videos";
          const Icon = type === "photo" ? ImageIcon : VideoIcon;

          return (
            <button
              key={type}
              type="button"
              aria-pressed={isActive}
              title={
                isActive
                  ? `Showing ${label.toLowerCase()} only — click to show all`
                  : `Click to filter ${label.toLowerCase()} only`
              }
              onClick={(e) => {
                e.stopPropagation();
                handleToggle(type);
              }}
              className={`relative inline-flex items-center gap-1 rounded-[4px] font-medium transition-all duration-200 ease-out active:scale-[0.96] cursor-pointer h-full whitespace-nowrap ${
                isScrolled
                  ? "px-1.5 text-[10px]"
                  : "px-2 md:px-2.5 text-[10px] md:text-[12px]"
              } ${
                isActive
                  ? "bg-[#DC9600] hover:bg-[#b07800] text-white shadow-sm ring-1 ring-amber-700/15 border border-[#DC9600]"
                  : "text-[#555555] border border-transparent hover:text-[#222222] hover:bg-gray-100"
              }`}
            >
              <Icon
                className={
                  isScrolled
                    ? "w-3 h-3 shrink-0"
                    : "w-3 h-3 md:w-3.5 md:h-3.5 shrink-0"
                }
              />
              <span>{label}</span>
              <span
                className={`rounded-full px-1 text-[9px] md:text-[10px] leading-tight transition-colors duration-200 ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-gray-200 text-gray-700"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

"use client";

import React, { useMemo } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CheckCircle2, Send } from "lucide-react";
import { useFileManagerContext } from "../FileManagerContext";
import {
  formatDeliveryDate,
  getServiceDeliveryStatus,
} from "./sendToClientStatus";

interface SendToClientButtonProps {
  onClick: () => void;
  orderData?: any;
  currentService?: any;
  currentBookedService?: any;
  isScrolled?: boolean;
  compact?: boolean;
}

export default function SendToClientButton({
  onClick,
  orderData,
  currentService,
  currentBookedService,
  isScrolled = false,
  compact = false,
}: SendToClientButtonProps) {
  const { filesData } = useFileManagerContext();

  const status = useMemo(
    () =>
      getServiceDeliveryStatus({
        orderData,
        currentService,
        currentBookedService,
        filesData,
      }),
    [orderData, currentService, currentBookedService, filesData],
  );

  const isSentUpToDate = status.state === "sent";
  const hasNewMediaAfterSend = status.state === "new_media";

  const sizeClasses = compact
    ? isScrolled
      ? "h-[28px] min-w-[120px] w-fit px-2 text-[11px]"
      : "h-[32px] min-w-[150px] w-fit px-4 text-[12px]"
    : isScrolled
      ? "h-[24px] min-w-[100px] w-fit px-2 text-[10px]"
      : "h-[26px] min-w-[120px] text-[10px] md:h-[32px] md:min-w-[140px] w-fit px-2 md:px-4 md:text-[12px]";

  const colorClasses = isSentUpToDate
    ? "bg-gray-200 hover:bg-gray-300 text-gray-700 border border-gray-300"
    : "bg-blue-600 hover:bg-blue-700 text-white";

  const buttonLabel = isSentUpToDate
    ? "Sent to Client"
    : hasNewMediaAfterSend
      ? "Send Update"
      : "Send To Client";

  const tooltipTitle = isSentUpToDate
    ? `Sent to client (${status.sendCount}x)`
    : hasNewMediaAfterSend
      ? `New media added since last send (${status.sendCount}x sent previously)`
      : "Not sent to client yet";

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            onClick={onClick}
            className={`relative flex justify-center items-center font-alexandria transition-all duration-300 shadow-sm ${colorClasses} ${sizeClasses}`}
          >
            {isSentUpToDate ? (
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-emerald-600 shrink-0" />
            ) : (
              <Send className="mr-1.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span>{buttonLabel}</span>
            {status.sendCount > 0 && (
              <span
                className={`ml-1.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                  isSentUpToDate
                    ? "bg-gray-700 text-white"
                    : "bg-white/20 text-white"
                }`}
              >
                {status.sendCount}
              </span>
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          className="max-w-[260px] p-2.5 text-[11.5px] font-alexandria bg-gray-900 text-white border border-gray-700 shadow-lg"
        >
          <p className="font-semibold">{tooltipTitle}</p>
          {status.lastDelivery && (
            <div className="mt-1 space-y-0.5 text-gray-300 text-[11px]">
              <p>
                Last sent: {formatDeliveryDate(status.lastDelivery.sent_at)}
              </p>
              {status.lastDelivery.sent_by_name && (
                <p>
                  By: {status.lastDelivery.sent_by_name}
                  {status.lastDelivery.sent_by_role
                    ? ` (${status.lastDelivery.sent_by_role})`
                    : ""}
                </p>
              )}
              {hasNewMediaAfterSend && status.newMediaCount > 0 && (
                <p className="text-amber-300 font-medium">
                  +{status.newMediaCount} new item
                  {status.newMediaCount === 1 ? "" : "s"} ready to send
                </p>
              )}
              <p className="text-gray-400 italic pt-0.5">
                Click to view history or re-send
              </p>
            </div>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

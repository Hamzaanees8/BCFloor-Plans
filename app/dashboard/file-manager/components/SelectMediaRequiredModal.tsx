"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MousePointerClick, ArrowRight } from "lucide-react";

interface SelectMediaRequiredModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceName?: string;
  actionLabel?: string;
  onStartSelecting: () => void;
}

export default function SelectMediaRequiredModal({
  open,
  onOpenChange,
  serviceName,
  actionLabel = "Start Selecting",
  onStartSelecting,
}: SelectMediaRequiredModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] font-alexandria bg-white rounded-xl p-6">
        <DialogHeader className="space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <MousePointerClick className="h-6 w-6" />
          </div>
          <DialogTitle className="text-center text-lg font-semibold text-[#1C1C1C]">
            Select Your Media First
          </DialogTitle>
          <DialogDescription className="text-center text-sm text-[#666666] leading-relaxed">
            Please select the media you would like to include
            {serviceName ? (
              <>
                {" "}
                for <span className="font-semibold text-[#1C1C1C]">{serviceName}</span>
              </>
            ) : null}{" "}
            before proceeding to payment. Once selected, the button will update to{" "}
            <span className="font-semibold text-[#DC9600]">Awaiting Payment</span>.
            <span className="block mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Note: After payment is completed, your selected media will be locked and cannot be unselected.
            </span>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-4 flex flex-col-reverse sm:flex-row sm:justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="sm:min-w-[110px] border-[#CCCCCC] text-[#666666]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onStartSelecting();
            }}
            className="sm:min-w-[160px] bg-[#6BAE41] hover:bg-[#5fa43a] text-white font-medium flex items-center justify-center gap-1.5"
          >
            {actionLabel}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

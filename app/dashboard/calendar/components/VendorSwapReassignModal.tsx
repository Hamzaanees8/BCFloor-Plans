"use client";
import React, { useState, useMemo, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, ArrowLeftRight, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { useAppContext } from "@/app/context/AppContext";
import { Order, Slot } from "../../orders/page";
import { CalanderVendor } from "./BigCalendar";
import { Services } from "../../services/page";
import { ReassignBookingSlot, SwapBookingSlots } from "../calendar";
import ActionNotificationPrompt from "@/components/ActionNotificationPrompt";
import RuntimeEmailEditorModal from "@/components/RuntimeEmailEditorModal";
import { SendPreviewEmail } from "@/app/dashboard/global-settings/templates";

// ── Types ────────────────────────────────────────────────────────────────────

interface VendorSwapReassignModalProps {
  open: boolean;
  onClose: () => void;
  currentOrder: Order;
  currentService: Services;
  vendors: CalanderVendor[];
  allOrders?: Order[]; // needed for swap: find slots of other vendors
  refreshOrders?: () => void;
}

type Mode = "reassign" | "swap";

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Return the slot that matches the current order + service (the "source" slot) */
function findSourceSlot(order: Order, service: Services): Slot | undefined {
  return order.slots?.find((s) => {
    const svcId = String(s.service_id);
    return svcId === String(service.id) || svcId === String(service.uuid);
  });
}

/** Check whether two slots overlap in time on the same date */
function slotsOverlap(a: Slot, b: Slot): boolean {
  if (a.date !== b.date) return false;
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const aStart = toMin(a.start_time);
  const aEnd = toMin(a.end_time);
  const bStart = toMin(b.start_time);
  const bEnd = toMin(b.end_time);
  return aStart < bEnd && bStart < aEnd;
}

/** Return true if the slot's date+end_time is already in the past */
function isSlotPast(slot: Slot): boolean {
  const [y, mo, d] = slot.date.split("T")[0].split("-").map(Number);
  const [h, m, s] = slot.end_time.split(":").map(Number);
  const slotEnd = new Date(y, mo - 1, d, h, m, s ?? 0, 0);
  return slotEnd < new Date();
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function VendorSwapReassignModal({
  open,
  onClose,
  currentOrder,
  currentService,
  vendors,
  allOrders = [],
  refreshOrders,
}: VendorSwapReassignModalProps) {
  const { userType } = useAppContext();
  const [mode, setMode] = useState<Mode>("reassign");
  const [selectedVendorUuid, setSelectedVendorUuid] = useState("");
  const [selectedSlotUuid, setSelectedSlotUuid] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showNotifyPrompt, setShowNotifyPrompt] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [targetEmailRoles, setTargetEmailRoles] = useState<string[]>([]);

  // ── Source slot (the slot we are acting on) ──
  const sourceSlot = useMemo(
    () => findSourceSlot(currentOrder, currentService),
    [currentOrder, currentService],
  );

  const currentVendorUuid =
    sourceSlot?.vendor?.uuid ?? sourceSlot?.vendor_id ?? "";

  // True when the source slot has already ended — block reassign
  const sourceSlotIsPast = sourceSlot ? isSlotPast(sourceSlot) : false;

  // ── Reassign mode: vendors eligible for reassignment ──
  // Exclude the current vendor (self-selection exclusion)
  const reassignableVendors = useMemo(
    () => vendors.filter((v) => v.uuid !== currentVendorUuid),
    [vendors, currentVendorUuid],
  );

  // ── Swap mode: collect all slots from other orders whose vendor matches a selected vendor
  //   and whose service matches the current service ──
  const swappableSlots = useMemo(() => {
    if (mode !== "swap" || !selectedVendorUuid) return [];

    const results: {
      label: string;
      slotUuid: string;
      slot: Slot;
      order: Order;
    }[] = [];

    for (const order of allOrders) {
      if (order.uuid === currentOrder.uuid) continue; // skip same order
      for (const slot of order.slots ?? []) {
        if (String(slot.vendor?.uuid ?? slot.vendor_id) !== selectedVendorUuid)
          continue;

        // Service match (by id or uuid)
        const svcMatch =
          String(slot.service_id) === String(currentService.id) ||
          String(slot.service_id) === String(currentService.uuid);
        if (!svcMatch) continue;

        // Conflict detection: skip if slots already overlap
        if (sourceSlot && slotsOverlap(sourceSlot, slot)) continue;

        // Skip past slots — cannot swap into the past
        if (isSlotPast(slot)) continue;

        const label = `Order #${order.id} – ${slot.date} ${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}`;
        results.push({ label, slotUuid: slot.uuid, slot, order });
      }
    }
    return results;
  }, [
    mode,
    selectedVendorUuid,
    allOrders,
    currentOrder,
    currentService,
    sourceSlot,
  ]);

  // ── Swap mode: vendors that have at least one swappable slot for this service ──
  const swappableVendors = useMemo(() => {
    if (mode !== "swap") return [];
    const vendorUuids = new Set<string>();

    for (const order of allOrders) {
      if (order.uuid === currentOrder.uuid) continue;
      for (const slot of order.slots ?? []) {
        const svcMatch =
          String(slot.service_id) === String(currentService.id) ||
          String(slot.service_id) === String(currentService.uuid);
        if (!svcMatch) continue;
        if (sourceSlot && slotsOverlap(sourceSlot, slot)) continue;
        // Skip past slots
        if (isSlotPast(slot)) continue;
        const vid = String(slot.vendor?.uuid ?? slot.vendor_id);
        if (vid && vid !== currentVendorUuid) vendorUuids.add(vid);
      }
    }

    return vendors.filter((v) => v.uuid && vendorUuids.has(v.uuid));
  }, [
    mode,
    allOrders,
    currentOrder,
    currentService,
    sourceSlot,
    vendors,
    currentVendorUuid,
  ]);

  // ── Reset selections when mode changes ──
  const handleModeChange = (m: Mode) => {
    setMode(m);
    setSelectedVendorUuid("");
    setSelectedSlotUuid("");
  };

  // ── Submit ────────────────────────────────────────────────────────────────

  // Capture old vendor when modal opens so subsequent order refreshes don't mutate it
  const [capturedOldVendor, setCapturedOldVendor] = useState<any>(null);

  useEffect(() => {
    if (open && sourceSlot) {
      const vId = sourceSlot?.vendor?.uuid ?? sourceSlot?.vendor_id;
      const found = vendors.find((v) => v.uuid === vId || String(v.id) === String(vId));
      if (found) {
        setCapturedOldVendor(found);
      }
    }
    if (!open) {
      setCapturedOldVendor(null);
    }
  }, [open, sourceSlot, vendors]);

  const targetVendor = useMemo(() => {
    return vendors.find((v) => v.uuid === selectedVendorUuid);
  }, [vendors, selectedVendorUuid]);

  const oldVendor = useMemo(() => {
    if (capturedOldVendor) return capturedOldVendor;
    const vId = sourceSlot?.vendor?.uuid ?? sourceSlot?.vendor_id;
    return vendors.find((v) => v.uuid === vId || String(v.id) === String(vId));
  }, [capturedOldVendor, vendors, sourceSlot]);

  const oldVendorName = oldVendor?.first_name
    ? `${oldVendor.first_name} ${oldVendor.last_name || ""}`.trim()
    : "Previous Vendor";
  const newVendorName = targetVendor?.first_name
    ? `${targetVendor.first_name} ${targetVendor.last_name || ""}`.trim()
    : "New Vendor";
  const agentName = currentOrder?.agent?.first_name
    ? `${currentOrder.agent.first_name} ${currentOrder.agent.last_name || ""}`.trim()
    : "Agent";

  const handleSubmit = () => {
    if (!sourceSlot?.uuid) {
      toast.error("Could not find the booking slot for this service.");
      return;
    }

    if (mode === "reassign") {
      if (!selectedVendorUuid) {
        toast.error("Please select a vendor.");
        return;
      }
    } else {
      if (!selectedSlotUuid) {
        toast.error("Please select a slot to swap with.");
        return;
      }
    }

    setShowNotifyPrompt(true);
  };

  const handlePromptProceed = async (selectedRoles: string[]) => {
    const token = localStorage.getItem("token") || "";

    if (!sourceSlot?.uuid) {
      toast.error("Could not find the booking slot for this service.");
      return;
    }

    setIsLoading(true);
    try {
      if (mode === "reassign") {
        await ReassignBookingSlot(sourceSlot.uuid, selectedVendorUuid, token, {
          notify_old_vendor: false,
          notify_new_vendor: false,
          notify_agent: false,
        });
        toast.success("Vendor reassigned successfully.");
      } else {
        await SwapBookingSlots(sourceSlot.uuid, selectedSlotUuid, token);
        toast.success("Slots swapped successfully.");
      }

      setShowNotifyPrompt(false);

      if (selectedRoles.length > 0) {
        setTargetEmailRoles(selectedRoles);
        setShowEmailModal(true);
      } else {
        if (refreshOrders) refreshOrders();
        onClose();
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Operation failed. Please try again.";
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCustomSend = async (staged: Record<string, { subject: string; content: string }>) => {
    const promises: Promise<any>[] = [];

    if (staged.old_vendor && oldVendor?.email) {
      promises.push(
        SendPreviewEmail({
          event_type: "slot_cancelled",
          recipient_roles: ["vendor"],
          vendor_uuid: oldVendor.uuid,
          slot_uuid: sourceSlot?.uuid,
          order_uuid: currentOrder.uuid,
          service_uuid: currentService.uuid,
          options: {
            vendor_uuid: oldVendor.uuid,
            recipient_name: oldVendorName,
            vendor_name: oldVendorName,
            vendor_email: oldVendor.email,
          },
          content_overrides: { vendor: staged.old_vendor.content },
          subject_overrides: { vendor: staged.old_vendor.subject },
        })
      );
    }

    if (staged.new_vendor && targetVendor?.email) {
      promises.push(
        SendPreviewEmail({
          event_type: "slot_booked",
          recipient_roles: ["vendor"],
          vendor_uuid: targetVendor.uuid,
          slot_uuid: sourceSlot?.uuid,
          order_uuid: currentOrder.uuid,
          service_uuid: currentService.uuid,
          options: {
            vendor_uuid: targetVendor.uuid,
            recipient_name: newVendorName,
            vendor_name: newVendorName,
            vendor_email: targetVendor.email,
          },
          content_overrides: { vendor: staged.new_vendor.content },
          subject_overrides: { vendor: staged.new_vendor.subject },
        })
      );
    }

    if (staged.agent && (currentOrder.agent?.email || (currentOrder as any)?.user?.email)) {
      promises.push(
        SendPreviewEmail({
          event_type: "slot_rescheduled",
          recipient_roles: ["agent"],
          slot_uuid: sourceSlot?.uuid,
          order_uuid: currentOrder.uuid,
          service_uuid: currentService.uuid,
          options: {
            recipient_name: agentName,
            vendor_name: newVendorName,
          },
          content_overrides: { agent: staged.agent.content },
          subject_overrides: { agent: staged.agent.subject },
        })
      );
    }

    if (staged.vendor && mode === "swap") {
      promises.push(
        SendPreviewEmail({
          event_type: "slot_rescheduled",
          recipient_roles: ["vendor"],
          slot_uuid: sourceSlot?.uuid,
          order_uuid: currentOrder.uuid,
          service_uuid: currentService.uuid,
          content_overrides: { vendor: staged.vendor.content },
          subject_overrides: { vendor: staged.vendor.subject },
        })
      );
    }

    await Promise.all(promises);
    return true;
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const isSubmitDisabled =
    isLoading ||
    (mode === "reassign"
      ? !selectedVendorUuid || sourceSlotIsPast
      : !selectedSlotUuid);

  return (
    <>
    <Dialog open={open && !showNotifyPrompt && !showEmailModal} onOpenChange={onClose}>
      <DialogContent className="w-[55vw] max-w-[55vw] font-alexandria">
        <DialogHeader>
          <DialogTitle className={`text-[20px] font-[600] ${userType}-text`}>
            Reassign / Swap Vendor
          </DialogTitle>
        </DialogHeader>

        {/* Mode Toggle */}
        <div className="flex gap-2 mt-1">
          <button
            type="button"
            onClick={() => handleModeChange("reassign")}
            className={`flex items-center gap-1.5 px-4 py-2 text-[13px] border transition-colors rounded-none flex-1 justify-center ${
              mode === "reassign"
                ? `${userType}-bg ${userType}-border text-white`
                : `bg-transparent ${userType}-border ${userType}-text`
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Reassign
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("swap")}
            className={`flex items-center gap-1.5 px-4 py-2 text-[13px] border transition-colors rounded-none flex-1 justify-center ${
              mode === "swap"
                ? `${userType}-bg ${userType}-border text-white`
                : `bg-transparent ${userType}-border ${userType}-text`
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            Swap
          </button>
        </div>

        <div className="flex flex-col gap-4 py-2">
          {/* Service label */}
          <p className="text-[#666666] text-[13px]">
            {mode === "reassign" ? (
              <>
                Select a new vendor for <strong>{currentService?.name}</strong>{" "}
                on Order <strong>#{currentOrder.id}</strong>.
              </>
            ) : (
              <>
                Swap the <strong>{currentService?.name}</strong> slot on Order{" "}
                <strong>#{currentOrder.id}</strong> with another vendor&apos;s
                slot for the same service.
              </>
            )}
          </p>

          {/* ── REASSIGN mode ── */}
          {mode === "reassign" && (
            <div className="flex flex-col gap-1.5">
              {sourceSlotIsPast && (
                <p className="text-[12px] text-red-500 bg-red-50 border border-red-200 px-3 py-2 rounded-sm">
                  This booking slot is in the past. Reassignment is not allowed for past slots.
                </p>
              )}
              <label className="text-[11px] font-[700] text-[#8E8E8E] uppercase tracking-wide">
                New Vendor
              </label>
              {reassignableVendors.length === 0 ? (
                <p className="text-[13px] text-[#8E8E8E] italic">
                  No other vendors available.
                </p>
              ) : (
                <Select
                  disabled={sourceSlotIsPast}
                  value={selectedVendorUuid}
                  onValueChange={setSelectedVendorUuid}
                >
                  <SelectTrigger className="w-full h-[42px] border-[1px] border-[#BBBBBB] bg-[#EEEEEE] disabled:opacity-50 disabled:cursor-not-allowed">
                    <SelectValue placeholder="Select Vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    {reassignableVendors.map((v) => (
                      <SelectItem key={v.uuid} value={v.uuid ?? ""}>
                        {v.first_name} {v.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {/* ── SWAP mode – step 1: pick vendor ── */}
          {mode === "swap" && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-[700] text-[#8E8E8E] uppercase tracking-wide">
                  Vendor to swap with
                </label>
                {swappableVendors.length === 0 ? (
                  <p className="text-[13px] text-[#8E8E8E] italic">
                    No vendors with a matching, non-overlapping slot found.
                  </p>
                ) : (
                  <Select
                    value={selectedVendorUuid}
                    onValueChange={(v) => {
                      setSelectedVendorUuid(v);
                      setSelectedSlotUuid("");
                    }}
                  >
                    <SelectTrigger className="w-full h-[42px] border-[1px] border-[#BBBBBB] bg-[#EEEEEE]">
                      <SelectValue placeholder="Select Vendor" />
                    </SelectTrigger>
                    <SelectContent>
                      {swappableVendors.map((v) => (
                        <SelectItem key={v.uuid} value={v.uuid ?? ""}>
                          {v.first_name} {v.last_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* step 2: pick which of their slots to swap */}
              {selectedVendorUuid && swappableSlots.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-[700] text-[#8E8E8E] uppercase tracking-wide">
                    Slot to swap with
                  </label>
                  <Select
                    value={selectedSlotUuid}
                    onValueChange={setSelectedSlotUuid}
                  >
                    <SelectTrigger className="w-full h-[42px] border-[1px] border-[#BBBBBB] bg-[#EEEEEE]">
                      <SelectValue placeholder="Select Slot" />
                    </SelectTrigger>
                    <SelectContent>
                      {swappableSlots.map((item) => (
                        <SelectItem key={item.slotUuid} value={item.slotUuid}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {selectedVendorUuid && swappableSlots.length === 0 && (
                <p className="text-[13px] text-[#8E8E8E] italic">
                  No eligible slots found for this vendor.
                </p>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
            className={`border-[1px] ${userType}-border ${userType}-text hover-${userType}-bg hover:text-white rounded-none w-[120px]`}
          >
            Cancel
          </Button>
          <Button
            disabled={isSubmitDisabled}
            onClick={handleSubmit}
            className={`${userType}-bg ${userType}-border text-white rounded-none w-[140px] hover:brightness-110`}
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === "reassign" ? (
              "Reassign"
            ) : (
              "Swap Slots"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Step 1: Recipient Selection & Dispatch Prompt */}
    <ActionNotificationPrompt<string>
      open={showNotifyPrompt}
      onOpenChange={(v) => {
        setShowNotifyPrompt(v);
      }}
      title="NOTIFY RECIPIENTS"
      description={
        mode === "reassign"
          ? "Select who should receive an email notification for this reassignment:"
          : "Select who should receive an email notification for this swap:"
      }
      options={
        mode === "reassign"
          ? [
              {
                role: "old_vendor",
                label: `Notify Previous Vendor (${oldVendorName})`,
                sublabel: "Sends slot cancellation notice",
                defaultChecked: true,
              },
              {
                role: "new_vendor",
                label: `Notify Newly Assigned Vendor (${newVendorName})`,
                sublabel: "Sends appointment scheduled notice",
                defaultChecked: true,
              },
              {
                role: "agent",
                label: `Notify Agent (${agentName})`,
                sublabel: "Sends appointment update notice",
                defaultChecked: true,
              },
            ]
          : [
              {
                role: "vendor",
                label: "Notify Assigned Vendors",
                sublabel: "Sends schedule update notice",
                defaultChecked: true,
              },
              {
                role: "agent",
                label: `Notify Agent (${agentName})`,
                sublabel: "Sends schedule update notice",
                defaultChecked: true,
              },
            ]
      }
      onProceed={handlePromptProceed}
      onSkip={() => {
        setShowNotifyPrompt(false);
        onClose();
      }}
    />

    {/* Step 2: Runtime Email Editor Modal */}
    {showEmailModal && (
      <RuntimeEmailEditorModal
        open={showEmailModal}
        onClose={() => {
          if (refreshOrders) refreshOrders();
          setShowEmailModal(false);
          onClose();
        }}
        eventType="slot_rescheduled"
        eventLabel="Vendor Reassignment"
        queueRoles={targetEmailRoles as any}
        orderUuid={currentOrder.uuid}
        serviceUuid={currentService.uuid}
        slotUuid={sourceSlot?.uuid}
        vendorUuid={selectedVendorUuid}
        extraData={{
          old_vendor_uuid: oldVendor?.uuid,
          new_vendor_uuid: targetVendor?.uuid,
          old_vendor_name: oldVendorName,
          new_vendor_name: newVendorName,
          service_name: currentService.name,
        }}
        recipientEmails={{
          old_vendor: oldVendor?.email,
          new_vendor: targetVendor?.email,
          agent: currentOrder.agent?.email || (currentOrder as any)?.user?.email,
        }}
        recipientNames={{
          old_vendor: oldVendorName,
          new_vendor: newVendorName,
          agent: agentName,
        }}
        onCustomSend={handleCustomSend}
        onComplete={() => {
          if (refreshOrders) refreshOrders();
          onClose();
        }}
      />
    )}
  </>
  );
}

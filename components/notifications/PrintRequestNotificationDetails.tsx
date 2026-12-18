"use client";
import React from "react";
import Link from "next/link";
import { Printer, ExternalLink } from "lucide-react";
import { NotificationData } from "@/lib/types";

interface Props {
  data: NotificationData;
  userType: string;
}

export default function PrintRequestNotificationDetails({ data, userType }: Props) {
  const meta = data.meta_data || {};
  const sheetName = meta.sheet_name || meta.sheet_type || "Feature Sheet";
  const copies = meta.copies;
  const printStatus = meta.print_status || meta.status;
  const notes = meta.notes;

  return (
    <div className="bg-white p-3 border rounded-md space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-[#8E8E8E] uppercase font-[700] flex items-center gap-1.5">
          <Printer className="w-3.5 h-3.5" />
          Print Request Details
        </span>
        {printStatus && (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
            {printStatus}
          </span>
        )}
      </div>

      <div className="space-y-1.5 text-[14px]">
        <div className="flex justify-between gap-2">
          <span className="text-[#666666]">Sheet:</span>
          <span className={`${userType}-text font-semibold text-right`}>
            {sheetName}
          </span>
        </div>

        {copies != null && (
          <div className="flex justify-between gap-2">
            <span className="text-[#666666]">Copies:</span>
            <span className="font-bold text-[#333333]">{copies} copies</span>
          </div>
        )}

        {meta.with_bleed != null && (
          <div className="flex justify-between gap-2">
            <span className="text-[#666666]">Bleed:</span>
            <span className="text-[#333333]">
              {meta.with_bleed ? "With Bleed" : "Standard (No Bleed)"}
            </span>
          </div>
        )}

        {meta.amount != null && Number(meta.amount) > 0 && (
          <div className="flex justify-between gap-2">
            <span className="text-[#666666]">Print Amount:</span>
            <span className="font-semibold text-[#333333]">
              ${Number(meta.amount).toFixed(2)}
            </span>
          </div>
        )}

        {notes && (
          <div className="pt-1.5 border-t">
            <span className="text-[12px] text-[#8E8E8E] uppercase font-[700] block mb-0.5">
              Notes
            </span>
            <p className="text-[13px] text-[#666666]">{notes}</p>
          </div>
        )}
      </div>

      <div className="pt-2 border-t">
        <Link
          href="/dashboard/print-requests"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4290E9] hover:underline"
        >
          <span>Open Print Requests</span>
          <ExternalLink className="w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}

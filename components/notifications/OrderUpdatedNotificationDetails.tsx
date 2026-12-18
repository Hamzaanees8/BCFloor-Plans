"use client";
import React from "react";
import { NotificationData } from "@/lib/types";

interface Props {
  data: NotificationData;
  userType: string;
}

const ACTION_STYLES: Record<string, { label: string; badge: string }> = {
  added: {
    label: "+ Added",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  removed: {
    label: "- Removed",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  modified: {
    label: "~ Updated",
    badge: "bg-blue-100 text-blue-800 border-blue-200",
  },
};

export default function OrderUpdatedNotificationDetails({ data, userType }: Props) {
  const changeItems = Array.isArray(data.meta_data?.change_items)
    ? data.meta_data!.change_items
    : [];
  const hasAmountDiff = Boolean(data.diff_data?.amount);
  const summaryText = Array.isArray(data.meta_data?.changes_summary)
    ? data.meta_data!.changes_summary.join(" · ")
    : data.Subject;

  if (changeItems.length === 0 && !hasAmountDiff && !summaryText) {
    return null;
  }

  return (
    <div className="space-y-3">
      {changeItems.length > 0 ? (
        <div className="bg-white p-3 border rounded-md space-y-2.5">
          <div className="text-[12px] text-[#8E8E8E] uppercase font-[700]">
            What Changed ({changeItems.length})
          </div>
          <div className="space-y-2">
            {changeItems.map((item, idx) => {
              const style = ACTION_STYLES[item.action] || ACTION_STYLES.modified;
              return (
                <div
                  key={`${item.category}-${item.label}-${idx}`}
                  className="pb-2 border-b last:border-b-0 last:pb-0 text-[14px]"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-medium text-[#333333]">
                      {item.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${style.badge}`}
                    >
                      {style.label}
                    </span>
                  </div>
                  {item.detail && (
                    <div className="text-[13px] text-[#666666] mt-0.5">
                      {item.detail}
                    </div>
                  )}
                  {(item.before || item.after) && (
                    <div className="flex items-center gap-1.5 text-[13px] mt-0.5 flex-wrap">
                      {item.before && (
                        <span className="text-[#8E8E8E] line-through">
                          {item.before}
                        </span>
                      )}
                      {item.before && item.after && <span>→</span>}
                      {item.after && (
                        <span className={`${userType}-text font-medium`}>
                          {item.after}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {hasAmountDiff && data.diff_data?.amount && (
            <div className="bg-white p-3 border rounded-md">
              <div className="text-[12px] text-[#8E8E8E] uppercase font-[700] mb-1">
                Amount Changed
              </div>
              <div className="flex items-center gap-2 text-[15px]">
                <span className="text-[#666666] line-through">
                  ${Number(data.diff_data.amount.before).toFixed(2)}
                </span>
                <span>→</span>
                <span className={`${userType}-text font-medium`}>
                  ${Number(data.diff_data.amount.after).toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {summaryText && (
            <div className="bg-white p-3 border rounded-md">
              <div className="text-[10px] text-[#8E8E8E] uppercase font-[700] mb-1">
                What Changed
              </div>
              <p className="text-[14px] text-[#666666]">{summaryText}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

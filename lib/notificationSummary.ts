import { NotificationData } from "@/lib/types";

export function formatNotificationSummary(
  notification: NotificationData | null | undefined,
  actorOverride?: string
): string {
  if (!notification) return "-";
  const meta = notification.meta_data;

  if (meta?.summary) {
    return meta.summary;
  }

  if (notification.source === "PrintRequest" && meta?.copies != null) {
    return `${meta.copies} copies · ${meta.sheet_name || "Feature Sheet"}`;
  }

  if (meta?.payment_summary) {
    const ps = meta.payment_summary;
    const rem = Number(ps.remaining_balance ?? 0);
    const paid = Number(ps.paid_this_transaction || 0).toFixed(2);
    const currency = ps.currency || meta.currency || "CAD";
    const payer =
      meta.agent_name ||
      meta.vendor_name ||
      actorOverride ||
      notification.created_by_name ||
      "Agent";
    const scope = (meta.payment_scope || meta.service_name || "Full Order").replace(
      /^Service:\s*/i,
      ""
    );
    const balancePart =
      rem <= 0.009 ? "Paid in Full" : `$${rem.toFixed(2)} ${currency} left to be paid`;
    return `${payer} paid $${paid} ${currency} for ${scope} — ${balancePart}`;
  }

  const actor = actorOverride || notification.created_by_name || "Someone";

  if (Array.isArray(meta?.change_items) && meta.change_items.length > 0) {
    const parts = meta.change_items.map((item) => {
      if (item.before && item.after) {
        return item.category === "amount"
          ? `order total ${item.before} to ${item.after}`
          : `${item.label} from ${item.before} to ${item.after}`;
      }
      if (item.detail) {
        return `${
          item.action === "added"
            ? "added"
            : item.action === "removed"
              ? "removed"
              : "updated"
        } ${item.label} (${item.detail})`;
      }
      return `${
        item.action === "added"
          ? "added"
          : item.action === "removed"
            ? "removed"
            : "updated"
      } ${item.label}`;
    });
    return `${actor} updated ${parts.join(", ")}`;
  }

  if (Array.isArray(meta?.changes_summary) && meta.changes_summary.length > 0) {
    return meta.changes_summary.join(", ");
  }

  if (notification.diff_data?.amount) {
    return `${actor} updated order total from $${notification.diff_data.amount.before} to $${notification.diff_data.amount.after}`;
  }

  const rawText = notification.description || notification.Subject || "-";
  const creatorName = actorOverride || notification.created_by_name?.trim();
  if (creatorName && rawText !== "-") {
    const emailCandidates = [
      notification.meta_data?.created_by,
      notification.meta_data?.updated_by,
    ].filter((v): v is string => typeof v === "string" && v.includes("@"));

    let cleaned = rawText;
    for (const email of emailCandidates) {
      cleaned = cleaned.split(email).join(creatorName);
    }
    // Also replace any inline email address if creatorName is known
    cleaned = cleaned.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, creatorName);
    return cleaned;
  }

  return rawText;
}

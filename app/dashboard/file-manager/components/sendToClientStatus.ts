export interface MediaDeliveryRecord {
  sent_at: string;
  sent_by_name?: string;
  sent_by_role?: string;
  sent_by_id?: string | number | null;
  service_id?: number | string | null;
  service_name?: string | null;
  media_count?: number;
  email_dispatched?: boolean;
  custom_message?: string | null;
}

export type ServiceSendState = "not_sent" | "sent" | "new_media";

export interface ServiceDeliveryStatus {
  state: ServiceSendState;
  sendCount: number;
  lastSentAt: string | null;
  lastDelivery: MediaDeliveryRecord | null;
  history: MediaDeliveryRecord[];
  newMediaCount: number;
  isCompleted: boolean;
}

function parseMeta(meta: unknown): Record<string, any> {
  if (!meta) return {};
  if (typeof meta === "string") {
    try {
      const parsed = JSON.parse(meta);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof meta === "object" ? (meta as Record<string, any>) : {};
}

export function formatDeliveryDate(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getServiceDeliveryStatus({
  orderData,
  currentService,
  currentBookedService,
  filesData,
}: {
  orderData?: any;
  currentService?: any;
  currentBookedService?: any;
  filesData?: any;
}): ServiceDeliveryStatus {
  const serviceId =
    currentService?.id ??
    currentBookedService?.service_id ??
    currentBookedService?.service?.id;
  const serviceUuid =
    currentService?.uuid ??
    currentBookedService?.service?.uuid ??
    currentBookedService?.service_uuid;
  const serviceName =
    currentService?.name ?? currentBookedService?.service?.name;

  const isCompleted = Boolean(currentBookedService?.is_completed);

  const meta = parseMeta(orderData?.meta);
  const rawHistory: MediaDeliveryRecord[] = Array.isArray(
    meta.media_delivery_history,
  )
    ? meta.media_delivery_history
    : [];

  const matchingHistory = rawHistory
    .filter((entry) => {
      if (!entry) return false;
      if (
        entry.service_id != null &&
        serviceId != null &&
        String(entry.service_id) === String(serviceId)
      ) {
        return true;
      }
      if (
        entry.service_id == null &&
        entry.service_name &&
        serviceName &&
        entry.service_name.toLowerCase() === String(serviceName).toLowerCase()
      ) {
        return true;
      }
      if (entry.service_id == null && entry.service_name === "Media Package") {
        return true;
      }
      return false;
    })
    .sort((a, b) => {
      const timeA = Date.parse(a.sent_at || "") || 0;
      const timeB = Date.parse(b.sent_at || "") || 0;
      return timeB - timeA;
    });

  const sendCount = matchingHistory.length;
  const lastDelivery = matchingHistory[0] ?? null;
  const lastSentAt = lastDelivery?.sent_at ?? null;

  if (sendCount === 0) {
    return {
      state: "not_sent",
      sendCount: 0,
      lastSentAt: null,
      lastDelivery: null,
      history: [],
      newMediaCount: 0,
      isCompleted,
    };
  }

  // Detect new media added (or newly approved) after the most recent send
  const lastSentMs = lastSentAt ? Date.parse(lastSentAt) : 0;
  const files: any[] = Array.isArray(filesData?.files) ? filesData.files : [];
  const rawLinks: any[] =
    filesData?.links || filesData?.tours?.links || [];

  const relevantFiles = files.filter((f) => {
    if (!f || f.is_deleted || f.is_hidden) return false;
    if (!serviceUuid && !serviceId) return true;
    return (
      (serviceUuid &&
        (f.service?.uuid === serviceUuid || f.service_uuid === serviceUuid)) ||
      (serviceId != null &&
        (String(f.service_id) === String(serviceId) ||
          String(f.service?.id) === String(serviceId)))
    );
  });

  const relevantLinks = rawLinks.filter((l) => {
    if (!l) return false;
    if (serviceId == null) return true;
    return String(l.service_id) === String(serviceId);
  });

  const isAfterLastSend = (item: any) => {
    if (!lastSentMs) return false;
    const createdMs = Date.parse(item?.created_at || "") || 0;
    // 2s grace window so the send request itself never false-positives
    return createdMs > lastSentMs + 2000;
  };

  const newlyAddedCount =
    relevantFiles.filter(isAfterLastSend).length +
    relevantLinks.filter(isAfterLastSend).length;

  const currentApprovedCount =
    relevantFiles.filter((f) => f.is_admin_approved).length +
    relevantLinks.filter((l) => l.is_admin_approved).length;
  const lastSentMediaCount = Number(lastDelivery?.media_count ?? 0);
  const approvedDelta = Math.max(0, currentApprovedCount - lastSentMediaCount);

  const newMediaCount = Math.max(newlyAddedCount, approvedDelta);

  const state: ServiceSendState =
    newMediaCount > 0 || !isCompleted ? "new_media" : "sent";

  return {
    state,
    sendCount,
    lastSentAt,
    lastDelivery,
    history: matchingHistory,
    newMediaCount,
    isCompleted,
  };
}

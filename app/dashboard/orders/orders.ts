import { ListingsPayload } from "../listings/listing";
import { DateTime } from "luxon";

export interface OrderPayload {
  agent_id: string;
  property_id: string;
  booking_property?: ListingsPayload & { suite?: string; postal_code?: string | null };
  amount: number;
  order_status: "Processing" | "Completed" | "Cancelled" | string;
  payment_status: "UNPAID" | "PAID" | string;
  split_invoice: number;
  co_agents: {
    agent_id?: number | string;
    agent_uuid?: string;
    name: string;
    email: string;
    primary_phone?: string;
    split?: string | number;
    percentage?: number;
  }[];
  notes: AgentNote[];
  services: OrderServiceItem[];
  discounts: {
    discount_id: string;
    type: "code" | "quantity" | "manual" | string;
    value: number;
    service_id?: string;
  }[];
  slots: {
    service_id: string;
    vendor_id: string;
    show_all_vendors?: number;
    schedule_override?: number;
    recommend_time?: number;
    travel?: string | null;
    buffer_minutes?: number | null;
    start_time: string;
    end_time: string;
    est_time: number | null;
    distance?: number | null;
    km_price?: number | null;
    date: string;
  }[];
  is_add_service?: number;
  notify_agent?: number | boolean;
  notify_vendor?: number | boolean;
  notify_admin?: number | boolean;
  agent_discount?: Record<string, any> | null;
  floorplan_areas?: string[];
  floorplan_notes?: string;
}
export interface EditOrderPayload {
  order_status?: "Processing" | "Completed" | "Cancelled" | string;
  payment_status?: "UNPAID" | "PAID" | string;
  lock_materials?: boolean,
  release_media_before_payment?: boolean,
  property_website?: string,
  mls_property?: string,
  vendor_uuid?: string,
  notes?: AgentNote[],
  _method?: string,
  suppress_email?: boolean,
  floorplan_areas?: string[],
  floorplan_notes?: string,
}
export interface OrderServiceItem {
  uuid?: string; // Order service UUID (for updates)
  service_id: string;
  option_id?: string;
  amount: number;
  custom?: string;
  vendor_id?: string;
  feature_sheet_id?: number;
  feature_sheet_uuid?: string;
  media_access?: boolean | null;
  add_ons?: { uuid?: string; title: string; amount: number }[];
}
export type AgentNote = {
  note: string;
  name: string;
  date: string;
  internal?: string;
};
export interface FetchErrors {
  status?: boolean;
  message?: string;
  errors?: string[];
}
export interface PaymentCard {
  type: "visa" | "mastercard" | "amex";
  last_four: string;
  cardholder_name: string;
  is_primary?: boolean;
  expiry_date: string;
  cvv: string;
}
export interface ResetPassword {
  password: string;
  password_confirmation: string;
  current_password: string;
}
function payloadToFormData(payload: OrderPayload): FormData {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (value instanceof File) {
      formData.append(key, value);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (
          key === "co_agents" ||
          key === "services" ||
          key === "discounts" ||
          key === "notes" ||
          key === "slots" ||
          key === "floorplan_areas"
        ) {
          if (typeof item === "object" && item !== null) {
            Object.entries(item).forEach(([subKey, subVal]) => {
              if (subVal !== undefined && subVal !== null) {
                if (subKey === "vendor_id" && (subVal === "" || subVal === "all" || subVal === "none")) {
                  return;
                }
                const valStr = typeof subVal === "boolean" ? (subVal ? "1" : "0") : String(subVal);
                formData.append(`${key}[${index}][${subKey}]`, valStr);
              }
            });
          } else {
            const valStr = typeof item === "boolean" ? (item ? "1" : "0") : String(item);
            formData.append(`${key}[${index}]`, valStr);
          }
        } else {
          // ✅ Handles notes and any other string array like notes[0], notes[1]
          const valStr = typeof item === "boolean" ? (item ? "1" : "0") : String(item);
          formData.append(`${key}[${index}]`, valStr);
        }
      });
    } else if (typeof value === "object") {
      Object.entries(value).forEach(([subKey, subVal]) => {
        if (subVal !== undefined && subVal !== null) {
          const valStr = typeof subVal === "boolean" ? (subVal ? "1" : "0") : String(subVal);
          formData.append(`${key}[${subKey}]`, valStr);
        }
      });
    } else {
      const valStr = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
      formData.append(key, valStr);
    }
  });

  return formData;
}
function EditOrderPayloadToFormData(payload: EditOrderPayload): FormData {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (value instanceof File) {
      formData.append(key, value);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (
          key === "co_agents" ||
          key === "services" ||
          key === "discounts" ||
          key === "notes" ||
          key === "slots"
        ) {
          Object.entries(item).forEach(([subKey, subVal]) => {
            if (subVal !== undefined && subVal !== null) {
              const valStr = typeof subVal === "boolean" ? (subVal ? "1" : "0") : String(subVal);
              formData.append(`${key}[${index}][${subKey}]`, valStr);
            }
          });
        } else {
          // ✅ Handles notes and any other string array like notes[0], notes[1]
          const valStr = typeof item === "boolean" ? (item ? "1" : "0") : String(item);
          formData.append(`${key}[${index}]`, valStr);
        }
      });
    } else if (typeof value === "object") {
      Object.entries(value).forEach(([subKey, subVal]) => {
        if (subVal !== undefined && subVal !== null) {
          const valStr = typeof subVal === "boolean" ? (subVal ? "1" : "0") : String(subVal);
          formData.append(`${key}[${subKey}]`, valStr);
        }
      });
    } else {
      const valStr = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
      formData.append(key, valStr);
    }
  });

  return formData;
}

export async function Create(payload: OrderPayload, token: string, orgSlug?: string | null) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const formData = payloadToFormData(payload);

  if (orgSlug) {
    formData.append('org_slug', orgSlug);
  }

  const response = await fetch(`${API_URL}/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    body: formData,
  });

  const contentType = response.headers.get("content-type") || "";
  let data: any = {};
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    if (!response.ok) {
      throw new Error(text || `Request failed (${response.status})`);
    }
  }

  if (!response.ok) {
    let errorMsg = "Request failed";
    if (data.message) {
      if (typeof data.message === "object") {
        errorMsg = Object.values(data.message).flat().join(", ");
      } else {
        errorMsg = data.message;
      }
    } else if (data.errors && typeof data.errors === "object") {
      errorMsg = Object.values(data.errors).flat().join(", ");
    }
    const error = new Error(errorMsg);
    (error as FetchErrors).errors = data.errors || (typeof data.message === "object" ? data.message : undefined);
    throw error;
  }

  return data;
}

export interface RescheduledServiceDetail {
  service_uuid: string;
  service_name: string;
  service_amount: number;
  fee_cents: number;
  old_date?: string | null;
  old_start_time?: string | null;
  new_date?: string | null;
  new_start_time?: string | null;
}

export class RescheduleFeeConfirmationError extends Error {
  rescheduleFeeCents: number;
  feePercentage?: number;
  thresholdHours?: number;
  rescheduledServices: RescheduledServiceDetail[];

  constructor(
    feeCents: number,
    message?: string,
    options?: {
      feePercentage?: number;
      thresholdHours?: number;
      rescheduledServices?: RescheduledServiceDetail[];
    },
  ) {
    super(
      message ||
        "Confirm the late rescheduling fee before changing the appointment.",
    );
    this.name = "RescheduleFeeConfirmationError";
    this.rescheduleFeeCents = feeCents;
    this.feePercentage = options?.feePercentage;
    this.thresholdHours = options?.thresholdHours;
    this.rescheduledServices = options?.rescheduledServices ?? [];
  }
}

export async function Edit(
  orderId: string,
  payload: OrderPayload,
  token: string,
  acceptedRescheduleFeeCents?: number,
  waiveRescheduleFee?: boolean,
): Promise<any> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const formData = payloadToFormData(payload);
  if (acceptedRescheduleFeeCents !== undefined) {
    formData.set("accepted_reschedule_fee_cents", String(acceptedRescheduleFeeCents));
  }
  if (waiveRescheduleFee) {
    formData.set("waive_reschedule_fee", "1");
  }

  const response = await fetch(`${API_URL}/orders/${orderId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    body: formData,
  });

  const contentType = response.headers.get("content-type") || "";
  let data: any = {};
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    if (!response.ok) {
      throw new Error(text || data.message || `Request failed (${response.status})`);
    }
  }

  if (!response.ok) {
    if (response.status === 409 && Number.isInteger(data.reschedule_fee_cents)) {
      throw new RescheduleFeeConfirmationError(
        data.reschedule_fee_cents,
        data.message,
        {
          feePercentage:
            typeof data.reschedule_fee_percentage === "number"
              ? data.reschedule_fee_percentage
              : undefined,
          thresholdHours:
            typeof data.reschedule_threshold_hours === "number"
              ? data.reschedule_threshold_hours
              : undefined,
          rescheduledServices: Array.isArray(data.rescheduled_services)
            ? data.rescheduled_services
            : [],
        },
      );
    }
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}
export async function EditOrderStatus(
  orderId: string,
  payload: EditOrderPayload,
  token: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const formData = EditOrderPayloadToFormData(payload);

  const response = await fetch(`${API_URL}/orders/${orderId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    body: formData,
  });

  const contentType = response.headers.get("content-type") || "";
  let data: any = {};
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    if (!response.ok) {
      throw new Error(text || data.message || `Request failed (${response.status})`);
    }
  }

  if (!response.ok) {
    let errorMsg = "Request failed";
    if (data.errors) {
      errorMsg = Object.values(data.errors).flat().join(", ");
    } else if (data.message) {
      if (typeof data.message === "object") {
        errorMsg = Object.values(data.message).flat().join(", ");
      } else {
        errorMsg = String(data.message);
      }
    }
    const error = new Error(errorMsg);
    (error as FetchErrors).errors = data.errors || data.message;
    throw error;
  }

  return data;
}

export async function UpdateSlotTime(
  payload: {
    order_uuid: string;
    order_service_id: string;
    service_uuid: string;
    slot_uuid: string;
    vendor_uuid: string;
    date: string;
    start_time: string;
    end_time: string;
    suppress_email?: boolean;
    accepted_reschedule_fee_cents?: number;
    waive_reschedule_fee?: boolean;
  },
  token: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const endpoint = API_URL ? `${API_URL}/orders/update-slot-time` : "/api/orders/update-slot-time";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  const contentType = response.headers.get("content-type") || "";
  let data: any = {};
  if (contentType.includes("application/json")) {
    data = await response.json();
  }

  if (!response.ok) {
    if (response.status === 409 && Number.isInteger(data.reschedule_fee_cents)) {
      throw new RescheduleFeeConfirmationError(
        data.reschedule_fee_cents,
        data.message,
        {
          feePercentage:
            typeof data.reschedule_fee_percentage === "number"
              ? data.reschedule_fee_percentage
              : undefined,
          thresholdHours:
            typeof data.reschedule_threshold_hours === "number"
              ? data.reschedule_threshold_hours
              : undefined,
          rescheduledServices: Array.isArray(data.rescheduled_services)
            ? data.rescheduled_services
            : [],
        },
      );
    }
    const errorMsg = data.message || "Failed to update slot time";
    throw new Error(errorMsg);
  }

  return data;
}

export async function UpdateOrderService(
  orderUuid: string,
  services: OrderServiceItem[],
  token: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const formData = new FormData();
  formData.append('_method', 'PUT');
  formData.append('suppress_email', '1');

  const hasNewService = services.some(service => !service.uuid);
  if (hasNewService) {
    formData.append('is_add_service', '1');
  }

  services.forEach((service, index) => {
    formData.append(`services[${index}][service_id]`, service.service_id);
    if (service.option_id) {
      formData.append(`services[${index}][option_id]`, service.option_id);
    }
    formData.append(`services[${index}][amount]`, String(service.amount));
    if (service.uuid) {
      formData.append(`services[${index}][uuid]`, service.uuid);
    }
    if (service.custom) {
      formData.append(`services[${index}][custom]`, service.custom);
    }
    if (service.feature_sheet_id !== undefined && service.feature_sheet_id !== null) {
      formData.append(`services[${index}][feature_sheet_id]`, String(service.feature_sheet_id));
    }
    if (service.feature_sheet_uuid) {
      formData.append(`services[${index}][feature_sheet_uuid]`, service.feature_sheet_uuid);
    }
  });

  const response = await fetch(`${API_URL}/orders/${orderUuid}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.message || 'Failed to update service');
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function Get(token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const response = await fetch(`${API_URL}/orders`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
      },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      let errorMessage = `Request failed with status ${response.status}`;
      try {
        const errorJson = JSON.parse(errorText);
        if (errorJson.message) errorMessage = errorJson.message;
      } catch {}
      throw new Error(errorMessage);
    }

    const OrderData = await response.json();
    return OrderData;
  } catch (error) {
    console.error("Failed to fetch Order data:", error);
    throw error;
  }
}

export async function GetUser(token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const response = await fetch(`${API_URL}/profile`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    const UserData = await response.json();

    if (!response.ok) {
      throw new Error(
        UserData.message || `Request failed with status ${response.status}`
      );
    }

    return UserData;
  } catch (error) {
    console.error("Failed to fetch User data:", error);
    throw error;
  }
}

export interface UpdateSubAccountPayload {
  status?: boolean;
}

export async function GetOne(token: string, orderId: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const response = await fetch(`${API_URL}/orders/${orderId}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }

    const adminData = await response.json();
    return adminData;
  } catch (error) {
    console.error("Failed to fetch Order data:", error);
    throw error;
  }
}
export async function Delete(orderId: string, token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/${orderId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ _method: "DELETE" }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to delete order");
  }

  return data;
}

export async function GetRole(token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const response = await fetch(`${API_URL}/roles`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }

    const rolesData = await response.json();

    return rolesData;
  } catch (error) {
    console.error("Failed to fetch role data:", error);
    throw error;
  }
}
export async function ResetPasswordSubAccount(
  payload: ResetPassword,
  orderId: string,
  token: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/${orderId}/password`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update password");
  }

  return data;
}
export async function GetVendors(
  token: string,
  orgSlug?: string | null,
  includeGoogleEvents: boolean = false,
  startDate?: string,
  endDate?: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const params = new URLSearchParams();
    if (orgSlug) params.append("slug", orgSlug);
    if (includeGoogleEvents) params.append("include_google_events", "true");
    if (startDate) params.append("start_date", startDate);
    if (endDate) params.append("end_date", endDate);

    const queryStr = params.toString();
    const url = `${API_URL}/vendors${queryStr ? `?${queryStr}` : ""}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    const OrderData = await response.json();

    if (!response.ok) {
      throw new Error(
        OrderData.message || `Request failed with status ${response.status}`
      );
    }

    return OrderData;
  } catch (error) {
    console.error("Failed to fetch vendor data:", error);
    throw error;
  }
}

export async function GetOneOrder(token: string, uuid: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const response = await fetch(`${API_URL}/orders/${uuid}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }

    const adminData = await response.json();
    return adminData;
  } catch (error) {
    console.error("Failed to fetch Order data:", error);
    throw error;
  }
}
export async function GetServices(token: string, orgSlug?: string | null) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  try {
    const url = orgSlug ? `${API_URL}/services/${encodeURIComponent(orgSlug)}` : `${API_URL}/services`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }

    const adminData = await response.json();
    return adminData;
  } catch (error) {
    console.error("Failed to fetch admin data:", error);
    throw error;
  }
}
export async function CreateListings(payload: ListingsPayload, token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/add/properties`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}
export async function EditListings(
  uuid: string,
  payload: ListingsPayload,
  token: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const updatedPayload = {
    ...payload,
    _method: "PUT",
  };

  const response = await fetch(`${API_URL}/orders/edit/properties/${uuid}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(updatedPayload),
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}




export interface TwilightResponse {
  address: string;
  coordinates: { latitude: number; longitude: number };
  date: string;
  sunrise: string;
  sunset: string;
  civil_twilight_begin: string;
  civil_twilight_end: string;
  nautical_twilight_begin: string;
  nautical_twilight_end: string;
  window_start?: string;
  window_end?: string;
  formatted_window?: string;
  formatted_sunset?: string;
}

const twilightWindowCache = new Map<string, TwilightResponse | null>();
const twilightWindowInflight = new Map<string, Promise<TwilightResponse | null>>();

export async function fetchBackendTwilightWindow(
  date: string,
  propertyId?: string,
  address?: string,
  latitude?: number | null,
  longitude?: number | null,
  timezone?: string | null
): Promise<TwilightResponse | null> {
  const cacheKey = [
    date || '',
    propertyId || '',
    (address || '').trim().toLowerCase(),
    typeof latitude === 'number' && Number.isFinite(latitude) ? latitude.toFixed(5) : '',
    typeof longitude === 'number' && Number.isFinite(longitude) ? longitude.toFixed(5) : '',
    timezone || '',
  ].join('|');

  if (twilightWindowCache.has(cacheKey)) {
    return twilightWindowCache.get(cacheKey) ?? null;
  }

  const existingInflight = twilightWindowInflight.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const requestPromise = (async (): Promise<TwilightResponse | null> => {
    try {
      const params = new URLSearchParams();
      if (date) params.append('date', date);
      if (propertyId) params.append('property_id', propertyId);
      if (address) params.append('address', address);
      if (typeof latitude === 'number' && Number.isFinite(latitude)) {
        params.append('latitude', String(latitude));
      }
      if (typeof longitude === 'number' && Number.isFinite(longitude)) {
        params.append('longitude', String(longitude));
      }
      if (timezone) {
        params.append('timezone', timezone);
      }

      const res = await fetch(`${API_URL}/twilight-window?${params.toString()}`);
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      if (!json) return null;
      if (!json.success || !json.data) return null;

      const data = json.data;
      const dateStr = data.date || date;
      const sunsetISO = `${dateStr}T${data.sunset}:00`;

      const result: TwilightResponse = {
        address: address || '',
        coordinates: {
          latitude: typeof data.latitude === 'number' ? data.latitude : (latitude ?? 49.2827),
          longitude: typeof data.longitude === 'number' ? data.longitude : (longitude ?? -123.1207),
        },
        date: dateStr,
        sunrise: `${dateStr}T06:00:00`,
        sunset: sunsetISO,
        civil_twilight_begin: `${dateStr}T${data.window_start}:00`,
        civil_twilight_end: `${dateStr}T${data.window_end}:00`,
        nautical_twilight_begin: `${dateStr}T${data.window_start}:00`,
        nautical_twilight_end: `${dateStr}T${data.window_end}:00`,
        window_start: data.window_start,
        window_end: data.window_end,
        formatted_window: data.formatted_window,
        formatted_sunset: data.formatted_sunset,
      };
      twilightWindowCache.set(cacheKey, result);
      return result;
    } catch (err) {
      console.error('Failed to fetch backend twilight window:', err);
      return null;
    } finally {
      twilightWindowInflight.delete(cacheKey);
    }
  })();

  twilightWindowInflight.set(cacheKey, requestPromise);
  return requestPromise;
}

export async function fetchTwilightTime(address: string, date: string): Promise<TwilightResponse | null> {
  try {
    const coords = await getCachedGeocode(address);
    if (!coords) throw new Error(`No geocode results found for address: ${address}`);

    const { lat, lng } = coords;

    const twilightRes = await fetch(
      `https://api.sunrise-sunset.org/json?lat=${lat}&lng=${lng}&date=${date}&formatted=0`
    );

    const twilightData = await twilightRes.json();

    if (twilightData.status !== "OK") throw new Error("Failed to fetch twilight data");

    const result = twilightData.results;

    return {
      address,
      coordinates: { latitude: lat, longitude: lng },
      date,
      sunrise: result.sunrise,
      sunset: result.sunset,
      civil_twilight_begin: result.civil_twilight_begin,
      civil_twilight_end: result.civil_twilight_end,
      nautical_twilight_begin: result.nautical_twilight_begin,
      nautical_twilight_end: result.nautical_twilight_end,
    };
  } catch (error) {
    console.error("Error fetching twilight data:", error);
    return null;
  }
}

export function formatTwilightTime(utcTime: string, timeZone: string): string {
  if (!utcTime) return "—";
  try {
    // Ensure the time string is treated as UTC if it doesn't specify an offset
    // The API returns "YYYY-MM-DDTHH:mm:ss+00:00" which is already ISO specific
    const date = new Date(utcTime);

    // Use Intl.DateTimeFormat for robust timezone handling
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch (error) {
    console.error("Error formatting twilight time:", error);
    return "Invalid time";
  }
}


export interface Coordinate {
  lat: number;
  lng: number;
}

export interface PropertyLocation {
  lat: number;
  lng: number;
  timeZoneId: string;
  timeZoneName: string;
}

export const geocodeCache = new Map<string, Coordinate>();
const geocodeInflight = new Map<string, Promise<Coordinate | null>>();

async function fetchRestGeocode(address: string): Promise<Coordinate | null> {
  const API_KEY = process.env.NEXT_PUBLIC_PLACES_API_KEY;
  if (!API_KEY || !address) return null;

  const geocodeUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
    address
  )}&key=${API_KEY}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const geoRes = await fetch(geocodeUrl, { signal: controller.signal });
    const geoData = await geoRes.json();
    if (geoData.status === 'OK' && geoData.results?.length) {
      const loc = geoData.results[0].geometry.location;
      const coords = { lat: loc.lat, lng: loc.lng };
      geocodeCache.set(address, coords);
      return coords;
    }
  } catch (e) {
    console.error('Geocoding fetch failed:', e);
  } finally {
    clearTimeout(timer);
  }
  return null;
}

export async function getCachedGeocode(address: string): Promise<Coordinate | null> {
  if (!address) return null;
  if (geocodeCache.has(address)) {
    return geocodeCache.get(address) || null;
  }

  const existingInflight = geocodeInflight.get(address);
  if (existingInflight) {
    return existingInflight;
  }

  const requestPromise = (async (): Promise<Coordinate | null> => {
    if (typeof window !== 'undefined' && typeof window.google?.maps?.Geocoder === 'function') {
      const jsCoords = await new Promise<Coordinate | null>((resolve) => {
        let settled = false;
        const finish = (coords: Coordinate | null) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(coords);
        };
        const timer = setTimeout(() => {
          console.error('Geocoding timed out');
          finish(null);
        }, 8000);

        try {
          const geocoder = new window.google.maps.Geocoder();
          const maybePromise = geocoder.geocode({ address }, (results, status) => {
            if (status === 'OK' && results && results[0]) {
              const loc = results[0].geometry.location;
              const coords = { lat: loc.lat(), lng: loc.lng() };
              geocodeCache.set(address, coords);
              finish(coords);
            } else {
              console.error('Geocoding failed:', status);
              finish(null);
            }
          }) as unknown as Promise<google.maps.GeocoderResponse> | undefined;

          if (maybePromise && typeof (maybePromise as any).catch === 'function') {
            (maybePromise as any).catch((err: unknown) => {
              console.error('Geocoding promise rejected:', err);
              finish(null);
            });
          }
        } catch (e) {
          console.error('Geocoder threw:', e);
          finish(null);
        }
      });

      if (jsCoords) return jsCoords;
    }

    return fetchRestGeocode(address);
  })().finally(() => {
    geocodeInflight.delete(address);
  });

  geocodeInflight.set(address, requestPromise);
  return requestPromise;
}

export async function getPropertyTimezone(
  address: string,
  knownCoords?: Coordinate | null
): Promise<PropertyLocation | null> {
  try {
    const coords =
      knownCoords && Number.isFinite(knownCoords.lat) && Number.isFinite(knownCoords.lng)
        ? knownCoords
        : await getCachedGeocode(address);
    if (!coords) return null;

    const API_KEY = process.env.NEXT_PUBLIC_PLACES_API_KEY;
    if (!API_KEY) throw new Error('Google Maps API key is missing');

    const timestamp = Math.floor(Date.now() / 1000);
    const timezoneUrl = `https://maps.googleapis.com/maps/api/timezone/json?location=${coords.lat},${coords.lng}&timestamp=${timestamp}&key=${API_KEY}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let tzData: any;
    try {
      const tzRes = await fetch(timezoneUrl, { signal: controller.signal });
      tzData = await tzRes.json();
    } finally {
      clearTimeout(timer);
    }

    if (tzData.status !== 'OK') {
      console.error('Timezone API failed:', tzData.status, tzData.errorMessage);
      return null;
    }

    return {
      lat: coords.lat,
      lng: coords.lng,
      timeZoneId: tzData.timeZoneId,
      timeZoneName: tzData.timeZoneName,
    };
  } catch (err) {
    console.error('Error fetching property timezone:', err);
    return null;
  }
}

/**
 * Resolves a Canadian province or location string to its standard IANA timezone.
 */
export function resolveTimezoneFromProvince(
  provinceOrLocation?: string,
  defaultTz = "America/Vancouver"
): string {
  if (!provinceOrLocation) return defaultTz;

  const loc = provinceOrLocation.trim().toUpperCase();

  // If already an IANA timezone string (contains '/')
  if (loc.includes("/")) return provinceOrLocation.trim();

  // Check Canadian provinces
  if (loc.includes("BC") || loc.includes("BRITISH COLUMBIA")) return "America/Vancouver";
  if (loc.includes("AB") || loc.includes("ALBERTA")) return "America/Edmonton";
  if (loc.includes("SK") || loc.includes("SASKATCHEWAN")) return "America/Regina";
  if (loc.includes("MB") || loc.includes("MANITOBA")) return "America/Winnipeg";
  if (loc.includes("ON") || loc.includes("ONTARIO")) return "America/Toronto";
  if (loc.includes("QC") || loc.includes("QUEBEC")) return "America/Toronto";
  if (loc.includes("NB") || loc.includes("NEW BRUNSWICK")) return "America/Halifax";
  if (loc.includes("NS") || loc.includes("NOVA SCOTIA")) return "America/Halifax";
  if (loc.includes("PE") || loc.includes("PRINCE EDWARD")) return "America/Halifax";
  if (loc.includes("NL") || loc.includes("NEWFOUNDLAND")) return "America/St_Johns";

  // US States
  if (loc.includes("CA") || loc.includes("CALIFORNIA") || loc.includes("WA") || loc.includes("WASHINGTON")) return "America/Los_Angeles";
  if (loc.includes("NY") || loc.includes("NEW YORK") || loc.includes("FL") || loc.includes("FLORIDA")) return "America/New_York";

  return defaultTz;
}


export function convertTimeToUTC(date: string, time: string, fromTimezone: string): string {
  const timeParts = time.split(':');
  const normalizedTime = timeParts.length === 2 ? `${time}:00` : time;

  const [year, month, day] = date.split('-');
  const [hour, minute, second] = normalizedTime.split(':');


  const utcReferenceDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second)));

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: fromTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const parts = formatter.formatToParts(utcReferenceDate);
  const partsMap: Record<string, string> = {};
  parts.forEach(part => {
    if (part.type !== 'literal') {
      partsMap[part.type] = part.value;
    }
  });

  const displayedInTZ = new Date(
    parseInt(partsMap.year),
    parseInt(partsMap.month) - 1,
    parseInt(partsMap.day),
    parseInt(partsMap.hour),
    parseInt(partsMap.minute),
    parseInt(partsMap.second)
  );

  const desired = new Date(
    parseInt(year),
    parseInt(month) - 1,
    parseInt(day),
    parseInt(hour),
    parseInt(minute),
    parseInt(second)
  );

  const offset = desired.getTime() - displayedInTZ.getTime();

  const correctUTC = new Date(utcReferenceDate.getTime() + offset);

  return correctUTC.toISOString();
}


export function convertUTCToTimezone(utcTime: string, toTimezone: string): string {
  const date = new Date(utcTime);

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: toTimezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  return formatter.format(date);
}


/**
 * Converts a time string (HH:mm or HH:mm:ss) from one IANA timezone to another on a specific date.
 * If timezones are identical, missing, or conversion fails, returns the timeStr as-is.
 */
export function convertTimeToTimezone(
  dateStr: string,
  timeStr?: string,
  fromTz?: string,
  toTz?: string
): string | undefined {
  if (!timeStr) return undefined;
  if (!fromTz || !toTz || fromTz === toTz) return timeStr;

  const cleanTime = timeStr.trim().slice(0, 5); // ensures "HH:mm"
  try {
    const dt = DateTime.fromISO(`${dateStr}T${cleanTime}`, { zone: fromTz }).setZone(toTz);
    return dt.isValid ? dt.toFormat("HH:mm") : timeStr;
  } catch {
    return timeStr;
  }
}

/**
 * Converts vendor working hours and breaks to the property's local timezone.
 * If timezones match or either is missing, returns workHours directly with zero overhead.
 */
export function convertVendorWorkHoursToPropertyTimezone(
  date: string,
  workHours: {
    start_time?: string;
    end_time?: string;
    break_start?: string;
    break_end?: string;
    timezone?: string;
    work_days?: {
      day: string;
      start_time: string;
      end_time: string;
      is_off: string | number | boolean;
      is_twilight: string | number | boolean;
    }[];
  },
  vendorTimezone?: string,
  propertyTimezone?: string
): {
  start_time?: string;
  end_time?: string;
  break_start?: string;
  break_end?: string;
  timezone?: string;
  work_days?: {
    day: string;
    start_time: string;
    end_time: string;
    is_off: string | number | boolean;
    is_twilight: string | number | boolean;
  }[];
} {
  // Guard: If timezones match or either is missing, return as-is immediately (Zero Regression)
  if (!vendorTimezone || !propertyTimezone || vendorTimezone === propertyTimezone) {
    return workHours;
  }

  const converted = { ...workHours, timezone: propertyTimezone };

  if (workHours.start_time) {
    converted.start_time = convertTimeToTimezone(date, workHours.start_time, vendorTimezone, propertyTimezone);
  }
  if (workHours.end_time) {
    converted.end_time = convertTimeToTimezone(date, workHours.end_time, vendorTimezone, propertyTimezone);
  }
  if (workHours.break_start) {
    converted.break_start = convertTimeToTimezone(date, workHours.break_start, vendorTimezone, propertyTimezone);
  }
  if (workHours.break_end) {
    converted.break_end = convertTimeToTimezone(date, workHours.break_end, vendorTimezone, propertyTimezone);
  }

  if (Array.isArray(workHours.work_days)) {
    converted.work_days = workHours.work_days.map((day) => {
      const isDayOff = day.is_off === "1" || day.is_off === 1 || day.is_off === true;
      if (isDayOff) {
        return day;
      }

      return {
        ...day,
        start_time: convertTimeToTimezone(date, day.start_time, vendorTimezone, propertyTimezone) || day.start_time,
        end_time: convertTimeToTimezone(date, day.end_time, vendorTimezone, propertyTimezone) || day.end_time,
      };
    });
  }

  return converted;
}

/**
 * Converts vendor additional breaks to the property's local timezone.
 */
export function convertVendorBreaksToPropertyTimezone<T extends { start_time?: string; end_time?: string }>(
  date: string,
  breaks: T[],
  vendorTimezone?: string,
  propertyTimezone?: string
): T[] {
  if (!breaks || !breaks.length || !vendorTimezone || !propertyTimezone || vendorTimezone === propertyTimezone) {
    return breaks;
  }

  return breaks.map((brk) => ({
    ...brk,
    start_time: convertTimeToTimezone(date, brk.start_time, vendorTimezone, propertyTimezone) || brk.start_time,
    end_time: convertTimeToTimezone(date, brk.end_time, vendorTimezone, propertyTimezone) || brk.end_time,
  }));
}

export async function SyncToMls(
  tourId: string,
  payload: { file_ids: number[] },
  token: string
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/tours/${tourId}/sync-mls`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.message || "MLS Sync failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function PreviewCancelOrder(orderUuid: string, token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/${orderUuid}/cancel-preview`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to preview cancel order");
  }

  return data;
}

export async function CancelOrder(orderUuid: string, token: string, reason?: string, suppressEmail: boolean = true, waiveFee = false) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const payload = { ...(reason ? { reason } : {}), suppress_email: suppressEmail, waive_fee: waiveFee };

  const response = await fetch(`${API_URL}/orders/${orderUuid}/cancel`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to cancel order");
  }

  return data;
}

export async function PreviewCancelService(orderUuid: string, serviceUuid: string, token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/${orderUuid}/cancel-service-preview/${serviceUuid}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to preview cancel service");
  }

  return data;
}

export async function CancelService(orderUuid: string, serviceUuid: string, token: string, reason?: string, suppressEmail: boolean = true, waiveFee = false) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const payload = { ...(reason ? { reason } : {}), suppress_email: suppressEmail, waive_fee: waiveFee };

  const response = await fetch(`${API_URL}/orders/${orderUuid}/cancel-service/${serviceUuid}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to cancel service");
  }

  return data;
}

export async function RemoveOrderService(orderUuid: string, serviceUuid: string, token: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/${orderUuid}/services/${serviceUuid}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to remove service");
  }

  return data;
}

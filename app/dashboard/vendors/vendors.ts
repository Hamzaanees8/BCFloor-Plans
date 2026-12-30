import { SelectedService } from "@/components/WorkHours";
import { api } from "@/lib/api";

export interface VendorService {
  uuid?: string;
  service_id: string; // UUID of the selected service
  hourly_rate: number;
  time_needed: number;
  service?: {
    uuid: string;
    name: string;
  };
}
export interface VendorSettings {
  payment_per_km: number;
  enable_service_area: number;
  force_service_area: number;
  is_kilometers: number;
  next_booking_slot_only: number;
  restrict_home_commute?: number;
  home_commute_minutes?: number | null;
  tax_enabled?: boolean;
  tax_country?: string;
  tax_exempt?: boolean;
  tax_type?: string | null;
  tax_number_gst_hst?: string | null;
  tax_number_pst?: string | null;
  tax_number_qst?: string | null;
  tax_number_us?: string | null;
  tax_rate?: number | null;
  tax_number?: string | null;
  travel_pay_mode?: string;
}
export interface VendorCompany {
  name: string;
  website: string;
  vendor_id?: number;
  // company_logo: File | null;
  // company_banner: File | null;
}
export interface VendorAddress {
  type: "company" | "billing" | string;
  address_line_1: string;
  address_line_2?: string | null;
  city: string;
  province: string;
  country: string;
}
interface WorkDay {
  day: string;
  start_time: string | undefined;
  end_time: string | undefined;
  is_off: boolean;
  is_twilight: boolean;
}

export interface WorkHours {
  start_time?: string; // Make optional
  end_time?: string; // Make optional
  work_days: WorkDay[];
  repeat_weekly: string;
  break_start?: string | null;
  break_end?: string | null;
  commute_minutes?: number | null;
  timezone?: string;
  next_booking_slot_only?: boolean | number | string;
}

export interface VendorPayload {
  first_name: string;
  last_name: string;
  email: string;
  secondary_email?: string;
  primary_phone?: string;
  secondary_phone?: string;
  notification_email?: number;
  email_type?: string;
  name_on_booking: number;
  review_files: number;
  sync_google_calendar: number;
  sync_google: number;
  sync_email: string;
  password?: string;
  avatar?: File;
  company_logo?: File | null;
  company_banner?: File | null;
  tax_number?: string;
  company?: VendorCompany;
  settings?: VendorSettings;
  services?: SelectedService[];
  addresses?: VendorAddress[];
  work_hours?: WorkHours;
  coordinates?: string;
  payment_per_km?: number;
  is_kilometers?: number;
  portfolio_images?: (File | string)[];
  pay_outside: number;
  stripe_connect: number;
  organization_id?: number;
}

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

function payloadToFormData(payload: VendorPayload): FormData {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (value instanceof File || (typeof Blob !== "undefined" && value instanceof Blob)) {
      formData.append(key, value);
    } else if (key === "avatar" || key === "company_logo" || key === "company_banner") {
      // Backend expects these fields to be image files (UploadedFile).
      // If they are not File/Blob instances (e.g. existing strings or urls), do not append.
      return;
    } else if (Array.isArray(value)) {
      if (key === "portfolio_images") {
        value.forEach((item, index) => {
          if (item instanceof File) {
            // Skip File objects - they will be handled by S3 presigned URL workflow
            return;
          } else if (typeof item === "string") {
            formData.append(`${key}[${index}]`, item);
          }
        });
      } else if (key === "addresses") {
        value.forEach((address, index) => {
          Object.entries(address).forEach(([k, v]) => {
            formData.append(
              `${key}[${index}][${k}]`,
              v != null ? String(v) : ""
            );
          });
        });
      } else if (key === "services") {
        value.forEach((service, index) => {
          formData.append(
            `services[${index}][service_id]`,
            String(service.service_id)
          );
          const primaryOption = service.options?.[0];
          const payType = service.pay_type || primaryOption?.pay_type || "flat";
          formData.append(`services[${index}][pay_type]`, String(payType));

          const topVendorPrice =
            service.vendor_price !== undefined && service.vendor_price !== null && service.vendor_price !== ""
              ? Number(service.vendor_price)
              : primaryOption?.vendor_price !== undefined && primaryOption?.vendor_price !== null && primaryOption?.vendor_price !== ""
              ? Number(primaryOption.vendor_price)
              : 0;
          formData.append(`services[${index}][vendor_price]`, String(topVendorPrice));

          const topSqFtRate =
            service.sq_ft_rate !== undefined && service.sq_ft_rate !== ""
              ? service.sq_ft_rate
              : primaryOption?.sq_ft_rate;
          if (topSqFtRate !== undefined && topSqFtRate !== null && topSqFtRate !== "") {
            formData.append(`services[${index}][sq_ft_rate]`, String(Number(topSqFtRate) || 0));
          }

          const topMinPrice =
            service.min_price !== undefined && service.min_price !== ""
              ? service.min_price
              : primaryOption?.min_price;
          if (topMinPrice !== undefined && topMinPrice !== null && topMinPrice !== "") {
            formData.append(`services[${index}][min_price]`, String(Number(topMinPrice) || 0));
          }
          let validOptIndex = 0;
          service.options?.forEach(
            (
              opt: {
                uuid?: string;
                option_uuid: string;
                pay_type?: string;
                vendor_price?: number | string;
                sq_ft_rate?: number | string;
                min_price?: number | string;
                adjustment_time: number | string;
              }
            ) => {
              if (!opt.option_uuid || typeof opt.option_uuid !== "string" || opt.option_uuid.trim() === "") {
                return;
              }
              formData.append(
                `services[${index}][options][${validOptIndex}][option_uuid]`,
                String(opt.option_uuid.trim())
              );
              formData.append(
                `services[${index}][options][${validOptIndex}][pay_type]`,
                String(opt.pay_type || "flat")
              );
              if (opt.pay_type === "per_sq_ft") {
                const numericSqFtRate =
                  opt.sq_ft_rate !== undefined && opt.sq_ft_rate !== "" && !isNaN(Number(opt.sq_ft_rate))
                    ? Number(opt.sq_ft_rate)
                    : 0;
                formData.append(
                  `services[${index}][options][${validOptIndex}][sq_ft_rate]`,
                  String(numericSqFtRate)
                );
                if (
                  opt.min_price !== undefined &&
                  opt.min_price !== null &&
                  opt.min_price !== "" &&
                  !isNaN(Number(opt.min_price))
                ) {
                  formData.append(
                    `services[${index}][options][${validOptIndex}][min_price]`,
                    String(Number(opt.min_price))
                  );
                }
                formData.append(
                  `services[${index}][options][${validOptIndex}][vendor_price]`,
                  "0"
                );
              } else {
                const numericPrice =
                  opt.vendor_price !== undefined && opt.vendor_price !== "" && !isNaN(Number(opt.vendor_price))
                    ? Number(opt.vendor_price)
                    : 0;
                formData.append(
                  `services[${index}][options][${validOptIndex}][vendor_price]`,
                  String(numericPrice)
                );
              }
              const adjTime =
                opt.adjustment_time !== undefined &&
                opt.adjustment_time !== null &&
                opt.adjustment_time !== "no adjustment" &&
                (opt.adjustment_time as any) !== "" &&
                !isNaN(Number(opt.adjustment_time))
                  ? String(opt.adjustment_time)
                  : "0";
              formData.append(
                `services[${index}][options][${validOptIndex}][adjustment_time]`,
                adjTime
              );
              validOptIndex++;
            }
          );
        });
      } else {
        value.forEach((item, index) => {
          formData.append(`${key}[${index}]`, String(item));
        });
      }
    } else if (key === "coordinates") {
      formData.append(key, typeof value === "string" ? value : JSON.stringify(value));
    } else if (key === "sync_email") {
      formData.append(key, String(value));
    } else if (key === "work_hours") {
      Object.entries(value).forEach(([k, v]) => {
        if (Array.isArray(v) && k === "work_days") {
          // Properly handle work_days array
          v.forEach((dayObj, index) => {
            Object.entries(dayObj).forEach(([dayKey, dayValue]) => {
              if (dayValue !== null && dayValue !== undefined) {
                // Convert boolean values to 1/0 for form data
                let finalValue;
                if (typeof dayValue === "boolean") {
                  finalValue = dayValue ? "1" : "0";
                } else {
                  finalValue = String(dayValue);
                }
                formData.append(
                  `${key}[${k}][${index}][${dayKey}]`,
                  finalValue
                );
              }
            });
          });
        } else if (v !== null && v !== undefined) {
          // Also handle boolean values in other work_hours fields
          let finalValue;
          if (typeof v === "boolean") {
            finalValue = v ? "1" : "0";
          } else {
            finalValue = String(v);
          }
          formData.append(`${key}[${k}]`, finalValue);
        }
      });
    } else if (key === "company") {
      const companyVal = value as any;
      if (companyVal.name !== undefined) {
        formData.append("company[name]", String(companyVal.name));
      }
      if (companyVal.website !== undefined) {
        formData.append("company[website]", String(companyVal.website));
      }
    } else if (key === "settings") {
      Object.entries(value).forEach(([k, v]) => {
        if (v !== null && v !== undefined) {
          const finalValue =
            typeof v === "boolean" ? (v ? "1" : "0") : String(v);

          formData.append(`${key}[${k}]`, finalValue);
        }
      });
    } else if (typeof value === "boolean") {
      formData.append(key, value ? "1" : "0");
    } else {
      formData.append(key, String(value));
    }
  });

  return formData;
}

export async function Create(payload: VendorPayload) {
  const formData = payloadToFormData(payload);

  const response = await api.post(`/vendors`, formData);

  const data = await response.data;

  return data;
}

export async function Edit(userId: string, payload: VendorPayload) {
  const formData = payloadToFormData(payload);

  const response = await api.post(`/vendors/${userId}`, formData);

  const data = await response.data;

  return data;
}

export async function Get() {
  try {
    const response = await api.get(`/vendors`);

    const SubAccountData = response.data;

    return SubAccountData;
  } catch (error) {
    console.error("Failed to fetch vendor data:", error);
    throw error;
  }
}

export interface UpdateSubAccountPayload {
  status?: boolean;
}

export async function UpdateStatus(
  userId: string,
  payload: UpdateSubAccountPayload,
  token: string
) {
  const response = await api.post(`/vendors/${userId}/status`, payload, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.data;

  return data;
}

export async function GetOne(userId: string) {
  try {
    const response = await api.get(`/vendors/${userId}`);

    const adminData = await response.data;
    return adminData;
  } catch (error) {
    console.error("Failed to fetch vendor data:", error);
    throw error;
  }
}
export async function Delete(userId: string) {
  const response = await api.delete(`/vendors/${userId}`);

  const data = await response.data;

  return data;
}

export async function ResetPasswordVendor(
  payload: ResetPassword,
  userId: string
) {
  const response = await api.put(`/vendors/${userId}/password`, payload);

  const data = await response.data;

  return data;
}
export async function GetServices() {
  try {
    const response = await api.get(`/services`);

    const adminData = await response.data;
    return adminData;
  } catch (error) {
    console.error("Failed to fetch admin data:", error);
    throw error;
  }
}

// utils/distanceCalculator.ts
export async function calculateDistance(
  originAddress: string,
  destinationAddress: string
): Promise<{ est_time: number; distance: number; status: string } | null> {
  if (typeof window === "undefined" || !window.google?.maps) {
    console.warn("Google Maps API not loaded.");
    return null;
  }

  const distanceService = new window.google.maps.DistanceMatrixService();

  return new Promise((resolve) => {
    try {
      distanceService.getDistanceMatrix(
        {
          origins: [originAddress.trim()],
          destinations: [destinationAddress.trim()],
          travelMode: window.google.maps.TravelMode.DRIVING,
        },
        (response, status) => {
          // Return status for better error handling
          if (status !== "OK") {
            console.error("Distance Matrix failed:", status);
            resolve({
              distance: 0,
              est_time: 0,
              status: status,
            });
            return;
          }

          if (!response?.rows?.[0]?.elements?.[0]) {
            console.error("No distance matrix elements found");
            resolve({
              distance: 0,
              est_time: 0,
              status: "NO_ROUTES",
            });
            return;
          }

          const element = response.rows[0].elements[0];

          if (element.status !== "OK") {
            console.warn(
              `Element error for ${originAddress} → ${destinationAddress}:`,
              element.status
            );
            resolve({
              distance: 0,
              est_time: 0,
              status: element.status,
            });
            return;
          }

          const distance = element.distance.value / 1000; // Convert meters to km
          const est_time = element.duration.value / 60; // Convert seconds to minutes

          resolve({
            distance,
            est_time,
            status: "OK",
          });
        }
      );
    } catch (error) {
      console.error("Error calculating distance:", error);
      resolve({
        distance: 0,
        est_time: 0,
        status: "ERROR",
      });
    }
  });
}

// lib/api/stripeAPI.ts

export interface StripeConnectResponse {
  success: boolean;
  url?: string;
  message?: string;
  error?: string;
}

export const connectStripe = async (
  vendorId: string,
  returnUrl?: string,
  refreshUrl?: string
): Promise<StripeConnectResponse> => {
  try {
    const payload: { vendor_id: string; return_url?: string; refresh_url?: string } = {
      vendor_id: vendorId,
    };
    if (returnUrl) payload.return_url = returnUrl;
    if (refreshUrl) payload.refresh_url = refreshUrl;

    const response = await api.post(`/vendor/stripe/connect`, payload);

    const data = response.data;

    return {
      success: true,
      url: data.url, // If API returns redirect URL
      message: data.message,
    };

  } catch (error: any) {
    console.error("Stripe connect error:", error);
    return {
      success: false,
      error: error?.response?.data?.message || error.message || "Failed to connect Stripe",
    };
  }
};

export interface StripeStatusResponse {
  success: boolean;
  status: "not_connected" | "incomplete" | "connected" | "mismatch" | "unknown";
  stripe_account_id?: string | null;
  transfers_active?: boolean;
  payouts_enabled?: boolean;
  charges_enabled?: boolean;
  details_submitted?: boolean;
  message?: string;
}

export const getStripeStatus = async (
  vendorId?: string
): Promise<StripeStatusResponse> => {
  try {
    const response = await api.get(`/vendor/stripe/status`, {
      params: vendorId ? { vendor_id: vendorId } : undefined,
    });
    return response.data;
  } catch (error: any) {
    console.error("Stripe status error:", error);
    return {
      success: false,
      status: "unknown",
      message: error?.response?.data?.message || error.message || "Failed to check Stripe status",
    };
  }
};

export const disconnectStripe = async (
  vendorId: string
): Promise<StripeConnectResponse> => {
  try {
    const response = await api.post(`/vendor/stripe/disconnect`, {
      vendor_id: vendorId,
    });

    return {
      success: true,
      message: response.data?.message || "Stripe account disconnected",
    };
  } catch (error: any) {
    console.error("Stripe disconnect error:", error);
    return {
      success: false,
      error: error?.response?.data?.message || error.message || "Failed to disconnect Stripe",
    };
  }
};

export async function DeleteVendorBreak(uuid: string) {
  const response = await api.delete(`/vendor-breaks/${uuid}`);

  const data = await response.data;

  return data;
}

export async function DeleteVendorService(uuid: string, service_id: string) {
  const response = await api.delete(`/vendors/${uuid}/services/${service_id}`);

  const data = await response.data;

  return data;
}

export async function VendorTourMedia(uuid: string) {
  const response = await api.get(
    `/vendor/tour-media-settings?vendor_uuid=${uuid}`
  );

  const data = await response.data;

  return data;
}

export const connectGoogleCalendar = async (redirectBackUrl?: string, vendorUuid?: string) => {
  try {
    const response = await api.get(`/vendor/calendar/connect`, {
      params: { 
        redirect_back_url: redirectBackUrl || (typeof window !== 'undefined' ? window.location.href : undefined),
        vendor_uuid: vendorUuid
      }
    });

    const data = await response.data;
    return data;
  } catch (error) {
    console.error("Failed to connect calendar:", error);
    return error;
  }
};
export const VerifyGoogleCalendar = async (body: {
  state: string;
  code: string;
}) => {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  try {
    const response = await api.post(`${API_URL}/auth/google/callback`, body);

    const data = await response.data;
    return data;
  } catch (error) {
    console.error("Failed to verify calendar:", error);
    return error;
  }
};

export async function disconnectVendorCalendar(vendorUuid?: string) {
  try {
    const response = await api.post(`/vendor/calendar/disconnect`, {
      vendor_uuid: vendorUuid,
    });
    return response.data;
  } catch (error: any) {
    console.error("Failed to disconnect vendor calendar:", error);
    return {
      success: false,
      message: error?.response?.data?.message || error?.message || "Failed to disconnect calendar",
    };
  }
}


export async function GetVendorEarnings(vendorId: string, params?: { period?: string, start_date?: string, end_date?: string }) {
  const response = await api.get(`/admin/vendors/${vendorId}/earnings`, { params });
  return response.data;
}

export async function GetMyEarnings(params?: { period?: string, start_date?: string, end_date?: string }) {
  const response = await api.get(`/vendor/earnings`, { params });
  return response.data;
}

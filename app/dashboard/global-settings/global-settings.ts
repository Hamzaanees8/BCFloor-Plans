import { api } from "@/lib/api";

export interface DiscountEditStatusPayload {
  status: boolean;
}
export interface FetchErrors {
  status?: boolean;
  message?: string;
  errors?: string[];
}
export interface DiscountPayload {
  name: string;
  type: string;
  percentage: number;
  expiry_date: string;
  services?: number[];
  description: string;
  quantity: number;
}
export interface CodePayload {
  type: string;
  percentage: number;
  code_key: string;
  services?: number[];
  description: string;
}

interface CompanyData {
  name: string;
  website: string;
  email: string;
  primary_phone: string;
  secondary_phone: string | null;
  street: string;
  city: string;
  province: string;
  country: string;
  billing_street_1: string;
  billing_street_2: string | null;
  review_files: number;
  logo_path?: File | undefined;
  banner_path?: File | undefined;
  start_time: string | null;
  end_time: string | null;
  work_days: string[];
  repeat_weekly: string;
  timezone: string;
  commute_minutes: number;
  enable_breaks: number;
  sync_google: number;
  sync_email: string;
  payment_per_km: string;
  order_form_url: string | null;
  iframe_code: string | null;
}
export interface PaymentCard {
  type: "visa" | "mastercard" | "amex";
  last_four: string;
  cardholder_name: string;
  is_primary?: boolean;
  expiry_date: string;
  cvv: string;
}

export async function CreateDiscount(payload: DiscountPayload) {

  const response = await api.post(`/discounts`, payload);

  const data = await response.data;

  if (data.status !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function CreateCode(payload: CodePayload) {

  const response = await api.post(`/discounts`, payload);

  const data = await response.data;

  if (data.status !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}
export async function EditCode(
  payload: CodePayload,
  uuid: string
) {

  const response = await api.put(`/discounts/${uuid}`, payload);

  const data = await response.data;

  if (data.status !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function EditDiscount(
  payload: DiscountPayload,
  uuid: string
) {

  const response = await api.put(`/discounts/${uuid}`, payload);

  const data = await response.data;

  if (response.status !== 200) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function GetDiscount() {

  try {
    const response = await api.get(`/discounts`);

    const discounts = await response.data;
    if (discounts.status !== true) {
      const error = await discounts.catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }

    return discounts;
  } catch (error) {
    console.error("Failed to fetch discounts data:", error);
    throw error;
  }
}

export async function GetServices() {

  try {
    const response = await api.get(`/services`);

    const services = await response.data;
    if (services.status !== true) {
      const error = await services.catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }


    return services;
  } catch (error) {
    console.error("Failed to fetch services data:", error);
    throw error;
  }
}

export async function GetOne(uuid: string) {

  try {
    const response = await api.get(`/discounts/${uuid}`);

    const discount = await response.data;

    if (discount.status !== true) {
      const error = await response.data.catch(() => ({}));
      throw new Error(
        error.message || `Request failed with status ${response.status}`
      );
    }

    return discount;
  } catch (error) {
    console.error("Failed to fetch discount data:", error);
    throw error;
  }
}
export async function EditDiscountStatus(
  payload: DiscountEditStatusPayload,
  uuid: string
) {

  const response = await api.put(`/discounts/${uuid}/status`, payload);

  const data = await response.data;

  if (data.status !== true) {
    throw new Error(data.message || "Failed to edit discount status");
  }

  return data;
}
export async function Delete(uuid: string) {

  const response = await api.delete(`/discounts/${uuid}`);

  const data = await response.data;

  if (response.status !== 200) {
    throw new Error(data.message || "Failed to delete user");
  }

  return data;
}
/**
 * Get the current user's organization/company data
 * Retrieves organization UUID from localStorage userInfo
 */
export async function GetUserOrganization() {
  try {
    // Get organization UUID from localStorage
    let organizationUuid: string | null = null;
    
    if (typeof window !== 'undefined') {
      const userInfoStr = localStorage.getItem('userInfo');
      if (userInfoStr) {
        try {
          const userInfo = JSON.parse(userInfoStr);
          // Try different possible locations for UUID - prefer organization.uuid first
          organizationUuid = userInfo?.organization?.uuid || userInfo?.data?.organization?.uuid || userInfo?.data?.uuid || userInfo?.organization_uuid;
          
          if (!organizationUuid) {
            console.warn('Could not find organization UUID in userInfo structure:', userInfo);
          }
        } catch (e) {
          console.error('Failed to parse userInfo from localStorage:', e);
        }
      }
    }

    if (!organizationUuid) {
      throw new Error('Organization UUID not found in user info');
    }

    console.log('Fetching organization with UUID:', organizationUuid);
    // Fetch organization details
    const response = await api.get(`/organizations/${organizationUuid}`);
    const organization = await response.data;
    
    if (!organization.status || !organization.data) {
      throw new Error(organization.message || "Failed to fetch organization data");
    }

    return organization;
  } catch (error) {
    console.error("Failed to fetch user organization data:", error);
    throw error;
  }
}

/**
 * @deprecated Use GetUserOrganization() instead. /companies/by_user endpoint no longer exists.
 */
export async function GetCompany() {
  console.warn('GetCompany() is deprecated. Use GetUserOrganization() instead.');
  return GetUserOrganization();
}

function payloadToFormData(payload: CompanyData): FormData {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      if (value instanceof File) {
        formData.append(key, value);
      } else if (Array.isArray(value)) {
        value.forEach((val) => {
          formData.append(key + "[]", val);
        });
      } else if (typeof value === "object") {
        // serialize object values
        formData.append(key, JSON.stringify(value));
      } else {
        formData.append(key, value);
      }
    }
  });

  return formData;
}

export async function CreateCompany(payload: CompanyData) {
  const formData = payloadToFormData(payload);
  for (const [key, value] of formData.entries()) {
    let valueType: string;

    // First, narrow the value type safely
    if (typeof value === "string") {
      valueType = "string";
    } else if (value instanceof File) {
      valueType = "File";
      // } else if (value instanceof Blob) {
      //   valueType = "Blob";
    } else {
      valueType = Object.prototype.toString.call(value);
    }

    console.log(`${key}:`, value, `| Type: ${valueType}`);
  }
  const response = await api.post(`/companies`, formData);

  const data = await response.data;

  if (data.status !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function UpdateCompany(
  payload: CompanyData,
  uuid: string
) {

  const formData = payloadToFormData(payload);
  for (const [key, value] of formData.entries()) {
    let valueType: string;

    // First, narrow the value type safely
    if (typeof value === "string") {
      valueType = "string";
    } else if (value instanceof File) {
      valueType = "File";
    } else {
      valueType = Object.prototype.toString.call(value);
    }

    console.log(`${key}:`, value, `| Type: ${valueType}`);
  }

  const response = await api.post(`/companies/${uuid}`, formData);

  const data = await response.data;

  if (data.status !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function AddCard(payload: PaymentCard) {

  const response = await api.post(`/payment-methods`, payload);

  const data = await response.data;

  if (data.status !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}
export async function DeleteCard(uuid: string) {

  const response = await api.delete(`/payment-methods/${uuid}`);

  const data = await response.data;

  if (data.status !== true) {
    throw new Error(data.message || "Failed to delete payment method");
  }

  return data;
}

export async function GetPaymentMethod() {

  try {
    const response = await api.get(`/payment-methods`);

    const paymentMethod = await response.data;

    // if (paymentMethod.status !== true) {
    //   throw new Error(paymentMethod.message || "Failed to fetch payment method");
    // }

    return paymentMethod;
  } catch (error) {
    console.error("Failed to fetch Payment Method:", error);
    throw error;
  }
}

export async function GetQuickBookStatus() {
  try {
    const response = await api.get(`/quickbooks/status`);
    return response.data;
  } catch (error) {
    console.error("Failed to fetch QuickBook status:", error);
    throw error;
  }
}

export async function QuickBookConnection(redirectBackUrl?: string) {
  try {
    const response = await api.get(`/quickbooks/connect`, {
      params: redirectBackUrl ? { redirect_back_url: redirectBackUrl } : {}
    });

    return response.data;
  } catch (error) {
    console.error("Failed to connect QuickBook:", error);
    throw error;
  }
}

export async function DisconnectQuickBook() {
  try {
    const response = await api.post(`/quickbooks/disconnect`);
    return response.data;
  } catch (error) {
    console.error("Failed to disconnect QuickBook:", error);
    throw error;
  }
}

export interface QbQueueItem {
  key: string;
  entity_type: 'agent_invoice' | 'vendor_invoice';
  uuid: string;
  id: number;
  invoice_number: string;
  order_id?: number | null;
  recipient_name: string;
  subtitle?: string;
  amount: number;
  total: number;
  currency: string;
  status: string;
  paid_at?: string | null;
  created_at?: string | null;
  skipped_at?: string | null;
}

export interface QbSyncQueueData {
  pending_syncs: number;
  synced_count: number;
  skipped_count?: number;
  pending_items?: QbQueueItem[];
  skipped_items?: QbQueueItem[];
}

export interface QbSelectionPayload {
  agent_invoice_uuids?: string[];
  vendor_invoice_uuids?: string[];
}

export async function GetQuickBookSyncQueue() {
  try {
    const response = await api.get(`/quickbooks/sync/queue`);
    return response.data;
  } catch (error) {
    console.error("Failed to fetch QuickBook sync queue:", error);
    throw error;
  }
}

export async function RetryQuickBookSync() {
  try {
    const response = await api.post(`/quickbooks/sync/retry`);
    return response.data;
  } catch (error) {
    console.error("Failed to retry QuickBook sync:", error);
    throw error;
  }
}

export async function SyncSelectedQuickBookInvoices(payload: QbSelectionPayload) {
  const response = await api.post(`/quickbooks/sync/selected`, payload);
  return response.data;
}

export async function SkipSelectedQuickBookInvoices(payload: QbSelectionPayload) {
  const response = await api.post(`/quickbooks/sync/skip`, payload);
  return response.data;
}

export async function UnskipSelectedQuickBookInvoices(payload: QbSelectionPayload) {
  const response = await api.post(`/quickbooks/sync/unskip`, payload);
  return response.data;
}


export async function GetMediaSettings() {

  try {
    const response = await api.get(`/settings/media_settings`);

    const data = await response.data;

    // if (data.success !== true) {
    //   throw new Error(data.message || "Failed to fetch payment method");
    // }

    return data;
  } catch (error) {
    console.error("Failed to fetch Media Settings:", error);
    throw error;
  }
}

export async function GetTourDefaultSettings(orgUuid?: string, agentUuid?: string) {
  try {
    const params = new URLSearchParams();
    if (orgUuid) params.set("org_uuid", orgUuid);
    if (agentUuid) params.set("agent_uuid", agentUuid);
    const qs = params.toString();
    const url = qs ? `/settings/tour_settings?${qs}` : `/settings/tour_settings`;
    const response = await api.get(url);
    const data = await response.data;
    return data;
  } catch (error) {
    console.error("Failed to fetch Tour Default Settings:", error);
    throw error;
  }
}

export async function GetTourSettings() {

  try {
    const response = await api.get(`/global-settings`);

    const data = await response.data;

    if (data.success !== true) {
      throw new Error(data.message || "Failed to fetch payment method");
    }

    return data;
  } catch (error) {
    console.error("Failed to fetch Tour Settings:", error);
    throw error;
  }
}

export async function SaveTourSettings(payload: TourSettingPayload[]) {

  const response = await api.post(`/global-settings`, { tour_settings: payload });

  const data = await response.data;

  if (data.success !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function UpdateTourSetting(payload: TourSettingPayload) {
  const response = await api.put(`/global-settings/${payload.uuid}`, payload);

  const data = await response.data;

  if (data.success !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export async function DeleteTourSetting(uuid: string) {
  const response = await api.delete(`/global-settings/${uuid}`);

  const data = await response.data;

  if (data.success !== true) {
    throw new Error(data.message || "Failed to delete tour setting");
  }

  return data;
}

export async function UpdateGlobalSettingsSort(settings: { uuid: string; sort_order: number }[]) {
  const response = await api.put(`/global-settings/sort`, { settings });

  const data = await response.data;

  if (data.success !== true) {
    const error = new Error(data.message || "Failed to update sort order");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export interface TourSettingPayload {
  uuid?: string;
  area: string;
  type: string;
  charge: number;
  discount: number;
  status: boolean;
  is_percentage?: boolean;
}

export type PhotoCropMode = 'center_crop' | 'moderate_crop' | 'fit';

export interface MediaSettingsPayload {
  photos: {
    original?: { width: number; height: number };
    small: { width: number; height: number; crop_mode?: PhotoCropMode };
    large: { width: number; height: number; crop_mode?: PhotoCropMode };
    mls: { width: number; height: number; crop_mode?: PhotoCropMode };
  };
  videos: {
    original: { width: number; height: number };
    small: { width: number; height: number };
    large: { width: number; height: number };
    mls: { width: number; height: number };
  };
  tour_defaults?: {
    music_enabled: boolean;
    default_song: string;
    default_audio_uuid?: string;
    transition_effect: string[];
    layout_option: string;
    video_slideshow_enabled: boolean;
    letterbox_correction: boolean;
    aspect_ratio: string;
    autoplay_enabled: boolean;
    allow_print_download: boolean;
    allow_client_upload: boolean;
    enable_matterport_default_expiry?: boolean;
    matterport_default_expiry_days?: number;
    matterport_renewal_plans?: {
      id: string;
      label: string;
      unit?: "days" | "months";
      days?: number;
      months?: number;
      price: number;
    }[];
    matterport_auto_invoice_enabled?: boolean;
    matterport_auto_invoice_days?: number;
    matterport_reminder_intervals?: number[];
    always_enable_sorting?: boolean;
    floorplan_names?: string[];
    is_custom_floorplans?: boolean;
    global_floorplan_names?: string[];
  };
}

export async function CreateMediaSettings(payload: Omit<MediaSettingsPayload, 'tour_defaults'>) {

  const response = await api.post(
    "/settings/media_settings",
    {
      value: payload,
    }
  );

  const data = await response.data;


  return data;
}

export async function SaveTourDefaultSettings(payload: MediaSettingsPayload['tour_defaults']) {
  const response = await api.post(`/settings/tour_settings`, { value: payload });
  const data = await response.data;
  return data;
}

export async function UpdateMediaSettings(payload: MediaSettingsPayload) {

  const response = await api.put(`/settings/media_settings`, {
    value: payload,
  });

  const data = await response.data;

  if (data.success !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

export interface PortalSettingsPayload {
  show_org_details_on_empty_schedule: boolean;
  disable_next_day_booking: boolean;
  booking_cutoff_time: string;
  allow_print_request: boolean;
  allow_booking_through_lunch?: boolean;
  only_pay_travel_between_appointments?: boolean;
  other_areas_free_allowance?: number;
  other_areas_rate_per_sq_ft?: number;
  other_areas_enable_allowance?: boolean;
  sub_areas_free_allowance?: number;
  sub_areas_rate_per_sq_ft?: number;
  sub_areas_enable_allowance?: boolean;
  finished_areas_free_allowance?: number;
  finished_areas_rate_per_sq_ft?: number;
  finished_areas_enable_allowance?: boolean;
  cancellation_threshold_hours?: number;
  cancellation_fee_percentage?: number;
  cancellation_fee_type?: "percentage" | "amount";
  cancellation_fee_amount?: number;
  allow_cancel_after_threshold?: boolean;
  allow_reschedule_after_threshold?: boolean;
  reschedule_threshold_hours?: number;
  reschedule_fee_type?: "percentage" | "amount";
  reschedule_fee_percentage?: number;
  reschedule_fee_amount?: number;
  allow_vendors_edit_commute_settings?: boolean;
  default_commute_minutes?: number | null;
  max_commute_minutes?: number | null;
  restrict_booking_commute?: boolean;
  default_home_commute_minutes?: number | null;
  max_home_commute_minutes?: number | null;
  restrict_home_commute?: boolean;
}

export interface PortalAreaAllowanceSettings {
  other_areas_enable_allowance?: boolean;
  other_areas_free_allowance?: number;
  other_areas_rate_per_sq_ft?: number;
}

export async function SavePortalSettings(payload: PortalSettingsPayload) {
  const response = await api.post(`/global-settings`, { portal_settings: payload });

  const data = await response.data;

  if (data.success !== true) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

// ─── Organizations ────────────────────────────────────────────────────────────

export interface OrganizationDomain {
  id?: number;
  uuid?: string;
  domain: string;
  portal_type: 'admin' | 'agent' | 'vendor' | 'tours';
}

// Domain resolution precedence (backend):
// 1. `domains[]` array — each entry maps a full hostname to a specific portal_type
// 2. `domain` (single) — legacy fallback, treated as the default portal_type for the org
// When both exist, `domains[]` takes precedence.
export interface Organization {
  id: number;
  uuid: string;
  name: string;
  slug: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  province: string | null;
  country: string | null;
  postal_code: string | null;
  is_active: boolean;
  trial_ends_at: string | null;
  owner_user_id: number | null;
  created_at: string;
  updated_at: string;
  // Whitelabel fields
  primary_color: string | null;
  secondary_color: string | null;
  logo: string | null;
  portal_type: 'agent' | 'vendor' | null;
  is_whitelabel: boolean;
  domain: string | null;
  from_name: string | null;
  from_email: string | null;
  white_label_styles?: any;
  domains: OrganizationDomain[];
  disable_next_day_booking?: boolean;
  booking_cutoff_time?: string;
  show_org_details_on_empty_schedule?: boolean;
  allow_print_request?: boolean;
  // BYO Stripe fields
  stripe_publishable_key?: string | null;
  stripe_secret_key?: string | null;
  stripe_webhook_secret?: string | null;
  has_stripe_secret_key?: boolean;
  has_stripe_webhook_secret?: boolean;
  byo_stripe_enabled?: boolean;
  stripe_mode?: StripeMode;
  stripe_setup_complete?: boolean;
}

export type StripeMode = 'sandbox' | 'live' | 'unconfigured' | 'unknown';

export interface StripeModeResponse {
  status: boolean;
  data: {
    stripe_mode: StripeMode;
    byo_stripe_enabled: boolean;
    stripe_setup_complete: boolean;
    missing_stripe_fields?: string[];
    has_stripe_publishable_key?: boolean;
    has_stripe_secret_key?: boolean;
    has_stripe_webhook_secret?: boolean;
    is_global_super_admin?: boolean;
    organization_uuid?: string | null;
    organization_name?: string | null;
  };
}

export async function GetStripeMode(organizationUuid?: string): Promise<StripeModeResponse> {
  const response = await api.get('/stripe/mode', {
    params: organizationUuid ? { organization_uuid: organizationUuid } : undefined,
  });
  return response.data;
}

export interface OrganizationPayload {
  name: string;
  slug?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  province?: string;
  country?: string;
  postal_code?: string;
  is_active?: boolean;
  trial_ends_at?: string | null;
  owner_user_id?: number | null;
  // Whitelabel fields
  primary_color?: string;
  secondary_color?: string;
  logo?: string;
  portal_type?: 'agent' | 'vendor';
  is_whitelabel?: boolean;
  domain?: string | null;
  from_name?: string | null;
  from_email?: string | null;
  white_label_styles?: any;
  domains?: OrganizationDomain[];
  disable_next_day_booking?: boolean;
  booking_cutoff_time?: string;
  show_org_details_on_empty_schedule?: boolean;
  allow_print_request?: boolean;
  // BYO Stripe fields
  stripe_publishable_key?: string | null;
  stripe_secret_key?: string | null;
  stripe_webhook_secret?: string | null;
  byo_stripe_enabled?: boolean;
}

export interface StripeKeysPayload {
  stripe_publishable_key?: string | null;
  stripe_secret_key?: string | null;
  stripe_webhook_secret?: string | null;
  byo_stripe_enabled?: boolean;
}

export async function GetOrganizations(): Promise<{ status: boolean; data: Organization[] }> {
  try {
    const response = await api.get('/organizations');
    const data = response.data;
    return data;
  } catch (error) {
    console.error('Failed to fetch organizations:', error);
    throw error;
  }
}

export async function CreateOrganization(payload: OrganizationPayload): Promise<{ status: boolean; message: string; data: Organization }> {
  const response = await api.post('/organizations', payload);
  const data = response.data;
  if (data.status !== true) {
    const error = new Error(data.message || 'Request failed');
    (error as FetchErrors).errors = data.errors;
    throw error;
  }
  return data;
}

export async function UpdateOrganization(uuid: string, payload: Partial<OrganizationPayload>): Promise<{ status: boolean; message: string; data: Organization }> {
  const response = await api.post(`/organizations/${uuid}`, { ...payload, _method: 'PUT' });
  const data = response.data;
  if (data.status !== true) {
    const error = new Error(data.message || 'Request failed');
    (error as FetchErrors).errors = data.errors;
    throw error;
  }
  return data;
}

export async function UpdateOrganizationStripeKeys(uuid: string, payload: StripeKeysPayload): Promise<{ status: boolean; message: string; data?: any }> {
  try {
    const response = await api.patch(`/organizations/${uuid}/stripe-keys`, payload);
    const data = response.data;
    if (data.status !== true && data.success !== true) {
      const error = new Error(data.message || 'Request failed');
      (error as FetchErrors).errors = data.errors;
      throw error;
    }
    return data;
  } catch {
    // Fallback: If PATCH /stripe-keys endpoint isn't mounted separately, try PUT /organizations/:uuid
    const response = await api.post(`/organizations/${uuid}`, { ...payload, _method: 'PUT' });
    const data = response.data;
    if (data.status !== true && data.success !== true) {
      const err = new Error(data.message || 'Request failed');
      (err as FetchErrors).errors = data.errors;
      throw err;
    }
    return data;
  }
}

export async function DeleteOrganization(uuid: string): Promise<{ status: boolean; message: string }> {
  const response = await api.delete(`/organizations/${uuid}`);
  const data = response.data;
  if (data.status !== true) {
    throw new Error(data.message || 'Failed to delete organization');
  }
  return data;
}

// ─── Media Processing Jobs ──────────────────────────────────────────────────

export interface MediaJob {
  uuid: string;
  type: 'tour-file' | 'vendor-portfolio' | 'feature-sheet';
  status: 'processing' | 'failed' | string;
  context: string;
  created_at: string;
  filename: string;
  thumbnail: string | null;
  variants_count: number;
}

export async function GetMediaJobs(): Promise<{ status: boolean; data: MediaJob[] }> {
  try {
    const response = await api.get('/admin/media-jobs');
    return response.data;
  } catch (error) {
    console.error('Failed to fetch media jobs:', error);
    throw error;
  }
}

export async function RetryMediaJob(payload: { uuid: string; type: string }): Promise<{ status: boolean; message: string }> {
  try {
    const response = await api.post('/admin/media-jobs/retry', payload);
    return response.data;
  } catch (error) {
    console.error('Failed to retry media job:', error);
    throw error;
  }
}

// ─── Branding API ─────────────────────────────────────────────────────────────

export async function GetOrganizationBranding(uuid: string) {
  try {
    const response = await api.get(`organizations/${uuid}/branding`);
    return response.data;
  } catch (error) {
    console.error('Failed to fetch branding:', error);
    throw error;
  }
}

export async function UpdateOrganizationBranding(uuid: string, payload: FormData) {
  const response = await api.post(`organizations/${uuid}/branding`, payload, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  const data = response.data;

  // if (data.status !== true) {
  //   throw new Error(data.message || 'Failed to update branding');
  // }

  return data;
}

// ─── Tax Settings ─────────────────────────────────────────────────────────────
export * from "./tax-settings";

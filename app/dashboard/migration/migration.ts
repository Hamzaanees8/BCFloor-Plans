// Typed API client for Legacy Platform Data Migration Control Center

const getBaseUrl = () => (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');

function authHeaders(extra?: Record<string, string>): HeadersInit {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    return {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(extra || {}),
    };
}

async function handleJson<T>(res: Response): Promise<T> {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data?.message || `Request failed (${res.status})`);
    }
    return data as T;
}

export type MigrationPhase = 'agents' | 'vendors' | 'orders' | 'branding';
export type MigrationMode = 'dry_run' | 'execute';
export type BrandingScope = 'all' | 'agents' | 'vendors';

export interface PreflightData {
    ready: boolean;
    organization: { id: number; uuid: string; name: string; slug: string } | null;
    available_organizations?: { id: number; uuid: string; name: string; slug: string }[];
    source: {
        connection: string;
        driver: string;
        host: string;
        port: number | string;
        database: string;
        ssl_ca_configured: boolean;
        ssl_ca_exists: boolean;
        pdo_mysql_loaded: boolean;
        connected: boolean;
        latency_ms: number;
        error: string | null;
        detected_tables: string[];
        missing_required_tables: string[];
    };
    target: {
        driver: string;
        database: string;
        connected: boolean;
        latency_ms: number;
        error: string | null;
        counts: Record<string, number> | null;
    };
    legacy_counts: {
        agents_total: number;
        agents_active: number;
        agents_valid_bcrypt: number;
        agents_password_setup_needed: number;
        co_agent_links: number;
        vendors_total: number;
        vendors_active: number;
        service_vendor_links: number;
        services_total: number;
        options_total: number;
        future_vendor_breaks: number;
        future_jobs: number;
        future_orders: number;
        in_flight_orders: number;
        matterport_renewals: number;
        matterport_hostings: number;
        agents_with_avatar?: number;
        agents_with_branding?: number;
        vendors_with_avatar?: number;
    } | null;
    service_mapping_readiness: {
        total_discovered: number;
        verified: number;
        unverified_active: number;
        ready: boolean;
    };
    branding_source?: {
        legacy_api_base_url: string;
        legacy_s3_configured: boolean;
        target_media_disk: string;
    };
    cutoff: {
        launch_date: string;
        in_flight_days: number;
        in_flight_since: string;
    };
    warnings: string[];
    errors: string[];
}

export interface LegacyOptionMapping {
    id: number;
    legacy_option_id: number;
    legacy_option_title: string;
    legacy_sqft_from: number | null;
    legacy_sqft_to: number | null;
    legacy_price: string | number | null;
    new_product_option_id: number | null;
    is_verified: boolean;
}

export interface LegacyServiceMapping {
    id: number;
    legacy_service_id: number;
    legacy_service_uuid: string | null;
    legacy_service_name: string;
    legacy_service_type: string | null;
    legacy_service_model: string | null;
    vendor_usage_count: number;
    schedule_usage_count: number;
    mapping_action: 'map_to_service' | 'vendor_break' | 'ignore';
    new_service_id: number | null;
    is_verified: boolean;
    notes: string | null;
    option_mappings: LegacyOptionMapping[];
}

export interface TargetCatalogService {
    id: number;
    uuid: string;
    name: string;
    type: string | null;
    status: boolean;
    vendor_pay_type: string;
    vendor_price: number;
    vendor_sq_ft_rate: number | null;
    product_options: {
        id: number;
        uuid: string;
        title: string;
        amount: number;
        sq_ft_range: string | null;
        vendor_price: number;
    }[];
}

export interface MappingsResponse {
    mappings: LegacyServiceMapping[];
    target_catalog: TargetCatalogService[];
    summary: { total: number; verified: number; unverified_active: number };
}

export interface PreviewRecord {
    legacy_id: number;
    selection_token?: string;
    already_migrated?: boolean;
    mapped_new_id?: number | null;
    title: string;
    subtitle: string;
    legacy_raw: Record<string, any>;
    mapped_target: Record<string, any>;
    warnings: string[];
    validations: { status: 'ok' | 'warning' | 'error'; label: string }[];
}

export interface OrderDependencyPerson {
    legacy_id: number;
    name: string;
    email: string | null;
    other_roles?: string[];
}

export interface OrderMatchedExistingPerson {
    legacy_id: number;
    legacy_name: string;
    target_id: number;
    target_name: string;
    email: string;
}

export interface OrderDependencyService {
    legacy_service_id: number;
    name: string;
    reason: string;
}

export interface OrderDependenciesSummary {
    missing_agents: OrderDependencyPerson[];
    missing_vendors: OrderDependencyPerson[];
    matched_existing_agents?: OrderMatchedExistingPerson[];
    matched_existing_vendors?: OrderMatchedExistingPerson[];
    unmapped_services: OrderDependencyService[];
}

export interface MigrationRun {
    id: number;
    uuid: string;
    organization_id: number;
    phase: MigrationPhase;
    mode: MigrationMode;
    status: 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'rolling_back' | 'rolled_back';
    config_json: {
        launch_date: string;
        in_flight_days: number;
        include_active_matterport: boolean;
        batch_size: number;
        max_records?: number | null;
        selection_filter?: string;
        auto_migrate_dependencies?: boolean;
        auto_agent_ids?: number[];
        auto_vendor_ids?: number[];
    } | null;
    cursor_offset: number;
    current_stage: string | null;
    total_records: number;
    processed_records: number;
    created_count: number;
    updated_count: number;
    skipped_count: number;
    warning_count: number;
    error_count: number;
    summary_json: (Record<string, any> & { dependencies?: OrderDependenciesSummary }) | null;
    started_at: string | null;
    finished_at: string | null;
    rolled_back_at: string | null;
    created_at: string;
    initiated_by?: { first_name: string; last_name: string; email: string } | null;
    rolled_back_by?: { first_name: string; last_name: string; email: string } | null;
}

export interface RollbackPreview {
    can_rollback: boolean;
    reason?: string;
    tables: { table_name: string; to_delete: number; to_restore: number }[];
    total_items: number;
    dependent_runs: { id: number; uuid: string; phase: string; status: string; created_at: string; created_count: number; updated_count: number }[];
    requires_cascade?: boolean;
}

export interface MigrationLogItem {
    id: number;
    run_id: number;
    level: 'info' | 'warning' | 'error';
    entity_type: string | null;
    legacy_id: number | null;
    legacy_uuid: string | null;
    new_id: number | null;
    message: string;
    context_json: Record<string, any> | null;
    created_at: string;
}

export interface VerificationReport {
    passed: boolean;
    verified_at: string;
    checks: {
        key: string;
        label: string;
        passed: boolean;
        warning: boolean;
        expected: number;
        actual: number;
        detail: string;
    }[];
}

export const MigrationApi = {
    async preflight(orgId: number | null, launchDate: string, inFlightDays: number): Promise<PreflightData> {
        const params = new URLSearchParams({
            launch_date: launchDate,
            in_flight_days: String(inFlightDays),
            ...(orgId ? { organization_id: String(orgId) } : {}),
        });
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/preflight?${params}`, { headers: authHeaders() });
        const json = await handleJson<{ data: PreflightData }>(res);
        return json.data;
    },

    async getMappings(orgId: number | null): Promise<MappingsResponse> {
        const params = orgId ? `?organization_id=${orgId}` : '';
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/mappings${params}`, { headers: authHeaders() });
        const json = await handleJson<{ data: MappingsResponse }>(res);
        return json.data;
    },

    async discoverMappings(orgId: number | null): Promise<{ message: string; data: MappingsResponse }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/mappings/discover`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ organization_id: orgId }),
        });
        return handleJson(res);
    },

    async saveMappings(orgId: number | null, mappings: LegacyServiceMapping[]): Promise<{ message: string; data: MappingsResponse }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/mappings`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify({ organization_id: orgId, mappings }),
        });
        return handleJson(res);
    },

    async exportMappings(orgId: number | null): Promise<any> {
        const params = orgId ? `?organization_id=${orgId}` : '';
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/mappings/export${params}`, { headers: authHeaders() });
        return handleJson(res);
    },

    async importMappings(orgId: number | null, payload: any): Promise<{ message: string; data: MappingsResponse }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/mappings/import`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ ...payload, organization_id: orgId }),
        });
        return handleJson(res);
    },

    async preview(
        orgId: number | null,
        phase: MigrationPhase,
        limit: number,
        search: string,
        launchDate: string,
        inFlightDays: number,
        legacyApiBaseUrl?: string
    ): Promise<PreviewRecord[]> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/preview`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({
                organization_id: orgId,
                phase,
                limit,
                search: search || undefined,
                launch_date: launchDate,
                in_flight_days: inFlightDays,
                ...(legacyApiBaseUrl ? { legacy_api_base_url: legacyApiBaseUrl } : {}),
            }),
        });
        const json = await handleJson<{ data: PreviewRecord[] }>(res);
        return json.data;
    },

    async listRuns(orgId: number | null): Promise<MigrationRun[]> {
        const params = orgId ? `?organization_id=${orgId}` : '';
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs${params}`, { headers: authHeaders() });
        const json = await handleJson<{ data: MigrationRun[] }>(res);
        return json.data;
    },

    async startRun(payload: {
        organization_id: number | null;
        phase: MigrationPhase;
        mode: MigrationMode;
        launch_date: string;
        in_flight_days: number;
        include_active_matterport: boolean;
        batch_size: number;
        branding_scope?: BrandingScope;
        legacy_api_base_url?: string;
        overwrite_existing?: boolean;
        max_records?: number | null;
        selection_filter?: string;
        auto_migrate_dependencies?: boolean;
    }): Promise<MigrationRun> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(payload),
        });
        const json = await handleJson<{ data: MigrationRun }>(res);
        return json.data;
    },

    async processChunk(uuid: string): Promise<MigrationRun> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs/${uuid}/process-chunk`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: MigrationRun }>(res);
        return json.data;
    },

    async cancelRun(uuid: string): Promise<MigrationRun> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs/${uuid}/cancel`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: MigrationRun }>(res);
        return json.data;
    },

    async rollbackPreview(uuid: string): Promise<RollbackPreview> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs/${uuid}/rollback-preview`, { headers: authHeaders() });
        const json = await handleJson<{ data: RollbackPreview }>(res);
        return json.data;
    },

    async executeRollback(uuid: string, cascade: boolean): Promise<{ message: string; deleted_count: number; restored_count: number; residuals: number }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs/${uuid}/rollback`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ cascade }),
        });
        const json = await handleJson<{ data: any }>(res);
        return json.data;
    },

    async getLogs(uuid: string, params: { level?: string; entity_type?: string; search?: string; page?: number; per_page?: number; sort?: 'latest' | 'severity' }): Promise<{ data: MigrationLogItem[]; current_page: number; last_page: number; total: number }> {
        const qs = new URLSearchParams();
        if (params.level && params.level !== 'all') qs.set('level', params.level);
        if (params.entity_type) qs.set('entity_type', params.entity_type);
        if (params.search) qs.set('search', params.search);
        if (params.sort) qs.set('sort', params.sort);
        qs.set('page', String(params.page || 1));
        qs.set('per_page', String(params.per_page || 50));
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs/${uuid}/logs?${qs}`, { headers: authHeaders() });
        const json = await handleJson<{ data: any }>(res);
        return json.data;
    },

    async downloadLogs(uuid: string, format: 'csv' | 'json'): Promise<void> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/runs/${uuid}/logs?format=${format}`, { headers: authHeaders() });
        if (!res.ok) throw new Error('Failed to export logs');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `migration_logs_${uuid.slice(0, 8)}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
    },

    async verify(orgId: number | null, launchDate: string, inFlightDays: number): Promise<VerificationReport> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/verify`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ organization_id: orgId, launch_date: launchDate, in_flight_days: inFlightDays }),
        });
        const json = await handleJson<{ data: VerificationReport }>(res);
        return json.data;
    },
};

export type AnnouncementAudience = 'agents' | 'vendors';
export type AnnouncementScope = 'migrated_only' | 'all_active' | 'selected';

export interface AnnouncementSettings {
    min_chunk_size: number;
    max_chunk_size: number;
    min_delay_minutes: number;
    max_delay_minutes: number;
    per_email_jitter_min_sec: number;
    per_email_jitter_max_sec: number;
    max_per_hour: number;
    max_per_day: number;
    auto_pause_consecutive_failures: number;
    send_window_start: string;
    send_window_end: string;
    timezone: string;
    portal_base_url?: string;
}

export interface AnnouncementTemplateItem {
    uuid: string;
    subject: string;
    content: string;
    updated_at: string | null;
}

export interface AnnouncementSampleRecipient {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    company_name?: string | null;
    requires_password_setup?: boolean;
    is_legacy_migrated?: boolean;
}

export interface AnnouncementTemplatesResponse {
    templates: Record<AnnouncementAudience, AnnouncementTemplateItem>;
    stats: {
        agents_migrated: number;
        agents_all_active: number;
        agents_already_announced: number;
        vendors_migrated: number;
        vendors_all_active: number;
        vendors_already_announced: number;
    };
    sample_recipients: Record<AnnouncementAudience, AnnouncementSampleRecipient[]>;
    available_tags: { tag: string; label: string; group: string }[];
    default_settings: AnnouncementSettings;
    organization: {
        id: number;
        name: string;
        logo: string | null;
        primary_color: string;
        email: string;
        phone: string | null;
        is_whitelabel: boolean;
        portal_url: string;
    };
}

export interface AnnouncementCampaign {
    id: number;
    uuid: string;
    organization_id: number;
    audience: AnnouncementAudience;
    status: 'draft' | 'running' | 'paused' | 'auto_paused' | 'completed' | 'cancelled';
    subject: string;
    body_html: string;
    from_name: string | null;
    reply_to: string | null;
    recipient_scope: AnnouncementScope;
    skip_previously_announced: boolean;
    settings_json: AnnouncementSettings;
    total_recipients: number;
    sent_count: number;
    failed_count: number;
    skipped_count: number;
    pending_count?: number;
    consecutive_failures: number;
    batches_completed: number;
    last_batch_size: number;
    last_batch_at: string | null;
    next_batch_at: string | null;
    pause_reason: string | null;
    started_at: string | null;
    finished_at: string | null;
    created_at: string;
}

export interface AnnouncementRecipientItem {
    id: number;
    recipient_type: 'agent' | 'vendor';
    recipient_id: number;
    email: string;
    name: string | null;
    company_name: string | null;
    requires_password_setup: boolean;
    status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped';
    batch_number: number | null;
    attempts: number;
    sent_at: string | null;
    error_message: string | null;
}

export const AnnouncementApi = {
    async getTemplates(orgId: number | null): Promise<AnnouncementTemplatesResponse> {
        const params = orgId ? `?organization_id=${orgId}` : '';
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/templates${params}`, {
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: AnnouncementTemplatesResponse }>(res);
        return json.data;
    },

    async saveTemplate(
        orgId: number | null,
        audience: AnnouncementAudience,
        payload: { subject: string; content: string }
    ): Promise<{ message: string; data: AnnouncementTemplateItem }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/templates/${audience}`, {
            method: 'PUT',
            headers: authHeaders(),
            body: JSON.stringify({ ...payload, organization_id: orgId }),
        });
        return handleJson(res);
    },

    async preview(payload: {
        organization_id: number | null;
        audience: AnnouncementAudience;
        subject: string;
        content: string;
        sample_recipient_id?: number | null;
        portal_base_url?: string;
    }): Promise<{ subject: string; html: string; sample_recipient: { id: number | null; name: string; email: string; requires_password_setup: boolean } }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/preview`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(payload),
        });
        const json = await handleJson<{ data: any }>(res);
        return json.data;
    },

    async sendTest(payload: {
        organization_id: number | null;
        audience: AnnouncementAudience;
        subject: string;
        content: string;
        test_email: string;
        sample_recipient_id?: number | null;
        portal_base_url?: string;
        reply_to?: string;
    }): Promise<{ message: string }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/send-test`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(payload),
        });
        return handleJson(res);
    },

    async listCampaigns(orgId: number | null): Promise<AnnouncementCampaign[]> {
        const params = orgId ? `?organization_id=${orgId}` : '';
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns${params}`, {
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: AnnouncementCampaign[] }>(res);
        return json.data;
    },

    async startCampaign(payload: {
        organization_id: number | null;
        audience: AnnouncementAudience;
        subject: string;
        body_html: string;
        recipient_scope: AnnouncementScope;
        skip_previously_announced: boolean;
        selection_filter?: string;
        max_records?: number | null;
        reply_to?: string;
        settings: AnnouncementSettings;
    }): Promise<{ message: string; data: AnnouncementCampaign }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(payload),
        });
        return handleJson(res);
    },

    async pause(uuid: string): Promise<AnnouncementCampaign> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns/${uuid}/pause`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: AnnouncementCampaign }>(res);
        return json.data;
    },

    async resume(uuid: string): Promise<AnnouncementCampaign> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns/${uuid}/resume`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: AnnouncementCampaign }>(res);
        return json.data;
    },

    async cancel(uuid: string): Promise<AnnouncementCampaign> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns/${uuid}/cancel`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: AnnouncementCampaign }>(res);
        return json.data;
    },

    async retryFailed(uuid: string): Promise<AnnouncementCampaign> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns/${uuid}/retry-failed`, {
            method: 'POST',
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: AnnouncementCampaign }>(res);
        return json.data;
    },

    async sendNextBatch(uuid: string): Promise<{ message: string; data: { result: any; campaign: AnnouncementCampaign } }> {
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns/${uuid}/send-next-batch`, {
            method: 'POST',
            headers: authHeaders(),
        });
        return handleJson(res);
    },

    async getRecipients(
        uuid: string,
        params: { status?: string; search?: string; page?: number; per_page?: number }
    ): Promise<{ data: AnnouncementRecipientItem[]; current_page: number; last_page: number; total: number }> {
        const qs = new URLSearchParams();
        if (params.status && params.status !== 'all') qs.set('status', params.status);
        if (params.search) qs.set('search', params.search);
        qs.set('page', String(params.page || 1));
        qs.set('per_page', String(params.per_page || 20));
        const res = await fetch(`${getBaseUrl()}/admin/legacy-migration/announcements/campaigns/${uuid}/recipients?${qs}`, {
            headers: authHeaders(),
        });
        const json = await handleJson<{ data: any }>(res);
        return json.data;
    },
};

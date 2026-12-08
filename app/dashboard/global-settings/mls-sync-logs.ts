import { api } from "@/lib/api";

export interface MlsUploadedFile {
    tour_file_id: number;
    remote_path: string | null;
    bytes: number | null;
    width: number | null;
    height: number | null;
}

export interface MlsFailedFile {
    tour_file_id: number;
    reason: string;
}

export interface MlsSyncLog {
    uuid: string;
    mls_number: string;
    tour_id?: number | null;
    order_id?: number | null;
    property_id?: number | null;
    property_address?: string | null;
    triggered_by_type: string;
    triggered_by_name: string;
    triggered_by_id: number;
    ip_address?: string | null;
    status: "completed" | "partial" | "failed";
    uploaded_count: number;
    failed_count: number;
    uploaded_files: MlsUploadedFile[];
    failed_files: MlsFailedFile[];
    virtual_tour_synced: boolean;
    virtual_tour_urls: string[];
    error_message?: string | null;
    created_at: string;
}

export interface TourMlsSyncLog {
    uuid: string;
    mls_number: string;
    status: "completed" | "partial" | "failed";
    uploaded_count: number;
    failed_count: number;
    virtual_tour_synced: boolean;
    uploaded_files: Array<{ remote_path: string | null }>;
    created_at: string;
    triggered_by_name?: string;
    triggered_by_type?: string;
}

export const GetMlsSyncLogs = async (params?: {
    status?: string;
    mls_number?: string;
    limit?: number;
}) => {
    const queryParams = new URLSearchParams();
    if (params?.status && params.status !== "all") {
        queryParams.append("status", params.status);
    }
    if (params?.mls_number && params.mls_number.trim() !== "") {
        queryParams.append("mls_number", params.mls_number.trim());
    }
    if (params?.limit) {
        queryParams.append("limit", params.limit.toString());
    }

    const queryString = queryParams.toString();
    const url = queryString ? `/mls/sync-logs?${queryString}` : "/mls/sync-logs";

    const response = await api.get(url);
    return response.data;
};

export const GetMlsSyncLog = async (uuid: string) => {
    const response = await api.get(`/mls/sync-logs/${uuid}`);
    return response.data;
};

export const GetTourMlsSyncLogs = async (tourId: string) => {
    const response = await api.get(`/tours/${tourId}/mls-sync-logs`);
    return response.data;
};

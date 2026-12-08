"use client";
import React, { useState, useEffect, useCallback } from "react";
import { DataTable } from "@/components/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import { RefreshCcw, Eye, Search } from "lucide-react";
import { toast } from "sonner";
import { useAppContext } from "@/app/context/AppContext";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import { GetMlsSyncLogs, MlsSyncLog } from "@/app/dashboard/global-settings/mls-sync-logs";
import { DateTime } from "luxon";
import { Badge } from "@/components/ui/badge";
import { Button } from "./ui/button";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

const formatBytes = (bytes?: number | null): string => {
    if (!bytes || bytes <= 0) return "N/A";
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
};

const MlsSyncLogsSettings = () => {
    const { userType } = useAppContext();
    const { appliedSettings } = useWhiteLabel();
    const role = (userType as string) || "admin";
    const roleSettings = appliedSettings[role as keyof typeof appliedSettings] || appliedSettings["admin"];

    const [logs, setLogs] = useState<MlsSyncLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [mlsSearch, setMlsSearch] = useState("");
    const [selectedLog, setSelectedLog] = useState<MlsSyncLog | null>(null);
    const [openDetails, setOpenDetails] = useState(false);

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await GetMlsSyncLogs({
                status: statusFilter === "all" ? undefined : statusFilter,
                mls_number: mlsSearch.trim() || undefined,
            });
            if (res.success && Array.isArray(res.data)) {
                setLogs(res.data);
            } else {
                setLogs([]);
            }
        } catch (err) {
            console.error(err);
            toast.error("Failed to load MLS sync logs");
        } finally {
            setLoading(false);
        }
    }, [statusFilter, mlsSearch]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "completed":
                return <Badge className="bg-green-500 hover:bg-green-600 text-white border-none">COMPLETED</Badge>;
            case "partial":
                return <Badge className="bg-amber-500 hover:bg-amber-600 text-white border-none">PARTIAL</Badge>;
            case "failed":
                return <Badge className="bg-red-500 hover:bg-red-600 text-white border-none">FAILED</Badge>;
            default:
                return <Badge className="bg-gray-500 hover:bg-gray-600 text-white border-none">{status?.toUpperCase() || "N/A"}</Badge>;
        }
    };

    const columns: ColumnDef<MlsSyncLog>[] = [
        {
            accessorKey: "created_at",
            header: "DATE/TIME",
            cell: ({ row }) => {
                const dateStr = row.getValue("created_at") as string;
                return (
                    <div className="text-[#666666] whitespace-nowrap">
                        {dateStr ? DateTime.fromISO(dateStr).toFormat("LLL dd, yyyy HH:mm") : "N/A"}
                    </div>
                );
            },
        },
        {
            accessorKey: "mls_number",
            header: "MLS #",
            cell: ({ row }) => (
                <div className="text-[#424242] font-semibold">
                    {row.getValue("mls_number") || "N/A"}
                </div>
            ),
        },
        {
            accessorKey: "property_address",
            header: "PROPERTY",
            cell: ({ row }) => {
                const addr = row.getValue("property_address") as string | null;
                return (
                    <div className="text-[#666666] truncate max-w-[180px]" title={addr || undefined}>
                        {addr || (row.original.order_id ? `Order #${row.original.order_id}` : "N/A")}
                    </div>
                );
            },
        },
        {
            accessorKey: "triggered_by_name",
            header: "TRIGGERED BY",
            cell: ({ row }) => {
                const log = row.original;
                return (
                    <div className="text-[#666666] text-xs leading-tight">
                        <div className="font-medium text-[#424242]">
                            {log.triggered_by_name} ({log.triggered_by_type})
                        </div>
                        {log.ip_address && <div className="text-[#999999]">{log.ip_address}</div>}
                    </div>
                );
            },
        },
        {
            id: "photos",
            header: "PHOTOS",
            cell: ({ row }) => {
                const log = row.original;
                return (
                    <div className="text-[#666666] whitespace-nowrap">
                        <span className="text-green-600 font-medium">{log.uploaded_count} uploaded</span>
                        {log.failed_count > 0 && (
                            <span className="text-red-500 font-medium"> / {log.failed_count} failed</span>
                        )}
                    </div>
                );
            },
        },
        {
            accessorKey: "virtual_tour_synced",
            header: "VIRTUAL TOUR",
            cell: ({ row }) => (
                <div className="text-[#666666]">
                    {row.getValue("virtual_tour_synced") ? "Yes" : "No"}
                </div>
            ),
        },
        {
            accessorKey: "status",
            header: "STATUS",
            cell: ({ row }) => getStatusBadge(row.getValue("status") as string),
        },
        {
            id: "actions",
            header: "ACTIONS",
            cell: ({ row }) => {
                const log = row.original;
                return (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="flex items-center gap-1 text-[#4290E9] hover:text-[#4290E9] hover:bg-blue-50 px-2"
                        onClick={() => {
                            setSelectedLog(log);
                            setOpenDetails(true);
                        }}
                    >
                        <Eye className="w-4 h-4" />
                        View
                    </Button>
                );
            },
        },
    ];

    return (
        <div className="w-full flex-col flex rounded-lg">
            <div
                className="flex flex-wrap items-center justify-between gap-3 w-full pb-4 px-4 py-4"
                style={{ backgroundColor: `color-mix(in srgb, ${roleSettings.pageBg}, black 10%)` }}
            >
                <div className="flex flex-wrap items-center gap-3">
                    <p className={`text-[18px] font-semibold uppercase ${userType === "admin" ? "text-[#4290E9]" : "text-[#6BAE41]"}`}>
                        MLS SYNC LOGS
                    </p>
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                            value={mlsSearch}
                            onChange={(e) => setMlsSearch(e.target.value.toUpperCase())}
                            placeholder="Search MLS # (e.g. R2603430)"
                            className="w-[210px] bg-white border-none h-8 pl-8 text-[#555] text-sm"
                        />
                    </div>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-[160px] bg-white border-none h-8 text-[#555]">
                            <SelectValue placeholder="Filter by status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Statuses</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                            <SelectItem value="partial">Partial</SelectItem>
                            <SelectItem value="failed">Failed</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div
                    onClick={fetchLogs}
                    className="flex items-center gap-x-[10px] cursor-pointer group"
                >
                    <p className={`text-base font-semibold font-raleway ${userType === "admin" ? "text-[#4290E9]" : "text-[#6BAE41]"}`}>
                        Refresh
                    </p>
                    <RefreshCcw className={`w-[18px] h-[18px] ${userType === "admin" ? "text-[#4290E9]" : "text-[#6BAE41]"} group-hover:rotate-180 transition-transform duration-500`} />
                </div>
            </div>

            <div className="w-full mt-4">
                <DataTable
                    data={logs}
                    columns={columns}
                    loading={loading}
                    error={false}
                    dataName="MLS Sync Logs"
                    userType={userType}
                />
            </div>

            <Dialog open={openDetails} onOpenChange={setOpenDetails}>
                <DialogContent className="sm:max-w-[650px] max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>MLS Sync Audit Details</DialogTitle>
                    </DialogHeader>
                    {selectedLog && (
                        <div className="flex flex-col gap-4 mt-2 text-black text-sm">
                            <div className="grid grid-cols-2 gap-2">
                                <div className="font-semibold text-gray-500">MLS Number:</div>
                                <div className="font-semibold">{selectedLog.mls_number}</div>

                                <div className="font-semibold text-gray-500">Status:</div>
                                <div>{getStatusBadge(selectedLog.status)}</div>

                                <div className="font-semibold text-gray-500">Property:</div>
                                <div>{selectedLog.property_address || (selectedLog.order_id ? `Order #${selectedLog.order_id}` : "N/A")}</div>

                                <div className="font-semibold text-gray-500">Triggered By:</div>
                                <div>{selectedLog.triggered_by_name} ({selectedLog.triggered_by_type})</div>

                                <div className="font-semibold text-gray-500">IP Address:</div>
                                <div>{selectedLog.ip_address || "N/A"}</div>

                                <div className="font-semibold text-gray-500">Date/Time:</div>
                                <div>
                                    {selectedLog.created_at
                                        ? DateTime.fromISO(selectedLog.created_at).toFormat("LLL dd, yyyy HH:mm:ss")
                                        : "N/A"}
                                </div>
                            </div>

                            {selectedLog.uploaded_files && selectedLog.uploaded_files.length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                    <div className="font-semibold text-gray-500">
                                        Uploaded Photos ({selectedLog.uploaded_files.length})
                                    </div>
                                    <div className="border rounded bg-gray-50 p-2.5 max-h-[180px] overflow-y-auto space-y-1">
                                        {selectedLog.uploaded_files.map((file, idx) => (
                                            <div key={`${file.tour_file_id}-${idx}`} className="flex items-center justify-between text-xs border-b last:border-b-0 pb-1 last:pb-0">
                                                <span className="font-mono font-medium text-gray-800">{file.remote_path || `File #${file.tour_file_id}`}</span>
                                                <span className="text-gray-500">
                                                    {file.width && file.height ? `${file.width}×${file.height}` : "N/A"} · {formatBytes(file.bytes)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {selectedLog.failed_files && selectedLog.failed_files.length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                    <div className="font-semibold text-red-600">
                                        Rejected / Failed Photos ({selectedLog.failed_files.length})
                                    </div>
                                    <div className="border border-red-100 rounded bg-red-50 p-2.5 max-h-[150px] overflow-y-auto space-y-1">
                                        {selectedLog.failed_files.map((item, idx) => (
                                            <div key={`${item.tour_file_id}-${idx}`} className="text-xs text-red-700">
                                                <span className="font-semibold">File #{item.tour_file_id}:</span> {item.reason}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {selectedLog.virtual_tour_urls && selectedLog.virtual_tour_urls.length > 0 && (
                                <div className="flex flex-col gap-1.5">
                                    <div className="font-semibold text-gray-500">
                                        Virtual Tour URLs ({selectedLog.mls_number}.txt)
                                    </div>
                                    <div className="border rounded bg-gray-50 p-2.5 space-y-1 text-xs break-all">
                                        {selectedLog.virtual_tour_urls.map((url, idx) => (
                                            <div key={idx} className="text-blue-700">{url}</div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {selectedLog.error_message && (
                                <div className="flex flex-col gap-1">
                                    <div className="font-semibold text-gray-500">Error Message:</div>
                                    <div className="text-xs bg-red-50 text-red-600 p-3 rounded border border-red-100 whitespace-pre-wrap break-words">
                                        {selectedLog.error_message}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default MlsSyncLogsSettings;

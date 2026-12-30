"use client";
import React, { useState, useEffect, useCallback } from "react";
import { DataTable } from "@/components/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import { RefreshCcw, Eye, RotateCcw, Copy, Check, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useAppContext } from "@/app/context/AppContext";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import { GetQbSyncLog, GetQbSyncLogs, QbSyncLog, QbSyncLogDetail, RetryQbSyncLog } from "@/app/dashboard/global-settings/qb-sync-logs";
import { DateTime } from "luxon";
import { Badge } from "@/components/ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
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

const QbSyncLogsSettings = () => {
    const { userType } = useAppContext();
    const { appliedSettings } = useWhiteLabel();
    const role = (userType as string) || 'admin';
    const roleSettings = appliedSettings[role as keyof typeof appliedSettings] || appliedSettings['admin'];

    const [logs, setLogs] = useState<QbSyncLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [searchInput, setSearchInput] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedLog, setSelectedLog] = useState<QbSyncLogDetail | null>(null);
    const [openDetails, setOpenDetails] = useState(false);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [copiedField, setCopiedField] = useState<'payload' | 'response' | null>(null);
    const [retrying, setRetrying] = useState<string | null>(null);

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await GetQbSyncLogs({
                status: statusFilter === "all" ? undefined : statusFilter,
                search: searchQuery.trim() || undefined,
            });
            if (res.success && res.data) {
                setLogs(res.data);
            } else {
                setLogs([]);
            }
        } catch (err) {
            console.error(err);
            toast.error("Failed to load QB sync logs");
        } finally {
            setLoading(false);
        }
    }, [statusFilter, searchQuery]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchQuery(searchInput);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleViewDetails = async (log: QbSyncLog) => {
        setSelectedLog(log);
        setOpenDetails(true);
        setLoadingDetail(true);
        setCopiedField(null);
        try {
            const res = await GetQbSyncLog(log.uuid);
            if (res.success && res.data) {
                setSelectedLog(res.data);
            }
        } catch (err) {
            console.error(err);
            toast.error("Failed to load full sync log details");
        } finally {
            setLoadingDetail(false);
        }
    };

    const handleCopyJson = async (data: unknown, field: 'payload' | 'response') => {
        try {
            await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
            setCopiedField(field);
            toast.success(field === 'payload' ? "Payload copied to clipboard" : "Response copied to clipboard");
            setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
        } catch (err) {
            console.error(err);
            toast.error("Failed to copy to clipboard");
        }
    };

    const handleRetry = async (uuid: string, isResync = false) => {
        setRetrying(uuid);
        try {
            const res = await RetryQbSyncLog(uuid);
            if (res.success) {
                toast.success(isResync ? "Re-sync completed successfully" : "Retry completed successfully");
                fetchLogs();
            } else {
                toast.error(res.message || (isResync ? "Failed to re-sync" : "Failed to retry sync"));
            }
        } catch (err) {
            console.error(err);
            toast.error(isResync ? "Error occurred while re-syncing" : "Error occurred while retrying");
        } finally {
            setRetrying(null);
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'success':
                return <Badge className="bg-green-500 hover:bg-green-600 text-white border-none">SUCCESS</Badge>;
            case 'failed':
                return <Badge className="bg-red-500 hover:bg-red-600 text-white border-none">FAILED</Badge>;
            case 'pending':
                return <Badge className="bg-amber-500 hover:bg-amber-600 text-white border-none">PENDING</Badge>;
            default:
                return <Badge className="bg-gray-500 hover:bg-gray-600 text-white border-none">{status?.toUpperCase() || 'N/A'}</Badge>;
        }
    };

    const formatEntityType = (type: string) => {
        if (!type) return "N/A";
        return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
    };

    const columns: ColumnDef<QbSyncLog>[] = [
        {
            accessorKey: "created_at",
            header: "DATE/TIME",
            cell: ({ row }) => {
                const dateStr = row.getValue("created_at") as string;
                return (
                    <div className="text-[#666666]">
                        {dateStr ? DateTime.fromISO(dateStr).toFormat("LLL dd, yyyy HH:mm") : "N/A"}
                    </div>
                );
            },
        },
        {
            accessorKey: "entity_type",
            header: "ENTITY TYPE",
            cell: ({ row }) => <div className="text-[#666666] font-medium">{formatEntityType(row.getValue("entity_type") as string)}</div>,
        },
        {
            accessorKey: "entity_id",
            header: "ENTITY ID",
            cell: ({ row }) => <div className="text-[#666666]">{row.getValue("entity_id") || "N/A"}</div>,
        },
        {
            accessorKey: "action",
            header: "ACTION",
            cell: ({ row }) => <div className="text-[#666666]">{row.getValue("action") || "N/A"}</div>,
        },
        {
            accessorKey: "qb_doc_number",
            header: "QB DOC#",
            cell: ({ row }) => <div className="text-[#666666]">{row.getValue("qb_doc_number") || "N/A"}</div>,
        },
        {
            accessorKey: "status",
            header: "STATUS",
            cell: ({ row }) => getStatusBadge(row.getValue("status") as string),
        },
        {
            accessorKey: "attempts",
            header: "ATTEMPTS",
            cell: ({ row }) => <div className="text-[#666666] text-center">{row.getValue("attempts") || 0}</div>,
        },
        {
            accessorKey: "error_message",
            header: "ERROR",
            cell: ({ row }) => {
                const errorMsg = row.getValue("error_message") as string;
                return <div className="text-[#666666] truncate max-w-[150px]" title={errorMsg}>{errorMsg || "None"}</div>;
            },
        },
        {
            id: "actions",
            header: "ACTIONS",
            cell: ({ row }) => {
                const log = row.original;
                return (
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="flex items-center gap-1 text-[#4290E9] hover:text-[#4290E9] hover:bg-blue-50 px-2"
                            onClick={() => handleViewDetails(log)}
                        >
                            <Eye className="w-4 h-4" />
                            View
                        </Button>
                        {log.status === 'failed' && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="flex items-center gap-1 text-orange-500 hover:text-orange-600 hover:bg-orange-50 px-2"
                                onClick={() => handleRetry(log.uuid, false)}
                                disabled={retrying === log.uuid}
                            >
                                <RotateCcw className={`w-4 h-4 ${retrying === log.uuid ? 'animate-spin' : ''}`} />
                                Retry
                            </Button>
                        )}
                        {log.status === 'success' && log.entity_type === 'invoice' && log.action !== 'refund' && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="flex items-center gap-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2"
                                onClick={() => handleRetry(log.uuid, true)}
                                disabled={retrying === log.uuid}
                            >
                                <RefreshCcw className={`w-4 h-4 ${retrying === log.uuid ? 'animate-spin' : ''}`} />
                                Re-sync
                            </Button>
                        )}
                    </div>
                );
            },
        },
    ];

    return (
        <div className="w-full flex-col flex rounded-lg">
            <div className="flex flex-wrap items-center justify-between gap-3 w-full pb-4 px-4 py-4" style={{ backgroundColor: `color-mix(in srgb, ${roleSettings.pageBg}, black 10%)` }}>
                <div className="flex flex-wrap items-center gap-3">
                    <p className={`text-[18px] font-semibold uppercase ${userType === "admin" ? "text-[#4290E9]" : "text-[#6BAE41]"}`}>QB SYNC LOGS</p>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-[150px] bg-white border-none h-8 text-[#555]">
                            <SelectValue placeholder="Filter by status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Statuses</SelectItem>
                            <SelectItem value="success">Success</SelectItem>
                            <SelectItem value="failed">Failed</SelectItem>
                            <SelectItem value="pending">Pending</SelectItem>
                        </SelectContent>
                    </Select>
                    <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 pointer-events-none" />
                        <Input
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    setSearchQuery(searchInput);
                                }
                            }}
                            placeholder="Search by Doc# or Entity ID..."
                            className="w-[240px] bg-white border-none h-8 pl-8 pr-7 text-sm text-[#555]"
                        />
                        {searchInput && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchInput("");
                                    setSearchQuery("");
                                }}
                                className="absolute right-2 text-gray-400 hover:text-gray-600"
                                aria-label="Clear search"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
                <div
                    onClick={fetchLogs}
                    className="flex items-center gap-x-[10px] cursor-pointer group"
                >
                    <p className={`text-base font-semibold font-raleway ${userType === "admin" ? "text-[#4290E9]" : "text-[#6BAE41]"}`}>Refresh</p>
                    <RefreshCcw className={`w-[18px] h-[18px] ${userType === "admin" ? "text-[#4290E9]" : "text-[#6BAE41]"} group-hover:rotate-180 transition-transform duration-500`} />
                </div>
            </div>
            <div className="w-full mt-4">
                <DataTable
                    data={logs}
                    columns={columns}
                    loading={loading}
                    error={false}
                    dataName="QB Sync Logs"
                    userType={userType}
                />
            </div>

            <Dialog open={openDetails} onOpenChange={setOpenDetails}>
                <DialogContent className="sm:max-w-[700px] max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Sync Log Details</DialogTitle>
                    </DialogHeader>
                    {selectedLog && (
                        <div className="flex flex-col gap-4 mt-4 text-black">
                            <div className="grid grid-cols-2 gap-2 text-sm">
                                <div className="font-semibold text-gray-500">Entity Type:</div>
                                <div>{formatEntityType(selectedLog.entity_type)}</div>
                                
                                <div className="font-semibold text-gray-500">Entity ID:</div>
                                <div className="break-all">{selectedLog.entity_id || "N/A"}</div>

                                {selectedLog.qb_doc_number && (
                                    <>
                                        <div className="font-semibold text-gray-500">QB Doc #:</div>
                                        <div className="break-all">{selectedLog.qb_doc_number}</div>
                                    </>
                                )}

                                {selectedLog.qb_entity_id && (
                                    <>
                                        <div className="font-semibold text-gray-500">QB Entity ID:</div>
                                        <div className="break-all">{selectedLog.qb_entity_id}</div>
                                    </>
                                )}
                                
                                <div className="font-semibold text-gray-500">Action:</div>
                                <div>{selectedLog.action || "N/A"}</div>
                                
                                <div className="font-semibold text-gray-500">Status:</div>
                                <div>{getStatusBadge(selectedLog.status)}</div>
                                
                                <div className="font-semibold text-gray-500">Attempts:</div>
                                <div>{selectedLog.attempts || 0}</div>
                                
                                <div className="font-semibold text-gray-500">Date/Time:</div>
                                <div>{selectedLog.created_at ? DateTime.fromISO(selectedLog.created_at).toFormat("LLL dd, yyyy HH:mm") : "N/A"}</div>
                            </div>
                            
                            {selectedLog.error_message && (
                                <div className="flex flex-col gap-1 mt-2">
                                    <div className="font-semibold text-sm text-gray-500">Error Message:</div>
                                    <div className="text-sm bg-red-50 text-red-600 p-3 rounded border border-red-100 max-h-[150px] overflow-y-auto whitespace-pre-wrap break-words">
                                        {selectedLog.error_message}
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-col gap-1 mt-2">
                                <div className="flex items-center justify-between">
                                    <div className="font-semibold text-sm text-gray-500">QB Request Payload:</div>
                                    {!loadingDetail && selectedLog.payload && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-7 px-2 text-xs gap-1"
                                            onClick={() => handleCopyJson(selectedLog.payload, 'payload')}
                                        >
                                            {copiedField === 'payload' ? (
                                                <>
                                                    <Check className="w-3.5 h-3.5 text-green-600" />
                                                    Copied
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="w-3.5 h-3.5" />
                                                    Copy JSON
                                                </>
                                            )}
                                        </Button>
                                    )}
                                </div>
                                {loadingDetail ? (
                                    <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 p-3 rounded border border-gray-200">
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Loading payload...
                                    </div>
                                ) : selectedLog.payload ? (
                                    <pre className="text-xs font-mono bg-slate-900 text-slate-100 p-3 rounded max-h-[260px] overflow-auto whitespace-pre-wrap break-all">
                                        {JSON.stringify(selectedLog.payload, null, 2)}
                                    </pre>
                                ) : (
                                    <div className="text-sm text-gray-500 bg-gray-50 p-3 rounded border border-gray-200 italic">
                                        No payload recorded for this log entry.
                                    </div>
                                )}
                            </div>

                            {!loadingDetail && selectedLog.response && (
                                <div className="flex flex-col gap-1 mt-2">
                                    <div className="flex items-center justify-between">
                                        <div className="font-semibold text-sm text-gray-500">QB Response:</div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-7 px-2 text-xs gap-1"
                                            onClick={() => handleCopyJson(selectedLog.response, 'response')}
                                        >
                                            {copiedField === 'response' ? (
                                                <>
                                                    <Check className="w-3.5 h-3.5 text-green-600" />
                                                    Copied
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="w-3.5 h-3.5" />
                                                    Copy JSON
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                    <pre className="text-xs font-mono bg-slate-900 text-slate-100 p-3 rounded max-h-[200px] overflow-auto whitespace-pre-wrap break-all">
                                        {JSON.stringify(selectedLog.response, null, 2)}
                                    </pre>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default QbSyncLogsSettings;

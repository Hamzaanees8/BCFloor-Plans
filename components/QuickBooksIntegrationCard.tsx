"use client";

import React, { useState, useMemo } from "react";
import { ChevronDown, ChevronUp, RefreshCw, Ban, RotateCcw, Send } from "lucide-react";
import { DateTime } from "luxon";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
    QbQueueItem,
    QbSyncQueueData,
    SyncSelectedQuickBookInvoices,
    SkipSelectedQuickBookInvoices,
    UnskipSelectedQuickBookInvoices,
} from "@/app/dashboard/global-settings/global-settings";

interface QuickBooksIntegrationCardProps {
    connected: boolean;
    isConnecting: boolean;
    isDisconnecting: boolean;
    isSyncingAll: boolean;
    queueInfo: QbSyncQueueData | null;
    userType: string;
    onConnect: () => void;
    onDisconnect: () => void;
    onSyncAll: () => void;
    onRefreshQueue: () => Promise<void>;
}

function formatMoney(amount: number, currency: string) {
    const num = Number.isFinite(amount) ? amount : 0;
    return `$${num.toFixed(2)} ${currency || "CAD"}`;
}

function formatDate(iso?: string | null) {
    if (!iso) return "—";
    const dt = DateTime.fromISO(iso);
    return dt.isValid ? dt.toFormat("LLL dd, yyyy") : "—";
}

function splitSelectionPayload(items: QbQueueItem[], selectedKeys: Set<string>) {
    const agent_invoice_uuids: string[] = [];
    const vendor_invoice_uuids: string[] = [];
    for (const item of items) {
        if (!selectedKeys.has(item.key)) continue;
        if (item.entity_type === "vendor_invoice") {
            vendor_invoice_uuids.push(item.uuid);
        } else {
            agent_invoice_uuids.push(item.uuid);
        }
    }
    return { agent_invoice_uuids, vendor_invoice_uuids };
}

export default function QuickBooksIntegrationCard({
    connected,
    isConnecting,
    isDisconnecting,
    isSyncingAll,
    queueInfo,
    userType,
    onConnect,
    onDisconnect,
    onSyncAll,
    onRefreshQueue,
}: QuickBooksIntegrationCardProps) {
    const [showQueue, setShowQueue] = useState(false);
    const [activeTab, setActiveTab] = useState<"pending" | "skipped">("pending");
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [isWorking, setIsWorking] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const pendingItems = useMemo(() => queueInfo?.pending_items ?? [], [queueInfo]);
    const skippedItems = useMemo(() => queueInfo?.skipped_items ?? [], [queueInfo]);
    const pendingCount = queueInfo?.pending_syncs ?? pendingItems.length;
    const skippedCount = queueInfo?.skipped_count ?? skippedItems.length;
    const syncedCount = queueInfo?.synced_count ?? 0;

    const currentItems = activeTab === "pending" ? pendingItems : skippedItems;
    const allSelected =
        currentItems.length > 0 && currentItems.every((item) => selectedKeys.has(item.key));

    const handleTabSwitch = (tab: "pending" | "skipped") => {
        setActiveTab(tab);
        setSelectedKeys(new Set());
    };

    const toggleItem = (key: string) => {
        setSelectedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (allSelected) {
            setSelectedKeys(new Set());
        } else {
            setSelectedKeys(new Set(currentItems.map((i) => i.key)));
        }
    };

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try {
            await onRefreshQueue();
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleSyncAllClick = () => {
        if (pendingCount > 1) {
            const ok = window.confirm(
                `Sync all ${pendingCount} pending invoice(s) to QuickBooks? Use "Review & Select Invoices" first if you want to skip old test orders.`
            );
            if (!ok) return;
        }
        onSyncAll();
    };

    const handleSyncSelected = async () => {
        const payload = splitSelectionPayload(currentItems, selectedKeys);
        const count = payload.agent_invoice_uuids.length + payload.vendor_invoice_uuids.length;
        if (count === 0) return;

        setIsWorking(true);
        try {
            const res = await SyncSelectedQuickBookInvoices(payload);
            if (res?.success) {
                toast.success(res.message || `Queued ${count} invoice(s) for QuickBooks sync.`);
                setSelectedKeys(new Set());
                await onRefreshQueue();
                setTimeout(() => {
                    onRefreshQueue().catch(() => {});
                }, 2000);
            } else {
                toast.error(res?.error || res?.message || "Failed to sync selected invoices.");
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.error || err?.response?.data?.message || "Failed to sync selected invoices.");
        } finally {
            setIsWorking(false);
        }
    };

    const handleSkipSelected = async () => {
        const payload = splitSelectionPayload(currentItems, selectedKeys);
        const count = payload.agent_invoice_uuids.length + payload.vendor_invoice_uuids.length;
        if (count === 0) return;

        setIsWorking(true);
        try {
            const res = await SkipSelectedQuickBookInvoices(payload);
            if (res?.success) {
                toast.success(res.message || `Excluded ${count} invoice(s) from QuickBooks sync.`);
                setSelectedKeys(new Set());
                await onRefreshQueue();
            } else {
                toast.error(res?.error || res?.message || "Failed to skip selected invoices.");
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.error || err?.response?.data?.message || "Failed to skip selected invoices.");
        } finally {
            setIsWorking(false);
        }
    };

    const handleUnskipSelected = async () => {
        const payload = splitSelectionPayload(currentItems, selectedKeys);
        const count = payload.agent_invoice_uuids.length + payload.vendor_invoice_uuids.length;
        if (count === 0) return;

        setIsWorking(true);
        try {
            const res = await UnskipSelectedQuickBookInvoices(payload);
            if (res?.success) {
                toast.success(res.message || `Restored ${count} invoice(s) to pending queue.`);
                setSelectedKeys(new Set());
                await onRefreshQueue();
            } else {
                toast.error(res?.error || res?.message || "Failed to restore selected invoices.");
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.error || err?.response?.data?.message || "Failed to restore selected invoices.");
        } finally {
            setIsWorking(false);
        }
    };

    if (!connected) {
        return (
            <Button
                onClick={onConnect}
                type="button"
                className={`${userType}-bg hover-${userType}-bg`}
            >
                {isConnecting ? "Connecting..." : "Connect Quick Book"}
            </Button>
        );
    }

    return (
        <div className="flex flex-col gap-4 p-4 border border-gray-200 rounded-lg bg-gray-50/50 w-full">
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="font-medium text-gray-900 text-sm">QuickBooks Connected</span>
                </div>
                <Button
                    onClick={onDisconnect}
                    type="button"
                    variant="outline"
                    disabled={isDisconnecting}
                    className="text-xs h-8 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                    {isDisconnecting ? "Disconnecting..." : "Disconnect"}
                </Button>
            </div>

            {/* Summary counts */}
            {queueInfo && (
                <div className="grid grid-cols-3 gap-2 border-t pt-3 text-xs">
                    <div className="bg-white border border-gray-200 rounded-md px-3 py-2">
                        <div className="text-gray-500">Synced</div>
                        <div className="text-sm font-semibold text-emerald-700">{syncedCount}</div>
                    </div>
                    <div className="bg-white border border-amber-200 rounded-md px-3 py-2">
                        <div className="text-gray-500">Pending</div>
                        <div className="text-sm font-semibold text-amber-600">{pendingCount}</div>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-md px-3 py-2">
                        <div className="text-gray-500">Skipped</div>
                        <div className="text-sm font-semibold text-gray-700">{skippedCount}</div>
                    </div>
                </div>
            )}

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowQueue((prev) => !prev)}
                    className="text-xs h-9 border-blue-200 text-blue-700 bg-white hover:bg-blue-50 flex-1 min-w-[200px]"
                >
                    {showQueue ? (
                        <ChevronUp className="w-3.5 h-3.5 mr-1.5" />
                    ) : (
                        <ChevronDown className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Review &amp; Select Invoices ({pendingCount})
                </Button>
                <Button
                    onClick={handleSyncAllClick}
                    type="button"
                    disabled={isSyncingAll || pendingCount === 0}
                    variant="outline"
                    className="text-xs h-9 border-gray-300 bg-white"
                >
                    {isSyncingAll ? "Syncing..." : "Sync All Pending"}
                </Button>
            </div>

            {/* Expandable Queue Panel */}
            {showQueue && (
                <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                    {/* Tabs + Refresh */}
                    <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200">
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => handleTabSwitch("pending")}
                                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                                    activeTab === "pending"
                                        ? "bg-white text-amber-700 border border-amber-200 shadow-sm"
                                        : "text-gray-600 hover:text-gray-900"
                                }`}
                            >
                                Pending ({pendingItems.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => handleTabSwitch("skipped")}
                                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                                    activeTab === "skipped"
                                        ? "bg-white text-gray-900 border border-gray-300 shadow-sm"
                                        : "text-gray-600 hover:text-gray-900"
                                }`}
                            >
                                Skipped ({skippedItems.length})
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={handleRefresh}
                            disabled={isRefreshing}
                            className="inline-flex items-center gap-1 text-[11px] text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-200/60"
                            title="Refresh queue"
                        >
                            <RefreshCw className={`w-3 h-3 ${isRefreshing ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                    </div>

                    {/* Select-all header */}
                    {currentItems.length > 0 && (
                        <div className="flex items-center justify-between px-3 py-1.5 bg-gray-50/50 border-b border-gray-100 text-[11px] text-gray-600">
                            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={allSelected}
                                    onChange={toggleSelectAll}
                                    className="rounded border-gray-300"
                                />
                                <span>
                                    Select all ({selectedKeys.size} of {currentItems.length} selected)
                                </span>
                            </label>
                            {activeTab === "pending" && (
                                <span className="text-gray-400">
                                    Skip excludes test orders without deleting them
                                </span>
                            )}
                        </div>
                    )}

                    {/* List */}
                    <div className="max-h-[320px] overflow-y-auto divide-y divide-gray-100">
                        {currentItems.length === 0 ? (
                            <div className="px-4 py-8 text-center text-xs text-gray-500">
                                {activeTab === "pending"
                                    ? "No pending invoices waiting to sync to QuickBooks."
                                    : "No skipped invoices."}
                            </div>
                        ) : (
                            currentItems.map((item) => {
                                const checked = selectedKeys.has(item.key);
                                const isVendor = item.entity_type === "vendor_invoice";
                                return (
                                    <label
                                        key={item.key}
                                        className={`flex items-start gap-3 px-3 py-2.5 cursor-pointer transition-colors ${
                                            checked ? "bg-blue-50/60" : "hover:bg-gray-50"
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleItem(item.key)}
                                            className="mt-1 rounded border-gray-300"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-mono font-semibold text-xs text-gray-900">
                                                    {item.invoice_number}
                                                </span>
                                                <span
                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                                        isVendor
                                                            ? "bg-purple-100 text-purple-800"
                                                            : "bg-blue-100 text-blue-800"
                                                    }`}
                                                >
                                                    {isVendor ? "Vendor Payout" : "Agent Invoice"}
                                                </span>
                                                {item.order_id ? (
                                                    <span className="text-[11px] text-gray-500">
                                                        Order #{item.order_id}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <div className="text-xs text-gray-700 mt-0.5 truncate">
                                                {item.recipient_name}
                                                {item.subtitle ? (
                                                    <span className="text-gray-400"> · {item.subtitle}</span>
                                                ) : null}
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <div className="text-xs font-semibold text-gray-900">
                                                {formatMoney(item.amount, item.currency)}
                                            </div>
                                            <div className="text-[11px] text-gray-500">
                                                {activeTab === "skipped" && item.skipped_at
                                                    ? `Skipped ${formatDate(item.skipped_at)}`
                                                    : formatDate(item.paid_at || item.created_at)}
                                            </div>
                                        </div>
                                    </label>
                                );
                            })
                        )}
                    </div>

                    {/* Action footer */}
                    {currentItems.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-gray-50 border-t border-gray-200">
                            {activeTab === "pending" ? (
                                <>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={selectedKeys.size === 0 || isWorking}
                                        onClick={handleSyncSelected}
                                        className="text-xs h-8 bg-[#6BAE41] hover:bg-[#5c9a35] text-white"
                                    >
                                        <Send className="w-3 h-3 mr-1.5" />
                                        Sync Selected ({selectedKeys.size})
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={selectedKeys.size === 0 || isWorking}
                                        onClick={handleSkipSelected}
                                        className="text-xs h-8 border-amber-300 text-amber-800 hover:bg-amber-50"
                                    >
                                        <Ban className="w-3 h-3 mr-1.5" />
                                        Skip / Exclude Selected ({selectedKeys.size})
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={selectedKeys.size === 0 || isWorking}
                                        onClick={handleUnskipSelected}
                                        className="text-xs h-8 border-gray-300 text-gray-800 hover:bg-gray-100"
                                    >
                                        <RotateCcw className="w-3 h-3 mr-1.5" />
                                        Restore to Pending ({selectedKeys.size})
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={selectedKeys.size === 0 || isWorking}
                                        onClick={handleSyncSelected}
                                        className="text-xs h-8 bg-[#6BAE41] hover:bg-[#5c9a35] text-white"
                                    >
                                        <Send className="w-3 h-3 mr-1.5" />
                                        Sync Selected Now ({selectedKeys.size})
                                    </Button>
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    BrandingScope,
    MigrationApi,
    MigrationLogItem,
    MigrationMode,
    MigrationPhase,
    MigrationRun,
    OrderDependenciesSummary,
} from '../migration';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    FileText,
    Layers,
    Loader2,
    Play,
    Square,
    TestTube2,
    UserPlus,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';

interface ExecutionMonitorTabProps {
    orgId: number | null;
    launchDate: string;
    inFlightDays: number;
    includeMatterport: boolean;
    setIncludeMatterport: (v: boolean) => void;
    batchSize: number;
    legacyApiBaseUrl: string;
    setLegacyApiBaseUrl: (v: string) => void;
    brandingScope: BrandingScope;
    setBrandingScope: (v: BrandingScope) => void;
    overwriteBranding: boolean;
    setOverwriteBranding: (v: boolean) => void;
    maxRecords: number | '';
    setMaxRecords: (v: number | '') => void;
    selectionFilter: string;
    setSelectionFilter: (v: string) => void;
    onRunUpdated: (run: MigrationRun) => void;
    onViewLogs: (runUuid: string) => void;
    onGoToHistory: () => void;
    onGoToMapping?: () => void;
}

const PHASES: { phase: MigrationPhase; title: string; desc: string }[] = [
    {
        phase: 'agents',
        title: 'Phase 1: Agents & Co-Agents',
        desc: 'Migrates active agents, branding company names, raw bcrypt passwords (or 1-click setup flag for OTP users), and Pass-2 bidirectional co-agent links. Fully independent of Services/Vendors/Orders.',
    },
    {
        phase: 'vendors',
        title: 'Phase 2: Vendors, Payouts & Time-Off',
        desc: 'Migrates vendors (skipping is_default=1), service-area polygons, 7-day work hours, mapped services using new payout defaults, and future REST_BREAK time-off.',
    },
    {
        phase: 'orders',
        title: 'Phase 3: Future & In-Flight Orders, Tour Links & Matterport',
        desc: 'Migrates properties, orders, areas, order_services (UUID vendor_id), order_slots (integer vendor_id), third-party tour_links, and Matterport renewals (zero media copy).',
    },
    {
        phase: 'branding',
        title: 'Phase 4: Branding, Logos & Avatars (Opt-In)',
        desc: 'Independently fetches and uploads agent headshots, brokerage logos, custom banners, and vendor avatars into S3 using the permanent legacy_id → new_id link. Rollback removes uploaded S3 files too.',
    },
];

const DIAGNOSTICS_PAGE_SIZE = 20;

export default function ExecutionMonitorTab({
    orgId,
    launchDate,
    inFlightDays,
    includeMatterport,
    setIncludeMatterport,
    batchSize,
    legacyApiBaseUrl,
    setLegacyApiBaseUrl,
    brandingScope,
    setBrandingScope,
    overwriteBranding,
    setOverwriteBranding,
    maxRecords,
    setMaxRecords,
    selectionFilter,
    setSelectionFilter,
    onRunUpdated,
    onViewLogs,
    onGoToHistory,
    onGoToMapping,
}: ExecutionMonitorTabProps) {
    const [activeRun, setActiveRun] = useState<MigrationRun | null>(null);
    const [isLooping, setIsLooping] = useState(false);
    const [autoMigrateDeps, setAutoMigrateDeps] = useState(false);
    const [ordersScope, setOrdersScope] = useState<'future_and_inflight' | 'future_only'>('future_and_inflight');
    const stopRef = useRef(false);

    // Bottom paginated diagnostics state (issues-first, 20/page + View More)
    const [diagLevel, setDiagLevel] = useState<'all' | 'error' | 'warning' | 'info'>('all');
    const [diagItems, setDiagItems] = useState<MigrationLogItem[]>([]);
    const [diagPage, setDiagPage] = useState(1);
    const [diagLastPage, setDiagLastPage] = useState(1);
    const [diagTotal, setDiagTotal] = useState(0);
    const [diagLoading, setDiagLoading] = useState(false);

    const loadDiagnostics = useCallback(
        async (
            run: MigrationRun,
            page: number,
            level: 'all' | 'error' | 'warning' | 'info',
            append: boolean
        ) => {
            setDiagLoading(true);
            try {
                const isOrderDryRun = run.phase === 'orders' && run.mode === 'dry_run';
                const res = await MigrationApi.getLogs(run.uuid, {
                    level: level === 'all' ? undefined : level,
                    entity_type: isOrderDryRun ? 'order_dry_run' : undefined,
                    page,
                    per_page: DIAGNOSTICS_PAGE_SIZE,
                    sort: 'severity',
                });
                setDiagItems((prev) => (append ? [...prev, ...(res.data || [])] : res.data || []));
                setDiagPage(res.current_page || page);
                setDiagLastPage(res.last_page || 1);
                setDiagTotal(res.total || 0);
            } catch (err: any) {
                toast.error(err.message || 'Failed to load run diagnostics');
            } finally {
                setDiagLoading(false);
            }
        },
        []
    );

    const activeRunUuid = activeRun?.uuid;
    const activeRunStatus = activeRun?.status;

    useEffect(() => {
        if (
            activeRun &&
            activeRunUuid &&
            activeRunStatus &&
            ['completed', 'failed', 'cancelled'].includes(activeRunStatus)
        ) {
            setDiagLevel('all');
            loadDiagnostics(activeRun, 1, 'all', false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeRunUuid, activeRunStatus]);

    const runPhase = async (phase: MigrationPhase, mode: MigrationMode) => {
        if (isLooping) return;
        stopRef.current = false;
        setIsLooping(true);
        setDiagItems([]);
        setDiagPage(1);
        setDiagLastPage(1);
        setDiagTotal(0);
        setDiagLevel('all');

        try {
            let run = await MigrationApi.startRun({
                organization_id: orgId,
                phase,
                mode,
                launch_date: launchDate,
                in_flight_days: phase === 'orders' && ordersScope === 'future_only' ? 0 : inFlightDays,
                include_active_matterport: includeMatterport,
                batch_size: phase === 'branding' ? Math.min(batchSize, 25) : batchSize,
                ...(phase === 'orders'
                    ? { auto_migrate_dependencies: autoMigrateDeps }
                    : {}),
                ...(phase === 'branding'
                    ? {
                          branding_scope: brandingScope,
                          legacy_api_base_url: legacyApiBaseUrl || undefined,
                          overwrite_existing: overwriteBranding,
                      }
                    : {}),
                ...(maxRecords !== '' && Number(maxRecords) > 0 ? { max_records: Number(maxRecords) } : {}),
                ...(selectionFilter.trim() !== '' ? { selection_filter: selectionFilter.trim() } : {}),
            });
            setActiveRun(run);
            onRunUpdated(run);

            while (!stopRef.current && !['completed', 'failed', 'cancelled', 'rolled_back'].includes(run.status)) {
                run = await MigrationApi.processChunk(run.uuid);
                setActiveRun(run);
                onRunUpdated(run);
            }

            if (run.status === 'completed' && mode === 'execute') {
                toast.success(`Migration for ${phase} completed!`);
            } else if (run.status === 'failed') {
                toast.error(`Run failed — check Diagnostics below or Error Logs.`);
            }
        } catch (err: any) {
            toast.error(err.message || 'Failed to start migration run');
        } finally {
            setIsLooping(false);
        }
    };

    const handleCancel = async () => {
        stopRef.current = true;
        if (!activeRun) return;
        try {
            const updated = await MigrationApi.cancelRun(activeRun.uuid);
            setActiveRun(updated);
            onRunUpdated(updated);
            toast.info('Run cancelled safely. You can roll back partial writes from Run History.');
        } catch (err: any) {
            toast.error(err.message || 'Cancel failed');
        }
    };

    const handleFilterSeverity = (nextLevel: 'all' | 'error' | 'warning' | 'info') => {
        setDiagLevel(nextLevel);
        if (activeRun) {
            loadDiagnostics(activeRun, 1, nextLevel, false);
        }
    };

    const handleViewMore = () => {
        if (!activeRun || diagLoading || diagPage >= diagLastPage) return;
        loadDiagnostics(activeRun, diagPage + 1, diagLevel, true);
    };

    const loadMissingIdsIntoFilter = (ids: number[], label: string) => {
        if (!ids.length) return;
        setSelectionFilter(ids.join(', '));
        setMaxRecords('');
        toast.success(`Loaded ${ids.length} missing ${label} ID(s) into the Selective Filter above.`);
    };

    const pct =
        activeRun && activeRun.total_records > 0
            ? Math.min(100, Math.round((activeRun.processed_records / activeRun.total_records) * 100))
            : activeRun?.status === 'completed'
            ? 100
            : 0;

    const isSelective = (maxRecords !== '' && Number(maxRecords) > 0) || selectionFilter.trim() !== '';
    const dependencies: OrderDependenciesSummary | undefined = activeRun?.summary_json?.dependencies;
    const matchedAgents = dependencies?.matched_existing_agents || [];
    const matchedVendors = dependencies?.matched_existing_vendors || [];
    const hasMatchedExisting = matchedAgents.length > 0 || matchedVendors.length > 0;
    const hasDependenciesIssues =
        !!dependencies &&
        (dependencies.missing_agents.length > 0 ||
            dependencies.missing_vendors.length > 0 ||
            dependencies.unmapped_services.length > 0);
    const isFinished =
        !!activeRun && ['completed', 'failed', 'cancelled', 'rolled_back'].includes(activeRun.status);

    return (
        <div className="space-y-5">
            {/* Pilot / Selective Migration Controls */}
            <div className={`rounded-lg border p-4 space-y-3 ${isSelective ? 'bg-amber-50/60 border-amber-300' : 'bg-white'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-semibold text-gray-900">
                            Pilot / Selective Run Filter <span className="text-xs font-normal text-gray-500">(Optional — applies to whichever phase you run below)</span>
                        </h3>
                        <p className="text-[11px] text-gray-500">
                            Run a small test batch (e.g. 5 unmigrated records) or paste exact Legacy IDs / emails. Already-migrated records are skipped automatically in future rounds with zero duplicates.
                        </p>
                    </div>
                    {isSelective && (
                        <div className="flex items-center gap-2">
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                                Selective Mode Active
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => {
                                    setMaxRecords('');
                                    setSelectionFilter('');
                                }}
                            >
                                Clear Filter
                            </Button>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-5 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Pilot Limit (Next N Unmigrated)</label>
                        <div className="flex items-center gap-1.5">
                            <Input
                                type="number"
                                min={1}
                                max={5000}
                                className="h-8 text-xs bg-white w-32"
                                placeholder="All (full run)"
                                value={maxRecords}
                                onChange={(e) => {
                                    const raw = e.target.value;
                                    setMaxRecords(raw === '' ? '' : Math.max(1, Math.min(5000, Number(raw) || 1)));
                                }}
                            />
                            {(['All', 5, 10, 25] as const).map((preset) => {
                                const active = preset === 'All' ? maxRecords === '' : maxRecords === preset;
                                return (
                                    <button
                                        key={String(preset)}
                                        type="button"
                                        onClick={() => setMaxRecords(preset === 'All' ? '' : preset)}
                                        className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                            active
                                                ? 'bg-gray-900 text-white border-gray-900'
                                                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                                        }`}
                                    >
                                        {preset === 'All' ? 'All' : `First ${preset}`}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="md:col-span-7 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Specific Legacy IDs or Emails (comma-separated, or select checkboxes in Tab 3)</label>
                        <Input
                            className="h-8 text-xs bg-white"
                            placeholder="e.g. 12, 45 or alice@brokerage.com (branding also supports agent:12, vendor:3)"
                            value={selectionFilter}
                            onChange={(e) => setSelectionFilter(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PHASES.map((p) => (
                    <div key={p.phase} className="rounded-lg border bg-white p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <h3 className="text-sm font-semibold text-gray-900">{p.title}</h3>
                                <p className="text-xs text-gray-500 leading-relaxed">{p.desc}</p>
                            </div>
                            {p.phase === 'orders' && (
                                <div className="rounded-md bg-blue-50/60 border border-blue-200 p-3 space-y-2.5 text-xs">
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-medium text-gray-700">Order Scope</label>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setOrdersScope('future_and_inflight')}
                                                className={`rounded border px-2.5 py-1.5 text-left transition-colors ${
                                                    ordersScope === 'future_and_inflight'
                                                        ? 'bg-gray-900 text-white border-gray-900'
                                                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                                                }`}
                                            >
                                                <div className="text-[11px] font-semibold">Future + In-Flight</div>
                                                <div className={`text-[10px] ${ordersScope === 'future_and_inflight' ? 'text-gray-300' : 'text-gray-500'}`}>
                                                    Last {inFlightDays}d + &ge; {launchDate}
                                                </div>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setOrdersScope('future_only')}
                                                className={`rounded border px-2.5 py-1.5 text-left transition-colors ${
                                                    ordersScope === 'future_only'
                                                        ? 'bg-gray-900 text-white border-gray-900'
                                                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                                                }`}
                                            >
                                                <div className="text-[11px] font-semibold">Future Only</div>
                                                <div className={`text-[10px] ${ordersScope === 'future_only' ? 'text-gray-300' : 'text-gray-500'}`}>
                                                    &ge; {launchDate} only (no in-flight)
                                                </div>
                                            </button>
                                        </div>
                                        <label className="inline-flex items-start gap-2 text-[11px] text-gray-700 cursor-pointer pt-1">
                                            <input
                                                type="checkbox"
                                                checked={includeMatterport}
                                                onChange={(e) => setIncludeMatterport(e.target.checked)}
                                                className="mt-0.5 rounded border-gray-300"
                                            />
                                            <span>
                                                Include active Matterport renewals{' '}
                                                <span className="text-gray-500">(uncheck to keep strictly to future scheduled shoots)</span>
                                            </span>
                                        </label>
                                    </div>
                                    <div className="border-t border-blue-200/80 pt-2 space-y-1">
                                        <label className="inline-flex items-start gap-2 text-gray-800 cursor-pointer font-medium">
                                            <input
                                                type="checkbox"
                                                checked={autoMigrateDeps}
                                                onChange={(e) => setAutoMigrateDeps(e.target.checked)}
                                                className="mt-0.5 rounded border-gray-300"
                                            />
                                            <span>Auto-migrate missing Agents &amp; Vendors</span>
                                        </label>
                                        <p className="pl-5 text-[11px] text-gray-600 leading-snug">
                                            Automatically migrates any unmigrated Agents/Vendors required by these orders inside this same run &amp; rollback ledger. Dry-Run always lists missing dependencies below without blocking.
                                        </p>
                                    </div>
                                </div>
                            )}
                            {p.phase === 'branding' && (
                                <div className="rounded-md bg-gray-50 border p-3 space-y-2.5 text-xs">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-medium text-gray-600">Scope</label>
                                            <select
                                                className="block w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                                                value={brandingScope}
                                                onChange={(e) => setBrandingScope(e.target.value as BrandingScope)}
                                            >
                                                <option value="all">All Migrated (Agents + Vendors)</option>
                                                <option value="agents">Agents Only</option>
                                                <option value="vendors">Vendors Only</option>
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-medium text-gray-600">Legacy API Base URL</label>
                                            <Input
                                                className="h-8 text-xs bg-white"
                                                placeholder="https://api.bcfloorplans.com"
                                                value={legacyApiBaseUrl}
                                                onChange={(e) => setLegacyApiBaseUrl(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <label className="inline-flex items-center gap-2 text-[11px] text-gray-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={overwriteBranding}
                                            onChange={(e) => setOverwriteBranding(e.target.checked)}
                                            className="rounded border-gray-300"
                                        />
                                        Overwrite existing non-empty avatar / logo / banner
                                    </label>
                                </div>
                            )}
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t">
                            <Button
                                variant="outline"
                                size="sm"
                                className="flex-1"
                                disabled={isLooping}
                                onClick={() => runPhase(p.phase, 'dry_run')}
                            >
                                <TestTube2 className="w-3.5 h-3.5 mr-1.5" /> Dry-Run
                            </Button>
                            <Button
                                size="sm"
                                className="flex-1"
                                disabled={isLooping}
                                onClick={() => runPhase(p.phase, 'execute')}
                            >
                                <Play className="w-3.5 h-3.5 mr-1.5" /> Execute
                            </Button>
                        </div>
                    </div>
                ))}
            </div>

            {activeRun && (
                <div className="rounded-lg border bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            {isLooping ? (
                                <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                            ) : activeRun.status === 'completed' ? (
                                <CheckCircle2 className="w-5 h-5 text-green-600" />
                            ) : (
                                <Square className="w-5 h-5 text-amber-600" />
                            )}
                            <div>
                                <h4 className="text-sm font-semibold text-gray-900">
                                    Run #{activeRun.id} — {activeRun.phase.toUpperCase()} ({activeRun.mode === 'dry_run' ? 'Dry Run' : 'Live Execute'})
                                </h4>
                                <p className="text-xs text-gray-500">
                                    Status: <strong className="capitalize">{activeRun.status}</strong> • Stage: <strong>{activeRun.current_stage || '—'}</strong>
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {isLooping && (
                                <Button variant="destructive" size="sm" onClick={handleCancel}>
                                    <Square className="w-3.5 h-3.5 mr-1.5" /> Stop Run
                                </Button>
                            )}
                            <Button variant="outline" size="sm" onClick={() => onViewLogs(activeRun.uuid)}>
                                <FileText className="w-3.5 h-3.5 mr-1.5" /> View Logs
                            </Button>
                            <Button variant="outline" size="sm" onClick={onGoToHistory}>
                                History &amp; Rollback
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-gray-600">
                            <span>Processed {activeRun.processed_records} / {activeRun.total_records}</span>
                            <span className="font-semibold">{pct}%</span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                            <div
                                className={`h-full transition-all duration-300 ${
                                    activeRun.status === 'failed'
                                        ? 'bg-red-500'
                                        : activeRun.status === 'completed'
                                        ? activeRun.error_count > 0
                                            ? 'bg-amber-500'
                                            : 'bg-emerald-500'
                                        : 'bg-blue-500'
                                }`}
                                style={{ width: `${pct}%` }}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                        {[
                            { label: 'Created', value: activeRun.created_count, cls: 'text-emerald-700 bg-emerald-50' },
                            { label: 'Updated', value: activeRun.updated_count, cls: 'text-blue-700 bg-blue-50' },
                            { label: 'Skipped', value: activeRun.skipped_count, cls: 'text-gray-700 bg-gray-50' },
                            { label: 'Warnings', value: activeRun.warning_count, cls: 'text-amber-700 bg-amber-50' },
                            { label: 'Errors', value: activeRun.error_count, cls: 'text-red-700 bg-red-50' },
                        ].map((s) => (
                            <div key={s.label} className={`rounded-md p-2.5 ${s.cls}`}>
                                <div className="text-lg font-bold">{s.value}</div>
                                <div className="text-[11px] font-medium">{s.label}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Missing Dependencies Summary Banner */}
            {activeRun && hasDependenciesIssues && dependencies && (
                <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <h4 className="text-sm font-semibold text-amber-950">
                                    Missing Order Dependencies Detected
                                </h4>
                                <p className="text-xs text-amber-800">
                                    Load the missing IDs directly into the Selective Filter to migrate them manually, go to Service Mapper, or enable{' '}
                                    <strong>&quot;Auto-migrate missing Agents &amp; Vendors&quot;</strong> on Phase 3 Execute.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {dependencies.missing_agents.length > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs bg-white border-amber-300"
                                    onClick={() =>
                                        loadMissingIdsIntoFilter(
                                            dependencies.missing_agents.map((a) => a.legacy_id),
                                            'agent'
                                        )
                                    }
                                >
                                    <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                                    Load Missing Agents ({dependencies.missing_agents.length})
                                </Button>
                            )}
                            {dependencies.missing_vendors.length > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs bg-white border-amber-300"
                                    onClick={() =>
                                        loadMissingIdsIntoFilter(
                                            dependencies.missing_vendors.map((v) => v.legacy_id),
                                            'vendor'
                                        )
                                    }
                                >
                                    <Users className="w-3.5 h-3.5 mr-1.5" />
                                    Load Missing Vendors ({dependencies.missing_vendors.length})
                                </Button>
                            )}
                            {dependencies.unmapped_services.length > 0 && onGoToMapping && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs bg-white border-amber-300"
                                    onClick={onGoToMapping}
                                >
                                    <Layers className="w-3.5 h-3.5 mr-1.5" />
                                    Go to Service Mapper ({dependencies.unmapped_services.length})
                                </Button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        {dependencies.missing_agents.length > 0 && (
                            <div className="rounded-md bg-white border border-amber-200 p-2.5 space-y-1">
                                <div className="font-semibold text-red-700">
                                    Missing Agents ({dependencies.missing_agents.length})
                                </div>
                                <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-gray-700">
                                    {dependencies.missing_agents.slice(0, 15).map((a) => (
                                        <div key={a.legacy_id} className="truncate">
                                            #{a.legacy_id} — {a.name}
                                            {a.email ? <span className="text-gray-500"> ({a.email})</span> : null}
                                        </div>
                                    ))}
                                    {dependencies.missing_agents.length > 15 && (
                                        <div className="text-gray-500 italic">
                                            +{dependencies.missing_agents.length - 15} more…
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {dependencies.missing_vendors.length > 0 && (
                            <div className="rounded-md bg-white border border-amber-200 p-2.5 space-y-1">
                                <div className="font-semibold text-amber-700">
                                    Missing Vendors ({dependencies.missing_vendors.length})
                                </div>
                                <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-gray-700">
                                    {dependencies.missing_vendors.slice(0, 15).map((v) => (
                                        <div key={v.legacy_id} className="truncate">
                                            #{v.legacy_id} — {v.name}
                                            {v.email ? <span className="text-gray-500"> ({v.email})</span> : null}
                                            {v.other_roles && v.other_roles.length > 0 ? (
                                                <span className="ml-1 inline-flex rounded bg-amber-100 px-1 py-0.2 text-[10px] font-medium text-amber-800">
                                                    also exists as {v.other_roles.join('/')}
                                                </span>
                                            ) : null}
                                        </div>
                                    ))}
                                    {dependencies.missing_vendors.length > 15 && (
                                        <div className="text-gray-500 italic">
                                            +{dependencies.missing_vendors.length - 15} more…
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {dependencies.unmapped_services.length > 0 && (
                            <div className="rounded-md bg-white border border-amber-200 p-2.5 space-y-1">
                                <div className="font-semibold text-red-700">
                                    Unmapped / Unverified Services ({dependencies.unmapped_services.length})
                                </div>
                                <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-gray-700">
                                    {dependencies.unmapped_services.map((s) => (
                                        <div key={s.legacy_service_id} className="truncate">
                                            #{s.legacy_service_id} — {s.name}
                                            <span className="text-gray-500"> ({s.reason})</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Auto-Linked Existing Accounts Banner (matched by email, kept untouched) */}
            {activeRun && hasMatchedExisting && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5 text-xs">
                    <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                            <h4 className="font-semibold text-emerald-950">
                                Auto-Linked by Email ({matchedAgents.length + matchedVendors.length}) — Existing Profiles Kept As-Is
                            </h4>
                            <p className="text-[11px] text-emerald-800">
                                These accounts already exist in this environment with matching emails. Migration will link their orders without overwriting their manually configured name, work hours, settings, or passwords.
                            </p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {matchedAgents.length > 0 && (
                            <div className="rounded-md bg-white border border-emerald-200 p-2.5 space-y-1">
                                <div className="font-semibold text-emerald-800">
                                    Matched Existing Agents ({matchedAgents.length})
                                </div>
                                <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-gray-700">
                                    {matchedAgents.map((m) => (
                                        <div key={`a-${m.legacy_id}`} className="truncate">
                                            Legacy #{m.legacy_id} ({m.legacy_name}) → Existing #{m.target_id} ({m.target_name}
                                            <span className="text-gray-500"> &lt;{m.email}&gt;</span>)
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {matchedVendors.length > 0 && (
                            <div className="rounded-md bg-white border border-emerald-200 p-2.5 space-y-1">
                                <div className="font-semibold text-emerald-800">
                                    Matched Existing Vendors ({matchedVendors.length})
                                </div>
                                <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-gray-700">
                                    {matchedVendors.map((m) => (
                                        <div key={`v-${m.legacy_id}`} className="truncate">
                                            Legacy #{m.legacy_id} ({m.legacy_name}) → Existing #{m.target_id} ({m.target_name}
                                            <span className="text-gray-500"> &lt;{m.email}&gt;</span>)
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Bottom Paginated Dry-Run / Run Diagnostics Panel (20 per page, Issues-First) */}
            {activeRun && isFinished && (
                <div className="rounded-lg border bg-white overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b bg-gray-50">
                        <div>
                            <h4 className="text-sm font-semibold text-gray-900">
                                {activeRun.mode === 'dry_run' ? 'Dry-Run Record Diagnostics' : 'Run Results & Diagnostics'}
                            </h4>
                            <p className="text-[11px] text-gray-500">
                                Sorted with Errors first, then Warnings, then Ready records. Showing {diagItems.length} of {diagTotal} record(s).
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {([
                                { key: 'all', label: 'All' },
                                { key: 'error', label: `Errors (${activeRun.error_count})` },
                                { key: 'warning', label: `Warnings (${activeRun.warning_count})` },
                                { key: 'info', label: 'Ready / Info' },
                            ] as const).map((pill) => {
                                const active = diagLevel === pill.key;
                                return (
                                    <button
                                        key={pill.key}
                                        type="button"
                                        onClick={() => handleFilterSeverity(pill.key)}
                                        className={`rounded-full px-3 py-1 text-[11px] font-medium border transition-colors ${
                                            active
                                                ? pill.key === 'error'
                                                    ? 'bg-red-600 text-white border-red-600'
                                                    : pill.key === 'warning'
                                                    ? 'bg-amber-600 text-white border-amber-600'
                                                    : pill.key === 'info'
                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                    : 'bg-gray-900 text-white border-gray-900'
                                                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                                        }`}
                                    >
                                        {pill.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {diagLoading && diagItems.length === 0 ? (
                        <div className="p-8 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" /> Loading diagnostics…
                        </div>
                    ) : diagItems.length === 0 ? (
                        <div className="p-8 text-center text-xs text-gray-500">
                            No {diagLevel === 'all' ? '' : `${diagLevel} `}records recorded for this run.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50/80 border-b text-[11px] uppercase tracking-wide text-gray-500">
                                    <tr>
                                        <th className="px-4 py-2.5 w-24">Status</th>
                                        <th className="px-4 py-2.5 w-24">Legacy ID</th>
                                        <th className="px-4 py-2.5 min-w-[200px]">Record / Address</th>
                                        <th className="px-4 py-2.5">Issues &amp; Dependency Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {diagItems.map((item) => {
                                        const ctx = item.context_json || null;
                                        const isOrderDiag = item.entity_type === 'order_dry_run' && ctx;
                                        const badgeCls =
                                            item.level === 'error'
                                                ? 'bg-red-100 text-red-700 border-red-200'
                                                : item.level === 'warning'
                                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                                : 'bg-emerald-100 text-emerald-700 border-emerald-200';
                                        const badgeLabel =
                                            item.level === 'error'
                                                ? 'Error'
                                                : item.level === 'warning'
                                                ? 'Warning'
                                                : isOrderDiag
                                                ? 'Ready'
                                                : 'Info';

                                        return (
                                            <tr key={item.id} className="hover:bg-gray-50/70 align-top">
                                                <td className="px-4 py-2.5">
                                                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeCls}`}>
                                                        {item.level === 'error' ? (
                                                            <AlertCircle className="w-3 h-3" />
                                                        ) : item.level === 'warning' ? (
                                                            <AlertTriangle className="w-3 h-3" />
                                                        ) : (
                                                            <CheckCircle2 className="w-3 h-3" />
                                                        )}
                                                        {badgeLabel}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 font-mono text-[11px] text-gray-700">
                                                    {item.legacy_id ? `#${item.legacy_id}` : '—'}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    {isOrderDiag ? (
                                                        <div>
                                                            <div className="font-medium text-gray-900">
                                                                {ctx.property_address || 'Unknown Address'}
                                                            </div>
                                                            <div className="text-[11px] text-gray-500">
                                                                ${Number(ctx.amount || 0).toFixed(2)} • {ctx.schedule_count ?? 0} service(s)
                                                                {ctx.already_migrated ? ' • Already migrated (will update)' : ''}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="font-medium text-gray-700 capitalize">
                                                            {(item.entity_type || activeRun.phase).replace(/_/g, ' ')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    {isOrderDiag ? (
                                                        <div className="space-y-1">
                                                            {ctx.missing_agent && (
                                                                <div className="text-red-700 font-medium">
                                                                    • Missing Agent #{ctx.missing_agent.legacy_id}: {ctx.missing_agent.name}
                                                                    {ctx.missing_agent.email ? ` <${ctx.missing_agent.email}>` : ''}
                                                                </div>
                                                            )}
                                                            {ctx.missing_co_agent && (
                                                                <div className="text-amber-800">
                                                                    • Missing Co-Agent #{ctx.missing_co_agent.legacy_id}: {ctx.missing_co_agent.name}
                                                                    {ctx.missing_co_agent.email ? ` <${ctx.missing_co_agent.email}>` : ''}
                                                                </div>
                                                            )}
                                                            {Array.isArray(ctx.unmapped_services) &&
                                                                ctx.unmapped_services.map((svc: any) => (
                                                                    <div key={svc.legacy_service_id} className="text-red-700 font-medium">
                                                                        • Unmapped Service #{svc.legacy_service_id}: {svc.name} ({svc.reason})
                                                                    </div>
                                                                ))}
                                                            {Array.isArray(ctx.missing_vendors) &&
                                                                ctx.missing_vendors.map((v: any) => (
                                                                    <div key={v.legacy_id} className="text-amber-800">
                                                                        • Missing Vendor #{v.legacy_id}: {v.name}
                                                                        {v.email ? ` <${v.email}>` : ''}
                                                                    </div>
                                                                ))}
                                                            {Array.isArray(ctx.unmapped_options) &&
                                                                ctx.unmapped_options.map((opt: any, idx: number) => (
                                                                    <div key={`${opt.legacy_option_id}-${idx}`} className="text-amber-700">
                                                                        • Unmapped Pricing Option: {opt.service_name} — {opt.option_title} (${Number(opt.amount || 0).toFixed(2)})
                                                                        <span className="text-gray-500"> (quoted price preserved; title saved in notes)</span>
                                                                    </div>
                                                                ))}
                                                            {Array.isArray(ctx.matched_existing) &&
                                                                ctx.matched_existing.map((match: string, idx: number) => (
                                                                    <div key={`match-${idx}`} className="text-emerald-700">
                                                                        • Auto-linked by email (kept as-is): {match}
                                                                    </div>
                                                                ))}
                                                            {(!ctx.issues || ctx.issues.length === 0) && (!ctx.matched_existing || ctx.matched_existing.length === 0) && (
                                                                <span className="text-emerald-700">Ready to migrate cleanly — all dependencies &amp; mappings verified.</span>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="text-gray-700 break-words">{item.message}</div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {diagPage < diagLastPage && (
                        <div className="px-5 py-3 border-t bg-gray-50 flex items-center justify-between">
                            <span className="text-xs text-gray-500">
                                Showing {diagItems.length} of {diagTotal} record(s)
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs bg-white"
                                disabled={diagLoading}
                                onClick={handleViewMore}
                            >
                                {diagLoading ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Loading…
                                    </>
                                ) : (
                                    <>
                                        <ChevronDown className="w-3.5 h-3.5 mr-1.5" />
                                        View More (Load next {Math.min(DIAGNOSTICS_PAGE_SIZE, diagTotal - diagItems.length)})
                                    </>
                                )}
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

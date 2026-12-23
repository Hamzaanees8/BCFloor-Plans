'use client';

import React, { useRef, useState } from 'react';
import { BrandingScope, MigrationApi, MigrationMode, MigrationPhase, MigrationRun } from '../migration';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CheckCircle2, Loader2, Play, Square, TestTube2, FileText } from 'lucide-react';
import { toast } from 'sonner';

interface ExecutionMonitorTabProps {
    orgId: number | null;
    launchDate: string;
    inFlightDays: number;
    includeMatterport: boolean;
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

export default function ExecutionMonitorTab({
    orgId,
    launchDate,
    inFlightDays,
    includeMatterport,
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
}: ExecutionMonitorTabProps) {
    const [activeRun, setActiveRun] = useState<MigrationRun | null>(null);
    const [isLooping, setIsLooping] = useState(false);
    const stopRef = useRef(false);

    const runPhase = async (phase: MigrationPhase, mode: MigrationMode) => {
        if (isLooping) return;
        stopRef.current = false;
        setIsLooping(true);

        try {
            let run = await MigrationApi.startRun({
                organization_id: orgId,
                phase,
                mode,
                launch_date: launchDate,
                in_flight_days: inFlightDays,
                include_active_matterport: includeMatterport,
                batch_size: phase === 'branding' ? Math.min(batchSize, 25) : batchSize,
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

            if (run.status === 'completed') {
                toast.success(`${mode === 'dry_run' ? 'Dry-run' : 'Migration'} for ${phase} completed!`);
            } else if (run.status === 'failed') {
                toast.error(`Run failed — check Error Logs or use Rollback.`);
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

    const pct = activeRun && activeRun.total_records > 0
        ? Math.min(100, Math.round((activeRun.processed_records / activeRun.total_records) * 100))
        : activeRun?.status === 'completed'
        ? 100
        : 0;

    const isSelective = (maxRecords !== '' && Number(maxRecords) > 0) || selectionFilter.trim() !== '';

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
                                className={`h-full transition-all duration-300 ${activeRun.status === 'failed' ? 'bg-red-500' : activeRun.status === 'completed' ? 'bg-emerald-500' : 'bg-blue-500'}`}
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
        </div>
    );
}

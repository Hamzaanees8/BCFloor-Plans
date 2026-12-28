'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Database, Eye, FileText, History, Layers, Megaphone, Play, ShieldCheck } from 'lucide-react';
import { useAppContext } from '@/app/context/AppContext';
import { BrandingScope, MappingsResponse, MigrationApi, MigrationRun, PreflightData } from './migration';
import PreflightTab from './components/PreflightTab';
import ServiceMapperTab from './components/ServiceMapperTab';
import RecordPreviewTab from './components/RecordPreviewTab';
import ExecutionMonitorTab from './components/ExecutionMonitorTab';
import RunHistoryRollbackTab from './components/RunHistoryRollbackTab';
import LogsExplorerTab from './components/LogsExplorerTab';
import LaunchAnnouncementTab from './components/LaunchAnnouncementTab';
import { toast } from 'sonner';

type TabKey = 'preflight' | 'mapping' | 'preview' | 'execute' | 'history' | 'logs' | 'announce';

export default function MigrationControlCenterPage() {
    const { userType } = useAppContext();
    const [tab, setTab] = useState<TabKey>('preflight');
    const [orgId, setOrgId] = useState<number | null>(null);
    const [launchDate, setLaunchDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [inFlightDays, setInFlightDays] = useState(30);
    const [includeMatterport, setIncludeMatterport] = useState(true);
    const [batchSize, setBatchSize] = useState(50);
    const [legacyApiBaseUrl, setLegacyApiBaseUrl] = useState('');
    const [brandingScope, setBrandingScope] = useState<BrandingScope>('all');
    const [overwriteBranding, setOverwriteBranding] = useState(false);
    const [maxRecords, setMaxRecords] = useState<number | ''>('');
    const [selectionFilter, setSelectionFilter] = useState('');

    const [preflight, setPreflight] = useState<PreflightData | null>(null);
    const [preflightLoading, setPreflightLoading] = useState(false);
    const [mappings, setMappings] = useState<MappingsResponse | null>(null);
    const [runs, setRuns] = useState<MigrationRun[]>([]);
    const [selectedLogRunUuid, setSelectedLogRunUuid] = useState('');

    const loadPreflight = useCallback(async (targetOrgId?: number | null) => {
        const effectiveOrgId = targetOrgId !== undefined ? targetOrgId : orgId;
        setPreflightLoading(true);
        try {
            const res = await MigrationApi.preflight(effectiveOrgId, launchDate, inFlightDays);
            setPreflight(res);
            if (!effectiveOrgId && res.organization?.id) {
                setOrgId(res.organization.id);
            }
            if (!legacyApiBaseUrl && res.branding_source?.legacy_api_base_url) {
                setLegacyApiBaseUrl(res.branding_source.legacy_api_base_url);
            }
        } catch (err: any) {
            toast.error(err.message || 'Preflight check failed');
        } finally {
            setPreflightLoading(false);
        }
    }, [orgId, launchDate, inFlightDays, legacyApiBaseUrl]);

    const loadMappings = useCallback(async (targetOrgId?: number | null) => {
        const effectiveOrgId = targetOrgId !== undefined ? targetOrgId : orgId;
        try {
            const res = await MigrationApi.getMappings(effectiveOrgId);
            setMappings(res);
        } catch {
            // silent until connection ready
        }
    }, [orgId]);

    const loadRuns = useCallback(async (targetOrgId?: number | null) => {
        const effectiveOrgId = targetOrgId !== undefined ? targetOrgId : orgId;
        try {
            const res = await MigrationApi.listRuns(effectiveOrgId);
            setRuns(res);
            if (targetOrgId !== undefined) {
                setSelectedLogRunUuid(res.length > 0 ? res[0].uuid : '');
            } else if (!selectedLogRunUuid && res.length > 0) {
                setSelectedLogRunUuid(res[0].uuid);
            }
        } catch {
            // silent
        }
    }, [orgId, selectedLogRunUuid]);

    const handleOrganizationChange = (nextOrgId: number) => {
        setOrgId(nextOrgId);
        setSelectedLogRunUuid('');
        loadPreflight(nextOrgId);
        loadMappings(nextOrgId);
        loadRuns(nextOrgId);
    };

    useEffect(() => {
        if (userType === 'admin') {
            loadPreflight();
            loadMappings();
            loadRuns();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userType]);

    if (userType && userType !== 'admin') {
        return (
            <div className="p-10 text-center text-sm text-gray-500">
                Access denied. The Data Migration Control Center is restricted to Super Admins and Organization Admins.
            </div>
        );
    }

    const tabs: { key: TabKey; label: string; icon: React.FC<{ className?: string }> }[] = [
        { key: 'preflight', label: '1. Preflight', icon: ShieldCheck },
        { key: 'mapping', label: '2. Service Mapper', icon: Layers },
        { key: 'preview', label: '3. Record Preview', icon: Eye },
        { key: 'execute', label: '4. Dry-Run & Execute', icon: Play },
        { key: 'history', label: '5. Verify & Rollback', icon: History },
        { key: 'logs', label: '6. Logs & Errors', icon: FileText },
        { key: 'announce', label: '7. Launch Announcements', icon: Megaphone },
    ];

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6 font-alexandria">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-blue-600/10 text-blue-600 flex items-center justify-center">
                        <Database className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-gray-900">Legacy Data Migration Control Center</h1>
                        <p className="text-xs text-gray-500">
                            Repeatable MySQL → PostgreSQL migrator with preview, live chunk monitoring, audit logs, and zero-residual rollback.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {preflight?.available_organizations && preflight.available_organizations.length > 1 ? (
                        <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                            <span className="font-medium">Target Org:</span>
                            <select
                                value={orgId ?? preflight.organization?.id ?? ''}
                                onChange={(e) => {
                                    const val = Number(e.target.value);
                                    if (val) handleOrganizationChange(val);
                                }}
                                className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 shadow-sm focus:border-blue-500 focus:outline-none"
                            >
                                {preflight.available_organizations.map((org) => (
                                    <option key={org.id} value={org.id}>
                                        {org.name} ({org.slug})
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : preflight?.organization ? (
                        <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700">
                            Org: {preflight.organization.name}
                        </span>
                    ) : null}
                    {preflight && (
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                                preflight.source.connected ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                            }`}
                        >
                            <span className={`h-2 w-2 rounded-full ${preflight.source.connected ? 'bg-green-500' : 'bg-red-500'}`} />
                            {preflight.source.connected ? 'Legacy MySQL Connected' : 'Legacy MySQL Disconnected'}
                        </span>
                    )}
                </div>
            </div>

            {/* Step Navigation Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b pb-2">
                {tabs.map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.key;
                    return (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => {
                                setTab(t.key);
                                if (t.key === 'mapping') loadMappings();
                                if (t.key === 'history' || t.key === 'logs') loadRuns();
                            }}
                            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                                active
                                    ? 'bg-gray-900 text-white shadow-sm'
                                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                        >
                            <Icon className="w-3.5 h-3.5" />
                            {t.label}
                        </button>
                    );
                })}
            </div>

            {/* Active Tab Content */}
            {tab === 'preflight' && (
                <PreflightTab
                    data={preflight}
                    loading={preflightLoading}
                    launchDate={launchDate}
                    setLaunchDate={setLaunchDate}
                    inFlightDays={inFlightDays}
                    setInFlightDays={setInFlightDays}
                    includeMatterport={includeMatterport}
                    setIncludeMatterport={setIncludeMatterport}
                    batchSize={batchSize}
                    setBatchSize={setBatchSize}
                    onRefresh={() => loadPreflight()}
                    onNext={() => {
                        loadMappings();
                        setTab('mapping');
                    }}
                />
            )}

            {tab === 'mapping' && (
                <ServiceMapperTab
                    orgId={orgId}
                    data={mappings}
                    setData={setMappings}
                    onNext={() => setTab('preview')}
                />
            )}

            {tab === 'preview' && (
                <RecordPreviewTab
                    orgId={orgId}
                    launchDate={launchDate}
                    inFlightDays={inFlightDays}
                    legacyApiBaseUrl={legacyApiBaseUrl}
                    setLegacyApiBaseUrl={setLegacyApiBaseUrl}
                    onSendSelectedToExecute={(selectedPhase, tokens, inferredScope) => {
                        setSelectionFilter(tokens.join(', '));
                        setMaxRecords('');
                        if (selectedPhase === 'branding' && inferredScope) {
                            setBrandingScope(inferredScope);
                        }
                        setTab('execute');
                        toast.success(`${tokens.length} selected record(s) loaded into Dry-Run & Execute.`);
                    }}
                    onNext={() => setTab('execute')}
                />
            )}

            {tab === 'execute' && (
                <ExecutionMonitorTab
                    orgId={orgId}
                    launchDate={launchDate}
                    inFlightDays={inFlightDays}
                    includeMatterport={includeMatterport}
                    setIncludeMatterport={setIncludeMatterport}
                    batchSize={batchSize}
                    legacyApiBaseUrl={legacyApiBaseUrl}
                    setLegacyApiBaseUrl={setLegacyApiBaseUrl}
                    brandingScope={brandingScope}
                    setBrandingScope={setBrandingScope}
                    overwriteBranding={overwriteBranding}
                    setOverwriteBranding={setOverwriteBranding}
                    maxRecords={maxRecords}
                    setMaxRecords={setMaxRecords}
                    selectionFilter={selectionFilter}
                    setSelectionFilter={setSelectionFilter}
                    onRunUpdated={(updated) => {
                        setRuns((prev) => {
                            const idx = prev.findIndex((r) => r.uuid === updated.uuid);
                            if (idx >= 0) {
                                const copy = [...prev];
                                copy[idx] = updated;
                                return copy;
                            }
                            return [updated, ...prev];
                        });
                    }}
                    onViewLogs={(uuid) => {
                        setSelectedLogRunUuid(uuid);
                        setTab('logs');
                    }}
                    onGoToHistory={() => {
                        loadRuns();
                        setTab('history');
                    }}
                    onGoToMapping={() => {
                        loadMappings();
                        setTab('mapping');
                    }}
                />
            )}

            {tab === 'history' && (
                <RunHistoryRollbackTab
                    orgId={orgId}
                    runs={runs}
                    launchDate={launchDate}
                    inFlightDays={inFlightDays}
                    onRefreshRuns={() => {
                        loadRuns();
                        loadPreflight();
                    }}
                    onViewLogs={(uuid) => {
                        setSelectedLogRunUuid(uuid);
                        setTab('logs');
                    }}
                />
            )}

            {tab === 'logs' && (
                <LogsExplorerTab
                    runs={runs}
                    selectedRunUuid={selectedLogRunUuid}
                    setSelectedRunUuid={setSelectedLogRunUuid}
                />
            )}

            {tab === 'announce' && (
                <LaunchAnnouncementTab orgId={orgId} />
            )}
        </div>
    );
}

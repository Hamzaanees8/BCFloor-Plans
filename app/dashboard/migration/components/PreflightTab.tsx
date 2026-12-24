'use client';

import React from 'react';
import { PreflightData } from '../migration';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { AlertTriangle, CheckCircle2, Database, Loader2, RefreshCw, Server, XCircle } from 'lucide-react';

interface PreflightTabProps {
    data: PreflightData | null;
    loading: boolean;
    launchDate: string;
    setLaunchDate: (v: string) => void;
    inFlightDays: number;
    setInFlightDays: (v: number) => void;
    includeMatterport: boolean;
    setIncludeMatterport: (v: boolean) => void;
    batchSize: number;
    setBatchSize: (v: number) => void;
    onRefresh: () => void;
    onNext: () => void;
}

export default function PreflightTab({
    data,
    loading,
    launchDate,
    setLaunchDate,
    inFlightDays,
    setInFlightDays,
    includeMatterport,
    setIncludeMatterport,
    batchSize,
    setBatchSize,
    onRefresh,
    onNext,
}: PreflightTabProps) {
    const counts = data?.legacy_counts;

    return (
        <div className="space-y-6">
            {/* Warnings & Errors */}
            {data?.errors && data.errors.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                        <XCircle className="w-4 h-4" /> Connection / Preflight Blockers
                    </div>
                    {data.errors.map((err, i) => (
                        <p key={i} className="text-xs text-red-700 pl-6">• {err}</p>
                    ))}
                </div>
            )}

            {data?.warnings && data.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                        <AlertTriangle className="w-4 h-4" /> Safety Recommendations
                    </div>
                    {data.warnings.map((w, i) => (
                        <p key={i} className="text-xs text-amber-700 pl-6">• {w}</p>
                    ))}
                </div>
            )}

            {/* Connection Health Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Database className="w-5 h-5 text-blue-600" />
                            <div>
                                <h3 className="text-sm font-semibold text-gray-900">Source: Legacy MySQL</h3>
                                <p className="text-xs text-gray-500">{data?.source.host || 'Not configured'}:{data?.source.port || 3306}</p>
                            </div>
                        </div>
                        {data?.source.connected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Connected ({data.source.latency_ms}ms)
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                                <XCircle className="w-3.5 h-3.5" /> Disconnected
                            </span>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 pt-2 border-t">
                        <div>Database: <span className="font-medium text-gray-900">{data?.source.database || '—'}</span></div>
                        <div>Driver: <span className="font-medium text-gray-900">{data?.source.driver || 'mysql'}</span></div>
                        <div>pdo_mysql: <span className={data?.source.pdo_mysql_loaded ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>{data?.source.pdo_mysql_loaded ? 'Loaded' : 'Missing'}</span></div>
                        <div>SSL CA: <span className="font-medium text-gray-900">{data?.source.ssl_ca_configured ? (data.source.ssl_ca_exists ? 'Valid' : 'Missing file') : 'Optional'}</span></div>
                    </div>
                </div>

                <div className="rounded-lg border bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Server className="w-5 h-5 text-emerald-600" />
                            <div>
                                <h3 className="text-sm font-semibold text-gray-900">Target: New Platform DB</h3>
                                <p className="text-xs text-gray-500">Organization: {data?.organization?.name || '—'}</p>
                            </div>
                        </div>
                        {data?.target.connected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Connected ({data.target.latency_ms}ms)
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                                <XCircle className="w-3.5 h-3.5" /> Disconnected
                            </span>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 pt-2 border-t">
                        <div>Database: <span className="font-medium text-gray-900">{data?.target.database || '—'}</span></div>
                        <div>Driver: <span className="font-medium text-gray-900">{data?.target.driver || 'pgsql'}</span></div>
                        <div>Migrated Agents: <span className="font-medium text-gray-900">{data?.target.counts?.migrated_agents ?? 0}</span></div>
                        <div>Migrated Vendors: <span className="font-medium text-gray-900">{data?.target.counts?.migrated_vendors ?? 0}</span></div>
                    </div>
                </div>
            </div>

            {/* Cutoff Configuration */}
            <div className="rounded-lg border bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-semibold text-gray-900">Migration Scope & Cutoff Settings</h3>
                        <p className="text-xs text-gray-500">Controls which jobs, in-flight orders, and vendor breaks are pulled from the legacy clone.</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
                        {loading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
                        Test & Refresh Counts
                    </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="launchDate" className="text-xs">Launch Date (Future Jobs &gt;=)</Label>
                        <Input id="launchDate" type="date" value={launchDate} onChange={(e) => setLaunchDate(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="inFlightDays" className="text-xs">In-Flight Window (Days Before)</Label>
                        <Input id="inFlightDays" type="number" min={0} max={365} value={inFlightDays} onChange={(e) => setInFlightDays(Number(e.target.value) || 0)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="batchSize" className="text-xs">Chunk Batch Size</Label>
                        <Input id="batchSize" type="number" min={10} max={200} value={batchSize} onChange={(e) => setBatchSize(Math.max(10, Math.min(200, Number(e.target.value) || 50)))} />
                    </div>
                    <div className="flex items-center gap-3 pt-5">
                        <Switch id="mpToggle" checked={includeMatterport} onCheckedChange={setIncludeMatterport} />
                        <Label htmlFor="mpToggle" className="text-xs cursor-pointer">Include Active Matterport Renewals</Label>
                    </div>
                </div>
            </div>

            {/* Source Counts Grid */}
            {counts && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                        { label: 'Active Agents', value: counts.agents_active, sub: `${counts.agents_valid_bcrypt} bcrypt • ${counts.agents_password_setup_needed} setup link` },
                        { label: 'Co-Agent Links', value: counts.co_agent_links, sub: 'Global accepted partnerships' },
                        { label: 'Active Vendors', value: counts.vendors_active, sub: `${counts.service_vendor_links} service assignments` },
                        { label: 'Future Vendor Time-Off', value: counts.future_vendor_breaks, sub: 'REST_BREAK → vendor_breaks' },
                        { label: 'Future Orders', value: counts.future_orders, sub: `${counts.future_jobs} scheduled shoots` },
                        { label: `In-Flight (${inFlightDays}d)`, value: counts.in_flight_orders, sub: `Since ${data?.cutoff.in_flight_since}` },
                        { label: 'Legacy Services', value: counts.services_total, sub: `${counts.options_total} pricing options` },
                        { label: 'Matterport Records', value: counts.matterport_hostings, sub: `${counts.matterport_renewals} renewals (no media copy)` },
                        {
                            label: 'Branding & Avatars (Phase 4)',
                            value: (counts.agents_with_branding ?? 0) + (counts.agents_with_avatar ?? 0) + (counts.vendors_with_avatar ?? 0),
                            sub: `${counts.agents_with_branding ?? 0} branding • ${counts.agents_with_avatar ?? 0} agent / ${counts.vendors_with_avatar ?? 0} vendor avatars`,
                        },
                    ].map((card) => (
                        <div key={card.label} className="rounded-lg border bg-white p-4">
                            <p className="text-xs text-gray-500">{card.label}</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{card.value.toLocaleString()}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5">{card.sub}</p>
                        </div>
                    ))}
                </div>
            )}

            <div className="flex justify-end">
                <Button onClick={onNext} disabled={!data?.ready}>
                    Continue to Service &amp; Option Mapper →
                </Button>
            </div>
        </div>
    );
}

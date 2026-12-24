'use client';

import React, { useState } from 'react';
import { BrandingScope, MigrationApi, MigrationPhase, PreviewRecord } from '../migration';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertTriangle, CheckCircle2, Eye, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';

interface RecordPreviewTabProps {
    orgId: number | null;
    launchDate: string;
    inFlightDays: number;
    legacyApiBaseUrl: string;
    setLegacyApiBaseUrl: (v: string) => void;
    onSendSelectedToExecute: (phase: MigrationPhase, tokens: string[], inferredScope?: BrandingScope) => void;
    onNext: () => void;
}

export default function RecordPreviewTab({
    orgId,
    launchDate,
    inFlightDays,
    legacyApiBaseUrl,
    setLegacyApiBaseUrl,
    onSendSelectedToExecute,
    onNext,
}: RecordPreviewTabProps) {
    const [phase, setPhase] = useState<MigrationPhase>('agents');
    const [limit, setLimit] = useState(5);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(false);
    const [records, setRecords] = useState<PreviewRecord[]>([]);
    const [selectedTokens, setSelectedTokens] = useState<string[]>([]);

    const getToken = (rec: PreviewRecord) => rec.selection_token || String(rec.legacy_id);

    const toggleToken = (token: string) => {
        setSelectedTokens((prev) => (prev.includes(token) ? prev.filter((t) => t !== token) : [...prev, token]));
    };

    const handleSendSelected = () => {
        if (selectedTokens.length === 0) return;
        let inferredScope: BrandingScope | undefined;
        if (phase === 'branding') {
            const hasAgent = selectedTokens.some((t) => t.startsWith('agent:'));
            const hasVendor = selectedTokens.some((t) => t.startsWith('vendor:'));
            inferredScope = hasAgent && !hasVendor ? 'agents' : hasVendor && !hasAgent ? 'vendors' : 'all';
        }
        onSendSelectedToExecute(phase, selectedTokens, inferredScope);
    };

    const handleLoad = async () => {
        setLoading(true);
        setSelectedTokens([]);
        try {
            const res = await MigrationApi.preview(
                orgId,
                phase,
                limit,
                search,
                launchDate,
                inFlightDays,
                phase === 'branding' ? legacyApiBaseUrl : undefined
            );
            setRecords(res);
            if (res.length === 0) toast.info('No matching legacy records found.');
        } catch (err: any) {
            toast.error(err.message || 'Preview failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="rounded-lg border bg-white p-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Entity / Phase</label>
                        <select
                            className="block rounded border px-3 py-2 text-xs bg-white"
                            value={phase}
                            onChange={(e) => {
                                setPhase(e.target.value as MigrationPhase);
                                setRecords([]);
                                setSelectedTokens([]);
                            }}
                        >
                            <option value="agents">Phase 1: Agents</option>
                            <option value="vendors">Phase 2: Vendors</option>
                            <option value="orders">Phase 3: Orders &amp; Jobs</option>
                            <option value="branding">Phase 4: Branding, Logos &amp; Avatars (Opt-In)</option>
                        </select>
                    </div>
                    {phase === 'branding' && (
                        <div className="space-y-1">
                            <label className="text-[11px] font-medium text-gray-600">Legacy API Base URL</label>
                            <Input
                                className="h-9 text-xs w-64"
                                placeholder="https://api.bcfloorplans.com"
                                value={legacyApiBaseUrl}
                                onChange={(e) => setLegacyApiBaseUrl(e.target.value)}
                            />
                        </div>
                    )}
                    <div className="space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Search (email / name / ID)</label>
                        <Input
                            className="h-9 text-xs w-60"
                            placeholder="e.g. alice@ or 100"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Sample Size</label>
                        <Input
                            type="number"
                            min={1}
                            max={25}
                            className="h-9 text-xs w-20"
                            value={limit}
                            onChange={(e) => setLimit(Math.max(1, Math.min(25, Number(e.target.value) || 5)))}
                        />
                    </div>
                    <Button size="sm" onClick={handleLoad} disabled={loading}>
                        {loading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Eye className="w-3.5 h-3.5 mr-1.5" />}
                        Generate Read-Only Preview
                    </Button>
                </div>
                <span className="text-[11px] text-emerald-700 font-medium">Zero database writes</span>
            </div>

            {records.length === 0 ? (
                <div className="rounded-lg border border-dashed bg-white p-10 text-center text-xs text-gray-500">
                    Choose a phase and click <strong>Generate Read-Only Preview</strong> to inspect how legacy records map into PostgreSQL.
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-gray-50 px-4 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="font-medium text-gray-700">
                                {selectedTokens.length} of {records.length} selected
                            </span>
                            <button
                                type="button"
                                className="text-blue-600 hover:underline font-medium"
                                onClick={() => setSelectedTokens(records.filter((r) => !r.already_migrated).map(getToken))}
                            >
                                Select Unmigrated
                            </button>
                            <button
                                type="button"
                                className="text-blue-600 hover:underline font-medium"
                                onClick={() => setSelectedTokens(records.map(getToken))}
                            >
                                Select All
                            </button>
                            {selectedTokens.length > 0 && (
                                <button
                                    type="button"
                                    className="text-gray-500 hover:underline"
                                    onClick={() => setSelectedTokens([])}
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                        <Button size="sm" disabled={selectedTokens.length === 0} onClick={handleSendSelected}>
                            Migrate Selected ({selectedTokens.length}) →
                        </Button>
                    </div>

                    {records.map((rec) => {
                        const tok = getToken(rec);
                        const isChecked = selectedTokens.includes(tok);
                        return (
                        <div
                            key={`${phase}-${tok}`}
                            className={`rounded-lg border bg-white overflow-hidden transition-colors ${isChecked ? 'border-blue-500 ring-1 ring-blue-200' : ''}`}
                        >
                            <div className="bg-gray-50 border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                <label className="flex items-center gap-2.5 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleToken(tok)}
                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                    />
                                    <div>
                                        <span className="text-sm font-semibold text-gray-900">{rec.title}</span>
                                        <span className="text-xs text-gray-500 ml-2">{rec.subtitle}</span>
                                    </div>
                                </label>
                                <div className="flex flex-wrap gap-1.5">
                                    {rec.validations.map((v, idx) => (
                                        <span
                                            key={idx}
                                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                                v.status === 'ok'
                                                    ? 'bg-green-100 text-green-700'
                                                    : v.status === 'warning'
                                                    ? 'bg-amber-100 text-amber-800'
                                                    : 'bg-red-100 text-red-700'
                                            }`}
                                        >
                                            {v.status === 'ok' ? (
                                                <CheckCircle2 className="w-3 h-3" />
                                            ) : v.status === 'warning' ? (
                                                <AlertTriangle className="w-3 h-3" />
                                            ) : (
                                                <XCircle className="w-3 h-3" />
                                            )}
                                            {v.label}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x">
                                <div className="p-3">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1.5">Legacy MySQL Source</div>
                                    <pre className="text-[11px] leading-relaxed bg-slate-50 rounded p-2.5 overflow-x-auto max-h-64">
                                        {JSON.stringify(rec.legacy_raw, null, 2)}
                                    </pre>
                                </div>
                                <div className="p-3">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 mb-1.5">Mapped New PostgreSQL Record</div>
                                    <pre className="text-[11px] leading-relaxed bg-emerald-50/40 rounded p-2.5 overflow-x-auto max-h-64">
                                        {JSON.stringify(rec.mapped_target, null, 2)}
                                    </pre>
                                </div>
                            </div>
                        </div>
                        );
                    })}
                </div>
            )}

            <div className="flex justify-end">
                <Button onClick={onNext}>Continue to Execute Migration →</Button>
            </div>
        </div>
    );
}

'use client';

import React, { useRef, useState } from 'react';
import { LegacyServiceMapping, MigrationApi, MappingsResponse } from '../migration';
import { Button } from '@/components/ui/button';
import { CheckCircle2, ChevronDown, ChevronRight, Download, Loader2, Save, Search, Upload } from 'lucide-react';
import { toast } from 'sonner';

interface ServiceMapperTabProps {
    orgId: number | null;
    data: MappingsResponse | null;
    setData: (d: MappingsResponse) => void;
    onNext: () => void;
}

export default function ServiceMapperTab({ orgId, data, setData, onNext }: ServiceMapperTabProps) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [expanded, setExpanded] = useState<Record<number, boolean>>({});
    const fileRef = useRef<HTMLInputElement>(null);

    const mappings = data?.mappings || [];
    const catalog = data?.target_catalog || [];

    const handleDiscover = async () => {
        setLoading(true);
        try {
            const res = await MigrationApi.discoverMappings(orgId);
            setData(res.data);
            toast.success(res.message);
        } catch (err: any) {
            toast.error(err.message || 'Discovery failed');
        } finally {
            setLoading(false);
        }
    };

    const updateRow = (id: number, patch: Partial<LegacyServiceMapping>) => {
        if (!data) return;
        setData({
            ...data,
            mappings: data.mappings.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        });
    };

    const updateOptionRow = (svcMapId: number, optId: number, newOptionId: number | null) => {
        if (!data) return;
        setData({
            ...data,
            mappings: data.mappings.map((m) =>
                m.id === svcMapId
                    ? {
                          ...m,
                          option_mappings: m.option_mappings.map((o) =>
                              o.id === optId ? { ...o, new_product_option_id: newOptionId } : o
                          ),
                      }
                    : m
            ),
        });
    };

    const handleSave = async (verifyAllReady = false) => {
        if (!data) return;
        setSaving(true);
        try {
            const payload = data.mappings.map((m) => ({
                ...m,
                is_verified: verifyAllReady
                    ? m.mapping_action !== 'map_to_service' || Boolean(m.new_service_id)
                    : m.is_verified,
            }));
            const res = await MigrationApi.saveMappings(orgId, payload);
            setData(res.data);
            toast.success(verifyAllReady ? 'All mapped services verified & locked!' : res.message);
        } catch (err: any) {
            toast.error(err.message || 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    const handleExport = async () => {
        try {
            const json = await MigrationApi.exportMappings(orgId);
            const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'legacy_service_map.json';
            a.click();
            URL.revokeObjectURL(url);
            toast.success('Exported legacy_service_map.json');
        } catch (err: any) {
            toast.error(err.message || 'Export failed');
        }
    };

    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const json = JSON.parse(text);
            const res = await MigrationApi.importMappings(orgId, json);
            setData(res.data);
            toast.success(res.message);
        } catch (err: any) {
            toast.error(err.message || 'Import failed');
        } finally {
            e.target.value = '';
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
                <div>
                    <h3 className="text-sm font-semibold text-gray-900">One-Time Service &amp; Option Mapper</h3>
                    <p className="text-xs text-gray-500">
                        Map legacy services to your new catalog once. Export JSON from Staging and import directly into Prod.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={handleDiscover} disabled={loading}>
                        {loading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Search className="w-3.5 h-3.5 mr-1.5" />}
                        Discover Services
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExport} disabled={mappings.length === 0}>
                        <Download className="w-3.5 h-3.5 mr-1.5" /> Export JSON
                    </Button>
                    <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
                    <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                        <Upload className="w-3.5 h-3.5 mr-1.5" /> Import JSON
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleSave(false)} disabled={saving || mappings.length === 0}>
                        {saving ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
                        Save Draft
                    </Button>
                    <Button size="sm" onClick={() => handleSave(true)} disabled={saving || mappings.length === 0}>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Verify &amp; Lock All
                    </Button>
                </div>
            </div>

            {data && (
                <div className="flex items-center gap-4 text-xs px-1">
                    <span className="text-gray-600">Total: <strong className="text-gray-900">{data.summary.total}</strong></span>
                    <span className="text-green-700">Verified: <strong>{data.summary.verified}</strong></span>
                    <span className={data.summary.unverified_active > 0 ? 'text-amber-700 font-medium' : 'text-gray-500'}>
                        Unverified Active: <strong>{data.summary.unverified_active}</strong>
                    </span>
                </div>
            )}

            <div className="rounded-lg border bg-white overflow-x-auto">
                <table className="w-full text-xs">
                    <thead className="bg-gray-50 border-b text-left text-gray-600">
                        <tr>
                            <th className="p-3 w-8"></th>
                            <th className="p-3">Legacy Service</th>
                            <th className="p-3">Usage</th>
                            <th className="p-3">Action</th>
                            <th className="p-3">New Target Service (Payout Default)</th>
                            <th className="p-3 text-center">Verified</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {mappings.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="p-8 text-center text-gray-500">
                                    Click <strong>Discover Services</strong> above to scan the legacy database and auto-suggest matches.
                                </td>
                            </tr>
                        ) : (
                            mappings.map((m) => {
                                const targetSvc = catalog.find((c) => c.id === m.new_service_id);
                                const isOpen = Boolean(expanded[m.id]);
                                return (
                                    <React.Fragment key={m.id}>
                                        <tr className="hover:bg-gray-50/70">
                                            <td className="p-3">
                                                {m.option_mappings?.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpanded((p) => ({ ...p, [m.id]: !p[m.id] }))}
                                                        className="text-gray-500 hover:text-gray-800"
                                                    >
                                                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                                    </button>
                                                )}
                                            </td>
                                            <td className="p-3">
                                                <div className="font-semibold text-gray-900">{m.legacy_service_name}</div>
                                                <div className="text-[11px] text-gray-400">#{m.legacy_service_id} {m.legacy_service_type ? `• ${m.legacy_service_type}` : ''}</div>
                                            </td>
                                            <td className="p-3 text-gray-600">
                                                <div>{m.vendor_usage_count} vendor(s)</div>
                                                <div className="text-[11px] text-gray-400">{m.schedule_usage_count} job(s)</div>
                                            </td>
                                            <td className="p-3">
                                                <select
                                                    className="rounded border px-2 py-1.5 text-xs bg-white"
                                                    value={m.mapping_action}
                                                    onChange={(e) =>
                                                        updateRow(m.id, {
                                                            mapping_action: e.target.value as any,
                                                            new_service_id: e.target.value === 'map_to_service' ? m.new_service_id : null,
                                                        })
                                                    }
                                                >
                                                    <option value="map_to_service">Map to New Service</option>
                                                    <option value="vendor_break">Vendor Break (REST_BREAK)</option>
                                                    <option value="ignore">Ignore (Pseudo-Service)</option>
                                                </select>
                                            </td>
                                            <td className="p-3">
                                                {m.mapping_action === 'map_to_service' ? (
                                                    <div className="space-y-1">
                                                        <select
                                                            className="w-full max-w-xs rounded border px-2 py-1.5 text-xs bg-white"
                                                            value={m.new_service_id ?? ''}
                                                            onChange={(e) =>
                                                                updateRow(m.id, {
                                                                    new_service_id: e.target.value ? Number(e.target.value) : null,
                                                                })
                                                            }
                                                        >
                                                            <option value="">— Select New Service —</option>
                                                            {catalog.map((c) => (
                                                                <option key={c.id} value={c.id}>
                                                                    {c.name} ({c.vendor_pay_type}: ${Number(c.vendor_price || 0).toFixed(2)})
                                                                </option>
                                                            ))}
                                                        </select>
                                                        {m.option_mappings?.length > 0 && (
                                                            <div className="text-[11px] text-gray-400">{m.option_mappings.length} pricing option(s)</div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-gray-400 italic">
                                                        {m.mapping_action === 'vendor_break' ? 'Migrated as vendor_breaks' : 'Skipped during migration'}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-3 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={m.is_verified}
                                                    onChange={(e) => updateRow(m.id, { is_verified: e.target.checked })}
                                                    className="h-4 w-4 accent-green-600"
                                                />
                                            </td>
                                        </tr>
                                        {isOpen && m.option_mappings?.length > 0 && (
                                            <tr className="bg-slate-50">
                                                <td colSpan={6} className="p-3 pl-12">
                                                    <div className="text-[11px] font-semibold text-gray-600 mb-2">Pricing Option Mappings</div>
                                                    <div className="space-y-1.5">
                                                        {m.option_mappings.map((opt) => (
                                                            <div key={opt.id} className="flex flex-wrap items-center gap-3 text-xs">
                                                                <span className="w-56 text-gray-800">
                                                                    {opt.legacy_option_title}
                                                                    {opt.legacy_price != null && <span className="text-gray-400 ml-1">(${opt.legacy_price})</span>}
                                                                </span>
                                                                <span className="text-gray-400">→</span>
                                                                <select
                                                                    className="rounded border px-2 py-1 text-xs bg-white min-w-[220px]"
                                                                    value={opt.new_product_option_id ?? ''}
                                                                    onChange={(e) =>
                                                                        updateOptionRow(m.id, opt.id, e.target.value ? Number(e.target.value) : null)
                                                                    }
                                                                >
                                                                    <option value="">— None / Auto —</option>
                                                                    {(targetSvc?.product_options || []).map((po) => (
                                                                        <option key={po.id} value={po.id}>
                                                                            {po.title} (${po.amount.toFixed(2)})
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <div className="flex justify-end">
                <Button onClick={onNext}>Continue to Side-by-Side Preview →</Button>
            </div>
        </div>
    );
}

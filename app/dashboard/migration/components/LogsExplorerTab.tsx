'use client';

import React, { useEffect, useState } from 'react';
import { MigrationApi, MigrationLogItem, MigrationRun } from '../migration';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

interface LogsExplorerTabProps {
    runs: MigrationRun[];
    selectedRunUuid: string;
    setSelectedRunUuid: (uuid: string) => void;
}

export default function LogsExplorerTab({ runs, selectedRunUuid, setSelectedRunUuid }: LogsExplorerTabProps) {
    const [level, setLevel] = useState<'all' | 'error' | 'warning' | 'info'>('all');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(false);
    const [logs, setLogs] = useState<MigrationLogItem[]>([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [expandedId, setExpandedId] = useState<number | null>(null);

    const loadLogs = async (targetUuid = selectedRunUuid, targetPage = page, targetLevel = level) => {
        if (!targetUuid) return;
        setLoading(true);
        try {
            const res = await MigrationApi.getLogs(targetUuid, {
                level: targetLevel,
                search: search.trim() || undefined,
                page: targetPage,
            });
            setLogs(res.data || []);
            setMeta({ current_page: res.current_page, last_page: res.last_page, total: res.total });
        } catch (err: any) {
            toast.error(err.message || 'Failed to load logs');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (selectedRunUuid) {
            loadLogs(selectedRunUuid, 1, level);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedRunUuid, level]);

    const handleExport = async (fmt: 'csv' | 'json') => {
        if (!selectedRunUuid) return;
        try {
            await MigrationApi.downloadLogs(selectedRunUuid, fmt);
        } catch (err: any) {
            toast.error(err.message || 'Export failed');
        }
    };

    return (
        <div className="space-y-4">
            <div className="rounded-lg border bg-white p-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Migration Run</label>
                        <select
                            className="block rounded border px-2.5 py-2 text-xs bg-white min-w-[220px]"
                            value={selectedRunUuid}
                            onChange={(e) => {
                                setSelectedRunUuid(e.target.value);
                                setPage(1);
                            }}
                        >
                            <option value="">— Select Run —</option>
                            {runs.map((r) => (
                                <option key={r.uuid} value={r.uuid}>
                                    #{r.id} • {r.phase} ({r.mode}) — {r.status}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex rounded border overflow-hidden">
                        {(['all', 'error', 'warning', 'info'] as const).map((lv) => (
                            <button
                                key={lv}
                                type="button"
                                onClick={() => {
                                    setLevel(lv);
                                    setPage(1);
                                }}
                                className={`px-3 py-2 text-xs font-medium capitalize ${
                                    level === lv ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                                }`}
                            >
                                {lv}
                            </button>
                        ))}
                    </div>
                    <Input
                        className="h-9 text-xs w-52"
                        placeholder="Search message or legacy ID"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && loadLogs(selectedRunUuid, 1, level)}
                    />
                    <Button variant="outline" size="sm" onClick={() => loadLogs(selectedRunUuid, 1, level)} disabled={loading || !selectedRunUuid}>
                        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    </Button>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={!selectedRunUuid} onClick={() => handleExport('csv')}>
                        <Download className="w-3.5 h-3.5 mr-1.5" /> CSV
                    </Button>
                    <Button variant="outline" size="sm" disabled={!selectedRunUuid} onClick={() => handleExport('json')}>
                        <Download className="w-3.5 h-3.5 mr-1.5" /> JSON
                    </Button>
                </div>
            </div>

            <div className="rounded-lg border bg-white overflow-x-auto">
                <table className="w-full text-xs">
                    <thead className="bg-gray-50 border-b text-left text-gray-600">
                        <tr>
                            <th className="p-3 w-20">Level</th>
                            <th className="p-3 w-32">Entity</th>
                            <th className="p-3 w-24">Legacy ID</th>
                            <th className="p-3">Message</th>
                            <th className="p-3 w-40">Time</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {logs.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="p-8 text-center text-gray-500">
                                    {selectedRunUuid ? 'No logs match your current filter.' : 'Select a migration run to view logs.'}
                                </td>
                            </tr>
                        ) : (
                            logs.map((lg) => (
                                <React.Fragment key={lg.id}>
                                    <tr
                                        className={`hover:bg-gray-50/70 ${lg.context_json ? 'cursor-pointer' : ''}`}
                                        onClick={() => lg.context_json && setExpandedId(expandedId === lg.id ? null : lg.id)}
                                    >
                                        <td className="p-3">
                                            <span
                                                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                                    lg.level === 'error'
                                                        ? 'bg-red-100 text-red-700'
                                                        : lg.level === 'warning'
                                                        ? 'bg-amber-100 text-amber-800'
                                                        : 'bg-blue-100 text-blue-700'
                                                }`}
                                            >
                                                {lg.level}
                                            </span>
                                        </td>
                                        <td className="p-3 font-mono text-gray-600">{lg.entity_type || '—'}</td>
                                        <td className="p-3 font-mono text-gray-700">{lg.legacy_id ?? '—'}</td>
                                        <td className="p-3 text-gray-900">{lg.message}</td>
                                        <td className="p-3 text-gray-400">{lg.created_at ? new Date(lg.created_at).toLocaleString() : '—'}</td>
                                    </tr>
                                    {expandedId === lg.id && lg.context_json && (
                                        <tr className="bg-slate-50">
                                            <td colSpan={5} className="p-3 pl-6">
                                                <pre className="text-[11px] overflow-x-auto">{JSON.stringify(lg.context_json, null, 2)}</pre>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {meta.last_page > 1 && (
                <div className="flex items-center justify-between text-xs text-gray-600">
                    <span>Showing page {meta.current_page} of {meta.last_page} ({meta.total} entries)</span>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={meta.current_page <= 1}
                            onClick={() => {
                                const next = meta.current_page - 1;
                                setPage(next);
                                loadLogs(selectedRunUuid, next, level);
                            }}
                        >
                            Previous
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={meta.current_page >= meta.last_page}
                            onClick={() => {
                                const next = meta.current_page + 1;
                                setPage(next);
                                loadLogs(selectedRunUuid, next, level);
                            }}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

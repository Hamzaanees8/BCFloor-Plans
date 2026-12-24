'use client';

import React, { useState } from 'react';
import { MigrationApi, MigrationRun, RollbackPreview, VerificationReport } from '../migration';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle, CheckCircle2, FileText, Loader2, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import { toast } from 'sonner';

interface RunHistoryRollbackTabProps {
    orgId: number | null;
    runs: MigrationRun[];
    launchDate: string;
    inFlightDays: number;
    onRefreshRuns: () => void;
    onViewLogs: (runUuid: string) => void;
}

export default function RunHistoryRollbackTab({
    orgId,
    runs,
    launchDate,
    inFlightDays,
    onRefreshRuns,
    onViewLogs,
}: RunHistoryRollbackTabProps) {
    const [verifying, setVerifying] = useState(false);
    const [report, setReport] = useState<VerificationReport | null>(null);

    const [rbRun, setRbRun] = useState<MigrationRun | null>(null);
    const [rbPreview, setRbPreview] = useState<RollbackPreview | null>(null);
    const [rbLoading, setRbLoading] = useState(false);
    const [cascade, setCascade] = useState(false);
    const [rollingBack, setRollingBack] = useState(false);

    const handleVerify = async () => {
        setVerifying(true);
        try {
            const res = await MigrationApi.verify(orgId, launchDate, inFlightDays);
            setReport(res);
            if (res.passed) {
                toast.success('All verification checks passed!');
            } else {
                toast.warning('Some verification checks require attention.');
            }
        } catch (err: any) {
            toast.error(err.message || 'Verification failed');
        } finally {
            setVerifying(false);
        }
    };

    const openRollback = async (run: MigrationRun) => {
        setRbRun(run);
        setRbPreview(null);
        setCascade(false);
        setRbLoading(true);
        try {
            const prev = await MigrationApi.rollbackPreview(run.uuid);
            setRbPreview(prev);
        } catch (err: any) {
            toast.error(err.message || 'Failed to load rollback preview');
            setRbRun(null);
        } finally {
            setRbLoading(false);
        }
    };

    const confirmRollback = async () => {
        if (!rbRun) return;
        setRollingBack(true);
        try {
            const res = await MigrationApi.executeRollback(rbRun.uuid, cascade);
            toast.success(res.message);
            setRbRun(null);
            onRefreshRuns();
        } catch (err: any) {
            toast.error(err.message || 'Rollback failed');
        } finally {
            setRollingBack(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Verification Scorecard */}
            <div className="rounded-lg border bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-gray-900">Post-Migration Verification Scorecard</h3>
                        <p className="text-xs text-gray-500">Audits count parity, bcrypt hash validity, asymmetric vendor FKs, and future schedule integrity.</p>
                    </div>
                    <Button size="sm" onClick={handleVerify} disabled={verifying}>
                        {verifying ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />}
                        Run Verification Audit
                    </Button>
                </div>

                {report && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t">
                        {report.checks.map((c) => (
                            <div
                                key={c.key}
                                className={`rounded-md border p-3 text-xs ${
                                    !c.passed
                                        ? 'border-red-200 bg-red-50'
                                        : c.warning
                                        ? 'border-amber-200 bg-amber-50'
                                        : 'border-emerald-200 bg-emerald-50/60'
                                }`}
                            >
                                <div className="flex items-center gap-2 font-semibold text-gray-900">
                                    {!c.passed ? (
                                        <XCircle className="w-4 h-4 text-red-600" />
                                    ) : c.warning ? (
                                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                                    ) : (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                    )}
                                    <span>{c.label}</span>
                                </div>
                                <p className="text-gray-600 mt-1 pl-6">{c.detail}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Run History Table */}
            <div className="rounded-lg border bg-white overflow-x-auto">
                <table className="w-full text-xs">
                    <thead className="bg-gray-50 border-b text-left text-gray-600">
                        <tr>
                            <th className="p-3">Run</th>
                            <th className="p-3">Phase / Mode</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">Counts (C / U / S / W / E)</th>
                            <th className="p-3">Started</th>
                            <th className="p-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {runs.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="p-8 text-center text-gray-500">No migration runs yet.</td>
                            </tr>
                        ) : (
                            runs.map((r) => (
                                <tr key={r.uuid} className="hover:bg-gray-50/70">
                                    <td className="p-3 font-medium text-gray-900">#{r.id}</td>
                                    <td className="p-3">
                                        <span className="font-semibold capitalize">{r.phase}</span>
                                        <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-medium ${r.mode === 'execute' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                                            {r.mode === 'execute' ? 'LIVE' : 'DRY RUN'}
                                        </span>
                                    </td>
                                    <td className="p-3">
                                        <span
                                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                                r.status === 'completed'
                                                    ? 'bg-green-100 text-green-700'
                                                    : r.status === 'rolled_back'
                                                    ? 'bg-purple-100 text-purple-700'
                                                    : r.status === 'failed'
                                                    ? 'bg-red-100 text-red-700'
                                                    : 'bg-amber-100 text-amber-700'
                                            }`}
                                        >
                                            {r.status === 'rolled_back' ? 'Rolled Back (0 Residuals)' : r.status}
                                        </span>
                                    </td>
                                    <td className="p-3 font-mono text-[11px]">
                                        <span className="text-emerald-700">{r.created_count}</span> /{' '}
                                        <span className="text-blue-700">{r.updated_count}</span> /{' '}
                                        <span className="text-gray-500">{r.skipped_count}</span> /{' '}
                                        <span className="text-amber-700">{r.warning_count}</span> /{' '}
                                        <span className="text-red-700">{r.error_count}</span>
                                    </td>
                                    <td className="p-3 text-gray-500">
                                        {r.started_at ? new Date(r.started_at).toLocaleString() : '—'}
                                    </td>
                                    <td className="p-3 text-right space-x-2 whitespace-nowrap">
                                        <Button variant="outline" size="sm" onClick={() => onViewLogs(r.uuid)}>
                                            <FileText className="w-3 h-3 mr-1" /> Logs
                                        </Button>
                                        {r.mode === 'execute' && r.status !== 'rolled_back' && (
                                            <Button variant="destructive" size="sm" onClick={() => openRollback(r)}>
                                                <RotateCcw className="w-3 h-3 mr-1" /> Rollback
                                            </Button>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Rollback Confirmation Modal */}
            <Dialog open={Boolean(rbRun)} onOpenChange={(o) => !o && setRbRun(null)}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-700">
                            <RotateCcw className="w-5 h-5" /> Zero-Residual Rollback — Run #{rbRun?.id}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Replays every recorded insert and pre-update snapshot in strict reverse order and verifies 0 residual rows remain.
                        </DialogDescription>
                    </DialogHeader>

                    {rbLoading ? (
                        <div className="py-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-gray-500" /></div>
                    ) : rbPreview && !rbPreview.can_rollback ? (
                        <p className="text-xs text-gray-600 py-4">{rbPreview.reason}</p>
                    ) : rbPreview ? (
                        <div className="space-y-4 text-xs">
                            <div className="rounded border overflow-hidden">
                                <table className="w-full">
                                    <thead className="bg-gray-50 border-b text-left">
                                        <tr>
                                            <th className="p-2">Table</th>
                                            <th className="p-2 text-right">Rows Deleted</th>
                                            <th className="p-2 text-right">Snapshots Restored</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {rbPreview.tables.map((t) => (
                                            <tr key={t.table_name}>
                                                <td className="p-2 font-mono">{t.table_name}</td>
                                                <td className="p-2 text-right text-red-700 font-semibold">{t.to_delete}</td>
                                                <td className="p-2 text-right text-blue-700 font-semibold">{t.to_restore}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {rbPreview.dependent_runs.length > 0 && (
                                <div className="rounded border border-amber-200 bg-amber-50 p-3 space-y-2">
                                    <div className="font-semibold text-amber-800 flex items-center gap-1.5">
                                        <AlertTriangle className="w-4 h-4" /> Dependent Later Run(s) Detected
                                    </div>
                                    <ul className="list-disc pl-5 text-amber-700 space-y-0.5">
                                        {rbPreview.dependent_runs.map((d) => (
                                            <li key={d.uuid}>Run #{d.id} ({d.phase}) — {d.created_count} created, {d.updated_count} updated</li>
                                        ))}
                                    </ul>
                                    <label className="flex items-center gap-2 pt-1 font-medium text-amber-900 cursor-pointer">
                                        <input type="checkbox" checked={cascade} onChange={(e) => setCascade(e.target.checked)} />
                                        Also roll back dependent runs first in reverse order (LIFO)
                                    </label>
                                </div>
                            )}
                        </div>
                    ) : null}

                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setRbRun(null)} disabled={rollingBack}>Cancel</Button>
                        <Button
                            variant="destructive"
                            size="sm"
                            onClick={confirmRollback}
                            disabled={rollingBack || rbLoading || !rbPreview?.can_rollback || (Boolean(rbPreview?.requires_cascade) && !cascade)}
                        >
                            {rollingBack && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                            Confirm Zero-Residual Rollback
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

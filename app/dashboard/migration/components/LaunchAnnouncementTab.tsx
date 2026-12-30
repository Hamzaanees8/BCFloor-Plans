'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AnnouncementApi,
    AnnouncementAudience,
    AnnouncementCampaign,
    AnnouncementRecipientItem,
    AnnouncementScope,
    AnnouncementSettings,
    AnnouncementTemplatesResponse,
} from '../migration';
import RichTextEditor from '@/app/dashboard/calendar/components/RichTextEditor';
import EmailEditorCanvasWrapper from '@/components/EmailEditorCanvasWrapper';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    Clock,
    Eye,
    Loader2,
    Mail,
    Pause,
    Pencil,
    Play,
    RefreshCw,
    RotateCcw,
    Save,
    Send,
    ShieldCheck,
    Square,
    Zap,
} from 'lucide-react';
import { toast } from 'sonner';

interface LaunchAnnouncementTabProps {
    orgId: number | null;
}

const DEFAULT_THROTTLE: AnnouncementSettings = {
    min_chunk_size: 5,
    max_chunk_size: 12,
    min_delay_minutes: 8,
    max_delay_minutes: 20,
    per_email_jitter_min_sec: 3,
    per_email_jitter_max_sec: 7,
    max_per_hour: 50,
    max_per_day: 250,
    auto_pause_consecutive_failures: 5,
    send_window_start: '08:00',
    send_window_end: '19:00',
    timezone: 'America/Vancouver',
};

const FALLBACK_TAGS: { tag: string; label: string; group: string }[] = [
    { tag: '{{first_name}}', label: 'First Name', group: 'Recipient' },
    { tag: '{{last_name}}', label: 'Last Name', group: 'Recipient' },
    { tag: '{{full_name}}', label: 'Full Name', group: 'Recipient' },
    { tag: '{{email}}', label: 'Email Address', group: 'Recipient' },
    { tag: '{{company_name}}', label: 'Company / Brokerage', group: 'Recipient' },
    { tag: '{{organization_name}}', label: 'Organization Name', group: 'Portal' },
    { tag: '{{portal_login_url}}', label: 'Portal Login URL', group: 'Links' },
    { tag: '{{setup_password_url}}', label: '1-Click Setup Password URL', group: 'Links' },
    { tag: '{{support_email}}', label: 'Support Email', group: 'Portal' },
    {
        tag: '{{#if requires_password_setup}}Click here to set your password: {{setup_password_url}}{{else}}Sign in with your existing password at {{portal_login_url}}{{/if}}',
        label: 'Conditional: Setup vs Existing Password',
        group: 'Logic',
    },
];

const FALLBACK_TEMPLATES: Record<AnnouncementAudience, { subject: string; content: string }> = {
    agents: {
        subject: 'Welcome to the New {{organization_name}} Portal!',
        content: `<h2 style="margin:0 0 12px 0;font-size:22px;color:#111827;">Hi {{first_name}}, our new booking portal is live!</h2>
<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#374151;">We&rsquo;re excited to welcome you to the upgraded <strong>{{organization_name}}</strong> platform! Your account, branding, and upcoming bookings are ready to go &mdash; faster ordering, cleaner tour delivery, and easier invoice tracking all in one place.</p>
<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#374151;">{{#if requires_password_setup}}To access your account for the first time, click below to create your password:<br><br><a href="{{setup_password_url}}" style="display:inline-block;padding:12px 22px;background:#2563EB;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Set Your Password &amp; Sign In</a>{{else}}Sign in right away using your <strong>existing password</strong> and email (<strong>{{email}}</strong>):<br><br><a href="{{portal_login_url}}" style="display:inline-block;padding:12px 22px;background:#2563EB;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Open the New Portal</a>{{/if}}</p>
<div style="margin:18px 0;padding:14px 16px;background:#F3F4F6;border-radius:8px;font-size:14px;line-height:1.6;color:#374151;">
  <strong>What&rsquo;s waiting for you:</strong>
  <ul style="margin:8px 0 0 18px;padding:0;">
    <li>Book new shoots in seconds with live availability.</li>
    <li>Track your upcoming and in-flight orders effortlessly.</li>
    <li>Download media and manage invoices directly from your dashboard.</li>
  </ul>
</div>
<p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">Need a hand getting started? Just reply to this email or reach us at <a href="mailto:{{support_email}}">{{support_email}}</a>.</p>
<p style="margin:16px 0 0 0;font-size:14px;color:#111827;">Warm regards,<br><strong>{{organization_name}}</strong></p>`,
    },
    vendors: {
        subject: 'Welcome to the New {{organization_name}} Vendor Portal!',
        content: `<h2 style="margin:0 0 12px 0;font-size:22px;color:#111827;">Hi {{first_name}}, we&rsquo;re live on our new portal!</h2>
<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#374151;">We have officially upgraded <strong>{{organization_name}}</strong> to our brand-new scheduling &amp; delivery platform. Your upcoming assignments, work hours, and profile have been moved over so you can hit the ground running.</p>
<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#374151;">{{#if requires_password_setup}}To access your account for the first time, please set your password using the secure 1-click link below:<br><br><a href="{{setup_password_url}}" style="display:inline-block;padding:12px 22px;background:#2563EB;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Set Your Password &amp; Sign In</a>{{else}}You can sign in right away using your <strong>existing password</strong> and email (<strong>{{email}}</strong>):<br><br><a href="{{portal_login_url}}" style="display:inline-block;padding:12px 22px;background:#2563EB;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Sign In to Vendor Portal</a>{{/if}}</p>
<div style="margin:18px 0;padding:14px 16px;background:#F3F4F6;border-radius:8px;font-size:14px;line-height:1.6;color:#374151;">
  <strong>Quick Day-1 Checklist:</strong>
  <ul style="margin:8px 0 0 18px;padding:0;">
    <li>Connect your Google Calendar so future bookings stay in sync.</li>
    <li>Double-check your working hours and service area.</li>
    <li>Review your upcoming assigned shoots.</li>
  </ul>
</div>
<p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">If you have any trouble logging in, simply reply to this email or contact us at <a href="mailto:{{support_email}}">{{support_email}}</a>.</p>
<p style="margin:16px 0 0 0;font-size:14px;color:#111827;">Thanks for being part of the team,<br><strong>{{organization_name}}</strong></p>`,
    },
};

export default function LaunchAnnouncementTab({ orgId }: LaunchAnnouncementTabProps) {
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [meta, setMeta] = useState<AnnouncementTemplatesResponse | null>(null);
    const [audience, setAudience] = useState<AnnouncementAudience>('agents');
    const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');

    // Editable drafts keyed by audience (initialized with polished defaults so editor is never blank)
    const [drafts, setDrafts] = useState<Record<AnnouncementAudience, { subject: string; content: string }>>({
        agents: { ...FALLBACK_TEMPLATES.agents },
        vendors: { ...FALLBACK_TEMPLATES.vendors },
    });
    const [editorKey, setEditorKey] = useState(0);
    const [textToInsert, setTextToInsert] = useState('');
    const [savingTemplate, setSavingTemplate] = useState(false);

    // Preview & Test Send
    const [sampleId, setSampleId] = useState<number | null>(null);
    const [previewData, setPreviewData] = useState<{ subject: string; html: string; sample_recipient: any } | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [testEmail, setTestEmail] = useState('');
    const [sendingTest, setSendingTest] = useState(false);

    // Campaign Launcher Controls
    const [scope, setScope] = useState<AnnouncementScope>('migrated_only');
    const [skipPrev, setSkipPrev] = useState(true);
    const [selectionFilter, setSelectionFilter] = useState('');
    const [maxRecords, setMaxRecords] = useState<number | ''>('');
    const [replyTo, setReplyTo] = useState('');
    const [settings, setSettings] = useState<AnnouncementSettings>(DEFAULT_THROTTLE);
    const [launching, setLaunching] = useState(false);

    // Campaigns & Recipient Log
    const [campaigns, setCampaigns] = useState<AnnouncementCampaign[]>([]);
    const [selectedCampaignUuid, setSelectedCampaignUuid] = useState<string>('');
    const [recipients, setRecipients] = useState<AnnouncementRecipientItem[]>([]);
    const [recStatus, setRecStatus] = useState<'all' | 'failed' | 'pending' | 'sent'>('all');
    const [recPage, setRecPage] = useState(1);
    const [recLastPage, setRecLastPage] = useState(1);
    const [recTotal, setRecTotal] = useState(0);
    const [recLoading, setRecLoading] = useState(false);
    const [actionBusy, setActionBusy] = useState<string | null>(null);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const [tplResult, campResult] = await Promise.allSettled([
                AnnouncementApi.getTemplates(orgId),
                AnnouncementApi.listCampaigns(orgId),
            ]);

            if (tplResult.status === 'fulfilled') {
                const tplRes = tplResult.value;
                setMeta(tplRes);
                setDrafts({
                    agents: {
                        subject: tplRes.templates.agents.subject?.trim() || FALLBACK_TEMPLATES.agents.subject,
                        content: tplRes.templates.agents.content?.trim() || FALLBACK_TEMPLATES.agents.content,
                    },
                    vendors: {
                        subject: tplRes.templates.vendors.subject?.trim() || FALLBACK_TEMPLATES.vendors.subject,
                        content: tplRes.templates.vendors.content?.trim() || FALLBACK_TEMPLATES.vendors.content,
                    },
                });
                setSettings({
                    ...DEFAULT_THROTTLE,
                    ...tplRes.default_settings,
                    portal_base_url: tplRes.organization.portal_url,
                });
                if (!replyTo && tplRes.organization.email) {
                    setReplyTo(tplRes.organization.email);
                }
                setEditorKey((k) => k + 1);
            } else {
                const errMsg = tplResult.reason?.message || 'Failed to load launch announcement templates from server.';
                setLoadError(errMsg);
                toast.error(errMsg);
            }

            if (campResult.status === 'fulfilled') {
                const campRes = campResult.value;
                setCampaigns(campRes);
                if (!selectedCampaignUuid && campRes.length > 0) {
                    setSelectedCampaignUuid(campRes[0].uuid);
                }
            }
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const refreshCampaigns = useCallback(async () => {
        try {
            const list = await AnnouncementApi.listCampaigns(orgId);
            setCampaigns(list);
        } catch {
            // silent poll failure
        }
    }, [orgId]);

    // Auto-poll every 15s while any campaign is running
    const hasRunningCampaign = campaigns.some((c) => c.status === 'running');
    useEffect(() => {
        if (!hasRunningCampaign) return;
        const timer = setInterval(refreshCampaigns, 15000);
        return () => clearInterval(timer);
    }, [hasRunningCampaign, refreshCampaigns]);

    const loadRecipients = useCallback(
        async (uuid: string, page: number, status: 'all' | 'failed' | 'pending' | 'sent', append: boolean) => {
            if (!uuid) return;
            setRecLoading(true);
            try {
                const res = await AnnouncementApi.getRecipients(uuid, {
                    status: status === 'all' ? undefined : status,
                    page,
                    per_page: 20,
                });
                setRecipients((prev) => (append ? [...prev, ...(res.data || [])] : res.data || []));
                setRecPage(res.current_page || page);
                setRecLastPage(res.last_page || 1);
                setRecTotal(res.total || 0);
            } catch (err: any) {
                toast.error(err.message || 'Failed to load recipients');
            } finally {
                setRecLoading(false);
            }
        },
        []
    );

    useEffect(() => {
        if (selectedCampaignUuid) {
            loadRecipients(selectedCampaignUuid, 1, recStatus, false);
        }
    }, [selectedCampaignUuid, recStatus, loadRecipients]);

    const currentDraft = drafts[audience];
    const currentSamples = useMemo(() => meta?.sample_recipients?.[audience] || [], [meta, audience]);

    const switchAudience = (next: AnnouncementAudience) => {
        setAudience(next);
        setSampleId(null);
        setPreviewData(null);
        setViewMode('edit');
        setEditorKey((k) => k + 1);
    };

    const handleSaveTemplate = async () => {
        setSavingTemplate(true);
        try {
            const res = await AnnouncementApi.saveTemplate(orgId, audience, {
                subject: currentDraft.subject,
                content: currentDraft.content,
            });
            setDrafts((prev) => ({
                ...prev,
                [audience]: { subject: res.data.subject, content: res.data.content },
            }));
            toast.success(res.message || 'Template saved.');
        } catch (err: any) {
            toast.error(err.message || 'Failed to save template');
        } finally {
            setSavingTemplate(false);
        }
    };

    const handleOpenPreview = async () => {
        setViewMode('preview');
        setPreviewLoading(true);
        try {
            const data = await AnnouncementApi.preview({
                organization_id: orgId,
                audience,
                subject: currentDraft.subject,
                content: currentDraft.content,
                sample_recipient_id: sampleId,
                portal_base_url: settings.portal_base_url || undefined,
            });
            setPreviewData(data);
        } catch (err: any) {
            toast.error(err.message || 'Failed to render preview');
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleSendTest = async () => {
        if (!testEmail.trim()) {
            toast.error('Enter a test recipient email address.');
            return;
        }
        setSendingTest(true);
        try {
            const res = await AnnouncementApi.sendTest({
                organization_id: orgId,
                audience,
                subject: currentDraft.subject,
                content: currentDraft.content,
                test_email: testEmail.trim(),
                sample_recipient_id: sampleId,
                portal_base_url: settings.portal_base_url || undefined,
                reply_to: replyTo.trim() || undefined,
            });
            toast.success(res.message || 'Test email sent!');
        } catch (err: any) {
            toast.error(err.message || 'Failed to send test email');
        } finally {
            setSendingTest(false);
        }
    };

    const estimatedEligible = useMemo(() => {
        if (!meta) return 0;
        const base =
            audience === 'agents'
                ? scope === 'migrated_only'
                    ? meta.stats.agents_migrated
                    : meta.stats.agents_all_active
                : scope === 'migrated_only'
                ? meta.stats.vendors_migrated
                : meta.stats.vendors_all_active;
        if (scope === 'selected' && maxRecords !== '' && Number(maxRecords) > 0) {
            return Number(maxRecords);
        }
        const already = audience === 'agents' ? meta.stats.agents_already_announced : meta.stats.vendors_already_announced;
        const raw = skipPrev ? Math.max(0, base - already) : base;
        return maxRecords !== '' && Number(maxRecords) > 0 ? Math.min(raw, Number(maxRecords)) : raw;
    }, [meta, audience, scope, skipPrev, maxRecords]);

    const estimateText = useMemo(() => {
        if (estimatedEligible <= 0) return '0 recipients currently eligible';
        const avgChunk = Math.max(1, (settings.min_chunk_size + settings.max_chunk_size) / 2);
        const avgDelay = Math.max(1, (settings.min_delay_minutes + settings.max_delay_minutes) / 2);
        const waves = Math.ceil(estimatedEligible / avgChunk);
        const totalMins = Math.round(Math.max(0, waves - 1) * avgDelay);
        const hours = (totalMins / 60).toFixed(1);
        return `~${estimatedEligible} recipients ≈ ${waves} random wave(s) over ~${totalMins < 90 ? `${totalMins} min` : `${hours} hrs`}`;
    }, [estimatedEligible, settings.min_chunk_size, settings.max_chunk_size, settings.min_delay_minutes, settings.max_delay_minutes]);

    const handleLaunchCampaign = async () => {
        if (!currentDraft.subject.trim() || !currentDraft.content.trim()) {
            toast.error('Subject and email body are required.');
            return;
        }
        const confirmed = window.confirm(
            `Start sending the ${audience.toUpperCase()} Launch Announcement campaign?\n\n` +
                `• Scope: ${scope.replace('_', ' ')}\n` +
                `• Random chunks: ${settings.min_chunk_size}–${settings.max_chunk_size} emails\n` +
                `• Random gap: ${settings.min_delay_minutes}–${settings.max_delay_minutes} minutes\n` +
                `• Caps: ${settings.max_per_hour}/hr, ${settings.max_per_day}/day\n` +
                `• Auto-pause after ${settings.auto_pause_consecutive_failures} consecutive failures`
        );
        if (!confirmed) return;

        setLaunching(true);
        try {
            const res = await AnnouncementApi.startCampaign({
                organization_id: orgId,
                audience,
                subject: currentDraft.subject,
                body_html: currentDraft.content,
                recipient_scope: scope,
                skip_previously_announced: skipPrev,
                selection_filter: selectionFilter.trim() || undefined,
                max_records: maxRecords !== '' && Number(maxRecords) > 0 ? Number(maxRecords) : null,
                reply_to: replyTo.trim() || undefined,
                settings,
            });
            toast.success(res.message);
            setCampaigns((prev) => [res.data, ...prev]);
            setSelectedCampaignUuid(res.data.uuid);
            await loadRecipients(res.data.uuid, 1, 'all', false);
        } catch (err: any) {
            toast.error(err.message || 'Failed to launch campaign');
        } finally {
            setLaunching(false);
        }
    };

    const runCampaignAction = async (
        uuid: string,
        action: 'pause' | 'resume' | 'cancel' | 'retry' | 'next_batch'
    ) => {
        setActionBusy(`${uuid}:${action}`);
        try {
            if (action === 'pause') {
                await AnnouncementApi.pause(uuid);
                toast.info('Campaign paused.');
            } else if (action === 'resume') {
                await AnnouncementApi.resume(uuid);
                toast.success('Campaign resumed.');
            } else if (action === 'cancel') {
                if (!window.confirm('Cancel this campaign and skip all remaining pending emails?')) return;
                await AnnouncementApi.cancel(uuid);
                toast.info('Campaign cancelled.');
            } else if (action === 'retry') {
                await AnnouncementApi.retryFailed(uuid);
                toast.success('Failed recipients queued for retry.');
            } else if (action === 'next_batch') {
                const res = await AnnouncementApi.sendNextBatch(uuid);
                toast.success(res.message);
            }
            await refreshCampaigns();
            if (selectedCampaignUuid === uuid) {
                await loadRecipients(uuid, 1, recStatus, false);
            }
        } catch (err: any) {
            toast.error(err.message || 'Campaign action failed');
        } finally {
            setActionBusy(null);
        }
    };

    const selectedCampaign = campaigns.find((c) => c.uuid === selectedCampaignUuid) || null;

    if (loading) {
        return (
            <div className="p-10 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading Launch Announcement Center…
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {loadError && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                            <div className="font-semibold">Could not load saved template data from API — showing built-in defaults</div>
                            <div className="text-[11px] text-amber-800">{loadError}</div>
                        </div>
                    </div>
                    <Button variant="outline" size="sm" className="h-7 text-xs bg-white border-amber-300" onClick={loadAll}>
                        <RefreshCw className="w-3 h-3 mr-1" /> Retry
                    </Button>
                </div>
            )}

            {/* Section 1: Editable Template & Live Preview */}
            <div className="rounded-lg border bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                    <div>
                        <h3 className="text-sm font-semibold text-gray-900">
                            1. Welcome Email Template &amp; Preview
                        </h3>
                        <p className="text-xs text-gray-500">
                            Edit your Agent and Vendor go-live emails using the same rich editor as Global Settings. Supports conditional password setup links for OTP-only accounts.
                        </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => switchAudience('agents')}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
                                audience === 'agents'
                                    ? 'bg-gray-900 text-white border-gray-900'
                                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                            }`}
                        >
                            Agent Welcome ({meta?.stats.agents_migrated ?? 0} migrated)
                        </button>
                        <button
                            type="button"
                            onClick={() => switchAudience('vendors')}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
                                audience === 'vendors'
                                    ? 'bg-gray-900 text-white border-gray-900'
                                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                            }`}
                        >
                            Vendor Welcome ({meta?.stats.vendors_migrated ?? 0} migrated)
                        </button>
                    </div>
                </div>

                {/* Subject + Mode Toggle */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-8 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Email Subject Line</label>
                        <Input
                            className="h-9 text-xs bg-white"
                            value={currentDraft.subject}
                            onChange={(e) =>
                                setDrafts((prev) => ({
                                    ...prev,
                                    [audience]: { ...prev[audience], subject: e.target.value },
                                }))
                            }
                            placeholder="Welcome to the New BC Floor Plans Portal!"
                        />
                    </div>
                    <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-2">
                        <Button
                            variant={viewMode === 'edit' ? 'default' : 'outline'}
                            size="sm"
                            className="h-9 text-xs"
                            onClick={() => setViewMode('edit')}
                        >
                            <Pencil className="w-3.5 h-3.5 mr-1.5" /> Editor
                        </Button>
                        <Button
                            variant={viewMode === 'preview' ? 'default' : 'outline'}
                            size="sm"
                            className="h-9 text-xs"
                            onClick={handleOpenPreview}
                        >
                            <Eye className="w-3.5 h-3.5 mr-1.5" /> Live Preview
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 text-xs"
                            title={`Restore default ${audience} welcome template`}
                            onClick={() => {
                                if (!window.confirm(`Reset the ${audience} welcome email to the built-in default template?`)) return;
                                setDrafts((prev) => ({
                                    ...prev,
                                    [audience]: { ...FALLBACK_TEMPLATES[audience] },
                                }));
                                setEditorKey((k) => k + 1);
                                toast.info('Default template restored. Click Save to persist it.');
                            }}
                        >
                            <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 text-xs"
                            disabled={savingTemplate}
                            onClick={handleSaveTemplate}
                        >
                            {savingTemplate ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
                            Save
                        </Button>
                    </div>
                </div>

                {/* Editor or Live Preview */}
                {viewMode === 'edit' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                        <div className="lg:col-span-9">
                            <EmailEditorCanvasWrapper
                                orgName={meta?.organization.name || 'Organization'}
                                logoUrl={meta?.organization.logo}
                                primaryColor={meta?.organization.primary_color || '#2563EB'}
                                orgEmail={meta?.organization.email}
                                orgPhone={meta?.organization.phone || undefined}
                                isWhitelabel={Boolean(meta?.organization.is_whitelabel)}
                            >
                                <RichTextEditor
                                    key={`announce_${audience}_${editorKey}`}
                                    value={currentDraft.content}
                                    onChange={(val) =>
                                        setDrafts((prev) => ({
                                            ...prev,
                                            [audience]: { ...prev[audience], content: val },
                                        }))
                                    }
                                    insertText={textToInsert}
                                    onTextInserted={() => setTextToInsert('')}
                                />
                            </EmailEditorCanvasWrapper>
                        </div>
                        <div className="lg:col-span-3 rounded-lg border bg-gray-50 p-3 space-y-2.5 max-h-[680px] overflow-y-auto">
                            <div className="text-xs font-semibold text-gray-800">Dynamic Tags</div>
                            <p className="text-[11px] text-gray-500">
                                Click inside the editor, then click any tag below to insert it.
                            </p>
                            <div className="space-y-1.5">
                                {(meta?.available_tags?.length ? meta.available_tags : FALLBACK_TAGS).map((t) => (
                                    <button
                                        key={t.label}
                                        type="button"
                                        onClick={() => setTextToInsert(t.tag)}
                                        className="w-full text-left rounded-md border bg-white px-2.5 py-2 hover:border-blue-400 hover:bg-blue-50/40 transition-colors"
                                    >
                                        <div className="text-[11px] font-medium text-gray-800">{t.label}</div>
                                        <div className="text-[10px] font-mono text-blue-700 truncate">{t.tag}</div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-lg border bg-gray-50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                                <span className="font-medium text-gray-700">Preview as:</span>
                                <select
                                    className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs"
                                    value={sampleId ?? ''}
                                    onChange={(e) => {
                                        const nextId = e.target.value ? Number(e.target.value) : null;
                                        setSampleId(nextId);
                                        setTimeout(() => {
                                            AnnouncementApi.preview({
                                                organization_id: orgId,
                                                audience,
                                                subject: currentDraft.subject,
                                                content: currentDraft.content,
                                                sample_recipient_id: nextId,
                                                portal_base_url: settings.portal_base_url || undefined,
                                            }).then(setPreviewData).catch(() => {});
                                        }, 0);
                                    }}
                                >
                                    <option value="">Default Sample Recipient</option>
                                    {currentSamples.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.first_name} {s.last_name} ({s.email})
                                            {s.requires_password_setup ? ' — needs setup link' : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <Button variant="outline" size="sm" className="h-7 text-xs bg-white" onClick={handleOpenPreview}>
                                <RefreshCw className="w-3 h-3 mr-1" /> Refresh Preview
                            </Button>
                        </div>
                        {previewLoading ? (
                            <div className="p-8 text-center text-xs text-gray-500">
                                <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" /> Rendering preview…
                            </div>
                        ) : previewData ? (
                            <div className="rounded-md border bg-white overflow-hidden">
                                <div className="px-4 py-2.5 border-b bg-gray-100 text-xs space-y-0.5">
                                    <div><strong>Subject:</strong> {previewData.subject}</div>
                                    <div className="text-gray-500">
                                        <strong>To:</strong> {previewData.sample_recipient?.name} &lt;{previewData.sample_recipient?.email}&gt;
                                        {previewData.sample_recipient?.requires_password_setup
                                            ? ' (OTP account → 1-click setup link branch)'
                                            : ' (Existing password branch)'}
                                    </div>
                                </div>
                                <div
                                    className="p-6 max-w-2xl mx-auto"
                                    dangerouslySetInnerHTML={{ __html: previewData.html }}
                                />
                            </div>
                        ) : null}
                    </div>
                )}

                {/* Send Test Email Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t">
                    <Mail className="w-4 h-4 text-gray-500" />
                    <span className="text-xs font-medium text-gray-700">Send Test Email:</span>
                    <Input
                        type="email"
                        className="h-8 text-xs w-72 bg-white"
                        placeholder="you@yourdomain.com"
                        value={testEmail}
                        onChange={(e) => setTestEmail(e.target.value)}
                    />
                    <Button variant="outline" size="sm" className="h-8 text-xs" disabled={sendingTest} onClick={handleSendTest}>
                        {sendingTest ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1.5" />}
                        Send Test
                    </Button>
                </div>
            </div>

            {/* Section 2: Smart Anti-Spam Campaign Launcher */}
            <div className="rounded-lg border bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                    <div className="flex items-start gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900">
                                2. Smart Domain-Safe Campaign Launcher ({audience === 'agents' ? 'Agents' : 'Vendors'})
                            </h3>
                            <p className="text-xs text-gray-500">
                                Sends emails in randomized small chunks with random time gaps, domain interleaving, hourly/daily caps, and auto-pause failure protection so your domain stays out of spam.
                            </p>
                        </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-medium text-emerald-800">
                        <Clock className="w-3.5 h-3.5" /> {estimateText}
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                    <div className="md:col-span-3 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Recipient Scope</label>
                        <select
                            className="block w-full rounded border border-gray-300 bg-white px-2.5 py-2 text-xs"
                            value={scope}
                            onChange={(e) => setScope(e.target.value as AnnouncementScope)}
                        >
                            <option value="migrated_only">Migrated Accounts Only</option>
                            <option value="all_active">All Active Accounts</option>
                            <option value="selected">Pilot / Specific IDs or Emails</option>
                        </select>
                    </div>
                    <div className="md:col-span-3 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Portal Login Base URL</label>
                        <Input
                            className="h-9 text-xs bg-white"
                            value={settings.portal_base_url || ''}
                            onChange={(e) => setSettings((s) => ({ ...s, portal_base_url: e.target.value }))}
                            placeholder="https://app.bcfloorplans.com"
                        />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Reply-To Email</label>
                        <Input
                            type="email"
                            className="h-9 text-xs bg-white"
                            value={replyTo}
                            onChange={(e) => setReplyTo(e.target.value)}
                            placeholder="support@bcfloorplans.com"
                        />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Pilot Limit (optional max emails)</label>
                        <Input
                            type="number"
                            min={1}
                            max={5000}
                            className="h-9 text-xs bg-white"
                            placeholder="All eligible"
                            value={maxRecords}
                            onChange={(e) => setMaxRecords(e.target.value === '' ? '' : Math.max(1, Number(e.target.value) || 1))}
                        />
                    </div>
                </div>

                {scope === 'selected' && (
                    <div className="space-y-1">
                        <label className="text-[11px] font-medium text-gray-600">Specific IDs or Emails (comma-separated)</label>
                        <Input
                            className="h-9 text-xs bg-white"
                            placeholder="e.g. todd3@bcfloorplans.com, 12, 45"
                            value={selectionFilter}
                            onChange={(e) => setSelectionFilter(e.target.value)}
                        />
                    </div>
                )}

                <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={skipPrev}
                        onChange={(e) => setSkipPrev(e.target.checked)}
                        className="rounded border-gray-300"
                    />
                    Skip recipients who already received a launch announcement in a previous campaign
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 rounded-md border bg-gray-50 p-3 text-xs">
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Chunk Min</label>
                        <Input
                            type="number"
                            min={1}
                            max={100}
                            className="h-8 text-xs bg-white"
                            value={settings.min_chunk_size}
                            onChange={(e) => setSettings((s) => ({ ...s, min_chunk_size: Math.max(1, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Chunk Max</label>
                        <Input
                            type="number"
                            min={1}
                            max={100}
                            className="h-8 text-xs bg-white"
                            value={settings.max_chunk_size}
                            onChange={(e) => setSettings((s) => ({ ...s, max_chunk_size: Math.max(s.min_chunk_size, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Gap Min (min)</label>
                        <Input
                            type="number"
                            min={1}
                            max={180}
                            className="h-8 text-xs bg-white"
                            value={settings.min_delay_minutes}
                            onChange={(e) => setSettings((s) => ({ ...s, min_delay_minutes: Math.max(1, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Gap Max (min)</label>
                        <Input
                            type="number"
                            min={1}
                            max={240}
                            className="h-8 text-xs bg-white"
                            value={settings.max_delay_minutes}
                            onChange={(e) => setSettings((s) => ({ ...s, max_delay_minutes: Math.max(s.min_delay_minutes, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Max / Hour</label>
                        <Input
                            type="number"
                            min={1}
                            max={1000}
                            className="h-8 text-xs bg-white"
                            value={settings.max_per_hour}
                            onChange={(e) => setSettings((s) => ({ ...s, max_per_hour: Math.max(1, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Max / Day</label>
                        <Input
                            type="number"
                            min={1}
                            max={5000}
                            className="h-8 text-xs bg-white"
                            value={settings.max_per_day}
                            onChange={(e) => setSettings((s) => ({ ...s, max_per_day: Math.max(1, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Window Start</label>
                        <Input
                            type="time"
                            className="h-8 text-xs bg-white"
                            value={settings.send_window_start}
                            onChange={(e) => setSettings((s) => ({ ...s, send_window_start: e.target.value }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Window End</label>
                        <Input
                            type="time"
                            className="h-8 text-xs bg-white"
                            value={settings.send_window_end}
                            onChange={(e) => setSettings((s) => ({ ...s, send_window_end: e.target.value }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Jitter Min (s)</label>
                        <Input
                            type="number"
                            min={0}
                            max={30}
                            className="h-8 text-xs bg-white"
                            value={settings.per_email_jitter_min_sec}
                            onChange={(e) => setSettings((s) => ({ ...s, per_email_jitter_min_sec: Math.max(0, Number(e.target.value) || 0) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Jitter Max (s)</label>
                        <Input
                            type="number"
                            min={0}
                            max={60}
                            className="h-8 text-xs bg-white"
                            value={settings.per_email_jitter_max_sec}
                            onChange={(e) => setSettings((s) => ({ ...s, per_email_jitter_max_sec: Math.max(s.per_email_jitter_min_sec, Number(e.target.value) || 0) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Auto-Pause Fails</label>
                        <Input
                            type="number"
                            min={1}
                            max={50}
                            className="h-8 text-xs bg-white"
                            value={settings.auto_pause_consecutive_failures}
                            onChange={(e) => setSettings((s) => ({ ...s, auto_pause_consecutive_failures: Math.max(1, Number(e.target.value) || 1) }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-medium text-gray-600">Timezone</label>
                        <Input
                            className="h-8 text-xs bg-white"
                            value={settings.timezone}
                            onChange={(e) => setSettings((s) => ({ ...s, timezone: e.target.value }))}
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <p className="text-[11px] text-gray-500">
                        Runs automatically via Laravel Scheduler (<code className="bg-gray-100 px-1 py-0.5 rounded">announcements:process-campaigns</code>). You can safely close this page once started.
                    </p>
                    <Button disabled={launching} onClick={handleLaunchCampaign} className="h-9 text-xs">
                        {launching ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
                        Start {audience === 'agents' ? 'Agent' : 'Vendor'} Launch Campaign
                    </Button>
                </div>
            </div>

            {/* Section 3: Live Campaign Monitor & Recipient Log */}
            <div className="rounded-lg border bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                    <div>
                        <h3 className="text-sm font-semibold text-gray-900">3. Campaign Monitor &amp; Delivery Log</h3>
                        <p className="text-xs text-gray-500">
                            Tracks randomized waves, next scheduled batch ETA, and per-recipient delivery status.
                        </p>
                    </div>
                    <Button variant="outline" size="sm" className="h-8 text-xs" onClick={refreshCampaigns}>
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
                    </Button>
                </div>

                {campaigns.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-500">
                        No announcement campaigns launched yet.
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {campaigns.map((c) => {
                                const pct = c.total_recipients > 0
                                    ? Math.min(100, Math.round(((c.sent_count + c.failed_count + c.skipped_count) / c.total_recipients) * 100))
                                    : 0;
                                const active = c.uuid === selectedCampaignUuid;
                                const statusCls =
                                    c.status === 'running'
                                        ? 'bg-blue-100 text-blue-800'
                                        : c.status === 'completed'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : c.status === 'auto_paused'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-amber-100 text-amber-800';
                                return (
                                    <div
                                        key={c.uuid}
                                        onClick={() => setSelectedCampaignUuid(c.uuid)}
                                        className={`rounded-lg border p-4 space-y-2.5 cursor-pointer transition-colors ${
                                            active ? 'border-gray-900 bg-gray-50/70' : 'hover:bg-gray-50/50'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="text-xs font-semibold text-gray-900 truncate">
                                                #{c.id} — {c.audience.toUpperCase()} ({c.recipient_scope.replace('_', ' ')})
                                            </div>
                                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${statusCls}`}>
                                                {c.status.replace('_', ' ')}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-gray-600 truncate">{c.subject}</div>
                                        <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                                            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                                        </div>
                                        <div className="flex flex-wrap items-center justify-between text-[11px] text-gray-600">
                                            <span>
                                                Sent <strong>{c.sent_count}</strong> / {c.total_recipients}
                                                {c.failed_count > 0 ? <span className="text-red-600"> • {c.failed_count} failed</span> : null}
                                            </span>
                                            <span>Wave #{c.batches_completed} {c.last_batch_size > 0 ? `(last: ${c.last_batch_size})` : ''}</span>
                                        </div>
                                        {c.next_batch_at && c.status === 'running' && (
                                            <div className="text-[10px] text-blue-700">
                                                Next random wave: {new Date(c.next_batch_at).toLocaleString()}
                                            </div>
                                        )}
                                        {c.pause_reason && (
                                            <div className="rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[10px] text-amber-900 flex items-start gap-1">
                                                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                                                <span>{c.pause_reason}</span>
                                            </div>
                                        )}
                                        <div className="flex flex-wrap items-center gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                                            {c.status === 'running' && (
                                                <>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 text-[11px]"
                                                        disabled={actionBusy !== null}
                                                        onClick={() => runCampaignAction(c.uuid, 'next_batch')}
                                                    >
                                                        <Zap className="w-3 h-3 mr-1" /> Send Wave Now
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 text-[11px]"
                                                        disabled={actionBusy !== null}
                                                        onClick={() => runCampaignAction(c.uuid, 'pause')}
                                                    >
                                                        <Pause className="w-3 h-3 mr-1" /> Pause
                                                    </Button>
                                                </>
                                            )}
                                            {(c.status === 'paused' || c.status === 'auto_paused') && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[11px]"
                                                    disabled={actionBusy !== null}
                                                    onClick={() => runCampaignAction(c.uuid, 'resume')}
                                                >
                                                    <Play className="w-3 h-3 mr-1" /> Resume
                                                </Button>
                                            )}
                                            {c.failed_count > 0 && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[11px]"
                                                    disabled={actionBusy !== null}
                                                    onClick={() => runCampaignAction(c.uuid, 'retry')}
                                                >
                                                    <RotateCcw className="w-3 h-3 mr-1" /> Retry Failed
                                                </Button>
                                            )}
                                            {!['completed', 'cancelled'].includes(c.status) && (
                                                <Button
                                                    variant="destructive"
                                                    size="sm"
                                                    className="h-7 text-[11px]"
                                                    disabled={actionBusy !== null}
                                                    onClick={() => runCampaignAction(c.uuid, 'cancel')}
                                                >
                                                    <Square className="w-3 h-3 mr-1" /> Cancel
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {selectedCampaign && (
                            <div className="rounded-lg border overflow-hidden">
                                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-gray-50 border-b">
                                    <span className="text-xs font-semibold text-gray-800">
                                        Recipients — Campaign #{selectedCampaign.id} ({recipients.length} of {recTotal})
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        {(['all', 'failed', 'pending', 'sent'] as const).map((st) => (
                                            <button
                                                key={st}
                                                type="button"
                                                onClick={() => setRecStatus(st)}
                                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium border capitalize ${
                                                    recStatus === st
                                                        ? 'bg-gray-900 text-white border-gray-900'
                                                        : 'bg-white text-gray-600 border-gray-300'
                                                }`}
                                            >
                                                {st}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="bg-gray-50/70 border-b text-[10px] uppercase text-gray-500">
                                            <tr>
                                                <th className="px-4 py-2">Status</th>
                                                <th className="px-4 py-2">Recipient</th>
                                                <th className="px-4 py-2">Wave</th>
                                                <th className="px-4 py-2">Sent At</th>
                                                <th className="px-4 py-2">Details</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {recipients.map((r) => (
                                                <tr key={r.id} className="hover:bg-gray-50/60">
                                                    <td className="px-4 py-2">
                                                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                                            r.status === 'sent'
                                                                ? 'bg-emerald-100 text-emerald-700'
                                                                : r.status === 'failed'
                                                                ? 'bg-red-100 text-red-700'
                                                                : r.status === 'pending'
                                                                ? 'bg-gray-100 text-gray-700'
                                                                : 'bg-amber-100 text-amber-800'
                                                        }`}>
                                                            {r.status === 'sent' ? <CheckCircle2 className="w-3 h-3" /> : null}
                                                            {r.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-2">
                                                        <div className="font-medium text-gray-900">{r.name || r.email}</div>
                                                        <div className="text-[11px] text-gray-500">
                                                            {r.email}
                                                            {r.requires_password_setup ? ' • Setup link' : ''}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-2 text-[11px] text-gray-600">
                                                        {r.batch_number ? `#${r.batch_number}` : '—'}
                                                    </td>
                                                    <td className="px-4 py-2 text-[11px] text-gray-600">
                                                        {r.sent_at ? new Date(r.sent_at).toLocaleString() : '—'}
                                                    </td>
                                                    <td className="px-4 py-2 text-[11px] text-red-600 max-w-xs truncate">
                                                        {r.error_message || ''}
                                                    </td>
                                                </tr>
                                            ))}
                                            {recipients.length === 0 && !recLoading && (
                                                <tr>
                                                    <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                                                        No recipients in this filter.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                {recPage < recLastPage && (
                                    <div className="px-4 py-2.5 border-t bg-gray-50 flex items-center justify-between">
                                        <span className="text-[11px] text-gray-500">
                                            Showing {recipients.length} of {recTotal}
                                        </span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-xs bg-white"
                                            disabled={recLoading}
                                            onClick={() => loadRecipients(selectedCampaign.uuid, recPage + 1, recStatus, true)}
                                        >
                                            <ChevronDown className="w-3.5 h-3.5 mr-1" /> View More
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

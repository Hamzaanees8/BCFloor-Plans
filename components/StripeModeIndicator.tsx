"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ShieldCheck, FlaskConical } from "lucide-react";
import { GetStripeMode, StripeMode } from "@/app/dashboard/global-settings/global-settings";

export function detectKeyMode(key?: string | null): "sandbox" | "live" | null {
    if (!key) return null;
    const trimmed = key.trim();
    if (/^(pk|sk|rk)_test_/.test(trimmed)) return "sandbox";
    if (/^(pk|sk|rk)_live_/.test(trimmed)) return "live";
    return null;
}

export function hasStripeKeyMismatch(pk?: string | null, sk?: string | null): boolean {
    const pkMode = detectKeyMode(pk);
    const skMode = detectKeyMode(sk);
    return Boolean(pkMode && skMode && pkMode !== skMode);
}

interface StripeModeBadgeProps {
    mode?: StripeMode | null;
    setupComplete?: boolean;
    className?: string;
}

export function StripeModeBadge({
    mode,
    setupComplete,
    className = "",
}: StripeModeBadgeProps) {
    const incompleteSuffix = setupComplete === false ? " • SETUP INCOMPLETE" : "";

    if (mode === "unconfigured" || !mode) {
        return (
            <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-rose-100 text-rose-800 border border-rose-300 whitespace-nowrap ${className}`}
                title="BYO Stripe is not configured — automated payments are disabled; invoices can be marked paid manually"
            >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                MANUAL ONLY (NO STRIPE)
            </span>
        );
    }

    if (mode === "sandbox") {
        return (
            <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap ${className}`}
                title="Stripe Sandbox / Test Mode — no real charges or payouts"
            >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                SANDBOX (TEST){incompleteSuffix}
            </span>
        );
    }

    if (mode === "live") {
        return (
            <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-emerald-100 text-emerald-900 border border-emerald-300 whitespace-nowrap ${className}`}
                title="Stripe Live Mode — real funds are processed"
            >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                LIVE{incompleteSuffix}
            </span>
        );
    }

    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap ${className}`}
        >
            UNKNOWN
        </span>
    );
}

const FINANCIAL_OR_SETTINGS_ROUTES = [
    "/billing",
    "/vendor-billing",
    "/invoice",
    "/orders",
    "/file-manager",
    "/print-requests",
    "/global-settings",
];

export function StripeModeBanner() {
    const pathname = usePathname();
    const [modeInfo, setModeInfo] = useState<{
        stripe_mode: StripeMode;
        byo_stripe_enabled: boolean;
        stripe_setup_complete: boolean;
        missing_stripe_fields: string[];
        is_global_super_admin: boolean;
        organization_name?: string | null;
    } | null>(null);

    const fetchMode = useCallback(async () => {
        try {
            if (typeof window === "undefined" || !localStorage.getItem("token")) {
                setModeInfo(null);
                return;
            }
            const res = await GetStripeMode();
            if (res?.status && res?.data) {
                setModeInfo({
                    stripe_mode: res.data.stripe_mode,
                    byo_stripe_enabled: res.data.byo_stripe_enabled,
                    stripe_setup_complete: Boolean(res.data.stripe_setup_complete),
                    missing_stripe_fields: res.data.missing_stripe_fields || [],
                    is_global_super_admin: Boolean(res.data.is_global_super_admin),
                    organization_name: res.data.organization_name,
                });
            }
        } catch {
            // Silently skip if unauthenticated or endpoint unreachable
        }
    }, []);

    useEffect(() => {
        fetchMode();
    }, [fetchMode]);

    useEffect(() => {
        const handler = () => {
            fetchMode();
        };
        window.addEventListener("org-stripe-updated", handler);
        return () => window.removeEventListener("org-stripe-updated", handler);
    }, [fetchMode]);

    if (!modeInfo || modeInfo.is_global_super_admin) return null;

    const {
        stripe_mode,
        stripe_setup_complete,
        missing_stripe_fields,
        organization_name,
    } = modeInfo;
    const isRelevantRoute = FINANCIAL_OR_SETTINGS_ROUTES.some((segment) =>
        pathname.includes(segment)
    );
    const sourceLabel = organization_name ? `BYO Stripe: ${organization_name}` : "BYO Stripe";

    if (stripe_mode === "unconfigured") {
        return (
            <div className="w-full bg-rose-50 border-b border-rose-300 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-200 text-rose-950 font-bold text-[10px] tracking-wider uppercase whitespace-nowrap">
                        <AlertTriangle className="w-3 h-3" />
                        PAYMENT SETUP INCOMPLETE
                    </span>
                    <span className="font-semibold">
                        Automated Stripe payments &amp; vendor payouts are disabled.
                    </span>
                    <span className="text-rose-900">
                        Configure your organization&apos;s Stripe account in Global Settings to process online payments, or mark invoices &amp; payouts paid manually. (If collecting payment outside the platform, disable payment-before-release restrictions.)
                    </span>
                </div>
                <Link
                    href="/dashboard/global-settings"
                    className="font-semibold text-rose-950 hover:text-rose-800 underline underline-offset-2 whitespace-nowrap"
                >
                    Complete Payment Setup →
                </Link>
            </div>
        );
    }

    if (!stripe_setup_complete) {
        const missingText = missing_stripe_fields.length > 0
            ? missing_stripe_fields.join(", ")
            : "required Stripe credentials";
        return (
            <div className="w-full bg-amber-50 border-b border-amber-300 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold text-[10px] tracking-wider uppercase whitespace-nowrap">
                        <AlertTriangle className="w-3 h-3" />
                        STRIPE SETUP INCOMPLETE
                    </span>
                    <span className="font-medium text-amber-900">({sourceLabel})</span>
                    <span className="text-amber-900">
                        Missing: <strong>{missingText}</strong>. Automated payment confirmation may not complete until all Stripe fields are saved — you can mark invoices paid manually in the meantime.
                    </span>
                </div>
                <Link
                    href="/dashboard/global-settings"
                    className="font-semibold text-amber-950 hover:text-amber-800 underline underline-offset-2 whitespace-nowrap"
                >
                    Finish Stripe Setup →
                </Link>
            </div>
        );
    }

    if (stripe_mode === "sandbox") {
        return (
            <div className="w-full bg-amber-50 border-b border-amber-300 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold text-[10px] tracking-wider uppercase">
                        <FlaskConical className="w-3 h-3" />
                        SANDBOX / TEST MODE
                    </span>
                    <span className="font-medium text-amber-900">({sourceLabel})</span>
                    <span className="hidden sm:inline text-amber-800">
                        — Test mode active: no real card charges, refunds, or vendor payouts will occur.
                    </span>
                </div>
                <Link
                    href="/dashboard/global-settings"
                    className="font-semibold text-amber-900 hover:text-amber-950 underline underline-offset-2 whitespace-nowrap"
                >
                    Stripe Settings →
                </Link>
            </div>
        );
    }

    if (stripe_mode === "live" && isRelevantRoute) {
        return (
            <div className="w-full bg-emerald-50/90 border-b border-emerald-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-950 font-bold text-[10px] tracking-wider uppercase">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        STRIPE LIVE MODE
                    </span>
                    <span className="font-medium text-emerald-900">({sourceLabel})</span>
                    <span className="hidden sm:inline text-emerald-800">
                        — Live mode active: payments, refunds, and vendor payouts use real funds.
                    </span>
                </div>
                <ShieldCheck className="w-4 h-4 text-emerald-700 hidden sm:block" />
            </div>
        );
    }

    return null;
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, CheckCircle2, Settings, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface VendorLaunchOnboardingBannerProps {
    userType: string | null;
}

export default function VendorLaunchOnboardingBanner({ userType }: VendorLaunchOnboardingBannerProps) {
    const [visible, setVisible] = useState(false);
    const [dismissKey, setDismissKey] = useState('');

    useEffect(() => {
        if (userType !== 'vendor' || typeof window === 'undefined') {
            setVisible(false);
            return;
        }
        try {
            const raw = localStorage.getItem('userInfo');
            if (!raw) return;
            const info = JSON.parse(raw);
            if (!info?.is_legacy_migrated) return;
            if (info?.calendar_connected) return;
            const key = `bcf_vendor_launch_banner_dismissed_${info.uuid || 'default'}`;
            setDismissKey(key);
            if (localStorage.getItem(key) === '1') return;
            setVisible(true);
        } catch {
            setVisible(false);
        }
    }, [userType]);

    if (!visible) return null;

    const handleDismiss = () => {
        if (dismissKey) localStorage.setItem(dismissKey, '1');
        setVisible(false);
    };

    return (
        <div className="w-full bg-blue-50 border-b border-blue-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-alexandria">
            <div className="flex items-start gap-2.5 text-blue-900">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                    <p className="font-semibold">Welcome to the upgraded BC Floor Plans portal!</p>
                    <p className="text-blue-700 mt-0.5">
                        Your upcoming jobs and time-off are already on your schedule. Connect Google Calendar in 1 click to keep everything synced automatically, and confirm your work hours.
                    </p>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <Link href="/dashboard/global-settings">
                    <Button size="sm" className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white">
                        <Calendar className="w-3.5 h-3.5 mr-1.5" /> Connect Google Calendar
                    </Button>
                </Link>
                <Link href="/dashboard/global-settings">
                    <Button variant="outline" size="sm" className="h-8 text-xs border-blue-300 text-blue-800 hover:bg-blue-100">
                        <Settings className="w-3.5 h-3.5 mr-1.5" /> Review Work Hours
                    </Button>
                </Link>
                <button
                    type="button"
                    onClick={handleDismiss}
                    className="p-1 text-blue-500 hover:text-blue-800"
                    aria-label="Dismiss welcome banner"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

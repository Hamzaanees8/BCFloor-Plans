"use client";
import React, { useState, useEffect, useRef } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { useAppContext } from "@/app/context/AppContext";
import {
    GetTourSettings,
    SavePortalSettings,
} from "@/app/dashboard/global-settings/global-settings";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import AreaMeasurementSettings, {
    AreaCategory,
    AreaMeasurementSettingsHandle,
} from "./AreaMeasurementSettings";

const PortalSettings = React.forwardRef<
    { save: () => Promise<void> },
    object
>((props, ref) => {
    const { userType } = useAppContext();
    const accentColor = userType === "admin" ? "#4290E9" : "#6BAE41";

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [formState, setFormState] = useState<{
        disable_next_day_booking: boolean;
        booking_cutoff_time: string;
        show_org_details_on_empty_schedule: boolean;
        allow_print_request: boolean;
        allow_booking_through_lunch: boolean;
        only_pay_travel_between_appointments: boolean;
        other_areas_free_allowance?: number | string;
        other_areas_rate_per_sq_ft?: number | string;
        other_areas_enable_allowance?: boolean;
        sub_areas_free_allowance?: number | string;
        sub_areas_rate_per_sq_ft?: number | string;
        sub_areas_enable_allowance?: boolean;
        finished_areas_free_allowance?: number | string;
        finished_areas_rate_per_sq_ft?: number | string;
        finished_areas_enable_allowance?: boolean;
        cancellation_threshold_hours?: number | string;
        cancellation_fee_percentage?: number | string;
        cancellation_fee_type: "percentage" | "amount";
        cancellation_fee_amount?: number | string;
        allow_cancel_after_threshold: boolean;
        allow_reschedule_after_threshold: boolean;
        reschedule_threshold_hours?: number | string;
        reschedule_fee_type: "percentage" | "amount";
        reschedule_fee_percentage?: number | string;
        reschedule_fee_amount?: number | string;
        allow_vendors_edit_commute_settings: boolean;
        default_commute_minutes?: number | string;
        max_commute_minutes?: number | string;
        restrict_booking_commute: boolean;
        default_home_commute_minutes?: number | string;
        max_home_commute_minutes?: number | string;
        restrict_home_commute: boolean;
    }>({
        disable_next_day_booking: false,
        booking_cutoff_time: "17:00",
        show_org_details_on_empty_schedule: false,
        allow_print_request: false,
        allow_booking_through_lunch: false,
        only_pay_travel_between_appointments: true,
        other_areas_free_allowance: 1000,
        other_areas_rate_per_sq_ft: 0.10,
        other_areas_enable_allowance: false,
        sub_areas_free_allowance: 0,
        sub_areas_rate_per_sq_ft: 0,
        sub_areas_enable_allowance: false,
        finished_areas_free_allowance: 0,
        finished_areas_rate_per_sq_ft: 0,
        finished_areas_enable_allowance: false,
        cancellation_threshold_hours: 24,
        cancellation_fee_percentage: 25,
        cancellation_fee_type: "percentage",
        cancellation_fee_amount: 25,
        allow_cancel_after_threshold: true,
        allow_reschedule_after_threshold: true,
        reschedule_threshold_hours: 24,
        reschedule_fee_type: "percentage",
        reschedule_fee_percentage: 25,
        reschedule_fee_amount: 25,
        allow_vendors_edit_commute_settings: false,
        default_commute_minutes: 60,
        max_commute_minutes: 120,
        restrict_booking_commute: true,
        default_home_commute_minutes: 60,
        max_home_commute_minutes: 120,
        restrict_home_commute: true,
    });

    // Area states
    const [activeCategory, setActiveCategory] = useState<AreaCategory>("Finished Area");
    const areaSettingsRef = useRef<AreaMeasurementSettingsHandle | null>(null);

    const handleUpdateAllowance = (field: "enable" | "allowance" | "rate", value: boolean | string) => {
        setFormState(prev => {
            if (field === "enable") {
                return { ...prev, other_areas_enable_allowance: Boolean(value) };
            } else if (field === "allowance") {
                return { ...prev, other_areas_free_allowance: value as string };
            } else {
                return { ...prev, other_areas_rate_per_sq_ft: value as string };
            }
        });
    };

    React.useImperativeHandle(ref, () => ({
        save: handleSave,
    }));

    const fetchSettings = () => {
        setIsLoading(true);
        GetTourSettings()
            .then(async (res) => {
                const settings = res.data?.portal_settings;
                if (settings) {
                    setFormState({
                        disable_next_day_booking: settings.disable_next_day_booking ?? false,
                        booking_cutoff_time: settings.booking_cutoff_time || "17:00",
                        show_org_details_on_empty_schedule: settings.show_org_details_on_empty_schedule ?? false,
                        allow_print_request: settings.allow_print_request ?? false,
                        allow_booking_through_lunch: settings.allow_booking_through_lunch ?? false,
                        only_pay_travel_between_appointments: settings.only_pay_travel_between_appointments ?? true,
                        other_areas_free_allowance: settings.other_areas_free_allowance ?? 1000,
                        other_areas_rate_per_sq_ft: settings.other_areas_rate_per_sq_ft ?? 0.10,
                        other_areas_enable_allowance: settings.other_areas_enable_allowance ?? false,
                        sub_areas_free_allowance: settings.sub_areas_free_allowance ?? 0,
                        sub_areas_rate_per_sq_ft: settings.sub_areas_rate_per_sq_ft ?? 0,
                        sub_areas_enable_allowance: settings.sub_areas_enable_allowance ?? false,
                        finished_areas_free_allowance: settings.finished_areas_free_allowance ?? 0,
                        finished_areas_rate_per_sq_ft: settings.finished_areas_rate_per_sq_ft ?? 0,
                        finished_areas_enable_allowance: settings.finished_areas_enable_allowance ?? false,
                        cancellation_threshold_hours: settings.cancellation_threshold_hours ?? 24,
                        cancellation_fee_percentage: settings.cancellation_fee_percentage ?? 25,
                        cancellation_fee_type: settings.cancellation_fee_type === "amount" ? "amount" : "percentage",
                        cancellation_fee_amount: settings.cancellation_fee_amount ?? settings.cancellation_fee_percentage ?? 25,
                        allow_cancel_after_threshold: settings.allow_cancel_after_threshold ?? true,
                        allow_reschedule_after_threshold: settings.allow_reschedule_after_threshold ?? true,
                        reschedule_threshold_hours: settings.reschedule_threshold_hours ?? settings.cancellation_threshold_hours ?? 24,
                        reschedule_fee_type: settings.reschedule_fee_type === "amount" ? "amount" : "percentage",
                        reschedule_fee_percentage: settings.reschedule_fee_percentage ?? settings.cancellation_fee_percentage ?? 25,
                        reschedule_fee_amount: settings.reschedule_fee_amount ?? settings.reschedule_fee_percentage ?? settings.cancellation_fee_percentage ?? 25,
                        allow_vendors_edit_commute_settings: settings.allow_vendors_edit_commute_settings ?? false,
                        default_commute_minutes: settings.default_commute_minutes ?? 60,
                        max_commute_minutes: settings.max_commute_minutes ?? 120,
                        restrict_booking_commute: settings.restrict_booking_commute ?? true,
                        default_home_commute_minutes: settings.default_home_commute_minutes ?? settings.default_commute_minutes ?? 60,
                        max_home_commute_minutes: settings.max_home_commute_minutes ?? settings.max_commute_minutes ?? 120,
                        restrict_home_commute: settings.restrict_home_commute ?? true,
                    });
                }
            })
            .catch(() => toast.error("Failed to load settings"))
            .finally(() => {
                setIsLoading(false);
            });
    };

    useEffect(() => {
        fetchSettings();
    }, []);

    const handleSave = async () => {
        const parsedDefaultCommute = formState.default_commute_minutes !== "" && formState.default_commute_minutes !== undefined
            ? Math.round(Number(formState.default_commute_minutes))
            : null;
        const parsedMaxCommute = formState.max_commute_minutes !== "" && formState.max_commute_minutes !== undefined
            ? Math.round(Number(formState.max_commute_minutes))
            : null;
        const parsedDefaultHomeCommute = formState.default_home_commute_minutes !== "" && formState.default_home_commute_minutes !== undefined
            ? Math.round(Number(formState.default_home_commute_minutes))
            : null;
        const parsedMaxHomeCommute = formState.max_home_commute_minutes !== "" && formState.max_home_commute_minutes !== undefined
            ? Math.round(Number(formState.max_home_commute_minutes))
            : null;

        if (
            parsedDefaultCommute !== null &&
            parsedMaxCommute !== null &&
            parsedDefaultCommute > parsedMaxCommute
        ) {
            toast.error("Default booking-to-booking commute time cannot exceed maximum booking-to-booking commute time.");
            return;
        }
        if (
            parsedDefaultHomeCommute !== null &&
            parsedMaxHomeCommute !== null &&
            parsedDefaultHomeCommute > parsedMaxHomeCommute
        ) {
            toast.error("Default home commute time cannot exceed maximum home commute time.");
            return;
        }

        setIsSaving(true);
        try {
            await SavePortalSettings({
                disable_next_day_booking: formState.disable_next_day_booking,
                booking_cutoff_time: formState.booking_cutoff_time,
                show_org_details_on_empty_schedule: formState.show_org_details_on_empty_schedule,
                allow_print_request: formState.allow_print_request,
                allow_booking_through_lunch: formState.allow_booking_through_lunch,
                only_pay_travel_between_appointments: formState.only_pay_travel_between_appointments,
                other_areas_free_allowance: Number(formState.other_areas_free_allowance || 0),
                other_areas_rate_per_sq_ft: Number(formState.other_areas_rate_per_sq_ft || 0),
                other_areas_enable_allowance: Boolean(formState.other_areas_enable_allowance),
                sub_areas_free_allowance: Number(formState.sub_areas_free_allowance || 0),
                sub_areas_rate_per_sq_ft: Number(formState.sub_areas_rate_per_sq_ft || 0),
                sub_areas_enable_allowance: Boolean(formState.sub_areas_enable_allowance),
                finished_areas_free_allowance: Number(formState.finished_areas_free_allowance || 0),
                finished_areas_rate_per_sq_ft: Number(formState.finished_areas_rate_per_sq_ft || 0),
                finished_areas_enable_allowance: Boolean(formState.finished_areas_enable_allowance),
                cancellation_threshold_hours: Math.max(0, Math.min(720, Math.round(Number(formState.cancellation_threshold_hours ?? 24)))),
                cancellation_fee_type: formState.cancellation_fee_type,
                cancellation_fee_percentage: formState.cancellation_fee_type === "percentage"
                    ? Math.max(0, Math.min(100, Number(formState.cancellation_fee_amount ?? formState.cancellation_fee_percentage ?? 25)))
                    : Number(formState.cancellation_fee_percentage ?? 25),
                cancellation_fee_amount: formState.cancellation_fee_type === "amount"
                    ? Math.max(0, Number(formState.cancellation_fee_amount ?? 0))
                    : Math.max(0, Math.min(100, Number(formState.cancellation_fee_amount ?? formState.cancellation_fee_percentage ?? 25))),
                allow_cancel_after_threshold: Boolean(formState.allow_cancel_after_threshold),
                allow_reschedule_after_threshold: Boolean(formState.allow_reschedule_after_threshold),
                reschedule_threshold_hours: Math.max(0, Math.min(720, Math.round(Number(formState.reschedule_threshold_hours ?? 24)))),
                reschedule_fee_type: formState.reschedule_fee_type,
                reschedule_fee_percentage: formState.reschedule_fee_type === "percentage"
                    ? Math.max(0, Math.min(100, Number(formState.reschedule_fee_amount ?? formState.reschedule_fee_percentage ?? 25)))
                    : Number(formState.reschedule_fee_percentage ?? 25),
                reschedule_fee_amount: formState.reschedule_fee_type === "amount"
                    ? Math.max(0, Number(formState.reschedule_fee_amount ?? 0))
                    : Math.max(0, Math.min(100, Number(formState.reschedule_fee_amount ?? formState.reschedule_fee_percentage ?? 25))),
                allow_vendors_edit_commute_settings: Boolean(formState.allow_vendors_edit_commute_settings),
                default_commute_minutes: parsedDefaultCommute && parsedDefaultCommute > 0 ? parsedDefaultCommute : null,
                max_commute_minutes: parsedMaxCommute && parsedMaxCommute > 0 ? parsedMaxCommute : null,
                restrict_booking_commute: Boolean(formState.restrict_booking_commute),
                default_home_commute_minutes: parsedDefaultHomeCommute && parsedDefaultHomeCommute > 0 ? parsedDefaultHomeCommute : null,
                max_home_commute_minutes: parsedMaxHomeCommute && parsedMaxHomeCommute > 0 ? parsedMaxHomeCommute : null,
                restrict_home_commute: Boolean(formState.restrict_home_commute),
            });

            toast.success("Settings updated successfully");
        } catch (err) {
            const e = err as Error;
            toast.error(e.message || "Failed to save settings");
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="w-full flex justify-center items-center py-12">
                <Loader2 className="w-8 h-8 animate-spin" style={{ color: accentColor }} />
            </div>
        );
    }

    return (
        <div className="w-full flex-col flex rounded-lg">
            <Accordion type="multiple" defaultValue={["area-settings", "scheduling-preferences", "cancellation-policy"]} className="w-full mt-0 space-y-4">
                
                {/* 1. AREA & MEASUREMENT SETTINGS */}
                <AccordionItem value="area-settings" className="border-none">
                    <AccordionTrigger
                        className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] ${userType}-text text-[18px] font-[600] ${userType === "admin"
                            ? "[&>svg]:text-[#4290E9]"
                            : "[&>svg]:text-[#6BAE41]"
                            } [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current`}
                        style={{
                            backgroundColor: `var(--${userType}-page-bg, #E4E4E4)`,
                        }}
                    >
                        <div className="flex items-center justify-between w-full">
                            <p>AREA & MEASUREMENT SETTINGS</p>
                            {userType === "admin" && (
                                <div
                                    className="flex items-center gap-x-[10px] pr-[24px] cursor-pointer group"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        areaSettingsRef.current?.openAddPopup();
                                    }}
                                >
                                    <p className="text-base font-semibold font-raleway group-hover:underline transition-all duration-200">
                                        + Add {activeCategory === "Finished Area" ? "Finished Area" : activeCategory === "Sub Area" ? "Sub Area" : "Other Area"}
                                    </p>
                                    <Plus
                                        className={`w-[18px] h-[18px] ${userType}-bg text-white rounded-sm transition-transform duration-300 group-hover:rotate-90`}
                                    />
                                </div>
                            )}
                        </div>
                    </AccordionTrigger>
                    <AccordionContent className="rounded-b-lg pb-0 pt-4">
                        <AreaMeasurementSettings
                            ref={areaSettingsRef}
                            allowanceState={{
                                other_areas_enable_allowance: Boolean(formState.other_areas_enable_allowance),
                                other_areas_free_allowance: formState.other_areas_free_allowance ?? 1000,
                                other_areas_rate_per_sq_ft: formState.other_areas_rate_per_sq_ft ?? 0.10,
                            }}
                            onAllowanceChange={handleUpdateAllowance}
                            onSaveAllowance={handleSave}
                            isSavingAllowance={isSaving}
                            onCategoryChange={setActiveCategory}
                        />
                    </AccordionContent>
                </AccordionItem>

                {/* 2. SCHEDULING PREFERENCES */}
                <AccordionItem value="scheduling-preferences" className="border-none">
                    <AccordionTrigger
                        className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] ${userType}-text text-[18px] font-[600] ${userType === "admin"
                            ? "[&>svg]:text-[#4290E9]"
                            : "[&>svg]:text-[#6BAE41]"
                            } [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current`}
                        style={{
                            backgroundColor: `var(--${userType}-page-bg, #E4E4E4)`,
                        }}
                    >
                        <p>SCHEDULING PREFERENCES</p>
                    </AccordionTrigger>
                    <AccordionContent className="rounded-b-lg pb-0">
                        <div className="w-full px-6 py-6 shadow-sm font-alexandria" style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}>
                            <fieldset disabled={isSaving} className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[#424242]">
                                {/* Show Org Details */}
                                <div className="col-span-1 md:col-span-2 flex items-center gap-3">
                                    <Switch
                                        id="org-show-details"
                                        checked={formState.show_org_details_on_empty_schedule}
                                        onCheckedChange={(val) => setFormState(prev => ({ ...prev, show_org_details_on_empty_schedule: val }))}
                                        className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                    />
                                    <Label htmlFor="org-show-details" className="cursor-pointer font-medium text-sm">
                                        Show Organization Contact Details (If no vendor is found)
                                    </Label>
                                </div>

                                {/* Allow Print Request */}
                                <div className="col-span-1 md:col-span-2 flex items-center gap-3">
                                    <Switch
                                        id="allow-print-request"
                                        checked={formState.allow_print_request}
                                        onCheckedChange={(val) => setFormState(prev => ({ ...prev, allow_print_request: val }))}
                                        className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                    />
                                    <Label htmlFor="allow-print-request" className="cursor-pointer font-medium text-sm">
                                        Allow Print Request
                                    </Label>
                                </div>

                                {/* Allow Booking Through Lunch */}
                                <div className="col-span-1 md:col-span-2 flex items-center gap-3">
                                    <Switch
                                        id="allow-booking-through-lunch"
                                        checked={formState.allow_booking_through_lunch}
                                        onCheckedChange={(val) => setFormState(prev => ({ ...prev, allow_booking_through_lunch: val }))}
                                        className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                    />
                                    <Label htmlFor="allow-booking-through-lunch" className="cursor-pointer font-medium text-sm">
                                        Allow appointments to book through lunch time (additional appointment time will be added)
                                    </Label>
                                </div>

                                {/* Only Pay Travel Between Appointments */}
                                <div className="col-span-1 md:col-span-2 flex flex-col gap-1">
                                    <div className="flex items-center gap-3">
                                        <Switch
                                            id="only-pay-travel-between-appointments"
                                            checked={formState.only_pay_travel_between_appointments}
                                            onCheckedChange={(val) => setFormState(prev => ({ ...prev, only_pay_travel_between_appointments: val }))}
                                            className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                        />
                                        <Label htmlFor="only-pay-travel-between-appointments" className="cursor-pointer font-medium text-sm">
                                            Only pay vendor travel between appointments (exclude travel to/from home address)
                                        </Label>
                                    </div>
                                    <p className="text-xs text-gray-500 ml-11">
                                        {formState.only_pay_travel_between_appointments
                                            ? "Vendor travel is calculated only between same-day appointments ($0.00 for the first stop)."
                                            : "Vendor travel includes driving from home to the first appointment, then between same-day appointments."}
                                    </p>
                                </div>

                                {/* Disable Next Day Booking */}
                                <div className="col-span-1 flex items-center gap-3">
                                    <Switch
                                        id="org-disable-next-day"
                                        checked={formState.disable_next_day_booking}
                                        onCheckedChange={(val) => setFormState(prev => ({ ...prev, disable_next_day_booking: val }))}
                                        className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                    />
                                    <Label htmlFor="org-disable-next-day" className="cursor-pointer font-medium text-sm">
                                        Disable Next-Day Booking After Cutoff
                                    </Label>
                                </div>

                                {/* Cutoff Time */}
                                {formState.disable_next_day_booking ? (
                                    <div className="col-span-1">
                                        <Label className="text-sm font-semibold mb-2 block">Cutoff Time</Label>
                                        <Input
                                            type="time"
                                            value={formState.booking_cutoff_time}
                                            onChange={(e) => setFormState(prev => ({ ...prev, booking_cutoff_time: e.target.value }))}
                                            className="h-[42px] border-[1px] border-[#BBBBBB]"
                                            style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                        />
                                    </div>
                                ) : <div className="col-span-1" />}

                                {/* ── VENDOR TRAVEL & COMMUTE SETTINGS (7 fields) ── */}
                                <div className="col-span-1 md:col-span-2 pt-2 pb-2 border-b border-[#BBBBBB]/60">
                                    <p className="text-sm font-semibold uppercase tracking-wide text-[#424242]">
                                        Vendor Travel Settings
                                    </p>
                                </div>

                                {/* 1. Allow Vendors to View/Edit Commute Settings */}
                                <div className="col-span-1 md:col-span-2 flex flex-col gap-1">
                                    <div className="flex items-center gap-3">
                                        <Switch
                                            id="org-allow-vendors-edit-commute"
                                            checked={formState.allow_vendors_edit_commute_settings}
                                            onCheckedChange={(val) => setFormState(prev => ({ ...prev, allow_vendors_edit_commute_settings: val }))}
                                            className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                        />
                                        <Label htmlFor="org-allow-vendors-edit-commute" className="cursor-pointer font-medium text-sm">
                                            Allow vendors to view and edit travel / commute settings
                                        </Label>
                                    </div>
                                    <p className="text-xs text-gray-500 ml-11">
                                        When turned off, travel settings are hidden from the vendor portal and default to the organization values below. Admins can still edit them per vendor with an &ldquo;Admin Only&rdquo; badge.
                                    </p>
                                </div>

                                {/* 2. Home-to-Booking Travel (3 fields) */}
                                <div className="col-span-1 md:col-span-2 flex flex-col gap-1 pt-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                                        Travel From Home to Booking
                                    </p>
                                    <div className="flex items-center gap-3">
                                        <Switch
                                            id="org-restrict-home-commute"
                                            checked={formState.restrict_home_commute}
                                            onCheckedChange={(val) => setFormState(prev => ({ ...prev, restrict_home_commute: val }))}
                                            className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                        />
                                        <Label htmlFor="org-restrict-home-commute" className="cursor-pointer font-medium text-sm">
                                            Restrict vendor travel from home within commute time
                                        </Label>
                                    </div>
                                    <p className="text-xs text-gray-500 ml-11">
                                        When enabled, vendors whose travel from home to the property exceeds the home commute limit are hidden on the scheduling screen unless Schedule Override is turned on.
                                    </p>
                                </div>

                                {/* Default Home Commute Time */}
                                <div className="col-span-1">
                                    <Label htmlFor="default-home-commute-minutes" className="text-sm font-semibold mb-2 block">
                                        Default Home Commute Time (Minutes)
                                    </Label>
                                    <Input
                                        id="default-home-commute-minutes"
                                        type="number"
                                        min={1}
                                        placeholder="e.g. 60"
                                        value={formState.default_home_commute_minutes ?? ""}
                                        onChange={(e) => setFormState(prev => ({ ...prev, default_home_commute_minutes: e.target.value }))}
                                        className="h-[42px] border-[1px] border-[#BBBBBB]"
                                        style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        Applied for travel from home when a vendor has not set their own home commute time.
                                    </p>
                                </div>

                                {/* Max Allowed Home Commute Time */}
                                <div className="col-span-1">
                                    <Label htmlFor="max-home-commute-minutes" className="text-sm font-semibold mb-2 block">
                                        Maximum Allowed Home Commute Time (Minutes)
                                    </Label>
                                    <Input
                                        id="max-home-commute-minutes"
                                        type="number"
                                        min={1}
                                        placeholder="No limit"
                                        value={formState.max_home_commute_minutes ?? ""}
                                        onChange={(e) => setFormState(prev => ({ ...prev, max_home_commute_minutes: e.target.value }))}
                                        className="h-[42px] border-[1px] border-[#BBBBBB]"
                                        style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        No vendor in this organization can set a home commute time higher than this limit.
                                    </p>
                                </div>

                                {/* 3. Booking-to-Booking Travel (3 fields) */}
                                <div className="col-span-1 md:col-span-2 flex flex-col gap-1 pt-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                                        Travel From Booking to Booking
                                    </p>
                                    <div className="flex items-center gap-3">
                                        <Switch
                                            id="org-restrict-booking-commute"
                                            checked={formState.restrict_booking_commute}
                                            onCheckedChange={(val) => setFormState(prev => ({ ...prev, restrict_booking_commute: val }))}
                                            className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                        />
                                        <Label htmlFor="org-restrict-booking-commute" className="cursor-pointer font-medium text-sm">
                                            Restrict vendor travel between bookings within commute time
                                        </Label>
                                    </div>
                                    <p className="text-xs text-gray-500 ml-11">
                                        When enabled, consecutive bookings whose travel time exceeds the booking-to-booking commute limit are blocked unless Schedule Override is turned on.
                                    </p>
                                </div>

                                {/* Default Vendor Commute Time (Booking to Booking) */}
                                <div className="col-span-1">
                                    <Label htmlFor="default-commute-minutes" className="text-sm font-semibold mb-2 block">
                                        Default Booking-to-Booking Commute Time (Minutes)
                                    </Label>
                                    <Input
                                        id="default-commute-minutes"
                                        type="number"
                                        min={1}
                                        placeholder="e.g. 60"
                                        value={formState.default_commute_minutes ?? ""}
                                        onChange={(e) => setFormState(prev => ({ ...prev, default_commute_minutes: e.target.value }))}
                                        className="h-[42px] border-[1px] border-[#BBBBBB]"
                                        style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        Applied for travel between bookings when a vendor has not set their own commute time.
                                    </p>
                                </div>

                                {/* Max Allowed Vendor Commute Time (Booking to Booking) */}
                                <div className="col-span-1">
                                    <Label htmlFor="max-commute-minutes" className="text-sm font-semibold mb-2 block">
                                        Maximum Allowed Booking-to-Booking Commute Time (Minutes)
                                    </Label>
                                    <Input
                                        id="max-commute-minutes"
                                        type="number"
                                        min={1}
                                        placeholder="No limit"
                                        value={formState.max_commute_minutes ?? ""}
                                        onChange={(e) => setFormState(prev => ({ ...prev, max_commute_minutes: e.target.value }))}
                                        className="h-[42px] border-[1px] border-[#BBBBBB]"
                                        style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        No vendor in this organization can set a booking-to-booking commute time higher than this limit.
                                    </p>
                                </div>
                            </fieldset>
                        </div>
                    </AccordionContent>
                </AccordionItem>

                {/* 3. CANCELLATION POLICY */}
                <AccordionItem value="cancellation-policy" className="border-none">
                    <AccordionTrigger
                        className={`px-[14px] py-[19px] border-t-[1px] border-b-[1px] border-[#BBBBBB] h-[60px] ${userType}-text text-[18px] font-[600] ${userType === "admin"
                            ? "[&>svg]:text-[#4290E9]"
                            : "[&>svg]:text-[#6BAE41]"
                            } [&>svg]:w-6 [&>svg]:h-6 [&>svg]:stroke-[2] [&>svg]:stroke-current`}
                        style={{
                            backgroundColor: `var(--${userType}-page-bg, #E4E4E4)`,
                        }}
                    >
                        <p>CANCELLATION & RESCHEDULE POLICY</p>
                    </AccordionTrigger>
                    <AccordionContent className="rounded-b-lg pb-0">
                        <div className="w-full px-6 py-6 shadow-sm font-alexandria" style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}>
                            <fieldset disabled={isSaving} className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[#424242]">
                                {/* ── CANCELLATION SETTINGS ── */}
                                <div className="col-span-1 md:col-span-2 pb-2 border-b border-[#BBBBBB]/60">
                                    <p className="text-sm font-semibold uppercase tracking-wide text-[#424242]">Cancellation Settings</p>
                                </div>

                                {/* Allow Cancellation After Threshold */}
                                <div className="col-span-1 md:col-span-2 flex flex-col gap-1">
                                    <div className="flex items-center gap-3">
                                        <Switch
                                            id="allow-cancel-after-threshold"
                                            checked={formState.allow_cancel_after_threshold}
                                            onCheckedChange={(val) => setFormState(prev => ({ ...prev, allow_cancel_after_threshold: val }))}
                                            className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                        />
                                        <Label htmlFor="allow-cancel-after-threshold" className="cursor-pointer font-medium text-sm">
                                            Allow Late Cancellation After Threshold (With Cancellation Fee)
                                        </Label>
                                    </div>
                                    <p className="text-xs text-gray-500 ml-11">
                                        When enabled, cancellations inside the threshold window are allowed and billed a Late Cancellation Fee invoice (mirrored on the main invoice) or deducted from refunds. When disabled, cancellations are blocked once the window starts.
                                    </p>
                                </div>

                                {/* Free Cancellation Window (Hours) */}
                                <div className="col-span-1">
                                    <Label htmlFor="cancellation-threshold-hours" className="text-sm font-semibold mb-2 block">
                                        Free Cancellation Window (Hours Before Booking)
                                    </Label>
                                    <Input
                                        id="cancellation-threshold-hours"
                                        type="number"
                                        min={0}
                                        max={720}
                                        value={formState.cancellation_threshold_hours}
                                        onChange={(e) => setFormState(prev => ({ ...prev, cancellation_threshold_hours: e.target.value }))}
                                        className="h-[42px] border-[1px] border-[#BBBBBB]"
                                        style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        Cancellations made at least this many hours before the earliest slot are free (0–720 hours).
                                    </p>
                                </div>

                                {/* Cancellation Fee (% or $) */}
                                {formState.allow_cancel_after_threshold ? (
                                    <div className="col-span-1">
                                        <div className="flex items-center justify-between mb-2">
                                            <Label htmlFor="cancellation-fee-amount" className="text-sm font-semibold">
                                                Late Cancellation Fee ({formState.cancellation_fee_type === "percentage" ? "%" : "$"})
                                            </Label>
                                            <div className="flex items-center gap-2 text-xs">
                                                <span className={formState.cancellation_fee_type === "percentage" ? "font-semibold" : "text-gray-500"}>%</span>
                                                <Switch
                                                    id="cancellation-fee-type-toggle"
                                                    checked={formState.cancellation_fee_type === "amount"}
                                                    onCheckedChange={(checked) =>
                                                        setFormState(prev => ({
                                                            ...prev,
                                                            cancellation_fee_type: checked ? "amount" : "percentage",
                                                        }))
                                                    }
                                                    className="data-[state=unchecked]:bg-[#4290E9] data-[state=checked]:bg-[#6BAE41]"
                                                />
                                                <span className={formState.cancellation_fee_type === "amount" ? "font-semibold" : "text-gray-500"}>$</span>
                                            </div>
                                        </div>
                                        <Input
                                            id="cancellation-fee-amount"
                                            type="number"
                                            min={0}
                                            max={formState.cancellation_fee_type === "percentage" ? 100 : undefined}
                                            step="0.01"
                                            value={formState.cancellation_fee_amount}
                                            onChange={(e) => setFormState(prev => ({
                                                ...prev,
                                                cancellation_fee_amount: e.target.value,
                                                ...(prev.cancellation_fee_type === "percentage" ? { cancellation_fee_percentage: e.target.value } : {}),
                                            }))}
                                            className="h-[42px] border-[1px] border-[#BBBBBB]"
                                            style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                        />
                                        <p className="text-xs text-gray-500 mt-1">
                                            {formState.cancellation_fee_type === "percentage"
                                                ? "Percentage of order/service subtotal charged for late cancellations (0–100%)."
                                                : "Fixed dollar amount ($) charged for late cancellations."}
                                        </p>
                                    </div>
                                ) : <div className="col-span-1" />}

                                {/* ── RESCHEDULE SETTINGS ── */}
                                <div className="col-span-1 md:col-span-2 pt-2 pb-2 border-b border-[#BBBBBB]/60">
                                    <p className="text-sm font-semibold uppercase tracking-wide text-[#424242]">Reschedule Settings</p>
                                </div>

                                {/* Allow Reschedule After Threshold */}
                                <div className="col-span-1 md:col-span-2 flex flex-col gap-1">
                                    <div className="flex items-center gap-3">
                                        <Switch
                                            id="allow-reschedule-after-threshold"
                                            checked={formState.allow_reschedule_after_threshold}
                                            onCheckedChange={(val) => setFormState(prev => ({ ...prev, allow_reschedule_after_threshold: val }))}
                                            className="data-[state=unchecked]:bg-red-500 data-[state=checked]:bg-[#6BAE41]"
                                        />
                                        <Label htmlFor="allow-reschedule-after-threshold" className="cursor-pointer font-medium text-sm">
                                            Allow Late Reschedule After Threshold (With Reschedule Fee)
                                        </Label>
                                    </div>
                                    <p className="text-xs text-gray-500 ml-11">
                                        When enabled, agent or admin reschedules inside the window are allowed and the fee is added directly to that service&apos;s invoice. When disabled, reschedules are blocked for agents once the window starts.
                                    </p>
                                </div>

                                {/* Free Reschedule Window (Hours) */}
                                <div className="col-span-1">
                                    <Label htmlFor="reschedule-threshold-hours" className="text-sm font-semibold mb-2 block">
                                        Free Reschedule Window (Hours Before Booking)
                                    </Label>
                                    <Input
                                        id="reschedule-threshold-hours"
                                        type="number"
                                        min={0}
                                        max={720}
                                        value={formState.reschedule_threshold_hours}
                                        onChange={(e) => setFormState(prev => ({ ...prev, reschedule_threshold_hours: e.target.value }))}
                                        className="h-[42px] border-[1px] border-[#BBBBBB]"
                                        style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        Reschedules made at least this many hours before the slot are free (0–720 hours).
                                    </p>
                                </div>

                                {/* Reschedule Fee (% or $) */}
                                {formState.allow_reschedule_after_threshold ? (
                                    <div className="col-span-1">
                                        <div className="flex items-center justify-between mb-2">
                                            <Label htmlFor="reschedule-fee-amount" className="text-sm font-semibold">
                                                Late Reschedule Fee ({formState.reschedule_fee_type === "percentage" ? "%" : "$"})
                                            </Label>
                                            <div className="flex items-center gap-2 text-xs">
                                                <span className={formState.reschedule_fee_type === "percentage" ? "font-semibold" : "text-gray-500"}>%</span>
                                                <Switch
                                                    id="reschedule-fee-type-toggle"
                                                    checked={formState.reschedule_fee_type === "amount"}
                                                    onCheckedChange={(checked) =>
                                                        setFormState(prev => ({
                                                            ...prev,
                                                            reschedule_fee_type: checked ? "amount" : "percentage",
                                                        }))
                                                    }
                                                    className="data-[state=unchecked]:bg-[#4290E9] data-[state=checked]:bg-[#6BAE41]"
                                                />
                                                <span className={formState.reschedule_fee_type === "amount" ? "font-semibold" : "text-gray-500"}>$</span>
                                            </div>
                                        </div>
                                        <Input
                                            id="reschedule-fee-amount"
                                            type="number"
                                            min={0}
                                            max={formState.reschedule_fee_type === "percentage" ? 100 : undefined}
                                            step="0.01"
                                            value={formState.reschedule_fee_amount}
                                            onChange={(e) => setFormState(prev => ({
                                                ...prev,
                                                reschedule_fee_amount: e.target.value,
                                                ...(prev.reschedule_fee_type === "percentage" ? { reschedule_fee_percentage: e.target.value } : {}),
                                            }))}
                                            className="h-[42px] border-[1px] border-[#BBBBBB]"
                                            style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
                                        />
                                        <p className="text-xs text-gray-500 mt-1">
                                            {formState.reschedule_fee_type === "percentage"
                                                ? "Percentage of service subtotal added to the service's invoice on late reschedule (0–100%)."
                                                : "Fixed dollar amount ($) added to the service's invoice on late reschedule."}
                                        </p>
                                    </div>
                                ) : <div className="col-span-1" />}
                            </fieldset>
                        </div>
                    </AccordionContent>
                </AccordionItem>
            </Accordion>
        </div>
    );
});
PortalSettings.displayName = "PortalSettings";

export default PortalSettings;

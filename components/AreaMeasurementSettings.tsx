"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { useAppContext } from "@/app/context/AppContext";
import {
    GetTourSettings,
    PortalSettingsPayload,
    SavePortalSettings,
    SaveTourSettings,
    UpdateTourSetting,
    DeleteTourSetting,
    UpdateGlobalSettingsSort,
} from "@/app/dashboard/global-settings/global-settings";
import AddAreaPopup, { AreaData } from "./AddAreaPopup";
import { DataTable } from "@/components/DataTable";
import { ColumnDef, Row } from "@tanstack/react-table";
import DropdownActions from "./DropdownActions";

export type AreaCategory = "Finished Area" | "Sub Area" | "Other Area";

export interface OtherAreaAllowanceFormState {
    other_areas_enable_allowance: boolean;
    other_areas_free_allowance: number | string;
    other_areas_rate_per_sq_ft: number | string;
}

export interface AreaMeasurementSettingsHandle {
    openAddPopup: () => void;
    refresh: () => void;
}

interface AreaMeasurementSettingsProps {
    allowanceState?: OtherAreaAllowanceFormState;
    onAllowanceChange?: (field: "enable" | "allowance" | "rate", value: boolean | string) => void;
    onSaveAllowance?: () => Promise<void>;
    isSavingAllowance?: boolean;
    onCategoryChange?: (category: AreaCategory) => void;
    readOnly?: boolean;
}

const DEFAULT_PORTAL_SETTINGS: PortalSettingsPayload = {
    disable_next_day_booking: false,
    booking_cutoff_time: "17:00",
    show_org_details_on_empty_schedule: false,
    allow_print_request: false,
    allow_booking_through_lunch: false,
    only_pay_travel_between_appointments: true,
    other_areas_free_allowance: 1000,
    other_areas_rate_per_sq_ft: 0.10,
    other_areas_enable_allowance: false,
};

const AreaMeasurementSettings = React.forwardRef<
    AreaMeasurementSettingsHandle,
    AreaMeasurementSettingsProps
>(({ allowanceState, onAllowanceChange, onSaveAllowance, isSavingAllowance, onCategoryChange, readOnly = false }, ref) => {
    const { userType } = useAppContext();
    const accentColor = userType === "admin" ? "#4290E9" : "#6BAE41";

    const [activeCategory, setActiveCategory] = useState<AreaCategory>("Finished Area");
    const [areas, setAreas] = useState<AreaData[]>([]);
    const [popupOpen, setPopupOpen] = useState(false);
    const [editingArea, setEditingArea] = useState<null | AreaData>(null);
    const [areasLoading, setAreasLoading] = useState(false);
    const [internalSaving, setInternalSaving] = useState(false);
    const [portalSettings, setPortalSettings] = useState<PortalSettingsPayload>(DEFAULT_PORTAL_SETTINGS);
    const [internalAllowance, setInternalAllowance] = useState<OtherAreaAllowanceFormState>({
        other_areas_enable_allowance: false,
        other_areas_free_allowance: 1000,
        other_areas_rate_per_sq_ft: 0.10,
    });

    const isControlled = Boolean(allowanceState && onAllowanceChange && onSaveAllowance);
    const effectiveAllowance = isControlled ? allowanceState! : internalAllowance;
    const isSaving = isControlled ? Boolean(isSavingAllowance) : internalSaving;

    const getCategory = useCallback((type: string): AreaCategory => {
        const t = (type || "").toLowerCase();
        if (t.includes("sub")) return "Sub Area";
        if (t.includes("other") || t.includes("unfinish")) return "Other Area";
        return "Finished Area";
    }, []);

    const finishedAreas = useMemo(() => areas.filter((a) => getCategory(a.type) === "Finished Area"), [areas, getCategory]);
    const subAreas = useMemo(() => areas.filter((a) => getCategory(a.type) === "Sub Area"), [areas, getCategory]);
    const otherAreas = useMemo(() => areas.filter((a) => getCategory(a.type) === "Other Area"), [areas, getCategory]);

    const currentCategoryAreas = useMemo(() => {
        switch (activeCategory) {
            case "Finished Area": return finishedAreas;
            case "Sub Area": return subAreas;
            case "Other Area": return otherAreas;
            default: return finishedAreas;
        }
    }, [activeCategory, finishedAreas, subAreas, otherAreas]);

    const fetchAreas = useCallback(async () => {
        setAreasLoading(true);
        try {
            const res = await GetTourSettings();
            if (res.data?.portal_settings) {
                const s = res.data.portal_settings;
                setPortalSettings({
                    disable_next_day_booking: s.disable_next_day_booking ?? false,
                    booking_cutoff_time: s.booking_cutoff_time || "17:00",
                    show_org_details_on_empty_schedule: s.show_org_details_on_empty_schedule ?? false,
                    allow_print_request: s.allow_print_request ?? false,
                    allow_booking_through_lunch: s.allow_booking_through_lunch ?? false,
                    only_pay_travel_between_appointments: s.only_pay_travel_between_appointments ?? true,
                    other_areas_free_allowance: s.other_areas_free_allowance ?? 1000,
                    other_areas_rate_per_sq_ft: s.other_areas_rate_per_sq_ft ?? 0.10,
                    other_areas_enable_allowance: s.other_areas_enable_allowance ?? false,
                    sub_areas_free_allowance: s.sub_areas_free_allowance ?? 0,
                    sub_areas_rate_per_sq_ft: s.sub_areas_rate_per_sq_ft ?? 0,
                    sub_areas_enable_allowance: s.sub_areas_enable_allowance ?? false,
                    finished_areas_free_allowance: s.finished_areas_free_allowance ?? 0,
                    finished_areas_rate_per_sq_ft: s.finished_areas_rate_per_sq_ft ?? 0,
                    finished_areas_enable_allowance: s.finished_areas_enable_allowance ?? false,
                });
                setInternalAllowance({
                    other_areas_enable_allowance: Boolean(s.other_areas_enable_allowance),
                    other_areas_free_allowance: s.other_areas_free_allowance ?? 1000,
                    other_areas_rate_per_sq_ft: s.other_areas_rate_per_sq_ft ?? 0.10,
                });
            }
            if (res.data?.tour_settings) {
                const mappedAreas = res.data.tour_settings.map((item: AreaData, index: number) => ({
                    ...item,
                    uuid: item.uuid || `temp-${index}-${Date.now()}`,
                }));
                setAreas(mappedAreas);
            }
        } catch {
            toast.error("Failed to load areas");
        } finally {
            setAreasLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAreas();
    }, [fetchAreas]);

    React.useImperativeHandle(ref, () => ({
        openAddPopup: () => {
            setEditingArea(null);
            setPopupOpen(true);
        },
        refresh: fetchAreas,
    }), [fetchAreas]);

    const handleCategorySelect = (cat: AreaCategory) => {
        setActiveCategory(cat);
        onCategoryChange?.(cat);
    };

    const handleAllowanceFieldChange = (field: "enable" | "allowance" | "rate", value: boolean | string) => {
        if (isControlled && onAllowanceChange) {
            onAllowanceChange(field, value);
            return;
        }
        setInternalAllowance((prev) => {
            if (field === "enable") return { ...prev, other_areas_enable_allowance: Boolean(value) };
            if (field === "allowance") return { ...prev, other_areas_free_allowance: value as string };
            return { ...prev, other_areas_rate_per_sq_ft: value as string };
        });
    };

    const handleSaveAllowanceClick = async () => {
        if (isControlled && onSaveAllowance) {
            await onSaveAllowance();
            return;
        }
        setInternalSaving(true);
        try {
            await SavePortalSettings({
                ...portalSettings,
                other_areas_enable_allowance: Boolean(internalAllowance.other_areas_enable_allowance),
                other_areas_free_allowance: Number(internalAllowance.other_areas_free_allowance || 0),
                other_areas_rate_per_sq_ft: Number(internalAllowance.other_areas_rate_per_sq_ft || 0),
            });
            toast.success("Allowance settings updated successfully");
        } catch (err) {
            const e = err as Error;
            toast.error(e.message || "Failed to save allowance settings");
        } finally {
            setInternalSaving(false);
        }
    };

    const handleAddArea = async (newArea: Omit<AreaData, "id" | "uuid">) => {
        try {
            const payload = { ...newArea, status: newArea.status ?? true };
            await SaveTourSettings([payload]);
            await fetchAreas();
            toast.success("Area added successfully");
        } catch (error) {
            console.error("Failed to add area:", error);
            toast.error("Failed to add area. Please try again.");
        }
    };

    const handleEditArea = async (updatedArea: AreaData) => {
        if (!updatedArea.uuid) {
            toast.error("Cannot update area without ID");
            return;
        }
        try {
            await UpdateTourSetting(updatedArea);
            await fetchAreas();
            toast.success("Area updated successfully");
        } catch (error) {
            console.error("Failed to update area:", error);
            toast.error("Failed to update area. Please try again.");
        }
    };

    const handleDeleteArea = async (uuid: string) => {
        try {
            await DeleteTourSetting(uuid);
            setAreas((prev) => prev.filter((area) => area.uuid !== uuid));
            toast.success("Area deleted successfully");
        } catch (error) {
            console.error("Failed to delete area:", error);
            toast.error("Failed to delete area. Please try again.");
            fetchAreas();
        }
    };

    const handleStatusChange = async (area: AreaData, status: boolean) => {
        if (!area.uuid) return;
        try {
            const updatedArea = { ...area, status };
            await UpdateTourSetting(updatedArea);
            setAreas((prev) => prev.map((a) => (a.uuid === area.uuid ? updatedArea : a)));
            toast.success("Status updated successfully");
        } catch (error) {
            console.error("Failed to update status:", error);
            toast.error("Failed to update status. Please try again.");
            fetchAreas();
        }
    };

    const handleMoveAreaInCategory = async (categoryIndex: number, direction: "up" | "down") => {
        const targetCategoryIndex = direction === "up" ? categoryIndex - 1 : categoryIndex + 1;
        if (targetCategoryIndex < 0 || targetCategoryIndex >= currentCategoryAreas.length) return;

        const updatedCategoryList = [...currentCategoryAreas];
        const [movedItem] = updatedCategoryList.splice(categoryIndex, 1);
        updatedCategoryList.splice(targetCategoryIndex, 0, movedItem);

        const otherCategoriesList = areas.filter((a) => getCategory(a.type) !== activeCategory);
        const newMasterAreas = [...otherCategoriesList, ...updatedCategoryList];
        setAreas(newMasterAreas);

        try {
            const payload = newMasterAreas
                .filter((item) => !!item.uuid)
                .map((item, idx) => ({
                    uuid: item.uuid as string,
                    sort_order: idx + 1,
                }));
            await UpdateGlobalSettingsSort(payload);
            toast.success("Sort order updated successfully");
        } catch (error) {
            console.error("Failed to update sort order:", error);
            toast.error("Failed to update sort order");
            fetchAreas();
        }
    };

    const columns: ColumnDef<AreaData>[] = [
        ...(!readOnly && userType === "admin"
            ? [
                {
                    id: "sort",
                    header: "SORT",
                    cell: ({ row }: { row: Row<AreaData> }) => {
                        const index = currentCategoryAreas.findIndex((a: AreaData) => a.uuid === row.original.uuid);
                        const currIndex = index !== -1 ? index : row.index;
                        return (
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    disabled={currIndex === 0}
                                    onClick={() => handleMoveAreaInCategory(currIndex, "up")}
                                    className="p-1 text-[#666666] hover:text-[#4290E9] disabled:opacity-30 disabled:hover:text-[#666666] transition-colors"
                                    title="Move Up"
                                >
                                    <ChevronUp className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    disabled={currIndex === currentCategoryAreas.length - 1}
                                    onClick={() => handleMoveAreaInCategory(currIndex, "down")}
                                    className="p-1 text-[#666666] hover:text-[#4290E9] disabled:opacity-30 disabled:hover:text-[#666666] transition-colors"
                                    title="Move Down"
                                >
                                    <ChevronDown className="w-4 h-4" />
                                </button>
                            </div>
                        );
                    },
                },
            ]
            : []),
        {
            accessorKey: "area",
            header: "AREAS",
            cell: ({ row }: { row: Row<AreaData> }) => (
                <div className="text-[#666666] font-medium">{row.original.area}</div>
            ),
        },
        {
            accessorKey: "type",
            header: "TYPE",
            cell: ({ row }: { row: Row<AreaData> }) => (
                <div className="text-[#666666]">{row.original.type}</div>
            ),
        },
        ...(activeCategory === "Other Area"
            ? [
                {
                    accessorKey: "charge",
                    header: "CHARGE",
                    cell: ({ row }: { row: Row<AreaData> }) => (
                        <div className="text-[#666666]">${Number(row.original.charge || 0).toFixed(2)}</div>
                    ),
                },
                {
                    accessorKey: "discount",
                    header: "DISCOUNT",
                    cell: ({ row }: { row: Row<AreaData> }) => (
                        <div className="text-[#666666]">
                            {row.original.is_percentage
                                ? `${row.original.discount}%`
                                : `$${Number(row.original.discount || 0).toFixed(2)}`}
                        </div>
                    ),
                },
            ]
            : []),
        {
            accessorKey: "status",
            header: "STATUS",
            cell: ({ row }: { row: Row<AreaData> }) =>
                readOnly ? (
                    <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                            row.original.status
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-600"
                        }`}
                    >
                        {row.original.status ? "Active" : "Inactive"}
                    </span>
                ) : (
                    <div className="flex items-center gap-2">
                        <Switch
                            checked={row.original.status}
                            onCheckedChange={(checked) => handleStatusChange(row.original, checked)}
                            className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#6BAE41]"
                        />
                        <DropdownActions
                            options={[
                                {
                                    label: "Edit",
                                    onClick: () => {
                                        setEditingArea(row.original);
                                        setPopupOpen(true);
                                    },
                                },
                                {
                                    label: "Delete",
                                    onClick: () => row.original.uuid && handleDeleteArea(row.original.uuid),
                                    confirm1: true,
                                },
                            ]}
                        />
                    </div>
                ),
        },
    ];

    if (areasLoading && areas.length === 0) {
        return (
            <div className="w-full flex justify-center items-center py-8">
                <Loader2 className="w-6 h-6 animate-spin" style={{ color: accentColor }} />
            </div>
        );
    }

    const isAllowanceEnabled = Boolean(effectiveAllowance.other_areas_enable_allowance);

    return (
        <>
            {userType === "admin" && (
                <div className="w-full mb-4">
                    {/* Category Switcher Tabs */}
                    <div className="flex flex-wrap items-center gap-2 mb-4 px-1">
                        {(["Finished Area", "Sub Area", "Other Area"] as AreaCategory[]).map((cat) => {
                            const count =
                                cat === "Finished Area"
                                    ? finishedAreas.length
                                    : cat === "Sub Area"
                                      ? subAreas.length
                                      : otherAreas.length;
                            const isActive = activeCategory === cat;
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => handleCategorySelect(cat)}
                                    className={`px-4 py-2 rounded-md font-semibold text-sm transition-all flex items-center gap-2 border
                                        ${
                                            isActive
                                                ? `${userType}-bg text-white border-transparent shadow-xs`
                                                : `bg-white text-[#666666] border-[#DDDDDD] hover:border-[#BBBBBB]`
                                        }`}
                                >
                                    <span>
                                        {cat === "Finished Area"
                                            ? "Finished Areas"
                                            : cat === "Sub Area"
                                              ? "Sub Areas"
                                              : "Other Areas"}
                                    </span>
                                    <span
                                        className={`text-xs px-2 py-0.5 rounded-full ${
                                            isActive ? "bg-white/25 text-white" : "bg-gray-100 text-[#777777]"
                                        }`}
                                    >
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Group Free Allowance Configuration Card (Only for Other Areas) */}
                    {activeCategory === "Other Area" && (
                        <div className="mx-1 mb-5 p-4 rounded-lg border border-[#BBBBBB] bg-white shadow-xs">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-sm text-[#424242]">
                                            Other Areas Group Free Allowance
                                        </span>
                                        <span
                                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                                isAllowanceEnabled
                                                    ? "bg-green-100 text-green-700"
                                                    : "bg-gray-100 text-gray-500"
                                            }`}
                                        >
                                            {isAllowanceEnabled ? "Active" : "Disabled"}
                                        </span>
                                    </div>
                                    <p className="text-xs text-[#777777] mt-0.5">
                                        Set a shared square footage allowance (e.g. first 1,000 sq.ft. free across other areas in an order before charges apply).
                                    </p>
                                </div>
                                {!readOnly && (
                                    <div className="flex items-center gap-3">
                                        <Label htmlFor="category-allowance-switch" className="text-xs font-semibold text-[#666666] cursor-pointer">
                                            Enable Free Allowance
                                        </Label>
                                        <Switch
                                            id="category-allowance-switch"
                                            checked={isAllowanceEnabled}
                                            onCheckedChange={(checked) => handleAllowanceFieldChange("enable", checked)}
                                            className="data-[state=unchecked]:bg-[#E06D5E] data-[state=checked]:bg-[#6BAE41]"
                                        />
                                    </div>
                                )}
                            </div>

                            {isAllowanceEnabled && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-4 pt-4 border-t border-[#EEEEEE]">
                                    <div>
                                        <Label className="text-xs font-semibold text-[#666666] block mb-1.5">
                                            Free Allowance (Sq. Ft.)
                                        </Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            placeholder="e.g. 1000"
                                            value={effectiveAllowance.other_areas_free_allowance}
                                            onChange={(e) => handleAllowanceFieldChange("allowance", e.target.value)}
                                            disabled={readOnly}
                                            className="h-[38px] border-[#BBBBBB] text-sm bg-white"
                                        />
                                    </div>
                                    <div>
                                        <Label className="text-xs font-semibold text-[#666666] block mb-1.5">
                                            Rate Above Allowance ($ CAD / sq. ft.)
                                        </Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            placeholder="e.g. 0.10"
                                            value={effectiveAllowance.other_areas_rate_per_sq_ft}
                                            onChange={(e) => handleAllowanceFieldChange("rate", e.target.value)}
                                            disabled={readOnly}
                                            className="h-[38px] border-[#BBBBBB] text-sm bg-white"
                                        />
                                    </div>
                                    {!readOnly && (
                                        <div className="flex items-end">
                                            <Button
                                                type="button"
                                                onClick={handleSaveAllowanceClick}
                                                disabled={isSaving}
                                                className={`h-[38px] px-5 text-xs font-semibold ${userType}-bg hover-${userType}-bg text-white shadow-xs`}
                                            >
                                                {isSaving ? "Saving..." : "Save Allowance"}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    <DataTable
                        data={currentCategoryAreas}
                        columns={columns}
                        loading={areasLoading}
                        dataName={activeCategory}
                        userType={userType || "admin"}
                        error={false}
                        autoResetPageIndex={false}
                    />
                </div>
            )}

            {!readOnly && (
                <AddAreaPopup
                    open={popupOpen}
                    setOpen={(v) => {
                        setPopupOpen(v);
                        if (!v) setEditingArea(null);
                    }}
                    onAdd={handleAddArea}
                    onEdit={handleEditArea}
                    editingArea={editingArea}
                    defaultType={activeCategory}
                />
            )}
        </>
    );
});

AreaMeasurementSettings.displayName = "AreaMeasurementSettings";

export default AreaMeasurementSettings;

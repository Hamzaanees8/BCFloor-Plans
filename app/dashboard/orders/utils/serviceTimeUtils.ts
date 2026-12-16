
import { addMinutes, format, parse, differenceInMinutes } from 'date-fns';

export function calculateServiceDuration(
    squareFootage: number | string | undefined,
    baseDuration: number = 60,
    baseSqFt: number = 2000,
    incrementDuration: number = 30,
    incrementSqFt: number = 1000
): number {
    const sqFtNum = typeof squareFootage === 'string'
        ? parseFloat(squareFootage.replace(/,/g, ''))
        : Number(squareFootage);

    const base = (baseDuration && baseDuration > 0) ? baseDuration : 60;
    const effectiveBaseSqFt = (baseSqFt && baseSqFt > 0) ? baseSqFt : 2000;
    const effectiveIncSqFt = (incrementSqFt && incrementSqFt > 0) ? incrementSqFt : 1000;
    const effectiveIncMins = (incrementDuration && incrementDuration > 0) ? incrementDuration : 30;

    if (!sqFtNum || isNaN(sqFtNum) || sqFtNum <= effectiveBaseSqFt) {
        return base;
    }

    const additionalSqFt = sqFtNum - effectiveBaseSqFt;
    const additionalTime = Math.ceil(additionalSqFt / effectiveIncSqFt) * effectiveIncMins;

    return base + additionalTime;
}


export interface ServiceDurationOption {
    service_duration?: string | number | null;
    sq_ft_range?: string | null;
    isSqFtRange?: boolean;
    sq_ft_rate?: string | number | null;
    [key: string]: any;
}

export interface ServiceDurationService {
    base_duration_mins?: number | string | null;
    base_sq_ft?: number | string | null;
    increment_duration_mins?: number | string | null;
    increment_sq_ft?: number | string | null;
    [key: string]: any;
}

export interface VendorOptionAdjustment {
    uuid?: string;
    option_id?: number | string;
    option_uuid?: string;
    vendor_adjustment_time?: number | string | null;
    adjustment_time?: number | string | null;
    product_option?: { id?: number | string; uuid?: string; title?: string } | null;
    productOption?: { id?: number | string; uuid?: string; title?: string } | null;
}

export interface VendorServiceWithOptions {
    uuid?: string;
    service_id?: number | string;
    service?: { id?: number | string; uuid?: string; name?: string } | null;
    options?: VendorOptionAdjustment[];
}

export interface VendorWithServices {
    uuid?: string;
    id?: number | string;
    vendor_services?: VendorServiceWithOptions[];
}

function extractIdAndUuid(input: any): { uuid?: string; id?: string | number } {
    if (input === undefined || input === null) return {};
    if (typeof input === 'object') {
        const uuid = input.uuid || input.service_uuid || input.option_uuid;
        const id = input.id ?? input.service_id ?? input.option_id;
        return { uuid: uuid ? String(uuid) : undefined, id };
    }
    const str = String(input);
    const isUuidLike = str.includes('-');
    return isUuidLike ? { uuid: str } : { id: input, uuid: str };
}

export function getVendorServiceTimeAdjustment(
    vendor?: VendorWithServices | null,
    service?: any,
    optionOrId?: any
): number {
    if (!vendor?.vendor_services?.length) return 0;

    const directService = extractIdAndUuid(service);
    const nestedService = typeof service === 'object' && service?.service
        ? extractIdAndUuid(service.service)
        : {};
    const targetServiceUuid = nestedService.uuid || directService.uuid;
    const targetServiceId =
        nestedService.id ??
        (typeof service === 'object' && service !== null ? service.service_id : undefined) ??
        directService.id;

    const vendorService = vendor.vendor_services.find((vs) => {
        const vsServiceUuid = vs.service?.uuid ? String(vs.service.uuid) : undefined;
        const vsServiceId = vs.service?.id ?? vs.service_id;

        if (targetServiceUuid && vsServiceUuid && vsServiceUuid === String(targetServiceUuid)) {
            return true;
        }
        if (targetServiceId !== undefined && targetServiceId !== null && vsServiceId !== undefined && vsServiceId !== null) {
            if (String(vsServiceId) === String(targetServiceId)) return true;
        }
        if (targetServiceUuid && vsServiceId !== undefined && vsServiceId !== null) {
            if (String(vsServiceId) === String(targetServiceUuid)) return true;
        }
        return false;
    });

    if (!vendorService?.options?.length) return 0;

    const { uuid: targetOptUuid, id: targetOptId } = extractIdAndUuid(optionOrId);

    let vendorOption: VendorOptionAdjustment | undefined;
    if (targetOptUuid || (targetOptId !== undefined && targetOptId !== null && targetOptId !== '')) {
        vendorOption = vendorService.options.find((opt) => {
            const optUuid = opt.product_option?.uuid || opt.productOption?.uuid || opt.option_uuid;
            if (targetOptUuid && optUuid && String(optUuid) === String(targetOptUuid)) {
                return true;
            }
            const optIds = [opt.option_id, opt.product_option?.id, opt.productOption?.id].filter(
                (v) => v !== undefined && v !== null && v !== ''
            );
            if (targetOptId !== undefined && targetOptId !== null && targetOptId !== '') {
                if (optIds.some((idVal) => String(idVal) === String(targetOptId))) {
                    return true;
                }
            }
            if (targetOptUuid && opt.option_id !== undefined && opt.option_id !== null) {
                if (String(opt.option_id) === String(targetOptUuid)) {
                    return true;
                }
            }
            return false;
        });
    }

    if (!vendorOption && vendorService.options.length === 1) {
        const masterOpts = service?.product_options || service?.service?.product_options;
        if (!masterOpts || masterOpts.length <= 1) {
            vendorOption = vendorService.options[0];
        }
    }

    const raw = vendorOption?.vendor_adjustment_time ?? vendorOption?.adjustment_time;
    if (raw === undefined || raw === null || raw === '' || raw === 'no adjustment') {
        return 0;
    }

    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
}

export function getEffectiveServiceDuration(
    optionOrDuration?: ServiceDurationOption | number | string | null,
    serviceOrSqFt?: ServiceDurationService | number | string | null,
    squareFootageInput?: number | string | null,
    vendorAdjustmentMins: number = 0
): number {
    let option: ServiceDurationOption | null = null;
    let service: ServiceDurationService | null = null;
    let squareFootage: number | string | null | undefined = undefined;

    if (typeof optionOrDuration === 'object' && optionOrDuration !== null) {
        option = optionOrDuration;
        if (typeof serviceOrSqFt === 'object' && serviceOrSqFt !== null) {
            service = serviceOrSqFt;
            squareFootage = squareFootageInput;
        } else {
            squareFootage = serviceOrSqFt as number | string | null | undefined;
        }
    } else {
        if (optionOrDuration !== undefined && optionOrDuration !== null && !isNaN(Number(optionOrDuration)) && Number(optionOrDuration) > 0) {
            option = { service_duration: optionOrDuration };
        }
        if (typeof serviceOrSqFt === 'object' && serviceOrSqFt !== null) {
            service = serviceOrSqFt;
            squareFootage = squareFootageInput;
        } else {
            squareFootage = serviceOrSqFt as number | string | null | undefined;
        }
    }

    const sqFtNum = typeof squareFootage === 'string'
        ? parseFloat(squareFootage.replace(/,/g, ''))
        : Number(squareFootage);

    // ── Check if Option is a Fixed SqFt Range Tier Option ─────────────────────
    // Fixed tier options (e.g. Matterport tier "0 - 1500 sq ft") already account for size in the option.
    const isFixedSqFtRangeTier = Boolean(
        (option?.sq_ft_range && String(option.sq_ft_range).trim() !== '') ||
        option?.isSqFtRange === true
    );

    // 1. Determine Base Duration:
    // Option duration takes priority if set; otherwise Service base duration; fallback to 60
    const optionDurationRaw = option?.service_duration;
    let optionDuration: number | null = null;
    if (optionDurationRaw !== undefined && optionDurationRaw !== null && optionDurationRaw !== '') {
        const parsed = typeof optionDurationRaw === 'string' ? parseInt(optionDurationRaw, 10) : Number(optionDurationRaw);
        if (!isNaN(parsed) && parsed > 0) {
            optionDuration = parsed;
        }
    }

    const serviceBaseDurationRaw = service?.base_duration_mins;
    let serviceBaseDuration: number | null = null;
    if (serviceBaseDurationRaw !== undefined && serviceBaseDurationRaw !== null && serviceBaseDurationRaw !== '') {
        const parsed = typeof serviceBaseDurationRaw === 'string' ? parseInt(serviceBaseDurationRaw, 10) : Number(serviceBaseDurationRaw);
        if (!isNaN(parsed) && parsed > 0) {
            serviceBaseDuration = parsed;
        }
    }

    let computedBaseDuration: number;

    // If it's a fixed sqft range tier and has an option duration, use it without extra increments
    if (isFixedSqFtRangeTier && optionDuration !== null) {
        computedBaseDuration = optionDuration;
    } else {
        const baseDuration = optionDuration ?? serviceBaseDuration ?? 60;

        // 2. Read Service Increment Settings
        const baseSqFtRaw = service?.base_sq_ft;
        const baseSqFt = (baseSqFtRaw !== undefined && baseSqFtRaw !== null && baseSqFtRaw !== '')
            ? (typeof baseSqFtRaw === 'string' ? parseFloat(baseSqFtRaw) : Number(baseSqFtRaw))
            : 2000;

        const incSqFtRaw = service?.increment_sq_ft;
        const incSqFt = (incSqFtRaw !== undefined && incSqFtRaw !== null && incSqFtRaw !== '')
            ? (typeof incSqFtRaw === 'string' ? parseFloat(incSqFtRaw) : Number(incSqFtRaw))
            : 1000;

        const incMinsRaw = service?.increment_duration_mins;
        const incMins = (incMinsRaw !== undefined && incMinsRaw !== null && incMinsRaw !== '')
            ? (typeof incMinsRaw === 'string' ? parseInt(incMinsRaw, 10) : Number(incMinsRaw))
            : 30;

        const effectiveBaseSqFt = (!isNaN(baseSqFt) && baseSqFt > 0) ? baseSqFt : 2000;
        const effectiveIncSqFt = (!isNaN(incSqFt) && incSqFt > 0) ? incSqFt : 1000;
        const effectiveIncMins = (!isNaN(incMins) && incMins > 0) ? incMins : 30;

        // If no extra sq ft or square footage <= baseSqFt, use base duration
        if (!sqFtNum || isNaN(sqFtNum) || sqFtNum <= effectiveBaseSqFt) {
            computedBaseDuration = baseDuration;
        } else {
            // Calculate incremental time based on service settings
            const excessSqFt = sqFtNum - effectiveBaseSqFt;
            const increments = Math.ceil(excessSqFt / effectiveIncSqFt);
            computedBaseDuration = baseDuration + (increments * effectiveIncMins);
        }
    }

    const adjustment = Number.isFinite(vendorAdjustmentMins) ? vendorAdjustmentMins : 0;
    return adjustment !== 0 ? Math.max(15, computedBaseDuration + adjustment) : computedBaseDuration;
}



export function calculateSlotsDuration(slots: { start_time: string; end_time: string }[]): number {
    return slots.length * 15;
}


export function validateSlotDuration(
    selectedSlots: { start_time: string; end_time: string }[],
    requiredDuration: number
): { isValid: boolean; message: string; slotsNeeded: number } {
    const currentDuration = calculateSlotsDuration(selectedSlots);
    const slotsNeeded = Math.ceil((requiredDuration - currentDuration) / 15);

    if (currentDuration < requiredDuration) {
        return {
            isValid: false,
            message: `Please add ${slotsNeeded} more slot(s). Required: ${requiredDuration} min, Selected: ${currentDuration} min`,
            slotsNeeded
        };
    }

    if (currentDuration === requiredDuration) {
        return {
            isValid: true,
            message: 'All required time slots selected',
            slotsNeeded: 0
        };
    }

    return {
        isValid: false,
        message: `Too many slots selected. Required: ${requiredDuration} min, Selected: ${currentDuration} min`,
        slotsNeeded: 0
    };
}

export function splitSlotInto15MinChunks(
    startTime: string,
    endTime: string
): { start_time: string; end_time: string }[] {
    const chunks: { start_time: string; end_time: string }[] = [];
    const dateRef = '2000-01-01'; // Reference date for parsing time

    try {
        // Handle HH:mm:ss or HH:mm
        const parseTime = (timeStr: string) => {
            if (timeStr.split(':').length === 2) {
                return parse(`${dateRef} ${timeStr}`, 'yyyy-MM-dd HH:mm', new Date());
            }
            return parse(`${dateRef} ${timeStr}`, 'yyyy-MM-dd HH:mm:ss', new Date());
        };

        let currentStart = parseTime(startTime);
        const finalEnd = parseTime(endTime);

        // If endTime is before or equal to startTime, return empty (or original if preferred, but logic says empty)
        if (differenceInMinutes(finalEnd, currentStart) <= 0) {
            return [{ start_time: startTime, end_time: endTime }];
        }

        while (differenceInMinutes(finalEnd, currentStart) >= 15) {
            const currentEnd = addMinutes(currentStart, 15);
            chunks.push({
                start_time: format(currentStart, 'HH:mm:ss'),
                end_time: format(currentEnd, 'HH:mm:ss'),
            });
            currentStart = currentEnd;
        }

        // Handle any remaining time less than 15 mins (though in this system it should always be 15 min multiples)
        if (differenceInMinutes(finalEnd, currentStart) > 0) {
            chunks.push({
                start_time: format(currentStart, 'HH:mm:ss'),
                end_time: format(finalEnd, 'HH:mm:ss'),
            });
        }
    } catch (error) {
        console.error('Error splitting slots:', error);
        return [{ start_time: startTime, end_time: endTime }]; // Fallback
    }

    return chunks;
}

/**
 * Determines whether a given service requires travel/appointment slot scheduling.
 * If travel is disabled (false / 0 / '0' / 'false') or if it's a DIY print service (flyer / tabloid), returns false.
 */
export function isServiceRequiringTravel(
    service: any,
    catalogServices?: any[]
): boolean {
    if (!service) return true;

    const serviceUuid = typeof service === 'string' ? service : (service.uuid || service.service_id);
    const serviceId = typeof service === 'object' ? service.id : undefined;

    const globalService = catalogServices?.find(s =>
        (serviceUuid && s.uuid === serviceUuid) ||
        (serviceId && String(s.id) === String(serviceId)) ||
        (serviceUuid && String(s.id) === String(serviceUuid)) ||
        (serviceId && s.uuid && String(s.uuid) === String(serviceId))
    );

    const isExplicitlyFalse = (val: any) => {
        return val === false || val === 0 || val === '0' || val === 'false';
    };

    const checkObj = (obj: any) => {
        if (!obj || typeof obj !== 'object') return null;
        if (isExplicitlyFalse(obj.is_travel_required)) return false;
        if (isExplicitlyFalse(obj.allow_travel)) return false;
        if (isExplicitlyFalse(obj.allowed_travel)) return false;
        const type = (obj.type || '').toLowerCase();
        if (type === 'flyer' || type === 'tabloid' || type === 'design_and_print') return false;
        return null;
    };

    const directCheck = checkObj(service);
    if (directCheck !== null) return directCheck;

    const globalCheck = checkObj(globalService);
    if (globalCheck !== null) return globalCheck;

    return true;
}

/**
 * Determines whether a service is a DIY print service (flyer / tabloid).
 * DIY print services are self-service for agents and must never be linked to vendors.
 */
export function isDiyPrintService(
    service: any,
    catalogServices?: any[]
): boolean {
    if (!service) return false;

    const serviceUuid = typeof service === 'string' ? service : (service.uuid || service.service_id);
    const serviceId = typeof service === 'object' ? service.id : undefined;

    const globalService = catalogServices?.find(s =>
        (serviceUuid && s.uuid === serviceUuid) ||
        (serviceId && String(s.id) === String(serviceId)) ||
        (serviceUuid && String(s.id) === String(serviceUuid)) ||
        (serviceId && s.uuid && String(s.uuid) === String(serviceId))
    );

    const directType = typeof service === 'object' ? (service.type || '').toLowerCase() : '';
    if (directType === 'flyer' || directType === 'tabloid') return true;

    const globalType = (globalService?.type || '').toLowerCase();
    return globalType === 'flyer' || globalType === 'tabloid';
}

/**
 * Returns the minimum required duration (in minutes) for scheduling a service.
 * Admins have no minimum duration constraint beyond selecting at least one slot (returns 0).
 * Agents on create must meet the full requiredDuration.
 * Agents on edit can keep an existing shorter booked slot (bookedDuration),
 * but cannot reduce it further; if bookedDuration >= requiredDuration (or no booked slot exists),
 * they must meet requiredDuration.
 */
export function getMinRequiredDuration(params: {
    requiredDuration: number;
    bookedDuration?: number;
    isEdit: boolean;
    isAdmin: boolean;
}): number {
    const { requiredDuration, bookedDuration = 0, isEdit, isAdmin } = params;
    if (isAdmin) return 0;
    if (isEdit && bookedDuration > 0 && requiredDuration > 0) {
        return Math.min(requiredDuration, bookedDuration);
    }
    return requiredDuration;
}

function normalizeSlotTime(timeStr: string): string {
    if (!timeStr) return '';
    const trimmed = timeStr.trim();
    return trimmed.length === 5 ? `${trimmed}:00` : trimmed.slice(0, 8);
}

export interface SlotComparisonInput {
    date?: string;
    start_time: string;
    end_time: string;
    vendor_id?: string | number | null;
    vendor?: { uuid?: string } | null;
}

/**
 * Builds canonical 15-minute chunk keys (`date|start_time|end_time|vendor_uuid`)
 * for a list of slots so we can detect whether an agent's current selection
 * is identical to the originally booked admin slot(s).
 */
export function buildBookedSlotKeys(slots: SlotComparisonInput[]): string[] {
    const keys: string[] = [];
    for (const slot of slots) {
        const vendorId = String(slot.vendor?.uuid || slot.vendor_id || '');
        const dateStr = slot.date || '';
        const chunks = splitSlotInto15MinChunks(slot.start_time, slot.end_time);
        for (const chunk of chunks) {
            keys.push(
                `${dateStr}|${normalizeSlotTime(chunk.start_time)}|${normalizeSlotTime(chunk.end_time)}|${vendorId}`
            );
        }
    }
    return keys.sort();
}

/**
 * Returns true when `currentSlots` matches `bookedSlotKeys` exactly
 * (same dates, times, and vendor).
 */
export function isExactBookedSlotMatch(
    currentSlots: SlotComparisonInput[],
    bookedSlotKeys?: string[]
): boolean {
    if (!bookedSlotKeys || bookedSlotKeys.length === 0) return false;
    const currentKeys = buildBookedSlotKeys(currentSlots);
    if (currentKeys.length !== bookedSlotKeys.length) return false;
    const sortedBooked = [...bookedSlotKeys].sort();
    return currentKeys.every((key, idx) => key === sortedBooked[idx]);
}

export interface AgentSlotDurationValidation {
    isValid: boolean;
    reason?: 'under_min';
    minRequiredDuration: number;
}

/**
 * Validates whether an agent's selected slot duration is allowed.
 * - Admins have no duration restriction beyond selecting at least one slot.
 * - On edit, if the originally booked slot was customized by an admin
 *   (bookedDuration !== requiredDuration or hasBookedOverride):
 *   - Keeping the exact slot(s) added by the admin (isExactBookedSlot === true)
 *     is allowed even if shorter/longer than requiredDuration.
 *   - Rescheduling to any other slot requires at least the full requiredDuration.
 * - Otherwise, standard minimum duration applies (currentDuration >= requiredDuration).
 */
export function validateAgentSlotDuration(params: {
    currentDuration: number;
    requiredDuration: number;
    bookedDuration?: number;
    hasBookedOverride?: boolean;
    isExactBookedSlot?: boolean;
    isEdit: boolean;
    isAdmin: boolean;
    hasSelectedSlots: boolean;
}): AgentSlotDurationValidation {
    const {
        currentDuration,
        requiredDuration,
        bookedDuration = 0,
        hasBookedOverride = false,
        isExactBookedSlot = false,
        isEdit,
        isAdmin,
        hasSelectedSlots,
    } = params;

    if (isAdmin) {
        return { isValid: hasSelectedSlots, minRequiredDuration: 0 };
    }

    const isSpecialAdminSlot =
        isEdit &&
        bookedDuration > 0 &&
        (hasBookedOverride || (requiredDuration > 0 && bookedDuration !== requiredDuration));

    if (isSpecialAdminSlot && isExactBookedSlot && hasSelectedSlots) {
        return { isValid: true, minRequiredDuration: bookedDuration };
    }

    const minRequiredDuration = requiredDuration;

    const isValid =
        minRequiredDuration > 0
            ? currentDuration >= minRequiredDuration
            : hasSelectedSlots;

    return {
        isValid,
        reason: isValid ? undefined : 'under_min',
        minRequiredDuration,
    };
}

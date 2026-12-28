import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/app/context/AppContext';
import { X } from 'lucide-react';
import { GetMediaSettings, PhotoCropMode } from '@/app/dashboard/global-settings/global-settings';

export type DownloadSize = 'small' | 'large' | 'mls' | 'original';

const getCropModeLabel = (mode?: PhotoCropMode): string => {
    switch (mode) {
        case 'fit':
            return 'Aspect Ratio Preserved';
        case 'moderate_crop':
            return 'Smart Crop';
        case 'center_crop':
        default:
            return 'Centered & Cropped';
    }
};

interface BulkDownloadSizeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelectSize: (size: DownloadSize, scope?: 'selected' | 'all') => void;
    title?: string;
    selectedCount?: number;
    allCount?: number;
    showScopeToggle?: boolean;
}

const BulkDownloadSizeModal: React.FC<BulkDownloadSizeModalProps> = ({
    isOpen,
    onClose,
    onSelectSize,
    title = "Select Download Size",
    selectedCount,
    allCount,
    showScopeToggle = false,
}) => {
    const { userType } = useAppContext();
    const [scope, setScope] = useState<'selected' | 'all'>('selected');
    const [dimensions, setDimensions] = useState<{
        mls?: { width: number; height: number; crop_mode?: PhotoCropMode };
        large?: { width: number; height: number; crop_mode?: PhotoCropMode };
        small?: { width: number; height: number; crop_mode?: PhotoCropMode };
    }>({});

    useEffect(() => {
        if (isOpen) {
            setScope('selected');
            GetMediaSettings().then((res) => {
                if (res?.value?.photos) {
                    setDimensions(res.value.photos);
                }
            }).catch((err) => {
                console.error("Failed to load media settings:", err);
            });
        }
    }, [isOpen]);

    const hasCroppedSizes = (['mls', 'large', 'small'] as const).some(
        (k) => (dimensions[k]?.crop_mode ?? 'center_crop') !== 'fit'
    );
    const allCroppedSizes = (['mls', 'large', 'small'] as const).every(
        (k) => (dimensions[k]?.crop_mode ?? 'center_crop') !== 'fit'
    );

    const sizes: { label: string; subLabel: string; value: DownloadSize }[] = [
        {
            label: 'Original Quality',
            subLabel: 'Original resolution (stored for 30 days; 4K print quality thereafter)',
            value: 'original'
        },
        {
            label: 'MLS',
            subLabel: `${dimensions.mls?.width || 2048} × ${dimensions.mls?.height || 1536} px (JPEG · ${getCropModeLabel(dimensions.mls?.crop_mode)})`,
            value: 'mls'
        },
        {
            label: 'Large',
            subLabel: `${dimensions.large?.width || 1920} × ${dimensions.large?.height || 1280} px (${getCropModeLabel(dimensions.large?.crop_mode)})`,
            value: 'large'
        },
        {
            label: 'Small',
            subLabel: `${dimensions.small?.width || 800} × ${dimensions.small?.height || 533} px (${getCropModeLabel(dimensions.small?.crop_mode)})`,
            value: 'small'
        },
    ];

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="bg-[#FAFAFA] rounded-[8px] shadow-lg border p-6 w-full max-w-[500px] font-alexandria [&>button]:hidden">
                <DialogHeader>
                    <div className="flex items-center justify-between border-b border-[#E4E4E4] pb-2">
                        <DialogTitle className={`uppercase ${userType}-text text-[18px] font-semibold`}>
                            {title}
                        </DialogTitle>
                        <Button
                            variant="ghost"
                            onClick={onClose}
                            className="p-0 hover:bg-transparent shadow-none h-auto transition-colors"
                        >
                            <X className="w-5 h-5 text-[#7D7D7D]" />
                        </Button>
                    </div>
                </DialogHeader>
                <div className="grid grid-cols-1 gap-3 py-4">
                    {showScopeToggle && userType === 'admin' && (
                        <div className="p-2.5 bg-white border border-[#E4E4E4] rounded-[6px] flex flex-col gap-2">
                            <p className={`text-[11px] font-semibold ${userType}-text uppercase tracking-wider`}>
                                Download Scope (Admin Only)
                            </p>
                            <div className="grid grid-cols-2 rounded-[6px] border border-[#DDDDDD] p-0.5 bg-[#F4F4F4] gap-0.5">
                                <button
                                    type="button"
                                    onClick={() => setScope('selected')}
                                    className={`px-2.5 py-1.5 text-[12px] font-semibold rounded-[4px] transition-colors cursor-pointer ${
                                        scope === 'selected'
                                            ? `${userType}-bg text-white shadow-sm`
                                            : 'text-[#666666] hover:text-[#333333]'
                                    }`}
                                >
                                    Agent Selected{selectedCount != null ? ` (${selectedCount})` : ''}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setScope('all')}
                                    className={`px-2.5 py-1.5 text-[12px] font-semibold rounded-[4px] transition-colors cursor-pointer ${
                                        scope === 'all'
                                            ? `${userType}-bg text-white shadow-sm`
                                            : 'text-[#666666] hover:text-[#333333]'
                                    }`}
                                >
                                    All Uploaded{allCount != null ? ` (${allCount})` : ''}
                                </button>
                            </div>
                        </div>
                    )}
                    <p className="text-[14px] text-[#666666] mb-1 font-medium">
                        Choose the quality/size for your download. This selection will apply to all files in this batch.
                    </p>
                    {hasCroppedSizes && (
                        <p className="text-[12px] text-[#4290E9] bg-blue-50 border border-blue-200 rounded px-3 py-2">
                            {allCroppedSizes
                                ? 'Please note: Resized photos will be centered and cropped.'
                                : 'Please note: Resized photos follow your organization’s per-size crop settings.'}
                        </p>
                    )}
                    {sizes.map((size) => (
                        <Button
                            key={size.value}
                            onClick={() => {
                                onSelectSize(size.value, scope);
                                onClose();
                            }}
                            className={`w-full h-auto py-2.5 px-4 flex flex-col items-start justify-center border-[1px] ${userType}-border ${userType}-text bg-white hover:text-white hover-${userType}-bg ${userType}-button rounded-[6px] transition-all shadow-xs`}
                            style={{ backgroundColor: `var(--${userType}-page-bg, #F8F8F8)` }}
                        >
                            <span className="font-semibold text-[15px]">{size.label}</span>
                            <span className="text-[12px] opacity-75 font-normal">{size.subLabel}</span>
                        </Button>
                    ))}
                </div>
                <DialogFooter className="sm:justify-end border-t border-[#E4E4E4] pt-3">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        className="text-[#7D7D7D] hover:text-[#424242] font-semibold text-[15px] transition-colors"
                    >
                        Cancel
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default BulkDownloadSizeModal;

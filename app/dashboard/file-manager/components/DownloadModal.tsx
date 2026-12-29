import { useAppContext } from '@/app/context/AppContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Film, X } from 'lucide-react';
import React, { useMemo, useState, useEffect } from 'react';
import { useGlobalDownload } from '@/context/GlobalDownloadContext';
import { GetMediaSettings, PhotoCropMode } from '@/app/dashboard/global-settings/global-settings';

const getCropModeShortLabel = (mode?: PhotoCropMode): string => {
  switch (mode) {
    case 'fit':
      return 'Aspect Fit';
    case 'moderate_crop':
      return 'Smart Crop';
    case 'center_crop':
    default:
      return 'Centered & Cropped';
  }
};

type LocalFile = {
  file: File;
  type?: string;
  upload?: boolean;
};

export type ApiFile = {
  id: number;
  uuid: string;
  name: string; // Changed from file_name to name
  file_path: string;
  url?: string;
  type: string;
  group: string | null;
  is_processing?: boolean;
  thumbnail_url?: string;
  is_paid?: boolean;
  is_agent_approved?: boolean;
  is_complimentary?: boolean;
  sort_order?: number;
  variant_urls?: {
    thumb?: string;
    popup?: string;
  };
  service?: { id: number; uuid: string; name: string };
};
type CombinedFile = {
  id: string;
  name: string;
  url: string;
  isLocal: boolean;
  type: string;
  uuid: string;
  is_paid?: boolean;
  is_agent_approved?: boolean;
  is_complimentary?: boolean;
  is_processing?: boolean;
  thumbnail_url?: string;
  variant_urls?: {
    thumb?: string;
    popup?: string;
  };
}

type Props = {
  open: boolean;
  onClose: () => void;
  localFiles?: LocalFile[];
  apiFiles: ApiFile[];
  initialScope?: 'selected' | 'all';
};

const isPdfUrl = (url?: string | null): boolean => {
  if (!url) return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return clean.endsWith('.pdf');
};

const isVideoEntry = (file: { type?: string; name?: string; url?: string }): boolean => {
  if ((file.type || '').toLowerCase() === 'video') return true;
  const clean = (file.url || file.name || '').split('?')[0].split('#')[0].toLowerCase();
  return /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(clean);
};

const isVideoUrl = (url?: string | null): boolean => {
  if (!url) return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(clean);
};

const DownloadVideoThumb: React.FC<{
  thumbUrl?: string | null;
  videoUrl?: string | null;
  alt: string;
}> = ({ thumbUrl, videoUrl, alt }) => {
  const [imgError, setImgError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const hasValidThumb =
    Boolean(thumbUrl && thumbUrl.trim() !== '') &&
    !isVideoUrl(thumbUrl) &&
    !isPdfUrl(thumbUrl) &&
    !imgError;

  if (hasValidThumb) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={thumbUrl as string}
        alt={alt}
        onError={() => setImgError(true)}
        className="w-full h-full object-contain"
      />
    );
  }

  return (
    <div className="relative w-full h-full bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 flex items-center justify-center">
      {(!videoReady || videoError || !videoUrl) && (
        <Film className="w-6 h-6 text-white/45" />
      )}
      {videoUrl && !videoError && (
        <video
          src={`${videoUrl}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          onLoadedData={() => setVideoReady(true)}
          onError={() => setVideoError(true)}
          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

const DownloadModal: React.FC<Props> = ({ open, onClose, localFiles, apiFiles, initialScope }) => {
  const { userType } = useAppContext();
  const isAdmin = userType === 'admin';
  const [downloadScope, setDownloadScope] = useState<'selected' | 'all'>(initialScope || 'selected');
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, 'small' | 'large' | 'mls' | 'original'>>({});
  const [dimensions, setDimensions] = useState<{
    mls?: { width: number; height: number; crop_mode?: PhotoCropMode };
    large?: { width: number; height: number; crop_mode?: PhotoCropMode };
    small?: { width: number; height: number; crop_mode?: PhotoCropMode };
  }>({});
  const { startDownload } = useGlobalDownload();

  const hasApprovalMetadata = useMemo(
    () => apiFiles.some((f) => f.is_agent_approved !== undefined || f.is_complimentary !== undefined),
    [apiFiles],
  );

  const approvedApiFiles = useMemo(
    () => apiFiles.filter((f) => Boolean(f.is_agent_approved || f.is_complimentary)),
    [apiFiles],
  );

  useEffect(() => {
    if (open) {
      if (initialScope) {
        setDownloadScope(initialScope);
      } else if (isAdmin && hasApprovalMetadata && approvedApiFiles.length === 0 && apiFiles.length > 0) {
        setDownloadScope('all');
      } else {
        setDownloadScope('selected');
      }
    }
  }, [open, initialScope, isAdmin, hasApprovalMetadata, approvedApiFiles.length, apiFiles.length]);

  useEffect(() => {
    if (open) {
      GetMediaSettings().then((res) => {
        if (res?.value?.photos) {
          setDimensions(res.value.photos);
        }
      }).catch((err) => {
        console.error("Failed to load media settings:", err);
      });
    }
  }, [open]);

  const scopedApiFiles = useMemo(() => {
    if (!isAdmin || !hasApprovalMetadata || downloadScope === 'all') {
      return apiFiles;
    }
    return approvedApiFiles;
  }, [isAdmin, hasApprovalMetadata, downloadScope, apiFiles, approvedApiFiles]);

  const files: CombinedFile[] = useMemo(() => {
    const local = localFiles?.map((f, idx) => ({
      id: `local-${idx}`,
      name: f.file.name,
      url: URL.createObjectURL(f.file),
      isLocal: true,
      type: f.file.type,
      uuid: '', // Local files don't have UUIDs
    }));

    const api = scopedApiFiles.map((f) => ({
      id: `api-${f.uuid}`, // Use UUID for API files
      name: f.group || f.name,
      url: f.url || '', // API files use DownloadFile function, but we might need url for preview
      isLocal: false,
      type: f.type,
      uuid: f.uuid,
      is_paid: f.is_paid,
      is_agent_approved: f.is_agent_approved,
      is_complimentary: f.is_complimentary,
      is_processing: f.is_processing,
      thumbnail_url: f.thumbnail_url,
      variant_urls: f.variant_urls,
    }));

    return [...local ?? [], ...api] as CombinedFile[];
  }, [localFiles, scopedApiFiles]);

  // ✅ Select / Deselect all files
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedFiles(files.map((f) => f.id));
      // Default to original size for all if not set
      const initialSizes: Record<string, 'small' | 'large' | 'mls' | 'original'> = {};
      files.forEach(f => {
        if (!selectedSizes[f.id]) {
          initialSizes[f.id] = 'original';
        }
      });
      setSelectedSizes(prev => ({ ...prev, ...initialSizes }));
    } else {
      setSelectedFiles([]);
    }
  };

  // ✅ Pre-select all files when modal opens or scope changes
  useEffect(() => {
    if (open) {
      if (files.length > 0) {
        setSelectedFiles(files.map((f) => f.id));
        const initialSizes: Record<string, 'small' | 'large' | 'mls' | 'original'> = {};
        files.forEach((f) => {
          initialSizes[f.id] = selectedSizes[f.id] || 'original';
        });
        setSelectedSizes((prev) => ({ ...prev, ...initialSizes }));
      } else {
        setSelectedFiles([]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, files]);

  const handleGlobalSizeSelect = (size: 'small' | 'large' | 'mls' | 'original') => {
    const newSizes: Record<string, 'small' | 'large' | 'mls' | 'original'> = {};
    files.forEach(f => {
      newSizes[f.id] = size;
    });
    setSelectedSizes(newSizes);
  };

  // ✅ Toggle a single file
  const handleToggleFile = (fileId: string) => {
    setSelectedFiles((prev) => {
      const isSelected = prev.includes(fileId);
      if (!isSelected && !selectedSizes[fileId]) {
        setSelectedSizes(s => ({ ...s, [fileId]: 'original' }));
      }
      return isSelected ? prev.filter((id) => id !== fileId) : [...prev, fileId];
    });
  };

  const handleSizeSelect = (fileId: string, size: 'small' | 'large' | 'mls' | 'original') => {
    setSelectedSizes(prev => ({ ...prev, [fileId]: size }));
    if (!selectedFiles.includes(fileId)) {
      setSelectedFiles(prev => [...prev, fileId]);
    }
  };



  const handleDownloadSelected = async () => {
    const selected = files.filter((f) => selectedFiles.includes(f.id));

    const localSelected = selected.filter((f) => f.isLocal);
    const apiSelected = selected.filter((f) => !f.isLocal);

    // Download local files sequentially with a delay to prevent browser blocking
    for (const file of localSelected) {
      console.log(`Downloading: ${file.name}`);
      const link = document.createElement('a');
      link.href = file.url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Wait 1.5 seconds between downloads
      await new Promise(res => setTimeout(res, 1500));
    }

    if (apiSelected.length > 0) {
      const payload: { uuid: string; size?: 'small' | 'large' | 'mls' | 'original' }[] = apiSelected.map(f => ({
        uuid: f.uuid,
        size: selectedSizes[f.id] || 'original'
      }));

      // Start the download via the global context, but don't wait for completion here
      startDownload(payload, 'Selected Files');

      onClose();
      setSelectedFiles([]);
      setSelectedSizes({});
    } else {
      // Only local files were selected, so we can just close
      onClose();
      setSelectedFiles([]);
      setSelectedSizes({});
    }
  };

  const sizeButtonClasses = (fileId: string, size: string) => {
    const isSelected = selectedSizes[fileId] === size;
    return `h-[32px] justify-center rounded-[6px] font-raleway border-[1px] text-[14px] font-[600] transition-colors ${isSelected
      ? `${userType}-bg ${userType}-border text-white hover:${userType}-bg hover:opacity-80`
      : `bg-transparent border-[#BBBBBB] text-[#666666] hover:border-${userType}-border hover-${userType}-bg hover:text-white`
      }`;
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-[#FAFAFA] rounded-[8px] shadow-lg border p-6 w-full max-w-[750px] max-h-[calc(100vh-40px)] flex flex-col font-alexandria [&>button]:hidden overflow-hidden">
        <DialogHeader>
          <div className="flex items-center justify-between border-b border-[#E4E4E4] pb-2">
            <DialogTitle className={`uppercase ${userType}-text text-[18px] font-semibold`}>
              Download Files
            </DialogTitle>
            <Button
              variant="ghost"
              onClick={() => {
                onClose();
                setSelectedFiles([]);
                setSelectedSizes({});
              }}
              className="p-0 hover:bg-transparent shadow-none h-auto transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-[#7D7D7D]" />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-2 sidebar-scroll mt-4">
          {/* Admin-only scope toggle */}
          {isAdmin && hasApprovalMetadata && (
            <div className="bg-white p-3 rounded-lg shadow-sm border border-[#E4E4E4] mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className={`text-[12px] font-semibold ${userType}-text uppercase tracking-wider`}>
                  Download Scope (Admin Only)
                </p>
                <p className="text-[11px] text-gray-500">
                  All uploaded media downloads use original unwatermarked files.
                </p>
              </div>
              <div className="inline-flex rounded-[6px] border border-[#DDDDDD] p-0.5 bg-[#F4F4F4] shrink-0">
                <button
                  type="button"
                  onClick={() => setDownloadScope('selected')}
                  className={`px-3 py-1.5 text-[12px] font-semibold rounded-[4px] transition-colors ${
                    downloadScope === 'selected'
                      ? `${userType}-bg text-white shadow-sm`
                      : 'text-[#666666] hover:text-[#333333]'
                  }`}
                >
                  Agent Selected ({approvedApiFiles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDownloadScope('all')}
                  className={`px-3 py-1.5 text-[12px] font-semibold rounded-[4px] transition-colors ${
                    downloadScope === 'all'
                      ? `${userType}-bg text-white shadow-sm`
                      : 'text-[#666666] hover:text-[#333333]'
                  }`}
                >
                  All Uploaded ({apiFiles.length})
                </button>
              </div>
            </div>
          )}

          {/* Global Size Selector (hidden when only videos are shown) */}
          {!(files.length > 0 && files.every(isVideoEntry)) && (
          <div className="bg-white p-4 rounded-lg shadow-sm border border-[#E4E4E4] mb-4">
            <p className={`text-[14px] font-semibold ${userType}-text mb-1 uppercase tracking-wider`}>Select size for all</p>
            {(['mls', 'large', 'small'] as const).some((k) => (dimensions[k]?.crop_mode ?? 'center_crop') !== 'fit') && (
              <p className="text-[11px] text-gray-500 mb-3">
                {(['mls', 'large', 'small'] as const).every((k) => (dimensions[k]?.crop_mode ?? 'center_crop') !== 'fit')
                  ? 'Please note: Resized photos will be centered and cropped. Original quality is stored for 30 days (4K print quality thereafter).'
                  : 'Please note: Resized photos follow your organization’s per-size crop settings. Original quality is stored for 30 days (4K print quality thereafter).'}
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Button
                onClick={() => handleGlobalSizeSelect('original')}
                className={`w-full min-w-0 h-auto py-2 px-2 flex flex-col items-center justify-center gap-0.5 rounded-[6px] font-alexandria border-[1px] text-[13px] font-semibold whitespace-normal text-center leading-tight transition-all
                  ${Object.values(selectedSizes).every(s => s === 'original') && Object.keys(selectedSizes).length === files.length
                    ? `${userType}-bg ${userType}-border text-white hover:${userType}-bg hover:opacity-80`
                    : `bg-[#F8F8F8] border-[#BBBBBB] text-[#666666] hover:border-${userType}-border hover-${userType}-bg hover:text-white`}`}
              >
                <span>Original Quality</span>
                <span className="text-[10px] opacity-75 font-normal">Full Res (30d) / 4K</span>
              </Button>
              <Button
                onClick={() => handleGlobalSizeSelect('mls')}
                className={`w-full min-w-0 h-auto py-2 px-2 flex flex-col items-center justify-center gap-0.5 rounded-[6px] font-alexandria border-[1px] text-[13px] font-semibold whitespace-normal text-center leading-tight transition-all
                  ${Object.values(selectedSizes).every(s => s === 'mls') && Object.keys(selectedSizes).length === files.length
                    ? `${userType}-bg ${userType}-border text-white hover:${userType}-bg hover:opacity-80`
                    : `bg-[#F8F8F8] border-[#BBBBBB] text-[#666666] hover:border-${userType}-border hover-${userType}-bg hover:text-white`}`}
              >
                <span>MLS</span>
                <span className="text-[10px] opacity-75 font-normal leading-tight">
                  {dimensions.mls?.width || 2048}×{dimensions.mls?.height || 1536}
                  <br />
                  {getCropModeShortLabel(dimensions.mls?.crop_mode)}
                </span>
              </Button>
              <Button
                onClick={() => handleGlobalSizeSelect('large')}
                className={`w-full min-w-0 h-auto py-2 px-2 flex flex-col items-center justify-center gap-0.5 rounded-[6px] font-alexandria border-[1px] text-[13px] font-semibold whitespace-normal text-center leading-tight transition-all
                  ${Object.values(selectedSizes).every(s => s === 'large') && Object.keys(selectedSizes).length === files.length
                    ? `${userType}-bg ${userType}-border text-white hover:${userType}-bg hover:opacity-80`
                    : `bg-[#F8F8F8] border-[#BBBBBB] text-[#666666] hover:border-${userType}-border hover-${userType}-bg hover:text-white`}`}
              >
                <span>Large</span>
                <span className="text-[10px] opacity-75 font-normal leading-tight">
                  {dimensions.large?.width || 1920}×{dimensions.large?.height || 1280}
                  <br />
                  {getCropModeShortLabel(dimensions.large?.crop_mode)}
                </span>
              </Button>
              <Button
                onClick={() => handleGlobalSizeSelect('small')}
                className={`w-full min-w-0 h-auto py-2 px-2 flex flex-col items-center justify-center gap-0.5 rounded-[6px] font-alexandria border-[1px] text-[13px] font-semibold whitespace-normal text-center leading-tight transition-all
                  ${Object.values(selectedSizes).every(s => s === 'small') && Object.keys(selectedSizes).length === files.length
                    ? `${userType}-bg ${userType}-border text-white hover:${userType}-bg hover:opacity-80`
                    : `bg-[#F8F8F8] border-[#BBBBBB] text-[#666666] hover:border-${userType}-border hover-${userType}-bg hover:text-white`}`}
              >
                <span>Small</span>
                <span className="text-[10px] opacity-75 font-normal leading-tight">
                  {dimensions.small?.width || 800}×{dimensions.small?.height || 533}
                  <br />
                  {getCropModeShortLabel(dimensions.small?.crop_mode)}
                </span>
              </Button>
            </div>
          </div>
          )}

          <div className="flex items-center gap-x-2.5 mb-4 px-2">
            <div
              onClick={() => handleSelectAll(!(selectedFiles.length === files.length && files.length > 0))}
              className={`w-4 h-4 flex items-center justify-center rounded-[2px] cursor-pointer bg-white border border-[#666666] transition-all`}
            >
              {selectedFiles.length === files.length && files.length > 0 && (
                <div className={`${userType}-bg w-2.5 h-2.5 rounded-[1px]`} />
              )}
            </div>
            <label htmlFor="selectAll" className="text-[#666666] text-sm font-medium cursor-pointer uppercase tracking-tight">
              Select All ({selectedFiles.length}/{files.length})
            </label>
          </div>

          <div className="flex flex-col gap-y-3 pr-1">
            {files.length === 0 && (
              <div className="bg-white rounded-lg border border-dashed border-[#D4D4D4] p-6 text-center text-sm text-gray-500">
                {isAdmin && downloadScope === 'selected' && apiFiles.length > 0
                  ? 'No agent-selected files yet. Switch to "All Uploaded" above to download all media without watermark.'
                  : 'No files available to download.'}
              </div>
            )}
            {files.map((file) => (
              <div key={file.id} className="flex items-center gap-x-4 p-3 bg-white rounded-lg shadow-sm border border-[#E4E4E4] hover:border-[#BBBBBB] transition-colors">
                <div
                  onClick={() => handleToggleFile(file.id)}
                  className="w-5 h-5 flex items-center justify-center rounded-[4px] cursor-pointer bg-white border border-[#BBBBBB] shrink-0"
                >
                  {selectedFiles.includes(file.id) && (
                    <div className={`${userType}-bg w-3 h-3 rounded-[2px]`} />
                  )}
                </div>

                {(() => {
                  const isPdf = file.type === 'pdf' ||
                    file.name.toLowerCase().endsWith('.pdf') ||
                    isPdfUrl(file.url) ||
                    isPdfUrl(file.thumbnail_url);

                  const rasterThumb = (() => {
                    if (file.thumbnail_url && !isPdfUrl(file.thumbnail_url)) return file.thumbnail_url;
                    if (file.variant_urls?.thumb && !isPdfUrl(file.variant_urls.thumb)) return file.variant_urls.thumb;
                    if (file.url && !isPdfUrl(file.url)) return file.url;
                    return null;
                  })();

                  const pdfDocUrl = isPdf ? (file.url || `${process.env.NEXT_PUBLIC_FILES_API_URL}/${apiFiles.find(af => af.uuid === file.uuid)?.file_path}`) : null;

                  return (
                    <div className="relative w-[140px] h-[85px] shrink-0 bg-black flex items-center justify-center rounded-md overflow-hidden">
                      {file.is_processing ? (
                        <div className="w-full h-full flex flex-col gap-2 items-center justify-center bg-gray-200">
                          <p className="text-gray-500 font-medium text-xs">Processing...</p>
                        </div>
                      ) : isPdf ? (
                        rasterThumb ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={rasterThumb}
                            alt={file.name}
                            className="w-full h-full object-contain"
                          />
                        ) : pdfDocUrl ? (
                          <div className="relative h-full aspect-[8.5/11] max-w-full bg-white flex items-center justify-center overflow-hidden">
                            <iframe
                              src={`${pdfDocUrl}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                              className="w-full h-full pointer-events-none border-0 bg-white"
                              tabIndex={-1}
                              scrolling="no"
                              title={file.name}
                            />
                            <div className="absolute inset-0 bg-transparent" />
                          </div>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400 font-bold uppercase text-xs">
                            PDF
                          </div>
                        )
                      ) : isVideoEntry(file) ? (
                        <DownloadVideoThumb
                          thumbUrl={
                            (file.thumbnail_url && !isVideoUrl(file.thumbnail_url) && !isPdfUrl(file.thumbnail_url))
                              ? file.thumbnail_url
                              : (file.variant_urls?.thumb && !isVideoUrl(file.variant_urls.thumb) && !isPdfUrl(file.variant_urls.thumb))
                                ? file.variant_urls.thumb
                                : null
                          }
                          videoUrl={
                            file.isLocal
                              ? file.url
                              : (file.url || `${process.env.NEXT_PUBLIC_FILES_API_URL}/${apiFiles.find(af => af.uuid === file.uuid)?.file_path}`)
                          }
                          alt={file.name}
                        />
                      ) : (file.type === 'photo' || Boolean(rasterThumb)) ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={file.isLocal ? file.url : (rasterThumb || file.url || `${process.env.NEXT_PUBLIC_FILES_API_URL}/${apiFiles.find(af => af.uuid === file.uuid)?.file_path}`)}
                          alt={file.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400 font-bold uppercase text-xs">
                          {file.name.split('.').pop() || 'FILE'}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="flex flex-col gap-y-2 flex-grow min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-[#424242] text-[15px] font-semibold truncate leading-tight">{file.name}</p>
                    {isAdmin && downloadScope === 'all' && !file.isLocal && !file.is_agent_approved && !file.is_complimentary && (
                      <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                        Unselected
                      </span>
                    )}
                  </div>

                  {!file.isLocal ? (
                    isVideoEntry(file) ? (
                      <p className="text-[#888888] text-[12px] font-medium">
                        Original Video
                      </p>
                    ) : (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        onClick={() => handleSizeSelect(file.id, 'original')}
                        disabled={!file.isLocal && !file.is_paid && userType === 'agent'}
                        className={`px-3 ${sizeButtonClasses(file.id, 'original')} ${!file.isLocal && !file.is_paid && userType === 'agent' ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        Original Quality
                      </Button>
                      <Button
                        onClick={() => handleSizeSelect(file.id, 'small')}
                        className={`px-3 ${sizeButtonClasses(file.id, 'small')}`}
                      >
                        Small
                      </Button>
                      <Button
                        onClick={() => handleSizeSelect(file.id, 'large')}
                        disabled={!file.isLocal && !file.is_paid && userType === 'agent'}
                        className={`px-3 ${sizeButtonClasses(file.id, 'large')} ${!file.isLocal && !file.is_paid && userType === 'agent' ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        Large
                      </Button>
                      <Button
                        onClick={() => handleSizeSelect(file.id, 'mls')}
                        disabled={!file.isLocal && !file.is_paid && userType === 'agent'}
                        className={`px-3 ${sizeButtonClasses(file.id, 'mls')} ${!file.isLocal && !file.is_paid && userType === 'agent' ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        MLS
                      </Button>
                    </div>
                    )
                  ) : (
                    <p className="text-[#999999] text-[13px] font-medium italic">Ready to download (Local)</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="flex flex-col md:flex-row md:justify-end gap-3 font-alexandria border-t border-[#E4E4E4] pt-4 mt-2">
          <>
            <Button
              variant="outline"
              onClick={() => {
                onClose();
                setSelectedFiles([]);
                setSelectedSizes({});
              }}
              className={`bg-white rounded-[6px] w-full md:w-[170px] h-[44px] text-[16px] font-semibold border ${userType}-border ${userType}-text hover:!text-white hover-${userType}-bg transition-colors`}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDownloadSelected}
              disabled={selectedFiles.length === 0}
              className={`${userType}-bg rounded-[6px] text-white hover:opacity-80 hover:${userType}-bg w-full md:w-[200px] h-[44px] font-semibold text-[16px] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md`}
            >
              Download {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''} Selected
            </Button>
          </>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DownloadModal;

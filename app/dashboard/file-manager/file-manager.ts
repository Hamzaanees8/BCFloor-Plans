export interface Area {
  type: string;
  footage: number;
  custom_title?: string;
  uuid?: string;
  category?: "Finished" | "Subtotal" | "Other";
}
export interface OrderPayload {
  areas: Area[];
}
export interface FetchErrors {
  status?: boolean;
  message?: string;
  errors?: string[];
}
function payloadToFormData(payload: OrderPayload): FormData {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (value instanceof File) {
      formData.append(key, value);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (key === "areas") {
          Object.entries(item).forEach(([subKey, subVal]) => {
            if (subVal !== undefined && subVal !== null) {
              formData.append(`${key}[${index}][${subKey}]`, String(subVal));
            }
          });
        } else {
          formData.append(`${key}[${index}]`, String(item));
        }
      });
    } else if (typeof value === "object") {
      Object.entries(value).forEach(([subKey, subVal]) => {
        if (subVal !== undefined && subVal !== null) {
          formData.append(`${key}[${subKey}]`, String(subVal));
        }
      });
    } else {
      formData.append(key, String(value));
    }
  });

  return formData;
}
export async function EditOrder(
  orderId: string,
  payload: OrderPayload,
  token: string,
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const formData = payloadToFormData(payload);

  const response = await fetch(`${API_URL}/orders/${orderId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    (error as FetchErrors).errors = data.errors;
    throw error;
  }

  return data;
}

import { toast } from "sonner";
import { DroppedMarker, Files, SelectedFiles } from "./FileManagerContext";
import { Order } from "../orders/page";
import { PRESIGNED_BATCH_SIZE, S3_CONCURRENT_UPLOADS, S3UploadService } from "@/lib/upload/s3-service";

/**
 * Helper function to determine MIME content_type with fallbacks (especially for .mov on Windows where file.type can be empty)
 */
export function getFileContentType(file: File): string {
  if (file.type && file.type.trim() !== "") {
    return file.type;
  }
  const ext = file.name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "mov":
      return "video/quicktime";
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "avi":
      return "video/x-msvideo";
    case "mkv":
      return "video/x-matroska";
    case "m4v":
      return "video/x-m4v";
    case "wmv":
      return "video/x-ms-wmv";
    case "pdf":
      return "application/pdf";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}

export function isVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith("video/")) return true;
  return /\.(mov|mp4|webm|avi|mkv|m4v|wmv)$/i.test(file.name);
}

/**
 * Helper function to determine file type from content_type (MIME type)
 */
function getFileTypeFromContentType(contentType: string, fileName?: string): string {
  if (contentType?.startsWith("video/")) return "video";
  if (contentType === "application/pdf") return "pdf";
  if (fileName) {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (ext && ["mov", "mp4", "webm", "avi", "mkv", "m4v", "wmv"].includes(ext)) return "video";
    if (ext === "pdf") return "pdf";
  }
  return "photo";
}



export async function GetFilesData(token: string, orderUuid: string, includeHidden: boolean = false) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  if (orderUuid === "") {
    toast.error("Order UUID is required to fetch files.");
    return;
  }
  const url = `${API_URL}/tours/order/${orderUuid}${includeHidden ? "?include_hidden=1" : ""}`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message || `Upload failed with status ${response.status}`,
    );
  }

  return response.json();
}

export async function GetProcessingStatus(token: string, orderUuid: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  if (!orderUuid) return null;

  const url = `${API_URL}/tours/order/${orderUuid}/processing-status`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
    },
    cache: "no-store",
  });

  if (!response.ok) return null;
  return response.json();
}

export async function ReprocessWatermarks(token: string, orderUuid: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  if (!orderUuid) return null;

  const url = `${API_URL}/tours/order/${orderUuid}/reprocess-watermarks`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "Failed to trigger watermark reprocessing");
  }
  return response.json();
}

export async function CreateTour(token: string, orderUuid: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const formData = new FormData();
  formData.append("order_id", orderUuid);
  formData.append("slide_show[slide_delay]", "3000");
  formData.append("slide_show[transitions]", "fade-in");
  formData.append("slide_show[background_audio]", "none");
  formData.append("slide_show[auto_play]", "0");
  formData.append("slide_show[video_overlay]", "0");

  const response = await fetch(`${API_URL}/tours`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.message || `Tour creation failed with status ${response.status}`,
    );
  }

  return response.json();
}

export async function HideMediaFiles(token: string, uuids: string[], is_hidden: boolean) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/uploads/hide`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ uuids, is_hidden }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "Failed to hide media files");
  }

  return response.json();
}

export async function ToggleFeatureSheetImage(token: string, image_uuid: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/feature-sheets/images/${image_uuid}/toggle-hide`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "Failed to toggle feature sheet image");
  }

  return response.json();
}

export async function DeleteSnapshot(token: string, uuid: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/tours/snapshots/${uuid}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Failed to delete snapshot with status ${response.status}`);
  }

  return response.json();
}

export async function UploadFilesData(
  token: string,
  orderUuid: string,
  files: SelectedFiles[],
  links: {
    type: string;
    service_id: string;
    link: string;
    expiry_date?: string;
    uuid?: string;
  }[],
  snapshots: DroppedMarker[],
  delay: number,
  transition: string,
  selectedAudioTrack: string,
  onProgress?: (index: number, progress: number, status: 'pending' | 'uploading' | 'confirming' | 'complete' | 'error') => void,
  heroType?: "slideshow" | "single_photo" | "video",
  heroVideoUuid?: string,
  panAdjust?: boolean,
  autoPlay?: boolean,
  realtorBranding?: boolean
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  // Step 1: Create tour FIRST (to get tour UUID)
  const formData = new FormData();
  formData.append("order_id", orderUuid);

  const validLinks = links.filter(
    (linkObj) =>
      typeof linkObj.link === "string" && linkObj.link.trim() !== "",
  );
  validLinks.forEach((linkObj, index) => {
    formData.append(`links[${index}][type]`, linkObj.type);
    formData.append(
      `links[${index}][service_id]`,
      String(linkObj.service_id || ""),
    );
    formData.append(`links[${index}][link]`, linkObj.link);
    if (linkObj.expiry_date)
      formData.append(`links[${index}][expiry_date]`, linkObj.expiry_date);
    if (linkObj.uuid) formData.append(`links[${index}][uuid]`, linkObj.uuid);
  });

  snapshots.forEach((snap, index) => {
    formData.append(`snapshots[${index}][name]`, snap.name || "");
    formData.append(`snapshots[${index}][file_name]`, snap.floorImageUrl || "");
    formData.append(`snapshots[${index}][description]`, snap.description || "");
    formData.append(
      `snapshots[${index}][file]`,
      snap.file || snap.variant_urls?.print || snap.variant_urls?.popup || snap.variant_urls?.thumb || snap.thumbnail_url || snap.url || snap.file_path || "",
    );
    const xAxis = Number(snap.x ?? (snap as any).x_axis ?? 0);
    const yAxis = Number(snap.y ?? (snap as any).y_axis ?? 0);
    formData.append(`snapshots[${index}][x_axis]`, String(xAxis.toFixed(6)));
    formData.append(`snapshots[${index}][y_axis]`, String(yAxis.toFixed(6)));
    if (snap.uuid) {
      formData.append(`snapshots[${index}][uuid]`, snap.uuid);
    }
  });

  formData.append("slide_show[slide_delay]", String(delay));
  formData.append("slide_show[transitions]", transition);
  formData.append("slide_show[background_audio]", selectedAudioTrack || "none");
  if (autoPlay !== undefined) {
    formData.append("slide_show[auto_play]", autoPlay ? "1" : "0");
    formData.append("slide_show[auto_play_configured]", "1");
  }
  formData.append("slide_show[video_overlay]", String(0));
  if (realtorBranding !== undefined) {
    formData.append("slide_show[realtor_branding]", realtorBranding ? "1" : "0");
  }
  if (heroType) {
    formData.append("slide_show[hero_type]", heroType);
  }
  if (heroVideoUuid) {
    formData.append("slide_show[hero_video_uuid]", heroVideoUuid);
  }
  if (panAdjust !== undefined) {
    formData.append("slide_show[pan_adjust]", panAdjust ? "1" : "0");
  }

  const tourResponse = await fetch(`${API_URL}/tours`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  if (!tourResponse.ok) {
    const errorData = await tourResponse.json().catch(() => ({}));
    throw new Error(
      errorData.message ||
      `Tour creation failed with status ${tourResponse.status}`,
    );
  }

  const tourResult = await tourResponse.json();
  const tourUuid = tourResult.data.uuid;

  // Step 2: Upload and confirm files in batches of 5 via UpdateFilesData
  if (files.length === 0) {
    return tourResult;
  }

  return await UpdateFilesData(
    token,
    tourUuid,
    files,
    links,
    snapshots,
    delay,
    transition,
    selectedAudioTrack,
    undefined,
    onProgress,
    heroType,
    heroVideoUuid,
    panAdjust
  );
}

export async function UpdateFilesData(
  token: string,
  tourUuid: string,
  files: SelectedFiles[],
  links: {
    type: string;
    service_id: string;
    link: string;
    expiry_date?: string;
    uuid?: string;
  }[],
  snapshots: DroppedMarker[],
  delay: number,
  transition: string,
  selectedAudioTrack: string,
  existingFiles?: Files[],
  onProgress?: (index: number, progress: number, status: 'pending' | 'uploading' | 'confirming' | 'complete' | 'error') => void,
  heroType?: "slideshow" | "single_photo" | "video",
  heroVideoUuid?: string,
  panAdjust?: boolean,
  autoPlay?: boolean,
  realtorBranding?: boolean
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  // Step 1: Identify and upload NEW files to S3
  const newFiles = files.filter((f) => f.file instanceof File);
  const fileUuids = new Map<File, string>();

  if (newFiles.length > 0) {
    try {
      // Split new files into chunks for presigned URL requests
      for (let i = 0; i < newFiles.length; i += PRESIGNED_BATCH_SIZE) {
        const fileBatch = newFiles.slice(i, i + PRESIGNED_BATCH_SIZE);

        const filesPayload: any[] = [];
        fileBatch.forEach((f) => {
          filesPayload.push({
            filename: f.file.name,
            content_type: getFileContentType(f.file),
            size: f.file.size,
          });
          // thumbnail uploaded separately
        });

        const presignedRequest = {
          entity_type: "tour" as const,
          entity_id: tourUuid,
          files: filesPayload,
        };

        const presignedResponse = await S3UploadService.getPresignedUrls(presignedRequest);
        if (!presignedResponse.success) throw new Error("Failed to get presigned URLs");

        const batchUploads = presignedResponse.data.uploads;

        const uploadTasks: { fileObj: SelectedFiles; upload: any; isThumb: boolean }[] = [];
        let uploadIdx = 0;
        fileBatch.forEach((fileObj) => {
           uploadTasks.push({ fileObj, upload: batchUploads[uploadIdx++], isThumb: false });
           // thumbnail task handled separately
        });

        // Upload all new files in this batch to S3 (concurrency limit)
        for (let j = 0; j < uploadTasks.length; j += S3_CONCURRENT_UPLOADS) {
          const s3Batch = uploadTasks.slice(j, j + S3_CONCURRENT_UPLOADS);

          await Promise.all(
            s3Batch.map(async (task) => {
              const globalIndex = files.indexOf(task.fileObj);
              const upload = task.upload;
              
              if (onProgress && globalIndex !== -1 && !task.isThumb) {
                onProgress(globalIndex, 0, 'uploading');
              }

              try {
                await S3UploadService.uploadToS3(
                  upload.presigned_url,
                  task.isThumb && task.fileObj.thumbnailFile ? task.fileObj.thumbnailFile : task.fileObj.file,
                  upload.content_type,
                  (progress) => {
                    if (onProgress && globalIndex !== -1 && !task.isThumb) {
                      onProgress(globalIndex, progress, 'uploading');
                    }
                  }
                );
                if (!task.isThumb) fileUuids.set(task.fileObj.file, upload.upload_id);

                if (onProgress && globalIndex !== -1 && !task.isThumb) {
                  onProgress(globalIndex, 100, 'confirming');
                }
              } catch (error) {
                if (onProgress && globalIndex !== -1 && !task.isThumb) {
                  onProgress(globalIndex, 0, 'error');
                }
                throw error;
              }
            })
          );
        }

                const confirmUploadsPayload: any[] = [];
        let cIdx = 0;
        fileBatch.forEach((fileObj) => {
            const mainUpload = batchUploads[cIdx++];
            
            confirmUploadsPayload.push({
              upload_id: mainUpload.upload_id,
              s3_key: mainUpload.s3_key,
              original_filename: mainUpload.original_filename,
              content_type: mainUpload.content_type,
              type: getFileTypeFromContentType(mainUpload.content_type, mainUpload.original_filename),
              subtype: fileObj.subtype || (fileObj.isPanorama ? "panorama_360" : null),
              group: fileObj.type,
              service_id: fileObj.service_id,
              is_featured: fileObj.is_featured || false,
              is_show: fileObj.is_show !== false,
              is_admin_approved: fileObj.is_admin_approved !== false,
              is_agent_approved: fileObj.is_agent_approved || false,
              is_complimentary: fileObj.is_complimentary || false,
              image_type: fileObj.isPanorama ? "panorama" : "normal",
              sort_order: fileObj.sort_order !== undefined ? fileObj.sort_order : newFiles.indexOf(fileObj) + 1,
            });
        });

        // Confirm this batch of uploads
        const confirmResponse = await S3UploadService.confirmUpload({
          entity_type: "tour",
          entity_id: tourUuid,
          tour_id: tourUuid,
          uploads: confirmUploadsPayload,
        });

        // Loop over fileBatch to upload thumbnails for any video files that have one
        const createdFiles = confirmResponse.data?.files || [];
        for (const fileObj of fileBatch) {
            if (fileObj.thumbnailFile && isVideoFile(fileObj.file)) {
                const createdFile = createdFiles.find(f => f.filename === fileObj.file.name);
                if (createdFile) {
                    const videoUuid = createdFile.uuid;
                    try {
                        const presignedResponse = await S3UploadService.getPresignedUrls({
                            entity_type: "video-thumbnail",
                            entity_id: videoUuid,
                            files: [{
                                filename: fileObj.thumbnailFile.name,
                                content_type: fileObj.thumbnailFile.type,
                                size: fileObj.thumbnailFile.size,
                            }],
                        });

                        if (presignedResponse.success && presignedResponse.data.uploads.length) {
                            const uploadData = presignedResponse.data.uploads[0];
                            await S3UploadService.uploadToS3(uploadData.presigned_url, fileObj.thumbnailFile, uploadData.content_type);
                            await S3UploadService.confirmUpload({
                                entity_type: "video-thumbnail",
                                entity_id: videoUuid,
                                uploads: [{
                                    upload_id: uploadData.upload_id,
                                    s3_key: uploadData.s3_key,
                                    original_filename: uploadData.original_filename,
                                    content_type: uploadData.content_type,
                                }],
                            });
                            console.log("Successfully uploaded custom thumbnail for video " + videoUuid);
                        }
                    } catch (thumbErr) {
                        console.error("Failed to upload thumbnail for video " + videoUuid + ":", thumbErr);
                    }
                }
            }
        }

        // Mark this batch as complete in UI
        if (onProgress) {
          fileBatch.forEach((fileObj) => {
            const globalIndex = files.indexOf(fileObj);
            if (globalIndex !== -1) {
              onProgress(globalIndex, 100, 'complete');
            }
          });
        }
      }
    } catch (error) {
      console.error("S3 upload in UpdateFilesData failed:", error);
      throw error;
    }
  }

  // Step 2: Prepare metadata update via old endpoint
  const formData = new FormData();
  let hasMetadataChanges = false;

  // Handle existing files (already uploaded, send UUID and file_path)
  existingFiles?.forEach((fileObj, index) => {
    const fileIndex = newFiles.length + index;
    hasMetadataChanges = true;
    formData.append(`files[${fileIndex}][uuid]`, fileObj.uuid);
    formData.append(`files[${fileIndex}][file_path]`, fileObj.file_path);
    formData.append(`files[${fileIndex}][name]`, fileObj.name || "");
    formData.append(`files[${fileIndex}][type]`, fileObj.type || "photo");
    if (fileObj.subtype !== undefined && fileObj.subtype !== null) {
      formData.append(`files[${fileIndex}][subtype]`, fileObj.subtype);
    } else if (fileObj.isPanorama) {
      formData.append(`files[${fileIndex}][subtype]`, "panorama_360");
    } else {
      formData.append(`files[${fileIndex}][subtype]`, "");
    }
    formData.append(`files[${fileIndex}][group]`, fileObj.group || "");
    formData.append(
      `files[${fileIndex}][service_id]`,
      String(fileObj.service?.uuid || fileObj.service_id || ""),
    );
    formData.append(
      `files[${fileIndex}][is_featured]`,
      String(fileObj.is_featured ? 1 : 0),
    );
    formData.append(
      `files[${fileIndex}][is_admin_approved]`,
      String(fileObj.is_admin_approved === false ? 0 : 1),
    );
    formData.append(
      `files[${fileIndex}][is_agent_approved]`,
      String(fileObj.is_agent_approved === true ? 1 : 0),
    );
    formData.append(
      `files[${fileIndex}][is_complimentary]`,
      String(fileObj.is_complimentary === true ? 1 : 0),
    );
    formData.append(
      `files[${fileIndex}][is_show]`,
      String(fileObj.is_show === false ? 0 : 1),
    );
    formData.append(
      `files[${fileIndex}][image_type]`,
      fileObj.isPanorama ? "panorama" : "normal"
    );
    formData.append(
      `files[${fileIndex}][sort_order]`,
      String(fileObj.sort_order !== undefined ? fileObj.sort_order : index + 1),
    );
  });

  const validLinks = links.filter(
    (linkObj) =>
      typeof linkObj.link === "string" && linkObj.link.trim() !== "",
  );
  validLinks.forEach((linkObj, index) => {
    hasMetadataChanges = true;
    formData.append(`links[${index}][type]`, linkObj.type);
    formData.append(
      `links[${index}][service_id]`,
      String(linkObj.service_id || ""),
    );
    formData.append(`links[${index}][link]`, linkObj.link);
    if (linkObj.expiry_date)
      formData.append(`links[${index}][expiry_date]`, linkObj.expiry_date);
    if (linkObj.uuid) formData.append(`links[${index}][uuid]`, linkObj.uuid);
  });

  snapshots.forEach((snap, index) => {
    hasMetadataChanges = true;
    formData.append(`snapshots[${index}][name]`, snap.name || "");
    formData.append(`snapshots[${index}][description]`, snap.description || "");
    formData.append(`snapshots[${index}][file_name]`, snap.floorImageUrl || "");
    formData.append(
      `snapshots[${index}][file]`,
      snap.file || snap.variant_urls?.print || snap.variant_urls?.popup || snap.variant_urls?.thumb || snap.thumbnail_url || snap.url || snap.file_path || "",
    );
    const xAxis = Number(snap.x ?? (snap as any).x_axis ?? 0);
    const yAxis = Number(snap.y ?? (snap as any).y_axis ?? 0);
    formData.append(`snapshots[${index}][x_axis]`, String(xAxis.toFixed(6)));
    formData.append(`snapshots[${index}][y_axis]`, String(yAxis.toFixed(6)));
    if (snap.uuid) {
      formData.append(`snapshots[${index}][uuid]`, snap.uuid);
    }
  });

  if (
    delay !== 3000 ||
    transition !== "none" ||
    selectedAudioTrack !== "none" ||
    heroType !== undefined ||
    heroVideoUuid !== undefined ||
    panAdjust !== undefined
  ) {
    hasMetadataChanges = true;
  }
  if (autoPlay !== undefined || realtorBranding !== undefined) {
    hasMetadataChanges = true;
  }

  if (!hasMetadataChanges) {
    // If we only uploaded files and didn't change metadata, return success with confirm result if available?
    // Actually the confirmResult isn't easily accessible here due to scope block above.
    // But returning simple success is enough for logic to proceed.
    return { success: true, message: "Only new files uploaded and confirmed." };
  }

  formData.append("slide_show[slide_delay]", String(delay));
  formData.append("slide_show[transitions]", transition);
  formData.append("slide_show[background_audio]", selectedAudioTrack || "none");
  if (autoPlay !== undefined) {
    formData.append("slide_show[auto_play]", autoPlay ? "1" : "0");
    formData.append("slide_show[auto_play_configured]", "1");
  }
  formData.append("slide_show[video_overlay]", String(0));
  if (realtorBranding !== undefined) {
    formData.append("slide_show[realtor_branding]", realtorBranding ? "1" : "0");
  }
  if (heroType) {
    formData.append("slide_show[hero_type]", heroType);
  }
  if (heroVideoUuid) {
    formData.append("slide_show[hero_video_uuid]", heroVideoUuid);
  }
  if (panAdjust !== undefined) {
    formData.append("slide_show[pan_adjust]", panAdjust ? "1" : "0");
  }
  formData.append("_method", "PUT");

  const response = await fetch(`${API_URL}/tours/${tourUuid}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      // Keep the error object structure if possible, or stringify it so it can be parsed later
      error.message ? JSON.stringify(error) : `Update failed with status ${response.status}`,
    );
  }

  return response.json();
}

export async function UpdatePhotosData(
  token: string,
  tourUuid: string,
  files?: SelectedFiles[],
  onProgress?: (index: number, progress: number, status: 'pending' | 'uploading' | 'confirming' | 'complete' | 'error') => void
) {
  // Step 1: Upload new files to S3 in batches
  const newFiles = files?.filter(f => f.file instanceof File) || [];
  const fileUuids = new Map<File, string>();

  if (newFiles.length > 0) {
    try {
      // Split new files into chunks for presigned URL requests
      for (let i = 0; i < newFiles.length; i += PRESIGNED_BATCH_SIZE) {
        const fileBatch = newFiles.slice(i, i + PRESIGNED_BATCH_SIZE);

        const presignedRequest = {
          entity_type: "tour" as const,
          entity_id: tourUuid,
          files: fileBatch.map((f) => ({
            filename: f.file.name,
            content_type: getFileContentType(f.file),
            size: f.file.size,
          })),
        };

        const presignedResponse = await S3UploadService.getPresignedUrls(presignedRequest);
        if (!presignedResponse.success) throw new Error("Failed to get presigned URLs");

        const batchUploads = presignedResponse.data.uploads;

        // Upload files in this batch to S3 (concurrency limit)
        for (let j = 0; j < fileBatch.length; j += S3_CONCURRENT_UPLOADS) {
          const s3Batch = fileBatch.slice(j, j + S3_CONCURRENT_UPLOADS);
          const s3BatchUploads = batchUploads.slice(j, j + S3_CONCURRENT_UPLOADS);

          await Promise.all(s3Batch.map(async (fileObj, s3Index) => {
            const globalIndex = files ? files.indexOf(fileObj) : -1;
            const upload = s3BatchUploads[s3Index];

            if (onProgress && globalIndex !== -1) {
              onProgress(globalIndex, 0, 'uploading');
            }

            try {
              await S3UploadService.uploadToS3(
                upload.presigned_url,
                fileObj.file,
                upload.content_type,
                (progress) => {
                  if (onProgress && globalIndex !== -1) {
                    onProgress(globalIndex, progress, 'uploading');
                  }
                }
              );
              fileUuids.set(fileObj.file, upload.upload_id);

              if (onProgress && globalIndex !== -1) {
                onProgress(globalIndex, 100, 'confirming');
              }
            } catch (error) {
              if (onProgress && globalIndex !== -1) {
                onProgress(globalIndex, 0, 'error');
              }
              throw error;
            }
          }));
        }

        // Confirm this batch of uploads
        await S3UploadService.confirmUpload({
          entity_type: "tour",
          entity_id: tourUuid,
          tour_id: tourUuid,
          uploads: fileBatch.map((fileObj, batchIdx) => {
            const upload = batchUploads[batchIdx];
            return {
              upload_id: upload.upload_id,
              s3_key: upload.s3_key,
              original_filename: upload.original_filename,
              content_type: upload.content_type,
              type: getFileTypeFromContentType(upload.content_type, upload.original_filename),
              group: fileObj.type,
              service_id: fileObj.service_id,
              is_featured: fileObj.is_featured || false,
              is_show: fileObj.is_show !== false,
              is_admin_approved: fileObj.is_admin_approved !== false,
              is_agent_approved: fileObj.is_agent_approved || false,
              sort_order: fileObj.sort_order !== undefined ? fileObj.sort_order : i + batchIdx + 1,
            };
          }),
        });

        // Mark this batch as complete in UI
        if (onProgress && files) {
          fileBatch.forEach((fileObj) => {
            const globalIndex = files.indexOf(fileObj);
            if (globalIndex !== -1) {
              onProgress(globalIndex, 100, 'complete');
            }
          });
        }
      }
      return { success: true, message: "Photos updated successfully" };
    } catch (error) {
      console.error("S3 upload in UpdatePhotosData failed:", error);
      throw error;
    }
  }

  return { success: true, message: "No new files to upload" };
}
export async function UpdateFloorPhotosData(
  token: string,
  tourUuid: string,
  files?: SelectedFiles[],
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const formData = new FormData();

  // formData.append("order_id", orderUuid);

  files?.forEach((fileObj, index) => {
    const file = fileObj.file;
    const fileType = file.type;

    let type = "photo";
    if (fileType.startsWith("video/")) type = "video";
    else if (fileType === "application/pdf") type = "pdf";
    formData.append(`files[${index}][type]`, type);
    formData.append(`files[${index}][name]`, file.name || "");
    formData.append(`files[${index}][file]`, file);
    formData.append(`files[${index}][group]`, fileObj.type || "");
    formData.append(
      `files[${index}][service_id]`,
      String(fileObj.service_id || ""),
    );
    formData.append(
      `files[${index}][is_featured]`,
      String(fileObj.is_featured ? 1 : 0),
    );
    formData.append(
      `files[${index}][is_admin_approved]`,
      String(fileObj.is_admin_approved === false ? 0 : 1),
    );
    formData.append(
      `files[${index}][is_agent_approved]`,
      String(fileObj.is_agent_approved === true ? 1 : 0),
    );
    formData.append(
      `files[${index}][is_show]`,
      String(fileObj.is_show === false ? 0 : 1),
    );
    formData.append(
      `files[${index}][sort_order]`,
      String(fileObj.sort_order !== undefined ? fileObj.sort_order : index + 1),
    );
  });

  formData.append("_method", "PUT");

  const response = await fetch(`${API_URL}/tours/${tourUuid}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message || `Upload failed with status ${response.status}`,
    );
  }

  return response.json();
}

// paymentService.js
export async function createPayment(
  order: Order,
  token: string,
  url: string,
  options?: {
    serviceId?: string | string[];
    paymentType?: "full" | "service";
    serviceName?: string;
    amount?: string | number;
    existingInvoiceUuid?: string;
  },
) {
  try {
    const API_URL = process.env.NEXT_PUBLIC_API_URL;

    // Step 1: Use existing invoice UUID if provided, otherwise create a new invoice
    let invoiceUuid = options?.existingInvoiceUuid;

    if (!invoiceUuid) {
      const invoicePayload: {
        order_uuid: string;
        service_uuids?: string[];
      } = {
        order_uuid: order.uuid,
      };

      if (options?.paymentType === "service" && options?.serviceId) {
        invoicePayload.service_uuids = Array.isArray(options.serviceId)
          ? options.serviceId
          : [options.serviceId];
      }

      const invoiceResponse = await fetch(`${API_URL}/invoices`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(invoicePayload),
      });

      if (!invoiceResponse.ok) {
        const errorData = await invoiceResponse.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to create invoice");
      }

      const invoiceData = await invoiceResponse.json();
      invoiceUuid = invoiceData.data?.uuid || invoiceData.uuid;
    }

    // Step 2: Create Payment Session using the Invoice UUID
    const body = {
      agent_uuid: order.agent.uuid,
      url,
      amount: options?.amount || order.amount,
      currency: "USD",
      order_id: order.id,
      invoice_uuid: invoiceUuid,
      description: options?.paymentType === "full"
        ? `Full payment for Order #${order.id}`
        : `Payment for ${options?.serviceName || "selected service"}`,
      service_id: options?.serviceId && !Array.isArray(options.serviceId) ? options.serviceId : null,
      payment_type: options?.paymentType || "full",
    };

    const response = await fetch(`${API_URL}/agent/pay/create-session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "Cache-Control": "no-cache",
      },
      body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (
        data?.code === "PENDING_CANCELLATION_FEE" &&
        Array.isArray(data?.pending_fee_invoices) &&
        data.pending_fee_invoices.length > 0 &&
        typeof window !== "undefined"
      ) {
        window.dispatchEvent(
          new CustomEvent("bcfloor:pending-cancellation-fee", {
            detail: {
              pendingFees: data.pending_fee_invoices,
              message: data.message,
              agentUuid: order?.agent?.uuid || null,
            },
          }),
        );
        return;
      }
      throw new Error(data?.message || `HTTP ${response.status} - ${response.statusText}`);
    }

    if (data.success && data.url) {
      const currentHost = typeof window !== "undefined" ? window.location.host : "";
      const isSelfUrl = currentHost && (data.url.includes(currentHost) || data.url === "/" || data.url === window.location.href);

      if (!isSelfUrl && (data.url.startsWith("http://") || data.url.startsWith("https://"))) {
        window.open(data.url, "_blank");
      } else {
        console.warn("Payment session URL returned application origin instead of external checkout gateway:", data.url);
      }
    } else {
      throw new Error(data.message || "Failed to create payment session");
    }
  } catch (error) {
    console.error("Payment Error:", error);
    toast.error(error instanceof Error ? error.message : "Something went wrong while creating payment. Please try again.");
    throw error;
  }
}

export async function DownloadFile(
  token: string,
  fileUuid: string,
  size?: "small" | "large" | "mls" | "original",
) {
  let url = `${process.env.NEXT_PUBLIC_API_URL}/tours/files/${fileUuid}/download`;
  if (size && size !== "original") {
    url += `?size=${size}`;
  }

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message || `Download failed with status ${response.status}`,
    );
  }

  return response;
}

// ─── Bulk Download (job-based) ────────────────────────────────────────────────

export interface BulkDownloadFileEntry {
  uuid: string;
  size?: "small" | "large" | "mls" | "original";
}

/**
 * Initiates an asynchronous bulk-download job on the server.
 * Returns the job UUID that can be polled via PollDownloadJob.
 *
 * POST /tours/files/bulk-download
 */
export async function BulkDownloadFiles(
  token: string,
  files: BulkDownloadFileEntry[],
): Promise<{ success: boolean; job_uuid: string; message: string }> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/tours/files/bulk-download`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({ files }),
    },
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(
      err.message || `Bulk download request failed: ${response.status}`,
    );
  }

  return response.json();
}

export type DownloadJobStatus = "pending" | "processing" | "completed" | "failed";

export interface DownloadJobResult {
  success: boolean;
  data: {
    uuid?: string;
    status: DownloadJobStatus;
    percent?: number;       // 0–100 if provided by the backend
    processed_count?: number;
    file_count?: number;
    download_url?: string;   // present when status === 'completed'
    direct_download_links?: { name?: string; download_url?: string }[];
    message?: string;
  };
}

/**
 * Polls the status of a bulk-download job.
 * Call repeatedly (e.g. every 2 s) until job_status is 'complete' or 'failed'.
 *
 * GET /media/download-job/{uuid}
 */
export async function PollDownloadJob(
  token: string,
  jobUuid: string,
): Promise<DownloadJobResult> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/media/download-job/${jobUuid}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Accept": "application/json"
      },
    },
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Poll failed: ${response.status}`);
  }

  return response.json();
}

export async function PublishTour(
  token: string,
  tourUuid: string,
  isPublish: boolean,
) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/tours/publish/${tourUuid}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ is_publish: isPublish }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message || `Publish failed with status ${response.status}`,
    );
  }

  return response.json();
}
export async function ServiceCompletion(
  token: string,
  serviceUUid: string,
  seviceStatus: boolean,
  OrderUuid: string,
  skipEmail: boolean = true,
) {
  const params = new URLSearchParams();
  params.append("order_uuid", OrderUuid);
  params.append("orderservice_uuid", serviceUUid);
  params.append("is_completed", `${seviceStatus ? 1 : 0}`);
  if (skipEmail) {
    params.append("skip_email", "1");
  }

  const API_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${API_URL}/orders/completion-status/update`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message || `Upload failed with status ${response.status}`,
    );
  }

  return response;
}

// ==================== S3 UPLOAD FUNCTIONS ====================
// New S3-based upload functions using presigned URLs


/**
 * Upload photos directly to S3 using presigned URLs
 * This replaces UpdatePhotosData for better performance with large files
 */
export async function UploadPhotosToS3(
  token: string,
  tourUuid: string,
  files: SelectedFiles[],
  onProgress?: (uploadId: string, progress: number) => void,
) {
  try {
    // Split files into chunks for presigned URL requests
    for (let i = 0; i < files.length; i += PRESIGNED_BATCH_SIZE) {
      const fileBatch = files.slice(i, i + PRESIGNED_BATCH_SIZE);

      const presignedRequest = {
        entity_type: "tour" as const,
        entity_id: tourUuid,
        files: fileBatch.map((f) => ({
          filename: f.file.name,
          content_type: getFileContentType(f.file),
          size: f.file.size,
        })),
      };

      const presignedResponse = await S3UploadService.getPresignedUrls(presignedRequest);
      if (!presignedResponse.success || !presignedResponse.data.uploads) {
        throw new Error("Failed to get presigned URLs");
      }

      const batchUploads = presignedResponse.data.uploads;

      // Upload files in this batch to S3 (concurrency limit)
      const uploadedBatchFiles = [];
      for (let j = 0; j < fileBatch.length; j += S3_CONCURRENT_UPLOADS) {
        const s3Batch = fileBatch.slice(j, j + S3_CONCURRENT_UPLOADS);
        const s3BatchUploads = batchUploads.slice(j, j + S3_CONCURRENT_UPLOADS);

        const batchResults = await Promise.all(
          s3Batch.map(async (fileObj, s3Index) => {
            const upload = s3BatchUploads[s3Index];
            await S3UploadService.uploadToS3(
              upload.presigned_url,
              fileObj.file,
              upload.content_type,
              (progress) => {
                if (onProgress) {
                  onProgress(upload.upload_id, progress);
                }
              },
            );

            return {
              upload_id: upload.upload_id,
              s3_key: upload.s3_key,
              original_filename: upload.original_filename,
              content_type: upload.content_type,
              group: fileObj.type,
              service_id: fileObj.service_id,
              fileObj: fileObj // Temporary for confirmation mapping
            };
          })
        );
        uploadedBatchFiles.push(...batchResults);
      }

      // Confirm this batch of uploads
      const confirmResponse = await S3UploadService.confirmUpload({
        entity_type: "tour",
        entity_id: tourUuid,
        uploads: uploadedBatchFiles.map((file, batchIdx) => ({
          upload_id: file.upload_id,
          s3_key: file.s3_key,
          original_filename: file.original_filename,
          content_type: file.content_type,
          group: file.group,
          type: getFileTypeFromContentType(file.content_type, file.original_filename),
          service_id: file.service_id,
          is_featured: file.fileObj.is_featured || false,
          is_show: file.fileObj.is_show !== false,
          is_admin_approved: file.fileObj.is_admin_approved !== false,
          is_agent_approved: file.fileObj.is_agent_approved || false,
          sort_order: file.fileObj.sort_order !== undefined ? file.fileObj.sort_order : i + batchIdx,
        })),
      });

      if (!confirmResponse.success) {
        throw new Error("Failed to confirm batch uploads");
      }
    }

    return { success: true };
  } catch (error) {
    console.error("S3 upload error:", error);
    throw error;
  }
}

/**
 * Upload complete tour data to S3 (photos, videos, links, snapshots)
 * This replaces UploadFilesData for better performance
 */
export async function UploadTourToS3(
  token: string,
  orderUuid: string,
  files: SelectedFiles[],
  links: {
    type: string;
    service_id: string;
    link: string;
    expiry_date?: string;
    uuid?: string;
  }[],
  snapshots: DroppedMarker[],
  delay: number,
  transition: string,
  selectedAudioTrack: string,
  onProgress?: (uploadId: string, progress: number) => void,
) {
  try {
    // Step 1: Upload files to S3 if there are any
    if (files.length > 0) {
      // Split files into chunks for presigned URL requests
      for (let i = 0; i < files.length; i += PRESIGNED_BATCH_SIZE) {
        const fileBatch = files.slice(i, i + PRESIGNED_BATCH_SIZE);

        const presignedRequest = {
          entity_type: "order" as const,
          entity_id: orderUuid,
          files: fileBatch.map((f) => ({
            filename: f.file.name,
            content_type: getFileContentType(f.file),
            size: f.file.size,
          })),
        };

        const presignedResponse = await S3UploadService.getPresignedUrls(presignedRequest);
        if (!presignedResponse.success || !presignedResponse.data.uploads) {
          throw new Error("Failed to get presigned URLs");
        }

        const batchUploads = presignedResponse.data.uploads;

        // Upload files in this batch to S3 (concurrency limit)
        const uploadedBatchFiles = [];
        for (let j = 0; j < fileBatch.length; j += S3_CONCURRENT_UPLOADS) {
          const s3Batch = fileBatch.slice(j, j + S3_CONCURRENT_UPLOADS);
          const s3BatchUploads = batchUploads.slice(j, j + S3_CONCURRENT_UPLOADS);

          const batchResults = await Promise.all(
            s3Batch.map(async (fileObj, s3Index) => {
              const upload = s3BatchUploads[s3Index];
              await S3UploadService.uploadToS3(
                upload.presigned_url,
                fileObj.file,
                upload.content_type,
                (progress) => {
                  if (onProgress) {
                    onProgress(upload.upload_id, progress);
                  }
                },
              );

              return {
                upload_id: upload.upload_id,
                s3_key: upload.s3_key,
                original_filename: upload.original_filename,
                content_type: upload.content_type,
                group: fileObj.type,
                service_id: fileObj.service_id,
                fileObj: fileObj // Temporary for confirmation mapping
              };
            })
          );
          uploadedBatchFiles.push(...batchResults);
        }

        // Confirm this batch of uploads
        const confirmResponse = await S3UploadService.confirmUpload({
          entity_type: "order",
          entity_id: orderUuid,
          uploads: uploadedBatchFiles.map((file, batchIdx) => ({
            upload_id: file.upload_id,
            s3_key: file.s3_key,
            original_filename: file.original_filename,
            content_type: file.content_type,
            group: file.group,
            type: getFileTypeFromContentType(file.content_type, file.original_filename),
            service_id: file.service_id,
            is_featured: file.fileObj.is_featured || false,
            is_show: file.fileObj.is_show !== false,
            is_admin_approved: file.fileObj.is_admin_approved !== false,
            is_agent_approved: file.fileObj.is_agent_approved || false,
            sort_order: file.fileObj.sort_order !== undefined ? file.fileObj.sort_order : i + batchIdx,
          })),
        });

        if (!confirmResponse.success) {
          throw new Error("Failed to confirm batch uploads");
        }
      }
    }

    // Step 3: Send additional metadata (links, snapshots, slideshow settings)
    // This still uses the traditional API since it's not file data
    const API_URL = process.env.NEXT_PUBLIC_API_URL;
    const metadataPayload = {
      order_id: orderUuid,
      links: links.map((link) => ({
        type: link.type,
        service_id: link.service_id,
        link: link.link,
        expiry_date: link.expiry_date,
        uuid: link.uuid,
      })),
      snapshots: snapshots.map((snap) => ({
        name: snap.name,
        file_name: snap.floorImageUrl,
        description: snap.description,
        x_axis: snap.x,
        y_axis: snap.y,
      })),
      slide_show: {
        slide_delay: delay,
        transitions: transition,
        background_audio: selectedAudioTrack || "none",
        auto_play: 0,
        video_overlay: 0,
      },
    };

    const metadataResponse = await fetch(`${API_URL}/tours/metadata`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(metadataPayload),
    });

    if (!metadataResponse.ok) {
      const error = await metadataResponse.json().catch(() => ({}));
      throw new Error(error.message || "Failed to save tour metadata");
    }

    return await metadataResponse.json();
  } catch (error) {
    console.error("S3 tour upload error:", error);
    throw error;
  }
}

import { api } from "@/lib/api";
import {
  FeatureSheetPayload,
  FeatureSheetResponse,
  FeatureSheetState,
  FeatureSheetImage,
  FeatureSheetContent,
  ImagePosition,
  TextStyle,
  StyledTextField,
  HighlightItem,
  StyledKeyHighlights,
  StyledHighlights,
  UploadedBy,
  PrintRequestData,
} from "./types/featureSheetTypes";

export const PROCESSING_PLACEHOLDER = `data:image/svg+xml;base64,${btoa(`
<svg width="800" height="600" viewBox="0 0 800 600" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="800" height="600" fill="#E5E7EB"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" fill="#6B7280">Processing...</text>
</svg>
`)}`;

export class FeatureSheetService {
  private apiBaseUrl: string;
  private storageBaseUrl: string;
  /** In-memory cache of uploaded blob URL -> confirmed image UUID to prevent re-uploading on repeated saves */
  private uploadedBlobMap: Map<string, string> = new Map();

  constructor(apiBaseUrl: string = "/api") {
    this.apiBaseUrl = apiBaseUrl;
    // Use FILES_API_URL for storage, fallback to API_URL if not set
    this.storageBaseUrl =
      process.env.NEXT_PUBLIC_FILES_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "";
  }

  /**
   * Build full storage URL from relative path
   * Handles both relative paths (feature-sheets/xxx/xxx.jpeg) and full URLs
   */
  public buildStorageUrl(path: string | null | undefined): string | null {
    if (!path) return null;

    // Already a full URL (http/https or blob URL)
    if (
      path.startsWith("http://") ||
      path.startsWith("https://") ||
      path.startsWith("blob:") ||
      path.startsWith("data:")
    ) {
      return path;
    }

    // Remove leading slash if present
    const cleanPath = path.startsWith("/") ? path.slice(1) : path;

    // Build full URL: storageBaseUrl/path
    // The storageBaseUrl already includes /storage if needed
    const baseUrl = this.storageBaseUrl.endsWith("/")
      ? this.storageBaseUrl.slice(0, -1)
      : this.storageBaseUrl;
    return `${baseUrl}/${cleanPath}`;
  }

  /**
   * Convert a File or Blob to base64 string
   */
  private async fileToBase64(file: File | Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * Convert blob URL to base64
   */
  private async blobUrlToBase64(blobUrl: string): Promise<string> {
    const response = await fetch(blobUrl);
    const blob = await response.blob();
    return this.fileToBase64(blob);
  }

  /**
   * Build a styled text field object
   */
  private buildStyledTextField(
    value: string,
    fontSize: string,
    fontWeight: string | number,
    color?: string,
    textAlign?: "left" | "center" | "right" | "justify",
    fontFamily: string = "Alexandria",
  ): StyledTextField {
    return {
      value,
      style: {
        fontSize,
        fontWeight,
        color,
        textAlign,
        fontFamily,
      },
    };
  }

  /**
   * Build feature sheet payload from component state
   */
  // Helper to resolve a text field that may be a plain string or a { value, style } object
  private resolveTextField(
    field: string | { value: string; style: TextStyle } | undefined,
    defaultStyle: Partial<TextStyle>,
  ): StyledTextField | undefined {
    if (!field) return undefined;
    if (typeof field === "string") {
      return { value: field, style: { fontSize: "16px", fontWeight: "400", ...defaultStyle } };
    }
    return { value: field.value, style: { ...defaultStyle, ...field.style } };
  }

  async buildPayload(params: {
    // Metadata (now at root level)
    orderUuid: string;
    templateKey: string;
    uploadedBy?: "admin" | "agent" | "vendor";
    type?: "template" | "custom";

    // Theme
    primaryColor: string;
    backgroundColor?: string;
    borderColor?: string;

    // Content - Text Fields (accept plain string OR { value, style } object)
    offeredAtPrice?: string | { value: string; style: TextStyle };
    realtorTitle?: string | { value: string; style: TextStyle };
    realtorName?: string | { value: string; style: TextStyle };
    companyName?: string | { value: string; style: TextStyle };
    propertyNotesTitle?: string | { value: string; style: TextStyle };
    propertyNotesDescription?: string | { value: string; style: TextStyle };
    expandedDetail1Title?: string | { value: string; style: TextStyle };
    expandedDetail1Description?: string | { value: string; style: TextStyle };
    expandedDetail2Title?: string | { value: string; style: TextStyle };
    expandedDetail2Description?: string | { value: string; style: TextStyle };
    keyHighlightLabel?: string | { value: string; style: TextStyle };
    keyHighlights?: string[];
    highlights?: HighlightItem[];
    contactLabel?: string | { value: string; style: TextStyle };
    contactInfo?: string | { value: string; style: TextStyle };
    ctaText?: string | { value: string; style: TextStyle };
    emailLink?: string | { value: string; style: TextStyle };
    linkedinLink?: string | { value: string; style: TextStyle };
    phoneNumber?: string | { value: string; style: TextStyle };
    expandedDetail3Title?: string | { value: string; style: TextStyle };
    expandedDetail3Description?: string | { value: string; style: TextStyle };
    expandedDetail4Title?: string | { value: string; style: TextStyle };
    expandedDetail4Description?: string | { value: string; style: TextStyle };
    otherDetails?: Record<string, unknown>;

    // Images - State objects
    images: { [key: string]: string | null };
    imageScales: { [key: string]: number };
    imagePositions: { [key: string]: ImagePosition };
    imageRotations?: { [key: string]: number };

    // Logo and realtor image files
    logoFile?: File | string | null;
    realtorImageFile?: File | string | null;
    fieldStyles?: Record<string, any>;
    fieldPositions?: Record<string, { x: number; y: number }>;
    deletedImageSlots?: string[];
    deletedImageUuids?: string[];
  }): Promise<FeatureSheetPayload> {
    // Use a local guaranteed-typed content object to avoid TS errors on payload.content?
    const content: FeatureSheetContent = {};
    const payload: FeatureSheetPayload = {
      order_uuid: params.orderUuid,
      type: params.type || "template",
      uploaded_by: params.uploadedBy || "admin",
      template_key: params.templateKey,
      theme: {
        primaryColor: params.primaryColor,
        backgroundColor: params.backgroundColor,
        borderColor: params.borderColor,
      },
      content,
      images: [],
      fieldStyles: params.fieldStyles,
      fieldPositions: params.fieldPositions,
    };

    // Ensure fieldStyles and fieldPositions are preserved in content so they survive DB round-trip
    if (params.fieldStyles) {
      (content as Record<string, unknown>).fieldStyles = params.fieldStyles;
    }
    if (params.fieldPositions) {
      (content as Record<string, unknown>).fieldPositions = params.fieldPositions;
    }

    // Build content section — resolveTextField uses provided style when available,
    // falling back to the hardcoded template default only when no style was passed.
    const resolved = (
      field: string | { value: string; style: TextStyle } | undefined,
      defaults: Partial<TextStyle>,
    ): StyledTextField | undefined => this.resolveTextField(field, defaults);

    const isListingFlyer = [
      "BCFPStandard13",
      "BCFPStandard15",
      "BCFPStandard16",
      "BCFPStandard17",
      "BCFPStandard18",
      "BCFPStandard19",
      "BCFPStandard20",
      "BCFPStandard21",
      "BCFPStandard22",
    ].includes(params.templateKey || "");
    if (params.offeredAtPrice) {
      content.offeredAtPrice = resolved(params.offeredAtPrice, { fontSize: "36px", fontWeight: "600", color: "#FFFFFF", textAlign: "center" });
    }
    if (params.realtorTitle) {
      content.realtorTitle = resolved(params.realtorTitle, { fontSize: "16px", fontWeight: "400", color: "#F2F2F2" });
    }
    if (params.realtorName) {
      content.realtorName = resolved(
        params.realtorName,
        isListingFlyer
          ? { fontSize: "14px", fontWeight: "400", color: "#FFFFFF" }
          : { fontSize: "20px", fontWeight: "600", color: "#FFFFFF" },
      );
    }
    if (params.companyName) {
      content.companyName = resolved(
        params.companyName,
        isListingFlyer
          ? { fontSize: "10px", fontWeight: "300", color: "#FFFFFF" }
          : { fontSize: "20px", fontWeight: "600", color: "#FFFFFF" },
      );
    }
    if (params.propertyNotesTitle) {
      content.propertyNotesTitle = resolved(params.propertyNotesTitle, { fontSize: "28px", fontWeight: "300", color: "#226292" });
    }
    if (params.propertyNotesDescription) {
      content.propertyNotesDescription = resolved(
        params.propertyNotesDescription,
        isListingFlyer
          ? { fontSize: "15px", fontWeight: "400", color: "#FFFFFF" }
          : { fontSize: "10px", fontWeight: "400", color: "#2C2E35" },
      );
    }
    if (params.expandedDetail1Title) {
      content.expandedDetail1Title = resolved(params.expandedDetail1Title, isListingFlyer ? { fontSize: "16px", fontWeight: "400" } : { fontSize: "12px", fontWeight: "700", color: "#00B9F2" });
    }
    if (params.expandedDetail1Description) {
      content.expandedDetail1Description = resolved(params.expandedDetail1Description, isListingFlyer ? { fontSize: "8px", fontWeight: "300" } : { fontSize: "10px", fontWeight: "600", color: "#FFFFFF" });
    }
    if (params.expandedDetail2Title) {
      content.expandedDetail2Title = resolved(params.expandedDetail2Title, isListingFlyer ? { fontSize: "16px", fontWeight: "400" } : { fontSize: "12px", fontWeight: "700", color: "#00B9F2" });
    }
    if (params.expandedDetail2Description) {
      content.expandedDetail2Description = resolved(params.expandedDetail2Description, isListingFlyer ? { fontSize: "8px", fontWeight: "300" } : { fontSize: "10px", fontWeight: "600", color: "#FFFFFF" });
    }
    if (params.keyHighlightLabel) {
      content.keyHighlightLabel = resolved(params.keyHighlightLabel, isListingFlyer ? { fontSize: "16px", fontWeight: "400" } : { fontSize: "12px", fontWeight: "700", color: "#00B9F2" });
    }

    if (params.keyHighlights && params.keyHighlights.length > 0) {
      content.keyHighlights = {
        value: params.keyHighlights,
        style: {
          fontSize: "10px",
          fontWeight: "600",
          color: "#FFFFFF",
          fontFamily: "Alexandria",
        },
      };
    }

    if (params.highlights && params.highlights.length > 0) {
      content.highlights = {
        value: params.highlights,
        style: {
          fontSize: "10px",
          fontWeight: "400",
          fontFamily: "Alexandria",
        },
      };
    }

    if (params.emailLink) {
      content.emailLink = resolved(
        params.emailLink,
        isListingFlyer
          ? { fontSize: "10px", fontWeight: "300" }
          : { fontSize: "20px", fontWeight: "100" },
      );
    }
    if (params.linkedinLink) {
      content.linkedinLink = resolved(params.linkedinLink, { fontSize: "14px", fontWeight: "400" });
    }
    if (params.phoneNumber) {
      content.phoneNumber = resolved(
        params.phoneNumber,
        isListingFlyer
          ? { fontSize: "10px", fontWeight: "300" }
          : { fontSize: "20px", fontWeight: "600" },
      );
    }
    if (params.contactLabel) {
      content.contactLabel = resolved(params.contactLabel, isListingFlyer ? { fontSize: "16px", fontWeight: "400" } : { fontSize: "16px", fontWeight: "400", color: "#F2F2F2" });
    }
    if (params.contactInfo) {
      content.contactInfo = resolved(params.contactInfo, { fontSize: "16px", fontWeight: "400", color: "#F2F2F2" });
    }
    if (params.ctaText) {
      content.ctaText = resolved(params.ctaText, { fontSize: "16px", fontWeight: "400", color: "#F2F2F2" });
    }
    if (params.expandedDetail3Title) {
      content.expandedDetail3Title = resolved(params.expandedDetail3Title, isListingFlyer ? { fontSize: "16px", fontWeight: "400" } : { fontSize: "12px", fontWeight: "700", color: "#00B9F2" });
    }
    if (params.expandedDetail3Description) {
      content.expandedDetail3Description = resolved(params.expandedDetail3Description, isListingFlyer ? { fontSize: "8px", fontWeight: "300" } : { fontSize: "10px", fontWeight: "600", color: "#FFFFFF" });
    }
    if (params.expandedDetail4Title) {
      content.expandedDetail4Title = resolved(params.expandedDetail4Title, isListingFlyer ? { fontSize: "16px", fontWeight: "400" } : { fontSize: "12px", fontWeight: "700", color: "#00B9F2" });
    }
    if (params.expandedDetail4Description) {
      content.expandedDetail4Description = resolved(params.expandedDetail4Description, isListingFlyer ? { fontSize: "8px", fontWeight: "300" } : { fontSize: "10px", fontWeight: "600", color: "#FFFFFF" });
    }
    if (params.otherDetails) {
      content.otherDetails = params.otherDetails as unknown as
        | StyledTextField
        | StyledKeyHighlights
        | StyledHighlights;
      if (params.fieldStyles && !(params.otherDetails as any).fieldStyles) {
        (params.otherDetails as any).fieldStyles = params.fieldStyles;
      }
      if (params.fieldPositions && !(params.otherDetails as any).fieldPositions) {
        (params.otherDetails as any).fieldPositions = params.fieldPositions;
      }
    }

    // Build images section
    // For logo (if provided) — store blob URL directly; S3 upload happens in uploadFeatureSheet
    if (params.logoFile) {
      const logoUrl =
        typeof params.logoFile === "string"
          ? params.logoFile
          : URL.createObjectURL(params.logoFile);
      const isProcessing =
        logoUrl === PROCESSING_PLACEHOLDER ||
        logoUrl.startsWith("data:image/svg+xml") ||
        logoUrl.includes("Processing...");

      if (!isProcessing) {
        payload.images = payload.images || [];
        payload.images.push({
          slot: "logo",
          type: "logo",
          source: "upload",
          file: logoUrl, // blob URL or http URL — resolved in upload step
          meta: {
            width: "193px",
            height: "128px",
            position: { x: 0, y: 0 },
            scale: 1,
          },
        });
      }
    }

    // For realtor image — same approach
    if (params.realtorImageFile) {
      const realtorUrl =
        typeof params.realtorImageFile === "string"
          ? params.realtorImageFile
          : URL.createObjectURL(params.realtorImageFile);
      const isProcessing =
        realtorUrl === PROCESSING_PLACEHOLDER ||
        realtorUrl.startsWith("data:image/svg+xml") ||
        realtorUrl.includes("Processing...");

      if (!isProcessing) {
        payload.images = payload.images || [];
        payload.images.push({
          slot: "realtorImage",
          type: "realtor",
          source: "upload",
          file: realtorUrl,
          meta: {
            width: "80px",
            height: "80px",
            borderRadius: "50%",
            position: { x: 0, y: 0 },
            scale: 1,
          },
        });
      }
    }

    // Handle property images (image1 - image20) — store URLs as-is
    for (let i = 1; i <= 20; i++) {
      const imageKey = `image${i}`;
      const imageUrl = params.images[imageKey];

      if (imageUrl) {
        const isProcessing =
          imageUrl === PROCESSING_PLACEHOLDER ||
          imageUrl.startsWith("data:image/svg+xml") ||
          imageUrl.includes("Processing...");

        const isGallery =
          !isProcessing &&
          (imageUrl.startsWith("http://") || imageUrl.startsWith("https://"));

        const image: FeatureSheetImage = {
          slot: imageKey,
          type: "property",
          source: isGallery ? "gallery" : "upload",
          is_processing: isProcessing || undefined,
          meta: {
            position: params.imagePositions[imageKey] || { x: 0, y: 0 },
            scale: params.imageScales[imageKey] || 1,
            rotation: params.imageRotations ? params.imageRotations[imageKey] || 0 : 0,
            objectFit: "cover",
          },
        };

        if (isProcessing) {
          // Do not set image.file for processing placeholders so uploadImagesToS3 won't try to upload it as a new S3 file!
        } else if (isGallery) {
          image.file_path = imageUrl;
        } else {
          image.file = imageUrl; // blob URL — resolved in upload step
        }

        payload.images = payload.images || [];
        payload.images.push(image);
      }
    }

    // Persist gallery image URLs in content so they survive a DB round-trip.
    const galleryImages: Record<string, string> = {};
    const galleryImagesMeta: Record<string, { scale: number; position: { x: number; y: number }; rotation: number }> = {};
    for (let i = 1; i <= 20; i++) {
      const key = `image${i}`;
      const url = params.images[key];
      if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        const isFeatureSheetImg = url.includes('/feature-sheets/') || url.includes('api-stage.bcfloorplans.com/storage');
        if (!isFeatureSheetImg) {
          galleryImages[key] = url;
        }
      }

      // Store meta for ALL images that exist (blob, gallery, or existing feature sheet images) to persist pan/zoom/rotation
      if (url) {
        galleryImagesMeta[key] = {
          scale: params.imageScales[key] ?? 1,
          position: params.imagePositions[key] ?? { x: 0, y: 0 },
          rotation: params.imageRotations ? params.imageRotations[key] ?? 0 : 0,
        };
      }
    }

    if (Object.keys(galleryImages).length > 0) {
      (payload.content as Record<string, unknown>).galleryImages = galleryImages;
    }
    // Always persist meta for slots containing an image
    if (Object.keys(galleryImagesMeta).length > 0) {
      (payload.content as Record<string, unknown>).galleryImagesMeta = galleryImagesMeta;
    }

    if (params.deletedImageSlots && params.deletedImageSlots.length > 0) {
      (payload.content as Record<string, unknown>).deletedImageSlots = params.deletedImageSlots;
    }
    if (params.deletedImageUuids && params.deletedImageUuids.length > 0) {
      (payload.content as Record<string, unknown>).deletedImageUuids = params.deletedImageUuids;
    }

    return payload;
  }

  /**
   * Upload feature sheet images to S3 and return image UUIDs.
   * Only uploads images that are local blob URLs (new uploads).
   * Gallery images (http/https) are passed separately as file_path.
   *
   * @param orderUuid - The order UUID (entity_id for presigned URL request)
   * @param images - The images array from buildPayload()
   * @param featureSheetUuid - Optional: existing feature sheet UUID (for update)
   */
  private async uploadImagesToS3(
    orderUuid: string,
    images: FeatureSheetImage[],
    featureSheetUuid?: string,
  ): Promise<{ imageUuids: string[]; galleryFilePaths: { slot: string; file_path: string; meta: FeatureSheetImage['meta'] }[], newImagesForContent: { slot: string, s3_key: string, meta?: FeatureSheetImage['meta'] }[] }> {
    // Separate local blob images from gallery images, taking note of already uploaded blobs
    const cachedUuids: string[] = [];
    const localImages = images.filter((img) => {
      if (!img.file) return false;
      if (img.is_processing) return false;
      if (img.file.startsWith("data:image/svg+xml")) return false;
      if (img.file.includes("Processing...")) return false;
      const isBlob = img.file.startsWith("blob:") || img.file.startsWith("data:");
      if (!isBlob) return false;

      // Check if we already uploaded this exact blob in the current session
      const existingUuid = this.uploadedBlobMap.get(img.file);
      if (existingUuid) {
        cachedUuids.push(existingUuid);
        return false; // Skip re-uploading
      }
      return true;
    });

    const galleryImages = images
      .filter((img) => img.source === "gallery" && img.file_path)
      .map((img) => ({ slot: img.slot, file_path: img.file_path!, meta: img.meta }));

    console.log('[FeatureSheet] uploadImagesToS3 - total images:', images.length);
    console.log('[FeatureSheet] local blob images to upload:', localImages.length);
    console.log('[FeatureSheet] cached local images reused:', cachedUuids.length);
    console.log('[FeatureSheet] gallery images:', galleryImages.length);

    if (localImages.length === 0) {
      console.log('[FeatureSheet] No new local images to upload, returning cached/gallery');
      return { imageUuids: cachedUuids, galleryFilePaths: galleryImages, newImagesForContent: [] };
    }

    // Convert blob URLs to File objects
    const fileObjects: File[] = await Promise.all(
      localImages.map(async (img) => {
        const response = await fetch(img.file!);
        const blob = await response.blob();
        const extension = blob.type.split("/")[1] || "jpg";
        const filename = `${img.slot}.${extension}`;
        return new File([blob], filename, { type: blob.type });
      })
    );

    console.log('[FeatureSheet] converted to File objects:', fileObjects.map(f => ({ name: f.name, size: f.size, type: f.type })));

    // Step 1: Get presigned URLs
    console.log('[FeatureSheet] Requesting presigned URLs...');
    const presignedResponse = await S3UploadService.getPresignedUrls({
      entity_type: "feature-sheet",
      entity_id: orderUuid,
      files: fileObjects.map((f) => ({
        filename: f.name,
        content_type: f.type,
        size: f.size,
      })),
    });

    if (!presignedResponse.success || !presignedResponse.data.uploads) {
      throw new Error("Failed to get presigned URLs for feature sheet images");
    }

    const uploads = presignedResponse.data.uploads;
    console.log('[FeatureSheet] Got presigned URLs:', uploads.length);

    // Step 2: Upload each file to S3
    console.log('[FeatureSheet] Uploading files to S3...');
    await Promise.all(
      fileObjects.map(async (file, index) => {
        await S3UploadService.uploadToS3(
          uploads[index].presigned_url,
          file,
          uploads[index].content_type,
        );
      })
    );
    console.log('[FeatureSheet] All files uploaded to S3');

    // Step 3: Confirm uploads — creates FeatureSheetImage records in DB
    console.log('[FeatureSheet] Confirming uploads...');
    const confirmResponse = await S3UploadService.confirmUpload({
      entity_type: "feature-sheet",
      entity_id: orderUuid,
      feature_sheet_id: featureSheetUuid,
      uploads: localImages.map((img, index) => ({
        upload_id: uploads[index].upload_id,
        s3_key: uploads[index].s3_key,
        original_filename: uploads[index].original_filename,
        content_type: uploads[index].content_type,
        slot: img.slot, // e.g. "logo", "realtorImage", "image1"
      })),
    });

    if (!confirmResponse.success) {
      throw new Error("Failed to confirm feature sheet image uploads");
    }

    const imageUuids = (confirmResponse.data?.files || [])
      .map((f: { uuid?: string }) => f.uuid)
      .filter((uuid): uuid is string => Boolean(uuid));
    console.log('[FeatureSheet] Confirmed uploads, imageUuids:', imageUuids);

    // Cache local blob URLs to image UUIDs for repeat saves in the same session
    localImages.forEach((img, idx) => {
      const assignedUuid = imageUuids[idx] || (confirmResponse.data?.files?.[idx] as any)?.uuid;
      if (img.file && assignedUuid) {
        this.uploadedBlobMap.set(img.file, assignedUuid);
      }
    });

    const newImagesForContent: { slot: string, s3_key: string, meta?: FeatureSheetImage['meta'] }[] = [];
    localImages.forEach((img, idx) => {
      newImagesForContent.push({
        slot: img.slot,
        s3_key: uploads[idx].s3_key,
        meta: img.meta,
      });
    });

    return {
      imageUuids: [...cachedUuids, ...imageUuids],
      galleryFilePaths: galleryImages,
      newImagesForContent,
    };
  }

  /**
   * Upload a new template feature sheet.
   * Handles: Create record -> S3 image uploads -> confirm -> Update record with final content
   */
  async uploadFeatureSheet(
    payload: FeatureSheetPayload,
  ): Promise<FeatureSheetResponse> {
    const images = payload.images || [];
    const orderUuid = payload.order_uuid;

    console.log("[FeatureSheet] uploadFeatureSheet called");

    // Step 1: Create the feature sheet record with content and theme right away
    const createPayload: Record<string, unknown> = {
      order_uuid: orderUuid,
      type: payload.type,
      uploaded_by: payload.uploaded_by,
      template_key: payload.template_key,
      theme: payload.theme,
      content: payload.content,
    };
    if (payload.is_published !== undefined) {
      createPayload.is_published = payload.is_published;
    }

    const createResponse = await api.post(
      `${process.env.NEXT_PUBLIC_API_URL}/feature-sheets`,
      createPayload,
    );

    if (createResponse.status !== 200 && createResponse.status !== 201) {
      throw new Error("Failed to create initial feature sheet record");
    }

    const featureSheet = createResponse.data.data || createResponse.data;
    const uuid = featureSheet.uuid;

    // Step 2: Upload blob images to S3 and get their UUIDs, passing the new featureSheet UUID
    const { imageUuids, newImagesForContent } = await this.uploadImagesToS3(orderUuid, images, uuid);

    // Delete any images that were removed by the user
    const deletedImageUuids = (payload.content as Record<string, unknown>)?.deletedImageUuids as string[] | undefined;
    if (deletedImageUuids && deletedImageUuids.length > 0) {
      await Promise.allSettled(deletedImageUuids.map((id) => this.deleteImage(id)));
    }

    // Patch content with new local images so their metadata survives
    if (newImagesForContent && newImagesForContent.length > 0) {
      const gMeta = (payload.content as Record<string, unknown>).galleryImagesMeta as Record<string, FeatureSheetImage['meta']> || {};

      for (const img of newImagesForContent) {
        if (img.meta) {
          gMeta[img.slot] = img.meta;
        }
      }
      (payload.content as Record<string, unknown>).galleryImagesMeta = gMeta;
    }

    // Step 3: Update the feature sheet with final content, theme, and image_uuids
    const updatePayload: Record<string, unknown> = {
      order_uuid: orderUuid,
      type: payload.type,
      uploaded_by: payload.uploaded_by,
      template_key: payload.template_key,
      theme: payload.theme,
      content: payload.content,
    };
    if (payload.is_published !== undefined) {
      updatePayload.is_published = payload.is_published;
    }

    if (imageUuids.length > 0) {
      updatePayload.image_uuids = imageUuids;
    }

    const response = await api.put(
      `/feature-sheets/${uuid}`,
      updatePayload,
    );

    if (response.status !== 200 && response.status !== 204) {
      throw new Error("Failed to finalize feature sheet");
    }

    return response.data.data || response.data || featureSheet;
  }

  /**
   * Update an existing template feature sheet.
   * Handles: S3 image uploads for new images → confirm → PUT /feature-sheets/:uuid
   */
  async updateFeatureSheet(
    uuid: string,
    payload: FeatureSheetPayload,
  ): Promise<FeatureSheetResponse> {
    const images = payload.images || [];
    const orderUuid = payload.order_uuid;

    // Upload any new blob images to S3 and get their UUIDs
    const { imageUuids, newImagesForContent } = await this.uploadImagesToS3(orderUuid, images, uuid);

    // Patch content with new local images so their metadata survives
    if (newImagesForContent && newImagesForContent.length > 0) {
      const gMeta = (payload.content as Record<string, unknown>).galleryImagesMeta as Record<string, FeatureSheetImage['meta']> || {};

      for (const img of newImagesForContent) {
        if (img.meta) {
          gMeta[img.slot] = img.meta;
        }
      }
      (payload.content as Record<string, unknown>).galleryImagesMeta = gMeta;
    }

    // Build the clean API payload
    const apiPayload: Record<string, unknown> = {
      order_uuid: orderUuid,
      type: payload.type,
      uploaded_by: payload.uploaded_by,
      template_key: payload.template_key,
      theme: payload.theme,
      content: payload.content,
    };
    if (payload.is_published !== undefined) {
      apiPayload.is_published = payload.is_published;
    }

    // Only include image_uuids if we actually uploaded new ones
    if (imageUuids.length > 0) {
      apiPayload.image_uuids = imageUuids;
    }

    const response = await api.put(
      `/feature-sheets/${uuid}`,
      apiPayload,
    );

    if (response.status !== 200 && response.status !== 204) {
      throw new Error("Failed to update feature sheet");
    }

    return response.data.data || response.data;
  }

  /**
   * Upload a PDF feature sheet via S3 presigned URL workflow.
   * 1. Get presigned URL for the PDF file
   * 2. Upload PDF directly to S3
   * 3. POST /feature-sheets with type: 'pdf' and pdf_s3_key
   */
  async uploadPdfFeatureSheet(
    orderUuid: string,
    pdfFile: File,
    uploadedBy: UploadedBy = "admin",
  ): Promise<FeatureSheetResponse> {
    // Step 1: Get presigned URL
    const presignedResponse = await S3UploadService.getPresignedUrls({
      entity_type: "feature-sheet",
      entity_id: orderUuid,
      files: [{
        filename: pdfFile.name,
        content_type: "application/pdf",
        size: pdfFile.size,
      }],
    });

    if (!presignedResponse.success || !presignedResponse.data.uploads[0]) {
      throw new Error("Failed to get presigned URL for PDF");
    }

    const upload = presignedResponse.data.uploads[0];

    // Step 2: Upload PDF to S3
    await S3UploadService.uploadToS3(
      upload.presigned_url,
      pdfFile,
      upload.content_type,
    );

    // Step 3: Create feature sheet record using the S3 key
    const response = await api.post(
      `/feature-sheets`,
      {
        order_uuid: orderUuid,
        type: "pdf",
        uploaded_by: uploadedBy,
        pdf_s3_key: upload.s3_key,
      },
    );

    if (response.status !== 200 && response.status !== 201) {
      throw new Error("Failed to create PDF feature sheet record");
    }

    return response.data.data || response.data;
  }

    /**
   * Delete a feature sheet image record from database and storage.
   */
  async deleteImage(imageUuid: string): Promise<boolean> {
    try {
      const response = await api.delete(`/feature-sheets/image/${imageUuid}`);
      return response.status === 200 || response.status === 204;
    } catch (error) {
      console.warn(`[FeatureSheet] Could not delete image ${imageUuid}:`, error);
      return false;
    }
  }

  clearUploadedBlob(blobUrl?: string | null): void {
    if (blobUrl && this.uploadedBlobMap.has(blobUrl)) {
      this.uploadedBlobMap.delete(blobUrl);
    }
  }

  async deleteFeatureSheet(uuid: string): Promise<void> {
    const response = await api.delete(
      `/feature-sheets/${uuid}`,
    );

    if (response.status !== 200 && response.status !== 204) {
      throw new Error("Failed to delete feature sheet");
    }
  }

  async getFeatureSheet(
    uuid: string,
    isPublicView: boolean = false,
  ): Promise<FeatureSheetResponse> {
    try {
      const endpoint = `/feature-sheets/${uuid}${isPublicView ? "?public=true" : ""}`;
      const response = await api.get(endpoint);

      if (response.status === 200) {
        return response.data;
      }
    } catch (err) {
      console.warn("api.get failed for feature sheet, attempting fetch fallback:", err);
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "";
        const endpoint = `${baseUrl}/feature-sheets/${uuid}${isPublicView ? "?public=true" : ""}`;
        const res = await fetch(endpoint);
        if (res.ok) {
          const json = await res.json();
          return json.data || json;
        }
      } catch (fetchErr) {
        console.error("Failed to fetch feature sheet fallback:", fetchErr);
      }
      throw err;
    }

    throw new Error("Failed to fetch feature sheet");
  }

  async getFeatureSheetsByOrder(
    orderUuid: string,
    isPublicView: boolean = false,
  ): Promise<FeatureSheetResponse[]> {
    try {
      const endpoint = `/feature-sheets/order/${orderUuid}${isPublicView ? "?public=true" : ""}`;
      const response = await api.get(endpoint);

      if (response.status === 200) {
        return response.data.data || response.data;
      }
    } catch (err) {
      console.warn("api.get failed for feature sheets by order, attempting fetch fallback:", err);
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "";
        const endpoint = `${baseUrl}/feature-sheets/order/${orderUuid}${isPublicView ? "?public=true" : ""}`;
        const res = await fetch(endpoint);
        if (res.ok) {
          const json = await res.json();
          return json.data || json;
        }
      } catch (fetchErr) {
        console.error("Failed to fetch feature sheets by order fallback:", fetchErr);
      }
    }
    return [];
  }

  /**
   * Fetch all feature sheets for the currently authenticated agent.
   * Used by the "Copy Style" popup to list all previously created sheets.
   * Calls GET /feature-sheets/agent/all
   */
  async getFeatureSheetsByAgent(): Promise<FeatureSheetResponse[]> {
    const response = await api.get(
      `/feature-sheets/agent/all`,
    );

    if (response.status !== 200) {
      throw new Error("Failed to fetch agent feature sheets");
    }

    return response.data.data || response.data;
  }

  async requestPrint(uuid: string, data: PrintRequestData): Promise<void> {
    const response = await api.post(
      `/feature-sheets/${uuid}/print-request`,
      data,
    );

    if (response.status !== 200 && response.status !== 201) {
      throw new Error("Failed to send print request");
    }
  }

  /**
   * Extract only the *style* properties from a source feature sheet's content.
   * Used by the "Copy Style" feature to apply styling without overwriting values.
   *
   * Returns:
   *   contentStyles — map of field key → TextStyle
   *   imageStyles   — map of slot key → { scale, position }
   */
  extractStylesFromContent(source: FeatureSheetResponse): {
    contentStyles: Record<string, TextStyle>;
    imageStyles: Record<string, { scale: number; position: ImagePosition }>;
  } {
    const contentStyles: Record<string, TextStyle> = {};

    // 1. Extract from top-level content
    for (const [key, field] of Object.entries(source.content)) {
      if (field && typeof field === "object" && "style" in field) {
        contentStyles[key] = (field as { style: TextStyle }).style;
      }
    }

    // 2. Extract from otherDetails (for template-specific fields)
    if (source.content.otherDetails && typeof source.content.otherDetails === "object") {
      for (const [key, field] of Object.entries(source.content.otherDetails)) {
        if (field && typeof field === "object" && "style" in field) {
          // Use a prefixed key to identify these are from otherDetails
          contentStyles[`otherDetails.${key}`] = (field as { style: TextStyle }).style;
        }
      }
    }

    const imageStyles: Record<
      string,
      { scale: number; position: ImagePosition }
    > = {};

    // 3. Extract from image metadata (pan/zoom)
    for (const img of source.images) {
      if (img.slot && img.meta) {
        imageStyles[img.slot] = {
          scale: img.meta.scale ?? 1,
          position: img.meta.position ?? { x: 0, y: 0 },
        };
      }
    }

    // 4. Extract from galleryImagesMeta (redundancy for gallery images)
    const gMeta = (source.content as any).galleryImagesMeta;
    if (gMeta && typeof gMeta === 'object') {
      for (const [slot, meta] of Object.entries(gMeta)) {
        imageStyles[slot] = {
          scale: (meta as any).scale ?? imageStyles[slot]?.scale ?? 1,
          position: (meta as any).position ?? imageStyles[slot]?.position ?? { x: 0, y: 0 },
        };
      }
    }

    return { contentStyles, imageStyles };
  }

  /**
   * Parse payload and return state objects for component
   */
  parsePayloadToState(payload: FeatureSheetResponse): FeatureSheetState {
    const content = payload?.content || ({} as any);
    const images = payload?.images || [];

    // Separate property images for indexing
    const propertyImages = images.filter(
      (img) => img.slot === "property" || img.slot?.startsWith("image"),
    );

    // Helper to safely extract string from either a plain string or a StyledTextField object
    const getString = (val: any): string => {
      if (!val) return "";
      if (typeof val === "string") return val;
      if (typeof val === "object" && "value" in val)
        return String(val.value || "");
      return "";
    };

    return {
      // Metadata
      templateKey: payload?.template_key || "",
      orderUuid: payload?.order_id || "",
      uploadedBy: payload?.uploaded_by || "admin",
      type: payload?.type || "template",

      // Theme
      primaryColor: "#4290E9",
      backgroundColor: "#FFFFFF",
      borderColor: "#BBBBBB",

      // Content
      offeredAtPrice: getString(content.offeredAtPrice),
      realtorTitle: getString(content.realtorTitle),
      realtorName: getString(content.realtorName),
      companyName: getString(content.companyName),
      propertyNotesTitle: getString(content.propertyNotesTitle),
      propertyNotesDescription: getString(content.propertyNotesDescription),
      expandedDetail1Title: getString(content.expandedDetail1Title) || "Site Influences",
      expandedDetail1Description: getString(content.expandedDetail1Description) || getString(content.expandedDetail1),
      expandedDetail2Title: getString(content.expandedDetail2Title) || "Gross Taxes",
      expandedDetail2Description: getString(content.expandedDetail2Description) || getString(content.expandedDetail2),
      keyHighlightLabel: getString(content.keyHighlightLabel) || "Features Included",
      keyHighlights: (content.keyHighlights as any)?.value || [],
      highlights: (content.highlights as any)?.value || [],
      emailLink: getString(content.emailLink),
      linkedinLink: getString(content.linkedinLink),
      phoneNumber: getString(content.phoneNumber),
      contactLabel: getString(content.contactLabel),
      contactInfo: getString(content.contactInfo),
      ctaText: getString(content.ctaText),
      amount:
        getString(
          (content.otherDetails as unknown as Record<string, unknown>)
            ?.amount
        ),
      mlsNumber:
        getString(
          (content.otherDetails as unknown as Record<string, unknown>)
            ?.mlsNumber
        ),
      email: getString(content.emailLink),
      phone: getString(content.phoneNumber),
      linkedin: getString(content.linkedinLink),
      expandedDetail3Title: getString(content.expandedDetail3Title),
      expandedDetail3Description: getString(
        content.expandedDetail3Description
      ),
      expandedDetail4Title: getString(content.expandedDetail4Title),
      expandedDetail4Description: getString(
        content.expandedDetail4Description
      ),
      otherDetails: Object.fromEntries(
        Object.entries((content.otherDetails as Record<string, any>) || {}).map(([k, v]) => [
          k,
          typeof v === "object" && v !== null && !("value" in v) ? v : getString(v),
        ])
      ),
      deletedDetailFields:
        (content.otherDetails as any)?._deletedDetailFields ||
        (content.otherDetails as any)?.deletedDetailFields ||
        (content as any)?._deletedDetailFields ||
        (content as any)?.deletedDetailFields ||
        [],
      deletedStandardFieldIds:
        (content.otherDetails as any)?._deletedStandardFieldIds ||
        (content.otherDetails as any)?.deletedStandardFieldIds ||
        (content as any)?._deletedStandardFieldIds ||
        (content as any)?.deletedStandardFieldIds ||
        [],

      // Mapped for BcfpStandard2 state
      title: getString(content.offeredAtPrice),
      subtitle: getString(content.realtorTitle),
      fullName: getString(content.realtorName),
      propertyName: getString(content.propertyNotesTitle),
      description: getString(content.propertyNotesDescription),
      siteInfluences:
        getString(content.expandedDetail1Description) ||
        getString(content.expandedDetail1),
      grossTaxes:
        getString(content.expandedDetail2Description) ||
        getString(content.expandedDetail2),
      featuresIncluded: ((content.keyHighlights as any)?.value?.join("\n") ||
        "") as string,

      // Images — start with DB-backed feature sheet images (blob uploads)
      images: (() => {
        const acc: { [key: string]: string | null } = {};
        const deletedSlots = new Set(((content as Record<string, unknown>)?.deletedImageSlots as string[]) || []);

        // 1. Populate from FeatureSheetImage DB records (blob / new uploads)
        for (const img of images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot && !deletedSlots.has(slot)) {
            const rawPath =
              img.variant_urls?.print || img.variant_urls?.landing || img.variant_urls?.thumb || img.thumbnail_url || img.url || img.storage_path || img.file || img.file_path || null;

            if (rawPath) {
              acc[slot] = this.buildStorageUrl(rawPath);
            } else if (img.is_processing || (img.source === 'upload' && !rawPath)) {
              acc[slot] = PROCESSING_PLACEHOLDER;
            }
          }
        }

        //    the user selected from the gallery (no re-encoding needed).
        //    Skip any corrupted feature-sheets URLs that were accidentally bound earlier.
        const galleryImages = (content as Record<string, unknown>)
          ?.galleryImages as Record<string, string> | undefined;
        if (galleryImages) {
          for (const [slot, url] of Object.entries(galleryImages)) {
            if (!deletedSlots.has(slot)) {
              const isFeatureSheetImg = url.includes('/feature-sheets/') || url.includes('api-stage.bcfloorplans.com/storage');
              if (!isFeatureSheetImg) {
                acc[slot] = url;
              }
            }
          }
        }

        return acc;
      })(),

      imageUuids: (() => {
        const acc: { [key: string]: string | null } = {};
        for (const img of images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot && img.uuid) acc[slot] = img.uuid;
        }
        return acc;
      })(),

      hiddenImages: (() => {
        const acc: { [key: string]: boolean } = {};
        for (const img of payload.images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot) acc[slot] = !!img.is_hidden;
        }
        return acc;
      })(),

      imageScales: (() => {
        const acc: { [key: string]: number } = {};
        // From DB image records
        for (const img of payload.images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot) acc[slot] = img.meta?.scale || 1;
        }
        // Overlay from gallery meta stored in content
        const galleryMeta = (payload.content as Record<string, unknown>)
          ?.galleryImagesMeta as Record<string, { scale: number }> | undefined;
        if (galleryMeta) {
          for (const [slot, meta] of Object.entries(galleryMeta)) {
            acc[slot] = meta.scale ?? 1;
          }
        }
        return acc;
      })(),

      imagePositions: (() => {
        const acc: { [key: string]: ImagePosition } = {};
        // From DB image records
        for (const img of payload.images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot) acc[slot] = img.meta?.position || { x: 0, y: 0 };
        }
        // Overlay from gallery meta stored in content
        const galleryMeta = (payload.content as Record<string, unknown>)
          ?.galleryImagesMeta as Record<string, { position: ImagePosition }> | undefined;
        if (galleryMeta) {
          for (const [slot, meta] of Object.entries(galleryMeta)) {
            acc[slot] = meta.position ?? { x: 0, y: 0 };
          }
        }
        return acc;
      })(),

      imageRotations: (() => {
        const acc: { [key: string]: number } = {};
        // From DB image records
        for (const img of payload.images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot) acc[slot] = img.meta?.rotation || 0;
        }
        // Overlay from gallery meta stored in content
        const galleryMeta = (payload.content as Record<string, unknown>)
          ?.galleryImagesMeta as Record<string, { rotation: number }> | undefined;
        if (galleryMeta) {
          for (const [slot, meta] of Object.entries(galleryMeta)) {
            acc[slot] = meta.rotation ?? 0;
          }
        }
        return acc;
      })(),
      fieldStyles: (() => {
        const c = content as Record<string, any>;
        const od = (c?.otherDetails as Record<string, any>) || {};

        const directStyles: Record<string, TextStyle> = {
          ...((od.fieldStyles as Record<string, TextStyle>) || {}),
          ...((c?.fieldStyles as Record<string, TextStyle>) || {}),
          ...((payload as any).fieldStyles || {}),
        };

        const isListingFlyer = [
          "BCFPStandard13",
          "BCFPStandard15",
          "BCFPStandard16",
          "BCFPStandard17",
          "BCFPStandard18",
          "BCFPStandard19",
          "BCFPStandard20",
          "BCFPStandard21",
          "BCFPStandard22",
        ].includes(payload?.template_key || "");
        if (isListingFlyer) {
          if (directStyles.fullName?.fontSize === "20px") {
            directStyles.fullName = { ...directStyles.fullName, fontSize: "14px" };
          }
          if (directStyles.propertyName?.fontSize === "20px") {
            directStyles.propertyName = { ...directStyles.propertyName, fontSize: "10px" };
          }
          if (directStyles.number?.fontSize === "20px") {
            directStyles.number = { ...directStyles.number, fontSize: "10px" };
          }
          if (directStyles.email?.fontSize === "20px") {
            directStyles.email = { ...directStyles.email, fontSize: "10px" };
          }
        }

        return directStyles;
      })(),
      fieldPositions:
        (payload as any).fieldPositions ||
        (content as any)?.fieldPositions ||
        (content?.otherDetails as any)?.fieldPositions ||
        {},
      deletedImageSlots: ((content as Record<string, unknown>)?.deletedImageSlots as string[]) || [],
      deletedImageUuids: ((content as Record<string, unknown>)?.deletedImageUuids as string[]) || [],
      processingSlots: (() => {
        const acc: { [key: string]: boolean } = {};
        for (const img of images) {
          let slot = img.slot;
          if (slot === 'property') {
            const propIndex = propertyImages.findIndex(
              (p) => p.id === img.id || p.uuid === img.uuid,
            );
            if (propIndex !== -1) slot = `image${propIndex + 1}`;
          }
          if (slot) {
            const rawPath =
              img.variant_urls?.print || img.variant_urls?.landing || img.variant_urls?.thumb || img.thumbnail_url || img.url || img.storage_path || img.file || img.file_path || null;
            if (img.is_processing || (img.source === 'upload' && !rawPath)) {
              acc[slot] = true;
            }
          }
        }
        return acc;
      })(),
    };
  }

  /**
   * Merge newly resolved image URLs from server into the active component image state.
   * Preserves any local blob / data URLs currently on canvas if the server copy is still processing or null.
   */
  mergeResolvedImages<T extends Record<string, string | null>>(
    prevImages: T,
    serverImages: Record<string, string | null | undefined>,
    processingSlots?: Record<string, boolean>,
    deletedSlots?: Set<string> | string[]
  ): T {
    const deletedSet = new Set(
      Array.isArray(deletedSlots)
        ? deletedSlots
        : deletedSlots
        ? Array.from(deletedSlots)
        : []
    );
    const next: Record<string, string | null> = { ...prevImages };
    for (const [slot, serverUrl] of Object.entries(serverImages)) {
      if (deletedSet.has(slot)) {
        next[slot] = null;
        continue;
      }
      const prevUrl = prevImages[slot];
      const isSlotProcessing = processingSlots?.[slot] || false;
      const isServerPlaceholder =
        !serverUrl ||
        serverUrl === PROCESSING_PLACEHOLDER ||
        serverUrl.includes("Processing...") ||
        isSlotProcessing;

      const hasValidLocalPreview =
        prevUrl &&
        (prevUrl.startsWith("blob:") ||
          prevUrl.startsWith("data:") ||
          (prevUrl.startsWith("http") && !prevUrl.includes("Processing...")));

      if (isServerPlaceholder && hasValidLocalPreview) {
        // Keep the local crisp preview displayed!
        continue;
      }

      if (serverUrl && serverUrl !== PROCESSING_PLACEHOLDER && !serverUrl.includes("Processing...")) {
        next[slot] = serverUrl;
      } else if (!hasValidLocalPreview) {
        next[slot] = serverUrl || null;
      }
    }
    return next as T;
  }
}

export const featureSheetService = new FeatureSheetService();
export async function GetTourSettings(token?: string) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const response = await fetch(`${API_URL}/settings/tour_settings`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch tour settings");
  }

  return response.json();
}

export interface SendToClientPayload {
  order_uuid: string;
  service_uuid?: string;
  service_id?: string | number;
  custom_message?: string;
  recipient_emails?: string[];
  suppress_email?: boolean;
}

export async function SendMediaToClient(
  payload: SendToClientPayload,
  token: string,
): Promise<{ success: boolean; message: string; data?: any }> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL;
  const response = await fetch(`${API_URL}/orders/${payload.order_uuid}/send-to-client`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const resJson = await response.json().catch(() => ({}));

  if (!response.ok || resJson.success === false) {
    throw new Error(
      resJson.message || `Failed to send media to client (${response.status})`,
    );
  }

  return resJson;
}


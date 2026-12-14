"use client";

import React, { useState, useRef } from "react";
import { useFileManagerContext, Files } from "../FileManagerContext";
import { useAppContext } from "@/app/context/AppContext";
import { Order } from "../../orders/page";
import { Services } from "../../services/page";
import { DownloadFile } from "../fileManager";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Download,
  Trash2,
  UploadCloud,
  Lock,
  Loader2,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { useGlobalFileUpload } from "@/context/GlobalFileUploadContext";
import SelectMediaRequiredModal from "./SelectMediaRequiredModal";
import SendToClientButton from "./SendToClientButton";

interface QuoteServiceTabProps {
  orderData: Order | null;
  currentService: Services | undefined;
  currentBookedService: any;
  onOpenInvoice?: (
    serviceName?: string,
    orderServiceUuid?: string,
  ) => void | Promise<any>;
  onSave?: (overrideChangedFiles?: Files[]) => Promise<void>;
  gstRate?: number;
  onSendToClient?: () => void;
  reviewFilesEnabled?: boolean;
}

const QuoteServiceTab: React.FC<QuoteServiceTabProps> = ({
  orderData,
  currentService,
  currentBookedService,
  onOpenInvoice,
  onSave,
  gstRate = 0,
  onSendToClient,
  reviewFilesEnabled = false,
}) => {
  const { userType } = useAppContext();
  const { filesData, setFilesData, setChangedFileUuids } =
    useFileManagerContext();
  const { startUpload } = useGlobalFileUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isOpeningInvoice, setIsOpeningInvoice] = useState(false);
  const [isTogglingApproval, setIsTogglingApproval] = useState(false);
  const [showSelectMediaModal, setShowSelectMediaModal] = useState(false);

  // Match files for this specific service
  const serviceId =
    currentService?.id ||
    currentBookedService?.service_id ||
    currentBookedService?.service?.id;
  const serviceUuid =
    currentService?.uuid ||
    currentBookedService?.service?.uuid ||
    currentBookedService?.service_uuid ||
    currentBookedService?.uuid;

  const isCompleted = Boolean(currentBookedService?.is_completed);

  const quoteFile = filesData?.files?.find(
    (f: any) =>
      !f.is_deleted &&
      !f.is_hidden &&
      (userType !== "agent" ||
        (isCompleted &&
          (f.is_admin_approved === true || f.is_complimentary === true))) &&
      ((serviceUuid &&
        (f.service?.uuid === serviceUuid || f.service_id === serviceUuid)) ||
        (serviceId &&
          (Number(f.service_id) === Number(serviceId) ||
            Number(f.service?.id) === Number(serviceId)))),
  );

  // Price & Payment checks
  const rawPrice =
    currentBookedService?.amount !== undefined &&
    currentBookedService?.amount !== null &&
    currentBookedService?.amount !== ""
      ? currentBookedService.amount
      : (currentBookedService?.option?.amount ?? 0);
  const parsedPrice = parseFloat(rawPrice.toString()) || 0;
  const isFreeQuoteService =
    (currentService?.name || "").toLowerCase().includes("free") ||
    (currentBookedService?.option?.title || "")
      .toLowerCase()
      .includes("free quote");
  const price = isFreeQuoteService ? 0 : parsedPrice;
  const totalWithTax = price + (gstRate ? price * gstRate : 0);
  const isRefunded =
    currentBookedService?.payment_status === "REFUNDED" ||
    orderData?.payment_status === "REFUNDED";
  const isPaid =
    !isRefunded &&
    (Boolean(orderData?.release_media_before_payment) ||
      orderData?.payment_status === "PAID" ||
      currentBookedService?.payment_status === "PAID");

  const isFree = price <= 0;
  const hasAccess =
    userType === "admin" || userType === "vendor" || isFree || isPaid;

  // Handle Upload
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    const file = selectedFiles[0];
    const token = localStorage.getItem("token");
    if (!token || !orderData?.uuid) {
      toast.error("Authentication or Order data missing");
      return;
    }

    setIsUploading(true);
    try {
      const uploadItem = {
        file,
        type: "pdf",
        service_id: serviceUuid ? String(serviceUuid) : String(serviceId || ""),
        is_admin_approved: userType === "admin" || !reviewFilesEnabled,
      };

      const response = await startUpload({
        token,
        orderUuid: orderData.uuid,
        filesDataUuid: filesData?.uuid,
        files: [uploadItem],
        links: [],
        droppedMarkers: [],
        delay: 3000,
        transition: "fade-in",
        selectedAudioTrack: "none",
        changedFiles: [],
        isUpdate: !!filesData,
      });

      if (response && onSave) {
        await onSave();
        toast.success("Quote document uploaded successfully");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to upload quote document");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Handle Delete
  const handleDelete = async () => {
    if (!quoteFile) return;
    if (!confirm("Are you sure you want to delete this quote report?")) return;

    const token = localStorage.getItem("token");
    if (!token) return;

    // Mark file as deleted locally and invoke save
    const updatedFile = { ...quoteFile, is_deleted: true };

    setFilesData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        files: prev.files.map((f) =>
          f.uuid === quoteFile.uuid ? updatedFile : f,
        ),
      };
    });

    setChangedFileUuids((prev) => new Set(prev).add(quoteFile.uuid));

    if (onSave) {
      await onSave([updatedFile as unknown as Files]);
      toast.success("Quote document deleted");
    }
  };

  const isAgentApproved = Boolean(
    quoteFile?.is_agent_approved || quoteFile?.is_complimentary,
  );

  const handleToggleApproval = async () => {
    if (!quoteFile || isTogglingApproval || userType !== "agent") return;
    setIsTogglingApproval(true);
    try {
      const newApproved = !isAgentApproved;
      const updatedFile = {
        ...quoteFile,
        is_agent_approved: newApproved,
      };

      setFilesData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          files: prev.files.map((f) =>
            f.uuid === quoteFile.uuid ? updatedFile : f,
          ),
        };
      });

      setChangedFileUuids((prev) => new Set(prev).add(quoteFile.uuid));

      if (onSave) {
        await onSave([updatedFile as unknown as Files]);
      }
      toast.success(newApproved ? "Media approved" : "Media approval removed");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Failed to update approval");
    } finally {
      setIsTogglingApproval(false);
    }
  };

  // Handle Download
  const handleDownload = async () => {
    if (!quoteFile) return;

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Authentication required");
      return;
    }

    setIsDownloading(true);
    try {
      if (quoteFile.url) {
        window.open(quoteFile.url, "_blank");
      } else {
        const response = await DownloadFile(token, quoteFile.uuid);
        const blob = await response.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = quoteFile.name || "Quote_Report.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(downloadUrl);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to download file");
    } finally {
      setIsDownloading(false);
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "N/A";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const showSendToClient =
    (userType === "admin" ||
      userType === "subaccount" ||
      userType === "agent_admin" ||
      userType === "assistant" ||
      (userType === "vendor" && !reviewFilesEnabled)) &&
    Boolean(onSendToClient);

  return (
    <div className="w-full font-alexandria">
      {(price > 0 || showSendToClient) && (
        <div className="w-full h-[65px] px-4 md:px-8 border-b border-[#BBBBBB] bg-[#F4F4F4] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p
              className={`text-[14px] md:text-[16px] font-bold truncate ${userType}-text`}
            >
              {currentService?.name || "Quote Service"}
            </p>
            {currentBookedService?.option?.title && (
              <p className="text-[11px] text-[#7D7D7D] truncate">
                {currentBookedService.option.title}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {showSendToClient && onSendToClient && (
              <SendToClientButton
                onClick={onSendToClient}
                orderData={orderData}
                currentService={currentService}
                currentBookedService={currentBookedService}
              />
            )}
            {price > 0 && (
              <>
                <div className="flex flex-col items-end text-right">
                  <p
                    className={`text-[15px] md:text-[18px] font-[600] leading-none mb-1 ${
                      isRefunded
                        ? "text-[#D0021B]"
                        : isPaid
                          ? "text-[#6BAE41]"
                          : "text-[#E06D5E]"
                    }`}
                  >
                    ${totalWithTax.toFixed(2)}
                  </p>
                  <p className="text-[#7D7D7D] text-[10px] leading-none">
                    {gstRate
                      ? `incl. $${(price * gstRate).toFixed(2)} GST`
                      : currentBookedService?.option?.title || "Total"}
                  </p>
                </div>
                <Button
                  disabled={
                    isOpeningInvoice ||
                    (userType === "agent" &&
                      !isCompleted &&
                      !isPaid &&
                      !isRefunded)
                  }
                  onClick={async () => {
                    if (
                      userType === "agent" &&
                      !isPaid &&
                      !isRefunded &&
                      isCompleted &&
                      quoteFile &&
                      !isAgentApproved
                    ) {
                      setShowSelectMediaModal(true);
                      return;
                    }
                    setIsOpeningInvoice(true);
                    try {
                      await onOpenInvoice?.(
                        currentService?.name ||
                          currentBookedService?.service?.name,
                        currentBookedService?.uuid,
                      );
                    } finally {
                      setIsOpeningInvoice(false);
                    }
                  }}
                  className={`h-[28px] min-w-[85px] text-[11px] md:h-[32px] md:min-w-[110px] md:text-[13px] flex justify-center items-center cursor-pointer px-3 text-white rounded-md font-semibold ${
                    isRefunded
                      ? "bg-[#D0021B] hover:bg-[#b00217]"
                      : isPaid
                        ? "bg-[#6BAE41] hover:bg-[#5fa43a]"
                        : userType === "agent" && !isCompleted
                          ? "bg-[#9E9E9E] hover:bg-[#9E9E9E] opacity-80 cursor-not-allowed"
                          : "bg-[#DC9600] hover:bg-[#eda304]"
                  }`}
                >
                  {isOpeningInvoice ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isRefunded ? (
                    "Refunded"
                  ) : isPaid ? (
                    "Paid"
                  ) : userType === "agent" ? (
                    !isCompleted ? (
                      "In Progress"
                    ) : isAgentApproved || !quoteFile ? (
                      "Awaiting Payment"
                    ) : (
                      "Pay to Download"
                    )
                  ) : (
                    "Pay Now"
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      <div className="py-6 px-4 md:px-8 max-w-4xl mx-auto">
        <div className="bg-white rounded-[12px] border border-[#BBBBBB] p-6 shadow-sm">
          <h3 className="text-[18px] font-[600] text-[#1C1C1C] mb-2 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            {currentService?.name || "Quote / Report Document"}
          </h3>
          <p className="text-[13px] text-[#666666] mb-6">
            View and download the document for this service.
          </p>

          {userType === "agent" && !isCompleted && !isFree && !isPaid ? (
            <div className="flex flex-col items-center justify-center p-8 bg-amber-50 border border-amber-200 rounded-[8px] text-center">
              <Lock className="w-10 h-10 text-amber-600 mb-3" />
              <h4 className="text-[16px] font-[600] text-amber-900 mb-1">
                Service In Progress
              </h4>
              <p className="text-[13px] text-amber-700 max-w-md">
                This service is currently in progress. It will be available once
                sent to you.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Upload Area for Admin */}
              {userType === "admin" && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-300 hover:border-blue-500 bg-gray-50 hover:bg-blue-50/50 rounded-[8px] p-8 flex flex-col items-center justify-center cursor-pointer transition-colors"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept=".pdf,.doc,.docx,.xls,.xlsx"
                    className="hidden"
                  />
                  <UploadCloud className="w-10 h-10 text-gray-400 mb-2" />
                  <p className="text-[14px] font-[500] text-gray-700">
                    {isUploading
                      ? "Uploading..."
                      : quoteFile
                        ? "Click to replace quote file"
                        : "Click to upload quote file"}
                  </p>
                  <p className="text-[12px] text-gray-500 mt-1">
                    Supports PDF and document formats
                  </p>
                </div>
              )}

              {/* File Display & Approval / Download Area */}
              {quoteFile ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-[#F9F9F9] border border-[#E4E4E4] rounded-[8px] gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-blue-50 text-blue-600 rounded-[8px]">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[14px] font-[600] text-[#1C1C1C] break-all">
                        {quoteFile.name || "Quote Report"}
                      </p>
                      <div className="flex items-center gap-3 text-[12px] text-[#666666] mt-0.5">
                        {quoteFile.created_at && (
                          <span>
                            Uploaded:{" "}
                            {new Date(
                              quoteFile.created_at,
                            ).toLocaleDateString()}
                          </span>
                        )}
                        {quoteFile.size && (
                          <span>Size: {formatFileSize(quoteFile.size)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
                    {userType === "agent" && price > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleApproval}
                        disabled={isTogglingApproval}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] text-xs font-semibold border transition-all cursor-pointer ${
                          isAgentApproved
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                            : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isAgentApproved
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "border-gray-400 bg-white"
                          }`}
                        >
                          {isAgentApproved && (
                            <Check size={12} strokeWidth={3} />
                          )}
                        </div>
                        <span>{isAgentApproved ? "Approved" : "Approve"}</span>
                      </button>
                    )}

                    {hasAccess ? (
                      <Button
                        onClick={handleDownload}
                        disabled={isDownloading}
                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-[500] h-[36px] px-4 rounded-[6px] text-[13px]"
                      >
                        <Download className="w-4 h-4" />
                        {isDownloading ? "Downloading..." : "Download"}
                      </Button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                        <span>
                          Payment required to download (${" "}
                          {totalWithTax.toFixed(2)})
                        </span>
                      </div>
                    )}

                    {userType === "admin" && (
                      <Button
                        variant="outline"
                        onClick={handleDelete}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700 border-red-200 h-[36px] px-3 rounded-[6px]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                userType !== "admin" && (
                  <div className="text-center py-10 text-gray-500 italic">
                    No quote report file has been uploaded by the admin yet.
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>

      <SelectMediaRequiredModal
        open={showSelectMediaModal}
        onOpenChange={setShowSelectMediaModal}
        serviceName={currentService?.name}
        actionLabel="Approve Document"
        onStartSelecting={() => {
          if (quoteFile && !isAgentApproved) {
            handleToggleApproval();
          }
        }}
      />
    </div>
  );
};

export default QuoteServiceTab;

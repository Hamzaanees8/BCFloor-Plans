"use client";
import React from "react";
import Image from "next/image";
import { MapPin, Mail, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useOrganization } from "@/app/context/OrganizationContext";
import { useOptionalWhiteLabel } from "@/app/context/Whitelabel";

interface InvoiceDocumentProps {
  invoice: any;
  editData: any;
  isEditing: boolean;
  updateItem: (index: number, field: string, value: any) => void;
  addItem: () => void;
  removeItem: (index: number) => void;
  updateTaxRate?: (val: string) => void;
  updateTaxType?: (val: string) => void;
  setEditData: (data: any) => void;
  roleSettings: any;
}

export function cleanTaxNumber(val?: string | null): string {
  if (!val) return "";
  return String(val)
    .replace(/^(GST\/HST:\s*|GST:\s*|PST:\s*|QST:\s*|US State Tax ID:\s*|Tax ID:\s*)/i, "")
    .replace(/^GST\s*:\s*/i, "")
    .replace(/^PST\s*:\s*/i, "")
    .replace(/^HST\s*:\s*/i, "")
    .trim();
}

const InvoiceDocument = ({
  invoice,
  editData,
  isEditing,
  updateItem,
  addItem,
  removeItem,
  setEditData,
  roleSettings,
}: InvoiceDocumentProps) => {
  const { organization } = useOrganization();
  const currentOrg = organization as any;
  const whiteLabelContext = useOptionalWhiteLabel();
  const organizations = whiteLabelContext?.organizations || [];

  if (!invoice) return null;

  // Default settings if roleSettings is not provided (defensive)
  const settings = roleSettings || { pageTabColor: "#000", pageBg: "#fff" };

  // Find the organization specifically associated with this invoice
  const invoiceOrg = organizations.find(
    (org: any) =>
      org.id === invoice.organization_id ||
      org.uuid === invoice.organization_id ||
      org.uuid === invoice.organization_uuid,
  ) as any;

  const invOrg = invoice.organization as any;

  const orgName =
    invoiceOrg?.name || invOrg?.name || currentOrg?.name || "BC Floor plans";

  // Attempt to extract logo from all possible nested structures
  const orgWlsLogo =
    invoiceOrg?.white_label_styles?.admin?.logo ||
    invoiceOrg?.white_label_styles?.vendor?.logo ||
    invoiceOrg?.white_label_styles?.agent?.logo;
  const invoiceOrgWlsLogo =
    invOrg?.white_label_styles?.admin?.logo ||
    invOrg?.white_label_styles?.vendor?.logo ||
    invOrg?.white_label_styles?.agent?.logo;
  const companyLogoUrl =
    invoiceOrg?.company_logos_urls?.find((l: any) => l.type === "primary_logo")
      ?.url ||
    invoiceOrg?.company_logos_urls?.[0]?.url ||
    invOrg?.company_logos_urls?.find((l: any) => l.type === "primary_logo")
      ?.url ||
    invOrg?.company_logos_urls?.[0]?.url;

  let logoUrl =
    companyLogoUrl ||
    invoiceOrg?.logo_url ||
    invoiceOrg?.logo ||
    invoiceOrg?.branding?.logo ||
    orgWlsLogo ||
    invOrg?.logo_url ||
    invOrg?.logo ||
    invOrg?.branding?.logo ||
    invoiceOrgWlsLogo ||
    settings?.logo ||
    currentOrg?.branding?.logo;

  const isBcf =
    orgName.toLowerCase().includes("bcf") ||
    orgName.toLowerCase().includes("bc floor plans");
  if (!logoUrl && isBcf) {
    logoUrl = "/bcfloor.png";
  }

  const province = (
    invoice?.order?.property?.province ||
    invoice?.order?.property?.state ||
    invoice?.agent?.headquarter_province ||
    "BC"
  )
    .toUpperCase()
    .trim();

  const isHstProvince = ["ON", "ONTARIO", "NB", "NEW BRUNSWICK", "NL", "NEWFOUNDLAND", "NS", "NOVA SCOTIA", "PE", "PRINCE EDWARD ISLAND"].includes(province);
  const hasPst = ["BC", "BRITISH COLUMBIA", "SK", "SASKATCHEWAN", "MB", "MANITOBA", "QC", "QUEBEC"].includes(province);

  const isVendorInvoice = !!(invoice.vendor || invoice.vendor_details || invoice.vendor_id);
  const displayData = isEditing ? editData : invoice;
  const effectiveTaxRate = parseFloat(String(displayData.tax_rate ?? invoice.tax_rate ?? 0)) || 0;
  const vendorSettingsObj = invoice.vendor?.settings;
  const isVendorTaxDisabled =
    isVendorInvoice &&
    (vendorSettingsObj?.tax_enabled === false ||
      vendorSettingsObj?.tax_enabled === 0 ||
      vendorSettingsObj?.tax_exempt === true ||
      vendorSettingsObj?.tax_exempt === 1 ||
      effectiveTaxRate <= 0);
  const paidAmount = parseFloat(displayData.paid_amount || invoice.paid_amount || 0);
  const refundedAmount = parseFloat(displayData.refunded_amount || invoice.refunded_amount || 0);
  const netPaid = Math.max(0, paidAmount - refundedAmount);
  const grandTotal = parseFloat(displayData.total || displayData.total_amount || invoice.total || "0");
  const balanceDue = Math.max(0, grandTotal - netPaid);

  // Resolved Org details (Payer)
  const currentOrgDetails = displayData.org_details || invoice.org_details || {};
  const displayOrgName = currentOrgDetails.name || displayData.org_name || invoiceOrg?.name || invOrg?.name || currentOrg?.name || "BC Floor plans";
  const displayOrgEmail = currentOrgDetails.email || displayData.org_email || invoiceOrg?.contact_email || invoiceOrg?.from_email || invOrg?.contact_email || invOrg?.from_email || currentOrg?.contact_email || currentOrg?.from_email || "info@bcfloorplans.com";
  const displayOrgPhone = currentOrgDetails.phone || displayData.org_phone || invoiceOrg?.phone || invOrg?.phone || "";
  const displayOrgAddress = currentOrgDetails.address || displayData.org_address || invoiceOrg?.address || invOrg?.address || "";

  // Resolved Vendor details (Payee)
  const currentVendorDetails = displayData.vendor_details || invoice.vendor_details || {};
  const displayVendorName = currentVendorDetails.name || (currentVendorDetails.first_name ? `${currentVendorDetails.first_name} ${currentVendorDetails.last_name || ''}`.trim() : '') || (invoice.vendor ? `${invoice.vendor.first_name} ${invoice.vendor.last_name}`.trim() : "Vendor");
  const displayVendorCompany = currentVendorDetails.company_name || invoice.vendor?.company?.name || invoice.vendor?.company_name || "";
  const displayVendorEmail = currentVendorDetails.email || invoice.vendor?.email || "";
  const displayVendorPhone = currentVendorDetails.phone || invoice.vendor?.primary_phone || invoice.vendor?.phone || "";
  const displayVendorAddress = currentVendorDetails.address || (invoice.vendor?.addresses?.[0] ? `${invoice.vendor.addresses[0].address_line_1 || ''}, ${invoice.vendor.addresses[0].city || ''}` : "");
  const rawTaxNumber = displayData.tax_number || currentVendorDetails.tax_number || invoice.tax_number || invoice.vendor?.tax_number || invoice.vendor?.settings?.tax_number || "";
  const displayTaxNumber = cleanTaxNumber(rawTaxNumber);

  // Split invoice extraction
  const rawCo = invoice.order?.co_agents || invoice.co_agents || invoice.order?.coagents;
  let coAgentsList: any[] = [];
  if (Array.isArray(rawCo)) {
    coAgentsList = rawCo;
  } else if (typeof rawCo === "string") {
    try {
      const parsed = JSON.parse(rawCo);
      if (Array.isArray(parsed)) coAgentsList = parsed;
    } catch {}
  }

  const isSplitInvoice =
    Boolean(invoice.split_details) ||
    Boolean(invoice.split_invoice) ||
    Boolean(invoice.order?.split_invoice) ||
    coAgentsList.some((ca: any) => Number(ca.split || ca.split_percentage || ca.percentage || 0) > 0);

  let splitParticipants: {
    name: string;
    email: string;
    role: string;
    percentage: number;
    amount: number;
  }[] = [];
  const currentAgentId = invoice.agent_id ?? invoice.agent?.id;
  const currentAgentUuid = invoice.agent?.uuid ?? invoice.agent_uuid;
  const currentAgentEmail = (invoice.agent?.email || invoice.agent_email || "").toLowerCase();

  if (invoice.split_details?.splits && Array.isArray(invoice.split_details.splits)) {
    const currentAllocation = invoice.split_details.splits.find((s: any) =>
      (currentAgentId != null && String(s.agent_id) === String(currentAgentId)) ||
      (currentAgentUuid && s.agent_uuid === currentAgentUuid) ||
      (currentAgentEmail && (s.email || "").toLowerCase() === currentAgentEmail)
    );

    splitParticipants = currentAllocation ? [currentAllocation].map((s: any) => {
      const pct = Number(s.percentage || s.split || 0);
      return {
        name: s.name || (s.first_name ? `${s.first_name} ${s.last_name || ''}`.trim() : (s.type === 'primary' ? 'Primary Agent' : 'Co-Agent')),
        email: s.email || '',
        role: s.type === 'primary' ? 'Primary Agent' : 'Co-Agent',
        percentage: pct,
        amount: grandTotal,
      };
    }) : [];
  } else if (isSplitInvoice && coAgentsList.length > 0) {
    const totalCoSplit = coAgentsList.reduce(
      (acc, ca) => acc + Number(ca.split || ca.split_percentage || ca.percentage || 0),
      0
    );
    const primarySplit = Math.max(0, 100 - totalCoSplit);

    const participants = [{
      name: `${invoice.agent?.first_name || ''} ${invoice.agent?.last_name || ''}`.trim() || 'Primary Agent',
      email: invoice.agent?.email || '',
      role: 'Primary Agent',
      percentage: primarySplit,
      agent_id: invoice.agent_id ?? invoice.agent?.id,
      agent_uuid: invoice.agent?.uuid ?? invoice.agent_uuid,
    }, ...coAgentsList.map((ca: any) => {
      const pct = Number(ca.split || ca.split_percentage || ca.percentage || 0);
      return {
        name: ca.name || (ca.first_name ? `${ca.first_name} ${ca.last_name || ''}`.trim() : 'Co-Agent'),
        email: ca.email || '',
        role: 'Co-Agent',
        percentage: pct,
        agent_id: ca.agent_id ?? ca.id,
        agent_uuid: ca.agent_uuid ?? ca.uuid,
      };
    })];
    const currentAllocation = participants.find((participant: any) =>
      (currentAgentId != null && String(participant.agent_id) === String(currentAgentId)) ||
      (currentAgentUuid && participant.agent_uuid === currentAgentUuid) ||
      (currentAgentEmail && participant.email.toLowerCase() === currentAgentEmail)
    );

    if (currentAllocation) {
      splitParticipants = [{ ...currentAllocation, amount: grandTotal }];
    }
  }

  return (
    <div
      id="invoice-download-content"
      className="relative bg-white p-4 md:p-12 rounded-lg border-2 border-gray-100 shadow-2xl mx-auto w-full max-w-[950px] flex flex-col overflow-x-hidden"
    >
      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start mb-6 md:mb-12 gap-6 md:gap-0">
        <div>
          <div className="flex border-box items-center gap-3 mb-4 md:mb-6">
            {logoUrl && (
              <Image
                src={logoUrl}
                alt="Organization Logo"
                width={60}
                height={60}
                className="object-contain"
              />
            )}
            <span className="text-xl md:text-2xl font-bold tracking-tight text-gray-900 leading-normal mb-0 pb-0">
              {displayOrgName}
            </span>
          </div>
          <div className="space-y-1">
            <p className="text-xs md:text-sm font-medium text-gray-600">
              Invoice Number:{" "}
              <span className="text-gray-900">#{invoice.invoice_number || invoice.id}</span>
            </p>
            <p className="text-xs md:text-sm font-medium text-gray-600">
              Date:{" "}
              <span className="text-gray-900">
                {new Date(
                  invoice.issued_at || invoice.created_at,
                ).toLocaleDateString()}
              </span>
            </p>
            <div className="mt-2">
              {(() => {
                const status = (invoice.status || "unpaid").toLowerCase();
                const statusStyles: Record<string, string> = {
                  paid: "bg-[#6BAE41]/10 text-[#6BAE41]",
                  issued: "bg-blue-100 text-blue-600",
                  unpaid: "bg-orange-100 text-orange-600",
                  draft: "bg-amber-100 text-amber-600",
                  pending_payment: "bg-blue-100 text-blue-600",
                  void: "bg-gray-100 text-gray-400",
                  partially_paid: "bg-yellow-100 text-yellow-700",
                  partial: "bg-yellow-100 text-yellow-700",
                  refunded: "bg-red-100 text-red-600",
                  partially_refunded: "bg-amber-50 text-amber-700 border border-amber-300",
                  partial_refunded: "bg-amber-50 text-amber-700 border border-amber-300",
                };
                return (
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] leading-normal font-bold uppercase ${statusStyles[status] || statusStyles.unpaid}`}
                  >
                    {status.replace(/_/g, ' ')}
                  </span>
                );
              })()}
            </div>
          </div>
        </div>
        <div className="relative md:absolute md:top-12 right-0 flex items-stretch gap-1 md:gap-1.5 self-stretch md:self-auto">
          <div
            style={{ backgroundColor: settings.pageTabColor }}
            className="w-1"
          ></div>
          <div
            style={{ backgroundColor: settings.pageTabColor }}
            className="w-2 md:w-3"
          ></div>
          <div
            style={{ backgroundColor: settings.pageTabColor }}
            className="text-white px-4 md:px-6 py-2 md:py-3 flex items-center justify-center min-w-[150px] md:min-w-[300px] flex-grow md:flex-grow-0"
          >
            <h1
              className="text-xl md:text-[32px] font-bold uppercase tracking-wider"
              style={{ lineHeight: "1.2" }}
            >
              Invoice
            </h1>
          </div>
        </div>
      </div>

      <div
        className="h-px w-full mb-6 md:mb-10 opacity-30"
        style={{ backgroundColor: settings.pageTabColor }}
      ></div>

      {/* Bill From/To Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 mb-8 md:mb-12 px-2 md:px-4">
        {/* Bill From */}
        <div className="bg-gray-50/70 p-3 md:p-4 rounded-lg border border-gray-100">
          <h3
            className="text-xs font-bold uppercase tracking-widest mb-2 md:mb-3 flex items-center justify-between"
            style={{ color: settings.pageTabColor }}
          >
            <span>Bill From:</span>
            {isEditing && <span className="text-[10px] text-gray-400 font-normal lowercase">(organization)</span>}
          </h3>
          {isEditing ? (
            <div className="space-y-2 text-xs">
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Organization / Payer Name</label>
                <Input
                  value={currentOrgDetails.name ?? displayOrgName}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      org_details: { ...currentOrgDetails, name: e.target.value },
                    })
                  }
                  className="h-7 text-xs bg-white"
                  placeholder="Organization name"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Contact Email</label>
                <Input
                  value={currentOrgDetails.email ?? displayOrgEmail}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      org_details: { ...currentOrgDetails, email: e.target.value },
                    })
                  }
                  className="h-7 text-xs bg-white"
                  placeholder="Billing email"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Phone (optional)</label>
                <Input
                  value={currentOrgDetails.phone ?? displayOrgPhone}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      org_details: { ...currentOrgDetails, phone: e.target.value },
                    })
                  }
                  className="h-7 text-xs bg-white"
                  placeholder="Phone number"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Address (optional)</label>
                <Input
                  value={currentOrgDetails.address ?? displayOrgAddress}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      org_details: { ...currentOrgDetails, address: e.target.value },
                    })
                  }
                  className="h-7 text-xs bg-white"
                  placeholder="Organization address"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1 md:space-y-1.5 text-xs md:text-sm text-gray-600">
              <p className="font-bold text-gray-900">{displayOrgName}</p>
              <p className="flex items-center gap-2">
                <Mail size={13} className="shrink-0" style={{ color: settings.pageTabColor }} />
                <span>{displayOrgEmail}</span>
              </p>
              {displayOrgPhone && <p className="text-xs">{displayOrgPhone}</p>}
              {displayOrgAddress && <p className="text-xs text-gray-500">{displayOrgAddress}</p>}
            </div>
          )}
        </div>

        {/* Bill To */}
        <div className="bg-gray-50/70 p-3 md:p-4 rounded-lg border border-gray-100">
          <h3
            className="text-xs font-bold uppercase tracking-widest mb-2 md:mb-3 flex items-center justify-between"
            style={{ color: settings.pageTabColor }}
          >
            <span>Bill To:</span>
            {isEditing && <span className="text-[10px] text-gray-400 font-normal lowercase">({isVendorInvoice ? 'vendor' : 'agent'})</span>}
          </h3>
          {isEditing && isVendorInvoice ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Vendor Name</label>
                  <Input
                    value={currentVendorDetails.name ?? displayVendorName}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        vendor_details: { ...currentVendorDetails, name: e.target.value },
                      })
                    }
                    className="h-7 text-xs bg-white"
                    placeholder="Vendor contact name"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Company / Business</label>
                  <Input
                    value={currentVendorDetails.company_name ?? displayVendorCompany}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        vendor_details: { ...currentVendorDetails, company_name: e.target.value },
                      })
                    }
                    className="h-7 text-xs bg-white"
                    placeholder="Company name"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Email</label>
                  <Input
                    value={currentVendorDetails.email ?? displayVendorEmail}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        vendor_details: { ...currentVendorDetails, email: e.target.value },
                      })
                    }
                    className="h-7 text-xs bg-white"
                    placeholder="Vendor email"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Phone</label>
                  <Input
                    value={currentVendorDetails.phone ?? displayVendorPhone}
                    onChange={(e) =>
                      setEditData({
                        ...editData,
                        vendor_details: { ...currentVendorDetails, phone: e.target.value },
                      })
                    }
                    className="h-7 text-xs bg-white"
                    placeholder="Phone"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Vendor Address</label>
                <Input
                  value={currentVendorDetails.address ?? displayVendorAddress}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      vendor_details: { ...currentVendorDetails, address: e.target.value },
                    })
                  }
                  className="h-7 text-xs bg-white"
                  placeholder="Billing / street address"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-gray-200">
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Tax ID / Number</label>
                  <Input
                    value={cleanTaxNumber(displayData.tax_number ?? displayTaxNumber)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditData({
                        ...editData,
                        tax_number: val,
                        vendor_details: { ...currentVendorDetails, tax_number: val },
                      });
                    }}
                    className="h-7 text-xs bg-white font-mono"
                    placeholder="e.g. 123456789 RT0001"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Tax Type</label>
                  <Input
                    value={displayData.tax_type ?? "GST"}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const rate = parseFloat(displayData.tax_rate) || 0;
                      const taxAmt = parseFloat(displayData.tax_amount) || 0;
                      const key = (nextType || "TAX").trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
                      setEditData({
                        ...editData,
                        tax_type: nextType,
                        tax_details: rate > 0 ? { [key]: { rate, amount: taxAmt } } : {},
                      });
                    }}
                    className="h-7 text-xs bg-white"
                    placeholder="e.g. GST, HST"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-gray-500 block mb-0.5">Tax Rate (%)</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={displayData.tax_rate ?? 0}
                    onChange={(e) => {
                      const rate = parseFloat(e.target.value) || 0;
                      const subtotal = (displayData.items || []).reduce(
                        (acc: number, item: any) =>
                          acc + (parseFloat(item.quantity || 1) * parseFloat(item.unit_price || item.amount || 0) || 0),
                        0
                      );
                      const taxAmount = subtotal * (rate / 100);
                      const taxTypeKey = (displayData.tax_type || "GST")
                        .trim()
                        .toUpperCase()
                        .replace(/[^A-Z0-9_]/g, "_");
                      setEditData({
                        ...editData,
                        tax_rate: e.target.value,
                        subtotal: subtotal.toFixed(2),
                        tax_amount: taxAmount.toFixed(2),
                        tax_details: rate > 0 ? { [taxTypeKey]: { rate, amount: Number(taxAmount.toFixed(2)) } } : {},
                        total: (subtotal + taxAmount).toFixed(2),
                      });
                    }}
                    className="h-7 text-xs bg-white font-bold"
                    placeholder="5.00"
                  />
                </div>
              </div>
            </div>
          ) : isVendorInvoice ? (
            <div className="space-y-1 md:space-y-1.5 text-xs md:text-sm text-gray-600">
              <p className="font-bold text-gray-900">{displayVendorName}</p>
              {displayVendorCompany && <p className="text-gray-700 font-medium">{displayVendorCompany}</p>}
              {displayVendorEmail && (
                <p className="flex items-center gap-2">
                  <Mail size={13} className="shrink-0" style={{ color: settings.pageTabColor }} />
                  <span>{displayVendorEmail}</span>
                </p>
              )}
              {displayVendorPhone && <p className="text-xs">{displayVendorPhone}</p>}
              {displayVendorAddress && <p className="text-xs text-gray-500">{displayVendorAddress}</p>}
              {displayTaxNumber && (
                <div className="flex items-center gap-2 pt-1 mt-1 border-t border-gray-100 text-[11px]">
                  <span className="font-bold uppercase" style={{ color: settings.pageTabColor }}>Tax ID:</span>
                  <span className="font-mono text-gray-800">{displayTaxNumber}</span>
                  {displayData.tax_type && <span className="text-gray-500">({displayData.tax_type})</span>}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-1 md:space-y-2 text-xs md:text-sm text-gray-600">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-gray-900">
                  {invoice.agent?.first_name} {invoice.agent?.last_name}
                </p>
                {isSplitInvoice && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800 border border-blue-200 uppercase tracking-wider">
                    {invoice.split_details?.merged_full_order
                      ? 'Merged (100%)'
                      : invoice.agent_type === 'co-agent'
                        ? 'Co-Agent Split'
                        : 'Primary Agent Split'}
                  </span>
                )}
              </div>
              <p className="flex items-start gap-2">
                <MapPin
                  size={14}
                  className="shrink-0 mt-0.5"
                  style={{ color: settings.pageTabColor }}
                />{" "}
                <span>
                  {invoice.order?.property?.address},{" "}
                  {invoice.order?.property?.city},{" "}
                  {invoice.order?.property?.province}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Mail
                  size={14}
                  className="shrink-0"
                  style={{ color: settings.pageTabColor }}
                />{" "}
                <span>{invoice.agent?.email}</span>
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Items Table */}
      <div className="flex-grow w-full">
        <table className="w-full block md:table">
          <thead className="hidden md:table-header-group">
            <tr
              className="border-t-2 border-opacity-30 text-[10px] font-bold uppercase text-gray-500"
              style={{ borderColor: settings.pageTabColor }}
            >
              <th className="py-3 md:py-4 text-left px-2 md:px-4 w-[46%]">
                Item Description
              </th>
              <th className="py-3 md:py-4 text-center w-[16%]">Quantity</th>
              {isEditing ? (
                <>
                  <th className="py-3 md:py-4 text-center w-[14%]">Rate ($)</th>
                  <th className="py-3 md:py-4 text-center w-[14%]">Taxable</th>
                  <th className="py-3 md:py-4 text-right px-2 md:px-4 w-[10%]">Amount</th>
                </>
              ) : (
                <th className="py-3 md:py-4 text-right px-2 md:px-4 w-[38%]">
                  Amount
                </th>
              )}
            </tr>
          </thead>
          <tbody className="block md:table-row-group divide-y-0 md:divide-y md:divide-gray-200 italic-text-container">
            {(isEditing ? editData.items : invoice.items || []).map(
              (item: any, idx: number) => {
                const productOptionObj = !item.is_extra
                  ? (item.order_service?.option || item.orderService?.option)
                  : null;
                const serviceOption = productOptionObj?.title;
                const serviceOptionQtyRaw = productOptionObj?.quantity;
                const hasOptionQty =
                  serviceOptionQtyRaw !== null &&
                  serviceOptionQtyRaw !== undefined &&
                  String(serviceOptionQtyRaw).trim() !== "" &&
                  (!Number.isNaN(Number(serviceOptionQtyRaw))
                    ? Number(serviceOptionQtyRaw) > 0
                    : true);
                const optionSqFtRangeStr = String(productOptionObj?.sq_ft_range ?? "").trim();
                const hasMeaningfulSqFtRange = Boolean(
                  optionSqFtRangeStr &&
                  !["0", "null", "none", "n/a", "-"].includes(optionSqFtRangeStr.toLowerCase())
                );
                const optionSqFtRate = Number(productOptionObj?.sq_ft_rate ?? 0);
                const serviceNameLower = String(
                  item.order_service?.service?.name ||
                  item.orderService?.service?.name ||
                  item.description ||
                  ""
                ).toLowerCase();
                const isSqFtService = Boolean(
                  productOptionObj &&
                  !hasOptionQty &&
                  (hasMeaningfulSqFtRange ||
                    optionSqFtRate > 0 ||
                    serviceNameLower.includes("floor plan") ||
                    serviceNameLower.includes("floorplan") ||
                    serviceNameLower.includes("matterport"))
                );
                const propertySqFtRaw =
                  item.property_sq_ft ??
                  invoice?.order?.property?.square_footage ??
                  0;
                const propertySqFt = Number(propertySqFtRaw) > 0 ? Number(propertySqFtRaw) : 0;
                const optionDetailLabel = isSqFtService ? "Sq Ft" : "Included Qty";
                const optionDetailValue = isSqFtService
                  ? (propertySqFt > 0
                      ? `${propertySqFt.toLocaleString()} sq ft`
                      : (hasMeaningfulSqFtRange && optionSqFtRangeStr.toLowerCase() !== String(serviceOption || "").trim().toLowerCase()
                          ? optionSqFtRangeStr
                          : ""))
                  : (hasOptionQty ? String(serviceOptionQtyRaw).trim() : "");
                const gstEnabled = item.gst_enabled !== undefined ? Boolean(item.gst_enabled) : true;
                const pstEnabled = item.pst_enabled !== undefined ? Boolean(item.pst_enabled) : false;
                const itemOrderService = item.order_service || item.orderService;
                const isItemPaid = isVendorInvoice
                  ? false
                  : Number(item.amount) > 0 &&
                    (item.item_status === "paid" ||
                      item.is_paid ||
                      String(itemOrderService?.payment_status || "").toUpperCase() === "PAID");

                return (
                  <tr
                    key={idx}
                    className="group bg-[#F8F9FA] md:odd:bg-white md:even:bg-gray-50/80 hover:bg-gray-100/70 transition-colors block md:table-row border border-[#E5E7EB] md:border-0 md:border-b md:border-gray-200 rounded-[8px] md:rounded-none p-3 md:p-0 mb-3 md:mb-0"
                  >
                    {/* Mobile layout wrapper - only visible on mobile */}
                    <td className="md:hidden block w-full">
                      <div className="flex flex-col gap-2 w-full">
                        {/* Top row: Description and Option */}
                        <div className="flex justify-between items-start w-full gap-2">
                          <div className="flex-grow">
                            {isEditing ? (
                              <Textarea
                                value={item.description}
                                onChange={(e) =>
                                  updateItem(idx, "description", e.target.value)
                                }
                                className="font-medium text-gray-900 min-h-[80px] w-full text-sm bg-white p-2 leading-relaxed resize-y"
                                rows={3}
                                placeholder="Item description"
                              />
                            ) : (
                              <span className="font-bold text-gray-900 text-sm leading-relaxed block whitespace-pre-line">
                                {item.description}
                              </span>
                            )}
                            {serviceOption && (
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug text-gray-500">
                                <span>
                                  <span className="font-medium text-gray-600">Option:</span>{" "}
                                  <span className="text-gray-800">{serviceOption}</span>
                                </span>
                                {optionDetailValue && (
                                  <>
                                    <span className="text-gray-300">•</span>
                                    <span>
                                      <span className="font-medium text-gray-600">{optionDetailLabel}:</span>{" "}
                                      <span className="text-gray-800">{optionDetailValue}</span>
                                    </span>
                                  </>
                                )}
                              </div>
                            )}
                            {isItemPaid && (
                              <span className="inline-block mt-1.5 ml-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#6BAE41] text-white">
                                Paid
                              </span>
                            )}
                            {item.item_status === "refunded" && (
                              <span className="inline-block mt-1.5 ml-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300">
                                Refunded
                              </span>
                            )}
                          </div>
                          {isEditing && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50 shrink-0 bg-white"
                              onClick={() => removeItem(idx)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>

                        {/* Middle row for editing: Tax toggles */}
                        {isEditing && !isVendorTaxDisabled && (
                          <div className="flex items-center gap-4 bg-gray-100/70 p-2 rounded text-xs">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <Checkbox
                                checked={gstEnabled}
                                onCheckedChange={(val) => updateItem(idx, "gst_enabled", !!val)}
                              />
                              <span className="font-medium text-gray-700">
                                {isHstProvince ? "HST (Taxable)" : "GST (5%)"}
                              </span>
                            </label>
                            {hasPst && (
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <Checkbox
                                  checked={pstEnabled}
                                  onCheckedChange={(val) => updateItem(idx, "pst_enabled", !!val)}
                                />
                                <span className="font-medium text-gray-700">PST (7%)</span>
                              </label>
                            )}
                          </div>
                        )}

                        {/* Bottom row: Qty, Rate, Total Amount */}
                        <div className="flex justify-between items-end w-full mt-1 bg-white p-2.5 rounded-[6px] border border-[#EEEEEE] shadow-sm">
                          <div className="flex items-center gap-3">
                            <div className="flex flex-col">
                              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">
                                Qty
                              </span>
                              {isEditing ? (
                                <Input
                                  type="number"
                                  min="0.01"
                                  step="1"
                                  value={item.quantity}
                                  onChange={(e) =>
                                    updateItem(idx, "quantity", e.target.value)
                                  }
                                  className="w-24 text-center h-7 text-xs"
                                />
                              ) : (
                                <span className="text-sm font-semibold text-gray-700">
                                  {item.quantity}
                                </span>
                              )}
                            </div>
                            {isEditing && (
                              <div className="flex flex-col">
                                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">
                                  Rate
                                </span>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={item.unit_price}
                                  onChange={(e) =>
                                    updateItem(
                                      idx,
                                      "unit_price",
                                      e.target.value,
                                    )
                                  }
                                  className="w-28 text-right h-7 text-xs font-black"
                                />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col items-end">
                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">
                              Amount
                            </span>
                            <span className="text-sm font-bold text-gray-900">
                              {isEditing
                                ? (Number(item.quantity * item.unit_price || 0) < 0 
                                    ? `-$${Math.abs(Number(item.quantity * item.unit_price || 0)).toFixed(2)}` 
                                    : `$${Number(item.quantity * item.unit_price || 0).toFixed(2)}`)
                                : (Number(item.amount || 0) < 0 
                                    ? `-$${Math.abs(Number(item.amount || 0)).toFixed(2)}` 
                                    : `$${Number(item.amount || 0).toFixed(2)}`)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Desktop layout wrapper - hidden on mobile */}
                    <td className="hidden md:table-cell py-3 md:py-4 px-2 md:px-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-start gap-2 flex-wrap">
                          {isEditing ? (
                            <Textarea
                              value={item.description}
                              onChange={(e) =>
                                updateItem(idx, "description", e.target.value)
                              }
                              className="font-medium text-gray-900 min-h-[84px] flex-grow text-xs md:text-sm bg-white p-2 leading-relaxed resize-y"
                              rows={3}
                            />
                          ) : (
                            <span className="font-medium text-gray-900 text-xs md:text-sm leading-relaxed whitespace-pre-line">
                              {item.description}
                            </span>
                          )}
                          {isItemPaid && (
                            <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#6BAE41] text-white min-w-fit">
                              Paid
                            </span>
                          )}
                          {item.item_status === "refunded" && (
                            <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300 min-w-fit">
                              Refunded
                            </span>
                          )}
                        </div>
                        {serviceOption && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug text-gray-500">
                            <span>
                              <span className="font-medium text-gray-600">Option:</span>{" "}
                              <span className="text-gray-800">{serviceOption}</span>
                            </span>
                            {optionDetailValue && (
                              <>
                                <span className="text-gray-300">•</span>
                                <span>
                                  <span className="font-medium text-gray-600">{optionDetailLabel}:</span>{" "}
                                  <span className="text-gray-800">{optionDetailValue}</span>
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        {item.pay_type === "per_sq_ft" && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-600 mt-1">
                            {Number(item.property_sq_ft ?? 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-gray-100 border border-gray-200 font-medium">
                                Property: {Number(item.property_sq_ft).toLocaleString()} sq ft
                              </span>
                            )}
                            {Number(item.payable_sq_ft ?? 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                                Payable: {Number(item.payable_sq_ft).toLocaleString()} sq ft
                              </span>
                            )}
                            {item.allowance_enabled && Number(item.other_areas_sq_ft ?? 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                                Other Areas: {Number(item.other_areas_sq_ft).toLocaleString()} sq ft (Free limit: {Number(item.free_allowance_limit ?? 0).toLocaleString()} sq ft)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="hidden md:table-cell py-3 md:py-4 text-center text-gray-700 font-medium text-xs md:text-sm">
                      {isEditing ? (
                        <div className="flex flex-col items-center gap-1">
                          <Input
                            type="number"
                            min="0.01"
                            step="1"
                            value={item.quantity}
                            onChange={(e) =>
                              updateItem(idx, "quantity", e.target.value)
                            }
                            className="w-24 mx-auto text-center h-8"
                          />
                          {item.pay_type === "per_sq_ft" && !item.min_price_applied && (
                            <span className="text-[10px] text-gray-400 font-medium">sq ft</span>
                          )}
                        </div>
                      ) : (
                        item.quantity
                      )}
                    </td>
                    {isEditing ? (
                      <>
                        <td className="hidden md:table-cell py-3 md:py-4 text-center">
                          <Input
                            type="number"
                            step="0.01"
                            value={item.unit_price}
                            onChange={(e) =>
                              updateItem(idx, "unit_price", e.target.value)
                            }
                            className="w-28 mx-auto text-right h-8 font-semibold text-xs"
                          />
                        </td>
                        <td className="hidden md:table-cell py-3 md:py-4 text-center">
                          {isVendorTaxDisabled ? (
                            <span className="text-[11px] text-gray-400 italic">No Tax</span>
                          ) : (
                            <div className="flex flex-col items-center gap-1.5 text-[11px]">
                              <label className="flex items-center gap-1 cursor-pointer">
                                <Checkbox
                                  checked={gstEnabled}
                                  onCheckedChange={(val) => updateItem(idx, "gst_enabled", !!val)}
                                />
                                <span className="text-gray-600 font-medium">
                                  {isHstProvince ? "HST" : "GST"}
                                </span>
                              </label>
                              {hasPst && (
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <Checkbox
                                    checked={pstEnabled}
                                    onCheckedChange={(val) => updateItem(idx, "pst_enabled", !!val)}
                                  />
                                  <span className="text-gray-600 font-medium">PST</span>
                                </label>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="hidden md:table-cell py-3 md:py-4 text-right font-medium text-gray-900 px-2 md:px-4 text-xs md:text-sm">
                          <div className="flex items-center justify-end gap-2">
                            <span className="font-bold">
                              {Number(item.quantity * item.unit_price || 0) < 0
                                ? `-$${Math.abs(Number(item.quantity * item.unit_price || 0)).toFixed(2)}`
                                : `$${Number(item.quantity * item.unit_price || 0).toFixed(2)}`}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => removeItem(idx)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <td className="hidden md:table-cell py-3 md:py-4 text-right font-medium text-gray-900 px-2 md:px-4 text-xs md:text-sm">
                        {parseFloat(item.amount || "0") < 0 
                          ? `-$${Math.abs(parseFloat(item.amount || "0")).toFixed(2)}` 
                          : `$${parseFloat(item.amount || "0").toFixed(2)}`}
                      </td>
                    )}
                  </tr>
                );
              },
            )}
          </tbody>
        </table>

        {isEditing && (
          <div className="mt-4 flex justify-start">
            <Button
              variant="outline"
              size="sm"
              onClick={addItem}
              className="bg-white hover:brightness-95 flex items-center gap-2 border-[1px]"
              style={{
                color: settings.pageTabColor,
                borderColor: settings.pageTabColor,
              }}
            >
              <Plus className="h-4 w-4" /> Add Line Item
            </Button>
          </div>
        )}
      </div>

      {/* Invoice Split Distribution Section */}
      {splitParticipants.length > 0 && (
        <div className="mt-6 p-4 rounded-lg bg-[#F8F9FA] border border-[#E0E0E0]">
          <div className="flex items-center justify-between mb-3 border-b border-gray-200 pb-2">
            <h4
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: settings.pageTabColor }}
            >
              {splitParticipants.length === 1 ? "Invoice Allocation" : "Invoice Split Distribution"}
            </h4>
            <span className="text-[11px] font-semibold text-gray-500">
              {splitParticipants.length === 1
                ? `${invoice.split_details?.merged_full_order ? 100 : splitParticipants[0].percentage}% of order; amount due on this invoice`
                : "Total 100% Split"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {splitParticipants.map((part, idx) => (
              <div
                key={idx}
                className="bg-white p-3 rounded-md border border-gray-200 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className="font-bold text-xs text-gray-900 truncate"
                      title={part.name}
                    >
                      {part.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {invoice.split_details?.merged_full_order &&
                      splitParticipants.length === 1
                        ? 100
                        : part.percentage}%
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 truncate">{part.email}</p>
                  <p className="text-[10px] text-gray-400 uppercase font-semibold">
                    {part.role}
                  </p>
                </div>
                <div className="mt-2 pt-2 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-[11px] text-gray-500 font-medium">
                    Share:
                  </span>
                  <span className="text-xs font-bold text-gray-900">
                    ${part.amount.toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Totals */}
      <div className="mt-6 md:mt-12 pt-4 md:pt-8 border-t border-gray-100 flex flex-col md:flex-row justify-between items-stretch md:items-end gap-6 md:gap-0">
        <div className="max-w-xs flex-grow mr-0 md:mr-10">
          <h4
            className="text-xs font-bold uppercase tracking-widest mb-2 md:mb-4"
            style={{ color: settings.pageTabColor }}
          >
            Notes:
          </h4>
          {isEditing ? (
            <Textarea
              value={editData.notes || ""}
              onChange={(e) =>
                setEditData({ ...editData, notes: e.target.value })
              }
              className="text-[10px] text-gray-600 h-20"
              placeholder="Add notes..."
            />
          ) : (
            <p className="text-[10px] text-gray-400 leading-relaxed italic">
              {invoice.notes ||
                "Payment is due within 30 days of issuance. Please include the invoice number with your payment. Thank you for your business!"}
            </p>
          )}
        </div>
        <div className="w-full md:w-80 space-y-2 md:space-y-3">
          <div className="flex justify-between text-xs md:text-sm">
            <span className="text-gray-500 font-medium uppercase tracking-wider text-[10px] md:text-xs">
              {isVendorInvoice ? "Billed Amount (Services):" : "Subtotal:"}
            </span>
            <span className="font-bold text-gray-900">
              $
              {(
                parseFloat(
                  String(isEditing ? editData.subtotal : invoice.subtotal || "0"),
                ) || 0
              ).toFixed(2)}
            </span>
          </div>

          {(() => {
            const travelAmt =
              parseFloat(
                String(
                  isEditing
                    ? (editData.travel_amount ??
                        editData.items?.find((i: any) => i.type === "travel")
                          ?.amount ??
                        0)
                    : (invoice.travel_amount ?? 0),
                ),
              ) || 0;
            return travelAmt > 0 ? (
              <div className="flex justify-between text-xs md:text-sm">
                <span className="text-gray-500 font-medium uppercase tracking-wider text-[10px] md:text-xs">
                  Travel:
                </span>
                <span className="font-bold text-gray-900">
                  ${travelAmt.toFixed(2)}
                </span>
              </div>
            ) : null;
          })()}

          {/* Tax Breakdown */}
          {(() => {
            const currentTaxDetails = isEditing ? editData.tax_details : (invoice.tax_details || {});
            const hasBreakdown = currentTaxDetails && Object.keys(currentTaxDetails).length > 0;

            if (hasBreakdown) {
              return Object.entries(currentTaxDetails).map(([key, val]: [string, any]) => (
                <div key={key} className="flex justify-between text-xs md:text-sm items-center">
                  <span className="text-gray-500 font-medium uppercase tracking-wider text-[10px] md:text-xs">
                    {key} ({val?.rate || 0}%):
                  </span>
                  <span className="font-bold text-gray-900">
                    ${parseFloat(val?.amount || 0).toFixed(2)}
                  </span>
                </div>
              ));
            }

            const taxAmt = parseFloat(isEditing ? editData.tax_amount : invoice.tax_amount || "0");
            const taxRate = parseFloat(isEditing ? editData.tax_rate : invoice.tax_rate || "0");
            return (
              <div className="flex justify-between text-xs md:text-sm items-center">
                <span className="text-gray-500 font-medium uppercase tracking-wider text-[10px] md:text-xs">
                  Tax ({taxRate}%):
                </span>
                <span className="font-bold text-gray-900">
                  ${taxAmt.toFixed(2)}
                </span>
              </div>
            );
          })()}

          {/* Grand Total */}
          <div
            className="flex justify-between items-center px-4 md:px-5 py-3 md:py-4 text-white rounded-sm mt-4 md:mt-6"
            style={{ backgroundColor: settings.pageTabColor }}
          >
            <span className="font-bold uppercase tracking-wider text-xs md:text-sm leading-normal">
              Total ({invoice.currency || 'CAD'})
            </span>
            <span className="text-base md:text-xl font-bold leading-normal">
              ${grandTotal.toFixed(2)} {invoice.currency || 'CAD'}
            </span>
          </div>

          {/* Partial payment and refund details if paid_amount > 0 or refunded_amount > 0 */}
          {(paidAmount > 0 || refundedAmount > 0) && (
            <div className="space-y-1.5 pt-2 border-t border-gray-100">
              {paidAmount > 0 && (
                <div className="flex justify-between text-xs text-gray-600">
                  <span className="font-medium uppercase tracking-wider text-[10px]">
                    Amount Paid:
                  </span>
                  <span className="font-semibold text-green-600">
                    -${paidAmount.toFixed(2)}
                  </span>
                </div>
              )}
              {refundedAmount > 0 && (
                <div className="flex justify-between text-xs text-gray-600">
                  <span className="font-medium uppercase tracking-wider text-[10px]">
                    Amount Refunded:
                  </span>
                  <span className="font-semibold text-red-500">
                    +${refundedAmount.toFixed(2)}
                  </span>
                </div>
              )}
              {refundedAmount > 0 && paidAmount > 0 && (
                <div className="flex justify-between text-xs text-gray-600">
                  <span className="font-medium uppercase tracking-wider text-[10px]">
                    Net Paid:
                  </span>
                  <span className="font-semibold text-gray-800">
                    ${netPaid.toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs md:text-sm">
                <span className="font-bold uppercase tracking-wider text-[10px] text-gray-900">
                  Balance Due:
                </span>
                <span className="font-extrabold text-red-600 text-sm md:text-base">
                  ${balanceDue.toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InvoiceDocument;

"use client";
import React, { useEffect, useMemo, useState, useRef, useCallback } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GetMatterPort,
  mapMatterportApiToAd,
  MatterportAd,
  MatterportStatus,
  RenewalPlan,
} from "./matterport";
import { useAppContext } from "@/app/context/AppContext";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { DataTable } from '@/components/DataTable';
import { ColumnDef } from "@tanstack/react-table";
import { useUser } from "@/context/UserContext";
import { GetOrganizations } from "@/app/dashboard/global-settings/global-settings";
import { Copy, Check, ExternalLink, ShieldCheck, Mail, FileText } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileMatterportList from "@/components/mobile/matterport/MobileMatterportList";
import MatterportRenewModal from "@/components/MatterportRenewModal";
import InvoiceModal from "@/app/dashboard/invoice/components/InvoiceModal";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { isUserCoAgent } from "@/lib/permissions";
import { GetInvoicesByOrder } from "@/app/dashboard/invoice/invoice_api";
import { isRenewalInvoice } from "@/app/dashboard/billing/billing";
import RuntimeEmailEditorModal from "@/components/RuntimeEmailEditorModal";

const CopyableLink = ({ url }: { url: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy text: ", err);
    }
  };

  return (
    <div className="flex items-center gap-2 max-w-[200px] group">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#4290E9] hover:underline truncate text-[14px] font-[400]"
        title={url}
      >
        {url}
      </a>
      <button
        onClick={handleCopy}
        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex-shrink-0"
        title="Copy Link"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-green-500 animate-in fade-in zoom-in duration-200" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-gray-400 group-hover:text-gray-600 transition-colors" />
        )}
      </button>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
        title="Open in new tab"
      >
        <ExternalLink className="h-3.5 w-3.5 text-gray-400 hover:text-[#4290E9]" />
      </a>
    </div>
  );
};

const MatterportPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tourParam = searchParams.get("tour") || searchParams.get("tour_uuid");
  const autoSelectedRef = useRef<boolean>(false);

  const [matterports, setMatterports] = useState<MatterportAd[]>([]);
  const [renewalPlans, setRenewalPlans] = useState<RenewalPlan[]>([]);
  const [filter, setFilter] = useState("Show All");
  const [addressFilter, setAddressFilter] = useState<string>("");
  const { userType } = useAppContext();
  const { isSuperAdmin } = useUser();
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [orgFilter, setOrgFilter] = useState<string>("all");

  const [loading, setLoading] = useState<boolean>(false);
  const [selectedTourForRenewal, setSelectedTourForRenewal] = useState<MatterportAd | null>(null);
  const [renewalModalOpen, setRenewalModalOpen] = useState<boolean>(false);
  const [selectedTourForReminder, setSelectedTourForReminder] = useState<MatterportAd | null>(null);
  const [showReminderEditModal, setShowReminderEditModal] = useState<boolean>(false);
  const [sendingReminderUuid] = useState<string | null>(null);
  const [selectedInvoiceUuid, setSelectedInvoiceUuid] = useState<string | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState<boolean>(false);

  const handleOpenInvoiceModal = useCallback((invoiceUuid: string) => {
    setSelectedInvoiceUuid(invoiceUuid);
    setIsInvoiceModalOpen(true);
  }, []);

  const handlePayServiceInvoice = useCallback(async (tour: MatterportAd) => {
    if (!tour.orderuud) {
      router.push("/dashboard/billing");
      return;
    }
    try {
      toast.info("Fetching service invoice...");
      const res = await GetInvoicesByOrder(tour.orderuud);
      const invList = Array.isArray(res?.data) ? res.data : [];
      const unpaidServiceInv =
        invList.find(
          (i: any) =>
            !isRenewalInvoice(i) &&
            (i.status || "").toLowerCase() !== "paid" &&
            (i.status || "").toLowerCase() !== "void",
        ) ||
        invList.find((i: any) => !isRenewalInvoice(i)) ||
        invList[0];

      if (unpaidServiceInv?.uuid) {
        handleOpenInvoiceModal(unpaidServiceInv.uuid);
      } else {
        router.push(`/dashboard/billing?order=${tour.orderuud}`);
      }
    } catch {
      router.push(`/dashboard/billing?order=${tour.orderuud}`);
    }
  }, [router, handleOpenInvoiceModal]);
  const [currentUser, setCurrentUser] = useState<any>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("userInfo");
        return stored ? JSON.parse(stored) : null;
      } catch {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem("userInfo");
      if (stored) {
        setCurrentUser(JSON.parse(stored));
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const isCoAgent = isUserCoAgent(currentUser, userType);

  const headerRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (isSuperAdmin) {
      GetOrganizations()
        .then((res) => {
          if (res.status && Array.isArray(res.data)) {
            setOrganizations(res.data);
          }
        })
        .catch((err) => console.error("Failed to fetch organizations:", err));
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    let ancestor = header.parentElement;
    while (ancestor) {
      const style = window.getComputedStyle(ancestor);
      if (style.overflowX === "hidden" || ancestor.classList.contains("overflow-x-hidden")) {
        ancestor.style.setProperty("overflow-x", "visible", "important");
        ancestor.style.setProperty("overflow-y", "visible", "important");

        const target = ancestor;
        return () => {
          target.style.removeProperty("overflow-x");
          target.style.removeProperty("overflow-y");
        };
      }
      ancestor = ancestor.parentElement;
    }
  }, []);



  useEffect(() => {
    if (userType === "vendor") {
      toast.error("You do not have permission to access 3D tours");
      router.replace("/dashboard/calendar");
    }
  }, [userType, router]);

  const fetchData = useCallback(async () => {
    if (userType === "vendor") return;
    setLoading(true);
    const token = localStorage.getItem("token") || "";

    try {
      const response = await GetMatterPort(token);
      const apiData = Array.isArray(response) ? response : response?.data ?? [];
      if (response?.meta?.renewal_plans) {
        setRenewalPlans(response.meta.renewal_plans);
      }

      const mapped: MatterportAd[] = apiData.map(mapMatterportApiToAd);
      setMatterports(mapped);
    } catch (error) {
      console.error("Error fetching Matterport data:", error);
    } finally {
      setLoading(false);
    }
  }, [userType]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle post-checkout redirect notifications
  useEffect(() => {
    const renewed = searchParams.get("renewed");
    const sessionId = searchParams.get("session_id");

    if (renewed === "success") {
      const verifyAndRefresh = async () => {
        if (sessionId) {
          try {
            const token = localStorage.getItem("token") || "";
            await fetch(`${process.env.NEXT_PUBLIC_API_URL}/stripe/session?session_id=${sessionId}`, {
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
              },
            });
          } catch (e) {
            console.error("Error verifying checkout session:", e);
          }
        }
        toast.success("Payment completed! 3D tour hosting renewal is being activated.");
        await fetchData();

        const params = new URLSearchParams(window.location.search);
        params.delete("renewed");
        params.delete("session_id");
        const query = params.toString();
        router.replace(query ? `?${query}` : window.location.pathname);
      };

      verifyAndRefresh();
    } else if (renewed === "cancelled") {
      toast.error("Renewal checkout was cancelled.");
      const params = new URLSearchParams(window.location.search);
      params.delete("renewed");
      params.delete("session_id");
      const query = params.toString();
      router.replace(query ? `?${query}` : window.location.pathname);
    }
  }, [searchParams, fetchData, router]);

  // URL Auto-Selection & Focus
  useEffect(() => {
    if (tourParam && matterports.length > 0 && !autoSelectedRef.current) {
      const target = matterports.find(
        (t) =>
          t.tourUuid === tourParam ||
          t.orderuud === tourParam ||
          t.propertyuuid === tourParam
      );
      if (target) {
        autoSelectedRef.current = true;
        setSelectedTourForRenewal(target);
        if (
          userType === "agent" &&
          target.orderPaymentStatus &&
          target.orderPaymentStatus.toUpperCase() !== "PAID"
        ) {
          toast.warning(
            "Please pay your 3D Tour service invoice first before renewing hosting.",
          );
          handlePayServiceInvoice(target);
        } else {
          setRenewalModalOpen(true);
        }
      }
    }
  }, [matterports, tourParam, handlePayServiceInvoice, userType]);

  const handleSendReminder = (tour: MatterportAd) => {
    setSelectedTourForReminder(tour);
    setShowReminderEditModal(true);
  };

  const filteredData = useMemo(() => {
    let result = matterports;

    if (orgFilter !== "all") {
      result = result.filter((item) => String(item.organizationId) === orgFilter);
    }

    if (filter !== "Show All") {
      if (filter === "ACTIVE") {
        result = result.filter((item) => item.status === MatterportStatus.ACTIVE);
      } else if (filter === "EXPIRING_SOON") {
        result = result.filter((item) => item.status === MatterportStatus.EXPIRING_SOON);
      } else if (filter === "EXPIRED") {
        result = result.filter((item) => item.status === MatterportStatus.EXPIRED);
      }
    }

    if (addressFilter.trim()) {
      const searchLower = addressFilter.toLowerCase();
      result = result.filter(
        (item) =>
          item.agentName.toLowerCase().includes(searchLower) ||
          item.address.toLowerCase().includes(searchLower) ||
          item.orderNumber.toLowerCase().includes(searchLower)
      );
    }

    if ((userType === "agent" || isCoAgent) && currentUser) {
      const u = currentUser.data || currentUser.user || currentUser;
      const userEmail = (
        u.primary_email ||
        u.email ||
        currentUser.primary_email ||
        currentUser.email ||
        ""
      ).toLowerCase().trim();
      const userUuid = u.uuid || currentUser.uuid;
      const userId = u.id || currentUser.id;
      const userName = `${u.first_name || currentUser.first_name || ""} ${u.last_name || currentUser.last_name || ""}`.toLowerCase().trim();

      result = result.filter((item) => {
        // 1. Is user the primary agent?
        const isPrimary =
          (userUuid && item.agentUuid === userUuid) ||
          (userId && item.agentId && String(item.agentId) === String(userId)) ||
          (userEmail && item.agentEmail && item.agentEmail.toLowerCase().trim() === userEmail);

        // 2. Is user listed in coAgents?
        const isShared = (item.coAgents || []).some((ca: any) => {
          if (!ca) return false;
          const caEmail = (ca.email || (typeof ca === "string" ? ca : "")).toLowerCase().trim();
          const caName = (ca.name || `${ca.first_name || ""} ${ca.last_name || ""}`).toLowerCase().trim();
          const caId = ca.agent_id || ca.id || ca.uuid;
          return (
            (userEmail && caEmail && caEmail === userEmail) ||
            (userName && caName && (caName === userName || userName.includes(caName) || caName.includes(userName))) ||
            (userUuid && caId && String(caId) === String(userUuid)) ||
            (userId && caId && String(caId) === String(userId))
          );
        });

        return isPrimary || isShared;
      });
    }

    return result;
  }, [matterports, filter, addressFilter, orgFilter, isCoAgent, currentUser, userType]);

  const columns = useMemo<ColumnDef<MatterportAd>[]>(() => {
    const cols: ColumnDef<MatterportAd>[] = [
      {
        accessorKey: "agentName",
        header: "AGENT NAME",
        cell: ({ row }) => (
          <div>
            <div className="text-[15px] font-[500] text-[#333333]">{row.original.agentName}</div>
            {row.original.agentEmail && (
              <div className="text-xs text-[#888888]">{row.original.agentEmail}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "orderNumber",
        header: "ORDER NUMBER",
        cell: ({ row }) => (
          <div className="text-[15px] font-[400] text-[#4290E9]">
            <Link href={`orders/${row.original.orderuud}`}>
              {row.original.orderNumber}
            </Link>
          </div>
        ),
      },
      {
        accessorKey: "address",
        header: "ADDRESS",
        cell: ({ row }) => (
          <div className="text-[15px] font-[400] text-[#4290E9]">
            <Link href={`listings/create/${row.original.propertyuuid}`}>
              {row.original.address}
            </Link>
          </div>
        ),
      },
      {
        accessorKey: "renewalDate",
        header: "EXPIRATION DATE",
        cell: ({ row }) => {
          const item = row.original;
          const days = item.daysRemaining;

          return (
            <div>
              <div className="text-[14px] font-[500] text-[#333333]">{item.renewalDate}</div>
              {days !== null && (
                <div className="text-[11px] font-medium mt-0.5">
                  {days < 0 ? (
                    <span className="text-red-600 font-bold">
                      Expired {Math.abs(days)}d ago
                    </span>
                  ) : days <= 30 ? (
                    <span className="text-amber-600 font-bold">
                      Expires in {days}d
                    </span>
                  ) : (
                    <span className="text-gray-500">
                      {days} days left
                    </span>
                  )}
                </div>
              )}
              {item.latestInvoice && (
                <div className="mt-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenInvoiceModal(item.latestInvoice?.uuid || item.orderuud)}
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border transition-colors cursor-pointer text-left ${
                      item.latestInvoice.status === "paid" || item.latestInvoice.paymentStatus === "PAID"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                        : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                    }`}
                    title={item.latestInvoice.status === "paid" ? "View Paid Renewal Invoice in Popup" : "View Renewal Invoice in Popup"}
                  >
                    <span>📄 {item.latestInvoice.invoiceNumber}</span>
                    <span className="font-normal text-[10px]">
                      {item.latestInvoice.status === "paid" || item.latestInvoice.paymentStatus === "PAID"
                        ? "(Paid)"
                        : `($${item.latestInvoice.total.toFixed(2)} - Unpaid)`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "brandedLink",
        header: "BRANDED LINK",
        cell: ({ row }) => {
          const url = row.original.brandedLink;
          return url ? (
            <CopyableLink url={url} />
          ) : (
            <span className="text-gray-400 italic text-[14px]">None</span>
          );
        },
      },
      {
        accessorKey: "unbrandedLink",
        header: "UNBRANDED LINK",
        cell: ({ row }) => {
          const url = row.original.unbrandedLink;
          return url ? (
            <CopyableLink url={url} />
          ) : (
            <span className="text-gray-400 italic text-[14px]">None</span>
          );
        },
      },
      {
        accessorKey: "status",
        header: "STATUS",
        cell: ({ row }) => {
          const status = row.original.status;
          let badgeBg = "bg-green-600";
          let label = "ACTIVE";

          if (status === MatterportStatus.EXPIRED) {
            badgeBg = "bg-red-600";
            label = "EXPIRED";
          } else if (status === MatterportStatus.EXPIRING_SOON) {
            badgeBg = "bg-amber-500";
            label = "EXPIRING SOON";
          } else if (status === MatterportStatus.INACTIVE) {
            badgeBg = "bg-gray-500";
            label = "INACTIVE";
          }

          return (
            <div className="text-center">
              <span
                className={`px-[8px] py-[3px] text-white rounded-[10px] text-[10px] font-bold leading-[100%] ${badgeBg}`}
              >
                {label}
              </span>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-center">ACTIONS</div>,
        cell: ({ row }) => {
          const tour = row.original;
          const isReminding = sendingReminderUuid === tour.tourUuid;
          const hasInvoice = !!tour.latestInvoice;
          const isInvoicePaid = tour.latestInvoice?.status === "paid" || tour.latestInvoice?.paymentStatus === "PAID";

          return (
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSelectedTourForRenewal(tour);
                  if (
                    userType === "agent" &&
                    tour.orderPaymentStatus &&
                    tour.orderPaymentStatus.toUpperCase() !== "PAID"
                  ) {
                    toast.warning(
                      "Please pay your 3D Tour service invoice first before renewing hosting.",
                    );
                    handlePayServiceInvoice(tour);
                  } else {
                    setRenewalModalOpen(true);
                  }
                }}
                className="h-8 px-2.5 bg-[#4290E9] hover:bg-[#357ac8] text-white text-xs font-semibold rounded-md shadow-xs flex items-center gap-1"
                title={userType === "agent" ? "Renew / Pay Hosting" : "Renew Tour Hosting"}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {hasInvoice && !isInvoicePaid ? "Renew / Pay" : "Renew"}
              </Button>

              {hasInvoice && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenInvoiceModal(tour.latestInvoice?.uuid || tour.orderuud)}
                  className={`h-8 px-2.5 text-xs font-semibold rounded-md flex items-center gap-1 transition-colors shadow-2xs ${
                    isInvoicePaid
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  }`}
                  title={`View Invoice #${tour.latestInvoice?.invoiceNumber} in Popup`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Invoice</span>
                </Button>
              )}

              {userType === "admin" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isReminding}
                  onClick={() => handleSendReminder(tour)}
                  className="h-8 px-2 border-gray-300 text-gray-700 hover:bg-gray-100 text-xs rounded-md flex items-center gap-1"
                  title="Send Reminder Email to Agent"
                >
                  <Mail className="w-3.5 h-3.5 text-gray-500" />
                  {isReminding ? "Sending..." : "Remind"}
                </Button>
              )}
            </div>
          );
        },
      },
    ];

    if (isSuperAdmin) {
      cols.splice(1, 0, {
        accessorKey: "organizationName",
        header: "ORGANIZATION",
        cell: ({ row }) => (
          <div className="text-[15px] font-[400] text-[#666666]">
            {row.original.organizationName || "Global / None"}
          </div>
        ),
      });
    }

    return cols;
  }, [isSuperAdmin, sendingReminderUuid, userType, handlePayServiceInvoice, handleOpenInvoiceModal]);

  if (userType === "vendor") {
    return null;
  }

  if (isMobile) {
    return (
      <div className="font-alexandria pb-16">
        <div
          className="w-full h-14 z-50 sticky top-0 flex justify-between px-4 items-center border-b shadow-sm"
          style={{ backgroundColor: `var(--${userType}-page-bg, #E4E4E4)` }}
        >
          <p className={`text-base font-medium ${userType}-text`}>
            Matterport ({filteredData.length})
          </p>
          {isSuperAdmin && (
            <Select value={orgFilter} onValueChange={setOrgFilter}>
              <SelectTrigger className="h-8 text-xs border bg-white rounded-md w-28">
                <SelectValue placeholder="All Orgs" />
              </SelectTrigger>
              <SelectContent className="max-h-[250px]">
                <SelectItem value="all">All Orgs</SelectItem>
                {organizations.map((org) => (
                  <SelectItem key={org.id} value={String(org.id)}>{org.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="p-4 space-y-2.5 bg-gray-50 border-b">
          <input
            type="text"
            placeholder="Search address or agent..."
            value={addressFilter}
            onChange={(e) => setAddressFilter(e.target.value)}
            className="w-full px-3 h-10 border border-gray-300 rounded-md focus:outline-none text-sm bg-white"
          />
          <Select onValueChange={(value) => setFilter(value)} defaultValue="Show All">
            <SelectTrigger className="w-full h-9 bg-white text-xs">
              <SelectValue placeholder="Show All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Show All">Show All</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="EXPIRING_SOON">Expiring Soon (30 Days)</SelectItem>
              <SelectItem value="EXPIRED">Expired</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <MobileMatterportList
          tours={filteredData}
          loading={loading}
          isSuperAdmin={isSuperAdmin}
          userType={userType}
          onRenew={(tour) => {
            setSelectedTourForRenewal(tour);
            if (
              userType === "agent" &&
              tour.orderPaymentStatus &&
              tour.orderPaymentStatus.toUpperCase() !== "PAID"
            ) {
              toast.warning(
                "Please pay your 3D Tour service invoice first before renewing hosting.",
              );
              handlePayServiceInvoice(tour);
            } else {
              setRenewalModalOpen(true);
            }
          }}
          onViewInvoice={handleOpenInvoiceModal}
          onRemind={handleSendReminder}
          sendingReminderUuid={sendingReminderUuid}
          options={[]}
        />

        <MatterportRenewModal
          open={renewalModalOpen}
          onOpenChange={setRenewalModalOpen}
          tourItem={selectedTourForRenewal}
          onSuccess={fetchData}
          renewalPlans={renewalPlans}
          isAgentView={userType === "agent"}
          onViewInvoice={handleOpenInvoiceModal}
        />

        <InvoiceModal
          isOpen={isInvoiceModalOpen}
          uuid={selectedInvoiceUuid || ""}
          onClose={() => {
            setIsInvoiceModalOpen(false);
            setSelectedInvoiceUuid(null);
            fetchData();
          }}
        />

        {showReminderEditModal && selectedTourForReminder && (
          <RuntimeEmailEditorModal
            open={showReminderEditModal}
            onClose={() => setShowReminderEditModal(false)}
            eventType="matterport_expiry_reminder"
            eventLabel={`Matterport Reminder (${selectedTourForReminder.address || "Tour"})`}
            queueRoles={["agent"]}
            tourUuid={selectedTourForReminder.tourUuid}
            orderUuid={selectedTourForReminder.orderuud}
            recipientEmails={{
              agent: selectedTourForReminder.agentEmail,
            }}
            recipientNames={{
              agent: selectedTourForReminder.agentName || undefined,
            }}
            onComplete={() => {
              setShowReminderEditModal(false);
              toast.success(`Renewal reminder sent to ${selectedTourForReminder.agentName || "agent"}`);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 ">
      <div
        ref={headerRef}
        className="w-full h-[80px] font-alexandria sticky top-0 z-50 flex justify-between px-[20px] items-center"
        style={{ backgroundColor: `var(--${userType}-page-bg, #E4E4E4)`, boxShadow: "0px 4px 4px #0000001F" }}
      >
        <div className="flex items-center gap-3">
          <p className={`text-[16px] md:text-[24px] font-[400] ${userType}-text`}>
            3D Tours / Matterport Hosting ({filteredData.length})
          </p>
        </div>

        <div className="flex gap-2 items-center">
          {isSuperAdmin && (
            <Select value={orgFilter} onValueChange={setOrgFilter}>
              <SelectTrigger className="w-[180px] h-[42px] text-[#666666] border border-[#BBBBBB] rounded-[6px]" style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}>
                <SelectValue placeholder="All Organizations" />
              </SelectTrigger>
              <SelectContent className="border border-[#BBBBBB]" style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}>
                <SelectItem value="all">All Organizations</SelectItem>
                {organizations.map((org) => (
                  <SelectItem key={org.id} value={String(org.id)}>{org.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Search address or agent..."
              value={addressFilter}
              onChange={(e) => setAddressFilter(e.target.value)}
              className="w-full px-3 h-[42px] py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-0 focus:ring-blue-500"
              style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
            />
          </div>
          <Select
            onValueChange={(value) => setFilter(value)}
            defaultValue="Show All"
          >
            <SelectTrigger
              className={`w-[190px] h-[42px] text-[#666666] border-[1px] border-[#BBBBBB] ${
                userType === "admin"
                  ? "[&>svg]:text-[#4290E9]"
                  : "[&>svg]:text-[#6BAE41]"
              } [&>svg]:opacity-100`}
              style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
            >
              <SelectValue placeholder="Show All" />
            </SelectTrigger>

            <SelectContent
              className="rounded-none w-full py-[12px] text-[#666666]"
              style={{ backgroundColor: `var(--${userType}-page-bg, #EEEEEE)` }}
            >
              <SelectItem
                value="Show All"
                className="p-0 px-[16px] mb-[9px] hover:!bg-transparent focus:!bg-transparent cursor-pointer"
              >
                Show All
              </SelectItem>
              <SelectItem
                value="ACTIVE"
                className="p-0 px-[16px] mb-[9px] hover:!bg-transparent focus:!bg-transparent cursor-pointer"
              >
                Active
              </SelectItem>
              <SelectItem
                value="EXPIRING_SOON"
                className="p-0 px-[16px] mb-[9px] hover:!bg-transparent focus:!bg-transparent cursor-pointer"
              >
                Expiring Soon (30 Days)
              </SelectItem>
              <SelectItem
                value="EXPIRED"
                className="p-0 px-[16px] hover:!bg-transparent focus:!bg-transparent cursor-pointer"
              >
                Expired
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="w-full relative min-w-0">
        <DataTable
          columns={columns}
          data={filteredData}
          loading={loading}
          dataName="Matterports"
          userType={userType}
        />
      </div>

      <MatterportRenewModal
        open={renewalModalOpen}
        onOpenChange={setRenewalModalOpen}
        tourItem={selectedTourForRenewal}
        onSuccess={fetchData}
        renewalPlans={renewalPlans}
        isAgentView={userType === "agent"}
        onViewInvoice={handleOpenInvoiceModal}
      />

      <InvoiceModal
        isOpen={isInvoiceModalOpen}
        uuid={selectedInvoiceUuid || ""}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setSelectedInvoiceUuid(null);
          fetchData();
        }}
      />

      {showReminderEditModal && selectedTourForReminder && (
        <RuntimeEmailEditorModal
          open={showReminderEditModal}
          onClose={() => setShowReminderEditModal(false)}
          eventType="matterport_expiry_reminder"
          eventLabel={`Matterport Reminder (${selectedTourForReminder.address || "Tour"})`}
          queueRoles={["agent"]}
          tourUuid={selectedTourForReminder.tourUuid}
          orderUuid={selectedTourForReminder.orderuud}
          recipientEmails={{
            agent: selectedTourForReminder.agentEmail,
          }}
          recipientNames={{
            agent: selectedTourForReminder.agentName || undefined,
          }}
          onComplete={() => {
            setShowReminderEditModal(false);
            toast.success(`Renewal reminder sent to ${selectedTourForReminder.agentName || "agent"}`);
          }}
        />
      )}
    </div>
  );
};

export default MatterportPage;

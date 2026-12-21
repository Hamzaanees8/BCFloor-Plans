"use client";
import React, { useEffect, useState, useRef, useCallback } from "react";
import QuickViewCard, { AgentData } from "@/components/QuickViewCard";
import Link from "next/link";
import { DeleteListing, GetListing, UpdateListingStatus } from "./listing";
import { toast } from "sonner";
import { useAppContext } from "@/app/context/AppContext";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import { List, Clock } from "lucide-react";
import KanbanViewCard from "./components/KanbanViewCard";
import { checkMediaApprovalStatus, getMediaApprovalBadge } from "./utils/approvalHelper";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Pagination } from "@/components/TablePagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSearchParams, useRouter } from "next/navigation";
import { DataTable } from "@/components/DataTable";
import { ColumnDef, Row } from "@tanstack/react-table";
import { Switch } from "@/components/ui/switch";
import DropdownActions from "@/components/DropdownActions";
import { Listings, Agent } from "@/lib/types";
import { Get as GetAgents } from "@/app/dashboard/agents/agents";
import { useIsMobile } from "@/hooks/use-mobile";
import MobileListingsList from "@/components/mobile/listings/MobileListingsList";
import { getCoListingStatus } from "./utils/coListingHelper";
const getLatestOrder = (orders?: any[]) => {
  if (!orders || orders.length === 0) return null;
  return [...orders].sort(
    (a, b) =>
      new Date(b.created_at || 0).getTime() -
      new Date(a.created_at || 0).getTime(),
  )[0];
};

const getProjectStatus = (orders?: any[]) => {
  const latestOrder = getLatestOrder(orders);
  if (!latestOrder) {
    return {
      label: "No Bookings",
      color: "bg-gray-100 text-gray-800 border-gray-200",
    };
  }

  const orderStatus = latestOrder.order_status;
  const paymentStatus = latestOrder.payment_status;

  if (orderStatus === "Completed") {
    if (paymentStatus === "PAID") {
      return {
        label: "Complete",
        color: "bg-green-100 text-green-800 border-green-200",
      };
    } else {
      return {
        label: "Ready for Payment",
        color: "bg-amber-100 text-amber-800 border-amber-200",
      };
    }
  }

  if (
    orderStatus === "Processing" ||
    orderStatus === "In Progress" ||
    orderStatus === "Pending"
  ) {
    return {
      label: "Scheduled",
      color: "bg-blue-100 text-blue-800 border-blue-200",
    };
  }

  if (orderStatus === "Cancelled") {
    return {
      label: "Cancelled",
      color: "bg-red-100 text-red-800 border-red-200",
    };
  }

  if (orderStatus === "On Hold") {
    return {
      label: "On Hold",
      color: "bg-orange-100 text-orange-800 border-orange-200",
    };
  }

  return {
    label: orderStatus || "N/A",
    color: "bg-gray-100 text-gray-800 border-gray-200",
  };
};

const getPaymentStatus = (orders?: any[]) => {
  const latestOrder = getLatestOrder(orders);
  if (!latestOrder) {
    return { label: "N/A", color: "bg-gray-100 text-gray-800 border-gray-200" };
  }

  const orderStatus = (latestOrder.order_status || "").trim();
  const status = (latestOrder.payment_status || "").toUpperCase().trim();

  if (orderStatus === "Cancelled" || status === "CANCELLED") {
    return {
      label: "Cancelled",
      color: "bg-red-100 text-red-800 border-red-200",
    };
  } else if (status === "REFUNDED") {
    return {
      label: "Refunded",
      color: "bg-purple-100 text-purple-800 border-purple-200",
    };
  } else if (status === "PAID") {
    return {
      label: "Paid",
      color: "bg-emerald-100 text-emerald-800 border-emerald-200",
    };
  } else if (status === "PARTIALLY_PAID" || status === "PARTIAL") {
    return {
      label: "Partially Paid",
      color: "bg-[#DC9600] text-white border-[#DC9600]",
    };
  } else {
    return {
      label: "Unpaid",
      color: "bg-rose-100 text-rose-800 border-rose-200",
    };
  }
};

const slugify = (text: string) => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "")
    .replace(/--+/g, "-");
};

const Page = () => {
  const { userType } = useAppContext();
  const router = useRouter();
  const { appliedSettings } = useWhiteLabel();
  const role = (userType as string) || "admin";
  const roleSettings =
    appliedSettings[role as keyof typeof appliedSettings] ||
    appliedSettings["admin"];
  const isMobile = useIsMobile();

  const [showCard, setShowCard] = React.useState(false);
  const [type, setType] = React.useState("");
  const [listingsData, setListingsData] = useState<Listings[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedData, setSelectedData] = useState<Listings | null>(null);
  const [selectedData1, setSelectedData1] = useState<AgentData>();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);
  const [activeView, setActiveView] = useState("kanban"); // Default to listings (table) view
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("Active");
  const [filterTour, setFilterTour] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Server-side pagination state
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Search and filter params
  const searchParams = useSearchParams();
  const agentFilter = searchParams.get("agent") || "";

  // Debounced search query
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // When filters or search change, reset to first page
  const isFirstFilterMount = useRef(true);
  useEffect(() => {
    if (isFirstFilterMount.current) {
      isFirstFilterMount.current = false;
      return;
    }
    setPageIndex(0);
  }, [debouncedSearch, filterStatus, filterTour, agentFilter, sortBy]);

  // Maps orderUuid -> first unapproved serviceUuid (computed in memory from listingsData)
  const pendingApprovalMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const listing of listingsData) {
      for (const order of listing.orders || []) {
        if (order.has_pending_approval && order.uuid) {
          map.set(order.uuid, order.pending_approval_service_uuid || "");
        }
      }
    }
    return map;
  }, [listingsData]);

  // Derived Set so checkMediaApprovalStatus can still do a fast lookup
  const pendingOrderUuids = React.useMemo(
    () => new Set(pendingApprovalMap.keys()),
    [pendingApprovalMap]
  );

  const headerRef = useRef<HTMLDivElement>(null);

  const handleAgentChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== "all") {
      params.set("agent", value);
    } else {
      params.delete("agent");
    }
    router.push(`?${params.toString()}`);
  };

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    let ancestor = header.parentElement;
    while (ancestor) {
      const style = window.getComputedStyle(ancestor);
      if (
        style.overflowX === "hidden" ||
        ancestor.classList.contains("overflow-x-hidden")
      ) {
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

  const handleViewChange = (view: string) => {
    setActiveView(view);
  };

  const fetchListings = useCallback(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      console.log("Token not found.");
      setLoading(false);
      setError(true);
      return;
    }
    setLoading(true);
    setError(false);

    GetListing(token, {
      page: pageIndex + 1,
      per_page: pageSize,
      search: debouncedSearch.trim() || undefined,
      status: filterStatus && filterStatus !== "all" ? filterStatus : undefined,
      tour_activated: filterTour !== "all" ? filterTour : undefined,
      agent: agentFilter && agentFilter !== "all" ? agentFilter : undefined,
      sort_by: sortBy,
      paginate: true,
    })
      .then((data) => {
        const items = Array.isArray(data.data) ? data.data : [];
        setListingsData(items);
        if (data.pagination) {
          setTotalCount(data.pagination.total);
          setTotalPages(data.pagination.last_page);
        } else {
          setTotalCount(items.length);
          setTotalPages(Math.ceil(items.length / pageSize));
        }
      })
      .catch((err) => {
        console.error("Failed to fetch listings:", err);
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [pageIndex, pageSize, debouncedSearch, filterStatus, filterTour, agentFilter, sortBy]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    if (userType === "admin" || userType === "vendor") {
      GetAgents()
        .then((data) => {
          setAgents(Array.isArray(data.data) ? data.data : []);
        })
        .catch((err) => {
          console.error("Failed to fetch agents for filter:", err);
        });
    }
  }, [userType]);

  const handleDelete = async (userId: string) => {
    try {
      await DeleteListing(userId);
      toast.success("Listing deleted successfully");
      fetchListings();
    } catch (error) {
      if (error instanceof Error) {
        console.error("Delete failed:", error.message);
        toast.error(error.message || "Failed to delete Listing");
      } else {
        console.error("Delete failed:", error);
        toast.error("Failed to delete Listing");
      }
    }
  };

  const handleUpdateStatus = async (listingId: string, status: boolean) => {
    try {
      const payload = {
        status: status,
        _method: "POST",
      };

      const result = await UpdateListingStatus(listingId, payload);
      toast.success("Listing status updated successfully");
      fetchListings();
      return result;
    } catch (error: unknown) {
      if (error instanceof Error) {
        console.error(error.message);
        toast.error(error.message || "Failed to submit user data");
      }
    }
  };

  // Listings data is searched, filtered, and sorted directly on the backend server
  const filteredListings = listingsData;

  if (isMobile) {
    return (
      <div className="font-alexandria pb-16">
        {/* Header */}
        <div
          className="w-full h-14 z-50 sticky top-0 flex justify-between px-4 items-center border-b shadow-sm"
          style={{ backgroundColor: roleSettings.pageBg }}
        >
          <p
            className="text-base font-medium"
            style={{ color: roleSettings.pageTabColor }}
          >
            Listings ({totalCount})
          </p>
          {userType !== "vendor" && (
            <Link
              href="/dashboard/orders/create"
              className="text-xs px-3 py-1.5 rounded-md text-white font-medium hover:brightness-110"
              style={{ backgroundColor: roleSettings.pageTabColor }}
            >
              + New Booking
            </Link>
          )}
        </div>

        {/* Filters */}
        <div className="p-4 space-y-2.5 bg-gray-50 border-b">
          <Input
            placeholder="Search by property address or Order ID"
            className="h-10 bg-white"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            {(userType === "admin" || userType === "vendor") && (
              <Select
                value={agentFilter || "all"}
                onValueChange={handleAgentChange}
              >
                <SelectTrigger className="h-9 bg-white text-xs">
                  <SelectValue placeholder="All Agents" />
                </SelectTrigger>
                <SelectContent className="max-h-[250px]">
                  <SelectItem value="all">All Agents</SelectItem>
                  {agents.map((agent) => (
                    <SelectItem key={agent.uuid} value={agent.uuid || ""}>
                      {agent.first_name} {agent.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select
              value={filterStatus}
              onValueChange={(value) => setFilterStatus(value)}
            >
              <SelectTrigger className="h-9 bg-white text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="Approval Pending">Approval Pending</SelectItem>
                <SelectItem value="Just listed">Just listed</SelectItem>
                <SelectItem value="Sold">Sold</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Under contract">Under contract</SelectItem>
                <SelectItem value="Withdrawn">Withdrawn</SelectItem>
                <SelectItem value="Cancelled">Cancelled Orders</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filterTour}
              onValueChange={(value) => setFilterTour(value)}
            >
              <SelectTrigger className="h-9 bg-white text-xs">
                <SelectValue placeholder="Tour Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tours</SelectItem>
                <SelectItem value="true">Active</SelectItem>
                <SelectItem value="false">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(value) => setSortBy(value)}>
              <SelectTrigger className="h-9 bg-white text-xs">
                <SelectValue placeholder="Sort By" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="oldest">Oldest First</SelectItem>
                <SelectItem value="price_high">Price: High-Low</SelectItem>
                <SelectItem value="price_low">Price: Low-High</SelectItem>
                <SelectItem value="address_asc">Address: A-Z</SelectItem>
                <SelectItem value="address_desc">Address: Z-A</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <MobileListingsList
          listings={filteredListings}
          loading={loading}
          error={error}
          userType={userType}
          onQuickView={(listing) => {
            setShowCard(true);
            setType("listing");
            setSelectedData(listing);
          }}
          handleDelete={handleDelete}
          handleUpdateStatus={handleUpdateStatus}
          pendingApprovalMap={pendingApprovalMap}
        />

        {totalCount > pageSize && (
          <div className="p-3 bg-white border-t">
            <Pagination
              data={filteredListings}
              totalCount={totalCount}
              itemsPerPage={pageSize}
              currentPage={pageIndex + 1}
              onPageChange={(page) => setPageIndex(page - 1)}
              dataName="Listings"
              userType={userType}
            />
          </div>
        )}

        {showCard && type === "listing" && selectedData && (
          <QuickViewCard
            type="listing"
            data={selectedData}
            onClose={() => setShowCard(false)}
          />
        )}
      </div>
    );
  }

  const columns: ColumnDef<Listings>[] = [
    {
      accessorKey: "address",
      header: "Location",
      cell: ({ row }: { row: Row<Listings> }) => {
        const listing = row.original;
        const userInfo = typeof window !== "undefined" ? JSON.parse(localStorage.getItem("userInfo") || "{}") : {};
        const coStatus = getCoListingStatus(listing, userType, userInfo);
        return (
          <div className="flex flex-col gap-1 items-start">
            <div
              onClick={() => {
                setShowCard(true);
                setType("listing");
                setSelectedData(listing);
              }}
              className={`text-[15px] font-[400] ${userType}-text cursor-pointer hover:underline`}
            >
              {[
                listing?.address && listing?.suite
                  ? `${listing.suite} - ${listing.address}`
                  : listing?.address || listing?.suite,
                listing?.city,
                listing?.province,
                listing?.postal_code,
                listing?.country,
              ]
                .filter(Boolean)
                .join(", ")}
            </div>
            {coStatus.badgeLabel && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${
                  coStatus.isCoListing || coStatus.badgeLabel === "Co-Listing"
                    ? "bg-purple-50 text-purple-700 border-purple-200"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
                title={coStatus.coAgentNames.length > 0 ? `Co-Agents: ${coStatus.coAgentNames.join(", ")}` : undefined}
              >
                {coStatus.badgeLabel}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "bookings",
      header: "Order #",
      cell: ({ row }: { row: Row<Listings> }) => {
        const orders = row.original.orders || [];
        if (!orders.length) {
          return <span className="text-[15px] font-[400] text-[#7D7D7D]">N/A</span>;
        }

        const visibleOrders = orders.slice(0, 2);
        const remainingOrders = orders.slice(2);

        return (
          <div className="text-[15px] font-[400] text-[#7D7D7D] flex items-center gap-1.5 flex-wrap">
            {visibleOrders.map((order, index) => (
              <span key={order.id} className="flex items-center">
                <Link
                  href={`/dashboard/orders/${order.uuid}`}
                  className={`font-[500] hover:underline ${userType}-text`}
                >
                  #{order.id}
                </Link>
                {index < visibleOrders.length - 1 && <span className="text-gray-400 mr-1">,</span>}
              </span>
            ))}
            {remainingOrders.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
                  >
                    +{remainingOrders.length} more
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-2 text-xs z-[100]" align="start">
                  <p className="font-semibold text-gray-700 mb-1.5 px-1">All Bookings ({orders.length})</p>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {orders.map((order) => (
                      <Link
                        key={order.id}
                        href={`/dashboard/orders/${order.uuid}`}
                        className="flex items-center justify-between p-1.5 rounded hover:bg-gray-50 text-gray-700 transition-colors"
                      >
                        <span className={`font-medium ${userType}-text`}>#{order.id}</span>
                        <span className="text-[10px] text-gray-400 capitalize">{order.order_status || order.payment_status}</span>
                      </Link>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>
        );
      },
    },
    ...(userType === "admin" || userType === "vendor"
      ? [
          {
            accessorKey: "agent",
            header: "Agent",
            cell: ({ row }: { row: Row<Listings> }) => {
              const agent = row.original.agent;
              return (
                <div
                  onClick={() => {
                    setShowCard(true);
                    setType("agent");
                    setSelectedData1(agent as unknown as AgentData);
                  }}
                  className={`text-[15px] font-[400] ${userType}-text cursor-pointer`}
                >
                  {agent?.first_name + " " + agent?.last_name || "N/A"}
                </div>
              );
            },
          } as ColumnDef<Listings>,
        ]
      : []),
    {
      id: "project_status",
      header: "Order Status",
      cell: ({ row }: { row: Row<Listings> }) => {
        const listing = row.original;
        const status = getProjectStatus(listing.orders);
        const approvalStatus = checkMediaApprovalStatus(listing, pendingOrderUuids);
        const approvalBadge = getMediaApprovalBadge(approvalStatus, userType);
        const latestOrder = getLatestOrder(listing.orders);
        let approvalLink: string | null = null;
        if (approvalBadge && userType === "admin" && latestOrder?.uuid) {
          const serviceUuid = latestOrder?.pending_approval_service_uuid || pendingApprovalMap?.get(latestOrder.uuid) || "";
          approvalLink = `/dashboard/file-manager/${latestOrder.uuid}?listingId=${listing.uuid}${serviceUuid ? `&serviceId=${serviceUuid}` : ""}`;
        }
        return (
          <div className="flex flex-col gap-1 items-start">
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-[500] ${status.color}`}
            >
              {status.label}
            </span>
            {approvalBadge && (
              approvalLink ? (
                <Link
                  href={approvalLink}
                  title={approvalBadge.tooltip}
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-[500] flex items-center gap-1 cursor-pointer hover:brightness-95 transition-all ${approvalBadge.color}`}
                >
                  <Clock className="w-2.5 h-2.5 shrink-0" />
                  {approvalBadge.label}
                </Link>
              ) : (
                <span
                  title={approvalBadge.tooltip}
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-[500] flex items-center gap-1 ${approvalBadge.color}`}
                >
                  <Clock className="w-2.5 h-2.5 shrink-0" />
                  {approvalBadge.label}
                </span>
              )
            )}
          </div>
        );
      },
    },
    {
      id: "payment_status",
      header: "Payment Status",
      cell: ({ row }: { row: Row<Listings> }) => {
        const listing = row.original;
        const status = getPaymentStatus(listing.orders);
        return (
          <div className="text-[13px] font-[500]">
            <span
              className={`px-2.5 py-1 rounded-full border text-[12px] font-[500] ${status.color}`}
            >
              {status.label}
            </span>
          </div>
        );
      },
    },
    {
      id: "public_tour",
      header: "Public Tour",
      cell: ({ row }: { row: Row<Listings> }) => {
        const listing = row.original;
        const latestOrder = getLatestOrder(listing.orders);
        const tour = latestOrder?.tours?.[0];
        const isPublished = tour?.is_publish;
        if (isPublished && latestOrder) {
          const addressSlug = listing.suite
            ? `${listing.suite} - ${listing.address}`
            : listing.address;
          const publicTourUrl = `/tour/${slugify(addressSlug)}/${latestOrder.uuid}`;
          return (
            <div className="flex flex-row items-center gap-1.5">
              <a
                href={`${publicTourUrl}?type=branded&preview=true`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-[600] px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 transition-all shadow-sm w-[90px] justify-center"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-3 h-3"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>Branded</span>
              </a>
              <a
                href={`${publicTourUrl}?type=unbranded&preview=true`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-[600] px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 transition-all shadow-sm w-[110px] justify-center"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-3 h-3"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>Unbranded</span>
              </a>
            </div>
          );
        }
        return (
          <span className="text-[12px] text-gray-400 font-medium pl-2">
            Not Published
          </span>
        );
      },
    },
    {
      accessorKey: "created_at",
      header: "Added",
      cell: ({ row }: { row: Row<Listings> }) => {
        const date = row.getValue("created_at");
        return (
          <div className="text-[15px] font-[400] text-[#7D7D7D]">
            {date
              ? new Date(date as string).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "2-digit",
                })
              : "N/A"}
          </div>
        );
      },
    },
    ...(userType !== "vendor"
      ? [
          {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }: { row: Row<Listings> }) => {
              const listing = row.original;
              const options = [
                {
                  label: "Edit",
                  onClick: () => {
                    router.push(`/dashboard/listings/create/${listing.uuid}`);
                  },
                },
                {
                  label: "Quick View",
                  onClick: () => {
                    setShowCard(true);
                    setType("listing");
                    setSelectedData(listing);
                  },
                },
                {
                  label: "Delete",
                  onClick: () => handleDelete(listing.uuid || ""),
                  confirm1: true,
                },
              ];

              return (
                <div className="text-[15px] font-[400] text-[#7D7D7D] flex justify-between items-center gap-2">
                  <Switch
                    checked={!!listing.status}
                    onCheckedChange={async (checked) => {
                      const data = await handleUpdateStatus(
                        listing.uuid || "",
                        checked,
                      );
                      if (setListingsData && data?.data?.uuid) {
                        setListingsData((prev: Listings[]) =>
                          prev.map((list: Listings) =>
                            list.uuid === data.data.uuid
                              ? { ...list, status: checked }
                              : list,
                          ),
                        );
                      }
                    }}
                    className={`${
                      listing.status ? "!bg-[#6BAE41]" : "!bg-[#E06D5E]"
                    } data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500`}
                  />

                  <DropdownActions options={options} />
                </div>
              );
            },
          } as ColumnDef<Listings>,
        ]
      : []),
    {
      id: "actions-mobile", // To ensure actions are available or consistent if needed, but DropdownActions covers it.
      // keeping it simple as per original
      enableHiding: true,
      header: "",
      cell: () => null,
    },
  ].filter((c) => c.id !== "actions-mobile"); // Clean up helper

  return (
    <div>
      <div
        ref={headerRef}
        className="w-full h-[80px] font-alexandria z-50 sticky top-0 flex justify-between px-[20px] items-center"
        style={{
          backgroundColor: roleSettings.pageBg,
          boxShadow: "0px 4px 4px #0000001F",
        }}
      >
        <p
          className="text-[16px] md:text-[24px] font-[400]"
          style={{ color: roleSettings.pageTabColor }}
        >
          Listings ({totalCount})
        </p>
        <div className="flex justify-end items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="flex bg-white rounded-lg p-1 gap-2 border border-gray-300">
              <button
                onClick={() => handleViewChange("listings")}
                className={`p-2 rounded-md transition-all ${activeView === "listings" ? "text-white" : "text-gray-500 hover:bg-gray-100"}`}
                style={{
                  backgroundColor:
                    activeView === "listings"
                      ? roleSettings.pageTabColor
                      : "transparent",
                }}
                title="Listings View"
              >
                <List className="w-5 h-5" />
              </button>

              <button
                onClick={() => handleViewChange("kanban")}
                className={`p-2 rounded-md transition-all ${activeView === "kanban" ? "text-white" : "text-gray-500 hover:bg-gray-100"}`}
                style={{
                  backgroundColor:
                    activeView === "kanban"
                      ? roleSettings.pageTabColor
                      : "transparent",
                }}
                title="Kanban View"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
            </div>
          </div>
          {userType !== "vendor" && (
            <Link
              href={"/dashboard/orders/create"}
              className="w-[110px] rounded-[6px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-[14px] md:text-[16px] font-[400] text-[#EEEEEE] flex gap-[5px] justify-center items-center hover:brightness-110"
              style={{
                backgroundColor: roleSettings.pageTabColor,
                borderColor: roleSettings.pageTabColor,
              }}
            >
              + New Booking
            </Link>
          )}
          {/* {(userType !== "vendor" && userType !== "agent" && !isCoAgent) && (
            <Link
              href={"/dashboard/listings/create"}
              className='w-[110px] rounded-[6px] md:w-[143px] h-[35px] md:h-[44px] border-[1px] text-[14px] md:text-[16px] font-[400] text-[#EEEEEE] flex gap-[5px] justify-center items-center hover:brightness-110'
              style={{ backgroundColor: roleSettings.pageTabColor, borderColor: roleSettings.pageTabColor }}
            >
              + New Listing
            </Link>
          )} */}
        </div>
      </div>

      <div
        className={`w-full px-4 py-3 border-b border-gray-200 border border-b-gray-300 grid ${
          userType === "admin" || userType === "vendor"
            ? "grid-cols-5"
            : "grid-cols-4"
        } gap-4 h-[60px] font-alexandria`}
        style={{ backgroundColor: `var(--${userType}-page-bg, #E4E4E4)` }}
      >
        <Input
          placeholder="Search listings..."
          className="h-[38px] w-full bg-white"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        {(userType === "admin" || userType === "vendor") && (
          <Select
            value={agentFilter || "all"}
            onValueChange={handleAgentChange}
          >
            <SelectTrigger className="h-[38px] w-full bg-white">
              <SelectValue placeholder="All Agents" />
            </SelectTrigger>
            <SelectContent className="max-h-[300px]">
              <SelectItem value="all">All Agents</SelectItem>
              {agents.map((agent) => (
                <SelectItem key={agent.uuid} value={agent.uuid || ""}>
                  {agent.first_name} {agent.last_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select value={filterStatus} onValueChange={(value) => setFilterStatus(value)}>
          <SelectTrigger className="w-full h-[38px] bg-white">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Active">Active</SelectItem>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="Approval Pending">Approval Pending</SelectItem>
            <SelectItem value="Just listed">Just listed</SelectItem>
            <SelectItem value="Sold">Sold</SelectItem>
            <SelectItem value="Pending">Pending</SelectItem>
            <SelectItem value="Under contract">Under contract</SelectItem>
            <SelectItem value="Withdrawn">Withdrawn</SelectItem>
            <SelectItem value="Cancelled">Cancelled Orders</SelectItem>
          </SelectContent>
        </Select>

        <Select onValueChange={(value) => setFilterTour(value)}>
          <SelectTrigger className="h-[38px] w-full bg-white">
            <SelectValue placeholder="Tour Status" />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="true">Tour Active</SelectItem>
            <SelectItem value="false">Tour Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Select onValueChange={(value) => setSortBy(value)}>
          <SelectTrigger className="h-[38px] w-full bg-white">
            <SelectValue placeholder="Sort By" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest First</SelectItem>
            <SelectItem value="oldest">Oldest First</SelectItem>
            <SelectItem value="price_high">Price: High to Low</SelectItem>
            <SelectItem value="price_low">Price: Low to High</SelectItem>
            <SelectItem value="address_asc">Address: A-Z</SelectItem>
            <SelectItem value="address_desc">Address: Z-A</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <>
        {activeView === "listings" && (
          <div className="w-full">
            <DataTable
              data={filteredListings}
              columns={columns}
              loading={loading}
              error={error}
              userType={userType}
              headerBgOverride={`var(--${userType}-page-bg, #E4E4E4)`}
              dataName="Listings"
              manualPagination={true}
              pageCount={totalPages}
              totalCount={totalCount}
              pagination={{ pageIndex, pageSize }}
              onPaginationChange={(newPagination) => {
                setPageIndex(newPagination.pageIndex);
                setPageSize(newPagination.pageSize);
              }}
            />

            {type === "agent" && showCard && selectedData1 && (
              <QuickViewCard
                type="agent"
                data={selectedData1}
                onClose={() => setShowCard(false)}
              />
            )}
            {type === "listing" && showCard && selectedData && (
              <QuickViewCard
                type="listing"
                data={selectedData}
                onClose={() => setShowCard(false)}
              />
            )}
          </div>
        )}
        {activeView === "kanban" && (
          <>
            {loading ? (
              <div className="w-full grid grid-cols-4 gap-8 p-4 mt-20">
                {[...Array(8)].map((_, index) => (
                  <div
                    key={index}
                    className="bg-white rounded-md shadow-md p-4 animate-pulse h-[230px]"
                  >
                    <div className="h-[130px] bg-gray-200 rounded-md mb-4"></div>
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                    <div className="h-4 bg-gray-200 rounded w-1/2 mb-2"></div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="w-full flex justify-center items-center p-8 mt-20">
                <p className="text-red-500 text-lg">
                  Failed to load listings. Please try again.
                </p>
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="w-full flex justify-center items-center p-8 mt-20">
                <p className="text-gray-500 text-lg">No listings found.</p>
              </div>
            ) : (
              <div className="w-full grid grid-cols-4 gap-8 p-4 mt-20">
                {filteredListings.map((listing) => (
                  <KanbanViewCard
                    key={listing.uuid}
                    data={listing}
                    pendingApprovalMap={pendingApprovalMap}
                    onQuickView={() => {
                      setShowCard(true);
                      setType("listing");
                      setSelectedData(listing);
                    }}
                  />
                ))}
              </div>
            )}
            {totalCount > pageSize && (
              <div className="w-full px-4 pb-4">
                <div className="bg-white rounded-lg border shadow-sm">
                  <Pagination
                    data={filteredListings}
                    totalCount={totalCount}
                    itemsPerPage={pageSize}
                    currentPage={pageIndex + 1}
                    onPageChange={(page) => setPageIndex(page - 1)}
                    dataName="Listings"
                    userType={userType}
                  />
                </div>
              </div>
            )}
            {type === "agent" && showCard && selectedData1 && (
              <QuickViewCard
                type="agent"
                data={selectedData1}
                onClose={() => setShowCard(false)}
              />
            )}
            {type === "listing" && showCard && selectedData && (
              <QuickViewCard
                type="listing"
                data={selectedData}
                onClose={() => setShowCard(false)} // Fix logic here, was checking selectedData again
              />
            )}
          </>
        )}
      </>
    </div>
  );
};

export default Page;

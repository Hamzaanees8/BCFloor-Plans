"use client";

import * as React from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  Database,
  // File,
  House,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTop,
  Printer,
  Settings,
  Sliders,
  UserCheck,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Admin, BackArrow, MatterportIcon, Vendors } from "./Icons";
import Image from "next/image";
import { Logout } from "@/app/(auth)/logout";
import { useAppContext } from "@/app/context/AppContext";
import SafeLink from "./SafeLink";
import { useUnsaved } from "@/app/context/UnsavedContext";
import { usePermissions } from "@/app/hooks/usePermissions";
import { PERMISSIONS, isUserCoAgent } from "@/lib/permissions";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import { useOrganization } from "@/app/context/OrganizationContext";
import { usePortalSettings } from "@/app/hooks/usePortalSettings";

// This is sample data.
const data = {
  versions: ["1.0.1", "1.1.0-alpha", "2.0.0-beta1"],
  navMain: [
    {
      title: "DATA",
      url: "#",
      items: [
        {
          title: "Calendar",
          url: "/dashboard/calendar",
          icon: Calendar,
        },
        {
          title: "Listings",
          url: "/dashboard/listings",
          icon: House,
        },
        // {
        //   title: "Orders",
        //   url: "/dashboard/orders",
        //   icon: File,
        // },
        {
          title: "Services",
          url: "/dashboard/services",
          icon: Settings,
        },
        {
          title: "3D / Matterport",
          url: "/dashboard/matterport",
          icon: MatterportIcon,
        },
        {
          title: "Notifications",
          url: "/dashboard/notifications",
          icon: Bell,
        },
        {
          title: "Billing",
          url: "/dashboard/billing",
          icon: PanelTop,
        },
        {
          title: "Vendor Billing",
          url: "/dashboard/vendor-billing",
          icon: PanelTop,
        },
        // {
        //   title: "Sub Accounts",
        //   url: "/dashboard/sub-accounts",
        //   icon: SubAccounts,
        // },
      ],
    },
    {
      title: "PEOPLE",
      url: "#",
      items: [
        {
          title: "Agents",
          url: "/dashboard/agents",
          icon: UserCheck,
        },
        // {
        //   title: "Sub Accounts",
        //   url: "/dashboard/sub-accounts",
        //   icon: SubAccounts,
        // },
        {
          title: "Vendors",
          url: "/dashboard/vendors",
          icon: Vendors,
        },
        {
          title: "Admin",
          url: "/dashboard/admin",
          icon: Admin,
        },
      ],
    },
    {
      title: "GENERAL",
      url: "#",
      items: [
        {
          title: "Print Requests",
          url: "/dashboard/admin/print-requests",
          icon: Printer,
        },
        {
          title: "Data Migration",
          url: "/dashboard/migration",
          icon: Database,
        },
        {
          title: "Global Settings",
          url: "/dashboard/global-settings",
          icon: Sliders,
        },
      ],
    },
  ],
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { userType, unreadNotificationCount, unreadPrintRequestCount } = useAppContext();
  const { organization } = useOrganization();
  const { allowPrintRequest } = usePortalSettings();
  const pathname = usePathname();
  const router = useRouter();
  const pathSegments = pathname.split("/").filter(Boolean);
  const showBackButton = pathSegments.length > 2;
  const { confirmBack } = useUnsaved();
  //const parentPath = `/${pathSegments.slice(0, -1).join('/')}`;
  const userInfo = JSON.parse(localStorage.getItem("userInfo") || "{}");
  const { hasPermission } = usePermissions();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const { appliedSettings } = useWhiteLabel();
  const role = (userType as string) || "admin";
  const roleSettings =
    appliedSettings[role as keyof typeof appliedSettings] ||
    appliedSettings["admin"];

  // Use organization branding if available
  const orgLogo = organization?.branding?.logo || roleSettings.logo;
  const orgName = organization?.slug?.toUpperCase() || "Tojuco Solutions";

  // Extract primary color string from branding (API returns { value: "#..." } object)
  const orgPrimaryColor = organization?.branding?.primary_color
    ? (typeof organization.branding.primary_color === 'object'
      ? (organization.branding.primary_color as { value: string }).value
      : organization.branding.primary_color as string)
    : null;

  const [isLogoutHovered, setIsLogoutHovered] = React.useState(false);

  async function logoutUser() {
    const token = localStorage.getItem("token");

    if (!token) {
      console.warn("No token found");
      return;
    }

    const redirectUrl =
      userType === "agent" || userType === "co_agent"
        ? "/agent/login"
        : userType === "vendor"
          ? "/vendor/login"
          : "/login";

    try {
      localStorage.removeItem("token");
      localStorage.removeItem("userType");
      localStorage.removeItem("userInfo");
      router.push(redirectUrl);
      await Logout(token);
    } catch (error: unknown) {
      if (error instanceof Error) {
        console.error("Logout failed:", error.message);
      } else {
        console.error("Logout failed:", error);
      }
    }
  }

  const goToDashboardSection = () => {
    confirmBack(() => router.back(), {
      title: "Unsaved Changes",
      description:
        "You have unsaved changes. Do you want to discard them and go back?",
    });
  };

  const agentType = userInfo?.agent_type || userInfo?.data?.agent_type;
  const isCoAgentUser = userType === "agent" && isUserCoAgent(userInfo, userType);
  const isSubAccount =
    userType === "agent_admin" ||
    userType === "assistant" ||
    agentType === "agent_admin" ||
    agentType === "assistant" ||
    Boolean(userInfo?.agent_id || userInfo?.data?.agent_id);
  const isAgentOrSubAccount = userType === "agent" || userType === "co_agent" || isSubAccount;

  const filteredNavMain = data.navMain
    .filter((group) => {
      // Hide entire PEOPLE group for agents and sub-accounts
      return !(isAgentOrSubAccount && group.title === "PEOPLE");
    })
    .map((group) => ({
      ...group,
      title:
        (isAgentOrSubAccount || userType === "vendor") && group.title === "GENERAL"
          ? "SETTINGS"
          : group.title,
      items: group.items
        .filter((item) => {
          // Data Migration Control Center (Super Admin / Org Admin only)
          if (item.url === "/dashboard/migration" && userType !== "admin") {
            return false;
          }

          // Vendor Billing (Admin or Vendor)
          if (
            item.url === "/dashboard/vendor-billing" &&
            userType !== "admin" &&
            userType !== "vendor"
          ) {
            return false;
          }

          // Print Requests (Requires allow_print_request, visible to Admin, Agent, and Sub-Accounts)
          if (
            item.url === "/dashboard/admin/print-requests" &&
            (!allowPrintRequest || userType === "vendor")
          ) {
            return false;
          }

          // 3D / Matterport (Hidden from vendors)
          if (
            item.url === "/dashboard/matterport" &&
            userType === "vendor"
          ) {
            return false;
          }

          // Permission based filtering for Admins
          if (userType === "admin") {
            if (
              item.url === "/dashboard/calendar"
            ) {
              return true;
            }

            if (
              item.url === "/dashboard/listings" &&
              !hasPermission(PERMISSIONS.VIEW_LISTING)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/orders" &&
              !hasPermission(PERMISSIONS.VIEW_APPOINTMENTS)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/services" &&
              !hasPermission(PERMISSIONS.VIEW_SERVICES)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/vendor-billing" &&
              !hasPermission(PERMISSIONS.ACCESS_VENDOR_BILLING)
            ) {
              return false;
            }

            if (item.url === "/dashboard/billing") {
              if (isCoAgentUser || isUserCoAgent(userInfo, userType)) {
                return true;
              }
              if (!hasPermission(PERMISSIONS.ACCESS_BILLING)) {
                return false;
              }
            }

            if (
              item.url === "/dashboard/admin" &&
              !hasPermission(PERMISSIONS.VIEW_ADMIN)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/agents" &&
              !hasPermission(PERMISSIONS.VIEW_AGENT)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/vendors" &&
              !hasPermission(PERMISSIONS.VIEW_VENDOR)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/admin/print-requests" &&
              !hasPermission(PERMISSIONS.PRINT_REQUESTS)
            ) {
              return false;
            }

            if (
              item.url === "/dashboard/notifications" &&
              !hasPermission(PERMISSIONS.RECEIVE_NOTIFICATIONS)
            ) {
              return false;
            }
          }

          // Dynamic permissions for Sub-Accounts (Co-Agent, Assistant, Agent Admin)
          if (isSubAccount) {
            const canViewPropertiesAndOrders =
              hasPermission(PERMISSIONS.VIEW_LISTING) ||
              hasPermission(PERMISSIONS.VIEW_APPOINTMENTS) ||
              hasPermission(PERMISSIONS.VIEW_ALL_APPOINTMENTS) ||
              hasPermission(PERMISSIONS.VIEW_ONLY_APPOINTMENTS_FOR_CO_AGENT) ||
              hasPermission(PERMISSIONS.VIEW_ORDERS) ||
              hasPermission(PERMISSIONS.VIEW_ALL_ORDERS) ||
              hasPermission(PERMISSIONS.VIEW_ONLY_ORDERS_FOR_CO_AGENT) ||
              hasPermission(PERMISSIONS.BOOK_APPOINTMENTS) ||
              hasPermission(PERMISSIONS.CREATE_ORDERS);

            // Settings is always accessible (profile/branding)
            if (
              item.url === "/dashboard/settings" ||
              item.url === "/dashboard/global-settings"
            ) {
              return true;
            }

            // Calendar
            if (item.url === "/dashboard/calendar") {
              return true;
            }

            // Listings
            if (item.url === "/dashboard/listings") {
              return canViewPropertiesAndOrders;
            }

            // Matterport / 3D
            if (item.url === "/dashboard/matterport") {
              return canViewPropertiesAndOrders;
            }

            // Billing
            if (item.url === "/dashboard/billing") {
              if (isCoAgentUser || isUserCoAgent(userInfo, userType)) {
                return true;
              }
              return hasPermission(PERMISSIONS.ACCESS_BILLING);
            }

            // Orders / Appointments
            if (item.url === "/dashboard/orders") {
              return canViewPropertiesAndOrders;
            }

            if (item.url === "/dashboard/notifications") {
              return hasPermission(PERMISSIONS.RECEIVE_NOTIFICATIONS);
            }

            // Always hide super-admin modules for sub-accounts
            const alwaysHidden = [
              "/dashboard/admin",
              "/dashboard/services",
              "/dashboard/agents",
              "/dashboard/vendors",
              "/dashboard/vendor-billing",
              // "/dashboard/admin/print-requests",
            ];
            if (alwaysHidden.includes(item.url)) {
              return false;
            }

            return true;
          }

          // Primary Agent / Co-Agent
          if (userType === "agent" || userType === "co_agent") {
            const restrictedUrls = [
              "/dashboard/admin",
              "/dashboard/services",
              "/dashboard/agents",
              "/dashboard/vendors",
              "/dashboard/vendor-billing",
              // "/dashboard/admin/print-requests",
            ];
            return !restrictedUrls.includes(item.url);
          }

          // Restricted sections for vendors
          if (userType === "vendor") {
            const restrictedUrls = [
              "/dashboard/admin",
              "/dashboard/vendors",
              "/dashboard/services",
              "/dashboard/billing",
              "/dashboard/matterport",
            ];
            if (restrictedUrls.includes(item.url)) {
              return false;
            }
          }

          return true;
        })
        .map((item) => {
          // Rename Global Settings to Settings for agents, sub-accounts, and vendors
          if (
            (isAgentOrSubAccount || userType === "vendor") &&
            item.url === "/dashboard/global-settings"
          ) {
            return { ...item, title: "Settings", url: "/dashboard/settings" };
          }
          return item;
        }),
    }));
  return (
    <Sidebar
      {...props}
      collapsible="icon"
      className="p-0 font-alexandria border border-[#BBBBBB] z-[60]"
      style={
        {
          backgroundColor: roleSettings.sidebarBg,
          ["--sidebar-hover-bg" as string]: roleSettings.sidebarHoverBg,
          ["--sidebar-hover-text" as string]: roleSettings.sidebarHoverText,
        } as React.CSSProperties
      }
    >
      <SidebarHeader
        className="p-0 h-fit"
        style={{
          backgroundColor: roleSettings.pageTabColor,
          paddingTop: "var(--env-banner-height, 0px)",
        }}
      >
        <div className={`flex flex-col p-4 w-full h-[80px] justify-center ${isCollapsed ? 'items-center !p-2' : ''}`}>
          <div className={`flex items-center gap-x-2.5 ${isCollapsed ? 'justify-center w-full' : ''}`}>
            {orgLogo ? (
              <Image
                src={orgLogo}
                alt="Logo"
                width={isCollapsed ? 32 : (Number(roleSettings.logoWidth) || 120)}
                height={isCollapsed ? 32 : 50}
                style={{
                  width: isCollapsed ? "32px" : `${roleSettings.logoWidth}px`,
                  height: "auto",
                  maxHeight: "45px",
                  objectFit: "contain",
                }}
                className="shrink-0"
              />
            ) : (
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarImage
                  src={
                    userInfo?.avatar_url
                      ? `${userInfo.avatar_url}`
                      : "https://github.com/shadcn.png"
                  }
                />
                <AvatarFallback>CN</AvatarFallback>
              </Avatar>
            )}
            {!isCollapsed && (
              <div className="overflow-hidden">
                <p className="text-[14px] font-normal text-white font-alexandria leading-4 truncate">
                  {orgName}
                </p>
                {/* {userType !== "admin" && (
                  <p className="text-[14px] font-normal text-white font-alexandria leading-4 truncate">
                    Media Company Owner
                  </p>
                )} */}
                <p className="text-[12px] font-normal text-white font-alexandria leading-4 truncate">
                  {userInfo.first_name} {userInfo.last_name}
                </p>
              </div>
            )}
          </div>
        </div>
      </SidebarHeader>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleSidebar();
        }}
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        style={{
          top: "calc(55px + var(--env-banner-height, 0px))",
        }}
        className={`
        absolute
        -right-3
        z-[70]
        flex items-center justify-center
        h-5 w-7
        rounded-[4px]
        bg-white
        border border-[#D1D5DB]
        shadow-sm
        text-[#6B7280]
        hover:bg-gray-50
        cursor-pointer
        transition-all
  `}
      >
        {isCollapsed ? (
          <PanelLeftOpen className="h-3 w-3" />
        ) : (
          <PanelLeftClose className="h-3 w-3" />
        )}
      </button>
      <div
        className="pt-[20px] px-[12px]"
        style={{ backgroundColor: roleSettings.sidebarBg }}
      >
        {showBackButton && !isCollapsed ? (
          <div
            className={`min-h-[32px] w-full flex items-center cursor-pointer rounded-[24px]`}
            style={{ backgroundColor: roleSettings.pageTabColor }}
            onClick={goToDashboardSection}
          >
            <div className="flex items-center px-[14px] py-[4px] gap-x-[10px]">
              <BackArrow />
              <p className="text-[16px] font-semibold text-white font-alexandria">
                BACK
              </p>
            </div>
          </div>
        ) : (
          <div className={`${!isCollapsed ? "h-[32px]" : ""}`} />
        )}
      </div>
      <SidebarContent
        className={`pt-[20px] custom-scroll transition-all duration-200 !overflow-y-auto ${isCollapsed ? "px-0" : "px-[12px]"}`}
        style={{ backgroundColor: roleSettings.sidebarBg }}
      >
        {filteredNavMain.map((item) => (
          <SidebarGroup key={item.title}>
            {!isCollapsed && (
              <SidebarGroupLabel
                className="font-extrabold text-[12px] mb-2"
                style={{ color: roleSettings.sidebarText, opacity: 0.7 }}
              >
                {item.title}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              {item?.items && (
                <SidebarMenu>
                  {item.items.map((subItem) => {
                    const isActive =
                      pathname === subItem.url ||
                      pathname.startsWith(`${subItem.url}/`);

                    return (
                      <SidebarMenuItem
                        className="!justify-items-center"
                        key={subItem.title}
                      >
                        <TooltipProvider delayDuration={0}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <SidebarMenuButton
                                asChild
                                isActive={isActive}
                                className={`text-[16px] font-normal !justify-items-center flex gap-2 role-sidebar-item`}
                                style={{
                                  color: isActive
                                    ? (orgPrimaryColor || roleSettings.activeColor)
                                    : roleSettings.sidebarText,
                                  fontWeight: isActive ? "bold" : "normal",
                                  backgroundColor: isActive
                                    ? roleSettings.sidebarHoverBg
                                    : "transparent",
                                }}
                              >
                                <SafeLink
                                  href={subItem.url}
                                  className="flex items-center gap-2 w-full relative"
                                >
                                  <div className="relative">
                                    {subItem.icon && (
                                      <subItem.icon
                                        className={`h-4 w-4 shrink-0`}
                                        style={{
                                          color: isActive
                                            ? (orgPrimaryColor || roleSettings.activeColor)
                                            : roleSettings.sidebarText,
                                        }}
                                      />
                                    )}
                                    {subItem.url ===
                                      "/dashboard/notifications" &&
                                      unreadNotificationCount > 0 && (
                                        <span
                                          className="absolute -top-2 -right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none"
                                          style={{
                                            backgroundColor:
                                              (orgPrimaryColor || roleSettings.activeColor),
                                            color: "white",
                                          }}
                                        >
                                          {unreadNotificationCount}
                                        </span>
                                      )}
                                    {subItem.url === "/dashboard/admin/print-requests" && unreadPrintRequestCount > 0 && (
                                      <span
                                        className="absolute -top-2 -right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none"
                                        style={{
                                          backgroundColor: (orgPrimaryColor || roleSettings.activeColor),
                                          color: "white",
                                        }}
                                      >
                                        {unreadPrintRequestCount}
                                      </span>
                                    )}
                                  </div>
                                  {!isCollapsed && (
                                    <span className="flex items-center gap-2 flex-1">
                                      {subItem.title}
                                    </span>
                                  )}
                                </SafeLink>
                              </SidebarMenuButton>
                            </TooltipTrigger>
                            {isCollapsed && (
                              <TooltipContent
                                side="right"
                                className="bg-white border border-[#BBBBBB] text-[#424242] font-alexandria text-[14px] shadow-md"
                              >
                                {subItem.title}
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </TooltipProvider>
                      </SidebarMenuItem>
                    );
                  })}

                </SidebarMenu>
              )}
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        {/* {!isCollapsed && (
          <SidebarGroup>
            <SidebarGroupLabel
              className="font-extrabold text-[12px] mb-2"
              style={{ color: roleSettings.sidebarText, opacity: 0.7 }}
            >
              SEARCH
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-lg shadow-sm border w-full max-w-sm"
                style={{ backgroundColor: 'white', borderColor: roleSettings.sidebarText + '33' }}
              >
                <input
                  type="text"
                  placeholder="This page..."
                  className="bg-transparent outline-none w-full text-sm placeholder-gray-400"
                  style={{ color: roleSettings.sidebarText }}
                />
                <Search
                  className={`h-5 w-5 shrink-0`}
                  style={{ color: roleSettings.activeColor }}
                />
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
        )} */}
        <div className="mt-auto w-full">
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className={`pb-[20px] ${isCollapsed ? "flex justify-center pt-4" : "pt-4 px-[25px]"}`}
                >
                  <div
                    onClick={logoutUser}
                    onMouseEnter={() => setIsLogoutHovered(true)}
                    onMouseLeave={() => setIsLogoutHovered(false)}
                    className="flex items-center gap-x-2.5 cursor-pointer"
                  >
                    <LogOut
                      className="h-[18px] w-[18px] shrink-0"
                      style={{
                        color: isLogoutHovered
                          ? roleSettings.sidebarHoverText
                          : roleSettings.sidebarText,
                      }}
                    />
                    {!isCollapsed && (
                      <p
                        className="text-[16px] font-normal"
                        style={{
                          color: isLogoutHovered
                            ? roleSettings.sidebarHoverText
                            : roleSettings.sidebarText,
                        }}
                      >
                        Log Out
                      </p>
                    )}
                  </div>
                </div>
              </TooltipTrigger>
              {isCollapsed && (
                <TooltipContent
                  side="right"
                  className="bg-white border border-[#BBBBBB] text-[#424242] font-alexandria text-[14px] shadow-md"
                >
                  Log Out
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        </div>
      </SidebarContent>
    </Sidebar>
  );
}

"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppContext } from "@/app/context/AppContext";
import { usePermissions } from "@/app/hooks/usePermissions";
import { PERMISSIONS, isUserCoAgent } from "@/lib/permissions";
import { toast } from "sonner";
import { GetTourSettings } from "@/app/dashboard/global-settings/global-settings";

export default function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const { userType } = useAppContext();
  const pathname = usePathname();
  const router = useRouter();
  const [isAllowed, setIsAllowed] = useState<boolean | null>(null);
  const { hasPermission, hasAnyPermission } = usePermissions();

  useEffect(() => {
    if (!userType) return;

    let userInfo: any = null;
    if (typeof window !== "undefined") {
      try {
        userInfo = JSON.parse(localStorage.getItem("userInfo") || "{}");
      } catch {
        userInfo = null;
      }
    }

    const isSubAccount =
      userType === "agent_admin" ||
      userType === "assistant" ||
      (userType === "agent" &&
        Boolean(userInfo?.agent_id || userInfo?.data?.agent_id));

    if (
      (userType === "agent" || userType === "co_agent" || isSubAccount) &&
      ((pathname.startsWith("/dashboard/admin") && !pathname.includes("/print-requests")) ||
        pathname.startsWith("/dashboard/services") ||
        pathname.startsWith("/dashboard/vendor-billing") ||
        pathname.startsWith("/dashboard/agents") ||
        pathname.startsWith("/dashboard/vendors"))
    ) {
      router.replace("/dashboard/calendar");
      setIsAllowed(false);
      return;
    }

    // Dynamic Permission Checks for Sub-Accounts (Co-Agent, Assistant, Agent Admin)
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

      const canCreatePropertiesAndOrders =
        hasPermission(PERMISSIONS.CREATE_LISTING) ||
        hasPermission(PERMISSIONS.BOOK_APPOINTMENTS) ||
        hasPermission(PERMISSIONS.CREATE_ORDERS);

      // Settings and Global Settings are always accessible for user profile/branding
      if (
        pathname === "/dashboard/settings" ||
        pathname.startsWith("/dashboard/settings") ||
        pathname === "/dashboard/global-settings" ||
        pathname.startsWith("/dashboard/global-settings")
      ) {
        setIsAllowed(true);
        return;
      }

      // Calendar Screen
      if (pathname.startsWith("/dashboard/calendar")) {
        setIsAllowed(true);
        return;
      }

      // Listings Screen
      if (pathname.startsWith("/dashboard/listings")) {
        if (!canViewPropertiesAndOrders) {
          toast.error("You do not have permission to access listings");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }

        if (
          pathname.startsWith("/dashboard/listings/create") &&
          !canCreatePropertiesAndOrders
        ) {
          toast.error("You do not have permission to create listings");
          router.replace("/dashboard/listings");
          setIsAllowed(false);
          return;
        }

        setIsAllowed(true);
        return;
      }

      // File Manager Screen
      if (pathname.startsWith("/dashboard/file-manager")) {
        if (!canViewPropertiesAndOrders) {
          toast.error("You do not have permission to access the file manager");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }
        setIsAllowed(true);
        return;
      }

      // 3D / Matterport Tours Screen
      if (pathname.startsWith("/dashboard/matterport")) {
        if (!canViewPropertiesAndOrders) {
          toast.error("You do not have permission to access 3D tours");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }
        setIsAllowed(true);
        return;
      }

      // Billing Screen
      if (pathname.startsWith("/dashboard/billing")) {
        if (isUserCoAgent(userInfo, userType)) {
          setIsAllowed(true);
          return;
        }
        if (!hasPermission(PERMISSIONS.ACCESS_BILLING)) {
          toast.error("You do not have permission to access billing");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }
        setIsAllowed(true);
        return;
      }

      // Orders Create Screen
      if (pathname.startsWith("/dashboard/orders/create")) {
        if (isUserCoAgent(userInfo, userType)) {
          setIsAllowed(true);
          return;
        }
        if (!canCreatePropertiesAndOrders) {
          toast.error("You do not have permission to create orders");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }
        setIsAllowed(true);
        return;
      }

      // Orders Screen & Order Details
      if (pathname.startsWith("/dashboard/orders")) {
        if (!canViewPropertiesAndOrders) {
          toast.error("You do not have permission to access orders");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }
        setIsAllowed(true);
        return;
      }

      // Notifications Screen
      if (pathname.startsWith("/dashboard/notifications")) {
        if (!hasPermission(PERMISSIONS.RECEIVE_NOTIFICATIONS)) {
          toast.error("You do not have permission to access notifications");
          router.replace("/dashboard/settings");
          setIsAllowed(false);
          return;
        }
        setIsAllowed(true);
        return;
      }

      setIsAllowed(true);
      return;
    }

    // Primary Agent / Co-Agent: full access to agent screens
    if (userType === "agent" || userType === "co_agent") {
      setIsAllowed(true);
      return;
    }

    if (
      userType === "vendor" &&
      (
        pathname.startsWith("/dashboard/vendors") ||
        (pathname.startsWith("/dashboard/admin") && !pathname.includes("/print-requests")) ||
        pathname.startsWith("/dashboard/services") ||
        pathname.startsWith("/dashboard/matterport") ||
        pathname.startsWith("/dashboard/billing") ||
        pathname.startsWith("/dashboard/listings/create") ||
        (pathname.startsWith("/dashboard/vendor-billing") &&
          pathname.replace(/\/$/, "") !== "/dashboard/vendor-billing" &&
          !pathname.startsWith("/dashboard/vendor-billing/my-invoices"))
      )
    ) {
      if (pathname.startsWith("/dashboard/matterport")) {
        toast.error("You do not have permission to access 3D tours");
      }
      router.replace("/dashboard/calendar");
      setIsAllowed(false);
      return;
    }

    if (userType === "admin") {
      if (pathname.startsWith("/dashboard/vendor-billing")) {
        if (!hasPermission(PERMISSIONS.ACCESS_VENDOR_BILLING)) {
          toast.error("You do not have permission to access vendor billing");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/billing")) {
        if (!hasPermission(PERMISSIONS.ACCESS_BILLING)) {
          toast.error("You do not have permission to access billing");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/listings")) {
        if (!hasPermission(PERMISSIONS.VIEW_LISTING)) {
          toast.error("You do not have permission to access listings");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/admin/print-requests")) {
        if (!hasPermission(PERMISSIONS.PRINT_REQUESTS)) {
          toast.error("You do not have permission to access print requests");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }

        GetTourSettings()
          .then((res) => {
            const settings = res.data?.portal_settings || res.portal_settings;
            if (settings && !settings.allow_print_request) {
              toast.error("Print requests are disabled for this organization");
              router.replace("/dashboard/global-settings");
              setIsAllowed(false);
            } else {
              setIsAllowed(true);
            }
          })
          .catch(() => {
            setIsAllowed(true);
          });
        return;
      }

      if (pathname.startsWith("/dashboard/notifications")) {
        if (!hasPermission(PERMISSIONS.RECEIVE_NOTIFICATIONS)) {
          toast.error("You do not have permission to access notifications");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/orders/create")) {
        if (!hasPermission(PERMISSIONS.BOOK_APPOINTMENTS)) {
          toast.error("You do not have permission to create orders");
          router.replace("/dashboard/listings");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.includes("/dashboard/orders/") && pathname.includes("/edit")) {
        if (!hasPermission(PERMISSIONS.EDIT_APPOINTMENTS)) {
          toast.error("You do not have permission to edit orders");
          router.replace("/dashboard/listings");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/vendors")) {
        if (!hasPermission(PERMISSIONS.VIEW_VENDOR)) {
          toast.error("You do not have permission to view vendors");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
        if (pathname.includes("/edit") && !hasPermission(PERMISSIONS.UPDATE_VENDOR)) {
          toast.error("You do not have permission to update vendors");
          router.replace("/dashboard/vendors");
          setIsAllowed(false);
          return;
        }
        if (pathname.includes("/create") && !hasPermission(PERMISSIONS.CREATE_VENDOR)) {
          toast.error("You do not have permission to create vendors");
          router.replace("/dashboard/vendors");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/agents")) {
        if (!hasPermission(PERMISSIONS.VIEW_AGENT)) {
          toast.error("You do not have permission to view agents");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
        if (pathname.includes("/create") && !hasPermission(PERMISSIONS.CREATE_AGENT)) {
          toast.error("You do not have permission to create agents");
          router.replace("/dashboard/agents");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/services")) {
        if (!hasPermission(PERMISSIONS.VIEW_SERVICES)) {
          toast.error("You do not have permission to view services");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
        if (pathname.includes("/create") && !hasPermission(PERMISSIONS.CREATE_SERVICES)) {
          toast.error("You do not have permission to create services");
          router.replace("/dashboard/services");
          setIsAllowed(false);
          return;
        }
      }

      if (pathname.startsWith("/dashboard/calendar")) {
        setIsAllowed(true);
        return;
      }

      if (pathname.startsWith("/dashboard/orders") && !pathname.includes("/create") && !pathname.includes("/edit")) {
        if (!hasPermission(PERMISSIONS.VIEW_APPOINTMENTS)) {
          toast.error("You do not have permission to view orders");
          router.replace("/dashboard/global-settings");
          setIsAllowed(false);
          return;
        }
      }

      if ((pathname.startsWith("/dashboard/admin") && !pathname.includes("/print-requests"))) {
        if (pathname.includes("/create")) {
          if (!hasPermission(PERMISSIONS.CREATE_ADMIN)) {
            toast.error("You do not have permission to create admins");
            router.replace("/dashboard/admin");
            setIsAllowed(false);
            return;
          }
        } else if (!pathname.includes("/print-requests")) {
          if (!hasPermission(PERMISSIONS.VIEW_ADMIN)) {
            toast.error("You do not have permission to view admins");
            router.replace("/dashboard/global-settings");
            setIsAllowed(false);
            return;
          }
        }
      }

      setIsAllowed(true);
      return;
    }

    if (userType === "vendor") {
      setIsAllowed(true);
      return;
    }

    if (userType === "agent") {
      setIsAllowed(true);
      return;
    }

    router.replace("/403");
    setIsAllowed(false);
  }, [userType, pathname, router, hasPermission, hasAnyPermission]);


  if (isAllowed === null) return null;

  return <>{isAllowed && children}</>;
}

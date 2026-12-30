"use client";

import React, { useEffect, useState } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { vendorBillingService, VendorInvoice } from "../VendorBillingService";
import { GetOne } from "@/app/dashboard/vendors/vendors";
import { useAppContext } from "@/app/context/AppContext";
import { useWhiteLabel } from "@/app/context/Whitelabel";
import { Eye, Download as DownloadIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useIsMobile } from "@/hooks/use-mobile";

import { ViewInvoiceModal } from "../components/ViewInvoiceModal";

export default function MyInvoicesPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [invoices, setInvoices] = useState<VendorInvoice[]>([]);
    const [hasTravelRate, setHasTravelRate] = useState(false);
    
    // View state
    const [viewingInvoice, setViewingInvoice] = useState<VendorInvoice | null>(null);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);
    
    const { userType } = useAppContext();
    const { appliedSettings } = useWhiteLabel();
    const isMobile = useIsMobile();
    const role = (userType as string) || 'admin';
    const roleSettings = appliedSettings[role as keyof typeof appliedSettings] || appliedSettings['admin'];
    const headerBg = `color-mix(in srgb, ${roleSettings.pageBg} 90%, black)`;

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            router.push("/login");
            return;
        }

        fetchInvoices(token);
    }, [router]);

    const fetchInvoices = async (token: string) => {
        try {
            let vendorUuid: string | undefined;
            try {
                const rawUserInfo = localStorage.getItem("userInfo");
                if (rawUserInfo) {
                    const parsed = JSON.parse(rawUserInfo);
                    vendorUuid = parsed?.uuid || parsed?.data?.uuid;
                }
            } catch {
                vendorUuid = undefined;
            }

            const [data, vendorRes] = await Promise.all([
                vendorBillingService.getMyInvoices(token),
                vendorUuid ? GetOne(vendorUuid).catch(() => null) : Promise.resolve(null),
            ]);
            setInvoices(data);
            setHasTravelRate(Number(vendorRes?.data?.settings?.payment_per_km ?? 0) > 0);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch my invoices:", err);
            toast.error("Failed to load invoice history");
            setLoading(false);
        }
    };

    const showTravel = hasTravelRate || invoices.some((inv) => Number(inv.travel_amount) > 0);

    const handleView = async (invoice: VendorInvoice) => {
        const token = localStorage.getItem("token");
        if (!token) return;
        
        try {
            const details = await vendorBillingService.getInvoiceDetails(invoice.uuid, token);
            setViewingInvoice(details);
            setIsViewModalOpen(true);
        } catch (err) {
            console.error("Failed to fetch invoice details:", err);
            toast.error("Failed to load invoice details");
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'paid': return 'bg-green-100 text-green-700 hover:bg-green-100/80';
            case 'draft': return 'bg-yellow-100 text-yellow-700 hover:bg-yellow-100/80';
            case 'cancelled': return 'bg-gray-100 text-gray-700 hover:bg-gray-100/80';
            default: return 'bg-blue-100 text-blue-700 hover:bg-blue-100/80';
        }
    };

    return (
        <div className="font-alexandria" style={{ backgroundColor: roleSettings.pageBg, minHeight: '100vh' }}>
            <div className="w-full h-[80px] flex justify-between items-center px-[20px] border-b" style={{ backgroundColor: headerBg, boxShadow: "0px 4px 4px #0000001F" }}>
                <div className="flex flex-col">
                    <h1 className="text-[16px] md:text-[24px] font-[400] tracking-tight" style={{ color: roleSettings.pageTabColor }}>My Invoices</h1>
                    <p className="text-xs md:text-sm" style={{ color: roleSettings.pageTabColor, opacity: 0.8 }}>View your payout history and detailed invoice information.</p>
                </div>
            </div>

            <div className="p-6 space-y-6">
                <Card className={isMobile ? "border-0 shadow-none bg-transparent" : ""}>
                {loading ? (
                    <div className="p-4 space-y-4">
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                    </div>
                ) : isMobile ? (
                    <div className="space-y-4">
                        {invoices.length === 0 ? (
                            <div className="text-center py-10 text-muted-foreground text-sm font-medium">
                                No invoices found.
                            </div>
                        ) : (
                            invoices.map((invoice) => {
                                const status = invoice.status || "draft";
                                let bgColor = "#E06D5E"; // cancelled
                                if (status === "paid") bgColor = "#6BAE41";
                                else if (status === "draft") bgColor = "#F5A623";

                                return (
                                    <Card key={invoice.uuid} className="overflow-hidden border border-gray-100 shadow-sm">
                                        <CardContent className="p-4 space-y-4">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <h3 className="text-sm font-bold text-gray-900" style={{ color: roleSettings?.pageTabColor }}>
                                                        #{invoice.invoice_number}
                                                    </h3>
                                                    <p className="text-[10px] text-gray-400 mt-1">
                                                        {new Date(invoice.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" })}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[14px] font-bold text-gray-800">${Number(invoice.total_amount).toFixed(2)}</p>
                                                    <Badge className="text-white px-2 py-0.5 rounded text-[9px] font-medium uppercase mt-2 border-0" style={{ backgroundColor: bgColor }}>
                                                        {status.toUpperCase()}
                                                    </Badge>
                                                </div>
                                            </div>

                                            <div className={`text-xs text-gray-500 grid ${(showTravel || Number(invoice.travel_amount) > 0) ? "grid-cols-2" : "grid-cols-1"} gap-2 pt-2 border-t border-gray-50`}>
                                                <div>
                                                    <span className="text-gray-400">Services:</span> ${Number(invoice.subtotal).toFixed(2)}
                                                </div>
                                                {(showTravel || Number(invoice.travel_amount) > 0) && (
                                                    <div>
                                                        <span className="text-gray-400">Travel:</span> ${Number(invoice.travel_amount).toFixed(2)}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex gap-2 pt-3 border-t border-gray-100">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="flex-1 h-9 text-xs gap-1.5"
                                                    onClick={() => handleView(invoice)}
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    Details
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-9 w-9 p-0 flex-shrink-0"
                                                    onClick={() => handleView(invoice)}
                                                >
                                                    <DownloadIcon className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })
                        )}
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Invoice Number</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Services</TableHead>
                                {showTravel && <TableHead>Travel</TableHead>}
                                <TableHead>Total Amount</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {invoices.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={showTravel ? 7 : 6} className="text-center py-10 text-muted-foreground">
                                        No invoices found.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                invoices.map((invoice) => (
                                    <TableRow key={invoice.uuid}>
                                        <TableCell className="font-mono text-sm">{invoice.invoice_number}</TableCell>
                                        <TableCell>{new Date(invoice.created_at).toLocaleDateString()}</TableCell>
                                        <TableCell>${Number(invoice.subtotal).toFixed(2)}</TableCell>
                                        {showTravel && <TableCell>${Number(invoice.travel_amount).toFixed(2)}</TableCell>}
                                        <TableCell className="font-bold">${Number(invoice.total_amount).toFixed(2)}</TableCell>
                                        <TableCell>
                                            <Badge className={getStatusColor(invoice.status)}>
                                                {invoice.status.toUpperCase()}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button 
                                                    variant="outline" 
                                                    size="sm" 
                                                    className="h-8 gap-2"
                                                    onClick={() => handleView(invoice)}
                                                >
                                                    <Eye className="h-4 w-4" />
                                                    View
                                                </Button>
                                                <Button 
                                                    variant="ghost" 
                                                    size="sm" 
                                                    className="h-8 w-8 p-0"
                                                    onClick={() => handleView(invoice)}
                                                >
                                                    <DownloadIcon className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                )}
            </Card>

            {viewingInvoice && (
                <ViewInvoiceModal 
                    isOpen={isViewModalOpen} 
                    onClose={() => setIsViewModalOpen(false)} 
                    invoice={viewingInvoice}
                    roleSettings={roleSettings}
                />
            )}
            </div>
        </div>
    );
}


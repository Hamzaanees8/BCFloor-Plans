'use client'
import React, { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Printer, Download, Loader2, Edit2, Save, X, RotateCcw, CreditCard, Check, RefreshCw, Calendar, Trash2, ArrowRightLeft } from 'lucide-react'
import InvoiceDocument from './InvoiceDocument'
import { UpdateInvoice, DownloadInvoice, TransferInvoiceToPrimary } from '../invoice_api'
import { ResyncInvoiceToQb } from '@/app/dashboard/global-settings/qb-sync-logs'
import RefundModal from './RefundModal'
import DeleteInvoiceModal from './DeleteInvoiceModal'
import {
    PendingCancellationFeeModal,
    PendingFeeInvoiceItem,
} from '@/app/dashboard/billing/components/PendingCancellationFeeModal'
import { toast } from 'sonner'
import { useWhiteLabel } from '@/app/context/Whitelabel'
import { useAppContext } from '@/app/context/AppContext'
import { isRenewalInvoice, isMainInvoice, isInvoiceLinkedToService } from '../invoice_utils'

type InvoiceModalProps = {
    uuid: string;
    isOpen: boolean;
    onClose: () => void;
}

const renewalPlans = [
    { id: "30_days", unit: "days", days: 30, months: 1, label: "30 Days Extension", price: 20 },
    { id: "3_months", unit: "months", months: 3, days: 90, label: "3 Months", price: 35 },
    { id: "6_months", unit: "months", months: 6, days: 180, label: "6 Months", price: 60 },
    { id: "12_months", unit: "months", months: 12, days: 365, label: "1 Year (12 Months)", price: 100 },
];

const InvoiceModal = ({ uuid, isOpen, onClose }: InvoiceModalProps) => {
    const [invoice, setInvoice] = useState<any>(null)
    const [loading, setLoading] = useState(true)
    const [isEditing, setIsEditing] = useState(false)
    const [editData, setEditData] = useState<any>(null)
    const [saving, setSaving] = useState(false)
    const [paying, setPaying] = useState(false)
    const [updatingPlan, setUpdatingPlan] = useState(false)
    const [selectedPlanId, setSelectedPlanId] = useState<string>("6_months")
    const [isRefundModalOpen, setIsRefundModalOpen] = useState(false)
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false)
    const [transferReason, setTransferReason] = useState('')
    const [transferring, setTransferring] = useState(false)
    const [downloading, setDownloading] = useState(false)
    const [resyncingQb, setResyncingQb] = useState(false)
    const [pendingFeeModal, setPendingFeeModal] = useState<{
        pendingFees: PendingFeeInvoiceItem[];
        message?: string;
    } | null>(null)
    const [viewFeeInvoiceUuid, setViewFeeInvoiceUuid] = useState<string | null>(null)
    const { userType } = useAppContext()
    const { appliedSettings } = useWhiteLabel()
    const role = (userType as string) || 'admin'
    const roleSettings = appliedSettings[role as keyof typeof appliedSettings] || appliedSettings['admin']

    useEffect(() => {
        if (isOpen && uuid) {
            fetchInvoice()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, uuid])

    const fetchInvoice = () => {
        const token = localStorage.getItem('token')
        if (!token || !uuid) return

        setLoading(true)
        const url = `${process.env.NEXT_PUBLIC_API_URL}/invoices/${uuid}`;
        fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        })
            .then(async (res) => {
                if (res.ok) {
                    return res.json();
                }
                const fallbackRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/invoices?order_uuid=${uuid}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                return fallbackRes.json();
            })
            .then(res => {
                const inv = Array.isArray(res?.data) ? res.data[0] : (res?.data || res);
                if (inv && (inv.id || inv.uuid)) {
                    setInvoice(inv)
                    setEditData(JSON.parse(JSON.stringify(inv))) // Deep copy for editing

                    // Match plan if possible
                    if (inv.subtotal) {
                        const found = renewalPlans.find(p => Math.abs(Number(p.price) - Number(inv.subtotal)) < 0.5);
                        if (found) setSelectedPlanId(found.id);
                    }
                }
            })
            .catch(() => { })
            .finally(() => setLoading(false))
    }

    const isMatterportInvoice = invoice && (
        (invoice.notes || '').toLowerCase().includes('matterport') ||
        (invoice.notes || '').toLowerCase().includes('3d tour') ||
        (invoice.items || []).some((it: any) =>
            (it.description || '').toLowerCase().includes('matterport') ||
            (it.description || '').toLowerCase().includes('3d tour')
        )
    );

    const isMatterportRenewalInvoice = invoice && (
        (invoice.notes || '').toLowerCase().includes('hosting renewal') ||
        ((invoice.notes || '').toLowerCase().includes('renewal') && ((invoice.notes || '').toLowerCase().includes('matterport') || (invoice.notes || '').toLowerCase().includes('3d tour'))) ||
        (invoice.items || []).some((it: any) =>
            (it.description || '').toLowerCase().includes('hosting renewal') ||
            ((it.description || '').toLowerCase().includes('renewal') && ((it.description || '').toLowerCase().includes('matterport') || (it.description || '').toLowerCase().includes('3d tour')))
        )
    );

    const isPaid = invoice && ['paid', 'refunded', 'partially_refunded', 'partial_refunded'].includes((invoice.status || '').toLowerCase());

    const handlePrint = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;

        const content = document.getElementById('invoice-download-content')?.innerHTML;
        printWindow.document.write(`
            <html>
                <head>
                    <title>Invoice #${invoice?.invoice_number || invoice?.id}</title>
                    <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
                    <style>
                        body { font-family: sans-serif; padding: 40px; }
                        .no-print { display: none; }
                    </style>
                </head>
                <body>
                    ${content}
                    <script>setTimeout(() => { window.print(); window.close(); }, 500);</script>
                </body>
            </html>
        `);
        printWindow.document.close();
    }

    const handleDownload = async () => {
        if (!invoice?.uuid) return;
        setDownloading(true);
        try {
            await DownloadInvoice(invoice.uuid, invoice.invoice_number || invoice.id);
            toast.success("Invoice downloaded successfully");
        } catch (err) {
            console.error("Failed to download invoice:", err);
            toast.error("Failed to download invoice");
        } finally {
            setDownloading(false);
        }
    }

    const handleSave = async () => {
        if (!editData) return
        setSaving(true)
        const token = localStorage.getItem('token')
        if (!token || !invoice?.uuid) return

        try {
            const payload = {
                notes: editData.notes,
                tax_rate: editData.tax_rate,
                tax_type: editData.tax_type,
                tax_number: editData.tax_number || editData.tax_snapshot?.tax_number,
                items: editData.items.map((item: any) => ({
                    uuid: item.uuid || undefined,
                    description: item.description,
                    quantity: parseFloat(item.quantity) || 1,
                    unit_price: parseFloat(item.unit_price) || 0,
                    gst_enabled: item.gst_enabled !== undefined ? Boolean(item.gst_enabled) : true,
                    pst_enabled: item.pst_enabled !== undefined ? Boolean(item.pst_enabled) : false,
                    order_service_id: item.order_service_id || item.order_service?.id || item.orderService?.id || null,
                    order_service_uuid: item.order_service_uuid || item.order_service?.uuid || item.orderService?.uuid || null,
                }))
            }
            await UpdateInvoice(invoice.uuid, payload)
            toast.success('Invoice updated successfully')
            fetchInvoice()
            setIsEditing(false)
        } catch (error) {
            console.error('Save failed:', error)
            toast.error('Failed to update invoice')
        } finally {
            setSaving(false)
        }
    }

    const handleUpdateMatterportPlan = async (targetMethod: 'invoice' | 'stripe' = 'invoice') => {
        if (!invoice) return;
        const token = localStorage.getItem('token');
        if (!token) return;

        const selectedPlan = renewalPlans.find(p => p.id === selectedPlanId) || renewalPlans[0];
        const isDays = selectedPlan.unit === "days";
        const daysCount = isDays ? selectedPlan.days : (selectedPlan.months ? selectedPlan.months * 30 : 30);
        const monthsCount = !isDays ? selectedPlan.months : Math.max(1, Math.round((selectedPlan.days || 30) / 30));

        setUpdatingPlan(true);
        try {
            const tourUuid = invoice.order?.uuid || invoice.uuid;
            let returnUrl: string | undefined;
            if (typeof window !== 'undefined') {
                const parsed = new URL(window.location.href);
                parsed.searchParams.delete('session_id');
                returnUrl = parsed.toString();
            }

            const payload = {
                duration_days: daysCount,
                duration_months: monthsCount,
                plan_id: selectedPlan.id,
                amount: selectedPlan.price,
                payment_method: targetMethod,
                notes: invoice.notes,
                return_url: returnUrl,
            };

            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/matterport/${tourUuid}/renew`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            }).then(r => r.json());

            if (res && res.success) {
                if (targetMethod === 'stripe') {
                    const checkoutUrl = res.checkout_url || res.data?.checkout_url;
                    if (checkoutUrl) {
                        toast.success('Redirecting to Stripe payment...');
                        window.location.href = checkoutUrl;
                        return;
                    }
                }

                toast.success(`Invoice updated to ${selectedPlan.label} ($${Number(res.data?.invoice?.total || (selectedPlan.price * 1.05)).toFixed(2)} CAD).`);
                fetchInvoice();
            } else {
                toast.error(res?.message || 'Failed to update invoice duration.');
            }
        } catch (err: any) {
            console.error('Update plan error:', err);
            toast.error(err.message || 'An error occurred while updating invoice.');
        } finally {
            setUpdatingPlan(false);
        }
    };

    const handlePayNow = async () => {
        if (!invoice) return;
        const token = localStorage.getItem('token');
        if (!token) {
            toast.error('Please log in to continue.');
            return;
        }

        // If it's a Matterport renewal invoice, trigger renew endpoint with stripe
        if (isMatterportInvoice) {
            await handleUpdateMatterportPlan('stripe');
            return;
        }

        // Otherwise standard agent checkout session
        setPaying(true);
        try {
            let returnUrl: string | undefined;
            if (typeof window !== 'undefined') {
                const parsed = new URL(window.location.href);
                parsed.searchParams.delete('session_id');
                returnUrl = parsed.toString();
            }
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/agent/pay/create-session`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    agent_uuid: invoice.agent?.uuid || invoice.agent_uuid,
                    amount: parseFloat(invoice.total || 0),
                    currency: invoice.currency || 'cad',
                    order_id: invoice.order_id || invoice.order?.id,
                    invoice_uuid: invoice.uuid,
                    payment_type: 'full',
                    url: returnUrl,
                }),
            }).then(r => r.json());

            const checkoutUrl = res.url || res.data?.url || res.checkout_url;
            if (checkoutUrl) {
                toast.success('Redirecting to Stripe payment...');
                window.location.href = checkoutUrl;
                return;
            }

            if (
                res?.code === 'PENDING_CANCELLATION_FEE' &&
                Array.isArray(res?.pending_fee_invoices) &&
                res.pending_fee_invoices.length > 0
            ) {
                setPendingFeeModal({
                    pendingFees: res.pending_fee_invoices,
                    message: res.message,
                });
                return;
            }

            toast.error(res.message || 'Failed to initiate checkout session.');
        } catch (err: any) {
            console.error('Pay error:', err);
            toast.error(err.message || 'Failed to process payment.');
        } finally {
            setPaying(false);
        }
    };

    const handleMarkPaid = async () => {
        if (!invoice) return;
        const token = localStorage.getItem('token');
        if (!token) return;

        setPaying(true);
        try {
            if (isMatterportInvoice && invoice.order?.uuid) {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/matterport/${invoice.order.uuid}/renew`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        amount: parseFloat(invoice.total || invoice.subtotal || 0),
                        payment_method: 'manual',
                        notes: invoice.notes,
                    }),
                }).then(r => r.json());

                if (res.success) {
                    toast.success('Invoice marked as paid and hosting renewed!');
                    fetchInvoice();
                    return;
                }
            }

            const total = Number(invoice.total) || 0;
            const paid = Number(invoice.paid_amount) || 0;
            const refunded = Number(invoice.refunded_amount) || 0;
            const netPaid = Math.max(0, paid - refunded);
            const remaining = Math.max(0, Math.round((total - netPaid) * 100) / 100);
            const amountToMark = (netPaid > 0 && remaining > 0) ? remaining : total;

            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/invoices/${invoice.uuid}/markPaid`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    amount: amountToMark,
                    payment_method: 'manual',
                }),
            }).then(r => r.json());

            if (res.success || res.status) {
                toast.success('Invoice marked as paid!');
                fetchInvoice();
            } else {
                toast.error(res.message || 'Failed to mark invoice as paid.');
            }
        } catch (err: any) {
            console.error('Mark paid error:', err);
            toast.error(err.message || 'An error occurred.');
        } finally {
            setPaying(false);
        }
    };

    const handleRefund = async () => {
        setIsRefundModalOpen(true)
    }

    const canTransferToPrimary =
        role === 'admin' &&
        invoice &&
        ['co-agent', 'co_agent'].includes((invoice.agent_type || '').toLowerCase()) &&
        ['draft', 'issued'].includes((invoice.status || '').toLowerCase()) &&
        parseFloat(invoice.paid_amount || '0') <= 0 &&
        !invoice.quickbooks_invoice_id;

    const handleTransferToPrimary = async () => {
        if (!invoice?.uuid) return;
        setTransferring(true);
        try {
            const res = await TransferInvoiceToPrimary(invoice.uuid, transferReason);
            if (res?.success) {
                toast.success(res.message || 'Invoice transferred to main agent.');
                setIsTransferModalOpen(false);
                setTransferReason('');
                fetchInvoice();
            } else {
                toast.error(res?.message || 'Failed to transfer invoice.');
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.message || err?.message || 'Failed to transfer invoice.');
        } finally {
            setTransferring(false);
        }
    }

    const handleResyncQb = async () => {
        if (!invoice?.uuid) return;
        setResyncingQb(true);
        try {
            const res = await ResyncInvoiceToQb(invoice.uuid);
            if (res.success) {
                toast.success(res.message || 'Invoice synced with QuickBooks successfully.');
                setInvoice((prev: any) => prev ? {
                    ...prev,
                    quickbooks_invoice_id: res.data?.quickbooks_invoice_id ?? prev.quickbooks_invoice_id,
                    quickbooks_synced_at: res.data?.quickbooks_synced_at ?? prev.quickbooks_synced_at,
                } : prev);
            } else {
                toast.error(res.message || 'QuickBooks sync failed.');
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to sync invoice with QuickBooks.');
        } finally {
            setResyncingQb(false);
        }
    }

    const recalulateTotals = (items: any[], taxRate: number) => {
        const subtotal = items.reduce((acc, item) => acc + (parseFloat(item.quantity) * parseFloat(item.unit_price) || 0), 0)
        const taxAmount = subtotal * (taxRate / 100)
        return {
            subtotal: subtotal.toFixed(2),
            tax_amount: taxAmount.toFixed(2),
            total: (subtotal + taxAmount).toFixed(2)
        }
    }

    const updateItem = (index: number, field: string, value: any) => {
        const newItems = [...editData.items]
        newItems[index] = { ...newItems[index], [field]: value }

        const totals = recalulateTotals(newItems, parseFloat(editData.tax_rate))
        setEditData({
            ...editData,
            items: newItems,
            ...totals
        })
    }

    const addItem = () => {
        const newItem = {
            description: '',
            quantity: 1,
            unit_price: 0,
            amount: 0,
            order_service_id: null
        }
        const newItems = [...editData.items, newItem]
        const totals = recalulateTotals(newItems, parseFloat(editData.tax_rate))
        setEditData({
            ...editData,
            items: newItems,
            ...totals
        })
    }

    const removeItem = (index: number) => {
        const newItems = editData.items.filter((_: any, i: number) => i !== index)
        const totals = recalulateTotals(newItems, parseFloat(editData.tax_rate))
        setEditData({
            ...editData,
            items: newItems,
            ...totals
        })
    }

    const updateTaxRate = (val: string) => {
        const rate = parseFloat(val) || 0
        const totals = recalulateTotals(editData.items, rate)
        setEditData({
            ...editData,
            tax_rate: val,
            ...totals
        })
    }

    const updateTaxType = (val: string) => {
        setEditData({
            ...editData,
            tax_type: val
        })
    }

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto font-alexandria">
                <DialogHeader className="flex flex-col gap-3 border-b pb-4">
                    <div className="flex justify-between items-center w-full pr-8">
                        <DialogTitle className="text-xl font-bold flex items-center gap-2 flex-wrap">
                            <span className="whitespace-nowrap">{loading ? 'Loading Invoice...' : invoice ? `Invoice #${invoice.invoice_number || invoice.id}` : 'Invoice'}</span>
                            {invoice && !loading && (
                                isRenewalInvoice(invoice) ? (
                                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-purple-100 text-purple-700 uppercase border border-purple-200 whitespace-nowrap">
                                        Hosting Renewal
                                    </span>
                                ) : isMainInvoice(invoice) ? (
                                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-emerald-100 text-emerald-800 uppercase border border-emerald-300 whitespace-nowrap">
                                        Main Invoice
                                    </span>
                                ) : isInvoiceLinkedToService(invoice) ? (
                                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-blue-100 text-blue-700 uppercase border border-blue-200 whitespace-nowrap">
                                        Service Invoice
                                    </span>
                                ) : (
                                    <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-amber-100 text-amber-800 uppercase border border-amber-300 whitespace-nowrap">
                                        Orphan Invoice
                                    </span>
                                )
                            )}
                            {invoice && !loading && invoice.quickbooks_invoice_id && (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-green-100 text-green-800 uppercase border border-green-300 whitespace-nowrap">
                                    QB Synced #{invoice.quickbooks_invoice_id}
                                </span>
                            )}
                            {invoice && !loading && (invoice.transferred_at || invoice.original_agent) && (
                                <span className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-indigo-100 text-indigo-800 uppercase border border-indigo-300 whitespace-nowrap">
                                    Transferred{invoice.original_agent ? ` from ${`${invoice.original_agent.first_name || ''} ${invoice.original_agent.last_name || ''}`.trim() || invoice.original_agent.email}` : ''}
                                </span>
                            )}
                        </DialogTitle>
                    </div>
                    <div className="flex gap-2 flex-wrap items-center justify-end w-full">
                        {invoice && !loading && (
                            <>
                                {isEditing ? (
                                    <>
                                        <Button variant="outline" size="sm" onClick={() => setIsEditing(false)} disabled={saving} className="border-gray-300 text-gray-700 hover:bg-gray-700 hover:text-white hover:border-gray-700 shadow-sm">
                                            <X className="mr-2 h-4 w-4" /> Cancel
                                        </Button>
                                        <Button size="sm" onClick={handleSave} disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm">
                                            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />} Save Changes
                                        </Button>
                                    </>
                                ) : (
                                    <>
                                        {/* Pay Now Button for Unpaid Invoice */}
                                        {!isPaid && (
                                            <Button
                                                size="sm"
                                                onClick={handlePayNow}
                                                disabled={paying || updatingPlan}
                                                className="bg-[#4290E9] hover:bg-[#2b74c7] text-white flex items-center gap-1.5 shadow-sm font-bold"
                                            >
                                                {paying || updatingPlan ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : (
                                                    <CreditCard className="h-4 w-4" />
                                                )}
                                                Pay ${Number(invoice.total || 0).toFixed(2)} CAD via Stripe
                                            </Button>
                                        )}

                                        {/* Mark Paid (Admin Only) */}
                                        {role === 'admin' && !isPaid && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={handleMarkPaid}
                                                disabled={paying}
                                                className="border-emerald-600 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-semibold flex items-center gap-1 shadow-sm"
                                            >
                                                <Check className="h-4 w-4" /> Mark Paid
                                            </Button>
                                        )}

                                        {/* Transfer Co-Agent Invoice to Main Agent (Admin Only) */}
                                        {canTransferToPrimary && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setIsTransferModalOpen(true)}
                                                disabled={transferring}
                                                className="border-indigo-600 text-indigo-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 font-semibold flex items-center gap-1.5 shadow-sm"
                                            >
                                                <ArrowRightLeft className="h-4 w-4" /> Transfer to Main Agent
                                            </Button>
                                        )}

                                        {role === 'admin' &&
                                            ['paid', 'partially_refunded', 'partial_refunded'].includes((invoice.status || '').toLowerCase()) &&
                                            (parseFloat(invoice.paid_amount || invoice.total || 0) - parseFloat(invoice.refunded_amount || 0)) > 0 && (
                                            <Button variant="outline" size="sm" onClick={handleRefund} disabled={saving} className="border-orange-500 text-orange-600 hover:bg-orange-600 hover:text-white hover:border-orange-600 shadow-sm">
                                                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RotateCcw className="h-4 w-4 mr-2" />} Refund
                                            </Button>
                                        )}
                                        {role === 'admin' &&
                                            !['paid', 'refunded'].includes((invoice.status || '').toLowerCase()) &&
                                            (parseFloat(invoice.total || 0) === 0 || (invoice.status || '').toLowerCase() !== 'partially_refunded') && (
                                            <Button variant="outline" size="sm" onClick={() => setIsEditing(true)} className="border-blue-600 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 shadow-sm">
                                                <Edit2 className="h-4 w-4 mr-2" /> Edit
                                            </Button>
                                        )}
                                        {role === 'admin' &&
                                            !['paid', 'void', 'refunded', 'partially_paid', 'partial_paid'].includes((invoice.status || '').toLowerCase()) &&
                                            parseFloat(invoice.paid_amount || '0') <= 0 && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setIsDeleteModalOpen(true)}
                                                className="text-red-600 border-red-500 hover:bg-red-600 hover:text-white hover:border-red-600 flex items-center gap-1 font-semibold shadow-sm"
                                            >
                                                <Trash2 className="h-4 w-4 mr-1" /> Delete
                                            </Button>
                                        )}
                                        {role === 'admin' &&
                                            (['paid', 'partially_paid', 'partial_paid', 'partially_refunded', 'partial_refunded'].includes((invoice.status || '').toLowerCase()) ||
                                                parseFloat(invoice.paid_amount || '0') > 0) && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={handleResyncQb}
                                                disabled={resyncingQb}
                                                className="border-emerald-600 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 flex items-center gap-1.5 shadow-sm"
                                            >
                                                <RefreshCw className={`h-4 w-4 ${resyncingQb ? 'animate-spin' : ''}`} />
                                                {invoice.quickbooks_invoice_id ? 'Re-sync QB' : 'Sync to QB'}
                                            </Button>
                                        )}
                                        <Button variant="outline" size="sm" disabled={downloading} onClick={handleDownload} className="border-gray-300 text-gray-700 hover:bg-gray-700 hover:text-white hover:border-gray-700 flex items-center gap-2 shadow-sm">
                                            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download PDF
                                        </Button>
                                        {!isMatterportRenewalInvoice && (
                                            <Button variant="outline" size="sm" onClick={handlePrint} className="border-gray-300 text-gray-700 hover:bg-gray-700 hover:text-white hover:border-gray-700 shadow-sm">
                                                <Printer className="mr-2 h-4 w-4" /> Print
                                            </Button>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </DialogHeader>

                {/* Matterport Duration Extension Bar if this is a Matterport Renewal Invoice and Unpaid */}
                {invoice && !loading && isMatterportInvoice && !isPaid && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 my-2 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                            <div>
                                <span className="font-bold text-gray-900">Change Extension Duration / Days:</span>
                                <p className="text-[11px] text-gray-500">Select a new plan to update the invoice total before paying.</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 w-full md:w-auto">
                            <select
                                value={selectedPlanId}
                                onChange={(e) => setSelectedPlanId(e.target.value)}
                                className="h-8 text-xs border border-gray-300 rounded px-2 bg-white font-medium focus:ring-1 focus:ring-blue-500"
                            >
                                {renewalPlans.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.label} - ${p.price.toFixed(2)} CAD (+GST)
                                    </option>
                                ))}
                            </select>

                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleUpdateMatterportPlan('invoice')}
                                disabled={updatingPlan}
                                className="h-8 text-xs font-semibold px-2.5 border-blue-300 text-blue-700 hover:bg-blue-100 flex items-center gap-1"
                            >
                                {updatingPlan ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                                Update Invoice
                            </Button>
                        </div>
                    </div>
                )}

                {loading ? (
                    <div className="flex py-20 items-center justify-center">
                        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                    </div>
                ) : !invoice ? (
                    <div className="py-20 text-center text-gray-500">
                        No official invoice found for this order.
                    </div>
                ) : (
                    <InvoiceDocument
                        invoice={invoice}
                        editData={editData}
                        isEditing={isEditing}
                        updateItem={updateItem}
                        addItem={addItem}
                        removeItem={removeItem}
                        updateTaxRate={updateTaxRate}
                        updateTaxType={updateTaxType}
                        setEditData={setEditData}
                        roleSettings={roleSettings}
                    />
                )}

                <RefundModal 
                    isOpen={isRefundModalOpen}
                    onClose={() => setIsRefundModalOpen(false)}
                    invoice={invoice}
                    onSuccess={() => {
                        fetchInvoice()
                    }}
                />

                {isDeleteModalOpen && invoice && (
                    <DeleteInvoiceModal
                        isOpen={isDeleteModalOpen}
                        onClose={() => setIsDeleteModalOpen(false)}
                        invoice={invoice}
                        onSuccess={() => {
                            onClose();
                        }}
                    />
                )}

                <PendingCancellationFeeModal
                    open={Boolean(pendingFeeModal)}
                    onOpenChange={(open) => !open && setPendingFeeModal(null)}
                    pendingFees={pendingFeeModal?.pendingFees || []}
                    message={pendingFeeModal?.message}
                    fallbackAgentUuid={invoice?.agent?.uuid || invoice?.agent_uuid}
                    onViewInvoice={(fee) => {
                        setPendingFeeModal(null);
                        setViewFeeInvoiceUuid(fee.uuid);
                    }}
                />

                {viewFeeInvoiceUuid && (
                    <InvoiceModal
                        uuid={viewFeeInvoiceUuid}
                        isOpen={Boolean(viewFeeInvoiceUuid)}
                        onClose={() => setViewFeeInvoiceUuid(null)}
                    />
                )}

                <Dialog open={isTransferModalOpen} onOpenChange={(open) => !transferring && setIsTransferModalOpen(open)}>
                    <DialogContent className="max-w-md font-alexandria">
                        <DialogHeader>
                            <DialogTitle className="text-lg font-bold flex items-center gap-2">
                                <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
                                Transfer to Main Agent
                            </DialogTitle>
                        </DialogHeader>
                        <div className="space-y-3 text-sm text-gray-700">
                            <p>
                                This will transfer ownership of this co-agent&apos;s unpaid invoice (and any linked unpaid service invoices for this order) to the main agent.
                            </p>
                            <p className="text-xs text-gray-500">
                                Once paid, these invoices will sync to QuickBooks under the main agent&apos;s customer account.
                            </p>
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-700">
                                    Reason (optional)
                                </label>
                                <textarea
                                    value={transferReason}
                                    onChange={(e) => setTransferReason(e.target.value)}
                                    rows={3}
                                    placeholder="e.g., Co-agent did not pay; main agent taking over responsibility."
                                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={transferring}
                                onClick={() => setIsTransferModalOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                size="sm"
                                disabled={transferring}
                                onClick={handleTransferToPrimary}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                            >
                                {transferring && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Confirm Transfer
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            </DialogContent>
        </Dialog>
    )
}

export default InvoiceModal
import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { adminFetch } from '../../services/adminAuthService';
import { updatePaymentRecordStatus } from '../../services/storeService';
import type { Order, PaymentRecord } from '../../types';
import { formatCurrency, formatPaymentMethodLabel } from '../../utils/commerce';
import { safeParseJsonResponse } from '../../utils/safeFetchJson';

type FilterTab = 'All' | 'Pending' | 'Successful' | 'Failed' | 'Refunded';

function normalizeStatus(status: PaymentRecord['status']): Exclude<FilterTab, 'All'> {
  if (status === 'Verified') return 'Successful';
  return status;
}

function formatFirestoreDate(val: unknown): string {
  if (!val) return '—';
  try {
    if (typeof val === 'object' && val !== null && 'toDate' in val) {
      const d = (val as { toDate: () => Date }).toDate();
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof val === 'number' || typeof val === 'string') {
      return new Date(val).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  } catch {
    return '—';
  }
  return '—';
}

export function AdminPaymentsPanel({
  paymentRecords,
  orders,
}: {
  paymentRecords: PaymentRecord[];
  orders: Order[];
}) {
  const { showToast } = useStore();
  const [statusFilter, setStatusFilter] = useState<FilterTab>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<PaymentRecord | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  const ordersByNumber = useMemo(
    () => new Map(orders.map((o) => [o.orderNumber, o])),
    [orders]
  );

  const enrichedRecords = useMemo(() => {
    return paymentRecords.map((rec) => {
      const matchedOrder = ordersByNumber.get(rec.orderNumber);
      return {
        ...rec,
        normalizedStatus: normalizeStatus(rec.status),
        displayCustomerName: rec.customerName || matchedOrder?.customerName || 'Customer',
        displayCustomerEmail: rec.customerEmail || matchedOrder?.email || '—',
        displayMethod: rec.paymentMethod || matchedOrder?.paymentMethod || 'ONLINE_GATEWAY',
      };
    });
  }, [paymentRecords, ordersByNumber]);

  const summary = useMemo(() => {
    const successful = enrichedRecords.filter((r) => r.normalizedStatus === 'Successful');
    const pending = enrichedRecords.filter((r) => r.normalizedStatus === 'Pending');
    const failed = enrichedRecords.filter((r) => r.normalizedStatus === 'Failed');
    const refunded = enrichedRecords.filter((r) => r.normalizedStatus === 'Refunded');
    const collectedInr = successful.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return {
      collectedInr,
      successfulCount: successful.length,
      pendingCount: pending.length,
      failedCount: failed.length,
      refundedCount: refunded.length,
    };
  }, [enrichedRecords]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRecords
      .filter((rec) => {
        if (statusFilter !== 'All' && rec.normalizedStatus !== statusFilter) return false;
        if (q) {
          const hay = [
            rec.paymentId || '',
            rec.qrCodeId || '',
            rec.gatewayOrderId || '',
            rec.orderNumber || '',
            rec.displayCustomerName,
            rec.displayCustomerEmail,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));
  }, [enrichedRecords, statusFilter, searchQuery]);

  const handleVerifyReceipt = async (rec: PaymentRecord) => {
    if (!rec.paymentId || !rec.receiptSignature || !rec.gatewayOrderId) {
      setVerifyFeedback('Unverified transaction: missing cryptographic Razorpay receipt.');
      return;
    }
    try {
      const res = await adminFetch('/api/payments/verify-receipt', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: rec.idempotencyKey,
          orderNumber: rec.orderNumber,
          gatewayOrderId: rec.gatewayOrderId,
          paymentId: rec.paymentId,
          amountInr: rec.amount,
          receiptSignature: rec.receiptSignature,
        }),
      });
      const parsed = await safeParseJsonResponse<{ valid?: boolean; error?: string }>(res);
      const data = parsed.data || {};
      if (!parsed.ok) {
        setVerifyFeedback(
          data.error || parsed.error || `Server rejected verification (${res.status}).`
        );
        return;
      }
      setVerifyFeedback(
        data.valid
          ? 'Cryptographic receipt signature verified against server HMAC.'
          : 'Receipt signature check failed or server signing key rotated.'
      );
    } catch {
      setVerifyFeedback('Unable to contact verification endpoint.');
    }
  };

  const handleIssueRefund = async (rec: PaymentRecord) => {
    if (!rec.paymentId || !rec.receiptSignature || !rec.gatewayOrderId) {
      showToast('Only cryptographically verified transactions can be refunded.', 'error');
      return;
    }
    setRefundSubmitting(true);
    try {
      const res = await adminFetch('/api/payments/refund', {
        method: 'POST',
        body: JSON.stringify({
          paymentId: rec.paymentId,
          idempotencyKey: rec.idempotencyKey,
          orderNumber: rec.orderNumber,
          gatewayOrderId: rec.gatewayOrderId,
          amountInr: rec.amount,
          receiptSignature: rec.receiptSignature,
          reason: refundReason.trim() || undefined,
        }),
      });
      const parsed = await safeParseJsonResponse<{
        refunded?: boolean;
        refundId?: string;
        error?: string;
      }>(res);
      const data = parsed.data || {};
      if (!parsed.ok || !data.refunded || !data.refundId) {
        showToast(
          data.error || parsed.error || 'Razorpay refund request was rejected.',
          'error'
        );
        return;
      }

      await updatePaymentRecordStatus(rec.idempotencyKey, {
        status: 'Refunded',
        refundId: data.refundId,
        markRefundTimestamp: true,
        failureReason: refundReason.trim() || 'Refunded via SHOE BOX Admin',
      });

      setSelectedRecord((prev) =>
        prev
          ? {
              ...prev,
              status: 'Refunded',
              refundId: data.refundId,
            }
          : null
      );
      setRefundReason('');
      showToast(`Refund ${data.refundId} processed via Razorpay.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refund failed.', 'error');
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Transaction ID',
      'Order ID',
      'Customer',
      'Customer Email',
      'Amount (INR)',
      'Payment Method',
      'Status',
      'Date',
    ];
    const rows = filtered.map((r) => [
      r.paymentId || r.qrCodeId || r.gatewayOrderId,
      r.orderNumber,
      `"${r.displayCustomerName.replace(/"/g, '""')}"`,
      r.displayCustomerEmail,
      String(r.amount),
      formatPaymentMethodLabel(r.displayMethod),
      r.normalizedStatus,
      `"${formatFirestoreDate(r.paidAt || r.createdAt)}"`,
    ]);
    const csv = [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shoe-box-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1530]">
            Payment Management ({paymentRecords.length})
          </h2>
          <p className="text-xs text-zinc-500">
            Track Dynamic UPI QR &amp; Razorpay transactions. Manual marking of unverified payments as paid is permanently disabled.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] disabled:opacity-50 text-xs font-semibold rounded-lg self-start"
        >
          <Download className="w-4 h-4" />
          <span>Export Transactions CSV</span>
        </button>
      </div>

      {/* Zero-Trust Payment Notice */}
      <div className="border border-[#1D4ED8]/20 bg-[#1D4ED8]/5 rounded-xl p-4 flex items-start gap-3 text-xs text-[#0B1530]">
        <Lock className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Strict Gateway Verification Active:</strong> Transactions only become{' '}
          <strong>Successful</strong> after Razorpay signature, webhook, and server-side API amount matching succeed. Administrators cannot manually approve or mark Pending/Failed transactions as paid.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-[#DCE7F5] rounded-xl p-4 bg-white">
          <p className="text-xs text-zinc-500">Verified Revenue</p>
          <p className="font-display text-xl font-bold tabular-nums text-emerald-700 mt-1">
            {formatCurrency(summary.collectedInr)}
          </p>
        </div>
        <div className="border border-[#DCE7F5] rounded-xl p-4 bg-white">
          <p className="text-xs text-zinc-500">Successful Payments</p>
          <p className="font-display text-xl font-bold tabular-nums text-[#0B1530] mt-1">
            {summary.successfulCount}
          </p>
        </div>
        <div className="border border-[#DCE7F5] rounded-xl p-4 bg-white">
          <p className="text-xs text-zinc-500">Pending Attempts</p>
          <p className="font-display text-xl font-bold tabular-nums text-amber-700 mt-1">
            {summary.pendingCount}
          </p>
        </div>
        <div className="border border-[#DCE7F5] rounded-xl p-4 bg-white">
          <p className="text-xs text-zinc-500">Failed / Refunded</p>
          <p className="font-display text-xl font-bold tabular-nums text-[#1D4ED8] mt-1">
            {summary.failedCount} / {summary.refundedCount}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['All', 'Pending', 'Successful', 'Failed', 'Refunded'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                statusFilter === tab
                  ? 'bg-[#0B1530] text-white border-[#0B1530]'
                  : 'bg-white text-zinc-700 border-[#DCE7F5]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Transaction ID, Order ID, Customer..."
            className="w-full pl-9 pr-3 py-2 border border-[#DCE7F5] rounded-lg text-sm bg-white"
          />
        </div>
      </div>

      {/* Transactions Table */}
      {filtered.length === 0 ? (
        <div className="border border-[#DCE7F5] rounded-2xl p-10 text-center bg-[#F4F8FF] text-sm text-zinc-600">
          No payment transactions match the selected filter.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#DCE7F5] rounded-2xl bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F8FF] border-b border-[#DCE7F5] text-zinc-600 font-semibold">
              <tr>
                <th className="py-3 px-4">Transaction ID</th>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Payment Date</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE7F5]">
              {filtered.map((rec) => {
                const txId = rec.paymentId || rec.qrCodeId || rec.gatewayOrderId;
                const badgeClass =
                  rec.normalizedStatus === 'Successful'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : rec.normalizedStatus === 'Pending'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : rec.normalizedStatus === 'Refunded'
                        ? 'bg-zinc-100 text-zinc-800 border-zinc-300'
                        : 'bg-red-50 text-[#1D4ED8] border-red-200';
                return (
                  <tr key={rec.id} className="hover:bg-[#F4F8FF]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#0B1530]">
                      {txId}
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-700">#{rec.orderNumber}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0B1530]">{rec.displayCustomerName}</p>
                      <p className="text-zinc-500">{rec.displayCustomerEmail}</p>
                    </td>
                    <td className="py-3 px-4 font-bold tabular-nums text-[#0B1530]">
                      {formatCurrency(rec.amount)}
                    </td>
                    <td className="py-3 px-4 text-zinc-700">
                      {formatPaymentMethodLabel(rec.displayMethod)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 border rounded font-semibold ${badgeClass}`}
                      >
                        {rec.normalizedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-zinc-600 tabular-nums">
                      {formatFirestoreDate(rec.paidAt || rec.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRecord(rec);
                          setVerifyFeedback(null);
                          setRefundReason('');
                        }}
                        className="px-3 py-1.5 bg-[#0B1530] hover:bg-[#1D4ED8] text-white font-semibold rounded-lg transition-colors"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Transaction Inspection & Verified Refund Modal */}
      {selectedRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Transaction details for ${selectedRecord.orderNumber}`}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#DCE7F5]">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                  Payment Transaction Record
                </p>
                <h3 className="font-display text-xl font-bold text-[#0B1530] mt-0.5">
                  Order #{selectedRecord.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close transaction modal"
                className="p-1.5 text-zinc-500 hover:text-[#0B1530]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs bg-[#F4F8FF] border border-[#DCE7F5] rounded-xl p-4">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Status</span>
                <strong className="text-[#0B1530]">
                  {normalizeStatus(selectedRecord.status)}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Amount</span>
                <strong className="tabular-nums text-[#0B1530]">
                  {formatCurrency(selectedRecord.amount)}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Payment Method</span>
                <span className="font-semibold text-[#0B1530]">
                  {formatPaymentMethodLabel(selectedRecord.paymentMethod)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Gateway Order ID</span>
                <span className="font-mono text-[#0B1530]">{selectedRecord.gatewayOrderId}</span>
              </div>
              {selectedRecord.qrCodeId && (
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500">UPI QR ID</span>
                  <span className="font-mono text-[#0B1530]">{selectedRecord.qrCodeId}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Payment ID</span>
                <span className="font-mono text-[#0B1530]">
                  {selectedRecord.paymentId || 'Not paid'}
                </span>
              </div>
              {selectedRecord.refundId && (
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500">Refund ID</span>
                  <span className="font-mono text-emerald-700">{selectedRecord.refundId}</span>
                </div>
              )}
              {selectedRecord.failureReason && (
                <div className="pt-2 border-t border-[#DCE7F5]">
                  <span className="text-zinc-500 block">Note / Reason</span>
                  <span className="text-[#1D4ED8]">{selectedRecord.failureReason}</span>
                </div>
              )}
            </div>

            {selectedRecord.receiptSignature && selectedRecord.paymentId ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleVerifyReceipt(selectedRecord)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verify Cryptographic Gateway Signature</span>
                </button>
                {verifyFeedback && (
                  <p className="text-xs text-zinc-700 bg-[#F4F8FF] border border-[#DCE7F5] rounded-lg px-3 py-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{verifyFeedback}</span>
                  </p>
                )}

                {normalizeStatus(selectedRecord.status) === 'Successful' && (
                  <div className="pt-3 border-t border-[#DCE7F5] space-y-2.5">
                    <p className="text-xs font-bold text-[#0B1530]">
                      Issue Verified Razorpay Refund
                    </p>
                    <input
                      type="text"
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="Refund reason (e.g. Customer size exchange / cancellation)"
                      className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      disabled={refundSubmitting}
                      onClick={() => void handleIssueRefund(selectedRecord)}
                      className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {refundSubmitting
                          ? 'Processing Razorpay Refund...'
                          : `Refund ${formatCurrency(selectedRecord.amount)} via Razorpay`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                This transaction has not passed cryptographic gateway verification and cannot be marked Successful or Paid manually.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

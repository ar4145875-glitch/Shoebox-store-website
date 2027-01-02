import { useMemo, useState } from 'react';
import { MessageCircle, Printer, Search, ShieldCheck, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminFetch,
  validateOrderTransitionOnServer,
} from '../../services/adminAuthService';
import { adminUpdateOrderStatus } from '../../services/storeService';
import type { Order, OrderStatus, PaymentStatus } from '../../types';
import {
  formatCurrency,
  formatPaymentMethodLabel,
  normalizeWhatsAppPhone,
  ORDER_STATUS_FLOW,
} from '../../utils/commerce';
import { safeParseJsonResponse } from '../../utils/safeFetchJson';

export function AdminOrdersPanel({ orders }: { orders: Order[] }) {
  const { settings, showToast } = useStore();
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [trackingNote, setTrackingNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [receiptVerifyState, setReceiptVerifyState] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (statusFilter !== 'All' && o.status !== statusFilter) return false;
        if (q) {
          return (
            o.orderNumber.toLowerCase().includes(q) ||
            o.customerName.toLowerCase().includes(q) ||
            o.mobile.includes(q) ||
            o.email.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));
  }, [orders, statusFilter, searchQuery]);

  const openOrder = (order: Order) => {
    setSelectedOrder(order);
    setTrackingNote(order.trackingNote || '');
    setReceiptVerifyState(null);
  };

  const handleVerifyReceipt = async (order: Order) => {
    if (!order.paymentReceiptSignature || !order.paymentId || !order.gatewayOrderId) {
      setReceiptVerifyState('No cryptographic gateway receipt recorded on this order.');
      return;
    }
    try {
      const res = await adminFetch('/api/payments/verify-receipt', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: order.idempotencyKey || '',
          orderNumber: order.orderNumber,
          gatewayOrderId: order.gatewayOrderId,
          paymentId: order.paymentId,
          amountInr: order.totalAmount,
          receiptSignature: order.paymentReceiptSignature,
        }),
      });
      const parsed = await safeParseJsonResponse<{ valid?: boolean; error?: string }>(res);
      const data = parsed.data || {};
      if (!parsed.ok) {
        setReceiptVerifyState(
          data.error || parsed.error || `Server rejected verification (${res.status}).`
        );
        return;
      }
      setReceiptVerifyState(
        data.valid
          ? 'Receipt signature verified by server HMAC.'
          : 'Server could not validate signature (secret may have rotated after restart).'
      );
    } catch {
      setReceiptVerifyState('Unable to reach server receipt verification endpoint.');
    }
  };

  const handleStatusChange = async (
    order: Order,
    nextStatus: OrderStatus,
    paymentStatus?: PaymentStatus
  ) => {
    setUpdating(true);
    try {
      await validateOrderTransitionOnServer({
        paymentStatus: paymentStatus || order.paymentStatus,
        hasGatewayProof: Boolean(
          order.paymentId && order.paymentReceiptSignature && order.gatewayOrderId
        ),
      });
      await adminUpdateOrderStatus(order.id, nextStatus, {
        paymentStatus: paymentStatus || order.paymentStatus,
        trackingNote,
      });
      setSelectedOrder((prev) =>
        prev
          ? {
              ...prev,
              status: nextStatus,
              paymentStatus: paymentStatus || prev.paymentStatus,
              trackingNote,
            }
          : null
      );
      showToast(`Order #${order.orderNumber} updated to ${nextStatus}.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to update order status.',
        'error'
      );
    } finally {
      setUpdating(false);
    }
  };

  const handlePrintInvoice = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1530]">
            Order Management ({orders.length})
          </h2>
          <p className="text-xs text-zinc-500">
            Confirming an online-paid order deducts product size stock; cancelling restores stock.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Order #, customer, mobile..."
            className="w-full pl-9 pr-3 py-2 border border-[#DCE7F5] rounded-lg text-sm bg-white"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 no-print">
        {(['All', ...ORDER_STATUS_FLOW] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              statusFilter === st
                ? 'bg-[#0B1530] text-white border-[#0B1530]'
                : 'bg-white text-zinc-700 border-[#DCE7F5]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="border border-[#DCE7F5] rounded-2xl p-10 text-center bg-[#F4F8FF] text-sm text-zinc-600 no-print">
          No orders match the current filter.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#DCE7F5] rounded-2xl bg-white no-print">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F8FF] border-b border-[#DCE7F5] text-zinc-600 font-semibold">
              <tr>
                <th className="py-3 px-4">Order #</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Online Payment</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE7F5]">
              {filteredOrders.map((o) => (
                <tr key={o.id} className="hover:bg-[#F4F8FF]">
                  <td className="py-3 px-4 font-mono font-semibold text-[#0B1530]">
                    {o.orderNumber}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#0B1530]">{o.customerName}</p>
                    <p className="text-zinc-500 tabular-nums">{o.mobile}</p>
                  </td>
                  <td className="py-3 px-4 text-zinc-700">
                    {o.items.reduce((s, i) => s + i.quantity, 0)} pair(s)
                  </td>
                  <td className="py-3 px-4 text-zinc-700">
                    {formatPaymentMethodLabel(o.paymentMethod)} ·{' '}
                    <span
                      className={
                        o.paymentStatus === 'Paid'
                          ? 'text-emerald-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {o.paymentStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-semibold tabular-nums text-[#0B1530]">
                    {formatCurrency(o.totalAmount)}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[#1D4ED8]">
                    {o.paymentMethod === 'WHATSAPP_ORDER' && o.status === 'Pending' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                        <MessageCircle className="w-3 h-3" />
                        <span>Pending WhatsApp</span>
                      </span>
                    ) : (
                      o.status
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openOrder(o)}
                      className="px-3 py-1.5 bg-[#0B1530] hover:bg-[#1D4ED8] text-white font-semibold rounded-lg transition-colors"
                    >
                      Manage / Invoice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Details & Printable Invoice Modal */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${selectedOrder.orderNumber} details`}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 sm:p-8 space-y-6 my-8 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DCE7F5]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#1D4ED8]">
                  {settings.storeName} · Tax / Retail Invoice
                </p>
                <h3 className="font-display text-2xl font-bold text-[#0B1530] mt-0.5">
                  Order #{selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Support: {settings.phone} · {settings.email}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handlePrintInvoice}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-xs font-semibold hover:bg-[#F4F8FF]"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label="Close order details"
                  className="p-2 text-zinc-500 hover:text-[#0B1530]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
              <div>
                <p className="text-xs font-semibold text-zinc-500 uppercase">Customer</p>
                <p className="font-semibold text-[#0B1530] mt-1">{selectedOrder.customerName}</p>
                <p className="text-zinc-700">{selectedOrder.deliveryAddress}</p>
                <p className="text-zinc-700">
                  {[selectedOrder.city, selectedOrder.district, selectedOrder.state]
                    .filter(Boolean)
                    .join(', ')}{' '}
                  · PIN {selectedOrder.pinCode}
                </p>
                <p className="text-zinc-600 tabular-nums mt-1">
                  {selectedOrder.mobile} · {selectedOrder.email}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-zinc-500 uppercase">Order Summary</p>
                <p className="mt-1">
                  Status: <strong className="text-[#1D4ED8]">{selectedOrder.status}</strong>
                </p>
                <p>
                  Payment:{' '}
                  <strong>{formatPaymentMethodLabel(selectedOrder.paymentMethod)}</strong> (
                  {selectedOrder.paymentStatus})
                </p>
                {selectedOrder.paymentMethod === 'WHATSAPP_ORDER' &&
                  selectedOrder.status === 'Pending' && (
                    <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 font-medium">
                      Pending WhatsApp Confirmation — verify availability and confirm with customer before dispatching.
                    </p>
                  )}
                {selectedOrder.orderNotes && (
                  <p className="text-xs text-zinc-700 bg-[#F4F8FF] border border-[#DCE7F5] rounded px-2.5 py-1.5">
                    <strong>Customer Notes:</strong> {selectedOrder.orderNotes}
                  </p>
                )}
                {!(selectedOrder.paymentId && selectedOrder.paymentReceiptSignature) && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                    Unverified payment record — cannot be manually marked Paid.
                  </p>
                )}
                <a
                  href={`https://wa.me/${normalizeWhatsAppPhone(selectedOrder.mobile)}?text=${encodeURIComponent(
                    `Hello ${selectedOrder.customerName}, regarding your ${settings.storeName} order #${selectedOrder.orderNumber}:`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline no-print"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chat Customer on WhatsApp</span>
                </a>
                {selectedOrder.paymentId && (
                  <p className="text-xs font-mono text-zinc-500">
                    Payment ID: {selectedOrder.paymentId}
                  </p>
                )}
                <p>
                  Stock Deducted: <strong>{selectedOrder.stockDeducted ? 'Yes' : 'Not yet'}</strong>
                </p>
                {selectedOrder.paymentReceiptSignature && (
                  <button
                    type="button"
                    onClick={() => handleVerifyReceipt(selectedOrder)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline no-print"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verify Gateway Receipt</span>
                  </button>
                )}
                {receiptVerifyState && (
                  <p className="text-xs text-zinc-700 bg-[#F4F8FF] px-2.5 py-1.5 rounded border border-[#DCE7F5]">
                    {receiptVerifyState}
                  </p>
                )}
              </div>
            </div>

            <table className="w-full text-left text-xs border border-[#DCE7F5] rounded-lg overflow-hidden">
              <thead className="bg-[#F4F8FF] border-b border-[#DCE7F5]">
                <tr>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Size / Colour</th>
                  <th className="py-2.5 px-3">Qty</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE7F5]">
                {selectedOrder.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-medium text-[#0B1530]">
                      {item.name} ({item.sku})
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600">
                      UK {item.size} · {item.color}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                      {formatCurrency(item.sellingPrice * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end text-sm">
              <div className="w-64 space-y-1">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(selectedOrder.subtotal)}</span>
                </div>
                {selectedOrder.discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      -{formatCurrency(selectedOrder.discountTotal)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-600">
                  <span>Delivery</span>
                  <span className="tabular-nums">
                    {formatCurrency(selectedOrder.deliveryCharge)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[#0B1530] pt-1 border-t border-[#DCE7F5]">
                  <span>Total</span>
                  <span className="tabular-nums">
                    {formatCurrency(selectedOrder.totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Admin Actions (hidden when printing invoice) */}
            <div className="pt-4 border-t border-[#DCE7F5] space-y-4 no-print">
              <div>
                <label
                  htmlFor="ord-track"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Tracking / Dispatch Note (Visible to Customer)
                </label>
                <input
                  id="ord-track"
                  type="text"
                  value={trackingNote}
                  onChange={(e) => setTrackingNote(e.target.value)}
                  placeholder="e.g. Dispatched via BlueDart AWB #12345"
                  className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {selectedOrder.status === 'Pending' && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleStatusChange(selectedOrder, 'Confirmed')}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg"
                  >
                    Confirm Order
                  </button>
                )}
                {['Confirmed', 'Pending'].includes(selectedOrder.status) && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleStatusChange(selectedOrder, 'Processing')}
                    className="px-4 py-2 bg-[#0B1530] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg"
                  >
                    Mark Processing
                  </button>
                )}
                {selectedOrder.status !== 'Shipped' &&
                  selectedOrder.status !== 'Delivered' &&
                  selectedOrder.status !== 'Cancelled' && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleStatusChange(selectedOrder, 'Shipped')}
                      className="px-4 py-2 bg-[#0B1530] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg"
                    >
                      Mark Shipped
                    </button>
                  )}
                {selectedOrder.status !== 'Delivered' &&
                  selectedOrder.status !== 'Cancelled' && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleStatusChange(selectedOrder, 'Delivered')}
                      className="px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg"
                    >
                      Mark Delivered
                    </button>
                  )}
                {selectedOrder.status !== 'Cancelled' &&
                  selectedOrder.status !== 'Delivered' && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleStatusChange(selectedOrder, 'Cancelled')}
                      className="px-4 py-2 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg"
                    >
                      Reject / Cancel Order
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

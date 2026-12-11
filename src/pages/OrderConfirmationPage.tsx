import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Lock, Package } from 'lucide-react';
import { getOrderById } from '../services/storeService';
import type { Order } from '../types';
import { formatCurrency, formatPaymentMethodLabel } from '../utils/commerce';

export function OrderConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    getOrderById(id)
      .then(setOrder)
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-zinc-500">
        Loading order details...
      </main>
    );
  }

  if (!order) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#151515]">
          Order summary unavailable
        </h1>
        <Link
          to="/account"
          className="inline-block px-5 py-2.5 bg-[#B5122A] hover:bg-[#790F24] text-white text-sm font-semibold rounded-lg"
        >
          View My Orders
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border border-[#E8E8E8] rounded-2xl p-8 bg-[#F7F7F7] text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#B5122A]">
          Order Received
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#151515]">
          Order #{order.orderNumber} — {order.status}
        </h1>
        <p className="text-sm text-zinc-600 max-w-md mx-auto">
          Thank you, {order.customerName}. Our store team will review and confirm your order for India-wide dispatch shortly.
        </p>
      </div>

      <div className="border border-[#E8E8E8] rounded-2xl p-6 sm:p-8 bg-white space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm pb-6 border-b border-[#E8E8E8]">
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase">Delivery To (India)</p>
            <p className="font-semibold text-[#151515] mt-1">{order.customerName}</p>
            <p className="text-zinc-600">{order.deliveryAddress}</p>
            <p className="text-zinc-600">
              {[order.city, order.district, order.state].filter(Boolean).join(', ')} · PIN {order.pinCode}
            </p>
            <p className="text-zinc-600 tabular-nums mt-1">{order.mobile}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-zinc-500 uppercase">Payment &amp; Status</p>
            <p className="font-semibold text-[#151515] mt-1 inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#B5122A]" />
              <span>{formatPaymentMethodLabel(order.paymentMethod)}</span>
            </p>
            <p className="text-zinc-600">Order Status: {order.status}</p>
            <p className="text-zinc-600">
              Gateway Status:{' '}
              {order.paymentReceiptSignature
                ? 'Gateway Signature Verified'
                : order.paymentStatus}
            </p>
            {order.paymentId && (
              <p className="text-xs font-mono text-zinc-500">
                Transaction Ref: {order.paymentId}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#151515] flex items-center gap-2">
            <Package className="w-4 h-4 text-[#B5122A]" />
            <span>Items Ordered</span>
          </h2>
          <div className="divide-y divide-[#E8E8E8]">
            {order.items.map((item, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold text-[#151515]">{item.name}</p>
                  <p className="text-xs text-zinc-500">
                    {item.brand} · Size {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-[#151515]">
                  {formatCurrency(item.sellingPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-[#E8E8E8] space-y-1.5 text-sm">
          <div className="flex justify-between text-zinc-600">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatCurrency(order.subtotal)}</span>
          </div>
          {order.discountTotal > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span className="tabular-nums">-{formatCurrency(order.discountTotal)}</span>
            </div>
          )}
          <div className="flex justify-between text-zinc-600">
            <span>Delivery Charge</span>
            <span className="tabular-nums">
              {order.deliveryCharge === 0 ? 'Free' : formatCurrency(order.deliveryCharge)}
            </span>
          </div>
          <div className="flex justify-between font-bold text-base text-[#151515] pt-2 border-t border-[#E8E8E8]">
            <span>Total Amount</span>
            <span className="tabular-nums">{formatCurrency(order.totalAmount)}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/account"
            className="px-5 py-2.5 bg-[#151515] text-white text-xs font-semibold rounded-lg hover:bg-zinc-800 transition-colors"
          >
            Track in My Account
          </Link>
          <Link
            to="/shop"
            className="px-5 py-2.5 border border-[#E8E8E8] text-[#151515] text-xs font-semibold rounded-lg hover:bg-[#F7F7F7] transition-colors"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}

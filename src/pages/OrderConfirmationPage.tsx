import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Lock, MessageCircle, Package } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getOrderById } from '../services/storeService';
import type { Order } from '../types';
import {
  buildWhatsAppCheckoutOrderUrl,
  formatCurrency,
  formatPaymentMethodLabel,
} from '../utils/commerce';

export function OrderConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const { settings } = useStore();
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
        <h1 className="font-display text-2xl font-bold text-[#0B1530]">
          Order summary unavailable
        </h1>
        <Link
          to="/account"
          className="inline-block px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg"
        >
          View My Orders
        </Link>
      </main>
    );
  }

  const isWhatsAppOrder = order.paymentMethod === 'WHATSAPP_ORDER';
  const whatsappUrl = isWhatsAppOrder
    ? buildWhatsAppCheckoutOrderUrl({
        whatsappNumber: settings.whatsappNumber || settings.phone,
        storeName: settings.storeName,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.mobile,
        deliveryAddress: [
          order.deliveryAddress,
          order.city,
          order.district,
          order.state,
          `PIN ${order.pinCode}`,
        ]
          .filter(Boolean)
          .join(', '),
        items: order.items.map((item) => ({
          name: item.name,
          sku: item.sku,
          size: `UK ${item.size}`,
          color: item.color,
          quantity: item.quantity,
          unitPrice: item.sellingPrice,
        })),
        subtotal: order.subtotal,
        discountTotal: order.discountTotal,
        deliveryCharge: order.deliveryCharge,
        totalAmount: order.totalAmount,
        orderNotes: order.orderNotes,
      })
    : null;

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border border-[#DCE7F5] rounded-2xl p-8 bg-[#F4F8FF] text-center space-y-3">
        <div
          className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
            isWhatsAppOrder
              ? 'bg-amber-100 text-amber-800'
              : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          {isWhatsAppOrder ? (
            <MessageCircle className="w-6 h-6" />
          ) : (
            <CheckCircle2 className="w-6 h-6" />
          )}
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
          {isWhatsAppOrder ? 'Pending WhatsApp Confirmation' : 'Order Received'}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1530]">
          Order #{order.orderNumber} — {order.status}
        </h1>
        <p className="text-sm text-zinc-600 max-w-md mx-auto">
          {isWhatsAppOrder
            ? `Thank you, ${order.customerName}. Please send your order message on WhatsApp so our store team can confirm availability and dispatch.`
            : `Thank you, ${order.customerName}. Our store team will review and confirm your order for India-wide dispatch shortly.`}
        </p>
        {whatsappUrl && (
          <div className="pt-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold rounded-lg transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send Order on WhatsApp</span>
            </a>
          </div>
        )}
      </div>

      <div className="border border-[#DCE7F5] rounded-2xl p-6 sm:p-8 bg-white space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm pb-6 border-b border-[#DCE7F5]">
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase">Delivery To (India)</p>
            <p className="font-semibold text-[#0B1530] mt-1">{order.customerName}</p>
            <p className="text-zinc-600">{order.deliveryAddress}</p>
            <p className="text-zinc-600">
              {[order.city, order.district, order.state].filter(Boolean).join(', ')} · PIN {order.pinCode}
            </p>
            <p className="text-zinc-600 tabular-nums mt-1">{order.mobile}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-zinc-500 uppercase">Payment &amp; Status</p>
            <p className="font-semibold text-[#0B1530] mt-1 inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#1D4ED8]" />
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
            {order.orderNotes && (
              <p className="text-xs text-zinc-600 pt-1">
                Order Notes: <span className="font-medium text-[#0B1530]">{order.orderNotes}</span>
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#0B1530] flex items-center gap-2">
            <Package className="w-4 h-4 text-[#1D4ED8]" />
            <span>Items Ordered</span>
          </h2>
          <div className="divide-y divide-[#DCE7F5]">
            {order.items.map((item, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold text-[#0B1530]">{item.name}</p>
                  <p className="text-xs text-zinc-500">
                    {item.brand} · Size {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-[#0B1530]">
                  {formatCurrency(item.sellingPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-[#DCE7F5] space-y-1.5 text-sm">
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
          <div className="flex justify-between font-bold text-base text-[#0B1530] pt-2 border-t border-[#DCE7F5]">
            <span>Total Amount</span>
            <span className="tabular-nums">{formatCurrency(order.totalAmount)}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/account"
            className="px-5 py-2.5 bg-[#0B1530] text-white text-xs font-semibold rounded-lg hover:bg-zinc-800 transition-colors"
          >
            Track in My Account
          </Link>
          <Link
            to="/shop"
            className="px-5 py-2.5 border border-[#DCE7F5] text-[#0B1530] text-xs font-semibold rounded-lg hover:bg-[#F4F8FF] transition-colors"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}

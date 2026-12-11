import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  History,
  Plus,
  Search,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  validateInventoryAdjustmentOnServer,
  verifyCustomerAuditGuardOnServer,
} from '../../services/adminAuthService';
import {
  deleteCoupon,
  markInquiryStatus,
  saveCoupon,
  saveProduct,
  subscribeInventoryLogs,
} from '../../services/storeService';
import type {
  ContactInquiry,
  Coupon,
  InventoryLogEntry,
  Order,
  Product,
  UserProfile,
} from '../../types';
import { formatCurrency } from '../../utils/commerce';

export function AdminInventoryPanel({ products }: { products: Product[] }) {
  const { showToast } = useStore();
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [draftSizeStock, setDraftSizeStock] = useState<Record<string, number>>({});
  const [logs, setLogs] = useState<InventoryLogEntry[]>([]);

  useEffect(() => {
    const unsub = subscribeInventoryLogs(setLogs);
    return () => unsub();
  }, []);

  const lowStockCount = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= 5).length;
  const outOfStockCount = products.filter((p) => p.stockQuantity <= 0).length;

  const startEditStock = (product: Product) => {
    setEditingStockId(product.id);
    setDraftSizeStock({ ...(product.sizeStock || {}) });
  };

  const handleSaveStock = async (product: Product) => {
    const nextTotal = Object.values(draftSizeStock).reduce(
      (s, v) => s + Math.max(0, Number(v) || 0),
      0
    );
    try {
      await validateInventoryAdjustmentOnServer(nextTotal);
      await saveProduct(
        product.id,
        {
          ...product,
          sizeStock: draftSizeStock,
          stockQuantity: nextTotal,
        },
        {
          previousTotal: product.stockQuantity,
          actionNote: 'Manual stock adjustment in Inventory panel',
        }
      );
      setEditingStockId(null);
      showToast(`Updated stock for ${product.name}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update stock.', 'error');
    }
  };

  const handleDownloadCsv = () => {
    const header = ['SKU', 'Product Name', 'Brand', 'Category', 'Total Stock', 'Status', 'Size Breakdown'];
    const rows = products.map((p) => [
      p.sku,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.brand.replace(/"/g, '""')}"`,
      `"${p.categoryName.replace(/"/g, '""')}"`,
      String(p.stockQuantity),
      p.stockQuantity <= 0 ? 'Out of Stock' : p.stockQuantity <= 5 ? 'Low Stock' : 'In Stock',
      `"${Object.entries(p.sizeStock || {})
        .map(([k, v]) => `UK ${k}:${v}`)
        .join('; ')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shoe-box-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#151515]">
            Inventory Tracking &amp; Audit History
          </h2>
          <p className="text-xs text-zinc-500">
            Low-stock alert threshold: 5 units or fewer. Stock updates automatically on order confirmations and cancellations.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          disabled={products.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#E8E8E8] bg-white hover:bg-[#F7F7F7] disabled:opacity-50 text-xs font-semibold rounded-lg self-start"
        >
          <Download className="w-4 h-4" />
          <span>Download Inventory CSV</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-[#E8E8E8] rounded-xl p-4 bg-white">
          <p className="text-xs text-zinc-500">Total Units in Stock</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#151515] mt-1">
            {products.reduce((s, p) => s + p.stockQuantity, 0)}
          </p>
        </div>
        <div className="border border-amber-200 rounded-xl p-4 bg-amber-50/50">
          <p className="text-xs text-amber-800 flex items-center gap-1.5 font-medium">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Low-Stock Products</span>
          </p>
          <p className="font-display text-2xl font-bold tabular-nums text-amber-900 mt-1">
            {lowStockCount}
          </p>
        </div>
        <div className="border border-red-200 rounded-xl p-4 bg-red-50/50">
          <p className="text-xs text-red-800 font-medium">Out-of-Stock Products</p>
          <p className="font-display text-2xl font-bold tabular-nums text-red-900 mt-1">
            {outOfStockCount}
          </p>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="border border-[#E8E8E8] rounded-2xl p-10 text-center bg-[#F7F7F7] text-sm text-zinc-600">
          No products to track yet.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#E8E8E8] rounded-2xl bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F7F7] border-b border-[#E8E8E8] text-zinc-600 font-semibold">
              <tr>
                <th className="py-3 px-4">Product / SKU</th>
                <th className="py-3 px-4">Size Breakdown</th>
                <th className="py-3 px-4">Total Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E8E8]">
              {products.map((p) => {
                const isEditing = editingStockId === p.id;
                return (
                  <tr key={p.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#151515]">{p.name}</p>
                      <p className="text-zinc-500 font-mono">{p.sku}</p>
                    </td>
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(draftSizeStock).map(([sz, qty]) => (
                            <label key={sz} className="inline-flex items-center gap-1 bg-zinc-50 border border-zinc-300 rounded px-2 py-1">
                              <span>UK {sz}:</span>
                              <input
                                type="number"
                                min={0}
                                value={qty}
                                onChange={(e) =>
                                  setDraftSizeStock((prev) => ({
                                    ...prev,
                                    [sz]: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                                className="w-12 border border-zinc-300 rounded px-1 py-0.5 tabular-nums bg-white"
                              />
                            </label>
                          ))}
                        </div>
                      ) : (
                        <span className="text-zinc-600">
                          {Object.entries(p.sizeStock || {})
                            .map(([sz, qty]) => `UK ${sz}: ${qty}`)
                            .join(' · ')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-bold tabular-nums">{p.stockQuantity}</td>
                    <td className="py-3 px-4 font-semibold">
                      {p.stockQuantity <= 0 ? (
                        <span className="text-red-600">Out of Stock</span>
                      ) : p.stockQuantity <= 5 ? (
                        <span className="text-amber-700">Low Stock Alert</span>
                      ) : (
                        <span className="text-emerald-700">Healthy</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveStock(p)}
                            className="px-3 py-1.5 bg-[#B5122A] text-white font-semibold rounded-lg"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingStockId(null)}
                            className="px-3 py-1.5 border border-[#E8E8E8] rounded-lg"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditStock(p)}
                          className="px-3 py-1.5 border border-[#E8E8E8] hover:border-[#151515] font-semibold rounded-lg"
                        >
                          Adjust Stock
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Inventory Audit History */}
      <div className="border border-[#E8E8E8] rounded-2xl bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E8E8] flex items-center gap-2">
          <History className="w-4 h-4 text-[#B5122A]" />
          <h3 className="font-display text-base font-bold text-[#151515]">
            Inventory Audit History ({logs.length})
          </h3>
        </div>
        {logs.length === 0 ? (
          <p className="p-6 text-xs text-zinc-500">
            Stock changes from uploads, CSV imports, order confirmations, and manual adjustments will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F7] border-b border-[#E8E8E8] text-zinc-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Change</th>
                  <th className="py-2.5 px-4">Stock Level</th>
                  <th className="py-2.5 px-4">Note</th>
                  <th className="py-2.5 px-4">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-[#151515]">{entry.productName}</p>
                      <p className="font-mono text-zinc-400">{entry.sku}</p>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-zinc-700">{entry.action}</td>
                    <td
                      className={`py-2.5 px-4 font-bold tabular-nums ${
                        entry.delta >= 0 ? 'text-emerald-700' : 'text-[#B5122A]'
                      }`}
                    >
                      {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-zinc-600">
                      {entry.previousTotal} &rarr; <strong>{entry.newTotal}</strong>
                    </td>
                    <td className="py-2.5 px-4 text-zinc-600">{entry.note || '—'}</td>
                    <td className="py-2.5 px-4 text-zinc-500">{entry.actorEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminCustomersPanel({
  customers,
  orders,
}: {
  customers: UserProfile[];
  orders: Order[];
}) {
  const { showToast } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const handleSelectCustomer = async (uid: string) => {
    try {
      await verifyCustomerAuditGuardOnServer();
      setSelectedUid(uid);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unauthorized customer access.', 'error');
    }
  };

  const enriched = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers
      .map((c) => {
        const custOrders = orders.filter((o) => o.userId === c.uid);
        const totalSpend = custOrders
          .filter((o) => o.status !== 'Cancelled')
          .reduce((s, o) => s + o.totalAmount, 0);
        return { ...c, orderCount: custOrders.length, totalSpend, custOrders };
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          (c.phone || '').includes(q)
        );
      });
  }, [customers, orders, searchQuery]);

  const selectedCustomer = enriched.find((c) => c.uid === selectedUid) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-zinc-950">
            Customers ({customers.length})
          </h2>
          <p className="text-xs text-zinc-500">
            Registered customer accounts and purchase history.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, phone..."
            className="w-full pl-9 pr-3 py-2 border border-zinc-300 rounded-lg text-sm"
          />
        </div>
      </div>

      {enriched.length === 0 ? (
        <div className="border border-zinc-200 rounded-2xl p-10 text-center bg-[#F7F7F7] text-sm text-zinc-600">
          No customer accounts match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 overflow-x-auto border border-zinc-200 rounded-2xl bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F7] border-b border-zinc-200 text-zinc-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Orders</th>
                  <th className="py-3 px-4">Total Purchases</th>
                  <th className="py-3 px-4 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {enriched.map((c) => (
                  <tr key={c.uid} className="hover:bg-zinc-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-zinc-950">{c.name}</p>
                      <p className="text-zinc-500">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{c.orderCount}</td>
                    <td className="py-3 px-4 font-semibold tabular-nums">
                      {formatCurrency(c.totalSpend)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleSelectCustomer(c.uid)}
                        className="px-3 py-1.5 border border-zinc-300 hover:border-zinc-950 rounded-lg font-semibold"
                      >
                        View Orders
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 border border-zinc-200 rounded-2xl p-6 bg-[#F7F7F7] space-y-4">
            {selectedCustomer ? (
              <>
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-950">
                    {selectedCustomer.name}
                  </h3>
                  <p className="text-xs text-zinc-600">{selectedCustomer.email}</p>
                </div>
                {selectedCustomer.custOrders.length === 0 ? (
                  <p className="text-xs text-zinc-500">No orders placed yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedCustomer.custOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3 bg-white border border-zinc-200 rounded-lg text-xs flex justify-between"
                      >
                        <div>
                          <p className="font-mono font-semibold text-zinc-950">
                            {ord.orderNumber}
                          </p>
                          <p className="text-zinc-500">{ord.status}</p>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(ord.totalAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-zinc-500">
                Select a customer to view their order history.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminCouponsInboxPanel({
  coupons,
  inquiries,
}: {
  coupons: Coupon[];
  inquiries: ContactInquiry[];
}) {
  const { showToast } = useStore();
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderAmount, setMinOrderAmount] = useState('999');

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    try {
      await saveCoupon({
        code,
        discountType,
        discountValue: Number(discountValue) || 10,
        minOrderAmount: Number(minOrderAmount) || 0,
        active: true,
      });
      setCode('');
      showToast('Coupon saved.', 'success');
    } catch {
      showToast('Failed to save coupon.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-zinc-950">
          Discount Coupons ({coupons.length})
        </h2>

        <form
          onSubmit={handleCreateCoupon}
          className="border border-zinc-200 rounded-2xl p-5 bg-[#F7F7F7] space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cpn-code" className="block text-xs font-semibold text-zinc-700 mb-1">
                Coupon Code
              </label>
              <input
                id="cpn-code"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. WELCOME10"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg text-sm font-mono uppercase bg-white"
              />
            </div>
            <div>
              <label htmlFor="cpn-type" className="block text-xs font-semibold text-zinc-700 mb-1">
                Discount Type
              </label>
              <select
                id="cpn-type"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg text-sm bg-white"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (₹)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cpn-val" className="block text-xs font-semibold text-zinc-700 mb-1">
                Discount Value
              </label>
              <input
                id="cpn-val"
                type="number"
                min={1}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg text-sm tabular-nums bg-white"
              />
            </div>
            <div>
              <label htmlFor="cpn-min" className="block text-xs font-semibold text-zinc-700 mb-1">
                Min Order (₹)
              </label>
              <input
                id="cpn-min"
                type="number"
                min={0}
                required
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg text-sm tabular-nums bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save Coupon</span>
          </button>
        </form>

        <div className="border border-zinc-200 rounded-2xl bg-white divide-y divide-zinc-100">
          {coupons.length === 0 ? (
            <p className="p-6 text-xs text-zinc-500 text-center">No coupons created yet.</p>
          ) : (
            coupons.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-mono font-bold text-zinc-950">{c.code}</p>
                  <p className="text-zinc-500">
                    {c.discountType === 'percentage'
                      ? `${c.discountValue}% off`
                      : `${formatCurrency(c.discountValue)} off`}{' '}
                    · Min order {formatCurrency(c.minOrderAmount)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => saveCoupon({ ...c, active: !c.active })}
                    className={`font-semibold ${
                      c.active ? 'text-emerald-700' : 'text-zinc-400'
                    }`}
                  >
                    {c.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCoupon(c.id)}
                    aria-label={`Delete coupon ${c.code}`}
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-zinc-950">
          Customer Inquiries ({inquiries.length})
        </h2>
        <div className="border border-zinc-200 rounded-2xl bg-white divide-y divide-zinc-100">
          {inquiries.length === 0 ? (
            <p className="p-6 text-xs text-zinc-500 text-center">
              No contact inquiries received yet.
            </p>
          ) : (
            inquiries.map((inq) => (
              <div key={inq.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-zinc-950">{inq.subject}</p>
                    <p className="text-zinc-500">
                      {inq.name} · {inq.email}
                      {inq.phone ? ` · ${inq.phone}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      markInquiryStatus(inq.id, inq.status === 'New' ? 'Resolved' : 'New')
                    }
                    className={`inline-flex items-center gap-1 font-semibold ${
                      inq.status === 'Resolved' ? 'text-emerald-700' : 'text-[#B5122A]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{inq.status}</span>
                  </button>
                </div>
                <p className="text-zinc-700 leading-relaxed">{inq.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

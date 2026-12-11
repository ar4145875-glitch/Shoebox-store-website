import { useMemo } from 'react';
import { Download } from 'lucide-react';
import type { Order, Product } from '../../types';
import { formatCurrency, ORDER_STATUS_FLOW } from '../../utils/commerce';

export function AdminSalesReportsPanel({
  orders,
  products,
}: {
  orders: Order[];
  products: Product[];
}) {
  const analytics = useMemo(() => {
    const productById = new Map(products.map((p) => [p.id, p]));
    const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
    const deliveredOrders = orders.filter((o) => o.status === 'Delivered');

    const grossRevenue = activeOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalUnits = activeOrders.reduce(
      (sum, o) => sum + o.items.reduce((s, item) => s + item.quantity, 0),
      0
    );
    const avgOrderValue =
      activeOrders.length > 0 ? Math.round(grossRevenue / activeOrders.length) : 0;
    const deliveryRate =
      orders.length > 0 ? Math.round((deliveredOrders.length / orders.length) * 100) : 0;

    const categoryTotals = new Map<string, { revenue: number; units: number }>();
    const productSales = new Map<
      string,
      { name: string; sku: string; units: number; revenue: number }
    >();

    for (const ord of activeOrders) {
      for (const item of ord.items) {
        const matched = productById.get(item.productId);
        const catName = matched?.categoryName || 'General Footwear';
        const lineRev = item.sellingPrice * item.quantity;

        const prevCat = categoryTotals.get(catName) || { revenue: 0, units: 0 };
        categoryTotals.set(catName, {
          revenue: prevCat.revenue + lineRev,
          units: prevCat.units + item.quantity,
        });

        const prevProd = productSales.get(item.productId) || {
          name: item.name,
          sku: item.sku,
          units: 0,
          revenue: 0,
        };
        productSales.set(item.productId, {
          name: prevProd.name,
          sku: prevProd.sku,
          units: prevProd.units + item.quantity,
          revenue: prevProd.revenue + lineRev,
        });
      }
    }

    const categoriesSorted = Array.from(categoryTotals.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.revenue - a.revenue);

    const maxCategoryRevenue = categoriesSorted[0]?.revenue || 1;

    const topProducts = Array.from(productSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    const statusCounts = ORDER_STATUS_FLOW.map((status) => ({
      status,
      count: orders.filter((o) => o.status === status).length,
    }));

    return {
      activeCount: activeOrders.length,
      grossRevenue,
      totalUnits,
      avgOrderValue,
      deliveryRate,
      categoriesSorted,
      maxCategoryRevenue,
      topProducts,
      statusCounts,
    };
  }, [orders, products]);

  const handleDownloadCsv = () => {
    const header = [
      'Order Number',
      'Customer',
      'Email',
      'Status',
      'Payment Method',
      'Payment Status',
      'Items Count',
      'Subtotal',
      'Discount',
      'Delivery',
      'Total Amount',
    ];
    const rows = orders.map((o) => [
      o.orderNumber,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.email,
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      String(o.items.reduce((s, i) => s + i.quantity, 0)),
      String(o.subtotal),
      String(o.discountTotal),
      String(o.deliveryCharge),
      String(o.totalAmount),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shoe-box-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#151515]">
            Sales Reports &amp; Store Analytics
          </h2>
          <p className="text-xs text-zinc-500">
            Live metrics computed strictly from recorded customer orders in Firestore.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          disabled={orders.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#E8E8E8] bg-white hover:bg-[#F7F7F7] disabled:opacity-50 text-xs font-semibold rounded-lg self-start"
        >
          <Download className="w-4 h-4" />
          <span>Download Sales CSV</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-[#E8E8E8] rounded-2xl p-5 bg-white">
          <p className="text-xs text-zinc-500">Net Merchandise Revenue</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#151515] mt-1">
            {formatCurrency(analytics.grossRevenue)}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">Excludes cancelled orders</p>
        </div>
        <div className="border border-[#E8E8E8] rounded-2xl p-5 bg-white">
          <p className="text-xs text-zinc-500">Average Order Value</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#151515] mt-1">
            {formatCurrency(analytics.avgOrderValue)}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Across {analytics.activeCount} active orders
          </p>
        </div>
        <div className="border border-[#E8E8E8] rounded-2xl p-5 bg-white">
          <p className="text-xs text-zinc-500">Footwear Units Ordered</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#151515] mt-1">
            {analytics.totalUnits}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">Total pairs sold</p>
        </div>
        <div className="border border-[#E8E8E8] rounded-2xl p-5 bg-white">
          <p className="text-xs text-zinc-500">Delivery Completion</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#B5122A] mt-1">
            {analytics.deliveryRate}%
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">Delivered / Total orders</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown */}
        <div className="lg:col-span-6 border border-[#E8E8E8] rounded-2xl p-6 bg-white space-y-4">
          <h3 className="font-display text-base font-bold text-[#151515]">
            Revenue by Footwear Category
          </h3>
          {analytics.categoriesSorted.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">
              Category revenue breakdown will appear automatically once customer orders arrive.
            </p>
          ) : (
            <div className="space-y-3.5">
              {analytics.categoriesSorted.map((cat) => {
                const widthPct = Math.max(
                  6,
                  Math.round((cat.revenue / analytics.maxCategoryRevenue) * 100)
                );
                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#151515]">{cat.name}</span>
                      <span className="tabular-nums text-zinc-600">
                        {cat.units} pair(s) ·{' '}
                        <strong className="text-[#151515]">
                          {formatCurrency(cat.revenue)}
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F7F7F7] overflow-hidden">
                      <div
                        className="h-full bg-[#B5122A] rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Status Breakdown */}
        <div className="lg:col-span-6 border border-[#E8E8E8] rounded-2xl p-6 bg-white space-y-4">
          <h3 className="font-display text-base font-bold text-[#151515]">
            Order Pipeline Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {analytics.statusCounts.map((item) => (
              <div
                key={item.status}
                className="p-3.5 rounded-xl bg-[#F7F7F7] border border-[#E8E8E8]"
              >
                <p className="text-xs text-zinc-500">{item.status}</p>
                <p className="font-display text-xl font-bold tabular-nums text-[#151515] mt-0.5">
                  {item.count}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="border border-[#E8E8E8] rounded-2xl bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8E8E8]">
          <h3 className="font-display text-base font-bold text-[#151515]">
            Top Selling Footwear
          </h3>
        </div>
        {analytics.topProducts.length === 0 ? (
          <p className="p-6 text-xs text-zinc-500">
            No product sales recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F7] border-b border-[#E8E8E8] text-zinc-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Units Ordered</th>
                  <th className="py-3 px-4 text-right">Merchandise Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {analytics.topProducts.map((item) => (
                  <tr key={item.sku}>
                    <td className="py-3 px-4 font-semibold text-[#151515]">{item.name}</td>
                    <td className="py-3 px-4 font-mono text-zinc-500">{item.sku}</td>
                    <td className="py-3 px-4 tabular-nums">{item.units}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {formatCurrency(item.revenue)}
                    </td>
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

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  Clock,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  Instagram,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  PlusSquare,
  QrCode,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingCart,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { Admin403View } from '../components/Admin403View';
import { BrandLogo } from '../components/BrandLogo';
import { AdminCategoriesPanel } from '../components/admin/AdminCategoriesPanel';
import {
  AdminCouponsInboxPanel,
  AdminCustomersPanel,
  AdminInventoryPanel,
} from '../components/admin/AdminCustomersInventoryPanel';
import { AdminHomepagePanel } from '../components/admin/AdminHomepagePanel';
import { AdminOrdersPanel } from '../components/admin/AdminOrdersPanel';
import { AdminPaymentsPanel } from '../components/admin/AdminPaymentsPanel';
import { AdminProductsPanel } from '../components/admin/AdminProductsPanel';
import { AdminSalesReportsPanel } from '../components/admin/AdminSalesReportsPanel';
import { AdminSecurityPanel } from '../components/admin/AdminSecurityPanel';
import { AdminSettingsPanel } from '../components/admin/AdminSettingsPanel';
import { AdminSocialPanel } from '../components/admin/AdminSocialPanel';
import { useStore } from '../context/StoreContext';
import { logoutUser } from '../lib/firebase';
import {
  establishAdminServerSession,
  logoutServerSession,
  refreshAdminServerSession,
  verifyAdminServerSession,
} from '../services/adminAuthService';
import {
  subscribeAllOrdersAdmin,
  subscribeAllProductsAdmin,
  subscribeCouponsAdmin,
  subscribeCustomersAdmin,
  subscribeInquiriesAdmin,
  subscribePaymentRecordsAdmin,
} from '../services/storeService';
import type {
  ContactInquiry,
  Coupon,
  Order,
  PaymentRecord,
  Product,
  UserProfile,
} from '../types';
import { formatCurrency } from '../utils/commerce';

type AdminTab =
  | 'overview'
  | 'products'
  | 'add-product'
  | 'categories'
  | 'orders'
  | 'payments'
  | 'customers'
  | 'inventory'
  | 'banners'
  | 'social'
  | 'coupons'
  | 'reports'
  | 'security'
  | 'settings';

export function AdminPage() {
  const { authReady, user, isAdmin, settings, showToast } = useStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [serverSessionStatus, setServerSessionStatus] = useState<
    'checking' | 'authorized' | 'unauthenticated' | 'forbidden'
  >('checking');
  const [serverError, setServerError] = useState<string | undefined>(undefined);
  const [sessionExpiry, setSessionExpiry] = useState<{
    expiresAt?: number;
    idleExpiresAt?: number;
  }>({});
  const lastActivityRef = useRef<number>(Date.now());
  const lastRefreshRef = useRef<number>(Date.now());

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function verifyServer() {
      if (!authReady) return;
      if (!user) {
        if (!cancelled) setServerSessionStatus('unauthenticated');
        return;
      }
      if (!cancelled) {
        setServerSessionStatus('checking');
        setServerError(undefined);
      }

      const check = await verifyAdminServerSession();
      if (cancelled) return;

      if (check.authorized) {
        setSessionExpiry({
          expiresAt: check.expiresAt,
          idleExpiresAt: check.idleExpiresAt,
        });
        setServerSessionStatus('authorized');
        return;
      }

      if (check.statusCode === 401 && isAdmin) {
        const established = await establishAdminServerSession(user, false);
        if (cancelled) return;
        if (established.authorized) {
          setSessionExpiry({
            expiresAt: established.expiresAt,
            idleExpiresAt: established.idleExpiresAt,
          });
          setServerSessionStatus('authorized');
          return;
        }
        if (established.statusCode === 403) {
          setServerError(established.error);
          setServerSessionStatus('forbidden');
          return;
        }
      }

      if (check.statusCode === 403 || !isAdmin) {
        setServerError(check.error);
        setServerSessionStatus('forbidden');
        return;
      }

      setServerSessionStatus('unauthenticated');
    }

    void verifyServer();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (serverSessionStatus !== 'authorized') return;

    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('mousemove', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity);
    window.addEventListener('click', markActivity);
    window.addEventListener('scroll', markActivity, { passive: true });

    const interval = window.setInterval(async () => {
      const now = Date.now();
      const maxExpired =
        typeof sessionExpiry.expiresAt === 'number' && now >= sessionExpiry.expiresAt;
      const idleExpired =
        typeof sessionExpiry.idleExpiresAt === 'number' && now >= sessionExpiry.idleExpiresAt;

      if (maxExpired || idleExpired) {
        await logoutServerSession();
        await logoutUser();
        navigate('/admin/login?reason=session_expired', { replace: true });
        return;
      }

      const recentlyActive = now - lastActivityRef.current < 5 * 60 * 1000;
      if (recentlyActive && now - lastRefreshRef.current >= 60 * 1000) {
        lastRefreshRef.current = now;
        const refreshed = await refreshAdminServerSession();
        if (!refreshed.ok) {
          await logoutServerSession();
          await logoutUser();
          navigate('/admin/login?reason=session_expired', { replace: true });
          return;
        }
        setSessionExpiry({
          expiresAt: refreshed.expiresAt,
          idleExpiresAt: refreshed.idleExpiresAt,
        });
      }
    }, 30 * 1000);

    return () => {
      window.removeEventListener('mousemove', markActivity);
      window.removeEventListener('keydown', markActivity);
      window.removeEventListener('click', markActivity);
      window.removeEventListener('scroll', markActivity);
      window.clearInterval(interval);
    };
  }, [serverSessionStatus, sessionExpiry.expiresAt, sessionExpiry.idleExpiresAt, navigate]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin || serverSessionStatus !== 'authorized') return;
    const u1 = subscribeAllProductsAdmin(setProducts);
    const u2 = subscribeAllOrdersAdmin(setOrders);
    const u3 = subscribeCustomersAdmin(setCustomers);
    const u4 = subscribeCouponsAdmin(setCoupons);
    const u5 = subscribeInquiriesAdmin(setInquiries);
    const u6 = subscribePaymentRecordsAdmin(setPaymentRecords);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [authReady, user, isAdmin, serverSessionStatus]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'Cancelled');
    const revenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
    const completedOrders = orders.filter((o) => o.status === 'Delivered').length;
    const lowStockProducts = products.filter((p) => p.stockQuantity <= 5).length;

    return {
      totalOrders: orders.length,
      totalProducts: products.length,
      totalCustomers: customers.length,
      revenue,
      pendingOrders,
      completedOrders,
      lowStockProducts,
    };
  }, [orders, products, customers]);

  if (!authReady || (user && serverSessionStatus === 'checking')) {
    return (
      <main className="min-h-screen bg-[#F4F8FF] flex items-center justify-center px-4">
        <div className="flex items-center gap-2.5 text-sm text-zinc-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          <span>Verifying server administrator authorization...</span>
        </div>
      </main>
    );
  }

  if (!user || serverSessionStatus === 'unauthenticated') {
    return <Navigate to="/admin/login?reason=auth_required" replace />;
  }

  if (!isAdmin || serverSessionStatus === 'forbidden') {
    return <Admin403View email={user.email} reason={serverError} />;
  }

  const sidebarItems: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'add-product', label: 'Add Product', icon: PlusSquare },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'payments', label: 'Payments & UPI', icon: QrCode },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'banners', label: 'Homepage Banners', icon: ImageIcon },
    { id: 'social', label: 'Social Media', icon: Instagram },
    { id: 'coupons', label: 'Coupons', icon: Ticket },
    { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
    { id: 'security', label: 'Security & Audit', icon: ShieldCheck },
    { id: 'settings', label: 'Store Settings', icon: SettingsIcon },
  ];

  const handleLogout = async () => {
    await logoutServerSession();
    await logoutUser();
    showToast('Signed out of Admin Console and revoked server session.', 'info');
    navigate('/admin/login');
  };

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  const currentTabTitle =
    sidebarItems.find((item) => item.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F8FF] flex flex-col lg:flex-row">
      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden no-print"
        />
      )}

      {/* Dedicated Sidebar (12 items: 11 sections + Logout) */}
      <aside
        aria-label="Admin sidebar navigation"
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-[#DCE7F5] flex flex-col shrink-0 transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-[#DCE7F5] flex items-center justify-between">
          <Link to="/" className="focus:outline-none">
            <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close admin sidebar"
            className="lg:hidden p-1.5 text-zinc-500 hover:text-[#0B1530]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-colors text-left ${
                  active
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'text-[#0B1530] hover:bg-[#F4F8FF]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-zinc-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-[#DCE7F5]">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-semibold rounded-xl text-[#1D4ED8] hover:bg-red-50 transition-colors text-left"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-[#DCE7F5] text-[11px] text-zinc-500 space-y-2">
          <p className="truncate font-medium text-[#0B1530]">{user.email}</p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Live Storefront</span>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#DCE7F5] px-4 sm:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin sidebar"
              className="lg:hidden p-2 -ml-2 text-[#0B1530] hover:bg-[#F4F8FF] rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#1D4ED8]">
                SHOE BOX Administration
              </p>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#0B1530]">
                {currentTabTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => selectTab('security')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-semibold"
              title="Server-verified Admin session active"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {sessionExpiry.idleExpiresAt
                  ? `Session ${Math.max(1, Math.ceil((sessionExpiry.idleExpiresAt - Date.now()) / 60000))}m`
                  : 'Verified ADMIN'}
              </span>
            </button>
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DCE7F5] hover:bg-[#F4F8FF] text-xs font-semibold text-[#0B1530] rounded-lg transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Storefront</span>
            </Link>
            <button
              type="button"
              onClick={() => selectTab('add-product')}
              className="px-3.5 py-1.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              + Add Shoe
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-8">
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
                {[
                  { label: 'Total Revenue', val: formatCurrency(metrics.revenue) },
                  { label: 'Total Orders', val: String(metrics.totalOrders) },
                  { label: 'Pending Orders', val: String(metrics.pendingOrders) },
                  { label: 'Completed', val: String(metrics.completedOrders) },
                  { label: 'Products', val: String(metrics.totalProducts) },
                  { label: 'Customers', val: String(metrics.totalCustomers) },
                  { label: 'Low Stock', val: String(metrics.lowStockProducts) },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="border border-[#DCE7F5] rounded-xl p-4 bg-white"
                  >
                    <p className="text-xs text-zinc-500">{kpi.label}</p>
                    <p className="font-display text-xl font-bold tabular-nums text-[#0B1530] mt-1">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#0B1530]">
                      Recent Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectTab('orders')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Manage all
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-xs text-zinc-500">No customer orders placed yet.</p>
                  ) : (
                    <div className="divide-y divide-[#DCE7F5] text-xs">
                      {orders.slice(0, 5).map((o) => (
                        <div key={o.id} className="py-2.5 flex items-center justify-between">
                          <div>
                            <p className="font-mono font-semibold text-[#0B1530]">
                              {o.orderNumber}
                            </p>
                            <p className="text-zinc-500">
                              {o.customerName} · {o.status}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(o.totalAmount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#0B1530]">
                      Low-Stock Alerts
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectTab('inventory')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Open inventory
                    </button>
                  </div>
                  {products.filter((p) => p.stockQuantity <= 5).length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      {products.length === 0
                        ? 'No products uploaded yet. Use Add Product to upload your first pair.'
                        : 'All products have healthy stock levels.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DCE7F5] text-xs">
                      {products
                        .filter((p) => p.stockQuantity <= 5)
                        .slice(0, 5)
                        .map((p) => (
                          <div key={p.id} className="py-2.5 flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-[#0B1530]">{p.name}</p>
                              <p className="text-zinc-500 font-mono">{p.sku}</p>
                            </div>
                            <span
                              className={`font-semibold tabular-nums ${
                                p.stockQuantity <= 0 ? 'text-red-600' : 'text-amber-700'
                              }`}
                            >
                              {p.stockQuantity} left
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'products' && (
            <AdminProductsPanel products={products} initialFormOpen={false} />
          )}
          {activeTab === 'add-product' && (
            <AdminProductsPanel products={products} initialFormOpen={true} />
          )}
          {activeTab === 'categories' && <AdminCategoriesPanel />}
          {activeTab === 'orders' && <AdminOrdersPanel orders={orders} />}
          {activeTab === 'payments' && (
            <AdminPaymentsPanel paymentRecords={paymentRecords} orders={orders} />
          )}
          {activeTab === 'customers' && (
            <AdminCustomersPanel customers={customers} orders={orders} />
          )}
          {activeTab === 'inventory' && <AdminInventoryPanel products={products} />}
          {activeTab === 'banners' && <AdminHomepagePanel />}
          {activeTab === 'social' && <AdminSocialPanel />}
          {activeTab === 'coupons' && (
            <AdminCouponsInboxPanel coupons={coupons} inquiries={inquiries} />
          )}
          {activeTab === 'reports' && (
            <AdminSalesReportsPanel orders={orders} products={products} />
          )}
          {activeTab === 'security' && (
            <AdminSecurityPanel
              customers={customers}
              onSessionUpdated={(expiresAt, idleExpiresAt) =>
                setSessionExpiry({ expiresAt, idleExpiresAt })
              }
            />
          )}
          {activeTab === 'settings' && <AdminSettingsPanel />}
        </main>
      </div>
    </div>
  );
}

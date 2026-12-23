import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider } from './context/StoreContext';
import { SnowProvider } from './context/SnowContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { FloatingCartButton } from './components/FloatingCartButton';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ToastContainer } from './components/ToastContainer';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailsPage } from './pages/ProductDetailsPage';
import { WishlistPage } from './pages/WishlistPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { AccountPage } from './pages/AccountPage';
import { Admin403View } from './components/Admin403View';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminPage } from './pages/AdminPage';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
  PolicyPage,
  ShippingPage,
} from './pages/StaticPages';

function RouteMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const titles: Record<string, string> = {
      '/': 'SHOE BOX — Premium Footwear Store',
      '/shop': 'Shop Footwear — SHOE BOX',
      '/wishlist': 'My Wishlist — SHOE BOX',
      '/checkout': 'Checkout — SHOE BOX',
      '/account': 'My Account — SHOE BOX',
      '/admin': 'Admin Dashboard — SHOE BOX',
      '/admin/login': 'Admin Login — SHOE BOX',
      '/admin/forbidden': '403 Forbidden — SHOE BOX',
      '/admin/register': '403 Forbidden — SHOE BOX',
      '/admin/signup': '403 Forbidden — SHOE BOX',
      '/about': 'About Us — SHOE BOX',
      '/shipping': 'India-Wide Shipping — SHOE BOX',
      '/contact': 'Contact Support — SHOE BOX',
      '/faq': 'FAQ — SHOE BOX',
    };
    if (titles[pathname]) {
      document.title = titles[pathname];
    } else if (pathname.startsWith('/product/')) {
      document.title = 'Product Details — SHOE BOX';
    } else if (pathname.startsWith('/policies/')) {
      document.title = 'Store Policies — SHOE BOX';
    } else if (pathname.startsWith('/order-confirmation/')) {
      document.title = 'Order Confirmation — SHOE BOX';
    } else {
      document.title = 'Page Not Found — SHOE BOX';
    }
    const isAdminPath = pathname.startsWith('/admin');
    let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (isAdminPath) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', 'noindex, nofollow, noarchive');
    } else if (robotsMeta) {
      robotsMeta.remove();
    }
  }, [pathname]);
  return null;
}

function AppShell() {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1530]">
      {!isAdminRoute && <Navbar />}
      <motion.div
        key={pathname}
        initial={{ opacity: 0.92, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="flex-1"
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/product/:id" element={<ProductDetailsPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-confirmation/:id" element={<OrderConfirmationPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route
            path="/admin/register"
            element={
              <Admin403View reason="Public administrator registration is strictly disabled. Contact the SHOE BOX store owner for role provisioning." />
            }
          />
          <Route
            path="/admin/signup"
            element={
              <Admin403View reason="Public administrator registration is strictly disabled. Contact the SHOE BOX store owner for role provisioning." />
            }
          />
          <Route path="/admin/forbidden" element={<Admin403View />} />
          <Route path="/admin/*" element={<AdminPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/shipping" element={<ShippingPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/policies/:type" element={<PolicyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </motion.div>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <CartDrawer />}
      {!isAdminRoute && <FloatingCartButton />}
      <MobileBottomNav />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SnowProvider>
        <StoreProvider>
          <BrowserRouter>
            <RouteMeta />
            <AppShell />
          </BrowserRouter>
        </StoreProvider>
      </SnowProvider>
    </ErrorBoundary>
  );
}

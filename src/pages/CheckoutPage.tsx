import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  Truck,
} from 'lucide-react';
import {
  DynamicUpiQrScreen,
  type ActiveQrSession,
  type VerifiedQrResult,
} from '../components/DynamicUpiQrScreen';
import { useStore } from '../context/StoreContext';
import { signInWithGoogle } from '../lib/firebase';
import {
  createCustomerOrder,
  createPaymentRecord,
  lookupCouponByCode,
  subscribeUserAddresses,
  updatePaymentRecordStatus,
} from '../services/storeService';
import type { Coupon, PaymentMethod, SavedAddress } from '../types';
import { apiUrl } from '../utils/apiUrl';
import { safeParseJsonResponse } from '../utils/safeFetchJson';
import {
  buildWhatsAppCheckoutOrderUrl,
  calculateOrderTotals,
  formatCurrency,
  formatPaymentMethodLabel,
  generateOrderNumber,
  getIndianPostalZone,
  isValidIndianPinCode,
  validateCartStock,
  validateCheckoutForm,
} from '../utils/commerce';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

interface PaymentOptionDescriptor {
  id: PaymentMethod;
  title: string;
  subtitle: string;
  badge?: string;
  icon: 'qr' | 'upi' | 'card';
}

const PAYMENT_OPTION_CATALOG: PaymentOptionDescriptor[] = [
  {
    id: 'UPI_QR',
    title: 'Scan & Pay using UPI QR',
    subtitle: 'Instant dynamic single-use QR code compatible with all Indian UPI apps.',
    badge: 'Recommended',
    icon: 'qr',
  },
  {
    id: 'UPI_GPAY',
    title: 'Google Pay',
    subtitle: 'Pay directly using your Google Pay UPI account via Razorpay.',
    icon: 'upi',
  },
  {
    id: 'UPI_PHONEPE',
    title: 'PhonePe',
    subtitle: 'Pay securely using PhonePe UPI via Razorpay.',
    icon: 'upi',
  },
  {
    id: 'UPI_PAYTM',
    title: 'Paytm',
    subtitle: 'Pay seamlessly using Paytm UPI via Razorpay.',
    icon: 'upi',
  },
  {
    id: 'UPI_OTHER',
    title: 'Other Supported UPI Apps',
    subtitle: 'BHIM, Amazon Pay, CRED, or enter your UPI ID in Razorpay.',
    icon: 'upi',
  },
  {
    id: 'ONLINE_GATEWAY',
    title: 'Razorpay Checkout',
    subtitle: 'Credit/Debit Cards, NetBanking, Wallets, and UPI via Razorpay.',
    icon: 'card',
  },
];

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function createIdempotencyKey(): string {
  return `idem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function CheckoutPage() {
  const { user, cart, settings, products, clearCart, showToast } = useStore();
  const navigate = useNavigate();

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('WHATSAPP_ORDER');
  const [guestWhatsAppSent, setGuestWhatsAppSent] = useState<{
    orderNumber: string;
    whatsappUrl: string;
  } | null>(null);

  const [gatewayStatus, setGatewayStatus] = useState<{
    loading: boolean;
    gatewayConfigured: boolean;
    keyId: string;
    supportedMethods: PaymentMethod[];
  }>({
    loading: true,
    gatewayConfigured: false,
    keyId: '',
    supportedMethods: [],
  });

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createIdempotencyKey());
  const [orderNumberDraft, setOrderNumberDraft] = useState<string>(() => generateOrderNumber());
  const [paymentFailureMsg, setPaymentFailureMsg] = useState<string | null>(null);
  const [activeQrSession, setActiveQrSession] = useState<ActiveQrSession | null>(null);

  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/payments/config'))
      .then((res) =>
        safeParseJsonResponse<{
          gatewayConfigured?: boolean;
          keyId?: string;
          supportedMethods?: PaymentMethod[];
        }>(res)
      )
      .then((parsed) => {
        if (!active) return;
        const data = parsed.data || {};
        const supported =
          parsed.ok && Array.isArray(data.supportedMethods) ? data.supportedMethods : [];
        setGatewayStatus({
          loading: false,
          gatewayConfigured: Boolean(data.gatewayConfigured && data.keyId),
          keyId: data.keyId || '',
          supportedMethods: supported,
        });
        // Keep WhatsApp Order available even when Razorpay is not configured.
        // Only auto-keep a Razorpay method if the gateway actually reports it supported.
      })
      .catch(() => {
        if (active) {
          setGatewayStatus({
            loading: false,
            gatewayConfigured: false,
            keyId: '',
            supportedMethods: [],
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      if (!customerName && user.displayName) setCustomerName(user.displayName);
      if (!email && user.email) setEmail(user.email);
      const unsub = subscribeUserAddresses(user.uid, (addrs) => {
        setSavedAddresses(addrs);
        const def = addrs.find((a) => a.isDefault) || addrs[0];
        if (def && !deliveryAddress) {
          setCustomerName(def.fullName);
          setMobile(def.phone);
          setDeliveryAddress(def.addressLine);
          setCity(def.city || def.district);
          setDistrict(def.district);
          setStateName(def.state || '');
          setPinCode(def.pinCode);
        }
      });
      return unsub;
    }
  }, [user]);

  const onlinePaymentReady = Boolean(
    settings.onlinePaymentEnabled && gatewayStatus.gatewayConfigured
  );

  const visiblePaymentOptions = useMemo(() => {
    if (!gatewayStatus.gatewayConfigured) return [];
    const allowedSet = new Set(gatewayStatus.supportedMethods);
    return PAYMENT_OPTION_CATALOG.filter((opt) => allowedSet.has(opt.id));
  }, [gatewayStatus.gatewayConfigured, gatewayStatus.supportedMethods]);

  const pinZone = useMemo(() => getIndianPostalZone(pinCode), [pinCode]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        items: cart,
        coupon: appliedCoupon,
        deliveryCharge: settings.deliveryCharge,
        freeDeliveryThreshold: settings.freeDeliveryThreshold,
      }),
    [cart, appliedCoupon, settings.deliveryCharge, settings.freeDeliveryThreshold]
  );

  const formattedFullAddress = useMemo(
    () =>
      [
        deliveryAddress.trim(),
        city.trim(),
        district.trim(),
        stateName.trim(),
        pinCode.trim() ? `PIN ${pinCode.trim()}` : '',
      ]
        .filter(Boolean)
        .join(', '),
    [deliveryAddress, city, district, stateName, pinCode]
  );

  const cartStockCheck = useMemo(() => {
    const productsMap = Object.fromEntries(products.map((p) => [p.id, p]));
    return validateCartStock(cart, productsMap);
  }, [cart, products]);

  const whatsAppFormErrors = useMemo(
    () =>
      validateCheckoutForm({
        customerName,
        mobile,
        email: email.trim() || (user ? user.email || '' : 'guest@shoeboxstore.in'),
        deliveryAddress,
        city,
        district,
        state: stateName,
        pinCode,
        paymentMethod: 'WHATSAPP_ORDER',
        onlinePaymentReady,
      }),
    [customerName, mobile, email, user, deliveryAddress, city, district, stateName, pinCode, onlinePaymentReady]
  );

  const isWhatsAppReadyToLaunch =
    paymentMethod === 'WHATSAPP_ORDER' &&
    cartStockCheck.valid &&
    whatsAppFormErrors.length === 0;

  const liveWhatsAppOrderUrl = useMemo(
    () =>
      buildWhatsAppCheckoutOrderUrl({
        whatsappNumber: settings.whatsappNumber || settings.phone,
        storeName: settings.storeName,
        orderNumber: orderNumberDraft,
        customerName,
        customerPhone: mobile,
        deliveryAddress: formattedFullAddress,
        items: cart.map((item) => ({
          name: item.name,
          sku: item.sku,
          size: `UK ${item.size}`,
          color: item.color,
          quantity: item.quantity,
          unitPrice: item.sellingPrice,
        })),
        subtotal: totals.subtotal,
        discountTotal: totals.couponDiscount,
        deliveryCharge: totals.deliveryFee,
        totalAmount: totals.totalAmount,
        orderNotes: orderNotes.trim() || undefined,
      }),
    [
      settings.whatsappNumber,
      settings.phone,
      settings.storeName,
      orderNumberDraft,
      customerName,
      mobile,
      formattedFullAddress,
      cart,
      totals,
      orderNotes,
    ]
  );

  const handleApplyCoupon = async () => {
    const code = couponCodeInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponFeedback(null);
      return;
    }
    const found = await lookupCouponByCode(code);
    if (!found) {
      setAppliedCoupon(null);
      setCouponFeedback('Coupon code not found or inactive.');
      return;
    }
    setAppliedCoupon(found);
    setCouponFeedback(null);
    showToast(`Coupon ${found.code} applied.`, 'success');
  };

  const handleSelectSavedAddress = (addr: SavedAddress) => {
    setCustomerName(addr.fullName);
    setMobile(addr.phone);
    setDeliveryAddress(addr.addressLine);
    setCity(addr.city || addr.district);
    setDistrict(addr.district);
    setStateName(addr.state || '');
    setPinCode(addr.pinCode);
  };

  const handleStartNewPaymentSession = () => {
    setIdempotencyKey(createIdempotencyKey());
    setOrderNumberDraft(generateOrderNumber());
    setPaymentFailureMsg(null);
  };

  const finalizeVerifiedOrder = useCallback(
    async (verified: {
      idempotencyKey: string;
      orderNumber: string;
      gatewayOrderId: string;
      paymentId: string;
      receiptSignature: string;
      method: PaymentMethod;
    }): Promise<{ orderId: string; orderNumber: string }> => {
      if (!user) throw new Error('Customer session expired.');

      await updatePaymentRecordStatus(verified.idempotencyKey, {
        status: 'Successful',
        gatewayOrderId: verified.gatewayOrderId,
        paymentId: verified.paymentId,
        receiptSignature: verified.receiptSignature,
        markPaidTimestamp: true,
      });

      const orderId = await createCustomerOrder({
        orderNumber: verified.orderNumber,
        userId: user.uid,
        customerName: customerName.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        deliveryAddress: deliveryAddress.trim(),
        city: city.trim(),
        district: district.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        items: cart.map((item) => ({
          productId: item.productId,
          name: item.name,
          brand: item.brand,
          sku: item.sku,
          image: item.image,
          size: item.size,
          color: item.color,
          sellingPrice: item.sellingPrice,
          mrp: item.mrp,
          quantity: item.quantity,
        })),
        subtotal: totals.subtotal,
        discountTotal: totals.couponDiscount,
        couponCode: totals.couponApplied && appliedCoupon ? appliedCoupon.code : undefined,
        deliveryCharge: totals.deliveryFee,
        totalAmount: totals.totalAmount,
        paymentMethod: verified.method,
        paymentStatus: 'Paid',
        gatewayOrderId: verified.gatewayOrderId,
        paymentId: verified.paymentId,
        idempotencyKey: verified.idempotencyKey,
        paymentReceiptSignature: verified.receiptSignature,
        status: 'Pending',
        stockDeducted: false,
        orderNotes: orderNotes.trim() || undefined,
      });

      try {
        await updatePaymentRecordStatus(verified.idempotencyKey, {
          status: 'Successful',
          orderId,
        });
      } catch {
        // Non-blocking orderId back-link
      }

      clearCart();
      return { orderId, orderNumber: verified.orderNumber };
    },
    [
      user,
      customerName,
      mobile,
      email,
      deliveryAddress,
      city,
      district,
      stateName,
      pinCode,
      cart,
      totals,
      appliedCoupon,
      clearCart,
    ]
  );

  const launchDynamicUpiQrFlow = async (sessionKey: string, ordNo: string) => {
    if (!user) return;
    const qrRes = await fetch(apiUrl('/api/payments/create-qr'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: sessionKey,
        orderNumber: ordNo,
        amountInr: totals.totalAmount,
        pinCode: pinCode.trim(),
        paymentMethod: 'UPI_QR',
      }),
    });

    const qrParsed = await safeParseJsonResponse<{
      gatewayConfigured?: boolean;
      gatewayOrderId?: string;
      qrCodeId?: string;
      qrImageUrl?: string;
      qrProxyUrl?: string;
      expiresAtMs?: number;
      error?: string;
    }>(qrRes);
    const qrData = qrParsed.data || {};

    if (!qrParsed.ok || !qrData.qrCodeId || !qrData.qrImageUrl || !qrData.gatewayOrderId) {
      throw new Error(
        qrData.error ||
          qrParsed.error ||
          'Could not generate dynamic UPI QR code. Please try another UPI method.'
      );
    }

    await createPaymentRecord({
      idempotencyKey: sessionKey,
      userId: user.uid,
      customerName: customerName.trim(),
      customerEmail: email.trim(),
      orderNumber: ordNo,
      amount: totals.totalAmount,
      paymentMethod: 'UPI_QR',
      gatewayOrderId: qrData.gatewayOrderId,
      qrCodeId: qrData.qrCodeId,
      qrImageUrl: qrData.qrImageUrl,
      qrExpiresAt: qrData.expiresAtMs,
    });

    setActiveQrSession({
      idempotencyKey: sessionKey,
      orderNumber: ordNo,
      gatewayOrderId: qrData.gatewayOrderId,
      qrCodeId: qrData.qrCodeId,
      qrImageUrl: qrData.qrImageUrl,
      qrProxyUrl: qrData.qrProxyUrl || qrData.qrImageUrl,
      amountInr: totals.totalAmount,
      expiresAtMs: qrData.expiresAtMs || Date.now() + 15 * 60 * 1000,
    });
  };

  const handleSaveWhatsAppOrder = async () => {
    setFormErrors([]);
    if (!cartStockCheck.valid) {
      setFormErrors(cartStockCheck.errors);
      return;
    }
    if (!user || !user.emailVerified) {
      setGuestWhatsAppSent({
        orderNumber: orderNumberDraft,
        whatsappUrl: liveWhatsAppOrderUrl,
      });
      showToast(
        'Opening WhatsApp with your order details. Sign in anytime to save order history.',
        'info'
      );
      return;
    }

    setSubmitting(true);
    try {
      const orderId = await createCustomerOrder({
        orderNumber: orderNumberDraft,
        userId: user.uid,
        customerName: customerName.trim(),
        mobile: mobile.trim(),
        email: (email.trim() || user.email || '').trim(),
        deliveryAddress: deliveryAddress.trim(),
        city: city.trim(),
        district: district.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        items: cart.map((item) => ({
          productId: item.productId,
          name: item.name,
          brand: item.brand,
          sku: item.sku,
          image: item.image,
          size: item.size,
          color: item.color,
          sellingPrice: item.sellingPrice,
          mrp: item.mrp,
          quantity: item.quantity,
        })),
        subtotal: totals.subtotal,
        discountTotal: totals.couponDiscount,
        couponCode: totals.couponApplied && appliedCoupon ? appliedCoupon.code : undefined,
        deliveryCharge: totals.deliveryFee,
        totalAmount: totals.totalAmount,
        paymentMethod: 'WHATSAPP_ORDER',
        paymentStatus: 'Pending',
        status: 'Pending',
        stockDeducted: false,
        orderNotes: orderNotes.trim() || undefined,
      });

      clearCart();
      showToast(
        `Order #${orderNumberDraft} saved as Pending WhatsApp Confirmation.`,
        'success'
      );
      navigate(`/order-confirmation/${orderId}`);
    } catch (err) {
      setFormErrors([
        err instanceof Error
          ? err.message
          : 'WhatsApp was opened, but we could not save a copy of your order in the dashboard.',
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors([]);
    setPaymentFailureMsg(null);

    const productsMap = Object.fromEntries(products.map((p) => [p.id, p]));
    const stockCheck = validateCartStock(cart, productsMap);
    if (!stockCheck.valid) {
      setFormErrors(stockCheck.errors);
      return;
    }

    if (paymentMethod === 'WHATSAPP_ORDER') {
      const waErrors = validateCheckoutForm({
        customerName,
        mobile,
        email: email.trim() || (user ? user.email || '' : 'guest@shoeboxstore.in'),
        deliveryAddress,
        city,
        district,
        state: stateName,
        pinCode,
        paymentMethod: 'WHATSAPP_ORDER',
        onlinePaymentReady,
      });
      if (waErrors.length > 0) {
        setFormErrors(waErrors);
        return;
      }
      await handleSaveWhatsAppOrder();
      return;
    }

    if (!user) {
      showToast('Please sign in first to place an online-paid order.', 'info');
      return;
    }
    if (!user.emailVerified) {
      setFormErrors(['Please verify your email address before placing an online-paid order.']);
      return;
    }

    const checkErrors = validateCheckoutForm({
      customerName,
      mobile,
      email,
      deliveryAddress,
      city,
      district,
      state: stateName,
      pinCode,
      paymentMethod,
      onlinePaymentReady,
    });
    if (checkErrors.length > 0) {
      setFormErrors(checkErrors);
      return;
    }

    setSubmitting(true);
    try {
      // Branch 1: Dynamic Single-Use UPI QR Flow
      if (paymentMethod === 'UPI_QR') {
        await launchDynamicUpiQrFlow(idempotencyKey, orderNumberDraft);
        setSubmitting(false);
        return;
      }

      // Branch 2: Google Pay / PhonePe / Paytm / UPI Apps / Full Razorpay Checkout
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || !window.Razorpay) {
        setPaymentFailureMsg(
          'Unable to load the Razorpay secure payment script. Check your network connection and retry.'
        );
        setSubmitting(false);
        return;
      }

      const intentRes = await fetch(apiUrl('/api/payments/create-intent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          orderNumber: orderNumberDraft,
          amountInr: totals.totalAmount,
          pinCode: pinCode.trim(),
          paymentMethod,
        }),
      });

      const intentParsed = await safeParseJsonResponse<{
        gatewayConfigured?: boolean;
        keyId?: string;
        gatewayOrderId?: string;
        amountPaise?: number;
        currency?: string;
        error?: string;
      }>(intentRes);
      const intentData = intentParsed.data || {};

      if (!intentParsed.ok || !intentData.gatewayOrderId || !intentData.keyId) {
        setPaymentFailureMsg(
          intentData.error ||
            intentParsed.error ||
            'Could not initialize payment session. Please retry.'
        );
        setSubmitting(false);
        return;
      }

      await createPaymentRecord({
        idempotencyKey,
        userId: user.uid,
        customerName: customerName.trim(),
        customerEmail: email.trim(),
        orderNumber: orderNumberDraft,
        amount: totals.totalAmount,
        paymentMethod,
        gatewayOrderId: intentData.gatewayOrderId,
      });

      const isUpiFocused = paymentMethod !== 'ONLINE_GATEWAY';
      const rzpOptions: Record<string, unknown> = {
        key: intentData.keyId,
        amount: intentData.amountPaise,
        currency: intentData.currency || 'INR',
        name: settings.storeName,
        description: `${formatPaymentMethodLabel(paymentMethod)} · Order ${orderNumberDraft}`,
        order_id: intentData.gatewayOrderId,
        prefill: {
          name: customerName.trim(),
          email: email.trim(),
          contact: mobile.trim(),
        },
        notes: {
          orderNumber: orderNumberDraft,
          paymentMethod,
          pinCode: pinCode.trim(),
        },
        theme: {
          color: '#1D4ED8',
        },
        modal: {
          ondismiss: async () => {
            try {
              await updatePaymentRecordStatus(idempotencyKey, {
                status: 'Failed',
                failureReason: 'Checkout modal closed before payment completion.',
              });
            } catch {
              // Ignore record update errors on dismiss
            }
            setPaymentFailureMsg(
              'Payment window was closed before completion. No order was placed—select a payment option or retry.'
            );
            setSubmitting(false);
          },
        },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch(apiUrl('/api/payments/verify'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
                idempotencyKey,
                orderNumber: orderNumberDraft,
                amountInr: totals.totalAmount,
                paymentMethod,
              }),
            });

            const verifyParsed = await safeParseJsonResponse<{
              verified?: boolean;
              gatewayOrderId?: string;
              paymentId?: string;
              receiptSignature?: string;
              error?: string;
            }>(verifyRes);
            const verifyData = verifyParsed.data || {};

            if (!verifyParsed.ok || !verifyData.verified || !verifyData.receiptSignature) {
              await updatePaymentRecordStatus(idempotencyKey, {
                status: 'Failed',
                paymentId: resp.razorpay_payment_id,
                failureReason:
                  verifyData.error || verifyParsed.error || 'Server payment verification failed.',
              });
              setPaymentFailureMsg(
                verifyData.error ||
                  verifyParsed.error ||
                  'Payment verification failed on the server. No order was created.'
              );
              setSubmitting(false);
              return;
            }

            const { orderId } = await finalizeVerifiedOrder({
              idempotencyKey,
              orderNumber: orderNumberDraft,
              gatewayOrderId: verifyData.gatewayOrderId || resp.razorpay_order_id,
              paymentId: verifyData.paymentId || resp.razorpay_payment_id,
              receiptSignature: verifyData.receiptSignature,
              method: paymentMethod,
            });

            showToast(
              `Online payment verified and order ${orderNumberDraft} placed.`,
              'success'
            );
            navigate(`/order-confirmation/${orderId}`);
          } catch (innerErr) {
            const msg =
              innerErr instanceof Error
                ? innerErr.message
                : 'Error finalizing verified order.';
            setPaymentFailureMsg(msg);
          } finally {
            setSubmitting(false);
          }
        },
      };

      if (isUpiFocused) {
        rzpOptions.config = {
          display: {
            blocks: {
              upi: {
                name: `Pay with ${formatPaymentMethodLabel(paymentMethod)}`,
                instruments: [{ method: 'upi' }],
              },
            },
            sequence: ['block.upi'],
            preferences: {
              show_default_blocks: false,
            },
          },
        };
      }

      const rzp = new window.Razorpay(rzpOptions);

      rzp.on('payment.failed', async (failedPayload: unknown) => {
        const reason =
          (failedPayload as { error?: { description?: string } })?.error?.description ||
          'Payment declined by bank or UPI app.';
        try {
          await updatePaymentRecordStatus(idempotencyKey, {
            status: 'Failed',
            failureReason: reason,
          });
        } catch {
          // Ignore update failure
        }
        setPaymentFailureMsg(`Payment failed: ${reason} Please retry with UPI or another method.`);
        setSubmitting(false);
      });

      rzp.open();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start online payment.';
      setPaymentFailureMsg(msg);
      setSubmitting(false);
    }
  };

  const handleQrVerified = useCallback(
    async (res: VerifiedQrResult) => {
      const finalized = await finalizeVerifiedOrder({
        idempotencyKey: res.idempotencyKey,
        orderNumber: res.orderNumber,
        gatewayOrderId: res.gatewayOrderId,
        paymentId: res.paymentId,
        receiptSignature: res.receiptSignature,
        method: 'UPI_QR',
      });
      showToast(
        `UPI payment verified! Order #${res.orderNumber} confirmed.`,
        'success'
      );
      return finalized;
    },
    [finalizeVerifiedOrder, showToast]
  );

  const handleQrExpiredOrFailed = useCallback(
    async (reason: string) => {
      if (!activeQrSession) return;
      try {
        await updatePaymentRecordStatus(activeQrSession.idempotencyKey, {
          status: 'Failed',
          failureReason: reason,
        });
      } catch {
        // Ignore record update failure
      }
    },
    [activeQrSession]
  );

  const handleQrRetryFresh = useCallback(async () => {
    if (activeQrSession) {
      try {
        await fetch(apiUrl('/api/payments/qr-close'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrCodeId: activeQrSession.qrCodeId }),
        });
      } catch {
        // Ignore close errors
      }
    }
    const freshKey = createIdempotencyKey();
    const freshOrderNo = generateOrderNumber();
    setIdempotencyKey(freshKey);
    setOrderNumberDraft(freshOrderNo);
    setPaymentFailureMsg(null);
    await launchDynamicUpiQrFlow(freshKey, freshOrderNo);
  }, [activeQrSession, totals.totalAmount, pinCode, user]);

  const handleQrCancel = useCallback(async () => {
    if (activeQrSession) {
      try {
        await fetch(apiUrl('/api/payments/qr-close'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrCodeId: activeQrSession.qrCodeId }),
        });
        await updatePaymentRecordStatus(activeQrSession.idempotencyKey, {
          status: 'Failed',
          failureReason: 'UPI QR payment cancelled by customer.',
        });
      } catch {
        // Ignore cleanup errors
      }
    }
    setActiveQrSession(null);
    setIdempotencyKey(createIdempotencyKey());
    setOrderNumberDraft(generateOrderNumber());
    setPaymentFailureMsg(
      'UPI QR payment was cancelled before completion. You can select any payment method to retry.'
    );
  }, [activeQrSession]);

  if (cart.length === 0 && !activeQrSession) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#F4F8FF] flex items-center justify-center text-zinc-400">
          <ShoppingBag className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0B1530]">
          Your shopping bag is empty
        </h1>
        <p className="text-sm text-zinc-600">
          Add footwear from our catalogue before proceeding to checkout.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg"
        >
          Browse Shop
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#0B1530]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Continue Shopping</span>
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4 mt-2">
          <h1 className="font-display text-3xl font-bold text-[#0B1530]">
            Complete Your Order
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <MessageCircle className="w-4 h-4" />
            <span>Direct WhatsApp Ordering · India-Wide Delivery</span>
          </span>
        </div>
      </div>

      {!user && (
        <div className="border border-[#DCE7F5] bg-[#F4F8FF] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B1530]">
              Sign in to track orders in your dashboard (Optional for WhatsApp)
            </h2>
            <p className="text-sm text-zinc-600">
              You can order directly on WhatsApp right away, or sign in to save your order in your account and order history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            Continue with Google
          </button>
        </div>
      )}

      {guestWhatsAppSent && (
        <div
          role="status"
          className="border border-emerald-200 bg-emerald-50 text-emerald-950 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Order #{guestWhatsAppSent.orderNumber} ready on WhatsApp</span>
            </p>
            <p className="text-xs text-emerald-900">
              WhatsApp was opened with your complete order message to {settings.whatsappNumber || settings.phone}. Tap the button if it didn&apos;t launch automatically.
            </p>
          </div>
          <a
            href={guestWhatsAppSent.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Re-open WhatsApp</span>
          </a>
        </div>
      )}

      {formErrors.length > 0 && (
        <div
          role="alert"
          className="border border-red-200 bg-red-50 text-red-900 rounded-xl p-4 text-sm space-y-1"
        >
          {formErrors.map((err, i) => (
            <p key={i}>{err}</p>
          ))}
        </div>
      )}

      {paymentFailureMsg && (
        <div
          role="alert"
          className="border border-[#1D4ED8]/40 bg-red-50 text-red-950 rounded-xl p-4 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Online Payment Not Completed</p>
              <p className="text-xs text-red-900 mt-0.5">{paymentFailureMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleStartNewPaymentSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-red-300 text-xs font-semibold text-red-900 rounded-lg hover:bg-red-100 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset Session</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <form
          onSubmit={handlePlaceOrder}
          className="lg:col-span-7 border border-[#DCE7F5] rounded-2xl p-6 sm:p-8 bg-white space-y-6"
        >
          {savedAddresses.length > 0 && (
            <div className="space-y-2 pb-4 border-b border-[#DCE7F5]">
              <p className="text-xs font-semibold text-zinc-700">Use a Saved Address</p>
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => handleSelectSavedAddress(addr)}
                    className="px-3 py-2 text-xs border border-[#DCE7F5] hover:border-[#1D4ED8] rounded-lg text-left"
                  >
                    <span className="font-semibold text-[#0B1530]">{addr.label}</span>
                    <span className="text-zinc-500">
                      {' '}
                      · {addr.city || addr.district} ({addr.pinCode})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B1530]">
                India-Wide Delivery Details
              </h2>
              <span className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                Country: India
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Full Name
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="chk-mobile" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Mobile Number
                </label>
                <input
                  id="chk-mobile"
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit Indian mobile number"
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="chk-email" className="block text-xs font-semibold text-zinc-700 mb-1">
                Email Address
              </label>
              <input
                id="chk-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="chk-address" className="block text-xs font-semibold text-zinc-700 mb-1">
                Complete Street Address
              </label>
              <textarea
                id="chk-address"
                rows={2}
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House / Building no., street, landmark"
                className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-city" className="block text-xs font-semibold text-zinc-700 mb-1">
                  City / Town
                </label>
                <input
                  id="chk-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Kupwara, Srinagar, Delhi"
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="chk-district" className="block text-xs font-semibold text-zinc-700 mb-1">
                  District
                </label>
                <input
                  id="chk-district"
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="e.g. Kupwara"
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="chk-state" className="block text-xs font-semibold text-zinc-700 mb-1">
                  State / UT
                </label>
                <input
                  id="chk-state"
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="e.g. Jammu & Kashmir"
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="chk-pin" className="block text-xs font-semibold text-zinc-700 mb-1">
                  6-Digit Indian PIN Code
                </label>
                <input
                  id="chk-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="e.g. 193222"
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                />
                {pinCode.length === 6 && (
                  <p
                    className={`text-[11px] mt-1 ${
                      isValidIndianPinCode(pinCode) ? 'text-emerald-700' : 'text-[#1D4ED8]'
                    }`}
                  >
                    {pinZone
                      ? `Serviceable: ${pinZone}`
                      : 'Invalid Indian PIN code (first digit must be 1–9).'}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="chk-notes" className="block text-xs font-semibold text-zinc-700 mb-1">
                Order Notes (Optional)
              </label>
              <textarea
                id="chk-notes"
                rows={2}
                maxLength={500}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Any sizing note, landmark, or delivery instruction..."
                className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {/* Direct WhatsApp Ordering & Optional Verified Online Payments (Zero COD) */}
          <div className="space-y-3 pt-4 border-t border-[#DCE7F5]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#0B1530]">
                Order Method
              </h2>
              <span className="text-[11px] font-semibold text-zinc-500">
                WhatsApp Direct{onlinePaymentReady ? ' or Online Payment' : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`sm:col-span-2 flex items-start gap-3 p-4 border rounded-xl transition-colors cursor-pointer ${
                  paymentMethod === 'WHATSAPP_ORDER'
                    ? 'border-[#16A34A] bg-emerald-50/70'
                    : 'border-[#DCE7F5] hover:border-zinc-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="WHATSAPP_ORDER"
                  checked={paymentMethod === 'WHATSAPP_ORDER'}
                  onChange={() => setPaymentMethod('WHATSAPP_ORDER')}
                  className="mt-1 accent-[#16A34A]"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span className="text-sm font-semibold text-[#0B1530]">
                      Order on WhatsApp
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-[#16A34A] text-white px-2 py-0.5 rounded">
                      Direct
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-0.5 leading-relaxed">
                    Opens WhatsApp ({settings.whatsappNumber || settings.phone}) with your complete order details pre-filled. Orders stay Pending Confirmation until our store replies.
                  </p>
                </div>
              </label>

              {visiblePaymentOptions.map((opt) => {
                const selected = paymentMethod === opt.id;
                const isWide = opt.id === 'UPI_QR' || opt.id === 'ONLINE_GATEWAY';
                return (
                  <label
                    key={opt.id}
                    className={`${isWide ? 'sm:col-span-2' : ''} flex items-start gap-3 p-4 border rounded-xl transition-colors ${
                      onlinePaymentReady
                        ? selected
                          ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 cursor-pointer'
                          : 'border-[#DCE7F5] hover:border-zinc-300 cursor-pointer'
                        : 'border-[#DCE7F5] bg-[#F4F8FF] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={opt.id}
                      checked={selected}
                      disabled={!onlinePaymentReady}
                      onChange={() => setPaymentMethod(opt.id)}
                      className="mt-1 accent-[#1D4ED8]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {opt.icon === 'qr' && (
                          <QrCode className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                        )}
                        {opt.icon === 'upi' && (
                          <Smartphone className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                        )}
                        {opt.icon === 'card' && (
                          <CreditCard className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                        )}
                        <span className="text-sm font-semibold text-[#0B1530]">
                          {opt.title}
                        </span>
                        {opt.badge && (
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-[#1D4ED8] text-white px-2 py-0.5 rounded">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5 leading-relaxed">
                        {opt.subtitle}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            {!gatewayStatus.loading && !gatewayStatus.gatewayConfigured && (
              <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  Online card/UPI gateway is currently paused. Complete your order directly on WhatsApp above.
                </span>
              </p>
            )}
          </div>

          {paymentMethod === 'WHATSAPP_ORDER' ? (
            isWhatsAppReadyToLaunch && !submitting ? (
              <a
                href={liveWhatsAppOrderUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void handleSaveWhatsAppOrder();
                }}
                className="w-full min-h-[48px] py-3.5 px-6 bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Confirm Order on WhatsApp · {formatCurrency(totals.totalAmount)}</span>
              </a>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3.5 px-6 bg-[#16A34A] hover:bg-[#15803D] disabled:bg-zinc-200 disabled:text-zinc-700 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>
                  {submitting
                    ? 'Saving Order...'
                    : `Confirm Order on WhatsApp · ${formatCurrency(totals.totalAmount)}`}
                </span>
              </button>
            )
          ) : (
            <button
              type="submit"
              disabled={submitting || !user || !onlinePaymentReady}
              className="w-full min-h-[48px] py-3.5 px-6 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:bg-zinc-200 disabled:text-zinc-700 disabled:border disabled:border-zinc-300 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
            >
              {paymentMethod === 'UPI_QR' ? (
                <QrCode className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? paymentMethod === 'UPI_QR'
                    ? 'Generating Dynamic UPI QR...'
                    : 'Verifying Payment...'
                  : !onlinePaymentReady
                    ? 'Online Gateway Setup Required'
                    : !user
                      ? `Sign In Above to Pay · ${formatCurrency(totals.totalAmount)}`
                      : paymentMethod === 'UPI_QR'
                        ? `Generate UPI QR & Pay · ${formatCurrency(totals.totalAmount)}`
                        : `Pay with ${formatPaymentMethodLabel(paymentMethod)} · ${formatCurrency(totals.totalAmount)}`}
              </span>
            </button>
          )}
        </form>

        {/* Order Summary Sidebar */}
        <aside className="lg:col-span-5 border border-[#DCE7F5] rounded-2xl p-6 sm:p-8 bg-[#F4F8FF] space-y-6">
          <h2 className="font-display text-lg font-bold text-[#0B1530]">Order Summary</h2>

          <div className="space-y-3 divide-y divide-[#DCE7F5]">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.size}-${item.color}`}
                className="flex items-center gap-3 pt-3 first:pt-0"
              >
                <div className="w-14 h-14 rounded-lg bg-white border border-[#DCE7F5] overflow-hidden shrink-0">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0B1530] truncate">{item.name}</p>
                  <p className="text-xs text-zinc-500">
                    Size UK {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-[#0B1530]">
                  {formatCurrency(item.sellingPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {/* Coupon Box */}
          <div className="pt-4 border-t border-[#DCE7F5] space-y-2">
            <label htmlFor="coupon-input" className="block text-xs font-semibold text-zinc-700">
              Discount Coupon Code
            </label>
            <div className="flex gap-2">
              <input
                id="coupon-input"
                type="text"
                value={couponCodeInput}
                onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter code"
                className="flex-1 px-3 py-2 bg-white border border-[#DCE7F5] rounded-lg text-sm uppercase font-mono focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 bg-[#0B1530] text-white text-xs font-semibold rounded-lg hover:bg-zinc-800 inline-flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Apply</span>
              </button>
            </div>
            {(couponFeedback || totals.couponError) && (
              <p className="text-xs text-[#1D4ED8]">
                {couponFeedback || totals.couponError}
              </p>
            )}
            {totals.couponApplied && appliedCoupon && (
              <p className="text-xs text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Coupon {appliedCoupon.code} applied.</span>
              </p>
            )}
          </div>

          <div className="space-y-2 pt-4 border-t border-[#DCE7F5] text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(totals.subtotal)}</span>
            </div>
            {totals.couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Coupon Discount</span>
                <span className="tabular-nums">-{formatCurrency(totals.couponDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-zinc-600">
              <span>India-Wide Delivery</span>
              <span className="tabular-nums">
                {totals.deliveryFee === 0 ? 'Free' : formatCurrency(totals.deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between font-bold text-base text-[#0B1530] pt-3 border-t border-[#DCE7F5]">
              <span>Order Total</span>
              <span className="tabular-nums">{formatCurrency(totals.totalAmount)}</span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#DCE7F5] text-xs text-zinc-600 flex items-start gap-2">
            <Truck className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
            <span>
              Ships across India.{' '}
              <Link to="/shipping" className="text-[#1D4ED8] font-semibold hover:underline">
                View shipping details
              </Link>
              .
            </span>
          </div>
        </aside>
      </div>

      {/* Dedicated Dynamic UPI QR Payment Screen */}
      {activeQrSession && (
        <DynamicUpiQrScreen
          session={activeQrSession}
          logoUrl={settings.logoUrl}
          storeName={settings.storeName}
          onVerified={handleQrVerified}
          onExpiredOrFailed={(reason) => void handleQrExpiredOrFailed(reason)}
          onRetryFreshQr={handleQrRetryFresh}
          onCancel={handleQrCancel}
          onDoneNavigate={(orderId) => {
            setActiveQrSession(null);
            navigate(`/order-confirmation/${orderId}`);
          }}
        />
      )}
    </main>
  );
}

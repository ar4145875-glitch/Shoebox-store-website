import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { apiUrl } from '../utils/apiUrl';
import { formatCurrency } from '../utils/commerce';
import { safeParseJsonResponse } from '../utils/safeFetchJson';

export interface ActiveQrSession {
  idempotencyKey: string;
  orderNumber: string;
  gatewayOrderId: string;
  qrCodeId: string;
  qrImageUrl: string;
  qrProxyUrl: string;
  amountInr: number;
  expiresAtMs: number;
}

export interface VerifiedQrResult {
  idempotencyKey: string;
  orderNumber: string;
  gatewayOrderId: string;
  qrCodeId: string;
  paymentId: string;
  receiptSignature: string;
}

interface DynamicUpiQrScreenProps {
  session: ActiveQrSession;
  logoUrl: string;
  storeName: string;
  onVerified: (result: VerifiedQrResult) => Promise<{ orderId: string; orderNumber: string }>;
  onExpiredOrFailed: (reason: string, isExpired: boolean) => void;
  onRetryFreshQr: () => Promise<void>;
  onCancel: () => Promise<void>;
  onDoneNavigate: (orderId: string) => void;
}

type QrScreenState = 'Pending' | 'Finalizing' | 'Successful' | 'Expired' | 'Failed';

export function DynamicUpiQrScreen({
  session,
  logoUrl,
  storeName,
  onVerified,
  onExpiredOrFailed,
  onRetryFreshQr,
  onCancel,
  onDoneNavigate,
}: DynamicUpiQrScreenProps) {
  const [status, setStatus] = useState<QrScreenState>('Pending');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Waiting for UPI payment confirmation...'
  );
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.max(0, Math.floor((session.expiresAtMs - Date.now()) / 1000))
  );
  const [checkingNow, setCheckingNow] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const resolvedProxyUrl = session.qrProxyUrl ? apiUrl(session.qrProxyUrl) : '';
  const [imgSrc, setImgSrc] = useState<string>(resolvedProxyUrl || session.qrImageUrl);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const [verifiedSummary, setVerifiedSummary] = useState<{
    orderId: string;
    orderNumber: string;
    paymentId: string;
  } | null>(null);

  useEffect(() => {
    setStatus('Pending');
    setStatusMessage('Waiting for UPI payment confirmation...');
    setRemainingSec(Math.max(0, Math.floor((session.expiresAtMs - Date.now()) / 1000)));
    setImgSrc((session.qrProxyUrl ? apiUrl(session.qrProxyUrl) : '') || session.qrImageUrl);
    setImgLoadFailed(false);
    setVerifiedSummary(null);
  }, [session]);

  // Countdown timer
  useEffect(() => {
    if (status !== 'Pending') return;
    const timer = window.setInterval(() => {
      const next = Math.max(0, Math.floor((session.expiresAtMs - Date.now()) / 1000));
      setRemainingSec(next);
      if (next <= 0) {
        setStatus('Expired');
        setStatusMessage('This UPI QR code expired. Generate a fresh QR code to retry.');
        onExpiredOrFailed('Dynamic UPI QR code expired before payment.', true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session.expiresAtMs, status, onExpiredOrFailed]);

  const checkStatusOnce = useCallback(async () => {
    if (status !== 'Pending') return;
    setCheckingNow(true);
    try {
      const res = await fetch(
        apiUrl(`/api/payments/qr-status/${encodeURIComponent(session.qrCodeId)}`)
      );
      const parsed = await safeParseJsonResponse<{
        status?: 'Pending' | 'Successful' | 'Failed' | 'Expired';
        verified?: boolean;
        paymentId?: string;
        receiptSignature?: string;
        gatewayOrderId?: string;
        error?: string;
      }>(res);
      if (!parsed.isJson || !parsed.data) {
        return;
      }
      const data = parsed.data;

      if (data.status === 'Successful' && data.verified && data.paymentId && data.receiptSignature) {
        setStatus('Finalizing');
        setStatusMessage('Payment verified! Confirming your SHOE BOX order...');
        const finalized = await onVerified({
          idempotencyKey: session.idempotencyKey,
          orderNumber: session.orderNumber,
          gatewayOrderId: data.gatewayOrderId || session.gatewayOrderId,
          qrCodeId: session.qrCodeId,
          paymentId: data.paymentId,
          receiptSignature: data.receiptSignature,
        });
        setVerifiedSummary({
          orderId: finalized.orderId,
          orderNumber: finalized.orderNumber,
          paymentId: data.paymentId,
        });
        setStatus('Successful');
        setStatusMessage('Payment verified and order confirmed.');
        return;
      }

      if (data.status === 'Expired') {
        const msg = data.error || 'This UPI QR code has expired. Generate a new QR code to continue.';
        setStatus('Expired');
        setStatusMessage(msg);
        onExpiredOrFailed(msg, true);
        return;
      }

      if (data.status === 'Failed') {
        const msg = data.error || 'Payment failed or was declined. Please retry with a fresh QR code.';
        setStatus('Failed');
        setStatusMessage(msg);
        onExpiredOrFailed(msg, false);
      }
    } catch {
      // Transient polling error; keep waiting unless timer elapsed
    } finally {
      setCheckingNow(false);
    }
  }, [status, session, onVerified, onExpiredOrFailed]);

  // Automatic polling every 3s while QR is active
  useEffect(() => {
    if (status !== 'Pending') return;
    const poller = window.setInterval(() => {
      void checkStatusOnce();
    }, 3000);
    return () => window.clearInterval(poller);
  }, [status, checkStatusOnce]);

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetryFreshQr();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Complete your UPI QR payment"
      className="fixed inset-0 z-50 bg-[#0B1530]/80 backdrop-blur-xs overflow-y-auto p-4 sm:p-6"
    >
      <div className="min-h-full flex items-center justify-center">
        <div className="w-full max-w-xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#DCE7F5]">
        {/* Royal Blue Header */}
        <div className="bg-gradient-to-r from-[#1D4ED8] to-[#1E3A8A] text-white px-6 py-5 flex items-center justify-between gap-4">
          <div className="bg-white rounded-xl px-2.5 py-1 shadow-xs">
            <BrandLogo logoUrl={logoUrl} storeName={storeName} size="sm" />
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-3 py-1.5 rounded-lg">
              <Lock className="w-3.5 h-3.5" />
              <span>Razorpay UPI</span>
            </span>
            {status !== 'Successful' && status !== 'Finalizing' && (
              <button
                type="button"
                onClick={() => void onCancel()}
                aria-label="Cancel UPI QR payment"
                className="p-1.5 rounded-lg hover:bg-white/15 text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Success View */}
        {status === 'Successful' && verifiedSummary ? (
          <div className="p-8 text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#1D4ED8]">
                Verified UPI Payment
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1530]">
                PAYMENT SUCCESSFUL
              </h2>
              <p className="text-sm text-zinc-600">
                Your payment has been cryptographically verified and your SHOE BOX order is confirmed.
              </p>
            </div>

            <div className="bg-[#F4F8FF] border border-[#DCE7F5] rounded-2xl p-5 text-left space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-500">Order Reference</span>
                <span className="font-mono font-bold text-[#0B1530]">
                  #{verifiedSummary.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Transaction ID</span>
                <span className="font-mono font-semibold text-[#0B1530]">
                  {verifiedSummary.paymentId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Amount Paid</span>
                <span className="font-bold tabular-nums text-emerald-700">
                  {formatCurrency(session.amountInr)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDoneNavigate(verifiedSummary.orderId)}
              className="w-full py-3.5 px-6 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-semibold rounded-xl transition-colors"
            >
              View Order Confirmation
            </button>
          </div>
        ) : (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-1.5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0B1530]">
                COMPLETE YOUR PAYMENT
              </h2>
              <p className="text-sm text-zinc-600">
                Scan the QR code using your preferred UPI application.
              </p>
            </div>

            {/* Amount & Reference Strip */}
            <div className="grid grid-cols-2 gap-3 bg-[#F4F8FF] border border-[#DCE7F5] rounded-2xl p-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Payable Amount
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-[#1D4ED8] mt-0.5">
                  {formatCurrency(session.amountInr)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Order Reference
                </p>
                <p className="font-mono text-sm font-bold text-[#0B1530] mt-1">
                  #{session.orderNumber}
                </p>
                <p className="text-[11px] text-zinc-500 font-mono">
                  QR: {session.qrCodeId}
                </p>
              </div>
            </div>

            {/* Dynamic QR Frame */}
            <div className="flex flex-col items-center justify-center space-y-4">
              {status === 'Pending' || status === 'Finalizing' ? (
                <div className="relative p-4 bg-white border-2 border-[#1D4ED8]/25 rounded-2xl shadow-sm">
                  {!imgLoadFailed ? (
                    <img
                      src={imgSrc}
                      alt={`Dynamic UPI QR Code for Order ${session.orderNumber}`}
                      referrerPolicy="no-referrer"
                      onError={() => {
                        if (imgSrc !== session.qrImageUrl && session.qrImageUrl) {
                          setImgSrc(session.qrImageUrl);
                        } else {
                          setImgLoadFailed(true);
                        }
                      }}
                      className="w-60 h-60 sm:w-64 sm:h-64 object-contain mx-auto"
                    />
                  ) : (
                    <div className="w-60 h-60 flex flex-col items-center justify-center text-center p-4 bg-[#F4F8FF] rounded-xl space-y-2">
                      <QrCode className="w-10 h-10 text-[#1D4ED8]" />
                      <p className="text-xs text-zinc-600">
                        Preview blocked by browser. Open the official Razorpay QR directly:
                      </p>
                      <a
                        href={session.qrImageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg"
                      >
                        Open Official Razorpay QR
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full p-6 rounded-2xl bg-red-50 border border-[#1D4ED8]/30 text-center space-y-3">
                  <AlertCircle className="w-10 h-10 text-[#1D4ED8] mx-auto" />
                  <p className="font-display text-lg font-bold text-[#0B1530]">
                    {status === 'Expired' ? 'QR Code Expired' : 'Payment Failed'}
                  </p>
                  <p className="text-xs text-red-900 max-w-sm mx-auto">{statusMessage}</p>
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={() => void handleRetry()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg"
                  >
                    <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
                    <span>{retrying ? 'Generating Fresh QR...' : 'Generate Fresh QR Code'}</span>
                  </button>
                </div>
              )}

              {/* Supported UPI Apps Strip */}
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-zinc-600">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F4F8FF] border border-[#DCE7F5] rounded-md">
                  <Smartphone className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Google Pay
                </span>
                <span className="px-2.5 py-1 bg-[#F4F8FF] border border-[#DCE7F5] rounded-md">
                  PhonePe
                </span>
                <span className="px-2.5 py-1 bg-[#F4F8FF] border border-[#DCE7F5] rounded-md">
                  Paytm
                </span>
                <span className="px-2.5 py-1 bg-[#F4F8FF] border border-[#DCE7F5] rounded-md">
                  BHIM / Any UPI App
                </span>
              </div>
            </div>

            {/* Live Pending Status & Timer */}
            {(status === 'Pending' || status === 'Finalizing') && (
              <div className="border border-[#DCE7F5] bg-[#F4F8FF] rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1530]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                    <span>{statusMessage}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#1D4ED8] tabular-nums shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {mins}:{secs}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Open your UPI app, scan the QR and complete payment for{' '}
                  <strong>{formatCurrency(session.amountInr)}</strong>. Do not close this screen until confirmation appears.
                </p>
              </div>
            )}

            {/* Controls */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              {status === 'Pending' && (
                <button
                  type="button"
                  disabled={checkingNow}
                  onClick={() => void checkStatusOnce()}
                  className="flex-1 py-3 px-4 bg-[#0B1530] hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{checkingNow ? 'Checking Gateway...' : 'Refresh Payment Status'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={status === 'Finalizing'}
                onClick={() => void onCancel()}
                className="py-3 px-5 border border-[#DCE7F5] hover:bg-[#F4F8FF] text-[#0B1530] text-xs font-semibold rounded-xl transition-colors"
              >
                {status === 'Pending' ? 'Cancel & Switch Method' : 'Back to Checkout'}
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

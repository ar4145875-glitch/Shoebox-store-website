import crypto from 'node:crypto';

export const ALLOWED_ONLINE_METHODS = [
  'UPI_QR',
  'UPI_GPAY',
  'UPI_PHONEPE',
  'UPI_PAYTM',
  'UPI_OTHER',
  'UPI_ONLINE',
  'ONLINE_GATEWAY',
] as const;

export type AllowedOnlineMethod = (typeof ALLOWED_ONLINE_METHODS)[number];

export type PaymentTransactionStatus = 'Pending' | 'Successful' | 'Failed' | 'Refunded';

const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;

export function isValidIndianPinCode(pinCode: string): boolean {
  return INDIAN_PIN_REGEX.test(pinCode.trim());
}

export function getIndianPostalZone(pinCode: string): string | null {
  const clean = pinCode.trim();
  if (!isValidIndianPinCode(clean)) return null;
  const firstDigit = clean[0];
  const zones: Record<string, string> = {
    '1': 'North India (Delhi, Haryana, Punjab, Himachal Pradesh, J&K, Ladakh, Chandigarh)',
    '2': 'North India (Uttar Pradesh, Uttarakhand)',
    '3': 'West India (Rajasthan, Gujarat, Daman & Diu, Dadra & Nagar Haveli)',
    '4': 'West & Central India (Maharashtra, Goa, Madhya Pradesh, Chhattisgarh)',
    '5': 'South India (Andhra Pradesh, Telangana, Karnataka)',
    '6': 'South India (Tamil Nadu, Kerala, Puducherry, Lakshadweep)',
    '7': 'East & Northeast India (West Bengal, Odisha, Assam, NE States, A&N Islands)',
    '8': 'East India (Bihar, Jharkhand)',
    '9': 'Army Postal Service (APS)',
  };
  return zones[firstDigit] || 'India';
}

export function validatePaymentMethodPolicy(method: unknown): {
  valid: boolean;
  normalized?: AllowedOnlineMethod;
  error?: string;
} {
  if (typeof method !== 'string') {
    return { valid: false, error: 'Payment method is required.' };
  }
  const normalized = method.trim().toUpperCase();
  if (normalized === 'COD' || normalized.includes('CASH')) {
    return {
      valid: false,
      error:
        'Cash on Delivery is not available at SHOE BOX. Only verified online payments are accepted.',
    };
  }
  if (!(ALLOWED_ONLINE_METHODS as readonly string[]).includes(normalized)) {
    return {
      valid: false,
      error: 'Unsupported payment method. Please complete payment via UPI or Online Gateway.',
    };
  }
  return { valid: true, normalized: normalized as AllowedOnlineMethod };
}

function safeTimingEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || !normB || normA.length !== normB.length) return false;
  if (!/^[0-9a-f]+$/.test(normA) || !/^[0-9a-f]+$/.test(normB)) return false;
  return crypto.timingSafeEqual(Buffer.from(normA, 'hex'), Buffer.from(normB, 'hex'));
}

export function verifyRazorpayPaymentSignature(input: {
  gatewayOrderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  if (
    !input.gatewayOrderId ||
    !input.paymentId ||
    !input.signature ||
    !input.keySecret
  ) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', input.keySecret)
    .update(`${input.gatewayOrderId}|${input.paymentId}`)
    .digest('hex');
  return safeTimingEqualHex(expected, input.signature);
}

export function verifyRazorpayWebhookSignature(input: {
  rawBody: Buffer | string;
  signature: string;
  webhookSecret: string;
}): boolean {
  if (!input.rawBody || !input.signature || !input.webhookSecret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', input.webhookSecret)
    .update(input.rawBody)
    .digest('hex');
  return safeTimingEqualHex(expected, input.signature);
}

export function createSignedPaymentReceipt(input: {
  idempotencyKey: string;
  orderNumber: string;
  gatewayOrderId: string;
  paymentId: string;
  amountInr: number;
  signingSecret: string;
}): string {
  const canonical = [
    input.idempotencyKey,
    input.orderNumber,
    input.gatewayOrderId,
    input.paymentId,
    String(Math.round(input.amountInr)),
  ].join('|');
  return crypto
    .createHmac('sha256', input.signingSecret)
    .update(canonical)
    .digest('hex');
}

export function verifySignedPaymentReceipt(input: {
  idempotencyKey: string;
  orderNumber: string;
  gatewayOrderId: string;
  paymentId: string;
  amountInr: number;
  receiptSignature: string;
  signingSecret: string;
}): boolean {
  if (!input.receiptSignature || !input.signingSecret) return false;
  const expected = createSignedPaymentReceipt(input);
  return safeTimingEqualHex(expected, input.receiptSignature);
}

export interface GatewayPaymentEntity {
  id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  order_id?: string;
  qr_code_id?: string;
  method?: string;
  captured?: boolean;
  error_description?: string;
}

export interface GatewayQrEntity {
  id?: string;
  status?: string;
  type?: string;
  usage?: string;
  fixed_amount?: boolean;
  payment_amount?: number;
  payments_amount_received?: number;
  payments_count_received?: number;
  close_by?: number;
  close_reason?: string;
  image_url?: string;
}

export function verifyGatewayPaymentMatch(input: {
  gatewayPayment: GatewayPaymentEntity | null | undefined;
  expectedAmountPaise: number;
  expectedGatewayOrderId?: string;
}): { valid: boolean; paymentId?: string; error?: string } {
  const payment = input.gatewayPayment;
  if (!payment || !payment.id) {
    return { valid: false, error: 'Payment record could not be retrieved from gateway.' };
  }
  const status = String(payment.status || '').toLowerCase();
  if (status !== 'captured' && status !== 'authorized') {
    return {
      valid: false,
      error: payment.error_description || `Payment is not captured (status: ${status || 'unknown'}).`,
    };
  }
  if (String(payment.currency || '').toUpperCase() !== 'INR') {
    return { valid: false, error: 'Payment currency mismatch (expected INR).' };
  }
  if (Math.round(Number(payment.amount)) !== Math.round(input.expectedAmountPaise)) {
    return {
      valid: false,
      error: 'Paid amount does not match the exact order payable amount.',
    };
  }
  if (
    input.expectedGatewayOrderId &&
    payment.order_id &&
    payment.order_id !== input.expectedGatewayOrderId
  ) {
    return {
      valid: false,
      error: 'Payment order ID mismatch detected.',
    };
  }
  return { valid: true, paymentId: payment.id };
}

export function evaluateQrPaymentState(input: {
  qrRecord: GatewayQrEntity | null | undefined;
  payments: GatewayPaymentEntity[];
  expectedQrCodeId: string;
  expectedAmountPaise: number;
  nowEpochSec?: number;
}): {
  status: 'Pending' | 'Successful' | 'Failed' | 'Expired';
  verified: boolean;
  paymentId?: string;
  error?: string;
} {
  const qr = input.qrRecord;
  const nowSec = input.nowEpochSec ?? Math.floor(Date.now() / 1000);

  if (!qr || (qr.id && qr.id !== input.expectedQrCodeId)) {
    return {
      status: 'Failed',
      verified: false,
      error: 'Dynamic QR code record mismatch.',
    };
  }

  // First inspect captured payments associated with this QR code
  const captured = input.payments.find(
    (p) => String(p.status || '').toLowerCase() === 'captured' || p.captured === true
  );
  if (captured) {
    if (captured.qr_code_id && captured.qr_code_id !== input.expectedQrCodeId) {
      return {
        status: 'Failed',
        verified: false,
        error: 'Payment belongs to a different QR code session.',
      };
    }
    const match = verifyGatewayPaymentMatch({
      gatewayPayment: { ...captured, status: 'captured' },
      expectedAmountPaise: input.expectedAmountPaise,
    });
    if (!match.valid || !match.paymentId) {
      return {
        status: 'Failed',
        verified: false,
        error: match.error || 'UPI QR payment validation failed.',
      };
    }
    return {
      status: 'Successful',
      verified: true,
      paymentId: match.paymentId,
    };
  }

  // Next check explicit failed attempts if QR closed or no active payment succeeded
  const failedAttempt = input.payments.find(
    (p) => String(p.status || '').toLowerCase() === 'failed'
  );
  if (failedAttempt && String(qr.status || '').toLowerCase() === 'closed') {
    return {
      status: 'Failed',
      verified: false,
      paymentId: failedAttempt.id,
      error:
        failedAttempt.error_description ||
        'UPI payment was cancelled or failed. Generate a fresh QR code to retry.',
    };
  }

  const qrStatus = String(qr.status || '').toLowerCase();
  const isClosedUnpaid = qrStatus === 'closed' && Number(qr.payments_count_received || 0) === 0;
  const isPastExpiry = typeof qr.close_by === 'number' && qr.close_by > 0 && nowSec > qr.close_by;

  if (isClosedUnpaid || isPastExpiry) {
    return {
      status: 'Expired',
      verified: false,
      error:
        qr.close_reason === 'on_demand'
          ? 'This UPI QR code was cancelled. Generate a new QR code to continue.'
          : 'This UPI QR code has expired. Generate a fresh QR code to pay.',
    };
  }

  if (failedAttempt) {
    return {
      status: 'Failed',
      verified: false,
      paymentId: failedAttempt.id,
      error:
        failedAttempt.error_description ||
        'Previous UPI payment attempt failed. You can retry with a fresh QR code.',
    };
  }

  return {
    status: 'Pending',
    verified: false,
  };
}

export function canTransitionTransactionStatus(input: {
  currentStatus: PaymentTransactionStatus;
  nextStatus: PaymentTransactionStatus;
  hasVerifiedReceipt: boolean;
  hasPaymentId: boolean;
  hasRefundId?: boolean;
}): { allowed: boolean; error?: string } {
  if (input.nextStatus === 'Successful') {
    if (!input.hasPaymentId || !input.hasVerifiedReceipt) {
      return {
        allowed: false,
        error:
          'Unverified transactions cannot be marked Successful or Paid without cryptographic Razorpay verification.',
      };
    }
    if (input.currentStatus === 'Refunded') {
      return {
        allowed: false,
        error: 'Refunded transactions cannot transition back to Successful.',
      };
    }
    return { allowed: true };
  }

  if (input.nextStatus === 'Refunded') {
    if (input.currentStatus !== 'Successful') {
      return {
        allowed: false,
        error: 'Only verified Successful payments can be refunded.',
      };
    }
    if (!input.hasRefundId) {
      return {
        allowed: false,
        error: 'Gateway refund ID is required before marking a payment Refunded.',
      };
    }
    return { allowed: true };
  }

  if (input.currentStatus === 'Successful' || input.currentStatus === 'Refunded') {
    return {
      allowed: false,
      error: `Verified transaction in ${input.currentStatus} state cannot be downgraded to ${input.nextStatus}.`,
    };
  }

  return { allowed: true };
}

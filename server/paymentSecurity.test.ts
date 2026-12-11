import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  canTransitionTransactionStatus,
  createSignedPaymentReceipt,
  evaluateQrPaymentState,
  getIndianPostalZone,
  isValidIndianPinCode,
  validatePaymentMethodPolicy,
  verifyGatewayPaymentMatch,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  verifySignedPaymentReceipt,
} from './paymentSecurity.ts';

test('Indian 6-digit PIN code validation and regional mapping reject malformed codes', () => {
  assert.equal(isValidIndianPinCode('193222'), true); // Kupwara, J&K
  assert.equal(isValidIndianPinCode('110001'), true);
  assert.equal(isValidIndianPinCode('012345'), false); // Cannot start with 0
  assert.equal(isValidIndianPinCode('19322'), false);  // Too short
  assert.equal(isValidIndianPinCode('1932221'), false); // Too long
  assert.equal(isValidIndianPinCode('19A222'), false);  // Letters disallowed
  assert.ok(getIndianPostalZone('193222')?.includes('J&K'));
  assert.equal(getIndianPostalZone('000000'), null);
});

test('payment policy strictly rejects COD and allows all supported UPI & Razorpay online methods', () => {
  assert.equal(validatePaymentMethodPolicy('COD').valid, false);
  assert.equal(validatePaymentMethodPolicy('Cash on Delivery').valid, false);
  assert.equal(validatePaymentMethodPolicy('UPI_QR').valid, true);
  assert.equal(validatePaymentMethodPolicy('UPI_GPAY').valid, true);
  assert.equal(validatePaymentMethodPolicy('UPI_PHONEPE').valid, true);
  assert.equal(validatePaymentMethodPolicy('UPI_PAYTM').valid, true);
  assert.equal(validatePaymentMethodPolicy('UPI_OTHER').valid, true);
  assert.equal(validatePaymentMethodPolicy('UPI_ONLINE').valid, true);
  assert.equal(validatePaymentMethodPolicy('ONLINE_GATEWAY').valid, true);
});

test('Razorpay payment signature verification passes valid HMAC and rejects forged signatures', () => {
  const secret = 'rzp_test_secret_12345';
  const orderId = 'order_test_001';
  const paymentId = 'pay_test_999';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpayPaymentSignature({
      gatewayOrderId: orderId,
      paymentId,
      signature: validSig,
      keySecret: secret,
    }),
    true
  );

  assert.equal(
    verifyRazorpayPaymentSignature({
      gatewayOrderId: orderId,
      paymentId,
      signature: validSig.replace(/^./, validSig[0] === 'a' ? 'b' : 'a'),
      keySecret: secret,
    }),
    false
  );
});

test('Razorpay webhook HMAC verification rejects tampered raw payloads including qr_code.credited', () => {
  const webhookSecret = 'whsec_test_987';
  const rawBody = Buffer.from(
    JSON.stringify({
      event: 'qr_code.credited',
      payload: {
        qr_code: { entity: { id: 'qr_123', status: 'closed', payment_amount: 249900 } },
        payment: { entity: { id: 'pay_999', amount: 249900, currency: 'INR', status: 'captured' } },
      },
    })
  );
  const sig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody, signature: sig, webhookSecret }),
    true
  );
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: Buffer.from(JSON.stringify({ event: 'qr_code.credited', payload: { amount: 100 } })),
      signature: sig,
      webhookSecret,
    }),
    false
  );
});

test('signed payment receipt prevents amount or orderNumber tampering', () => {
  const signingSecret = 'server_hmac_secret';
  const receiptSignature = createSignedPaymentReceipt({
    idempotencyKey: 'idem_abc_123456',
    orderNumber: 'SB-261210-ABCD',
    gatewayOrderId: 'order_123',
    paymentId: 'pay_456',
    amountInr: 2499,
    signingSecret,
  });

  assert.equal(
    verifySignedPaymentReceipt({
      idempotencyKey: 'idem_abc_123456',
      orderNumber: 'SB-261210-ABCD',
      gatewayOrderId: 'order_123',
      paymentId: 'pay_456',
      amountInr: 2499,
      receiptSignature,
      signingSecret,
    }),
    true
  );

  assert.equal(
    verifySignedPaymentReceipt({
      idempotencyKey: 'idem_abc_123456',
      orderNumber: 'SB-261210-ABCD',
      gatewayOrderId: 'order_123',
      paymentId: 'pay_456',
      amountInr: 1,
      receiptSignature,
      signingSecret,
    }),
    false
  );
});

test('gateway payment verification enforces exact INR amount, captured status, and order ID match', () => {
  assert.equal(
    verifyGatewayPaymentMatch({
      gatewayPayment: {
        id: 'pay_valid',
        amount: 249900,
        currency: 'INR',
        status: 'captured',
        order_id: 'order_abc',
      },
      expectedAmountPaise: 249900,
      expectedGatewayOrderId: 'order_abc',
    }).valid,
    true
  );

  // Short-pay amount mismatch must fail
  assert.equal(
    verifyGatewayPaymentMatch({
      gatewayPayment: {
        id: 'pay_underpaid',
        amount: 100,
        currency: 'INR',
        status: 'captured',
        order_id: 'order_abc',
      },
      expectedAmountPaise: 249900,
      expectedGatewayOrderId: 'order_abc',
    }).valid,
    false
  );

  // Order ID swap mismatch must fail
  assert.equal(
    verifyGatewayPaymentMatch({
      gatewayPayment: {
        id: 'pay_swapped',
        amount: 249900,
        currency: 'INR',
        status: 'captured',
        order_id: 'order_other',
      },
      expectedAmountPaise: 249900,
      expectedGatewayOrderId: 'order_abc',
    }).valid,
    false
  );
});

test('dynamic UPI QR evaluation accurately distinguishes Pending, Successful, Expired, Failed, and amount/QR mismatches', () => {
  const nowSec = 1765350000;

  // 1. Active Pending QR with no payments yet
  const pending = evaluateQrPaymentState({
    qrRecord: {
      id: 'qr_001',
      status: 'active',
      payment_amount: 199900,
      payments_count_received: 0,
      close_by: nowSec + 600,
    },
    payments: [],
    expectedQrCodeId: 'qr_001',
    expectedAmountPaise: 199900,
    nowEpochSec: nowSec,
  });
  assert.equal(pending.status, 'Pending');
  assert.equal(pending.verified, false);

  // 2. Expired QR code (past close_by or closed with 0 received)
  const expired = evaluateQrPaymentState({
    qrRecord: {
      id: 'qr_001',
      status: 'active',
      payment_amount: 199900,
      payments_count_received: 0,
      close_by: nowSec - 10,
    },
    payments: [],
    expectedQrCodeId: 'qr_001',
    expectedAmountPaise: 199900,
    nowEpochSec: nowSec,
  });
  assert.equal(expired.status, 'Expired');
  assert.equal(expired.verified, false);

  // 3. Failed UPI attempt
  const failed = evaluateQrPaymentState({
    qrRecord: {
      id: 'qr_001',
      status: 'closed',
      payment_amount: 199900,
      payments_count_received: 0,
      close_by: nowSec + 600,
    },
    payments: [
      {
        id: 'pay_fail_1',
        status: 'failed',
        amount: 199900,
        currency: 'INR',
        error_description: 'UPI PIN incorrect or declined by bank.',
      },
    ],
    expectedQrCodeId: 'qr_001',
    expectedAmountPaise: 199900,
    nowEpochSec: nowSec,
  });
  assert.equal(failed.status, 'Failed');
  assert.equal(failed.verified, false);

  // 4. Amount mismatch even on captured payment must fail verification
  const tamperedAmount = evaluateQrPaymentState({
    qrRecord: {
      id: 'qr_001',
      status: 'closed',
      payment_amount: 199900,
      payments_count_received: 1,
    },
    payments: [
      {
        id: 'pay_bad_amt',
        status: 'captured',
        captured: true,
        amount: 100,
        currency: 'INR',
        qr_code_id: 'qr_001',
      },
    ],
    expectedQrCodeId: 'qr_001',
    expectedAmountPaise: 199900,
    nowEpochSec: nowSec,
  });
  assert.equal(tamperedAmount.status, 'Failed');
  assert.equal(tamperedAmount.verified, false);

  // 5. Verified captured payment matching QR & exact amount
  const successful = evaluateQrPaymentState({
    qrRecord: {
      id: 'qr_001',
      status: 'closed',
      payment_amount: 199900,
      payments_count_received: 1,
    },
    payments: [
      {
        id: 'pay_ok_999',
        status: 'captured',
        captured: true,
        amount: 199900,
        currency: 'INR',
        qr_code_id: 'qr_001',
      },
    ],
    expectedQrCodeId: 'qr_001',
    expectedAmountPaise: 199900,
    nowEpochSec: nowSec,
  });
  assert.equal(successful.status, 'Successful');
  assert.equal(successful.verified, true);
  assert.equal(successful.paymentId, 'pay_ok_999');
});

test('transaction state machine blocks manually marking unverified transactions as Successful/Paid', () => {
  // Missing receipt signature or payment ID -> blocked
  const unverifiedAttempt = canTransitionTransactionStatus({
    currentStatus: 'Pending',
    nextStatus: 'Successful',
    hasVerifiedReceipt: false,
    hasPaymentId: false,
  });
  assert.equal(unverifiedAttempt.allowed, false);

  // Verified receipt + paymentId -> allowed
  const verifiedAttempt = canTransitionTransactionStatus({
    currentStatus: 'Pending',
    nextStatus: 'Successful',
    hasVerifiedReceipt: true,
    hasPaymentId: true,
  });
  assert.equal(verifiedAttempt.allowed, true);

  // Refund requires Successful source status & real gateway refundId
  assert.equal(
    canTransitionTransactionStatus({
      currentStatus: 'Pending',
      nextStatus: 'Refunded',
      hasVerifiedReceipt: false,
      hasPaymentId: false,
      hasRefundId: true,
    }).allowed,
    false
  );
  assert.equal(
    canTransitionTransactionStatus({
      currentStatus: 'Successful',
      nextStatus: 'Refunded',
      hasVerifiedReceipt: true,
      hasPaymentId: true,
      hasRefundId: true,
    }).allowed,
    true
  );
});

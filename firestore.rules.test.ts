import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));
const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

test('every collection in firebase-blueprint.json has a matching rules block', () => {
  const collectionRoots = Object.keys(blueprint.firestore || {}).map((p) => {
    const parts = p.split('/').filter(Boolean);
    return parts[0];
  });
  const uniqueRoots = [...new Set(collectionRoots)];
  for (const root of uniqueRoots) {
    assert.ok(
      rules.includes(`match /${root}/{`),
      `Missing match block for collection /${root}`
    );
  }
});

test('global default deny catch-all exists at top of rules', () => {
  assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
});

test('admin checks enforce email_verified == true, only official email, and no client claims', () => {
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes("request.auth.token.email == 'mirbasit804@gmail.com'"));
  assert.equal(rules.includes('ar4145875'), false);
  assert.equal(rules.includes('request.auth.token.admin'), false);
  assert.equal(rules.includes('request.auth.token.role'), false);
});

test('Zero COD policy is strictly enforced in rules and blueprint while allowing WHATSAPP_ORDER', () => {
  assert.equal(rules.includes("'COD'"), false);
  assert.equal(rules.includes('codEnabled'), false);
  assert.ok(
    rules.includes(
      "['UPI_QR', 'UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'UPI_OTHER', 'UPI_ONLINE', 'ONLINE_GATEWAY', 'WHATSAPP_ORDER']"
    )
  );
  assert.ok(rules.includes("'orderNotes'"));
  assert.equal(JSON.stringify(blueprint).includes('"COD"'), false);
  assert.equal(JSON.stringify(blueprint).includes('codEnabled'), false);
  assert.ok(blueprint.entities.Order.properties.orderNotes);
});

test('orders and addresses enforce Indian 6-digit PIN code validation and userId scoping', () => {
  assert.ok(rules.includes('resource.data.userId == request.auth.uid'));
  assert.ok(rules.includes("incoming().status == 'Pending'"));
  assert.ok(rules.includes('incoming().stockDeducted == false'));
  assert.ok(rules.includes('isValidIndianPin(data.pinCode)'));
  assert.ok(rules.includes('^[1-9][0-9]{5}$'));
});

test('paymentRecords and orders forbid manual unverified Paid or Successful overrides even by admins', () => {
  assert.ok(rules.includes('match /paymentRecords/{recordId}'));
  assert.ok(rules.includes('function isValidPaymentRecord(data, recordId)'));
  assert.ok(rules.includes("data.status in ['Pending', 'Successful', 'Failed', 'Refunded', 'Verified']"));
  assert.ok(rules.includes("incoming().status == 'Refunded' && 'refundId' in incoming()"));
  assert.ok(rules.includes("(!(incoming().paymentStatus == 'Paid') || ('paymentId' in existing()"));
  assert.ok(rules.includes("match /homepage/{docId}"));
  assert.ok(rules.includes('socialGallery'));
  assert.ok(rules.includes('match /inventoryLogs/{logId}'));
  assert.ok(rules.includes('allow update, delete: if false;'));
});

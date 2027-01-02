# SHOE BOX — Security & Rules Specification

## 1. Data Invariants
1. **Admin-Only Catalog & Brand Control**: Only verified administrators (`mirbasit804@gmail.com`, or UIDs in `/admins/{uid}`) may create, update, or delete `/products`, `/categories`, `/coupons`, `/homepage`, and `/settings`.
2. **Published Product Visibility**: Unauthenticated visitors and standard customers may only read `/products/{productId}` where `status == 'published'`.
3. **PII Isolation**: `/users/{userId}`, `/users/{userId}/addresses`, `/orders/{orderId}`, and `/paymentRecords/{recordId}` contain PII or financial identifiers. Read access is strictly restricted to `request.auth.uid == userId` (or `resource.data.userId == request.auth.uid`) or `isAdmin()`.
4. **Zero Cash on Delivery (Strict Online Payment & Pending WhatsApp Order Only)**: `StoreSettings` has no `codEnabled` field, and `Order.paymentMethod` strictly permits only `['UPI_QR', 'UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'UPI_OTHER', 'UPI_ONLINE', 'ONLINE_GATEWAY', 'WHATSAPP_ORDER']`. Any `'COD'` payload is rejected with `PERMISSION_DENIED`.
5. **No Unverified Paid / Successful Overrides**:
   - Customers can only create `/orders` for themselves (`incoming().userId == request.auth.uid`) with `status == 'Pending'`, `stockDeducted == false`, and `email_verified == true`, and may only record `paymentStatus: 'Paid'` if verified `paymentId`, `gatewayOrderId`, and `paymentReceiptSignature` are present. WhatsApp orders always start with `status == 'Pending'` and `paymentStatus == 'Pending'`.
   - Administrators **cannot** manually mark an unverified order (`paymentStatus`) as `'Paid'` or manually transition an unverified `/paymentRecords/{recordId}` to `'Successful'`/`'Verified'`. Only `'Successful'` records with a verified `paymentId` and `receiptSignature` can transition to `'Refunded'` with a gateway `refundId`.
6. **Privilege Escalation Prevention**: Users cannot write to `/admins/{uid}` or inject `role`/`isAdmin` shadow fields into `/users/{uid}`.
7. **Temporal Integrity & Bounded Payloads**: All `createdAt`/`updatedAt` timestamps must equal `request.time`. All string and list fields enforce strict `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Request with `email: 'mirbasit804@gmail.com'` and `email_verified: false` attempting `create` on `/products/p1`.
2. **Self-Promotion in User Profile**: Authenticated user creating `/users/{uid}` with shadow field `isAdmin: true` or `role: 'admin'`.
3. **Self-Registration in Admins**: Non-admin user creating `/admins/{uid}` for their own UID.
4. **COD Order Injection**: Verified customer attempting `create` on `/orders/o1` with `paymentMethod: 'COD'`.
5. **Cross-User PII Read**: Authenticated user A reading `/users/userB`, `/orders/orderBelongingToUserB`, or `/paymentRecords/recBelongingToUserB`.
6. **Order List Scraping**: Authenticated user running `list` on `/orders` without scoping to `userId == request.auth.uid`.
7. **Order Status Shortcutting**: Customer creating an order with `status: 'Delivered'` or updating their own order from `Pending` to `Confirmed`.
8. **Shadow Field Injection on Order**: Customer updating `/orders/{id}` with an unallowlisted field (`discountTotal: 99999` or `stockDeducted: true`).
9. **Resource Exhaustion / ID Poisoning**: Creating `/products/<200-char-invalid-id>` or injecting a 50KB description string.
10. **Client Timestamp Forgery**: Creating a review, payment record, or order with a backdated `createdAt` instead of `request.time`.
11. **Verified Payment Tampering & Unverified Manual Paid Override**: Non-admin modifying `/paymentRecords/{id}` after reaching `'Successful'`/`'Verified'`, OR an admin/user setting `status: 'Successful'` on `/paymentRecords/{id}` or `paymentStatus: 'Paid'` on `/orders/{id}` without cryptographic `paymentId` + `receiptSignature`.
12. **Public Subscriber Scraping**: Non-admin authenticated user reading `/subscribers` or `/inquiries`.

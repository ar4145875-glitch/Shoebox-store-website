import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudinaryUploadUrl,
  buildWhatsAppCheckoutOrderUrl,
  buildWhatsAppOrderUrl,
  calculateDiscountPercentage,
  calculateOrderTotals,
  canTransitionOrderStatus,
  computeStockAfterOrderConfirm,
  computeStockAfterOrderRestore,
  DEFAULT_CATEGORIES,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_STORE_SETTINGS,
  filterAndSortProducts,
  formatCloudinaryUploadError,
  formatPaymentMethodLabel,
  formatStorageUploadError,
  inferProductImageMimeType,
  isAdminEmail,
  isValidCloudinaryIdentifier,
  isValidIndianPinCode,
  MAX_PRODUCT_IMAGE_BYTES,
  normalizeWhatsAppPhone,
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_INSTAGRAM_URL,
  parseAndValidateProductsCsv,
  setPrimaryImageAtFront,
  slugifyCategory,
  validateCartStock,
  validateCheckoutForm,
  validateProductImageFile,
  validateProductInput,
} from './commerce';
import type { CartItem, Coupon, Product } from '../types';

const sampleProduct: Product = {
  id: 'prod-1',
  name: 'Road Stride Runner',
  brand: 'SHOE BOX Studio',
  categoryId: 'sports-shoes',
  categoryName: 'Sports Shoes',
  description: 'Breathable knit running shoe.',
  sellingPrice: 1499,
  mrp: 1999,
  images: ['/img/1.jpg'],
  availableSizes: ['7', '8', '9'],
  sizeStock: { '7': 2, '8': 5, '9': 0 },
  colors: ['Black', 'White'],
  stockQuantity: 7,
  sku: 'SB-RUN-01',
  status: 'published',
  featured: true,
  salesCount: 14,
};

test('official store defaults match SHOE BOX brand, social handles, and Zero-COD rule', () => {
  assert.equal(DEFAULT_STORE_SETTINGS.storeName, 'SHOE BOX');
  assert.equal(DEFAULT_STORE_SETTINGS.phone, '6005635567');
  assert.equal(DEFAULT_STORE_SETTINGS.email, 'mirbasit804@gmail.com');
  assert.equal(DEFAULT_STORE_SETTINGS.instagramUrl, OFFICIAL_INSTAGRAM_URL);
  assert.equal(DEFAULT_STORE_SETTINGS.facebookUrl, OFFICIAL_FACEBOOK_URL);
  assert.equal('codEnabled' in DEFAULT_STORE_SETTINGS, false);
  assert.equal(DEFAULT_STORE_SETTINGS.paymentGatewayConfigured, false);
  assert.equal(DEFAULT_CATEGORIES.length, 9);
  assert.ok(DEFAULT_CATEGORIES.some((c) => c.slug === 'boots'));
  assert.equal(DEFAULT_HOMEPAGE_CONFIG.heroBanners[0].headline, 'EVERY STEP. YOUR STYLE.');
  assert.equal(DEFAULT_HOMEPAGE_CONFIG.heroBanners[0].primaryCtaLabel, 'SHOP COLLECTION');
  assert.equal(DEFAULT_HOMEPAGE_CONFIG.socialSectionHeadline, 'STEP INTO OUR WORLD');
  assert.equal(DEFAULT_HOMEPAGE_CONFIG.socialSectionCtaLabel, 'FOLLOW OUR JOURNEY');
});

test('discount percentage computes accurately and handles invalid bounds', () => {
  assert.equal(calculateDiscountPercentage(2000, 1500), 25);
  assert.equal(calculateDiscountPercentage(1500, 1500), 0);
  assert.equal(calculateDiscountPercentage(1000, 1200), 0);
  assert.equal(calculateDiscountPercentage(0, 500), 0);
});

test('order totals apply coupons and delivery threshold correctly', () => {
  const pctCoupon: Coupon = {
    id: 'SAVE10',
    code: 'SAVE10',
    discountType: 'percentage',
    discountValue: 10,
    minOrderAmount: 1000,
    active: true,
  };

  const belowFree = calculateOrderTotals({
    items: [{ sellingPrice: 1000, quantity: 1 }],
    coupon: pctCoupon,
    deliveryCharge: 99,
    freeDeliveryThreshold: 1999,
  });
  assert.equal(belowFree.subtotal, 1000);
  assert.equal(belowFree.couponDiscount, 100);
  assert.equal(belowFree.deliveryFee, 99);
  assert.equal(belowFree.totalAmount, 999);
  assert.equal(belowFree.couponApplied, true);

  const aboveFree = calculateOrderTotals({
    items: [{ sellingPrice: 2500, quantity: 1 }],
    coupon: pctCoupon,
    deliveryCharge: 99,
    freeDeliveryThreshold: 1999,
  });
  assert.equal(aboveFree.couponDiscount, 250);
  assert.equal(aboveFree.deliveryFee, 0);
  assert.equal(aboveFree.totalAmount, 2250);
  assert.equal(aboveFree.amountToFreeDelivery, 0);
});

test('cart stock validation prevents ordering out-of-stock sizes or excess quantities', () => {
  const outOfStockItem: CartItem = {
    productId: 'prod-1',
    name: 'Road Stride Runner',
    brand: 'SHOE BOX Studio',
    sku: 'SB-RUN-01',
    image: '/img/1.jpg',
    size: '9',
    color: 'Black',
    sellingPrice: 1499,
    mrp: 1999,
    quantity: 1,
    maxAvailable: 0,
  };
  const res1 = validateCartStock([outOfStockItem], { 'prod-1': sampleProduct });
  assert.equal(res1.valid, false);
  assert.ok(res1.errors[0].includes('out of stock'));

  const validItem: CartItem = { ...outOfStockItem, size: '8', quantity: 3 };
  const res2 = validateCartStock([validItem], { 'prod-1': sampleProduct });
  assert.equal(res2.valid, true);
});

test('stock deduction on confirm and restoration on cancel update per-size and total stock', () => {
  const afterConfirm = computeStockAfterOrderConfirm(sampleProduct, [
    { size: '8', quantity: 2 },
  ]);
  assert.equal(afterConfirm.sizeStock['8'], 3);
  assert.equal(afterConfirm.stockQuantity, 5);

  const afterRestore = computeStockAfterOrderRestore(
    { ...sampleProduct, ...afterConfirm },
    [{ size: '8', quantity: 2 }]
  );
  assert.equal(afterRestore.sizeStock['8'], 5);
  assert.equal(afterRestore.stockQuantity, 7);
});

test('order status workflow prevents invalid jumps or post-terminal edits', () => {
  assert.equal(canTransitionOrderStatus('Pending', 'Confirmed'), true);
  assert.equal(canTransitionOrderStatus('Pending', 'Delivered'), false);
  assert.equal(canTransitionOrderStatus('Delivered', 'Cancelled'), false);
  assert.equal(canTransitionOrderStatus('Cancelled', 'Confirmed'), false);
});

test('checkout validation strictly rejects COD, validates Indian 6-digit PINs, and enforces gateway readiness', () => {
  assert.equal(slugifyCategory("Men's Running & Trail"), 'mens-running-trail');
  assert.equal(isAdminEmail('mirbasit804@gmail.com'), true);
  assert.equal(isAdminEmail('ar4145875' + '@gmail.com'), false);
  assert.equal(isAdminEmail('random@example.com'), false);
  assert.equal(isValidIndianPinCode('193222'), true);
  assert.equal(isValidIndianPinCode('000123'), false);

  const prodErrors = validateProductInput({
    name: 'Test Shoe',
    brand: 'Test',
    categoryId: 'sneakers',
    description: 'Clean sneaker',
    sellingPrice: 2000,
    mrp: 1500,
    sku: 'SKU-1',
    availableSizes: ['8'],
    colors: ['White'],
    stockQuantity: 5,
  });
  assert.ok(prodErrors.some((e) => e.includes('Original MRP')));

  const codRejectionErrors = validateCheckoutForm({
    customerName: 'Aarav',
    mobile: '9876543210',
    email: 'aarav@example.com',
    deliveryAddress: '14 Residency Road',
    city: '',
    district: 'Kupwara',
    state: '',
    pinCode: '019322',
    paymentMethod: 'COD',
    onlinePaymentReady: false,
  });
  assert.ok(codRejectionErrors.some((e) => e.includes('city')));
  assert.ok(codRejectionErrors.some((e) => e.includes('state')));
  assert.ok(codRejectionErrors.some((e) => e.includes('6-digit Indian PIN code')));
  assert.ok(codRejectionErrors.some((e) => e.includes('Cash on Delivery is not available')));

  for (const method of ['UPI_QR', 'UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'UPI_OTHER'] as const) {
    const upiErrors = validateCheckoutForm({
      customerName: 'Aarav',
      mobile: '9876543210',
      email: 'aarav@example.com',
      deliveryAddress: '14 Residency Road',
      city: 'Kupwara',
      district: 'Kupwara',
      state: 'Jammu & Kashmir',
      pinCode: '193222',
      paymentMethod: method,
      onlinePaymentReady: true,
    });
    assert.deepEqual(upiErrors, []);
  }
  assert.equal(formatPaymentMethodLabel('UPI_QR'), 'Scan & Pay (UPI QR)');
  assert.equal(formatPaymentMethodLabel('UPI_GPAY'), 'Google Pay');
  assert.equal(
    formatPaymentMethodLabel('WHATSAPP_ORDER'),
    'WhatsApp Order (Pending Confirmation)'
  );

  // WhatsApp direct orders remain allowed even when Razorpay is not configured
  const waErrors = validateCheckoutForm({
    customerName: 'Aarav',
    mobile: '9876543210',
    email: 'aarav@example.com',
    deliveryAddress: '14 Residency Road',
    city: 'Kupwara',
    district: 'Kupwara',
    state: 'Jammu & Kashmir',
    pinCode: '193222',
    paymentMethod: 'WHATSAPP_ORDER',
    onlinePaymentReady: false,
  });
  assert.deepEqual(waErrors, []);
});

test('filterAndSortProducts supports brand, price bounds, offers, and popularity sorting', () => {
  const secondProduct: Product = {
    ...sampleProduct,
    id: 'prod-2',
    name: 'Court Classic',
    brand: 'Atelier',
    categoryId: 'sneakers',
    categoryName: 'Sneakers',
    sellingPrice: 2999,
    mrp: 2999,
    salesCount: 30,
  };

  const filteredByPrice = filterAndSortProducts([sampleProduct, secondProduct], {
    minPrice: 1000,
    maxPrice: 2000,
    brand: 'SHOE BOX Studio',
  });
  assert.equal(filteredByPrice.length, 1);
  assert.equal(filteredByPrice[0].id, 'prod-1');

  const sortedPopular = filterAndSortProducts([sampleProduct, secondProduct], {
    sortBy: 'popular',
  });
  assert.equal(sortedPopular[0].id, 'prod-2');

  const offersOnly = filterAndSortProducts([sampleProduct, secondProduct], {
    tag: 'offers',
  });
  assert.equal(offersOnly.length, 1);
  assert.equal(offersOnly[0].id, 'prod-1');
});

test('CSV product bulk importer validates every row strictly before importing', () => {
  const csv = [
    'name,brand,category,description,sellingPrice,mrp,sku,sizes,colors,stockPerSize,status,featured,isNewArrival,isBestSeller',
    'Apex Runner,SHOE BOX,sports-shoes,"Lightweight daily trainer",1799,2499,SB-101,7|8|9,Black|White,4,published,true,true,false',
    'Broken Pair,SHOE BOX,non-existent,"Invalid price",2999,1999,SB-102,8,Black,2,published,false,false,false',
  ].join('\n');

  const res = parseAndValidateProductsCsv(csv, DEFAULT_CATEGORIES);
  assert.equal(res.validProducts.length, 1);
  assert.equal(res.validProducts[0].stockQuantity, 12);
  assert.equal(res.rowErrors.length, 1);
});

test('product image validation strictly permits JPG, PNG, and WEBP up to 5 MB', () => {
  assert.equal(
    validateProductImageFile({ name: 'sneaker.jpg', type: 'image/jpeg', size: 120_000 }),
    null
  );
  assert.equal(
    validateProductImageFile({ name: 'runner.png', type: 'image/png', size: 450_000 }),
    null
  );
  assert.equal(
    validateProductImageFile({ name: 'boot.webp', type: 'image/webp', size: 220_000 }),
    null
  );
  // Mobile pickers sometimes omit MIME type
  assert.equal(
    inferProductImageMimeType({ name: 'PHOTO.JPEG', type: '' }),
    'image/jpeg'
  );
  assert.equal(
    validateProductImageFile({ name: 'photo.webp', type: '', size: 100_000 }),
    null
  );
  // Reject non-allowed formats
  assert.match(
    validateProductImageFile({ name: 'vector.svg', type: 'image/svg+xml', size: 5_000 }) || '',
    /JPG, PNG, and WEBP/
  );
  assert.match(
    validateProductImageFile({ name: 'anim.gif', type: 'image/gif', size: 50_000 }) || '',
    /JPG, PNG, and WEBP/
  );
  assert.match(
    validateProductImageFile({ name: 'doc.pdf', type: 'application/pdf', size: 50_000 }) || '',
    /JPG, PNG, and WEBP/
  );
  // Reject empty and oversized files
  assert.match(
    validateProductImageFile({ name: 'empty.png', type: 'image/png', size: 0 }) || '',
    /empty/
  );
  assert.match(
    validateProductImageFile({
      name: 'huge.jpg',
      type: 'image/jpeg',
      size: MAX_PRODUCT_IMAGE_BYTES + 1,
    }) || '',
    /5 MB/
  );
});

test('setPrimaryImageAtFront moves chosen image to index 0 without mutation and formats storage errors clearly', () => {
  const original = ['a.jpg', 'b.jpg', 'c.jpg'];
  const reordered = setPrimaryImageAtFront(original, 2);
  assert.deepEqual(reordered, ['c.jpg', 'a.jpg', 'b.jpg']);
  assert.deepEqual(original, ['a.jpg', 'b.jpg', 'c.jpg']);
  assert.deepEqual(setPrimaryImageAtFront(original, 0), ['a.jpg', 'b.jpg', 'c.jpg']);

  const unauthMsg = formatStorageUploadError(new Error('storage/unauthorized'), 'hero.jpg');
  assert.match(unauthMsg, /hero\.jpg/);
  assert.match(unauthMsg, /storage\/unauthorized/);
});

test('Cloudinary unsigned upload identifiers, endpoint builder, and error formatter behave safely', () => {
  assert.equal(DEFAULT_STORE_SETTINGS.cloudinaryCloudName, 'n9wq6ovt');
  assert.equal(DEFAULT_STORE_SETTINGS.cloudinaryUploadPreset, 'shoebox_products');
  assert.equal(
    buildCloudinaryUploadUrl(DEFAULT_STORE_SETTINGS.cloudinaryCloudName!),
    'https://api.cloudinary.com/v1_1/n9wq6ovt/image/upload'
  );
  assert.equal(isValidCloudinaryIdentifier('shoebox-store'), true);
  assert.equal(isValidCloudinaryIdentifier('shoebox_unsigned_1'), true);
  assert.equal(isValidCloudinaryIdentifier('https://evil.example'), false);
  assert.equal(isValidCloudinaryIdentifier('bad space'), false);
  assert.equal(isValidCloudinaryIdentifier('a'), false);

  assert.equal(
    buildCloudinaryUploadUrl('shoebox-store'),
    'https://api.cloudinary.com/v1_1/shoebox-store/image/upload'
  );
  assert.throws(() => buildCloudinaryUploadUrl('https://evil.example/api'), /Invalid Cloudinary Cloud Name/);

  assert.match(
    formatCloudinaryUploadError('Upload preset must be whitelisted for unsigned uploads', 'shoe.jpg'),
    /shoe\.jpg.*Unsigned/
  );
  assert.match(
    formatCloudinaryUploadError('Upload preset not found', 'shoe.png'),
    /shoe\.png.*not found/
  );
  assert.match(
    formatCloudinaryUploadError('File size too large', 'shoe.webp'),
    /5 MB/
  );
});

test('WhatsApp direct order URL normalizes Indian number 6005635567 and pre-fills product details', () => {
  assert.equal(normalizeWhatsAppPhone('6005635567'), '916005635567');
  assert.equal(normalizeWhatsAppPhone('+91 60056-35567'), '916005635567');
  assert.equal(normalizeWhatsAppPhone(''), '916005635567');

  const url = buildWhatsAppOrderUrl({
    whatsappNumber: '6005635567',
    storeName: 'SHOE BOX',
    productName: 'Classic Court Sneaker',
    brand: 'SHOE BOX Studio',
    sku: 'SB-101',
    color: 'White',
    size: '8',
    quantity: 2,
    unitPrice: 1499,
    productUrl: 'https://shoeboxstore.in/product/sb-101',
  });

  assert.ok(url.startsWith('https://wa.me/916005635567?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.match(decoded, /New SHOE BOX Order/);
  assert.match(decoded, /Product: Classic Court Sneaker/);
  assert.match(decoded, /SKU: SB-101/);
  assert.match(decoded, /Size: 8/);
  assert.match(decoded, /Quantity: 2/);
  assert.match(decoded, /Price: ₹1,499/);
  assert.match(decoded, /Total: ₹2,998/);
  assert.match(decoded, /https:\/\/shoeboxstore\.in\/product\/sb-101/);
  assert.match(decoded, /Please confirm this order\./);

  const singleCheckoutUrl = buildWhatsAppCheckoutOrderUrl({
    whatsappNumber: '6005635567',
    storeName: 'SHOE BOX',
    orderNumber: 'SB-270102-TEST',
    customerName: 'Imran Khan',
    customerPhone: '9906001122',
    deliveryAddress: 'Main Bazaar, Kupwara, Jammu & Kashmir, PIN 193222',
    items: [
      {
        name: 'Road Stride Runner',
        sku: 'SB-RUN-01',
        size: 'UK 8',
        color: 'Black',
        quantity: 2,
        unitPrice: 1499,
      },
    ],
    deliveryCharge: 99,
    totalAmount: 3097,
    orderNotes: 'Call before delivery',
  });
  assert.ok(singleCheckoutUrl.startsWith('https://wa.me/916005635567?text='));
  const singleDecoded = decodeURIComponent(singleCheckoutUrl.split('?text=')[1]);
  assert.match(singleDecoded, /^New SHOE BOX Order/);
  assert.match(singleDecoded, /Order #: SB-270102-TEST/);
  assert.match(singleDecoded, /Customer: Imran Khan/);
  assert.match(singleDecoded, /Phone: 9906001122/);
  assert.match(singleDecoded, /Product: Road Stride Runner/);
  assert.match(singleDecoded, /SKU: SB-RUN-01/);
  assert.match(singleDecoded, /Size: UK 8/);
  assert.match(singleDecoded, /Quantity: 2/);
  assert.match(singleDecoded, /Price: ₹1,499/);
  assert.match(singleDecoded, /Total: ₹3,097/);
  assert.match(singleDecoded, /Delivery Address: Main Bazaar, Kupwara, Jammu & Kashmir, PIN 193222/);
  assert.match(singleDecoded, /Order Notes: Call before delivery/);
  assert.match(singleDecoded, /Please confirm this order\.$/);

  const multiCheckoutUrl = buildWhatsAppCheckoutOrderUrl({
    whatsappNumber: '6005635567',
    storeName: 'SHOE BOX',
    customerName: 'Zoya Mir',
    customerPhone: '9419002233',
    deliveryAddress: 'Residency Road, Srinagar, PIN 190001',
    items: [
      { name: 'Classic Sneaker', sku: 'SB-01', size: 'UK 6', quantity: 1, unitPrice: 1999 },
      { name: 'Chelsea Boot', sku: 'SB-02', size: 'UK 7', quantity: 1, unitPrice: 2999 },
    ],
    subtotal: 4998,
    discountTotal: 500,
    deliveryCharge: 0,
    totalAmount: 4498,
  });
  const multiDecoded = decodeURIComponent(multiCheckoutUrl.split('?text=')[1]);
  assert.match(multiDecoded, /1\. Classic Sneaker \| SKU: SB-01 \| Size: UK 6 \| Qty: 1 \| Price: ₹1,999/);
  assert.match(multiDecoded, /2\. Chelsea Boot \| SKU: SB-02 \| Size: UK 7 \| Qty: 1 \| Price: ₹2,999/);
  assert.match(multiDecoded, /Subtotal: ₹4,998/);
  assert.match(multiDecoded, /Discount: -₹500/);
  assert.match(multiDecoded, /Total: ₹4,498/);
});



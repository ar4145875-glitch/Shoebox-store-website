import type {
  CartItem,
  Category,
  Coupon,
  HomepageConfig,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  SocialGalleryPost,
  StoreSettings,
} from '../types';

export const OFFICIAL_LOGO_URL = '/assets/aistudio/IMG-20261210-WA0008_ff6bef9d.jpg';
export const OFFICIAL_INSTAGRAM_HANDLE = '@shoe_box_kupwara';
export const OFFICIAL_INSTAGRAM_URL = 'https://www.instagram.com/shoe_box_kupwara/';
export const OFFICIAL_FACEBOOK_NAME = 'Shoeboxkupwara';
export const OFFICIAL_FACEBOOK_URL = 'https://www.facebook.com/Shoeboxkupwara';
export const OFFICIAL_PHONE = '6005635567';
export const OFFICIAL_EMAIL = 'mirbasit804@gmail.com';
export const DEFAULT_CLOUDINARY_CLOUD_NAME = 'n9wq6ovt';
export const DEFAULT_CLOUDINARY_UPLOAD_PRESET = 'shoebox_products';

export const CAMPAIGN_ASSETS = {
  hero: '/assets/campaign/hero_footwear_banner_1796910733906.jpg',
  mensAthletic: '/assets/campaign/campaign_mens_athletic_1796910733026.jpg',
  womensEditorial: '/assets/campaign/campaign_womens_editorial_1796910732334.jpg',
  craftsmanship: '/assets/campaign/campaign_craftsmanship_studio_1796910733538.jpg',
  seasonalDrop: '/assets/campaign/banner_seasonal_drop_1796910732243.jpg',
};

export const ADMIN_BOOTSTRAP_EMAILS = [
  'mirbasit804@gmail.com',
];

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'mens-shoes',
    name: "Men's Shoes",
    slug: 'mens-shoes',
    description: 'Tailored sneakers, runners, and classic pairs for men.',
    imageUrl: CAMPAIGN_ASSETS.mensAthletic,
    featured: true,
    sortOrder: 1,
  },
  {
    id: 'womens-shoes',
    name: "Women's Shoes",
    slug: 'womens-shoes',
    description: 'Refined loafers, trainers, and seasonal silhouettes for women.',
    imageUrl: CAMPAIGN_ASSETS.womensEditorial,
    featured: true,
    sortOrder: 2,
  },
  {
    id: 'kids-shoes',
    name: "Kids' Shoes",
    slug: 'kids-shoes',
    description: 'Durable, comfortable footwear built for active kids.',
    imageUrl: CAMPAIGN_ASSETS.hero,
    featured: true,
    sortOrder: 3,
  },
  {
    id: 'sports-shoes',
    name: 'Sports Shoes',
    slug: 'sports-shoes',
    description: 'Performance running, training, and court footwear.',
    imageUrl: CAMPAIGN_ASSETS.mensAthletic,
    featured: true,
    sortOrder: 4,
  },
  {
    id: 'boots',
    name: 'Boots',
    slug: 'boots',
    description: 'Structured leather boots, Chelsea silhouettes, and weather-ready pairs.',
    imageUrl: CAMPAIGN_ASSETS.craftsmanship,
    featured: true,
    sortOrder: 5,
  },
  {
    id: 'sneakers',
    name: 'Sneakers',
    slug: 'sneakers',
    description: 'Low-top, high-top, and court-inspired streetwear sneakers.',
    imageUrl: CAMPAIGN_ASSETS.hero,
    featured: true,
    sortOrder: 6,
  },
  {
    id: 'casual-shoes',
    name: 'Casual Shoes',
    slug: 'casual-shoes',
    description: 'Relaxed daily pairs designed for all-day comfort.',
    imageUrl: CAMPAIGN_ASSETS.seasonalDrop,
    featured: false,
    sortOrder: 7,
  },
  {
    id: 'formal-shoes',
    name: 'Formal Shoes',
    slug: 'formal-shoes',
    description: 'Polished leather derbies, oxfords, and dress loafers.',
    imageUrl: CAMPAIGN_ASSETS.craftsmanship,
    featured: false,
    sortOrder: 8,
  },
  {
    id: 'sandals-slippers',
    name: 'Sandals & Slippers',
    slug: 'sandals-slippers',
    description: 'Breathable sandals, easy slides, and cushioned comfort slippers.',
    imageUrl: CAMPAIGN_ASSETS.womensEditorial,
    featured: false,
    sortOrder: 9,
  },
];

export const DEFAULT_SOCIAL_GALLERY: SocialGalleryPost[] = [
  {
    id: 'ig-1',
    mediaType: 'image',
    mediaUrl: CAMPAIGN_ASSETS.hero,
    caption: 'Signature seasonal sneaker arrival at SHOE BOX.',
    postUrl: OFFICIAL_INSTAGRAM_URL,
    featured: true,
  },
  {
    id: 'ig-2',
    mediaType: 'image',
    mediaUrl: CAMPAIGN_ASSETS.mensAthletic,
    caption: 'Performance athletic pairs built for daily grip and endurance.',
    postUrl: OFFICIAL_INSTAGRAM_URL,
    featured: true,
  },
  {
    id: 'ig-3',
    mediaType: 'image',
    mediaUrl: CAMPAIGN_ASSETS.womensEditorial,
    caption: 'Minimalist silhouettes from our women’s editorial collection.',
    postUrl: OFFICIAL_INSTAGRAM_URL,
    featured: true,
  },
  {
    id: 'ig-4',
    mediaType: 'image',
    mediaUrl: CAMPAIGN_ASSETS.craftsmanship,
    caption: 'Precision stitching and crafted sole detailing inside SHOE BOX.',
    postUrl: OFFICIAL_INSTAGRAM_URL,
    featured: true,
  },
  {
    id: 'ig-5',
    mediaType: 'image',
    mediaUrl: CAMPAIGN_ASSETS.seasonalDrop,
    caption: 'Curated footwear drop available for India-wide delivery.',
    postUrl: OFFICIAL_INSTAGRAM_URL,
    featured: true,
  },
];

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
  heroBanners: [
    {
      id: 'hero-1',
      eyebrow: 'SHOE BOX · OFFICIAL COLLECTION',
      headline: 'EVERY STEP. YOUR STYLE.',
      subheading: 'Discover premium footwear designed for every occasion.',
      imageUrl: CAMPAIGN_ASSETS.hero,
      primaryCtaLabel: 'SHOP COLLECTION',
      primaryCtaLink: '/shop',
      secondaryCtaLabel: 'EXPLORE NEW ARRIVALS',
      secondaryCtaLink: '/shop?tag=new',
    },
    {
      id: 'hero-2',
      eyebrow: 'PERFORMANCE & SNEAKERS',
      headline: 'ENGINEERED FOR MOVEMENT.',
      subheading: 'Lightweight runners, court trainers, and daily sneakers crafted for lasting grip.',
      imageUrl: CAMPAIGN_ASSETS.mensAthletic,
      primaryCtaLabel: 'SHOP SPORTS',
      primaryCtaLink: '/shop?category=sports-shoes',
      secondaryCtaLabel: 'SHOP SNEAKERS',
      secondaryCtaLink: '/shop?category=sneakers',
    },
    {
      id: 'hero-3',
      eyebrow: 'BOOTS & EDITORIAL CRAFT',
      headline: 'CRAFTED TO STAND APART.',
      subheading: 'Structured boots, tailored formals, and modern women’s silhouettes shipped across India.',
      imageUrl: CAMPAIGN_ASSETS.womensEditorial,
      primaryCtaLabel: 'SHOP BOOTS',
      primaryCtaLink: '/shop?category=boots',
      secondaryCtaLabel: 'SHOP WOMEN',
      secondaryCtaLink: '/shop?category=womens-shoes',
    },
  ],
  brandStatement: 'EVERY STEP. YOUR STYLE. SHIPPED ACROSS INDIA.',
  promoTitle: 'Official SHOE BOX Footwear Studio',
  promoDescription:
    'Browse store-verified footwear with transparent sizing, 7-day size exchanges, and India-wide delivery on verified online orders.',
  promoImageUrl: CAMPAIGN_ASSETS.seasonalDrop,
  promoCtaLabel: 'SHOP COLLECTION',
  promoCtaLink: '/shop',
  socialSectionHeadline: 'STEP INTO OUR WORLD',
  socialSectionSubheading:
    'Discover our latest footwear collections, styles and exclusive updates.',
  socialSectionCtaLabel: 'FOLLOW OUR JOURNEY',
  socialGallery: DEFAULT_SOCIAL_GALLERY,
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'SHOE BOX',
  logoUrl: OFFICIAL_LOGO_URL,
  phone: OFFICIAL_PHONE,
  email: OFFICIAL_EMAIL,
  whatsappNumber: OFFICIAL_PHONE,
  businessAddress: 'SHOE BOX Store, Kupwara, Jammu & Kashmir, India',
  deliveryCharge: 99,
  freeDeliveryThreshold: 0,
  estimatedDispatchNote: '',
  announcementText: 'India-Wide Shipping · Verified Online Payments Only · @shoe_box_kupwara',
  instagramUrl: OFFICIAL_INSTAGRAM_URL,
  instagramHandle: OFFICIAL_INSTAGRAM_HANDLE,
  facebookUrl: OFFICIAL_FACEBOOK_URL,
  facebookName: OFFICIAL_FACEBOOK_NAME,
  onlinePaymentEnabled: true,
  upiId: '',
  paymentGatewayConfigured: false,
  cloudinaryCloudName: DEFAULT_CLOUDINARY_CLOUD_NAME,
  cloudinaryUploadPreset: DEFAULT_CLOUDINARY_UPLOAD_PRESET,
  returnPolicy:
    'Unused footwear in original box packaging with tags intact may be returned or exchanged within 7 days of delivery. Contact SHOE BOX support on 6005635567 or mirbasit804@gmail.com to initiate a size exchange or return pickup.',
  shippingPolicy:
    'SHOE BOX ships across India to all serviceable 6-digit PIN codes. Delivery charges and any active free-shipping thresholds are displayed transparently at checkout prior to online payment.',
  privacyPolicy:
    'SHOE BOX collects only the contact, delivery address, and order details necessary to fulfill your footwear purchases, provide tracking updates, and assist with returns. We never sell or rent customer information.',
  termsPolicy:
    'All orders placed on SHOE BOX require verified online payment prior to confirmation and dispatch. Cash on Delivery is not offered. Product availability and size stock are validated against live store inventory.',
};

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_BOOTSTRAP_EMAILS.includes(email.trim().toLowerCase());
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function calculateDiscountPercentage(mrp: number, sellingPrice: number): number {
  if (!Number.isFinite(mrp) || !Number.isFinite(sellingPrice) || mrp <= 0 || sellingPrice >= mrp) {
    return 0;
  }
  return Math.round(((mrp - sellingPrice) / mrp) * 100);
}

export function slugifyCategory(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ALLOWED_PRODUCT_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_PRODUCT_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_IMAGES = 8;

export function inferProductImageMimeType(file: { name: string; type: string }): string | null {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    if (mime === 'image/jpg') return 'image/jpeg';
    if ((ALLOWED_PRODUCT_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
      return mime;
    }
    return null;
  }

  const lowerName = (file.name || '').trim().toLowerCase();
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return null;
}

export function validateProductImageFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  const mime = inferProductImageMimeType(file);
  if (!mime) {
    return 'Only JPG, PNG, and WEBP images are allowed.';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'Selected image file is empty.';
  }
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return 'Image size must be 5 MB or less.';
  }
  return null;
}

export function setPrimaryImageAtFront(images: string[], index: number): string[] {
  if (index <= 0 || index >= images.length) return [...images];
  const selected = images[index];
  return [selected, ...images.filter((_, idx) => idx !== index)];
}

export function formatStorageUploadError(err: unknown, fileName?: string): string {
  const raw = err instanceof Error ? err.message : String(err || 'Upload failed');
  const prefix = fileName ? `${fileName}: ` : '';

  if (raw.includes('storage/unauthorized')) {
    return `${prefix}Firebase Storage denied upload (storage/unauthorized). Confirm your admin account is signed in and Storage write rules are enabled in Firebase Console > Storage.`;
  }
  if (raw.includes('storage/bucket-not-found') || raw.includes('storage/no-default-bucket')) {
    return `${prefix}Firebase Storage bucket is not configured. Enable Storage in Firebase Console.`;
  }
  if (raw.includes('storage/retry-limit-exceeded')) {
    return `${prefix}Upload timed out. Check your internet connection and try again.`;
  }
  if (raw.includes('storage/canceled')) {
    return `${prefix}Upload was cancelled before completion.`;
  }
  return `${prefix}${raw}`;
}

export function isValidCloudinaryIdentifier(value: string): boolean {
  const trimmed = value.trim();
  return /^[a-zA-Z0-9_-]{2,80}$/.test(trimmed);
}

export function buildCloudinaryUploadUrl(cloudName: string): string {
  const clean = cloudName.trim();
  if (!isValidCloudinaryIdentifier(clean)) {
    throw new Error(
      'Invalid Cloudinary Cloud Name. Use only the short Cloud Name from your Cloudinary dashboard (letters, numbers, hyphens, or underscores).'
    );
  }
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(clean)}/image/upload`;
}

export function formatCloudinaryUploadError(err: unknown, fileName?: string): string {
  const raw = err instanceof Error ? err.message : String(err || 'Upload failed');
  const lower = raw.toLowerCase();
  const prefix = fileName ? `${fileName}: ` : '';

  if (lower.includes('upload preset must be whitelisted for unsigned uploads') || lower.includes('unsigned')) {
    return `${prefix}Upload preset must be set to "Unsigned" in Cloudinary Settings > Upload > Upload Presets.`;
  }
  if (lower.includes('upload preset not found')) {
    return `${prefix}Cloudinary upload preset was not found. Double-check the exact preset name in Admin > Store Settings.`;
  }
  if (lower.includes('unknown api key') || lower.includes('invalid cloud_name') || lower.includes('cloud_name')) {
    return `${prefix}Invalid Cloudinary Cloud Name. Check the Cloud Name shown in your Cloudinary Dashboard.`;
  }
  if (lower.includes('file size too large')) {
    return `${prefix}Image exceeds the allowed upload size limit (max 5 MB).`;
  }
  if (lower.includes('image file format not allowed') || lower.includes('invalid image file')) {
    return `${prefix}Only valid JPG, PNG, and WEBP image files are accepted.`;
  }
  return `${prefix}${raw}`;
}

export function normalizeWhatsAppPhone(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) {
    return `91${OFFICIAL_PHONE}`;
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return `91${OFFICIAL_PHONE}`;
}

export interface WhatsAppOrderMessageInput {
  whatsappNumber?: string | null;
  storeName?: string;
  productName: string;
  brand?: string;
  sku?: string;
  color?: string;
  size: string;
  quantity: number;
  unitPrice: number;
  productUrl: string;
}

export function buildWhatsAppOrderUrl(input: WhatsAppOrderMessageInput): string {
  const phone = normalizeWhatsAppPhone(input.whatsappNumber);
  const safeQty = Math.max(1, Math.floor(Number(input.quantity) || 1));
  const safePrice = Number.isFinite(input.unitPrice) ? Math.max(0, input.unitPrice) : 0;
  const totalPrice = safePrice * safeQty;
  const store = (input.storeName || 'SHOE BOX').trim() || 'SHOE BOX';

  const lines = [
    `New ${store} Order`,
    `Product: ${input.productName.trim()}`,
    input.brand?.trim() ? `Brand: ${input.brand.trim()}` : null,
    input.sku?.trim() ? `SKU: ${input.sku.trim()}` : null,
    input.color?.trim() ? `Colour: ${input.color.trim()}` : null,
    `Size: ${input.size.trim()}`,
    `Quantity: ${safeQty}`,
    `Price: ${formatCurrency(safePrice)}`,
    `Total: ${formatCurrency(totalPrice)}`,
    input.productUrl.trim() ? `Product Link: ${input.productUrl.trim()}` : null,
    'Please confirm this order.',
  ].filter((line): line is string => line !== null);

  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export interface WhatsAppCheckoutOrderItem {
  name: string;
  sku?: string;
  size: string;
  color?: string;
  quantity: number;
  unitPrice: number;
}

export interface WhatsAppCheckoutOrderInput {
  whatsappNumber?: string | null;
  storeName?: string;
  orderNumber?: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  items: WhatsAppCheckoutOrderItem[];
  subtotal?: number;
  discountTotal?: number;
  deliveryCharge?: number;
  totalAmount: number;
  orderNotes?: string;
}

export function buildWhatsAppCheckoutOrderUrl(input: WhatsAppCheckoutOrderInput): string {
  const phone = normalizeWhatsAppPhone(input.whatsappNumber);
  const store = (input.storeName || 'SHOE BOX').trim() || 'SHOE BOX';
  const lines: string[] = [`New ${store} Order`];

  if (input.orderNumber?.trim()) {
    lines.push(`Order #: ${input.orderNumber.trim()}`);
  }
  lines.push(`Customer: ${input.customerName.trim()}`);
  lines.push(`Phone: ${input.customerPhone.trim()}`);

  if (input.items.length === 1) {
    const item = input.items[0];
    const safeQty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const safePrice = Number.isFinite(item.unitPrice) ? Math.max(0, item.unitPrice) : 0;
    lines.push(`Product: ${item.name.trim()}`);
    if (item.sku?.trim()) {
      lines.push(`SKU: ${item.sku.trim()}`);
    }
    lines.push(`Size: ${item.size.trim()}`);
    lines.push(`Quantity: ${safeQty}`);
    lines.push(`Price: ${formatCurrency(safePrice)}`);
    if (typeof input.deliveryCharge === 'number' && input.deliveryCharge > 0) {
      lines.push(`Delivery: ${formatCurrency(input.deliveryCharge)}`);
    }
    if (typeof input.discountTotal === 'number' && input.discountTotal > 0) {
      lines.push(`Discount: -${formatCurrency(input.discountTotal)}`);
    }
    lines.push(`Total: ${formatCurrency(input.totalAmount)}`);
  } else if (input.items.length > 1) {
    lines.push('Products:');
    input.items.forEach((item, idx) => {
      const safeQty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const safePrice = Number.isFinite(item.unitPrice) ? Math.max(0, item.unitPrice) : 0;
      const parts = [
        `${idx + 1}. ${item.name.trim()}`,
        item.sku?.trim() ? `SKU: ${item.sku.trim()}` : null,
        `Size: ${item.size.trim()}`,
        `Qty: ${safeQty}`,
        `Price: ${formatCurrency(safePrice)}`,
      ].filter((p): p is string => p !== null);
      lines.push(parts.join(' | '));
    });
    if (typeof input.subtotal === 'number') {
      lines.push(`Subtotal: ${formatCurrency(input.subtotal)}`);
    }
    if (typeof input.discountTotal === 'number' && input.discountTotal > 0) {
      lines.push(`Discount: -${formatCurrency(input.discountTotal)}`);
    }
    if (typeof input.deliveryCharge === 'number' && input.deliveryCharge > 0) {
      lines.push(`Delivery: ${formatCurrency(input.deliveryCharge)}`);
    }
    lines.push(`Total: ${formatCurrency(input.totalAmount)}`);
  }

  lines.push(`Delivery Address: ${input.deliveryAddress.trim()}`);

  if (input.orderNotes?.trim()) {
    lines.push(`Order Notes: ${input.orderNotes.trim()}`);
  }

  lines.push('Please confirm this order.');

  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function isValidIndianPinCode(pinCode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pinCode.trim());
}

export function getIndianPostalZone(pinCode: string): string | null {
  const clean = pinCode.trim();
  if (!isValidIndianPinCode(clean)) return null;
  const zones: Record<string, string> = {
    '1': 'North India (Delhi, Haryana, Punjab, HP, J&K, Ladakh, Chandigarh)',
    '2': 'North India (Uttar Pradesh, Uttarakhand)',
    '3': 'West India (Rajasthan, Gujarat, Daman & Diu, DNH)',
    '4': 'West & Central India (Maharashtra, Goa, MP, Chhattisgarh)',
    '5': 'South India (Andhra Pradesh, Telangana, Karnataka)',
    '6': 'South India (Tamil Nadu, Kerala, Puducherry, Lakshadweep)',
    '7': 'East & Northeast India (West Bengal, Odisha, Assam, NE States, A&N)',
    '8': 'East India (Bihar, Jharkhand)',
    '9': 'Army Postal Service (APS)',
  };
  return zones[clean[0]] || 'India';
}

export interface OrderCalculationInput {
  items: Pick<CartItem, 'sellingPrice' | 'quantity'>[];
  coupon?: Coupon | null;
  deliveryCharge: number;
  freeDeliveryThreshold: number;
}

export interface OrderCalculationResult {
  subtotal: number;
  couponDiscount: number;
  deliveryFee: number;
  totalAmount: number;
  amountToFreeDelivery: number;
  couponApplied: boolean;
  couponError: string | null;
}

export function calculateOrderTotals(input: OrderCalculationInput): OrderCalculationResult {
  const subtotal = input.items.reduce((sum, item) => {
    const price = Number.isFinite(item.sellingPrice) ? Math.max(0, item.sellingPrice) : 0;
    const qty = Number.isFinite(item.quantity) ? Math.max(0, Math.floor(item.quantity)) : 0;
    return sum + price * qty;
  }, 0);

  let couponDiscount = 0;
  let couponApplied = false;
  let couponError: string | null = null;

  if (input.coupon) {
    if (!input.coupon.active) {
      couponError = 'This coupon code is inactive.';
    } else if (subtotal < input.coupon.minOrderAmount) {
      couponError = `Minimum order of ${formatCurrency(input.coupon.minOrderAmount)} required for ${input.coupon.code}.`;
    } else {
      couponApplied = true;
      if (input.coupon.discountType === 'percentage') {
        couponDiscount = Math.round((subtotal * Math.min(100, input.coupon.discountValue)) / 100);
      } else {
        couponDiscount = Math.round(input.coupon.discountValue);
      }
      couponDiscount = Math.min(subtotal, Math.max(0, couponDiscount));
    }
  }

  const netMerchandise = Math.max(0, subtotal - couponDiscount);
  const qualifiesFree =
    input.freeDeliveryThreshold > 0 && netMerchandise >= input.freeDeliveryThreshold;
  const deliveryFee =
    subtotal === 0 || qualifiesFree ? 0 : Math.max(0, Math.round(input.deliveryCharge));
  const totalAmount = netMerchandise + deliveryFee;
  const amountToFreeDelivery =
    input.freeDeliveryThreshold > 0 && netMerchandise < input.freeDeliveryThreshold
      ? Math.max(0, input.freeDeliveryThreshold - netMerchandise)
      : 0;

  return {
    subtotal,
    couponDiscount,
    deliveryFee,
    totalAmount,
    amountToFreeDelivery,
    couponApplied,
    couponError,
  };
}

export function getAvailableStockForSize(product: Product, size: string): number {
  if (product.status !== 'published') return 0;
  if (product.sizeStock && typeof product.sizeStock[size] === 'number') {
    return Math.max(0, Math.floor(product.sizeStock[size]));
  }
  return Math.max(0, Math.floor(product.stockQuantity));
}

export function validateCartStock(
  items: CartItem[],
  productsMap: Record<string, Product>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (items.length === 0) {
    return { valid: false, errors: ['Your shopping bag is empty.'] };
  }

  for (const item of items) {
    const product = productsMap[item.productId];
    if (!product) {
      errors.push(`${item.name} is no longer available.`);
      continue;
    }
    if (product.status !== 'published') {
      errors.push(`${product.name} is currently unavailable.`);
      continue;
    }
    const available = getAvailableStockForSize(product, item.size);
    if (available <= 0) {
      errors.push(`${product.name} (Size ${item.size}) is out of stock.`);
    } else if (item.quantity > available) {
      errors.push(
        `Only ${available} unit(s) of ${product.name} (Size ${item.size}) are currently in stock.`
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

export function computeStockAfterOrderConfirm(
  product: Product,
  orderItemsForProduct: Pick<OrderItem, 'size' | 'quantity'>[]
): { sizeStock: Record<string, number>; stockQuantity: number } {
  const nextSizeStock: Record<string, number> = { ...(product.sizeStock || {}) };
  let totalDeducted = 0;

  for (const item of orderItemsForProduct) {
    const qty = Math.max(0, Math.floor(item.quantity));
    if (typeof nextSizeStock[item.size] === 'number') {
      const current = Math.max(0, nextSizeStock[item.size]);
      const actualDeducted = Math.min(current, qty);
      nextSizeStock[item.size] = current - actualDeducted;
      totalDeducted += qty;
    } else {
      totalDeducted += qty;
    }
  }

  const hasExplicitSizes = Object.keys(nextSizeStock).length > 0;
  const computedFromSizes = hasExplicitSizes
    ? Object.values(nextSizeStock).reduce((sum, val) => sum + Math.max(0, Number(val) || 0), 0)
    : Math.max(0, product.stockQuantity - totalDeducted);

  return {
    sizeStock: nextSizeStock,
    stockQuantity: computedFromSizes,
  };
}

export function computeStockAfterOrderRestore(
  product: Product,
  orderItemsForProduct: Pick<OrderItem, 'size' | 'quantity'>[]
): { sizeStock: Record<string, number>; stockQuantity: number } {
  const nextSizeStock: Record<string, number> = { ...(product.sizeStock || {}) };
  let totalRestored = 0;

  for (const item of orderItemsForProduct) {
    const qty = Math.max(0, Math.floor(item.quantity));
    if (typeof nextSizeStock[item.size] === 'number') {
      nextSizeStock[item.size] = Math.max(0, nextSizeStock[item.size]) + qty;
    }
    totalRestored += qty;
  }

  const hasExplicitSizes = Object.keys(nextSizeStock).length > 0;
  const computedFromSizes = hasExplicitSizes
    ? Object.values(nextSizeStock).reduce((sum, val) => sum + Math.max(0, Number(val) || 0), 0)
    : Math.max(0, product.stockQuantity + totalRestored);

  return {
    sizeStock: nextSizeStock,
    stockQuantity: computedFromSizes,
  };
}

export function canTransitionOrderStatus(current: OrderStatus, next: OrderStatus): boolean {
  if (current === next) return true;
  if (current === 'Delivered' || current === 'Cancelled') return false;
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    Pending: ['Confirmed', 'Cancelled'],
    Confirmed: ['Processing', 'Shipped', 'Delivered', 'Cancelled'],
    Processing: ['Shipped', 'Delivered', 'Cancelled'],
    Shipped: ['Delivered', 'Cancelled'],
    Delivered: [],
    Cancelled: [],
  };
  return allowed[current].includes(next);
}

export function generateOrderNumber(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SB-${yy}${mm}${dd}-${rand}`;
}

export interface ProductInputCheck {
  name: string;
  brand: string;
  categoryId: string;
  description: string;
  sellingPrice: number;
  mrp: number;
  sku: string;
  availableSizes: string[];
  colors: string[];
  stockQuantity: number;
}

export function validateProductInput(input: ProductInputCheck): string[] {
  const errors: string[] = [];
  if (!input.name.trim() || input.name.trim().length > 140) {
    errors.push('Product name must be between 1 and 140 characters.');
  }
  if (!input.brand.trim() || input.brand.trim().length > 80) {
    errors.push('Brand name must be between 1 and 80 characters.');
  }
  if (!input.categoryId.trim()) {
    errors.push('Please select a product category.');
  }
  if (!input.description.trim() || input.description.trim().length > 4000) {
    errors.push('Product description is required (max 4000 characters).');
  }
  if (!Number.isFinite(input.sellingPrice) || input.sellingPrice < 0) {
    errors.push('Selling price must be 0 or greater.');
  }
  if (!Number.isFinite(input.mrp) || input.mrp < input.sellingPrice) {
    errors.push('Original MRP must be greater than or equal to selling price.');
  }
  if (!input.sku.trim() || input.sku.trim().length > 64) {
    errors.push('SKU / Product ID is required (max 64 characters).');
  }
  if (input.availableSizes.length === 0 || input.availableSizes.length > 20) {
    errors.push('Select at least 1 available shoe size (max 20).');
  }
  if (input.colors.length === 0 || input.colors.length > 12) {
    errors.push('Add at least 1 colour option (max 12).');
  }
  if (!Number.isFinite(input.stockQuantity) || input.stockQuantity < 0) {
    errors.push('Stock quantity cannot be negative.');
  }
  return errors;
}

export const ALLOWED_PAYMENT_METHODS: PaymentMethod[] = [
  'UPI_QR',
  'UPI_GPAY',
  'UPI_PHONEPE',
  'UPI_PAYTM',
  'UPI_OTHER',
  'UPI_ONLINE',
  'ONLINE_GATEWAY',
  'WHATSAPP_ORDER',
];

export function formatPaymentMethodLabel(method?: string | null): string {
  switch (method) {
    case 'UPI_QR':
      return 'Scan & Pay (UPI QR)';
    case 'UPI_GPAY':
      return 'Google Pay';
    case 'UPI_PHONEPE':
      return 'PhonePe';
    case 'UPI_PAYTM':
      return 'Paytm';
    case 'UPI_OTHER':
      return 'UPI App';
    case 'UPI_ONLINE':
      return 'Online UPI';
    case 'ONLINE_GATEWAY':
      return 'Razorpay Checkout';
    case 'WHATSAPP_ORDER':
      return 'WhatsApp Order (Pending Confirmation)';
    default:
      return 'Online Payment';
  }
}

export interface CheckoutFormCheck {
  customerName: string;
  mobile: string;
  email: string;
  deliveryAddress: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  paymentMethod: PaymentMethod | string;
  onlinePaymentReady: boolean;
}

export function validateCheckoutForm(form: CheckoutFormCheck): string[] {
  const errors: string[] = [];
  if (form.customerName.trim().length < 2) {
    errors.push('Enter your full name.');
  }
  const digits = form.mobile.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    errors.push('Enter a valid 10-digit mobile number.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.push('Enter a valid email address.');
  }
  if (form.deliveryAddress.trim().length < 5) {
    errors.push('Enter your complete street / house delivery address.');
  }
  if (form.city.trim().length < 2) {
    errors.push('Enter your city or town.');
  }
  if (form.district.trim().length < 2) {
    errors.push('Enter your district.');
  }
  if (form.state.trim().length < 2) {
    errors.push('Enter your state or union territory.');
  }
  if (!isValidIndianPinCode(form.pinCode)) {
    errors.push('Enter a valid 6-digit Indian PIN code (starting with 1–9).');
  }
  const normalizedMethod = String(form.paymentMethod || '').trim().toUpperCase();
  if (normalizedMethod.includes('COD') || normalizedMethod.includes('CASH')) {
    errors.push('Cash on Delivery is not available at SHOE BOX. Please order via WhatsApp or pay online.');
  } else if (!(ALLOWED_PAYMENT_METHODS as string[]).includes(normalizedMethod)) {
    errors.push('Please select WhatsApp Order or a verified online payment method.');
  } else if (normalizedMethod !== 'WHATSAPP_ORDER' && !form.onlinePaymentReady) {
    errors.push('Online payment gateway is not configured on the server yet. Please place your order via WhatsApp.');
  }
  return errors;
}

export interface ShopFilterOptions {
  category?: string;
  size?: string;
  brand?: string;
  search?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  inStockOnly?: boolean;
  tag?: '' | 'new' | 'featured' | 'bestsellers' | 'offers';
  sortBy?: 'newest' | 'price-asc' | 'price-desc' | 'popular';
}

export function filterAndSortProducts(products: Product[], options: ShopFilterOptions): Product[] {
  const searchLower = (options.search || '').trim().toLowerCase();
  const categorySlug = (options.category || '').trim().toLowerCase();
  const brandFilter = (options.brand || '').trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (categorySlug) {
      const catIdMatch = p.categoryId.toLowerCase() === categorySlug;
      const catNameSlugMatch = slugifyCategory(p.categoryName) === categorySlug;
      if (!catIdMatch && !catNameSlugMatch) return false;
    }
    if (options.size && !p.availableSizes.includes(options.size)) {
      return false;
    }
    if (brandFilter && p.brand.toLowerCase() !== brandFilter) {
      return false;
    }
    if (typeof options.minPrice === 'number' && Number.isFinite(options.minPrice) && p.sellingPrice < options.minPrice) {
      return false;
    }
    if (typeof options.maxPrice === 'number' && Number.isFinite(options.maxPrice) && p.sellingPrice > options.maxPrice) {
      return false;
    }
    if (options.inStockOnly && p.stockQuantity <= 0) {
      return false;
    }
    if (options.tag === 'new' && !p.isNewArrival) {
      return false;
    }
    if (options.tag === 'featured' && !p.featured) {
      return false;
    }
    if (options.tag === 'bestsellers' && !p.isBestSeller) {
      return false;
    }
    if (options.tag === 'offers' && calculateDiscountPercentage(p.mrp, p.sellingPrice) <= 0) {
      return false;
    }
    if (searchLower) {
      const hay = `${p.name} ${p.brand} ${p.categoryName} ${p.sku} ${p.description}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });

  const list = [...filtered];
  if (options.sortBy === 'price-asc') {
    list.sort((a, b) => a.sellingPrice - b.sellingPrice);
  } else if (options.sortBy === 'price-desc') {
    list.sort((a, b) => b.sellingPrice - a.sellingPrice);
  } else if (options.sortBy === 'popular') {
    list.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
  }
  return list;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export interface CsvImportResult {
  validProducts: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>[];
  rowErrors: string[];
}

export function parseAndValidateProductsCsv(
  csvText: string,
  categories: Category[]
): CsvImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      validProducts: [],
      rowErrors: ['CSV must include a header row and at least one product row.'],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const requiredHeaders = ['name', 'brand', 'category', 'description', 'sellingprice', 'mrp', 'sku', 'sizes', 'colors'];
  const missingHeaders = requiredHeaders.filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    return {
      validProducts: [],
      rowErrors: [`Missing required CSV columns: ${missingHeaders.join(', ')}`],
    };
  }

  const validProducts: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>[] = [];
  const rowErrors: string[] = [];

  for (let rowIdx = 1; rowIdx < lines.length; rowIdx++) {
    const cols = parseCsvLine(lines[rowIdx]);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = (cols[i] || '').trim();
    });

    const catInput = (row.category || '').toLowerCase();
    const matchedCat = categories.find(
      (c) =>
        c.id.toLowerCase() === catInput ||
        c.slug.toLowerCase() === catInput ||
        c.name.toLowerCase() === catInput
    );

    const sellingPrice = Number(row.sellingprice);
    const mrp = Number(row.mrp);
    const availableSizes = (row.sizes || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const colors = (row.colors || '')
      .split('|')
      .map((c) => c.trim())
      .filter(Boolean);
    const stockPerSize = Math.max(0, Math.floor(Number(row.stockpersize || '0') || 0));

    const sizeStock: Record<string, number> = {};
    for (const sz of availableSizes) {
      sizeStock[sz] = stockPerSize;
    }
    const stockQuantity = availableSizes.length * stockPerSize;

    const imageUrls = (row.images || '')
      .split('|')
      .map((u) => u.trim())
      .filter((u) => isSafeUrl(u))
      .slice(0, 8);

    const errors = validateProductInput({
      name: row.name || '',
      brand: row.brand || '',
      categoryId: matchedCat?.id || '',
      description: row.description || '',
      sellingPrice,
      mrp,
      sku: row.sku || '',
      availableSizes,
      colors,
      stockQuantity,
    });

    if (!matchedCat) {
      errors.unshift(`Category "${row.category || ''}" does not match any store category.`);
    }

    if (errors.length > 0) {
      rowErrors.push(`Row ${rowIdx + 1}: ${errors[0]}`);
      continue;
    }

    validProducts.push({
      name: row.name.slice(0, 140),
      brand: row.brand.slice(0, 80),
      categoryId: matchedCat!.id,
      categoryName: matchedCat!.name,
      description: row.description.slice(0, 4000),
      sellingPrice,
      mrp,
      images: imageUrls,
      availableSizes,
      sizeStock,
      colors,
      stockQuantity,
      sku: row.sku.slice(0, 64),
      status: row.status === 'draft' ? 'draft' : 'published',
      featured: row.featured === 'true',
      isNewArrival: row.isnewarrival === 'true',
      isBestSeller: row.isbestseller === 'true',
      salesCount: 0,
    });
  }

  return { validProducts, rowErrors };
}

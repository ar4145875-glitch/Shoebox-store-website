export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod =
  | 'UPI_QR'
  | 'UPI_GPAY'
  | 'UPI_PHONEPE'
  | 'UPI_PAYTM'
  | 'UPI_OTHER'
  | 'UPI_ONLINE'
  | 'ONLINE_GATEWAY'
  | 'WHATSAPP_ORDER';

export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded';
export type PaymentRecordStatus = 'Pending' | 'Successful' | 'Failed' | 'Refunded' | 'Verified';

export interface SocialGalleryPost {
  id: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  thumbnailUrl?: string;
  caption: string;
  postUrl: string;
  featured?: boolean;
}

export interface StoreSettings {
  storeName: string;
  logoUrl: string;
  phone: string;
  email: string;
  whatsappNumber: string;
  businessAddress: string;
  deliveryCharge: number;
  freeDeliveryThreshold: number;
  estimatedDispatchNote?: string;
  announcementText: string;
  instagramUrl: string;
  instagramHandle?: string;
  facebookUrl: string;
  facebookName?: string;
  onlinePaymentEnabled: boolean;
  upiId: string;
  paymentGatewayConfigured: boolean;
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
  returnPolicy: string;
  shippingPolicy: string;
  privacyPolicy: string;
  termsPolicy: string;
  updatedAt?: unknown;
}

export interface HeroBanner {
  id: string;
  eyebrow?: string;
  headline: string;
  subheading: string;
  imageUrl: string;
  primaryCtaLabel: string;
  primaryCtaLink: string;
  secondaryCtaLabel?: string;
  secondaryCtaLink?: string;
}

export interface HomepageConfig {
  heroBanners: HeroBanner[];
  brandStatement: string;
  promoTitle?: string;
  promoDescription?: string;
  promoImageUrl?: string;
  promoCtaLabel?: string;
  promoCtaLink?: string;
  socialSectionHeadline?: string;
  socialSectionSubheading?: string;
  socialSectionCtaLabel?: string;
  socialGallery?: SocialGalleryPost[];
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  featured?: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  categoryId: string;
  categoryName: string;
  description: string;
  sellingPrice: number;
  mrp: number;
  images: string[];
  availableSizes: string[];
  sizeStock: Record<string, number>;
  colors: string[];
  stockQuantity: number;
  sku: string;
  status: 'published' | 'draft';
  featured: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  salesCount?: number;
  averageRating?: number;
  reviewCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export type InventoryAction =
  | 'manual_adjustment'
  | 'order_confirmed'
  | 'order_cancelled'
  | 'product_created'
  | 'csv_import';

export interface InventoryLogEntry {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  action: InventoryAction;
  delta: number;
  previousTotal: number;
  newTotal: number;
  note?: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedAddress {
  id: string;
  userId: string;
  label: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city?: string;
  district: string;
  state?: string;
  pinCode: string;
  isDefault: boolean;
  createdAt?: unknown;
}

export interface WishlistItem {
  id: string;
  userId: string;
  productId: string;
  createdAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  brand: string;
  sku: string;
  image: string;
  size: string;
  color: string;
  sellingPrice: number;
  mrp: number;
  quantity: number;
  maxAvailable: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  brand: string;
  sku: string;
  image: string;
  size: string;
  color: string;
  sellingPrice: number;
  mrp: number;
  quantity: number;
}

export interface PaymentRecord {
  id: string;
  idempotencyKey: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  orderNumber: string;
  orderId?: string;
  amount: number;
  currency: 'INR';
  paymentMethod?: PaymentMethod;
  gatewayOrderId: string;
  qrCodeId?: string;
  qrImageUrl?: string;
  qrExpiresAt?: number;
  paymentId?: string;
  receiptSignature?: string;
  failureReason?: string;
  refundId?: string;
  refundedAt?: unknown;
  paidAt?: unknown;
  status: PaymentRecordStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  mobile: string;
  email: string;
  deliveryAddress: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  couponCode?: string;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  gatewayOrderId?: string;
  paymentId?: string;
  idempotencyKey?: string;
  paymentReceiptSignature?: string;
  status: OrderStatus;
  stockDeducted: boolean;
  orderNotes?: string;
  trackingNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subscriber {
  id: string;
  email: string;
  createdAt?: unknown;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: 'New' | 'Resolved';
  createdAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  email: string;
  addedBy: string;
  createdAt?: unknown;
}

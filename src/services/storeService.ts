import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Category,
  ContactInquiry,
  Coupon,
  HomepageConfig,
  InventoryAction,
  InventoryLogEntry,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentRecordStatus,
  PaymentStatus,
  Product,
  ProductReview,
  SavedAddress,
  StoreSettings,
  UserProfile,
} from '../types';
import {
  computeStockAfterOrderConfirm,
  computeStockAfterOrderRestore,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_STORE_SETTINGS,
  getAvailableStockForSize,
  slugifyCategory,
} from '../utils/commerce';

export function cleanFirestoreData<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export async function checkIsAdminRecord(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface AdminRecord {
  uid: string;
  email: string;
  addedBy: string;
  createdAt?: unknown;
}

export function subscribeAdminRecords(
  onData: (records: AdminRecord[]) => void
): () => void {
  const q = query(collection(db, 'admins'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          uid: d.id,
          ...(d.data() as Omit<AdminRecord, 'uid'>),
        }))
      );
    },
    (err) => {
      console.warn('Admin records subscription notice:', err.message);
      onData([]);
    }
  );
}

export async function promoteAdminRecord(input: {
  uid: string;
  email: string;
  addedBy: string;
}): Promise<void> {
  const safeUid = input.uid.trim();
  const safeEmail = input.email.trim().toLowerCase();
  const safeAddedBy = input.addedBy.trim().slice(0, 128);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(safeUid)) {
    throw new Error('Enter a valid Firebase User UID (letters, numbers, hyphens, or underscores).');
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(safeEmail)) {
    throw new Error('Enter a valid email address for the administrator.');
  }
  const path = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      email: safeEmail,
      addedBy: safeAddedBy,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function revokeAdminRecord(uid: string): Promise<void> {
  const safeUid = uid.trim();
  const path = `admins/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function ensurePrimaryAdminRecord(user: {
  uid: string;
  email?: string | null;
  emailVerified?: boolean;
}): Promise<boolean> {
  const safeEmail = (user.email || '').trim().toLowerCase();
  if (!user.emailVerified || !safeEmail) {
    return false;
  }
  const refDoc = doc(db, 'admins', user.uid);
  try {
    const existing = await getDoc(refDoc);
    if (existing.exists()) {
      return true;
    }
    await setDoc(refDoc, {
      email: safeEmail,
      addedBy: 'owner-bootstrap',
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// Store Settings & Homepage Config
// -----------------------------------------------------------------------------
export function subscribeStoreSettings(
  onData: (settings: StoreSettings) => void
): () => void {
  const settingsRef = doc(db, 'settings', 'store');
  return onSnapshot(
    settingsRef,
    (snap) => {
      if (snap.exists()) {
        const raw = { ...(snap.data() as Record<string, unknown>) };
        delete raw.codEnabled;
        const rawEmail = typeof raw.email === 'string' ? raw.email.trim() : '';
        const sanitizedEmail =
          !rawEmail || /^ar4145\d+@gmail\.com$/i.test(rawEmail)
            ? DEFAULT_STORE_SETTINGS.email
            : rawEmail;
        const rawReturnPolicy =
          typeof raw.returnPolicy === 'string' ? raw.returnPolicy : undefined;
        const sanitizedReturnPolicy = rawReturnPolicy
          ? rawReturnPolicy.replace(/ar4145\d+@gmail\.com/gi, DEFAULT_STORE_SETTINGS.email)
          : DEFAULT_STORE_SETTINGS.returnPolicy;
        const merged: StoreSettings = {
          ...DEFAULT_STORE_SETTINGS,
          ...(raw as Partial<StoreSettings>),
          email: sanitizedEmail,
          returnPolicy: sanitizedReturnPolicy,
          instagramUrl:
            (raw.instagramUrl as string | undefined)?.trim() ||
            DEFAULT_STORE_SETTINGS.instagramUrl,
          facebookUrl:
            (raw.facebookUrl as string | undefined)?.trim() ||
            DEFAULT_STORE_SETTINGS.facebookUrl,
          cloudinaryCloudName:
            (raw.cloudinaryCloudName as string | undefined)?.trim() ||
            DEFAULT_STORE_SETTINGS.cloudinaryCloudName,
          cloudinaryUploadPreset:
            (raw.cloudinaryUploadPreset as string | undefined)?.trim() ||
            DEFAULT_STORE_SETTINGS.cloudinaryUploadPreset,
        };
        onData(merged);
      } else {
        onData(DEFAULT_STORE_SETTINGS);
      }
    },
    (err) => {
      console.warn('Settings read notice:', err.message);
      onData(DEFAULT_STORE_SETTINGS);
    }
  );
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  const path = 'settings/store';
  try {
    const cleanSettings = { ...(settings as unknown as Record<string, unknown>) };
    delete cleanSettings.codEnabled;
    await setDoc(
      doc(db, 'settings', 'store'),
      cleanFirestoreData({
        ...cleanSettings,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudinarySettings(input: {
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
}): Promise<void> {
  const path = 'settings/store';
  const refDoc = doc(db, 'settings', 'store');
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) {
      await updateDoc(refDoc, {
        cloudinaryCloudName: input.cloudinaryCloudName.trim(),
        cloudinaryUploadPreset: input.cloudinaryUploadPreset.trim(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        refDoc,
        cleanFirestoreData({
          ...DEFAULT_STORE_SETTINGS,
          cloudinaryCloudName: input.cloudinaryCloudName.trim(),
          cloudinaryUploadPreset: input.cloudinaryUploadPreset.trim(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeHomepageConfig(
  onData: (config: HomepageConfig) => void
): () => void {
  const homepageRef = doc(db, 'homepage', 'main');
  return onSnapshot(
    homepageRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<HomepageConfig>;
        onData({
          ...DEFAULT_HOMEPAGE_CONFIG,
          ...data,
          heroBanners:
            Array.isArray(data.heroBanners) && data.heroBanners.length > 0
              ? data.heroBanners
              : DEFAULT_HOMEPAGE_CONFIG.heroBanners,
        });
      } else {
        onData(DEFAULT_HOMEPAGE_CONFIG);
      }
    },
    (err) => {
      console.warn('Homepage config read notice:', err.message);
      onData(DEFAULT_HOMEPAGE_CONFIG);
    }
  );
}

export async function saveHomepageConfig(config: HomepageConfig): Promise<void> {
  const path = 'homepage/main';
  try {
    await setDoc(
      doc(db, 'homepage', 'main'),
      cleanFirestoreData({
        ...config,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Categories
// -----------------------------------------------------------------------------
export function subscribeCategories(
  onData: (categories: Category[]) => void
): () => void {
  const q = query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Category, 'id'>),
      }));
      onData(rows);
    },
    (err) => {
      console.warn('Categories subscription notice:', err.message);
      onData([]);
    }
  );
}

export async function upsertCategory(
  id: string | null,
  input: {
    name: string;
    description?: string;
    imageUrl?: string;
    featured?: boolean;
    sortOrder: number;
  }
): Promise<string> {
  const slug = slugifyCategory(input.name);
  const targetId = id || slug || `cat-${Date.now()}`;
  const path = `categories/${targetId}`;
  try {
    if (id) {
      await updateDoc(
        doc(db, 'categories', id),
        cleanFirestoreData({
          name: input.name.trim().slice(0, 60),
          slug: slug || id,
          description: input.description?.trim().slice(0, 300) || undefined,
          imageUrl: input.imageUrl?.trim().slice(0, 1000) || undefined,
          featured: input.featured ?? true,
          sortOrder: input.sortOrder,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        doc(db, 'categories', targetId),
        cleanFirestoreData({
          name: input.name.trim().slice(0, 60),
          slug: slug || targetId,
          description: input.description?.trim().slice(0, 300) || undefined,
          imageUrl: input.imageUrl?.trim().slice(0, 1000) || undefined,
          featured: input.featured ?? true,
          sortOrder: input.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return targetId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Products, Inventory Logs & Reviews
// -----------------------------------------------------------------------------
export function subscribePublishedProducts(
  onData: (products: Product[]) => void
): () => void {
  const q = query(
    collection(db, 'products'),
    where('status', '==', 'published'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      onData(rows);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'products');
    }
  );
}

export function subscribeAllProductsAdmin(
  onData: (products: Product[]) => void
): () => void {
  const q = query(collection(db, 'products'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      onData(rows);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'products');
    }
  );
}

export async function getProductById(productId: string): Promise<Product | null> {
  const path = `products/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'products', productId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Product, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function logInventoryChange(entry: {
  productId: string;
  productName: string;
  sku: string;
  action: InventoryAction;
  delta: number;
  previousTotal: number;
  newTotal: number;
  note?: string;
  actorEmail?: string;
}): Promise<void> {
  const logId = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `inventoryLogs/${logId}`;
  const actorEmail = (entry.actorEmail || auth.currentUser?.email || 'admin@shoebox.store').slice(0, 120);
  try {
    await setDoc(
      doc(db, 'inventoryLogs', logId),
      cleanFirestoreData({
        productId: entry.productId,
        productName: entry.productName.slice(0, 140),
        sku: entry.sku.slice(0, 64),
        action: entry.action,
        delta: entry.delta,
        previousTotal: Math.max(0, entry.previousTotal),
        newTotal: Math.max(0, entry.newTotal),
        note: entry.note?.slice(0, 240) || undefined,
        actorEmail,
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('Inventory log skipped:', err);
  }
}

export function subscribeInventoryLogs(
  onData: (logs: InventoryLogEntry[]) => void
): () => void {
  const q = query(collection(db, 'inventoryLogs'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<InventoryLogEntry, 'id'>),
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'inventoryLogs')
  );
}

export async function saveProduct(
  productId: string | null,
  payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  stockMeta?: { previousTotal?: number; actionNote?: string }
): Promise<string> {
  const safeId =
    productId ||
    `${slugifyCategory(payload.sku || payload.name).slice(0, 40) || 'shoe'}-${Date.now().toString(36)}`;
  const path = `products/${safeId}`;
  try {
    if (productId) {
      await updateDoc(
        doc(db, 'products', productId),
        cleanFirestoreData({
          ...payload,
          updatedAt: serverTimestamp(),
        })
      );
      if (
        typeof stockMeta?.previousTotal === 'number' &&
        stockMeta.previousTotal !== payload.stockQuantity
      ) {
        await logInventoryChange({
          productId,
          productName: payload.name,
          sku: payload.sku,
          action: 'manual_adjustment',
          delta: payload.stockQuantity - stockMeta.previousTotal,
          previousTotal: stockMeta.previousTotal,
          newTotal: payload.stockQuantity,
          note: stockMeta.actionNote || 'Admin stock adjustment',
        });
      }
    } else {
      await setDoc(
        doc(db, 'products', safeId),
        cleanFirestoreData({
          ...payload,
          salesCount: payload.salesCount ?? 0,
          averageRating: payload.averageRating ?? 0,
          reviewCount: payload.reviewCount ?? 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await logInventoryChange({
        productId: safeId,
        productName: payload.name,
        sku: payload.sku,
        action: 'product_created',
        delta: payload.stockQuantity,
        previousTotal: 0,
        newTotal: payload.stockQuantity,
        note: stockMeta?.actionNote || 'Initial product upload',
      });
    }
    return safeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function bulkImportProducts(
  items: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>[]
): Promise<number> {
  let imported = 0;
  for (const item of items) {
    const safeId = `${slugifyCategory(item.sku || item.name).slice(0, 40) || 'shoe'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    await setDoc(
      doc(db, 'products', safeId),
      cleanFirestoreData({
        ...item,
        salesCount: 0,
        averageRating: 0,
        reviewCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await logInventoryChange({
      productId: safeId,
      productName: item.name,
      sku: item.sku,
      action: 'csv_import',
      delta: item.stockQuantity,
      previousTotal: 0,
      newTotal: item.stockQuantity,
      note: 'Imported via Admin CSV Bulk Uploader',
    });
    imported += 1;
  }
  return imported;
}

export async function deleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchProductReviews(productId: string): Promise<ProductReview[]> {
  const path = `products/${productId}/reviews`;
  try {
    const q = query(
      collection(db, 'products', productId, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProductReview, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitProductReview(
  productId: string,
  review: { userId: string; userName: string; rating: number; comment: string }
): Promise<void> {
  const path = `products/${productId}/reviews`;
  try {
    await addDoc(collection(db, 'products', productId, 'reviews'), {
      productId,
      userId: review.userId,
      userName: review.userName.trim().slice(0, 80),
      rating: review.rating,
      comment: review.comment.trim().slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchRecentVerifiedReviews(
  productIds: string[]
): Promise<(ProductReview & { productName?: string })[]> {
  const results: ProductReview[] = [];
  for (const pid of productIds.slice(0, 6)) {
    try {
      const q = query(
        collection(db, 'products', pid, 'reviews'),
        orderBy('createdAt', 'desc'),
        limit(3)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        results.push({ id: d.id, ...(d.data() as Omit<ProductReview, 'id'>) });
      }
    } catch {
      // Skip if unreadable
    }
  }
  return results.slice(0, 6);
}

// -----------------------------------------------------------------------------
// Coupons
// -----------------------------------------------------------------------------
export async function lookupCouponByCode(code: string): Promise<Coupon | null> {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!normalized) return null;
  try {
    const snap = await getDoc(doc(db, 'coupons', normalized));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Coupon, 'id'>) };
  } catch {
    return null;
  }
}

export function subscribeCouponsAdmin(onData: (coupons: Coupon[]) => void): () => void {
  const q = query(collection(db, 'coupons'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'coupons')
  );
}

export async function saveCoupon(input: {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  active: boolean;
}): Promise<void> {
  const normalized = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const path = `coupons/${normalized}`;
  try {
    const existingSnap = await getDoc(doc(db, 'coupons', normalized));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'coupons', normalized), {
        discountType: input.discountType,
        discountValue: input.discountValue,
        minOrderAmount: input.minOrderAmount,
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'coupons', normalized), {
        code: normalized,
        discountType: input.discountType,
        discountValue: input.discountValue,
        minOrderAmount: input.minOrderAmount,
        active: input.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCoupon(code: string): Promise<void> {
  const path = `coupons/${code}`;
  try {
    await deleteDoc(doc(db, 'coupons', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Customers, Addresses, Wishlist
// -----------------------------------------------------------------------------
export async function syncUserProfile(user: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}): Promise<void> {
  if (!user.email) return;
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: (user.displayName || user.email.split('@')[0] || 'Customer').slice(0, 100),
        email: user.email.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { name: string; phone?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, 'users', uid),
      cleanFirestoreData({
        name: updates.name.trim().slice(0, 100),
        phone: updates.phone?.trim().slice(0, 24) ?? '',
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeCustomersAdmin(onData: (users: UserProfile[]) => void): () => void {
  const q = query(collection(db, 'users'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserProfile));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users')
  );
}

export function subscribeUserAddresses(
  uid: string,
  onData: (addresses: SavedAddress[]) => void
): () => void {
  const q = query(collection(db, 'users', uid, 'addresses'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavedAddress, 'id'>),
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/addresses`)
  );
}

export async function addUserAddress(
  uid: string,
  address: Omit<SavedAddress, 'id' | 'userId' | 'createdAt'>
): Promise<void> {
  const path = `users/${uid}/addresses`;
  try {
    await addDoc(
      collection(db, 'users', uid, 'addresses'),
      cleanFirestoreData({
        ...address,
        userId: uid,
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteUserAddress(uid: string, addressId: string): Promise<void> {
  const path = `users/${uid}/addresses/${addressId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeUserWishlist(
  uid: string,
  onData: (productIds: string[]) => void
): () => void {
  const q = query(collection(db, 'users', uid, 'wishlist'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.id));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/wishlist`)
  );
}

export async function toggleWishlistProduct(
  uid: string,
  productId: string,
  currentlyWishlisted: boolean
): Promise<void> {
  const path = `users/${uid}/wishlist/${productId}`;
  try {
    if (currentlyWishlisted) {
      await deleteDoc(doc(db, 'users', uid, 'wishlist', productId));
    } else {
      await setDoc(doc(db, 'users', uid, 'wishlist', productId), {
        userId: uid,
        productId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Payment Records (Pending / Successful / Failed / Refunded) & Orders
// -----------------------------------------------------------------------------
export async function createPaymentRecord(input: {
  idempotencyKey: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  orderNumber: string;
  amount: number;
  paymentMethod?: PaymentMethod;
  gatewayOrderId: string;
  qrCodeId?: string;
  qrImageUrl?: string;
  qrExpiresAt?: number;
}): Promise<void> {
  const path = `paymentRecords/${input.idempotencyKey}`;
  try {
    await setDoc(
      doc(db, 'paymentRecords', input.idempotencyKey),
      cleanFirestoreData({
        idempotencyKey: input.idempotencyKey,
        userId: input.userId,
        customerName: input.customerName?.trim().slice(0, 100) || undefined,
        customerEmail: input.customerEmail?.trim().slice(0, 120) || undefined,
        orderNumber: input.orderNumber,
        amount: input.amount,
        currency: 'INR',
        paymentMethod: input.paymentMethod,
        gatewayOrderId: input.gatewayOrderId,
        qrCodeId: input.qrCodeId,
        qrImageUrl: input.qrImageUrl?.slice(0, 1000) || undefined,
        qrExpiresAt: input.qrExpiresAt,
        status: 'Pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePaymentRecordStatus(
  idempotencyKey: string,
  updates: {
    status: PaymentRecordStatus;
    gatewayOrderId?: string;
    qrCodeId?: string;
    qrImageUrl?: string;
    qrExpiresAt?: number;
    paymentId?: string;
    receiptSignature?: string;
    orderId?: string;
    markPaidTimestamp?: boolean;
    refundId?: string;
    markRefundTimestamp?: boolean;
    failureReason?: string;
  }
): Promise<void> {
  const path = `paymentRecords/${idempotencyKey}`;
  try {
    const { markPaidTimestamp, markRefundTimestamp, ...rest } = updates;
    await updateDoc(
      doc(db, 'paymentRecords', idempotencyKey),
      cleanFirestoreData({
        ...rest,
        paidAt: markPaidTimestamp ? serverTimestamp() : undefined,
        refundedAt: markRefundTimestamp ? serverTimestamp() : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribePaymentRecordsAdmin(
  onData: (records: PaymentRecord[]) => void
): () => void {
  const q = query(collection(db, 'paymentRecords'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PaymentRecord, 'id'>),
      }));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'paymentRecords')
  );
}

export async function createCustomerOrder(
  orderPayload: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const orderId = `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `orders/${orderId}`;
  const isCryptographicallyVerified = Boolean(
    orderPayload.paymentId &&
      orderPayload.gatewayOrderId &&
      orderPayload.paymentReceiptSignature
  );
  try {
    await setDoc(
      doc(db, 'orders', orderId),
      cleanFirestoreData({
        ...orderPayload,
        status: 'Pending',
        paymentStatus: isCryptographicallyVerified ? 'Paid' : 'Pending',
        stockDeducted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return orderId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeUserOrders(
  uid: string,
  onData: (orders: Order[]) => void
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
  );
}

export function subscribeAllOrdersAdmin(onData: (orders: Order[]) => void): () => void {
  const q = query(collection(db, 'orders'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
  );
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  const path = `orders/${orderId}`;
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Order, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function cancelPendingCustomerOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminUpdateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  options?: { paymentStatus?: PaymentStatus; trackingNote?: string }
): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  const actorEmail = (auth.currentUser?.email || 'admin@shoebox.store').slice(0, 120);
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Order not found.');
      }
      const order = { id: orderSnap.id, ...(orderSnap.data() as Omit<Order, 'id'>) };

      let nextStockDeducted = order.stockDeducted;
      const shouldDeduct =
        !order.stockDeducted &&
        ['Confirmed', 'Processing', 'Shipped', 'Delivered'].includes(nextStatus);
      const shouldRestore = order.stockDeducted && nextStatus === 'Cancelled';

      if (shouldDeduct || shouldRestore) {
        const itemsByProduct = new Map<string, typeof order.items>();
        for (const item of order.items) {
          const list = itemsByProduct.get(item.productId) || [];
          list.push(item);
          itemsByProduct.set(item.productId, list);
        }

        const productReads: { ref: ReturnType<typeof doc>; product: Product; items: typeof order.items }[] = [];
        for (const [productId, items] of itemsByProduct.entries()) {
          const pRef = doc(db, 'products', productId);
          const pSnap = await tx.get(pRef);
          if (pSnap.exists()) {
            productReads.push({
              ref: pRef,
              product: { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) },
              items,
            });
          }
        }

        for (const entry of productReads) {
          const orderQty = entry.items.reduce((sum, i) => sum + Math.max(0, Math.floor(i.quantity)), 0);
          if (shouldDeduct) {
            for (const item of entry.items) {
              const avail = getAvailableStockForSize(entry.product, item.size);
              if (avail < item.quantity) {
                throw new Error(
                  `Insufficient stock for ${entry.product.name} (Size ${item.size}). Available: ${avail}, Ordered: ${item.quantity}.`
                );
              }
            }
            const updatedStock = computeStockAfterOrderConfirm(entry.product, entry.items);
            tx.update(entry.ref, {
              sizeStock: updatedStock.sizeStock,
              stockQuantity: updatedStock.stockQuantity,
              salesCount: (entry.product.salesCount || 0) + orderQty,
              updatedAt: serverTimestamp(),
            });

            const logId = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
            tx.set(doc(db, 'inventoryLogs', logId), {
              productId: entry.product.id,
              productName: entry.product.name.slice(0, 140),
              sku: entry.product.sku.slice(0, 64),
              action: 'order_confirmed',
              delta: updatedStock.stockQuantity - entry.product.stockQuantity,
              previousTotal: Math.max(0, entry.product.stockQuantity),
              newTotal: Math.max(0, updatedStock.stockQuantity),
              note: `Order ${order.orderNumber} confirmed`.slice(0, 240),
              actorEmail,
              createdAt: serverTimestamp(),
            });
          } else if (shouldRestore) {
            const restored = computeStockAfterOrderRestore(entry.product, entry.items);
            tx.update(entry.ref, {
              sizeStock: restored.sizeStock,
              stockQuantity: restored.stockQuantity,
              salesCount: Math.max(0, (entry.product.salesCount || 0) - orderQty),
              updatedAt: serverTimestamp(),
            });

            const logId = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
            tx.set(doc(db, 'inventoryLogs', logId), {
              productId: entry.product.id,
              productName: entry.product.name.slice(0, 140),
              sku: entry.product.sku.slice(0, 64),
              action: 'order_cancelled',
              delta: restored.stockQuantity - entry.product.stockQuantity,
              previousTotal: Math.max(0, entry.product.stockQuantity),
              newTotal: Math.max(0, restored.stockQuantity),
              note: `Order ${order.orderNumber} cancelled & stock restored`.slice(0, 240),
              actorEmail,
              createdAt: serverTimestamp(),
            });
          }
        }

        nextStockDeducted = shouldDeduct;
      }

      const hasGatewayProof = Boolean(
        order.paymentId && order.paymentReceiptSignature && order.gatewayOrderId
      );
      if (options?.paymentStatus === 'Paid' && !hasGatewayProof) {
        throw new Error(
          'Unverified transactions cannot be manually marked as Paid.'
        );
      }

      const updateFields: Record<string, unknown> = {
        status: nextStatus,
        stockDeducted: nextStockDeducted,
        updatedAt: serverTimestamp(),
      };
      if (options?.paymentStatus) {
        updateFields.paymentStatus = options.paymentStatus;
      }
      if (options?.trackingNote !== undefined) {
        updateFields.trackingNote = options.trackingNote.trim().slice(0, 300);
      }

      tx.update(orderRef, updateFields);
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Insufficient stock')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

// -----------------------------------------------------------------------------
// Newsletter & Contact Inquiries
// -----------------------------------------------------------------------------
export async function subscribeNewsletter(email: string): Promise<void> {
  const safeId = `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `subscribers/${safeId}`;
  try {
    await setDoc(doc(db, 'subscribers', safeId), {
      email: email.trim().toLowerCase().slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitContactInquiry(input: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}): Promise<void> {
  const safeId = `inq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `inquiries/${safeId}`;
  try {
    await setDoc(
      doc(db, 'inquiries', safeId),
      cleanFirestoreData({
        name: input.name.trim().slice(0, 100),
        email: input.email.trim().slice(0, 120),
        phone: input.phone?.trim().slice(0, 24) || undefined,
        subject: input.subject.trim().slice(0, 120),
        message: input.message.trim().slice(0, 2000),
        status: 'New',
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeInquiriesAdmin(
  onData: (inquiries: ContactInquiry[]) => void
): () => void {
  const q = query(collection(db, 'inquiries'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ContactInquiry, 'id'>),
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'inquiries')
  );
}

export async function markInquiryStatus(
  inquiryId: string,
  status: 'New' | 'Resolved'
): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

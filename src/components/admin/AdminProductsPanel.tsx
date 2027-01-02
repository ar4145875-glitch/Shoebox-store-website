import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Edit2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { validateProductOnServer } from '../../services/adminAuthService';
import {
  resolveCloudinaryConfig,
  uploadImageToCloudinary,
} from '../../services/cloudinaryService';
import {
  bulkImportProducts,
  deleteProduct,
  saveProduct,
} from '../../services/storeService';
import type { Product } from '../../types';
import {
  calculateDiscountPercentage,
  formatCloudinaryUploadError,
  formatCurrency,
  isSafeUrl,
  MAX_PRODUCT_IMAGES,
  parseAndValidateProductsCsv,
  setPrimaryImageAtFront,
  validateProductImageFile,
  validateProductInput,
} from '../../utils/commerce';

interface PendingImagePreview {
  id: string;
  name: string;
  url: string;
  progress: number;
  error?: string;
}

const STANDARD_SIZES = ['4', '5', '6', '7', '8', '9', '10', '11', '12'];

const SAMPLE_CSV = [
  'name,brand,category,description,sellingPrice,mrp,sku,sizes,stockPerSize,colors,images,status,featured,isNewArrival,isBestSeller',
  '"Classic Court Sneaker","SHOE BOX","sneakers","Full-grain leather upper with cushioned EVA midsole for daily street comfort.",2499,3499,"SB-SNK-001","7|8|9|10",5,"White|Black","","published","true","true","false"',
].join('\n');

export function AdminProductsPanel({
  products,
  initialFormOpen = false,
}: {
  products: Product[];
  initialFormOpen?: boolean;
}) {
  const { categories, settings, showToast } = useStore();
  const cloudinaryConfig = useMemo(() => resolveCloudinaryConfig(settings), [settings]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(initialFormOpen);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'sneakers');
  const [description, setDescription] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [sku, setSku] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [featured, setFeatured] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);

  const [images, setImages] = useState<string[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<PendingImagePreview[]>([]);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const activeObjectUrlsRef = useRef<Set<string>>(new Set());

  const [sizeStock, setSizeStock] = useState<Record<string, number>>({
    '7': 5,
    '8': 5,
    '9': 5,
  });
  const [customSizeInput, setCustomSizeInput] = useState('');

  const [colors, setColors] = useState<string[]>(['Black']);
  const [colorInput, setColorInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const revokeObjectUrl = (url: string) => {
    if (activeObjectUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      activeObjectUrlsRef.current.delete(url);
    }
  };

  const clearPendingPreviews = () => {
    for (const url of activeObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrlsRef.current.clear();
    setPendingPreviews([]);
  };

  useEffect(() => {
    return () => {
      for (const url of activeObjectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      activeObjectUrlsRef.current.clear();
    };
  }, []);

  const totalStock = useMemo(
    () => Object.values(sizeStock).reduce((sum, n) => sum + Math.max(0, Number(n) || 0), 0),
    [sizeStock]
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setBrand('');
    setCategoryId(categories[0]?.id || 'sneakers');
    setDescription('');
    setSellingPrice('');
    setMrp('');
    setSku('');
    setStatus('published');
    setFeatured(false);
    setIsNewArrival(true);
    setIsBestSeller(false);
    setImages([]);
    clearPendingPreviews();
    setUploadErrors([]);
    setImageUrlInput('');
    setSizeStock({ '7': 5, '8': 5, '9': 5 });
    setColors(['Black']);
    setFormErrors([]);
  };

  useEffect(() => {
    if (initialFormOpen) {
      resetForm();
      setFormOpen(true);
      setCsvOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFormOpen]);

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
    setCsvOpen(false);
  };

  const openEditForm = (product: Product) => {
    setEditingId(product.id);
    setName(product.name);
    setBrand(product.brand);
    setCategoryId(product.categoryId);
    setDescription(product.description);
    setSellingPrice(String(product.sellingPrice));
    setMrp(String(product.mrp));
    setSku(product.sku);
    setStatus(product.status);
    setFeatured(product.featured);
    setIsNewArrival(Boolean(product.isNewArrival));
    setIsBestSeller(Boolean(product.isBestSeller));
    setImages(product.images || []);
    clearPendingPreviews();
    setUploadErrors([]);
    setSizeStock(product.sizeStock || {});
    setColors(product.colors || ['Black']);
    setFormErrors([]);
    setFormOpen(true);
    setCsvOpen(false);
  };

  const csvValidation = useMemo(() => {
    if (!csvText.trim()) return { validProducts: [], rowErrors: [] };
    return parseAndValidateProductsCsv(csvText, categories);
  }, [csvText, categories]);

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shoe-box-products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileUpload = async (file?: File) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleConfirmCsvImport = async () => {
    if (csvValidation.validProducts.length === 0) return;
    setImportingCsv(true);
    try {
      const count = await bulkImportProducts(csvValidation.validProducts);
      showToast(`Imported ${count} footwear product(s) into catalogue.`, 'success');
      setCsvText('');
      setCsvOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk CSV import failed.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    replaceIndex?: number
  ) => {
    const selectedFiles = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    if (selectedFiles.length === 0) return;

    setUploadErrors([]);

    const isReplace = typeof replaceIndex === 'number';
    const remainingSlots = isReplace ? 1 : Math.max(0, MAX_PRODUCT_IMAGES - images.length);
    if (remainingSlots <= 0) {
      const msg = `Maximum ${MAX_PRODUCT_IMAGES} images allowed per product. Delete an existing image to upload another.`;
      setUploadErrors([msg]);
      showToast(msg, 'error');
      return;
    }

    const errors: string[] = [];
    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    if (!isReplace && selectedFiles.length > remainingSlots) {
      errors.push(
        `Only ${remainingSlots} more image(s) fit within the ${MAX_PRODUCT_IMAGES}-image limit.`
      );
    }

    const validQueue: { file: File; preview: PendingImagePreview }[] = [];
    for (const file of filesToProcess) {
      const validationError = validateProductImageFile(file);
      if (validationError) {
        errors.push(`${file.name}: ${validationError}`);
        continue;
      }
      const objectUrl = URL.createObjectURL(file);
      activeObjectUrlsRef.current.add(objectUrl);
      validQueue.push({
        file,
        preview: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          url: objectUrl,
          progress: 0,
        },
      });
    }

    if (validQueue.length === 0) {
      setUploadErrors(errors);
      showToast(errors[0] || 'No valid JPG, PNG, or WEBP images selected.', 'error');
      return;
    }

    setPendingPreviews((prev) => [...prev, ...validQueue.map((item) => item.preview)]);
    setUploadingImage(true);
    setUploadProgress(0);

    let uploadedCount = 0;
    const totalCount = validQueue.length;

    try {
      for (let i = 0; i < validQueue.length; i++) {
        const { file, preview } = validQueue[i];
        try {
          const url = await uploadImageToCloudinary(file, 'products', {
            settings,
            onProgress: (pct) => {
              setPendingPreviews((prev) =>
                prev.map((p) => (p.id === preview.id ? { ...p, progress: pct } : p))
              );
              const overall = Math.round(((i + pct / 100) / totalCount) * 100);
              setUploadProgress(overall);
            },
          });

          if (isReplace && typeof replaceIndex === 'number') {
            setImages((prev) => prev.map((u, idx) => (idx === replaceIndex ? url : u)));
          } else {
            setImages((prev) => [...prev, url].slice(0, MAX_PRODUCT_IMAGES));
          }

          uploadedCount += 1;
          setPendingPreviews((prev) => prev.filter((p) => p.id !== preview.id));
          revokeObjectUrl(preview.url);
        } catch (err) {
          const friendly = formatCloudinaryUploadError(err, file.name);
          errors.push(friendly);
          setPendingPreviews((prev) =>
            prev.map((p) => (p.id === preview.id ? { ...p, error: friendly } : p))
          );
        }
      }

      if (errors.length > 0) {
        setUploadErrors(errors);
      }

      if (uploadedCount > 0 && errors.length === 0) {
        showToast(
          uploadedCount === 1
            ? 'Image uploaded to Cloudinary.'
            : `${uploadedCount} images uploaded to Cloudinary.`,
          'success'
        );
      } else if (uploadedCount > 0) {
        showToast(
          `Uploaded ${uploadedCount} image(s); ${errors.length} failed. Review the error notice below.`,
          'info'
        );
      } else {
        showToast(errors[0] || 'Image upload failed.', 'error');
      }
    } finally {
      setUploadingImage(false);
      setUploadProgress(0);
    }
  };

  const handleDismissPendingPreview = (id: string) => {
    setPendingPreviews((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) revokeObjectUrl(target.url);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleAddImageUrl = () => {
    setUploadErrors([]);
    const trimmed = imageUrlInput.trim();
    if (images.length >= MAX_PRODUCT_IMAGES) {
      showToast(`Maximum ${MAX_PRODUCT_IMAGES} images allowed per product.`, 'error');
      return;
    }
    if (!isSafeUrl(trimmed)) {
      showToast('Enter a valid https:// image URL.', 'error');
      return;
    }
    setImages((prev) => [...prev, trimmed].slice(0, MAX_PRODUCT_IMAGES));
    setImageUrlInput('');
  };

  const handleSetPrimaryImage = (idx: number) => {
    setImages((prev) => setPrimaryImageAtFront(prev, idx));
    showToast('Primary product image updated. Save product to publish.', 'info');
  };

  const handleRemoveImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleSize = (size: string) => {
    setSizeStock((prev) => {
      const next = { ...prev };
      if (size in next) {
        delete next[size];
      } else {
        next[size] = 5;
      }
      return next;
    });
  };

  const handleAddCustomSize = () => {
    const s = customSizeInput.trim();
    if (!s) return;
    setSizeStock((prev) => ({ ...prev, [s]: prev[s] ?? 5 }));
    setCustomSizeInput('');
  };

  const handleAddColor = () => {
    const c = colorInput.trim();
    if (!c || colors.includes(c) || colors.length >= 12) return;
    setColors((prev) => [...prev, c]);
    setColorInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors([]);

    const selectedCategory =
      categories.find((c) => c.id === categoryId || c.slug === categoryId) ||
      categories[0];

    const availableSizes = Object.keys(sizeStock);
    const parsedSelling = Number(sellingPrice);
    const parsedMrp = Number(mrp);

    const errors = validateProductInput({
      name,
      brand,
      categoryId: selectedCategory?.id || categoryId,
      description,
      sellingPrice: parsedSelling,
      mrp: parsedMrp,
      sku,
      availableSizes,
      colors,
      stockQuantity: totalStock,
    });

    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    const previousProduct = editingId ? products.find((p) => p.id === editingId) : undefined;

    setSaving(true);
    try {
      await validateProductOnServer({
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        sellingPrice: parsedSelling,
        mrp: parsedMrp,
        stockQuantity: totalStock,
      });
      await saveProduct(
        editingId,
        {
          name: name.trim(),
          brand: brand.trim(),
          categoryId: selectedCategory?.id || categoryId,
          categoryName: selectedCategory?.name || 'Footwear',
          description: description.trim(),
          sellingPrice: parsedSelling,
          mrp: parsedMrp,
          images,
          availableSizes,
          sizeStock,
          colors,
          stockQuantity: totalStock,
          sku: sku.trim().toUpperCase(),
          status,
          featured,
          isNewArrival,
          isBestSeller,
        },
        previousProduct
          ? {
              previousTotal: previousProduct.stockQuantity,
              actionNote: 'Edited via Product Catalogue form',
            }
          : undefined
      );
      showToast(editingId ? 'Product updated.' : 'Product published to store.', 'success');
      setFormOpen(false);
      resetForm();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save product.';
      setFormErrors([msg]);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (product: Product) => {
    try {
      await validateProductOnServer({
        name: product.name,
        sku: product.sku,
        sellingPrice: product.sellingPrice,
        mrp: product.mrp,
        stockQuantity: product.stockQuantity,
      });
      await saveProduct(product.id, {
        ...product,
        status: product.status === 'published' ? 'draft' : 'published',
      });
      showToast(
        product.status === 'published' ? 'Product moved to draft.' : 'Product published.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update product status.',
        'error'
      );
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteProduct(product.id);
      showToast(`Deleted "${product.name}".`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1530]">
            Product Catalogue ({products.length})
          </h2>
          <p className="text-xs text-zinc-500">
            Upload, edit, price, bulk import via CSV, and publish footwear products manually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCsvOpen((v) => !v);
              setFormOpen(false);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] text-[#0B1530] text-xs font-semibold rounded-lg transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8]" />
            <span>{csvOpen ? 'Close CSV Importer' : 'Bulk CSV Import'}</span>
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {csvOpen && (
        <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DCE7F5]">
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1530]">
                Validated Bulk CSV Product Importer
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Pipe-separate multiple sizes, colours, and URLs (e.g. <code>7|8|9</code>, <code>Black|White</code>).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DCE7F5] hover:bg-[#F4F8FF] text-xs font-semibold rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample CSV</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1530] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>Load .CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => handleCsvFileUpload(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows including header row, or upload a .csv file above..."
            className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-xl text-xs font-mono bg-[#F4F8FF] focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
          />

          {csvText.trim() && (
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#0B1530]">
                Validation Preview:{' '}
                <span className="text-emerald-700">
                  {csvValidation.validProducts.length} valid product(s)
                </span>
                {csvValidation.rowErrors.length > 0 && (
                  <span className="text-red-600 ml-2">
                    · {csvValidation.rowErrors.length} error row(s)
                  </span>
                )}
              </p>

              {csvValidation.rowErrors.length > 0 && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-1 max-h-32 overflow-y-auto">
                  {csvValidation.rowErrors.map((err, i) => (
                    <p key={i}>{err}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCsvOpen(false);
                setCsvText('');
              }}
              className="px-4 py-2 border border-[#DCE7F5] text-xs font-semibold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importingCsv || csvValidation.validProducts.length === 0}
              onClick={handleConfirmCsvImport}
              className="px-5 py-2 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {importingCsv
                ? 'Importing...'
                : `Import ${csvValidation.validProducts.length} Product(s)`}
            </button>
          </div>
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-6"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#DCE7F5]">
            <h3 className="font-display text-lg font-bold text-[#0B1530]">
              {editingId ? 'Edit Product' : 'Add New Product'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="text-xs font-semibold text-zinc-500 hover:text-[#0B1530]"
            >
              Cancel
            </button>
          </div>

          {formErrors.length > 0 && (
            <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 space-y-1">
              {formErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="p-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                1. Product Name
              </label>
              <input
                id="p-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Classic Court Leather Sneaker"
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label htmlFor="p-brand" className="block text-xs font-semibold text-zinc-700 mb-1">
                2. Product Brand
              </label>
              <input
                id="p-brand"
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Nike, Adidas, Shoe Box"
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label htmlFor="p-category" className="block text-xs font-semibold text-zinc-700 mb-1">
                3. Category
              </label>
              <select
                id="p-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="p-price" className="block text-xs font-semibold text-zinc-700 mb-1">
                5. Selling Price (₹)
              </label>
              <input
                id="p-price"
                type="number"
                min={0}
                required
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="p-mrp" className="block text-xs font-semibold text-zinc-700 mb-1">
                6. Original MRP (₹)
              </label>
              <input
                id="p-mrp"
                type="number"
                min={0}
                required
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="p-sku" className="block text-xs font-semibold text-zinc-700 mb-1">
                11. SKU / Product ID
              </label>
              <input
                id="p-sku"
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. SB-SNK-101"
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label htmlFor="p-desc" className="block text-xs font-semibold text-zinc-700 mb-1">
              4. Product Description
            </label>
            <textarea
              id="p-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Upper material, sole construction, fit guidance, and care details..."
              className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm"
            />
          </div>

          {/* 7. Product Images Upload */}
          <div className="space-y-3 p-4 bg-[#F4F8FF] border border-[#DCE7F5] rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#0B1530]">
                  7. Product Images ({images.length}/{MAX_PRODUCT_IMAGES})
                </p>
                <p className="text-[11px] text-zinc-600">
                  Upload JPG, PNG, or WEBP photos (max 5 MB each) permanently to Cloudinary from mobile or desktop. Image #1 is shown as the Primary storefront photo.
                </p>
              </div>
              <label
                className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg transition-colors ${
                  uploadingImage ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                {uploadingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {uploadingImage ? `Uploading ${uploadProgress}%...` : 'Upload Photos'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploadingImage}
                  onChange={(e) => handleFileUpload(e)}
                  className="sr-only"
                />
              </label>
            </div>

            {!cloudinaryConfig.configured && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Cloudinary is not configured yet. Open <strong>Store Settings</strong> in the sidebar to enter your <strong>Cloudinary Cloud Name</strong> and <strong>Unsigned Upload Preset</strong> before uploading photos (or paste an HTTPS image URL below).
                </span>
              </div>
            )}

            {uploadErrors.length > 0 && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-1"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    {uploadErrors.map((err, i) => (
                      <p key={i}>{err}</p>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste direct HTTPS image URL (https://...)"
                className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg text-xs bg-white"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-3.5 py-2 border border-zinc-300 bg-white hover:bg-zinc-100 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </div>

            {(images.length > 0 || pendingPreviews.length > 0) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className={`bg-white rounded-lg p-2 space-y-2 border ${
                      idx === 0 ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]/20' : 'border-zinc-200'
                    }`}
                  >
                    <div className="relative aspect-square rounded overflow-hidden bg-zinc-100">
                      <img
                        src={url}
                        alt={`Product image ${idx + 1}${idx === 0 ? ' (Primary)' : ''}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-[#1D4ED8] text-white text-[10px] font-bold uppercase tracking-wide">
                          Primary
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(idx)}
                          className="w-full py-1 px-2 rounded border border-[#DCE7F5] bg-[#F4F8FF] hover:bg-[#1D4ED8] hover:text-white hover:border-[#1D4ED8] text-[#1D4ED8] text-[11px] font-semibold transition-colors"
                        >
                          Set as Primary
                        </button>
                      )}
                      <div className="flex items-center justify-between text-[11px]">
                        <label
                          className={`inline-flex items-center gap-1 text-zinc-700 hover:text-[#1D4ED8] font-medium ${
                            uploadingImage ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                          }`}
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Replace</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={uploadingImage}
                            onChange={(e) => handleFileUpload(e, idx)}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          aria-label={`Delete image ${idx + 1}`}
                          className="text-red-600 hover:underline font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {pendingPreviews.map((item) => (
                  <div
                    key={item.id}
                    className={`bg-white rounded-lg p-2 space-y-2 border ${
                      item.error ? 'border-red-300' : 'border-[#1D4ED8]/40'
                    }`}
                  >
                    <div className="relative aspect-square rounded overflow-hidden bg-zinc-100">
                      <img
                        src={item.url}
                        alt={`Local preview: ${item.name}`}
                        className={`w-full h-full object-cover ${
                          item.error ? 'opacity-50 grayscale' : 'opacity-75'
                        }`}
                      />
                      <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-[#0B1530]/80 text-white text-[10px] font-semibold text-center">
                        {item.error ? 'Upload failed' : `Uploading ${item.progress}%`}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="truncate text-zinc-600" title={item.name}>
                        {item.name}
                      </span>
                      {item.error && (
                        <button
                          type="button"
                          onClick={() => handleDismissPendingPreview(item.id)}
                          className="text-red-600 hover:underline font-semibold shrink-0"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 8 & 10. Sizes & Stock per Size */}
          <div className="space-y-3 p-4 bg-[#F4F8FF] border border-zinc-200 rounded-xl">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-900">
                8 &amp; 10. Available Shoe Sizes &amp; Stock Quantity (Total:{' '}
                <span className="tabular-nums font-bold">{totalStock}</span>)
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {STANDARD_SIZES.map((s) => {
                const selected = s in sizeStock;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleSize(s)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      selected
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-300'
                    }`}
                  >
                    UK {s}
                  </button>
                );
              })}
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customSizeInput}
                  onChange={(e) => setCustomSizeInput(e.target.value)}
                  placeholder="Custom size"
                  className="w-24 px-2.5 py-1.5 border border-zinc-300 rounded-lg text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSize}
                  className="px-2.5 py-1.5 border border-zinc-300 bg-white rounded-lg text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            </div>

            {Object.keys(sizeStock).length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 pt-2">
                {Object.entries(sizeStock).map(([sz, qty]) => (
                  <div key={sz} className="bg-white border border-zinc-200 rounded-lg p-2">
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      UK {sz} Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={qty}
                      onChange={(e) =>
                        setSizeStock((prev) => ({
                          ...prev,
                          [sz]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2 py-1 border border-zinc-300 rounded text-xs tabular-nums"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 9. Colors & 12-13 Status/Flags */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-700">
                9. Available Colours
              </p>
              <div className="flex flex-wrap gap-1.5">
                {colors.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-zinc-100 border border-zinc-300 rounded-lg text-xs font-medium"
                  >
                    <span>{c}</span>
                    {colors.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setColors((prev) => prev.filter((x) => x !== c))}
                        aria-label={`Remove color ${c}`}
                        className="text-zinc-500 hover:text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={colorInput}
                  onChange={(e) => setColorInput(e.target.value)}
                  placeholder="Add colour (e.g. White, Tan)"
                  className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddColor}
                  className="px-3 py-2 border border-zinc-300 rounded-lg text-xs font-semibold hover:bg-zinc-100"
                >
                  Add Colour
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="p-status" className="block text-xs font-semibold text-zinc-700 mb-1">
                  12. Product Status
                </label>
                <select
                  id="p-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                  className="w-full px-3.5 py-2 border border-zinc-300 rounded-lg text-sm bg-white"
                >
                  <option value="published">Published (Visible on Storefront)</option>
                  <option value="draft">Draft (Hidden from Storefront)</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium text-zinc-800">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                  />
                  <span>13. Featured Product</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isNewArrival}
                    onChange={(e) => setIsNewArrival(e.target.checked)}
                  />
                  <span>New Arrival</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBestSeller}
                    onChange={(e) => setIsBestSeller(e.target.checked)}
                  />
                  <span>Best Seller</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="px-4 py-2.5 border border-zinc-300 text-xs font-semibold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="px-6 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {uploadingImage
                ? 'Waiting for upload...'
                : saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Product'
                    : 'Save Product'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Table */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search products by name, brand, SKU..."
          className="w-full pl-9 pr-3 py-2 border border-zinc-300 rounded-lg text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="border border-zinc-200 rounded-2xl p-10 text-center bg-[#F4F8FF] space-y-2">
          <p className="font-display text-base font-semibold text-zinc-950">
            No products in catalogue
          </p>
          <p className="text-xs text-zinc-600">
            Click &ldquo;Add New Product&rdquo; to upload your first pair of shoes.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-zinc-200 rounded-2xl bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F8FF] border-b border-zinc-200 text-zinc-600 font-semibold">
              <tr>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price / MRP</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((p) => {
                const disc = calculateDiscountPercentage(p.mrp, p.sellingPrice);
                return (
                  <tr key={p.id} className="hover:bg-zinc-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded bg-zinc-100 overflow-hidden shrink-0 border border-zinc-200">
                          {p.images[0] ? (
                            <img
                              src={p.images[0]}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div>
                          <p className="font-semibold text-zinc-950 flex items-center gap-1">
                            <span>{p.name}</span>
                            {p.featured && (
                              <Star className="w-3 h-3 fill-[#1D4ED8] text-[#1D4ED8]" />
                            )}
                          </p>
                          <p className="text-zinc-500 font-mono">
                            {p.brand} · {p.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-zinc-700">{p.categoryName}</td>
                    <td className="py-3 px-4 tabular-nums">
                      <span className="font-semibold text-zinc-950">
                        {formatCurrency(p.sellingPrice)}
                      </span>{' '}
                      <span className="text-zinc-400 line-through">
                        {formatCurrency(p.mrp)}
                      </span>
                      {disc > 0 && (
                        <span className="text-[#1D4ED8] ml-1">(-{disc}%)</span>
                      )}
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      <span
                        className={`font-semibold ${
                          p.stockQuantity <= 0
                            ? 'text-red-600'
                            : p.stockQuantity <= 5
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {p.stockQuantity} units
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(p)}
                        className={`inline-flex items-center gap-1 font-semibold ${
                          p.status === 'published' ? 'text-emerald-700' : 'text-zinc-500'
                        }`}
                      >
                        {p.status === 'published' ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>{p.status === 'published' ? 'Published' : 'Draft'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(p)}
                        aria-label={`Edit ${p.name}`}
                        className="p-1.5 text-zinc-600 hover:text-zinc-950"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p)}
                        aria-label={`Delete ${p.name}`}
                        className="p-1.5 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

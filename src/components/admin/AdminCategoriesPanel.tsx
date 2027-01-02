import React, { useState } from 'react';
import { Edit2, Plus, Trash2, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
import {
  removeCategory,
  upsertCategory,
} from '../../services/storeService';
import type { Category } from '../../types';
import { DEFAULT_CATEGORIES } from '../../utils/commerce';

export function AdminCategoriesPanel() {
  const { categories, settings, usingDefaultCategories, showToast } = useStore();
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [featured, setFeatured] = useState(true);
  const [sortOrder, setSortOrder] = useState(10);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleInitializeDefaults = async () => {
    setSaving(true);
    try {
      for (const cat of DEFAULT_CATEGORIES) {
        await upsertCategory(null, {
          name: cat.name,
          description: cat.description,
          imageUrl: cat.imageUrl,
          featured: cat.featured,
          sortOrder: cat.sortOrder,
        });
      }
      showToast(
        `Default ${DEFAULT_CATEGORIES.length} footwear categories saved to Firestore.`,
        'success'
      );
    } catch {
      showToast('Failed to initialize categories.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageToCloudinary(file, 'categories', { settings });
      setImageUrl(url);
      showToast('Category image uploaded to Cloudinary.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await upsertCategory(editing ? editing.id : null, {
        name,
        description,
        imageUrl,
        featured,
        sortOrder: Number(sortOrder) || 1,
      });
      showToast(editing ? 'Category renamed/updated.' : 'Category created.', 'success');
      setEditing(null);
      setName('');
      setDescription('');
      setImageUrl('');
      setFeatured(true);
      setSortOrder(categories.length + 1);
    } catch {
      showToast('Failed to save category.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setImageUrl(cat.imageUrl || '');
    setFeatured(cat.featured ?? true);
    setSortOrder(cat.sortOrder);
  };

  const handleDelete = async (cat: Category) => {
    try {
      await removeCategory(cat.id);
      showToast(`Deleted category "${cat.name}".`, 'info');
    } catch {
      showToast('Failed to delete category.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1530]">
              Categories ({categories.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Create, rename, upload tile photography, or remove footwear categories.
            </p>
          </div>
          {usingDefaultCategories && (
            <button
              type="button"
              disabled={saving}
              onClick={handleInitializeDefaults}
              className="px-3.5 py-2 bg-[#0B1530] text-white text-xs font-semibold rounded-lg hover:bg-[#1D4ED8] transition-colors"
            >
              Sync Default {DEFAULT_CATEGORIES.length} Categories to DB
            </button>
          )}
        </div>

        <div className="border border-[#DCE7F5] rounded-2xl bg-white divide-y divide-[#DCE7F5]">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-lg bg-[#F4F8FF] border border-[#DCE7F5] overflow-hidden shrink-0">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B1530] truncate">
                    {cat.name}{' '}
                    <span className="font-mono text-xs font-normal text-zinc-400">
                      /{cat.slug}
                    </span>
                  </p>
                  {cat.description && (
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">
                      {cat.description}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleEdit(cat)}
                  aria-label={`Rename ${cat.name}`}
                  className="p-1.5 text-zinc-600 hover:text-[#0B1530]"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                {!usingDefaultCategories && (
                  <button
                    type="button"
                    onClick={() => handleDelete(cat)}
                    aria-label={`Delete ${cat.name}`}
                    className="p-1.5 text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 border border-[#DCE7F5] rounded-2xl p-6 bg-[#F4F8FF] space-y-4 self-start"
      >
        <h3 className="font-display text-base font-bold text-[#0B1530]">
          {editing ? `Edit "${editing.name}"` : 'Create New Category'}
        </h3>

        <div>
          <label htmlFor="cat-name" className="block text-xs font-semibold text-zinc-700 mb-1">
            Category Name
          </label>
          <input
            id="cat-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Boots, Loafers"
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm bg-white"
          />
        </div>

        <div>
          <label htmlFor="cat-desc" className="block text-xs font-semibold text-zinc-700 mb-1">
            Description (Optional)
          </label>
          <input
            id="cat-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm bg-white"
          />
        </div>

        <div>
          <label htmlFor="cat-image" className="block text-xs font-semibold text-zinc-700 mb-1">
            Category Tile Image URL
          </label>
          <div className="flex gap-2">
            <input
              id="cat-image"
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="/assets/... or https://..."
              className="flex-1 min-w-0 px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs bg-white"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0B1530] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? '...' : 'Upload'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  handleImageUpload(file);
                }}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="cat-order" className="block text-xs font-semibold text-zinc-700 mb-1">
              Sort Order
            </label>
            <input
              id="cat-order"
              type="number"
              min={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 1)}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm bg-white tabular-nums"
            />
          </div>
          <label className="inline-flex items-center gap-2 py-2.5 text-xs font-semibold text-[#0B1530] cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="accent-[#1D4ED8]"
            />
            <span>Featured Tile</span>
          </label>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editing ? 'Save Changes' : 'Create Category'}</span>
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setName('');
                setDescription('');
                setImageUrl('');
                setFeatured(true);
              }}
              className="px-4 py-2.5 border border-[#DCE7F5] bg-white text-xs font-semibold rounded-lg"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

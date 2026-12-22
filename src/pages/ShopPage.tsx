import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { Mascot3DCard } from '../components/Mascot3DCard';
import { BLUE_3D_ASSETS } from '../utils/blueAssets';
import { filterAndSortProducts, type ShopFilterOptions } from '../utils/commerce';

export function ShopPage() {
  const { categories, products, productsLoading, isAdmin } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'all');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState<ShopFilterOptions['tag']>(
    (searchParams.get('tag') as ShopFilterOptions['tag']) || ''
  );
  const [sortBy, setSortBy] = useState<NonNullable<ShopFilterOptions['sortBy']>>('newest');

  // Sync URL query params when clicking header/footer links while already on /shop
  useEffect(() => {
    setSelectedCategory(searchParams.get('category') || 'all');
    setSearchQuery(searchParams.get('q') || '');
    setSelectedTag((searchParams.get('tag') as ShopFilterOptions['tag']) || '');
  }, [searchParams]);

  const allSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.availableSizes.forEach((s) => set.add(s)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [products]);

  const allBrands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.brand) set.add(p.brand);
    });
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const parsedMin = minPrice.trim() ? Number(minPrice) : null;
    const parsedMax = maxPrice.trim() ? Number(maxPrice) : null;
    return filterAndSortProducts(products, {
      category: selectedCategory === 'all' ? undefined : selectedCategory,
      size: selectedSize === 'all' ? undefined : selectedSize,
      brand: selectedBrand === 'all' ? undefined : selectedBrand,
      search: searchQuery,
      minPrice: parsedMin,
      maxPrice: parsedMax,
      inStockOnly,
      tag: selectedTag,
      sortBy,
    });
  }, [
    products,
    selectedCategory,
    selectedSize,
    selectedBrand,
    searchQuery,
    minPrice,
    maxPrice,
    inStockOnly,
    selectedTag,
    sortBy,
  ]);

  const handleCategoryChange = (slug: string) => {
    setSelectedCategory(slug);
    const next = new URLSearchParams(searchParams);
    if (slug === 'all') next.delete('category');
    else next.set('category', slug);
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setSelectedSize('all');
    setSelectedBrand('all');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSelectedTag('');
    setSortBy('newest');
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    Boolean(searchQuery) ||
    selectedSize !== 'all' ||
    selectedBrand !== 'all' ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly ||
    Boolean(selectedTag);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#DCE7F5]">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
            SHOE BOX Catalogue
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1530] mt-1">
            Shop Footwear
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} available
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="shop-search" className="sr-only">
              Search products
            </label>
            <input
              id="shop-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, brand, SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE7F5] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-zinc-500" />
            <label htmlFor="shop-sort" className="sr-only">
              Sort products
            </label>
            <select
              id="shop-sort"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as NonNullable<ShopFilterOptions['sortBy']>)
              }
              className="px-3 py-2 text-sm border border-[#DCE7F5] rounded-lg bg-white text-[#0B1530] focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="newest">Newest Arrivals</option>
              <option value="popular">Most Popular</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category & Attribute Filters */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => handleCategoryChange('all')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                : 'bg-white text-[#0B1530] border-[#DCE7F5] hover:border-[#0B1530]'
            }`}
          >
            All Footwear
          </button>
          {categories.map((cat) => {
            const key = cat.slug || cat.id;
            const active = selectedCategory === key || selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(key)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-[#0B1530] border-[#DCE7F5] hover:border-[#0B1530]'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        <div className="bg-[#F4F8FF] border border-[#DCE7F5] rounded-xl p-3.5 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="tag-filter" className="font-semibold text-zinc-600">
              Collection:
            </label>
            <select
              id="tag-filter"
              value={selectedTag || ''}
              onChange={(e) => setSelectedTag((e.target.value as ShopFilterOptions['tag']) || '')}
              className="px-2.5 py-1.5 border border-[#DCE7F5] rounded-lg bg-white text-[#0B1530]"
            >
              <option value="">All Items</option>
              <option value="new">New Arrivals</option>
              <option value="featured">Featured</option>
              <option value="bestsellers">Best Sellers</option>
              <option value="offers">Discounted Offers</option>
            </select>
          </div>

          {allSizes.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="size-filter" className="font-semibold text-zinc-600">
                Size:
              </label>
              <select
                id="size-filter"
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                className="px-2.5 py-1.5 border border-[#DCE7F5] rounded-lg bg-white text-[#0B1530]"
              >
                <option value="all">All Sizes</option>
                {allSizes.map((s) => (
                  <option key={s} value={s}>
                    UK {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {allBrands.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="brand-filter" className="font-semibold text-zinc-600">
                Brand:
              </label>
              <select
                id="brand-filter"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-2.5 py-1.5 border border-[#DCE7F5] rounded-lg bg-white text-[#0B1530]"
              >
                <option value="all">All Brands</option>
                {allBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <label htmlFor="min-price" className="font-semibold text-zinc-600">
              Price (₹):
            </label>
            <input
              id="min-price"
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="Min"
              className="w-20 px-2 py-1.5 border border-[#DCE7F5] rounded-lg bg-white text-[#0B1530]"
            />
            <span className="text-zinc-400">–</span>
            <input
              aria-label="Maximum price"
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max"
              className="w-20 px-2 py-1.5 border border-[#DCE7F5] rounded-lg bg-white text-[#0B1530]"
            />
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-[#0B1530] font-semibold">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            <span>In stock only</span>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[#1D4ED8] font-bold hover:underline ml-auto"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Product Grid */}
      {productsLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-72 rounded-xl border border-[#DCE7F5] bg-[#F4F8FF] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="border border-[#DCE7F5] bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/60 rounded-3xl p-10 sm:p-12 text-center space-y-5">
          <div className="flex justify-center">
            <Mascot3DCard
              src={BLUE_3D_ASSETS.mascotRunner}
              alt="Friendly 3D cartoon running shoe character"
              theme="light"
              size="sm"
            />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold text-[#0B1530]">
              {products.length === 0
                ? 'No products added yet'
                : 'No footwear matches your filters'}
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              {products.length === 0
                ? 'Only products manually added by the SHOE BOX owner appear here. Check back soon or sign in as store admin to upload inventory.'
                : 'Try adjusting your category, brand, price range, size, or search query.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {products.length > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 bg-[#0B1530] text-white text-xs font-semibold rounded-lg hover:bg-[#1D4ED8] transition-colors"
              >
                Reset All Filters
              </button>
            )}
            {isAdmin && (
              <Link
                to="/admin"
                className="px-5 py-2.5 bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg hover:bg-[#1E3A8A] transition-colors"
              >
                Add Products in Admin
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-6">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}

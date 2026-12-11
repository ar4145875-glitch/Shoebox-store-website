import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';

export function WishlistPage() {
  const { user, products, wishlistIds } = useStore();

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E8E8E8]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#B5122A]">
            Saved Collection
          </p>
          <h1 className="font-display text-3xl font-bold text-[#151515] mt-1">
            My Wishlist ({savedProducts.length})
          </h1>
        </div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#151515] hover:text-[#B5122A]"
        >
          <span>Continue Shopping</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {!user ? (
        <div className="border border-[#E8E8E8] bg-[#F7F7F7] rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-white border border-[#E8E8E8] mx-auto flex items-center justify-center text-[#B5122A]">
            <Heart className="w-5 h-5" />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold text-[#151515]">
              Sign in to view your saved footwear
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Your wishlist syncs securely to your SHOE BOX customer account across devices.
            </p>
          </div>
          <Link
            to="/account"
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#B5122A] hover:bg-[#790F24] text-white text-sm font-semibold rounded-lg transition-colors"
          >
            <span>Sign In or Register</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : savedProducts.length === 0 ? (
        <div className="border border-[#E8E8E8] bg-[#F7F7F7] rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-white border border-[#E8E8E8] mx-auto flex items-center justify-center text-zinc-500">
            <Heart className="w-5 h-5" />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold text-[#151515]">
              Your wishlist is empty
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Tap the heart icon on any product in our shop to save pairs for later.
            </p>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#151515] hover:bg-[#B5122A] text-white text-sm font-semibold rounded-lg transition-colors"
          >
            <span>Explore Footwear</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {savedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}

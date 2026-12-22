import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { Mascot3DCard } from '../components/Mascot3DCard';
import { BLUE_3D_ASSETS } from '../utils/blueAssets';

export function WishlistPage() {
  const { user, products, wishlistIds } = useStore();

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DCE7F5]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
            Saved Collection
          </p>
          <h1 className="font-display text-3xl font-bold text-[#0B1530] mt-1">
            My Wishlist ({savedProducts.length})
          </h1>
        </div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B1530] hover:text-[#1D4ED8]"
        >
          <span>Continue Shopping</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {!user ? (
        <div className="border border-[#DCE7F5] bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/60 rounded-3xl p-10 text-center space-y-5">
          <div className="flex justify-center">
            <Mascot3DCard
              src={BLUE_3D_ASSETS.mascotBoot}
              alt="Friendly 3D cartoon winter boot character"
              theme="light"
              size="sm"
            />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold text-[#0B1530]">
              Sign in to view your saved footwear
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Your wishlist syncs securely to your SHOE BOX customer account across devices.
            </p>
          </div>
          <Link
            to="/account"
            className="btn-shine inline-flex items-center gap-2 px-6 py-2.5 blue-cta-gradient text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <span>Sign In or Register</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : savedProducts.length === 0 ? (
        <div className="border border-[#DCE7F5] bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/60 rounded-3xl p-10 text-center space-y-5">
          <div className="flex justify-center">
            <Mascot3DCard
              src={BLUE_3D_ASSETS.mascotRunner}
              alt="Friendly 3D cartoon runner character"
              theme="light"
              size="sm"
            />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold text-[#0B1530]">
              Your wishlist is empty
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Tap the heart icon on any product in our shop to save pairs for later.
            </p>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0B1530] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg transition-colors"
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

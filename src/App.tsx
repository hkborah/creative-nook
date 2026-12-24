import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useAuthSafe, useUserSafe } from './lib/clerk';
import {
  LogOut,
  Sun,
  Moon,
  ShoppingBag,
  User,
  Star,
  Filter,
  Heart,
  Palette,
  X,
  Menu,
} from 'lucide-react';
import MobileDrawer from './components/MobileDrawer';
import Footer from './components/Footer';
import PrivacyPolicyModal from './components/PrivacyPolicyModal';
import CertificateModal from './components/CertificateModal';
import InvoiceModal from './components/InvoiceModal';
import CuratorsPick from './components/CuratorsPick';
import Navigation from './components/Navigation';
import MobileFilterDrawer from './components/MobileFilterDrawer';
import FilterSidebar, {
  filterLabelFor,
  initialCatalogFilters,
  type CatalogFilters,
} from './components/FilterSidebar';
import CustomArtForm from './components/CustomArtForm';
const SecondaryExchange = lazy(() => import('./components/SecondaryExchange'));
import ProfileModal from './components/ProfileModal';
import PlaceholderPage from './components/PlaceholderPage';
import { api } from './lib/api';
import { logger } from './lib/logger';
import { useModalA11y } from './lib/use-modal-a11y';
import { formatPaise } from '../shared/pricing';
import type { Artwork, Order, Review, SellerProfile } from './lib/types';

// Route-level code splitting: heavy modals/dashboards load on demand.
const AuthModal = lazy(() => import('./components/AuthModal'));
const ProductModal = lazy(() => import('./components/ProductModal'));
const CartDrawer = lazy(() => import('./components/CartDrawer'));
const CheckoutModal = lazy(() => import('./components/CheckoutModal'));
const MyStudio = lazy(() => import('./components/MyStudio'));
const BuyerDashboard = lazy(() => import('./components/BuyerDashboard'));
const SellerOnboarding = lazy(() => import('./components/SellerOnboarding'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));

const LiveActivityBadge = ({ productId }: { productId: string }) => {
  const [viewers, setViewers] = useState(0);

  useEffect(() => {
    // Generate a stable random number between 3 and 18 for this mount
    setViewers(Math.floor(Math.random() * 15) + 3);
  }, [productId]);

  if (viewers === 0) return null;

  return (
    <div className="absolute top-3 left-3 bg-red-500/90 backdrop-blur-md text-white rounded-full py-1 px-2.5 flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase shadow-sm z-10 animate-fade-in">
      <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></div>
      {viewers} viewing
    </div>
  );
};

export type PageView =
  | 'gallery'
  | 'custom_art'
  | 'secondary_exchange'
  | 'optical_protocol'
  | 'b2b_staging'
  | 'private_vault';
type Role = 'guest' | 'buyer' | 'seller' | 'admin';

/** Root SPA shell: header/nav, catalog views, cart and lazy-loaded modals. */
export default function App() {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuthSafe();
  const { user } = useUserSafe();

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userRole, setUserRole] = useState<Role>('guest');
  const [sellerProfile, setSellerProfile] = useState<SellerProfile | null>(null);

  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loadingArtworks, setLoadingArtworks] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Artwork | null>(null);
  const [selectedReviews, setSelectedReviews] = useState<Review[]>([]);

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [cartItems, setCartItems] = useState<Artwork[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);

  const [studioOpen, setStudioOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [buyerDashOpen, setBuyerDashOpen] = useState(false);
  const [sellerOnboardingOpen, setSellerOnboardingOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [certificatePurchase, setCertificatePurchase] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const [currentView, setCurrentView] = useState<PageView>('gallery');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [currentView]);
  const [pendingCustomArt, setPendingCustomArt] = useState(false);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const [filters, setFilters] = useState<CatalogFilters>(initialCatalogFilters);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');

  const isLoggedIn = isLoaded && isSignedIn;

  /* ---------- theme ---------- */
  useEffect(() => {
    setMounted(true);
    const savedTheme = localStorage.getItem('creative-nook-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') {
      setTheme(savedTheme);
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
    }
    const storedCart = localStorage.getItem('creative-nook-cart');
    if (storedCart) {
      try {
        setCartItems(JSON.parse(storedCart));
      } catch {
        /* ignore */
      }
    }
    const storedWishlist = localStorage.getItem('creative-nook-wishlist');
    if (storedWishlist) {
      try {
        setWishlist(JSON.parse(storedWishlist));
      } catch {
        /* ignore */
      }
    }
    if (window.location.pathname === '/privacy' || window.location.pathname === '/privacy-policy') {
      setPrivacyOpen(true);
    }
  }, []);

  useEffect(() => {
    if (mounted) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('creative-nook-theme', theme);
    }
  }, [theme, mounted]);

  useEffect(() => {
    if (mounted) localStorage.setItem('creative-nook-cart', JSON.stringify(cartItems));
  }, [cartItems, mounted]);

  useEffect(() => {
    if (mounted) localStorage.setItem('creative-nook-wishlist', JSON.stringify(wishlist));
  }, [wishlist, mounted]);

  /* ---------- auth / role ---------- */
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setUserRole('guest');
      setSellerProfile(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const data = await api.get<{ user: { role: string }; role: string }>('/api/me', token);
        if (cancelled) return;
        const role =
          data.role === 'admin' ? 'admin' : data.user?.role === 'seller' ? 'seller' : 'buyer';
        setUserRole(role);
        if (role === 'seller') {
          const seller = await api.get<{ seller: SellerProfile | null }>('/api/seller/me', token);
          if (!cancelled) setSellerProfile(seller.seller);
        }
        if (pendingCustomArt) {
          setPendingCustomArt(false);
          setCurrentView('custom_art');
        }
      } catch {
        if (!cancelled) setUserRole('buyer');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, user?.id, pendingCustomArt]);

  /* ---------- catalog ---------- */
  const fetchArtworks = useCallback(async () => {
    setLoadingArtworks(true);
    try {
      const params = new URLSearchParams();
      if (filters.medium && filters.medium !== 'all') params.set('medium', filters.medium);
      if (filters.format) params.set('format', filters.format);
      if (filters.valuation) params.set('valuation', filters.valuation);
      if (filters.scale) params.set('scale', filters.scale);
      if (filters.availability) params.set('availability', filters.availability);
      if (searchQuery) params.set('q', searchQuery);
      params.set('sort', sortOrder);
      params.set('page', '1');
      params.set('limit', '100');
      const data = await api.get<{ artworks: Artwork[] }>(`/api/artworks?${params.toString()}`);
      setArtworks(data.artworks);
    } catch (err) {
      logger.error('Failed to fetch artworks', err);
    } finally {
      setLoadingArtworks(false);
    }
  }, [filters, searchQuery, sortOrder]);

  useEffect(() => {
    void fetchArtworks();
  }, [fetchArtworks]);

  const refreshArtworks = useCallback(async () => {
    await fetchArtworks();
  }, [fetchArtworks]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleResetAll = () => {
    setCurrentView('gallery');
    setFilters(initialCatalogFilters);
    setSearchQuery('');
    setSortOrder('newest');
  };

  const removeFilterChip = (key: keyof CatalogFilters) => {
    setFilters((prev) => ({ ...prev, [key]: initialCatalogFilters[key] }));
  };

  /* ---------- product interactions ---------- */
  const handleAddToCart = (product: Artwork) => {
    setCartItems((prev) => {
      if (prev.some((i) => i.id === product.id)) return prev;
      return [...prev, product];
    });
    setCartOpen(true);
  };

  const removeFromCart = (id: number) => {
    setCartItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleCheckout = () => {
    if (!isLoggedIn) {
      setCartOpen(false);
      setAuthModalOpen(true);
      return;
    }
    if (cartItems.length === 0) return;
    setCartOpen(false);
    setCheckoutModalOpen(true);
  };

  const handleCheckoutSuccess = () => {
    setCartItems([]);
    setCartOpen(false);
    setCheckoutModalOpen(false);
    setSelectedProduct(null);
    setBuyerDashOpen(true);
    void refreshArtworks();
  };

  const toggleWishlist = (id: number) => {
    if (!isLoggedIn) return setAuthModalOpen(true);
    const key = String(id);
    setWishlist((prev) => (prev.includes(key) ? prev.filter((w) => w !== key) : [...prev, key]));
  };

  const handleProductClick = async (product: Artwork) => {
    setSelectedProduct(product);
    try {
      const data = await api.get<{ artwork: Artwork; reviews: Review[] }>(
        `/api/artworks/${product.id}`,
      );
      setSelectedReviews(data.reviews);
      setSelectedProduct(data.artwork);
    } catch {
      setSelectedReviews([]);
    }
  };

  const handleSellerSuccess = async () => {
    setUserRole('seller');
    try {
      const token = await getToken();
      const data = await api.get<{ seller: SellerProfile | null }>('/api/seller/me', token);
      setSellerProfile(data.seller);
    } catch {
      /* ignore */
    }
  };

  const handleLogout = async () => {
    await signOut();
    setCurrentView('gallery');
    window.location.reload();
  };

  /* ---------- derived ---------- */
  const avgRating = (a: Artwork) => (a.ratingCount > 0 ? (a.rating / 10).toFixed(1) : '0.0');

  // Avoid hydration mismatch flash
  const loginPromptRef = useModalA11y<HTMLDivElement>(loginPromptOpen, () =>
    setLoginPromptOpen(false),
  );

  if (!mounted) return null;

  return (
    <div className="min-h-screen font-sans selection:bg-theme-accent selection:text-white transition-colors duration-300">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {/* Sticky Header */}
      <header className="sticky top-0 z-50 bg-theme-bg/80 backdrop-blur-md border-b border-theme-border transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 -ml-2 text-theme-text/80 hover:text-theme-text focus:outline-none"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={24} />
            </button>
            <button
              onClick={handleResetAll}
              className="group flex items-center gap-3 font-display font-semibold text-lg sm:text-2xl tracking-tight text-left hover:opacity-90 transition-all duration-300 hover:-translate-y-0.5"
            >
              <img
                src="/creativenooklogo.svg"
                alt="Creative Nook Logo"
                className="h-8 w-8 sm:h-10 sm:w-10 min-w-[32px] sm:min-w-[40px] flex-shrink-0 object-contain rounded-sm transition-transform duration-300 group-hover:scale-105 group-hover:shadow-sm"
              />
              Creative Nook
            </button>
          </div>
          <Navigation
            onResetAll={handleResetAll}
            onSelectPage={(page) => {
              setCurrentView(page);
            }}
            currentView={currentView}
            onSelectCustomArt={() => {
              if (!isLoggedIn) {
                setLoginPromptOpen(true);
              } else {
                setCurrentView('custom_art');
              }
            }}
            isActiveCustomArt={currentView === 'custom_art'}
          />
          <div className="flex items-center gap-3 sm:gap-6">
            {/* Hide theme and user auth icons on mobile (moved to drawer) */}
            <div className="hidden lg:flex items-center gap-6">
              <button
                onClick={toggleTheme}
                className="p-2 hover:bg-theme-border rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-theme-accent"
                aria-label="Toggle Theme"
              >
                {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
              </button>

              {isLoggedIn ? (
                <div className="flex items-center gap-3 sm:gap-6">
                  {userRole === 'admin' && (
                    <button
                      onClick={() => setAdminOpen(true)}
                      className="items-center gap-2 bg-theme-text text-theme-bg px-3 py-1 rounded-sm hover:opacity-80 transition-opacity focus:outline-none"
                    >
                      <span className="hidden sm:inline text-xs font-bold uppercase tracking-widest">
                        Admin
                      </span>
                      <span className="sm:hidden text-[10px] font-bold uppercase tracking-widest">
                        Admin
                      </span>
                    </button>
                  )}
                  {userRole === 'buyer' && (
                    <>
                      <button
                        onClick={() => setSellerOnboardingOpen(true)}
                        className="hidden lg:flex items-center gap-2 hover:text-theme-accent transition-colors focus:outline-none border border-theme-border px-3 py-1.5 rounded-full text-xs uppercase tracking-widest font-semibold"
                      >
                        Sell with us
                      </button>
                      <button
                        onClick={() => setBuyerDashOpen(true)}
                        className="flex items-center gap-2 hover:text-theme-accent transition-colors focus:outline-none"
                      >
                        <User size={20} />
                        <span className="hidden sm:inline text-sm font-medium">My Collection</span>
                      </button>
                    </>
                  )}
                  {userRole === 'seller' && (
                    <button
                      onClick={() => setStudioOpen(true)}
                      className="flex items-center gap-2 hover:text-theme-accent transition-colors focus:outline-none"
                    >
                      <Palette size={20} />
                      <span className="hidden sm:inline text-sm font-medium">My Studio</span>
                    </button>
                  )}
                  <button
                    onClick={() => setProfileModalOpen(true)}
                    className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider hover:border-theme-accent hover:text-theme-accent transition-colors focus:outline-none shadow-sm"
                    title="View & Edit Profile, Address & Details"
                  >
                    <User size={15} />
                    <span className="hidden md:inline">Profile</span>
                  </button>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 hover:text-theme-accent text-red-500 transition-colors focus:outline-none"
                  >
                    <LogOut size={20} className="sm:hidden" />
                    <span className="hidden sm:inline text-sm font-medium uppercase tracking-widest">
                      Logout
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="flex items-center gap-2 hover:text-theme-accent transition-colors focus:outline-none"
                >
                  <User size={20} />
                  <span className="hidden sm:inline text-sm font-medium">Sign In</span>
                </button>
              )}
            </div>
            <button
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-2 hover:text-theme-accent transition-colors focus:outline-none relative"
            >
              <ShoppingBag size={20} />
              <span className="text-sm font-medium hidden sm:inline">Cart</span>
              {cartItems.length > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-theme-accent text-white text-[10px] w-4 h-4 flex items-center justify-center rounded-full font-bold">
                  {cartItems.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* CUSTOM ART PROMPT MODAL */}
        {loginPromptOpen && (
          <div
            ref={loginPromptRef}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
          >
            <div className="bg-theme-card border border-theme-border w-full max-w-md p-8 shadow-2xl rounded-sm text-center relative">
              <button
                onClick={() => setLoginPromptOpen(false)}
                className="absolute top-4 right-4 text-theme-text/70 hover:text-theme-text"
              >
                <X size={20} />
              </button>
              <h2 className="font-display text-2xl mb-2">Authentication Required</h2>
              <p className="text-sm opacity-70 mb-8 font-sans">
                To commission a custom piece, please log in or create an account.
              </p>
              <div className="flex gap-4">
                <button
                  onClick={() => {
                    setLoginPromptOpen(false);
                    setPendingCustomArt(true);
                    setAuthModalOpen(true);
                  }}
                  className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest hover:opacity-80 transition-opacity"
                >
                  Login
                </button>
                <button
                  onClick={() => {
                    setLoginPromptOpen(false);
                    setPendingCustomArt(true);
                    setAuthModalOpen(true);
                  }}
                  className="w-full border border-theme-border text-theme-text px-6 py-3 text-xs uppercase tracking-widest hover:bg-theme-border transition-colors"
                >
                  Sign Up
                </button>
              </div>
            </div>
          </div>
        )}

        {currentView === 'custom_art' ? (
          <CustomArtForm
            user={
              user
                ? {
                    id: user.id,
                    email: user.primaryEmailAddress?.emailAddress ?? '',
                    name:
                      user.fullName ?? user.primaryEmailAddress?.emailAddress?.split('@')[0] ?? '',
                  }
                : null
            }
            getToken={getToken}
            onBackToGallery={() => setCurrentView('gallery')}
          />
        ) : currentView === 'secondary_exchange' ? (
          <Suspense fallback={null}>
            <SecondaryExchange
              onExploreArtwork={() => setCurrentView('gallery')}
              isLoggedIn={isLoggedIn}
              getToken={getToken}
              onRequestLogin={() => setAuthModalOpen(true)}
            />
          </Suspense>
        ) : currentView === 'optical_protocol' ||
          currentView === 'b2b_staging' ||
          currentView === 'private_vault' ? (
          <PlaceholderPage page={currentView} onBackToGallery={() => setCurrentView('gallery')} />
        ) : (
          <>
            {/* Hero Section */}
            <section className="relative h-[85vh] flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0 z-0">
                <img
                  src="https://images.unsplash.com/photo-1513364776144-60967b0f800f?ixlib=rb-4.0.3&auto=format&fit=crop&w=2000&q=80"
                  alt="Art Studio"
                  className="w-full h-full object-cover opacity-90"
                />
                {/* Subtle gradient overlay to ensure text legibility */}
                <div
                  className={`absolute inset-0 transition-colors duration-300 ${theme === 'dark' ? 'bg-black/60' : 'bg-black/40'}`}
                ></div>
              </div>
              <div className="relative z-10 text-center text-white px-6 max-w-4xl mx-auto">
                <h1 className="font-display text-5xl md:text-7xl lg:text-8xl font-normal leading-tight mb-6 drop-shadow-lg">
                  Art for the <br />
                  <i className="font-serif italic text-theme-accent drop-shadow-md">curious</i>{' '}
                  mind.
                </h1>
                <p className="text-lg md:text-xl font-light max-w-xl mx-auto mb-10 opacity-90 drop-shadow-md">
                  Discover one-of-a-kind pieces from independent artists around the globe. Curated
                  for spaces that tell a story.
                </p>
                <button
                  onClick={() =>
                    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="bg-theme-accent hover:bg-white hover:text-black text-white px-8 py-4 text-sm uppercase tracking-widest transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-white/50"
                >
                  Explore the Collection
                </button>
              </div>
            </section>

            {/* Curator's Pick Section */}
            <CuratorsPick artworks={artworks} onProductClick={handleProductClick} />

            {/* Filter and Grid Section */}
            <section id="catalog" className="max-w-7xl mx-auto px-6 py-24">
              <div className="flex flex-col md:flex-row justify-between items-end mb-16 gap-6">
                <div>
                  <h2 className="font-display text-4xl md:text-5xl mb-4">{'Explore Artwork'}</h2>

                  <div className="mb-4">
                    <input
                      type="text"
                      placeholder="Search artworks, artists..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full md:w-96 bg-theme-bg border border-theme-border p-3 text-sm focus:border-theme-accent outline-none font-sans"
                    />
                  </div>
                  {/* Selected Filter Chips */}
                  <div className="flex flex-wrap gap-2">
                    {filters.medium && (
                      <span className="px-2 py-1 text-xs bg-theme-border rounded-full flex items-center gap-1">
                        {filterLabelFor('medium', filters.medium)}{' '}
                        <button onClick={() => removeFilterChip('medium')}>x</button>
                      </span>
                    )}
                    {filters.format && (
                      <span className="px-2 py-1 text-xs bg-theme-border rounded-full flex items-center gap-1">
                        {filterLabelFor('format', filters.format)}{' '}
                        <button onClick={() => removeFilterChip('format')}>x</button>
                      </span>
                    )}
                    {filters.valuation && (
                      <span className="px-2 py-1 text-xs bg-theme-border rounded-full flex items-center gap-1">
                        {filterLabelFor('valuation', filters.valuation)}{' '}
                        <button onClick={() => removeFilterChip('valuation')}>x</button>
                      </span>
                    )}
                    {filters.scale && (
                      <span className="px-2 py-1 text-xs bg-theme-border rounded-full flex items-center gap-1">
                        {filterLabelFor('scale', filters.scale)}{' '}
                        <button onClick={() => removeFilterChip('scale')}>x</button>
                      </span>
                    )}
                    {filters.availability && (
                      <span className="px-2 py-1 text-xs bg-theme-border rounded-full flex items-center gap-1">
                        {filterLabelFor('availability', filters.availability)}{' '}
                        <button onClick={() => removeFilterChip('availability')}>x</button>
                      </span>
                    )}
                    {(filters.medium ||
                      filters.format ||
                      filters.valuation ||
                      filters.scale ||
                      filters.availability) && (
                      <button
                        onClick={() => setFilters(initialCatalogFilters)}
                        className="px-2 py-1 text-xs text-red-500 hover:underline"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 text-sm font-sans uppercase tracking-widest text-theme-text/80">
                  <button
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden flex items-center gap-2 border-b border-theme-border pb-1"
                  >
                    <Filter size={16} />
                    <span className="opacity-70">Filters</span>
                  </button>
                  <div className="flex items-center gap-2 border-b border-theme-border pb-1">
                    <span className="opacity-70">Sort</span>
                    <select
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      className="bg-transparent focus:outline-none cursor-pointer"
                    >
                      <option value="newest" className="bg-theme-card">
                        Newest
                      </option>
                      <option value="price_desc" className="bg-theme-card">
                        Price: High to Low
                      </option>
                      <option value="price_asc" className="bg-theme-card">
                        Price: Low to High
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row gap-12">
                {/* Sidebar */}
                <div className="hidden lg:block w-64 shrink-0">
                  <FilterSidebar filters={filters} setFilters={setFilters} />
                </div>

                {/* Grid */}
                <div className="flex-1">
                  <div className="columns-1 sm:columns-2 xl:columns-3 gap-8 space-y-8">
                    {artworks.map((art) => {
                      const isWishlisted = wishlist.includes(String(art.id));
                      return (
                        <div
                          key={art.id}
                          className="break-inside-avoid group cursor-pointer animate-fade-in"
                        >
                          <div
                            className="relative w-full overflow-hidden bg-theme-card mb-4 rounded-sm border border-theme-border transition-colors duration-300 shadow-sm group-hover:shadow-md"
                            onClick={() => handleProductClick(art)}
                          >
                            <LiveActivityBadge productId={String(art.id)} />

                            <img
                              src={art.imageUrl ?? '/creativenooklogo.svg'}
                              alt={`"${art.title}", an original artwork on Creative Nook.`}
                              className="w-full h-auto object-cover transition-transform duration-700 group-hover:scale-105"
                              loading="lazy"
                            />

                            {/* Trust Badge overlaying the image slightly */}
                            <div className="absolute top-3 right-3 bg-theme-bg/85 backdrop-blur-md text-theme-text rounded-full py-1.5 px-3 flex items-center gap-2 text-xs font-medium border border-theme-border/50 shadow-sm opacity-90 group-hover:opacity-100 transition-opacity">
                              <span className="w-5 h-5 rounded-full bg-theme-accent text-white flex items-center justify-center text-[10px] font-bold">
                                {(art.sellerName ?? 'A').charAt(0)}
                              </span>
                              <span>{(art.sellerName ?? 'Artist').split(' ')[0]}</span>
                              <span className="text-theme-accent font-semibold flex items-center gap-0.5">
                                <Star size={12} fill="currentColor" />
                                {avgRating(art)}
                              </span>
                            </div>
                          </div>

                          <div className="flex justify-between items-start mt-4 px-1">
                            <div>
                              <h3
                                onClick={() => handleProductClick(art)}
                                className="font-display text-xl mb-1 group-hover:text-theme-accent transition-colors duration-300"
                              >
                                {art.title}
                              </h3>

                              {/* Product Rating & Action */}
                              <div className="flex items-center gap-3 text-sm text-theme-text/70 mt-1">
                                <div className="flex items-center gap-1">
                                  <Star size={12} fill="currentColor" className="text-yellow-500" />
                                  <span className="text-xs">
                                    {avgRating(art)} ({art.ratingCount})
                                  </span>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleWishlist(art.id);
                                  }}
                                  className="hover:text-theme-accent transition-colors"
                                >
                                  <Heart
                                    size={14}
                                    fill={isWishlisted ? 'currentColor' : 'none'}
                                    className={isWishlisted ? 'text-red-500' : ''}
                                  />
                                </button>
                              </div>
                            </div>
                            <span className="font-medium font-sans text-theme-accent">
                              {formatPaise(art.preGstPrice)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {loadingArtworks && (
                    <div className="text-center py-24 opacity-60 text-sm uppercase tracking-widest animate-pulse">
                      Curating the collection…
                    </div>
                  )}
                  {!loadingArtworks && artworks.length === 0 && (
                    <div className="text-center py-24">
                      <p className="font-display text-2xl mb-2">No artworks found</p>
                      <p className="text-sm opacity-70">
                        Adjust your filters or search to discover more pieces.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}

        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            onAuthenticated={async () => {
              setAuthModalOpen(false);
              const token = await getToken();
              try {
                const data = await api.get<{ user: { role: string }; role: string }>(
                  '/api/me',
                  token,
                );
                setUserRole(
                  data.role === 'admin'
                    ? 'admin'
                    : data.user?.role === 'seller'
                      ? 'seller'
                      : 'buyer',
                );
              } catch {
                /* role falls back to buyer */
              }
              if (pendingCustomArt) {
                setPendingCustomArt(false);
                setCurrentView('custom_art');
              }
            }}
          />
        </Suspense>

        <Suspense fallback={null}>
          <CheckoutModal
            isOpen={checkoutModalOpen}
            onClose={() => setCheckoutModalOpen(false)}
            cartItems={cartItems}
            getToken={getToken}
            userEmail={user?.primaryEmailAddress?.emailAddress ?? ''}
            userName={user?.fullName ?? ''}
            onSuccess={handleCheckoutSuccess}
          />
        </Suspense>
        <Suspense fallback={null}>
          <CartDrawer
            isOpen={cartOpen}
            onClose={() => setCartOpen(false)}
            items={cartItems}
            removeItem={removeFromCart}
            onCheckout={handleCheckout}
          />
        </Suspense>

        {selectedProduct && (
          <Suspense fallback={null}>
            <ProductModal
              product={selectedProduct}
              reviews={selectedReviews}
              isWishlisted={wishlist.includes(String(selectedProduct.id))}
              onClose={() => setSelectedProduct(null)}
              onSubmitReview={async () => {
                const data = await api.get<{ artwork: Artwork; reviews: Review[] }>(
                  `/api/artworks/${selectedProduct.id}`,
                );
                setSelectedReviews(data.reviews);
              }}
              onAddToCart={handleAddToCart}
              onToggleWishlist={toggleWishlist}
              getToken={getToken}
            />
          </Suspense>
        )}

        <Suspense fallback={null}>
          <SellerOnboarding
            isOpen={sellerOnboardingOpen}
            onClose={() => setSellerOnboardingOpen(false)}
            getToken={getToken}
            userName={user?.fullName ?? ''}
            onSuccess={handleSellerSuccess}
          />
        </Suspense>

        {studioOpen && (
          <Suspense fallback={null}>
            <MyStudio
              getToken={getToken}
              sellerProfile={sellerProfile}
              onClose={() => setStudioOpen(false)}
              onOpenProfile={() => {
                setStudioOpen(false);
                setProfileModalOpen(true);
              }}
            />
          </Suspense>
        )}

        {buyerDashOpen && (
          <Suspense fallback={null}>
            <BuyerDashboard
              getToken={getToken}
              onClose={() => setBuyerDashOpen(false)}
              onLogout={handleLogout}
              onViewCertificate={(p) => setCertificatePurchase(p)}
              onViewInvoice={(o) => setInvoiceOrder(o)}
              onOpenProfile={() => {
                setBuyerDashOpen(false);
                setProfileModalOpen(true);
              }}
            />
          </Suspense>
        )}

        {profileModalOpen && (
          <ProfileModal
            isOpen={profileModalOpen}
            onClose={() => setProfileModalOpen(false)}
            getToken={getToken}
            userEmail={user?.primaryEmailAddress?.emailAddress ?? ''}
            userName={user?.fullName ?? ''}
            userRole={userRole}
          />
        )}

        {adminOpen && (
          <Suspense fallback={null}>
            <AdminDashboard getToken={getToken} onClose={() => setAdminOpen(false)} />
          </Suspense>
        )}

        {certificatePurchase && (
          <CertificateModal
            order={certificatePurchase}
            onClose={() => setCertificatePurchase(null)}
          />
        )}

        {invoiceOrder && (
          <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
        )}

        <MobileFilterDrawer
          isOpen={mobileFilterOpen}
          onClose={() => setMobileFilterOpen(false)}
          filters={filters}
          setFilters={setFilters}
        />

        <MobileDrawer
          isOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          isLoggedIn={isLoggedIn}
          userRole={userRole}
          userEmail={user?.primaryEmailAddress?.emailAddress}
          userName={user?.fullName || user?.primaryEmailAddress?.emailAddress?.split('@')[0]}
          theme={theme}
          toggleTheme={toggleTheme}
          currentView={currentView}
          isActiveCustomArt={currentView === 'custom_art'}
          onResetAll={handleResetAll}
          onSelectPage={(page) => setCurrentView(page)}
          onSelectCustomArt={() => {
            if (!isLoggedIn) setLoginPromptOpen(true);
            else setCurrentView('custom_art');
          }}
          onLogout={handleLogout}
          onLoginClick={() => setAuthModalOpen(true)}
          onAdminClick={() => setAdminOpen(true)}
          onStudioClick={() => setStudioOpen(true)}
          onCollectionClick={() => setBuyerDashOpen(true)}
          onSellClick={() => setSellerOnboardingOpen(true)}
          onProfileClick={() => setProfileModalOpen(true)}
        />
      </main>

      <Footer onPrivacyClick={() => setPrivacyOpen(true)} />
      {privacyOpen && <PrivacyPolicyModal onClose={() => setPrivacyOpen(false)} />}
    </div>
  );
}

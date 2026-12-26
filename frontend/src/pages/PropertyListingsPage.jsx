// pages/PropertyListingsPage.jsx
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MapPin,
  Building2,
  DollarSign,
  Bed,
  Bath,
  Car,
  Sparkles,
  Trees,
  Waves,
  Search,
  SlidersHorizontal,
  ArrowLeft,
  ArrowRight,
  LayoutGrid,
  Rows3,
  Bot,
  RefreshCw,
  X,
  Navigation,
  Loader2
} from 'lucide-react';
import PropertyCard from '../component/PropertyCard';
import { API } from '../config/api.js';
import { cachedFetch } from '../utils/fastCache.js';
import { recordSearchSignals } from '../utils/userPreferences.js';
import BackButton from '../component/BackButton';
import AIAssistantModal from '../component/AIAssistantModal';
import useDebounce from '../hooks/useDebounce';
import SEO from '../component/SEO';

const PropertyCardSkeleton = ({ listLayout }) => (
  <div className={`overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-neutral-900/60 shadow-md animate-pulse ${
    listLayout ? 'flex flex-col md:flex-row gap-4' : 'h-full'
  }`}>
    <div className={`relative bg-slate-200 dark:bg-neutral-800/80 overflow-hidden ${
      listLayout ? 'w-full md:w-[260px] h-48 md:h-auto' : 'aspect-[16/10] w-full'
    }`}>
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 dark:via-white/5 to-transparent animate-pulse" />
    </div>
    <div className="p-4 flex-1 space-y-3">
      <div className="flex justify-between items-center">
        <div className="h-5 w-24 bg-slate-200 dark:bg-neutral-800 rounded-md" />
        <div className="h-4 w-12 bg-slate-100 dark:bg-neutral-800/60 rounded-full" />
      </div>
      <div className="h-4 w-3/4 bg-slate-200 dark:bg-neutral-800/80 rounded" />
      <div className="h-3 w-1/2 bg-slate-100 dark:bg-neutral-800/60 rounded" />
      <div className="pt-2 flex items-center gap-3 border-t border-slate-100 dark:border-white/5">
        <div className="h-3 w-14 bg-slate-100 dark:bg-neutral-800/60 rounded" />
        <div className="h-3 w-14 bg-slate-100 dark:bg-neutral-800/60 rounded" />
        <div className="h-3 w-16 bg-slate-100 dark:bg-neutral-800/60 rounded" />
      </div>
    </div>
  </div>
);

const PropertyListingsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState('grid');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [properties, setProperties] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const abortControllerRef = React.useRef(null);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          if (res.ok) {
            const data = await res.json();
            const detectedCity =
              data.address?.city ||
              data.address?.town ||
              data.address?.village ||
              data.address?.suburb ||
              data.address?.county ||
              data.address?.state_district ||
              data.address?.state ||
              '';
            if (detectedCity) {
              setFilters((prev) => ({ ...prev, location: detectedCity }));
            }
          }
        } catch (err) {
          console.error("Location error:", err);
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        console.warn("Location error:", err);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Initialize filters from searchParams or defaults
  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    location: searchParams.get('city') || '',
    status: searchParams.get('status') || '',
    type: searchParams.get('propertyType') 
      ? searchParams.get('propertyType').charAt(0).toUpperCase() + searchParams.get('propertyType').slice(1) 
      : 'Any type',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    beds: searchParams.get('bedrooms') ? `${searchParams.get('bedrooms')}+ beds` : 'Any beds',
    baths: 'Any baths',
    amenities: {
      parking: searchParams.get('parking') === 'true',
      pool: (searchParams.get('amenities') || '').includes('pool'),
      garden: (searchParams.get('amenities') || '').includes('garden'),
      newBuilds: (searchParams.get('tags') || '').includes('new'),
    },
    sort: 'Newest',
  });

  // Debounced values for text search and numeric filters
  const debouncedSearch = useDebounce(filters.search, 400);
  const debouncedLocation = useDebounce(filters.location, 400);
  const debouncedMinPrice = useDebounce(filters.minPrice, 400);
  const debouncedMaxPrice = useDebounce(filters.maxPrice, 400);

  // Keep state updated if URL query parameters change (e.g. from Home search or header)
  useEffect(() => {
    const kw = searchParams.get('search') || '';
    const city = searchParams.get('city') || '';
    const status = searchParams.get('status') || '';
    const pType = searchParams.get('propertyType');
    const beds = searchParams.get('bedrooms');
    const minP = searchParams.get('minPrice') || '';
    const maxP = searchParams.get('maxPrice') || '';
    const parking = searchParams.get('parking') === 'true';
    const am = searchParams.get('amenities') || '';
    const tg = searchParams.get('tags') || '';

    setFilters((prev) => ({
      ...prev,
      search: kw,
      location: city,
      status: status,
      type: pType ? pType.charAt(0).toUpperCase() + pType.slice(1) : prev.type,
      beds: beds ? `${beds}+ beds` : prev.beds,
      minPrice: minP,
      maxPrice: maxP,
      amenities: {
        parking: parking || prev.amenities.parking,
        pool: am.includes('pool') || prev.amenities.pool,
        garden: am.includes('garden') || prev.amenities.garden,
        newBuilds: tg.includes('new') || prev.amenities.newBuilds,
      }
    }));
    setPage(1);
  }, [searchParams]);

  // Reset to page 1 whenever search criteria change (skipping initial mount)
  const isInitialFilterMount = React.useRef(true);
  useEffect(() => {
    if (isInitialFilterMount.current) {
      isInitialFilterMount.current = false;
      return;
    }
    setPage(1);
  }, [
    debouncedSearch,
    debouncedLocation,
    debouncedMinPrice,
    debouncedMaxPrice,
    filters.status,
    filters.type,
    filters.beds,
    filters.amenities.parking,
    filters.amenities.pool,
    filters.amenities.garden,
    filters.amenities.newBuilds,
  ]);

  const handlePageChange = (newPage) => {
    setPage(newPage);
    window.scrollTo({ top: 100, behavior: 'smooth' });
  };

  const toggleAmenity = (key) => {
    setFilters((prev) => ({
      ...prev,
      amenities: { ...prev.amenities, [key]: !prev.amenities[key] },
    }));
  };

  const fetchProperties = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      setLoading(true);
      setError(null);

      const query = new URLSearchParams({
        page,
        limit: pageSize,
        sort:
          filters.sort === 'Newest'
            ? 'latest'
            : filters.sort === 'Most Popular'
            ? 'popular'
            : filters.sort === 'Price: Low to High'
            ? 'price_low'
            : filters.sort === 'Price: High to Low'
            ? 'price_high'
            : 'latest',
      });

      if (debouncedSearch?.trim()) query.append('search', debouncedSearch.trim());
      if (debouncedLocation?.trim()) query.append('city', debouncedLocation.trim());
      if (filters.status) query.append('status', filters.status);
      if (filters.type && filters.type !== 'Any type') {
        query.append('propertyType', filters.type.toLowerCase());
      }
      if (debouncedMinPrice) query.append('minPrice', debouncedMinPrice);
      if (debouncedMaxPrice) query.append('maxPrice', debouncedMaxPrice);

      if (filters.beds && filters.beds !== 'Any beds') {
        const match = filters.beds.match(/\d+/);
        if (match) query.append('bedrooms', match[0]);
      }

      const activeAmenities = [];
      if (filters.amenities.pool) activeAmenities.push('pool');
      if (filters.amenities.garden) activeAmenities.push('garden');
      if (activeAmenities.length > 0) query.append('amenities', activeAmenities.join(','));
      if (filters.amenities.parking) query.append('parking', 'true');
      if (filters.amenities.newBuilds) query.append('tags', 'new_launch');

      const trackedAmenities = [...activeAmenities];
      if (filters.amenities.parking) trackedAmenities.push('parking');

      recordSearchSignals({
        query: debouncedSearch,
        city: debouncedLocation,
        propertyType: filters.type,
        status: filters.status,
        minPrice: debouncedMinPrice,
        maxPrice: debouncedMaxPrice,
        bedrooms: filters.beds,
        amenities: trackedAmenities,
        source: 'listings_filter',
      });

      const data = await cachedFetch(`${API.properties.filter}?${query.toString()}`, {
        signal: controller.signal,
        ttlMs: 30000,
      });

      if (data.properties) {
        setProperties(data.properties);
        setTotalPages(data.totalPages || 1);
        setTotalResults(data.totalResults !== undefined ? data.totalResults : data.properties.length);
      } else if (data.data) {
        setProperties(data.data);
        setTotalPages(1);
        setTotalResults(data.data.length);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error(err);
      setError(err.message);
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false);
      }
    }
  };

  // Re-fetch automatically with debouncing
  useEffect(() => {
    fetchProperties();
  }, [
    page,
    pageSize,
    filters.sort,
    debouncedSearch,
    debouncedLocation,
    debouncedMinPrice,
    debouncedMaxPrice,
    filters.status,
    filters.type,
    filters.beds,
    filters.amenities.parking,
    filters.amenities.pool,
    filters.amenities.garden,
    filters.amenities.newBuilds,
  ]);

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setPage(1);
    fetchProperties();
  };

  const handleResetFilters = () => {
    setFilters({
      search: '',
      location: '',
      status: '',
      type: 'Any type',
      minPrice: '',
      maxPrice: '',
      beds: 'Any beds',
      baths: 'Any baths',
      amenities: {
        parking: false,
        pool: false,
        garden: false,
        newBuilds: false,
      },
      sort: 'Newest',
    });
    setSearchParams({});
    setPage(1);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://estatevault.com';
  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Listings', path: '/Listing' },
  ];

  return (
    <section className="max-w-7xl sm:px-6 mt-8 mx-auto mb-12 px-4">
      <SEO
        title="Verified Property Listings | Buy & Rent Luxury Homes - EstateVault"
        description="Browse all verified luxury apartments, houses, villas, and penthouses. Filter by price, bedrooms, property type, and city with instant AI recommendations."
        keywords={['property listings', 'real estate search', 'buy apartment', 'rent home', 'luxury real estate', 'EstateVault']}
        canonical={`${origin}/Listing`}
        breadcrumbs={breadcrumbs}
      />
      {/* Top Navigation Row with Back Button */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <BackButton label="Back to Home" fallback="/" />

        {/* AI Assistant Quick Trigger */}
        <button
          onClick={() => setAiModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-purple-300 bg-purple-500/15 border border-purple-500/30 hover:bg-purple-500/25 transition-all font-geist cursor-pointer shadow-sm shadow-purple-500/10"
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-400 stroke-[1.8]" />
          <span>Ask AI Matchmaker</span>
        </button>
      </div>

      <div className="relative overflow-hidden shadow-[0px_0px_0px_1px_rgba(255,255,255,0.06),0px_12px_36px_-12px_rgba(0,0,0,0.6)] bg-black/80 border border-white/10 rounded-3xl sm:rounded-[36px] backdrop-blur-2xl">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-white/5 to-transparent" />
        </div>

        <div className="relative p-4 sm:p-8">
          {/* Header + total count + View Switcher */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6 pb-4 border-b border-white/10">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-500/10 border border-blue-500/20 dark:border-white/10 rounded-full inline-flex px-3 py-1 items-center gap-2 font-geist">
                <SlidersHorizontal className="w-3.5 h-3.5 stroke-[1.5]" />
                <span>Search results</span>
              </p>
              <h1 className="mt-2 text-2xl sm:text-3xl text-neutral-100 font-geist tracking-tight font-medium">
                Homes matching your criteria
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-neutral-400 font-geist">
                Refine filters or ask AI to find the perfect home from our verified inventory.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                onClick={() => setView('grid')}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors ${
                  view === 'grid'
                    ? 'bg-slate-900 text-white keep-white dark:bg-white dark:text-neutral-900 shadow-sm border-transparent'
                    : 'border-white/10 bg-white/5 text-neutral-300 hover:bg-white/10'
                }`}
                title="Grid view"
              >
                <LayoutGrid className="w-4 h-4 stroke-[1.5]" />
              </button>
              <button
                onClick={() => setView('list')}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors ${
                  view === 'list'
                    ? 'bg-slate-900 text-white keep-white dark:bg-white dark:text-neutral-900 shadow-sm border-transparent'
                    : 'border-white/10 bg-white/5 text-neutral-300 hover:bg-white/10'
                }`}
                title="List view"
              >
                <Rows3 className="w-4 h-4 stroke-[1.5]" />
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-[300px,minmax(0,1fr)] gap-6">
            {/* Filters panel */}
            <aside className="space-y-4">
              <div className="bg-black/40 border border-white/10 rounded-2xl p-4 sm:p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-white/10">
                  <h2 className="text-sm font-medium text-neutral-100 font-geist tracking-tight flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-neutral-400" />
                    Filters
                  </h2>
                  <button
                    type="button"
                    className="text-xs text-slate-600 hover:text-slate-950 dark:text-neutral-400 dark:hover:text-white font-geist cursor-pointer"
                    onClick={handleResetFilters}
                  >
                    Reset all
                  </button>
                </div>

                <form onSubmit={handleApplyFilters} className="space-y-4">
                  {/* Debounced Keyword Search */}
                  <div className="space-y-1.5">
                    <label className="text-xs text-neutral-300 font-geist">Keyword Search</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4 stroke-[1.5]" />
                      <input
                        type="text"
                        placeholder="Search title, street, luxury..."
                        value={filters.search}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, search: e.target.value }))
                        }
                        className="w-full pl-9 pr-8 py-2 rounded-xl text-xs sm:text-sm bg-black/40 text-white placeholder-white/40 border border-white/10 focus:outline-none focus:border-indigo-400 font-geist"
                      />
                      {filters.search && (
                        <button
                          type="button"
                          onClick={() => setFilters((prev) => ({ ...prev, search: '' }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:text-white/50 dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Status: Buy vs Rent */}
                  <div className="space-y-1.5">
                    <label className="text-xs text-neutral-300 font-geist">Listing Type</label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-white/5 border border-neutral-200/90 dark:border-white/10">
                      {[
                        { key: '', label: 'All' },
                        { key: 'for_sale', label: 'Buy' },
                        { key: 'for_rent', label: 'Rent' },
                      ].map((st) => (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => setFilters((prev) => ({ ...prev, status: st.key }))}
                          className={`py-1.5 rounded-lg text-xs font-semibold transition-all font-geist cursor-pointer ${
                            filters.status === st.key
                              ? 'bg-white text-indigo-600 shadow-sm border border-neutral-200/90 dark:bg-white dark:text-neutral-900 dark:border-transparent'
                              : 'bg-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Location with GPS Access & Debounce */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-neutral-300 font-geist">City / Location</label>
                      <button
                        type="button"
                        onClick={handleUseLocation}
                        disabled={locating}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-geist cursor-pointer transition-colors"
                        title="Auto-detect my current city via GPS"
                      >
                        {locating ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Navigation className="w-3 h-3 stroke-[2]" />
                        )}
                        <span>{locating ? 'Locating...' : 'Use my GPS'}</span>
                      </button>
                    </div>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4 stroke-[1.5]" />
                      <input
                        type="text"
                        placeholder="e.g. Mumbai, Hyderabad"
                        value={filters.location}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, location: e.target.value }))
                        }
                        className="w-full pl-9 pr-8 py-2 rounded-xl text-xs sm:text-sm bg-black/40 text-white placeholder-white/40 border border-white/10 focus:outline-none focus:border-indigo-400 font-geist"
                      />
                      {loading ? (
                        <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-400 w-3.5 h-3.5 animate-spin" />
                      ) : filters.location ? (
                        <button
                          type="button"
                          onClick={() => setFilters((prev) => ({ ...prev, location: '' }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:text-white/50 dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Property type */}
                  <div className="space-y-1.5">
                    <label className="text-xs text-neutral-300 font-geist">Property Type</label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4 stroke-[1.5]" />
                      <select
                        value={filters.type}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, type: e.target.value }))
                        }
                        className="w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm bg-neutral-900/90 text-white border border-white/10 focus:outline-none focus:border-indigo-400 font-geist cursor-pointer"
                      >
                        <option value="Any type">Any type</option>
                        <option value="House">House</option>
                        <option value="Apartment">Apartment</option>
                        <option value="Condo">Condo</option>
                        <option value="Penthouse">Penthouse</option>
                        <option value="Villa">Villa</option>
                        <option value="Land">Land / Plot</option>
                      </select>
                    </div>
                  </div>

                  {/* Price range */}
                  <div className="space-y-1.5">
                    <label className="text-xs text-neutral-300 font-geist">Price Range (₹)</label>
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                      <input
                        type="number"
                        placeholder="Min Price"
                        value={filters.minPrice}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, minPrice: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs bg-black/40 text-white placeholder-white/40 border border-white/10 focus:outline-none focus:border-indigo-400 font-geist font-mono"
                      />
                      <input
                        type="number"
                        placeholder="Max Price"
                        value={filters.maxPrice}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, maxPrice: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs bg-black/40 text-white placeholder-white/40 border border-white/10 focus:outline-none focus:border-indigo-400 font-geist font-mono"
                      />
                    </div>
                  </div>

                  {/* Bedrooms */}
                  <div className="space-y-1.5">
                    <label className="text-xs text-neutral-300 font-geist">Bedrooms</label>
                    <div className="relative">
                      <Bed className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 w-4 h-4 stroke-[1.5]" />
                      <select
                        value={filters.beds}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, beds: e.target.value }))
                        }
                        className="w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm bg-neutral-900/90 text-white border border-white/10 focus:outline-none focus:border-indigo-400 font-geist cursor-pointer"
                      >
                        <option value="Any beds">Any beds</option>
                        <option value="1+ beds">1+ beds</option>
                        <option value="2+ beds">2+ beds</option>
                        <option value="3+ beds">3+ beds</option>
                        <option value="4+ beds">4+ beds</option>
                      </select>
                    </div>
                  </div>

                  {/* Amenities */}
                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs text-neutral-300 font-geist">Amenities</p>
                    <div className="flex flex-wrap gap-2">
                      <AmenityChip
                        active={filters.amenities.parking}
                        onClick={() => toggleAmenity('parking')}
                        icon={<Car className="w-3.5 h-3.5 text-white/60" />}
                        label="Parking"
                      />
                      <AmenityChip
                        active={filters.amenities.newBuilds}
                        onClick={() => toggleAmenity('newBuilds')}
                        icon={<Sparkles className="w-3.5 h-3.5 text-amber-400" />}
                        label="New builds"
                      />
                      <AmenityChip
                        active={filters.amenities.garden}
                        onClick={() => toggleAmenity('garden')}
                        icon={<Trees className="w-3.5 h-3.5 text-emerald-400" />}
                        label="Garden"
                      />
                      <AmenityChip
                        active={filters.amenities.pool}
                        onClick={() => toggleAmenity('pool')}
                        icon={<Waves className="w-3.5 h-3.5 text-sky-400" />}
                        label="Pool"
                      />
                    </div>
                  </div>

                  {/* Apply Button */}
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold tracking-tight text-neutral-900 bg-white hover:bg-neutral-200 border-0 transition-all font-geist cursor-pointer shadow-md mt-2"
                  >
                    <Search className="w-4 h-4 stroke-[2]" />
                    <span>Apply Filters</span>
                  </button>
                </form>
              </div>
            </aside>

            {/* Results + Sort + Improved Pagination */}
            <div className="space-y-5">
              {/* Top Meta Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white/[0.02] p-3 rounded-2xl border border-white/5">
                <p className="text-xs text-neutral-400 font-geist">
                  Found <span className="text-white font-medium">{totalResults}</span> listings
                  {filters.location && <span> in "{filters.location}"</span>}
                  {filters.status && <span> for {filters.status === 'for_rent' ? 'Rent' : 'Sale'}</span>}
                </p>

                <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                  <label className="text-xs text-neutral-400 font-geist shrink-0">Sort by:</label>
                  <select
                    value={filters.sort}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, sort: e.target.value }))
                    }
                    className="flex-1 sm:flex-initial bg-black/50 text-xs text-neutral-200 border border-white/10 rounded-full px-3 py-1.5 font-geist focus:outline-none focus:border-indigo-400 cursor-pointer"
                  >
                    <option value="Newest">Newest First</option>
                    <option value="Most Popular">Most Popular</option>
                    <option value="Price: Low to High">Price: Low to High</option>
                    <option value="Price: High to Low">Price: High to Low</option>
                  </select>
                </div>
              </div>

              {/* Grid / List of Cards */}
              <div
                className={
                  view === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5'
                    : 'space-y-4'
                }
              >
                {loading ? (
                  Array.from({ length: pageSize || 6 }).map((_, idx) => (
                    <div
                      key={`skeleton-${idx}`}
                      className={view === 'list' ? 'md:grid md:grid-cols-[260px,minmax(0,1fr)] gap-4' : ''}
                    >
                      <PropertyCardSkeleton listLayout={view === 'list'} />
                    </div>
                  ))
                ) : error ? (
                  <div className="col-span-full py-16 text-center text-rose-400 font-geist">
                    {error}
                  </div>
                ) : properties.length === 0 ? (
                  <div className="col-span-full py-16 text-center bg-white/[0.01] rounded-2xl border border-white/5 font-geist">
                    <Building2 className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
                    <p className="text-neutral-300 text-sm font-medium">No properties match your filter criteria.</p>
                    <p className="text-neutral-500 text-xs mt-1">Try resetting your filters or ask our AI matchmaker.</p>
                    <button
                      onClick={handleResetFilters}
                      className="mt-4 px-4 py-2 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
                    >
                      Reset All Filters
                    </button>
                  </div>
                ) : (
                  properties.map((property) => (
                    <div
                      key={property._id || property.id}
                      className={view === 'list' ? 'md:grid md:grid-cols-[260px,minmax(0,1fr)] gap-4' : ''}
                    >
                      <PropertyCard property={property} listLayout={view === 'list'} />
                    </div>
                  ))
                )}
              </div>

              {/* Enhanced Pagination Controls */}
              {totalResults > 0 && (
                <div className="mt-8 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-xs text-neutral-400 font-geist">
                    Showing <span className="text-white font-medium">{(page - 1) * pageSize + 1}</span> to{' '}
                    <span className="text-white font-medium">{Math.min(page * pageSize, totalResults)}</span> of{' '}
                    <span className="text-white font-medium">{totalResults}</span> listings
                  </div>

                  {/* Page numbers & Arrows */}
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePageChange(Math.max(1, page - 1))}
                      disabled={page === 1}
                      className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-xs text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed font-geist transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                      <button
                        key={pNum}
                        type="button"
                        onClick={() => handlePageChange(pNum)}
                        className={`w-8 h-8 rounded-full text-xs font-medium transition-all font-geist cursor-pointer ${
                          page === pNum
                            ? 'bg-slate-900 text-white keep-white dark:bg-white dark:text-black font-bold shadow-md shadow-neutral-900/10'
                            : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-neutral-300 hover:bg-slate-100 hover:text-slate-950 dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        {pNum}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                      disabled={page >= totalPages}
                      className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-xs text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed font-geist transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <span>Next</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Page Size Selector */}
                  <div className="flex items-center gap-2 text-xs text-neutral-400 font-geist">
                    <span>Per page:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(1);
                      }}
                      className="bg-black/50 border border-white/10 rounded-lg px-2.5 py-1 text-white text-xs outline-none cursor-pointer"
                    >
                      <option value={6}>6</option>
                      <option value={9}>9</option>
                      <option value={12}>12</option>
                      <option value={18}>18</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* AI Property Matchmaker Modal */}
      <AIAssistantModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        properties={properties}
      />
    </section>
  );
};

const AmenityChip = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 text-xs font-medium tracking-tight rounded-full px-3 py-1.5 border backdrop-blur-sm transition-all font-geist cursor-pointer ${
      active
        ? 'bg-white text-neutral-900 border-white font-semibold'
        : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/80'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

export default PropertyListingsPage;

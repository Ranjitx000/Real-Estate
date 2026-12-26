// components/HeroSection.jsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { recordSearchSignals } from '../utils/userPreferences';
import { 
  MapPin, 
  Home, 
  Calendar, 
  ShieldCheck, 
  Building2, 
  DollarSign, 
  Bed, 
  Search, 
  Car, 
  Sparkles, 
  Trees, 
  Waves,
  ArrowRight,
  Navigation,
  Loader2
} from 'lucide-react';

const HeroSection = () => {
  const navigate = useNavigate();
  const [searchType, setSearchType] = useState('buy'); // 'buy' or 'rent'
  const [locating, setLocating] = useState(false);
  const [filters, setFilters] = useState({
    location: '',
    type: 'Any type',
    price: 'Any price',
    beds: 'Any beds'
  });

  const handleGetLocation = () => {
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
          console.error("Location detection error:", err);
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        console.warn("Location permission or signal failed:", err);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    const params = new URLSearchParams();

    // Buy vs Rent status
    params.set('status', searchType === 'rent' ? 'for_rent' : 'for_sale');

    // City / location
    if (filters.location?.trim()) {
      params.set('city', filters.location.trim());
    }

    // Property Type
    if (filters.type && filters.type !== 'Any type' && filters.type !== 'any') {
      params.set('propertyType', filters.type.toLowerCase());
    }

    // Bedrooms
    if (filters.beds && filters.beds !== 'Any beds' && filters.beds !== 'any') {
      const match = filters.beds.match(/\d+/);
      if (match) params.set('bedrooms', match[0]);
    }

    // Price range
    if (filters.price && filters.price !== 'Any price' && filters.price !== 'any') {
      if (filters.price.includes('Under ₹50')) {
        params.set('maxPrice', '5000000');
      } else if (filters.price.includes('₹50 Lakh - ₹1')) {
        params.set('minPrice', '5000000');
        params.set('maxPrice', '10000000');
      } else if (filters.price.includes('₹1 Crore - ₹2.5')) {
        params.set('minPrice', '10000000');
        params.set('maxPrice', '25000000');
      } else if (filters.price.includes('₹2.5 Crore - ₹5')) {
        params.set('minPrice', '25000000');
        params.set('maxPrice', '50000000');
      } else if (filters.price.includes('₹5 Crore+')) {
        params.set('minPrice', '50000000');
      }
    }

    recordSearchSignals({
      city: filters.location,
      propertyType: filters.type,
      status: searchType === 'rent' ? 'for_rent' : 'for_sale',
      minPrice: params.get('minPrice'),
      maxPrice: params.get('maxPrice'),
      bedrooms: params.get('bedrooms'),
      source: 'hero',
    });

    navigate(`/Listing?${params.toString()}`);
  };

  const handleQuickFilter = (paramName, paramValue) => {
    const params = new URLSearchParams();
    params.set(paramName, paramValue);
    recordSearchSignals({
      amenities: paramName === 'amenities' ? [paramValue] : paramName === 'parking' ? ['parking'] : [],
      query: paramName === 'tags' ? paramValue : '',
      source: 'quick_chip',
    });
    navigate(`/Listing?${params.toString()}`);
  };

  return (
    <section className="max-w-7xl sm:px-6 mt-8 mx-auto mb-8 px-4">
      <div className="relative sm:mt-12 overflow-hidden shadow-[0px_0px_0px_1px_rgba(255,255,255,0.06),0px_1px_1px_-0.5px_rgba(0,0,0,0.3),0px_12px_24px_-12px_rgba(0,0,0,0.5)] bg-black/80 border-white/10 border rounded-3xl sm:rounded-[40px] backdrop-blur">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-white/5 to-transparent"></div>
        </div>

        <div className="relative p-4 sm:p-8">
          <div className="flex gap-8 items-start">
            <div className="flex-1">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-300 bg-blue-500/10 border border-white/10 rounded-full px-3 py-1.5 font-geist">
                <MapPin className="w-3.5 h-3.5 stroke-[1.5]" />
                <span>Nationwide • Verified Listings</span>
              </div>
              
              <h1 className="text-[9.5vw] sm:text-[8vw] md:text-[6.5vw] lg:text-[6vw] leading-[0.95] font-medium text-neutral-100 tracking-tighter font-geist mt-4">
                Find your next home with confidence
              </h1>
              
              <p className="mt-3 sm:mt-4 text-base sm:text-lg leading-relaxed text-neutral-400 font-geist">
                Curated properties across top neighborhoods. Powerful search, AI smart matching, and verified sellers from offer to close.
              </p>
            </div>

            {/* Right side features - hidden on mobile */}
            <div className="hidden lg:block w-[22rem] pt-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-neutral-400 font-geist">
                  <Home className="w-4 h-4 stroke-[1.5]" />
                  <span>Single-family • Apartments • Penthouses</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-400 font-geist">
                  <Calendar className="w-4 h-4 stroke-[1.5]" />
                  <span>Same‑day tour scheduling</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-400 font-geist">
                  <ShieldCheck className="w-4 h-4 stroke-[1.5]" />
                  <span>Verified sellers & documentation</span>
                </div>
                
                <div className="border-white/10 border-t pt-4">
                  <p className="leading-relaxed text-sm text-neutral-400 font-geist">
                    EstateVault combines modern market intelligence with intuitive search. Save favorites, book live tours, and close effortlessly.
                  </p>
                  
                  <div className="grid grid-cols-3 gap-3 max-w-2xl mt-5">
                    <div className="rounded-xl bg-neutral-800/80 border border-white/10 p-3">
                      <div className="text-xl font-semibold tracking-tight text-neutral-100 font-geist">12K+</div>
                      <p className="text-[11px] text-neutral-400 mt-0.5 font-geist">Active Listings</p>
                    </div>
                    <div className="rounded-xl bg-neutral-800/80 border border-white/10 p-3">
                      <div className="text-xl font-semibold tracking-tight text-neutral-100 font-geist">4.9</div>
                      <p className="text-[11px] text-neutral-400 mt-0.5 font-geist">Client Rating</p>
                    </div>
                    <div className="rounded-xl bg-neutral-800/80 border border-white/10 p-3">
                      <div className="text-xl font-semibold tracking-tight text-neutral-100 font-geist">350+</div>
                      <p className="text-[11px] text-neutral-400 mt-0.5 font-geist">Verified Tours</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Media panel with search */}
          <div className="mt-6 sm:mt-8 relative rounded-2xl overflow-hidden border border-white/10 min-h-[520px] sm:min-h-[580px] lg:min-h-[60vh] flex flex-col justify-end">
            <img 
              src="/Hed.jpg"
              alt="Modern home exterior at sunset" 
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-indigo-950/90 via-black/45 to-black/15 pointer-events-none"></div>

            <div className="relative z-10 w-full p-4 sm:p-8 pt-20 sm:pt-28">
              <div className="max-w-3xl">
                <h2 className="hero-banner-heading text-2xl sm:text-4xl lg:text-5xl text-white drop-shadow-md font-geist tracking-tighter font-medium">
                  Explore curated homes near you
                </h2>
                <p className="hero-banner-subtext mt-2 text-white/90 text-xs sm:text-base leading-relaxed drop-shadow-sm font-geist">
                  Start with location and lifestyle filters. Switch between buy or rent seamlessly.
                </p>
              </div>

              {/* Search Form Box */}
              <div className="mt-4 sm:mt-5">
                <div 
                  className="hero-search-box w-full p-3 sm:p-4 bg-white/95 dark:bg-black/60 border border-neutral-200/90 dark:border-white/10 rounded-2xl backdrop-blur-xl shadow-2xl transition-colors" 
                  style={{ backdropFilter: 'blur(20px) saturate(180%)' }}
                >
                  {/* Buy/Rent Toggle - Segmented Pill Control */}
                  <div className="hero-toggle-container inline-flex p-1 rounded-2xl bg-neutral-100 dark:bg-white/10 border border-neutral-200/90 dark:border-white/10 max-w-full sm:max-w-xs w-full mb-3 shadow-inner">
                    <button
                      type="button"
                      onClick={() => setSearchType('buy')}
                      className={`hero-search-toggle flex-1 py-2 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-all font-geist cursor-pointer ${
                        searchType === 'buy'
                          ? 'active bg-white text-indigo-600 shadow-sm border border-neutral-200/90 dark:bg-white dark:text-neutral-900 dark:border-transparent'
                          : 'text-neutral-600 hover:text-neutral-900 bg-transparent border-transparent dark:text-white/70 dark:hover:text-white'
                      }`}
                    >
                      Buy Homes
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchType('rent')}
                      className={`hero-search-toggle flex-1 py-2 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-all font-geist cursor-pointer ${
                        searchType === 'rent'
                          ? 'active bg-white text-indigo-600 shadow-sm border border-neutral-200/90 dark:bg-white dark:text-neutral-900 dark:border-transparent'
                          : 'text-neutral-600 hover:text-neutral-900 bg-transparent border-transparent dark:text-white/70 dark:hover:text-white'
                      }`}
                    >
                      Rent Homes
                    </button>
                  </div>

                  {/* Search Inputs Grid */}
                  <form onSubmit={handleSearch}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                      {/* Location Input with User GPS Detection */}
                      <div className="relative">
                        <MapPin className="hero-input-icon absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 dark:text-white/50 w-4 h-4 stroke-[1.5]" />
                        <input
                          type="text"
                          placeholder="City (Mumbai, Hyd...)"
                          value={filters.location}
                          onChange={(e) => setFilters({ ...filters, location: e.target.value })}
                          className="hero-search-input w-full pl-9 sm:pl-10 pr-20 sm:pr-24 py-3 rounded-xl text-xs sm:text-sm bg-neutral-50 dark:bg-black/40 text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-white/40 border border-neutral-300 dark:border-white/10 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 font-geist"
                        />
                        <button
                          type="button"
                          onClick={handleGetLocation}
                          disabled={locating}
                          className="hero-gps-button absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-[10px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 dark:text-indigo-200 dark:bg-indigo-600/30 dark:hover:bg-indigo-600/50 dark:border-indigo-500/40 transition-all font-geist cursor-pointer whitespace-nowrap"
                          title="Auto-detect my current city via GPS"
                        >
                          {locating ? (
                            <Loader2 className="w-3 h-3 animate-spin text-indigo-600 dark:text-indigo-300" />
                          ) : (
                            <Navigation className="w-3 h-3 text-indigo-600 dark:text-indigo-300 stroke-[2]" />
                          )}
                          <span>{locating ? 'Locating...' : 'Near Me'}</span>
                        </button>
                      </div>

                      {/* Property Type Select */}
                      <div className="relative">
                        <Building2 className="hero-input-icon absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 dark:text-white/50 w-4 h-4 stroke-[1.5]" />
                        <select
                          value={filters.type}
                          onChange={(e) => setFilters({ ...filters, type: e.target.value })}
                          className="hero-search-select w-full pl-10 pr-6 py-3 rounded-xl text-xs sm:text-sm bg-neutral-50 dark:bg-neutral-900/90 text-neutral-900 dark:text-white border border-neutral-300 dark:border-white/10 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 font-geist cursor-pointer"
                        >
                          <option value="Any type">Any Property Type</option>
                          <option value="house">House / Independent</option>
                          <option value="apartment">Apartment / Flat</option>
                          <option value="villa">Luxury Villa</option>
                          <option value="condo">Condominium</option>
                          <option value="penthouse">Penthouse</option>
                          <option value="land">Plot / Land</option>
                        </select>
                      </div>

                      {/* Price Range Select */}
                      <div className="relative">
                        <DollarSign className="hero-input-icon absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 dark:text-white/50 w-4 h-4 stroke-[1.5]" />
                        <select
                          value={filters.price}
                          onChange={(e) => setFilters({ ...filters, price: e.target.value })}
                          className="hero-search-select w-full pl-10 pr-6 py-3 rounded-xl text-xs sm:text-sm bg-neutral-50 dark:bg-neutral-900/90 text-neutral-900 dark:text-white border border-neutral-300 dark:border-white/10 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 font-geist cursor-pointer"
                        >
                          <option value="Any price">Any Price</option>
                          <option value="Under ₹50 Lakh">Under ₹50 Lakh</option>
                          <option value="₹50 Lakh - ₹1 Crore">₹50 Lakh – ₹1 Crore</option>
                          <option value="₹1 Crore - ₹2.5 Crore">₹1 Crore – ₹2.5 Crore</option>
                          <option value="₹2.5 Crore - ₹5 Crore">₹2.5 Crore – ₹5 Crore</option>
                          <option value="₹5 Crore+">₹5 Crore+</option>
                        </select>
                      </div>

                      {/* Bedrooms Select */}
                      <div className="relative">
                        <Bed className="hero-input-icon absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 dark:text-white/50 w-4 h-4 stroke-[1.5]" />
                        <select
                          value={filters.beds}
                          onChange={(e) => setFilters({ ...filters, beds: e.target.value })}
                          className="hero-search-select w-full pl-10 pr-6 py-3 rounded-xl text-xs sm:text-sm bg-neutral-50 dark:bg-neutral-900/90 text-neutral-900 dark:text-white border border-neutral-300 dark:border-white/10 focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 font-geist cursor-pointer"
                        >
                          <option value="Any beds">Any Bedrooms</option>
                          <option value="1+ beds">1+ Bedrooms</option>
                          <option value="2+ beds">2+ Bedrooms</option>
                          <option value="3+ beds">3+ Bedrooms</option>
                          <option value="4+ beds">4+ Bedrooms</option>
                        </select>
                      </div>

                      {/* Submit Search Button */}
                      <button
                        type="submit"
                        className="hero-search-submit w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold tracking-tight text-white bg-indigo-600 hover:bg-indigo-500 dark:text-neutral-900 dark:bg-white dark:hover:bg-neutral-200 border-0 transition-all font-geist cursor-pointer shadow-lg shadow-indigo-600/30 dark:shadow-white/10"
                      >
                        <Search className="w-4 h-4 stroke-[2]" />
                        <span>Search Properties</span>
                      </button>
                    </div>
                  </form>

                  {/* Quick Filter Shortcut Pills */}
                  <div className="hero-quick-explore flex flex-wrap gap-2 mt-3 pt-3 border-t border-neutral-200 dark:border-white/10 items-center">
                    <span className="hero-quick-label text-[11px] text-neutral-500 dark:text-white/50 font-geist">Quick explore:</span>
                    <button
                      type="button"
                      onClick={() => handleQuickFilter('parking', 'true')}
                      className="hero-quick-pill inline-flex items-center gap-1.5 text-xs font-medium bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-700 dark:bg-white/5 dark:hover:bg-white/15 dark:border-white/10 dark:text-white/80 rounded-full px-3 py-1 transition-all font-geist cursor-pointer"
                    >
                      <Car className="w-3.5 h-3.5 text-neutral-600 dark:text-white/60" />
                      Parking
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFilter('tags', 'new_launch')}
                      className="hero-quick-pill inline-flex items-center gap-1.5 text-xs font-medium bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-700 dark:bg-white/5 dark:hover:bg-white/15 dark:border-white/10 dark:text-white/80 rounded-full px-3 py-1 transition-all font-geist cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                      New Builds
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFilter('amenities', 'garden')}
                      className="hero-quick-pill inline-flex items-center gap-1.5 text-xs font-medium bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-700 dark:bg-white/5 dark:hover:bg-white/15 dark:border-white/10 dark:text-white/80 rounded-full px-3 py-1 transition-all font-geist cursor-pointer"
                    >
                      <Trees className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Private Garden
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFilter('amenities', 'pool')}
                      className="hero-quick-pill inline-flex items-center gap-1.5 text-xs font-medium bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-700 dark:bg-white/5 dark:hover:bg-white/15 dark:border-white/10 dark:text-white/80 rounded-full px-3 py-1 transition-all font-geist cursor-pointer"
                    >
                      <Waves className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Swimming Pool
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;

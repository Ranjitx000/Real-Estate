import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, RotateCcw, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import PropertyCard from './PropertyCard';
import { API } from '../config/api.js';
import { cachedFetch } from '../utils/fastCache.js';
import { getRecommendationSignals, clearRecommendationHistory } from '../utils/userPreferences.js';

const RecommendedForYou = ({ limit = 3, title = 'Recommended For You' }) => {
  const [items, setItems] = useState([]);
  const [personalized, setPersonalized] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadRecommendations = useCallback(async (force = false) => {
    try {
      const signals = getRecommendationSignals();
      const data = await cachedFetch(API.recommendations.forYou, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...signals, limit }),
        ttlMs: 30000,
        force,
      });

      if (data?.data) {
        setItems(data.data);
        setPersonalized(Boolean(data.personalized));
      }
    } catch (err) {
      console.error('Failed to load recommendations:', err);
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    loadRecommendations();

    const handlePrefsUpdate = () => loadRecommendations(true);
    window.addEventListener('ev:prefs-updated', handlePrefsUpdate);
    return () => window.removeEventListener('ev:prefs-updated', handlePrefsUpdate);
  }, [loadRecommendations]);

  const handleReset = () => {
    clearRecommendationHistory();
  };

  if (!loading && items.length === 0) return null;

  return (
    <section className="max-w-7xl sm:px-6 mt-8 mx-auto mb-8 px-4">
      <div className="relative sm:mt-8 overflow-hidden shadow-[0px_0px_0px_1px_rgba(255,255,255,0.06),0px_1px_1px_-0.5px_rgba(0,0,0,0.3),0px_12px_24px_-12px_rgba(0,0,0,0.5)] bg-black/80 border-white/10 border rounded-3xl sm:rounded-[40px] backdrop-blur">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/10 via-white/5 to-transparent" />
        </div>

        <div className="relative p-4 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-purple-700 dark:text-purple-300 bg-purple-500/10 border border-purple-500/20 rounded-full px-3 py-1 mb-2 font-geist">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{personalized ? 'Tailored to your activity' : 'Smart Picks'}</span>
              </div>
              <h2 className="text-xl sm:text-2xl text-neutral-100 font-geist tracking-tighter font-medium">
                {title}
              </h2>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              {personalized && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-950 dark:text-neutral-300 dark:hover:text-white bg-white/5 hover:bg-white/10 rounded-full px-3 py-1.5 border border-white/10 cursor-pointer font-geist transition-colors"
                  title="Reset browsing personalization"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
              <Link
                to="/Listing"
                className="inline-flex items-center gap-1.5 text-sm text-neutral-200 bg-white/5 hover:bg-white/10 rounded-full px-3 py-1.5 border border-white/10 font-geist"
              >
                <span>Explore all</span>
                <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-72 rounded-xl bg-slate-100 dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {items.map((property) => (
                <PropertyCard key={property._id || property.id} property={property} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default RecommendedForYou;

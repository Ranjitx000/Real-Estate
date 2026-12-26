import React, { useState } from 'react';
import { 
  Sparkles, 
  X, 
  Send, 
  Building2, 
  MapPin, 
  TrendingUp, 
  CheckCircle, 
  ArrowRight,
  Bot,
  Zap,
  Sliders,
  DollarSign
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { API } from '../config/api';
import { cachedFetch } from '../utils/fastCache';
import { recordSearchSignals, recordPropertyInteraction } from '../utils/userPreferences';

const PRESET_PROMPTS = [
  "Find me luxury villas with swimming pool under ₹4 Cr",
  "Looking for a 3BHK apartment in Hyderabad under ₹1.5 Cr",
  "High-rise apartment for rent with parking",
  "Spacious 4BHK family house with garden & security"
];

const AIAssistantModal = ({ isOpen, onClose, properties = [], onApplyFilters }) => {
  const [query, setQuery] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [recommendations, setRecommendations] = useState(null);
  const [aiSummary, setAiSummary] = useState('');
  const [parsedIntent, setParsedIntent] = useState(null);

  if (!isOpen) return null;

  const handleAISearch = async (searchQuery) => {
    const q = (searchQuery || query).trim();
    if (!q) return;

    recordSearchSignals({ query: q, source: 'ai_matchmaker' });
    setAnalyzing(true);
    setRecommendations(null);
    setParsedIntent(null);

    try {
      const data = await cachedFetch(API.recommendations.aiMatch, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, limit: 4 }),
        ttlMs: 45000,
      });

      const matches = data?.matches || [];
      const intent = data?.intent || {};
      const scannedCount = data?.totalScanned ?? matches.length;

      setParsedIntent(intent);
      setRecommendations(matches);

      const budgetText = intent.maxBudget
        ? `under ₹${intent.maxBudget >= 10000000 ? `${(intent.maxBudget / 10000000).toFixed(1).replace(/\.0$/, '')} Cr` : `${(intent.maxBudget / 100000).toFixed(0)} Lakh`}`
        : '';

      setAiSummary(
        `Analyzed ${scannedCount} verified listings (${data?.source === 'cache' ? 'instant cache' : 'live scoring'}) for ${
          intent.propertyType ? intent.propertyType.toUpperCase() : 'properties'
        }${intent.desiredBeds ? ` • ${intent.desiredBeds} BHK` : ''}${budgetText ? ` • ${budgetText}` : ''}${
          intent.city ? ` • ${intent.city}` : ''
        }.`
      );
    } catch (err) {
      // Fallback to client-side matching if server is temporarily unreachable
      const lower = q.toLowerCase();
      const fallback = (properties || []).slice(0, 4).map((p) => ({
        property: p,
        score: lower && p.title?.toLowerCase().includes(lower) ? 90 : 72,
        reasons: ['Verified portfolio pick'],
      }));
      setRecommendations(fallback);
      setAiSummary(`Showing top available portfolio matches for "${q}".`);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-900/50 dark:bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-neutral-900 border border-purple-500/30 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl shadow-purple-500/10 relative my-4 sm:my-8">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 sm:top-5 sm:right-5 z-10 text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-neutral-400 dark:hover:text-white p-2 rounded-full dark:hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close AI Matchmaker"
        >
          <X className="w-5 h-5 stroke-[1.5]" />
        </button>

        {/* Modal Header */}
        <div className="flex items-start sm:items-center gap-3 mb-5 sm:mb-6 pr-10">
          <div className="shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-tr from-purple-500/20 to-indigo-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-inner">
            <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 stroke-[1.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg sm:text-xl font-medium text-white font-geist leading-tight">AI Property Matchmaker</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 uppercase font-mono shrink-0">
                Beta
              </span>
            </div>
            <p className="text-xs text-neutral-400 font-geist mt-1">
              Describe your dream home in plain English. Our AI will rank matching listings.
            </p>
          </div>
        </div>

        {/* Search Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAISearch();
          }}
          className="relative mb-4"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. 3BHK villa with pool under 3 Cr..."
            className="w-full bg-black/50 border border-purple-500/30 rounded-2xl pl-4 pr-12 py-3 sm:py-3.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-purple-400 font-geist"
          />
          <button
            type="submit"
            disabled={analyzing || !query.trim()}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white keep-white transition-colors cursor-pointer"
            title="Ask AI"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* Preset Prompt Suggestions */}
        <div className="flex flex-wrap gap-1.5 mb-6">
          {PRESET_PROMPTS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setQuery(preset);
                handleAISearch(preset);
              }}
              className="px-3 py-1.5 rounded-full text-[11px] font-medium bg-white/5 hover:bg-purple-500/20 hover:border-purple-500/30 border border-white/10 text-neutral-300 transition-colors font-geist text-left"
            >
              ✨ {preset}
            </button>
          ))}
        </div>

        {/* Loading State */}
        {analyzing && (
          <div className="py-12 flex flex-col items-center justify-center text-purple-300 font-geist">
            <Bot className="w-8 h-8 animate-bounce text-purple-400 mb-2" />
            <p className="text-sm font-medium">Scanning inventory with semantic matching...</p>
            <p className="text-xs text-neutral-500 mt-1">Comparing budgets, layouts, and lifestyle preferences</p>
          </div>
        )}

        {/* AI Recommendations Results */}
        {!analyzing && recommendations && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-500/20 text-xs text-purple-900 dark:text-purple-200 font-geist leading-relaxed">
              <span className="font-semibold text-purple-700 dark:text-purple-300 block mb-1">🤖 AI Analysis:</span>
              {aiSummary}
              {parsedIntent && (parsedIntent.city || parsedIntent.propertyType || parsedIntent.desiredBeds || parsedIntent.status) && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {parsedIntent.status && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border border-indigo-500/25">
                      {parsedIntent.status === 'for_rent' ? 'Rent' : 'Buy'}
                    </span>
                  )}
                  {parsedIntent.propertyType && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border border-indigo-500/25 capitalize">
                      {parsedIntent.propertyType}
                    </span>
                  )}
                  {parsedIntent.desiredBeds && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border border-indigo-500/25">
                      {parsedIntent.desiredBeds} BHK
                    </span>
                  )}
                  {parsedIntent.city && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border border-indigo-500/25 capitalize">
                      {parsedIntent.city}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {recommendations.map(({ property: p, score, reasons }) => (
                <div
                  key={p._id}
                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 hover:border-purple-500/40 transition-all gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-xl bg-neutral-800 border border-white/10 overflow-hidden shrink-0">
                      {p.images?.[0]?.url || p.images?.[0] ? (
                        <img
                          src={p.images[0]?.url || p.images[0]}
                          alt={p.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-neutral-600">
                          <Building2 className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium text-white font-geist truncate max-w-[220px]">
                          {p.title}
                        </h4>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono">
                          {score}% Match
                        </span>
                      </div>
                      <p className="text-xs text-indigo-300 font-semibold font-geist mt-0.5">
                        ₹{Number(p.price || 0).toLocaleString('en-IN')}{' '}
                        <span className="text-[10px] text-neutral-400 font-normal">
                          • {p.bedrooms} Beds, {p.bathrooms} Baths • {p.location?.city || 'India'}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {reasons.map((r, rIdx) => (
                          <span
                            key={rIdx}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/20 font-geist"
                          >
                            ✓ {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <Link
                    to={`/property/${p.slug || p._id}`}
                    onClick={() => {
                      recordPropertyInteraction(p, 'click', 0);
                      onClose();
                    }}
                    className="px-4 py-2 rounded-full text-xs font-semibold bg-slate-900 text-white keep-white hover:bg-slate-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 transition-colors shrink-0 flex items-center gap-1 font-geist"
                  >
                    <span>View Home</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}

              {recommendations.length === 0 && (
                <div className="text-center py-8 text-xs text-neutral-400 font-geist">
                  No properties currently match these exact filters. Try broadening your budget or location.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AIAssistantModal;

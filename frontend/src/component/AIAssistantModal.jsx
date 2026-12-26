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

  if (!isOpen) return null;

  const handleAISearch = (searchQuery) => {
    const q = (searchQuery || query).trim().toLowerCase();
    if (!q) return;

    setAnalyzing(true);
    setRecommendations(null);

    setTimeout(() => {
      // Intelligent rule-based NLP parser
      const isRental = q.includes('rent') || q.includes('lease');
      const isSale = q.includes('buy') || q.includes('sale') || q.includes('purchase');

      // Budget detection (in INR lakhs or crores)
      let maxBudget = null;
      const crMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)/i);
      const lakhMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)/i);
      if (crMatch) {
        maxBudget = parseFloat(crMatch[1]) * 10000000;
      } else if (lakhMatch) {
        maxBudget = parseFloat(lakhMatch[1]) * 100000;
      }

      // Bedroom count detection
      let desiredBeds = null;
      const bedMatch = q.match(/(\d+)\s*(?:bhk|bed|beds|bedroom|bedrooms)/i);
      if (bedMatch) {
        desiredBeds = parseInt(bedMatch[1], 10);
      }

      // Property type detection
      const types = ['villa', 'apartment', 'house', 'condo', 'penthouse', 'townhouse', 'land'];
      const matchedType = types.find(t => q.includes(t));

      // Amenities detection
      const wantsPool = q.includes('pool') || q.includes('swimming');
      const wantsGarden = q.includes('garden') || q.includes('lawn');
      const wantsParking = q.includes('parking') || q.includes('garage');

      // Location detection
      const locations = ['hyderabad', 'mumbai', 'bangalore', 'pune', 'delhi', 'chennai', 'kolkata', 'goa', 'noida'];
      const matchedLocation = locations.find(loc => q.includes(loc));

      // Score existing properties
      const scored = properties.map(p => {
        let score = 70; // baseline
        const reasons = [];

        if (matchedType && p.propertyType?.toLowerCase() === matchedType) {
          score += 15;
          reasons.push(`Exact ${p.propertyType} match`);
        }

        if (desiredBeds && p.bedrooms === desiredBeds) {
          score += 15;
          reasons.push(`${desiredBeds} BHK layout match`);
        }

        if (maxBudget) {
          if (p.price <= maxBudget) {
            score += 15;
            reasons.push(`Within budget (${((p.price / maxBudget) * 100).toFixed(0)}% of ceiling)`);
          } else {
            score -= 20;
          }
        }

        if (matchedLocation && p.location?.city?.toLowerCase().includes(matchedLocation)) {
          score += 15;
          reasons.push(`Located in ${p.location.city}`);
        }

        if (isRental && p.status === 'for_rent') {
          score += 10;
          reasons.push('Available for rent');
        }

        if (isSale && p.status === 'for_sale') {
          score += 10;
          reasons.push('Available for purchase');
        }

        if (wantsPool && (p.description?.toLowerCase().includes('pool') || p.title?.toLowerCase().includes('pool'))) {
          score += 10;
          reasons.push('Features swimming pool');
        }

        if (wantsParking && p.parking) {
          score += 5;
          reasons.push('Includes parking facility');
        }

        const finalScore = Math.min(99, Math.max(50, score));

        return {
          property: p,
          score: finalScore,
          reasons: reasons.slice(0, 3)
        };
      });

      scored.sort((a, b) => b.score - a.score);
      const topMatches = scored.slice(0, 4);

      setRecommendations(topMatches);
      setAiSummary(
        `Based on your query "${q}", I analyzed ${properties.length} platform listings. Identified ${
          matchedType ? matchedType.toUpperCase() : 'properties'
        } ${desiredBeds ? `with ${desiredBeds} bedrooms` : ''} ${
          maxBudget ? `under ₹${(maxBudget >= 10000000 ? (maxBudget / 10000000) + ' Cr' : (maxBudget / 100000) + ' Lakh')}` : ''
        } ${matchedLocation ? `in ${matchedLocation}` : ''}. Here are the highest matching recommendations:`
      );
      setAnalyzing(false);
    }, 600);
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
                    onClick={onClose}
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

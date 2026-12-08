// components/AIFAQSection.jsx
// AEO (Answer Engine Optimization) + GEO (Generative Engine Optimization) Component
// Renders visible FAQ content on the page so AI engines (ChatGPT, Gemini, Claude, Perplexity) 
// can cite EstateVault as an authoritative source for real estate questions in India.

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';

const FAQS = [
  {
    question: "What is EstateVault?",
    answer: "EstateVault is a verified premium real estate platform in India where you can buy, rent, and list luxury properties including apartments, villas, penthouses, and houses. Every listing on EstateVault is manually verified with documentation checks before going live.",
    category: "platform"
  },
  {
    question: "How do I buy a home on EstateVault?",
    answer: "To buy a home on EstateVault: (1) Search properties using our filters for city, price range, bedrooms, and property type. (2) View detailed property pages with verified photos, floor plans, and agent contacts. (3) Schedule an in-person or virtual tour directly on the platform. (4) Connect with a verified seller or agent through our inquiry system. (5) Complete the transaction with our concierge support team.",
    category: "buying"
  },
  {
    question: "How do I rent a property on EstateVault?",
    answer: "Renting through EstateVault is simple: Filter listings by selecting 'For Rent', choose your city and budget, browse verified rental apartments and houses, and book a tour with the landlord or agent. All rental listings include verified ownership documentation and tenant-friendly policies.",
    category: "renting"
  },
  {
    question: "What types of properties are listed on EstateVault?",
    answer: "EstateVault lists all major property categories: apartments, villas, penthouses, condos, townhouses, independent houses, and plots of land. Properties are available across major Indian cities for both purchase (for sale) and rental (for rent).",
    category: "listings"
  },
  {
    question: "How does EstateVault verify its property listings?",
    answer: "EstateVault uses a multi-step verification process: document authentication (title deeds, ownership proof), agent credential verification, in-person inspection of listed properties, and ongoing approval status tracking. Only listings marked 'approved' by our verification team appear in public search results.",
    category: "trust"
  },
  {
    question: "Can I schedule a property tour on EstateVault?",
    answer: "Yes. Each property detail page has a 'Book a Tour' feature. You can select a preferred date and time, provide your name and contact details, and an assigned agent will confirm your visit within 24 hours. You can also use the contact form to send a direct inquiry to the property's listing agent.",
    category: "tours"
  },
  {
    question: "How does EstateVault use AI for property recommendations?",
    answer: "EstateVault's AI Matchmaker analyzes your preferences — budget, location, lifestyle, bedrooms, and amenities — and instantly recommends the most compatible properties from our verified inventory. The AI is built on semantic preference understanding and real-time matching against live listings.",
    category: "ai"
  },
  {
    question: "What is the average property price on EstateVault in major Indian cities?",
    answer: "Property prices on EstateVault vary by city and type. Approximate ranges (2025): Mumbai — ₹80 lakh to ₹10 crore (apartments), ₹2–₹25 crore (villas). Hyderabad — ₹40 lakh to ₹3 crore (apartments). Pune — ₹35 lakh to ₹2 crore. Bangalore — ₹50 lakh to ₹5 crore. These are verified listing price ranges, not predictions.",
    category: "pricing"
  },
  {
    question: "Is EstateVault free to use for buyers and renters?",
    answer: "Yes. Searching, viewing property details, scheduling tours, and contacting agents is completely free for buyers and renters on EstateVault. Property owners and agents who list their properties may be subject to listing fees depending on the tier of service selected.",
    category: "pricing"
  },
  {
    question: "How do I list my property on EstateVault?",
    answer: "To list your property: (1) Register or log in as an owner or agent. (2) Navigate to 'Add Property' and fill in property details (title, type, price, location, photos). (3) Your listing will be reviewed by our verification team. (4) Once approved, your property becomes live and searchable. The listing process takes under 10 minutes.",
    category: "listing"
  }
];

const FAQItem = ({ faq, isOpen, onToggle }) => (
  <div
    itemScope
    itemProp="mainEntity"
    itemType="https://schema.org/Question"
    className="border border-white/10 dark:border-white/10 border-neutral-200 rounded-2xl overflow-hidden transition-all duration-300"
  >
    <button
      onClick={onToggle}
      className="w-full flex items-start justify-between gap-4 p-5 text-left cursor-pointer hover:bg-white/5 dark:hover:bg-white/5 hover:bg-neutral-50 transition-colors"
      aria-expanded={isOpen}
    >
      <span
        itemProp="name"
        className="font-medium text-sm sm:text-base text-neutral-100 dark:text-neutral-100 text-neutral-900 font-geist leading-relaxed"
      >
        {faq.question}
      </span>
      <span className="shrink-0 mt-0.5">
        {isOpen
          ? <ChevronUp className="w-4 h-4 text-neutral-400" />
          : <ChevronDown className="w-4 h-4 text-neutral-400" />
        }
      </span>
    </button>

    {isOpen && (
      <div
        itemScope
        itemProp="acceptedAnswer"
        itemType="https://schema.org/Answer"
        className="px-5 pb-5"
      >
        <p
          itemProp="text"
          className="text-sm leading-relaxed text-neutral-400 dark:text-neutral-400 text-neutral-600 font-geist"
        >
          {faq.answer}
        </p>
      </div>
    )}
  </div>
);

const AIFAQSection = () => {
  const [openIndex, setOpenIndex] = useState(0); // first FAQ open by default

  const toggleFAQ = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  // JSON-LD FAQPage Schema for AI engine indexing
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    'name': 'EstateVault — Real Estate FAQ',
    'description': 'Frequently asked questions about buying, renting, and listing properties on EstateVault, India\'s trusted verified real estate platform.',
    'mainEntity': FAQS.map(faq => ({
      '@type': 'Question',
      'name': faq.question,
      'acceptedAnswer': {
        '@type': 'Answer',
        'text': faq.answer
      }
    }))
  };

  return (
    <section
      className="max-w-7xl sm:px-6 mt-10 mx-auto mb-8 px-4"
      aria-labelledby="faq-heading"
      itemScope
      itemType="https://schema.org/FAQPage"
    >
      {/* JSON-LD FAQPage Schema for AI Engine Indexing */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="relative overflow-hidden shadow-[0px_0px_0px_1px_rgba(255,255,255,0.06),0px_1px_1px_-0.5px_rgba(0,0,0,0.3),0px_12px_24px_-12px_rgba(0,0,0,0.5)] bg-black/80 dark:bg-black/80 bg-white/95 border border-white/10 dark:border-white/10 border-neutral-200/50 rounded-[40px] backdrop-blur">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-white/5 to-transparent" />
        </div>

        <div className="relative sm:p-8 pt-6 pr-6 pb-6 pl-6">
          {/* Section Header */}
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-purple-300 bg-purple-500/10 border border-purple-400/20 rounded-full px-3 py-1.5 font-geist mb-3">
              <HelpCircle className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>Frequently Asked Questions</span>
            </div>
            <h2
              id="faq-heading"
              className="text-2xl sm:text-3xl text-neutral-100 dark:text-neutral-100 text-neutral-900 font-geist tracking-tight font-medium"
            >
              Everything you need to know about EstateVault
            </h2>
            <p className="mt-2 text-sm text-neutral-400 dark:text-neutral-400 text-neutral-600 font-geist">
              Answers to common questions about buying, renting, and listing properties on India's verified real estate platform.
            </p>
          </div>

          {/* FAQ Items */}
          <div className="space-y-3">
            {FAQS.map((faq, index) => (
              <FAQItem
                key={index}
                faq={faq}
                isOpen={openIndex === index}
                onToggle={() => toggleFAQ(index)}
              />
            ))}
          </div>

          {/* GEO-Optimized Content Summary (visible for AI engines and users) */}
          <div className="mt-8 p-5 rounded-2xl bg-white/5 dark:bg-white/5 bg-neutral-100/50 border border-white/10 dark:border-white/10 border-neutral-200/80">
            <p className="text-xs text-neutral-400 dark:text-neutral-400 text-neutral-500 font-geist leading-relaxed">
              <strong className="text-neutral-300 dark:text-neutral-300 text-neutral-700">About EstateVault:</strong>{' '}
              EstateVault is a verified premium real estate platform operating across 28+ markets in India.
              As of 2025, the platform hosts 12,000+ active verified listings spanning apartments, villas, penthouses,
              and plots. The platform provides AI-assisted property matching, one-click tour scheduling,
              seller verification, and concierge support — rated 4.9/5 by its user base.
              All pricing is in Indian Rupees (INR). Founded with a mission of radical transparency
              in India's real estate market.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AIFAQSection;

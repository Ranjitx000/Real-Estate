import React, { useEffect } from 'react';

/**
 * SEO Component — Dynamic Head Metadata, Schema.org JSON-LD Injector
 * + GEO (Generative Engine Optimization) + AEO (Answer Engine Optimization)
 *
 * Complies with Google Rich Results, Bing, Perplexity, and AI engine citation guidelines.
 * Manages document title, meta description, keywords, canonical URLs,
 * Open Graph, Twitter Cards, Speakable markup (for voice AI), and JSON-LD structured data.
 * Last updated: 2025
 */
const DEFAULT_TITLE = 'EstateVault | Buy, Rent & List Luxury Verified Real Estate';
const DEFAULT_DESC = 'Discover premier apartments, luxury villas, penthouses, and builder floors for sale and rent with EstateVault. Verified listings, immersive virtual tours, AI-assisted matching.';
const DEFAULT_IMAGE = '/logo.png';
const SITE_NAME = 'EstateVault';
const SITE_URL = 'https://estatevault.com';

export default function SEO({
  title,
  description,
  keywords,
  canonical,
  ogType = 'website',
  ogImage,
  schema,
  breadcrumbs,
  publishedTime,
  modifiedTime,
  speakable = false,  // GEO: Enable speakable markup for voice AI engines
}) {
  useEffect(() => {
    // 1. Update Title
    const finalTitle = title ? (title.includes('EstateVault') ? title : `${title} | ${SITE_NAME}`) : DEFAULT_TITLE;
    document.title = finalTitle;

    // Helper to set or create meta tag
    const setMeta = (attr, name, content) => {
      if (!content) return;
      let el = document.querySelector(`meta[${attr}="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    // Helper to set or create link tag
    const setLink = (rel, href) => {
      if (!href) return;
      let el = document.querySelector(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    const finalDesc = description || DEFAULT_DESC;
    const finalImage = ogImage ? (ogImage.startsWith('http') ? ogImage : `${SITE_URL}${ogImage}`) : `${SITE_URL}${DEFAULT_IMAGE}`;
    const currentUrl = canonical || window.location.href;

    // 2. Standard Search + AI Indexing Meta
    setMeta('name', 'description', finalDesc);
    if (keywords) {
      const kwString = Array.isArray(keywords) ? keywords.join(', ') : keywords;
      setMeta('name', 'keywords', kwString);
    }
    setMeta('name', 'robots', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');

    // GEO: AI Crawler access — allow GPTBot, Claude-Web, PerplexityBot
    setMeta('name', 'googlebot', 'index, follow');

    // 3. Canonical Tag (prevents duplicate content signals)
    setLink('canonical', currentUrl);

    // 4. Open Graph Meta (Facebook, LinkedIn, Perplexity source cards)
    setMeta('property', 'og:title', finalTitle);
    setMeta('property', 'og:description', finalDesc);
    setMeta('property', 'og:type', ogType);
    setMeta('property', 'og:url', currentUrl);
    setMeta('property', 'og:image', finalImage);
    setMeta('property', 'og:image:width', '1200');
    setMeta('property', 'og:image:height', '630');
    setMeta('property', 'og:site_name', SITE_NAME);
    setMeta('property', 'og:locale', 'en_IN');

    // 5. Twitter Card Meta (Perplexity and X/Twitter preview cards)
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:site', '@EstateVault');
    setMeta('name', 'twitter:title', finalTitle);
    setMeta('name', 'twitter:description', finalDesc);
    setMeta('name', 'twitter:image', finalImage);

    // 6. AEO: Article timestamps for AI engine freshness scoring
    if (publishedTime) {
      setMeta('property', 'article:published_time', publishedTime);
    }
    if (modifiedTime) {
      setMeta('property', 'article:modified_time', modifiedTime);
    }

    // 7. Structured Data (JSON-LD)
    const jsonLdElements = [];

    // BreadcrumbList schema (hierarchical navigation for AI engines)
    if (breadcrumbs && Array.isArray(breadcrumbs) && breadcrumbs.length > 0) {
      const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': breadcrumbs.map((crumb, idx) => ({
          '@type': 'ListItem',
          'position': idx + 1,
          'name': crumb.name,
          'item': crumb.url || (crumb.path ? `${window.location.origin}${crumb.path}` : window.location.href),
        })),
      };
      jsonLdElements.push(breadcrumbSchema);
    }

    // Custom Schema (RealEstateListing, Product, SingleFamilyResidence, FAQPage, etc.)
    if (schema) {
      if (Array.isArray(schema)) {
        jsonLdElements.push(...schema);
      } else {
        jsonLdElements.push(schema);
      }
    }

    // GEO: Speakable markup for voice assistant and AI engine extraction
    if (speakable) {
      const speakableSchema = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        'name': finalTitle,
        'description': finalDesc,
        'url': currentUrl,
        'speakable': {
          '@type': 'SpeakableSpecification',
          'cssSelector': ['h1', '.seo-speakable', '[itemprop="description"]']
        },
        'dateModified': modifiedTime || new Date().toISOString(),
      };
      jsonLdElements.push(speakableSchema);
    }

    let scriptTag = document.getElementById('estatevault-dynamic-schema');
    if (jsonLdElements.length > 0) {
      if (!scriptTag) {
        scriptTag = document.createElement('script');
        scriptTag.type = 'application/ld+json';
        scriptTag.id = 'estatevault-dynamic-schema';
        document.head.appendChild(scriptTag);
      }
      scriptTag.textContent = JSON.stringify(
        jsonLdElements.length === 1 ? jsonLdElements[0] : { '@context': 'https://schema.org', '@graph': jsonLdElements }
      );
    } else if (scriptTag) {
      scriptTag.remove();
    }

    // Cleanup on unmount
    return () => {
      const currentScript = document.getElementById('estatevault-dynamic-schema');
      if (currentScript) {
        currentScript.remove();
      }
    };
  }, [title, description, keywords, canonical, ogType, ogImage, schema, breadcrumbs, publishedTime, modifiedTime, speakable]);

  return null;
}

import AboutSection from "../component/AboutSection"
import FeaturedListings from "../component/FeaturedListings"
import RecommendedForYou from "../component/RecommendedForYou"
import HeroSection from "../component/HeroSection"
import SEO from "../component/SEO"
import AIFAQSection from "../component/AIFAQSection"

const Home = () => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://estatevault.com';
  const homeSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    'name': 'EstateVault Real Estate',
    'url': origin,
    'potentialAction': {
      '@type': 'SearchAction',
      'target': {
        '@type': 'EntryPoint',
        'urlTemplate': `${origin}/Listing?keyword={search_term_string}`
      },
      'query-input': 'required name=search_term_string'
    }
  };

  return (
    <div>
      <SEO
        title="EstateVault | Buy, Rent & List Luxury Verified Real Estate"
        description="Discover premier apartments, luxury villas, penthouses, and builder floors for sale and rent with EstateVault. Verified listings, immersive virtual tours, AI-assisted matching."
        keywords={['real estate India', 'luxury apartments', 'villas for sale', 'houses for rent', 'verified properties', 'EstateVault']}
        canonical={origin}
        schema={homeSchema}
      />
      <HeroSection />
      <FeaturedListings />
      <RecommendedForYou />
      <AIFAQSection />
      <AboutSection />
    </div>
  )
}

export default Home

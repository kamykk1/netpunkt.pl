import { useEffect } from 'react';

const SITE_NAME = 'NetPunkt';

/** Ustawia tytuł strony i meta opis (lekkie SEO bez dodatkowych zależności). */
export function usePageSeo({ title, description, canonicalPath }) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    document.title = fullTitle;

    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    if (description) metaDesc.setAttribute('content', description);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (canonicalPath) {
      const href = `${window.location.origin}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', href);
    }

    return () => {
      document.title = SITE_NAME;
    };
  }, [title, description, canonicalPath]);
}

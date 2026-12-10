import { useEffect } from 'react';

const SITE_NAME = 'NetPunkt';
const SITE_ORIGIN = 'https://netpunkt.pl';

function upsertMeta(attr, key, content) {
  if (!content) return;
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/** Tytuł, opis, canonical i Open Graph (SPA). Obsługuje `path` lub `canonicalPath`. */
export function usePageSeo({ title, description, path, canonicalPath }) {
  const routePath = path ?? canonicalPath ?? '/';

  useEffect(() => {
    const prevTitle = document.title;
    const fullTitle = title && !title.includes(SITE_NAME) ? title : title || SITE_NAME;
    document.title = fullTitle || SITE_NAME;

    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);

    const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
    const canonical =
      normalized.startsWith('/#') || normalized.startsWith('http')
        ? `${typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN}${normalized.replace(/^\/#/, '/#')}`
        : `${SITE_ORIGIN}${normalized}`;

    upsertMeta('property', 'og:url', canonical);
    upsertLink('canonical', canonical);

    return () => {
      document.title = prevTitle;
    };
  }, [title, description, routePath]);
}
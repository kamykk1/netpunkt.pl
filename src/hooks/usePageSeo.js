import { useEffect } from 'react';

const SITE = 'https://netpunkt.pl';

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

/** Ustawia tytuł, opis i podstawowe tagi Open Graph (SPA). */
export function usePageSeo({ title, description, path = '/' }) {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    const url = `${SITE}${path.startsWith('/') ? path : `/${path}`}`;
    upsertMeta('property', 'og:url', url);
    upsertLink('canonical', url);
    return () => {
      document.title = prevTitle;
    };
  }, [title, description, path]);
}
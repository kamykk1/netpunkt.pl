import { useEffect } from 'react';

const SCRIPT_ID = 'netpunkt-json-ld';

/** Wstrzykuje JSON-LD (schema.org) — usuwa skrypt przy odmontowaniu. */
export function useJsonLd(graphs) {
  const serialized = graphs ? JSON.stringify(graphs) : '';

  useEffect(() => {
    if (!serialized || serialized === '[]') return;
    let el = document.getElementById(SCRIPT_ID);
    if (!el) {
      el = document.createElement('script');
      el.id = SCRIPT_ID;
      el.type = 'application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = serialized;
    return () => {
      el?.remove();
    };
  }, [serialized]);
}
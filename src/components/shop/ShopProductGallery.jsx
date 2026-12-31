import React, { useMemo, useRef, useState } from 'react';
import { parseGalleryImages, parseGalleryImageMeta, ensureShopProductMedia } from '@/lib/marketplaceShop';

/**
 * Galeria produktu sklepu portali — z polskimi podpisami napisów ze zdjęć (AI).
 */
export default function ShopProductGallery({ product, compact = false, className = '' }) {
  const urls = useMemo(() => {
    const g = parseGalleryImages(product?.gallery_images);
    if (g.length) return g;
    if (product?.image_url) return [product.image_url];
    return [];
  }, [product]);

  const metaByUrl = useMemo(() => {
    const map = new Map();
    for (const m of parseGalleryImageMeta(product?.gallery_image_meta)) {
      if (m.url) map.set(m.url, m);
    }
    return map;
  }, [product]);

  const [active, setActive] = useState(0);
  const retriedMirror = useRef(false);

  const onImgError = async () => {
    if (retriedMirror.current || !product?.id) return;
    retriedMirror.current = true;
    await ensureShopProductMedia(product.id);
  };

  if (!urls.length) return null;

  const currentUrl = urls[Math.min(active, urls.length - 1)];
  const meta = metaByUrl.get(currentUrl);
  const caption = meta?.caption_pl?.trim();
  const lines = meta?.texts_pl?.filter(Boolean) || [];

  const mainHeight = compact ? 'h-40' : 'max-h-56 sm:max-h-72';

  return (
    <div className={`space-y-2 ${className}`}>
      <div className={`relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 ${compact ? '' : 'shadow-sm'}`}>
        <img
          src={currentUrl}
          alt={product?.name || 'Zdjęcie produktu'}
          className={`w-full object-contain ${mainHeight}`}
          loading="lazy"
          onError={onImgError}
        />
        {(caption || lines.length > 0) && (
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/75 via-black/50 to-transparent px-3 pt-8 pb-2 text-white text-xs sm:text-sm">
            {caption && <p className="font-medium leading-snug">{caption}</p>}
            {lines.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-white/90 list-disc list-inside">
                {lines.slice(0, 4).map((line) => (
                  <li key={line} className="truncate">{line}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {urls.length > 1 && (
        <div className={`flex gap-1.5 overflow-x-auto pb-1 ${compact ? '' : 'px-0.5'}`}>
          {urls.slice(0, 8).map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              onClick={() => setActive(i)}
              className={`shrink-0 rounded-md border-2 overflow-hidden transition-all ${
                i === active ? 'border-purple-500 ring-2 ring-purple-200' : 'border-slate-200 opacity-80 hover:opacity-100'
              }`}
            >
              <img src={src} alt="" className={compact ? 'h-10 w-10 object-cover' : 'h-14 w-14 object-cover'} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
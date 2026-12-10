import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from 'framer-motion';
import { ExternalLink, Clock, ChevronLeft, ChevronRight, DollarSign } from 'lucide-react';
import { openExternalUrl, sanitizeExternalUrl, sanitizeMediaUrl } from '@/lib/safeUrl';

export default function PreGameBanner({ gameName, gameIcon, onStart, onSkip }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [countdown, setCountdown] = useState(5);
  const [clicked, setClicked] = useState(false);
  const adContainerRef = useRef(null);
  const adsenseLoadedRef = useRef(false);

  const { data: banners = [] } = useQuery({
    queryKey: ['gameBanners'],
    queryFn: () => base44.entities.GameBanner.filter({ is_active: true }, 'sort_order', 20)
  });

  const { data: siteSettings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list()
  });

  const getSetting = (key) => siteSettings.find(s => s.setting_key === key)?.setting_value;

  const adEnabled = getSetting('games_pre_ad_enabled') !== 'false';
  const adSource = getSetting('games_pre_ad_source') || 'banners';
  const adDuration = parseInt(getSetting('games_pre_ad_duration') || '5', 10);
  const adsenseClient = getSetting('adsense_client') || '';
  const adsenseSlot = getSetting('adsense_slot_pregame') || '';
  const tdProgramId = getSetting('games_td_program_id') || '';
  const tdSiteId = getSetting('td_site_id') || '3369379';
  const customAdUrl = getSetting('games_pre_ad_url');
  const customAdImage = getSetting('games_pre_ad_image');
  const customAdTitle = getSetting('games_pre_ad_title') || 'Sprawdź naszych partnerów!';

  useEffect(() => {
    if (!adEnabled) { onStart(); return; }
  }, [adEnabled]);

  const activeBanners = banners.length > 0 ? banners : [{
    title: customAdTitle,
    image_url: customAdImage || null,
    target_url: customAdUrl || null,
    description: 'Wspieraj platformę klikając w reklamy partnerów.',
    display_duration: adDuration,
  }];

  const current = activeBanners[currentIdx] || activeBanners[0];
  const duration = current?.display_duration || adDuration;

  useEffect(() => {
    setCountdown(duration);
  }, [currentIdx, duration]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown(p => p - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    if (countdown > 0) return;
    const t = setTimeout(() => {
      setCurrentIdx(i => (i + 1) % activeBanners.length);
    }, 2000);
    return () => clearTimeout(t);
  }, [countdown, activeBanners.length]);

  // Load AdSense ad into container
  useEffect(() => {
    if (!adEnabled || adSource !== 'adsense' || !adsenseClient || !adsenseSlot) return;
    if (adsenseLoadedRef.current) return;

    const tryLoad = () => {
      if (!adContainerRef.current) return false;
      adContainerRef.current.innerHTML = '';
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', adsenseClient);
      ins.setAttribute('data-ad-slot', adsenseSlot);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      adContainerRef.current.appendChild(ins);
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        adsenseLoadedRef.current = true;
        return true;
      } catch { return false; }
    };

    // Ensure AdSense script is loaded
    if (!document.getElementById('adsbygoogle-script')) {
      const s = document.createElement('script');
      s.id = 'adsbygoogle-script';
      s.async = true;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`;
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
      s.onload = () => setTimeout(tryLoad, 100);
    } else {
      setTimeout(tryLoad, 100);
    }
  }, [adEnabled, adSource, adsenseClient, adsenseSlot]);

  const canSkip = countdown <= 0;

  if (!adEnabled) return null;

  // Build Tradedoubler URL
  const tdUrlRaw = customAdUrl || (tdProgramId
    ? `https://clk.tradedoubler.com/click?p=${tdProgramId}&a=${tdSiteId}`
    : null);
  const tdUrl = sanitizeExternalUrl(tdUrlRaw);
  const bannerTargetUrl = sanitizeExternalUrl(current?.target_url);
  const bannerImageUrl = sanitizeMediaUrl(current?.image_url);
  const customImageSafe = sanitizeMediaUrl(customAdImage);

  const openPartnerLink = (url, event) => {
    event?.preventDefault();
    const safe = sanitizeExternalUrl(url);
    if (safe) {
      setClicked(true);
      openExternalUrl(safe);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white border border-purple-200 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-purple-100 border-b border-purple-200">
          <div className="flex items-center gap-2">
            <span className="text-xl">{gameIcon}</span>
            <span className="text-slate-900 font-semibold text-sm">{gameName}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500 text-xs">
            <Clock className="w-3 h-3" />
            {!canSkip ? `Pomiń za ${countdown}s` : 'Możesz pominąć'}
          </div>
        </div>

        {/* Ad Content */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-slate-500 text-xs uppercase tracking-wider">Reklama</p>
            {adSource === 'adsense' && (
              <span className="text-blue-600 text-xs flex items-center gap-1"><DollarSign className="w-3 h-3" /> AdSense</span>
            )}
            {activeBanners.length > 1 && adSource === 'banners' && (
              <div className="flex items-center gap-1">
                {activeBanners.map((_, i) => (
                  <button key={i} onClick={() => setCurrentIdx(i)}
                    className={`w-1.5 h-1.5 rounded-full transition-colors ${i === currentIdx ? 'bg-purple-400' : 'bg-slate-600'}`} />
                ))}
              </div>
            )}
          </div>

          {/* AdSense source */}
          {adSource === 'adsense' && adsenseClient && adsenseSlot ? (
            <div ref={adContainerRef} className="min-h-[200px] flex items-center justify-center rounded-xl border border-blue-500/20 bg-slate-200/50 overflow-hidden">
              <p className="text-slate-500 text-xs">Ładowanie reklamy AdSense...</p>
            </div>
          ) : adSource === 'adsense' ? (
            <div className="p-6 rounded-xl border border-amber-500/20 bg-amber-500/5 text-center">
              <p className="text-amber-600 text-sm">AdSense nie jest skonfigurowany</p>
              <p className="text-slate-500 text-xs mt-1">Ustaw Client ID i Slot ID w panelu administratora</p>
            </div>
          ) : null}

          {/* Tradedoubler source */}
          {adSource === 'tradedoubler' && tdUrl && (
            <a href={tdUrl} target="_blank" rel="noopener noreferrer sponsored"
              onClick={(e) => openPartnerLink(tdUrl, e)}
              className="block rounded-xl overflow-hidden border border-emerald-500/20 hover:border-emerald-500/50 bg-gradient-to-br from-emerald-600/20 to-teal-600/20 transition-all text-center group p-6">
              {customImageSafe ? (
                <img src={customImageSafe} alt={customAdTitle} className="w-full h-32 object-cover rounded-lg mb-3" />
              ) : (
                <div className="text-4xl mb-3">🛒</div>
              )}
              <p className="text-slate-900 font-semibold text-sm">{customAdTitle}</p>
              <p className="text-slate-500 text-xs mt-1">Kliknij aby dowiedzieć się więcej</p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-emerald-600 group-hover:text-emerald-300">
                <ExternalLink className="w-3 h-3" /> Odwiedź ofertę
              </div>
            </a>
          )}

          {/* Banners source */}
          {adSource === 'banners' && (
            <AnimatePresence mode="wait">
              <motion.div key={currentIdx} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                {bannerImageUrl ? (
                  <a
                    href={bannerTargetUrl || undefined}
                    target={bannerTargetUrl ? '_blank' : undefined}
                    rel={bannerTargetUrl ? 'noopener noreferrer sponsored' : undefined}
                    onClick={(e) => bannerTargetUrl && openPartnerLink(bannerTargetUrl, e)}
                    className="block rounded-xl overflow-hidden border border-purple-200 hover:border-purple-300 transition-all"
                  >
                    <img src={bannerImageUrl} alt={current.title} className="w-full h-36 object-cover" />
                    <div className="p-2 bg-slate-100/80">
                      <p className="text-slate-900 text-sm font-medium">{current.title}</p>
                      {current.description && <p className="text-slate-500 text-xs">{current.description}</p>}
                    </div>
                  </a>
                ) : (
                  <a
                    href={bannerTargetUrl || undefined}
                    target={bannerTargetUrl ? '_blank' : undefined}
                    rel={bannerTargetUrl ? 'noopener noreferrer sponsored' : undefined}
                    onClick={(e) => bannerTargetUrl && openPartnerLink(bannerTargetUrl, e)}
                    className="block p-6 rounded-xl border border-purple-200 hover:border-purple-300 bg-gradient-to-br from-purple-600/20 to-cyan-600/20 transition-all text-center group"
                  >
                    <div className="text-4xl mb-3">📢</div>
                    <p className="text-slate-900 font-semibold text-sm">{current?.title || customAdTitle}</p>
                    {current?.description && <p className="text-slate-500 text-xs mt-1">{current.description}</p>}
                    {bannerTargetUrl && (
                      <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-purple-600 group-hover:text-purple-600">
                        <ExternalLink className="w-3 h-3" /> Odwiedź
                      </div>
                    )}
                  </a>
                )}
              </motion.div>
            </AnimatePresence>
          )}

          {/* Banner nav arrows */}
          {adSource === 'banners' && activeBanners.length > 1 && (
            <div className="flex justify-between">
              <button onClick={() => setCurrentIdx(i => (i - 1 + activeBanners.length) % activeBanners.length)}
                className="p-1.5 rounded-lg bg-slate-100/80 text-slate-500 hover:text-slate-900 transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={() => setCurrentIdx(i => (i + 1) % activeBanners.length)}
                className="p-1.5 rounded-lg bg-slate-100/80 text-slate-500 hover:text-slate-900 transition-colors">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {clicked && <p className="text-emerald-600 text-xs text-center">Dziękujemy za odwiedzenie partnera!</p>}
        </div>

        {/* Actions */}
        <div className="flex gap-2 px-4 pb-4">
          <Button variant="outline" onClick={onSkip} disabled={!canSkip}
            className="flex-1 border-slate-300 text-slate-500 bg-transparent text-sm">
            {canSkip ? 'Pomiń' : `Pomiń (${countdown}s)`}
          </Button>
          <Button onClick={onStart} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600 text-white text-sm">
            Zagraj!
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

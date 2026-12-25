import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { motion } from 'framer-motion';
import { ExternalLink, Clock, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { fetchPregameAffiliateOffer, completePregameAffiliate, trackPregameClick } from '@/api/pregameAffiliate';
import { openExternalUrl, sanitizeExternalUrl, sanitizeMediaUrl } from '@/lib/safeUrl';
import { marketingCookiesAllowed } from '@/components/CookieConsentBanner.jsx';

function usesAffiliateApi(source) {
  return ['admitad', 'mylead', 'affiliate'].includes(source);
}

/**
 * Bramka reklamy przed grą: pełne obejrzenie → dopiero „Kontynuuj grę”.
 * Domyślnie oferty z katalogu Admitad/MyLead (monetyzacja afiliacyjna).
 */
/** @param {'solo'|'multi'} mode — osobne przełączniki w ustawieniach admina */
export default function PreGameBanner({ gameName, gameIcon, gameContext, onStart, mode = 'solo' }) {
  const [phase, setPhase] = useState('loading'); // loading | watching | ready | error
  const [remaining, setRemaining] = useState(0);
  const [totalSec, setTotalSec] = useState(8);
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState('');
  const [finishing, setFinishing] = useState(false);
  const startedRef = useRef(false);
  const adContainerRef = useRef(null);
  const adsenseLoadedRef = useRef(false);

  const { data: siteSettings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  const getSetting = (key, def = '') => siteSettings.find((s) => s.setting_key === key)?.setting_value ?? def;

  const preAdMaster = getSetting('games_pre_ad_enabled', 'true') !== 'false';
  const preAdMulti = getSetting('games_pre_ad_show_multiplayer', 'true') !== 'false';
  const modeEnabled = mode === 'multi' ? preAdMaster && preAdMulti : preAdMaster;
  const adSource = getSetting('games_pre_ad_source', 'admitad');
  const adsenseOn = getSetting('adsense_enabled', 'false') === 'true';
  const marketingOk = marketingCookiesAllowed();
  const adEnabled = modeEnabled && (adSource !== 'adsense' || (adsenseOn && marketingOk));

  const { data: banners = [] } = useQuery({
    queryKey: ['gameBanners'],
    queryFn: () => base44.entities.GameBanner.filter({ is_active: true }, 'sort_order', 10),
    enabled: adSource === 'banners',
  });
  const mustWatch = getSetting('games_pre_ad_must_watch', 'true') !== 'false';
  const allowSkip = !mustWatch && getSetting('games_pre_ad_allow_skip', 'false') === 'true';
  const adDuration = parseInt(getSetting('games_pre_ad_duration', '8'), 10) || 8;
  const adsenseClient = getSetting('adsense_client', '');
  const adsenseSlot = getSetting('adsense_slot_pregame', '');

  useEffect(() => {
    if (!adEnabled) onStart();
  }, [adEnabled, onStart]);

  useEffect(() => {
    if (!adEnabled || startedRef.current) return;
    startedRef.current = true;

    const load = async () => {
      if (usesAffiliateApi(adSource)) {
        try {
          const data = await fetchPregameAffiliateOffer(gameContext || gameName);
          setPayload(data);
          setTotalSec(data.duration_sec || adDuration);
          setRemaining(data.duration_sec || adDuration);
          setPhase('watching');
        } catch (e) {
          setError(e.message || 'Brak reklamy');
          setTotalSec(adDuration);
          setRemaining(adDuration);
          setPhase('watching');
        }
      } else {
        setTotalSec(adDuration);
        setRemaining(adDuration);
        setPhase('watching');
      }
    };
    load();
  }, [adEnabled, adSource, gameContext, gameName, adDuration]);

  useEffect(() => {
    if (phase !== 'watching' || remaining <= 0) {
      if (phase === 'watching' && remaining <= 0) setPhase('ready');
      return;
    }
    const t = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, remaining]);

  useEffect(() => {
    if (!marketingCookiesAllowed() || adSource !== 'adsense' || phase !== 'watching' || !adsenseClient || !adsenseSlot) return;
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
      } catch {
        return false;
      }
    };
    if (!document.getElementById('adsbygoogle-script')) {
      const s = document.createElement('script');
      s.id = 'adsbygoogle-script';
      s.async = true;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`;
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
      s.onload = () => setTimeout(tryLoad, 100);
    } else setTimeout(tryLoad, 100);
  }, [adSource, phase, adsenseClient, adsenseSlot]);

  const progress = totalSec > 0 ? ((totalSec - remaining) / totalSec) * 100 : 100;

  const onContinue = async () => {
    if (phase !== 'ready' || finishing) return;
    setFinishing(true);
    try {
      if (payload?.session_id) {
        await completePregameAffiliate(payload.session_id, { clicked: false });
      }
      onStart();
    } catch (e) {
      setError(e.message);
      onStart();
    } finally {
      setFinishing(false);
    }
  };

  const openOffer = () => {
    const raw = payload?.creative?.tracking_url || getSetting('games_pre_ad_url');
    const url = sanitizeExternalUrl(raw);
    if (!url) return;
    if (payload?.session_id) trackPregameClick(payload.session_id);
    openExternalUrl(url);
  };

  if (!adEnabled) return null;

  const isAdSense = adSource === 'adsense';
  const networkBadge = payload?.network_label || (isAdSense ? 'Reklama · Google' : 'Partner');

  const bannerPick = banners.length ? banners[Math.floor(Math.random() * banners.length)] : null;
  const tdProgramId = getSetting('games_td_program_id', '');
  const tdSiteId = getSetting('td_site_id', '3369379');
  const tdUrlRaw = getSetting('games_pre_ad_url') || (tdProgramId
    ? `https://clk.tradedoubler.com/click?p=${tdProgramId}&a=${tdSiteId}`
    : null);
  const tdUrl = sanitizeExternalUrl(tdUrlRaw);

  const creativeRaw = payload?.creative || (adSource === 'banners' && bannerPick ? {
    title: bannerPick.title,
    description: bannerPick.description || getSetting('games_pre_ad_description'),
    image_url: bannerPick.image_url,
    tracking_url: bannerPick.target_url,
  } : {
    title: getSetting('games_pre_ad_title', 'Oferta partnera'),
    description: getSetting('games_pre_ad_description', 'Obejrzyj krótką reklamę — potem odblokujesz grę.'),
    image_url: getSetting('games_pre_ad_image'),
    tracking_url: adSource === 'tradedoubler' ? tdUrlRaw : getSetting('games_pre_ad_url'),
  });

  const creative = {
    ...creativeRaw,
    image_url: sanitizeMediaUrl(creativeRaw?.image_url),
    tracking_url: sanitizeExternalUrl(creativeRaw?.tracking_url),
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-violet-600 to-cyan-600 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl shrink-0">{gameIcon}</span>
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">{gameName}</p>
              <p className="text-[11px] text-white/80">{isAdSense ? 'Reklama Google przed startem' : 'Reklama przed startem'}</p>
            </div>
          </div>
          <span className="text-[10px] uppercase tracking-wide bg-white/20 px-2 py-1 rounded-full shrink-0">{networkBadge}</span>
        </div>

        <div className="p-4 space-y-4">
          {phase === 'loading' && (
            <p className="text-center text-sm text-slate-500 py-8">Ładowanie reklamy partnera…</p>
          )}

          {phase !== 'loading' && (
            <>
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                {isAdSense && adsenseClient && adsenseSlot ? (
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-wider text-slate-500 px-1">Reklama</p>
                    <div ref={adContainerRef} className="min-h-[180px] flex items-center justify-center p-2" />
                  </div>
                ) : isAdSense ? (
                  <p className="text-sm text-amber-800 p-4 text-center">
                    Uzupełnij Client ID i Slot w panelu admina (Ustawienia → reklamy przed grą → AdSense) oraz włącz przełącznik AdSense.
                  </p>
                ) : creative.image_url ? (
                  <img src={creative.image_url} alt="" className="w-full h-40 object-cover" />
                ) : (
                  <div className="h-32 flex items-center justify-center bg-gradient-to-br from-violet-100 to-cyan-100 text-4xl">
                    <Sparkles className="w-10 h-10 text-violet-600" />
                  </div>
                )}
                {!isAdSense && (
                  <div className="p-3 space-y-1">
                    <p className="font-semibold text-slate-900 text-sm">{creative.title}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{creative.description}</p>
                    {creative.commission_hint && (
                      <p className="text-[11px] text-emerald-700">{creative.commission_hint} przy zakupie u partnera</p>
                    )}
                  </div>
                )}
              </div>

              {creative.tracking_url && phase === 'watching' && remaining <= Math.ceil(totalSec / 2) && (
                <Button type="button" variant="outline" className="w-full text-sm" onClick={openOffer}>
                  <ExternalLink className="w-4 h-4 mr-2" /> Zobacz ofertę partnera (opcjonalnie)
                </Button>
              )}

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {phase === 'ready' ? 'Możesz kontynuować' : `Oglądanie: ${remaining}s`}
                  </span>
                  <span>{Math.round(progress)}%</span>
                </div>
                <Progress value={progress} className="h-2" />
              </div>

              {error && <p className="text-xs text-amber-700 text-center">{error}</p>}

              <div className="flex gap-2 pt-1">
                {allowSkip && phase !== 'ready' && (
                  <Button type="button" variant="ghost" className="flex-1 text-slate-500" onClick={onStart}>
                    Pomiń
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={phase !== 'ready' || finishing}
                  onClick={onContinue}
                  className="flex-1 bg-gradient-to-r from-violet-600 to-cyan-600 text-white disabled:opacity-40"
                >
                  {phase === 'ready' ? (
                    <>
                      <Play className="w-4 h-4 mr-2" /> Kontynuuj grę
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 mr-2" /> Poczekaj na koniec reklamy
                    </>
                  )}
                </Button>
              </div>

              <p className="text-[10px] text-center text-slate-400">
                {isAdSense
                  ? 'Wyświetlamy reklamę Google AdSense — treść gry jest oddzielona od reklamy; po odliczeniu możesz kontynuować.'
                  : 'NetPunkt zarabia na prowizji od partnerów afiliacyjnych. Dzięki temu gry pozostają darmowe.'}
              </p>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, ArrowLeft, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { getProviderMeta } from '@/lib/offerwall/providers';
import { resolveOfferwallEntryUrl } from '@/lib/offerwall/offerwallApi';
import { openExternalUrl } from '@/lib/safeUrl';
import { toast } from 'sonner';

export default function OfferwallProgramPanel({ network, user, onBack, children }) {
  const [entryUrl, setEntryUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const meta = getProviderMeta(network?.provider);
  const isCatalogOnly =
    network?.display_mode === 'catalog_only' || network?.provider === 'catalog_only';
  const useIframe = network?.display_mode === 'iframe' && !isCatalogOnly;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!network || isCatalogOnly) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const url = await resolveOfferwallEntryUrl(network, user);
      if (!cancelled) {
        setEntryUrl(url);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [network?.id, user?.id, isCatalogOnly]);

  const openWall = () => {
    if (!entryUrl) {
      toast.error('Nie udało się zbudować adresu programu. Sprawdź Publisher ID i URL w panelu admina.');
      return;
    }
    openExternalUrl(entryUrl);
    toast.info('Program otwarty w nowej karcie. netPunktów po potwierdzeniu przez postback.');
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <Button variant="outline" size="sm" onClick={onBack} className="border-slate-300">
            <ArrowLeft className="w-4 h-4 mr-1" /> Wszystkie programy
          </Button>
          <h2 className="text-xl font-bold text-slate-900">{network.name}</h2>
          <Badge className="bg-emerald-100 text-emerald-700">{meta?.label || network.provider}</Badge>
        </div>
        {network.description && <p className="text-slate-500 text-sm">{network.description}</p>}
      </div>

      {!isCatalogOnly && (
        <Card className="bg-white border-emerald-500/20">
          <CardContent className="p-4">
            {loading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
              </div>
            ) : useIframe && entryUrl ? (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 text-slate-600 text-xs">
                  <Monitor className="w-3.5 h-3.5" /> Oferty partnerskie — iframe
                </div>
                <iframe
                  title={`Offerwall ${network.name}`}
                  src={entryUrl}
                  className="w-full min-h-[70vh] border-0"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : (
              <div className="text-center py-8 space-y-4">
                <p className="text-slate-600 text-sm">
                  Otwórz ścianę ofert partnera. Identyfikator netPunkt zostanie przekazany automatycznie.
                </p>
                <Button
                  onClick={openWall}
                  disabled={!entryUrl}
                  className="bg-gradient-to-r from-emerald-600 to-cyan-600 text-white"
                >
                  <ExternalLink className="w-4 h-4 mr-2" /> Otwórz program
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {children}
    </div>
  );
}
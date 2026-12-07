import React from 'react';
import { Coins, Clock, ExternalLink, Gift } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { sanitizeMediaUrl } from '@/lib/safeUrl';
import { CATEGORY_ICONS, CATEGORY_LABELS, DIFFICULTY_LABELS, DIFFICULTY_STYLES } from '@/lib/offerwall/constants';

export default function OfferwallOfferCard({ offer, categoryLabels, onStart }) {
  const Icon = CATEGORY_ICONS[offer.category] || Gift;
  const diffStyle = DIFFICULTY_STYLES[offer.difficulty] || DIFFICULTY_STYLES.easy;
  const iconSrc = offer.icon_url ? sanitizeMediaUrl(offer.icon_url) : null;

  return (
    <Card className="bg-white border-slate-200 hover:border-emerald-500/40 transition-all h-full flex flex-col">
      <CardContent className="p-4 flex-1 flex flex-col">
        <div className="flex items-start gap-3 mb-3">
          {iconSrc ? (
            <img src={iconSrc} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-emerald-100 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
              <Icon className="w-6 h-6 text-emerald-600" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="text-slate-900 font-bold text-sm leading-tight">{offer.title}</h3>
            {offer.offerwall_networks?.name && (
              <p className="text-slate-500 text-xs mt-0.5">{offer.offerwall_networks.name}</p>
            )}
          </div>
        </div>

        {offer.description && (
          <p className="text-slate-500 text-xs mb-3 line-clamp-2 flex-1">{offer.description}</p>
        )}

        <div className="flex items-center gap-2 flex-wrap mb-3">
          {offer.category && (
            <Badge className="bg-slate-100 text-slate-600 text-xs">
              {categoryLabels[offer.category] || offer.category}
            </Badge>
          )}
          <Badge className={`${diffStyle} text-xs border`}>
            {DIFFICULTY_LABELS[offer.difficulty] || 'Łatwe'}
          </Badge>
          {offer.estimated_minutes && (
            <Badge className="bg-slate-100 text-slate-500 text-xs">
              <Clock className="w-2.5 h-2.5 mr-0.5" /> {offer.estimated_minutes} min
            </Badge>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 mt-auto">
          <div className="flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-yellow-600" />
            <span className="text-yellow-600 font-bold text-lg">
              {Number(offer.points_reward || 0).toLocaleString('pl-PL')}
            </span>
            <span className="text-slate-500 text-xs">pkt</span>
          </div>
          <Button
            onClick={() => onStart(offer)}
            size="sm"
            className="bg-gradient-to-r from-emerald-600 to-cyan-600 text-white"
          >
            <ExternalLink className="w-3 h-3 mr-1" /> Start
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
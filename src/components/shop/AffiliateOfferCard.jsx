import React from 'react';
import { motion } from 'framer-motion';
import { Coins, Lock, ShoppingCart, Star, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

/** Karta oferty ze sklepu partnerskiego (AliExpress / Allegro za punkty). */
export default function AffiliateOfferCard({ offer, user, onOrder, index }) {
  const affordable = (user?.points_balance || 0) >= offer.points_price;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      className={`group ${!affordable ? 'opacity-60' : ''}`}
    >
      <Card
        className={`bg-white/60 ${
          offer.is_featured
            ? 'border-orange-500/40 ring-1 ring-orange-500/20'
            : 'border-orange-500/15 hover:border-orange-500/40'
        } overflow-hidden transition-all h-full flex flex-col`}
      >
        <div className="relative h-36 overflow-hidden flex-shrink-0 bg-gradient-to-br from-orange-500 to-red-500">
          {offer.image_url ? (
            <img
              src={offer.image_url}
              alt={offer.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Tag className="w-12 h-12 text-slate-900/70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a2e] via-transparent to-transparent" />
          <div className="absolute top-2 left-2 flex gap-1.5">
            <Badge
              className={`${
                offer.marketplace === 'allegro' ? 'bg-orange-600/90' : 'bg-orange-500/80'
              } text-slate-900 text-[10px] backdrop-blur-sm`}
            >
              {offer.marketplace === 'allegro' ? 'Allegro' : 'AliExpress'}
            </Badge>
            {offer.is_featured && (
              <Badge className="bg-yellow-500/80 text-black text-[10px] backdrop-blur-sm">
                <Star className="w-2.5 h-2.5 mr-0.5 fill-black" /> Hit
              </Badge>
            )}
          </div>
          <div className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-black/15 backdrop-blur-sm">
            <span className="text-slate-900 text-xs font-bold capitalize">{offer.source_network}</span>
          </div>
        </div>
        <CardContent className="p-3 flex flex-col flex-1">
          <h4 className="font-semibold text-slate-900 text-sm mb-1 line-clamp-2">{offer.name}</h4>
          {offer.description && (
            <p className="text-slate-500 text-xs line-clamp-2 mb-2 flex-1">{offer.description}</p>
          )}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5 text-yellow-600">
              <Coins className="w-4 h-4" />
              <span className="font-bold text-lg">{Number(offer.points_price).toLocaleString()}</span>
              <span className="text-slate-500 text-xs">pkt</span>
            </div>
            {offer.price_pln && <span className="text-slate-500 text-xs">{offer.price_pln} zł</span>}
          </div>
          <Button
            onClick={onOrder}
            disabled={!affordable}
            className={`w-full ${
              affordable
                ? 'bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500'
                : 'bg-slate-200 cursor-not-allowed'
            } text-slate-900`}
          >
            {affordable ? (
              <>
                <ShoppingCart className="w-3.5 h-3.5 mr-1.5" /> Zamów za punkty
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 mr-1.5" /> Za mało pkt
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
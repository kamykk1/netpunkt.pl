import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ShoppingCart, Lock, ExternalLink, AlertTriangle } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function PaidShop() {
  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  const getSetting = (key, def) => settings.find(s => s.setting_key === key)?.setting_value ?? def;

  const shopEnabled = getSetting('paid_shop_enabled', 'false') === 'true';
  const shopTitle = getSetting('paid_shop_title', 'Sklep');

  if (!shopEnabled) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-md px-4"
        >
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-slate-500/20 flex items-center justify-center">
            <Lock className="w-10 h-10 text-slate-500" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-3">Sklep niedostępny</h1>
          <p className="text-slate-500 mb-6">
            Sklep jest tymczasowo wyłączony. Wróć wkrótce!
          </p>
          <Link to={createPageUrl('Dashboard')}>
            <Button className="bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700">
              Wróć do panelu
            </Button>
          </Link>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-slate-900">{shopTitle}</h1>
          <p className="text-slate-500 mt-1">
            Płatność kartą / BLIK (PLN) — bez mieszania z punktami aplikacji
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="bg-slate-200/500 border-amber-500/30">
            <CardContent className="py-16 text-center">
              <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-amber-100 flex items-center justify-center">
                <AlertTriangle className="w-10 h-10 text-amber-600" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">Sklep w przygotowaniu</h2>
              <p className="text-slate-500 max-w-md mx-auto mb-4">
                Integracja z systemem płatności Stripe jest w trakcie konfiguracji.
                Tu nie da się zapłacić punktami ani częściowo punktami — tylko pełna kwota w złotówkach.
              </p>
              <p className="text-slate-600 text-sm max-w-md mx-auto mb-6">
                Nagrody i marketplace partnerski (AliExpress, Allegro) — w „Sklep partnerski” i „Katalog nagród”, za punkty.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Link to={createPageUrl('Shop')}>
                  <Button className="bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700">
                    <ShoppingCart className="w-4 h-4 mr-2" />
                    Katalog nagród (punkty)
                  </Button>
                </Link>
                <Link to={createPageUrl('PartnerShop')}>
                  <Button variant="outline" className="border-orange-300 text-orange-800">
                    Sklep partnerski
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

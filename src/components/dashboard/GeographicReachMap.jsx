import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Globe, Users, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

const COUNTRY_META = {
  PL: { name: 'Polska', flag: '🇵🇱', x: 52, y: 32 },
  DE: { name: 'Niemcy', flag: '🇩🇪', x: 45, y: 30 },
  GB: { name: 'UK', flag: '🇬🇧', x: 38, y: 28 },
  FR: { name: 'Francja', flag: '🇫🇷', x: 40, y: 38 },
  US: { name: 'USA', flag: '🇺🇸', x: 15, y: 35 },
  NL: { name: 'Holandia', flag: '🇳🇱', x: 44, y: 28 },
  CZ: { name: 'Czechy', flag: '🇨🇿', x: 50, y: 33 },
  ES: { name: 'Hiszpania', flag: '🇪🇸', x: 35, y: 45 },
  IT: { name: 'Włochy', flag: '🇮🇹', x: 48, y: 40 },
  AT: { name: 'Austria', flag: '🇦🇹', x: 48, y: 34 },
  BE: { name: 'Belgia', flag: '🇧🇪', x: 43, y: 30 },
  SK: { name: 'Słowacja', flag: '🇸🇰', x: 51, y: 34 },
  UA: { name: 'Ukraina', flag: '🇺🇦', x: 58, y: 32 },
};

export default function GeographicReachMap() {
  const [hoveredCountry, setHoveredCountry] = useState(null);
  const [selectedCountry, setSelectedCountry] = useState(null);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['memberCountryCounts'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_member_country_counts');
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 120_000,
  });

  const countries = useMemo(() => {
    return rows
      .map((r) => {
        const code = String(r.country_code || '').toUpperCase();
        const meta = COUNTRY_META[code];
        if (!meta) return null;
        return {
          code,
          name: meta.name,
          flag: meta.flag,
          x: meta.x,
          y: meta.y,
          users: Number(r.member_count) || 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.users - a.users);
  }, [rows]);

  const totalUsers = countries.reduce((sum, c) => sum + c.users, 0);
  const maxUsers = countries.length ? Math.max(...countries.map((c) => c.users)) : 1;

  return (
    <Card className="bg-slate-200/500 border-purple-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-slate-900 flex items-center gap-2">
          <Globe className="w-5 h-5 text-cyan-600" />
          Zasięg geograficzny
        </CardTitle>
        <p className="text-xs text-slate-500">Konta z uzupełnionym krajem w profilu (dane na żywo).</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
          </div>
        ) : countries.length === 0 ? (
          <p className="text-center text-slate-500 py-12 text-sm">
            Brak danych — użytkownicy mogą uzupełnić pole „Kraj” w profilu.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 relative h-80 bg-slate-100/80 rounded-xl overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200" />
              <svg viewBox="0 0 100 60" className="absolute inset-0 w-full h-full opacity-20">
                <path d="M35 20 L55 18 L58 25 L55 35 L45 40 L35 35 L32 28 Z" fill="#6366f1" />
                <path d="M5 15 L20 10 L25 25 L22 45 L15 55 L8 45 L5 30 Z" fill="#6366f1" />
                <path d="M60 15 L85 10 L95 25 L90 40 L75 45 L60 35 Z" fill="#6366f1" />
              </svg>
              {countries.map((country, i) => {
                const size = 8 + (country.users / maxUsers) * 20;
                const isHovered = hoveredCountry === country.code;
                const isSelected = selectedCountry === country.code;
                return (
                  <motion.div
                    key={country.code}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: i * 0.05 }}
                    className="absolute cursor-pointer"
                    style={{ left: `${country.x}%`, top: `${country.y}%` }}
                    onMouseEnter={() => setHoveredCountry(country.code)}
                    onMouseLeave={() => setHoveredCountry(null)}
                    onClick={() => setSelectedCountry(country.code === selectedCountry ? null : country.code)}
                  >
                    <div
                      className={`rounded-full transition-all duration-300 flex items-center justify-center text-xs ${
                        isHovered || isSelected ? 'bg-purple-500 shadow-lg shadow-purple-500/50' : 'bg-cyan-500'
                      }`}
                      style={{ width: size, height: size }}
                    >
                      {size > 20 && country.flag}
                    </div>
                    {(isHovered || isSelected) && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="absolute left-1/2 -translate-x-1/2 -top-14 z-10 bg-white border border-purple-200 rounded-lg p-2 min-w-28 shadow-xl text-center"
                      >
                        <span className="text-lg">{country.flag}</span>
                        <p className="text-slate-900 text-xs font-medium">{country.name}</p>
                        <p className="text-cyan-600 text-sm font-bold">{country.users.toLocaleString('pl-PL')}</p>
                      </motion.div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between mb-4">
                <span className="text-slate-500 text-sm">Top kraje</span>
                <Badge className="bg-purple-100 text-purple-600">
                  <Users className="w-3 h-3 mr-1" />
                  {totalUsers.toLocaleString('pl-PL')}
                </Badge>
              </div>
              {countries.map((country, i) => (
                <motion.div
                  key={country.code}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className={`p-3 rounded-lg cursor-pointer transition-all ${
                    selectedCountry === country.code
                      ? 'bg-purple-100 border border-purple-300'
                      : 'bg-slate-100/80 hover:bg-slate-100'
                  }`}
                  onClick={() => setSelectedCountry(country.code === selectedCountry ? null : country.code)}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{country.flag}</span>
                    <div className="flex-1">
                      <p className="text-slate-900 text-sm font-medium">{country.name}</p>
                      <p className="text-slate-500 text-xs">{country.users.toLocaleString('pl-PL')} kont</p>
                    </div>
                    <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-500 to-cyan-500 rounded-full"
                        style={{ width: `${(country.users / maxUsers) * 100}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
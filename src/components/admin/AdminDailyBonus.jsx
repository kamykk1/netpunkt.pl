import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarCheck, Save, Loader2, Power } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminDailyBonus({ settings }) {
  const queryClient = useQueryClient();

  const getVal = (key, def) => {
    const s = (settings || []).find(s => s.setting_key === key);
    return s ? s.setting_value : def;
  };

  const [enabled, setEnabled] = useState(getVal('daily_bonus_enabled', 'true') === 'true');
  const [streakLength, setStreakLength] = useState(parseInt(getVal('daily_bonus_streak_length', '7'), 10) || 7);
  const [days, setDays] = useState(
    Array.from({ length: 7 }, (_, i) => parseInt(getVal(`daily_bonus_day_${i + 1}`, String([15, 20, 25, 30, 35, 40, 50][i])), 10) || 0)
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const updates = [
        { key: 'daily_bonus_enabled', value: enabled ? 'true' : 'false', type: 'boolean' },
        { key: 'daily_bonus_streak_length', value: String(streakLength), type: 'integer' },
      ];
      for (let i = 0; i < 7; i++) {
        updates.push({ key: `daily_bonus_day_${i + 1}`, value: String(days[i] || 0), type: 'integer' });
      }
      for (const u of updates) {
        const ex = (settings || []).find(s => s.setting_key === u.key);
        if (ex) await base44.entities.SiteSettings.update(ex.id, { setting_value: u.value });
        else await base44.entities.SiteSettings.create({
          setting_key: u.key,
          setting_value: u.value,
          setting_type: u.type,
          category: 'daily_bonus',
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      toast.success('Ustawienia codziennego bonusu zapisane!');
    },
    onError: () => toast.error('Błąd podczas zapisywania ustawień'),
  });

  const updateDay = (i, val) => {
    const next = [...days];
    next[i] = parseInt(val, 10) || 0;
    setDays(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between p-4 rounded-xl bg-slate-100/60 border border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center">
            <Power className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <p className="text-slate-900 font-semibold">Włącz system</p>
            <p className="text-slate-500 text-sm">Aktywuj codzienny bonus za logowanie</p>
          </div>
        </div>
        <AdminSwitch checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <div className="p-4 rounded-xl bg-slate-100/60 border border-slate-200">
        <Label className="text-slate-900 font-semibold mb-2 block">Długość cyklu (dni)</Label>
        <Input
          type="number"
          min={1}
          max={30}
          value={streakLength}
          onChange={(e) => setStreakLength(parseInt(e.target.value, 10) || 1)}
          className="bg-white border-slate-300 text-slate-900 max-w-xs"
        />
        <p className="text-slate-500 text-xs mt-1">Po tym wielu dniach cykl resetuje się do dnia 1.</p>
      </div>

      <div className="p-4 rounded-xl bg-slate-100/60 border border-slate-200">
        <p className="text-slate-900 font-semibold mb-3 flex items-center gap-2">
          <CalendarCheck className="w-5 h-5 text-teal-600" />
          Nagrody za poszczególne dni
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {days.map((reward, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <span className="text-slate-500 text-xs font-semibold">Dzień {i + 1}</span>
              <div className="relative w-full">
                <NetPunktIcon className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-amber-500" />
                <Input
                  type="number"
                  min={0}
                  value={reward}
                  onChange={(e) => updateDay(i, e.target.value)}
                  className="bg-white border-slate-300 text-slate-900 pl-7 text-center"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 p-3 rounded-lg bg-slate-100/50 border border-slate-300 space-y-1">
          <p className="text-slate-500 text-xs">Łączna pula nagród za pełny cykl:</p>
          <p className="text-slate-900 font-bold text-lg">
            <NetPunktAmount value={days.reduce((s, c) => s + c, 0)} numberClassName="text-lg font-bold" />
          </p>
        </div>
      </div>

      <Button
        onClick={() => saveMutation.mutate()}
        disabled={saveMutation.isPending}
        className="bg-gradient-to-r from-teal-600 to-purple-600 hover:from-teal-500 hover:to-purple-500 text-white"
      >
        {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
        Zapisz ustawienia
      </Button>
    </div>
  );
}

import React from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AreaChart, Area, BarChart, Bar, 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { TrendingUp, Eye, Calendar } from 'lucide-react';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import NetPunktWord from '@/components/NetPunktWord.jsx';
import {
  POINTS_EARNINGS_SOURCE_LABELS,
  pointsEarningsSourceKey,
  pointsHistoryAmount,
  pointsHistoryType,
} from '@/lib/pointsHistoryUi';

const COLORS = ['#8b5cf6', '#06b6d4', '#ec4899', '#10b981', '#f59e0b'];

export default function ProgressCharts({ pointsHistory = [], adViews = [], period = 'week' }) {
  const dayCount = period === 'week' ? 7 : period === 'month' ? 30 : 365;

  const aggregateByDay = (data, valueKey = 'amount') => {
    const result = [];
    for (let i = dayCount - 1; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dayKey = date.toISOString().split('T')[0];
      const dayName = date.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric' });
      
      const dayData = data.filter(d => {
        if (!d.created_date) return false;
        const ts = new Date(d.created_date);
        if (isNaN(ts.getTime())) return false;
        return ts.toISOString().split('T')[0] === dayKey;
      });
      
      result.push({
        name: dayName,
        value: dayData.reduce((sum, d) => sum + (
          valueKey === 'amount' ? pointsHistoryAmount(d) : (Number(d[valueKey]) || 0)
        ), 0),
        count: dayData.length,
      });
    }
    return result;
  };

  const pointsData = aggregateByDay(pointsHistory, 'amount');
  const viewsData = aggregateByDay(adViews, 'points_earned');

  const earningsBySource = pointsHistory.reduce((acc, h) => {
    const amt = pointsHistoryAmount(h);
    if (amt <= 0) return acc;
    const key = pointsEarningsSourceKey(pointsHistoryType(h));
    acc[key] = (acc[key] || 0) + amt;
    return acc;
  }, {});

  const pieData = Object.entries(earningsBySource)
    .map(([key, value]) => ({
      name: POINTS_EARNINGS_SOURCE_LABELS[key] || POINTS_EARNINGS_SOURCE_LABELS.other,
      value,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  const PointsTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-100 border border-purple-200 rounded-lg p-3 shadow-xl">
          <p className="text-slate-900 font-medium">{label}</p>
          <p className="text-purple-600">
            <NetPunktAmount
              value={payload[0].value}
              showWord={false}
              numberClassName="font-semibold text-purple-600"
              iconClassName="w-4 h-4 text-amber-500 shrink-0"
            />
          </p>
        </div>
      );
    }
    return null;
  };

  const CountTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-100 border border-purple-200 rounded-lg p-3 shadow-xl">
          <p className="text-slate-900 font-medium">{label}</p>
          <p className="text-cyan-600 font-semibold">
            {Number(payload[0].value).toLocaleString('pl-PL')}
          </p>
        </div>
      );
    }
    return null;
  };

  const PieTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const val = Number(payload[0].value) || 0;
      return (
        <div className="bg-slate-100 border border-purple-200 rounded-lg p-3 shadow-xl">
          <p className="text-slate-900 font-medium text-sm mb-1">{payload[0].name}</p>
          <NetPunktAmount
            value={val}
            showWord={false}
            numberClassName="font-semibold text-slate-900"
            iconClassName="w-4 h-4 text-amber-500 shrink-0"
          />
        </div>
      );
    }
    return null;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Wykres liniowy - punkty w czasie */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="bg-slate-200/500 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-slate-900 flex items-center gap-1.5 flex-wrap text-base">
              Zdobyte <NetPunktWord count={2} iconClassName="w-5 h-5 text-amber-500 shrink-0" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={pointsData}>
                  <defs>
                    <linearGradient id="colorPoints" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip content={<PointsTooltip />} />
                  <Area 
                    type="monotone" 
                    dataKey="value" 
                    stroke="#8b5cf6" 
                    strokeWidth={2}
                    fill="url(#colorPoints)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Wykres słupkowy - wyświetlenia */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card className="bg-slate-200/500 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
              <Eye className="w-5 h-5 text-cyan-600" />
              Obejrzane reklamy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={viewsData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip content={<CountTooltip />} />
                  <Bar 
                    dataKey="count" 
                    fill="#06b6d4" 
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Wykres kołowy - źródła zarobków */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card className="bg-slate-200/500 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
              <TrendingUp className="w-5 h-5 text-pink-600" />
              Źródła zarobków
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 flex items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<PieTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 min-w-32">
                {pieData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full shrink-0" 
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-slate-500 text-xs">{entry.name}</span>
                    <span className="text-slate-900 text-xs font-medium ml-auto">
                      <NetPunktAmount
                        value={entry.value}
                        showWord={false}
                        numberClassName="text-xs font-medium text-slate-900"
                        iconClassName="w-3 h-3 text-amber-500 shrink-0"
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Statystyki tygodniowe */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card className="bg-slate-200/500 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-slate-900 flex items-center gap-2 text-base">
              <Calendar className="w-5 h-5 text-emerald-600" />
              Podsumowanie tygodnia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[
                {
                  label: (
                    <span className="inline-flex items-center gap-1 flex-wrap">
                      Zdobyte <NetPunktWord count={5} iconClassName="w-3.5 h-3.5 text-amber-500 shrink-0" wordClassName="text-sm" />
                    </span>
                  ),
                  value: pointsData.reduce((s, d) => s + d.value, 0),
                  isPoints: true,
                  color: 'text-purple-600',
                  bg: 'bg-purple-100',
                },
                {
                  label: 'Reklamy obejrzane',
                  value: viewsData.reduce((s, d) => s + d.count, 0),
                  isPoints: false,
                  color: 'text-cyan-600',
                  bg: 'bg-cyan-100',
                },
                {
                  label: 'Średnia dzienna',
                  value: Math.round(pointsData.reduce((s, d) => s + d.value, 0) / (dayCount || 1)),
                  isPoints: true,
                  color: 'text-emerald-600',
                  bg: 'bg-emerald-100',
                },
              ].map((stat, i) => (
                <div key={i} className={`p-4 rounded-xl ${stat.bg}`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500 text-sm">{stat.label}</span>
                    {stat.isPoints ? (
                      <NetPunktAmount
                        value={stat.value}
                        showWord={false}
                        numberClassName={`text-2xl font-bold ${stat.color}`}
                        iconClassName="w-5 h-5 text-amber-500 shrink-0"
                      />
                    ) : (
                      <span className={`text-2xl font-bold ${stat.color}`}>
                        {stat.value.toLocaleString('pl-PL')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

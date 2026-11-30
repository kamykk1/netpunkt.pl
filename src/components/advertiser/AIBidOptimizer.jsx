import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  TrendingUp, Loader2, Zap, Target, DollarSign,
  ArrowUp, ArrowDown, Minus, BarChart3, Lightbulb,
  CheckCircle, AlertTriangle
} from 'lucide-react';

const CAMPAIGN_TYPES = [
  { id: 'ptc', label: 'PTC (Pay-To-Click)', avgCpc: 0.05, avgCtr: 2.5 },
  { id: 'ptr', label: 'PTR (Pay-To-Read)', avgCpc: 0.08, avgCtr: 4.2 },
  { id: 'ptv', label: 'PTV (Pay-To-View)', avgCpv: 0.12, avgCtr: 6.8 },
  { id: 'banner', label: 'Banner', avgCpm: 2.50, avgCtr: 0.8 },
];

const CATEGORIES = [
  { id: 'tech', label: 'Technologia', modifier: 1.2 },
  { id: 'finance', label: 'Finanse', modifier: 1.5 },
  { id: 'shopping', label: 'Zakupy', modifier: 1.0 },
  { id: 'gaming', label: 'Gaming', modifier: 1.3 },
  { id: 'health', label: 'Zdrowie', modifier: 1.1 },
  { id: 'entertainment', label: 'Rozrywka', modifier: 0.9 },
];

export default function AIBidOptimizer({ onApplyBid, historicalData }) {
  const [input, setInput] = useState({
    campaignType: 'ptc',
    category: 'shopping',
    targetCtr: 3.0,
    dailyBudget: 100,
    targetCountry: 'PL',
  });
  const [analyzing, setAnalyzing] = useState(false);
  const [recommendation, setRecommendation] = useState(null);

  const analyzeBid = async () => {
    setAnalyzing(true);

    // Symulacja analizy historycznych danych
    const campaignConfig = CAMPAIGN_TYPES.find(c => c.id === input.campaignType);
    const categoryConfig = CATEGORIES.find(c => c.id === input.category);
    
    // Bazowe stawki z modyfikatorami
    const baseRate = campaignConfig.avgCpc || campaignConfig.avgCpv || (campaignConfig.avgCpm / 1000);
    const categoryModifier = categoryConfig?.modifier || 1;
    const countryModifier = input.targetCountry === 'PL' ? 0.8 : input.targetCountry === 'DE' ? 1.3 : 1.0;
    
    // Oblicz optymalne stawki
    const optimalBid = baseRate * categoryModifier * countryModifier;
    const minBid = optimalBid * 0.7;
    const maxBid = optimalBid * 1.4;
    
    // Predykcje
    const estimatedCtr = (campaignConfig.avgCtr || 2.0) * (optimalBid / baseRate);
    const estimatedImpressions = Math.round(input.dailyBudget / optimalBid);
    const estimatedClicks = Math.round(estimatedImpressions * (estimatedCtr / 100));

    // Generuj rekomendacje AI
    const aiResult = await base44.integrations.Core.InvokeLLM({
      prompt: `Jesteś ekspertem od real-time optymalizacji kampanii reklamowych. Przeanalizuj dane i podaj natychmiastowe, konkretne rekomendacje oparte na aktualnych trendach rynkowych.

DANE KAMPANII:
- Typ: ${campaignConfig.label}
- Kategoria: ${categoryConfig.label}
- Budżet dzienny: ${input.dailyBudget} PLN
- Kraj docelowy: ${input.targetCountry}
- Docelowy CTR: ${input.targetCtr}%

OBLICZONE WARTOŚCI:
- Optymalna stawka: ${optimalBid.toFixed(3)} PLN
- Szacowany CTR: ${estimatedCtr.toFixed(1)}%
- Szacowane wyświetlenia/dzień: ${estimatedImpressions}
- Szacowane kliknięcia/dzień: ${estimatedClicks}
- Szacowany koszt/dzień: ${(optimalBid * estimatedClicks).toFixed(2)} PLN

Uwzględnij w analizie:
1. Aktualne trendy cenowe dla kategorii ${categoryConfig.label} na rynku polskim
2. Optymalne godziny emisji dla tego typu kampanii
3. Sugestię harmonogramu stawek (bid scheduling) - kiedy podnosić/obniżać stawki
4. Analizę konkurencyjności stawki relative do rynku

Zwróć:
- tips: 5 KONKRETNYCH, MIERZALNYCH wskazówek z danymi liczbowymi
- potentialScore: ocena 1-10
- riskLevel: "Niskie" / "Średnie" / "Wysokie"
- summary: 2-zdaniowe podsumowanie
- bid_schedule: obiekt z peak_hours (tablica godzin np [9,10,11,18,19,20]), off_peak_multiplier (np 0.7), peak_multiplier (np 1.3)
- competitor_level: "niska" | "srednia" | "wysoka" konkurencja w tej niszy
- recommended_daily_cap: sugerowany dzienny limit budżetu jako liczba PLN`,
      response_json_schema: {
        type: "object",
        properties: {
          tips: { type: "array", items: { type: "string" } },
          potentialScore: { type: "number" },
          riskLevel: { type: "string" },
          summary: { type: "string" },
          bid_schedule: {
            type: "object",
            properties: {
              peak_hours: { type: "array", items: { type: "number" } },
              off_peak_multiplier: { type: "number" },
              peak_multiplier: { type: "number" }
            }
          },
          competitor_level: { type: "string" },
          recommended_daily_cap: { type: "number" }
        }
      }
    });

    setRecommendation({
      optimalBid: optimalBid,
      minBid: minBid,
      maxBid: maxBid,
      estimatedCtr: estimatedCtr,
      estimatedImpressions: estimatedImpressions,
      estimatedClicks: estimatedClicks,
      estimatedCost: optimalBid * estimatedClicks,
      ...aiResult
    });

    setAnalyzing(false);
    toast.success('Analiza zakończona!');
  };

  const getBidTrend = () => {
    if (!recommendation) return null;
    const avgMarket = CAMPAIGN_TYPES.find(c => c.id === input.campaignType)?.avgCpc || 0.05;
    if (recommendation.optimalBid > avgMarket * 1.1) return { icon: ArrowUp, color: 'text-red-500', label: 'Powyżej średniej' };
    if (recommendation.optimalBid < avgMarket * 0.9) return { icon: ArrowDown, color: 'text-green-400', label: 'Poniżej średniej' };
    return { icon: Minus, color: 'text-yellow-600', label: 'W normie' };
  };

  const trend = getBidTrend();

  return (
    <div className="space-y-6">
      {/* Input Form */}
      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-slate-900 flex items-center gap-2">
            <Target className="w-5 h-5 text-cyan-600" />
            Parametry kampanii
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Typ kampanii</Label>
              <Select value={input.campaignType} onValueChange={(v) => setInput({...input, campaignType: v})}>
                <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-purple-200">
                  {CAMPAIGN_TYPES.map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Kategoria</Label>
              <Select value={input.category} onValueChange={(v) => setInput({...input, category: v})}>
                <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-purple-200">
                  {CATEGORIES.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-slate-600">Budżet dzienny (PLN)</Label>
              <Input
                type="number"
                value={input.dailyBudget}
                onChange={(e) => setInput({...input, dailyBudget: parseFloat(e.target.value) || 0})}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Docelowy CTR (%)</Label>
              <Input
                type="number"
                step="0.1"
                value={input.targetCtr}
                onChange={(e) => setInput({...input, targetCtr: parseFloat(e.target.value) || 0})}
                className="bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-600">Kraj docelowy</Label>
              <Select value={input.targetCountry} onValueChange={(v) => setInput({...input, targetCountry: v})}>
                <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-purple-200">
                  <SelectItem value="PL">🇵🇱 Polska</SelectItem>
                  <SelectItem value="DE">🇩🇪 Niemcy</SelectItem>
                  <SelectItem value="GB">🇬🇧 UK</SelectItem>
                  <SelectItem value="US">🇺🇸 USA</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button 
            onClick={analyzeBid} 
            disabled={analyzing}
            className="w-full bg-gradient-to-r from-purple-600 to-cyan-600"
          >
            {analyzing ? (
              <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Analizowanie...</>
            ) : (
              <><Zap className="w-4 h-4 mr-2" /> Optymalizuj stawki AI</>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Recommendations */}
      {recommendation && (
        <div className="space-y-4">
          {/* Optimal Bid Card */}
          <Card className="bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 border-emerald-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Optymalna stawka</p>
                  <p className="text-4xl font-bold text-slate-900">
                    {recommendation.optimalBid.toFixed(3)} <span className="text-lg">PLN</span>
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    {trend && (
                      <Badge className={`${trend.color} bg-transparent border border-current`}>
                        <trend.icon className="w-3 h-3 mr-1" />
                        {trend.label}
                      </Badge>
                    )}
                    <span className="text-slate-500 text-sm">
                      Zakres: {recommendation.minBid.toFixed(3)} - {recommendation.maxBid.toFixed(3)} PLN
                    </span>
                  </div>
                </div>
                <Button 
                  onClick={() => onApplyBid?.(recommendation.optimalBid)}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Zastosuj
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Predictions */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-slate-200/500 border-purple-200">
              <CardContent className="p-4 text-center">
                <BarChart3 className="w-6 h-6 text-cyan-600 mx-auto mb-2" />
                <p className="text-2xl font-bold text-slate-900">{recommendation.estimatedCtr.toFixed(1)}%</p>
                <p className="text-slate-500 text-xs">Szacowany CTR</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-200/500 border-purple-200">
              <CardContent className="p-4 text-center">
                <Target className="w-6 h-6 text-pink-600 mx-auto mb-2" />
                <p className="text-2xl font-bold text-slate-900">{recommendation.estimatedImpressions.toLocaleString()}</p>
                <p className="text-slate-500 text-xs">Wyświetlenia/dzień</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-200/500 border-purple-200">
              <CardContent className="p-4 text-center">
                <TrendingUp className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                <p className="text-2xl font-bold text-slate-900">{recommendation.estimatedClicks.toLocaleString()}</p>
                <p className="text-slate-500 text-xs">Kliknięcia/dzień</p>
              </CardContent>
            </Card>
            <Card className="bg-slate-200/500 border-purple-200">
              <CardContent className="p-4 text-center">
                <DollarSign className="w-6 h-6 text-yellow-600 mx-auto mb-2" />
                <p className="text-2xl font-bold text-slate-900">{recommendation.estimatedCost.toFixed(2)}</p>
                <p className="text-slate-500 text-xs">Koszt/dzień (PLN)</p>
              </CardContent>
            </Card>
          </div>

          {/* AI Tips */}
          <Card className="bg-slate-200/500 border-purple-200">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-yellow-600" />
                  Rekomendacje real-time AI
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Badge className="bg-slate-200 text-slate-600">
                    Konkurencja: {recommendation.competitor_level || 'średnia'}
                  </Badge>
                  <Badge className={`${
                    recommendation.potentialScore >= 7 ? 'bg-emerald-500' :
                    recommendation.potentialScore >= 5 ? 'bg-yellow-500' : 'bg-red-500'
                  }`}>
                    {recommendation.potentialScore}/10
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-slate-600 mb-4">{recommendation.summary}</p>
              <div className="space-y-2 mb-4">
                {recommendation.tips?.map((tip, i) => (
                  <div key={i} className="flex items-start gap-2 p-2 bg-slate-100/80 rounded-lg">
                    <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <span className="text-slate-600 text-sm">{tip}</span>
                  </div>
                ))}
              </div>

              {/* Bid Schedule */}
              {recommendation.bid_schedule && (
                <div className="p-3 bg-cyan-100 border border-cyan-200 rounded-lg mb-4">
                  <p className="text-cyan-600 font-medium text-sm mb-2">📅 Harmonogram stawek (Bid Scheduling)</p>
                  <div className="grid grid-cols-3 gap-3 text-center text-xs">
                    <div>
                      <p className="text-slate-500">Godziny szczytu</p>
                      <p className="text-slate-900 font-bold">{recommendation.bid_schedule.peak_hours?.slice(0,4).join(', ')}h</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Mnożnik szczyt</p>
                      <p className="text-emerald-600 font-bold">x{recommendation.bid_schedule.peak_multiplier}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Mnożnik off-peak</p>
                      <p className="text-amber-600 font-bold">x{recommendation.bid_schedule.off_peak_multiplier}</p>
                    </div>
                  </div>
                </div>
              )}

              {recommendation.recommended_daily_cap && (
                <div className="p-3 bg-purple-100 border border-purple-200 rounded-lg mb-4 flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-purple-600" />
                  <span className="text-purple-600 text-sm">Sugerowany dzienny cap budżetu: <strong>{recommendation.recommended_daily_cap} PLN</strong></span>
                </div>
              )}

              <div className="p-3 bg-yellow-100 border border-yellow-500/30 rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-600" />
                <span className="text-yellow-300 text-sm">Poziom ryzyka: {recommendation.riskLevel}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
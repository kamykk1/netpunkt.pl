import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Download, GitBranch, Server, AlertTriangle } from 'lucide-react';

const GITHUB_REPO = 'kamykk1/netpunkt.pl';
const META_KEYS = ['app_deployed_git_sha', 'app_deployed_at', 'app_deployed_branch'];

async function fetchLatestSha(branch) {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits/${encodeURIComponent(branch)}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.sha || null;
}

export default function AdminAppUpdater() {
  const queryClient = useQueryClient();
  const [pollDeploy, setPollDeploy] = useState(false);
  const [pollStartedAt, setPollStartedAt] = useState(null);

  const { data: metaRows = [] } = useQuery({
    queryKey: ['appDeployMeta'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', META_KEYS);
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: pollDeploy ? 4000 : false,
  });

  const getMeta = (key, def = '') => metaRows.find((r) => r.setting_key === key)?.setting_value ?? def;
  const deployedSha = getMeta('app_deployed_git_sha', '');
  const deployedAt = getMeta('app_deployed_at', '');
  const branch = getMeta('app_deployed_branch', 'main');

  const { data: latestSha, isLoading: latestLoading } = useQuery({
    queryKey: ['githubLatestSha', branch],
    queryFn: () => fetchLatestSha(branch),
    staleTime: 60_000,
  });

  const { data: runs = [] } = useQuery({
    queryKey: ['deploymentRequests'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('deployment_requests')
        .select('*')
        .order('created_date', { ascending: false })
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: pollDeploy ? 4000 : false,
    staleTime: 120_000,
  });

  const activeRun = runs.find((r) => r.status === 'pending' || r.status === 'running');

  useEffect(() => {
    if (activeRun) {
      setPollDeploy(true);
      setPollStartedAt((prev) => prev ?? Date.now());
      return;
    }
    if (pollStartedAt && Date.now() - pollStartedAt < 12_000) {
      setPollDeploy(true);
      return;
    }
    setPollDeploy(false);
    setPollStartedAt(null);
  }, [activeRun?.id, activeRun?.status]);

  const requestUpdate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('request_app_deployment');
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Aktualizacja dodana do kolejki. Watcher na VPS rozpocznie instalację.');
      setPollStartedAt(Date.now());
      setPollDeploy(true);
      queryClient.invalidateQueries({ queryKey: ['deploymentRequests'] });
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się zakolejkować aktualizacji.'),
  });

  const short = (sha) => (sha && sha.length > 7 ? sha.slice(0, 7) : sha || '—');
  const upToDate = deployedSha && latestSha && deployedSha.startsWith(latestSha.slice(0, 7));
  const needsWatcher = !deployedSha && !activeRun;

  return (
    <Card className="bg-white border-slate-200">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2">
          <Download className="w-5 h-5 text-violet-600" />
          Aktualizacja aplikacji (VPS)
        </CardTitle>
        <CardDescription className="text-slate-600">
          Przycisk poniżej dodaje <strong>jedno</strong> żądanie do kolejki — watcher na VPS (co ~20 s) uruchamia{' '}
          <strong>update-vps.sh</strong> bez kasowania bazy. To nie włącza trybu „wiecznego” odświeżania: lista
          historii ładuje się ponownie tylko przez kilkanaście sekund po kliknięciu lub gdy wdrożenie jest w toku.
          Osobno na serwerze może działać timer <code className="text-xs">netpunkt-update.timer</code> (domyślnie ok. 03:30)
          — codzienne pobranie z GitHub niezależnie od panelu. Katalog: <code className="text-xs">/var/www/netpunkt.pl</code>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {needsWatcher && (
          <div className="flex gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Brak zapisanego SHA wdrożenia — uruchom na VPS usługę{' '}
              <code className="text-xs">netpunkt-deployment-watcher</code> i jednorazowo{' '}
              <code className="text-xs">bash deploy/update-vps.sh</code>.
            </span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-slate-500 flex items-center gap-1">
              <Server className="w-3.5 h-3.5" /> Na serwerze
            </p>
            <p className="font-mono text-slate-900 mt-1">{short(deployedSha)}</p>
            {deployedAt && (
              <p className="text-xs text-slate-500 mt-1">
                {new Date(deployedAt).toLocaleString('pl-PL')}
              </p>
            )}
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-slate-500 flex items-center gap-1">
              <GitBranch className="w-3.5 h-3.5" /> GitHub ({branch})
            </p>
            <p className="font-mono text-slate-900 mt-1">
              {latestLoading ? '…' : short(latestSha)}
            </p>
            {upToDate ? (
              <Badge className="mt-2 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Aktualna wersja</Badge>
            ) : (
              <Badge className="mt-2 bg-violet-100 text-violet-800 hover:bg-violet-100">Dostępna nowsza wersja</Badge>
            )}
          </div>
        </div>

        <Button
          className="bg-violet-600 hover:bg-violet-700 text-white"
          disabled={requestUpdate.isPending || !!activeRun || latestLoading}
          onClick={() => requestUpdate.mutate()}
        >
          {requestUpdate.isPending || activeRun ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Download className="w-4 h-4 mr-2" />
          )}
          {activeRun ? 'Aktualizacja w toku…' : 'Zainstaluj aktualizację z GitHub'}
        </Button>

        {runs.length > 0 && (
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <p className="text-xs font-medium text-slate-700">Ostatnie żądania</p>
            {runs.map((r) => (
              <div key={r.id} className="text-xs text-slate-600 flex justify-between gap-2">
                <span>{new Date(r.created_date).toLocaleString('pl-PL')}</span>
                <span className="font-medium">
                  {r.status === 'completed' && '✓ zakończono'}
                  {r.status === 'failed' && '✗ błąd'}
                  {r.status === 'running' && '⟳ trwa'}
                  {r.status === 'pending' && '⋯ kolejka'}
                </span>
              </div>
            ))}
            {runs[0]?.log_excerpt && runs[0].status === 'failed' && (
              <pre className="text-[10px] bg-slate-50 p-2 rounded border border-slate-200 overflow-x-auto whitespace-pre-wrap">
                {runs[0].log_excerpt}
              </pre>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
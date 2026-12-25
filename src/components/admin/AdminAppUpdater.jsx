import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Download, GitBranch, Server, AlertTriangle, RotateCcw } from 'lucide-react';

const GITHUB_REPO = 'kamykk1/netpunkt.pl';
const META_KEYS = ['app_deployed_git_sha', 'app_deployed_at', 'app_deployed_branch'];

/** Po tym czasie pending/running nie blokuje przycisku (wiszący wpis w bazie). */
const LIVE_DEPLOY_MAX_MS = 90 * 60 * 1000;
/** Odświeżanie listy w przeglądarce — max po kliknięciu / podczas żywego wdrożenia. */
const POLL_UI_MAX_MS = 20 * 60 * 1000;
const POLL_INTERVAL_MS = 5000;

async function fetchLatestSha(branch) {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits/${encodeURIComponent(branch)}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.sha || null;
}

function deployRunAgeMs(r) {
  const raw = r.started_at || r.created_date;
  if (!raw) return 0;
  return Date.now() - new Date(raw).getTime();
}

function isLiveDeployRun(r) {
  if (r.status !== 'pending' && r.status !== 'running') return false;
  return deployRunAgeMs(r) < LIVE_DEPLOY_MAX_MS;
}

export default function AdminAppUpdater() {
  const queryClient = useQueryClient();
  const [pollDeploy, setPollDeploy] = useState(false);
  const [pollStartedAt, setPollStartedAt] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        await supabase.rpc('expire_stale_deployment_requests', { p_max_minutes: 45 });
        queryClient.invalidateQueries({ queryKey: ['deploymentRequests'] });
      } catch {
        /* stara migracja na VPS — ignoruj */
      }
    })();
  }, [queryClient]);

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
    refetchInterval: pollDeploy ? POLL_INTERVAL_MS : false,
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
    refetchInterval: pollDeploy ? POLL_INTERVAL_MS : false,
    staleTime: 120_000,
  });

  const activeRun = useMemo(() => runs.find(isLiveDeployRun), [runs]);
  const stuckRuns = useMemo(
    () =>
      runs.filter(
        (r) => (r.status === 'pending' || r.status === 'running') && !isLiveDeployRun(r),
      ),
    [runs],
  );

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
  }, [activeRun?.id, activeRun?.status, pollStartedAt]);

  useEffect(() => {
    if (!pollDeploy || !pollStartedAt) return undefined;
    if (Date.now() - pollStartedAt < POLL_UI_MAX_MS) return undefined;
    const t = setTimeout(() => {
      setPollDeploy(false);
      setPollStartedAt(null);
    }, 0);
    return () => clearTimeout(t);
  }, [pollDeploy, pollStartedAt]);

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

  const resetQueue = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('admin_reset_deployment_queue');
      if (error) throw error;
      return data;
    },
    onSuccess: (n) => {
      toast.success(n ? `Zresetowano ${n} wiszących żądań.` : 'Brak wiszących żądań w kolejce.');
      setPollDeploy(false);
      setPollStartedAt(null);
      queryClient.invalidateQueries({ queryKey: ['deploymentRequests'] });
    },
    onError: (err) => toast.error(err?.message || 'Nie udało się zresetować kolejki.'),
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
          Jedno kliknięcie dodaje żądanie do bazy; usługa systemowa{' '}
          <code className="text-xs">netpunkt-deployment-watcher</code> na VPS (nie ta karta) co ~20 s sprawdza kolejkę i
          uruchamia <strong>update-vps.sh</strong>. Przeglądarka odświeża status tylko przez kilkadziesiąt sekund po
          kliknięciu lub podczas żywego wdrożenia — nie „cały czas w tle”.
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

        {stuckRuns.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <div className="flex gap-2 flex-1">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                W bazie są wiszące wpisy „kolejka” / „trwa” (starsze niż ~90 min) — panel mógł wyglądać jakby
                aktualizacja nie kończyła się. Zresetuj kolejkę lub poczekaj na automatyczne wygaszenie.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 border-amber-300"
              disabled={resetQueue.isPending}
              onClick={() => resetQueue.mutate()}
            >
              {resetQueue.isPending ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4 mr-1" />
              )}
              Resetuj wiszące
            </Button>
          </div>
        )}

        {pollDeploy && (
          <p className="text-xs text-slate-500">
            Sprawdzam status wdrożenia co kilka sekund (tylko w tej karcie, max ~20 min)…
          </p>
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
                  {r.status === 'running' &&
                    (isLiveDeployRun(r) ? '⟳ trwa' : '⟳ wiszące (stare)')}
                  {r.status === 'pending' &&
                    (isLiveDeployRun(r) ? '⋯ kolejka' : '⋯ wiszące (stare)')}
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
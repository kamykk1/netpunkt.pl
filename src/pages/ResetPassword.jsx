import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Lock, CheckCircle2, ArrowLeft } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { createPageUrl } from '@/utils';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReady(true);
    }).catch(() => {});
    return () => subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 10) {
      setError('Hasło musi mieć co najmniej 10 znaków.');
      return;
    }
    if (password !== confirm) {
      setError('Hasła nie są zgodne.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
      await supabase.auth.signOut().catch(() => {});
      const redirectTimer = setTimeout(() => navigate(createPageUrl('Login')), 2500);
      return () => clearTimeout(redirectTimer);
    } catch (err) {
      setError(err.message || 'Nie udało się zaktualizować hasła.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Exo+2:wght@700;900&display=swap');
        .logo-text {
          font-family: 'Exo 2', sans-serif;
          font-weight: 900;
          background: linear-gradient(90deg, #8b5cf6, #06b6d4);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
      `}</style>

      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <NetPunktIcon className="w-8 h-8 text-purple-500" />
            <span className="logo-text text-4xl">netpunkt.pl</span>
          </div>
        </div>

        <Card className="bg-white border border-purple-200">
          <CardHeader>
            <CardTitle className="text-slate-900 text-xl flex items-center gap-2">
              <Lock className="w-5 h-5 text-purple-600" /> Ustaw nowe hasło
            </CardTitle>
            <CardDescription className="text-slate-500">
              Wpisz i potwierdź swoje nowe hasło.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {done ? (
              <div className="text-center py-6">
                <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-600 mb-4" />
                <p className="text-slate-900 font-medium mb-2">Hasło zostało zmienione!</p>
                <p className="text-slate-500 text-sm">Za chwilę zostaniesz przeniesiony do logowania.</p>
              </div>
            ) : !ready ? (
              <div className="flex flex-col items-center py-6">
                <Loader2 className="w-8 h-8 animate-spin text-purple-500 mb-3" />
                <p className="text-slate-500 text-sm">Weryfikacja linku…</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-slate-600">Nowe hasło</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={10}
                    className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm" className="text-slate-600">Powtórz hasło</Label>
                  <Input
                    id="confirm"
                    type="password"
                    placeholder="••••••••"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength={10}
                    className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500"
                  />
                </div>

                {error && (
                  <div className="text-red-500 text-sm bg-red-100 border border-red-500/20 rounded-lg px-3 py-2">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white"
                >
                  {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Zapisz nowe hasło
                </Button>
              </form>
            )}

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => navigate(createPageUrl('Login'))}
                className="text-sm text-purple-600 hover:text-purple-600 transition-colors inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Wróć do logowania
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Zap, Mail, ArrowLeft } from 'lucide-react';
import { createPageUrl } from '@/utils';
import { validatePersonalData, pickPersonalData, PHONE_HINT } from '@/lib/personal-data';

const EMPTY_PERSONAL = {
  first_name: '',
  last_name: '',
  phone_number: '',
  street_address: '',
  postal_code: '',
  city: '',
  country: 'PL',
  date_of_birth: '',
};

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [login, setLogin] = useState('');
  const [gameNick, setGameNick] = useState('');
  const [personal, setPersonal] = useState(EMPTY_PERSONAL);
  const setPersonalField = (key, value) => setPersonal((p) => ({ ...p, [key]: value }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'register') {
        const validationError = validatePersonalData(personal);
        if (validationError) throw new Error(validationError);

        const fullName = `${personal.first_name.trim()} ${personal.last_name.trim()}`;
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) throw error;

        if (data.user) {
          // Login must be unique — check before writing the profile.
          const desiredLogin = (login.trim() || displayName.trim() || fullName)
            .replace(/[^A-Za-z0-9_]/g, '');
          const { data: loginTaken } = await supabase
            .from('user_profiles')
            .select('id')
            .filter('login', 'ilike', desiredLogin)
            .maybeSingle();
          const finalLogin = loginTaken ? `${desiredLogin}${Math.floor(Math.random() * 9000 + 1000)}` : desiredLogin;

          const code = (displayName || email.split('@')[0]).toUpperCase().slice(0, 6)
            + Math.random().toString(36).substring(2, 6).toUpperCase();

          const { error: profileError } = await supabase.from('user_profiles').upsert({
            ...pickPersonalData(personal),
            id: data.user.id,
            display_name: displayName.trim() || fullName,
            game_nick: gameNick.trim() || displayName.trim() || fullName,
            login: finalLogin,
            referral_code: code,
            created_date: new Date().toISOString(),
            updated_date: new Date().toISOString(),
          });
          if (profileError) throw new Error('Konto zostało utworzone, ale nie udało się zapisać danych. Zaloguj się i uzupełnij profil.');
        }
      } else if (mode === 'forgot') {
        const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-password-reset`;
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `Błąd ${res.status}`);
        setSuccess('Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła. Twój login to podany adres email.');
      }
    } catch (err) {
      setError(err.message || 'Wystąpił błąd. Spróbuj ponownie.');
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
          background: linear-gradient(90deg, #7c3aed, #0891b2);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
      `}</style>

      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Zap className="w-8 h-8 text-purple-600" />
            <span className="logo-text text-4xl">netpunkt.pl</span>
          </div>
        </div>

        <Card className="bg-white border border-purple-200">
          <CardHeader>
            <CardTitle className="text-slate-900 text-xl">
              {mode === 'login' ? 'Zaloguj się' : mode === 'register' ? 'Utwórz konto' : 'Przypomnij dane logowania'}
            </CardTitle>
            <CardDescription className="text-slate-500">
              {mode === 'login'
                ? 'Witaj ponownie'
                : mode === 'register'
                ? <><span>Dołącz do </span><Zap className="inline-block w-3.5 h-3.5 align-text-bottom text-purple-600" aria-hidden="true" /><span>netpunkt i zacznij zarabiać</span></>
                : 'Otrzymasz email z linkiem do resetu hasła'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="firstName" className="text-slate-600">Imię</Label>
                      <Input id="firstName" type="text" autoComplete="given-name" value={personal.first_name}
                        onChange={(e) => setPersonalField('first_name', e.target.value)}
                        className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName" className="text-slate-600">Nazwisko</Label>
                      <Input id="lastName" type="text" autoComplete="family-name" value={personal.last_name}
                        onChange={(e) => setPersonalField('last_name', e.target.value)}
                        className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="login" className="text-slate-600">Login <span className="text-slate-500 font-normal">(unikalny, widoczny w lobby gier)</span></Label>
                    <Input id="login" type="text" placeholder="np. MistrzSiatki" value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="displayName" className="text-slate-600">Nazwa użytkownika <span className="text-slate-500 font-normal">(widoczna dla innych)</span></Label>
                    <Input id="displayName" type="text" placeholder="Twoja nazwa" value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="gameNick" className="text-slate-600">Login w grach <span className="text-slate-500 font-normal">(widoczny w pokojach gier)</span></Label>
                    <Input id="gameNick" type="text" placeholder="np. MistrzSiatki" value={gameNick}
                      onChange={(e) => setGameNick(e.target.value)}
                      className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-slate-600">Numer telefonu</Label>
                    <Input id="phone" type="tel" autoComplete="tel" placeholder="+48 123 456 789" value={personal.phone_number}
                      onChange={(e) => setPersonalField('phone_number', e.target.value)}
                      className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                    <p className="text-xs text-slate-500">{PHONE_HINT}</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="streetAddress" className="text-slate-600">Ulica i numer domu / mieszkania</Label>
                    <Input id="streetAddress" type="text" autoComplete="street-address" placeholder="ul. Przykładowa 1/2" value={personal.street_address}
                      onChange={(e) => setPersonalField('street_address', e.target.value)}
                      className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="postalCode" className="text-slate-600">Kod pocztowy</Label>
                      <Input id="postalCode" type="text" autoComplete="postal-code" placeholder="00-000" value={personal.postal_code}
                        onChange={(e) => setPersonalField('postal_code', e.target.value)}
                        className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="city" className="text-slate-600">Miasto</Label>
                      <Input id="city" type="text" autoComplete="address-level2" placeholder="Warszawa" value={personal.city}
                        onChange={(e) => setPersonalField('city', e.target.value)}
                        className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="dateOfBirth" className="text-slate-600">Data urodzenia</Label>
                      <Input id="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} value={personal.date_of_birth}
                        onChange={(e) => setPersonalField('date_of_birth', e.target.value)}
                        className="bg-white border-purple-200 text-slate-900" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="country" className="text-slate-600">Kraj</Label>
                      <Input id="country" type="text" autoComplete="country" value={personal.country}
                        onChange={(e) => setPersonalField('country', e.target.value)}
                        className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500" />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-2">
                <Label htmlFor="email" className="text-slate-600">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="twoj@email.pl"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500"
                />
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-slate-600">Hasło</Label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setMode('forgot'); setError(''); setSuccess(''); }}
                        className="text-xs text-purple-600 hover:text-purple-600 transition-colors"
                      >
                        Nie pamiętasz hasła?
                      </button>
                    )}
                  </div>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="bg-white border-purple-200 text-slate-900 placeholder:text-slate-500"
                  />
                </div>
              )}

              {mode === 'forgot' && (
                <div className="rounded-lg bg-cyan-100 border border-cyan-200 px-3 py-2.5 text-cyan-600 text-xs flex gap-2">
                  <Mail className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Podaj adres email powiązany z kontem. Wyślemy link do ustawienia nowego hasła. Twój login to ten sam adres email.</span>
                </div>
              )}

              {error && (
                <div className="text-red-500 text-sm bg-red-100 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
              {success && (
                <div className="text-green-600 text-sm bg-green-100 border border-green-200 rounded-lg px-3 py-2">
                  {success}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white"
              >
                {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {mode === 'login' ? 'Zaloguj się' : mode === 'register' ? 'Zarejestruj się' : 'Wyślij link resetujący'}
              </Button>
            </form>

            <div className="mt-4 text-center space-y-2">
              {mode === 'forgot' ? (
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); setSuccess(''); }}
                  className="text-sm text-purple-600 hover:text-purple-600 transition-colors inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Wróć do logowania
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setSuccess(''); }}
                  className="text-sm text-purple-600 hover:text-purple-600 transition-colors"
                >
                  {mode === 'login'
                    ? 'Nie masz konta? Zarejestruj się'
                    : 'Masz już konto? Zaloguj się'}
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

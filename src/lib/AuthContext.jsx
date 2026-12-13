import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { supabase, isSupabaseConfigured, initSupabase } from '@/lib/supabase';
import { base44 } from '@/api/base44Client';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [appPublicSettings] = useState({});

  // Only show the loading splash until the first session is resolved; later
  // events (token refresh on tab focus, etc.) must not unmount the whole app.
  const initializedRef = useRef(false);
  const loadUser = async (showSplash = false) => {
    try {
      if (showSplash) setIsLoadingAuth(true);
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
    } catch (error) {
      console.error('Auth load failed:', error);
      const { data: sessionData } = await supabase.auth.getSession();
      const sessionUser = sessionData?.session?.user;
      if (sessionUser) {
        setUser({
          id: sessionUser.id,
          email: sessionUser.email,
          role: 'user',
          full_name:
            sessionUser.user_metadata?.full_name || sessionUser.email?.split('@')[0],
        });
        setIsAuthenticated(true);
        setAuthError(
          error?.message
            || 'Sesja aktywna, ale profil nie wczytał się w całości. Odśwież stronę lub uruchom migracje bazy.',
        );
      } else {
        setAuthError(error?.message || 'Błąd autoryzacji');
        setIsAuthenticated(false);
        setUser(null);
      }
    } finally {
      setIsLoadingAuth(false);
      initializedRef.current = true;
    }
  };

  useEffect(() => {
    let subscription;
    initSupabase().finally(() => {
      if (!isSupabaseConfigured) {
        setIsLoadingAuth(false);
        setIsAuthenticated(false);
        setUser(null);
        return;
      }

      const { data: { subscription: sub } } = supabase.auth.onAuthStateChange((event, session) => {
        if (!session) {
          setUser(null);
          setIsAuthenticated(false);
          setIsLoadingAuth(false);
          return;
        }
        if (event === 'TOKEN_REFRESHED') return;
        if (event === 'SIGNED_OUT') return;
        loadUser(!initializedRef.current);
      });
      subscription = sub;
    });

    return () => subscription?.unsubscribe();
  }, []);

  const logout = async () => {
    setUser(null);
    setIsAuthenticated(false);
    try {
      await base44.auth.logout();
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  const navigateToLogin = () => {
    base44.auth.redirectToLogin(window.location.href);
  };

  const checkAppState = () => loadUser();

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      appPublicSettings,
      logout,
      navigateToLogin,
      checkAppState,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

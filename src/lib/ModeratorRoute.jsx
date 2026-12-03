import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';

/**
 * Trasa admina: profil w pamięci podatny na manipulację — weryfikacja przez RPC is_admin().
 */
export function ModeratorRoute({ children }) {
  const { isAuthenticated, user } = useAuth();
  const [verified, setVerified] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated || !isSupabaseConfigured) {
      setVerified(false);
      return;
    }
    if (!user?.is_moderator && user?.role !== 'admin') {
      setVerified(false);
      return;
    }
    (async () => {
      try {
        const { data, error } = await supabase.rpc('is_admin');
        if (!cancelled) setVerified(!error && data === true);
      } catch {
        if (!cancelled) setVerified(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isAuthenticated, user?.id, user?.is_moderator, user?.role]);

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (verified === null) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
      </div>
    );
  }
  if (!verified) return <Navigate to="/Dashboard" replace />;
  return children;
}
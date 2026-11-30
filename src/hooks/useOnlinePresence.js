import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const HEARTBEAT_INTERVAL = 30_000; // 30s
const ONLINE_THRESHOLD   = 2;      // minutes

export function useOnlinePresence(userId) {
  useEffect(() => {
    if (!userId) return;

    const heartbeat = async () => {
      await supabase
        .from('user_presence')
        .upsert({ user_id: userId, last_seen_at: new Date().toISOString() }, { onConflict: 'user_id' });
    };

    heartbeat();
    const timer = setInterval(heartbeat, HEARTBEAT_INTERVAL);
    return () => clearInterval(timer);
  }, [userId]);
}

export function useOnlineCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const fetch = async () => {
      const threshold = new Date(Date.now() - ONLINE_THRESHOLD * 60_000).toISOString();
      const { count: c } = await supabase
        .from('user_presence')
        .select('*', { count: 'exact', head: true })
        .gte('last_seen_at', threshold);
      setCount(c ?? 0);
    };

    fetch();
    const timer = setInterval(fetch, 30_000);
    return () => clearInterval(timer);
  }, []);

  return count;
}

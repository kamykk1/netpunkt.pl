/**
 * Bezpieczny stub gdy backend nie jest skonfigurowany — bez fałszywego JWT w bundlu.
 */
const CONFIG_MSG = 'Backend nie jest skonfigurowany. Ustaw VITE_SUPABASE_URL w Publish Settings.';

function queryResult() {
  return Promise.resolve({ data: null, error: { message: CONFIG_MSG } });
}

function emptyFilter() {
  const chain = {
    select: () => chain,
    eq: () => chain,
    filter: () => chain,
    maybeSingle: () => queryResult(),
    single: () => queryResult(),
    upsert: () => queryResult(),
    insert: () => queryResult(),
    update: () => queryResult(),
    delete: () => queryResult(),
    order: () => chain,
    limit: () => chain,
  };
  return chain;
}

export function createSupabaseStub() {
  return {
    auth: {
      onAuthStateChange: (cb) => {
        queueMicrotask(() => cb('INITIAL_SESSION', null));
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      signInWithPassword: () => Promise.reject(new Error(CONFIG_MSG)),
      signUp: () => Promise.reject(new Error(CONFIG_MSG)),
      signOut: () => Promise.resolve({ error: null }),
      resetPasswordForEmail: () => Promise.reject(new Error(CONFIG_MSG)),
    },
    from: () => emptyFilter(),
    rpc: () => queryResult(),
  };
}